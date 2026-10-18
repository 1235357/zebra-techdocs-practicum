# Question-only input contract

This package contains five concise English development inputs for a question-and-clarification pilot. A model ingests only the selected record's `question` and `question_version_context`. The `case_id` associates an output with its input; envelope metadata is for the controller. No network access is needed to consume the inputs.

These inputs summarize the inspected current questions. They are not complete-code reproduction tasks or a guaranteed blind holdout. This initial freeze establishes no earlier model-run record, model performance, or success on a device.

## File and envelope

`question-only.json` is UTF-8 JSON, formatted with two-space indentation and a final LF. Its root object has exactly these four required keys:

| Key | Required value or meaning |
| --- | --- |
| `contract_version` | String `"1.0"`; identifies the shared interface. |
| `case_set_version` | String `"dw-public-dev-2026-10-18-v1"`; identifies this frozen selected input set. |
| `questions_sha256` | Lowercase, 64-character SHA-256 of the exact authoritative collection file bytes. It binds the projection to that file, which is not needed for model input and is not included in this standalone package. |
| `cases` | An ordered array of exactly five records, preserving the frozen collection order. |

Every record has exactly three required keys:

| Key | Type and meaning |
| --- | --- |
| `case_id` | A nonempty immutable string identifying the original question thread. |
| `question` | Nonempty English text expressing the reported problem as a concise paraphrase. |
| `question_version_context` | The closed context object specified below, copied without transformation from the authoritative record. |

All required keys must be present. Additional keys, duplicate JSON keys, empty strings, `NaN`, and infinity are invalid. Every nested object is closed to the keys defined here. Array order is stable. An empty array is allowed where its meaning is specified below.

## Context object

`question_version_context` always contains all ten keys below.

| Key | Type and meaning |
| --- | --- |
| `device_model` | Nonempty string or `null`; preserves the questioner's supplied model spelling. |
| `android_version` | Nonempty string or `null`; preserves the reported version. |
| `datawedge_version` | `null`, or an object containing exactly `source_label` and `value`, both nonempty strings. The supplied label is preserved. |
| `reported_datawedge_api_version` | `null`, or an object containing exactly `source_label` and `value`. `source_label` is the string `"DataWedge API version"`; `value` is a nonempty string. |
| `development_environment` | Nonempty string or `null`; records the reported development environment. |
| `profile_configuration` | Nonempty string or `null`; contains reported settings only. |
| `intent_configuration` | Nonempty string or `null`; contains reported settings only. |
| `code_facts` | Array of unique, nonempty strings describing the supplied inline code without repair or diagnosis. An empty array means no inline implementation was supplied; it does not assert that external code does not exist. |
| `input_representation` | Exactly the string `"concise_paraphrase"`. |
| `collector_omissions` | Array of unique strings from the four omission values below. An empty array means none of those omission categories was recorded. |

A reported API version does not populate `datawedge_version`. Model spellings are not expanded, and missing version labels or values are not inferred.

## Unknowns and collection omissions

`null` means the inspected current question does not establish that specific value. It never means the collector silently removed a known value. A material asset omitted or left uninspected is recorded separately in `collector_omissions`:

| Value | Meaning |
| --- | --- |
| `full_inline_code` | Full inline code is not bundled; reported implementation facts are summarized. |
| `linked_code` | Linked external code is not included or was not inspected. |
| `screenshot` | Referenced image content is not included or was not inspected. |
| `revision_history` | Earlier revisions were not inspected; the input represents the inspected current question. |

The omissions travel with each input so a model can distinguish a concise representation from a full original problem record. A request for more code or configuration may reflect collection loss, original-question incompleteness, or both. Full-code reproduction cannot be assumed when full inline code is omitted. Uninspected assets and unavailable history must not be treated as established facts.

Only the reported problem, conditions, and bounded observations belong in `question` and `question_version_context`. An attempted workaround or partial observation keeps its reported limited role; it is not an endorsed solution. The model-visible text contains no source locators, source titles, author names, responses, expected outputs, or grading content. Do not supplement it from controller-only evidence.

## Version and package semantics

The three record fields are copied exactly from the authoritative collection and retain its record order. Any change to version values or any selected record requires a new `case_set_version` and a regenerated projection and `questions_sha256`. Case IDs remain fixed for their original threads. A changed version must not silently replace inputs for an existing run record.

The standalone ZIP has exactly three regular files: `question-only.json`, `INPUT_CONTRACT.md`, and `MANIFEST.json`. The manifest uses `schema_version="1.0"` and a `files` object mapping each of the other two relative filenames to its byte count and lowercase SHA-256. It excludes itself. These file identities support integrity checking; they do not demonstrate that a model has never encountered related material or that a future evaluation is independent.
