# Module 07 intake contract — 07-intake-v1

This is a **07-owned receiving adapter**, not a modification of shared contract 1.0. The custodian builds it from authentic upstream handoffs. Original case/evidence/run/review rows retain their shared fields. The adapter records what was preserved and audited; a producer's declaration cannot establish execution, human expertise, source truth or blinding on its own.

## Command and report

Run `python review/validate.py --bundle /absolute/path/to/intake`. The directory contains `intake.json` and its listed files. The command reads local files and prints JSON; it performs no network access, model call, score generation or input modification. Python 3.10 or later and its standard library are the only runtime requirements.

Exit 0 and `validation_status: PASS` mean the listed records passed the structural and byte-consistency rules below. They do not certify answer quality. `review_state: NOT_RUN` means zero review rows; `RECORDED` means rows exist and remains an unauthenticated record claim. Exit 2 and `validation_status: FAIL` mean the input was rejected; no partial score-count report is emitted. A fixture report always includes `real_evaluation: false`; a pilot report uses `real_evaluation: null` because authenticity requires independent inspection.

The success report has exactly `validation_status`, `review_state`, `dataset_role`, `real_evaluation`, `counts`, `critical_error_records`, `dimension_counts`, `off_protocol_records`, and `incomplete_records`. `counts` has `cases`, `run_records`, `producer_declared_invocations`, `not_run_or_blocked` (an object with NOT_RUN and BLOCKED counts), `artifact_records` (COMPLETE and INCOMPLETE counts), `protocol` (MATCHED, DEVIATION and UNKNOWN counts), `reviewed_runs`, `review_rows`, and `pending_expert_rows`. Artifact/protocol counts are once per audit/run, whether reviewed or not. Review counts are per row; reviewed_runs is the number of distinct reviewed run IDs. BLOCKED is not assumed to prove that no invocation occurred.

`critical_error_records` contains `{run_id, reviewer}` for each true flag. `dimension_counts` has exactly the five score fields, each with integer counts under string keys `0`, `1`, `2`, `UNSCORABLE`. `off_protocol_records` contains `{run_id, protocol_status, protocol_note, exposure_status, exposure_note}` for every DEVIATION or UNKNOWN audit. `incomplete_records` contains `{run_id, record_note}` for every INCOMPLETE audit. Lists follow input order. These are counts of supplied records and recorded declarations, not verified executions, complete study coverage, independent cases or accuracy. Multiple raters remain separate; no averaging or significance calculation occurs. Planned slots and independently adjudicated comparison eligibility belong to the custodian's manual pilot report and frozen plan; unavailable counts remain unknown. The CLI never infers them from cases × 3 or from MATCHED labels.

Except for ordinary argument-parser errors, rejected bundles print exactly `{"validation_status":"FAIL","errors":[{"path":null,"message":"nonempty diagnostic"}]}` and exit 2. The diagnostic path may instead be a relevant package-relative path. Validation may stop at the first error. There is no review state, partial count report or input-error traceback. File-access failures, resource-limit excesses, invalid UTF-8/JSON, decoder recursion exhaustion and unpaired Unicode surrogates anywhere in parsed strings are rejected-input errors. JSON number tokens are limited to 256 ASCII characters; integers within that limit use Python's exact integer representation, and parsed floating values must be finite.

## Manifest

`intake.json` is one JSON object with exactly these keys:

| Key | Type / rule |
|---|---|
| `format_version` | Literal `07-intake-v1` |
| `dataset_role` | `pilot` or `fixture` |
| `case_set_path` | Relative path to UTF-8 case JSONL |
| `case_set_sha256` | Lowercase 64-digit raw-byte SHA-256; must equal the listed file hash |
| `runs_path` | Relative path to shared run JSONL |
| `evidence_path` | Relative path to shared evidence JSONL |
| `reviews_path` | Relative path to shared review JSONL |
| `review_notes_path` | Relative path to 07 review-notes JSONL |
| `run_audits_path` | Relative path to 07 run-audits JSONL |
| `files` | Object mapping every used relative file path to its lowercase raw-byte SHA-256. It excludes `intake.json` itself. |
| `baseline_freeze` | Exactly `{ "status": "PENDING" or "FROZEN", "artifact_path": null or listed path }`. FROZEN requires a nonempty artifact; PENDING requires null. |
| `rubric_sha256` | Hash of the installed `review/rubric.md`, fixing the scoring rules used for these records |

The six JSONL roles must have distinct paths and be listed. Every other referenced artifact must also be listed. Paths use relative POSIX notation. Empty paths/components, `.`, `..`, absolute paths, backslashes, colons, null bytes, symlinks and case-fold collisions are rejected. The bundle root and each used component beneath it must not be symlinks; listed objects must be regular files. A file is limited to 32 MiB; total listed bytes to 128 MiB. The only permitted read exceptions are bootstrap `intake.json` and the installed rubric at `Path(__file__).with_name("rubric.md")`; each is a regular nonsymlink file limited to 32 MiB and excluded from the listed-byte aggregate. The tool uses bounded reads, verifies all bytes once and uses that in-memory snapshot. It does not process other unlisted files or unpack archives.

Use a stable, custodian-controlled local copy while validation runs. The path checks reject symlinks present when checked; they do not create an atomic filesystem snapshot. A concurrent writer can replace an already checked ancestor directory before a file is opened. The utility does not guarantee containment against that adversarial race. Stop writers and preserve the captured bytes and manifest for independent custody review.

JSON and JSONL reject invalid UTF-8, duplicate object keys, NaN/infinity and numeric overflow. A nonempty JSONL file has exactly one object per nonblank line; blank lines are rejected, apart from the normal final line terminator. A zero-byte file is a valid empty ledger. Shared rows and 07 objects use their exact defined keys; an upstream schema difference is an adapter issue, not permission to silently reinterpret it.

## Shared rows

The shared definitions are reproduced as field lists for implementers; they remain contract 1.0:

- Case: `case_id`, `kind`, `question`, `source_url`, `source_observed_at`, `question_version_context`, `verification_status`, `partition`, `missing_facts`.
- Evidence: `evidence_id`, `case_id`, `url`, `document_version`, `observed_at`, `content_sha256`, `supported_claims`, `applicability`, `uncertainty`.
- Run: `run_id`, `case_set_sha256`, `case_id`, `condition`, `model_display_name`, `model_exact_version`, `started_at`, `settings`, `input`, `output`, `tool_access`, `status`, `latency_ms`, `cost`.
- Review: `run_id`, `reviewer`, `technical_correctness`, `citation_support`, `version_fit`, `clarification`, `uncertainty`, `critical_error`, `rationale`, `expert_status`.

Follow the supplied contract enums exactly: case kind `forum_real | official_faq_dev | synthetic_fixture`; verification `VERIFIED | PENDING | BLOCKED`; partition `development | pilot_holdout`; conditions `A_question_only | B_given_evidence | C_retrieval`; run status `PASS | FAIL | NOT_RUN | BLOCKED`; expert state `PENDING | REVIEWED`. Scores must be integers 0, 1 or 2 (not bool or float), or literal `UNSCORABLE`. `critical_error` is a boolean. Unknown optional exact model version, cost, latency and evidence digest are null. Present latency/cost are finite nonnegative numbers excluding booleans. Settings/context are JSON objects. Text fields are nonempty unless explicitly allowed below; list fields contain nonempty strings. Dates are ISO-8601 timestamps with an explicit UTC offset or `Z`. URLs are HTTP(S) with a hostname.

`source_url` and `source_observed_at` may be null together. `model_exact_version` is null or nonempty text. Run input/output are exact strings, including an empty string when the audit distinguishes missing capture from observed empty output. Never strip or normalize actual content; explanatory text must contain non-whitespace characters. `tool_access` describes intended or observed access truthfully. Empty arrays and empty settings/context objects are structurally valid, but manual review must check that unknown settings were explicitly documented and that facts required for a proposed comparison are present. Do not invent a `started_at` for an unexecuted planned slot; the manual plan can retain that slot without manufacturing a shared run row.

Case IDs, evidence IDs and run IDs are unique. Each evidence/run case reference resolves. Review identity is the pair `(run_id, reviewer)`; multiple independent raters are allowed. Every run's case-set hash equals the manifest's raw frozen case-file hash. Pilot mode admits only `forum_real`, `VERIFIED` cases with nonnull source URL and observation time. Their original partition may be `development` or `pilot_holdout` and must be preserved. Genuine development cases can support descriptive or informed review; their acceptance does not establish an unseen holdout, blinding or controlled comparison. Those judgments use the frozen plan and actual exposure/protocol evidence. Fixture mode admits only `synthetic_fixture`, `development` cases and explicitly forbids a real-evaluation claim. Neither official FAQ development seeds nor synthetic rows become genuine pilot cases. The CLI does not relabel cases or infer holdout eligibility from an accepted packet.

## Run-audits JSONL

There is exactly one audit for every producer-declared PASS/FAIL run and none for NOT_RUN/BLOCKED records. Preserve every supplied invocation, including an invocation with lost artifacts, rather than changing its status or dropping it from the denominator. An audit has exactly:

| Key | Type / rule |
|---|---|
| `run_id` | Existing PASS/FAIL run ID |
| `record_status`, `record_note` | COMPLETE or INCOMPLETE, plus a nonblank account of what was actually preserved and missing |
| `question_sha256` | SHA-256 of the frozen case's exact question UTF-8 bytes; it does not by itself prove those bytes were used by the model |
| `input_mode`, `output_mode` | Each `INLINE` or `FILE` when its path exists; null when the path is null |
| `input_path`, `output_path` | Listed artifacts preserving exact actual content, or null for unavailable complete capture |
| `tool_trace_path` | Listed observed tool-access trace, or null if unavailable; a COMPLETE no-tool condition still has an explicit actual trace |
| `protocol_status` | `MATCHED`, `DEVIATION` or `UNKNOWN` |
| `protocol_note` | Nonempty explanation, including actual prompt/fact/settings/time comparability or the missing evidence |
| `exposure_status` | `ISOLATED`, `EXPOSED` or `UNKNOWN`, referring to prohibited reference answers, scoring labels and excluded generation context **at invocation time**. Evidence explicitly allowed in B/C is not prohibited exposure. |
| `exposure_note` | Nonempty account of the exposure boundary and its limits |
| `retrieval_status` | `COMPLETE`, `INCOMPLETE` or `NOT_APPLICABLE` |
| `retrieval_path` | Listed retrieval-capture path, or null |
| `reference_status` | `READY`, `PENDING` or `CONFLICTED`; this is the custodian's recorded audit state |
| `reference_path` | Listed reference-criteria/audit artifact, or null |
| `evidence_paths` | Object mapping evidence IDs for this case to their exact listed source-snapshot paths |

For INLINE, the shared run string equals the artifact's exact UTF-8 text. For FILE, the shared run string equals the relative artifact path. A null path requires a null mode and empty shared string. COMPLETE requires input/output/tool-trace paths; input and tool-trace artifacts are nonempty. An exactly empty output artifact is allowed when the preserved trace establishes an observed zero-byte response or failure; the parser verifies the artifact and binding, while a human verifies that interpretation. An unavailable output instead has a null path. Preserve cropped/partial leads as separate listed files, describe them in record_note and never pass them off as complete output. INCOMPLETE records may retain available paths, but cannot have shared review rows. Their presence does not reject other structurally valid records. The trace is an actual preserved record, not a newly invented no-tool declaration.

A MATCHED run in every condition requires COMPLETE record status and ISOLATED protected-answer exposure. EXPOSED or UNKNOWN records remain under DEVIATION or UNKNOWN for individual descriptive analysis. Non-C runs use NOT_APPLICABLE retrieval with a null retrieval path. C uses COMPLETE or INCOMPLETE; COMPLETE requires a nonempty capture artifact, while INCOMPLETE may preserve a partial capture or null. MATCHED C requires COMPLETE retrieval. A complete zero-hit retrieval log is valid; a bare URL is not a complete capture even if its JSON is valid. The validator cannot determine that semantic distinction.

READY requires a nonempty reference artifact and means that artifact records audited criteria for the specific dimensions/claims assigned numeric scores. It may explicitly leave other dimensions conflicted or unknown; those dimensions remain UNSCORABLE. For example, a preserved misquotation can justify citation 0 while actual product behavior remains unresolved. PENDING/CONFLICTED mean no technical/citation/version numeric judgment has yet been cleared. Every mapped evidence ID must belong to the run's case, have a nonnull `content_sha256`, and match the exact source bytes. Numeric technical/citation/version scores require READY, and every evidence ID used by a note must resolve through this run's captured evidence mapping. READY does not imply that all behavior is resolved or that a human expert approved the record. Never overwrite the original conflicting reference.

## Review-notes JSONL

There is exactly one notes row per shared review and no orphan notes. Its exact keys are:

| Key | Type / rule |
|---|---|
| `run_id`, `reviewer` | Same pair as the shared review |
| `reviewed_at` | Time this first assessment was frozen, as a timezone-aware ISO-8601 timestamp |
| `first_review_receipt_path` | Listed JSON receipt binding this first review and notes, as defined below |
| `dimensions` | Object keyed by exactly the five shared score fields |
| `critical_error_note` | Nonempty explanation of an established critical error, or why none was established plus any unassessed area |
| `blind_status` | `BLINDED`, `PARTIAL` or `OPEN` |
| `blind_limitations` | Nonempty description; avoid claiming that opaque labels alone prove blindness |
| `expert_attestation_path` | Listed JSON artifact for REVIEWED; null for PENDING |

Each dimension object has exactly `reason` (nonblank text), `evidence_ids` (array of unique nonempty evidence-ID strings for this run) and `artifact_paths` (array of unique nonempty listed-path strings). Every dimension must cite the run's output path. Numeric technical/citation/version notes must additionally cite the run's READY reference path. A missing-evidence or non-applicability reason for UNSCORABLE is required and checked manually; the parser only checks a nonblank reason. Blank rationales and missing links fail, but plausible prose is not a proof of entailment.

The receipt has exactly `run_id`, `reviewer`, `reviewed_at`, `rubric_sha256`, `review_sha256`, `notes_sha256`, `unblinded_at`, `custody_note`. IDs/time match the notes/review; rubric hash matches the manifest. Review/notes hashes are SHA-256 of their individual parsed objects serialized with Python `json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))`, UTF-8, no trailing newline. This binds the entire first assessment including the critical flag and notes. `unblinded_at` is a timezone-aware time or null when no later full disclosure is recorded/its time is unknown, with the situation explained in nonblank custody_note. For BLINDED/PARTIAL claims, a known full-disclosure time must be strictly after reviewed_at. OPEN reviews may record earlier disclosure. Timestamps and custody statements remain unauthenticated until inspected.

Preserve the first ledger/notes/receipt packet as an immutable private archive before disclosure. Keep each reviewer's first row in the shared ledger; do not overwrite it after disagreement. Later adjudication is a separate append-only custody/disagreement record referring to the first packet hashes, as specified in `disagreements.md`; the CLI counts first-review records, not final adjudicated decisions. A new rubric uses a separate bundle. The baseline-freeze receipt and first-review receipt serve different stages and are not interchangeable.

REVIEWED requires an attestation JSON object with exactly `run_id`, `reviewer`, `reviewer_role`, `reviewed_at`, `decision`, `scope`. IDs must match the review; role and scope are nonempty; date is timezone-aware; decision is `CONFIRMED` or `REVISED`. A real qualified person's review must exist before producing this record. A file with these fields merely passes a format check and does not authenticate the reviewer, qualification or decision.

Reviews are rejected for NOT_RUN/BLOCKED runs, INCOMPLETE artifacts, or a PENDING baseline freeze. A valid actual run with a protocol deviation may be reviewed, but its deviation remains in the report and prevents a matched-comparison claim. Zero reviews produce NOT_RUN even when files, tests or invocation metadata pass validation. No UNSCORABLE placeholder review is generated for a nonexistent run.

## Minimum handoff and release order

01 supplies the frozen question-only JSONL, original-case source/observation context, partitions and hashes. 02 supplies preserved official evidence, version applicability, unresolved conflicts and reference criteria. 03/04 supply exact run rows, actual input/output, tool/retrieval records, source hashes and exposure/attempt records. The 07 custodian records any adaptation rather than rewriting upstream originals.

Before runs are frozen, share only generic rules and synthetic test code. Keep answer-bearing reference/audit/score files private until the coordinator's release condition is satisfied. The validator does not publish or enforce access permissions. Use an opaque review packet for raters; run this full-provenance intake check in the custodian context, since it contains condition and model metadata.
