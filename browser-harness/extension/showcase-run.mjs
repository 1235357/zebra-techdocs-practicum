// Built-in verified 6-case Zebra TechDocs sample study for Zebra TechDocs Assistant v0.60.0.
// Pure ES module: zero DOM, zero Canvas, zero window globals, zero browser storage writes.

import {
  DOMAIN_SKILL_CATALOG_VERSION,
  mapNormalizedQuoteToRawOffsets,
  synthesizeCrossCasePatterns,
} from './domain-skills.mjs';
import { STAGE_ORDER } from './harness-run-store.mjs';

export const BUILTIN_SHOWCASE_RUN_ID = 'showcase-zebra-verified-6case';
export const BUILTIN_SHOWCASE_LABEL = 'Sample Study · 6 Verified Zebra Examples';

const SHOWCASE_TIMESTAMP = '2026-12-23T00:00:00.000Z';

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj)) deepFreeze(value);
  }
  return obj;
}

function buildCitation(evidence, quote) {
  const offset = mapNormalizedQuoteToRawOffsets(evidence.facts, quote);
  if (!offset.matched) {
    throw new Error(`Showcase quote mismatch on ${evidence.id} (${evidence.url})`);
  }
  return {
    evidenceId: evidence.id,
    url: evidence.url,
    sourceScope: evidence.sourceScope,
    quote,
    factsRawStart: offset.rawStart,
    factsRawEnd: offset.rawEnd,
    valid: true,
  };
}

const STAGE_SUMMARIES = Object.freeze({
  PLANNER: 'Prepared 6 exact-version Zebra TechDocs examples for offline exploration.',
  COLLECTOR: 'Loaded verified public questions and archived official guide excerpts.',
  TECHDOCS_SCOUT: 'Skipped live web lookups; 5 exact-version guides included from local archive.',
  RETRIEVER: 'Matched each question strictly to its documented product version.',
  ANALYST: 'Drafted cautious replies and before-versus-after wording notes for review.',
  GOLDFISH_REVIEWER: 'Independently checked each quote and version boundary against source text.',
  QUALITY_GATE: 'Confirmed all 18 quoted passages match verbatim and held unconfirmed versions.',
  PATTERN_ANALYST: 'Grouped 2 recurring writing rules across multiple Zebra products.',
  WRITER: 'Built the plain-English summary, ready replies, and suggested wording comparisons.',
});

const rawStages = Object.fromEntries(
  STAGE_ORDER.map((stageName) => [
    stageName,
    {
      status: 'COMPLETED',
      startedAt: SHOWCASE_TIMESTAMP,
      completedAt: SHOWCASE_TIMESTAMP,
      summary: STAGE_SUMMARIES[stageName] || 'Completed verification step.',
    },
  ])
);

const case1E1 = {
  id: 'E1',
  url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/#target-uri',
  product: 'stagenow',
  sourceEdition: '5.4',
  sectionHeading: 'Target URI',
  sourceScope: 'EXACT_EDITION_CANDIDATE',
  facts:
    'Target URI Used to enter the location (URI) of the file to copy from the device to a remote server. Parm value input rules: String containing the URI of the source file Status: In devices running Android 13 and later, this feature can be accessed through StageNow and compatible EMM systems, or using Android system APIs. Shown if: File Action is "Upload File(s)"',
};

const case1E2 = {
  id: 'E2',
  url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/#source-path-and-file-spec',
  product: 'stagenow',
  sourceEdition: '5.4',
  sectionHeading: 'Source Path and File Spec',
  sourceScope: 'EXACT_EDITION_CANDIDATE',
  facts:
    'Source Path and File Spec Used to enter the path and name of an on-device file to be uploaded to a remote system. Parm value input rules: String from 1–255 characters Supports wildcard (*) character for specifying file(s)',
};

const case2E1 = {
  id: 'E1',
  url: 'https://techdocs.zebra.com/datawedge/15-0/guide/output/intent/#intentoutputsetup',
  product: 'datawedge',
  sourceEdition: '15.0',
  sectionHeading: 'Intent Output Setup',
  sourceScope: 'EXACT_EDITION_CANDIDATE',
  facts:
    'Once these values are known, DataWedge Intent Output must be set to match. For scanning applications that output directly to an activity, the activity must be designated as "singleTop" in the app\'s AndroidManifest.xml file. Intent delivery - used to select one of four delivery methods for intent-based data: Broadcast Intent - Receiver foreground flag Intent.FLAG_RECEIVER_FOREGROUND can be set giving the broadcast recipient permission to run at foreground priority with a shorter timeout interval. Zebra recommends using this flag only if delays are seen in delivery of intents immediately following device boot-up.',
};

const case3E1 = {
  id: 'E1',
  url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval',
  product: 'ehs',
  sourceEdition: '2.8',
  sectionHeading: 'Link Removal',
  sourceScope: 'FAMILY_EDITION_UNVERIFIED',
  facts:
    'Link Removal To remove a web link from the User Mode screen: Delete the entire tag (which begins with "<link label=" and ends with "/>" as shown above) from the <applications> node of the enterprisehomescreen.xml file. Redeploy the modified enterprisehomescreen.xml file to the device.',
};

const case4E1 = {
  id: 'E1',
  url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/#returnvalues',
  product: 'datawedge',
  sourceEdition: '15.0',
  sectionHeading: 'Return Values',
  sourceScope: 'EXACT_EDITION_CANDIDATE',
  facts:
    'Return Values EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT" BUNDLE: <mainbundle> (see parameters below)',
};

const case4E2 = {
  id: 'E2',
  url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/#receivetheget_configresult',
  product: 'datawedge',
  sourceEdition: '15.0',
  sectionHeading: 'Receive the GET_CONFIG result',
  sourceScope: 'EXACT_EDITION_CANDIDATE',
  facts:
    'if (extras.containsKey("com.symbol.datawedge.api.RESULT_GET_CONFIG")) { Bundle bundle = intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG");',
};

const case5E1 = {
  id: 'E1',
  url: 'https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/#barcodescanning',
  product: 'enterprise-browser',
  sourceEdition: '3.3',
  sectionHeading: 'Barcode Scanning',
  sourceScope: 'EXACT_EDITION_CANDIDATE',
  facts:
    'Enable – enables the dedicated scanner button on the device. Press the hardware scan trigger and point it at a barcode, the decode information will be presented. Disable – disable the active barcode scanner. Start – activates the scanner in "soft trigger" mode. Scanner remains active until a barcode is decoded or a timeout occurs. This button is active only after tapping the Enable button. Stop – disables the soft trigger mode. To Test the Scanner: After selecting a scanner, click Enable. This will start the chosen scanner on the device. Press start and try scanning the image below',
};

const case6E1 = {
  id: 'E1',
  url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/#soft_scan_trigger',
  product: 'datawedge',
  sourceEdition: '15.0',
  sectionHeading: 'SOFT_SCAN_TRIGGER',
  sourceScope: 'EXACT_EDITION_CANDIDATE',
  facts:
    'Soft scan trigger commands might be ignored if the scanner is busy at the time a command is executed. Zebra recommends using the SCANNER_STATUS parameter of the NOTIFICATION API to signal that the scanner is ready.',
};

const case6E2 = {
  id: 'E2',
  url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/#resultcodes',
  product: 'datawedge',
  sourceEdition: '15.0',
  sectionHeading: 'Result Codes',
  sourceScope: 'EXACT_EDITION_CANDIDATE',
  facts:
    'Result Codes DataWedge returns the following error codes if the app includes the intent extras SEND_RESULT and COMMAND_IDENTIFIER to enable the app to get results using the DataWedge result intent mechanism. See Example, below. DATAWEDGE_DISABLED - FAILURE INPUT_NOT_ENABLED - FAILURE PARAMETER_INVALID - FAILURE PROFILE_DISABLED - FAILURE',
};

const rawCaseLedger = [
  {
    id: 'SHOW-SN-FILEMGR',
    title: 'StageNow 5.4 File Manager Target URI Input Rule',
    product: 'stagenow',
    reportedProduct: 'StageNow',
    edition: 'StageNow 5.4',
    forum_url: 'urn:zebra-adhoc:ADHOC-show-sn-filemgr',
    questionSha256: '21c0b4993be53d0e98b363f3d99598a596cb6b7fcbb45e24110287987fcd82b7',
    questionText:
      'In StageNow 5.4 File Manager (Upload File(s)), the Target URI description says it copies a file from the device to a remote server, but its input rule says "String containing the URI of the source file". Which URI belongs in Target URI?',
    hasExactEditionEvidence: true,
    answerability: 'PARTIAL',
    humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
    finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
    cautiousAnswer:
      'Use Source Path and File Spec for the on-device file you want to upload. Target URI describes the remote destination location for copying from the device to a remote server, though its input rule currently says "source file" — confirm the exact remote destination URI format with engineering before rolling out StageNow 5.4 profiles.',
    missingContext:
      'Engineering confirmation of the remote destination URI format accepted by Target URI in StageNow 5.4 Upload File(s).',
    gateReason:
      'Independently verified against official StageNow 5.4 File Manager wording: destination description and input rule disagree.',
    evidence: [case1E1, case1E2],
    verifiedClaims: [
      {
        id: 'C1',
        text: 'Target URI describes where to copy a file from the device to a remote server.',
        citations: [
          buildCitation(
            case1E1,
            'Used to enter the location (URI) of the file to copy from the device to a remote server.'
          ),
        ],
      },
      {
        id: 'C2',
        text: 'Target URI currently states its input rule is the URI of the source file.',
        citations: [
          buildCitation(case1E1, 'String containing the URI of the source file'),
        ],
      },
      {
        id: 'C3',
        text: 'Source Path and File Spec specifies the on-device file to be uploaded.',
        citations: [
          buildCitation(
            case1E2,
            'Used to enter the path and name of an on-device file to be uploaded to a remote system.'
          ),
        ],
      },
    ],
    proposedRevisionDraft: {
      targetUrl: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/#target-uri',
      sectionHeading: 'Target URI',
      originalExcerpt: 'String containing the URI of the source file',
      proposedWording:
        '[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION] String containing the destination URI on the remote server (contrast with Source Path and File Spec, which names the on-device file to upload).',
      engineeringVerificationQuestion:
        'Confirm the expected remote destination URI format for Target URI on StageNow 5.4.',
    },
  },
  {
    id: 'SHOW-DW-INTENT15',
    title: 'DataWedge 15.0 Intent Output Delivery & SingleTop Setup',
    product: 'datawedge',
    reportedProduct: 'DataWedge',
    edition: 'DataWedge 15.0',
    forum_url: 'urn:zebra-adhoc:ADHOC-show-dw-intent15',
    questionSha256: '2985c654761d12a5ca919e1037e1061c17fdd09dbcde6c2fc899a87b7ae4835e',
    questionText:
      'In DataWedge 15.0, how should I configure Intent Output to deliver scanned barcode data safely via Broadcast Intent or to an Android activity without spawning duplicate activity instances?',
    hasExactEditionEvidence: true,
    answerability: 'COMPLETE',
    humanFindApply: 'DIRECT_AND_COMPLETE',
    finalDisposition: 'NO_CHANGE_CANDIDATE',
    primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
    cautiousAnswer:
      'Match DataWedge Intent Output action and category values to your app manifest, choose Broadcast Intent under Intent delivery (setting Intent.FLAG_RECEIVER_FOREGROUND only if delays appear right after boot), and mark the target activity "singleTop" in AndroidManifest.xml when delivering directly to an activity.',
    missingContext: 'None for the documented DataWedge 15.0 Intent Output setup steps.',
    gateReason:
      'Independently verified against official DataWedge 15.0 Intent Output Setup wording; existing documentation is clear and complete.',
    evidence: [case2E1],
    verifiedClaims: [
      {
        id: 'C1',
        text: 'DataWedge Intent Output settings must match the app manifest values.',
        citations: [
          buildCitation(
            case2E1,
            'Once these values are known, DataWedge Intent Output must be set to match.'
          ),
        ],
      },
      {
        id: 'C2',
        text: 'Direct activity delivery requires the "singleTop" setting in AndroidManifest.xml.',
        citations: [
          buildCitation(
            case2E1,
            'the activity must be designated as "singleTop" in the app\'s AndroidManifest.xml file.'
          ),
        ],
      },
      {
        id: 'C3',
        text: 'Intent delivery chooses among four delivery methods.',
        citations: [
          buildCitation(
            case2E1,
            'Intent delivery - used to select one of four delivery methods for intent-based data'
          ),
        ],
      },
      {
        id: 'C4',
        text: 'Broadcast Intent supports Intent.FLAG_RECEIVER_FOREGROUND for foreground priority with a shorter timeout interval.',
        citations: [
          buildCitation(
            case2E1,
            'Broadcast Intent - Receiver foreground flag Intent.FLAG_RECEIVER_FOREGROUND can be set giving the broadcast recipient permission to run at foreground priority with a shorter timeout interval.'
          ),
        ],
      },
    ],
    proposedRevisionDraft: null,
  },
  {
    id: 'SHOW-EHS-LINKREMOVAL',
    title: 'Removing a Default Web Link in Enterprise Home Screen',
    product: 'ehs',
    reportedProduct: 'Enterprise Home Screen',
    edition: 'Enterprise Home Screen (installed version unconfirmed · checked 2.8)',
    forum_url: 'https://developer.zebra.com/thread/32937',
    questionSha256: '2c14347911bf22f8471b20417b7db81eb02173ce271bf18762e84e07c65dec2b',
    questionText:
      'How do I remove a default web link from the Enterprise Home Screen User Mode screen using enterprisehomescreen.xml?',
    hasExactEditionEvidence: false,
    answerability: 'INSUFFICIENT',
    humanFindApply: 'APPLICABILITY_UNCLEAR',
    finalDisposition: 'UNRESOLVED',
    primaryTheme: 'UNRESOLVED_EVIDENCE_GAP',
    cautiousAnswer:
      'Ask the developer to confirm their installed Enterprise Home Screen version before applying configuration steps. If they are running Enterprise Home Screen 2.8, the Link Removal section explains deleting the matching <link label="..."/> tag from <applications> and redeploying enterprisehomescreen.xml.',
    missingContext:
      'Installed Enterprise Home Screen version on the device is not stated in the forum post.',
    gateReason:
      'Held back from direct fix copy because the installed Enterprise Home Screen version is unconfirmed; Enterprise Home Screen 2.8 quote remains available for inspection.',
    evidence: [case3E1],
    verifiedClaims: [
      {
        id: 'C1',
        text: 'In Enterprise Home Screen 2.8, remove the entire <link label= ... /> tag from <applications>.',
        citations: [
          buildCitation(
            case3E1,
            'Delete the entire tag (which begins with "<link label=" and ends with "/>" as shown above) from the <applications> node of the enterprisehomescreen.xml file.'
          ),
        ],
      },
      {
        id: 'C2',
        text: 'Redeploy the modified enterprisehomescreen.xml file to the device.',
        citations: [
          buildCitation(
            case3E1,
            'Redeploy the modified enterprisehomescreen.xml file to the device.'
          ),
        ],
      },
    ],
    proposedRevisionDraft: null,
  },
  {
    id: 'SHOW-DW-GETCONFIG',
    title: 'DataWedge 15.0 Get Config Result Extra Name Conflict',
    product: 'datawedge',
    reportedProduct: 'DataWedge',
    edition: 'DataWedge 15.0',
    forum_url: 'urn:zebra-adhoc:ADHOC-show-dw-getconfig',
    questionSha256: '3ee3f58ac903ff6875fb6218a3d1af6b375a50b0742598ce5c79dce691a61470',
    questionText:
      'In DataWedge 15.0 Get Config, Return Values documents the extra name com.symbol.datawedge.api.GET_CONFIG_RESULT, while the receiver example checks com.symbol.datawedge.api.RESULT_GET_CONFIG. Which extra name should my app read?',
    hasExactEditionEvidence: true,
    answerability: 'PARTIAL',
    humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
    finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
    cautiousAnswer:
      'DataWedge 15.0 Get Config lists two different extra names on the same page: "com.symbol.datawedge.api.GET_CONFIG_RESULT" under Return Values and "com.symbol.datawedge.api.RESULT_GET_CONFIG" in the receiver example. Confirm which extra key DataWedge 15.0 emits at runtime before standardizing your receiver.',
    missingContext:
      'Runtime verification confirming whether DataWedge 15.0 emits GET_CONFIG_RESULT or RESULT_GET_CONFIG.',
    gateReason:
      'Independently verified against official DataWedge 15.0 Get Config wording: Return Values and receiver code sample disagree.',
    evidence: [case4E1, case4E2],
    verifiedClaims: [
      {
        id: 'C1',
        text: 'Return Values names com.symbol.datawedge.api.GET_CONFIG_RESULT.',
        citations: [
          buildCitation(
            case4E1,
            'EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"'
          ),
        ],
      },
      {
        id: 'C2',
        text: 'The receiver code sample reads com.symbol.datawedge.api.RESULT_GET_CONFIG.',
        citations: [
          buildCitation(
            case4E2,
            'intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")'
          ),
        ],
      },
    ],
    proposedRevisionDraft: {
      targetUrl: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/#returnvalues',
      sectionHeading: 'Return Values',
      originalExcerpt: 'EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"',
      proposedWording:
        '[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION] Reconcile the extra name between Return Values and the receiver sample so both sections name the single key emitted by DataWedge 15.0.',
      engineeringVerificationQuestion:
        'Confirm which extra key DataWedge 15.0 emits at runtime: GET_CONFIG_RESULT or RESULT_GET_CONFIG.',
    },
  },
  {
    id: 'SHOW-EB-FEATUREDEMO',
    title: 'Enterprise Browser 3.3 Feature Demo Enable vs Start Behavior',
    product: 'enterprise-browser',
    reportedProduct: 'Enterprise Browser',
    edition: 'Enterprise Browser 3.3',
    forum_url: 'https://developer.zebra.com/content/enterprise-browser-cc600-fails-enable-scanner',
    questionSha256: 'baa0661544cd49e0fbd7df29b85f14fb1f300290dad35faef91fe06f8b55eaac',
    questionText:
      'In Enterprise Browser 3.3 Feature Demo on a CC600 running Android 11, the steps say clicking Enable starts the chosen scanner, yet the controls list says Enable only enables the scanner button and Start activates soft trigger scanning. How do Enable and Start actually behave?',
    hasExactEditionEvidence: true,
    answerability: 'PARTIAL',
    humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
    finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    primaryTheme: 'STATE_TROUBLESHOOTING_VERIFICATION',
    cautiousAnswer:
      'The Barcode Scanning control list says Enable enables the dedicated scanner button and unlocks Start, while Start activates soft trigger scanning. However, the walkthrough step says clicking Enable starts the scanner — verify hardware-trigger versus Start behavior on Enterprise Browser 3.3 separately from CC600 device compatibility.',
    missingContext:
      'Device-level confirmation on CC600 Android 11 separating hardware trigger support from Feature Demo UI wording.',
    gateReason:
      'Independently verified against official Enterprise Browser 3.3 Feature Demo wording: control list and step text disagree.',
    evidence: [case5E1],
    verifiedClaims: [
      {
        id: 'C1',
        text: 'Enable enables the dedicated scanner button on the device.',
        citations: [
          buildCitation(
            case5E1,
            'Enable – enables the dedicated scanner button on the device.'
          ),
        ],
      },
      {
        id: 'C2',
        text: 'Start is active only after tapping Enable.',
        citations: [
          buildCitation(
            case5E1,
            'This button is active only after tapping the Enable button.'
          ),
        ],
      },
      {
        id: 'C3',
        text: 'The step list says clicking Enable starts the chosen scanner on the device.',
        citations: [
          buildCitation(
            case5E1,
            'After selecting a scanner, click Enable. This will start the chosen scanner on the device.'
          ),
        ],
      },
      {
        id: 'C4',
        text: 'The next step asks readers to press start and scan the image below.',
        citations: [
          buildCitation(case5E1, 'Press start and try scanning the image below'),
        ],
      },
    ],
    proposedRevisionDraft: {
      targetUrl:
        'https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/#barcodescanning',
      sectionHeading: 'Barcode Scanning',
      originalExcerpt:
        'After selecting a scanner, click Enable. This will start the chosen scanner on the device.',
      proposedWording:
        '[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION] After selecting a scanner, click Enable to activate the dedicated scanner button and enable the Start button. Press Start to begin scanning in soft trigger mode.',
      engineeringVerificationQuestion:
        'Verify hardware-trigger versus Start behavior on Enterprise Browser 3.3 separately from CC600 device compatibility.',
    },
  },
  {
    id: 'SHOW-DW-SOFTSCAN',
    title: 'DataWedge 15.0 Soft Scan Trigger Readiness & Result Codes Link',
    product: 'datawedge',
    reportedProduct: 'DataWedge',
    edition: 'DataWedge 15.0',
    forum_url: 'urn:zebra-adhoc:ADHOC-show-dw-softscan',
    questionSha256: '96f55637dab9086ab3eddd7c6d0edd1b5d59504f243e60141cb3b1ef51a8e408',
    questionText:
      'In DataWedge 15.0 Soft Scan Trigger, how can my app avoid ignored triggers when the scanner is busy and see the result codes returned with SEND_RESULT and COMMAND_IDENTIFIER?',
    hasExactEditionEvidence: true,
    answerability: 'COMPLETE',
    humanFindApply: 'FRAGMENTED_MULTI_PAGE',
    finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    primaryTheme: 'STATE_TROUBLESHOOTING_VERIFICATION',
    cautiousAnswer:
      'Listen for SCANNER_STATUS via the Notification API to confirm the scanner is ready before sending SOFT_SCAN_TRIGGER, because commands can be ignored while the scanner is busy. Include SEND_RESULT and COMMAND_IDENTIFIER to receive error codes through the result intent mechanism.',
    missingContext:
      'Engineering confirmation on whether every listed error code applies directly to SOFT_SCAN_TRIGGER on DataWedge 15.0.',
    gateReason:
      'Independently verified against official DataWedge 15.0 Soft Scan Trigger wording; linking Result Codes directly to the example section clarifies setup.',
    evidence: [case6E1, case6E2],
    verifiedClaims: [
      {
        id: 'C1',
        text: 'Soft scan trigger commands might be ignored while the scanner is busy.',
        citations: [
          buildCitation(
            case6E1,
            'Soft scan trigger commands might be ignored if the scanner is busy at the time a command is executed.'
          ),
        ],
      },
      {
        id: 'C2',
        text: 'Zebra recommends using SCANNER_STATUS from the Notification API to confirm readiness.',
        citations: [
          buildCitation(
            case6E1,
            'Zebra recommends using the SCANNER_STATUS parameter of the NOTIFICATION API to signal that the scanner is ready.'
          ),
        ],
      },
      {
        id: 'C3',
        text: 'Error codes are returned when SEND_RESULT and COMMAND_IDENTIFIER are included, pointing to "See Example, below."',
        citations: [
          buildCitation(
            case6E2,
            'DataWedge returns the following error codes if the app includes the intent extras SEND_RESULT and COMMAND_IDENTIFIER to enable the app to get results using the DataWedge result intent mechanism. See Example, below.'
          ),
        ],
      },
    ],
    proposedRevisionDraft: {
      targetUrl:
        'https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/#resultcodes',
      sectionHeading: 'Result Codes',
      originalExcerpt:
        'DataWedge returns the following error codes if the app includes the intent extras SEND_RESULT and COMMAND_IDENTIFIER to enable the app to get results using the DataWedge result intent mechanism. See Example, below.',
      proposedWording:
        '[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION] DataWedge returns the following error codes if the app includes SEND_RESULT and COMMAND_IDENTIFIER (see the result-handling example section #generateandreceiveresults below). Check SCANNER_STATUS via the Notification API before sending SOFT_SCAN_TRIGGER.',
      engineeringVerificationQuestion:
        'Confirm whether all listed error codes apply to SOFT_SCAN_TRIGGER on DataWedge 15.0.',
    },
  },
];

const precomputedPatterns = synthesizeCrossCasePatterns(rawCaseLedger, []);

export const BUILTIN_ZEBRA_SHOWCASE_RUN = deepFreeze({
  schema: 'zebra-egm-harness-run/v1',
  provenance: 'BUILTIN_VERIFIED_ZEBRA_SHOWCASE',
  runId: BUILTIN_SHOWCASE_RUN_ID,
  isBuiltinShowcase: true,
  showcaseLabel: BUILTIN_SHOWCASE_LABEL,
  goal: 'Explore 6 verified Zebra TechDocs examples across StageNow, DataWedge, Enterprise Browser, and Enterprise Home Screen.',
  skillCatalogVersion: DOMAIN_SKILL_CATALOG_VERSION,
  createdAt: SHOWCASE_TIMESTAMP,
  updatedAt: SHOWCASE_TIMESTAMP,
  status: 'COMPLETED_PENDING_HUMAN_REVIEW',
  currentStage: 'DONE',
  productScope: ['stagenow', 'datawedge', 'enterprise-browser', 'ehs'],
  providerSnapshot: {
    presetId: 'offline_showcase',
    baseUrl: '',
    model: 'Verified Sample Study (Offline)',
    isExternalCloud: false,
  },
  llmLedger: [],
  events: [],
  humanReviews: [],
  budget: {
    maxCases: 6,
    maxGateIterations: 1,
    maxModelCalls: 18,
    modelCallsUsed: 0,
    gateIterationsUsed: 0,
  },
  stages: rawStages,
  scoutSummary: {
    totalNetworkFetches: 0,
    admittedDocs: [
      {
        url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
        product: 'stagenow',
        edition: '5.4',
        title: 'File Manager · StageNow 5.4',
        sectionCount: 2,
      },
      {
        url: 'https://techdocs.zebra.com/datawedge/15-0/guide/output/intent/',
        product: 'datawedge',
        edition: '15.0',
        title: 'Intent Output · DataWedge 15.0',
        sectionCount: 1,
      },
      {
        url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/',
        product: 'datawedge',
        edition: '15.0',
        title: 'Get Config · DataWedge 15.0',
        sectionCount: 2,
      },
      {
        url: 'https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/',
        product: 'enterprise-browser',
        edition: '3.3',
        title: 'Feature Demo · Enterprise Browser 3.3',
        sectionCount: 1,
      },
      {
        url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/',
        product: 'datawedge',
        edition: '15.0',
        title: 'Soft Scan Trigger · DataWedge 15.0',
        sectionCount: 2,
      },
    ],
    quarantinedDocs: [],
  },
  caseLedger: rawCaseLedger,
  patterns: precomputedPatterns,
});

export function cloneBuiltinShowcaseRun() {
  return structuredClone(BUILTIN_ZEBRA_SHOWCASE_RUN);
}
