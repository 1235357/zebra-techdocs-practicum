"""EHS integration checks; no live forum, browser, device, or product validation."""
import hashlib
import json
from pathlib import Path
import re
import unittest
from fastapi.testclient import TestClient
from backend import vercel_runtime as runtime
from test_documentation_proposals import builder, Parser
from test_mobile_evidence_view import no_database_or_network, values

ROOT = Path(__file__).resolve().parents[2]
CID = 'ZF-b0ecae85e7c986ea'
PRIOR_ARTICLE_HASHES = {'ZF-5fa823583b6e52d5': '87f73dfd0fbb59afcf2042cce8730c6eeea739b7bd28176982f87747bad519f6', 'ZF-16e8ae12dd7704f0': 'e4ff8bb83e10cb5c1b3032634bf6f8df2c0226f1c2bc6dc3820292a513c1e356', 'ZF-2d4d077ffd880919': '1562b9d7968085b194951f82f92ffe4ca006df06b5c5867522c0607afb04744f'}

class EhsProposalIntegrationTests(unittest.TestCase):
    def data(self):
        return builder.read_input()

    def test_original_three_articles_are_exact(self):
        text=builder.render_html(self.data())
        articles={m.group(1):hashlib.sha256(m.group(0).encode()).hexdigest() for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>',text,re.S)}
        from test_tc21_receiver_profile import assert_collection
        assert_collection(self, articles)
        self.assertEqual(len(articles),8)
        self.assertEqual({cid:articles[cid] for cid in PRIOR_ARTICLE_HASHES},PRIOR_ARTICLE_HASHES)

    def test_exact_reviewed_ehs_fields_and_sources_are_preserved(self):
        data=self.data();case=data['cases'][3]
        original={k:v for k,v in case.items() if k not in ('scope_note_key','public_copy_url','public_forum_copy_used')}
        canonical=lambda v:json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
        self.assertEqual(hashlib.sha256(canonical(original)).hexdigest(),builder.EHS_CASE_SHA256)
        self.assertEqual(hashlib.sha256(canonical([s for s in data['sources'] if s['id'] in ('EHS40-D1','EHS40-D2')])).hexdigest(),builder.EHS_SOURCES_SHA256)
        self.assertEqual(case['member_sha256'],'1f5c4c8b706c8c8279d9fff53547062168fd5c0aa3f66500e7253c364fa49199')
        self.assertEqual(case['body_sha256'],'4f3fd7aafada248914d14fe566ae2bcd7090219dbef49fbf073eb4b211838b5f')
        for field in ['title','reported_problem','existing_documentation','proposed_insertion','unknowns','target_fragment','member_sha256','body_sha256']:
            bad=self.data();bad['cases'][3][field]+=' modified'
            with self.subTest(field=field),self.assertRaises(ValueError):builder.render_html(bad)

    def test_archive_gap_and_version_limits_remain_visible(self):
        text=builder.render_case(self.data()['cases'][3],self.data(),4)
        for value in ['TC25','TC26','Android 10','Android 8.1','EHS 3.2.1','EHS 4.0','only the value 0','without the tag name or surrounding configuration','does not establish that Android 10 caused','root cause remain unverified','Support for the product and device does not prove']:
            self.assertIn(value,text)
        for field in ['model_run','device_run','reader_evaluation']:
            self.assertEqual(self.data()['cases'][3][field],'NOT_RUN')

    def test_no_invented_public_copy_or_new_acquisition(self):
        data=self.data();case=data['cases'][3]
        self.assertIsNone(case['public_copy_url']);self.assertIs(case['public_forum_copy_used'],False)
        text=builder.render_case(case,data,4)
        self.assertIn('https://developer.zebra.com/forum/25682',text)
        self.assertNotIn('github.com',text)
        self.assertNotIn('Open the existing public archive copy',text)
        self.assertIs(data['ehs_source_provenance']['new_forum_content_acquired'],False)
        for key,value in [('public_copy_url','https://github.com/owner/archive'),('public_forum_copy_used',True)]:
            bad=self.data();bad['cases'][3][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)
        for key in ['new_forum_content_acquired','original_bodies_exported','historical_document_state_verified']:
            bad=self.data();bad['ehs_source_provenance'][key]=True
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)

    def test_three_exact_short_quotes_and_native_section_anchors(self):
        data=self.data();notes=data['cases'][3]['documentation_annotations'];text=builder.render_html(data)
        self.assertEqual(len(notes),3)
        self.assertEqual(sum(len(note['original_excerpt'].split()) for note in notes),43)
        self.assertEqual([n['fragment'] for n in notes],['systemsettingsrestricted','systemsettingsrestricted','wirelessinformation'])
        for note in notes:
            self.assertIn(builder.escaped(note['original_excerpt']),text)
            self.assertIn(builder.escaped(note['editorial_note']),text)
            self.assertIn('href="https://techdocs.zebra.com/ehs/4-0/guide/settings/#'+note['fragment']+'"',text)
        for key,value in [('original_excerpt','Made-up claim'),('fragment','wrong'),('source_id','D9'),('location','Unreviewed')]:
            bad=self.data();bad['cases'][3]['documentation_annotations'][0][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)

    def test_same_site_navigation_and_no_api_admission(self):
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            text=client.get('/documentation-proposals/').text
            self.assertEqual(text.count('id="'+CID+'"'),1)
            self.assertEqual(text.count('href="#'+CID+'"'),1)
            index=client.get('/mobile-evidence/').text
            self.assertEqual(index.count('href="/documentation-proposals/#'+CID+'"'),1)
            self.assertEqual(len(client.get('/api/cases').json()['cases']),7)
            self.assertEqual(client.get('/api/cases/'+CID).status_code,404)
            self.assertEqual(client.get('/ehs-wifi/').status_code,404)

    def test_private_evidence_and_language_receipts_not_served_or_embedded(self):
        data=self.data();text=builder.render_html(data)
        for forbidden in ['language_review/','/workspace/','case_provenance.json','settings_browser.json','app.grammarly.com','archive_path','author_name']:
            self.assertNotIn(forbidden,text)
        paths=['/inputs/ehs/candidate.json','/evidence/settings_browser.json','/evidence/about_browser.json','/evidence/case_provenance.json','/language_review/final.txt','/language_review/review.json','/documentation-proposals/proposals.json']
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            for path in paths:self.assertEqual(client.get(path).status_code,404,path)

    def test_unchanged_earlier_language_scope_and_current_ui_readback(self):
        data=self.data();language=data['language_review']
        self.assertEqual(language['new_ui_copy_scope'],'PRIOR_THREE_CASE_UI_ONLY')
        self.assertEqual(language['ehs_proposal'],'GRAMMARLY_REVIEWED_EXACT_INPUT')
        self.assertEqual(language['ehs_integration_ui'],'GRAMMARLY_REVIEWED_EXACT_READBACK')
        for key,value in [('new_ui_copy_scope','ALL_CURRENT_UI'),('ehs_proposal','ALL_REVIEWED'),('ehs_candidate_sha256','0'*64),('ehs_final_sha256','0'*64),('ehs_integration_ui','NOT_RUN'),('ehs_integration_ui_sha256','0'*64)]:
            bad=self.data();bad['language_review'][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)
        for key in ['hero_description','ehs_provenance']:
            bad=self.data();bad['copy'][key]+=' Changed'
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)

    def test_ehs_and_new_provenance_escape_untrusted_text(self):
        data=self.data();case=data['cases'][3];attack='<script>alert(1)</script><img src=x onerror="bad()">'
        case['reported_problem']=attack;case['documentation_annotations'][0]['editorial_note']=attack
        # Validate rejects changed reviewed input. Direct rendering is tested separately for defense in depth.
        with self.assertRaises(ValueError):builder.render_html(data)
        text=builder.render_case(case,data,4)
        self.assertNotIn(attack,text);self.assertIn('&lt;script&gt;',text)
        self.assertFalse(any(t in ('script','img') for t,a in Parser(text).elements))

    def test_five_proposals_do_not_change_existing_question_inputs(self):
        data=self.data()
        self.assertEqual(data['counts'],{'device_runs':0,'model_runs':0,'software_documentation_proposals':5,'verified_fixes':0})
        self.assertEqual(len(data['sources']),17)
        self.assertEqual(sum(len(c.get('documentation_annotations',[])) for c in data['cases']),12)
        for key,value in [('qa_admitted',True),('root_cause_verified',True),('customer_scope_confirmed',True),('model_input',True),('device_run','PASS'),('model_run','PASS'),('reader_evaluation','PASS'),('official_documentation_edit','APPLIED'),('zebra_approval','APPROVED')]:
            bad=self.data();bad['cases'][3][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):builder.render_html(bad)

if __name__=='__main__':unittest.main()
