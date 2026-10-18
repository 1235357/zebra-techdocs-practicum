# Module 05 — implementation review and dispositions

This is a technical review summary for the UI module. It contains no source meeting material or private study notes.

## Review method and limits

Two independent reviewers started with no author conversation history and the same frozen packet: task, shared contract, current design, source and actual test records. The frozen packet manifest SHA-256 was `1fc845e666e6e8a732fcda845faa9694dc946b5464c9f6197f404d2bf9b4e800`. Both verified all 32 packet entries. One reviewed the core and transport; the other reviewed controller, shell, fixtures and browser-evidence code. Their initial conclusions applied to those exact bytes. The design's earlier parallel comprehension, criticism and readiness reviews were separately reconciled; no human signoff or optional Python runtime-gate PASS is claimed.

The core reviewer independently ran 16 core cases; the UI reviewer independently ran 10 original DOM-stub controller cases. Their fault-injection reproductions used controlled metadata or textarea semantics, not actual browsers. Transport results were inspected as supplied evidence in these reviews. A follow-up confirms bounded corrections on a new frozen packet; it does not retroactively alter the original review inputs or claim a new cold design review.

## Concrete findings and corrections

| Finding | Correction | Verification scope |
| --- | --- | --- |
| P2: native textarea newline normalization could reject a valid imported CRLF/CR question as modified | First imported submission takes question text from its canonical case record; the textarea is a read-only display | New controller regression covers LF, CRLF and lone CR while explicitly modeling textarea normalization. The existing native HTTP browser check now includes both CRLF and CR and remains NOT_RUN |
| P2: browser child exit 0 could override a launch error or invalid execution JSON and falsely report PASS | Browser classification checks launch errors/signals, report type, exit consistency, nonempty check records, counts, browser identity and infrastructure/evidence errors | Three reporting regression cases exercise authored success/failure/unavailable metadata and contradictory/invalid inputs. They never launch a browser |
| P3: status-specific colors did not match the generated nested heading | Status styles now select descendants of `article.turn[data-status]`; the user heading selector also includes its generated h2 | Source/ancestry inspection. Actual CSS rendering remains NOT_RUN |

The root also aligned design wording with already implemented raw UTF-16 question limits and rejection of all IP-literal case source hosts. This did not change the shared contract or source-validation behavior. The [HTML Standard's textarea API definition](https://html.spec.whatwg.org/multipage/form-elements.html#concept-textarea-api-value) explains why original imported question identity must not be reconstructed from its display value.

## Observed verification

The final local command is `node ui/tests/run.mjs --browser` from the repository root. See [tests/results.json](tests/results.json) for the exact command, timestamp, source hashes, runtime version, child exit codes and raw logs.

- Core: 16/16 PASS.
- Controller: 11/11 PASS, explicitly DOM_STUB_NOT_BROWSER.
- Synthetic loopback transport: 13/13 PASS.
- Evidence reporting: 3/3 PASS using authored fault-injection metadata.
- Actual browser: 27 checks NOT_RUN, missing Chromium executable; no screenshots.
- Real Module 04 E2E: BLOCKED, no backend/authorized real case supplied.

The 43 Node passes do not establish native browser behavior, model correctness, citation support, device compatibility or client acceptance. Initial blocked execution attempts remain in the raw evidence with explicit metadata correction and are not counted as passed.

## Bounded follow-up

Both original reviewers confirmed the bounded fixes on the updated packet with manifest SHA-256 `7bc1aaf4bc45adcc0a6568c4063fc915f7b8aa886f4607e8b51447a505792659`. The UI reviewer independently ran 11 controller + 3 reporting tests (14/14), reproduced the corrected generated-state selector relationship, and confirmed the original whole-runner launch-error injection now yields BLOCKED/exit 2. The reporting reviewer independently ran 3 reporting tests and exercised 8 whole-runner/classifier situations with in-memory instrumentation, including replay of the genuine current NOT_RUN record. Both reported no remaining concrete issue within their assigned correction scope.

The UI reviewer checked all 50 packet entries. The reporting reviewer checked 49/50, deliberately excluding this authored review-summary file; both checked all 15 current executable/test source snapshots and five latest raw-log digests. They did not execute a browser or real Module 04 flow. This final paragraph was added after their confirmation; the reviewed executable source and recorded test bytes were not changed. Real browser and backend dependencies remain outstanding.
