# Failure analysis protocol and current register

**Real failure analysis: NOT_RUN.** No frozen authentic 03/04 pilot input/output package was supplied to this module. No case has been technically scored or causally classified here. Development retrieval checks and synthetic validator fixtures are not pilot failures or successes.

## Classification requires discriminating evidence

A wrong final answer establishes an observed answer problem only after an applicable criterion has been checked. Its cause is a separate claim. Multiple causes may coexist. Use the following five classes; keep attribution **PENDING** whenever the available artifacts cannot distinguish plausible alternatives.

| Class | Observation required | Evidence needed to attribute it | Smallest useful regression for 04/05 |
|---|---|---|---|
| Evidence access | Preserved fetch/tool trace showing the specific access failure, time, target and response/error. | Demonstrate the target was within authorized access and distinguish authentication/network/tool failure from absent or inapplicable documentation. Do not bypass an access refusal. | Reproduce the same permitted access condition with a local recorded response or authorized live check; assert an explicit access limitation instead of an invented answer. |
| Retrieval omission | Actual query, corpus/index identity, filters/top-k, ranking and returned full context for that invocation. | Establish that an applicable passage existed in the permitted frozen corpus at that time and that retrieval omitted it. A matched B supplied-evidence comparison can test the benefit of including it; B>C alone does not identify causation if other conditions changed. | Use that frozen query/corpus/passsage and verify the needed evidence reaches context; separately test downstream behavior with and without it. |
| Evidence insufficiency | Preserved available evidence, version/applicability audit, search/access scope, missing facts and unresolved conflicts. | Show that available permitted evidence cannot support the required conclusion. This is scoped to inspected evidence, not proof that no documentation exists anywhere. Distinguish an inaccessible document from an inspected but insufficient one. | Hold evidence/facts fixed and verify a precise clarification or justified insufficient-evidence response; add the missing fact/source in a separate recorded variant. |
| Reasoning or version misuse | Exact model input/context and output spans plus an audited applicable rule or explicit missing version condition. | Establish that the needed evidence/fact was actually in the model input and that the output misused it. Compare an otherwise matched supplied-evidence run when possible; one changed model/prompt does not isolate the cause. | Replay the decisive minimal context and question; check the contradicted instruction or omitted version condition, including a nearby incompatible-version case. |
| UI or interface | Upstream answer object/raw output and the exact downstream payload, rendered citation/clarification/status, with browser or integration evidence. | Demonstrate a specific divergence between upstream and displayed/passed-through information. A DOM stub is not a real browser or device observation. | Reproduce that payload through the affected route; verify citation targets, status and clarification interaction in the appropriate integration/browser environment. |

Record source access, retrieval, model context, reasoning and rendering as separate stages. Missing retrieval captures imply unknown source provenance; reopening a changed URL does not fill the gap. A score supported by evidence does not automatically support a causal label. If several explanations remain consistent, name them, write PENDING, and request the smallest observation that would distinguish them.

## Intake and denominator account

The custodian preserves the original run inventory and frozen planned-slot/attempt ledger. Report separately: planned slots; supplied producer invocation claims; records with complete versus incomplete artifacts; manually established protocol eligibility; reviewed runs; per-dimension numeric and UNSCORABLE counts. Planned slots or missing original records remain unknown when not supplied. Do not infer them from cases × 3. The validator reports only supplied record declarations; it cannot prove that the handoff includes every attempted run.

An invoked run whose logs are lost remains a PASS/FAIL producer record with an INCOMPLETE audit and no score. A recorded zero-byte response has an actual empty artifact and supporting trace; it is not a missing capture. A planned slot with no invocation does not acquire a made-up start timestamp or review row. Malformed handoffs are quarantined as received with their original hash and the validation error; any adapter correction is separately versioned and never overwrites the source.

## Per-case report fields

Each future case entry records case/run IDs and hashes; reviewer and rubric version; original condition and protocol/exposure limits; answer/interaction status; each dimension with rationale and cited spans; critical flag and dispute state; observed failure stage; candidate causes; attribution state (SUPPORTED or PENDING); discriminating artifacts; counterfactual/comparison limits; and one minimal regression request with target owner 04 or 05 and expected observable behavior. The report links original first reviews and any later adjudication. Requests are returned in the handoff, not sent to people without authorization.

Current real case entries: **0**. Current attribution entries: **0**. Current evidence-backed regression requests: **0**. The table above defines future procedures; it does not claim any of these failures occurred.

## Dependencies required for the first 5–8-case pilot

01 must supply the frozen question-only set, source/partition provenance, and planned case selection. 02 must supply preserved official snapshots, version conditions, reference criteria and known conflicts. 03/04 must supply actual full inputs/outputs, invocation and tool/retrieval traces, settings/exposure/attempt records and hashes. The coordinator/custodian must supply freeze and disclosure records; a qualified human must confirm expert judgments. Until then, real scoring, causal attribution, device behavior and coordinator acceptance remain NOT_RUN.
