"""本地固定文档提案生成器；不改变数据集，不访问网络或运行模型。"""
import argparse
import hashlib
import html
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
INPUT = Path('research-platform/documentation-proposals/proposals.json')
OUTPUT = Path('research-platform/frontend/mobile-evidence/documentation-proposals.html')
INPUT_SHA256 = '854151740a0c08691e2033d17794b985a33c4be4750b3b2d405da98d5b104334'
CASE_IDS = ('ZF-5fa823583b6e52d5', 'ZF-16e8ae12dd7704f0', 'ZF-2d4d077ffd880919', 'ZF-b0ecae85e7c986ea', 'ZF-bcf0e6c203210172')
SCOPES = ('SOFTWARE_PROPOSAL_NOT_DATASET_ADMITTED',) * 5
SOURCE_URLS = {'D3': 'https://techdocs.zebra.com/emdk-for-android/13-0/tutorial/tutmxappmanager/', 'D4': 'https://techdocs.zebra.com/emdk-for-android/13-0/guide/setup/', 'D5': 'https://techdocs.zebra.com/emdk-for-android/13-0/mx/appmgr/', 'D6': 'https://techdocs.zebra.com/stagenow/latest/ssmusage/', 'D7': 'https://techdocs.zebra.com/datawedge/7-2/guide/input/barcode/#multibarcodedecoding', 'D8': 'https://techdocs.zebra.com/datawedge/7-3/guide/about/#newindatawedge73', 'D9': 'https://techdocs.zebra.com/datawedge/7-3/guide/input/barcode/#multibarcodedecoding', 'D10': 'https://techdocs.zebra.com/emdk-for-xamarin/4-0/guide/about/#apienhancements'}
CASE_URLS = (('https://developer.zebra.com/content/not-able-update-app-emdk-android-11-and-newer', 'https://github.com/1235357/zebra-public-site-archive/blob/0e3372ca06aa23b511c6e10e32cd0ec73b885b00/Zebra_Forum_Backup_2026-10-26/threads/00434.html'), ('https://developer.zebra.com/content/datawedge-app-hasnt-instantreporting-property', 'https://github.com/1235357/zebra-public-site-archive/blob/0e3372ca06aa23b511c6e10e32cd0ec73b885b00/Zebra_Forum_Backup_2026-10-26/threads/00885.html'))
SOURCE_URLS.update({
    'B62-D1': 'https://techdocs.zebra.com/datawedge/6-2/guide/setup/',
    'B62-D2': 'https://techdocs.zebra.com/datawedge/6-2/guide/api/',
    'B62-D3': 'https://developer.android.com/develop/background-work/background-tasks/broadcasts#context-registered-receivers',
})
CASE_URLS += (('https://developer.zebra.com/content/datawedge-broadcast-intents-are-not-being-delivered', None),)
ANNOTATION_URLS = frozenset((SOURCE_URLS['B62-D1'] + '#intentoutput', SOURCE_URLS['B62-D2'] + '#get_active_profile'))
SOURCE_URLS.update({
    'EHS40-D1': 'https://techdocs.zebra.com/ehs/4-0/guide/settings/',
    'EHS40-D2': 'https://techdocs.zebra.com/ehs/4-0/guide/about/#supporteddevices',
})
CASE_URLS += (('https://developer.zebra.com/forum/25682', None),)
ANNOTATION_URLS |= frozenset(SOURCE_URLS['EHS40-D1'] + '#' + fragment for fragment in ('systemsettingsrestricted', 'wirelessinformation'))
EHS_CASE_SHA256 = '0020b613d5495aeae5909f14cf4c998ec5a01b2ed082da0678006a1a7891de31'
EHS_SOURCES_SHA256 = 'a59ecc8eaa18166e19c35f7b8f1c7dd7d02ec4e5cd9cc6e034c7fcf7107de362'
EHS_UI_SHA256 = '3392bd061fc05b9ca4a46379338c4a297fbdb915909fe158c55c03010b178c6d'
SOURCE_URLS.update({'EMDK14-D1': 'https://techdocs.zebra.com/emdk-for-android/14-0/guide/setup/#enableemdksdk', 'EMDK14-D2': 'https://techdocs.zebra.com/emdk-for-android/14-0/guide/about/#-emdk-runtime-versions', 'EMDK14-D3': 'https://techdocs.zebra.com/emdk-for-android/14-0/guide/about/#newinemdkforandroid140', 'EMDK14-D4': 'https://zebratech.jfrog.io/ui/native/EMDK-Android/com/symbol/emdk/'})
CASE_URLS += (('https://developer.zebra.com/content/lastest-version-emdk-sdk-depedency', None),)
EMDK_COMPARISON_SHA256 = '604c9fac670688e1fd6941ae1ddec2c96e38396455aacac84887598a3139a88a'
EMDK_CASE_SHA256 = 'f4cbd77fd946bca4f48876ea693c48b7af53a0fa3f0287d46dca6d6cdbd1c830'
EMDK_SOURCES_SHA256 = '4527159b86ba9ce952aad30a48f367c3d3fab300030d1d80989fc5f888c10da7'
EMDK_BODY_SHA256 = 'be3eb99d86ede347199bea8276b232bb53feb503c146ba3c560504ddac0b4442'
ALLOWED_URLS = frozenset(SOURCE_URLS.values()) | frozenset(u for pair in CASE_URLS for u in pair if u) | ANNOTATION_URLS
PROPOSAL_SHA256 = '30c4a2ec6b8e1a31a08d6b1a33e6b31c53c5eb557e18c5986f104e3ad46c2183'

ADDITIONAL_INPUT = Path('research-platform/documentation-proposals/additional-cases.json')
ADDITIONAL_SHA256 = '340a6431233a23438641b43b517076d141dced63f320b0acfeed922e30d57636'
ADDITIONAL_CONTENT_SHA256 = '698c5dc928e5baeabd3ef4b8cb2d9aedf977762e9a9afbfbd0b09ed192b928fc'
ADDITIONAL_CASE_IDS = ('ZF-9654d98532d21b1d', 'ZF-d19627eb162c4aee')
ADDITIONAL_SOURCE_URLS = {'I1': 'https://techdocs.zebra.com/datawedge/13-0/guide/api/importconfig/', 'I2': 'https://developer.android.com/about/versions/11/privacy/storage#other-apps-data', 'I3': 'https://techdocs.zebra.com/datawedge/13-0/guide/settings/', 'N1': 'https://techdocs.zebra.com/datawedge/13-0/guide/api/notify/', 'A1': 'https://developer.android.com/reference/android/media/ToneGenerator', 'R1': 'https://techdocs.zebra.com/datawedge/13-0/guide/api/resultinfo/'}
ADDITIONAL_FORUM_URLS = ('https://developer.zebra.com/content/import-datawedge-profile-intent', 'https://developer.zebra.com/content/notify-api-and-tc21')
ADDITIONAL_QUESTION_HASHES = ('c5d1001acd51d1d2c4a91381960058db2ad06159763782b89bba20079c646212', 'e6576681b45c29c0cdcffcb2ca3b54bd917310dbd33f6d2e67c2318bdc6bd9fe')
ADDITIONAL_FRAGMENT_URLS = frozenset(('https://techdocs.zebra.com/datawedge/13-0/guide/api/importconfig/#examplecode', 'https://techdocs.zebra.com/datawedge/13-0/guide/api/importconfig/#mainbundle', 'https://techdocs.zebra.com/datawedge/13-0/guide/api/importconfig/#resultbundle', 'https://techdocs.zebra.com/datawedge/13-0/guide/api/notify/', 'https://techdocs.zebra.com/datawedge/13-0/guide/api/notify/#examplecode', 'https://techdocs.zebra.com/datawedge/13-0/guide/api/notify/#notify', 'https://techdocs.zebra.com/datawedge/13-0/guide/api/resultinfo/'))
ALLOWED_URLS |= frozenset(ADDITIONAL_SOURCE_URLS.values()) | frozenset(ADDITIONAL_FORUM_URLS) | ADDITIONAL_FRAGMENT_URLS



def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def escaped(text):
    return html.escape(str(text), quote=True)


def fixed_path(root, relative):
    require(not relative.is_absolute() and '..' not in relative.parts, 'Invalid fixed path')
    root = Path(root).absolute()
    for parent in (*reversed(root.parents), root):
        require(not parent.is_symlink(), 'Symlink root component')
    path = root
    for part in relative.parts:
        path /= part
        require(not path.is_symlink(), 'Symlink path component')
    return path


def read_input(root=ROOT):
    path = fixed_path(root, INPUT)
    require(path.is_file() and path.stat().st_size <= 64 * 1024, 'Missing or oversized input')
    data = path.read_bytes()
    require(hashlib.sha256(data).hexdigest() == INPUT_SHA256, 'Reviewed input digest mismatch')
    return json.loads(data)


def source_link(url, title):
    require(url in ALLOWED_URLS, 'Source URL not in reviewed exact allowlist')
    return f'<a href="{escaped(url)}" target="_blank" rel="noopener noreferrer external">{escaped(title)}</a>'


def validate(data):
    require(data['schema_version'] == 1 and data['artifact_id'] == 'zebra-software-documentation-proposals-20261110', 'Unexpected artifact')
    require(data['counts'] == {'device_runs': 0, 'model_runs': 0, 'software_documentation_proposals': 5, 'verified_fixes': 0}, 'Scope counts changed')
    require(tuple(c['record_id'] for c in data['cases']) == CASE_IDS, 'Unexpected case identity/order')
    sources = {s['id']: s for s in data['sources']}
    require(len(data['sources']) == 17 and set(sources) == set(SOURCE_URLS), 'Unexpected source identity')
    for sid, url in SOURCE_URLS.items():
        require(sources[sid]['url'] == url, 'Source URL changed')
    expected_evidence = (['D3', 'D4', 'D5', 'D6'], ['D7', 'D8', 'D9', 'D10'], ['B62-D1', 'B62-D2', 'B62-D3'], ['EHS40-D1', 'EHS40-D2'], ['EMDK14-D1', 'EMDK14-D2', 'EMDK14-D3', 'EMDK14-D4'])
    for n, c in enumerate(data['cases']):
        require(c['scope_status'] == SCOPES[n], 'Case scope changed')
        require((c['source_url'], c['public_copy_url']) == CASE_URLS[n], 'Case source binding changed')
        require(c['evidence_ids'] == expected_evidence[n] and c['target_document_id'] == ('D3', 'D9', 'B62-D1', 'EHS40-D1', 'EMDK14-D1')[n], 'Case evidence join changed')
        require(c['scope_note_key'] == ('scope_app', 'scope_dw', 'scope_dw', 'scope_dw', 'scope_dw')[n], 'Scope note changed')
        require(all(c[k] is False for k in ('qa_admitted', 'customer_scope_confirmed', 'model_input', 'root_cause_verified')), 'Unsupported case promotion')
        require(all(c[k] == 'NOT_RUN' for k in ('model_run', 'device_run', 'reader_evaluation')), 'Unsupported run status')
        require(c['zebra_approval'] == 'NONE' and c['official_documentation_edit'] == 'NOT_APPLIED', 'Unsupported approval or edit')
        require(all(re.fullmatch(r'[0-9a-f]{64}', c[k]) for k in ('member_sha256', 'body_sha256')), 'Invalid provenance hash')
        annotations = c.get('documentation_annotations', [])
        require(isinstance(annotations, list) and len(annotations) <= 3, 'Invalid annotation count')
        require(all(isinstance(a, dict) for a in annotations), 'Invalid annotation object')
        require([a.get('source_id') for a in annotations] == ([], ['D8', 'D9', 'D10'], ['B62-D1', 'B62-D1', 'B62-D2'], ['EHS40-D1'] * 3, ['EMDK14-D1', 'EMDK14-D2', 'EMDK14-D3'])[n], 'Annotation identity/order changed')
        quote_words = {}
        for annotation in annotations:
            require(set(annotation) == ({'source_id', 'location', 'original_excerpt', 'editorial_note'} | ({'id', 'fragment'} if n == 2 else {'fragment'} if n == 3 else set())), 'Invalid annotation fields')
            sid = annotation['source_id']
            require(sid in c['evidence_ids'], 'Annotation source not joined to case')
            require(all(isinstance(annotation[k], str) and annotation[k].strip() for k in ('location', 'original_excerpt', 'editorial_note')), 'Invalid annotation text')
            quote_words[sid] = quote_words.get(sid, 0) + len(annotation['original_excerpt'].split())
            require(quote_words[sid] < 80, 'Source quotation exceeds local limit')
        require(bool(annotations) == (n in (1, 2, 3, 4)), 'Annotation scope changed')
        if n == 2:
            require(c['sdk_compile'] == 'NOT_RUN', 'Unsupported SDK status')
            require(c['grammarly_review'] == 'PROPOSAL_REVIEWED' and c['proposal_reviewed_sha256'] == PROPOSAL_SHA256, 'Proposal language binding changed')
            require(c['public_forum_copy_used'] is False and c['public_copy_url'] is None, 'Unverified archive copy')
            require(c['target_fragment'] == 'intentoutput' and c['target_placement'] == 'After the three Intent delivery options, before the Receiver foreground flag paragraph', 'Target placement changed')
            require([(a['id'], a['fragment']) for a in annotations] == [('B62-A1','intentoutput'),('B62-A2','intentoutput'),('B62-A3','get_active_profile')], 'Broadcast annotation binding changed')
            require([a['original_excerpt'] for a in annotations] == ['if the DataWedge manifest contains the lines','Broadcast Intent','//send intent'], 'Broadcast quote changed')
            secondary = c['secondary_insertion']
            require(set(secondary) == {'source_id','fragment','placement','text'} and secondary['source_id'] == 'B62-D2' and secondary['fragment'] == 'get_active_profile' and secondary['placement'] == 'Immediately before the GET_ACTIVE_PROFILE sample', 'API insertion binding changed')
            require(isinstance(secondary['text'], str) and bool(secondary['text'].strip()), 'Missing API insertion')
            require(all(value in c['unknowns'] for value in ['6.2.23','not patch-specific 6.2.23','unknown','not transplanted']), 'Version or historical boundary lost')
        if n == 3:
            require(c['public_copy_url'] is None and c['public_forum_copy_used'] is False, 'Unverified EHS archive copy')
            original = {k: v for k, v in c.items() if k not in ('scope_note_key', 'public_copy_url', 'public_forum_copy_used')}
            require(hashlib.sha256(json.dumps(original, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest() == EHS_CASE_SHA256, 'EHS original fields or evidence limits changed')
        if n == 4:
            # Keep recovered prose and limits pinned separately from the new annotations.
            original = {k: v for k, v in c.items() if k != 'comparison_presentation'}
            original['documentation_annotations'] = []
            require(hashlib.sha256(json.dumps(original, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest() == EMDK_CASE_SHA256, 'EMDK recovered fields or evidence limits changed')
            comparison = {'annotations': annotations, 'presentation': c['comparison_presentation']}
            require(hashlib.sha256(json.dumps(comparison, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest() == EMDK_COMPARISON_SHA256, 'EMDK comparison annotations or scope changed')
            presentation = c['comparison_presentation']
            reviewed_copy = '\n\n'.join([presentation[key] for key in ('before_heading', 'after_heading', 'placement_label', 'source_scope')] + [note['editorial_note'] for note in annotations] + [note['location'] for note in annotations]) + '\n'
            require(hashlib.sha256(reviewed_copy.encode()).hexdigest() == presentation['language_review_sha256'], 'EMDK language-review copy mismatch')
            # About's two fragments are one canonical page, not two quote budgets.
            page_words = {}
            for note in annotations:
                page = sources[note['source_id']]['url'].split('#', 1)[0]
                page_words[page] = page_words.get(page, 0) + len(note['original_excerpt'].split())
            require(all(words <= 25 for words in page_words.values()), 'EMDK canonical-page quotation limit exceeded')
    emdk_sources = [sources[sid] for sid in ('EMDK14-D1', 'EMDK14-D2', 'EMDK14-D3', 'EMDK14-D4')]
    require(hashlib.sha256(json.dumps(emdk_sources, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest() == EMDK_SOURCES_SHA256, 'EMDK source metadata changed')
    require(data['emdk_source_provenance'] == {'forum_snapshot_date': '2026-10-26', 'official_text_review_date': '2026-11-10', 'historical_document_state_verified': False, 'original_bodies_exported': False, 'new_forum_content_acquired': False, 'maven_latest_release_fields_verified': False, 'previous_package_byte_identity_claimed': False}, 'EMDK provenance changed')
    require(data['language_review']['emdk_proposal'] == 'EXACT_SAVED_TEXT_RECOVERED' and data['language_review']['emdk_proposal_sha256'] == EMDK_BODY_SHA256 and data['language_review']['emdk_scope'] == 'RECOVERED_PROPOSAL_PROSE_ONLY_NOT_SOURCE_METADATA_OR_TECHNICAL_APPROVAL', 'EMDK language scope changed')
    ehs_sources = [sources[sid] for sid in ('EHS40-D1', 'EHS40-D2')]
    require(hashlib.sha256(json.dumps(ehs_sources, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest() == EHS_SOURCES_SHA256, 'EHS reviewed sources changed')
    require(data['ehs_source_provenance'] == {'forum_snapshot_date': '2026-10-26', 'official_text_review_date': '2026-11-10', 'historical_document_state_verified': False, 'original_bodies_exported': False, 'new_forum_content_acquired': False}, 'EHS provenance changed')
    language = data['language_review']
    require(language['broadcast_proposal'] == 'GRAMMARLY_REVIEWED' and language['broadcast_proposal_sha256'] == PROPOSAL_SHA256, 'Language evidence changed')
    require(language['new_ui_copy'] == 'GRAMMARLY_REVIEWED' and language['new_ui_copy_sha256'] == '8ad3542d8f6c1e53233c7885ff3debc391ba12e400e29c9ffb0f4ea29bdb6c3e', 'UI language evidence changed')
    require(language['new_ui_copy_scope'] == 'PRIOR_THREE_CASE_UI_ONLY', 'Prior language scope changed')
    require(language['ehs_proposal'] == 'GRAMMARLY_REVIEWED_EXACT_INPUT' and language['ehs_candidate_sha256'] == 'af9038ac7779cc14a198cd9fa2eca816e33fe07396ea06313f37fab723860ce6' and language['ehs_final_sha256'] == '691007c3c808f0ea12230ee42b52110c9f3ff0907451c1e9e7ece2a3b895e8dd', 'EHS proposal language binding changed')
    require(language['ehs_integration_ui'] == 'GRAMMARLY_REVIEWED_EXACT_READBACK' and language['ehs_integration_ui_sha256'] == EHS_UI_SHA256, 'EHS new UI language status changed')
    ehs_ui = {key: data['copy'][key] for key in ('hero_description', 'ehs_provenance')}
    require(hashlib.sha256(json.dumps(ehs_ui, ensure_ascii=False, indent=2).encode() + b'\n').hexdigest() == EHS_UI_SHA256, 'EHS new UI copy changed')
    provenance = data['source_provenance']
    require(provenance == {'forum_snapshot_date': '2026-10-26', 'official_text_review_date': '2026-11-10', 'historical_document_state_verified': False, 'original_bodies_exported': False, 'live_forum_requests': 0, 'new_question_admissions': 0}, 'Provenance boundary changed')


def blocks(text):
    rendered = []
    for block in text.split('\n\n'):
        lines = block.splitlines()
        if lines and all(re.match(r'^\d+\. ', line) for line in lines):
            rendered.append('<ol>' + ''.join('<li>' + escaped(re.sub(r'^\d+\. ', '', line)) + '</li>' for line in lines) + '</ol>')
        else:
            rendered.append('<p>' + escaped(block) + '</p>')
    return '\n'.join(rendered)


def render_case(case, data, number):
    copy = data['copy']; cid = case['record_id']
    sources = {s['id']: s for s in data['sources']}
    comparison = case.get('comparison_presentation')
    sections = []
    for key, heading in [('reported_problem', 'report_heading'), ('existing_documentation', 'existing_heading'), ('proposed_insertion', 'insertion_heading'), ('unknowns', 'unknown_heading')]:
        title = comparison['after_heading'] if comparison and key == 'proposed_insertion' else copy[heading]
        placement = ''
        if comparison and key == 'proposed_insertion':
            target = sources[case['target_document_id']]
            placement = f'<p><strong>{escaped(comparison["placement_label"])}</strong>: {source_link(target["url"], target["title"])} · {escaped(case["target_placement"])}</p>'
        sections.append(f'<section class="case-section" aria-labelledby="{key}-{cid}"><div class="section-title"><h3 id="{key}-{cid}">{escaped(title)}</h3></div>{placement}{blocks(case[key])}</section>')
    annotations = []
    for note in case.get('documentation_annotations', []):
        source = sources[note['source_id']]
        note_url = source['url'] + ('#' + note['fragment'] if 'fragment' in note else '')
        annotations.append(f'<div class="document-card"><h4>{source_link(note_url, source["title"])}</h4><p class="small">{escaped(source["version"])} · {escaped(note["location"])}</p><p><strong>{escaped(copy["excerpt_label"])}</strong> {escaped(note["original_excerpt"])}</p><p><strong>{escaped(copy["annotation_label"])}</strong> {escaped(note["editorial_note"])}</p></div>')
    if annotations:
        annotation_heading = comparison['before_heading'] if comparison else copy['annotation_heading']
        scope = f'<p class="small">{escaped(comparison["source_scope"])}</p>' if comparison else ''
        sections.insert(2, f'<section class="case-section" aria-labelledby="annotations-{cid}"><div class="section-title"><h3 id="annotations-{cid}">{escaped(annotation_heading)}</h3></div>{scope}{"".join(annotations)}</section>')
    if 'secondary_insertion' in case:
        secondary = case['secondary_insertion']; target = sources[secondary['source_id']]
        position = next(i for i, value in enumerate(sections) if f'id="unknowns-{cid}"' in value)
        sections.insert(position, f'<section class="case-section" aria-labelledby="api-note-{cid}"><div class="section-title"><h3 id="api-note-{cid}">{escaped(copy["secondary_heading"])}</h3></div><p>{source_link(target["url"] + "#" + secondary["fragment"], target["title"])}</p>{blocks(secondary["text"])}</section>')
    if 'status_text' in case:
        sections.append(f'<section class="case-section" aria-labelledby="status-{cid}"><div class="section-title"><h3 id="status-{cid}">{escaped(copy["status_heading"])}</h3></div>{blocks(case["status_text"])}</section>')
    cards = []
    for sid in case['evidence_ids']:
        s = sources[sid]
        cards.append(f'<div class="document-card"><p class="eyebrow">{escaped(copy["source_label"])} {escaped(sid)}</p><h4>{source_link(s["url"], s["title"])}</h4><p class="small">{escaped(copy["version_label"])}: {escaped(s["version"])}</p><p>{escaped(copy["location_label"])}: {escaped(s["location"])}</p><p>{escaped(s["note"])}</p></div>')
    sections.append(f'<section class="case-section" aria-labelledby="sources-{cid}"><div class="section-title"><h3 id="sources-{cid}">{escaped(copy["source_heading"])}</h3></div>{"".join(cards)}</section>')
    status = ''.join(f'<div><dt>{escaped(copy[label])}</dt><dd>{escaped(case[field])}</dd></div>' for label, field in [('model_label','model_run'), ('device_label','device_run'), ('reader_label','reader_evaluation'), ('zebra_label','zebra_approval')])
    if 'sdk_compile' in case:
        status += f'<div><dt>{escaped(copy["sdk_label"])}</dt><dd>{escaped(case["sdk_compile"])}</dd></div>'
    forum_links = source_link(case['source_url'], copy['forum_link'])
    if case['public_copy_url'] is not None:
        forum_links += ' · ' + source_link(case['public_copy_url'], copy['archive_link'])
    content = ''.join(sections)
    scope_label = copy['software_scope_status']
    return f'''<article class="case" id="{cid}" aria-labelledby="title-{cid}">
<header class="case-header"><div class="case-number" aria-hidden="true">{number:02d}</div><div><p class="eyebrow">{escaped(scope_label)}</p><h2 id="title-{cid}">{escaped(case['title'])}</h2><p class="record-id">{cid}</p><p>{escaped(copy[case['scope_note_key']])}</p></div></header>
<section class="case-section"><p>{forum_links}</p><p class="small">{escaped(copy['proposal_status_label'])}: {escaped(copy['proposal_status'])}</p><dl class="case-status">{status}</dl></section>
{content}
<footer class="case-footer"><a href="#case-index">{escaped(copy['nav_title'])}</a><a href="/mobile-evidence/#case-index">{escaped(copy['nav_report'])}</a></footer></article>'''



def additional_language_copy(data):
    values = list(data['copy'].values())
    for case in data['cases']:
        values += [case[key] for key in ('title', 'question', 'provenance', 'limits')]
        if case['follow_up']:
            values.append(case['follow_up']['text'])
        for note in case['annotations']:
            values += [note['location'], note['note']]
        values += [case['proposal'][key] for key in ('location', 'heading', 'text')]
    for source in data['sources']:
        values += [source['title'], source['version']]
    return '\n\n'.join(values) + '\n'


def strict_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, 'Duplicate JSON key')
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError('Non-finite JSON value: ' + value)


def read_additional(root=ROOT):
    path = fixed_path(root, ADDITIONAL_INPUT)
    require(path.is_file() and path.stat().st_size <= 64 * 1024, 'Missing or oversized additional input')
    raw = path.read_bytes()
    require(hashlib.sha256(raw).hexdigest() == ADDITIONAL_SHA256, 'Additional input digest mismatch')
    return json.loads(raw, object_pairs_hook=strict_object, parse_constant=reject_constant)


def validate_additional(data):
    require(type(data) is dict and set(data) == {'schema_version', 'artifact_id', 'batch_manifest_sha256', 'counts', 'language_review', 'language_sha256', 'copy', 'sources', 'cases'}, 'Invalid additional fields')
    require(type(data['schema_version']) is int and data['schema_version'] == 1 and data['artifact_id'] == 'zebra-two-case-comparison-20261111', 'Invalid additional artifact')
    require(data['counts'] == {'additional_documentation_proposals': 2, 'device_runs': 0, 'model_runs': 0, 'verified_fixes': 0}, 'Additional scope counts changed')
    require(tuple(c['record_id'] for c in data['cases']) == ADDITIONAL_CASE_IDS, 'Additional case identity changed')
    require({s['id']: s['url'] for s in data['sources']} == ADDITIONAL_SOURCE_URLS and len(data['sources']) == 6, 'Additional sources changed')
    require(data['language_review'] == 'GRAMMARLY_REVIEWED_EXACT_READBACK', 'Additional language review missing')
    require(hashlib.sha256(additional_language_copy(data).encode()).hexdigest() == data['language_sha256'], 'Additional language copy mismatch')
    quote_words = {}
    for index, case in enumerate(data['cases']):
        require(case['source_url'] == ADDITIONAL_FORUM_URLS[index], 'Additional forum binding changed')
        require(case['question_origin'] == 'OFFLINE_ARCHIVE_ORIGINAL_QUESTION' and case['question_installed_version'] is None, 'Original question scope changed')
        require(case['question_sha256'] == ADDITIONAL_QUESTION_HASHES[index] == hashlib.sha256(case['question'].encode()).hexdigest(), 'Original question changed')
        require(all(case[key] is False for key in ('qa_admitted', 'model_input', 'root_cause_verified')), 'Additional case promotion')
        require(all(case[key] == 'NOT_RUN' for key in ('device_run', 'reader_evaluation', 'model_run')), 'Additional execution claim')
        require(case['zebra_approval'] == 'NONE' and case['official_documentation_edit'] == 'NOT_APPLIED', 'Additional adoption claim')
        require(case['source_ids'] == (['I1', 'I2', 'I3', 'R1'], ['N1', 'A1', 'R1'])[index], 'Additional evidence cross-join')
        if index == 0:
            require(case['follow_up'] is None, 'Unsupported Import follow-up')
        else:
            follow = case['follow_up']
            require(follow['origin'] == 'PUBLIC_THREAD_WEB_RETRIEVAL' and follow['reported_datawedge_version'] == '8.2.60' and follow['outcome'] == 'AUTHOR_REPORTED_NOT_INDEPENDENTLY_TESTED', 'Forum outcome scope changed')
        require(len(case['annotations']) == 3, 'Missing source comparisons')
        for note in case['annotations']:
            require(note['source_id'] in case['source_ids'], 'Annotation not joined')
            page = ADDITIONAL_SOURCE_URLS[note['source_id']].split('#', 1)[0]
            quote_words[page] = quote_words.get(page, 0) + len(note['quote'].split())
            require(page + ('#' + note['fragment'] if note['fragment'] else '') in ADDITIONAL_FRAGMENT_URLS, 'Unreviewed fragment')
        proposal = case['proposal']
        require(proposal['source_id'] == proposal['code_source_id'] == ('I1', 'N1')[index], 'Proposal target cross-join')
        page = ADDITIONAL_SOURCE_URLS[proposal['code_source_id']].split('#', 1)[0]
        quote_words[page] = quote_words.get(page, 0) + len(proposal['code_before'].split())
    require(all(words <= 25 for words in quote_words.values()), 'Canonical page quote budget exceeded')
    # Exact canonical pin rejects extra fields, type substitutions, and unreviewed prose.
    canonical = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()
    require(hashlib.sha256(canonical).hexdigest() == ADDITIONAL_CONTENT_SHA256, 'Additional reviewed content mismatch')


def render_additional_case(case, data, number, old_copy):
    copy = data['copy']; cid = case['record_id']; sources = {s['id']: s for s in data['sources']}
    def section(key, heading, body):
        return f'<section class="case-section" aria-labelledby="{key}-{cid}"><div class="section-title"><h3 id="{key}-{cid}">{escaped(heading)}</h3></div>{body}</section>'
    def link(sid, fragment=''):
        source = sources[sid]
        return source_link(source['url'].split('#', 1)[0] + ('#' + fragment if fragment else ''), source['title'])
    content = section('question', copy['question_heading'], blocks(case['question']) + blocks(case['provenance']))
    if case['follow_up']:
        content += section('followup', copy['followup_heading'], blocks(case['follow_up']['text']))
    annotations = ''.join(f'<div class="document-card"><h4>{link(note["source_id"], note["fragment"])}</h4><p class="small">{escaped(sources[note["source_id"]]["version"])} · {escaped(note["location"])}</p><p><strong>{escaped(copy["excerpt_label"])}</strong>: {escaped(note["quote"])}</p><p><strong>{escaped(copy["annotation_label"])}</strong>: {escaped(note["note"])}</p></div>' for note in case['annotations'])
    content += section('before', copy['before_heading'], blocks(copy['version_scope']) + annotations)
    proposal = case['proposal']
    after = f'<p><strong>{escaped(copy["placement_label"])}</strong>: {link(proposal["source_id"], proposal["fragment"])} · {escaped(proposal["location"])}</p><h4>{escaped(proposal["heading"])}</h4>' + blocks(proposal['text'])
    code = f'<p>{link(proposal["code_source_id"], proposal["code_fragment"])}</p>'
    for label, key in [('before_code', 'code_before'), ('after_code', 'code_after')]:
        lines = '<br>'.join('<code>' + escaped(line) + '</code>' for line in proposal[key].splitlines())
        code += f'<div class="document-card"><h4>{escaped(copy[label])}</h4><p class="record-id">{lines}</p></div>'
    after += code + blocks(copy['code_scope'])
    content += section('after', copy['after_heading'], after)
    content += section('limits', copy['limits_heading'], blocks(case['limits']) + blocks(copy['status_note']))
    cards = ''.join(f'<div class="document-card"><h4>{source_link(sources[sid]["url"], sources[sid]["title"])}</h4><p class="small">{escaped(sources[sid]["version"])}</p></div>' for sid in case['source_ids'])
    content += section('additional-sources', copy['source_heading'], cards)
    return f'''<article class="case" id="{cid}" aria-labelledby="title-{cid}">
<header class="case-header"><div class="case-number" aria-hidden="true">{number:02d}</div><div><p class="eyebrow">{escaped(copy['status'])}</p><h2 id="title-{cid}">{escaped(case['title'])}</h2><p class="record-id">{cid}</p></div></header>
<section class="case-section"><p>{source_link(case['source_url'], copy['source_label'])}</p><p>{escaped(copy['status_note'])}</p></section>
{content}<footer class="case-footer"><a href="#case-index">{escaped(old_copy['nav_title'])}</a><a href="/mobile-evidence/#case-index">{escaped(old_copy['nav_report'])}</a></footer></article>'''


def render_html(data, additional=None):
    validate(data); c = data['copy']
    additional = read_additional() if additional is None else additional
    validate_additional(additional)
    cases = '\n'.join(render_case(case, data, n) for n, case in enumerate(data['cases'], 1))
    cases += '\n' + '\n'.join(render_additional_case(case, additional, n, c) for n, case in enumerate(additional['cases'], 6))
    case_links = ''.join(f'<li><a href="#{escaped(case["record_id"])}">{escaped(case["title"])}</a></li>' for case in data['cases'] + additional['cases'])
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="referrer" content="no-referrer"><title>{escaped(c['page_title'])}</title><link rel="stylesheet" href="/mobile-evidence/style.css"></head>
<body><a class="skip-link" href="#report">{escaped(c['nav_title'])}</a>
<header class="site-header"><a class="brand" href="/">Zebra research prototype</a><a class="small" href="/mobile-evidence/#case-index">{escaped(c['nav_report'])}</a></header>
<main id="report"><section class="hero" aria-labelledby="page-title"><div><p class="eyebrow">PAGE UPDATED <time datetime="2026-11-11">11 NOV 2026 (UTC)</time> / READ-ONLY</p><h1 id="page-title">{escaped(c['hero_title'])}</h1><p class="hero-description">{escaped(c['hero_description'])}</p><p><a href="#ZF-bcf0e6c203210172">{escaped(data['cases'][4]['title'])}</a></p></div><aside class="boundary-card"><h2>{escaped(c['boundary_title'])}</h2><p>{escaped(c['boundary_description'])}</p><p>{escaped(c['boundary_scope'])}</p></aside></section>
<section class="boundaries" aria-labelledby="additional-title"><div><h2 id="additional-title">{escaped(additional['copy']['nav_heading'])}</h2></div><div>{blocks(additional['copy']['intro'])}</div></section>
<div class="report-layout"><nav id="case-index" class="case-index" aria-labelledby="index-title"><h2 id="index-title">{escaped(c['nav_title'])}</h2><ol>{case_links}</ol><p class="index-secondary"><a href="/documentation-proposals/enterprise-browser-listener/">New standalone proposal: Enterprise Browser listener diagnostics</a></p><p class="index-secondary"><a href="/documentation-proposals/scanner-state/">New standalone proposal: DataWedge 11.0 scanner state</a></p><p class="index-secondary"><a href="/research-cases/">New additive editorial dataset and question-only export</a></p><p class="index-note">{escaped(c['index_scope'])}</p><div class="index-secondary"><a href="/mobile-evidence/#case-index">{escaped(c['nav_report'])}</a><a href="/">{escaped(c['nav_home'])}</a></div></nav><div class="case-list">{cases}</div></div>
<section class="boundaries" aria-labelledby="limits-title"><div><h2 id="limits-title">{escaped(c['provenance_heading'])}</h2></div><div class="boundary-grid">{''.join('<section><p>'+escaped(c[key])+'</p></section>' for key in ['provenance_text','broadcast_provenance','ehs_provenance','official_limit','publication_limit','source_rights','page_safety'])}</div></section></main>
<footer class="site-footer"><p>{escaped(c['footer'])}</p><a href="/">{escaped(c['nav_home'])}</a></footer></body></html>
'''


def build(root=ROOT, check=False):
    content = render_html(read_input(root), read_additional(root)).encode()
    require(len(content) <= 256 * 1024, 'Oversized output')
    target = fixed_path(root, OUTPUT)
    require(not target.exists() or target.is_file(), 'Output not a regular file')
    if check:
        require(target.is_file() and target.read_bytes() == content, 'Generated output is missing or stale')
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
    return (str(OUTPUT),)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--check', action='store_true'); a = p.parse_args()
    print('\n'.join(build(check=a.check)))
