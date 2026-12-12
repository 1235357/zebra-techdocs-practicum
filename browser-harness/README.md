<div align="center">

<img src="extension/icons/icon-128.png" alt="TechDocs Research Harness Icon" width="84" height="84" />

# TechDocs Research Harness · Multi-Agent Audit (`v0.56.0`)

<p>
  <img src="https://img.shields.io/badge/Chrome-Manifest_V3-0284C7?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome MV3" />
  <img src="https://img.shields.io/badge/EGM_Skills-v2.1.0-047857?style=flat-square" alt="EGM Skills v2.1.0" />
  <img src="https://img.shields.io/badge/CWS_Item-fkjggallnfglobmgnmcjhhpbabpcdnbp-0F766E?style=flat-square" alt="CWS Item ID" />
  <img src="https://img.shields.io/badge/Unit_%2B_CWS_Tests-27%2F27_PASS-16A34A?style=flat-square" alt="27/27 Tests Pass" />
  <img src="https://img.shields.io/badge/Database_Cost-%240%2Fmonth-334155?style=flat-square" alt="$0/month DB Cost" />
</p>

<p>
  <strong>Zero-build, zero-external-database Chrome Manifest V3 extension</strong> implementing a 9-role Elephant &amp; Goldfish Method (EGM) multi-agent research workflow with Zero-URL Autonomous TechDocs Scouting, stateless cold verification, pure-SVG analytics, and one-click client exports.
</p>

</div>

---

## 1. Quick Start

### Option A · Install via Chrome Web Store (Pending Review)
- **Listing:** [`https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp`](https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp)
- **Deterministic Store Package:** [`cws-release/techdocs-research-harness-v0.56.0-cws.zip`](cws-release/techdocs-research-harness-v0.56.0-cws.zip) (verified by [`cws-release/SHA256SUMS`](cws-release/SHA256SUMS))

### Option B · Load Unpacked in Chrome (`v120+`)
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `browser-harness/extension`.
3. Click the toolbar icon to open the **Responsive Side Panel (`380px`, `0 px` horizontal overflow)** or click **Open Full Tab**.
4. **3-Step Above-the-Fold Workflow:**
   - **Step 1 — Load Cases:** Click **Load 10-Case EMC Corpus** or **Zero-URL Scout (4 Cases)** (or capture open tabs via **Capture Forum Tab** / **Discover Links** / **Capture TechDocs Tab**).
   - **Step 2 — Connect Model:** Select **Google Gemini API (OpenAI-Compatible)** or **OpenAI API** with a RAM-only session key (or Northwestern Campus vLLM `c3dgx0:8000` in the local dev unpacked build) and click **Probe `/v1/models`**.
   - **Step 3 — Authorize & Launch:** Check the public-data consent box and click **Launch 9-Role Multi-Agent Research**.

---

## Try a recorded example without a model key

Open **See a real recorded example — no API key needed** in the Quick Start panel. The example reconstructs three exact excerpts from the recorded Enterprise Browser 1.4 public case. It is a partial answer with a provisional retain decision, not a new model run or a device-verified fix. The example is read-only and does not alter a saved run. Its separately labelled HTML report can be downloaded and reviewed offline.

## Shareable customer review

Select a saved run or complete a new review. **Review results** separates documentation decisions from recorded support answerability and shows how many cases have excerpts the current gate can reproduce. **Download shareable report (.html)** lets recipients review the decision, original forum links, version checks, and checked official excerpts without installing the extension or configuring a model. Review the file before sharing. This source candidate is not a published store update or a verified customer deployment. Detailed audit exports remain available separately.

## Agent Continue evidence handoff

In a case card with verified answer excerpts, expand **Agent Continue handoff** and select **Export Agent Continue task**. The JSON contains the public forum question (up to 4,000 characters, with an explicit truncation or unknown-completeness flag), the reported product/version and routing context, the existing COMPLETE/PARTIAL answerability assessment, and checked TechDocs excerpts with source URLs. Installed version is not independently verified. A PARTIAL case must not be treated as a complete answer. Review the file before sharing it.

In [Agent Continue](https://github.com/Spartina-Technology/agent-continue), open **Settings → Import JSON**, select the file, and review the destination conversation before starting the one-send task. Copy the response JSON back into the same case card and select **Review pasted result**. The card checks the case, the evidence handoff ID and quoted text. A matched response appears as an unverified local preview. It clears when the case view reloads and does not enter the answer ledger or reports.

## 2. Nine Agent Roles (`EGM Skills v2.1.0`)

| # | Role | Responsibility |
|---:|---|---|
| **1** | `PLANNER` | Validates goal, EMC product scope, call budgets, and deduplicates prior forum URLs. |
| **2** | `COLLECTOR` | Ingests author-only `developer.zebra.com` first posts (live fetch, Open-Tab DOM Capture on WAF 403, or snapshots) and explicit versioned TechDocs. |
| **3** | `TECHDOCS_SCOUT` | Autonomously crawls exact-edition `techdocs.zebra.com` hubs (`/guide/`, `/api/`, `/csp/`, `/mx/`, `/faq/`, `/samples/`) when URLs are omitted and quarantines pages failing `PATH_CONTENT_VERSION_AGREE`. |
| **4** | `RETRIEVER` | Extracts bounded `<= 850`-char windows with `sectionIndex`, `docBlockIndex`, SHA-256 digests, and exact `[start..end]` character offsets. |
| **5** | `ANALYST` | Evaluates **Outcome A** (pre-post developer find & apply) and **Outcome B** (post-post grounded AI reply draft) per case. |
| **6** | `GOLDFISH_REVIEWER` | Stateless cold review (`5A`) with physically zero exposure to `ANALYST` outputs—hunting counterexamples where existing docs suffice—followed by neutral `CLAIM_CRITIC` (`5B`). |
| **7** | `QUALITY_GATE` | Enforces `>= 16`-char verbatim quote verification, scans uninspected sections, loops back to `TECHDOCS_SCOUT`/`RETRIEVER` on multi-page gaps, guards 4 overclaim rules, and caps patch-unverified/bare-EMDK cases at `UNRESOLVED`. |
| **8** | `PATTERN_ANALYST` | Deduplicates by canonical forum URL and question SHA-256, canonicalizes cross-edition TechDocs lineages, enforces `>= 2` independent cases per pattern, and binds `NO_CHANGE` negative controls. |
| **9** | `WRITER` | Synthesizes Markdown reports, copyable Outcome B reply drafts, side-by-side diffs validated by a mandatory Post-Writer HTML Provenance Gate, and 12-col CSV / 3-sheet OOXML `.xlsx` / Audit JSON exports. |

---

## 3. Build, Package & Test

```bash
# Run all 27 unit + deterministic CWS Pure compliance tests
node --test browser-harness/tests/*.test.mjs

# Build & validate byte-deterministic zero-wildcard CWS Pure ZIP + SHA256SUMS
python browser-harness/scripts/build_cws_release.py --cws-pure

# Full release pipeline: icons, promos, CWS Pure ZIP, real Chromium MV3 check & 5x 1280x800 PNGs
python browser-harness/scripts/build_cws_release.py
```

---

## 4. Client Usage Cost, Privacy & Architecture Details

- **Database & Backend Server Cost:** **$0 / month** — 100% browser-local `IndexedDB` + `chrome.storage` (zero PostgreSQL, SQLite, vector DB, or backend server).
- **LLM API Cost:** **~$0.01–$0.06** per 10-case run on Google Gemini / OpenAI flash/mini endpoints (`$0` API fee on enterprise self-hosted vLLM).
- **RAM-Only Key Safety & PII Redaction:** Optional BYOK API keys reside strictly in `chrome.storage.session` (wiped on browser close, never persisted to IndexedDB or exports); emails, IPs, MACs, phone numbers, Bearer tokens, and XML passwords are redacted client-side before outbound model requests.
- **Full Technical Design:** [`DESIGN.md`](DESIGN.md) · **Submission Kit & Receipt:** [`cws-release/CWS_SUBMISSION_GUIDE.md`](cws-release/CWS_SUBMISSION_GUIDE.md) · **Live Privacy Policy:** [https://zebra-techdocs-practicum.vercel.app/privacy-policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)
