# Bounded first-turn execution and verified retention

This is a local host integration library, not a network service, authenticated model channel, general conversation engine, or completed project acceptance. It uses only trusted asynchronous host callbacks and pre-existing trusted local directories. It adds no model/provider, credentials, dependencies, permissions, or deployment.

The revision implements the reviewed v4 contract against baseline commit `0e94c106c9b048f000604259acb817597070bc90`. Module04 compatibility inputs remain pinned to commit `817f319b45dd3b3dbd26ec3efd4687f988958336`. UI source, corpus, case sets, and holdout are unchanged.

## Protected entry point and ordering

Import `createGuardedFirstTurnAdapter` from `controller_ui/execution_guard.mjs`:

```js
const adapter = createGuardedFirstTurnAdapter({
  pinnedCase,
  execute,        // async (input, {signal, attempt_id}) => exact JSON text
  persist,        // async completedOutputRecord => verified retention
  persistFailure, // async failureEvent => verified retention
  timeoutMs: 30000,
  persistTimeoutMs: 5000,
  retentionTimeoutMs: 5000,
});
const response = await adapter.answer(request, {signal});
```

`createFirstTurnAdapter` returns `{answer(request, {signal} = {})}`. The protected composition always installs `createExecutionGuard` inside it. The bridge validates and pins the first-turn request, creates one UUID, and passes that UUID to the guarded callback. Existing callbacks may ignore the additional `attempt_id` option. Supplied guard/journal IDs must be primitive UUID strings, not arrays or string-coercible objects.

There are three independent, per-attempt deadlines:

- `timeoutMs`: integer 1..120000 ms; default 30000. Starts immediately before the asynchronous execution callback is scheduled and ends when its outcome wins the race.
- `persistTimeoutMs`: integer 1..10000 ms; default 5000. Starts when failure retention is invoked. It is not cancelled by an already-aborted request signal.
- `retentionTimeoutMs`: integer 1..10000 ms; default 5000. Starts when completed-output retention is invoked, after execution has succeeded.

A failed, timed-out, cancelled, non-string, or oversized execution never enters completed-output persistence. A successful bounded raw string is returned unchanged to the bridge for retention before conversion. Invalid JSON is therefore a retained completed-output conversion failure, not a second execution-failure event. Neither an invalid completed envelope nor failed completed-output storage creates a guard failure record.

With a responsive event loop, the guarded success path is bounded by `timeoutMs + retentionTimeoutMs`; the execution-failure path is bounded by `timeoutMs + persistTimeoutMs`, plus scheduling overhead. Timers cannot preempt synchronously blocking callback code. The base `createFirstTurnAdapter` alone bounds retention, not execution. It is not an execution sandbox.

## Cancellation, errors, and uncertain late writes

The bridge installs abort observation before calling completed-output persistence and removes the listener/timer on every settled path. Cancellation that already occurred before retention starts still allows the bounded raw output to be retained under its own deadline, then suppresses delivery. An abort during retention may reject early with an `AbortError` while the write remains unresolved. New completed-output records contain `cancelled_at_retention_start`, a snapshot, not a final delivery result. Historical fields such as `cancelled_before_delivery` remain readable without migration or rewrite. No delivery-outcome append is promised.

Completed-output storage rejection or timeout surfaces `RETENTION_UNCONFIRMED`, never the storage exception text. These errors and retention `AbortError`s include `attempt_id`. Conversion failures after retention also carry the attempt ID. JSON parse failures use only `ENVELOPE_JSON` or `INPUT_JSON`, not parser excerpts.

Execution failures expose bounded `code` and `message` categories and `attempt_id`: `EXECUTION_FAILED`, `TIMEOUT`, `CANCELLED`, `NON_STRING_OUTPUT`, or `OVERSIZED_OUTPUT`. Failure-retention rejection/timeout instead exposes `FAILURE_RETENTION_UNCONFIRMED` with the same ID, never raw callback or storage exception text. Pre-execution validation does not require an attempted-run journal.

Both execution and storage races observe late resolution/rejection without returning an answer or producing an unhandled rejection. A local timeout/abort is not proof that a provider or write stopped. A write may still complete after a public retention error; inspect storage by `attempt_id` before retrying. Never silently overwrite that attempt. Late raw provider output after a guard timeout is not preserved; its event honestly records `raw_output_retained: false` and `provider_stopped: 'UNKNOWN'`.

The attempt ID correlates host callbacks and journal records only. This API does not provide UI-turn/retry-to-attempt mapping, and it does not change the UI/main contract to imply otherwise.

## Journal limits and retention claim

`createFileJournal(existingTrustedDirectory)` performs validation before exclusive file creation, writes the exact serialized record, syncs the file, closes it, and independently reopens and verifies it. `createFailureJournal(existingTrustedFailureDirectory)` wraps the unchanged host-event schema using that journal. Use separate failure and completed-output directories.

The limits use the standard `JSON.stringify` serializer and UTF-8 byte lengths:

- `Buffer.byteLength(JSON.stringify(record.input), 'utf8') <= 256 * 1024`.
- `Buffer.byteLength(record.envelope_text, 'utf8') <= 2 * 1024 * 1024`, before JSON escaping.
- `Buffer.byteLength(JSON.stringify(record), 'utf8') <= 16 * 1024 * 1024`.

The total budget admits the worst-case escaping of a bounded raw envelope plus bounded serialized input. Oversized input or total records are rejected before creating a file. The original raw envelope is retained unchanged rather than truncated, even when it is invalid JSON. Partial files from unsuccessful writes are retained for inspection, not silently deleted or reused.

The claim is immediate verified retention, not tested crash/power-loss durability. There is no directory-sync or final delivery-outcome guarantee. Symlink directory components are rejected; races involving directory replacement or a hostile second OS principal remain out of scope. This is not a multi-user storage service.

## Structural provenance predicates

Mode is `envelope.mode`, cross-checked against the pinned case kind and existing case/context/partition bindings. No other field can relabel the paired classification.

For every fixture envelope, `answer.model_run_id` is null, `execution.invoked` is false, and `run.status` is `NOT_RUN`. A fixture `ANSWERED` additionally requires `execution.fixture_invoked` true and `execution.fixture_check` `PASS`.

For an official `ANSWERED`, `execution.status` and `run.status` are `PASS`, `execution.invoked` is true, `execution.fixture_invoked` is false, and a nonempty string `answer.model_run_id` matches `run.run_id`. Conflicts are `EXECUTION_BINDING`. These declarations are checked for consistency; they are not independent provider identity/execution attestation.

Captured array input has exactly system then user messages. The parsed user object must bind `evidence` to the retained retrieval hits using recursive canonical JSON equality: object key order is ignored, array order is preserved. Captured non-array object input is allowed only for no-invocation preflight: both invocation flags false, run `NOT_RUN`, answer not `ANSWERED`, null model ID, and zero citations. Optional object-input evidence, when present, must match the same hits. Null/scalar input and nonmatching states are `INPUT_SCHEMA`; unequal evidence is `INPUT_EVIDENCE_BINDING`. Existing exact question/context, citation, passage hash, metadata, and UI size checks remain in force.

Neither citation binding nor structural validation establishes that the sources semantically support the answer. `actual_provider_execution` remains `NOT_VERIFIED`; `independent_accuracy` remains `NOT_RUN`.

## Reproducible local validation

Before execution, all 41 supplied design-packet manifest entries and every supplied Module04 source/fixture entry were SHA-256 verified. `bridge.test.mjs` embeds the exact Module04 input manifest and checks those files before invoking Python. A mismatch fails before Python execution. No dependency installation or network provider is needed. Existing Node 24 and Python 3.11+ standard library suffice.

Run the full related suite from the assembled repository:

```sh
ZEBRA_MODULE04_ROOT=/absolute/path/to/pinned-module04 node --test controller_ui/bridge.test.mjs controller_ui/journal.test.mjs controller_ui/execution_guard.test.mjs ui/tests/core.test.mjs ui/tests/controller.test.mjs ui/tests/transport.test.mjs ui/tests/reporting.test.mjs
```

The existing CI command already runs these test files against the exact pinned Module04 checkout; no workflow or permission changes are required. The local full-suite run on 2026-10-20 used Node v24.19.0 and Python 3.12.14 and passed 192/192 tests with no failures, skips, cancellations, or todos. The exact local command, raw output, and patch hashes are retained separately with the revision's validation record.

Coverage includes stalled/rejected/aborted completed-output storage, late-write uncertainty, secret-bearing exceptions, independently bounded combined paths, strict UUID types, exact journal byte boundaries and worst-case escaping, historical readback, forged fixture run IDs, official-shaped consistency predicates, and array/object evidence binding. Module04 actually processes its exact local synthetic fixture with a fixture callback; the no-model result remains `ERROR` with null model ID, and the fixture answer remains `ANSWERED` with null model ID and run `NOT_RUN`. Official-shaped test mutations are also synthetic, not real provider evidence. Existing DOM-stub and loopback HTTP tests are engineering checks, not a live browser or model run.

Independent cold code review, remote CI/readback, final artifact verification, and merge are separate gates. Actual model, browser, hardware, independent scoring, and customer acceptance remain `NOT_RUN`.
