"""Immutable exploratory text, truthful scope and fixed read-only projection."""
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
from test_mobile_evidence_view import no_database_or_network, values
from test_enterprise_browser_listener import Elements
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('tc75_builder',ROOT/'research-platform/tools/build_tc75_pair.py')
builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)

class TC75PairTests(unittest.TestCase):
    def setUp(self):self.data=builder.read_input(ROOT)
    def invalid(self,mutate):
        data=copy.deepcopy(self.data);mutate(data)
        with self.assertRaises((ValueError,TypeError,KeyError)):builder.validate(data)
    def test_exact_deterministic_projection(self):
        builder.build(ROOT,check=True);self.assertEqual(builder.outputs(ROOT),builder.outputs(ROOT))
        for name,raw in builder.outputs(ROOT).items():
            self.assertEqual(raw,(ROOT/builder.OUTPUT/name).read_bytes());self.assertLess(len(raw),256*1024)
        projection=json.loads(builder.outputs(ROOT)['tc75-pair.json']);self.assertEqual(projection['record'],self.data)
        self.assertEqual(projection['reviewed_input_sha256'],hashlib.sha256((ROOT/builder.INPUT).read_bytes()).hexdigest())
    def test_complete_original_inputs_outputs_and_counts(self):
        self.assertEqual([r['output_words'] for r in self.data['runs']],[153,146])
        for run,input_hash,output_hash in zip(self.data['runs'],['a39bfd989d728091140d7c9ef0956a54a055e728e78ca5f12a66f28d79f32e53','db98f794d9092fe2ebe6b2639d86598b0f5dc0bb740f0aada3c53501f65af3d2'],['9984bd149b7f9128bc4d85095b1d9bd1c0578219111966c25de1302ea66cf0ae','af34f942b76de8e318e4aa8266ccb6fbfa1a1246b0d36fa3de0f57afc233d5fb']):
            self.assertEqual(builder.digest(run['prompt'].encode()),input_hash);self.assertEqual(builder.digest(run['output'].encode()),output_hash)
            self.assertEqual(len(run['output'].split()),run['output_words']);self.assertLessEqual(run['output_words'],160)
            self.assertIn(builder.esc(run['output']),builder.render(self.data));self.assertIn(builder.esc(run['prompt']),builder.render(self.data))
    def test_no_scope_promotions_or_new_fields(self):
        p=self.data['protocol']
        for k in p:
            self.invalid(lambda d,k=k:d['protocol'].update({k:'PROMOTED'}))
        for mutation in [lambda d:d.update(schema_version=True),lambda d:d.update(private_note='secret'),lambda d:d['runs'][0].update(output='Corrected answer'),lambda d:d['runs'][0].update(prompt='Changed prompt'),lambda d:d['runs'][0].update(output_words=True),lambda d:d['runs'][0].update(label='Winner'),lambda d:d['runs'].reverse(),lambda d:d['runs'].append(d['runs'][0]),lambda d:d['source'].update(http_status=True),lambda d:d['source'].update(version='6.2.24 verified'),lambda d:d['source'].update(capture_bytes=0),lambda d:d['source'].update(url='https://other.example'),lambda d:d['source'].update(capture_sha256='0'*64),lambda d:d['reviews'][0]['a'].update(status='ACCURATE'),lambda d:d['reviews'][0]['a'].update(coverage='contradicted'),lambda d:d['reviews'][0]['a'].update(quote='invented'),lambda d:d['criteria'].pop(),lambda d:d['limitations'].clear(),lambda d:d['findings'].append('General superiority')]:self.invalid(mutation)
    def test_review_classifications_are_partial_not_scores(self):
        self.assertEqual([r['a']['status'] for r in self.data['reviews']],['SUPPORTED']+['NOT_ADDRESSED']*5)
        self.assertEqual([r['b']['status'] for r in self.data['reviews']],['SUPPORTED']*4+['NOT_ADDRESSED']*2)
        self.assertEqual(self.data['reviews'][1]['a']['coverage'],'conditional_not_triggered')
        self.assertNotIn('score',self.data)
    def test_duplicate_nonfinite_json(self):
        for raw in ['{"x":1,"x":2}','{"x":NaN}','{"x":Infinity}','{"x":-Infinity}']:
            with self.assertRaises(ValueError):json.loads(raw,object_pairs_hook=builder.unique_object,parse_constant=builder.reject_constant)
    def test_invalid_input_preserves_outputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);inp=root/builder.INPUT;inp.parent.mkdir(parents=True);inp.write_text('{}');out=root/builder.OUTPUT;out.mkdir(parents=True)
            for n in ('tc75-pair.html','tc75-pair.json'):(out/n).write_bytes(b'PRESERVE')
            with self.assertRaisesRegex(ValueError,'digest mismatch'):builder.build(root)
            for n in ('tc75-pair.html','tc75-pair.json'):self.assertEqual((out/n).read_bytes(),b'PRESERVE')
    def test_symlink_and_path_escape_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            parent=Path(tmp);real=parent/'real';real.mkdir();alias=parent/'alias';alias.symlink_to(real,target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.fixed_path(alias/'child',builder.INPUT)
            (real/'research-platform').symlink_to(ROOT/'research-platform',target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.read_input(real)
            for p in ('../escape','/absolute'):
                with self.assertRaisesRegex(ValueError,'Invalid fixed path'):builder.fixed_path(real,p)
    def test_oversize_nonregular_and_output_symlink(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);inp=root/builder.INPUT;inp.parent.mkdir(parents=True);inp.write_bytes(b'x'*65537)
            with self.assertRaisesRegex(ValueError,'oversized'):builder.read_input(root)
            shutil.copyfile(ROOT/builder.INPUT,inp);out=root/builder.OUTPUT;out.mkdir(parents=True);(out/'tc75-pair.html').write_bytes(b'PRESERVE');(out/'tc75-pair.json').mkdir()
            with self.assertRaisesRegex(ValueError,'not regular'):builder.build(root)
            self.assertEqual((out/'tc75-pair.html').read_bytes(),b'PRESERVE')
            (out/'tc75-pair.json').rmdir();(out/'tc75-pair.json').symlink_to(inp)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.build(root)
            self.assertEqual((out/'tc75-pair.html').read_bytes(),b'PRESERVE')
    def test_escaping_and_no_active_or_private_content(self):
        data=copy.deepcopy(self.data);attack='<script>alert("x")</script>&';data['title']=attack;data['runs'][0]['output']=attack;data['reviews'][0]['a']['note']=attack
        text=builder.render(data);self.assertNotIn(attack,text);self.assertIn('&lt;script&gt;',text)
        text=builder.render(self.data);parsed=Elements(text);self.assertEqual(len(parsed.ids),len(set(parsed.ids)))
        for tag,attrs in parsed.tags:
            self.assertNotIn(tag,('script','form','iframe'));self.assertFalse(any(k.startswith('on') or k=='style' for k in attrs))
        for href in parsed.links:
            if href.startswith('#'):self.assertIn(href[1:],parsed.ids)
            elif href.startswith('http'):self.assertIn(href,builder.ALLOWED_URLS)
        for forbidden in ('Fireflies','Filip','Huysmans','/root/advance_','source-evidence/','PRIVATE_DEVELOPMENT_REVIEW_PACKET'):
            self.assertNotIn(forbidden,text)
        for phrase in ('not true blinding','not independently authenticated','not an accuracy score','Not a ChatGPT Instant/Pro comparison','not a corrected answer','not establish that supplied context caused'):
            self.assertIn(phrase,text)
        with self.assertRaisesRegex(ValueError,'allowlist'):builder.link('javascript:alert(1)','bad')
    def test_fixed_readonly_routes_and_catalog(self):
        with no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            for suffix,name in [('', 'tc75-pair.html'),('evidence.json','tc75-pair.json'),('style.css','tc75-pair.css')]:
                route=builder.ROUTE+suffix;r=client.get(route);self.assertEqual(r.status_code,200);self.assertEqual(r.content,(ROOT/builder.OUTPUT/name).read_bytes())
                for key,value in SECURITY_HEADERS.items():
                    if key!='Content-Security-Policy':self.assertEqual(r.headers[key],value)
                for method in ('HEAD','OPTIONS','TRACE','CONNECT','POST','PUT','PATCH','DELETE'):self.assertEqual(client.request(method,route).status_code,404)
            self.assertEqual(len(client.get('/api/cases').json()['cases']),7)
            import re
            from test_tc21_receiver_profile import assert_collection
            collection = client.get('/documentation-proposals/').text
            articles = {m.group(1): hashlib.sha256(m.group(0).encode()).hexdigest()
                        for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>', collection, re.S)}
            assert_collection(self, articles)
            self.assertEqual(collection.count('<article'), 8)
            self.assertEqual(client.post('/api/analyses',json={}).status_code,403)
            self.assertIn('href="/method-comparison/tc75/"',client.get('/method-analysis/').text)
            for path in ('dw62-api.html','source-evidence/','REFERENCE_CHECKS.md','run-a.receipt.json','tc75-pair.json'):
                self.assertEqual(client.get(builder.ROUTE+path).status_code,404)
            self.assertEqual(client.get('/research-platform/method-comparison/tc75-pair.json').status_code,404)
    def test_wrong_host_missing_assets_fail_closed(self):
        with no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(host='wrong.example',branch='main',environment='production'))) as client:
            self.assertEqual(client.get('/api/health').status_code,503);self.assertEqual(client.get(builder.ROUTE).status_code,404)
        original=mobile_evidence._read_original_file
        for missing in ('tc75-pair.html','tc75-pair.json','tc75-pair.css'):
            def read(directory,parts,limit):
                if parts==[missing]:raise OSError('fixture missing asset')
                return original(directory,parts,limit)
            with patch.object(mobile_evidence,'_read_original_file',side_effect=read),no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
                self.assertEqual(client.get('/api/health').status_code,503);self.assertEqual(client.get(builder.ROUTE).status_code,404)
if __name__=='__main__':unittest.main()
