# Frozen v2: overall method comparison

Authoritative local experiment: frozen-v2/. This directory contains the current preparation-only design; no model has been run. Grammarly: NOT_RUN.

## Evidence gap closed

The official pages were reread through the connected web reader on November 9. inputs/official-context-packets.json now contains section-located, source-grounded paraphrases with the missing conditions. They are explicitly NOT verbatim full-page excerpts or historic snapshots. Raw HTML hashes from this new reading are unavailable and are not fabricated; exact local packet bytes are hashed in the manifest.

TC26 context covers scanner acquisition, callbacks, enable-before-configuration, guarded Idle/IsEnabled/no-pending read, and pause/resume/destruction cleanup. Source: https://techdocs.zebra.com/emdk-for-xamarin/7-0/tutorial/barcodeapitutorial/ . The documented 7.0 version is not evidence of the question author's installed version.

DataWedge context covers hardware/OS applicability, Professional-series licensing and the specific 8.1.45 configuration/renaming changes. Source: https://techdocs.zebra.com/datawedge/8-1/guide/about/ . These conditions do not prove the cause of a missing option on an unidentified device running reported 8.1.39.

## Frozen design and reproducibility

Two real public development questions × two input methods × three repeats = 12 planned generations, all NOT_RUN. Methods are question-only versus the same question with a fixed source-grounded official-context packet. Model, provider, system instruction, settings and tools must be identical across arms; fresh conversation for each run, no browsing. This isolates supplied context, not retrieval, model ranking or RAG performance. Three repeats describe within-case variation, not three independent questions.

Reuses the existing five-dimension 0–2 review protocol, with separate critical-error flags and device outcome. Sources, question paraphrases, protocol, per-run input identity and shuffled run order are frozen. Export rejects changed input bytes, changed questions/arms/repetitions/order or duplicate run IDs. Existing experiment directories cannot be overwritten by preparation.

Commands:
- python -m unittest -v
- python pilot.py export --directory frozen-v2 --review-directory reviews/first-review
- For a genuinely new experiment, use a NEW directory and versioned experiment identity; do not modify this frozen v2.

## Leakage and review boundaries

No forum replies, findings, proposed page revisions, gold labels or source assessment are included in model payloads. Question-only payloads have only the question and known version facts. The context condition adds only the documented conditions packet.

Reviewer exports contain question, exact response, review fields and opaque randomized IDs, with no model/provider/arm/run IDs or input packet. The coordinator key remains separate. Export rejects outputs containing literal run/arm/model/provider labels and requires coordinator review rather than silently rewriting a real model response. Citation URLs are deliberately retained because grounding must be assessed; citations, style or self-identification can still reveal method or model. Therefore this is label masking, not guaranteed double blindness. Reviewers record their arm guess. Any later redaction must retain raw output, a redaction log and independent review, not replace the raw result unnoticed.

Supply the same controlled reference packet to each reviewer, separately from model inputs; expert adjudication is still NOT_RUN. Do not count forum replies as gold. Missing scores, latency, tokens and cost remain null/NOT_REVIEWED, not zero. Report all 12 outcomes including failures and unresolved cases, per-case paired results and critical errors; do not infer population accuracy from two selected development questions.

## Actual execution receipt

18 bounded stdlib tests pass, including frozen-input tampering rejection, overwrite protection, metadata masking, explicit output-label leakage rejection, and completeness of contextual sections. Synthetic responses exist only in temporary test directories and do not enter frozen-v2 results. Actual model calls, scoring, device experiments, client validation, deployment and Grammarly: NOT_RUN. frozen-v2/review/coverage.json independently reads 12 planned, 0 completed, 0 failed, 12 NOT_RUN, 0 scored.

## Existing module integration

This is an additive development-method plan, not a replacement for module 03 baseline/record_run.py, module 07 scoring or their shared contract. It does not write their run ledgers. Before real runs, adapt the frozen inputs into the existing recorder and have independent review validate that bridge. The local completed-output validator checks provenance shape, not proof that a provider call occurred; an operator statement alone cannot establish execution.

This branch adds no HTTP routes, database access, credentials, dependencies, workflows or model calls. Its exact branch name is guarded by the existing asset-free 503 path before persistence configuration in every environment. It is not a demo release.

## Immutable review export correction

Each export must use a nonexistent output directory. An existing directory, including an empty or partially written export, is rejected before blind-ID shuffling; existing scores, reviewer names, mappings and coverage bytes remain untouched. Use --review-directory with a fresh path for a separate review batch. Existing frozen-v2/review files are the original zero-run receipt and remain unchanged. A failed new write may leave a partial directory; preserve it for diagnosis and choose a new path rather than retrying over it. Randomized IDs are batch-local and must not be compared across new batches without their separate coordinator keys. This protects cooperative local runs, not adversarial filesystem mutation after directory creation.
