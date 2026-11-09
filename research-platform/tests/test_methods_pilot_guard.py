"""Offline methods experiment and exact-branch no-I/O safety regression."""
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend import vercel_runtime as runtime
from backend.app import SECURITY_HEADERS
from test_mobile_evidence_view import values, no_database_or_network
ROOT=Path(__file__).resolve().parents[2]
class MethodsPilotTests(unittest.TestCase):
    def test_branch_returns_asset_free_503_before_any_config(self):
        self.assertEqual(runtime.METHODS_REVIEW_BRANCH,'dev/methods-pilot-v2-20261109')
        for environment in ('preview','production','development',None):
            for host in ('zebra-techdocs-practicum.vercel.app','wrong.invalid',None):
                with no_database_or_network(), patch('backend.mobile_evidence.create_mobile_evidence_app',side_effect=AssertionError('asset read')), patch('backend.public_demo.create_public_demo_app',side_effect=AssertionError('asset read')), TestClient(runtime.create_vercel_app(values(branch=runtime.METHODS_REVIEW_BRANCH,environment=environment,host=host))) as client:
                    for path in ('/','/api/health','/api/analyses','/mobile-evidence/','/evaluation/methods-pilot-v2/frozen-v2/runs.json'):
                        response=client.get(path)
                        self.assertEqual(response.status_code,503)
                        self.assertNotIn('question',response.text)
                        for k,v in SECURITY_HEADERS.items():self.assertEqual(response.headers[k],v)
                    self.assertEqual(client.post('/api/analyses',json={}).status_code,503)
    def test_offline_methods_suite(self):
        result=subprocess.run([sys.executable,'-B','-m','unittest','-v'],cwd=ROOT/'evaluation/methods-pilot-v2',capture_output=True,text=True,timeout=30)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)
        self.assertIn('Ran 13 tests',result.stderr)
if __name__=='__main__':unittest.main()
