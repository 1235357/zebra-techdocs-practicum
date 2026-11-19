from pathlib import Path
import unittest
from lxml import html, etree
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

D=Path(__file__).resolve().parents[1]/'frontend/document-reader/dw81-licensing'
A='license-and-build-specific-menu'
L='https://techdocs.zebra.com/datawedge/8-1/guide/input/barcode/#nextgensimulscanconfiguration'
class Licensing81(unittest.TestCase):
 def test_original_structure_and_edit(self):
  copies=[]
  for i,name in enumerate(('index.html','clean.html','original.html')):
   t=html.parse(str(D/name));p=t.xpath('//article')[0];copies.append(p)
   self.assertEqual(len(p.xpath('.//h2|.//h3')),7)
   self.assertEqual(p.xpath('.//img/@src'),['assets/license_required.png'])
   self.assertEqual(set(t.xpath('//nav[@class="license-toc"]//a/@href')),{('#'+s) for s in p.xpath('.//*[@id]/@id') if s not in {A,'license-evidence'}})
   self.assertFalse(t.xpath('//script|//iframe|//object|//form'))
   n=p.xpath('.//*[@id=$a]',a=A)
   self.assertEqual(len(n),int(i!=2))
   self.assertEqual(len(p.xpath('.//ins')),int(i==0))
   if n:
    self.assertEqual(n[0].getprevious().getprevious().get('id'),'overview')
    self.assertEqual(n[0].xpath('.//a/@href'),[L])
    self.assertIn('Starting with 8.1.45',n[0].text_content())
   for node in p.xpath('.//*[@id=$a or @id="license-evidence"]',a=A):node.getparent().remove(node)
  self.assertEqual(len(set(map(etree.tostring,copies))),1)
 def test_production_serves_exact_routes(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   fs=[f for f in D.rglob('*') if f.is_file()]
   self.assertEqual(len(fs),6)
   for f in fs:
    r=c.get('/document-reader/dw81-licensing/'+f.relative_to(D).as_posix())
    self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   self.assertEqual(c.post('/document-reader/dw81-licensing/index.html').status_code,404)
