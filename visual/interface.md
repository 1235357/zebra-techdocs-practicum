# Frozen local interface v2

This specification is complete for module06. It reproduces the relevant supplied contract v1.0 case/evidence fields and defines only local additions. No external contract must be fetched. Every field below is required; no additional keys are permitted within these specified objects. String means nonempty UTF-8 text unless null/empty is explicitly allowed. String arrays contain unique nonempty strings; timestamps are ISO8601 UTC `YYYY-MM-DDTHH:MM:SSZ`. A raw web HTML hash is unavailable and must remain null. A digest of our paraphrase is not a substitute.

## source-map.json root

| Key | Type / value |
|---|---|
| schema_version | integer 1, not boolean |
| contract_version | string `1.0` |
| case | case object below |
| diagram_semantics | string `containment` |
| evidence | five evidence objects S1–S5, in that order |
| claims | eight claim objects C1–C8, in that order |
| nodes | seven node objects from the node table, in that order |
| edges | six edge objects E1–E6, in that order |
| empirical_status | fixed object below |
| dependency_status | fixed object below |

Case fields (from supplied contract): `case_id` string `DW-DEV-VISUAL-SETCONFIG-001`; `kind` string `official_faq_dev`; `question` string exactly as design.md; `source_url` string S4 URL; `source_observed_at` string `2026-10-18T18:39:58Z`; `question_version_context` object below; `verification_status` string `VERIFIED` (means the cited documentation concept is verified, not a device test); `partition` string `development`; `missing_facts` string array naming installed version, target hardware/Android/scanner configuration, actual payload/behavior and absent formal module02 case.

`question_version_context` has exactly `document_versions` string array `["6.5","6.6","15.0"]`, `multi_plugin_min_version` string `6.6`, `legacy_single_bundle_version` string `6.5`, and `installed_version` null.

Evidence fields (from supplied contract): `evidence_id` string S1–S5; `case_id` the same case ID; `url` the exact source-brief URL; `document_version` its exact version string; `observed_at` string `2026-10-18T18:39:58Z`; `content_sha256` null; `supported_claims` string array of claim IDs; `applicability` string explaining the supported document/version scope; `uncertainty` string array (may be empty). One local additional field is required: `section` string giving the supplied human-readable locator. Supported claims: S1 and S4 each C1–C6; S2 and S3 each C7; S5 C8. S3 supports the multi-plugin version part of C7, while S2 supports its legacy form/ACTION part; neither is claimed to support the whole combined claim alone.

Claim fields: `id` C1–C8; `text` concise paraphrase of the inventory below; `evidence_ids` exact array below; `applicability` string; `visual_locator` `#claim-Cn`; `text_locator` `#cn`. SVG has a group `id="claim-Cn"` with `data-claim="Cn"` for each claim; the ID need not be a large visible label, but a small visible Cn tag is encouraged. Text uses a heading beginning `### Cn`. Evidence IDs must be visible next to arrows and boundary notes. Human review checks substantive text, not just IDs.

Node fields: `id` and `label`, both strings. SVG must use exactly those node IDs on groups and display the exact label text (line breaks may vary). Additional descriptive text is permitted only if it does not introduce a new technical claim absent from the textual control.

| Node id | Exact visible label |
|---|---|
| intent | Request Intent |
| main | Main Bundle |
| plugin-array | Plugin Bundle array |
| barcode-plugin | BARCODE plugin Bundle |
| intent-plugin | INTENT plugin Bundle |
| barcode-params | BARCODE parameter Bundle |
| intent-params | INTENT parameter Bundle |

Edge fields: `id`, `from`, `to`, `relation`, `key`, `claim_id`, `evidence_ids`, `applicability`. All are strings except `key` permits null and `evidence_ids` is a string array. `applicability` is exactly `multi_plugin_diagram_6.6_plus` for every edge. Arrays are order-sensitive. The reference table below is normative independently of agreement between the two authored artifacts.

| id | from | to | relation | key | claim_id | evidence_ids |
|---|---|---|---|---|---|---|
| E1 | intent | main | extra_contains | com.symbol.datawedge.api.SET_CONFIG | C1 | [S1,S4] |
| E2 | main | plugin-array | key_contains | PLUGIN_CONFIG | C2 | [S1,S4] |
| E3 | plugin-array | barcode-plugin | array_member | null | C3 | [S1,S4] |
| E4 | plugin-array | intent-plugin | array_member | null | C4 | [S1,S4] |
| E5 | barcode-plugin | barcode-params | key_contains | PARAM_LIST | C5 | [S1,S4] |
| E6 | intent-plugin | intent-params | key_contains | PARAM_LIST | C6 | [S1,S4] |

SVG `data-from`, `data-to` and `data-relation` equal those exact values. `data-evidence` is the space-separated string `S1 S4` for all six arrows. The visible source label may say `S1, S4`. There are no other marker-bearing elements; any geometric connector without a marker is also manually checked to avoid untracked technical relationships. Decorative rules may not imply a relationship.

## Shared claim inventory

| id | Required meaning in both diagram and text | Evidence |
|---|---|---|
| C1 | Request action is com.symbol.datawedge.api.ACTION; its com.symbol.datawedge.api.SET_CONFIG extra contains the main Bundle. | S1,S4 |
| C2 | The illustrated 6.6+ multi-plugin request stores a Plugin Bundle array under PLUGIN_CONFIG in the main Bundle. This is the illustrated multi-plugin form, not a claim that every one-plugin example must use an array. | S1,S4 |
| C3 | One array member is a plugin Bundle identified by PLUGIN_NAME=BARCODE. | S1,S4 |
| C4 | The other shown array member is a peer Bundle identified by PLUGIN_NAME=INTENT. | S1,S4 |
| C5 | BARCODE's parameter Bundle is nested under PARAM_LIST in the BARCODE plugin Bundle. | S1,S4 |
| C6 | INTENT's parameter Bundle is nested under PARAM_LIST in the INTENT plugin Bundle. | S1,S4 |
| C7 | In 6.5, PLUGIN_CONFIG holds one plugin Bundle and each plugin needs its own request; both requests use the same com.symbol.datawedge.api.ACTION string. Multi-plugin configuration in one request is added in 6.6. | S2,S3 |
| C8 | RESULT reports operation success/failure. It does not alone verify individual scanner-input/intent-output parameters or actual scanning/output behavior; validate actual behavior on the target device. No stronger positive guarantee is inferred. | S5 |

Graph presentation is intentionally incomplete: no profile mode, parameter values, application association or device-specific executable request. The visible caption in both formats must disclose this and that arrows represent containment, not execution order. A same-content presentation comparison remains editorial until people are tested.

## Honest status fields

`empirical_status` has exactly these keys, each value the literal `NOT_RUN`: `model_baseline`, `vlm_comparison`, `device_validation`, `human_comprehension`, `video_render`, `cross_module_e2e`, `customer_acceptance`.

`dependency_status` has exactly `module02_formal_case` with value `BLOCKED`. This blocks formal case integration, not the development documentation deliverable. Structural/render/editorial results belong to actual test evidence rather than these empirical-status fields. A future task that executes an experiment must revise this frozen contract with actual records; the current checker cannot certify that future task.

## Timeline and subtitle serialization

Exactly six top-level scenes and twelve cues. Milliseconds are nonnegative integers, not booleans. A timestamp denotes elapsed time from start; these are planned production timings, not measured video runtime. Subtitle indices are 1–12; use strict SRT timestamp syntax. First cue starts at 0; no gaps or overlaps; final cue ends at 75000 ms. Each cue contains actual draft text and must stay wholly within its assigned scene. Empty cues fail.

| Scene | start_ms | end_ms | cue IDs | cue boundary inside scene | claims | evidence |
|---|---:|---:|---|---:|---|---|
| scene-1 | 0 | 10000 | [1,2] | 5000 | [] | [] |
| scene-2 | 10000 | 24000 | [3,4] | 17000 | [C1] | [S1,S4] |
| scene-3 | 24000 | 38000 | [5,6] | 31000 | [C2,C3,C4] | [S1,S4] |
| scene-4 | 38000 | 52000 | [7,8] | 45000 | [C5,C6] | [S1,S4] |
| scene-5 | 52000 | 65000 | [9,10] | 58500 | [C7] | [S2,S3] |
| scene-6 | 65000 | 75000 | [11,12] | 70000 | [C8] | [S5] |

The storyboard contains one fenced JSON array between literal `<!-- timeline:start -->` and `<!-- timeline:end -->` comments. Each scene object has exactly `id`, `start_ms`, `end_ms`, `cue_ids`, `claim_ids`, `evidence_ids`. All fields match the table. This machine-readable timeline and the SRT are compared; both matching the coarse 60–90 second allowance is insufficient. Scene wording, motion notes and fonts remain editorial freedoms. Top-level scene count/timing and cue boundaries are fixed.

## Validator limits

Validate the closed data shapes, exact reference records, duplicate-free IDs/keys, evidence references, visible node labels and required claim/key/version/status anchors. Check both external SVG assets and active SVG content are absent. Validate file text is present for every parity entry and subtitle/scene timing agrees. A wrong visible plugin label must fail. Arbitrary language contradiction detection and the actual geometry of each path require recorded human/agent inspection of the rendered PNG; a PASS from code alone does not establish those properties. No artifact-integrity check establishes device or human-study outcomes.
