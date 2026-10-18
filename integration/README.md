# Module 08: integration preparation

This directory provides an executable receiver for module handoffs, an evidence index, and a procedure for the later integrated demonstration. **Real integration is currently BLOCKED:** no completed upstream result bundle or frozen real-case set has been received by this module. The existing repository prototypes are development inputs; they do not stand in for accepted module 04 and 05 deliveries.

The current increment owns `integration/` only. It uses shared contract version `1.0` without modifying that contract and records baseline commit `072c98ba01698c0bbbe7d34227e46ef51fded37e`. Its source is complete within this directory. The separate result ZIP contains the handoff, archive manifest, fixed-base patch, and GitHub delivery identity.

Read [acceptance.json](acceptance.json) for the recorded acceptance snapshot, [tests/results.json](tests/results.json) for actual local execution, and [evidence-index.json](evidence-index.json) for what each artifact supports. A command shown below is a reproduction instruction, not a claim that it has already run.

## Reproduce the independent checks

Run from the repository root using the Python environment recorded in the test results. The intake checker uses the standard library and needs no model credentials or network access; compatibility with other runtime versions requires its own check.

```bash
python integration/check_readiness.py --config integration/module-ownership.json --contract integration/contract-v1.reference.json
```

With the delivered, unfilled receiver policy and no upstream arguments, the intended result is `BLOCKED`, exit code `3`. The six required modules are `01`, `02`, `03`, `04`, `05`, and `07`. Module `06` is optional for the text flow. A supplied optional bundle is validated like any other supplied bundle.

Run the receiver's synthetic input tests:

```bash
python -m unittest discover -s integration/tests -p 'test_*.py' -v
```

These tests exercise the receiver using temporary, explicitly synthetic bundles. They do not evaluate model answers. The independently captured baseline checks are recorded in [tests/baseline-results.json](tests/baseline-results.json), with exact source identities and raw logs. Retrieval unit tests, the context helper, and diagnostic DOM stubs each establish their own limited behavior. None establishes an actual browser, device, or model run.

| Exit | Meaning | Next action |
| --- | --- | --- |
| `0` | The supplied packages and receiver pins pass intake checks. | Review the actual contents and interfaces; real execution and approval remain outstanding. |
| `1` | A supplied bundle or contract is invalid. | Resolve the reported invalid input and resubmit it. |
| `2` | The command or receiver configuration is malformed. | Correct the stated argument or configuration error. |
| `3` | Required inputs or confirmed pins are missing. | Supply the named dependencies or complete the receiver policy from verified handoffs. |

A failure takes precedence over a dependency block. The command emits one JSON report to stdout, including argument and configuration errors. It reads inputs without writing them. Use shell redirection to an explicit local destination if a captured report is wanted; avoid overwriting a committed evidence snapshot during exploratory runs.

## Receive an upstream result

1. Obtain the producer's result ZIP or directory through the agreed handoff. Record the exact module, branch, commit, PR, and input identities. Inspect the remote commit and PR separately when access is available; the offline checker cannot establish their existence.
2. Confirm that module's actual ownership and the frozen case-set identity. Fill `allowed_prefixes`, `case_set_hash_key`, and `case_set_sha256` in [module-ownership.json](module-ownership.json) from accepted evidence. The current null values are intentional unknowns. Do not infer ownership from module names or accept a new base merely to remove a block.
3. Supply only explicit paths. The following paths are placeholders for actual received results:

```bash
python integration/check_readiness.py \
  --config integration/module-ownership.json \
  --contract integration/contract-v1.reference.json \
  --upstream 01=/absolute/path/to/module-01-result.zip \
  --upstream 02=/absolute/path/to/module-02-result.zip \
  --upstream 03=/absolute/path/to/module-03-result.zip \
  --upstream 04=/absolute/path/to/module-04-result.zip \
  --upstream 05=/absolute/path/to/module-05-result.zip \
  --upstream 07=/absolute/path/to/module-07-result.zip
```

4. Review every non-PASS check. Intake validates bounded ZIP/directory capture, complete manifest membership and hashes, handoff field types, contract and input pins, proposed file ownership, and conflicts between declared files. It never extracts an archive, executes a producer's tests, applies patches, imports submitted code, follows URLs, or searches other Chat workspaces.
5. After intake passes, review the actual code and evidence before any isolated integration. Record the precise accepted versions, interface compatibility, commands, and unresolved findings. A change to shared interfaces requires a proposal to dot; this module cannot change another module's files to force compatibility.

Bundles require `MANIFEST.json`, `RESULT.md`, `handoff.json`, and valid JSON at `tests/results.json`. For automatic intake, each proposed changed file must also be present at its repository-relative path. An intact patch-only bundle, empty change list, or missing full payload is blocked for manual handling. A manifest membership or hash mismatch is a failure. Producer test reports and privacy declarations remain producer claims until reviewed.

Receiver limits are documented in [design.md](design.md): bounded regular files, strict JSON, portable paths, and conventional stored/deflated ZIP archives. ZIP64 and encrypted archives are unsupported. The checker is a bounded local receiver, not a hostile concurrent-filesystem sandbox or a certification of package origin.

## Preserve the evidence boundaries

The intake report always leaves real E2E execution `NOT_RUN`, dot review `PENDING`, customer and course acceptance `NOT_RUN`, and `deliverable: false`. Upstream `PASS` fields cannot change those states. Later actual integration evidence belongs in a separately reviewed acceptance update.

| Evidence | Claim it can support | Claim that needs separate evidence |
| --- | --- | --- |
| Manifest/hash check | Captured bytes agree with the submitted manifest. | Correct answers, authorized data, or authentic remote provenance. |
| Producer run report | The producer reported a status and supplied artifacts. | This module reproduced the run or audited all inputs. |
| Receiver and baseline tests | The recorded tested behavior on the recorded inputs. | A real browser-to-model path or matching-device success. |
| Real interaction trace | The documented browser → retrieval → model → citation path ran for that case. | General accuracy, customer approval, or a production-ready service. |
| Independent review | The named reviewer assessed the exact recorded outputs. | Dot's merge decision, client acceptance, or course assessment. |

The shared run conditions distinguish `A_question_only`, `B_given_evidence`, and `C_retrieval`. Condition B supplies permitted source evidence; condition C must capture the evidence actually retrieved. A result under B cannot be labeled retrieval performance. Preserve the exact model-visible messages, attachments, document access, settings, and outputs. Keep module 02 reference answers and module 07 labels outside the baseline input and retrieval corpus until the relevant runs are frozen. A private repository does not itself enforce blindness; any exposure must be reported.

The first pilot targets 5–8 verified real cases in the mobile-computer/tablet software scope. The three selected demo cases are a subset of that pilot. Development FAQs and synthetic receiver fixtures retain their labels and do not fill the real-case quota. Pilot observations require per-case denominators, failures, and uncertainty; they do not establish population accuracy.

## Continue to the actual demonstration

Use [demo-script.md](demo-script.md) after real cases, accepted modules, and exact launch instructions are available. Module 04 must identify the actual retrieval/model adapter and module 05 the actual UI connection. The data contract defines no endpoint, port, provider SDK, or launch command, so none is invented here. Model access that would require new credentials, accounts, or charges needs the corresponding authorization.

Use [release-checklist.md](release-checklist.md) for dot's review and [review-packet.md](review-packet.md) for an evidence-based customer/professor review structure. No customer message, course submission, production release, PR merge, or main-branch push is part of this increment. Missing external results are reported; this module does not wait indefinitely or rebuild their modules.

## File map

| Artifact | Purpose |
| --- | --- |
| [design.md](design.md) | Receiver behavior, invariants, constraints, and acceptance cases. |
| [contract-v1.reference.json](contract-v1.reference.json) | Exact supplied shared contract reference. |
| [module-ownership.json](module-ownership.json) | Explicit receiver pins and unresolved module ownership. |
| [check_readiness.py](check_readiness.py) | Complete isolated receiver source. |
| [tests/test_readiness.py](tests/test_readiness.py) | Behavioral tests using synthetic local inputs. |
| [tests/results.json](tests/results.json) and [tests/baseline-results.json](tests/baseline-results.json) | Actual execution records and source identities. |
| [acceptance.json](acceptance.json) and [evidence-index.json](evidence-index.json) | Current status, blockers, evidence locations, and claim limits. |
| [demo-script.md](demo-script.md), [release-checklist.md](release-checklist.md), and [review-packet.md](review-packet.md) | Subsequent demonstration and review procedures. |
| `reviews/` | Fresh artifact/code review findings and their reconciliation. |
