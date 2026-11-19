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
    "limits": "Archived latest article with 15.0 navigation; explicit 15.0 Notify and result-code references checked 13 November 2026. Revised sample adds two result-request extras, not a complete receiver implementation or verified device repair. Original comparison preserved. No runtime, device, reader, or Zebra approval is claimed.",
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
      "revision-evidence",
      "comment-n4"
    ],
    "fullScope": "Complete archived article with explanatory insertions, a marked cross-reference replacement, and two added sample lines [N4]. Original comparison preserves all original code.",
    "evidenceLabel": "Read the earlier 13.0 analysis; N4 uses explicit 15.0 references"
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
    "limits": "Archived latest article with 15.0 navigation, not a frozen official release. Two explanatory insertions and one proposed SEND_RESULT value replacement. The original comparison, other code, and import-specific receiver are preserved. Current 15.0 reference text checked on 13 November 2026. No runtime, device, reader, or Zebra approval is claimed.",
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
      "revision-evidence",
      "comment-i3"
    ],
    "fullScope": "Complete archived article with two insertions and one marked result-mode replacement [I3]. Each change has an explanation and source links. The original comparison retains the original code.",
    "evidenceLabel": "Read the earlier 13.0 analysis; I3 explains its 15.0 disposition"
  },
  {
    "id": "oeminfo-complete",
    "title": "OEMinfo Consuming Data \u00b7 Complete page",
    "caseId": "ZF-2197faef96fad785",
    "version": "9.0.1.894 documentation",
    "breadcrumb": "OEMinfo / 9.0.1.894 documentation / Consuming Data",
    "heading": "Check each service URI through configuration and reading",
    "paragraphs": [],
    "code": [],
    "originals": [],
    "questions": [
      "A poster reports a TC21 running Android 10/API 29 on which serial retrieval works but Wi-Fi MAC retrieval does not return a value. The posted code submits separate AccessMgr profiles for the build_serial and wifi_mac service URIs and then calls a retrieval helper. Why is Wi-Fi MAC not returned?",
      "Original question container in a pinned public archive. Reported outcomes are not independent device observations. The two endpoints belong to one forum case and one editorial revision.",
      "The posted sample already submits separate grants for both URIs. Its retrieval helper and installed OEMinfo version are not established; do not infer a missing grant or verified repair."
    ],
    "forum": "https://developer.zebra.com/content/tc21-android-10-oeminfo-can-return-serialbuild-cant-wifimac",
    "official": "https://techdocs.zebra.com/oeminfo/consume/",
    "evidence": "/documentation-proposals/device-readiness/",
    "evidenceLabel": "Read the published OEMinfo question and diagnostic proposal",
    "fullTemplate": "oeminfo-complete",
    "archive": "https://github.com/1235357/zebra-public-site-archive/blob/3c7a0507231252772cfe707fe8fb4941ca968565/Zebra_TechDocs_Backup_2026-10-26/raw/b621fd1ea9be169a3e25189a.html",
    "sourceLabel": "Source: public archive 3c7a050; header OEMinfo 9.0.1.894. Two illustrations retrieved from current official URLs, not archived image bytes. ",
    "fullScope": "Complete archived article with marked insertion O1 (TC21 URI diagnostics) and marked replacement O2 (TC20 Caller Signature). Original code examples retained. Reconstructed site shell; not an official edit.",
    "location": "After the four authorization-configuration bullets and before Also See. No permissions or original sample code changed.",
    "limits": "OEMinfo 9.0.1.894 is the documentation version, not the poster\u2019s installed version. The reported TC21 Android 10 context, missing retrieval helper, and unknown installed inventory remain separate. No automatic grant, broader access, real serial/MAC disclosure, or verified device fix. Official images are current retrievals; layout is reconstructed.",
    "sections": [
      "overview",
      "consumingoeminfodata",
      "toacquirereadpermission",
      "contenturis",
      "authorizationmechanism",
      "authorizationrequired",
      "tograntaccessusingaccessmanagerandstagenow",
      "comment-o1",
      "alsosee",
      "targetingandroid11",
      "grantvisibility",
      "samplecode",
      "acquiredevicedata",
      "aboutthesample",
      "callbacks",
      "dataacquisitionapis",
      "acquireosupdateinfo",
      "uri",
      "apis",
      "acquireperipheralbatteryinfo",
      "uri-1",
      "api",
      "properties",
      "supportedbluetoothscanners",
      "supportedbluetoothheadsets",
      "acquireperipheraldeviceinfo",
      "uri-2",
      "api-1",
      "properties-1",
      "supportedbluetoothscanners-1",
      "supportedcordedscanners",
      "acquiresecureinfo",
      "uri-3",
      "apis-1",
      "acquiresoftwareinfo",
      "uri-4",
      "apis-2",
      "acquirewaninfo",
      "uri-5",
      "apis-3",
      "uri-6",
      "apis-4",
      "notes",
      "alsosee-1",
      "androiddeveloperdocs",
      "articlesbyzebraengineers",
      "revision-evidence",
      "caller-signature-not-device-serial",
      "comment-o2"
    ]
  },
  {
    "id": "oeminfo-tc-review",
    "title": "OEMinfo Consuming Data \u00b7 Complete page",
    "caseId": "ZF-5197f094a8e9da62",
    "version": "9.0.1.894 documentation",
    "breadcrumb": "OEMinfo / 9.0.1.894 documentation / Consuming Data",
    "heading": "Distinguish Caller Signature from the device serial",
    "paragraphs": [],
    "code": [],
    "originals": [],
    "questions": [
      "A TC20 developer reports a certificate-like value where a serial was expected. It is unknown which step produced that value."
    ],
    "forum": "https://developer.zebra.com/content/serial-number-tc20",
    "official": "https://techdocs.zebra.com/oeminfo/consume/#tograntaccessusingaccessmanagerandstagenow",
    "evidence": "/#doc=oeminfo-tc-review&section=comment-o2",
    "evidenceLabel": "Open annotation O2",
    "fullTemplate": "oeminfo-complete",
    "archive": "https://github.com/1235357/zebra-public-site-archive/blob/3c7a0507231252772cfe707fe8fb4941ca968565/Zebra_TechDocs_Backup_2026-10-26/raw/b621fd1ea9be169a3e25189a.html",
    "sourceLabel": "Source: public archive 3c7a050; header OEMinfo 9.0.1.894. Two illustrations retrieved from current official URLs, not archived image bytes. ",
    "fullScope": "Complete archived article with marked insertion O1 (TC21 URI diagnostics) and marked replacement O2 (TC20 Caller Signature). Original code examples retained. Reconstructed site shell; not an official edit.",
    "location": "Authorization Mechanism \u2192 To grant access using Access Manager and StageNow \u2192 Caller Signature",
    "limits": "Reported TC20 Android 8.1 and MXMF 9.0.4.3. Installed LifeGuard/OEMinfo builds and the value origin are unknown. This does not diagnose or verify an observed device value.",
    "sections": [
      "overview",
      "consumingoeminfodata",
      "toacquirereadpermission",
      "contenturis",
      "authorizationmechanism",
      "authorizationrequired",
      "tograntaccessusingaccessmanagerandstagenow",
      "comment-o1",
      "alsosee",
      "targetingandroid11",
      "grantvisibility",
      "samplecode",
      "acquiredevicedata",
      "aboutthesample",
      "callbacks",
      "dataacquisitionapis",
      "acquireosupdateinfo",
      "uri",
      "apis",
      "acquireperipheralbatteryinfo",
      "uri-1",
      "api",
      "properties",
      "supportedbluetoothscanners",
      "supportedbluetoothheadsets",
      "acquireperipheraldeviceinfo",
      "uri-2",
      "api-1",
      "properties-1",
      "supportedbluetoothscanners-1",
      "supportedcordedscanners",
      "acquiresecureinfo",
      "uri-3",
      "apis-1",
      "acquiresoftwareinfo",
      "uri-4",
      "apis-2",
      "acquirewaninfo",
      "uri-5",
      "apis-3",
      "uri-6",
      "apis-4",
      "notes",
      "alsosee-1",
      "androiddeveloperdocs",
      "articlesbyzebraengineers",
      "revision-evidence",
      "caller-signature-not-device-serial",
      "comment-o2"
    ]
  }
];
if(typeof module === "object" && module.exports) module.exports=pages; else root.PUBLIC_REVISED_DOCUMENTS=pages;
})(typeof window !== "undefined" ? window : globalThis);
