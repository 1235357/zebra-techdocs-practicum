# Module 05 — TechDocs conversation UI

A standalone conversation interface for the DataWedge documentation practicum. It displays a question, known version context, clarifications, answers, evidence, uncertainty and errors. All repository changes stay inside `ui/`.

**Current default: a local synthetic fixture.** This is a research interface, not an official support service. Module 04's real answer service is not included. No model, retrieval engine or Zebra device is contacted by the demo.

## Run locally

From the repository root:

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory ui
```

Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/). Use HTTP rather than double-clicking `index.html`: ES modules require an appropriate origin. There are no production dependencies, remote fonts, analytics or build steps.

1. Keep **Local synthetic fixture** selected, enter a software question, and send it. Unknown DataWedge version produces a clarification.
2. Add a DataWedge version in Known context, type a short follow-up such as `Version confirmed`, and send again. The fixture returns a labelled synthetic answer. It supplies no real troubleshooting advice.
3. Expand **Submitted context** on either turn to inspect its original snapshot. Expand an evidence card to inspect the claim, URL, document version, supplied date, applicability, hash and uncertainty. Clicking its local source opens a page explicitly labelled synthetic.
4. **New conversation** clears the case, text, context and consent. Choose the insufficient-evidence or simulated-error scenario before the first submission to inspect those states.

The six context fields are optional. The guided fixture checks only DataWedge version; completing fields never establishes compatibility. The fixture's `2026-10-18T00:00:00Z` source date is a fixed test value, not a record of an official document observation.

## Behavior and data handling

The UI stores its conversation only in page memory. It has no credential, customer-barcode, serial-number or attachment collection field. Do not enter customer secrets in free text. It makes no automatic user-data requests, source fetches, background probes or retries. It does not use localStorage, IndexedDB, cookies or analytics. Reloading discards page state.

Each turn retains its question, normalized context, adapter mode and exact request. New supplements cannot rewrite earlier snapshots. A supplement requires nonblank text even when only a version changed. There are at most 20 user turns: one original question and 19 supplements. Retry is available for the latest failed or cancelled request, reuses its exact snapshot and does not add another supplement. The next new supplement includes earlier user supplements, including cancelled/failed ones, once. Previous assistant output is never fed back as reference material.

Cancel invalidates the current UI generation as well as aborting transport. New conversation, mode change and a successful case import do the same. A late success, rejection or cleanup cannot replace the new conversation or clear its loading state. Aborting does not guarantee that a remote service stopped an already-sent operation. Only explicit subsequent submission or retry sends again.

All untrusted content is rendered as plain text. Citation strings become links only if they are absolute HTTPS or same-origin HTTP(S), without credentials, controls or backslashes. Unsafe URLs and unresolved evidence IDs stay visible with warnings. Links open separately with `noopener noreferrer` and no referrer. A matching evidence ID, a supplied verification label, or a model run ID is not an independent correctness check.

## Load a project question-only case

The local JSON control accepts **one complete shared case record**, not an array or a task bundle. [fixtures/question-only.json](fixtures/question-only.json) is a synthetic example. It must contain exactly:

```text
case_id, kind, question, source_url, source_observed_at,
question_version_context, verification_status, partition, missing_facts
```

Extra fields, including answers, evidence, scores and reviews, are rejected. The answer-bearing development FAQ is therefore not an import format. Invalid imports leave the current conversation intact. A successfully loaded case retains its original question text, case ID, source, partition and supplied verification label. The first submission reads that canonical case question, preserving CRLF/CR line endings even though the read-only textarea displays normalized line breaks. The question becomes read-only. Context fields are trimmed; blank, `unknown`, `n/a`, `not known` and `?` (case-insensitive) become `null`. Missing known keys become `null`; `missing_facts` stays supplied metadata. These context transformations do not verify the case.

Import makes no network request. A delayed file read is discarded if the user starts a new conversation or changes mode before it finishes. File size is limited to 16 KiB of UTF-8. Non-synthetic imports need an absolute HTTPS source with a nonlocal hostname and a valid full RFC 3339 timestamp; IP literals and local names are excluded. This is syntax validation, not a check of reachability or access rights.

## Connect Module 04

A later read of Module 04 Draft PR #2 found a Python envelope that requires an explicit wrapper and citation conversion. See [INTEGRATION.md](INTEGRATION.md) for the exact-SHA mapping and unresolved frozen-context/follow-up policy; the modules have not been connected.

**Integration proposal, not a shared-contract change.** `CONTRACT.json` v1.0 defines records, not an HTTP endpoint. Module 04 or the integration owner must explicitly implement the following wrapper or supply an adapter. No real service was available for this delivery.

Serve the UI and the backend on the same origin, then select HTTP adapter, enter a path such as `/api/answer`, acknowledge the transmission, and press Send. The static Python server above does not implement that endpoint; an attempted POST to it will fail visibly. Changing configuration does not probe a service. HTTP failure never switches to a synthetic answer.

The endpoint must begin with one slash and contain no query, fragment, whitespace or backslash. The endpoint, consent and scenario lock when a conversation starts; New conversation unlocks them and clears consent. Mode change also clears the conversation and context. Each actual submission POSTs JSON with `credentials: "omit"`, `cache: "no-store"`, `referrerPolicy: "no-referrer"` and `redirect: "error"`. Default timeout is 30 seconds. No access-token field or cookie authentication is provided; any future authentication design needs separate agreement.

JavaScript boundary:

```javascript
adapter.answer(request, { signal }) // Promise<{ answer, evidence }>
```

A first request, using synthetic data:

```json
{
  "contract_version": "1.0",
  "case": {
    "case_id": "project-synthetic-001",
    "kind": "synthetic_fixture",
    "question": "How does the interface display a version-dependent question?",
    "source_url": null,
    "source_observed_at": null,
    "question_version_context": {
      "device_model": null, "android_version": null,
      "build_version": null, "scan_engine": null,
      "datawedge_version": null, "feature": null
    },
    "verification_status": "PENDING",
    "partition": "development",
    "missing_facts": []
  },
  "turns": []
}
```

A clarification response:

```json
{
  "answer": {
    "case_id": "project-synthetic-001",
    "status": "NEEDS_CLARIFICATION",
    "answer": null,
    "clarifying_questions": ["Which DataWedge version is installed?"],
    "citations": [],
    "uncertainty": ["Synthetic example; no model or device was run."],
    "model_run_id": null
  },
  "evidence": []
}
```

Subsequent `turns` contain only user-authored supplements:

```javascript
{ turn_id: 'unique-turn-id', text: 'Version confirmed', question_version_context: { /* six normalized fields */ } }
```

The case ID and original question stay fixed. The request's `case.question_version_context` matches the newest supplement; previous supplements retain their own contexts. Evidence uses the shared evidence record, and `citations[].evidence_id` maps to `evidence[].evidence_id` within the same case. See [DESIGN.md](DESIGN.md) and `core.mjs` for exact bounds. Responses require a JSON Content-Type (`application/json` or `application/*+json`); actual streamed bytes are capped at 256 KiB even without Content-Length. Wrong-case records, duplicate evidence IDs, invalid dates/hashes, blank clarification items and invalid JSON become local errors. Unknown extra answer/evidence fields are ignored. The backend must independently validate input.

For a JavaScript integration, `app.mjs` exports `mountApp(document, {adapterFactory})`. Set `data-app-autostart="false"` on the body before loading it, then mount once. The optional factory receives `{mode, scenario, endpoint, origin, sourceURL}`. Preserve the fixture default, consent behavior and per-turn mode labels; never route fixture mode to a real service.

## Reproduce verification

From the repository root, using Node.js:

```bash
node ui/tests/run.mjs --browser
```

This records the actual command, environment, exit code, source hashes and raw log for each suite in [tests/results.json](tests/results.json). A test runner exit of 0 means no executed suite failed or remained infrastructure-blocked; inspect the report for NOT_RUN items. It does **not** mean the browser or a model passed.

| Suite | Recorded outcome in this delivery | Scope |
| --- | --- | --- |
| Core | 16 / 16 passed | Schema, snapshots, immutable identity, cancellation/retry races and limits |
| Controller | 11 / 11 passed | Form/controller integration using an explicitly limited DOM stub |
| HTTP transport | 13 / 13 passed | Real loopback HTTP and synthetic payloads, including errors, redirects, timeouts and body limits |
| Evidence reporting | 3 / 3 passed | Fault-injected launch errors and inconsistent browser metadata cannot become PASS |
| Browser | NOT_RUN | 27 checks supplied; Chromium executable unavailable |
| Real Module 04 E2E | BLOCKED | Backend and authorized frozen real case not supplied |

There are no browser screenshots in this delivery. The DOM stub does not execute HTML, CSS, layout, native browser validation or an accessibility tree. Its text-sink checks do not prove browser injection safety. Actual browser acceptance remains necessary for keyboard use, narrow layout, real citation clicks and HTML-injection handling.

The initial sandbox denied child processes and loopback listening with EPERM. The authorized local runs first executed 39 Node cases and, after review fixes, all 43 current Node cases. Raw blocked-attempt logs are retained. A test-runner metadata bug initially trusted a child exit status before its launch error; that derived classification was corrected from the preserved raw error and the runner now checks launch errors first. Independent review found the same remaining weakness in its browser branch; that branch now also requires a consistent exit code, valid nonempty check results, matching counts, browser identity and successful evidence handling before it can report PASS. None of the blocked attempts counts as passed tests.

`tests/browser.mjs` uses an existing Playwright installation; it never downloads a browser. It finds a normal installed package, `CODEX_PRIMARY_RUNTIME_NODE_MODULES`, or an explicit `ZEBRA05_PLAYWRIGHT_MODULE`. An existing Chromium path may be supplied through `ZEBRA05_BROWSER_EXECUTABLE`. Browser dependencies can be installed outside the repository in an environment where that is permitted. Follow the [official Playwright browser instructions](https://playwright.dev/docs/browsers). The tested host had Playwright 1.62.1 but no required Chromium executable; its official download returned an unavailable-site HTML page. A failed browser launch produces JSON NOT_RUN, exit 2 and no screenshot placeholders. When runnable, this suite uses synthetic endpoints on its own loopback server and captures actual screenshots. The browser checklist specifies these checks in [tests/browser-checklist.md](tests/browser-checklist.md).

The test runner is not the optional Python-only EGM gate. Design review used fresh no-history comprehension, criticism and readiness contexts; their findings were reconciled before implementation. No human signoff is claimed. Independent code-review findings and dispositions are recorded in [REVIEW.md](REVIEW.md).

## Integration acceptance still required

The Module 04 / 08 owner should agree on the wrapper, serve the UI and backend on one origin, load an authorized question-only case, and capture its actual request, response, citations and run ID. Re-run the real-browser suite in a supported environment, then execute one genuine case end to end and inspect its version applicability, source support and unknowns independently. The current fixture and synthetic HTTP tests are not that evidence. Baseline model experiments and independent scoring remain owned by their respective modules.

## Implementation references

- [HTML Standard: textarea API value](https://html.spec.whatwg.org/multipage/form-elements.html#concept-textarea-api-value) — native newline normalization and the reason imported question identity comes from the case record.
- [MDN: Node.textContent](https://developer.mozilla.org/en-US/docs/Web/API/Node/textContent) — plain-text DOM insertion.
- [MDN: RequestInit](https://developer.mozilla.org/en-US/docs/Web/API/RequestInit) — fetch credentials, redirect, cache and referrer options.
- [Playwright: browsers](https://playwright.dev/docs/browsers) — browser installation and execution prerequisites.
