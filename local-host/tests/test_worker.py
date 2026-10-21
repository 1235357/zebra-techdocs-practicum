"""All callback responses are manufactured fixtures, never actual model evidence."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('host_worker', ROOT/'host/worker.py')
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)
from rag import CallableAdapter, FixtureAdapter, ModelResponse


def payload():
    fixture = ROOT/'vendor/rag/fixtures'
    cases = (fixture/'cases.json').read_text()
    pins = json.loads((fixture/'pins.json').read_text())
    return {'request': {'contract_version':'1.0', 'case':json.loads(cases)[0], 'turns':[]},
            'cases_text':cases, 'case_sha256':pins['case_set_sha256'],
            'corpus_text':(fixture/'corpus.json').read_text(), 'corpus_sha256':pins['corpus_sha256'],
            'allow_fixtures':True}


class WorkerTests(unittest.TestCase):
    def test_default_unavailable(self):
        result=worker.run_request(payload())
        self.assertEqual(result['execution']['reason'], 'MODEL_NOT_CONFIGURED')
        self.assertEqual(result['run']['status'], 'NOT_RUN')
        self.assertIsNone(result['answer']['model_run_id'])

    def test_explicit_fixture_injection_never_claims_model(self):
        def fake(request):
            doc=json.loads(request.user)['evidence'][0]
            return ModelResponse(json.dumps({'status':'ANSWERED', 'statements':[
                {'text':doc['text'],'evidence_id':doc['evidence_id'],'quote':doc['text']}],
                'clarifying_questions':[], 'uncertainty':['Synthetic fixture only.']}))
        result=worker.run_request(payload(), adapter=FixtureAdapter(fake))
        self.assertEqual(result['answer']['status'], 'ANSWERED')
        self.assertEqual(result['run']['status'], 'NOT_RUN')
        self.assertFalse(result['execution']['invoked'])
        self.assertIsNone(result['answer']['model_run_id'])

    def test_untyped_callback_rejected(self):
        with self.assertRaisesRegex(ValueError, 'ADAPTER_TYPE'):
            worker.run_request(payload(), adapter=lambda request: 'no')

    def test_authorized_callback_gate_preserved(self):
        with self.assertRaises(Exception):
            CallableAdapter(lambda request: None, authorized=False,
                model_display_name='synthetic test label', model_exact_version=None, settings={})

    def test_changed_case_rejected(self):
        data=payload();data['request']['case']['question']+=' change'
        with self.assertRaisesRegex(ValueError,'PINNED_CASE_MISMATCH'):worker.run_request(data)

    def test_supplement_rejected(self):
        data=payload();data['request']['turns']=[{'text':'not allowed'}]
        with self.assertRaisesRegex(ValueError,'FIRST_TURN_ONLY'):worker.run_request(data)

    def test_fixture_not_implicit(self):
        data=payload();data['allow_fixtures']=False
        with self.assertRaises(Exception):worker.run_request(data)

    def test_no_payload_provider_switch(self):
        data=payload();data['provider']='anything'
        with self.assertRaisesRegex(ValueError,'PAYLOAD_SCHEMA'):worker.run_request(data)


if __name__=='__main__':unittest.main()
