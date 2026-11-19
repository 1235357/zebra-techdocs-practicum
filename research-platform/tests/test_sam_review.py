import unittest
from pathlib import Path
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app
D=Path(__file__).resolve().parents[1]/'frontend/document-reader/emdk-xamarin-sam7'
HOST='zebra-techdocs-practicum.vercel.app'
class SamReview(unittest.TestCase):
 def test_three_modes_are_in_place_and_reversible(self):
  docs=[html.parse(str(D/f)).getroot() for f in ('index.html','clean.html','original.html')]
  m,c,o=docs
  p=m.get_element_by_id('sam-version-note')
  self.assertEqual(p.getprevious().get('id'),'sample-source')
  self.assertEqual(c.get_element_by_id('sam-version-note').getprevious().get('id'),'sample-source')
  self.assertEqual(p.xpath('./ins')[0].text_content(),c.get_element_by_id('sam-version-note').text_content())
  self.assertFalse(m.xpath('//del'))
  for doc in docs:
   self.assertEqual(len(doc.xpath('//img')),3)
   self.assertEqual(len(doc.xpath('//h1|//h2|//h4')),8)
   self.assertFalse(doc.xpath('//script|//iframe|//form|//*[@srcset or @onclick]'))
   for i in doc.xpath('//img/@src'):self.assertTrue((D/i).is_file())
   tree=doc.get_element_by_id('source-content')
   for el in tree.xpath('.//*[@id="sam-version-note" or @id="sam-evidence"]'):el.getparent().remove(el)
  self.assertEqual(len(set(html.tostring(i.get_element_by_id('source-content')) for i in docs)),1)
 def test_seven_assets_and_pages_served_as_expected(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   paths=sorted(f for f in D.rglob('*') if f.is_file())
   self.assertEqual(len(paths),7)
   for f in paths:
    result=c.get('/document-reader/emdk-xamarin-sam7/'+f.relative_to(D).as_posix())
    self.assertEqual(result.status_code,200)
    self.assertEqual(result.content,f.read_bytes())
    if f.suffix=='.png':self.assertEqual(result.headers['content-type'],'image/png')
