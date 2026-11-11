"""Build two fixed editorial proposals offline. No SDK, model or source fetch.

Inputs are independently reviewed publication projections, not validated answers.
Question-only mode never reads, stats or parses the full evidence input.
"""
import argparse
from contextlib import contextmanager
from datetime import datetime
import hashlib
import html
import json
import os
from pathlib import Path
import re
import secrets
import stat

ROOT = Path(__file__).resolve().parents[2]
INPUT = Path('research-platform/documentation-proposals/android-integration.json')
QUESTION_INPUT = Path('research-platform/documentation-proposals/android-integration-questions.json')
OUTPUT = Path('research-platform/frontend/mobile-evidence')
INPUT_SHA256 = 'cbea96344b50bffaa7c545ddf79141477427180e6717bbf8b50e22380c6f1701'
QUESTION_SHA256 = 'd9db864d6513850e0b5eae83c4d9b7c6c09ac7d647e81bc4c6b8ff23fc29a1a2'
CONTENT_SHA256 = 'e95fcd0a0b9472508661570cbbb7f8094589c64a11633e185fef116888379f06'
QUESTION_CONTENT_SHA256 = '21aff90cebcfacdc3879a9dd8366bdbabd400c96b87454e9e7fb368a266288ca'
IDS = ('ZF-a5bafc4259ba6a5e', 'ZF-2e1f17bc39d2b461')
SLUGS = ('oemconfig-value-types', 'emdk-optional-library')
ROUTE = '/documentation-proposals/android-integration/'
LIMIT = 256 * 1024
COLLECTION = 'android-integration-20261111'
ALLOWED_URLS = frozenset(['https://developer.android.com/build/dependencies',
 'https://developer.android.com/build/dependencies#dependency_configurations',
 'https://developer.android.com/guide/topics/manifest/uses-library-element',
 'https://developer.android.com/guide/topics/manifest/uses-library-element#rq',
 'https://developer.android.com/reference/android/app/admin/DevicePolicyManager',
 'https://developer.android.com/reference/android/app/admin/DevicePolicyManager#getApplicationRestrictions(android.content.ComponentName,%20java.lang.String)',
 'https://developer.android.com/reference/android/app/admin/DevicePolicyManager#setApplicationRestrictions(android.content.ComponentName,%20java.lang.String,%20android.os.Bundle)',
 'https://developer.zebra.com/content/customdpc-zebra-oemconfig-powered-mx',
 'https://developer.zebra.com/content/emdk-android-installfailedmissingsharedlibrary',
 'https://github.com/1235357/zebra-public-site-archive/blob/0e3372ca06aa23b511c6e10e32cd0ec73b885b00/Zebra_Forum_Backup_2026-10-26/threads/00068.html',
 'https://github.com/1235357/zebra-public-site-archive/blob/0e3372ca06aa23b511c6e10e32cd0ec73b885b00/Zebra_Forum_Backup_2026-10-26/threads/00576.html',
 'https://techdocs.zebra.com/emdk-for-android/11-0/guide/programming_practices/',
 'https://techdocs.zebra.com/emdk-for-android/11-0/guide/programming_practices/#creatingacommonapplicationtorunonzebraandnonzebradevices',
 'https://techdocs.zebra.com/emdk-for-android/11-0/guide/programming_practices/#emdkmanageropeningandclosing',
 'https://techdocs.zebra.com/emdk-for-android/11-0/guide/setup/',
 'https://techdocs.zebra.com/emdk-for-android/11-0/guide/setup/#emdkapisapiarenowreadytouse',
 'https://techdocs.zebra.com/emdk-for-android/11-0/guide/setup/#enableemdksdk',
 'https://techdocs.zebra.com/oemconfig/13-5/faq/',
 'https://techdocs.zebra.com/oemconfig/13-5/faq/#qdooemconfigschemashaveversions',
 'https://techdocs.zebra.com/oemconfig/13-5/faq/#qwhatisoemconfig',
 'https://techdocs.zebra.com/oemconfig/13-5/faq/#qwhatiszebraoemconfigpoweredbymx',
 'https://techdocs.zebra.com/oemconfig/13-5/faq/#qwheredoesanoemconfigschemacomefrom',
 'https://techdocs.zebra.com/oemconfig/13-5/mc2/',
 'https://techdocs.zebra.com/oemconfig/13-5/mc2/#oemconfigterms',
 'https://techdocs.zebra.com/oemconfig/13-5/mc2/#uiConfig.displayConfig.displayPowerConfig.displayPowerBrightness',
 'https://techdocs.zebra.com/oemconfig/13-5/mc2/#uiConfig.displayConfig.displayPowerConfig.displayPowerBrightnessMode',
 'https://techdocs.zebra.com/oemconfig/13-5/setup/',
 'https://techdocs.zebra.com/oemconfig/13-5/setup/#abouttheschema',
 'https://techdocs.zebra.com/oemconfig/13-5/setup/#emmgeneralsetup',
 'https://techdocs.zebra.com/oemconfig/13-5/setup/#systemrequirements',
 'https://techdocs.zebra.com/oemconfig/13-5/setup/#usingclouddpc'])

FALSE_STATUS = ('qa_answer_verified', 'root_cause_verified', 'gold', 'frozen_evaluation_admitted', 'model_input_used')
RUN_STATUS = ('device_run', 'sdk_execution', 'model_evaluation', 'reader_evaluation')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fields(value, expected):
    require(type(value) is dict and set(value) == set(expected.split()), 'Unexpected fields')


def strings(values):
    require(type(values) is list and len(values) > 0, 'Expected nonempty list')
    require(all(type(v) is str and v.strip() for v in values), 'Expected nonempty strings')


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, 'Duplicate JSON key')
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError('Nonfinite JSON value')


def decode(raw):
    return json.loads(raw, object_pairs_hook=unique_object, parse_constant=reject_constant)


def timestamp(value):
    require(type(value) is str, 'Invalid timestamp')
    try:
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
        require(parsed.utcoffset() is not None and parsed.utcoffset().total_seconds() == 0, 'Timestamp must be UTC')
    except (TypeError, ValueError) as exc:
        raise ValueError('Invalid UTC timestamp') from exc


def context(items):
    require(type(items) is list and len(items) > 0, 'Missing reported context')
    for item in items:
        fields(item, 'label value basis')
        strings(list(item.values()))


def validate_questions(data):
    fields(data, 'schema_version collection_id data_role cases')
    require(type(data['schema_version']) is int and data['schema_version'] == 1, 'Invalid schema')
    require(data['collection_id'] == COLLECTION and data['data_role'] == 'QUESTION_ONLY_EXAMINED_NOT_HELD_OUT', 'Question role changed')
    require(type(data['cases']) is list and len(data['cases']) == 2, 'Question count changed')
    for index, case in enumerate(data['cases']):
        fields(case, 'record_id source_url question reported_context context_basis')
        require(case['record_id'] == IDS[index], 'Question identity/order changed')
        require(case['source_url'] in ALLOWED_URLS, 'Question source changed')
        context(case['reported_context'])
        strings([case['question'], case['context_basis']])
    require(digest(canonical(data)) == QUESTION_CONTENT_SHA256, 'Reviewed question content changed')


def validate_evidence(data):
    fields(data, 'schema_version collection_id title as_of_date_utc dataset_kind scope counts question_input_sha256 publication_boundary records')
    require(type(data['schema_version']) is int and data['schema_version'] == 1, 'Invalid schema')
    require(data['collection_id'] == COLLECTION and data['as_of_date_utc'] == '2026-11-11', 'Identity/date changed')
    require(data['dataset_kind'] == 'SOURCE_REVIEWED_EDITORIAL_PROPOSALS_NOT_GOLD_QA', 'Unsupported dataset promotion')
    fields(data['counts'], 'new_editorial_cases official_references new_verified_answers device_runs new_model_evaluations')
    require(all(type(v) is int for v in data['counts'].values()), 'Boolean is not a count')
    require(data['counts'] == {'new_editorial_cases': 2, 'official_references': 8, 'new_verified_answers': 0, 'device_runs': 0, 'new_model_evaluations': 0}, 'Count promotion')
    require(data['question_input_sha256'] == QUESTION_SHA256, 'Question binding changed')
    require(type(data['records']) is list and len(data['records']) == 2, 'Record count changed')
    source_urls = []
    for index, record in enumerate(data['records']):
        fields(record, 'record_id slug title question reported_context context_basis provenance sources before proposal checkpoints maintainer_questions limits status')
        require((record['record_id'], record['slug']) == (IDS[index], SLUGS[index]), 'Record identity/order changed')
        context(record['reported_context'])
        strings([record['title'], record['question'], record['context_basis']])
        p = record['provenance']
        fields(p, 'source_url archive_url archive_commit archive_sha256 archive_bytes retrieved_at_utc archive_retrieval container live_forum_status reply_boundary')
        require(p['source_url'] in ALLOWED_URLS and p['archive_url'] in ALLOWED_URLS, 'Archive source changed')
        require(p['archive_commit'] == '0e3372ca06aa23b511c6e10e32cd0ec73b885b00', 'Archive commit changed')
        require(p['archive_retrieval'] == 'GITHUB_CONNECTOR_SUCCESS' and p['live_forum_status'] == 'HTTP_403_CURRENT_CONTENT_UNVERIFIED', 'Unsupported live verification')
        require(type(p['archive_bytes']) is int and 0 < p['archive_bytes'] <= 8 * 1024 * 1024, 'Invalid archive size')
        require(type(p['archive_sha256']) is str and re.fullmatch('[0-9a-f]{64}', p['archive_sha256']) is not None, 'Invalid archive digest')
        require(p['container'] == 'div.forum-topic__body', 'Question boundary changed')
        timestamp(p['retrieved_at_utc'])
        require(type(record['sources']) is list and len(record['sources']) == 4, 'Source count changed')
        sources = {}
        for source in record['sources']:
            fields(source, 'id title url section_urls retrieved_at_utc http_status capture_sha256 capture_bytes version_scope')
            require(source['id'] not in sources and source['url'] in ALLOWED_URLS, 'Invalid source identity')
            sources[source['id']] = source
            source_urls.append(source['url'])
            strings(source['section_urls'])
            require(all(u in ALLOWED_URLS and u.startswith(source['url'].split('#')[0] + '#') for u in source['section_urls']), 'Section URL drift')
            require(type(source['http_status']) is int and source['http_status'] == 200, 'Invalid source status')
            require(type(source['capture_bytes']) is int and 0 < source['capture_bytes'] <= 8 * 1024 * 1024, 'Invalid source size')
            require(type(source['capture_sha256']) is str and re.fullmatch('[0-9a-f]{64}', source['capture_sha256']) is not None, 'Invalid source digest')
            timestamp(source['retrieved_at_utc'])
        def joined(sid, url):
            require(sid in sources and url in sources[sid]['section_urls'], 'Unjoined source section')
        require(type(record['before']) is list and len(record['before']) > 0, 'Missing before annotations')
        for annotation in record['before']:
            fields(annotation, 'source_id section_url annotation')
            joined(annotation['source_id'], annotation['section_url'])
        proposal = record['proposal']
        fields(proposal, 'title target_source_id target_section_url placement paragraphs cross_links basis change_boundary')
        joined(proposal['target_source_id'], proposal['target_section_url'])
        strings(proposal['paragraphs'])
        require(type(proposal['cross_links']) is list and len(proposal['cross_links']) > 0, 'Missing cross-links')
        for cross_link in proposal['cross_links']:
            fields(cross_link, 'label url')
            require(any(cross_link['url'] in s['section_urls'] for s in sources.values()), 'Unjoined cross-link')
        require(type(record['checkpoints']) is list and len(record['checkpoints']) > 0, 'Missing checkpoints')
        for check in record['checkpoints']:
            fields(check, 'condition next_check evidence_needed execution')
            strings(list(check.values()))
            require(check['execution'] == 'NOT_RUN', 'Unsupported checkpoint execution')
        strings(record['maintainer_questions'])
        strings(record['limits'])
        status = record['status']
        fields(status, ' '.join((*FALSE_STATUS, *RUN_STATUS, 'admission', 'official_documentation_edit', 'zebra_approval')))
        require(all(status[k] is False for k in FALSE_STATUS), 'Unsupported answer/admission/model claim')
        require(all(status[k] == 'NOT_RUN' for k in RUN_STATUS), 'Unsupported execution claim')
        require(status['admission'] == 'NOT_ADMITTED' and status['official_documentation_edit'] == 'NOT_APPLIED' and status['zebra_approval'] == 'NONE', 'Unsupported approval')
    require(len(set(source_urls)) == 8, 'Source URL duplication')
    # This pin closes every field, type and original prose byte not enumerated above.
    # There are zero source-prose quotations in these reviewed inputs.
    require(digest(canonical(data)) == CONTENT_SHA256, 'Reviewed editorial content changed')


@contextmanager
def directory(path):
    """Open every ancestor without following links, retaining a directory handle."""
    path = Path(path)
    require('..' not in path.parts, 'Path traversal rejected')
    path = path.absolute()
    fd = os.open(path.anchor, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    finally:
        os.close(fd)


@contextmanager
def parent_directory(root, relative, create=False):
    relative = Path(relative)
    require(not relative.is_absolute() and '..' not in relative.parts and relative.name != '', 'Invalid fixed path')
    with directory(root) as base:
        fd = os.dup(base)
        try:
            for part in relative.parts[:-1]:
                if create:
                    try:
                        os.mkdir(part, mode=0o755, dir_fd=fd)
                    except FileExistsError:
                        pass
                child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
                os.close(fd)
                fd = child
            yield fd, relative.name
        finally:
            os.close(fd)


def identity(s):
    return s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns, s.st_nlink


def read_at(fd, name):
    with os.fdopen(os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd), 'rb') as stream:
        before = os.fstat(stream.fileno())
        require(stat.S_ISREG(before.st_mode) and before.st_nlink == 1, 'Not a single regular file')
        require(before.st_size <= LIMIT, 'Oversized file')
        raw = stream.read(LIMIT + 1)
        after = os.fstat(stream.fileno())
        current = os.stat(name, dir_fd=fd, follow_symlinks=False)
    require(len(raw) <= LIMIT and identity(before) == identity(after) == identity(current), 'File changed during read')
    return raw


def read_pinned(root, path, expected, validator):
    with parent_directory(root, path) as (fd, name):
        raw = read_at(fd, name)
    require(digest(raw) == expected, 'Reviewed input digest mismatch')
    data = decode(raw)
    validator(data)
    return raw, data


def esc(value):
    return html.escape(str(value), quote=True)


def link(url, label):
    require(url in ALLOWED_URLS, 'URL not in exact allowlist')
    return f'<a href="{esc(url)}" rel="noopener noreferrer external">{esc(label)}</a>'


def paragraphs(values):
    return ''.join(f'<p>{esc(v)}</p>' for v in values)


def render(data):
    """Escape source text even when invoked separately; build validates first."""
    articles = []
    for index, record in enumerate(data['records']):
        slug = record['slug']
        require(slug == SLUGS[index], 'Unreviewed article slug')
        sections = []
        def section(suffix, title, content):
            sid = f'{slug}-{suffix}'
            sections.append(f'<section class="case-section" id="{sid}" aria-labelledby="heading-{sid}"><div class="section-title"><h3 id="heading-{sid}">{esc(title)}</h3></div>{content}</section>')
        p = record['provenance']
        versions = ''.join('<div class="version-row"><dt>' + esc(v['label']) + '</dt><dd class="capture">' + esc(v['value']) + '<span>' + esc(v['basis']) + '</span></dd></div>' for v in record['reported_context'])
        section('reported', 'Reported question and context', '<p class="question-text">' + esc(record['question']) + '</p><h4 class="version-heading">Reported, not measured</h4><dl class="versions">' + versions + '</dl>' + paragraphs([record['context_basis'], p['reply_boundary']]) + '<p>' + link(p['source_url'], 'Original forum URL (current fetch: 403)') + ' · ' + link(p['archive_url'], 'Pinned public archive question') + '</p>')
        before = ''.join('<div class="document-card"><p class="eyebrow">EXISTING GUIDE: ORIGINAL PARAPHRASE</p><h4>' + link(a['section_url'], 'Read the official section: ' + a['source_id']) + '</h4>' + paragraphs([a['annotation']]) + '</div>' for a in record['before'])
        section('before', 'Before: what the guide currently says', '<div class="case-list">' + before + '</div>')
        proposal = record['proposal']
        after = '<p><strong>Suggested placement:</strong> ' + esc(proposal['placement']) + '</p><p>' + link(proposal['target_section_url'], 'Open the exact proposed edit location') + '</p><div class="resolution"><p class="eyebrow">PROPOSED ADDITION · NOT_APPLIED</p><h4>' + esc(proposal['title']) + '</h4>' + paragraphs(proposal['paragraphs']) + '</div><h4 class="version-heading">Preserve these existing cross-references</h4><ul>' + ''.join('<li>' + link(c['url'], c['label']) + '</li>' for c in proposal['cross_links']) + '</ul><div class="report-interpretation"><h4>Why this change helps</h4>' + paragraphs([proposal['basis'], proposal['change_boundary']]) + '</div>'
        section('after', 'After: concrete proposed wording', after)
        checks = ''.join('<div class="document-card"><p class="eyebrow">CHECK ' + str(i) + ' · NOT_RUN</p><h4>' + esc(c['condition']) + '</h4><p><strong>Next check:</strong> ' + esc(c['next_check']) + '</p><p><strong>Evidence needed:</strong> ' + esc(c['evidence_needed']) + '</p></div>' for i, c in enumerate(record['checkpoints'], 1))
        section('checks', 'Actionable diagnostic checks', '<p>These are proposed checks, not results of a device, reader or model experiment.</p><div class="case-list">' + checks + '</div>')
        status = '<dl class="case-status">' + ''.join('<div><dt>' + esc(label) + '</dt><dd>' + esc(record['status'][key]) + '</dd></div>' for key, label in [('device_run', 'Device run'), ('sdk_execution', 'SDK execution'), ('model_evaluation', 'Model evaluation'), ('reader_evaluation', 'Reader evaluation'), ('admission', 'Evaluation admission'), ('official_documentation_edit', 'Official edit'), ('zebra_approval', 'Zebra approval')]) + '</dl>'
        section('limits', 'Open questions and limitations', '<ul class="missing-list">' + ''.join('<li>' + esc(v) + '</li>' for v in record['limits']) + '</ul><h4 class="version-heading">Questions for a future maintainer review, not sent</h4><ul class="missing-list">' + ''.join('<li>' + esc(v) + '</li>' for v in record['maintainer_questions']) + '</ul>' + status)
        cards = []
        for source in record['sources']:
            cards.append('<div class="document-card"><h4>' + link(source['url'], source['title']) + '</h4>' + paragraphs([source['version_scope']]) + '<p class="small">Captured <time datetime="' + esc(source['retrieved_at_utc']) + '">' + esc(source['retrieved_at_utc']) + '</time> · HTTP 200 · ' + str(source['capture_bytes']) + ' bytes</p><p class="record-id">SHA-256: ' + esc(source['capture_sha256']) + '</p><ul>' + ''.join('<li>' + link(u, 'Section: ' + u.split('#')[1]) + '</li>' for u in source['section_urls']) + '</ul></div>')
        archive_receipt = '<p class="small">Archive retrieval: ' + esc(p['archive_retrieval']) + ' · ' + esc(p['retrieved_at_utc']) + ' · ' + str(p['archive_bytes']) + ' bytes</p><p class="record-id">Archive SHA-256: ' + esc(p['archive_sha256']) + '</p>'
        section('sources', 'Sources and traceability', '<div class="case-list">' + ''.join(cards) + '</div>' + archive_receipt + '<p class="small">Capture hashes identify observed bytes, not an immutable official revision, device result, license or author approval. Raw captures are not republished.</p>')
        nav = ' · '.join(f'<a href="#{slug}-{suffix}">{label}</a>' for suffix, label in [('reported', 'Question'), ('before', 'Before'), ('after', 'Proposed edit'), ('checks', 'Checks'), ('limits', 'Limits'), ('sources', 'Sources')])
        articles.append(f'<article class="case" id="{slug}" aria-labelledby="title-{slug}"><header class="case-header"><span class="case-number">{index + 1:02d}</span><div><p class="eyebrow">SOURCE-REVIEWED EDITORIAL PROPOSAL</p><h2 id="title-{slug}">{esc(record["title"])}</h2><p class="record-id">{esc(record["record_id"])}</p></div></header><nav class="case-footer" aria-label="{esc(record["title"])} sections">{nav}</nav>{"".join(sections)}<footer class="case-footer"><a href="#{slug}">Back to this case</a><a href="#case-index">Case index</a></footer></article>')
    nav = ''.join(f'<li><a href="#{slug}"><span class="nav-number">{i + 1:02d}</span>{title}</a></li>' for i, (slug, title) in enumerate(zip(SLUGS, ('OEMConfig: typed values', 'EMDK: runtime readiness'))))
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>{esc(data['title'])} · Zebra research prototype</title><link rel="stylesheet" href="/mobile-evidence/style.css"></head>
<body><a class="skip-link" href="#case-index">Skip to case index</a><header class="site-header"><a class="brand" href="/">Zebra research prototype</a><a class="small" href="/batch-review/">Archive planning groups</a></header><main>
<section class="hero"><div><p class="eyebrow">TWO NEW EDITORIAL PROPOSALS · 11 NOV 2026 (UTC)</p><h1>From Android questions to clearer documentation</h1><p class="hero-description">Two source-checked questions, version-matched guides and concrete proposed additions. Read the original context, existing guidance and suggested change side by side in the review flow.</p></div><aside class="boundary-card"><p class="eyebrow">READ-ONLY REVIEW</p><h2>Proposed wording, not verified fixes</h2><p>OEMConfig 13.5: preserve schema types and separate storage from execution. EMDK 11.0: separate build, installation and runtime readiness.</p><p>2 new editorial cases · 8 official references · 0 verified answers · 0 device runs. Official documentation remains unchanged.</p><a href="/method-analysis/">Read the overall method analysis</a></aside></section>
<div class="report-layout"><nav class="case-index" id="case-index" aria-label="Android integration cases"><p class="eyebrow">QUESTION → EVIDENCE → PROPOSAL</p><h2>Review both cases</h2><ol>{nav}</ol><div class="index-secondary"><a href="{ROUTE}evidence.json">Evidence and proposed wording JSON</a><a href="{ROUTE}question-only.json">Question-only JSON</a><a href="/documentation-proposals/#case-index">Earlier proposal collection</a><a href="/batch-review/">143-group planning snapshot</a></div><p class="index-note">The older planning snapshot is unchanged. Its counts are not a live progress total.</p></nav><div class="case-list">{''.join(articles)}</div></div>
<section class="boundaries"><div><p class="eyebrow">PUBLICATION BOUNDARY</p><h2>What this increment establishes</h2></div><div>{paragraphs([data['scope'], data['publication_boundary']])}<p>Question-only export is examined, not held-out. These two records are not admitted to the frozen evaluation dataset. Device, SDK, reader and model validation remain NOT_RUN.</p></div></section></main>
<footer class="site-footer"><p>Independent research proposal, not official Zebra support. No customer communication, official document edit, model evaluation or physical-device test was performed by this page.</p></footer></body></html>
'''


def build(root=ROOT, check=False, questions_only=False):
    try:
        qraw, questions = read_pinned(root, QUESTION_INPUT, QUESTION_SHA256, validate_questions)
        generated = {'android-integration-questions.json': qraw}
        if not questions_only:
            raw, data = read_pinned(root, INPUT, INPUT_SHA256, validate_evidence)
            projected = [{'record_id': r['record_id'], 'source_url': r['provenance']['source_url'], 'question': r['question'], 'reported_context': r['reported_context'], 'context_basis': r['context_basis']} for r in data['records']]
            require(projected == questions['cases'] and data['question_input_sha256'] == digest(qraw), 'Question/evidence mismatch')
            generated.update({'android-integration.json': raw, 'android-integration.html': render(data).encode()})
        for content in generated.values():
            require(len(content) <= LIMIT and content.endswith(b'\n'), 'Invalid generated output')
            content.decode('utf-8')
        # Validate every fixed destination before any write. No request selects paths.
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
                with parent_directory(root, OUTPUT / name, create=not check) as (fd, leaf):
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
