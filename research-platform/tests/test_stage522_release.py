from pathlib import Path
from unittest import TestCase
from lxml import html,etree
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
import json

D=Path(__file__).resolve().parent.parent/'frontend/document-reader'
P=D/'stagenow522-nav'; SITE='zebra-techdocs-practicum.vercel.app'
class StageNow522Release(TestCase):
 def test_static_source_and_one_token(self):
  orig,mark,clean=[html.fromstring((P/f'{s}.html').read_bytes()) for s in ('original','index','clean')]
  def pres(x):return x.xpath('//article//pre')
  for x in (orig,mark,clean):
   self.assertEqual(len(x.xpath('//article//h2|//article//h3|//article//h4|//article//h5')),128)
   self.assertEqual(len(x.xpath('//article//table')),60)
   self.assertEqual(len(pres(x)),28)
   self.assertFalse(x.xpath('//script|//iframe|//form'))
   self.assertEqual(len(x.xpath('//img[@src="assets/mx131_activity.png"]')),1)
  differences=[(a.text_content(),b.text_content()) for a,b in zip(pres(orig),pres(clean)) if a.text_content()!=b.text_content()]
  self.assertEqual(len(differences),1)
  a,b=differences[0]
  self.assertEqual(a.replace('RecentAppButtonUsage','NavigationBarUsage'),b)
  self.assertEqual(mark.xpath('//del/text()'),['RecentAppButtonUsage'])
  self.assertEqual(mark.xpath('//ins/text()'),['NavigationBarUsage'])
  self.assertIn('restart',clean.get_element_by_id('navigation-bar-enabledisable').getparent().text_content())
  self.assertIn('Queries are not supported',clean.get_element_by_id('getnavigationbarstatus').getnext().text_content())
 def test_same_case_and_bounded_routes(self):
  data=json.loads((D/'table-data.json').read_bytes())
  self.assertEqual(len(data['rows']),49)
  r,=[r for r in data['rows'] if r[0]=='ZF-87cd0654309e19d4']
  self.assertIn('workstream 5',r[14])
  c='https://'+SITE
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':SITE,'VERCEL_GIT_COMMIT_REF':'main'})) as cl:
   for n in ('index.html','clean.html','original.html','review.css','assets/mx131_activity.png'):
    x=cl.get('/document-reader/stagenow522-nav/'+n)
    self.assertEqual(x.status_code,200);self.assertEqual(x.content,(P/n).read_bytes())
   self.assertEqual(cl.get('/document-reader/stagenow522-nav/assets/unlisted.png').status_code,404)
