"""Fixed editorial research stays separate from frozen experimental inputs."""
from html.parser import HTMLParser
from urllib.parse import urlsplit
import unittest
from fastapi.testclient import TestClient
from backend.public_demo import create_public_demo_app
from backend.app import SECURITY_HEADERS

class Tags(HTMLParser):
    def __init__(self): super().__init__(); self.tags=[]
    def handle_starttag(self,tag,attrs): self.tags.append((tag,dict(attrs)))

class SourceResearchPageTests(unittest.TestCase):
    def test_fixed_page_safe_links_and_evidence_boundaries(self):
        with TestClient(create_public_demo_app()) as client:
            before=client.get('/api/research/cases/WEB-DOCS-PILOT-01').content
            r=client.get('/source-research.html');self.assertEqual(r.status_code,200)
            for key,value in SECURITY_HEADERS.items():self.assertEqual(r.headers[key],value)
            parser=Tags();parser.feed(r.text)
            self.assertFalse(any(t in {'script','iframe','form','img'} for t,a in parser.tags))
            ids={a.get('id') for t,a in parser.tags}
            self.assertTrue({f'S{i}' for i in range(1,8)}<=ids)
            for t,a in parser.tags:
                self.assertFalse(any(k.startswith('on') for k in a))
                if t=='a' and a['href']!='/':
                    u=urlsplit(a['href']);self.assertEqual((u.scheme,u.netloc),('https','techdocs.zebra.com'))
                    self.assertEqual(a['rel'],'noopener noreferrer')
            for phrase in ['researcher-authored','not raw official text','frozen D2 input packet','NOT_RUN','Missing evidence does not mean unsupported','discontinued on Android 11+','Barcode versus SimulScan']:
                self.assertIn(phrase,r.text)
            self.assertEqual(before,client.get('/api/research/cases/WEB-DOCS-PILOT-01').content)
            self.assertIn('/source-research.html',client.get('/').text)
    def test_no_wildcard_or_write_route(self):
        with TestClient(create_public_demo_app()) as client:
            for p in ['/source-research.json','/source-research.html/extra','/frontend/source-research.html']:
                self.assertEqual(client.get(p).status_code,404)
            self.assertNotEqual(client.post('/source-research.html',json={'fixture':True}).status_code,200)
