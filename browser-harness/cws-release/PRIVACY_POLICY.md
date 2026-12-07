# Privacy Policy — TechDocs Research Harness · Multi-Agent Audit

**Effective Date:** December 7, 2026  
**Publisher:** Independent Research Tool (`zye1235357@gmail.com`)  
**Non-Affiliation Notice:** This extension is an independent academic and technical documentation auditing tool. It is not affiliated with, endorsed by, or sponsored by Zebra Technologies Corporation or any third-party AI provider.

---

## 1. Overview & Zero-Backend Architecture

**TechDocs Research Harness · Multi-Agent Audit** runs 100% locally inside your Google Chrome browser using browser-native `IndexedDB` and `chrome.storage`. The publisher operates **no backend servers, no analytics servers, no telemetry endpoints, and no external databases**.

---

## 2. Data Processed & Stored Locally

When you explicitly initiate a capture, fetch, or research run, the extension processes only the public web pages you authorize:
- **Public Technical Documentation Pages** (`https://techdocs.zebra.com/*`): Stored locally in your browser's `IndexedDB` (`OfficialDocumentStore` and `VersionAuditStore`) with SHA-256 content digests for verbatim quote verification.
- **Public Developer Forum First Posts** (`https://developer.zebra.com/*`): Only the original author's question post is extracted and stored locally in `IndexedDB` (`ForumAuthorStore`); community reply threads are excluded.
- **Research Runs & Human Adjudication Notes**: Stored locally in `IndexedDB` (`HarnessRunStore`) so runs can be paused, resumed, exported (`.md`, `.csv`, `.xlsx`, `.json`), or backed up locally.
- **User-Configured LLM Endpoint Settings**: Stored locally in `chrome.storage.local` (URL and model identifier only).
- **Optional User API Key (BYOK)**: If you supply a Google Gemini, OpenAI, or Enterprise HTTPS API key, it is stored **strictly in memory (`chrome.storage.session`)**, transmitted only over HTTPS directly from your browser to the provider you selected, never written to `IndexedDB` or exported files, and automatically cleared when your browser session closes.

---

## 3. Third-Party Model Providers (User-Initiated Only)

No data leaves your browser unless you:
1. Configure an HTTPS LLM endpoint (such as Google Gemini API `generativelanguage.googleapis.com` or OpenAI API `api.openai.com`),
2. Explicitly check the public-data authorization consent box, and
3. Click **Launch 9-Role Multi-Agent Research** (or **Probe /v1/models**).

Before any prompt is sent to your chosen LLM provider, the extension applies automatic client-side redaction for common PII patterns (email addresses, IPv4 addresses, MAC addresses, phone numbers, API/Bearer tokens, and XML passphrase/password fields).

---

## 4. Chrome Permissions & Limited Use Compliance

- `activeTab` & `scripting`: Used **only** when you explicitly click **Capture Forum Tab**, **Discover Links**, or **Capture TechDocs Tab** to read public HTML from an open tab you already opened.
- `storage`: Persists endpoint preferences (`chrome.storage.local`) and RAM-only session API keys (`chrome.storage.session`).
- `sidePanel`: Renders the research console inside Chrome's native Side Panel.
- `optional_host_permissions`: Requested dynamically via `chrome.permissions.request()` strictly for the specific HTTPS documentation, forum, or LLM API domains you choose to use.

We strictly comply with the **Chrome Web Store User Data Policy**, including the **Limited Use** requirements:
- We **never** sell, rent, or transfer user data to third parties or data brokers.
- We **never** use browsing data for advertising, profiling, creditworthiness, or unrelated AI model training.
- We **never** collect browsing history outside the exact tabs/URLs you manually submit.

---

## 5. Data Deletion & User Control

Because all workspace data resides exclusively in your local Chrome profile, you have full control at all times: you may export backups, clear site/extension storage via Chrome Settings, or uninstall the extension to remove all local `IndexedDB` and `chrome.storage` records permanently.

---

## 6. Contact

For privacy questions or support regarding this extension, contact: `zye1235357@gmail.com`.
