from pathlib import Path
from unittest import TestCase
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
import json

R=Path(__file__).resolve().parent.parent/'frontend/document-reader'
S='https://zebra-techdocs-practicum.vercel.app'
N='/document-reader/dw15-switch-profile/'
A='association-vs-temporary-activation'
ID='ZF-87cd0654309e19d4'
class CaseWorkstreamsRelease(TestCase):
 def test_one_row_and_seven_linked_topics(self):
  rows=json.loads((R/'table-data.json').read_bytes())['rows']
  self.assertEqual(len(rows),39)
  r,=[r for r in rows if r[0]==ID]
  self.assertIn('eb56-rhofile/index.html',r[9])
  self.assertTrue(r[10].endswith('#workstreams'))
  p=html.fromstring((R/'eb56-rhofile/provenance.html').read_bytes())
  self.assertEqual(p.xpath('//*[@id="workstreams"]//tbody/tr/@id'),[f'q{i}' for i in range(1,8)])
  self.assertEqual(p.xpath('//*[@id="q7"]//a[1]/@href')[0],N+'index.html#'+A)
 def test_original_and_two_replacements(self):
  root=R/'dw15-switch-profile'
  x,y,z=(html.fromstring((root/i).read_bytes()) for i in ('index.html','clean.html','original.html'))
  self.assertEqual(len(x.xpath('//del')),2)
  self.assertEqual(len(x.xpath('//*[@id="capture-mode-is-not-profile-switch"]/ins')),1)
  for d in (x,y,z):
   self.assertEqual(len(d.xpath('//article//h2|//article//h3|//article//h4')),9)
   self.assertEqual([n.text_content() for n in d.xpath('//pre')],[n.text_content() for n in z.xpath('//pre')])
   self.assertFalse(d.xpath('//script|//iframe|//form'))
  self.assertNotIn('DataWedge enforces a one-to-one relationship',y.text_content())
  self.assertIn('DataWedge enforces a one-to-one relationship',z.text_content())
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':S.split('//')[1],'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for item in ('index.html','clean.html','original.html','review.css'):
    r=c.get(N+item); self.assertEqual(r.status_code,200); self.assertEqual(r.content,(root/item).read_bytes())
   self.assertEqual(c.get(N+'raw.html').status_code,404)
