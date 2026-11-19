from pathlib import Path
from unittest import TestCase
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
D=Path(__file__).resolve().parent.parent/'frontend/document-reader/stagenow56-smartprofiles'
class StageNow56Test(TestCase):
 def test_exact_step_and_source_restoration(self):
  o,m,c=[html.fromstring((D/f).read_bytes()) for f in ('original.html','index.html','clean.html')]
  for t in (o,m,c):
   self.assertEqual(len(t.xpath('//article//img')),15)
   self.assertEqual(len(t.xpath('//article//*[self::h2 or self::h3 or self::h4]')),12)
   self.assertEqual(len(t.xpath('//*[contains(text(),"barcodes. See the official source.")]')),2)
   self.assertFalse(t.xpath('//script|//iframe|//form|//*[@onclick]'))
  for t in (m,c):
   n=t.get_element_by_id('smart-profile-plus-error')
   self.assertEqual(n.getparent().xpath('.//img/@src'),['assets/sn50_smartprofile_04.png'])
   self.assertIn('https://support.zebra.com/article/000022717',n.xpath('.//a/@href'))
   self.assertIn('does not establish',n.text_content())
   n.getparent().remove(n)
   self.assertEqual(html.tostring(t.xpath('//article')[0]),html.tostring(o.xpath('//article')[0]))
 def test_bounded_production_assets(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':'zebra-techdocs-practicum.vercel.app','VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for p in D.rglob('*'):
    if not p.is_file():continue
    r=c.get('/document-reader/stagenow56-smartprofiles/'+p.relative_to(D).as_posix())
    self.assertEqual((r.status_code,r.content),(200,p.read_bytes()))
   self.assertEqual(c.get('/document-reader/stagenow56-smartprofiles/assets/sn5_14.png').status_code,404)
   self.assertEqual(c.get('/document-reader/stagenow56-smartprofiles/assets/sn5_13ab.png').status_code,404)
