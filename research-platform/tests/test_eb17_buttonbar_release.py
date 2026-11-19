from pathlib import Path
from unittest import TestCase
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app

P=Path(__file__).resolve().parent.parent/'frontend/document-reader/eb17-buttonbar'
A='buttonbar1-javascript-case'
SITE='zebra-techdocs-practicum.vercel.app'
class ButtonBarReview(TestCase):
 def test_article_scope_and_separate_meta_identifier(self):
  original,review,clean=(html.fromstring((P/(x+'.html')).read_bytes()) for x in ('original','index','clean'))
  for x in (original,review,clean):
   self.assertEqual(len(x.xpath('//article//table')),5)
   self.assertEqual(len(x.xpath('//article//h2|//article//h3|//article//h4')),8)
   self.assertEqual(len(x.xpath('//article//pre')),3)
   self.assertTrue(any('HTTP-Equiv="ButtonBar1"' in p.text_content() for p in x.xpath('//article//pre')))
   self.assertFalse(x.xpath('//script|//iframe|//form'))
  self.assertIn('ButtonBar1.method()',original.text_content())
  self.assertNotIn('ButtonBar1.method()',clean.text_content())
  self.assertIn('buttonBar1.method()',clean.text_content())
  self.assertTrue(review.get_element_by_id(A).xpath('.//del|.//ins'))
 def test_exact_routes(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':SITE,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ('index.html','clean.html','original.html','provenance.html','review.css'):
    r=c.get('/document-reader/eb17-buttonbar/'+name)
    self.assertEqual(r.status_code,200)
    self.assertEqual(r.content,(P/name).read_bytes())
   self.assertEqual(c.get('/document-reader/eb17-buttonbar/unknown.html').status_code,404)
