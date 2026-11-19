from pathlib import Path
from unittest import TestCase
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
D=Path(__file__).resolve().parent.parent/'frontend/document-reader/emdk70-dependency'
class DependencyReview(TestCase):
 def test_exact_legacy_setup(self):
  o,m,c=[html.fromstring((D/f).read_bytes()) for f in ('original.html','index.html','clean.html')]
  for t in (o,m,c):
   self.assertTrue(t.xpath('//*[@id="techdocs-archive-a-newer-version-of-this-product-and-documentation-are-available-see-the-latest"]'))
   self.assertEqual(len(t.xpath('//pre')),2)
   self.assertEqual(len(t.xpath('//img')),8)
   for what in ('//pre','//blockquote'):
    self.assertEqual([x.text_content() for x in o.xpath(what)],[x.text_content() for x in t.xpath(what)])
   self.assertFalse(t.xpath('//script|//iframe|//form|//*[@style]'))
  for t in (m,c):
   a=t.get_element_by_id('check-sdk-dependency-repository')
   self.assertEqual(a.getprevious().tag,'pre')
   self.assertEqual(a.getparent().xpath('./p/strong[1]')[0].text_content(),'Enable the EMDK SDK')
   self.assertIn('https://techdocs.zebra.com/emdk-for-android/13-0/guide/setup/#buildconfiguration',a.xpath('.//a/@href'))
   self.assertIn('does not establish',a.text_content())
  self.assertEqual(len(m.xpath('//ins')),1)
  self.assertFalse(c.xpath('//ins'))
 def test_bounded_production_assets(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':'zebra-techdocs-practicum.vercel.app','VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for p in D.rglob('*'):
    if not p.is_file():continue
    r=c.get('/document-reader/emdk70-dependency/'+p.relative_to(D).as_posix())
    self.assertEqual((r.status_code,r.content),(200,p.read_bytes()))
   self.assertEqual(c.get('/document-reader/emdk70-dependency/assets/unlisted.png').status_code,404)
