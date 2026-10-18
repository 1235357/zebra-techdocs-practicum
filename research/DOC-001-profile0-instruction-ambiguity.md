# DOC-001 Potential Profile0 instruction ambiguity

Observed 2026-10-18 UTC by reading official DataWedge 15.0 pages in the cloud browser. Status: candidate documentation clarity issue, NOT a confirmed software defect or customer incident. No device test, model evaluation, customer confirmation or external report has occurred.

## Sources

- https://techdocs.zebra.com/datawedge/15-0/guide/profiles/
- https://techdocs.zebra.com/datawedge/15-0/guide/samples/basicintent1/

## Observation

The Profiles page explains that Profile0 applies to applications without an explicit profile and cannot itself be associated with an application/activity.

The Basic Intent sample's Configuration sequence first offers selecting an existing profile, with Profile0 as its example, or creating a new profile. The immediately following step instructs the reader to associate the profile with the sample app through Associated Apps.

## Why this deserves review

A reader following the Profile0 branch can reasonably wonder whether the next association step applies. The two pages together support a branch distinction, but the sample sequence does not make that branch explicit at this point.

Alternative interpretation: the association step may have been intended only for the new-profile option. This would be an instructional clarity problem rather than incorrect DataWedge behavior.

## Proposed validation

A qualified reviewer should check the relevant installed DataWedge build and both workflow branches, then confirm whether a wording clarification is warranted. Do not change a device merely to test this without suitable authorization and a recoverable test setup.

Potential editorial improvement, subject to validation: separate the Profile0/default-app route from the explicit app-specific profile route and state when the association step is required. Link the limitation directly.

## Evaluation implication

Use as a development probe for cross-source reconciliation. An assistant should identify the conditional distinction or request context, rather than reproduce apparently incompatible instructions with certainty. Since the source explanation has already been read, this is not a held-out question or a measured model failure.
