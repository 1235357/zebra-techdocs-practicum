import copy,json,tempfile,unittest,subprocess,sys
from unittest.mock import patch
from pathlib import Path
import pilot
class PilotTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.p=Path(self.tmp.name);self.r=pilot.prepare(self.p)
 def tearDown(self): self.tmp.cleanup()
 def test_reexport_preserves_scores_and_blind_ids(self):
  for r in self.r[:2]:r.update(status='COMPLETED',output='SYNTHETIC FIXTURE ONLY',model='fixture',provider='fixture',started_at_utc='2026-11-09T00:00:00Z')
  out=self.p/'review';pilot.export(self.r,out)
  rows=pilot.read(out/'reviewer_outputs.json');rows[0]['scores']['evidence']=2;rows[0]['reviewer']='fixture reviewer';pilot.write(out/'reviewer_outputs.json',rows)
  before={p.name:p.read_bytes() for p in out.iterdir()}
  with patch.object(pilot.random.SystemRandom,'shuffle',side_effect=AssertionError('must not rerandomize')):
   with self.assertRaises(ValueError):pilot.export(self.r,out)
  self.assertEqual(before,{p.name:p.read_bytes() for p in out.iterdir()})
 def test_partial_exports_preserved(self):
  for i,name in enumerate(['reviewer_outputs.json','coordinator_only_key.json','coverage.json']):
   out=self.p/f'partial-{i}';out.mkdir();(out/name).write_bytes(b'preserve partial bytes')
   with self.assertRaises(ValueError):pilot.export(self.r,out)
   self.assertEqual(list(out.iterdir()),[out/name]);self.assertEqual((out/name).read_bytes(),b'preserve partial bytes')
 def test_existing_empty_directory_rejected(self):
  out=self.p/'empty';out.mkdir()
  with self.assertRaises(ValueError):pilot.export(self.r,out)
  self.assertEqual(list(out.iterdir()),[])
 def test_symlink_destination_rejected(self):
  target=self.p/'target';target.mkdir();out=self.p/'linked';out.symlink_to(target,target_is_directory=True)
  with self.assertRaises(ValueError):pilot.export(self.r,out)
  self.assertEqual(list(target.iterdir()),[])
 def test_cli_new_review_directory(self):
  old=self.p/'review';pilot.export(self.r,old);before={p.name:p.read_bytes() for p in old.iterdir()}
  new=self.p/'review-next'
  result=subprocess.run([sys.executable,str(pilot.ROOT/'pilot.py'),'export','--directory',str(self.p),'--review-directory',str(new)],capture_output=True,text=True,timeout=20)
  self.assertEqual(result.returncode,0,result.stderr);self.assertTrue((new/'coverage.json').is_file());self.assertEqual(before,{p.name:p.read_bytes() for p in old.iterdir()})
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
