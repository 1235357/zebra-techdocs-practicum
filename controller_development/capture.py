"""Capture integrity only. Operator provenance never proves a model was called."""
import hashlib
import json
from pathlib import Path
import prepare as p


def admit(input_raw, expected_input_sha256, capture_raw, *, fixture=False):
    if type(fixture) is not bool:
        raise ValueError('fixture must be a boolean')
    p.b.match_snapshot(input_raw, expected_input_sha256, 'frozen development input')
    bundle = p.b.parse_json(input_raw, 'development input')
    if bundle.get('schema_version') != 'controller-development-input-1' or bundle.get('partition') != 'development' or bundle.get('holdout_eligible') is not False:
        raise ValueError('Not a development-only input')
    messages = bundle.get('messages')
    if hashlib.sha256(p.b.canonical(messages)).hexdigest() != bundle.get('messages_sha256'):
        raise ValueError('Input messages changed')
    if not isinstance(messages, list) or len(messages) != 2:
        raise ValueError('Expected frozen system and user messages')
    capture = p.b.validate_capture(capture_raw)
    expected_origin = 'synthetic_fixture' if fixture else 'actual_model_response'
    if capture['provenance']['origin'] != expected_origin:
        raise ValueError('Fixture/actual provenance mismatch')
    visible = capture['messages']
    initial = [{'role': m['role'], 'content': m['content']} for m in visible[:2]]
    if initial != messages:
        raise ValueError('Captured initial messages do not match frozen input')
    followups = [m for m in visible[2:] if m['role'] == 'user']
    if len(followups) > 2 or any(m['content'] != bundle['follow_up_response'] for m in followups):
        raise ValueError('Unfrozen clarification or too many clarification turns')
    if any(m['role'] == 'system' for m in visible[2:]):
        raise ValueError('Additional system message')
    return {'schema_version': 'controller-development-capture-1',
            'run_id': capture['run_id'], 'case_id': bundle['case_id'],
            'condition': bundle['condition'], 'partition': 'development',
            'fixture': fixture, 'input_sha256': expected_input_sha256,
            'capture_sha256': hashlib.sha256(capture_raw.encode()).hexdigest(),
            'integrity': 'PASS', 'reported_execution': capture['execution'],
            'model_execution_verified': False, 'answer_correctness': 'NOT_EVALUATED',
            'holdout_eligible': False, 'review_status': 'PENDING_INDEPENDENT_PROVENANCE_AND_CONTENT_REVIEW'}


def persist(parent, input_raw, expected_input_sha256, capture_raw, *, fixture=False):
    result = admit(input_raw, expected_input_sha256, capture_raw, fixture=fixture)
    parent = p.b.directory_path(parent)
    target = parent / (('fixture-' if fixture else 'development-') + result['run_id'])
    target.mkdir(mode=0o700, exist_ok=False)
    # Exclusive writes: an interrupted directory is incomplete, never overwritten.
    p.b.write_new_file(target / 'input.json', input_raw.encode())
    p.b.write_new_file(target / 'capture.json', capture_raw.encode())
    p.b.write_new_file(target / 'manifest.json', p.b.derived_bytes(result))
    return verify(target)


def verify(directory):
    directory = p.b.directory_path(directory)
    manifest = p.b.parse_json(p.b.read_file(directory / 'manifest.json', p.b.SOURCE_LIMIT, 'manifest'), 'manifest')
    inp = p.b.decode_utf8(p.b.read_file(directory / 'input.json', p.b.SOURCE_LIMIT, 'input'), 'input')
    cap = p.b.decode_utf8(p.b.read_file(directory / 'capture.json', p.b.ARTIFACT_LIMIT, 'capture'), 'capture')
    result = admit(inp, manifest['input_sha256'], cap, fixture=manifest['fixture'])
    if result != manifest:
        raise ValueError('Manifest does not reconstruct from exact retained bytes')
    return result
