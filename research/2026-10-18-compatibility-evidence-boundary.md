# Compatibility answers need more than a matching FAQ

Observed 2026-10-18 09:19 UTC in the dot cloud browser.
Source: https://techdocs.zebra.com/datawedge/15-0/guide/matrix/
Scope: DataWedge 15.0 documentation. This is public-source research, not a customer question or device test.

## Observed facts
The official overview identifies five compatibility dimensions: device model, minimum Android version, minimum BSP/LifeGuard build, scan engine and minimum DataWedge version. Some features also require a Mobility DNA Enterprise or OCR license. It explains how to read model, Android and build information from device Settings, and scanner information under SW Components. The page says a component omitted from a particular matrix entry means that feature does not depend on that component.

The embedded matrix was not legibly available in this inspection: the accessibility tree exposed an about:blank frame and the screenshot showed the embedded header/loading surface, not usable feature rows. This is an observation, not a diagnosis of an access denial or a universal site failure. No feature-specific compatibility row was verified and no alternative access route was attempted.

## Prototype consequence
The current FAQ ranker can return a relevant section without proving it applies to a particular device. Before issuing a compatibility-specific recommendation, collect only the relevant model, DataWedge version, Android version, BSP/LifeGuard build, scanner and feature/license facts. Do not collect serial numbers, account identifiers or credentials for this purpose.

Distinguish two cases:
1. An official feature row explicitly omits a component requirement: interpret according to the matrix legend.
2. The user's version is missing, or the matrix row cannot be read: compatibility is unknown, not universally supported.

A response may provide the documented steps to find version information and state what remains unresolved. It must not infer compatibility from the URL version alone, recommend purchasing a license without verifying the feature row, or label FAQ retrieval as device validation.

## Evidence and acceptance boundary
No new test question, model answer, device result or customer approval was generated. No prototype behavior was changed in this increment. Next implementation gate: a tested context/unknown-state contract, followed by verification of the exact feature row and real device behavior when authorized and available. The existing three development questions remain development-only, not a compatibility benchmark.
