# Contributing

Thank you for your interest in **TechDocs Research Harness & Zebra EMC TechDocs Practicum**. Please follow the engineering, privacy, and verification standards below before opening a pull request.

---

## 1. Non-Negotiable Scope & Privacy Boundaries

- **Public sources only:** Only public `developer.zebra.com` author first posts and public `techdocs.zebra.com` pages are allowed in `main` and Vercel deployments.
- **Zero internal/private artifacts on `main`:** Never commit internal SPR tickets, private stakeholder transcripts, API keys, cookies, or files from archival branch `handoff/2026-12-07`.
- **Evidence honesty:** Never fabricate quotes, device-verified runtime fixes, or cross-case patterns. Every documentation claim must trace verbatim to SHA-256-verified source HTML.
- **Zero CJK text in client-facing English deliverables:** Keep public portal HTML (`research-platform/frontend/document-reader/`) and Chrome Web Store release assets strictly in clean English.

---

## 2. Local Development & Verification

### Browser Harness (`browser-harness/`)
```bash
# Run all 27 unit & deterministic CWS Pure compliance tests
node --test browser-harness/tests/*.test.mjs

# Rebuild deterministic Chrome Web Store Pure ZIP + SHA256SUMS (zero Playwright required)
python browser-harness/scripts/build_cws_release.py --cws-pure

# Full visual Chromium MV3 acceptance + store PNG asset rebuild (requires Playwright + Pillow)
python browser-harness/scripts/build_cws_release.py
```

### Static Demo & Evidence Contracts
```bash
node --test tests/*.test.mjs
python -B research/mobile-software-evidence-20261106/validate.py
```

### Live Vercel Portal (`research-platform/`)
If modifying any file under `research-platform/frontend/document-reader/`:
1. Register new routes in **both** `research-platform/backend/document_reader.py` and `research-platform/backend/app.py`.
2. Keep CSP strict (`style-src 'self'`; zero inline `<style>` or `<script>`).
3. Regenerate `research-platform/REVIEW_MANIFEST.json` with canonical LF SHA-256 hashes.

---

## 3. Code Style & Commit Conventions

- Follow `.editorconfig` (UTF-8, LF line endings, 2-space JS/JSON/YAML/HTML/CSS, 4-space Python).
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat(cws): ...`, `fix(portal): ...`, `docs(readme): ...`, `test(harness): ...`).
- Keep `browser-harness/extension/` **zero-build and zero runtime npm dependencies** so Chrome loads it unpacked directly without a bundler.
