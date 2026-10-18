# Module 05 — conversation UI design

Revision: 1.2, bounded code-review amendments to the reconciled 1.1 design. Contract: 1.0. Planned base: `072c98ba01698c0bbbe7d34227e46ef51fded37e`.
This document specifies a bounded UI module. Only `ui/` is changed.

## 1. Problem and requirements

A reviewer needs to enter a DataWedge software question and its known version context, see a meaningful clarification before an answer when appropriate, and inspect the evidence and remaining uncertainty for each response. The existing diagnostic prototype is deterministic and synchronous. It has no conversation adapter or verified browser acceptance. The repository currently has a lexical retrieval CLI, not Module 04's real answer service.

Required behavior: question input, known context, distinct ANSWERED / NEEDS_CLARIFICATION / INSUFFICIENT_EVIDENCE / ERROR states, loading and cancellation, expandable claim citations with date/version/applicability, and visible unknowns. There is no automatic submission, tracking, persistence or model call. The default mode is a local `synthetic_fixture`; fixture output is always labelled. UI success does not establish technical correctness, model performance, hardware behavior or client acceptance. No customer barcode, credential, serial-number or attachment field is provided.

Acceptance is scoped to actual commands and environments. Browser checks and screenshots require a usable browser. On this host Playwright is installed but Chromium is unavailable; the official download returned an unavailable-site page. Browser tests will be supplied and recorded NOT_RUN until executed. Real Module 04 E2E is BLOCKED until its service and an authorized case arrive. These dependency gaps do not block implementing and independently checking the UI module.

## 2. Technical plan

Use vanilla HTML, CSS and ES modules with no production dependencies. A static server serves `ui/`; nothing is installed into or changed outside this directory in the repository. System fonts and local assets keep the default page self-contained. An off-white canvas, dark-green navigation rail, compact context controls and readable response cards form a responsive research workspace; this is not an official Zebra support page.

The page has a question composer, a conversation thread, and a context panel. Six optional string fields match the existing context helper: device_model, android_version, build_version, scan_engine, datawedge_version, feature. Blank and common unknown tokens remain unknown. Context completeness never implies compatibility. The UI does not force all six fields to be completed. Clarification questions come from the adapter and use a separate follow-up composer. Each response shows the immutable question/context snapshot that produced it. Supplementary text and changes of context create a new turn and retain earlier turns unchanged.

A module-local adapter exposes `answer(request, {signal}) -> Promise<{answer, evidence}>`. A request contains `{contract_version: "1.0", case: <shared case>, turns: [{turn_id, text, question_version_context}]}`. `case.question` remains the original question; the case's context in a request is the current turn's snapshot. `turns` contains user-authored supplements only; it never contains reference answers, scores or earlier assistant output. Each user turn has its own ID; the original case ID is preserved through clarifications. This transport envelope and its size limits are a UI integration proposal; the shared contract is unchanged.

The local fixture adapter has three selectable scenarios: a guided clarification then a synthetic answer, insufficient evidence, and simulated failure. Its evidence is a local fixture source page with explicit synthetic metadata. It provides no product troubleshooting instructions and no model-run ID. A visible mode label accompanies every turn so that history cannot be misread as a model run.

The optional HTTP adapter requires the user to choose connected mode, enter a same-origin absolute path such as `/api/answer`, acknowledge that submitted text will be sent to that service, and press Send. Changing these controls never probes the endpoint. It POSTs JSON only, with credentials omitted, no caching, no referrer and redirects rejected. A 30-second timeout and Cancel abort the fetch; abort cannot guarantee a server stopped processing an already-sent request. No automatic retry, fixture fallback or remote model credential is accepted. HTTP response labels mean only 'adapter response'; model_run_id, even if supplied, is an unverified identifier.

Case provenance: free-form demo questions are `synthetic_fixture`, PENDING, development, with null source fields. An explicit local 'Load project case' JSON control can load one question-only shared case (max 16 KiB). Require exact case keys, matching enums, an immutable nonempty case ID, and the same question/context bounds. Reject answer/evidence/review/run fields and all extra fields; do not load the answer-bearing development FAQ. For forum_real or official_faq_dev, require a public HTTPS source URL and a valid observed date. Imported records retain their kind, partition, ID and source metadata; imported verification_status is displayed as a supplied label, not a UI verification. Imported questions are read-only; a new conversation returns to an empty synthetic case. Files remain in memory and are never uploaded automatically. Import resets old turns and aborts pending work. Pending unsent data is discarded only by an explicit import, new-conversation or mode-change action; the control text states this effect.

## 3. Alternatives and boundaries

Extending the inline diagnostic prototype would entangle fixed advice with the conversation transport and obscure fixture provenance. A standalone module avoids changing that shared reference. React or a UI framework would add root dependency and build coordination without improving this small state machine. A live model by default would require an unavailable backend and unauthorized credential handling. HTML/Markdown rendering adds an unnecessary injection surface; responses, questions and evidence are rendered as plain text using DOM text APIs.

A shared API endpoint is not assumed to exist. Module 04 may implement the proposed HTTP envelope or supply a JavaScript adapter with the same boundary; this is documented, not imposed on another module. Streaming, RAG, scoring, VLM, videos, backend implementation, deployment and live source verification are out of this module's scope. No API proxy is silently created. The UI displays supplied claims and metadata; it never certifies citation support or version fit.

## 4. Detailed implementation and acceptance

### Files and responsibilities

- `index.html`, `styles.css`: semantic page structure, local styling, responsive and keyboard affordances.
- `app.mjs`: DOM controller, configuration, local case loading, state rendering and focus management.
- `core.mjs`: input/response validation, context snapshots, URL checks, request lifecycle with generation guards.
- `adapters.mjs`: fixture and same-origin HTTP adapters, timeout, strict bounded JSON response reading.
- `fixtures/source.html`: synthetic citation target, explicit source and date explanation.
- `fixtures/question-only.json`: synthetic schema example; no answer or evaluation label.
- `README.md`: exact start/test commands, interface example and dependency handoff.
- `tests/*.mjs`: Node behavioral tests, actual HTTP transport tests, and Playwright browser checks.
- `tests/results.json`, `tests/logs/*`: actual execution evidence and separate PASS / FAIL / NOT_RUN / BLOCKED categories.
- `screenshots/*`: only actual browser captures if a browser runs; no illustrative stand-ins.

### Validation and errors

Question and each supplement: nonblank after trim, with raw length at most 2,000 UTF-16 code units. Preserve accepted question text unchanged. Context: known six keys only, string or null, at most 160 characters per value. Maximum 20 user turns per conversation (one original question plus 19 supplements; retry adds none), 16 KiB imported case, and 256 KiB response body (stream bounded even without Content-Length). At most 25 evidence items and citations; at most 20 clarification/uncertainty/supported-claim strings, 2,000 characters each; answer at most 16,000 characters. IDs are nonempty strings up to 160 characters. Bounds are UI safeguards, not a shared-contract change.

Validate all required answer/evidence fields and their types, status values, case IDs, duplicate evidence IDs, date syntax/calendar validity, nullable SHA-256 shape and nullable run ID. Accept additional answer/evidence fields for forward compatibility only if not used; never interpret them as UI instructions. ANSWERED requires a nonempty answer; NEEDS_CLARIFICATION requires at least one nonblank question; all listed clarification, uncertainty and supported-claim entries must be nonblank after trimming, and a blank entry rejects the response. Non-answer statuses render their optional answer text as a note, never a final solution. Empty HTTP body, invalid JSON, wrong case, malformed metadata, non-2xx and timeout render an explicit error. An empty evidence list remains visible. A citation with a missing evidence ID is shown as unresolved, not discarded or counted as support.

Untrusted strings always use textContent/createTextNode. Citation URLs are clickable only for absolute HTTPS or same-origin HTTP(S); reject credentials, controls, javascript/data/file schemes and protocol-relative forms. Link text exposes the URL; target=_blank, rel=noopener noreferrer and referrerpolicy=no-referrer. Unsafe URLs are displayed as non-clickable text with a reason. An external destination is never fetched automatically. The server must independently validate all input; client checks are not an access-control boundary.

### State and lifecycle

States: idle, pending, settled (one contract status), cancelled. Disable duplicate submits while pending, set aria-busy and expose a live status. Cancel clears busy and preserves the pending question/context as cancelled; no synthetic replacement response. Every operation carries a monotonically increasing generation. New conversation, mode change and import invalidate the old generation and abort pending work. All success, error and finally handlers must check generation before touching current state. Stale responses cannot appear or clear the new request's busy state. Retry is explicit, uses the failed turn's snapshot and never collects newer edited text silently. A supplement is accepted after a settled or cancelled turn; at the 20-turn boundary ask for a new conversation without losing existing results.

Use native labels, fieldsets, buttons, textarea and details/summary. Enter creates a newline; Ctrl/Cmd+Enter submits except during IME composition. No focus is moved on routine adapter completion; a live announcement identifies the result and the next action. Explicit new conversation returns focus to the question. On a user-initiated follow-up, focus its field. Long URLs and strings wrap. At 375px the rail becomes a compact header, panels stack without horizontal overflow, and controls remain reachable. Respect reduced motion.

### Concrete acceptance cases

A. Default load and typing make no external requests; synthetic badge remains visible.
B. Blank question is rejected; unknown context stays unknown.
C. Guided fixture asks for the missing version; a version and supplement produce a separate synthetic answer, retaining old context.
D. Evidence expands to show the matched claim, source URL, observed date, document version, applicability, hash (or 'not supplied') and uncertainty; real click opens the local fixture source.
E. Insufficient evidence and error remain distinct; no empty panel implies success.
F. Cancel, new conversation, mode change and import invalidate delayed success and delayed rejection, including adapters that ignore abort.
G. Imported project case preserves its ID/provenance, rejects unknown/answer-bearing fields, and makes no network call before explicit connected submission.
H. HTTP requests have the exact envelope and no credentials; non-2xx, empty/malformed/oversized response, unsafe endpoint and redirect fail visibly, with no automatic fixture fallback. Retry is explicit.
I. All question, clarification, answer, uncertainty and citation strings containing HTML/script/event-handler payloads render as inert text; invalid link schemes are not clickable.
J. Keyboard-only submit/clarify/expand/cancel works; IME Ctrl+Enter does not accidentally submit. Narrow viewport has no horizontal overflow.
K. Wrong-case responses, duplicate evidence IDs and invalid dates are rejected. Unresolved evidence IDs and missing evidence are disclosed.

Node tests cover protocol, race behavior, fixture semantics and actual loopback HTTP transport using synthetic payloads. A separate DOM harness may exercise the controller but is identified as a stub, not a browser. Playwright checks C–J and captures desktop/mobile/clarification screenshots only when launched successfully. Do not convert missing browser or backend into PASS. Independent code review follows implementation; findings are resolved against exact code and test evidence.

### Review procedure for this task

Freeze this design plus the task, shared contract and neutral review instructions before fresh no-history comprehension, criticism and readiness reviews. Each reviewer must use only the packet, cite concrete gaps, and report actual input identities. The default sequence is comprehension, reconciliation, then separate criticism and readiness on the current design. Private concepts and prior review conclusions are excluded. A material revision requires new current evidence. Autonomous implementation is authorized by this task; review is not represented as human signoff. The optional Python-only EGM gate is not used for this JavaScript UI; no gate PASS or general mastery is claimed.

### Exact decisions for independent implementation (revision 1.1)

The guided fixture checks only the current DataWedge version. Blank, null, or a trimmed case-insensitive member of `unknown`, `n/a`, `not known`, `?` produces NEEDS_CLARIFICATION with the single question “Which DataWedge version is installed? Add it in Known context, then send a follow-up.” Any other nonempty version produces ANSWERED with text explicitly stating that the submitted context has been displayed in a synthetic response and that no diagnosis or device compatibility is established. Its sole citation describes this synthetic UI behavior and points to the absolute same-origin URL resolved from `fixtures/source.html`; observed_at is the fixed fixture timestamp `2026-10-18T00:00:00Z`, document_version is `fixture-v1`, and content_sha256/model_run_id are null. Other fixture scenarios always yield their selected status, regardless of context or imported case kind. The response carries a separate immutable fixture-mode label; importing a real question does not make the fixture output real.

Normalize context values by trimming strings and mapping the unknown tokens above to null; missing known keys become null. Reject unknown context keys or raw values longer than 160 UTF-16 code units. Preserve a loaded case's original question bytes and case ID; validation checks nonblank text and bounds but does not rewrite its question. The UI sends the current normalized context snapshot, and documents that transformation. Missing facts are preserved as supplied metadata, not automatically recomputed or asserted true.

A follow-up requires nonblank supplementary text; context-only submission is rejected with “Add a short follow-up, such as Version confirmed.” The original question remains read-only once submitted, including free-form synthetic cases. New conversation is required to change it. Ctrl/Cmd+Enter uses the same form validation as Send. A cancelled/failed turn can be retried explicitly with its original request snapshot; retry does not append the failed supplement a second time or increase the turn count. A new supplement after cancellation/error includes the original user-authored failed supplement once, because it remains user context, and is not an automatic retry.

Imported case validation requires every shared case key and rejects extras. missing_facts is at most 20 strings of 160 code units. Source dates (when supplied) and evidence dates must be full RFC 3339 timestamps with timezone and valid calendar date/time, preserving original text; leap seconds are unsupported and reported invalid. A source URL for non-synthetic imports must be absolute HTTPS without credentials, local hostnames or any IP literals; this is a syntactic check, not verification of DNS, authorization or public reachability. Each source field in a synthetic case may independently be null or valid. Request/response text limits count UTF-16 code units; body/import limits count UTF-8 bytes.

Endpoint values are same-origin absolute paths beginning with a single slash, without query strings, fragments, backslashes or whitespace. The endpoint and network-consent controls are disabled once the conversation starts, so retry always refers to the same configured adapter. New conversation unlocks them and clears consent. Mode change is allowed during a pending request and explicitly clears the conversation/context/loaded case and consent. Import is atomic: read and validate locally first, then replace the case and abort old work; invalid input leaves the current conversation intact. A generation guard also discards a delayed file read if New conversation or mode change has occurred while it was being read. Fixture scenario changes require an explicit new conversation; the control is disabled once a turn exists.

After a settled answer, follow-ups remain available for further questions under the original case; they are supplementary text rather than a new frozen case. Clarification remains a distinct status and appears before the follow-up composer. For each evidence card, show both the citation's claim and the supplied supported_claims; matching an evidence ID is not a support judgement. On a response-validation failure, render only a local error summary, never the unvalidated response body.

Revision 1.1 received independent parallel cold comprehension, criticism and readiness reviews on identical frozen bytes, followed by explicit reconciliation. This was a task-specific parallel adaptation; it does not claim the sequential runtime gate ran. The frozen historical review inputs remain unchanged.

Revision 1.2 records bounded implementation-review corrections: preserve a loaded question from its canonical case record at first submit because a native textarea normalizes CR/CRLF; match status styling to the generated response hierarchy; and classify browser evidence using launch errors, exit code, valid checks/counts and infrastructure evidence together. The raw question-length and IP-literal wording above now states the already implemented limits precisely. These corrections do not change the shared contract, scope, dependency blockers or interface architecture. Independent code-review confirmation applies to the updated frozen source packet; it is not represented as a new three-role design review.
