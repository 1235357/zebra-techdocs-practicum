from pathlib import Path
from unittest import TestCase
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
import hashlib,json
D=Path(__file__).resolve().parent.parent/'frontend/document-reader'
SITE='zebra-techdocs-practicum.vercel.app'
class R46Batch(TestCase):
 def test_dual_rows_and_sources(self):
  rows=json.loads((D/'table-data.json').read_bytes())['rows']
  self.assertEqual(len(rows),53)
  self.assertEqual([r[0] for r in rows[-13:-11]],['ZF-945d14c065e4c7d8','ZF-8b041d8405cdf023'])
  self.assertTrue(rows[-12][9].endswith('sc13-revised.html#set-config-multiple-plugin-bundles'))
  old=next(r for r in rows if r[0]=='ZF-152088f63120d0f2')
  self.assertTrue(old[9].endswith('sc13-revised.html#plugin_configbundle'))
 def test_exact_variants_and_sites(self):
  x=[html.fromstring((D/n).read_bytes()) for n in ('sc13-original.html','sc13-revised.html','sc13-multiplugin-clean.html')]
  self.assertEqual(hashlib.sha256((D/'sc13-original.html').read_bytes()).hexdigest(),'118d56556880b048221b8398b2b24161aa3601b7781d4fad3bed4c2b11c4614f')
  for new in x[1:]:
   self.assertEqual([e.text_content() for e in x[0].xpath('//pre')],[e.text_content() for e in new.xpath('//pre')])
   self.assertIn('PLUGIN_CONFIG',new.get_element_by_id('set-config-multiple-plugin-bundles').text_content())
   self.assertIsNotNone(new.get_element_by_id('plugin_configbundle'))
  for mode in ('original','index','clean'):
   d=html.fromstring((D/f'rfid-xamarin-trigger/{mode}.html').read_bytes())
   self.assertEqual(len(d.xpath('//article//pre')),1)
   self.assertEqual(len(d.xpath('//article//blockquote')),2)
   self.assertFalse(d.xpath('//script|//iframe|//form'))
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':SITE,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for n in ('sc13-multiplugin-clean.html','sc13-multiplugin-evidence.html','sc13-revised.html','rfid-xamarin-trigger/index.html','rfid-xamarin-trigger/original.html','rfid-xamarin-trigger/clean.html','rfid-xamarin-trigger/provenance.html'):
    u=c.get('/document-reader/'+n);self.assertEqual(u.status_code,200);self.assertEqual(u.content,(D/n).read_bytes())
   self.assertEqual(c.get('/document-reader/rfid-xamarin-trigger/unlisted.html').status_code,404)
