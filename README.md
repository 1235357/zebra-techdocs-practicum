<div align="center">

<a href="https://zebra-techdocs-practicum.vercel.app/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-banner-light.svg" />
    <img alt="TechDocs Research Harness — Zebra EMC Empirical Study & 9-Role Multi-Agent Audit Console" src="docs/assets/hero-banner-dark.svg" width="100%" />
  </picture>
</a>

<br />
<br />

<p>
  <a href="https://zebra-techdocs-practicum.vercel.app/"><img src="https://img.shields.io/badge/Live_Portal-Vercel_Production-059669?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Portal on Vercel" /></a>
  <a href="https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp"><img src="https://img.shields.io/badge/Chrome_Web_Store-v0.56.0_Pending_Review-0284C7?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Chrome Web Store v0.56.0 Pending Review" /></a>
  <a href="https://zebra-techdocs-practicum.vercel.app/document-reader/Zebra_Final_Findings_20261207.pdf"><img src="https://img.shields.io/badge/Executive_Report-Final_PDF-0F2940?style=for-the-badge&logo=adobeacrobatreader&logoColor=white" alt="Final Executive Report PDF" /></a>
  <a href="https://zebra-techdocs-practicum.vercel.app/privacy-policy"><img src="https://img.shields.io/badge/Privacy_Policy-HTTPS_Live-0D9488?style=for-the-badge&logo=shield&logoColor=white" alt="Extension Privacy Policy" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Manifest-Chrome_MV3-1D4ED8?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Manifest V3" />
  <img src="https://img.shields.io/badge/EGM_Domain_Skills-v2.1.0-047857?style=flat-square" alt="EGM Domain Skills v2.1.0" />
  <img src="https://img.shields.io/badge/Tests-170%2F170_Passing-16A34A?style=flat-square&logo=checkmarx&logoColor=white" alt="170/170 Tests Passing" />
  <img src="https://img.shields.io/badge/Chromium_E2E-11%2F11_Verified-15803D?style=flat-square" alt="11/11 Chromium E2E Verified" />
  <img src="https://img.shields.io/badge/Verbatim_Quotes-32%2F32_SHA--256-D97706?style=flat-square" alt="32/32 Verbatim Quotes Verified" />
  <img src="https://img.shields.io/badge/DB_%26_Server_Cost-%240%2Fmonth-0F766E?style=flat-square" alt="$0/month DB & Server Cost" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-334155?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <strong>
    <a href="https://zebra-techdocs-practicum.vercel.app/">Live Report Portal</a>
    &nbsp;·&nbsp;
    <a href="https://github.com/1235357/zebra-public-site-archive/blob/main/Zebra_TechDocs_Guide_FINAL_POSTER.pdf">Forge Poster</a>
    &nbsp;·&nbsp;
    <a href="https://github.com/1235357/zebra-public-site-archive/blob/main/FORGE_Final_Slides_Preview.pdf">Slides</a>
    &nbsp;·&nbsp;
    <a href="https://zebra-techdocs-practicum.vercel.app/#forge-demo">56s Demo Video</a>
    &nbsp;·&nbsp;
    <a href="#-visual-tour">Visual Tour</a>
    &nbsp;·&nbsp;
    <a href="#-architecture-9-role-egm-agent-legion">Architecture</a>
    &nbsp;·&nbsp;
    <a href="#-quick-start">Quick Start</a>
    &nbsp;·&nbsp;
    <a href="CHANGELOG.md">Changelog</a>
  </strong>
</p>

</div>

---

> [!IMPORTANT]
> **Scope & Independence:** Independent Northwestern University MSCS research deliverable prepared for Zebra Technologies Enterprise Mobile Computing (EMC) documentation stakeholders. Strictly scoped to **public `developer.zebra.com` author first posts** and **public versioned `techdocs.zebra.com` documentation** across `DataWedge`, `StageNow`, `Enterprise Browser`, `EMDK for Android`, `EMDK for Xamarin`, and `Enterprise Home Screen (EHS)`. Zero internal SPR records, zero forum reply threads, and zero device-verified runtime fixes are claimed. Not affiliated with, endorsed by, or sponsored by Zebra Technologies Corporation or any AI model provider.

---

## Why This Project Exists

Enterprise documentation teams face two distinct, recurring questions whenever developer forum traffic rises:

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🧭 Outcome A · Pre-Post Developer Self-Service</h3>
      <p><strong>Before</strong> a developer posts to <code>developer.zebra.com</code>, can they locate the matching product edition, assemble prerequisites, and apply existing TechDocs without contradiction?</p>
      <ul>
        <li>Replaces reactive single-question edits with <strong>generalizable writer release checks</strong>.</li>
        <li>Explicitly protects <strong>Negative Controls</strong> (<code>14 / 54</code> retrospective cases where existing docs already suffice — <em>no edit recommended</em>).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🤖 Outcome B · Post-Post Grounded AI Assistant</h3>
      <p><strong>After</strong> a question is posted, can an AI answer strictly from unchanged, exact-edition TechDocs — or honestly abstain when OS, patch, or device context is missing?</p>
      <ul>
        <li>Generates one-click copyable <strong>Grounded Forum Reply Drafts</strong> tied to SHA-256 source HTML.</li>
        <li>Quarantines pages with edition-label mismatches and enforces <strong>0 fabricated flags or cross-case patterns</strong>.</li>
      </ul>
    </td>
  </tr>
</table>

---

## 📸 Visual Tour

### Live Executive Client Portal (`zebra-techdocs-practicum.vercel.app`)

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://zebra-techdocs-practicum.vercel.app/">
        <img src="docs/assets/vercel-portal-hero.png" alt="Live Vercel Executive Report Portal Hero & Decision Summary" width="100%" />
      </a>
      <br />
      <sub><strong>Executive Report Portal &amp; Outcome A/B Summary</strong> · Zero mandatory <code>.zip</code>, direct PDF/XLSX/CSV downloads, and 57 canonical case rows with 40+ side-by-side TechDocs diffs.</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://zebra-techdocs-practicum.vercel.app/#live-techdocs-audit">
        <img src="docs/assets/vercel-live-audit.png" alt="December 7, 2026 Live 6-Product 26-Page TechDocs Hygiene Audit" width="100%" />
      </a>
      <br />
      <sub><strong>Live Dec 7, 2026 6-Product TechDocs Hygiene Audit</strong> · Real crawl of 26 official pages catching <code>8 / 26</code> (31%) version-label &amp; cross-edition link defects.</sub>
    </td>
  </tr>
</table>

### Browser-Native 9-Role Multi-Agent Chrome Extension (`v0.56.0`)

<table>
  <tr>
    <td width="50%" align="center">
      <img src="browser-harness/cws-release/store-assets/screenshot-2-zero-url-scout-1280x800.png" alt="9-Role SVG Agent Legion Topology & Zero-URL TechDocs Scout Telemetry" width="100%" />
      <br />
      <sub><strong>1 · Live 9-Role SVG Topology &amp; Zero-URL TechDocs Scout</strong><br />Autonomously crawls exact-edition hubs and inspects per-role skill telemetry.</sub>
    </td>
    <td width="50%" align="center">
      <img src="browser-harness/cws-release/store-assets/screenshot-3-analytics-charts-1280x800.png" alt="Pure-SVG Outcome A and Outcome B Analytics Charts & Client Exports" width="100%" />
      <br />
      <sub><strong>2 · Pure-SVG Outcome A/B Analytics &amp; Client Exports</strong><br />Zero external charting CDN; direct Markdown, 12-col CSV, 3-sheet Excel, and JSON exports.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="browser-harness/cws-release/store-assets/screenshot-4-outcome-b-cases-1280x800.png" alt="Case Explorer with Copyable Grounded Forum Reply Drafts and Goldfish Role Chips" width="100%" />
      <br />
      <sub><strong>3 · Outcome B Grounded Reply Drafts &amp; Goldfish Chips</strong><br />Copy-ready developer answers with explicit Analyst vs. Stateless Goldfish provenance tags.</sub>
    </td>
    <td width="50%" align="center">
      <img src="browser-harness/cws-release/store-assets/screenshot-5-quote-provenance-1280x800.png" alt="Exact Source Quote Provenance Inspector Modal with Verbatim Highlight" width="100%" />
      <br />
      <sub><strong>4 · Exact Source Quote Provenance Inspector</strong><br />Click any claim to jump directly to its character-offset verbatim highlight in SHA-256 source HTML.</sub>
    </td>
  </tr>
</table>

---

## 🏛️ Architecture: 9-Role EGM Agent Legion

Everything learned over the Fall 2026 practicum is encoded into a deterministic **Elephant & Goldfish Method (EGM)** browser-native state machine (`browser-harness/extension/agent-orchestrator.mjs`) that runs 100% locally in Chrome Manifest V3 (`IndexedDB` + `chrome.storage.session`):

```mermaid
flowchart LR
    P["1. Planner<br/>Scope · Budget · Dedup"] --> C["2. Collector<br/>Author-Only Forum Intake"]
    C --> S["3. TechDocs Scout<br/>Zero-URL Exact-Edition Crawl"]
    S --> R["4. Retriever<br/>≤850-char Bounded Offsets"]
    R --> A["5. Analyst<br/>Outcome A & B Verdicts"]
    R -. "Zero Analyst Context<br/>(Stateless Cold Read)" .-> G["6. Goldfish Reviewer<br/>Counterexample Hunter"]
    A --> Q{"7. Quality Gate<br/>SHA-256 Verbatim Quotes<br/>& 4-Rule Overclaim Guard"}
    G --> Q
    Q -. "Uninspected Section /<br/>Multi-Page Gap Loop" .-> S
    Q --> PA["8. Pattern Analyst<br/>Lineage Dedup · ≥2 Cases<br/>Negative Control Binding"]
    PA --> W["9. Writer + Diff Gate<br/>Report · Reply Drafts · Diffs<br/>MD / CSV / XLSX / JSON"]

    classDef core fill:#0F2940,stroke:#38BDF8,stroke-width:1.5px,color:#F8FAFC
    classDef scout fill:#0F3D3E,stroke:#2DD4BF,stroke-width:1.5px,color:#CCFBF1
    classDef cold fill:#451A03,stroke:#F59E0B,stroke-width:1.5px,color:#FEF3C7
    classDef gate fill:#064E3B,stroke:#10B981,stroke-width:1.8px,color:#ECFDF5

    class P,C,R,A,PA core
    class S scout
    class G cold
    class Q,W gate
```

---

## 📊 Pillar 1 · Empirical Documentation Study & Live Audit

> [!TIP]
> **Findings First, Zero Mandatory ZIP:** Stakeholders can read every finding, live audit row, and side-by-side TechDocs diff directly at **[zebra-techdocs-practicum.vercel.app](https://zebra-techdocs-practicum.vercel.app/)** or download the standalone deliverables below.

| Deliverable | Format | Direct Access |
|---|---|---|
| **Interactive Final Executive Portal** | Web (Vercel) | [https://zebra-techdocs-practicum.vercel.app/](https://zebra-techdocs-practicum.vercel.app/) |
| **Final Executive Report (Dec 7, 2026)** | PDF (`138 KB`) | [Download Live PDF](https://zebra-techdocs-practicum.vercel.app/document-reader/Zebra_Final_Findings_20261207.pdf) · [Local Copy](research-platform/frontend/document-reader/Zebra_Final_Findings_20261207.pdf) |
| **Detailed Findings, Cost & Qwen QLoRA Strategy** | Markdown | [Zebra_Customer_Findings_and_Cost_Report.md](browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md) |
| **Prospective Multi-Agent Audit Workbook** | 3-Sheet `.xlsx` / `.csv` | [Live `.xlsx`](https://zebra-techdocs-practicum.vercel.app/document-reader/prospective-harness-workbook.xlsx) · [Live `.csv`](https://zebra-techdocs-practicum.vercel.app/document-reader/prospective-harness-matrix.csv) |
| **54-Case Retrospective Inventory & 40+ Diffs** | `.xlsx` / `.csv` / Web | [zebra-cases.xlsx](research-platform/frontend/document-reader/zebra-cases.xlsx) · [zebra-cases.csv](research-platform/frontend/document-reader/zebra-cases.csv) |
| **Forge Exhibition Poster & Presentation Slides** | PDF (Public Mirror) | [Submitted Poster (PDF)](https://github.com/1235357/zebra-public-site-archive/blob/main/Zebra_TechDocs_Guide_FINAL_POSTER.pdf) · [Dec 6 Slides (PDF)](https://github.com/1235357/zebra-public-site-archive/blob/main/FORGE_Final_Slides_Preview.pdf) |
| **Screened Historical Operating Demo (56s, Silent)** | MP4 (Prototype) | [Watch on Portal (`#forge-demo`)](https://zebra-techdocs-practicum.vercel.app/#forge-demo) · [Public GitHub Archive](https://github.com/1235357/zebra-public-site-archive) |

<details>
<summary><strong>📋 Pillar 1A · Five Reusable Pre-Publication Writer Rules (54 Retrospective Forum Cases)</strong></summary>
<br />

Screened from **2,852** public `developer.zebra.com` author first posts (`962` within EMC software scope → `54` deep-audited public records + `3` excluded historical Stack Overflow refs; `14` retained unchanged as Negative Controls):

| # | Reusable Writer Release Check | Confirmed Anchor Evidence |
|---:|---|---|
| **1** | **Define success at each lifecycle stage** | Separate command acceptance, config readback, runtime readiness, and delivered data (`DataWedge Notify`, `Get Profiles List`, `OEMConfig Display Power`; negative control: `DW 7.3 Scanner Suspend`). |
| **2** | **Verify title, prose, schema, identifiers, and runnable code agree** | 3 confirmed in-page wording/syntax conflicts: `StageNow 5.4 FileMgr Target URI`, `StageNow 3.2 UIMgr`, `Enterprise Browser 3.3 FeatureDemo`, plus `ButtonBar1` case sensitivity & `DataWedge 15.0` return-schema checks. |
| **3** | **Place prerequisites & readiness signals adjacent to the code step** | `EMDK Xamarin 7.0` scanner enable readiness, `EMDK Android 11` lifecycle reference, `DataWedge 15.0` broadcast receiver registration scope. |
| **4** | **Make product edition, patch, NuGet, OS & license bounds first-class** | `EMDK Setup 9` NuGet vs. edition confusion, `DW 11.2 Workflow Input`, `StageNow 5.11 Wi-Fi Proxy`, `EB 5.6` runtime boundary (negative control: `DW 8.1` licensing). |
| **5** | **Cross-link exact same-edition subsections instead of duplicating guides** | `EB 3.0` DataWedge callback, `OEMinfo` snapshot semantics, `EMDK 7.0` dependency repo (negative controls: `EHS 2.8 Link Removal`, `EB 1.4 Chrome Debugging`). |

</details>

<details>
<summary><strong>🔍 Pillar 1B · Live December 7, 2026 Audit Across All 6 EMC Products (26 Official TechDocs Pages)</strong></summary>
<br />

Executed live against `https://techdocs.zebra.com/` via `browser-harness/extension/version-label-audit.mjs` on December 7, 2026 (**18 / 26** clean parity; **8 / 26 (31%)** actionable edition-label hygiene gaps):

| Live Audit State | Count | Official Production URLs Observed (Dec 7, 2026) | Maintainer Action |
|---|---:|---|---|
| 🔴 `PATH_CONTENT_VERSION_MISMATCH` | **2** | `emdk-for-xamarin/9-0/guide/about/` (renders `6.0`)<br />`emdk-for-android/3-1/guide/setup/` (renders `2.3`) | Align visible page header with URL edition slug; fix `xamarin/9-0` outbound links to legacy `4-0`. |
| 🔴 `MULTIPLE_CONTENT_LABELS` | **1** | `emdk-for-xamarin/8-0/guide/about/` (renders `8.0` & `6.0`) | Remove conflicting version label (automatically quarantined by our harness); fix outbound `4-0` links. |
| 🟡 `LABEL_NOT_FOUND` | **5** | `stagenow/5-4/csp/file/`, `stagenow/3-2/csp/ui/`, `emdk-for-xamarin/9-0/guide/nuget/`, `emdk-for-xamarin/8-0/guide/gettingstarted/`, `ehs/4-0/guide/settings/` | Render an explicit edition banner on leaf CSP/guide templates so humans and AI never guess from slugs alone. |
| 🟢 `PATH_CONTENT_VERSION_AGREE` | **18** | DataWedge `15.0`/`11.0` (`6/6`), Enterprise Browser `3.7`/`3.3`/`1.8`/`1.4` (`5/5`), EMDK Android `14.0`/`7.6` (`3/3`), StageNow `5.14`, EMDK Xamarin `2.4`, EHS `8.0`/`2.8` | Clean parity; audit cross-edition link drift in `eb/3-3/featuredemo/` (`→ datawedge/5-0`) and `ehs/8-0/about/` (`→ emdk-for-android/latest`). |

</details>

---

## 🧩 Pillar 2 · Browser-Native Multi-Agent Harness (`v0.56.0`)

A zero-build, zero-external-database **Chrome Manifest V3 Extension** (`TechDocs Research Harness · Multi-Agent Audit`) that operationalizes our entire semester's methodology for **future** forum questions.

| Engineering Pillar | Delivered Implementation | Verification Evidence |
|---|---|---|
| **9-Role Multi-Agent Engine** | `Planner → Collector → TechDocs Scout → Retriever → Analyst → Goldfish Reviewer → Quality Gate → Pattern Analyst → Writer` | **170 / 170** automated unit & legacy compat tests (`27` harness + `143` compat) + **11 / 11** live Windows Chromium E2E checks (`0` errors) |
| **Zero-URL TechDocs Scout** | `techdocs-scout.mjs` discovers exact-edition hubs (`/guide/`, `/api/`, `/csp/`, `/mx/`, `/faq/`, `/samples/`) and quarantines edition mismatches | **Scenario A:** `0` manual TechDocs URLs → **15** version-verified pages admitted across **4** hubs + 1 verified draft |
| **Stateless Goldfish Cold Review** | Cold reviewer physically isolated from Analyst verdicts (`0` Analyst context) + neutral Claim Critic + raw-offset verbatim verifier | **Scenario B:** **32 / 32** surviving claims verified verbatim back to SHA-256 live HTML; `0` fabricated patterns; live-caught `emdk-for-xamarin/8-0` defect |
| **Client BYOK & Privacy Guard** | Built-in **Google Gemini API** & **OpenAI API** HTTPS presets, RAM-only `chrome.storage.session` keys, client-side PII redaction, crash-safe IndexedDB checkpoints | **0** install-time host permissions, **0** wildcards, **0** dev IPs/HTTP in deterministic `--cws-pure` zip (`SHA256SUMS` CI-verified) |
| **Responsive Dual-Surface UI** | Native Chrome Side Panel (`380px`) + Full-Tab Console (`1280px+`) with interactive SVG topology, Outcome B copyable reply drafts & Quote Inspector | Verified **0 px** horizontal overflow at both `380×700` and `1280×800` in real Windows Chromium |

<details>
<summary><strong>🧠 Codified Domain Skills Registry (<code>v2.1.0</code>)</strong></summary>
<br />

| Skill Contract | Responsibility |
|---|---|
| `zebra-egm-techdocs-scout@2.1.0` | Zero-URL exact-edition hub crawling, technical-token leaf ranking, automatic version-label quarantine, and changed-source conflict tracking. |
| `zebra-egm-intake-scope@2.1.0` | Positive DOM extraction of author-only first posts (excluding community replies), current vs. historical version timeline separation, and strict public-only boundaries. |
| `zebra-egm-goldfish-reviewer@2.1.0` | Cold-test isolation protocol preventing reviewer sycophancy so existing accurate TechDocs remain protected as Negative Controls. |
| `zebra-egm-quality-gate@2.1.0` | Deterministic `≥16`-char raw-offset quote verification, uninspected-section counterexample loops, 4-rule scope overclaim guardrails, and mandatory abstention on bare-EMDK or unverified patch builds. |
| `zebra-egm-pattern-writer@2.1.0` | Cross-edition page-lineage canonicalization requiring `≥2` independent cases per pattern, plus mandatory Post-Writer verbatim HTML diff verification. |

</details>

<details>
<summary><strong>💰 Client Operating Cost, Maintenance &amp; Future Tier-2 Model Path (Qwen Quantization + QLoRA)</strong></summary>
<br />

| Dimension | Delivered Architecture (`v0.56.0`) | Ongoing Client Cost &amp; Maintenance |
|---|---|---|
| **Database &amp; Backend Server** | 100% browser-local `IndexedDB` + `chrome.storage` | **$0 / month** — zero PostgreSQL, SQLite, vector DB, or cloud server ops. |
| **LLM Inference (Public Docs — Today)** | Google Gemini API or OpenAI API HTTPS BYOK (RAM-only key) | **~$0.01–$0.06** per 10-case run (~75K tokens at flash/mini rates); **$0 API fee** on enterprise vLLM. |
| **Dependency Churn** | 0 runtime npm packages inside extension; 1-click Chrome Web Store install | **0 hrs / quarter** bundler/CVE churn; update only if Zebra adds a new product slug or redesigns forum HTML. |
| **Future Tier 2 (Confidential SPRs)** | Self-hosted enterprise vLLM (Quantized **Qwen 27B Dense / 35B-A3B MoE**) + vertical QLoRA | Apply **Train → Merge → Quantize** strictly for JSON/terminology adherence; **never bake versioned TechDocs into model weights** and keep live RAG + Goldfish gates mandatory. |

</details>

<details>
<summary><strong>📦 Chrome Web Store Submission Receipt &amp; Deterministic Release Artifacts</strong></summary>
<br />

- **Store Name:** `TechDocs Research Harness · Multi-Agent Audit` (`v0.56.0`)
- **Extension ID:** `fkjggallnfglobmgnmcjhhpbabpcdnbp`
- **Status (Dec 7, 2026):** `Pending review` (automatic publication enabled; `Public`, `All regions`, `Free of charge`)
- **Listing URL (live upon Google approval):** [https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp](https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp)
- **Deterministic CWS Pure Archive:** [`techdocs-research-harness-v0.56.0-cws.zip`](browser-harness/cws-release/techdocs-research-harness-v0.56.0-cws.zip) (`35` files, `148.4 KB`, verified by [`SHA256SUMS`](browser-harness/cws-release/SHA256SUMS) & GitHub Actions CI)
- **Live Privacy Policy & Support URLs:** [Privacy Policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy) · [Support Portal](https://zebra-techdocs-practicum.vercel.app/#agent-progress)
- **Full Submission Guide:** [`browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md`](browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md)

</details>

---

## ⚡ Quick Start

### 1 · Explore the Live Client Portal (Zero Install)
Open **[https://zebra-techdocs-practicum.vercel.app/](https://zebra-techdocs-practicum.vercel.app/)** in any browser to read the executive findings, live Dec 7 audit, 54-case table, and 40+ interactive TechDocs diffs.

### 2 · Install the Chrome Extension (`v0.56.0`)
- **Chrome Web Store (1-Click once approved):** [`fkjggallnfglobmgnmcjhhpbabpcdnbp`](https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp)
- **Load Unpacked Locally (Chrome `120+`):**
  1. Open `chrome://extensions` and toggle **Developer mode** on.
  2. Click **Load unpacked** and select [`browser-harness/extension`](browser-harness/extension).
  3. Click the toolbar icon to open the Side Panel, click <kbd>Load 10-Case EMC Corpus</kbd> or <kbd>Zero-URL Scout (4 Cases)</kbd>, select **Google Gemini** / **OpenAI** (or campus vLLM), and launch!

### 3 · Run Verification & Deterministic CWS Packaging
```bash
# 1. Run 9-role Browser Harness & CWS Pure compliance test suite (27 tests)
node --test browser-harness/tests/*.test.mjs

# 2. Build & verify byte-deterministic Chrome Web Store Pure ZIP + SHA256SUMS
python browser-harness/scripts/build_cws_release.py --cws-pure

# 3. Run full visual Chromium MV3 acceptance & regenerate 1280x800 store assets
python browser-harness/scripts/build_cws_release.py

# 4. Run static demo contract suite
node --test tests/*.test.mjs
```

---

## 🗂️ Repository Map (`main`)

| Path | Role | Status |
|---|---|---|
| [`browser-harness/`](browser-harness/) | **Primary Tool Deliverable:** `v0.56.0` Chrome MV3 9-Role Multi-Agent Research Harness, Domain Skills `v2.1.0`, deterministic `--cws-pure` packager, tests, and CWS release kit | **Final Release (`v0.56.0`)** |
| [`research-platform/`](research-platform/) | **Live Vercel Client Report Portal:** Final Dec 7 Findings, live 6-product audit, 54-case inventory, 40+ side-by-side TechDocs diffs, PDF/XLSX/CSV downloads, and `/privacy-policy` | **Live on Vercel (`main`)** |
| [`docs/`](docs/) | Repository presentation assets (dark/light adaptive hero banners, portal previews) and preview guides | **Maintained** |
| [`demo/`](demo/), [`research/`](research/), [`prototype/`](prototype/), [`experiments/`](experiments/), [`evaluation/`](evaluation/) | Earlier Fall 2026 practicum exploration, retrieval experiments, and archived milestone snapshots preserved for academic reproducibility | **Historical Reference** |

<details>
<summary><strong>🌳 Expand Key Project Files &amp; Governance Docs</strong></summary>

```text
zebra-techdocs-practicum/
├── .github/
│   ├── ISSUE_TEMPLATE/             # Structured Bug Report & Feature Request YAML forms
│   ├── PULL_REQUEST_TEMPLATE.md    # Privacy, CWS determinism & verification PR checklist
│   └── workflows/                  # CI: browser-harness-tests (incl. CWS cmp + sha256), demo, evidence, platform
├── browser-harness/
│   ├── extension/                  # Zero-build Chrome MV3 extension (v0.56.0, 9-role EGM orchestrator)
│   ├── cws-release/                # Deterministic CWS Pure ZIP, SHA256SUMS, 8 verified PNG store assets, receipt
│   ├── deliverables/               # Executive MD report, 12-col CSV, 3-sheet XLSX, live Chromium E2E receipt
│   ├── scripts/                    # build_cws_release.py (--cws-pure) & build_final_vercel_portal.py
│   └── tests/                      # 27 Node unit + deterministic CWS compliance tests & Chromium E2E harness
├── research-platform/              # FastAPI/Vercel production portal (https://zebra-techdocs-practicum.vercel.app/)
├── docs/assets/                    # Dark/light adaptive SVG hero banners & live portal showcase captures
├── CHANGELOG.md · CONTRIBUTING.md · PRIVACY.md · SECURITY.md · STATUS.md · LICENSE
```

</details>

> [!NOTE]
> **Branch & Privacy Isolation:** Private project archival snapshots and stakeholder meeting notes remain strictly isolated on branch `handoff/2026-12-07` and are never merged into `main` or deployed to Vercel.

---

<div align="center">

**[Live Client Portal](https://zebra-techdocs-practicum.vercel.app/)** · **[Final Report PDF](https://zebra-techdocs-practicum.vercel.app/document-reader/Zebra_Final_Findings_20261207.pdf)** · **[Privacy Policy](PRIVACY.md)** · **[Security Policy](SECURITY.md)** · **[Contributing](CONTRIBUTING.md)** · **[MIT License](LICENSE)**

<sub>Northwestern University MSCS Practicum · Independent Academic Deliverable · December 7, 2026</sub>

</div>
