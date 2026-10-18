# Module 04: DataWedge RAG core

This package implements condition `C_retrieval` for DataWedge software on Zebra
mobile computers/tablets. It loads frozen passages, selects evidence, requests
targeted context, validates responses, and returns a shared answer/run envelope.
Python 3.12 and the standard library are sufficient.

The initial handoff contains synthetic fixtures and offline preflight. It establishes
no real model accuracy, end-to-end integration, device compatibility, or customer acceptance.
See [DESIGN.md](DESIGN.md) and [pending_real_run.json](pending_real_run.json) for scope and blockers.

## Run locally

Run from the module04 checkout root containing `rag/`:

```bash
python -B -m rag --help
python -B -m rag --fixture-demo
python -B -m rag --fixture-demo --general-guidance
python -B -m unittest discover -s rag/tests -t . -v
```

The demo loads pinned synthetic files in `rag/fixtures/` with `NoModelAdapter`.
It reports `NOT_RUN` and generates no model answer. CLI/engine calls do not write logs.
The test suite uses local fixtures/stubs and does not contact a provider.

To explicitly regenerate the separate synthetic example records:

```bash
python -B -m rag.tests.record_fixtures
```

This replaces `rag/tests/fixture_runs.jsonl` and `rag/tests/fixture_demo_envelopes.json`
with preflight and constant-callback examples. Shared runs remain `NOT_RUN`;
a fixture `ANSWERED` demonstrates response handling only. It never writes `rag/runs.jsonl`.

For external preflight, replace placeholders with supplied paths, independent pins, and case ID:

```bash
python -B -m rag \
  --corpus /path/to/reviewed-passages.json \
  --corpus-sha256 '<module02-canonical-sha256>' \
  --cases /path/to/frozen-cases.json \
  --case-set-sha256 '<module03-exact-byte-sha256>' \
  --case-id '<verified-case-id>'
```

There is no live-provider CLI switch. Optional `--general-guidance` applies to
either mode. Normal envelopes, including clarification, insufficient evidence
and `NOT_RUN`, exit 0. Invalid arguments/files/schemas print bounded JSON errors
and exit 2; internal errors exit 1. `--help` prints argparse help and exits 0.

## Passage export and freeze identities

Module 02 must provide a reviewed **raw passage export** in this module-local
schema. Its shared `supported_claims` records are not accepted as passages.
Do not index expert answers, rubrics, case questions, or holdout questions.
Closed schemas reject extra fields; this is not a semantic leakage detector.

The root has exactly `schema_version` (integer `1`), `corpus_id`, `kind`, `producer`,
and `documents`. Official input uses `official_frozen` / `module02`; synthetic
input uses `synthetic_fixture` / `module04_fixture` and needs `allow_fixtures=True`.

Every document includes all fields below; the fixture shows the full shape:

| Field group | Required fields and meaning |
| --- | --- |
| Identity/source | `evidence_id`, `title`, exact `text`, `url`, opaque `document_version`, timezone-bearing `observed_at`, `content_sha256` |
| Scope | `scope: datawedge_mobile`, `applicability`, `requires_context`, boolean `general_guidance` |
| Reviewed annotations | `claim_key` and `claim_value` (both strings or both null), `uncertainty` string list |

Official URLs require HTTPS on exactly `techdocs.zebra.com`, under `/datawedge/`,
without userinfo/custom ports. Synthetic URLs use `https://example.invalid/`.
No URL is fetched. Allowlisting, labels, and hashes do not prove authorship or accuracy.

| Identity | Exact hash input | Where used |
| --- | --- | --- |
| Corpus SHA-256 | UTF-8 canonical JSON: sorted keys, compact separators, `ensure_ascii=False`, `allow_nan=False` | Required external official pin; retrieval and run settings |
| Passage SHA-256 | Exact UTF-8 `text` bytes | Loader validation and selected citation provenance |
| Case-set SHA-256 | Exact original case-file bytes, including formatting | External case pin and shared `run.case_set_sha256` |

Do not substitute a raw checksum for the canonical corpus hash or canonicalize
case bytes before checking their pin. A locally computed hash alone is not a reviewed freeze.
`strict_json` rejects duplicate keys, nonfinite numbers, and invalid Unicode.
Corpus/case inputs are bounded to 2 MiB; a corpus has at most 256 passages of
16,000 characters each. Loaded data and selected evidence are immutable snapshots.

## Context and retrieval

The six allowed context keys are `device_model`, `android_version`,
`build_version`, `scan_engine`, `datawedge_version`, and `feature`.
Missing keys, null, blank strings, `unknown`, `n/a`, `not known`, and `?` normalize
to null. Other strings are stripped and matched exactly: `V15` differs from `v15`.
Version order, compatibility, and missing facts are never inferred.

`requires_context` must equal the keys in `applicability`. Nongeneral passages
require and restrict `datawedge_version`. General guidance can have no requirements;
its declared restrictions still need resolution. Only missing requirements of
nonmismatching positive-overlap candidates are requested, not six fields every time.

`RagEngine(corpus, limit=3, guidance_only=False)` considers both passage kinds.
Set `guidance_only=True` (CLI: `--general-guidance`) to exclude nongeneral passages
before gating. The explicit flag is part of request identity, never inferred from
wording. Document-scoped guidance establishes no device-specific procedure or compatibility.

Selection uses `lexical-title-body-v1`: Unicode overlap, an English stop list,
title weighting, and deterministic ID ties, with limited semantic/non-English recall.
All candidates are checked before top-k:
explicit mismatches are excluded, missing requirements request clarification,
annotated conflicts block answering, and recognized document instructions fail.
`READY` selects complete passages within a 24,000-character title/text budget;
other retrieval statuses expose no public hits. There is no silent truncation,
crawl, refresh, retry, vector index, or fallback answer.

## Python API and an already authorized integration

Use `load_corpus(strict_json(corpus_bytes), expected_sha256=corpus_pin)` and
`RunContext.from_case_set(case_bytes, expected_sha256=case_pin, case_id=case_id)`
for externally supplied data. Case files are arrays of the closed shared case
objects, with unique IDs. The selected case must be `VERIFIED`, match the exact
question and normalized context, and have a compatible corpus/case kind.
Development/holdout partitions are preserved; questions never become evidence.

`engine.retrieve(question, context)` needs no model or case binding.
`engine.answer(question, context, run_context=case, adapter=adapter)` returns the
envelope. Missing binding prevents callbacks. Constructors/loaders raise
`ValidationError` with `.code`/bounded `.message`; invalid queries become structured `ERROR`.

This assumes owner-supplied values and an already approved callback; it supplies no provider/credentials:

```python
from rag import CallableAdapter, RagEngine

adapter = CallableAdapter(
    authorized_callback,
    authorized=authorization_attested,  # Must be the literal boolean True.
    model_display_name=actual_model_display_name,
    model_exact_version=known_exact_version_or_none,
    settings=actual_provider_settings,
)
envelope = RagEngine(corpus).answer(
    case.question, dict(case.context), run_context=case, adapter=adapter,
)
```

The callback accepts frozen `ModelRequest` and returns `ModelResponse(text=actual_text, cost=known_cost_or_none)`.
`request.input_text` is the exact canonical two-message input recorded by RAG.
Return JSON with exactly `status`, `statements`, `clarifying_questions`, and
`uncertainty`; each statement has exactly `text`, `evidence_id`, and `quote`.
Each quote must be a nonempty exact substring of its cited selected passage.
The response boundary is 128 KiB. Invalid output fails without a guessed answer.

`CallableAdapter` records caller attestation, not proof that a provider/model was reached.
Callbacks are trusted Python, not sandboxed. RAG grants no tools; callback access is unverified.
The host must enforce timeout/cancellation and response-size limits before materialization.
Catching `TimeoutError` does not impose a hard timeout.

## Envelope, statuses, and raw records

The module-local envelope has `schema_version`, `mode`, `retrieval`, `answer`,
`execution`, `run`, and `citation_details`. The shared answer remains exactly
`case_id`, `status`, `answer`, `clarifying_questions`, `citations`, `uncertainty`,
and `model_run_id`. Answer statuses are `ANSWERED`, `NEEDS_CLARIFICATION`,
`INSUFFICIENT_EVIDENCE`, and `ERROR`; `BLOCKED` is an execution status only.

| Situation, evaluated in order | Execution / shared run | Answer identity and linkage |
| --- | --- | --- |
| Invalid question/context | `NOT_RUN` / null | `unbound-preflight`; `ERROR`, null link |
| Case/adapter binding failure | `BLOCKED` / null | `unbound-preflight`; `ERROR`, null link |
| No `RunContext` | `NOT_RUN` / null | `unbound-preflight`; retrieval status or `ERROR` if ready; null link |
| Bound case, non-`READY` retrieval | `NOT_RUN` / `NOT_RUN` | Bound case; retrieval status, null link |
| Bound case, ready, unavailable adapter | `NOT_RUN` / `NOT_RUN` | Bound case; `ERROR`, null link |
| Bound synthetic callback | `NOT_RUN` / `NOT_RUN`; separate `fixture_check` | Synthetic response status or `ERROR`; null link |
| Bound authorized callable attempt | `PASS` or `FAIL` / same | Validated response status or `ERROR`; actual local run ID |

`unbound-preflight` is reserved, cannot occur in a case set, and is not an
evaluation case. Non-answer statuses have null answers and empty citations.
A callable `PASS` means response processing passed; accepted clarification or
insufficiency also passes processing. It does not mean the answer is correct.
Declared model `ERROR`, malformed output, timeout, or exceptions produce `FAIL`.
An attempted callback is recorded even if it failed before reaching a provider.

Runs preserve exact messages (question/context for blocked retrieval) and returned
raw text separately from validated answers, including rejected text. No output
means `output: ""`; arbitrary exception messages are not copied. Unknown versions/
costs remain null; latency measures the callable attempt only. Fixture measurements
are null. Snapshot hashes bind prompts, quotes, citations, and settings even if
the engine's corpus is replaced during a callback.

## Integration and evidence handoff

| Module | Required connection / responsibility |
| --- | --- |
| 02 | Deliver reviewed raw official passages, applicability/conflict annotations, and an independent canonical corpus pin; shared `supported_claims` needs a separate reviewed export. |
| 03 | Supply the frozen case bytes/pin, verified case IDs, partition and coordinated A/B/C settings; connect an already authorized model channel with actual identity/settings. |
| 05 | Consume the shared answer plus local envelope; render all strings as text, preserve uncertainty/status, and use snapshot `citation_details` for citation links. |
| 07 | Evaluate retrieval relevance, claim-to-quote semantic entailment and answer quality against the agreed frozen evaluation; processing `PASS` supplies no accuracy score. |
| 08 | Integrate modules, run the real end-to-end demo once dependencies arrive, and check delivery/acceptance; this package does not establish those outcomes. |

At initial handoff, `rag/runs.jsonl` is empty: the module-02 freeze, module-03
case/run export, and authorized real model channel are absent.
`pending_real_run.json` records `BLOCKED` and actual model status `NOT_RUN`.
Future real records require these dependencies and caller-reviewed persistence;
review raw questions/responses before publication. Synthetic records stay in
`rag/tests/fixture_runs.jsonl`. Official-branch unit-test stubs are fabricated local
checks, never official sources or real evaluation runs.

Review `rag/tests/results.json` for commands, environment, input hashes and exit codes,
alongside `rag/tests/logs/unittest.stdout.log`,
`rag/tests/logs/unittest.stderr.log`, `rag/tests/logs/fixture_cli.stdout.log`,
and `rag/tests/logs/fixture_cli.stderr.log`. Commands above reproduce local checks;
missing or stale evidence files cannot establish verification.

Exact citation membership/quotes do not prove semantic entailment. Conflict checks
depend on complete, correct `claim_key`/`claim_value` annotations; arbitrary contradictory
prose can pass. Bounded injection patterns and untrusted-data prompts provide incomplete
defenses. Source provenance, provider execution, real evaluation, and downstream acceptance
each require evidence beyond these fixture and structural checks.
