# Same-question text and diagram comparison

## Material and observation scope

Case: `DW-DEV-VISUAL-SETCONFIG-001`, `official_faq_dev`, `development`.

Both formats answer the same question:

> Where do BARCODE and INTENT parameter Bundles belong in a SET_CONFIG request, how does the structure differ between DataWedge 6.5 and 6.6+, and what does an API success result establish?

The comparison below is an **editorial content and visual inspection**, performed by the module author on 2026-10-18. It is not an experiment with users, a Zebra expert review, a model baseline, or a device test. The source-map records the evidence; `validation/render-review.json` pins the inspected SVG and PNG bytes.

## Content parity

| Claim | Text location | Diagram location / visible relationship | Evidence | Editorial result |
|---|---|---|---|---|
| C1 | C1 — Request and main Bundle | Request Intent uses the API ACTION; E1 points from its lower edge to the main Bundle under the SET_CONFIG extra. | S1, S4 | Matched |
| C2 | C2 — Plugin array | E2 joins Main Bundle to Plugin Bundle array; PLUGIN_CONFIG and the illustrated 6.6+ multi-plugin scope are visible. | S1, S4 | Matched |
| C3 | C3 — BARCODE member | E3 leaves the array and ends on the BARCODE plugin Bundle; PLUGIN_NAME=BARCODE is visible. | S1, S4 | Matched |
| C4 | C4 — INTENT member | E4 leaves the same array and ends on the peer INTENT plugin Bundle; PLUGIN_NAME=INTENT is visible. | S1, S4 | Matched |
| C5 | C5 — BARCODE parameters | E5 connects BARCODE plugin Bundle to BARCODE parameter Bundle, labeled PARAM_LIST. | S1, S4 | Matched |
| C6 | C6 — INTENT parameters | E6 connects INTENT plugin Bundle to INTENT parameter Bundle, labeled PARAM_LIST. | S1, S4 | Matched |
| C7 | C7 — Version boundary | Right-hand version note includes the 6.5 single-plugin shape, separate requests, identical ACTION, and the 6.6 multi-plugin addition. | S2 for legacy/ACTION; S3 for the 6.6 addition | Matched |
| C8 | C8 — What success establishes | Result note reports operation success/failure, limits parameter/behavior guarantees, and marks device validation NOT_RUN. | S5, 15.0 | Matched |

These eight matched inventory entries are not an accuracy percentage or participant score. The checker also verifies identifiers and required labels, but meaning and visible geometric connections were inspected separately.

## Clarity properties actually inspected

| Property | Text observation | Diagram observation | What remains unknown |
|---|---|---|---|
| Conceptual reading order | Envelope, plugin array, peers, parameters, then version/result boundaries are explicit headings. | Vertical containment levels and symmetric peer branches encode the same organization. | Which presentation readers follow more accurately or quickly. |
| Runtime sequencing | The introduction explicitly defines containment and disclaims execution order. | The visible legend says claim numbers do not specify execution order. | Whether a novice will still misinterpret a connector in use. |
| Version fit | C2 limits the illustrated form; C7 gives the legacy alternative. | Version labels and the adjacent 6.5/6.6+ card are visible together. | Compatibility with a particular installed version or device. |
| Parameter ownership | C5/C6 name each owning plugin separately. | Each lower arrow terminates on its matching plugin's parameter Bundle. | Reader transfer to an unseen configuration question. |
| Legibility | Native text can be copied and enlarged. | The 1440×1070 render has no observed clipping or overlap; the two peer paths and all source labels are readable at the inspected size. | Small-screen, print and assistive-technology performance. |

The first rendered draft exposed missing spaces at two mixed-font spans. Those spans were replaced with ordinary text and the final PNG was rendered and inspected again. The retained final render record identifies the corrected bytes; no user outcome follows from this fix.

## Results that have not been collected

| Evaluation | Status | Evidence needed next |
|---|---|---|
| Human technical-correctness scores | NOT_RUN | Frozen participant stimuli, real unaided first answers, blinded ratings and denominators. |
| Perceived clarity / time-to-answer / transfer | NOT_RUN | Predeclared timing/timeout rules and an actually held-out transfer task. |
| VLM versus text/OCR comparison | NOT_RUN | Licensed image case, exact model configuration and real input/output logs. |
| Device scan/output behavior | NOT_RUN | Authorized target hardware/version, request record and observed behavior. |
| Independent Zebra-domain expert approval | NOT_RUN | Identified expert review of the exact case and artifact. |
| Customer acceptance | NOT_RUN | Actual customer feedback on the delivered increment. |

The executable study protocol is in [ablation-plan.md](ablation-plan.md). Before running it, freeze the actual participant-facing versions of both conditions. Delivery navigation, implementation notes and reviewer records are excluded; question, C1–C8, scope/version/status context and evidence access must remain matched.
