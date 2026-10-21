"""Local one-request worker. CLI never imports a provider or reads credentials."""
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
MAX_INPUT = 5 * 1024 * 1024


def verify_sources():
    for row in json.loads((ROOT / 'SOURCE_MANIFEST.json').read_text()):
        raw = (ROOT / 'vendor' / row['path']).read_bytes()
        if hashlib.sha256(raw).hexdigest() != row['sha256']:
            raise ValueError('SOURCE_PIN')


verify_sources()
sys.path.insert(0, str(ROOT / 'vendor'))
from rag import CallableAdapter, FixtureAdapter, NoModelAdapter, RagEngine, RunContext, load_corpus
from rag.schema import normalize_context, strict_json


def run_request(payload, *, adapter=None):
    """Trusted Python callers may inject an already-authorized module04 adapter.

    The CLI always uses None. No dynamic provider loading or environment fallback.
    FixtureAdapter is allowed only with explicit fixture data opt-in. Authorization
    of CallableAdapter remains its existing literal-True constructor requirement,
    NOT independent proof of provider invocation. Host must bound injected calls.
    """
    expected = {'request', 'cases_text', 'case_sha256', 'corpus_text',
                'corpus_sha256', 'allow_fixtures'}
    if type(payload) is not dict or set(payload) != expected:
        raise ValueError('PAYLOAD_SCHEMA')
    if type(payload['allow_fixtures']) is not bool:
        raise ValueError('FIXTURE_OPT_IN')
    if adapter is not None and type(adapter) not in (CallableAdapter, FixtureAdapter, NoModelAdapter):
        raise ValueError('ADAPTER_TYPE')
    if type(adapter) is FixtureAdapter and not payload['allow_fixtures']:
        raise ValueError('FIXTURE_OPT_IN')
    request = payload['request']
    if (type(request) is not dict or set(request) != {'contract_version', 'case', 'turns'}
            or request['contract_version'] != '1.0' or request['turns'] != []):
        raise ValueError('FIRST_TURN_ONLY')
    if type(payload['cases_text']) is not str or type(payload['corpus_text']) is not str:
        raise ValueError('SOURCE_TEXT')
    raw_cases = payload['cases_text'].encode('utf-8')
    supplied_case = request['case']
    case = RunContext.from_case_set(raw_cases, expected_sha256=payload['case_sha256'],
        case_id=supplied_case['case_id'], allow_fixtures=payload['allow_fixtures'])
    original = next(row for row in strict_json(raw_cases) if row['case_id'] == case.case_id)
    normalized = dict(original, question_version_context=dict(normalize_context(original['question_version_context'])))
    supplied = dict(supplied_case, question_version_context=dict(normalize_context(supplied_case['question_version_context'])))
    if supplied != normalized:
        raise ValueError('PINNED_CASE_MISMATCH')
    corpus = load_corpus(strict_json(payload['corpus_text'].encode('utf-8')),
        expected_sha256=payload['corpus_sha256'], allow_fixtures=payload['allow_fixtures'])
    return RagEngine(corpus).answer(case.question, dict(case.context), run_context=case, adapter=adapter)


def main():
    try:
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
        if len(raw) > MAX_INPUT:
            raise ValueError('INPUT_SIZE')
        envelope = run_request(strict_json(raw, max_bytes=MAX_INPUT))
        text = json.dumps(envelope, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
        if len(text.encode('utf-8')) > 2 * 1024 * 1024:
            raise ValueError('OUTPUT_SIZE')
        sys.stdout.write(text)
        return 0
    except Exception:
        # No raw parser, provider, file, or configuration text crosses this boundary.
        sys.stderr.write('HOST_WORKER_FAILED\n')
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
