# Source research increment, 2026-10-21

Goal: researchers can inspect official evidence for real cases without a model run. This extends the existing research workflow, not a new dashboard.

Base: PR16, 844df5995cd2082c6e7acfc336ce9386ac868a30. Local candidate only, not pushed, deployed, merged or independently reviewed by another person. Original seed and saved-analysis contract unchanged; no cloud database write or migration.

Two exact-case-bound supplementary reviews:
- TC25 / DW-SO-63054714: https://techdocs.zebra.com/datawedge/7-0/guide/api/setconfig/ (page identifies DataWedge7.0; Main Bundle and APP_LIST sections). Reported installation7.0.4 is a version-family correspondence, not exact-patch/device verification.
- TC51 / DW-SO-58771736: https://techdocs.zebra.com/datawedge/6-8/guide/output/keystroke/ (page identifies DataWedge6.8; Overview and Setup). Reported API6.8.50 is not silently converted to installed DataWedge version.
Original public questions were freshly read on2026-10-21. Official sources were read through web text extraction, not hardware. These are short research paraphrases, not copied pages or new model outputs. TC75 attempted6.2 scanner-input URL was inaccessible; no new evidence added or fallback channel used.

Implementation: backend source_review.py binds review to canonical case SHA256, returns a deep copy; case detail has optional sourceReview. UI renders source, version, conditions, next check and limits with textContent. Earlier saved analyses remain immutable and explicitly separate from this supplemental current research. Missing review leaves the old API contract untouched. No dependency changes or executable installation scripts.

Validation on current dot workspace:95 Python tests,85 passed,10 skipped. Nine skipped real PostgreSQL fixtures require opt-in disposable service; one driver-specific test skipped because psycopg is not installed in this restarted environment.20 Node tests passed; node syntax check passed. Real local HTTP/API/SQLite save, independent readback, idempotency and restart smoke passed. New API test confirms source review does not alter no-run analysis. These do not establish model quality, device fixes, customer acceptance or cloud PostgreSQL regression.

Publication blockers: Vercel get_project for original projectID/team returned404 Project not found; one same-endpoint name/slug correction also404. No alternate channel/account, new project or credential action. No GitHub branch publication triggering an unverified deployment. Cloud browser localhost attempt returnedERR_CONNECTION_REFUSED despite local HTTP smoke success; browser acceptance NOT_RUN. Existing public preview remains prior version.

Next: restore visibility of the existing authorized Vercel project, verify branch/root/build settings and exact target, then publish this unchanged reviewed candidate to a separate private development branch, run its CI and existing protected Preview workflow, verify browser/API/DB readback and produce the matching commit/ZIP. Existing model-provider readiness is a separate unresolved gate.

## Browser target verification,18:32UTC
User explicitly requested dot cloud browser continuation. Existing logged-in1235357/Spartina Dev project is readable in browser. Connected Git repository1235357/zebra-techdocs-practicum; root research-platform; FastAPI; install wheels-only locked requirements; build override disabled; no migration command; no settings changed. Connector404 is a connector-specific read failure, not proof project is absent. Development branch publication and existing Preview workflow may continue; main/production unchanged.

## TC75 additive source review, 2026-10-23

The historical October 21 unavailable-path observation above remains unchanged. Today the official 6.2 API index and original StackOverflow question are readable and independently checked in dot cloud browser. A third exact-case-bound source review distinguishes legacy scanner intent syntax, enabled Barcode Input, runtime-only state, and absent return values. The public author's reported success is explicitly not our hardware reproduction. Frozen seed, model runs, storage and publishing behavior remain unchanged. This increment is a local candidate until its exact branch and deployment are separately verified.

Preview acceptance found that the newly named development branch selected the existing persistent Preview adapter. No save was performed. The exact dev/tc75-source-review-20261023 branch now uses the existing public-read-only snapshot constructor before database configuration is read; no other Preview branch or production behavior changes. Added exact-target and near-match regression tests.
