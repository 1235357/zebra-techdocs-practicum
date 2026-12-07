# Zebra TechDocs · Browser-Native Multi-Agent Research Harness (`v0.54.0`)

A zero-build, zero-external-database **Chrome Manifest V3 Extension** implementing an 8-role Elephant & Goldfish Method (EGM) multi-agent research workflow for Zebra Enterprise Mobile Computing (EMC) public developer forum questions and versioned official TechDocs.

---

## 1. Quick Start (Install & Run in Windows Chrome)

1. Open Google Chrome (`v120+`) and navigate to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select:
   `browser-harness/extension`
4. Click the extension icon in the Chrome toolbar to open the **Side Panel Console**, or click **Open Full Tab** inside the console to work in a wide two-column layout.
5. **Run a Complete Live Multi-Agent Evaluation**:
   - Click **Load Verified Public Pack (5 Forum + 9 Live Docs)** (loads 5 SHA-256-verified public `developer.zebra.com` author-only posts and populates 9 live `https://techdocs.zebra.com/...` URLs).
   - Verify the LLM Endpoint (`http://c3dgx0.cs.northwestern.edu:8000/v1`, model `nvidia/Qwen3.8-Flash-Next-FP4-Local` on the Northwestern campus network, or configure your own OpenAI-compatible `/v1` endpoint) and click **Probe `/v1/models`**.
   - Check the public-data consent box and click **Launch 8-Role Multi-Agent Research**.
   - Inspect live agent transitions, verify exact character-offset quotes in the **Source Excerpt Provenance Inspector**, record **Human Adjudication** decisions, and export **Markdown (`.md`)**, **12-Column Client CSV (`.csv`)**, **3-Sheet Excel Workbook (`.xlsx`)**, or **Audit JSON (`.json`)**.

---

## 2. Eight Agent Roles

1. **`PLANNER`**: Validates goal, EMC product scope, budgets, and deduplicates prior forum URLs.
2. **`COLLECTOR`**: Fetches live versioned `techdocs.zebra.com` pages (quarantining any page where visible edition disagrees with URL edition), and ingests author-only `developer.zebra.com` first posts via live fetch, one-click **Open-Tab DOM Capture** (when live fetch hits HTTP 403 WAF), or verified snapshots.
3. **`RETRIEVER`**: Extracts bounded `<= 850`-char windows with `sectionIndex`, `docBlockIndex`, and `[start..end]` character offsets.
4. **`ANALYST`**: Evaluates **Outcome A** (pre-post developer find & apply) and **Outcome B** (post-post grounded AI answerability) per case.
5. **`GOLDFISH_REVIEWER`**: Runs stateless cold review (`5A`) with zero exposure to `ANALYST` outputs—hunting counterexamples where existing docs already answer the question—followed by neutral `CLAIM_CRITIC` (`5B`).
6. **`QUALITY_GATE`**: Enforces substantive verbatim quote inclusion (`>= 16` chars, `>= 3` tokens), scans uninspected sections/tails before accepting missing-info claims, caps `PATCH_FAMILY_UNVERIFIED` / bare-`EMDK` cases at `PARTIAL`/`UNRESOLVED`, and resolves scope overclaims without fabricating support.
7. **`PATTERN_ANALYST`**: Deduplicates by canonical forum URL and question SHA-256, canonicalizes TechDocs page lineages across editions, enforces proportional scope (`NO_PATTERN` / `SINGLE_PAGE` / `SINGLE_PRODUCT` / `CROSS_PRODUCT`), and attaches `NO_CHANGE` negative controls.
8. **`WRITER`**: Synthesizes maintainer guidance and runs a mandatory **Post-Writer Provenance Gate** verifying every `proposedRevisionDraft` excerpt verbatim against exact-edition TechDocs.

---

## 3. Client Usage Cost & Maintenance Cost

- **Database & Backend Server Cost**: **$0 / month**. All receipts, checkpoints, and reports persist in browser-local `IndexedDB` and `chrome.storage` (`chrome.storage.session` RAM-only for optional API keys). No PostgreSQL, SQLite, vector DB, or FastAPI backend to host or patch.
- **LLM Inference Cost**: **$0 API fee** when pointed at Northwestern/enterprise self-hosted vLLM (`nvidia/Qwen3.8-Flash-Next-FP4-Local`), or `~$0.01–$0.05` per 5-case batch on commercial flash/mini OpenAI-compatible endpoints.
- **Dependency Maintenance**: **0 runtime npm packages** inside `browser-harness/extension/`. No bundler, webpack, or third-party supply-chain upgrades needed.
- **When Code Updates Are Needed**: Only if Zebra adds a brand-new product slug on `techdocs.zebra.com` or redesigns the Drupal `<article class="node--type-forum">` DOM on `developer.zebra.com`.
