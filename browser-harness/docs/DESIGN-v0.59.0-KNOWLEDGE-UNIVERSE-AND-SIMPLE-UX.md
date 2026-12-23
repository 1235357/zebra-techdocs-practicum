# Zebra TechDocs Assistant v0.59.0 — Radical Simplicity, Zero-Jargon UX & Live 3D Knowledge Map Design

## 1. Problem

Zebra documentation writers and technical support staff opening the `v0.58.0` browser extension encounter an engineering debugger instead of a calm assistant: a fixed left sidebar crowds the narrow `360px`/`380px` Chrome Side Panel with numbered tabs (`01`, `02`, `12 / 9`, `IDB`) and cryptic theme codes (`SW`, `KB`, `MG`, `FR`), clips `Open Full Tab` at the bottom of the rail, mixes raw model-endpoint URLs into the primary workflow, and exposes internal engineering jargon (`9-Role Legion`, `Ralph-Loop`, `Goldfish`, `Outcome A/B`, `Negative Control`, `DOCUMENTATION_REVIEW_CANDIDATE`, `OUTCOME_UNKNOWN`, `Tab Radar`, `emdk-for-xamarin`) across visible screens and standalone HTML reports. Everyday users need a radically simple, zero-jargon 4-view interface (`Ask & Audit`, `Knowledge Map`, `Report & Replies`, `Settings`), a live interactive 3D Knowledge Map visualizing how questions, verified official TechDocs guides, held version-mismatch pages, and recurring writing patterns connect in real time, and fully synchronized `v0.59.0` Chrome/Firefox packages, store screenshots, Vercel Tab 4 visuals, and repository integrity baselines.

---

## 2. Technical Plan

### 2.0 Glossary & Preserved Engine Boundary
- **Browser MV3 Extension**: Manifest Version 3 extension (`browser-harness/extension/`) running under strict `script-src 'self'; style-src 'self'` with zero inline `<script>`, zero inline `style=""`, zero `innerHTML`, and zero external CDN requests.
- **Side Panel vs. Full View**: Extension UI rendered inside Chrome's `360px`/`380px` Side Panel or a full browser tab (`1280px`–`1460px`), maintaining `0px` horizontal overflow across all five target widths (`360`, `380`, `1280`, `1440`, `1460`).
- **Store Pure Packaging (`--cws-pure`, `--firefox`)**: `build_cws_release.py` (via `patch_cws_provider_defaults` and `trace_minimal_js_closure`) strips local campus/development hosts from production store ZIPs and defaults strictly to HTTPS Google Gemini or OpenAI keys held in volatile browser RAM (`chrome.storage.session`).
- **Unchanged Core Engine**: Background capture (`background.js`), 9-stage orchestration (`agent-orchestrator.mjs`), domain rules (`domain-skills.mjs`, exporting `ALLOWED_PRODUCTS`, `isAdHocSourceUrl`, `SAMPLE_L1_TRIAGE_QUESTIONS`, and `synthesizeCrossCasePatterns`), version quarantine (`official-document-intake.mjs`), local storage (`harness-run-store.mjs`), and provider transport (`llm-provider.mjs`) remain read-only; `v0.59.0` layers a pure graph/label model (`universe-model.mjs`), pure 2D-canvas 3D engine (`universe-canvas.mjs`), and zero-jargon 4-view UI on top.

### 2.1 Top App Bar, Single Toast, Icons & Clean 4-View Navigation (`manifest.json`, `harness.html`, `console.css`, `studio-art.mjs`, `console-ui.mjs`)
1. **Extension Manifest (`browser-harness/extension/manifest.json`)**:
   - Bump `"version": "0.59.0"` and update user-facing labels while preserving exact permissions (`["activeTab", "scripting", "storage", "sidePanel"]`), `"options_ui": { "page": "harness.html", "open_in_tab": true }`, and shortcuts (`Alt+Shift+Y`, `Alt+Shift+H`):
     ```json
     "name": "Zebra TechDocs Assistant",
     "short_name": "TechDocs Helper",
     "version": "0.59.0",
     "description": "Get official Zebra TechDocs answers, explore a live 3D Knowledge Map, and spot docs that need clearer wording locally in your browser.",
     "action": { "default_title": "Open Zebra TechDocs Assistant", "default_icon": { "16": "icons/icon-16.png", "32": "icons/icon-32.png", "48": "icons/icon-48.png" } },
     "commands": {
       "_execute_action": { "suggested_key": { "default": "Alt+Shift+Y", "mac": "Alt+Shift+Y" }, "description": "Open Zebra TechDocs Assistant" },
       "open-studio-tab": { "suggested_key": { "default": "Alt+Shift+H", "mac": "Alt+Shift+H" }, "description": "Open Zebra TechDocs Assistant in a full tab" }
     }
     ```
2. **Version Parity Markers (`harness.html`, `console.css`)**:
   - Keep literal `v0.59.0` in `harness.html` (`<!-- Zebra TechDocs Assistant v0.59.0 -->` plus quiet Settings Card 3 footer `<span id="app-version-note" class="muted">Zebra TechDocs Assistant v0.59.0</span>`) and line 1 of `console.css` (`/* Zebra TechDocs Assistant — v0.59.0`).
3. **Top App Bar (`.app-topbar`) & Pure SVG Icons (`studio-art.mjs`)**:
   - Add 4 pure-SVG icon path entries in `studio-art.mjs` (`universe`, `settings`, `expand`, `copy`) while preserving `createBrandMarkSvg`, `createHalftoneArtSvg`, `createUiIconSvg`, `makeSvgEl`, and `STUDIO_ART_PALETTES`.
   - `.app-topbar` uses `display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-inline-size: 0;` so `360px`/`380px` Side Panels wrap cleanly without clipping or overflow:
     - Left lockup: `#studio-brand-mark` (4-hue Swiss SVG mark, `26px`) + `<h1 class="app-title">Zebra TechDocs Assistant</h1>` + 1-line subtitle `<p class="app-subtitle">Official answers &amp; doc improvement checks</p>`.
     - Right controls (always visible in `.app-topbar`):
       - Clickable `<button id="provider-pill" class="pill pill-btn" type="button">`: shows `"AI Ready"` (`ok`) when probed/active/local-lab ready or `"Set up AI Key"` (`warn`) when an external key is missing; clicking navigates to `'settings'` and focuses `#input-api-key`.
       - Human `<span id="run-status-pill" class="pill">`: displays strictly `formatHumanRunStatus(run?.status).label` (`"Ready"`, `"Analyzing..."`, `"Paused"`, `"Review Ready"`, `"Needs Attention"`).
       - `<button id="btn-open-full-tab" class="btn-sm" type="button">↗ Full View</button>`.
   - **Single Non-Duplicate Toast (`#studio-live-toast`)**: Single `role="status" aria-live="polite"` bar hidden when empty; used strictly for brief transient clipboard/preset notifications and never mirrors `#workbench-feedback` (View 1) or `#provider-alert` (View 4).
4. **4-View Navigation (`.app-nav`) & Legacy Hash Redirects**:
   - `export const VALID_VIEWS = Object.freeze(['console', 'universe', 'reports', 'settings']);` (default `'console'`).
   - Four plain-English buttons (zero `01`/`02`/`12-9`/`IDB` counters; zero `[ APPEARANCE ]` or `SW/KB/MG/FR` rail clutter):
     - `#nav-console` (`data-nav-view="console"`): `Ask & Audit`
     - `#nav-universe` (`data-nav-view="universe"`): `Knowledge Map`
     - `#nav-reports` (`data-nav-view="reports"`): `Report & Replies` + `<span id="nav-badge-cases" class="nav-count" hidden>0</span>` (shown only when `caseLedger.length > 0`)
     - `#nav-settings` (`data-nav-view="settings"`): `Settings`
   - Compact Side Panel bar: at `@container studio-root (max-inline-size: 640px)`, `.app-nav` renders as a 4-column grid (`grid-template-columns: repeat(4, minmax(0, 1fr))`) with compact `font-size: 0.74rem; padding: 6px 4px; min-inline-size: 0; white-space: normal; text-align: center;` guaranteeing `0px` horizontal overflow at `360px` and `380px`.
   - Pure export `resolveLegacyViewRoute(rawView)` wired into **both** initial URL startup and `window.addEventListener('hashchange', ...)`:
     - `'overview'` → `{ view: 'console', openAdvancedDiagnostics: false }`
     - `'skills'` → `{ view: 'settings', openAdvancedDiagnostics: true }` (caller sets `$('#details-advanced-diagnostics').open = true`)
     - `'workspace'` → `{ view: 'settings', openAdvancedDiagnostics: false }`
     - Valid view in `VALID_VIEWS` → `{ view: rawView, openAdvancedDiagnostics: false }`; otherwise `{ view: 'console', openAdvancedDiagnostics: false }`.

### 2.2 View 1 — `Ask & Audit` (`#view-console`)
1. **Quiet 1-Line Active-Tab Bar (`#active-tab-context-bar`)**:
   - Idle (`OTHER`): `#active-tab-summary` reads `"Have a Zebra page open?"` + `#btn-detect-open-tab` (`"Connect Active Tab"`); `#btn-active-tab-cta` hidden.
   - Permission needed (`PERMISSION_NEEDED`): `#active-tab-summary` reads `"Have a Zebra page open?"` + `#btn-active-tab-cta` (`"Connect Active Tab"`).
   - Detected Zebra tab (`FORUM_TOPIC` / `FORUM_LISTING` / `TECHDOCS_PAGE`): human `#active-tab-kind-pill` (`"Forum Post"`, `"Forum Page"`, `"Official Guide"`) + page title in `#active-tab-summary` + 1-click `#btn-active-tab-cta` (`"Audit This Post →"` / `"Find Posts on Page →"` / `"Check This Guide →"`) + `#btn-detect-open-tab` (`"Refresh Tab"`).
2. **Left Workbench Card (2-Mode Segmented Switch)**:
   - Segmented switch (`role="tablist"`): `#mode-btn-single` (`"Answer One Question"`, `aria-selected="true"`, shows `#quick-triage-card`) and `#mode-btn-batch` (`"Audit Forum Posts"`, `aria-selected="false"`, shows `#batch-audit-card`).
   - **Mode 1 (`#quick-triage-card`)**:
     - `<select id="quick-triage-product">` populated from `ALLOWED_PRODUCTS` with canonical slug `.value`s and visible labels from `HUMAN_PRODUCT_LABELS` (`DataWedge`, `StageNow`, `Enterprise Browser`, `EMDK for Android`, `EMDK for .NET / Xamarin`, `Enterprise Home Screen`).
     - Optional `#quick-triage-version` (`placeholder="e.g. 14.0 (optional)"`), optional `#quick-triage-title`, required `<textarea id="quick-triage-question">` + `#err-quick-triage`.
     - 3 plain-English sample pills inside `#quick-triage-samples` (explicitly overriding read-only `SAMPLE_L1_TRIAGE_QUESTIONS[*].label` with `"DataWedge 14.0 · Intent Output"`, `"Enterprise Home Screen 5.0 · USB Debugging"`, `"StageNow 5.10 · FileMgr XML"` — zero `L1` labels).
     - `#btn-run-quick-triage` (`"Get Official Answer →"`) and `#btn-clear-quick-triage` (`"Clear"`).
   - **Mode 2 (`#batch-audit-card`, `hidden` by default)**:
     - 1-click presets: `#btn-load-public-pack` (`"Run 10-Post Zebra Sample Study"`) and `#btn-load-zero-url-scout` (`"Auto-Discover Sample (4 Posts)"`).
     - Open-tab capture chips: `#btn-capture-forum-tab` (`"Add Open Forum Post"`), `#btn-discover-forum-links` (`"Find Links on Open Page"`), `#btn-capture-techdocs-tab` (`"Check Open Guide"`).
     - Friendly `#product-chips` checkboxes (canonical slug `.value`s, visible labels strictly `HUMAN_PRODUCT_LABELS[slug]`).
     - Collapsed `<details id="details-advanced-scope"><summary>Custom forum URLs &amp; scan limits</summary>` holding `#input-forum-urls`, `#input-official-urls`, `#input-auto-scout` (`"Search official TechDocs automatically when guide links are blank"`), `#input-max-cases`, `#input-max-iter` (`"Extra verification passes"`), `#input-max-calls`, `#input-allow-repeat`, and `#input-goal` (`#err-goal`).
     - `#btn-launch-run` (`"Start Audit →"`).
   - **Shared Consent & Feedback Strip**:
     - 1-line `#consent-callout-box` wrapping `#input-public-consent` (*`"Use public Zebra forum posts and public TechDocs only."`*), plus inline `#inline-consent-prompt` (`hidden`) containing `#btn-inline-confirm-consent` (`"Confirm & Start →"`).
     - Single `#workbench-feedback` alert slot. On `#btn-capture-techdocs-tab` click start, synchronously clear `data-capture-state` and `data-capture-url`; on completion set **both** `data-capture-state="${outcome.state}"` and `data-capture-url="${outcome.url}"` (preventing consecutive identical-state E2E polling races) while rendering 100% plain-English visible feedback (e.g., `"Captured official guide."` or `"Held back for version check: page version labels conflict or are incomplete."`).
3. **Right Live Progress & Mini Knowledge Universe Card (`#live-universe-card`)**:
   - 5-step plain-English stepper (`#human-stepper`) driven by `computeHumanStepStates(run)`: `1. Read Questions` → `2. Find Official Guides` → `3. Match Exact Versions` → `4. Verify Citations` → `5. Write Summary`.
   - `#live-progress-sentence` + run controls (`#btn-pause-run` `"Pause"`, `#btn-resume-run` `"Resume"`, `#btn-cancel-run` `"Stop"`).
   - Plain-English `#unknown-recovery-banner` (`hidden` unless `status === 'INTERRUPTED_NEEDS_DECISION'`): *"An AI step stopped before finishing. Reset this step to continue safely without duplicate requests."* + `#btn-confirm-reset-unknown` (`"Reset Interrupted Step"`).
   - Instant single-question answer card (`#single-answer-card`, visible when `run.caseLedger.length === 1`), driven directly by `buildExecutiveBriefViewModel(run).caseRows[0]`: plain takeaway, official guide link (human title in text, URL in `href`), and `#btn-copy-single-reply` (`"Copy Reply"`, `.disabled = !row.hasVerifiedCitations`).
   - Embedded mini 3D observatory `.mini-universe-stage` (`min-block-size: 240px`) holding `<canvas id="console-universe-canvas" aria-label="Live Knowledge Map preview">` + 1-line `#console-node-summary`.
   - Footer CTAs: `#btn-open-universe-view` (`"Explore Full Knowledge Map →"`) and `#btn-open-report-cta` (`"Open Report & Replies →"`, enabled when `caseLedger.length > 0`).

### 2.3 View 2 — `Knowledge Map` (`#view-universe`) + Pure Model & 3D Canvas Contracts
1. **Track 1 Pure Graph, Label & Sanitizer Module (`browser-harness/extension/universe-model.mjs`)**:
   - Imports `ALLOWED_PRODUCTS`, `isAdHocSourceUrl`, and `synthesizeCrossCasePatterns` **directly from `./domain-skills.mjs`** (zero import from `harness-exporter.mjs`, eliminating any circular ES module dependency). Zero DOM/Canvas/window globals.
   ```js
   export const HUMAN_PRODUCT_LABELS = Object.freeze({
     datawedge: 'DataWedge', stagenow: 'StageNow', 'enterprise-browser': 'Enterprise Browser',
     'emdk-for-android': 'EMDK for Android', 'emdk-for-xamarin': 'EMDK for .NET / Xamarin', ehs: 'Enterprise Home Screen',
   });

   export const HUMAN_PIPELINE_STEPS = Object.freeze([
     Object.freeze({ id: 'read', index: 1, label: 'Read Questions', activeVerb: 'Reading public questions...', stages: Object.freeze(['PLANNER', 'COLLECTOR']) }),
     Object.freeze({ id: 'find', index: 2, label: 'Find Official Guides', activeVerb: 'Finding official Zebra guides...', stages: Object.freeze(['TECHDOCS_SCOUT']) }),
     Object.freeze({ id: 'match', index: 3, label: 'Match Exact Versions', activeVerb: 'Matching exact product versions...', stages: Object.freeze(['RETRIEVER']) }),
     Object.freeze({ id: 'verify', index: 4, label: 'Verify Citations', activeVerb: 'Verifying every quote independently...', stages: Object.freeze(['ANALYST', 'GOLDFISH_REVIEWER', 'QUALITY_GATE']) }),
     Object.freeze({ id: 'write', index: 5, label: 'Write Summary', activeVerb: 'Writing plain-English summary and replies...', stages: Object.freeze(['PATTERN_ANALYST', 'WRITER']) }),
   ]);

   export const BANNED_VISIBLE_JARGON = Object.freeze([
     'Ralph-Loop', 'Ralph Loop', 'RALPH-GATE', 'Goldfish', '9-Role', 'Legion', 'IndexedDB',
     'DOCUMENTATION_REVIEW_CANDIDATE', 'NO_CHANGE_CANDIDATE', 'NO_CHANGE', 'FRAGMENTED_MULTI_PAGE',
     'DIRECT_AND_COMPLETE', 'INSUFFICIENT_EVIDENCE', 'COMPLETED_PENDING_HUMAN_REVIEW', 'OUTCOME_UNKNOWN',
     'TECHDOCS_SCOUT', 'GOLDFISH_REVIEWER', 'QUALITY_GATE', 'PATTERN_ANALYST', 'Hooks Fired',
     'Outcome A', 'Outcome B', 'Outcome 1', 'Outcome 2', 'L1 Support', 'L1 Triage',
     'Negative Control', 'Tab Radar', '[ APPEARANCE ]', 'emdk-for-xamarin', 'enterprise-browser',
   ]);
   export const BANNED_VISIBLE_ACRONYMS = Object.freeze(['IDB', 'BYOK', 'SPR', 'WAF', 'MV3', 'CSP', 'EGM', 'URN', 'FNV-1a', 'L1']);
   export const BANNED_CHROME_ABBREVIATIONS = Object.freeze(['SW', 'KB', 'MG', 'FR']); // case-sensitive UI chrome / swatches only

   export function formatHumanDisposition(disposition);
   // 'DOCUMENTATION_REVIEW_CANDIDATE' -> { key: 'fixes', label: 'Suggested Doc Fix', tone: 'warn', color: '#B83B0A', shortAction: 'Suggest clearer wording' }
   // 'NO_CHANGE_CANDIDATE'            -> { key: 'ready', label: 'Docs Already Clear', tone: 'ok', color: '#136B37', shortAction: 'Leave current TechDocs page unchanged' }
   // 'UNRESOLVED'                     -> { key: 'info', label: 'Needs Device Info', tone: 'neutral', color: '#8F4000', shortAction: 'Ask for device or version details first' }
   // default / null                   -> { key: 'analyzing', label: 'Analyzing', tone: 'info', color: '#002FA7', shortAction: 'Checking official guides' }

   export function formatHumanRunStatus(status);
   // 'RUNNING' -> { label: 'Analyzing...', tone: 'info' } | 'PAUSED' -> { label: 'Paused', tone: 'warn' }
   // 'COMPLETED_PENDING_HUMAN_REVIEW' -> { label: 'Review Ready', tone: 'ok' }
   // 'FAILED'|'INTERRUPTED_NEEDS_DECISION'|'STOPPED_INSUFFICIENT_EVIDENCE'|'STOPPED_BUDGET_REACHED'|'CANCELLED' -> { label: 'Needs Attention', tone: 'danger' }
   // null|'IDLE'|default -> { label: 'Ready', tone: 'neutral' }

   export function sanitizeVisibleDisplayText(rawText);
   // Replaces banned engineering jargon, raw enums, and raw product slugs in stored/imported model text with plain English.

   export function formatHumanPatternRow(pattern);
   // Maps synthesizeCrossCasePatterns() item -> { themeLabel, caseCount, caseIdsText, scopeLabel, statusLabel, recommendation }
   // mapping distinctProducts via HUMAN_PRODUCT_LABELS and removing all ALL_CAPS enum tokens and raw slugs.

   export function computeHumanStepStates(run);
   // Per-step precedence across step.stages: error (any FAILED|OUTCOME_UNKNOWN) > paused (any PAUSED)
   // > active (any RUNNING|IN_FLIGHT, or run.status==='RUNNING' && step.stages.includes(run.currentStage))
   // > done (all COMPLETED|SKIPPED) > pending.
   // Returns { steps: Array<{ ...step, state }>, sentence: string } with explicit plain sentences for idle/running/paused/completed/error.

   export function buildKnowledgeUniverseGraph(run, { workspaceSummary = null } = {});
   // workspaceSummary exact shape (from computeWorkspaceCountsSummary):
   //   { forumCount: number, validDocs: Array<{ url, product?, title? }>, quarantinedCount: number, quarantinedUrls: string[], pillText: string }
   // Units: orbitR & moonOrbitR normalized [0.12..0.94]; radius normalized world sphere [0.015..0.095]; inclination/ascNode/phase in radians.
   // graph.sun is SEPARATE from graph.nodes (counts.totalNodes = 1 + nodes.length).
   // Returns { mode: 'standby'|'live', isRunning: run?.status === 'RUNNING', counts, sun, nodes, edges, orbitRings }
   ```
   - **Standby Solar System (`!run || !run.caseLedger?.length`)**: `sun` (`id: 'sun'`, `label: 'Zebra TechDocs'`, `lensTags: ['all', 'fixes', 'ready', 'guides', 'patterns']`), 6 inclined Product Planets (`HUMAN_PRODUCT_LABELS`, `orbitR` `0.30..0.80`, `lensTags: ['all', 'fixes', 'ready', 'guides', 'patterns']`, deriving per-product cached doc counts from `workspaceSummary?.validDocs`), and outer dashed Quarantined Shield Ring (`orbitR: 0.94`, `dashed: true`) displaying normalized/deduplicated `workspaceSummary?.quarantinedUrls` with `'quarantine'` edges (`from: 'sun'`, `to: qNode.id`). When `run?.status === 'RUNNING'` with `caseLedger.length === 0`, `isRunning` stays `true` so standby orbits pulse visibly during early `Read Questions` / `Find Official Guides` steps.
   - **Live Run Universe (`run.caseLedger.length > 0`)**: `sun` (`label: 'Current Analysis'`, `lensTags: ['all', 'fixes', 'ready', 'guides', 'patterns']`); Question Planets (`orbitR` `0.30..0.72`, `lensTags: ['all', disp.key]`, `dispositionKey: disp.key`); Official Guide Moons (`parentId`, `moonOrbitR: 0.13`, `lensTags: ['all', 'guides']`, `'citation'` edges `parentId → moonId`); Quarantined Shield Nodes on dashed ring (`orbitR: 0.94`, `lensTags: ['all', 'guides']`, `'quarantine'` edges `'sun' → qNode.id`) normalizing & deduplicating by canonical URL across both `run.scoutSummary?.quarantinedDocs` (`Array<{ url, state }>`) and `workspaceSummary?.quarantinedUrls` (`string[]`); Outer Constellation Belt (`orbitR: 0.84`, `lensTags: ['all', 'patterns']`) from `synthesizeCrossCasePatterns` linked via `'pattern'` edges to supporting Question Planets. Active edges set `activePulse: run.status === 'RUNNING'`.
2. **Track 2 Interactive 3D Canvas Controller (`browser-harness/extension/universe-canvas.mjs`)**:
   ```js
   export const UNIVERSE_CANVAS_PALETTES = Object.freeze({
     light: Object.freeze({ fixes: '#B83B0A', ready: '#136B37', info: '#8F4000', analyzing: '#002FA7', guide: '#002FA7', quarantined: '#8F4000', pattern: '#3A5200' }),
     dark:  Object.freeze({ fixes: '#FF8F66', ready: '#52E096', info: '#FFC15E', analyzing: '#7898FF', guide: '#7898FF', quarantined: '#FFC15E', pattern: '#C8EC18' }),
   });
   export function createUniverseController(canvas, { onSelectNode = null, compact = false } = {});
   // Returns { setGraph(graph), setLens(lens), setTheme({ scheme, brandColor, paperColor, inkColor }), setActive(isVisible),
   //   selectNode(nodeId), zoomIn(), zoomOut(), fitView(), resetTilt(), toggleMotion(), getState(), destroy() }
   ```
   - **3D Projection, Contrast & Lifecycle Guards**: True 3D perspective (`FOCAL = 4.2`, `DEFAULT_YAW = -0.24`, `DEFAULT_PITCH = 0.62`, `MIN_PITCH = 0.15`, `MAX_PITCH = 1.38`, `MIN_ZOOM = 0.72`, `MAX_ZOOM = 3.8`), spring camera inertia (`0.14`), painter's-order back-to-front sort (`zCam`), curved 3D quadratic Bézier arcs with traveling light pulses when `graph.isRunning && !prefersReducedMotion`, scheme-aware `UNIVERSE_CANVAS_PALETTES` (`>= 4.89:1` across all 8 theme backgrounds), high-contrast `--paper` rounded pill backdrops with `--ink` text for node labels, HiDPI (`Math.min(devicePixelRatio || 1, 2)`), pointer drag/wheel/click hit-test (`Math.max(16, screenR + 8)`), keyboard orbit/zoom/reset, and graceful Node/MockDOM guards (`typeof ResizeObserver`, `typeof requestAnimationFrame`, `canvas?.getContext?.('2d') === null`).
   - **Strict Single-Active-Canvas RAF & `bfcache` Safety**:
     - `setActive(true)` synchronously re-measures container bounds (`getBoundingClientRect`) and draws one immediate frame (preventing `0×0` blanks when switching to `#view-universe`).
     - `setActive(false)` cancels RAF immediately (`cancelAnimationFrame(rafId); rafId = 0`). `destroy()` disconnects `ResizeObserver`, removes listeners, and cancels RAF.
     - `console-ui.mjs` routes `applyViewDom`, `visibilitychange`, and `pageshow` (`event.persisted`) through `syncActiveUniverseCanvases()` so at most ONE visible `<canvas>` animates; `pagehide` calls `setActive(false)` on `event.persisted` and `destroy()` on full unload.
3. **Full `.sky-shell` Observatory (`#view-universe`)**:
   - Header: `<h2>Knowledge Map</h2>`, `#universe-counts-pill`, and 5 lens filter pills (`[data-universe-lens]`): `All Orbits` (`all`), `Suggested Fixes` (`fixes`), `Ready Answers` (`ready`), `Official Guides` (`guides`), `Patterns` (`patterns`).
   - 2-column `.sky-shell` (`grid-template-columns: minmax(0, 1.58fr) minmax(18rem, 23rem)`, stacking to 1 column at `<= 900px`; `.sky-stage` has explicit `min-block-size: 320px`):
     - Left `.sky-stage`: `<canvas id="universe-full-canvas" tabindex="0" aria-label="Interactive 3D Knowledge Map">` + `#universe-hover-hint` + `.sky-tools` (`#btn-uni-play` Play/Pause, `#btn-uni-out` `−`, `#btn-uni-fit` `Fit`, `#btn-uni-in` `+`, `#btn-uni-reset` `Reset`).
     - Right docked `#universe-node-inspector`: plain badge, title, sanitized summary, optional quote snippet, `#btn-uni-copy-reply` (`"Copy Reply"`, disabled when no verified reply), `#link-uni-guide` (`"Open Official Guide ↗"` — human label in text, URL strictly in `href`), and `#btn-uni-jump-report` (`"Jump to Full Report Card →"`, switching to `'reports'`, setting filter `'ALL'`, selecting that case's page, and scrolling `[data-case-id="..."]` into view).

### 2.4 View 3 — `Report & Replies` (`#view-reports`) & Standalone HTML Export (`harness-exporter.mjs`)
1. **100% Plain-English View Model & Standalone HTML (`harness-exporter.mjs`)**:
   - Import `formatHumanDisposition`, `formatHumanRunStatus`, `formatHumanPatternRow`, and `sanitizeVisibleDisplayText` from `./universe-model.mjs`.
   - `buildExecutiveBriefViewModel(run)`: emits `operatingCostBadge: '$0/mo Local Browser Storage'`, `sourceBadge: isAdHoc ? 'Single Question' : 'Public Developer Forum'`, plain-English `cards[*].eyebrow` (`'READY REPLIES'`, `'DOC CLARIFICATIONS'`, `'ALREADY CLEAR'`, `'PATTERNS & COST'`), `plainVerdictLabel: formatHumanDisposition(eff.effectiveDisposition).label`, and sanitized `plainTakeaway` (never exposing raw `Outcome A/B`, `L1`, `Negative Control`, `IndexedDB`, or raw slugs).
   - `buildHarnessEditorialHtmlReport(run, opts)`: emits 100% plain English (`What TechDocs Says Today`, `Suggested Clearer Wording`, `Confirm with Engineering`, `Leave current TechDocs page unchanged`, `$0/mo Local Browser Storage`, human pattern rows via `formatHumanPatternRow`, sanitized summary, human link text with URLs in `href`; zero `NO_CHANGE`, `Outcome A/B`, `Hooks Fired`, `SPR`, `L1`, `IndexedDB`, or `<script>` tags) while preserving `data-theme` / `data-scheme`.
   - Preserve `buildHarnessMarkdownReport`, `buildHarnessCsv` (12 columns), and `buildHarnessXlsx` (3 sheets) schemas intact for `harness-exporter.test.mjs`.
2. **In-App Report Structure (`#view-reports`)**:
   - Top bar: `#select-run-history` (human status via `formatHumanRunStatus`) + exports (`#btn-export-html` `"Export HTML Report"`, `#btn-export-md` `"Markdown"`, `#btn-export-csv` `"CSV"`, `#btn-export-xlsx` `"Excel"`, `#btn-export-json` `"JSON"`).
   - `#editorial-preview-summary`: 60-Second Summary (4 plain-English cards; never renders raw `writerReport.executiveSummary` or `IndexedDB`/`MV3` cost strings visibly).
   - `#analytics-charts-wrap`: 2 plain-English SVG charts (`Documentation Decisions` & `Answer Readiness`).
   - `#pattern-summary-container`: Recurring Writing Patterns table rendered via `formatHumanPatternRow` (`Writing Pattern`, `Questions`, `Scope`, `Review Status`, `Recommendation`) + plain-English `$0/mo local browser storage` cost strip.
   - Case-by-case section headed by `<h2 id="heading-cases" class="studio-h2">Questions, Ready Replies &amp; Suggested Doc Fixes</h2>` with `#case-filter-bar` (`All Questions`, `Suggested Doc Fixes`, `Docs Already Clear`, `Needs Device Info`) and `#cases-container`:
     - Each card (`data-case-id="<id>"`): human title, `formatHumanDisposition` badge, human source link (`"View Forum Post ↗"` with URL strictly in `href`, or `"Single Question"` badge), prominent **Ready-to-Send Reply** box with 1-click **`Copy Reply`** button, green **`"Leave current TechDocs page unchanged"`** badge for `NO_CHANGE_CANDIDATE`, or side-by-side **`"What TechDocs Says Today"`** vs **`"Suggested Clearer Wording"`** + **`"Confirm with Engineering"`** for review candidates.
     - Collapsed `<details class="case-quotes-details"><summary>View verified source quotes (N)</summary>` housing `.claim-list button` quote-inspector triggers (preserving `<dialog id="quote-inspector-modal">` with `#btn-close-inspector`, `#inspector-title`, `#inspector-meta`, `#inspector-link`, `#inspector-excerpt`, `mark.quote-highlight`) and raw verification rationale safely out of default visible text.
     - Plain-English reviewer buttons (`Approve Suggestion`, `Keep Docs Unchanged`, `Needs Engineering Check`, `Need More Info`).
   - Collapsed `<details id="details-raw-markdown"><summary>View Markdown Source</summary><pre id="markdown-report-preview"></pre></details>`.

### 2.5 View 4 — `Settings` (`#view-settings`) & Verified WCAG 2.1 AA Tokens
1. **Card 1 — `AI Model Connection`**:
   - `#select-provider-preset` friendly labels (`Google Gemini (Recommended)`, `OpenAI (GPT)`, `Northwestern Campus AI (Local Lab)`, `Northwestern HTTPS Gateway`, `Custom Compatible Endpoint`) retaining exact option `.value`s (`google_gemini`, `openai_api`, `campus_c3dgx0`, `campus_alt_https`, `custom_openai`).
   - `#input-api-key` retains exact source `placeholder="Optional for campus gateway; required for Gemini/OpenAI"` (patched cleanly by `build_cws_release.py` to `"Paste your Google Gemini or OpenAI API key (stored in memory only)"`), `#btn-save-provider` (`"Save Connection"`), `#btn-probe-provider` (`"Test Connection"`), and `#provider-alert`.
   - Collapsed `<details id="details-custom-endpoint"><summary>Custom endpoint URL &amp; model name</summary>` housing `<input id="input-base-url" type="url" aria-describedby="err-base-url" value="http://c3dgx0.cs.northwestern.edu:8000/v1">` and `<input id="input-model-id" type="text" aria-describedby="err-model-id" value="nvidia/Qwen3.8-Flash-Next-FP4-Local">` (explicit `value="..."` attributes required by `patch_html_input_value` and `cws-pure.test.mjs`). Keep the `if (preset.requiresTlsTrustNote) ... else if (preset.isExternalCloud)` branch in `console-ui.mjs`.
2. **Card 2 — `Appearance`**:
   - Scheme toggle: `#btn-scheme-light` (`"Clear Paper (Light)"`) / `#btn-scheme-dark` (`"Night Ink (Dark)"`).
   - 4 full-name swatches (`[data-theme-choice]`): `Klein Blue` (`klein`, default), `Safety Orange` (`orange`), `Citron Lime` (`lime`), `Bauhaus Yellow` (`yellow`). Legacy stored prefs normalize cleanly (`swiss` → `klein`, `magazine` → `orange`, `forest` → `lime`).
   - **Verified WCAG 2.1 AA Palette (`>= 4.5:1` text, `>= 3.0:1` `--line-strong` borders & SVG marks; preserving all `--status-ok/warn/danger*` Light/Dark tokens in `:root` & `:root[data-scheme="dark"]` plus `150ms cubic-bezier(0.23, 1, 0.32, 1)` exact-property motion & `:active` `scale(0.98)`)**:

     | Theme · Scheme | `--ground` | `--paper` | `--paper-2` | `--ink` | `--text-body` | `--text-muted` | `--line-strong` | `--brand` | `--brand-hover` | `--brand-on` | `--brand-soft` |
     |---|---|---|---|---|---|---|---|---|---|---|---|
     | `klein` · `light` | `#EEEDE9` | `#FAFAF8` | `#F2F1ED` | `#0A0A0A` | `#252524` | `#52524F` | `#767570` | `#002FA7` | `#002280` | `#FFFFFF` | `#E6ECFB` |
     | `klein` · `dark` | `#111110` | `#1B1B1A` | `#242422` | `#F3F3F0` | `#DDDDD9` | `#B0B0AA` | `#7C7C76` | `#7898FF` | `#91ACFF` | `#060E2A` | `#1D2642` |
     | `orange` · `light` | `#EFE9DC` | `#F8F4EC` | `#EDE6D6` | `#141210` | `#2E2A26` | `#4F4B46` | `#756F66` | `#A62B05` | `#872203` | `#FFFFFF` | `#FCEAE3` |
     | `orange` · `dark` | `#161310` | `#201C17` | `#2A241D` | `#FAF6F0` | `#E2DBD1` | `#B5ACA0` | `#857B6E` | `#FF8F66` | `#FFA482` | `#1F0A03` | `#382117` |
     | `lime` · `light` | `#ECEFE4` | `#F7F9F2` | `#EBF0E1` | `#111706` | `#253010` | `#46522C` | `#6B7554` | `#3A5200` | `#2A3B00` | `#FFFFFF` | `#ECF5C9` |
     | `lime` · `dark` | `#10130C` | `#181C12` | `#222719` | `#F3F7EA` | `#D9E2C8` | `#AAB695` | `#788464` | `#C8EC18` | `#D8F54A` | `#0D1400` | `#263010` |
     | `yellow` · `light` | `#F0ECE1` | `#FAF8F1` | `#EFEAD9` | `#171306` | `#302914` | `#544B30` | `#7A7053` | `#6E4F00` | `#543C00` | `#FFFFFF` | `#FCF2C5` |
     | `yellow` · `dark` | `#14120B` | `#1D1A10` | `#282316` | `#FAF6E8` | `#E3DCC6` | `#B5AC90` | `#857C61` | `#FFD926` | `#FFE45C` | `#1C1400` | `#362C0A` |

3. **Card 3 — `Local Storage & Backup`**: Plain-English `$0/month` local-storage privacy note, `#app-version-note` (`v0.59.0`), fixed-plural `#workspace-counts-pill` (exact format `` `${forumCount} Forum Posts · ${validDocs.length} Official Guides (${quarantinedCount} Held for Version Check)` ``; `computeWorkspaceCountsSummary` returns `{ forumCount, validDocs, quarantinedCount, quarantinedUrls, pillText }`), `#btn-check-storage`, `#btn-export-bundle`, `#btn-import-bundle`, `#file-import-bundle`, `#storage-status-box`.
4. **Card 4 — Collapsed Advanced Diagnostics**: `<details id="details-advanced-diagnostics"><summary>Advanced verification safeguards &amp; activity log</summary>` (closed by default) housing `#metrics-bar`, `#select-retry-stage`, `#btn-retry-stage`, `#btn-append-followup`, `#legion-topology-svg-wrap`, `#stage-telemetry-box`, `#dag-grid`, `#hooks-summary-strip`, `#hooks-inspector-grid`, `#hook-ledger-list`, `#skills-catalog-grid`, and `#event-stream`.

### 2.6 Zero-Jargon Gate (`AC-NO-JARGON`), Release Packaging, Portal Visuals & Integrity Baselines
1. **Scoped `AC-NO-JARGON` Verification**:
   - Check `BANNED_VISIBLE_JARGON` (case-insensitive substrings) and `BANNED_VISIBLE_ACRONYMS` (case-insensitive `\b...\b`) across visible text of `.app-topbar`, `.app-nav`, `#view-console`, `#view-universe`, `#view-reports`, `#view-settings` (Cards 1–3, excluding closed `<details>`), AND `buildHarnessEditorialHtmlReport` output.
   - Check `BANNED_CHROME_ABBREVIATIONS` (`\b(?:SW|KB|MG|FR)\b`, case-sensitive) strictly on UI chrome (`.app-topbar`, `.app-nav`, `#view-settings` Appearance card) so legitimate Zebra forum/TechDocs content (`"KB"`, `"SW"`) never false-fails.
   - Node MockDOM (`studio-ui-v59.test.mjs`) uses a deterministic `collectVisibleText(root)` walker skipping `hidden`, `<script>`/`<style>`, non-`<summary>` children of closed `<details>`, and `<input>`/`<textarea>` values; Chromium (`e2e_chrome_campus.py`) evaluates real rendered `innerText` with the identical token list.
2. **Packaging, Store Screenshots & Portal Visuals (Track 3)**:
   - `build_cws_release.py`: Bump `VERSION = "0.59.0"`; update `build_cws_manifest`, `build_firefox_manifest`, and `validate_firefox_archive` to `"Zebra TechDocs Assistant"` / `"Open Zebra TechDocs Assistant"`; update `patch_cws_provider_defaults` (`select-provider-preset` friendly labels + placeholder `"(stored in memory only)"`); rewrite `build_promo_html` to zero-jargon `v0.59.0` copy; delete `v0.58.0` ZIPs; produce `techdocs-research-harness-v0.59.0-{cws,firefox}.zip` + `SHA256SUMS`; update `verify_cws_zip_and_capture_1280x800_screenshots` (wait `#view-console:not([hidden])`, verify `#select-provider-preset`/`#input-base-url` on `#view-settings`, remove `#nav-skills` capture, use `preserve_icons=True`) capturing:
     1. `screenshot-1-console-topology-1280x800.png`: `#view-console` (`Ask & Audit` + 5-step stepper + mini 3D Map + inline reply),
     2. `screenshot-2-zero-url-scout-1280x800.png`: `#view-universe` (full `.sky-shell` 3D Knowledge Map + `#universe-node-inspector`),
     3. `screenshot-3-analytics-charts-1280x800.png`: `#view-reports` (60-Second Summary + plain-English charts + patterns),
     4. `screenshot-4-outcome-b-cases-1280x800.png`: `#view-reports` scrolled to `#heading-cases` (human case cards, `Copy Reply`, before/after wording diffs),
     5. `screenshot-5-quote-provenance-1280x800.png`: `#view-reports` after opening first `.case-quotes-details` and clicking `.claim-list button` (`#quote-inspector-modal[open]`).
   - `check_version_parity.py`: Default `--expected 0.59.0`; reject retired `v?0\.5[5678]\.(?:0|x)` outside the historical provenance allowlist.
   - `build_final_vercel_portal.py`: Bump BOTH `v0.58.0` occurrences (lines `310` and `696`) to `v0.59.0`, refresh Tab 4 alt text/copy (lines `617–618`), set `crop_top=0` on `v0.59.0` screenshots, and add `--portal-tab4-assets` updating `document-reader/{index.html,harness-console-topology.png,harness-analytics-outcome-b.png}` (leaving `#cases`, Read-Only PDF, and `style.css` untouched) plus serving `research-platform/frontend` via an ephemeral local `http.server` in Playwright to capture `docs/assets/{vercel-portal-hero.png,vercel-live-audit.png}` without creating temp files inside `research-platform/`.
   - **Chained Baseline Integrity**: Update `STUDIO_RELEASE_ADDITIONS_20261223` in `test_ehs_lifecycle.py` (+10 added `v0.59.0` paths, −2 removed `v0.58.0` ZIPs), keep `before` hashes intact in `STUDIO_RELEASE_TRANSITIONS_20261223`, update `after` LF Git blob SHA-1s strictly in dependency order `test_android_integration.py` → `test_device_readiness.py` → `test_ehs_lifecycle.py`, and execute `regenerate_review_manifest()` as the **final** Wave 2 write step before `AC-07`.

---

## 3. Alternatives Considered

1. **Bundle Three.js / WebGL or Rough.js for the 3D Knowledge Map**: *Rejected* — breaks zero-third-party-runtime-dependency security hygiene, inflates store ZIPs by `>500 KB`, and risks WebGL context loss in Side Panels and headless CI. Pure HTML5 2D Canvas perspective projection (`FOCAL = 4.2`) delivers HiDPI depth sorting, spring inertia, and curved 3D arcs with zero external libraries.
2. **Animate Both Mini and Full Universe Canvases Simultaneously**: *Rejected* — wastes CPU/battery on hidden views and drops frames in narrow Side Panels. Strict `setActive(isVisible)` guarantees at most one visible `<canvas>` runs RAF at any moment.
3. **Delete 9-Stage Topology, Hooks, and Retry Controls**: *Rejected* — sacrifices audit observability. Moving all diagnostic panels into default-closed `<details id="details-advanced-diagnostics">` inside `Settings` keeps everyday views 100% uncluttered while preserving engineering diagnostics.
4. **Rewrite CSV / XLSX / Markdown Export Columns**: *Rejected* — breaks downstream Excel/CSV parsers verified by `harness-exporter.test.mjs`. Keeping structured machine exports compatible while making the live UI, 60-Second Summary, and standalone `.html` report 100% plain English serves both audiences cleanly.

---

## 4. Implementation Plan

### 4.1 Read-Only Invariant Files (Zero Modifications Permitted)
- `browser-harness/deliverables/{Zebra_EMC_Run_Audit.json,e2e_acceptance_receipt.json,Zebra_EMC_Client_Matrix.csv,Zebra_EMC_Client_Workbook.xlsx}`
- `research-platform/frontend/document-reader/{Zebra_Final_Findings_20261207.pdf,table-data.json,zebra-cases.csv,zebra-cases.xlsx,priority-cases.csv,priority-cases.xlsx,prospective-harness-matrix.csv,prospective-harness-workbook.xlsx,style.css}`
- `browser-harness/extension/icons/{icon-16.png,icon-32.png,icon-48.png,icon-128.png}` and `browser-harness/cws-release/store-assets/icon-128.png`
- `browser-harness/extension/{agent-orchestrator.mjs,background.js,domain-skills.mjs,harness-hooks.mjs,harness-run-store.mjs,llm-provider.mjs,official-document-intake.mjs,techdocs-scout.mjs}`
- `browser-harness/docs/{CONCEPTS-v0.58.0.md,DESIGN-v0.58.0-STUDIO-RESILIENCE-PARITY-AND-RELEASE.md,DESIGN-LEDGER-v0.58.0.json,CODE-LEDGER-v0.58.0.json,CONCEPTS-v0.59.0.md,DESIGN-v0.59.0-KNOWLEDGE-UNIVERSE-AND-SIMPLE-UX.md,DESIGN-LEDGER-v0.59.0.json}`
- `research-platform/frontend/original/**`

### 4.2 Disjoint 3-Track Ownership & Two-Wave Execution Barrier
- **Wave 1 (Parallel)**: Track 1 (`impl-core`, 7 files) and Track 2 (`impl-ui`, 7 files) author against verbatim `§2.1`–`§2.5` contracts; Track 3 (`impl-release`, 39 files) prepares scripts, docs, and test updates.
- **Wave 2 (Sequential Barrier after Track 1 + Track 2 `[done]`)**: Track 3 verifies LF endings, deletes `v0.58.0` ZIPs, builds `v0.59.0` `-cws.zip` & `-firefox.zip` + `SHA256SUMS`, regenerates `store-assets/*.png` (`preserve_icons=True`), runs `build_final_vercel_portal.py --portal-tab4-assets`, writes `CODE-LEDGER-v0.59.0.json`, updates chained LF Git blob SHA-1 `after` tuples strictly in order `test_android_integration.py` → `test_device_readiness.py` → `test_ehs_lifecycle.py`, executes `regenerate_review_manifest()` **last**, and runs `AC-01`..`AC-08`.
- **Zero-Overlap Proof**: `Track 1 ∩ Track 2 = ∅`, `Track 1 ∩ Track 3 = ∅`, `Track 2 ∩ Track 3 = ∅`, `(Track 1 ∪ Track 2 ∪ Track 3) ∩ §4.1 = ∅`.

#### Track 1 (`impl-core`) — Manifest, Pure Universe Model, Plain-English Exporter & Core Tests (7 Files)
| File Path | Action | Scope |
|---|---|---|
| `browser-harness/extension/manifest.json` | Modify | Bump `0.59.0`, plain-English name/title/description/commands; preserve 4 permissions & `options_ui`. |
| `browser-harness/extension/universe-model.mjs` | Create | Import from `./domain-skills.mjs`; export `HUMAN_PRODUCT_LABELS`, `HUMAN_PIPELINE_STEPS`, `BANNED_VISIBLE_JARGON`, `BANNED_VISIBLE_ACRONYMS`, `BANNED_CHROME_ABBREVIATIONS`, `formatHumanDisposition`, `formatHumanRunStatus`, `sanitizeVisibleDisplayText`, `formatHumanPatternRow`, `computeHumanStepStates`, `buildKnowledgeUniverseGraph`. |
| `browser-harness/extension/harness-exporter.mjs` | Modify | Use `universe-model.mjs` formatters/sanitizers in `buildExecutiveBriefViewModel` & `buildHarnessEditorialHtmlReport`; preserve CSV/XLSX/MD contracts. |
| `browser-harness/tests/universe-model.test.mjs` | Create | Unit-test standby/live `buildKnowledgeUniverseGraph`, `{url,state}` + `string[]` quarantine dedup, `isRunning` on 0-case run, `computeHumanStepStates` precedence, `sanitizeVisibleDisplayText`, `formatHumanPatternRow`, and plain-English Brief/HTML. |
| `browser-harness/tests/baseline-compat.test.mjs` | Modify | Expect `manifest.version === '0.59.0'` and updated manifest strings while preserving legacy/quarantine checks. |
| `browser-harness/tests/harness-hooks.test.mjs` | Modify | Align `buildHarnessEditorialHtmlReport` assertion with plain-English `'Docs Already Clear'`. |
| `browser-harness/tests/orchestrator-v58.test.mjs` | Modify | Split HTML (`'Single Question'`) vs MD/CSV/XLSX (`'Ad-Hoc L1 / Developer Question'`) ad-hoc assertions and align `buildExecutiveBriefViewModel` checks to `v0.59.0` plain-English copy. |

#### Track 2 (`impl-ui`) — 4-View Zero-Jargon Studio UI, 3D Canvas Controller & UI Tests (7 Files)
| File Path | Action | Scope |
|---|---|---|
| `browser-harness/extension/harness.html` | Modify | Literal `v0.59.0` marker, `.app-topbar` + 4-view `.app-nav`, 2-mode workbench, `#human-stepper`, `#single-answer-card`, dual `<canvas>` nodes, `.sky-shell` Observatory, plain-English reports with `#heading-cases`, `#quote-inspector-modal`, collapsed `.case-quotes-details`, `#details-custom-endpoint` (retaining `value="..."` on base-url/model-id), `#details-advanced-diagnostics`. |
| `browser-harness/extension/console.css` | Modify | `v0.59.0` header, `.app-topbar` wrap rules, 4-tab `<= 640px` bar, `.sky-shell` & explicit `.sky-stage`/`.mini-universe-stage` heights, verified 8 `(klein|orange|lime|yellow) × (light|dark)` WCAG 2.1 AA + `--status-*` tokens, Emil `150ms` motion, `0px` overflow at `360/380/1280/1440/1460px`. |
| `browser-harness/extension/universe-canvas.mjs` | Create | `UNIVERSE_CANVAS_PALETTES` & `createUniverseController`: 3D perspective (`FOCAL = 4.2`), spring inertia, painter's sort, traveling pulses, `--paper`/`--ink` label pills, `setActive(true)` sync-measure+draw, `ResizeObserver.disconnect()` on `destroy()`, Node/MockDOM guards. |
| `browser-harness/extension/studio-art.mjs` | Modify | Add pure-SVG icons (`universe`, `settings`, `expand`, `copy`) preserving existing exports. |
| `browser-harness/extension/console-ui.mjs` | Modify | `STUDIO_VERSION = '0.59.0'`, `VALID_VIEWS`, `resolveLegacyViewRoute` (startup + `hashchange`), 2-mode workbench, `data-capture-state`+`data-capture-url` (cleared on click), 5-step stepper, `#single-answer-card` via `buildExecutiveBriefViewModel`, dual canvas `syncActiveUniverseCanvases()` (`applyViewDom` + `pageshow` + `visibilitychange`), plain-English Reports (human `<a>` labels, collapsed quotes/rationale), Settings cards, `quarantinedUrls` in `computeWorkspaceCountsSummary`, non-duplicate toast/feedback. |
| `browser-harness/tests/studio-ui-v58.test.mjs` | Modify | Update preserved v0.58 invariants (`'klein'` base theme in `resolveCssTokenMap`, 8-palette + `--status-*` WCAG matrix, updated `pillText`, remove `#btn-jump-quick-triage`, two-phase init, `#metrics-bar`, `confirmResetUnknownStage`, `pagehide`/`pageshow`, Executive Brief). |
| `browser-harness/tests/studio-ui-v59.test.mjs` | Create | Test `AC-NO-JARGON` via `collectVisibleText` + `BANNED_VISIBLE_JARGON`/`BANNED_VISIBLE_ACRONYMS`/`BANNED_CHROME_ABBREVIATIONS` (including real `Zebra_EMC_Run_Audit.json` fixture), 4-view + `hashchange` legacy redirects, non-duplicate toast isolation, single-active-canvas RAF + `bfcache`, `universe-canvas.mjs`, `#btn-uni-jump-report`, 5-step stepper, and `#btn-copy-single-reply` gating. |

#### Track 3 (`impl-release`) — Packaging, Store/Portal Visuals, Parity Gate, Docs & Chained CI Tests (39 Files)
| File Path | Action | Scope |
|---|---|---|
| `browser-harness/scripts/build_cws_release.py` | Modify | Bump `VERSION = "0.59.0"`; update CWS/Firefox manifest/validator (`"Zebra TechDocs Assistant"` / `"Open Zebra TechDocs Assistant"`), `patch_cws_provider_defaults`, plain-English `build_promo_html`, and 5-screenshot Playwright capture flow (`preserve_icons=True`). |
| `browser-harness/scripts/check_version_parity.py` | Modify | Default `--expected 0.59.0`; reject retired `0.55.0`–`0.58.0` outside allowlist. |
| `browser-harness/scripts/build_final_vercel_portal.py` | Modify | Bump lines `310` & `696` to `v0.59.0`, refresh Tab 4 alt text (`617–618`), set `crop_top=0`, add `--portal-tab4-assets` updating Tab 4 HTML/PNGs and capturing `docs/assets/vercel-*.png` via ephemeral local server without touching PDF/`style.css`. |
| `browser-harness/tests/cws-pure.test.mjs` | Modify | Assert `0.59.0` CWS & Firefox ZIP determinism, `universe-model.mjs` + `universe-canvas.mjs` inclusion, `"Open Zebra TechDocs Assistant"`, zero dev tokens. |
| `browser-harness/tests/e2e_chrome_campus.py` | Modify | Update offline & live paths to `0.59.0` 4-view nav (`#mode-btn-batch`, `#workbench-feedback[data-capture-state][data-capture-url]`, `#nav-settings` for `#workspace-counts-pill`/`#metrics-bar`/`#provider-alert`, `'Review Ready'`/`'AI Ready'`), `AC-NO-JARGON` `innerText` check, non-blank 3D canvas pixel check, `360/380/1280/1440/1460px` overflow, and `--write-receipt` guard. |
| `browser-harness/cws-release/techdocs-research-harness-v0.58.0-cws.zip` | Delete | Remove superseded `v0.58.0` Chrome Web Store archive. |
| `browser-harness/cws-release/techdocs-research-harness-v0.58.0-firefox.zip` | Delete | Remove superseded `v0.58.0` Firefox MV3 archive. |
| `browser-harness/cws-release/techdocs-research-harness-v0.59.0-cws.zip` | Create | Wave 2 deterministic `--cws-pure` Chrome Web Store archive. |
| `browser-harness/cws-release/techdocs-research-harness-v0.59.0-firefox.zip` | Create | Wave 2 deterministic `--firefox` Firefox 140+ MV3 archive. |
| `browser-harness/cws-release/SHA256SUMS` | Modify | Pin SHA-256 of `techdocs-research-harness-v0.59.0-cws.zip`. |
| `browser-harness/cws-release/store-assets/promo-small-440x280.png` | Modify | Regenerated plain-English `v0.59.0` 24-bit RGB small promo tile. |
| `browser-harness/cws-release/store-assets/promo-marquee-1400x560.png` | Modify | Regenerated plain-English `v0.59.0` 24-bit RGB marquee promo tile. |
| `browser-harness/cws-release/store-assets/screenshot-1-console-topology-1280x800.png` | Modify | Regenerated `1280x800` RGB screenshot of View 1 `Ask & Audit` + mini 3D Map. |
| `browser-harness/cws-release/store-assets/screenshot-2-zero-url-scout-1280x800.png` | Modify | Regenerated `1280x800` RGB screenshot of View 2 `Knowledge Map` 3D Observatory. |
| `browser-harness/cws-release/store-assets/screenshot-3-analytics-charts-1280x800.png` | Modify | Regenerated `1280x800` RGB screenshot of View 3 `Report & Replies` summary & charts. |
| `browser-harness/cws-release/store-assets/screenshot-4-outcome-b-cases-1280x800.png` | Modify | Regenerated `1280x800` RGB screenshot of View 3 plain-English case cards & diffs. |
| `browser-harness/cws-release/store-assets/screenshot-5-quote-provenance-1280x800.png` | Modify | Regenerated `1280x800` RGB screenshot of `#quote-inspector-modal[open]`. |
| `research-platform/frontend/document-reader/index.html` | Modify | Updated Tab 4 `v0.59.0` copy (`#cases` preserved byte-for-byte). |
| `research-platform/frontend/document-reader/harness-console-topology.png` | Modify | Optimized (`crop_top=0`) `v0.59.0` 3D Knowledge Map preview for Vercel Tab 4. |
| `research-platform/frontend/document-reader/harness-analytics-outcome-b.png` | Modify | Optimized (`crop_top=0`) `v0.59.0` plain-English replies & diffs preview for Vercel Tab 4. |
| `research-platform/REVIEW_MANIFEST.json` | Modify | Regenerated **last** in Wave 2 (after chained test SHA-1 updates) with exact sorted LF SHA-256 digests. |
| `docs/assets/hero-banner-dark.svg` | Modify | Update badge text to `v0.59.0`. |
| `docs/assets/hero-banner-light.svg` | Modify | Update badge text to `v0.59.0`. |
| `docs/assets/vercel-portal-hero.png` | Modify | Refreshed Vercel portal hero screenshot reflecting `v0.59.0`. |
| `docs/assets/vercel-live-audit.png` | Modify | Refreshed Vercel Tab 4 extension screenshot reflecting `v0.59.0`. |
| `.github/workflows/browser-harness-tests.yml` | Modify | Bump parity check and ZIP verification target to `0.59.0`. |
| `.github/ISSUE_TEMPLATE/bug_report.yml` | Modify | Update extension version option to `v0.59.0`. |
| `README.md` | Modify | Update root badges/links to `v0.59.0` (preserve fenced `2026-12-07` historical `v0.56.0` receipt). |
| `STATUS.md` | Modify | Update repository release status to `v0.59.0`. |
| `CHANGELOG.md` | Modify | Prepend `## [0.59.0] - 2026-12-23` release summary. |
| `SECURITY.md` | Modify | Update supported version series to `v0.59.x` / `v0.59.0`. |
| `browser-harness/README.md` | Modify | Update feature tour (`Ask & Audit`, `Knowledge Map`, `Report & Replies`, `Settings`) to `v0.59.0`. |
| `browser-harness/LOAD-UNPACKED.md` | Modify | Update Chrome & Firefox loading instructions to `v0.59.0`. |
| `browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md` | Modify | Update active release package instructions to `v0.59.0` (preserve fenced `v0.56.0` receipt). |
| `browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md` | Modify | Update active extension version references to `v0.59.0`. |
| `browser-harness/docs/CODE-LEDGER-v0.59.0.json` | Create | Wave 2 implementation & verification ledger registered in `STUDIO_RELEASE_ADDITIONS_20261223`. |
| `research-platform/tests/test_android_integration.py` | Modify | Keep `before` intact; update `after` LF Git blob SHA-1s in `STUDIO_RELEASE_TRANSITIONS_20261223` for `README.md`, `STATUS.md`. |
| `research-platform/tests/test_device_readiness.py` | Modify | Keep `before` intact; chain `test_android_integration.py` LF SHA-1 `after` in `STUDIO_RELEASE_TRANSITIONS_20261223`. |
| `research-platform/tests/test_ehs_lifecycle.py` | Modify | Update `STUDIO_RELEASE_ADDITIONS_20261223` (+10 `v0.59.0` files, −2 `v0.58.0` ZIPs) & chain `test_device_readiness.py` LF SHA-1 `after`. |

*(Count check: Track 1 = `7`, Track 2 = `7`, Track 3 = `39` = `53` total unique paths; `0` overlaps across tracks or Read-Only `§4.1`.)*

### 4.3 Runnable Acceptance Criteria (`AC-01`..`AC-08`)
- **`AC-01` (Core & Universe Model Tests)**: `node --test browser-harness/tests/universe-model.test.mjs browser-harness/tests/baseline-compat.test.mjs browser-harness/tests/harness-exporter.test.mjs browser-harness/tests/harness-hooks.test.mjs browser-harness/tests/orchestrator-v58.test.mjs` exits `0`.
- **`AC-02` (UI Craft, WCAG 2.1 AA & Single-Canvas Guard)**: `node --test browser-harness/tests/studio-ui-v58.test.mjs browser-harness/tests/studio-ui-v59.test.mjs` exits `0`, verifying all 8 `(klein|orange|lime|yellow) × (light|dark)` + `--status-*` + `UNIVERSE_CANVAS_PALETTES` contrast pairs, zero inline styles/`innerHTML`, `hashchange` legacy redirects, non-duplicate toast isolation, `#btn-uni-jump-report`, and strict single-visible-canvas RAF + `bfcache` lifecycle.
- **`AC-03` (`AC-NO-JARGON` Zero-Jargon Gate)**: `studio-ui-v59.test.mjs` (Node DOM walker against real `Zebra_EMC_Run_Audit.json` + HTML export) and `e2e_chrome_campus.py` (real Chromium `innerText`) assert zero matches from `BANNED_VISIBLE_JARGON`/`BANNED_VISIBLE_ACRONYMS` across `.app-topbar`, `.app-nav`, all 4 views (default-closed `<details>`), and standalone HTML export, plus zero `BANNED_CHROME_ABBREVIATIONS` in UI chrome.
- **`AC-04` (Deterministic Multi-Target Packaging)**: `node --test browser-harness/tests/cws-pure.test.mjs` exits `0`, proving byte-identical `v0.59.0` `-cws.zip` and `-firefox.zip` builds containing `universe-model.mjs` and `universe-canvas.mjs`, zero dev tokens, and valid PNG IHDR icons.
- **`AC-05` (Real-Chromium E2E, 3D Canvas & 5-Width Layout)**: PowerShell `$env:HARNESS_E2E_SKIP_LIVE_LLM='1'; python browser-harness/tests/e2e_chrome_campus.py` (Linux: `HARNESS_E2E_SKIP_LIVE_LLM=1 python browser-harness/tests/e2e_chrome_campus.py`) exits `0` with `0` console/page errors, non-blank 3D canvas pixels on both `Ask & Audit` and `Knowledge Map`, `0px` horizontal overflow across `360/380/1280/1440/1460px`, visible `↗ Full View` in `.app-topbar`, and `4`-URL quarantine verified.
- **`AC-06` (Version Parity & Store PNG Specs)**: `python browser-harness/scripts/check_version_parity.py --expected 0.59.0` exits `0`, AND `python -c "from PIL import Image; import pathlib; d=pathlib.Path('browser-harness/cws-release/store-assets'); specs={'promo-small-440x280.png':(440,280),'promo-marquee-1400x560.png':(1400,560),**{f'screenshot-{i}-{n}-1280x800.png':(1280,800) for i,n in [(1,'console-topology'),(2,'zero-url-scout'),(3,'analytics-charts'),(4,'outcome-b-cases'),(5,'quote-provenance')]}}; assert all(Image.open(d/k).size==v and Image.open(d/k).mode=='RGB' for k,v in specs.items())"` exits `0`.
- **`AC-07` (Full Research-Platform & Chained SHA-1 Suite)**: `pytest research-platform/tests` exits `0`, validating `REVIEW_MANIFEST.json`, `STUDIO_RELEASE_ADDITIONS_20261223`, `#cases` preservation in `document-reader/index.html`, and all chained LF Git blob SHA-1 baselines.
- **`AC-08` (Read-Only Integrity)**: Pre-Wave-1 vs post-Wave-2 SHA-256 digest comparison (paired with `git status --porcelain` check for untracked additions under `§4.1`) confirms zero byte mutations to any Read-Only file listed in `§4.1`.
