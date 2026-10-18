# Receiving regression before the v3 implementation change

## Frozen authority

Verified private/frozen-design-v3/FROZEN.json SHA-256:

`5e5ec6628213d285be9cb41d2841ba94a5a1d7ed5c40569e326d0d68b1e5180f`

Read REVISION_SCOPE.md, the complete intake-contract.md and the complete README.md; each matched its entry in that verified manifest. The bounded change admits VERIFIED forum_real cases with source context under their original development or pilot_holdout partition. It changes neither score anchors nor exposure gates.

The test author did not read validator implementation or code-review verdicts, edit production code, alter the rubric, or use network/GitHub. The pre-fix production hash below was supplied by root, not independently read by this worker:

`590117945c44d1a933e4a520e09e1e4e75819506a38a58bc337798c26f89318d`

## Test changes

Added exactly these three methods to ValidateContractTests:

1. test_receiving_verified_development_preserves_partition_and_raw_bytes
2. test_receiving_informed_development_first_reviews_retain_deviations
3. test_receiving_development_matched_positive_controls_and_exposure_gates

Updated test_dataset_role_rejects_wrong_case_kind_partition_or_status by removing the obsolete development-partition rejection. Added/retained negative controls for official FAQ, synthetic and unverified pilot rows and the fixture-only synthetic/development boundary, plus a valid fixture-mode control.

The new receiving tests pair development examples with otherwise equivalent pilot_holdout controls. They verify preserved question/case bytes, source bytes and hashes, unchanged partition, null real_evaluation, retained first-review receipts, per-dimension partial-reference counts and explicit off-protocol records. The exposure-gate test first requires a valid ISOLATED MATCHED control for each A/B/C condition, then rejects EXPOSED and UNKNOWN. Every source, case, answer, review and attestation is overtly fictional; no real forum or evaluation result is represented.

Total suite methods after the change: 60.

## Exact source identities

| File | SHA-256 |
|---|---|
| review/tests/test_validate.py | 1f055076b1cde7ea58fdeb175f9d0129d065ce201513ac867c930ec6bd9ae61c |
| review/tests/_fixtures.py | b6ec6f0ea1a0272d8b44993251bac17212eff31a2106d9dd10382d13eec54525 |

These hashes were identical immediately before and after the pre-fix run. No expectations were altered after that run.

## Targeted pre-fix run

Working directory: /workspace/scratch/cff78252f7f0/module07

```bash
python -m unittest review.tests.test_validate.ValidateContractTests.test_receiving_verified_development_preserves_partition_and_raw_bytes review.tests.test_validate.ValidateContractTests.test_receiving_informed_development_first_reviews_retain_deviations review.tests.test_validate.ValidateContractTests.test_receiving_development_matched_positive_controls_and_exposure_gates review.tests.test_validate.ValidateContractTests.test_dataset_role_rejects_wrong_case_kind_partition_or_status -v
```

Actual executable, full Python version, platform, timestamps, argv, source hashes, frozen-spec hashes and log hashes are recorded in receiving-regression-before.json. Raw process streams are preserved separately and unchanged in receiving-regression-before.stdout.log and receiving-regression-before.stderr.log.

Observed result: exit 1; “Ran 4 tests in 0.073s”; “FAILED (errors=10)”.

All ten errors are the specific old receiving decision:

```text
review.validate.ValidationError: pilot requires verified real forum holdout cases with source context
```

They consist of:

- One development case/source preservation probe.
- Six development first-review probes: A/B/C, each under DEVIATION/EXPOSED and UNKNOWN/UNKNOWN.
- Three development ISOLATED/MATCHED positive controls: A/B/C.

The equivalent holdout controls passed, including their first-review artifacts and exposure gates. The updated exclusion/fixture-boundary method passed. This isolates the old partition restriction instead of mistaking an unrelated malformed packet for the intended regression.

The development EXPOSED/UNKNOWN rejection checks were intentionally not reached after their positive ISOLATED control failed. Their pre-fix state is therefore not claimed as successful development exposure validation; root must exercise them after the receiving fix.

No broad suite was rerun. These are synthetic structural regression results, not model-answer scores or evidence that real cases, qualified expert reviews, or controlled comparisons exist.
