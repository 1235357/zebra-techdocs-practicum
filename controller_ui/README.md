# Current engineering state — 2026-10-20

The current protected entry point and all bounds are documented in EXECUTION_GUARD.md. Use createGuardedFirstTurnAdapter for separate execution, failure-retention and completed-output-retention deadlines; createFirstTurnAdapter alone does not bound execution. Filesystem retention is fsync plus immediate reopen, not power-loss durability. Fixture/official consistency is not independent provider attestation.

Current related suite: 192/192 local and hosted CI tests pass for integrated source329a3514c6a9a8424d00e1d3902bc3349b89394b. The test-only workflow is now configured. controller_ui/tests.log and the notes below are preserved historical85-test evidence, not current acceptance. Actual model, browser, hardware, independent scoring and customer/course acceptance remain NOT_RUN. Module08 host wiring and supplement policy remain separate work; no server or provider is configured.

Run: ZEBRA_MODULE04_ROOT=/path/to/pinned-module04 node --test controller_ui/*.test.mjs ui/tests/*.test.mjs

## Historical implementation notes (superseded where above differs)

# Module04 to Module05 first-turn conversion

2026-10-19. Engineering integration only; no model, browser, hardware, source-support scoring or customer acceptance is claimed.

Pinned inputs: module05 PR6 3ea711b7486bb8e30cfd3555bdc0ea0f10038d08 (unchanged ui/); module04 PR2 817f319b45dd3b3dbd26ec3efd4687f988958336 (required separately). Only controller_ui/ is owned by this patch. Existing module branches remain unchanged.

`convertFirstTurn(request, pinnedCase, envelopeText)` returns `{response, provenance}`. The host must obtain pinnedCase from its independently verified frozen case bytes, retain provenance before serving response, and label fixture/real execution separately. This conversion does not authenticate the caller, freeze, vendor, model, or execution claims. Never expose an HTTP interface without host input/body/time limits, authorization and cancellation review.

- Supports a matching first-turn request only. Rejects supplements and edited case/context instead of silently ignoring or concatenating them. Does not repair unbound-preflight IDs.
- Binds the captured model input question/context/evidence to the UI request and the same retrieval snapshot. Retains exact original envelope text and SHA256, including execution/run/citation quotes and errors.
- Matches every statement citation to its detail and unique snapshot hit. Checks passage-text hash and exact quote containment. These checks prove internal consistency, NOT semantic support or official publisher identity.
- Converts applicability deterministically without selecting a single version or claiming general guidance proves compatibility. Copies source observation time, never conversion time. Answer statements become presentation supported_claims, not independently reviewed evidence claims.
- Uses original Module05 validator and response-byte cap; rejects oversized, inconsistent or unrepresentable output rather than truncating it. Does not turn a preflight run ID into model_run_id.

Run from repository root with existing Python3 and Node:

    ZEBRA_MODULE04_ROOT=/path/to/pinned-module04 node --test controller_ui/bridge.test.mjs ui/tests/core.test.mjs ui/tests/controller.test.mjs ui/tests/transport.test.mjs ui/tests/reporting.test.mjs

Actual local result: 73/73 tests PASS (30 new bridge checks plus43 unchanged UI checks). Tests invoke the real pinned Module04 Python engine with its synthetic fixture callback, then the real Module05 validator. No external model or device is invoked; fixture execution stays NOT_RUN and independent accuracy NOT_RUN. Existing UI controller uses a limited DOM stub, not a browser. Tests are isolated and contain no customer records.

The exported createFirstTurnAdapter supplies the Module05 answer(request, {signal}) interface using explicitly provided execute/persist hooks. It validates binding BEFORE execution, retains bounded raw output BEFORE parsing (including invalid JSON), requires persistence success before delivery, and gives retries distinct attempt IDs. Cancellation suppresses delivery but retains completed output; this does not claim that an external provider stopped. Hooks must enforce their own deadlines and durable storage. Exceptions thrown by execute and oversized/non-string returns require the host's own failure journal; they cannot be counted as captured completed runs. No hooks are configured by this patch.

Remaining: verified real corpus/case provenance, authorized model channel and tool trace, host wrapper persistence/cancellation, supplement binding policy, Module08 assembly and actual browser acceptance. No network server or new deployed endpoint is claimed by this pure conversion increment. CI has no configured workflows in the base tree and no check runs for the base head; local tests are not CI. No merge, workflow, dependency, deployment, permission or credential changes.

## Local filesystem retention increment

`createFileJournal(existingTrustedDirectory).persist` can now be supplied directly to the adapter. It writes bounded records using exclusive file creation, syncs the file, closes it, and independently reopens/verifies it before returning. It refuses traversal IDs, directory symlinks, duplicate attempts, hash mismatch, oversized records and unsupported execution-success claims. Concurrent attempts use separate IDs; partial files are retained and rejected, not overwritten. This is persistence in the tested local filesystem, not a database or an authenticated multi-user server. A file fsync is NOT a guarantee of survival across all power failures or filesystem implementations; directory metadata is not separately fsynced. Root directory and parents must be controlled by the authorized local host; adversarial concurrent directory replacement is outside this local adapter threat model.

Updated test invocation adds `controller_ui/journal.test.mjs`. Actual combined result: 85/85 PASS, including 11 filesystem-journal checks and one Module04 fixture -> adapter -> actual file -> independent reopen integration check. All fixtures remain synthetic and actual model execution/scoring/browser acceptance remain NOT_RUN. The original 73-test result above describes the previous increment. No real research output was manufactured. The host still needs execution deadlines, failure journaling for thrown/oversized provider results, and real authorized provider wiring; this is not a complete server.
