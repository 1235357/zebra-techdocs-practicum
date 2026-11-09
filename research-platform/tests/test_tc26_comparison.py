"""TC26 evidence-to-editorial-proposal route boundaries."""
import json
import unittest
from fastapi.testclient import TestClient
from test_mobile_evidence_view import ROOT, values, no_database_or_network
from test_datawedge_comparison import Parser
from backend import vercel_runtime as runtime
from backend.app import SECURITY_HEADERS
PATH='/mobile-evidence/tc26-comparison/'
class TC26ComparisonTests(unittest.TestCase):
    def test_main_navigation_and_bounded_assets(self):
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as c:
            res=c.get(PATH);self.assertEqual(res.status_code,200);p=Parser();p.feed(res.text)
            self.assertFalse(p.forbidden);self.assertEqual(p.assets,['/mobile-evidence/tc26-comparison.css'])
            self.assertEqual(c.get(p.assets[0]).status_code,200)
            for k,v in SECURITY_HEADERS.items():self.assertEqual(res.headers[k],v)
            self.assertEqual(set(p.links),{'#main','/mobile-evidence/','/mobile-evidence/datawedge-comparison/','https://developer.zebra.com/content/zebra-tc26-scanner-does-not-scan-when-config-changed-code-xamarin','https://techdocs.zebra.com/emdk-for-xamarin/7-0/tutorial/barcodeapitutorial/'})
            self.assertEqual(c.get('/mobile-evidence/').text.count('href="'+PATH+'"'),1)
    def test_sources_limits_and_accessibility_structure(self):
        html=(ROOT/'frontend/mobile-evidence/tc26-comparison.html').read_text()
        d=json.loads((ROOT.parent/'research/mobile-software-evidence-20261106/dataset.json').read_text())
        for e in d['cases'][0]['evidence']:self.assertIn(e['quote'],html)
        for token in ('7.0 identifies the linked documentation','not a mirror','NOT VENDOR-APPROVED','Idle, enabled and no read is pending','Model run: NOT_RUN','Device run: NOT_RUN','Reader evaluation: NOT_RUN','Grammarly: NOT_RUN','Main deployment: NOT_RUN','<caption>','scope="col"','Skip to comparison'):
            self.assertIn(token,html)
        self.assertNotIn('lines 304',html)
    def test_protected_branch_serves_neither_asset(self):
        for env in ('production','preview'):
            with no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch=runtime.MAIN_ROUTING_REVIEW_BRANCH,environment=env))) as c:
                for path in (PATH,'/mobile-evidence/tc26-comparison.css'):self.assertEqual(c.get(path).status_code,503)
    def test_inputs_unchanged_and_provenance_not_public_route(self):
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as c:
            self.assertEqual(c.get('/mobile-evidence/question-only.json').content,(ROOT.parent/'research/mobile-software-evidence-20261106/question-only.json').read_bytes())
            for path in (PATH+'provenance.json','/mobile-evidence/tc26-comparison.html'):self.assertEqual(c.get(path).status_code,404)
if __name__=='__main__':unittest.main()
