# Zebra Enterprise Mobile Computing TechDocs — Cross-Case Documentation Findings, Autonomous Multi-Agent Harness & Operating Cost Report (`v0.55.0`)

**Prepared for:** Zebra Technologies EMC Documentation & Developer Experience Stakeholders (Catherine Wei & Rajarshi Chatterjee)  
**System Version:** `v0.55.0` (`Zebra TechDocs · EGM Agent Legion Harness`, Chrome Manifest V3 — 9-Role Autonomous Architecture)  
**Live Verification Endpoint:** Northwestern Campus vLLM (`http://c3dgx0.cs.northwestern.edu:8000/v1`, `nvidia/Qwen3.8-Flash-Next-FP4-Local`) simulating client API-key execution (extension also supports first-class **Google Gemini OpenAI-compatible API** and **OpenAI API** presets for Zebra production use)  
**Data Governance:** Strictly public Zebra Developer Portal (`developer.zebra.com`) author first-posts and exact-edition official Zebra TechDocs (`techdocs.zebra.com`) across `DataWedge`, `StageNow`, `Enterprise Browser`, `EMDK for Android`, `EMDK for Xamarin`, and `Enterprise Home Screen (EHS)`. Zero internal SPR records, zero forum reply threads, and zero Stack Overflow statistics are mixed into public counts.

---

## 1. Executive Alignment Across All Client Reviews

Across the Fall 2026 practicum client meetings (`10/14`, `11/13`, `11/20`, `11/30`, and `12/04`; note that `11/23` faculty meeting source audio/transcript is genuinely absent from Fireflies and is not fabricated), two stakeholder priorities and strict operational boundaries shaped every design decision:

1. **Raj's Dual Independent Outcomes (10/14 Kickoff & 11/20 Primary Alignment)**:
   - **Outcome A — Pre-Post Developer Find & Apply (Generalizable Writer Patterns)**: Look *across* multiple independent forum questions to surface systemic, reusable documentation guidelines—not reactive one-off edits to isolated "snowflake" questions. When existing documentation is already sufficient, explicitly label it as a **Negative Control (No Edit Needed)**.
   - **Outcome B — Post-Post Grounded AI Forum / L1 Support Assistant**: When the answer already exists in today's TechDocs (even spread across multiple pages), test whether an AI grounded strictly in exact-edition TechDocs can produce a verifiable, copy-ready forum reply draft (or honestly ask for missing OS/patch/build context instead of hallucinating).
   - **Cold-Test & Naming Discipline (11/20)**: Evaluate cold against original unedited TechDocs without peeking at forum replies; never mislabel public forum posts as internal `SPR Key` records (Export Column A is explicitly labeled `Case Ref ID (Public Forum)` and Column G stamps `Public forum — not an SPR`).
2. **Catherine's Deliverable Priority & Operational Constraints (11/13, 11/30, 12/04)**:
   - **Findings Report First (Directly Readable, Zero Mandatory `.zip`)**: Deliver an executive-readable report, spreadsheet matrix (`.csv` / 3-sheet `.xlsx`), and supporting evidence first—without requiring Zebra IT to install software or unpack blocked `.zip` archives simply to read findings.
   - **Zero External Database & Minimal Maintenance Cost**: Operate 100% inside standard Chrome (`IndexedDB` + `chrome.storage`) with zero backend servers or vector databases to deploy, monitor, or patch.

---

## 2. Live Prospective Multi-Agent Evaluation Results (`v0.55.0`)

Both acceptance scenarios executed end-to-end inside real Windows Chromium against live `techdocs.zebra.com` pages and Northwestern's `nvidia/Qwen3.8-Flash-Next-FP4-Local` endpoint (`0` page errors, `0` console errors):

### 2.1 Scenario A — True Zero-URL Autonomous TechDocs Scout (`Run b5cc2fea`)

Starting from **4 exact-edition public forum posts and ZERO manually entered TechDocs URLs**:
- **`TECHDOCS_SCOUT`** derived all 4 exact-edition TechDocs hubs (`enterprise-browser/1-4`, `enterprise-browser/1-8`, `datawedge/11-0`, `emdk-for-xamarin/2-4`), executed `25` live fetches across hub and index pages (`/guide/`, `/api/`, `/samples/`), quarantined `2` non-agreeing pages, and admitted **15 version-verified (`PATH_CONTENT_VERSION_AGREE`) official TechDocs pages** automatically.
- All 9 agent roles completed in **`9 / 18` LLM calls** (including Gate Loop `1/1`, `6A_CLAIM_CORRECTOR`, `6B_FRESH_CORRECTION`, and `8_WRITER_SYNTHESIS`), producing **`1` provenance-verified candidate revision draft (`0` quarantined)** and **`3` conservative `UNRESOLVED` abstentions** where cross-agent consensus or missing device context prevented forcing a defect claim.

### 2.2 Scenario B — 10-Case Multi-Product EMC Corpus with Crash-Recovery Continuity (`Run 09507147`)

Loading **10 SHA-256-verified public forum first posts** (`4` exact 2-part editions + `6` patch-family / bare-EMDK / MAUI controls) with mid-run `Pause -> Full Page Reload -> Consent Guard -> Resume`:

| Case ID | Public Forum First Post | Reported Version / Family | Outcome A (Find & Apply) | Outcome B (AI Answerability) | Final Gate Disposition | Key Evidence & Restraint Verification |
|---|---|---|---|---|---|---|
| `F-9d205db051f7` | [Debugging EB 1.4 on TC8000 with Chrome](https://developer.zebra.com/thread/32127) | `Enterprise Browser 1.4` (Exact) | `DIRECT_AND_COMPLETE` | `PARTIAL` | **`NO_CHANGE_CANDIDATE`** *(Negative Control)* | Live TechDocs (`debuggingjs`, `configreference`) explicitly cover Remote Debugging & `DebugButtonsEnabled`; existing docs suffice, do not edit. |
| `F-9c9f3b11bcb8` | [EB 1.8 Windows Mobile & ViewPort](https://developer.zebra.com/content/enterprise-browser-18-windows-mobile-and-viewport-question) | `Enterprise Browser 1.8` (Exact) | `DIRECT_AND_COMPLETE` | `PARTIAL` | **`UNRESOLVED`** *(Role Divergence Guard)* | `viewport/` documents `ViewportEnabled`/`ViewportWidth`, while Analyst & stateless Goldfish diverged on dynamic dual-resolution CSS sample sufficiency; honestly queued for human review. |
| `F-ef2c9ab175b8` | [DataWedge 11.0 Fast Pause/Resume](https://developer.zebra.com/content/datawedge-control-when-fast-pauseresume-power-button) | `DataWedge 11.0` (Exact) | `INSUFFICIENT_EVIDENCE` | `PARTIAL` | **`UNRESOLVED`** *(Hardware Timing Boundary)* | `scannerinputplugin` & `switchscannerparams` document `SUSPEND_PLUGIN`/`RESUME_PLUGIN`, but fast power-button race behavior on Japan-only `TC20*` requires engineering verification. |
| `F-2d8794a3b981` | [EMDK for Xamarin 2.4 SimulScan Imager](https://developer.zebra.com/thread/34497) | `EMDK for Xamarin 2.4` (Exact) | `INSUFFICIENT_EVIDENCE` | `INSUFFICIENT` | **`UNRESOLVED`** *(Honest Abstention)* | `simulscanconfig` verifies `AutoCapture` & `UserConfirmationOnScan` (post-scan), without confirming pre-scan UI suppression or hardware trigger binding for Imager mode. |
| `F-feb775660261` | [EB 3.7.1.7 Crashes Multiple Times/Day](https://developer.zebra.com/content/enterprise-browser-crashes-multiple-times-day) | `EB 3.7.1.7` *(Patch unverified)* | `APPLICABILITY_UNCLEAR` | `INSUFFICIENT` | **`UNRESOLVED`** *(Patch-Family Cap)* | Matched `3.7` family logging docs only; crash diagnostics & patch `3.7.1.7` runtime state cannot justify a doc defect. |
| `F-3b7d703671e6` | [MC3300x Android 11, DataWedge 11.4.122](https://developer.zebra.com/content/failing-testing-zebra-mc3300x-android-11-datawedge-114122) | `DataWedge 11.4.122` *(vs `7.6`)* | `APPLICABILITY_UNCLEAR` | `INSUFFICIENT` | **`UNRESOLVED`** *(Patch-Family Cap)* | Timeline parser separated current `11.4.122` from historical `7.6`; third-party Cordova sample & patch runtime state unverified. |
| `F-32da8c867373` | [Looking for `emdk-7.6.10.jar`](https://developer.zebra.com/content/i-am-looking-emdk-7610jar-file) | `EMDK 7.6.10` *(Bare product + patch)* | `APPLICABILITY_UNCLEAR` | `PARTIAL` | **`UNRESOLVED`** *(Platform/Patch Cap)* | Bare `EMDK` family + patch `7.6.10` capped deterministically; `emdk-for-android/7-6/guide/setup/` does not prove Maven retention of removed patch artifacts. |
| `F-356ae5652c72` | [EMDK 4.2 Integration in Android Studio](https://developer.zebra.com/content/emdk-integration-android-studio-212) | `EMDK 4.2` *(Bare product)* | `APPLICABILITY_UNCLEAR` | `PARTIAL` | **`UNRESOLVED`** *(Platform Cap)* | Bare `EMDK` family lacks explicit platform confirmation; capped at `PARTIAL`/`UNRESOLVED`. |
| `F-d06fb8f4bcc0` | [EMDK 4.0 Tutorials Build Errors](https://developer.zebra.com/thread/31553) | `EMDK 4.0` *(Bare product)* | `APPLICABILITY_UNCLEAR` | `INSUFFICIENT` | **`UNRESOLVED`** *(Platform Cap)* | Bare `EMDK` family + omitted build error screenshot/log; capped at `UNRESOLVED`. |
| *(Quarantined #10)* | [MC3300x Android 11 `.NET 7.0` Crash](https://developer.zebra.com/content/mc3300x-android-11-device-crashes-net70-app) | `EMDK for Xamarin 8.0.0.8` | *(Withheld)* | *(Withheld)* | **`SKIPPED (LIVE DOC QUARANTINE)`** | **Real Live Zebra TechDocs Defect Caught:** `techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/` simultaneously renders `"EMDK For Xamarin 8.0"` and `"EMDK for Xamarin 6.0"` (`MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED`), while sibling `8-0` guides lack edition markers (`LABEL_NOT_FOUND`). |

- **100% Verbatim Quote Back-Check**: Every single one of the **32 surviving model citations** across all 9 evaluated cases was programmatically verified back to exact verbatim substrings inside the SHA-256-hashed live `techdocs.zebra.com` HTML snapshots.
- **Zero Manufactured Patterns**: `PATTERN_ANALYST` reported **`0` established cross-case patterns** (`< 2` converged exact-edition review candidates) — honoring Raj's explicit instruction on 11/20 not to invent patterns where evidence supports retention or requires engineering/runtime context.
- **Concrete Live Publishing Finding for Catherine's Team**: In addition to `stagenow/5-4/csp/file/` (`LABEL_NOT_FOUND` on live Open-Tab capture), the harness caught `https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/` displaying conflicting visible edition headers (`8.0` alongside `6.0`) and missing visible version banners across `8-0/guide/gettingstarted/`, `programming-guides/`, and `profile-manager-guides/`. Standardizing edition headers across TechDocs templates improves both human version confidence and AI grounding reliability.

---

## 3. Four Recurring EMC Documentation Guidelines (Retrospective + Prospective Synthesis)

Combining our broader retrospective inventory (`54` public EMC forum cases analyzed separately) with the prospective multi-agent evidence framework yields four high-level, platform-compatible recommendations for TechDocs writers:

1. **Task-Path & Same-Edition Prerequisite Cross-Links (`TASK_PATH_FINDABILITY`)**: Whenever an API reference or tutorial snippet relies on foreground profile association, broadcast receiver registration, or Android target-SDK receiver flags defined elsewhere, place a direct **same-edition prerequisite link** next to the code snippet.
2. **In-Page Contract, Directionality & Case Consistency (`CONTRACT_TERMINOLOGY_CONSISTENCY`)**: Audit prose summaries, parameter tables, and sample snippets together for exact identifier casing, type (`String` vs integer), and source/destination directionality (e.g., `StageNow FileMgr` URI direction, `DataWedge SET_CONFIG` vs UI field labels).
3. **Uniform Edition, Platform & License Applicability Headers (`VERSION_APPLICABILITY_BOUNDARY`)**: Standardize one unambiguous visible edition banner per TechDocs page (resolving mixed labels like `emdk-for-xamarin/8-0` showing `6.0`, or missing labels on `stagenow/5-4/csp/file/`) and pin internal links to the same edition slug rather than `/latest/` or legacy versions.
4. **Separate Command Acceptance from Effective Runtime State (`STATE_TROUBLESHOOTING_VERIFICATION`)**: On asynchronous scanner/profile APIs (`SUSPEND_PLUGIN`, `SWITCH_SCANNER_PARAMS`, `SetConfig`, `Enable`), document the concrete readback/status notification (`RESULT_INFO`, `SCANNER_STATUS`, or trace log) developers should check instead of assuming synchronous completion.

---

## 4. Client Usage Cost & Maintenance Cost Guide

Directly answering Catherine's 11/30 & 12/04 operational questions:

| Cost Dimension | Architecture / Option | Actual Client Cost |
|---|---|---|
| **Database & Vector Store** | 100% browser-local `IndexedDB` (`strict` durability) + `chrome.storage` | **\$0 / month** — Zero PostgreSQL, SQLite, Redis, or cloud vector DB to deploy, host, or back up. |
| **Backend Application Server** | Pure Chrome Manifest V3 unpacked extension (`browser-harness/extension/`) | **\$0 / month** — Runs locally in standard Google Chrome (`v120+`), zero servers to patch. |
| **LLM Inference (Option A: Zebra Cloud API Key)** | Built-in **Google Gemini** (`generativelanguage.googleapis.com/v1beta/openai`) or **OpenAI** (`api.openai.com/v1`) preset; API key kept RAM-only in `chrome.storage.session` | **~\$0.01 – \$0.06 per 10-case run** (`~75K` total tokens at flash/mini pricing; `15` calls in `Run 09507147`). |
| **LLM Inference (Option B: Self-Hosted Enterprise/Campus vLLM)** | Point directly to an OpenAI-compatible vLLM endpoint (verified live on `c3dgx0:8000` `nvidia/Qwen3.8-Flash-Next-FP4-Local`) | **\$0 API fee** (uses existing internal GPU server; zero external data egress). |
| **Third-Party Package Maintenance** | **0 runtime npm dependencies** inside `browser-harness/extension/` | **0 hrs / quarter** on Webpack/React bundler breaks or transitive npm CVE churn. |

**Only 3 Low-Frequency Maintenance Triggers**: (1) Adding a brand-new EMC product slug to `official-document-intake.mjs` / `techdocs-scout.mjs`; (2) Updating the positive author-only DOM selector if `developer.zebra.com` redesigns its Drupal forum markup; (3) Adding a new corporate API host to `manifest.json` `connect-src` if Zebra routes through a private gateway.

---

## 5. Technical Evaluation: Quantized Qwen (27B Dense / 35B-A3B MoE) + Vertical Domain QLoRA Fine-Tuning

To evaluate whether fine-tuning a modern quantized open-weights model (such as `Qwen3.5/3.8/4` 27B Dense or 35B-A3B MoE) is the right investment when privacy or compliance requires a private self-hosted LLM, we separate **capability boundaries** from **architecture realities**:

### 5.1 Where Vertical Domain QLoRA + Post-Training Quantization **IS** Valuable
1. **Strict Schema & Citation-Protocol Compliance**: Multi-role EGM workflows require strict JSON adherence, exact verbatim substring quoting (`>= 16` chars), and zero-hallucination abstention. A compact domain-adapted LoRA (`1k–3k` verified Zebra EGM traces) can substantially reduce JSON formatting retries and premature defect claims on a 27B–35B model.
2. **Zebra EMC Technical Vocabulary & Query Disambiguation**: Fine-tuning improves domain fluency across Zebra-specific tokens (`StageNow CSPs`, `MXMF`, `DataWedge Intent extras`, `Enterprise Browser Config.xml`, `EMDK ProfileManager`, `SimulScan`), sharpening `TECHDOCS_SCOUT` term expansion and `ANALYST` / `GOLDFISH` technical nuance.
3. **Private / Zero-Egress Compliance Economics**: If Zebra expands this harness beyond public `developer.zebra.com` posts to **internal confidential SPRs, customer crash logs, or pre-release unreleased TechDocs**, a self-hosted 27B/35B model quantized to **FP8 or AWQ/FP4** runs comfortably on a single `24–48 GB` enterprise GPU with zero cloud data egress.

### 5.2 Three Critical Pitfalls Where Fine-Tuning **MUST NOT** Replace the Harness
1. **Never Store Perishable Version-Specific TechDocs in Model Weights**: Zebra updates `DataWedge` (`11.x`–`14.x`), `Enterprise Browser`, `StageNow`, and `MX` continuously. Baking API documentation into weights causes silent cross-version hallucination and expensive retraining cycles. **Exact-edition live TechDocs retrieval (`TECHDOCS_SCOUT` + `PATH_CONTENT_VERSION_AGREE`) must remain the sole factual knowledge source.**
2. **Never Fine-Tune Directly on Pre-Quantized INT4/FP4 Serving Weights**: Follow the proven **Train-Merge-Quantize** pipeline — fine-tune QLoRA (NF4 base + BF16 LoRA adapters) against the unquantized base checkpoint, merge adapters cleanly into BF16, and *then* apply post-training quantization (`FP8` / `AWQ-INT4` / `NVFP4`) for vLLM serving.
3. **Never Let a Fine-Tuned Model Self-Grade**: Even a Zebra-tuned 27B/35B model exhibits confirmation bias if allowed to grade its own answers. Keep the **stateless Goldfish cold reviewer (`5A`/`5B`)** and **deterministic verbatim-quote & version-quarantine gates** mandatory regardless of model size or fine-tuning.

### 5.3 Recommended Two-Tier Deployment Strategy for Zebra
- **Tier 1 — Public Forum & Public TechDocs (Ready Today)**: Use this **Zero-DB Browser Harness (`v0.55.0`)** connected via **Zebra's existing Google Gemini API key or OpenAI API key** (zero GPU ops, `~$0.01–$0.06` per 10-case batch, instant rollout).
- **Tier 2 — Confidential Internal SPRs & Unreleased Docs (Future Phase)**: Point the *exact same* Browser Harness UI (`Custom Enterprise Endpoint`) to an internal **vLLM server running a Zebra-domain QLoRA-tuned, FP8/FP4-quantized Qwen 27B/35B model**, preserving 100% of the EGM 9-role isolation, exact-edition provenance verification, and zero-database client experience.
