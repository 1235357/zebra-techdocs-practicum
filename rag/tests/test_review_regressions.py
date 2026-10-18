"""Bounded regressions for independently observed code-review discrepancies.

These tests use local stubs and a controlled clock; no provider is contacted.
"""

import unittest
from unittest.mock import patch

import rag.engine as engine_module
from rag import RagEngine, ValidationError, load_corpus
from .helpers import (
    case, corpus_data, official_branch_unit_test_adapter, official_branch_unit_test_corpus,
    official_branch_unit_test_run_context, response, run_context_from_cases,
)


class ReviewRegressionTests(unittest.TestCase):
    def test_observation_timestamps_reject_malformed_z_in_both_loaders(self):
        for stamp in ('2026-01-01T00:00:00Z', '2026-01-01T00:00:00+00:00',
                      '2026-01-01T08:30:00.125+08:30'):
            with self.subTest(valid_stamp=stamp):
                data = corpus_data()
                data['documents'][0]['observed_at'] = stamp
                loaded = load_corpus(data, allow_fixtures=True)
                self.assertEqual(loaded.documents[0].observed_at, stamp)
                row = case()
                row['source_observed_at'] = stamp
                self.assertEqual(run_context_from_cases([row]).case_id, row['case_id'])

        for stamp in ('2026-01-01T00:00:00Z:00', '2026-01-01T00:00:00ZZ',
                      '2026-01-01T00:00:00Z+00:00'):
            with self.subTest(invalid_stamp=stamp, boundary='corpus'):
                data = corpus_data()
                data['documents'][0]['observed_at'] = stamp
                with self.assertRaises(ValidationError) as caught:
                    load_corpus(data, allow_fixtures=True)
                self.assertEqual(caught.exception.code, 'INVALID_CORPUS')
            with self.subTest(invalid_stamp=stamp, boundary='case'):
                row = case()
                row['source_observed_at'] = stamp
                with self.assertRaises(ValidationError) as caught:
                    run_context_from_cases([row])
                self.assertEqual(caught.exception.code, 'INVALID_CASE_SET')

    def test_case_source_urls_reject_all_c0_del_and_c1_controls(self):
        for codepoint in (*range(32), *range(127, 160)):
            with self.subTest(codepoint=codepoint):
                row = case()
                row['source_url'] = 'https://example.invalid/case' + chr(codepoint)
                with self.assertRaises(ValidationError) as caught:
                    run_context_from_cases([row])
                self.assertEqual(caught.exception.code, 'INVALID_CASE_SET')

        # A non-control Unicode path remains provenance text and is not fetched.
        valid = case()
        valid['source_url'] = 'https://example.invalid/caf\u00e9?item=1#source'
        self.assertEqual(run_context_from_cases([valid]).case_id, valid['case_id'])

    def test_callback_latency_excludes_validation_and_records_failed_attempts(self):
        real_validator = engine_module.validate_response
        for outcome in ('valid', 'invalid_response', 'timeout'):
            with self.subTest(outcome=outcome):
                clock = [100.0]
                stages = []

                def callback(request):
                    stages.append('callback')
                    clock[0] += 0.005
                    if outcome == 'timeout':
                        raise TimeoutError('local unit-test timeout')
                    return response(evidence_id='missing') if outcome == 'invalid_response' else response()

                def delayed_validation(value, selected):
                    stages.append('validation')
                    clock[0] += 2.0  # Simulated post-callback work, no sleeping.
                    return real_validator(value, selected)

                case_context = official_branch_unit_test_run_context()
                engine = RagEngine(official_branch_unit_test_corpus())
                adapter = official_branch_unit_test_adapter(callback)
                with patch.object(engine_module.time, 'perf_counter', side_effect=lambda: clock[0]), \
                        patch.object(engine_module, 'validate_response', side_effect=delayed_validation):
                    result = engine.answer(case_context.question, {},
                                           run_context=case_context, adapter=adapter)

                self.assertEqual(result['run']['latency_ms'], 5.0)
                self.assertTrue(result['execution']['invoked'])
                self.assertEqual(result['run']['status'], 'PASS' if outcome == 'valid' else 'FAIL')
                self.assertEqual(stages, ['callback'] if outcome == 'timeout' else ['callback', 'validation'])
                if outcome == 'timeout':
                    self.assertEqual(result['execution']['reason'], 'ADAPTER_TIMEOUT')
                    self.assertEqual(result['run']['output'], '')
                elif outcome == 'invalid_response':
                    self.assertEqual(result['execution']['reason'], 'RESPONSE_INVALID')
                    self.assertTrue(result['run']['output'])


if __name__ == '__main__':
    unittest.main()
