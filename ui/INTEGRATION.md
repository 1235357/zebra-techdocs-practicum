# Module 05 integration mapping for Modules 04 / 08

**Documentation-only observation, 2026-10-18. No integration was executed.** The observed Module 04 output cannot be passed directly to the current UI adapter: it has no `evidence` array, and the Python API has no UI request/turns wrapper. This note specifies conversion responsibilities and unresolved prerequisites; it does not change the shared contract or establish compatibility, answer accuracy, or end-to-end PASS.

## Observed sources

Module 04 was read at the supplied Draft PR #2 head **`817f319b45dd3b3dbd26ec3efd4687f988958336`**, not a moving branch:

- [rag/README.md](https://github.com/1235357/zebra-techdocs-practicum/blob/817f319b45dd3b3dbd26ec3efd4687f988958336/rag/README.md): API, envelope, freeze identities and handoff requirements.
- [rag/engine.py](https://github.com/1235357/zebra-techdocs-practicum/blob/817f319b45dd3b3dbd26ec3efd4687f988958336/rag/engine.py): `RagEngine.answer`, answer/citation construction and `_binding_error`.
- [rag/schema.py](https://github.com/1235357/zebra-techdocs-practicum/blob/817f319b45dd3b3dbd26ec3efd4687f988958336/rag/schema.py): context/ID validation, `Document` / `Hit` serialization and `RunContext` binding.
- [rag/pending_real_run.json](https://github.com/1235357/zebra-techdocs-practicum/blob/817f319b45dd3b3dbd26ec3efd4687f988958336/rag/pending_real_run.json): recorded blockers and NOT_RUN provenance. Its `base_commit` is the earlier baseline `072c98ba01698c0bbbe7d34227e46ef51fded37e`, distinct from the source revision read here.

Module 05 was read from this working tree. Exact observed file SHA-256 values:

| Local source | SHA-256 |
| --- | --- |
| [README.md](README.md) | `5378cff5fffa78a97872a61ac241699bed751feebb2f74fc754ef50a7c916cb8` |
| [core.mjs](core.mjs) | `04abe8f8f3dce52d18d336784f781183361d15e558ba2aa2453f60972f57b1c7` |
| [adapters.mjs](adapters.mjs) | `797e06dfff7d36458b42cba4376ded722647bd5cfcd466287baa037a42d01f84` |

The README digest above records the mapping-time snapshot. A later documentation-only edit added its link to this note; final delivered file identities are recorded in the result-package manifest. Executable core/adapter hashes remain as shown.

No case-set contents, reference answers or private source material were inspected. No model, service or test was run for this note.

## Shared fields and local boundaries

| Boundary | Observed mapping / owner responsibility |
| --- | --- |
| Answer record | Both modules use `case_id`, `status`, `answer`, `clarifying_questions`, `citations`, `uncertainty`, `model_run_id`. Preserve these values after verifying case binding. Both use `ANSWERED`, `NEEDS_CLARIFICATION`, `INSUFFICIENT_EVIDENCE`, `ERROR`; Module 04 execution `BLOCKED` is not an answer status. Preserve its null answers and empty citations for non-answer states. |
| Request | UI sends `{contract_version: "1.0", case, turns}`. Module 04 accepts `engine.answer(question, context, run_context=..., adapter=...)`. Module 08 / backend owner must implement and validate the wrapper; `contract_version` is not Module 04's integer envelope `schema_version: 1`. |
| Response | UI requires `{answer, evidence}`. Module 04 returns `{schema_version, mode, retrieval, answer, execution, run, citation_details}`. Its `answer` is reusable after binding, but an evidence conversion is required. UI `validateResponse` retains only its normalized `answer` and `evidence`; extra envelope metadata is discarded. |
| Transport | The UI posts to an explicitly selected same-origin path, requires JSON Content-Type, caps streamed response bytes at 256 KiB and defaults to a 30-second timeout. It omits credentials and rejects redirects. Module 04 supplies Python orchestration, not this HTTP service. Host timeout/cancellation and any future authentication policy remain backend responsibilities. |

These observations concern the records described in the two modules' source files; no new shared-contract version is proposed here.

## Citation and evidence conversion

Use the **same returned envelope snapshot** throughout. In `engine.py`, `answer.citations` and `citation_details` are per statement and can repeat an evidence ID. The latter supplies `claim`, `evidence_id`, `quote`, `url`, `document_version`, `content_sha256`. It does not supply all fields the UI requires. `retrieval.hits` supplies the selected document metadata serialized by `Document.to_dict`, plus retrieval score.

| UI evidence field | Required conversion |
| --- | --- |
| `evidence_id`, `case_id` | Produce one evidence record per distinct cited evidence ID. Use the actual bound answer/request case ID only after equality is established. Never relabel `unbound-preflight` as a UI case. |
| `url`, `document_version`, `content_sha256` | Take the values from `citation_details`; check repeated entries and the matching snapshot hit agree. Do not resolve against a later corpus or fetch a new source to fill gaps. The hash remains the exact passage-text hash, not a hash of the converted card. |
| `observed_at` | Copy from the matching snapshot hit. Do not substitute the UI date, run start time or conversion time. |
| `supported_claims` | An explicit presentation conversion can group matching cited `claim` strings into this list. Such strings are answer statement text, possibly synthetic; they do not become independently reviewed Module 02 claim records or proof of support. Preserve that distinction in retained provenance and review. |
| `applicability` | Module 04 serializes an object mapping context keys to lists of allowed strings; UI requires one nonblank text string. Serialize the complete map deterministically and retain `requires_context`, `general_guidance` and `scope` in the explanation or associated provenance. Do not collapse a list into one value, interpret version ordering, or turn an empty/general-guidance map into a compatibility assertion. |
| `uncertainty` | Copy passage uncertainty from the matching hit and preserve answer uncertainty, including Module 04's general-guidance and fixture qualifications. |

Keep the original `citation_details`, including exact quotes, in the retained envelope. Current UI validation does not retain a quote field. Match every converted claim/ID to `answer.citations`; unresolved or inconsistent metadata must be reported explicitly, without invented records. If the answer has no citations, the wrapper can return `evidence: []` while retaining retrieval diagnostics separately.

Validate conversion against current UI limits before delivery: at most 25 citations/evidence records; claim/applicability text at most 2,000 characters; supported-claim and uncertainty lists at most 20 items; answer text at most 16,000 characters. Module 04 provenance timestamps must also satisfy the UI's stricter full RFC 3339 parser. Do not silently truncate, alter a source timestamp, or infer that all valid Module 04 outputs fit these UI bounds. Existing plain-text rendering and URL validation must remain in effect; a clickable URL or matching ID is not a semantic support check.

## Case identity, context and follow-ups

The UI imports one closed question-only case record. Module 04's `RunContext.from_case_set` binds a selected case to an externally supplied frozen JSON array and its exact-byte SHA-256. A UI upload or supplied `VERIFIED` label does not establish that freeze. The backend must select the actual pinned case, preserve its kind/partition, and check the exact question and normalized context. Module 04 IDs have a stricter 1–64 character ASCII format than the UI's nonblank strings of up to 160 characters; enforce the backend format without silently rewriting identity.

Both normalize the same six context fields and unknown markers. However, the UI allows context edits even on the first submission and sends the newest context as `case.question_version_context`. Earlier turn snapshots remain unchanged. Module 04 rejects a question/context mismatch with its frozen `RunContext`; an edited context can therefore fail binding. An unbound/binding-error response uses `unbound-preflight`, which the UI correctly rejects as the wrong case. The wrapper must expose that boundary error, not replace the returned ID to make validation pass.

UI `turns` contains only user supplements, up to 19, with individual IDs and contexts. The original question stays fixed; failed/cancelled supplements appear once in the next new request, and retry reuses the exact failed/cancelled snapshot. The observed Module 04 API does not consume `turns`. Owners must agree how supplements and changed context become a traceable, authorized run input while preserving the original freeze and A/B/C comparability. Concatenating supplements into the question or changing a pinned context would violate the observed binding. Silently ignoring supplement text would also misrepresent the conversation. This policy is unresolved; the initial integration can only claim support for an unchanged, properly bound request until it is agreed.

Retain per-request/attempt correlation when implementing retries. UI cancellation invalidates its generation and aborts transport; it does not prove that the host callback stopped. A subsequent retry must not erase an earlier attempted run or fabricate a single successful execution.

## Preserve provenance and finish prerequisites

The observed Module 04 pending record says `status: BLOCKED`, `actual_model_status: NOT_RUN`, `real_run_count: 0`. Preserve those observations until actual new evidence exists. Backend retention must keep `mode`, `execution`, the complete `run` and `citation_details` alongside the converted UI response, because the current UI drops those extra fields. Keep the UI's per-turn adapter label as a transport/demo label; HTTP mode alone does not prove an official model run.

Module 04 fixture callbacks can return `ANSWERED` while `execution.status` and `run.status` remain `NOT_RUN`, with separate `fixture_check` and null `answer.model_run_id`. A preflight can also have a `run.run_id` while `answer.model_run_id` is null: never copy that ID into the answer. Callable PASS means response processing passed, including accepted clarification/insufficiency; FAIL can record an attempted callback that never reached a provider. Neither status independently establishes provider execution or accuracy. Preserve exact input/output, pins, model identity/settings, null unknown version/cost, attempt status and fixture flags in their original records. Synthetic and real records must remain distinguishable.

Remaining prerequisites for Modules 04 / 08:

1. Module 02's reviewed raw official passage export, applicability annotations and independently supplied canonical corpus SHA-256.
2. Module 03 / controller's actual frozen case bytes, exact-byte pin, selected verified case IDs and coordinated condition-C settings; an agreed supplement/context-binding policy for conversation support.
3. An already authorized callable model channel with actual identity/settings and host-enforced timeout/cancellation; no credentials or spending authority follows from this mapping.
4. The implemented same-origin wrapper and evidence conversion, explicit provenance retention, and validation against both modules' bounds.
5. Actual browser acceptance in a supported environment, then an authorized genuine case run capturing request, response, citations and run evidence for independent applicability/source review. The UI README currently reports browser `NOT_RUN` and real Module 04 E2E `BLOCKED`; this documentation does not change either result.

**Outcome: source-grounded mapping only. No adapter implementation, model invocation, integration run, E2E PASS or compatibility conclusion is claimed.**
