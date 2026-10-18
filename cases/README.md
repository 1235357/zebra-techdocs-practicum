# Module 01: public DataWedge development questions

This module provides five traceable developer questions for an initial question-and-clarification pilot. The selected records are original Stack Overflow posts about DataWedge software on mobile computers/tablets. They are not Zebra Developer Forum cases or supplied customer tickets. Acceptance of this source-population substitution remains `PENDING`.

The fixed case order is:

| Order | Case ID |
| --- | --- |
| 1 | `DW-SO-69180232` |
| 2 | `DW-SO-67463829` |
| 3 | `DW-SO-63054714` |
| 4 | `DW-SO-76280041` |
| 5 | `DW-SO-58771736` |

All five records have `kind=forum_real`, `verification_status=VERIFIED`, and `partition=development`. The three existing official-FAQ development questions and three documentation-derived probes are separate catalog entries and do not contribute to this five-case count. Blocked, excluded, and synthetic test records are also uncounted.

## Use the appropriate input view

- [questions.json](questions.json) is the authoritative collection. It retains the shared nine-field case interface, including provenance and original-question missing facts.
- [question-only.json](question-only.json) is the deterministic model-input projection. Each record contains only `case_id`, `question`, and `question_version_context`. A model receives only that record's `question` and `question_version_context`; its ID is for matching outputs.
- [INPUT_CONTRACT.md](INPUT_CONTRACT.md) defines the complete input envelope, context fields, unknowns, and omissions. It also accompanies the separately delivered question-only ZIP.
- [source_observations.json](source_observations.json), [case_inventory.json](case_inventory.json), and [dedup.csv](dedup.csv) record provenance, selection, and bounded duplicate comparisons. [blocked_sources.md](blocked_sources.md) records access limitations and missing materials.

The English question text is a concise paraphrase. Reported conditions and code facts are preserved without repair or diagnosis. Full inline code and any uninspected linked code, screenshots, or revision history are disclosed through `collector_omissions`. These inputs support a concise development pilot, not complete-code reproduction scoring. Clarification requests can reflect collection loss as well as information absent from the original question.

`VERIFIED` means the original full source was opened, the complete current question and inline code were read, populated conditions have source locations, and a manual problem-only comparison and omission record exist. It does not establish technical correctness, answer authority, device success, or fidelity to an unavailable first historical revision. Public-source exposure and the development partition do not establish a blind holdout.

## Versions and validation

The frozen values are `contract_version="1.0"` and `case_set_version="dw-public-dev-2026-10-18-v1"`. The projection's `questions_sha256` binds the exact bytes of `questions.json`. Any version change or edit to a selected record requires a new case-set version and regenerated projection/hash. Case IDs retain their original-thread identity. Additions or substitutions require a new design revision.

Run both commands from the repository root with Python 3:

```bash
python3 cases/validate_cases.py
python3 -m unittest discover -s cases/tests -v
```

The validator and tests use the Python standard library. The validator reads this module's local JSON/CSV files and does not need network or model access. It checks structural and data-integrity rules; source fidelity and disguised answer content still require manual review.

Actual local execution outcomes belong in [tests/results.json](tests/results.json) and [tests/validation.log](tests/validation.log). Local validation is separate from model runs, device checks, CI, and client acceptance. Team-wide deduplication remains `PENDING` because team comparison materials are unavailable.
