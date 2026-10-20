# Bounded host execution and failure retention

Goal: close the documented host gap for thrown, stalled, cancelled, non-string and oversized execution results. This is an engineering increment, not a model run.

Base: PR11 head 3dc0eb550fde6b78a97dcc9122812b56cef5eb0b. Module04 support remains pinned to 817f319b45dd3b3dbd26ec3efd4687f988958336. Original UI and question/corpus fixtures are unchanged. Only the bridge's execute hook gains an attempt_id option; existing hooks may ignore it.

Composition: createFailureJournal(existingTrustedFailureDirectory) returns persistFailure. Pass it with an already-authorized execute hook to createExecutionGuard. Use the returned execute function with createFirstTurnAdapter and the original successful-output journal. Failure and successful-output directories must be separate. No model endpoint, credentials, network server or secret configuration is supplied here.

The guard snapshots input and links a bounded failure event by input SHA256 and the bridge attempt ID. It does not store provider exception messages, input text or oversized output in that event. Successful raw text is returned unchanged for the existing bridge to retain and validate. Invalid JSON remains a completed-output validation failure, retained by the original bridge.

Timeout and abort bound local delivery only. They signal AbortController but cannot prove an external provider stopped or was never reached. actual_provider_execution stays NOT_VERIFIED, independent_accuracy stays NOT_RUN, and provider_stopped stays UNKNOWN. Late completion is not delivered and is not counted as success. The wrapper does not supply a complete provider trace or independent evidence of execution.

Failure journal errors/timeouts surface FAILURE_RETENTION_UNCONFIRMED. A storage callback may finish later; do not blindly retry the same attempt or assume no file exists. Existing exclusive-create and independent-reopen storage rules apply. Callback code is trusted in-process code: synchronous blocking cannot be preempted by JavaScript timers. This is not an OS sandbox, multi-user server, or authentication mechanism.

Local validation: 102 engineering tests passed on 2026-10-20. This includes the original UI/bridge/journal tests, new guard edge cases, actual Module04 processing with synthetic fixture callbacks, and local filesystem retention/readback. Real model, browser, hardware, independent scoring and customer acceptance remain NOT_RUN. Source/test code was reviewed before execution; no dependencies installed. An old generated ui/tests/results.json differs from remote and is deliberately excluded from this patch.

Run from the assembled repository with existing Node and Python:
ZEBRA_MODULE04_ROOT=/absolute/path/to/pinned-module04 node --test controller_ui/bridge.test.mjs controller_ui/journal.test.mjs controller_ui/execution_guard.test.mjs ui/tests/core.test.mjs ui/tests/controller.test.mjs ui/tests/transport.test.mjs ui/tests/reporting.test.mjs

CI adds the guard test to the existing read-only workflow and allows this isolated development branch. No deployment, new permissions, secrets, fixtures or holdout changes.
