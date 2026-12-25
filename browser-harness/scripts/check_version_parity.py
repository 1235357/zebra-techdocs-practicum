"""
Repository-wide version parity gate for TechDocs Research Harness Studio.

Verifies exact release version markers across live extension code, packaging scripts,
committed CWS & Firefox archives, SHA256SUMS, portal HTML, and documentation, while
rejecting stray retired release strings outside the explicit §2.5 E.3 historical
provenance allowlist.
"""

import argparse
import hashlib
import json
import pathlib
import re
import sys
import zipfile

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
BINARY_SUFFIXES = {
    ".png", ".jpg", ".jpeg", ".webp", ".ico", ".pdf", ".xlsx", ".zip", ".mp4", ".woff", ".woff2",
}
SKIP_DIRS = {".git", "__pycache__", ".pytest_cache", "node_modules"}

# Immutable historical provenance records exempt from retired-version scan (§2.5 E.3)
EXEMPT_EXACT_PATHS = {
    "CHANGELOG.md",
    "browser-harness/DESIGN.md",
    "browser-harness/deliverables/Zebra_EMC_Run_Audit.json",
    "browser-harness/deliverables/e2e_acceptance_receipt.json",
    "browser-harness/deliverables/Zebra_EMC_Client_Matrix.csv",
    "browser-harness/extension/swarm/swarm-recorded-run.mjs",
    "research-platform/frontend/document-reader/corpus-v2.json",
    "research-platform/frontend/document-reader/corpus-v2-summary.json",
    "research-platform/frontend/document-reader/prospective-harness-matrix.csv",
    "research-platform/scripts/build_corpus_v2.py",
    "research-platform/scripts/build_exec_brief_pdf.py",
}
EXEMPT_PREFIXES = (
    "browser-harness/docs/",
    "research-platform/tests/",
)
FENCED_RECEIPT_PATHS = {
    "README.md",
    "browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md",
}
FENCE_RE = re.compile(
    r"<!--\s*historical-cws-receipt:start\s*-->([\s\S]*?)<!--\s*historical-cws-receipt:end\s*-->"
)


HISTORICAL_SPEC_LINK_RE = re.compile(
    r"docs/DESIGN-v0\.(?:5[5-9]|6[012345])\.0-[A-Z0-9-]+\.md"
)


def strip_fenced_historical_receipts(rel: str, text: str, errors: list[str]) -> str:
    """Remove explicitly fenced 2026-12-07 historical CWS receipt blocks after verifying fence labels."""
    text = HISTORICAL_SPEC_LINK_RE.sub("docs/DESIGN-HISTORICAL.md", text)
    if rel not in FENCED_RECEIPT_PATHS:
        return text

    def _check_block(match: re.Match) -> str:
        body = match.group(1)
        if "Historical v0.56.0 Submission Receipt (2026-12-07)" not in body:
            errors.append(
                f"{rel}: fenced historical receipt block is missing required label "
                "'Historical v0.56.0 Submission Receipt (2026-12-07)'."
            )
            return match.group(0)
        return ""

    return FENCE_RE.sub(_check_block, text)


def check_version_parity(expected: str) -> list[str]:
    errors: list[str] = []
    parts = expected.split(".")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        return [f"Invalid --expected semantic version: {expected!r}"]
    minor_series = f"v{parts[0]}.{parts[1]}.x"
    v_expected = f"v{expected}"

    # 1. Manifest exact version
    manifest_path = REPO_ROOT / "browser-harness/extension/manifest.json"
    if not manifest_path.is_file():
        errors.append("Missing browser-harness/extension/manifest.json")
    else:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest.get("version") != expected:
            errors.append(f"browser-harness/extension/manifest.json version={manifest.get('version')!r} != {expected!r}")

    # 2. Required expected-version markers across live files
    required_markers: list[tuple[str, list[str]]] = [
        ("browser-harness/extension/harness.html", [v_expected]),
        ("browser-harness/extension/console.css", [v_expected]),
        ("browser-harness/extension/console-ui.mjs", [expected]),
        ("browser-harness/scripts/build_cws_release.py", [f'VERSION = "{expected}"']),
        ("browser-harness/scripts/build_final_vercel_portal.py", [v_expected]),
        ("research-platform/frontend/document-reader/index.html", [v_expected]),
        ("README.md", [v_expected]),
        ("STATUS.md", [v_expected]),
        ("SECURITY.md", [minor_series, v_expected]),
        (".github/ISSUE_TEMPLATE/bug_report.yml", [v_expected]),
        ("CHANGELOG.md", [f"## [{expected}]"]),
        ("browser-harness/README.md", [v_expected]),
        ("browser-harness/LOAD-UNPACKED.md", [v_expected]),
        ("browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md", [v_expected]),
        ("browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md", [v_expected]),
        ("docs/assets/hero-banner-dark.svg", [v_expected]),
        ("docs/assets/hero-banner-light.svg", [v_expected]),
    ]
    for rel, needles in required_markers:
        p = REPO_ROOT / rel
        if not p.is_file():
            errors.append(f"Missing required version-parity file: {rel}")
            continue
        content = p.read_text(encoding="utf-8")
        for needle in needles:
            if needle not in content:
                errors.append(f"{rel}: missing expected version marker {needle!r}")

    # 3. CWS & Firefox ZIP archives + SHA256SUMS + zero stale archives
    cws_dir = REPO_ROOT / "browser-harness/cws-release"
    cws_zip_name = f"techdocs-research-harness-{v_expected}-cws.zip"
    ff_zip_name = f"techdocs-research-harness-{v_expected}-firefox.zip"
    cws_zip = cws_dir / cws_zip_name
    ff_zip = cws_dir / ff_zip_name
    sums_path = cws_dir / "SHA256SUMS"

    if cws_dir.is_dir():
        for z in sorted(cws_dir.glob("*.zip")):
            if z.name not in (cws_zip_name, ff_zip_name):
                errors.append(f"Stale/unexpected release archive present: browser-harness/cws-release/{z.name}")

    for label, zpath in (("CWS Pure", cws_zip), ("Firefox MV3", ff_zip)):
        if not zpath.is_file():
            errors.append(f"Missing {label} archive: browser-harness/cws-release/{zpath.name}")
            continue
        try:
            with zipfile.ZipFile(zpath, "r") as zf:
                inner_manifest = json.loads(zf.read("manifest.json"))
                if inner_manifest.get("version") != expected:
                    errors.append(
                        f"{zpath.name}: internal manifest.json version={inner_manifest.get('version')!r} != {expected!r}"
                    )
        except Exception as exc:
            errors.append(f"Failed reading {zpath.name}: {exc}")

    if not sums_path.is_file():
        errors.append("Missing browser-harness/cws-release/SHA256SUMS")
    elif cws_zip.is_file() and ff_zip.is_file():
        expected_lines = sorted([
            f"{hashlib.sha256(cws_zip.read_bytes()).hexdigest()}  {cws_zip_name}",
            f"{hashlib.sha256(ff_zip.read_bytes()).hexdigest()}  {ff_zip_name}",
        ])
        actual_lines = sorted([ln.strip() for ln in sums_path.read_text(encoding="utf-8").splitlines() if ln.strip()])
        if actual_lines != expected_lines:
            errors.append(
                f"SHA256SUMS mismatch: expected {expected_lines!r}, got {actual_lines!r}"
            )

    # 4. Scan repository for retired 0.55.0 - 0.65.0 (and .x) strings outside allowlist
    retired_pat = re.compile(r"(?<![0-9.])v?0\.(?:5[5-9]|6[012345])\.(?:0|x)(?![0-9])")
    for p in sorted(REPO_ROOT.rglob("*")):
        if not p.is_file():
            continue
        if any(part in SKIP_DIRS for part in p.parts):
            continue
        if p.suffix.lower() in BINARY_SUFFIXES:
            continue
        rel = p.relative_to(REPO_ROOT).as_posix()
        if rel in EXEMPT_EXACT_PATHS or any(rel.startswith(pref) for pref in EXEMPT_PREFIXES):
            continue
        if rel == "browser-harness/scripts/check_version_parity.py":
            continue
        try:
            raw_text = p.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        filtered = strip_fenced_historical_receipts(rel, raw_text, errors)
        for lineno, line in enumerate(filtered.splitlines(), 1):
            m = retired_pat.search(line)
            if m:
                errors.append(f"Retired version string {m.group(0)!r} found in {rel}:{lineno}: {line.strip()[:100]}")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify repository-wide TechDocs Research Harness version parity.")
    parser.add_argument("--expected", default="1.0.0", help="Expected semantic version (default: 1.0.0).")
    args = parser.parse_args()

    errors = check_version_parity(args.expected)
    if errors:
        print(f"FAIL: version parity check for {args.expected} found {len(errors)} issue(s):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"OK: version parity holds at {args.expected} across all code, packages, portal, and docs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
