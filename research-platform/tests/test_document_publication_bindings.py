"""Approval-binding unit fixtures plus pinned real observation integrity; no model calls."""
from copy import deepcopy
from pathlib import Path
import json
from hashlib import sha256
import tempfile
import unittest
from backend.contracts import StartupError, canonical_json
from backend.research_contracts import validate_projection, load_research, hash_text, assemble_model_input, strict_eligible
from backend.research_public import PublicResearch
from test_research_contracts import completed, fixture
ROOT=Path(__file__).resolve().parents[1]

def bind(data):
    data['schemaVersion']=2; data['documentPublicationBindings']=[]
    for case in data['cases']:
        for condition in case['conditions']:
            for doc in condition['documents']:
                receipt=next(r for r in data['publicationReceipts'] if r['id']==doc['publicationReviewId'])
                doc['publicationReviewId']=None; snap=hash_text(canonical_json(doc));receipt['artifactSha256s'].append(snap)
                data['documentPublicationBindings'].append(dict(id='BIND-'+str(len(data['documentPublicationBindings'])),caseId=case['id'],conditionId=condition['id'],documentId=doc['id'],contentSha256=doc['contentSha256'],documentSnapshotSha256=snap,publicationReviewId=receipt['id']))
            condition['documentPacketSha256']=hash_text(canonical_json(condition['documents']))
            condition['modelInputText']=assemble_model_input(case['question'],condition['neutralInstructions'],condition['documents'])
            condition['modelInputSha256']=hash_text(condition['modelInputText'])
            next(r for r in data['publicationReceipts'] if r['id']==case['publicationReviewId'])['artifactSha256s'].append(condition['modelInputSha256'])
            for run in case['runs']:
                if run['conditionId']==condition['id']:run['modelInputSha256']=condition['modelInputSha256']
            for record in data['executionReceipts']:
                if (record['caseId'],record['conditionId'])==(case['id'],condition['id']):record['modelInputSha256']=condition['modelInputSha256']
    for r in data['publicationReceipts']:r['artifactSha256s']=list(dict.fromkeys(r['artifactSha256s']))
    return data

class BindingTests(unittest.TestCase):
    def reject(self,d):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'x.json';p.write_text(json.dumps(d))
            with self.assertRaises(StartupError):load_research(p)
    def test_v1_and_v2_valid(self):
        validate_projection(completed());validate_projection(bind(completed()));validate_projection(fixture())
    def test_closed_version_and_bounds(self):
        for value in [None,{},[],[{}]*201]:
            d=bind(completed());d['documentPublicationBindings']=value;self.reject(d)
        for version in [True,0,3,'2']:
            d=bind(completed());d['schemaVersion']=version;self.reject(d)
        d=bind(completed());d['schemaVersion']=1;self.reject(d)
        d=bind(completed());del d['documentPublicationBindings'];self.reject(d)
    def test_binding_bad_fields_and_targets(self):
        for key,value in [('id',''),('caseId','OTHER'),('conditionId','OTHER'),('documentId','OTHER'),('contentSha256','0'*64),('documentSnapshotSha256','0'*64),('publicationReviewId',None),('publicationReviewId','MISSING'),('extra',True)]:
            with self.subTest(key=key,value=value):
                d=bind(completed());d['documentPublicationBindings'][0][key]=value;self.reject(d)
        for missing in ['documentId','documentSnapshotSha256']:
            d=bind(completed());del d['documentPublicationBindings'][0][missing];self.reject(d)
    def test_duplicate_ids_targets_dangling(self):
        for change in [{},{'id':'OTHER'},{'id':'OTHER','documentId':'MISSING'}]:
            d=bind(completed());b=deepcopy(d['documentPublicationBindings'][0]);b.update(change);d['documentPublicationBindings'].append(b);self.reject(d)
    def test_receipt_scope_and_both_hashes(self):
        for mutation in ['scope','content','snapshot']:
            d=bind(completed());b=d['documentPublicationBindings'][0];r=next(x for x in d['publicationReceipts'] if x['id']==b['publicationReviewId'])
            if mutation=='scope':r['scope']='PUBLIC_OUTPUT'
            else:r['artifactSha256s'].remove(b['contentSha256' if mutation=='content' else 'documentSnapshotSha256'])
            self.reject(d)
    def test_snapshot_metadata_mutations(self):
        for key,value in [('url','https://techdocs.zebra.com/other'),('documentVersion','changed'),('observedAt','2026-10-24T00:00:00Z'),('contentText','changed')]:
            d=bind(completed());d['cases'][0]['conditions'][1]['documents'][0][key]=value;self.reject(d)
    def test_inline_external_ambiguity_and_missing_binding(self):
        d=bind(completed());doc=d['cases'][0]['conditions'][1]['documents'][0];doc['publicationReviewId']=d['documentPublicationBindings'][0]['publicationReviewId'];self.reject(d)
        d=bind(completed());d['documentPublicationBindings'][0]['documentId']='OTHER';self.reject(d)
    def test_reused_document_ids_in_different_conditions(self):
        d=completed();c=d['cases'][0];other=deepcopy(c['conditions'][1]);other['id']='SECOND-CONDITION';c['conditions'].append(other)
        d=bind(d);validate_projection(d)
        d['documentPublicationBindings'][1]['conditionId']=d['documentPublicationBindings'][0]['conditionId'];self.reject(d)
    def test_reused_document_ids_in_different_cases(self):
        d=completed();other=deepcopy(d['cases'][0]);other['id']='SECOND-CASE';other['runs']=[];other['recommendations']=[];d['cases'].append(other)
        d=bind(d);validate_projection(d)
        d['documentPublicationBindings'][1]['caseId']=d['documentPublicationBindings'][0]['caseId'];self.reject(d)
    def test_mixed_inline_and_external(self):
        d=completed();c=d['cases'][0];other=deepcopy(c['conditions'][1]);other['id']='INLINE-CONDITION'
        d=bind(d);c['conditions'].append(other);validate_projection(d)
    def test_updated_doc_hashes_do_not_approve_changed_whole_input(self):
        d=bind(completed());c=d['cases'][0];co=c['conditions'][1];doc=co['documents'][0];doc['documentVersion']='CHANGED';b=d['documentPublicationBindings'][0];b['documentSnapshotSha256']=hash_text(canonical_json(doc));r=next(x for x in d['publicationReceipts'] if x['id']==b['publicationReviewId']);r['artifactSha256s'].append(b['documentSnapshotSha256'])
        co['documentPacketSha256']=hash_text(canonical_json(co['documents']))
        co['modelInputText']=assemble_model_input(c['question'],co['neutralInstructions'],co['documents'])
        co['modelInputSha256']=hash_text(co['modelInputText'])
        c['runs'][1]['modelInputSha256']=co['modelInputSha256']
        d['executionReceipts'][0]['modelInputSha256']=co['modelInputSha256']
        with self.assertRaisesRegex(StartupError,'publication scope/hash mismatch'):validate_projection(d)
        next(x for x in d['publicationReceipts'] if x['id']==c['publicationReviewId'])['artifactSha256s'].append(co['modelInputSha256'])
        validate_projection(d)
    def test_real_candidate_and_api_readback(self):
        path=ROOT/'research-evidence/d2-20261026/research_public.v2.candidate.json';d=load_research(path);c=d['cases'][0];co=c['conditions'][1];run=c['runs'][1]
        self.assertEqual(hash_text(co['modelInputText']),'6b9ae239ac7b1b235ee1466c3cda06d3b670ae0dd27b177587c5b3486dceb201')
        self.assertEqual(hash_text(run['output']['publishedText']),'46d663e0bd977ff49d7168e0959527409093690cd7eae199a89a2804980d78c2')
        self.assertEqual(hash_text(c['conditions'][0]['modelInputText']),'35ff04fcd52fc3d4362e1f749c4adf9648212efab1b4f1ef3efa933e47bd77a8')
        self.assertEqual(hash_text(c['runs'][0]['output']['publishedText']),'b262606fd2aafd505f673a0914fa8cc792569a83cda3fab8c0b216d8f4834cb4')
        historical=ROOT/'research-evidence/d1-20261025/research_public.candidate.json'
        self.assertEqual(sha256(historical.read_bytes()).hexdigest(),'09091ebb6151ba23968b7f0eea66c2f7275380319ab192a7eb3863c130905320')
        old=json.loads(historical.read_text())['cases'][0]
        self.assertEqual(c['conditions'][0],old['conditions'][0])
        self.assertEqual(c['runs'][0],old['runs'][0])
        for relative,expected in [('d1-20261025/input.txt','35ff04fcd52fc3d4362e1f749c4adf9648212efab1b4f1ef3efa933e47bd77a8'),('d1-20261025/response-visible.txt','b262606fd2aafd505f673a0914fa8cc792569a83cda3fab8c0b216d8f4834cb4'),('d2-20261026/input.txt','6b9ae239ac7b1b235ee1466c3cda06d3b670ae0dd27b177587c5b3486dceb201'),('d2-20261026/response-original.md','46d663e0bd977ff49d7168e0959527409093690cd7eae199a89a2804980d78c2')]:
            self.assertEqual(sha256((ROOT/'research-evidence'/relative).read_bytes()).hexdigest(),expected)
        self.assertFalse(strict_eligible(run,co));self.assertEqual(run['reviewStatus'],'IN_REVIEW');self.assertIsNone(run['sourceTraceId']);self.assertEqual(run['hardwareStatus'],'NOT_RUN')
        api=PublicResearch(path);self.assertEqual(api.list_cases()['cases'][0]['runCount'],2);self.assertEqual(api.get_case(c['id']),c)
        copy=api.get_case(c['id']);copy['title']='changed';self.assertNotEqual(api.get_case(c['id'])['title'],'changed')
        self.assertNotIn('documentPublicationBindings',copy);self.assertIsNone(copy['conditions'][1]['documents'][0]['publicationReviewId'])
        self.assertTrue(all(r['executionStatus']=='NOT_RUN' for r in fixture()['cases'][0]['runs']))
