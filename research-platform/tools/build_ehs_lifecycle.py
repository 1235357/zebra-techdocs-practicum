"""Build one shared EHS editorial revision for two source-reviewed questions.

Offline and standard-library only. Question-only mode does not read or stat full
source evidence. The review is not a device, SDK, model or reader experiment.
"""
import argparse
import importlib.util
import os
from pathlib import Path
import re
import secrets

# Import fixed unchanged definitions, never their renderer or validator. These
# helpers perform bounded descriptor-relative I/O and do not read source inputs.
_HELPER_PATH = Path(__file__).with_name('build_android_integration.py')
_spec = importlib.util.spec_from_file_location('_ehs_lifecycle_helpers', _HELPER_PATH)
_helpers = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_helpers)
require = _helpers.require
fields = _helpers.fields
strings = _helpers.strings
digest = _helpers.digest
canonical = _helpers.canonical
context = _helpers.context
parent_directory = _helpers.parent_directory
read_at = _helpers.read_at
esc = _helpers.esc
paragraphs = _helpers.paragraphs

ROOT = Path(__file__).resolve().parents[2]
INPUT = Path('research-platform/documentation-proposals/ehs-lifecycle.json')
QUESTION_INPUT = Path('research-platform/documentation-proposals/ehs-lifecycle-questions.json')
OUTPUT = Path('research-platform/frontend/mobile-evidence')
INPUT_SHA256 = 'd33b4b88420a002c9751c7c92cdd21779eb5f772268c0720abe33e2d39b60cfb'
QUESTION_SHA256 = '3e3f214c14af76ab2e35ea3476a5c71591daa983fda3adb66197119f2f729329'
CONTENT_SHA256 = '365b869b3e82c7d9a68a336c6454b8fe304e392274372966ae2a049b3a41fab1'
QUESTION_CONTENT_SHA256 = '735cbe9c14f843b047cc975ca07e6d8ee6add363e3029301853d1f5e31d08a90'
COLLECTION = 'ehs-shared-configuration-lifecycle-20261111'
IDS = ('ZF-00924fd080651624', 'ZF-fbf5a630bfcb9f4f')
QUESTION_ANCHORS = ('question-user-mode-link', 'question-managed-reboot')
GROUP = 'EHS-CONFIG-INTENT-LIFECYCLE'
GROUP_ANCHOR = 'ehs-configuration-lifecycle'
SECTION_ANCHORS = ('before', 'after', 'insertions', 'checks', 'limits', 'sources')
ROUTE = '/documentation-proposals/ehs-lifecycle/'
LIMIT = 256 * 1024
COUNTS = {'original_questions': 2, 'shared_revision_groups': 1, 'insertion_points': 2,
          'canonical_note_blocks': 1, 'cross_reference_blocks': 1,
          'official_document_families': 2, 'official_section_receipts': 12,
          'device_runs': 0, 'model_runs': 0, 'reader_evaluations': 0,
          'official_document_edits': 0, 'confirmed_runtime_repairs': 0}
EHS = 'https://techdocs.zebra.com/ehs/2-8/guide/settings/'
EB = 'https://techdocs.zebra.com/enterprise-browser/1-8/guide/ehs/'
ALLOWED_URLS = frozenset((
    'https://developer.zebra.com/thread/32937',
    'https://developer.zebra.com/thread/34664',
    'https://github.com/1235357/zebra-public-site-archive/blob/0e3372ca06aa23b511c6e10e32cd0ec73b885b00/Zebra_Forum_Backup_2026-10-26/threads/resume-00122.html',
    'https://github.com/1235357/zebra-public-site-archive/blob/0e3372ca06aa23b511c6e10e32cd0ec73b885b00/Zebra_Forum_Backup_2026-10-26/threads/resume-00202.html',
    EHS, EB,
    *(EHS + '#' + anchor for anchor in ('configfilelocation', 'whathappensnow', 'applications', 'linkremoval', 'kiosk', 'kioskmodeenabled')),
    *(EB + '#' + anchor for anchor in ('prerequisites', 'androidplatformnotes', 'kioskmodetags', 'enablekioskmode', 'usermode', 'massdeployment')),
))


def decode(raw):
    require(type(raw) is bytes, 'Expected UTF-8 bytes')
    return _helpers.decode(raw.decode('utf-8', errors='strict'))


def reviewed_content(data, expected):
    try:
        actual = digest(canonical(data))
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError('Invalid JSON content') from exc
    require(actual == expected, 'Reviewed canonical content changed')


def indexed(items, key, count):
    require(type(items) is list and len(items) == count, 'Fixed item count changed')
    result = {}
    for item in items:
        require(type(item) is dict and type(item.get(key)) is str, 'Missing item identity')
        require(item[key] not in result, 'Duplicate item identity')
        result[item[key]] = item
    return result


def joined(ids, targets):
    strings(ids)
    require(len(ids) == len(set(ids)) and all(i in targets for i in ids), 'Unjoined or duplicate reference')


def valid_hash(value, length=64):
    require(type(value) is str and re.fullmatch('[0-9a-f]{' + str(length) + '}', value) is not None, 'Invalid receipt hash')


def bounded_int(value, minimum=0, maximum=8 * 1024 * 1024):
    require(type(value) is int and minimum <= value <= maximum, 'Invalid integer (booleans are not counts)')


def span_range(value, maximum, minimum=0):
    require(type(value) is list and len(value) == 2, 'Invalid receipt range')
    for number in value:
        bounded_int(number, minimum, maximum)
    require(value[0] < value[1], 'Empty or reversed receipt range')


def body_span(value, maximum):
    fields(value, 'utf8_byte_range_zero_based_half_open line_range_one_based_inclusive raw_sha256 normalized_text_sha256 normalized_text_chars closed')
    span_range(value['utf8_byte_range_zero_based_half_open'], maximum)
    # Inclusive line ranges may legitimately contain one line.
    lines = value['line_range_one_based_inclusive']
    require(type(lines) is list and len(lines) == 2, 'Invalid line range')
    for number in lines:
        bounded_int(number, 1)
    require(lines[0] <= lines[1], 'Reversed line range')
    valid_hash(value['raw_sha256'])
    valid_hash(value['normalized_text_sha256'])
    bounded_int(value['normalized_text_chars'], 1)
    require(value['closed'] is True, 'Unclosed source body')


def validate_urls(value):
    if type(value) is dict:
        for child in value.values():
            validate_urls(child)
    elif type(value) is list:
        for child in value:
            validate_urls(child)
    elif type(value) is str and value.startswith(('https://', 'http://')):
        require(value in ALLOWED_URLS, 'Unreviewed external URL')


def validate_questions(data):
    fields(data, 'schema_version collection_id data_role cases')
    reviewed_content(data, QUESTION_CONTENT_SHA256)
    require(type(data['schema_version']) is int and data['schema_version'] == 1, 'Invalid schema')
    require(data['collection_id'] == COLLECTION and data['data_role'] == 'QUESTION_ONLY_EXAMINED_NOT_HELD_OUT', 'Question role changed')
    questions = indexed(data['cases'], 'record_id', 2)
    require(tuple(questions) == IDS, 'Question identity/order changed')
    for question in questions.values():
        fields(question, 'record_id source_url question basis')
        strings(list(question.values()))
    validate_urls(data)


def validate_evidence(data):
    fields(data, 'schema_version collection_id title as_of_date_utc dataset_kind state scope counts publication_boundary question_input_sha256 questions official_sources shared_revision_groups question_to_revision_mapping future_diagnostic_checkpoints maintainer_questions applicability_limits verification_state receipt_normalization')
    # This independent pin closes all nested types, statuses, receipts and prose,
    # even when a caller locally repins only the outer raw-byte hash.
    reviewed_content(data, CONTENT_SHA256)
    require(type(data['schema_version']) is int and data['schema_version'] == 1, 'Invalid schema')
    require(data['collection_id'] == COLLECTION and data['as_of_date_utc'] == '2026-11-11', 'Identity/date changed')
    require(data['dataset_kind'] == 'SOURCE_REVIEWED_EDITORIAL_REVISION_CANDIDATE', 'Unsupported dataset role')
    require(data['state'] == 'EDITORIAL_PROPOSAL_NOT_OFFICIAL_EDIT', 'Unsupported official edit')
    fields(data['counts'], ' '.join(COUNTS))
    for value in data['counts'].values():
        bounded_int(value)
    require(data['counts'] == COUNTS, 'Count promotion')
    require(data['question_input_sha256'] == QUESTION_SHA256, 'Question binding changed')
    validate_urls(data)
    questions = indexed(data['questions'], 'record_id', 2)
    require(tuple(questions) == IDS, 'Question identity/order changed')
    all_reply_ids = set()
    for q in questions.values():
        fields(q, 'record_id title question question_basis reported_context author_followup_context other_reply_boundary provenance unknowns reply_receipts')
        context(q['reported_context'])
        strings(q['unknowns'])
        p = q['provenance']
        bounded_int(p['archive_member_bytes'], 1)
        valid_hash(p['archive_member_sha256'])
        valid_hash(p['archive_member_git_blob'], 40)
        require(p['archive_commit'] == '0e3372ca06aa23b511c6e10e32cd0ec73b885b00', 'Archive identity changed')
        require(p['absolute_post_date'] == 'UNKNOWN' and p['live_forum_refresh'] == 'NOT_ATTEMPTED_IN_THIS_BATCH', 'Unverified chronology')
        body_span(p['question_span'], p['archive_member_bytes'])
        for field in ('question_inline_images', 'reply_inline_images'):
            bounded_int(p['media'][field])
        require(p['media']['external_links_followed'] is False, 'Unreviewed attachment claim')
        receipts = indexed(q['reply_receipts'], 'source_fragment', 6 if q['record_id'] == IDS[0] else 2)
        require(not all_reply_ids.intersection(receipts), 'Duplicate reply receipt identity')
        all_reply_ids.update(receipts)
        for r in receipts.values():
            fields(r, 'source_fragment role body_span')
            body_span(r['body_span'], p['archive_member_bytes'])
        followups = indexed(q['author_followup_context'], 'source_fragment', 3 if q['record_id'] == IDS[0] else 0)
        for fid in followups:
            require(fid in receipts and receipts[fid]['role'] == 'ORIGINAL_AUTHOR_FOLLOWUP', 'Unjoined author follow-up')
        boundary = q['other_reply_boundary']
        joined(boundary['source_fragments'], receipts)
        require(all(receipts[r]['role'] == 'OTHER_PARTICIPANT' for r in boundary['source_fragments']), 'Reply attribution changed')
        require(boundary['used_as_official_authority'] is False, 'Reply promoted to official authority')
    sources = indexed(data['official_sources'], 'source_id', 2)
    require(tuple(sources) == ('ehs28-settings', 'eb18-ehs'), 'Source identity changed')
    receipts = {}
    for source in sources.values():
        require(type(source['http_status']) is int and source['http_status'] == 200, 'Invalid HTTP status')
        bounded_int(source['capture_bytes'], 1)
        valid_hash(source['capture_sha256'])
        require(source['installed_version_match'] == 'UNKNOWN' and source['historical_wording_at_question_date'] == 'NOT_ESTABLISHED', 'Unverified version/chronology claim')
        require(source['archived_document_warning_present'] is True, 'Archive warning changed')
        sections = indexed(source['sections'], 'receipt_id', 6)
        require(not receipts.keys() & sections.keys(), 'Duplicate section identity')
        for rid, section in sections.items():
            require(rid == source['source_id'] + '#' + section['url'].split('#')[-1], 'Unjoined source receipt')
            require(section['url'].startswith(source['url'] + '#'), 'Wrong section source')
            for prefix in ('section', 'heading'):
                span_range(section[prefix + '_utf8_byte_range_zero_based_half_open'], source['capture_bytes'])
                valid_hash(section[prefix + '_sha256'])
            if 'claim_support_subspan' in section:
                sub = section['claim_support_subspan']
                span_range(sub['utf8_byte_range_zero_based_half_open'], source['capture_bytes'])
                valid_hash(sub['sha256'])
        receipts.update(sections)
    require(len(receipts) == 12, 'Section receipt count changed')
    groups = indexed(data['shared_revision_groups'], 'group_id', 1)
    require(tuple(groups) == (GROUP,), 'Group identity changed')
    group = groups[GROUP]
    joined(group['question_ids'], questions)
    require(group['question_ids'] == list(IDS), 'Group must join both questions')
    for annotation in indexed(group['before'], 'id', 5).values():
        joined(annotation['receipt_ids'], receipts)
    note = group['proposed_note']
    require(note['status'] == 'PROPOSED_WORDING_NOT_OFFICIAL_DOCUMENTATION', 'Unsupported note status')
    checklist = indexed(note['checklist'], 'id', 6)
    require(tuple(checklist) == tuple('EHS-INTENT-' + str(i) for i in range(1, 7)), 'Checklist identity/order changed')
    for item in checklist.values():
        joined(item['receipt_ids'], receipts)
    insertions = indexed(group['insertions'], 'insertion_id', 2)
    require(tuple(insertions) == ('INSERT-EHS-CANONICAL', 'INSERT-EB-POINTER'), 'Insertion identity/order changed')
    for insertion in insertions.values():
        rid = insertion['source_receipt_id']
        require(rid in receipts and insertion['section_url'] == receipts[rid]['url'], 'Unjoined insertion')
        require(insertion['section_url'].split('#')[0] == insertion['document_url'], 'Wrong insertion document')
        require(insertion['application_state'] == 'PROPOSED_NOT_APPLIED', 'Unsupported application claim')
    first, second = insertions.values()
    require(first['content_ref'] == second['canonical_content_ref'] == 'shared_revision_groups[0].proposed_note', 'Duplicated or unjoined note')
    require(first['new_heading_anchor'] == 'NOT_ASSIGNED_AWAITING_MAINTAINER', 'Unsupported official anchor')
    require(second['proposed_link']['target_existing_section'] == first['section_url'], 'Unjoined cross-reference')
    mappings = indexed(data['question_to_revision_mapping'], 'record_id', 2)
    require(tuple(mappings) == IDS, 'Question mapping identity/order changed')
    for mapping in mappings.values():
        require(mapping['shared_revision_group_id'] in groups, 'Unjoined revision group')
        joined(mapping['primary_checklist_items'], checklist)
        joined(mapping['secondary_checklist_items'], checklist)
        require(not set(mapping['primary_checklist_items']) & set(mapping['secondary_checklist_items']), 'Ambiguous checklist mapping')
        require(mapping['answer_status'] == 'DOCUMENTATION_REVISION_CANDIDATE_ONLY', 'Unsupported answer claim')
    for checkpoint in indexed(data['future_diagnostic_checkpoints'], 'id', 8).values():
        joined(checkpoint['question_ids'], questions)
        require(checkpoint['execution'] == 'NOT_RUN', 'Unsupported check execution')
    for question in indexed(data['maintainer_questions'], 'id', 4).values():
        require(question['status'] == 'NOT_SENT', 'Unsupported communication claim')
    require(data['verification_state'] == {
        'source_byte_receipts': 'LOCALLY_RECHECKED', 'question_reply_boundaries': 'REVIEWED_FROM_CAPTURED_SPANS',
        'device_execution': 'NOT_RUN', 'model_execution': 'NOT_RUN', 'reader_evaluation': 'NOT_RUN',
        'official_edit': 'NOT_APPLIED', 'evaluation_admission': 'NOT_ADMITTED', 'confirmed_answer': 'NOT_ESTABLISHED'}, 'Unsupported verification claim')
    strings(data['applicability_limits'])


def read_pinned(root, path, expected, validator):
    with parent_directory(root, path) as (fd, name):
        raw = read_at(fd, name)
    require(digest(raw) == expected, 'Reviewed input digest mismatch')
    data = decode(raw)
    validator(data)
    return raw, data


def link(url, label):
    require(url in ALLOWED_URLS, 'URL not in exact allowlist')
    return '<a href="' + esc(url) + '" rel="noopener noreferrer external">' + esc(label) + '</a>'


def bullet_list(values):
    return '<ul class="missing-list">' + ''.join('<li>' + esc(value) + '</li>' for value in values) + '</ul>'


def render(data):
    """Escape content even on direct invocation; build validates the full input."""
    group = data['shared_revision_groups'][0]
    require(group['group_id'] == GROUP, 'Unreviewed group')
    sections_by_id = {s['receipt_id']: s for source in data['official_sources'] for s in source['sections']}
    def receipt_links(ids):
        return '<ul>' + ''.join('<li>' + link(sections_by_id[r]['url'], sections_by_id[r]['heading_identifier']) + '</li>' for r in ids) + '</ul>'
    cards = []
    for index, q in enumerate(data['questions']):
        require(q['record_id'] == IDS[index], 'Unreviewed question')
        anchor = QUESTION_ANCHORS[index]
        mapping = data['question_to_revision_mapping'][index]
        versions = ''.join('<div class="version-row"><dt>' + esc(v['label']) + '</dt><dd class="capture">' + esc(v['value']) + '<span>' + esc(v['basis']) + '</span></dd></div>' for v in q['reported_context'])
        followups = ''.join('<div class="document-card"><p class="eyebrow capture">' + esc(f['role']) + '</p><p class="record-id">' + esc(f['source_fragment']) + '</p>' + paragraphs([f['summary']]) + '</div>' for f in q['author_followup_context']) or '<p>No original-author follow-up is captured for this question.</p>'
        refs = ''.join('<p><strong>' + title + ':</strong> ' + ' · '.join('<a href="#' + esc(cid) + '">' + esc(cid) + '</a>' for cid in mapping[field]) + '</p>' for title, field in [('Primary checklist items', 'primary_checklist_items'), ('Secondary checklist items', 'secondary_checklist_items')])
        p = q['provenance']
        boundary = q['other_reply_boundary']
        body = '<p class="question-text">' + esc(q['question']) + '</p>' + paragraphs([q['question_basis']])
        body += '<h3>Reported context, not measured</h3><dl class="versions">' + versions + '</dl><h3>Separate author follow-ups</h3>' + followups
        body += '<h3>Other participants, not official authority</h3>' + paragraphs([boundary['summary']] + ([boundary['conditional_workaround_boundary']] if 'conditional_workaround_boundary' in boundary else []))
        body += '<h3>Still unknown</h3>' + bullet_list(q['unknowns'])
        body += '<h3>Mapping to the one shared revision</h3><p><a href="#' + GROUP_ANCHOR + '">Shared EHS configuration-lifecycle revision</a></p>' + refs + paragraphs([mapping['how_it_helps'], mapping['still_unknown']]) + '<p class="small capture">' + esc(mapping['answer_status']) + '</p>'
        body += '<p>' + link(p['source_url'], 'Original forum URL (not refreshed in this batch)') + ' · ' + link(p['archive_url'], 'Pinned public archive') + '</p>'
        cards.append('<article class="case question-card" id="' + anchor + '" aria-labelledby="title-' + anchor + '"><header class="case-header"><span class="case-number">0' + str(index + 1) + '</span><div><p class="eyebrow">DISTINCT ORIGINAL QUESTION</p><h2 id="title-' + anchor + '">' + esc(q['title']) + '</h2><p class="record-id">' + esc(q['record_id']) + '</p></div></header><div class="case-section">' + body + '</div></article>')
    sections = []
    def section(suffix, title, content):
        require(suffix in SECTION_ANCHORS, 'Unreviewed anchor')
        sid = 'ehs-lifecycle-' + suffix
        sections.append('<section class="case-section" id="' + sid + '" aria-labelledby="heading-' + sid + '"><div class="section-title"><h3 id="heading-' + sid + '">' + esc(title) + '</h3></div>' + content + '</section>')
    before = ''.join('<div class="document-card"><p class="eyebrow">EXISTING GUIDE: ORIGINAL PARAPHRASE</p>' + paragraphs([a['annotation']]) + receipt_links(a['receipt_ids']) + '</div>' for a in group['before'])
    section('before', 'Before: existing guidance and the editorial gap', paragraphs([group['need'], group['editorial_diagnosis']]) + '<div class="case-list">' + before + '</div>')
    note = group['proposed_note']
    checklist = ''.join('<li class="document-card" id="' + esc(item['id']) + '"><h4>' + esc(item['label']) + '</h4>' + paragraphs([item['text']]) + '<p class="small capture">' + esc(item['kind']) + '</p>' + receipt_links(item['receipt_ids']) + '</li>' for item in note['checklist'])
    section('after', 'After: one proposed shared note', '<div class="resolution"><p class="eyebrow">PROPOSED WORDING · NOT_APPLIED</p><h4>' + esc(note['title']) + '</h4>' + paragraphs([note['lead']]) + '<ol class="case-list">' + checklist + '</ol></div>' + paragraphs([group['rationale']]))
    insertion_cards = []
    for index, insertion in enumerate(group['insertions']):
        content = '<p class="eyebrow capture">' + esc(insertion['kind']) + ' · ' + esc(insertion['application_state']) + '</p><h4>' + link(insertion['section_url'], 'Existing official insertion section') + '</h4>' + paragraphs([insertion['position']])
        if index == 0:
            content += '<p><a href="#ehs-lifecycle-after">Use the one proposed shared note above</a></p><p class="record-id">New official heading anchor: ' + esc(insertion['new_heading_anchor']) + '</p>'
        else:
            content += paragraphs([insertion['proposed_text']]) + '<p><a href="#ehs-lifecycle-after">' + esc(insertion['proposed_link']['label']) + ' (local proposed wording)</a></p><p>' + link(insertion['proposed_link']['target_existing_section'], 'Existing official Link Removal section (proposal not applied)') + '</p>' + paragraphs([insertion['proposed_link']['target_state']])
        insertion_cards.append('<div class="document-card" id="' + esc(insertion['insertion_id']) + '">' + content + '</div>')
    section('insertions', 'Two insertion points, one checklist', '<div class="case-list">' + ''.join(insertion_cards) + '</div>')
    checks = ''.join('<div class="document-card" id="' + esc(c['id']) + '"><p class="eyebrow">PROPOSED CHECK · ' + esc(c['execution']) + '</p><h4>' + esc(c['condition']) + '</h4><p><strong>Next check:</strong> ' + esc(c['next_check']) + '</p><p><strong>Evidence needed:</strong> ' + esc(c['evidence_needed']) + '</p><p class="record-id">Question IDs: ' + esc(', '.join(c['question_ids'])) + '</p></div>' for c in data['future_diagnostic_checkpoints'])
    section('checks', 'Checks: proposed, not run', '<p>These are proposed diagnostics and a proposed reader evaluation, not measured learning outcomes or verified repairs.</p><div class="case-list">' + checks + '</div>')
    maintainer = ''.join('<li id="' + esc(q['id']) + '"><p><strong>' + esc(q['status']) + ' · ' + esc(q['recipient_role']) + '</strong></p>' + paragraphs([q['question']]) + '</li>' for q in data['maintainer_questions'])
    status = '<dl class="case-status">' + ''.join('<div><dt>' + esc(key.replace('_', ' ')) + '</dt><dd class="capture">' + esc(value) + '</dd></div>' for key, value in data['verification_state'].items()) + '</dl>'
    section('limits', 'Limits and unsent maintainer questions', bullet_list(data['applicability_limits']) + '<h4>Future maintainer questions: NOT_SENT</h4><ul class="missing-list">' + maintainer + '</ul>' + status)
    sources = []
    for source in data['official_sources']:
        receipt_cards = []
        for receipt in source['sections']:
            content = '<h5>' + link(receipt['url'], receipt['heading_identifier']) + '</h5><p class="record-id">Section SHA-256: ' + esc(receipt['section_sha256']) + '</p>' + paragraphs([receipt['range_semantics']])
            if 'claim_support_subspan' in receipt:
                content += paragraphs([receipt['claim_support_subspan']['purpose']])
            if 'excluded_content' in receipt:
                content += paragraphs([receipt['excluded_content']])
            receipt_cards.append('<li>' + content + '</li>')
        sources.append('<div class="document-card"><h4>' + link(source['url'], source['document_family']) + '</h4><p>Archived documentation warning present. Installed-version match: UNKNOWN. Historical wording at the question date: NOT_ESTABLISHED.</p><p class="small capture">Captured ' + esc(source['captured_on_date_utc']) + ' (UTC) · HTTP 200 · ' + str(source['capture_bytes']) + ' bytes</p><p class="record-id">Capture SHA-256: ' + esc(source['capture_sha256']) + '</p><ul>' + ''.join(receipt_cards) + '</ul></div>')
    for q in data['questions']:
        p = q['provenance']
        receipt = p['question_span']
        sources.append('<div class="document-card"><h4>' + esc(q['record_id']) + ': archive and question receipt</h4><p>' + link(p['archive_url'], 'Pinned archive member') + '</p><p class="record-id">Archive member SHA-256: ' + esc(p['archive_member_sha256']) + '</p><p class="record-id">Original question raw-span SHA-256: ' + esc(receipt['raw_sha256']) + '</p><p class="small capture">' + str(p['archive_member_bytes']) + ' archive-member bytes. Absolute post date: UNKNOWN. Live forum refresh: NOT_ATTEMPTED_IN_THIS_BATCH.</p>' + paragraphs([p['question_span_scope'], p['missing_configuration_boundary'], p['media']['external_link_boundary'], p['media']['configuration_completeness']]) + '<p>Captured question/reply body inline images: ' + str(p['media']['question_inline_images']) + '/' + str(p['media']['reply_inline_images']) + '. External links followed: no.</p></div>')
    section('sources', 'Sources, section receipts and traceability', '<div class="case-list">' + ''.join(sources) + '</div>' + paragraphs([data['receipt_normalization']]) + '<p>Complete machine-readable span and reply receipts are retained in the evidence JSON. Raw capture bodies are not published here. Hash correspondence does not establish runtime correctness, licensing or maintainer approval.</p>')
    nav = ' · '.join('<a href="#ehs-lifecycle-' + suffix + '">' + label + '</a>' for suffix, label in zip(SECTION_ANCHORS, ('Before', 'Proposed note', 'Two insertion points', 'Checks', 'Limits', 'Sources')))
    shared = '<article class="case shared-revision-group" id="' + GROUP_ANCHOR + '" aria-labelledby="title-' + GROUP_ANCHOR + '"><header class="case-header"><span class="case-number">01</span><div><p class="eyebrow">ONE SHARED EDITORIAL REVISION GROUP</p><h2 id="title-' + GROUP_ANCHOR + '">EHS configuration intent and lifecycle</h2><p class="record-id">' + GROUP + '</p></div></header><nav class="case-footer" aria-label="Shared revision sections">' + nav + '</nav>' + ''.join(sections) + '</article>'
    index_links = ''.join('<li><a href="#' + anchor + '"><span class="nav-number">0' + str(i + 1) + '</span>' + esc(q['title']) + '</a></li>' for i, (q, anchor) in enumerate(zip(data['questions'], QUESTION_ANCHORS)))
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>{esc(data['title'])} · Zebra research prototype</title><link rel="stylesheet" href="/mobile-evidence/style.css"></head>
<body><a class="skip-link" href="#case-index">Skip to review index</a><header class="site-header"><a class="brand" href="/">Zebra research prototype</a><a class="small capture" href="/batch-review/">Archive planning groups</a></header><main>
<section class="hero"><div><p class="eyebrow">TWO QUESTIONS · ONE SHARED REVISION · 11 NOV 2026 (UTC)</p><h1>EHS configuration intent and lifecycle</h1><p class="hero-description">Keep User Mode visibility, kiosk selection, configuration application and reboot startup separate. Two source-reviewed questions map to one proposed checklist, placed once with one cross-reference.</p></div><aside class="boundary-card"><p class="eyebrow">READ-ONLY EDITORIAL REVIEW</p><h2>Proposed wording, not verified repairs</h2><p>2 original questions · 1 shared revision group · 2 insertion points · 0 verified runtime repairs · 0 device, model or reader runs. Official documentation remains unchanged.</p><p>EHS 2.8 and EB 1.8 are archived reference families, not proven installed versions. The second question's XML structure is unavailable.</p></aside></section>
<div class="report-layout"><nav class="case-index" id="case-index" aria-label="EHS questions and shared revision"><p class="eyebrow">QUESTIONS → ONE SHARED REVISION</p><h2>Review the evidence</h2><ol>{index_links}<li><a href="#{GROUP_ANCHOR}">Shared revision group</a></li></ol><div class="index-secondary"><a href="{ROUTE}evidence.json">Full evidence and proposed wording JSON</a><a href="{ROUTE}question-only.json">Original-question-only JSON</a><a href="/documentation-proposals/device-readiness/">Earlier device-readiness collection</a><a href="/batch-review/">143-group planning snapshot</a></div><p class="index-note">The dated 143-group / 2,854-record planning snapshot is unchanged, not a live progress total.</p></nav><div class="case-list">{''.join(cards)}{shared}</div></div>
<section class="boundaries"><div><p class="eyebrow">PUBLICATION AND EVALUATION BOUNDARY</p><h2>What this revision establishes</h2></div><div>{paragraphs([data['scope'], data['publication_boundary']])}<p>The existing 13 cases and frozen evaluation data are unchanged. Question-only content is examined, not held out and not admitted to evaluation. This is a bounded EGM-derived review adaptation, not full corpus adoption or an official EGM gate. Learning-oriented checks are proposed, not measured outcomes. SDK, physical-device, model, reader, screen-reader and broad-browser testing remain NOT_RUN.</p></div></section></main><footer class="site-footer"><p>Independent research proposal, not official Zebra support. No client or maintainer communication, official document edit or confirmed repair.</p></footer></body></html>
'''


def build(root=ROOT, check=False, questions_only=False):
    try:
        qraw, questions = read_pinned(root, QUESTION_INPUT, QUESTION_SHA256, validate_questions)
        generated = {'ehs-lifecycle-questions.json': qraw}
        if not questions_only:
            raw, data = read_pinned(root, INPUT, INPUT_SHA256, validate_evidence)
            projection = [{'record_id': q['record_id'], 'source_url': q['provenance']['source_url'], 'question': q['question'], 'basis': q['question_basis']} for q in data['questions']]
            require(projection == questions['cases'] and data['question_input_sha256'] == digest(qraw), 'Question/evidence mismatch')
            generated.update({'ehs-lifecycle.json': raw, 'ehs-lifecycle.html': render(data).encode('utf-8')})
        for content in generated.values():
            require(len(content) <= LIMIT and content.endswith(b'\n'), 'Invalid generated output')
            content.decode('utf-8', errors='strict')
        # Check ALL fixed destinations before replacing any file. Directory
        # creation is allowed, but an unsafe later leaf leaves prior bytes intact.
        for name in generated:
            with parent_directory(root, OUTPUT / name, create=not check) as (fd, leaf):
                try:
                    current = read_at(fd, leaf)
                except FileNotFoundError:
                    require(not check, 'Generated output missing or stale')
                else:
                    if check:
                        require(current == generated[name], 'Generated output missing or stale')
        if not check:
            for name, content in generated.items():
                with parent_directory(root, OUTPUT / name, create=True) as (fd, leaf):
                    temporary = '.' + leaf + '.tmp-' + secrets.token_hex(12)
                    created = False
                    try:
                        file_fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o644, dir_fd=fd)
                        created = True
                        with os.fdopen(file_fd, 'wb') as stream:
                            stream.write(content)
                            stream.flush()
                            os.fsync(stream.fileno())
                        os.replace(temporary, leaf, src_dir_fd=fd, dst_dir_fd=fd)
                        created = False
                        require(read_at(fd, leaf) == content, 'Output readback failed')
                    finally:
                        if created:
                            os.unlink(temporary, dir_fd=fd)
        return tuple(generated)
    except OSError as exc:
        raise ValueError('Missing, unsafe or unavailable fixed file path') from exc


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--questions-only', action='store_true')
    args = parser.parse_args()
    print('\n'.join(build(args.root, args.check, args.questions_only)))
