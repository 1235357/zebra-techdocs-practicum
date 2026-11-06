# Two-case evidence report preview

The report at `/mobile-evidence/` is enabled only for the exact Preview branch
`dev/mobile-evidence-view-20261106`, with the existing fixed project production
host metadata `zebra-techdocs-practicum.vercel.app`. Wrong/missing host metadata
or unavailable fixed assets fails closed with 503. This route is not enabled
for production, other review branches, or the local persistent runner.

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
requests remain denied. No original-page archive or private files are served.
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
