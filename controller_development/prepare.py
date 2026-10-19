"""Preparation-only development pilot; never a holdout bundle or model run."""
import hashlib
import importlib.util
import json
from pathlib import Path

BASELINE_SHA = '1dffa619b2d653b01c0bcf47974166c16d3eea43e423022ee6f170dd1b5967ee'
BASELINE = Path(__file__).resolve().parents[1] / 'baseline/record_run.py'
if hashlib.sha256(BASELINE.read_bytes()).hexdigest() != BASELINE_SHA:
    raise ValueError('Reviewed baseline dependency changed')
spec = importlib.util.spec_from_file_location('reviewed_baseline', BASELINE)
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)


def prepare(cases_raw, case_hash, case_id, condition, evidence_raw=None, evidence_hash=None):
    b.enum(condition, {b.A, b.B}, 'condition')
    if condition == b.A and (evidence_raw is not None or evidence_hash is not None):
        raise ValueError('A forbids evidence')
    b.match_snapshot(cases_raw, case_hash, 'cases')
    records = b.source_records(cases_raw, 'development cases', 100)
    cases = {}
    for case in records:
        b.exact_object(case, b.CASE_KEYS, 'case')
        cid = b.string(case['case_id'], 'case_id')
        if cid in cases:
            raise ValueError('duplicate case')
        if (case['kind'], case['partition'], case['verification_status']) != ('forum_real', 'development', 'VERIFIED'):
            raise ValueError('Only verified real development cases are admitted')
        b.string(case['question'], 'question')
        b.https_url(case['source_url'], 'source')
        b.parse_time(case['source_observed_at'], 'observed')
        if not isinstance(case['question_version_context'], dict):
            raise ValueError('context must be an object')
        if not isinstance(case['missing_facts'], list) or any(not isinstance(x, str) for x in case['missing_facts']):
            raise ValueError('missing facts must be strings')
        cases[cid] = case
    if case_id not in cases:
        raise ValueError('unknown case')
    payload = {key: cases[case_id][key] for key in ('question', 'question_version_context')}
    if condition == b.B:
        if evidence_raw is None or evidence_hash is None:
            raise ValueError('B requires frozen excerpts')
        b.match_snapshot(evidence_raw, evidence_hash, 'evidence')
        evidence = b.validate_evidence(evidence_raw, cases)
        payload['official_excerpts'] = [{k: x[k] for k in ('evidence_id', 'url', 'document_version', 'excerpt')} for x in evidence if x['case_id'] == case_id]
        if not payload['official_excerpts']:
            raise ValueError('No selected-case excerpts')
    messages = [{'role': 'system', 'content': b.SYSTEM}, {'role': 'user', 'content': 'CASE_JSON\n' + b.canonical(payload).decode()}]
    return {'schema_version': 'controller-development-input-1', 'partition': 'development',
            'case_id': case_id, 'condition': condition, 'case_set_sha256': case_hash,
            'evidence_sha256': evidence_hash, 'messages': messages,
            'messages_sha256': hashlib.sha256(b.canonical(messages)).hexdigest(),
            'model_status': 'NOT_RUN', 'holdout_eligible': False,
            'coverage': 'MINIMAL_INTERFACE_SEED_NOT_COMPLETE_ANSWER_CONTEXT',
            'follow_up_response': b.DEFAULT_FOLLOW_UP,
            'limits': ['Development process diagnosis only; no aggregate accuracy claim.',
                       'Send only messages to an authorized fresh model surface.',
                       'This is not a baseline-1.0 run ledger admission bundle.']}
