# Changelog

All notable changes to **TechDocs Research Harness & Zebra EMC TechDocs Practicum** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and extension releases follow [Semantic Versioning](https://semver.org/).

---

## [0.56.0] — 2026-12-07

### Added
- **Deterministic Chrome Web Store Pure Packager (`--cws-pure`)**: `browser-harness/scripts/build_cws_release.py` now builds a byte-for-byte reproducible 35-file HTTPS-only archive (`techdocs-research-harness-v0.56.0-cws.zip`, `148.4 KB`) with zero wildcard hosts, zero private IPs, zero `http://`, and verified `SHA256SUMS`.
- **Automated CWS Pure Compliance Test (`cws-pure.test.mjs`) & CI Guard**: Added byte-determinism, zero-wildcard manifest, `node --check`, and dev-host leak tests wired into `.github/workflows/browser-harness-tests.yml`.
- **Chrome Web Store Submission (`fkjggallnfglobmgnmcjhhpbabpcdnbp`)**: Submitted `TechDocs Research Harness · Multi-Agent Audit` (`v0.56.0`) with custom `16/32/48/128` icons, `440×280` & `1400×560` promo tiles, 5× `1280×800` 24-bit RGB screenshots, and live HTTPS Privacy Policy (`Pending review`, auto-publish enabled).
- **Plain-English 4-Tab Executive Report Portal & 4-Page PDF**: Redesigned `https://zebra-techdocs-practicum.vercel.app/` and `Zebra_Final_Findings_20261207.pdf` into an immediately readable 4-tab layout (`Executive Findings & 4 Writer Checks`, `9 Quick-Win Live TechDocs Page Fixes`, `All 54 Forum Cases & Diffs`, and `Optional Browser Tool, Cost & Demo`).
- **Human-Verified Live TechDocs Audit & Version-Banner Parser Fix**: Verified 9 live `techdocs.zebra.com` quick-win pages with verbatim quotes (`StageNow 5.4/3.2`, `Enterprise Browser 3.3`, `DataWedge 15.0` API family, and `EMDK for Android 3.1` banner mismatch) and fixed `version-label-audit.mjs` to recognize `<header>`/`<nav>` product dropdown buttons, `EMDK For MAUI/Xamarin` / `Zebra EHS` aliases, and stop before `Version History` sections.
- **World-Class GitHub Showcase**: Added dark/light-adaptive vector SVG hero banners, visual product tour, Mermaid 9-role architecture graph, `LICENSE`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `PRIVACY.md`, `.editorconfig`, and GitHub Issue/PR templates.

### Changed
- **Strict Single-Host CWS Allowlist**: Removed `*.northwestern.edu` wildcard from the CWS Pure manifest so `optional_host_permissions` permits strictly 4 exact HTTPS origins (`techdocs.zebra.com`, `developer.zebra.com`, `generativelanguage.googleapis.com`, `api.openai.com`).
- **Client-Aligned Naming**: Renamed public CSV/table Column A to `Case Ref ID (Public Forum)` (never mislabeling public forum posts as internal `SPR Key`).

---

## [0.55.0] — 2026-12-07

### Added
- **Zero-URL Autonomous TechDocs Scout (`techdocs-scout.mjs`, `zebra-egm-techdocs-scout@2.1.0`)**: Automatically derives exact-edition `techdocs.zebra.com` hubs (`/guide/`, `/api/`, `/csp/`, `/mx/`, `/faq/`, `/samples/`), ranks leaf guides by technical tokens, and quarantines edition-label mismatches from zero manual URLs.
- **Google Gemini & OpenAI HTTPS BYOK Presets**: Built-in OpenAI-compatible Gemini (`generativelanguage.googleapis.com/v1beta/openai`) and OpenAI (`api.openai.com/v1`) presets with RAM-only `chrome.storage.session` keys.
- **Outcome A/B Pure-SVG Analytics & Outcome B Copyable Reply Drafts**: Interactive 9-role SVG topology with live telemetry drawer, two zero-CDN SVG charts, Goldfish vs. Analyst provenance chips, and Exact Source Quote Provenance Inspector modal.

### Fixed
- Eliminated `380px` Chrome Side Panel horizontal overflow (`minmax(0, 1fr)` + isolated `.topology-svg-wrap` scrolling).
- Raised primary `Launch` CTA and 9-role topology above the fold on `1280×800` / `1460×940` viewports.
- Expanded Zero-URL Scout per-case fetch budget so all 4 zero-URL forum topics complete discovery without starvation.

---

## [0.54.0] — 2026-12-06

### Added
- Initial 8-role browser-native Elephant & Goldfish Method (EGM) multi-agent orchestrator (`agent-orchestrator.mjs`) with crash-safe IndexedDB Pause/Reload/Resume checkpoints, stateless cold `Goldfish Reviewer`, deterministic `>=16`-char verbatim quote offset verification, client-side PII redaction, and Markdown / 12-col CSV / 3-sheet OOXML `.xlsx` / Audit JSON exporters.

---

## [0.53.0] — 2026-11-30

### Added
- Integrated 54-case retrospective public Zebra developer forum inventory, 40+ interactive side-by-side TechDocs diff pages, preliminary Nov 30 findings PDF, and classic browser review workspace (`classic-harness.html`, `143` compatibility tests).
