"""广播案同页接线与历史边界；不是设备、模型或浏览器视觉验收。"""
import copy
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import unittest

from fastapi.testclient import TestClient
from backend import vercel_runtime as runtime
from test_documentation_proposals import builder, Parser
from test_mobile_evidence_view import no_database_or_network, values

ROOT=Path(__file__).resolve().parents[2]
CID='ZF-2d4d077ffd880919'
OLD_ARTICLE_HASHES={'ZF-5fa823583b6e52d5': '87f73dfd0fbb59afcf2042cce8730c6eeea739b7bd28176982f87747bad519f6', 'ZF-16e8ae12dd7704f0': 'e4ff8bb83e10cb5c1b3032634bf6f8df2c0226f1c2bc6dc3820292a513c1e356'}
EXPECTED_REVIEWED_FIELDS={'title': '8ece4357a5f9721159d1f0ce783d9ae44d7b9af63118c25eb54a7c9d5af4ac5e', 'reported_problem': '33e6dfe71f4efecd00479bab91dc4c689b49f96a9e2c06fed404b0d3717913f9', 'existing_documentation': '5a012a852fda3c27776551ca410cd55544028b5a4ce4bdee8d7bab97ca61373c', 'proposed_insertion': '912cbab03bee12ab2f562db28cfc33f361fe6e6ec07e81e751fa7ce3dacd0b2c', 'unknowns': 'a1af94d0f46215ded84638efb2cf417fa863c06536ff8da9a86aa806e8da4f10', 'status_text': '7b4d881ad2d25e6e9b369903b9f9d9fabaed6d972af90ceda2c3d3ec4dda7e32', 'secondary_insertion.text': '2e8506c65b3050afa929484c9058d5b6bfdc10880a9ce856dde72f152f89872f'}

class BroadcastProposalIntegrationTests(unittest.TestCase):
    def data(self):return builder.read_input()

    def test_first_two_proposal_articles_remain_exact(self):
        text=builder.render_html(self.data())
        articles={m.group(1):hashlib.sha256(m.group(0).encode()).hexdigest() for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>',text,re.S)}
        self.assertEqual({cid:articles[cid] for cid in OLD_ARTICLE_HASHES},OLD_ARTICLE_HASHES)
        from test_tc21_receiver_profile import assert_collection
        assert_collection(self, articles)
        self.assertEqual(len(articles),8)

    def test_reviewed_broadcast_fields_and_excerpts_are_pinned(self):
        case=self.data()['cases'][2]
        for field,digest in EXPECTED_REVIEWED_FIELDS.items():
            value=case['secondary_insertion']['text'] if field=='secondary_insertion.text' else case[field]
            self.assertEqual(hashlib.sha256(value.encode()).hexdigest(),digest,field)
        self.assertEqual([a['original_excerpt'] for a in case['documentation_annotations']],['if the DataWedge manifest contains the lines','Broadcast Intent','//send intent'])
        self.assertEqual(case['member_sha256'],'f77656bcfd53e25bddeab10e082a0f9d45b6ace0e98ad7eea95e5bddefbe375f')
        self.assertEqual(case['body_sha256'],'e446fd4614a8862bafd15027c78117deb1c6abed0ae1c032129fa6bda6837394')

    def test_only_existing_same_site_route_and_native_anchors(self):
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            text=client.get('/documentation-proposals/').text
            self.assertIn('href="#'+CID+'"',text)
            self.assertEqual(text.count('id="'+CID+'"'),1)
            index=client.get('/mobile-evidence/').text
            self.assertEqual(index.count('href="/documentation-proposals/#'+CID+'"'),1)
            self.assertEqual(client.get('/broadcast/').status_code,404)
            self.assertEqual(client.get('/api/cases/'+CID).status_code,404)
            self.assertEqual(len(client.get('/api/cases').json()['cases']),7)
        p=Parser(text)
        self.assertEqual(sum(t=='details' for t,a in p.elements),0)
        self.assertFalse(any(t in ('script','iframe','form','input','object','embed','img') for t,a in p.elements))

    def test_no_invented_public_archive_copy_for_third_case(self):
        data=self.data();case=data['cases'][2]
        self.assertIsNone(case['public_copy_url']);self.assertIs(case['public_forum_copy_used'],False)
        article=builder.render_case(case,data,3)
        self.assertNotIn('github.com',article)
        self.assertNotIn('Open the existing public archive copy',article)
        self.assertIn(case['source_url'],article)
        for value in ['https://github.com/owner/archive','',False]:
            bad=self.data();bad['cases'][2]['public_copy_url']=value
            with self.subTest(value=value),self.assertRaises(ValueError):builder.render_html(bad)

    def test_two_proposed_additions_render_separately(self):
        data=self.data();case=data['cases'][2];text=builder.render_case(case,data,3)
        self.assertIn('id="proposed_insertion-'+CID+'"',text)
        self.assertIn('id="api-note-'+CID+'"',text)
        self.assertLess(text.index('id="proposed_insertion-'),text.index('id="api-note-'))
        self.assertLess(text.index('id="api-note-'),text.index('id="unknowns-'))
        for paragraph in case['proposed_insertion'].split('\n\n')+case['secondary_insertion']['text'].split('\n\n'):
            self.assertEqual(text.count(builder.escaped(paragraph)),1)
        self.assertIn('href="https://techdocs.zebra.com/datawedge/6-2/guide/api/#get_active_profile"',text)

    def test_reported_versions_and_unknowns_not_promoted(self):
        case=self.data()['cases'][2];text=builder.render_case(case,self.data(),3)
        for value in ['6.2.23','TC700K','6.0.1','Xamarin','ADB','GET_ACTIVE_PROFILE','not patch-specific','not transplanted','do not establish a cause or guarantee a fix']:
            self.assertIn(value,text)
        self.assertIn('<dt>SDK compilation</dt><dd>NOT_RUN</dd>',text)
        for key,value in [('sdk_compile','PASS'),('device_run','PASS'),('model_run','PASS'),('reader_evaluation','PASS'),('qa_admitted',True),('root_cause_verified',True),('official_documentation_edit','APPLIED'),('zebra_approval','APPROVED'),('customer_scope_confirmed',True),('model_input',True),('public_forum_copy_used',True),('grammarly_review','PASS'),('unknowns','No limitations')]:
            bad=self.data();bad['cases'][2][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)

    def test_annotation_target_and_quote_mutations_rejected(self):
        for key,value in [('fragment','wrong'),('id','B62-A4'),('source_id','D9'),('original_excerpt','Invented')]:
            bad=self.data();bad['cases'][2]['documentation_annotations'][0][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)
        for key,value in [('source_id','B62-D1'),('fragment','intentoutput'),('text',''),('placement','After sample')]:
            bad=self.data();bad['cases'][2]['secondary_insertion'][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)
        bad=self.data();bad['cases'][2]['secondary_insertion']['extra']='x'
        with self.assertRaises(ValueError):builder.render_html(bad)

    def test_all_secondary_and_broadcast_text_is_escaped(self):
        bad=self.data();attack='<script>alert(1)</script><img src=x onerror="bad()">'
        bad['cases'][2]['secondary_insertion']['text']=attack
        bad['cases'][2]['status_text']=attack
        bad['cases'][2]['documentation_annotations'][0]['editorial_note']=attack
        bad['copy']['broadcast_provenance']=attack
        text=builder.render_html(bad)
        self.assertNotIn(attack,text);self.assertIn('&lt;script&gt;',text)
        self.assertFalse(any(t in ('script','img') for t,a in Parser(text).elements))

    def test_language_evidence_scope_fails_closed(self):
        for key,value in [('broadcast_proposal','PASS'),('broadcast_proposal_sha256','0'*64),('new_ui_copy','FAKE_PASS'),('new_ui_copy_sha256','0'*64)]:
            bad=self.data();bad['language_review'][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)

    def test_provenance_scoped_per_case_not_all_public_mirrors(self):
        data=self.data();text=builder.render_html(data)
        self.assertIn('The AppManager and Instant Reporting cases',text)
        self.assertIn('No public archive copy was used for this case.',text)
        self.assertNotIn('Both cases come from',text)
        self.assertIn('For the AppManager and Instant Reporting cases',text)
        self.assertEqual(sum(len(c.get('documentation_annotations',[])) for c in data['cases']),12)

    def test_private_support_and_new_json_paths_are_not_served(self):
        paths=['/language_review/new-ui-copy.json','/inputs/','/PROPOSAL.reviewed.md','/README.md','/documentation-proposals/proposals.json','/evidence/setup.html','/grammarly_review/manifest.json','/receipts/prose-mapping.json','/documentation-proposals/%2e%2e/proposals.json']
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            for path in paths:self.assertEqual(client.get(path).status_code,404,path)

    def test_reviewed_readme_is_exact_and_other_readmes_remain_out_of_scope(self):
        self.assertEqual(hashlib.sha256((ROOT/'research-platform/tests/historical_readme_20261110.md').read_bytes()).hexdigest(),'d1526128c04be1740f1e7043f84b862d91f1b3a21d4db55ae16a1896ae4f06d2')
        text=(ROOT/'research-platform/tests/historical_readme_20261110.md').read_text()
        self.assertIn('main` at [`90dc4497',text)
        self.assertIn('12 planned runs, all `NOT_RUN`',text)

if __name__=='__main__':unittest.main()
