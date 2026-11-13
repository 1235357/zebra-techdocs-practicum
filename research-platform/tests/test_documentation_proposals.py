"""固定提案的生成、安全边界和主站导航；不作产品功能或修复验证。"""
import copy
import hashlib
from html.parser import HTMLParser
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import vercel_runtime as runtime
from backend.public_demo import create_public_demo_app
from backend.app import SECURITY_HEADERS
from test_mobile_evidence_view import values, no_database_or_network

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('documentation_proposals_builder', ROOT/'research-platform/tools/build_documentation_proposals.py')
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)
ROUTE = '/documentation-proposals/'

class Parser(HTMLParser):
    def __init__(self, text):
        super().__init__(); self.elements=[]; self.feed(text)
    def handle_starttag(self, tag, attrs):
        self.elements.append((tag,dict(attrs)))

class DocumentationProposalsBuildTests(unittest.TestCase):
    def fixture(self):
        temp=tempfile.TemporaryDirectory(prefix='zebra-doc-proposals-');self.addCleanup(temp.cleanup)
        root=Path(temp.name); p=root/builder.INPUT;p.parent.mkdir(parents=True);shutil.copyfile(ROOT/builder.INPUT,p)
        shutil.copyfile(ROOT/builder.ADDITIONAL_INPUT, root/builder.ADDITIONAL_INPUT)
        shutil.copyfile(ROOT/builder.TC21_INPUT, root/builder.TC21_INPUT)
        return root

    def test_checked_in_output_is_current(self):
        self.assertEqual(builder.build(ROOT,check=True),(str(builder.OUTPUT),))

    def test_page_update_date_is_explicit_and_distinct_from_source_dates(self):
        data = builder.read_input()
        text = builder.render_html(data)
        self.assertIn('<p class="eyebrow">PAGE UPDATED <time datetime="2026-11-11">11 NOV 2026 (UTC)</time> / READ-ONLY</p>', text)
        self.assertNotIn('<p class="eyebrow">10 NOV 2026 / READ-ONLY</p>', text)
        self.assertEqual([attrs['datetime'] for tag, attrs in Parser(text).elements if tag == 'time'], ['2026-11-11'])
        for key in ('source_provenance', 'ehs_source_provenance', 'emdk_source_provenance'):
            self.assertEqual(data[key]['forum_snapshot_date'], '2026-10-26')
            self.assertEqual(data[key]['official_text_review_date'], '2026-11-10')
        self.assertIn('On 2026-11-10 UTC, the official repository directory', text)

    def test_generation_is_deterministic_and_check_does_not_write(self):
        root=self.fixture();builder.build(root);p=root/builder.OUTPUT;before=p.read_bytes()
        builder.build(root);self.assertEqual(before,p.read_bytes());builder.build(root,check=True)
        p.write_bytes(b'STALE')
        with self.assertRaisesRegex(ValueError,'stale'):builder.build(root,check=True)
        self.assertEqual(p.read_bytes(),b'STALE')

    def test_exact_input_hash_is_required(self):
        root=self.fixture();p=root/builder.INPUT;p.write_bytes(p.read_bytes()+b' ')
        with self.assertRaisesRegex(ValueError,'digest'):builder.build(root)
        self.assertFalse((root/builder.OUTPUT).exists())

    def test_oversized_or_nonregular_inputs_fail_before_output(self):
        root=self.fixture();p=root/builder.INPUT;p.write_bytes(b'x'*(64*1024+1))
        with self.assertRaisesRegex(ValueError,'oversized'):builder.build(root)
        p.unlink();os.mkfifo(p)
        with self.assertRaisesRegex(ValueError,'input'):builder.build(root)
        self.assertFalse((root/builder.OUTPUT).exists())

    def test_symlink_components_and_output_are_rejected(self):
        root=self.fixture();p=root/builder.INPUT;p.unlink();p.symlink_to(ROOT/builder.INPUT)
        with self.assertRaisesRegex(ValueError,'Symlink'):builder.build(root)
        root=self.fixture();target=root/builder.OUTPUT;target.parent.mkdir(parents=True);outside=root/'outside';outside.write_bytes(b'UNTOUCHED');target.symlink_to(outside)
        with self.assertRaisesRegex(ValueError,'Symlink'):builder.build(root)
        self.assertEqual(outside.read_bytes(),b'UNTOUCHED')
        root=self.fixture();actual=root/'actual';actual.mkdir();(root/'research-platform/frontend').symlink_to(actual,target_is_directory=True)
        with self.assertRaisesRegex(ValueError,'Symlink'):builder.build(root)
        self.assertEqual(list(actual.iterdir()),[])

    def test_nonregular_output_fails(self):
        root=self.fixture();p=root/builder.OUTPUT;p.mkdir(parents=True)
        with self.assertRaisesRegex(ValueError,'regular'):builder.build(root)

    def test_scope_counts_and_run_promotions_fail_closed(self):
        for field,value in [('qa_admitted',True),('customer_scope_confirmed',True),('model_input',True),('root_cause_verified',True),('model_run','PASS'),('device_run','PASS'),('reader_evaluation','PASS'),('zebra_approval','APPROVED'),('official_documentation_edit','APPLIED')]:
            for index in (0,1,2,3,4):
                d=builder.read_input();d['cases'][index][field]=value
                with self.subTest(field=field,index=index),self.assertRaises(ValueError):builder.render_html(d)
        for mutate in [lambda d:d['counts'].update(software_documentation_proposals=6),lambda d:d['cases'][0].update(scope_status='UNREVIEWED'),lambda d:d['cases'].append(copy.deepcopy(d['cases'][0])),lambda d:d['source_provenance'].update(new_question_admissions=2)]:
            d=builder.read_input();mutate(d)
            with self.assertRaises(ValueError):builder.render_html(d)

    def test_evidence_and_case_links_cannot_cross_join(self):
        for mutate in [lambda d:d['cases'][0].update(evidence_ids=['D1','D2']),lambda d:d['cases'][0].update(source_url='https://developer.zebra.com/other'),lambda d:d['sources'][0].update(url=builder.SOURCE_URLS['D4']),lambda d:d['cases'][0].update(target_document_id='D4')]:
            d=builder.read_input();mutate(d)
            with self.assertRaises(ValueError):builder.render_html(d)

    def test_exact_source_allowlist_rejects_new_or_active_urls(self):
        for url in builder.ALLOWED_URLS:self.assertIn('rel="noopener noreferrer external"',builder.source_link(url,'source'))
        for url in ['javascript:alert(1)','https://techdocs.zebra.com/other/','https://techdocs.zebra.com:443/path','https://github.com/private/repo','https://techdocs.zebra.com/emdk-for-android/13-0/guide/setup/?token=x']:
            with self.assertRaises(ValueError):builder.source_link(url,'source')

    def test_all_source_and_copy_text_is_escaped(self):
        d=builder.read_input();attack='<script>alert("x")</script><img src=x onerror="bad()">&'
        d['copy']['hero_title']=attack;d['cases'][0]['reported_problem']=attack;d['sources'][0]['title']=attack
        text=builder.render_html(d);self.assertIn('&lt;script&gt;',text);self.assertNotIn(attack,text)
        self.assertFalse(any(tag in ('script','img') for tag,_ in Parser(text).elements))

    def test_five_software_proposals_have_versioned_annotations(self):
        d=builder.read_input();text=builder.render_html(d);p=Parser(text)
        self.assertEqual([a['id'] for t,a in p.elements if t=='article'],list(builder.CASE_IDS + builder.ADDITIONAL_CASE_IDS + (builder.TC21_CASE_ID,)))
        self.assertEqual(sum(t=='details' for t,a in p.elements),0)
        self.assertEqual(set(builder.SOURCE_URLS),{'D3','D4','D5','D6','D7','D8','D9','D10','B62-D1','B62-D2','B62-D3','EHS40-D1','EHS40-D2','EMDK14-D1','EMDK14-D2','EMDK14-D3','EMDK14-D4'})
        for token in ('EMDK-based app-update flow','Windows PC','Device Manager','MX 11.3','StageNow 5.6','NOT_RUN','NONE','NOT APPLIED','DataWedge 7.2.5','TC520K','TC20/TC25','DataWedge 7.3','Android 8.1 Oreo'):
            self.assertIn(token,text)
        for token in ('RFID','ZF-591fcb7c1d264bcd','2.0.5.214'):
            self.assertNotIn(token,text)
        self.assertEqual(len(d['cases']),5)
        self.assertTrue(all(c['customer_scope_confirmed'] is False for c in d['cases']))
        notes=d['cases'][1]['documentation_annotations']
        self.assertEqual([n['source_id'] for n in notes],['D8','D9','D10'])
        for n in notes:
            self.assertIn(builder.escaped(n['original_excerpt']),text)
            self.assertIn(builder.escaped(n['editorial_note']),text)
            source=next(source for source in d['sources'] if source['id']==n['source_id'])
            self.assertIn(builder.escaped(source['version'])+' · '+builder.escaped(n['location']),text)
            self.assertLess(len(n['original_excerpt'].split()),80)

    def test_annotations_are_bounded_joined_and_escaped(self):
        for mutate in [lambda d:d['cases'][1].update(documentation_annotations=[]),lambda d:d['cases'][1]['documentation_annotations'][0].update(source_id='D3'),lambda d:d['cases'][1]['documentation_annotations'][0].update(extra='unreviewed'),lambda d:d['cases'][1]['documentation_annotations'][0].update(original_excerpt='word '*80),lambda d:d['cases'][1]['documentation_annotations'][0].update(location=''),lambda d:d['cases'][1]['documentation_annotations'].reverse(),lambda d:d['cases'][0].update(documentation_annotations=d['cases'][1]['documentation_annotations'])]:
            d=builder.read_input();mutate(d)
            with self.assertRaises(ValueError):builder.render_html(d)
        d=builder.read_input();d['cases'][1]['documentation_annotations'][0]['original_excerpt']='word '*79
        self.assertIn('word ',builder.render_html(d))
        d=builder.read_input();attack='<img src=x onerror="bad()">'
        for k in ('location','original_excerpt','editorial_note'):d['cases'][1]['documentation_annotations'][0][k]=attack
        text=builder.render_html(d)
        self.assertNotIn(attack,text);self.assertIn('&lt;img',text)
        self.assertFalse(any(t=='img' for t,a in Parser(text).elements))

    def test_no_active_content_external_assets_or_broken_internal_anchors(self):
        d=builder.read_input();p=Parser(builder.render_html(d));ids=[a['id'] for _,a in p.elements if 'id' in a]
        self.assertEqual(len(ids),len(set(ids)));self.assertEqual(sum(t=='h1' for t,_ in p.elements),1)
        for tag,a in p.elements:
            self.assertNotIn(tag,{'script','style','form','input','iframe','img','object','embed','base','video','audio'})
            self.assertNotIn('style',a);self.assertFalse(any(k.startswith('on') for k in a))
            if tag=='link':self.assertEqual(a,{'rel':'stylesheet','href':'/mobile-evidence/style.css'})
            if tag=='a':
                href=a['href']
                if href.startswith('#'):self.assertIn(href[1:],ids)
                elif href.startswith('https://'):
                    self.assertIn(href,builder.ALLOWED_URLS);self.assertEqual(a['target'],'_blank');self.assertEqual(set(a['rel'].split()),{'noopener','noreferrer','external'})
                else:self.assertIn(href,{'/','/mobile-evidence/#case-index','/documentation-proposals/enterprise-browser-listener/','/documentation-proposals/scanner-state/','/research-cases/'})

class DocumentationProposalsRouteTests(unittest.TestCase):
    def test_main_navigation_route_assets_and_security_headers(self):
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            response=client.get(ROUTE);self.assertEqual(response.status_code,200);self.assertEqual(response.content,(ROOT/builder.OUTPUT).read_bytes())
            for key,value in SECURITY_HEADERS.items():self.assertEqual(response.headers[key],value)
            self.assertEqual(client.get('/mobile-evidence/style.css').status_code,200)
            home=client.get('/case-review/').text;index=client.get('/mobile-evidence/').text
            self.assertIn('href="'+ROUTE+'#case-index"',home)
            for cid in builder.CASE_IDS:self.assertIn('href="'+ROUTE+'#'+cid+'"',index)
            self.assertNotIn('/documentation-proposals/#ZF-591fcb7c1d264bcd',index)
            self.assertNotIn('RFID material remains',home)
            self.assertEqual(client.get('/api/health').json(),{'status':'ok','mode':'PUBLIC_READ_ONLY','persistentStorage':False})

    def test_original_case_articles_and_question_inputs_are_unchanged(self):
        expected={'ZF-13bfdb2fe504ac65':'01eccd145ab3c7940bd570d0c4f744f085134feb8b118bb02e92aba3cff9d3af','ZF-1b034c8f202807a0':'9d236f8ff1b006d7330b94d81a3d07125e693eb5a7ee6cf53a41cd0d4de84fda'}
        text=(ROOT/'research-platform/frontend/mobile-evidence/index.html').read_text()
        actual={m.group(1):hashlib.sha256(m.group(0).encode()).hexdigest() for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>',text,re.S)}
        self.assertEqual(actual,expected)
        raw=(ROOT/'research-platform/frontend/mobile-evidence/question-only.json').read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(),'5264d6bdf89f4bf61f6bae4b094061e42668e2d908abdfef16271cfb5980d4d7')

    def test_model_workspace_is_unchanged_and_no_new_case_admission(self):
        with TestClient(create_public_demo_app(enable_original_snapshot=True)) as old:
            paths=['/api/cases','/app.js','/review-workspace.js','/concept-demo.js'];paths += ['/api/cases/'+row['id'] for row in old.get('/api/cases').json()['cases']]
            expected={p:old.get(p).content for p in paths}
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            for path,raw in expected.items():self.assertEqual(client.get(path).content,raw,path)
            self.assertEqual(len(client.get('/api/cases').json()['cases']),7)
            for cid in builder.CASE_IDS:self.assertEqual(client.get('/api/cases/'+cid).status_code,404)

    def test_no_raw_data_or_write_endpoints(self):
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as c:
            for method in ('POST','PUT','PATCH','DELETE'):self.assertEqual(c.request(method,ROUTE,content=b'{}').status_code,404)
            self.assertEqual(c.post('/api/analyses',json={}).status_code,403)
            for path in ['/documentation-proposals/proposals.json','/research-platform/documentation-proposals/proposals.json','/mobile-evidence/documentation-proposals.html','/documentation-proposals/../proposals.json','/.env']:
                self.assertEqual(c.get(path).status_code,404,path)

    def test_wrong_host_and_review_gate_remain_closed(self):
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(host='wrong.invalid',branch='main',environment='production'))) as c:
            self.assertEqual(c.get(ROUTE).status_code,404)
            self.assertEqual(c.get('/api/health').status_code,503)
        for config in [values(branch=runtime.MAIN_ROUTING_REVIEW_BRANCH,environment='production'),values(branch=runtime.MAIN_ROUTING_REVIEW_BRANCH,environment='preview')]:
            with no_database_or_network(),TestClient(runtime.create_vercel_app(config)) as c:self.assertEqual(c.get(ROUTE).status_code,503)
        with no_database_or_network(),TestClient(runtime.create_vercel_app(values(branch='other',environment='production'))) as c:self.assertEqual(c.get(ROUTE).status_code,404)

if __name__=='__main__':unittest.main()
