# Interactive demonstration v2 — independent bounded QA

## Scope and result
Reviewed `INTERACTIVE_DEMO_V2.md`, existing frontend/backend contracts and tests, then exercised new modules with the root integration. No original conversation or client transcript was used. No dependency installation, remote write, real database access, hardware execution, or model execution was performed by this reviewer.

**Bounded local integration checks pass. This is not browser, deployment, customer, or measured-improvement acceptance.**

## Evidence
- `node --test frontend/interactive-integration.test.js`: **3 passed**. Uses a multiple-listener event dispatcher and mounts the actual app, concept and review modules together, rather than stubbing module listeners. Covers successful validated render, explicit null/loading clear, stale-response protection, unknown and invalid routes, disabled export while unselected, draft isolation/restoration, direct unknown/null events, and display-only view toggle. The offline DOM double cannot establish real layout, native keyboard interaction, or downloaded files.
- `PYTHONDONTWRITEBYTECODE=1 python -m unittest discover -s tests -p test_interactive_demo.py`: **2 passed**. Checks four exact fixed static assets, script order, existing CSP, blocked private/test artifact routes, exact public seed preservation, no persistent storage, and denied analysis writes. Asset test forbids SQLite/Postgres constructor and socket connection calls.
- Pre-increment baseline observed: Node **30 passed**; Python **106 tests, OK, 10 skipped**. PostgreSQL integration skips require an explicitly configured disposable fixture; they are not a database validation pass.

## Remaining root acceptance
- Run the complete suites after all parallel edits settle; record resulting counts separately.
- Real loopback HTTP should exercise the public-read-only factory and new static assets. Existing `tests/verify_local_http.py` exercises local persistent SQLite and is not by itself evidence for the new public path.
- Verify actual browser load/deep links, keyboard and mobile/reduced-motion behavior, display-only toggle, local JSON filename/content and Blob URL cleanup, and no new network/storage effects. **Browser acceptance NOT_RUN by this reviewer.**
- Final CI/deployment verification and any publication remain root-owned and require their existing authority. No authority inferred here.

## Contract notes
The MC33X source is the existing recorded run in `data/seed.json`, not a supplementary source-review entry. All concept terminal wording must preserve hardware/model/benchmark NOT_RUN. Reviews are unauthenticated human judgments of public material, not scores or customer acceptance.

## Root-reported subsequent verification
Root reported after integration: Python **108 tests: 99 passed, 9 skipped**; Node **43 passed**; all three JavaScript syntax checks passed; real HTTP smoke passed. These are root-reported results, not independently rerun by this reviewer. The factory-specific HTTP and browser boundaries above still apply; no browser pass is inferred.
