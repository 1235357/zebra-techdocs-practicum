"""Fifth editorial proposal integration; no SDK, device, or fix validation."""
import hashlib
import json
import re
import unittest
from fastapi.testclient import TestClient
from backend import vercel_runtime as runtime
from test_documentation_proposals import builder, Parser
from test_mobile_evidence_view import no_database_or_network, values

CID = 'ZF-bcf0e6c203210172'
PRIOR_ARTICLES = {'ZF-5fa823583b6e52d5': '87f73dfd0fbb59afcf2042cce8730c6eeea739b7bd28176982f87747bad519f6', 'ZF-16e8ae12dd7704f0': 'e4ff8bb83e10cb5c1b3032634bf6f8df2c0226f1c2bc6dc3820292a513c1e356', 'ZF-2d4d077ffd880919': '1562b9d7968085b194951f82f92ffe4ca006df06b5c5867522c0607afb04744f', 'ZF-b0ecae85e7c986ea': 'd974af6890a0055e47b91ba3a09f015ef3c8b56c7a1b6a351a639662db86c5ae'}
PRIOR_CASES = '941cf27f5adbece0164278ce341f84316227353f848dd66ee8d905fad195feaf'
PRIOR_SOURCES = '95ca3583883765f2a70b52e049ae17653975584295cae2f677c23baca8cd6087'

def digest(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()

class EmdkProposalIntegrationTests(unittest.TestCase):
    def data(self): return builder.read_input()

    def test_previous_four_cases_sources_and_articles_are_exact(self):
        data=self.data()
        self.assertEqual(digest(data['cases'][:4]),PRIOR_CASES)
        self.assertEqual(digest(data['sources'][:13]),PRIOR_SOURCES)
        html=builder.render_html(data)
        articles={m.group(1):hashlib.sha256(m.group(0).encode()).hexdigest() for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>',html,re.S)}
        from test_tc21_receiver_profile import assert_collection
        assert_collection(self, articles)
        self.assertEqual(len(articles),8)
        self.assertEqual({k:articles[k] for k in PRIOR_ARTICLES},PRIOR_ARTICLES)

    def test_fifth_case_is_hash_bound_and_never_a_validated_fix(self):
        case=self.data()['cases'][4]
        original={k:v for k,v in case.items() if k!='comparison_presentation'}
        original['documentation_annotations']=[]
        self.assertEqual(digest(original),builder.EMDK_CASE_SHA256)
        for key in case:
            bad=self.data()
            bad['cases'][4][key]='tampered'
            with self.subTest(field=key),self.assertRaises((ValueError,TypeError,KeyError)):
                builder.render_html(bad)
        for key in ['model_run','device_run','reader_evaluation','sdk_compile','dependency_resolution']:
            self.assertEqual(case[key],'NOT_RUN')
        self.assertEqual(case['zebra_approval'],'NONE')
        self.assertEqual(case['official_documentation_edit'],'NOT_APPLIED')
        self.assertFalse(case['qa_admitted']);self.assertFalse(case['model_input'])
        self.assertFalse(case['root_cause_verified']);self.assertFalse(case['customer_scope_confirmed'])

    def test_exact_optional_plugin_version_and_uncertainty_copy(self):
        data=self.data();case=data['cases'][4];text=builder.render_case(case,data,5)
        for phrase in ['optional EMDK Profile Manager plug-in','If you use Profile Manager',
                       '11.0 and 13.0','only within its documented scope','plug-in 14.0.0',
                       'not an independently reproduced software failure','highest version listed in the observed directory',
                       'latest and release values were not verified','No dependencies were installed or resolved',
                       'This reader check has not been run','does not establish compatibility, a root cause, or a successful repair']:
            self.assertIn(phrase,text)
        self.assertEqual([a['source_id'] for a in case['documentation_annotations']],['EMDK14-D1','EMDK14-D2','EMDK14-D3'])
        self.assertEqual(case['target_fragment'],'enableemdksdk')
        self.assertEqual(case['target_document_id'],'EMDK14-D1')
        self.assertIn('step 1(c)',case['target_placement'])
        self.assertIn('On 2026-11-10 UTC',case['existing_documentation'])

    def test_acceptance_checks_form_one_four_item_list(self):
        data=self.data();text=builder.render_case(data['cases'][4],data,5)
        lists=re.findall(r'<ol[^>]*>(.*?)</ol>',text,re.S)
        self.assertEqual(len(lists),1)
        self.assertEqual(lists[0].count('<li>'),4)

    def test_sources_are_exact_and_changed_claims_fail_closed(self):
        data=self.data()
        self.assertEqual(digest(data['sources'][13:]),builder.EMDK_SOURCES_SHA256)
        for n in range(13,17):
            for field in data['sources'][n]:
                bad=self.data();bad['sources'][n][field]+=' altered'
                with self.subTest(index=n,field=field),self.assertRaises((ValueError,KeyError)):
                    builder.render_html(bad)
        for field in data['emdk_source_provenance']:
            bad=self.data();bad['emdk_source_provenance'][field]='unverified'
            with self.subTest(field=field),self.assertRaises(ValueError):builder.render_html(bad)
        for field in ['emdk_proposal','emdk_proposal_sha256','emdk_scope']:
            bad=self.data();bad['language_review'][field]='ALL_REVIEWED'
            with self.subTest(field=field),self.assertRaises(ValueError):builder.render_html(bad)

    def test_fifth_navigation_and_read_only_boundary(self):
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            response=client.get('/documentation-proposals/')
            self.assertEqual(response.status_code,200)
            self.assertEqual(response.text.count('id="'+CID+'"'),1)
            self.assertEqual(response.text.count('href="#'+CID+'"'),2)
            self.assertEqual(client.get('/mobile-evidence/').text.count('href="/documentation-proposals/#'+CID+'"'),1)
            self.assertEqual(len(client.get('/api/cases').json()['cases']),7)
            self.assertEqual(client.get('/api/cases/'+CID).status_code,404)
            for path in ['/emdk-version/','/PROPOSAL.recovered.txt','/DELIVERABLE_MANIFEST.json',
                         '/INPUT_MANIFEST.json','/candidate.json','/evidence/grammarly-body.json',
                         '/evidence/case_provenance.json','/documentation-proposals/proposals.json']:
                self.assertEqual(client.get(path).status_code,404,path)
            for method in ['POST','PUT','PATCH','DELETE']:
                self.assertEqual(client.request(method,'/documentation-proposals/').status_code,404)
            self.assertEqual(client.post('/api/analyses',json={}).status_code,403)

    def test_no_private_sources_external_assets_or_extra_quotes(self):
        data=self.data();text=builder.render_html(data)
        self.assertEqual(sum(len(c.get('documentation_annotations', [])) for c in data['cases']),12)
        for value in ['app.grammarly.com','/workspace/','PROPOSAL.recovered.txt','grammarly-body.json',
                      'case_provenance.json','archive_path','author_name','Zebra_Forum_Backup_2026-10-26.zip']:
            self.assertNotIn(value,text)
        fifth=builder.render_case(data['cases'][4],data,5)
        self.assertNotIn('github.com',fifth)
        for tag,attrs in Parser(fifth).elements:
            self.assertNotIn(tag,{'script','form','input','iframe','img','object','embed'})
            if tag=='a' and attrs['href'].startswith('https://'):
                self.assertIn(attrs['href'],builder.ALLOWED_URLS)
                self.assertEqual(set(attrs['rel'].split()),{'noopener','noreferrer','external'})
