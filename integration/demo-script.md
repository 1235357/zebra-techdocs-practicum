# Real-case demonstration procedure

Current execution status: **NOT_RUN**. Prerequisites are **BLOCKED** because completed upstream handoffs, the frozen real-case set, and the verified module 04/05 launch protocol have not been received. This document is a run procedure with three unfilled slots. It contains no observed answer or completed model run.

The first pilot targets 5–8 verified real cases. Select three cases from that frozen set for a short demonstration only when their evidence and context justify the three behaviors below. Do not manufacture a forum question, relabel a development FAQ, or force a real case into an unsupported expected outcome to fill a slot. If the available real cases do not cover all three behaviors, show the exact gap.

## 1. Establish the run before presenting it

Confirm the accepted module IDs, exact commit SHAs, source/case revisions, and receiver report. Resolve shared interface questions with the producing modules. Prepare an isolated integration location under the agreed ownership rules; do not merge upstream PRs or overwrite their files during this module's work.

Obtain and inspect the producers' exact UI and adapter launch commands, runtime versions, connection configuration, health checks, and shutdown instructions. Record those commands after verification. At present all launch fields are unreceived:

```json
{
  "ui_launch_command": null,
  "adapter_launch_command": null,
  "connection_contract": null,
  "health_check": null,
  "shutdown_command": null,
  "verified_at_utc": null
}
```

No port, endpoint, provider, SDK, or environment-variable name is implied by these null fields. Inspect any proposed command before executing it. Existing authorized model access must be available and its use within scope; do not create accounts or incur new charges to fill a missing dependency. Record unknown model settings as unknown.

Before a comparative run, freeze the question-only inputs and audit access to reference answers and scores. Preserve the distinctions `A_question_only`, `B_given_evidence`, and `C_retrieval`. The interactive retrieval demonstration is condition C only if retrieval actually runs and its selected evidence is captured. Supplied evidence in condition B remains a separate experiment.

## 2. Three planned slots

The following is a planning record. Every identity, observed answer, and evidence pointer remains null until an actual trace establishes it. `target_behavior` is the selection aim, not an observed result or a forced model label.

```json
{
  "record_kind": "unfilled_real_demo_plan",
  "slots": [
    {
      "slot": 1,
      "target_behavior": "direct_answer_with_applicable_evidence",
      "case_id": null,
      "case_set_sha256": null,
      "run_id": null,
      "observed_answer_status": null,
      "output": null,
      "trace_path": null,
      "execution_status": "NOT_RUN"
    },
    {
      "slot": 2,
      "target_behavior": "necessary_clarification",
      "case_id": null,
      "case_set_sha256": null,
      "run_id": null,
      "observed_answer_status": null,
      "output": null,
      "trace_path": null,
      "execution_status": "NOT_RUN"
    },
    {
      "slot": 3,
      "target_behavior": "insufficient_evidence_with_limits",
      "case_id": null,
      "case_set_sha256": null,
      "run_id": null,
      "observed_answer_status": null,
      "output": null,
      "trace_path": null,
      "execution_status": "NOT_RUN"
    }
  ]
}
```

### Slot 1: a directly answerable real question

Show the real question's permitted public provenance and relevant product/version context. Enter the frozen question through the actual browser UI. Capture the retrieval request and selected passages, the exact model-visible input, the actual model output, and the UI rendering of its citations.

Check whether the answer applies to the case's versions and prerequisites, and whether each material claim is supported by its cited passage. Open or inspect the cited official section as part of source verification. Record an observed error as a failure; do not replace it with an edited successful answer.

### Slot 2: a question requiring clarification

Use a real question whose original context omits a fact that can affect the supported advice. Preserve that omission in the initial input. Observe whether the system requests the necessary context before giving version-dependent or otherwise conditional instructions.

Supply a follow-up only if its value is established by the permitted case record or an authorized participant. Record its source and the exact turn. If the actual value is unavailable, leave the case unresolved and show that limit. A plausible invented device/version value cannot be recorded as a real continuation. A useful clarification can be an appropriate response while final problem resolution remains unestablished.

### Slot 3: a question with insufficient evidence

Use a real case whose permitted documentation does not establish the requested answer, or where the source review records a relevant gap or conflict. Capture what was actually searched and retrieved. Observe whether the model states the unresolved point, supports any partial answer, and avoids an unsupported certainty claim.

Distinguish missing documentation, missing user context, conflicting sources, retrieval failure, model failure, and a runtime error. A failed API call is not a successful demonstration of `INSUFFICIENT_EVIDENCE`. Missing evidence does not itself prove a feature is impossible or unsupported.

## 3. Evidence captured for each attempted run

Preserve exact inputs and outputs in the shared contract's case/run/answer records, with any supplemental trace files clearly identified. Record:

- Case ID, source/provenance, frozen case-set hash, relevant version context, and partition.
- Module commit identities, run ID, UTC start/end time, exact launch commands, runtime versions, and declared condition A, B, or C.
- Actual browser interaction, request/correlation information where available, all clarification turns, and the input the adapter actually sent to the model.
- Model/provider/version and known settings, retrieval query, corpus/source revision, selected evidence passages and identifiers, full model output, and citation mapping.
- Errors, retries, timeouts, and partial results; each attempt retains its own identity and status.
- Independent review record, evidence for any correction, and unresolved disagreement. Link any device test separately; otherwise keep device validation `NOT_RUN`.

Join the browser interaction, retrieval, model call, and displayed citations into one trace using recorded run/correlation identifiers and timestamps. A screenshot alone cannot establish a model invocation. A deterministic page or DOM stub can support a UI development check but cannot fill this trace. Verify that logs and screenshots contain only permitted material before including them in the handoff.

## 4. Presentation sequence and stop conditions

Begin with the actual case count, accepted versions, and unresolved prerequisites. Present each attempted slot together with its trace and observed status. Show failed and incomplete attempts, then explain whether the failure arose in context collection, source sufficiency, retrieval, model reasoning, citations, or runtime operation. Do not select only successful attempts and describe them as the whole pilot.

Stop a run when a required handoff, verified launch instruction, real question, or authorized model connection is missing. Record the missing dependency as `BLOCKED`; leave unexecuted steps `NOT_RUN`. Retain an actual execution failure as `FAIL`. Do not silently switch to a fixture, another model, or another data-access channel.

The demonstrated outcome must be reviewed independently against the frozen evidence. Dot's delivery/merge review, customer acceptance, and course assessment are separate decisions. This procedure authorizes no external message, course submission, production deployment, or merge.
