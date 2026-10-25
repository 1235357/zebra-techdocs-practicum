"""Mutation fixtures test structure, never synthetic model quality."""
import copy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from backend.contracts import StartupError
from backend.review_sidecar import validate_sidecar, load_sidecar

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / 'research-evidence/d1-20261025'

class ReviewSidecarTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads((EVIDENCE / 'selected-claim-reviews.json').read_text())
        self.projection = json.loads((EVIDENCE / 'research_public.candidate.json').read_text())

    def reject(self, data=None, projection=None):
        with self.assertRaises(StartupError):
            validate_sidecar(self.data if data is None else data,
                             self.projection if projection is None else projection)

    def test_actual_sidecar_nonmutation_and_no_semantic_promotion(self):
        before = copy.deepcopy((self.data, self.projection))
        result = validate_sidecar(self.data, self.projection)
        self.assertEqual(result['validation'], 'STRUCTURALLY_VALID')
        self.assertEqual(result['selectedClaims'], len(self.data['claims']))
        self.assertEqual(result['semanticAccuracy'], 'NOT_ESTABLISHED')
        self.assertEqual(result['fullRunReviewStatus'], 'IN_REVIEW')
        self.assertEqual(before, (self.data, self.projection))

    def test_binding_mutations(self):
        for key in ('caseId', 'runId', 'conditionId', 'modelInputSha256', 'outputSha256'):
            with self.subTest(key=key):
                data = copy.deepcopy(self.data)
                data[key] = '0' * 64 if key.endswith('Sha256') else 'WRONG'
                self.reject(data)

    def test_closed_fields_and_version(self):
        for value in (1, True, '2', None):
            data = copy.deepcopy(self.data); data['schemaVersion'] = value; self.reject(data)
        data = copy.deepcopy(self.data); data['score'] = 100; self.reject(data)
        for key in self.data:
            data = copy.deepcopy(self.data); del data[key]; self.reject(data)
        for target in ('claim', 'assessment', 'adjudication'):
            data = copy.deepcopy(self.data); claim = data['claims'][0]
            obj = claim if target == 'claim' else claim['assessments'][0] if target == 'assessment' else claim['rootAdjudication']
            obj['extra'] = True; self.reject(data)

    def test_duplicate_claim_ids_and_spans(self):
        data = copy.deepcopy(self.data); data['claims'][1]['id'] = data['claims'][0]['id']; self.reject(data)
        data = copy.deepcopy(self.data); data['claims'][1].update({k:data['claims'][0][k] for k in ('exactOutputSpan','exactOutputSpanSha256')}); self.reject(data)

    def test_missing_and_wrong_span_digest(self):
        data = copy.deepcopy(self.data); data['claims'][0]['exactOutputSpanSha256'] = '0'*64; self.reject(data)
        for span in ('', '   ', 'This sentence is not in the actual output.'):
            data = copy.deepcopy(self.data); data['claims'][0]['exactOutputSpan'] = span
            data['claims'][0]['exactOutputSpanSha256'] = hashlib.sha256(span.encode()).hexdigest(); self.reject(data)

    def test_overlapping_occurrence_fixture_rejected(self):
        data = copy.deepcopy(self.data); projection = copy.deepcopy(self.projection)
        output = 'aaa'; h = hashlib.sha256(output.encode()).hexdigest()
        run = projection['cases'][0]['runs'][0]
        run['output'].update(publishedText=output, publishedTextSha256=h, originalOutputSha256=h)
        projection['executionReceipts'][0]['originalOutputSha256'] = h
        projection['publicationReceipts'][-1]['artifactSha256s'] = [h]
        data['outputSha256'] = h; data['claims'] = [data['claims'][0]]
        data['claims'][0].update(exactOutputSpan='aa', exactOutputSpanSha256=hashlib.sha256(b'aa').hexdigest())
        self.reject(data, projection)

    def test_exactly_two_distinct_reviewers(self):
        for n in (0,1,3):
            data = copy.deepcopy(self.data); a=data['claims'][0]['assessments']
            data['claims'][0]['assessments'] = a[:n] if n<2 else [a[0],copy.deepcopy(a[0]),a[1]]
            self.reject(data)
        data = copy.deepcopy(self.data); a=data['claims'][0]['assessments']; a[1]['reviewerId']=a[0]['reviewerId']; self.reject(data)

    def test_valid_disagreement_stays_unresolved(self):
        self.data['claims'][0]['assessments'][1]['verdict']='INSUFFICIENT_EVIDENCE'
        self.data['claims'][0]['rootAdjudication']['needed']=True
        result = validate_sidecar(self.data,self.projection)
        self.assertEqual(result['unresolvedSelectedClaims'],1)
        self.assertEqual(result['fullRunReviewStatus'],'IN_REVIEW')

    def test_disagreement_cannot_be_silently_resolved(self):
        data=copy.deepcopy(self.data); data['claims'][0]['assessments'][1]['verdict']='CONTRADICTED'; self.reject(data)
        for needed in (True,1,None):
            data=copy.deepcopy(self.data); data['claims'][0]['rootAdjudication']['needed']=needed; self.reject(data)
        data=copy.deepcopy(self.data); data['claims'][0]['rootAdjudication']['verdict']='SUPPORTED'; self.reject(data)
        data=copy.deepcopy(self.data); data['claims'][0]['assessments'][0]['verdict']='PASS'; self.reject(data)

    def test_source_url_rejections(self):
        urls = ['http://techdocs.zebra.com/datawedge/15-0/guide/settings/',
          'https://evil.test/datawedge/15-0/guide/settings/',
          'https://techdocs.zebra.com/enterprise-browser/latest/guide/settings/',
          'https://user@techdocs.zebra.com/datawedge/15-0/guide/settings/',
          'https://techdocs.zebra.com:443/datawedge/15-0/guide/settings/',
          'https://techdocs.zebra.com/datawedge/15-0/guide/settings/?x=1',
          'https://techdocs.zebra.com/datawedge/15-0/guide/settings/#section',
          'https://techdocs.zebra.com/datawedge/15-0/../settings/',
          'https://techdocs.zebra.com/datawedge/15-0/%2e%2e/settings/',
          'https://techdocs.zebra.com/datawedge/15-0//settings/',
          'https://techdocs.zebra.com/datawedge/15-0/guide/settings/\n']
        for url in urls:
            with self.subTest(url=url):
                data=copy.deepcopy(self.data);data['claims'][0]['sourceUrl']=url;self.reject(data)

    def test_times_and_evidence_status(self):
        for time in ('2026-02-30T10:00:00Z','2026-10-25T09:00:00Z','2026-10-25T10:06:03+00:00'):
            data=copy.deepcopy(self.data);data['observedAt']=time;self.reject(data)
        data=copy.deepcopy(self.data);data['sourceEvidenceStatus']='SNAPSHOT_VERIFIED';self.reject(data)

    def test_unicode_year_cannot_bypass_ordering(self):
        for value in ('２０２５-01-01T00:00:00Z', '٢٠٢٥-01-01T00:00:00Z'):
            data=copy.deepcopy(self.data);data['observedAt']=value;self.reject(data)
        projection=copy.deepcopy(self.projection)
        projection['cases'][0]['runs'][0]['observedAt']='２０２６-10-25T09:35:08Z'
        projection['executionReceipts'][0]['observedAt']='２０２６-10-25T09:35:08Z'
        with self.assertRaisesRegex(StartupError, 'canonical ASCII run time'):
            validate_sidecar(self.data, projection)

    def test_completion_promotions_rejected(self):
        for key,value in [('fullRunReviewStatus','REVIEWED'),('hardwareStatus','PASS')]:
            data=copy.deepcopy(self.data);data[key]=value;self.reject(data)
        for key,value in [('reviewStatus','REVIEWED'),('hardwareStatus','PASS'),('isolationStatus','VERIFIED_INPUT_ONLY'),('sourceTraceId','fake')]:
            projection=copy.deepcopy(self.projection);projection['cases'][0]['runs'][0][key]=value;self.reject(projection=projection)

    def test_blank_qualifications_rejected(self):
        for target,key in [('claim','limitations'),('assessment','scope'),('assessment','reason'),('adjudication','reason')]:
            data=copy.deepcopy(self.data);claim=data['claims'][0]
            obj=claim if target=='claim' else claim['assessments'][0] if target=='assessment' else claim['rootAdjudication']
            obj[key]=' ';self.reject(data)

    def test_empty_or_oversized_claims(self):
        for claims in ([], [copy.deepcopy(self.data['claims'][0])]*101):
            data=copy.deepcopy(self.data);data['claims']=claims;self.reject(data)
        data=copy.deepcopy(self.data);data['scope']='x'*65537;self.reject(data)

    def test_loader_rejects_duplicate_keys_and_oversize(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'sidecar.json'
            for raw in (b'{"schemaVersion":2,"schemaVersion":2}', b' '*((2*1024*1024)+1), b'\xff'):
                p.write_bytes(raw)
                with self.assertRaises(StartupError):load_sidecar(p,EVIDENCE/'research_public.candidate.json')

    def test_cli_readonly_success_and_failure(self):
        paths=[EVIDENCE/'input.txt',EVIDENCE/'response-visible.txt',EVIDENCE/'research_public.candidate.json',ROOT/'data/research_public.json']
        before={p:p.read_bytes() for p in paths}
        command=[sys.executable,'-B','-m','backend.review_sidecar']
        ok=subprocess.run(command+[str(EVIDENCE/'selected-claim-reviews.json'),str(paths[2])],cwd=ROOT,capture_output=True,text=True,timeout=10)
        self.assertEqual(ok.returncode,0,ok.stderr)
        self.assertEqual(json.loads(ok.stdout)['validation'],'STRUCTURALLY_VALID')
        bad=subprocess.run(command+[str(paths[0]),str(paths[2])],cwd=ROOT,capture_output=True,text=True,timeout=10)
        self.assertEqual(bad.returncode,1)
        usage=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,timeout=10)
        self.assertEqual(usage.returncode,2)
        self.assertEqual(before,{p:p.read_bytes() for p in paths})
