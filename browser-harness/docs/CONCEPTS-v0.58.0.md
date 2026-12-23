# TechDocs Research Harness Studio v0.58.0 — Phase 1 Concepts Brief (Internal Context Dump)

> **INTERNAL PHASE 1 CONTINUITY BRIEF (`CONCEPTS-v0.58.0.md`)**
> Per the Elephant-Goldfish Cold-Read Acceptance Protocol, this Phase 1 brief captures the internal cross-repository audit (`Agent Continue` `v5.22.0`), Zebra client meeting requirements (`11-20`, `11-30`, `12-04` with Raj & Catherine), root-cause diagnostics of real Chrome usability and GitHub Actions run `47950873553`, and working-tree inventory. This file is **excluded from Phase 3 Goldfish cold review** and is never referenced inside `DESIGN-v0.58.0-STUDIO-RESILIENCE-PARITY-AND-RELEASE.md`.

---

## 1. Real Chrome Usability & Client Transcript Synthesis (`11-20`, `11-30`, `12-04`)

1. **Broken First-Click Toolbar Action (`background.js:71–85`)**:
   - Currently `chrome.action.onClicked` invokes `capture(tab)` (`extractSelectedSection`), which throws on 99.9% of tabs when no text selection on an exact pre-approved page exists, flashing a red/gray `!` error badge on the toolbar icon every time a user clicks the extension!
   - Fix: configure `chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true })` at top-level + `onInstalled`/`onStartup`, clear stale badge text, remove `capture(tab)` from `chrome.action.onClicked` (keeping `case 'CAPTURE'` intact for `classic-harness.html` / `baseline-compat.test.mjs`), add `options_ui: { page: "harness.html", open_in_tab: true }`, add `commands` (`_execute_action` `Ctrl+Shift+Y` + `open-studio-tab` `Ctrl+Shift+H`), add `INSPECT_ACTIVE_TAB`, and extend `CAPTURE_FORUM_TAB` with optional `input.targetUrl`.
2. **Live Active-Tab Context Banner (`#active-tab-context-bar`)**:
   - Users browsing a `developer.zebra.com` forum thread/listing or `techdocs.zebra.com` page should immediately see a 1-click contextual CTA at the top of Studio (`Audit Open Forum Tab & Draft Reply`, `Discover Topic Links from Open Forum Tab`, or `Audit & Capture Open TechDocs Page`), refreshed on init, `visibilitychange`, `window.focus`, and manual `"Detect Open Tab"`.
3. **Raj Outcome 2 — Zero-URL "Quick Question / L1 Support Triage" Mode (`#quick-triage-card` + `inputs.adHocQuestions`)**:
   - From client meetings (`11-20`, `11-30`), L1 support engineers and developers often have a raw question + product + optional version without a `developer.zebra.com` URL.
   - `inputs.adHocQuestions: [{ id, title, question, product, version }]` lets users type/paste any question (or pick 1 of 3 built-in sample L1 questions) and run the full 9-role pipeline using synthetic `urn:zebra-adhoc:<id>` locators — scrubbed via locked `post-fetch-scrub`, routed to `TECHDOCS_SCOUT` live hub crawling, isolated from `normalizeForumUrl` and `ForumAuthorStore` so zero cross-run workspace pollution occurs, and rendered with `"Ad-Hoc L1 / Developer Question"` badges instead of fake external hyperlinks.
4. **Synchronous Init Listener Binding, Persistent Consent & Auto Open-Tab 403 WAF Fallback**:
   - In `console-ui.mjs:1530–1635`, static DOM listeners were registered *after* four sequential `await` calls (`loadLocalPref`, `loadProviderConfig`, `openHarnessRunStore`, `recoverInterruptedRuns`), causing early clicks on nav tabs, recipes, or consent checkboxes to be dropped or clobbered by initial hash routing.
   - Fix: bind all static listeners synchronously at the top of `initConsole()` before the first `await`, track `userNavigatedDuringInit`, persist `#input-public-consent` under `zebra_studio_public_consent_v1`, and pass `hooks.captureOpenForumByUrl(url)` into `createHarnessOrchestrator` so HTTP 403 WAF blocks on `developer.zebra.com` automatically fall back to capturing an already-open matching Chrome tab via `CAPTURE_FORUM_TAB { targetUrl }`.
5. **Catherine `12-04` Jargon-Free In-Plugin Visual Executive Report Brief**:
   - Upgrade `#editorial-preview-summary` in `Reports` to render a pure-DOM (`createElement`, zero `innerHTML`, zero inline `style`) Executive Findings Brief (4-card takeaway strip covering Outcome 2 Answerable Today, Outcome 1 Pages Needing Clarification, Docs Sufficient / Negative Controls, and Cross-Case Patterns `>=2` + `$0/month` zero-DB operating cost, plus plain-English case digest cards with 1-click `Copy Cited Reply`), moving raw Markdown `<pre id="markdown-report-preview">` inside a collapsed `<details id="details-raw-markdown">` disclosure.

---

## 2. `Agent Continue` (`v5.22.0`) Patterns & Blocker Diagnostics

1. **Background Sleep Resilience (`yieldMacrotask()` via `MessageChannel`) & `pagehide` Hygiene**:
   - `MessageChannel` (`port1`/`port2` explicitly closed on callback) avoids Chromium Intensive Wake-Up Throttling (`>=1,000 ms` on `setTimeout(0)` in background tabs), called strictly at outer stage/batch boundaries when zero IndexedDB transaction is open (`HC-05`) while holding the exclusive Web Lock (`HC-06`).
   - `window.addEventListener('pagehide', ...)` revokes tracked download blob URLs, closes open `<dialog>`, aborts UI-only listeners, and suppresses late DOM paints without mutating `IN_FLIGHT` IndexedDB LLM ledger entries (preserving `OUTCOME_UNKNOWN` crash safety).
2. **Unified Open-Tab & Collector TechDocs Quarantine (`admitOrQuarantineOfficialHtml`)**:
   - Reconciles `version-label-audit.mjs` (`<header>` fallback returning `PATH_CONTENT_VERSION_AGREE` on `stagenow/5-4/csp/file/`) with `official-document-intake.mjs` (`captureOfficialDocument` body-only check throwing `Exact edition marker not found in page content`) so both multi-label pages (`ehs/8-0/guide/about/`, `emdk-for-xamarin/8-0/guide/about/`) and missing-body-marker pages (`stagenow/5-4/csp/file/`) quarantine cleanly with `Quarantined <url>: version audit returned <state> (excluded from answer evidence).` and accurate `#workspace-counts-pill` quarantined counts.
3. **Visual & Motion Craft (`dsh-guizang-design` + `emil-design-eng` + `modern-web-guidance-src`)**:
   - Fixes `:where(button, .btn):hover:not(:disabled)` `(0,2,0)` specificity collision that turned `.rail-nav-btn[aria-current="page"]:hover` into `1.13:1` white-on-paper text; enforces WCAG 2.1 AA `>= 4.5:1` text and `>= 3.0:1` UI borders/icons across all 4 themes × Light/Dark; switches transitions to exact properties at `150ms cubic-bezier(0.23, 1, 0.32, 1)` with tactile `:active` `scale(0.98)`, `@media (hover: hover) and (pointer: fine)` guards, `prefers-reduced-motion`, `forced-colors`, Unicode `→`, `" · "` `#metrics-bar` delimiters, and `0px` horizontal overflow at `360px`, `380px`, `1280px`, and `1440px`.
4. **Release Parity & Ubuntu CI Run `47950873553` (`research-platform-tests.yml`) Fix**:
   - `.gitattributes`, `check_version_parity.py --expected 0.58.0`, `build_cws_release.py` (`--cws-pure` + `--firefox` + zero dev-token leaks + removal of stale `v0.56.0`/`v0.57.0` zips), `LOAD-UNPACKED.md`.
   - Reconciles all 7 failing modules in CI Run `47950873553` (`test_case_table.py`, `test_combined_site_candidate.py`, `test_broadcast_proposal_integration.py`, `test_method_analysis.py`, `test_android_integration.py`, `test_device_readiness.py`, `test_ehs_lifecycle.py`) via `historical_readme_20261110.md` (`fd6f7915:README.md`), `review-decisions.json` + `build_case_exports.py`, dated preservation transition layers, exact repo/platform inventory sets, and LF-exact `REVIEW_MANIFEST.json`.
