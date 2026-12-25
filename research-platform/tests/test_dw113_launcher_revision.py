from pathlib import Path
import json
import unittest
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

DOC=Path(__file__).resolve().parents[1]/'frontend/document-reader'
SLUG='dw113-launcher'
TARGET='/document-reader/'+SLUG
KEY='launcher-active-profile'
CASE='ZF-d9208525fc3832b8'

class LauncherProfileTests(unittest.TestCase):
    def test_addition_and_original_structure(self):
        o,m,c=[html.fromstring((DOC/SLUG/f).read_text()).xpath('.//article')[0] for f in ('original.html','index.html','clean.html')]
        for r in (m,c):
            nodes=r.xpath('.//*[@id="'+KEY+'"]')
            self.assertEqual(len(nodes),1)
            node=nodes[0]
            parent=node.getparent()
            self.assertEqual(parent.tag,'li')
            self.assertIn('Launcher', parent.find('strong').text_content())
            self.assertEqual(len(parent.getparent().findall('li')),4)
            self.assertIn('In either case',node.text_content())
            self.assertIn('11-3/guide/api/getactiveprofile/',html.tostring(node,encoding='unicode'))
            node.getparent().remove(node)
            self.assertEqual(html.tostring(r),html.tostring(o))
        self.assertTrue(all(len(r.xpath('.//img'))==1 and not r.xpath('.//script|.//iframe|.//video|.//form') for r in (o,m,c)))

    def test_exact_production_routes(self):
        with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as client:
            for f in (DOC/SLUG).rglob('*'):
                if f.is_file():
                    result=client.get(TARGET+'/'+f.relative_to(DOC/SLUG).as_posix())
                    self.assertEqual((result.status_code,result.content),(200,f.read_bytes()))
            self.assertEqual(client.get(TARGET+'/assets/unknown.png').status_code,404)
            self.assertEqual(client.get('/document-reader/stagenow58-dsd/assets/csp-library-review.png').status_code,200)
            self.assertIn('version-filter-route-replay',client.get('/document-reader/methods.html').text)
            self.assertIn(TARGET+'/index.html#'+KEY,client.get('/document-reader/corpus-v2.json').text)
        row=next(r for r in json.loads((DOC/'table-data.json').read_text())['rows'] if r[0]==CASE)
        self.assertEqual(row[0],CASE)
        self.assertIn(TARGET+'/index.html#'+KEY,row[9])
