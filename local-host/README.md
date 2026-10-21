# Zebra local host composition (unpublished review candidate)

Status: `LOCAL_VERIFIED_PROVIDER_NOT_RUN`.

Small local-only increment: actual async Node → pinned Python RagEngine → existing PR11 guard/journal → Module05 response. No provider, network service, database, credentials, dependency installation or deployment. PR16 research-platform is untouched.

## Reproduce
With the existing Node24 and Python3.12 environment:

```sh
ZEBRA_TEST_PYTHON="$(command -v python3)" node --test tests/host.test.mjs
python3 -B -m unittest discover -s tests -p 'test_*.py' -v
```

The Node test harness requires test-only ZEBRA_TEST_PYTHON to name an existing absolute Python executable. The shown command resolves that explicitly in the caller's shell; CI may pass the setup-python output. Host code still accepts only its explicit pythonExecutable argument and uses an empty child environment. No ambient provider/credential lookup is added.

`SOURCE_MANIFEST.json` lists 15 unchanged files fetched via the authorized GitHub connector, with exact upstream commit, Git blob identity and SHA256. `vendor/controller_ui/*` and `vendor/ui/core.mjs` use PR11 head9211200ecb0822271f777e4d98bb23291dd0c1b5. `vendor/rag/*` uses module04 head817f319b45dd3b3dbd26ec3efd4687f988958336. Do not independently edit or present them as new implementation.

## Host API
Import `createLocalHost` from `host/host.mjs`. Supply `pythonExecutable`, exact `casesText`, its `caseSha256`, `corpusText`, independently reviewed canonical `corpusSha256`, `caseId`, and pre-existing `completedDirectory`/`failureDirectory`. `allowFixtures` defaults false. Journal directories must be distinct and trusted. Optional deadlines keep existing PR11 bounds. Call `host.answer(request,{signal})` with unchanged Module05 contract1.0 first-turn request.

CLI worker always leaves the model unavailable; `host.liveModel === 'NOT_CONFIGURED'`. With eligible evidence, the noModel response is ERROR / MODEL_NOT_CONFIGURED, run NOT_RUN and null model ID. Missing-context/insufficient-evidence cases preserve their existing RAG statuses. The protected path stores exact completed envelope text before UI conversion. Execution errors produce the existing no-output-retained failure record; raw stderr is neither exposed nor journaled. There is no fallback canned answer.

Trusted Python callers can use `host/worker.py:run_request(payload, adapter=...)` with the existing explicitly authorized CallableAdapter or explicit FixtureAdapter. This import seam is not automatically connected to the subprocess CLI: activation requires a separately reviewed authorized host/provider composition. Do not add a provider key, dynamic module name or model switch to request JSON. This package does not claim live wiring is complete.

## Evidence and limits
`node-tests.log` and `python-tests.log` retain actual outputs in the local producer directory; these ephemeral timing logs are excluded from the publish list. IMPLEMENTATION_MANIFEST.json records the current commands and observed counts. All data/callbacks are fixtures; actual Python/OS/filesystem operations are real engineering tests. Original PR11 historical192-test suite is not relabeled as this increment's test count. Prior source suite may be rerun separately when its full unchanged test inputs are assembled.

The isolated test directories are created under `/tmp/zebra-local-host-*` and `/tmp/zebra-child-proof-*`; no real database is used. Failure and success journals are separate. Temporary engineering evidence is retained, not silently deleted.

See DESIGN.md for scope, lifecycle assumptions and remaining gates. Local source/behavior review was performed by the parent and its independent reviewer; the inherited-pipe finding was corrected and retested. Publication, hosted CI and real-provider acceptance are separate outstanding gates. Real provider, browser acceptance, C-to-module07 exporter, actual scoring, PR16 hosted integration and production readiness remain NOT_RUN/not supplied. No main merge, push, dependency change or deployment occurred.

### Required gate before any provider activation
The process hook is explicitly Linux-only. A detached spawn creates an owned session/process group; timeout/abort/output-limit paths signal only that group (SIGTERM, then SIGKILL after100ms), with leftover group cleanup on close. An actual regression confirms a grandchild retaining inherited stdout/stderr after the leader exits is terminated within the test bound. Adopted zombies may await container-init reaping; they are not running processes.

This is not a process sandbox: a deliberately escaped session, changed permissions or blocking kernel state is outside the trusted local-host scope. Provider activation requires separate review of its process behavior, tools, credentials and real trace. Existing guard continues to report provider_stopped UNKNOWN, rather than treating group cleanup as proof of an external request being cancelled. The current CLI intentionally activates no provider.
