import json,re,unittest
from pathlib import Path
from html import unescape
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NAME='dw73-suspend'
CASE='ZF-a23c848aff75ced3'
ANCHOR='suspend-result-vs-status'
class SuspendReview(unittest.TestCase):
 def test_one_grounded_addition(self):
  orig,marked,clean=[(D/NAME/f).read_text() for f in ('original.html','index.html','clean.html')]
  for view in (marked,clean):
   self.assertIn('IDLE</code> is expected after suspension',view)
   self.assertIn('can also occur for other reasons',view)
   self.assertIn('using the result alone as confirmation',view)
   self.assertNotRegex(view,r'<(?:script|iframe|form)\b')
   self.assertRegex(view,r'(?s)Once scanning is suspended.*?</p>\s*<p class="proposal" id="'+ANCHOR+'"')
   unwrap=re.sub(r'<(p|aside)\b(?=[^>]*\bid="(?:'+ANCHOR+r'|suspend-evidence)")[^>]*>.*?</\1>','',view,flags=re.S)
   self.assertEqual(unwrap,orig)
  self.assertEqual(marked.count('<ins>'),1);self.assertEqual(clean.count('<ins>'),0)
 def test_public_routes_and_case_identity(self):
  config={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  prefix='/document-reader/'+NAME+'/'
  with TestClient(create_vercel_app(config)) as c:
   for f in ('index.html','clean.html','original.html','provenance.html','review.css'):
    r=c.get(prefix+f);self.assertEqual(r.status_code,200);self.assertEqual(r.content,(D/NAME/f).read_bytes())
   self.assertEqual(c.get(prefix+'source.json').status_code,404)
   case=next(x for x in json.loads((D/'table-data.json').read_bytes())['rows'] if x[0]==CASE)
   self.assertEqual(case[9],'https://'+PUBLIC_HOST+prefix+'index.html#'+ANCHOR)
