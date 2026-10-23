# Official-source review page, 2026-10-23

Goal: make corrected public-source evidence inspectable without turning editorial research into a model run or raw D2 input packet.

Change: fixed GET /source-research.html and navigation link. Seven requirements retain documented scope, interpretation, unknowns, conditions and failure risks, with HTTPS Zebra TechDocs sources and documentation versions. No private transcript, original forum reply, credentials, model answer or new dependency is included. This is one composite investigation, not seven independent cases. Hardware remains NOT_RUN. Candidate identities/installed versions are not verified.

Safety: no script, remote image, iframe or form on the new page; existing CSP remains unchanged. Exactly one filename is added to the asset allowlist and route decorators; no directory mount or wildcard. Two existing test frontend fixtures include the new required asset. New tests assert route and write boundaries, safe links and unchanged research API payload.

Root local execution: Python154 tests,145 passed/9 environment-gated skipped; Node79 passed; syntax check passed; isolated real HTTP readback/restart/idempotency passed. Initial regression run caught omitted route decorator and missing fixture assets; both corrected before the passing full run. PostgreSQL hosted CI and actual Preview browser acceptance are separate gates, not implied by these local results.

The existing research_public.json SHA256 remains a2d482afd4cb9b85de49aa022fdf9c9ae009db6295d6127987fbc24abea7047d. No D1/D2 data, gold answer, model execution or benchmark outcome changed. Cloud browser localhost attempt returned net::ERR_CONNECTION_REFUSED; cloud browser cannot reach that executor loopback, so hosted Preview visual acceptance remains necessary.

Source research was reviewed2026-10-23; summary paraphrases are separate from frozen experiment material. Android11+ MX query deprecation, scoped-storage path exceptions, native manifest scope, and Barcode/SimulScan versus OCR workflow distinction are retained. No source absence is converted into non-support.
