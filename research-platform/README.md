# Question analysis: public evidence demo and protected review workspace

Select a real public development question, inspect its linked sources and recorded experimental evidence, save a traceable analysis through the API, and independently retrieve that saved record. This is not a new AI answer or an accepted customer deliverable.

## Start locally

Python3.12 with the existing dependencies in requirements.txt is the tested environment. No installation script is included. With dependencies already available, create an empty development data directory outside this source/repository and run:

    python run_local.py --database /absolute/isolated/data/research.sqlite3

The server binds only127.0.0.1:8765. Open http://127.0.0.1:8765. SQLite initialization is explicit at startup, transactional and idempotent for the same reviewed seed. Changed seed or incompatible existing data fails closed; it is not an automatic migration. Do not point it at another project's database.

## Verify

    python -m unittest discover -s tests -p 'test_*.py' -v
    node --test frontend/app.test.js

Test fixtures are isolated. test_real_seed.py separately exercises the retained five-public-question / two-recorded-run projection, saved analysis readback and database reopen. These are real recorded research inputs, not new model executions. data/PROVENANCE.md describes the source and output limits.

## Deployment boundary

The local runner remains an explicit localhost reference implementation. The ASGI entrypoint separates a fixed public read-only production demo from a Preview-only persistence adapter; it does not establish durable Vercel writes or production authentication. No database binary, credential or customer material belongs in Git. A separately verified isolated cloud database target, approved access configuration, reviewed schema application, deployed API authentication and actual end-to-end readback are required before cloud persistence can be reported. Do not deploy SQLite to temporary serverless storage and call it persistent.

No live model provider, additional AI service, paid plan or credentials have been activated. Existing case-specific qualitative findings are attributed as existing recorded-evidence review, not fresh AI analysis, a proven device fix, or general performance measurements.

## PostgreSQL candidate (not deployed)

The separate PostgresStore adapter is lazy and has no startup/build migration or SQLite fallback. It uses the reviewed fixed zebra_research schema, strict verified TLS, transaction-scoped seed/schema checks, parameterized SQL and idempotency. Preview composition defaults to unavailable (503) until a real adapter and exact HTTPS origin are supplied. Origin validation is not authentication; actual platform Deployment Protection must be independently verified.

The explicit scripts/migrate_postgres.py entrypoint requires a reviewed SQL checksum and independently verified isolated host/database/role. It is not called by the app or CI build. Do not run it on a real target without that target's database-operation authorization. Never pass credentials on command lines or commit them. Test fixtures are not real customer data.

PostgreSQL integration tests are opt-in. The GitHub workflow provisions a bounded ephemeral PostgreSQL 17.11 fixture with no Neon credentials; absent fixture opt-in, tests report NOT_RUN/skipped rather than PASS. The dot-local PostgreSQL server could not create its Unix socket, so local fake-contract tests do not establish server compatibility. Current CI result must be read for the precise commit; do not inherit a previous head's success.

Official runtime and driver references, checked 2026-10-20:
- https://vercel.com/docs/frameworks/backend/fastapi
- https://www.psycopg.org/psycopg3/docs/basic/install.html
- https://github.com/docker-library/postgres/blob/master/17/bookworm/Dockerfile

No Vercel root directory, Production setting, database binding or cloud schema is changed by this source update.

## Public main deployment (not deployment evidence)

Root `app.py` dispatches using explicit platform environment only. Production is
available solely when `VERCEL_ENV=production` and the exact
`VERCEL_PROJECT_PRODUCTION_URL=zebra-techdocs-practicum.vercel.app` are both set.
Missing, unknown or malformed configuration remains unavailable (503); request
Host/Forwarded headers never establish trust.

The public mode serves only the fixed reviewed `data/seed.json` projection and
matching supplementary `sourceReview` records. It does not read `DATABASE_URL`,
import the PostgreSQL adapter, connect to a database, migrate, or simulate saves.
Both POST `/api/analyses` and GET `/api/analyses/{id}` are rejected with 403
`PUBLIC_READ_ONLY`, including requests with a matching Origin. The public UI
identifies its read-only capability, hides/disables saving and refuses saved
analysis hashes. It retains the five public questions, two recorded exploratory
runs and official-documentation research with their existing evidence limits.
No live model, device test, benchmark or customer-data service is implied.

A successful public health response establishes only static evidence readiness,
not persistence readiness. `PERSISTENT_REVIEW` is a capability, not authentication.
Deployment Protection for DB-backed Preview must still be independently verified.
Main-only deployment is a platform/Git policy and is not established by this code.

## Preview ASGI entrypoint (not deployment evidence)

Root `app.py` exports the FastAPI `app` for Vercel discovery without changing the
local runner. Its Preview branch preserves the existing isolated adapter. Only `VERCEL_ENV=preview` enables the PostgreSQL adapter. The exact
HTTPS write origin comes from the platform's `VERCEL_BRANCH_URL`, falling back to
`VERCEL_URL` only when the branch variable is absent/empty. These variables must be
canonical bare DNS hosts, not full URLs. A malformed branch value fails closed;
request Host/Forwarded headers never establish trust. When a branch URL exists,
open that branch URL for the UI: writes from the deployment-specific URL are
intentionally rejected. Origin validation is not authentication.

The existing `DATABASE_URL` is parsed without logging or modifying its stored
value. Provider `sslmode=require` is strengthened in memory to
`sslmode=verify-full&sslrootcert=system`; other insecure modes, custom CA paths,
unknown options and loopback targets are rejected. Construction reads only fixed
local assets/seed/migration digest and creates a lazy adapter: no driver import,
connection, migration or seed write happens at import/build time. Every actual
store operation retains its transaction-scoped schema and evidence verification.
The reviewed migration SHA256 is pinned in `backend/vercel_preview.py`; changed
migration bytes fail closed and require explicit review, not automatic adoption.

Missing or invalid Preview configuration, and unrecognized runtime environments,
serve only the fixed frontend with data API responses unavailable (503), never
SQLite or fake persistence. The explicitly gated public production mode above
is separate and never falls back to this adapter. The frontend displays the existing
persistent-storage-unavailable message. This fail-closed behavior is not a
Production deployment authorization. Platform Deployment Protection, isolated
database target identity, schema readiness and a real independent end-to-end
readback must still be verified separately. This entrypoint does not migrate or
repair a database and does not change root settings, deployment manifests or
provider configuration.

`tests/test_vercel_entrypoint.py` covers these boundaries using credential-free
fixtures, including fresh-process import under network/file-write guards. The
full local Python suite in the existing psycopg-enabled environment reports 78 tests (69 passed), with 9 PostgreSQL integration tests
NOT_RUN/skipped without fixture opt-in; the frontend suite reports 16 passed.
Those local results are not a cloud deployment or PostgreSQL integration pass.

## Local public-mode verification

The previously recorded local run reported 99 Python tests: 89 passed, with
9 PostgreSQL integration tests and 1 optional-driver-absence check skipped;
22 frontend tests passed. These historical counts do not establish new-head CI.
Public tests guard DB configuration access, driver import, network/file writes,
unknown environment/host gates, analysis denial and the fixed public projection.
These are isolated tests, not cloud deployment or real PostgreSQL evidence.

## Source integrity

`REVIEW_MANIFEST.json` lists SHA-256 values for every regular source file in this
research-platform directory except itself. Paths are relative to this directory.
The test workflow stays at repository-root `.github/workflows/`; a local mirror
is not copied into research-platform. Exact commit and hosted CI belong in the
PR and the external delivery manifest, not a self-referential source hash.
