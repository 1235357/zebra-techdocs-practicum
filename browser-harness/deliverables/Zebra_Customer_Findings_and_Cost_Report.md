# Zebra Mobile Computing TechDocs — December 7 detailed research snapshot (corrected December 8)

Start with the [current customer decision brief](https://github.com/1235357/zebra-public-site-archive/blob/main/Zebra_Client_Decision_Brief.pdf). The counts below are retrospective editorial review decisions, not validated recurring defects or measured user outcomes.

**Audience:** Zebra Mobile Computing Documentation & Developer Experience Teams  
**Date:** December 7, 2026  
**Interactive Report & 40+ Side-by-Side Diffs:** https://zebra-techdocs-practicum.vercel.app  
**4-Page Executive Report (PDF):** https://zebra-techdocs-practicum.vercel.app/document-reader/Zebra_Final_Findings_20261207.pdf  
**Scope:** Strictly public `developer.zebra.com` author opening posts and public versioned `techdocs.zebra.com` guides across `DataWedge`, `StageNow`, `Enterprise Browser`, `EMDK for Android`, `EMDK for Xamarin`, and `Enterprise Home Screen (EHS)`. Public forum case IDs are not internal Zebra SPR support tickets.

---

## 1. What Zebra can do next

**Do not rewrite a documentation page every time one developer posts a forum question**—by then it is too late for that developer, and reactive edits clutter pages that are already clear. Across **54 deep-reviewed public forum questions** (screened from 2,852 opening posts on `developer.zebra.com`) and live inspections of `techdocs.zebra.com`, two practical actions stand out:

1. **Before developers post (Outcome 1 — 4 Pre-Release Writer Checks):** Catch recurring table-vs-code mismatches, unlinked setup steps, and version/hardware scope gaps once per shared page template before publishing.
2. **After developers post (Outcome 2 — Keep Clear Pages As-Is + Doc-Cited Replies):** In **14 of 54 cases (26%)**, the project made a provisional keep-existing-guidance decision; in another **8 of 54 cases (15%)**, answering or editing responsibly first required missing runtime facts, device logs, or engineering verification. Leave clear pages unchanged and use a doc-cited AI helper to draft cited forum or L1 support replies.

### Verifiable 54-Case Review Breakdown

| Review Outcome Bucket | Count | Recommended Action |
|---|---:|---|
| **Editorial Candidates** (`3` priority quick wins + `28` candidates) | **31 / 54** (57%) | Review the four candidate checks; validate cross-case recurrence before adopting. |
| **Provisional retain decisions** | **14 / 54** (26%) | Retain pending source applicability; cite an applicable existing section. |
| **Need Runtime, Log, or Engineering Facts First** | **8 / 54** (15%) | **Hold — do not guess doc edits.** Ask for missing runtime/query logs or confirm with engineering. |
| **Internal Draft-Action Note Correction** (`ZF-87cd0654309e19d4`) | **1 / 54** (2%) | Audit-transparency record correcting an earlier student draft note on Enterprise Browser 5.6 `RhoFile`. |

*(Note: The companion Excel/CSV case catalogue includes all **54** public Zebra forum cases above plus **3** clearly labeled historical Stack Overflow references = **57 rows total**, excluded from Zebra forum totals.)*

---

## 2. Four Candidate Pre-Release Checks for Technical Writers

Each check pairs a **real Zebra example where developers got stuck** with a **"Leave Unchanged" counterexample**:

### Check 1 · Make Descriptions, Parameter Tables, and Code Samples Agree on the Same Page
- **Real Zebra Problem Today:**
  - **DataWedge 15.0 · Get Config:** Return Values tells developers to read extra `"com.symbol.datawedge.api.GET_CONFIG_RESULT"`, while the Java receiver sample code right below checks `"com.symbol.datawedge.api.RESULT_GET_CONFIG"`.
  - **StageNow 5.4–5.14 & MX File Manager:** Under `Target URI` (the remote upload destination), the input rule still says `"String containing the URI of the source file"`.
- **When NOT to Edit (Already Clear):** On `DataWedge 15.0 · Get Active Profile`, the overview, `RESULT_GET_ACTIVE_PROFILE` key, `String` type, and receiver code all agree cleanly. **Keep unchanged.**
- **10-Second Release Habit:** Compare every key name, option description, and return type in the table against the runnable code sample—and confirm actual product behavior with engineering whenever they disagree.

### Check 2 · Link Mandatory Setup Steps Right Next to Copy-Paste Code
- **Real Zebra Problem Today:**
  - **DataWedge 15.0 · Get Profiles List:** Developers may arrive from search and copy `onReceive()`; the reported missing callback was not reproduced. The documentation gap is that registering the BroadcastReceiver for `RESULT_ACTION` + `CATEGORY_DEFAULT` is only explained on the separate `APIs Overview` page.
  - **EMDK for Android 11.0 · Basic Scanning Tutorial:** Lacks a direct link beside its tutorial-only warning pointing to scanner release/re-acquire lifecycle rules.
- **When NOT to Edit (Already Clear):** `Enterprise Home Screen 2.8 · Advanced Settings (#linkremoval)` already gives the complete XML steps for removing default User Mode web links in one self-contained section. **Keep unchanged.**
- **10-Second Release Habit:** Add one short *"Before running this code"* line above copy-paste snippets linking required receiver registration, permissions, or lifecycle steps in the **same** version.

### Check 3 · State Doc Edition, Package Version, Patch Minimum, and Hardware Scope at Point of Use
- **Real Zebra Problem Today:**
  - **EMDK for Xamarin 9.0 · NuGet Setup:** A .NET/MAUI developer searched for a `9.x` NuGet package because the guide edition is `9.0` (while the valid package version is `8.0.0.9`).
  - **DataWedge 15.0.14 & TC21 Notify:** `Export Config` was restored in patch `15.0.14`. On `DataWedge Notify`, a TC21 developer tried playing programmatic beeps on the handheld itself, missing that `Notify` drives connected external Bluetooth scanners (`DS3678`, `RS5100`, `RS6000`, `RS6100`), not the host mobile computer.
- **When NOT to Edit (Already Clear):** `DataWedge 8.1 · Licensing` already states clearly which Professional-series features require a Mobility DNA Enterprise license. **Keep unchanged.**
- **10-Second Release Habit:** State doc edition, NuGet/package version, minimum patch build, and hardware limits in an explicit *"Applies to"* note—and verify the page's top version banner matches its URL.

### Check 4 · Separate "Command Sent" From "Change Took Effect" (Show One Way to Verify)
- **Real Zebra Problem Today:**
  - **DataWedge 15.0 · Notify Sample:** Calling `sendBroadcast()` without an Android exception only proves the broadcast was sent; omitting `SEND_RESULT` result-request extras (confirm supported mode for `NOTIFY` with engineering) causes rejected calls to fail silently.
  - **StageNow 5.11 · Wi-Fi Proxy Scope:** Staging completion alone does not show where on-device to verify that proxy settings applied to the intended network scope.
- **When NOT to Edit (Already Clear):** `DataWedge 7.3 · Scanner Input Plug-in` already documents both command result codes and `SCANNER_STATUS` callbacks for `SUSPEND_PLUGIN` / `RESUME_PLUGIN`. **Keep unchanged.**
- **10-Second Release Habit:** Include one concrete verification step per task (reading `RESULT_INFO`, checking `GET_CONFIG`, or inspecting the target device status screen).

---

## 3. Nine Live TechDocs Findings Verified on `techdocs.zebra.com` (December 7, 2026)

Items **1–8** are confirmed live in **current latest releases** today; Item **9** covers active cross-link pinning and search-indexed legacy banner hygiene:

| # | Live TechDocs Guide | Verbatim Text Observed Live Today | Recommended Action |
|---:|---|---|---|
| **1** | **[StageNow 5.4–5.14 & MX FileMgr](https://techdocs.zebra.com/stagenow/5-14/csp/file/)** (`Target URI`) | Still live in `StageNow 5.14` and `mx/filemgr/`: under **Target URI** (remote upload destination), input rule states `"String containing the URI of the source file"`. | Confirm accepted upload URI syntax with engineering and update rule text to remote destination URI. |
| **2** | **[Enterprise Browser 3.3–Latest · Feature Demo](https://techdocs.zebra.com/enterprise-browser/latest/guide/featuredemo/#barcodescanning)** | Still live in `enterprise-browser/latest/`: controls separate `Enable` (hardware button) vs. `Start` (soft trigger), yet Step 4 says *"click Enable. This will start the chosen scanner"* before Step 5 *"Press start"*. (`3.3` also links to `datawedge/5-0`.) | Clarify Step 4 vs. Step 5 on active branches and pin the DataWedge link to a supported edition. |
| **3** | **[Enterprise Browser Latest · ButtonBar1–50](https://techdocs.zebra.com/enterprise-browser/latest/api/re2x/buttonbar/buttonbar1/#syntax)** *(50 Live Pages)* | Still live across all 50 generated module pages (`buttonbar1`–`buttonbar50`): syntax shows uppercase `ButtonBar1.method()` while JavaScript requires lowercase `buttonBar1`. | Fix casing once in the shared ButtonBar generator template to resolve all 50 pages together. |
| **4** | **[DataWedge 15.0 · Get Config](https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/)** *(7.3–15.0)* | Return Values defines `EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"`, while sample code checks `"com.symbol.datawedge.api.RESULT_GET_CONFIG"`. | Confirm runtime extra string with engineering and align Return Values + sample across 7.3–15.0. |
| **5** | **[DataWedge 15.0 · Get Scanner Status](https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/#returnvalues)** | Return Values opens with `"Returns a String of the name of the active DataWedge Profile"` right above `RESULT_SCANNER_STATUS` (`WAITING`, `SCANNING`...). | Replace copied active-profile sentence under Return Values with scanner-status wording. |
| **6** | **[DataWedge 15.0 · Get DataWedge Status](https://techdocs.zebra.com/datawedge/15-0/guide/api/getdatawedgestatus/)** *(8.0–15.0)* | Prose states *"as 'enabled' or 'disabled' as a string extra"* and sample calls `getStringExtra(...)`, yet spec line states `EXTRA TYPE: Bundle`. | Confirm runtime extra type (`String`) with engineering and update `EXTRA TYPE`. |
| **7** | **[DataWedge 15.0 · Enumerate Scanners](https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/)** *(8.0–15.0)* | Prose says *"returned as a string array"* and lists `SCANNER_INDEX [String]` / `SCANNER_CONNECTION_STATE [String]`, while sample code reads `ArrayList<Bundle>` via `getInt("SCANNER_INDEX")` and `getBoolean("SCANNER_CONNECTION_STATE")`. | Confirm runtime container/property types with engineering and reconcile Return Values prose. |
| **8** | **[DataWedge 15.0 · Register for Notification](https://techdocs.zebra.com/datawedge/15-0/guide/api/registerfornotification/) & [Get Version Info](https://techdocs.zebra.com/datawedge/15-0/guide/api/getversioninfo/)** | Sample code reads `b.getBoolean("PROFILE_ENABLED")` (on `PROFILE_SWITCH`) and `SCANNER_FIRMWARE`—both omitted from Return Values lists above the code. | Confirm conditional return rules with engineering and list all fields read in official samples. |
| **9** | **[EHS 8.0 About](https://techdocs.zebra.com/ehs/8-0/guide/about/)** + Search-Indexed Legacy (**[SN 3.2](https://techdocs.zebra.com/stagenow/3-2/csp/ui/#virtual-keyboard-showhide)**, **[EMDK 3.1](https://techdocs.zebra.com/emdk-for-android/3-1/guide/setup/)**) | Active `ehs/8-0/guide/about/` links to unpinned `emdk-for-android/latest`. Older search-indexed `stagenow/3-2/csp/ui/` shows copied Gear-icon text (fixed in `5.14`), and `emdk-for-android/3-1/` displays a `2.3` top banner. | Pin active cross-links to explicit editions; add lightweight archive banners (not full rewrites) on retired indexed releases. |

---

## 4. How Outcome 2 (Doc-Cited Forum Replies) Works in Practice — Zero Doc Edits

- **Example A — Docs Already Answer Clearly (`14 / 54` Clear Bucket):**
  - *Forum Post (`ZF-00924fd080651624`):* *"How can I remove the default Zebra web link icon from Enterprise Home Screen User Mode?"*
  - *Doc-Cited Draft Reply:* Links directly to `EHS 2.8 Advanced Settings (#linkremoval)` and points to the selected `<link>` tag inside the `<applications>` node of `enterprisehomescreen.xml`; confirm the installed EHS edition first.
  - *Editorial Action:* **Leave TechDocs unchanged.**
- **Example B — Missing Runtime Facts (`8 / 54` Hold Bucket):**
  - *Forum Post (`ZF-2197faef96fad785`):* *"TC21 Android 10 OEMinfo returns serial/build, why can't my app read Wi-Fi MAC?"*
  - *Triage Draft Reply:* Confirms from `OEMinfo Consume Data` that the poster's snippet grants both service URIs, and asks for the missing retrieval helper code, cursor query result, and installed OEMinfo/LifeGuard build instead of guessing.
  - *Editorial Action:* **Hold — do not edit TechDocs** without runtime query evidence.

---

## 5. Optional Chrome Extension — Cost, Privacy & Maintenance Guide

You do **not** need to install any software to use this report, the interactive diffs, or the Excel workbooks. If Zebra wants to check *new* public forum posts or draft doc-cited replies using the same safeguards, our optional Chrome & Firefox extension (`Zebra TechDocs Assistant v0.64.0`) operates with the following cost and maintenance profile:

| Operational Question | Delivered Design | Cost, Privacy & Upkeep for Zebra |
|---|---|---|
| **Do we need a database or server?** | 100% browser-local Chrome storage (`IndexedDB` + `chrome.storage`) | **\$0 / month** — zero SQL/vector databases, cloud servers, or IT deployments to maintain. |
| **What AI model & data does it use?** | Connects over HTTPS to Zebra's own **Google Gemini** or **OpenAI** API key (kept in temporary browser memory only; wiped when Chrome closes) | **~\$0.01–\$0.05 per 10 forum questions** (or \$0 API fee against an internal model server). Processes **strictly public** forum & TechDocs pages—zero internal Zebra data or SPRs. |
| **How does it prevent hallucinated doc bugs?** | Pulls the exact matching version of TechDocs, verifies every quote character-for-character, and runs an independent second check for existing answers | Protects clear pages from unnecessary edits, holds back pages with version-banner mismatches, and asks for missing runtime/log details instead of guessing. |
| **What maintenance is required?** | Plain browser-standard JavaScript with **zero third-party runtime packages**; exports Excel (`.xlsx`), CSV, and Markdown directly | **Near-zero routine upkeep** (only needs a page-layout update if Zebra redesigns site HTML). Can be loaded locally as an unpacked Chrome folder today while Chrome Web Store review is pending. |

---

## 6. Optional Engineering Appendix: Future Self-Hosted Model Path (Only If Expanding to Internal Private Tickets)

If Zebra's engineering team ever decides in a future phase to run this workflow on **internal confidential support tickets or unreleased documentation** where cloud APIs are not permitted:
1. **Use an Internal Self-Hosted Model Endpoint:** Point the extension's custom HTTPS endpoint setting to an internal vLLM server running an open-weights model (such as quantized 27B–35B Qwen) inside Zebra's network so zero text leaves Zebra.
2. **Never Bake Versioned Docs Into Model Weights:** Zebra updates `DataWedge`, `StageNow`, `MX`, and `Enterprise Browser` continuously. Fine-tuning (e.g., lightweight LoRA on unquantized base weights followed by post-training quantization) should **only** be used to enforce JSON citation formatting and Zebra terminology—never to memorize documentation facts. Live retrieval of the exact matching TechDocs version and independent quote verification must remain mandatory.
