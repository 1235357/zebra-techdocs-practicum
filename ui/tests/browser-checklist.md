# Module 05 real-browser acceptance

This file describes the browser checks supplied with the module. It is **not an execution result**. An actual run writes a timestamped JSON report to `ui/tests/logs/`; only that report establishes whether a check ran or passed. The module's `tests/results.json` records the commands actually run by the implementer.

The script uses Chromium through Playwright. It never downloads a browser, substitutes a DOM stub, contacts a live model, or creates screenshot placeholders. It attempts to launch a browser **before** opening its loopback server. If the Playwright package or browser is unavailable, it prints machine-readable `NOT_RUN`, records the blocker, and exits `2`.

## Run

From the repository root:

```bash
node ui/tests/browser.mjs
```

An installed `playwright` package is resolved with Node's `createRequire`. In the primary runtime, `CODEX_PRIMARY_RUNTIME_NODE_MODULES` is also used when present. An explicit existing module and browser may be selected without changing this repository:

```bash
ZEBRA05_PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.js \
ZEBRA05_BROWSER_EXECUTABLE=/absolute/path/to/chrome \
node ui/tests/browser.mjs
```

Use the actual paths available in the environment. The script does not install missing dependencies. The browser executable override must be absolute. If no override is supplied, Playwright uses its installed Chromium executable. An explicit module override is authoritative; a failed override is reported rather than silently ignored.

The complete runnable suite includes a real 30-second HTTP timeout check, so a successful run takes more than 30 seconds. Each case otherwise uses a fresh browser context and bounded waits. Exit codes are `0` for all checks passing, `1` for an observed failure, and `2` when browser or loopback infrastructure prevents execution.

## Coverage and evidence

| Design case | Browser check | Observable assertion |
| --- | --- | --- |
| A | `A-local-default` | Default mode is visibly synthetic; load and typing make no API or external requests; local storage, session storage, cookies and available IndexedDB enumeration stay empty. |
| B | `B-blank-question` | Blank input exposes validation and creates no turn or request. |
| C | `C-D-guided-evidence` | Unknown version produces clarification. A version plus follow-up produces a second turn. The first context snapshot remains byte-for-byte unchanged and the second contains the supplied version. |
| D | `C-D-guided-evidence` | Keyboard expansion exposes citation metadata. A real click opens the local synthetic source page. Link isolation attributes are asserted. |
| E | `E-fixture-insufficient`, `E-fixture-error` | Insufficient evidence and failure have separate contract statuses and never appear as an answered turn. |
| F | `F-J-cancel`, `F-new-conversation-race`, `F-mode-delayed-rejection`, `F-G-import-race` | Cancel, reset, mode change and valid import invalidate delayed synthetic HTTP work. Old success or failure cannot replace the current state. |
| G | `G-case-import-atomic`, `F-G-import-race`, `H-explicit-http` | A question-only case retains its immutable question, case ID and supplied provenance. An answer-bearing file is rejected without replacing the existing case. Import and consent do not send a request. |
| H | `H-explicit-http`, `H-explicit-retry-snapshot`, `H-http-*`, `H-unsafe-endpoint`, `H-timeout` | Actual local POST has the proposed envelope, no cookies or authorization and no referrer. Retry sends the previous snapshot only after a click. Non-2xx, empty, malformed, oversized, redirected and timed-out responses fail visibly; an external endpoint never sends. |
| I | `I-inert-content` | HTML and event handlers in question, supplement, clarification, answer and evidence remain text. No injected DOM elements appear, the sentinel stays unchanged, and a `javascript:` source is displayed without a clickable anchor. |
| J | Guided/cancel checks, `J-keyboard-ime`, `J-mobile-375` | Native keyboard activation submits, expands, cancels and resets. Enter makes a newline. A controlled composition event suppresses Ctrl+Enter. At a 375-pixel viewport, normal controls and long strings produce no horizontal overflow. |
| K | `K-http-*`, `K-missing-evidence`, `K-no-citations` | Wrong case IDs, duplicate evidence IDs and invalid calendar dates are rejected without rendering their bodies. Unresolved evidence and empty citation/evidence lists are disclosed. |

The browser tests call only the UI's normal controls and a same-origin test server scoped to `ui/`. That server returns deliberately synthetic JSON and records the actual synthetic request envelopes. An additional browser-context route blocks any attempted external request and records it as a test failure; the tests therefore do not need live websites. Citation navigation in the fixture check opens the actual local `fixtures/source.html` page.

One import test intentionally supplies `kind: forum_real`, `partition: pilot_holdout` and `verification_status: VERIFIED` as adversarial metadata for provenance rendering. Its question and source clearly say they are a synthetic test; it is not an actual forum case, holdout evaluation or verified record. The test checks that a supplied provenance label cannot erase the response's fixture label.

## Screenshots

Only after a successful browser launch and arrival at the relevant state does the script save actual PNG captures:

- `screenshots/<run timestamp>-clarification.png`: the guided fixture asking for the missing version.
- `screenshots/<run timestamp>-desktop.png`: the answered desktop flow with evidence expanded.
- `screenshots/<run timestamp>-mobile.png`: the actual page at a 375 × 812 viewport.

Each generated screenshot is listed with its byte size and SHA-256 in that run's report. A later test failure does not retroactively make a captured screenshot a passing test. When the browser is absent, no screenshots are generated and the screenshot list is empty.

## Limits and manual follow-up

These checks do not evaluate Zebra technical correctness, citation support, model performance, actual devices, accessibility with a screen reader, operating-system IME behavior, or client acceptance. The HTTP endpoints in the script are synthetic transport fixtures; they are not Module 04. Its service and an authorized frozen case are still required for real integration acceptance.

The IME check dispatches composition and keyboard events inside a real browser; it verifies the UI guard under those events and does not substitute for entering text through an actual OS input method. The race checks exercise real fetch cancellation and delayed responses. Independent state tests cover adapters that ignore abort and delayed local file-read generation guards; the browser suite does not claim those in-process races were independently exercised here.

If a usable browser is available, a reviewer should inspect the actual desktop, clarification and mobile captures alongside the JSON record for clipping, readable hierarchy and clear synthetic labels. Screen-reader operation and a real OS IME session remain manual follow-up unless separately recorded. Never change an unavailable browser or backend from `NOT_RUN`/`BLOCKED` to `PASS` because the script is present or a DOM harness passes.
