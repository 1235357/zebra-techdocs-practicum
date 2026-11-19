from pathlib import Path
from unittest import TestCase
from lxml import html
from PIL import Image
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
import hashlib

P=Path(__file__).resolve().parent.parent/'frontend/document-reader/ehs40-wireless'
A='wireless-info-not-wifi-settings'
SITE='zebra-techdocs-practicum.vercel.app'
class EhsWirelessReview(TestCase):
 def test_source_and_exact_local_edit(self):
  original,review,clean=(html.fromstring((P/(x+'.html')).read_bytes()) for x in ('original','index','clean'))
  for x in (original,review,clean):
   self.assertEqual(len(x.xpath('//article//h2|//article//h3|//article//h4')),34)
   self.assertEqual(x.xpath('//article//img/@src'),['assets/homePrompt.png'])
   self.assertFalse(x.xpath('//script|//iframe|//form'))
  self.assertIn('display wireless settings',original.text_content())
  self.assertNotIn('display wireless settings',clean.text_content())
  self.assertIn('show selected wireless connection information in User Mode',clean.text_content())
  self.assertIn('Android Wi-Fi Settings',clean.get_element_by_id('wireless-info-scope').text_content())
  self.assertTrue(review.get_element_by_id(A).xpath('.//del|.//ins'))
  asset=P/'assets/homePrompt.png'
  self.assertEqual(hashlib.sha256(asset.read_bytes()).hexdigest(),'60553d53e410012cc433684733080bf1d40cb9707f0f8b39c18e9d39736318c4')
  with Image.open(asset) as im:
   self.assertEqual(im.size,(428,312));self.assertEqual(im.info,{})
 def test_exact_routes(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':SITE,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ('index.html','clean.html','original.html','provenance.html','review.css','assets/homePrompt.png'):
    r=c.get('/document-reader/ehs40-wireless/'+name)
    self.assertEqual(r.status_code,200)
    self.assertEqual(r.content,(P/name).read_bytes())
   self.assertEqual(c.get('/document-reader/ehs40-wireless/assets/unlisted.png').status_code,404)
