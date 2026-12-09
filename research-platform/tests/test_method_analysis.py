"""Historical method evidence: deterministic projection and read-only routes."""
import ast
import copy
import hashlib
import html
from html.parser import HTMLParser
import importlib.util
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend import mobile_evidence, vercel_runtime
from backend.app import SECURITY_HEADERS
from backend.contracts import StartupError
from test_mobile_evidence_view import no_database_or_network, values

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('build_method_analysis', ROOT / 'research-platform/tools/build_method_analysis.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


TC21_TRANSITION_20261111 = {'algorithm': 'sha256',
 'release': 'tc21-receiver-profile-20261111',
 'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
 'path': 'research-platform/frontend/mobile-evidence/documentation-proposals.html',
 'before': '2d3d951c87c08f48dcf50f640a1f6d316b60be9dfd7486d98e94f9954e6a758f',
 'after': 'c2b0303cb904fc6159206d322d03c74a6e483642682e42bef357d2aaf6154a53',
 'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'}


def validate_tc21_transition_20261111(record):
    """Validate one immutable SHA256 transition, never a blanket exemption."""
    expected = {'algorithm': 'sha256', 'release': 'tc21-receiver-profile-20261111', 'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd', 'path': 'research-platform/frontend/mobile-evidence/documentation-proposals.html', 'before': '2d3d951c87c08f48dcf50f640a1f6d316b60be9dfd7486d98e94f9954e6a758f', 'after': 'c2b0303cb904fc6159206d322d03c74a6e483642682e42bef357d2aaf6154a53', 'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'}
    if type(record) is not dict or set(record) != set(expected):
        raise ValueError("Exact TC21 transition fields required")
    if any(type(v) is not str for v in record.values()) or record != expected:
        raise ValueError("Exact TC21 transition required")
    return record["after"]

class MethodAnalysisTests(unittest.TestCase):
    def setUp(self):
        self.documents = builder.read_inputs(ROOT)

    def test_generated_outputs_are_exact_and_deterministic(self):
        builder.build(ROOT, check=True)
        self.assertEqual(builder.outputs(ROOT), builder.outputs(ROOT))
        for name, raw in builder.outputs(ROOT).items():
            self.assertEqual((ROOT / builder.OUTPUT / name).read_bytes(), raw)
            self.assertTrue(raw.endswith(b'\n'))
        output = json.loads(builder.outputs(ROOT)['method-analysis.json'])
        self.assertEqual([m['top1_matches'] for m in output['methods']], [2, 2, 3])
        self.assertEqual([[r['expected_rank_in_retained_top3'] for r in m['results']] for m in output['methods']], [[1, None, 1], [1, 1, 2], [1, 1, 1]])
        self.assertEqual(output['model_run_status'], 'NOT_RUN')
        self.assertEqual(output['device_test_status'], 'NOT_RUN')
        self.assertEqual(output['evidence_kind'], 'HISTORICAL_RETRIEVAL_RESULTS_NOT_NEW_EXECUTION')
        for path, digest in output['input_sha256'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest)

    def test_responsive_heading_keeps_word_boundary_without_break(self):
        text = builder.outputs(ROOT)['method-analysis.html'].decode()
        heading = re.search(r'<h1>(.*?)</h1>', text).group(1)
        without_break = re.sub(r'<br\s*/?>', '', heading)
        self.assertEqual(' '.join(without_break.split()), 'What the evidence can tell us.')

    def test_invalid_input_leaves_all_outputs_unchanged(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for relative in (*builder.INPUTS, builder.OBSERVATIONS_INPUT):
                target = root / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / relative, target)
            out = root / builder.OUTPUT
            out.mkdir(parents=True)
            for name in ('method-analysis.html', 'method-analysis.json', 'method-observations.json'):
                (out / name).write_bytes(b'PRESERVE')
            (root / builder.CONTRACT).write_text('{}')
            with self.assertRaisesRegex(ValueError, 'digest changed'): builder.build(root)
            for name in ('method-analysis.html', 'method-analysis.json', 'method-observations.json'):
                self.assertEqual((out / name).read_bytes(), b'PRESERVE')

    def test_semantic_mutations_rejected(self):
        p = 'prototype/retrieval/comparison_v0.json'
        mutations = [
            lambda d: d[p]['results'].append(copy.deepcopy(d[p]['results'][0])),
            lambda d: d[p]['results'].pop(),
            lambda d: d[p]['results'][0].update(case_id='OTHER'),
            lambda d: d[p]['results'][0].update(expected_url='https://example.com/'),
            lambda d: d[p]['results'][0].update(question='Different question'),
            lambda d: d[p]['results'][0].update(top1_matches_expected=False),
            lambda d: d[p]['results'][0].update(top1_matches_expected=1),
            lambda d: d[p]['results'][0]['hits'].append(copy.deepcopy(d[p]['results'][0]['hits'][0])),
            lambda d: d[p]['results'][0]['hits'][1].update(url=d[p]['results'][0]['hits'][0]['url']),
            lambda d: d[p]['results'][0]['hits'][0].update(url='javascript:alert(1)'),
            lambda d: d[p].update(source_sha256='0' * 64),
            lambda d: d[p].update(partition='held_out'),
            lambda d: d[p].update(model_run_status='COMPLETED'),
            lambda d: d[p].update(device_test_status='COMPLETED'),
            lambda d: d[p].update(method='best_model'),
            lambda d: d[builder.CONTRACT]['cases'][0].update(real_customer_ticket=True),
        ]
        for mutation in mutations:
            with self.subTest(mutation=mutation):
                documents = copy.deepcopy(self.documents); mutation(documents)
                with self.assertRaises(ValueError): builder.summarize(documents)

    def test_symlink_paths_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'evaluation').symlink_to(ROOT / 'evaluation', target_is_directory=True)
            with self.assertRaisesRegex(ValueError, 'Symlink'): builder.read_inputs(root)
            with self.assertRaisesRegex(ValueError, 'Symlink'): builder.fixed_path(root, 'evaluation/output')

    def test_private_extra_fields_are_not_projected(self):
        documents = copy.deepcopy(self.documents)
        for doc in documents.values(): doc['private_note'] = 'PRIVATE_FIXTURE_DO_NOT_PROJECT'
        data = builder.summarize(documents); text = json.dumps(data) + builder.render(data)
        for forbidden in ('PRIVATE_FIXTURE_DO_NOT_PROJECT', 'faq-cache.json', 'fireflies', 'github.com/1235357/zebra-techdocs-practicum', '"evidence":'):
            self.assertNotIn(forbidden, text)

    def test_render_escapes_dynamic_values(self):
        data = builder.summarize(self.documents); value = '<script>alert("bad")</script>'
        data['cases'][0]['question'] = data['cases'][0]['expected_url'] = value
        data['methods'][0]['label'] = data['methods'][0]['historical_executed_at_utc'] = value
        text = builder.render(data)
        self.assertNotIn(value, text); self.assertIn('&lt;script&gt;', text); self.assertNotIn('<script', text)

    def test_truthful_boundaries_navigation_and_accessibility(self):
        text = builder.outputs(ROOT)['method-analysis.html'].decode()
        for expected in ('not 9 independent questions', 'Used for tuning.', 'NOT_RUN', 'after tuning', 'not a completed experiment', 'historical declaration', 'scope="row"', 'scope="col"', 'tabindex="0"', 'href="#analysis"', '/method-analysis/evidence.json', '/documentation-proposals/#case-index', 'href="/"'):
            self.assertIn(expected, text)
        for prohibited in ('<script', '<form', '<iframe', 'style=', 'onclick=', 'best model', '100%'):
            self.assertNotIn(prohibited, text)

    def test_fixed_routes_readonly_without_database_or_network(self):
        with no_database_or_network(), TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
            for route, filename, media in (('/method-analysis/', 'method-analysis.html', 'text/html'), ('/method-analysis/evidence.json', 'method-analysis.json', 'application/json'), ('/method-analysis/style.css', 'method-analysis.css', 'text/css')):
                r = client.get(route)
                self.assertEqual(r.status_code, 200); self.assertEqual(r.content, (ROOT / builder.OUTPUT / filename).read_bytes())
                self.assertTrue(r.headers['content-type'].startswith(media))
                for header, value in SECURITY_HEADERS.items():
                    if header != 'Content-Security-Policy': self.assertEqual(r.headers[header], value)
                self.assertIn("script-src 'self'", r.headers['content-security-policy'])
                for method in ('POST', 'PUT', 'PATCH', 'DELETE'):
                    self.assertEqual(client.request(method, route, content=b'{}').status_code, 404)
            self.assertEqual(client.get('/case-review/').text.count('href="/method-analysis/"'), 1)
            self.assertEqual(len(client.get('/api/cases').json()['cases']), 7)
            from test_tc21_receiver_profile import assert_collection
            collection = client.get('/documentation-proposals/').text
            articles = {m.group(1): hashlib.sha256(m.group(0).encode()).hexdigest()
                        for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>', collection, re.S)}
            assert_collection(self, articles)
            self.assertEqual(collection.count('<article'), 8)
            self.assertEqual(client.post('/api/analyses', json={}).status_code, 403)
            for route in ('/method-analysis/faq-cache.json', '/method-analysis/comparison_v0.json', '/method-analysis/DESIGN.md', '/method-analysis/method-analysis.json', '/evaluation/pilot-case-contract.json', '/.env'):
                self.assertEqual(client.get(route).status_code, 404)

    def test_wrong_host_does_not_expose_analysis(self):
        with no_database_or_network(), TestClient(vercel_runtime.create_vercel_app(values(host='wrong.example', branch='main', environment='production'))) as client:
            self.assertEqual(client.get('/api/health').status_code, 503)
            self.assertEqual(client.get('/method-analysis/').status_code, 404)



# These constants describe the dated public artifact, not a repository snapshot.
OBSERVATIONS_RAW_SHA256 = 'e0ad3cad68c57afdde9a409e3f7605a78a8e5ddc634d398f8816a869f36cae1d'
OBSERVATIONS_CONTENT_SHA256 = '579be3e915cb017592400be9becf08e58ac2e0d29d9b66bac48cf5406189bf67'
TEXT_SIGNATURES = (
    ('instant-presend', 2076, 'ba4c4d7d2037239aabef1c659df66354a0e605a7433f629e56696f6e3489c67d', 1),
    ('shared-displayed-and-pro-presend', 2075, '41ae0f3ace2424131856a8ec9ee65ed37c8ebcb3b9b645b0628c30738f5efb37', 0),
    ('tc26-xamarin-instant', 6965, 'e84714b6d203c946f5898a9e8b3bc325fbf1f209f0d7aa5bde774b137491010f', 0),
    ('tc26-xamarin-pro', 4378, 'a8a9f206fb294a8da957b0572f2c1855bb6b76cf6329c6d12d4dac41bd3b9c8c', 0),
    ('shared-presend-and-displayed', 2117, '7faf7ad7b9c31582a62e323280b7e0a37e0f5132e96678871b55562eac9758a2', 0),
    ('datawedge-8139-instant', 7119, '26dae1304a6e846b973164a16f41270ce9fffe60cd9e705bee62687c21626b9f', 0),
    ('datawedge-8139-pro', 3999, '4dbefc8c90413f92ca5c4571b2a45add58b6e86774044653c603ee152c9fe67a', 0),
)
NEW_EXTERNAL_LINKS = {
    'https://developer.zebra.com/content/zebra-tc26-scanner-does-not-scan-when-config-changed-code-xamarin',
    'https://developer.zebra.com/forum/25681',
    'https://techdocs.zebra.com/emdk-for-xamarin/7-0/tutorial/barcodeapitutorial/',
    'https://techdocs.zebra.com/datawedge/8-1/guide/about/',
}
HISTORICAL_EXTERNAL_LINKS = {
    'https://techdocs.zebra.com/datawedge/15-0/guide/faq/',
    'https://techdocs.zebra.com/datawedge/15-0/guide/faq/#qscanningworksindwdemobutnotinmyownappwhy',
    'https://techdocs.zebra.com/datawedge/15-0/guide/faq/#qdoesdatawedgesupportnfc',
    'https://techdocs.zebra.com/datawedge/15-0/guide/faq/#qhowdoiusedatawedgeintentapicallsforanapplicationafterareboot',
}
METHOD_ROUTES = (
    ('/method-analysis/', 'method-analysis.html', 'text/html'),
    ('/method-analysis/evidence.json', 'method-analysis.json', 'application/json'),
    ('/method-analysis/observations.json', 'method-observations.json', 'application/json'),
    ('/method-analysis/style.css', 'method-analysis.css', 'text/css'),
)
OUTPUT_NAMES = ('method-analysis.html', 'method-analysis.json', 'method-observations.json')


def walk_values(value, path=()):
    yield path, value
    if isinstance(value, dict):
        for key, child in value.items():
            yield from walk_values(child, (*path, key))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from walk_values(child, (*path, index))


def at_path(value, path):
    for part in path:
        value = value[part]
    return value


def replace_at(value, path, replacement):
    if not path:
        return replacement
    at_path(value, path[:-1])[path[-1]] = replacement
    return value


class ParsedReport(HTMLParser):
    """Extract decoded text without normalizing a single whitespace character."""
    VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}

    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.nodes = []
        self.stack = []
        self.visible = []
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attrs):
        node = {'tag': tag, 'attrs': dict(attrs), 'text': '', 'ancestors': tuple(self.stack)}
        self.nodes.append(node)
        if tag not in self.VOID:
            self.stack.append(node)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index]['tag'] == tag:
                del self.stack[index:]
                return

    def handle_data(self, data):
        for node in self.stack:
            node['text'] += data
        details = [n for n in self.stack if n['tag'] == 'details' and 'open' not in n['attrs']]
        if not details or all(any(n['tag'] == 'summary' and d in n['ancestors'] for n in self.stack) for d in details):
            self.visible.append(data)

    def identified(self, identity):
        found = [n for n in self.nodes if n['attrs'].get('id') == identity]
        if len(found) != 1:
            raise AssertionError(f'Expected one element for {identity}, got {len(found)}')
        return found[0]

    def hrefs(self):
        return {n['attrs']['href'] for n in self.nodes if 'href' in n['attrs']}


class ObservationDataTests(unittest.TestCase):
    def setUp(self):
        self.raw, self.data = builder.read_observations(ROOT)

    def reject_semantics(self, path, replacement):
        data = replace_at(copy.deepcopy(self.data), path, replacement)
        with self.assertRaises(ValueError):
            builder.validate_observations_semantics(data)

    def test_separate_reviewed_raw_and_canonical_fingerprints(self):
        self.assertEqual(len(self.raw), 63367)
        self.assertLessEqual(len(self.raw), 65536)
        self.assertEqual(hashlib.sha256(self.raw).hexdigest(), OBSERVATIONS_RAW_SHA256)
        self.assertEqual(builder.OBSERVATIONS_SHA256, OBSERVATIONS_RAW_SHA256)
        self.assertEqual(builder.OBSERVATIONS_CONTENT_SHA256, OBSERVATIONS_CONTENT_SHA256)
        canonical = json.dumps(self.data, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode('utf-8')
        self.assertEqual(hashlib.sha256(canonical).hexdigest(), OBSERVATIONS_CONTENT_SHA256)
        builder.validate_observations_semantics(self.data)
        builder.validate_observations(self.data)
        changed = copy.deepcopy(self.data)
        changed['description'] += ' Added editorial text.'
        with self.assertRaises(ValueError):
            builder.validate_observations(changed)
        self.assertEqual(builder.outputs(ROOT)['method-observations.json'], self.raw)

    def test_validation_does_not_rely_on_optimizable_assert_statements(self):
        tree = ast.parse((ROOT / 'research-platform/tools/build_method_analysis.py').read_text())
        self.assertFalse(any(isinstance(node, ast.Assert) for node in ast.walk(tree)))

    def test_all_seven_complete_strings_and_lf_receipts(self):
        actual = []
        for pair in self.data['pairs']:
            actual.extend((entry['id'], entry) for entry in pair['input_variants'])
            actual.extend((entry['id'], entry['response']) for entry in pair['observations'])
        self.assertEqual(len(actual), 7)
        for (identity, record), (expected_id, length, digest, lf_count) in zip(actual, TEXT_SIGNATURES):
            with self.subTest(identity=identity):
                raw = record['text'].encode('utf-8')
                self.assertEqual(identity, expected_id)
                self.assertEqual(len(raw), length)
                self.assertEqual(record['utf8_bytes'], length)
                self.assertEqual(hashlib.sha256(raw).hexdigest(), digest)
                self.assertEqual(record['sha256'], digest)
                self.assertEqual(len(raw) - len(raw.rstrip(b'\n')), lf_count)
                self.assertIs(record['terminal_lf'], bool(lf_count))
                self.assertEqual(record['terminal_lf_count'], lf_count)
                self.assertIs(record['text_unchanged'], True)
        tc26, datawedge = self.data['pairs']
        self.assertEqual(tc26['input_variants'][0]['text'], tc26['input_variants'][1]['text'] + '\n')
        self.assertEqual(len(datawedge['input_variants']), 1)
        for pair in self.data['pairs']:
            inputs = {v['id']: v for v in pair['input_variants']}
            self.assertEqual([r['displayed_mode'] for r in pair['observations']], ['Instant', 'Pro'])
            for run in pair['observations']:
                self.assertIn(run['pre_send_input_ref'], inputs)
                self.assertIn(run['displayed_input_ref'], inputs)
                self.assertEqual(run['backend_model'], 'UNKNOWN')
                self.assertIn('UNVERIFIED_MODEL_OUTPUT', run['response']['verification_status'])
        self.assertIn('\t', tc26['observations'][0]['response']['text'])
        self.assertIn('\t', datawedge['observations'][0]['response']['text'])

    def test_every_nested_object_has_positive_exact_keys_and_types(self):
        # No content fingerprint participates in these direct semantic calls.
        for path, value in walk_values(self.data):
            if isinstance(value, dict):
                for key in value:
                    replacement = copy.deepcopy(value)
                    del replacement[key]
                    with self.subTest(path=path, missing=key):
                        self.reject_semantics(path, replacement)
                with self.subTest(path=path, unknown=True):
                    self.reject_semantics(path, dict(value, private_fixture='DO_NOT_PUBLISH'))
                for wrong in (None, [], 'object'):
                    with self.subTest(path=path, wrong=wrong):
                        self.reject_semantics(path, wrong)
            elif isinstance(value, list):
                for wrong in (None, {}, 'array', tuple(value)):
                    with self.subTest(path=path, wrong=wrong):
                        self.reject_semantics(path, wrong)
                for wrong in (value[:-1], value + [copy.deepcopy(value[0]) if value else 'unexpected']):
                    if wrong != value:
                        with self.subTest(path=path, wrong_length=len(wrong)):
                            self.reject_semantics(path, wrong)
            else:
                with self.subTest(path=path, null=True):
                    self.reject_semantics(path, None)
                if type(value) is int:
                    for wrong in (True, False, -1, float(value), str(value)):
                        with self.subTest(path=path, wrong=wrong):
                            self.reject_semantics(path, wrong)
                elif type(value) is bool:
                    for wrong in (0, 1, 'true'):
                        with self.subTest(path=path, wrong=wrong):
                            self.reject_semantics(path, wrong)
                elif isinstance(value, str):
                    with self.subTest(path=path, nonstring=True):
                        self.reject_semantics(path, 1)
                    with self.subTest(path=path, oversize=True):
                        self.reject_semantics(path, 'x' * 65537)

    def test_identity_cardinality_order_and_references_are_semantic(self):
        for path in [('pairs',)] + [
                ('pairs', i, collection)
                for i in range(2) for collection in ('input_variants', 'observations')]:
            value = at_path(self.data, path)
            variants = [value[:-1], value + [copy.deepcopy(value[0])]]
            if len(value) > 1:
                variants.extend([list(reversed(value)), [copy.deepcopy(value[0])] * len(value)])
            for changed in variants:
                with self.subTest(path=path, changed_count=len(changed)):
                    self.reject_semantics(path, changed)
        for index, pair in enumerate(self.data['pairs']):
            for key in ('id', 'record_id', 'slug', 'observation_date'):
                self.reject_semantics(('pairs', index, key), 'CHANGED')
            self.reject_semantics(('pairs', index, 'protocol', 'order'), ['Pro', 'Instant'])
            for run_index in range(2):
                for key in ('id', 'displayed_mode', 'backend_model', 'pre_send_input_ref', 'displayed_input_ref'):
                    self.reject_semantics(('pairs', index, 'observations', run_index, key), 'CHANGED')
                self.reject_semantics(('pairs', index, 'observations', run_index, 'order'), 3)
        # Existing IDs are not interchangeable, even if a reference still resolves.
        self.reject_semantics(('pairs', 0, 'observations', 0, 'pre_send_input_ref'), 'shared-displayed-and-pro-presend')
        self.reject_semantics(('pairs', 0, 'observations', 1, 'displayed_input_ref'), 'instant-presend')

    def test_status_assurance_counts_and_history_cannot_be_promoted(self):
        for path, value in walk_values(self.data):
            if isinstance(value, str) and (path[-1] in ('assurance', 'mechanism_assurance', 'verification_status', 'status')
                    or 'status' in path or 'input_control' in path and path[-1] != 'explanation'):
                with self.subTest(path=path):
                    self.reject_semantics(path, 'VERIFIED_WINNER_COMPLETED')
        for key, value in self.data['history_boundary'].items():
            if type(value) is int:
                self.reject_semantics(('history_boundary', key), value + 1)
            elif value == 'NOT_RUN':
                self.reject_semantics(('history_boundary', key), 'COMPLETED')
        for key, value in self.data['counts'].items():
            if type(value) is int:
                self.reject_semantics(('counts', key), value + 1)
        for index in range(2):
            self.reject_semantics(('pairs', index, 'control_facts', 5, 'assurance'),
                                  'SAVED_CAPTURE' if index == 0 else 'RECEIPT_REPORTED')
        self.reject_semantics(('pairs', 0, 'exclusions', 0, 'retained_in_pair'), True)
        self.reject_semantics(('pairs', 0, 'exclusions', 0, 'reason'), 'LOW_QUALITY_OUTPUT')
        self.reject_semantics(('privacy_boundary', 'input_and_response_text_unchanged'), False)
        self.reject_semantics(('privacy_boundary', 'text_redactions'), ['A hidden edit'])
        self.assertEqual(self.data['counts']['total_service_generations'], 'NOT_ESTABLISHED')
        self.assertEqual([len(p['exclusions']) for p in self.data['pairs']], [1, 0])

    def test_text_and_receipt_mutations_fail_even_with_self_consistent_new_hashes(self):
        records = [(path, value) for path, value in walk_values(self.data)
                   if isinstance(value, dict) and 'text' in value and 'sha256' in value]
        self.assertEqual(len(records), 7)
        for path, record in records:
            for text in (record['text'][:-1], record['text'] + '\n', record['text'] + '<script>bad()</script>'):
                modified = copy.deepcopy(record)
                raw = text.encode('utf-8')
                modified.update(text=text, utf8_bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest(),
                                terminal_lf=text.endswith('\n'), terminal_lf_count=len(text) - len(text.rstrip('\n')))
                with self.subTest(path=path, coherent_receipt=True):
                    self.reject_semantics(path, modified)
            for key, wrong in (('sha256', '0' * 64), ('utf8_bytes', record['utf8_bytes'] + 1),
                               ('terminal_lf', not record['terminal_lf']), ('terminal_lf_count', 2),
                               ('text_unchanged', False)):
                with self.subTest(path=path, field=key):
                    self.reject_semantics((*path, key), wrong)

    def test_external_url_allowlist_is_exact_and_positive(self):
        urls = set()
        for index, pair in enumerate(self.data['pairs']):
            for key in ('question_url', 'official_document_url'):
                urls.add(pair['source_provenance'][key])
                for wrong in ('javascript:alert(1)', '//evil.invalid/', 'https://example.com/',
                              pair['source_provenance'][key] + '?tracking=private'):
                    self.reject_semantics(('pairs', index, 'source_provenance', key), wrong)
        self.assertEqual(urls, NEW_EXTERNAL_LINKS)


class ObservationRenderingTests(unittest.TestCase):
    def setUp(self):
        self.raw, self.data = builder.read_observations(ROOT)
        self.historical = builder.summarize(builder.read_inputs(ROOT))

    def test_full_strings_round_trip_from_unique_native_expanders(self):
        output = builder.outputs(ROOT)['method-analysis.html'].decode('utf-8')
        page = ParsedReport(output)
        count = 0
        for pair in self.data['pairs']:
            for entry in pair['input_variants']:
                node = page.identified(f'input-{pair["slug"]}-{entry["id"]}')
                self.assertEqual(node['tag'], 'pre')
                self.assertEqual(node['text'], entry['text'])
                self.assertTrue(any(p['tag'] == 'details' for p in node['ancestors']))
                count += 1
            for run in pair['observations']:
                node = page.identified('response-' + run['id'])
                self.assertEqual(node['tag'], 'pre')
                self.assertEqual(node['text'], run['response']['text'])
                details = [p for p in node['ancestors'] if p['tag'] == 'details']
                self.assertTrue(details)
                card = next(p for p in reversed(node['ancestors']) if p['tag'] == 'article')
                self.assertIn('UNKNOWN', card['text'])
                self.assertIn('One retained output', card['text'])
                self.assertIn(run['displayed_mode'], details[-1]['text'])
                self.assertIn(run['response']['sha256'], details[-1]['text'])
                count += 1
        self.assertEqual(count, 7)
        for node in (n for n in page.nodes if n['tag'] == 'details'):
            summaries = [n for n in page.nodes if n['tag'] == 'summary' and node in n['ancestors']]
            self.assertTrue(summaries)
            self.assertTrue(summaries[0]['text'].strip())
        css = (ROOT / builder.OUTPUT / 'method-analysis.css').read_text()
        self.assertIn('pre-wrap', css)
        self.assertNotIn('max-height', css)
        self.assertNotIn('text-overflow:ellipsis', css.replace(' ', ''))

    def test_pure_rendering_escapes_all_presented_field_categories(self):
        marker = '\"><script data-test="unsafe">alert(1)</script>&\'\t\n'
        # Different paths deliberately exercise every presented schema category,
        # rather than relying on rejection by the immutable-content fingerprint.
        paths = [
            ('title',), ('description',), ('counts', 'count_limit'), ('overall_limits', 0),
            ('history_boundary', 'rule'), ('privacy_boundary', 'public_verification_limit'),
            ('privacy_boundary', 'excluded', 0), ('pairs', 0, 'title'), ('pairs', 0, 'slug'),
            ('pairs', 0, 'input_variants', 0, 'id'), ('pairs', 0, 'observations', 0, 'id'),
            ('pairs', 0, 'source_provenance', 'question_url'),
            ('pairs', 0, 'source_provenance', 'document_version'),
            ('pairs', 0, 'source_provenance', 'verification_limit'),
            ('pairs', 0, 'protocol', 'selection'), ('pairs', 0, 'protocol', 'freeze', 'value'),
            ('pairs', 0, 'protocol', 'input_control', 'explanation'),
            ('pairs', 0, 'control_facts', 0, 'name'), ('pairs', 0, 'control_facts', 0, 'value'),
            ('pairs', 0, 'control_facts', 0, 'assurance'), ('pairs', 0, 'control_facts', 0, 'basis'),
            ('pairs', 0, 'input_variants', 0, 'label'), ('pairs', 0, 'input_variants', 0, 'text'),
            ('pairs', 0, 'input_variants', 0, 'sha256'),
            ('pairs', 0, 'observations', 0, 'displayed_mode'),
            ('pairs', 0, 'observations', 0, 'backend_model'),
            ('pairs', 0, 'observations', 0, 'visible_mode_labels', 'complete_capture'),
            ('pairs', 0, 'observations', 0, 'response', 'text'),
            ('pairs', 0, 'observations', 0, 'response', 'verification_status'),
            ('pairs', 0, 'observations', 0, 'capture_facts', 0, 'basis'),
            ('pairs', 0, 'observations', 0, 'reported_activity', 'limit'),
            ('pairs', 1, 'observations', 0, 'recorded_times_utc', 'pre_send_at_utc'),
            ('pairs', 0, 'textual_differences', 0, 'topic'),
            ('pairs', 0, 'textual_differences', 0, 'observation'),
            ('pairs', 0, 'exclusions', 0, 'reported_mechanism'),
            ('pairs', 0, 'errors', 0, 'description'), ('pairs', 0, 'limits', 0),
            ('pairs', 0, 'status', 'causal_comparison'),
        ]
        for path in paths:
            with self.subTest(path=path):
                data = replace_at(copy.deepcopy(self.data), path, marker)
                with patch.object(builder, 'read_observations', side_effect=AssertionError('Renderer read disk')):
                    text = builder.render_observations(data)
                self.assertIn(html.escape(marker, quote=True), text)
                self.assertNotIn('<script', text)
                self.assertNotIn(marker, text)
                self.assertNotIn(marker, ParsedReport(text).hrefs())
        with patch.object(builder, 'read_observations', side_effect=AssertionError('Renderer read disk')), \
                patch.object(builder, 'read_inputs', side_effect=AssertionError('Renderer read historical files')):
            builder.render(self.historical, self.data)
            builder.render(self.historical)

    def test_exact_combined_links_unique_anchors_and_static_safe_markup(self):
        page = ParsedReport(builder.render(self.historical, self.data))
        ids = [n['attrs']['id'] for n in page.nodes if 'id' in n['attrs']]
        self.assertEqual(len(ids), len(set(ids)))
        anchors = {'analysis', 'comparison', 'findings', 'next', 'provenance', 'actual-pair',
                   'model-observations-20261111', 'model-observation-tc26-xamarin',
                   'model-observation-datawedge-8139'}
        self.assertTrue(anchors.issubset(ids))
        for href in page.hrefs():
            if href.startswith('#'):
                self.assertIn(href[1:], ids)
        self.assertEqual({h for h in page.hrefs() if h.startswith('https://')},
                         HISTORICAL_EXTERNAL_LINKS | NEW_EXTERNAL_LINKS)
        self.assertEqual({h for h in ParsedReport(builder.render_observations(self.data)).hrefs()
                          if h.startswith('https://')}, NEW_EXTERNAL_LINKS)
        self.assertTrue({'/method-analysis/evidence.json', '/method-analysis/observations.json',
                         '/method-comparison/tc75/'}.issubset(page.hrefs()))
        for node in page.nodes:
            self.assertNotIn(node['tag'], ('script', 'iframe', 'form', 'embed', 'object', 'img', 'video', 'audio'))
            self.assertFalse(any(k.startswith('on') for k in node['attrs']))
            self.assertNotIn('style', node['attrs'])
        text = ''.join(page.visible).lower()
        for term in ('unverified', 'project memory', 'fixed', 'terminal lf', '2,117', 'protocol', 'instant', 'pro'):
            self.assertIn(term, text)
        self.assertRegex(text, r'one (?:retained )?(?:complete )?(?:output|response) per (?:displayed )?mode')
        self.assertIn('earlier', page.identified('actual-pair')['text'].lower())


class ObservationBuildIOTests(unittest.TestCase):
    def fixture(self, root, sentinel=True):
        for relative in (*builder.INPUTS, builder.OBSERVATIONS_INPUT):
            target = root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / relative, target)
        if sentinel:
            out = root / builder.OUTPUT
            out.mkdir(parents=True)
            for name in OUTPUT_NAMES:
                (out / name).write_bytes(('PRESERVE:' + name).encode())
        return root

    def assert_preserved(self, root):
        for name in OUTPUT_NAMES:
            self.assertEqual((root / builder.OUTPUT / name).read_bytes(), ('PRESERVE:' + name).encode())

    def bounded_rejection(self, root, operation='read_observations'):
        # A mistakenly blocking FIFO read must fail the test, never hang the suite.
        code = '''import importlib.util, pathlib, sys
spec = importlib.util.spec_from_file_location("isolated_method_builder", sys.argv[1])
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
try:
    getattr(b, sys.argv[3])(pathlib.Path(sys.argv[2]))
except (ValueError, OSError):
    print("REJECTED")
else:
    raise RuntimeError("Unsafe path accepted")
'''
        result = subprocess.run([sys.executable, *(['-O'] if sys.flags.optimize else []), '-B', '-c', code,
                                 str(ROOT / 'research-platform/tools/build_method_analysis.py'), str(root), operation],
                                capture_output=True, timeout=5, env={**os.environ, 'PYTHONDONTWRITEBYTECODE': '1'})
        self.assertEqual(result.returncode, 0, result.stderr.decode())
        self.assertEqual(result.stdout.strip(), b'REJECTED')

    def test_repeat_build_and_check_are_deterministic_and_nonwriting(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self.fixture(Path(temp))
            builder.build(root)
            first = {n: (root / builder.OUTPUT / n).read_bytes() for n in OUTPUT_NAMES}
            builder.build(root)
            self.assertEqual(first, {n: (root / builder.OUTPUT / n).read_bytes() for n in OUTPUT_NAMES})
            before = {p: (p.read_bytes(), p.stat().st_mtime_ns) for p in (root / builder.OUTPUT).iterdir()}
            builder.build(root, check=True)
            self.assertEqual(before, {p: (p.read_bytes(), p.stat().st_mtime_ns) for p in (root / builder.OUTPUT).iterdir()})
            self.assertEqual(set(before), {root / builder.OUTPUT / n for n in OUTPUT_NAMES})
        with tempfile.TemporaryDirectory() as temp:
            root = self.fixture(Path(temp), sentinel=False)
            before = set(root.rglob('*'))
            with self.assertRaises((ValueError, OSError)):
                builder.build(root, check=True)
            self.assertEqual(set(root.rglob('*')), before)
            self.assertFalse((root / builder.OUTPUT).exists())

    def test_malformed_input_is_rejected_before_all_output_writes(self):
        original = (ROOT / builder.OBSERVATIONS_INPUT).read_bytes()
        bad_inputs = [b'{', b'\xff',
                      original.replace(b'"schema_version": 1', b'"schema_version": 1, "schema_version": 1', 1),
                      original.replace(b'"schema_version": 1', b'"schema_version": NaN', 1),
                      original.replace(b'"schema_version": 1', b'"schema_version": Infinity', 1),
                      original.replace(b'"schema_version": 1', b'"schema_version": -Infinity', 1),
                      b'x' * 65537]
        for raw in bad_inputs:
            with self.subTest(prefix=raw[:40]), tempfile.TemporaryDirectory() as temp:
                root = self.fixture(Path(temp))
                (root / builder.OBSERVATIONS_INPUT).write_bytes(raw)
                # Remove only the outer raw pin: the parser/schema must still reject.
                with patch.object(builder, 'OBSERVATIONS_SHA256', hashlib.sha256(raw).hexdigest()):
                    with self.assertRaises((ValueError, UnicodeError)):
                        builder.build(root)
                self.assert_preserved(root)

    def test_symlink_root_component_leaf_and_path_escape_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = self.fixture(base / 'real')
            alias = base / 'alias'
            alias.symlink_to(root, target_is_directory=True)
            self.bounded_rejection(alias)
            for relative in ('../escape', '../../escape', '/tmp/absolute-escape'):
                with self.subTest(relative=relative), self.assertRaises(ValueError):
                    builder.fixed_path(root, relative)
            source = root / builder.OBSERVATIONS_INPUT
            backup = base / 'outside.json'
            source.replace(backup)
            source.symlink_to(backup)
            self.bounded_rejection(root)
            source.unlink()
            source.write_bytes(backup.read_bytes())
            directory = source.parent
            moved = base / 'outside-directory'
            directory.rename(moved)
            directory.symlink_to(moved, target_is_directory=True)
            self.bounded_rejection(root)
            self.assert_preserved(root)

    def test_missing_oversize_directory_fifo_and_special_inputs_reject_boundedly(self):
        for kind in ('missing', 'oversize', 'directory', 'fifo'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as temp:
                root = self.fixture(Path(temp))
                source = root / builder.OBSERVATIONS_INPUT
                source.unlink()
                if kind == 'oversize': source.write_bytes(b'x' * 65537)
                if kind == 'directory': source.mkdir()
                if kind == 'fifo': os.mkfifo(source)
                self.bounded_rejection(root)
                self.assert_preserved(root)
        # Exercise the regular-file gate on an existing character device without
        # creating a device, socket or requiring privileged fixture operations.
        with self.assertRaises(ValueError):
            builder.read_regular(Path('/dev/null'), 65536)

    def test_every_destination_is_preflighted_before_any_write(self):
        for kind in ('directory', 'fifo', 'symlink', 'oversize'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as temp:
                root = self.fixture(Path(temp))
                output = root / builder.OUTPUT
                # Last destination specifically catches write-as-you-validate loops.
                last = output / OUTPUT_NAMES[-1]
                last.unlink()
                external = root / 'DO_NOT_CHANGE'
                external.write_bytes(b'EXTERNAL')
                if kind == 'directory': last.mkdir()
                if kind == 'fifo': os.mkfifo(last)
                if kind == 'symlink': last.symlink_to(external)
                if kind == 'oversize': last.write_bytes(b'x' * (256 * 1024 + 1))
                self.bounded_rejection(root, 'build')
                for name in OUTPUT_NAMES[:-1]:
                    self.assertEqual((output / name).read_bytes(), ('PRESERVE:' + name).encode())
                self.assertEqual(external.read_bytes(), b'EXTERNAL')
                self.assertEqual({p.name for p in output.iterdir()}, set(OUTPUT_NAMES))
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = self.fixture(base / 'root')
            out = root / builder.OUTPUT
            other = base / 'external-output'
            out.rename(other)
            out.symlink_to(other, target_is_directory=True)
            self.bounded_rejection(root, 'build')
            self.assert_preserved(root)

    def test_invalid_late_rendered_utf8_preserves_all_outputs(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self.fixture(Path(temp))
            with patch.object(builder, 'render', return_value='\ud800'):
                with self.assertRaises((ValueError, UnicodeError)):
                    builder.build(root)
            self.assert_preserved(root)


    def test_staging_failures_clean_all_temporary_files_without_replacing_outputs(self):
        for failure in ('second-stage', 'fsync'):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as temp:
                root = self.fixture(Path(temp))
                original = builder.stage_output
                calls = []
                def fail_second(directory_fd, name, raw):
                    calls.append(name)
                    if len(calls) == 2:
                        raise OSError('Injected staging failure')
                    return original(directory_fd, name, raw)
                target = patch.object(builder, 'stage_output', side_effect=fail_second) if failure == 'second-stage' else \
                    patch.object(builder.os, 'fsync', side_effect=OSError('Injected staging flush failure'))
                with target, self.assertRaises(OSError):
                    builder.build(root)
                self.assert_preserved(root)
                self.assertEqual({p.name for p in (root / builder.OUTPUT).iterdir()}, set(OUTPUT_NAMES))

    def test_late_replace_failure_reports_nonzero_cleans_staging_and_check_detects_mixed_tree(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self.fixture(Path(temp))
            rendered = builder.outputs(root)
            code = """import importlib.util, pathlib, sys
from unittest.mock import patch
spec = importlib.util.spec_from_file_location('isolated_method_builder', sys.argv[1])
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
original = b.os.replace
count = 0
def fail_second(*args, **kwargs):
    global count
    count += 1
    if count == 2:
        raise OSError('Injected late replacement failure')
    return original(*args, **kwargs)
with patch.object(b.os, 'replace', side_effect=fail_second):
    b.build(pathlib.Path(sys.argv[2]))
"""
            result = subprocess.run([sys.executable, *(['-O'] if sys.flags.optimize else []), '-B', '-c', code,
                                     str(ROOT / 'research-platform/tools/build_method_analysis.py'), str(root)],
                                    capture_output=True, timeout=5, env={**os.environ, 'PYTHONDONTWRITEBYTECODE': '1'})
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(b'Injected late replacement failure', result.stderr)
            self.assertEqual((root / builder.OUTPUT / OUTPUT_NAMES[0]).read_bytes(), rendered[OUTPUT_NAMES[0]])
            for name in OUTPUT_NAMES[1:]:
                self.assertEqual((root / builder.OUTPUT / name).read_bytes(), ('PRESERVE:' + name).encode())
            self.assertEqual({p.name for p in (root / builder.OUTPUT).iterdir()}, set(OUTPUT_NAMES))
            with self.assertRaisesRegex(ValueError, 'stale'):
                builder.build(root, check=True)
            builder.build(root)
            builder.build(root, check=True)


class ObservationRouteTests(unittest.TestCase):
    def test_all_four_get_routes_headers_exact_bytes_and_query_independence(self):
        with no_database_or_network(), TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
            for route, filename, media in METHOD_ROUTES:
                with self.subTest(route=route):
                    expected = (ROOT / builder.OUTPUT / filename).read_bytes()
                    for suffix in ('', '?file=../../.env&url=https://example.invalid/', '?download=other.json'):
                        response = client.get(route + suffix)
                        self.assertEqual(response.status_code, 200)
                        self.assertEqual(response.content, expected)
                        self.assertTrue(response.headers['content-type'].startswith(media))
                        for key, value in SECURITY_HEADERS.items():
                            self.assertEqual(response.headers[key], value)
            self.assertEqual(len(client.get('/api/cases').json()['cases']), 7)
            from test_tc21_receiver_profile import assert_collection
            collection = client.get('/documentation-proposals/').text
            articles = {m.group(1): hashlib.sha256(m.group(0).encode()).hexdigest()
                        for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>', collection, re.S)}
            assert_collection(self, articles)
            self.assertEqual(collection.count('<article'), 8)
            for route, filename in (('/method-comparison/tc75/', 'tc75-pair.html'),
                                    ('/method-comparison/tc75/evidence.json', 'tc75-pair.json'),
                                    ('/method-comparison/tc75/style.css', 'tc75-pair.css')):
                self.assertEqual(client.get(route).content, (ROOT / builder.OUTPUT / filename).read_bytes())
            home = client.get('/case-review/').text
            self.assertEqual(home.count('href="/method-analysis/"'), 1)
            for count in ('2,854', '1,394', '143 batches'):
                self.assertIn(count, home)

    def test_eight_non_get_methods_and_private_encoded_paths_are_denied(self):
        with no_database_or_network(), TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
            for route, _, _ in METHOD_ROUTES:
                for method in ('POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'TRACE', 'CONNECT'):
                    with self.subTest(route=route, method=method):
                        self.assertEqual(client.request(method, route, content=b'{}').status_code, 404)
            for route in (
                '/method-analysis/method-observations.json', '/method-analysis/observations.json/private',
                '/method-analysis/instant-pro-observations-20261111.json',
                '/research-platform/method-comparison/instant-pro-observations-20261111.json',
                '/method-comparison/instant-pro-observations-20261111.json',
                '/method-analysis/../../.env', '/method-analysis/%2e%2e/%2e%2e/.env',
                '/method-analysis/%2F..%2F..%2F.env', '/method-analysis/%252e%252e/.env',
                '/method-analysis/observations.json%00', '/method-analysis/source-captures.json',
                '/method-analysis/RAW_CAPTURES.json', '/tools/build_method_analysis.py',
                '/research-platform/tools/build_method_analysis.py', '/REVIEW_MANIFEST.json',
                '/method-analysis/REVIEW_MANIFEST.json', '/.env', '/data/seed.json', '/openapi.json',
            ):
                with self.subTest(route=route):
                    self.assertEqual(client.get(route).status_code, 404)

    def test_wrong_host_environment_and_nonmain_do_not_expose_new_asset(self):
        configs = [values(host=h, branch='main', environment='production')
                   for h in (None, '', 'wrong.example', 'ZEBRA-TECHDOCS-PRACTICUM.VERCEL.APP',
                             'zebra-techdocs-practicum.vercel.app.', 'https://zebra-techdocs-practicum.vercel.app')]
        configs += [values(branch='main', environment=e) for e in (None, '', 'development', 'PRODUCTION')]
        configs += [values(branch='other', environment='production')]
        for config in configs:
            with self.subTest(config=dict(config)), no_database_or_network(), \
                    patch.object(mobile_evidence, '_report_assets', side_effect=AssertionError('Unapproved assets opened')), \
                    TestClient(vercel_runtime.create_vercel_app(config)) as client:
                for route, _, _ in METHOD_ROUTES:
                    self.assertEqual(client.get(route).status_code, 404)

    def test_unsafe_new_runtime_asset_fails_closed(self):
        for kind in ('missing', 'oversize', 'symlink', 'directory', 'fifo'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                assets = root / 'frontend/mobile-evidence'
                assets.mkdir(parents=True)
                for _, filename, _ in mobile_evidence.REPORT_FILES:
                    (assets / filename).write_bytes(b'FIXED_FIXTURE')
                target = assets / 'method-observations.json'
                target.unlink()
                if kind == 'oversize': target.write_bytes(b'x' * (mobile_evidence.REPORT_FILE_LIMIT + 1))
                if kind == 'symlink': target.symlink_to(assets / 'method-analysis.json')
                if kind == 'directory': target.mkdir()
                if kind == 'fifo': os.mkfifo(target)
                with patch.object(mobile_evidence, 'ROOT', root):
                    with self.assertRaises(StartupError):
                        mobile_evidence._report_assets()
                # Call the real report loader inside application construction while
                # keeping unrelated frontend/seed fixtures at their normal paths.
                real_assets = mobile_evidence._report_assets
                def unsafe_assets():
                    with patch.object(mobile_evidence, 'ROOT', root):
                        return real_assets()
                with no_database_or_network(), patch.object(mobile_evidence, '_report_assets', side_effect=unsafe_assets), \
                        TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
                    self.assertEqual(client.get('/api/health').status_code, 503)
                    for route, _, _ in METHOD_ROUTES:
                        self.assertNotEqual(client.get(route).status_code, 200)
                    self.assertEqual(client.post('/api/analyses', json={}).status_code, 503)


class HistoricalLayerPreservationTests(unittest.TestCase):
    def test_named_historical_evidence_bytes_stay_frozen(self):
        # Only evidence directly referenced by this integration is pinned here.
        # The independent external release diff owns whole-repository scope.
        expected = {
            # Exact historical root README, preserved after the live release overview evolved.
            'research-platform/tests/historical_readme_20261110.md': 'd1526128c04be1740f1e7043f84b862d91f1b3a21d4db55ae16a1896ae4f06d2',
            'research-platform/README.md': '4602ed98e8030357cc38e4e723964e5c6d0ea47aa8a57eb81f2c0c9954caeb8a',
            'research-platform/frontend/mobile-evidence/method-analysis.json': '71733c39d07d76135a0134814f6974f31bb29ca768a1d476f967894795fbbf55',
            'research/mobile-software-evidence-20261106/MANIFEST.json': 'd8645bc0cd6a49c2c4b8ddc201bc7fb8bc72ee8f313c4f9f202b9a431e8a46e8',
            'research/mobile-software-evidence-20261106/PUBLICATION_SCOPE.md': '905a1ed890e2a6d517408c385ef7dd40472bb9cfb39f64588aac19e5fdcb92f1',
            'research/mobile-software-evidence-20261106/README.md': '852fac550ee54915c6bcdada3ea8d5931ca02048eca523616468ee35c778ef23',
            'research/mobile-software-evidence-20261106/dataset.json': 'a71b673727c7f053b122148110780cbc4ba4543cfc89cd1d31a8c09606e0f69d',
            'research/mobile-software-evidence-20261106/question-only.json': '5264d6bdf89f4bf61f6bae4b094061e42668e2d908abdfef16271cfb5980d4d7',
            'research/mobile-software-evidence-20261106/sources.json': '28c4949f60dc968a9f040394996cf77e3cddfac806901a579c36d08ee9073680',
            'research/mobile-software-evidence-20261106/tests/test_mobile_evidence.py': '10e53f8cc4355df83a3e3f8cf7543a012a4ce98fb06943ffd14c0495a7d23405',
            'research/mobile-software-evidence-20261106/validate.py': 'dbd1928b0b54243277f62fccdb807f087415f20c44eb0ea3e89a71a9a3dd98bf',
            'research-platform/frontend/mobile-evidence/tc75-pair.html': '4bdc033a83565bf2e43eccb5243f14a0acfbb03ff5e23d3c745453f534af3222',
            'research-platform/frontend/mobile-evidence/tc75-pair.json': '97d5d69a8b77d6e38c09271d5f7dbdf57b92cdc6be7d38d0bc2b9ea925828fdc',
            'research-platform/frontend/mobile-evidence/tc75-pair.css': 'ec3fc824b869446ae8dc8d566fded41810c7572d7ff5089a41ee721436560d9a',
            'research-platform/frontend/mobile-evidence/documentation-proposals.html': '2d3d951c87c08f48dcf50f640a1f6d316b60be9dfd7486d98e94f9954e6a758f',
            'research-platform/frontend/mobile-evidence/research-cases.html': '10bc472787f9b9423de9648690f3ff676925703dc317b55b76e730aa059e72e2',
            'research-platform/frontend/mobile-evidence/research-cases.json': 'd9f095850d45839a6e9640a757a4c21251e92c8f127d9c71ee23aeb8707e8441',
        }
        effective = dict(expected)
        effective[TC21_TRANSITION_20261111["path"]] = validate_tc21_transition_20261111(TC21_TRANSITION_20261111)
        for relative, digest in effective.items():
            with self.subTest(path=relative):
                self.assertEqual(hashlib.sha256((ROOT / relative).read_bytes()).hexdigest(), digest)


if __name__ == '__main__':
    unittest.main()
