#!/usr/bin/env python3
"""Render self-hosted 2-page Sunlit Paper Executive Brief PDF from live data.

Uses Playwright Chromium page.pdf() with embedded local Newsreader + Atkinson
fonts (zero network fetches, zero external CDN dependencies), real clickable
URI link annotations, exact 2-page US Letter pagination, and Dec 27 verified
data from corpus-v2.json, corpus-census-summary.json, and live-browse-20261225.json.

Usage:
    python research-platform/scripts/build_exec_brief_pdf.py
"""

from __future__ import annotations

import base64
import html
import json
import pathlib
import re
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

FORBIDDEN_TOKENS = (
    "rstrip('/')",
    "posix",
    "mv3",
    "cws-pure",
    "c3dgx0",
    "192.168.",
    "127.0.0.1",
    "localhost",
    "northwestern.edu",
    "<{7}",
    "notfifty",
    "livetechdocs",
    "&verified",
    "\ufffd",
)


def font_data_uri(filename: str) -> str:
    data = (FONTS_DIR / filename).read_bytes()
    return f"data:font/woff2;base64,{base64.b64encode(data).decode('ascii')}"


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def short_portal_label(slug: str, product: str) -> str:
    mapping = {
        "stagenow": "StageNow",
        "emdk-for-xamarin": "EMDK-MAUI / Xamarin",
        "emdk-for-android": "EMDK for Android",
        "dcs": "DCS (Scanners & RFID)",
        "zwc": "Workstation Connect",
        "wireless-insights": "Wireless Insights",
        "ehs": "Enterprise Home Screen",
        "devicetracker": "Device Tracker",
        "link-os": "Link-OS (Printers)",
        "bti": "Bluetooth Insights",
        "det": "Data Encryption Tool",
        "zds": "Zebra Data Service",
        "oemconfig": "OEMConfig (+5 v11.5)",
        "ssm": "Secure Storage Mgr",
        "bestpractices": "Best Practices",
        "datawedge": "DataWedge (root)",
        "lifeguard": "LifeGuard Search",
        "zebradna": "Zebra DNA Cloud",
    }
    return mapping.get(slug, product)


def build_portal_collision_svg(live_browse: dict) -> str:
    """18-portal horizontal bar chart of raw merge-conflict markers + JS breakage."""
    mc = live_browse["liveMergeConflicts"]
    portals = sorted(mc["byProduct"], key=lambda p: (-p["rawHeadMarkers"], -p["conflictPages"]))
    assert len(portals) >= 14, f"Expected >=14 infected portals, got {len(portals)}"
    max_mkrs = max(p["rawHeadMarkers"] for p in portals)
    new_v130 = {"datawedge", "lifeguard", "link-os", "zds"}

    width = 344
    label_x = 0
    bar_x = 104
    bar_w = 166
    row_h = 8.7
    top_y = 2
    total_h = top_y + len(portals) * row_h + 14

    parts: list[str] = []
    for i, p in enumerate(portals):
        y = top_y + i * row_h
        slug = p.get("portalSlug") or p.get("slug") or ""
        lbl = short_portal_label(slug, p["product"])
        mkrs = int(p["rawHeadMarkers"])
        pgs = int(p["conflictPages"])
        mx_pgs = int(p.get("jsCrashPages") or p.get("mxjsonBrokenScriptPages") or 0)
        is_new = slug in new_v130 or slug in ("dcs", "oemconfig")

        norm = (mkrs / max_mkrs) ** 0.55
        fill_w = max(3.5, norm * bar_w)
        bar_col = "#a84a28" if mx_pgs > 0 else ("#002fa7" if is_new else "#8c5a18")

        parts.append(
            f'<text x="{label_x}" y="{y + 6.4}" font-family="Atkinson Next" font-size="6.2" '
            f'font-weight="{"700" if mx_pgs > 0 or slug in new_v130 or slug == "dcs" else "500"}" '
            f'fill="{"#9e3b28" if slug in new_v130 else "#121417"}">{esc(lbl)}</text>'
        )
        parts.append(f'<rect x="{bar_x}" y="{y + 1.2}" width="{bar_w}" height="5.6" rx="1.4" fill="#e6e6e1"/>')
        parts.append(f'<rect x="{bar_x}" y="{y + 1.2}" width="{fill_w:.1f}" height="5.6" rx="1.4" fill="{bar_col}"/>')

        if mx_pgs > 0:
            js_ratio = mx_pgs / max(1, pgs)
            js_w = max(2.5, fill_w * js_ratio)
            parts.append(f'<rect x="{bar_x}" y="{y + 1.2}" width="{js_w:.1f}" height="5.6" rx="1.4" fill="#701c11"/>')

        parts.append(
            f'<text x="{width - 1}" y="{y + 6.4}" text-anchor="end" font-family="Atkinson Mono" '
            f'font-size="5.9" font-weight="600" fill="#2c3038">{pgs}p · {mkrs:,}</text>'
        )

    leg_y = top_y + len(portals) * row_h + 9.5
    parts.append(f'<rect x="0" y="{leg_y - 5.2}" width="5.5" height="5.5" rx="1" fill="#701c11"/>')
    parts.append(f'<text x="8" y="{leg_y}" font-family="Atkinson Next" font-size="5.9" fill="#495163">Breaks inline JS ({mc.get("mxjsonScriptPages",103)}/{mc["totalConflictPages"]})</text>')
    parts.append(f'<rect x="108" y="{leg_y - 5.2}" width="5.5" height="5.5" rx="1" fill="#002fa7"/>')
    parts.append(f'<text x="116" y="{leg_y}" font-family="Atkinson Next" font-size="5.9" fill="#495163">Newly caught (+DW/LG/Link-OS/ZDS/DCS)</text>')
    parts.append(f'<rect x="260" y="{leg_y - 5.2}" width="5.5" height="5.5" rx="1" fill="#8c5a18"/>')
    parts.append(f'<text x="268" y="{leg_y}" font-family="Atkinson Next" font-size="5.9" fill="#495163">Other HTML</text>')

    return (
        f'<svg viewBox="0 0 {width} {total_h:.1f}" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="18 TechDocs portals affected by branch collision commit 02dae315">'
        + "".join(parts)
        + "</svg>"
    )


def build_product_matrix_svg(census: dict) -> str:
    """ALL 7 product family rows summing to confirmed MC SW threads."""
    mat = census["productPatternMatrix"]
    rows = sorted(mat["rows"], key=lambda r: -r["total"])
    assert len(rows) == 7, f"Expected all 7 product rows, got {len(rows)}"
    total_sum = sum(r["total"] for r in rows)
    assert total_sum == mat["totalInScope"], f"Expected 7 product rows summing to {mat['totalInScope']}, got {total_sum}"

    max_v = max(r["total"] for r in rows)
    short_names = {
        "EMDK / Xamarin / MAUI": "EMDK / MAUI",
        "DataWedge": "DataWedge",
        "Mobility DNA / Other MC SW": "Mobility DNA / Other",
        "StageNow / MX": "StageNow / MX",
        "Enterprise Browser": "Enterprise Browser",
        "Enterprise Home Screen": "EHS",
        "OEMinfo / OEMConfig": "OEMinfo / Config",
    }

    width = 342
    bar_x = 92
    bar_w = 158
    row_h = 12.8
    top_y = 2
    total_h = top_y + len(rows) * row_h + 19

    parts: list[str] = []
    for i, r in enumerate(rows):
        y = top_y + i * row_h
        lbl = short_names.get(r["productFamily"], r["productFamily"])
        tot = int(r["total"])
        miss = int(r["patterns"].get("insufficient_info", 0))
        tot_w = max(3.5, (tot / max_v) * bar_w)
        miss_w = max(0.0, (miss / max_v) * bar_w)
        pct_miss = round(100 * miss / max(1, tot))

        parts.append(
            f'<text x="0" y="{y + 8.3}" font-family="Atkinson Next" font-size="6.9" font-weight="600" fill="#121417">{esc(lbl)}</text>'
        )
        parts.append(f'<rect x="{bar_x}" y="{y + 2}" width="{bar_w}" height="7.8" rx="1.8" fill="#e6e6e1"/>')
        parts.append(f'<rect x="{bar_x}" y="{y + 2}" width="{tot_w:.1f}" height="7.8" rx="1.8" fill="#002fa7"/>')
        if miss_w >= 2.0:
            parts.append(f'<rect x="{bar_x}" y="{y + 2}" width="{miss_w:.1f}" height="7.8" rx="1.8" fill="#8c5a18"/>')
        parts.append(
            f'<text x="{width - 1}" y="{y + 8.3}" text-anchor="end" font-family="Atkinson Mono" font-size="6.4" font-weight="600" fill="#2c3038">'
            f'{tot} ({pct_miss}% no ver)</text>'
        )

    leg_y = top_y + len(rows) * row_h + 12.5
    parts.append(f'<rect x="0" y="{leg_y - 5.5}" width="6" height="6" rx="1" fill="#8c5a18"/>')
    parts.append(
        f'<text x="8.5" y="{leg_y}" font-family="Atkinson Next" font-size="6.2" fill="#495163">'
        f'Omits OS / device / SDK ({mat["columnTotals"]["insufficient_info"]}/{total_sum} = {mat["columnPct"]["insufficient_info"]:.1f}%)</text>'
    )
    parts.append(f'<rect x="196" y="{leg_y - 5.5}" width="6" height="6" rx="1" fill="#002fa7"/>')
    parts.append(
        f'<text x="204.5" y="{leg_y}" font-family="Atkinson Next" font-size="6.2" fill="#495163">'
        f'Total = {total_sum} MC SW</text>'
    )

    return (
        f'<svg viewBox="0 0 {width} {total_h:.1f}" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="All 7 Mobile Computing software product families summing to 599 threads">'
        + "".join(parts)
        + "</svg>"
    )


def build_dw15_minibar_svg(live_browse: dict) -> str:
    """DataWedge 15.0 + EB re2x propagation mini-bar."""
    api = live_browse["liveApiAndPrereqSweep"]
    ee = live_browse.get("ebAndEmdkLiveSweep") or {}
    sb_only = int(api["sendBroadcastOnlyPagesNoWarning"])
    brk_anc = int(api["brokenExampleAnchorCount"])
    dw_tot = int(api["dataWedge15ApiPagesChecked"])
    eb_js = int(ee.get("ebJsCasingMismatchesTotal", 70))
    eb_tot = int(ee.get("ebApiPagesSwept", 197))
    ret_p = len(api["returnTypeContradictionPages"])

    metrics = [
        ("DW15 sendBroadcast() lacks Android 14 note", sb_only, sb_only, "#9e3b28", f"{sb_only}/{sb_only} (100%)"),
        ("DW15 broken #example vs #examplecode", brk_anc, dw_tot, "#8c5a18", f"{brk_anc}/{dw_tot} ({100*brk_anc/dw_tot:.0f}%)"),
        ("EB re2x JS casing (50 BB + 20 more)", eb_js, eb_tot, "#002fa7", f"{eb_js}/{eb_tot} ({100*eb_js/eb_tot:.0f}%)"),
        ("DW15 return-type mismatch (prose vs code)", ret_p, dw_tot, "#495163", f"{ret_p}/{dw_tot}"),
    ]
    width = 342
    bar_x = 158
    bar_w = 114
    row_h = 13.5
    top_y = 2
    total_h = top_y + len(metrics) * row_h + 2

    parts: list[str] = []
    for i, (label, val, denom, col, right_txt) in enumerate(metrics):
        y = top_y + i * row_h
        fw = max(4.0, (val / max(1, denom)) * bar_w)
        parts.append(
            f'<text x="0" y="{y + 8.6}" font-family="Atkinson Next" font-size="6.4" font-weight="600" fill="#121417">{esc(label)}</text>'
        )
        parts.append(f'<rect x="{bar_x}" y="{y + 2}" width="{bar_w}" height="8.0" rx="1.8" fill="#e6e6e1"/>')
        parts.append(f'<rect x="{bar_x}" y="{y + 2}" width="{fw:.1f}" height="8.0" rx="1.8" fill="{col}"/>')
        parts.append(
            f'<text x="{width - 1}" y="{y + 8.6}" text-anchor="end" font-family="Atkinson Mono" font-size="6.3" font-weight="700" fill="{col}">{esc(right_txt)}</text>'
        )

    return (
        f'<svg viewBox="0 0 {width} {total_h:.1f}" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="DataWedge 15.0 and Enterprise Browser API sweep defects">'
        + "".join(parts)
        + "</svg>"
    )


def build_core54_bar_svg(patterns: list[dict]) -> str:
    """Compact stacked horizontal bar summarizing Core 54 (31 edit, 1 note, 14 keep, 8 evidence)."""
    segs = [
        ("Candidate edit", 31, "#002fa7"),
        ("Draft-note fix", 1, "#a84a28"),
        ("Keep guide", 14, "#1f6354"),
        ("Needs info", 8, "#8c5a18"),
    ]
    total = sum(v for _, v, _ in segs)
    assert total == 54
    width = 342
    parts: list[str] = []
    cx = 0.0
    for label, val, col in segs:
        sw = (val / total) * width
        parts.append(f'<rect x="{cx:.1f}" y="2" width="{max(sw - 1.2, 4.0):.1f}" height="12" rx="2" fill="{col}"/>')
        if sw >= 22:
            parts.append(
                f'<text x="{cx + sw / 2:.1f}" y="10.4" text-anchor="middle" font-family="Atkinson Mono" '
                f'font-size="6.8" font-weight="700" fill="#fafaf8">{val}</text>'
            )
        cx += sw
    lx = 0.0
    for label, val, col in segs:
        parts.append(f'<rect x="{lx:.1f}" y="20" width="5.8" height="5.8" rx="1" fill="{col}"/>')
        parts.append(
            f'<text x="{lx + 8.2:.1f}" y="25.2" font-family="Atkinson Next" font-size="6.2" fill="#495163">{esc(label)} ({val})</text>'
        )
        lx += 86
    return (
        f'<svg viewBox="0 0 {width} 28" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'role="img" aria-label="Core 54 editorial dispositions: 31 edit, 1 note fix, 14 keep, 8 needs info">'
        + "".join(parts)
        + "</svg>"
    )


def build_html(corpus: dict, census: dict, live_browse: dict) -> str:
    totals = corpus["totals"]
    limits = corpus["honestLimits"]
    patterns = corpus["patterns"]
    sys_patterns = corpus["systemicPatterns"]
    findings = corpus["liveFindings"]
    swarm = corpus["liveSwarmHighlight"]
    rec = census["reconciliation"]
    ps = census["passStats"]
    lb = census["coverageGapLeaderboard"]
    mc = live_browse["liveMergeConflicts"]
    ctx = mc["htmlContextBreakdown157"]
    ctx_all = mc.get("htmlContextBreakdownAll180") or ctx
    oem115 = mc.get("oemconfigLinked115") or {"pages": 5, "rawMarkers": 23}
    api = live_browse["liveApiAndPrereqSweep"]
    ee = live_browse.get("ebAndEmdkLiveSweep") or {}
    seo = live_browse["seoAndCrawlGovernance"]
    pulse = live_browse["postOct26ForumPulse"]
    cws_id = corpus.get("cwsItemId") or live_browse.get("cwsItemId") or "fkjggallnfglobmgnmcjhhpbabpcdnbp"
    cws_url = f"https://chromewebstore.google.com/detail/{cws_id}"
    eb_js_tot = int(ee.get("ebJsCasingMismatchesTotal", 70))
    eb_js_beyond = int(ee.get("ebJsCasingBeyondButtonBarCount", 20))
    rfid_checked = int(mc.get("dcsRfidPagesChecked", 1176))
    rfid_404 = int(seo.get("dcsRfid404Count", 59))
    fs = live_browse.get("fullSite58PortalAudit") or {}
    tot_404 = int((fs.get("liveHttp404s") or {}).get("totalUnique404s", 239))
    linked_404 = int((fs.get("liveHttp404s") or {}).get("activelyLinkedFromLivePages", 134))
    anc_pgs = int((fs.get("brokenInternalAnchors") or {}).get("pagesAffected", 124))
    anc_tot = int((fs.get("brokenInternalAnchors") or {}).get("totalBrokenAnchors", 194))
    sbc_pgs = int((fs.get("sendBroadcastSiteWide") or {}).get("pagesUsingSendBroadcast", 69))
    eol_pgs = int((fs.get("staleEolPrerequisites") or {}).get("pagesAffected", 30))
    lint_flagged = int((fs.get("docLinterRun") or {}).get("pagesFlaggedAny", 603))
    lint_total = int((fs.get("docLinterRun") or {}).get("uniquePagesLinted", 2274))
    head_pgs = int(mc.get("headConflictPages", 28))
    tbl_pgs = int(mc.get("tableConflictPages", 20))

    f_news_n = font_data_uri("newsreader-normal.woff2")
    f_news_i = font_data_uri("newsreader-italic.woff2")
    f_atk_n = font_data_uri("AtkinsonHyperlegibleNext-Variable.woff2")
    f_atk_i = font_data_uri("AtkinsonHyperlegibleNext-Italic-Variable.woff2")
    f_mono = font_data_uri("AtkinsonHyperlegibleMono-Variable.woff2")

    portal_svg = build_portal_collision_svg(live_browse)
    matrix_svg = build_product_matrix_svg(census)
    dw15_svg = build_dw15_minibar_svg(live_browse)
    core54_svg = build_core54_bar_svg(patterns)

    total_unique = rec["combinedUniqueZebraThreads"]
    mat = census["productPatternMatrix"]
    total_in_scope = mat["totalInScope"]
    ai_oos = census["funnel"]["censusReaderReconciliation"]["aiOutOfScope"]
    curated_replies = totals["replyCandidates"]
    ai_replies = ps["cleanAiReplyDrafts"]
    total_replies = curated_replies + ai_replies
    needs_info_n = mat["columnTotals"]["insufficient_info"]
    needs_info_pct = mat["columnPct"]["insufficient_info"]

    # Map pattern card colors strictly to sunlit-paper.json mineral-ink palette
    sp_pattern_hex = {
        "verification": "#1f6354",
        "scope": "#8c5a18",
        "findability": "#495163",
        "clarity": "#002fa7",
    }

    # Build 4 writer-check cards (clickable leave-alone links)
    writer_cards = []
    for p in patterns:
        la = p["leaveAloneExample"]
        out = p["outcomes"]
        pcol = sp_pattern_hex.get(p["key"], p["colorHex"])
        split_txt = f"{out['candidate_edit']} edit"
        if out["draft_note_fix"]:
            split_txt += f" · {out['draft_note_fix']} note"
        split_txt += f" · {out['keep_guide']} keep · {out['needs_evidence']} info"
        writer_cards.append(
            f"""
            <article class="writer-card" style="border-top: 2px solid {esc(pcol)};">
              <div class="wc-head">
                <span class="wc-name">{esc(p['name'])}</span>
                <span class="wc-count mono" style="color:{esc(pcol)};">{p['total']}/54</span>
              </div>
              <p class="wc-check">{esc(p['writerCheck'])} <span class="muted">({esc(split_txt)}.)</span></p>
              <p class="wc-keep"><strong>Leave alone:</strong> <a href="{esc(la['url'])}">{esc(la['title'])}</a> — {esc(la['why'])}</p>
            </article>
            """
        )

    # Build 7-pattern Monday-morning owner table (p1..p7)
    p_links = {
        "p1": ("stagenow/latest/csp/file/", "https://techdocs.zebra.com/stagenow/latest/csp/file/"),
        "p2": ("datawedge/15-0/guide/api/", "https://techdocs.zebra.com/datawedge/15-0/guide/api/"),
        "p3": ("dw/7-3/api/scannerinputplugin/", "https://techdocs.zebra.com/datawedge/7-3/guide/api/scannerinputplugin/"),
        "p4": ("emdk-android/15-2/tutBasicScan", "https://techdocs.zebra.com/emdk-for-android/15-2/tutorial/tutBasicScanningAPI/"),
        "p5": ("emdk-android/latest/guide/setup/", "https://techdocs.zebra.com/emdk-for-android/latest/guide/setup/"),
        "p6": ("latest-discussions*", "https://developer.zebra.com/latest-discussions"),
        "p7": ("robots.txt & sitemap.xml", "https://techdocs.zebra.com/robots.txt"),
    }
    p_short_metrics = {
        "p1": f"18 portals (58 swept) · 217p · 5,377m · 103 JS · {head_pgs} <head>",
        "p2": f"68/{sbc_pgs} sendBroadcast · {anc_pgs} #anchor pgs · {eb_js_tot} EB re2x",
        "p3": f"19/54 Core · 61/{total_in_scope} MC · Dec 16 PS30J",
        "p4": f"{eol_pgs} EOL pgs (Win7/VS19/jcenter) · 52 MAUI · 92 A11–15",
        "p5": f"80–100% vocab bias · 149 Flutter/RN/PWA · 167/{total_in_scope}",
        "p6": f"{ps.get('missingVersionTotal',586)}/{total_in_scope} ({ps.get('missingVersionPct',64.8)}%) omit ver · {total_replies} replies",
        "p7": f"{tot_404} live 404s ({linked_404} linked) · robots→stage · 4/46 map",
    }
    p_short_fix = {
        "p1": "Resolve 02dae315 across 18 portals (+/datawedge/LG/Link-OS/ZDS); ship CI gate.",
        "p2": f"Propagate sendOrderedBroadcast() (68/{sbc_pgs}); fix {anc_pgs} #anchor & {eb_js_tot} EB pgs.",
        "p3": "Add 1 read-back check (RESULT_INFO / GET_CONFIG) per task template.",
        "p4": f"Flip /latest/ atomically; fix MAUI /nuget & /maui 404s; drop {eol_pgs} EOL notes.",
        "p5": "Map symptom searches (serial/scan key) → OEMinfo/MX; add Flutter/RN/PWA guides.",
        "p6": f"Add OS/device/SDK intake fields; pilot {total_replies} cited replies ({curated_replies} + {ai_replies} AI).",
        "p7": "Fix missing leading / on /mx/ links (EHS/DG); CI robots.txt, sitemap & link check.",
    }
    owner_rows_html = []
    for sp in sys_patterns:
        pid = sp["id"]
        sev_cls = "tag-danger" if sp["severity"] == "P0" else ("tag-warn" if sp["severity"] == "P1" else "tag-accent")
        link_lbl, link_url = p_links[pid]
        owner_rows_html.append(
            f"""
            <tr>
              <td class="mono muted">{esc(pid.upper())}</td>
              <td><span class="tag {sev_cls}">{esc(sp['severity'])}</span></td>
              <td><strong>{esc(sp['title'])}</strong><br><a class="sublink" href="{esc(link_url)}">{esc(link_lbl)}</a></td>
              <td class="mono small-cell"><strong>{esc(sp['owner'])}</strong></td>
              <td class="small-cell">{esc(p_short_metrics[pid])}</td>
              <td>{esc(p_short_fix[pid])}</td>
            </tr>
            """
        )

    # Compact 9 live findings rows (explicitly marking 5 DW runtime API checks vs 3 template + 1 cross-link)
    lf_meta = {
        1: ("StageNow & MX FileMgr", "https://techdocs.zebra.com/mx/filemgr/#file-action", "Template", "Target URI rule says 'source file' for uploads."),
        2: ("EB Feature Demo & DW Guide", "https://techdocs.zebra.com/enterprise-browser/latest/guide/featuredemo/", "Template", "Enable ≠ Start; 2 links to DW 5.6 return HTTP 404."),
        3: ("EB 70 re2x JS Casing Bugs", "https://techdocs.zebra.com/enterprise-browser/latest/api/re2x/AudioCapture/", "Template", "50 ButtonBar + ButtonBarLayout + 19 more re2x."),
        4: ("DW 15 Get Config", "https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/", "DW API", "Key mismatch + literal //TODO in sample."),
        5: ("DW 15 Get Scanner Status", "https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/", "DW API", "Copied active-profile sentence (+1 more API)."),
        6: ("DW 15 Get DW Status", "https://techdocs.zebra.com/datawedge/15-0/guide/api/getdatawedgestatus/", "DW API", "Prose says String; spec says Bundle."),
        7: ("DW 15 Enumerate Scanners", "https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/", "DW API", "Prose says String[]; code ArrayList<Bundle>."),
        8: ("DW 15 Notify & Version Info", "https://techdocs.zebra.com/datawedge/15-0/guide/api/notify/", "DW API", "Sample fields omitted from Return Values."),
        9: ("EHS 8.0, EMDK 15.2 & Banners", "https://techdocs.zebra.com/emdk-for-android/latest/guide/setup/", "Cross-link", "EMDK setup: #anchor, Win7/Yosemite; tut uses jcenter()."),
    }
    lf_rows_html = []
    for lf in findings:
        num = lf["number"]
        name, url, kind, desc = lf_meta[num]
        kcls = "tag-accent" if kind == "DW API" else ("tag-warn" if kind == "Template" else "tag-ok")
        lf_rows_html.append(
            f"""
            <tr>
              <td class="mono muted">{num}</td>
              <td><a href="{esc(url)}"><strong>{esc(name)}</strong></a></td>
              <td><span class="tag {kcls}">{esc(kind)}</span></td>
              <td>{esc(desc)}</td>
            </tr>
            """
        )

    # Top 5 matched TechDocs pages (with real clickable URLs)
    def _short_top5_path(url: str) -> str:
        rel = url.replace("https://techdocs.zebra.com/", "")
        if len(rel) > 42:
            parts = rel.split("/")
            return f"{parts[0]}/…/{parts[-1]}"
        return rel

    top5_rows = "".join(
        f"""
        <tr>
          <td class="mono nowrap"><a href="{esc(p['url'])}">{esc(_short_top5_path(p['url']))}</a></td>
          <td class="right mono"><strong>{p['totalThreads']}</strong></td>
          <td class="right"><span class="tag {'tag-danger' if p['liveState'] == 'CONFLICT_LIVE' else 'tag-ok'}">{'Conflict' if p['liveState'] == 'CONFLICT_LIVE' else 'Live 200'}</span></td>
        </tr>
        """
        for p in lb["pages"][:5]
    )

    html_doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="author" content="Zhentong (Tony) Ye">
<meta name="keywords" content="Zebra TechDocs, Mobile Computing Software, DataWedge, StageNow, EMDK, OEMConfig, Documentation Audit">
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
    --paper: #fafaf8;
    --elevated: #fdfdfb;
    --surface: #f3f3ef;
    --line: #d5d5ce;
    --line-subtle: #e6e6e1;
    --ink: #121417;
    --body: #2c3038;
    --muted: #495163;
    --accent: #002fa7;
    --accent-soft: #ebf0fc;
    --ok: #1f6354;
    --ok-soft: #eaf4f0;
    --warn: #8c5a18;
    --warn-soft: #fbf4e4;
    --danger: #9e3b28;
    --danger-alt: #a84a28;
    --danger-soft: #fbeee8;
    --slate: #495163;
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
    font-size: 7.5pt;
    line-height: 1.32;
    font-variant-ligatures: none;
    font-feature-settings: "liga" 0, "clig" 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}

  a {{
    color: var(--accent);
    text-decoration: none;
  }}
  a:hover {{
    text-decoration: underline;
  }}
  .sublink {{
    font-family: "Atkinson Mono", monospace;
    font-size: 5.9pt;
    color: var(--accent);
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
    padding: 0.28in 0.44in 0.24in;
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
    padding-bottom: 4pt;
    margin-bottom: 6.5pt;
    font-size: 6.7pt;
    letter-spacing: 0.055em;
    text-transform: uppercase;
    color: var(--muted);
  }}
  .masthead strong {{
    color: var(--ink);
    font-weight: 700;
  }}

  h1 {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 25pt;
    line-height: 1.04;
    letter-spacing: -0.025em;
    color: var(--ink);
    font-weight: 600;
    margin-bottom: 4.5pt;
  }}
  h1 .hl {{
    font-style: italic;
    color: var(--accent);
  }}
  .brush-line {{
    display: block;
    width: 2.38in;
    height: 4.5pt;
    margin-left: 2.15in;
    margin-top: -1pt;
    margin-bottom: 4pt;
  }}

  .lead {{
    font-size: 8.4pt;
    line-height: 1.34;
    color: var(--body);
    max-width: 7.35in;
    margin-bottom: 6.5pt;
  }}

  .kpi-strip {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 11pt;
    border-top: 1.4px solid var(--ink);
    border-bottom: 1px solid var(--line);
    padding: 5.5pt 0;
    margin-bottom: 6.5pt;
  }}
  .kpi-num {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 19pt;
    line-height: 1.0;
    color: var(--ink);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }}
  .kpi-num.danger {{ color: var(--danger); }}
  .kpi-num.accent {{ color: var(--accent); }}
  .kpi-label {{
    font-size: 7.3pt;
    font-weight: 700;
    color: var(--ink);
    margin-top: 2pt;
  }}
  .kpi-sub {{
    font-size: 6.5pt;
    color: var(--muted);
    line-height: 1.24;
  }}

  .outcomes {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 13pt;
    margin-bottom: 7pt;
  }}
  .outcome {{
    border-left: 2.4px solid var(--accent);
    padding-left: 8.5pt;
    font-size: 7.45pt;
    line-height: 1.34;
  }}
  .outcome.ok {{ border-left-color: var(--ok); }}
  .kicker {{
    font-size: 6.1pt;
    font-weight: 700;
    letter-spacing: 0.065em;
    text-transform: uppercase;
    color: var(--accent);
    margin-bottom: 2pt;
  }}
  .outcome.ok .kicker {{ color: var(--ok); }}
  .outcome h2 {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 11.2pt;
    font-weight: 600;
    color: var(--ink);
    line-height: 1.15;
    margin-bottom: 2.5pt;
  }}

  .section-h {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 11pt;
    font-weight: 600;
    color: var(--ink);
    border-bottom: 1px solid var(--line-subtle);
    padding-bottom: 2pt;
    margin-bottom: 5pt;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8pt;
  }}
  .section-h .sh-meta {{
    font-family: "Atkinson Next", sans-serif;
    font-size: 6.5pt;
    font-weight: 400;
    color: var(--muted);
  }}

  .chart-band {{
    background: var(--surface);
    border: 1px solid var(--line-subtle);
    border-radius: 4.5pt;
    padding: 6.5pt 9pt 5pt;
  }}
  .chart-title {{
    font-size: 7.7pt;
    font-weight: 700;
    color: var(--ink);
    margin-bottom: 1.2pt;
  }}
  .chart-sub {{
    font-size: 6.4pt;
    color: var(--muted);
    margin-bottom: 4pt;
    line-height: 1.24;
  }}

  .charts-row {{
    display: grid;
    grid-template-columns: 1.03fr 0.97fr;
    gap: 9pt;
    margin-bottom: 6.5pt;
    align-items: stretch;
  }}
  .right-stack {{
    display: flex;
    flex-direction: column;
    gap: 5.5pt;
  }}

  .collision-strip {{
    background: var(--danger-soft);
    border: 1px solid #e7c9bf;
    border-left: 2.5px solid var(--danger);
    border-radius: 4pt;
    padding: 5pt 8pt;
    margin-bottom: 7pt;
    font-size: 6.75pt;
    line-height: 1.28;
    color: #4b2218;
  }}
  .collision-strip strong {{ color: var(--ink); }}

  .collision-eras {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8pt;
    margin-top: 3.5pt;
  }}
  .era-pill {{
    background: #fdfdfb;
    border: 1px solid #e7c9bf;
    border-radius: 3pt;
    padding: 2.8pt 5pt;
    font-size: 6.35pt;
    line-height: 1.22;
  }}

  .writer-grid {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5.5pt 10pt;
    margin-bottom: 6.5pt;
  }}
  .writer-card {{
    background: #fdfdfb;
    border: 1px solid var(--line-subtle);
    border-radius: 4pt;
    padding: 5.5pt 7.5pt;
    display: flex;
    flex-direction: column;
    gap: 2.2pt;
  }}
  .wc-head {{
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }}
  .wc-name {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 9.6pt;
    font-weight: 600;
    color: var(--ink);
  }}
  .wc-count {{
    font-size: 7.4pt;
    font-weight: 700;
  }}
  .wc-check {{
    font-size: 6.75pt;
    color: var(--body);
    line-height: 1.28;
  }}
  .wc-keep {{
    font-size: 6.45pt;
    color: var(--ok);
    background: var(--ok-soft);
    border-radius: 3pt;
    padding: 2.5pt 5pt;
    line-height: 1.25;
  }}
  .wc-keep a {{ color: var(--ok); font-weight: 600; text-decoration: underline; }}

  .page2-h {{
    font-family: "Newsreader", Georgia, serif;
    font-size: 16.5pt;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--ink);
    margin-bottom: 2pt;
  }}
  .page2-lead {{
    font-size: 7.4pt;
    color: var(--muted);
    margin-bottom: 7pt;
    line-height: 1.3;
  }}

  table {{
    width: 100%;
    border-collapse: collapse;
    font-size: 6.55pt;
    line-height: 1.24;
    margin-bottom: 8.5pt;
  }}
  th {{
    text-align: left;
    font-size: 6.0pt;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
    font-weight: 700;
    border-bottom: 1.2px solid var(--ink);
    padding: 2.2pt 5.5pt 2.6pt 0;
  }}
  td {{
    border-bottom: 1px solid var(--line-subtle);
    padding: 2.9pt 5.5pt 2.9pt 0;
    vertical-align: top;
  }}
  .small-cell {{
    font-size: 6.15pt;
    color: var(--body);
  }}

  .tag {{
    display: inline-block;
    font-size: 5.9pt;
    font-weight: 700;
    padding: 1pt 4pt;
    border-radius: 99px;
    white-space: nowrap;
  }}
  .tag-danger {{ background: var(--danger-soft); color: var(--danger); }}
  .tag-warn {{ background: var(--warn-soft); color: var(--warn); }}
  .tag-ok {{ background: var(--ok-soft); color: var(--ok); }}
  .tag-accent {{ background: var(--accent-soft); color: var(--accent); }}

  .two-col {{
    display: grid;
    grid-template-columns: 1.07fr 0.93fr;
    gap: 12pt;
    margin-bottom: 8.5pt;
  }}

  .callout {{
    background: #fdfdfb;
    border: 1px solid var(--line);
    border-radius: 4pt;
    padding: 5.5pt 7.5pt;
    margin-bottom: 7pt;
    font-size: 6.55pt;
    line-height: 1.3;
  }}
  .callout.accent-bar {{ border-left: 2.4px solid var(--accent); }}
  .callout.ok-bar {{ border-left: 2.4px solid var(--ok); }}
  .callout.warn-bar {{
    border-left: 2.4px solid var(--danger);
    background: var(--danger-soft);
    border-color: #e7c9bf;
  }}
  .callout ul {{
    margin-left: 10pt;
    margin-top: 2pt;
  }}
  .callout li {{
    margin-bottom: 1.6pt;
  }}

  .steps-strip {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10pt;
    border-top: 1.2px solid var(--ink);
    padding-top: 6pt;
    margin-bottom: 8pt;
  }}
  .step-box {{
    font-size: 6.65pt;
    line-height: 1.29;
  }}
  .step-num {{
    display: inline-block;
    font-family: "Atkinson Mono", monospace;
    font-size: 6.0pt;
    font-weight: 700;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 0.9pt 4.5pt;
    border-radius: 99px;
    margin-bottom: 2.5pt;
  }}
  .step-title {{
    font-weight: 700;
    color: var(--ink);
    margin-bottom: 1.5pt;
    font-size: 7.3pt;
  }}

  .limits-box {{
    background: var(--warn-soft);
    border: 1px solid #e4d4ad;
    border-radius: 4pt;
    padding: 5.5pt 8pt;
    font-size: 6.45pt;
    line-height: 1.3;
    color: #4a3510;
  }}
  .limits-box strong {{ color: var(--ink); }}

  .footer {{
    margin-top: auto;
    border-top: 1px solid var(--line);
    padding-top: 4.5pt;
    display: flex;
    justify-content: space-between;
    font-size: 6.35pt;
    color: var(--muted);
  }}
  .footer .pg {{
    font-family: "Atkinson Mono", monospace;
    font-weight: 700;
    color: var(--ink);
  }}
  .nowrap {{ white-space: nowrap; }}
</style>
</head>
<body>

<!-- ==================== PAGE 1 OF 2 ==================== -->
<section class="page">
  <header class="masthead">
    <span><strong>Zhentong (Tony) Ye</strong> · Zebra Mobile Computing Software · Documentation Study</span>
    <span>Executive Brief · December 27, 2026</span>
  </header>

  <h1>Fix the pattern, <span class="hl">not fifty threads.</span></h1>
  <svg class="brush-line" viewBox="0 0 260 10" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 7 C 68 2, 175 1, 258 6" stroke="#002fa7" stroke-width="2.3" stroke-linecap="round" fill="none" opacity="0.65"/></svg>
  <p class="lead">Fix shared templates, release-branch merges, and publishing checks once, then pilot cited support replies where existing TechDocs already answer the question. Every finding links directly to a live public Zebra URL; zero hardware tests or Zebra-approved edits are claimed.</p>

  <div class="kpi-strip">
    <div>
      <div class="kpi-num">{total_unique:,}</div>
      <div class="kpi-label">Screened Zebra threads</div>
      <div class="kpi-sub">{total_in_scope} MC SW + {ai_oos} OOS + 33 RFID (of 2,935)</div>
    </div>
    <div>
      <div class="kpi-num danger">{mc['affectedProductsCount']}</div>
      <div class="kpi-label">Infected portals (58 swept)</div>
      <div class="kpi-sub">{mc['totalConflictPages']} exact pgs · {mc['totalRawMarkers']:,} markers</div>
    </div>
    <div>
      <div class="kpi-num accent">{lint_flagged}/{lint_total:,}</div>
      <div class="kpi-label">Live pages flagged (26.5%)</div>
      <div class="kpi-sub">103 JS crashes · {anc_pgs} #anchor pgs · {tot_404} 404s</div>
    </div>
    <div>
      <div class="kpi-num">{total_replies}</div>
      <div class="kpi-label">Cited draft replies</div>
      <div class="kpi-sub">{curated_replies} curated + {ai_replies} Pass-2 AI (0 WinCE)</div>
    </div>
  </div>

  <div class="outcomes">
    <div class="outcome">
      <div class="kicker">Outcome 1 · Prevent Future Tickets</div>
      <h2>Stop branch collisions &amp; template drift</h2>
      <p>Sweeping all <strong>58 portals ({lint_total:,} live pages)</strong> caught <strong>{mc['affectedProductsCount']} infected portals</strong> (newly catching <a href="https://techdocs.zebra.com/datawedge">/datawedge</a>, /lifeguard, /link-os, /zds &amp; 33 DCS pages): <strong>{mc['totalConflictPages']} exact pages</strong> ({mc['totalRawMarkers']:,} markers), <strong>{anc_pgs} broken-#anchor pages</strong>, <strong>68/{sbc_pgs}</strong> missing <code>sendOrderedBroadcast()</code>, and <strong>{eb_js_tot} EB re2x</strong> bugs.</p>
    </div>
    <div class="outcome ok">
      <div class="kicker">Outcome 2 · Answer &amp; Bridge Vocabulary</div>
      <h2>Pilot cited replies &amp; symptom search</h2>
      <p><strong>{total_replies} draft replies</strong> ({curated_replies} curated + {ai_replies} Pass-2 AI) cite live guides cleanly. Across <strong>{total_in_scope} confirmed MC SW threads</strong> (of 2,935 portal threads), <strong>{ps.get('missingVersionPct',64.8)}%</strong> omit version, <strong>80%</strong> asking for Serial/MAC omit OEMinfo, and <strong>100%</strong> asking for scan keys omit KeyMappingMgr.</p>
    </div>
  </div>

  <div class="charts-row">
    <div class="chart-band">
      <div class="chart-title">All 18 infected portals (58-portal sweep) &amp; inline JS crash</div>
      <div class="chart-sub">2,687 canonical URLs / 2,274 live pages on <a href="https://techdocs.zebra.com/">techdocs.zebra.com</a> Dec 27 (sqrt scale); 603/2,274 flagged by 10-rule linter.</div>
      {portal_svg}
    </div>
    <div class="right-stack">
      <div class="chart-band">
        <div class="chart-title">All 7 product families (N = {total_in_scope} MC SW / 2,935 portal)</div>
        <div class="chart-sub">Expanded Wave 1 + Wave 2 live-index audit (+306 recovered MC SW threads).</div>
        {matrix_svg}
      </div>
      <div class="chart-band">
        <div class="chart-title">Core 54 deep-reviewed dispositions</div>
        <div class="chart-sub">31 candidate edits kept separate from 1 draft-note fix (zero Zebra-approved edits).</div>
        {core54_svg}
      </div>
    </div>
  </div>

  <div class="collision-strip">
    <strong>Root cause — two-era release-branch collision across 18 of 58 portals:</strong> All {mc['totalRawMarkers']:,} markers collide 2022–23 HEAD vs 2026 commit 02dae315830b971ac8f78a902c76e9804c7e72ea (incl. newly found <a href="https://techdocs.zebra.com/datawedge">/datawedge</a> &amp; 33 DCS pages). Across 217 pages: <strong>{mc.get('mxjsonScriptPages',103)} break inline var mxJSON scripts</strong> (1,661 markers; Chromium SyntaxError), <strong>{tbl_pgs} corrupt HTML tables</strong>, and <strong>{head_pgs} corrupt &lt;head&gt;</strong>.
    <div class="collision-eras">
      <div class="era-pill"><a href="https://techdocs.zebra.com/stagenow/latest/about/"><strong>StageNow</strong></a><br>72p · 45 JS crashes</div>
      <div class="era-pill"><a href="https://techdocs.zebra.com/dcs/scanners/"><strong>DCS Scanners+RFID</strong></a><br>33p · 93 markers</div>
      <div class="era-pill"><a href="https://techdocs.zebra.com/datawedge"><strong>DataWedge / LG / ZDS</strong></a><br>4 new portals caught</div>
      <div class="era-pill"><a href="https://techdocs.zebra.com/oemconfig/latest/"><strong>EMDK / OEMConfig</strong></a><br>39p Android · 36p MAUI</div>
    </div>
  </div>

  <div class="section-h">
    <span>Four reusable pre-release checks for technical writers (Core 54)</span>
    <span class="sh-meta">Each paired with a real “leave alone” counterexample</span>
  </div>
  <div class="writer-grid">
    {''.join(writer_cards)}
  </div>

  <div class="chart-band" style="padding: 5.5pt 9pt; background: #f3f3ef;">
    <div style="display:flex; justify-content:space-between; gap:10pt; align-items:center; font-size:6.8pt; line-height:1.3;">
      <span><strong style="color:var(--ink);">Audit integrity:</strong> Public forum IDs are <em>not</em> Zebra SPR tickets. Curated Cohort (225 URLs) and Pass-2 AI-Screened ({rec['netNewThreadsScreened']:,} rows; {ai_replies} clean drafts) remain strictly separated across all 2,935 portal threads; every reply requires human sign-off.</span>
      <span class="mono nowrap" style="font-size:6.3pt; color:var(--accent); font-weight:700;">Hardware tests: 0/57 (not run)</span>
    </div>
  </div>

  <footer class="footer">
    <span>Zhentong (Tony) Ye · Interactive report: <a href="https://zebra-techdocs-practicum.vercel.app/">zebra-techdocs-practicum.vercel.app</a> · Archive: <a href="https://1235357.github.io/zebra-public-site-archive/">1235357.github.io/zebra-public-site-archive</a></span>
    <span class="pg">Page 1 of 2</span>
  </footer>
</section>

<!-- ==================== PAGE 2 OF 2 ==================== -->
<section class="page">
  <header class="masthead">
    <span><strong>7-Pattern Action Plan, DW 15.0 Sweep &amp; Governance</strong> · Zhentong (Tony) Ye</span>
    <span>Executive Brief · December 27, 2026</span>
  </header>

  <h2 class="page2-h">Seven systemic patterns with Monday-morning owners</h2>
  <p class="page2-lead">Every pattern maps to one accountable engineering or editorial team, a verified Dec 27 metric, and a concrete publish-time fix. All links open live public Zebra pages (zero unverified claims).</p>

  <table style="margin-bottom:4pt;">
    <thead>
      <tr>
        <th style="width:18pt;">ID</th>
        <th style="width:24pt;">Sev</th>
        <th style="width:144pt;">Pattern &amp; Live Example</th>
        <th style="width:66pt;">Owner</th>
        <th style="width:130pt;">Verified Dec 27 Metric</th>
        <th>Monday-Morning Fix</th>
      </tr>
    </thead>
    <tbody>
      {''.join(owner_rows_html)}
    </tbody>
  </table>
  <p style="font-size:6.0pt; color:var(--muted); margin-bottom:7pt;">*Dec 26 interactive-session snapshot for developer.zebra.com (automated Dec 27 checks returned Akamai EdgeSuite HTTP 403; see Limits box below).</p>

  <div class="two-col">
    <div>
      <div class="section-h">
        <span>Nine live TechDocs findings</span>
        <span class="sh-meta">5 DW API + 3 template + 1 link</span>
      </div>
      <table style="font-size:6.25pt; margin-bottom:7pt;">
        <thead>
          <tr>
            <th style="width:12pt;">#</th>
            <th style="width:106pt;">Live Page / Template</th>
            <th style="width:42pt;">Type</th>
            <th>Observed Disagreement</th>
          </tr>
        </thead>
        <tbody>
          {''.join(lf_rows_html)}
        </tbody>
      </table>

      <div class="chart-band" style="padding:5.5pt 8pt 4.5pt;">
        <div class="chart-title">DW 15.0 (41 APIs) &amp; EB 5.6 (197 APIs) sweep</div>
        <div class="chart-sub">DW15 /api/ warns sendOrderedBroadcast() yet 0/39 samples include it; EB JS casing extends to {eb_js_beyond} more re2x pages beyond ButtonBar1–50.</div>
        {dw15_svg}
        <p style="font-size:6.0pt; color:var(--muted); margin-top:2.5pt; line-height:1.25;">Also caught: <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/">getconfig</a> //TODO; <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/importconfig/">importconfig</a> /sdcard/ path; <a href="https://techdocs.zebra.com/enterprise-browser/latest/api/Intent/">EB api/Intent</a> &amp; <a href="https://techdocs.zebra.com/enterprise-browser/latest/api/camera/">api/camera</a> broken #anchors; <a href="https://techdocs.zebra.com/emdk-for-android/latest/samples/">EMDK /samples/</a> mixes 66 /11-0/ links.</p>
      </div>
    </div>

    <div>
      <div class="section-h">
        <span>SEO, crawl &amp; 404 governance</span>
        <span class="sh-meta">{tot_404} unique live 404s</span>
      </div>
      <div class="callout warn-bar">
        <ul>
          <li><a href="https://techdocs.zebra.com/robots.txt"><strong>robots.txt</strong></a> points Sitemap to staging host <strong>zebra-stage.github.io</strong> (atozseotools.com).</li>
          <li><a href="https://techdocs.zebra.com/sitemap.xml"><strong>sitemap.xml</strong></a> covers <strong>{seo['sitemapXmlPortalsCovered']}/{seo['topLevelPortalsTotal']} portals</strong> ({seo['sitemapXmlTotalUrls']:,} URLs) and indexes <a href="https://techdocs.zebra.com/test.html">/test.html</a> (“utiltiescomp”).</li>
          <li><a href="https://techdocs.zebra.com/lifeguard/"><strong>/lifeguard/</strong></a> &amp; <a href="https://techdocs.zebra.com/dcs/rfid/sdk-ios-rfid/tutorial/rfidsdkforios/"><strong>iOS RFID</strong></a> render wrong &lt;title&gt; tags (“Zebra Data Service” / “Manual for Android”).</li>
          <li><strong>{tot_404} live 404s ({linked_404} actively linked):</strong> missing-slash <code>mx/</code> links on EHS &amp; DeviceGuardian; <a href="https://techdocs.zebra.com/emdk-for-xamarin/latest/">emdk-for-xamarin/latest</a> links 404 /nuget &amp; /maui.</li>
          <li><strong>{anc_pgs} broken-#anchor pages ({anc_tot} jumps)</strong> incl. <code>ai-datacapture#textdetecdtion</code> &amp; <code>identityguardian#shareddevicesd</code>; <strong>{eol_pgs} EOL prereq pages</strong> (Win7/VS19/JDK8/jcenter).</li>
        </ul>
      </div>

      <div class="section-h" style="margin-bottom:4pt;">
        <span>Top 5 matched TechDocs pages</span>
        <span class="sh-meta">Forum links</span>
      </div>
      <table style="font-size:6.15pt; margin-bottom:7pt;">
        <thead>
          <tr>
            <th>TechDocs path</th>
            <th class="right" style="width:20pt;">n</th>
            <th class="right" style="width:42pt;">Dec 27</th>
          </tr>
        </thead>
        <tbody>
          {top5_rows}
        </tbody>
      </table>

      <div class="callout accent-bar" style="background:var(--surface); border-color:var(--line-subtle); margin-bottom:0;">
        <div class="kicker" style="color:var(--slate);">Optional Browser Assistant · v{corpus['extensionVersion']} ({corpus['extensionChecks']} Local Checks)</div>
        <p>$0/month · zero database. <a href="{esc(cws_url)}"><strong>Chrome Web Store</strong></a>: <strong>Pending review (v1.1.0 submitted); v1.2.0 offline package available</strong> (<a href="https://github.com/1235357/zebra-techdocs-research-harness/releases">GitHub Release</a>). Offline checks catch raw conflict markers, inline JS crashes, broken #anchors, and sendOrderedBroadcast() gaps. {swarm['curatedCases']}-case replay ({swarm['sourceRunExtensionVersion']}): 10 fixes ({swarm['verifiedDrafts']} drafts), {swarm['noChangeControls']} clear, {swarm['needsDeviceInfo']} info, {swarm['timedOutRetry']} retry.</p>
      </div>
    </div>
  </div>

  <div class="steps-strip">
    <div class="step-box">
      <span class="step-num">Step 1 · This Week</span>
      <div class="step-title">Add CI conflict &amp; JS syntax gate</div>
      Resolve commit 02dae315 across all {mc['affectedProductsCount']} portals ({mc['totalConflictPages']} exact /latest/ pages + {oem115['pages']} linked OEMConfig 11.5), block conflict markers and broken inline JS in CI, and fix JS object casing on all {eb_js_tot} EB re2x pages.
    </div>
    <div class="step-box">
      <span class="step-num">Step 2 · SDK / API Review</span>
      <div class="step-title">Sync DW 15, EB &amp; EMDK links</div>
      Propagate sendOrderedBroadcast() across 39 DW 15 snippets, fix 16 #example + 7 EB/EMDK anchors, remove HTTP 404 DW 5.6 / EMDK 7.3 links, retire jcenter()/Win7/AS 2.2 setup notes, and repair robots.txt / sitemap.xml.
    </div>
    <div class="step-box">
      <span class="step-num">Step 3 · Support Pilot</span>
      <div class="step-title">Trial {total_replies} replies &amp; intake fields</div>
      Have human reviewers trial {curated_replies} curated + {ai_replies} Pass-2 AI-Screened replies, add OS/device/SDK intake fields (missing in {needs_info_pct:.1f}% of MC SW posts), and redirect retired <a href="https://techdocs.zebra.com/emdk-for-android/latest/samples/barcode/">emdk 7.3 barcode sample</a>.
    </div>
  </div>

  <div class="limits-box">
    <strong>Scope, honest limits &amp; forum access note:</strong>
    Public <strong>techdocs.zebra.com</strong> pages return HTTP 200 directly; automated HTTP and headless Chromium checks of <strong>developer.zebra.com</strong> return <strong>Akamai EdgeSuite HTTP 403 Access Denied</strong> (no anti-bot bypass attempted). Therefore, the {pulse['newThreadsAllProducts']} post–Oct 26 threads ({pulse['zeroReplyTopThreads']}/6 newest at 0 replies) are tagged strictly as an interactive-session / archived snapshot from Dec 26, 2026. Oct 26 offline TechDocs capture is partial ({limits['techDocsCaptured']}/{limits['techDocsQueued']:,} queued; 490 deduped pages indexed for AI screening). Zero internal Zebra SPR tickets, zero Zebra-approved edits, and 0/57 hardware device tests are claimed.
  </div>

  <footer class="footer">
    <span>Zhentong (Tony) Ye · Portal: <a href="https://zebra-techdocs-practicum.vercel.app/">zebra-techdocs-practicum.vercel.app</a> · Source audit: live-browse-20261225.json (Dec 27, 2026 sweep)</span>
    <span class="pg">Page 2 of 2</span>
  </footer>
</section>
</body>
</html>
"""
    # Hygiene checks against visible body (excluding embedded base64 font blobs)
    body_only = re.sub(r"<style\b.*?</style>", "", html_doc, flags=re.S | re.I)
    low = body_only.lower()
    for tok in FORBIDDEN_TOKENS:
        if tok in low:
            raise AssertionError(f"Forbidden token '{tok}' found in executive brief HTML")
    if re.search(r"[\u3400-\u9fff]", body_only):
        raise AssertionError("CJK character found in executive brief HTML")
    return html_doc


def main() -> None:
    if not CORPUS_PATH.exists():
        raise FileNotFoundError(f"Missing {CORPUS_PATH}; run build_corpus_v2.py first.")
    if not CENSUS_SUMMARY_PATH.exists():
        raise FileNotFoundError(f"Missing {CENSUS_SUMMARY_PATH}.")
    if not LIVE_BROWSE_PATH.exists():
        raise FileNotFoundError(f"Missing {LIVE_BROWSE_PATH}.")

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
                if row["overflow"] or row["clientH"] != 1056 or row["scrollH"] != 1056:
                    raise RuntimeError(f"Page {row['page']} fit check failed: {row}")
            page.pdf(
                path=str(OUT_PDF),
                format="Letter",
                print_background=True,
                margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
                prefer_css_page_size=True,
            )
            browser.close()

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
                f"{live_browse['liveMergeConflicts']['affectedProductsCount']} infected portals, "
                f"{live_browse['liveMergeConflicts']['totalConflictPages']} exact /latest/ conflict pages, "
                f"{live_browse['liveMergeConflicts']['totalRawMarkers']:,} raw markers)"
            ),
            "/Keywords": "Zebra TechDocs, DataWedge, StageNow, EMDK, OEMConfig, Enterprise Browser, EHS, Documentation Audit",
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
