import json,re,unittest
from pathlib import Path
from html import unescape
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NAME='stagenow32-lki'
CASE='ZF-679c2e28308240c6'
OLD='On most devices, the indicator is displayed in the Status Bar at the top of the screen.'
class LKIReview(unittest.TestCase):
 def test_exact_replacement_preserves_structure(self):
  orig,marked,clean=[(D/NAME/f).read_text() for f in ('original.html','index.html','clean.html')]
  tags=lambda s,tag:re.findall(r'<'+tag+r'\b[^>]*>',s)
  for mode in (marked,clean):
   for tag in ('h[1-6]','table','pre','img'):
    self.assertEqual(tags(mode,tag),tags(orig,tag))
   self.assertRegex(mode,r'id=["\']lki-version-scope["\']')
   self.assertNotRegex(mode,r'<(?:script|iframe|form)\b')
  self.assertEqual(unescape(orig).count(OLD),1)
  self.assertRegex(unescape(marked),r'<del[^>]*>\s*'+re.escape(OLD))
  self.assertRegex(unescape(marked),r'<ins[^>]*>[^<]*3\.3')
  self.assertNotIn(OLD,unescape(clean))
  self.assertIn('MC93 devices only',unescape(clean))
  self.assertIn('MX 9.0',unescape(clean))
 def test_public_routes_and_case_identity(self):
  config={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  prefix='/document-reader/'+NAME+'/'
  with TestClient(create_vercel_app(config)) as c:
   for f in (D/NAME).rglob('*'):
    if f.is_file():
     r=c.get(prefix+f.relative_to(D/NAME).as_posix())
     self.assertEqual(r.status_code,200);self.assertEqual(r.content,f.read_bytes())
   self.assertEqual(c.get(prefix+'source.json').status_code,404)
   case=next(x for x in json.loads((D/'table-data.json').read_bytes())['rows'] if x[0]==CASE)
   self.assertEqual(case[9],'https://'+PUBLIC_HOST+prefix+'index.html#lki-version-scope')
