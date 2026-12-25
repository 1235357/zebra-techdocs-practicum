from pathlib import Path
import json
import unittest
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

DOC=Path(__file__).resolve().parents[1]/'frontend/document-reader'
SLUG='eb56-api-runtime'
TARGET='/document-reader/'+SLUG
KEY='eb-runtime-boundary'
CASE='ZF-154b70722e6a1fe4'

class EB56RuntimeTests(unittest.TestCase):
    def test_original_paragraph_and_context_are_preserved(self):
        o,m,c=[html.fromstring((DOC/SLUG/f).read_text()).xpath('.//article')[0] for f in ('original.html','index.html','clean.html')]
        for r in (m,c):
            n,=r.xpath('.//*[@id=$key]',key=KEY)
            self.assertIn('web server',n.getprevious().text_content())
            self.assertIn('ebapi-modules.js',n.getprevious().text_content())
            self.assertIn('not the Enterprise Browser runtime',n.text_content())
            self.assertIn('separate input path',n.text_content())
            self.assertIn('https://techdocs.zebra.com/enterprise-browser/5-6/guide/compatibility/',n.xpath('.//a/@href'))
            self.assertNotIn('typeof',n.text_content())
            n.getparent().remove(n)
            self.assertEqual(html.tostring(r),html.tostring(o))
        self.assertGreater(len(o.xpath('.//pre|.//code')),0)
        for f in (DOC/SLUG).glob('*.html'):
            t=html.fromstring(f.read_text())
            self.assertFalse(t.xpath('.//script|.//form|.//iframe|.//embed|.//object|.//video'))
            self.assertFalse(any(k.lower().startswith('on') for e in t.iter() for k in e.attrib))

    def test_exact_production_routes(self):
        with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as client:
            for f in (DOC/SLUG).rglob('*'):
                if f.is_file():
                    result=client.get(TARGET+'/'+f.relative_to(DOC/SLUG).as_posix())
                    self.assertEqual((result.status_code,result.content),(200,f.read_bytes()))
            self.assertEqual(client.get(TARGET+'/assets/unknown.png').status_code,404)
            self.assertEqual(client.get('/document-reader/mx154-filemgr/index.html').status_code,200)
            self.assertIn('version-filter-route-replay',client.get('/document-reader/methods.html').text)
            self.assertIn(TARGET+'/index.html#'+KEY,client.get('/document-reader/corpus-v2.json').text)
        row=next(r for r in json.loads((DOC/'table-data.json').read_text())['rows'] if r[0]==CASE)
        self.assertIn('5.6 is the reviewed document edition',row[12])
        self.assertIn(TARGET+'/index.html#'+KEY,row[9])
