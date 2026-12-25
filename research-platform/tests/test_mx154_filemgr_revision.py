from pathlib import Path
import json,re
import unittest
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

DOC=Path(__file__).resolve().parents[1]/'frontend/document-reader'
SLUG='mx154-filemgr'
TARGET='/document-reader/'+SLUG
KEY='sftp-workflow-edition'
CASE='ZF-658907fdc73f4d4b'

class FileMgrSFTPTests(unittest.TestCase):
    def test_addition_source_privacy_and_structure(self):
        o,m,c=[html.fromstring((DOC/SLUG/f).read_text()).xpath('.//article')[0] for f in ('original.html','index.html','clean.html')]
        for r in (m,c):
            added=r.xpath('.//*[@id="'+KEY+'"]')
            self.assertEqual(len(added),1)
            n=added[0]
            self.assertRegex(n.getprevious().text_content(),r'(?is)SFTP.{0,100}not.{0,20}supported')
            self.assertEqual(n.xpath('.//a[starts-with(@href,"#")]/@href'),['#source-uri','#new-source-uri'])
            self.assertIn('Do not use that version note to infer',n.text_content())
            n.getparent().remove(n)
            self.assertEqual(html.tostring(r),html.tostring(o))
        for name in ('file-action','source-uri','new-source-uri'):
            self.assertEqual(len(o.xpath('.//*[@id="'+name+'"]')),1)
        self.assertGreater(len(o.xpath('.//table')),0)
        for f in (DOC/SLUG).glob('*.html'):
            text=f.read_text()
            self.assertNotRegex(text,r'(?i)(?:s?ftp|ftps|https?)://[^/\s<>"\']*:[^/\s<>"\']*@')
            self.assertFalse(html.fromstring(text).xpath('.//script|.//form|.//iframe|.//embed|.//object|.//video'))

    def test_exact_production_routes(self):
        with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as client:
            for f in (DOC/SLUG).rglob('*'):
                if f.is_file():
                    result=client.get(TARGET+'/'+f.relative_to(DOC/SLUG).as_posix())
                    self.assertEqual((result.status_code,result.content),(200,f.read_bytes()))
            self.assertEqual(client.get(TARGET+'/assets/unknown.png').status_code,404)
            self.assertEqual(client.get('/document-reader/dw113-launcher/assets/dw-profile-diagram.png').status_code,200)
            self.assertIn('version-filter-route-replay',client.get('/document-reader/methods.html').text)
            self.assertIn(TARGET+'/index.html#'+KEY,client.get('/document-reader/corpus-v2.json').text)
        row=next(r for r in json.loads((DOC/'table-data.json').read_text())['rows'] if r[0]==CASE)
        self.assertEqual(row[0],CASE)
        self.assertIn(TARGET+'/index.html#'+KEY,row[9])
