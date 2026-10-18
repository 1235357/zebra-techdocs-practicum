# Module 03 — bounded review and verification disposition

## Delivery decision

The offline preparation, recording, validation and pair-comparison increment is
ready for a **draft PR and coordinator review**. Real model execution remains
`NOT_RUN`, with **0 real records** and a zero-byte `runs.jsonl`. Neither software
checks nor this review establish answer quality, a treatment effect, C retrieval
integration, hardware behavior or customer acceptance.

## Input and design boundary

The task release is `Zebra_03_Task_v1.1.zip` (SHA-256
`a9109efd3050fb545c4faf7d22b1883668415dc70cbe5a9affbc66120eba7f79`). The shared
contract remains `1.0` (SHA-256
`3da0e49f749d77bd38acf2e3b12fe206939068e57c82baca22823411654cce1b`).
Only the `baseline/` module directory is submitted. The development FAQ seed was
handled as opaque bytes for package integrity; its answers were not read as
baseline input. The authoring Chat is not a blind experimental model. Raw meeting
material, task packages, private source/review context, screenshots, reference
answers and customer data are excluded from the repository increment.

A first frozen design received independent comprehension and criticism feedback.
Exact prompt boundaries, treatment/control equality, unknown metadata and the
structure of truthful visible transcripts required clarification before
implementation. The revised frozen design received separate comprehension,
criticism and readiness reviews. The coordinator of this module reconciled the
comprehension result before accepting readiness.

This was a **manual EGM review workflow** with hash-bound files and fresh reviewer
contexts. No optional executable EGM gate was run or claimed as passing. Private
source-study and full review context remain outside the submitted product; this
file reports the bounded disposition rather than reproducing them.

## Independent roles and actual observations

| Stage | Scope | Actual disposition |
| --- | --- | --- |
| Revised design | Separate fresh comprehension, criticism and readiness reviews of the frozen design and contract | No remaining design blockers after reconciliation |
| Documentation review | README, protocol, declared status, empty ledger, frozen design and unchanged shared contract | No material documentation/interface issues |
| Test authorship | Frozen specification and accepted clarifications; implementation was not read or executed before the test file was frozen | Independent black-box tests authored, then handed to the main executor |
| Software execution | Main executor ran the frozen suite and two CLI checks | 36 unittest tests passed; all three commands exited 0 |
| Final implementation review | A fresh reviewer checked the complete recorder, protocol, contract, test source and actual logs against 15 hash-frozen files | No material blockers within the reviewed scope |
| Final reviewer's independent command | Read-only validation of the production ledger | Integrity PASS, experiment NOT_RUN, run count 0 |

The final implementation reviewer reconciled every test method with its successful
log entry and checked the command-log and source digests. That reviewer did not
rerun the full suite or independently authenticate its historical execution.
After that review, only this disposition and software-status documentation were
finalized; the recorder, protocol, README, test source and raw software logs were
unchanged.

## Reproducible software verification

From the repository root:

```bash
python -B -m unittest discover -s baseline/tests -p 'test_*.py' -v
python -B baseline/record_run.py validate --runs baseline/runs.jsonl
python -B baseline/record_run.py --help
```

The first frozen acceptance attempt ran on **Python 3.12.14 / Linux** and reported
**36 tests, OK**. The three exit codes were **0, 0, 0**. The production ledger
remained empty and both source digests were unchanged before and after execution.
Commands, timestamps, elapsed times, environment and raw-log digests are recorded
in [tests/results.json](tests/results.json), with logs under `tests/logs/`.

| Frozen source | SHA-256 |
| --- | --- |
| `record_run.py` | `1dffa619b2d653b01c0bcf47974166c16d3eea43e423022ee6f170dd1b5967ee` |
| `tests/test_record_run.py` | `7452440dea86bec180a407d11a074f394069be067a1320decd0370e674edda51` |

The tests exercise the normal prepare/record/validate/compare flow and adverse
cases involving prompt/evidence separation, strict JSON, malformed metadata,
unknown controls, hidden system context, tool use, session reuse, errors, extra
rounds, changed facts, duplicate IDs, artifact tampering with recomputed hashes,
locks, orphans, unchanged old CRLF rows, symlinks and unsafe paths. Manufactured
questions, excerpts, answers and model metadata exist only in temporary software
fixtures. Simulated live-shaped attestations test the actual-mode parser and
comparator, and are explicitly **not real model execution evidence**.

## Retained limits and acceptance conditions

The final review found the required staged artifact publication, exclusive lock,
old-ledger preservation, atomic replacement and scoped cleanup in source. OS
publication, fsync, cleanup and crash/power-loss failures were **not
failure-injected** in the supplied tests. Claims remain limited to cooperative
local use, with no general power-loss durability guarantee. Python versions and
operating systems other than the recorded environment were not executed here.

Hashes and reconstruction check internal consistency. They cannot authenticate
operator claims, a provider export, an official source's truth, exact model
identity, hidden context, session exposure or when an experiment plan was frozen.
`controlled_candidate` always requires human evidence review; ledger `PASS` is
execution/capture completion, not an answer score. Module 07 retains technical
scoring responsibility.

Before real experiments, the coordinator must supply the frozen public real
question-only cases and hash shared with module 04, separately reviewed official
original excerpts, frozen known-user facts where available, a selected authorized
model surface, and predeclared paired order/replicates and independent scoring.
Those dependencies are recorded in [status.json](status.json). The coordinator
must independently review the exact PR head, re-run applicable checks and decide
whether to merge. This disposition does not accept the integrated project.
