"""Explicitly regenerate synthetic examples. Never writes rag/runs.jsonl.

Run from the repository root: python -B -m rag.tests.record_fixtures
The two records are preflight and a constant synthetic response-processing
fixture. Neither is an external-model execution or an accuracy measurement.
"""
import json
from pathlib import Path

from rag import (FixtureAdapter, ModelResponse, RagEngine, RunContext,
                 load_corpus, strict_json)


def main():
    test_root = Path(__file__).parent
    fixture_root = test_root.parent / 'fixtures'
    pins = strict_json((fixture_root / 'pins.json').read_bytes())
    corpus = load_corpus(strict_json((fixture_root / 'corpus.json').read_bytes()),
                         expected_sha256=pins['corpus_sha256'], allow_fixtures=True)
    case = RunContext.from_case_set((fixture_root / 'cases.json').read_bytes(),
                                    expected_sha256=pins['case_set_sha256'],
                                    case_id='fixture-demo-01', allow_fixtures=True)
    engine = RagEngine(corpus)

    def synthetic_callback(request):
        passage = json.loads(request.user)['evidence'][0]
        return ModelResponse(json.dumps({
            'status': 'ANSWERED',
            'statements': [{'text': passage['text'], 'evidence_id': passage['evidence_id'], 'quote': passage['text']}],
            'clarifying_questions': [],
            'uncertainty': ['Constant synthetic callback, not a model or a product answer.'],
        }))

    outputs = [
        engine.answer(case.question, dict(case.context), run_context=case),
        engine.answer(case.question, dict(case.context), run_context=case,
                      adapter=FixtureAdapter(synthetic_callback)),
    ]
    assert all(o['mode'] == 'fixture' and o['run']['status'] == 'NOT_RUN'
               and not o['execution']['invoked'] and o['answer']['model_run_id'] is None for o in outputs)
    assert outputs[1]['execution']['fixture_check'] == 'PASS'
    (test_root / 'fixture_runs.jsonl').write_text(
        ''.join(json.dumps(o['run'], ensure_ascii=False, allow_nan=False) + '\n' for o in outputs))
    (test_root / 'fixture_demo_envelopes.json').write_text(json.dumps(outputs, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'scope': 'synthetic fixtures only', 'fixture_records': len(outputs),
                      'shared_model_statuses': [o['run']['status'] for o in outputs],
                      'actual_model_invocations': 0, 'fixture_check': outputs[1]['execution']['fixture_check']}))


if __name__ == '__main__':
    main()
