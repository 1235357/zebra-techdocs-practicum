# Security Policy

## Supported Versions

| Component | Version | Security Support |
|---|---|---|
| Browser-Native Zebra TechDocs Assistant (`browser-harness/`) | `v0.63.x` | Active |
| Live Vercel Client Report Portal (`research-platform/`) | `main` (Dec 7, 2026) | Active |
| Earlier Practicum Prototypes (`demo/`, `prototype/`) | Archived | Historical Reference Only |

---

## Built-In Security & Privacy Guarantees (`v0.63.0`)

1. **Zero Backend Server & Zero External Database:** All captured public documentation snapshots, version audits, and run checkpoints live exclusively in browser-local Chrome `IndexedDB` and `chrome.storage`.
2. **RAM-Only API Key Isolation:** Optional user-supplied Google Gemini or OpenAI API keys are stored strictly in volatile `chrome.storage.session`, transmitted directly from the user's browser over HTTPS to the chosen endpoint, never written to `IndexedDB` or exported files, and cleared automatically when Chrome closes.
3. **Zero-Wildcard HTTPS-Only CWS Pure & Firefox MV3 Manifests:** Both the Chrome Web Store build (`--cws-pure`) and Firefox `140+` MV3 build (`--firefox`) enforce zero install-time `host_permissions`, zero wildcard host permissions, zero plaintext `http://`, zero loopback/private IP origins, and strict MV3 CSP (`script-src 'self'; object-src 'none'; frame-src 'none'`).
4. **Client-Side PII Redaction:** Before any user-authorized public excerpt leaves the browser to a configured LLM endpoint, client-side filters mask email addresses, IPv4 addresses, MAC addresses, formatted phone numbers, Bearer/API tokens, and XML passphrase/password attributes.
5. **Deterministic Reproducible Store Packaging:** Every Chrome Web Store build is validated byte-for-byte against `browser-harness/cws-release/SHA256SUMS` in GitHub Actions CI.

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue with sensitive details, API keys, or private customer data.

Report security concerns directly to the maintainer:
- **Email:** `zhentongye2028@u.northwestern.edu`

Include the affected component/version, minimal reproduction steps using synthetic inputs, and expected vs. observed behavior.
