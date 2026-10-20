# Static research review preview

Publish root: `demo/`. This is an isolated, dependency-free static display, not the model or evaluation runner. Preserve deployment protection and review the output file list before sharing. No production rollout is requested by these files.

Run with Node 22+: `node --test tests/demo.test.mjs`, then `node --check demo/app.mjs`, `node --check demo/core.mjs`, `node --check demo/catalog.mjs`.

The five cases are short task-level public-question paraphrases from the frozen Module 01 case set at source commit 0b67fbce094d2c108e21fd3fdf5ce26ed2cd7a7a. Full posts, usernames, code and private materials are excluded. This is a condensed display projection, not an equivalent experiment input. Source timestamps retain their original instant while normalizing UTC serialization from `...52Z` to `...52.000Z`.

All experimental conditions are NOT_RUN and metrics null in this frozen preview. Engineering checks are not research results, client acceptance or device verification. Browser verification and client access require separate checks. Release sourceRevision is deliberately null; deployment source SHA must be verified independently, not self-referentially embedded.

Feedback remains per-case memory only and vanishes on reload. Only touched, valid current-case feedback is previewed and downloadable. No data is sent. Downloading regenerates exportedAt, preserves eventAt, shows the final JSON and downloads those same bytes. All timestamps are client-generated. A static same-origin fetch loads release.json; there are no other application network requests.

Website content allowlist: index.html, styles.css, app.mjs, core.mjs, catalog.mjs, release.json. vercel.json is deployment configuration. Do not publish tests, this README, build manifest or workflow as website output. Configure the Vercel project root as demo; no build, framework, dependencies or environment variables are needed. This configuration does not change Vercel authentication/access settings.
