<div align="center">

<img src="extension/icons/icon-128.png" alt="TechDocs Research Harness Icon" width="84" height="84" />

# TechDocs Research Harness · Multi-Agent Audit (`v0.56.0`)

<p>
  <img src="https://img.shields.io/badge/Chrome-Manifest_V3-0284C7?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome MV3" />
  <img src="https://img.shields.io/badge/EGM_Skills-v2.1.0-047857?style=flat-square" alt="EGM Skills v2.1.0" />
  <img src="https://img.shields.io/badge/CWS_Item-fkjggallnfglobmgnmcjhhpbabpcdnbp-0F766E?style=flat-square" alt="CWS Item ID" />
  <img src="https://img.shields.io/badge/Native_acceptance-not_verified-B45309?style=flat-square" alt="Native browser acceptance not verified" />
  <img src="https://img.shields.io/badge/External_database-not_required-334155?style=flat-square" alt="No external database required" />
</p>

<p>
  <strong>Zero-build, zero-external-database Chrome Manifest V3 extension</strong> implementing a 9-role Elephant &amp; Goldfish Method (EGM) multi-agent research workflow with Zero-URL Autonomous TechDocs Scouting, stateless cold verification, pure-SVG analytics, and one-click client exports.
</p>

</div>

---

## Start with the customer decision

This extension is a research control console, not a chatbot. Its intended result is a reviewable recommendation: can a developer find and apply existing documentation, can an AI answer from that documentation, and which recurring documentation gaps merit a writer’s attention?

**See an existing report first:** [Customer research report](https://zebra-techdocs-practicum.vercel.app/#patterns). No extension, account or API key is required to read the published evidence. A new run is a separate task; it requires an authorized, working model connection. A completed run is not proof of a documentation defect or a successful device test.

**Release boundary:** This development branch includes source-only console improvements. The committed v0.56.0 store archive is frozen; source tests are not native Chrome acceptance or a new store release.

## 1. Quick Start

### Option A · Install via Chrome Web Store (Pending Review)
- **Listing:** [`https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp`](https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp)
- **Deterministic Store Package:** [`cws-release/techdocs-research-harness-v0.56.0-cws.zip`](cws-release/techdocs-research-harness-v0.56.0-cws.zip) (verified by [`cws-release/SHA256SUMS`](cws-release/SHA256SUMS))

### Option B · Load Unpacked in Chrome (`v120+`)
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `browser-harness/extension`.
3. Click the toolbar icon to open the **Side Panel (native browser acceptance pending)** or click **Open Full Tab**.
4. **3-Step Above-the-Fold Workflow:**
   - **Step 1 — Load Cases:** Click **Load 10-Case EMC Corpus** or **Zero-URL Scout (4 Cases)** (or capture open tabs via **Capture Forum Tab** / **Discover Links** / **Capture TechDocs Tab**).
   - **Step 2 — Connect Model:** Select **Google Gemini API (OpenAI-Compatible)** or **OpenAI API** with a RAM-only session key (or an explicitly authorized development model in an isolated test environment) and click **Probe `/v1/models`**.
   - **Step 3 — Authorize & Launch:** Check the public-data consent box and click **Launch 9-Role Multi-Agent Research**.

---

## 2. Nine Agent Roles (`EGM Skills v2.1.0`)

| # | Role | Responsibility |
|---:|---|---|
| **1** | `PLANNER` | Validates goal, EMC product scope, call budgets, and deduplicates prior forum URLs. |
| **2** | `COLLECTOR` | Ingests author-only `developer.zebra.com` first posts (permitted public retrieval, user-authorized open-tab capture, or approved snapshots; report access failures without bypassing restrictions) and explicit versioned TechDocs. |
| **3** | `TECHDOCS_SCOUT` | Autonomously crawls exact-edition `techdocs.zebra.com` hubs (`/guide/`, `/api/`, `/csp/`, `/mx/`, `/faq/`, `/samples/`) when URLs are omitted and quarantines pages failing `PATH_CONTENT_VERSION_AGREE`. |
| **4** | `RETRIEVER` | Extracts bounded `<= 850`-char windows with `sectionIndex`, `docBlockIndex`, SHA-256 digests, and exact `[start..end]` character offsets. |
| **5** | `ANALYST` | Evaluates **Outcome A** (pre-post developer find & apply) and **Outcome B** (post-post grounded AI reply draft) per case. |
| **6** | `GOLDFISH_REVIEWER` | Stateless cold review (`5A`) with physically zero exposure to `ANALYST` outputs—hunting counterexamples where existing docs suffice—followed by neutral `CLAIM_CRITIC` (`5B`). |
| **7** | `QUALITY_GATE` | Enforces `>= 16`-char verbatim quote verification, scans uninspected sections, loops back to `TECHDOCS_SCOUT`/`RETRIEVER` on multi-page gaps, guards 4 overclaim rules, and caps patch-unverified/bare-EMDK cases at `UNRESOLVED`. |
| **8** | `PATTERN_ANALYST` | Deduplicates by canonical forum URL and question SHA-256, canonicalizes cross-edition TechDocs lineages, enforces `>= 2` independent cases per pattern, and binds `NO_CHANGE` negative controls. |
| **9** | `WRITER` | Synthesizes Markdown reports, copyable Outcome B reply drafts, side-by-side diffs validated by a mandatory Post-Writer HTML Provenance Gate, and 12-col CSV / 3-sheet OOXML `.xlsx` / Audit JSON exports. |

---

## Research quality and stopping criteria

Keep the existing nine-role workflow and review outcome separate from execution progress. A recurring pattern needs independent cases, version-matched citations, and counterexamples. If evidence does not support a pattern, the correct report is “not established,” not a manufactured revision. Suggested changes are drafts for a Zebra writer to review.

For future harness refinements, compare durable checkpoints and explicit pause/resume ([LangGraph](https://langchain-ai.github.io/langgraph/)), trace visibility and guardrails ([OpenAI Agents SDK](https://openai.github.io/openai-agents-python/guardrails/)), and bounded iterations ([AI SDK loop control](https://ai-sdk.dev/docs/agents/loop-control)). These are design references, not runtime dependencies or claims of integration. Browser-local execution must respect [Chrome extension service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle/) and persist progress instead of relying on continuous uptime.

### Why retain a small browser-native harness?

- [DeepSeek Harness architecture](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md) separates the provider, session history, tools and workflow extensions. Its documented web/SDK profiles use a host runtime; they are not evidence that the full system can run as a standalone Chrome MV3 extension. Borrow the separation of responsibilities, not unrelated desktop or shell access.
- [Mastra durable agents](https://mastra.ai/docs/harness/durable-agents) illustrate reconnectable progress and checkpoint recovery with persistent storage; the documented feature is beta and relies on configured runtime/storage. Zebra's current local workspace instead uses browser storage with the existing run ledger.
- Keep capture restricted to approved public sources and model calls to the customer's authorized connection. Persist stage decisions and support a controlled resume. After an interrupted model request, show the outcome as unknown until the reviewer decides what to do. An evidence gate may conclude that no recurring pattern is established; a retry budget must never override that conclusion.

No framework above has been installed or integrated by this branch. The production acceptance test must demonstrate a native browser session, a real authorized model run, a readable report, and recovery from an interruption. A static preview is not that test.

## 3. Build, Package & Test

```bash
# Run the source tests and deterministic CWS Pure compliance tests
node --test browser-harness/tests/*.test.mjs

# Build & validate byte-deterministic zero-wildcard CWS Pure ZIP + SHA256SUMS
python browser-harness/scripts/build_cws_release.py --cws-pure

# Full release pipeline: icons, promos, CWS Pure ZIP, real Chromium MV3 check & 5x 1280x800 PNGs
python browser-harness/scripts/build_cws_release.py
```

---

## 4. Client Usage Cost, Privacy & Architecture Details

- **Database & Backend Server:** No dedicated external database is required by the browser-local design (`IndexedDB` and `chrome.storage`). This does not establish zero total operating cost; model hosting, maintenance, browser storage and human review still matter.
- **LLM API Cost:** The earlier $0.01–$0.06 per ten-case run figure is an estimate, not a measured customer cost. Actual expenses depend on provider, model, token usage and retries. Self-hosting substitutes compute and operational costs for provider fees.
- **RAM-Only Key Safety & PII Redaction:** Optional BYOK API keys reside strictly in `chrome.storage.session` (wiped on browser close, never persisted to IndexedDB or exports); emails, IPs, MACs, phone numbers, Bearer tokens, and XML passwords are redacted client-side before outbound model requests.
- **Full Technical Design:** [`DESIGN.md`](DESIGN.md) · **Submission Kit & Receipt:** [`cws-release/CWS_SUBMISSION_GUIDE.md`](cws-release/CWS_SUBMISSION_GUIDE.md) · **Live Privacy Policy:** [https://zebra-techdocs-practicum.vercel.app/privacy-policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)
