# Integration review and delivery checklist

This checklist supports review of the module 08 increment and the later real integration. Unchecked items are outstanding, not failed tests. The recorded state is in [acceptance.json](acceptance.json); actual executions are in [tests/results.json](tests/results.json). The current real integration is **BLOCKED** pending received upstream results and a frozen real-case set. No item below grants approval by its presence in this file.

## Independent module 08 increment

- [ ] Check the exact proposed Git diff against its recorded base. Every added or changed repository file is under `integration/`; shared interfaces, other modules, CI, dependencies, and repository settings are unchanged.
- [ ] Review the receiver design, complete isolated source, tests, actual raw logs, and reconciled fresh review findings. Resolve material findings against the current file identities.
- [ ] Reproduce the receiver tests and the no-input command. Confirm that missing prerequisites return `BLOCKED` and that producer metadata cannot assert real E2E completion or approval.
- [ ] Check baseline/seed identities and their separately recorded execution. Preserve the limits of retrieval/context unit tests and DOM stubs.
- [ ] Inspect the evidence index and acceptance record for exact provenance, justified states, unresolved items, and links to actual files. No unexecuted check is `PASS`.
- [ ] Inspect repository-bound files for source/data permissions and private information. An upstream `customer_data_included: false` field is a declaration, not a substitute for content review.
- [ ] Reopen the result ZIP and verify canonical paths, no duplicate or symlink entries, exact manifest membership, byte sizes, and SHA-256 values. Check the fixed-base patch and handoff's exact submitted head.

## Receive and isolate upstream modules

- [ ] Receive complete results for required modules `01`, `02`, `03`, `04`, `05`, and `07`; record module `06` as accepted, omitted, or blocked for the proposed optional visual work.
- [ ] Verify each manifest, contract/input hashes, exact base/commit/PR identity, declared changed files, ownership, tests, blockers, and source permissions. Independently check remote claims when access permits.
- [ ] Resolve receiver policy nulls using accepted ownership and the frozen case-set identity. Reconcile a different base explicitly. Do not edit pins solely to silence a mismatch.
- [ ] Review full content after package intake. Resolve path conflicts, incompatible interfaces, opaque patches, renames/deletions, and undeclared payloads before integration.
- [ ] Record accepted module versions in an isolated integration snapshot. Do not copy unidentified files, overwrite another module's directory, merge its PR, or treat a sibling Chat workspace as a handoff.
- [ ] Obtain exact, reviewed module 04 and 05 launch and connection instructions. Confirm available runtime/model access and preserve any remaining unknown configuration.

## Frozen cases, actual execution, and independent evaluation

- [ ] Verify the 5–8 real pilot cases, permitted provenance, duplicate handling, partitions, official evidence, and applicable version conditions. Keep development FAQs and synthetic tests separately labeled.
- [ ] Audit the baseline's actual model-visible inputs, messages, attachments, and document access. Preserve reference-answer/score separation until the relevant runs are frozen; disclose any exposure.
- [ ] Keep `A_question_only`, `B_given_evidence`, and `C_retrieval` outputs and denominators separate. Log meaningful differences in model versions, settings, and available context.
- [ ] Reproduce applicable offline tests in the accepted isolated snapshot, preserving actual commands, environment, exit codes, raw failures, and reruns.
- [ ] Run at least one actual browser → retrieval → model → citation trace using a verified real case. Capture the evidence connecting all stages. A fixture, DOM stub, edited answer, or screenshot alone does not satisfy this item.
- [ ] Attempt the three real demonstration behaviors in [demo-script.md](demo-script.md). Record absent case coverage, unsupported follow-up facts, errors, and incomplete outcomes explicitly.
- [ ] Have module 07's independent review assess actual frozen outputs against the permitted source evidence. Link scores, applicability decisions, critical errors, disagreements, and failure attribution to exact cases/runs.
- [ ] Keep device verification `NOT_RUN` unless a separately authorized matching-device test has actually run. Do not infer operational resolution from documentation or model output.

## GitHub handoff to dot

- [ ] Verify the target remains the private repository `1235357/zebra-techdocs-practicum`, and record the current connection's permissions, main/base identity, own branch, and any existing same-module PR.
- [ ] Inspect relevant CI/deployment triggers and available protection/status evidence. Preserve inaccessible or unsupported checks as unknown; absence of recorded runs is not proof that all integrations are disabled.
- [ ] Submit only the checked `integration/` increment to this module's independent branch. Open a draft PR while real integration remains blocked. Include purpose, scope, tests, NOT_RUN work, dependencies, and exact acceptance conditions.
- [ ] Independently read back the commit contents and PR head SHA after submission. Check whether CI actually ran and record its observed status. Do not claim an expected check passed.
- [ ] Return PR URL, accurate head SHA, result ZIP, handoff, and outstanding blockers. Stop on an access refusal and report the exact error without bypassing that channel.

## Dot's decision and subsequent verification

- [ ] Dot reviews the exact current head/base diff, relevant sources, actual test evidence, scope, private-data handling, and interface compatibility. A changed PR head requires renewed review.
- [ ] Dot independently reruns the applicable checks and resolves material findings. Required protection and status conditions are verified before a merge decision; an unreadable condition stays pending.
- [ ] Only dot performs the authorized merge. This module does not merge, push main, force-push, delete branches, change protection/visibility, or deploy.
- [ ] After any merge, dot reads back main's actual merge commit and files and reruns the affected integration flow. PR checks or commit creation alone do not establish accepted integration.
- [ ] Mark delivery accepted only for the exact scope dot has reviewed. A preparation increment can be accepted while real integrated demonstration remains blocked; do not collapse their states.

## Separate decisions

| Decision | Evidence/owner needed | Current treatment |
| --- | --- | --- |
| Receiver implementation and local tests | Reviewed source plus recorded local execution. | Read the current acceptance and execution records. |
| Real integrated demonstration | Actual case/run trace and independently reviewed outputs. | Unreceived dependencies keep it BLOCKED; execution remains NOT_RUN. |
| Module delivery and repository merge | Dot's review of the exact head and required checks. | PENDING until dot decides. |
| Customer acceptance | Actual customer review and explicit response. | NOT_RUN; no approval is inferred. |
| Course assessment/submission | Authorized course process and its observed result. | NOT_RUN; no submission is made here. |
| Production release | Separately scoped authorization and release evidence. | Outside this task. |

Finish the independent increment when its verifiable work and blockers are delivered. Do not wait indefinitely for other Chats or implement their modules to make this checklist appear complete.
