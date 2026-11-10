"""Bounded source-to-proposal exhibit, not a mirrored page or verified repair."""
from html.parser import HTMLParser
import json
import unittest
from fastapi.testclient import TestClient
from test_mobile_evidence_view import ROOT, HOST, values, no_database_or_network
from backend import vercel_runtime as runtime
from backend.app import SECURITY_HEADERS

PATH='/mobile-evidence/datawedge-comparison/'
class Parser(HTMLParser):
    def __init__(self):super().__init__();self.links=[];self.assets=[];self.forbidden=[]
    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        if tag in ('script','iframe','form','input','img','style') or any(k.startswith('on') for k in attrs):self.forbidden.append(tag)
        if tag=='a':self.links.append(attrs.get('href'))
        if tag=='link':self.assets.append(attrs.get('href'))
class ComparisonTests(unittest.TestCase):
    def test_main_route_content_headers_and_navigation(self):
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as c:
            res=c.get(PATH);self.assertEqual(res.status_code,200)
            for k,v in SECURITY_HEADERS.items():self.assertEqual(res.headers[k],v)
            html=res.text;p=Parser();p.feed(html)
            self.assertFalse(p.forbidden)
            self.assertEqual(p.assets,['/mobile-evidence/datawedge-comparison.css'])
            self.assertEqual(c.get(p.assets[0]).status_code,200)
            self.assertEqual(set(p.links),{'/mobile-evidence/#ZF-1b034c8f202807a0','/mobile-evidence/#case-index','https://techdocs.zebra.com/datawedge/8-1/guide/about/','https://developer.zebra.com/forum/25681', '#main', '#annotation-a', '#annotation-b', '#annotation-c', '#edit-a', '#edit-b', '#edit-c', 'https://techdocs.zebra.com/datawedge/8-1/guide/about/#overview', 'https://techdocs.zebra.com/datawedge/8-1/guide/about/#newindatawedge81', 'https://techdocs.zebra.com/datawedge/8-1/guide/about/#whichversionisinstalled'})
            self.assertEqual(c.get('/mobile-evidence/').text.count('href="'+PATH+'"'),1)
    def test_exact_existing_quote_and_limits(self):
        html=(ROOT/'frontend/mobile-evidence/datawedge-comparison.html').read_text()
        d=json.loads((ROOT.parent/'research/mobile-software-evidence-20261106/dataset.json').read_text())
        quote=d['cases'][1]['evidence'][0]['quote'];self.assertIn(quote,html)
        for token in ('8.1.39','8.1.45','Professional-series','not a mirror','NOT VENDOR-APPROVED','Model run: NOT_RUN','Device run: NOT_RUN','Reader evaluation: NOT_RUN','Grammarly: REVIEWED','Main website: Published 10 November 2026','Zebra approval: NONE','No new source fetch'):
            self.assertIn(token,html)
    def test_review_branch_never_serves_exhibit(self):
        for env in ('production','preview'):
            with no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch=runtime.MAIN_ROUTING_REVIEW_BRANCH,environment=env))) as c:
                for path in (PATH,'/mobile-evidence/datawedge-comparison.css'):
                    self.assertEqual(c.get(path).status_code,503)
    def test_no_new_input_or_raw_source_routes(self):
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as c:
            original=(ROOT.parent/'research/mobile-software-evidence-20261106/question-only.json').read_bytes()
            self.assertEqual(c.get('/mobile-evidence/question-only.json').content,original)
            for path in (PATH+'../dataset.json','/mobile-evidence/provenance.json','/mobile-evidence/comparison.html'):
                self.assertEqual(c.get(path).status_code,404)
if __name__=='__main__':unittest.main()
