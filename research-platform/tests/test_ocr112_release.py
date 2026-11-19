from pathlib import Path
import unittest
from lxml import html, etree
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

D=Path(__file__).resolve().parents[1]/'frontend/document-reader/dw112-workflow'
SCOPE='image-capture-versus-free-form-ocr'
OFFICIAL='https://techdocs.zebra.com/datawedge/'
class WorkflowEdition(unittest.TestCase):
 def test_article_parity_scope_assets(self):
  docs=[html.parse(str(D/f)).xpath('//article')[0] for f in ('index.html','clean.html','original.html')]
  for i,p in enumerate(docs):
   self.assertEqual(len(p.xpath('.//h2|.//h3|.//h4')),17)
   self.assertEqual(len(p.xpath('.//table')),10)
   self.assertEqual(len(p.xpath('.//img')),25)
   self.assertEqual(len(p.xpath('.//*[contains(@class,"source-omission")]')),23)
   self.assertFalse(p.xpath('.//script|.//iframe|.//object|.//form'))
   for img in p.xpath('.//img'):
    s=img.get('src')
    self.assertRegex(s,r'^assets/[a-z0-9-]+\.png$')
    self.assertTrue((D/s).is_file())
   added=p.xpath('.//*[@id=$a]',a=SCOPE)
   self.assertEqual(len(added),int(i!=2))
   self.assertEqual(len(p.xpath('.//ins')),int(i==0))
   if added:
    n=added[0]
    self.assertEqual(n.getprevious().tag,'ul')
    n2=n.getnext().getnext() if i==0 else n.getnext()
    self.assertIn('SetConfig',n2.text_content())
    self.assertIn('introduced in DataWedge 11.4',n.text_content())
    self.assertEqual(n.xpath('.//a/@href'),[OFFICIAL+'11-4/guide/input/workflow/#freeformocr'])
   for n in p.xpath('.//*[@id=$a or @id="workflow-evidence"]',a=SCOPE):n.getparent().remove(n)
  self.assertEqual(len(set(map(etree.tostring,docs))),1)
 def test_exact_routes_and_omitted_samples(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   fs=[f for f in D.rglob('*') if f.is_file()]
   self.assertEqual(len(fs),23)
   for f in fs:
    r=c.get('/document-reader/dw112-workflow/'+f.relative_to(D).as_posix())
    self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   for asset in ('driver-license-usa.jpg','license-plate-ny.jpg','vin-sample.jpg','field-service-meter.jpg','vin-variant.png','tin-sample-1.png'):
    self.assertEqual(c.get('/document-reader/dw112-workflow/assets/'+asset).status_code,404)
   self.assertEqual(c.post('/document-reader/dw112-workflow/index.html').status_code,404)
