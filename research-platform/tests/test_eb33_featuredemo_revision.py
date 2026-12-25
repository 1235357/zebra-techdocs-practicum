import re
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST

DOC=Path(__file__).resolve().parents[1]/'frontend/document-reader/eb33-featuredemo'
KEY='enable-versus-start'
class EB33FeaturedemoTest(unittest.TestCase):
 def test_order_and_preservation(self):
  def article(f):
   return re.search(r'<article>(.*?)</article>',(DOC/f).read_text(),re.S).group(1)
  o,m,c=[article(x) for x in ('original.html','index.html','clean.html')]
  self.assertTrue(all(x.count('–')==5 and 'â' not in x for x in (o,m,c)))
  self.assertEqual(m.count('<del>'),1); self.assertEqual(m.count('<ins>'),1)
  self.assertIn('<del>This will start the chosen scanner on the device.</del>',m)
  self.assertTrue(all(x.count('<li>')==5 and x.count('<img ')==1 and 'id="'+KEY+'"' in x for x in (o,m,c)))
  self.assertEqual(o.split('<p id="'+KEY+'"')[0],m.split('<p id="'+KEY+'"')[0])
  self.assertEqual(o.split('<li>')[-1],m.split('<li>')[-1])
  self.assertEqual(o.split('<li>')[-1],c.split('<li>')[-1])
 def test_scope_and_static_markup(self):
  for p in DOC.glob('*.html'):
   s=p.read_text(); self.assertIn("default-src 'none'",s)
   self.assertNotRegex(s,r'<(?:script|iframe|form|object)\b|\son\w+=|[\u3400-\u9fff]')
  self.assertIn('Device and model tests: NOT_RUN',(DOC/'provenance.html').read_text())
 def test_production_narrow_routes_and_old_assets(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for f in DOC.rglob('*'):
    if f.is_file():
     r=c.get('/document-reader/eb33-featuredemo/'+f.relative_to(DOC).as_posix()); self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   self.assertEqual(c.get('/document-reader/dw82-gs1-intent/clean.html').status_code,200)
   self.assertIn('/document-reader/eb33-featuredemo/index.html#enable-versus-start',c.get('/document-reader/corpus-v2.json').text)
