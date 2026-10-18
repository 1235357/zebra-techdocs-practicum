# Controller module-01 development bridge candidate

Based on module 04 head 817f319b45dd3b3dbd26ec3efd4687f988958336.
This is a format compatibility patch, not a released experiment protocol.

`RunContext.from_case_set(..., case_format="module01-jsonl")` explicitly accepts
bounded module-01 JSONL. Existing JSON-array behavior remains the default.
The original closed context is retained in recorded model input; a separate
six-field projection is used for applicability matching. An API-version label
never becomes an observed installed DataWedge version. Engine binding rejects
malformed or inconsistent supplied model context before any callback.

This does not certify prompt fairness or approve source-population substitution.
Collection omissions and representation metadata remain in the lossless context;
a common question-facts-only A/B/C input policy is still pending. Do not call this
blind-holdout evaluation or use this patch alone to start a frozen comparison.
No provider credentials, model calls, source snapshots, HTTP server, deployment,
reference answers, customer transcript or real evaluation scores are included.

Validation on 2026-10-18: `python -B -m unittest discover -s rag/tests -t . -v`
ran 77 tests with exit 0 (70 prior controls plus 7 new synthetic bridge controls).
An initial invocation omitted `-t .` and failed an existing relative import;
that command failure is retained separately, not counted as a passing run.
The prior controller-only five-case preflight demonstrated lossless context
roundtrip, not model accuracy. Tests do not establish GitHub CI or acceptance.
