# Zebra TechDocs Assistant v0.61.0 — Phase 1 Concepts Brief (Internal Context Dump)

> **INTERNAL ELEPHANT CONTINUITY BRIEF (`CONCEPTS-v0.61.0.md`)**
> Per the Elephant-Goldfish Cold-Read Acceptance Protocol, this internal continuity brief captures cross-source audit evidence, fresh `v0.60.0` SHA-256 baseline hashes, and Wave 2 release continuity constraints for the Elephant coordinator and implementers. It is **strictly excluded from Phase 3 Goldfish cold-review packets** and is **never referenced inside `DESIGN-v0.61.0-REAL-ACCURACY-AND-INTERACTIVE-WORKBENCH.md`**.

## 1. Evidence Summary Driving v0.61.0 (from `#145` & `#150`)

1. **Real-World Accuracy Breakdown in `v0.60.0` (`#150`, `qa-live-v61`)**:
   - The built-in 6-case Showcase (`showcase-run.mjs`) rendered cleanly, yet on **real Zebra Developer Forum threads and live `techdocs.zebra.com` HTML pages** using live `c3dgx0` (`nvidia/Qwen3.8-Flash-Next-FP4-Local`, 10 real threads, 14 live TechDocs pages, `295.02s`, `15/28` LLM calls, `78,247` tokens), `v0.60.0` produced **`0` `DOCUMENTATION_REVIEW_CANDIDATE`, `0` patterns, `0` revision drafts, `2` `NO_CHANGE_CANDIDATE`, and `6` `UNRESOLVED`**, including **1 dangerous false negative** (`ADHOC-real-dw-getstatus` / `GET_SCANNER_STATUS` marked `Docs Already Clear` despite live HTML literally reading `"Returns a String of the name of the active DataWedge Profile"`).
   - **691-HTML `doc-linter.mjs` benchmark** (`Zebra_TechDocs_Backup_2026-10-26/raw/`): **`4` flagged files / `4` findings (`0.58%` hit rate)** — 100% precision on the 4 hits, tiny recall. Rules 1 & 4 were effectively fingerprints for the showcase bugs (`GET_CONFIG_RESULT` / `Target URI`). Missed `stagenow/5-4/csp/file/` (archive redirect stub), `datawedge/15-0/guide/api/getscannerstatus/` (copy-pasted return prose), `datawedge/latest/guide/api/setignoredisabledprofiles/` (newly uncovered second instance of the exact same copy-pasted `"active DataWedge Profile"` sentence in the 691 archive!), `datawedge/15-0/guide/api/getdatawedgestatus/` (`as a string extra` vs `EXTRA TYPE : Bundle` vs `getStringExtra`), and `datawedge/latest/guide/api/getprofileslist/` (`EXTRA TYPE [String]` vs `getStringArrayExtra`).
   - **21.4% False Official-Doc Quarantine (`3/14`)**: `stagenow/5-14/csp/file/` (`283,331B`), `enterprise-browser/3-3/api/re2x/buttonbar/buttonbar1/` (`23,130B`), and `ehs/2-8/guide/settings/` (`101,609B`) all passed `version-label-audit.mjs` via the `<button class="btn btn-default dropdown-toggle">` fallback, then were falsely quarantined as `BODY_EDITION_MARKER_MISSING` by `official-document-intake.mjs:10-14` because `captureOfficialDocument()` strips `<header>`/`<nav>` unconditionally.
   - **Live Archive Redirect Nuance Verified Directly**: `stagenow/5-4/csp/file/` (`10,551B`, `173` visible body chars) is a pure archive redirect stub; `enterprise-browser/1-7/api/re2x/buttonbar/buttonbar1/` (`13,532B`, `2,737` body chars) and `ehs/2-8/guide/settings/` (`101,609B`, `58,820` body chars) contain both real embedded historical HTML AND an active `<h2 id="redirecting-to-techdocs-archive-site">Redirecting to TechDocs archive site...</h2>` + `zebra-techdocs-archive.netlify.app` JS redirect script.
   - **Interactive Audit Bug — Phantom Pattern Fabrication**: Clicking the enabled `Approve Suggestion` button on `SHOW-DW-INTENT15` or `ADHOC-real-dw-getstatus` (both `NO_CHANGE_CANDIDATE`, `proposedRevisionDraft: null`) flipped `effectiveDisposition` to `DOCUMENTATION_REVIEW_CANDIDATE` with zero diff and fabricated a phantom `1 Pattern` (`Findable Steps`) node on the 3D Knowledge Map.
   - **Exact Live Root Causes Verified**:
     - `F-0874c344f323` & `F-74344283a861` `schemaValid: false`: raw Goldfish `5A_COLD_VERDICT` emitted `"humanFindApply": "STATE_TROUBLESHOOTING_VERIFICATION"` (confusing `primaryTheme` enum with `humanFindApply` enum), triggering fallback coercion.
     - `agent-orchestrator.mjs:1831`: prints `"Analyst (INSUFFICIENT) and stateless Goldfish (INSUFFICIENT) diverged"` when both roles agreed on `INSUFFICIENT`.
     - `ADHOC-real-dw-getstatus`: `selectIntentSections` passed all 4 candidate docs together; `registerfornotification/#returnvalues` beat `getscannerstatus/#returnvalues` (`+20` exact heading match), filling `E1..E8` without `getscannerstatus/#returnvalues`.
     - `ADHOC-real-eb-btnbar1`: after `buttonbar1` was quarantined, `routeAuthorCases` fell back to `featuredemo` with no relevance threshold (`topicScore >= 1`).
     - `emdk-for-android/13-0/guide/basicscanning/`: returns HTTP `404` live today.
     - `emdk-for-xamarin/{6..11}-0/` links to `/4-0/guide/about` are legitimate Android 7.x EOL references (`"Support terminated: ... please use EMDK for Xamarin 4.0"`), confirming `stale-older-edition-link` needs context-sentence exclusion.
     - `272` of `691` archived pages are `/latest/` pages linking to same-product `/latest/`; `51` link cross-product `/latest/`. Naive removal of `if (urlEdition)` on Rule 3 would spam 272 false positives.

2. **UX, Ergonomics & Client Alignment Gaps (`#145`, `ux-audit-v61`)**:
   - **Craft Lessons Adapted (not cloned)**: `Agent Continue v6.1.0` instant popup → `↗` full-tab handoff, sticky action/progress bar, progressive `<details>` disclosure; `showcase/sky.js` `.is-theater` maximize with `Esc` focus return, `dblclick` zoom-to-focus, viewport-clamped hover preview card.
   - **Explicitly Rejected**: fixed `650×585` locked canvas, countdown/auto-send/auto-approve chrome, decorative orbital physics/auto-tour chrome.
   - **Client Transcript Priorities (`10-14`, `11-13`, `11-20`, `11-30`, `12-04`)**: separate pre-post doc quality (Outcome A) from cited post-post replies (Outcome B); restraint ("no change warranted" / "not enough evidence"); human + engineering verification always required; plain digestible results without AI jargon; readable text (Kathy flagged small text on `11-13` 31:00); zero-DB, `$0/mo`, corporate-IT-friendly exports; strict mobile-computers-and-tablets scope.
   - **Benchmark Workflow Patterns**: Kapa.ai (interactive Pattern triage rows), Intercom Fin (drawer/modal with red/green inline word diff), Promptless.ai (PR-style Draft → Approved/Kept Unchanged/Undo loop), Vale/Swimm (instant zero-key deterministic checks), Linear/VS Code (focusable `role="separator"` splitters, search/facets/sort, density + font scale).

## 2. Fresh `v0.60.0` SHA-256 Baseline (Computed 2026-12-23)

All hashes computed live via `Get-FileHash -Algorithm SHA256` against the clean `zebra-techdocs-practicum-handoff` working tree (`git status --short` empty):

| SHA-256 | File |
|---|---|
| `dffe6e943c9e0b8e55bddf02739194de78f8af8c80350d5269c280fad7bd3205` | `browser-harness/cws-release/techdocs-research-harness-v0.60.0-cws.zip` |
| `6c967ba000c4d0600790c9a64788e33c0140b999c501478b93c4dd09a896bde1` | `browser-harness/cws-release/techdocs-research-harness-v0.60.0-firefox.zip` |
| `fe2c853be24d200aee8318ccaefeac0a8aaab2606eb61fb648219cb9dc6a85d7` | `browser-harness/extension/manifest.json` |
| `a5fba328b1599f74b1d404b0b8ad86edc11ab5733469827b867858ac44902234` | `browser-harness/extension/doc-linter.mjs` |
| `87bc19b58f352a5131b7f09960b219c08f72aa8453bdcca9a7309e042b274992` | `browser-harness/extension/version-label-audit.mjs` |
| `09c83bb65e15f961ea3e0653c8d402c5159870efbae4ca51a8b918beb84210dc` | `browser-harness/extension/official-document-intake.mjs` |
| `26852e0cdd7b2d30ef8c7687a3b77a3f771c2ae7a5ddb7896916c5b21cade454` | `browser-harness/extension/intent-section-selection.mjs` |
| `6319fdc1ae6df2a019df2df452df9dcf6566dbd6680cf3f244013d7a1724601b` | `browser-harness/extension/forum-author-intake.mjs` |
| `8fa2070c0c8db0181be5aec6432ecdbcf54d54d233c7364aa99770538dbce0b4` | `browser-harness/extension/forum-case-route.mjs` |
| `43fbe8fa27e8be7637208088db90a80d00394c2e4580557303ffc5610a03103a` | `browser-harness/extension/agent-orchestrator.mjs` |
| `1f08c43c98d10c762a35fbe22672fb8e9ccbbc71102b797c11d5d9742c9b31ed` | `browser-harness/extension/domain-skills.mjs` |
| `abd498e3a95d2cad09e697ccb329fde5b43ccfbc9badd61b4836e3b4e1979df8` | `browser-harness/extension/console-ui.mjs` |
| `7d49ea09f0308a9b64d822e8429ebe1ca25aa710741515a3fdd2f8a817d35100` | `browser-harness/extension/console.css` |
| `1ca1105a1139467d4f9c5cf3536a86052c0ec51b55eee535580b5564b2521e3f` | `browser-harness/extension/harness.html` |
| `6eef41f796fdfb24008195166dcc13ea0c422e5b05c84f77d5a8c37874d2d02b` | `browser-harness/extension/universe-canvas.mjs` |
| `4571dbf694bdca356edc51e1a9398ae92de587df1ac65121d719246438f93ba8` | `browser-harness/extension/universe-model.mjs` |
| `12d3313c21aab4dcc4fde8ed032be362e4b4ccb32bb277c565604aa64445a027` | `browser-harness/extension/showcase-run.mjs` |
| `d2e7a80e7f7eba2aa5bbde744b88f7816ced8bd5d76c13a3b72041c4e9f7333c` | `browser-harness/extension/background.js` |

## 3. Scope Boundary & Cross-Version Release Continuity

- **`research-platform/**` Historical Files Stay Frozen**: `v0.61.0` does **NOT** modify historical 54-case reports, PDFs, XLSX/CSV exports, or `research-platform/frontend/document-reader/` snapshots. The only `research-platform/**` files touched during Wave 2 release parity are:
  1. `research-platform/frontend/document-reader/index.html` (Tab 4 extension showcase/version marker `v0.60.0` → `v0.61.0` only).
  2. `research-platform/REVIEW_MANIFEST.json` (raw-byte refresh matching changed files and Git blob SHA-1 chain).
  3. `research-platform/tests/test_ehs_lifecycle.py` (append `HARNESS_V061_TRANSITIONS_20261224`, `HARNESS_V061_REMOVALS_20261224`, `HARNESS_V061_ADDITIONS_20261224`, leaving `HARNESS_V059_*` and `HARNESS_V060_*` 100% immutable!).
- **`check_version_parity.py` Retired-Version Regex Reminder**: When bumping `check_version_parity.py` to default `0.61.0`, extend `retired_pat` from `r"(?<![0-9.])v?0\.5[56789]\.(?:0|x)(?![0-9])"` to also catch `0.60.(?:0|x)` outside the allowlist, and update `EXEMPT_EXACT_PATHS` only if an immutable historical record requires it.
- **Wave 2 `HARNESS_V061_ADDITIONS_20261224` Checklist**: Remember to include `browser-harness/docs/CONCEPTS-v0.61.0.md`, `browser-harness/docs/DESIGN-v0.61.0-REAL-ACCURACY-AND-INTERACTIVE-WORKBENCH.md`, any `CODE-LEDGER`/`DESIGN-LEDGER` JSONs, `popup.html`, `popup.js`, `popup.css`, `tests/core-accuracy-v61.test.mjs`, `tests/studio-ui-v61.test.mjs`, and both `v0.61.0` ZIPs; list both deleted `v0.60.0` ZIPs in `HARNESS_V061_REMOVALS_20261224`.
- **Cross-Repo Packaging Reminder**: If Wave 2 also mirrors `v0.61.0` to `zebra-public-site-archive` or `zebra-techdocs-research-harness`, wait for explicit coordinator scope confirmation before touching companion repos.
