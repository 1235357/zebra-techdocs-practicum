# Zebra TechDocs · Browser-Native Multi-Agent Research Harness (`v0.55.0`)

A zero-build, zero-external-database **Chrome Manifest V3 Extension** implementing a **9-role Elephant & Goldfish Method (EGM) multi-agent research workflow** with **Zero-URL Autonomous TechDocs Scouting**, pure-SVG live topology & Outcome A/B visual analytics, and one-click client exports for Zebra Enterprise Mobile Computing (EMC) public developer forum questions and versioned official TechDocs.

---

## 1. Quick Start (Install & Run in Windows Chrome)

1. Open Google Chrome (`v120+`) and navigate to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select:
   `browser-harness/extension`
4. Click the extension icon in the Chrome toolbar to open the **Responsive Side Panel Console** (`380px`, zero horizontal overflow), or click **Open Full Tab** for the wide two-column workspace.
5. **Run a Complete Live Multi-Agent Evaluation (Above-the-Fold 3-Step Flow)**:
   - **Step 1 — Load Cases**:
     - Click **Load 10-Case EMC Corpus** (10 SHA-256-verified public `developer.zebra.com` author-only posts + 17 live `techdocs.zebra.com` URLs), **OR**
     - Click **Zero-URL Scout (4 Cases)** to run with **zero manual TechDocs URLs** — letting `TECHDOCS_SCOUT` autonomously crawl exact-edition `techdocs.zebra.com` hubs, rank relevant API/guide pages, and version-audit every page live!
     - You can also capture directly from open tabs via **Capture Forum Tab**, **Discover Links**, and **Capture TechDocs Tab**.
   - **Step 2 — Connect LLM API Key or Campus Endpoint**:
     - Choose **Northwestern Campus vLLM (`c3dgx0:8000` · `nvidia/Qwen3.8-Flash-Next-FP4-Local`)** for live campus simulation, **OR** select **Google Gemini API (OpenAI-Compatible)** or **OpenAI API** and paste your session-only API key (stored RAM-only in `chrome.storage.session`).
     - Click **Probe `/v1/models`**.
   - **Step 3 — Authorize & Launch**:
     - Check the public-data consent box and click **Launch 9-Role Multi-Agent Research**.
   - Click any node in the **9-Role Interactive SVG Agent Legion Topology** to inspect its skill contract & live telemetry, copy **Outcome B · Grounded Forum Reply Drafts**, verify exact character-offset highlights in the **Source Excerpt Provenance Inspector**, record **Human Adjudication** decisions, and download **Markdown (`.md`)**, **12-Column Client CSV (`.csv`)**, **3-Sheet Excel Workbook (`.xlsx`)**, or **Audit JSON (`.json`)**.

---

## 2. Nine Agent Roles

1. **`PLANNER`**: Validates goal, EMC product scope, budgets, and deduplicates prior forum URLs.
2. **`COLLECTOR`**: Fetches explicit versioned `techdocs.zebra.com` pages (quarantining any page where visible edition disagrees with URL edition) and ingests author-only `developer.zebra.com` first posts via live fetch, **Open-Tab DOM Capture** (when live fetch hits HTTP 403 WAF), or verified snapshots.
3. **`TECHDOCS_SCOUT`**: Autonomously derives exact-edition or patch-family TechDocs hubs (`guide/about/`, `/guide/`, `/api/`, `/csp/`, `/mx/`, `/faq/`, `/samples/`) when manual TechDocs URLs are omitted or when `QUALITY_GATE` flags multi-page gaps, ranks same-edition candidate URLs by technical API/feature tokens, and enforces `PATH_CONTENT_VERSION_AGREE` admission.
4. **`RETRIEVER`**: Extracts bounded `<= 850`-char windows with `sectionIndex`, `docBlockIndex`, and `[start..end]` character offsets.
5. **`ANALYST`**: Evaluates **Outcome A** (pre-post developer find & apply) and **Outcome B** (post-post grounded AI answerability) per case.
6. **`GOLDFISH_REVIEWER`**: Runs stateless cold review (`5A`) with physically zero exposure to `ANALYST` outputs—hunting counterexamples where existing docs already answer the question—followed by neutral `CLAIM_CRITIC` (`5B`).
7. **`QUALITY_GATE`**: Enforces substantive verbatim quote inclusion (`>= 16` chars, `>= 3` tokens), scans uninspected sections/tails, routes multi-page/insufficient exact-edition cases back to `TECHDOCS_SCOUT` or `RETRIEVER`, caps `PATCH_FAMILY_UNVERIFIED` / bare-`EMDK` cases at `PARTIAL`/`UNRESOLVED`, and runs bounded `6A_CLAIM_CORRECTOR` + stateless `6B_FRESH_CORRECTION` without fabricating support.
8. **`PATTERN_ANALYST`**: Deduplicates by canonical forum URL and question SHA-256, canonicalizes TechDocs page lineages across editions, enforces proportional scope (`NO_PATTERN` / `SINGLE_PAGE` / `SINGLE_PRODUCT` / `CROSS_PRODUCT`), and binds `NO_CHANGE` negative controls.
9. **`WRITER`**: Synthesizes executive findings, Outcome B forum reply drafts, and bounded side-by-side `proposedRevisionDraft` diffs through a mandatory **Post-Writer Provenance Gate** verifying every excerpt verbatim against exact-edition TechDocs.

---

## 3. Client Usage Cost & Maintenance Cost

- **Database & Backend Server Cost**: **$0 / month**. All receipts, checkpoints, and reports persist in browser-local `IndexedDB` and `chrome.storage` (`chrome.storage.session` RAM-only for optional API keys). Zero PostgreSQL, SQLite, vector DB, or FastAPI backend to host or patch.
- **LLM Inference Cost**: **$0 API fee** on Northwestern/enterprise self-hosted vLLM (`nvidia/Qwen3.8-Flash-Next-FP4-Local`), or `~$0.01–$0.06` per 10-case run on Google Gemini / OpenAI flash/mini endpoints.
- **Dependency Maintenance**: **0 runtime npm packages** inside `browser-harness/extension/`. No bundler, webpack, or third-party supply-chain upgrades needed.
- **Verification**: `169 / 169` Node unit/compatibility tests (`26` harness + `143` legacy `0.53` compat) and `11 / 11` real Windows Chromium E2E acceptance checks passing (`0` page errors, `0` console errors, `32/32` live verbatim quotes verified back to live TechDocs HTML).
