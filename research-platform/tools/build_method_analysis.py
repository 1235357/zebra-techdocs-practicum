"""Build historical retrieval and saved-observation reports. No model or network I/O."""
import argparse
import hashlib
import html
import json
import os
import secrets
import stat
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTRACT = 'evaluation/pilot-case-contract.json'
INPUTS = {
    CONTRACT: '483b921f0a11a836291896bccdf66c06ca45f66751d91ffb5abfdf24024e7f5e',
    'prototype/retrieval/comparison_v0.json': '556a643d1bb8ae5a2d69c5408deddf17502d373a4d527a7aeb60c1d536529e18',
    'prototype/retrieval/comparison_v1.json': '523cb3554c12c257204fb27b32549ff889def10b7c7e2a8b61e442bdb8001a02',
    'prototype/retrieval/comparison_v2.json': 'ed9dfc44431e43314ae9a91aaef0dd1a1f5e1cdb1bbd79880798568b64ccbd54',
}
CASE_IDS = ('DW-FAQ-001', 'DW-FAQ-002', 'DW-FAQ-003')
METHOD_IDS = ('v0', 'v1', 'title_weighted_length_normalized_v2')
LABELS = ('v0 · lexical baseline', 'v1 · common words removed', 'v2 · title-aware ranking')
SOURCE = 'https://techdocs.zebra.com/datawedge/15-0/guide/faq/'
PARTITION = 'development_only_used_for_tuning_NOT_held_out'
OUTPUT = Path('research-platform/frontend/mobile-evidence')


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def fixed_path(root, relative):
    root = Path(root).absolute()
    relative = Path(relative)
    require('..' not in root.parts and not relative.is_absolute() and '..' not in relative.parts,
            'Path escapes the repository root')
    path = root / relative
    for component in (*reversed(path.parents), path):
        try:
            mode = component.lstat().st_mode
        except FileNotFoundError:
            continue
        require(not stat.S_ISLNK(mode), 'Symlink input/output path')
        if component != path:
            require(stat.S_ISDIR(mode), 'Non-directory path component')
    require(root.is_dir(), 'Missing repository root')
    return path


@contextmanager
def open_directory(path):
    """Walk with dirfds and NOFOLLOW, including every ancestor of the root."""
    path = Path(path).absolute()
    require('..' not in path.parts, 'Path escapes the repository root')
    descriptor = os.open(path.anchor, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for component in path.parts[1:]:
            child = os.open(component, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW,
                            dir_fd=descriptor)
            os.close(descriptor)
            descriptor = child
        yield descriptor
    finally:
        os.close(descriptor)


def read_at(directory_fd, name, maximum):
    descriptor = os.open(name, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW, dir_fd=directory_fd)
    try:
        info = os.fstat(descriptor)
        require(stat.S_ISREG(info.st_mode) and info.st_size <= maximum,
                'Missing, nonregular or oversized file')
        with os.fdopen(descriptor, 'rb', closefd=False) as stream:
            raw = stream.read(maximum + 1)
        require(len(raw) <= maximum, 'File grew beyond its byte limit')
        return raw
    finally:
        os.close(descriptor)


def read_regular(path, maximum):
    with open_directory(path.parent) as directory_fd:
        return read_at(directory_fd, path.name, maximum)


def preflight_destination(directory_fd, name):
    try:
        info = os.stat(name, dir_fd=directory_fd, follow_symlinks=False)
    except FileNotFoundError:
        return
    require(stat.S_ISREG(info.st_mode), 'Nonregular or symlink output destination')
    require(info.st_size <= MAX_OUTPUT_BYTES, 'Oversized output destination')


def stage_output(directory_fd, name, raw):
    """Stage one complete file. The caller replaces only after all staging succeeds."""
    staged = '.' + name + '.' + secrets.token_hex(16) + '.tmp'
    descriptor = os.open(staged, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                         0o644, dir_fd=directory_fd)
    try:
        with os.fdopen(descriptor, 'wb') as stream:
            descriptor = None
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
    except BaseException:
        if descriptor is not None:
            os.close(descriptor)
        os.unlink(staged, dir_fd=directory_fd)
        raise
    return staged


def read_inputs(root=ROOT):
    documents = {}
    for relative, digest in INPUTS.items():
        path = fixed_path(root, relative)
        raw = read_regular(path, MAX_INPUT_BYTES)
        require(hashlib.sha256(raw).hexdigest() == digest, 'Reviewed input digest changed')
        documents[relative] = json.loads(raw.decode('utf-8'))
    return documents


def summarize(documents):
    contract = documents[CONTRACT]
    cases = contract['cases']
    require(tuple(c['id'] for c in cases) == CASE_IDS, 'Case identity/order changed')
    for case in cases:
        require(case['partition'] == 'development_only' and case['real_customer_ticket'] is False,
                'Case partition changed')
        require(case['source_url'].startswith(SOURCE + '#') and len(case['source_url']) > len(SOURCE) + 1,
                'Unexpected official URL')
        require(case['model_run_status'] == case['device_test_status'] == 'NOT_RUN', 'Case status changed')
    result = {
        'schema_version': 1,
        'evidence_kind': 'HISTORICAL_RETRIEVAL_RESULTS_NOT_NEW_EXECUTION',
        'report_revision_date_utc': '2026-11-11',
        'partition': PARTITION,
        'model_run_status': 'NOT_RUN',
        'device_test_status': 'NOT_RUN',
        'source_url': SOURCE,
        'input_sha256': dict(INPUTS),
        'limitations': [
            'Three already used development questions; v1 and v2 were tuned after inspecting failures.',
            'Expected FAQ rank is not answer accuracy, documentation-gap detection or device correctness.',
            'The recorded HTML digest is a historical declaration, not a fresh source verification.',
            'No controlled model comparison, independent expert scoring or client acceptance is established.',
        ],
        'cases': [{'id': c['id'], 'question': c['question'], 'expected_url': c['source_url']} for c in cases],
        'methods': [],
    }
    source_hash = None
    for number, (method, label) in enumerate(zip(METHOD_IDS, LABELS)):
        historical = documents[f'prototype/retrieval/comparison_v{number}.json']
        require(historical['method'] == method, 'Unexpected method identity')
        require(historical['partition'] == PARTITION, 'Result partition changed')
        require(historical['model_run_status'] == historical['device_test_status'] == 'NOT_RUN', 'Run status changed')
        digest = historical['source_sha256']
        require(isinstance(digest, str) and len(digest) == 64 and all(c in '0123456789abcdef' for c in digest), 'Invalid source digest')
        source_hash = digest if source_hash is None else source_hash
        require(source_hash == digest, 'Different declared source corpora')
        rows = historical['results']
        require(tuple(row['case_id'] for row in rows) == CASE_IDS, 'Result case identity/order changed')
        method_rows = []
        for case, row in zip(cases, rows):
            require(row['expected_url'] == case['source_url'], 'Expected URL mismatch')
            require(row.get('question', case['question']) == case['question'], 'Question mismatch')
            hits = row['hits']
            require(isinstance(hits, list) and len(hits) == 3, 'Expected three retained hits')
            urls = [hit['url'] for hit in hits]
            require(len(set(urls)) == len(urls), 'Duplicate hit URLs')
            require(all(u.startswith(SOURCE + '#') and len(u) > len(SOURCE) + 1 for u in urls), 'Unexpected hit URL')
            rank = next((i + 1 for i, url in enumerate(urls) if url == case['source_url']), None)
            top1 = rank == 1
            require(type(row['top1_matches_expected']) is bool and row['top1_matches_expected'] == top1,
                    'Stored top1 flag disagrees with returned URLs')
            method_rows.append({'case_id': case['id'], 'expected_rank_in_retained_top3': rank,
                                'top1_matches_expected': top1, 'top1_url': urls[0]})
        result['methods'].append({'id': f'v{number}', 'label': label,
                                  'historical_executed_at_utc': historical['executed_at_utc'],
                                  'top1_matches': sum(row['top1_matches_expected'] for row in method_rows),
                                  'case_count': len(cases), 'results': method_rows})
    result['declared_historical_source_html_sha256'] = source_hash
    return result


def esc(value):
    return html.escape(str(value), quote=True)



# The observation layer is deliberately separate from the historical projection.
OBSERVATIONS_INPUT = 'research-platform/method-comparison/instant-pro-observations-20261111.json'
OBSERVATIONS_SHA256 = 'e0ad3cad68c57afdde9a409e3f7605a78a8e5ddc634d398f8816a869f36cae1d'
OBSERVATIONS_CONTENT_SHA256 = '579be3e915cb017592400be9becf08e58ac2e0d29d9b66bac48cf5406189bf67'
MAX_INPUT_BYTES = 65536
MAX_OUTPUT_BYTES = 256 * 1024
OBSERVATION_URLS = (
    'https://developer.zebra.com/content/zebra-tc26-scanner-does-not-scan-when-config-changed-code-xamarin',
    'https://techdocs.zebra.com/emdk-for-xamarin/7-0/tutorial/barcodeapitutorial/',
    'https://developer.zebra.com/forum/25681',
    'https://techdocs.zebra.com/datawedge/8-1/guide/about/',
)
OBSERVATION_IDENTITIES = (
    ('zebra-tc26-xamarin-20261111', 'ZF-13bfdb2fe504ac65', 'tc26-xamarin'),
    ('zebra-datawedge-8139-20261111', 'ZF-1b034c8f202807a0', 'datawedge-8139'),
)
# Independent signatures of all three complete inputs and four complete answers.
# These pins apply in the semantic validator, before whole-record closure.
TEXT_SIGNATURES = {
    'instant-presend': (2076, 'ba4c4d7d2037239aabef1c659df66354a0e605a7433f629e56696f6e3489c67d', 1),
    'shared-displayed-and-pro-presend': (2075, '41ae0f3ace2424131856a8ec9ee65ed37c8ebcb3b9b645b0628c30738f5efb37', 0),
    'shared-presend-and-displayed': (2117, '7faf7ad7b9c31582a62e323280b7e0a37e0f5132e96678871b55562eac9758a2', 0),
    'tc26-xamarin-instant': (6965, 'e84714b6d203c946f5898a9e8b3bc325fbf1f209f0d7aa5bde774b137491010f', 0),
    'tc26-xamarin-pro': (4378, 'a8a9f206fb294a8da957b0572f2c1855bb6b76cf6329c6d12d4dac41bd3b9c8c', 0),
    'datawedge-8139-instant': (7119, '26dae1304a6e846b973164a16f41270ce9fffe60cd9e705bee62687c21626b9f', 0),
    'datawedge-8139-pro': (3999, '4dbefc8c90413f92ca5c4571b2a45add58b6e86774044653c603ee152c9fe67a', 0),
}
INPUT_KINDS = {
    'instant-presend': 'FROZEN_FILE_AND_RECONSTRUCTED_EDITOR_TEXT',
    'shared-displayed-and-pro-presend': 'BOTH_DISPLAYED_USER_MESSAGES_AND_PRO_FROZEN_EDITOR_TEXT',
    'shared-presend-and-displayed': 'FROZEN_FILE_AND_BOTH_RECONSTRUCTED_EDITORS_AND_DISPLAYED_USER_MESSAGES',
}
CASE_STATUS = {
    'record': 'SAVED_DATED_OBSERVATION', 'local_text_integrity': 'VERIFIED',
    **dict.fromkeys(('backend_identity', 'network_payload_identity', 'context_isolation',
                    'tool_configuration_equivalence', 'hidden_tool_nonuse', 'official_source_exactness',
                    'remediation_effectiveness', 'causal_comparison', 'overall_ranking',
                    'future_generation_reproducibility'), 'NOT_ESTABLISHED'),
    **dict.fromkeys(('device_execution', 'randomized_or_repeated_trials', 'held_out_evaluation',
                    'numerical_scoring'), 'NOT_RUN'),
}


def object_fields(value, names):
    require(type(value) is dict and set(value) == set(names.split()), 'Unexpected object fields')


def literal(value, expected):
    require(type(value) is type(expected) and value == expected, 'Fixed value or type changed')


def bounded_text(value, maximum=500):
    # All reviewed editorial strings are <= 500 characters; raw text has its own pins.
    require(type(value) is str and 0 < len(value) <= maximum, 'Invalid or oversized text')
    require(not any(ord(c) < 32 and c not in '\n\t' for c in value), 'Control character in text')
    try:
        value.encode('utf-8')
    except UnicodeError as error:
        raise ValueError('Invalid UTF-8 text') from error


def text_fields(value, names):
    for name in names.split():
        bounded_text(value[name])


def array(value, count):
    require(type(value) is list and len(value) == count, 'Unexpected array size or type')


def text_array(value, count):
    array(value, count)
    for item in value:
        bounded_text(item)


def fixed_object(value, expected):
    require(type(value) is dict and set(value) == set(expected), 'Unexpected fixed object fields')
    for key, item in expected.items():
        literal(value[key], item)


def validate_fact(value, name, assurance):
    object_fields(value, 'name value assurance basis')
    text_fields(value, 'value basis')
    literal(value['name'], name)
    literal(value['assurance'], assurance)


def validate_text_record(value, identity, response=False):
    common = 'kind text utf8_bytes sha256 terminal_lf terminal_lf_count text_unchanged'
    object_fields(value, common + (' verification_status' if response else ' id label'))
    if response:
        literal(value['kind'], 'COMPLETE_FIRST_CAPTURED_RENDERED_CASE_RESPONSE')
        literal(value['verification_status'], 'UNVERIFIED_MODEL_OUTPUT_NOT_OFFICIAL_GUIDANCE')
    else:
        literal(value['id'], identity)
        literal(value['kind'], INPUT_KINDS[identity])
        bounded_text(value['label'])
    size, digest, lf_count = TEXT_SIGNATURES[identity]
    literal(value['utf8_bytes'], size)
    literal(value['sha256'], digest)
    literal(value['terminal_lf_count'], lf_count)
    literal(value['terminal_lf'], bool(lf_count))
    literal(value['text_unchanged'], True)
    bounded_text(value['text'], size)
    encoded = value['text'].encode('utf-8')
    require(len(encoded) == size and hashlib.sha256(encoded).hexdigest() == digest,
            'Complete text bytes changed')
    require(len(value['text']) - len(value['text'].rstrip('\n')) == lf_count,
            'Terminal LF count changed')


def validate_observations_semantics(data):
    """Validate nested meaning/types independently of the complete content fingerprint."""
    object_fields(data, 'schema_version id title observation_date status description counts overall_limits history_boundary privacy_boundary pairs')
    literal(data['schema_version'], 1)
    literal(data['id'], 'zebra-ui-mode-observations-2026-11-11')
    literal(data['observation_date'], '2026-11-11')
    literal(data['status'], 'SAVED_DATED_OBSERVATIONS')
    text_fields(data, 'title description')
    counts = data['counts']
    object_fields(counts, 'cases pairs retained_outputs excluded_earlier_partial_input_replies total_visible_replies_in_supplied_attempts total_service_generations count_limit')
    for key, expected in {'cases': 2, 'pairs': 2, 'retained_outputs': 4,
                          'excluded_earlier_partial_input_replies': 3,
                          'total_visible_replies_in_supplied_attempts': 7,
                          'total_service_generations': 'NOT_ESTABLISHED'}.items():
        literal(counts[key], expected)
    bounded_text(counts['count_limit'])
    text_array(data['overall_limits'], 9)
    history = data['history_boundary']
    object_fields(history, 'historical_evaluation status completed scored completed_increment scored_increment numerical_scoring device_execution randomized_or_repeated_trials held_out_evaluation rule')
    literal(history['historical_evaluation'], 'Frozen PR35 planned benchmark')
    for key in ('completed', 'scored', 'completed_increment', 'scored_increment'):
        literal(history[key], 0)
    for key in ('status', 'numerical_scoring', 'device_execution', 'randomized_or_repeated_trials', 'held_out_evaluation'):
        literal(history[key], 'NOT_RUN')
    bounded_text(history['rule'])
    privacy = data['privacy_boundary']
    object_fields(privacy, 'method excluded text_redactions input_and_response_text_unchanged review_limit public_verification_limit')
    text_fields(privacy, 'method review_limit public_verification_limit')
    text_array(privacy['excluded'], 6)
    array(privacy['text_redactions'], 0)
    literal(privacy['input_and_response_text_unchanged'], True)
    array(data['pairs'], 2)
    seen = set()
    for index, pair in enumerate(data['pairs']):
        object_fields(pair, 'id record_id slug title observation_date source_provenance protocol control_facts input_variants observations textual_differences exclusions errors limits status')
        for key, expected in zip(('id', 'record_id', 'slug'), OBSERVATION_IDENTITIES[index]):
            literal(pair[key], expected)
            require(expected not in seen, 'Duplicate case identity')
            seen.add(expected)
        literal(pair['observation_date'], '2026-11-11')
        bounded_text(pair['title'])
        source = pair['source_provenance']
        object_fields(source, 'question_url question_kind question_url_mapping official_document_url document_version context_observed_date context_kind capture_kind verification_limit version_limit')
        literal(source['question_url'], OBSERVATION_URLS[index * 2])
        literal(source['official_document_url'], OBSERVATION_URLS[index * 2 + 1])
        literal(source['question_kind'], 'PUBLIC_QUESTION_PARAPHRASE_NOT_VERIFIED_INCIDENT')
        literal(source['context_kind'], 'SOURCE_GROUNDED_PARAPHRASE_NOT_VERBATIM')
        literal(source['capture_kind'], 'WEB_CONNECTOR_TEXT_READ_NO_RAW_HTML_HASH')
        literal(source['context_observed_date'], '2026-11-09')
        literal(source['document_version'], ('EMDK for Xamarin 7.0', 'DataWedge 8.1')[index])
        text_fields(source, 'question_url_mapping verification_limit version_limit')
        protocol = pair['protocol']
        object_fields(protocol, 'order selection freeze planned_submission_scope input_control')
        array(protocol['order'], 2)
        literal(protocol['order'][0], 'Instant')
        literal(protocol['order'][1], 'Pro')
        text_fields(protocol, 'selection planned_submission_scope')
        validate_fact(protocol['freeze'], 'Protocol timing', 'SAVED_RECORD')
        literal(protocol['freeze']['value'], (
            'Prospective for Pro only, after the complete Instant output had been seen.',
            '2026-11-11T13:41:19.175653+00:00')[index])
        control = protocol['input_control']
        object_fields(control, 'pre_send_pair_identity displayed_pair_identity instant_pre_to_displayed_identity pro_pre_to_displayed_identity network_payload_identity explanation')
        pair_identity = ('FAILED_ONE_TERMINAL_LF_DIFFERENCE', 'VERIFIED_EXACT_BYTES')[index]
        for key in ('pre_send_pair_identity', 'instant_pre_to_displayed_identity'):
            literal(control[key], pair_identity)
        for key in ('displayed_pair_identity', 'pro_pre_to_displayed_identity'):
            literal(control[key], 'VERIFIED_EXACT_BYTES')
        literal(control['network_payload_identity'], 'NOT_ESTABLISHED')
        bounded_text(control['explanation'])
        array(pair['control_facts'], 7)
        for fact, (name, assurance) in zip(pair['control_facts'], (
            ('Visible conversation boundary', 'SAVED_CAPTURE'), ('Project context', 'SAVED_CAPTURE'),
            ('Tool instruction', 'EXACT_INPUT_TEXT'), ('Visible tool activity', 'SAVED_CAPTURE'),
            ('Backend and generation settings', 'NOT_ESTABLISHED'),
            ('Project settings', ('RECEIPT_REPORTED', 'SAVED_CAPTURE')[index]),
            ('Memory influence', 'NOT_ESTABLISHED'))):
            validate_fact(fact, name, assurance)
        input_ids = (('instant-presend', 'shared-displayed-and-pro-presend'),
                     ('shared-presend-and-displayed',))[index]
        array(pair['input_variants'], len(input_ids))
        for item, identity in zip(pair['input_variants'], input_ids):
            validate_text_record(item, identity)
        if index == 0:
            require(pair['input_variants'][0]['text'] == pair['input_variants'][1]['text'] + '\n',
                    'First-case LF relationship changed')
        array(pair['observations'], 2)
        for order, observation in enumerate(pair['observations'], 1):
            fields = 'id displayed_mode visible_mode_labels backend_model order pre_send_input_ref displayed_input_ref response capture_facts reported_activity'
            object_fields(observation, fields + (' recorded_times_utc' if index == 1 else ''))
            mode = ('Instant', 'Pro')[order - 1]
            identity = pair['slug'] + '-' + mode.lower()
            literal(observation['id'], identity)
            require(identity not in seen, 'Duplicate response identity')
            seen.add(identity)
            literal(observation['displayed_mode'], mode)
            literal(observation['backend_model'], 'UNKNOWN')
            literal(observation['order'], order)
            labels = {'before_send': 'Thinking effort\n' + mode, 'complete_capture': 'Thinking effort\n' + mode}
            if index == 0 and order == 1:
                labels['before_send'] = 'Instant'
            else:
                labels['selection'] = mode + (', 1' if order == 1 else ', 5') + ' of 5. Use Left and Right arrow keys to adjust power'
            fixed_object(observation['visible_mode_labels'], labels)
            literal(observation['pre_send_input_ref'], input_ids[0] if order == 1 else input_ids[-1])
            literal(observation['displayed_input_ref'], input_ids[-1])
            validate_text_record(observation['response'], identity, response=True)
            array(observation['capture_facts'], 3)
            for fact, name, assurance in zip(observation['capture_facts'],
                    ('Completed retained response', 'First-response boundary', 'Response export boundary'),
                    ('SAVED_CAPTURE', 'SAVED_CAPTURE', 'EXACT_BYTES')):
                validate_fact(fact, name, assurance)
            activity = observation['reported_activity']
            object_fields(activity, 'regenerations followup_prompts assurance limit')
            literal(activity['regenerations'], 0)
            literal(activity['followup_prompts'], 0)
            literal(activity['assurance'], 'RECEIPT_REPORTED')
            bounded_text(activity['limit'])
            if index == 1:
                times = (('2026-11-11T13:41:50.387Z', '2026-11-11T13:42:11.090Z', '2026-11-11T13:42:58.781Z'),
                         ('2026-11-11T13:44:21.882Z', '2026-11-11T13:44:38.495Z', '2026-11-11T13:47:10.154Z'))[order - 1]
                fixed_object(observation['recorded_times_utc'], dict(zip(
                    ('pre_send_at_utc', 'explicit_send_at_utc', 'complete_capture_at_utc'), times)))
        array(pair['textual_differences'], (7, 4)[index])
        for difference in pair['textual_differences']:
            object_fields(difference, 'topic observation')
            text_fields(difference, 'topic observation')
        array(pair['exclusions'], (1, 0)[index])
        for exclusion in pair['exclusions']:
            object_fields(exclusion, 'id reason retained_in_pair visible_partial_user_messages visible_assistant_replies assurance capture_evidence reported_mechanism mechanism_assurance selection_limit')
            for key, expected in {'id': 'earlier-partial-input-attempt',
                                  'reason': 'INCOMPLETE_CASE_INPUTS_PROTOCOL_DEVIATION',
                                  'retained_in_pair': False, 'visible_partial_user_messages': 3,
                                  'visible_assistant_replies': 3, 'assurance': 'SAVED_CAPTURE',
                                  'mechanism_assurance': 'RECEIPT_REPORTED'}.items():
                literal(exclusion[key], expected)
            text_fields(exclusion, 'capture_evidence reported_mechanism selection_limit')
        array(pair['errors'], (3, 1)[index])
        for error in pair['errors']:
            object_fields(error, 'scope description assurance independent_error_trace' + (' limit' if index == 1 else ''))
            literal(error['scope'], ('Pro collection process', 'Instant collection process')[index])
            literal(error['assurance'], 'RECEIPT_REPORTED')
            literal(error['independent_error_trace'], 'NOT_PROVIDED')
            text_fields(error, 'description' + (' limit' if index == 1 else ''))
        text_array(pair['limits'], (5, 8)[index])
        fixed_object(pair['status'], {**CASE_STATUS, 'pre_send_pair_byte_identity': pair_identity,
                                     'project_settings_capture': ('NOT_PROVIDED', 'SAVED_CAPTURE')[index]})


def validate_observations(data):
    validate_observations_semantics(data)
    canonical = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')
    require(hashlib.sha256(canonical).hexdigest() == OBSERVATIONS_CONTENT_SHA256,
            'Reviewed observation content changed')


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, 'Duplicate JSON object key')
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError('Nonfinite JSON constant: ' + value)


def read_observations(root=ROOT):
    raw = read_regular(fixed_path(root, OBSERVATIONS_INPUT), MAX_INPUT_BYTES)
    try:
        data = json.loads(raw.decode('utf-8'), object_pairs_hook=unique_object, parse_constant=reject_constant)
    except (UnicodeError, RecursionError) as error:
        raise ValueError('Invalid observation JSON/UTF-8') from error
    validate_observations(data)
    require(hashlib.sha256(raw).hexdigest() == OBSERVATIONS_SHA256, 'Reviewed observation file bytes changed')
    return raw, data


def render_fields(value):
    """Plain escaped metadata, never Markdown or automatically linked URLs."""
    if isinstance(value, dict):
        return '<dl class="evidence-fields">' + ''.join(
            f'<dt>{esc(key.replace("_", " "))}</dt><dd>{render_fields(item)}</dd>'
            for key, item in value.items()) + '</dl>'
    if isinstance(value, list):
        if not value:
            return '<p>None recorded.</p>'
        return '<ul>' + ''.join('<li>' + render_fields(item) + '</li>' for item in value) + '</ul>'
    return '<span class="metadata-text">' + esc(str(value).lower() if type(value) is bool else value) + '</span>'


def observation_link(url, label):
    if url in OBSERVATION_URLS:
        return f'<a href="{esc(url)}" rel="noreferrer">{esc(label)}</a>'
    return esc(label) + ': ' + esc(url)


def text_receipt(item):
    return ('<p class="text-receipt">UTF-8 bytes: ' + esc(item['utf8_bytes']) +
            ' · SHA-256: <code>' + esc(item['sha256']) + '</code> · Terminal LF: ' +
            esc(str(item['terminal_lf']).lower()) + ' · Terminal LF count: ' + esc(item['terminal_lf_count']) +
            ' · Text unchanged: ' + esc(str(item['text_unchanged']).lower()) + '</p>')


def render_observations(data):
    """Render supplied data only; disk reads and validation are explicit callers' work."""
    parts = [f'''<section id="model-observations-20261111" class="panel observation-overview"><p class="eyebrow">SAVED UI-MODE OBSERVATIONS / {esc(data['observation_date'])}</p><h2>{esc(data['title'])}</h2><p>{esc(data['description'])}</p>
<p class="observation-counts"><strong>{esc(data['counts']['cases'])} cases · {esc(data['counts']['retained_outputs'])} retained complete outputs · {esc(data['counts']['excluded_earlier_partial_input_replies'])} earlier partial-input replies excluded</strong></p>
<div class="caution"><p><strong>One output per displayed mode per case. Unverified model output, not official guidance or a tested fix.</strong> Instant and Pro are UI labels; backend identity is unknown. Fixed Instant-then-Pro order and existing-project memory prevent a controlled causal comparison.</p><p><strong>TC26:</strong> Instant pre-send input had one extra terminal LF, and the protocol was frozen after Instant. <strong>DataWedge:</strong> both 2,117-byte pre-send and displayed inputs match; the recorded protocol precedes both sends. Neither establishes network-payload identity or hidden-context/tool equivalence.</p><p><strong>Project settings:</strong> first-pair settings are RECEIPT_REPORTED; second-pair settings have SAVED_CAPTURE evidence. Device execution, repeated/randomized trials, held-out evaluation and scoring remain NOT_RUN. No winner is assigned.</p></div>
<p>{esc(data['counts']['count_limit'])}</p><p><a class="button" href="/method-analysis/observations.json">Download the fixed observation JSON</a></p><nav class="case-links" aria-label="Saved observation cases">''']
    for pair in data['pairs']:
        parts.append(f'<a href="#model-observation-{esc(pair["slug"])}">{esc(pair["title"])}</a>')
    parts.append('</nav><details><summary>Read overall evidence, historical and privacy boundaries</summary>')
    for label, field in (('All observation limits', 'overall_limits'), ('Frozen historical evaluation', 'history_boundary'),
                         ('Privacy and public verification', 'privacy_boundary')):
        parts.append('<h3>' + label + '</h3>' + render_fields(data[field]))
    parts.append('<h3>Dataset identity and status</h3>' + render_fields(
        {key: data[key] for key in ('schema_version', 'id', 'status', 'counts')}) + '</details></section>')
    for pair in data['pairs']:
        source = pair['source_provenance']
        parts.append(f'<section id="model-observation-{esc(pair["slug"])}" class="panel observation-case"><p class="eyebrow">SAVED CASE / {esc(pair["record_id"])}</p><h2>{esc(pair["title"])}</h2>')
        parts.append('<p class="source-links">' + observation_link(source['question_url'], 'Public question reference') +
                     ' · ' + observation_link(source['official_document_url'], source['document_version'] + ' reference') + '</p>')
        parts.append('<p><strong>Source and version boundary:</strong> ' + esc(source['version_limit']) + '</p><p>' + esc(source['verification_limit']) + '</p>')
        parts.append('<h3>Descriptive differences in these saved texts</h3><p>Editorial commentary below describes these outputs only; it is not an accuracy score or general model ranking.</p><ul class="textual-differences">')
        for difference in pair['textual_differences']:
            parts.append('<li><strong>' + esc(difference['topic']) + ':</strong> ' + esc(difference['observation']) + '</li>')
        parts.append('</ul><h3>Complete original inputs</h3><p>These are exact input variants, kept separate where one terminal line feed differs. Tabs, spacing and line endings are preserved.</p>')
        for item in pair['input_variants']:
            block_id = 'input-' + pair['slug'] + '-' + item['id']
            parts.append('<details class="raw-text"><summary>Original input: ' + esc(item['label']) + '</summary>' + text_receipt(item) +
                         '<p class="metadata-text">Input ID: ' + esc(item['id']) + ' · Kind: ' + esc(item['kind']) + '</p>' +
                         '<pre id="' + esc(block_id) + '"><code>' + esc(item['text']) + '</code></pre></details>')
        parts.append('<h3>Complete retained responses</h3><div class="response-grid">')
        for observation in pair['observations']:
            response = observation['response']
            parts.append('<article class="response-card"><h4>' + esc(observation['displayed_mode']) + ' · displayed UI mode</h4>' +
                         '<p><strong>One retained output · Backend: ' + esc(observation['backend_model']) + '</strong></p>' +
                         '<p>Unedited, unverified model output. Not official guidance, an answer key or a tested fix.</p>' +
                         '<details class="raw-text"><summary>Read the complete ' + esc(observation['displayed_mode']) + ' response</summary>' +
                         text_receipt(response) + '<pre id="response-' + esc(observation['id']) + '"><code>' + esc(response['text']) + '</code></pre></details>' +
                         '<details><summary>Inspect ' + esc(observation['displayed_mode']) + ' input references and capture evidence</summary>' +
                         render_fields({key: value for key, value in observation.items() if key != 'response'}) +
                         render_fields({key: value for key, value in response.items() if key != 'text'}) + '</details></article>')
        parts.append('</div><details class="case-evidence"><summary>Inspect this case’s protocol, controls, exclusions, reported errors and status</summary>')
        for label, field in (('Source provenance', 'source_provenance'), ('Protocol and byte identity', 'protocol'),
                             ('Control facts and assurance', 'control_facts'), ('Excluded activity', 'exclusions'),
                             ('Reported collection-process errors', 'errors'), ('Case limits', 'limits'), ('Case status', 'status')):
            parts.append('<h3>' + label + '</h3>' + render_fields(pair[field]))
        parts.append('<h3>Case identity</h3>' + render_fields({key: pair[key] for key in ('id', 'record_id', 'slug', 'observation_date')}) + '</details></section>')
    return ''.join(parts)

def render(data, observations=None):
    headings = ''.join(f'<th scope="col">{esc(m["label"])}</th>' for m in data['methods'])
    rows = []
    for i, case in enumerate(data['cases']):
        cells = []
        for method in data['methods']:
            rank = method['results'][i]['expected_rank_in_retained_top3']
            text = f'Rank {rank}' if rank else 'Not in top 3'
            cells.append(f'<td class="{"match" if rank == 1 else "miss"}">{text}</td>')
        rows.append(f'<tr><th scope="row"><a href="{esc(case["expected_url"])}" rel="noreferrer">{esc(case["question"])}</a><span>{esc(case["id"])}</span></th>{"".join(cells)}</tr>')
    counts = ''.join(f'<td>{m["top1_matches"]} / {m["case_count"]}</td>' for m in data['methods'])
    provenance = ''.join(f'<li><strong>{esc(m["label"])}</strong>: <time>{esc(m["historical_executed_at_utc"])}</time></li>' for m in data['methods'])
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Method analysis · Zebra research prototype</title><meta name="description" content="Saved UI-mode responses, historical retrieval comparisons and the remaining evaluation gap."><link rel="stylesheet" href="/method-analysis/style.css"></head>
<body><a class="skip" href="#analysis">Skip to analysis</a><header><a class="brand" href="/">Zebra research prototype<span>Independent student project · Not official Zebra support</span></a><nav aria-label="Project navigation"><a href="/documentation-proposals/#case-index">Documentation proposals</a><a href="/mobile-evidence/">Evidence reports</a></nav></header>
<main id="analysis"><section class="hero"><p class="eyebrow">OVERALL METHOD ANALYSIS / READ-ONLY</p><h1>What the evidence <br>can tell us.</h1><p class="lede">Two saved UI-mode observation pairs preserve complete inputs and responses. One small historical retrieval experiment is reproducible on its development examples. A reliable method for finding documentation gaps has not yet been established.</p><p class="date">Page updated <time datetime="2026-11-11">11 November 2026 (UTC)</time>. Historical retrieval results below were recorded on 18 October.</p></section>
<nav class="jump" aria-label="Analysis sections"><a href="#model-observations-20261111">Saved mode observations</a><a href="#comparison">Compare results</a><a href="#findings">Understand the trade-off</a><a href="#next">Next evaluation</a><a href="#provenance">Inspect provenance</a></nav>
{render_observations(observations) if observations is not None else ''}
<section class="panel" aria-labelledby="actual-pair"><p class="eyebrow">EARLIER / SEPARATE EXPLORATORY EVIDENCE</p><h2 id="actual-pair">Earlier TC75 context-pair observation</h2><p>An earlier TC75 question was submitted once without and once with curated official context. This is not a new Instant/Pro pair. Full inputs, retained outputs and pre-declared source checks are available. This single pair does not establish a controlled comparison, general superiority or a device fix.</p><p><a class="button" href="/method-comparison/tc75/">Inspect the exploratory response pair</a></p></section>
<section id="comparison" class="panel"><p class="eyebrow">01 / OBSERVED RETRIEVAL EVIDENCE</p><h2>The same three questions, three heuristics</h2><p>The target is the expected section of the DataWedge 15.0 FAQ. Each cell shows where that section appeared among the three retained results. It does not score an answer or a documentation gap.</p><div class="table-wrap" role="region" aria-label="Historical retrieval comparison; scroll horizontally on a narrow screen" tabindex="0"><table><caption>Historical development results · 3 distinct questions, not 9 independent questions</caption><thead><tr><th scope="col">Development question</th>{headings}</tr></thead><tbody>{''.join(rows)}<tr class="total"><th scope="row">Expected section ranked first</th>{counts}</tr></tbody></table></div><p class="caution"><strong>Used for tuning.</strong> The v1 and v2 changes followed inspection of earlier failures on these same questions. These counts cannot estimate performance on unseen questions or select a production method.</p></section>
<section id="findings" class="panel"><p class="eyebrow">02 / ANALYSIS</p><h2>An improvement can hide a regression</h2><div class="cards"><article><span class="step">v0 → v1</span><h3>NFC improves; reboot regresses</h3><p>Removing common words brings the NFC target into first place, but the reboot target drops to second. The total stays at two of three, hiding a change in which question fails.</p></article><article><span class="step">v1 → v2</span><h3>Title-aware scoring fits these examples</h3><p>Separating title and body terms, applying length normalization and a fixed 2:1 title weight puts all three expected sections first. That is a development result after tuning, not evidence of generalization.</p></article></div><div class="boundary"><h3>Retrieving a source is only one step</h3><p>A high lexical rank cannot establish whether a source answers the question, whether the version applies, whether the documentation is incomplete, or whether a proposed fix works. No LLM answer was generated in this experiment.</p></div></section>
<section id="next" class="panel"><p class="eyebrow">03 / REMAINING RESEARCH</p><h2>Evaluate the method before recommending it</h2><p>The dated observation layer above preserves four complete saved responses and their exact input variants; older records also retain exploratory excerpts. These records lack a controlled comparison with verified backend identity, context isolation and settings; they do not support ranking models. Controlled model execution and expert scoring remain <strong>NOT_RUN</strong>.</p><ol><li><strong>Freeze a new evaluation set.</strong> Select questions not used to tune these heuristics. Separate answered reference candidates from unanswered investigation cases, and preserve reported and unknown versions.</li><li><strong>Establish reference criteria independently.</strong> Review relevant official versions and forum evidence without treating a reply as ground truth. Flag conflicts and hardware-dependent claims for expert review.</li><li><strong>Freeze the comparison before execution.</strong> Hold model, provider, settings, system instruction and tools constant when comparing question-only against supplied official context. Keep reference labels and proposed revisions out of model inputs.</li><li><strong>Keep every outcome.</strong> Preserve raw responses, failures, exact inputs and available provenance. Score paired outputs against the same criteria; repeated generations are not additional independent questions.</li><li><strong>Report separate conclusions.</strong> Measure source support, version handling, uncertainty and actionable document feedback. Do not convert retrieval ranks or software test passes into gap-detection accuracy, verified fixes or customer acceptance.</li></ol><p class="caution">This section specifies pending evaluation work. It is not a completed experiment or a newly deployed model service.</p></section>
<section id="provenance" class="panel"><p class="eyebrow">04 / TRACEABILITY</p><h2>Inspect the evidence behind the page</h2><p>The historical report is generated from the existing three-question contract and three historical result files. Counts and ranks are recomputed from the stored result URLs. Its input hashes and JSON are unchanged. The separate dated observation JSON retains complete saved inputs, responses and text-integrity receipts; hashes establish local integrity, not service authenticity.</p><ul>{provenance}</ul><p>The recorded source HTML digest is a historical declaration. The page does not claim a fresh official-source capture or publish the complete FAQ cache.</p><p><a class="button" href="/method-analysis/evidence.json">Open the evidence JSON</a></p><p><a href="{SOURCE}" rel="noreferrer">Open the official versioned FAQ</a> · <a href="/documentation-proposals/#case-index">Review the separate documentation proposals</a></p></section></main>
<footer>Independent student research · Read-only evidence · No live models, database writes, forum posts or device execution.</footer></body></html>
'''


def outputs(root=ROOT):
    data = summarize(read_inputs(root))
    observation_raw, observations = read_observations(root)
    rendered = {
        'method-analysis.html': render(data, observations).encode('utf-8'),
        'method-analysis.json': (json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode('utf-8'),
        'method-observations.json': observation_raw,
    }
    for raw in rendered.values():
        raw.decode('utf-8')
        require(len(raw) <= MAX_OUTPUT_BYTES, 'Oversized generated output')
    return rendered


def build(root=ROOT, check=False):
    rendered = outputs(root)  # Validate all inputs and UTF-8 outputs before any write.
    destinations = {name: fixed_path(root, OUTPUT / name) for name in rendered}
    with open_directory(fixed_path(root, OUTPUT)) as directory_fd:
        # Inspect every leaf before staging any file, including later destinations.
        for name in destinations:
            preflight_destination(directory_fd, name)
        if check:
            for name in destinations:
                require(read_at(directory_fd, name, MAX_OUTPUT_BYTES) == rendered[name],
                        'Generated method report is stale')
            return
        staged = []
        try:
            for name, raw in rendered.items():
                staged.append((stage_output(directory_fd, name, raw), name))
            # Each replace is atomic. This is deliberately not a multi-file transaction:
            # a late replacement failure can leave a mixed tree, detected by --check.
            for temporary, name in staged:
                preflight_destination(directory_fd, name)
                os.replace(temporary, name, src_dir_fd=directory_fd, dst_dir_fd=directory_fd)
        finally:
            for temporary, _ in staged:
                try:
                    os.unlink(temporary, dir_fd=directory_fd)
                except FileNotFoundError:
                    pass


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    try:
        build(check=args.check)
    except (ValueError, KeyError, TypeError, OSError) as error:
        parser.exit(1, f'Method report rejected: {error}\n')
    print('Method report matches reviewed historical evidence and saved observations.')
