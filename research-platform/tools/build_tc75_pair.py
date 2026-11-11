"""Render a fixed, reviewed exploratory response pair. Never executes a model."""
import argparse
import hashlib
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INPUT = Path('research-platform/method-comparison/tc75-pair.json')
OUTPUT = Path('research-platform/frontend/mobile-evidence')
INPUT_SHA256 = '41a5ab4b5a143780a670653ad9fd760b3bdce712393f2212584e1a8bf5e0c77f'
CONTENT_SHA256 = '8f8c04e1e09ec78e7b3440709752d86fe2e20fbb46c54031d1b919bedd72c6c0'
ROUTE = '/method-comparison/tc75/'
SOURCE = 'https://techdocs.zebra.com/datawedge/6-2/guide/api/'
FORUM = 'https://stackoverflow.com/questions/69180232/zebra-datawedge-6-2-24-enable-disable-not-working-on-zebra-tc75'
ALLOWED_URLS = frozenset((SOURCE, SOURCE + '#scannerinputplugin', FORUM))
STATUSES = ('SUPPORTED', 'CONTRADICTED', 'NOT_ADDRESSED')
COVERAGE = ('fully_addressed', 'partially_addressed', 'wholly_absent', 'conditional_not_triggered', 'contradicted')


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def canonical(data):
    return json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def fields(value, names):
    require(type(value) is dict and set(value) == set(names.split()), 'Unexpected fields')


def unique_object(pairs):
    value = {}
    for key, item in pairs:
        require(key not in value, 'Duplicate JSON key')
        value[key] = item
    return value


def reject_constant(value):
    raise ValueError('Non-finite JSON')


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


def validate(data):
    fields(data, 'schema_version record_id case_id date_utc title subtitle findings source protocol runs criteria reviews additional_claims limitations')
    require(type(data['schema_version']) is int and data['schema_version'] == 1, 'Schema changed')
    require(data['record_id'] == 'TC75-CONTEXT-PAIR-20261111' and data['case_id'] == 'DW-SO-69180232' and data['date_utc'] == '2026-11-11', 'Identity changed')
    source = data['source']
    fields(source, 'url version capture_sha256 capture_bytes retrieved_at_utc http_status forum_url forum_evidence_note')
    require(source['url'] == SOURCE and source['forum_url'] == FORUM and source['version'] == 'DataWedge 6.2', 'Source changed')
    require(source['capture_sha256'] == 'a357e835ce05807f3f1a4c37bfc9fd0843a1529941ddd49e438647f7056f38c7' and type(source['capture_bytes']) is int and source['capture_bytes'] == 52805, 'Capture changed')
    require(type(source['http_status']) is int and source['http_status'] == 200 and source['retrieved_at_utc'] == '2026-11-11T08:31:10.448601+00:00', 'Capture metadata changed')
    protocol = data['protocol']
    fields(protocol, 'kind requested_model requested_reasoning exact_backend_version sampling_settings tool_policy tool_execution_verification platform_context_verification case_count responses_per_condition partition comparison_scope human_expert_review device_run dataset_admitted official_edit source_selection reviewer_scope')
    require(protocol['kind'] == 'OBSERVED_EXPLORATORY_FINAL_RESPONSES' and protocol['requested_model'] == 'gpt-6.1-sol' and protocol['requested_reasoning'] == 'xhigh', 'Requested run identity changed')
    require(protocol['exact_backend_version'] is None and protocol['sampling_settings'] is None, 'Unknown settings promoted')
    require(protocol['tool_policy'] == 'INSTRUCTED_NO_TOOLS' and protocol['tool_execution_verification'] == 'UNVERIFIED' and protocol['platform_context_verification'] == 'NOT_CAPTURED_OR_CONTROLLED', 'Tool/context assurance promoted')
    require(type(protocol['case_count']) is int and protocol['case_count'] == 1 and type(protocol['responses_per_condition']) is int and protocol['responses_per_condition'] == 1, 'Sample count changed')
    require(protocol['partition'] == 'EXAMINED_DEVELOPMENT_CASE_NOT_HELD_OUT' and protocol['comparison_scope'] == 'DESCRIPTIVE_SINGLE_PAIR_NOT_CAUSAL_OR_GENERAL', 'Experiment scope promoted')
    require(protocol['human_expert_review'] == protocol['device_run'] == 'NOT_RUN' and protocol['dataset_admitted'] is False and protocol['official_edit'] == 'NOT_APPLIED', 'Unsupported outcome promotion')
    require(protocol['source_selection'] == 'OPERATOR_CURATED_SUMMARY_NOT_AUTOMATIC_RETRIEVAL' and protocol['reviewer_scope'] == 'MASKED_LABEL_ASSISTANT_REVIEW_NOT_TRUE_BLINDING', 'Review/source scope changed')
    require(type(data['runs']) is list and [run['id'] for run in data['runs']] == ['A', 'B'], 'Runs changed')
    for run, condition in zip(data['runs'], ('QUESTION_ONLY', 'CURATED_OFFICIAL_CONTEXT')):
        fields(run, 'id condition label prompt input_sha256 output output_sha256 output_words captured_before_utc')
        require(run['condition'] == condition, 'Condition changed')
        for key in ('prompt', 'output'):
            require(type(run[key]) is str and run[key].strip() and len(run[key].encode()) <= 16384, 'Invalid response/input text')
        require(digest(run['prompt'].encode()) == run['input_sha256'] and digest(run['output'].encode()) == run['output_sha256'], 'Input/output hash changed')
        require(type(run['output_words']) is int and run['output_words'] == len(run['output'].split()), 'Word count changed')
    require(data['runs'][1]['prompt'].startswith(data['runs'][0]['prompt']), 'Shared input changed')
    require(type(data['criteria']) is list and [row['id'] for row in data['criteria']] == [f'R{i}' for i in range(1, 7)], 'Criteria changed')
    for row in data['criteria']:
        fields(row, 'id title rule')
    require(type(data['reviews']) is list and [row['id'] for row in data['reviews']] == [f'R{i}' for i in range(1, 7)], 'Review IDs changed')
    for row in data['reviews']:
        fields(row, 'id a b')
        for key, run in zip(('a', 'b'), data['runs']):
            result = row[key]
            fields(result, 'status coverage note quote')
            require(result['status'] in STATUSES and result['coverage'] in COVERAGE, 'Invalid review classification')
            require(type(result['quote']) is str and result['quote'] in run['output'], 'Review quote not in actual output')
            require(type(result['note']) is str and result['note'].strip(), 'Missing review explanation')
    require(type(data['findings']) is list and 1 <= len(data['findings']) <= 4 and type(data['limitations']) is list and len(data['limitations']) >= 5, 'Missing report boundaries')
    require(hashlib.sha256(canonical(data)).hexdigest() == CONTENT_SHA256, 'Reviewed content changed')


def read_input(root=ROOT):
    path = fixed_path(root, INPUT)
    require(path.is_file() and path.stat().st_size <= 65536, 'Missing or oversized input')
    raw = path.read_bytes()
    require(digest(raw) == INPUT_SHA256, 'Reviewed input digest mismatch')
    value = json.loads(raw, object_pairs_hook=unique_object, parse_constant=reject_constant)
    validate(value)
    return value


def esc(value):
    return html.escape(str(value), quote=True)


def link(url, title):
    require(url in ALLOWED_URLS, 'URL not allowlisted')
    return f'<a href="{esc(url)}" rel="noopener noreferrer external">{esc(title)}</a>'


def render(data):
    findings = ''.join(f'<li>{esc(text)}</li>' for text in data['findings'])
    run_cards = ''
    input_cards = ''
    for run in data['runs']:
        run_cards += f'<article class="response-card" id="response-{run["id"].lower()}"><p class="eyebrow">RESPONSE {run["id"]} / {esc(run["label"])}</p><h3>{esc(run["label"])}</h3><p class="small">{run["output_words"]} whitespace-delimited words · limit 160 · {"Within limit" if run["output_words"] <= 160 else "Limit exceeded"}</p><pre class="transcript">{esc(run["output"])}</pre><p class="digest">Output SHA-256: {esc(run["output_sha256"])}</p></article>'
        input_cards += f'<details><summary>Exact task input {run["id"]} · {esc(run["label"])}</summary><pre class="transcript">{esc(run["prompt"])}</pre><p class="digest">Input SHA-256: {esc(run["input_sha256"])}</p></details>'
    checks = ''
    for rule, row in zip(data['criteria'], data['reviews']):
        cells = ''
        for key, label in (('a', 'A · Question only'), ('b', 'B · Curated context')):
            result = row[key]
            quote = '<blockquote>' + esc(result['quote']) + '</blockquote>' if result['quote'] else ''
            cells += '<div><h4>' + label + '</h4><p class="classification">' + esc(result['status']) + '</p><p class="small">' + esc(result['coverage'].replace('_', ' ')) + '</p><p>' + esc(result['note']) + '</p>' + quote + '</div>'
        checks += f'<article class="review-card"><p class="eyebrow">{rule["id"]}</p><h3>{esc(rule["title"])}</h3><p class="rule">{esc(rule["rule"])}</p><div class="pair">{cells}</div></article>'
    limits = ''.join(f'<li>{esc(text)}</li>' for text in data['limitations'])
    extras = ''.join(f'<li>{esc(text)}</li>' for text in data['additional_claims'])
    source = data['source']
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>TC75 exploratory response pair · Zebra research prototype</title><meta name="description" content="One examined development question, two actual response conditions, full inputs and outputs, and source-grounded review limits."><link rel="stylesheet" href="{ROUTE}style.css"></head><body>
<a class="skip" href="#comparison">Skip to comparison</a><header><a class="brand" href="/">Zebra research prototype<span>Independent student project · Not official Zebra support</span></a><nav aria-label="Project navigation"><a href="/method-analysis/">Overall method analysis</a><a href="/documentation-proposals/#case-index">Documentation proposals</a></nav></header>
<main id="comparison"><section class="hero"><p class="eyebrow">ACTUAL EXPLORATORY RESPONSES / 11 NOV 2026</p><h1>{esc(data['title'])}</h1><p class="lede">{esc(data['subtitle'])}</p><p class="date">{esc(data['case_id'])} · One examined development case · Not held out</p></section>
<nav class="jump" aria-label="Comparison sections"><a href="#observations">Observed differences</a><a href="#outputs">Complete outputs</a><a href="#review">Review details</a><a href="#inputs">Inputs and setup</a><a href="#limits">Limits and sources</a></nav>
<section class="panel" id="observations"><p class="eyebrow">01 / WHAT HAPPENED IN THIS PAIR</p><h2>Inspect differences without declaring a winner</h2><ul>{findings}</ul><p class="caution">These are two actual first responses, not a simulation. A single pair with unavailable backend and sampling controls cannot establish that supplied context caused a difference, or that one method is generally better.</p></section>
<section class="panel" id="outputs"><p class="eyebrow">02 / COMPLETE RETAINED FINAL TEXT</p><h2>The two responses</h2><p>The same question and answer instructions were submitted once per condition. B additionally received an operator-written official-documentation summary. Text below is the complete returned final response, not a corrected answer or an official support recommendation.</p><div class="pair output-pair">{run_cards}</div></section>
<section class="panel" id="review"><p class="eyebrow">03 / PRE-DECLARED SOURCE CHECKS</p><h2>Coverage is different from correctness</h2><p>Six grouped checks were fixed before the responses. A separate assistant reviewer read the source and outputs with A/B labels, without the condition key. Wording can reveal the condition; this is not true blinding or human expert signoff.</p><p class="caution"><strong>SUPPORTED</strong> means all applicable positive facets were explicit. <strong>CONTRADICTED</strong> takes precedence for a source conflict or prohibited claim. <strong>NOT_ADDRESSED</strong> includes partial coverage and an untriggered conditional check. An omission is not automatically a factual error. These labels are not an accuracy score.</p>{checks}<h3>Other claims and review limits</h3><ul>{extras}</ul></section>
<section class="panel" id="inputs"><p class="eyebrow">04 / EXACT EXPERIMENTAL TASK INPUTS</p><h2>What was requested, and what was not controlled</h2><dl class="run-facts"><div><dt>Requested configuration, both responses</dt><dd>gpt-6.1-sol · xhigh reasoning</dd></div><div><dt>Execution</dt><dd>Two separate fresh contexts requested; A then B; one response per condition; no answer revision or replacement.</dd></div><div><dt>Tools</dt><dd>Both instructed not to use tools. Non-use was not independently authenticated; this was not enforced sandbox isolation.</dd></div><div><dt>Unknown</dt><dd>Exact backend snapshot, provider routing, sampling settings and shared platform context. Task prompts below are complete; platform instructions are not captured or controlled.</dd></div><div><dt>Scope</dt><dd>Not a ChatGPT Instant/Pro comparison, retrieval benchmark, held-out evaluation or new live website service.</dd></div></dl>{input_cards}<p class="small">The supplied summary was deliberately curated for this already examined case and overlaps the source checks. It is not evidence that automatic retrieval can find appropriate material.</p></section>
<section class="panel" id="limits"><p class="eyebrow">05 / PROVENANCE AND LIMITS</p><h2>What this observation cannot establish</h2><ul>{limits}</ul><h3>Official reference for the checks</h3><p>{link(SOURCE + '#scannerinputplugin', 'DataWedge 6.2 · ScannerInputPlugin')}</p><p class="small">Fresh HTTP {source['http_status']} capture: <time>{esc(source['retrieved_at_utc'])}</time> · {source['capture_bytes']} bytes.</p><p class="digest">Capture SHA-256: {esc(source['capture_sha256'])}</p><p>{link(FORUM, 'Original public development question')}</p><p class="small">{esc(source['forum_evidence_note'])}</p><p><a class="button" href="{ROUTE}evidence.json">Open the complete evidence JSON</a></p><p class="small">Hashes identify captured text and source bytes, not authenticated model internals, technical acceptance or a device repair. Raw official captures and private materials are not served.</p></section></main><footer>Independent student research · Read-only report · No live model endpoint, device execution, forum reply or official documentation edit.</footer></body></html>
'''


def outputs(root=ROOT):
    data = read_input(root)
    projection = {'schema_version': 1, 'reviewed_input_sha256': INPUT_SHA256, 'record': data}
    return {'tc75-pair.html': render(data).encode(), 'tc75-pair.json': (json.dumps(projection, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode()}


def build(root=ROOT, check=False):
    generated = outputs(root)
    paths = {name: fixed_path(root, OUTPUT / name) for name in generated}
    for name, path in paths.items():
        require(not path.exists() or path.is_file(), 'Output not regular file')
        require(len(generated[name]) <= 256 * 1024, 'Oversized output')
    if check:
        for name, path in paths.items():
            require(path.is_file() and path.read_bytes() == generated[name], 'Generated output missing or stale')
    else:
        for name, path in paths.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(generated[name])
    return tuple(paths.values())


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    print('\n'.join(str(path) for path in build(check=parser.parse_args().check)))
