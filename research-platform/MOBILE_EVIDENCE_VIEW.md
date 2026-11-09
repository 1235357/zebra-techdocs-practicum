# Two-case evidence report routing

The report at `/mobile-evidence/` is selected by either:
- The exact Preview branch `dev/mobile-evidence-view-20261106`.
- The exact `main` branch with `VERCEL_ENV=production`.

Both require the existing fixed project production-host metadata
`zebra-techdocs-practicum.vercel.app`. Other branches keep their existing
behavior. Missing or incorrect host metadata does not expose this report.
The main composition retains the existing approved original-page routes;
the Preview composition does not enable them. Asset or seed failures do not
fall back to a database or persistent adapter.

This is source routing only, not deployment evidence. The candidate is
submitted for development review, not merged to main. A separately verified
target, exact deployed commit, and hosted readback remain required.

The homepage links to a static, script-free report over the two public-source
cases already published in the PR32 research snapshot. Question paraphrases,
historical replies, official documentation, preliminary assessment, missing
evidence and later-version resolution status are explicitly separated. Neither
case is a verified answer or device fix. There is no model/hardware run,
customer acceptance, live forum refresh or later-release resolution finding.

The separate question-only JSON is byte-identical to the reviewed snapshot. It
does not contain replies, findings or documentation-derived answer information.
It is a reviewed paraphrase, not a blind holdout. The new report is not added to
the existing case/model/draft input catalog. There are no model calls, forms,
storage APIs, database access or external automatic requests on the report.

The existing seven-case public projection is unchanged. All saved-analysis
requests remain denied. The report adds no original-page archives or private
files; the exact main composition retains its existing approved original-page routes.
Only three fixed, bounded, no-symlink report assets have explicit GET routes.
The shared security headers are retained. This change does not modify a Vercel
setting, workflow, database, dependency, main branch or production deployment.

Regenerate the report offline from the repository root with
`python -B research-platform/tools/build_mobile_evidence.py`, or pass `--check`
to verify committed assets without rewriting. Run the platform's full Python
suite in normal and optimized modes, its frontend Node suite, the snapshot
validator/tests and the scoped runtime tests before publication. Actual hosted
readiness and browser rendering must be checked for the precise deployed head;
passing local tests is not evidence of a successful hosted deployment.

The exact review branch `dev/main-mobile-evidence-local-20261109` returns
a fixed, asset-free 503 in every environment, before database configuration
is read. This branch does not expose the proposed main report. Creating a
review branch may trigger the existing Vercel integration; that is not
evidence of a published report or a main deployment.
