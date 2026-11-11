"""Aggregate-only publication, bounded local planner and fixed production routes."""
import copy
import importlib.util
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import mobile_evidence as report, vercel_runtime
from backend.contracts import StartupError
from test_mobile_evidence_view import no_database_or_network, values

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('batch_builder',ROOT/'research-platform/tools/build_batch_review.py')
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)

class BatchReviewTests(unittest.TestCase):
    def setUp(self):self.data=b.read_public(ROOT)
    def invalid(self,mutate):
        data=copy.deepcopy(self.data);mutate(data)
        with self.assertRaises((ValueError,TypeError,KeyError,IndexError)):b.validate_public(data)

    def test_exact_deterministic_public_outputs(self):
        b.build(ROOT,check=True)
        self.assertEqual(b.outputs(ROOT),b.outputs(ROOT))
        self.assertEqual(b.outputs(ROOT)['data.json'],(ROOT/b.INPUT).read_bytes())
        self.assertEqual(b.digest(b.outputs(ROOT)['data.json']),b.INPUT_SHA256)

    def test_global_totals_and_partition(self):
        self.assertEqual(len(self.data['batches']),143)
        self.assertEqual([x['counts']['records'] for x in self.data['batches']],[20]*142+[14])
        self.assertEqual(sum(x['counts']['records'] for x in self.data['batches']),2854)
        self.assertEqual(self.data['totals']['preliminary_artifacts'],50)
        self.assertEqual(self.data['totals']['integrated_preliminary'],34)
        self.assertEqual(self.data['totals']['standalone_preliminary'],16)

    def test_group_filter_denominators_not_individual_matches(self):
        for key,groups,contained in [('quality_flags',102,2040),('version_mentions',115,2300),('unreviewed_document_links',36,720),('preliminary_artifacts',34,680),('public_proposals',9,180)]:
            selected=[x for x in self.data['batches'] if x['counts'][key]>0]
            self.assertEqual((len(selected),sum(x['counts']['records'] for x in selected)),(groups,contained))

    def test_bool_float_negative_and_changed_counts_refused(self):
        for val in (True,20.0,-1,21,None,'20'):
            self.invalid(lambda d:d['batches'][0]['counts'].update(records=val))
        self.invalid(lambda d:d['totals'].update(records=True))
        self.invalid(lambda d:d.update(schema_version=True))
        self.invalid(lambda d:d['batches'][0]['counts'].update(quality_flags=1))

    def test_closed_schema_and_status_invention_refused(self):
        for mutate in [lambda d:d.update(private_records=[]),lambda d:d['scope'].update(admitted='true'),lambda d:d['totals'].update(completed=2854),lambda d:d['batches'][0].update(source_url='private'),lambda d:d['batches'][0]['counts'].update(gold=0),lambda d:d.update(partition_id='historical'),lambda d:d['scope'].update(source_clearance='CLEARED')]:self.invalid(mutate)

    def test_link_injection_reorder_and_membership_refused(self):
        linked=next(i for i,x in enumerate(self.data['batches']) if x['public_proposal_links'])
        for mutate in [lambda d:d['batches'][linked]['public_proposal_links'][0].update(url='https://example.com'),lambda d:d['batches'][linked]['public_proposal_links'][0].update(title='<script>'),lambda d:d['batches'].reverse(),lambda d:d['batches'][0].update(batch_id='SP-002'),lambda d:d['batches'].pop()]:self.invalid(mutate)

    def test_json_duplicate_and_nonfinite_refused(self):
        for raw in (b'{"a":1,"a":2}',b'{"a":NaN}',b'{"a":Infinity}'):
            with self.assertRaises(ValueError):b.decode(raw)

    def test_default_build_never_reads_private_inputs(self):
        with patch.object(b,'verify_private_inputs',side_effect=AssertionError('private source read')),patch.object(b,'derive_plan',side_effect=AssertionError('private planner')):b.build(ROOT,check=True)

    def test_public_input_tampering_and_missing_refused(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);p=root/b.INPUT;p.parent.mkdir(parents=True)
            with self.assertRaises(OSError):b.read_public(root)
            p.write_bytes((ROOT/b.INPUT).read_bytes()+b' ')
            with self.assertRaises(ValueError):b.read_public(root)

    def test_regular_file_read_guards(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);p=root/'input';p.write_bytes(b'abc')
            self.assertEqual(b.read_bytes(p,3),b'abc')
            with self.assertRaises(ValueError):b.read_bytes(p,2)
            link=root/'link';link.symlink_to(p)
            with self.assertRaises(ValueError):b.read_bytes(link,3)
            with self.assertRaises(ValueError):b.read_bytes(root,3)
            fifo=root/'fifo';os.mkfifo(fifo)
            with self.assertRaises(ValueError):b.read_bytes(fifo,3)
            hard=root/'hard';os.link(p,hard)
            with self.assertRaises(ValueError):b.read_bytes(hard,3)

    def test_source_root_and_source_digest_guards(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);p=root/'input';p.write_bytes(b'abc')
            self.assertEqual(b.source_read(p,root,b.digest(b'abc'),3,{}),b'abc')
            for source_root,sha,size in [(root/'other',b.digest(b'abc'),3),(root,'0'*64,3),(root,b.digest(b'abc'),True),(root,b.digest(b'abc'),4)]:
                with self.assertRaises(ValueError):b.source_read(p,source_root,sha,size,{})
            with self.assertRaises(ValueError):b.checked_path(root/'x/../input')

    def test_artifact_locator_record_identity_and_digest(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);p=root/'artifact.json';record={'record_id':'ZF-test','value':'fixture'};raw=b.encoded({'records':[record]});p.write_bytes(raw)
            item={'record_id':'ZF-test','artifact':{'path':str(p),'bytes':len(raw),'sha256':b.digest(raw),'record_canonical_sha256':b.digest(b.canonical(record)),'json_pointer':'/records/0'}}
            b.verify_artifact(item,root,{})
            for key,value in [('json_pointer','/records/01'),('json_pointer','/records/1'),('json_pointer','/__proto__/0'),('record_canonical_sha256','0'*64)]:
                changed=copy.deepcopy(item);changed['artifact'][key]=value
                with self.assertRaises(ValueError):b.verify_artifact(changed,root,{})
            changed=copy.deepcopy(item);changed['record_id']='other'
            with self.assertRaises(ValueError):b.verify_artifact(changed,root,{})

    def test_jsonl_artifact_locator_and_boolean_line(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);p=root/'records.jsonl';record={'case_id':'ZF-test'};raw=b.canonical(record)+b'\n';p.write_bytes(raw)
            item={'record_id':'ZF-test','artifact':{'path':str(p),'bytes':len(raw),'sha256':b.digest(raw),'record_canonical_sha256':b.digest(b.canonical(record)),'line_1based':1}}
            b.verify_artifact(item,root,{})
            for val in (True,0,2):
                item['artifact']['line_1based']=val
                with self.assertRaises(ValueError):b.verify_artifact(item,root,{})

    def test_private_bridge_tampering_fails_before_source_read(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);bridge=root/'bridge';bridge.write_bytes(b'{}')
            with patch.object(b,'source_read',side_effect=AssertionError('source read before bridge pin')):
                with self.assertRaises(ValueError):b.verify_private_inputs(root/'index',bridge,root)

    def fake_private_result(self,source):return self.data,[{'record_id':'fixture','batch_id':'SP-001'}],{'verified_source_files':12},[source]

    def test_private_output_constraints_permissions_and_receipt(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);source=root/'sources/input';source.parent.mkdir();source.write_text('fixture');repo=root/'repo';repo.mkdir();out=root/'output'
            with patch.object(b,'private_result',return_value=self.fake_private_result(source)):
                receipt=b.plan('s','b',root,out,repository_root=repo)
                self.assertEqual(receipt['model_run'],'NOT_RUN');self.assertEqual(receipt['historical_queue_equality'],'NOT_REVERIFIED_BY_PLANNER')
                self.assertEqual(out.stat().st_mode&0o777,0o700)
                self.assertEqual({p.stat().st_mode&0o777 for p in out.iterdir()},{0o600})
                for bad in (out,repo/'inside',source.parent/'inside',root):
                    with self.assertRaises(ValueError):b.plan('s','b',root,bad,repository_root=repo)

    def test_input_failure_creates_no_output_and_write_failure_no_receipt(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);out=root/'output';source=root/'sources/input';source.parent.mkdir();source.write_text('fixture');repo=root/'repo';repo.mkdir()
            with patch.object(b,'private_result',side_effect=ValueError('bad source')):
                with self.assertRaises(ValueError):b.plan('s','b',root,out,repository_root=repo)
            self.assertFalse(out.exists())
            with patch.object(b,'private_result',return_value=self.fake_private_result(source)),patch.object(b,'write_new',side_effect=OSError('disk full')):
                with self.assertRaises(OSError):b.plan('s','b',root,out,repository_root=repo)
            self.assertFalse((out/'receipt.json').exists())

    def test_private_output_replacement_cannot_redirect_writes(self):
        for stage in ('public-aggregate.json','private-record-map.jsonl','receipt.json'):
            with self.subTest(stage=stage),tempfile.TemporaryDirectory() as t:
                root=Path(t);source=root/'sources/input';source.parent.mkdir();source.write_text('fixture');repo=root/'repo';repo.mkdir();out=root/'output';moved=root/'moved';real_write=b.write_new
                def replace_then_write(name,raw,*,directory_fd):
                    if name==stage:
                        out.rename(moved);out.symlink_to(repo,target_is_directory=True)
                    return real_write(name,raw,directory_fd=directory_fd)
                with patch.object(b,'private_result',return_value=self.fake_private_result(source)),patch.object(b,'write_new',side_effect=replace_then_write):
                    with self.assertRaises(ValueError):b.plan('s','b',root,out,repository_root=repo)
                self.assertEqual(list(repo.iterdir()),[])
                self.assertFalse((moved/'receipt.json').exists())
                self.assertTrue((moved/'public-aggregate.json').is_file())

    def test_exact_selection_not_model_input(self):
        with patch.object(b,'private_result',return_value=(self.data,[{'batch_id':'SP-001','record_id':'fixture'}],{},[])):
            result=b.select_batch('s','b','r','SP-001');self.assertEqual(len(result['records']),1);self.assertIn('NOT_REVIEW',result['operation']);self.assertIn('NOT_UPLOAD',result['restriction'])
            for val in ('sp-001','SP-000','SP-144','SP-001/../','SP-01'):
                with self.assertRaises(ValueError):b.select_batch('s','b','r',val)

    def test_public_route_bytes_security_and_private_paths_absent(self):
        with no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(branch="main",environment="production"))) as client:
            for route,name,media in b.ROUTES:
                response=client.get(route);self.assertEqual(response.status_code,200);self.assertEqual(response.content,(ROOT/b.OUTPUT/name).read_bytes());self.assertIn(media,response.headers['content-type']);self.assertEqual(response.headers['x-content-type-options'],'nosniff')
                self.assertEqual(client.post(route,json={}).status_code,404)
            for route in ('/batch-review/private-record-map.jsonl','/batch-review/bridge.json','/batch-review/receipt.json','/batch-review/aggregate.json','/batch-review/../tools/build_batch_review.py','/private-inputs/bridge.json'):
                self.assertEqual(client.get(route).status_code,404)
            self.assertIn('/batch-review/',client.get('/research-cases/').text)

    def test_unconfigured_runtime_does_not_read_new_assets(self):
        with patch.object(report,'_batch_review_assets',side_effect=AssertionError('untrusted assets')),TestClient(vercel_runtime.create_vercel_app({})) as client:self.assertEqual(client.get('/batch-review/').status_code,404)

    def test_asset_loader_rejects_symlink_and_oversize(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);dest=root/'frontend/batch-review';dest.mkdir(parents=True)
            for _,name,_ in b.ROUTES:shutil.copyfile(ROOT/b.OUTPUT/name,dest/name)
            with patch.object(report,'ROOT',root):
                self.assertEqual(set(report._batch_review_assets()),{x[0] for x in b.ROUTES})
                p=dest/'data.json';p.unlink();p.symlink_to(ROOT/b.OUTPUT/'data.json')
                with self.assertRaises(StartupError):report._batch_review_assets()
                p.unlink();p.write_bytes(b'x'*(256*1024+1))
                with self.assertRaises(StartupError):report._batch_review_assets()

    def test_html_scope_and_accessibility(self):
        text=b.render(self.data)
        for token in ('aria-live="polite"','role="alert"','<noscript>','for="batch-filter"','for="batch-search"','not a reconstruction','not a live forum','not verified','local-only','not records that individually','not completed quality/privacy review'):
            self.assertIn(token,text)
        for forbidden in ('/workspace/','source_url','archive_member','screening_row_sha256','record_canonical_sha256','<iframe','onclick='):self.assertNotIn(forbidden,text)

if __name__=='__main__':unittest.main()
