# Project Delivery Status (`main` · `v0.59.0`)

<p>
  <a href="https://zebra-techdocs-practicum.vercel.app/"><img src="https://img.shields.io/badge/Vercel_Portal-Live_HTTP_200-059669?style=flat-square&logo=vercel&logoColor=white" alt="Vercel Portal Live" /></a>
  <a href="https://chromewebstore.google.com/detail/fkjggallnfglobmgnmcjhhpbabpcdnbp"><img src="https://img.shields.io/badge/Chrome_Web_Store-Pending_Review-0284C7?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Web Store Pending Review" /></a>
  <img src="https://img.shields.io/badge/Harness_%2B_Compat_Tests-170%2F170_PASS-16A34A?style=flat-square" alt="170/170 Tests Passing" />
  <img src="https://img.shields.io/badge/Chromium_Live_E2E-11%2F11_PASS-15803D?style=flat-square" alt="11/11 Chromium E2E Passing" />
</p>

| Workstream | Current Release | Verification & Live Evidence | Primary Entry Point |
|---|---|---|---|
| **Live Plain-English Executive Report Portal (Vercel)** | Final Dec 7, 2026 | Auto-deployed from `origin/main`; 4-tab plain-English report (`4 Pre-Release Writer Checks`, `9 Live TechDocs Quick-Win Findings`, `54+3 Case Catalogue & 40+ Diffs`, `Optional Zero-DB Chrome Tool & Cost Q&A`), exact 4-page Executive PDF (`213 KB`), sanitized XLSX/CSV, and CSP-clean `/privacy-policy` verified `HTTP 200` | [zebra-techdocs-practicum.vercel.app](https://zebra-techdocs-practicum.vercel.app/) |
| **Browser-Native Zebra TechDocs Assistant** | `v0.59.0` (3D Knowledge Map & Zero-Jargon UX) | Clean 4-view human-first workspace (`Ask & Audit`, `Knowledge Map`, `Report & Replies`, `Settings`), pure-2D-canvas interactive 3D Knowledge Map Observatory (`universe-model.mjs` + `universe-canvas.mjs`), strict `AC-NO-JARGON` visible-UI & standalone HTML gate, unclipped `.app-topbar` `↗ Full View`, collapsed `#details-advanced-diagnostics`, verified 8-mode WCAG 2.1 AA contrast tokens, and `0px` overflow across `360/380/1280/1440/1460px` | [`browser-harness/README.md`](browser-harness/README.md) |
| **Chrome Web Store & Firefox MV3 Packaging** | `v0.59.0` (`--cws-pure` & `--firefox`) | Deterministic HTTPS-only Chrome Web Store Pure zip (`techdocs-research-harness-v0.59.0-cws.zip`, `SHA256SUMS` CI-verified) + Firefox `140+` MV3 archive (`techdocs-research-harness-v0.59.0-firefox.zip`) + `check_version_parity.py --expected 0.59.0` CI gate + regenerated `v0.59.0` store assets & Vercel Tab 4 previews (`LOAD-UNPACKED.md` for immediate local testing) | [`browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md`](browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md) |
| **Client Cost & Tier-2 Model Strategy** | Final Dec 7, 2026 | Zero-DB `$0/month` browser-local architecture; Google Gemini & OpenAI HTTPS BYOK (`~$0.01–$0.06` / 10-case run); Tier-2 self-hosted Qwen 27B/35B Quantization + Train-Merge-Quantize QLoRA evaluation | [`browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md`](browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md) |
