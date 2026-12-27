# Changelog

All notable changes to **TechDocs Research Harness & Zebra EMC TechDocs Practicum** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and extension releases follow [Semantic Versioning](https://semver.org/).

---

## [1.0.2] — 2026-12-26

### Fixed
- **Deliverable 2 Cold-Read & Operator Audit Fixes (`browser-harness/`):**
  - **`MAJOR #1` · Accurate 9-Rule Git Merge-Conflict Linter (`doc-linter.mjs`, `popup.js`)**: Promoted unresolved Git conflict detection to dedicated `ruleId: "git-merge-conflict-marker"` (`checksRun === 9` on HTML/URL pages, `4` on plain text). Scans rendered `<body>` **once** (eliminating raw + DOMParser double-counting), strips `<script>`, `<style>`, `<noscript>`, `<template>`, `<!-- -->`, `<pre>`, and `<code>` before scanning, and catches all conflict branch labels (`HEAD`, `main`, `Updated upstream`, variable spaces, standalone `<<<<<<<`) plus HTML-escaped `&lt;&lt;&lt;&lt;&lt;&lt;&lt;`.
  - **`MAJOR #2` · URL-Safe Display Sanitizer (`universe-model.mjs`)**: Masks `https?://` URLs before applying display jargon replacements so `/\bCSP\b/gi` never corrupts live TechDocs URLs (e.g. `/stagenow/latest/csp/file/` renders verbatim).
  - **`MAJOR #3` · Narrator Brief Outcome Bar & Theme Parity (`swarm/swarm-ui.mjs`, `swarm/swarm.css`)**: Replaced distorted `preserveAspectRatio="none"` rounded rects and mismatched pill colors with flat crisp `viewBox="0 0 1000 10"` cumulative segments inside a rounded overflow-clipped container, aligned 1:1 with semantic pills across Light, Forest Ink (Cobalt `#1d4996` vs Emerald `#155e4a`), and Dark themes (`0` inline `style=""`).
  - **`MAJOR #4` · Documentation & Replay Provenance Hygiene (`browser-harness/README.md`, `LOAD-UNPACKED.md`, `swarm/swarm-recorded-run.mjs`)**: Fixed `"4 views"` → `5`, `14-Case` → `20-Case`, popup appearance switcher wording (`Auto / Light / Dark`), canonical `Academic / Custom Server URL` + `Run Endpoint Diagnostics`, scrubbed `campus_research-gpu-node` & local model identifiers, repaired two truncated wave-5 URLs, and honestly labeled replay provenance (`20-case replay recorded on v1.0.0`).
  - **`MINOR` Polish (`universe-canvas.mjs`, `swarm/swarm-ui.mjs`, `swarm/swarm-board.mjs`, `harness-exporter.mjs`, `harness.html`, `console-ui.mjs`, `console.css`)**: Normalized `Swarm · Graph` guide URL deduplication (`18` Official Guides matching `Knowledge Map`), removed raw `#c`/`#e`/`#d`/`#v` chips, hid `Fork from #N` on Read-Only Simple View replay, scrubbed lowercase `insufficient` and `(s)` plurals, moved `#connection-check-card` directly inside `#details-custom-endpoint` under `Run Endpoint Diagnostics`, tightened 2-page PDF Brief spacing (`Audit Outcome Snapshot`, larger diff budgets, `Pending Review`, `Showing top 5 of N`, non-wrapping `· TechDocs`), prevented recorded preview from flipping Quick Start to `3/3`, shortened 380px API-key/search placeholders, aligned `Show Health Check (@monitor)`, and updated `LINT_RULES_VERSION` / `HOOK_CATALOG_VERSION` / `STUDIO_VERSION` to `1.0.2`.

---

## [1.0.1] — 2026-12-25

### Fixed
- **Operator Audit Fixes (`browser-harness/`):**
  - **`P0-1` · MV3 CSP-safe 2-Page PDF Executive Brief (`console-ui.mjs`, `console.css`, `harness-exporter.mjs`)**: Moved all print styles into `console.css` under `@media print` scoped to `:root.is-printing-brief #print-brief-host`; added `includeStyleTag: false` and defensive `<style>`/`style=` stripping before `DOMParser` so printing triggers `0` CSP errors and renders a styled exact 2-page PDF (`Page 1 of 2` / `Page 2 of 2`).
  - **`P0-2` · `Needs Engineering Check` preserves doc fixes & counts (`domain-skills.mjs`, `console-ui.mjs`, `harness-exporter.mjs`)**: Keeps `DOCUMENTATION_REVIEW_CANDIDATE` classification, `Before → After` diffs, and executive counts intact with `pendingEngCheck: true` badge (`Pending Eng Check`).
  - **`P1-1` · `popup.html` fits `380×560` without clipping (`popup.html`, `popup.css`, `popup.js`)**: Tightened card spacing with sticky footer actions so `Open Side Panel` and `↗ Full Tab` remain 100% visible on cold open.
  - **`P1-2` · `Swarm` `Simple View` prose cleanup (`swarm/swarm-ui.mjs`, `swarm/swarm-recorded-run.mjs`)**: Scrubbed `Budget used:`, `quarantined`, `caseId`, backwards `@case-6..3` ranges, `#seq` headers in Simple View, duplicate semicolon phrases, and internal coordinator prompts; updated stale nested `5 need info` summary in `swarm-recorded-run.mjs`.
  - **`P1-3` · Checkpoint `Fork` UX (`swarm/swarm-board.mjs`, `swarm/swarm-ui.mjs`)**: Preserved `(Fork from #N)` titles, computed true forked `last_post_seq` (`No posts yet` for silent members), filtered forked `evidenceSnapshots`/`executionSpans`, collapsed paused-agent bottleneck walls, suppressed stray `New` dividers on fresh forks, and added `← Back to original run`.
  - **`P1-4` · Transparent CSV/TXT URL upload (`console-ui.mjs`)**: Reports added forum/TechDocs URLs, skipped duplicates, and ignored non-Zebra links; auto-expands `#details-advanced-scope` when TechDocs URLs are imported.
  - **`P1-5` · Case-specific `Evidence Card Preview` SVGs (`swarm/swarm-ui.mjs`)**: Replaced generic placeholders with declarative case-specific SVG cards showing product/edition pill, outcome accent bar, short title, and 1-line finding excerpt.
  - **`P1-6` · Plain-English `Channels ▾` drawer (`swarm/swarm-ui.mjs`)**: Added descriptions for all 8 default channels, scrubbed `verifier-2 shard`, replaced `sub` with `members`, and replaced `Blind-protected` with `Independent review`.
  - **`P1-7` & `P1-8` · Honest Backup & Human Storage Readout (`console-ui.mjs`, `workspace-capacity.mjs`)**: Warns honestly instead of downloading an empty 427-byte JSON backup when local IndexedDB storage is empty; formats byte quotas as `KB / MB / GB`.
  - **`P1-9`, `P1-11` & `P2` Polish**: Preserves Quick Start subtitle, fixes `"1 question needs"`, highlights `quick-triage-version` (not Question) with plain-English validation copy, adds active `aria-pressed` highlight on split presets, adds one-click `Revert to AI Draft`, uses natural numeric sorting in Members/Graph with generous `Agent Network` bottom margin, exposes `Preview Recorded Swarm` on empty Swarm view, and clears non-undo toasts on resize.

---

## [1.0.0] — 2026-12-25

### Added
- **Deliverable 2 `v1.0.0` True 1:1 Swarm Parity & Competitor Features (`browser-harness/`)**:
  - **Parallel Gantt Execution Timeline (`Swarm → Overview`)**: Pure CSP-safe SVG horizontal-bar timeline backed by real `executionSpans`, displaying total wall time, slowest bottleneck highlight, lane totals, and focus/click detail card with zero inline `style=""`.
  - **Real UI Channel Manager (`Swarm → Board`)**: Collapsible `Channels ▾` drawer wired to `handleSwarmChannel` (`create`, `subscribe`, `unsubscribe`, `archive`, `list`) with topics, subscriber counts, archived badges, instant switch, and intact `#cases`/`#verify` blind guardrails.
  - **Worker & Team Controls (`⋯` menu & `Members`)**: Inline `Rename Swarm…` (`title`), `Add Worker / Pool…` (`add`, `n`, `tasks` enforcing `VERIFIER_BULK_SPAWN_FORBIDDEN`), `Switch Team Model…` (`all` / `<group>` preserving cross-origin API key refusal), `added_by` Helper Tree indentation, and always-visible `Show Watchdog (@monitor)` toggle.
  - **LangGraph-Style Checkpoint Fork (`Fork from #N`)**: Isolated checkpoint fork from any board `#seq` into a new Swarm session with `Forked from #N` origin badge, `MAX_FORK_TURNS = 24` for explicit user forks, and active Pass-1 blind verifier barrier.
  - **Canonical 5-File Export Bundle + `view.json` Narrator Brief**: Emits `view.json` (`schema: "zebra-swarm-view-v1"`) alongside `swarm.json`, `board.jsonl`, `members.json`, and `plan.json` (backward-compatible with legacy 4-file imports) and renders the compact **Narrator Brief** card on `Swarm → Overview`.
  - **Optional `Screenshot:` Visual Thumbnail Support**: Guarded `chrome.tabs.captureVisibleTab` hook (`activeTab`-only) and honest provenance badges (`Live Tab Capture` vs `Evidence Card Preview` — zero fabricated screenshots).
  - **Generic `dispatchRing` Mode (`workflowMode: 'zebra_audit' | 'generic'`)**: Routes wakes purely by `@mention` / `@#channel` / `@all` when `workflowMode === 'generic'` while preserving `'zebra_audit'` as default.
- **Ledger Fixes (`F-06`, `F-07`, `F-08`)**:
  - **`F-06`**: Scrubbed remaining protocol tokens (`[review-done case]`, `DOC-*`, `linter HIGH`, `template-lineage spread`, `HTTP 200 edition-bound`, and raw prose `#seq`) in Simple View while keeping Developer Log raw untouched.
  - **`F-07`**: Pause/Resume/Cancel buttons and slash commands now verify runtime availability and `res?.ok` before showing green feedback (honest danger feedback on failure).
  - **`F-08`**: Added `2 MB` byte-size cap (`MAX_URL_UPLOAD_BYTES`) on local `.csv`/`.txt` URL upload/drop (`console-ui.mjs`); updated `build_cws_release.py` and `check_version_parity.py` so `SHA256SUMS` covers both CWS and Firefox ZIPs.

---

## [0.66.0] — 2026-12-25

### Added
- **Flagship Deliverable 1 Report Portal (`Sunlit Paper 2.0`, `Forest Ink`, `Midnight Ink` & Knowledge Universe — `research-platform/`)**: Rebuilt the live report portal with 5 self-hosted `.woff2` fonts (`Newsreader` normal/italic, `Atkinson Hyperlegible Next` normal/italic, `Atkinson Hyperlegible Mono`), interactive Canvas 2D Knowledge Universe (`4` Pattern Stars → `8` Product Planets → `9` Finding Diamonds + EB Matrix → `Core 54` + toggleable cohorts up to `225` unique Zebra URLs + `3` redacted + `3` SO) with pill-backed non-overlapping labels, 4 Writer Check cards with linked `Leave alone` counterexamples, 3-way inline CMS diffs, unified `228`-row Cards/Table explorer, `39` Ready Replies, `24`-term Glossary, local `Zebra_Executive_Brief_2p.pdf` preview modal, and Tab 4 embedded narrated & captioned `v0.66.0` walkthrough video (`87s`, synthesized English voiceover).
- **Deliverable 2 First-Person UX Fixes, Polish & Deterministic Packaging (`browser-harness/`)**: Fixed `Save Edit` on the recorded 14-case replay (`isRecordedSwarmStudy`), disambiguated `#select-uni-jump` labels (`34/34` unique), expanded Simple View Swarm conversation jargon scrubbing (`adjudications`/`adjudication`/`adjudicate`/`verdicts` while keeping raw Developer Log untouched), prevented `360×800` mid-word nav wraps (`"Knowledge Map"`), formatted Settings `Browser Storage` as a compact `Measured` pill with wrapping detail, shipped deterministic `61`-entry `v0.66.0` Chrome Web Store Pure & Firefox MV3 ZIPs (`"alarms"` permission only, updated `SHA256SUMS`), and recorded `browser-harness/deliverables/zebra-extension-v0.66.0-demo.mp4` (`4.30 MB`, `86.59s`, H.264/AAC + burned-in captions + synthesized English voiceover).
- **Repository-Wide `0.66.0` Parity & Preservation Chain**: Advanced `check_version_parity.py --expected 0.66.0` to `EXIT=0` (keeping immutable historical `v0.65.0` `cd293c1d` replay provenance honestly labeled), aligned `test_document_reader.py` / `test_case_table.py` to v2 routes and CSP (`media-src` on `/`, `connect-src 'none'` on legacy subpages), chained `HARNESS_V066_TRANSITIONS_20261224` across all 3 preservation tests, and regenerated pure-LF `research-platform/REVIEW_MANIFEST.json`.

---

## [0.65.0] — 2026-12-25

### Added
- **Wave-12 Unboxed `Sunlit Paper 2.0`, `Forest Ink` & `Midnight Ink` Design System (`extension/tokens/sunlit-paper.json`, `console.css`, `popup.css`, `swarm/swarm.css`, `universe-canvas.mjs`)**: Added companion `Forest Ink` theme (`#f8f9f5`/`#1d3b2a`) alongside `Sunlit Paper 2.0` (light default) and optional `Midnight Ink`; unboxed `console.css` (`62 -> 12` `1px solid`, `7 -> 2` scroll containers, `12 -> 3` `--line-ui` uses) and `swarm.css` (`15` `1px solid`, `2` scroll containers); added distinct `--line-strong` horizontal hairlines vs WCAG 1.4.11 `--line-ui` interactive borders; fixed `360px` Side Panel crush & Knowledge Map label overlap + `380px` popup overflow; standardized English theme labels (`Sunlit Paper 2.0`, `Forest Ink`, `Midnight Ink`).
- **Real Cross-Case Pattern Synthesis, Fern/Vale/Mintlify Workflows & Honest `TIMED_OUT_RETRY` (`domain-skills.mjs`, `universe-model.mjs`, `swarm-board.mjs`, `swarm-tools.mjs`, `swarm-runtime.mjs`)**: Fixed `synthesizeCrossCasePatterns()` so unkeyed findings never collapse `rootCauseKey` groups; separated `independentCaseCount` from `templateLineageSpread` via `getCanonicalPatternSummary(run)`; added `extractVocabularyMismatches`, `classifyEditTier` (`BLOCKING`/`CLARITY`/`NO_CHANGE`), `classifyLiveStatus`, and `executionSpans`; fixed `Coordinator Posted #0` stats; separated `TIMED_OUT_RETRY` from `NEEDS_DEVICE_INFO` everywhere; bumped `maxModelCalls` ceiling `360 -> 480` across runtime, orchestrator, and UI.
- **Real 2-Page `window.print()` Executive Brief, 14-Column Exports, Unique Slugs & Calm UI (`harness-exporter.mjs`, `harness.html`, `console-ui.mjs`, `swarm-ui.mjs`)**: Replaced fake alias download with real 2-page `@page { size: letter }` Executive Brief printed via `#print-brief-host`; added consolidated Markdown patch bundle export; extended CSV/XLSX to 14 columns (`Live Status`, `Edit Tier`, `A1:N`); fixed truncated `*-swarm-ru.*` filenames with `buildExportSlug()` (`YYYY-MM-DD-<slug>-<id8>`, last 8 chars); collapsed topbar chrome into `Display ▾` popover, report controls into `Filters`, Swarm hide buttons into `#swarm-btn-toggle-split`, and tool/code outputs into collapsible `.swarm-tool-pill` bubbles; balanced Settings into 2 symmetric columns.
- **CSP-Clean Live Vercel Portal & Brand Alignment (`research-platform/frontend/document-reader/`, `backend/{app,document_reader}.py`, `build_final_vercel_portal.py`)**: Eliminated all `98` inline `style=""` attributes in `index.html` (`94` active CSP console errors -> `0`), added `/document-reader/favicon.svg` (eliminating initial `/favicon.ico` 404), self-hosted `Newsreader` + `Atkinson Hyperlegible Next/Mono` `.woff2` fonts scoped to `reader_paths` (`font-src 'self'`, keeping global `SECURITY_HEADERS` at `font-src 'none'`), preserved all locked Dec 7 PDF/XLSX/CSV files byte-for-byte, updated Tab 4 & `review-queue.js` copy to plain-English `v0.65.0`, and regenerated `REVIEW_MANIFEST.json`.

---

## [0.64.0] — 2026-12-24

### Added
- **Canonical `晴纸 2.0` (`Sunlit Paper 2.0`) & `午夜墨 2.0` (`Midnight Ink 2.0`) Design System (`extension/tokens/sunlit-paper.json`, `fonts/*`, `_locales/en/messages.json`, `console.css`, `popup.{html,css,js}`, `studio-art.mjs`)**: Adopted Variant A archival cotton paper (`#fbfaf8`/`#fffefa`/`#f5f4f1`/`#ecebe7`) and mineral printmaking pigments (IKB, Terracotta, Celadon Pine, Ochre, Slate, Prussian, Blueprint, Plum) with WCAG 1.4.11 `--line-ui` (`>= 3.0:1`), `Match System` color scheme, 3 self-hosted offline `.woff2` variable fonts (`Newsreader`, `Atkinson Hyperlegible Next`, `Atkinson Hyperlegible Mono` + OFL licenses) under `font-src 'self'`, MV3 `_locales/en/messages.json` i18n, calm status-hero popup, and regenerated Variant A icons with zero neon/Tailwind hexes.
- **1:1 Native `/swarm` Parity & Honest Automated Check Separation (`extension/swarm/*`, `harness-run-store.mjs`)**: Separated deterministic checks (`scout`, `docs`, `patterns`, `monitor`) as `Automated Check` stages (`isAutomatedCheck: true`), emitted canonical 3-key `plan.json` + 4-key `swarm.json` + map-keyed `members.json` exports with backward-compatible legacy array imports, added `read_board{status:true}` / `read_board{channel:"*"}` / `swarm.channel{op:"list", topic}`, upgraded zero-token `createMonitorWatchdog` with targeted `@member` stall pings & `@monitor resume`, added MV3-safe `Snapshot:` diff reel, and bridged `Swarm` ↔ `Report & Replies` via `linked_run_id` with empty-IDB seeded lookup and strict DM exclusion.
- **Plain-English Client UX, Universal `"可大可小"`, Live `Knowledge Universe` & Manager-Ready Exports (`extension/swarm/swarm-ui.mjs`, `universe-canvas.mjs`, `console-ui.mjs`, `harness.html`, `harness-exporter.mjs`)**: Dual-layer `summaryText`/`rawText` board sanitization, clean left `Conversation` (zero brief prompts), `Simple View` vs `Developer Log`, chat-bubble Member Drawer, default `Knowledge Universe` constellation in Swarm `Graph` + Overview strip, global `A−/A/A+`, Density, Reset Layout, Collapse/Maximize, `<=110px` mobile header + `Swarm | Chat` switcher, neutral `No AI Key` / `Gemini` / `OpenAI` Settings defaults, 4 scannable Report cards, 12 plain-English spreadsheet columns, 2-page print/PDF executive brief, and all 5 r4 honesty fixes.
- **Exact-61 Deterministic Store Packaging (`build_cws_release.py`, `check_version_parity.py`, `LOAD-UNPACKED.md`, Vercel Portal Tab 4)**: Bundled the 8 offline token/font/locale files (`53 -> 61` ZIP entries), enabled `default_locale: "en"` + `__MSG_*__` + `font-src 'self'` across CWS Pure and Firefox MV3 builds, regenerated Variant A mineral icons (`preserve_icons=False`), synced neutral `no_ai_key` / `google_gemini` store defaults, rewrote `LOAD-UNPACKED.md` and Portal Tab 4 in plain English, and advanced `check_version_parity.py` to `0.64.0`.

---

## [0.63.0] — 2026-12-24

### Added
- **True Autonomous Google Swarm Multi-Agent Engine (`extension/swarm/swarm-board.mjs`, `swarm-wake.mjs`, `swarm-tools.mjs`, `swarm-runtime.mjs`)**: Added 7-channel semantic routing (`#main`, `#intake`, `#docs`, `#cases`, `#verify`, `#review`, `#patterns`), autonomous coordinator planning loop (`coordinatorLlmCalls` cap respected), blind sharded verifiers (`verifier-1..3`, separate `::blind`/`::review` transcript partitions, zero Pass-1 `#main` leakage), composite verifier scratchpads, `@docs` 8-rule cached-HTML linting (`20/20`, `7H/2M/0L`), `@writer` draft-gate quarantine (`ORIGINAL_EXCERPT_NOT_VERBATIM`), `@patterns` cross-case synthesis, live mid-run steering, off-board private DM isolation (`case-6::dm`), and independent Verifier Model Settings (`#settings-verifier-card`).
- **Docked `Conversation | Swarm` Workbench UI (`extension/swarm/swarm-ui.mjs`, `swarm.css`, `studio-art.mjs`)**: Added resizable `#swarm-workbench` / `#splitter-swarm` split layout (`@container swarm-panel`, zero fixed `560px`/`480px` caps), deterministic pixel-bee sprites (`createPixelBeeSvg`), semantic blue Running/Done tokens (`--status-info`), 4 semantic threads (`Intake & Linting`, `Case Audits`, `Blind Verification`, `Synthesis & Drafts`), `⋯` overflow menu (`#swarm-btn-overflow-menu`), composer `@`/`/` autocomplete, `Members` live search (`#swarm-members-search`) + partition/scratchpad drawer, Graph pan/zoom/drag/tooltip with >22-char ellipsis, and inline safe `<del>/<ins>` diff rendering.
- **Sanitized Live `v0.63.0-r4` Replay Bundle (`extension/swarm/swarm-recorded-run.mjs`)**: Embedded the real sanitized `v0.63.0-r4` autonomous Swarm trace (`116` board posts, `18` members, `22` tasks / `18 of 22` done across 4 semantic threads, `3` verifier shards, `20/20` 8-rule lint `7H/2M/0L`, `4 REVIEW / 1 NO_CHANGE / 4 UNRESOLVED`, `3` clean verified drafts + `1` quarantined `sn-filemgr`, `eb-btnbar1` `version: "1.7"` honestly skipped `ARCHIVE_EMPTY_STUB`, `isCrossModel: false`, `coordinatorLlmCalls: 44`, `liveSnapshotsCaptured: 638`, `wakeStats: 116/53/51/1/0/0/0`), zero forbidden dev tokens, zero `rawHtml`, zero private DMs.
- **Exact-53 Packaging & Verifier CWS Sanitization (`build_cws_release.py`, `check_version_parity.py`)**: Extended CWS/Firefox `harness.html` sanitizer to scrub all 4 independent verifier controls (`select-verifier-preset`, `input-verifier-base-url`, `input-verifier-model-id`, `input-verifier-api-key`) and updated `retired_pat` to cover `0.55.0–0.62.0`.

---

## [0.62.0] — 2026-12-23

### Added
- **Native 1:1 Google Swarm Multi-Agent Engine (`extension/swarm/swarm-board.mjs`, `swarm-wake.mjs`, `swarm-tools.mjs`, `swarm-runtime.mjs`)**: Added append-only `#seq` shared board (7 IndexedDB stores under `zebra-egm-swarm-v1` with composite unique `['swarm_id','request_id']` dedup, role-based channel visibility, `rateLimiter`, and 4-file bundle export/import with endpoint & token sanitization), wake engine (`catchUp`, `pendingRing`, `park_guard`, quota-pause tracker), 4 native Swarm tools (`swarm`, `post_message`, `read_board`, `swarm_wait`) with dual-mode OpenAI tool-calling + strict JSON-action fallback, deterministic `@monitor` watchdog, cross-model `@verifier` isolation (`engine: 'swarm' | 'pipeline'`), and `recoverInterruptedSwarms()`.
- **1:1 4-Tab Swarm Workspace UI (`extension/swarm/swarm-ui.mjs`, `swarm.css`, `swarm-recorded-run.mjs`)**: Added 5th primary tab **`Swarm`** (`Overview | Board <N> | Members <M> | Graph`) styled in Sunlit Paper 2.0 / Midnight Ink 2.0 with `New` unread divider, `Raw`/`Follow`/`Show watchdog` toggles, `[data-raw-evidence="true"]` verbatim spans, steering composer, grouped roster with inline Switch Model / Transcript drawer / off-board DM / Pause/Wake/Kill / Bundle Export-Import, focusable ARIA SVG `@mention` graph, and Replay Scrubber (`Prev`/`Play`/`Next`/Slider/`Live`). Kept `swarm-recorded-run.mjs` as the honest empty placeholder (`RECORDED_SWARM_AVAILABLE = false`) until a live redacted trace is recorded.
- **Residual Accuracy Fixes (`domain-skills.mjs`, `llm-provider.mjs`, `agent-orchestrator.mjs`, `harness-run-store.mjs`)**: Exported `SHARED_DATA_BOUNDARY_RULE`, fixed `eb-btnbar1` dot-method-call quote recognition with per-citation `validCitations[]`/`rejectedCitations[]` survival, tightened Stage 6B against fabricated sibling citations, caught `dw-getstatus` deterministically via `@docs` cached-HTML linting, added bounded UTF-8 & 4KB error-body parsing (`Retry-After`, `insufficient_quota`, disjoint HTTP `400`/`422` fallback), and persisted optional `swarmSummary` on `runRecord`.
- **Nested `swarm/` Packaging (`46 → 53` Entries) & Parity Gate**: Updated `build_cws_release.py` (`trace_minimal_js_closure` with `posixpath` `./` & `../` resolution + traversal guard, `53` exact entries, `swarm/swarm.css` included, updated CWS 5-screenshot slot plan featuring `Swarm` Overview in Slot 3), `check_version_parity.py --expected 0.62.0` (retiring `v0.55–0.61`), GitHub Actions CI, store assets, and Vercel Tab 4 previews.

---

## [0.61.0] — 2026-12-23

### Added
- **Zero-Cycle Archive Detection & Substantive Header-Dropdown Intake (`archive-detect.mjs`, `official-document-intake.mjs`, `official-document-store.mjs`, `version-label-audit.mjs`, `version-audit-store.mjs`)**: Detects archive redirects strictly on raw HTML (empty stubs blocked as `ARCHIVE_EMPTY_STUB`, substantive archived pages admitted with `archiveRedirectNotice: true`), falls back to `<header> button.dropdown-toggle` exclusively for substantive pages lacking conflicting body markers, and protects intake metadata with a separate backwards-compatible `intakeMetaDigest` envelope upgrading legacy cached receipts on `append()`.
- **8-Rule Zero-Key Deterministic Quick Guide Check (`doc-linter.mjs`)**: Expanded from 4 to 8 rules (adding `copy-pasted-return-mismatch`, `stale-older-edition-link`, `archive-redirect-stub`, `type-declaration-mismatch`), balanced chrome stripping, `counts.low`, `skippedChecks` on plain-text pastes, 3-tier Markdown labels, and a 3-mode paste/URL/sample UI in `#instant-lint-card`.
- **Canonical `evidenceMatchLevel`, Target-Page Lock, 5-Branch `gateReason` & Strict Human Decisions (`domain-skills.mjs`, `intent-section-selection.mjs`, `forum-case-route.mjs`, `agent-orchestrator.mjs`, `harness-run-store.mjs`, `harness-exporter.mjs`, `forum-author-intake.mjs`, `reported-version-timeline.mjs`)**: Distinguishes `EXACT_EDITION` vs `MINOR_LINE_PATCH` (with mandatory `patchNote`), locks retrieval onto matching target pages with 4 new rules, gates router candidates on `topicScore >= 1`, eliminates bogus `"INSUFFICIENT and INSUFFICIENT diverged"` strings, adds `/forum/<id>` + case-sensitive `EB`/`DW`/`SN` aliases + 3-state `versionStatus`, guards `APPROVE_CANDIDATE` on draft presence, and supports append-only `RESET_TO_MODEL` Undo + `REOPEN_DOC_REVIEW`.
- **Lightweight `popup.html` Launcher & Interactive Workbench (`popup.{html,css,js}`, `word-diff.mjs`, `background.js`, `harness.html`, `console.css`, `console-ui.mjs`, `universe-model.mjs`, `universe-canvas.mjs`)**: Added `action.default_popup: "popup.html"` (`doc-linter.mjs` import only, pre-fetched `windowId`/`activeTabId`, `CAPTURE_TECHDOCS_TAB_FOR_LINT`), CSSOM-persisted resizable splitters (`zebra_studio_layout_v1`), `.is-theater` maximize + `modal → Theater → search` `Esc` precedence, density/`A-`/`A`/`A+` controls, phrasing-only clickable KPI cards, `role="group"` clickable SVG bars, Pattern table filters without raw IDs, search/facets/sort/page-size (`10` default)/shortcuts, DOM toast `Undo`, batch actions, pure-DOM LCS `<del>`/`<ins>` word diffs, token-safe smart 3D labels, hard Sun-label exclusion, `rAF`-coalesced `ResizeObserver`, `dblclick` zoom, and hover preview cards.
- **Deterministic 46-File `v0.61.0` Store Packages & Parity Gate**: Updated `build_cws_release.py` (`41 → 46` entries per ZIP), `check_version_parity.py --expected 0.61.0` (retiring `v0.55–0.60`), GitHub Actions workflow, store assets, and Vercel Tab 4 previews.

---

## [0.60.0] — 2026-12-23

### Added
- **Built-in Verified 6-Case Zebra Showcase (`showcase-run.mjs`)**: First-time users immediately explore 6 exact-edition, locally verbatim-verified Zebra TechDocs examples (`SHOW-SN-FILEMGR`, `SHOW-DW-INTENT15`, `SHOW-EHS-LINKREMOVAL`, `SHOW-DW-GETCONFIG`, `SHOW-EB-FEATUREDEMO`, `SHOW-DW-SOFTSCAN`) with 2 cross-product patterns (`4` suggested fixes, `1` docs already clear, `1` needs device info) and zero API key or network calls required. Auto-loads in memory on empty local storage (`#run-status-pill` stays neutral `"Ready"`, mutation controls disabled, review toggles kept in memory).
- **Zero-Key Deterministic Quick Guide Check (`doc-linter.mjs` & `#instant-lint-card`)**: Runs 4 instant writer checks (`symbol-name-mismatch`, `edition-banner-mismatch`, `unpinned-latest-link`, `direction-field-conflict`) locally in the browser against an open TechDocs tab (reusing existing `CAPTURE_TECHDOCS_TAB` with zero new permissions) or 2 built-in offline samples (`StageNow 5.4 File Manager`, `DataWedge 15.0 Get Config`), with one-click **Copy Writer Checklist**.
- **Sunlit Paper 2.0 / Midnight Ink 2.0 Visual System & Curved 3D Knowledge Observatory**: Upgraded all 8 `(klein|orange|lime|yellow) × (light|dark)` WCAG 2.1 AA palettes, mineral status tokens, `UNIVERSE_CANVAS_PALETTES`, elevated curved `3D` constellation arcs (`curvedLinks`) with animated signal pulses, Keplerian comet (`a=0.56, e=0.54`, aphelion `< 0.94`), `drawPaperShadow` shading, Quick-Jump item dropdown (`#select-uni-jump`), and inline before/after wording comparison (`#uni-node-diff`).
- **2-Click `Ask & Audit` & Executive Brief Polish**: Moved public-source consent above submit buttons in both modes, tucked redundant summary title (`#quick-triage-title-group` with phantom-title clearing) and idle transport controls (`#run-transport-row`) out of the way, added 3-part Executive Takeaways (`vm.takeaways`), aligned `readyReplyCount` across brief/cards/HTML export (gating `UNRESOLVED` items from Copy Reply), added `formatHumanEditionLabel` and upgraded `formatPlainVerificationNote`, deduplicated/merged quote lists (top 3 upfront + nested `.more-quotes-details`), and updated `check_version_parity.py --expected 0.60.0` (retiring `v0.55–0.59`).
- **Synchronized `v0.60.0` Store Packages, Store Visuals & Vercel Tab 4 Refresh**: Built deterministic `techdocs-research-harness-v0.60.0-{cws,firefox}.zip` + `SHA256SUMS` (bundling `showcase-run.mjs` & `doc-linter.mjs`), regenerated 7 store PNGs (`preserve_icons=True`) directly from the built-in 6-case showcase (Page 1 displaying all 3 verdicts together), added `--tab4-only` to `build_final_vercel_portal.py` (preserving locked Dec 7 PDF/XLSX/CSV/`style.css` byte-for-byte), and recaptured `docs/assets/vercel-{portal-hero,live-audit}.png`.

---

## [0.59.0] — 2026-12-23

### Added
- **Zero-Jargon 4-View Human-First Interface (`Zebra TechDocs Assistant`)**: Replaced the crowded engineering rail with a clean `.app-topbar` (unclipped `↗ Full View`, clickable `"AI Ready"` / `"Set up AI Key"` pill, human status pill `"Ready"` / `"Analyzing..."` / `"Paused"` / `"Review Ready"` / `"Needs Attention"`) and 4 plain-English views (`Ask & Audit`, `Knowledge Map`, `Report & Replies`, `Settings`) with a compact 4-column bar at `<= 640px` (`0px` overflow across `360/380/1280/1440/1460px`).
- **Live Interactive 3D Knowledge Map (`universe-model.mjs` & `universe-canvas.mjs`)**: Zero-dependency HTML5 2D Canvas perspective orbital observatory (`FOCAL = 4.2`, spring camera inertia, painter's-order depth sort, curved 3D citation/pattern arcs with traveling light pulses, 5 lens filter pills, docked Node Inspector with `Copy Reply` / `Open Official Guide ↗` / `Jump to Full Report Card →`, WCAG 2.1 AA `UNIVERSE_CANVAS_PALETTES`, and strict single-visible-canvas `requestAnimationFrame` + `bfcache` lifecycle).
- **2-Mode Workbench & 5-Step Plain-English Stepper (`#view-console`)**: Unified `Answer One Question` and `Audit Forum Posts` modes beside a live 5-step stepper (`1. Read Questions` → `2. Find Official Guides` → `3. Match Exact Versions` → `4. Verify Citations` → `5. Write Summary`), instant single-question answer card, and embedded mini 3D Knowledge Map.
- **Strict `AC-NO-JARGON` Zero-Jargon Gate (`studio-ui-v59.test.mjs`, `e2e_chrome_campus.py`)**: Verifies zero internal engineering jargon or cryptic chrome abbreviations across all 4 primary views (with advanced verification safeguards & activity log tucked inside default-closed `<details id="details-advanced-diagnostics">` in `Settings`) and across standalone `.html` reports.
- **Synchronized `v0.59.0` Store Packages, Visuals & Vercel Tab 4 Refresh**: Built deterministic `techdocs-research-harness-v0.59.0-{cws,firefox}.zip` + `SHA256SUMS`, regenerated all 7 plain-English `v0.59.0` Chrome Web Store visual assets (`preserve_icons=True`), updated Vercel Tab 4 (`document-reader/{index.html,harness-console-topology.png,harness-analytics-outcome-b.png}` + `docs/assets/vercel-*.png`) via `--portal-tab4-assets` (`crop_top=0`), updated `check_version_parity.py --expected 0.59.0`, and chained all `research-platform` SHA-1 & manifest baselines.

---

## [0.58.0] — 2026-12-23

### Added
- **Zero-URL Quick Question / L1 Support Triage (`#quick-triage-card`, `inputs.adHocQuestions`)**: Answer customer/developer questions directly from `techdocs.zebra.com` without forum URLs using `urn:zebra-adhoc:<id>` synthetic records, 3 built-in EMC sample questions, versionless product-root hub discovery (`fetchProductRootIndexHtml`) capped at `UNVERIFIED` revision diffs, `maxCases` up to `25`, and clean `L1-TRIAGE/<id>` / `Ad-Hoc L1 / Developer Question` labels across all CSV/XLSX/Markdown/HTML/UI surfaces.
- **Active-Tab Context Radar (`#active-tab-context-bar`, `INSPECT_ACTIVE_TAB`)**: Detects open `developer.zebra.com` and `techdocs.zebra.com` tabs without injecting scripts, surfaces 1-click capture/audit CTAs with explicit BYOK & public-consent pre-checks, and wires automatic open-tab DOM fallback (`captureOpenForumByUrl`) on HTTP 403 WAF responses.
- **Pure-DOM Visual Executive Findings Brief (`buildExecutiveBriefViewModel`)**: Renders a 4-card plain-English Outcome 1 / Outcome 2 takeaway strip and per-case 1-click `Copy Cited Reply` controls inside `#editorial-preview-summary` while collapsing raw Markdown source inside `#details-raw-markdown`.
- **Firefox 140+ MV3 Target (`build_cws_release.py --firefox`) & `LOAD-UNPACKED.md`**: Produces deterministic `techdocs-research-harness-v0.58.0-firefox.zip` (`background.scripts`, `sidebar_action`, `browser_specific_settings.gecko`, neutral `_execute_action`) without overwriting `SHA256SUMS`, plus a multi-browser local loading guide (`Alt+Shift+Y` / `Alt+Shift+H`).
- **Repository-Wide Version Parity Gate (`check_version_parity.py`) & Cross-Platform `.gitattributes`**: Enforces `v0.58.0` parity with explicit historical provenance exemptions and LF line endings across text sources while preserving all 263 frozen historical CRLF/binary blobs byte-for-byte.

### Fixed
- **First-Click Toolbar Entry & Cross-Browser Safety**: Removed `capture(tab)` and `'!'` error badge from `chrome.action.onClicked`, configured `sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`, added `options_ui` + `Alt+Shift+Y`/`Alt+Shift+H` commands, and guarded `storage.local.setAccessLevel` & `documentId` for Firefox MV3.
- **Background-Tab Resilience & Crash Recovery**: Replaced throttled timers with zero-throttle `MessageChannel` macrotask yields (`yieldMacrotask()`) outside IndexedDB transactions, fixed `#btn-confirm-reset-unknown` to pass the resolved `stageName` to `confirmResetUnknownStage(runId, stageName)`, made `pagehide`/`pageshow` `bfcache`-safe, and implemented two-phase synchronous-first `initConsole()` with `dirtyBeforeHydration` guards and persistent consent.
- **Unified TechDocs Quarantine & Workspace Tally**: Consolidated open-tab, collector, and scout admission through `admitOrQuarantineOfficialHtml`, cleanly quarantining `BODY_EDITION_MARKER_MISSING` and `CHANGED_SOURCE_REVIEW_REQUIRED` conflicts and computing exact quarantined counts across all 250 receipts (`1 Docs (3 Quarantined)` on the 4 canonical URLs).
- **WCAG 2.1 AA Contrast, Motion Polish & Zero Overflow**: Fixed active-nav hover contrast via zero-specificity base hover rules, verified `>= 4.5:1` text and `>= 3.0:1` control/border/SVG contrast across all 8 `(theme, scheme)` modes, replaced `#metrics-bar` concatenation with `" · "` delimiters, adopted Emil `150ms cubic-bezier(0.23, 1, 0.32, 1)` exact-property motion, and verified `0px` horizontal overflow across `360px`/`380px`/`1280px`/`1440px`/`1460px`.
- **Full 4-Workflow CI Reconciliation**: Restored `research-platform-tests.yml` across all 7 previously failing test modules via offline-deterministic `review-decisions.json`, stdlib `workbook_projection`, `historical_readme_20261110.md`, `.as_posix()` cross-OS manifest paths, and chained LF baseline transitions, and hardened `browser-harness-tests.yml` with Python 3.12, version parity, and member-level ZIP checks.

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
