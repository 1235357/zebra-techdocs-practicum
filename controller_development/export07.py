"""Lossless receiving packet, not provenance verification or a scoring decision."""
import hashlib
import json
from pathlib import Path
import capture as c


def build(input_raw, input_sha, capture_raw, cases_raw, rubric_sha):
    admitted = c.admit(input_raw, input_sha, capture_raw)
    bundle = json.loads(input_raw)
    c.p.b.enum(bundle['condition'], {c.p.b.A, c.p.b.B}, 'condition')
    cap = json.loads(capture_raw)
    c.p.b.match_snapshot(cases_raw, bundle['case_set_sha256'], 'frozen cases')
    # Reconstruct against original case bytes rather than trusting case_id alone.
    cases = c.p.b.source_records(cases_raw, 'cases', 100)
    selected = [x for x in cases if x['case_id'] == bundle['case_id']]
    if len(selected) != 1:
        raise ValueError('Selected case missing or duplicated')
    case = selected[0]
    if any((x['kind'], x['partition'], x['verification_status']) != ('forum_real', 'development', 'VERIFIED') for x in cases):
        raise ValueError('Original verified development cases required')
    payload = c.p.b.parse_json(bundle['messages'][1]['content'].removeprefix('CASE_JSON\n'), 'question payload')
    if payload['question'] != case['question'] or payload['question_version_context'] != case['question_version_context']:
        raise ValueError('Frozen question binding mismatch')
    if not isinstance(rubric_sha, str) or len(rubric_sha) != 64 or any(x not in '0123456789abcdef' for x in rubric_sha):
        raise ValueError('Invalid rubric digest')
    output = {'schema_version': 1, 'assistant_messages': [
        {'index': i, 'message': m} for i, m in enumerate(cap['messages']) if m['role'] == 'assistant'],
        'execution': cap['execution'], 'error': cap['error']}
    row = {k: cap[k] for k in ('run_id', 'model_display_name', 'model_exact_version', 'started_at', 'settings', 'tool_access', 'latency_ms', 'cost')}
    row.update(case_set_sha256=bundle['case_set_sha256'], case_id=bundle['case_id'], condition=bundle['condition'],
               input='artifacts/capture.json', output='artifacts/output.json', status='PASS' if cap['execution'] == 'completed' else 'FAIL')
    audit = dict(run_id=cap['run_id'], record_status='INCOMPLETE',
        record_note='Exact reported conversation preserved; independent observed tool trace and provenance verification are missing. PASS means reported completion, not answer quality.',
        question_sha256=hashlib.sha256(case['question'].encode()).hexdigest(), input_mode='FILE', output_mode='FILE',
        input_path=row['input'], output_path=row['output'], tool_trace_path=None,
        protocol_status='UNKNOWN', protocol_note='No independently inspected protocol attestation.',
        exposure_status='UNKNOWN', exposure_note='Producer context declaration is retained, not independently verified.',
        retrieval_status='NOT_APPLICABLE', retrieval_path=None, reference_status='PENDING', reference_path=None, evidence_paths={})
    enc = c.p.b.derived_bytes
    files = {'cases.jsonl': cases_raw.encode(), 'runs.jsonl': c.p.b.canonical(row)+b'\n', 'run-audits.jsonl': c.p.b.canonical(audit)+b'\n',
        'evidence.jsonl': b'', 'reviews.jsonl': b'', 'review-notes.jsonl': b'',
        'artifacts/input.json': input_raw.encode(), 'artifacts/capture.json': capture_raw.encode(),
        'artifacts/output.json': enc(output), 'artifacts/admission.json': enc(admitted)}
    manifest = dict(format_version='07-intake-v1', dataset_role='pilot', case_set_path='cases.jsonl',
        case_set_sha256=bundle['case_set_sha256'], runs_path='runs.jsonl', evidence_path='evidence.jsonl',
        reviews_path='reviews.jsonl', review_notes_path='review-notes.jsonl', run_audits_path='run-audits.jsonl',
        files={k: hashlib.sha256(v).hexdigest() for k,v in files.items()},
        baseline_freeze={'status':'PENDING','artifact_path':None}, rubric_sha256=rubric_sha)
    files['intake.json'] = enc(manifest)
    return files


def write_new(target, files):
    target = Path(target)
    allowed = {'cases.jsonl', 'runs.jsonl', 'run-audits.jsonl', 'evidence.jsonl', 'reviews.jsonl', 'review-notes.jsonl', 'intake.json', 'artifacts/input.json', 'artifacts/capture.json', 'artifacts/output.json', 'artifacts/admission.json'}
    if set(files) != allowed or any(type(raw) is not bytes for raw in files.values()):
        raise ValueError('Unexpected packet file or content type')
    # Parent path checked by the reviewed baseline helper; destination must not exist.
    c.p.b.directory_path(target.parent)
    target.mkdir(mode=0o700, exist_ok=False)
    (target / 'artifacts').mkdir()
    for name, raw in files.items():
        c.p.b.write_new_file(target / name, raw)
    for name, raw in files.items():
        if c.p.b.read_file(target / name, c.p.b.ARTIFACT_LIMIT, name) != raw:
            raise ValueError('Readback mismatch')
