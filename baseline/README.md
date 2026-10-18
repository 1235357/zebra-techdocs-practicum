# Module 03 — offline model baselines

This module prepares A/B requests, records supplied model transcripts, verifies
their local evidence, and reports whether an A/B pair has sufficiently documented
controls for human review. It uses Python 3.10+ and the standard library.

**Delivery state: real model experiments are `NOT_RUN`.** `runs.jsonl` is an
intentional zero-byte ledger. The upstream frozen question-only cases, reviewed
official excerpts and selected authorized model surface have not been supplied.
`tests/results.json` reports software checks separately from model execution.

## Start here

From the repository root:

```bash
python baseline/record_run.py --help
python baseline/record_run.py validate --runs baseline/runs.jsonl
python -m unittest discover -s baseline/tests -p 'test_*.py' -v
```

The empty-ledger validation reports `integrity: PASS`, `experiment: NOT_RUN` and
`run_count: 0`. A missing ledger is an error. Tests create manufactured inputs
only in temporary directories and must leave the production ledger empty.

Read [protocol.md](protocol.md) before a real run. It defines the exact prompt,
local adapter formats, observation limits, capture fields and comparison rules.
The shared project contract remains version `1.0`.

## Real-run commands after inputs are approved

Replace the uppercase tokens with coordinator-supplied paths, IDs and raw-byte
SHA-256 values. Run the model separately on an already authorized surface.

```bash
python baseline/record_run.py prepare \
  --cases CASES.jsonl --case-set-sha256 CASES_SHA256 \
  --case-id CASE_ID --condition A_question_only --out request-A.json

python baseline/record_run.py prepare \
  --cases CASES.jsonl --case-set-sha256 CASES_SHA256 \
  --case-id CASE_ID --condition B_given_evidence \
  --evidence EXCERPTS.jsonl --evidence-sha256 EXCERPTS_SHA256 \
  --out request-B.json

python baseline/record_run.py record \
  --bundle request-A.json --capture actual-A.json --runs baseline/runs.jsonl
python baseline/record_run.py record \
  --bundle request-B.json --capture actual-B.json --runs baseline/runs.jsonl

python baseline/record_run.py validate --runs baseline/runs.jsonl
python baseline/record_run.py compare --runs baseline/runs.jsonl \
  --run-a RUN_A_ID --run-b RUN_B_ID
```

For approved frozen clarification facts, pass the **same** `--facts FACTS.jsonl
--facts-sha256 FACTS_SHA256` to both prepare commands. Without facts, both use the
same explicit unknown-information reply defined in the protocol.

Send only `bundle.messages` to the experimental model. The entire request bundle
contains audit snapshots and other cases; it is not a model prompt. Use a separate
fresh session for each attempt and retain every attempt and visible turn.

## What the outputs mean

| Output | Meaning |
| --- | --- |
| Ledger `PASS` | A completed model execution was supplied and captured consistently. It is not an answer score. |
| Ledger `FAIL` | A supplied actual attempt ended with a model error. The error and any visible turns are retained. |
| Validation `PASS` | The saved bytes, hashes, fields and derivations are internally consistent. |
| Pair `controlled_candidate` | Recorded controls satisfy this protocol's mechanical comparison checks; independent human evidence review remains required. |
| Pair `observational_only` | A reason such as unknown settings, hidden system prompts, contamination, changed facts or incompatible scheduling limits the comparison. |
| Experiment `NOT_RUN` | There are no real model records. This is the delivered state. |

Hashes and origin labels cannot prove that a model was called, that source text
is true, or that a model's hidden context was clean. Keep the original export or
local evidence referenced by the operator. Module 07 owns technical scoring.

## Module boundary

Only `baseline/` is owned by Task 03. The local evidence excerpt format is an
explicit question-context adapter, not the shared gold/evidence object from
Task 02. Modules 04 and 07 should use the identical frozen case-set bytes/hash and
the recorded run IDs. This increment does not implement C retrieval, execute
models, purchase API access, deploy a service or modify shared CI.

See [status.json](status.json) for dependency state, [review.md](review.md) for
bounded review disposition, and [tests/results.json](tests/results.json) for
actual software verification evidence. Branch submission is subject to the
coordinator's independent PR review and merge decision.
