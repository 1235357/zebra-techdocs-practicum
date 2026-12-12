"""Fresh-profile, no-credential browser smoke check for the customer example.

Builds the current source in a temporary directory, not the committed store archive.
No live forum, model, campus endpoint or device call. No optional host grants.
"""
import hashlib
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

from playwright.sync_api import expect, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
FORUM = "https://developer.zebra.com/thread/32127"


def run():
    with tempfile.TemporaryDirectory(prefix="zebra-customer-smoke-") as tmp:
        work = pathlib.Path(tmp)
        result = subprocess.check_output(
            [sys.executable, str(ROOT / "browser-harness/scripts/build_cws_release.py"),
             "--cws-pure", "--output-dir", str(work / "build")],
            cwd=ROOT, text=True,
        )
        archive = pathlib.Path(result.strip().splitlines()[-1])
        extension = work / "extension"
        with zipfile.ZipFile(archive) as zf:
            assert zf.testzip() is None
            zf.extractall(extension)
        with sync_playwright() as p:
            ctx = p.chromium.launch_persistent_context(
                str(work / "profile"),
                headless=False,
                accept_downloads=True,
                viewport={"width": 380, "height": 820},
                args=[
                    f"--disable-extensions-except={extension}",
                    f"--load-extension={extension}",
                    "--no-first-run",
                    "--no-default-browser-check",
                ],
            )
            try:
                external_attempts = []
                errors = []

                def block_external(route):
                    external_attempts.append(route.request.url)
                    route.abort()

                ctx.route(re.compile(r"^https?://"), block_external)
                sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event(
                    "serviceworker", timeout=20000)
                ext_id = sw.url.split("/")[2]
                page = ctx.new_page()
                page.on("pageerror", lambda err: errors.append(str(err)))
                page.goto(f"chrome-extension://{ext_id}/harness.html")
                expect(page.locator("#btn-download-example")).to_be_enabled(timeout=10000)
                expect(page.locator("#input-api-key")).to_have_value("")
                expect(page.locator("#btn-launch-run")).to_be_disabled()
                expect(page.locator("#recorded-example")).not_to_have_attribute("open", "")
                page.locator("#recorded-example > summary").click()
                sample = page.locator("#recorded-example-content")
                expect(sample).to_contain_text("Recorded public case replay")
                expect(sample).to_contain_text("partially supported")
                expect(sample).to_contain_text("provisionally retain")
                expect(sample.locator(f'a[href="{FORUM}"]')).to_be_visible()
                citations = sample.get_by_role("link", name="Official TechDocs excerpt")
                expect(citations).to_have_count(3)
                urls = [citations.nth(i).get_attribute("href") for i in range(3)]
                assert all(url.startswith("https://techdocs.zebra.com/enterprise-browser/1-4/") for url in urls)
                # Verify actionability without visiting a live external site.
                citations.first.click(trial=True)
                with page.expect_download(timeout=10000) as download:
                    page.locator("#btn-download-example").click()
                saved = work / "recorded-example.html"
                download.value.save_as(saved)
                assert saved.stat().st_size > 0
                expect(page.locator("#example-status")).to_contain_text("Recorded example prepared")
                expect(page.locator("#run-status-pill")).to_have_text("Idle")
                expect(page.locator("#provider-alert")).not_to_contain_text("Initialization error")
                # Open the exact download in a separate browser with no extension.
                recipient = p.chromium.launch(headless=True)
                try:
                    recipient_ctx = recipient.new_context(
                        viewport={"width": 380, "height": 820})
                    recipient_ctx.route(re.compile(r"^https?://"), block_external)
                    report = recipient_ctx.new_page()
                    report.on("pageerror", lambda err: errors.append(str(err)))
                    report.goto(saved.as_uri())
                    expect(report.get_by_role("heading", name="Recorded example — TechDocs review")).to_be_visible()
                    expect(report.locator("main")).to_contain_text("No new model call, device test, or live document check")
                    links = report.get_by_role("link", name="Official TechDocs excerpt")
                    expect(links).to_have_count(3)
                    assert [links.nth(i).get_attribute("href") for i in range(3)] == urls
                    expect(report.get_by_role("link", name="Open original developer question")).to_have_attribute("href", FORUM)
                    assert report.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                    report.set_viewport_size({"width": 1200, "height": 900})
                    expect(report.get_by_role("heading", name="Recorded example — TechDocs review")).to_be_visible()
                    assert report.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                    assert report.locator("script").count() == 0
                finally:
                    recipient.close()
                assert not errors, errors
                assert not external_attempts, external_attempts
                # Publish only the exact bytes that passed acceptance, if requested by CI.
                output = os.environ.get("CUSTOMER_CANDIDATE_OUTPUT")
                if output:
                    out = pathlib.Path(output)
                    out.mkdir(parents=True, exist_ok=False)
                    package = out / "techdocs-customer-review-candidate.zip"
                    example = out / "recorded-example.html"
                    shutil.copyfile(archive, package)
                    shutil.copyfile(saved, example)
                    source_sha = subprocess.check_output(
                        ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
                    guide = out / "START-HERE.txt"
                    guide.write_text(
                        "TechDocs Guide — independent FORGE review candidate\n"
                        "Start by opening recorded-example.html in Chrome or Edge. "
                        "No extension, account or model key is required.\n"
                        "Optional: extract techdocs-customer-review-candidate.zip, "
                        "open chrome://extensions, enable Developer mode if your "
                        "organization permits it, and choose Load unpacked. "
                        "Select the extracted folder containing manifest.json. "
                        "Open the extension and expand the recorded example in Quick Start.\n"
                        "This package is an unpacked review candidate, not a signed "
                        "Chrome Web Store release or a production deployment. "
                        "The recorded example is not live inference or device validation. "
                        "Do not enter confidential cases or use an unapproved model endpoint.\n"
                        f"Tested source checkout: {source_sha}\n"
                        f"CI run: {os.environ.get('GITHUB_RUN_ID', 'local')}\n",
                        encoding="utf-8")
                    files = [package, example, guide]
                    (out / "SHA256SUMS").write_text(
                        "".join(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\\n"
                                for path in files).replace("\\n", "\n"), encoding="ascii")
                    assert package.read_bytes() == archive.read_bytes()
                    assert example.read_bytes() == saved.read_bytes()
                print("PASS: packaged extension, credential-free example, three actionable citation links, independent no-extension HTML readback at 380px and 1200px; no page errors or external requests.")
            finally:
                ctx.close()


if __name__ == "__main__":
    run()
