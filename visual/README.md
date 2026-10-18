# Module 06 — evidence-backed visual explanation

This increment explains **SET_CONFIG Bundle containment** with an editable diagram and an equivalent text answer. It also supplies a 75-second production draft and protocols for later presentation/VLM evaluation.

![SET_CONFIG Bundle containment, including the 6.5 versus 6.6+ boundary and the limit of API success](diagram.svg)

## Start here

| File | Purpose |
|---|---|
| [diagram.svg](diagram.svg) | Editable vector; seven nodes, six cited containment arrows and two boundary notes. |
| [text-equivalent.md](text-equivalent.md) | Same question and C1–C8 facts in text. |
| [source-map.json](source-map.json) | Case, versioned official evidence, claim/edge mapping and honest run statuses. |
| [comparison.md](comparison.md) | Actual editorial/visual comparison and its limits. |
| [storyboard.md](storyboard.md), [subtitles.srt](subtitles.srt) | Six planned scenes and twelve subtitle cues, exactly 75 seconds. |
| [ablation-plan.md](ablation-plan.md) | Text/diagram study and conditional VLM experiment; both unrun. |
| [DESIGN.md](DESIGN.md), [interface.md](interface.md) | Reviewed scope and exact local acceptance contract. |
| [source-brief.md](source-brief.md) | Public evidence locators and version/documentation uncertainties. |
| [validation/](validation/) | Actual checks and raw logs from this increment. |

## What this case establishes

`DW-DEV-VISUAL-SETCONFIG-001` is an **official_faq_dev** case in the **development** partition. `verification_status=VERIFIED` means that the diagram's documentation concept has been checked against the cited official pages. The installed device/version, actual request, and scan/output behavior are unknown. This case is neither a verified forum incident nor an unseen baseline/holdout item.

The illustrated multi-plugin form is documented in DataWedge **6.6 and 15.0**. For **6.5**, the legacy note specifies separate single-plugin requests with the same API action. Every arrow means **contains / member of**. No arrow represents scanner execution, broadcast ordering or an end-to-end success path. [S1–S4 in source-map.json]

The result note records what the **15.0 ResultInfo** documentation supports: operation status does not, by itself, verify scanner-input/intent-output parameter values or actual scan/output behavior. No device test has been run. [S5]

The figure is deliberately incomplete as an executable request. It supplies no profile mode, reset choice, parameter values, scanner selection or application association. The older SET_CONFIG result-request wording discrepancy is recorded in source evidence; this module supplies no executable result-request syntax to resolve it.

## Visual output, VLM and RAG

| Function | Role in this increment |
|---|---|
| Visual output explanation | A native SVG and storyboard authored from verified text. This is the implemented increment. |
| VLM image-input interpretation | No image input is needed to answer this question. A VLM call is therefore unnecessary for this case; no model benefit or cost comparison is claimed. |
| RAG retrieval | A separate component can retrieve evidence. These assets do not implement a retriever or report a retrieval run. |

The absence of an image-input need here does not establish that VLMs are unnecessary for other questions. The conditional image experiment specifies the data and controls needed before that question can be tested.

## Reproduce the local checks

From the repository root, using Python 3.12 or a compatible standard-library installation:

```bash
python -B visual/validate.py
python -B -m unittest discover -s visual -p 'test_*.py' -v
```

The checker is local and read-only. Mutation tests use temporary copies. They check the frozen case/version/edge contract, visible labels and references, static SVG restrictions, and exact storyboard/SRT alignment. They cannot determine arbitrary prose truth, rendered geometric attachment, device behavior or human comprehension.

To render an image with an existing Inkscape installation:

```bash
inkscape --export-type=png --export-width=1440 --export-filename=diagram.png visual/diagram.svg
```

Then inspect all visible labels and the actual endpoints of E1–E6, in addition to clipping and readability. A valid SVG or matching metadata is insufficient evidence for those visual properties. This project adds no dependency or CI configuration.

## Integration handoff

| Consumer | Available input | Remaining work |
|---|---|---|
| Module 02 | Current case/evidence schema and public development example | Supply a formally verified case and its exact version conditions. This dependency is BLOCKED until that handoff arrives. |
| Module 04 | Explicit evidence IDs/URLs/version applicability | Decide whether to ingest this development material under its own approved corpus contract. Do not silently mix it into holdout or baseline inputs. |
| Module 05 | Static diagram asset, accessible text alternative and case metadata | Wire an explicit development/demo view and retain the visible version and run-status labels. |
| Module 07 | Presentation/VLM protocols and rubric draft | Freeze experiment materials and collect real first responses before calculating results. |
| Module 08 | Paths and reproducible checks | Connect assets and verify the actual integrated flow. This module contains no end-to-end run. |

Source-map metadata is not a model execution record. No run ID, generated answer, latency, cost, participant score, device result or customer acceptance should be inferred from it. `model_baseline`, `vlm_comparison`, `device_validation`, `human_comprehension`, `video_render`, `cross_module_e2e` and `customer_acceptance` are all **NOT_RUN**.

Repository scope is exclusively `visual/`. The branch is submitted through a PR for coordinator review; no merge or main push is part of this module handoff.
