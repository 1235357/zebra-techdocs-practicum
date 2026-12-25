import unittest,json
from pathlib import Path
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
DOC=Path(__file__).resolve().parents[1]/'frontend/document-reader'
ROOT=DOC/'dw62-intent-receiver'
ROUTE='/document-reader/'+ROOT.name
CASE='ZF-2d4d077ffd880919'
KEY='receiving-app-intent-filter'
class IntentReceiver62(unittest.TestCase):
 def test_fidelity_and_precise_edit_anchors(self):
  o,m,c=[html.fromstring((ROOT/f).read_bytes()) for f in ('original.html','index.html','clean.html')]
  old=o.xpath('//main/article')[0]
  self.assertEqual(len(old),24)
  self.assertEqual([x.text_content() for x in m.xpath('//article//del')],[old[i].text_content() for i in (2,4)])
  self.assertFalse(c.xpath('//article//del|//article//aside'))
  for r in (m,c):
   note,=r.xpath('//*[@id="verify-scan-delivery"]')
   self.assertIn('Intent.FLAG_RECEIVER_FOREGROUND',note.getprevious().text_content())
   self.assertIn('does not verify scan delivery',note.text_content())
   self.assertIn('receiving',r.xpath('//*[@id=$k]',k=KEY)[0].text_content())
   self.assertEqual(r.xpath('//article//img/@src'),['assets/intent-output.png'])
   self.assertEqual([x.text_content() for x in r.xpath('//article//pre|//article//ul')],[x.text_content() for x in o.xpath('//article//pre|//article//ul')])
   self.assertFalse(r.xpath('//script|//iframe|//form'))
 def test_named_production_routes_and_current_table(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as cl:
   for p in ROOT.rglob('*'):
    if p.is_file():
     r=cl.get(ROUTE+'/'+p.relative_to(ROOT).as_posix())
     self.assertEqual((r.status_code,r.content),(200,p.read_bytes()))
   self.assertEqual(cl.get(ROUTE+'/assets/unknown.png').status_code,404)
   self.assertIn(ROUTE+'/index.html#'+KEY,cl.get('/document-reader/corpus-v2.json').text)
   self.assertIn('version-filter-route-replay',cl.get('/document-reader/methods.html').text)
  row=next(r for r in json.loads((DOC/'table-data.json').read_text())['rows'] if r[0]==CASE)
  self.assertIn('6.2.23',row[12])
  self.assertTrue(row[9].endswith(ROUTE+'/index.html#'+KEY))
