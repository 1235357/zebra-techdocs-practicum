# Zebra TechDocs Assistant v0.60.0 — Sunlit Paper 2.0, Zero-Key Guide Checker, Instant Client Showcase, 2-Click UX & Live 3D Knowledge Observatory Design

## 1. Problem

Documentation writers and technical support engineers who install the browser extension for the first time currently face an empty report screen with no verified examples to explore, forcing them to set up an external connection key and wait through a live scan before they can judge whether the tool is useful or check an open guide for obvious mistakes. Inside the narrow browser side panel, an unnecessary summary title box and permanently visible run-control buttons crowd the main workspace, the public-source confirmation checkbox sits below the start button where people easily overlook it, and report cards can show contradictory totals alongside clunky version labels, awkward verification notes, and long ungrouped quote lists. The interactive three-dimensional knowledge map looks flat and disconnected, lacks calm high-contrast reading themes across light and dark modes, does not offer jumping straight to any item or viewing side-by-side wording comparisons, and does not highlight living curved links across recurring writing rules and official pages. At the same time, companion public project sites still point visitors to an outdated earlier package, stale screenshots, and obsolete instructions instead of one consistent, immediately explorable assistant.

---

## 2. Technical Plan

### 2.0 Preserved Engine Boundary & Version Markers
- **Unchanged Hardened Core Engine**: Background tab capture (`background.js`), multi-stage orchestration (`agent-orchestrator.mjs`), domain rules and quote verifiers (`domain-skills.mjs`), autonomous guide discovery (`techdocs-scout.mjs`), version-label quarantine (`official-document-intake.mjs`), hook governance (`harness-hooks.mjs`), local storage (`harness-run-store.mjs`), provider transport (`llm-provider.mjs`), and studio icon artwork (`studio-art.mjs`) remain strictly read-only.
- **Strict MV3 Hygiene**: Zero third-party runtime dependencies, zero new manifest permissions, zero `innerHTML`, zero inline `style=""` attributes, zero external network requests during offline showcase exploration or instant guide checking, and zero ASCII `"->"` inside rendered `harness.html` text or UI/data string literals across `console-ui.mjs`, `universe-model.mjs`, `universe-canvas.mjs`, `harness-exporter.mjs`, `showcase-run.mjs`, and `doc-linter.mjs` (always use Unicode `→` in prose and `:` in IDs).
- **Version Parity Markers (`0.60.0`)**: Bump `manifest.json` `"version": "0.60.0"`, `STUDIO_VERSION = '0.60.0'` in `console-ui.mjs`, literal `v0.60.0` in `harness.html` (`<!-- Zebra TechDocs Assistant v0.60.0 -->` and `#app-version-note`), line 1 of `console.css` (`/* Zebra TechDocs Assistant — v0.60.0`), and all `v0.59.0` header/comment/test labels across owned files (`universe-model.mjs:2`, `universe-canvas.mjs:1`, `console-ui.mjs:1`, `baseline-compat.test.mjs:38`, `orchestrator-v58.test.mjs:945`, `studio-ui-v58.test.mjs:356,358`, `build_cws_release.py:3,18,19,63,1026`, `build_final_vercel_portal.py:316,620,633,635,636`, `cws-pure.test.mjs:38,89,108,140,155`, `e2e_chrome_campus.py:2,6,39,592,968`, and `.github/workflows/browser-harness-tests.yml:45-70`).

---

### 2.1 Built-in Verified 6-Case Zebra Showcase (`browser-harness/extension/showcase-run.mjs`)

1. **Module Contract & Honesty Guardrails**:
   - Create pure ES module `browser-harness/extension/showcase-run.mjs` (zero DOM, Canvas, `window`, or `indexedDB` globals; automatically bundled into CWS Pure and Firefox ZIPs via `trace_minimal_js_closure` when imported by `console-ui.mjs`).
   - Define a local 6-line recursive `deepFreeze(obj)` helper inside `showcase-run.mjs`, import `DOMAIN_SKILL_CATALOG_VERSION` from `./domain-skills.mjs`, and import `STAGE_ORDER` from `./harness-run-store.mjs` (verified zero top-level `indexedDB` evaluation; already bundled via `console-ui.mjs:19`).
   - **CWS Raw-Byte Guard**: Because `build_cws_release.py` scans raw file bytes for `FORBIDDEN_DEV_TOKENS` (`localhost`, `127.0.0.1`, `192.168.`, `c3dgx0`, `northwestern.edu`, `classic-harness.html`), NEVER include any of those strings anywhere in `showcase-run.mjs` — not even inside code comments!
   - Export:
     - `export const BUILTIN_SHOWCASE_RUN_ID = 'showcase-zebra-verified-6case';`
     - `export const BUILTIN_SHOWCASE_LABEL = 'Sample Study · 6 Verified Zebra Examples';`
     - `export const BUILTIN_ZEBRA_SHOWCASE_RUN = deepFreeze({ ... });`
     - `export function cloneBuiltinShowcaseRun()` returning `structuredClone(BUILTIN_ZEBRA_SHOWCASE_RUN)` so session interactions never mutate the frozen constant.
   - **Exact Top-Level Schema of `BUILTIN_ZEBRA_SHOWCASE_RUN`**:
     - `schema: 'zebra-egm-harness-run/v1'`
     - `provenance: 'BUILTIN_VERIFIED_ZEBRA_SHOWCASE'`
     - `runId: 'showcase-zebra-verified-6case'`
     - `isBuiltinShowcase: true`
     - `showcaseLabel: 'Sample Study · 6 Verified Zebra Examples'`
     - `goal: 'Explore 6 verified Zebra TechDocs examples across StageNow, DataWedge, Enterprise Browser, and Enterprise Home Screen.'`
     - `skillCatalogVersion: DOMAIN_SKILL_CATALOG_VERSION`
     - `createdAt: '2026-12-23T00:00:00.000Z'`, `updatedAt: '2026-12-23T00:00:00.000Z'`
     - `status: 'COMPLETED_PENDING_HUMAN_REVIEW'`, `currentStage: 'DONE'`
     - `productScope: ['stagenow', 'datawedge', 'enterprise-browser', 'ehs']`
     - `providerSnapshot: { presetId: 'offline_showcase', baseUrl: '', model: 'Verified Sample Study (Offline)', isExternalCloud: false }`
     - `llmLedger: []` (honestly records `0` live model calls so `#provider-pill` in CWS Pure builds never falsely switches to `"AI Ready"` before an API key is configured)
     - `events: []`, `humanReviews: []`, `budget: { maxCases: 6, maxGateIterations: 1, maxModelCalls: 18, modelCallsUsed: 0, gateIterationsUsed: 0 }`
     - `stages`: object containing every key of `STAGE_ORDER` (from `./harness-run-store.mjs:17`), each shaped `{ status: 'COMPLETED', startedAt: '2026-12-23T00:00:00.000Z', completedAt: '2026-12-23T00:00:00.000Z', summary: '<plain-English step summary>' }`
     - `scoutSummary: { totalNetworkFetches: 0, admittedDocs: [/* 5 exact-edition verified guide objects { url, product, edition, title, sectionCount } for Cases 1, 2, 4, 5, 6 */], quarantinedDocs: [] }` (Case 3's unconfirmed EHS 2.8 reference stays `sourceScope: 'FAMILY_EDITION_UNVERIFIED'` in case evidence and is NOT counted as exact-edition admitted; live workspace quarantine arcs appear whenever users or E2E capture unversioned/conflicting pages).
     - `caseLedger`: array of 6 verified case objects (exact field contract below), ordered so Page 1 (`PAGE_SIZE = 5`, indices `0..4`) immediately displays all 3 outcomes (`Suggested Doc Fix` with diff, `Docs Already Clear` with 1-click Copy Reply, and `Needs Device Info` restraint) in the top 3 cards.
     - `patterns`: precomputed via `synthesizeCrossCasePatterns(caseLedger, [])`.
   - **Exact Per-Case Schema (`caseLedger[i]`)**:
     `{ id, title, product, reportedProduct, edition, forum_url, questionSha256, questionText, hasExactEditionEvidence, answerability, humanFindApply, finalDisposition, primaryTheme, cautiousAnswer, missingContext, gateReason, evidence: [{ id, url, product, sourceEdition, sectionHeading, sourceScope, facts }], verifiedClaims: [{ id, text, citations: [{ evidenceId, url, sourceScope, quote, factsRawStart, factsRawEnd, valid: true }] }], proposedRevisionDraft: { targetUrl, sectionHeading, originalExcerpt, proposedWording, engineeringVerificationQuestion } | null }`.
     - **Why `evidence[j].product`, `evidence[j].sourceEdition`, `citations[k].sourceScope`, and `caseLedger[i].reportedProduct` are mandatory**: Read-Only `synthesizeCrossCasePatterns` (`domain-skills.mjs:1416`) filters `cit.sourceScope === 'EXACT_EDITION_CANDIDATE'` and populates `distinctProducts` solely via `if (ev.product) products.add(ev.product)` (without `ev.product`, both cross-product patterns degrade to `SINGLE_PRODUCT_PATTERN_CANDIDATE`!). `openQuoteInspectorModal` (`console-ui.mjs:1682`) renders `ev.sourceEdition`, and CSV/XLSX `Feature/Component` (`harness-exporter.mjs:248`) renders `c.reportedProduct` (avoiding `"EMC · ..."` fallback).
     - `questionSha256` is the precomputed lowercase 64-hex SHA-256 of each case's `questionText` (distinct across all 6 cases).
     - Synthetic `urn:zebra-adhoc:ADHOC-...` values are NEVER displayed in visible UI or HTML/MD/CSV/XLSX exports (rendered via `isAdHocSourceUrl()` as the plain-English `Single Question` badge).
     - `BANNED_VISIBLE_ACRONYMS` (including `CSP` and `L1`) scans visible rendered text nodes, never `href` URLs (such as `/stagenow/5-4/csp/file/`), and all visible display prose uses `File Manager` and `support`.
   - **Read-Only Guarantee**: `BUILTIN_ZEBRA_SHOWCASE_RUN` never mutates `browser-harness/deliverables/Zebra_EMC_Run_Audit.json` and is never written into `indexedDB` automatically on boot.

2. **Six Locally Verbatim-Verified Zebra Cases (Ordered for Page-1 Three-Outcome Visibility)**:
   Every case satisfies `mapNormalizedQuoteToRawOffsets(ev.facts, cit.quote).matched === true` (`cit.valid === true`), zero banned jargon/acronyms in visible prose, exact-edition provenance (zero cross-edition relabeling), and `verifyProposedRevisionDraft(caseEntry, caseEntry.proposedRevisionDraft).valid === true` (returns `{ valid, reason, draft }` in `domain-skills.mjs:1189`) on all 4 review candidates. Every claim in `proposedWording` and `engineeringVerificationQuestion` is strictly grounded in the quoted verbatim text below:

   | Order & Case ID | Product & Exact Edition | Disposition & Theme | Source (`forum_url`) & Local Archive Grounding | Exact Verbatim TechDocs Anchor & Quote(s) | Grounded Proposed Wording / Action |
   |---|---|---|---|---|---|
   | 1 · `SHOW-SN-FILEMGR` | `stagenow` · `StageNow 5.4` | `DOCUMENTATION_REVIEW_CANDIDATE` · `CONTRACT_TERMINOLOGY_CONSISTENCY` (`hasExactEditionEvidence: true`, `answerability: 'PARTIAL'`, `humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT'`) | `urn:zebra-adhoc:ADHOC-show-sn-filemgr` (explicit StageNow 5.4 question) · `research-platform/frontend/document-reader/stagenow-filemgr54/original.html` | `https://techdocs.zebra.com/stagenow/5-4/csp/file/#target-uri` (`E1`, `Target URI`): `"Used to enter the location (URI) of the file to copy from the device to a remote server."` + `"String containing the URI of the source file"` · `https://techdocs.zebra.com/stagenow/5-4/csp/file/#source-path-and-file-spec` (`E2`, `Source Path and File Spec`): `"Used to enter the path and name of an on-device file to be uploaded to a remote system."` | Clarify `Target URI` input rule from `"String containing the URI of the source file"` to `"String containing the destination URI on the remote server"`, contrasting it with `Source Path and File Spec` (on-device file). Ask engineering to confirm the expected remote destination URI format on StageNow 5.4. |
   | 2 · `SHOW-DW-INTENT15` | `datawedge` · `DataWedge 15.0` | `NO_CHANGE_CANDIDATE` · `NO_DOCUMENTATION_CHANGE_NEEDED` (`hasExactEditionEvidence: true`, `answerability: 'COMPLETE'`, `humanFindApply: 'DIRECT_AND_COMPLETE'`, `proposedRevisionDraft: null`) | `urn:zebra-adhoc:ADHOC-show-dw-intent15` (explicit DataWedge 15.0 question) · `research-platform/frontend/document-reader/datawedge-intent15/original.html` | `https://techdocs.zebra.com/datawedge/15-0/guide/output/intent/#intentoutputsetup` (`E1`, `Intent Output Setup`): `"Once these values are known, DataWedge Intent Output must be set to match."`, `'the activity must be designated as "singleTop" in the app\'s AndroidManifest.xml file.'`, `"Intent delivery - used to select one of four delivery methods for intent-based data"`, `"Broadcast Intent - Receiver foreground flag Intent.FLAG_RECEIVER_FOREGROUND can be set giving the broadcast recipient permission to run at foreground priority with a shorter timeout interval."` | **Leave current TechDocs page unchanged.** Provide ready-to-send 1-click Copy Reply explaining matched intent settings, selecting `Broadcast Intent` under `Intent delivery` (using `Intent.FLAG_RECEIVER_FOREGROUND` only if delivery delays occur), and setting `"singleTop"` in `AndroidManifest.xml` when delivering to an activity. |
   | 3 · `SHOW-EHS-LINKREMOVAL` | `ehs` · `Enterprise Home Screen (installed version unconfirmed · checked 2.8)` | `UNRESOLVED` · `UNRESOLVED_EVIDENCE_GAP` (`hasExactEditionEvidence: false`, `answerability: 'INSUFFICIENT'`, `humanFindApply: 'APPLICABILITY_UNCLEAR'`, `proposedRevisionDraft: null`) | `https://developer.zebra.com/thread/32937` · `research-platform/frontend/document-reader/ehs28-original.html` | `https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval` (`E1`, `sourceScope: 'FAMILY_EDITION_UNVERIFIED'`, `Link Removal`): `'Delete the entire tag (which begins with "<link label=" and ends with "/>" as shown above) from the <applications> node of the enterprisehomescreen.xml file.'` + `"Redeploy the modified enterprisehomescreen.xml file to the device."` | **Hold doc edit & hold direct fix copy.** Ask developer to confirm installed Enterprise Home Screen version first; if 2.8, point to `#linkremoval` (verbatim quote still inspectable in `#quote-inspector-modal`). |
   | 4 · `SHOW-DW-GETCONFIG` | `datawedge` · `DataWedge 15.0` | `DOCUMENTATION_REVIEW_CANDIDATE` · `CONTRACT_TERMINOLOGY_CONSISTENCY` (`hasExactEditionEvidence: true`, `answerability: 'PARTIAL'`, `humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT'`) | `urn:zebra-adhoc:ADHOC-show-dw-getconfig` (explicit DataWedge 15.0 question) · `zebra-public-site-archive/Zebra_TechDocs_Backup_2026-10-26/raw/7e8b2b862fb3eec6b614736d.html` | `https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/#returnvalues` (`E1`, `Return Values`): `'EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"'` · `https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/#receivetheget_configresult` (`E2`, `Receive the GET_CONFIG result`): `'intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")'` | Reconcile the conflicting extra key names (`GET_CONFIG_RESULT` in Return Values vs `RESULT_GET_CONFIG` in the receiver code sample). Ask engineering to confirm which extra key DataWedge 15.0 emits at runtime. |
   | 5 · `SHOW-EB-FEATUREDEMO` | `enterprise-browser` · `Enterprise Browser 3.3` | `DOCUMENTATION_REVIEW_CANDIDATE` · `STATE_TROUBLESHOOTING_VERIFICATION` (`hasExactEditionEvidence: true`, `answerability: 'PARTIAL'`, `humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT'`) | `https://developer.zebra.com/content/enterprise-browser-cc600-fails-enable-scanner` (archived Enterprise Browser 3.3 CC600 Android 11 report) · `research-platform/frontend/document-reader/eb33-featuredemo/original.html` | `https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/#barcodescanning` (`E1`, `Barcode Scanning`): `"Enable – enables the dedicated scanner button on the device."`, `"This button is active only after tapping the Enable button."`, `"After selecting a scanner, click Enable. This will start the chosen scanner on the device."`, `"Press start and try scanning the image below"` | Clarify `"click Enable. This will start the chosen scanner"` so it matches the control list: `Enable` activates the dedicated scanner button and makes `Start` active, while `Start` begins scanning. Ask engineering to verify hardware-trigger vs `Start` behavior on Enterprise Browser 3.3 separately from CC600 device compatibility. |
   | 6 · `SHOW-DW-SOFTSCAN` | `datawedge` · `DataWedge 15.0` | `DOCUMENTATION_REVIEW_CANDIDATE` · `STATE_TROUBLESHOOTING_VERIFICATION` (`hasExactEditionEvidence: true`, `answerability: 'COMPLETE'`, `humanFindApply: 'FRAGMENTED_MULTI_PAGE'`) | `urn:zebra-adhoc:ADHOC-show-dw-softscan` (explicit DataWedge 15.0 question) · `research-platform/frontend/document-reader/soft-scan-trigger15/original.html` | `https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/#soft_scan_trigger` (`E1`, `SOFT_SCAN_TRIGGER`): `"Soft scan trigger commands might be ignored if the scanner is busy at the time a command is executed."` + `"Zebra recommends using the SCANNER_STATUS parameter of the NOTIFICATION API to signal that the scanner is ready."` · `https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/#resultcodes` (`E2`, `Result Codes`): `"DataWedge returns the following error codes if the app includes the intent extras SEND_RESULT and COMMAND_IDENTIFIER to enable the app to get results using the DataWedge result intent mechanism. See Example, below."` | Link the `Result Codes` `Example` reference directly to the page's result-handling section (`#generateandreceiveresults`) and remind readers to check `SCANNER_STATUS` via the Notification API before sending `SOFT_SCAN_TRIGGER` with `SEND_RESULT` and `COMMAND_IDENTIFIER`. Ask engineering to confirm whether all listed error codes apply to `SOFT_SCAN_TRIGGER` on DataWedge 15.0. |

   - **Verified Pattern & KPI Closure**: `synthesizeCrossCasePatterns(BUILTIN_ZEBRA_SHOWCASE_RUN.caseLedger, [])` MUST yield:
     - `totalUniqueCases === 6`, `reviewCandidateCount === 4`, `noChangeCount === 1`, `unresolvedCount === 1`, `establishedCandidatePatterns === 2`:
       1. `CONTRACT_TERMINOLOGY_CONSISTENCY`: `2` independent cases (`SHOW-SN-FILEMGR`, `SHOW-DW-GETCONFIG`), `distinctProducts: ['stagenow', 'datawedge']`, `patternScope: 'CROSS_PRODUCT_PATTERN_CANDIDATE'`
       2. `STATE_TROUBLESHOOTING_VERIFICATION`: `2` independent cases (`SHOW-EB-FEATUREDEMO`, `SHOW-DW-SOFTSCAN`), `distinctProducts: ['enterprise-browser', 'datawedge']`, `patternScope: 'CROSS_PRODUCT_PATTERN_CANDIDATE'`

3. **Auto-Load, Status Pill, Showcase Guards & Human Review Invariants (`console-ui.mjs`)**:
   - **Deterministic Auto-Load Gate in `initConsole()` Phase 2**:
     - Track `const usedCustomStoreOpener = typeof openRunStoreFn === 'function';`.
     - Auto-load `cloneBuiltinShowcaseRun()` **ONLY** when `!usedCustomStoreOpener && typeof globalThis.indexedDB !== 'undefined'` AND real `indexedDB` `runStore.listRuns()` returns `runs.length === 0`.
     - Existing unit tests injecting `openRunStoreFn: async () => null` (or a mock store) remain 100% deterministic with `activeRun === null`.
   - **Critical `#run-status-pill` Guard (Protects `e2e_chrome_campus.py`)**:
     - In `applyRunToUi(run)`: when `run?.isBuiltinShowcase === true`, set `#run-status-pill` strictly to `Ready` with neutral tone (`setStatusPill($('run-status-pill'), 'Ready', 'neutral')`) — **NEVER `"Review Ready"`** so `e2e_chrome_campus.py`'s `wait_for_run_completion()` never false-triggers on a showcase boot.
     - Set `#live-progress-sentence` to `"Exploring Sample Study · 6 Verified Zebra Examples. Ask a question above or open Report & Replies."` and show an explicit `"Sample Study · 6 Verified Zebra Examples"` badge in `#editorial-preview-summary` and `#universe-counts-pill`.
     - Never show the `"Analysis complete..."` `#workbench-feedback` banner for `run.isBuiltinShowcase === true`.
   - **Disabled Live-Mutation Controls & Saved Analysis Selector Guards**:
     - In `applyRunToUi(run)`: disable `#btn-retry-stage` and `#btn-append-followup` whenever `run?.isBuiltinShowcase === true`, and guard both click handlers (`if (state.activeRun?.isBuiltinShowcase) return;`) so they never invoke `orchestrator.retryStage` / `appendFollowupCases` against an unpersisted showcase ID.
     - In `refreshRunHistorySelector()`: ALWAYS include `<option value="showcase-zebra-verified-6case">Sample Study · 6 Verified Zebra Examples (Built-in)</option>` even when `typeof indexedDB === 'undefined'` or `runs.length === 0` (selected when `activeRun?.isBuiltinShowcase === true`).
     - In `#select-run-history`'s `change` handler: short-circuit `if (id === BUILTIN_SHOWCASE_RUN_ID) { await loadBuiltinShowcaseAction(); return; }` BEFORE calling `openHarnessRunStore`.
     - Disable `#select-run-history` and `#btn-load-showcase` whenever a live run is active (`Boolean(state.runningRunId)` or `run?.status === 'RUNNING'`) so users cannot switch to the showcase and hide `#run-transport-row` mid-run.
     - Export buttons (`.html/.md/.csv/.xlsx/.json`) operate normally on in-memory `state.activeRun`; workspace backup/clear buttons operate strictly on persisted `indexedDB` stores and never mutate `BUILTIN_ZEBRA_SHOWCASE_RUN`.
   - **Safe Human Review on Built-in Showcase (`renderCaseCards`)**:
     - When a user clicks any reviewer adjudication button while `run.isBuiltinShowcase === true`, do **NOT** call `runStore.recordHumanReview(run.runId, ...)`.
     - Instead, clone `run` in memory, append `{ seq: next.humanReviews.length + 1, caseId: c.id, decision: code, note: cleanNote, timestamp: new Date().toISOString() }`, recompute `next.patterns = synthesizeCrossCasePatterns(next.caseLedger, next.humanReviews)`, call `await applyRunToUi(next)`, and call existing `showTransientToast("Saved review choice in this sample preview (this session only — run a live audit to save permanently).")` (which renders inside `#studio-live-toast` and never duplicates into `#workbench-feedback`).

---

### 2.2 Frictionless 2-Click `Ask & Audit` UX + Natural Plain-English Formatters (`harness.html`, `console.css`, `universe-model.mjs`, `console-ui.mjs`, `harness-exporter.mjs`)

1. **Above-the-Fold Consent, Hidden Phantom-Title Guard & 380px Side Panel Compression (`harness.html`, `console.css`, `console-ui.mjs`)**:
   - Move `<label id="consent-callout-box" class="consent-box"><input id="input-public-consent" type="checkbox"><span>Use public Zebra forum posts and public TechDocs only.</span></label>` and `#inline-consent-prompt` (`hidden`) **directly below `.mode-switch` and ABOVE both `#quick-triage-card` and `#batch-audit-card`** inside `.workbench-panel`. This guarantees `consentBoxRect.bottom <= submitBtnRect.top` for BOTH `#btn-run-quick-triage` (Mode 1) and `#btn-launch-run` (Mode 2) at every viewport width (`360px`–`1460px`).
   - Update `console-ui.mjs:957` prompt copy from `"Confirm public Zebra sources below before starting."` → `"Confirm public Zebra sources above before starting."`.
   - Wrap the optional Short Summary field in `<div id="quick-triage-title-group" class="field-group" hidden>` around `<label for="quick-triage-title">` and `<input id="quick-triage-title" type="text">`, reclaiming ~68px above the fold in `380px` Side Panels while keeping `#quick-triage-title` in DOM for sample loaders and existing tests. **Phantom-Title Guard**: on `#quick-triage-question` `input` events, clear `$('quick-triage-title').value = ''` (and on submit when `$('quick-triage-title-group')?.hidden` is true, use `$('quick-triage-title').value` only when matching the last loaded sample or derive the title from `#quick-triage-question`), so loading a sample then typing a custom question NEVER submits a stale hidden sample title.
   - Wrap `#btn-pause-run`, `#btn-resume-run`, and `#btn-cancel-run` inside `<div id="run-transport-row" class="btn-row" hidden>`. In `applyRunToUi(run)`:
     ```js
     const showTransport = Boolean(run && !run.isBuiltinShowcase && (run.status === 'RUNNING' || run.status === 'PAUSED'));
     const transportRow = $('run-transport-row');
     if (transportRow) transportRow.hidden = !showTransport;
     ```
     Null-guard all new optional DOM nodes (`#quick-triage-title-group`, `#run-transport-row`, `#btn-load-showcase`, `#btn-instant-lint`, `#instant-lint-card`, `#select-uni-jump`, `#uni-node-diff`) throughout `console-ui.mjs` so unmodified `studio-ui-v58.test.mjs` and `studio-ui-v59.test.mjs` mock DOMs pass untouched.
   - Add `<button id="btn-load-showcase" class="btn-sm" type="button">Explore 6-Case Verified Study</button>` inside `#batch-audit-card`'s `Sample Studies` row (wired to `loadBuiltinShowcaseAction()`). Inside `renderExecutiveBriefDom(summaryEl, null, { doc, clipboard, onLoadShowcase })`, render an empty-report CTA button (`data-action="load-showcase"`, `"Explore 6-Case Verified Study"`) wired to `onLoadShowcase` (passed as `loadBuiltinShowcaseAction` by `console-ui.mjs`, keeping isolated unit tests decoupled).

2. **Natural Plain-English Edition & Verification Formatters (`universe-model.mjs`, `console-ui.mjs`)**:
   - Export `formatHumanEditionLabel(rawEdition)` from `universe-model.mjs` (pure, idempotent):
     1. If `rawEdition == null || !String(rawEdition).trim()`, return `''` (preserving callers' `|| 'Not specified'` fallbacks).
     2. Trim and strip leading `/^Reported\s+/i`.
     3. Match `/^Unverified\s+latest\s+(.+?)\s+([0-9][0-9A-Za-z._-]*)\s*\(user omitted version\)$/i` FIRST → `${humanizeProduct(prod)} ${ver} (version not stated — checked latest)`.
     4. Replace `/;\s*patch or platform family unverified/gi` → `' (exact patch/platform unconfirmed)'` (preserving platform ambiguity on bare `emdk` audit cases).
     5. Apply longest-first word-bounded product replacements:
        - `/\bemdk[- ]for[- ]xamarin\b/gi` → `'EMDK for .NET / Xamarin'`
        - `/\bemdk[- ]for[- ]android\b/gi` → `'EMDK for Android'`
        - `/\benterprise[- ]browser\b/gi` → `'Enterprise Browser'`
        - `/\benterprise\s+home\s+screen\b/gi` or `/\behs\b/gi` → `'Enterprise Home Screen'`
        - `/\bdatawedge\b/gi` → `'DataWedge'`
        - `/\bstagenow\b/gi` → `'StageNow'`
        - `/\bemdk\b(?!\s+for\b)/gi` → `'EMDK'`
     6. Example: `"Reported emdk 7.6.10; patch or platform family unverified"` → `"EMDK 7.6.10 (exact patch/platform unconfirmed)"`.
     7. Wire `formatHumanEditionLabel()` into `buildKnowledgeUniverseGraph`, `buildExecutiveBriefViewModel`, `buildHarnessEditorialHtmlReport` (`casesHtml` & `negControlsHtml`), and `renderCaseCards` (preserving raw `c.edition` inside CSV/XLSX/Markdown machine exports).
   - Export `formatPlainVerificationNote(rawReason)` from `universe-model.mjs` (remove the duplicate local definition in `console-ui.mjs` and import + re-export from `universe-model.mjs`):
     1. Run specific phrase normalizations FIRST (preventing `"independent check note verified"` and avoiding `:.` punctuation collisions):
        - `/\b(?:stateless\s+)?Goldfish(?:\s+Reviewer)?\s+counterexamples?(?:\s+verified)?\s*[:.]?\s*/gi` → `'Independently verified against official TechDocs: '`
        - `/\bAnalyst\s+and\s+(?:stateless\s+)?Goldfish(?:\s+Reviewer)?\s+converged\b/gi` → `'Independently verified against official TechDocs'`
        - `/\bindependent\s+check\s+note\s+verified\b/gi` → `'Independently verified against official TechDocs'`
        - `/\bcounterexamples?\b/gi` → `'conflicting quote'` (retains cleanup for any non-Goldfish counterexample wording).
     2. Run `sanitizeVisibleDisplayText()`.
     3. Apply **word-bounded, case-sensitive** ID conversions (NEVER corrupting device codes like `CC600`!):
        - `/\bE(\d+)\b/g` → `'source #$1'`
        - `/\bC(\d+)\b/g` → `'claim #$1'`
        - `/\bG(\d+)\b/g` → `'rule #$1'`
     4. Collapse duplicate colons/spaces and strip any trailing orphaned colon (`replace(/:\s*$/, '')`).

3. **Clean Quote Disclosure, Unified `UNRESOLVED` Copy-Reply Gating & Exact Track A ↔ Track B Executive Brief Contract (`harness-exporter.mjs`, `universe-model.mjs`, `console-ui.mjs`)**:
   - **Deduplicated Quote Disclosure (`renderCaseCards` in `console-ui.mjs`)**:
     - Deduplicate `c.verifiedClaims` by normalized claim text (`normText`), **merging distinct valid citations** (deduped by `${cit.evidenceId}|${cit.url}|${cit.quote}`) across duplicate entries so no verified quote is dropped.
     - Keep `<details class="case-quotes-details">` collapsed by default with `<summary>View verified source quotes (${distinctClaims.length})</summary>`.
     - Inside `.case-quotes-details`, render the first `Math.min(3, distinctClaims.length)` claims inside `<ul class="claim-list">`; when `distinctClaims.length > 3`, render a sibling `<details class="more-quotes-details"><summary>Show all ${distinctClaims.length} verified quotes (${distinctClaims.length - 3} more)</summary><ul class="claim-list">...remaining claims...</ul></details>` (preserving `.case-quotes-details .claim-list button` for all tests and screenshot capture).
   - **Single Unified `canCopyReply` Rule Across ALL 3 Views (`harness-exporter.mjs`, `universe-model.mjs:613`, `console-ui.mjs:1828`)**:
     - **One rule everywhere**: `const hasVerifiedCitations = validCitations.length > 0 && c.answerability !== 'INSUFFICIENT' && eff.effectiveDisposition !== 'UNRESOLVED';` (using `c._eff.effectiveDisposition` in `renderCaseCards` at `console-ui.mjs:1828` and `eff.effectiveDisposition` in `buildKnowledgeUniverseGraph` at `universe-model.mjs:613` and `buildExecutiveBriefViewModel` in `harness-exporter.mjs`).
     - Because Read-Only `computeEffectiveCaseDisposition` (`domain-skills.mjs:1316`) maps `NEEDS_ENGINEERING_CHECK` reviewer overrides to `effectiveDisposition = 'UNRESOLVED'`, marking a `PARTIAL` showcase case `NEEDS_ENGINEERING_CHECK` automatically disables its `Copy Reply` button across Executive Brief, Case Card, and Knowledge Map inspector — keeping all 3 surfaces 100% consistent and keeping `readyReplyCount <= reviewCandidateCount + noChangeCount` as a mathematical invariant!
   - **Exact Cross-Track Schema for `buildExecutiveBriefViewModel(run)` (`harness-exporter.mjs` → `console-ui.mjs`)**:
     - Returns `null` when `!run`. When `run` is present, returns all existing properties PLUS:
       - `readyReplyCount: number` — count of deduplicated cases passing the unified `canCopyReply` rule (`validCitations.length > 0 && c.answerability !== 'INSUFFICIENT' && eff.effectiveDisposition !== 'UNRESOLVED'`).
       - `isBuiltinShowcase: Boolean(run.isBuiltinShowcase)`
       - `showcaseLabel: run.isBuiltinShowcase ? sanitizeVisibleDisplayText(run.showcaseLabel || 'Sample Study · 6 Verified Zebra Examples') : null`
       - `takeaways: Array<{ id: 'rules' | 'clarifications' | 'answers', title: string, detail: string }>` (always exactly 3 plain-English items rendered in `.exec-takeaways-list` above the 4 `.exec-brief-card` cards, and mirrored in `buildHarnessEditorialHtmlReport`):
         1. `{ id: 'rules', title: 'Recurring Writing Rules', detail: ... }` — lists human theme names from `formatHumanPatternRow()` when `establishedCandidatePatterns > 0`, or `"No cross-case writing patterns yet — verify more exact-version questions to spot shared trends."` when `0`.
         2. `{ id: 'clarifications', title: 'Pages to Clarify (Before vs. After)', detail: ... }` — states `${reviewCandidateCount}` exact-version TechDocs sections ready for editorial review when `> 0`, or `"No TechDocs wording edits proposed in this study."` when `0`.
         3. `{ id: 'answers', title: 'Questions Answerable Today Without Editing Docs', detail: ... }` — summarizes `${noChangeCount}` already-clear TechDocs answers (1-click Copy Reply, leave pages unchanged) alongside `${unresolvedCount}` version/device holds.
     - On each `caseRow`, expose `hasVerifiedCitations: canCopyReply` and `copyableCitedReply: canCopyReply ? ... : null` (`Zebra_EMC_Run_Audit.json` displays `READY REPLIES: 1 / 9` and `No Verified Citation to Copy` on all 8 `UNRESOLVED` rows — zero contradiction across Summary, Case Cards, HTML Export, and Knowledge Map!).
     - Update `buildHarnessEditorialHtmlReport()` (`harness-exporter.mjs:873`) to use `brief.readyReplyCount` (NOT `caseRows.filter(r => r.hasVerifiedCitations).length` without the `UNRESOLVED` guard), render `brief.takeaways`, display a non-button `Sample Study` badge when `brief.isBuiltinShowcase`, and apply `formatHumanEditionLabel()` in `casesHtml` / `negControlsHtml`.
     - **Exact Preserved `cards[0..3]` Contract**:
       - `cards[0]`: `{ id: 'outcome-2-ready', eyebrow: 'READY REPLIES', value: `${readyReplyCount} / ${totalUniqueCases}` }` (`5 / 6` on Showcase, `1 / 9` on Audit).
       - `cards[1]`: `{ id: 'outcome-1-action', eyebrow: 'DOC CLARIFICATIONS', value: `${reviewCandidateCount}` }` (`4` on Showcase, `0` on Audit).
       - `cards[2]`: `{ id: 'negative-controls', eyebrow: 'ALREADY CLEAR', value: `${noChangeCount}` }` (`1` on Showcase, `1` on Audit).
       - `cards[3]`: `{ id: 'patterns-and-cost', eyebrow: 'PATTERNS & COST', value: `${establishedCandidatePatterns} · $0/mo` }` (`2 · $0/mo` on Showcase, `0 · $0/mo` on Audit; `detail` uses clean singular/plural wording, e.g. `"2 recurring writing rules across products · 1 held for version check · Local Browser Storage"` or `"1 recurring writing rule · 0 held for version check · Local Browser Storage"`).
     - When `run != null`, `renderExecutiveBriefDom` renders ZERO extra `<button>` elements inside `summaryEl` beyond the per-case Copy buttons (preserving `studio-ui-v58.test.mjs:908` `copyButtons.length === 2`); the `data-action="load-showcase"` button renders ONLY when `run == null`, and the `Sample Study` badge renders as a non-button `<span>`.

---

### 2.3 Zero-Key Deterministic Quick Guide Checker (`browser-harness/extension/doc-linter.mjs` + Progressive-Disclosure `#instant-lint-card`)

Inspired by deterministic docs linters (**Vale**, **`afdocs`**, **Swimm**), **without** requiring any AI API key, server, database, or repository write token:

1. **Pure ES Module Contract (`browser-harness/extension/doc-linter.mjs`, Track A)**:
   - Zero DOM/Canvas/`window`/`indexedDB` globals, zero network calls, zero API key required, zero `FORBIDDEN_DEV_TOKENS` (even inside comments), zero ASCII `"->"` string literals, zero `innerHTML`. Automatically bundled into CWS Pure & Firefox ZIPs when imported by `console-ui.mjs`.
   - Exported functions:
     - `export function extractLintInputFromHtml(html, url = '', { doc = null } = {})`:
       - When `doc` (via existing `createInertHtmlDocument` in `console-ui.mjs`) is provided, extracts `title`, `bodyText`, `codeSnippets` (`<pre>`, `<code>` blocks), `links` (`<a href>`), `anchors` (`[id]`), and `bannerEdition` (from `<title>`, `<h1>`, `.page-title`, or edition banner elements) safely with zero script execution.
       - When `doc == null` (Node unit tests), uses safe regex/entity-unescape extraction stripping `<script>`/`<style>` blocks and tags (never `eval` or `innerHTML`).
     - `export function lintOfficialGuideText({ url = '', title = '', bodyText = '', codeSnippets = [], links = [], bannerEdition = '' })`:
       - Runs **4 proven Zebra deterministic writer rules** (`checksRun: 4`) and returns:
         ```js
         {
           url: string,
           checkedAt: string, // ISO timestamp
           status: 'CLEAR' | 'NEEDS_REVIEW',
           counts: { total: number, high: number, medium: number },
           checksRun: 4,
           findings: Array<{
             id: string,                    // deterministic e.g. 'lint:symbol-name-mismatch:1'
             ruleId: 'symbol-name-mismatch' | 'edition-banner-mismatch' | 'unpinned-latest-link' | 'direction-field-conflict',
             severity: 'HIGH' | 'MEDIUM',
             title: string,                 // plain English, zero jargon/acronyms
             detail: string,                // plain English explanation
             verbatimEvidence: string,      // exact snippet from input page
             suggestedAction: string,       // concrete edit for writer
           }>,
         }
         ```
       - **Rule 1 — `symbol-name-mismatch` (`HIGH`)**: Extracts `com.symbol.datawedge.api.*` extra names across prose/tables (`bodyText` minus code snippets) vs `codeSnippets`; flags pairs where one swaps the `RESULT_` prefix/suffix around the same root command (e.g., `GET_CONFIG_RESULT` vs `RESULT_GET_CONFIG`, directly verified against archived `7e8b2b862fb3eec6b614736d.html`!).
       - **Rule 2 — `edition-banner-mismatch` (`HIGH`)**: Parses URL edition path segment `/\/(\d+)-(\d+)(?:\/|$)/` and compares `major.minor` against dominant edition marker in `title` / `bannerEdition` (ignoring patch suffixes like `.1` or `.10`); flags mismatch (e.g., URL `/3-1/` with title `"Enterprise Browser 3.3"`).
       - **Rule 3 — `unpinned-latest-link` (`MEDIUM`)**: When `url` is a versioned TechDocs page (`/\d+-\d+/`), scans `links` for internal `https://techdocs.zebra.com/<product>/latest/...` URLs and flags each unpinned reference (suggesting pinning to the explicit edition path).
       - **Rule 4 — `direction-field-conflict` (`HIGH`)**: Flags sections where a destination/target field (`Target URI` or upload-to-remote-server wording) is paired with `"URI of the source file"` input rule text (directly verified against archived `stagenow-filemgr54/original.html`!).
     - `export function formatLintReportMarkdown(result)`: produces a crisp plain-English Markdown writer checklist (1-click Copy Writer Checklist; zero jargon, zero acronyms, zero ASCII `"->"`).
     - `export const LINT_SAMPLE_GUIDES`: frozen array of **2 compact verbatim sample excerpts** (`StageNow 5.4 File Manager Target URI` + `DataWedge 15.0 Get Config`) grounded in the local archives so users without an open TechDocs tab can test Quick Guide Check offline in 1 click (0 dev tokens, 0 external network calls!).

2. **Progressive-Disclosure UI Integration (`harness.html`, `console.css`, `console-ui.mjs`, Track B)**:
   - Add a subtle secondary button `<button id="btn-instant-lint" class="btn-sm" type="button">Quick Guide Check (No Key)</button>` inside `#quick-triage-samples`'s parent header row (next to `"Try a Sample Question"`, staying compact on `380px` Side Panels).
   - Render `<section id="instant-lint-card" class="panel instant-lint-card" hidden aria-label="Quick Guide Check">` inside `.console-grid` left column (right below `.workbench-panel`, `hidden` by default = zero clutter on idle boot!).
   - Inside `#instant-lint-card`:
     - Header + status pill (`All 4 Checks Clear` or `N Issues Flagged`) + close button (`#btn-close-instant-lint`),
     - 1-click sample buttons (`Test StageNow 5.4 Sample`, `Test DataWedge 15.0 Sample`) plus `Check Open TechDocs Tab` (reusing existing `CAPTURE_TECHDOCS_TAB` — **zero new manifest permissions**!),
     - Clean findings list showing severity pill, plain-English title, verbatim quote block, suggested writer edit, and `#btn-copy-lint-checklist` (`Copy Writer Checklist` calling `formatLintReportMarkdown(result)`).
   - **Strict Hygiene & Null-Safety**: Zero `innerHTML`, zero inline `style=""`, 100% WCAG 2.1 AA across all 8 `(theme, scheme)` modes, 100% `AC-NO-JARGON` compliant (avoid `API`, `URL`, `ID`, `CSP`, `L1`, etc. in chrome labels where plain English works; quote verbatim TechDocs code tokens cleanly), and null-guarded for unmodified `studio-ui-v58/v59.test.mjs` mock DOMs.

---

### 2.4 True `Sunlit Paper 2.0 / Midnight Ink 2.0` Tokens & Living 3D Knowledge Observatory (`console.css`, `universe-model.mjs`, `universe-canvas.mjs`, `console-ui.mjs`, `harness.html`)

1. **Mathematically Verified `Sunlit Paper 2.0 / Midnight Ink 2.0` WCAG 2.1 AA Palette (`console.css`, `universe-model.mjs`, `universe-canvas.mjs`, `console-ui.mjs`, `harness-exporter.mjs`)**:
   - Preserve exact `data-theme="klein|orange|lime|yellow"` and `data-scheme="light|dark"` selectors, all `--status-ok/warn/danger*` variables, Emil `150ms cubic-bezier(0.23, 1, 0.32, 1)` exact-property motion, `:active` `scale(0.98)`, subtle light card shadow (`--shadow-card: 0 1px 2px rgba(18, 20, 23, 0.04), 0 6px 18px rgba(18, 20, 23, 0.025);`, `none` in dark mode), and `0px` horizontal overflow across `360/380/1280/1440/1460px`.
   - **Verified CSS Token Matrix** (0 WCAG 2.1 AA failures: text `>= 4.86:1` light / `>= 5.60:1` dark; `--brand-on` `>= 5.61:1` light / `>= 8.02:1` dark; `--status-*` `>= 5.03:1` light / `>= 6.80:1` dark; `--line-strong` `>= 3.92:1` light / `>= 3.69:1` dark):

     | Theme · Scheme | `--ground` | `--paper` | `--paper-2` | `--ink` | `--text-body` | `--text-muted` | `--line` | `--line-strong` | `--brand` | `--brand-hover` | `--brand-on` | `--brand-soft` |
     |---|---|---|---|---|---|---|---|---|---|---|---|---|
     | `klein` · `light` | `#fafaf8` | `#fdfdfb` | `#f3f3ef` | `#121417` | `#2c3038` | `#5a606d` | `#d5d5ce` | `#767980` | `#002fa7` | `#001d6b` | `#fdfdfb` | `#ebf0fc` |
     | `klein` · `dark` | `#121417` | `#181b20` | `#1c2027` | `#eceae4` | `#d5d7dd` | `#9ca3b0` | `#2d323b` | `#757d8c` | `#8ab0ff` | `#c2d6ff` | `#121417` | `#212b3d` |
     | `orange` · `light` | `#f8f5f0` | `#fdfbf8` | `#f1ece4` | `#161311` | `#2f2a26` | `#5b534c` | `#d8cfc5` | `#786f66` | `#a84a28` | `#82361b` | `#fdfdfb` | `#fbeee8` |
     | `orange` · `dark` | `#151210` | `#1c1815` | `#241f1b` | `#f2ede6` | `#ddd5cb` | `#aba093` | `#383029` | `#827669` | `#e8957e` | `#f5b29e` | `#151210` | `#331f18` |
     | `lime` · `light` | `#f5f8f6` | `#fbfdfc` | `#ebf2ee` | `#101815` | `#24332d` | `#4c5f57` | `#cddbd4` | `#677a72` | `#1f6354` | `#15473c` | `#fdfdfb` | `#eaf4f0` |
     | `lime` · `dark` | `#101614` | `#161f1c` | `#1d2824` | `#ebf2ee` | `#d1dfd8` | `#9ab0a6` | `#2b3a34` | `#70877d` | `#6fc7ae` | `#93d9c5` | `#101614` | `#192e28` |
     | `yellow` · `light` | `#f9f7f1` | `#fdfcf8` | `#f2eee2` | `#17140d` | `#312a1c` | `#5c523e` | `#dbd3be` | `#7a705a` | `#8c5a18` | `#6c4410` | `#fdfdfb` | `#fbf4e4` |
     | `yellow` · `dark` | `#15130e` | `#1c1912` | `#242017` | `#f4f0e4` | `#dfd8c6` | `#afa58d` | `#393324` | `#857b64` | `#e5be73` | `#f2d396` | `#15130e` | `#312714` |

   - **Semantic Status Tokens (`:root` / `:root[data-scheme="dark"]`)**:
     - Light: `--status-ok: #1f6354`, `--status-ok-bg: #eaf4f0`, `--status-ok-hover-fg: #15473c`, `--status-ok-hover-bg: #d7eae3`, `--status-warn: #8c5a18`, `--status-warn-bg: #fbf4e4`, `--status-danger: #a84a28`, `--status-danger-bg: #fbeee8`, `--status-danger-hover-fg: #82361b`, `--status-danger-hover-bg: #f5dcd1`.
     - Dark: `--status-ok: #6fc7ae`, `--status-ok-bg: #152924`, `--status-ok-hover-fg: #8cd8c2`, `--status-ok-hover-bg: #1c3730`, `--status-warn: #e5be73`, `--status-warn-bg: #2e2415`, `--status-danger: #e8957e`, `--status-danger-bg: #331d17`, `--status-danger-hover-fg: #f2b09e`, `--status-danger-hover-bg: #42251d`.
   - **Canvas, Model, Chart & SVG Stage Palettes**:
     - `formatHumanDisposition(disposition)` (`universe-model.mjs`): light mineral inks `{ fixes: '#a84a28', ready: '#1f6354', info: '#8c5a18', analyzing: '#002fa7' }`.
     - `UNIVERSE_CANVAS_PALETTES.light`: `{ fixes: '#a84a28', ready: '#1f6354', info: '#8c5a18', analyzing: '#002fa7', guide: '#002fa7', quarantined: '#8c5a18', pattern: '#4e4480' }` (min `4.86:1` on all light surfaces; white glyphs `>= 5.71:1`).
     - `UNIVERSE_CANVAS_PALETTES.dark`: `{ fixes: '#e8957e', ready: '#6fc7ae', info: '#e5be73', analyzing: '#8ab0ff', guide: '#8ab0ff', quarantined: '#e5be73', pattern: '#b6addf' }` (min `6.54:1` on all dark surfaces; `#121417` glyphs `>= 7.94:1`; dark backdrop `#121417`).
     - `ANALYTICS_BAR_PALETTES.light`: `{ track: '#e6e6e1', label: '#2c3038', num: '#5a606d', ikb: '#002fa7', orange: '#a84a28', okCol: '#1f6354', limeCol: '#1f6354', yellowCol: '#8c5a18', neutral: '#5a606d' }` (min `4.56:1` on track).
     - `ANALYTICS_BAR_PALETTES.dark`: `{ track: '#252a33', label: '#d5d7dd', num: '#9ca3b0', ikb: '#8ab0ff', orange: '#e8957e', okCol: '#6fc7ae', limeCol: '#6fc7ae', yellowCol: '#e5be73', neutral: '#9ca3b0' }` (min `5.68:1` on track).
     - `stageVisualPalette(status, isCurrent, scheme)` (`console-ui.mjs`, verified `fg/fill >= 7.42:1`, `stroke_min >= 3.67:1`):
       - Light: `COMPLETED` `{ fill:'#eaf4f0', stroke:'#1f6354', fg:'#15473c', badgeBg:'#d7eae3' }`, `RUNNING` `{ fill:'#ebf0fc', stroke:'#002fa7', fg:'#001d6b', badgeBg:'#d7e2fa' }`, `PAUSED` `{ fill:'#fbf4e4', stroke:'#8c5a18', fg:'#6c4410', badgeBg:'#f4e5c4' }`, `FAILED`/`OUTCOME_UNKNOWN` `{ fill:'#fbeee8', stroke:'#a84a28', fg:'#82361b', badgeBg:'#f5dcd1' }`, `SKIPPED` `{ fill:'#f3f3ef', stroke:'#767980', fg:'#2c3038', badgeBg:'#e6e6e1' }`, `PENDING` `{ fill:'#fdfdfb', stroke:'#767980', fg:'#121417', badgeBg:'#f3f3ef' }`.
       - Dark: `COMPLETED` `{ fill:'#152924', stroke:'#6fc7ae', fg:'#d9f4ec', badgeBg:'#1c3730' }`, `RUNNING` `{ fill:'#1b2538', stroke:'#8ab0ff', fg:'#e1ebff', badgeBg:'#23324d' }`, `PAUSED` `{ fill:'#2e2415', stroke:'#e5be73', fg:'#faecc8', badgeBg:'#3f311c' }`, `FAILED`/`OUTCOME_UNKNOWN` `{ fill:'#331d17', stroke:'#e8957e', fg:'#fce1d9', badgeBg:'#452820' }`, `SKIPPED` `{ fill:'#1c2027', stroke:'#757d8c', fg:'#c4cad4', badgeBg:'#252a33' }`, `PENDING` `{ fill:'#181b20', stroke:'#757d8c', fg:'#eceae4', badgeBg:'#1c2027' }`.
     - `THEME_CANVAS_TOKENS` (`console-ui.mjs`), `.legend-*`/`.swatch-dot-*` (`console.css`), and standalone Editorial HTML (`harness-exporter.mjs`) match the exact table above.

2. **Living 3D Knowledge Observatory, ASCII `->` Cleanup & Exact Track A ↔ Track B `curvedLinks` Contract (`universe-model.mjs`, `universe-canvas.mjs`)**:
   - **Pre-Existing ASCII `->` Cleanup (`universe-model.mjs:547,706,745,781`)**: Replace all 4 existing template literals using ASCII `"->"` (`` `edge:sun->${qId}` ``, `` `edge:${caseNodeId}->${moonId}` ``, `` `edge:${patternId}->${targetNodeId}` ``) with `:` (`` `edge:sun:${qId}` ``, etc.) and use `:` in all new `curvedLinks` IDs so `studio-ui-v60.test.mjs`'s zero-ASCII-`"->"` scan passes cleanly.
   - **Exact `curvedLinks` & `revisionDiff` Schema (`universe-model.mjs`)**:
     - `buildKnowledgeUniverseGraph()` preserves existing `edges` (with `:` IDs) AND emits `curvedLinks`:
       ```js
       {
         id: string,           // unique link id using ':' (NEVER '->')
         kind: 'pattern' | 'citation' | 'quarantine' | 'product',
         from: string,         // source node id (or graph.sun.id)
         to: string,           // destination node id
         lift: number,         // world-space vertical midpoint elevation (pattern 0.20, citation 0.14, quarantine 0.12, product 0.10)
         dashed: boolean,      // true for 'quarantine', false for pattern/citation/product
         activePulse: boolean, // true for pattern/citation, and for product when isRunning === true; false for quarantine
         colorKey: 'pattern' | 'guide' | 'quarantined' | 'analyzing',
         lensTags: string[],   // pattern: ['all','patterns'], citation: ['all','guides'], quarantine: ['all','guides'], product: ['all']
       }
       ```
     - `revisionDiff` on Question nodes: populated ONLY when `eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && c.proposedRevisionDraft`; otherwise `null`:
       ```js
       {
         sectionHeading: string,      // sanitized proposedRevisionDraft.sectionHeading
         originalExcerpt: string,     // sanitized proposedRevisionDraft.originalExcerpt
         proposedWording: string,     // sanitized proposedRevisionDraft.proposedWording
         engineeringQuestion: string, // sanitized proposedRevisionDraft.engineeringVerificationQuestion || ''
         targetUrl: string,           // proposedRevisionDraft.targetUrl || ''
       }
       ```
     - `revisionDiff` on Pattern nodes: copied from the first supporting case that has a non-null `revisionDiff` (otherwise `null`).
   - **Pure-Canvas 3D Craft & Single-Source Link Rendering (`universe-canvas.mjs`)**:
     - **Single-Source Fallback (Zero Double-Draw)**: Render `const links = Array.isArray(g.curvedLinks) && g.curvedLinks.length ? g.curvedLinks : (g.edges || []);` — NEVER draw both `curvedLinks` and `edges`! Skip any link whose `from` or `to` is absent from the projected node lookup map or whose `lensTags` excludes the active lens when `activeLens !== 'all'`.
     - **Paper Drop Shadows (`drawPaperShadow`) & `noopCtx` Safety**: Draw subtle directional soft shadow beneath Sun, Planet, and Pattern nodes with `depthLift = 0.75 + 0.5 * Math.max(0, Math.min(1, (z + 1) / 2))`, `ox = r * 0.18 * depthLift`, `oy = r * 0.24 * depthLift`, alpha `0.10` light / `0.24` dark. Guard `typeof ctx.ellipse === 'function'` with an `arc()` fallback and stick strictly to the 17 Canvas 2D primitives in `studio-ui-v59.test.mjs`'s `noopCtx` (`save`, `restore`, `setTransform`, `clearRect`, `fillRect`, `createRadialGradient`, `beginPath`, `closePath`, `arc`, `moveTo`, `lineTo`, `quadraticCurveTo`, `fill`, `stroke`, `setLineDash`, `measureText`, `fillText` — no unguarded `createLinearGradient`, `roundRect`, `translate`, or `rotate`).
     - **Mineral Printmaking Shading**: Radial highlight + rim stroke + concentric non-color status rings + colorblind-safe centered glyphs (`!`, `✓`, `?`, `×`).
     - **3D Curved Constellation Arcs & Travelling Pulses**: Project elevated 3D midpoint `(mx, my - lift, mz)` and stroke via `quadraticCurveTo` (dashed when `link.dashed === true`); highlight arcs touching `state.selectedId` or `state.hoveredId` (`lineWidth: 2.1`); animate travelling progress beads along `link.activePulse` links (`rate = g.isRunning ? 0.95 : 0.36`, paused cleanly under `prefers-reduced-motion: reduce` or `toggleMotion()`).
     - **Live Keplerian Signal Comet (Strictly Inside Outer Orbit Ring)**: Deterministic 5-step Newton-Raphson Kepler solver (`a = 0.56`, `e = 0.54`, `inc = 0.30` rad, `asc = 1.95` rad → maximum aphelion radius `a*(1+e) = 0.8624 < 0.94` at ALL yaw/pitch angles, never expanding `outerRingBounds`), drawing a 7-sample tapered mineral tail and bright head in 3D space. Accelerates smoothly during `graph.isRunning`; under `prefers-reduced-motion: reduce` or `toggleMotion()` pause, holds a crisp static pose at fixed mean anomaly `M = 0.85` rad so screenshots still display the observatory comet cleanly.
     - **Preserved Strict Lifecycles**: Single-active-canvas RAF (`syncActiveUniverseCanvases()`), `bfcache` safety, `ResizeObserver.disconnect()` on `destroy()`, and narrow `<= 420px` outer ring fit (`outerRingBounds` strictly inside `[6 .. w-6] × [6 .. h-6]`).

3. **Quick-Jump Selector & Inline Before/After Diff Inspector (`harness.html`, `console.css`, `console-ui.mjs`)**:
   - Inside `#universe-node-inspector`, add:
     - `<div class="field-group sky-jump-group"><label class="field-label" for="select-uni-jump">Quick-Jump Item</label><select id="select-uni-jump" aria-label="Jump to item in Knowledge Map"></select></div>`
     - `<div id="uni-node-diff" class="sky-diff-box" hidden></div>` right below `#uni-node-quote`.
   - `updateUniverseGraphs()` populates `#select-uni-jump` (null-guarded) using plain-English `AC-03`-clean `<optgroup>` labels (`Overview`, `Recurring Writing Rules`, `Questions`, `Official Guides`, `Held for Version Check`, `Products`), defaulting to `graph.sun.id`.
   - `#select-uni-jump`'s `change` handler calls a guarded `selectUniverseNodeFromJump(id)` helper (suppressing re-entrant change callbacks) that updates `fullUniverseCtrl?.selectNode(id)` and `miniUniverseCtrl?.selectNode(id)` cleanly.
   - `renderUniverseNodeInspector(node)` syncs `#select-uni-jump.value = node.id` (when present). Whenever `node.revisionDiff` is non-null, it clears and renders pure-DOM content inside `#uni-node-diff` (`hidden = false`):
     - Section header showing `revisionDiff.sectionHeading` (plain text, with a separate safe external `https://` link only when `targetUrl` is valid HTTPS — never exposing raw URLs as link text),
     - `.diff-col-original` (`What TechDocs Says Today` + `revisionDiff.originalExcerpt`),
     - `.diff-col-proposed` (`Suggested Clearer Wording` + `revisionDiff.proposedWording`), and
     - `.diff-col-question` (`Confirm with Engineering` + `revisionDiff.engineeringQuestion`, omitted cleanly when `engineeringQuestion` is empty).
     When `node.revisionDiff` is null, `#uni-node-diff` is emptied and `hidden = true`.

---

### 2.5 Three-Repository Release & Parity Contract (`0.60.0`)

1. **Repo 1 (`D:\Desktop\Northwestern University MSCS\[Project]\zebra-techdocs-practicum-handoff` → `1235357/zebra-techdocs-practicum` + Vercel)**:
   - **Parity & Packaging Scripts**:
     - Update `check_version_parity.py` default `--expected 0.60.0` and retired-version scan regex to `r"(?<![0-9.])v?0\.5[56789]\.(?:0|x)(?![0-9])"` (which already exempts `CHANGELOG.md` and archived `browser-harness/docs/*v0.58*/*v0.59*`).
     - Update `build_cws_release.py` (`VERSION = "0.60.0"` at `L63` plus `L3,18,19,1026`, Sunlit Paper 2.0 promo tiles `promo-small-440x280.png` & `promo-marquee-1400x560.png`, delete `v0.59.0-{cws,firefox}.zip`, build deterministic `v0.60.0-{cws,firefox}.zip` + `SHA256SUMS` bundling `showcase-run.mjs`, `doc-linter.mjs`, `universe-model.mjs`, `universe-canvas.mjs`).
     - Update `verify_cws_zip_and_capture_1280x800_screenshots` (`preserve_icons=True`) to remove the old `AUDIT_JSON_PATH` IDB seed and `Next`-page click, capturing the built-in 6-case Zebra Showcase directly on fresh boot across 7 regenerated store PNGs (plus preserved `icon-128.png`, `128×128` RGBA = 8 total `store-assets/*.png`):
       1. `screenshot-1-console-topology-1280x800.png` (`1280×800` RGB): `#view-console` (Sunlit Paper 2.0 `Ask & Audit` with consent above submit, hidden redundant title field, contextual transport hidden, `Quick Guide Check (No Key)` button, live 6-case mini 3D Observatory),
       2. `screenshot-2-zero-url-scout-1280x800.png` (`1280×800` RGB): `#view-universe` (3D Observatory with curved constellation arcs, Keplerian comet, Quick-Jump dropdown selecting `SHOW-SN-FILEMGR`, and inline before/after wording diff),
       3. `screenshot-3-analytics-charts-1280x800.png` (`1280×800` RGB): `#view-reports` (3 Executive Takeaways + non-contradictory KPI cards + Sunlit Paper 2.0 charts + 2 cross-product writing patterns),
       4. `screenshot-4-outcome-b-cases-1280x800.png` (`1280×800` RGB): `#view-reports` scrolled to `#heading-cases` Page 1/2 (showing `SHOW-SN-FILEMGR` before/after diff, `SHOW-DW-INTENT15` Docs Already Clear 1-click Copy Reply, and `SHOW-EHS-LINKREMOVAL` Needs Device Info restraint all in view),
       5. `screenshot-5-quote-provenance-1280x800.png` (`1280×800` RGB): `#view-reports` with `#quote-inspector-modal[open]` highlighting a verbatim quote from the 6-case showcase,
       6. `promo-small-440x280.png` (`440×280` RGB) & 7. `promo-marquee-1400x560.png` (`1400×560` RGB).
   - **Surgical Tab 4 Portal Update & Docs/Workflow Sync**:
     - Add a `--tab4-only` CLI flag to `build_final_vercel_portal.py` (invoked by Track C in Wave 2) that **skips** `generate_pdf()`, `.xlsx`/`.csv` copies, and `style.css` writes — touching ONLY `research-platform/frontend/document-reader/{index.html,harness-console-topology.png,harness-analytics-outcome-b.png}` (`crop_top=0`), while bumping script line `316` (`v0.60.0`) for parity without regenerating the locked Read-Only `Zebra_Final_Findings_20261207.pdf`.
     - Capture `docs/assets/{vercel-portal-hero.png,vercel-live-audit.png}` via ephemeral local `python -m http.server` + Playwright against `research-platform/frontend/document-reader/index.html` (writing zero temporary files inside `research-platform/`), and update `docs/assets/{hero-banner-dark.svg,hero-banner-light.svg}` to `v0.60.0` Sunlit Paper 2.0 / Midnight Ink 2.0 inks.
     - Update `.github/workflows/browser-harness-tests.yml:43-70` (bump `0.60.0` parity arg and ZIP paths; note `L46` already runs `node --test browser-harness/tests/*.test.mjs`, automatically picking up `studio-ui-v60.test.mjs` and `doc-linter.test.mjs`), `.github/ISSUE_TEMPLATE/bug_report.yml`, `README.md`, `STATUS.md`, `CHANGELOG.md`, `SECURITY.md`, `browser-harness/{README.md,LOAD-UNPACKED.md}`, `browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md`, and `browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md`.
   - **Chained Baseline Integrity (`HARNESS_V060_TRANSITIONS_20261223`)**:
     - Preserve `HARNESS_V059_TRANSITIONS_20261223`, `HARNESS_V059_ADDITIONS_20261223`, and `HARNESS_V059_REMOVALS_20261223` 100% immutably.
     - Chain `HARNESS_V060_TRANSITIONS_20261223` + `apply_harness_v060_transition` (raw LF `\n` byte SHA-1s) wired at **all 3** assertion sites per file (`preservation_expectations_public_reader_20261113`, nested `assertEqual`, and `test_current_exact_union_and_actual_bytes`) strictly in dependency order:
       1. `test_android_integration.py` (transitions for `README.md`, `STATUS.md`)
       2. `test_device_readiness.py` (transitions for `README.md`, `STATUS.md`, `test_android_integration.py`)
       3. `test_ehs_lifecycle.py` (transitions for ALL modified tracked `v0.60.0` repository files including `README.md`, `STATUS.md`, `test_android_integration.py`, `test_device_readiness.py`, plus `HARNESS_V060_REMOVALS_20261223` for the 2 deleted `v0.59.0` ZIPs applied via `(HARNESS_V059_ADDITIONS_20261223 - HARNESS_V060_REMOVALS_20261223)` + `files.isdisjoint(HARNESS_V060_REMOVALS_20261223)`, plus `HARNESS_V060_ADDITIONS_20261223` enumerating all **10** newly created `v0.60.0` repository files on disk: `browser-harness/docs/*v0.60.0*` (4 files), `browser-harness/extension/showcase-run.mjs`, `browser-harness/extension/doc-linter.mjs`, `browser-harness/tests/studio-ui-v60.test.mjs`, `browser-harness/tests/doc-linter.test.mjs`, and both `v0.60.0` ZIP archives).
     - Execute `regenerate_review_manifest()` LAST before running `pytest research-platform/tests`.
2. **Repo 2 (`D:\Desktop\Northwestern University MSCS\[Project]\zebra-public-site-archive` → `1235357/zebra-public-site-archive` + GitHub Pages)**:
   - Audit confirmed **zero** tests in `.github/workflows/{faculty-demo.yml,visual-integration-qa.yml}` or `visual-integration-qa/*.cjs` pin `docs/extension/` or `plugin/` hashes.
   - Explicitly delete both old `plugin/techdocs-research-harness-v0.56.0-cws.zip` and `docs/extension/techdocs-research-harness-v0.56.0-cws.zip`, and copy byte-identical `techdocs-research-harness-v0.60.0-cws.zip` into both locations.
   - Explicit 5→6 screenshot mapping from Repo 1 `browser-harness/cws-release/store-assets/`:
     - `plugin/screenshots/console.png` & `docs/extension/screenshots/console.png` ← `screenshot-1-console-topology-1280x800.png`
     - `docs/extension/screenshots/archived-run-overview.png` ← `screenshot-3-analytics-charts-1280x800.png`
     - `plugin/screenshots/citation.png` & `docs/extension/screenshots/citation.png` ← `screenshot-5-quote-provenance-1280x800.png`
     - `docs/extension/screenshots/screenshot-2-zero-url-scout-1280x800.png` ← `screenshot-2-zero-url-scout-1280x800.png`
     - `docs/extension/screenshots/screenshot-4-outcome-b-cases-1280x800.png` ← `screenshot-4-outcome-b-cases-1280x800.png`
     - `docs/extension/screenshots/screenshot-5-quote-provenance-1280x800.png` ← `screenshot-5-quote-provenance-1280x800.png`
   - Rewrite `plugin/README.md` and `docs/extension.html` to accurate plain-English `v0.60.0` 4-view walkthroughs highlighting the instant 6-case sample study, Zero-Key Quick Guide Check, and 3D Knowledge Observatory (removing all obsolete v0.56 instructions such as `"9-Role"`, `"Probe /v1/models"`, `"Customize Goal, URLs, Product Scope & Budget"`, and `"Open Full Tab"` while preserving honest research-scope caveats).
   - Refresh `docs/SHA256SUMS` (sorted POSIX `./*` entries) and `CUSTOMER_SHA256SUMS` (updating the 4 `plugin/*` entries while preserving the 3 top-level PDF/MD document hashes unchanged).
3. **Repo 3 (`https://github.com/1235357/zebra-techdocs-research-harness`, cloned to an external staging directory outside Repo 1, e.g. `%TEMP%\zebra-techdocs-research-harness-v060`, with `core.autocrlf=false`)**:
   - Inspect any existing repo CI/checksum files first; delete stale `v0.56.0` files in `src/` and extract `techdocs-research-harness-v0.60.0-cws.zip` into `src/` preserving raw LF (`\n`) bytes verbatim; replace the root ZIP with `techdocs-research-harness-v0.60.0-cws.zip`; copy all 5 `screenshot-{1..5}-*-1280x800.png` into `screenshots/`; rewrite `README.md` to plain-English `v0.60.0` guidance.
   - **Push/Deploy Gate**: Track C commits and verifies all 3 repositories locally (`AC-01`..`AC-09`); remote `git push` and Vercel/GitHub Pages deployment execute only upon explicit coordinator/user release gate approval.

---

## 3. Alternatives Considered & Industry Benchmark

### 3.1 Competitive Landscape & Mature-Pattern Synthesis (2025–2026)

| Category & Mature Tools | What Works Well (What We Synthesized) | Cost & Architecture Fit vs. Zebra Constraints | Our `v0.60.0` Design Choice |
|---|---|---|---|
| **Kapa.ai** (`Coverage Gaps`) | Clusters uncertain/unanswered questions into actionable gap groups (*Finding → Why docs failed → Action*) instead of dumping raw ticket lists. | Sales-led enterprise quote (typically $20k+/yr) + hosted cloud DB & private connectors. | Adopted **3-Part Executive Takeaways** & **Cross-Product Pattern Grouping** (`>= 2` independent cases), computed 100% locally at `$0/mo`. |
| **Intercom Fin** (`Optimize / Recommendations`) | Ranked impact queue pairing before/after wording diffs with fast human triage (*Accept / Keep Unchanged / Needs Eng*). | Hosted support SaaS seat/resolution pricing + closed customer inbox pipeline. | Adopted **side-by-side before/after diff cards**, inline **`#uni-node-diff`** inside the 3D Map, and single-click human review decisions (in-memory on showcase, IDB-persisted on live runs). |
| **Promptless.ai** (`Listen → Draft → Review → Publish`) | Context-aware, zero-prompt workflows reading the open page with inline citation verification. | Tiered page-count SaaS requiring GitHub/GitLab/Notion write integrations. | Adopted **active-tab awareness** & **1-click Check Open Guide** using existing read-only `CAPTURE_TECHDOCS_TAB` — zero repo write tokens. |
| **Vale / `afdocs` / Swimm** (Deterministic Docs Linters) | Fast, `$0`, zero-LLM deterministic checks runnable on demand (link/edition/symbol hygiene, CI-repeatable). | CLI/IDE/repo-integrated tools requiring developer setup or source checkouts. | Adopted via **`doc-linter.mjs` (`Quick Guide Check (No Key)`)** — 4 deterministic Zebra writer rules (`symbol-name-mismatch`, `edition-banner-mismatch`, `unpinned-latest-link`, `direction-field-conflict`) running locally in the browser side panel in milliseconds with zero API key! |
| **Mintlify / EkLine / Inkeep / Fern / Dosu / Scribe / Perplexity** | Docs-as-code portals, `llms.txt`, PR sync, or browser-side Q&A UX. | Hosted subscriptions (Mintlify Pro ~$450/mo+, EkLine ~$50–$200/mo credit caps, Dosu Pro ~$16/mo + SaaS sync, Inkeep managed quote), repo write permissions, or hosted DB backends violate Zebra's `$0/mo`, zero-DB, public-only, read-only privacy posture. | **Zero-backend local browser companion**: unites *deterministic zero-key page linting* + *optional BYOK verbatim-verified Q&A* + *interactive 3D evidence constellation* with `$0/mo` recurring infrastructure and zero write access to Zebra repos. |

### 3.2 Rejected Implementation Shortcuts
1. **Seed `BUILTIN_ZEBRA_SHOWCASE_RUN` Directly into `indexedDB` on First Boot**: *Rejected* — pollutes real user run history and workspace backup `.json` exports with sample records, and would cause `#run-status-pill` or E2E reload checks to confuse the built-in showcase with a persisted user analysis.
2. **Display `"Review Ready"` on `#run-status-pill` for the Built-in Showcase**: *Rejected* — races `e2e_chrome_campus.py`'s `wait_for_run_completion()` polling loop and misleads first-time users into thinking a live AI run just completed.
3. **Bundle Rough.js or Three.js for Hand-Inked 3D Orbits**: *Rejected* — violates our zero-third-party-runtime-dependency security posture and bloats store ZIPs. Pure HTML5 2D Canvas delivers the full Sunlit Paper 2.0 observatory with zero external libraries.
4. **Remove `#quick-triage-title` or `#btn-pause-run` from the DOM Completely**: *Rejected* — breaks existing DOM invariants in `studio-ui-v58.test.mjs`, sample-question prefill hooks, and live pause/resume flows in `e2e_chrome_campus.py`. Wrapping them in `hidden` containers (`#quick-triage-title-group` with phantom-title clearing and contextual `#run-transport-row`) keeps `380px` Side Panels clean with zero regressions.
5. **Pair Unversioned Historical Forum Posts with Newer Edition Snapshots**: *Rejected* — violates Zebra exact-edition provenance rules. Converting `SHOW-SN-FILEMGR` to an explicit-version StageNow 5.4 question anchored verbatim to `stagenow-filemgr54/original.html` (and grounding `SHOW-DW-INTENT15` to `datawedge-intent15/original.html`, `SHOW-EHS-LINKREMOVAL` to unedited `ehs28-original.html`) ensures 100% local exact-edition fidelity.
6. **Require an LLM API Key for Every Guide Quality Check**: *Rejected* — real-world competitors (Vale, `afdocs`, Swimm) prove deterministic checks deliver immediate trust at `$0` with zero hallucinations. Shipping `doc-linter.mjs` gives writers instant value on day zero before configuring any optional model key.

---

## 4. Implementation Plan

### 4.1 Read-Only Invariant Files (Zero Modifications Permitted)
- `browser-harness/deliverables/{Zebra_EMC_Run_Audit.json,e2e_acceptance_receipt.json,Zebra_EMC_Client_Matrix.csv,Zebra_EMC_Client_Workbook.xlsx}`
- `research-platform/frontend/document-reader/{Zebra_Final_Findings_20261207.pdf,table-data.json,zebra-cases.csv,zebra-cases.xlsx,priority-cases.csv,priority-cases.xlsx,prospective-harness-matrix.csv,prospective-harness-workbook.xlsx,style.css}`
- `browser-harness/extension/icons/{icon-16.png,icon-32.png,icon-48.png,icon-128.png}` and `browser-harness/cws-release/store-assets/icon-128.png`
- `browser-harness/extension/{agent-orchestrator.mjs,background.js,domain-skills.mjs,harness-hooks.mjs,harness-run-store.mjs,llm-provider.mjs,official-document-intake.mjs,studio-art.mjs,techdocs-scout.mjs}`
- `browser-harness/docs/{CONCEPTS-v0.58.0.md,DESIGN-v0.58.0-STUDIO-RESILIENCE-PARITY-AND-RELEASE.md,DESIGN-LEDGER-v0.58.0.json,CODE-LEDGER-v0.58.0.json,CONCEPTS-v0.59.0.md,DESIGN-v0.59.0-KNOWLEDGE-UNIVERSE-AND-SIMPLE-UX.md,DESIGN-LEDGER-v0.59.0.json,CODE-LEDGER-v0.59.0.json,DESIGN-v0.60.0-SUNLIT-OBSERVATORY-AND-CLIENT-SHOWCASE.md,DESIGN-LEDGER-v0.60.0.json}`
- `research-platform/frontend/original/**`
- `zebra-public-site-archive/{Zebra_Findings_Decision_Brief.pdf,Zebra_Findings_Decision_Brief.md,METHOD.md,faculty-checkin-2026-11-02/**,visual-integration-qa/**,document-reader/visual/**}`

### 4.2 Disjoint 3-Track Execution Blueprint & Two-Wave Barrier
- **Wave 1 (Parallel)**: Track A (`impl-core`, 9 files) and Track B (`impl-ui`, 6 files) implement against pinned `§2.1`–`§2.4` cross-track contracts (`vm.takeaways`, `vm.readyReplyCount`, `vm.isBuiltinShowcase`, `vm.showcaseLabel`, `doc-linter.mjs` API, `curvedLinks`, `revisionDiff`); Track C (`impl-release`) prepares Repo 1 release scripts/docs and Repo 2/3 staging templates.
- **Wave 2 (Sequential Barrier after Track A + Track B `[done]`)**: Track C runs Repo 1 packaging (`v0.60.0` CWS & Firefox ZIPs + `SHA256SUMS`, delete `v0.59.0` ZIPs, 7 store PNGs with `preserve_icons=True`), `--tab4-only` portal sync + Playwright hero/audit captures + SVG banner updates, writes `CODE-LEDGER-v0.60.0.json`, updates chained `HARNESS_V060_TRANSITIONS_20261223` + `HARNESS_V060_ADDITIONS_20261223` (**10** new files) + `HARNESS_V060_REMOVALS_20261223` across all 3 assertion sites per file strictly in order `test_android_integration.py` → `test_device_readiness.py` → `test_ehs_lifecycle.py` (pure LF `\n`), executes `regenerate_review_manifest()` **last**, syncs Repo 2 (`zebra-public-site-archive`) and Repo 3 (`zebra-techdocs-research-harness` staging clone), and runs `AC-01`..`AC-09`.
- **Zero-Overlap Proof**: `Track A ∩ Track B = ∅`, `Track A ∩ Track C = ∅`, `Track B ∩ Track C = ∅`, `(Track A ∪ Track B ∪ Track C) ∩ §4.1 = ∅`.

#### Track A (`impl-core`) — Showcase, Zero-Key Doc Linter, Plain-English Model, Exporter & Core Tests (9 Files)
| File Path | Action | Scope |
|---|---|---|
| `browser-harness/extension/manifest.json` | Modify | Bump `"version": "0.60.0"`; preserve all 4 permissions, `options_ui`, and shortcuts. |
| `browser-harness/extension/showcase-run.mjs` | Create | Import `DOMAIN_SKILL_CATALOG_VERSION` from `./domain-skills.mjs` and `STAGE_ORDER` from `./harness-run-store.mjs`; export `BUILTIN_SHOWCASE_RUN_ID`, `BUILTIN_SHOWCASE_LABEL`, `BUILTIN_ZEBRA_SHOWCASE_RUN`, `cloneBuiltinShowcaseRun` with 6 locally verbatim-verified exact-edition cases (`product` + `sourceEdition` on every `evidence[j]`, `sourceScope` on every `citations[k]`, `reportedProduct` on every `caseLedger[i]`, `ehs28-original.html` grounding), ordered for Page-1 3-outcome display, plain-English `goal`/`stages`/`events`, zero forbidden dev tokens (even in comments), zero ASCII `"->"`, zero banned jargon. |
| `browser-harness/extension/doc-linter.mjs` | Create | Pure ES module exporting `extractLintInputFromHtml`, `lintOfficialGuideText` (4 deterministic Zebra writer rules: `symbol-name-mismatch`, `edition-banner-mismatch`, `unpinned-latest-link`, `direction-field-conflict`), `formatLintReportMarkdown`, and `LINT_SAMPLE_GUIDES` (2 grounded offline samples: StageNow 5.4 File Manager & DataWedge 15.0 Get Config); zero DOM/network/API-key/dev-token/ASCII-`"->"` dependencies. |
| `browser-harness/extension/universe-model.mjs` | Modify | Bump `v0.60.0` header; replace all 4 pre-existing ASCII `"->"` edge IDs (`L547,706,745,781`) with `:`; add `&& eff.effectiveDisposition !== 'UNRESOLVED'` to copy-reply gating at `L613`; export `formatHumanEditionLabel` and upgraded `formatPlainVerificationNote` (`\bE(\d+)\b`, `\bC(\d+)\b`, `\bG(\d+)\b`, `\bcounterexamples?\b`); update `formatHumanDisposition` light inks to Sunlit Paper 2.0; emit `curvedLinks` (`:` IDs) and `revisionDiff` (on Question & Pattern nodes); apply `formatHumanEditionLabel`. |
| `browser-harness/extension/harness-exporter.mjs` | Modify | Align `buildExecutiveBriefViewModel` & `buildHarnessEditorialHtmlReport` to Sunlit Paper 2.0 / Midnight Ink 2.0 tokens; emit `readyReplyCount`, `isBuiltinShowcase`, `showcaseLabel`, and 3-item `takeaways: [{ id, title, detail }]`; unify `hasVerifiedCitations`/`copyableCitedReply` gating with `eff.effectiveDisposition !== 'UNRESOLVED'`; update HTML export `L873` to use `brief.readyReplyCount` + `formatHumanEditionLabel`; preserve `cards[0..3]` contract and CSV/XLSX/MD formats. |
| `browser-harness/tests/universe-model.test.mjs` | Modify | Add unit assertions for `BUILTIN_ZEBRA_SHOWCASE_RUN` (verbatim offsets via `mapNormalizedQuoteToRawOffsets`, `verifyProposedRevisionDraft(...).valid === true`, `synthesizeCrossCasePatterns` `2/4/1/1` with `distinctProducts` populated, zero banned jargon/dev tokens), `formatHumanEditionLabel` (`""` → `""`, bare `emdk`), `formatPlainVerificationNote` (no `CC600` corruption, no `"independent check note verified"`), `curvedLinks` schema, `revisionDiff`, `UNRESOLVED` copy-reply gating, and non-contradictory KPI math + HTML export on both Showcase and `Zebra_EMC_Run_Audit.json`. |
| `browser-harness/tests/doc-linter.test.mjs` | Create | Test all 4 deterministic rules (`symbol-name-mismatch` on real Get Config tokens, `edition-banner-mismatch` `/3-1/` vs `3.3`, `unpinned-latest-link` inside versioned guide, `direction-field-conflict` on real StageNow 5.4 `Target URI` wording), clean-guide `CLEAR` pass, `extractLintInputFromHtml` (Node fallback + mock doc), `formatLintReportMarkdown` (zero jargon/ASCII `"->"`), `LINT_SAMPLE_GUIDES`, and zero forbidden dev tokens. |
| `browser-harness/tests/baseline-compat.test.mjs` | Modify | Update expected `manifest.version === '0.60.0'` and test label (`L38, L44`). |
| `browser-harness/tests/orchestrator-v58.test.mjs` | Modify | Update `L945` comment from `v0.59.0` → `v0.60.0` so `check_version_parity.py --expected 0.60.0` passes cleanly. |

#### Track B (`impl-ui`) — Sunlit Paper 2.0 CSS, 2-Click UX, Quick Guide Check UI, Living 3D Observatory & UI Tests (6 Files)
| File Path | Action | Scope |
|---|---|---|
| `browser-harness/extension/harness.html` | Modify | Bump literal `v0.60.0` markers; move `<label id="consent-callout-box">` + `#inline-consent-prompt` ABOVE both mode panes & primary buttons; wrap `#quick-triage-title` in `#quick-triage-title-group[hidden]`; wrap pause/resume/cancel in `#run-transport-row[hidden]`; add `#btn-load-showcase`, `#btn-instant-lint`, and `#instant-lint-card[hidden]`; add `#select-uni-jump` and `#uni-node-diff[hidden]` inside `#universe-node-inspector`. |
| `browser-harness/extension/console.css` | Modify | Bump `v0.60.0` header; apply verified `Sunlit Paper 2.0 / Midnight Ink 2.0` tokens across all 8 `(theme, scheme)` modes + `--status-*` + `--shadow-card` + `.legend-*` + `.swatch-dot-*`; style `.instant-lint-card`, `.lint-finding`, `.exec-takeaways-list`, `.sky-jump-group`, `.sky-diff-box`, and `.more-quotes-details`; preserve Emil motion & `0px` overflow across `360/380/1280/1440/1460px`. |
| `browser-harness/extension/universe-canvas.mjs` | Modify | Bump `v0.60.0` header; update `UNIVERSE_CANVAS_PALETTES` + `#121417` dark backdrop/glyphs; render single-source `g.curvedLinks?.length ? g.curvedLinks : (g.edges || [])` with elevated midpoints + active pulses; add 5-step Keplerian comet (`a=0.56, e=0.54`, aphelion `0.8624 < 0.94`, static pose at `M=0.85` when paused/reduced-motion); add `noopCtx`-safe `drawPaperShadow` (`ctx.ellipse` guarded with `ctx.arc`) and mineral sphere shading; preserve `<= 420px` ring fit & `bfcache`/RAF lifecycle. |
| `browser-harness/extension/console-ui.mjs` | Modify | Bump `v0.60.0` header & `STUDIO_VERSION = '0.60.0'`; update `THEME_CANVAS_TOKENS`, `ANALYTICS_BAR_PALETTES`, and all 6 `stageVisualPalette` statuses; import & re-export `formatPlainVerificationNote` from `universe-model.mjs`; unify copy-reply gating at `L1828` with `c._eff.effectiveDisposition !== 'UNRESOLVED'`; auto-load `cloneBuiltinShowcaseRun()` strictly on real empty IDB; force `#run-status-pill = 'Ready'`, disable `#btn-retry-stage`/`#btn-append-followup`, and handle in-memory showcase reviews via `showTransientToast()` (`#studio-live-toast`); always populate `#select-run-history` showcase option & short-circuit before IDB; disable history/showcase switching while `runningRunId` active; wire `[data-action="load-showcase"]` via `onLoadShowcase`; wire `#btn-instant-lint` / `#instant-lint-card` (`doc-linter.mjs`, `CAPTURE_TECHDOCS_TAB`, `LINT_SAMPLE_GUIDES`, `#btn-copy-lint-checklist`); clear `#quick-triage-title` on question input; fix `"above"` consent prompt copy (`L957`); null-guard all 7 new DOM nodes; wire `#run-transport-row`, `#select-uni-jump`, `#uni-node-diff`, deduped+merged 3-claim + `.more-quotes-details`, and `.exec-takeaways-list`. |
| `browser-harness/tests/studio-ui-v58.test.mjs` | Modify | Update expected `STUDIO_VERSION = '0.60.0'` and `v0.60.0` markers (`L356,358,359,370,371`); keep full 8-palette + `--status-*` + `stageVisualPalette` + `UNIVERSE_CANVAS_PALETTES` + `ANALYTICS_BAR_PALETTES` WCAG 2.1 AA matrix enforcing Sunlit Paper 2.0 / Midnight Ink 2.0. |
| `browser-harness/tests/studio-ui-v60.test.mjs` | Create | Verify built-in showcase auto-load vs custom `openRunStoreFn` determinism, `#run-status-pill === 'Ready'`, disabled `#btn-retry-stage`/`#btn-append-followup`, non-IDB `#select-run-history` showcase option, in-memory showcase review toast, `NEEDS_ENGINEERING_CHECK` disabling `Copy Reply` across all 3 views, consent box DOM order above submit + `"above"` copy, hidden `#quick-triage-title-group` phantom-title clearing, contextual `#run-transport-row`, `#btn-instant-lint` / `#instant-lint-card` offline sample check + copy checklist, deduped+merged 3-claim + `.more-quotes-details`, `#select-uni-jump` + `#uni-node-diff`, `curvedLinks` single-draw + Keplerian comet (`aphelion < 0.94`) under `noopCtx`, zero ASCII `"->"` across all 6 UI/model/exporter/showcase/linter files, and `AC-NO-JARGON` across both the 6-case showcase and `#instant-lint-card`. |

#### Track C (`impl-release`) — Multi-Repo Release Packaging, Store/Portal Assets, Docs & Chained CI Baselines
- **Repo 1 (`zebra-techdocs-practicum-handoff`)**:
  - Scripts & Tests: `browser-harness/scripts/{build_cws_release.py,check_version_parity.py,build_final_vercel_portal.py}` (with `--tab4-only`), `browser-harness/tests/{cws-pure.test.mjs,e2e_chrome_campus.py}` (update `VERSION = "0.60.0"` incl. `cws-pure.test.mjs:38` & `build_cws_release.py:63`, verify auto-loaded 6-case showcase with `"Ready"` pill, `consentRect.bottom <= submitRect.top` at `380px`, `Quick Guide Check (No Key)` offline sample flow, `#select-uni-jump` + `#uni-node-diff`, zero console/page errors).
  - Archives & Visuals: delete `v0.59.0-{cws,firefox}.zip`; build `v0.60.0-{cws,firefox}.zip` + `SHA256SUMS`; regenerate 7 `store-assets/*.png` (`preserve_icons=True`); refresh `research-platform/frontend/document-reader/{index.html,harness-console-topology.png,harness-analytics-outcome-b.png}` (`--tab4-only`) and `docs/assets/{hero-banner-dark.svg,hero-banner-light.svg,vercel-portal-hero.png,vercel-live-audit.png}`.
  - Docs & Workflows: `.github/workflows/browser-harness-tests.yml:43-70`, `.github/ISSUE_TEMPLATE/bug_report.yml`, `README.md`, `STATUS.md`, `CHANGELOG.md`, `SECURITY.md`, `browser-harness/{README.md,LOAD-UNPACKED.md}`, `browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md`, `browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md`, `browser-harness/docs/CODE-LEDGER-v0.60.0.json`.
  - Chained Integrity (strict Wave 2 order, pure LF `\n`, all 3 assertion sites/file, 10 new files in `HARNESS_V060_ADDITIONS_20261223`): `research-platform/tests/test_android_integration.py` → `research-platform/tests/test_device_readiness.py` → `research-platform/tests/test_ehs_lifecycle.py` → `research-platform/REVIEW_MANIFEST.json`.
- **Repo 2 (`zebra-public-site-archive`)**:
  - Delete both `v0.56.0-cws.zip` archives; copy `v0.60.0-cws.zip` to `plugin/` & `docs/extension/`; map all 5→6 screenshots cleanly; rewrite `plugin/README.md` & `docs/extension.html` in plain-English `v0.60.0` copy; regenerate `docs/SHA256SUMS` & `CUSTOMER_SHA256SUMS`.
- **Repo 3 (`1235357/zebra-techdocs-research-harness` staging clone, `core.autocrlf=false`)**:
  - Sync `src/` from unzipped `v0.60.0-cws.zip` preserving LF bytes; replace root ZIP with `techdocs-research-harness-v0.60.0-cws.zip`; copy 5 `screenshots/*.png`; rewrite `README.md`.

### 4.3 Runnable Acceptance Criteria (`AC-01`..`AC-09`)
- **`AC-01` (Core, Showcase, Doc Linter & Universe Model Suite)**: `node --test browser-harness/tests/universe-model.test.mjs browser-harness/tests/doc-linter.test.mjs browser-harness/tests/baseline-compat.test.mjs browser-harness/tests/harness-exporter.test.mjs browser-harness/tests/harness-hooks.test.mjs browser-harness/tests/orchestrator-v58.test.mjs` exits `0`, proving all 6 showcase cases have verbatim exact-edition matches (`mapNormalizedQuoteToRawOffsets`), `verifyProposedRevisionDraft(...).valid === true` on all 4 review candidates, `synthesizeCrossCasePatterns` yields `2/4/1/1` with `distinctProducts` populated, all 4 deterministic `doc-linter.mjs` rules pass on real Zebra fixtures, and KPI counts + Editorial HTML export never contradict.
- **`AC-02` (Sunlit Paper 2.0 WCAG 2.1 AA & UI Craft Suite)**: `node --test browser-harness/tests/studio-ui-v58.test.mjs browser-harness/tests/studio-ui-v59.test.mjs browser-harness/tests/studio-ui-v60.test.mjs` exits `0`, proving 0 WCAG 2.1 AA failures across all 8 `(klein|orange|lime|yellow) × (light|dark)` modes, `--status-*`, `stageVisualPalette`, `UNIVERSE_CANVAS_PALETTES`, and `ANALYTICS_BAR_PALETTES`, zero ASCII `"->"` regressions across all 6 files (incl. `universe-model.mjs` edge IDs & `doc-linter.mjs`), and clean showcase/linter/observatory behavior (with `studio-ui-v59.test.mjs` passing unmodified).
- **`AC-03` (Zero-Jargon Gate Across Showcase, Quick Guide Check, Audit & HTML Export)**: `studio-ui-v59.test.mjs`, `studio-ui-v60.test.mjs`, and `e2e_chrome_campus.py` assert zero `BANNED_VISIBLE_JARGON`, `BANNED_VISIBLE_ACRONYMS`, or `BANNED_CHROME_ABBREVIATIONS` across all 4 views, the built-in 6-case showcase, `#instant-lint-card`, `#uni-node-diff`, `#select-uni-jump`, and standalone HTML export.
- **`AC-04` (Deterministic CWS Pure & Firefox MV3 Packaging)**: `node --test browser-harness/tests/cws-pure.test.mjs` exits `0`, proving byte-identical `v0.60.0` `-cws.zip` & `-firefox.zip` archives bundling `showcase-run.mjs`, `doc-linter.mjs`, `universe-model.mjs`, and `universe-canvas.mjs` with zero dev tokens.
- **`AC-05` (Real Chromium E2E, Auto-Loaded Showcase, Quick Guide Check, 380px Consent Order & 3D Observatory)**: PowerShell `$env:HARNESS_E2E_SKIP_LIVE_LLM='1'; python browser-harness/tests/e2e_chrome_campus.py` exits `0` with `0` page/console errors, verifying fresh-boot 6-case showcase with `#run-status-pill === 'Ready'`, `consentRect.bottom <= submitRect.top` at `380px`, 1-click `#btn-instant-lint` offline sample check, `0px` horizontal overflow across `360/380/1280/1440/1460px`, non-blank 3D canvases, `#select-uni-jump` + `#uni-node-diff`, and 4-URL quarantine.
- **`AC-06` (Repo 1 Version Parity & Store PNG Specs)**: `python browser-harness/scripts/check_version_parity.py --expected 0.60.0` exits `0` and PIL verifies exact dimensions/modes on all 8 `store-assets/*.png` (`5 × 1280×800 RGB`, `440×280 RGB`, `1400×560 RGB`, preserved `128×128 RGBA`).
- **`AC-07` (Research-Platform & Chained `HARNESS_V060` Integrity)**: `pytest research-platform/tests` exits `0`, confirming `REVIEW_MANIFEST.json`, `HARNESS_V060_TRANSITIONS_20261223`, `HARNESS_V060_ADDITIONS_20261223` (10 new files), `HARNESS_V060_REMOVALS_20261223`, and `#cases` preservation.
- **`AC-08` (Read-Only Integrity)**: Pre-Wave-1 vs post-Wave-2 SHA-256 verification confirms zero mutations to any Read-Only invariant listed in `§4.1`.
- **`AC-09` (Companion Repos 2 & 3 Checksum & Parity Verification)**: In `zebra-public-site-archive`, verify `CUSTOMER_SHA256SUMS` and `docs/SHA256SUMS` match 100% of listed files (`0` mismatches, `0` stale `v0.56.0` or `"9-Role"` references in `plugin/README.md` or `docs/extension.html`) and existing `faculty-demo` / `visual-integration-qa` suites pass; in `zebra-techdocs-research-harness`, verify `src/` matches unzipped `techdocs-research-harness-v0.60.0-cws.zip` byte-for-byte (LF-preserved) with zero dev tokens.
