# Privacy Policy — Zebra TechDocs Assistant (`v1.2.2`)

**Effective Date:** December 28, 2026  
**Release Status:** `v1.2.0 Published · v1.2.1 in review · v1.2.2 on GitHub Release` (Chrome Web Store & Firefox MV3)  
**Publisher:** Independent Research Tool (`zye1235357@gmail.com`)  
**Non-Affiliation Notice:** Zebra TechDocs Assistant is an independent academic and technical documentation auditing tool. It is not affiliated with, endorsed by, or sponsored by Zebra Technologies Corporation, StepFun, Google, or OpenAI.

---

## 1. Overview & Local-First Architecture

**Zebra TechDocs Assistant** stores all workspace history, captured public TechDocs snapshots, version audits, and run checkpoints locally inside your browser (`IndexedDB` and `chrome.storage`). The publisher operates **no user accounts, no analytics servers, no telemetry trackers, and no external databases**.

- **100% Offline Mode (10-Rule Instant Guide Check & Local Swarm):** Runs completely offline in your browser with zero network transmission to any AI endpoint.
- **Built-in Step-5 Demo HTTPS Relay (Optional / User-Initiated AI Queries):** To let first-time users test AI-assisted Q&A without pasting an API key, the extension includes a pre-configured stateless HTTPS relay at `https://zebra-step5-relay.vercel.app/v1` operated by the publisher, which forwards only explicitly authorized public Zebra questions and client-side PII-redacted TechDocs excerpts to upstream **StepFun `step-5`** (`https://co.air-outer.com/v1`). No prompt or response database is maintained by the relay.

---

## 2. Data Processed & Stored Locally

When you explicitly initiate a check, capture, fetch, or research run, the extension processes only the public content you submit or authorize:
- **Public Technical Documentation Pages** (`https://techdocs.zebra.com/*`): Stored locally in your browser's `IndexedDB` (`OfficialDocumentStore` and `VersionAuditStore`) with SHA-256 content digests for verbatim quote verification.
- **Public Developer Forum First Posts** (`https://developer.zebra.com/*`): Only the original author's question post is extracted and stored locally in `IndexedDB` (`ForumAuthorStore`); community reply threads are excluded.
- **Research Runs & Human Adjudication Notes**: Stored locally in `IndexedDB` (`HarnessRunStore`) so runs can be paused, resumed, exported (`.md`, `.csv`, `.xlsx`, `.json`), or backed up locally.
- **AI Provider Preferences**: Stored locally in `chrome.storage.local` (selected preset, HTTPS base URL, and model identifier only).
- **Optional Personal API Key (BYOK)**: If you choose Google Gemini (`generativelanguage.googleapis.com`), OpenAI (`api.openai.com`), or StepFun (`co.air-outer.com`) with your own key, it is stored **strictly in volatile browser memory (`chrome.storage.session`)**, transmitted only over HTTPS directly from your browser to the provider you selected, never written to `IndexedDB` or exported files, and automatically cleared when your browser session closes.

---

## 3. Third-Party AI Providers & Built-in Step-5 Relay (User-Initiated Only)

No question or documentation excerpt is transmitted to any external AI endpoint unless you explicitly check the public-data confirmation box and launch an AI query or Swarm audit (or test connectivity in Settings):
1. **Built-in Step-5 Demo Relay (Default AI Preset):** Sends only your public Zebra question and redacted public TechDocs excerpts over HTTPS to `https://zebra-step5-relay.vercel.app/v1`, which statelessly proxies the inference call to **StepFun `step-5`** (`https://co.air-outer.com/v1`). No API key is stored in the extension.
2. **Bring Your Own Key (Optional):** You may switch anytime in Settings to **Offline Only (10-Rule Quick Guide Check)** or your own personal API key for **Google Gemini** (`https://generativelanguage.googleapis.com/v1beta/openai`), **OpenAI** (`https://api.openai.com/v1`), or **StepFun** (`https://co.air-outer.com/v1`).

Before any text leaves your browser for an AI request, the extension applies automatic client-side redaction for common PII patterns (email addresses, IPv4 addresses, MAC addresses, phone numbers, API/Bearer tokens, and XML passphrase/password fields).

---

## 4. Chrome Permissions & Limited Use Compliance

- `activeTab` & `scripting`: Used **only** when you explicitly click a tab capture or guide-check button to read public HTML from an open documentation or forum tab.
- `storage`: Persists non-sensitive preferences (`chrome.storage.local`) and RAM-only optional session API keys (`chrome.storage.session`).
- `sidePanel`: Renders the assistant workspace inside Chrome's native Side Panel.
- `alarms`: Schedules a lightweight local watchdog alarm (`SWARM_WATCHDOG_ALARM`) while an audit is active to keep the toolbar badge synchronized across Manifest V3 service-worker sleep/wake cycles (zero background data collection or external network calls).
- `optional_host_permissions`: Zero install-time host permissions and zero wildcards. Strictly scoped to 6 HTTPS origins: `https://techdocs.zebra.com/*`, `https://developer.zebra.com/*`, `https://zebra-step5-relay.vercel.app/*`, `https://co.air-outer.com/*`, `https://generativelanguage.googleapis.com/*`, and `https://api.openai.com/*`.

We strictly comply with the **Chrome Web Store User Data Policy**, including the **Limited Use** requirements:
- We **never** sell, rent, or transfer user data to third parties or data brokers.
- We **never** use browsing data for advertising, profiling, creditworthiness, or unrelated AI model training.
- We **never** collect browsing history outside the exact tabs or URLs you explicitly submit.

---

## 5. Data Deletion & User Control

All workspace records live exclusively in your local browser profile. You can switch to **Offline Only** at any time, export or clear local cache in Settings, or uninstall the extension to permanently remove all local `IndexedDB` and `chrome.storage` records.

---

## 6. Contact

For privacy questions or support regarding Zebra TechDocs Assistant, contact: `zye1235357@gmail.com`.
