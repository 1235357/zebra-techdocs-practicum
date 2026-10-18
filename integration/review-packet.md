# Customer and professor review packet structure

This is an internal preparation structure. It has not been sent to a customer or submitted for course assessment. The current artifact supports review of module 08's integration preparation; real cases, accepted upstream results, actual model comparison, and real E2E execution remain dependencies. Use [acceptance.json](acceptance.json) and [evidence-index.json](evidence-index.json) for the recorded state.

## 1. Review question and scope

State the practical question being tested: for the frozen real pilot cases, does the proposed TechDocs workflow obtain enough context, find applicable official evidence, and produce an answer or appropriate uncertainty that an independent reviewer can verify?

Identify the mobile-computer/tablet software scope, first slice, exclusions, and exact case/source versions. Treat RAG as the implementation under examination and optional visual work as a separately evidenced extension. Do not describe an architecture choice as a proven improvement before the comparisons run.

Distinguish the review of findings and failure analysis from any decision to operationalize an assistant. Keep product deployment, device success, and business impact outside the claims unless their own evidence exists.

## 2. What was actually available and run

Summarize accepted module commits, frozen case count, source conditions, and actual execution records. For each dependency, use received/accepted/pending as delivery descriptors and retain the explicit execution status `PASS`, `FAIL`, `NOT_RUN`, or `BLOCKED` where appropriate.

| Item | Review evidence | Required qualification |
| --- | --- | --- |
| Case set | Module 01 records, provenance, deduplication, partition, and exact frozen hash. | Development or synthetic inputs cannot count as real pilot cases. |
| Official reference evidence | Module 02 passages, versions, source identities, answer conditions, and unknowns. | Reference correctness and source sufficiency require review. |
| Model comparison | Module 03 actual inputs/outputs and execution logs. | Conditions A, B, and C and any exposure to reference answers stay explicit. |
| Retrieval and dialogue | Accepted module 04/05 versions and a complete real interaction trace. | Unit tests and DOM stubs have a different evidentiary scope. |
| Independent evaluation | Module 07 case-level judgments, critical errors, and adjudication. | Unrun outputs remain unscored; report unresolved disagreement. |
| Integration preparation | Receiver source, tests, evidence index, and artifact review. | Package intake does not establish real E2E completion. |

Link recorded artifacts instead of asserting that a test should pass. If an expected source or runtime was unavailable, show the exact block and the work that could still be completed.

## 3. Demonstration and findings

Present the three real-case slots from [demo-script.md](demo-script.md) only when observed traces exist. Otherwise show their null identities and missing prerequisites. For each attempted case, present the question, decisive context, evidence, actual response, independent judgment, and failure or uncertainty in that order.

Report per-case findings before any aggregate number. For a 5–8-case pilot, state the actual attempted, completed, reviewed, and unscorable denominators. Do not convert `NOT_RUN` into an accuracy failure or exclude inconvenient completed failures from the denominator. Keep clarification, insufficient evidence, runtime failure, and supported resolution distinguishable.

Compare `A_question_only` with `B_given_evidence` to inspect performance when permitted evidence is supplied, and describe `C_retrieval` using the evidence the system actually selected. Observed differences may have several causes; report changed settings, access, model versions, or case coverage instead of attributing every difference to retrieval.

For optional visuals, identify the user comprehension question, actual visual artifact, and observed evaluation. A video or diagram does not establish that visual model input is necessary. Record absent evaluation as unrun.

## 4. Failure analysis and limits

Organize observed failures by the evidence: missing user context, unavailable/conflicting documentation, wrong product/version applicability, retrieval omission, unsupported model claim, citation mismatch, UI/adapter failure, or execution failure. A category requires an actual case and trace; multiple contributing causes may remain unresolved.

Explain what the pilot can support and what it cannot establish. Preserve the small, selected sample; any development tuning or answer exposure; limited source coverage; unknown settings; single-reviewer limitations; and unrun device or production checks when those conditions actually apply. Do not add a limitation merely as boilerplate or present a proposed control as an implemented one.

## 5. Review decisions requested later

Request a specific decision only after supplying concrete evidence: whether the documented findings are useful, whether important cases or version conditions are missing, and which bounded next experiment would resolve the most material remaining uncertainty. Link proposed work to a witnessed failure or evidence gap.

Record dot's technical delivery/merge decision separately from any customer feedback or professor assessment. Preserve who reviewed what exact version and when, the decision actually given, and any conditions. An internal review packet, passing test, PR, or merge cannot stand in for an external response.

The repository packet contains permitted public-source research, authored code, and nonsensitive evidence only. Raw meeting transcripts, team screenshots, customer private records, credentials, and private learning/review notes are not part of this submission structure. No external communication or submission is performed by preparing this file.
