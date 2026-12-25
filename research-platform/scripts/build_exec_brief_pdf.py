#!/usr/bin/env python3
"""Render self-hosted 2-page Sunlit Paper 2.0 Executive Brief PDF from corpus-v2.json.

Uses Playwright Chromium page.pdf() with embedded local Newsreader + Atkinson
fonts (zero network fetches, zero external CDN dependencies) and exact two-page
US Letter pagination.

Usage:
    python research-platform/scripts/build_exec_brief_pdf.py
"""

from __future__ import annotations

import base64
import html
import json
import pathlib
import sys
import tempfile

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
RP_ROOT = SCRIPT_DIR.parent
DR_ROOT = RP_ROOT / "frontend" / "document-reader"
FONTS_DIR = DR_ROOT / "fonts"
CORPUS_PATH = DR_ROOT / "corpus-v2.json"
OUT_PDF = DR_ROOT / "Zebra_Executive_Brief_2p.pdf"


def font_data_uri(filename: str) -> str:
    data = (FONTS_DIR / filename).read_bytes()
    return f"data:font/woff2;base64,{base64.b64encode(data).decode('ascii')}"


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def build_pattern_svg(patterns: list[dict]) -> str:
    width = 510
    bar_x = 148
    bar_w = 304
    row_h = 22
    top_y = 4
    total_h = top_y + len(patterns) * row_h + 18
    max_total = max(p["total"] for p in patterns)

    colors = {
        "candidate_edit": "#002fa7",
        "keep_guide": "#155e4a",
        "needs_evidence": "#8c5a18",
        "draft_note_fix": "#9e3b28",
    }
    labels = [
        ("candidate_edit", "Candidate edit (31)"),
        ("keep_guide", "Keep guide (14)"),
        ("needs_evidence", "More evidence (8)"),
        ("draft_note_fix", "Draft note fix (1)"),
    ]

    rows_svg: list[str] = []
    for i, p in enumerate(patterns):
        y = top_y + i * row_h
        rows_svg.append(
            f'<text x="0" y="{y + 11.5}" font-family="Atkinson Next" font-size="9" '
            f'font-weight="600" fill="#16181a">{esc(p["name"])}</text>'
        )
        cx = bar_x
        out = p["outcomes"]
        for key in ("candidate_edit", "keep_guide", "needs_evidence", "draft_note_fix"):
            val = int(out.get(key, 0))
            if val <= 0:
                continue
            seg_w = (val / max_total) * bar_w
            rows_svg.append(
                f'<rect x="{cx:.1f}" y="{y + 2}" width="{max(seg_w - 1.2, 2.0):.1f}" height="13" '
                f'rx="2" fill="{colors[key]}"/>'
            )
            if seg_w >= 13:
                rows_svg.append(
                    f'<text x="{cx + seg_w / 2:.1f}" y="{y + 11.2}" text-anchor="middle" '
                    f'font-family="Atkinson Mono" font-size="7.6" font-weight="700" fill="#fbfaf8">{val}</text>'
                )
            cx += seg_w
        rows_svg.append(
            f'<text x="{bar_x + bar_w + 10}" y="{y + 11.5}" font-family="Atkinson Mono" '
            f'font-size="8.6" font-weight="600" fill="#16181a">{p["total"]}/54</text>'
        )

    leg_y = top_y + len(patterns) * row_h + 12
    leg_x = 0.0
    leg_svg: list[str] = []
    for key, text in labels:
        leg_svg.append(
            f'<rect x="{leg_x:.1f}" y="{leg_y - 6.5}" width="7.5" height="7.5" rx="1.5" fill="{colors[key]}"/>'
        )
        leg_svg.append(
            f'<text x="{leg_x + 11:.1f}" y="{leg_y}" font-family="Atkinson Next" '
            f'font-size="7.8" fill="#4b5056">{esc(text)}</text>'
        )
        leg_x += 128 if key != "draft_note_fix" else 110

    return (
        f'<svg viewBox="0 0 {width} {total_h}" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="Core 54 cases by pattern and editorial action">'
        + "".join(rows_svg + leg_svg)
        + "</svg>"
    )


def build_cohort_svg(totals: dict) -> str:
    segs = [
        ("Core 54", totals["netNewCounts"]["core54"], "#002fa7"),
        ("Pilot 50", totals["netNewCounts"]["pilot50"], "#155e4a"),
        ("Title 107", totals["netNewCounts"]["title107_urls"], "#4e4480"),
        ("Tgt 7", totals["netNewCounts"]["targeted7"], "#7d5612"),
        ("Har 7", totals["netNewCounts"]["harness9"], "#9e3b28"),
    ]
    total = sum(v for _, v, _ in segs)
    width = 356
    bar_w = 356
    parts: list[str] = []
    cx = 0.0
    for label, val, col in segs:
        sw = (val / total) * bar_w
        parts.append(
            f'<rect x="{cx:.1f}" y="2" width="{max(sw - 1.5, 4.0):.1f}" height="16" rx="2.5" fill="{col}"/>'
        )
        if sw >= 38:
            parts.append(
                f'<text x="{cx + sw / 2:.1f}" y="13" text-anchor="middle" font-family="Atkinson Mono" '
                f'font-size="8" font-weight="600" fill="#fbfaf8">{val}</text>'
            )
        cx += sw

    lx = 0.0
    for label, val, col in segs:
        parts.append(f'<rect x="{lx:.1f}" y="26" width="7" height="7" rx="1.5" fill="{col}"/>')
        parts.append(
            f'<text x="{lx + 10:.1f}" y="32.5" font-family="Atkinson Next" font-size="7.6" fill="#4b5056">'
            f"{esc(label)}</text>"
        )
        lx += 72 if val >= 50 else 58

    return (
        f'<svg viewBox="0 0 {width} 36" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="225 unique Zebra forum URLs across 5 deduplicated layers">'
        + "".join(parts)
        + "</svg>"
    )


def build_html(corpus: dict) -> str:
    totals = corpus["totals"]
    limits = corpus["honestLimits"]
    lh = limits["linkHealthSummary"]
    patterns = corpus["patterns"]
    findings = corpus["liveFindings"]
    swarm = corpus["liveSwarmHighlight"]
    glossary = corpus["vocabGlossary"]

    f_news_n = font_data_uri("newsreader-normal.woff2")
    f_news_i = font_data_uri("newsreader-italic.woff2")
    f_atk_n = font_data_uri("AtkinsonHyperlegibleNext-Variable.woff2")
    f_atk_i = font_data_uri("AtkinsonHyperlegibleNext-Italic-Variable.woff2")
    f_mono = font_data_uri("AtkinsonHyperlegibleMono-Variable.woff2")

    pattern_svg = build_pattern_svg(patterns)
    cohort_svg = build_cohort_svg(totals)

    writer_cards_html = []
    for p in patterns:
        la = p["leaveAloneExample"]
        writer_cards_html.append(
            f"""
            <article class="writer-card" style="border-top: 2px solid {esc(p['colorHex'])};">
              <div class="wc-head">
                <span class="wc-name">{esc(p['name'])}</span>
                <span class="wc-count mono" style="color:{esc(p['colorHex'])};">{p['total']}/54</span>
              </div>
              <p class="wc-def">{esc(p['definition'])}</p>
              <p class="wc-check"><strong>Writer check:</strong> {esc(p['writerCheck'])}</p>
              <p class="wc-keep"><strong>Leave alone:</strong> {esc(la['title'])} — {esc(la['why'])}</p>
            </article>
            """
        )

    short_findings_rows = []
    finding_notes = {
        1: ("Target URI rule says \"source file\" for remote uploads.", "Eng check"),
        2: ("Step 4 conflates Enable (hw trigger) and Start (soft trigger).", "Copy edit"),
        3: ("Uppercase ButtonBar1.method() repeats across 50 module pages.", "1 template"),
        4: ("Spec GET_CONFIG_RESULT vs. sample RESULT_GET_CONFIG.", "Eng check"),
        5: ("Copied active-profile sentence under RESULT_SCANNER_STATUS.", "Copy edit"),
        6: ("Prose says string extra; spec lists EXTRA TYPE: Bundle.", "Eng check"),
        7: ("Prose says String[]; sample reads ArrayList&lt;Bundle&gt;.", "Eng check"),
        8: ("Sample reads PROFILE_ENABLED / SCANNER_FIRMWARE omitted above.", "Eng check"),
        9: ("EHS 8.0 → unpinned latest; SN 3.2 &amp; EMDK 3.1 banner hygiene.", "Pin/banner"),
    }
    for lf in findings:
        note, gate = finding_notes[lf["number"]]
        gate_cls = "tag-warn" if gate == "Eng check" else ("tag-accent" if gate == "1 template" else "tag-ok")
        title_short = lf["title"].split("·")[0].strip() if lf["number"] in (2, 3, 4, 5, 6, 7, 8) else lf["title"]
        if lf["number"] == 1:
            title_short = "StageNow &amp; MX FileMgr (Target URI)"
        elif lf["number"] == 2:
            title_short = "EB Feature Demo (Barcode Scanning)"
        elif lf["number"] == 3:
            title_short = "EB ButtonBar1–50 JS Casing"
        elif lf["number"] == 4:
            title_short = "DataWedge Get Config"
        elif lf["number"] == 5:
            title_short = "DataWedge Get Scanner Status"
        elif lf["number"] == 6:
            title_short = "DataWedge Get DataWedge Status"
        elif lf["number"] == 7:
            title_short = "DataWedge Enumerate Scanners"
        elif lf["number"] == 8:
            title_short = "DW Notify &amp; Version Info"
        elif lf["number"] == 9:
            title_short = "EHS 8.0 &amp; Legacy Banners"
        short_findings_rows.append(
            f"""
            <tr>
              <td class="mono muted">{lf['number']}</td>
              <td><strong>{title_short}</strong></td>
              <td class="mono small-cell">{esc(lf['editions'].replace('Enterprise Browser', 'EB').replace('DataWedge', 'DW'))}</td>
              <td>{note}</td>
              <td class="right"><span class="tag {gate_cls}">{esc(gate)}</span></td>
            </tr>
            """
        )

    top_vocab = [glossary[0], glossary[1], glossary[3], glossary[5], glossary[9]]
    short_ed_map = {
        "StageNow 5.4–5.14 · MX FileMgr": "SN 5.4–5.14 · MX",
        "DataWedge 7.3–15.0": "DW 7.3–15.0",
        "EB 1.7–Latest": "EB 1.7–Latest",
        "DataWedge 8.0–15.0": "DW 8.0–15.0",
        "EMDK for MAUI/Xamarin 9.0": "EMDK 9.0",
    }
    vocab_rows = "".join(
        f"""
        <tr>
          <td>{esc(v['devTerm'])}</td>
          <td><strong>{esc(v['officialTerm'])}</strong></td>
          <td class="mono small-cell">{esc(short_ed_map.get(v['edition'].split('(')[0].strip(), v['edition'].split('(')[0].strip()))}</td>
        </tr>
        """
        for v in top_vocab
    )

    broken_404_ids = ", ".join(x["id"] for x in limits["brokenDocs404"])
    broken_anc_ids = ", ".join(x["id"] for x in limits["brokenAnchors"])

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Zebra TechDocs Documentation Study — Executive Brief (2 Pages)</title>
<style>
  @font-face {{
    font-family: "Newsreader";
    src: url("{f_news_n}") format("woff2");
    font-weight: 400 700;
    font-style: normal;
  }}
  @font-face {{
    font-family: "Newsreader";
    src: url("{f_news_i}") format("woff2");
    font-weight: 400 700;
    font-style: italic;
  }}
  @font-face {{
    font-family: "Atkinson Next";
    src: url("{f_atk_n}") format("woff2");
    font-weight: 400 700;
    font-style: normal;
  }}
  @font-face {{
    font-family: "Atkinson Next";
    src: url("{f_atk_i}") format("woff2");
    font-weight: 400 700;
    font-style: italic;
  }}
  @font-face {{
    font-family: "Atkinson Mono";
    src: url("{f_mono}") format("woff2");
    font-weight: 400 700;
    font-style: normal;
  }}

  :root {{
    --paper: #fbfaf8;
    --surface: #f2f1ec;
    --line: #d5d5ce;
    --line-subtle: #e5e4de;
    --ink: #16181a;
    --body: #2c3136;
    --muted: #5a6066;
    --accent: #002fa7;
    --accent-soft: #ebf0fc;
    --ok: #155e4a;
    --ok-soft: #eaf4f0;
    --warn: #7d5612;
    --warn-soft: #fbf4e4;
    --danger: #9e3b28;
    --danger-soft: #fbeee8;
    --violet: #4e4480;
  }}

  @page {{
    size: letter;
    margin: 0;
  }}

  * {{
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }}

  html, body {{
    background: var(--paper);
    color: var(--body);
    font-family: "Atkinson Next", system-ui, sans-serif;
    font-size: 7.9pt;
    line-height: 1.34;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}

  .mono {{
    font-family: "Atkinson Mono", monospace;
    font-variant-numeric: tabular-nums;
  }}
  .muted {{ color: var(--muted); }}
  .right {{ text-align: right; }}

  .page {{
    width: 8.5in;
    height: 11in;
    padding: 0.36in 0.48in 0.30in;
    background: var(--paper);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
  }}
  .page:last-child {{
    page-break-after: auto;
    break-after: auto;
  }}

  .masthead {{
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    border-bottom: 1px solid var(--line);
    padding-bottom: 5pt;
    margin-bottom: 10pt;
    font-size: 6.9pt;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }}
  .masthead strong {{
    color: var(--ink);
    font-weight: 700;
  }}

  h1 {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 25.5pt;
    line-height: 1.03;
    letter-spacing: -0.03em;
    color: var(--ink);
    font-weight: 600;
    margin-bottom: 5pt;
  }}
  h1 em {{
    font-style: italic;
    color: var(--accent);
    position: relative;
    display: inline-block;
  }}
  .brush-line {{
    display: block;
    width: 100%;
    height: 5pt;
    margin-top: -2.5pt;
  }}

  .lead {{
    font-size: 9.1pt;
    line-height: 1.38;
    color: var(--body);
    max-width: 7.2in;
    margin-bottom: 9pt;
  }}

  .kpi-strip {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12pt;
    border-top: 1.4px solid var(--ink);
    border-bottom: 1px solid var(--line);
    padding: 7pt 0;
    margin-bottom: 9pt;
  }}
  .kpi-num {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 18pt;
    line-height: 1.02;
    color: var(--ink);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }}
  .kpi-label {{
    font-size: 7.4pt;
    font-weight: 700;
    color: var(--ink);
    margin-top: 2pt;
  }}
  .kpi-sub {{
    font-size: 6.7pt;
    color: var(--muted);
    line-height: 1.24;
  }}

  .outcomes {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14pt;
    margin-bottom: 9pt;
  }}
  .outcome {{
    border-left: 2.5px solid var(--accent);
    padding-left: 9pt;
    font-size: 7.8pt;
    line-height: 1.33;
  }}
  .outcome.ok {{
    border-left-color: var(--ok);
  }}
  .kicker {{
    font-size: 6.4pt;
    font-weight: 700;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: var(--accent);
    margin-bottom: 2pt;
  }}
  .outcome.ok .kicker {{ color: var(--ok); }}
  .outcome h2, .section-h {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 11.4pt;
    font-weight: 600;
    color: var(--ink);
    line-height: 1.18;
    margin-bottom: 2.5pt;
  }}
  .section-h {{
    font-size: 11.6pt;
    border-bottom: 1px solid var(--line-subtle);
    padding-bottom: 2.5pt;
    margin-bottom: 5.5pt;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8pt;
    white-space: nowrap;
  }}
  .section-h .sh-meta {{
    font-family: "Atkinson Next", sans-serif;
    font-size: 6.9pt;
    font-weight: 400;
    color: var(--muted);
    white-space: nowrap;
  }}

  .chart-band {{
    background: var(--surface);
    border: 1px solid var(--line-subtle);
    border-radius: 5pt;
    padding: 6.5pt 10pt 5pt;
    margin-bottom: 9pt;
  }}
  .chart-title {{
    font-size: 7.9pt;
    font-weight: 700;
    color: var(--ink);
    margin-bottom: 1.5pt;
  }}
  .chart-sub {{
    font-size: 6.8pt;
    color: var(--muted);
    margin-bottom: 4pt;
  }}

  .writer-grid {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7pt 11pt;
    margin-bottom: 8pt;
  }}
  .writer-card {{
    background: #fdfdfb;
    border: 1px solid var(--line-subtle);
    border-radius: 4pt;
    padding: 5.8pt 8pt;
    display: flex;
    flex-direction: column;
    gap: 2.4pt;
  }}
  .wc-head {{
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }}
  .wc-name {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 10pt;
    font-weight: 600;
    color: var(--ink);
  }}
  .wc-count {{
    font-size: 7.8pt;
    font-weight: 700;
  }}
  .wc-def {{
    font-size: 6.95pt;
    color: var(--muted);
    line-height: 1.25;
  }}
  .wc-check {{
    font-size: 7.05pt;
    color: var(--body);
    line-height: 1.27;
  }}
  .wc-keep {{
    font-size: 6.75pt;
    color: var(--ok);
    background: var(--ok-soft);
    border-radius: 3pt;
    padding: 2.8pt 5.5pt;
    line-height: 1.25;
    margin-top: 1pt;
  }}

  .page2-h {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 17pt;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--ink);
    margin-bottom: 2.5pt;
  }}
  .page2-lead {{
    font-size: 7.7pt;
    color: var(--muted);
    margin-bottom: 7pt;
    line-height: 1.3;
  }}

  table {{
    width: 100%;
    border-collapse: collapse;
    font-size: 6.9pt;
    line-height: 1.22;
    margin-bottom: 9pt;
  }}
  th {{
    text-align: left;
    font-size: 6.3pt;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
    font-weight: 700;
    border-bottom: 1.2px solid var(--ink);
    padding: 2.5pt 4pt 3pt 0;
  }}
  td {{
    border-bottom: 1px solid var(--line-subtle);
    padding: 2.6pt 4pt 2.6pt 0;
    vertical-align: top;
  }}
  .small-cell {{
    font-size: 6.4pt;
    color: var(--muted);
    white-space: nowrap;
  }}

  .tag {{
    display: inline-block;
    font-size: 6.1pt;
    font-weight: 700;
    padding: 1.2pt 4.5pt;
    border-radius: 99px;
    white-space: nowrap;
  }}
  .tag-warn {{ background: var(--warn-soft); color: var(--warn); }}
  .tag-ok {{ background: var(--ok-soft); color: var(--ok); }}
  .tag-accent {{ background: var(--accent-soft); color: var(--accent); }}

  .two-col {{
    display: grid;
    grid-template-columns: 1.04fr 0.96fr;
    gap: 13pt;
    margin-bottom: 8pt;
  }}

  .callout {{
    background: #fdfdfb;
    border: 1px solid var(--line);
    border-radius: 4pt;
    padding: 6pt 8.5pt;
    margin-bottom: 6.5pt;
  }}
  .callout.accent-bar {{
    border-left: 2.5px solid var(--ok);
  }}
  .callout.warn-bar {{
    border-left: 2.5px solid var(--danger);
    background: var(--danger-soft);
    border-color: #e7c9bf;
  }}
  .reply-quote {{
    font-family: "Newsreader", Georgia, serif;
    font-style: italic;
    font-size: 7.75pt;
    line-height: 1.32;
    color: var(--ink);
    margin: 3pt 0;
  }}

  .steps-strip {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10pt;
    border-top: 1.2px solid var(--ink);
    padding-top: 6pt;
    margin-bottom: 7pt;
  }}
  .step-box {{
    font-size: 6.95pt;
    line-height: 1.28;
  }}
  .step-num {{
    display: inline-block;
    font-family: "Atkinson Mono", monospace;
    font-size: 6.4pt;
    font-weight: 700;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 1pt 4.5pt;
    border-radius: 99px;
    margin-bottom: 2.5pt;
  }}
  .step-title {{
    font-weight: 700;
    color: var(--ink);
    margin-bottom: 1.5pt;
    font-size: 7.5pt;
  }}

  .limits-box {{
    background: var(--warn-soft);
    border: 1px solid #e4d4ad;
    border-radius: 4pt;
    padding: 5.5pt 8.5pt;
    font-size: 6.65pt;
    line-height: 1.29;
    color: #4a3510;
  }}
  .limits-box strong {{ color: var(--ink); }}

  .footer {{
    margin-top: auto;
    border-top: 1px solid var(--line);
    padding-top: 4.5pt;
    display: flex;
    justify-content: space-between;
    font-size: 6.5pt;
    color: var(--muted);
  }}
  .footer .pg {{
    font-family: "Atkinson Mono", monospace;
    font-weight: 700;
    color: var(--ink);
  }}
</style>
</head>
<body>

<!-- ==================== PAGE 1 OF 2 ==================== -->
<section class="page">
  <header class="masthead">
    <span><strong>Independent Documentation Study</strong> · Zebra Mobile Computing Software</span>
    <span>Executive Brief · December 25, 2026</span>
  </header>

  <h1>Fix the pattern, <em>not fifty threads.<svg class="brush-line" viewBox="0 0 260 10" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 7 C 68 2, 175 1, 258 6" stroke="#002fa7" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.65"/></svg></em></h1>
  <p class="lead">Start with template consistency on live TechDocs pages, then pilot cited support replies where existing guides already answer the question. Every finding below links back to a public Zebra source; no device test or Zebra-approved edit is claimed.</p>

  <div class="kpi-strip">
    <div>
      <div class="kpi-num">{totals['uniqueZebraUrls']}</div>
      <div class="kpi-label">Unique Zebra forum URLs</div>
      <div class="kpi-sub">Deduplicated across 5 layers (+{totals['redactedNoUrlRows']} redacted, +{totals['historicalSO']} SO)</div>
    </div>
    <div>
      <div class="kpi-num">4</div>
      <div class="kpi-label">Recurring writer checks</div>
      <div class="kpi-sub">100% of Core 54 cases grouped into 4 patterns</div>
    </div>
    <div>
      <div class="kpi-num">{totals['liveFindings']}</div>
      <div class="kpi-label">Live TechDocs findings</div>
      <div class="kpi-sub">Incl. 1 ButtonBar template spanning 50 pages</div>
    </div>
    <div>
      <div class="kpi-num">{totals['replyCandidates']}</div>
      <div class="kpi-label">Scoped reply drafts</div>
      <div class="kpi-sub">14 Core + 5 Pilot + 20 Title-Audit ready to review</div>
    </div>
  </div>

  <div class="outcomes">
    <div class="outcome">
      <div class="kicker">Outcome 1 · Improve Docs Once</div>
      <h2>Fix shared templates before questions arrive</h2>
      <p>The Core 54 register includes <strong>31 editorial candidates</strong>, not 31 isolated defects. Confirm runtime behavior with engineering once; correcting a shared template updates inherited pages together (for example, <strong>50 active ButtonBar pages</strong>).</p>
    </div>
    <div class="outcome ok">
      <div class="kicker">Outcome 2 · Answer From Today’s Docs</div>
      <h2>Pilot doc-cited replies without rewriting pages</h2>
      <p>Across the core, pilot, and blind-spot title-audit layers, <strong>39 questions</strong> map to direct, scoped answers already on TechDocs. Another <strong>73 threads</strong> stay on Hold until exact editions or logs arrive—avoiding speculative doc changes.</p>
    </div>
  </div>

  <div class="chart-band">
    <div class="chart-title">Core 54 public forum cases by recurring pattern and editorial action</div>
    <div class="chart-sub">One primary pattern per case (source: pattern-index.json &amp; zebra-public-cases.csv). Editorial dispositions are preliminary project assessments, not model accuracy scores.</div>
    {pattern_svg}
  </div>

  <div class="section-h">
    <span>Four reusable pre-release checks for technical writers</span>
    <span class="sh-meta">Each paired with a real “leave alone” counterexample</span>
  </div>
  <div class="writer-grid">
    {''.join(writer_cards_html)}
  </div>

  <div class="chart-band" style="padding:7pt 11pt; margin-bottom:0; background:#f8f7f3;">
    <div style="display:flex; justify-content:space-between; gap:12pt; align-items:center;">
      <div style="font-size:7.6pt; line-height:1.35;">
        <strong style="color:var(--ink);">How to read this study:</strong> Public forum IDs are <em>not</em> internal Zebra SPR tickets. The interactive report separates Kathy’s 60-second pattern view, Raj’s 39 cited reply candidates, and Engineering’s 3-way wording diffs across all <strong>{totals['uniqueZebraUrls']}</strong> unique URLs.
      </div>
      <div class="mono" style="font-size:7pt; color:var(--accent); white-space:nowrap; font-weight:700;">Hardware tests: NOT_RUN (0/57)</div>
    </div>
  </div>

  <footer class="footer">
    <span>Independent practicum study · Not official Zebra documentation · Snapshot Oct 26, 2026 (incomplete 691 / 3,603 queued TechDocs)</span>
    <span class="pg">Page 1 of 2</span>
  </footer>
</section>

<!-- ==================== PAGE 2 OF 2 ==================== -->
<section class="page">
  <header class="masthead">
    <span><strong>Action Plan, Live Findings &amp; Evidence Integrity</strong> · Zebra TechDocs Study</span>
    <span>Executive Brief · December 25, 2026</span>
  </header>

  <h2 class="page2-h">Nine live TechDocs findings &amp; verified corpus map</h2>
  <p class="page2-lead">Items 1–8 appear on active latest branches checked Dec 7, 2026; Item 9 covers active cross-link pinning and retired search-indexed banners. Confirm every “Eng check” contract item before editing inherited releases.</p>

  <table>
    <thead>
      <tr>
        <th style="width:14pt;">#</th>
        <th style="width:138pt;">Page / Template</th>
        <th style="width:118pt;">Editions</th>
        <th>Observed Disagreement</th>
        <th class="right" style="width:52pt;">Gate</th>
      </tr>
    </thead>
    <tbody>
      {''.join(short_findings_rows)}
    </tbody>
  </table>

  <div class="two-col">
    <div>
      <div class="section-h">
        <span>Corpus map (225 URLs)</span>
        <span class="sh-meta">Zero double-counting</span>
      </div>
      <div class="chart-band" style="padding:7.5pt 10pt 6pt; margin-bottom:9pt;">
        {cohort_svg}
        <p style="font-size:7pt; color:var(--muted); margin-top:4pt; line-height:1.33;">
          Raw layers: <strong>233 Zebra rows</strong> + <strong>3 Stack Overflow refs</strong>. Canonical URL deduplication keeps <strong>225 unique public Zebra URLs</strong>, links <strong>3</strong> targeted overlaps and <strong>2</strong> Dec 7 harness re-runs (<code>ZF-309748b7f64d03ca</code>, <code>NEW-343cc2bf88</code>), and separates <strong>3</strong> redacted no-URL rows plus <strong>3</strong> historical SO entries.
        </p>
      </div>

      <div class="callout accent-bar">
        <div class="kicker" style="color:var(--ok);">Ready-to-Send Reply Example · Zero Doc Edit</div>
        <div style="font-size:7.2pt; color:var(--muted);">Case <code>ZF-00924fd080651624</code> · EHS 2.8 · HTTP 200 &amp; anchor found (Dec 11)</div>
        <p class="reply-quote">“If you are running EHS 2.8, Link Removal in Advanced Settings (#linkremoval) documents removing the default User Mode link element inside enterprisehomescreen.xml. Please confirm your installed EHS build before applying.”</p>
        <div style="font-size:7pt; color:var(--body);">All <strong>39</strong> reply drafts include exact section anchors, version prompts when missing, and archive caveats whenever live checks failed.</div>
      </div>

      <div class="callout" style="background:var(--surface); border-color:var(--line-subtle); margin-bottom:0;">
        <div class="kicker" style="color:var(--violet);">Separate Extension Replay · Not Summed Above</div>
        <p style="font-size:7.2pt; line-height:1.34;">Sanitized <code>v0.65.0</code> live Swarm run <code class="mono">cd293c1d</code> audited <strong>{swarm['curatedCases']}</strong> curated cases ({swarm['evaluatedCases']} evaluated, {swarm['skippedCases']} duplicate-digest skips, {swarm['wireCalls']} wire calls, 0 HTTP errors). It found <strong>{swarm['independentCrossCasePatterns']} independent cross-case patterns</strong> (<em>type-declaration-mismatch</em>, <em>symbol-name-mismatch</em>) and reclassified <code>DW-LIVE-GETACTIVE</code> honestly to remove sibling-page bleed.</p>
      </div>
    </div>

    <div>
      <div class="section-h">
        <span>Developer → Official glossary</span>
        <span class="sh-meta">{len(glossary)} grounded terms</span>
      </div>
      <table style="font-size:7pt; margin-bottom:9pt;">
        <thead>
          <tr>
            <th>Developer phrasing</th>
            <th>Official TechDocs term</th>
            <th>Edition</th>
          </tr>
        </thead>
        <tbody>
          {vocab_rows}
        </tbody>
      </table>

      <div class="callout warn-bar" style="margin-bottom:0;">
        <div class="kicker" style="color:var(--danger);">Cross-Edition Template Check · 10 EB Releases</div>
        <p style="font-size:7.3pt; line-height:1.35; color:#4b2218;">
          <strong><code>useNativeFonts</code> value <code>1</code> conflicts across Enterprise Browser 1.4–5.6</strong> (10 editions checked): the description reads <em>“Device font engine”</em> while the allowed-values list reads <em>“FreeType font library”</em> (scoped Windows Mobile/CE; runtime not tested). Inspect once in the source template before propagating updates.
        </p>
      </div>
    </div>
  </div>

  <div class="steps-strip">
    <div class="step-box">
      <span class="step-num">Step 1 · This Week</span>
      <div class="step-title">Fix clear template errors</div>
      StageNow <code>Target URI</code> upload wording, EB Feature Demo Step 4, and the shared <code>buttonBar1</code> generator fix covering 50 active pages.
    </div>
    <div class="step-box">
      <span class="step-num">Step 2 · Engineering Check</span>
      <div class="step-title">Verify API return contracts</div>
      Confirm runtime key &amp; type truth once for DataWedge <code>Get Config</code>, <code>Get DW Status</code>, <code>Enumerate Scanners</code>, and conditional sample fields.
    </div>
    <div class="step-box">
      <span class="step-num">Step 3 · Support Pilot</span>
      <div class="step-title">Trial 39 cited replies &amp; links</div>
      Have human reviewers test the 39 scoped replies (keeping 73 Hold threads cautious), and re-verify the 2 HTTP 404 URLs, 5 broken anchors, and 9 unchecked rows.
    </div>
  </div>

  <div class="limits-box">
    <strong>Honest limits &amp; December 11 link-health ledger:</strong>
    Raw archive snapshot captured <strong>{limits['snapshotDate']}</strong> is <strong>incomplete</strong> (<strong>{limits['techDocsCaptured']}</strong> of {limits['techDocsQueued']:,} queued TechDocs saved; {limits['techDocsPending']:,} pending, {limits['techDocsFailed']} failed, {limits['techDocsPolicyRefused']} policy-refused; {limits['forumUrlsCaptured']:,} forum URLs captured, {limits['forumScreened']:,} screened).
    <strong>Device validation: {limits['deviceValidation']}</strong> ({limits['hardwareTestedLabel']}). <strong>Outcome A &amp; B benchmarks: {limits['outcomeA']}</strong>. Client-approved edits: <strong>0</strong>.
    Dec 11 live link check on Core 54: <strong>{lh['docsHttp200']}</strong> TechDocs HTTP 200 (<strong>{lh['docsAnchorFound']}</strong> anchors found, <strong>{lh['docsAnchorNotFound']}</strong> broken anchors: <span class="mono">{esc(broken_anc_ids)}</span>), <strong>{lh['docsHttp404']}</strong> TechDocs HTTP 404 (<span class="mono">{esc(broken_404_ids)}</span>), <strong>{lh['docsUnchecked']}</strong> unchecked in Dec 11 pass, and <strong>{lh['forumHttp403']}</strong> live forum URLs returned HTTP 403 (bot-blocked — archived Oct 26 screenshots preserved: <strong>{lh['docsScreenshotsHighlighted']}/54</strong> docs, <strong>{lh['forumScreenshotsHighlighted']}/54</strong> forum highlighted).
  </div>

  <footer class="footer">
    <span>Self-hosted PDF · Interactive portal: zebra-techdocs-practicum.vercel.app · Public archive: 1235357.github.io/zebra-public-site-archive</span>
    <span class="pg">Page 2 of 2</span>
  </footer>
</section>
</body>
</html>
"""


def main() -> None:
    if not CORPUS_PATH.exists():
        raise FileNotFoundError(f"Missing {CORPUS_PATH}; run build_corpus_v2.py first.")
    corpus = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    html_doc = build_html(corpus)

    with tempfile.NamedTemporaryFile("w", suffix=".html", encoding="utf-8", newline="\n", delete=False) as tf:
        tf.write(html_doc)
        tmp_html = pathlib.Path(tf.name)

    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 816, "height": 1056}, device_scale_factor=2)
            page.goto(tmp_html.as_uri(), wait_until="load")
            page.evaluate("() => document.fonts.ready")
            loaded = page.evaluate(
                "() => [...document.fonts].filter(f => f.status === 'loaded').map(f => `${f.family}:${f.style}:${f.weight}`)"
            )
            overflows = page.evaluate(
                "() => [...document.querySelectorAll('.page')].map((el, i) => ({page: i+1, scrollH: el.scrollHeight, clientH: el.clientHeight, overflow: el.scrollHeight > el.clientHeight}))"
            )
            print(f"PAGE_FIT={overflows}")
            for row in overflows:
                if row["overflow"]:
                    raise RuntimeError(f"Page {row['page']} overflows: scrollH={row['scrollH']} > clientH={row['clientH']}")
            page.pdf(
                path=str(OUT_PDF),
                format="Letter",
                print_background=True,
                margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
                prefer_css_page_size=True,
            )
            browser.close()
        print(f"LOADED_FONTS={sorted(set(loaded))}")
        print(f"WROTE {OUT_PDF} ({OUT_PDF.stat().st_size:,} bytes, {OUT_PDF.stat().st_size / 1024:.1f} KB)")
    finally:
        tmp_html.unlink(missing_ok=True)


if __name__ == "__main__":
    sys.exit(main())
