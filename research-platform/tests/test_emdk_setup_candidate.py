import re
import unittest
from lxml import html as parse_html
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import PUBLIC_HOST, create_vercel_app

class EmdkCandidate(unittest.TestCase):
 def test_exact_routes_and_page_equivalence(self):
  directory=Path(__file__).resolve().parents[1]/'frontend/document-reader/emdk-setup9'
  prefix='/document-reader/emdk-setup9/'
  settings={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  with TestClient(create_vercel_app(settings)) as c:
   home=c.get('/')
   self.assertEqual(home.status_code,200)
   corpus=c.get('/document-reader/corpus-v2.json')
   self.assertEqual(corpus.status_code,200)
   matches=[x for x in corpus.json()['cases'] if x['id']=='ZF-87952b19266547c4']
   self.assertEqual(len(matches),1)
   self.assertEqual(matches[0]['revisionUrl'],prefix+'index.html#package-version')
   for p in directory.rglob('*'):
    if not p.is_file(): continue
    r=c.get(prefix+p.relative_to(directory).as_posix())
    self.assertEqual(r.status_code,200,p.name)
    self.assertEqual(r.content,p.read_bytes())
    self.assertIn("connect-src 'none'",r.headers['content-security-policy'])
    self.assertNotIn('unsafe-inline',r.headers['content-security-policy'])
   marks=c.get(prefix+'index.html').text
   clean=c.get(prefix+'clean.html').text
   original=c.get(prefix+'original.html').text
   self.assertEqual([p.count('<ins>') for p in (marks,clean,original)],[1,0,0])
   self.assertNotIn('configured package feed',original)
   for h in (marks,clean,original):
    self.assertIn('id="package-version"',h)
    self.assertIn('href="/#case-table"',h)
    self.assertIn('href="review.css"',h)
    self.assertEqual(re.findall('<pre>.*?</pre>',h,re.S),re.findall('<pre>.*?</pre>',original,re.S))
    self.assertEqual(h.count('<img '),11)
   self.assertEqual(c.get(prefix+'assets/unlisted.png').status_code,404)
   self.assertEqual(c.post(prefix+'index.html').status_code,404)
  for settings in ({}, dict(settings,VERCEL_GIT_COMMIT_REF='other')):
   with TestClient(create_vercel_app(settings)) as c:
    self.assertEqual(c.get(prefix+'index.html').status_code,404)

 def test_preservation_rejects_wrong_base_and_inventory(self):
  from test_ehs_lifecycle import (
   EMDK_SETUP_FILES, EMDK_SETUP_TRANSITIONS, apply_emdk_setup_transition,
   validate_emdk_setup_inventory,
  )
  from unittest.mock import patch
  expected={path: before for path,before,after in EMDK_SETUP_TRANSITIONS}
  self.assertEqual(apply_emdk_setup_transition(expected),
                   {path: after for path,before,after in EMDK_SETUP_TRANSITIONS})
  for path in expected:
   with self.assertRaisesRegex(ValueError,'EMDK Setup transition mismatch'):
    apply_emdk_setup_transition(dict(expected,**{path:'0'*40}))
  # Isolate the exact new layer; the existing whole-tree test exercises all prior layers.
  historical={f'historical/{i}' for i in range(443)}
  combined=historical|EMDK_SETUP_FILES
  with patch('test_ehs_lifecycle.validate_oem_table_inventory') as prior:
   validate_emdk_setup_inventory(combined)
   prior.assert_called_once_with(historical)
   for wrong in (combined-{next(iter(EMDK_SETUP_FILES))},
                 combined|{'unexpected/candidate'},
                 [*combined,next(iter(EMDK_SETUP_FILES))]):
    with self.assertRaisesRegex(ValueError,'Exact EMDK Setup inventory required'):
     validate_emdk_setup_inventory(wrong)
