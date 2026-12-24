# Zebra TechDocs Assistant v0.62.0 — Phase 1 Concepts Brief (Internal Context Dump)

> **INTERNAL ELEPHANT CONTINUITY BRIEF (`CONCEPTS-v0.62.0.md`)**
> Per the Elephant-Goldfish Cold-Read Acceptance Protocol, this internal continuity brief captures cross-source baseline hashes, Repo 1 `HEAD`, verified `v0.61.0` live residuals, architectural decisions, and open questions for the Elephant coordinator and implementers. It is **strictly excluded from Phase 3 Goldfish cold-review packets** and is **never referenced inside `DESIGN-v0.62.0-NATIVE-GOOGLE-SWARM.md`**.

## 1. Repository & Version Continuity Baseline

- **Repo 1 (`zebra-techdocs-practicum-handoff`) `HEAD`**: `5b9861e2426065b7f202a878f70849c9a728eaa0` (clean working tree on `main`, verified 2026-12-24).
- **Release under upgrade**: `v0.61.0` → **`v0.62.0`** (Native 1:1 Google Antigravity Swarm Engine & 4-Tab Swarm UI).
- **Current `v0.61.0` Test & Package Baseline** (from `docs/CODE-LEDGER-v0.61.0.json`):
  - CWS Pure ZIP: `46` entries, `283,693` bytes, `sha256=e325b0898c01d5a56576f9835afa8ee30c2b271ff8ab564be56c829fbddab15d`.
  - Firefox MV3 ZIP: `46` entries, `283,773` bytes, `sha256=7f7b7c51b55d3cbed0e892d2a039aaa9ee2257f83ba461e2cf2c06aa8a881d2a`.
  - Automated suites passing: `check_version_parity.py --expected 0.61.0 OK`, `95/95` browser-harness Node tests, `40/40` compat Node tests, `120/120` frontend Node tests (`255/255` total).
  - Visual cold read R2 (`gf-visual-v61-r2`): `no_blockers` (0 Critical, 0 High, 0 Medium, 6 Low).
  - Live `c3dgx0` R2 (`runId: d493d0fa-33ba-49cd-b6aa-27f05c685968`, `nvidia/Qwen3.8-Flash-Next-FP4-Local`): `14/14` official admitted, `10` cases, `15/28` LLM calls, `118,111` tokens, `396.7s`, `0` schema errors, `1` verified draft (`ADHOC-real-sn-filemgr`), `4` `NO_CHANGE_CANDIDATE`, `5` `UNRESOLVED`, `1` `DOCUMENTATION_REVIEW_CANDIDATE`.

## 2. Fresh `v0.61.0` SHA-256 Baseline (Computed 2026-12-24)

| SHA-256 | File |
| --- | --- |
| `e325b0898c01d5a56576f9835afa8ee30c2b271ff8ab564be56c829fbddab15d` | `browser-harness/cws-release/techdocs-research-harness-v0.61.0-cws.zip` |
| `7f7b7c51b55d3cbed0e892d2a039aaa9ee2257f83ba461e2cf2c06aa8a881d2a` | `browser-harness/cws-release/techdocs-research-harness-v0.61.0-firefox.zip` |
| `9d8a131d4744419ae4dff49c2cd7c1a25dff78684b9c34551f222023314ed336` | `browser-harness/extension/manifest.json` |
| `fb2e3374e806e07624b64568f64463e9de3a161cdb11a1141f0681c05be1557a` | `browser-harness/extension/agent-orchestrator.mjs` |
| `de38cc86b91420cdf27097a1fe92272c7fd1e9c4c0577cfeda9a7853d18b55e3` | `browser-harness/extension/llm-provider.mjs` |
| `1ff13a0069398fd5352fbb2b89be77a420f2b1155e6a99dc863ce9b9017c18e4` | `browser-harness/extension/harness-run-store.mjs` |
| `2c7688facd12d78f81a5e5e7da1af9d2852cdc4b5ffef9b93b3fcd67368e394a` | `browser-harness/extension/domain-skills.mjs` |
| `44d92c080cc9981110ce2c17d8c4c9b226c6e237cb9374c8767980e5052a6e40` | `browser-harness/extension/doc-linter.mjs` |
| `09e9570ac033ffbd16fa80700639be718a01f835f5ffb954f656c43c6a713fb4` | `browser-harness/extension/harness.html` |
| `800f23e156e1ccd8aa9b358a3beed7446bd5ae8e35e2ae749368b4165cc560d9` | `browser-harness/extension/console-ui.mjs` |
| `d6ea91688c2fe9606a7bc3edb2bd27f352b307ad9939a710ea8b3907ad8f316b` | `browser-harness/extension/console.css` |
| `d379749db13c0df16d625f9d21cdd1e5760081976ac4321e4609a500cc4df709` | `browser-harness/extension/background.js` |
| `59c112f20e2c9a906afe3decded5e6824dc58f12257de61efa1086c49c4acd35` | `browser-harness/extension/popup.html` |
| `3c435b098082e9dd4d8ac6d7c093dd9355f91ce3adb911b16ee5ae64106a3a6b` | `browser-harness/extension/popup.js` |
| `31c5c05c26d9e6073caa6b7df7b4dadc7334f78d3512681a77d4a6e0272fef03` | `browser-harness/extension/popup.css` |
| `4e45d760326713029daf121a6cf6c6fd58e0048b739a670618d933b0efe7eaf4` | `browser-harness/extension/universe-model.mjs` |
| `80837f1011a0a664d7341b298e4a60d66c2b42c932c05651a182d2a820e8d5af` | `browser-harness/extension/universe-canvas.mjs` |
| `d1e7ad0602004a1a7aba942484b34693d03ba57de4e2e016b9e73fcabdababd9` | `browser-harness/extension/harness-exporter.mjs` |
| `c370e7c79655134900e26f368b0c9f36fd4c6d9c28c19f612102211991571ced` | `browser-harness/extension/showcase-run.mjs` |
| `1a8e4f72fe90e3e60575261dcecd5721efe8a9892fbde090a90b6a25738dc4f1` | `browser-harness/scripts/build_cws_release.py` |
| `2f1eed657754b979ad967728886cbe734de871cf49d99de675650d5f6d77eed9` | `browser-harness/scripts/check_version_parity.py` |
| `7fe299c3b8a45bb40747da2b5d9510cc83e02bc3b0241e9cf624c2995038a8ef` | `browser-harness/tests/e2e_chrome_campus.py` |

## 3. Exact Verified Root Causes of Both `v0.61.0` Live `c3dgx0` Residuals

1. **`ADHOC-real-eb-btnbar1`** (verified directly from `v061_r2_real_live_run.json`):
   - `E1.facts` = `"e.g. buttonBar1.show();"` (23 chars).
   - `isSubstantiveQuote()` in `domain-skills.mjs` checks `(q.match(/[A-Za-z0-9_./:-]{2,}/g) || []).length >= 3`, yielding only `['e.g.', 'buttonBar1.show']` (**2 < 3**)!
   - Result: `C1` (Analyst, citing `E1`), `G1` (Goldfish, citing `E1` AND `E3` — where `E3` is 114 chars, 8 tokens, and marked `SUPPORTED` by `5B_CLAIM_CRITIC`!), and `G2` (Goldfish, citing `E1`) were **all rejected** (`rejectedClaimCount: 3`), leaving Goldfish with 0 surviving verified citations despite both roles agreeing `REVIEW_CANDIDATE` (`TERMINOLOGY_OR_CONTRACT_CONFLICT`).
2. **`ADHOC-real-dw-getstatus`** (verified directly from `v061_r2_real_live_run.json`):
   - `E3.facts` literally begins `"Returns a String of the name of the active DataWedge Profile"` above `EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"` and `WAITING/SCANNING/IDLE/DISABLED/CONNECTED/DISCONNECTED`.
   - Deterministic `doc-linter.mjs` **already** has Rule 5 (`copy-pasted-return-mismatch:HIGH`), yet the orchestrator never passed `doc-linter` findings into Analyst/Goldfish prompts. Working Java send/receive code examples overshadowed the wrong Return Values prose, so both returned `NO_CHANGE`.

## 4. Key Architectural Decisions Locked for `v0.62.0`

1. **Primary Nav Tab**: Upgrade from 4 views to **5 views**: `Ask & Audit | Swarm | Knowledge Map | Report & Replies | Settings` (`VALID_VIEWS = ['console', 'swarm', 'universe', 'reports', 'settings']`), updating `console.css` `@container studio-root (max-inline-size: 640px)` from `repeat(4, ...)` to `repeat(5, minmax(0, 1fr))` and verifying zero overflow at `1280px`, `760px`, `380px`, and `360px`.
2. **Exact 7 New Runtime Files** (`46` → **`53`** ZIP entries in both CWS Pure and Firefox MV3 archives): `swarm/swarm-board.mjs`, `swarm/swarm-wake.mjs`, `swarm/swarm-tools.mjs`, `swarm/swarm-runtime.mjs`, `swarm/swarm-ui.mjs`, `swarm/swarm.css`, `swarm/swarm-recorded-run.mjs`.
3. **Fix `build_cws_release.py:456` `trace_minimal_js_closure`**: Current `.lstrip("./")` corrupts relative imports inside subdirectories (`extension/swarm/*.mjs` importing `./swarm-board.mjs` or `../domain-skills.mjs`). Fix using `posixpath.normpath(posixpath.join(posixpath.dirname(rel), m.group(1)))` with traversal guard and `(\.{1,2}/[^'"]+)`.
4. **Overview v2 (`plan.json`) Only**: Matches the user's Antigravity screenshot and the 255-post field trace; no separate `narrator` worker.
5. **Deterministic `@monitor` Watchdog**: Zero LLM tokens while healthy; enforces 3-tick anti-spam cooldown, max 3 unanswered `[stall]` alerts, auto-stops on `[done]`.
6. **Zero `AC-NO-JARGON` Regressions**: Swarm UI words (`Swarm`, `Overview`, `Board`, `Members`, `Graph`, `Coordinator`, `Active`, `Standing by`, `Retired`, `Threads`, `The team`) pass `BANNED_VISIBLE_JARGON`, `BANNED_VISIBLE_ACRONYMS`, and `BANNED_CHROME_ABBREVIATIONS`; display layer sanitizes any internal stage/verdict tokens while keeping raw exported JSON 100% Google-schema faithful.
7. **Dual-Mode Tool Calling**: OpenAI `tools` when supported, strict JSON-action envelope fallback for local `c3dgx0` `Qwen3.8-Flash-Next-FP4-Local`.
8. **Wave 2 Release Continuity**:
   - `research-platform/tests/test_ehs_lifecycle.py`: append `HARNESS_V062_TRANSITIONS_*`, `HARNESS_V062_REMOVALS_*`, `HARNESS_V062_ADDITIONS_*`; leave `HARNESS_V059_*`, `HARNESS_V060_*`, `HARNESS_V061_*` immutable.
   - `browser-harness/scripts/check_version_parity.py`: bump default `--expected` to `0.62.0` and extend `retired_pat` to catch `0.61.(?:0|x)` outside allowlist.
   - CWS allows at most **5** `1280x800` screenshots in `store-assets/` — Wave 2 must swap/compose thoughtfully rather than adding a 6th screenshot file!
   - `swarm/swarm-recorded-run.mjs`: Wave 1C ships honest live-ready empty slot + import handler; Wave 2 populates it strictly from the real live `c3dgx0` Swarm run (zero fabricated mock traces).

## 5. Open Questions for Coordinator / Wave 2

1. **CWS 5-Screenshot Slot Selection**: Which existing screenshot (`screenshot-1..5`) gets swapped to feature the new 4-tab `Swarm` tab for Chrome Web Store listing? (Recommended: keep Ask & Audit, Swarm Overview/Board, Knowledge Map, Report & Replies Diffs, Quote Provenance Inspector — replacing one of the two Report screenshots.)
2. **Cross-Model `@verifier` Live Key Availability**: Wave 2 live `c3dgx0` test runs with `nvidia/Qwen3.8-Flash-Next-FP4-Local`; confirm whether a second campus/cloud model is available for a cross-model `@verifier` proof run, or document single-model `@verifier` + unit-tested cross-model routing honestly.
3. **Default Engine Choice in `Ask & Audit`**: Keep `pipeline` (existing 9-stage mode) as a selectable fallback behind a subtle mode toggle or make `Swarm` the default execution engine when launching batch audits? (Design specifies `engine: 'swarm' | 'pipeline'` with `Swarm` default for batch audits and preserved `pipeline` backward compatibility for all existing orchestrator tests.)
4. **Companion Repos Sync**: Confirm exact scope for Repo 2 (`zebra-public-site-archive`) and Repo 3 (`zebra-techdocs-research-harness`) during Wave 2.
