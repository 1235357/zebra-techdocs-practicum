from pathlib import Path
import unittest
from lxml import html,etree
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader/emdk11-rs6100'
class Rs6100(unittest.TestCase):
 def test_article_parity_and_exact_revision_scope(self):
  docs=[html.parse(str(D/f)).xpath('//article')[0] for f in ('index.html','clean.html','original.html')]
  for i,p in enumerate(docs):
   self.assertEqual(len(p.xpath('.//h2|.//h3|.//h4')),77)
   a=p.xpath('.//*[@id="rs6100-device-enumeration"]')
   self.assertEqual(len(a),int(i!=2));self.assertEqual(len(p.xpath('.//ins')),int(i==0))
   if a:
    self.assertEqual(a[0].getprevious().getprevious().get('id'),'scannersandimagers')
    self.assertIn('getSupportedDevicesInfo()',a[0].text_content())
   for n in p.xpath('.//*[@id="rs6100-device-enumeration" or @id="rs6100-evidence"]'):n.getparent().remove(n)
   self.assertFalse(p.xpath('.//script|.//iframe|.//form|.//button[not(@disabled)]'))
  self.assertEqual(len(set(map(etree.tostring,docs))),1)
 def test_exact_routes(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   fs=[f for f in D.rglob('*') if f.is_file()];self.assertEqual(len(fs),5)
   for f in fs:
    r=c.get('/document-reader/emdk11-rs6100/'+f.relative_to(D).as_posix())
    self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   self.assertEqual(c.post('/document-reader/emdk11-rs6100/index.html').status_code,404)
