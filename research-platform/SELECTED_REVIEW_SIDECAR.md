# Selected post-run review sidecar v2

The existing application projection v1 binds review documents to frozen model input documents. D1 has no supplied documents. Adding subsequently discovered review sources to that input would rewrite the experiment. This offline validator instead binds a separate selected-review file to the unchanged case, condition, run, input digest and published visible-output digest.

From research-platform:

    python -B -m backend.review_sidecar research-evidence/d1-20261025/selected-claim-reviews.json research-evidence/d1-20261025/research_public.candidate.json

Exit0 means STRUCTURALLY_VALID only. Exit1 rejects invalid files/schema/bindings; exit2 is argument usage. The CLI reads two explicit bounded local files and prints counts; it performs no network, database, runtime activation, writes, subprocess or publication. Filesystem assumptions are ordinary cooperative local files, not an adversarial path sandbox.

Six selected statements have two independent source reviews per statement. Their reasons are root summaries, not verbatim reviewer transcripts. All currently agree on narrow documented support with qualifications. This is not a whole-answer score, device result or proof of reviewer independence. Sidecar sourceEvidenceStatus explicitly says VERSIONED_URL_ONLY_NO_CAPTURED_SNAPSHOT. Versioned URL syntax is not proof that a page exists or supports a statement. No captured source bytes are invented.

## Contract

Closed sidecar fields retain human-readable scope, sourceSelection, integrationBoundary and assessmentRepresentation; schemaVersion2 adds caseId, runId, conditionId, modelInputSha256 and sourceEvidenceStatus. outputSha256 binds run.output.publishedTextSha256, recomputed from exact UTF-8 visible output, not raw API transport. observedAt cannot precede the run. Each claim has unique ID, unique exactOutputSpan and exactOutputSpanSha256; repeated occurrences including overlapping matches are rejected. Canonical fixed numeric-version TechDocs paths are accepted only for DataWedge, Enterprise Browser and EHS; rolling aliases, query/fragment, credentials, explicit ports and path tricks are rejected.

Exactly two distinct reviewer IDs and existing verdict enum values are required per claim, with nonblank scope/reason/limitations. The two rootAdjudication fields are needed and reason. needed must exactly match a disagreement. There is no adjudicated verdict field: differing assessments remain selected-review unresolved. The result reports unresolvedSelectedClaims without promoting the run.

The matched projection must remain completed and observational, with empty input documents and native claims/results, sourceTraceId null, reviewStatus IN_REVIEW, hardware NOT_RUN and strict eligibility false. The default demo, model input, original output and application endpoints are unchanged. A future runtime review-source registry requires a separate design; this module is not imported by runtime code.

## Newly reconciled qualifications

- C4: EHS8.0's non-custom-code recovery paths depend on User Mode USB-debugging availability. Programmatic Intent control is an alternative. The frozen phrase “exit code” means a custom programmatic exit mechanism here, not a PIN; the original answer is not edited. Fixed source: https://techdocs.zebra.com/ehs/8-0/guide/features/
- C5: DW15.0 picklist_mode enumerates OCR-or-barcode/OCR-only/barcode-only. This does not establish simultaneous capture, hardware eligibility or an implemented single-page flow. https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/
- C6: datawedge.db replacement concerns DataWedge settings/profiles, not all device data; single-profile import differs. No real import was performed. https://techdocs.zebra.com/datawedge/15-0/guide/settings/

The original three reviews retain DCP camera quick-touch behavior, licensing-page Linux/Windows inconsistency, and the narrow Android13/DW13.0.103+ integration boundary. Whole run remains IN_REVIEW; no new model or hardware execution.
