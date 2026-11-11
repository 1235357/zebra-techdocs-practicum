# Additive source-reviewed editorial research

One new record, ZF-309748b7f64d03ca, maps a public forum question about rapid
power-button pause/resume to four current DataWedge 11.0 references and a
localized documentation insertion. It is not a verified answer, device repair,
held-out test, new model evaluation or official Zebra edit.

The original-question container was checked against a pinned public archive.
The current direct forum fetch returned 403. Current 11.0 documentation is not
proof of a historical revision or exact installed patch. The guide already
addresses rapid transitions; the proposal consolidates state conditions,
temporary parameter lifetime and profile filtering, rather than claiming that
support or guidance is absent.

`scanner-state.json` contains reviewed provenance, short original excerpts,
source receipts, proposed wording, diagnostic checkpoints and explicit limits.
`scanner-state-question.json` is an independent question-only paraphrase and
reported/unknown context. Neither file contains full forum/reply bodies, raw
source captures, author identities, private transcripts or customer material.
Public availability does not establish a general training license.

Run from repository root:

- `python -B research-platform/tools/build_scanner_state_case.py --check`
- `python -B research-platform/tools/build_scanner_state_case.py --questions --check`

The `--questions` path reads only the separately pinned question input. It
never reads the complete record, official sources or proposed wording. This is
input isolation, not blinding: the research question has already been examined.
The complete build validates both inputs before writing fixed static outputs.
Raw and canonical pins intentionally require source review before a future
record, field, quote or status can be added. This is a bounded first batch,
not an automatic collection or Q&A-admission system.

Exact public GET routes:
- `/documentation-proposals/scanner-state/`
- `/research-cases/`
- `/research-cases/evidence.json`
- `/research-cases/question-only.json`

The previous frozen dataset, seven-case API workspace, seven original proposal
articles, Enterprise Browser page and historical comparison reports are
preserved. The dated queue snapshot remains historical, not live progress.
This collection contributes one reviewed editorial record. It does not claim
that all collected cases have been converted. SDK/device execution, reader
study and model evaluation for this increment remain NOT_RUN.
