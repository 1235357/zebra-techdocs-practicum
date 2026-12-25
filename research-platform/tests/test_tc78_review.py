import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from lxml import html
from PIL import Image
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

WORK=Path(__file__).resolve().parents[1]
DIR=WORK/'frontend/document-reader/stagenow-wifi511'
PFX='/document-reader/stagenow-wifi511/'
EDIT='proxy-scope-verification'
MAIN={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}

class Tc78ReviewTests(unittest.TestCase):
 def test_captured_article_structure_and_scope(self):
  marked,clean,original=[html.fromstring((DIR/f).read_bytes()).xpath('//article')[0] for f in ('index.html','clean.html','original.html')]
  def signature(doc):
   return ([(n.get('id'),n.text_content().strip()) for n in doc.xpath('.//h2|.//h3|.//h4')],
       [len(t.xpath('./tr|./tbody/tr|./thead/tr')) for t in doc.xpath('.//table')],
       [x.text_content() for x in doc.xpath('.//pre')],
       doc.xpath('.//img/@src'))
  self.assertEqual(signature(marked),signature(original))
  self.assertEqual(signature(clean),signature(original))
  self.assertEqual(tuple(map(len,signature(original))), (171,86,22,0))
  required=['use-proxy','network-action','global-proxy-onoff','proxy-pac-file-url']
  for x in required:
   self.assertEqual(len(original.xpath('.//*[@id=$id]',id=x)),1)
  m,c=[p.xpath('.//*[@id=$id]',id=EDIT)[0] for p in (marked,clean)]
  mnorm=' '.join(m.text_content().split())
  cnorm=' '.join(c.text_content().split())
  self.assertTrue(mnorm.endswith(cnorm))
  self.assertIn('verify the resulting state',cnorm.lower())
  self.assertIn('android 11',cnorm.lower())
  self.assertFalse(original.xpath('.//*[@id=$id]',id=EDIT))
  first=c.getprevious()
  self.assertEqual(first.tag,'div')
  self.assertEqual(len(first.xpath('./table')),1)
  self.assertEqual([r.xpath('./td[1]/text()')[0].strip() for r in first.xpath('./table//tr[td]')],['0','1','3'])
  self.assertEqual(c.getparent().getnext().xpath('./h2/@id'),['proxy-host-name'])
  self.assertTrue(all('javascript:' not in a.lower() for a in marked.xpath('.//a/@href')))

 def test_reader_all_exact_get_routes_without_public_write(self):
  types={'JPEG':'image/jpeg','PNG':'image/png','GIF':'image/gif','WEBP':'image/webp'}
  files=sorted(x for x in DIR.rglob('*') if x.is_file())
  self.assertGreaterEqual(len(files),5)
  with TestClient(create_vercel_app(MAIN)) as c:
   home=c.get('/')
   self.assertEqual(home.status_code,200)
   corpus=c.get('/document-reader/corpus-v2.json')
   self.assertEqual(corpus.status_code,200)
   matches=[x for x in corpus.json()['cases'] if x['id']=='ZF-f88b249a64e3860e']
   self.assertEqual(len(matches),1)
   self.assertEqual(matches[0]['revisionUrl'],PFX+'index.html#'+EDIT)
   for f in files:
    route=PFX+f.relative_to(DIR).as_posix()
    res=c.get(route)
    self.assertEqual(res.status_code,200,route)
    self.assertEqual(res.content,f.read_bytes())
    self.assertIn("connect-src 'none'",res.headers['content-security-policy'])
    if f.parent.name=='assets':
     with Image.open(f) as im:
      self.assertEqual(res.headers['content-type'],types[im.format])
      im.verify()
   for route in (PFX,PFX+'missing.html',PFX+'index.html/'):
    self.assertEqual(c.get(route).status_code,404,route)
   self.assertEqual(c.post(PFX+'index.html').status_code,404)
  with TestClient(create_vercel_app({})) as c:
   self.assertEqual(c.get(PFX+'index.html').status_code,404)
