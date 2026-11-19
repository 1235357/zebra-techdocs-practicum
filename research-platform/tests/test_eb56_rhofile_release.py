from pathlib import Path
from unittest import TestCase
import json
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app

P=Path(__file__).resolve().parent.parent/'frontend/document-reader'
OFF='/document-reader/eb56-rhofile/'
D=P/'eb56-rhofile'
CASE='ZF-87cd0654309e19d4'
A='android-scoped-storage-paths'
SITE='zebra-techdocs-practicum.vercel.app'

def docs():
 return [html.fromstring((D/x).read_bytes()) for x in ('index.html','clean.html','original.html')]

class RhoFileReleaseTest(TestCase):
 def test_exact_views_and_complete_code(self):
  marked,clean,original=docs()
  for view in marked,clean,original:
   self.assertEqual(len(view.xpath('//article//h2|//article//h3|//article//h4')),161)
   self.assertEqual([x.text_content() for x in view.xpath('//pre')],[x.text_content() for x in original.xpath('//pre')])
   self.assertFalse(view.xpath('//script|//form|//iframe|//embed|//object'))
  self.assertEqual(len(marked.xpath('//article//del')),4)
  self.assertTrue(marked.xpath(f'//*[@id="{A}"]'))
  self.assertTrue(clean.xpath(f'//*[@id="{A}"]'))
  self.assertFalse(original.xpath(f'//*[@id="{A}"]'))
  self.assertNotIn('SD Card access is disabled',clean.text_content())
  self.assertIn('Do not use the legacy shared',clean.text_content())
 def test_one_row_and_paths(self):
  data=json.loads((P/'table-data.json').read_bytes())
  a=[r for r in data['rows'] if r[0]==CASE]
  self.assertEqual(len(a),1)
  self.assertIn('workstream 4 of seven only',a[0][14])
  self.assertEqual(a[0][9],f'https://{SITE}{OFF}index.html#{A}')
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':SITE,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ('index.html','clean.html','original.html','provenance.html','review.css'):
    r=c.get(OFF+name)
    self.assertEqual(r.status_code,200)
    self.assertEqual(r.content,(D/name).read_bytes())
   self.assertEqual(c.get(OFF+'content.php').status_code,404)
