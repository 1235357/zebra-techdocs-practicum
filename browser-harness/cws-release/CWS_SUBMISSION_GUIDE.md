# Chrome Web Store (CWS) & Firefox MV3 Submission Kit — Zebra TechDocs Assistant (`v1.2.0`)

> **Active `v1.2.0` Release Packages (`v1.1.0 Published · v1.2.0` Update Ready):**
> - **Chrome Web Store Pure Archive (`--cws-pure`):** `browser-harness/cws-release/techdocs-research-harness-v1.2.0-cws.zip` (`61` entries, SHA-256 pinned in `browser-harness/cws-release/SHA256SUMS` and verified in CI)
> - **Firefox 140+ MV3 Archive (`--firefox`):** `browser-harness/cws-release/techdocs-research-harness-v1.2.0-firefox.zip` (`61` entries, `background.scripts`, `sidebar_action`, `browser_specific_settings.gecko`, `default_locale: "en"`, `__MSG_*__`)
> - **Local Unpacked / Temporary Add-on Guide:** [`../LOAD-UNPACKED.md`](../LOAD-UNPACKED.md)
> - **Extension Item ID:** `fkjggallnfglobmgnmcjhhpbabpcdnbp`
> - **Store Listing URL (`v1.1.0 Published` · `v1.2.0` ready to upload):** `https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp`
> - **Homepage URL:** `https://zebra-techdocs-practicum.vercel.app/`
> - **Support URL:** `https://zebra-techdocs-practicum.vercel.app/#agent-progress`
> - **Privacy Policy URL:** `https://zebra-techdocs-practicum.vercel.app/privacy-policy`

<!-- historical-cws-receipt:start -->
> **Historical v0.56.0 Submission Receipt (2026-12-07) — America/Chicago:**
> - **Status at Initial Submission:** `Pending review` (automatic publishing after review enabled; visibility: `Public`, `All regions`, `Free of charge`)
> - **Initial Submitted Package:** `techdocs-research-harness-v0.56.0-cws.zip` (`148.4 KB`, `35` files, SHA-256 `60fef84f75fc86a9fb5bdbb22749a2e7b7d3e15b316f2b6ca94b03b3b3aadf5b`)
> - **Note:** Submission does not establish review approval or public availability until Google completes review. Existing `Agent Continue` listings (`v3.0.22` and `v3.0.20`) were left untouched.
<!-- historical-cws-receipt:end -->

Everything below is pre-verified against Chrome Web Store Manifest V3 policies (Zero Remotely Hosted Code, zero-wildcard HTTPS-only `optional_host_permissions`, Zero Private IPs/Localhost, Zero Leading Trademark Impersonation, Exact Pixel Dimensions for Icons/Screenshots/Promos, and Limited Use Privacy Disclosures).

---

## Step 0 — Free Up Slot #2 on Your Developer Dashboard (`2/2 extension limit`)

Your account (`zye1235357@gmail.com`) currently shows `2/2 extension limit`, with both slots occupied by duplicate copies of `Agent Continue - Background Prompt Scheduler` (`v3.0.22` and `v3.0.20`):
1. Open the **older duplicate** `Agent Continue` (`v3.0.20`, Created Nov 1) in the Chrome Web Store Developer Dashboard.
2. Click the top-right **`...` (More)** menu -> **Unpublish** (keep your colleague's newer `Agent Continue` in Slot #1!).
3. Unpublishing frees **Slot #2 immediately** so **+ New item** becomes active.
4. Click **Package -> Upload new package** (or **+ New item**) and upload:
   `browser-harness/cws-release/techdocs-research-harness-v1.2.0-cws.zip`

---

## Step 1 — Public Privacy Policy URL (Already Live on Vercel!)

> **READY TO PASTE DIRECTLY:** Your standalone, zero-secret Privacy Policy is deployed live over HTTPS on your production Vercel site (`HTTP 200`, zero auth required for Google's Chrome Web Store crawler):
> - **Primary Privacy Policy URL:** `https://zebra-techdocs-practicum.vercel.app/privacy-policy`
> - **Direct Asset Mirror:** `https://zebra-techdocs-practicum.vercel.app/document-reader/privacy-policy.html`
>
> *(Do NOT use a URL inside your private GitHub repository, which would return HTTP 404 to Google's crawler.)*

---

## Step 2 — Store Listing Tab (Copy-Paste Ready)

- **Title (auto-populated from `manifest.json`):**
  `Zebra TechDocs Assistant`
- **Summary (auto-populated from `manifest.json`):**
  `Get official Zebra TechDocs answers, explore a live 3D Knowledge Map, and spot docs that need clearer wording locally in your browser.`
- **Category:** `Developer Tools`
- **Language:** `English (United States)`
- **Detailed Description (Copy-Paste):**

```text
Independent research and documentation-auditing Chrome extension for evaluating public technical documentation (such as Enterprise Mobile Computing TechDocs and public developer forum questions). Not affiliated with, endorsed by, or sponsored by Zebra Technologies Corporation or any AI model provider.

WHAT IT DOES
TechDocs Research Harness turns Chrome's Side Panel (or a full browser tab) into a zero-database, 9-role multi-agent research workbench:

1. Local-First Browser Storage + 100% Offline 10-Rule Guide Check
   - Stores all captured documentation snapshots, version audits, run checkpoints, and human review notes locally in Chrome IndexedDB (no user accounts, no external database, no analytics/telemetry).
   - Run 10 deterministic documentation quality checks completely offline on any Zebra TechDocs page ($0, zero network AI calls).

2. Autonomous Version-Audited TechDocs Scout
   - Automatically discovers matching-edition official technical documentation pages from public forum questions, or captures pages directly from open tabs you inspect.
   - Enforces strict URL-vs-content version agreement: pages with mismatched or ambiguous version labels are quarantined from answer evidence.

3. Multi-Agent Swarm Pipeline with Stateless Cold Verification
   - Scout -> 10-Rule Linter -> Grounded Case Workers -> Independent Blind Verifier -> Pattern Analyst -> Writer.
   - Verifies every surviving claim verbatim against SHA-256-hashed source HTML with an interactive Exact Source Quote Provenance Inspector.
   - Refuses to manufacture cross-case patterns when existing docs already suffice or when version/patch applicability is unverified.

4. Built-in Step-5 Demo HTTPS Relay + Optional Bring Your Own API Key (BYOK)
   - Works out of the box via a stateless HTTPS demo relay (`https://zebra-step5-relay.vercel.app/v1` -> StepFun `step-5` at `https://co.air-outer.com/v1`) when you explicitly check the public-data consent box and run an AI query/audit (zero API key stored in the extension, zero prompt database).
   - Switch anytime to Offline Only ($0) or your own personal API key for Google Gemini (`generativelanguage.googleapis.com`), OpenAI (`api.openai.com`), or StepFun (`co.air-outer.com`), kept strictly in volatile `chrome.storage.session` memory and cleared on browser close.
   - Includes automatic client-side PII redaction before sending public excerpts to any AI endpoint.

5. Client-Ready Exports (No Mandatory ZIP Packaging)
   - Download Executive Markdown Reports (.md), Consolidated Patch Bundle (.md), 14-Column Matrix CSV (.csv), 3-Sheet Native Excel Workbooks (.xlsx with section anchor hyperlinks, Live Status, and Edit Tier), Real 2-Page Print/PDF Executive Brief, and full Audit JSON (.json).
   - Display themes use English-only labels everywhere (including public `docs/extension.html`): **Sunlit Paper 2.0**, **Forest Ink**, and **Midnight Ink**.
```

### Graphic Assets to Upload (All in `browser-harness/cws-release/store-assets/`)
- **Store Icon (`128×128` PNG):** `icon-128.png`
- **Screenshots (`1280×800` 24-bit RGB PNG, upload all 5):**
  1. `screenshot-1-console-topology-1280x800.png`
  2. `screenshot-2-zero-url-scout-1280x800.png`
  3. `screenshot-3-analytics-charts-1280x800.png`
  4. `screenshot-4-outcome-b-cases-1280x800.png`
  5. `screenshot-5-quote-provenance-1280x800.png`
- **Small Promo Tile (`440×280` 24-bit RGB PNG):** `promo-small-440x280.png`
- **Marquee Promo Tile (`1400×560` 24-bit RGB PNG):** `promo-marquee-1400x560.png`

---

## Step 3 — Privacy Practices Tab (Exact Justifications for CWS Reviewers)

- **Single Purpose Description:**
  `A browser-local multi-agent technical documentation auditing console that evaluates public developer forum questions against exact-edition official technical documentation, verifies verbatim citations, and exports structured documentation findings.`

- **Permission Justifications:**
  - **`activeTab`**: `Used strictly when the user clicks "Capture Forum Tab", "Discover Links", or "Capture TechDocs Tab" to read the public HTML of a documentation or developer forum tab the user explicitly opened.`
  - **`scripting`**: `Executes a read-only DOM extraction function on the user-opened public documentation or forum tab (only upon explicit button click) to extract the author's initial forum post or official TechDocs HTML without mutating the page.`
  - **`storage`**: `Stores non-sensitive LLM endpoint preferences in chrome.storage.local and stores optional user-supplied API keys strictly in volatile RAM-only chrome.storage.session (cleared when the browser closes).`
  - **`sidePanel`**: `Displays the multi-agent research console inside Chrome's built-in Side Panel alongside documentation or forum tabs.`
  - **`alarms`**: `Schedules a lightweight local watchdog alarm during an active multi-agent audit so the extension toolbar badge updates accurately if a browser service worker suspends and restarts (zero notifications permission, zero background network calls).`
  - **Host Permissions (`optional_host_permissions` only — zero install-time host permissions, zero wildcards)**: `Dynamically requested at runtime via chrome.permissions.request() only when the user initiates fetching public TechDocs (techdocs.zebra.com), capturing public developer forum topics (developer.zebra.com), or connecting an external HTTPS LLM API (zebra-step5-relay.vercel.app built-in stateless Step-5 demo relay forwarding to StepFun co.air-outer.com, direct StepFun co.air-outer.com, Google Gemini generativelanguage.googleapis.com, or OpenAI api.openai.com).`

- **Are you using remote code?**
  **`No, I am not using remote code.`** *(100% self-contained ES modules inside the zip, strict MV3 CSP `script-src 'self'`, zero `eval`, zero remote scripts.)*

- **Data Usage Disclosures:**
  - Check **`Website content`** ONLY (public technical documentation and public forum first-post text processed locally when explicitly captured/submitted by the user, and sent after client-side PII redaction and explicit public-data consent to either the built-in stateless Step-5 HTTPS relay `zebra-step5-relay.vercel.app` -> StepFun `co.air-outer.com` or the user's own configured Gemini/OpenAI/StepFun HTTPS API).
  - Do **NOT** check personally identifiable info, health, financial, authentication info, browsing history, location, or user activity (the publisher stores **zero** user data or prompt databases; optional BYOK API keys stay locally in Chrome session memory and go directly from user -> user's chosen LLM provider).
  - Check all 3 **Limited Use Policy certifications** (Do not sell/transfer outside approved use cases, do not use for unrelated purposes, do not use for creditworthiness/lending).

- **Reviewer Testing Instructions (Optional Notes to Reviewer — Highly Recommended!):**
  ```text
  1. Click the toolbar icon to open Zebra TechDocs Assistant's Quick Launcher Popup (then click "Open Side Panel" or "↗ Full Tab").
  2. Switch to "Audit Forum Posts" and click "Run 10-Post Zebra Sample Study" or "Auto-Discover Sample (4 Posts)" to populate bundled public developer forum examples locally in browser storage, or use "Answer One Question" with any sample question.
  3. Open "Settings" -> "AI Model Connection", select Google Gemini or OpenAI, paste any valid API key (stored in memory only via chrome.storage.session), click "Test Connection", return to "Ask & Audit", check the public-data confirmation box, and click "Start Audit ->".
  4. Explore the interactive 3D Knowledge Map in "Knowledge Map", copy verified replies and inspect word-for-word source quotes in "Report & Replies", and export HTML, Markdown, CSV, Excel, or JSON locally. No external account or backend server is required.
  ```

---

## Step 4 — Distribution Tab (Visibility Recommendation)

- **Recommended for Zebra Client Delivery:** **`Unlisted`**
  - Anyone with your official Chrome Web Store URL (`https://chromewebstore.google.com/detail/...`) — including Raj and Catherine at Zebra — can install directly inside Chrome with **1 click** (zero `.zip` blocked by corporate email/Teams, zero Developer Mode required!), while keeping the listing focused cleanly on stakeholders.
- **Alternative:** **`Public`** if you want it publicly searchable in Chrome Web Store. *(Both `Unlisted` and `Public` go through the exact same Google review process and both use 1 of your 2 extension slots.)*
