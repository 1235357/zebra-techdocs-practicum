"""两案固定编辑增量：来源隔离、原文/修订对照和安全回归。"""
import copy
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import vercel_runtime as runtime
from test_mobile_evidence_view import no_database_or_network, values
from test_documentation_proposals import builder, Parser

ROOT = Path(__file__).resolve().parents[2]
OLD_ARTICLES = {'ZF-5fa823583b6e52d5': '87f73dfd0fbb59afcf2042cce8730c6eeea739b7bd28176982f87747bad519f6', 'ZF-16e8ae12dd7704f0': 'e4ff8bb83e10cb5c1b3032634bf6f8df2c0226f1c2bc6dc3820292a513c1e356', 'ZF-2d4d077ffd880919': '1562b9d7968085b194951f82f92ffe4ca006df06b5c5867522c0607afb04744f', 'ZF-b0ecae85e7c986ea': 'd974af6890a0055e47b91ba3a09f015ef3c8b56c7a1b6a351a639662db86c5ae', 'ZF-bcf0e6c203210172': 'e0a1338c898f65c15f504d8c0bb654de8ce00dc6fb8359d1c03625ecfe47e1dd'}


class AdditionalComparisonTests(unittest.TestCase):
    def setUp(self):
        self.data = builder.read_additional()

    def invalid(self, mutate):
        value = copy.deepcopy(self.data); mutate(value)
        with self.assertRaises((ValueError, KeyError, TypeError)):
            builder.validate_additional(value)

    def test_exact_payload_and_language_are_reviewed(self):
        builder.validate_additional(self.data)
        self.assertEqual(hashlib.sha256((ROOT / builder.ADDITIONAL_INPUT).read_bytes()).hexdigest(), builder.ADDITIONAL_SHA256)
        self.assertEqual(hashlib.sha256(builder.additional_language_copy(self.data).encode()).hexdigest(), self.data['language_sha256'])

    def test_all_previous_articles_are_byte_identical(self):
        html = (ROOT / builder.OUTPUT).read_text()
        articles = {m.group(1): hashlib.sha256(m.group(0).encode()).hexdigest() for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>', html, re.S)}
        self.assertEqual({key: articles[key] for key in OLD_ARTICLES}, OLD_ARTICLES)
        from test_tc21_receiver_profile import assert_collection
        assert_collection(self, articles)
        self.assertEqual(len(articles), 8)

    def test_original_questions_remain_separate_from_followup(self):
        for index, case in enumerate(self.data['cases']):
            self.assertEqual(hashlib.sha256(case['question'].encode()).hexdigest(), builder.ADDITIONAL_QUESTION_HASHES[index])
            self.assertNotIn('8.2.60', case['question'])
            self.assertIsNone(case['question_installed_version'])
        follow = self.data['cases'][1]['follow_up']
        self.assertEqual(follow['reported_datawedge_version'], '8.2.60')
        self.assertEqual(follow['outcome'], 'AUTHOR_REPORTED_NOT_INDEPENDENTLY_TESTED')
        self.assertIn('403', self.data['cases'][0]['provenance'])
        self.assertIn('not retrieve a live forum page', self.data['cases'][0]['provenance'])
        self.assertIn('does not establish a fresh HTTP capture', self.data['cases'][1]['provenance'])

    def test_question_and_followup_promotion_fail_closed(self):
        for key, value in [('question', 'different question'), ('question_installed_version', '8.2.60'), ('question_origin', 'LIVE'), ('follow_up', {'text': 'solved'})]:
            with self.subTest(key=key):
                self.invalid(lambda d: d['cases'][0].update({key: value}))
        self.invalid(lambda d: d['cases'][1]['follow_up'].update(outcome='VERIFIED_FIX'))

    def test_all_status_promotions_fail_closed(self):
        for index in (0, 1):
            for key, value in [('qa_admitted', True), ('model_input', True), ('root_cause_verified', True), ('device_run', 'PASS'), ('reader_evaluation', 'PASS'), ('model_run', 'PASS'), ('zebra_approval', 'APPROVED'), ('official_documentation_edit', 'APPLIED')]:
                with self.subTest(index=index, key=key):
                    self.invalid(lambda d: d['cases'][index].update({key: value}))

    def test_type_substitution_and_extra_fields_fail_closed(self):
        for mutate in [lambda d:d.update(schema_version=True), lambda d:d.update(extra='ignored'), lambda d:d['counts'].update(device_runs=False), lambda d:d['cases'][0].update(qa_admitted=0), lambda d:d['cases'][0]['proposal'].update(extra='ignored')]:
            self.invalid(mutate)

    def test_case_and_source_cross_joins_fail_closed(self):
        for mutate in [lambda d:d['cases'].reverse(), lambda d:d['sources'].append(d['sources'][0]), lambda d:d['cases'][0].update(source_url=builder.ADDITIONAL_FORUM_URLS[1]), lambda d:d['cases'][0]['proposal'].update(source_id='N1'), lambda d:d['cases'][0]['annotations'][0].update(source_id='N1'), lambda d:d['cases'][0]['annotations'][0].update(fragment='unknown'), lambda d:d['sources'][0].update(url='https://example.com')]:
            self.invalid(mutate)

    def test_quotation_budget_uses_canonical_pages_across_cases(self):
        totals = {}
        for case in self.data['cases']:
            for note in case['annotations']:
                url = builder.ADDITIONAL_SOURCE_URLS[note['source_id']].split('#')[0]
                totals[url] = totals.get(url, 0) + len(note['quote'].split())
            proposal = case['proposal'];url = builder.ADDITIONAL_SOURCE_URLS[proposal['code_source_id']]
            totals[url] = totals.get(url, 0) + len(proposal['code_before'].split())
        self.assertTrue(all(words <= 25 for words in totals.values()))
        self.assertEqual(totals[builder.ADDITIONAL_SOURCE_URLS['R1']], 10)
        self.invalid(lambda d:d['cases'][0]['annotations'][0].update(quote='word '*26))

    def test_concrete_sample_changes_and_limits_are_visible(self):
        page = builder.render_html(builder.read_input(), self.data)
        for case in self.data['cases']:
            self.assertIn(builder.escaped(case['proposal']['location']), page)
            for key in ('code_before', 'code_after'):
                for line in case['proposal'][key].splitlines():
                    self.assertIn('<code>' + builder.escaped(line) + '</code>', page)
            self.assertIn(builder.escaped(case['limits']), page)
        self.assertIn('LAST_RESULT', page)
        self.assertIn('7.1 or later', page)
        self.assertIn('TRUE/FALSE', page)
        self.assertIn('This is not a tested TC21 implementation.', page)
        self.assertEqual(page.count('id="followup-'), 1)
        self.assertEqual(page.count('id="before-ZF-'), 2)
        self.assertEqual(page.count('id="after-ZF-'), 2)

    def test_new_text_is_escaped_at_render_boundary(self):
        attack = '<img src=x onerror="attack()"><script>bad()</script>&'
        data = copy.deepcopy(self.data);case = data['cases'][1]
        case['question']=attack;case['follow_up']['text']=attack;case['proposal']['code_after']=attack
        case['annotations'][0]['quote']=attack;data['copy']['status']=attack
        html = builder.render_additional_case(case, data, 7, builder.read_input()['copy'])
        self.assertNotIn(attack, html);self.assertIn('&lt;img', html)
        self.assertFalse(any(tag in ('img','script') for tag,_ in Parser(html).elements))

    def test_only_reviewed_source_urls_can_render(self):
        data=copy.deepcopy(self.data); data['sources'][0]['url']='javascript:alert(1)'
        with self.assertRaises(ValueError):
            builder.render_additional_case(data['cases'][0],data,6,builder.read_input()['copy'])

    def test_additional_file_is_size_and_symlink_bounded(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);path=root/builder.ADDITIONAL_INPUT;path.parent.mkdir(parents=True)
            path.write_bytes(b'x'*(65536+1))
            with self.assertRaisesRegex(ValueError,'oversized'):builder.read_additional(root)
            path.unlink();path.symlink_to(ROOT/builder.ADDITIONAL_INPUT)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.read_additional(root)

    def test_additional_raw_hash_is_required(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);path=root/builder.ADDITIONAL_INPUT;path.parent.mkdir(parents=True)
            path.write_bytes((ROOT/builder.ADDITIONAL_INPUT).read_bytes()+b' ')
            with self.assertRaisesRegex(ValueError,'digest'):builder.read_additional(root)

    def test_duplicate_and_nonfinite_json_are_rejected(self):
        for raw in (b'{"key":1,"key":2}',b'{"key":NaN}',b'{"key":Infinity}'):
            with tempfile.TemporaryDirectory() as temp:
                root=Path(temp);path=root/builder.ADDITIONAL_INPUT;path.parent.mkdir(parents=True);path.write_bytes(raw)
                with patch.object(builder,'ADDITIONAL_SHA256',hashlib.sha256(raw).hexdigest()),self.assertRaises(ValueError):
                    builder.read_additional(root)

    def test_existing_dataset_and_api_do_not_admit_new_cases(self):
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            self.assertEqual(len(client.get('/api/cases').json()['cases']),7)
            self.assertEqual(len(client.get('/mobile-evidence/question-only.json').json()['cases']),2)
            for cid in builder.ADDITIONAL_CASE_IDS:
                self.assertEqual(client.get('/api/cases/'+cid).status_code,404)
            for path in ['/documentation-proposals/additional-cases.json','/research-platform/documentation-proposals/additional-cases.json','/forum-web-receipt.json','/grammarly-final.txt','/INTERNAL_MAPPING.json']:
                self.assertEqual(client.get(path).status_code,404)

    def test_fixed_page_contains_seven_unique_articles_and_working_anchors(self):
        parser=Parser(builder.render_html(builder.read_input(),self.data))
        ids=[a['id'] for _,a in parser.elements if 'id' in a]
        self.assertEqual(len(ids),len(set(ids)))
        self.assertEqual([a['id'] for tag,a in parser.elements if tag=='article'], list(builder.CASE_IDS+builder.ADDITIONAL_CASE_IDS+(builder.TC21_CASE_ID,)))
        for tag,a in parser.elements:
            if tag=='a' and a['href'].startswith('#'):self.assertIn(a['href'][1:],ids)
        self.assertFalse(any(tag in ('script','form','iframe','img') for tag,_ in parser.elements))


if __name__ == '__main__':unittest.main()
