from pathlib import Path
from unittest import TestCase
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
D=Path(__file__).resolve().parent.parent/'frontend/document-reader/dw15-profiles-list'
class ProfilesListReview(TestCase):
 def test_fidelity_and_registration_boundary(self):
  original, marked, clean = [html.fromstring((D/p).read_bytes()) for p in ('original.html','index.html','clean.html')]
  for view in (marked,clean):
   spot=view.get_element_by_id('profiles-list-result-receiver')
   self.assertEqual(spot.getprevious().get('id'),'examplecode')
   self.assertEqual(spot.getnext().tag,'pre')
   self.assertEqual([x.text_content() for x in view.xpath('//pre')],[x.text_content() for x in original.xpath('//pre')])
   self.assertIn('excerpt',spot.text_content())
   self.assertIn('RESULT_GET_PROFILES_LIST',spot.text_content())
   self.assertIn('https://techdocs.zebra.com/datawedge/15-0/guide/api/overview/#receivingresults',spot.xpath('.//a/@href'))
   self.assertFalse(view.xpath('//script|//iframe|//form'))
  self.assertEqual(len(original.xpath('//h1|//h2|//h3')),6)
  self.assertTrue(marked.get_element_by_id('profiles-list-result-receiver').xpath('.//ins'))
  self.assertFalse(clean.xpath('//ins'))
 def test_route_exactness(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':'zebra-techdocs-practicum.vercel.app','VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for p in ('original.html','index.html','clean.html','provenance.html','review.css'):
    r=c.get('/document-reader/dw15-profiles-list/'+p)
    self.assertEqual((r.status_code,r.content),(200,(D/p).read_bytes()))
   self.assertEqual(c.get('/document-reader/dw15-profiles-list/unlisted.html').status_code,404)
