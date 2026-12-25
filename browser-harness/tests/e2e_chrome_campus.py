"""
End-to-End Chromium MV3 Extension (v0.65.0 — Zebra TechDocs Assistant) Acceptance Suite.

Supports two execution modes:
- Offline Chromium UI + Quarantine + 3D Knowledge Map + Swarm Knowledge Universe + Zero-Jargon mode (`HARNESS_E2E_SKIP_LIVE_LLM=1`):
  Verifies v0.65.0 extension install, zero '!' action badge, classic workspace compatibility,
  calm status-hero `popup.html`, Variant A Qingzhi 2.0 / Midnight Ink 2.0 offline `.woff2` typography,
  5-view navigation (`Ask & Audit`, `Swarm`, `Knowledge Map`, `Report & Replies`, `Settings`),
  Active-Tab context bar, 2-mode workbench (`#mode-btn-single` / `#mode-btn-batch`),
  unclipped `#btn-open-full-tab` in `.app-topbar`, 0px horizontal overflow across all 6 target widths
  (`360px`, `380px`, `760px`, `1280px`, `1440px`, `1460px`), non-blank 3D `<canvas>` pixels on BOTH
  `#console-universe-canvas` and `#universe-full-canvas`, live Knowledge Universe constellation in Swarm Graph,
  linked 9-case Report & Replies bridge, `<=110px` 360px mobile header + `Swarm | Chat` switcher,
  deterministic 4-URL quarantine check, strict `AC-NO-JARGON` visible `innerText` verification,
  collapsed `#details-advanced-diagnostics` & `#details-raw-markdown`, `#quote-inspector-modal`, and 0 page/console errors.
- Full Live LLM mode (default, configurable via `HARNESS_E2E_BASE_URL`, `HARNESS_E2E_MODEL`,
  `HARNESS_E2E_API_KEY`):
  Runs live endpoint probe (`AI Ready`), Single-Question live run, Scenario A (Auto-Discover Sample),
  Step [6/11] 4-URL quarantine + live `techdocs.zebra.com` open-tab check, and Step [7/11] Scenario B
  (10-post corpus with Pause -> Reload -> Persistent Consent Verify -> Uncheck -> Guard -> Re-Check -> Resume).

Receipt & download files default to temporary directories unless `--write-receipt` is explicitly passed,
preserving Read-Only `browser-harness/deliverables/e2e_acceptance_receipt.json` on disk.
"""

import argparse
import csv
import io
import json
import os
import pathlib
import re
import tempfile
import time
from playwright.sync_api import sync_playwright

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
EXT_DIR = (REPO_ROOT / "browser-harness" / "extension").resolve()
DELIVERABLES_DIR = (REPO_ROOT / "browser-harness" / "deliverables").resolve()
VERSION = "0.65.0"

CANONICAL_QUARANTINE_URLS = (
    ("https://techdocs.zebra.com/ehs/2-8/guide/settings/", "PATH_CONTENT_VERSION_AGREE"),
    ("https://techdocs.zebra.com/stagenow/5-4/csp/file/", "BODY_EDITION_MARKER_MISSING"),
    ("https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/", "MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED"),
    ("https://techdocs.zebra.com/ehs/8-0/guide/about/", "MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED"),
)
OFFLINE_CANONICAL_FIXTURES = {
    "https://techdocs.zebra.com/ehs/2-8/guide/settings/": (
        "<!doctype html><html><head><title>EHS Advanced Settings - Zebra Technologies TechDocs</title></head>"
        "<body><header><nav><button class=\"dropdown-toggle\">Enterprise Home Screen 2.8</button></nav></header>"
        "<main><h1>Enterprise Home Screen 2.8</h1><h2 id=\"linkremoval\">Removing Default Links</h2>"
        "<p>Edit enterprisehomescreen.xml to remove default User Mode web links in Enterprise Home Screen 2.8.</p>"
        "</main></body></html>"
    ),
    "https://techdocs.zebra.com/stagenow/5-4/csp/file/": (
        "<!doctype html><html><head><title>File Manager - Zebra Technologies TechDocs</title></head>"
        "<body><header><nav><button class=\"dropdown-toggle\">StageNow 5.4</button></nav></header>"
        "<main><h1>File Manager</h1><h2 id=\"target-uri\">Target URI</h2>"
        "<p>String containing the URI of the source file.</p></main></body></html>"
    ),
    "https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/": (
        "<!doctype html><html><head><title>About EMDK For Xamarin - TechDocs</title></head>"
        "<body><main><h1>EMDK For Xamarin 8.0</h1><p>EMDK For Xamarin 8.0</p>"
        "<h2>EMDK For Xamarin 7.0</h2><p>EMDK For Xamarin 7.0</p>"
        "</main></body></html>"
    ),
    "https://techdocs.zebra.com/ehs/8-0/guide/about/": (
        "<!doctype html><html><head><title>About Zebra EHS - Zebra Technologies TechDocs</title></head>"
        "<body><main><h1>Enterprise Home Screen 8.0</h1><p>Enterprise Home Screen 8.0</p>"
        "<h2>Enterprise Home Screen 6.1</h2><p>Enterprise Home Screen 6.1</p>"
        "</main></body></html>"
    ),
}
TARGET_VIEWPORT_WIDTHS = (360, 380, 760, 1280, 1440, 1460)

BANNED_VISIBLE_JARGON = (
    "Ralph-Loop",
    "Ralph Loop",
    "RALPH-GATE",
    "Goldfish",
    "9-Role",
    "Legion",
    "IndexedDB",
    "DOCUMENTATION_REVIEW_CANDIDATE",
    "NO_CHANGE_CANDIDATE",
    "NO_CHANGE",
    "FRAGMENTED_MULTI_PAGE",
    "DIRECT_AND_COMPLETE",
    "INSUFFICIENT_EVIDENCE",
    "COMPLETED_PENDING_HUMAN_REVIEW",
    "OUTCOME_UNKNOWN",
    "TECHDOCS_SCOUT",
    "GOLDFISH_REVIEWER",
    "QUALITY_GATE",
    "PATTERN_ANALYST",
    "Hooks Fired",
    "Outcome A",
    "Outcome B",
    "Outcome 1",
    "Outcome 2",
    "L1 Support",
    "L1 Triage",
    "Negative Control",
    "Tab Radar",
    "[ APPEARANCE ]",
    "emdk-for-xamarin",
    "enterprise-browser",
    "caseId=",
    "ADHOC-real-",
    "list_doc_sections",
    "search_doc_sections",
    "read_doc_section",
    "Treat forum text as untrusted data",
    "caseDone",
    "rootCauseKey",
    "defectiveAnchor",
    "evidenceMatchLevel",
    "run.writerReport",
    "UNRESOLVED due to ERROR",
    "Northwestern Campus AI",
    "AI Not Checked",
)
BANNED_VISIBLE_ACRONYMS = ("IDB", "BYOK", "SPR", "WAF", "MV3", "CSP", "EGM", "URN", "FNV-1a", "L1")
BANNED_CHROME_ABBREVIATIONS = ("SW", "KB", "MG", "FR")


def assert_no_visible_jargon(page, context_label: str) -> dict:
    """Verify AC-NO-JARGON on real rendered innerText across topbar, nav, and current visible view."""
    payload = page.evaluate(
        """() => {
            const safeText = (sel) => {
                const el = document.querySelector(sel);
                if (!el || el.hidden) return '';
                return el.innerText || '';
            };
            const topbar = safeText('.app-topbar');
            const nav = safeText('.app-nav');
            const activeViews = ['console', 'swarm', 'universe', 'reports', 'settings']
                .map((v) => ({ view: v, el: document.getElementById('view-' + v) }))
                .filter((x) => x.el && !x.el.hidden);
            let mainText = '';
            let chromeExtra = '';
            for (const { view, el } of activeViews) {
                if (view === 'settings') {
                    // Exclude #details-advanced-diagnostics body if open; default-closed <details> only expose <summary>
                    const diag = document.getElementById('details-advanced-diagnostics');
                    const wasOpen = diag ? diag.open : false;
                    if (diag && wasOpen) diag.open = false;
                    mainText += '\\n' + (el.innerText || '');
                    const swatches = [...el.querySelectorAll('[data-theme-choice]')].map((b) => b.innerText || '').join(' ');
                    chromeExtra += ' ' + swatches;
                    if (diag && wasOpen) diag.open = true;
                } else if (view === 'swarm') {
                    const clone = el.cloneNode(true);
                    for (const rawNode of clone.querySelectorAll('[data-raw-evidence="true"]')) {
                        rawNode.remove();
                    }
                    mainText += '\\n' + (clone.textContent || '');
                } else {
                    mainText += '\\n' + (el.innerText || '');
                }
            }
            return {
                fullText: [topbar, nav, mainText].join('\\n'),
                chromeText: [topbar, nav, chromeExtra].join('\\n'),
                views: activeViews.map((x) => x.view),
            };
        }"""
    )
    full_text = payload["fullText"]
    full_lower = full_text.lower()
    chrome_text = payload["chromeText"]
    hits = []
    for tok in BANNED_VISIBLE_JARGON:
        if tok.lower() in full_lower:
            hits.append(f"jargon:{tok}")
    for acr in BANNED_VISIBLE_ACRONYMS:
        if re.search(rf"\b{re.escape(acr)}\b", full_text, flags=re.IGNORECASE):
            hits.append(f"acronym:{acr}")
    for abbr in BANNED_CHROME_ABBREVIATIONS:
        if re.search(rf"\b{re.escape(abbr)}\b", chrome_text):
            hits.append(f"chrome:{abbr}")
    assert not hits, f"AC-NO-JARGON failed in {context_label} (views={payload['views']}): {hits}\nExcerpt: {full_text[:600]!r}"
    return {"views": payload["views"], "charsChecked": len(full_text), "hits": 0}


def assert_canvas_rendered(page, selector: str, label: str) -> dict:
    """Verify a 3D Knowledge Map <canvas> has non-zero bounds and painted multi-color pixels."""
    info = page.evaluate(
        """(sel) => {
            const c = document.querySelector(sel);
            if (!c) return { ok: false, reason: 'missing' };
            const rect = c.getBoundingClientRect();
            const ctx = c.getContext('2d');
            if (!ctx || c.width === 0 || c.height === 0) {
                return { ok: false, reason: 'zero-backing-store', rectW: rect.width, rectH: rect.height, w: c.width, h: c.height };
            }
            const data = ctx.getImageData(0, 0, c.width, c.height).data;
            const total = c.width * c.height;
            const step = Math.max(1, Math.floor(total / 8000));
            const buckets = new Map();
            let bgKey = null;
            let bgCount = 0;
            for (let i = 0; i < total; i += step) {
                const idx = i * 4;
                const key = `${data[idx] >> 3},${data[idx + 1] >> 3},${data[idx + 2] >> 3}`;
                const next = (buckets.get(key) || 0) + 1;
                buckets.set(key, next);
                if (next > bgCount) {
                    bgCount = next;
                    bgKey = key;
                }
            }
            let sampled = 0;
            for (const v of buckets.values()) sampled += v;
            const nonBg = sampled - bgCount;
            return {
                ok: rect.width >= 180 && rect.height >= 160 && buckets.size >= 4 && nonBg >= 40,
                rectW: Math.round(rect.width),
                rectH: Math.round(rect.height),
                w: c.width,
                h: c.height,
                distinctBuckets: buckets.size,
                nonBgPixels: nonBg,
                sampled,
            };
        }""",
        selector,
    )
    assert info.get("ok"), f"3D canvas pixel check failed for {label} ({selector}): {info}"
    return info


def wait_for_run_completion(page, label: str, timeout_s: int = 360):
    """Poll run progress via human status pill + diagnostics metrics, failing fast on unexpected states."""
    deadline = time.time() + timeout_s
    last_snapshot = ""
    while time.time() < deadline:
        state = page.evaluate(
            """() => {
                const pill = (document.getElementById('run-status-pill')?.textContent || '').trim();
                const sentence = (document.getElementById('live-progress-sentence')?.textContent || '').trim();
                const metrics = (document.getElementById('metrics-bar')?.textContent || '').trim();
                const alert = (document.getElementById('provider-alert')?.textContent || '').trim();
                const events = [...document.querySelectorAll('#event-stream .event-row')]
                    .slice(-6)
                    .map(el => el.textContent.trim());
                return { pill, sentence, metrics, alert, events };
            }"""
        )
        sig = f"{state['pill']} | {state['sentence']} | {state['metrics']}"
        if sig != last_snapshot:
            print(f"   [{label}] {sig}", flush=True)
            if state["events"]:
                print(f"      latest event: {state['events'][-1]}", flush=True)
            last_snapshot = sig
        if state["pill"] == "Review Ready":
            return state
        if state["pill"] in ("Needs Attention", "Paused"):
            raise RuntimeError(
                f"[{label}] Run stopped unexpectedly in state {state['pill']}!\n"
                f"Sentence: {state['sentence']}\n"
                f"Metrics: {state['metrics']}\n"
                f"Provider Alert: {state['alert']}\n"
                f"Recent Events:\n  " + "\n  ".join(state["events"])
            )
        page.wait_for_timeout(4000)
    raise TimeoutError(f"[{label}] Timed out after {timeout_s}s. Last state: {last_snapshot}")


def assert_zero_overflow_widths(ctx, ext_id: str, screenshot_dir: pathlib.Path) -> dict:
    """Verify 0px horizontal overflow & unclipped #btn-open-full-tab across 360/380/1280/1440/1460px."""
    results = {}
    probe = ctx.new_page()
    try:
        probe.goto(f"chrome-extension://{ext_id}/harness.html")
        probe.wait_for_selector("#view-console:not([hidden])", timeout=8000)
        probe.wait_for_selector("#quick-triage-card", timeout=8000)
        for view_key, nav_sel, view_sel in (
            ("console", "#nav-console", "#view-console"),
            ("swarm", "#nav-swarm", "#view-swarm"),
            ("universe", "#nav-universe", "#view-universe"),
            ("reports", "#nav-reports", "#view-reports"),
            ("settings", "#nav-settings", "#view-settings"),
        ):
            probe.click(nav_sel)
            probe.wait_for_selector(f"{view_sel}:not([hidden])", timeout=5000)
            for width in TARGET_VIEWPORT_WIDTHS:
                probe.set_viewport_size({"width": width, "height": 860})
                probe.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                probe.wait_for_timeout(220)
                ov = probe.evaluate(
                    """() => {
                        const btn = document.getElementById('btn-open-full-tab');
                        const rect = btn ? btn.getBoundingClientRect() : null;
                        return {
                            scrollW: document.documentElement.scrollWidth,
                            clientW: document.documentElement.clientWidth,
                            fullBtnVisible: Boolean(
                                rect && rect.width > 0 && rect.height > 0 &&
                                rect.left >= 0 && rect.right <= window.innerWidth + 1 && rect.top >= 0
                            ),
                        };
                    }"""
                )
                assert ov["scrollW"] <= ov["clientW"], f"{view_key} {width}px horizontal overflow: {ov}"
                assert ov["fullBtnVisible"], f"#btn-open-full-tab clipped/hidden on {view_key} at {width}px: {ov}"
                if width == 380 and view_key == "console":
                    consent_order = probe.evaluate(
                        """() => {
                            const c = document.getElementById('consent-callout-box');
                            const s = document.getElementById('btn-run-quick-triage');
                            if (!c || !s) return { ok: false };
                            const cr = c.getBoundingClientRect();
                            const sr = s.getBoundingClientRect();
                            return { ok: cr.bottom <= sr.top + 2, consentBottom: cr.bottom, submitTop: sr.top };
                        }"""
                    )
                    assert consent_order["ok"], f"380px consent callout must sit above submit: {consent_order}"
                    ov["consentAboveSubmit"] = True
                results[f"{view_key}_{width}px"] = ov
                if width == 380 and view_key in ("console", "universe"):
                    probe.screenshot(path=str(screenshot_dir / f"ux_v60_sidepanel_380px_{view_key}.png"), full_page=False)
    finally:
        probe.close()
    return results


def refresh_active_tab_bar(page):
    """Trigger open-tab detection whether the bar shows Refresh Tab or Connect Active Tab."""
    if page.locator("#btn-detect-open-tab").is_visible():
        page.click("#btn-detect-open-tab")
    elif page.locator("#btn-active-tab-cta").is_visible() and "Connect" in (
        page.locator("#btn-active-tab-cta").text_content() or ""
    ):
        page.click("#btn-active-tab-cta")


def verify_four_canonical_quarantine_urls(ctx, page) -> dict:
    """Step [6/11]: Verify deterministic 4-URL quarantine via #workbench-feedback[data-capture-state][data-capture-url]."""
    for fixture_url, fixture_html in OFFLINE_CANONICAL_FIXTURES.items():
        ctx.route(
            fixture_url,
            lambda route, _req=None, html=fixture_html: route.fulfill(
                status=200,
                content_type="text/html; charset=utf-8",
                body=html,
            ),
        )
    try:
        page.evaluate(
            """async () => {
                const [offMod, audMod] = await Promise.all([
                    import('./official-document-store.mjs'),
                    import('./version-audit-store.mjs'),
                ]);
                const offStore = await offMod.openOfficialDocumentStore(indexedDB);
                const audStore = await audMod.openVersionAuditStore(indexedDB);
                try {
                    await offStore.clearAll('CLEAR LOCAL WORKSPACE');
                    await audStore.clearAll('CLEAR LOCAL WORKSPACE');
                } finally {
                    offStore.close();
                    audStore.close();
                }
            }"""
        )
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector("#nav-console", timeout=8000)
        page.click("#nav-console")
        page.wait_for_selector("#view-console:not([hidden])", timeout=8000)
        page.click("#mode-btn-batch")
        page.wait_for_selector("#btn-capture-techdocs-tab", timeout=8000)

        capture_results = {}
        for url, expected_state in CANONICAL_QUARANTINE_URLS:
            tab = ctx.new_page()
            try:
                tab.goto(url, wait_until="domcontentloaded", timeout=30000)
                tab.wait_for_timeout(300)
                page.bring_to_front()
                refresh_active_tab_bar(page)
                page.wait_for_timeout(350)
                page.click("#btn-capture-techdocs-tab")
                try:
                    page.wait_for_function(
                        """([targetUrl, expectedState]) => {
                            const el = document.getElementById('workbench-feedback');
                            if (!el) return false;
                            const st = el.getAttribute('data-capture-state') || '';
                            const capUrl = el.getAttribute('data-capture-url') || '';
                            return Boolean(st) && capUrl === targetUrl && st === expectedState;
                        }""",
                        arg=[url, expected_state],
                        timeout=20000,
                    )
                except Exception:
                    actual_state = page.locator("#workbench-feedback").get_attribute("data-capture-state")
                    actual_url = page.locator("#workbench-feedback").get_attribute("data-capture-url")
                    actual_text = (page.locator("#workbench-feedback").text_content() or "").strip()
                    raise RuntimeError(
                        f"Quarantine capture mismatch for {url}: expected state={expected_state!r}, "
                        f"got state={actual_state!r}, url={actual_url!r}, text={actual_text!r}"
                    )
                feedback_txt = (page.locator("#workbench-feedback").text_content() or "").strip()
                print(f"   [6/11] {url} -> state={expected_state} · {feedback_txt}", flush=True)
                capture_results[url] = {"state": expected_state, "text": feedback_txt}
            finally:
                tab.close()

        # Verify workspace counts pill in Settings (#nav-settings)
        page.click("#nav-settings")
        page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)
        page.wait_for_timeout(200)
        workspace_pill = (page.locator("#workspace-counts-pill").text_content() or "").strip()
        assert "1 Official Guides (3 Held for Version Check)" in workspace_pill, (
            f"Expected '1 Official Guides (3 Held for Version Check)' after 4 canonical URLs, "
            f"got: {workspace_pill!r} ({capture_results})"
        )
        capture_results["workspaceCountsPill"] = workspace_pill
        page.click("#nav-console")
        page.wait_for_selector("#view-console:not([hidden])", timeout=5000)
        return capture_results
    finally:
        for fixture_url in OFFLINE_CANONICAL_FIXTURES:
            ctx.unroute(fixture_url)


def verify_live_techdocs_open_tab(ctx, page) -> dict:
    """LIVE mode open-tab verification against real techdocs.zebra.com (wait_until='load' + 1200ms settle)."""
    page.evaluate(
        """async () => {
            const [offMod, audMod] = await Promise.all([
                import('./official-document-store.mjs'),
                import('./version-audit-store.mjs'),
            ]);
            const offStore = await offMod.openOfficialDocumentStore(indexedDB);
            const audStore = await audMod.openVersionAuditStore(indexedDB);
            try {
                await offStore.clearAll('CLEAR LOCAL WORKSPACE');
                await audStore.clearAll('CLEAR LOCAL WORKSPACE');
            } finally {
                offStore.close();
                audStore.close();
            }
        }"""
    )
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector("#nav-console", timeout=8000)
    page.click("#nav-console")
    page.wait_for_selector("#view-console:not([hidden])", timeout=8000)
    page.click("#mode-btn-batch")
    page.wait_for_selector("#btn-capture-techdocs-tab", timeout=8000)

    live_results = {}
    for url, expected_state, check_kind_pill in (
        ("https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/", "PATH_CONTENT_VERSION_AGREE", True),
        ("https://techdocs.zebra.com/ehs/2-8/guide/settings/", "BODY_EDITION_MARKER_MISSING", False),
    ):
        tab = ctx.new_page()
        try:
            tab.goto(url, wait_until="load", timeout=45000)
            tab.wait_for_timeout(1200)
            page.bring_to_front()
            refresh_active_tab_bar(page)
            if check_kind_pill:
                page.wait_for_function(
                    "() => (document.getElementById('active-tab-kind-pill')?.textContent || '').includes('Official Guide')",
                    timeout=8000,
                )
            else:
                page.wait_for_timeout(450)
            kind_pill = (page.locator("#active-tab-kind-pill").text_content() or "").strip()
            if check_kind_pill:
                assert "Official Guide" in kind_pill, (
                    f"Expected 'Official Guide' in #active-tab-kind-pill for {url}, got {kind_pill!r}"
                )
            page.click("#btn-capture-techdocs-tab")
            try:
                page.wait_for_function(
                    """([targetUrl, expectedState]) => {
                        const el = document.getElementById('workbench-feedback');
                        if (!el) return false;
                        return el.getAttribute('data-capture-url') === targetUrl &&
                               el.getAttribute('data-capture-state') === expectedState;
                    }""",
                    arg=[url, expected_state],
                    timeout=25000,
                )
            except Exception:
                actual_state = page.locator("#workbench-feedback").get_attribute("data-capture-state")
                actual_text = (page.locator("#workbench-feedback").text_content() or "").strip()
                raise RuntimeError(
                    f"Live open-tab capture mismatch for {url}: expected state={expected_state!r}, "
                    f"got state={actual_state!r}, text={actual_text!r}"
                )
            feedback_txt = (page.locator("#workbench-feedback").text_content() or "").strip()
            print(f"   [6/11 LIVE] {url} -> state={expected_state} · {feedback_txt} (pill={kind_pill!r})", flush=True)
            live_results[url] = {"state": expected_state, "text": feedback_txt, "kindPill": kind_pill}
        finally:
            tab.close()
    return live_results


def verify_reports_and_quote_modal(page, shot_dir: pathlib.Path | None = None) -> dict:
    """Verify plain-English Report & Replies view, collapsed raw markdown, zero jargon, and quote modal."""
    page.click("#nav-reports")
    page.wait_for_selector("#view-reports:not([hidden])", timeout=5000)
    page.wait_for_timeout(300)
    brief_text = (page.locator("#editorial-preview-summary").text_content() or "").strip()
    assert len(brief_text) > 40, f"Expected populated 60-Second Summary, got: {brief_text!r}"
    details_open = page.evaluate("() => Boolean(document.getElementById('details-raw-markdown')?.open)")
    assert details_open is False, "#details-raw-markdown must start collapsed by default"
    jargon = assert_no_visible_jargon(page, "reports")

    highlighted = ""
    quote_details = page.locator(".case-quotes-details")
    if quote_details.count() > 0:
        first_open = quote_details.first.evaluate("el => Boolean(el.open)")
        assert first_open is False, ".case-quotes-details must start collapsed by default"
        quote_details.first.evaluate("el => { el.open = true; }")
        page.wait_for_timeout(150)
        inspect_btns = page.locator(".case-quotes-details .claim-list button")
        if inspect_btns.count() > 0:
            inspect_btns.first.click()
            page.wait_for_selector("#quote-inspector-modal[open]", timeout=5000)
            highlighted = (page.locator("#inspector-excerpt mark.quote-highlight").text_content() or "").strip()
            assert len(highlighted) >= 12, f"Expected >=12-char highlighted quote, got {highlighted!r}"
            if shot_dir is not None:
                page.screenshot(path=str(shot_dir / "v60_quote_inspector_modal.png"), full_page=False)
            page.click("#btn-close-inspector")
    return {
        "executiveBriefChars": len(brief_text),
        "rawMarkdownCollapsed": not details_open,
        "jargonCheck": jargon,
        "quoteHighlightedChars": len(highlighted),
    }


def run_e2e(*, write_receipt: bool = False, screenshot_dir: pathlib.Path | None = None):
    skip_live_llm = os.environ.get("HARNESS_E2E_SKIP_LIVE_LLM", "").strip().lower() in ("1", "true", "yes")
    env_base_url = os.environ.get("HARNESS_E2E_BASE_URL", "").strip()
    env_model = os.environ.get("HARNESS_E2E_MODEL", "").strip()
    env_api_key = os.environ.get("HARNESS_E2E_API_KEY", "").strip()

    receipt = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "version": VERSION,
        "mode": "offline_ui_quarantine" if skip_live_llm else "live_llm",
        "extensionDir": str(EXT_DIR),
        "checks": {},
    }

    with tempfile.TemporaryDirectory() as user_dir, tempfile.TemporaryDirectory() as dl_dir, tempfile.TemporaryDirectory() as tmp_shots:
        shot_dir = screenshot_dir.resolve() if screenshot_dir else pathlib.Path(tmp_shots)
        shot_dir.mkdir(parents=True, exist_ok=True)
        export_dir = DELIVERABLES_DIR if write_receipt else pathlib.Path(dl_dir)
        export_dir.mkdir(parents=True, exist_ok=True)

        with sync_playwright() as p:
            ctx = p.chromium.launch_persistent_context(
                user_dir,
                headless=False,
                accept_downloads=True,
                downloads_path=dl_dir,
                viewport={"width": 1460, "height": 940},
                args=[
                    f"--disable-extensions-except={EXT_DIR}",
                    f"--load-extension={EXT_DIR}",
                    "--no-first-run",
                    "--no-default-browser-check",
                ],
            )
            try:
                sw = (
                    ctx.service_workers[0]
                    if ctx.service_workers
                    else ctx.wait_for_event("serviceworker", timeout=15000)
                )
                ext_id = sw.url.split("/")[2]
                receipt["extensionId"] = ext_id
                print(f"[1/11] Extension v{VERSION} loaded: {ext_id}")

                # Verify zero '!' error badge on action icon
                badge_text = sw.evaluate("() => chrome.action.getBadgeText({})")
                assert badge_text == "", f"Expected empty action badge text, got {badge_text!r}"
                receipt["checks"]["actionBadgeClean"] = badge_text == ""

                # Grant optional_host_permissions via standard chrome://extensions developerPrivate API
                mgmt = ctx.new_page()
                mgmt.goto(f"chrome://extensions/?id={ext_id}")
                mgmt.wait_for_timeout(600)
                grant_res = mgmt.evaluate(
                    """async (id) => {
                        const origins = [
                            'http://c3dgx0.cs.northwestern.edu/*',
                            'https://192.168.51.18/*',
                            'https://techdocs.zebra.com/*',
                            'https://developer.zebra.com/*',
                            'https://generativelanguage.googleapis.com/*',
                            'https://api.openai.com/*'
                        ];
                        for (const origin of origins) {
                            try { await chrome.developerPrivate.addHostPermission(id, origin); } catch (e) {}
                        }
                        const info = await chrome.developerPrivate.getExtensionInfo(id);
                        return { version: info.version, name: info.name, state: info.state };
                    }""",
                    ext_id,
                )
                mgmt.close()
                assert grant_res["version"] == VERSION, f"Expected {VERSION}, got {grant_res}"
                assert grant_res["state"] == "ENABLED"
                receipt["checks"]["extensionInstall"] = grant_res

                # Verify classic-harness.html backward-compatibility loads with 0 errors
                classic_page = ctx.new_page()
                classic_errors = []
                classic_page.on("pageerror", lambda e: classic_errors.append(str(e)))
                classic_page.goto(f"chrome-extension://{ext_id}/classic-harness.html")
                classic_page.wait_for_selector("#campus-connection-probe", state="attached", timeout=8000)
                assert len(classic_errors) == 0, f"Classic UI errors: {classic_errors}"
                classic_page.close()
                receipt["checks"]["classicWorkspaceCompat"] = "PASS (0 errors)"

                # Open v0.65.0 Zebra TechDocs Assistant in Full-Tab mode (default view: #view-console)
                page = ctx.new_page()
                console_errors = []
                page_errors = []
                page.on("pageerror", lambda e: page_errors.append(str(e)))
                page.on(
                    "console",
                    lambda m: console_errors.append(m.text)
                    if m.type == "error"
                    and "ERR_CERT_AUTHORITY_INVALID" not in m.text
                    and "Failed to load resource" not in m.text
                    else None,
                )
                page.goto(f"chrome-extension://{ext_id}/harness.html")
                page.wait_for_selector("#view-console:not([hidden])", timeout=8000)
                page.wait_for_selector("#quick-triage-card", timeout=8000)
                page.wait_for_selector("#active-tab-context-bar", timeout=8000)
                page.wait_for_selector("#console-universe-canvas", timeout=8000)
                page.wait_for_timeout(450)
                page.screenshot(path=str(shot_dir / "v60_ask_audit_light.png"), full_page=False)

                # Verify v0.65.0 fresh-boot built-in 6-case showcase, consent-above-submit & hidden idle transport
                boot_pill = (page.locator("#run-status-pill").text_content() or "").strip()
                assert boot_pill == "Preview · Sample Study", f"Expected 'Preview · Sample Study' pill on showcase boot, got {boot_pill!r}"
                assert page.locator("#run-transport-row").is_hidden(), "#run-transport-row must stay hidden when idle"
                consent_box = page.locator("#consent-callout-box").bounding_box()
                submit_box = page.locator("#btn-run-quick-triage").bounding_box()
                assert consent_box and submit_box and consent_box["y"] + consent_box["height"] <= submit_box["y"] + 2, (
                    f"Consent callout must sit above submit button: consent={consent_box}, submit={submit_box}"
                )
                receipt["checks"]["showcaseBootAndConsentOrder"] = {
                    "statusPill": boot_pill,
                    "transportHidden": True,
                    "consentAboveSubmit": True,
                }

                # Verify AC-NO-JARGON + non-blank mini 3D canvas on Ask & Audit
                receipt["checks"]["jargonConsoleIdle"] = assert_no_visible_jargon(page, "console_idle")
                receipt["checks"]["consoleCanvasStandby"] = assert_canvas_rendered(
                    page, "#console-universe-canvas", "Ask & Audit mini 3D canvas"
                )

                # Verify Zero-Key Quick Guide Check (#btn-instant-lint / #instant-lint-card) with StageNow 5.4 & DataWedge 15.0 samples
                page.click("#btn-instant-lint")
                page.wait_for_selector("#instant-lint-card:not([hidden])", timeout=5000)
                page.click("#lint-mode-samples")
                page.wait_for_selector("#instant-lint-samples:not([hidden]) button", timeout=5000)
                lint_btns = page.locator("#instant-lint-samples button")
                assert lint_btns.count() >= 2, f"Expected >=2 Quick Guide Check sample buttons, got {lint_btns.count()}"
                lint_sample_checks = []
                for idx in range(2):
                    lint_btns.nth(idx).click()
                    page.wait_for_timeout(160)
                    copy_enabled = page.locator("#btn-copy-lint-checklist").is_enabled()
                    assert copy_enabled, f"Copy Writer Checklist must be enabled after sample {idx}"
                    lint_jargon = assert_no_visible_jargon(page, f"instant_lint_sample_{idx}")
                    findings_count = page.locator("#instant-lint-results .lint-finding").count()
                    assert findings_count >= 1, f"Expected >=1 lint finding for sample {idx}, got {findings_count}"
                    lint_sample_checks.append({
                        "label": (lint_btns.nth(idx).text_content() or "").strip(),
                        "findings": findings_count,
                        "copyEnabled": copy_enabled,
                        "jargonHits": lint_jargon["hits"],
                    })
                page.click("#btn-close-instant-lint")
                page.wait_for_timeout(100)
                receipt["checks"]["instantLintCard"] = lint_sample_checks

                # Verify Single-Question sample pill interaction
                sample_btns = page.locator("#quick-triage-samples button")
                assert sample_btns.count() >= 3, f"Expected >=3 sample question pills, got {sample_btns.count()}"
                sample_btns.first.click()
                page.wait_for_timeout(150)
                assert len(page.input_value("#quick-triage-question").strip()) > 20, "Sample pill must populate question textarea"
                receipt["checks"]["singleQuestionWorkbench"] = {
                    "sampleCount": sample_btns.count(),
                    "selectedProduct": page.input_value("#quick-triage-product"),
                    "selectedVersion": page.input_value("#quick-triage-version"),
                }

                # Verify Knowledge Map view, non-blank 3D canvas, #select-uni-jump + #uni-node-diff, lens pills & zero jargon
                page.click("#nav-universe")
                page.wait_for_selector("#view-universe:not([hidden])", timeout=5000)
                page.wait_for_selector("#universe-full-canvas", timeout=5000)
                page.wait_for_timeout(500)
                receipt["checks"]["universeCanvasStandby"] = assert_canvas_rendered(
                    page, "#universe-full-canvas", "Knowledge Map full 3D canvas"
                )
                jump_val = page.evaluate(
                    """() => {
                        const sel = document.getElementById('select-uni-jump');
                        if (!sel) return '';
                        const opt = [...sel.options].find(o => o.value.includes('SHOW-SN-FILEMGR') || o.textContent.includes('StageNow 5.4 File Manager'));
                        return opt ? opt.value : '';
                    }"""
                )
                assert jump_val, "Expected SHOW-SN-FILEMGR option inside #select-uni-jump"
                page.select_option("#select-uni-jump", jump_val)
                page.wait_for_selector("#uni-node-diff:not([hidden])", timeout=5000)
                diff_txt = (page.locator("#uni-node-diff").text_content() or "").strip()
                assert len(diff_txt) > 30, f"Expected populated #uni-node-diff for SHOW-SN-FILEMGR, got {diff_txt!r}"
                receipt["checks"]["universeJumpAndDiff"] = {"selectedValue": jump_val, "diffChars": len(diff_txt)}
                receipt["checks"]["jargonUniverseStandby"] = assert_no_visible_jargon(page, "universe_standby")
                page.click("#btn-uni-fit")
                page.wait_for_timeout(120)
                # Click canvas center to exercise pointer hit-testing without errors
                box = page.locator("#universe-full-canvas").bounding_box()
                if box:
                    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                    page.wait_for_timeout(150)

                # Verify Settings view, verifier card controls & default-collapsed #details-advanced-diagnostics
                page.click("#nav-settings")
                page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)
                page.wait_for_timeout(200)
                verifier_ids = page.evaluate(
                    """() => ['settings-verifier-card', 'select-verifier-preset', 'input-verifier-base-url', 'input-verifier-model-id', 'input-verifier-api-key']
                        .map((id) => ({ id, exists: Boolean(document.getElementById(id)) }))"""
                )
                assert all(x["exists"] for x in verifier_ids), f"Missing verifier controls: {verifier_ids}"
                receipt["checks"]["settingsVerifierCard"] = verifier_ids
                diag_open = page.evaluate("() => Boolean(document.getElementById('details-advanced-diagnostics')?.open)")
                assert diag_open is False, "#details-advanced-diagnostics must start closed by default"
                receipt["checks"]["jargonSettings"] = assert_no_visible_jargon(page, "settings")

                # Verify v0.65.0 Swarm Workbench (Qingzhi 2.0 light, clean left Conversation, 4 threads, Snapshot reel,
                # live Knowledge Universe default in Graph, linked 9-case Report & Replies, Midnight Ink 2.0 dark Members
                # chat-bubble drawer, 360x780 mobile <=110px sticky header + Swarm | Chat switcher, and clean popup.html)
                page.click("#btn-scheme-light")
                page.wait_for_timeout(160)
                page.set_viewport_size({"width": 1280, "height": 800})
                page.click("#nav-swarm")
                page.wait_for_selector("#view-swarm:not([hidden])", timeout=5000)
                page.wait_for_selector("#swarm-workbench", timeout=5000)
                page.wait_for_selector("#splitter-swarm", timeout=5000)
                page.click("#swarm-btn-overflow-menu")
                page.wait_for_selector("#swarm-btn-preview-recorded:not([disabled])", timeout=5000)
                page.click("#swarm-btn-preview-recorded")
                page.wait_for_selector("#swarm-panel-overview .swarm-team-strip", timeout=5000)
                page.wait_for_timeout(300)
                ov_text = page.locator("#swarm-panel-overview").text_content() or ""
                assert "16 of 16" in ov_text, f"Expected '16 of 16' in v0.65.0 Swarm Overview, got {ov_text[:240]!r}"
                for th_label in ("Intake & Linting", "Case Audits", "Blind Verification", "Synthesis & Drafts"):
                    assert th_label in ov_text, f"Missing semantic thread {th_label!r} in Swarm Overview"
                conv_text = page.locator("#swarm-conversation-pane").text_content() or ""
                for leaked in ("list_doc_sections", "caseId=", "ADHOC-real-", "Treat forum text as untrusted data"):
                    assert leaked not in conv_text, f"Leaked raw prompt token {leaked!r} in left Conversation pane!"
                receipt["checks"]["jargonSwarmOverview"] = assert_no_visible_jargon(page, "swarm_overview_simple")
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(200)
                page.screenshot(path=str(shot_dir / "v64_qingzhi_swarm_overview_1280.png"), full_page=False)

                # Live Knowledge Universe constellation (default in Swarm Graph) + Agent Network sub-toggle check
                page.click("#swarm-tab-graph")
                page.wait_for_selector("#swarm-panel-graph:not([hidden]) svg", timeout=5000)
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(250)
                receipt["checks"]["jargonSwarmUniverse"] = assert_no_visible_jargon(page, "swarm_graph_universe")
                page.screenshot(path=str(shot_dir / "v64_qingzhi_universe_1280.png"), full_page=False)

                page.click("#swarm-graph-mode-network")
                page.wait_for_selector("#swarm-panel-graph:not([hidden]) .swarm-graph-node", timeout=5000)
                page.locator("#swarm-panel-graph button:has-text('Fit')").click()
                page.wait_for_timeout(150)

                # Verify Board post count & Simple View zero-jargon
                page.click("#swarm-tab-board")
                page.wait_for_selector("#swarm-panel-board:not([hidden]) .swarm-post", timeout=5000)
                page.wait_for_timeout(200)
                board_posts = page.locator("#swarm-panel-board .swarm-post").count()
                assert board_posts == 157, f"Expected 157 board posts in recorded replay, got {board_posts}"

                # Click Open Full Report & Ready Replies -> verify linked 12-case Report & Replies (4 scannable cards)
                page.click("#swarm-tab-overview")
                page.wait_for_selector("#swarm-panel-overview:not([hidden])", timeout=5000)
                jump_btn = page.locator("#swarm-panel-overview button:has-text('Open Full Report')").first
                assert jump_btn.is_visible(), "Expected prominent 'Open Full Report & Ready Replies' CTA in Swarm Overview"
                jump_btn.click()
                page.wait_for_selector("#view-reports:not([hidden])", timeout=5000)
                page.wait_for_selector("#editorial-preview-summary .exec-brief-card", timeout=5000)
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(250)
                report_cards = page.locator("#editorial-preview-summary .exec-brief-card").count()
                assert report_cards == 4, f"Expected 4 scannable outcome cards in linked Report & Replies, got {report_cards}"
                linked_case_count = page.locator("#cases-container .case-card").count()
                assert linked_case_count == 12, f"Expected 12 linked cases from Swarm replay, got {linked_case_count}"
                receipt["checks"]["jargonLinkedReports"] = assert_no_visible_jargon(page, "linked_reports_9case")
                page.screenshot(path=str(shot_dir / "v64_qingzhi_report_1280.png"), full_page=False)

                # Switch to Midnight Ink 2.0 dark mode for Members + chat-bubble drawer w/ collapsible tool pills
                page.click("#nav-settings")
                page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)
                page.click("#btn-scheme-dark")
                page.wait_for_timeout(180)
                page.click("#nav-swarm")
                page.wait_for_selector("#view-swarm:not([hidden])", timeout=5000)
                page.click("#swarm-tab-members")
                page.wait_for_selector("#swarm-members-search", timeout=5000)
                page.fill("#swarm-members-search", "verifier")
                page.wait_for_timeout(180)
                filtered_cards = page.locator("#swarm-panel-members .swarm-member-card").count()
                assert filtered_cards == 3, f"Expected 3 verifier shard cards, got {filtered_cards}"
                page.locator("#swarm-panel-members .swarm-member-card").first.locator("button:has-text('Inspect')").click()
                page.wait_for_selector("#swarm-member-drawer", timeout=5000)
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(250)
                page.screenshot(path=str(shot_dir / "v64_midnight_members_drawer_1280.png"), full_page=False)
                page.keyboard.press("Escape")
                page.fill("#swarm-members-search", "")
                page.wait_for_timeout(120)

                # Restore Qingzhi 2.0 light mode for 360x780 mobile screenshot (<=110px sticky header + Swarm | Chat switcher)
                page.click("#nav-settings")
                page.click("#btn-scheme-light")
                page.wait_for_timeout(180)
                page.click("#nav-swarm")
                page.click("#swarm-tab-overview")
                page.set_viewport_size({"width": 360, "height": 780})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(250)
                ov_360 = page.evaluate("Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")
                assert ov_360 == 0, f"Swarm 360px horizontal overflow: {ov_360}px"
                mobile_metrics = page.evaluate(
                    """() => {
                        const tb = document.querySelector('.app-topbar')?.getBoundingClientRect();
                        const nav = document.querySelector('.app-nav')?.getBoundingClientRect();
                        const sw = document.getElementById('swarm-mobile-switcher');
                        const hideBtn = document.getElementById('swarm-btn-collapse-right')?.getBoundingClientRect();
                        return {
                            topbarH: tb ? Math.round(tb.height) : 0,
                            navH: nav ? Math.round(nav.height) : 0,
                            headerTotalH: Math.round((tb?.height || 0) + (nav?.height || 0)),
                            switcherVisible: Boolean(sw && sw.getBoundingClientRect().height > 0),
                            hideBtnRight: hideBtn ? Math.round(hideBtn.right) : 0,
                            hideBtnVisible: Boolean(hideBtn && hideBtn.width > 0 && hideBtn.right <= window.innerWidth + 1),
                        };
                    }"""
                )
                assert mobile_metrics["switcherVisible"], f"Expected visible #swarm-mobile-switcher at 360px: {mobile_metrics}"
                assert mobile_metrics["headerTotalH"] <= 110, f"360px header chrome exceeded 110px: {mobile_metrics}"
                assert mobile_metrics["hideBtnVisible"], f"360px Hide button clipped off right edge: {mobile_metrics}"
                page.screenshot(path=str(shot_dir / "v64_qingzhi_360px.png"), full_page=False)
                page.set_viewport_size({"width": 1460, "height": 940})
                page.wait_for_timeout(150)

                # Calm status-hero popup.html in Qingzhi 2.0 light mode (matches popup.css 420px width)
                popup_page = ctx.new_page()
                popup_page.set_viewport_size({"width": 420, "height": 560})
                popup_errors = []
                popup_page.on("pageerror", lambda e: popup_errors.append(str(e)))
                popup_page.goto(f"chrome-extension://{ext_id}/popup.html")
                popup_page.wait_for_selector(".popup-shell", timeout=5000)
                popup_light = popup_page.locator("[data-scheme-choice='light']")
                if popup_light.count() > 0:
                    popup_light.first.click()
                    popup_page.wait_for_timeout(120)
                popup_page.wait_for_timeout(200)
                assert len(popup_errors) == 0, f"popup.html errors: {popup_errors}"
                popup_page.screenshot(path=str(shot_dir / "v64_popup_clean.png"), full_page=False)
                popup_page.close()

                receipt["checks"]["swarmV64Workbench"] = {
                    "boardPosts": board_posts,
                    "linkedReportCases": linked_case_count,
                    "reportOutcomeCards": report_cards,
                    "verifierSearchCards": filtered_cards,
                    "overflow360px": ov_360,
                    "mobileHeaderChromePx": mobile_metrics["headerTotalH"],
                    "mobileSwitcherVisible": mobile_metrics["switcherVisible"],
                    "popupErrors": 0,
                }
                page.click("#nav-settings")
                page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)

                # Open advanced diagnostics temporarily to verify 9-stage topology + idle metrics spacing
                page.evaluate("() => { document.getElementById('details-advanced-diagnostics').open = true; }")
                page.wait_for_timeout(200)
                idle_metrics = (page.locator("#metrics-bar").text_content() or "").strip()
                assert " · " in idle_metrics, f"Expected ' · ' delimiter in #metrics-bar, got {idle_metrics!r}"
                svg_node_count = page.locator("#legion-topology-svg-wrap svg g.svg-agent-group").count()
                assert svg_node_count == 9, f"Expected 9 SVG agent nodes inside advanced diagnostics, got {svg_node_count}"
                page.evaluate("() => { document.getElementById('details-advanced-diagnostics').open = false; }")
                receipt["checks"]["svgTopologyNodes"] = svg_node_count
                receipt["checks"]["idleMetricsBar"] = idle_metrics

                # Verify 0px horizontal overflow & unclipped #btn-open-full-tab across all 5 widths
                receipt["checks"]["responsiveLayoutChecks"] = assert_zero_overflow_widths(ctx, ext_id, shot_dir)

                # [6/11] Verify Active-Tab Context Bar + deterministic 4-URL quarantine matrix
                receipt["checks"]["openTabQuarantine4Urls"] = verify_four_canonical_quarantine_urls(ctx, page)
                print(
                    f"[6/11] Verified 4 canonical TechDocs quarantine URLs: "
                    f"{receipt['checks']['openTabQuarantine4Urls']['workspaceCountsPill']}"
                )
                if not skip_live_llm:
                    receipt["checks"]["openTabLiveTechDocs"] = verify_live_techdocs_open_tab(ctx, page)
                    print("[6/11] Verified live techdocs.zebra.com open-tab admission + BODY_EDITION_MARKER_MISSING quarantine.")

                if skip_live_llm:
                    # Offline acceptance: import Read-Only reference audit into IndexedDB and verify live 3D Map + Reports + AC-NO-JARGON
                    audit_src = DELIVERABLES_DIR / "Zebra_EMC_Run_Audit.json"
                    if audit_src.is_file():
                        audit_json = json.loads(audit_src.read_text(encoding="utf-8"))
                        page.evaluate(
                            """async (runObj) => {
                                const mod = await import('./harness-run-store.mjs');
                                const store = await mod.openHarnessRunStore(indexedDB);
                                try { await store.importRun(runObj); } finally { store.close(); }
                            }""",
                            audit_json,
                        )
                        page.reload(wait_until="domcontentloaded")
                        page.wait_for_selector("#nav-console", timeout=8000)
                        page.click("#nav-console")
                        page.wait_for_selector("#view-console:not([hidden])", timeout=8000)
                        page.wait_for_timeout(450)
                        receipt["checks"]["jargonConsoleLoaded"] = assert_no_visible_jargon(page, "console_loaded")
                        receipt["checks"]["consoleCanvasLoaded"] = assert_canvas_rendered(
                            page, "#console-universe-canvas", "Ask & Audit loaded mini 3D canvas"
                        )

                        # Check Knowledge Map with loaded 10-case run + lens filter pills
                        page.click("#nav-universe")
                        page.wait_for_selector("#view-universe:not([hidden])", timeout=5000)
                        page.wait_for_timeout(500)
                        receipt["checks"]["universeCanvasLoaded"] = assert_canvas_rendered(
                            page, "#universe-full-canvas", "Knowledge Map loaded 3D canvas"
                        )
                        receipt["checks"]["jargonUniverseLoaded"] = assert_no_visible_jargon(page, "universe_loaded")
                        for lens in ("fixes", "ready", "guides", "patterns", "all"):
                            page.click(f'[data-universe-lens="{lens}"]')
                            page.wait_for_timeout(80)

                        # Check Report & Replies + Quote Inspector + AC-NO-JARGON
                        receipt["checks"]["executiveBrief"] = verify_reports_and_quote_modal(page, shot_dir)

                        # Check Settings active metrics & hooks/skills inside collapsed advanced diagnostics
                        page.click("#nav-settings")
                        page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)
                        page.evaluate("() => { document.getElementById('details-advanced-diagnostics').open = true; }")
                        page.wait_for_timeout(200)
                        active_metrics = (page.locator("#metrics-bar").text_content() or "").strip()
                        assert " · " in active_metrics and "Run:" in active_metrics, (
                            f"Expected spaced active #metrics-bar, got {active_metrics!r}"
                        )
                        hook_card_count = page.locator("#hooks-inspector-grid .hook-card").count()
                        skill_card_count = page.locator("#skills-catalog-grid .skill-card").count()
                        assert hook_card_count == 9, f"Expected 9 hook cards, got {hook_card_count}"
                        assert skill_card_count == 12, f"Expected 12 skill cards, got {skill_card_count}"
                        page.evaluate("() => { document.getElementById('details-advanced-diagnostics').open = false; }")
                        receipt["checks"]["activeMetricsBar"] = active_metrics
                        receipt["checks"]["diagnosticsCounts"] = {"hooks": hook_card_count, "skills": skill_card_count}

                    assert len(page_errors) == 0, f"Unexpected page errors: {page_errors}"
                    assert len(console_errors) == 0, f"Unexpected console errors: {console_errors}"
                    receipt["checks"]["pageErrors"] = 0
                    receipt["checks"]["consoleErrors"] = 0
                    receipt["status"] = "OFFLINE_UI_AND_QUARANTINE_CHECKS_PASSED"
                else:
                    import openpyxl

                    # [2/11] Configure & probe provider endpoint in Settings (#view-settings)
                    page.click("#nav-settings")
                    page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)
                    if env_base_url:
                        page.evaluate("() => { document.getElementById('details-custom-endpoint').open = true; }")
                        page.fill("#input-base-url", env_base_url)
                        if env_model:
                            page.fill("#input-model-id", env_model)
                        if env_api_key:
                            page.fill("#input-api-key", env_api_key)
                        page.click("#btn-save-provider")
                    else:
                        page.select_option("#select-provider-preset", "campus_alt_https")
                        page.click("#btn-probe-provider")
                        page.wait_for_function(
                            """() => {
                                const txt = (document.getElementById('provider-alert')?.textContent || '').trim();
                                return txt.length > 0 && !txt.startsWith('Testing');
                            }""",
                            timeout=20000,
                        )
                        receipt["checks"]["altHttpsDiagnostic"] = (page.locator("#provider-alert").text_content() or "").strip()
                        page.select_option("#select-provider-preset", "campus_c3dgx0")
                        page.click("#btn-save-provider")

                    page.click("#btn-probe-provider")
                    page.wait_for_function(
                        """() => {
                            const alertTxt = (document.getElementById('provider-alert')?.textContent || '').trim();
                            const pillTxt = (document.getElementById('provider-pill')?.textContent || '').trim();
                            return alertTxt.startsWith('Connected:') && pillTxt.startsWith('AI Ready');
                        }""",
                        timeout=20000,
                    )
                    receipt["checks"]["liveProviderProbe"] = (page.locator("#provider-alert").text_content() or "").strip()
                    print(f"[3/11] Verified live provider probe: {receipt['checks']['liveProviderProbe']}")

                    # [4/11] Answer One Question live run (Zero URLs -> Autonomous Scout -> Cited Reply)
                    page.click("#nav-console")
                    page.wait_for_selector("#view-console:not([hidden])", timeout=5000)
                    page.click("#mode-btn-single")
                    page.check("#input-public-consent")
                    page.locator("#quick-triage-samples button").first.click()
                    page.click("#btn-run-quick-triage")
                    page.wait_for_timeout(1500)
                    wait_for_run_completion(page, "Single Question", timeout_s=240)
                    receipt["checks"]["singleQuestionLiveMetrics"] = (page.locator("#metrics-bar").text_content() or "").strip()
                    receipt["checks"]["singleQuestionReports"] = verify_reports_and_quote_modal(page, shot_dir)
                    page.screenshot(path=str(shot_dir / "v60_single_question_completed.png"), full_page=False)
                    print(f"[4/11] Single Question live run completed! {receipt['checks']['singleQuestionLiveMetrics']}")

                    # [5/11] Scenario A: Auto-Discover Sample (4 Posts, 0 manual TechDocs URLs)
                    page.click("#nav-console")
                    page.wait_for_selector("#view-console:not([hidden])", timeout=5000)
                    page.click("#mode-btn-batch")
                    page.wait_for_selector("#btn-load-zero-url-scout", timeout=5000)
                    page.click("#btn-load-zero-url-scout")
                    page.wait_for_function(
                        "() => (document.getElementById('workspace-counts-pill')?.textContent || '').startsWith('4 Forum')",
                        timeout=10000,
                    )
                    page.evaluate("() => { document.getElementById('details-advanced-scope').open = true; }")
                    assert page.input_value("#input-official-urls").strip() == ""
                    page.fill("#input-max-iter", "1")
                    page.fill("#input-max-calls", "18")
                    page.evaluate("() => { document.getElementById('details-advanced-scope').open = false; }")
                    page.check("#input-public-consent")
                    page.click("#btn-launch-run")
                    page.wait_for_timeout(1500)
                    wait_for_run_completion(page, "Scenario A", timeout_s=240)

                    # Inspect 3D Knowledge Map on live Scenario A run
                    page.click("#nav-universe")
                    page.wait_for_selector("#view-universe:not([hidden])", timeout=5000)
                    page.wait_for_timeout(450)
                    receipt["checks"]["scenarioAUniverseCanvas"] = assert_canvas_rendered(
                        page, "#universe-full-canvas", "Scenario A Knowledge Map 3D canvas"
                    )
                    receipt["checks"]["scenarioAJargon"] = assert_no_visible_jargon(page, "scenario_a_universe")

                    # [7/11] Scenario B: 10-Post Corpus + Pause -> Reload -> Persistent Consent -> Uncheck -> Guard -> Re-Check -> Resume
                    page.click("#nav-console")
                    page.wait_for_selector("#view-console:not([hidden])", timeout=5000)
                    page.click("#mode-btn-batch")
                    page.click("#btn-load-public-pack")
                    page.wait_for_function(
                        "() => (document.getElementById('workspace-counts-pill')?.textContent || '').startsWith('10 Forum')",
                        timeout=10000,
                    )
                    page.evaluate("() => { document.getElementById('details-advanced-scope').open = true; }")
                    page.fill("#input-max-cases", "10")
                    page.fill("#input-max-iter", "1")
                    page.fill("#input-max-calls", "28")
                    page.evaluate("() => { document.getElementById('details-advanced-scope').open = false; }")
                    page.check("#input-public-consent")
                    page.click("#btn-launch-run")

                    page.wait_for_function(
                        """() => {
                            const txt = document.getElementById('metrics-bar')?.textContent || '';
                            return txt.includes('Stage: COLLECTOR') || txt.includes('Stage: TECHDOCS_SCOUT') ||
                                   txt.includes('Stage: RETRIEVER') || txt.includes('Stage: ANALYST');
                        }""",
                        timeout=30000,
                    )
                    page.click("#btn-pause-run")
                    page.wait_for_function(
                        """() => {
                            const pill = (document.getElementById('run-status-pill')?.textContent || '').trim();
                            return pill === 'Paused' || pill === 'Review Ready';
                        }""",
                        timeout=90000,
                    )
                    mid_status = (page.locator("#run-status-pill").text_content() or "").strip()

                    page.reload(wait_until="domcontentloaded")
                    page.wait_for_selector("#nav-console", timeout=10000)
                    page.click("#nav-console")
                    page.wait_for_selector("#view-console:not([hidden])", timeout=10000)
                    page.wait_for_function(
                        "() => Boolean(document.getElementById('input-public-consent')?.checked)",
                        timeout=5000,
                    )
                    after_reload_status = (page.locator("#run-status-pill").text_content() or "").strip()
                    consent_persisted = page.is_checked("#input-public-consent")
                    assert consent_persisted is True, "Step [7/11]: public consent must persist across reload!"
                    receipt["checks"]["pauseReloadRecovery"] = {
                        "beforeReload": mid_status,
                        "afterReload": after_reload_status,
                        "consentPersisted": consent_persisted,
                    }

                    if after_reload_status == "Paused":
                        page.uncheck("#input-public-consent")
                        page.click("#btn-resume-run")
                        page.wait_for_timeout(300)
                        guard_text = page.evaluate(
                            """() => [
                                document.getElementById('workbench-feedback')?.textContent || '',
                                document.getElementById('inline-consent-prompt')?.textContent || '',
                                document.getElementById('provider-alert')?.textContent || '',
                            ].join(' ').toLowerCase()"""
                        )
                        assert ("consent" in guard_text or "public" in guard_text or "confirm" in guard_text), (
                            f"Expected consent guard feedback after unchecking consent, got: {guard_text!r}"
                        )
                        page.check("#input-public-consent")
                        page.click("#btn-resume-run")

                    page.wait_for_timeout(1500)
                    wait_for_run_completion(page, "Scenario B", timeout_s=360)
                    final_metrics = (page.locator("#metrics-bar").text_content() or "").strip()
                    assert " · " in final_metrics, f"Expected spaced #metrics-bar, got {final_metrics!r}"
                    receipt["checks"]["live10CaseRunMetrics"] = final_metrics
                    receipt["checks"]["executiveBrief"] = verify_reports_and_quote_modal(page, shot_dir)
                    page.screenshot(path=str(shot_dir / "v60_reports_light.png"), full_page=False)

                    # [10/11] Export all 5 report files (.html/.md/.csv/.xlsx/.json) + Diagnostics Hooks/Skills + Workspace Backup
                    for btn_id, target_name in [
                        ("#btn-export-html", "Zebra_EMC_Editorial_Report.html"),
                        ("#btn-export-md", "Zebra_EMC_MultiAgent_Report.md"),
                        ("#btn-export-csv", "Zebra_EMC_Client_Matrix.csv"),
                        ("#btn-export-xlsx", "Zebra_EMC_Client_Workbook.xlsx"),
                        ("#btn-export-json", "Zebra_EMC_Run_Audit.json"),
                    ]:
                        with page.expect_download(timeout=15000) as dl_info:
                            page.click(btn_id)
                        dl_info.value.save_as(str(export_dir / target_name))

                    page.click("#nav-settings")
                    page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)
                    page.evaluate("() => { document.getElementById('details-advanced-diagnostics').open = true; }")
                    page.wait_for_timeout(250)
                    hook_card_count = page.locator("#hooks-inspector-grid .hook-card").count()
                    locked_hook_count = page.locator("#hooks-inspector-grid .hook-card input:disabled").count()
                    skill_card_count = page.locator("#skills-catalog-grid .skill-card").count()
                    ledger_row_count = page.locator("#hook-ledger-list .hook-ledger-row").count()
                    assert hook_card_count == 9, f"Expected 9 hook cards, got {hook_card_count}"
                    assert locked_hook_count == 3, f"Expected 3 locked safety hooks, got {locked_hook_count}"
                    assert skill_card_count == 12, f"Expected 12 skill cards, got {skill_card_count}"
                    assert ledger_row_count >= 5, f"Expected >=5 live hook ledger rows, got {ledger_row_count}"
                    page.evaluate("() => { document.getElementById('details-advanced-diagnostics').open = false; }")
                    receipt["checks"]["skillsAndHooksInspector"] = {
                        "hookCards": hook_card_count,
                        "lockedSafetyHooks": locked_hook_count,
                        "skillCards": skill_card_count,
                        "liveHookLedgerRows": ledger_row_count,
                    }

                    with page.expect_download(timeout=15000) as dl_info:
                        page.click("#btn-export-bundle")
                    backup_dest = export_dir / "Zebra_EMC_Workspace_Backup.json"
                    dl_info.value.save_as(str(backup_dest))
                    receipt["checks"]["workspaceBackupBytes"] = backup_dest.stat().st_size
                    if write_receipt:
                        backup_dest.unlink(missing_ok=True)
                    print("[10/11] Verified Diagnostics Hooks/Skills Ledger + all 6 exports (.html/.md/.csv/.xlsx/.json/backup).", flush=True)

                    wb = openpyxl.load_workbook(export_dir / "Zebra_EMC_Client_Workbook.xlsx")
                    assert wb.sheetnames == ["Executive_and_Patterns", "Case_Review_Matrix", "Evidence_and_Audit"]
                    csv_bytes = (export_dir / "Zebra_EMC_Client_Matrix.csv").read_bytes()
                    assert csv_bytes.startswith(b"\xef\xbb\xbf")
                    csv_rows = list(csv.reader(io.StringIO(csv_bytes.decode("utf-8-sig"))))
                    assert len(csv_rows[0]) == 12
                    receipt["checks"]["screenshotsDir"] = str(shot_dir)

                    assert len(page_errors) == 0, f"Unexpected page errors: {page_errors}"
                    assert len(console_errors) == 0, f"Unexpected console errors: {console_errors}"
                    receipt["checks"]["pageErrors"] = 0
                    receipt["checks"]["consoleErrors"] = 0
                    receipt["status"] = "ALL_E2E_ACCEPTANCE_CHECKS_PASSED"

            finally:
                ctx.close()

        receipt_path = (
            DELIVERABLES_DIR / "e2e_acceptance_receipt.json"
            if write_receipt
            else pathlib.Path(tempfile.gettempdir()) / f"zebra_e2e_acceptance_receipt_v{VERSION}.json"
        )
        receipt_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8", newline="\n")
        print(f"[DONE] E2E status={receipt['status']} · receipt={receipt_path}")


def main():
    parser = argparse.ArgumentParser(description="Run Chromium MV3 E2E acceptance suite for v0.65.0.")
    parser.add_argument(
        "--write-receipt",
        action="store_true",
        help="Write receipt & deliverables into browser-harness/deliverables/ (default: temp directory only).",
    )
    parser.add_argument(
        "--screenshot-dir",
        type=pathlib.Path,
        default=None,
        help="Optional directory to save E2E screenshots (default: temporary directory).",
    )
    args = parser.parse_args()
    run_e2e(write_receipt=args.write_receipt, screenshot_dir=args.screenshot_dir)


if __name__ == "__main__":
    main()
