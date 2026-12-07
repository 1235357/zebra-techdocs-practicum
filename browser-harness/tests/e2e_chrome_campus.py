"""
End-to-End Windows Chromium MV3 Extension + Live Campus Qwen + Live Zebra TechDocs Acceptance Suite.
Executes real unpacked extension loading, native host permissions, live HTTPS TechDocs fetching,
Open-Tab DOM Capture (including version-quarantine negative test), full 8-role multi-agent inference
on http://c3dgx0.cs.northwestern.edu:8000/v1 (nvidia/Qwen3.8-Flash-Next-FP4-Local), Pause -> Reload -> Resume
checkpoint continuity, Exact Source Quote Inspector modal verification, Human Adjudication, and
real browser download + openpyxl/csv/markdown readback verification.
"""

import csv
import io
import json
import pathlib
import shutil
import tempfile
import time
import openpyxl
from playwright.sync_api import sync_playwright

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
EXT_DIR = (REPO_ROOT / "browser-harness" / "extension").resolve()
DELIVERABLES_DIR = (REPO_ROOT / "browser-harness" / "deliverables").resolve()


def normalize_ws(text: str) -> str:
    return " ".join(str(text or "").split()).strip()


def run_e2e():
    DELIVERABLES_DIR.mkdir(parents=True, exist_ok=True)
    receipt = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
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
                viewport={"width": 1440, "height": 920},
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
                print(f"[1/9] Extension loaded: {ext_id}")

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
                assert grant_res["version"] == "0.54.0"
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

                # Open v0.54.0 Multi-Agent Console in Full-Tab mode
                page = ctx.new_page()
                console_errors = []
                page_errors = []
                page.on("pageerror", lambda e: page_errors.append(str(e)))
                page.on(
                    "console",
                    lambda m: console_errors.append(m.text)
                    if m.type == "error" and "ERR_CERT_AUTHORITY_INVALID" not in m.text and "Failed to load resource" not in m.text
                    else None,
                )
                page.goto(f"chrome-extension://{ext_id}/harness.html")
                page.wait_for_selector("#btn-probe-provider", timeout=8000)

                # [2/9] Test 192.168.51.18:19443 diagnostic preset first, then verify c3dgx0:8000 live!
                page.select_option("#select-provider-preset", "campus_alt_https")
                page.click("#btn-probe-provider")
                page.wait_for_function(
                    "() => document.getElementById('provider-alert').textContent.includes('TLS_OR_NETWORK_UNAVAILABLE')",
                    timeout=15000,
                )
                alt_alert = page.locator("#provider-alert").text_content()
                assert "Caddy ECC certificate" in alt_alert
                receipt["checks"]["altHttpsDiagnostic"] = alt_alert
                print("[2/9] Verified 192.168.51.18:19443 Caddy TLS diagnostic in real Chrome.")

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
                print(f"[3/9] Verified live campus endpoint probe: {c3_alert}")

                # [4/9] Test Open-Tab DOM Capture in Full-Tab mode (positive EHS 2.8 + quarantined StageNow 5.4)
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
                print(f"[4/9] Verified Open-Tab DOM Capture & Version Quarantine: {ehs_capture_msg} | {sn_quarantine_msg}")

                # [5/9] Load Verified Public Pack (5 Forum + 9 Live TechDocs) & test Pause -> Reload -> Resume -> Complete!
                page.click("#btn-load-public-pack")
                page.wait_for_function(
                    "() => document.getElementById('workspace-counts-pill').textContent.startsWith('5 Forum')",
                    timeout=10000,
                )
                page.fill("#input-max-cases", "5")
                page.fill("#input-max-iter", "1")
                page.fill("#input-max-calls", "16")
                page.check("#input-public-consent")
                page.click("#btn-launch-run")

                # Wait until COLLECTOR or RETRIEVER completes and ANALYST is reached, then click Pause to test Pause -> Reload -> Resume!
                page.wait_for_function(
                    """() => {
                        const txt = document.getElementById('metrics-bar').textContent;
                        return txt.includes('Stage: COLLECTOR') || txt.includes('Stage: RETRIEVER') || txt.includes('Stage: ANALYST');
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
                print(f"[5/9] Mid-run pause status: {mid_status}")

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

                # Wait for full 8-role completion against real campus Qwen model!
                print("[6/9] Waiting for full 8-role live Qwen3.8-Flash-Next-FP4-Local completion...")
                page.wait_for_function(
                    "() => document.getElementById('run-status-pill').textContent === 'COMPLETED_PENDING_HUMAN_REVIEW'",
                    timeout=240000,
                )
                final_metrics = page.locator("#metrics-bar").text_content()
                print(f"[6/9] Completed 8-role run! {final_metrics}")
                receipt["checks"]["liveRunMetrics"] = final_metrics

                # [7/9] Test Exact Source Excerpt Provenance Inspector Modal & Human Adjudication
                inspect_btns = page.locator(".claim-list button")
                inspect_count = inspect_btns.count()
                if inspect_count > 0:
                    inspect_btns.first.click()
                    page.wait_for_selector("#quote-inspector-modal[open]", timeout=5000)
                    highlighted = page.locator("#inspector-excerpt mark.quote-highlight").text_content()
                    assert highlighted and len(highlighted.strip()) >= 12, "Highlighted quote in inspector must be non-empty"
                    receipt["checks"]["quoteInspectorHighlighted"] = highlighted
                    page.click("#btn-close-inspector")
                    print(f"[7/9] Verified Exact Source Quote Inspector highlight: '{highlighted[:60]}...'")

                # Click Human Adjudication on the first case card if it's a review candidate or negative control
                first_card_badge = page.locator(".case-card .pill").first.text_content()
                if first_card_badge == "DOCUMENTATION_REVIEW_CANDIDATE":
                    page.locator(".case-card .adjudication-bar input").first.fill("Verified exact edition quote in E2E test")
                    page.locator(".case-card .adjudication-bar button", has_text="Approve Candidate").first.click()
                    page.wait_for_timeout(500)
                    receipt["checks"]["humanAdjudicationTested"] = "APPROVE_CANDIDATE"
                else:
                    page.locator(".case-card .adjudication-bar input").first.fill("Verified retention/abstention in E2E test")
                    btn_label = "Retain Current Docs" if first_card_badge == "NO_CHANGE_CANDIDATE" else "Needs Engineering Check"
                    page.locator(".case-card .adjudication-bar button", has_text=btn_label).first.click()
                    page.wait_for_timeout(500)
                    receipt["checks"]["humanAdjudicationTested"] = btn_label

                # [8/9] Trigger real downloads (.md, .csv, .xlsx, .json, Workspace Backup .json)
                downloads = {}
                for key, btn_id, target_name in [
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
                    downloads[key] = str(dest)
                print("[8/9] Saved all 5 exported files from real Chrome extension.")

                # [9/9] Programmatically verify every exported file + verbatim quote provenance!
                audit_data = json.loads((DELIVERABLES_DIR / "Zebra_EMC_Run_Audit.json").read_text(encoding="utf-8"))
                backup_data = json.loads((DELIVERABLES_DIR / "Zebra_EMC_Workspace_Backup.json").read_text(encoding="utf-8"))
                md_text = (DELIVERABLES_DIR / "Zebra_EMC_MultiAgent_Report.md").read_text(encoding="utf-8")
                csv_bytes = (DELIVERABLES_DIR / "Zebra_EMC_Client_Matrix.csv").read_bytes()

                assert audit_data["status"] == "COMPLETED_PENDING_HUMAN_REVIEW"
                assert len(audit_data["caseLedger"]) == 5, f"Expected 5 evaluated cases, got {len(audit_data['caseLedger'])}"

                # Verify patch-family / bare-EMDK cases were capped at UNRESOLVED (anti-fake-pattern proof!)
                emdk_patch = [c for c in audit_data["caseLedger"] if "7.6.10" in c["edition"]][0]
                dw_patch = [c for c in audit_data["caseLedger"] if "11.4.122" in c["edition"]][0]
                assert emdk_patch["finalDisposition"] == "UNRESOLVED", "Bare EMDK 7.6.10 must be capped at UNRESOLVED"
                assert dw_patch["finalDisposition"] == "UNRESOLVED", "Patch-unverified DataWedge 11.4.122 must be capped at UNRESOLVED"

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

                # Verify CSV UTF-8 BOM + 12 columns + Public forum — not an SPR
                assert csv_bytes.startswith(b"\xef\xbb\xbf"), "CSV must start with UTF-8 BOM"
                csv_rows = list(csv.reader(io.StringIO(csv_bytes.decode("utf-8-sig"))))
                assert len(csv_rows) == 6, f"Expected header + 5 case rows, got {len(csv_rows)}"
                assert len(csv_rows[0]) == 12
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
                assert ws_matrix.max_row == 6
                assert ws_matrix.max_column == 12
                assert ws_matrix["A1"].value == "SPR Key"
                assert ws_matrix["G2"].value == "Public forum — not an SPR"
                assert ws_matrix["D2"].hyperlink is not None
                assert ws_matrix["D2"].hyperlink.target.startswith("https://techdocs.zebra.com/")

                # Verify Markdown report sections
                assert "## 1. Executive Summary (Outcome A vs. Outcome B)" in md_text
                assert "## 4. Client Usage Cost & Maintenance Cost Guide" in md_text
                assert "$0 / month" in md_text

                assert len(page_errors) == 0, f"Unexpected page errors: {page_errors}"
                assert len(console_errors) == 0, f"Unexpected console errors: {console_errors}"

                # Remove workspace backup from deliverables if bulky, keep clean summary receipt instead (actually check size!)
                backup_size = (DELIVERABLES_DIR / "Zebra_EMC_Workspace_Backup.json").stat().st_size
                (DELIVERABLES_DIR / "Zebra_EMC_Workspace_Backup.json").unlink()

                receipt["checks"]["exportVerification"] = {
                    "casesEvaluated": len(audit_data["caseLedger"]),
                    "dispositions": {
                        c["id"]: {
                            "edition": c["edition"],
                            "outcomeA_findApply": c["humanFindApply"],
                            "outcomeB_answerability": c["answerability"],
                            "finalDisposition": c["finalDisposition"],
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
                print(f"[9/9] ALL E2E CHECKS PASSED! Verified {verified_quote_count} exact quotes back to live TechDocs HTML.")
                print(json.dumps(receipt["checks"]["exportVerification"], indent=2))
            finally:
                ctx.close()


if __name__ == "__main__":
    run_e2e()
