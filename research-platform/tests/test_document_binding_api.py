"""Local ASGI acceptance of a selected offline candidate; no hosted/browser/model run."""
from pathlib import Path
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.public_demo import create_public_demo_app
from backend.research_public import PublicResearch
from backend.research_contracts import hash_text
ROOT=Path(__file__).resolve().parents[1]

class BindingApiTests(unittest.TestCase):
    def test_selected_candidate_read_only_response(self):
        store=PublicResearch(ROOT/'research-evidence/d2-20261026/research_public.v2.candidate.json')
        with patch('backend.public_demo.PublicResearch',return_value=store), TestClient(create_public_demo_app()) as client:
            catalog=client.get('/api/research/cases');self.assertEqual(catalog.status_code,200)
            self.assertEqual(catalog.json()['cases'][0]['runCount'],2)
            response=client.get('/api/research/cases/WEB-DOCS-PILOT-01');self.assertEqual(response.status_code,200)
            case=response.json();self.assertEqual(hash_text(case['runs'][1]['output']['publishedText']),'46d663e0bd977ff49d7168e0959527409093690cd7eae199a89a2804980d78c2')
            self.assertIsNone(case['conditions'][1]['documents'][0]['publicationReviewId'])
            self.assertNotIn('documentPublicationBindings',case)
            self.assertEqual(client.post('/api/research/import',json={}).status_code,404)
            self.assertEqual(client.post('/api/analyses',json={}).status_code,403)
        with TestClient(create_public_demo_app()) as client:
            self.assertEqual(client.get('/api/research/cases').json()['cases'][0]['runCount'],0)
