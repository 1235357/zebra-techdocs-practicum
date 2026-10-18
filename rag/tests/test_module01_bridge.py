"""Synthetic interface controls only; no model invocation or product assertion."""
import hashlib
import json
import unittest
from dataclasses import replace
from rag import RunContext, ValidationError
from rag.engine import RagEngine
from rag.adapters import NoModelAdapter, build_request
from rag.schema import strict_json, module01_applicability_context
from rag.retrieval import select
from rag.tests.helpers import fixture_corpus, document


class Module01BridgeTests(unittest.TestCase):
    def setUp(self):
        self.context = {
            'device_model': None, 'android_version': None, 'datawedge_version': None,
            'reported_datawedge_api_version': {'source_label': 'DataWedge API version', 'value': '6.8.50'},
            'development_environment': None, 'profile_configuration': None,
            'intent_configuration': None, 'code_facts': ['Synthetic code fact.'],
            'input_representation': 'concise_paraphrase', 'collector_omissions': ['full_inline_code']}
        self.row = {'case_id': 'FIXTURE-BRIDGE', 'kind': 'synthetic_fixture',
                    'question': 'alpha', 'source_url': None, 'source_observed_at': None,
                    'question_version_context': self.context, 'verification_status': 'VERIFIED',
                    'partition': 'development', 'missing_facts': []}
        self.raw = (json.dumps(self.row) + '\n').encode()
        self.pin = hashlib.sha256(self.raw).hexdigest()
        self.corpus = fixture_corpus([document(text='alpha', title='alpha')])

    def bound(self, raw=None, **kwargs):
        return RunContext.from_case_set(self.raw if raw is None else raw,
            expected_sha256=self.pin, case_id='FIXTURE-BRIDGE',
            case_format='module01-jsonl', allow_fixtures=True, **kwargs)

    def test_context_is_preserved_in_request(self):
        c = self.bound()
        self.assertEqual(strict_json(c.model_context_json), self.context)
        retrieval = select(self.corpus, 'alpha', {}, 3)
        request = build_request(retrieval, model_context=strict_json(c.model_context_json))
        self.assertEqual(json.loads(request.user)['context'], self.context)

    def test_api_label_is_not_installed_version(self):
        self.assertIsNone(dict(module01_applicability_context(self.context))['datawedge_version'])

    def test_wrong_pin_rejected(self):
        with self.assertRaises(ValidationError): self.bound(self.raw + b' ')

    def test_fixture_opt_in_remains_required(self):
        with self.assertRaises(ValidationError):
            RunContext.from_case_set(self.raw, expected_sha256=self.pin,
                case_id='FIXTURE-BRIDGE', case_format='module01-jsonl')

    def test_mislabeled_installed_version_rejected(self):
        bad = dict(self.context, datawedge_version={'source_label':'DataWedge API version','value':'6.8.50'})
        with self.assertRaises(ValidationError): module01_applicability_context(bad)

    def test_unbound_model_context_rejected_before_invocation(self):
        c = self.bound()
        bad = dict(self.context, device_model='SYNTHETIC-DIFFERENT')
        c = replace(c, model_context_json=json.dumps(bad))
        retrieval = select(self.corpus, 'alpha', {}, 3)
        self.assertEqual(RagEngine._binding_error(NoModelAdapter(), c, retrieval, 'fixture'), 'CASE_MISMATCH')

    def test_unknown_model_context_field_rejected(self):
        c = replace(self.bound(), model_context_json=json.dumps(dict(self.context, answer='injected')))
        retrieval = select(self.corpus, 'alpha', {}, 3)
        self.assertEqual(RagEngine._binding_error(NoModelAdapter(), c, retrieval, 'fixture'), 'CASE_MISMATCH')


if __name__ == '__main__': unittest.main()
