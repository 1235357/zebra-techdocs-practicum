from pathlib import Path
import unittest
from lxml import html,etree
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader/dw14-rfid'
class RfidBank(unittest.TestCase):
 def test_article_parity_and_exact_revision_scope(self):
  docs=[html.parse(str(D/f)).xpath('//article')[0] for f in ('index.html','clean.html','original.html')]
  for i,p in enumerate(docs):
   self.assertEqual(len(p.xpath('.//h2')),5)
   self.assertEqual(len(p.xpath('.//img')),2)
   a=p.xpath('.//*[@id="read-bank-vs-prefilter-bank"]')
   self.assertEqual(len(a),int(i!=2)); self.assertEqual(len(p.xpath('.//ins')),int(i==0))
   if a:self.assertTrue(a[0].getparent().text_content().strip().startswith('Memory bank'))
   self.assertFalse(p.xpath('.//script|.//iframe|.//form'))
   for n in p.xpath('.//*[@id="read-bank-vs-prefilter-bank" or @id="rfid-bank-evidence"]'):n.getparent().remove(n)
  self.assertEqual(len(set(map(etree.tostring,docs))),1)
 def test_exact_routes(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   files=[f for f in D.rglob('*') if f.is_file()];self.assertEqual(len(files),7)
   for f in files:
    r=c.get('/document-reader/dw14-rfid/'+f.relative_to(D).as_posix())
    self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   self.assertEqual(c.post('/document-reader/dw14-rfid/index.html').status_code,404)
