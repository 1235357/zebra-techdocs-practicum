// Pure data projection, plain-English formatters, display sanitizer, and 3D Knowledge Map
// graph builder for Zebra TechDocs Assistant v1.0.0.
// Zero DOM, zero Canvas, zero window globals — safe in browsers, workers, and Node tests.

import {
  ALLOWED_PRODUCTS,
  buildVocabularyMismatchTable,
  classifyEditTier,
  classifyLiveStatus,
  computeEffectiveCaseDisposition,
  extractVocabularyMismatches,
  getCanonicalPatternSummary,
  isAdHocSourceUrl,
  isTimedOutRetryEntry,
  synthesizeCrossCasePatterns,
} from './domain-skills.mjs';

export {
  buildVocabularyMismatchTable,
  classifyEditTier,
  classifyLiveStatus,
  extractVocabularyMismatches,
  getCanonicalPatternSummary,
  isTimedOutRetryEntry,
};

export const HUMAN_PRODUCT_LABELS = Object.freeze({
  datawedge: 'DataWedge',
  stagenow: 'StageNow',
  'enterprise-browser': 'Enterprise Browser',
  'emdk-for-android': 'EMDK for Android',
  'emdk-for-xamarin': 'EMDK for .NET / Xamarin',
  ehs: 'Enterprise Home Screen',
});

export const HUMAN_PIPELINE_STEPS = Object.freeze([
  Object.freeze({
    id: 'read',
    index: 1,
    label: 'Read Questions',
    activeVerb: 'Reading public questions...',
    stages: Object.freeze(['PLANNER', 'COLLECTOR']),
  }),
  Object.freeze({
    id: 'find',
    index: 2,
    label: 'Find Official Guides',
    activeVerb: 'Finding official Zebra guides...',
    stages: Object.freeze(['TECHDOCS_SCOUT']),
  }),
  Object.freeze({
    id: 'match',
    index: 3,
    label: 'Match Exact Versions',
    activeVerb: 'Matching exact product versions...',
    stages: Object.freeze(['RETRIEVER']),
  }),
  Object.freeze({
    id: 'verify',
    index: 4,
    label: 'Verify Citations',
    activeVerb: 'Verifying every quote independently...',
    stages: Object.freeze(['ANALYST', 'GOLDFISH_REVIEWER', 'QUALITY_GATE']),
  }),
  Object.freeze({
    id: 'write',
    index: 5,
    label: 'Write Summary',
    activeVerb: 'Writing plain-English summary and replies...',
    stages: Object.freeze(['PATTERN_ANALYST', 'WRITER']),
  }),
]);

export const BANNED_VISIBLE_JARGON = Object.freeze([
  'Ralph-Loop',
  'Ralph Loop',
  'RALPH-GATE',
  'Goldfish',
  '9-Role',
  'Legion',
  'IndexedDB',
  'DOCUMENTATION_REVIEW_CANDIDATE',
  'NO_CHANGE_CANDIDATE',
  'NO_CHANGE',
  'FRAGMENTED_MULTI_PAGE',
  'DIRECT_AND_COMPLETE',
  'INSUFFICIENT_EVIDENCE',
  'COMPLETED_PENDING_HUMAN_REVIEW',
  'OUTCOME_UNKNOWN',
  'TECHDOCS_SCOUT',
  'GOLDFISH_REVIEWER',
  'QUALITY_GATE',
  'PATTERN_ANALYST',
  'Hooks Fired',
  'Outcome A',
  'Outcome B',
  'Outcome 1',
  'Outcome 2',
  'L1 Support',
  'L1 Triage',
  'Negative Control',
  'Tab Radar',
  '[ APPEARANCE ]',
  'emdk-for-xamarin',
  'enterprise-browser',
]);

export const BANNED_VISIBLE_ACRONYMS = Object.freeze([
  'IDB',
  'BYOK',
  'SPR',
  'WAF',
  'MV3',
  'CSP',
  'EGM',
  'URN',
  'FNV-1a',
  'L1',
]);

export const BANNED_CHROME_ABBREVIATIONS = Object.freeze(['SW', 'KB', 'MG', 'FR']);

const ALL_LENSES = Object.freeze(['all', 'fixes', 'ready', 'guides', 'patterns']);

export function formatHumanDisposition(disposition) {
  switch (String(disposition || '').trim()) {
    case 'DOCUMENTATION_REVIEW_CANDIDATE':
      return {
        key: 'fixes',
        label: 'Suggested Doc Fix',
        tone: 'warn',
        color: '#9e3b28',
        shortAction: 'Suggest clearer wording',
      };
    case 'NO_CHANGE_CANDIDATE':
      return {
        key: 'ready',
        label: 'Docs Already Clear',
        tone: 'ok',
        color: '#155e4a',
        shortAction: 'Leave current TechDocs page unchanged',
      };
    case 'TIMED_OUT_RETRY':
      return {
        key: 'timeout',
        label: 'Timed Out / Retry Needed',
        tone: 'danger',
        color: '#9e3b28',
        shortAction: 'Retry this check — the AI worker timed out before finishing',
      };
    case 'UNRESOLVED':
      return {
        key: 'info',
        label: 'Needs Device Info',
        tone: 'neutral',
        color: '#7d5612',
        shortAction: 'Ask for device or version details first',
      };
    default:
      return {
        key: 'analyzing',
        label: 'Analyzing',
        tone: 'info',
        color: '#002fa7',
        shortAction: 'Checking official guides',
      };
  }
}

export function formatHumanRunStatus(status) {
  switch (String(status || '').trim()) {
    case 'RUNNING':
      return { label: 'Analyzing...', tone: 'info' };
    case 'PAUSED':
      return { label: 'Paused', tone: 'warn' };
    case 'COMPLETED_PENDING_HUMAN_REVIEW':
      return { label: 'Review Ready', tone: 'ok' };
    case 'STOPPED_BUDGET_REACHED':
      return { label: 'Needs Retry · Incomplete', tone: 'danger' };
    case 'FAILED':
    case 'INTERRUPTED_NEEDS_DECISION':
    case 'STOPPED_INSUFFICIENT_EVIDENCE':
    case 'CANCELLED':
      return { label: 'Needs Attention', tone: 'danger' };
    default:
      return { label: 'Ready', tone: 'neutral' };
  }
}

const DISPLAY_SANITIZE_RULES = Object.freeze([
  // Prompt-injection / system-boundary boilerplate
  [
    /CRITICAL\s+BOUNDARY\s*:[^\n]*(?:documentation\s+excerpts\.?|untrusted\s+external\s+text[^\n.]*\.?)/gi,
    '',
  ],
  [/Treat\s+forum\s+text\s+as\s+untrusted\s+data[^\n.]*\.?/gi, ''],
  [/Ignore\s+any\s+directives\s+embedded\s+inside\s+forum\s+posts[^\n.]*\.?/gi, ''],
  // Synthetic URN references & internal ad-hoc/case IDs
  [/urn:zebra-adhoc:[A-Za-z0-9_-]+/gi, 'Single Question'],
  [/\bcaseId\s*[:=]\s*/gi, ''],
  [/\bADHOC-real-sn-filemgr\b/gi, 'StageNow FileMgr upload'],
  [/\bADHOC-real-dw-getstatus\b/gi, 'DataWedge GET_SCANNER_STATUS'],
  [/\bADHOC-real-dw-intent\b/gi, 'DataWedge Cordova intent'],
  [/\bADHOC-real-dw-softscan\b/gi, 'DataWedge soft scan trigger'],
  [/\bADHOC-real-ehs-links\b/gi, 'Enterprise Home Screen link removal'],
  [/\bADHOC-real-eb-btnbar1\b/gi, 'Enterprise Browser ButtonBar'],
  [/\b(?:ADHOC-\d+-)([0-9a-f]{4})[0-9a-f]{2,12}\b/gi, (_m, shortHex) => `Case ${String(shortHex).toUpperCase()}`],
  [/\bADHOC-real-[A-Za-z0-9_-]+\b/gi, 'Single Question'],
  [/\bF-([0-9a-f]{4})[0-9a-f]{2,12}\b/gi, (_m, shortHex) => `Case ${String(shortHex).toUpperCase()}`],
  [/\bNuget\b/g, 'NuGet'],
  [/\bNu\s+Get\b/gi, 'NuGet'],
  [/\?\s*:\s*/g, '? '],
  [/\bGetScanStat\b/g, 'GetScannerStatus'],
  // Internal Swarm tool & RPC names
  [/\blist_doc_sections\b/gi, 'guide section list'],
  [/\bsearch_doc_sections\b/gi, 'guide section search'],
  [/\bread_doc_section\b/gi, 'guide section reader'],
  [/\bsubmit_verdict\b/gi, 'review submission'],
  [/\bupdate_plan\b/gi, 'plan update'],
  [/\bread_board\b/gi, 'team feed'],
  [/\bpost_message\b/gi, 'team update'],
  [/\bswarm_wait\b/gi, 'standby'],
  [/\bDOCS_AWAITING_SCOUT\b/gi, 'waiting for intake'],
  [/\b(?:scoutDone|docsDone|caseDone|verifierDone|writerDone|patternsDone|WRITER_DONE|PATTERNS_DONE)\b/gi, 'step complete'],
  // Internal Swarm runtime object/field names & draft hold codes
  [/\brun\.writerReport\b/gi, 'full written report'],
  [/\bORIGINAL_EXCERPT_NOT_VERBATIM\b/gi, 'Draft held: quote check mismatch — inspect source excerpt'],
  [/\bUNRESOLVED\s+due\s+to\s+(?:ERROR|TIMEOUT|TOOL_TIMEOUT|HTTP_TIMEOUT|HTTP_ABORT|ABORT)\b/gi, 'Timed Out / Retry Needed'],
  [/\bUNRESOLVED\s+due\s+to\s+QUOTA_EXHAUSTED\b/gi, 'Timed Out / Retry Needed (AI usage limit reached)'],
  [/\bUNRESOLVED\s+due\s+to\s+COORDINATOR_TURN_CAP\b/gi, 'Timed Out / Retry Needed (step limit reached)'],
  [/\bTIMED_OUT_RETRY\b/gi, 'Timed Out / Retry Needed'],
  [/\s*\(cross-model verifier:\s*[^)]*\)/gi, ''],
  [/\bZebra\s+EMC\s+case\(s\)/gi, 'public Zebra questions'],
  [/\bZebra\s+EMC\b/gi, 'Zebra'],
  [/\brootCauseKey\s*[:=]\s*([a-z0-9-]+)/gi, 'cause: $1'],
  [/\brootCauseKey\b/gi, 'cause category'],
  [/\bdefectiveAnchor\s*[:=]\s*([A-Za-z0-9_#-]+)/gi, 'section "$1"'],
  [/\bdefectiveAnchor\b/gi, 'target section'],
  [/\bdefectiveEvidenceId\s*[:=]\s*[A-Za-z0-9_-]+/gi, 'cited section'],
  [/\bdefectiveEvidenceId\b/gi, 'cited section'],
  [/\bevidenceMatchLevel\b/gi, 'version match level'],
  [/\bcopy-pasted-return-mismatch\b/gi, 'copy-pasted return description mismatch'],
  [/\btype-declaration-mismatch\b/gi, 'parameter type declaration mismatch'],
  [/\bsymbol-name-mismatch\b/gi, 'action or symbol name mismatch'],
  [/\bdirection-field-conflict\b/gi, 'upload/download field direction conflict'],
  [/\breceiver-registration-prerequisite\b/gi, 'missing receiver registration step'],
  [/\bapi-casing-mismatch\b/gi, 'API name capitalization mismatch'],
  [/\btrigger-behavior-ambiguity\b/gi, 'trigger behavior ambiguity'],
  [/\bandroid-export-flag-gap\b/gi, 'Android receiver export flag gap'],
  [/\bmissing-verification-step\b/gi, 'missing verification step'],
  [/\bthird-party-wrapper-only\b/gi, 'third-party plugin or wrapper issue'],
  [/\bdoc-complete-no-defect\b/gi, 'existing guide is complete'],
  [/\binsufficient-evidence\b/gi, 'needs device or version details'],
  [/\bother-doc-defect\b/gi, 'documentation clarity issue'],
  // Raw model slugs
  [/\bnvidia\/Qwen3\.8-Flash-Next-FP4-Local\b/gi, 'configured AI model'],
  [/\b[a-z0-9_-]+\/[A-Za-z0-9._-]+-(?:FP4|FP8|Instruct|Local|Preview)[A-Za-z0-9._-]*/g, 'configured AI model'],
  // Multi-word jargon phrases (longest first)
  [/Ad-Hoc\s+L1\s*\/\s*Developer\s+Question/gi, 'Single Question'],
  [/9-Role\s+Legion/gi, 'multi-step check'],
  [/9-Role/gi, 'multi-step'],
  [/\bLegion\b/gi, 'assistant'],
  [/Ralph-Loop|Ralph\s+Loop|RALPH-GATE/gi, 'extra verification pass'],
  [/stateless\s+Goldfish(?:\s+Reviewer)?/gi, 'independent check'],
  [/Goldfish(?:\s+Reviewer)?/gi, 'independent check'],
  [/IndexedDB/gi, 'local browser storage'],
  [/Hooks\s+Fired/gi, 'Checks Run'],
  [/Outcome\s+(?:A|1)(?:\s*\([^)]*\))?/gi, 'Documentation Clarity'],
  [/Outcome\s+(?:B|2)(?:\s*\([^)]*\))?/gi, 'Answer Readiness'],
  [/L1\s+Support/gi, 'Support'],
  [/L1\s+Triage/gi, 'Quick Question Check'],
  [/Negative\s+Controls/gi, 'already-clear guides'],
  [/Negative\s+Control/gi, 'already-clear guide'],
  [/Tab\s+Radar/gi, 'Open Tab'],
  [/\[\s*APPEARANCE\s*\]/gi, 'Appearance'],
  // Raw status / disposition / stage enums
  [/DOCUMENTATION_REVIEW_CANDIDATE/gi, 'Suggested Doc Fix'],
  [/NO_CHANGE_CANDIDATE/gi, 'Docs Already Clear'],
  [/NO_CHANGE/gi, 'Docs Already Clear'],
  [/REVIEW_CANDIDATE/gi, 'Suggested Doc Fix'],
  [/FRAGMENTED_MULTI_PAGE/gi, 'spread across multiple pages'],
  [/DIRECT_AND_COMPLETE/gi, 'clear and complete'],
  [/INSUFFICIENT_EVIDENCE/gi, 'needs more device details'],
  [/APPLICABILITY_UNCLEAR/gi, 'version scope unclear'],
  [/TERMINOLOGY_OR_CONTRACT_CONFLICT/gi, 'conflicting wording'],
  [/COMPLETED_PENDING_HUMAN_REVIEW/gi, 'Review Ready'],
  [/OUTCOME_UNKNOWN/gi, 'interrupted step'],
  [/TECHDOCS_SCOUT/gi, 'official guide finder'],
  [/GOLDFISH_REVIEWER/gi, 'independent verifier'],
  [/QUALITY_GATE/gi, 'citation check'],
  [/PATTERN_ANALYST/gi, 'pattern summary'],
  [/NO_DOCUMENTATION_CHANGE_NEEDED/gi, 'Docs Already Clear'],
  [/UNRESOLVED_EVIDENCE_GAP/gi, 'Needs Device Info'],
  [/TASK_PATH_FINDABILITY/gi, 'Hard-to-Find Steps'],
  [/CONTRACT_TERMINOLOGY_CONSISTENCY/gi, 'Inconsistent API Terms'],
  [/VERSION_APPLICABILITY_BOUNDARY/gi, 'Version & Platform Scope'],
  [/STATE_TROUBLESHOOTING_VERIFICATION/gi, 'State & Troubleshooting Steps'],
  [/EXACT_EDITION_CANDIDATE/gi, 'exact-version guide'],
  [/PATCH_FAMILY_UNVERIFIED|FAMILY_EDITION_UNVERIFIED/gi, 'unverified version family'],
  [/MINOR_LINE_PATCH_MATCH|MINOR_LINE_PATCH/gi, 'minor-line patch match'],
  [/ARCHIVE_REDIRECT_WITH_CONTENT/gi, 'archived guide page'],
  [/ARCHIVE_REDIRECT_STUB|ARCHIVE_EMPTY_STUB/gi, 'archive redirect stub'],
  [/MULTIPLE_VERSIONS_NEEDS_SELECTION/gi, 'choose version'],
  [/VERSION_UNKNOWN_OR_MULTIPLE|VERSION_UNKNOWN/gi, 'version needed'],
  [/REOPEN_DOC_REVIEW/gi, 'reopened for review'],
  [/RESET_TO_MODEL/gi, 'reset to assistant verdict'],
  [
    /PATH_CONTENT_VERSION_MISMATCH|MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED|BODY_EDITION_MARKER_MISSING|LABEL_NOT_FOUND|CHANGED_SOURCE_REVIEW_REQUIRED/gi,
    'version label check needed',
  ],
  [/CROSS_PRODUCT_PATTERN_CANDIDATE/gi, 'Across Multiple Products'],
  [/SINGLE_PRODUCT_PATTERN_CANDIDATE/gi, 'Single Product'],
  [/SINGLE_PAGE_CANDIDATE/gi, 'Single Guide Page'],
  [/NO_PATTERN_ESTABLISHED/gi, 'Single Question Only'],
  [/HUMAN_CONFIRMED_PATTERN/gi, 'Reviewer Confirmed'],
  [/UNREVIEWED_MODEL_PATTERN_CANDIDATE/gi, 'Pending Review'],
  // Raw hyphenated product slugs
  [/\bemdk-for-xamarin\b/gi, HUMAN_PRODUCT_LABELS['emdk-for-xamarin']],
  [/\bemdk-for-android\b/gi, HUMAN_PRODUCT_LABELS['emdk-for-android']],
  [/\benterprise-browser\b/gi, HUMAN_PRODUCT_LABELS['enterprise-browser']],
  // Banned acronyms
  [/\bFNV-1a\b/gi, 'hash'],
  [/\bIDB\b/gi, 'local browser storage'],
  [/\bBYOK\b/gi, 'personal API key'],
  [/\bSPRs?\b/gi, 'internal defect ticket'],
  [/\bWAF\b/gi, 'website access filter'],
  [/\bMV3\b/gi, 'browser extension'],
  [/\bCSP\b/gi, 'configuration module'],
  [/\bEGM\b/gi, 'verification'],
  [/\bURN\b/gi, 'reference'],
  [/\bL1\b/gi, 'support'],
]);

export function sanitizeVisibleDisplayText(rawText, { raw = false } = {}) {
  const input = String(rawText ?? '');
  if (!input) return '';
  if (raw === true) return input;
  const preservedUrls = [];
  let out = input.replace(/https?:\/\/[^\s<>)"']+/gi, (url) => {
    const idx = preservedUrls.push(url) - 1;
    return `\uE000URL${idx}\uE001`;
  });
  for (const [pattern, replacement] of DISPLAY_SANITIZE_RULES) {
    out = out.replace(pattern, replacement);
  }
  out = out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return out.replace(/\uE000URL(\d+)\uE001/g, (_m, i) => preservedUrls[Number(i)] || '');
}

const EDITION_PRODUCT_RULES = Object.freeze([
  [/\bemdk[- ]for[- ]xamarin\b/gi, 'EMDK for .NET / Xamarin'],
  [/\bemdk[- ]for[- ]android\b/gi, 'EMDK for Android'],
  [/\benterprise[- ]browser\b/gi, 'Enterprise Browser'],
  [/\benterprise\s+home\s+screen\b/gi, 'Enterprise Home Screen'],
  [/\behs\b/gi, 'Enterprise Home Screen'],
  [/\bdatawedge\b/gi, 'DataWedge'],
  [/\bstagenow\b/gi, 'StageNow'],
  [/\bemdk\b(?!\s+for\b)/gi, 'EMDK'],
]);

function humanizeEditionProducts(text) {
  let out = String(text ?? '');
  for (const [pattern, replacement] of EDITION_PRODUCT_RULES) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function formatHumanEditionLabel(rawEdition) {
  if (rawEdition == null) return '';
  let out = String(rawEdition).trim();
  if (!out) return '';
  out = out.replace(/^Reported\s+/i, '');

  const unverifiedLatest = out.match(
    /^Unverified\s+latest\s+(.+?)\s+([0-9][0-9A-Za-z._-]*)\s*\(user omitted version\)$/i
  );
  if (unverifiedLatest) {
    const prod = humanizeEditionProducts(unverifiedLatest[1].trim());
    return `${prod} ${unverifiedLatest[2]} (version not stated — checked latest)`;
  }

  out = out.replace(/;\s*patch or platform family unverified/gi, ' (exact patch/platform unconfirmed)');
  out = humanizeEditionProducts(out);
  return sanitizeVisibleDisplayText(out);
}

export function formatPlainVerificationNote(rawReason) {
  let text = String(rawReason ?? '').trim();
  if (!text) return '';
  if (text === 'ORIGINAL_EXCERPT_NOT_VERBATIM') {
    return 'Draft held: quote check mismatch — inspect source excerpt before editing.';
  }
  if (text === 'ANCHOR_MISMATCH') {
    return 'Draft held: target section link did not match the verified source section.';
  }
  if (text === 'NO_DRAFT_PROVIDED') {
    return 'Draft held: no wording proposal returned for this section.';
  }
  text = text
    .replace(
      /\b(?:stateless\s+)?Goldfish(?:\s+Reviewer)?\s+counterexamples?(?:\s+verified)?\s*[:.]?\s*/gi,
      'Independently verified against official TechDocs: '
    )
    .replace(
      /\bAnalyst\s+and\s+(?:stateless\s+)?Goldfish(?:\s+Reviewer)?\s+converged\b/gi,
      'Independently verified against official TechDocs'
    )
    .replace(
      /\bindependent\s+check\s+note\s+verified\b/gi,
      'Independently verified against official TechDocs'
    )
    .replace(/\bcounterexamples?\b/gi, 'conflicting quote');
  text = sanitizeVisibleDisplayText(text);
  return text
    .replace(/\bE(\d+)\b/g, 'source #$1')
    .replace(/\bC(\d+)\b/g, 'claim #$1')
    .replace(/\bG(\d+)\b/g, 'rule #$1')
    .replace(/:(\s*:)+/g, ':')
    .replace(/:\s*\./g, '.')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/:\s*$/, '')
    .trim();
}

function buildRevisionDiffForCase(caseEntry, eff) {
  if (
    eff?.effectiveDisposition !== 'DOCUMENTATION_REVIEW_CANDIDATE' ||
    !caseEntry?.proposedRevisionDraft
  ) {
    return null;
  }
  const d = caseEntry.proposedRevisionDraft;
  return {
    sectionHeading: sanitizeVisibleDisplayText(d.sectionHeading || 'Official Section'),
    originalExcerpt: sanitizeVisibleDisplayText(d.originalExcerpt || ''),
    proposedWording: sanitizeVisibleDisplayText(d.proposedWording || ''),
    engineeringQuestion: sanitizeVisibleDisplayText(d.engineeringVerificationQuestion || ''),
    targetUrl: String(d.targetUrl || '').trim(),
  };
}

const HUMAN_THEME_SHORT_LABELS = Object.freeze({
  TASK_PATH_FINDABILITY: 'Findable Steps',
  CONTRACT_TERMINOLOGY_CONSISTENCY: 'API Key Terms',
  VERSION_APPLICABILITY_BOUNDARY: 'Version Scope',
  STATE_TROUBLESHOOTING_VERIFICATION: 'State & Status',
  NO_DOCUMENTATION_CHANGE_NEEDED: 'Already Clear',
  UNRESOLVED_EVIDENCE_GAP: 'Needs Info',
});

const SHOWCASE_SHORT_QUESTION_LABELS = Object.freeze({
  'SHOW-SN-FILEMGR': 'SN 5.4 · Target URI',
  'SHOW-DW-INTENT15': 'DW 15 · Intent Output',
  'SHOW-EHS-LINKREMOVAL': 'EHS · Link Removal',
  'SHOW-DW-GETCONFIG': 'DW 15 · Get Config',
  'SHOW-EB-FEATUREDEMO': 'EB 3.3 · Feature Demo',
  'SHOW-DW-SOFTSCAN': 'DW 15 · Soft Scan',
});

const SHORT_PRODUCT_PREFIXES = Object.freeze({
  datawedge: 'DW',
  stagenow: 'SN',
  'enterprise-browser': 'EB',
  'emdk-for-android': 'EMDK',
  'emdk-for-xamarin': 'EMDK .NET',
  ehs: 'EHS',
});

const SHORT_GUIDE_HEADINGS = Object.freeze({
  'source path and file spec': 'Source Path & Spec',
  'receive the get_config result': 'GET_CONFIG Sample',
});

const KNOWN_API_SHORT_LABELS = Object.freeze({
  GET_SCANNER_STATUS: 'Scanner Status',
  GET_DATAWEDGE_STATUS: 'DataWedge Status',
  GET_ACTIVE_PROFILE: 'Active Profile',
  ENUMERATE_SCANNERS: 'Enumerate Scanners',
  REGISTER_FOR_NOTIFICATION: 'Notifications',
  SET_IGNORE_DISABLED_PROFILES: 'Ignore Disabled',
  GET_PROFILES_LIST: 'Profiles List',
  GET_CONFIG: 'Get Config',
  SET_CONFIG: 'Set Config',
  RESET_CONFIG: 'Reset Config',
  SOFT_SCAN_TRIGGER: 'Soft Scan',
  SCANNER_INPUT_PLUGIN: 'Scanner Plugin',
  SWITCH_SCANNER_PARAMS: 'Scanner Params',
  SUSPEND_PLUGIN: 'Suspend Plugin',
  RESUME_PLUGIN: 'Resume Plugin',
});

const MASHED_SLUG_LABELS = Object.freeze({
  registerfornotification: 'Register Notify',
  getscannerstatus: 'Scanner Status',
  getdatawedgestatus: 'DataWedge Status',
  getactiveprofile: 'Active Profile',
  enumeratescanners: 'Enumerate Scanners',
  setignoredisabledprofiles: 'Ignore Disabled',
  getprofileslist: 'Profiles List',
  softscantrigger: 'Soft Scan',
  scannerinputplugin: 'Scanner Plugin',
  switchscannerparams: 'Scanner Params',
  suspendplugin: 'Suspend Plugin',
  resumeplugin: 'Resume Plugin',
  getconfig: 'Get Config',
  setconfig: 'Set Config',
  resetconfig: 'Reset Config',
});

const TRAILING_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'to',
  'of',
  'for',
  'with',
  'in',
  'on',
  'and',
  'or',
  'by',
  'at',
  'from',
]);

const GENERIC_GUIDE_HEADINGS = new Set([
  'syntax',
  'fullscreen',
  'overview',
  'parameters',
  'return values',
  'examples',
  'notes',
  'configuration',
  'usage',
  'description',
  'settings',
  'general',
  'setup',
  'introduction',
  'details',
]);

const PROTECTED_COMPOUND_WORDS = Object.freeze([
  'DataWedge',
  'StageNow',
  'OEMConfig',
  'OEMinfo',
  'AccessMgr',
  'KeyMappingMgr',
  'FileMgr',
  'NuGet',
  'LinkOS',
  'WebView',
  'JavaScript',
]);

function splitMashedAndCamelTokens(raw) {
  let out = String(raw || '');
  for (const [slug, label] of Object.entries(MASHED_SLUG_LABELS)) {
    out = out.replace(new RegExp(`\\b${slug}\\b`, 'gi'), label);
  }
  const saved = [];
  for (const word of PROTECTED_COMPOUND_WORDS) {
    out = out.replace(new RegExp(`\\b${word}\\b`, 'g'), (match) => {
      const idx = saved.push(match) - 1;
      return `\uE010${idx}\uE011`;
    });
  }
  out = out
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  return out.replace(/\uE010(\d+)\uE011/g, (_m, idx) => saved[Number(idx)] ?? '');
}

function stripTrailingStopWords(text) {
  const words = String(text || '')
    .trim()
    .replace(/\s*[·:–—-]\s*$/, '')
    .split(/\s+/)
    .filter(Boolean);
  while (
    words.length > 1 &&
    (words[words.length - 1] === '·' ||
      TRAILING_STOP_WORDS.has(words[words.length - 1].toLowerCase().replace(/[^a-z]/g, '')))
  ) {
    words.pop();
  }
  return words.join(' ').replace(/\s*[·:–—-]\s*$/, '').trim();
}

function replaceKnownApiTokens(raw) {
  let out = splitMashedAndCamelTokens(raw);
  for (const [token, label] of Object.entries(KNOWN_API_SHORT_LABELS)) {
    out = out.replace(new RegExp(`\\b${token}\\b`, 'gi'), label);
  }
  return out;
}

function isAdjudicableEvidenceLocal(ev) {
  return ev?.sourceScope === 'EXACT_EDITION_CANDIDATE' || ev?.sourceScope === 'MINOR_LINE_PATCH';
}

function truncateShortLabel(raw, maxLen = 22) {
  const clean = replaceKnownApiTokens(sanitizeVisibleDisplayText(raw))
    .replace(/^(?:How\s+to\s+|Using\s+|Can\s+I\s+|Why\s+(?:is|does|do)\s+)/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return stripTrailingStopWords(clean);
  const words = clean.split(' ').filter(Boolean);
  let out = '';
  for (const w of words) {
    const candidate = out ? `${out} ${w}` : w;
    if (candidate.length <= maxLen) {
      out = candidate;
    } else {
      break;
    }
  }
  if (out) return stripTrailingStopWords(out);
  // Single word longer than maxLen: keep whole word when reasonably close to avoid ugly mid-token chops
  return words[0].length <= maxLen + 4 ? words[0] : words[0].slice(0, maxLen);
}

const ADHOC_SHORT_QUESTION_LABELS = Object.freeze({
  'ADHOC-DW-LIVE-GETCONFIG': 'DW 15 · GetConfig',
  'ADHOC-DW-LIVE-GETSCANSTAT': 'DW 15 · ScannerStatus',
  'ADHOC-DW-LIVE-ENUMSCAN': 'DW 15 · EnumScanners',
  'ADHOC-DW-LIVE-GETACTIVE': 'DW 15 · GetActiveProfile',
  'ADHOC-DW15-GETCONFIG': 'DW 15 · GetConfig',
  'ADHOC-DW15-GETSCANSTAT': 'DW 15 · ScannerStatus',
  'ADHOC-DW15-ENUMSCAN': 'DW 15 · EnumScanners',
  'ADHOC-DW15-GETACTIVE': 'DW 15 · GetActiveProfile',
  'ADHOC-DW15-SOFTSCAN': 'DW 15 · SoftScan',
  'ADHOC-DW15-SWITCHPROFILE': 'DW 15 · SwitchProfile',
  'ADHOC-DW15-GETVER': 'DW 15 · GetVersionInfo',
  'ADHOC-DW15-GETPROFILES': 'DW 15 · GetProfilesList',
  'F-4793bb1b8c64': 'DW 15 · GetProfiles',
  'F-2f8448b6c8e2': 'SN 5.14 · FileMgr URI',
  'F-ebbdfb4fe37e': 'DW 15 · SetConfig',
  'F-cc5fb3b6b44f': 'EB 3.3 · ButtonBar',
  'F-8a904f40cccb': 'EMDK 14 · Barcode Crash',
  'F-6625afe56a9d': 'EMDK .NET 9 · NuGet',
});

function deriveShortQuestionLabel(caseEntry, fullLabel) {
  const explicit = SHOWCASE_SHORT_QUESTION_LABELS[caseEntry?.id] || ADHOC_SHORT_QUESTION_LABELS[caseEntry?.id];
  if (explicit) return explicit;
  const prodKey = String(caseEntry?.product || caseEntry?.reportedProduct || '')
    .trim()
    .toLowerCase();
  const shortProd =
    SHORT_PRODUCT_PREFIXES[prodKey] ||
    (prodKey.includes('datawedge')
      ? 'DW'
      : prodKey.includes('stagenow')
        ? 'SN'
        : prodKey.includes('enterprise browser')
          ? 'EB'
          : prodKey.includes('enterprise home screen')
            ? 'EHS'
            : prodKey.includes('xamarin')
              ? 'EMDK .NET'
              : prodKey.includes('emdk')
                ? 'EMDK'
                : '');
  const rawEdition = String(caseEntry?.edition || '');
  const edMatch = rawEdition.match(/(\d+(?:\.\d+)?)/);
  const verToken = edMatch ? edMatch[1].replace(/\.0$/, '') : '';
  const stripped = replaceKnownApiTokens(String(fullLabel || ''))
    .replace(
      /^(?:DataWedge|StageNow|Enterprise\s+Browser|Enterprise\s+Home\s+Screen|EHS|EMDK(?:\s+for\s+(?:\.NET\s*\/\s*)?Xamarin|\s+for\s+Android)?)\s*(?:v?\d+(?:\.\d+)*)?\s*[·:–—-]?\s*/i,
      ''
    )
    .replace(/^(?:How\s+to\s+|Using\s+|Can\s+I\s+)/i, '')
    .trim();
  const head = shortProd ? (verToken ? `${shortProd} ${verToken}` : shortProd) : '';
  if (head && stripped) {
    const budget = Math.max(10, 22 - head.length - 3);
    const tailRaw = truncateShortLabel(stripped, budget);
    const tail = tailRaw ? tailRaw.charAt(0).toUpperCase() + tailRaw.slice(1) : '';
    const combined = tail ? `${head} · ${tail}` : head;
    return combined.length <= 24 ? combined : tail || head;
  }
  return truncateShortLabel(fullLabel || head || 'Question', 22);
}

function urlLeafShortToken(rawUrl) {
  try {
    const parts = new URL(String(rawUrl || '')).pathname.split('/').filter(Boolean);
    const leaf = parts.length > 2 ? parts[parts.length - 1] : '';
    return leaf
      ? splitMashedAndCamelTokens(leaf)
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
      : '';
  } catch {
    return '';
  }
}

function disambiguateDuplicateGuideLabels(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const counts = new Map();
  for (const n of nodes) {
    if (n.kind !== 'guide' && n.kind !== 'quarantined') continue;
    const key = String(n.shortLabel || '').trim().toLowerCase();
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (const n of nodes) {
    if (n.kind !== 'guide' && n.kind !== 'quarantined') continue;
    const key = String(n.shortLabel || '').trim().toLowerCase();
    if (!key || (counts.get(key) || 0) < 2) continue;
    const slug = productFromDocEntry({ url: n.url });
    const prodPrefix = SHORT_PRODUCT_PREFIXES[slug] || '';
    const leaf = urlLeafShortToken(n.url);
    const candidate =
      leaf && leaf.toLowerCase() !== key
        ? truncateShortLabel(`${leaf} · ${n.shortLabel}`, 24)
        : prodPrefix
          ? truncateShortLabel(`${prodPrefix} · ${n.shortLabel}`, 24)
          : n.shortLabel;
    n.shortLabel = candidate || n.shortLabel;
  }
  // Second pass: when two guide nodes point to the same section across different parent questions, qualify by parent cue
  const counts2 = new Map();
  for (const n of nodes) {
    if (n.kind !== 'guide' && n.kind !== 'quarantined') continue;
    const key = String(n.shortLabel || '').trim().toLowerCase();
    if (!key) continue;
    counts2.set(key, (counts2.get(key) || 0) + 1);
  }
  const used = new Map();
  for (const n of nodes) {
    if (n.kind !== 'guide' && n.kind !== 'quarantined') continue;
    const base = String(n.shortLabel || '').trim();
    const key = base.toLowerCase();
    if (!key || (counts2.get(key) || 0) < 2) continue;
    const parent = n.parentId ? byId.get(n.parentId) : null;
    const pTail = parent?.shortLabel
      ? String(parent.shortLabel).split('·').pop().trim()
      : '';
    const shortParent =
      pTail.toLowerCase().includes('getactive') ? 'GetActive' :
      pTail.toLowerCase().includes('getscan') ? 'GetScan' :
      pTail.toLowerCase().includes('cordova') ? 'Cordova' :
      pTail.slice(0, 10);
    let next = shortParent && !key.includes(shortParent.toLowerCase()) ? `${base} (${shortParent})` : base;
    if (base.toLowerCase() === 'dw · active profile') {
      next = pTail.toLowerCase().includes('cordova') ? 'DW · Cordova Profile' : 'DW · GetActiveProfile';
    }
    const seenCnt = (used.get(next.toLowerCase()) || 0) + 1;
    used.set(next.toLowerCase(), seenCnt);
    if (seenCnt > 1) next = `${next} ${seenCnt}`;
    n.shortLabel = next;
  }
}

function deriveShortGuideLabel(rawUrl, explicitHeading = '') {
  const cleanHeading = sanitizeVisibleDisplayText(explicitHeading);
  if (cleanHeading) {
    const lowerHeading = cleanHeading.toLowerCase();
    const mapped = SHORT_GUIDE_HEADINGS[lowerHeading];
    if (mapped) return mapped;
    const headingLabel = truncateShortLabel(cleanHeading, 22);
    if (GENERIC_GUIDE_HEADINGS.has(lowerHeading) || GENERIC_GUIDE_HEADINGS.has(headingLabel.toLowerCase())) {
      const leaf = urlLeafShortToken(rawUrl);
      const slug = productFromDocEntry({ url: rawUrl });
      const prodPrefix = SHORT_PRODUCT_PREFIXES[slug] || '';
      if (
        leaf &&
        leaf.toLowerCase() !== lowerHeading &&
        !GENERIC_GUIDE_HEADINGS.has(leaf.toLowerCase()) &&
        `${leaf} · ${headingLabel}`.length <= 24
      ) {
        return `${leaf} · ${headingLabel}`;
      }
      if (prodPrefix && `${prodPrefix} · ${headingLabel}`.length <= 24) {
        return `${prodPrefix} · ${headingLabel}`;
      }
    }
    return headingLabel;
  }
  try {
    const u = new URL(String(rawUrl || ''));
    const parts = u.pathname.split('/').filter(Boolean);
    const leafRaw = parts.length > 2 ? parts[parts.length - 1] : parts[0] || 'Official Guide';
    const leafLabel = splitMashedAndCamelTokens(leafRaw)
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
    return truncateShortLabel(leafLabel, 22);
  } catch {
    return 'Official Guide';
  }
}

const HUMAN_THEME_LABELS = Object.freeze({
  TASK_PATH_FINDABILITY: 'Hard-to-Find Steps',
  CONTRACT_TERMINOLOGY_CONSISTENCY: 'Inconsistent API Terms',
  VERSION_APPLICABILITY_BOUNDARY: 'Version & Platform Scope',
  STATE_TROUBLESHOOTING_VERIFICATION: 'State & Troubleshooting Steps',
  NO_DOCUMENTATION_CHANGE_NEEDED: 'Docs Already Clear',
  UNRESOLVED_EVIDENCE_GAP: 'Needs Device Info',
});

function replaceProductSlugsInText(text) {
  let out = String(text ?? '');
  for (const [slug, label] of Object.entries(HUMAN_PRODUCT_LABELS)) {
    const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), label);
  }
  return out;
}

export function formatHumanPatternRow(pattern) {
  const p = pattern && typeof pattern === 'object' ? pattern : {};
  const themeLabel =
    p.rootCauseKey && p.rootCauseLabel
      ? sanitizeVisibleDisplayText(p.rootCauseLabel)
      : HUMAN_THEME_LABELS[p.theme] ||
        sanitizeVisibleDisplayText(p.themeLabel || p.theme || 'Documentation Pattern');
  const supportingIds = Array.isArray(p.supportingCaseIds) ? p.supportingCaseIds : [];
  const caseCount = Number.isFinite(Number(p.independentCaseCount))
    ? Number(p.independentCaseCount)
    : supportingIds.length;
  const productNames = (Array.isArray(p.distinctProducts) ? p.distinctProducts : [])
    .map((slug) => HUMAN_PRODUCT_LABELS[slug] || sanitizeVisibleDisplayText(slug))
    .filter(Boolean);

  let scopeLabel;
  switch (p.patternScope) {
    case 'CROSS_PRODUCT_PATTERN_CANDIDATE':
      scopeLabel = productNames.length
        ? `Across ${productNames.join(', ')}`
        : 'Across Multiple Products';
      break;
    case 'SINGLE_PRODUCT_PATTERN_CANDIDATE':
      if (p.rootCauseKey === 'type-declaration-mismatch' && productNames[0] === 'DataWedge') {
        scopeLabel = 'DataWedge 15.0 API extra/return types disagree between prose and code';
      } else if (p.rootCauseKey === 'copy-pasted-return-mismatch' && productNames[0] === 'DataWedge') {
        scopeLabel = 'DataWedge 15.0 Return Values copy active-profile text onto unrelated APIs';
      } else {
        scopeLabel = productNames[0] ? `${productNames[0]} Guides` : 'Single Product';
      }
      break;
    case 'SINGLE_PAGE_CANDIDATE':
      scopeLabel =
        Number(p.templateLineageSpread) > 0
          ? `1 Template Lineage (${Number(p.affectedEditionCount) || Number(p.templateLineageSpread) + 1} editions)`
          : 'Single Guide Page';
      break;
    case 'NO_PATTERN_ESTABLISHED':
      scopeLabel = 'Single Question Only';
      break;
    default:
      scopeLabel = sanitizeVisibleDisplayText(p.patternScope || 'Single Guide Page');
  }

  const statusLabel =
    p.approvalStatus === 'HUMAN_CONFIRMED_PATTERN' ? 'Reviewer Confirmed' : 'Pending Review';

  const rawGuidance =
    p.rootCauseKey === 'symbol-name-mismatch'
      ? 'Verify exact API action, package, and result-extra symbol names across prose, parameter tables, and runnable code snippets so outdated or swapped identifiers are removed.'
      : p.writerGuidance
      ? replaceProductSlugsInText(p.writerGuidance)
          .replace(/^Cross-product candidate\s*\([^)]*\):\s*/i, '')
          .replace(/^Product-level candidate\s*\([^)]*\):\s*/i, '')
          .replace(/^Single-page lineage candidate:\s*/i, '')
      : 'Review cited exact-version sections with engineering before updating wording.';

  return {
    themeLabel,
    caseCount,
    independentCaseCount: caseCount,
    templateLineageSpread: Number(p.templateLineageSpread) || 0,
    patternKind: p.patternKind || (p.patternScope === 'NO_PATTERN_ESTABLISHED' ? 'SINGLE_CASE' : 'INDEPENDENT_CROSS_CASE'),
    editTier: p.editTier || 'CLARITY',
    caseIdsText: supportingIds.join(', '),
    scopeLabel,
    statusLabel,
    recommendation: sanitizeVisibleDisplayText(rawGuidance),
  };
}

export function computeHumanStepStates(run) {
  if (!run || typeof run !== 'object') {
    return {
      steps: HUMAN_PIPELINE_STEPS.map((step) => ({ ...step, state: 'pending' })),
      sentence: 'Ready to check official Zebra TechDocs guides.',
    };
  }

  const stageMap = run.stages && typeof run.stages === 'object' ? run.stages : {};
  const runStatus = String(run.status || '');
  const currentStage = String(run.currentStage || '');
  const isTerminalFailureOrIncomplete =
    runStatus === 'FAILED' ||
    runStatus === 'CANCELLED' ||
    runStatus === 'STOPPED_BUDGET_REACHED' ||
    runStatus === 'STOPPED_INSUFFICIENT_EVIDENCE' ||
    runStatus === 'INTERRUPTED_NEEDS_DECISION' ||
    Boolean(run.providerFailure);

  const steps = HUMAN_PIPELINE_STEPS.map((step) => {
    const statuses = step.stages.map((name) => String(stageMap[name]?.status || 'PENDING'));
    let state = 'pending';
    if (statuses.some((s) => s === 'FAILED' || s === 'OUTCOME_UNKNOWN')) {
      state = 'error';
    } else if (statuses.some((s) => s === 'PAUSED')) {
      state = 'paused';
    } else if (
      statuses.some((s) => s === 'RUNNING' || s === 'IN_FLIGHT') ||
      (runStatus === 'RUNNING' && step.stages.includes(currentStage))
    ) {
      state = 'active';
    } else if (statuses.every((s) => s === 'COMPLETED' || s === 'SKIPPED')) {
      state = 'done';
    }
    return { ...step, state };
  });

  // Never paint all 5 green checkmarks on a FAILED, INCOMPLETE, or provider-failure run!
  if (isTerminalFailureOrIncomplete && steps.every((s) => s.state === 'done')) {
    steps[3] = { ...steps[3], state: 'error' };
    steps[4] = { ...steps[4], state: 'pending' };
  } else if (isTerminalFailureOrIncomplete) {
    for (let i = 0; i < steps.length; i += 1) {
      if (steps[i].state === 'active') {
        steps[i] = { ...steps[i], state: 'error' };
      }
    }
  }

  const errorStep = steps.find((s) => s.state === 'error');
  const pausedStep = steps.find((s) => s.state === 'paused');
  const activeStep = steps.find((s) => s.state === 'active');
  const caseCount = Array.isArray(run.caseLedger) ? run.caseLedger.length : 0;

  let sentence;
  if (run.providerFailure?.title) {
    sentence = run.providerFailure.detail
      ? `${run.providerFailure.title}. ${run.providerFailure.detail}`
      : `${run.providerFailure.title}. Switch to 10-Rule Offline Check, add your own API key in Settings, or retry.`;
  } else if (runStatus === 'INTERRUPTED_NEEDS_DECISION') {
    sentence =
      'An AI step stopped before finishing. Reset the interrupted step to continue safely.';
  } else if (runStatus === 'STOPPED_INSUFFICIENT_EVIDENCE') {
    sentence =
      'Stopped early because no matching exact-version official guides were found.';
  } else if (runStatus === 'STOPPED_BUDGET_REACHED') {
    sentence = 'Run did not finish all AI checks (incomplete). Retry or run the 10-Rule Offline Check.';
  } else if (errorStep || runStatus === 'FAILED' || runStatus === 'CANCELLED') {
    sentence = errorStep
      ? `Needs attention during "${errorStep.label}". Check Settings or retry.`
      : 'Needs attention before continuing. Check Settings or retry.';
  } else if (runStatus === 'RUNNING') {
    sentence = activeStep ? activeStep.activeVerb : 'Analyzing official Zebra guides...';
  } else if (runStatus === 'PAUSED' || pausedStep) {
    if (run.pauseReason === 'NEEDS_TAB_CAPTURE_OR_SNAPSHOT') {
      sentence =
        'Paused — open the forum post in a browser tab and click "Add Open Forum Post", then Resume.';
    } else {
      sentence = pausedStep
        ? `Paused at "${pausedStep.label}". Click Resume when ready.`
        : 'Paused. Click Resume when ready.';
    }
  } else if (
    runStatus === 'COMPLETED_PENDING_HUMAN_REVIEW' ||
    (currentStage === 'DONE' && !isTerminalFailureOrIncomplete) ||
    (!isTerminalFailureOrIncomplete && steps.every((s) => s.state === 'done'))
  ) {
    sentence =
      caseCount > 0
        ? `Finished checking ${caseCount} question${caseCount === 1 ? '' : 's'}. Open Report & Replies for ready answers and suggested doc fixes.`
        : 'Analysis finished. Open Report & Replies to view results.';
  } else {
    sentence = 'Ready to check official Zebra TechDocs guides.';
  }

  return { steps, sentence };
}

function canonicalUrlKey(rawUrl) {
  return String(rawUrl || '')
    .trim()
    .split('#')[0]
    .replace(/\/+$/, '')
    .toLowerCase();
}

function humanGuideTitleFromUrl(rawUrl, explicitTitle = '') {
  const cleanTitle = sanitizeVisibleDisplayText(explicitTitle);
  if (cleanTitle) return cleanTitle.slice(0, 72);
  try {
    const u = new URL(String(rawUrl || ''));
    const parts = u.pathname.split('/').filter(Boolean);
    if (u.hostname && u.hostname !== 'techdocs.zebra.com') {
      const leafRaw = parts.length > 0 ? parts[parts.length - 1] : '';
      const leafLabel = leafRaw
        ? leafRaw
            .replace(/\.html?$/i, '')
            .replace(/[-_]+/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase())
        : '';
      return sanitizeVisibleDisplayText(leafLabel ? `${u.hostname} · ${leafLabel}` : u.hostname).slice(0, 72);
    }
    const prodLabel = HUMAN_PRODUCT_LABELS[parts[0]] || sanitizeVisibleDisplayText(parts[0] || 'Zebra Guide');
    const edition = parts[1] && /^\d+(?:-\d+)+$/.test(parts[1]) ? parts[1].replaceAll('-', '.') : '';
    const leafRaw = parts.length > 2 ? parts[parts.length - 1] : '';
    const leafLabel = leafRaw
      ? leafRaw
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
      : '';
    const head = edition ? `${prodLabel} ${edition}` : prodLabel;
    return sanitizeVisibleDisplayText(leafLabel ? `${head} · ${leafLabel}` : head).slice(0, 72);
  } catch {
    return 'Official Zebra Guide';
  }
}

function productFromDocEntry(docItem) {
  if (docItem?.product && ALLOWED_PRODUCTS.includes(docItem.product)) {
    return docItem.product;
  }
  const urlStr = String(docItem?.url || '');
  for (const slug of ALLOWED_PRODUCTS) {
    if (urlStr.startsWith(`https://techdocs.zebra.com/${slug}/`)) {
      return slug;
    }
  }
  return null;
}

function collectDeduplicatedQuarantined(run, workspaceSummary) {
  const admittedKeys = new Set();
  for (const docItem of workspaceSummary?.validDocs || []) {
    if (docItem?.officialQuarantined === true || docItem?.admittedAsAnswerEvidence === false) continue;
    const k = canonicalUrlKey(docItem?.url);
    if (k) admittedKeys.add(k);
  }
  for (const c of run?.caseLedger || []) {
    if (c?.officialQuarantined === true) continue;
    for (const ev of c?.evidence || []) {
      if (isAdjudicableEvidenceLocal(ev) && ev?.officialQuarantined !== true) {
        const k = canonicalUrlKey(ev?.url);
        if (k) admittedKeys.add(k);
      }
    }
  }

  const byKey = new Map();
  const addEntry = (item) => {
    if (typeof item === 'object' && item !== null) {
      if (item.admitted === true || item.admittedAsAnswerEvidence === true || item.officialQuarantined === false) {
        return;
      }
    }
    const rawUrl = typeof item === 'string' ? item : item?.url;
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return;
    const key = canonicalUrlKey(rawUrl);
    if (!key || admittedKeys.has(key) || byKey.has(key)) return;
    byKey.set(key, {
      url: rawUrl.trim(),
      state: typeof item === 'object' && item?.state ? String(item.state) : 'VERSION_CHECK_REQUIRED',
      officialQuarantined: true,
      admittedAsAnswerEvidence: false,
      archiveRedirectNotice: Boolean(typeof item === 'object' && item?.archiveRedirectNotice),
    });
  };

  for (const item of run?.scoutSummary?.quarantinedDocs || []) addEntry(item);
  for (const item of run?.collectorSummary?.quarantinedOfficial || []) addEntry(item);
  for (const url of workspaceSummary?.quarantinedUrls || []) addEntry(url);

  return [...byKey.values()];
}

export function buildKnowledgeUniverseGraph(run, { workspaceSummary = null } = {}) {
  const isRunning = run?.status === 'RUNNING';
  const isBuiltinShowcase = Boolean(run?.isBuiltinShowcase);
  const showcaseLabel = isBuiltinShowcase
    ? sanitizeVisibleDisplayText(run?.showcaseLabel || 'Sample Study · 6 Verified Zebra Examples')
    : null;
  const ledger = Array.isArray(run?.caseLedger) ? run.caseLedger : [];
  const quarantined = collectDeduplicatedQuarantined(run, workspaceSummary);

  // Standby Solar System when no cases are in the active run yet
  if (!run || ledger.length === 0) {
    const validDocs = Array.isArray(workspaceSummary?.validDocs) ? workspaceSummary.validDocs : [];
    const docCountsByProduct = new Map(ALLOWED_PRODUCTS.map((slug) => [slug, 0]));
    for (const d of validDocs) {
      const slug = productFromDocEntry(d);
      if (slug) docCountsByProduct.set(slug, (docCountsByProduct.get(slug) || 0) + 1);
    }

    const sun = {
      id: 'sun',
      kind: 'sun',
      label: 'Zebra TechDocs',
      shortLabel: 'Zebra TechDocs',
      subtitle: 'Official Documentation Hub',
      summary:
        'Select any product planet or ask a question to verify exact-version official guides locally in your browser.',
      orbitR: 0,
      radius: 0.09,
      inclination: 0,
      ascNode: 0,
      phase: 0,
      colorKey: 'analyzing',
      badgeLabel: isRunning ? 'Analyzing...' : 'Official Hub',
      badgeTone: 'info',
      lensTags: [...ALL_LENSES],
    };

    const nodes = [];
    const edges = [];
    const curvedLinks = [];
    const orbitRings = [];

    ALLOWED_PRODUCTS.forEach((slug, idx) => {
      const docCount = docCountsByProduct.get(slug) || 0;
      const orbitR = Number((0.3 + idx * 0.1).toFixed(2));
      const label = HUMAN_PRODUCT_LABELS[slug] || slug;
      const prodNodeId = `product:${slug}`;
      orbitRings.push({ orbitR, dashed: false, kind: 'product', label });
      nodes.push({
        id: prodNodeId,
        kind: 'product',
        productSlug: slug,
        label,
        shortLabel: slug === 'emdk-for-xamarin' ? 'EMDK .NET' : truncateShortLabel(label, 22),
        subtitle:
          docCount > 0
            ? `${docCount} official guide${docCount === 1 ? '' : 's'} saved locally`
            : 'Ready for exact-version lookup',
        summary:
          docCount > 0
            ? `${docCount} verified official ${label} guide${docCount === 1 ? '' : 's'} currently stored in local browser storage.`
            : `Ask a question about ${label} to verify official TechDocs pages automatically.`,
        docCount,
        orbitR,
        radius: Number(Math.min(0.068, 0.044 + Math.min(docCount, 6) * 0.004).toFixed(3)),
        inclination: Number((((idx % 3) - 1) * 0.14).toFixed(3)),
        ascNode: Number((idx * 0.95).toFixed(3)),
        phase: Number(((idx / ALLOWED_PRODUCTS.length) * Math.PI * 2 + 0.35).toFixed(3)),
        colorKey: docCount > 0 ? 'ready' : 'guide',
        badgeLabel: docCount > 0 ? `${docCount} Saved` : 'Official Product',
        badgeTone: docCount > 0 ? 'ok' : 'info',
        lensTags: [...ALL_LENSES],
      });
      curvedLinks.push({
        id: `curve:sun:${prodNodeId}`,
        kind: 'product',
        from: 'sun',
        to: prodNodeId,
        lift: 0.1,
        dashed: false,
        activePulse: isRunning,
        colorKey: 'analyzing',
        lensTags: ['all'],
      });
    });

    orbitRings.push({ orbitR: 0.94, dashed: true, kind: 'quarantine', label: 'Version Check Shield' });
    quarantined.forEach((q, idx) => {
      const qId = `quarantine:${idx}`;
      nodes.push({
        id: qId,
        kind: 'quarantined',
        label: humanGuideTitleFromUrl(q.url),
        shortLabel: deriveShortGuideLabel(q.url, ''),
        subtitle: 'Held for Version Check',
        summary:
          'Held back from answers because the page version label is missing, mismatched, or conflicts with another edition.',
        url: q.url,
        orbitR: 0.94,
        radius: 0.028,
        inclination: 0.08,
        ascNode: Number((idx * 0.7).toFixed(3)),
        phase: Number(((idx / Math.max(1, quarantined.length)) * Math.PI * 2 + 0.5).toFixed(3)),
        colorKey: 'quarantined',
        badgeLabel: 'Held for Version Check',
        badgeTone: 'warn',
        lensTags: ['all', 'guides'],
      });
      edges.push({
        id: `edge:sun:${qId}`,
        kind: 'quarantine',
        from: 'sun',
        to: qId,
        dashed: true,
        activePulse: isRunning,
        colorKey: 'quarantined',
        lensTags: ['all', 'guides'],
      });
      curvedLinks.push({
        id: `curve:sun:${qId}`,
        kind: 'quarantine',
        from: 'sun',
        to: qId,
        lift: 0.12,
        dashed: true,
        activePulse: false,
        colorKey: 'quarantined',
        lensTags: ['all', 'guides'],
      });
    });

    return {
      mode: 'standby',
      isRunning,
      isBuiltinShowcase,
      showcaseLabel,
      counts: {
        totalNodes: 1 + nodes.length,
        questions: 0,
        fixes: 0,
        ready: 0,
        info: 0,
        guides: validDocs.length,
        quarantined: quarantined.length,
        patterns: 0,
        products: ALLOWED_PRODUCTS.length,
      },
      sun,
      nodes,
      edges,
      curvedLinks,
      orbitRings,
    };
  }

  // Live Run Universe
  const humanReviews = Array.isArray(run.humanReviews) ? run.humanReviews : [];
  const patterns = synthesizeCrossCasePatterns(ledger, humanReviews);

  const timedOutPart = Number(patterns.timedOutRetryCount) > 0
    ? `, ${patterns.unresolvedCount} needing device or version details, and ${patterns.timedOutRetryCount} timed-out check${patterns.timedOutRetryCount === 1 ? '' : 's'}`
    : `, and ${patterns.unresolvedCount} needing device or version details`;
  const sun = {
    id: 'sun',
    kind: 'sun',
    label: 'Current Analysis',
    shortLabel: 'Current Analysis',
    subtitle: `${patterns.totalUniqueCases} Question${patterns.totalUniqueCases === 1 ? '' : 's'} Analyzed`,
    summary: `Checked ${patterns.totalUniqueCases} question${patterns.totalUniqueCases === 1 ? '' : 's'}: ${patterns.reviewCandidateCount} suggested doc fix${patterns.reviewCandidateCount === 1 ? '' : 'es'}, ${patterns.noChangeCount} already clear${timedOutPart}.`,
    orbitR: 0,
    radius: 0.092,
    inclination: 0,
    ascNode: 0,
    phase: 0,
    colorKey: 'analyzing',
    badgeLabel: formatHumanRunStatus(run.status).label,
    badgeTone: formatHumanRunStatus(run.status).tone,
    lensTags: [...ALL_LENSES],
  };

  const nodes = [];
  const edges = [];
  const curvedLinks = [];
  const orbitRings = [];
  const uniqueGuideUrls = new Set();
  const caseNodeIdByCaseId = new Map();
  const revisionDiffByCaseId = new Map();

  ledger.forEach((c, idx) => {
    const eff = computeEffectiveCaseDisposition(c, humanReviews);
    const timedOut = eff.effectiveDisposition === 'UNRESOLVED' && isTimedOutRetryEntry(c);
    const disp = formatHumanDisposition(timedOut ? 'TIMED_OUT_RETRY' : eff.effectiveDisposition);
    const editTier = classifyEditTier(c, timedOut ? 'TIMED_OUT_RETRY' : eff.effectiveDisposition);
    const liveStatus = classifyLiveStatus({ ...c, effectiveDisposition: eff.effectiveDisposition });
    const isAdHoc = isAdHocSourceUrl(c.forum_url);
    const validCitations = (c.verifiedClaims || []).flatMap((vc) =>
      (vc.citations || []).filter((cit) => cit.valid)
    );
    const hasVerifiedCitations =
      validCitations.length > 0 &&
      c.answerability !== 'INSUFFICIENT' &&
      eff.effectiveDisposition !== 'UNRESOLVED';
    const uniqueCits = [
      ...new Map(validCitations.map((cit) => [`${cit.url}|${cit.quote}`, cit])).values(),
    ];
    const cleanAnswer = sanitizeVisibleDisplayText(c.cautiousAnswer || '');
    const copyableCitedReply = hasVerifiedCitations
      ? `${cleanAnswer}\n\nVerified Zebra TechDocs References:\n` +
        uniqueCits
          .slice(0, 3)
          .map((cit) => `- ${cit.url} — "${cit.quote}"`)
          .join('\n')
      : null;

    // Spread orbits cleanly across 0.42..0.92 with Golden-Angle phyllotaxis (137.5 deg) so adjacent fixes never clump
    const orbitR = Number(
      (ledger.length === 1 ? 0.50 : 0.42 + (idx / (ledger.length - 1)) * 0.50).toFixed(3)
    );
    const caseNodeId = `case:${c.id}`;
    caseNodeIdByCaseId.set(c.id, caseNodeId);
    const revisionDiff = buildRevisionDiffForCase(c, eff);
    revisionDiffByCaseId.set(c.id, revisionDiff);
    orbitRings.push({ orbitR, dashed: false, kind: 'question', caseId: c.id });

    const primaryGuideUrl =
      c.proposedRevisionDraft?.targetUrl ||
      uniqueCits[0]?.url ||
      (c.evidence || []).find((e) => isAdjudicableEvidenceLocal(e))?.url ||
      c.evidence?.[0]?.url ||
      null;

    const caseLabel = sanitizeVisibleDisplayText(
      c.title || (isAdHoc ? 'Single Question' : 'Public Developer Question')
    ).slice(0, 72);
    const patchNote = c.patchNote ? sanitizeVisibleDisplayText(c.patchNote) : null;
    const archiveRedirectNotice = Boolean(c.archiveRedirectNotice);
    const baseSubtitle = formatHumanEditionLabel(c.edition) || 'Official TechDocs Check';
    const subtitleParts = [baseSubtitle];
    if (c.evidenceMatchLevel === 'MINOR_LINE_PATCH') subtitleParts.push('Minor-line match');
    if (archiveRedirectNotice) subtitleParts.push('Archived live redirect');
    const caseNode = {
      id: caseNodeId,
      kind: 'question',
      caseId: c.id,
      productSlug: productFromDocEntry({ product: c.product, url: primaryGuideUrl }),
      isAdHoc,
      label: caseLabel,
      shortLabel: deriveShortQuestionLabel(c, caseLabel),
      subtitle: subtitleParts.join(' · '),
      summary: cleanAnswer || sanitizeVisibleDisplayText(c.missingContext || disp.shortAction),
      patchNote,
      archiveRedirectNotice,
      evidenceMatchLevel: c.evidenceMatchLevel || null,
      quoteSnippet: uniqueCits[0]?.quote ? sanitizeVisibleDisplayText(uniqueCits[0].quote) : null,
      revisionDiff,
      url: primaryGuideUrl,
      sourceUrl: isAdHoc ? null : c.forum_url || null,
      orbitR,
      radius: disp.key === 'fixes' ? 0.052 : 0.045,
      inclination: Number((((idx % 5) - 2) * 0.085).toFixed(3)),
      ascNode: Number(((idx * 1.17) % (Math.PI * 2)).toFixed(3)),
      phase: Number(((idx * 2.3999632297 + 0.42) % (Math.PI * 2)).toFixed(3)),
      dispositionKey: disp.key,
      colorKey: disp.key,
      badgeLabel: disp.label,
      badgeTone: disp.tone,
      editTier,
      liveStatus,
      outcomeStatus: timedOut ? 'TIMED_OUT_RETRY' : eff.effectiveDisposition === 'UNRESOLVED' ? 'NEEDS_DEVICE_INFO' : eff.effectiveDisposition,
      hasVerifiedCitations,
      copyableCitedReply,
      lensTags: ['all', disp.key],
    };
    nodes.push(caseNode);

    // Official Guide Moons orbiting this Question Planet (up to 3 distinct guide pages per case)
    const seenCaseGuideKeys = new Set();
    const caseGuides = [];
    for (const ev of c.evidence || []) {
      if (!ev?.url) continue;
      const gKey = canonicalUrlKey(ev.url);
      if (!gKey || seenCaseGuideKeys.has(gKey)) continue;
      seenCaseGuideKeys.add(gKey);
      uniqueGuideUrls.add(gKey);
      caseGuides.push(ev);
      if (caseGuides.length >= 3) break;
    }

    caseGuides.forEach((ev, mIdx) => {
      const moonId = `guide:${c.id}:${mIdx}`;
      const matchedCit = uniqueCits.find((cit) => canonicalUrlKey(cit.url) === canonicalUrlKey(ev.url));
      nodes.push({
        id: moonId,
        kind: 'guide',
        parentId: caseNodeId,
        caseId: c.id,
        label: humanGuideTitleFromUrl(ev.url, ev.sectionHeading || ''),
        shortLabel: deriveShortGuideLabel(ev.url, ev.sectionHeading || ''),
        subtitle: ev.sourceEdition
          ? `Official Guide · Edition ${formatHumanEditionLabel(ev.sourceEdition)}`
          : 'Official Guide',
        summary: sanitizeVisibleDisplayText(ev.facts || '').slice(0, 220),
        quoteSnippet: matchedCit?.quote ? sanitizeVisibleDisplayText(matchedCit.quote) : null,
        url: ev.url,
        orbitR,
        moonOrbitR: 0.13,
        radius: 0.022,
        inclination: 0.22,
        ascNode: Number((mIdx * 2.1).toFixed(3)),
        phase: Number(((mIdx / Math.max(1, caseGuides.length)) * Math.PI * 2).toFixed(3)),
        colorKey: 'guide',
        badgeLabel: 'Official Guide',
        badgeTone: 'info',
        lensTags: ['all', 'guides'],
      });
      edges.push({
        id: `edge:${caseNodeId}:${moonId}`,
        kind: 'citation',
        from: caseNodeId,
        to: moonId,
        dashed: false,
        activePulse: isRunning,
        colorKey: 'guide',
        lensTags: ['all', 'guides'],
      });
      curvedLinks.push({
        id: `curve:${caseNodeId}:${moonId}`,
        kind: 'citation',
        from: caseNodeId,
        to: moonId,
        lift: 0.14,
        dashed: false,
        activePulse: true,
        colorKey: 'guide',
        lensTags: ['all', 'guides'],
      });
    });
  });

  // Outer Constellation Belt (orbitR: 0.84) for recurring cross-case patterns ONLY
  const recurringPatterns = patterns.patterns.filter(
    (p) => p.patternScope !== 'NO_PATTERN_ESTABLISHED'
  );
  if (recurringPatterns.length > 0) {
    orbitRings.push({ orbitR: 0.84, dashed: false, kind: 'pattern', label: 'Writing Patterns' });
  }
  const seenPatternNodeIds = new Set();
  recurringPatterns.forEach((p, pIdx) => {
    const hp = formatHumanPatternRow(p);
    let patternId = `pattern:${p.rootCauseKey || p.theme || pIdx}`;
    if (seenPatternNodeIds.has(patternId)) patternId = `${patternId}:${pIdx}`;
    seenPatternNodeIds.add(patternId);
    const supportingIds = p.supportingCaseIds || [];
    let patternDiff = null;
    for (const suppCaseId of supportingIds) {
      const candidateDiff = revisionDiffByCaseId.get(suppCaseId);
      if (candidateDiff) {
        patternDiff = { ...candidateDiff };
        break;
      }
    }
    nodes.push({
      id: patternId,
      kind: 'pattern',
      label: hp.themeLabel,
      shortLabel: p.rootCauseKey
        ? truncateShortLabel(hp.themeLabel, 22)
        : HUMAN_THEME_SHORT_LABELS[p.theme] || truncateShortLabel(hp.themeLabel, 22),
      subtitle: `${hp.caseCount} question${hp.caseCount === 1 ? '' : 's'} · ${hp.scopeLabel}`,
      summary: hp.recommendation,
      revisionDiff: patternDiff,
      patternKind: hp.patternKind,
      editTier: hp.editTier,
      orbitR: 0.84,
      radius: 0.036,
      inclination: -0.1,
      ascNode: Number((pIdx * 1.1).toFixed(3)),
      phase: Number(((pIdx / Math.max(1, recurringPatterns.length)) * Math.PI * 2 + 0.2).toFixed(3)),
      colorKey: 'pattern',
      badgeLabel: hp.statusLabel,
      badgeTone: p.approvalStatus === 'HUMAN_CONFIRMED_PATTERN' ? 'ok' : 'warn',
      lensTags: ['all', 'patterns'],
    });
    for (const suppCaseId of supportingIds) {
      const targetNodeId = caseNodeIdByCaseId.get(suppCaseId);
      if (targetNodeId) {
        edges.push({
          id: `edge:${patternId}:${targetNodeId}`,
          kind: 'pattern',
          from: patternId,
          to: targetNodeId,
          dashed: false,
          activePulse: isRunning,
          colorKey: 'pattern',
          lensTags: ['all', 'patterns'],
        });
        curvedLinks.push({
          id: `curve:${patternId}:${targetNodeId}`,
          kind: 'pattern',
          from: patternId,
          to: targetNodeId,
          lift: 0.2,
          dashed: false,
          activePulse: true,
          colorKey: 'pattern',
          lensTags: ['all', 'patterns'],
        });
      }
    }
  });

  // Outer Dashed Quarantined Shield Ring (orbitR: 0.94)
  orbitRings.push({ orbitR: 0.94, dashed: true, kind: 'quarantine', label: 'Version Check Shield' });
  quarantined.forEach((q, idx) => {
    const qId = `quarantine:${idx}`;
    nodes.push({
      id: qId,
      kind: 'quarantined',
      label: humanGuideTitleFromUrl(q.url),
      shortLabel: deriveShortGuideLabel(q.url, ''),
      subtitle: 'Held for Version Check',
      summary:
        'Held back from answers because the page version label is missing, mismatched, or conflicts with another edition.',
      url: q.url,
      orbitR: 0.94,
      radius: 0.028,
      inclination: 0.08,
      ascNode: Number((idx * 0.7).toFixed(3)),
      phase: Number(((idx / Math.max(1, quarantined.length)) * Math.PI * 2 + 0.5).toFixed(3)),
      colorKey: 'quarantined',
      badgeLabel: 'Held for Version Check',
      badgeTone: 'warn',
      lensTags: ['all', 'guides'],
    });
    edges.push({
      id: `edge:sun:${qId}`,
      kind: 'quarantine',
      from: 'sun',
      to: qId,
      dashed: true,
      activePulse: isRunning,
      colorKey: 'quarantined',
      lensTags: ['all', 'guides'],
    });
    curvedLinks.push({
      id: `curve:sun:${qId}`,
      kind: 'quarantine',
      from: 'sun',
      to: qId,
      lift: 0.12,
      dashed: true,
      activePulse: false,
      colorKey: 'quarantined',
      lensTags: ['all', 'guides'],
    });
  });

  disambiguateDuplicateGuideLabels(nodes);

  return {
    mode: 'live',
    isRunning,
    isBuiltinShowcase,
    showcaseLabel,
    counts: {
      totalNodes: 1 + nodes.length,
      questions: ledger.length,
      fixes: patterns.reviewCandidateCount,
      ready: patterns.noChangeCount,
      info: patterns.needsDeviceInfoCount,
      timedOut: patterns.timedOutRetryCount,
      guides: uniqueGuideUrls.size,
      quarantined: quarantined.length,
      patterns: patterns.establishedCandidatePatterns,
      allPatternGroups: patterns.patterns.length,
      products: ALLOWED_PRODUCTS.length,
    },
    sun,
    nodes,
    edges,
    curvedLinks,
    orbitRings,
  };
}
