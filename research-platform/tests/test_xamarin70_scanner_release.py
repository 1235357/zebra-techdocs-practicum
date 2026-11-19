from pathlib import Path
from unittest import TestCase
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
P=Path(__file__).resolve().parent.parent/'frontend/document-reader/xamarin70-scanner'
SITE='zebra-techdocs-practicum.vercel.app'
class XamarinScannerReview(TestCase):
 def test_in_place_readiness_and_source_examples(self):
  o,r,c=(html.fromstring((P/(x+'.html')).read_bytes()) for x in ('original','index','clean'))
  for mode in (o,r,c):
   self.assertEqual(len(mode.xpath('//article//h2|//article//h3|//article//h4')),11)
   self.assertFalse(mode.xpath('//script|//iframe|//form'))
   self.assertEqual([x.text_content() for x in mode.xpath('//article//pre')],[x.text_content() for x in o.xpath('//article//pre')])
  self.assertIsNotNone(r.get_element_by_id('scanner-enable-readiness'))
  self.assertIn('enabled and idle and no read is pending',c.get_element_by_id('scanner-enable-readiness').text_content())
  self.assertIn('GetInstance',o.get_element_by_id('initscanner').getparent().text_content())
  self.assertIn('asynchronous',c.get_element_by_id('scanner-enable-readiness').getparent().text_content())
 def test_routes_and_separate_methods(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':SITE,'VERCEL_GIT_COMMIT_REF':'main'})) as cl:
   for n in ('index.html','clean.html','original.html','provenance.html','review.css'):
    u=cl.get('/document-reader/xamarin70-scanner/'+n);self.assertEqual(u.status_code,200);self.assertEqual(u.content,(P/n).read_bytes())
   self.assertEqual(cl.get('/document-reader/xamarin70-scanner/unlisted.html').status_code,404)
   a=html.fromstring(cl.get('/document-reader/methods.html').content)
   self.assertIsNotNone(a.get_element_by_id('five-case-evidence'));self.assertIsNotNone(a.get_element_by_id('ehs-cross-reference-replay'))
