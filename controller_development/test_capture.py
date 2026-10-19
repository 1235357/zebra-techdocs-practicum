import hashlib
import json
from pathlib import Path
import tempfile
import unittest
import capture as c
import test_prepare


class CaptureTests(unittest.TestCase):
    def setUp(self):
        helper=test_prepare.PreparationTests();helper.setUp()
        self.bundle=helper.run_prepare()
        self.raw=json.dumps(self.bundle)
        self.sha=hashlib.sha256(self.raw.encode()).hexdigest()
        self.cap=dict(run_id='synthetic_only', model_display_name='SYNTHETIC TEST ONLY', model_exact_version=None,
            started_at='2026-10-19T00:00:00Z', ended_at='2026-10-19T00:00:01Z',settings={},
            tool_access='synthetic fixture, no tools',tool_control='unknown',context='unknown',session_id='fixture',
            execution='completed',error=None,latency_ms=None,cost=None,cost_currency=None,
            provenance={'origin':'synthetic_fixture','captured_by':'unit test','evidence_ref':'isolated fixture'},
            messages=[dict(m,observed_at=None) for m in self.bundle['messages']]+[{'role':'assistant','content':'SYNTHETIC, NOT MODEL OUTPUT','observed_at':None}])

    def admit(self):return c.admit(self.raw,self.sha,json.dumps(self.cap),fixture=True)

    def test_fixture_never_verifies_model(self):
        r=self.admit();self.assertFalse(r['model_execution_verified']);self.assertEqual(r['answer_correctness'],'NOT_EVALUATED')

    def test_fixture_rejected_from_real_path(self):
        with self.assertRaises(Exception):c.admit(self.raw,self.sha,json.dumps(self.cap))

    def test_frozen_input_digest(self):
        with self.assertRaises(Exception):c.admit(self.raw,'0'*64,json.dumps(self.cap),fixture=True)

    def test_input_capture_mismatch(self):
        self.cap['messages'][1]['content']='changed'
        with self.assertRaises(Exception):self.admit()

    def test_unfrozen_clarification(self):
        self.cap['messages'].append({'role':'user','content':'invented helpful facts','observed_at':None})
        with self.assertRaises(Exception):self.admit()

    def test_extra_system(self):
        self.cap['messages'].append({'role':'system','content':'extra','observed_at':None})
        with self.assertRaises(Exception):self.admit()

    def test_empty_completed_output(self):
        self.cap['messages'][-1]['content']=''
        with self.assertRaises(Exception):self.admit()

    def test_error_preserved(self):
        self.cap.update(execution='error',error='synthetic timeout');self.cap['messages']=self.cap['messages'][:2]
        self.assertEqual(self.admit()['reported_execution'],'error')

    def test_exact_bytes_readback_and_duplicate_rejection(self):
        with tempfile.TemporaryDirectory() as tmp:
            raw=json.dumps(self.cap,indent=3)+'\n'
            r=c.persist(tmp,self.raw,self.sha,raw,fixture=True)
            folder=Path(tmp)/'fixture-synthetic_only'
            self.assertEqual((folder/'capture.json').read_text(),raw)
            self.assertEqual(c.verify(folder),r)
            with self.assertRaises(FileExistsError):c.persist(tmp,self.raw,self.sha,raw,fixture=True)

    def test_changed_capture_fails_readback(self):
        with tempfile.TemporaryDirectory() as tmp:
            c.persist(tmp,self.raw,self.sha,json.dumps(self.cap),fixture=True)
            folder=Path(tmp)/'fixture-synthetic_only'
            self.cap['messages'][-1]['content']='different fixture'
            (folder/'capture.json').write_text(json.dumps(self.cap))
            with self.assertRaises(Exception):c.verify(folder)

if __name__=='__main__':unittest.main()
