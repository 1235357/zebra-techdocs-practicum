"""Create a private, static review artifact; never publish or activate app data."""
import argparse
from html import escape
from pathlib import Path
import sys
from backend.contracts import StartupError, strict_json
from backend.research_contracts import MAX_BYTES, load_research
from backend.review_sidecar import validate_sidecar


def render_review(projection, sidecar):
    result = validate_sidecar(sidecar, projection)
    case = next(c for c in projection['cases'] if c['id'] == sidecar['caseId'])
    run = next(r for r in case['runs'] if r['id'] == sidecar['runId'])
    condition = next(c for c in case['conditions'] if c['id'] == sidecar['conditionId'])
    e = lambda value: escape(str(value), quote=True)
    cards = []
    for claim in sidecar['claims']:
        assessments = ''.join('<li><strong>' + e(a['reviewerId']) + ' · ' + e(a['verdict']) + '</strong><p>' + e(a['scope']) + '</p><p>' + e(a['reason']) + '</p></li>' for a in claim['assessments'])
        state = 'UNRESOLVED · assessments disagree' if claim['rootAdjudication']['needed'] else 'Two recorded assessments agree · not proof of truth'
        cards.append('<article><h3>' + e(claim['id']) + '</h3><p class="status">' + state + '</p><h4>Exact output span</h4><pre>' + e(claim['exactOutputSpan']) + '</pre><p class="hash">Span SHA256: ' + e(claim['exactOutputSpanSha256']) + '</p><ul>' + assessments + '</ul><h4>Limits retained</h4><p>' + e(claim['limitations']) + '</p><p>' + e(claim['rootAdjudication']['reason']) + '</p><a rel="noopener noreferrer" href="' + e(claim['sourceUrl']) + '">Open versioned official source (external)</a></article>')
    return '''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><title>Zebra D1 · Selected evidence review</title>
<style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#f3f5f7;color:#152435;font:16px/1.6 system-ui,sans-serif}main{max-width:1020px;margin:auto;padding:28px 20px 70px}header{background:#152c43;color:white;padding:26px;border-radius:16px}h1{font-size:clamp(26px,5vw,38px);line-height:1.2;margin:8px 0 18px}h2{margin-top:30px}h3{margin:0;font-size:22px}h4{margin:16px 0 6px}a{color:#075d96;overflow-wrap:anywhere}a:focus-visible,summary:focus-visible{outline:3px solid #b86700;outline-offset:4px}.badge{display:inline-block;border:1px solid #91b3d1;border-radius:7px;padding:3px 9px;margin:3px 4px 3px 0}.warning{background:#fff4d9;border-left:5px solid #a56d00;padding:18px;margin:22px 0}.status{font-weight:650;color:#684700}article,details,.block{background:white;border:1px solid #d3dce4;border-radius:12px;padding:20px;margin:16px 0}summary{cursor:pointer;font-weight:700}pre{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font:14px/1.65 ui-monospace,monospace;background:#edf2f6;padding:15px;border-radius:8px;max-width:100%}.hash{font:12px/1.7 ui-monospace,monospace;overflow-wrap:anywhere}li{margin-bottom:16px}li p{margin:5px 0}small{font-size:14px}@media(max-width:520px){main{padding:16px 12px 40px}header,article,details,.block{padding:16px}ul{padding-left:20px}}@media print{body{background:white}article{break-inside:avoid}}
</style></head><body><main><header><small>LOCAL READ-ONLY ARTIFACT · No JavaScript, tracking or automatic external requests</small>
<h1>Zebra D1: recorded answer and selected evidence review</h1>
<span class="badge">COMPLETED observation</span><span class="badge">OBSERVATIONAL</span><span class="badge">IN_REVIEW</span><span class="badge">Hardware NOT_RUN</span></header>
<section class="warning"><strong>Only ''' + e(result['selectedClaims']) + ''' selected statements are reviewed, not the whole answer.</strong><p>Semantic accuracy is NOT_ESTABLISHED. Reviewer reasons are root summaries, not verbatim transcripts. Agreement does not prove correctness. Sources are versioned URLs only, with no captured source snapshot; citation cards do not certify the complete tool history.</p><p>未完成整份答案评分或设备验收。下方展示留存的可见回答，表示方式、完整性及删节说明见下方。补充评审不会改写模型输入或替代真实验证。</p></section>
<section class="block"><h2>Observation identity</h2><p>Case: ''' + e(case['id']) + ' · Run: ' + e(run['id']) + '</p><p>Displayed model: ' + e(run['modelDisplay']) + ' · Exact model version: ' + e(run['exactModelVersion'] or 'UNKNOWN') + '</p><p>Run observed: ' + e(run['observedAt']) + ' · Selected review recorded: ' + e(sidecar['observedAt']) + '</p><p class="hash">Input SHA256: ' + e(sidecar['modelInputSha256']) + '</p><p class="hash">Visible output SHA256: ' + e(sidecar['outputSha256']) + '</p><p>Default application data is unchanged. Seven-requirement outcomes are not completed by this selected review.</p></section><details><summary>Frozen public model input</summary><pre>' + e(condition['modelInputText']) + '</pre></details><details open><summary>Recorded visible model output</summary><p>Representation: ' + e(run['output']['representation']) + ' · Completeness: ' + e(run['output']['completeness']) + '</p><p>Redaction note: ' + e(run['output']['redactionNote'] or 'None recorded') + '</p><p>This is the retained published text, not raw provider transport.</p><pre>' + e(run['output']['publishedText']) + '</pre></details><h2>Selected post-run review (' + e(result['selectedClaims']) + ' statements)</h2><p>Unresolved selected statements: ' + e(result['unresolvedSelectedClaims']) + '. This is not a count of all unanswered questions or errors in the full response.</p>' + ''.join(cards) + '<footer><p>Generated from validated local evidence objects. No source fetching, device action, model call, upload or publication is performed by this renderer.</p></footer></main></body></html>'


def load_objects(sidecar_path, projection_path):
    with Path(sidecar_path).open('rb') as source:
        raw = source.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise StartupError('Sidecar too large')
    sidecar = strict_json(raw)
    projection = load_research(projection_path)
    validate_sidecar(sidecar, projection)
    return projection, sidecar


def main(argv=None):
    parser = argparse.ArgumentParser(description='Render a local selected-review HTML artifact; never overwrite an existing file.')
    parser.add_argument('sidecar'); parser.add_argument('projection'); parser.add_argument('output')
    args = parser.parse_args(argv)
    try:
        projection, sidecar = load_objects(args.sidecar, args.projection)
        html = render_review(projection, sidecar)
        with Path(args.output).open('x', encoding='utf-8') as target:
            target.write(html)
    except (OSError, ValueError, TypeError, KeyError, RecursionError, UnicodeError):
        print('Export rejected; verify inputs and choose a new writable output path.', file=sys.stderr)
        return 1
    print('Local HTML created. Full review remains IN_REVIEW; semantic accuracy NOT_ESTABLISHED.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
