"""Build one source-reviewed editorial record. Offline; not a Q&A admission gate."""
import argparse
import hashlib
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INPUT = Path('research-platform/research-cases/scanner-state.json')
QUESTIONS = Path('research-platform/research-cases/scanner-state-question.json')
OUTPUT = Path('research-platform/frontend/mobile-evidence')
INPUT_SHA256 = '7531d5f6c1bdf6e32df7def934456fffa007e8094278e0616cbd5a0ac1491a21'
CONTENT_SHA256 = '4dfad9c96c10f70344646994eefedcf9d78d1255c4274d27b601e68ce2fe11c7'
QUESTION_SHA256 = '8549f6f8a9238d51126949d7fa0bcdae04bb5316c9ae6b76cc20175f1f986619'
QUESTION_CONTENT_SHA256 = '161c99ccd3336c134702c87b7de4c5fa6c3a33f2eee153fb52d0cad6b4f7c5e1'
CASE_ID = 'ZF-309748b7f64d03ca'
DATASET_ID = 'zebra-editorial-research-20261111'
ROUTE = '/documentation-proposals/scanner-state/'
FORUM = 'https://developer.zebra.com/content/datawedge-control-when-fast-pauseresume-power-button'
ARCHIVE = 'https://github.com/1235357/zebra-public-site-archive/blob/0e3372ca06aa23b511c6e10e32cd0ec73b885b00/Zebra_Forum_Backup_2026-10-26/threads/00637.html'
SOURCE_URLS = {
    'scanner-input': 'https://techdocs.zebra.com/datawedge/11-0/guide/api/scannerinputplugin/',
    'scanner-params': 'https://techdocs.zebra.com/datawedge/11-0/guide/api/switchscannerparams/',
    'notifications': 'https://techdocs.zebra.com/datawedge/11-0/guide/api/registerfornotification/',
    'programming': 'https://techdocs.zebra.com/datawedge/11-0/guide/programmers-guides/dw-programming/',
}
FRAGMENTS = dict(zip(SOURCE_URLS, ('scanner_input_plugin', 'switch_scanner_params', 'returnvalues', 'datacapture')))
ALLOWED_URLS = frozenset([FORUM, ARCHIVE, *SOURCE_URLS.values(), *(SOURCE_URLS[k]+'#'+v for k,v in FRAGMENTS.items()), SOURCE_URLS['scanner-input']+'#examplecode'])
ROUTES = ((ROUTE, 'scanner-state.html', 'text/html'), ('/research-cases/', 'research-cases.html', 'text/html'), ('/research-cases/evidence.json', 'research-cases.json', 'application/json'), ('/research-cases/question-only.json', 'research-questions.json', 'application/json'))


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


def encoded(data):
    return (json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False)+'\n').encode()


def fields(value, expected):
    require(type(value) is dict and set(value) == set(expected.split()), 'Unexpected fields')


def read_json(root, relative, digest):
    path = fixed_path(root, relative)
    require(path.is_file() and path.stat().st_size <= 32*1024, 'Missing or oversized input')
    raw = path.read_bytes()
    require(hashlib.sha256(raw).hexdigest() == digest, 'Reviewed input digest mismatch')
    return json.loads(raw, object_pairs_hook=unique_object, parse_constant=reject_constant)


def validate_questions(data):
    fields(data, 'schema_version dataset_id input_kind partition cases')
    require(type(data['schema_version']) is int and data['schema_version'] == 1 and data['dataset_id'] == DATASET_ID, 'Invalid question schema')
    require(data['input_kind'] == 'QUESTION_ONLY_ORIGINAL_PARAPHRASE_NOT_VERBATIM' and data['partition'] == 'EXAMINED_RESEARCH_NOT_HELD_OUT', 'Question boundary changed')
    require(type(data['cases']) is list and len(data['cases']) == 1, 'Invalid question count')
    item = data['cases'][0]
    fields(item, 'record_id source_url question reported_context context_basis')
    require(item['record_id'] == CASE_ID and item['source_url'] == FORUM, 'Question source changed')
    require(item['reported_context'] == {'DataWedge': '11.0', 'Device': 'TC20* (Japan-only qualifier in original question)', 'Android': None, 'Exact DataWedge build': None}, 'Reported context changed')
    require(item['context_basis'] == 'AUTHOR_REPORTED_NOT_DEVICE_VERIFIED', 'Context promotion')
    # This canonical pin also closes all nested fields/text and prevents answer leakage.
    require(hashlib.sha256(canonical(data)).hexdigest() == QUESTION_CONTENT_SHA256, 'Reviewed question content changed')


def load_questions(root=ROOT):
    """Deliberately independent: no complete record, sources or proposed answer read."""
    data = read_json(root, QUESTIONS, QUESTION_SHA256)
    validate_questions(data)
    return data


def validate(data):
    fields(data, 'schema_version dataset_id updated_date_utc dataset_kind record_id title subtitle question_sha256 provenance status sources annotations proposal checkpoints method_note limits')
    require(type(data['schema_version']) is int and data['schema_version'] == 1 and data['dataset_id'] == DATASET_ID, 'Invalid record schema')
    require(data['record_id'] == CASE_ID and data['updated_date_utc'] == '2026-11-11', 'Record identity changed')
    require(data['dataset_kind'] == 'SOURCE_REVIEWED_EDITORIAL_RESEARCH_NOT_QA_BENCHMARK', 'Admission kind changed')
    require(data['question_sha256'] == QUESTION_SHA256, 'Question join changed')
    status = data['status']
    fields(status, 'admission qa_answer_verified gold frozen_evaluation_admitted model_input_used root_cause_verified device_run sdk_execution model_evaluation reader_evaluation official_documentation_edit zebra_approval')
    require(status['admission'] == 'SOURCE_REVIEWED_EDITORIAL_RECORD', 'Admission changed')
    require(all(status[k] is False for k in ('qa_answer_verified', 'gold', 'frozen_evaluation_admitted', 'model_input_used', 'root_cause_verified')), 'Unsupported verification promotion')
    require(all(status[k] == 'NOT_RUN' for k in ('device_run', 'sdk_execution', 'model_evaluation', 'reader_evaluation')), 'Unsupported run status')
    require(status['official_documentation_edit'] == 'NOT_APPLIED' and status['zebra_approval'] == 'NONE', 'Unsupported adoption')
    provenance = data['provenance']
    fields(provenance, 'original_url archive_url archive_commit archive_member_git_blob archive_member_sha256 question_normalized_sha256 question_origin live_forum_status checked_date_utc forum_excerpt note')
    require(provenance['original_url'] == FORUM and provenance['archive_url'] == ARCHIVE, 'Provenance URL changed')
    require(provenance['live_forum_status'] == 'DIRECT_FETCH_403_CURRENT_CONTENT_UNVERIFIED', 'Unsupported live verification')
    require(type(data['sources']) is list and [s['id'] for s in data['sources']] == list(SOURCE_URLS), 'Source identities changed')
    for source in data['sources']:
        fields(source, 'id url final_url http_status retrieved_at_utc capture_sha256 capture_bytes title version historical_revision_verified exact_installed_patch_verified')
        require(source['url'] == source['final_url'] == SOURCE_URLS[source['id']] and source['version'] == 'DataWedge 11.0', 'Source/version changed')
        require(type(source['http_status']) is int and source['http_status'] == 200 and type(source['capture_bytes']) is int and source['capture_bytes'] > 0, 'Invalid capture')
        require(source['historical_revision_verified'] is False and source['exact_installed_patch_verified'] is False, 'Unsupported version verification')
    require(type(data['annotations']) is list and len(data['annotations']) == 4, 'Annotation count changed')
    for sid, note in zip(SOURCE_URLS, data['annotations']):
        fields(note, 'source_id fragment location quote note')
        require(note['source_id'] == sid and note['fragment'] == FRAGMENTS[sid], 'Source anchor join changed')
        require(len(note['quote'].split()) <= 12, 'Canonical-page duplicated quote budget exceeded')
    proposal = data['proposal']
    fields(proposal, 'source_id fragment placement heading paragraphs cross_links editorial_basis')
    require(proposal['source_id'] == 'scanner-input' and proposal['fragment'] == 'examplecode', 'Proposal location changed')
    require(type(proposal['paragraphs']) is list and len(proposal['paragraphs']) == 3, 'Proposal shape changed')
    require(type(proposal['cross_links']) is list and len(proposal['cross_links']) == 3, 'Link count changed')
    for sid, item in zip(list(SOURCE_URLS)[1:], proposal['cross_links']):
        fields(item, 'source_id fragment label')
        require(item['source_id'] == sid and item['fragment'] == FRAGMENTS[sid], 'Cross-link join changed')
    require(type(data['checkpoints']) is list and [x['id'] for x in data['checkpoints']] == ['active', 'idle', 'profile', 'missing'], 'Checkpoints changed')
    for item in data['checkpoints']:
        fields(item, 'id observation next_check boundary')
    require(type(data['limits']) is list and len(data['limits']) == 6, 'Limits changed')
    # Exact reviewed content closes provenance hashes, timestamps, all text and nested types.
    require(hashlib.sha256(canonical(data)).hexdigest() == CONTENT_SHA256, 'Reviewed editorial content changed')


def read_input(root=ROOT):
    data = read_json(root, INPUT, INPUT_SHA256)
    validate(data)
    return data


def esc(value):
    return html.escape(str(value), quote=True)


def link(url, title):
    require(url in ALLOWED_URLS, 'URL not in exact allowlist')
    return f'<a href="{esc(url)}" rel="noopener noreferrer external">{esc(title)}</a>'


def paragraphs(values):
    return ''.join('<p>'+esc(x)+'</p>' for x in values)


def shell(title, body):
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>{esc(title)} · Zebra research prototype</title><link rel="stylesheet" href="/mobile-evidence/style.css"></head>
<body><a class="skip-link" href="#content">Skip to content</a><header class="site-header"><a class="brand" href="/">Zebra research prototype</a><a class="small" href="/documentation-proposals/#case-index">Documentation proposals</a></header><main id="content">{body}</main><footer class="site-footer"><p>Independent student research. Not official Zebra support. No verified device fix, vendor adoption or official documentation edit.</p></footer></body></html>
'''


def render(data, questions):
    question = questions['cases'][0]
    sources = {s['id']: s for s in data['sources']}
    def source(sid, fragment=None, label=None):
        item = sources[sid]
        return link(item['url']+('#'+fragment if fragment else ''), label or item['title'])
    sections = []
    def section(sid, title, content):
        sections.append(f'<section class="case-section" id="{sid}"><div class="section-title"><h2>{esc(title)}</h2></div>{content}</section>')
    context = ''.join('<div class="version-row"><dt>'+esc(k)+'</dt><dd>'+esc('Unknown' if v is None else v)+'</dd></div>' for k,v in question['reported_context'].items())
    section('reported', 'Reported question, not a verified diagnosis', paragraphs([question['question']])+'<h3 class="version-heading">Author-reported context</h3><dl class="versions">'+context+'</dl>'+paragraphs([data['provenance']['note']])+'<p>'+link(FORUM, 'Original forum URL (current content unverified)')+' · '+link(ARCHIVE, 'Checked archive copy')+'</p>')
    cards = ''
    for note in data['annotations']:
        cards += '<div class="document-card"><p class="eyebrow">EXISTING OFFICIAL TEXT / 11.0</p><h3>'+source(note['source_id'],note['fragment'])+'</h3><p class="small">'+esc(note['location'])+'</p><blockquote><p>'+esc(note['quote'])+'</p></blockquote><div class="report-interpretation"><h4>Editorial annotation</h4><p>'+esc(note['note'])+'</p></div></div>'
    section('before', 'Before: guidance already present', '<p>The proposed improvement is consolidation and discoverability. The official guide already addresses rapid suspend/resume transitions.</p><div class="case-list">'+cards+'</div>')
    proposal = data['proposal']
    crosslinks = ' · '.join(source(x['source_id'],x['fragment'],x['label']) for x in proposal['cross_links'])
    section('after', 'After: proposed documentation insertion', '<p><strong>Placement:</strong> '+esc(proposal['placement'])+'</p><p>'+source(proposal['source_id'],proposal['fragment'],'Open the insertion target')+'</p><div class="document-card"><p class="eyebrow">PROPOSED WORDING / NOT APPLIED</p><h3>'+esc(proposal['heading'])+'</h3>'+paragraphs(proposal['paragraphs'])+'<p>'+crosslinks+'</p></div>'+paragraphs([proposal['editorial_basis']]))
    checks = ''.join('<div class="document-card"><h3>'+esc(x['observation'])+'</h3><p><strong>Next check:</strong> '+esc(x['next_check'])+'</p><p class="small">'+esc(x['boundary'])+'</p></div>' for x in data['checkpoints'])
    section('checks', 'Four diagnostic checkpoints', '<div class="case-list">'+checks+'</div>')
    section('method', 'How this contributes to the method', paragraphs([data['method_note']])+'<p><a href="/method-analysis/">Overall method analysis</a> · <a href="/research-cases/">Additive editorial dataset</a></p><p>This question has already been examined. Its isolated export supports reproducible research inputs, not a claim of held-out evaluation.</p>')
    statuses = ''.join('<div><dt>'+esc(label)+'</dt><dd>'+esc(data['status'][key])+'</dd></div>' for key,label in [('device_run','Device execution'),('sdk_execution','SDK execution'),('model_evaluation','Model evaluation'),('reader_evaluation','Reader evaluation'),('official_documentation_edit','Official edit'),('zebra_approval','Zebra approval')])
    section('limits', 'Limits and unperformed work', paragraphs(data['limits'])+'<dl class="case-status">'+statuses+'</dl>')
    receipts = ''.join('<div class="document-card"><h3>'+source(x['id'])+'</h3><p class="small">'+esc(x['version']+' · HTTP 200 · '+x['retrieved_at_utc'])+'</p><p class="record-id">Capture SHA-256: '+esc(x['capture_sha256'])+'</p></div>' for x in data['sources'])
    section('sources', 'Source receipts and separate exports', '<div class="case-list">'+receipts+'</div><p><a href="/research-cases/evidence.json">Reviewed evidence JSON</a> · <a href="/research-cases/question-only.json">Question-only JSON</a></p><p class="small">Capture hashes identify inspected bytes, not historical official revisions. Raw captures are not republished. The separate question export contains no proposed wording, official-source discoveries or replies.</p>')
    nav = ''.join('<li><a href="#'+sid+'">'+title+'</a></li>' for sid,title in [('reported','Reported question'),('before','Existing official text'),('after','Proposed insertion'),('checks','Diagnostic checkpoints'),('method','Overall method'),('limits','Limits'),('sources','Sources and exports')])
    hero = '<section class="hero"><div><p class="eyebrow">NEW EDITORIAL CASE / 11 NOV 2026 (UTC)</p><h1>'+esc(data['title'])+'</h1><p class="hero-description">'+esc(data['subtitle'])+'</p><p class="record-id">'+CASE_ID+'</p><p><a href="#before">Review before</a> · <a href="#after">Review proposed wording</a></p></div><aside class="boundary-card"><p class="eyebrow">SOURCE-REVIEWED EDITORIAL RECORD</p><h2>One additional case, no verified fix</h2><p>4 official 11.0 references. 0 new verified answers, device runs or model evaluations.</p><p>The frozen evaluation set and seven-case workspace remain unchanged.</p><a href="/research-cases/">Open the additive collection</a></aside></section>'
    return shell(data['title'], hero+'<div class="report-layout"><nav class="case-index" aria-label="Case sections"><h2>Review this case</h2><ol>'+nav+'</ol></nav><article class="case">'+''.join(sections)+'</article></div>')


def render_index(data):
    body = '<section class="hero"><div><p class="eyebrow">ADDITIVE RESEARCH COLLECTION / 11 NOV 2026</p><h1>Source-reviewed editorial cases</h1><p class="hero-description">One new public-source problem linked to an actionable documentation proposal.</p></div><aside class="boundary-card"><h2>1 editorial record</h2><p>0 verified answers · 0 device runs · 0 new model evaluations</p><p>This examined research collection is separate from the frozen dataset and seven-case workspace.</p></aside></section><section class="case-section"><h2>Review the new case</h2><div class="document-card"><p class="eyebrow">DATAWEDGE 11.0 / ARCHIVE CHECKED</p><h3><a href="'+ROUTE+'">'+esc(data['title'])+'</a></h3><p>'+esc(data['subtitle'])+'</p><p>Before/after wording, four source receipts, four diagnostic checkpoints and explicit unknowns.</p><p class="record-id">'+CASE_ID+'</p></div><h2>Two separate exports</h2><p><a href="/research-cases/evidence.json">Evidence and editorial proposal JSON</a></p><p><a href="/research-cases/question-only.json">Question-only JSON</a></p><p>The question-only build reads only its separately pinned question input. It excludes sources, replies and suggested solutions, but the question has already been examined and is not held out.</p><h2>Scale the next review</h2><p><a href="/batch-review/">Explore all 2,854 archive screening records as aggregate planning groups</a>. The new index does not convert these records into analyzed or admitted Q&amp;A.</p><h2>Scope</h2><p>This is one reviewed editorial increment, not completion of all collected forum cases. No official Zebra documentation was edited. Raw forum bodies, private materials and author identities are not included.</p><p><a href="/method-analysis/">Overall method analysis</a> · <a href="/documentation-proposals/#case-index">Other documentation proposals</a></p></section>'
    return shell('Source-reviewed editorial cases',body)


def outputs(root=ROOT, questions_only=False):
    questions = load_questions(root)
    result = {'research-questions.json': encoded(questions)}
    if questions_only:
        return result
    data = read_input(root)
    require(data['record_id'] == questions['cases'][0]['record_id'], 'Record/question join mismatch')
    records = [data]
    counts = {'editorial_records': len(records), 'verified_answers': sum(x['status']['qa_answer_verified'] for x in records), 'device_runs': 0, 'new_model_evaluations': 0}
    projection = {'schema_version': 1, 'dataset_id': DATASET_ID, 'dataset_kind': data['dataset_kind'], 'reviewed_input_sha256': INPUT_SHA256, 'question_input_sha256': QUESTION_SHA256, 'counts': counts, 'records': records}
    result.update({'scanner-state.html': render(data,questions).encode(), 'research-cases.html': render_index(data).encode(), 'research-cases.json': encoded(projection)})
    return result


def build(root=ROOT, check=False, questions_only=False):
    generated = outputs(root,questions_only)
    paths = {name: fixed_path(root,OUTPUT/name) for name in generated}
    for name,path in paths.items():
        require(not path.exists() or path.is_file(), 'Output not a regular file')
        require(len(generated[name]) <= 256*1024, 'Oversized output')
    if check:
        for name,path in paths.items():
            require(path.is_file() and path.read_bytes() == generated[name], 'Generated output missing or stale')
    else:
        for name,path in paths.items():
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(generated[name])
    return tuple(paths)


if __name__ == '__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');parser.add_argument('--questions',action='store_true')
    args=parser.parse_args()
    print('\n'.join(str(x) for x in build(check=args.check,questions_only=args.questions)))
