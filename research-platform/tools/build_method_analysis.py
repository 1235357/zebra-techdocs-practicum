"""Build a fixed historical-method report. No retrieval, model call or network I/O."""
import argparse
import hashlib
import html
import json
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
    path = root / relative
    for component in (*reversed(path.parents), path):
        require(not component.is_symlink(), 'Symlink input/output path')
    return path


def read_inputs(root=ROOT):
    documents = {}
    for relative, digest in INPUTS.items():
        path = fixed_path(root, relative)
        require(path.is_file() and path.stat().st_size <= 65536, 'Missing or oversized input')
        raw = path.read_bytes()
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


def render(data):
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
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Method analysis · Zebra research prototype</title><meta name="description" content="Historical retrieval comparisons, observed regressions and the remaining evaluation gap."><link rel="stylesheet" href="/method-analysis/style.css"></head>
<body><a class="skip" href="#analysis">Skip to analysis</a><header><a class="brand" href="/">Zebra research prototype<span>Independent student project · Not official Zebra support</span></a><nav aria-label="Project navigation"><a href="/documentation-proposals/#case-index">Documentation proposals</a><a href="/mobile-evidence/">Evidence reports</a></nav></header>
<main id="analysis"><section class="hero"><p class="eyebrow">OVERALL METHOD ANALYSIS / READ-ONLY</p><h1>What the evidence <br>can tell us.</h1><p class="lede">One small retrieval experiment is reproducible on its development examples. A reliable method for finding documentation gaps has not yet been established.</p><p class="date">Page updated <time datetime="2026-11-11">11 November 2026 (UTC)</time>. Historical retrieval results below were recorded on 18 October.</p></section>
<nav class="jump" aria-label="Analysis sections"><a href="#comparison">Compare results</a><a href="#findings">Understand the trade-off</a><a href="#next">Next evaluation</a><a href="#provenance">Inspect provenance</a></nav>
<section class="panel" aria-labelledby="actual-pair"><p class="eyebrow">NEW / SEPARATE EXPLORATORY OBSERVATION</p><h2 id="actual-pair">Two actual responses, with their limits visible</h2><p>A TC75 question has now been submitted once without and once with curated official context. Full inputs, retained outputs and pre-declared source checks are available. This single pair does not establish a controlled comparison, general superiority or a device fix.</p><p><a class="button" href="/method-comparison/tc75/">Inspect the exploratory response pair</a></p></section>
<section id="comparison" class="panel"><p class="eyebrow">01 / OBSERVED RETRIEVAL EVIDENCE</p><h2>The same three questions, three heuristics</h2><p>The target is the expected section of the DataWedge 15.0 FAQ. Each cell shows where that section appeared among the three retained results. It does not score an answer or a documentation gap.</p><div class="table-wrap" role="region" aria-label="Historical retrieval comparison; scroll horizontally on a narrow screen" tabindex="0"><table><caption>Historical development results · 3 distinct questions, not 9 independent questions</caption><thead><tr><th scope="col">Development question</th>{headings}</tr></thead><tbody>{''.join(rows)}<tr class="total"><th scope="row">Expected section ranked first</th>{counts}</tr></tbody></table></div><p class="caution"><strong>Used for tuning.</strong> The v1 and v2 changes followed inspection of earlier failures on these same questions. These counts cannot estimate performance on unseen questions or select a production method.</p></section>
<section id="findings" class="panel"><p class="eyebrow">02 / ANALYSIS</p><h2>An improvement can hide a regression</h2><div class="cards"><article><span class="step">v0 → v1</span><h3>NFC improves; reboot regresses</h3><p>Removing common words brings the NFC target into first place, but the reboot target drops to second. The total stays at two of three, hiding a change in which question fails.</p></article><article><span class="step">v1 → v2</span><h3>Title-aware scoring fits these examples</h3><p>Separating title and body terms, applying length normalization and a fixed 2:1 title weight puts all three expected sections first. That is a development result after tuning, not evidence of generalization.</p></article></div><div class="boundary"><h3>Retrieving a source is only one step</h3><p>A high lexical rank cannot establish whether a source answers the question, whether the version applies, whether the documentation is incomplete, or whether a proposed fix works. No LLM answer was generated in this experiment.</p></div></section>
<section id="next" class="panel"><p class="eyebrow">03 / REMAINING RESEARCH</p><h2>Evaluate the method before recommending it</h2><p>The existing website also preserves selected exploratory model-response excerpts. Those records lack a controlled comparison with verified model identity and settings; they do not support ranking models. Controlled model execution and expert scoring remain <strong>NOT_RUN</strong>.</p><ol><li><strong>Freeze a new evaluation set.</strong> Select questions not used to tune these heuristics. Separate answered reference candidates from unanswered investigation cases, and preserve reported and unknown versions.</li><li><strong>Establish reference criteria independently.</strong> Review relevant official versions and forum evidence without treating a reply as ground truth. Flag conflicts and hardware-dependent claims for expert review.</li><li><strong>Freeze the comparison before execution.</strong> Hold model, provider, settings, system instruction and tools constant when comparing question-only against supplied official context. Keep reference labels and proposed revisions out of model inputs.</li><li><strong>Keep every outcome.</strong> Preserve raw responses, failures, exact inputs and available provenance. Score paired outputs against the same criteria; repeated generations are not additional independent questions.</li><li><strong>Report separate conclusions.</strong> Measure source support, version handling, uncertainty and actionable document feedback. Do not convert retrieval ranks or software test passes into gap-detection accuracy, verified fixes or customer acceptance.</li></ol><p class="caution">This section specifies pending evaluation work. It is not a completed experiment or a newly deployed model service.</p></section>
<section id="provenance" class="panel"><p class="eyebrow">04 / TRACEABILITY</p><h2>Inspect the evidence behind the page</h2><p>The report is generated from the existing three-question contract and three historical result files. Counts and ranks are recomputed from the stored result URLs. Input file hashes are included in the public projection.</p><ul>{provenance}</ul><p>The recorded source HTML digest is a historical declaration. The page does not claim a fresh official-source capture or publish the complete FAQ cache.</p><p><a class="button" href="/method-analysis/evidence.json">Open the evidence JSON</a></p><p><a href="{SOURCE}" rel="noreferrer">Open the official versioned FAQ</a> · <a href="/documentation-proposals/#case-index">Review the separate documentation proposals</a></p></section></main>
<footer>Independent student research · Read-only evidence · No live models, database writes, forum posts or device execution.</footer></body></html>
'''


def outputs(root=ROOT):
    data = summarize(read_inputs(root))
    return {'method-analysis.html': render(data).encode('utf-8'),
            'method-analysis.json': (json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode('utf-8')}


def build(root=ROOT, check=False):
    rendered = outputs(root)  # Validate every input and render both before any output write.
    destinations = {name: fixed_path(root, OUTPUT / name) for name in rendered}
    if check:
        require(all(path.is_file() and path.read_bytes() == rendered[name] for name, path in destinations.items()),
                'Generated method report is stale')
    else:
        for name, path in destinations.items():
            path.write_bytes(rendered[name])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    try:
        build(check=args.check)
    except (ValueError, KeyError, TypeError, OSError) as error:
        parser.exit(1, f'Method report rejected: {error}\n')
    print('Method report matches reviewed historical evidence.')
