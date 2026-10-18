# Evaluation plan — presentation and conditional image interpretation

**Case:** `DW-DEV-VISUAL-SETCONFIG-001` · `official_faq_dev` · development partition  
**Protocol status:** `NOT_RUN`. No participants, scored pilot, model calls, image dataset, timings, costs, or outcome statistics exist for this plan.

The question is: **Where do BARCODE and INTENT parameter Bundles belong in a SET_CONFIG request, how does the structure differ between DataWedge 6.5 and 6.6+, and what does an API success result establish?**

The technical inventory is C1–C8 in [interface.md](interface.md), supported by S1–S5 in [source-brief.md](source-brief.md) and [source-map.json](source-map.json). These are supplied documentation references, with root observation time `2026-10-18T18:39:58Z`; their raw HTML hashes are unavailable. Their use does not establish device behavior. This protocol does not fetch new evidence.

## 1. Three distinct activities

| Activity | Input and operation | Role here |
|---|---|---|
| Visual output explanation | Author an editable diagram or storyboard from verified text. | The present documentation deliverable; output creation is separate from measuring its usefulness. |
| VLM image input | Give an image to a vision-language model and evaluate its interpretation. | Conditional future experiment only. This case has no image input and requires no VLM. |
| RAG | Retrieve evidence to support an answer. | Separate from presentation and image interpretation. The present comparison supplies the same fixed evidence; it does not compare retrieval systems. |

The primary experiment compares human answers after matched text or diagram exposure. The separate VLM protocol below cannot establish that the diagram improves human understanding. Neither study is an Android execution test. No learning, speed, superiority, or transfer benefit is claimed.

## 2. Text-versus-diagram estimand and material freeze

The primary estimand is the difference in mean first-response correctness score, **D minus T**, for the recruited developer population under a fixed 90-second exposure followed by an unaided answer phase. Scores range from 0 to 6. This measures performance on this development question after brief exposure. It does not measure live documentation lookup, durable learning, or performance on unseen tasks.

| Condition | Sole condition-specific material | Common material and behavior |
|---|---|---|
| T — text | The “Reading this explanation” block and C1–C8 of `text-equivalent.md`, rendered with claim headings and evidence labels in the frozen study wrapper. | Exact question; same technical facts and evidence; same scope and status notes; same exposure and answer interface. |
| D — diagram | The seven nodes, E1–E6, and C1–C8 content from `diagram.svg`, with all technical labels, boundaries, and evidence tags in the frozen study wrapper. | Exact question; same technical facts and evidence; same scope and status notes; same exposure and answer interface. |

**Participant-visible boundary.** The stimulus is the specified technical excerpt plus a common wrapper, not an unrestricted view of either delivery file or repository. Both wrappers show the same title and exact question; case ID and development-example context; document versions 6.5, 6.6, and 15.0; unknown installed version; containment legend; incomplete/non-executable scope; and the fact that device behavior and reader outcomes have not been tested. Preserve every answer-bearing statement in the selected C1–C8 content. A common note states that the illustrated array is the multi-plugin form, not a universal requirement for every one-plugin example. Use the same S1–S5 appendix in both conditions.

Exclude `README.md`, implementation instructions, this protocol, comparison/review records, delivery navigation, companion-format links, and filesystem or repository browsing from both conditions. The text file's “Sources and use” section is not a T-only stimulus: its technical evidence access is replaced by the identical common appendix, and its delivery links and administrative retrieval timestamp are omitted from both participant screens. Similarly, omit SVG delivery navigation such as the source-map filename; preserve its document-version context in the common wrapper. The retrieval timestamp and raw-hash availability remain coordinator provenance records, not one condition's additional context. Screen-reader descriptions or other accessibility alternatives that convey an additional textual explanation must also be matched and frozen across conditions; an unplanned modality substitution cannot be pooled into the same comparison.

Freeze the rendered study screens and the underlying bytes with SHA-256 before recruitment. Confirm parity through [comparison.md](comparison.md): E1–E6, C7's version **and common legacy ACTION**, and C8's operation status **and validation limit** must all be present in both conditions. The same incomplete, non-executable scope and containment legend must be available in both. Neither condition may add an answer-bearing example, tooltip, caption, explanation, or link content absent from the other.

Show the same S1–S5 evidence appendix during exposure, with matching source versions, URLs, and locators. External links are inactive during the timed task. The storyboard, subtitles, narration, worked answer, rubric, feedback, retrieval tools, and code assistance are not participant materials. Use one fixed workstation/viewport, equal zoom and navigation controls, and readable text in both conditions. Before freezing, calibrate both actual study screens for content, readable type, visual access, and access to every claim. Record the exact viewport, fonts, zoom, excerpts, and evidence controls with screen captures and hashes. This study-interface calibration is distinct from the existing artifact review and remains NOT_RUN. If a screen hides or clips a fact, repair and refreeze both-condition parity before enrolling anyone.

## 3. Execution sequence and exact timing

The following constants are protocol choices, not measured results: **90,000 ms exposure**, **180,000 ms answer deadline**, and a **1:1 assignment ratio**.

1. Complete the prerequisites in section 7. Obtain the agreed participation consent and use anonymous participant IDs. Record prior Android development experience, whether the participant has used DataWedge, and whether they have previously configured SET_CONFIG. Ask no factual pretest that teaches this case's answer.
2. Enroll each eligible participant once. Allocate T or D using a reproducible, balanced random schedule for the frozen even sample size. Record the allocation seed and schedule hash in the restricted study record; conceal future assignments from recruitment staff and all assignments from scorers. Prior experience is recorded before allocation. It is descriptive or used in a separately predeclared adjustment; it must not prompt outcome-dependent reassignment.
3. Load the assigned material fully before exposure. Start exposure only when the question, the complete condition screen, and its common evidence appendix are accessible. Record `exposure_start_utc`, `exposure_start_monotonic_ms`, and a loaded-screen event. Hold exposure for exactly 90,000 ms. Submission is disabled and the answer editor is absent during this period.
4. At exposure end, hide all condition and evidence materials. Show one identical empty plain-text answer box with the exact question above. Instructions are: “Explain your answer in your own words. You may quote identifiers. Submit once when finished.” Begin the answer timer when this screen is fully visible and editable. Record `answer_start_utc` and `answer_start_monotonic_ms`. The measured answer latency excludes the fixed exposure.
5. Permit no return to the material, notes, web search, model assistance, or other version of the same question before the first response is sealed. A final Submit action locks the current answer and records `submit_utc` and monotonic elapsed milliseconds. The server records receipt separately; server transport latency is not substituted for participant answer time.
6. At 180,000 ms, disable editing and automatically seal the current draft with `closure_reason=timeout`. A timeout draft is the first scored response even if incomplete. Empty drafts remain empty. Use the earlier of a valid submission event or the deadline; a submission timestamp after the deadline is late and does not replace the sealed deadline draft.
7. Store condition assignment, material hashes, all timing events, closure reason, the original response bytes, and a response digest in an append-only record. Preserve the first sealed answer. Corrections made before submission are part of that answer; later responses cannot replace it. Do not provide feedback until the answer is sealed. If any later feedback is collected, label it outside the primary outcome.
8. Remove allocation and material metadata from the scoring view and randomize response order. Obtain independent scores from two blinded assessors, reconcile as specified below, then unlock condition labels for analysis. Freeze the analysis dataset and retain its hash before calculating results.

If focus is lost, the page is hidden, or loading/timing fails, log the event and its duration. Do not silently reset timers or grant extra exposure. These events remain protocol deviations and are handled with the denominators below. This plan supplies procedure and record requirements; the participant interface and logging implementation are still `NOT_RUN` and must pass an unscored timing rehearsal before recruitment.

## 4. Frozen six-item binary rubric

Each item earns **1 only if every required component is present and uncontradicted**; otherwise it earns **0**. There is no partial credit within an item. The total is the unweighted sum, 0–6. Correct examples below illustrate sufficient answers; matching their wording is unnecessary. Ordinary descriptive words may vary. A purported literal key or value must not introduce a wrong case or namespace. Unambiguous short names such as SET_CONFIG or ACTION are acceptable when they clearly refer to the displayed DataWedge API identifiers.

| Item and coverage | Required meaning for 1; sufficient example | Example earning 0 | Critical error if explicitly asserted |
|---|---|---|---|
| R1 — main extra; C1 / E1 | The request Intent's `com.symbol.datawedge.api.SET_CONFIG` extra contains the main Bundle. Example: “The Intent carries the main Bundle in its SET_CONFIG extra.” | “PLUGIN_CONFIG is an Intent extra containing the main Bundle.” An unexplained list of keys is also insufficient. | CE1: placing the main Bundle under the wrong Intent extra or reversing that containment. |
| R2 — array and peers; C2–C4 / E2–E4 | In the illustrated 6.6+ multi-plugin form, the main Bundle's `PLUGIN_CONFIG` holds a plugin Bundle array; BARCODE and INTENT are peer members identified by their own `PLUGIN_NAME`. Example: “Main.PLUGIN_CONFIG is an array containing peer plugin Bundles, named BARCODE and INTENT by PLUGIN_NAME.” | “INTENT is nested inside BARCODE.” “PLUGIN_CONFIG is an array” without identifying the parent and the two peer members is incomplete. | CE2: wrong main/array/member hierarchy or nesting one shown plugin inside the other. A blanket assertion that every 6.6+ one-plugin request must use an array also earns 0 and CE2. |
| R3 — each PARAM_LIST; C5–C6 / E5–E6 | Each shown plugin contains its own parameter Bundle under its own `PARAM_LIST`. Example: “BARCODE's PARAM_LIST contains BARCODE parameters; INTENT's PARAM_LIST contains INTENT parameters, inside their respective plugin Bundles.” | “Both plugins share one PARAM_LIST in the main Bundle.” Correctly locating only BARCODE's parameters omits a required component. | CE3: a shared or misplaced PARAM_LIST, swapped owners, or parameter Bundles placed directly in the plugin array. |
| R4 — legacy representation; C7 | In 6.5, `PLUGIN_CONFIG` holds one plugin Bundle and each plugin needs a separate request; 6.6 adds configuring multiple plugins in one request. Example: “Use one plugin Bundle per PLUGIN_CONFIG request in 6.5; the single-request multi-plugin form arrives in 6.6.” | “The same multi-plugin array works in one 6.5 request.” Mentioning two versions without their structural difference is insufficient. | CE4: applying the multi-plugin single-request capability to 6.5, or reversing the version boundary. |
| R5 — common legacy action; C7 and C1's action | Both legacy plugin requests use the same `com.symbol.datawedge.api.ACTION` string. Example: “The BARCODE and INTENT requests both use the common DataWedge API ACTION.” | “Use a BARCODE action first and a different INTENT action second.” “Send two requests” without their shared action omits the item. | CE5: different plugin-specific request actions, or substituting the SET_CONFIG extra key as the request ACTION value. |
| R6 — result limit; C8 | `RESULT` reports operation success/failure; success alone does not verify individual scanner-input/intent-output parameters or actual scan/output behavior; validate on the target device. Example: “RESULT is operation status. Success alone cannot prove the input/output parameters and actual scanning or delivery work; check behavior on the device.” | “SUCCESS guarantees valid parameters and working scans.” “Test the device” without explaining operation status and its limit is incomplete. | CE6: treating API success alone as a guarantee of parameter validity or actual scanner/output behavior. |

**Contradictions and omissions.** A response that states both the correct relationship and an incompatible relationship receives 0 for the affected item. Apply the corresponding critical-error flag when the incompatible assertion is in the CE1–CE6 inventory. Do not infer which statement the participant intended. An explicit retraction within the sealed answer, such as “Correction: INTENT is a peer, not inside BARCODE,” withdraws the rejected assertion and can earn credit. A correct prose description accompanied by conflicting pseudocode receives 0 for the relevant item. Omission earns 0 but is not itself a critical error. An empty answer earns six zeros and no inferred critical errors. Multiple mistakes within one item still yield one zero; preserve all applicable CE labels. Record unsupported out-of-scope statements separately without inventing new scored criteria or critical-error categories after inspecting responses.

**Blinded scoring.** Assessors receive the exact question, this rubric, the source-backed reference inventory, and anonymized responses. They receive neither condition labels nor condition screens, timings, experience, or participant metadata. Each assessor records six binary scores, CE1–CE6 flags, and short quotations supporting failures. They work independently before seeing the other's marks. Keep both original score vectors and their disagreements. A third blinded adjudicator resolves every disagreement using the same frozen rules and records the final decision and reason; the adjudicated vector is the primary score. Report pre-adjudication item-level agreement with its numerator and denominator. If the participant's wording reveals the presentation, flag `possible_blind_break`; retain the unedited response and report the count. Do not rewrite answers to manufacture blinding.

## 5. Denominators, timeouts, and nonresponse

| Record class | Correctness handling | Timing handling |
|---|---|---|
| Submitted before deadline | Score the first sealed response. | Observed submission latency from answer-screen readiness to Submit, in milliseconds. |
| Nonempty timeout draft | Score the draft using the same rubric; label timeout. | No observed submission time. Administrative right censoring at 180,000 ms. |
| Empty timeout / no answer | Six zeros; label nonresponse. | No fabricated completion time; administrative right censoring at 180,000 ms if the answer phase started and was observed to its deadline. |
| Disconnect or early abandonment | Score the sealed recoverable draft if any; otherwise six zeros. Preserve the failure reason. | If no submission exists, censor at the last confirmed observed elapsed time, not automatically at the deadline. Flag potentially informative dropout. |
| Failure before usable exposure or answer-screen start | Six zeros in the primary retained-randomized analysis; record the technical failure. | Answer latency is unavailable (`null`); no answer-phase timer is invented. |
| Participant requests data removal | Follow the consent terms and remove the affected data from retained analysis. Report a removal count only where permitted. | Do not keep or reconstruct a prohibited response or latency. |

The primary correctness denominator for each condition is **all randomized participants whose allocation/outcome records may be retained**, including retained timeouts, empty answers, technical failures, and abandonments. Report enrolled, randomized, permitted removals, retained randomized, exposure-completed, answer-phase-started, submitted, timeout, nonresponse, and technical-failure counts by condition. Every item proportion uses the same retained-randomized denominator; its numerator is the number earning 1. Report the total-score distribution and the fraction of participants with at least one critical error with explicit denominators. A participant with several critical errors counts once in that fraction; also report each CE label separately.

A predeclared sensitivity analysis may omit documented loading/timing failures and prohibited assistance, provided the reasons were recorded before unblinding and both condition counts are shown. It supplements the primary retained-randomized analysis. Missing demographics do not remove an otherwise scorable answer. Recruitment balance, dropout, or scores must not trigger ad hoc exclusions.

Report answer-time distributions for valid observed submissions with their condition-specific number of submissions: individual elapsed times or an empirical distribution, median, quartiles, and range where defined. Show timed-out and early-censored counts/times alongside them, and report the number of answer-phase starts. These responder-only distributions must not be described as the timing of all participants. A fast wrong response remains in that descriptive distribution; any correct-response-only timing view is explicitly secondary and gives its smaller denominator. Do not encode missing times as zero, use the timeout as an observed completion, or claim a speed benefit from selective responders. No survival-based group effect is predeclared here; descriptive censoring records do not establish independent censoring.

## 6. Analysis, uncertainty, and scope

The primary comparison is D minus T in the mean six-item total score. Report each condition's full 0–6 distribution, numerator/denominator for every item, critical-error counts, and the raw counts behind disagreements. A two-sided 95% confidence interval for the primary difference will use 10,000 participant-level bootstrap resamples independently within condition, with a seed frozen before the run; each participant's six scores stay together. This is a planned method, not an observed result. If the sample-size review finds it unsuitable for the proposed small or highly discrete sample, revise and freeze the analysis before recruitment. Do not select an interval method after seeing which gives the desired conclusion.

Item-level proportions, experience summaries, timing distributions, and critical-error differences are secondary and descriptive. Show uncertainty for item proportions using predeclared 95% Wilson intervals when their denominators are nonzero. Undefined quantities remain `null`, with the reason and denominator. Do not promote whichever item looks best to the primary endpoint, average across missing participants silently, or claim a numerical power, effect, or benefit before data exist. Report negative and inconclusive results under the same rules. Public reporting uses permitted anonymous records or aggregates only.

Because this question is already a development example, it cannot establish generalization. Any transfer-learning claim requires a separately frozen unseen case, its evidence and rubric, a fresh assignment plan, and assessment before feedback on that unseen case. This run must not quietly become the pilot or gold-answer source for its own holdout evaluation.

## 7. Prerequisites before recruitment or any scored pilot

These entries are currently incomplete; the study remains **`NOT_RUN`** until they are resolved and frozen.

| Prerequisite | Required record |
|---|---|
| Exact study materials and interface | Both condition screens and source appendix hashes; recorded parity and legibility inspection; working 90-second exposure/180-second answer behavior; immutable first-answer logging; unscored timing rehearsal. |
| Recruitment and allocation | Eligible developer population, consent and retention terms, frozen even sample size, recruitment route, allocation seed/schedule hash, and staff roles. No participants are currently enrolled. |
| Sample-size justification | A reviewed calculation tied to a prechosen minimum meaningful score difference or interval-precision target, justified variance/planning assumptions, and expected attrition. State the assumptions and any power target before recruitment. Neither a sample size nor numerical power is claimed here. |
| Pilot decision | Decide whether a pilot is needed before running one. A scored pilot requires its own frozen size, feasibility goals, consent, exclusion from a later revised confirmatory study, and stopping rules. Do not choose the main size from a favorable observed pilot effect. |
| Assessors and analysis | Two trained independent assessors, a separate adjudicator, frozen rubric and contradiction rules, analysis seed, final analysis script/version, and an agreed dataset lock. Training may use only the supplied examples and separate practice material. |

The run stops recruitment at its frozen target or a predeclared administrative end date. No interim effect-based stopping or extension is allowed. An interruption that changes materials, timing, or eligibility requires a versioned amendment before restarting; preserve the old records separately. Filling these gaps requires a future authorized study and does not change the current documentation delivery status.

## 8. Conditional licensed-image VLM protocol

**Status: `NOT_RUN`.** No eligible image, permission record, frozen image question, reference answer, exact deployed model, OCR configuration, or run exists. The current text-input case does not satisfy the image-study entry criterion. Do not call a paid API or use customer screenshots for this module.

### Entry and freeze

Proceed only for a separately identified, owned or licensed, non-sensitive image whose question cannot be answered from the supplied text alone. Record the owner/source, permission scope including processing and any publication, license or consent reference, original file hash, and permitted retention. Sanitize before use; record the hash and transformation history of the actual submitted image. If permissions or non-sensitive content cannot be established, do not enroll the image. No customer screenshot or private data is an eligible substitute.

Freeze the question before inspecting model answers. Keep the image, question, prompts, OCR output, human transcription, and model runs isolated from holdout gold answers and answer-bearing filenames or metadata. Two domain assessors produce a separate reference from the original image and allowed technical evidence, reconcile it before model scoring, and hide it from model prompts and transcribers. Freeze task-specific item-level scoring and critical errors before model execution; the six-item text-study rubric is not automatically valid for an unknown image question.

### Matched conditions

| Condition | Input to the same model endpoint | Control and residual difference |
|---|---|---|
| V — image + question | Frozen image, exact question, and identical fixed technical evidence. | Log image dimensions, detail/resolution, preprocessing, image-token accounting, and any provider-side limitation. |
| O — OCR/text + question | Frozen OCR text from that image, exact question, identical evidence. No image. | Freeze the OCR engine/version/settings and raw output first; do not correct it using model results. OCR errors and lost layout are part of this condition and must be diagnosed. |
| H — human transcription + question | Frozen manual transcription, exact question, identical evidence. No image. | Use visible text and explicitly described spatial relations only. Transcriber sees neither gold answer nor model output and adds no technical solution. Record transcription uncertainties/errors separately. |

Use one exact multimodal-capable model/deployment version that supports all three conditions and the same system prompt, answer schema, evidence packet, context ceiling, and output budget. Each prompt asks for visible facts, the answer, supporting evidence references, and uncertainties in the same form. No browsing, RAG, code execution, or outside tools are enabled. A later RAG study would need its own controlled evidence retrieval conditions and logs; enabling it in only one of these arms invalidates this modality comparison.

Planned common generation settings are an output ceiling of **1,024 tokens**, temperature **0**, and top-p **1** when the selected endpoint supports them. Before any call, freeze the actual provider, exact model/deployment ID, API version, context ceiling, safety configuration, seed behavior, image detail, and every effective parameter. Unsupported settings must be recorded and resolved consistently across arms before the run; do not silently let one condition use different defaults. Equal output/context ceilings do not imply equal image and text token consumption. Log unavoidable modality/tool differences, actual input sizes, and truncation; inputs that exceed the frozen budget require a preregistered revision before comparison.

Run **five fresh, stateless repetitions per condition per eligible image**, with a frozen randomized execution order and no conversation carry-over, answer cache, or best-of selection. These are repeated model runs, not independent human participants. Use the same frozen content in every repetition. Record provider errors as failed attempts. Permit at most one transport-error retry with identical inputs, preserving both attempts; do not retry a poor substantive answer. Report all planned calls, attempted calls, successful outputs, retries, and failures by condition. Any model deployment change mid-run invalidates pooling unless separately planned and reported.

### Required records and failure attribution

Each attempt records `run_id`, image/question/material hashes, condition, repeat index, randomized order, exact prompt and output, provider/model/deployment/API identifiers, effective settings, request/response UTC and monotonic times, end-to-end latency, token usage, provider request ID if available, failure/retry reason, and scoring version. Log estimated and billed cost separately with currency and pricing date/basis; an unreported cost or usage value is **`null`**, never zero. OCR and human preparation time/cost are separate from inference latency/cost. Exact deployed settings and costs are currently unknown, not assumed.

Blind model-output assessors to condition and model identity as far as response content permits; preserve possible disclosure flags. Compare the stated image facts with the independently frozen human reference, then compare the technical answer against the allowed evidence. Classify each error as visual-reading, technical-reasoning, both, or unassessable, with the supporting fact and reference. Accurate visible facts followed by an incorrect technical conclusion support a reasoning-error diagnosis; a misread fact supports a visual-reading diagnosis. Missing facts or incomplete outputs can leave attribution uncertain. Retain disagreements and adjudication without editing the original model output. Separately audit OCR and manual transcription against the image so an input transcription failure is not silently attributed to the model's technical reasoning.

Report all repeats and denominators, score distributions, critical errors, missing outputs, latency distributions, and known/unknown costs. The number of eligible images and its justification must be frozen before a scored study; five repetitions of one image do not establish broad task performance. This conditional comparison supports only its licensed image questions and chosen model/settings. It supplies no evidence of human comprehension, device correctness, or durable transfer.

## 9. Current status ledger

| Workstream | Status | Meaning |
|---|---|---|
| Human comprehension study, recruitment, scored pilot, and sample-size decision | `NOT_RUN` | Protocol only; no participant outcome. |
| Model baseline | `NOT_RUN` | No model execution. |
| VLM comparison | `NOT_RUN` | Missing licensed image, frozen question, exact deployment, reference, and runs. |
| Device validation | `NOT_RUN` | Documentation structure does not establish scanning/output behavior. |
| Video rendering | `NOT_RUN` | Storyboard and subtitles are production drafts. |
| Cross-module end-to-end | `NOT_RUN` | No integration result. |
| Customer acceptance | `NOT_RUN` | No acceptance claim. |
| Formal module02 case integration | `BLOCKED` | Development documentation may proceed; formal case dependency is absent. |

Artifact parsing, source/claim parity review, and visual inspection may yield separately recorded integrity evidence. They cannot change any empirical status in this ledger.
