import unittest
from pathlib import Path
from lxml import html,etree
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader/eb-intent30'
class EBListenerReview(unittest.TestCase):
 def test_unchanged_article_and_inserted_callback_note(self):
  docs=[html.parse(str(D/f)).getroot() for f in ('index.html','clean.html','original.html')]
  for i,d in enumerate(docs):
   a=d.xpath('//article')[0]
   self.assertEqual(len(a.xpath('.//h2|.//h3|.//h4')),42)
   self.assertEqual(len(a.xpath('.//h5')),8)
   self.assertEqual(len(a.xpath('.//pre')),11)
   self.assertFalse(d.xpath('//script|//iframe|//form'))
   n=d.xpath('//*[@id="datawedge-callback-example"]')
   self.assertEqual(len(n),int(i!=2))
   if n:
    self.assertEqual(n[0].getprevious().getprevious().get('id'),'callback-1')
    self.assertEqual(n[0].xpath('.//a/@href'),['https://techdocs.zebra.com/enterprise-browser/3-0/guide/dwintents/'])
   for g in a.xpath('.//*[@id="callback-evidence" or @id="datawedge-callback-example"]'):g.getparent().remove(g)
  self.assertEqual(len(set(etree.tostring(d.xpath('//article')[0]) for d in docs)),1)
 def test_exact_routes(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   files=sorted(D.glob('*'))
   self.assertEqual(len(files),5)
   for f in files:
    r=c.get('/document-reader/eb-intent30/'+f.name)
    self.assertEqual((r.status_code,r.content),(200,f.read_bytes()))
   self.assertEqual(c.post('/document-reader/eb-intent30/index.html').status_code,404)
