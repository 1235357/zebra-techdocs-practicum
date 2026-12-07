# Privacy Policy — TechDocs Research Harness · Multi-Agent Audit

> **Live Chrome Web Store Privacy Policy URL:** [https://zebra-techdocs-practicum.vercel.app/privacy-policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)  
> **Effective Date:** December 7, 2026 · **Publisher Contact:** `zye1235357@gmail.com`

**Non-Affiliation Notice:** *TechDocs Research Harness · Multi-Agent Audit* is an independent academic research and technical documentation auditing extension. It is not affiliated with, endorsed by, or sponsored by Zebra Technologies Corporation or any third-party AI model provider.

---

## 1. Zero-Backend, 100% Local Browser Architecture
This Chrome Manifest V3 extension runs entirely inside your local Google Chrome browser using `IndexedDB` and `chrome.storage`. The publisher operates **no backend servers, no analytics endpoints, no telemetry trackers, and no external databases**.

## 2. Data Processed and Stored Locally
- **Public Technical Documentation (`https://techdocs.zebra.com/*`):** Fetched only when explicitly initiated by the user and cached locally in `IndexedDB` with SHA-256 digests for verbatim quote verification.
- **Public Developer Forum Author First Posts (`https://developer.zebra.com/*`):** Only the original author's question post is extracted and stored locally; community reply threads are excluded.
- **Research Runs & Exports:** Saved locally in `IndexedDB` so multi-agent runs can pause, resume, and export directly to Markdown (`.md`), CSV (`.csv`), Excel (`.xlsx`), or JSON (`.json`) on your device.
- **Optional Session-Only API Keys (BYOK):** Optional Google Gemini or OpenAI API keys are stored strictly in volatile memory (`chrome.storage.session`), sent directly over HTTPS to your chosen provider, never written to `IndexedDB` or exported files, and automatically wiped when Chrome closes.

## 3. User-Initiated Model Requests & Client-Side PII Redaction
No text leaves your browser unless you configure an HTTPS LLM endpoint, check the explicit public-data consent box, and launch a run or probe. Before transmission, client-side redaction masks email addresses, IPv4 addresses, MAC addresses, formatted phone numbers, Bearer/API tokens, and XML passphrase/password fields.

## 4. Chrome Permissions & Chrome Web Store Limited Use Compliance
- **`activeTab` & `scripting`:** Invoked strictly on explicit user button click (*Capture Forum Tab*, *Discover Links*, *Capture TechDocs Tab*) to read public HTML from an open tab without mutating the page.
- **`storage`:** Stores non-sensitive endpoint preferences (`chrome.storage.local`) and volatile RAM-only session API keys (`chrome.storage.session`).
- **`sidePanel`:** Displays the research console inside Chrome's built-in Side Panel.
- **`optional_host_permissions`:** Zero install-time host permissions; requested at runtime only for the exact HTTPS domains the user authorizes (`techdocs.zebra.com`, `developer.zebra.com`, `generativelanguage.googleapis.com`, `api.openai.com`).

The extension complies strictly with the Chrome Web Store User Data Policy and Limited Use requirements. We never sell, rent, or transfer user data to third parties, never run ads or user profiling, and never collect browsing history outside the exact URLs or tabs you explicitly submit.

## 5. User Control & Deletion
Because all workspace data resides strictly inside your local Chrome profile, clearing extension storage or uninstalling the extension removes all local records permanently.
