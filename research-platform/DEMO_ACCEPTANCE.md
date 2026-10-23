# Meeting demo acceptance — 2026-10-23

## Decision

**Local automated checks PASS, subject to the explicit skips below. Shareable deployment, real-browser layout and customer acceptance are NOT_VERIFIED by this reviewer.** This is an independent student prototype, not official Zebra support, a production support assistant or a cloned original site. Review performed against `DEMO_CONTRACT.md` and existing public seed/source-review records, without client transcript access or redistribution.

## Contract critique and remaining gates

- The contract establishes strong evidence, scope and read-only boundaries. A full transcript-to-deliverable coverage claim requires the root's requirement mapping; this reviewer cannot establish completeness against an unseen transcript.
- Original-source context is a project-rendered companion view with external original links, not the original website embedded in the demo. That distinction is now visible.
- DOM doubles exercise controller behavior and focus calls, not real keyboard events, accessibility-tree behavior, viewport layout or browser network requests. Root must verify those in the actual preview before claiming browser acceptance.
- The meeting Preview branch must be verified against the deployed commit and exact branch; tests of the local environment selector do not prove Vercel deployment configuration or delivery.
- Source links are checked against the existing canonical records, not freshly crawled. Live availability and source changes are not established here.

## Executed checks

| Check | Actual result | Scope |
|---|---|---|
| `python -m unittest discover -s tests -v` | 106 total; 96 PASS; 10 SKIP | Existing backend suite plus seven new meeting/API/isolation cases |
| `node --test frontend/*.test.js` | 30/30 PASS | Existing 22 regressions plus eight new meeting DOM/static checks |
| `node --check frontend/app.js` | PASS | Syntax only |
| Real PostgreSQL fixtures | NOT_RUN | Nine tests require explicit disposable database; no database was provisioned |
| Actual psycopg classification | NOT_RUN | Driver unavailable; no dependency installed |
| Real browser, mobile rendering, live network inspection | NOT_RUN by this reviewer | Requires root verification |
| Model quality, device execution, customer acceptance | NOT_RUN / NOT_VERIFIED | No such empirical evidence generated |

Existing test regression found during UI change: storage/read-back disclosure wording disappeared. UI owner restored it, and the existing assertion passes without weakening the test.

## New regression coverage

`tests/test_meeting_demo.py`:
- Every public case and run equals the canonical stored evidence; supplemental reviews stay distinct; seed and review bytes remain unchanged.
- TC51 reported API 6.8.50 remains separate from its unknown installed DataWedge version.
- Same-origin CSP only; external embedding, images, fonts, forms and referrer leakage disallowed. Public artifact/proxy endpoints unavailable.
- Public writes and private analysis reads denied. Catalog unchanged after attempts.
- Exact `preview` + `dev/client-meeting-demo-20261023` uses fixed public evidence without reading database configuration or invoking SQLite/Postgres/persistent Preview factories.
- Near-match branches retain the existing Preview selector; unrelated environment/untrusted production host remains unavailable. Seed startup failures fail closed without persistence fallback.

`frontend/meeting-demo.test.js`:
- All five canonical case deep links preserve full recorded step text, failures/limitations, model uncertainty, original question and official source URLs.
- Long hostile strings (12,000 Unicode characters plus HTML-like text) remain text; unknown context remains unknown.
- Empty catalog, invalid multi-parameter route and private analysis route do not invent records or send writes.
- Static assets contain no iframe, remote executable assets, forms, unsafe HTML insertion, CSS remote imports or common tracking/streaming APIs.
- Three tour paths navigate only existing cases; previous/next remains bounded; focus calls and original navigation-node identities are preserved.
- UI visibly separates prototype capabilities, recorded exploration and NOT_RUN / NOT_VERIFIED evaluation; no fabricated score or customer approval.
- Clarifications and version guidance distinguish reported API, installed version, documentation-family match and unverified device behavior.

The asset/static checks are bounded regression guards, not a universal proof that no possible data exfiltration can ever occur. Backend CSP and request allowlisting provide independent enforcement.

## Reviewed source digests

```
52f85cffe62e0133017bc43a0e8f405d3aa9b0c14e1a8dfe1dbd692723aecfca  frontend/index.html
41157dc2c69bd398614332a6eca222dc6775060103a320b523b16eaae20134e1  frontend/app.js
de08e991d0e1f1ccd65000b229ec86f4b9bf61fc030ed502c238154a6020ab5d  frontend/style.css
4609b1747f6f10f74644e00d05127e88cf9b4da9992ccd8d9527f661e4db4340  backend/vercel_runtime.py
32948fbae07a16ab2c9088202894a98c64cedec1719a8afa22508444d9ae1408  data/seed.json
c7d1cb33316e95069f9f8a874d7510677abbe742dd27566343dbeeb1530e864f  backend/source_review_data.json
```

No installation, deploy, push, real database operation or external client message was performed by this reviewer. Only the two owned new test files and this acceptance ledger were written.

## Root follow-up verification

Root reran the final files using the existing /tmp/zebra-pg-venv Python: 106 total, 97 PASS, 9 disposable-PostgreSQL tests skipped; Node 30/30 PASS. The independent reviewer used /opt/codex/runtimes/codex-primary-runtime/dependencies/python/bin/python 3.12.14; its additional driver-dependent skip explains the different count. No new dependency was installed.

Actual hosted review of the first candidate found an unnecessary request for a separate API version despite a known installed version. The UI now uses at most two case-specific suggested checks, clearly not proven fixes. A new regression failed the old behavior and passed the fix. The corrected hosted build is still pending at this ledger revision.

## Independent HTTP-smoke repair review — 00:43 UTC

Root reported CI run `39879532164` failed the loopback HTTP smoke's obsolete `Question analysis` page-label assertion. This reviewer independently diffed `tests/verify_local_http.py` against the read-only baseline: the sole change reads the response body once, checks the current `Developer support lab` label and additionally requires `id="question-detail"` and `id="evidence"`. Health, five-case catalog, analysis create, exact independent read-back, no-live-model, idempotency and restart-persistence assertions are unchanged. This is alignment with the changed page, not weakening a business invariant.

Independently executed `/tmp/zebra-pg-venv/bin/python -m tests.verify_local_http` against temporary local SQLite storage: **PASS** for real loopback HTTP, five seed cases, independent read-back, restart persistence and idempotency. The process reported browser `NOT_RUN`, cloud database `NOT_CONFIGURED`, and no new model execution. No source/test changes were made by this reviewer during this repair review; only this ledger was appended.

**CI rerun after this repair remains pending/unverified by this reviewer.** The historical failure must not be represented as an already-green CI run.
