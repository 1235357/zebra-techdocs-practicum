"""All captures below are synthetic test declarations, never experimental results."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
import export07 as e
import test_capture
import test_prepare

VALIDATOR = Path(os.environ.get('ZEBRA_REVIEW07_ROOT', str(Path(__file__).resolve().parents[1] / 'review'))) / 'validate.py'

class ExportTests(unittest.TestCase):
    def setUp(self):
        helper = test_capture.CaptureTests(); helper.setUp()
        self.raw, self.sha, self.cap = helper.raw, helper.sha, helper.cap
        case = test_prepare.PreparationTests(); case.setUp()
        self.cases = json.dumps(case.case)+'\n'
        self.cap['provenance']['origin'] = 'actual_model_response'
        self.assertEqual(hashlib.sha256(VALIDATOR.read_bytes()).hexdigest(), 'ed28c6d1425d3601edcc637588ea242fe0907437e74b88a74e27f3687ac776c1', 'Module 07 validator changed; re-review before testing')
        self.rubric = hashlib.sha256(VALIDATOR.with_name('rubric.md').read_bytes()).hexdigest()
    def build(self):
        return e.build(self.raw, self.sha, json.dumps(self.cap), self.cases, self.rubric)
    def test_downstream_accepts_but_does_not_score(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)/'synthetic-test-only'
            e.write_new(target,self.build())
            run = subprocess.run(['python',str(VALIDATOR),'--bundle',str(target)],capture_output=True,text=True)
            self.assertEqual(run.returncode,0,run.stdout+run.stderr)
            report=json.loads(run.stdout)
            self.assertEqual(report['review_state'],'NOT_RUN')
            self.assertEqual(report['counts']['artifact_records']['INCOMPLETE'],1)
            self.assertIsNone(report['real_evaluation'])
    def test_fixture_rejected(self):
        self.cap['provenance']['origin']='synthetic_fixture'
        with self.assertRaises((ValueError, e.c.p.b.RecorderError)):self.build()
    def test_case_bytes_changed(self):
        self.cases+='\n'
        with self.assertRaises((ValueError, e.c.p.b.RecorderError)):self.build()
    def test_no_invented_trace_freeze_or_review(self):
        files=self.build();audit=json.loads(files['run-audits.jsonl'])
        self.assertIsNone(audit['tool_trace_path'])
        self.assertEqual(audit['exposure_status'],'UNKNOWN')
        self.assertEqual(files['reviews.jsonl'],b'')
        self.assertEqual(json.loads(files['intake.json'])['baseline_freeze']['status'],'PENDING')
    def test_preserves_all_turns_and_error(self):
        self.cap['execution']='error';self.cap['error']='synthetic timeout'
        files=self.build()
        self.assertEqual(json.loads(files['runs.jsonl'])['status'],'FAIL')
        self.assertEqual(json.loads(files['artifacts/capture.json']),self.cap)
        self.assertEqual(json.loads(files['artifacts/output.json'])['error'],'synthetic timeout')
    def test_path_injection_rejected_before_writes(self):
        with tempfile.TemporaryDirectory() as tmp:
            files=self.build();files['../outside']=b'no'
            target=Path(tmp)/'packet'
            with self.assertRaises(ValueError):e.write_new(target,files)
            self.assertFalse(target.exists())
    def test_invalid_condition_rejected(self):
        bundle=json.loads(self.raw);bundle['condition']='C_retrieval'
        self.raw=json.dumps(bundle);self.sha=hashlib.sha256(self.raw.encode()).hexdigest()
        with self.assertRaises(e.c.p.b.RecorderError):self.build()
    def test_existing_destination_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(FileExistsError):e.write_new(tmp,self.build())

if __name__=='__main__':unittest.main()
