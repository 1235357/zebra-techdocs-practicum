## Summary
<!-- Concisely describe what changed and why. -->

## Area
- [ ] `browser-harness/` (Chrome MV3 Multi-Agent Harness / EGM Skills / CWS Pure Packager)
- [ ] `research-platform/` (Live Vercel Client Report Portal / Document Reader)
- [ ] `docs/` or repository governance / CI

## Verification & Compliance Checklist
- [ ] `node --test browser-harness/tests/*.test.mjs` passes (including deterministic `--cws-pure` check)
- [ ] `python browser-harness/scripts/build_cws_release.py --cws-pure` matches committed archive & `SHA256SUMS` (if extension changed)
- [ ] Zero internal SPRs, zero private transcripts from `handoff/2026-12-07`, and zero API keys/secrets included
- [ ] Zero inline `<style>`/`<script>` CSP regressions and `research-platform/REVIEW_MANIFEST.json` synced (if portal changed)
- [ ] Visual check performed in Chromium (`380px` Side Panel & `1280px` Full Tab if UI changed)
