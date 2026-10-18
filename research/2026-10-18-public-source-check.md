# Public documentation research checkpoint

Observed: 2026-10-18 UTC. This file contains independent notes from public official pages only. It is not a product announcement, customer approval, or executed device/model test.

## Repository state

Private repository created under 1235357. Original meeting transcripts, signed agreements, private support records, personal information and credentials are not included in this checkpoint. This is selected research synchronization, not a full cloud-filesystem backup.

## Official sources actually opened in the cloud browser

1. https://techdocs.zebra.com/
2. https://techdocs.zebra.com/home/dev/
3. https://techdocs.zebra.com/datawedge/15-0/guide/about/
4. https://techdocs.zebra.com/datawedge/15-0/guide/faq/

The home page separates Mobile Computers & Tablets from dedicated barcode scanners, printers and RFID readers. Development navigation itself includes cross-product links, so navigation membership alone is not a product-scope filter.

The DataWedge tile lists multiple documentation versions. Opening its product entry redirected to the explicit 15-0 guide. The About page warns that capabilities vary by release; a major version alone may also be insufficient. Its 15.0 release notes state that several 14.1 features were absent in the initial 15.0 release and arrived later. Record exact installed builds and evidence versions rather than assuming a larger version number contains every earlier capability.

## Documented question families, not collected customer tickets

- A scan works in DWDemo but not in another app: the FAQ points to application-specific profiles and input/output configuration. Treat these as checks, not a unique diagnosis without device context.
- A feature is not working: inspect component compatibility and the feature matrix before declaring a product defect.
- NFC support: the FAQ distinguishes DataWedge capability from other Zebra/Android interfaces. A documented unsupported capability is different from failing to retrieve an answer.
- API calls immediately after reboot: initialization and status checks matter.

These are official FAQ topics. They are not a representative support dataset, held-out evaluation results, or evidence of real customer resolution.

## Access limitation

Opening https://developer.zebra.com/ returned Access Denied in the cloud browser on this date. No alternate route or login bypass was attempted. Forum questions have not been collected in this pass.

## Next bounded work

Inspect the explicit-version Profiles, Intent Output and Feature Matrix pages; document prerequisite and failure cases. Add StageNow/MX as a separate version-sensitive scenario only after its official page is checked. Keep question sources, model-input evidence and evaluation references separate. Do not report accuracy, reduced ticket volume or a working prototype before running and reviewing the relevant tests.
