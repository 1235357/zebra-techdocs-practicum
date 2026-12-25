from pathlib import Path
import json
import unittest
from lxml import html
from PIL import Image
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST
DOC=Path(__file__).resolve().parents[1]/'frontend/document-reader'
SLUG='ehs40-settings-access'
TARGET='/document-reader/'+SLUG
KEY='settings-control-scope'
CASE='ZF-482d8537ce2474d1'

class EHS40SettingsAccessTests(unittest.TestCase):
    def test_adjacent_addition_original_structure_and_distinct_links(self):
        o,m,c=[html.fromstring((DOC/SLUG/f).read_text()).xpath('.//article')[0] for f in ('original.html','index.html','clean.html')]
        for r in (m,c):
            n,=r.xpath('.//*[@id=$key]',key=KEY)
            self.assertEqual(n.getparent().index(n),2)
            self.assertIn('EHS provides extensive control',n.getprevious().text_content())
            self.assertIn('does not by itself disable the Settings app',n.text_content())
            self.assertIn('managed separately',n.text_content())
            self.assertEqual([a.get('href') for a in n.xpath('./p//a')],[
                'https://techdocs.zebra.com/ehs/4-0/guide/settings/#systemsettingsrestricted',
                'https://techdocs.zebra.com/ehs/4-0/guide/settings/#enabledisableapps',
                'https://techdocs.zebra.com/ehs/4-0/guide/setup/#manualuninstallation',
            ])
            n.getparent().remove(n)
            self.assertEqual(html.tostring(r),html.tostring(o))
        self.assertEqual(len(o),13)
        self.assertEqual(len(o.xpath('.//li')),6)
        self.assertTrue('14.' in o.text_content() and '15.' in o.text_content())
        self.assertEqual(len(o.xpath('.//img')),4)
        for image in o.xpath('.//img'):
            self.assertTrue(image.get('alt'))
            with Image.open(DOC/SLUG/image.get('src')) as im:
                self.assertEqual(im.size,(480,800))
                self.assertEqual(im.info,{})

    def test_case_row_stable_id_and_exact_readonly_routes(self):
        with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as client:
            for f in (DOC/SLUG).rglob('*'):
                if not f.is_file():continue
                result=client.get(TARGET+'/'+f.relative_to(DOC/SLUG).as_posix())
                self.assertEqual((result.status_code,result.content),(200,f.read_bytes()))
                if f.suffix=='.html':
                    t=html.fromstring(f.read_text())
                    self.assertFalse(t.xpath('.//script|.//form|.//iframe|.//embed|.//object|.//video'))
                    self.assertFalse(any(k.lower().startswith('on') for e in t.iter() for k in e.attrib))
            self.assertEqual(client.get(TARGET+'/assets/unknown.png').status_code,404)
            self.assertEqual(client.get('/document-reader/dw62-intent-receiver/index.html').status_code,200)
            self.assertIn('version-filter-route-replay',client.get('/document-reader/methods.html').text)
            self.assertIn(TARGET+'/index.html#'+KEY,client.get('/document-reader/corpus-v2.json').text)
        row=next(r for r in json.loads((DOC/'table-data.json').read_text())['rows'] if r[0]==CASE)
        self.assertIn('4.0 is the review edition',row[12])
        self.assertIn(TARGET+'/index.html#'+KEY,row[9])
