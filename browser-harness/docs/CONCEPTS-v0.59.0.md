# Zebra TechDocs Assistant v0.59.0 — Phase 1 Concepts Brief (Internal Context Dump)

> **INTERNAL PHASE 1 CONTINUITY BRIEF (`CONCEPTS-v0.59.0.md`)**
> Per the Elephant-Goldfish Cold-Read Acceptance Protocol, this brief records cross-repository design inspiration, v0.58.0 user-friction findings, and continuity notes for the Elephant coordinator. It is **excluded from Phase 3 Goldfish cold review** and is never referenced inside `DESIGN-v0.59.0-KNOWLEDGE-UNIVERSE-AND-SIMPLE-UX.md`.

## 1. Why v0.59.0 Is Needed (Real-User Friction in v0.58.0)

1. **Developer-Tool Overhang on First Launch**:
   - v0.58.0 opened onto an `Overview` dashboard with numbered sidebar buttons (`01`, `02`, `12 / 9`, `IDB`), an always-visible `[ APPEARANCE ]` swatch rail (`SW`, `KB`, `MG`, `FR`), a bottom-pinned `Open Full Tab` button clipped in narrow viewports, raw technical copy (`9-Role Legion`, `Ralph-Loop`, `Goldfish`, `Outcome A/B`, `Negative Control`, `Tab Radar`, `emdk-for-xamarin`), and inline LLM endpoint fields mixed directly into the main console.
   - Non-technical Zebra documentation writers and support engineers want to ask one question or run a sample forum audit in two clicks, watch progress visually in plain English, copy a verified reply, or see a clear before/after wording suggestion—without encountering internal engineering terminology.
2. **Reference Craft Synthesized**:
   - **`agent-continue/popup.html`**: Clean single-row top header (4-hue Swiss brand mark, title + 1-line subtitle, clickable connection pill, human status badge, top-right `↗` expand button) + 4 clean navigation tabs + Settings separation (appearance, backup, and advanced diagnostics moved out of primary views).
   - **`1235357.github.io/showcase/{sky.js,sky.css}`**: Inline 2-column `.sky-shell` 3D Knowledge Observatory (`FOCAL = 4.2`, spring camera inertia, painter's-order depth sort, curved 3D link arcs, pill lens filters, compact bottom camera controls, right-docked Node Inspector with zero modal barrier).
   - **Zero-External-Asset MV3 Constraint**: Re-implement the 3D orbital canvas directly in pure HTML5 2D Canvas (`universe-canvas.mjs`) with zero Rough.js/CDN scripts, strict single-visible-canvas `requestAnimationFrame` lifecycle gating, HiDPI scaling, and `prefers-reduced-motion` support.

## 2. Structural Decisions Carried Forward from v0.58.0

1. **Preserved Hardened Engine & Tests**: Keep `agent-orchestrator.mjs`, `techdocs-scout.mjs`, `official-document-intake.mjs`, `domain-skills.mjs`, `harness-hooks.mjs`, `harness-run-store.mjs`, `llm-provider.mjs`, and `background.js` untouched so `HC-01`..`HC-09`, `MessageChannel` yield, `bfcache`-safe `pagehide`, 4-URL quarantine, and ad-hoc URN isolation remain 100% intact.
2. **Packaging & Parity Continuity**: `build_cws_release.py` (`trace_minimal_js_closure`) automatically bundles `universe-model.mjs` and `universe-canvas.mjs` via ES imports from `console-ui.mjs`; keeping `<select id="select-provider-preset">`, `#input-api-key` placeholder, `#input-base-url`, and `#input-model-id` (inside collapsed `#details-custom-endpoint` in `Settings`) plus the `if (preset.requiresTlsTrustNote) ... else if (preset.isExternalCloud)` branch keeps `patch_cws_provider_defaults` and `cws-pure.test.mjs` 100% deterministic.
3. **Read-Only Protection**: Never modify `Zebra_EMC_Run_Audit.json`, `e2e_acceptance_receipt.json`, `Zebra_Final_Findings_20261207.pdf`, or `extension/icons/*.png` (`preserve_icons=True` during store-asset regeneration). Regenerate CWS store screenshots + Vercel Tab 4 PNGs (`harness-console-topology.png`, `harness-analytics-outcome-b.png`, `docs/assets/vercel-*.png`), update `STUDIO_RELEASE_ADDITIONS_20261223`, and chain LF Git blob SHA-1 updates across `test_android_integration.py` → `test_device_readiness.py` → `test_ehs_lifecycle.py` and `REVIEW_MANIFEST.json`.
