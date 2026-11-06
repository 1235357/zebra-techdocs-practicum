import copy, importlib.util, json, shutil, tempfile, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('snapshot_validator',ROOT/'validate.py');v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
class EvidenceChecks(unittest.TestCase):
 def setUp(self):self.data,self.questions,self.sources=copy.deepcopy(v.read_payloads(ROOT))
 def check(self):return v.validate_payloads(self.data,self.questions,self.sources)
 def rejected(self,fn):
  fn()
  with self.assertRaises(ValueError):self.check()
 def test_valid_snapshot(self):self.assertEqual(self.check()['cases'],2)
 def test_manifest_all_files(self):self.assertEqual(v.verify_manifest(ROOT),7)
 def test_two_sources(self):self.assertEqual(set(self.sources),{'xamarin70','datawedge81'})
 def test_question_projection_deterministic(self):self.assertEqual(self.questions,v.expected_projection(self.data))
 def test_no_analysis_in_question_projection(self):
  s=json.dumps(self.questions)
  for token in ['finding','reply_summary','8.1.45','evidence','scanner.Read();']:self.assertNotIn('"'+token+'"' if token in ['finding','reply_summary','evidence'] else token,s)
 def test_reject_reply_leak(self):self.rejected(lambda:self.questions['cases'][0].update(reply_summary='Advice'))
 def test_reject_doc_version_leak(self):self.rejected(lambda:self.questions['cases'][1]['version_facts'].append({'product':'DataWedge','value':'8.1.45','role':'DOCUMENTED_CHANGE_THRESHOLD_NOT_REPORTER_INSTALLED_VERSION'}))
 def test_reject_third_case(self):self.rejected(lambda:self.data['cases'].append(copy.deepcopy(self.data['cases'][0])))
 def test_reject_rfid_case(self):self.rejected(lambda:self.data['cases'][0].update(primary_subsystem='RFID_SDK_READER'))
 def test_reject_android_host_only(self):self.rejected(lambda:self.data['cases'][0].update(primary_subsystem='TC26 Android'))
 def test_reject_unknown_subsystem(self):self.rejected(lambda:self.data['cases'][0].update(primary_subsystem='NEW_SDK'))
 def test_reject_scope_label(self):self.rejected(lambda:self.data['cases'][0].update(scope_status='EXCLUDED_OUT_OF_SCOPE'))
 def test_reject_scope_rule_drift(self):self.rejected(lambda:self.data['cases'][0].update(scope_rule_version='ANY_ANDROID'))
 def test_reject_gold(self):self.rejected(lambda:self.data['cases'][0].update(gold=True))
 def test_reject_qa(self):self.rejected(lambda:self.data['cases'][0].update(qa_admitted=True))
 def test_reject_device_run(self):self.rejected(lambda:self.data['cases'][0].update(device_run='PASS'))
 def test_reject_model_run(self):self.rejected(lambda:self.data['cases'][0].update(model_run='PASS'))
 def test_reject_source_review_as_correctness(self):self.rejected(lambda:self.data['cases'][0].update(answer_correctness='CORRECT'))
 def test_reject_live_crawl_promotion(self):self.rejected(lambda:self.data['counts'].update(new_live_questions=2))
 def test_reject_false_zero_type(self):self.rejected(lambda:self.data['counts'].update(expert_gold=False))
 def test_reject_absolute_post_date(self):self.rejected(lambda:self.data['cases'][0].update(absolute_post_date='2026-11-06'))
 def test_reject_patch_version_conflation(self):self.rejected(lambda:self.data['cases'][1]['version_facts'][0].update(value='8.1.45'))
 def test_reject_linked_as_installed(self):self.rejected(lambda:self.data['cases'][0]['version_facts'][0].update(role='QUESTION_AUTHOR_REPORTED_INSTALLED_NOT_RUNTIME_VERIFIED'))
 def test_reject_license_precondition_loss(self):self.rejected(lambda:self.data['cases'][1]['evidence'][0].update(quote='NextGen SimulScan requires a Mobility DNA Enterprise license.'))
 def test_reject_cross_case_document(self):self.rejected(lambda:self.data['cases'][0]['evidence'][0].update(document_id='datawedge81'))
 def test_reject_source_digest_drift(self):self.rejected(lambda:self.sources['xamarin70'].update(body_sha256='0'*64))
 def test_reject_history_promotion(self):self.rejected(lambda:self.sources['xamarin70'].update(historical_page_at_question_date_verified=True))
 def test_reject_raw_html_field(self):self.rejected(lambda:self.sources['xamarin70'].update(raw_html='unexpected'))
 def test_reject_unapproved_field(self):self.rejected(lambda:self.data['cases'][0].update(customer_transcript='unexpected'))
 def test_reject_official_url_change(self):self.rejected(lambda:self.sources['xamarin70'].update(url='https://example.com/'))
 def test_reject_quote_budget(self):self.rejected(lambda:self.data['cases'][0]['evidence'][0].update(quote='word '*26))
 def test_reject_duplicate_json_keys(self):
  with self.assertRaises(ValueError):v.strict('{"x":1,"x":2}')
 def test_reject_nonfinite_json(self):
  with self.assertRaises(ValueError):v.strict('{"x":NaN}')
 def test_bounded_read_only_workflow(self):
  workflow=(ROOT.parents[1]/'.github/workflows/mobile-evidence-tests.yml').read_text()
  for token in ['contents: read','persist-credentials: false','timeout-minutes: 5','actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683','actions/setup-python@a26af69be951a213d495a4c3e4e4022e16d87065']:self.assertIn(token,workflow)
  for token in ['secrets.', 'vercel ', 'git push','pull_request_target','contents: write','pip install']:self.assertNotIn(token,workflow)
 def test_manifest_tamper_rejected(self):
  with tempfile.TemporaryDirectory() as td:
   root=Path(td);(root/'file.json').write_text('{}');m={'schema_version':'1.0.0','files':[{'path':'file.json','bytes':2,'sha256':'0'*64}]};(root/'MANIFEST.json').write_text(json.dumps(m))
   with self.assertRaises(ValueError):v.verify_manifest(root)
 def test_manifest_parent_path_rejected(self):
  with tempfile.TemporaryDirectory() as td:
   root=Path(td);m={'schema_version':'1.0.0','files':[{'path':'../file','bytes':0,'sha256':'0'*64}]};(root/'MANIFEST.json').write_text(json.dumps(m))
   with self.assertRaises(ValueError):v.verify_manifest(root)
 def test_manifest_unlisted_file_rejected(self):
  with tempfile.TemporaryDirectory() as td:
   root=Path(td);(root/'extra').write_text('x');(root/'MANIFEST.json').write_text(json.dumps({'schema_version':'1.0.0','files':[]}))
   with self.assertRaises(ValueError):v.verify_manifest(root)
 def test_coordinated_answer_injection_rejected(self):
  self.data['cases'][0]['question_summary']+=' The fix is to call Enable and Read.'
  self.questions=v.expected_projection(self.data)
  with self.assertRaises(ValueError):self.check()
 def test_coordinated_question_version_change_rejected(self):
  self.data['cases'][0]['version_facts'][0]['value']='7.1'
  self.questions=v.expected_projection(self.data)
  with self.assertRaises(ValueError):self.check()
 def test_nested_manifest_not_ignored(self):
  with tempfile.TemporaryDirectory() as td:
   root=Path(td)/'copy';shutil.copytree(ROOT,root);(root/'nested').mkdir();(root/'nested/MANIFEST.json').write_text('{"synthetic":"unlisted"}')
   with self.assertRaises(ValueError):v.verify_manifest(root)
 def test_bytecode_directory_content_not_ignored(self):
  with tempfile.TemporaryDirectory() as td:
   root=Path(td)/'copy';shutil.copytree(ROOT,root);(root/'__pycache__').mkdir();(root/'__pycache__/extra.txt').write_text('synthetic unlisted content')
   with self.assertRaises(ValueError):v.verify_manifest(root)
 def test_precise_question_anchor(self):self.assertEqual(v.sha(v.canonical(self.questions)),v.QUESTION_INPUT_SHA256)
if __name__=='__main__':unittest.main(verbosity=2)
