<div align="center">

<img src="extension/icons/icon-128.png" alt="Zebra TechDocs Assistant Icon" width="84" height="84" />

# Zebra TechDocs Assistant (`v0.60.0`)

<p>
  <img src="https://img.shields.io/badge/Chrome_%2B_Firefox-Manifest_V3-0284C7?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome & Firefox MV3" />
  <img src="https://img.shields.io/badge/3D_Knowledge_Map-Zero_Dependencies-047857?style=flat-square" alt="3D Knowledge Map Zero Dependencies" />
  <img src="https://img.shields.io/badge/CWS_Item-fkjggallnfglobmgnmcjhhpbabpcdnbp-0F766E?style=flat-square" alt="CWS Item ID" />
  <img src="https://img.shields.io/badge/Release-v0.60.0_Parity_Verified-16A34A?style=flat-square" alt="v0.60.0 Parity Verified" />
  <img src="https://img.shields.io/badge/Database_Cost-%240%2Fmonth-334155?style=flat-square" alt="$0/month DB Cost" />
</p>

<p>
  <strong>Zero-build, zero-external-database Chrome &amp; Firefox extension</strong> for getting official Zebra TechDocs answers, exploring a live interactive 3D Knowledge Map, and spotting documentation pages that need clearer wording locally in your browser.
</p>

</div>

---

## 1. Quick Start

### Option A · Install via Chrome Web Store or Deterministic Store Packages (`v0.60.0`)
- **Listing:** [`https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp`](https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp)
- **Deterministic Chrome Web Store Package (`--cws-pure`):** [`cws-release/techdocs-research-harness-v0.60.0-cws.zip`](cws-release/techdocs-research-harness-v0.60.0-cws.zip) (verified by [`cws-release/SHA256SUMS`](cws-release/SHA256SUMS))
- **Deterministic Firefox 140+ MV3 Package (`--firefox`):** [`cws-release/techdocs-research-harness-v0.60.0-firefox.zip`](cws-release/techdocs-research-harness-v0.60.0-firefox.zip)

### Option B · Load Unpacked Locally (Chrome `v120+` &amp; Firefox `140+`)
See the step-by-step **[`LOAD-UNPACKED.md`](LOAD-UNPACKED.md)** guide for developer unpacked, CWS Pure unpacked, and Firefox `about:debugging` loading.
1. Click the toolbar icon (or press **`Alt+Shift+Y`**) to open the **Responsive Side Panel (`360px`/`380px`, `0 px` horizontal overflow)**, or click **`↗ Full View`** in the top bar (or press **`Alt+Shift+H`**) to open a **Full Browser Tab**.
2. Open **Settings** to paste your **Google Gemini** or **OpenAI** API key (stored in temporary browser memory only) and click **Test Connection**.
3. Switch across the 4 plain-English views below!

---

## 2. Four Plain-English Views

| View | What You Can Do |
|---|---|
| **1. `Ask & Audit`** | Explore the built-in **6-case verified Zebra sample study** immediately on first launch, run the zero-key **`Quick Guide Check (No Key)`** (`doc-linter.mjs`, 4 instant writer rules on an open guide or built-in sample), choose **Answer One Question**, or **Audit Forum Posts**. Public-source consent sits cleanly above submit buttons, with live 5-step progress and mini 3D Knowledge Map. |
| **2. `Knowledge Map`** | Explore the curved 3D orbital Knowledge Map (`All Orbits`, `Suggested Fixes`, `Ready Answers`, `Official Guides`, `Patterns`) with glowing constellation arcs, Keplerian comet, **Quick-Jump Item** dropdown (`#select-uni-jump`), inline **Before / After wording diff** (`#uni-node-diff`), copyable replies, and direct links to official guides or report cards. |
| **3. `Report & Replies`** | Read the 3-part Executive Takeaways, 60-Second Summary, Sunlit Paper 2.0 charts, Recurring Writing Patterns table, and case cards with one-click **Copy Reply**, green **"Leave current TechDocs page unchanged"** badges, side-by-side diffs, grouped verified source quotes (top 3 + expandable remainder), and HTML / Markdown / CSV / Excel / JSON exports. |
| **4. `Settings`** | Configure **AI Model Connection** (Google Gemini, OpenAI, or custom endpoint), choose **Appearance** (Sunlit Paper 2.0 Light / Midnight Ink 2.0 Dark × Klein Blue / Safety Orange / Citron Lime / Bauhaus Yellow, all WCAG 2.1 AA verified), manage **Local Storage & Backup**, or expand **Advanced verification safeguards & activity log** when inspecting diagnostics. |

---

## 3. Build, Package & Test

```bash
# Run all core, 3D Knowledge Map, Studio UI, Zero-Jargon, and CWS/Firefox compliance tests
node --test browser-harness/tests/*.test.mjs

# Verify repository-wide v0.60.0 version parity
python browser-harness/scripts/check_version_parity.py --expected 0.60.0

# Build & validate byte-deterministic zero-wildcard CWS Pure ZIP + SHA256SUMS
python browser-harness/scripts/build_cws_release.py --cws-pure

# Build & validate byte-deterministic Firefox 140+ MV3 ZIP (preserves SHA256SUMS)
python browser-harness/scripts/build_cws_release.py --firefox

# Regenerate plain-English v0.60.0 promo tiles & 5x 1280x800 RGB store screenshots
python browser-harness/scripts/build_cws_release.py --store-assets-only
```

---

## 4. Client Usage Cost, Privacy & Architecture Details

- **Database & Backend Server Cost:** **$0 / month** — 100% browser-local storage (zero PostgreSQL, SQLite, vector DB, or backend server).
- **AI Model Cost:** **~$0.01–$0.06** per 10-question batch on Google Gemini / OpenAI flash/mini endpoints (`$0` API fee on enterprise self-hosted endpoints).
- **RAM-Only Key Safety & Privacy:** Optional API keys stay strictly in temporary session memory (wiped on browser close, never persisted to exports); emails, IPs, MACs, phone numbers, Bearer tokens, and XML passwords are redacted locally before outbound model requests.
- **Local Loading Guide:** [`LOAD-UNPACKED.md`](LOAD-UNPACKED.md) · **Full Design Spec (`v0.60.0`):** [`docs/DESIGN-v0.60.0-SUNLIT-OBSERVATORY-AND-CLIENT-SHOWCASE.md`](docs/DESIGN-v0.60.0-SUNLIT-OBSERVATORY-AND-CLIENT-SHOWCASE.md) · **Submission Kit:** [`cws-release/CWS_SUBMISSION_GUIDE.md`](cws-release/CWS_SUBMISSION_GUIDE.md) · **Live Privacy Policy:** [https://zebra-techdocs-practicum.vercel.app/privacy-policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)
