# One improvement Zebra can reuse across API guides

**Review candidate · DataWedge documentation · 10 December 2026**

## Decision

Ask the documentation team to maintain one verified broadcast-result example and check every page that reuses it. This is a concrete preventive quality check, not a request to add a separate FAQ for each developer question.

## Why this matters

The Get Active Profile example checks for the result on the callback's incoming intent, but reads the value from a different intent obtained through the activity. The same example is also present in the general API introduction. A developer copying either example may misunderstand which object contains the response.

| Where we checked | Editions | Observation |
|---|---|---|
| Get Active Profile | [6.5](https://techdocs.zebra.com/datawedge/6-5/guide/api/getactiveprofile/), [13.0](https://techdocs.zebra.com/datawedge/13-0/guide/api/getactiveprofile/), [15.0](https://techdocs.zebra.com/datawedge/15-0/guide/api/getactiveprofile/) | Checks the callback argument, but reads the value through another intent. |
| Using DataWedge APIs, Receiving Results | [6.4](https://techdocs.zebra.com/datawedge/6-4/guide/api/overview/), [11.2](https://techdocs.zebra.com/datawedge/11-2/guide/api/overview/), [15.0](https://techdocs.zebra.com/datawedge/15-0/guide/api/overview/) | Reuses the same inconsistent example. |
| Get Profiles List | [15.0](https://techdocs.zebra.com/datawedge/15-0/guide/api/getprofileslist/) | Counterexample: an unused extras variable appears, but the result itself is read from the incoming callback argument. Do not classify this as the same data-flow discrepancy. |
| Get Scanner Status | [15.0](https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/) | Counterexample: the receiver reads the scanner state directly from the incoming callback argument. Its separate return-description problem is not this example defect. |

These are eight inspected page-edition observations, not eight independent forum incidents. They support a candidate documentation-maintenance pattern, not a proven recurring cause of developer questions.

## Proposed writer action

1. In the shared example, read the profile result from the incoming callback intent (the same object checked for its result extra). Engineering should confirm the standalone example and its version applicability before publishing it.
2. Locate every reuse of this particular example in API overview pages and API references. Fix the shared source if the authoring system supports reuse; otherwise update the affected copies.
3. Add a review rule: verify that the checked result and consumed value come from the intended callback object. Do not flag a page merely because an unused variable exists.

**Acceptance:** the repaired example is reviewed against the actual API contract; the overview and specific API page agree in each supported edition; the two counterexamples are not classified as the same problem. This is a review proposal, not an observed device repair.

## Evidence boundary

Only public official pages were used for these example comparisons. No device, model run, or support-demand reduction was measured. No assumption is made that this caused a specific forum question. Before claiming a common cause across developer questions, connect this review candidate to at least two independently supported public cases, or retain the narrower template-maintenance conclusion.
