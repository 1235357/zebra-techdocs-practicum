<div align="center">

<img src="extension/icons/icon-128.png" alt="Zebra TechDocs Assistant Icon" width="84" height="84" />

# Zebra TechDocs Assistant (`v1.2.0`)

<p>
  <img src="https://img.shields.io/badge/Chrome_%2B_Firefox-Manifest_V3-0284C7?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome & Firefox MV3" />
  <img src="https://img.shields.io/badge/3D_Knowledge_Map-Zero_Dependencies-047857?style=flat-square" alt="3D Knowledge Map Zero Dependencies" />
  <img src="https://img.shields.io/badge/CWS_Item-fkjggallnfglobmgnmcjhhpbabpcdnbp-0F766E?style=flat-square" alt="CWS Item ID" />
  <img src="https://img.shields.io/badge/Release-v1.2.0_Parity_Verified-155E4A?style=flat-square" alt="v1.2.0 Parity Verified" />
  <img src="https://img.shields.io/badge/Database_Cost-%240%2Fmonth-334155?style=flat-square" alt="$0/month DB Cost" />
</p>

<p>
  <strong>Zero-build, zero-external-database Chrome &amp; Firefox extension</strong> for getting official Zebra TechDocs answers, exploring a live interactive 3D Knowledge Map, and spotting documentation pages that need clearer wording locally in your browser.
</p>

</div>

---

## 1. Quick Start

### Option A · Install via Chrome Web Store or Deterministic Store Packages (`v1.2.0`)
- **Listing:** [`https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp`](https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp)
- **Deterministic Chrome Web Store Package (`--cws-pure`):** [`cws-release/techdocs-research-harness-v1.2.0-cws.zip`](cws-release/techdocs-research-harness-v1.2.0-cws.zip) (verified by [`cws-release/SHA256SUMS`](cws-release/SHA256SUMS))
- **Deterministic Firefox 140+ MV3 Package (`--firefox`):** [`cws-release/techdocs-research-harness-v1.2.0-firefox.zip`](cws-release/techdocs-research-harness-v1.2.0-firefox.zip)

### Option B · Load Unpacked Locally (Chrome `v120+` &amp; Firefox `140+`)
See the step-by-step **[`LOAD-UNPACKED.md`](LOAD-UNPACKED.md)** guide for developer unpacked, CWS Pure unpacked, and Firefox `about:debugging` loading.
1. Click the toolbar icon (or press **`Alt+Shift+Y`**) to open the **Quick Launcher Popup** (then **Open Side Panel** or **↗ Full Tab**), or press **`Alt+Shift+H`** to open a **Full Browser Tab** directly.
2. Open **Settings** to paste your **Google Gemini** or **OpenAI** API key (stored in temporary browser memory only) and click **Test Connection**.
3. Switch across the 5 plain-English views below!

---

## 2. Five Plain-English Views

| View | What You Can Do |
|---|---|
| **1. `Ask & Audit`** | Follow the `1 → 2 → 3` setup strip, explore the built-in **6-case verified Zebra sample study** or **`Preview 20-Case Team Audit`** immediately on first launch, run the zero-key **`Quick Guide Check (No Key)`** (`10` deterministic checks, incl. unresolved Git merge-conflict markers, inline `<script>` breaks, and broken internal anchors), choose **Answer One Question**, or **Audit Forum Posts** (visible URL box + client-side `.csv`/`.txt` dropzone, up to 100 cases in waves). |
| **2. `Swarm`** | Follow a calm plain-English **Conversation** alongside **Overview** (`Live Progress Universe`, 4 semantic threads, `Snapshot:` diff reel), **Board** (`Simple View` / `Developer Log`), **Members** (chat-bubble drawer, `Automated Check` vs AI agents), and **Graph** (default **Knowledge Universe** constellation + `Agent Network` toggle), linked directly to `Report & Replies`. |
| **3. `Knowledge Map`** | Explore the interactive orbital Knowledge Map (`All Orbits`, `Suggested Fixes`, `Ready Answers`, `Official Guides`, `Patterns`) with **Quick-Jump Item** dropdown (`#select-uni-jump`), inline **Before / After wording diff** (`#uni-node-diff`), copyable replies, and direct links to official guides or report cards. |
| **4. `Report & Replies`** | Scan **60s Executive Brief**, **Top Recurring Writing Rules** (with `Filter Cases` & `Inspect on Map`), **Developer vs. Official Vocabulary** checks, **Blocking / Clarity** wording diffs with inline **`Edit wording`** (`Save Edit` / `Revert to AI Draft`) + consolidated patch bundle `.md`, separate **Needs Device Info** vs **Timed Out / Retry Needed**, 14-column CSV/Excel, and a real 2-page **Print / Save PDF Brief**. |
| **5. `Settings`** | Start offline with **No AI Key (Quick Guide Check)**, configure **Google Gemini** or **OpenAI**, or expand **`Custom HTTPS Model Settings`** (called **`Academic / Custom Server URL`** in the developer unpacked build) to set a custom endpoint and run **`Run Endpoint Diagnostics`**; pick **Auto / Light / Dark** in the toolbar popup, or switch **Sunlit Paper 2.0**, **Forest Ink**, or **Midnight Ink**, `A−/A/A+`, Density, and Reset Layout from the Studio topbar **`Display ▾`** menu. |

---

## 3. Build, Package & Test

```bash
# Run all core, 3D Knowledge Map, Studio UI, Zero-Jargon, and CWS/Firefox compliance tests
node --test browser-harness/tests/*.test.mjs

# Verify repository-wide v1.2.0 version parity
python browser-harness/scripts/check_version_parity.py --expected 1.2.0

# Build & validate byte-deterministic zero-wildcard 61-entry CWS Pure ZIP + SHA256SUMS
python browser-harness/scripts/build_cws_release.py --cws-pure

# Build & validate byte-deterministic 61-entry Firefox 140+ MV3 ZIP (preserves SHA256SUMS)
python browser-harness/scripts/build_cws_release.py --firefox

# Regenerate plain-English v1.2.0 icons, promo tiles & 5x 1280x800 RGB store screenshots
python browser-harness/scripts/build_cws_release.py --store-assets-only
```

---

## 4. Client Usage Cost, Privacy & Architecture Details

- **Database & Backend Server Cost:** **$0 / month** — 100% browser-local storage (zero PostgreSQL, SQLite, vector DB, or backend server).
- **AI Model Cost:** **~$0.01–$0.06** per 10-question batch on Google Gemini / OpenAI flash/mini endpoints (`$0` API fee on enterprise self-hosted endpoints).
- **RAM-Only Key Safety & Privacy:** Optional API keys stay strictly in temporary session memory (wiped on browser close, never persisted to exports); emails, IPs, MACs, phone numbers, Bearer tokens, and XML passwords are redacted locally before outbound model requests.
- **Local Loading Guide:** [`LOAD-UNPACKED.md`](LOAD-UNPACKED.md) · **Prior Design Spec:** [`docs/DESIGN-v0.65.0-UNBOXED-REAL-PATTERNS.md`](docs/DESIGN-v0.65.0-UNBOXED-REAL-PATTERNS.md) · **Submission Kit:** [`cws-release/CWS_SUBMISSION_GUIDE.md`](cws-release/CWS_SUBMISSION_GUIDE.md) · **Live Privacy Policy:** [https://zebra-techdocs-practicum.vercel.app/privacy-policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)
