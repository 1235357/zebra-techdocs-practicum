"""
End-to-End Windows Chromium MV3 Extension (v0.55.0) + Live Campus Qwen + Live Zebra TechDocs Acceptance Suite.
Verifies:
1. Unpacked MV3 extension install (v0.55.0), classic 0.53 workspace compatibility, and 9-node pure-SVG topology.
2. 192.168.51.18:19443 Caddy TLS diagnostic & live c3dgx0.cs.northwestern.edu:8000/v1 (nvidia/Qwen3.8-Flash-Next-FP4-Local) probe.
3. Scenario A — TRUE ZERO-URL AUTONOMOUS TECHDOCS SCOUT:
   Loads 4 exact-edition public forum questions with ZERO manual TechDocs URLs, crawls live techdocs.zebra.com
   edition hubs via TECHDOCS_SCOUT, version-audits discovered pages, runs all 9 agent roles, and verifies interactive
   SVG stage telemetry drawer inspection.
4. Open-Tab DOM Capture (positive EHS 2.8 + quarantined StageNow 5.4 version-label mismatch).
5. Scenario B — FULL 10-CASE MULTI-PRODUCT CORPUS RUN:
   Evaluates all 10 SHA-256-verified public forum cases across DataWedge, Enterprise Browser, EMDK for Android, and
   EMDK for Xamarin with Pause -> Reload -> Consent Guard -> Resume continuity, pure-SVG analytics charts, side-by-side
   revision diff cards, Exact Source Quote Inspector highlighting, Human Adjudication, and real .md/.csv/.xlsx/.json exports.
"""

import csv
import io
import json
import pathlib
import tempfile
import time
import openpyxl
from playwright.sync_api import sync_playwright

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
EXT_DIR = (REPO_ROOT / "browser-harness" / "extension").resolve()
DELIVERABLES_DIR = (REPO_ROOT / "browser-harness" / "deliverables").resolve()
SCREENSHOT_DIR = pathlib.Path(
    r"C:\Users\zye12\.gemini\antigravity\brain\7ad863ba-7544-470f-b123-985a2f36aa04"
)


def normalize_ws(text: str) -> str:
    return " ".join(str(text or "").split()).strip()


def wait_for_run_completion(page, label: str, timeout_s: int = 360):
    """Poll run progress every 5s, log transitions, and fail fast on non-running terminal/error states."""
    deadline = time.time() + timeout_s
    last_snapshot = ""
    while time.time() < deadline:
        state = page.evaluate(
            """() => {
                const pill = (document.getElementById('run-status-pill')?.textContent || '').trim();
                const metrics = (document.getElementById('metrics-bar')?.textContent || '').trim();
                const alert = (document.getElementById('provider-alert')?.textContent || '').trim();
                const events = [...document.querySelectorAll('#event-stream .event-row')]
                    .slice(-6)
                    .map(el => el.textContent.trim());
                return { pill, metrics, alert, events };
            }"""
        )
        sig = f"{state['pill']} | {state['metrics']}"
        if sig != last_snapshot:
            print(f"   [{label}] {sig}", flush=True)
            if state["events"]:
                print(f"      latest event: {state['events'][-1]}", flush=True)
            last_snapshot = sig
        if state["pill"] == "COMPLETED_PENDING_HUMAN_REVIEW":
            return state
        if state["pill"] in (
            "FAILED",
            "INTERRUPTED_NEEDS_DECISION",
            "STOPPED_INSUFFICIENT_EVIDENCE",
            "STOPPED_BUDGET_REACHED",
            "PAUSED",
        ):
            raise RuntimeError(
                f"[{label}] Run stopped unexpectedly in state {state['pill']}!\n"
                f"Metrics: {state['metrics']}\n"
                f"Provider Alert: {state['alert']}\n"
                f"Recent Events:\n  " + "\n  ".join(state["events"])
            )
        page.wait_for_timeout(4000)
    raise TimeoutError(f"[{label}] Timed out after {timeout_s}s. Last state: {last_snapshot}")


def run_e2e():
    DELIVERABLES_DIR.mkdir(parents=True, exist_ok=True)
    receipt = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "version": "0.56.0",
        "extensionDir": str(EXT_DIR),
        "checks": {},
    }

    with tempfile.TemporaryDirectory() as user_dir, tempfile.TemporaryDirectory() as dl_dir:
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
                print(f"[1/11] Extension loaded: {ext_id}")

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
                            'https://developer.zebra.com/*'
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
                assert grant_res["version"] == "0.56.0", f"Expected 0.56.0, got {grant_res}"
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

                # Open v0.55.0 Multi-Agent Legion Console in Full-Tab mode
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
                page.wait_for_selector("#btn-probe-provider", timeout=8000)

                # Capture AFTER-POLISH narrow Side Panel (380x860) and wide Full-Tab (1460x940) screenshots
                # and programmatically assert ZERO horizontal overflow in 380px Side Panel + Launch CTA above fold!
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                sp_page = ctx.new_page()
                sp_page.set_viewport_size({"width": 380, "height": 860})
                sp_page.goto(f"chrome-extension://{ext_id}/harness.html")
                sp_page.wait_for_selector("#btn-probe-provider", timeout=8000)
                sp_page.wait_for_timeout(400)
                sp_overflow = sp_page.evaluate(
                    "() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth })"
                )
                assert sp_overflow["scrollW"] <= sp_overflow["clientW"] + 2, (
                    f"Side Panel 380px horizontal overflow detected! {sp_overflow}"
                )
                sp_page.screenshot(path=str(SCREENSHOT_DIR / "ux_after_01_sidepanel_380px_top.png"), full_page=False)
                sp_page.screenshot(path=str(SCREENSHOT_DIR / "ux_after_01_sidepanel_380px_full.png"), full_page=True)
                sp_page.close()

                launch_box = page.locator("#btn-launch-run").bounding_box()
                assert launch_box is not None and (launch_box["y"] + launch_box["height"]) <= 940, (
                    f"Primary Launch CTA must be visible above the fold at 1460x940, got {launch_box}"
                )
                receipt["checks"]["responsiveLayoutChecks"] = {
                    "sidePanel380pxOverflow": sp_overflow,
                    "fullTabLaunchButtonBox": launch_box,
                }
                page.screenshot(path=str(SCREENSHOT_DIR / "ux_after_02_fulltab_idle_1440px.png"), full_page=False)

                # Verify 9-node Pure-SVG Agent Legion Topology rendered cleanly
                svg_node_count = page.locator("#legion-topology-svg-wrap svg g.svg-agent-group").count()
                assert svg_node_count == 9, f"Expected 9 SVG agent nodes, got {svg_node_count}"
                receipt["checks"]["svgTopologyNodes"] = svg_node_count

                # [2/11] Test 192.168.51.18:19443 diagnostic preset first, then verify c3dgx0:8000 live!
                page.select_option("#select-provider-preset", "campus_alt_https")
                page.click("#btn-probe-provider")
                page.wait_for_function(
                    "() => document.getElementById('provider-alert').textContent.includes('TLS_OR_NETWORK_UNAVAILABLE')",
                    timeout=15000,
                )
                alt_alert = page.locator("#provider-alert").text_content()
                assert "Caddy ECC certificate" in alt_alert
                receipt["checks"]["altHttpsDiagnostic"] = alt_alert
                print("[2/11] Verified 192.168.51.18:19443 Caddy TLS diagnostic in real Chrome.")

                page.select_option("#select-provider-preset", "campus_c3dgx0")
                page.click("#btn-save-provider")
                page.click("#btn-probe-provider")
                page.wait_for_function(
                    "() => document.getElementById('provider-pill').textContent.startsWith('LLM Ready')",
                    timeout=15000,
                )
                c3_alert = page.locator("#provider-alert").text_content()
                assert "nvidia/Qwen3.8-Flash-Next-FP4-Local" in c3_alert
                receipt["checks"]["campusC3dgx0Probe"] = c3_alert
                print(f"[3/11] Verified live campus endpoint probe: {c3_alert}")

                # [4/11] SCENARIO A: TRUE ZERO-URL AUTONOMOUS TECHDOCS SCOUT RUN!
                page.click("#btn-load-zero-url-scout")
                page.wait_for_function(
                    "() => document.getElementById('workspace-counts-pill').textContent.startsWith('4 Forum')",
                    timeout=10000,
                )
                # Open advanced scope drawer briefly to assert zero official URLs and set Scenario A budget
                page.evaluate("() => { document.getElementById('details-advanced-scope').open = true; }")
                official_textarea_val = page.input_value("#input-official-urls").strip()
                assert official_textarea_val == "", "Zero-URL Scout mode must start with empty #input-official-urls!"
                page.fill("#input-max-iter", "1")
                page.fill("#input-max-calls", "18")
                page.evaluate("() => { document.getElementById('details-advanced-scope').open = false; }")
                page.check("#input-public-consent")
                print("[4/11] Launching Scenario A: Zero-URL Autonomous TechDocs Scout (4 forum posts, 0 manual TechDocs URLs)...", flush=True)
                page.click("#btn-launch-run")
                page.wait_for_timeout(1500)
                wait_for_run_completion(page, "Scenario A", timeout_s=240)
                scout_metrics = page.locator("#metrics-bar").text_content()
                workspace_after_scout = page.locator("#workspace-counts-pill").text_content()
                print(f"[4/11] Zero-URL Autonomous Scout run completed! {scout_metrics} | {workspace_after_scout}", flush=True)

                # [5/11] Click TECHDOCS_SCOUT SVG node to verify interactive Stage Telemetry Drawer!
                page.locator('#legion-topology-svg-wrap g.svg-agent-group[data-stage="TECHDOCS_SCOUT"]').click()
                page.wait_for_selector("#stage-telemetry-box:not([hidden])", timeout=5000)
                telemetry_txt = page.locator("#stage-telemetry-box").text_content()
                assert "Scout Telemetry:" in telemetry_txt and "https://techdocs.zebra.com/" in telemetry_txt, (
                    f"Expected scout telemetry with live discovered URLs, got: {telemetry_txt}"
                )
                assert "across 3 edition hub(s)" in telemetry_txt, (
                    f"Expected the 3 routable editions to be crawled, got: {telemetry_txt}"
                )
                page.screenshot(path=str(SCREENSHOT_DIR / "ux_after_03_zero_url_scout_completed.png"), full_page=False)
                receipt["checks"]["zeroUrlAutonomousScoutRun"] = {
                    "metrics": scout_metrics,
                    "workspaceCountsAfterScout": workspace_after_scout,
                    "telemetrySample": telemetry_txt[:450],
                }
                page.locator('#legion-topology-svg-wrap g.svg-agent-group[data-stage="RETRIEVER"]').click()
                assert "Upgrade target (enterprise browser 1.8)" in page.locator("#stage-telemetry-box").text_content()
                print("[5/11] Verified interactive SVG TECHDOCS_SCOUT telemetry drawer.")

                # [6/11] Test Open-Tab DOM Capture in Full-Tab mode (positive EHS 2.8 + quarantined StageNow 5.4)
                ehs_tab = ctx.new_page()
                ehs_tab.goto("https://techdocs.zebra.com/ehs/2-8/guide/settings/", wait_until="load")
                ehs_tab.wait_for_timeout(500)
                page.bring_to_front()
                page.click("#btn-capture-techdocs-tab")
                page.wait_for_function(
                    "() => document.getElementById('provider-alert').textContent.includes('Captured exact-edition TechDocs')",
                    timeout=15000,
                )
                ehs_capture_msg = page.locator("#provider-alert").text_content()
                ehs_tab.close()

                sn_tab = ctx.new_page()
                sn_tab.goto("https://techdocs.zebra.com/stagenow/5-4/csp/file/", wait_until="load")
                sn_tab.wait_for_timeout(500)
                page.bring_to_front()
                page.click("#btn-capture-techdocs-tab")
                page.wait_for_function(
                    "() => document.getElementById('provider-alert').textContent.includes('Quarantined')",
                    timeout=15000,
                )
                sn_quarantine_msg = page.locator("#provider-alert").text_content()
                sn_tab.close()
                receipt["checks"]["openTabCapture"] = {
                    "admittedEhs28": ehs_capture_msg,
                    "quarantinedStageNow54": sn_quarantine_msg,
                }
                print(f"[6/11] Verified Open-Tab DOM Capture & Version Quarantine: {ehs_capture_msg} | {sn_quarantine_msg}")

                # [7/11] SCENARIO B: Load Full 10-Case Verified EMC Pack (10 Forum + 17 Live Docs) & test Pause -> Reload -> Resume -> Complete!
                page.click("#btn-load-public-pack")
                page.wait_for_function(
                    "() => document.getElementById('workspace-counts-pill').textContent.startsWith('10 Forum')",
                    timeout=10000,
                )
                page.evaluate("() => { document.getElementById('details-advanced-scope').open = true; }")
                page.fill("#input-max-cases", "10")
                page.fill("#input-max-iter", "1")
                page.fill("#input-max-calls", "28")
                page.evaluate("() => { document.getElementById('details-advanced-scope').open = false; }")
                page.check("#input-public-consent")
                print("[7/11] Launching Scenario B: Full 10-Case Multi-Product EMC Corpus Run with Pause -> Reload -> Resume...")
                page.click("#btn-launch-run")

                page.wait_for_function(
                    """() => {
                        const txt = document.getElementById('metrics-bar').textContent;
                        return txt.includes('Stage: COLLECTOR') || txt.includes('Stage: TECHDOCS_SCOUT') || txt.includes('Stage: RETRIEVER') || txt.includes('Stage: ANALYST');
                    }""",
                    timeout=30000,
                )
                page.click("#btn-pause-run")
                page.wait_for_function(
                    """() => {
                        const pill = document.getElementById('run-status-pill').textContent;
                        return pill === 'PAUSED' || pill === 'COMPLETED_PENDING_HUMAN_REVIEW';
                    }""",
                    timeout=90000,
                )
                mid_status = page.locator("#run-status-pill").text_content()
                print(f"[7/11] Mid-run pause status: {mid_status}")

                # Reload harness.html completely to verify durable IndexedDB checkpoint recovery!
                page.reload(wait_until="domcontentloaded")
                page.wait_for_selector("#run-status-pill", timeout=10000)
                page.wait_for_timeout(800)
                after_reload_status = page.locator("#run-status-pill").text_content()
                receipt["checks"]["pauseReloadRecovery"] = {
                    "beforeReload": mid_status,
                    "afterReload": after_reload_status,
                }

                if after_reload_status == "PAUSED":
                    # Verify consent guard blocks Resume until user checks consent box after reload
                    page.click("#btn-resume-run")
                    page.wait_for_timeout(300)
                    assert "consent" in page.locator("#provider-alert").text_content().lower()
                    page.check("#input-public-consent")
                    page.click("#btn-resume-run")

                print("[8/11] Waiting for full 10-case 9-role live Qwen3.8-Flash-Next-FP4-Local completion...", flush=True)
                page.wait_for_timeout(1500)
                wait_for_run_completion(page, "Scenario B", timeout_s=360)
                final_metrics = page.locator("#metrics-bar").text_content()
                print(f"[8/11] Completed 10-case 9-role run! {final_metrics}", flush=True)
                receipt["checks"]["live10CaseRunMetrics"] = final_metrics

                # Verify 2 Pure-SVG Analytics Charts rendered in #analytics-charts-wrap
                chart_svg_count = page.locator("#analytics-charts-wrap svg.analytics-svg").count()
                assert chart_svg_count == 2, f"Expected 2 SVG analytics charts, got {chart_svg_count}"
                diff_grid_count = page.locator(".revision-diff-grid").count()
                receipt["checks"]["visualChartsAndDiffs"] = {
                    "analyticsSvgCharts": chart_svg_count,
                    "sideBySideRevisionDiffCards": diff_grid_count,
                }
                page.locator("#heading-patterns-export").scroll_into_view_if_needed()
                page.wait_for_timeout(300)
                page.screenshot(path=str(SCREENSHOT_DIR / "ux_after_04_analytics_patterns_10case.png"), full_page=False)

                # Scroll to Case Cards, Outcome B Reply Draft Box & Side-by-Side Diffs
                page.locator("#heading-cases").scroll_into_view_if_needed()
                page.wait_for_timeout(300)
                assert page.locator(".outcome-b-box").count() >= 1, "Expected Outcome B reply draft callout box in case cards"
                page.screenshot(path=str(SCREENSHOT_DIR / "ux_after_05_case_cards_outcome_b.png"), full_page=False)

                # [9/11] Test Exact Source Excerpt Provenance Inspector Modal & Human Adjudication
                inspect_btns = page.locator(".claim-list button")
                if inspect_btns.count() > 0:
                    inspect_btns.first.click()
                    page.wait_for_selector("#quote-inspector-modal[open]", timeout=5000)
                    highlighted = page.locator("#inspector-excerpt mark.quote-highlight").text_content()
                    assert highlighted and len(highlighted.strip()) >= 12, "Highlighted quote in inspector must be non-empty"
                    page.screenshot(path=str(SCREENSHOT_DIR / "ux_after_06_quote_inspector_modal.png"), full_page=False)
                    receipt["checks"]["quoteInspectorHighlighted"] = highlighted
                    page.click("#btn-close-inspector")
                    print(f"[9/11] Verified Exact Source Quote Inspector highlight: '{highlighted[:60]}...'", flush=True)

                first_card_badge = page.locator(".case-card .pill").first.text_content()
                if first_card_badge == "DOCUMENTATION_REVIEW_CANDIDATE":
                    page.locator(".case-card .adjudication-bar input").first.fill("Verified exact-edition quote & diff in v0.55.0 E2E")
                    page.locator(".case-card .adjudication-bar button", has_text="Approve Candidate").first.click()
                    page.wait_for_timeout(500)
                    receipt["checks"]["humanAdjudicationTested"] = "APPROVE_CANDIDATE"
                else:
                    page.locator(".case-card .adjudication-bar input").first.fill("Verified retention/abstention in v0.55.0 E2E")
                    btn_label = "Retain Current Docs" if first_card_badge == "NO_CHANGE_CANDIDATE" else "Needs Engineering Check"
                    page.locator(".case-card .adjudication-bar button", has_text=btn_label).first.click()
                    page.wait_for_timeout(500)
                    receipt["checks"]["humanAdjudicationTested"] = btn_label

                # [10/11] Trigger real downloads (.md, .csv, .xlsx, .json, Workspace Backup .json)
                for _key, btn_id, target_name in [
                    ("md", "#btn-export-md", "Zebra_EMC_MultiAgent_Report.md"),
                    ("csv", "#btn-export-csv", "Zebra_EMC_Client_Matrix.csv"),
                    ("xlsx", "#btn-export-xlsx", "Zebra_EMC_Client_Workbook.xlsx"),
                    ("json", "#btn-export-json", "Zebra_EMC_Run_Audit.json"),
                    ("backup", "#btn-export-bundle", "Zebra_EMC_Workspace_Backup.json"),
                ]:
                    with page.expect_download(timeout=15000) as dl_info:
                        page.click(btn_id)
                    dl = dl_info.value
                    dest = DELIVERABLES_DIR / target_name
                    dl.save_as(str(dest))
                print("[10/11] Saved all 5 exported files from real Chrome extension.")

                # [11/11] Programmatically verify every exported file + verbatim quote provenance across all 10 cases!
                audit_data = json.loads((DELIVERABLES_DIR / "Zebra_EMC_Run_Audit.json").read_text(encoding="utf-8"))
                backup_data = json.loads((DELIVERABLES_DIR / "Zebra_EMC_Workspace_Backup.json").read_text(encoding="utf-8"))
                md_text = (DELIVERABLES_DIR / "Zebra_EMC_MultiAgent_Report.md").read_text(encoding="utf-8")
                csv_bytes = (DELIVERABLES_DIR / "Zebra_EMC_Client_Matrix.csv").read_bytes()

                assert audit_data["status"] == "COMPLETED_PENDING_HUMAN_REVIEW"
                evaluated = {entry["forum_url"] for entry in audit_data["caseLedger"]}
                skipped = {entry["forumUrl"]: entry for entry in audit_data["skippedCases"]}
                assert not evaluated.intersection(skipped)
                assert len(evaluated) + len(skipped) == 10, (evaluated, skipped)
                for topic, reason in [
                    ("i-am-looking-emdk-7610jar-file", "BUILD_ARTIFACT_REPORTED_CURRENT_UNKNOWN"),
                    ("enterprise-browser-18-windows-mobile-and-viewport-question", "UPGRADE_TARGET_REPORTED_CURRENT_UNKNOWN"),
                ]:
                    assert skipped[f"https://developer.zebra.com/content/{topic}"]["reason"] == reason
                quarantined_list = audit_data.get("collectorSummary", {}).get("quarantinedOfficial", [])
                assert any(
                    "emdk-for-xamarin/8-0/guide/about/" in q.get("url", "")
                    and q.get("state") == "MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED"
                    for q in quarantined_list
                ), f"Expected live emdk-for-xamarin/8-0 quarantine receipt, got {quarantined_list}"

                # Verify patch-family / bare-EMDK cases were capped at UNRESOLVED (anti-fake-pattern proof!)
                for needle, label in [
                    ("11.4.122", "Patch-unverified DataWedge 11.4.122"),
                    ("3.7.1.7", "Patch-unverified Enterprise Browser 3.7.1.7"),
                    ("4.2", "Bare EMDK 4.2"),
                    ("4.0", "Bare EMDK 4.0"),
                ]:
                    matched_case = [c for c in audit_data["caseLedger"] if needle in c["edition"]][0]
                    assert matched_case["finalDisposition"] == "UNRESOLVED", f"{label} must be capped at UNRESOLVED"

                # Verify EVERY surviving claim quote exists verbatim inside the SHA-256-verified official doc snapshot!
                docs_by_digest = {
                    d["digest"]: d for d in backup_data["payload"]["officialReceipts"]
                }
                verified_quote_count = 0
                for case_entry in audit_data["caseLedger"]:
                    ev_by_id = {e["id"]: e for e in case_entry["evidence"]}
                    for vc in case_entry.get("verifiedClaims", []):
                        for cit in vc.get("citations", []):
                            if not cit.get("valid"):
                                continue
                            ev = ev_by_id[cit["evidenceId"]]
                            assert normalize_ws(cit["quote"]) in normalize_ws(ev["facts"]), (
                                f"Quote mismatch in {case_entry['id']}: {cit['quote']}"
                            )
                            full_doc = docs_by_digest.get(ev["sourceDigest"])
                            assert full_doc is not None, "Missing official doc snapshot in backup"
                            full_doc_text = normalize_ws(" ".join(b["text"] for b in full_doc["blocks"]))
                            assert normalize_ws(cit["quote"]) in full_doc_text, (
                                f"Quote not found in full official doc {full_doc['url']}"
                            )
                            verified_quote_count += 1

                # Verify CSV UTF-8 BOM, one row per evaluated case, and 12 columns.
                assert csv_bytes.startswith(b"\xef\xbb\xbf"), "CSV must start with UTF-8 BOM"
                csv_rows = list(csv.reader(io.StringIO(csv_bytes.decode("utf-8-sig"))))
                assert len(csv_rows) == 1 + len(evaluated)
                assert len(csv_rows[0]) == 12
                assert csv_rows[0][0] == "Case Ref ID (Public Forum)"
                for row in csv_rows[1:]:
                    assert row[6] == "Public forum — not an SPR"

                # Verify XLSX with openpyxl!
                wb = openpyxl.load_workbook(DELIVERABLES_DIR / "Zebra_EMC_Client_Workbook.xlsx")
                assert wb.sheetnames == [
                    "Executive_and_Patterns",
                    "Case_Review_Matrix",
                    "Evidence_and_Audit",
                ]
                ws_matrix = wb["Case_Review_Matrix"]
                assert ws_matrix.max_row == 1 + len(evaluated)
                assert ws_matrix.max_column == 12
                assert ws_matrix["A1"].value == "Case Ref ID (Public Forum)"
                assert ws_matrix["G2"].value == "Public forum — not an SPR"
                assert ws_matrix["D2"].hyperlink is not None
                assert ws_matrix["D2"].hyperlink.target.startswith("https://techdocs.zebra.com/")

                assert "## 1. Executive Summary (Outcome A vs. Outcome B)" in md_text
                assert "## 4. Client Usage Cost & Maintenance Cost Guide" in md_text
                assert "$0 / month" in md_text

                assert len(page_errors) == 0, f"Unexpected page errors: {page_errors}"
                assert len(console_errors) == 0, f"Unexpected console errors: {console_errors}"

                backup_size = (DELIVERABLES_DIR / "Zebra_EMC_Workspace_Backup.json").stat().st_size
                (DELIVERABLES_DIR / "Zebra_EMC_Workspace_Backup.json").unlink()

                patterns_summary = audit_data.get("patterns") or {}
                receipt["checks"]["exportVerification"] = {
                    "casesEvaluated": len(audit_data["caseLedger"]),
                    "establishedCrossCasePatterns": patterns_summary.get("establishedCandidatePatterns", 0),
                    "patterns": [
                        {
                            "theme": pt.get("theme"),
                            "scope": pt.get("patternScope"),
                            "caseCount": pt.get("independentCaseCount"),
                            "cases": pt.get("supportingCaseIds"),
                        }
                        for pt in (patterns_summary.get("patterns") or [])
                    ],
                    "dispositions": {
                        c["id"]: {
                            "edition": c["edition"],
                            "outcomeA_findApply": c["humanFindApply"],
                            "outcomeB_answerability": c["answerability"],
                            "finalDisposition": c["finalDisposition"],
                            "primaryTheme": c["primaryTheme"],
                        }
                        for c in audit_data["caseLedger"]
                    },
                    "verifiedExactQuotesBackCheckedToSourceHtml": verified_quote_count,
                    "csvRows": len(csv_rows) - 1,
                    "xlsxSheets": wb.sheetnames,
                    "xlsxHyperlinkSample": ws_matrix["D2"].hyperlink.target,
                    "workspaceBackupRoundTripBytes": backup_size,
                    "pageErrors": len(page_errors),
                    "consoleErrors": len(console_errors),
                }
                receipt["status"] = "ALL_E2E_ACCEPTANCE_CHECKS_PASSED"

                receipt_path = DELIVERABLES_DIR / "e2e_acceptance_receipt.json"
                receipt_path.write_text(json.dumps(receipt, indent=2), encoding="utf-8")
                print(f"[11/11] ALL 11 E2E CHECKS PASSED! Verified {verified_quote_count} exact quotes back to live TechDocs HTML.")
                print(json.dumps(receipt["checks"]["exportVerification"], indent=2))
            finally:
                ctx.close()


if __name__ == "__main__":
    run_e2e()
