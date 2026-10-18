# Module 07 — independent evaluation

This directory delivers the **first wave**: frozen scoring rules, evidence intake validation, and a reproducible procedure for independent review and failure analysis. **Real pilot scoring is NOT_RUN.** The two public review ledgers are intentionally empty; no model answer, score, customer result or expert approval is implied by this delivery.

## Contents

| File | Purpose |
|---|---|
| `rubric.md` | Five shared 0/1/2/UNSCORABLE dimensions, separate critical-error gate, legitimate clarification/abstention, source/version auditing and honest blinding limits. |
| `rubric-freeze.json` | The rubric identity and raw-byte hash frozen before real 03/04 outputs were received. |
| `reviews.jsonl` | Shared contract 1.0 first-review rows; currently zero bytes. |
| `review-notes.jsonl` | Paired per-dimension reasons, evidence links, disclosure limits and receipt references; currently zero bytes. |
| `intake-contract.md` | The 07-owned adapter for existing case/evidence/run/review rows, artifacts, first-review receipts and exact validator results. |
| `validate.py` | Offline, standard-library integrity and record-consistency validator. It never generates answers or scores. |
| `tests/` | Independently authored synthetic acceptance/adverse-input tests. Fictional pilot-shaped rows test a schema; they are not forum cases or actual model results. |
| `failure-analysis.md` | Five failure classes, evidence needed for attribution, incomplete-run reporting and bounded regression handoffs. |
| `disagreements.md` | Immutable first assessments, private custody, later human adjudication and retained critical disputes. |

## Run the checks

From the repository or result-ZIP root:

```bash
python -m unittest discover -s review/tests -v
python review/validate.py --bundle /absolute/path/to/intake
```

The implementation uses Python's standard library and targets Python 3.10+. The delivered test evidence identifies the interpreter actually used; other interpreter versions are not claimed tested. No dependency install, API key, model account, browser, network request or device is needed for these local checks.

The input directory must contain the documented `intake.json` and its referenced files. The six JSONL roles are distinct, their raw file bytes are hashed, and `case_set_sha256` refers to the exact frozen case file rather than a reconstructed object. The rubric hash must match the validator's installed sibling `rubric.md`. Follow `intake-contract.md` for all keys and examples of field values; the synthetic test builder illustrates complete byte-linked packets.

The validator prints JSON to stdout and does not edit the input. Exit 0 / `validation_status: PASS` means only that the supplied records passed format, reference and byte checks. `review_state: NOT_RUN` means no review rows; `RECORDED` means rows were preserved, not that they are correct. Fixture reports set `real_evaluation` to false; pilot reports leave it null pending independent inspection. Exit 2 means rejection and includes no partial quality summary. CLI argument errors use normal argument-parser behavior.

Pilot intake accepts verified original forum cases with their original `development` or `pilot_holdout` partition. A real development case may support descriptive or informed review; accepting it does not make it an unseen holdout. Official FAQ seeds and synthetic records remain excluded from pilot mode. The custodian audits selection, prior use and actual run exposure before making a comparison claim.

Validate a stable, custodian-controlled local copy. The utility detects observed symlinks and checks captured bytes, but does not create an atomic filesystem snapshot or guarantee containment if a concurrent writer replaces an already checked ancestor directory. Preserve the captured packet and prevent concurrent writes during intake.

## Receive a real pilot without losing evidence

1. Obtain 01's frozen question-only case set and selection/attempt plan, and 02's preserved official evidence, applicability audit, criteria and unresolved conflicts. Audit the criteria themselves. Keep protected answers away from generation operators until the agreed freeze.
2. Obtain 03/04's authentic exact inputs/outputs and tool/retrieval traces. Preserve the original handoff and hashes. The 07 custodian builds local audit sidecars without silently changing upstream fields or relabeling development items into holdouts.
3. Keep incomplete supplied invocations in the run inventory with INCOMPLETE audits and no scores. Keep observed empty output as an actual empty artifact with its trace. A missing file is a different observation. Planned slots have their own custody record; never invent invocation timestamps to populate a run schema.
4. Verify freeze/exposure conditions. Every declared MATCHED condition requires isolation from protected answers and score labels; intended B/C evidence is allowed. Preserve deviations and unknowns for descriptive review. Run the full-provenance validator in custodian context, separately from the opaque rater packet.
5. Give each rater the frozen question, audited criteria/evidence and citation obligation. The default obligation disclosure yields PARTIAL blinding. Preserve first reviews, notes and receipts before later disclosure; record actual qualified human review before setting expert_status to REVIEWED. A structurally valid attestation does not authenticate its author or judgment.
6. Independently inspect each score's reasoning, source/version fit and critical flag. Retain first assessments and append adjudication separately. Report the 5–8-case pilot descriptively, with separate denominators and PENDING attribution where causes cannot be distinguished.

## Ownership and integration boundary

Only `review/` is owned by this module. Shared contract 1.0 remains unchanged. The intake sidecars are a receiving adapter, not a required schema migration for 01–06. Existing repository development fixtures and retrieval checks remain development evidence. This module neither implements RAG/UI nor generates its own supposed baseline answers for independent acceptance.

Generic protocols and synthetic code may be reviewed in the module branch/PR now. Raw transcript, team screenshots, private reference answers, authentic answer-bearing records and real scores are excluded from this first-wave repository delivery. Later answer/score release follows the baseline-freeze and coordinator authorization in the task plan. A private repository does not isolate experimental conditions from its collaborators.

The coordinator checks the diff, source and test evidence, interface compatibility and real downstream behavior before acceptance. Commit existence, validator PASS, local tests or CI do not substitute for that decision. Merging and changes to main remain the coordinator's responsibility.
