"""Independent v2 public boundary checks; not browser/device acceptance."""
import json
from pathlib import Path
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app

ROOT = Path(__file__).resolve().parents[1]
ASSETS = {'/concept-demo.js': 'application/javascript', '/concept-demo.css': 'text/css',
          '/review-workspace.js': 'application/javascript', '/review-workspace.css': 'text/css'}

class InteractiveDemoTests(unittest.TestCase):
    def client(self):
        return TestClient(create_vercel_app({'VERCEL_ENV': 'preview', 'VERCEL_GIT_COMMIT_REF': 'dev/client-meeting-demo-20261023'}))

    def test_fixed_module_assets_without_database_or_external_connection(self):
        with patch('backend.store.Store.__init__', side_effect=AssertionError('SQLite forbidden')), patch('backend.postgres_store.PostgresStore.__init__', side_effect=AssertionError('Postgres forbidden')), patch('socket.socket.connect', side_effect=AssertionError('External connection forbidden')), self.client() as client:
            html = client.get('/').text
            for route, content_type in ASSETS.items():
                with self.subTest(route=route):
                    response = client.get(route)
                    self.assertEqual(response.status_code, 200)
                    self.assertTrue(response.headers['content-type'].startswith(content_type))
                    self.assertEqual(response.content, (ROOT / 'frontend' / route[1:]).read_bytes())
                    self.assertIn(route, html)
                    self.assertIn("form-action 'none'", response.headers['content-security-policy'])
            self.assertLess(html.index('/concept-demo.js'), html.index('/app.js'))
            self.assertLess(html.index('/review-workspace.js'), html.index('/app.js'))
            for route in ['/frontend/review-workspace.js', '/interactive-integration.test.js', '/V2_ACCEPTANCE.md', '/INTERACTIVE_DEMO_V2.md', '/api/reviews', '/review-workspace.js.map']:
                self.assertEqual(client.get(route).status_code, 404, route)

    def test_new_ui_keeps_public_seed_exact_and_write_routes_denied(self):
        seed_path = ROOT / 'data/seed.json'
        before = seed_path.read_bytes()
        seed = json.loads(before)
        with self.client() as client:
            self.assertEqual(client.get('/api/cases').json()['mode'], 'PUBLIC_READ_ONLY')
            self.assertFalse(client.get('/api/health').json()['persistentStorage'])
            for case in seed['cases']:
                self.assertEqual(client.get('/api/cases/' + case['id']).json()['case'], case)
                response = client.post('/api/analyses', json={'caseId': case['id'], 'idempotencyKey': 'v2-public-boundary'})
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json()['error']['code'], 'PUBLIC_READ_ONLY')
            self.assertEqual(client.get('/api/analyses/private-sentinel').status_code, 403)
        self.assertEqual(seed_path.read_bytes(), before)
