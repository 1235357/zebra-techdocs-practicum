"""Synthetic, hand-authored unit data ONLY: no AI observations or study results."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
from backend.contracts import StartupError, canonical_json
from backend.research_contracts import (load_research, validate_projection, hash_text,
    assemble_model_input, strict_eligible, MAX_BYTES)
ROOT = Path(__file__).resolve().parents[1]

def fixture():
    return load_research(ROOT / 'data/research_public.json')

def completed():
    data = fixture(); case = data['cases'][0]; condition = case['conditions'][1]
    doc = dict(id='SYNTHETIC-DOC', url='https://techdocs.zebra.com/synthetic-unit-only', documentVersion='SYNTHETIC', observedAt='2026-10-23T00:00:00Z', contentText='Synthetic unit document, not actual evidence.', contentSha256='', publicationReviewId='DOC-PUBLICATION')
    doc['contentSha256'] = hash_text(doc['contentText']); condition['documents'] = [doc]
    condition['documentPacketSha256'] = hash_text(canonical_json(condition['documents']))
    condition['modelInputText'] = assemble_model_input(case['question'], condition['neutralInstructions'], condition['documents'])
    condition['modelInputSha256'] = hash_text(condition['modelInputText']); condition['preparationStatus'] = 'PREPARED'
    data['publicationReceipts'][0]['artifactSha256s'].append(condition['modelInputSha256'])
    output_text='Synthetic unit output; NOT an AI run.'; output_hash=hash_text(output_text)
    for id,scope,h in [('DOC-PUBLICATION','PUBLIC_DOCUMENT',doc['contentSha256']),('OUTPUT-PUBLICATION','PUBLIC_OUTPUT',output_hash)]:
        data['publicationReceipts'].append(dict(id=id,status='APPROVED',scope=scope,artifactSha256s=[h],authorityBasis='Synthetic test data only'))
    run=case['runs'][1]
    run.update(modelInputSha256=condition['modelInputSha256'],executionStatus='COMPLETED',isolationStatus='VERIFIED_INPUT_ONLY',observedAt='2026-10-23T01:00:00Z',providerDisplay='Synthetic',modelDisplay='Synthetic',executionEvidenceId='EXEC-1',sourceTraceId='TRACE-1',output=dict(publishedText=output_text,publishedTextSha256=output_hash,originalOutputSha256=output_hash,representation='VERBATIM',completeness='PARTIAL',redactionNote=None,publicationReviewId='OUTPUT-PUBLICATION'))
    data['executionReceipts']=[dict(id='EXEC-1',caseId=case['id'],conditionId=condition['id'],modelInputSha256=condition['modelInputSha256'],originalOutputSha256=output_hash,observedAt=run['observedAt'],reviewerId='REVIEWER-1',recordStatus='OFFLINE_REVIEWED')]
    data['sourceTraceReceipts']=[dict(id='TRACE-1',executionEvidenceId='EXEC-1',sourcePolicy='FIXED_DOCS_ONLY',reviewerId='REVIEWER-1',traceStatus='NO_EXTERNAL_RETRIEVAL_OBSERVED')]
    return data

class ResearchContractTests(unittest.TestCase):
    def reject(self, data):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'projection.json';p.write_text(json.dumps(data))
            with self.assertRaises(StartupError):load_research(p)

    def test_shipped_identity_and_states(self):
        d=fixture();c=d['cases'][0]
        self.assertEqual(c['questionSha256'],'7b2f40e64e6dcc261d89cd00c35a7305eec3efa31d3987d03de58e8fdc6cf572')
        self.assertEqual(c['conditions'][0]['modelInputSha256'],'35ff04fcd52fc3d4362e1f749c4adf9648212efab1b4f1ef3efa933e47bd77a8')
        self.assertEqual(c['conditions'][1]['preparationStatus'],'DOCUMENTS_PENDING')
        self.assertEqual(len(c['requirements']),7)
        self.assertTrue(all(r['executionStatus']=='NOT_RUN' for r in c['runs']))
        self.assertEqual(d['executionReceipts'],[])
        self.assertEqual(d['sourceTraceReceipts'],[])

    def test_completed_partial_and_redacted(self):
        d=completed();validate_projection(d);r=d['cases'][0]['runs'][1]
        self.assertTrue(strict_eligible(r,d['cases'][0]['conditions'][1]))
        r['output'].update(representation='REDACTED',redactionNote='Synthetic removal',originalOutputSha256='a'*64)
        d['executionReceipts'][0]['originalOutputSha256']='a'*64
        validate_projection(d)
        r['output']['redactionNote']=None;self.reject(d)

    def test_wrong_run_trace_even_same_case_condition(self):
        d=completed();receipt=deepcopy(d['executionReceipts'][0]);receipt['id']='EXEC-2'
        d['executionReceipts'].append(receipt);d['sourceTraceReceipts'][0]['executionEvidenceId']='EXEC-2'
        self.reject(d)

    def test_output_identity_and_completed_required_fields(self):
        for key,value in [('output',None),('observedAt',None),('executionEvidenceId',None),('providerDisplay',None),('modelDisplay',None),('modelInputSha256','0'*64)]:
            with self.subTest(key=key):
                d=completed();d['cases'][0]['runs'][1][key]=value;self.reject(d)
        for key,value in [('publishedText','Changed'),('originalOutputSha256','a'*64),('completeness','UNKNOWN')]:
            with self.subTest(key=key):
                d=completed();d['cases'][0]['runs'][1]['output'][key]=value;self.reject(d)

    def test_not_run_no_observations_or_unknown_fields(self):
        for key,value in [('output',{}),('observedAt','2026-10-23T00:00:00Z'),('score',0),('claims',[{}]),('isolationStatus','OBSERVATIONAL'),('exclusionReasons',['timeout']),('providerDisplay','invented')]:
            with self.subTest(key=key):
                d=fixture();d['cases'][0]['runs'][0][key]=value;self.reject(d)

    def test_binding_and_publication_negative_cases(self):
        for mutate in [
            lambda d:d['cases'][0]['conditions'][0].update(modelInputText='heldout reply sentinel'),
            lambda d:d['cases'][0]['conditions'][0].update(questionSha256='a'*64),
            lambda d:d['cases'][0]['conditions'][0].update(documentPacketSha256='a'*64),
            lambda d:d['cases'][0]['conditions'][1].update(preparationStatus='PREPARED'),
            lambda d:d['cases'][0]['runs'][0].update(conditionId='missing'),
            lambda d:d['publicationReceipts'][0].update(scope='PUBLIC_OUTPUT'),
            lambda d:d['publicationReceipts'][0].update(status='PENDING'),
            lambda d:d['cases'][0].update(privateTranscript='private sentinel'),
            lambda d:d['cases'][0].update(missingContext=[]),
            lambda d:d['cases'][0].update(sourceObservedAt='2026-10-23T00:00:00Z'),
        ]:
            d=fixture();mutate(d);self.reject(d)

    def test_source_url_security(self):
        for url in ['http://techdocs.zebra.com/a','https://evil.example/a','https://techdocs.zebra.com.evil/a','https://u:p@techdocs.zebra.com/a','https://techdocs.zebra.com:444/a','https://techdocs.zebra.com\\@evil.example/a','https://techdocs.zebra.com/\na','https://developer.zebra.com/a','javascript:alert(1)']:
            with self.subTest(url=url):
                d=completed();d['cases'][0]['conditions'][1]['documents'][0]['url']=url;self.reject(d)

    def test_bounds_and_duplicates(self):
        for key,value in [('schemaVersion',True),('schemaVersion',1.0),('schemaVersion',2),('cases',[fixture()['cases'][0]]*21)]:
            d=fixture();d[key]=value;self.reject(d)
        d=fixture();d['cases'][0]['title']='x'*65537;self.reject(d)
        d=fixture();d['cases'][0]['reportedContext']['androidVersion']='x'*501;self.reject(d)
        d=fixture();d['cases'][0]['runs']*=2;self.reject(d)
        d=fixture();d['publicationReceipts'][0]['artifactSha256s']*=2;self.reject(d)
        nested=None
        for _ in range(18):nested=[nested]
        d=fixture();d['cases'][0]['title']=nested;self.reject(d)
        d=fixture();d['cases']=[deepcopy(d['cases'][0]) for _ in range(20)]
        for i,c in enumerate(d['cases']):c['id']=str(i);c['recommendations']=[dict(id=str(j),kind='MISSING_EVIDENCE',text='x',basisRunIds=[],basisClaimIds=[],status='PROPOSED') for j in range(200)]
        self.reject(d)

    def test_raw_json_and_byte_budget(self):
        for raw in [b'{"schemaVersion":1,"schemaVersion":1}',b'NaN',b'1e999',b'"\\ud800"',b'\xff',b'['*2000+b']'*2000,b' '* (MAX_BYTES+1)]:
            with self.subTest(raw_length=len(raw)),tempfile.TemporaryDirectory() as td:
                p=Path(td)/'p';p.write_bytes(raw)
                with self.assertRaises(StartupError):load_research(p)

    def test_terminal_attempt_and_contamination(self):
        d=fixture();r=d['cases'][0]['runs'][0]
        r.update(executionStatus='ERROR',observedAt='2026-10-23T00:00:00Z',exclusionReasons=['TIMEOUT_OUTCOME_UNKNOWN'],isolationStatus='OBSERVATIONAL')
        validate_projection(d)
        r['exclusionReasons']=[];self.reject(d)
        d=completed();r=d['cases'][0]['runs'][1];d['sourceTraceReceipts'][0]['traceStatus']='CONTAMINATED'
        self.reject(d);r.update(isolationStatus='CONTAMINATED',exclusionReasons=['Observed external retrieval'])
        validate_projection(d);self.assertFalse(strict_eligible(r,d['cases'][0]['conditions'][1]))

    def test_claim_review_disagreement_and_adjudication(self):
        d=completed();r=d['cases'][0]['runs'][1]
        assessments=[dict(reviewerId='A',verdict='SUPPORTED',reason='Synthetic only',documentIds=['SYNTHETIC-DOC']),dict(reviewerId='B',verdict='CONTRADICTED',reason='Synthetic only',documentIds=['SYNTHETIC-DOC'])]
        r.update(reviewStatus='UNRESOLVED',claims=[dict(id='C1',text='Synthetic claim',documentIds=['SYNTHETIC-DOC'],severity='CRITICAL',review=dict(assessments=assessments,adjudication=None))],requirementResults=[dict(requirementId='S1',outcome='UNRESOLVED',claimIds=['C1'],reason='Disagreement')])
        validate_projection(d)
        r['reviewStatus']='IN_REVIEW';self.reject(d);r['reviewStatus']='UNRESOLVED'
        r['requirementResults'][0]['outcome']='EVIDENCED_PATH';self.reject(d)
        r['claims'][0]['review']['adjudication']=dict(reviewerId='C',verdict='SUPPORTED',reason='Synthetic adjudication')
        r['reviewStatus']='IN_REVIEW';validate_projection(d)
        r['reviewStatus']='REVIEWED';self.reject(d)
        r['requirementResults']=[dict(requirementId=f'S{i}',outcome='EVIDENCED_PATH',claimIds=['C1'],reason='Synthetic only') for i in range(1,8)]
        validate_projection(d)
        r['claims'][0]['review']['adjudication']['reviewerId']='A';self.reject(d)

    def test_pending_single_assessment_cannot_evidence(self):
        d=completed();r=d['cases'][0]['runs'][1]
        r.update(reviewStatus='IN_REVIEW',claims=[dict(id='C1',text='Synthetic claim',documentIds=['SYNTHETIC-DOC'],severity='NORMAL',review=dict(assessments=[dict(reviewerId='A',verdict='SUPPORTED',reason='Synthetic',documentIds=['SYNTHETIC-DOC'])],adjudication=None))],requirementResults=[dict(requirementId='S1',outcome='EVIDENCED_PATH',claimIds=['C1'],reason='Synthetic')])
        self.reject(d)

    def test_all_basic_objects_closed_and_required(self):
        paths=[(),('publicationReceipts',0),('executionReceipts',0),('sourceTraceReceipts',0),('cases',0),('cases',0,'requirements',0),('cases',0,'reportedContext'),('cases',0,'conditions',1),('cases',0,'conditions',1,'documents',0),('cases',0,'runs',1),('cases',0,'runs',1,'visibleSettings'),('cases',0,'runs',1,'output'),('cases',0,'recommendations',0)]
        for path in paths:
            for operation in ['unknown','missing']:
                with self.subTest(path=path,operation=operation):
                    d=completed();obj=d
                    for key in path:obj=obj[key]
                    if operation=='unknown':obj['privateHeldoutReply']='synthetic private sentinel'
                    else:del obj[next(iter(obj))]
                    self.reject(d)

    def test_receipt_bindings_and_isolation_negative_cases(self):
        for mutate in [
            lambda d:d['executionReceipts'][0].update(observedAt='2026-10-23T02:00:00Z'),
            lambda d:d['executionReceipts'][0].update(caseId='MISSING'),
            lambda d:d['executionReceipts'][0].update(modelInputSha256='a'*64),
            lambda d:d['executionReceipts'][0].update(originalOutputSha256=None),
            lambda d:d['sourceTraceReceipts'][0].update(sourcePolicy='DOCS_DISCOVERY_OBSERVATIONAL'),
            lambda d:d['sourceTraceReceipts'][0].update(executionEvidenceId='MISSING'),
            lambda d:d['cases'][0]['runs'][1].update(sourceTraceId=None),
            lambda d:d['cases'][0]['runs'][1].update(hardwareStatus='OBSERVED_PASS'),
            lambda d:d['cases'][0]['conditions'][1].update(externalRetrievalAllowed=0),
            lambda d:d['cases'][0]['recommendations'][0].update(basisRunIds=['MISSING']),
            lambda d:d['cases'][0]['recommendations'][0].update(basisClaimIds=[dict(runId='PLANNED-D2',claimId='MISSING')]),
        ]:
            d=completed();mutate(d);self.reject(d)

    def test_reviewed_recommendation_requires_evidence(self):
        d=fixture();d['cases'][0]['recommendations'][0]['status']='REVIEWED';self.reject(d)

if __name__ == '__main__':unittest.main()
