# Zebra Enterprise Mobile Computing TechDocs — Cross-Case Documentation Findings, Multi-Agent Harness Architecture & Operating Cost Report

**Prepared for:** Zebra Technologies EMC Documentation & Developer Experience Stakeholders (Catherine & Raj)  
**System Version:** `v0.54.0` (`Zebra TechDocs · Multi-Agent Research Harness`, Chrome Manifest V3)  
**Data Governance:** Strictly public Zebra Developer Portal (`developer.zebra.com`) author first-posts and exact-edition official Zebra TechDocs (`techdocs.zebra.com`) across `DataWedge`, `StageNow`, `Enterprise Browser`, `EMDK for Android`, `EMDK for Xamarin`, and `Enterprise Home Screen (EHS)`. Zero internal SPR records, zero forum reply threads, and zero Stack Overflow statistics are mixed into public counts.

---

## 1. Executive Alignment with Customer Priorities

Across the Fall 2026 practicum reviews (Oct 14, Nov 20, Nov 30, and Dec 4), two distinct stakeholder questions and two operational constraints defined success:

1. **Raj's Dual Outcomes (Developer Self-Service vs. Post-Submission AI Grounding)**:
   - **Outcome A — Pre-Post Developer Find & Apply**: Before a developer posts to the forum or opens a support ticket, can they locate the applicable product edition on `techdocs.zebra.com` and assemble all required parameters, prerequisites, and verification steps without ambiguity?
   - **Outcome B — Post-Post Grounded AI Answerability**: Once a forum post is submitted, can an AI system answer reliably using *only* exact-edition official TechDocs—and explicitly abstain or request missing build/OS/patch context when the post or documentation is insufficient?
2. **Catherine's Deliverable & Operational Priorities**:
   - **Actionable Cross-Case Writer Guidance First**: Identify recurring structural barriers supported by verbatim documentary evidence and counterexamples—recognizing that **not every forum post justifies a documentation edit**, and a forum post alone never proves the author read TechDocs prior to posting.
   - **Zero External Database & Minimal Maintenance Cost**: Operate entirely inside Chrome (`IndexedDB` + `chrome.storage`) with zero backend servers, zero PostgreSQL/SQLite/vector databases to host, and direct export to **Markdown (`.md`)**, **12-Column Client CSV (`.csv`)**, and **3-Sheet Excel Workbooks (`.xlsx`)** without mandatory `.zip` packaging.

---

## 2. Empirical Findings: Prospective Multi-Agent Harness Evaluation & Public EMC Barrier Themes

### 2.1 Live End-to-End Prospective Verification (`Run 8811405b`, `nvidia/Qwen3.8-Flash-Next-FP4-Local`)

Running the hardened 8-role browser harness (`Planner -> Collector -> Retriever -> Analyst -> Stateless Goldfish Reviewer -> Quality Gate -> Pattern Analyst -> Writer`) in Windows Chromium against 5 SHA-256-verified public forum author-only first posts and 9 live-fetched `techdocs.zebra.com` HTML guides demonstrated all three evidence-honesty regimes:

| Case ID | Public Forum Topic (Author First Post Only) | Reported Version | Outcome A (Pre-Post Find & Apply) | Outcome B (Grounded AI Answerability) | Final Gate Disposition | Key Evidence & Counterexample Finding |
|---|---|---|---|---|---|---|
| `F-9c9f3b11bcb8` | [EB 1.8 Windows Mobile & ViewPort](https://developer.zebra.com/content/enterprise-browser-18-windows-mobile-and-viewport-question) | `Enterprise Browser 1.8` (Exact) | `DIRECT_AND_COMPLETE` | `COMPLETE` | **`NO_CHANGE_CANDIDATE`** *(Negative Control)* | `enterprise-browser/1-8/guide/viewport/` explicitly documents `ViewportEnabled`, `ViewportWidth`, `device-width`, and `initial-scale` (`320px` example). Existing docs suffice; **do not edit**. |
| `F-9d205db051f7` | [Debugging EB 1.4 on TC8000 with Chrome](https://developer.zebra.com/thread/32127) | `Enterprise Browser 1.4` (Exact) | `DIRECT_AND_COMPLETE` *(after Gate Loop 1)* | `PARTIAL` | **`NO_CHANGE_CANDIDATE`** *(Counterexample Loop)* | Iteration 1 counterexample scan retrieved `configreference` (`DebugButtonsEnabled`) alongside `debuggingjs` (`Weinre` for Android Jelly Bean vs `Remote Debug Inspector` for WM/CE), preventing a premature missing-info claim while noting Android OS build context needed. |
| `F-2d8794a3b981` | [EMDK for Xamarin 2.4 SimulScan with Imager](https://developer.zebra.com/thread/34497) | `EMDK for Xamarin 2.4` (Exact) | `INSUFFICIENT_EVIDENCE` | `INSUFFICIENT` | **`UNRESOLVED`** *(Needs Engineering Check)* | `simulscanconfig` defines `AutoCapture` and post-scan `UserConfirmationOnScan`, and `simulscanreader` defines `Read()`, but neither establishes whether the pre-capture *"Place Document"* overlay can be suppressed in Imager mode. Honest abstention prevents fabricating unsupported API flags. |
| `F-32da8c867373` | [Looking for `emdk-7.6.10.jar` file](https://developer.zebra.com/content/i-am-looking-emdk-7610jar-file) | `EMDK 7.6.10` *(Bare product + patch)* | `APPLICABILITY_UNCLEAR` | `PARTIAL` | **`UNRESOLVED`** *(Edition/Platform Cap)* | `emdk-for-android/7-6/guide/setup/` documents `compileOnly 'com.symbol:emdk:x.x.x'` and `+` wildcards, but does not establish Maven retention of patch `7.6.10`. Capped at `UNRESOLVED` per edition-applicability rule. |
| `F-3b7d703671e6` | [MC3300x Android 11, DataWedge 11.4.122 Cordova](https://developer.zebra.com/content/failing-testing-zebra-mc3300x-android-11-datawedge-114122) | `DataWedge 11.4.122` *(vs historical `7.6`)* | `APPLICABILITY_UNCLEAR` | `PARTIAL` | **`UNRESOLVED`** *(Patch-Family Cap)* | Timeline parser separated current `11.4.122` from historical `7.6`; `datawedge/11-4/guide/output/intent/` defines `com.symbol.datawedge.data_string`, while third-party Cordova plugin & patch `11.4.122` runtime state remain unverified. |

- **Anti-Fake-Pattern Verification**: Across all 5 prospective cases, **21 out of 21 surviving model citations matched verbatim** inside the SHA-256-verified `techdocs.zebra.com` snapshots, and `PATTERN_ANALYST` established **`0` cross-case patterns** (`< 2` independent review candidates converged), proving the harness refuses to manufacture patterns when evidence points to sufficient docs or unverified runtime context.
- **Live Version-Label Quarantine Verification**: During live Chrome Open-Tab DOM Capture, `https://techdocs.zebra.com/ehs/2-8/guide/settings/` passed `PATH_CONTENT_VERSION_AGREE` (`Enterprise Home Screen 2.8`), whereas `https://techdocs.zebra.com/stagenow/5-4/csp/file/` returned `LABEL_NOT_FOUND` (page body lists `MX` versions without an explicit `StageNow 5.4` heading) and was automatically quarantined from answer grounding.

---

### 2.2 Four Recurring EMC Documentation Barrier Themes & Reusable Writer Guidance

Synthesizing the broader public EMC corpus (`54` public forum cases in the separate retrospective inventory alongside prospective harness rules) yields four actionable structural guidance patterns for documentation maintainers—always paired with negative controls where existing pages should be retained unchanged:

1. **Theme 1 — Task-Path & Cross-Page Findability (`TASK_PATH_FINDABILITY`)**:
   - *Observed Pattern*: Command/API reference pages (e.g., DataWedge `GET_PROFILES_LIST`, EMDK Basic Scanning tutorials, Enterprise Browser Intent callbacks) show payload extras in isolation while omitting a direct same-edition link to required broadcast receiver registration, Android target-SDK receiver flags, or lifecycle cleanup.
   - *Reusable Writer Check*: Whenever an API/tutorial snippet depends on asynchronous receiver registration or foreground profile association documented on a separate overview page, add an explicit **same-edition prerequisite cross-link** adjacent to the code block.
2. **Theme 2 — API Contract, Directionality & Terminology Consistency (`CONTRACT_TERMINOLOGY_CONSISTENCY`)**:
   - *Observed Pattern*: Prose summary and parameter-table rules occasionally use conflicting terminology or directionality (e.g., StageNow `FileMgr` Upload `Target URI` described as remote destination in prose vs source-file URI in field rule; UI settings vs `SET_CONFIG` bundle parameter names such as RFID RSSI reporting vs filter; case-sensitive JS object names like `buttonBar1` vs `ButtonBar1`).
   - *Reusable Writer Check*: Audit prose, parameter tables, and runnable code snippets for **exact identifier, case, type (`String` vs numeric), and source/destination alignment** within the same page.
3. **Theme 3 — Edition, Platform & Licensing Boundaries (`VERSION_APPLICABILITY_BOUNDARY`)**:
   - *Observed Pattern*: Tutorials or feature tables state broad applicability (*"on most devices"* or generic `EMDK 9.0` headings) before mentioning model-specific restrictions (`MC93`-only), NuGet package numbering (`8.0.x`), or Professional-series licensing requirements, or link out to older API editions (`6.10` from `13.0`).
   - *Reusable Writer Check*: Place a compact **Edition / OS / Hardware / License Applicability Box** at the top of procedures and keep all internal API links pinned to the **same edition slug** rather than `/latest/` or legacy versions.
4. **Theme 4 — Observable State & Asynchronous Verification (`STATE_TROUBLESHOOTING_VERIFICATION`)**:
   - *Observed Pattern*: Developers conflate intent dispatch success with asynchronous scanner/profile readiness (e.g., calling `Enable`, `GetConfig`, and `SetConfig` synchronously before scanner initialization completes, or checking cached `OEMinfo` properties expecting live sensor reads).
   - *Reusable Writer Check*: Explicitly separate **command acceptance** from **effective state completion**, and link to one concrete readback/status-notification check (`RESULT_INFO`, `SCANNER_STATUS`, or log verification).

---

## 3. Client Usage Cost & Maintenance Cost Breakdown

Catherine specifically asked on Nov 30 whether operating this tool requires connecting a local database and what ongoing usage/maintenance costs look like:

| Cost Dimension | Requirement / Architecture | Actual Ongoing Client Cost |
|---|---|---|
| **Database Infrastructure** | Browser-native `IndexedDB` (`strict` durability) + `chrome.storage.local` | **\$0 / month** — Zero PostgreSQL, SQLite, Redis, or cloud vector DB to provision, back up, or patch. |
| **Backend Application Server** | Pure Chrome Manifest V3 unpacked extension (`service_worker` + `harness.html`) | **\$0 / month** — Runs locally on the writer/analyst workstation in standard Google Chrome (`v120+`). |
| **LLM Inference Cost** | Configurable OpenAI-compatible `/v1` adapter (`llm-provider.mjs`) | **\$0 API fee** on self-hosted campus/enterprise vLLM (`nvidia/Qwen3.8-Flash-Next-FP4-Local`), or **~\$0.01–\$0.05 per 5-case run** if pointed at commercial mini/flash endpoints (`api.openai.com`). |
| **Third-Party Dependency Maintenance** | **Zero** runtime `npm` dependencies inside `browser-harness/extension/` | **0 hours / quarter** on npm bundler upgrades, transitive CVE patching, or React/Webpack build breaks. |
| **Credential & Data Security** | Optional API keys stored in `chrome.storage.session` (RAM-only, wiped on browser close; blocked on plaintext HTTP) | Zero disk/Git secret exposure; untrusted HTML parsed in CSP-isolated inert `DOMParser` fragments; zero `innerHTML` rendering. |

### When Code Maintenance Is Required (Low-Frequency Triggers Only)
1. **New Zebra EMC Product Line**: Add the new URL slug (`1` entry) in `official-document-intake.mjs`, `version-label-audit.mjs`, and `domain-skills.mjs`.
2. **Drupal Forum Redesign on `developer.zebra.com`**: Update the positive author-only CSS selector (`article.node--type-forum.forum-topic-page`) in `forum-author-intake.mjs` if Zebra migrates portal templates.
3. **Switching Enterprise Model Endpoints**: Zero code changes needed if hosted under permitted origins—update Base URL and Model ID directly in the Console UI and click **Save Endpoint**. (If adding a new corporate domain, add its origin to `manifest.json` `connect-src` and `optional_host_permissions`).

---

## 4. Endpoint & Operational Verification Notes

- **Verified Primary Campus Endpoint (`http://c3dgx0.cs.northwestern.edu:8000/v1`)**: Verified live in Windows Chromium (`GET /v1/models` `HTTP 200` in `5–10 ms`, `OPTIONS` CORS preflight `HTTP 200`, full 8-role `POST /v1/chat/completions` execution with `nvidia/Qwen3.8-Flash-Next-FP4-Local`).
- **Audited Alternative HTTPS IP (`https://192.168.51.18:19443/v1`)**: Retained as a selectable diagnostic preset, not default. Empirical Windows SChannel & Chromium verification confirmed two native browser blockers: (1) its 12-hour `Caddy Local Authority - ECC Intermediate` certificate is untrusted by default Windows root stores (`ERR_CERT_AUTHORITY_INVALID`), and (2) `OPTIONS /v1/chat/completions` returns `HTTP 404`.
- **`developer.zebra.com` Anti-Bot (`HTTP 403`) Handling**: Automated background `fetch()` to `developer.zebra.com` is blocked by WAF (`HTTP 403`). Rather than bypassing access controls, `COLLECTOR` cleanly pauses and supports one-click **Capture Open Forum Tab** (reading the user-opened tab via double-read `chrome.scripting.executeScript`) and **Verified Author-Only HTML Snapshots**.
