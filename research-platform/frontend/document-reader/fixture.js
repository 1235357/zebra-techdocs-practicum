/* Exact published revised sections, not the restricted internal dataset. */
(function(root){
const pages=[
  {
    "id": "notify",
    "title": "Notify",
    "caseId": "ZF-d19627eb162c4aee",
    "version": "13.0",
    "heading": "Choose the notification target before running the sample",
    "paragraphs": [
      "NOTIFY addresses a connected, supported Bluetooth scanner. DEVICE_IDENTIFIER selects that scanner, not the Android host. For this 13.0 page, use the listed identifier for the actual DS3678, RS5100, RS6000, or RS6100 and check its connection state.",
      "For an application-generated tone on the host, evaluate Android audio APIs separately. ToneGenerator documents TONE_PROP_BEEP, startTone(), and release(); check routing, volume, and resource lifetime on the target device. This is not a tested TC21 implementation.",
      "Request and correlate results. Keep DEVICE_NOT_CONNECTED distinct from DEVICE_NOT_SUPPORTED, and check DATAWEDGE_DISABLED and PARAMETER_INVALID. Use distinguishable COMMAND_IDENTIFIER values for multiple requests and include a result receiver. Silence alone does not prove that the host model is unsupported."
    ],
    "code": [
      "i.putExtra(\"SEND_RESULT\", \"LAST_RESULT\");",
      "i.putExtra(\"COMMAND_IDENTIFIER\", \"notify_example_1\");",
      "this.sendBroadcast(i);"
    ],
    "location": "Before the supported-scanner table, add result-request extras immediately before sendBroadcast in Example Code.",
    "originals": [
      {
        "text": "connected Bluetooth scanner with RSM (Remote Scanner Management).",
        "title": "DataWedge 13.0 Notify",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/notify/#notify",
        "location": "13.0 \u00b7 NOTIFY description: notification target"
      },
      {
        "text": "SEND_RESULT",
        "title": "DataWedge 13.0 Notify",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/notify/",
        "location": "13.0 \u00b7 Result Codes and Example Code"
      },
      {
        "text": "Supported values: NONE, LAST_RESULT, COMPLETE_RESULT",
        "title": "DataWedge 13.0 Result Information",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/resultinfo/",
        "location": "13.0 \u00b7 SEND_RESULT parameters: version-dependent modes"
      }
    ],
    "questions": [
      "A developer asks whether the Notify API works on TC21, reports an unsuccessful attempt with the sample linked from the DataWedge latest Notify page, and asks how to generate beeps programmatically on the device if that API is not supported.",
      "The original question was checked against the supplied archive dated 26 October 2026. Public-thread text retrieved through the web source also contains the later discussion summarized separately below. That retrieval does not establish a fresh HTTP capture or the historical state of the linked latest documentation."
    ],
    "limits": "The initial question did not state an installed version; the later forum reply reports 8.2.60. The proposed edit targets the current versioned 13.0 documentation, not an exact reconstruction of that earlier environment. The forum outcome does not verify these proposed sample lines, a particular audio route, or a working TC21 implementation. Independent device execution and reader evaluation remain outstanding.",
    "official": "https://techdocs.zebra.com/datawedge/13-0/guide/api/notify/#notify",
    "forum": "https://developer.zebra.com/content/notify-api-and-tc21"
  },
  {
    "id": "import-config",
    "title": "Import Config",
    "caseId": "ZF-9654d98532d21b1d",
    "version": "13.0",
    "heading": "Check receiver access and capture the import result",
    "paragraphs": [
      "Verify that DataWedge can read the selected location. Android 11 restricts access to other apps' dedicated external directories; review the actual receiver and deployment environment before reusing a caller-side path. Adding storage permissions alone does not establish access.",
      "Record the Android build, app target SDK, installed DataWedge version, FOLDER_PATH, and FILE_LIST. Correlate the request with COMMAND_IDENTIFIER and inspect every import RESULT_INFO bundle, including RESULT_CODE and RESULT_CODE_INFO. Distinguish unreadable files from invalid paths, names, or configuration files.",
      "For this 13.0 example, use LAST_RESULT to match the versioned result guide. Keep the existing import receiver and its array-of-bundles handling. Before testing, select the intended files: a datawedge.db import replaces settings and profiles, while a same-name profile import modifies that profile."
    ],
    "code": [
      "i.putExtra(\"SEND_RESULT\", \"LAST_RESULT\");"
    ],
    "location": "Immediately after the getExternalFilesDirs recommendation, adjust SEND_RESULT in Example Code.",
    "originals": [
      {
        "text": "getExternalFilesDirs",
        "title": "DataWedge 13.0 Import Config",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/importconfig/#mainbundle",
        "location": "13.0 \u00b7 Main Bundle: external-storage recommendation"
      },
      {
        "text": "CANNOT_READ_FILE \u2013 DataWedge was unable to read the specified database file",
        "title": "DataWedge 13.0 Import Config",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/importconfig/#resultbundle",
        "location": "13.0 \u00b7 Result Bundle: import failure codes"
      },
      {
        "text": "Supported values: NONE, LAST_RESULT, COMPLETE_RESULT",
        "title": "DataWedge 13.0 Result Information",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/resultinfo/",
        "location": "13.0 \u00b7 Function Prototype and SEND_RESULT parameters"
      }
    ],
    "questions": [
      "A developer copies a DataWedge profile from an Android application resource to the directory returned by getExternalFilesDir(null), passes that path and the profile filename to IMPORT_CONFIG, and reports that no profile appears in DataWedge and no error is shown in its logging. The developer reports that requesting storage and media permissions did not change the outcome and asks what is missing from the import attempt.",
      "The original question was checked against the supplied archive dated 26 October 2026. A current request to its forum URL returned 403; this review did not retrieve a live forum page. The archived code needs formatting review. The actual path returned by the application is not established."
    ],
    "limits": "This is a documentation-consistency proposal, not a reproduced error or confirmed storage diagnosis. No alternative directory, broad permission grant, or universal workaround is prescribed. Confirm a valid exported profile, its filename, actual receiver access, and any app-association conflict, then test only in an authorized matching environment. The original installed versions and historical latest documentation remain unknown.",
    "official": "https://techdocs.zebra.com/datawedge/13-0/guide/api/importconfig/#mainbundle",
    "forum": "https://developer.zebra.com/content/import-datawedge-profile-intent"
  },
  {
    "id": "set-config",
    "title": "SET_CONFIG",
    "caseId": "ZF-152088f63120d0f2",
    "version": "13.0",
    "heading": "Checking a migrated application's configuration",
    "paragraphs": [
      "CONFIG_MODE and RESET_CONFIG control different layers. With CONFIG_MODE=UPDATE, the profile named by PROFILE_NAME must already exist, and only specified settings are updated. For the configured plug-in, RESET_CONFIG=true resets its settings before applying the supplied values; RESET_CONFIG=false merges the supplied values with its existing configuration. Do not assume omitted plug-in values survive a reset.",
      "For INTENT output, check the effective enablement, action, category, delivery and component restrictions. Request and correlate configuration results using SEND_RESULT and COMMAND_IDENTIFIER.",
      "Keep configuration results separate from scan callbacks. If scan delivery remains absent, record the installed versions, effective settings and native receiver-registration evidence before attributing the behavior to a library or a DataWedge release."
    ],
    "code": [],
    "location": "After the RESET_CONFIG True/False definitions, before PLUGIN_NAME.",
    "originals": [
      {
        "text": "Applies to the Profile",
        "title": "SET_CONFIG",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/setconfig/#mainbundle",
        "location": "DataWedge 13.0 \u00b7 MAIN BUNDLE, CONFIG_MODE; PLUGIN_CONFIG BUNDLE, RESET_CONFIG"
      },
      {
        "text": "The parameters of these features can be configured through the UI",
        "title": "Intent Output",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/output/intent/#intentoutputsetup",
        "location": "DataWedge 13.0 \u00b7 Intent Output Setup, sentence linking UI configuration to SET_CONFIG"
      },
      {
        "text": "DataWedge 6.4 - API introduced",
        "title": "SET_CONFIG version history",
        "url": "https://techdocs.zebra.com/datawedge/8-2/guide/api/setconfig/#versionhistory",
        "location": "DataWedge 8.2 \u00b7 Version History"
      }
    ],
    "questions": [
      "A TC21 React Native application reportedly receives scans on an older unit using DataWedge 8.2.60, but not on newly acquired units described as using DataWedge 13+. The author reports trying both imported and programmatically generated profiles. This is an archived compatibility question, not a reproduced regression.",
      "The archived configuration example sets CONFIG_MODE=UPDATE in the main bundle and RESET_CONFIG=true in its INTENT plug-in bundle. It specifies output enablement, a custom action and broadcast delivery, but no intent_category. This does not establish the resulting category or the cause of the missing callback. A later author reply reports that the suggested checks had not resolved the issue.",
      "The official pages were retrieved on 11 November 2026. DataWedge 13.0 and 8.2 are documentation branches, not verified installed versions. The report's 13+ does not identify an exact patch; the 8.2 guide is not patch-specific 8.2.60 evidence. Android version, target SDK, exact library build and effective profile are unknown. Another participant's Android 13/API 33 report is a separate case."
    ],
    "limits": "The current original forum request returned HTTP 403. Only the user's pre-existing 26 October archive was inspected for the question and replies. No retry or alternate network mirror was used. Current replies and any later resolution remain unknown.",
    "official": "https://techdocs.zebra.com/datawedge/13-0/guide/api/setconfig/#plugin_configbundle",
    "forum": "https://developer.zebra.com/content/problem-receiving-broadcast-intent-tc21-and-datawedge-13"
  },
  {
    "id": "ehs-lifecycle",
    "breadcrumb": "Enterprise Home Screen / 2.8 / Settings",
    "title": "Enterprise Home Screen configuration",
    "caseId": "EHS-CONFIG-INTENT-LIFECYCLE",
    "version": "2.8",
    "heading": "Choose the EHS outcome and verify each stage",
    "paragraphs": [
      "Use the settings and deployment procedure for the versions actually installed. Keep four observations separate: what User Mode shows, which kiosk app is selected, when a changed configuration is applied, and what starts after a device reboot.",
      "Choose the intended result: For a User Mode web link, locate its complete <link> element within <applications>. Review the entry you intend to remove, preserve the other entries, and use the matching release's configuration-deployment procedure. This changes the displayed link; browser installation and device startup need separate checks.",
      "Check both parts of kiosk configuration: For a locked-down single app, check the target under <kiosk> and the separate <kiosk_mode_enabled> setting. Match the package and any required activity to the installed app. In the EHS 2.8 reference, the enabled kiosk setting launches that selected app after EHS starts. An app listed for User Mode visibility does not by itself establish this startup configuration.",
      "Identify the configuration that reaches the device: Record the installed EHS, EB and Android versions and identify the active configuration files before editing. For an EB integration, verify both enterprisehomescreen.xml and config.xml, using locations documented for the installed releases. A path shown in a different release is a comparison point, not evidence that an existing deployment is wrong. Use only an approved administration and deployment route.",
      "Separate delivery from configuration application: Record when the edited file is delivered and when EHS applies it. The EHS 2.8 settings page distinguishes a running EHS instance from one in the background: the former applies a pushed configuration immediately, while the latter applies it on its next return to the foreground. Check the timing contract for the installed release rather than assuming that delivery or a reboot proves application.",
      "Verify startup as a separate deployment stage: Before testing managed startup, establish that EB can run with the intended configuration. The EB 1.8 deployment procedure separately includes both configuration files, launching EB and EHS, assigning EHS as the Android default launcher, arranging EHS startup, and restarting the device. Inspect the effective management policy and observe EHS startup and the selected kiosk app launch separately. A successful enrollment launch or a launcher-chooser selection alone leaves the rest of that sequence unverified.",
      "Keep platform conditions and missing evidence explicit: Apply a platform-specific note only after matching its Android version and symptom. The EB 1.8 KitKat startup note concerns Android 4.4 and a particular waiting prompt; it is not a general remedy for every failed launch. If XML structure, versions or policy evidence is missing, request a sanitized copy through an approved route and leave the diagnosis open. Preserve the existing security and recovery policy while investigating."
    ],
    "code": [],
    "location": "Immediately after the second Link Removal list item and its closing list, before the next section.",
    "originals": [],
    "questions": [
      "How can the default web link be removed from Enterprise Home Screen when holding its icon opens a browser-install prompt?",
      "On an MC92N0 running Android managed through SOTI MobiControl, why does Enterprise Browser open the intended home page after enrollment but fail to launch after a reboot when Enterprise Home Screen is selected as the persistent launcher? Could the unregistered demo state or an omitted configuration explain the difference?"
    ],
    "questionLinks": [
      {
        "id": "ZF-00924fd080651624",
        "url": "https://developer.zebra.com/thread/32937"
      },
      {
        "id": "ZF-fbf5a630bfcb9f4f",
        "url": "https://developer.zebra.com/thread/34664"
      }
    ],
    "forum": "https://developer.zebra.com/thread/32937",
    "official": "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
    "evidence": "/documentation-proposals/ehs-lifecycle/",
    "limits": "Proposed editorial wording, not an official edit. EHS 2.8 and Enterprise Browser 1.8 are reference versions, not verified installed versions. Device, model, and reader tests: NOT_RUN. Original excerpts are not reproduced in this entry; consult the official source and evidence link."
  },
  {
    "id": "notify-latest",
    "title": "Notify \u00b7 Complete archived page",
    "caseId": "ZF-d19627eb162c4aee",
    "version": "latest snapshot",
    "heading": "Complete archived Notify article with proposed additions",
    "paragraphs": [],
    "code": [],
    "location": "Complete archived article; insertions before the scanner table and Example Code; replacement of the final cross-reference sentence in Result Codes.",
    "originals": [],
    "questions": [
      "A developer asks whether the Notify API works on TC21, reports an unsuccessful attempt with the sample linked from the DataWedge latest Notify page, and asks how to generate beeps programmatically on the device if that API is not supported.",
      "The original question was checked against the supplied archive dated 26 October 2026. Public-thread text retrieved through the web source also contains the later discussion summarized separately below. That retrieval does not establish a fresh HTTP capture or the historical state of the linked latest documentation."
    ],
    "limits": "This full article is from the public archive snapshot, whose navigation identifies 15.0; latest is a moving URL, not proof of a frozen official release. Original vibration requirements and all code are unchanged. Two proposed explanatory insertions and one explicitly marked cross-reference replacement. No official approval or device testing is claimed. No 13.0 code patch is applied.",
    "official": "https://techdocs.zebra.com/datawedge/latest/guide/api/notify/",
    "forum": "https://developer.zebra.com/content/notify-api-and-tc21",
    "breadcrumb": "DataWedge / archived latest (15.0 navigation) / API",
    "fullTemplate": "notify-latest",
    "archive": "https://github.com/1235357/zebra-public-site-archive/blob/3c7a0507231252772cfe707fe8fb4941ca968565/Zebra_TechDocs_Backup_2026-10-26/raw/96df3f0221c62bfd39c9e1e3.html",
    "sections": [
      "notify",
      "comment-n1",
      "functionprototype",
      "parameters",
      "resultcodes",
      "comment-n3",
      "comment-n2",
      "examplecode",
      "revision-evidence"
    ],
    "fullScope": "Complete archived article with two marked insertions and one marked cross-reference replacement. Numbered annotations explain each edit and link its forum basis. All original code is unchanged."
  },
  {
    "id": "import-latest",
    "title": "Import Config \u00b7 Complete archived page",
    "caseId": "ZF-9654d98532d21b1d",
    "version": "latest snapshot",
    "heading": "Complete archived Import Config article with proposed additions",
    "paragraphs": [],
    "code": [],
    "location": "Complete archived article; additions before Result Bundle and Example Code.",
    "originals": [],
    "questions": [
      "A developer copies a DataWedge profile from an Android application resource to the directory returned by getExternalFilesDir(null), passes that path and the profile filename to IMPORT_CONFIG, and reports that no profile appears in DataWedge and no error is shown in its logging. The developer reports that requesting storage and media permissions did not change the outcome and asks what is missing from the import attempt.",
      "The original question was checked against the supplied archive dated 26 October 2026. A current request to its forum URL returned 403; this review did not retrieve a live forum page. The archived code needs formatting review. The actual path returned by the application is not established."
    ],
    "limits": "This full article is from the public latest archive snapshot; navigation identifies15.0, not a frozen official release. All four code blocks including SEND_RESULT true and the complete receiver are unchanged. Relative official links are resolved against the archived source URL. Two proposed explanatory additions only; no13.0 LAST_RESULT patch, official approval or device testing is claimed.",
    "official": "https://techdocs.zebra.com/datawedge/latest/guide/api/importconfig/",
    "forum": "https://developer.zebra.com/content/import-datawedge-profile-intent",
    "breadcrumb": "DataWedge / archived latest (15.0 navigation) / API",
    "fullTemplate": "import-latest",
    "archive": "https://github.com/1235357/zebra-public-site-archive/blob/3c7a0507231252772cfe707fe8fb4941ca968565/Zebra_TechDocs_Backup_2026-10-26/raw/a3a46da6958da4858c08205d.html",
    "sections": [
      "import_config",
      "intentbehavior",
      "functionprototype",
      "parameters",
      "mainbundle",
      "comment-i1",
      "resultbundle",
      "comment-i2",
      "examplecode",
      "importfilesusingthepathsdcardconfigfolder",
      "receiveresultsoftheimport",
      "revision-evidence"
    ],
    "fullScope": "Complete archived article with two marked insertions; no original text deleted. Numbered annotations explain each edit and link its forum basis. All original code is unchanged."
  }
];
if(typeof module === "object" && module.exports) module.exports=pages; else root.PUBLIC_REVISED_DOCUMENTS=pages;
})(typeof window !== "undefined" ? window : globalThis);
