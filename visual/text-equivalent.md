# SET_CONFIG: where each Bundle belongs

**Development example — DW-DEV-VISUAL-SETCONFIG-001**  
Documentation concept verified; device behavior and reader outcomes not tested.

Where do BARCODE and INTENT parameter Bundles belong in a SET_CONFIG request, how does the structure differ between DataWedge 6.5 and 6.6+, and what does an API success result establish?

## Reading this explanation

This is a structural sketch of the multi-plugin form documented in DataWedge 6.6 and 15.0, with a legacy note for 6.5. The relationships are **containment**, not execution order. Claim numbers are identifiers, not ordered runtime steps. It is incomplete and **not an executable request**: profile mode, parameter values, application association and device-specific settings are omitted. The installed version is unknown.

### C1

**Request and main Bundle**

The **Request Intent** uses action `com.symbol.datawedge.api.ACTION`. Its extra `com.symbol.datawedge.api.SET_CONFIG` contains the **Main Bundle**. [S1, S4]

### C2

**Plugin array**

For the illustrated **6.6+ multi-plugin form**, the main Bundle's `PLUGIN_CONFIG` key holds the **Plugin Bundle array**. [S1, S4]

### C3

**BARCODE member**

One member of the array is the **BARCODE plugin Bundle**, identified by `PLUGIN_NAME = BARCODE`. [S1, S4]

### C4

**INTENT member**

The other shown member is the **INTENT plugin Bundle**, identified by `PLUGIN_NAME = INTENT`. These plugin Bundles are peers. [S1, S4]

### C5

**BARCODE parameters**

The **BARCODE parameter Bundle** belongs under `PARAM_LIST` inside the BARCODE plugin Bundle. [S1, S4]

### C6

**INTENT parameters**

The **INTENT parameter Bundle** belongs under `PARAM_LIST` inside the INTENT plugin Bundle. [S1, S4]

### C7

**Version boundary**

In **6.5**, `PLUGIN_CONFIG` holds one plugin Bundle. Each plugin needs a separate request; both requests use the same `com.symbol.datawedge.api.ACTION` string. **6.6** adds configuring multiple plugins in one request. [S2 for the legacy representation and action; S3 for the 6.6 addition]

### C8

**What success establishes**

`RESULT` reports operation success/failure. A success result alone does **not** verify scanner-input or intent-output parameter values, or actual scan/output behavior. Check behavior on the target device. This boundary comes from the **15.0 ResultInfo** documentation; no stronger positive guarantee is inferred. Device validation here is **NOT_RUN**. [S5]

## Sources and use

S1–S5 resolve to the versioned official URLs and section locators in [source-map.json](source-map.json) and [source-brief.md](source-brief.md). Source-reference retrieval was recorded at `2026-10-18T18:39:58Z`. Raw HTML hashes are unavailable.

The companion [diagram.svg](diagram.svg) presents C1–C8 spatially. This text is the content control for [comparison.md](comparison.md); it is a development example and must not be counted as an unseen baseline or holdout question.
