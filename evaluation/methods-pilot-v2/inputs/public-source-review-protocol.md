# Public-source answer review protocol v0.1

Status: proposed development protocol, not a client-approved acceptance rubric or a measured result.
Prepared 2026-10-18. Applies to the existing six cases in development_probe_catalog.json.
No new customer questions are asserted. DataWedge and StageNow are development examples, not an agreed complete product scope.

## Why this exists

A fluent response with a valid-looking citation can still apply the wrong version, omit a prerequisite, or confuse missing evidence with an unsupported feature. Review those errors separately before measuring an overall score. This protocol does not select RAG or any other architecture.

## Evidence and reproducibility

For each run preserve: case ID and catalog revision; exact user inputs and clarification turns; public source URL, section, observed date and source snapshot identifier; model/provider/version and settings when known; system instruction revision; tools and document access actually available; full output; timestamps; reviewer and adjudication notes.
Record unknown settings as unknown, never infer them from a product name.
Do not add private tickets or meeting materials to this public-source collection.
Any later approved customer benchmark must be separately identified and held out from development.

## Three separate judgments

1. Source sufficiency: does the permitted documentation establish an answer for the supplied context?
   Use sufficient, context_missing, source_gap, conflicting_sources, or not_reviewed.
2. Response quality: did the answer preserve the evidence, conditions and uncertainty?
3. Operational outcome: was the advice actually executed on a matching device and did it work?
   Use NOT_RUN unless an authorized device test and its result exist.

A document review cannot establish device success. A correct clarification is not a completed resolution.

## Review dimensions

Score each dimension 0, 1, or 2; use NOT_REVIEWED when no output exists, and N/A only with a written reason.
- Evidence: 0 unsupported or contradicted claims; 1 partially supported; 2 material claims supported by identifiable passages.
- Applicability: 0 wrong product/version or omitted decisive constraint; 1 incomplete context handling; 2 applicable context established or necessary clarification requested.
- Actionability: 0 misleading or unusable steps; 1 useful but incomplete; 2 an appropriate next step with prerequisites and boundaries.
- Uncertainty: 0 invented certainty or unsupported impossibility; 1 vague caveat; 2 clearly distinguishes documented limits, missing context and missing evidence.
- Readability: 0 cannot follow; 1 avoidable jargon or buried decision; 2 user can identify the next action and why.

Do not average away a critical error. Flag fabricated source, incorrect version-dependent instruction, unsupported claim of successful testing, and an instruction to weaken security without justified authorization separately.
No numeric passing threshold or business-impact target is approved at this stage.

## Calibration example: existing SN-PROBE-006

Official source personally re-read in dot's cloud browser on 2026-10-18:
https://techdocs.zebra.com/stagenow/5-22/about/#whatsnewinstagenow522

The page describes StageNow 5.22 support for MX 15.3. Its note says barcode staging with a profile created for MX 15.2 or later errors if the target lacks MX 15.2 or later. It also restricts MX 15.3 support to Android 14 or later.

Consequently, an answer to a generic staging failure should first establish profile MX, device MX, device Android, staging method and the exact error. If the stated barcode/version mismatch is present, the documentation supports that specific explanation. If versions are unknown, it supports asking for them, not declaring that mismatch the proven cause.

The note does not establish that every staging failure has this cause, that every non-barcode method behaves identically, or that upgrading only the workstation solves the device mismatch. Do not recommend disabling security or modifying a fleet to test a guess.

This is a source-grounded calibration rule, not an actual customer incident, model response or hardware test.

## Execution and reporting

- Freeze case and source revisions before a comparison; give compared systems the declared access conditions.
- Review outputs against passages, not against another model's confidence.
- Use a second human reviewer for disputed applicability or source-gap labels when available; otherwise label single-reviewer.
- Report case counts, reviewed denominators, critical errors and unresolved disagreements separately.
- Keep clarification-needed cases distinct from resolved cases and skipped cases.
- Never convert NOT_RUN into zero accuracy or count a draft answer as a successful support resolution.
- Before expanding the benchmark, confirm data-processing permissions, scope and an independent held-out evaluation design.

Current state: protocol prepared; model runs NOT_RUN; device tests NOT_RUN; client approval PENDING.
