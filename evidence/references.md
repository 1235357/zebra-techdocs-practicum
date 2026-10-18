# Version-bounded DataWedge official evidence

This module provides documentation evidence for a shared evaluation. It contains 18 observed official source pages and 34 bounded claims: 32 documented statements and two explicitly identified project inferences. The original SET_CONFIG increment is supplemented by legacy scanner control, application association, Intent Output, keystroke configuration and software scan triggering. Five fixed public development questions from Module 01 informed the supplemental scope; their collector-verified provenance, population acceptance and experimental eligibility remain distinct. Read `uncertainty.md` before interpreting a claim as a diagnosis or runtime result.

## Version decisions

| Topic | Documented boundary | Claim and source |
| --- | --- | --- |
| API introduction | SET_CONFIG is dated to 6.4 by its specific reference. | DW-C01; [6.4 SET_CONFIG](https://techdocs.zebra.com/datawedge/6-4/guide/api/setconfig/#set_config) |
| One plug-in per request | The inspected 6.4 and 6.5 specific references show one PLUGIN_CONFIG Bundle and separate plug-in requests. | DW-C02; [6.5 parameter table](https://techdocs.zebra.com/datawedge/6-5/guide/api/setconfig/#plugin_configbundle) |
| Multiple plug-ins | The 6.6 API and release-feature page introduce multiple plug-ins in one request. | DW-C03; [6.6 release feature](https://techdocs.zebra.com/datawedge/6-6/guide/about/#newindatawedge66) |
| Complete profile across multiple modules | The 15.0 full-profile example dates its multi-module capability to 7.1. This includes plug-ins, APP_LIST and Data Capture Plus. | DW-C09; [full-profile example](https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/#setconfigurationformultiplemodulesfullprofileinasingleintent) |
| Result mechanism | The result guide dates the mechanism to 6.5; it distinguishes pre-7.1 boolean result options from the 7.1 result modes. | DW-C12–14; [result parameters](https://techdocs.zebra.com/datawedge/15-0/guide/api/resultinfo/#parameters) |

These rows name feature boundaries stated in inspected documentation. They do not imply that every device, plug-in, Android version, or serialization representation was exercised. In particular, the 6.6 and 7.1 rows describe different scopes; do not collapse them into a single threshold.

## Profile mode and plug-in reset

`CONFIG_MODE` is a main-Bundle profile option. The historical references explicitly give it a default of `OVERWRITE`; the current table retains that default and describes the profile-existence conditions for `CREATE_IF_NOT_EXIST` and `UPDATE`. `RESET_CONFIG` is separately documented inside the plug-in Bundle, with true as its default. The current table expressly discusses existing profiles under create-if-missing or update mode. See DW-C04–06 and the [current main/plug-in tables](https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/#mainbundle).

DW-C10 is an inference: observing `UPDATE` alone does not settle whether unspecified plug-in values will survive. An actual request must be checked for the reset key and its location, including omission. This is a reason to gather the request and results, not a confirmed explanation for an unseen failure.

`PARAM_LIST` belongs in the selected plug-in configuration. Its empty-string behavior differs from omission. `APP_LIST` is a separate structure. The 6.6 table and its retained single-Bundle examples, plus the current ArrayList examples, are recorded in DW-C07–08. The reviewed examples do not prove that all Bundle/ArrayList/Parcelable-array representations behave equivalently on every version. See the [6.6 parameters](https://techdocs.zebra.com/datawedge/6-6/guide/api/setconfig/#mainbundle) and [current complete-profile example](https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/#setconfigurationformultiplemodulesfullprofileinasingleintent).

## Establish the actual environment and result

The [GET_VERSION_INFO reference](https://techdocs.zebra.com/datawedge/15-0/guide/api/getversioninfo/#get_version_info) specifies the request, receiver setup and returned version fields. A documentation heading or sample value is not the installed device version. DW-C11 preserves that distinction.

The [result guide](https://techdocs.zebra.com/datawedge/15-0/guide/api/resultinfo/#parameters) distinguishes last-module feedback from complete per-plug-in feedback. The [programming guide](https://techdocs.zebra.com/datawedge/15-0/guide/programmers-guides/dw-programming/#general) discusses readiness and synchronization. DW-C19 is a project inference to keep version, command feedback and end-to-end scan observations separate. It is not an official acceptance standard.

## Conflicts retained for reviewers and implementers

DW-C16–18 retain three observed differences instead of silently rewriting a source: the older generic overview's version/array illustration, main-Bundle reset assignments in both historical and current examples, and historical `RECEIVE_RESULT` prose versus current `SEND_RESULT`. The [6.5 overview](https://techdocs.zebra.com/datawedge/6-5/guide/api/overview/#nestedbundles), [specific 6.5 table](https://techdocs.zebra.com/datawedge/6-5/guide/api/setconfig/#plugin_configbundle), [current license-plate example](https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/#setlicenseplateconfiguration), [current RFID example](https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/#setrfidinputconfiguration) and [6.6 result section](https://techdocs.zebra.com/datawedge/6-6/guide/api/setconfig/#resultcodes) remain individually traceable. These examples do not establish runtime effects, precedence or fallback semantics for a main-level reset flag. No device experiment or Zebra expert review was performed in this increment.

## Files and downstream use

The additional version scopes are deliberately narrow:

| Topic | Source-bounded finding | Claim and source |
| --- | --- | --- |
| 6.2 application/scanner control | Whole-app enable/disable and the legacy ScannerInputPlugin use different syntax and scopes. The legacy command requires Barcode Input in the active Profile, changes runtime state only and uses DWAPI logs for diagnostics. | DW-C20–22; [6.2 API](https://techdocs.zebra.com/datawedge/6-2/guide/api/#scannerinputplugin) |
| 6.8 keystroke configuration | The main/plugin/parameter nesting and PLUGIN_NAME selector are distinct from APP_LIST's PACKAGE_NAME field. The published parameter table includes the output-enable setting. | DW-C23–25; [6.8 SET_CONFIG](https://techdocs.zebra.com/datawedge/6-8/guide/api/setconfig/#setkeystrokeoutput) |
| 8.2 scan reception | Broadcast reception needs the appropriate receiver; extracting the documented data_string extra is a separate step. The Java tutorial does not verify a Delphi implementation. | DW-C26–27; [Intent Output](https://techdocs.zebra.com/datawedge/8-2/guide/output/intent/#parameters), [Java tutorial](https://techdocs.zebra.com/datawedge/8-2/guide/samples/tutorial-receivescanneddata/#samplecodewalkthrough) |
| 7.0 association and delivery | APP_LIST is an array in the main Bundle. Delivery value 0 means Start Activity, while 2 means Broadcast. The 7.0 UPDATE table does not explicitly state its complete absent-profile behavior. | DW-C28–32; [SET_CONFIG](https://techdocs.zebra.com/datawedge/7-0/guide/api/setconfig/#mainbundle), [Intent setup](https://techdocs.zebra.com/datawedge/7-0/guide/output/intent/#intentoutputsetup) |
| 15.0 software trigger | The command starts/stops/toggles software scanning subject to active-profile and readiness conditions. It does not establish every continuous-scanning mode or applicability to an unknown installation. | DW-C33–34; [Soft Scan Trigger](https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/#soft_scan_trigger) |

The newer sources retain their own observed wording differences: 7.0 APP_LIST narrative versus field names, 7.0 result-key wording, and action literals in the 8.2 tutorial and 7.0 Intent example. They are recorded as qualifications, not treated as runtime defects.

| File | Purpose |
| --- | --- |
| `sources.json` | Observed versions, official URLs, retrieval timestamps, raw-response hash scope and short checked excerpts. |
| `claims.json` | Bounded statements, source anchors, qualifications, documented/inferred distinction and inference premises. |
| `corpus/official-context.jsonl` | One complete, deterministic record per claim; includes every qualification and expanded citation. |
| `schema.md` | Exact field, hash and export rules; separation from the shared case/answer contract. |
| `uncertainty.md` | Missing inputs, documentation discrepancies and unexecuted work. |
| `tests/source-review.json` | Independent agent comparison with official source text and its limits. |
| `tests/results.json` | Actual public validation commands, environment, exit outcomes and corpus SHA-256. |

The current module 03 B adapter accepts original official excerpts and excludes authored solution text, supported-claim fields, applicability judgments and scoring labels. This repository's claim corpus is therefore not a drop-in B input. The result ZIP provides a separate, minimal seven-field excerpt projection under `tests/adapter-inputs/`, with excerpt-byte hashes and no reference answers. This establishes an inspectable adapter input; source-coverage acceptance remains pending. The supplied five questions retain their original development labels and are rejected by module 03's current live preparation gate. A different representation or experimental partition needs an explicit joint decision and freeze before any comparison.

For an eventual B/C study, agree on a common permitted evidence source and record its exact hash. Record the actual context supplied to B and retrieved by C separately; a common corpus hash does not make selection or prompts identical. A question-only condition must not receive either evidence corpus. This repository payload contains no per-case reference answers or expert labels. Those materials stay in a separate controller-only reviewer archive and are excluded from baseline and retrieval input.

From the repository root, run `PYTHONDONTWRITEBYTECODE=1 python evidence/validate.py --root .`. Use the documented test-runner command in `tests/results.json` to reproduce the negative controls. No additional Python package is required by the shipped validator.

## Provenance and acceptance limits

All 18 selected pages returned HTTP 200 on 2026-10-18. The observed `latest` SET_CONFIG and programming-guide responses each matched their `15-0` counterpart byte for byte. The source registry records both aliases independently; prefer the numeric URLs for subsequent version selection. No explicit publication/update date was identified in the inspected metadata, and no immutable-page guarantee is asserted. Raw HTML is a local research input and is not redistributed in this increment.

The independent source comparison and structural checks are distinct. A checked hash proves byte identity within the stated scope; a valid schema proves conformance to these local rules. Neither proves a model answered correctly, a device executed successfully, an original case was verified, an expert accepted the reference, or integration on main passed.
