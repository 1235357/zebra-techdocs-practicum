# Chrome Web Store (CWS) Submission Kit & Receipt — TechDocs Research Harness (`v0.56.0`)

> **Submission Receipt (December 7, 2026 — America/Chicago):**
> - **Status:** `Pending review` (automatic publishing after review enabled; visibility: `Public`, `All regions`, `Free of charge`)
> - **Extension Item ID:** `fkjggallnfglobmgnmcjhhpbabpcdnbp`
> - **Store Listing URL (active upon Google approval):** `https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp`
> - **Submitted Package:** `techdocs-research-harness-v0.56.0-cws.zip` (`148.4 KB`, `35` files, SHA-256 `60fef84f75fc86a9fb5bdbb22749a2e7b7d3e15b316f2b6ca94b03b3b3aadf5b`)
> - **Homepage URL:** `https://zebra-techdocs-practicum.vercel.app/`
> - **Support URL:** `https://zebra-techdocs-practicum.vercel.app/#agent-progress`
> - **Privacy Policy URL:** `https://zebra-techdocs-practicum.vercel.app/privacy-policy`
> - **Note:** Submission does not establish review approval or public availability until Google completes review. Existing `Agent Continue` listings (`v3.0.22` and `v3.0.20`) were left untouched.

> **December 10 repository verification (not a replacement submission receipt):** The current tracked `techdocs-research-harness-v0.56.0-cws.zip` (152,254 bytes) and `SHA256SUMS` agree on `0ed0c035bc8d5d121b82c2dba104f3d5773bdf97aafbb3536653574a3e683cd5`, which differs from the historical reported upload digest above. This establishes a record discrepancy, not which bytes Google received. Do not modify the frozen archive, resubmit, or claim that the current archive is the uploaded package until an authorized maintainer reconciles the actual submission artifact. The historical record is preserved below.

The original submission checklist below recorded checks against Chrome Web Store Manifest V3 policies (Zero Remotely Hosted Code, zero-wildcard HTTPS-only `optional_host_permissions`, Zero Private IPs/Localhost, Zero Leading Trademark Impersonation, Exact Pixel Dimensions for Icons/Screenshots/Promos, and Limited Use Privacy Disclosures).

---

## Step 0 — Free Up Slot #2 on Your Developer Dashboard (`2/2 extension limit`)

Your account (`zye1235357@gmail.com`) currently shows `2/2 extension limit`, with both slots occupied by duplicate copies of `Agent Continue - Background Prompt Scheduler` (`v3.0.22` and `v3.0.20`):
1. Open the **older duplicate** `Agent Continue` (`v3.0.20`, Created Nov 1) in the Chrome Web Store Developer Dashboard.
2. Click the top-right **`...` (More)** menu -> **Unpublish** (keep your colleague's newer `Agent Continue` in Slot #1!).
3. Unpublishing frees **Slot #2 immediately** so **+ New item** becomes active.
4. Click **+ New item** and upload:
   `browser-harness/cws-release/techdocs-research-harness-v0.56.0-cws.zip`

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
  `TechDocs Research Harness · Multi-Agent Audit`
- **Summary (120 chars, auto-populated from `manifest.json`):**
  `Browser-native 9-role multi-agent research console for version-audited technical docs and public developer forum analysis.`
- **Category:** `Developer Tools`
- **Language:** `English (United States)`
- **Detailed Description (Copy-Paste):**

```text
Independent research and documentation-auditing Chrome extension for evaluating public technical documentation (such as Enterprise Mobile Computing TechDocs and public developer forum questions). Not affiliated with, endorsed by, or sponsored by Zebra Technologies Corporation or any AI model provider.

WHAT IT DOES
TechDocs Research Harness turns Chrome's Side Panel (or a full browser tab) into a zero-database, 9-role multi-agent research workbench:

1. Zero-Database Browser Architecture ($0 Server Cost)
   - Stores all captured documentation snapshots, version audits, run checkpoints, and human review notes locally in Chrome IndexedDB.
   - Zero backend servers, zero vector databases, and zero external telemetry.

2. Autonomous Version-Audited TechDocs Scout
   - Automatically discovers matching-edition official technical documentation pages from public forum questions, or captures pages directly from open tabs you inspect.
   - Enforces strict URL-vs-content version agreement: pages with mismatched or ambiguous version labels are quarantined from answer evidence.

3. 9-Role Multi-Agent Pipeline with Stateless Cold Verification
   - Planner -> Collector -> TechDocs Scout -> Retriever -> Analyst -> Stateless Goldfish Reviewer -> Quality Gate -> Pattern Analyst -> Writer.
   - Separates Pre-Post Documentation Findability (Outcome A) from Post-Post Grounded AI Reply Drafting (Outcome B).
   - Verifies every surviving claim verbatim against SHA-256-hashed source HTML with an interactive Exact Source Quote Provenance Inspector.
   - Refuses to manufacture cross-case patterns when existing docs already suffice (Negative Controls) or when version/patch applicability is unverified.

4. Bring Your Own API Key (BYOK — RAM-Only Security)
   - Supports Google Gemini OpenAI-compatible HTTPS API, OpenAI HTTPS API, and authorized enterprise HTTPS endpoints.
   - Optional API keys are kept strictly in volatile chrome.storage.session memory, never written to IndexedDB or exported files, and cleared on browser close.
   - Includes automatic client-side PII redaction before sending public excerpts to your chosen LLM endpoint.

5. Client-Ready Exports (No Mandatory ZIP Packaging)
   - Download Executive Markdown Reports (.md), 12-Column Matrix CSV (.csv), 3-Sheet Native Excel Workbooks (.xlsx with section anchor hyperlinks), and full Audit JSON (.json).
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
  - **Host Permissions (`optional_host_permissions` only — zero install-time host permissions, zero wildcards)**: `Dynamically requested at runtime via chrome.permissions.request() only when the user initiates fetching public TechDocs (techdocs.zebra.com), capturing public developer forum topics (developer.zebra.com), or connecting their chosen HTTPS LLM API (generativelanguage.googleapis.com or api.openai.com).`

- **Are you using remote code?**
  **`No, I am not using remote code.`** *(100% self-contained ES modules inside the zip, strict MV3 CSP `script-src 'self'`, zero `eval`, zero remote scripts.)*

- **Data Usage Disclosures:**
  - Check **`Website content`** ONLY (public technical documentation and public forum first-post text processed locally when explicitly captured/submitted by the user, and sent to the user's own configured LLM API only after explicit consent).
  - Do **NOT** check personally identifiable info, health, financial, authentication info, browsing history, location, or user activity (the publisher collects **zero** user data; optional BYOK API keys stay locally in Chrome session memory and go directly from user -> user's chosen LLM provider).
  - Check all 3 **Limited Use Policy certifications** (Do not sell/transfer outside approved use cases, do not use for unrelated purposes, do not use for creditworthiness/lending).

- **Reviewer Testing Instructions (Optional Notes to Reviewer — Highly Recommended!):**
  ```text
  1. Click the toolbar icon to open the Side Panel console (or click "Open Full Tab").
  2. Click "Load 10-Case EMC Corpus" or "Zero-URL Scout (4 Cases)" to populate bundled public developer forum examples locally in IndexedDB.
  3. To run the full 9-role LLM workflow, select Google Gemini API or OpenAI API, paste any valid API key (stored RAM-only in chrome.storage.session), click "Probe /v1/models", check the public-data consent box, and click "Launch 9-Role Multi-Agent Research".
  4. All runs persist locally in IndexedDB with Pause/Resume, interactive SVG stage inspection, Exact Source Quote Provenance Inspector highlighting, and local Markdown/CSV/XLSX/JSON exports. No external account or backend server is required.
  ```

---

## Step 4 — Distribution Tab (Visibility Recommendation)

- **Recommended for Zebra Client Delivery:** **`Unlisted`**
  - Anyone with your official Chrome Web Store URL (`https://chromewebstore.google.com/detail/...`) — including Raj and Catherine at Zebra — can install directly inside Chrome with **1 click** (zero `.zip` blocked by corporate email/Teams, zero Developer Mode required!), while keeping the listing focused cleanly on stakeholders.
- **Alternative:** **`Public`** if you want it publicly searchable in Chrome Web Store. *(Both `Unlisted` and `Public` go through the exact same Google review process and both use 1 of your 2 extension slots.)*
