from pathlib import Path
import unittest
from lxml import html,etree
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader/dw11-result'
class ResultReview(unittest.TestCase):
 def test_in_place_untouched_code(self):
  docs=[html.parse(str(D/n)).xpath('//article')[0] for n in ('index.html','clean.html','original.html')]
  for i,p in enumerate(docs):
   self.assertEqual(len(p.xpath('.//h2|.//h3')),7); self.assertEqual(len(p.xpath('.//pre')),4)
   a=p.xpath('.//*[@id="command-status-and-result-details"]')
   self.assertEqual(len(a),int(i!=2));self.assertEqual(len(p.xpath('.//ins')),int(i==0))
   if a:self.assertEqual(a[0].getprevious().getprevious().get('id'),'generateandreceiveresultcodes')
   self.assertFalse(p.xpath('.//script|.//iframe|.//form'))
   for n in p.xpath('.//*[@id="command-status-and-result-details" or @id="result-evidence"]'):n.getparent().remove(n)
  self.assertEqual(len(set(map(etree.tostring,docs))),1)
 def test_exact_routes(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   fs=sorted(D.iterdir()); self.assertEqual(len(fs),5)
   for f in fs:
    r=c.get('/document-reader/dw11-result/'+f.name)
    self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   self.assertEqual(c.post('/document-reader/dw11-result/index.html').status_code,404)
