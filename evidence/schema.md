# Official evidence format 1.0

These formats are local to `evidence/`. They do not change the shared contract version 1.0. JSON is UTF-8; duplicate keys, non-finite numbers, unknown keys at every specified level, unexpected paths and invalid references are rejected. IDs and non-null prose fields are nonempty strings. Arrays contain unique values unless their objects are inherently distinct. No case identifier, case question, diagnosis, reference answer, expert score or model run belongs in these public artifacts.

## Source registry

`sources.json` has exactly `schema_version` ("1.0") and `sources` (array). Each source has exactly:

| Field | Rule |
| --- | --- |
| `source_id`, `title` | Unique source ID; descriptive title. |
| `url`, `retrieved_url` | Official HTTPS TechDocs URL requested and returned; no credentials or query tokens. |
| `document_version` | Visible product documentation version, such as "6.5" or "15.0"; not an installed-device observation. |
| `version_url_kind` | `NUMERIC` or `MUTABLE_LATEST`; numeric path must agree with the version. |
| `observed_at` | Actual retrieval timestamp in ISO 8601 UTC. |
| `publication_date` | ISO date or null. Null means no publication/update date was identified, not that the page was never updated. |
| `publication_date_status` | `NOT_IDENTIFIED` for null, otherwise `IDENTIFIED`. |
| `access_status` | `READ` for supporting text inspected. |
| `response` | Exact keys: `http_status` (200), `content_type`, `bytes` (positive integer or null), `content_sha256` (64 lowercase hex or null), `hash_scope` (`HTTP_RESPONSE_BODY_BYTES`), `null_reason` (null when hash exists, nonempty otherwise). Bytes and hash are jointly present or null. |
| `excerpts` | Nonempty array of objects with exactly `anchor`, `text`, `content_sha256`. Anchor begins # and was checked in fetched HTML. Hash is SHA-256 of the exact excerpt UTF-8 bytes. Excerpts are short source text, whitespace-normalized for verification, not complete pages. |
| `applicability`, `qualifications` | Nonempty applicability string and nonempty string array. Numeric URLs and observed hashes do not guarantee immutable hosting. |

The raw response is retained only as a research input, not redistributed. Its hash identifies what was fetched. It cannot by itself prove semantic support or later reproducibility. Excerpt hashes have a different scope and are never used as contract evidence hashes.

## Claim registry

`claims.json` has exactly `schema_version` ("1.0") and `claims` (array). Each claim has exactly `claim_id`, `statement`, `basis`, `documented_versions`, `applicability`, `qualifications`, `source_refs`, `premise_claim_ids`, `reasoning`, and `review_status`.

`basis` is `DOCUMENTED` or `INFERRED`. `documented_versions` and `qualifications` are nonempty string arrays. `source_refs` is a nonempty array of exact `{source_id, anchor}` objects resolving to a source and a checked HTML heading. Inferred claims need nonempty `premise_claim_ids`, resolving to other claims, and nonempty `reasoning`; documented claims have an empty premise list and null reasoning. Self-dependencies and cycles are rejected. `review_status` is `PENDING` or `INDEPENDENT_SOURCE_REVIEWED`; the latter describes an agent's official-source comparison, not Zebra expert acceptance or device success.

## Corpus export

`corpus/official-context.jsonl` contains exactly one JSON object per claim, in registry order. Each object has exactly all claim fields plus `chunk_id` (`CORPUS-` followed by the claim ID), `text`, and `citations`. Claim fields must equal the registry exactly. `citations` are expanded from `source_refs`, in order, to exact `{source_id, url, document_version, observed_at, content_sha256}` objects; URL is the source URL plus the anchor.

`text` is a deterministic rendering: statement, evidence basis, comma-separated documented versions, applicability, one qualification per line, and, for inferred claims, premise IDs and reasoning. `validate.py` defines the exact newline syntax in `render_claim`. Removing a qualifier or an inference marker must fail validation. The source/claim registries are authoritative; an ad hoc text-only export is not accepted. Its SHA-256 is recorded in validation results and the frozen publication inventory. This is an authored claim corpus, not the original-excerpt input accepted by module 03's current B adapter. Any B/C experiment needs a separately agreed common source representation and byte freeze. Condition A receives only its question, reported version context and permitted neutral protocol instructions.

The result ZIP's `tests/adapter-inputs/` holds a minimal original-wording excerpt projection for offline interface inspection. Its seven fields match module 03's local B adapter: `evidence_id`, `case_id`, `url`, `document_version`, `observed_at`, `excerpt`, `content_sha256`. Here the hash covers the exact excerpt UTF-8 bytes, unlike the response-body hash in the shared reviewer evidence contract. Text is short original source wording, with rendered whitespace normalization disclosed in the source registry. This projection is not an accepted complete evidence set, and the supplied development partition is rejected by the current live-preparation gate. Do not substitute claim rows for excerpts or relabel development questions as holdout.

## Reviewer mapping, kept outside GitHub

Reviewer evidence/answer arrays use the existing shared contract fields exactly. Evidence `content_sha256` maps to the source response-body hash; an accompanying private source map records source ID, hash scope and null reason. `supported_claims` are public claim IDs. Each answer citation's `claim` is one of those IDs in evidence for the same case; unrelated claims on the same source page are not automatically added. The allowed set is the supplied pending seed plus the five fixed development IDs in the pinned Module 01 input. All six answer records have `status=NEEDS_CLARIFICATION` and `model_run_id=null`. The seed answer is null; the five development answers contain explicitly conditional, partial guidance and missing-fact questions. They are not approved gold answers. The supplemental map records source-population/controller/expert acceptance independently as PENDING. Do not create a model run or shared review row to encode pending expert review.

## Checks and release boundary

`evidence/tests/results.json` and its log record public artifact validation and synthetic negative controls. They must not echo rejected values. Archive-root `tests/results.json` separately records the applicable adapter, private-mapping, publication and package checks. The exact repository publication allowlist is defined in `validate.py`; no other paths may be published. The validator ignores regular files under `__pycache__` during local checks; the separate publication inventory excludes every cache file and verifies exact membership. Both result archives and the Git readback must equal one frozen public byte inventory for `evidence/`. Structural validation does not verify technical truth; independent official-source comparisons and their exact scopes are recorded separately in `evidence/tests/source-review.json`. No model, device, customer or main-branch integration result follows from these checks. Only the public result ZIP is intended for module 08's automatic receiver; the private reference archive requires controller review outside that flow.
