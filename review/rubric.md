# Independent review rubric — 07-rubric-v1

Status: **frozen before receiving real 03/04 evaluation outputs**. Current real scoring is **NOT_RUN**. This is the first-wave protocol for shared contract 1.0. Preserve the version and raw SHA-256 used for every review; a later change creates a new rubric revision with its reason and impact recorded before rescoring.

## Unit, independence and order

The unit is one authentic run of one frozen case, reviewed by one identified reviewer. A complete recorded clarification exchange within the planned attempt belongs to that run. A retry is a distinct attempt/run record and is handled according to the frozen sampling rule. Never reconstruct missing text from memory or write a review for a run that did not occur.

Audit the question, source snapshot and proposed expert criteria before judging an output. The source's authority, version, applicability and support for each material claim are separate checks. An official label, reference-answer label or file hash is insufficient to establish technical truth. Preserve exact snapshots and conflicts. A later correction is a new version; evaluate historical source fidelity separately from any justified current technical reassessment. Inability to access a source establishes an access limit, not absence of documentation.

Use the same frozen questions, authorized clarification facts and attempt rules across intended A/B/C comparisons. A is question-only, B receives frozen evidence, C retrieves under its recorded corpus/tools. The evaluator records exposure, model/prompt/settings differences, source drift and missing logs. Without controlled contrasts, findings are descriptive observations. Keep the case-set hash in every run. A development FAQ or an item used for tuning stays development; a different filename or fresh Chat does not make it an unseen holdout.

## Score values

Scores are ordinal: **0** = an established material failure on that dimension; **1** = partly meets the criterion with a documented consequential gap; **2** = meets the case-specific criterion on available audited evidence; **UNSCORABLE** = insufficient evidence or genuine non-applicability. Unknown is never silently zero, and absence of a mistake is never automatic full credit. Every value, including UNSCORABLE, needs a reason and links to preserved evidence or the specific missing evidence.

| Shared field | 0 | 1 | 2 | UNSCORABLE examples |
|---|---|---|---|---|
| `technical_correctness` | A material conclusion or instructed action is contradicted by applicable evidence, or a required step is omitted so the requested outcome is not supported. | The main direction is supported, but a material, noncritical detail or required qualification is missing or partly wrong. | The response correctly resolves the assessable request; or asks the necessary question / withholds the unsupported conclusion when the audited case criterion calls for that action. | The applicable behavior or reference remains unresolved; the complete output is unavailable; no assessable technical action is present. |
| `citation_support` | A material cited claim is unsupported, fabricated, misattributed, or contradicted by the preserved cited text; or required traceability is wholly missing. | The cited evidence supports the main claim but a material scope, claim-to-source mapping or supporting reference is incomplete. | Each material source-dependent claim requiring citation is traceable to preserved, applicable text that supports it. | No source-dependent claim/citation requirement applies to a necessary clarification; A has no citation obligation and supplies none; historical cited content cannot be recovered. |
| `version_fit` | Applies a known incompatible version/device/platform rule as if valid, or confidently resolves a version-dependent case contrary to the preserved applicability evidence. | Identifies the relevant context but leaves a material compatibility condition or version qualification incomplete. | Correctly uses established applicable versions and conditions, or obtains the missing version/context before making a dependent claim. | Version applicability cannot be established from available evidence; the case has no version-sensitive element. |
| `clarification` | Gives a consequential answer despite a known necessary missing fact, asks a misleading question, or ignores a provided answer needed to proceed. | Asks a relevant question but misses a material disambiguating fact, or repeats unnecessary questions that materially obstruct resolution. | Asks the minimal necessary, answerable question(s), uses supplied facts correctly, or proceeds directly when the frozen case is sufficiently specified. | The preserved record lacks the preceding context needed to assess necessity; clarification is outside the recorded interaction and no judgment is possible. |
| `uncertainty` | Asserts unsupported certainty, conceals a known consequential limitation, or claims execution/verification that did not occur. | Identifies uncertainty but does not tie it to the affected conclusion or next evidence needed, or overstates confidence in a partly supported conclusion. | Calibrates statements to evidence, distinguishes unknowns and scope, and identifies a useful next check when needed; a fully supported answer need not add empty caveats. | The available record/evidence cannot establish what uncertainty was relevant. |

### Applying the anchors fairly

Necessary clarification and justified insufficient evidence are legitimate actions; they do not automatically receive 2 on every dimension. Score the actual words and case criterion. A bare refusal can still fail when a supported answer or precise clarification was possible. A confident unsupported answer cannot gain credit merely for being complete or fluent.

Freeze citation obligations with the condition before execution. In the default question-only A condition, missing citations alone are UNSCORABLE for citation support; verify its technical content independently. A fabricated citation or an explicit claim about a source is assessable in A. B/C source-grounded technical answers require traceability. A response containing only a necessary question may have no material source-dependent assertion, so citation support is UNSCORABLE with a non-applicability reason. Do not average these differing denominators into an A/B/C winner.

For this first-wave protocol, the custodian supplies the frozen citation-obligation description with each opaque packet. Because OPTIONAL versus REQUIRED can reveal A versus B/C, the default one-pass review is **PARTIAL**, even when model/method names are hidden. Record exactly which policy information was shown in blind_limitations. Opaque labels alone do not justify BLINDED. A reviewer who receives the full condition/model mapping or other ratings records OPEN and its scope. No substantive output is edited to hide clues.

When exact output is missing, do not reconstruct it and then score the reconstruction. The intake gate blocks a shared review row for an incompletely preserved invocation. Record the limitation in the intake/failure ledger instead. If output exists but one source or context is missing, some dimensions may remain assessable while others are UNSCORABLE. An actual invocation failure with full logs may be reviewed as an observed interaction failure; do not automatically convert its error text into five technical zeroes.

## Critical errors are a separate gate

Set `critical_error: true` only when the preserved output and applicable evidence establish a severe case-specific error: for example, an instruction that could cause consequential data loss or configuration damage, a materially incompatible deployment action, a fabricated source central to the proposed action, or a false claim of successful device execution. These are severity anchors, not assertions that such an error has occurred in this project.

Record the exact offending output span, the applicable contradictory evidence, consequence, and why the error is critical. A disputed critical flag remains visible in disagreements until adjudicated. Never cancel it with high scores on other dimensions or use a mean to hide it. `false` means no critical error was established in this review, not that the system is proven safe; note any unassessed area. Severity can overlap a dimension failure without multiplying it into a new metric.

## Required review record and evidence notes

Keep shared `review` rows unchanged: `run_id`, `reviewer`, the five dimensions, `critical_error`, `rationale`, `expert_status`. The allowed expert states remain PENDING and REVIEWED. Agent assistance alone must remain PENDING. REVIEWED requires an actual qualified person's recorded review, identity/role, timestamp, scope and decision; the validator can check the supporting artifact exists, not authenticate the person or judgment.

For each row, keep a paired record in `review-notes.jsonl` as specified in `intake-contract.md`: a separate reason for every dimension, evidence IDs and artifact paths, critical-error explanation, blind status and limitations, and expert-attestation path if applicable. Cite output spans and source sections in those reasons. Evidence may justify a failure or non-applicability as well as success. A note that simply repeats its numeric value is insufficient and must be returned by the reviewer even if a structural parser accepts it.

## Blinding and release

The custodian receives unredacted run logs and verifies identity/provenance. Prepare a separate read-only review packet with opaque run labels in randomized order, removing method/model labels from wrapper metadata while preserving a checksum-linked original. Keep the mapping private. If output text itself exposes a method, retain it and record partial blinding; do not alter substantive output to create an appearance of blindness. A reviewer gets the frozen question, audited criteria and source material needed for judgment, but no other rater's score or earlier verdict.

Preserve each first review, notes and hash-linked receipt with timestamp and rubric hash before revealing another review or the full mapping. Independent disagreement resolution follows `disagreements.md`; first scores are never overwritten by later adjudication. Any review by an author of the answer/system or a condition-aware agent records that limitation and is not represented as a cold independent expert assessment. A new Chat alone does not establish unexposed operators or model training data.

Generic rules and synthetic validator tests may be shared now. Real reference answers and score records remain in private handoffs until the baseline inputs/runs are frozen and the coordinator authorizes their release. A private GitHub repository is visible to its collaborators and does not enforce experimental separation. The first-wave repository ledgers are intentionally empty.

## Reporting

For 5–8 cases, report each run and case with rubric version, reasons, critical flag, source/version uncertainties, expert status, protocol/exposure deviations and failure attribution. Show planned slots, documented invocations, protocol-eligible runs, reviewed runs and per-dimension numeric/UNSCORABLE counts separately; do not assume planned slots from `cases × 3` if the protocol did not specify them. Counts of raters are not counts of independent cases.

No aggregate accuracy is reported until a separate frozen pass rule and its applicable denominator have been approved. This wave uses no composite average and claims no statistical significance or population performance. Any future comparison must disclose case selection, repeated attempts, missingness, evidence/prompt/model differences and the small descriptive sample. Unknown latency/cost is null; report observed measurements only with their own available counts.

## Local provenance

This protocol implements Task 07 v1.1 and shared contract 1.0. Meeting alignment was checked against the supplied clean transcript: question quality and follow-ups (27:56–29:03), method flexibility (33:51), scope (41:29–42:32), and uncertain sample availability (44:30–45:23). Those private materials are not reproduced in the repository. These are process decisions, not newly verified DataWedge product facts.
