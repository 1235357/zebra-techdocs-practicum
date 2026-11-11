"""Build one fixed, read-only editorial proposal. No network or SDK execution."""
import argparse
import hashlib
import html
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
INPUT = Path('research-platform/documentation-proposals/enterprise-browser-listener.json')
OUTPUT = Path('research-platform/frontend/mobile-evidence')
INPUT_SHA256 = 'bcc49ac4588303c05f3ccb9b0da90f1a7ad77c13b055d69a0fec8aba6148a4f2'
CONTENT_SHA256 = 'e0cc5031dfa2e8360315563bb0599eab200cda754630202448ce0229cdf223b2'
CASE_ID = 'ZF-1e2c193d04ab75cb'
ROUTE = '/documentation-proposals/enterprise-browser-listener/'
SOURCE_URLS = {
    'EB-API': 'https://techdocs.zebra.com/enterprise-browser/3-0/api/intent/',
    'EB-CONFIG': 'https://techdocs.zebra.com/enterprise-browser/3-0/guide/configreference/',
    'DW-OUTPUT': 'https://techdocs.zebra.com/datawedge/8-2/guide/output/intent/',
}
FRAGMENTS = {'EB-API': 'startlistening', 'EB-CONFIG': 'enablereceiver', 'DW-OUTPUT': 'intentoutputsetup'}
SOURCE_HASHES = ('57306bb4de87505f79e62c0ffa1300eb937f30a794721474a3c72c1c30f0c589', '773fc37a660a340b6425c4a6d65f1190849779f2321572ded5a937f8100620ad', '533e3b652c19ce666a4b5d390a04896bf87c2ef720a080e5d2f63f5fb8ee842f')
SOURCE_BYTES = (39309, 227064, 40561)
FORUM = 'https://developer.zebra.com/content/datawedge-listener-not-reacting'
ARCHIVE = 'https://github.com/1235357/zebra-public-site-archive/blob/0e3372ca06aa23b511c6e10e32cd0ec73b885b00/Zebra_Forum_Backup_2026-10-26/threads/00458.html'
ALLOWED_URLS = frozenset([FORUM, ARCHIVE, *SOURCE_URLS.values(), *(SOURCE_URLS[k] + '#' + v for k, v in FRAGMENTS.items()), SOURCE_URLS['EB-API'] + '#registeringintentreceiver'])


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fixed_path(root, relative):
    relative = Path(relative)
    require(not relative.is_absolute() and '..' not in relative.parts, 'Invalid fixed path')
    root = Path(root).absolute()
    for part in (*reversed(root.parents), root):
        require(not part.is_symlink(), 'Symlink root component')
    target = root
    for part in relative.parts:
        target /= part
        require(not target.is_symlink(), 'Symlink path component')
    return target


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, 'Duplicate JSON key')
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError('Non-finite JSON value')


def canonical(data):
    return json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def read_input(root=ROOT):
    path = fixed_path(root, INPUT)
    require(path.is_file() and path.stat().st_size <= 32 * 1024, 'Missing or oversized input')
    raw = path.read_bytes()
    require(hashlib.sha256(raw).hexdigest() == INPUT_SHA256, 'Reviewed input digest mismatch')
    data = json.loads(raw, object_pairs_hook=unique_object, parse_constant=reject_constant)
    validate(data)
    return data


def fields(value, expected):
    require(type(value) is dict and set(value) == set(expected.split()), 'Unexpected fields')


def validate(data):
    fields(data, 'schema_version case_id updated_date_utc title subtitle question_summary reported_context context_basis provenance status sources annotations proposal diagnostic_stages limits')
    require(type(data['schema_version']) is int and data['schema_version'] == 1, 'Invalid schema')
    require(data['case_id'] == CASE_ID and data['updated_date_utc'] == '2026-11-11', 'Case or date changed')
    require(data['context_basis'] == 'AUTHOR_REPORTED_NOT_DEVICE_VERIFIED', 'Unsupported context promotion')
    require(data['reported_context'] == {'Device': 'MC930B', 'Enterprise Browser': '3.0.6.0', 'DataWedge': '8.2.48', 'Android': '8.1.0', 'Chrome': '118.0.5993.80'}, 'Reported context changed')
    status = data['status']
    fields(status, 'dataset_admitted model_input root_cause_verified model_run device_run reader_evaluation sdk_execution official_documentation_edit zebra_approval')
    require(all(status[k] is False for k in ('dataset_admitted', 'model_input', 'root_cause_verified')), 'Unsupported admission or cause')
    require(all(status[k] == 'NOT_RUN' for k in ('model_run', 'device_run', 'reader_evaluation', 'sdk_execution')), 'Unsupported run status')
    require(status['official_documentation_edit'] == 'NOT_APPLIED' and status['zebra_approval'] == 'NONE', 'Unsupported approval')
    provenance = data['provenance']
    fields(provenance, 'question_origin original_url archive_url archive_commit archive_member_git_blob question_selection_sha256 checked_date_utc live_forum_status note')
    require(provenance['original_url'] == FORUM and provenance['archive_url'] == ARCHIVE, 'Source binding changed')
    require(provenance['question_origin'] == 'EXISTING_PUBLIC_ARCHIVE_CHECKED' and provenance['live_forum_status'] == 'FETCH_403_NOT_VERIFIED', 'Unsupported live verification')
    require(provenance['archive_commit'] == '0e3372ca06aa23b511c6e10e32cd0ec73b885b00' and provenance['archive_member_git_blob'] == '280eaa63ba5869fba06d233157633947dc02e897' and provenance['question_selection_sha256'] == '143a0ac8dfda756d8f82fab61aebfe779b3bfe4f9bbfa40bcaca3435f6bbc9c9', 'Archive provenance changed')
    require(type(data['sources']) is list and len(data['sources']) == 3, 'Invalid sources')
    require([s['id'] for s in data['sources']] == list(SOURCE_URLS), 'Source identity/order changed')
    for index, source in enumerate(data['sources']):
        fields(source, 'id title url version sections retrieved_at_utc http_status capture_sha256 capture_bytes capture_scope historical_revision_verified exact_installed_patch_verified')
        require(source['url'] == SOURCE_URLS[source['id']], 'Official source URL changed')
        require(source['version'] == ('Enterprise Browser 3.0', 'Enterprise Browser 3.0', 'DataWedge 8.2')[index], 'Document/installed version conflation')
        require(type(source['http_status']) is int and source['http_status'] == 200, 'Invalid capture status')
        require(type(source['capture_bytes']) is int and source['capture_bytes'] == SOURCE_BYTES[index] and source['capture_sha256'] == SOURCE_HASHES[index], 'Capture binding changed')
        require(re.fullmatch(r'2026-11-11T07:59:40\.\d{6}\+00:00', source['retrieved_at_utc']) is not None, 'Invalid capture time')
        require(source['capture_scope'] == 'FULL_HTTP_RESPONSE_BYTES_NOT_REPUBLISHED' and source['historical_revision_verified'] is False and source['exact_installed_patch_verified'] is False, 'Unsupported evidence scope')
    require(type(data['annotations']) is list and len(data['annotations']) == 3, 'Invalid annotations')
    counts = {}
    for index, note in enumerate(data['annotations']):
        fields(note, 'source_id fragment location quote note')
        require(note['source_id'] == list(SOURCE_URLS)[index] and note['fragment'] == FRAGMENTS[note['source_id']], 'Annotation source join changed')
        page = SOURCE_URLS[note['source_id']]
        counts[page] = counts.get(page, 0) + len(note['quote'].split())
        require(counts[page] <= 25, 'Canonical-page quote budget exceeded')
        require(note['quote'] == ('EB.Intent.startListening()', '0 - Disabled (default)', 'Broadcast Intent')[index], 'Quote changed')
    proposal = data['proposal']
    fields(proposal, 'source_id fragment placement signature heading paragraphs')
    require(proposal['source_id'] == 'EB-API' and proposal['fragment'] == 'startlistening' and proposal['signature'] == 'EB.Intent.startListening(callback)', 'Proposal target changed')
    require(type(proposal['paragraphs']) is list and len(proposal['paragraphs']) == 4, 'Invalid proposal paragraphs')
    require(type(data['diagnostic_stages']) is list and [x['id'] for x in data['diagnostic_stages']] == ['call', 'delivery', 'payload'], 'Diagnostic stages changed')
    for stage in data['diagnostic_stages']:
        fields(stage, 'id title observation next_check limit')
    require(type(data['limits']) is list and len(data['limits']) == 3, 'Invalid limits')
    require(hashlib.sha256(canonical(data)).hexdigest() == CONTENT_SHA256, 'Reviewed editorial content changed')


def esc(value):
    return html.escape(str(value), quote=True)


def link(url, title):
    require(url in ALLOWED_URLS, 'URL not in exact allowlist')
    return f'<a href="{esc(url)}" rel="noopener noreferrer external">{esc(title)}</a>'


def paragraphs(values):
    return ''.join(f'<p>{esc(x)}</p>' for x in values)


def render(data):
    """Escape reviewed text at the rendering boundary; callers validate first."""
    sources = {x['id']: x for x in data['sources']}
    def source(sid, fragment=None):
        item = sources[sid]
        return link(item['url'] + ('#' + fragment if fragment else ''), item['title'])
    sections = []
    def section(sid, title, content):
        sections.append(f'<section class="case-section" id="{sid}" aria-labelledby="heading-{sid}"><div class="section-title"><h2 id="heading-{sid}">{esc(title)}</h2></div>{content}</section>')
    context = ''.join(f'<div class="version-row"><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>' for k, v in data['reported_context'].items())
    section('reported', 'Reported problem and versions', paragraphs([data['question_summary']]) + '<h3 class="version-heading">Author-reported, not device-verified</h3><dl class="versions">' + context + '</dl>' + paragraphs([data['provenance']['note']]) + '<p>' + link(FORUM, 'Original forum URL (current content unverified)') + ' · ' + link(ARCHIVE, 'Checked public archive copy') + '</p>')
    notes = ''
    for note in data['annotations']:
        notes += '<div class="document-card"><p class="eyebrow">OFFICIAL EXCERPT</p><h3>' + source(note['source_id'], note['fragment']) + '</h3><p class="small">' + esc(sources[note['source_id']]['version'] + ' · ' + note['location']) + '</p><blockquote><p>' + esc(note['quote']) + '</p></blockquote><div class="report-interpretation"><h4>Editorial annotation</h4><p>' + esc(note['note']) + '</p></div></div>'
    section('before', 'Before: the existing documentation', '<div class="case-list">' + notes + '</div>')
    proposal = data['proposal']
    section('after', 'After: proposed reference wording', '<p><strong>Suggested placement:</strong> ' + esc(proposal['placement']) + '</p><p>' + source('EB-API', 'startlistening') + ' · ' + link(SOURCE_URLS['EB-API'] + '#registeringintentreceiver', 'Existing receiver-registration remark') + '</p><div class="resolution"><h3>Proposed signature</h3><p class="record-id"><code>' + esc(proposal['signature']) + '</code></p></div><h3 class="version-heading">' + esc(proposal['heading']) + '</h3>' + paragraphs(proposal['paragraphs']))
    steps = ''
    for stage in data['diagnostic_stages']:
        steps += '<div class="document-card"><h3>' + esc(stage['title']) + '</h3><p><strong>Reported observation:</strong> ' + esc(stage['observation']) + '</p><p><strong>Next check:</strong> ' + esc(stage['next_check']) + '</p><p class="small">' + esc(stage['limit']) + '</p></div>'
    section('diagnosis', 'Three distinct checkpoints', '<div class="case-list">' + steps + '</div>')
    status = ''.join('<div><dt>' + esc(label) + '</dt><dd>' + esc(data['status'][key]) + '</dd></div>' for key, label in [('device_run', 'Device execution'), ('sdk_execution', 'SDK execution'), ('model_run', 'Model evaluation'), ('reader_evaluation', 'Reader evaluation'), ('official_documentation_edit', 'Official edit'), ('zebra_approval', 'Zebra approval')])
    section('limits', 'What remains unverified', paragraphs(data['limits']) + '<dl class="case-status">' + status + '</dl>')
    cards = ''
    for item in data['sources']:
        cards += '<div class="document-card"><h3>' + source(item['id']) + '</h3><p>' + esc(item['version']) + '</p><p class="small">' + esc(item['sections']) + '</p><p class="small">Retrieved <time datetime="' + esc(item['retrieved_at_utc']) + '">' + esc(item['retrieved_at_utc']) + '</time> · HTTP 200</p><p class="record-id">Capture SHA-256: ' + esc(item['capture_sha256']) + '</p></div>'
    section('sources', 'Sources and traceability', '<div class="case-list">' + cards + '</div>' + '<p><a href="' + ROUTE + 'evidence.json">Open the reviewed evidence JSON</a></p><p class="small">Hashes identify the captured bytes, not an immutable official revision or technical acceptance. Complete source captures are not republished.</p>')
    nav = ''.join(f'<li><a href="#{sid}">{title}</a></li>' for sid, title in [('reported', 'Reported context'), ('before', 'Original excerpts'), ('after', 'Proposed wording'), ('diagnosis', 'Diagnostic checkpoints'), ('limits', 'Unverified work'), ('sources', 'Source evidence')])
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>{esc(data['title'])} · Zebra research prototype</title><link rel="stylesheet" href="/mobile-evidence/style.css"></head>
<body><a class="skip-link" href="#proposal">Skip to proposal</a><header class="site-header"><a class="brand" href="/">Zebra research prototype</a><a class="small" href="/documentation-proposals/#case-index">All documentation proposals</a></header>
<main><section class="hero"><div><p class="eyebrow">NEW EDITORIAL CASE / <time datetime="2026-11-11">11 NOV 2026 (UTC)</time></p><h1>{esc(data['title'])}</h1><p class="hero-description">{esc(data['subtitle'])}</p><p class="record-id">{CASE_ID}</p></div><aside class="boundary-card"><p class="eyebrow">READ-ONLY PROPOSAL</p><h2>Evidence for a clearer diagnostic path</h2><p>Original excerpts, proposed wording and checks remain separate. No root cause, device repair or exact patch compatibility has been established.</p><p>The frozen dataset and existing seven proposal articles are unchanged. This page adds an independently linked editorial case.</p><a href="/method-analysis/">Read the separate overall method analysis</a></aside></section>
<div class="report-layout"><nav class="case-index" aria-label="Proposal sections"><h2>Review this proposal</h2><ol>{nav}</ol><div class="index-secondary"><a href="/documentation-proposals/#case-index">All documentation proposals</a><a href="/">Main website</a></div></nav><article class="case" id="proposal">{''.join(sections)}<footer class="case-footer"><a href="/documentation-proposals/#case-index">All documentation proposals</a><a href="#reported">Back to this case</a></footer></article></div></main>
<footer class="site-footer"><p>Independent student research. Not official Zebra support. No forum reply, private customer data, live model, device command or official documentation edit.</p></footer></body></html>
'''


def outputs(root=ROOT):
    data = read_input(root)
    projection = {'schema_version': 1, 'reviewed_input_sha256': INPUT_SHA256, 'proposal': data}
    return {'enterprise-browser-listener.html': render(data).encode(), 'enterprise-browser-listener.json': (json.dumps(projection, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode()}


def build(root=ROOT, check=False):
    generated = outputs(root)
    paths = {name: fixed_path(root, OUTPUT / name) for name in generated}
    for name, path in paths.items():
        require(not path.exists() or path.is_file(), 'Output not a regular file')
        require(len(generated[name]) <= 256 * 1024, 'Oversized output')
    if check:
        for name, path in paths.items():
            require(path.is_file() and path.read_bytes() == generated[name], 'Generated output missing or stale')
    else:
        for name, path in paths.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(generated[name])
    return tuple(paths)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); parser.add_argument('--check', action='store_true')
    print('\n'.join(build(check=parser.parse_args().check)))
