# Zebra TechDocs Assistant v0.65.0 — Unboxed Wave-12 Sunlit Paper, Real 20-Case Multi-Pattern Swarm, True 2-Page PDF Brief & Zero-CSP Portal

**Document Type:** Self-Contained Technical Design Specification (EGM Blueprint — **v0.65.0**)
**Target Release:** `v0.65.0` (upgrading from `v0.64.0`)
**Scope:** `browser-harness/extension/`, `browser-harness/tests/`, `browser-harness/scripts/`, `research-platform/frontend/`, `research-platform/tests/` (`HARNESS_V065_*`), `research-platform/REVIEW_MANIFEST.json`, and public `extension.html`.
**Hard Constraints:** Pure client-side MV3 extension (`$0/mo` server cost, zero backend DB), CSP-safe (`script-src 'self'; style-src 'self'; font-src 'self'`), zero `innerHTML`, zero inline `style=""`, pure UTF-8 LF, strict same-origin API key isolation, zero fabricated metrics or mock traces, exact **`61` ZIP archive entries** (zero new runtime `.mjs` files inside `extension/`).

---

## 1. Problem

Live Chromium `148` verification of `v0.64.0` against both the canonical Wave-12 `1235357.github.io` portfolio and the full Zebra practicum corpus exposes five trust-breaking defects:

1. **Box soup & theme drift from Wave 12 (`晴纸 2.0`).**
   - Live `1235357.github.io` converged on light-locked `theme: { light, forest }` (`7,068 B`, `lineStrong: #aba9a4`, `61.3 KB` total CSS, `38` `1px solid` boxes, `3` scroll containers; `#sky` alone uses `10` boxes, `2` scroll regions, `13` fold controls, `0` pills, border depth `1`).
   - `v0.64.0` still ships `8,404 B` `theme: { light, dark }`, 4 accent swatches, and `prussian`/`blueprint`/`plum` hues (`142.1 KB` across `console.css` + `swarm.css`, `6,371` lines, **`99` `1px solid` boxes**, **`13` scroll containers**, **`28` pill-radius rules**, **`24` `--line-ui` uses**, **`120` hexes** in `console.css`, `93` sub-`0.8rem` rules).
   - Live DOM counts show `Ask & Audit` mounting `32–41` fold controls, `Swarm Board` rendering **`293` border boxes / `252` tiny-text nodes**, and `Report & Replies` rendering **`170` controls / `117` boxes / depth `4`** (`4,964px` tall).
   - At `360×780`, `console.css:2215` crushes the 3-column summary grid into `~80px` strips (`12,681px` tall), `Knowledge Map` piles `10` opaque pills onto its planets, and `popup.css:221` locks `inline-size: 420px` (overflowing a `380px` viewport).
2. **Thin 9-case showcase reporting `0` recurring patterns.**
   - Both prior 9-case runs (`09507147` live, `bb3bf082` flagship replay) report **`0` recurring patterns**, while `Knowledge Map` displays **`3 Patterns`** and `Swarm Graph` displays **`0 Recurring Patterns`**.
   - Yet the real workspace holds **`2,886` public forum URLs** (`54/54` curated `zebra-cases.csv` forum cases backed offline; `57` total rows incl. `3` SO refs; `31` editorial candidates; `691` saved TechDocs HTML of `3,603` discovered).
   - In `domain-skills.mjs`, `ROOT_CAUSE_KEYS` (`:19-34`) omits `missing-verification-step`, and `:2166` disables `rootCauseKey` grouping across the entire run if *one* candidate lacks a key.
3. **Dishonest report semantics & broken exports.**
   - `buildHarnessPrintExecutiveBriefHtml()` (`harness-exporter.mjs:1305-1310`) is a 1-line alias to `buildHarnessEditorialHtmlReport()`: `#btn-print-pdf-brief` downloads an identical `28,344 B` HTML file (prints to **8 pages** with a 397-char orphan p.8 and internal `ADHOC-REAL-*` / `F-*` IDs) and calls `window.print()` `0` times; printing `Report & Replies` directly leaves Page 1 blank.
   - Two internal AI worker timeouts (`Pause/Resume`, `Cordova`) are laundered as **`Needs Device Info`** (`console-ui.mjs:2763-2767`).
   - Only `4/9` CSV rows contain a `Forum Post Link`, "Ready-to-Send Replies" read like internal writer bug reports, and `runId.slice(0, 8)` (`console-ui.mjs:3915,4028,6034-6096`, `harness-exporter.mjs:522,1188,1245`) truncates every export filename to **`*-swarm-ru.*`**.
4. **Rigid Swarm chrome & hybrid pipeline leaks.**
   - `dispatchRing` (`swarm-runtime.mjs:5311-5366`) remains a 6-role switch mixing deterministic JS (`scout`, `docs`, `patterns`) with LLM turns alongside hardcoded `phaseFlags` (`:2435`).
   - `swarm-ui.mjs` retains `4` raw `<pre class="swarm-code-block">` sites (`:958,4746,4796,4866`), shows **`Posted #0`** on `Coordinator` (`:3622`), renders `3` redundant `Hide` buttons, leaves left chat open on `Maximize`, clips the Snapshot reel (`1080/673px`), and lacks a CrewAI-style execution timeline.
   - `Settings` promotes `Independent Verifier Model` to row 1, leaves a `~600×320px` empty grid hole, duplicates `Reset Layout`, and reports `0 Forum Posts · 0 Official Guides` beside nav badges showing `Swarm 116` / `Report & Replies 9`.
5. **Portal CSP errors & brand fragmentation.**
   - Live Vercel Portal emits **`94` CSP console errors** (`style-src 'self'` blocking inline styles: `38+22+14+12+4+2+2` plus `1` initial 404) and uses `Inter` instead of `Newsreader + Atkinson Hyperlegible`.
   - Public English `extension.html` leaks Chinese theme labels (`晴纸 2.0`, `午夜墨 2.0`) and dev jargon (`popup.html`, `Simple View vs Developer Log`).

---

## 2. Technical Plan

Synthesizes Wave-12 `晴纸 2.0` (`op7418/dsh-guizang-design` Single-Accent mineral discipline + `GoogleChrome/modern-web-guidance-src`), anti-defensive-writing framing (lead with reader value; defer verification receipts into collapsed drawers), and patterns from **Kapa.ai Coverage Gaps**, **Mintlify Automations**, **Vale**, **Fern**, **Doc Detective**, **ReadMe**, **DeepWiki**, **Gurubase**, **Google Antigravity `/swarm`**, **CrewAI AMP**, **LangGraph Studio**, and **OpenAI Agents SDK Tracing** *(note: `microsoft/autogen` archived late 2026)*.

### 2.1 Wave-12 `晴纸 2.0` Token Convergence & De-Boxed Surface System

- **Canonical `extension/tokens/sunlit-paper.json`:** Converge to live Wave-12 `theme: { light, forest }` as primary default (`color-scheme: light` locked by default; zero 4-hue accent swatches), retaining optional `midnight` (`#100f0d`/`#f4f3ef`) tucked solely inside the `Display` popover. Remove `prussian`/`blueprint`/`plum` from core tokens; map orbit categories onto the single accent + 4 semantic roles (`ok`, `warn`, `danger`, `neutral`).

| Token Role | `light` (`Sunlit Paper`, Default) | `forest` (`Forest Ink`, Wave 12) | Optional `midnight` | Application Rule |
| :--- | :--- | :--- | :--- | :--- |
| Canvas / Sheet | `#fbfaf8` | `#f8f9f5` | `#100f0d` | Open paper background; zero wrapper box soup |
| Elevated / Surface | `#fffefa` / `#f5f4f1` | `#fcfdf9` / `#f0f3eb` | `#161513` / `#1f1e1b` | Section separation via subtle tint, **not** borders |
| Ink / Body | `#181715` / `#2b2926` | `#1d3b2a` / `#233c2e` | `#f4f3ef` / `#e2e0da` | `>= 12:1` reading contrast |
| Quiet Hairline (`--line-strong`) | `#aba9a4` | `#9ca89d` | `#4a4842` | Editorial horizontal dividers & table rules |
| Control Border (`--line-ui`) | `#85827c` | `#6e7f72` | `#7d7a73` | **Strictly `<input>`, `<select>`, `<textarea>`, `<button>`** |
| Single Accent | `#002fa7` (`Klein`) | `#1d3b2a` (`Forest Ink`) | `#8ab0ff` | Links, active marker, primary CTA |

- **Unboxing Split Budget:** Replace nested `1px solid` card wrappers with open surfaces, `--line-strong` horizontal hairlines, and `border-inline-start: 2px solid` cues (mirroring `sky.css`). Enforce combined budgets: **`<= 35` `1px solid` selectors** (`console.css <= 20`, `swarm.css <= 15`) and **`<= 4` `overflow[-y]: auto|scroll` regions** (`console.css <= 2`, `swarm.css <= 2`).
- **Editorial Hero & Mobile Fixes:**
  - Add subtle italic `Newsreader` `<em class="brush-accent">` + `<svg class="brush-underline">` strictly on the **final phrase** of flagship studio headings (zero descender collision at `360px`–`1440px`).
  - Place a late-cascade `@media (max-width: 720px)` override for `.exec-takeaways-list` (`console.css:2215`) setting `grid-template-columns: minmax(0, 1fr)` so `360px` renders single-column cards cleanly.
  - Replace fixed `inline-size: 420px` in `popup.css:221` with `inline-size: min(400px, 100vw); max-inline-size: 100vw;` and `overflow-x: clip`.

### 2.2 Core Pattern Synthesis, Pure Swarm Tools & Honest Exports

- **Cross-Case Patterns & Lineage Separation (`domain-skills.mjs`):**
  1. Add `'missing-verification-step'` (Check 4) to `ROOT_CAUSE_KEYS` (`:19-34`).
  2. Fix `:2166` fallback: replace `.every(...)` all-or-nothing collapse with **per-case grouping** so keyed candidates keep `rootCauseKey` grouping while only individual unkeyed cases fall back to `effectiveTheme`.
  3. Label each pattern with `patternScope`: **`'INDEPENDENT_CROSS_CASE'`** (`>= 2` distinct forum/page lineages) vs **`'TEMPLATE_LINEAGE_SPREAD'`** (`5` `getconfig` editions = `1` lineage; `50` `ButtonBar` pages = `1` template defect). Never inflate cross-case counts with edition clones.
  4. Export deterministic **Fern-style `buildVocabularyMismatchTable(cases)`** (`Developer Term → Official Term`, count, source URL) — `$0/mo`, zero LLM calls.
- **Emergent Swarm Purity, Operational Honesty & Live Status (`swarm-runtime.mjs`, `swarm-tools.mjs`, `swarm-board.mjs`):**
  1. Keep real emergent LLM `coordinator` + bounded generic workers (`case-*`, `verifier-*`, `writer`) on the shared IDB board with Pass-1 blind `#verify` isolation, `maxCases` cap `20` (`:5657`), and `maxTotalLlmCalls` cap `360` (`:5649`).
  2. Expose deterministic `scout`, `docs`, and `patterns` strictly as **automated checks/tools** (`isAutomatedCheck: true`, excluded from LLM roster counts and agent-network circles); remove rigid hardcoded `phaseFlags` prose (`:2435`) from prompts/board chatter while preserving `dispatchRing` (`:5311`) as a generic role router.
  3. **Strict Timeout Separation:** Add distinct `'TIMED_OUT_RETRY'` (`Timed Out / Retry Needed`) outcome for aborted/timed-out/network failures — **never** map timeouts into `UNRESOLVED` / `Needs Device Info`.
  4. Attach `liveStatus` per cited TechDocs URL: `'LIVE_BROKEN' | 'FIXED_LIVE' | 'ARCHIVE_STUB' | 'CONTROL'`, warning writers away from 10–13 KB redirect stubs (`stagenow/5-4/csp/file/`, `stagenow/3-2/csp/ui/`, `eb/1-7/api/re2x/buttonbar/buttonbar1/`, `datawedge/6-2/guide/setup/`).
  5. Record per-task `startedAtMs`, `endedAtMs`, `tokensUsed`, and `status` spans in existing IDB events to drive the **CrewAI-AMP Execution Timeline** and **LangGraph-style local "Re-run from Checkpoint"** counterfactual fork (reusing IDB `seq` snapshots).
- **Customer-First Exporter (`harness-exporter.mjs`):**
  1. **True 2-Page Print-Ready Executive Brief:** Rewrite `buildHarnessPrintExecutiveBriefHtml()` as a standalone `@page { size: letter; margin: 12mm; }` + `@media print` 2-page layout (`Page 1`: Executive Brief, KPI strip, Top Recurring Rules, Fern Vocabulary Mismatches; `Page 2`: Active-Live Prioritized Diffs, Controls/Limitations, Human Engineering Checks, Next Actions). Strip all `ADHOC-*`, `F-*`, and raw `runId` tokens; prevent blank Page 1 and orphan Page 3+.
  2. **Mintlify-Style Consolidated Patch Bundle (`.md`):** Export `buildConsolidatedPatchBundleMarkdown(run)` batching all edits **by canonical TechDocs page** into one merge-ready Markdown diff block (changed-lines-only hunks + `liveStatus` badge).
  3. **Vale-Style Severity Tiers:** Tag every finding/diff as `'Blocking'` (wrong direction/return/type/code), `'Clarity'` (missing prereq/version/scope), or `'No Change'` (clean control / fixed live).
  4. **Link & Reply Hygiene:** Populate full `Forum Post Link` on every forum-sourced row; tag direct API checks explicitly as `sourceKind: 'DIRECT_TECHDOCS_AUDIT'`. Rewrite `Ready Forum Reply` strictly as **developer-facing copy** (`"Hi — on <Product> <Ver>..."`), placing internal bug notes inside `Writer Summary`.
  5. **Unique Export Filenames:** Replace every `.slice(0, 8)` / `.slice(0, 16)` (`harness-exporter.mjs:522,596,812,1188,1245`, `console-ui.mjs:3915,4028,6034-6096`) with `buildExportSlug(run)` → **`YYYY-MM-DD-<topic-slug>-<id8>`** (using the **last** 8 hex chars of UUID/runId, killing `*-swarm-ru.*`).

### 2.3 Calm Progressive-Disclosure UI & Customer-First Report Order

- **Global Header (`harness.html`, `console-ui.mjs`):** Collapse 8 bordered topbar controls into `Brand` + `1` concise status dot + **`Display` popover** (`Text Size`, `Density`, `Sunlit Paper / Forest Ink / Midnight`, `Reset Layout`) + `Full Tab` icon button.
- **`Ask & Audit` (Reader-Job-First):** Trim above-the-fold controls from `32–41` to **`<= 16`**: headline with subtle italic `em.brush-accent`, 1 mode switch (`One Question | Batch Audit`), 1 primary input/sample trigger, consent line, 1 primary CTA. Tuck batch presets and tab discovery behind `<details>`; boot neutrally (zero conflicting 5 green checkmarks + `Report & Replies 6` when form says `Ready`).
- **`Swarm` Workbench (`swarm-ui.mjs`, `swarm.css`):**
  - Keep **1** clean `Hide Chat` / `Show Chat` toggle (killing 3 redundant `Hide` buttons).
  - Fix `Maximize` so it collapses the left chat **and** preserves outer navigation escape (`Restore` button, `z` shortcut).
  - Purge all `4` default `<pre class="swarm-code-block">` sites (`swarm-ui.mjs:958,4746,4796,4866`); use chat bubbles + collapsed `<details class="swarm-raw-details">` for auditors.
  - Fix `Posted #0` (`swarm-ui.mjs:3622`) by falling back to max `msg.seq` where `msg.agent === member.name`.
  - Render a single-row **CrewAI-AMP Execution Timeline** above Overview cards (`Check/Agent | Duration Bar | Tokens | Outcome`), prevent Snapshot reel clipping, scrub internal jargon (`EMC`, `case(s)`, `guide(s)`, `same model`), align `Swarm Graph` legend to the shared pattern source, and replace the 17-node spaghetti ellipse `Agent Network` with a clean layered topological layout (Coordinator → Workers → Verifiers).
- **`Report & Replies` (Order: 60s Brief → Recurring Rules → Ready Edits → Ready Replies → Limitations):**
  - Drive **`Knowledge Map`**, **`Report & Replies`**, and **`Swarm Graph`** from **one pure selector**: `getCanonicalPatternSummary(run)`.
  - Collapse 24 filter controls behind **`1` `Filters` toggle** (leaving only Search + `Filters (N)` + Vale tier tabs).
  - Render **Kapa.ai cards** (`Finding` → `Recommendation` → `Threads Affected (N)` + Vale tier pill + `liveStatus` badge + collapsed `Verify evidence ▾` drawer holding blind-verifier quotes).
  - Include the 2-column **Fern Vocabulary Mismatch Table**, **`Copy / Download Consolidated Patch (.md)`** Mintlify button, separate **`Timed Out / Retry Needed`** vs **`Needs Device Info`** cards, fixed diff spacing (`EXTRA TYPE [String[]]`), and `#btn-print-pdf-brief` opening the standalone 2-page brief + invoking `window.print()`.
- **`Knowledge Map` (`universe-canvas.mjs`):** At `< 520px`, show max `4` priority labels at Overview LOD plus a calm scrollable linked list below the canvas; observe DOM `data-scheme` mutations via `MutationObserver` for instant theme repaints; shrink default right inspector into a compact caption bar until a node is selected.
- **`Settings`:** Demote `Independent Verifier Model` into a collapsed `<details>` (`Advanced Verification`); rebalance the 2-col/3-card grid (zero `~600×320px` dead hole); remove duplicate full-width `Reset Layout`; compute live storage counts from active run + IDB so counts always match nav badges.

### 2.4 Real 20-Case Live Zebra Dataset & Portal Zero-CSP Alignment

All TechDocs URLs verified `HTTP 200` live non-stub; forum cases `54/54` present in offline backup (`developer.zebra.com` returns `HTTP 403` to headless probes — zero WAF bypass). Target: **`>= 3` independent cross-case recurring patterns + `3` `NO_CHANGE` controls + `2` `UNRESOLVED`**, saved verbatim into `swarm-recorded-run.mjs`.

| Cluster / Role | Count | Case IDs (`sourceKind`) | Key Live TechDocs Paths |
| :--- | ---: | :--- | :--- |
| **1. Spec / Return / Type / Casing** | 5 | `DW-LIVE-GETCONFIG`, `DW-LIVE-GETSCANSTAT`, `DW-LIVE-ENUMSCAN`, `DW-LIVE-GETDWSTAT` (`DIRECT_TECHDOCS_AUDIT`), `ZF-b10b34b76b4276b9` (`FORUM`) | `dw/15-0/guide/api/{getconfig,getscannerstatus,enumeratescanners,getdatawedgestatus}/`, `eb/latest/api/re2x/buttonbar/buttonbar1/` |
| **2. Direction / Step Semantics** | 3 | `ZF-1307bb38010b04a6`, `ZF-658907fdc73f4d4b`, `ZF-d3fe7791128cec41` (`FORUM`) | `stagenow/5-14/csp/file/`, `mx/filemgr/`, `eb/latest/featuredemo/` |
| **3. Missing Prerequisite / Flag** | 4 | `ZF-dea1fcea2b5ca4c2`, `ZF-a597789314ce9ff8`, `ZF-d5d2e4ffa3039059`, `ZF-13bfdb2fe504ac65` (`FORUM`) | `dw/15-0/getprofileslist/`, `dw/15-0/output/intent/`, `emdk-android/11-0/`, `emdk-xamarin/7-0/` |
| **4. Version / Hardware Scope** | 3 | `ZF-87952b19266547c4`, `ZF-d19627eb162c4aee`, `ZF-518ea39222ae3e12` (`FORUM`) | `emdk-xamarin/9-0/nuget/`, `dw/15-0/notify/`, `emdk-android/13-0/` |
| **Controls (`NO_CHANGE`)** | 3 | `ZF-00924fd080651624`, `ZF-1b034c8f202807a0`, `DW-LIVE-GETACTIVE` | `ehs/2-8/guide/settings/#linkremoval`, `dw/15-0/getactiveprofile/` |
| **Honest `UNRESOLVED`** | 2 | `ZF-2197faef96fad785`, `ZF-da94f7a1a1234027` (`FORUM`) | Live TechDocs (insufficient device/version context) |

- **Vercel Portal & `extension.html`:** Externalize **all** inline `<style>` / `style=""` under `research-platform/frontend/` into static CSS classes (killing `94` CSP errors + initial `404`), apply Wave-12 `Newsreader + Atkinson Hyperlegible` `晴纸 2.0`, and scrub Chinese theme labels + dev jargon from English `extension.html`.

---

## 3. Workstreams & Disjoint File Ownership

Strict zero-overlap ownership enables **parallel Wave 1 execution** followed by sequential Wave 2 live evaluation, packaging, and verification.

| Wave & Owner | Exclusive Owned Files (Zero Overlap) | Required Deliverables |
| :--- | :--- | :--- |
| **Wave 1A** `impl-v65-theme` | `browser-harness/extension/tokens/sunlit-paper.json`, `browser-harness/extension/console.css`, `browser-harness/extension/popup.html`, `browser-harness/extension/popup.css`, `browser-harness/tests/design-tokens-v65.test.mjs` | Wave-12 `light` + `forest` + optional `midnight` JSON; unbox `console.css` (`<=20` `1px solid`, `<=2` scroll regions); `--line-strong: #aba9a4`; `--line-ui` strictly inputs/buttons; `em.brush-accent`; fix `:2215` `360px` grid; fix `popup.css:221` overflow; token/box-budget guard test. |
| **Wave 1B** `impl-v65-core` | `browser-harness/extension/domain-skills.mjs`, `browser-harness/extension/swarm/swarm-runtime.mjs`, `browser-harness/extension/swarm/swarm-tools.mjs`, `browser-harness/extension/swarm/swarm-board.mjs`, `browser-harness/extension/harness-exporter.mjs` | `missing-verification-step`; fix `:2166` fallback; `patternScope` lineage split; Fern vocab extractor; automated checks decoupled from LLM roster; `TIMED_OUT_RETRY`; `liveStatus`; timeline spans + local checkpoint fork; true 2-page Print Brief (no alias); Mintlify consolidated patch `.md`; Vale tiers; full `Forum Post Link` + `sourceKind` + dev replies; `YYYY-MM-DD-<slug>-<id8>`. |
| **Wave 1C** `impl-v65-ui` | `browser-harness/extension/harness.html`, `browser-harness/extension/console-ui.mjs`, `browser-harness/extension/swarm/swarm-ui.mjs`, `browser-harness/extension/swarm/swarm.css`, `browser-harness/extension/universe-canvas.mjs` | `Display` popover; simplify `Ask & Audit`; single `Hide` toggle; fix `Maximize`; purge `4` `<pre>` `swarm-code-block` sites; fix `Posted #0`; `swarm.css` unbox (`<=15` `1px solid`, `<=2` scroll); CrewAI-AMP Timeline; layered `Agent Network`; `getCanonicalPatternSummary()` across 3 views; `Filters` toggle; Kapa.ai cards + Fern table + Mintlify patch + `window.print()` Brief; `Timed Out` vs `Needs Device Info`; Settings `<details>` Verifier + live storage counts; `360px` `Knowledge Map` + `MutationObserver`. |
| **Wave 2A** `qa-live-v65` | `browser-harness/extension/swarm/swarm-recorded-run.mjs` | Run the 20 real Zebra cases live on campus OpenAI-compatible gateway (offline 54/54 forum backup + live HTTP 200 non-stub TechDocs); confirm `>= 3` independent recurring patterns + `3` `NO_CHANGE` + `2` `UNRESOLVED` + `0` laundered timeouts; embed verbatim. |
| **Wave 2B** `wave2-pack-v65` | `research-platform/frontend/**`, `research-platform/tests/{test_android_integration.py,test_device_readiness.py,test_ehs_lifecycle.py}`, `research-platform/REVIEW_MANIFEST.json`, `browser-harness/extension/manifest.json`, `browser-harness/scripts/build_cws_release.py`, `browser-harness/cws-release/*`, impacted `browser-harness/tests/*.test.mjs`, public `extension.html` | Fix Vercel `94` CSP errors + 404 + `Newsreader + Atkinson` `晴纸 2.0`; scrub Chinese/dev labels from English `extension.html`; bump `0.64.0 -> 0.65.0`; rebuild exact-`61` ZIPs; chain `HARNESS_V065_*` + manifest; run unit + Chromium screenshot sweep (all 5 tabs, Report top/mid/bottom, 2-page PDF Brief, `360px`, live Vercel `0` CSP); independent cold read; sync 3 repos. |

**Cross-Wave Interface Contract (Frozen Before Wave 1C Final Bind):**
- **Wave 1A CSS classes:** `.display-popover`, `.timeline-strip`, `.kapa-gap-card`, `.fern-vocab-table`, `.tier-pill`, `.live-status-pill`, `.exec-takeaways-list`, `em.brush-accent`, `svg.brush-underline`.
- **Wave 1B JS exports:** `buildHarnessPrintExecutiveBriefHtml(run, opts)`, `buildConsolidatedPatchBundleMarkdown(run)`, `buildVocabularyMismatchTable(cases)`, `buildExportSlug(run)`, `getCanonicalPatternSummary(run)` *(note: keep `tests/` outside `extension/` so MV3 ZIP stays strictly `61` entries)*.

---

## 4. Measurable Acceptance Gates (`G1–G10`) & Non-Goals

Every gate requires **direct executed command, DOM telemetry, or inspected high-resolution screenshot evidence** (zero self-attestation).

| Gate | Measurable Target | Verification Method |
| :--- | :--- | :--- |
| **G1** | **Unboxed CSS Budget:** `<= 35` `1px solid` border selectors & `<= 4` `overflow[-y]: auto|scroll` regions across `console.css` + `swarm.css`; `light` + `forest` match Wave-12 spec; `--line-ui` absent on layout shells. | `node --test browser-harness/tests/design-tokens-v65.test.mjs` + CSS regex check. |
| **G2** | **Calm Chrome & Viewport Discipline:** `Ask & Audit` fold controls `<= 16`; `1` `Display` popover & `1` `Hide` toggle; `0` default `<pre class="swarm-code-block">`; `0` `Posted #0` on active posters; `Maximize` hides left chat; Settings symmetric with Verifier in `<details>`. | Live Chromium DOM audit across all 5 tabs (`1280×800`, `1440×900`) + PNGs. |
| **G3** | **True 2-Page PDF Executive Brief:** Brief SHA-256 `!=` full HTML report; `#btn-print-pdf-brief` opens printable view & invokes `window.print()`; PDF = **`<= 2` pages**, **`0` blank p.1**, **`0` orphan p.3+**, **`0` `ADHOC-*` / `F-*` leaks**. | Playwright PDF print test + `pdfinfo` + `read_file` visual check on both pages. |
| **G4** | **Unique Export Hygiene:** **`0`** files matching `*-swarm-ru.*`; all exports use `YYYY-MM-DD-<slug>-<id8>`; `100%` forum-sourced CSV rows have `Forum Post Link` (`DIRECT_TECHDOCS_AUDIT` labeled); Mintlify patch `.md` + Vale tiers + dev-facing replies verified. | Export all 6 formats live; inspect filenames, headers, links, and SHA-256 hashes. |
| **G5** | **Real 20-Case Live Multi-Pattern Swarm:** Verbatim live run over 20 Zebra cases yields **`>= 3` independent cross-case recurring patterns** (separated from template-lineage spread) + **`3` `NO_CHANGE`** + **`2` `UNRESOLVED`**. | Inspect `swarm-recorded-run.mjs` JSON + live receipt log + `domain-skills.mjs` tests. |
| **G6** | **Single Pattern Count & Zero Timeout Laundering:** `Knowledge Map`, `Report & Replies`, and `Swarm Graph` show **identical** recurring pattern count; **`0`** timeouts shown as `Needs Device Info` (`TIMED_OUT_RETRY` separate); Settings storage counts match nav badges. | Cross-tab Playwright DOM assertion + forced-timeout unit test. |
| **G7** | **Responsive `360px` Zero-Overflow:** **`0px` horizontal overflow** on `popup.html` (`380px`) and all 5 tabs (`360×780`); `Report & Replies` single-column (no `80px` crushed strips); `Knowledge Map` uncluttered (no 10-pill pileup). | Playwright `360×780` sweep (`docScrollW <= clientW`) + inspected PNGs. |
| **G8** | **Live Vercel Portal `0` CSP Errors & Brand Parity:** **`0` CSP** and **`0` 404** console errors across all 4 Vercel tabs; `Newsreader + Atkinson Hyperlegible` Wave-12 `晴纸 2.0` active; `extension.html` has **`0`** Chinese theme labels / dev filenames. | Live Chromium Playwright console monitor on deployed URLs + PNGs. |
| **G9** | **Packaging, Purity & Regression Chain:** Bumped to **`0.65.0`**; CWS & release ZIPs contain **exact `61` entries**; pure UTF-8 LF; `HARNESS_V065_*` green across all 3 Python suites + `REVIEW_MANIFEST.json`; `browser-harness/tests/*.test.mjs` pass. | Zip entry count, LF scan, `node --test`, `pytest`, SHA-256 manifest verification. |
| **G10** | **Independent Cold Read & 3-Repo Sync:** Fresh-context visual & functional cold read returns **`no_blockers`** covering all 5 tabs, Report top/mid/bottom, 2-page PDF Brief, `360px`, and live Vercel; all 3 repos synced cleanly. | Cold-read artifact + `git status` across all 3 repos. |

**Explicit Non-Goals (`v0.65.0`):** No backend server/database (`$0/mo` MV3 preserved); no WAF/403 bypass on `developer.zebra.com` (offline backup + user-tab capture only); no automatic PR commits to Zebra's private repos (export-only `.md`/`.patch` bundles); no fabricated latency, accuracy, or pattern numbers; optional `midnight` view may stay tucked inside `Display` while locking the default experience to calm light-paper Wave 12.
