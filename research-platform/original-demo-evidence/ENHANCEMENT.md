# Original TechDocs snapshot + evidence enhancement

This directory is the **separate enhancement layer**, not a replacement website. The original homepage snapshot is owned by the adjacent `site/` acquisition/integration work. The overlay adds one host element; its controls, content and styles stay inside an open ShadowRoot. It does not clone, replace, restyle, reorder or remove the original page's nodes or legal notices. The snapshot itself is static and may omit upstream live search/dynamic controls; the UI identifies that limitation and does not claim live-site equivalence.

## Integrate

Serve only these three runtime assets using the existing fixed allowlist, not an unrestricted filesystem route:

- `/original/enhancement/overlay.js` → `overlay.js`
- `/original/enhancement/bootstrap.js` → `bootstrap.js`
- `/original/enhancement/overlay.css` → `overlay.css`

Append these two external scripts to the approved snapshot HTML, without replacing its content:

```html
<script defer src="/original/enhancement/overlay.js"></script>
<script defer src="/original/enhancement/bootstrap.js"></script>
```

Bootstrap mounts only `/original`, `/original/`, or `/original/index.html`. It performs no routing/navigation and ignores every other path. `ZebraEvidenceOverlay.mount(window)` is idempotent for one document; `setMode('original'|'enhanced')` switches the panel; `detach()` removes the added host and restores prior focus when appropriate. Shadow DOM is required; there is no style-leaking fallback.

The existing same-origin API must be the fixed public projection (`create_public_demo_app`), not a new/private backing service. The overlay GETs `/api/cases` only after the visitor chooses Enhanced, verifies `mode === 'PUBLIC_READ_ONLY'`, then GETs an ID selected from that catalog at `/api/cases/{id}`. The initial Original view makes no **data API** requests (the page still loads the static enhancement scripts and stylesheet). HTTP origins are derived from `window.location.origin`, not an upstream HTML `<base>`.

`script-src 'self'`, `style-src 'self'`, and `connect-src 'self'` already permit this layer. It needs no inline script/style, iframe allowance or security-header relaxation. Keep the original snapshot's separate CSP/asset review intact. No new endpoint, package/dependency, credential, database, deployment setting or migration is introduced.

## Visible functionality

- **Original / Enhanced** toggle: the base remains visible; only the enhancement's panel opens/closes.
- Public-case selector reading the existing API's actual five-case projection.
- Reported device/framework/installed version versus reported API version; missing values remain **Not reported**.
- **Known unknowns**, never a silent installed-version substitution or “unsupported” verdict.
- Two existing official-source reviews when available, including applicability, conditions, next verification and not-established findings.
- Two existing **historical exploratory** runs where available: exact retained excerpts inside expandable steps, observed date, model/version uncertainty, no-device-test and no-baseline labels, and allowlisted versioned source links.
- Cases without runs explicitly state **no recorded model response; no answer generated**.
- A deliberate same-origin workbench link equivalent to `/#case=CASE_ID`; it does not iframe or replace the original page. The resolved href is bound to the current origin to resist upstream `<base>` interference. `data-relative-href` retains the reviewed relative target for inspection.
- Scoped Escape, Original and close controls; retry on failed requests; abort and epoch protection against stale/repeated selection responses. Original-page keyboard handlers are not intercepted globally.

No form accepts arbitrary URLs or free-text generation requests. No POST/PUT/DELETE, model call, storage API, transcript, customer record, background external fetch, save simulation or newly inferred response is used. Source URLs are navigation-only links restricted to HTTPS `techdocs.zebra.com` and `stackoverflow.com`, without userinfo/nonstandard ports. Untrusted text uses `textContent`; disallowed links become inert explanatory text. The JSON size check happens **after** `response.text()`; this is not a streaming response-memory bound.

## Tests and evidence

Run from this development checkout with the existing Node runtime:

```sh
node --test development/projects/zebra-original-overlay/enhancement/overlay*.test.js
```

**17/17 PASS** on 2026-10-23:

- 10 contract/request tests against the actual retained five cases, two runs and two source reviews; mode/schema/path validation, safe sources, GET-only requester, HTTP/JSON/timeout/cancellation handling, no HTML parsing/persistence.
- 7 synthetic DOM/state tests: original node identity/handlers, delayed fetching, catalog/review/unknown rendering, scoped Escape/focus restoration, cancellation, latest-selection wins, non-public refusal/retry, literal API text and withheld unsafe links.

The DOM fixture is explicitly **synthetic**, not the copied original site and not a browser. These checks do not establish visual fidelity, CSS layout, screen-reader performance or hosted integration.

**Real browser test: NOT_RUN.** The installed Chromium launch failed under the runtime sandbox (`socket() failed: Operation not permitted`); a narrowly scoped escalation attempt also failed in the runtime wrapper before launching. No browser result is claimed. The alternate browser harness is excluded from this deliverable. The integrating owner performs actual hosted visual, desktop/mobile, CSP, API-error, keyboard, source-link and workbench-link checks through the existing authorized CUA browser.

## Integrator's final acceptance

1. Keep the approved snapshot and source/asset manifest separate from this enhancement.
2. Serve the three static files and inject only the two script tags.
3. Confirm Original shows the static snapshot and only the clearly labelled compact enhancement toolbar; Enhanced leaves the original base visible.
4. Inspect all five cases, including no-run/source-review and missing-version cases, via the actual public API.
5. Check Original, repeated selection, close/Escape, retry, desktop/narrow layout and independent workbench navigation; verify no external data/write/model requests.
6. Record the actual hosted result. No push or deployment was performed by this enhancement implementation.
