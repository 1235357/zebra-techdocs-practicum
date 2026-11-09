import copy,json,tempfile,unittest
from pathlib import Path
import pilot
class PilotTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.p=Path(self.tmp.name);self.r=pilot.prepare(self.p)
 def tearDown(self): self.tmp.cleanup()
 def test_no_overwrite(self):
  with self.assertRaises(ValueError):pilot.prepare(self.p)
 def test_output_label_leak_rejected(self):
  self.r[0].update(status='COMPLETED',output='I am '+self.r[0]['arm'],model='fixture',provider='fixture',started_at_utc='2026-11-09T00:00:00Z')
  with self.assertRaises(ValueError):pilot.export(self.r,self.p/'review')
 def test_context_packet(self):
  for r in self.r:
   if r['arm']=='fixed_official_context':
    self.assertEqual(len(r['input']['official_context']['sections']),3)
    self.assertEqual(r['input']['official_context']['text_kind'],'SOURCE_GROUNDED_PARAPHRASE_NOT_VERBATIM')
 def test_frozen_run_tamper_rejected(self):
  self.r[0]['input']['question']='tampered'
  pilot.write(self.p/'runs.json',self.r)
  with self.assertRaises(ValueError):pilot.verify_frozen(self.p)
 def test_frozen_intact(self):
  self.assertEqual(len(pilot.verify_frozen(self.p)),12)
 def test_design(self):
  self.assertEqual(len(self.r),12);self.assertTrue(pilot.validate(self.r));self.assertEqual(len({r['case_id'] for r in self.r}),2)
 def test_no_answer_leakage(self):
  for r in self.r:
   self.assertNotIn('reply_summary',str(r['input']));self.assertNotIn('finding',r['input'])
 def test_fake_completion_rejected(self):
  self.r[0]['status']='COMPLETED'
  with self.assertRaises(ValueError):pilot.validate(self.r)
 def test_not_run_not_scored(self):
  pilot.export(self.r,self.p/'review');self.assertEqual(pilot.read(self.p/'review/reviewer_outputs.json'),[])
 def test_blind_export_fixture(self):
  self.r[0].update(status='COMPLETED',output='SYNTHETIC FIXTURE ONLY',model='fixture',provider='fixture',started_at_utc='2026-11-09T00:00:00Z')
  pilot.export(self.r,self.p/'review');s=pilot.read(self.p/'review/reviewer_outputs.json')[0]
  self.assertNotIn('arm',s);self.assertNotIn('model',s);self.assertNotIn('run_id',s)
 def test_duplicate_rejected(self):
  self.r.append(copy.deepcopy(self.r[0]))
  with self.assertRaises(ValueError):pilot.validate(self.r)
 def test_leak_rejected(self):
  next(r for r in self.r if r['arm']=='question_only')['input']['reply_summary']='leak'
  with self.assertRaises(ValueError):pilot.validate(self.r)
 def test_negative_metric_rejected(self):
  self.r[0]['duration_seconds']=-1
  with self.assertRaises(ValueError):pilot.validate(self.r)
if __name__=='__main__':unittest.main()
