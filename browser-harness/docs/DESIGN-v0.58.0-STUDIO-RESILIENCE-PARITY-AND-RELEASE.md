# TechDocs Research Harness Studio v0.58.0 — Usability, Background Resilience, Visual Craft, and Release Parity Design

## 1. Problem

Clicking the TechDocs Research Harness Studio browser extension icon on an ordinary web page attempts an immediate text-selection capture that fails and flashes an error badge, while opening the studio interface delays button responsiveness behind startup storage reads, requires manual forum web addresses even for quick support questions, and displays raw report text instead of a plain-English visual summary. During multi-minute evaluation runs, switching to another browser tab throttles timer callbacks and stalls progress, whereas closing or reloading the studio mid-session leaves temporary download blobs and event listeners behind and breaks interrupted-stage reset recovery. Capturing an official Zebra documentation page whose version number appears only in the top navigation header rather than the article body causes the document intake step to throw an unhandled error instead of quarantining the page cleanly, and hovering over the active sidebar navigation tab drops text contrast to near-invisible levels while adjacent run metrics concatenate without spaces. Finally, the repository lacks cross-platform line-ending rules, automated version-parity verification, Firefox extension packaging, and updated historical baseline transitions in the research-platform test suite, causing automated continuous-integration workflows to fail.

---

## 2. Technical Plan

### 2.0 Terminology, Acronym Reference, and 9-Role Pipeline Map

| Term / Acronym | Plain-English Definition |
|---|---|
| **MV3 (Manifest Version 3)** | Current Chromium and Firefox WebExtensions specification requiring a declarative `manifest.json`, background service worker (or event scripts in Firefox), and strict extension page security policies. |
| **Browser CSP (Content Security Policy)** | Security policy enforced on extension pages (`script-src 'self'; style-src 'self'; object-src 'none'`), forbidding inline JavaScript, inline styles, remote scripts, and undeclared network origins. |
| **StageNow CSP (Configuration Service Provider)** | Zebra Android device-management plug-in module (such as `FileMgr` in `stagenow/5-4/csp/file/`) documented on `techdocs.zebra.com`; distinct from browser Content Security Policy. |
| **EMC (Enterprise Mobile Computing)** | Zebra Technologies' Android rugged mobile computer software portfolio covered by the studio (`datawedge`, `enterprise-browser`, `emdk-for-android`, `emdk-for-xamarin`, `stagenow`, and `ehs`). |
| **EHS (Enterprise Home Screen)** | Zebra's Android kiosk and lockdown launcher application (`techdocs.zebra.com/ehs/...`, product slug `'ehs'`). |
| **L1 Support Triage** | First-line (Level 1) developer and customer technical support triage answering incoming questions using public documentation before engineering escalation. |
| **SPR (Software Problem Report)** | Internal Zebra engineering defect ticket; the studio operates strictly on public developer questions and public documentation (`not an SPR`). |
| **CWS Pure (`--cws-pure`)** | Production Chrome Web Store build profile containing zero development keys, zero loopback or campus HTTP hosts (`c3dgx0`, `192.168.*`, `127.0.0.1`, `localhost`), zero install-time host permissions, and strictly HTTPS-only optional host permissions. |
| **BYOK (Bring Your Own Key)** | User-supplied Google Gemini or OpenAI API key stored exclusively in volatile `chrome.storage.session` (RAM-only, cleared on browser exit) and never persisted to disk or exports. |
| **PII (Personally Identifiable Information)** | Sensitive tokens such as email addresses, bearer tokens, and API keys scrubbed client-side via `scrubSensitiveText` (`post-fetch-scrub` hook) before storage or model prompts. |
| **IndexedDB (`IDB`)** | Browser-local transactional object database storing forum snapshots (`ForumAuthorStore`), official documentation receipts (`OfficialDocumentStore`), version audits (`VersionAuditStore`), and run checkpoints (`HarnessRunStore`) at `$0/month` server cost. |
| **HC-05 / HC-06 (`zebra-egm-harness-lock-v1`)** | Storage safety invariants in `harness-run-store.mjs`: `HC-05` forbids awaiting non-IDB Promises inside an open `IDBTransaction`; `HC-06` serializes active run execution under an exclusive Web Lock (`navigator.locks`, constant `HARNESS_LOCK_NAME = 'zebra-egm-harness-lock-v1'`) and transitions any interrupted `IN_FLIGHT` model request to `OUTCOME_UNKNOWN` (`run.status = 'INTERRUPTED_NEEDS_DECISION'`). |
| **9-Role Pipeline (`STAGE_ORDER`)** | Ordered stages executed by `agent-orchestrator.mjs`: **1. `PLANNER`** (scope & input validation) → **2. `COLLECTOR`** (source fetch, tab fallback, PII scrub & intake quarantine) → **3. `TECHDOCS_SCOUT`** (autonomous edition-hub crawl) → **4. `RETRIEVER`** (section routing & evidence batching, up to `25` cases) → **5. `ANALYST`** (chunked dual-outcome evaluation, 5 cases/batch) → **6. `GOLDFISH_REVIEWER`** (stateless cold verification stripped of Stage 5 verdicts, 5 cases/batch) → **7. `QUALITY_GATE`** (bounded Ralph-Loop counterexample & uninspected-block convergence check) → **8. `PATTERN_ANALYST`** (edition-stripped cross-case theme synthesis requiring `>= 2` independent cases) → **9. `WRITER`** (executive narrative, verbatim revision diffs, and cited reply synthesis). |
| **Outcome A / Outcome B** | Dual evaluation axes: **Outcome A** (Client Outcome 1 for documentation writers) diagnoses pre-post developer find/apply gaps and proposes verbatim revision diffs; **Outcome B** (Client Outcome 2 for L1 support) measures grounded answerability and drafts cited replies. |
| **Quarantine** | Deterministic exclusion of a `techdocs.zebra.com` page from answer evidence when its visible version label disagrees with its URL path (`PATH_CONTENT_VERSION_MISMATCH`), lists multiple conflicting editions (`MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED`), lacks any version label (`LABEL_NOT_FOUND`), mutates across captures (`CHANGED_SOURCE_REVIEW_REQUIRED`), or lacks an exact body edition marker (`BODY_EDITION_MARKER_MISSING`). |
| **URN (Uniform Resource Name)** | Non-network synthetic identifier `urn:zebra-adhoc:<id>` assigned to zero-URL Quick Triage questions so they never collide with `https://developer.zebra.com/...` URLs. |
| **FNV-1a (`fnv1a32Hex`)** | Deterministic 32-bit Fowler–Noll–Vo (`FNV-1a`) non-cryptographic hash formatted as 8 lowercase hexadecimal digits to derive stable default ad-hoc question IDs. |
| **OOXML (Office Open XML)** | ISO/IEC 29500 `.xlsx` spreadsheet archive format emitted natively by `harness-exporter.mjs` and `research-platform/scripts/build_case_exports.py`. |
| **PNG IHDR** | The mandatory 13-byte Image Header chunk at byte offset 8 of every `.png` file encoding exact pixel width, pixel height, bit depth, and color type. |
| **WCAG 2.1 AA** | Web Content Accessibility Guidelines Level AA requiring `>= 4.5:1` sRGB contrast for normal text and `>= 3.0:1` sRGB contrast for interactive UI control borders, focus rings, and graphical chart/icon marks (Criterion 1.4.11). |
| **WAF (Web Application Firewall)** | Edge bot-protection layer on `developer.zebra.com` that intermittently returns HTTP `403` to automated `fetch()` requests while permitting interactive browser tabs. |
| **LF / CRLF** | Unix Line Feed (`\n`) versus Windows Carriage-Return Line-Feed (`\r\n`) byte sequences. |

---

### 2.1 Pillar A — First-Click Extension Entry, Multi-Surface MV3 & Cross-Browser Safety

#### A.1 `browser-harness/extension/manifest.json` (`version: "0.58.0"`)
1. Bump `"version"` to `"0.58.0"`.
2. Keep `"permissions"` **strictly** `["activeTab", "scripting", "storage", "sidePanel"]` and `"side_panel": { "default_path": "harness.html" }` (top-level `"commands"` requires no `"commands"` permission string).
3. Add `"options_ui"` and non-colliding `"commands"` (`Alt+Shift+Y` and `Alt+Shift+H`, avoiding Firefox Desktop `Ctrl+Shift+Y` Downloads and `Ctrl+Shift+H` History shortcuts as well as macOS `Cmd+Shift+H` Homepage):
   ```json
   "options_ui": {
     "page": "harness.html",
     "open_in_tab": true
   },
   "commands": {
     "_execute_action": {
       "suggested_key": {
         "default": "Alt+Shift+Y",
         "mac": "Alt+Shift+Y"
       },
       "description": "Open TechDocs Research Harness Studio side panel"
     },
     "open-studio-tab": {
       "suggested_key": {
         "default": "Alt+Shift+H",
         "mac": "Alt+Shift+H"
       },
       "description": "Open TechDocs Research Harness Studio in a full browser tab"
     }
   }
   ```

#### A.2 `browser-harness/extension/background.js` — First-Click Fix, Firefox MV3 Compatibility & Active-Tab Radar
1. **Firefox-Safe `storage.local.setAccessLevel` & Double-Read DOM Capture (`HC-01`)**:
   - Replace unguarded `chrome.storage.local.setAccessLevel(...)` (`background.js:9`, which throws `TypeError` at load time in Firefox MV3 because Firefox only implements `setAccessLevel` on `storage.session`) with:
     ```js
     const ready = Promise.resolve(
       chrome.storage?.local?.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })
     ).catch(() => {});
     ```
   - Update `captureDoubleReadHtml(tab, pageFunc, validateUrl)` (`background.js:56–68`) so it works identically in Chromium (where `InjectionResult.documentId` is populated) and Firefox MV3 (where `documentId` is `undefined` and `target.documentIds` is unsupported):
     ```js
     async function captureDoubleReadHtml(tab, pageFunc, validateUrl) {
       const cleanTabUrl = String(tab.url || '').split('#')[0];
       validateUrl(cleanTabUrl);
       const first = (
         await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, func: pageFunc })
       )[0];
       if (!first?.result?.html) throw new Error('Cannot read document from target tab.');
       validateUrl(first.result.url);
       if (first.result.html.length > 1500000) {
         throw new Error('Captured HTML exceeds 1.5 MB local safety bound.');
       }
       const secondTarget = first.documentId
         ? { tabId: tab.id, documentIds: [first.documentId] }
         : { tabId: tab.id, frameIds: [0] };
       const second = (await chrome.scripting.executeScript({ target: secondTarget, func: pageFunc }))[0];
       if (
         (first.documentId && second?.documentId !== first.documentId) ||
         second?.result?.url !== first.result.url ||
         second?.result?.html !== first.result.html
       ) {
         throw new Error('Page DOM mutated during double-read capture; retry once page finishes loading.');
       }
       return { tabId: tab.id, url: first.result.url, title: first.result.title, html: first.result.html };
     }
     ```
2. **Eliminate `capture(tab)` & `'!'` Error Badge from `chrome.action.onClicked` (`lines 71–85`)**:
   - Define `configureStudioActionSurface()`:
     ```js
     function configureStudioActionSurface() {
       Promise.resolve(
         chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true })
       ).catch(() => {});
       Promise.resolve(chrome.action?.setBadgeText?.({ text: '' })).catch(() => {});
     }
     configureStudioActionSurface();
     chrome.runtime?.onInstalled?.addListener(configureStudioActionSurface);
     chrome.runtime?.onStartup?.addListener(configureStudioActionSurface);
     ```
   - Replace `chrome.action.onClicked.addListener` with a zero-capture, zero-error-badge opener:
     ```js
     chrome.action?.onClicked?.addListener((tab) => {
       if (chrome.sidePanel?.open && Number.isInteger(tab?.id)) {
         chrome.sidePanel.open({ tabId: tab.id }).catch(() => {
           chrome.tabs.create({ url: chrome.runtime.getURL('harness.html') });
         });
         return;
       }
       chrome.tabs.create({ url: chrome.runtime.getURL('harness.html') });
     });
     chrome.commands?.onCommand?.addListener((command) => {
       if (command === 'open-studio-tab') {
         chrome.tabs.create({ url: chrome.runtime.getURL('harness.html') });
       }
     });
     ```
   - Keep `capture()`, `case 'CAPTURE'`, `case 'LIST'`, `case 'PASTE'`, `case 'REVIEW'`, `case 'EXPORT'`, `case 'CLEAR_SAVED'`, and `ALLOWED_PAGES` (`'/panel.html'`, `'/guided.html'`, `'/result-contract.html'`, `'/harness.html'`, `'/classic-harness.html'`) intact for legacy developer compatibility.

3. **Zero-Injection `case 'INSPECT_ACTIVE_TAB'` Contract (`HC-01`, `HC-02`, `R-02`)**:
   - Invoked via `sendBackgroundMessage('INSPECT_ACTIVE_TAB', {})` (which unwraps `{ ok: true, data }` in `console-ui.mjs`).
   - Exact `data` return payload:
     ```js
     // {
     //   kind: 'FORUM_TOPIC' | 'FORUM_LISTING' | 'TECHDOCS_PAGE' | 'OTHER' | 'PERMISSION_NEEDED',
     //   tabId: number | null,
     //   url: string | null,
     //   title: string,
     //   product: string | null,
     //   edition: string | null,
     // }
     ```
   - Deterministic cross-browser & Full-Tab algorithm:
     1. Define `isInternalBrowserUrl(u)`: returns `true` when `typeof u === 'string'` and `/^(?:chrome-extension|moz-extension|chrome|about|edge|devtools|view-source):/i.test(u)`.
     2. Query `activeFocused = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => [])` and `allActive = await chrome.tabs.query({ active: true }).catch(() => [])`, ordering `activeFocused` first, and filter out tabs where `isInternalBrowserUrl(t.url)` is `true`.
     3. Query `zebraTabs = (await chrome.tabs.query({ url: ['https://developer.zebra.com/*', 'https://techdocs.zebra.com/*'] }).catch(() => [])).filter(t => Number.isInteger(t?.id) && typeof t.url === 'string').sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)) || (b.lastAccessed || 0) - (a.lastAccessed || 0))`.
     4. Build ordered candidate list `[...externalActiveWithUrls, ...zebraTabs]` (deduplicated by `tab.id`) and classify the first matching Zebra tab:
        - `cleanUrl = t.url.split('#')[0]`:
        - If `normalizeForumUrl(cleanUrl)` succeeds -> `{ kind: 'FORUM_TOPIC', tabId: t.id, url: normalizeForumUrl(cleanUrl), title: String(t.title || '').slice(0, 300), product: null, edition: null }`.
        - Else if `new URL(cleanUrl).hostname === 'developer.zebra.com'` -> `{ kind: 'FORUM_LISTING', tabId: t.id, url: cleanUrl, title: String(t.title || '').slice(0, 300), product: null, edition: null }`.
        - Else if `loc = officialLocator(cleanUrl)` succeeds -> `{ kind: 'TECHDOCS_PAGE', tabId: t.id, url: loc.url, title: String(t.title || '').slice(0, 300), product: loc.product, edition: loc.edition }`.
     5. If no readable Zebra tab matched: check `hasZebraOrigins = await Promise.resolve(chrome.permissions?.contains?.({ origins: ['https://developer.zebra.com/*', 'https://techdocs.zebra.com/*'] })).catch(() => false);` and `allTabs = await chrome.tabs.query({}).catch(() => []); const opaqueExternal = allTabs.find(t => Number.isInteger(t?.id) && !t.url && !t.pendingUrl);`. If `!hasZebraOrigins && opaqueExternal`, return `{ kind: 'PERMISSION_NEEDED', tabId: opaqueExternal.id, url: null, title: '', product: null, edition: null }` (works even when the user is viewing Studio in a Full Tab or Extension Options tab on a fresh CWS Pure install!).
     6. Otherwise return `{ kind: 'OTHER', tabId: externalActiveWithUrls[0]?.id ?? null, url: null, title: '', product: null, edition: null }`.

4. **Extend `case 'CAPTURE_FORUM_TAB'` with Optional `input.targetUrl` (`R-02`)**:
   - Input shape: `{ tabId?: number, targetUrl?: string }`.
   - If `typeof message.input?.targetUrl === 'string' && message.input.targetUrl.trim()`:
     - Compute `wanted = normalizeForumUrl(message.input.targetUrl.split('#')[0])`.
     - Query `candidates = await chrome.tabs.query({ url: ['https://developer.zebra.com/*'] })`, sort by `Number(Boolean(b.active)) - Number(Boolean(a.active)) || (b.lastAccessed || 0) - (a.lastAccessed || 0)`, and select the first tab whose `t.url` normalizes via `normalizeForumUrl(t.url.split('#')[0]) === wanted` (guarded in `try/catch`).
     - If found, return `captureDoubleReadHtml(match, extractForumPageSnapshot, normalizeForumUrl)`; otherwise throw `new Error(\`No open Chrome tab matches \${wanted}\`)`.

---

### 2.2 Pillar B — Zero-Threshold Client Usability & Dual Business Outcomes

#### B.1 Live Active-Tab Context Banner (`#active-tab-context-bar`)
1. **Pinned DOM IDs (`browser-harness/extension/harness.html`, shared with `e2e_chrome_campus.py`)**:
   - Insert directly below `.studio-topbar` inside `<main class="studio-main" id="studio-main-region">`:
     ```html
     <section id="active-tab-context-bar" class="active-tab-banner" aria-label="Detected Open Browser Tab">
       <div class="active-tab-info">
         <span id="active-tab-kind-pill" class="pill">Tab Radar</span>
         <span id="active-tab-summary" class="muted">Detecting open Zebra tab…</span>
       </div>
       <div class="btn-row">
         <button id="btn-active-tab-cta" class="btn-primary btn-sm" type="button" hidden>Audit Open Tab →</button>
         <button id="btn-detect-open-tab" class="btn-sm" type="button">Detect Open Tab</button>
       </div>
     </section>
     ```
2. **Explicit Consent & BYOK Pre-Checks on 1-Click CTAs (`HC-03`, `HC-08`)**:
   - Disable `#btn-active-tab-cta` whenever `state.activeRun?.status === 'RUNNING'`.
   - For `FORUM_TOPIC` (`"Audit Open Forum Tab & Draft Reply →"`):
     1. Request `'https://developer.zebra.com/*'` inside the click gesture, invoke `CAPTURE_FORUM_TAB` (`{ tabId }`), append the author-only snapshot to `ForumAuthorStore`, set `#input-forum-urls` to `receipt.sourceUrl`, `#input-official-urls` to `''`, `#input-auto-scout` to `true`, `#input-max-cases` to `'1'`, and navigate to `console`.
     2. Validate BYOK endpoint readiness via `verifyReadyToLaunchOrPrompt(pendingLaunchFn)`:
        - If `cfg.isExternalCloud && !$('input-api-key').value.trim()`: focus `#input-api-key`, display `setProviderAlert('Captured forum post! Paste your session-only API key above to launch the 9-role audit.', 'warn')`, and **halt before `startRun`**.
        - If `!$('input-public-consent').checked`: scroll/focus `#consent-callout-box`, render an inline button `#btn-inline-confirm-consent` (`"Confirm Public Scope & Launch →"`) inside `#provider-alert`, and **halt before `startRun`** (never auto-checking consent without an explicit user click and never creating a `FAILED` run!).
        - Only when both checks pass does it request `['https://techdocs.zebra.com/*', cfg.originPattern]` and call `orchestrator.startRun(...)`.

#### B.2 Zero-URL "Quick Question / L1 Support Triage" Mode (`#quick-triage-card` + `inputs.adHocQuestions`)
1. **Pinned Cross-Track Exports in `browser-harness/extension/domain-skills.mjs` (`MAJ-01`, `R-02`, `R-03`, `R-04`, `R-06`, `HC-06b`, `HC-07`)**:
   - Raise `buildHarnessCaseBatch` (`domain-skills.mjs:706`) `maxCases` upper bound from `10` to **`25`** (`if (!Number.isInteger(maxCases) || maxCases < 1 || maxCases > 25) throw new Error('maxCases must be an integer between 1 and 25.');`).
   - Exact exported constants and function contracts:
     ```js
     // Existing ALLOWED_PRODUCTS preserved verbatim:
     // ['datawedge', 'enterprise-browser', 'emdk-for-android', 'emdk-for-xamarin', 'stagenow', 'ehs']

     export const ADHOC_URN_PREFIX = 'urn:zebra-adhoc:';

     export const ADHOC_PRODUCT_LABELS = Object.freeze({
       'datawedge': 'DataWedge',
       'enterprise-browser': 'Enterprise Browser',
       'emdk-for-android': 'EMDK for Android',
       'emdk-for-xamarin': 'EMDK for Xamarin / MAUI',
       'stagenow': 'StageNow',
       'ehs': 'Enterprise Home Screen (EHS)',
     });

     export const SLUG_TO_CANONICAL_PRODUCT = Object.freeze({
       'datawedge': 'datawedge',
       'enterprise-browser': 'enterprise browser',
       'emdk-for-android': 'emdk for android',
       'emdk-for-xamarin': 'emdk for xamarin',
       'stagenow': 'stagenow',
       'ehs': 'enterprise home screen',
     });

     export const ADHOC_VERSION_STATUS_VALUES = Object.freeze([
       'EXPLICIT_ADHOC_VERSION_PROVIDED',
       'REPORTED_MENTION_REQUIRES_REVIEW',
       'DISCOVERED_LATEST_UNVERIFIED',
       'VERSION_OMITTED_UNVERIFIED',
     ]);

     export function fnv1a32Hex(input) {
       const bytes = new TextEncoder().encode(String(input ?? ''));
       let hash = 0x811c9dc5;
       for (const b of bytes) {
         hash ^= b;
         hash = Math.imul(hash, 0x01000193) >>> 0;
       }
       return hash.toString(16).padStart(8, '0');
     }

     export function isAdHocSourceUrl(url) {
       return typeof url === 'string' && /^urn:zebra-adhoc:ADHOC-[A-Za-z0-9_-]{4,40}$/.test(url);
     }

     export const SAMPLE_L1_TRIAGE_QUESTIONS = Object.freeze([
       Object.freeze({
         id: 'ADHOC-sample-dw-intent',
         label: 'DataWedge 14.0 · Intent Output Receiver',
         title: 'DataWedge 14.0 broadcast intent scan data not reaching Android activity',
         product: 'datawedge',
         version: '14.0',
         question:
           'On Zebra Android 13 devices running DataWedge 14.0, our custom Android app configured Intent Output with Broadcast intent and action com.symbol.datawedge.api.RESULT_ACTION, but scanned barcode payloads never arrive in onReceive. Which Intent Output category, action, and profile association fields are required in DataWedge 14.0?',
       }),
       Object.freeze({
         id: 'ADHOC-sample-ehs-admin',
         label: 'EHS 5.0 · Admin Mode & USB Debugging',
         title: 'Enterprise Home Screen 5.0 USB debugging state when entering Admin Mode',
         product: 'ehs',
         version: '5.0',
         question:
           'In Enterprise Home Screen 5.0, how is USB debugging controlled between User Mode and Admin Mode in enterprisehomescreen.xml, and does logging into Admin Mode automatically change USB debugging behavior unless configured?',
       }),
       Object.freeze({
         id: 'ADHOC-sample-sn-filemgr',
         label: 'StageNow 5.10 · FileMgr Deploying XML',
         title: 'StageNow 5.10 FileMgr target path rules for deploying Enterprise Home Screen config',
         product: 'stagenow',
         version: '5.10',
         question:
           'Using StageNow 5.10 FileMgr CSP to push enterprisehomescreen.xml onto an Android 11 Zebra device, which target path and file permission persistence constraints apply under scoped storage?',
       }),
     ]);

     export function normalizeAdHocVersion(rawVersion) {
       const v = String(rawVersion ?? '').trim().replace(/^v(?:ersion)?\s*/i, '');
       if (!v) return '';
       if (!/^\d+(?:\.\d+){0,3}$/.test(v)) {
         throw new Error(`Invalid ad-hoc product version "${v}"; use digits like "14.0" or leave blank.`);
       }
       return /^\d+$/.test(v) ? `${v}.0` : v;
     }

     export function normalizeAdHocQuestions(rawList = [])
     // Validates 0..25 items (throws if > 25):
     // - product: must be in ALLOWED_PRODUCTS (else throws Error('Unsupported EMC product in ad-hoc question'))
     // - version: normalized via normalizeAdHocVersion(item.version) ("14" -> "14.0", "" -> "")
     // - question: trimmed non-empty string <= 12000 chars (else throws Error('Ad-hoc question text is required'))
     // - title: trimmed string <= 200 chars; if empty, first sentence / first 96 chars of question
     // - id: if provided must match /^ADHOC-[A-Za-z0-9_-]{4,40}$/; otherwise `ADHOC-${idx + 1}-${fnv1a32Hex(product + '|' + version + '|' + question)}`
     // Returns Array<{ id: string, title: string, question: string, product: string, version: string }>

     export async function buildAdHocAuthorRecords(
       adHocQuestions = [],
       { scrubFn = null, resolvedAdHocEditions = {} } = {}
     )
     ```
2. **Exact Version Deduplication & Versionless Fallback Rules (`R-03`, `R-04`, `HC-07`)**:
   - Inside `buildAdHocAuthorRecords`:
     1. Scrub `item.title` and `item.question` with `scrubFn` (when supplied), summing `redactions`.
     2. Set `sourceUrl = \`urn:zebra-adhoc:\${item.id}\`` and `canonicalProduct = SLUG_TO_CANONICAL_PRODUCT[item.product]`.
     3. **Case 1 — Explicit `item.version !== ''`**:
        - Set `versionMentions = [{ product: canonicalProduct, version: item.version }]` as the **single deduplicated mention** (do **not** append inline regex mentions from `question`, preventing duplicate entries that would trigger `CLARIFY_VERSION_TIMELINE` in read-only `reported-version-timeline.mjs:7–17`!).
        - Set `versionStatus = 'EXPLICIT_ADHOC_VERSION_PROVIDED'` and `versionInferredUnverified = false`.
     4. **Case 2 — Blank `item.version === ''`**:
        - Scan `scrubbedTitle + '\n' + scrubbedQuestion` using the same product+version regex as `forum-author-intake.mjs:12`, normalizing single-integer versions (`"14"` -> `"14.0"`) and deduplicating by `${product}|${version}`.
        - Filter to mentions matching `canonicalProduct` (or `'emdk'` when `item.product.startsWith('emdk-')`) if at least one exists.
        - If exactly `1` unique mention exists: `versionMentions = [thatMention]`, `versionStatus = 'REPORTED_MENTION_REQUIRES_REVIEW'`, `versionInferredUnverified = false`.
        - Else if `resolvedAdHocEditions[sourceUrl]` exists (discovered by `TECHDOCS_SCOUT`): `versionMentions = [{ product: canonicalProduct, version: resolvedAdHocEditions[sourceUrl] }]`, `versionStatus = 'DISCOVERED_LATEST_UNVERIFIED'`, `versionInferredUnverified = true`.
        - Else: `versionMentions = []`, `versionStatus = 'VERSION_OMITTED_UNVERIFIED'`, `versionInferredUnverified = true`.
     5. **Case ID Rule (`R-06`)**: In `buildHarnessCaseBatch`, when `author.isAdHocQuestion === true`, set `caseId = author.adHocId` (i.e. `ADHOC-...`, never `Q-...`).
3. **Versionless Product-Root Hub Discovery & Unverified Edition Cap (`R-04`, `HC-07`)**:
   - In `browser-harness/extension/techdocs-scout.mjs`:
     - Add `fetchProductRootIndexHtml(productSlug, { fetchFn, signal })` validating `ALLOWED_PRODUCTS.includes(productSlug)` and fetching `https://techdocs.zebra.com/${productSlug}/` directly (**never** calling `officialLocator` on the versionless root URL) with `redirect: 'error'`, `text/html` check, `15000 ms` timeout, and `1,500,000`-byte stream limit.
     - Parse `<a href>` attributes matching `new RegExp(\`^/\${productSlug}/(\\\\d+)-(\\\\d+)(?:/|$)\`)`, sort unique `(Number(maj), Number(min))` tuples descending (`b[0] - a[0] || b[1] - a[1]`), and pick `${top[0]}.${top[1]}`.
     - Record `resolvedAdHocEditions[author.sourceUrl] = discoveredEdition`, crawl that edition hub for relevant pages, and return `resolvedAdHocEditions` in `scoutOfficialDocsForForumAuthors`'s result.
   - In `browser-harness/extension/agent-orchestrator.mjs`:
     - Persist `draft.resolvedAdHocEditions = { ...(draft.resolvedAdHocEditions || {}), ...(scoutRes.resolvedAdHocEditions || {}) }` inside `TECHDOCS_SCOUT`'s completion checkpoint so reload/resume before `RETRIEVER` preserves discovered fallback editions.
     - Pass `{ scrubFn: scrubSensitiveText, resolvedAdHocEditions: run.resolvedAdHocEditions || {} }` to `buildAdHocAuthorRecords` in `RETRIEVER`.
     - Preserve `adHocQuestions: draft.inputs?.adHocQuestions || []` inside `appendFollowupCases` (`R-05`).
   - In `browser-harness/extension/forum-case-route.mjs` and `domain-skills.mjs` (`buildHarnessCaseBatch`):
     - When `author.versionInferredUnverified === true`, `routeAuthorCases` forces `state: 'PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED'` even if `d.edition === v.version`, and `buildHarnessCaseBatch` forces `sourceScope: 'FAMILY_EDITION_UNVERIFIED'` and `hasExactEditionEvidence: false` (`editionLabel = \`Unverified latest \${v.product} \${v.version} (user omitted version)\``). Consequently, `ANALYST` drafts a helpful cautious L1 answer while `QUALITY_GATE` and `verifyProposedRevisionDraft` strictly withhold `DOCUMENTATION_REVIEW_CANDIDATE` revision diffs.
4. **Backup Import & Export Hygiene (`HC-05b`, `R-05`, `R-06`, `HC-12`)**:
   - `browser-harness/extension/harness-run-store.mjs` (`importRun`, `lines 531–537`): accept `c.forum_url` when `isAdHocSourceUrl(c.forum_url)` is `true` **or** `https://developer.zebra.com/...`, and normalize `cloned.inputs.adHocQuestions = normalizeAdHocQuestions(cloned.inputs?.adHocQuestions || [])`.
   - `browser-harness/extension/harness-exporter.mjs`:
     - `buildClientMatrixRows`: when `isAdHocSourceUrl(c.forum_url)` is `true`, cell 0 emits `L1-TRIAGE/${c.id}` (zero `ADHOC-L1/ADHOC-...` stutter), cell 6 emits `'Ad-Hoc L1 / Developer Question — not an SPR'`, and cell 7 emits `''` (zero `urn:` string or broken OOXML hyperlink).
     - Across **every** section of `buildHarnessMarkdownReport`, `buildHarnessXlsx` (Sheet 1, Sheet 2, Sheet 3), and `buildHarnessEditorialHtmlReport` — **including Negative Controls (`patterns.negativeControls`), Unresolved Counter-Cases (`patterns.unresolvedCounterCases`), and Case Cards (`casesHtml`)** — check `isAdHocSourceUrl(url)`: render `[Ad-Hoc L1 / Developer Question]` / `<span class="tag tag-muted">Ad-Hoc L1 / Developer Question</span>` instead of `<a href="urn:...">` or `<urn:...>`.
   - `browser-harness/extension/console-ui.mjs` (`renderCaseCards`, `lines 989–1001`): when `isAdHocSourceUrl(c.forum_url)` is `true`, render `<span class="pill pill-info">Ad-Hoc L1 / Developer Question</span>` instead of a clickable `Forum First Post` anchor (`HC-12`).
5. **Pinned Quick Triage DOM IDs (`browser-harness/extension/harness.html`, `R-02`, `R-07`)**:
   - On `#view-overview` (above 1-Click Recipes): `<section id="quick-triage-card" class="panel quick-triage-card" aria-labelledby="heading-quick-triage">` containing `#quick-triage-samples`, `<select id="quick-triage-product">` (options from `ALLOWED_PRODUCTS` labeled via `ADHOC_PRODUCT_LABELS`), `<input id="quick-triage-version" type="text">`, `<input id="quick-triage-title" type="text">`, `<textarea id="quick-triage-question" rows="3">`, and `<button id="btn-run-quick-triage" class="btn-primary" type="button">Triage Question &amp; Draft TechDocs Answer →</button>`.
   - In `#view-console` intake `.btn-row`: add `<button id="btn-jump-quick-triage" class="btn-sm" type="button">Quick Question Triage →</button>` which navigates to `#view-overview` and focuses `#quick-triage-question`.

#### B.3 Synchronous Init Binding, Dirty-Flag Hydration, Persistent Consent & Auto Open-Tab 403 WAF Fallback
1. **Two-Phase `initConsole()` Without Clobbering Early Clicks (`HC-08`, `R-07`)**:
   - **Phase 1 (synchronous, zero `await`)**: decorate SVG icons, populate `#product-chips`, `#quick-triage-product`, `#quick-triage-samples`, `#select-retry-stage`, and `#mission-recipes-grid` (preserving existing recipe button IDs `#mission-audit-corpus`, `#mission-zero-scout`, `#mission-inspect-skills`, `#mission-open-reports`), route initial URL hash/query view, initialize `state.dirtyBeforeHydration = { nav: false, appearance: false, consent: false, provider: false }`, and bind all static DOM listeners synchronously.
   - Any user interaction before Phase 2 completes sets the corresponding `dirtyBeforeHydration` boolean to `true`.
   - **Phase 2 (async hydration)**: only applies stored `appearance`, `publicConsent` (`STORAGE_PUBLIC_CONSENT_KEY = 'zebra_studio_public_consent_v1'`), or `providerConfig` fields whose `dirtyBeforeHydration` flag is still `false`, and never overrides `state.activeView` if `dirtyBeforeHydration.nav === true`.
   - Add `id="consent-callout-box"` to `<label id="consent-callout-box" class="consent-banner">` wrapping `#input-public-consent` in `harness.html` (`R-07`).
2. **Concurrent Run Guard (`HC-08`)**:
   - Disable `#btn-launch-run`, `#btn-run-quick-triage`, and `#btn-active-tab-cta` whenever `state.activeRun?.status === 'RUNNING'`.
   - In `agent-orchestrator.mjs`, add a synchronous re-entrancy guard at the top of `startRun`, `resumeRun`, `retryFromStage`, and `appendFollowupCases`: `if (activeRunId !== null) throw new Error('A harness run is already active in this studio session.');`.
3. **Automatic Open-Tab DOM Fallback on HTTP 403 WAF (`agent-orchestrator.mjs` & `console-ui.mjs`)**:
   - `createHarnessOrchestrator` accepts `hooks.captureOpenForumByUrl?: (url: string) => Promise<{ url: string, title: string, html: string } | null>`.
   - On `fetchPublicForumHtml` failure in `COLLECTOR` when `!signal?.aborted`, if `hooks.captureOpenForumByUrl` returns a snapshot with non-empty `html`, scrub via `scrubSensitiveText`, append to `forumStore`, record `channel: 'open-tab-waf-fallback'` in `collectedForum`, and continue without pausing.

#### B.4 In-Plugin Jargon-Free Visual Executive Findings Brief (`MAJ-01`, `R-02`)
1. **Verbatim `buildExecutiveBriefViewModel(run)` Contract in `browser-harness/extension/harness-exporter.mjs`**:
   ```js
   export function buildExecutiveBriefViewModel(run)
   // Given a HarnessRun object (or null -> returns null):
   // Computes patterns = synthesizeCrossCasePatterns(run.caseLedger || [], run.humanReviews || [])
   // and cost = buildUsageAndMaintenanceCostSummary(run).
   // Exact derivations per ledger entry c (with eff = computeEffectiveCaseDisposition(c, run.humanReviews)):
   //   validCitations = (c.verifiedClaims || [])
   //     .flatMap((vc) => (vc.citations || []).filter((cit) => cit.valid))
   //   hasVerifiedCitations = validCitations.length > 0 && c.answerability !== 'INSUFFICIENT'
   //   copyableCitedReply = hasVerifiedCitations
   //     ? `${c.cautiousAnswer}\n\nVerified Zebra TechDocs References:\n` +
   //       [...new Map(validCitations.map((cit) => [cit.url + '|' + cit.quote, cit])).values()]
   //         .slice(0, 3)
   //         .map((cit) => `- ${cit.url} — "${cit.quote}"`)
   //         .join('\n')
   //     : null
   //   answerableCount = count of unique cases where hasVerifiedCitations === true
   // Returns:
   // {
   //   runIdShort: String(run.runId || '').slice(0, 8),
   //   modelLabel: String(run.providerSnapshot?.model || 'Configured LLM'),
   //   operatingCostBadge: '$0/mo Local IndexedDB Vault',
   //   cards: [
   //     { id: 'outcome-2-ready', eyebrow: 'OUTCOME 2 · SUPPORT ANSWERABILITY', value: `${answerableCount} / ${patterns.totalUniqueCases}`, title: 'Questions Answerable Today', detail: 'Grounded in exact-edition TechDocs quotes with ready-to-copy replies.' },
   //     { id: 'outcome-1-action', eyebrow: 'OUTCOME 1 · DOC CLARIFICATIONS', value: String(patterns.reviewCandidateCount), title: 'Pages Needing Clarification', detail: 'Specific TechDocs sections where developers hit missing or fragmented steps.' },
   //     { id: 'negative-controls', eyebrow: 'DOCS SUFFICIENT · NO EDIT', value: String(patterns.noChangeCount), title: 'Verified Negative Controls', detail: 'Published guidance already answers the question — prevents unnecessary rewrites.' },
   //     { id: 'patterns-and-cost', eyebrow: 'RECURRING THEMES & COST', value: `${patterns.establishedCandidatePatterns} · $0/mo`, title: 'Cross-Case Patterns (>=2) & Zero-DB Cost', detail: `${patterns.unresolvedCount} case(s) withheld pending device or version confirmation.` },
   //   ],
   //   caseRows: Array<{
   //     caseId: string,
   //     title: string,
   //     isAdHoc: boolean,
   //     sourceBadge: 'Ad-Hoc L1 / Developer Question' | 'Public Developer Forum',
   //     sourceUrl: string | null,          // null when isAdHoc === true
   //     edition: string,
   //     plainVerdictLabel: 'Needs Doc Clarification' | 'Docs Already Sufficient' | 'Needs Device / Version Check',
   //     verdictTone: 'warn' | 'ok' | 'neutral',
   //     plainTakeaway: string,
   //     targetUrl: string | null,
   //     targetSection: string | null,
   //     hasVerifiedCitations: boolean,
   //     copyableCitedReply: string | null, // null whenever hasVerifiedCitations === false
   //   }>
   // }
   ```
2. **Pure-DOM Rendering in `console-ui.mjs` & `harness.html`**:
   - Render `buildExecutiveBriefViewModel(run)` inside `#editorial-preview-summary` using `document.createElement` / `textContent` (**zero `innerHTML`, zero inline `style=""`**).
   - Enable each row's `"Copy Cited Reply"` button **if and only if** `row.hasVerifiedCitations === true && typeof row.copyableCitedReply === 'string'` (disabled with label `"No Verified Citation to Copy"` otherwise).
   - Wrap `<pre id="markdown-report-preview">` inside collapsed `<details id="details-raw-markdown" class="advanced-details"><summary>View Raw Markdown Source (.MD)</summary>...</details>`.

---

### 2.3 Pillar C — Background Tab Resilience, Crash Recovery & Unified TechDocs Quarantine

#### C.1 Zero-Throttle `MessageChannel` Macrotask Yield (`browser-harness/extension/agent-orchestrator.mjs`)
1. Export `yieldMacrotask()` creating a `MessageChannel`, posting `null` on `port2`, closing both `port1` and `port2` inside `port1.onmessage`, and falling back to `setTimeout(resolve, 0)` only when `typeof MessageChannel !== 'function'`.
2. Invoke `await yieldMacrotask()` **only** at outer stage boundaries and between `COLLECTOR` URL iterations / `ANALYST` & `GOLDFISH_REVIEWER` 5-case batch chunks when **zero** `IDBTransaction` is open (`HC-05` preserved) and while the exclusive `withExclusiveHarnessLock` (`'zebra-egm-harness-lock-v1'`, `HC-06`) callback Promise remains active. Re-check `if (signal?.aborted || pauseRequested)` immediately after each yield.

#### C.2 `pagehide` / `pageshow` Lifecycle Hygiene & Fixed `OUTCOME_UNKNOWN` Reset (`HC-04`, `HC-08`)
1. Track download blob URLs in `pendingObjectUrls` (`Set`) and revoke all pending URLs + close `#quote-inspector-modal` on `window` `pagehide`.
2. **Back-Forward Cache (`bfcache`) Safety (`HC-08`)**:
   - On `pagehide(event)`: set `state.isPageUnloading = true`; only call `uiLifecycleController.abort()` when `!event.persisted`.
   - On `pageshow(event)`: when `event.persisted === true`, set `state.isPageUnloading = false` and invoke `refreshActiveTabContext()` so `bfcache` restoration never freezes UI updates.
3. **Preserve `IN_FLIGHT` -> `OUTCOME_UNKNOWN` Crash Recovery & Fix `#btn-confirm-reset-unknown` (`HC-04`)**:
   - `pagehide` never calls `orchestrator.cancelActiveRun()` or mutates IndexedDB.
   - Fix `console-ui.mjs` (`#btn-confirm-reset-unknown`, previously omitting the required `stageName` argument to `runStore.confirmResetUnknownStage(runId, stageName)`):
     ```js
     const run = state.activeRun;
     const stageName =
       STAGE_ORDER.find((s) => run.stages?.[s]?.status === 'OUTCOME_UNKNOWN') ||
       (run.llmLedger || []).find((x) => x.status === 'OUTCOME_UNKNOWN')?.stageName ||
       (STAGE_ORDER.includes(run.currentStage) ? run.currentStage : 'ANALYST');
     const reset = await runStore.confirmResetUnknownStage(run.runId, stageName);
     ```

#### C.3 `#metrics-bar` Delimiter Spacing (`browser-harness/extension/console-ui.mjs`)
Render idle text `'Run: none · Status: IDLE'` and insert `<span class="metrics-sep" aria-hidden="true"> · </span>` between the 5 active metric spans so `document.getElementById('metrics-bar').textContent` reads `"Run: e986d35a · Stage: DONE · LLM Calls: 8/18 · Ralph Loops: 0/1 · Scouted Docs: 12"`.

#### C.4 Unified Open-Tab, Collector & Scout TechDocs Quarantine (`HC-09`, `HC-10`, `R-02`)
1. **Verbatim `admitOrQuarantineOfficialHtml` Contract in `browser-harness/extension/official-document-intake.mjs`**:
   ```js
   export const EDITION_MARKER_MISSING_ERROR = 'Exact edition marker not found in page content';

   export async function admitOrQuarantineOfficialHtml({
     html,
     url,
     doc = globalThis.document,
     auditStore,
     officialStore,
   }) {
     const cleanUrl = officialLocator(url).url;
     const audit = await auditStore.append(html, cleanUrl, doc);
     const audSnapshot = await auditStore.read();
     if ((audSnapshot.conflicts || []).some((c) => c.url === audit.url)) {
       const state = 'CHANGED_SOURCE_REVIEW_REQUIRED';
       return {
         admitted: false,
         state,
         url: audit.url,
         audit,
         receipt: null,
         message: `Quarantined ${audit.url}: version audit returned ${state} (excluded from answer evidence).`,
       };
     }
     if (audit.state !== 'PATH_CONTENT_VERSION_AGREE') {
       return {
         admitted: false,
         state: audit.state,
         url: audit.url,
         audit,
         receipt: null,
         message: `Quarantined ${audit.url}: version audit returned ${audit.state} (excluded from answer evidence).`,
       };
     }
     try {
       const receipt = await officialStore.append(html, cleanUrl, doc);
       const offSnapshot = await officialStore.read();
       if ((offSnapshot.conflicts || []).some((c) => c.url === receipt.url)) {
         const state = 'CHANGED_SOURCE_REVIEW_REQUIRED';
         return {
           admitted: false,
           state,
           url: receipt.url,
           audit,
           receipt: null,
           message: `Quarantined ${receipt.url}: version audit returned ${state} (excluded from answer evidence).`,
         };
       }
       return {
         admitted: true,
         state: 'PATH_CONTENT_VERSION_AGREE',
         url: receipt.url,
         audit,
         receipt,
         message: `Captured exact-edition TechDocs: ${receipt.title} (${receipt.edition})`,
       };
     } catch (err) {
       if (String(err?.message || '') === EDITION_MARKER_MISSING_ERROR) {
         const state = 'BODY_EDITION_MARKER_MISSING';
         return {
           admitted: false,
           state,
           url: audit.url,
           audit,
           receipt: null,
           message: `Quarantined ${audit.url}: version audit returned ${state} (excluded from answer evidence).`,
         };
       }
       throw err;
     }
   }
   ```
2. **Exact Quarantine Tally Formula in `refreshWorkspaceCounts()` (`console-ui.mjs`, `HC-09`)**:
   - Do **not** use `aud.summary.mismatchPages` (which omits `MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED` and `LABEL_NOT_FOUND` and slices at 60). Instead compute across all rows up to `WORKSPACE_LIMIT = 250`:
     ```js
     const conflictUrls = new Set([
       ...(aud.conflicts || []).map((c) => c.url),
       ...(off.conflicts || []).map((c) => c.url),
     ]);
     const agreedAuditUrls = new Set(
       (aud.ready || [])
         .filter((r) => r.state === 'PATH_CONTENT_VERSION_AGREE' && !conflictUrls.has(r.url))
         .map((r) => r.url)
     );
     const validDocs = (off.ready || []).filter(
       (d) => agreedAuditUrls.has(d.url) && !conflictUrls.has(d.url)
     );
     const validDocUrls = new Set(validDocs.map((d) => d.url));
     const allEvaluatedUrls = new Set([
       ...(aud.rows || []).map((r) => r.url),
       ...(off.rows || []).map((r) => r.url),
       ...conflictUrls,
     ]);
     let quarantinedCount = 0;
     for (const u of allEvaluatedUrls) {
       if (!validDocUrls.has(u)) quarantinedCount += 1;
     }
     state.officialDocsByDigest = new Map(validDocs.map((d) => [d.digest, d]));
     $('workspace-counts-pill').textContent =
       `${frm.ready.length} Forum · ${validDocs.length} Docs (${quarantinedCount} Quarantined)`;
     ```
   - Capturing the 4 canonical URLs (`ehs/2-8/guide/settings/`, `stagenow/5-4/csp/file/`, `emdk-for-xamarin/8-0/guide/about/`, `ehs/8-0/guide/about/`) deterministically yields **`1 Docs (3 Quarantined)`**.

---

### 2.4 Pillar D — Studio Visual Craft, Motion Polish & WCAG 2.1 AA Accessibility

#### D.1 Verified Light & Dark Theme Tokens & Control Borders (`HC-11`, `HC-16`, `MAJ-03`)
1. **Specificity & Hover Contrast Fix (`console.css`)**:
   - Use zero-specificity `:where(button, .btn):where(:hover:not(:disabled))` so base hover never overrides `.rail-nav-btn[aria-current="page"]`, `.scheme-btn[aria-pressed="true"]`, `.swatch-btn[aria-pressed="true"]`, `.btn-primary`, `.btn-ok`, or `.btn-danger`.
   - Use `border: 1px solid var(--line-strong)` (not `var(--line)`) on `.scheme-btn`, `.swatch-btn`, and `.product-chip`, and add `border: 1px solid var(--line-strong)` on `.swatch-dot` with dark-mode dot fills (`.swatch-dot-swiss: #F3F3F0`, `.swatch-dot-klein: #7898FF`, `.swatch-dot-magazine: #FF8F66`, `.swatch-dot-forest: #5CE0A8`) so every interactive control border and swatch indicator achieves **`>= 3.69:1`** (`>= 3.0:1` WCAG 2.1 AA 1.4.11).
   - Replace hardcoded `--accent-ikb` / `--accent-ikb-soft` on `.product-chip:has(input:checked)`, `.stage-telemetry-box`, `.stage-node.is-selected`, and `.outcome-b-box` with theme-aware `var(--brand)` / `var(--brand-soft)`.
2. **Exact sRGB Contrast-Verified Token Table (`>= 4.5:1` Text, `>= 3.0:1` UI Borders)**:

   | Theme & Scheme | `--ground` | `--paper` | `--paper-2` | `--ink` | `--text-body` | `--text-muted` (min on `ground`/`paper`/`paper-2`) | `--line-strong` (min UI border) | `--brand` | `--brand-hover` | `--brand-on` (on `brand` / `hover`) | `--brand-soft` |
   |---|---|---|---|---|---|---|---|---|---|---|---|
   | `swiss` · `light` | `#EEEDE9` | `#FAFAF8` | `#F2F1ED` | `#0A0A0A` | `#252524` | `#52524F` (`6.69:1`) | `#767570` (`3.94:1`) | `#002FA7` | `#002280` | `#FFFFFF` (`10.69:1` / `13.63:1`) | `#E6ECFB` |
   | `swiss` · `dark` | `#111110` | `#1B1B1A` | `#242422` | `#F3F3F0` | `#DDDDD9` | `#B0B0AA` (`7.14:1`) | `#7C7C76` (`3.70:1`) | `#7898FF` | `#91ACFF` | `#060E2A` (`7.01:1` / `8.65:1`) | `#1D2642` |
   | `klein` · `light` | `#EEF1F8` | `#FAFBFF` | `#E6ECF8` | `#091126` | `#202B47` | `#475370` (`6.47:1`) | `#697696` (`3.82:1`) | `#002FA7` | `#00207A` | `#FFFFFF` (`10.69:1` / `14.12:1`) | `#E2E9FC` |
   | `klein` · `dark` | `#0B1020` | `#121A30` | `#1A2442` | `#F4F7FF` | `#D4DCF5` | `#A3B2DB` (`7.24:1`) | `#7082B3` (`4.02:1`) | `#82A6FF` | `#9BB8FF` | `#060C22` (`8.17:1` / `9.87:1`) | `#1B274D` |
   | `magazine` · `light` | `#EFE9DC` | `#F8F4EC` | `#EDE6D6` | `#141210` | `#2E2A26` | `#4F4B46` (`6.96:1`) | `#756F66` (`4.00:1`) | `#A62B05` | `#872203` | `#FFFFFF` (`7.07:1` / `9.29:1`) | `#FCEAE3` |
   | `magazine` · `dark` | `#161310` | `#201C17` | `#2A241D` | `#FAF6F0` | `#E2DBD1` | `#B5ACA0` (`6.85:1`) | `#857B6E` (`3.69:1`) | `#FF8F66` | `#FFA482` | `#1F0A03` (`8.50:1` / `9.87:1`) | `#382117` |
   | `forest` · `light` | `#E6EBE4` | `#F6F8F4` | `#EBF0E8` | `#0E1F14` | `#21382A` | `#42594C` (`6.28:1`) | `#637D6E` (`3.72:1`) | `#0F5C3E` | `#0A452E` | `#FFFFFF` (`8.01:1` / `11.03:1`) | `#E2F1E8` |
   | `forest` · `dark` | `#0E1410` | `#161E18` | `#1F2922` | `#F0F7F3` | `#D0E3D7` | `#9DBAA8` (`7.17:1`) | `#6C8C79` (`4.05:1`) | `#5CE0A8` | `#7AE7B9` | `#051F13` (`10.47:1` / `11.52:1`) | `#173022` |

   - **Semantic Status & Action Hover Tokens**:
     - Light: `--status-ok: #0D6338; --status-ok-bg: #E6F5EC;` (`6.52:1`), `--status-ok-hover-fg: #0A522E; --status-ok-hover-bg: #D3EEDF;` (`7.55:1`); `--status-warn: #803B00; --status-warn-bg: #FEF2E2;` (`7.48:1`); `--status-danger: #A61B1B; --status-danger-bg: #FDEAEA;` (`6.49:1`), `--status-danger-hover-fg: #8A1414; --status-danger-hover-bg: #FBD6D6;` (`7.16:1`).
     - Dark: `--status-ok: #52E096; --status-ok-bg: #132A1F;` (`9.04:1`), `--status-ok-hover-fg: #6EE7A8; --status-ok-hover-bg: #1A3829;` (`8.32:1`); `--status-warn: #FFC15E; --status-warn-bg: #302210;` (`9.58:1`); `--status-danger: #FF8A8A; --status-danger-bg: #361717;` (`7.16:1`), `--status-danger-hover-fg: #FFA3A3; --status-danger-hover-bg: #471E1E;` (`7.48:1`).
   - **SVG Graphical & Topology Non-Text Contrast (`>= 4.0:1`, `console-ui.mjs`)**:
     - Light chart bars on `#E6E5E0` track: `ikb = '#002FA7'` (`8.47:1`), `orange = '#B83B0A'` (`4.54:1`), `okCol = '#156E40'` (`4.99:1`), `limeCol = '#4D6100'` (`5.50:1`), `yellowCol = '#7A5900'` (`5.11:1`).
     - `stageVisualPalette` `PENDING` node border stroke: Light `#75746E` (`4.15:1` on `--paper-2`), Dark `#82827C` (`4.02:1` on `--paper-2`).
3. **Pinned `AC-05` Contrast Pair Matrix (`MAJ-03`)**:
   `studio-ui-v58.test.mjs` must verify across all 8 `(theme, scheme)` combinations:
   - Text pairs (`>= 4.5:1`): `(--ink | --text-body | --text-muted | --brand)` against `(--ground | --paper | --paper-2)`; `(--ink | --text-body | --text-muted | --brand)` against `--brand-soft`; `--brand-on` against `(--brand | --brand-hover)`; `--paper` against `--ink` (`.scheme-btn[aria-pressed="true"]`); `--status-ok` on `--status-ok-bg`; `--status-ok-hover-fg` on `--status-ok-hover-bg`; `--status-warn` on `--status-warn-bg`; `--status-danger` on `--status-danger-bg`; `--status-danger-hover-fg` on `--status-danger-hover-bg`.
   - UI border & graphical pairs (`>= 3.0:1`): `--line-strong` against `(--ground | --paper | --paper-2)`; all 5 SVG chart bar fills against track fill (`#E6E5E0` Light / `#2C2C29` Dark); `PENDING` SVG node stroke against `(--paper | --paper-2)`.

#### D.2 Emil Motion Rules, Unicode `→` Scope & Responsive Overflow (`HC-12`, `MAJ-03`, `MIN-01`)
1. **Exact-Property Motion**: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1); --transition-fast: 150ms var(--ease-out);` animating only `background-color`, `border-color`, `color`, `transform` (and `opacity`/`overlay`/`display` on `<dialog>`), with **zero** `transition: all` and **zero** `transition: background` shorthand; `:where(button, .btn):active:not(:disabled) { transform: scale(0.98); }`; pointer hover shifts wrapped in `@media (hover: hover) and (pointer: fine)`; `@media (prefers-reduced-motion: reduce)` and `@media (forced-colors: active)` preserved.
2. **Exact Unicode `→` Audit Scope (`MAJ-03`, `R-07`)**:
   - Replace ASCII `->` with Unicode `→` (`\u2192`) in all rendered DOM text of `harness.html` (excluding HTML `<!-- ... -->` comments), all UI string literals in `console-ui.mjs`, and event/telemetry summary strings in `agent-orchestrator.mjs`.
3. **Zero Horizontal Overflow Across All 5 Target Widths (`360px`, `380px`, `1280px`, `1440px`, `1460px`)**:
   - Add `overflow-wrap: anywhere; word-break: break-word;` on `.case-card a, #inspector-link, .exec-brief-host a, .alert-box` and `max-inline-size: min(230px, 100%);` on `.btn-row select` so unbroken 120-character TechDocs/forum URLs never overflow narrow `360px` or `380px` Side Panel viewports (`HC-12`, `MIN-01`).

---

### 2.5 Pillar E — Multi-Target Packaging, Parity Gate & Full 4-Workflow CI Green

#### E.1 Cross-Platform `.gitattributes` Preserving All 263 Historical CRLF/Binary Blobs (`R-08`, `MAJ-04`)
1. Create root `.gitattributes` (note that later `-text` rules override earlier `*.css` / `*` LF rules, protecting the 61 frozen CRLF stylesheets in `research-platform/frontend/original/forum/assets/*.css`, the 2 RFC-4180 CRLF CSV exports, and all `.woff`/`.woff2`/`.jpg`/asset files in `FROZEN_BASELINE_BLOBS` / `BASELINE_BLOBS`):
   ```gitattributes
   * text=auto eol=lf

   *.py text eol=lf
   *.js text eol=lf
   *.mjs text eol=lf
   *.json text eol=lf
   *.jsonl text eol=lf
   *.html text eol=lf
   *.css text eol=lf
   *.md text eol=lf
   *.yml text eol=lf
   *.yaml text eol=lf
   *.svg text eol=lf
   *.xml text eol=lf
   *.drawio text eol=lf
   *.txt text eol=lf
   SHA256SUMS text eol=lf

   # Preserve frozen historical CRLF snapshots & RFC-4180 CRLF CSV exports byte-for-byte
   research-platform/frontend/original/** -text
   research-platform/frontend/document-reader/*/assets/** -text
   research-platform/frontend/document-reader/*.csv -text
   browser-harness/deliverables/*.csv -text

   # Binary fonts, images, archives, media, and Office/PDF deliverables
   *.woff -text
   *.woff2 -text
   *.png -text
   *.jpg -text
   *.jpeg -text
   *.webp -text
   *.ico -text
   *.pdf -text
   *.xlsx -text
   *.zip -text
   *.mp4 -text
   ```
2. **Mandatory Windows Working-Tree LF Renormalization Step (`MAJ-04`, `HC-13`)**:
   - Creating `.gitattributes` on Windows (`core.autocrlf=true`) does not rewrite untouched CRLF working-tree files on disk. In Wave 2, before computing any SHA-1/SHA-256 manifest or running `AC-09`, Track 3 executes:
     `git check-attr eol -- <all repo files>` via Python and converts `\r\n` -> `\n` in place **only** on files whose effective git `eol` attribute equals `'lf'` (never touching `-text` files).

#### E.2 Multi-Target Deterministic Packager (`browser-harness/scripts/build_cws_release.py`, `HC-01`, `HC-03`, `HC-15`, `R-01`, `R-13`)
1. Bump `VERSION = "0.58.0"` and replace hardcoded personal `ARTIFACT_DIR` with optional `--artifact-dir` (`default=None`).
2. Delete `browser-harness/cws-release/techdocs-research-harness-v0.56.0-cws.zip` and `browser-harness/cws-release/techdocs-research-harness-v0.57.0-cws.zip`.
3. Harden `patch_cws_provider_defaults(stage_dir)`:
   - Every `re.subn` / string replacement asserts `count >= 1` (throwing `RuntimeError` on zero matches so silent no-ops are impossible, `HC-03`).
   - Relax `background.js` `ALLOWED_PAGES` pattern to `r"const\s+ALLOWED_PAGES\s*=\s*new\s+Set\(\[[^\]]+\]\);"` asserting `count == 1` (`R-13`).
   - Use attribute-order-independent `<input\b[^>]*\bid="input-base-url"[^>]*>` and `id="input-model-id"` value substitution.
4. Sort ZIP members explicitly by POSIX relative path `sorted(files, key=lambda p: p.relative_to(stage).as_posix())` (`HC-15`).
5. Support both store targets in `browser-harness/cws-release/` (or `--output-dir <dir>`):
   - `--cws-pure`: produces `techdocs-research-harness-v0.58.0-cws.zip` and writes `SHA256SUMS` (`<sha256>  techdocs-research-harness-v0.58.0-cws.zip\n`). Validates `options_ui.page`, `commands`, PNG IHDR dimensions (`16x16`, `32x32`, `48x48`, `128x128`), `node --check` on every `.js`/`.mjs`, and zero forbidden dev tokens (`192.168.`, `c3dgx0`, `127.0.0.1`, `localhost`, `northwestern.edu`, `classic-harness.html`).
   - `--firefox`: produces `techdocs-research-harness-v0.58.0-firefox.zip` (committed in `browser-harness/cws-release/` during Wave 2, or written to `--output-dir <temp>` in `cws-pure.test.mjs`) and **never** overwrites `SHA256SUMS` (`HC-15`). Transforms `background` to `{"scripts": ["background.js"], "type": "module"}`, removes `"side_panel"`, `"sidePanel"`, and `"minimum_chrome_version"`, sets `commands._execute_action.description` to `"Open TechDocs Research Harness Studio"`, and adds `browser_specific_settings.gecko` (`id: "techdocs-research-harness@zhentongye.dev"`, `strict_min_version: "140.0"`, `data_collection_permissions: {"required": ["none"]}`).

#### E.3 Version-Parity Gate & Historical Provenance Allowlist (`browser-harness/scripts/check_version_parity.py`, `R-12`, `HC-14`, `MIN-03`)
1. `check_version_parity.py --expected 0.58.0` verifies exact `0.58.0` markers across:
   - `browser-harness/extension/manifest.json`, `harness.html`, `console.css`, `console-ui.mjs`,
   - `browser-harness/scripts/build_cws_release.py`, `build_final_vercel_portal.py`,
   - `browser-harness/cws-release/techdocs-research-harness-v0.58.0-cws.zip` (internal `manifest.json` `"version" == "0.58.0"` and archive SHA-256 equals `SHA256SUMS`),
   - `browser-harness/cws-release/techdocs-research-harness-v0.58.0-firefox.zip` (internal `manifest.json` `"version" == "0.58.0"`),
   - `research-platform/frontend/document-reader/index.html`,
   - `README.md`, `STATUS.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/bug_report.yml`, `CHANGELOG.md` (`## [0.58.0]`), `browser-harness/README.md`, `browser-harness/LOAD-UNPACKED.md`, `browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md`, `browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md`, `docs/assets/hero-banner-dark.svg`, `docs/assets/hero-banner-light.svg`.
2. **Historical Provenance Allowlist (`R-12`, `HC-14`)**:
   - Exempts immutable historical design, audit, changelog, and test records from the retired-version (`0.55.0` / `0.56.0` / `0.57.0`) rejection scan:
     - `CHANGELOG.md`,
     - `browser-harness/DESIGN.md` (historical `v0.55.0` architecture record),
     - `browser-harness/docs/**` (design and ledger records),
     - `browser-harness/deliverables/Zebra_EMC_Run_Audit.json` (historical `v0.55.0` E2E run ledger),
     - `browser-harness/deliverables/e2e_acceptance_receipt.json` (historical `v0.55.0` E2E receipt),
     - `browser-harness/deliverables/Zebra_EMC_Client_Matrix.csv` and `research-platform/frontend/document-reader/prospective-harness-matrix.csv` (preserving the historical `"Verified retention/abstention in v0.56.0 E2E"` human-review note so `.csv` and `.xlsx` deliverables stay 100% synchronized),
     - `research-platform/tests/**`,
     - Historical `2026-12-07` Chrome Web Store `v0.56.0` submission receipt lines (`sha256: 60fef84...` / `Pending review` archival block) inside `README.md` and `browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md` when clearly fenced under `Historical v0.56.0 Submission Receipt (2026-12-07)`.

#### E.4 Scoped Portal HTML Update (`browser-harness/scripts/build_final_vercel_portal.py`, `R-01`, `HC-14`)
Update all `v0.56.0` extension display strings in `build_final_vercel_portal.py` (including `line 316` PDF template HTML and `lines 481–650` findings HTML) to `v0.58.0`, and add `--portal-html-only` CLI flag that executes **only** Step 3 (`research-platform/frontend/document-reader/index.html` `<section id="findings">` update) and Step 5 (`regenerate_review_manifest()`), leaving `Zebra_Final_Findings_20261207.pdf`, `prospective-harness-workbook.xlsx`, `prospective-harness-matrix.csv`, `harness-console-topology.png`, `harness-analytics-outcome-b.png`, and `document-reader/style.css` untouched byte-for-byte.

#### E.5 Reconciling All 7 Failing Modules in `research-platform-tests.yml` (`R-09`..`R-11`, `HC-13`)
1. **Historical Nov 10 `README.md` Snapshot**:
   - Write exact `git cat-file -p fd6f7915:README.md` (`10,951` LF bytes, `sha256 = d1526128c04be1740f1e7043f84b862d91f1b3a21d4db55ae16a1896ae4f06d2`) to `research-platform/tests/historical_readme_20261110.md` and point `test_broadcast_proposal_integration.py` and `test_method_analysis.py` to it.
2. **Offline-Deterministic `review-decisions.json`, `reviewed_projection`, `workbook_projection` & `test_case_table.py` (`R-09`, `HC-13`)**:
   - `research-platform/scripts/review-decisions.json` schema (`public-editorial-overlay/v1`), deterministically constructed offline from committed `table-data.json` (`canonical_sha256 = "d10d04998b6c79fe033338fde6de4aefc8b62b05262b8ffe1a12d189b4aa2eac"`) and committed 21-column `zebra-cases.csv`:
     ```json
     {
       "schema": "public-editorial-overlay/v1",
       "source_commit": "fa69f89143168bc01e9ce7719e116088bb9259ea",
       "source_projection_sha256": "d10d04998b6c79fe033338fde6de4aefc8b62b05262b8ffe1a12d189b4aa2eac",
       "records": [
         {
           "case_id": "<row[0] from zebra-cases.csv in exact CSV row order (57 records)>",
           "group": "<mapped from row[19]: 'Priority correction candidate; approval pending' | 'Editorial candidate; independent approval pending' -> 'candidate'; 'Existing documentation; defer edit' -> 'existing'; 'Additional evidence needed' -> 'hold'; 'Historical reference' -> 'historical'; 'Action text requires correction' -> 'correction'>",
           "disposition": "<row[19]>",
           "decision": "<row[20]>"
         }
       ]
     }
     ```
   - In `research-platform/scripts/build_case_exports.py`:
     - Add `REVIEWED_STYLED_WORKBOOK_SHA256 = 'e3cdff5cba884167e40bbebe2f5481cfdca555b3e3166a53fbe0be9742fead96'`.
     - Add `reviewed_projection(data, overlay)`: verifies `overlay['schema'] == 'public-editorial-overlay/v1'` and `overlay['source_projection_sha256']` against canonical UTF-8 JSON of `data`, copies `fields = list(data['fields'])` replacing `fields[5] = 'Original draft TechDocs Action'` and appending `['Editorial disposition', 'Current review decision']` (21 columns), and returns `(fields, rows)` ordered by `overlay['records']` while keeping `priority_rows(data['rows'])` on the 19-column historical `priority-cases.csv`/`.xlsx` contract.
     - Add `workbook_projection(blob)` using Python stdlib `zipfile` + `xml.etree.ElementTree` (zero `openpyxl` dependency!) to extract `(rows, hyperlinks_by_cell_ref)` from `xl/worksheets/sheet1.xml` and `xl/worksheets/_rels/sheet1.xml.rels` (accepting either `<c t="inlineStr"><is>...</is></c>` or sharedStrings/styled inline cells while forbidding `<f>` formulas, hidden sheets/rows/cols, `vbaProject`, and external connections) so committed styled `zebra-cases.xlsx` and `xlsx_bytes(fields, rows)` compare semantically identical!
   - In `research-platform/tests/test_case_table.py`:
     - Update **both** `<tr>` regexes (`line 30` in `test_case_ids_are_first_cell_row_headers_in_export_order`: `r'<tr class="(?:priority-example|archived-example)" data-review-group="[^"]+">(.*?)</tr>'` AND `line 56` in `test_priority_subset_is_generated_from_same_projection`: `r'<tr class="priority-example" data-review-group="candidate"><th scope="row"><a[^>]*>([^<]+)</a>'`), check `download="zebra-case-review-20261130.csv"`/`.xlsx` and `id="findings"`, and compare `workbook_projection(xlsx_bytes(...)) == workbook_projection((D/'zebra-cases.xlsx').read_bytes())`.
3. **Cross-OS `test_combined_site_candidate.py` & Exact Baseline Transition Set (`R-10`, `HC-13`)**:
   - Update `research-platform/tests/test_combined_site_candidate.py:144` from `str(p.relative_to(ROOT))` to `p.relative_to(ROOT).as_posix()` so `AC-09` passes natively on both Windows and Ubuntu Linux.
   - **Critical Baseline Rule (`HC-13`)**: `STUDIO_RELEASE_TRANSITIONS_20261223` in `test_android_integration.py`, `test_device_readiness.py`, and `test_ehs_lifecycle.py` must include **only** files that exist in the 331/347 original `FROZEN_BASELINE_BLOBS` / `BASELINE_BLOBS` map and changed relative to the prior `apply_editorial_review_transition` layer — specifically:
     - In `test_android_integration.py`: `README.md`, `STATUS.md`, `research-platform/backend/app.py` (`3d1fc69db49b9ebb5b567aa14c735d1b608ffcb6` -> `bfad7c8f502004d20102253dd0a20893903d8c73`), `research-platform/tests/test_broadcast_proposal_integration.py`, `research-platform/tests/test_combined_site_candidate.py`, and `research-platform/tests/test_method_analysis.py` (**never** non-baseline `build_case_exports.py` or `test_case_table.py`!). Also update `seen` and the changed-path set in `test_current_exact_union_and_actual_bytes` (`line 2044`).
     - In `test_device_readiness.py`: same 6 baseline paths **plus** `research-platform/tests/test_android_integration.py` (updating `line 2250`).
     - In `test_ehs_lifecycle.py`: same 6 baseline paths **plus** `research-platform/tests/test_android_integration.py` and `research-platform/tests/test_device_readiness.py` (updating `line 2133`).
   - In `test_ehs_lifecycle.py` (`lines 1598, 1613`): use `p.relative_to(...).as_posix()`, exclude `'.pytest_cache'` alongside `'__pycache__'` and `'.git'`, and define `STUDIO_RELEASE_ADDITIONS_20261223` (exact `frozenset` of all repository files outside `R62` + `PROJECT_SHIFT_FILES` + `PRIORITY_EXPORT_FILES` + `EDITORIAL_REVIEW_FILES`, including `browser-harness/cws-release/techdocs-research-harness-v0.58.0-cws.zip`, `browser-harness/cws-release/techdocs-research-harness-v0.58.0-firefox.zip`, and `browser-harness/docs/{CONCEPTS-v0.58.0.md,DESIGN-v0.58.0-STUDIO-RESILIENCE-PARITY-AND-RELEASE.md,DESIGN-LEDGER-v0.58.0.json,CODE-LEDGER-v0.58.0.json}`) and `STUDIO_RELEASE_PLATFORM_ADDITIONS_20261223` (`research-platform/` subset).
   - Regenerate `research-platform/REVIEW_MANIFEST.json` last in Wave 2 after LF renormalization.

#### E.6 GitHub Actions `browser-harness-tests.yml` Hardening (`HC-15`)
Update `.github/workflows/browser-harness-tests.yml`:
1. Expand `paths:` to include `'browser-harness/**'`, `'.github/workflows/browser-harness-tests.yml'`, `'.github/ISSUE_TEMPLATE/bug_report.yml'`, `'.gitattributes'`, `'README.md'`, `'STATUS.md'`, `'CHANGELOG.md'`, `'SECURITY.md'`, `'docs/assets/**'`, and `'research-platform/frontend/document-reader/index.html'`.
2. Add `actions/setup-python@v5` (`python-version: '3.12'`) alongside `actions/setup-node@v4` (`node-version: '22'`).
3. Run:
   - `python browser-harness/scripts/check_version_parity.py --expected 0.58.0`,
   - `node --test browser-harness/tests/*.test.mjs` (which builds two independent `--cws-pure` archives in temp dirs and asserts identical SHA-256 on the current OS + `--firefox` validation),
   - Member-level cross-OS ZIP equivalence check verifying that every entry `(filename, date_time, external_attr, uncompressed_sha256)` in `browser-harness/cws-release/techdocs-research-harness-v0.58.0-cws.zip` matches a fresh `--cws-pure --output-dir <tmp>` build (immune to cross-OS `zlib` vs `zlib-ng` DEFLATE bitstream differences) and `sha256sum --check SHA256SUMS` passes on the committed archive.

---

## 3. Alternatives Considered

1. **Keep `setTimeout(0)` yields or move orchestration into the MV3 Service Worker instead of `MessageChannel` in `harness.html`**:
   - *Rejected*: Chromium Intensive Wake-Up Throttling clamps `setTimeout(0)` in background tabs to `>= 1,000 ms`, stalling multi-batch runs, whereas MV3 Service Workers lack `DOMParser` / `<template>` HTML parsing and terminate after 30–300 seconds. `MessageChannel` yields in `< 1 ms` while holding `HARNESS_LOCK_NAME`.
2. **Call `orchestrator.cancelActiveRun()` inside `window.addEventListener('pagehide', ...)`**:
   - *Rejected*: Aborting and writing `'CANCELLED'` to IndexedDB during page unload races `IDBDatabase` teardown and erases `IN_FLIGHT` state needed for `HC-06` `OUTCOME_UNKNOWN` protection. Cleaning only UI blobs/dialogs on `pagehide` and fixing `confirmResetUnknownStage(runId, stageName)` preserves crash safety end-to-end.
3. **Relax `captureOfficialDocument` to admit `<header>` dropdown version labels instead of quarantining `BODY_EDITION_MARKER_MISSING`**:
   - *Rejected*: Breaks `baseline-compat.test.mjs:124–129` and admits unversioned body copy under stale navigation chrome. Wrapping `auditStore` + `officialStore` inside `admitOrQuarantineOfficialHtml` quarantines header-only and multi-digest-conflict pages cleanly.
4. **Synthesize fake `https://developer.zebra.com/content/adhoc-...` URLs for Quick Question Triage in `ForumAuthorStore`**:
   - *Rejected*: Pollutes `ForumAuthorStore` across subsequent URL runs and fabricates broken links in CSV/XLSX/HTML exports. Using `urn:zebra-adhoc:<id>` records with `L1-TRIAGE/<id>` export cells keeps `ForumAuthorStore` pure.
5. **Bind `Ctrl+Shift+Y` / `Ctrl+Shift+H` shortcuts or ship a single merged Chrome+Firefox manifest**:
   - *Rejected*: `Ctrl+Shift+Y` and `Ctrl+Shift+H` collide with Firefox Downloads and History windows; Chrome rejects Firefox `background.scripts` / `gecko` keys while Firefox rejects `"sidePanel"` permission and unguarded `storage.local.setAccessLevel`. Using `Alt+Shift+Y` / `Alt+Shift+H` and dedicated `--cws-pure` + `--firefox` archives avoids both store warnings and OS shortcut collisions.
6. **Apply blanket `*.css text eol=lf` across `research-platform/frontend/original/**` or rewrite historical `.csv` E2E audit notes**:
   - *Rejected*: Converting the 61 frozen CRLF stylesheets in `research-platform/frontend/original/forum/assets/*.css` breaks `BASELINE_BLOBS`, and rewriting `"Verified retention/abstention in v0.56.0 E2E"` inside `.csv` desynchronizes `.csv` from `.xlsx` workbooks and falsifies historical human-review provenance. Path-scoped `-text` rules and explicit parity exemptions preserve 100% of historical provenance.

---

## 4. Implementation Plan

### 4.1 Read-Only Invariant Files Referenced in §2 and §4.3 (Zero Edits Permitted)
The following existing files and directories are referenced in §2 or §4.3 as preserved contracts, read-only assets, or unmodified CI suites and **must not be modified** by any implementation track:
- Extension core & legacy compatibility modules:
  - `browser-harness/extension/version-label-audit.mjs`
  - `browser-harness/extension/version-audit-store.mjs`
  - `browser-harness/extension/official-document-store.mjs`
  - `browser-harness/extension/forum-author-intake.mjs`
  - `browser-harness/extension/forum-author-store.mjs`
  - `browser-harness/extension/reported-version-timeline.mjs`
  - `browser-harness/extension/llm-provider.mjs`
  - `browser-harness/extension/classic-harness.html`
  - `browser-harness/extension/panel.html` *(legacy developer surface retained in `ALLOWED_PAGES`, excluded from store ZIPs)*
  - `browser-harness/extension/guided.html` *(legacy developer surface retained in `ALLOWED_PAGES`, excluded from store ZIPs)*
  - `browser-harness/extension/result-contract.html` *(legacy developer surface retained in `ALLOWED_PAGES`, excluded from store ZIPs)*
  - `browser-harness/extension/icons/icon-16.png`
  - `browser-harness/extension/icons/icon-32.png`
  - `browser-harness/extension/icons/icon-48.png`
  - `browser-harness/extension/icons/icon-128.png`
  - `browser-harness/tests/techdocs-scout.test.mjs`
- Historical design, audit, and deliverable records:
  - `browser-harness/DESIGN.md`
  - `browser-harness/docs/CONCEPTS-v0.58.0.md` *(Phase 1 continuity artifact already on disk; excluded from cold review and runtime bundles)*
  - `browser-harness/docs/DESIGN-v0.58.0-STUDIO-RESILIENCE-PARITY-AND-RELEASE.md` *(this frozen Phase 2–3 design specification)*
  - `browser-harness/docs/DESIGN-LEDGER-v0.58.0.json` *(Phase 3 design review resolution ledger)*
  - `browser-harness/deliverables/Zebra_EMC_Run_Audit.json`
  - `browser-harness/deliverables/e2e_acceptance_receipt.json`
  - `browser-harness/deliverables/Zebra_EMC_Client_Matrix.csv`
  - `browser-harness/deliverables/Zebra_EMC_Client_Workbook.xlsx`
- Unmodified CI workflows, portal assets, and historical research evidence:
  - `.github/workflows/research-platform-tests.yml`
  - `.github/workflows/demo-tests.yml`
  - `.github/workflows/mobile-evidence-tests.yml`
  - `tests/*.test.mjs`
  - `research/mobile-software-evidence-20261106/**` *(including `research/mobile-software-evidence-20261106/validate.py`)*
  - `research-platform/backend/app.py`
  - `research-platform/documentation-proposals/**`
  - `research-platform/frontend/*.test.js`
  - `research-platform/frontend/mobile-evidence/**`
  - `research-platform/frontend/original/**`
  - `research-platform/frontend/document-reader/table-data.json`
  - `research-platform/frontend/document-reader/zebra-cases.csv`
  - `research-platform/frontend/document-reader/zebra-cases.xlsx`
  - `research-platform/frontend/document-reader/priority-cases.csv`
  - `research-platform/frontend/document-reader/priority-cases.xlsx`
  - `research-platform/frontend/document-reader/prospective-harness-matrix.csv`
  - `research-platform/frontend/document-reader/prospective-harness-workbook.xlsx`
  - `research-platform/frontend/document-reader/Zebra_Final_Findings_20261207.pdf`
  - `research-platform/frontend/document-reader/harness-console-topology.png`
  - `research-platform/frontend/document-reader/harness-analytics-outcome-b.png`
  - `research-platform/frontend/document-reader/style.css`

---

### 4.2 Disjoint 3-Track Swarm File Ownership & Two-Wave Execution Barrier

#### Two-Wave Phase 4 Execution Protocol (`R-02`)
1. **Wave 1 (Parallel Authoring against Verbatim §2 Contracts)**:
   - **`Track 1 (impl-core)`** implements all 13 core runtime and unit-test files and verifies `AC-01`..`AC-04`.
   - **`Track 2 (impl-ui)`** implements all 5 Studio HTML/CSS/SVG/UI files against the verbatim §2 exports (`admitOrQuarantineOfficialHtml`, `SAMPLE_L1_TRIAGE_QUESTIONS`, `ADHOC_PRODUCT_LABELS`, `isAdHocSourceUrl`, `buildExecutiveBriefViewModel`, `INSPECT_ACTIVE_TAB`, `CAPTURE_FORUM_TAB { targetUrl }`) and runs `studio-ui-v58.test.mjs` (`AC-05`) once Track 1 exports are on disk.
   - **`Track 3 (impl-release)`** authors `.gitattributes`, scripts, docs, `historical_readme_20261110.md`, `review-decisions.json`, `build_case_exports.py`, `test_case_table.py`, `test_combined_site_candidate.py`, `test_broadcast_proposal_integration.py`, `test_method_analysis.py`, `cws-pure.test.mjs`, and `e2e_chrome_campus.py` (`--write-receipt` gated).
2. **Wave 2 (Track 3 Content-Hash & Archive Finalization after Track 1 + Track 2 Freeze)**:
   - Once Track 1 and Track 2 report `[done]` and freeze all 18 extension/test files, **Track 3** executes:
     1. Windows working-tree LF renormalization (`§2.5 E.1` item 2),
     2. `python browser-harness/scripts/build_cws_release.py --cws-pure` and `python browser-harness/scripts/build_cws_release.py --firefox` (producing `-cws.zip`, `SHA256SUMS`, and `-firefox.zip`),
     3. `python browser-harness/scripts/build_final_vercel_portal.py --portal-html-only`,
     4. Initial `browser-harness/docs/CODE-LEDGER-v0.58.0.json` creation,
     5. Chained LF Git blob SHA-1 computation in strict order: `test_android_integration.py` → `test_device_readiness.py` → `test_ehs_lifecycle.py` (+ `STUDIO_RELEASE_ADDITIONS_20261223`),
     6. Final `research-platform/REVIEW_MANIFEST.json` regeneration, followed by `AC-06`..`AC-09` (and `AC-10` E2E verification).

Every created, modified, or deleted file in `v0.58.0` belongs to **strictly one** track (`Track 1 ∩ Track 2 = ∅`, `Track 1 ∩ Track 3 = ∅`, `Track 2 ∩ Track 3 = ∅`, `(Track 1 ∪ Track 2 ∪ Track 3) ∩ §4.1 = ∅`):

#### Track 1 (`impl-core`) — Extension Runtime, Quarantine, Ad-Hoc Triage Engine & Core Unit Tests (13 Files)
| File Path | Action | Responsibility Summary |
|---|---|---|
| `browser-harness/extension/manifest.json` | Modify | Bump `"version"` to `"0.58.0"`; add `"options_ui"` (`harness.html`, `open_in_tab: true`) and `"commands"` (`Alt+Shift+Y`, `Alt+Shift+H`); keep 4 permissions unchanged. |
| `browser-harness/extension/background.js` | Modify | Guard `storage?.local?.setAccessLevel`; Firefox-safe `captureDoubleReadHtml` fallback when `documentId` is absent; remove `capture(tab)`/`'!'` badge from `action.onClicked`; handle `open-studio-tab`; add cross-browser/Full-Tab `INSPECT_ACTIVE_TAB`; extend `CAPTURE_FORUM_TAB` with `targetUrl`. |
| `browser-harness/extension/official-document-intake.mjs` | Modify | Export `EDITION_MARKER_MISSING_ERROR` and `admitOrQuarantineOfficialHtml` (handling version mismatches, `BODY_EDITION_MARKER_MISSING`, and multi-digest `CHANGED_SOURCE_REVIEW_REQUIRED`). |
| `browser-harness/extension/forum-case-route.mjs` | Modify | Route `AuthorLike` ad-hoc records (`urn:zebra-adhoc:*`) and force `PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED` when `author.versionInferredUnverified === true`. |
| `browser-harness/extension/domain-skills.mjs` | Modify | Raise `buildHarnessCaseBatch` `maxCases` cap to `25`; export `ADHOC_URN_PREFIX`, `ADHOC_PRODUCT_LABELS`, `SLUG_TO_CANONICAL_PRODUCT`, `ADHOC_VERSION_STATUS_VALUES`, `SAMPLE_L1_TRIAGE_QUESTIONS`, `fnv1a32Hex`, `isAdHocSourceUrl`, `normalizeAdHocVersion`, `normalizeAdHocQuestions`, and `buildAdHocAuthorRecords` (deduplicating explicit version & enforcing `hasExactEditionEvidence = false` on inferred versions). |
| `browser-harness/extension/harness-hooks.mjs` | Modify | Validate `adHocQuestions` scope in `pre-run-scope` and log ad-hoc PII redactions in `post-fetch-scrub`. |
| `browser-harness/extension/harness-run-store.mjs` | Modify | Persist normalized `inputs.adHocQuestions` in `createRun`; allow `isAdHocSourceUrl(c.forum_url)` in `importRun` while preserving `HC-05` & `HC-06` (`zebra-egm-harness-lock-v1`). |
| `browser-harness/extension/techdocs-scout.mjs` | Modify | Use `admitOrQuarantineOfficialHtml`; add `fetchProductRootIndexHtml` (bypassing `officialLocator`) + descending `(major, minor)` edition discovery returning `resolvedAdHocEditions`. |
| `browser-harness/extension/agent-orchestrator.mjs` | Modify | Export/await `yieldMacrotask()` (`MessageChannel`) outside IDB transactions; add `activeRunId` re-entrancy guard; wire `admitOrQuarantineOfficialHtml`, `inputs.adHocQuestions` + `resolvedAdHocEditions` persistence, `appendFollowupCases` `adHocQuestions` preservation, `hooks.captureOpenForumByUrl` 403 fallback, and Unicode `→`. |
| `browser-harness/extension/harness-exporter.mjs` | Modify | Export `buildExecutiveBriefViewModel(run)` (`hasVerifiedCitations` + `copyableCitedReply`); emit `L1-TRIAGE/${c.id}` & `[Ad-Hoc L1 / Developer Question]` across **all** CSV, OOXML `.xlsx`, Markdown, and Editorial HTML sections (including Negative Controls & Unresolved lists). |
| `browser-harness/tests/baseline-compat.test.mjs` | Modify | Expect version `'0.58.0'`, `options_ui`, `commands` (`Alt+Shift+Y`/`H`), unchanged 4 permissions, and unit-test `admitOrQuarantineOfficialHtml` across all 4 canonical URLs + multi-digest conflict. |
| `browser-harness/tests/harness-hooks.test.mjs` | Modify | Unit-test `pre-run-scope` and `post-fetch-scrub` with `adHocQuestions` PII redaction. |
| `browser-harness/tests/orchestrator-v58.test.mjs` | Create | Unit tests for `yieldMacrotask()`, `SAMPLE_L1_TRIAGE_QUESTIONS` (`interpretReportedVersions` deduplication), versionless ad-hoc root discovery (`hasExactEditionEvidence === false`), `maxCases = 25`, `importRun` `urn:zebra-adhoc:*` round-trip, `appendFollowupCases` preservation, `captureOpenForumByUrl` 403 fallback, and ad-hoc export hygiene. |

#### Track 2 (`impl-ui`) — Studio HTML, WCAG 2.1 AA CSS, Pure-DOM UI Controller & UI Craft Tests (5 Files)
| File Path | Action | Responsibility Summary |
|---|---|---|
| `browser-harness/extension/harness.html` | Modify | Update badge to `[ v0.58.0 · STUDIO ]`; add `#active-tab-context-bar`; add `#quick-triage-card` (`#quick-triage-product`, `#quick-triage-version`, `#quick-triage-title`, `#quick-triage-question`, `#btn-run-quick-triage`) & `#btn-jump-quick-triage`; add `id="consent-callout-box"`; wrap `#markdown-report-preview` in collapsed `#details-raw-markdown`. |
| `browser-harness/extension/console.css` | Modify | Bump header to `v0.58.0`; apply WCAG 2.1 AA (`>= 4.5:1` text, `>= 3.0:1` `--line-strong` borders/swatches) tokens across all 8 theme×scheme modes; zero-specificity base hover + `.btn-ok:hover`/`.btn-danger:hover`/active-nav hover rules; `var(--brand-soft)` replacements; `150ms cubic-bezier(0.23, 1, 0.32, 1)` exact-property transitions, `:active` `scale(0.98)`, `@media (hover: hover) and (pointer: fine)`, `prefers-reduced-motion`, `forced-colors`, `overflow-wrap: anywhere` on links, and `0px` overflow at `360px`/`380px`/`1280px`/`1440px`/`1460px`. |
| `browser-harness/extension/console-ui.mjs` | Modify | Two-phase `initConsole()` with `dirtyBeforeHydration` flags; explicit inline consent & BYOK API-key pre-checks + `RUNNING` button disablement; `#active-tab-context-bar` (`INSPECT_ACTIVE_TAB`); `#quick-triage-card` launch; `hooks.captureOpenForumByUrl`; `admitOrQuarantineOfficialHtml` + full-row `refreshWorkspaceCounts()` quarantined tally; `#metrics-bar` `" · "` delimiters; fixed `confirmResetUnknownStage(runId, stageName)`; ad-hoc badge in `renderCaseCards`; pure-DOM Executive Brief; high-contrast SVG bar/node palettes; Unicode `→`; `bfcache`-safe `pagehide`/`pageshow`. |
| `browser-harness/extension/studio-art.mjs` | Modify | Export `STUDIO_ART_PALETTES` and add pure-SVG icon paths (`bolt`, `clipboard`, `compass`). |
| `browser-harness/tests/studio-ui-v58.test.mjs` | Create | Verify `AC-05` pinned contrast pair matrix (`>= 4.5:1` text, `>= 3.0:1` UI borders/SVG marks) across all 8 theme×scheme modes, motion/hover/reduced-motion CSS rules, rendered-text Unicode `→`, two-phase `initConsole()` dirty-flag safety, `#metrics-bar` `" · "` readback, `confirmResetUnknownStage` `stageName` resolution, `bfcache`-safe `pagehide`, and pure-DOM Executive Brief. |

#### Track 3 (`impl-release`) — Packaging, Parity Gate, Docs, Portal, E2E & Full 4-Workflow CI Green (36 Files)
| File Path | Action | Responsibility Summary |
|---|---|---|
| `.gitattributes` | Create | Enforce `eol=lf` on source/text files while protecting all 263 CRLF/binary historical assets (`research-platform/frontend/original/**`, `*/assets/**`, `*.csv`, `*.woff`, `*.woff2`, images/PDF/XLSX/ZIP) with `-text`. |
| `.github/workflows/browser-harness-tests.yml` | Modify | Expand `paths:` to all parity-checked files; add `actions/setup-python@v5`; run `check_version_parity.py`, `node --test`, member-level ZIP verification, and `SHA256SUMS` check. |
| `.github/ISSUE_TEMPLATE/bug_report.yml` | Modify | Update extension dropdown option to `v0.58.0`. |
| `browser-harness/scripts/build_cws_release.py` | Modify | Bump `VERSION = "0.58.0"`; optional `--artifact-dir`; `must_sub` match assertions + flexible `ALLOWED_PAGES` regex; POSIX-sorted ZIP entries; build `--cws-pure` (+ `SHA256SUMS`) and `--firefox` (Firefox MV3 manifest, never overwriting `SHA256SUMS`). |
| `browser-harness/scripts/check_version_parity.py` | Create | Verify `0.58.0` across all live code, `-cws.zip`, `-firefox.zip`, `SHA256SUMS`, `document-reader/index.html`, and docs, with explicit historical provenance exemptions (`§2.5 E.3`). |
| `browser-harness/scripts/build_final_vercel_portal.py` | Modify | Update all `v0.56.0` strings (including line 316) to `v0.58.0` and add `--portal-html-only` updating only `document-reader/index.html` and `REVIEW_MANIFEST.json`. |
| `browser-harness/tests/cws-pure.test.mjs` | Modify | Test `--cws-pure` double-build determinism, `options_ui`, `commands`, PNG IHDR dimensions, 6 forbidden dev tokens, and `--firefox` MV3 archive compliance in temp dirs. |
| `browser-harness/tests/e2e_chrome_campus.py` | Modify | Default receipt output to temp unless `--write-receipt` is passed; support `HARNESS_E2E_SKIP_LIVE_LLM=1` / env vars; test `0` `!` badge, `#active-tab-context-bar`, `#quick-triage-card`, all 4 canonical quarantine URLs (`1 Docs (3 Quarantined)`), Step `[7/11]` persistent-consent uncheck/guard/recheck flow, `#metrics-bar` `" · "`, all 5 widths (`360`/`380`/`1280`/`1440`/`1460`), and Executive Brief. |
| `browser-harness/LOAD-UNPACKED.md` | Create | Developer unpacked, CWS Pure unpacked, and Firefox 140+ `about:debugging` loading & `Alt+Shift+Y` / `Alt+Shift+H` shortcut guide. |
| `browser-harness/README.md` | Modify | Update extension overview, shortcuts, Quick L1 Triage, and `--cws-pure`/`--firefox` commands to `v0.58.0`. |
| `browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md` | Modify | Update active release instructions to `v0.58.0` while preserving the fenced `2026-12-07` historical `v0.56.0` submission receipt. |
| `browser-harness/cws-release/SHA256SUMS` | Modify | Pin SHA-256 of `techdocs-research-harness-v0.58.0-cws.zip`. |
| `browser-harness/cws-release/techdocs-research-harness-v0.58.0-cws.zip` | Create | Wave 2 deterministic `--cws-pure` Chrome Web Store archive. |
| `browser-harness/cws-release/techdocs-research-harness-v0.58.0-firefox.zip` | Create | Wave 2 deterministic `--firefox` Firefox 140+ MV3 archive. |
| `browser-harness/cws-release/techdocs-research-harness-v0.56.0-cws.zip` | Delete | Remove superseded `v0.56.0` archive. |
| `browser-harness/cws-release/techdocs-research-harness-v0.57.0-cws.zip` | Delete | Remove untracked `v0.57.0` archive. |
| `browser-harness/docs/CODE-LEDGER-v0.58.0.json` | Create | Initialize Phase 4–5 implementation & verification ledger tracked in `STUDIO_RELEASE_ADDITIONS_20261223`. |
| `browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md` | Modify | Update active Harness Studio version references to `v0.58.0`. |
| `README.md` | Modify | Update root badges/links to `v0.58.0` and `LOAD-UNPACKED.md` while preserving the fenced `2026-12-07` historical `v0.56.0` CWS submission receipt. |
| `STATUS.md` | Modify | Update repository release status to `v0.58.0`. |
| `CHANGELOG.md` | Modify | Prepend `## [0.58.0] - 2026-12-23` release section above historical `0.56.0`..`0.53.0` sections. |
| `SECURITY.md` | Modify | Update supported version table and heading to `v0.58.x` / `v0.58.0`. |
| `docs/assets/hero-banner-dark.svg` | Modify | Update SVG badge text to `v0.58.0`. |
| `docs/assets/hero-banner-light.svg` | Modify | Update SVG badge text to `v0.58.0`. |
| `research-platform/frontend/document-reader/index.html` | Modify | Update `<section id="findings">` to `v0.58.0` via `build_final_vercel_portal.py --portal-html-only` without altering `#cases` or sibling binaries. |
| `research-platform/scripts/review-decisions.json` | Create | Offline-deterministic 57-record `public-editorial-overlay/v1` JSON (`§2.5 E.5` item 2). |
| `research-platform/scripts/build_case_exports.py` | Modify | Add stdlib-only `reviewed_projection`, `workbook_projection`, and `REVIEWED_STYLED_WORKBOOK_SHA256`. |
| `research-platform/tests/historical_readme_20261110.md` | Create | Exact `fd6f7915:README.md` snapshot (`10,951` LF bytes, `sha256 = d1526128c04be...`). |
| `research-platform/tests/test_broadcast_proposal_integration.py` | Modify | Read `research-platform/tests/historical_readme_20261110.md` for historical Nov 10 receipt check. |
| `research-platform/tests/test_method_analysis.py` | Modify | Pin `'research-platform/tests/historical_readme_20261110.md'` in `HistoricalLayerPreservationTests`. |
| `research-platform/tests/test_case_table.py` | Modify | Update **both** `<tr>` regexes (`lines 30 & 56`), download names, `reviewed_projection`, and `workbook_projection`. |
| `research-platform/tests/test_combined_site_candidate.py` | Modify | Normalize `p.relative_to(ROOT).as_posix()` at `line 144` for cross-OS Windows + Linux manifest equality. |
| `research-platform/tests/test_android_integration.py` | Modify | Append `STUDIO_RELEASE_TRANSITIONS_20261223` for the 6 changed baseline files (`README.md`, `STATUS.md`, `backend/app.py`, `test_broadcast_proposal_integration.py`, `test_combined_site_candidate.py`, `test_method_analysis.py`) + update `line 2044` set. |
| `research-platform/tests/test_device_readiness.py` | Modify | Append matching `STUDIO_RELEASE_TRANSITIONS_20261223` chaining `test_android_integration.py` SHA-1 + update `line 2250` set. |
| `research-platform/tests/test_ehs_lifecycle.py` | Modify | Append matching `STUDIO_RELEASE_TRANSITIONS_20261223` chaining `test_android_integration.py` & `test_device_readiness.py`, exclude `.pytest_cache`, use `.as_posix()`, and register `STUDIO_RELEASE_ADDITIONS_20261223`. |
| `research-platform/REVIEW_MANIFEST.json` | Modify | Regenerate last in Wave 2 with sorted POSIX keys, 2-space indent, trailing LF, and exact on-disk SHA-256 digests. |

*(Count check: Track 1 = `13` files; Track 2 = `5` files; Track 3 = `36` files; Total = `54` disjoint created/modified/deleted files, `0` overlaps.)*

---

### 4.3 Runnable Acceptance Criteria (`AC-01` through `AC-10`)

| ID | Verification Target | Exact Command | Objective Pass Threshold |
|---|---|---|---|
| **AC-01** | Track 1 syntax, manifest ergonomics & Firefox-safe `background.js` | `node --check browser-harness/extension/background.js` ; `node --test browser-harness/tests/baseline-compat.test.mjs browser-harness/tests/harness-hooks.test.mjs browser-harness/tests/orchestrator-v58.test.mjs` | Exit code `0`; `manifest.json` version is `"0.58.0"`, `permissions` equals `["activeTab","scripting","storage","sidePanel"]`, `options_ui.open_in_tab === true`, `commands` binds `Alt+Shift+Y` & `Alt+Shift+H`, and `background.js` loads cleanly when `storage.local.setAccessLevel` and `documentId` are undefined. |
| **AC-02** | Zero-URL Quick Question Triage (`maxCases<=25`), versionless fallback & 403 Tab Fallback | `node --test browser-harness/tests/orchestrator-v58.test.mjs` | Exit code `0`; all 3 `SAMPLE_L1_TRIAGE_QUESTIONS` resolve `SINGLE_REPORTED_VERSION` (`1` case built, zero `CLARIFY_VERSION_TIMELINE`), blank-version questions discover latest product hub with `hasExactEditionEvidence === false`, `importRun` restores `urn:zebra-adhoc:*`, `appendFollowupCases` preserves `adHocQuestions`, `maxCases` supports `25`, zero `urn:` strings leak into CSV/XLSX/MD/HTML exports (including Negative Controls/Unresolved), and HTTP `403` auto-recovers via `captureOpenForumByUrl`. |
| **AC-03** | Background `MessageChannel` yield, `bfcache`-safe `pagehide`, & `OUTCOME_UNKNOWN` reset | `node --test browser-harness/tests/orchestrator-v58.test.mjs browser-harness/tests/studio-ui-v58.test.mjs` | Exit code `0`; `yieldMacrotask()` closes both `MessagePort`s outside IDB transactions (`HC-05`) while holding `'zebra-egm-harness-lock-v1'` (`HC-06`); `pagehide` revokes blob URLs without IDB mutation, survives `event.persisted === true` (`pageshow`), and `#btn-confirm-reset-unknown` passes resolved `stageName` to `confirmResetUnknownStage(runId, stageName)`. |
| **AC-04** | Unified TechDocs Quarantine & workspace tally across 4 canonical URLs + conflict | `node --test browser-harness/tests/baseline-compat.test.mjs browser-harness/tests/techdocs-scout.test.mjs browser-harness/tests/studio-ui-v58.test.mjs` | Exit code `0`; `admitOrQuarantineOfficialHtml` admits `ehs/2-8/guide/settings/`, quarantines `stagenow/5-4/csp/file/` (`BODY_EDITION_MARKER_MISSING`), quarantines `emdk-for-xamarin/8-0/guide/about/` & `ehs/8-0/guide/about/` (`MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED`), quarantines mutated HTML (`CHANGED_SOURCE_REVIEW_REQUIRED`), and `refreshWorkspaceCounts()` renders `1 Docs (3 Quarantined)` on the 4 URLs. |
| **AC-05** | Pinned WCAG 2.1 AA pair matrix, Emil motion rules, two-phase init & `#metrics-bar` | `node --test browser-harness/tests/studio-ui-v58.test.mjs` | Exit code `0`; every pinned text pair in `§2.4 D.1` achieves `>= 4.5:1` and every UI border/swatch/SVG mark achieves `>= 3.0:1` across all 8 `(theme, scheme)` modes; `0` `transition: all` / `transition: background`; `0` ASCII `->` in rendered `harness.html` `textContent` and `console-ui.mjs`/`agent-orchestrator.mjs` UI/event literals; Phase-1 clicks survive Phase-2 hydration; `#metrics-bar` `textContent` joins all 5 items with `" · "`. |
| **AC-06** | Full Browser Harness Node test suite & syntax check across all `.js`/`.mjs` modules | `node --test browser-harness/tests/*.test.mjs` | Exit code `0`; `0` failed subtests across every `browser-harness/tests/*.test.mjs` file (and `cws-pure.test.mjs` runs `node --check` on every runtime `.js`/`.mjs` module in the closure). |
| **AC-07** | Deterministic `--cws-pure` & `--firefox` packaging, PNG IHDR & 6-token purity | `python browser-harness/scripts/build_cws_release.py --cws-pure` ; `python browser-harness/scripts/build_cws_release.py --firefox` ; `node --test browser-harness/tests/cws-pure.test.mjs` | Exit code `0`; two `--cws-pure` builds match byte-for-byte and match `SHA256SUMS`; `--firefox` builds valid MV3 `background.scripts` + `gecko` without modifying `SHA256SUMS`; `0` occurrences of all 6 forbidden dev tokens (`192.168.`, `c3dgx0`, `127.0.0.1`, `localhost`, `northwestern.edu`, `classic-harness.html`); retired `v0.56.0`/`v0.57.0` zips absent. |
| **AC-08** | Repository-wide `0.58.0` version parity gate with historical provenance allowlist | `python browser-harness/scripts/check_version_parity.py --expected 0.58.0` | Exit code `0` and stdout contains `OK: version parity holds at 0.58.0` with `0` stray `0.55.0`/`0.56.0`/`0.57.0` strings outside the explicit `§2.5 E.3` historical provenance allowlist. |
| **AC-09** | All 3 sibling CI workflows (`demo-tests`, `mobile-evidence-tests`, `research-platform-tests`) | `node --test tests/*.test.mjs` ; `python -B research/mobile-software-evidence-20261106/validate.py` ; `node --test research-platform/frontend/*.test.js` ; in an external venv (`$env:TEMP\zebra-rp-venv` or `/tmp/zebra-rp-venv` with `research-platform/requirements.lock` installed): `cd research-platform && python -m unittest discover -s tests -p "test_*.py"` | Exit code `0` on all 4 commands after `§2.5 E.1` LF renormalization; all 7 previously failing modules (`test_case_table`, `test_combined_site_candidate`, `test_broadcast_proposal_integration`, `test_method_analysis`, `test_android_integration`, `test_device_readiness`, `test_ehs_lifecycle`) pass `100%` on Windows and Ubuntu Linux. |
| **AC-10** | Real Chromium E2E Studio acceptance (offline UI/quarantine mode + live LLM mode) | `python browser-harness/tests/e2e_chrome_campus.py` (supports `HARNESS_E2E_BASE_URL`, `HARNESS_E2E_MODEL`, `HARNESS_E2E_API_KEY`, and `HARNESS_E2E_SKIP_LIVE_LLM=1` for offline Chromium UI/quarantine verification; writes receipt to `os.tmpdir()` unless `--write-receipt` is passed; requires `playwright` + Chromium) | Exit code `0`; `0` `pageErrors`, `0` `consoleErrors`, `0` `!` action badge, `0px` horizontal overflow at `360px`, `380px`, `1280px`, `1440px`, and `1460px`, Step `[6/11]` verifies all 4 canonical URLs (`1 Docs (3 Quarantined)`), Step `[7/11]` verifies persistent consent + uncheck guard + resume (when live LLM reachable), and Read-Only `e2e_acceptance_receipt.json` stays untouched on disk. |
