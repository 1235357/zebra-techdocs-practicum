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
CENSUS_SUMMARY_PATH = DR_ROOT / "corpus-census-summary.json"
LIVE_BROWSE_PATH = DR_ROOT / "live-browse-20261225.json"
OUT_PDF = DR_ROOT / "Zebra_Executive_Brief_2p.pdf"


def font_data_uri(filename: str) -> str:
    data = (FONTS_DIR / filename).read_bytes()
    return f"data:font/woff2;base64,{base64.b64encode(data).decode('ascii')}"


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def build_pattern_svg(patterns: list[dict]) -> str:
    width = 338
    bar_x = 122
    bar_w = 172
    row_h = 20
    top_y = 4
    total_h = top_y + len(patterns) * row_h + 24
    max_total = max(p["total"] for p in patterns)

    colors = {
        "candidate_edit": "#002fa7",
        "keep_guide": "#155e4a",
        "needs_evidence": "#8c5a18",
        "draft_note_fix": "#9e3b28",
    }
    labels = [
        ("candidate_edit", "Edit (31)"),
        ("keep_guide", "Keep (14)"),
        ("needs_evidence", "Evidence (8)"),
        ("draft_note_fix", "Note (1)"),
    ]

    rows_svg: list[str] = []
    for i, p in enumerate(patterns):
        y = top_y + i * row_h
        rows_svg.append(
            f'<text x="0" y="{y + 10.5}" font-family="Atkinson Next" font-size="8.0" '
            f'font-weight="600" fill="#16181a">{esc(p["shortName"])}</text>'
        )
        cx = bar_x
        out = p["outcomes"]
        for key in ("candidate_edit", "keep_guide", "needs_evidence", "draft_note_fix"):
            val = int(out.get(key, 0))
            if val <= 0:
                continue
            seg_w = (val / max_total) * bar_w
            rows_svg.append(
                f'<rect x="{cx:.1f}" y="{y + 2}" width="{max(seg_w - 1.1, 2.0):.1f}" height="12" '
                f'rx="2" fill="{colors[key]}"/>'
            )
            if seg_w >= 12:
                rows_svg.append(
                    f'<text x="{cx + seg_w / 2:.1f}" y="{y + 10.5}" text-anchor="middle" '
                    f'font-family="Atkinson Mono" font-size="7.0" font-weight="700" fill="#fbfaf8">{val}</text>'
                )
            elif key == "draft_note_fix":
                rows_svg.append(
                    f'<text x="{cx + max(seg_w - 1.1, 2.0) + 2.8:.1f}" y="{y + 10.5}" text-anchor="start" '
                    f'font-family="Atkinson Mono" font-size="6.4" font-weight="700" fill="{colors[key]}">{val}</text>'
                )
            cx += seg_w
        rows_svg.append(
            f'<text x="{bar_x + bar_w + 8}" y="{y + 10.5}" font-family="Atkinson Mono" '
            f'font-size="7.8" font-weight="600" fill="#16181a">{p["total"]}/54</text>'
        )

    leg_y = top_y + len(patterns) * row_h + 15
    leg_x = 0.0
    leg_svg: list[str] = []
    for key, text in labels:
        leg_svg.append(
            f'<rect x="{leg_x:.1f}" y="{leg_y - 6}" width="6.5" height="6.5" rx="1.2" fill="{colors[key]}"/>'
        )
        leg_svg.append(
            f'<text x="{leg_x + 9.5:.1f}" y="{leg_y}" font-family="Atkinson Next" '
            f'font-size="7.0" fill="#4b5056">{esc(text)}</text>'
        )
        leg_x += 78 if key != "needs_evidence" else 88

    return (
        f'<svg viewBox="0 0 {width} {total_h}" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="Core 54 cases by pattern and editorial action">'
        + "".join(rows_svg + leg_svg)
        + "</svg>"
    )


def build_shift_svg(census: dict) -> str:
    """Clean horizontal bar chart of confirmed Mobile Computing software questions by product (N=599) + share missing OS/device/SDK info."""
    mat = census["productPatternMatrix"]
    rows = sorted(mat["rows"], key=lambda r: -r["total"])[:6]
    max_v = max((r["total"] for r in rows), default=1)
    short_names = {
        "EMDK / Xamarin / MAUI": "EMDK / MAUI",
        "DataWedge": "DataWedge",
        "Mobility DNA / Other MC SW": "Mobility DNA",
        "StageNow / MX": "StageNow / MX",
        "Enterprise Browser": "Enterprise Browser",
        "Enterprise Home Screen": "EHS",
        "OEMinfo / OEMConfig": "OEMinfo / Config",
    }
    width = 346
    bar_x = 92
    bar_w = 166
    row_h = 14
    top_y = 3
    total_h = top_y + len(rows) * row_h + 20

    parts: list[str] = []
    for i, r in enumerate(rows):
        y = top_y + i * row_h
        lbl = short_names.get(r["productFamily"], r["productFamily"])
        tot = r["total"]
        miss = r["patterns"].get("insufficient_info", 0)
        tot_w = max(4.0, (tot / max_v) * bar_w)
        miss_w = max(0.0, (miss / max_v) * bar_w)
        parts.append(
            f'<text x="0" y="{y + 8.5}" font-family="Atkinson Next" font-size="7.6" font-weight="600" fill="#16181a">{esc(lbl)}</text>'
        )
        parts.append(f'<rect x="{bar_x}" y="{y + 2}" width="{bar_w}" height="8.5" rx="2" fill="#e5e4de"/>')
        parts.append(f'<rect x="{bar_x}" y="{y + 2}" width="{tot_w:.1f}" height="8.5" rx="2" fill="#002fa7"/>')
        if miss_w >= 2.0:
            parts.append(f'<rect x="{bar_x}" y="{y + 2}" width="{miss_w:.1f}" height="8.5" rx="2" fill="#7d5612" opacity="0.88"/>')
        parts.append(
            f'<text x="{width - 2}" y="{y + 8.6}" text-anchor="end" font-family="Atkinson Mono" font-size="7.0" font-weight="600" fill="#4b5056">'
            f'{tot} ({round(100*miss/max(1,tot))}% no ver)</text>'
        )

    leg_y = top_y + len(rows) * row_h + 13
    parts.append(f'<rect x="0" y="{leg_y - 6}" width="6.5" height="6.5" rx="1.2" fill="#7d5612"/>')
    parts.append(f'<text x="9.5" y="{leg_y}" font-family="Atkinson Next" font-size="6.8" fill="#4b5056">Omit OS/device/SDK ({mat["columnTotals"]["insufficient_info"]}/{mat["totalInScope"]} = {mat["columnPct"]["insufficient_info"]:.1f}%)</text>')
    parts.append(f'<rect x="194" y="{leg_y - 6}" width="6.5" height="6.5" rx="1.2" fill="#002fa7"/>')
    parts.append(f'<text x="203.5" y="{leg_y}" font-family="Atkinson Next" font-size="6.8" fill="#4b5056">Specific issue/doc gap</text>')

    return (
        f'<svg viewBox="0 0 {width} {total_h}" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="Confirmed Mobile Computing software questions by product and share omitting OS or SDK details">'
        + "".join(parts)
        + "</svg>"
    )


def build_cohort_svg(totals: dict, census: dict) -> str:
    rec = census["reconciliation"]
    segs = [
        ("Core 54 deep", totals["netNewCounts"]["core54"], "#002fa7"),
        ("Curated 171", totals["uniqueZebraUrls"] - totals["netNewCounts"]["core54"], "#155e4a"),
        ("Net-new AI 457", rec["netNewThreadsScreened"], "#4e4480"),
    ]
    total = sum(v for _, v, _ in segs)
    width = 356
    bar_w = 356
    parts: list[str] = []
    cx = 0.0
    for label, val, col in segs:
        sw = (val / total) * bar_w
        parts.append(
            f'<rect x="{cx:.1f}" y="2" width="{max(sw - 1.5, 4.0):.1f}" height="15" rx="2.5" fill="{col}"/>'
        )
        if sw >= 24:
            parts.append(
                f'<text x="{cx + sw / 2:.1f}" y="12.2" text-anchor="middle" font-family="Atkinson Mono" '
                f'font-size="7.4" font-weight="600" fill="#fbfaf8">{val}</text>'
            )
        cx += sw

    lx = 0.0
    for label, val, col in segs:
        parts.append(f'<rect x="{lx:.1f}" y="24" width="6.5" height="6.5" rx="1.2" fill="{col}"/>')
        parts.append(
            f'<text x="{lx + 9.5:.1f}" y="30" font-family="Atkinson Next" font-size="7.1" fill="#4b5056">'
            f"{esc(label)}</text>"
        )
        lx += 96 if val < 100 else 108

    return (
        f'<svg viewBox="0 0 {width} 33" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="682 unique Zebra forum threads across deep, curated, and AI-screened passes">'
        + "".join(parts)
        + "</svg>"
    )


def build_html(corpus: dict, census: dict, live_browse: dict) -> str:
    totals = corpus["totals"]
    limits = corpus["honestLimits"]
    patterns = corpus["patterns"]
    findings = corpus["liveFindings"]
    swarm = corpus["liveSwarmHighlight"]
    glossary = corpus["vocabGlossary"]
    rec = census["reconciliation"]
    ps = census["passStats"]
    lb = census["coverageGapLeaderboard"]
    l20 = census["liveCheckTop20"]
    mc = live_browse["liveMergeConflicts"]
    pulse = live_browse["postOct26ForumPulse"]

    f_news_n = font_data_uri("newsreader-normal.woff2")
    f_news_i = font_data_uri("newsreader-italic.woff2")
    f_atk_n = font_data_uri("AtkinsonHyperlegibleNext-Variable.woff2")
    f_atk_i = font_data_uri("AtkinsonHyperlegibleNext-Italic-Variable.woff2")
    f_mono = font_data_uri("AtkinsonHyperlegibleMono-Variable.woff2")

    pattern_svg = build_pattern_svg(patterns)
    shift_svg = build_shift_svg(census)
    cohort_svg = build_cohort_svg(totals, census)
    total_unique = rec["combinedUniqueZebraThreads"]
    mat = census["productPatternMatrix"]
    total_in_scope = mat["totalInScope"]
    ai_oos = census["funnel"]["censusReaderReconciliation"]["aiOutOfScope"]
    ai_replies = ps.get("cleanAiReplyDrafts", census["outcomeBreakdown"]["netNewAiCensus"]["keep_guide"]["count"])
    total_replies = totals["replyCandidates"] + ai_replies
    needs_info_n = mat["columnTotals"]["insufficient_info"]
    needs_info_pct = mat["columnPct"]["insufficient_info"]

    top5_rows = "".join(
        f"""
        <tr>
          <td class="mono" style="overflow-wrap:anywhere;">{esc(p['url'].replace('https://techdocs.zebra.com/', '')).replace('/tutorial/', '/tutorial/<wbr>').replace('emdk-for-android/', 'emdk-for-android/<wbr>')}</td>
          <td class="right mono"><strong>{p['totalThreads']}</strong></td>
          <td class="right"><span class="tag {'tag-warn' if p['liveState'] == 'CONFLICT_LIVE' else ('tag-ok' if p['liveState'] == 'LIVE_200' else 'tag-warn')}">{'Conflict' if p['liveState'] == 'CONFLICT_LIVE' else ('Live 200' if p['liveState'] == 'LIVE_200' else 'Stub')}</span></td>
        </tr>
        """
        for p in lb["pages"][:5]
    )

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
        9: ("EHS 8.0 → unpinned latest; SN 3.2 &amp; EMDK 3.1 mismatched banners.", "Pin/banner"),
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

    # Also check legacy straight single quotes in PDF text? Keep code identifiers exact.
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="author" content="Zhentong (Tony) Ye">
<meta name="keywords" content="Zebra TechDocs, Mobile Computing Software, DataWedge, StageNow, EMDK, Documentation Audit">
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
    padding: 2.5pt 7pt 3pt 0;
  }}
  td {{
    border-bottom: 1px solid var(--line-subtle);
    padding: 2.6pt 7pt 2.6pt 0;
    vertical-align: top;
  }}
  .glossary-table td, .glossary-table th {{
    padding-right: 9pt;
  }}
  .glossary-table td:last-child, .glossary-table th:last-child {{
    padding-right: 0;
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
    <span><strong>Zhentong (Tony) Ye · Northwestern FORGE</strong> · Zebra Mobile Computing Software</span>
    <span>Executive Brief · December 27, 2026</span>
  </header>

  <h1>Fix the pattern, <em>not fifty threads.<svg class="brush-line" viewBox="0 0 260 10" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 7 C 68 2, 175 1, 258 6" stroke="#002fa7" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.65"/></svg></em></h1>
  <p class="lead">Fix shared templates and CI publishing checks once, then pilot cited support replies where today’s guides already answer the question. Every item below links to a public Zebra source; zero hardware tests or Zebra-approved edits are claimed.</p>

    <div class="kpi-strip">
    <div>
      <div class="kpi-num">{total_unique}</div>
      <div class="kpi-label">Unique Zebra threads screened</div>
      <div class="kpi-sub">{total_in_scope} MC SW + {ai_oos} out-of-scope + 33 RFID</div>
    </div>
    <div>
      <div class="kpi-num">4</div>
      <div class="kpi-label">Reusable writer checks</div>
      <div class="kpi-sub">Cover 100% of Core 54 deep-reviewed</div>
    </div>
    <div>
      <div class="kpi-num">{totals['liveFindings']}</div>
      <div class="kpi-label">Confirmed live disagreements</div>
      <div class="kpi-sub">1 template → 50 pages · +{mc['totalConflictPages']} merge-conflict pages</div>
    </div>
    <div>
      <div class="kpi-num">{total_replies}</div>
      <div class="kpi-label">Clean draft replies</div>
      <div class="kpi-sub">{totals['replyCandidates']} curated + {ai_replies} AI-screened (version-checked)</div>
    </div>
  </div>

  <div class="outcomes">
    <div class="outcome">
      <div class="kicker">Outcome 1 · Prevent Future Questions</div>
      <h2>Fix shared templates &amp; publish CI once</h2>
      <p>Core 54 shows <strong>31 repeatable doc improvements</strong> (1 ButtonBar template spans <strong>50 active pages</strong>). Our canonical Dec 27 live sweep ({mc['totalPagesChecked']} unique URLs) also caught <strong>{mc['totalConflictPages']} <code>/latest/</code> pages</strong> ({mc['totalRawMarkers']:,} raw <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD</code> markers across {mc['affectedProductsCount']} portals) from one unresolved Git merge commit—fixable with a fail-closed CI publish gate.</p>
    </div>
    <div class="outcome ok">
      <div class="kicker">Outcome 2 · Answer From Today’s Docs</div>
      <h2>Pilot cited replies &amp; upfront intake triage</h2>
      <p><strong>{total_replies} clean draft replies</strong> ({totals['replyCandidates']} curated + {ai_replies} AI-screened) answer directly from existing TechDocs without editing clear guides. Across all <strong>{total_in_scope} Mobile Computing threads</strong>, <strong>{needs_info_pct:.1f}% ({needs_info_n}/{total_in_scope})</strong> omit OS, device, or SDK details—proving upfront intake prompts beat guesswork.</p>
    </div>
  </div>

  <div style="display:grid; grid-template-columns:1fr 1fr; gap:9pt; margin-bottom:8pt;">
    <div class="chart-band" style="margin-bottom:0; padding:6pt 9pt 4.5pt;">
      <div class="chart-title">Core 54 deep-reviewed by pattern &amp; action</div>
      <div class="chart-sub">Full-thread manual audit against live TechDocs; unapproved proposals.</div>
      {pattern_svg}
    </div>
    <div class="chart-band" style="margin-bottom:0; padding:6pt 9pt 4.5pt;">
      <div class="chart-title">Open-forum volume &amp; missing-version gap (N = {total_in_scope})</div>
      <div class="chart-sub">Confirmed Mobile Computing SW only (printers, scanners &amp; RFID excluded).</div>
      {shift_svg}
    </div>
  </div>

  <div class="section-h">
    <span>Four reusable pre-release checks for technical writers</span>
    <span class="sh-meta">Each paired with a real “leave alone” counterexample</span>
  </div>
  <div class="writer-grid">
    {''.join(writer_cards_html)}
  </div>

  <div class="chart-band" style="padding:6.5pt 10pt; margin-bottom:0; background:#f8f7f3;">
    <div style="display:flex; justify-content:space-between; gap:10pt; align-items:center;">
      <div style="font-size:7.3pt; line-height:1.33;">
        <strong style="color:var(--ink);">Scope &amp; evidence honesty:</strong> Public forum IDs are <em>not</em> Zebra SPR tickets. Automated AI screening ({total_in_scope - 54} in-scope + {ai_oos} excluded) stays strictly separate from Core 54 manual review; every draft reply requires human sign-off before posting.
      </div>
      <div class="mono" style="font-size:6.5pt; color:var(--accent); white-space:nowrap; font-weight:700;">Hardware tests: 0/57 (not run)</div>
    </div>
  </div>

  <footer class="footer">
    <span>Zhentong (Tony) Ye · Northwestern FORGE · Independent practicum study (not official Zebra docs) · Live re-verified Dec 27, 2026</span>
    <span class="pg">Page 1 of 2</span>
  </footer>
</section>

<!-- ==================== PAGE 2 OF 2 ==================== -->
<section class="page">
  <header class="masthead">
    <span><strong>Action Plan, Live Findings &amp; Evidence Integrity</strong> · Zhentong (Tony) Ye · Zebra TechDocs Study</span>
    <span>Executive Brief · December 27, 2026</span>
  </header>

  <h2 class="page2-h">Nine live TechDocs disagreements &amp; verified Dec 27 site sweep</h2>
  <p class="page2-lead">Re-verified live on <strong>techdocs.zebra.com (Dec 25–27, 2026)</strong>: all <strong>9/9 disagreements still reproduce</strong> on active branches (or retired banner pages). Confirm every “Eng check” contract item once before editing inherited releases.</p>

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
        <span>Screened corpus ({total_unique} unique URLs)</span>
        <span class="sh-meta">Zero double-counting</span>
      </div>
      <div class="chart-band" style="padding:6pt 9pt 5pt; margin-bottom:7pt;">
        {cohort_svg}
        <p style="font-size:6.6pt; color:var(--muted); margin-top:3pt; line-height:1.28;">
          <strong>{total_in_scope} confirmed MC SW</strong> (Core 54 deep + {total_in_scope - 54} AI-screened) + <strong>{ai_oos} AI out-of-scope</strong> + <strong>33 RFID-only</strong> = <strong>{total_unique} unique Zebra URLs</strong> (Curated 171 = 132 MC SW + 33 RFID + 6 OOS; +3 redacted &amp; +3 SO separate).
        </p>
      </div>

      <div class="section-h" style="margin-bottom:4pt;">
        <span>Top 5 frequently matched TechDocs pages</span>
        <span class="sh-meta">Dec 27 live status</span>
      </div>
      <table style="font-size:6.35pt; margin-bottom:6.5pt;">
        <thead>
          <tr>
            <th>TechDocs path (most matched open-forum threads)</th>
            <th class="right" style="width:28pt;">n</th>
            <th class="right" style="width:44pt;">Dec 27</th>
          </tr>
        </thead>
        <tbody>
          {top5_rows}
        </tbody>
      </table>

      <div class="callout" style="background:var(--surface); border-color:var(--line-subtle); margin-bottom:0; padding:5pt 7.5pt;">
        <div class="kicker" style="color:var(--violet);">Optional Reusable Browser Assistant (Deliverable 2 · v1.0.2)</div>
        <p style="font-size:6.5pt; line-height:1.28;"><strong>$0/mo · Zero database · Human sign-off.</strong> Runs locally w/ Zebra’s own Gemini/OpenAI key (~$0.01–$0.05 / 10 single Q&amp;As). Separate <strong>{swarm['curatedCases']}-case pilot</strong> (0 HTTP 4xx/5xx): flagged <strong>10 suggested doc fixes ({swarm['verifiedDrafts']} drafts)</strong>, left <strong>{swarm['noChangeControls']} clear guides untouched</strong>, held <strong>{swarm['needsDeviceInfo']} for device info</strong>, and flagged <strong>{swarm['timedOutRetry']} timeouts for retry</strong> (10+5+3+2=20).</p>
      </div>
    </div>

    <div>
      <div class="section-h">
        <span>Developer → Official glossary</span>
        <span class="sh-meta">5 of {len(glossary)} shown</span>
      </div>
      <table class="glossary-table" style="font-size:6.65pt; margin-bottom:7pt;">
        <thead>
          <tr>
            <th style="width:36%;">Developer phrasing</th>
            <th style="width:41%;">Official TechDocs term</th>
            <th style="width:23%;">Edition</th>
          </tr>
        </thead>
        <tbody>
          {vocab_rows}
        </tbody>
      </table>

      <div class="callout warn-bar" style="margin-bottom:6pt; padding:5pt 7.5pt;">
        <div class="kicker" style="color:var(--danger);">Urgent Publishing Catch · Dec 27 Sweep ({mc['totalPagesChecked']} URLs)</div>
        <p style="font-size:6.55pt; line-height:1.3; color:#4b2218;">
          <strong>{mc['totalConflictPages']} unique <code>/latest/</code> pages expose {mc['totalRawMarkers']:,} raw <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD</code> markers</strong> from one merge commit (<code>02dae315</code>; 0 dup URLs/bodies): {", ".join(f"{bp['product'].replace('Enterprise Home Screen (EHS)','EHS').replace('EMDK for MAUI / Xamarin','EMDK-MAUI').replace('EMDK for Android','EMDK-Android')} ({bp['conflictPages']} / {bp['rawHeadMarkers']:,})" for bp in mc['byProduct'])}. Fix once in shared nav templates + add a fail-closed CI gate. Also confirmed 3 HTTP 404 utility routes.
        </p>
      </div>

      <div class="callout accent-bar" style="margin-bottom:0; padding:5pt 7.5pt;">
        <div class="kicker" style="color:var(--ok);">42-Page DW 15 API Sweep &amp; Live Forum Pulse (Dec 26)</div>
        <p style="font-size:6.4pt; line-height:1.27; color:var(--body);">
          Scanning all <strong>42 DataWedge 15.0 API pages</strong> also caught copied active-profile prose on <code>Set Ignore Disabled Profiles</code> &amp; mixed array/list types on <code>Get Disabled App List</code> / <code>Enumerate Workflows</code>; <code>EMDK-MAUI 11.2 /guide/nuget/</code> still lists Win7/VS 2017–2019/JDK 8u44. Live forum: <strong>{pulse['newThreadsAllProducts']} post–Oct 26 threads</strong> (<strong>{pulse['newThreadsMobileComputing']} MC SW</strong>; <strong>{pulse['zeroReplyTopThreads']} newest at 0 replies</strong>).
        </p>
      </div>
    </div>
  </div>

  <div class="steps-strip">
    <div class="step-box">
      <span class="step-num">Step 1 · This Week</span>
      <div class="step-title">Add CI conflict gate &amp; clear copy fixes</div>
      Resolve commit <code>02dae315</code> across {mc['totalConflictPages']} unique <code>/latest/</code> pages + add fail-closed CI <code>&lt;&#123;7&#125;</code> gate; fix EB Feature Demo Step 4, DW <code>Get Scanner Status</code>, and 50-page <code>buttonBar1</code> template.
    </div>
    <div class="step-box">
      <span class="step-num">Step 2 · Engineering Check</span>
      <div class="step-title">Confirm runtime contracts once</div>
      Verify StageNow <code>Target URI</code>, DataWedge <code>Get Config</code>, <code>Get DW Status</code>, and <code>Enumerate Scanners</code> return contracts once before updating inherited releases.
    </div>
    <div class="step-box">
      <span class="step-num">Step 3 · Support Pilot</span>
      <div class="step-title">Trial {total_replies} cited replies &amp; intake prompts</div>
      Have human reviewers pilot the {total_replies} version-checked replies, prompt for OS/device/SDK upfront (missing in {needs_info_pct:.1f}% of posts), and fix retired <code style="white-space:nowrap;">emdk-for-android/7-3/samples/barcode/</code> (404).
    </div>
  </div>

  <div class="limits-box">
    <strong>Scope &amp; verification transparency:</strong>
    Public <code>developer.zebra.com</code> opening posts and public <code>techdocs.zebra.com</code> guides only (not internal Zebra SPR tickets; 0 Zebra-approved edits; 0/57 hardware tests = 54 Zebra + 3 SO). Oct 26 offline TechDocs snapshot is partial (<strong>{limits['techDocsCaptured']}</strong>/{limits['techDocsQueued']:,} queued pages; 490 deduped pages indexed for wider AI screening, so AI rates are not directly comparable to Core 54 manual audit). Live TechDocs checks (Dec 25–26, 2026): all <strong>9/9</strong> content disagreements reproduce live; <code>mx/filemgr/#file-action</code> is HTTP 200; 7 core-54 links now redirect to Zebra’s archive site.
  </div>

  <footer class="footer">
    <span>Zhentong (Tony) Ye · Interactive portal: zebra-techdocs-practicum.vercel.app · Public archive: 1235357.github.io/zebra-public-site-archive</span>
    <span class="pg">Page 2 of 2</span>
  </footer>
</section>
</body>
</html>
"""


def main() -> None:
    if not CORPUS_PATH.exists():
        raise FileNotFoundError(f"Missing {CORPUS_PATH}; run build_corpus_v2.py first.")
    if not CENSUS_SUMMARY_PATH.exists():
        raise FileNotFoundError(f"Missing {CENSUS_SUMMARY_PATH}; run build_full_census_634.py first.")
    corpus = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    census = json.loads(CENSUS_SUMMARY_PATH.read_text(encoding="utf-8"))
    live_browse = json.loads(LIVE_BROWSE_PATH.read_text(encoding="utf-8"))
    html_doc = build_html(corpus, census, live_browse)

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
        # Stamp clean PDF metadata (Author, Title, Subject, Keywords) via pypdf
        from pypdf import PdfReader, PdfWriter
        reader = PdfReader(str(OUT_PDF))
        writer = PdfWriter()
        writer.append_pages_from_reader(reader)
        writer.add_metadata({
            "/Title": "Zebra TechDocs Documentation Study — Executive Brief (2 Pages)",
            "/Author": "Zhentong (Tony) Ye",
            "/Subject": (
                f"Independent documentation audit of Zebra Mobile Computing Software "
                f"(N={census['productPatternMatrix']['totalInScope']} MC SW, "
                f"{census['reconciliation']['combinedUniqueZebraThreads']} unique URLs, "
                f"{live_browse['liveMergeConflicts']['totalConflictPages']} canonical merge-conflict pages, "
                f"{live_browse['liveMergeConflicts']['totalRawMarkers']:,} raw markers)"
            ),
            "/Keywords": "Zebra TechDocs, DataWedge, StageNow, EMDK, Enterprise Browser, EHS, Documentation Audit, CI Gate",
            "/Creator": "Playwright Chromium + pypdf",
        })
        with OUT_PDF.open("wb") as fh:
            writer.write(fh)
        print(f"LOADED_FONTS={sorted(set(loaded))}")
        print(f"WROTE {OUT_PDF} ({OUT_PDF.stat().st_size:,} bytes, {OUT_PDF.stat().st_size / 1024:.1f} KB, {len(reader.pages)} pages)")
    finally:
        tmp_html.unlink(missing_ok=True)


if __name__ == "__main__":
    sys.exit(main())
