# Zebra EMC TechDocs — Empirical Documentation Study & Browser-Native Multi-Agent Research Harness (`v0.56.0`)

**Final Client Deliverable · December 7, 2026 · Enterprise Mobile Computing (EMC) Software**

> **Live Executive Report & Interactive Evidence Portal:** **[https://zebra-techdocs-practicum.vercel.app/](https://zebra-techdocs-practicum.vercel.app/)**  
> **Chrome Web Store Submission (`v0.56.0`, Pending Review · Auto-Publish Enabled):** Item ID `fkjggallnfglobmgnmcjhhpbabpcdnbp` (`https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp`)  
> **Chrome Extension Privacy Policy (CWS Live):** **[https://zebra-techdocs-practicum.vercel.app/privacy-policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)**  
> **Scope & Independence:** Independent Northwestern University MSCS research deliverable for Zebra EMC documentation stakeholders. Strictly public `developer.zebra.com` author first posts and public versioned `techdocs.zebra.com` pages across `DataWedge`, `StageNow`, `Enterprise Browser`, `EMDK for Android`, `EMDK for Xamarin`, and `Enterprise Home Screen (EHS)`. Zero internal SPR records, zero forum reply threads, and zero device-verified fixes are claimed.

---

## Two Core Deliverables

This repository delivers two tightly integrated outcomes aligned across the Fall 2026 stakeholder reviews (Oct 14, Nov 13, Nov 20, Nov 30, and Dec 4):

### Pillar 1 — Deep Documentation & Developer Forum Analysis (Findings First, Zero Mandatory ZIP)

Directly readable online at **[zebra-techdocs-practicum.vercel.app](https://zebra-techdocs-practicum.vercel.app/)** and downloadable as PDF, Markdown, CSV, and 3-sheet Excel workbooks:

- **54-Case Retrospective Public Forum Inventory** (screened from `2,852` public `developer.zebra.com` author first posts, `962` in EMC scope): organized into **5 reusable pre-publication writer release checks**, **3 confirmed priority in-page inconsistencies** (`StageNow 5.4 FileMgr Target URI`, `StageNow 3.2 UIMgr`, `Enterprise Browser 3.3 FeatureDemo`), **14 explicit negative controls** where existing TechDocs already suffice, and **40+ interactive side-by-side TechDocs diff pages**.
- **Fresh December 7, 2026 Live 6-Product `techdocs.zebra.com` Audit (`26` Official Pages)**: empirical live check via `version-label-audit.mjs` identifying **`8 / 26` (`31%`)** live edition-label hygiene gaps (`emdk-for-xamarin/9-0/guide/about/` rendering `6.0`; `emdk-for-android/3-1/guide/setup/` rendering `2.3`; `emdk-for-xamarin/8-0/guide/about/` rendering conflicting `8.0` + `6.0`; `5` pages missing explicit visible edition banners; plus cross-edition `/latest/` and legacy link drift).
- **Direct Client Downloads**:
  - Final Executive PDF Report: [Zebra_Final_Findings_20261207.pdf](research-platform/frontend/document-reader/Zebra_Final_Findings_20261207.pdf)
  - Detailed Markdown Findings, Cost & Model Strategy Report: [Zebra_Customer_Findings_and_Cost_Report.md](browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md)
  - Prospective Multi-Agent 3-Sheet Excel Workbook: [Zebra_EMC_Client_Workbook.xlsx](browser-harness/deliverables/Zebra_EMC_Client_Workbook.xlsx) & 12-Column CSV: [Zebra_EMC_Client_Matrix.csv](browser-harness/deliverables/Zebra_EMC_Client_Matrix.csv)
  - 54-Case Retrospective Table: [zebra-cases.xlsx](research-platform/frontend/document-reader/zebra-cases.xlsx) & [zebra-cases.csv](research-platform/frontend/document-reader/zebra-cases.csv)

---

### Pillar 2 — Reusable Browser-Native 9-Role Multi-Agent Research Harness (`v0.56.0`) & Codified Domain Skills (`v2.1.0`)

Everything learned over the quarter is distilled into a zero-build, zero-external-database **Chrome Manifest V3 Extension** ([`browser-harness/extension/`](browser-harness/extension/)) so Zebra writers and developer-experience engineers can reproduce the exact same cold-review rigor on **future forum posts**:

| Capability | Engineering Implementation | Verification Evidence |
|---|---|---|
| **9-Role Multi-Agent Legion** | `Planner → Collector → TechDocs Scout → Retriever → Analyst → Stateless Goldfish Reviewer → Quality Gate → Pattern Analyst → Writer (+ Diff Gate)` | **169 / 169** automated unit/compat tests + **11 / 11** live Windows Chromium E2E checks (`0` errors) |
| **Zero-URL Autonomous TechDocs Scout** | `techdocs-scout.mjs` (`zebra-egm-techdocs-scout@2.1.0`) auto-crawls exact-edition `techdocs.zebra.com` hubs, ranks same-edition guides, and quarantines non-agreeing edition labels | Live Scenario A: `0` manual TechDocs URLs → **15** version-verified pages admitted across **4** edition hubs |
| **Stateless Goldfish Cold Verification** | Physically isolated cold reviewer (`0` Analyst context) + neutral Claim Critic + deterministic `>=16`-char verbatim quote offset checker + patch-family abstention cap | Live Scenario B: **32 / 32** surviving claims verified verbatim back to SHA-256 live HTML; `0` fabricated patterns |
| **Dual Outcomes (Raj's A & B)** | Separates Outcome A (pre-post developer find/apply patterns) from Outcome B (one-click copyable grounded forum reply drafts) with interactive Quote Provenance Modal | Visually audited across `380px` Chrome Side Panel (`0` horizontal overflow) & `1460px` Full Tab |
| **Zero Database & Client BYOK Cost** | 100% browser-local `IndexedDB` + `chrome.storage` (**$0/month** server/DB cost); built-in **Google Gemini API**, **OpenAI API**, and enterprise HTTPS presets (RAM-only session keys) | **~$0.01–$0.06** per 10-case run on flash/mini APIs, or **$0 API fee** on self-hosted vLLM |
| **Chrome Web Store Release Kit** | Deterministic 35-file zero-wildcard HTTPS-only `--cws-pure` package (`techdocs-research-harness-v0.56.0-cws.zip` + `SHA256SUMS`), `16/32/48/128` icons, `1280×800` screenshots, promo tiles, and live Privacy Policy URL | Submitted to Chrome Web Store (`ID: fkjggallnfglobmgnmcjhhpbabpcdnbp`, **Pending review**, `27/27` tests + real Chromium `0` errors) |

---

## Quick Start

### 1. View the Live Client Report Portal
Open **[https://zebra-techdocs-practicum.vercel.app/](https://zebra-techdocs-practicum.vercel.app/)** directly in any browser — no login, installation, or `.zip` unpacking required.

### 2. Install & Run the Chrome Extension (`v0.56.0`)
- **Unpacked Local Install (Chrome 120+):** Open `chrome://extensions` → enable **Developer mode** → click **Load unpacked** → select [`browser-harness/extension`](browser-harness/extension).
- **Chrome Web Store Submission Package:** See [`browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md`](browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md) and upload [`techdocs-research-harness-v0.56.0-cws.zip`](browser-harness/cws-release/techdocs-research-harness-v0.56.0-cws.zip).
- **Full Extension User Guide & Architecture:** See [`browser-harness/README.md`](browser-harness/README.md) and [`browser-harness/DESIGN.md`](browser-harness/DESIGN.md).

### 3. Run Automated Verification Suites
```powershell
# Browser Harness 9-Role Multi-Agent Unit Suite (26 tests)
node --test browser-harness/tests/*.test.mjs

# Rebuild & verify Chrome Web Store production zip + 1280x800 assets
python browser-harness/scripts/build_cws_release.py

# Vercel Client Portal & 54-Case Evidence Reader Suite (Python)
python -m unittest discover -s research-platform/tests -p "test_*.py"
```

---

## Clean Repository Map (`main`)

| Directory | Purpose | Status |
|---|---|---|
| [`browser-harness/`](browser-harness/) | **Primary Tool Deliverable:** `v0.56.0` Chrome MV3 9-Role Multi-Agent Research Harness, Domain Skills `v2.1.0`, live deliverables, tests, and Chrome Web Store release kit (`cws-release/`) | **Final Release (`v0.56.0`)** |
| [`research-platform/`](research-platform/) | **Live Vercel Client Report Portal** (`https://zebra-techdocs-practicum.vercel.app/`): Dec 7 Executive Findings, live 6-product TechDocs audit, 54-case public evidence table, 40+ side-by-side TechDocs diff pages, downloadable PDF/XLSX/CSV, and extension Privacy Policy | **Live on Vercel (`main`)** |
| [`docs/`](docs/), [`demo/`](demo/), [`research/`](research/), [`prototype/`](prototype/), [`experiments/`](experiments/), [`evaluation/`](evaluation/) | Earlier practicum exploration, retrieval experiments, and archived milestone snapshots preserved for academic reproducibility | **Historical Reference** |

*(Private migration archive and meeting transcripts remain isolated on the non-public archival branch `handoff/2026-12-07` and are never mixed into `main` or Vercel deployments.)*
