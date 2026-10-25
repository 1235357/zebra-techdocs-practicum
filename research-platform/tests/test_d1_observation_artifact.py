"""Integrity checks of a saved observation, not model-quality or device tests."""
import hashlib
import json
from pathlib import Path
import unittest
from backend.research_contracts import load_research, strict_eligible
ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / 'research-evidence/d1-20261025'

class D1ObservationArtifactTests(unittest.TestCase):
    def test_saved_files_match_manifest(self):
        manifest = json.loads((EVIDENCE / 'manifest.json').read_text())
        for item in manifest['files']:
            raw = (EVIDENCE / item['path']).read_bytes()
            self.assertEqual(len(raw), item['bytes'])
            self.assertEqual(hashlib.sha256(raw).hexdigest(), item['sha256'])

    def test_observed_input_and_output_binding(self):
        data = load_research(EVIDENCE / 'research_public.candidate.json')
        case = data['cases'][0]
        condition = case['conditions'][0]
        run = case['runs'][0]
        self.assertEqual((EVIDENCE / 'input.txt').read_text(), condition['modelInputText'])
        self.assertIn(condition['modelInputText'], (EVIDENCE / 'input-ui.txt').read_text())
        rendered = json.loads((EVIDENCE / 'rendered-output.json').read_text())
        self.assertEqual(rendered['text'], (EVIDENCE / 'response-visible.txt').read_text())
        self.assertEqual(rendered['text'], run['output']['publishedText'])
        self.assertEqual(run['executionStatus'], 'COMPLETED')
        self.assertFalse(strict_eligible(run, condition))
        self.assertEqual(run['reviewStatus'], 'IN_REVIEW')
        self.assertEqual(run['hardwareStatus'], 'NOT_RUN')
        self.assertIsNone(run['sourceTraceId'])
        self.assertEqual(run['claims'], [])
        self.assertEqual(run['requirementResults'], [])
        self.assertEqual(condition['documents'], [])
        self.assertEqual(case['runs'][1]['executionStatus'], 'NOT_RUN')

    def test_all_visible_citation_groups_are_enumerated(self):
        cards = json.loads((EVIDENCE / 'citation-cards-20261025.json').read_text())
        self.assertEqual(len(cards['index']), 37)
        expected = {r['index'] for r in cards['index'] if 'additional source' in r['label']}
        self.assertEqual({r['index'] for r in cards['expanded']}, expected)
        for group in cards['expanded']:
            n = group['expected']
            self.assertEqual({r['counter'] for r in group['cards']}, {f'{i}/{n}' for i in range(1, n + 1)})
            self.assertEqual(len(group['cards']), n)

    def test_selected_reviews_bind_unchanged_output_not_full_score(self):
        reviews = json.loads((EVIDENCE / 'selected-claim-reviews.json').read_text())
        output = (EVIDENCE / 'response-visible.txt').read_text()
        self.assertEqual(hashlib.sha256(output.encode()).hexdigest(), reviews['outputSha256'])
        self.assertEqual(reviews['fullRunReviewStatus'], 'IN_REVIEW')
        self.assertEqual(len(reviews['claims']), 6)
        for claim in reviews['claims']:
            self.assertIn(claim['exactOutputSpan'], output)
            self.assertEqual(len({r['reviewerId'] for r in claim['assessments']}), 2)
            self.assertTrue(claim['limitations'])

    def test_candidate_not_activated_in_default_demo(self):
        shipped = load_research(ROOT / 'data/research_public.json')
        self.assertTrue(all(r['executionStatus'] == 'NOT_RUN' for r in shipped['cases'][0]['runs']))

if __name__ == '__main__':
    unittest.main()
