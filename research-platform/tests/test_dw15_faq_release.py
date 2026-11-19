from pathlib import Path
import unittest
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

D=Path(__file__).resolve().parents[1]/'frontend/document-reader/dw15-faq'
class FaqRelease(unittest.TestCase):
 def test_anchored_replacement_and_image(self):
  mark,clean,original=[html.parse(str(D/f)) for f in ('index.html','clean.html','original.html')]
  for p in (mark,clean,original):
   self.assertEqual(len(p.xpath('//article//h2|//article//h3')),20)
   self.assertEqual(len(p.xpath('//article//pre')),2)
   self.assertEqual(len(p.xpath('//article//img[@src="assets/version_selector.png"]')),1)
   self.assertFalse(p.xpath('//script|//iframe|//form'))
  self.assertEqual(mark.xpath('string(//*[@id="scanner-status-vs-decode-outcome"]/ins)'),clean.xpath('string(//*[@id="scanner-status-vs-decode-outcome"])'))
  self.assertIn('successful or failed scans',mark.xpath('string(//*[@id="scanner-status-vs-decode-outcome"]/del)'))
  self.assertNotIn('successful or failed scans',clean.xpath('string(//article)'))
  self.assertIn('successful or failed scans',original.xpath('string(//article)'))
 def test_exact_routes(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   files=sorted(f for f in D.rglob('*') if f.is_file())
   self.assertEqual(len(files),6)
   for f in files:
    r=c.get('/document-reader/dw15-faq/'+f.relative_to(D).as_posix())
    self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   self.assertEqual(c.post('/document-reader/dw15-faq/index.html').status_code,404)
