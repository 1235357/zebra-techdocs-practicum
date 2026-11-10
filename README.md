# Zebra TechDocs Practicum

**Turn a real developer question into a traceable case report: identify missing context, inspect versioned documentation, and prepare findings for human review.**

This private repository contains the application and research tools for an independent student project. It is not official Zebra support. The project focuses on mobile-computer software questions and documentation quality. A plausible explanation alone does not verify a device fix.

**Current project website:** [zebra-techdocs-practicum.vercel.app](https://zebra-techdocs-practicum.vercel.app/). This is the project's single published website, not a live AI support service.

This overview describes `main` at [`90dc4497`](https://github.com/1235357/zebra-techdocs-practicum/commit/90dc4497aced182515d0df4e015104b342e6f592), checked on November 10, 2026. Open development proposals and historical experiments are identified separately.

## Start here

| Reader goal | Entry point | What it establishes |
| --- | --- | --- |
| Explore the current demonstration | [Project website](https://zebra-techdocs-practicum.vercel.app/) | Public evidence, recorded observations, and proposed documentation improvements |
| Understand the application | [Platform guide](research-platform/README.md) and [design](research-platform/DESIGN.md) | Implementation and storage contracts; dated test counts are historical |
| Review the two mobile-software cases | [Case snapshot](research/mobile-software-evidence-20261106/README.md) and [report routing](research-platform/MOBILE_EVIDENCE_VIEW.md) | TC26 scanner lifecycle and DataWedge MultiBarcode evidence, with explicit limits |
| Trace the recorded model evidence | [Provenance](research-platform/data/PROVENANCE.md) | Selected historical excerpts, not new model calls or complete raw transcripts |
| Inspect retrieval experiments | [Retrieval guide](prototype/retrieval/README.md) and [v2 notes](prototype/retrieval/V2-NOTES.md) | Ranking behavior on three known development questions |
| Review the next method experiment | [Draft PR #35](https://github.com/1235357/zebra-techdocs-practicum/pull/35) | An unmerged plan, not completed comparative results |

## The complete research workflow

1. **Define the case.** Keep the public question, reported device and software versions, and missing context distinct. Do not treat a forum question as a private customer ticket.
2. **Locate relevant evidence.** Link each claim to an official source and its version. A current page does not reconstruct its historical contents or prove applicability to an unknown installation.
3. **Separate observations from explanations.** Keep historical replies, recorded model excerpts, source-backed findings, and proposed wording in separate fields. Record alternative explanations and unresolved questions.
4. **Prepare a controlled experiment.** Freeze questions, context, settings, the order of runs, and review criteria before generating responses. Keep replies, findings, and evaluation labels out of model inputs.
5. **Capture and review actual responses.** Record the actual model identity and settings when available. Use an independent review process, preserve failures, and leave missing measurements unknown. This controlled experiment remains pending.
6. **Prepare a reviewable report.** Present the evidence, proposed documentation changes, and the next information or expert judgment needed. A draft or local export does not send a reply or amend Zebra documentation.
7. **Validate each claim at the right level.** Code tests, hosted behavior, model evaluation, device reproduction, and customer acceptance are separate gates. Success at one level does not establish the others.

## Application architecture

The current implementation has three deliberately separate modes:

| Layer or mode | Implementation | Boundary |
| --- | --- | --- |
| Reader interface | Plain HTML, CSS, and JavaScript in the [frontend](research-platform/frontend/) | Displays evidence and review controls; no live model provider |
| Application and routing | FastAPI in the [backend](research-platform/backend/) and [app.py](research-platform/app.py) | Selects explicitly configured modes; unknown configurations fail closed |
| Published read-only mode | [Public evidence projection](research-platform/backend/public_demo.py) and [mobile report](research-platform/backend/mobile_evidence.py) | Fixed reviewed assets; no database access, saved analyses, or forum submission |
| Local persistence reference | [Local runner](research-platform/run_local.py) and [SQLite store](research-platform/backend/store.py) | An isolated localhost database; not durable cloud storage |
| Separate persistence candidate | [PostgreSQL adapter](research-platform/backend/postgres_store.py) and [Preview composition](research-platform/backend/vercel_preview.py) | Requires separate verification of the target, schema, access, deployment, and independent readback |

The published application retains a seven-case public projection and two recorded exploratory runs. The two mobile-software reports are a separate evidence view, not two new model runs. The forum view is a saved snapshot with a project overlay, not a live forum. Login, voting, and posting are disabled.

The public read-only path does not access a database or use the persistence adapter as a fallback. A healthy public page does not demonstrate persistent storage or authentication. See the exact [runtime routing](research-platform/backend/vercel_runtime.py) for branch and environment boundaries.

## Architecture diagrams

The following published diagrams describe the research and repository workflow **as of November 5, 2026**. Their case counts and pending stages are historical. Use the architecture and status sections in this README for the November 10 implementation boundary.

![Historical research workflow with evidence and evaluation gates](https://raw.githubusercontent.com/1235357/zebra-public-site-archive/3c7a0507231252772cfe707fe8fb4941ca968565/diagrams/research-pipeline.preview.svg)

![Historical repository and human-review workflow](https://raw.githubusercontent.com/1235357/zebra-public-site-archive/3c7a0507231252772cfe707fe8fb4941ca968565/diagrams/repo-review.preview.svg)

[Open the editable draw.io source](https://github.com/1235357/zebra-public-site-archive/blob/3c7a0507231252772cfe707fe8fb4941ca968565/diagrams/zebra-research-architecture.drawio). The diagrams are explanatory artifacts, not experiment receipts or proof of deployment.

## What has been observed, and what remains pending

- **Published evidence reports:** TC26 and DataWedge reports separate documented conditions, missing information, and proposed wording. Neither report establishes the cause of the reported failure, confirms a device fix, or represents Zebra's approval.
- **Recorded exploratory evidence:** two stored runs summarize selected excerpts from three responses observed on October 20. Exact backend model versions, isolation, latency, and cost were not verified. These records do not support a model ranking.
- **Historical retrieval results:** v0 and v1 each returned the expected top result for 2 of 3 development questions. The tuned v2 returned the expected top result for all three questions (3/3). The same development questions were reused after earlier failures were inspected. This is not unseen-question performance or LLM answer accuracy. See the [v2 result file](prototype/retrieval/comparison_v2.json).
- **Unmerged method plan:** [PR #35 at `d69e72b2`](https://github.com/1235357/zebra-techdocs-practicum/blob/d69e72b2d9f3d1093b9cc9d2124ba91122210a54/evaluation/methods-pilot-v2/README.md) specifies two questions, two input conditions, and three repetitions: 12 planned runs, all `NOT_RUN`. Both conditions must use the same model, provider, system instruction, settings, and tools. Only the supplied official context differs. This is not an Instant-versus-Pro experiment, a model ranking, or a retrieval-augmented generation benchmark.
- **Still pending:** controlled model execution and scoring, device validation, independent domain-expert adjudication, and client acceptance. A local candidate, open PR, test pass, or language review cannot substitute for these results.

## Repository map

- [research-platform/](research-platform/): current evidence application, API, fixed public assets, storage candidates, and tests.
- [research/](research/): source-bounded case analyses and the two-case snapshot.
- [evaluation/](evaluation/): development-case contracts and review protocols on `main`. PR #35's method plan is not yet in this directory on the `main` branch.
- [prototype/retrieval/](prototype/retrieval/): lexical FAQ ranking experiments and preserved results.
- [prototype/diagnostic/](prototype/diagnostic/): deterministic interaction scaffold, not device diagnosis.
- [demo/](demo/) and [preview guide](docs/demo-preview.md): earlier dependency-free static preview, separately labeled `0.1.4-preview`.
- [tests/](tests/) and [workflows](.github/workflows/): engineering checks, not empirical model or hardware results.

Older documents retain their original dates and scope. In particular, [STATUS.md](STATUS.md) describes October 18, and some design notes predate the November 10 main publication. They are historical records, not a current deployment ledger.

## Verify locally

Use the existing dependencies and isolated fixtures. From the repository root:

```sh
node --test tests/*.test.mjs
python -B research/mobile-software-evidence-20261106/validate.py
python -B -m unittest discover -s research/mobile-software-evidence-20261106/tests -p 'test_*.py' -v
python -B research-platform/tools/build_mobile_evidence.py --check
cd research-platform
python -B -m unittest discover -s tests -p 'test_*.py' -v
node --test frontend/*.test.js
PYTHONPATH=. python -B tests/verify_local_http.py
```

These commands are verification instructions, not a claim that this README change passed every application check. PostgreSQL tests require an explicitly isolated fixture; skipped tests remain `NOT_RUN`. Do not substitute a real customer database. The [platform guide](research-platform/README.md) describes the separate local runner and its storage requirements.

## Data and publication boundaries

Keep credentials, raw customer material, private correspondence, and unrelated personal information out of source code, public artifacts, and model inputs. Public-source evidence still requires a review of source rights and version applicability. This private repository does not grant permission to publish its contents.

The [public research repository](https://github.com/1235357/zebra-public-site-archive) holds separately reviewed materials; it is not a complete mirror of this implementation. Drafts remain unsent. Merging, deployment, real database operations, and customer communication require their own applicable authorization and verification.
