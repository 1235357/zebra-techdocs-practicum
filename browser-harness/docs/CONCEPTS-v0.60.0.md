# Zebra TechDocs Assistant v0.60.0 — Phase 1 Concepts Brief (Internal Context Dump)

> **INTERNAL ELEPHANT CONTINUITY BRIEF (`CONCEPTS-v0.60.0.md`)**
> Per the Elephant-Goldfish Cold-Read Acceptance Protocol, this internal continuity brief captures cross-repository design inspiration, v0.59.0 cold-read findings, and Wave 2 release notes for the Elephant coordinator. It is **strictly excluded from Phase 3 Goldfish cold-review packets** and is **never referenced inside `DESIGN-v0.60.0-SUNLIT-OBSERVATORY-AND-CLIENT-SHOWCASE.md`**.

## 1. Cold-Read Gaps Diagnosed in v0.59.0

1. **Empty First-Open Report & Sparse Historical Audit**:
   - On a fresh Chrome/Firefox profile (`indexedDB` with `0` saved runs), v0.59.0 landed on a standby solar system and an empty `Report & Replies` view, forcing first-time evaluators (documentation managers and support leads) to configure an API key and wait for a live LLM crawl before seeing concrete value.
   - Even when the historical `Zebra_EMC_Run_Audit.json` was imported for store screenshots, its 9 cases contained `8` `UNRESOLVED` + `1` `NO_CHANGE_CANDIDATE` (`0` `DOCUMENTATION_REVIEW_CANDIDATE`, `0` before/after wording diffs, `0` recurring patterns) AND produced a jarring KPI mismatch (`5 / 9 Ready Replies` alongside `8 Needs Device Info`).
2. **Side Panel Form Friction (`380px`) & Awkward Phrasing**:
   - In the narrow `380px` Side Panel, the optional `Short Summary` input consumed ~68px above the fold, disabled `Pause`/`Resume`/`Stop` buttons stayed permanently visible when idle, and `#consent-callout-box` sat *below* the primary action buttons where users could miss it.
   - Raw edition labels (`"Reported emdk 7.6.10; patch or platform family unverified"`), doubled verification prose (`"independent check note verified"`), and long ungrouped quote lists reduced first-glance readability.
3. **Flat 3D Observatory Without Constellation Depth or Diff Inspection**:
   - Compared against `1235357.github.io/showcase/sky.js` and `agent-continue/tokens/sunlit-paper.json`, v0.59.0's canvas lacked curved 3D constellation arcs with travelling pulses, a Keplerian orbital comet, soft paper drop shadows, mineral shading, a Quick-Jump node selector, and inline before/after wording diffs inside `#universe-node-inspector`.
4. **Companion Public Repositories Frozen at v0.56.0**:
   - `1235357/zebra-public-site-archive` (`plugin/`, `docs/extension/`, `docs/extension.html`) and `1235357/zebra-techdocs-research-harness` (`src/`, root ZIP, `screenshots/`, `README.md`) remained pinned at `v0.56.0`.

## 2. Cross-Repository Reference Craft Synthesized

- **`agent-continue/tokens/sunlit-paper.json` + `popup.css`**: Warm architectural Sunlit Paper 2.0 light surfaces (`#fafaf8`, `#fdfdfb`, `#f3f3ef`, `#121417`, `#2c3038`, `#5a606d`, `#d5d5ce`), Midnight Ink 2.0 dark slate (`#121417`, `#181b20`, `#1c2027`, `#eceae4`, `#d5d7dd`, `#9ca3b0`, `#2d323b`), and mineral printmaking inks (Klein Blue `#002fa7`/`#8ab0ff`, Celadon `#1f6354`/`#6fc7ae`, Ochre `#8c5a18`/`#e5be73`, Terracotta `#a84a28`/`#e8957e`, Slate Violet `#4e4480`/`#b6addf`) — all verified `>= 4.86:1` light and `>= 5.60:1` dark across all 8 `(theme, scheme)` combinations in `studio-ui-v58.test.mjs`.
- **`1235357.github.io/showcase/sky.js`**: 3D perspective camera (`FOCAL = 4.2`), elevated-midpoint curved 3D arcs (`quadraticCurveTo`), 5-step Newton-Raphson Keplerian comet with fading tail, directional paper drop shadow (`drawPaperShadow`, guarded for MockDOM canvases lacking `ctx.ellipse`), and Quick-Jump selector (`select.sky-jump`).
- **Verbatim Grounded Zebra TechDocs Evidence**: All 6 built-in showcase cases (`StageNow 5.4 File Manager Target URI`, `DataWedge 15.0 Broadcast Intent Output` from `datawedge-intent15/original.html`, `Enterprise Home Screen thread/32937` with unedited `ehs28-original.html` `#linkremoval`, `DataWedge 15.0 Get Config GET_CONFIG_RESULT vs RESULT_GET_CONFIG`, `Enterprise Browser 3.3 Feature Demo Enable vs Start`, and `DataWedge 15.0 Soft Scan Trigger readiness & #resultcodes`) are grounded word-for-word in committed `research-platform/frontend/document-reader/` snapshots and `zebra-public-site-archive` verified exact-edition captures (zero cross-edition relabeling).
- **2025–2026 Competitive Benchmark Synthesized (Zero-Backend Companion Positioning)**:
  - **Kapa.ai (`Coverage Gaps`)**: cluster unanswered/uncertain questions into actionable gap groups (*Finding → Why docs failed → Action*) → adapted as 3-Part Executive Takeaways & cross-product pattern table.
  - **Intercom Fin (`Optimize / Recommendations`)**: ranked impact queue + inline diff + single-click human triage → adapted as diff cards, `#uni-node-diff`, and `NEEDS_ENGINEERING_CHECK`-consistent reply gating.
  - **Promptless.ai (`Listen → Draft → Review → Publish`)**: event-driven open-page checks with inline citations → adapted via active-tab banner + existing read-only `CAPTURE_TECHDOCS_TAB`.
  - **Vale / `afdocs` / Swimm (Deterministic Docs Linters)**: fast `$0`, zero-LLM checks → adapted as **`doc-linter.mjs`** (`Quick Guide Check (No Key)` with 4 deterministic Zebra writer rules + offline StageNow 5.4 / DataWedge 15.0 samples + 1-click Copy Writer Checklist).
  - **Mintlify / EkLine / Inkeep / Fern / Dosu / Scribe / Perplexity**: SaaS subscriptions, credit caps, repo write tokens, and hosted DBs conflict with Zebra's `$0/mo`, zero-DB, public-only, read-only privacy posture.

## 3. Coordinator Wave 2 Release Continuity Notes

- **Archive CI Constraint Confirmed (Zero Conflict)**: Inspected `.github/workflows/{faculty-demo.yml,visual-integration-qa.yml}` and all 5 `visual-integration-qa/*.cjs` tests in `zebra-public-site-archive` — zero tests pin `docs/extension/` or `plugin/` hashes. Only `docs/SHA256SUMS` and `CUSTOMER_SHA256SUMS` must be refreshed alongside the `v0.60.0` assets.
- **Chained Test Inventory Reminder for Track C**: When updating `HARNESS_V060_ADDITIONS_20261223` in `research-platform/tests/test_ehs_lifecycle.py` during Wave 2, remember to include all **10** newly added `v0.60.0` files on disk (including this internal `browser-harness/docs/CONCEPTS-v0.60.0.md` alongside `DESIGN-v0.60.0-SUNLIT-OBSERVATORY-AND-CLIENT-SHOWCASE.md`, `DESIGN-LEDGER-v0.60.0.json`, `CODE-LEDGER-v0.60.0.json`, `showcase-run.mjs`, `doc-linter.mjs`, `studio-ui-v60.test.mjs`, `doc-linter.test.mjs`, and both `v0.60.0` ZIPs), while keeping `HARNESS_V059_*` immutable and listing both deleted `v0.59.0` ZIPs in `HARNESS_V060_REMOVALS_20261223`.
