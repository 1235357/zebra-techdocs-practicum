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
        "location": "13.0 · NOTIFY description: notification target"
      },
      {
        "text": "SEND_RESULT",
        "title": "DataWedge 13.0 Notify",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/notify/",
        "location": "13.0 · Result Codes and Example Code"
      },
      {
        "text": "Supported values: NONE, LAST_RESULT, COMPLETE_RESULT",
        "title": "DataWedge 13.0 Result Information",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/resultinfo/",
        "location": "13.0 · SEND_RESULT parameters: version-dependent modes"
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
        "location": "13.0 · Main Bundle: external-storage recommendation"
      },
      {
        "text": "CANNOT_READ_FILE – DataWedge was unable to read the specified database file",
        "title": "DataWedge 13.0 Import Config",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/importconfig/#resultbundle",
        "location": "13.0 · Result Bundle: import failure codes"
      },
      {
        "text": "Supported values: NONE, LAST_RESULT, COMPLETE_RESULT",
        "title": "DataWedge 13.0 Result Information",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/api/resultinfo/",
        "location": "13.0 · Function Prototype and SEND_RESULT parameters"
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
        "location": "DataWedge 13.0 · MAIN BUNDLE, CONFIG_MODE; PLUGIN_CONFIG BUNDLE, RESET_CONFIG"
      },
      {
        "text": "The parameters of these features can be configured through the UI",
        "title": "Intent Output",
        "url": "https://techdocs.zebra.com/datawedge/13-0/guide/output/intent/#intentoutputsetup",
        "location": "DataWedge 13.0 · Intent Output Setup, sentence linking UI configuration to SET_CONFIG"
      },
      {
        "text": "DataWedge 6.4 - API introduced",
        "title": "SET_CONFIG version history",
        "url": "https://techdocs.zebra.com/datawedge/8-2/guide/api/setconfig/#versionhistory",
        "location": "DataWedge 8.2 · Version History"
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
  }
];
if(typeof module === "object" && module.exports) module.exports=pages; else root.PUBLIC_REVISED_DOCUMENTS=pages;
})(typeof window !== "undefined" ? window : globalThis);
