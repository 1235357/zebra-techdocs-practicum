<div align="center">

<img src="extension/icons/icon-128.png" alt="Zebra TechDocs Assistant Icon" width="84" height="84" />

# Zebra TechDocs Assistant (`v0.59.0`)

<p>
  <img src="https://img.shields.io/badge/Chrome_%2B_Firefox-Manifest_V3-0284C7?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome & Firefox MV3" />
  <img src="https://img.shields.io/badge/3D_Knowledge_Map-Zero_Dependencies-047857?style=flat-square" alt="3D Knowledge Map Zero Dependencies" />
  <img src="https://img.shields.io/badge/CWS_Item-fkjggallnfglobmgnmcjhhpbabpcdnbp-0F766E?style=flat-square" alt="CWS Item ID" />
  <img src="https://img.shields.io/badge/Release-v0.59.0_Parity_Verified-16A34A?style=flat-square" alt="v0.59.0 Parity Verified" />
  <img src="https://img.shields.io/badge/Database_Cost-%240%2Fmonth-334155?style=flat-square" alt="$0/month DB Cost" />
</p>

<p>
  <strong>Zero-build, zero-external-database Chrome &amp; Firefox extension</strong> for getting official Zebra TechDocs answers, exploring a live interactive 3D Knowledge Map, and spotting documentation pages that need clearer wording locally in your browser.
</p>

</div>

---

## 1. Quick Start

### Option A · Install via Chrome Web Store or Deterministic Store Packages (`v0.59.0`)
- **Listing:** [`https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp`](https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp)
- **Deterministic Chrome Web Store Package (`--cws-pure`):** [`cws-release/techdocs-research-harness-v0.59.0-cws.zip`](cws-release/techdocs-research-harness-v0.59.0-cws.zip) (verified by [`cws-release/SHA256SUMS`](cws-release/SHA256SUMS))
- **Deterministic Firefox 140+ MV3 Package (`--firefox`):** [`cws-release/techdocs-research-harness-v0.59.0-firefox.zip`](cws-release/techdocs-research-harness-v0.59.0-firefox.zip)

### Option B · Load Unpacked Locally (Chrome `v120+` &amp; Firefox `140+`)
See the step-by-step **[`LOAD-UNPACKED.md`](LOAD-UNPACKED.md)** guide for developer unpacked, CWS Pure unpacked, and Firefox `about:debugging` loading.
1. Click the toolbar icon (or press **`Alt+Shift+Y`**) to open the **Responsive Side Panel (`360px`/`380px`, `0 px` horizontal overflow)**, or click **`↗ Full View`** in the top bar (or press **`Alt+Shift+H`**) to open a **Full Browser Tab**.
2. Open **Settings** to paste your **Google Gemini** or **OpenAI** API key (stored in temporary browser memory only) and click **Test Connection**.
3. Switch across the 4 plain-English views below!

---

## 2. Four Plain-English Views

| View | What You Can Do |
|---|---|
| **1. `Ask & Audit`** | Choose **Answer One Question** (pick a Zebra product, click a sample or enter your question, and get an official answer immediately) or **Audit Forum Posts** (run the 10-Post Zebra Sample Study, Auto-Discover Sample, or capture an open Zebra forum/TechDocs tab). Watch the live 5-step progress stepper and embedded mini 3D Knowledge Map update in real time. |
| **2. `Knowledge Map`** | Explore the full interactive 3D orbital Knowledge Map (`All Orbits`, `Suggested Fixes`, `Ready Answers`, `Official Guides`, `Patterns`). Drag to orbit, zoom/fit, click any planet or guide moon, inspect verified summaries in the docked right-hand inspector, copy verified replies, open official guides, or jump straight to the full report card. |
| **3. `Report & Replies`** | Read the 60-Second Summary, plain-English charts, Recurring Writing Patterns table, and case-by-case cards with one-click **Copy Reply**, green **"Leave current TechDocs page unchanged"** badges, side-by-side **"What TechDocs Says Today"** vs. **"Suggested Clearer Wording"** diffs, expandable verified source quotes, and HTML / Markdown / CSV / Excel / JSON exports. |
| **4. `Settings`** | Configure **AI Model Connection** (Google Gemini, OpenAI, or custom endpoint), choose **Appearance** (`Clear Paper (Light)` / `Night Ink (Dark)` × `Klein Blue` / `Safety Orange` / `Citron Lime` / `Bauhaus Yellow`, all WCAG 2.1 AA verified), manage **Local Storage & Backup**, or expand **Advanced verification safeguards & activity log** when inspecting diagnostics. |

---

## 3. Build, Package & Test

```bash
# Run all core, 3D Knowledge Map, Studio UI, Zero-Jargon, and CWS/Firefox compliance tests
node --test browser-harness/tests/*.test.mjs

# Verify repository-wide v0.59.0 version parity
python browser-harness/scripts/check_version_parity.py --expected 0.59.0

# Build & validate byte-deterministic zero-wildcard CWS Pure ZIP + SHA256SUMS
python browser-harness/scripts/build_cws_release.py --cws-pure

# Build & validate byte-deterministic Firefox 140+ MV3 ZIP (preserves SHA256SUMS)
python browser-harness/scripts/build_cws_release.py --firefox

# Regenerate plain-English v0.59.0 promo tiles & 5x 1280x800 RGB store screenshots
python browser-harness/scripts/build_cws_release.py --store-assets-only
```

---

## 4. Client Usage Cost, Privacy & Architecture Details

- **Database & Backend Server Cost:** **$0 / month** — 100% browser-local storage (zero PostgreSQL, SQLite, vector DB, or backend server).
- **AI Model Cost:** **~$0.01–$0.06** per 10-question batch on Google Gemini / OpenAI flash/mini endpoints (`$0` API fee on enterprise self-hosted endpoints).
- **RAM-Only Key Safety & Privacy:** Optional API keys stay strictly in temporary session memory (wiped on browser close, never persisted to exports); emails, IPs, MACs, phone numbers, Bearer tokens, and XML passwords are redacted locally before outbound model requests.
- **Local Loading Guide:** [`LOAD-UNPACKED.md`](LOAD-UNPACKED.md) · **Full Design Spec (`v0.59.0`):** [`docs/DESIGN-v0.59.0-KNOWLEDGE-UNIVERSE-AND-SIMPLE-UX.md`](docs/DESIGN-v0.59.0-KNOWLEDGE-UNIVERSE-AND-SIMPLE-UX.md) · **Submission Kit:** [`cws-release/CWS_SUBMISSION_GUIDE.md`](cws-release/CWS_SUBMISSION_GUIDE.md) · **Live Privacy Policy:** [https://zebra-techdocs-practicum.vercel.app/privacy-policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)
