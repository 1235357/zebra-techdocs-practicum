"""Exact Nov30 maintenance ledger and published-report GET checks."""
import unittest
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
import test_android_integration,test_device_readiness,test_ehs_lifecycle
MODULES=(test_android_integration,test_device_readiness,test_ehs_lifecycle)
class IntegratedReportTransitionTests(unittest.TestCase):
 def test_exact_transition_chain_is_pure_and_uses_all_pins(self):
  for mod in MODULES:
   rows=mod.INTEGRATED_REPORT_TRANSITIONS_20261130
   before={p:b for p,b,a in rows};expected={p:a for p,b,a in rows}
   self.assertEqual(mod.apply_integrated_report_transition(before),expected)
   self.assertEqual(before,{p:b for p,b,a in rows})
   for path in before:
    broken=dict(before);broken[path]='0'*40
    with self.assertRaisesRegex(ValueError,'Transition after mismatch'):mod.apply_integrated_report_transition(broken)
 def test_public_report_assets_match_explicit_route_contents(self):
  app=create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})
  d=test_android_integration.ROOT/'research-platform/frontend/document-reader'
  with TestClient(app) as c:
   for name,mime in [('integrated-findings-20261130.html','text/html'),('integrated-findings-20261130.css','text/css'),('Zebra_Integrated_Findings_20261130.pdf','application/pdf')]:
    response=c.get('/document-reader/'+name)
    self.assertEqual(response.status_code,200)
    self.assertTrue(response.headers['content-type'].startswith(mime))
    self.assertEqual(response.content,(d/name).read_bytes())
 def test_dec09_exact_chain_preserves_old_pins_and_rejects_bad_predecessors(self):
  for mod in MODULES:
   rows=mod.FINAL_REPORT_TRANSITIONS_20261209
   before={p:b for p,b,a in rows}; expected={p:a for p,b,a in rows}
   self.assertEqual(mod.apply_final_report_transition(before),expected)
   self.assertEqual(before,{p:b for p,b,a in rows})
   for path in before:
    with self.subTest(module=mod.__name__,path=path):
     broken=dict(before);broken[path]='0'*40
     with self.assertRaisesRegex(ValueError,'Transition after mismatch: '+path):
      mod.apply_final_report_transition(broken)
 def test_dec07_added_public_report_assets_match_exact_bytes(self):
  app=create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})
  d=test_android_integration.ROOT/'research-platform/frontend/document-reader'
  with TestClient(app) as c:
   for name,mime in [('Zebra_Final_Findings_20261207.pdf','application/pdf'),('privacy-policy.html','text/html'),('prospective-harness-workbook.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),('prospective-harness-matrix.csv','text/csv'),('harness-console-topology.png','image/png'),('harness-analytics-outcome-b.png','image/png')]:
    with self.subTest(name=name):
     r=c.get('/document-reader/'+name)
     self.assertEqual(r.status_code,200)
     self.assertTrue(r.headers['content-type'].startswith(mime))
     self.assertEqual(r.content,(d/name).read_bytes())
   response=c.get('/privacy-policy')
   self.assertEqual(response.status_code,200)
   self.assertEqual(response.content,(d/'privacy-policy.html').read_bytes())
 def test_swiss_preview_preservation_transition_is_pure_and_exact(self):
  for mod in MODULES:
   rows=mod.PREVIEW_REPORT_TRANSITIONS_20261209
   before={path:b for path,b,a in rows}; expected={path:a for path,b,a in rows}
   self.assertEqual(mod.apply_preview_report_transition(before),expected)
   self.assertEqual(before,{path:b for path,b,a in rows})
   for path in before:
    with self.subTest(module=mod.__name__,path=path):
     invalid=dict(before);invalid[path]='0'*40
     with self.assertRaisesRegex(ValueError,'Transition after mismatch: '+path):
      mod.apply_preview_report_transition(invalid)

 def test_customer_readme_transition_is_exact_and_rejects_invalid_predecessors(self):
  for mod in MODULES:
   rows=mod.CUSTOMER_README_TRANSITIONS_20261209
   before={path:b for path,b,a in rows}; expected={path:a for path,b,a in rows}
   self.assertEqual(mod.apply_customer_readme_transition(before),expected)
   self.assertEqual(before,{path:b for path,b,a in rows})
   for path in before:
    with self.subTest(module=mod.__name__,path=path):
     invalid=dict(before);invalid[path]='0'*40
     with self.assertRaisesRegex(ValueError,'Transition after mismatch: '+path):
      mod.apply_customer_readme_transition(invalid)
