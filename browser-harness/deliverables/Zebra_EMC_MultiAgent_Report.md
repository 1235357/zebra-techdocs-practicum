# Zebra EMC TechDocs — Multi-Agent Evidence & Barrier Analysis Report

- **Run ID:** `8811405b-ae26-4681-940b-893dd1620783`
- **Generated At:** `2026-12-07T04:20:13.761Z`
- **Research Goal:** Evaluate Zebra EMC developer forum first-posts against exact-edition TechDocs: separate pre-post developer find/apply barriers (Outcome A) from post-post grounded AI answerability (Outcome B), identify negative controls where existing docs suffice, and withhold edits when version/patch applicability is unverified.
- **Model & Endpoint:** `nvidia/Qwen3.8-Flash-Next-FP4-Local` via `http://c3dgx0.cs.northwestern.edu:8000/v1`
- **EGM Skill Catalog:** `v2.0.0` (`sha256:0c9ad7f6c535c3c5…`)
- **Data Scope:** Public Zebra Enterprise Mobile Computing forum author first-posts + exact-edition official TechDocs only (**zero internal SPRs, zero forum replies, zero Stack Overflow stats**).

## 1. Executive Summary (Outcome A vs. Outcome B)

Outcome A (Find & Apply): Two cases (F-9c9f3b11bcb8, F-9d205db051f7) are negative controls where existing documentation is sufficient, requiring no changes. Three cases (F-2d8794a3b981, F-32da8c867373, F-3b7d703671e6) remain unresolved due to missing specific configuration details or unverified patch applicability. Outcome B (AI Answerability): AI can fully answer the negative control cases. For unresolved cases, AI lacks grounded evidence for specific UI suppression, Maven artifact removal, or Cordova compatibility issues, necessitating further investigation or documentation updates only if exact edition evidence is confirmed.

| Metric | Count | Interpretation |
|---|---:|---|
| Unique Public Forum Cases Analyzed | 5 | Deduplicated by canonical URL and question SHA-256 |
| Documentation Review Candidates | 0 | Exact-edition evidence + Analyst & stateless Goldfish convergence |
| Sufficient-Doc Negative Controls (`NO_CHANGE`) | 2 | Existing TechDocs already answer the question; do **not** over-edit |
| Unresolved / Context-Dependent Cases | 3 | Honest abstention (patch/platform unverified or runtime context missing) |
| Candidate Cross-Case Patterns (`>= 2` cases) | 0 | Edition-stripped page-lineage & product proportionality enforced |
| Human-Confirmed Patterns | 0 | Requires `>= 2` human `APPROVE_CANDIDATE` signoffs |

## 2. Cross-Case Recurring Barrier Analysis & Proportionality

> No documentation review candidates were identified in this run. Existing documentation sufficed or cases lacked exact-edition evidence.

### Negative Controls & Unresolved Counter-Cases (Anti-Overgeneralization Ledger)

- **Negative Control `F-9c9f3b11bcb8` (Reported enterprise browser 1.8):** `NO_CHANGE_CANDIDATE` — Documentation explains how to configure viewport settings in config.xml and HTML meta tags to handle different screen resolutions, addressing the user's need for dynamic scaling. (<https://developer.zebra.com/content/enterprise-browser-18-windows-mobile-and-viewport-question>)
- **Negative Control `F-9d205db051f7` (Reported enterprise browser 1.4):** `NO_CHANGE_CANDIDATE` — Documentation outlines prerequisites for debugging, including using Weinre or the Remote Debug Inspector, and notes that specific configuration tags are required for Chrome inspection. (<https://developer.zebra.com/thread/32127>)
- **Unresolved Boundary `F-2d8794a3b981` (Reported emdk for xamarin 2.4):** `UNRESOLVED` — Conservative abstention: Analyst (INSUFFICIENT) and stateless Goldfish (INSUFFICIENT) diverged; queued for human adjudication without forcing a defect label. (<https://developer.zebra.com/thread/34497>)
- **Unresolved Boundary `F-32da8c867373` (Reported emdk 7.6.10; patch or platform family unverified):** `UNRESOLVED` — Reported product/platform family is ambiguous (e.g., bare EMDK or MAUI migration family); exact-edition applicability unverified. (<https://developer.zebra.com/content/i-am-looking-emdk-7610jar-file>)
- **Unresolved Boundary `F-3b7d703671e6` (Reported datawedge 11.4.122; patch or platform family unverified):** `UNRESOLVED` — Only patch-family unverified sources matched; capped at PARTIAL/UNRESOLVED per edition provenance rule. (<https://developer.zebra.com/content/failing-testing-zebra-mc3300x-android-11-datawedge-114122>)

## 3. Case-by-Case Evidence, Verbatim Quotes & Proposed Revision Drafts

### F-2d8794a3b981: EMDK for Xamarin 2.4 - SimulScan with Imager (TC75)
- **Forum First Post:** <https://developer.zebra.com/thread/34497>
- **Reported Edition:** Reported emdk for xamarin 2.4
- **Outcome A (Pre-post Developer Find & Apply):** `INSUFFICIENT_EVIDENCE`
- **Outcome B (Post-post AI Answerability):** `INSUFFICIENT`
- **Effective Disposition:** `UNRESOLVED` *(Human Adjudicated: `NEEDS_ENGINEERING_CHECK`)*
- **Grounded Cautious Answer:** The provided excerpts define AutoCapture and UserConfirmationOnScan but do not explicitly address suppressing the 'Place Document' UI for Imager mode or triggering reads via hardware buttons. Specific configuration details for these behaviors are missing.
- **Missing / Unverified Context:** Documentation on suppressing SimulScan UI overlays for Imager mode and mapping hardware trigger buttons to SimulScan read methods.
- **Quality Gate Rationale:** Conservative abstention: Analyst (INSUFFICIENT) and stateless Goldfish (INSUFFICIENT) diverged; queued for human adjudication without forcing a defect label.
- **Maintainer Guidance:** No revision proposed. Documentation lacks specific instructions for suppressing SimulScan UI overlays in Imager mode and mapping hardware triggers. Requires engineering input to verify if these behaviors are configurable via existing APIs or require new documentation.
- **Verified Exact Quotes:**
  - `[E1]` <https://techdocs.zebra.com/emdk-for-xamarin/2-4/api/simulscan/simulscanconfig/#autocapture> (`sha256:1d898a89fa4c…`, chars `0..59`): *"If true, form will be captured automatically when detected."*
  - `[E2]` <https://techdocs.zebra.com/emdk-for-xamarin/2-4/api/simulscan/simulscanconfig/#userconfirmationonscan> (`sha256:1d898a89fa4c…`, chars `0..80`): *"If userConfirmationOnScan is true, shows UI for user to confirm the scanned data"*
  - `[E1]` <https://techdocs.zebra.com/emdk-for-xamarin/2-4/api/simulscan/simulscanconfig/#autocapture> (`sha256:1d898a89fa4c…`, chars `0..59`): *"If true, form will be captured automatically when detected."*
  - `[E3]` <https://techdocs.zebra.com/emdk-for-xamarin/2-4/api/simulscan/simulscanreader/#read> (`sha256:a0bc57e618d2…`, chars `0..49`): *"This method initiates a SimulScan read() request."*

### F-32da8c867373: I am looking for emdk-7.6.10.jar file
- **Forum First Post:** <https://developer.zebra.com/content/i-am-looking-emdk-7610jar-file>
- **Reported Edition:** Reported emdk 7.6.10; patch or platform family unverified
- **Outcome A (Pre-post Developer Find & Apply):** `APPLICABILITY_UNCLEAR`
- **Outcome B (Post-post AI Answerability):** `PARTIAL`
- **Effective Disposition:** `UNRESOLVED` *(Model Candidate — Pending Human Review)*
- **Grounded Cautious Answer:** Documentation covers EMDK 7.6 setup generally but does not address the specific removal of version 7.6.10 from the Maven repository or provide a workaround for that specific missing JAR.
- **Missing / Unverified Context:** Information regarding the availability or removal of specific EMDK 7.6.10 artifacts from the Maven repository.
- **Quality Gate Rationale:** Reported product/platform family is ambiguous (e.g., bare EMDK or MAUI migration family); exact-edition applicability unverified.
- **Maintainer Guidance:** No revision proposed. Patch applicability is unverified. Documentation does not address the specific removal of EMDK 7.6.10 from Maven. Requires verification of artifact availability and potential addition of troubleshooting notes for missing dependencies.
- **Verified Exact Quotes:**
  - `[E1]` <https://techdocs.zebra.com/emdk-for-android/7-6/guide/setup/#installemdkplugins> (`sha256:4dd2dbb2a454…`, chars `0..56`): *"dependencies { compileOnly 'com.symbol:emdk:x.x.x' ... }"*
  - `[E2]` <https://techdocs.zebra.com/emdk-for-android/7-6/guide/setup/#notes> (`sha256:4dd2dbb2a454…`, chars `0..72`): *"A plus sign ("+") can be substituted for a major or minor version number"*
  - `[E1]` <https://techdocs.zebra.com/emdk-for-android/7-6/guide/setup/#installemdkplugins> (`sha256:4dd2dbb2a454…`, chars `0..56`): *"dependencies { compileOnly 'com.symbol:emdk:x.x.x' ... }"*
  - `[E2]` <https://techdocs.zebra.com/emdk-for-android/7-6/guide/setup/#notes> (`sha256:4dd2dbb2a454…`, chars `0..72`): *"A plus sign ("+") can be substituted for a major or minor version number"*

### F-3b7d703671e6: Failing testing a Zebra MC3300x Android 11, DataWedge 11.4.122
- **Forum First Post:** <https://developer.zebra.com/content/failing-testing-zebra-mc3300x-android-11-datawedge-114122>
- **Reported Edition:** Reported datawedge 11.4.122; patch or platform family unverified
- **Outcome A (Pre-post Developer Find & Apply):** `APPLICABILITY_UNCLEAR`
- **Outcome B (Post-post AI Answerability):** `PARTIAL`
- **Effective Disposition:** `UNRESOLVED` *(Model Candidate — Pending Human Review)*
- **Grounded Cautious Answer:** Excerpts describe DataWedge Intent Output parameters and setup but do not address specific compatibility issues with Apache Cordova or the failure of the referenced sample app on Android 11.
- **Missing / Unverified Context:** Troubleshooting steps for DataWedge 11.4.122 integration with Apache Cordova on Android 11 devices.
- **Quality Gate Rationale:** Only patch-family unverified sources matched; capped at PARTIAL/UNRESOLVED per edition provenance rule.
- **Maintainer Guidance:** No revision proposed. Patch applicability is unverified. Documentation lacks troubleshooting steps for DataWedge 11.4.122 integration with Apache Cordova on Android 11. Requires engineering validation of compatibility issues before documenting workarounds.
- **Verified Exact Quotes:**
  - `[E2]` <https://techdocs.zebra.com/datawedge/11-4/guide/output/intent/#overview> (`sha256:9173ed8a01ff…`, chars `0..113`): *"Intent Output allows data acquired and processed by DataWedge to be sent to the associated foreground application"*
  - `[E3]` <https://techdocs.zebra.com/datawedge/11-4/guide/output/intent/#parameters> (`sha256:9173ed8a01ff…`, chars `0..93`): *"Name: "com.symbol.datawedge.data_string" Type: [String] Contents: Acquired barcode characters"*
  - `[E2]` <https://techdocs.zebra.com/datawedge/11-4/guide/output/intent/#overview> (`sha256:9173ed8a01ff…`, chars `68..156`): *"sent to the associated foreground application as payload within an Android intent object"*
  - `[E3]` <https://techdocs.zebra.com/datawedge/11-4/guide/output/intent/#parameters> (`sha256:9173ed8a01ff…`, chars `0..93`): *"Name: "com.symbol.datawedge.data_string" Type: [String] Contents: Acquired barcode characters"*

### F-9c9f3b11bcb8: Enterprise Browser 1.8 Windows Mobile and ViewPort question
- **Forum First Post:** <https://developer.zebra.com/content/enterprise-browser-18-windows-mobile-and-viewport-question>
- **Reported Edition:** Reported enterprise browser 1.8
- **Outcome A (Pre-post Developer Find & Apply):** `DIRECT_AND_COMPLETE`
- **Outcome B (Post-post AI Answerability):** `COMPLETE`
- **Effective Disposition:** `NO_CHANGE_CANDIDATE` *(Model Candidate — Pending Human Review)*
- **Grounded Cautious Answer:** Documentation explains how to configure viewport settings in config.xml and HTML meta tags to handle different screen resolutions, addressing the user's need for dynamic scaling.
- **Missing / Unverified Context:** Exact device build, runtime configuration, or full section context.
- **Quality Gate Rationale:** Goldfish counterexample verified existing documentation suffices: Excerpts explicitly explain viewport configuration and scaling behavior for different widths.
- **Maintainer Guidance:** No revision proposed. Existing documentation on viewport configuration in config.xml and HTML meta tags adequately addresses dynamic scaling needs. This is a negative control case where current docs suffice.
- **Verified Exact Quotes:**
  - `[E4]` <https://techdocs.zebra.com/enterprise-browser/1-8/guide/viewport/#viewport-configuration> (`sha256:7ea0c8f83c7a…`, chars `0..96`): *"Using the Viewport configuration setting in your app's config.xml, as well as in the HTML source"*
  - `[E1]` <https://techdocs.zebra.com/enterprise-browser/1-8/guide/viewport/#specifyingdevicewidths> (`sha256:7ea0c8f83c7a…`, chars `0..121`): *"Pages that specify an initial or maximum scale means the width property actually translates into a minimum viewport width"*
  - `[E1]` <https://techdocs.zebra.com/enterprise-browser/1-8/guide/viewport/#specifyingdevicewidths> (`sha256:7ea0c8f83c7a…`, chars `57..121`): *"width property actually translates into a minimum viewport width"*
  - `[E4]` <https://techdocs.zebra.com/enterprise-browser/1-8/guide/viewport/#viewport-configuration> (`sha256:7ea0c8f83c7a…`, chars `0..96`): *"Using the Viewport configuration setting in your app's config.xml, as well as in the HTML source"*

### F-9d205db051f7: Debugging Enterprise Browser 1.4 on TC8000 with Chrome
- **Forum First Post:** <https://developer.zebra.com/thread/32127>
- **Reported Edition:** Reported enterprise browser 1.4
- **Outcome A (Pre-post Developer Find & Apply):** `DIRECT_AND_COMPLETE`
- **Outcome B (Post-post AI Answerability):** `PARTIAL`
- **Effective Disposition:** `NO_CHANGE_CANDIDATE` *(Model Candidate — Pending Human Review)*
- **Grounded Cautious Answer:** Documentation outlines prerequisites for debugging, including using Weinre or the Remote Debug Inspector, and notes that specific configuration tags are required for Chrome inspection.
- **Missing / Unverified Context:** Exact device build, runtime configuration, or full section context.
- **Quality Gate Rationale:** Goldfish counterexample verified existing documentation suffices: Excerpts provide specific prerequisites and methods for debugging, including Weinre and Remote Debug Inspector.
- **Maintainer Guidance:** No revision proposed. Existing documentation on debugging prerequisites, Weinre, and Remote Debug Inspector covers the user's needs. This is a negative control case where current docs suffice.
- **Verified Exact Quotes:**
  - `[E5]` <https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#usingremotedebuginspector> (`sha256:4de9ddc75328…`, chars `120..261`): *"Remote Debug Inspector installs on the device and requires a new tag in the Config.XML of the target app to make it work with desktop Chrome."*
  - `[E2]` <https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#debuggingwithweinre> (`sha256:4de9ddc75328…`, chars `0..104`): *"Weinre is a must-have developer tool for testing and debugging JavaScript Enterprise Browser application"*
  - `[E5]` <https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#usingremotedebuginspector> (`sha256:4de9ddc75328…`, chars `120..206`): *"Remote Debug Inspector installs on the device and requires a new tag in the Config.XML"*
  - `[E5]` <https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#usingremotedebuginspector> (`sha256:4de9ddc75328…`, chars `27..118`): *"tool is for debugging apps running on Zebra Windows Mobile/CE devices that use Zebra Webkit"*
  - `[E2]` <https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#debuggingwithweinre> (`sha256:4de9ddc75328…`, chars `138..228`): *"Weinre provides a live portal into Enterprise Browser APIs with its JavaScript Console tab"*

## 4. Client Usage Cost & Maintenance Cost Guide

- **Database & Backend Server Cost:** $0 / month — 100% browser-local IndexedDB & chrome.storage (zero PostgreSQL/SQLite/Redis or backend server to host or patch).
- **LLM Inference Cost:** $0 API fee on Northwestern/enterprise self-hosted OpenAI-compatible vLLM (9 model calls, 40,281 total tokens).
- **Dependency & Security Maintenance:** 0 third-party npm runtime packages — native Chrome MV3 ES modules avoid supply-chain CVEs and bundler breakage.
- **When Maintenance Updates Are Needed:**
  - When Zebra launches a new EMC product slug on techdocs.zebra.com: add the slug to ALLOWED_PRODUCTS and official-document-intake.mjs (~5 lines).
  - When developer.zebra.com updates its Drupal article CSS selector: update extractForumAuthorOnly selector in forum-author-intake.mjs.
  - When switching enterprise LLM gateways: select or enter the new OpenAI-compatible /v1 URL in Console Settings (zero code edits).

---
*Method Note: Forum posts establish developer questions, never proof that the author read TechDocs prior to posting. All outputs are candidate engineering/editorial aids requiring maintainer verification.*