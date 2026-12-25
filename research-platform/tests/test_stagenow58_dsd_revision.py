import re
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST

DOC=Path(__file__).resolve().parents[1]/'frontend/document-reader/stagenow58-dsd'
KEY='dsd-xpert-step'
class StageNow58DSDTest(unittest.TestCase):
 def test_scoped_addition_and_original_retained(self):
  def article(f):
   return re.search(r'<article>(.*?)</article>',(DOC/f).read_text(),re.S).group(1)
  o,m,c=[article(x) for x in ('original.html','index.html','clean.html')]
  for a in (m,c):
   section=re.search(r'<section\b.*?</section>',a,re.S).group()
   self.assertNotRegex(section,r'<del\b|Delete the StageNow DB|was caused|reinstall')
   self.assertIn('For a confirmed plug-in CSP',section)
   self.assertTrue(a.index(KEY)<a.index('id="plugincspissues"'))
   self.assertEqual(a.replace(section,''),o)
  self.assertIn('Added section',m);self.assertNotIn('Added section',c)
 def test_inert_scoped_copy(self):
  for p in DOC.glob('*.html'):
   s=p.read_text();self.assertIn("default-src 'none'",s)
   self.assertNotRegex(s,r'<(?:script|iframe|form|object)\b|\son\w+=|[\u3400-\u9fff]|10\.61\.')
 def test_production_narrow_routes_and_two_prior_assets(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for f in DOC.rglob('*'):
    if f.is_file():
     r=c.get('/document-reader/stagenow58-dsd/'+f.relative_to(DOC).as_posix());self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   self.assertEqual(c.get('/document-reader/eb33-featuredemo/assets/feature-demo-barcode.png').status_code,200)
   self.assertEqual(c.get('/document-reader/dw82-gs1-intent/clean.html').status_code,200)
   self.assertIn('/document-reader/stagenow58-dsd/index.html#dsd-xpert-step',c.get('/document-reader/corpus-v2.json').text)
