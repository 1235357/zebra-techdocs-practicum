"""Additive editorial record, separate question input and fixed public routes."""
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import mobile_evidence, vercel_runtime
from backend.app import SECURITY_HEADERS
from test_enterprise_browser_listener import (
    Elements, OLD_ARTICLES, TRANSITIONS_20261111, preservation_expectations_20261111,
)
from test_mobile_evidence_view import no_database_or_network, values
import re

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('scanner_state_builder',ROOT/'research-platform/tools/build_scanner_state_case.py')
builder = importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)
PRESERVED = {
'research-platform/frontend/mobile-evidence/enterprise-browser-listener.html':'c59a8d572033402ff54f07aeb576be5a83367244da395097c936517c29cf582c',
'research-platform/frontend/mobile-evidence/tc75-pair.html':'4bdc033a83565bf2e43eccb5243f14a0acfbb03ff5e23d3c745453f534af3222',
'research-platform/frontend/mobile-evidence/tc75-pair.json':'97d5d69a8b77d6e38c09271d5f7dbdf57b92cdc6be7d38d0bc2b9ea925828fdc',
}


class ScannerStateTests(unittest.TestCase):
    def setUp(self):
        self.data=builder.read_input(ROOT);self.questions=builder.load_questions(ROOT)

    def invalid(self,mutate,question=False):
        value=copy.deepcopy(self.questions if question else self.data);mutate(value)
        with self.assertRaises((ValueError,TypeError,KeyError,IndexError)):
            (builder.validate_questions if question else builder.validate)(value)

    def copy_inputs(self,root):
        for relative in (builder.INPUT,builder.QUESTIONS):
            p=root/relative;p.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/relative,p)

    def test_deterministic_exact_outputs(self):
        builder.build(ROOT,check=True);builder.build(ROOT,check=True,questions_only=True)
        generated=builder.outputs(ROOT);self.assertEqual(generated,builder.outputs(ROOT))
        self.assertEqual(set(generated),{name for _,name,_ in builder.ROUTES})
        for name,raw in generated.items():
            self.assertEqual((ROOT/builder.OUTPUT/name).read_bytes(),raw);self.assertTrue(raw.endswith(b'\n'));self.assertLess(len(raw),256*1024)
        projection=json.loads(generated['research-cases.json'])
        self.assertEqual(projection['records'],[self.data])
        self.assertEqual(projection['counts'],{'editorial_records':1,'verified_answers':0,'device_runs':0,'new_model_evaluations':0})
        self.assertEqual(projection['question_input_sha256'],builder.QUESTION_SHA256)
        self.assertEqual(generated['research-questions.json'],(ROOT/builder.QUESTIONS).read_bytes())

    def test_question_only_without_complete_record(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);p=root/builder.QUESTIONS;p.parent.mkdir(parents=True);shutil.copyfile(ROOT/builder.QUESTIONS,p)
            self.assertFalse((root/builder.INPUT).exists())
            with patch.object(builder,'read_input',side_effect=AssertionError('Complete input must not be read')):
                builder.build(root,questions_only=True)
                self.assertEqual(builder.outputs(root,questions_only=True),{'research-questions.json':(ROOT/builder.QUESTIONS).read_bytes()})
            self.assertEqual([x.name for x in (root/builder.OUTPUT).iterdir()],['research-questions.json'])

    def test_question_only_fields_and_answer_leaks_rejected(self):
        case=self.questions['cases'][0]
        self.assertEqual(set(case),{'record_id','source_url','question','reported_context','context_basis'})
        for mutate in [lambda q:q['cases'][0].update(answer='answer'),lambda q:q.update(sources=[]),lambda q:q['cases'][0].update(question='The answer is to resume.'),lambda q:q['cases'][0]['reported_context'].update(Android='13'),lambda q:q.update(partition='HELD_OUT'),lambda q:q['cases'].append(q['cases'][0]),lambda q:q.update(schema_version=True),lambda q:q['cases'][0].update(context_basis='VERIFIED')]:
            self.invalid(mutate,question=True)
        for token in ('IDLE','WAITING','SCANNING','RESUME_PLUGIN','registerfornotification','proposed wording','reply'):
            self.assertNotIn(token,case['question'])

    def test_status_promotions_rejected(self):
        for key in ('qa_answer_verified','gold','frozen_evaluation_admitted','model_input_used','root_cause_verified'):
            for value in (True,0,None):self.invalid(lambda d:d['status'].update({key:value}))
        for key in ('device_run','sdk_execution','model_evaluation','reader_evaluation','official_documentation_edit','zebra_approval','admission'):
            self.invalid(lambda d:d['status'].update({key:'PASS'}))
        self.invalid(lambda d:d.update(dataset_kind='GOLD_QA'))

    def test_source_provenance_and_version_drift_rejected(self):
        for mutate in [lambda d:d['sources'].reverse(),lambda d:d['sources'].append(d['sources'][0]),lambda d:d['sources'][0].update(url='https://example.org'),lambda d:d['sources'][0].update(version='11.0.0'),lambda d:d['sources'][0].update(http_status=True),lambda d:d['sources'][0].update(capture_bytes=True),lambda d:d['sources'][0].update(capture_sha256='0'*64),lambda d:d['sources'][0].update(historical_revision_verified=True),lambda d:d['sources'][0].update(exact_installed_patch_verified=True),lambda d:d['provenance'].update(live_forum_status='VERIFIED'),lambda d:d['provenance'].update(archive_member_git_blob='0'*40),lambda d:d.update(question_sha256='0'*64),lambda d:d['sources'][0].update(retrieved_at_utc='tomorrow')]:
            self.invalid(mutate)

    def test_closed_schemas_and_exact_content(self):
        for mutate in [lambda d:d.update(schema_version=True),lambda d:d.update(extra='private'),lambda d:d['provenance'].update(extra='private'),lambda d:d['proposal'].update(extra='private'),lambda d:d['sources'][0].update(extra='private'),lambda d:d['checkpoints'][0].update(extra='private'),lambda d:d['proposal']['paragraphs'].__setitem__(0,'Verified fix'),lambda d:d['limits'].pop(),lambda d:d['checkpoints'].reverse(),lambda d:d.update(record_id='other')]:
            self.invalid(mutate)

    def test_source_anchors_and_quote_budget(self):
        for note in self.data['annotations']:
            self.assertEqual(note['fragment'],builder.FRAGMENTS[note['source_id']]);self.assertLessEqual(2*len(note['quote'].split()),25)
        self.assertEqual(builder.FRAGMENTS['scanner-params'],'switch_scanner_params')
        for mutate in [lambda d:d['annotations'][1].update(fragment='switchscannerparams'),lambda d:d['proposal']['cross_links'][0].update(fragment='switchscannerparams'),lambda d:d['annotations'][0].update(quote='word '*13),lambda d:d['annotations'][0].update(quote='Other short quote'),lambda d:d['proposal'].update(fragment='parameters')]:self.invalid(mutate)

    def test_duplicate_and_nonfinite_json(self):
        for text in ('{"a":1,"a":2}','{"a":NaN}','{"a":Infinity}','{"a":-Infinity}'):
            with self.assertRaises(ValueError):json.loads(text,object_pairs_hook=builder.unique_object,parse_constant=builder.reject_constant)

    def test_hash_drift_and_oversize_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);self.copy_inputs(root)
            for relative,loader in ((builder.INPUT,builder.read_input),(builder.QUESTIONS,builder.load_questions)):
                p=root/relative;original=p.read_bytes();p.write_bytes(original+b' ')
                with self.assertRaisesRegex(ValueError,'digest mismatch'):loader(root)
                p.write_bytes(b'x'*32769)
                with self.assertRaisesRegex(ValueError,'oversized'):loader(root)
                p.write_bytes(original)

    def test_invalid_input_preserves_all_outputs(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);self.copy_inputs(root);(root/builder.INPUT).write_text('{}')
            out=root/builder.OUTPUT;out.mkdir(parents=True)
            for _,name,_ in builder.ROUTES:(out/name).write_bytes(b'PRESERVE')
            with self.assertRaises(ValueError):builder.build(root)
            self.assertTrue(all((out/name).read_bytes()==b'PRESERVE' for _,name,_ in builder.ROUTES))

    def test_symlink_components_and_traversal_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            parent=Path(temp);root=parent/'real';root.mkdir();alias=parent/'alias';alias.symlink_to(root,target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.fixed_path(alias/'child',builder.INPUT)
            self.copy_inputs(root)
            p=root/builder.INPUT;p.unlink();p.symlink_to(ROOT/builder.INPUT)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.read_input(root)
            for name in ('../escape','/absolute'):
                with self.assertRaisesRegex(ValueError,'Invalid fixed path'):builder.fixed_path(root,name)
            out=root/builder.OUTPUT;out.mkdir(parents=True);(out/'research-questions.json').symlink_to(ROOT/builder.QUESTIONS)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.build(root,questions_only=True)

    def test_all_output_paths_checked_before_writes(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);self.copy_inputs(root);out=root/builder.OUTPUT;out.mkdir(parents=True)
            (out/'research-questions.json').write_bytes(b'PRESERVE');(out/'research-cases.json').mkdir()
            with self.assertRaisesRegex(ValueError,'not a regular file'):builder.build(root)
            self.assertEqual((out/'research-questions.json').read_bytes(),b'PRESERVE')
            self.assertFalse((out/'scanner-state.html').exists())

    def test_escaping_and_allowlisted_links(self):
        d=copy.deepcopy(self.data);q=copy.deepcopy(self.questions);attack='<script>alert("x")</script>&'
        d['title']=attack;d['proposal']['paragraphs'][0]=attack;d['sources'][0]['title']=attack;d['annotations'][0]['quote']=attack;d['checkpoints'][0]['observation']=attack;q['cases'][0]['question']=attack
        for text in (builder.render(d,q),builder.render_index(d)):
            self.assertNotIn(attack,text);self.assertIn('&lt;script&gt;',text)
        with self.assertRaisesRegex(ValueError,'allowlist'):builder.link('javascript:alert(1)','bad')

    def test_semantic_html_and_public_content_boundary(self):
        for text in (builder.render(self.data,self.questions),builder.render_index(self.data)):
            parsed=Elements(text);self.assertEqual(len(parsed.ids),len(set(parsed.ids)))
            for href in parsed.links:
                if href.startswith('#'):self.assertIn(href[1:],parsed.ids)
                if href.startswith('http'):self.assertIn(href,builder.ALLOWED_URLS)
            self.assertTrue(all(tag not in ('script','iframe','form') for tag,_ in parsed.tags))
            self.assertTrue(all(not any(k.startswith('on') or k=='style' for k in attrs) for _,attrs in parsed.tags))
            for token in ('forum-topic__body','source-evidence/','/workspace/','Fireflies','PRIVATE_DEVELOPMENT'):
                self.assertNotIn(token,text)
        text=builder.render(self.data,self.questions)
        for token in ('403','Unknown','NOT_RUN','NOT_APPLIED','already addresses rapid','not held-out','switch_scanner_params','scanner_input_plugin'):
            self.assertIn(token,text)

    def test_existing_articles_datasets_and_reports_unchanged(self):
        effective = preservation_expectations_20261111(TRANSITIONS_20261111)
        for path,digest in {**effective,**PRESERVED}.items():self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),digest,path)
        text=(ROOT/'research-platform/frontend/mobile-evidence/documentation-proposals.html').read_text()
        actual={m.group(1):hashlib.sha256(m.group(0).encode()).hexdigest() for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>',text,re.S)}
        from test_tc21_receiver_profile import assert_collection
        assert_collection(self, actual)
        self.assertEqual({k: v for k, v in actual.items() if k != 'ZF-152088f63120d0f2'},OLD_ARTICLES);self.assertEqual(text.count('href="'+builder.ROUTE+'"'),1)
        self.assertEqual(text.count('href="/research-cases/"'),1)

    def test_fixed_get_bytes_headers_and_old_catalog(self):
        with no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            for route,name,media in builder.ROUTES:
                response=client.get(route);self.assertEqual(response.status_code,200);self.assertEqual(response.content,(ROOT/builder.OUTPUT/name).read_bytes());self.assertTrue(response.headers['content-type'].startswith(media))
                for key,value in SECURITY_HEADERS.items():self.assertEqual(response.headers[key],value)
                for method in ('HEAD','OPTIONS','TRACE','CONNECT','POST','PUT','PATCH','DELETE'):
                    self.assertEqual(client.request(method,route).status_code,404)
            self.assertEqual(len(client.get('/api/cases').json()['cases']),7)
            self.assertEqual(client.post('/api/analyses',json={}).status_code,403)

    def test_private_and_traversal_routes_denied(self):
        paths=('/research-platform/research-cases/scanner-state.json','/research-cases/scanner-state.json','/research-cases/source-evidence/','/research-cases/forum-00637.html',builder.ROUTE+'evidence.json','/research-cases/../.env','/research-cases/%2e%2e/.env','/research-cases/README.md')
        with no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            for path in paths:self.assertEqual(client.get(path).status_code,404,path)

    def test_wrong_host_and_missing_assets_fail_closed(self):
        with no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(host='wrong.example',branch='main',environment='production'))) as client:
            self.assertEqual(client.get('/api/health').status_code,503)
            for route,_,_ in builder.ROUTES:self.assertEqual(client.get(route).status_code,404)
        original=mobile_evidence._read_original_file
        for _,missing,_ in builder.ROUTES:
            def read(directory,parts,limit):
                if parts==[missing]:raise OSError('fixture missing asset')
                return original(directory,parts,limit)
            with no_database_or_network(),patch.object(mobile_evidence,'_read_original_file',side_effect=read),TestClient(vercel_runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
                self.assertEqual(client.get('/api/health').status_code,503)
                self.assertEqual(client.get(builder.ROUTE).status_code,404)


if __name__=='__main__':unittest.main()
