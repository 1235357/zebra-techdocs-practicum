"""Build the fixed two-case report offline. This is presentation, not validation of answers.

Run from any directory with Python's standard library only:
    python -B research-platform/tools/build_mobile_evidence.py
    python -B research-platform/tools/build_mobile_evidence.py --check

The three input byte digests pin the reviewed PR32 snapshot. Any new source or
changed input needs separate review; this builder is not an arbitrary publisher.
No source archives, runtime database, model, device or network are accessed.
"""

import argparse
import hashlib
import html
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = Path("research/mobile-software-evidence-20261106")
OUTPUT = Path("research-platform/frontend/mobile-evidence")
DATASET_ID = "zebra-mobile-software-evidence-20261106-v1"
INPUT_SHA256 = {
    "dataset.json": "a71b673727c7f053b122148110780cbc4ba4543cfc89cd1d31a8c09606e0f69d",
    "question-only.json": "5264d6bdf89f4bf61f6bae4b094061e42668e2d908abdfef16271cfb5980d4d7",
    "sources.json": "28c4949f60dc968a9f040394996cf77e3cddfac806901a579c36d08ee9073680",
}
CASE_IDS = ("ZF-13bfdb2fe504ac65", "ZF-1b034c8f202807a0")
SAFE_HOSTS = frozenset(("developer.zebra.com", "techdocs.zebra.com"))
VERSION_ROLES = {
    "LINKED_DOCUMENT_VERSION_NOT_INSTALLED_VERSION": "Linked reference version; not the installed version",
    "UNKNOWN": "Not established by the original question",
    "QUESTION_AUTHOR_REPORTED_INSTALLED_NOT_RUNTIME_VERIFIED": "Question-reported installed version; not runtime-verified",
    "CURRENT_CAPTURE_OF_VERSIONED_DOCUMENT_NOT_HISTORICAL_SNAPSHOT": "Current capture of versioned documentation; not a historical page snapshot",
    "DOCUMENTED_CHANGE_THRESHOLD_NOT_REPORTER_INSTALLED_VERSION": "Documented change threshold; not the reporter’s installed version or a proven fix",
}
QUESTION_ROLES = frozenset((
    "LINKED_DOCUMENT_VERSION_NOT_INSTALLED_VERSION", "UNKNOWN",
    "QUESTION_AUTHOR_REPORTED_INSTALLED_NOT_RUNTIME_VERIFIED",
))
CLAIM_LABELS = {
    "DOCUMENTED_LIFECYCLE_STEP_NOT_PROVEN_FIX": "Documented lifecycle step; not a proven fix",
    "DOCUMENTED_READ_STEP_NOT_PROVEN_FIX": "Documented read step; not a proven fix",
    "PROFESSIONAL_SERIES_CONDITIONAL_REQUIREMENT": "Conditional requirement for Professional-series devices",
    "PATCH_VERSION_BOUNDARY": "Documented patch-version boundary; no resolution established",
}
# New report interpretation, not additions to the immutable source snapshot.
# These bounded risks and proposals are neither observed outcomes nor proven gaps.
REPORT_INTERPRETATION = {
    "ZF-13bfdb2fe504ac65": {
        "impact": (
            "A reader who sees only GetInstance could mistake scanner acquisition for a complete "
            "initialization sequence. The supplied question excerpt cannot establish whether the "
            "app implements the lifecycle steps or which component owns the scanner. That uncertainty "
            "could direct debugging toward the wrong part of the app; this is a potential risk, not "
            "an observed developer or device outcome."
        ),
        "proposal": (
            "First request the full initialization, status-handler, read and pause/release code, "
            "installed EMDK, Android and DataWedge versions, and scanner ownership. Then assess "
            "whether a more prominent lifecycle checklist and ownership notes would help readers "
            "connect the tutorial’s existing steps. The tutorial already describes a complete "
            "lifecycle; no missing step or confirmed documentation defect is claimed. This proposal "
            "has not been implemented or tested."
        ),
        "proposed_edits": (
            "In the linked EMDK for Xamarin 7.0 tutorial, propose a prominent lifecycle checklist "
            "with cross-links to its existing initialization, status, read and pause/release steps. "
            "The tutorial already contains these steps; this is a navigation proposal, not a missing-step claim.",
            "Propose a context-check note asking readers to confirm installed EMDK, Android and "
            "DataWedge versions, provide surrounding initialization code, and identify scanner ownership "
            "before interpreting the isolated GetInstance line.",
            "Ask Zebra to review the proposed wording and applicable versions. Seek an authorized "
            "device retest before describing a repair or resolution; neither the edits nor a successful "
            "retest are established here.",
        ),
    },
    "ZF-1b034c8f202807a0": {
        "impact": (
            "Conflating the question-reported DataWedge 8.1.39 with UI changes documented under "
            "8.1.45, or applying a Professional-series license condition without identifying the "
            "device series, could direct investigation toward the wrong version or licensing "
            "assumption. This is a potential interpretation risk; the missing UI option is not "
            "a proven licensing failure or software defect."
        ),
        "proposal": (
            "Consider an explicit applicability table separating DataWedge version, device series, "
            "license requirement and scanner/mode support. Before recommending a documentation "
            "change or repair, inspect historical page bytes, confirm the actual model and "
            "entitlement, and seek an authorized 8.1.39 UI/profile retest. This is an unimplemented "
            "proposal, not a confirmed documentation gap or a later-version fix."
        ),
        "proposed_edits": (
            "On the linked DataWedge 8.1 page, propose an applicability table separating device "
            "series, licensing conditions and scanner/mode support, with each entry tied to official "
            "evidence and submitted to Zebra for review.",
            "Propose a version note that distinguishes question-reported installed 8.1.39 from the "
            "documented 8.1.45 UI wording/change threshold. Check historical page evidence, where "
            "authorized and available, before describing what the reporter could have read.",
            "Ask Zebra to verify wording, version applicability and any later release-note evidence. "
            "Seek an authorized device retest before recording a fix or resolution; the absent UI "
            "option is not established as a licensing failure or a software defect.",
        ),
    },
}


def escaped(value):
    """Every source-derived string is plain text, including attribute values."""
    return html.escape(str(value), quote=True)


def safe_source_url(value):
    """Only canonical, plain HTTPS paths on the two reviewed Zebra hosts."""
    if not isinstance(value, str) or not value.isascii():
        raise ValueError("Source URL must be an ASCII string")
    if any(ord(char) <= 32 or ord(char) == 127 for char in value):
        raise ValueError("Source URL contains whitespace or control characters")
    try:
        parsed = urlsplit(value)
        valid = (
            parsed.scheme == "https" and value.startswith("https://")
            and parsed.netloc in SAFE_HOSTS and parsed.hostname in SAFE_HOSTS
            and parsed.username is None and parsed.password is None
            and parsed.port is None and not parsed.query and not parsed.fragment
            and re.fullmatch(r"/[A-Za-z0-9/_.,~-]*", parsed.path)
            and all(part not in (".", "..") for part in parsed.path.split("/"))
            and "?" not in value and "#" not in value
        )
    except ValueError as error:
        raise ValueError("Malformed source URL") from error
    if not valid:
        raise ValueError("Source URL is outside the reviewed HTTPS host/path boundary")
    return value


def source_link(url, label):
    return (f'<a href="{escaped(safe_source_url(url))}" target="_blank" '
            f'rel="noopener noreferrer external">{escaped(label)}'
            '<span class="sr-only"> (external source, opens a new tab)</span></a>')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def fixed_file(root, relative):
    """Reject symlink components for both input and generated output paths."""
    path = Path(root)
    for part in relative.parts:
        path = path / part
        require(not path.is_symlink(), "Symlink path is not allowed: " + str(relative))
    return path


def read_inputs(root=ROOT):
    payloads = {}
    raw = {}
    for name, expected in INPUT_SHA256.items():
        path = fixed_file(root, SNAPSHOT / name)
        require(path.is_file(), "Missing snapshot input: " + name)
        require(path.stat().st_size <= 128_000, "Oversized snapshot input: " + name)
        data = path.read_bytes()
        require(hashlib.sha256(data).hexdigest() == expected,
                "Reviewed snapshot digest mismatch: " + name)
        raw[name] = data
        payloads[name] = json.loads(data)
    return payloads["dataset.json"], payloads["question-only.json"], payloads["sources.json"], raw["question-only.json"]


def validate_boundaries(dataset, questions, sources):
    """Explicit guards complement byte pins and remain active with python -O."""
    require(dataset["dataset_id"] == questions["dataset_id"] == DATASET_ID,
            "Unexpected dataset identity")
    require(dataset["counts"] == {"cases": 2, "expert_gold": 0, "new_live_questions": 0, "verified_qa": 0},
            "Evidence counts cannot be promoted")
    require(tuple(case["record_id"] for case in dataset["cases"]) == CASE_IDS,
            "Only the two reviewed cases may be rendered")
    require(tuple(case["record_id"] for case in questions["cases"]) == CASE_IDS,
            "Question-only case identities differ")
    require(set(sources) == {"xamarin70", "datawedge81"}, "Unexpected documentation source")
    require(questions["input_kind"] == "QUESTION_ONLY_PARAPHRASES_NOT_ORIGINAL_VERBATIM",
            "Question-only provenance changed")
    for case, question in zip(dataset["cases"], questions["cases"]):
        require(case["gold"] is False and case["qa_admitted"] is False and case["expert_signoff"] is False,
                "No verified QA, gold or expert signoff is established")
        require(case["device_run"] == case["model_run"] == "NOT_RUN" and case["answer_correctness"] == "UNKNOWN",
                "No model or device execution or answer correctness is established")
        require(case["scope_status"] == "IN_SCOPE" and case["absolute_post_date"] is None,
                "Case scope or historical date boundary changed")
        safe_source_url(case["source_url"])
        require(question == {
            "record_id": case["record_id"], "question": case["question_summary"],
            "source_url": case["source_url"],
            "version_facts": [fact for fact in case["version_facts"] if fact["role"] in QUESTION_ROLES],
        }, "Question-only payload contains extra fields or differs from the reviewed projection")
        capture = case["source_capture"]
        require(capture["live_forum_refresh"] == "NOT_ATTEMPTED_AFTER_ROBOTS_HTTP403"
                and capture["source_review_is_not_answer_correctness"] is True,
                "Historical source review cannot be promoted to live or correct")
        for fact in case["version_facts"]:
            require(fact["role"] in VERSION_ROLES, "Unknown version role")
        for evidence in case["evidence"]:
            require(evidence["claim_type"] in CLAIM_LABELS, "Unknown evidence claim")
            require(evidence["document_id"] in case["documentation_ids"], "Cross-case evidence join")
            source = sources[evidence["document_id"]]
            require(evidence["source_html_sha256"] == source["body_sha256"]
                    and evidence["text_sha256"] == source["text_sha256"], "Evidence source binding changed")
    for source in sources.values():
        safe_source_url(source["url"])
        require(source["url"] == source["final_url"], "Unexpected final source URL")
        require(source["historical_page_at_question_date_verified"] is False
                and source["full_html_in_repository"] is False,
                "Historical coverage or source redistribution changed")


def version_rows(facts):
    return "\n".join(
        '<div class="version-row"><dt>' + escaped(fact["product"]) + '</dt><dd><strong>'
        + escaped(fact["value"] if fact["value"] is not None else "UNKNOWN")
        + '</strong><span>' + escaped(VERSION_ROLES[fact["role"]]) + '</span></dd></div>'
        for fact in facts
    )


def document_card(document_id, case, sources):
    source = sources[document_id]
    quotes = "\n".join(
        '<div class="quote"><p class="quote-label">' + escaped(CLAIM_LABELS[evidence["claim_type"]])
        + '</p><blockquote><p>' + escaped(evidence["quote"]) + '</p></blockquote></div>'
        for evidence in case["evidence"] if evidence["document_id"] == document_id
    )
    return f'''<div class="document-card">
  <div class="document-top"><span class="tag official">OFFICIAL DOCUMENTATION</span><span class="small">{escaped(source["document_version"])}</span></div>
  <h4>{source_link(source["url"], source["title"])}</h4>
  <p class="source-url">{escaped(source["url"])}</p>
  <p class="capture small">Captured <time datetime="{escaped(source["time_utc"])}">{escaped(source["time_utc"])}</time>. Current capture, not the page as seen when the question was posted.</p>
  {quotes}
</div>'''


def render_case(case, sources, number):
    record = escaped(case["record_id"])
    interpretation = REPORT_INTERPRETATION[case["record_id"]]
    proposed_edits = "\n".join('<li class="proposed-edit">' + escaped(step) + '</li>'
                               for step in interpretation["proposed_edits"])
    question_versions = version_rows([fact for fact in case["version_facts"] if fact["role"] in QUESTION_ROLES])
    document_versions = version_rows([fact for fact in case["version_facts"] if fact["role"] not in QUESTION_ROLES])
    if document_versions:
        document_versions = '<h4 class="version-heading">Documentation version boundaries</h4><dl class="versions">' + document_versions + '</dl>'
    documents = "\n".join(document_card(document_id, case, sources) for document_id in case["documentation_ids"])
    missing = "\n".join('<li>' + escaped(item) + '</li>' for item in case["missing_evidence"])
    comparison_route = "datawedge-comparison" if case["record_id"] == "ZF-1b034c8f202807a0" else "tc26-comparison"
    comparison = '<p><a href="/mobile-evidence/' + comparison_route + '/">Compare annotated source evidence with proposed reference-page wording →</a></p>'
    capture = case["source_capture"]
    subsystem = {"EMDK_BARCODE": "EMDK · Barcode lifecycle", "DATAWEDGE": "DataWedge · Configuration"}[case["primary_subsystem"]]
    return f'''<article class="case" id="{record}" aria-labelledby="title-{record}">
  <header class="case-header"><div class="case-number" aria-hidden="true">{number:02d}</div><div><p class="eyebrow">{escaped(subsystem)}</p><h2 id="title-{record}">{escaped(case["topic"])}</h2><p class="record-id">{record}</p></div></header>
  <section class="case-section" aria-labelledby="question-{record}">
    <div class="section-title"><span class="step" aria-hidden="true">A</span><h3 id="question-{record}">Original question report</h3><span class="tag neutral">PARAPHRASE</span></div>
    <p class="question-text">{escaped(case["question_summary"])}</p>
    <p class="small">Public-post paraphrase, not original verbatim text. {source_link(case["source_url"], "Open original forum source")}</p>
    <h4 class="version-heading">Reported / referenced versions</h4><dl class="versions">{question_versions}</dl>
    <p class="capture small">Forum snapshot: {escaped(capture["forum_snapshot_date"])} · Independent source review: {escaped(capture["independent_source_review_date"])} · Absolute post date: UNKNOWN.</p>
  </section>
  <section class="case-section historical" aria-labelledby="replies-{record}">
    <div class="section-title"><span class="step" aria-hidden="true">B</span><h3 id="replies-{record}">Historical replies</h3><span class="tag warning">UNVERIFIED</span></div>
    <p>{escaped(case["reply_summary"])}</p><p class="small">A respondent’s statement is not an established answer, official documentation, or a successful device retest.</p>
  </section>
  <section class="case-section" aria-labelledby="docs-{record}">
    <div class="section-title"><span class="step" aria-hidden="true">C</span><h3 id="docs-{record}">Official documentation evidence</h3><span class="tag official">CURRENT CAPTURE</span></div>
    {documents}{document_versions}
  </section>
  <section class="case-section assessment" aria-labelledby="assessment-{record}">
    <div class="section-title"><span class="step" aria-hidden="true">D</span><h3 id="assessment-{record}">Preliminary assessment</h3><span class="tag warning">NOT A PROVEN FIX</span></div>
    <p>{escaped(case["finding"])}</p>
    <div class="report-interpretation"><h4>Potential developer impact (not device-verified)</h4><p>{escaped(interpretation["impact"])}</p><h4>Suggested documentation / investigation improvement (proposal, not confirmed gap)</h4><p>{escaped(interpretation["proposal"])}</p><h4>Proposed edits: pending Zebra review; not implemented or API-validated</h4><p>These proposed edits have not been submitted to or approved by Zebra.</p><ol class="proposed-edits missing-list">{proposed_edits}</ol></div>
{comparison}
    <div class="resolution"><h4>Later-version resolution status</h4><strong class="status-code">NOT_VERIFIED</strong><p>No later-version resolution or device outcome is established by this snapshot. Next check: inspect relevant later release notes and version applicability, then seek an authorized retest. A version threshold alone does not establish a fix.</p></div>
    <h4>Missing evidence before a resolution claim</h4><ul class="missing-list">{missing}</ul>
    <dl class="case-status"><div><dt>Answer correctness</dt><dd>UNKNOWN</dd></div><div><dt>Expert signoff</dt><dd>NONE</dd></div><div><dt>Model run</dt><dd>NOT_RUN</dd></div><div><dt>Device run</dt><dd>NOT_RUN</dd></div></dl>
  </section>
  <footer class="case-footer"><span>Not admitted as verified QA or expert gold.</span><a href="#case-index">Back to case index ↑</a></footer>
</article>'''


def render_html(dataset, questions, sources):
    validate_boundaries(dataset, questions, sources)
    cases = "\n".join(render_case(case, sources, number) for number, case in enumerate(dataset["cases"], 1))
    case_links = "\n".join(
        f'<li><a href="#{escaped(case["record_id"])}"><span class="nav-number">{number:02d}</span>'
        f'<span>{escaped(case["topic"])}</span></a></li>'
        for number, case in enumerate(dataset["cases"], 1)
    )
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="referrer" content="no-referrer">
  <meta name="description" content="Two historical Zebra mobile-software questions, current official documentation, and explicit evidence limits. No verified fix or model or device run.">
  <title>Mobile software evidence report · Zebra research prototype</title>
  <link rel="stylesheet" href="/mobile-evidence/style.css">
</head>
<body>
  <a class="skip-link" href="#report">Skip to evidence report</a>
  <header class="site-header"><a class="brand" href="/" aria-label="Back to research demo"><span class="brand-mark" aria-hidden="true">E /</span><span>Research prototype<span class="brand-subtitle">Zebra public-source evidence</span></span></a><a class="back-link" href="/">← Back to demo</a></header>
  <main id="report">
    <section class="hero" aria-labelledby="report-title">
      <div><p class="eyebrow">READ-ONLY REPORT / 06 NOV 2026</p><h1 id="report-title">Two questions.<br>Evidence with limits.</h1><p class="hero-description">Follow two mobile-software questions from the reported problem to the available documentation. Keep historical replies, version facts and preliminary interpretation separate.</p><div class="hero-tags"><span class="tag neutral">EMDK FOR XAMARIN</span><span class="tag neutral">DATAWEDGE</span></div></div>
      <aside class="boundary-card" aria-labelledby="boundary-title"><p class="eyebrow">READ THIS FIRST</p><h2 id="boundary-title">Source evidence<br>is not a verified fix.</h2><p>These are two selected historical questions, not a live feed, representative sample or completed evaluation.</p><ul><li>No model or device runs</li><li>No verified answers or expert gold</li><li>Not customer accepted</li></ul><a href="#evidence-boundaries">See the evidence boundaries ↓</a></aside>
    </section>
    <section class="metrics" aria-label="Evidence status counts"><div><strong>2</strong><span>Historical cases</span></div><div><strong>0</strong><span>Verified QA</span></div><div><strong>0</strong><span>Expert gold</span></div><div><strong>0</strong><span>Model / device runs</span></div></section>
    <div class="report-layout">
      <nav id="case-index" class="case-index" aria-labelledby="index-title"><p class="eyebrow">READ THE REPORT</p><h2 id="index-title">Case index</h2><ol>{case_links}</ol><div class="index-secondary"><h3>Documentation proposals</h3><a href="/documentation-proposals/#ZF-5fa823583b6e52d5">AppManager installation source</a><a href="/documentation-proposals/#ZF-16e8ae12dd7704f0">DataWedge Instant Reporting</a><a href="/documentation-proposals/#ZF-2d4d077ffd880919">DataWedge 6.2 broadcast delivery: documentation review</a><a href="/documentation-proposals/#ZF-b0ecae85e7c986ea">EHS Wi-Fi settings access</a><a href="/documentation-proposals/#ZF-bcf0e6c203210172">Proposed addition: choosing EMDK versions</a><p class="small">Separate editorial material. No additions to the mobile dataset or model inputs.</p></div><div class="index-secondary"><a href="#evidence-boundaries">Evidence boundaries</a><a href="#question-download">Question-only download</a></div><p class="index-note">Read top to bottom: reported problem → historical reply → official evidence → what is still unknown.</p></nav>
      <div class="case-list">{cases}</div>
    </div>
    <section id="evidence-boundaries" class="boundaries" aria-labelledby="boundaries-title"><div><p class="eyebrow">PROVENANCE &amp; LIMITS</p><h2 id="boundaries-title">What this report establishes</h2><p>Traceable, version-bounded source review. It does not establish answer correctness, a working repair, customer acceptance or production readiness.</p></div><div class="boundary-grid"><section><h3>Historical forum material</h3><p>Question paraphrases and reply summaries come from the supplied 2026-10-26 forum snapshot, reviewed on 2026-11-06. Absolute post dates are unknown. No new live questions were collected. A robots endpoint returned HTTP 403; live forum refresh was not attempted after that denial.</p></section><section><h3>Current official captures</h3><p>The two official TechDocs pages were captured successfully on 2026-11-06. Versioned URLs and current wording do not reconstruct the pages as seen at the original question dates. Later release-note resolution remains NOT_VERIFIED.</p></section><section><h3>Scope and selection</h3><p><strong>Included:</strong> {escaped(dataset["scope"]["included"])}.</p><p><strong>Excluded:</strong> {escaped(dataset["scope"]["excluded"])}.</p><p><strong>Selection:</strong> {escaped(dataset["scope"]["selection"])}.</p></section><section><h3>Read-only by construction</h3><p>This report has no scripts, model inputs, forms, storage, database calls or automatic external requests. It includes no raw archives, customer materials, author/contact data or private notes. External source links open only when selected.</p></section></div></section>
    <section id="question-download" class="download" aria-labelledby="download-title"><div><p class="eyebrow">SEPARATE QUESTION-ONLY ARTIFACT</p><h2 id="download-title">Inspect the questions without the report.</h2><p>The JSON is an exact byte-copy of the reviewed question-only snapshot: paraphrases and question-reported or linked-reference version facts. It excludes historical replies, assessments, official evidence quotations and the documentation-derived 8.1.45 boundary.</p><p class="download-warning"><strong>Not a blind holdout.</strong> These two cases and their reports are already visible together. The download is not automatically submitted to any model and makes no training, evaluation or unseen-case claim.</p></div><div class="download-action"><a class="download-button" href="/mobile-evidence/question-only.json" download="question-only.json">Download question-only JSON ↓</a><span class="small">2 questions · static JSON · no answers</span></div></section>
  </main>
  <footer class="site-footer"><p>Independent student research prototype. Not official Zebra support; not affiliated with or endorsed by Zebra.</p><p>Dataset: <span class="dataset-id">{escaped(dataset["dataset_id"])}</span> · Verified QA: 0 · Expert gold: 0 · Customer acceptance: NOT_VERIFIED</p><a href="/">Return to the research demo →</a></footer>
</body>
</html>
'''


STYLE = '''/* Generated by tools/build_mobile_evidence.py. No external assets or runtime. */
:root { color-scheme: light; --ink: #142d35; --muted: #50646a; --teal: #146859; --paper: #f4f6f2; --line: #d8e1dc; --gold: #79501b; }
* { box-sizing: border-box; }
html { scroll-padding-top: 24px; }
body { margin: 0; color: var(--ink); background: var(--paper); font: 16px/1.65 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
a { color: var(--teal); text-underline-offset: 4px; text-decoration-thickness: 1px; overflow-wrap: anywhere; }
a:hover { text-decoration-thickness: 2px; }
a:focus-visible { outline: 3px solid #a45a00; outline-offset: 5px; border-radius: 2px; }
h1, h2, h3, h4, p, ul, ol, dl, blockquote { margin: 0; }
h1, h2, h3, h4 { line-height: 1.25; }
p + p { margin-top: 12px; }
ul, ol { padding-left: 22px; }
li + li { margin-top: 7px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
.skip-link { position: absolute; z-index: 5; top: -100px; left: 20px; padding: 12px 18px; background: white; }
.skip-link:focus { top: 14px; }
.site-header, main, .site-footer { width: min(1280px, calc(100% - 80px)); margin-inline: auto; }
.site-header { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding-block: 26px; border-bottom: 1px solid var(--line); }
.brand { display: flex; align-items: center; gap: 12px; color: var(--ink); font-size: 15px; font-weight: 750; line-height: 1.35; text-decoration: none; }
.brand-mark { display: grid; place-items: center; width: 44px; height: 44px; flex-shrink: 0; color: white; background: var(--ink); border-radius: 12px; font-size: 21px; letter-spacing: -3px; padding-right: 3px; }
.brand-subtitle { display: block; margin-top: 3px; color: var(--muted); font-size: 12px; font-weight: 500; }
.back-link { font-size: 13px; font-weight: 650; white-space: nowrap; }
.hero { display: grid; grid-template-columns: 1.5fr 1fr; align-items: center; gap: 66px; padding-block: 66px 48px; }
.eyebrow { font-size: 11px; font-weight: 750; letter-spacing: .13em; line-height: 1.5; }
.hero .eyebrow { color: var(--teal); }
h1 { margin-top: 18px; font-size: clamp(36px, 4.4vw, 61px); line-height: 1.06; letter-spacing: -.055em; font-weight: 760; }
.hero-description { max-width: 610px; margin-top: 22px; color: var(--muted); font-size: 17px; }
.hero-tags { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 24px; }
.tag { display: inline-block; padding: 4px 9px; border: 1px solid transparent; border-radius: 5px; font-size: 10px; font-weight: 750; letter-spacing: .045em; line-height: 1.5; }
.tag.neutral { background: #e7ece8; color: #3c5559; }
.tag.warning { color: #704607; background: #f9eccc; border-color: #ead6a6; }
.tag.official { color: #0c594c; background: #e3f1e9; border-color: #c6dfd0; }
.boundary-card { padding: 30px 32px; background: var(--ink); color: #eaf2ee; border-radius: 16px; }
.boundary-card .eyebrow { color: #add7bd; }
.boundary-card h2 { margin-top: 15px; font-size: 27px; letter-spacing: -.025em; }
.boundary-card p:not(.eyebrow) { margin-top: 17px; font-size: 14px; color: #d0ddd9; }
.boundary-card ul { margin: 18px 0; font-size: 13px; }
.boundary-card a { color: #c2e5d2; font-size: 12px; font-weight: 650; }
.metrics { display: grid; grid-template-columns: repeat(4, 1fr); padding-block: 22px; margin-bottom: 48px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.metrics div { display: flex; align-items: center; gap: 14px; padding: 0 26px; border-left: 1px solid var(--line); }
.metrics div:first-child { padding-left: 0; border-left: 0; }
.metrics strong { font-size: 36px; font-weight: 650; line-height: 1.25; letter-spacing: -.05em; }
.metrics span { color: var(--muted); font-size: 13px; line-height: 1.4; }
.report-layout { display: grid; grid-template-columns: 224px minmax(0, 1fr); align-items: start; gap: 40px; }
.case-index { position: sticky; top: 28px; padding-top: 8px; }
.case-index .eyebrow { color: var(--muted); font-size: 10px; }
.case-index h2 { font-size: 20px; margin-top: 9px; }
.case-index ol { margin-top: 23px; padding: 0; list-style: none; }
.case-index li + li { margin-top: 10px; }
.case-index li a { display: flex; gap: 10px; align-items: baseline; padding: 12px; border: 1px solid var(--line); border-radius: 8px; color: var(--ink); font-size: 12px; line-height: 1.5; text-decoration: none; background: #fcfdfa; }
.case-index li a:hover { border-color: var(--teal); }
.nav-number { color: var(--teal); font-size: 11px; font-weight: 750; }
.index-secondary { display: grid; gap: 12px; margin-top: 24px; font-size: 12px; }
.index-note { margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--line); color: var(--muted); font-size: 12px; }
.case-list { display: grid; gap: 32px; min-width: 0; }
.case { background: #fff; border: 1px solid #d2dfd7; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 18px #142d3505; scroll-margin-top: 24px; }
.case:target { border-color: var(--teal); }
.case-header { display: flex; align-items: flex-start; gap: 18px; padding: 28px 32px; background: #edf3ef; border-bottom: 1px solid var(--line); }
.case-number { display: grid; place-items: center; flex-shrink: 0; width: 42px; height: 42px; background: #dceae1; color: var(--teal); border-radius: 10px; font-size: 17px; font-weight: 750; }
.case-header .eyebrow { color: var(--teal); font-size: 10px; }
.case-header h2 { margin-top: 8px; max-width: 650px; font-size: 24px; letter-spacing: -.025em; }
.record-id, .dataset-id { font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; overflow-wrap: anywhere; }
.record-id { margin-top: 12px; color: var(--muted); font-size: 11px; }
.case-section { padding: 28px 32px; border-bottom: 1px solid #e2e8e4; }
.case-section p { font-size: 14px; }
.section-title { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-bottom: 17px; }
.section-title h3 { margin-right: auto; font-size: 16px; }
.step { display: grid; place-items: center; width: 24px; height: 24px; border: 1px solid #d6e0d9; border-radius: 50%; color: var(--muted); font-size: 10px; font-weight: 700; }
.case-section .question-text { font-size: 16px; line-height: 1.75; }
.small, .case-section .small { font-size: 12px; color: var(--muted); }
.version-heading { margin-top: 23px; margin-bottom: 10px; font-size: 12px; }
.versions { border-top: 1px solid #e4eae6; }
.version-row { display: grid; grid-template-columns: minmax(130px, 1fr) 2fr; gap: 16px; padding: 12px 0; border-bottom: 1px solid #e4eae6; font-size: 12px; }
.version-row dt { color: var(--muted); }
.version-row dd { margin: 0; }
.version-row strong { font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; font-size: 12px; }
.version-row span { display: block; margin-top: 3px; color: var(--muted); font-size: 11px; }
.capture { margin-top: 14px; overflow-wrap: anywhere; }
.historical { background: #fffaf0; }
.historical .step { border-color: #decfae; color: var(--gold); }
.document-card { padding: 18px 20px; border: 1px solid #d3e3da; border-radius: 9px; background: #f9fcf9; }
.document-top { display: flex; justify-content: space-between; flex-wrap: wrap; align-items: center; gap: 8px; }
.document-card h4 { margin-top: 14px; font-size: 15px; }
.case-section .source-url { margin-top: 7px; color: var(--muted); font-size: 10px; overflow-wrap: anywhere; }
.quote { margin-top: 18px; padding-top: 16px; border-top: 1px solid #dfe9e2; }
.case-section .quote-label { font-size: 10px; color: var(--muted); font-weight: 650; }
blockquote { margin-top: 8px; padding-left: 12px; border-left: 2px solid #7ea991; }
blockquote p { font-size: 13px; }
.assessment h4 { font-size: 13px; }
.report-interpretation { margin-top: 22px; padding-top: 19px; border-top: 1px solid var(--line); }
.report-interpretation h4 { margin-bottom: 10px; }
.report-interpretation p + h4 { margin-top: 20px; }
.report-interpretation p { color: #354e55; font-size: 13px; }
.resolution { padding: 18px 20px; margin: 21px 0; background: #f3f5f3; border: 1px solid #dce3dc; border-radius: 8px; }
.resolution h4 { display: inline; margin-right: 10px; }
.status-code { display: inline-block; margin-top: 5px; color: #704607; font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; font-size: 12px; }
.resolution p { margin-top: 10px; color: var(--muted); font-size: 12px; }
.missing-list { margin-top: 13px; font-size: 13px; color: #354e55; }
.case-status { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-top: 25px; padding-top: 18px; border-top: 1px solid var(--line); }
.case-status dt { font-size: 10px; color: var(--muted); }
.case-status dd { margin: 5px 0 0; font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; font-size: 11px; }
.case-footer { display: flex; align-items: center; justify-content: space-between; gap: 15px; flex-wrap: wrap; padding: 15px 32px; color: var(--muted); background: #fafcf9; font-size: 11px; }
.boundaries { display: grid; grid-template-columns: .85fr 2fr; gap: 50px; margin-top: 60px; padding: 40px 0; border-top: 1px solid var(--line); }
.boundaries h2 { margin: 13px 0 16px; font-size: 27px; letter-spacing: -.03em; }
.boundaries p { font-size: 13px; color: var(--muted); }
.boundary-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
.boundary-grid h3 { margin-bottom: 11px; font-size: 14px; }
.download { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 35px; padding: 32px; border: 1px solid #c8dacf; border-radius: 12px; background: #eaf1eb; margin-bottom: 48px; }
.download h2 { margin: 13px 0; font-size: 24px; letter-spacing: -.025em; }
.download p:not(.eyebrow) { max-width: 750px; font-size: 13px; color: #3f5759; }
.download-warning { margin-top: 12px; }
.download-action { display: flex; flex-direction: column; align-items: flex-start; gap: 11px; }
.download-button { display: inline-block; padding: 14px 18px; border-radius: 6px; background: var(--teal); color: white; font-size: 12px; font-weight: 700; text-decoration: none; }
.download-button:hover { background: #105849; text-decoration: underline; }
.site-footer { border-top: 1px solid var(--line); padding: 26px 0 40px; color: var(--muted); font-size: 11px; }
.site-footer p + p { margin-top: 6px; }
.site-footer > a { display: inline-block; margin-top: 15px; }
@media (max-width: 1100px) {
  .site-header, main, .site-footer { width: calc(100% - 48px); }
  .hero { gap: 32px; }
  .report-layout { grid-template-columns: 185px minmax(0, 1fr); gap: 24px; }
  .case-header, .case-section { padding: 24px; }
  .case-header h2 { font-size: 22px; }
  .metrics div { padding-inline: 20px; }
  .download { grid-template-columns: 1fr; gap: 24px; }
}
@media (max-width: 800px) {
  .hero { grid-template-columns: 1fr; padding-block: 38px 30px; gap: 28px; }
  h1 { font-size: 48px; }
  .boundary-card { padding: 26px; }
  .boundary-card h2 br { display: none; }
  .metrics { margin-bottom: 30px; }
  .metrics div { flex-direction: column; align-items: flex-start; gap: 6px; padding-inline: 18px; }
  .metrics strong { font-size: 30px; }
  .metrics span { font-size: 11px; }
  .report-layout { grid-template-columns: 1fr; gap: 26px; }
  .case-index { position: static; }
  .case-index ol { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 15px; }
  .case-index li + li { margin-top: 0; }
  .case-index li a { height: 100%; }
  .index-secondary { display: flex; flex-wrap: wrap; gap: 18px; margin-top: 14px; }
  .index-note { display: none; }
  .boundaries { grid-template-columns: 1fr; gap: 26px; margin-top: 35px; }
}
@media (max-width: 480px) {
  .site-header, main, .site-footer { width: calc(100% - 32px); }
  .site-header { padding-block: 19px; gap: 14px; }
  .brand { font-size: 12px; gap: 9px; }
  .brand-subtitle { font-size: 9px; }
  .brand-mark { width: 34px; height: 34px; border-radius: 9px; font-size: 18px; }
  .back-link { font-size: 11px; }
  h1 { font-size: 40px; }
  .hero-description { font-size: 15px; }
  .boundary-card h2 { font-size: 24px; }
  .metrics { grid-template-columns: repeat(2, 1fr); gap: 20px 0; }
  .metrics div { flex-direction: row; align-items: center; gap: 14px; padding-inline: 16px; }
  .metrics div:nth-child(odd) { border-left: 0; padding-left: 0; }
  .case-index ol { grid-template-columns: 1fr; }
  .case-header { padding: 22px 18px; gap: 12px; }
  .case-number { width: 32px; height: 32px; font-size: 14px; border-radius: 7px; }
  .case-header h2 { font-size: 20px; }
  .case-section { padding: 23px 18px; }
  .section-title { gap: 8px; }
  .section-title h3 { font-size: 15px; flex-basis: calc(100% - 34px); }
  .section-title .tag { margin-left: 32px; }
  .version-row { grid-template-columns: 1fr; gap: 5px; }
  .document-card { padding: 16px 14px; }
  .case-status { grid-template-columns: 1fr 1fr; }
  .case-footer { padding-inline: 18px; }
  .boundary-grid { grid-template-columns: 1fr; }
  .download { padding: 25px 20px; }
  .download h2 { font-size: 22px; }
}
@media print {
  body { background: white; font-size: 11pt; }
  .site-header, main, .site-footer { width: 100%; }
  .skip-link, .back-link, .case-index, .download-action, .case-footer a { display: none; }
  .hero { grid-template-columns: 1fr; padding-block: 20px; }
  h1 { font-size: 32pt; }
  .boundary-card { color: var(--ink); background: white; border: 1px solid var(--line); }
  .boundary-card p:not(.eyebrow), .boundary-card .eyebrow, .boundary-card a { color: var(--ink); }
  .report-layout, .boundaries, .download { display: block; }
  .case { box-shadow: none; margin-bottom: 24px; }
  .case-header, .section-title { break-after: avoid; }
  .quote, .version-row, .resolution { break-inside: avoid; }
  .boundaries > div + div { margin-top: 20px; }
}
'''


def expected_artifacts(root=ROOT):
    dataset, questions, sources, question_bytes = read_inputs(root)
    return {
        "index.html": render_html(dataset, questions, sources).encode("utf-8"),
        "style.css": STYLE.encode("utf-8"),
        "question-only.json": question_bytes,
    }


def build(root=ROOT, check=False):
    artifacts = expected_artifacts(root)
    targets = {name: fixed_file(root, OUTPUT / name) for name in artifacts}
    # Preflight all destinations before creating or replacing any generated file.
    for name, target in targets.items():
        require(not target.exists() or target.is_file(), "Output is not a regular file: " + name)
    if check:
        stale = [name for name, target in targets.items()
                 if not target.is_file() or target.read_bytes() != artifacts[name]]
        require(not stale, "Generated output is missing or stale: " + ", ".join(stale))
    else:
        for name, target in targets.items():
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(artifacts[name])
    return tuple(artifacts)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify exact generated bytes without writing")
    args = parser.parse_args(argv)
    try:
        outputs = build(check=args.check)
    except (OSError, ValueError, KeyError, TypeError) as error:
        print("Mobile evidence report: " + str(error), file=sys.stderr)
        return 1
    print(("CHECKED" if args.check else "GENERATED") + ": " + ", ".join(outputs))
    print("2 historical cases; 0 verified QA; 0 expert gold; no model or device runs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
