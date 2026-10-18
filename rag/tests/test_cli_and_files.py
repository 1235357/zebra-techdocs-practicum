"""Process-level preflight and delivered-data boundaries, using synthetic data."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from rag import canonical_json


ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / 'rag/fixtures'


class CliAndDeliveryTests(unittest.TestCase):
    def call_cli(self, *args):
        proc = subprocess.run([sys.executable, '-B', '-m', 'rag', *args],
                              cwd=ROOT, capture_output=True, text=True, timeout=10)
        self.assertEqual(proc.stderr, '')
        return proc.returncode, json.loads(proc.stdout)

    def test_fixture_demo_is_a_bound_nonrun_without_answer(self):
        code, output = self.call_cli('--fixture-demo')
        self.assertEqual(code, 0)
        self.assertEqual(output['mode'], 'fixture')
        self.assertEqual(output['retrieval']['status'], 'READY')
        self.assertEqual(output['execution']['status'], 'NOT_RUN')
        self.assertFalse(output['execution']['invoked'])
        self.assertFalse(output['execution']['fixture_invoked'])
        self.assertIsNone(output['answer']['answer'])
        self.assertIsNone(output['answer']['model_run_id'])
        self.assertEqual(output['run']['output'], '')
        self.assertEqual(output['run']['settings']['case_kind'], 'synthetic_fixture')

    def test_missing_and_conflicting_arguments_are_json_errors(self):
        for args in ((), ('--fixture-demo', '--corpus', 'unused')):
            with self.subTest(args=args):
                code, output = self.call_cli(*args)
                self.assertEqual(code, 2)
                self.assertEqual(output['error']['code'], 'INVALID_INPUT')

    def test_unknown_cli_option_does_not_echo_its_value(self):
        code, output = self.call_cli('--provider-token=synthetic-private-value')
        self.assertEqual(code, 2)
        self.assertNotIn('synthetic-private-value', json.dumps(output))

    def test_general_guidance_is_recorded_in_request_identity(self):
        _, ordinary = self.call_cli('--fixture-demo')
        code, general = self.call_cli('--fixture-demo', '--general-guidance')
        self.assertEqual(code, 0)
        self.assertTrue(general['run']['settings']['guidance_only'])
        self.assertNotEqual(ordinary['retrieval']['retrieval_id'], general['retrieval']['retrieval_id'])
        self.assertEqual(general['execution']['status'], 'NOT_RUN')

    def test_external_mode_rejects_synthetic_corpus_without_optin(self):
        pins = json.loads((FIXTURES / 'pins.json').read_text())
        code, output = self.call_cli('--corpus', str(FIXTURES / 'corpus.json'),
                                     '--corpus-sha256', pins['corpus_sha256'],
                                     '--cases', str(FIXTURES / 'cases.json'),
                                     '--case-set-sha256', pins['case_set_sha256'],
                                     '--case-id', 'fixture-demo-01')
        self.assertEqual(code, 2)
        self.assertEqual(output['error']['code'], 'INVALID_CORPUS')

    def test_external_official_shaped_preflight_does_not_call_a_provider(self):
        # Constructed data exercises the official loader/CLI branch. This is not
        # an acquired official passage or a real evaluation and is never logged.
        corpus = json.loads((FIXTURES / 'corpus.json').read_text())
        corpus.update(kind='official_frozen', producer='module02')
        corpus['documents'][0]['url'] = 'https://techdocs.zebra.com/datawedge/unit-test-fixture/'
        cases = json.loads((FIXTURES / 'cases.json').read_text())
        cases[0]['kind'] = 'official_faq_dev'
        with tempfile.TemporaryDirectory() as temp:
            corpus_path, cases_path = Path(temp) / 'corpus.json', Path(temp) / 'cases.json'
            corpus_path.write_text(json.dumps(corpus))
            case_bytes = (json.dumps(cases) + '\n').encode()
            cases_path.write_bytes(case_bytes)
            code, output = self.call_cli(
                '--corpus', str(corpus_path), '--corpus-sha256', hashlib.sha256(canonical_json(corpus).encode()).hexdigest(),
                '--cases', str(cases_path), '--case-set-sha256', hashlib.sha256(case_bytes).hexdigest(),
                '--case-id', 'fixture-demo-01')
        self.assertEqual(code, 0)
        self.assertEqual(output['mode'], 'official')
        self.assertEqual(output['run']['status'], 'NOT_RUN')
        self.assertEqual(output['run']['model_display_name'], 'unavailable')
        self.assertIsNone(output['answer']['answer'])

    def test_delivered_corpus_is_synthetic_and_case_pin_matches_exact_bytes(self):
        corpus = json.loads((FIXTURES / 'corpus.json').read_text())
        pins = json.loads((FIXTURES / 'pins.json').read_text())
        self.assertEqual(corpus['kind'], 'synthetic_fixture')
        self.assertEqual(hashlib.sha256(canonical_json(corpus).encode()).hexdigest(), pins['corpus_sha256'])
        self.assertEqual(hashlib.sha256((FIXTURES / 'cases.json').read_bytes()).hexdigest(), pins['case_set_sha256'])

    def test_pending_real_dependencies_have_no_fabricated_records(self):
        pending = json.loads((ROOT / 'rag/pending_real_run.json').read_text())
        self.assertEqual(pending['actual_model_status'], 'NOT_RUN')
        self.assertEqual(pending['status'], 'BLOCKED')
        self.assertEqual(pending['real_run_count'], 0)
        self.assertEqual(len(pending['blockers']), 3)
        # This test belongs to this initial handoff snapshot. When the controller
        # authorizes real runs, update this dependency evidence and assertion.
        self.assertEqual((ROOT / 'rag/runs.jsonl').read_bytes(), b'')


if __name__ == '__main__':
    unittest.main()
