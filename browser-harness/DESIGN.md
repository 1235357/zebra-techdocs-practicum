# Zebra Browser-Native Multi-Agent Research Harness (`v0.55.0`) — EGM Design Document

**Status:** Goldfish-Reviewed, Mean-Code-Reviewed & Live-Chromium-Verified (`dev/browser-agent-harness-20261207`)
**Baseline:** Restored `0.53.1` (140/140 tests) and `0.53.2-report-only` (143/143 tests)
**Reviews Reconciled:** Stateless EGM Readiness Review (`9b30a34b`), Comprehension Review (`f283e9f7`), Hostile Critic Audit (`c4a82615`, `HC-01`–`HC-18`), v0.54.0 Mean Code Review (`c2be2269`), and v0.55.0 Mean Code Review (`a8f10dcd`, all 11 findings fixed & regression-tested)

---

## 1. The Problem

Zebra's Enterprise Mobile Computing (EMC) documentation team maintains versioned technical guides on `techdocs.zebra.com` (covering DataWedge, StageNow, Enterprise Browser, EMDK for Android/Xamarin, and Enterprise Home Screen), while developers post questions on `developer.zebra.com`. Across the Fall 2026 practicum meetings (Oct 14, Nov 20, Nov 30, Dec 4), Zebra's stakeholders established two distinct business questions: (A) before a developer submits a forum post, can they find and apply the answer in the matching version of TechDocs, and what systemic writing patterns block them; and (B) after a question is posted, can an AI reliably answer—or honestly ask for missing version/runtime context—using only existing versioned TechDocs? Meanwhile, the documentation manager requires an actionable cross-case findings report first, zero external databases or backend servers to maintain, compatibility with standard spreadsheet workflows (CSV and Excel `.xlsx` without mandatory `.zip` archives), and transparent usage and maintenance costs. The handed-off `0.53.2` extension has strong low-level citation and version-quarantine primitives, but splits execution across manual UI accordions, hardcodes a single HTTP model URL, misses `EHS` in forum version parsing, lacks an autonomous end-to-end 8-role agent loop with quality-gate iteration and negative-control pattern synthesis, and lacks integrated 3-sheet XLSX export and human adjudication controls. We need a unified, browser-native multi-agent research console that runs end-to-end in Chrome with strict evidence provenance, crash recovery, and zero server maintenance.

---

## 2. The Technical Plan

### 2.1 System Architecture Overview

The extension runs entirely inside desktop Chrome/Chromium (MV3, Chrome 120+) as zero-build ES modules (`"type": "module"`), requiring no external database, no Node.js backend, and no runtime npm bundle dependencies. Users can operate the console either in the **Chrome Side Panel** (`chrome.sidePanel`) or in a **full-width browser tab** (`chrome.tabs.create({ url: chrome.runtime.getURL('harness.html') })`) for side-by-side evidence and report inspection, while `classic-harness.html` preserves the exact legacy `0.53.2` workspace UI.

```
+-----------------------------------------------------------------------------------+
|                   Chrome Extension Console (harness.html / v0.54.0)               |
|  [Goal & Scope Config]  [LLM Provider Config]  [Live 8-Agent DAG & Event Stream]  |
|  [Evidence & Quote Verifier]  [Human Adjudication]  [Report Preview: MD/CSV/XLSX] |
+-----------------------------------------+-----------------------------------------+
                                          |
           Top-Level Exclusive Web Lock ('zebra-egm-harness-lock-v1', non-nested)
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                 8-Role Deterministic StateGraph Orchestrator                      |
|                                                                                   |
|  [1. PLANNER] ---> [2. COLLECTOR] ---> [3. RETRIEVER] ---> [4. ANALYST]           |
|                                              ^                  |                 |
|                                              |                  v                 |
|         (Targeted same-edition follow-up &   |        [5. GOLDFISH_REVIEWER]      |
|          uninspected-block counterexample    |       (5A Stateless Cold Verdict   |
|          scan, bounded maxGateIterations<=2) |        + 5B Neutral Claim Critic)  |
|                                              +------ [6. QUALITY_GATE]            |
|                                                             |                     |
|                     (PASS_FOR_HUMAN_REVIEW or               v                     |
|                      STOP_EXHAUSTED / STOP_BUDGET)   [7. PATTERN_ANALYST]         |
|                                                             |                     |
|                                                             v                     |
|                                        [8. WRITER + Post-Writer Provenance Gate]  |
|                                                             |                     |
|                                                             v                     |
|                                              [Report / CSV / XLSX / JSON Export]  |
+-----------------------------------------+-----------------------------------------+
                                          |
       +----------------------------------+----------------------------------+
       v                                  v                                  v
+--------------------+        +------------------------+        +-------------------+
| Local IndexedDB    |        | Chrome Storage         |        | Configurable LLM  |
| - Official Docs    |        | - local: provider cfg, |        | Adapter (OpenAI   |
| - Version Audits   |        |   lightweight UI prefs |        | /v1 compatible)   |
| - Forum FirstPost  |        | - session: ephemeral   |        | - c3dgx0:8000/v1  |
| - Harness Runs     |        |   API key (RAM only,   |        | - 192.168.51.18   |
| (strict durability,|        |   HTTPS/loopback only) |        | - Campus/Local/OA |
|  no async in tx)   |        +------------------------+        +-------------------+
+--------------------+
```

### 2.2 Nine Agent Roles and Isolation Contracts

> **v0.55.0 Upgrade:** Role `3. TECHDOCS_SCOUT` (`techdocs-scout.mjs`) runs between `COLLECTOR` and `RETRIEVER`, enabling true Zero-URL Autonomous TechDocs Discovery across exact-edition `techdocs.zebra.com` hubs, 1-hop index pages (`/guide/`, `/api/`, `/csp/`, `/mx/`, `/faq/`, `/samples/`), and `QUALITY_GATE -> TECHDOCS_SCOUT` multi-page follow-up loops while enforcing strict `PATH_CONTENT_VERSION_AGREE` admission and changed-source conflict quarantine. The provider adapter (`llm-provider.mjs`) also adds first-class **Google Gemini OpenAI-compatible** (`generativelanguage.googleapis.com`) and **OpenAI** (`api.openai.com`) presets alongside Northwestern Campus vLLM (`c3dgx0:8000`). CSV/XLSX exports label Column A `Case Ref ID (Public Forum)` per the Nov 20 client alignment meeting.

1. **`PLANNER` (Deterministic + Goal Decomposition)**:
   - Validates the user's research goal (`1..1000` chars), product/edition filter, source inputs (live URLs, open-tab captures, or verified public snapshots), and execution budget (`maxCasesPerRun` `1..10`, `maxGateIterations` `0..2`, `maxModelCalls` `4..24`, reserving 1 call for `WRITER` before optional correction calls).
   - Deduplicates forum topics by canonical `forum_url` against prior runs (unless `allowRepeatRuns === true`), separates out-of-scope URLs with explicit rejection reasons, and records the frozen task manifest + SHA-256 skill catalog digest.
2. **`COLLECTOR` (Public Forum First-Post & Versioned TechDocs Intake)**:
   - Ingests public official TechDocs pages (`https://techdocs.zebra.com/<product>/<edition>/...`, stripping `#fragment` before canonical intake) and public forum first posts (`https://developer.zebra.com/content/...` or `/thread/...`).
   - Supports three sanctioned collection channels without ever bypassing anti-bot gates:
     - **Live read-only `fetch`** (`credentials: 'omit'`, `redirect: 'error'`, bounded 1.5 MB stream).
     - **Open-Tab DOM Capture** via `background.js` (`chrome.scripting.executeScript` double-read stability check returning `{ url, title, html }` to `harness.html` where `window.document` parses and persists receipts—never calling DOM APIs inside `ServiceWorkerGlobalScope`). Triggered on user click after synchronous `chrome.permissions.request({ origins })`, querying matching `developer.zebra.com` / `techdocs.zebra.com` tabs rather than `{ active: true }` so Full-Tab mode never self-captures `harness.html`.
     - **Verified Public Snapshot / Archive Import** (for SHA-256-verified author-only forum HTML and official TechDocs HTML). If all live forum fetches hit HTTP 403 and zero local forum receipts are ready, transitions run cleanly to `PAUSED` (`NEEDS_TAB_CAPTURE_OR_SNAPSHOT`) with actionable UI guidance.
   - Enforces **strict version-label quarantine**: every TechDocs page is checked via `version-label-audit.mjs`; **only** `PATH_CONTENT_VERSION_AGREE` pages are admitted into `OfficialDocumentStore` (all three non-agree states—`PATH_CONTENT_VERSION_MISMATCH`, `LABEL_NOT_FOUND`, and `MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED`—are quarantined in `VersionAuditStore`).
   - Extracts only `article.node--type-forum` author title + first-post body; forum replies/comments are stripped by positive DOM selector and never stored or sent to any LLM.
3. **`RETRIEVER` (Edition-Bound Multi-Facet Evidence Locator)**:
   - Cross-checks `OfficialDocumentStore.ready` against `VersionAuditStore.ready` (excluding any URL in `VersionAuditStore.conflicts` or lacking `PATH_CONTENT_VERSION_AGREE`) and merges `SourceIntakeStore` DataWedge API contracts with `OfficialDocumentStore` guides.
   - Routes each forum question (`<= 4000` chars without middle-slicing; `questionTruncated` explicitly tracked) to candidate TechDocs receipts (`EXACT_EDITION_CANDIDATE` vs `PATCH_FAMILY_UNVERIFIED`).
   - Extracts up to 8 contiguous text windows (`<= 850` chars each), binding `sourceDigest` (SHA-256), `sourceEdition`, `sectionHeading`, `anchor`, `truncated`, `uninspectedSectionCount`, and `excerptLocator: { sectionIndex, blockIndex, docBlockIndex, start, end }`.
   - On iteration `>= 1` (triggered by `QUALITY_GATE`), retrieves previously uninspected sections or truncated block tails from same-edition local documents matching both question terms and unresolved claim terms.
4. **`ANALYST` (LLM Role — Dual-Outcome Case Assessment, Sub-Batched `<= 5` Cases/Call)**:
   - Evaluates each prepared case with PII-redacted question + bounded official excerpts.
   - Outputs strict closed JSON per case separating:
     - `humanFindApply` (`DIRECT_AND_COMPLETE` | `FRAGMENTED_MULTI_PAGE` | `TERMINOLOGY_OR_CONTRACT_CONFLICT` | `APPLICABILITY_UNCLEAR` | `INSUFFICIENT_EVIDENCE`) — Raj's Outcome A.
     - `answerability` (`COMPLETE` | `PARTIAL` | `INSUFFICIENT`) — Raj's Outcome B.
     - `writerAction` (`REVIEW_CANDIDATE` | `NO_CHANGE` | `INSUFFICIENT`).
     - `primaryTheme` (`TASK_PATH_FINDABILITY` | `CONTRACT_TERMINOLOGY_CONSISTENCY` | `VERSION_APPLICABILITY_BOUNDARY` | `STATE_TROUBLESHOOTING_VERIFICATION` | `NO_DOCUMENTATION_CHANGE_NEEDED` | `UNRESOLVED_EVIDENCE_GAP`).
     - `cautiousAnswer` (`<= 60` words), `missingContext` (`<= 30` words), and `claims: [{ id, text, citations: [{ evidenceId, quote }] }]` (`claims.length >= 1` required whenever `answerability !== 'INSUFFICIENT'` or `writerAction !== 'INSUFFICIENT'`).
5. **`GOLDFISH_REVIEWER` (Stateless Cold LLM Sub-Stages `5A` + `5B`)**:
   - **Stage 5A (`5A_COLD_VERDICT`)**: Invoked in a fresh stateless LLM request receiving **ONLY** the frozen case question, edition, truncation metadata, and official evidence excerpts (`ANALYST` outputs, concepts, and prior runs are physically omitted). Independently scores `humanFindApply`, `answerability`, `writerAction`, `primaryTheme`, `counterexampleFound`, `cautiousAnswer`, `missingContext`, and `claims`.
   - **Stage 5B (`5B_CLAIM_CRITIC`)**: Evaluates deduplicated atomic factual claims from both `5A` and `4` stripped of role labels and verdicts against supplied excerpts, returning `SUPPORTED` | `CONTRADICTED` | `UNKNOWN` with verbatim contiguous citations (`[{ evidenceId, quote }]`), prohibiting excerpt-local absence claims from establishing whole-document absence.
6. **`QUALITY_GATE` (Deterministic Provenance, Counterexample Scan, Scope & Budget Gate)**:
   - Deterministically checks:
     1. **Substantive Verbatim Quote & Raw Offset Provenance**: Every cited `quote` must be `>= 16` normalized chars with `>= 3` tokens (preventing trivial 1-word quotes like `"DataWedge"`), match verbatim in the referenced `evidenceId`, and map via normalized-to-raw character index map to exact offsets in `facts` and `doc.blocks[docBlockIndex].text`.
     2. **Edition & Platform Applicability Cap**: Cases relying solely on `PATCH_FAMILY_UNVERIFIED` or ambiguous bare `emdk` platform candidates are deterministically capped at `answerability: 'PARTIAL'` and `disposition: 'UNRESOLVED'` (never `DOCUMENTATION_REVIEW_CANDIDATE` or `NO_CHANGE_CANDIDATE`).
     3. **Uninspected-Section Counterexample Guard (`HC-10`)**: Even when `ANALYST` and `GOLDFISH_REVIEWER` agree on `REVIEW_CANDIDATE`, if `uninspectedSectionCount > 0` or `truncated === true` on matched same-edition documents and `gateIteration < maxGateIterations`, `QUALITY_GATE` scans all uninspected blocks for question/API terms and loops back to `RETRIEVER` (`ITERATE_TARGETED_EVIDENCE`) before allowing a missing-info defect verdict.
     4. **4-Rule Scope Overclaim & Disagreement Resolution**: Flags `NECESSITY_OR_CAUSALITY`, `OPTION_VS_RECOMMENDATION`, `NEGATIVE_OR_ABSENCE_SCOPE`, and `COMPOUND_CLAIM`. Runs bounded `6A_CLAIM_CORRECTOR` + stateless `6B_FRESH_CORRECTION` when budget permits (preserving 1 call for `WRITER`), else deterministically downgrades unsupported claims to `ABSTAIN_UNRESOLVED`.
     5. **Anti-Fabrication Stop Rule**: Never fabricates support to pass the gate; exhausted or patch-ambiguous cases finalize cleanly as `UNRESOLVED`.
7. **`PATTERN_ANALYST` (Cross-Case Synthesis, Lineage Canonicalization & Negative-Control Engine)**:
   - Deduplicates independent cases by **both** canonical `forum_url` AND normalized title+question SHA-256 fingerprint (preventing `/content/` vs `/thread/` aliases or double-posts from faking `>= 2` cases).
   - Canonicalizes TechDocs page lineage by stripping `<edition>` (`/<product>/*/<page-path>`) so two cases hitting `/datawedge/11-3/guide/api/setconfig/` and `/datawedge/14-0/guide/api/setconfig/` are classified accurately as `SINGLE_PAGE_CANDIDATE`, not falsely escalated to `SINGLE_PRODUCT_PATTERN_CANDIDATE`.
   - Enforces proportional scope (`NO_PATTERN_ESTABLISHED` `< 2` cases; `SINGLE_PAGE_CANDIDATE` `>= 2` cases on 1 page lineage; `SINGLE_PRODUCT_PATTERN_CANDIDATE` `>= 2` cases on `>= 2` page lineages of 1 product; `CROSS_PRODUCT_PATTERN_CANDIDATE` `>= 2` cases across `>= 2` EMC products).
   - Explicitly binds **Negative Controls** (`NO_CHANGE_CANDIDATE`) and **Unresolved Counter-cases**, marks pre-adjudication patterns `UNREVIEWED_MODEL_PATTERN_CANDIDATE`, and dynamically recomputes patterns whenever `humanReviews[]` is updated.
8. **`WRITER` (Report Synthesizer, Deterministic Fallback & Post-Writer Provenance Gate)**:
   - Synthesizes executive findings, per-theme guidance, and bounded `proposedRevisionDraft` candidates (using LLM when `modelCallsUsed < maxModelCalls`, with a deterministic structured synthesizer fallback if budget is exhausted or model errors so `WRITER` never strands a completed run).
   - **Mandatory Post-Writer Verification Gate (`HC-13`)**: Deterministically verifies that every `proposedRevisionDraft` (a) belongs to a `DOCUMENTATION_REVIEW_CANDIDATE` case with `EXACT_EDITION_CANDIDATE` scope, (b) cites a `targetUrl` in the case's verified exact-edition evidence, (c) includes an `originalExcerpt` (`>= 16` chars) matching verbatim in `OfficialDocumentStore` for that exact `sourceDigest`, and (d) carries a non-empty `engineeringVerificationQuestion` + `[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION]` prefix. Any draft failing verification is quarantined (`null` in export, logged in audit).

### 2.3 Security, Privacy, and Prompt-Injection Guardrails

- **Untrusted Web Data Boundary**: HTML snapshots are parsed via inert `<template>` DOM trees (`script`, `style`, `iframe`, `object`, `embed`, `form`, comments stripped). Prompts wrap external excerpts as JSON strings with explicit data-only boundaries; `<think>...</think>` blocks and markdown fences are stripped before strict JSON schema validation; UI uses `textContent` / DOM nodes exclusively (zero `innerHTML` on model/untrusted strings).
- **Credential & Transport Safety**: Optional API keys live only in `chrome.storage.session` (RAM-only), are masked in UI, never written to IndexedDB/exports/Git, and **never** transmitted over plaintext `http://` unless hostname is `127.0.0.1` or `localhost` (`HC-15`).
- **Enhanced PII Redaction (`HC-18`)**: Redacts emails, IPv4 addresses, standalone MAC addresses, formatted phone numbers, Bearer/API tokens, and StageNow XML `Passphrase`/`Password` values while preserving barcode symbology context (`[NUMERIC SAMPLE REDACTED]`) and showing a cloud-endpoint notice when sending outside `*.northwestern.edu` / loopback.

---

## 3. Alternatives Considered and Rejected

1. **Direct Browser Bundling of DeepSeek Harness (`@deepseek-ai/dsh-agent@0.2.2-rc.5`) — Rejected**: Fails `esbuild --platform=browser` on `node:async_hooks`, `node:util/types`, and `node:module`. Reused its hook pipeline and versioned skill catalog architecture in pure ES modules.
2. **Shipping `@langchain/langgraph/web@1.7.7` — Rejected**: 2.80 MB across 598 modules, RAM-only `MemorySaver`, and npm build maintenance burden rejected by customer.
3. **Server-Side Frameworks / Local Databases — Rejected**: Violates zero-database, zero-server customer requirement.
4. **Defaulting to `https://192.168.51.18:19443/v1` — Rejected as Default (Retained as Diagnostic Preset)**: Untrusted 12h `Caddy Local Authority` cert fails Chrome SChannel TLS (`ERR_CERT_AUTHORITY_INVALID`) and `OPTIONS` returns `404`; `http://c3dgx0.cs.northwestern.edu:8000/v1` is verified live (`HTTP 200` on `GET /models`, `OPTIONS`, and `POST /chat/completions`).
5. **Running Autonomous Loops in MV3 Service Worker — Rejected**: Service worker lacks `document` DOM parser and terminates on idle; running orchestrator in `harness.html` with atomic IndexedDB checkpoints + `navigator.locks` guarantees clean recovery.
6. **Bypassing `developer.zebra.com` HTTP 403 Anti-Bot Gates — Prohibited**: Handled cleanly via user-clicked Open-Tab DOM Capture and verified public author-only HTML snapshots.

---

## 4. Detailed Implementation Blueprint

### 4.1 Files Preserved & Modified in `browser-harness/extension/`

- **Copy `harness.html` -> `classic-harness.html`**: Preserves 100% of legacy `0.53.2` UI.
1. **`manifest.json`**:
   - `"version": "0.54.0"`, `"name": "Zebra TechDocs · Multi-Agent Research Harness"`.
   - `content_security_policy.extension_pages`: `"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; connect-src 'self' http://c3dgx0.cs.northwestern.edu:8000 https://192.168.51.18:19443 http://127.0.0.1:* http://localhost:* https://techdocs.zebra.com https://developer.zebra.com https://*.northwestern.edu:* https://api.openai.com; frame-src 'none'; base-uri 'none'"`.
   - `optional_host_permissions` (strictly portless Chrome match patterns ending in `/*`): `["http://c3dgx0.cs.northwestern.edu/*", "https://192.168.51.18/*", "http://127.0.0.1/*", "http://localhost/*", "https://techdocs.zebra.com/*", "https://developer.zebra.com/*", "https://*.northwestern.edu/*", "https://api.openai.com/*"]`.
2. **`background.js`**:
   - Validate `sender.id === chrome.runtime.id` and `new URL(sender.url).pathname` in `['/panel.html', '/guided.html', '/result-contract.html', '/harness.html', '/classic-harness.html']`.
   - Add service-worker-safe `LIST_CANDIDATE_TABS`, `CAPTURE_FORUM_TAB`, and `CAPTURE_TECHDOCS_TAB` using `chrome.tabs.query({ url })` (or explicit `tabId`) + double-read `chrome.scripting.executeScript`, returning `{ tabId, url, title, html }` to `harness.html` without calling `document` inside `background.js`.
3. **`forum-author-intake.mjs`**, **`reported-version-timeline.mjs`**, **`forum-case-route.mjs`**:
   - Recognize `Enterprise Home Screen` / `EHS` -> `'enterprise home screen'` and `EMDK for MAUI` -> `'emdk for maui'` (longer alternations first; `FORUM` URL regex untouched).
   - Match `(?:enterprise\s+home\s+screen|ehs)` + optional `[:_-]?` across `title + '\n' + authorQuestion` in `reported-version-timeline.mjs`.
   - Route `'emdk for maui'` via `family` (`d.product === 'emdk-for-xamarin'`) as `PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED`.
4. **`intent-section-selection.mjs`**:
   - Export `splitSections(doc)` with `docBlockIndex` per block, append 6 narrow facet rules (`file_transfer_uri`, `ui_keyboard_control`, `scanner_status_return`, `config_result_contract`, `profile_list_receiver`, `ehs_link_deployment`), and guarantee integer `{ blockIndex, docBlockIndex, start, end }` on every excerpt while keeping all 21 existing rules and return shapes 100% compatible with baseline tests.
5. **`official-document-store.mjs`**, **`forum-author-store.mjs`**, **`version-audit-store.mjs`**:
   - Parameterize optional `{ limit = SOURCE_RECEIPT_LIMIT }` (defaulting to `60` for baseline tests, allowing `250` in `0.54.0` console), add verified `importReceipt(r)` (with tag/control sanitization check) and explicit phrase-confirmed `clearAll(phrase)` for safe workspace maintenance.

### 4.2 New Modules Created in `browser-harness/extension/`

6. **`llm-provider.mjs`**: Presets (`campus_c3dgx0`, `campus_alt_https`, `custom_openai` restricted to CSP-permitted Campus/Local/OpenAI hosts), `originPermissionPattern`, RAM-only session key storage, HTTPS/loopback-only `Authorization` guard, `probeProviderConnection`, and `invokeChatCompletion` (accepting snapshot model IDs and retrying cleanly on HTTP 400 if `chat_template_kwargs` is unsupported).
7. **`domain-skills.mjs`**: `DOMAIN_SKILL_CATALOG_VERSION = '2.0.0'`, SHA-256 `computeSkillCatalogDigest`, `redactQuestionForLlm`, `buildHarnessCaseBatch` (`1..10` cases, `<= 4000`-char question, `truncated`/`uninspectedSectionCount`), `extractJsonPayload` (stripping `<think>...</think>` + code fences), `verifyCaseClaimsAgainstEvidence` (substantive `>= 16`-char / `>= 3`-token quote check + normalized-to-raw offset map + 4 scope triggers), `scanUninspectedBlocksForCounterexamples`, `verifyProposedRevisionDraft`, and `synthesizeCrossCasePatterns` (edition-stripped page lineage + URL/question-hash deduplication + live human-review recomputation).
8. **`harness-run-store.mjs`**: Strict-durability IndexedDB store (`'zebra-egm-harness-runs-v1'`) with zero async work inside transactions, append-only `llmLedger[]` sub-stage `IN_FLIGHT` / `OUTCOME_UNKNOWN` tracking, lock-guarded `recoverInterruptedRuns`, `confirmResetUnknownStage`, `recordHumanReview` (auto-recomputing effective patterns), and sanitized `exportWorkspaceBundle` / `importWorkspaceBundle`.
9. **`agent-orchestrator.mjs`**: 8-role autonomous engine with DI support, sub-batching (`<= 5` cases/call), strict Goldfish `5A`/`5B` cold isolation, `Quality Gate` uninspected-block counterexample retrieval loop, `WRITER` reserved budget + deterministic fallback synthesizer + Post-Writer Provenance Gate, `pause`, `resume`, `cancel`, `retryStage`, and `appendFollowupCases`.
10. **`harness-exporter.mjs`**: `buildHarnessMarkdownReport` (Outcome A/B split, Patterns + Negative Controls, Case Matrix, Usage & Maintenance Cost Guide), `buildHarnessCsv` (12-column UTF-8 BOM, formula-safe), and spec-compliant 3-sheet `buildHarnessXlsx` (`colName` base-26, `A1:L<N>` auto-filter, conditional `<hyperlinks>`, `#anchor` TechDocs links, `rId1..rId4`, `_x005F_xHHHH_` escaping, `<= 32,000`-char safe bound, formula-prefix guard).
11. **`sample-public-pack.mjs`**: SHA-256-verified real public Zebra forum author-only HTML snapshots + matching versioned TechDocs HTML snapshots covering positive barriers, `NO_CHANGE` negative controls (EHS 2.8 & DataWedge), and patch-ambiguous `UNRESOLVED` cases.
12. **`console.css`**, **`console-ui.mjs`**, **`harness.html`**, and **`browser-harness/README.md`**: Minimalist visual 8-agent console supporting both Side Panel and Full-Tab modes, single-gesture multi-origin permission request, live 8-node pipeline + `llmLedger` event stream, Exact Source Excerpt Inspector highlighting `[start..end]`, Human Adjudication controls, Report Preview, and 1-click `.md` / `.csv` / `.xlsx` / `.json` / Workspace Backup exports.

### 4.3 Automated & Live Chrome + Campus Qwen E2E Verification (`browser-harness/tests/`)

1. **`baseline-compat.test.mjs`**: Runs full regression assertions directly against `browser-harness/extension/*.mjs` alongside the 143 `zebra-harness-compat-dec6` tests.
2. **`llm-provider.test.mjs`**: Preset/CSP validation, HTTP cleartext `apiKey` block, session-only key storage, `/v1/models` probe states, TLS diagnostic for `192.168.51.18:19443`, and HTTP 400 `chat_template_kwargs` fallback.
3. **`domain-skills.test.mjs`**: Multi-version `EHS` & `EMDK for MAUI` routing, `<think>` + fence JSON extraction, normalized-to-raw quote offset mapping, trivial-quote rejection, uninspected-block counterexample scanner, edition-stripped page-lineage pattern deduplication, negative-control binding, and post-writer draft gate.
4. **`agent-orchestrator.test.mjs`**: Full 8-role run, Goldfish `5A`/`5B` zero-leakage proof, Iteration 0 -> 1 counterexample retrieval loop, `PATCH_FAMILY_UNVERIFIED` cap, budget-exhaustion deterministic Writer fallback, `Pause` -> `Resume`, lock-guarded `OUTCOME_UNKNOWN` non-replay + explicit reset, and human review pattern recomputation.
5. **`harness-exporter.test.mjs`**: Markdown, 12-col CSV, 3-sheet `.xlsx` ZIP/XML/rels structural validation (including 0-link sheet, `#anchor` links, `_x001d_` hex escape, `>26` col helper, 32K cell cap), and Workspace Bundle round-trip sanitization.
6. **`e2e-chrome-campus.mjs`**: Launches real Windows Chrome for Testing / Chromium with `--load-extension` + CDP permission grant, opens `harness.html`, runs live `http://c3dgx0.cs.northwestern.edu:8000/v1` (`nvidia/Qwen3.8-Flash-Next-FP4-Local`) inference + live `https://techdocs.zebra.com/...` fetch across positive, negative-control, and patch-ambiguous public cases, verifies exact quote offsets back to source HTML, tests pause/reload/recovery, exports `.md`/`.csv`/`.xlsx`/`.json`, and programmatically verifies every exported artifact.
