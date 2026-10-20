# Question analysis: local frontend / API / database slice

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

This is an explicit localhost reference implementation. It is NOT configured for durable Vercel writes or production authentication. No database binary, credential or customer material belongs in Git. A separately verified isolated cloud database target, approved access configuration, reviewed schema application, deployed API authentication and actual end-to-end readback are required before cloud persistence can be reported. Do not deploy SQLite to temporary serverless storage and call it persistent.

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
