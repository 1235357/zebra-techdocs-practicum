// True event-driven autonomous Google Swarm runtime (v1.2.1).
// Single shared runtime registry, shadow-cache + serialized write-through queue,
// live hardened WakeEngine, real LLM @coordinator, blind sharded @verifier-1..v,
// sequential #review debate, @writer LLM w/ 6-rule anti-fluff gate, single-pass @patterns,
// post-completion interactive follow-up mode, and lossless runRecord bridge.
// Pure ES module: zero DOM globals required.

import {
  ALLOWED_PRODUCTS,
  ANSWERABILITY_VALUES,
  CANONICAL_DRAFT_PREFIX,
  CORE_TASK_ANSWERABILITY_VALUES,
  DOMAIN_SKILL_CATALOG_VERSION,
  HUMAN_FIND_APPLY_VALUES,
  PRIMARY_THEMES,
  ROOT_CAUSE_KEYS,
  SHARED_DATA_BOUNDARY_RULE,
  SLUG_TO_CANONICAL_PRODUCT,
  WRITER_ACTION_VALUES,
  WRITER_EDIT_TYPES,
  buildAdHocAuthorRecords,
  buildHarnessCaseBatch,
  classifyEditTier,
  classifyLiveStatus,
  computeSkillCatalogDigest,
  detectQuestionEditionMismatch,
  extractJsonPayload,
  getAllCaseEvidence,
  isAdHocSourceUrl,
  isAdjudicableEvidence,
  isSubstantiveQuote,
  isTimedOutRetryEntry,
  mapNormalizedQuoteToRawOffsets,
  normalizeAdHocQuestions,
  prepareColdCasePromptPayload,
  redactQuestionForLlm,
  synthesizeCrossCasePatterns,
  verifyCaseClaimsAgainstEvidence,
  verifyProposedRevisionDraft,
} from '../domain-skills.mjs';
import { ALL_RULE_IDS, extractLintInputFromHtml, lintOfficialGuideText } from '../doc-linter.mjs';

const VALID_DOC_LINTER_RULE_ID_SET = new Set(ALL_RULE_IDS);
import {
  fetchPublicForumHtml,
  normalizeForumUrl,
} from '../forum-author-intake.mjs';
import {
  createHookRunner,
  normalizeHookConfig,
  scrubSensitiveText,
} from '../harness-hooks.mjs';
import { STAGE_ORDER } from '../harness-run-store.mjs';
import {
  listDocSections,
  readDocSection,
  searchDocSections,
  splitSections,
} from '../intent-section-selection.mjs';
import {
  PROVIDER_PRESETS,
  canSendApiKeyToEndpoint,
  classifyProviderFailure,
  invokeChatCompletion,
  isPermittedEndpointUrl,
  validateProviderConfig,
} from '../llm-provider.mjs';
import {
  admitOrQuarantineOfficialHtml,
  fetchOfficialHtml,
  officialLocator,
} from '../official-document-intake.mjs';
import { scoutOfficialDocsForForumAuthors } from '../techdocs-scout.mjs';
import { computeWordDiffTokens } from '../word-diff.mjs';
import {
  DEFAULT_CHANNELS,
  DEFAULT_HELPER_CAP,
  DEFAULT_LIVE_WORKER_CAP,
  MAX_POST_BYTES,
  buildSwarmViewSummary,
  createRateLimiter,
  createSwarmStore,
  forkSwarmFromCheckpoint as forkSwarmSnapshotFromCheckpoint,
  formatLocalTimestamp,
  isAutomatedCheckMember,
  isCaseAuditMember,
  isPublicSwarmRecord,
  isVerifierOrColdRole,
  neutralizeUntrustedMentions,
  parseMentions,
  projectBoardMessage,
  projectRosterMember,
  sanitizeVisibleDisplayText,
  validateWorkerName,
} from './swarm-board.mjs';
import {
  EVENT_MESSAGES_APPENDED,
  EVENT_ROSTER_CHANGED,
  createQuotaPauseTracker,
  createWakeEngine,
  isReachable,
  stateOf,
} from './swarm-wake.mjs';
import {
  buildFallbackToolPrompt,
  executeSwarmTool,
  getAllowedToolNamesForRole,
  getToolDefinitionsForRole,
  parseFallbackToolCalls,
} from './swarm-tools.mjs';

export const VALID_WORKFLOW_MODES = Object.freeze(['zebra_audit', 'generic']);
export const MAX_TAB_SCREENSHOT_BYTES = 350_000;
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

export async function captureOptionalTabScreenshot({
  tabsApi = globalThis.chrome?.tabs,
  windowId = null,
  format = 'jpeg',
  quality = 55,
  maxBytes = MAX_TAB_SCREENSHOT_BYTES,
} = {}) {
  if (!tabsApi || typeof tabsApi.captureVisibleTab !== 'function') {
    return {
      ok: false,
      errorCode: 'CAPTURE_UNAVAILABLE',
      provenance: 'EVIDENCE_CARD_PREVIEW',
      label: 'Evidence Card Preview',
    };
  }
  try {
    const safeFormat = format === 'png' ? 'png' : 'jpeg';
    const opts = safeFormat === 'jpeg'
      ? { format: 'jpeg', quality: Math.max(20, Math.min(90, Number(quality) || 55)) }
      : { format: 'png' };
    const dataUrl = await Promise.resolve(tabsApi.captureVisibleTab(windowId, opts));
    if (typeof dataUrl !== 'string' || !SAFE_DATA_IMAGE_RE.test(dataUrl)) {
      return {
        ok: false,
        errorCode: 'CAPTURE_INVALID_DATA',
        provenance: 'EVIDENCE_CARD_PREVIEW',
        label: 'Evidence Card Preview',
      };
    }
    if (dataUrl.length > maxBytes) {
      return {
        ok: false,
        errorCode: 'CAPTURE_TOO_LARGE',
        provenance: 'EVIDENCE_CARD_PREVIEW',
        label: 'Evidence Card Preview',
      };
    }
    return {
      ok: true,
      dataUrl,
      provenance: 'LIVE_TAB_CAPTURE',
      label: 'Live Tab Capture',
      capturedAt: formatLocalTimestamp(),
    };
  } catch (err) {
    return {
      ok: false,
      errorCode: 'CAPTURE_FAILED',
      error: String(err?.message || 'Tab capture declined or unavailable.'),
      provenance: 'EVIDENCE_CARD_PREVIEW',
      label: 'Evidence Card Preview',
    };
  }
}

export function resolveDispatchRoute({ workflowMode = 'zebra_audit', memberName = '', role = 'worker', isDm = false } = {}) {
  if (isDm && memberName !== 'coordinator') return 'dm';
  if (workflowMode === 'generic') {
    return (memberName === 'coordinator' || role === 'coordinator')
      ? 'generic_coordinator'
      : 'generic_worker';
  }
  if (memberName === 'coordinator' || role === 'coordinator') return 'coordinator';
  if (memberName === 'scout' || role === 'scout') return 'scout';
  if (memberName === 'docs' || role === 'docs') return 'docs';
  if (memberName === 'writer' || role === 'writer') return 'writer';
  if (memberName === 'patterns' || role === 'patterns') return 'patterns';
  if (role === 'verifier' || isVerifierName(memberName)) return 'verifier';
  if (CASE_WORKER_NAME_RE.test(memberName)) return 'case_worker';
  if (role === 'worker') return 'generic_worker';
  return 'none';
}

export function chunkCasesForWaves(items = [], waveSize = 12) {
  const list = Array.isArray(items) ? items : [];
  const size = Math.max(1, Math.min(15, Number.isInteger(waveSize) ? waveSize : 12));
  const waves = [];
  for (let i = 0; i < list.length; i += size) {
    waves.push(list.slice(i, i + size));
  }
  return waves;
}

export function resolveScaledSwarmTimeoutMs({
  maxCases = 10,
  explicitTimeoutMs = null,
  waveSize = 12,
} = {}) {
  const explicit = Number(explicitTimeoutMs);
  if (Number.isFinite(explicit) && explicit > 0) {
    return Math.round(explicit);
  }
  const safeCases = Math.max(1, Math.min(100, Number(maxCases) || 10));
  const waveCount = Math.max(1, Math.ceil(safeCases / Math.max(1, Math.min(15, waveSize))));
  return Math.max(SWARM_RUNTIME_DEFAULTS.overallSwarmTimeoutMs, waveCount * 600000);
}

export const SWARM_RUNTIME_DEFAULTS = Object.freeze({
  maxTurnsPerWake: 6,
  maxTotalLlmCalls: 220,
  maxCoordinatorTurns: 60,
  turnTimeoutMs: 90000,
  toolTimeoutMs: 30000,
  overallSwarmTimeoutMs: 900000,
  maxMalformedJsonRetries: 2,
  maxPeerRounds: 2,
  maxFollowUpTurns: 6,
  maxFollowUpCalls: 24,
  followUpTtlMs: 900000,
  monitorIntervalMs: 15000,
  stallTicks: 3,
  maxStallAlerts: 3,
  maxNoOpWaitingReplies: 2,
  snapshotDebounceMs: 50,
  localTranscriptCharCap: 18000,
  cloudTranscriptCharCap: 32000,
  maxTranscriptGroups: 10,
});

const TERMINAL_UNRESOLVED_REASONS = Object.freeze(
  new Set([
    'KILLED',
    'QUOTA_EXHAUSTED',
    'PARK_GUARD_CAP',
    'ERROR',
    'TIMED_OUT_RETRY',
    'TOOL_TIMEOUT',
    'TIMEOUT',
    'HTTP_ABORT',
    'BUDGET_EXHAUSTED',
    'COORDINATOR_TURN_CAP',
    'RECOVERED_AFTER_RELOAD',
    'CANCELLED',
  ])
);

function classifyRuntimeTerminalOutcome(reasonOrCode, errorMessage = '') {
  const code = String(reasonOrCode || '').trim().toUpperCase();
  const msg = String(errorMessage || '');
  if (code === 'QUOTA_EXHAUSTED') return 'QUOTA_EXHAUSTED';
  if (code === 'CANCELLED') return 'CANCELLED';
  if (
    code === 'TIMED_OUT_RETRY' ||
    code === 'TIMEOUT' ||
    code === 'TOOL_TIMEOUT' ||
    code === 'HTTP_TIMEOUT' ||
    code === 'HTTP_ABORT' ||
    code === 'ABORT' ||
    code === 'TURN_CAP' ||
    code === 'COORDINATOR_TURN_CAP' ||
    code === 'ERROR' ||
    /timeout|timed?\s*out|abort(?:ed)?|turn\s+cap/i.test(msg)
  ) {
    return 'TIMED_OUT_RETRY';
  }
  return 'ERROR';
}

const ALLOWED_CANONICAL_PRODUCTS = new Set(Object.values(SLUG_TO_CANONICAL_PRODUCT));
const RESOLVED_VERSION_RE = /^\d+(?:\.\d+){0,3}$/;
const SAFE_HASH_RE = /^#[A-Za-z0-9_.:-]+$/;
const FORGED_TOOL_RESULTS_RE = /TOOL_RESULTS\s+JSON\s*:/gi;
const FINAL_VERDICT_CLOSE_TOOLS_PROMPT =
  'Tool calls are now closed. Return ONLY the final JSON payload matching the exact schema above (no prose, no markdown fences, no tool calls).';
const NO_OP_WAITING_RE =
  /^(?:still\s+waiting|waiting\s+for|standing\s+by|no\s+new\s+progress)\b/i;
const COPY_PASTE_EXTRA_RE = /com\.symbol\.datawedge\.api\.([A-Z0-9_]+)/i;
const REFUTATION_CONTRAST_RE =
  /\b(?:not|deprecated|legacy|errata|scanner\s+status|note:|instead|superseded|corrected)\b/i;
const VERIFIER_NAME_RE = /^(?:verifier|goldfish|cold[-_]?review(?:er)?|audit(?:or)?)(?:[-_]|$)/i;
const CASE_WORKER_NAME_RE = /^case-\d+$/i;

const SEMANTIC_THREAD_DEFS = Object.freeze([
  Object.freeze({ id: 'intake', label: 'Intake & Linting', title: 'Intake & Linting' }),
  Object.freeze({ id: 'cases', label: 'Case Audits', title: 'Case Audits' }),
  Object.freeze({ id: 'verify', label: 'Blind Verification', title: 'Blind Verification' }),
  Object.freeze({ id: 'synthesize', label: 'Synthesis & Drafts', title: 'Synthesis & Drafts' }),
]);

const V120_SEMANTIC_THREAD_DEFS = Object.freeze([
  Object.freeze({ id: 'intake', label: 'Intake & Fetch', title: 'Intake & Fetch' }),
  Object.freeze({ id: 'lint', label: '10-Rule Offline Lint', title: '10-Rule Offline Lint' }),
  Object.freeze({ id: 'cases', label: 'Grounded Case Analysis', title: 'Grounded Case Analysis' }),
  Object.freeze({ id: 'verify', label: 'Blind Cold Verification', title: 'Blind Cold Verification' }),
  Object.freeze({ id: 'synthesize', label: 'Pattern Synthesis', title: 'Pattern Synthesis' }),
]);

function getThreadDefsForSwarm(swarmCtx) {
  return swarmCtx?.fastHybrid ? V120_SEMANTIC_THREAD_DEFS : SEMANTIC_THREAD_DEFS;
}

const PREPACK_STOPWORDS = new Set([
  'that', 'this', 'with', 'from', 'have', 'does', 'what', 'when', 'where', 'which',
  'will', 'your', 'about', 'there', 'their', 'into', 'only', 'also', 'been', 'were',
  'zebra', 'techdocs', 'guide', 'page', 'docs', 'using', 'used', 'need', 'want',
]);

export function buildPrepackedCaseExcerpts(
  caseItem,
  officialDocsByDigest,
  advisories = [],
  { maxSections = 4, maxTotalChars = 3400 } = {}
) {
  if (!caseItem || !(officialDocsByDigest instanceof Map)) return [];
  const digests = [...new Set([
    ...(Array.isArray(caseItem.candidateDocDigests) ? caseItem.candidateDocDigests : []),
    ...(Array.isArray(caseItem.evidence) ? caseItem.evidence.map(e => e?.sourceDigest).filter(Boolean) : []),
  ])];
  if (digests.length === 0) return [];

  const qText = `${caseItem.title || ''} ${caseItem.question || ''}`.toLowerCase();
  const qTokens = [...new Set(
    qText
      .split(/[^a-z0-9_]+/)
      .filter(tok => tok.length >= 4 && !PREPACK_STOPWORDS.has(tok))
  )].slice(0, 18);

  const existingByAnchor = new Map();
  for (const ev of Array.isArray(caseItem.evidence) ? caseItem.evidence : []) {
    if (!ev?.sourceDigest) continue;
    const hashIdx = String(ev.url || '').indexOf('#');
    const anc = hashIdx >= 0 ? normalizeAnchorSlug(String(ev.url).slice(hashIdx + 1)) : '';
    const key = `${ev.sourceDigest}::${anc || normalizeAnchorSlug(ev.sectionHeading || '')}`;
    if (!existingByAnchor.has(key)) existingByAnchor.set(key, ev);
  }
  const existingSuppIds = new Set(
    (Array.isArray(caseItem.supplementaryEvidence) ? caseItem.supplementaryEvidence : [])
      .map(e => e?.id)
      .filter(Boolean)
  );
  const advList = Array.isArray(advisories) ? advisories : [];

  const HEADING_GENERIC_PREPACK_TOKENS = new Set([
    'datawedge', 'stagenow', 'enterprise', 'browser', 'emdk', 'android', 'xamarin', 'ehs',
    'parameters', 'parameter', 'output', 'input', 'config', 'set_config', 'get_config',
    'intent', 'guide', 'configure', 'every', 'after',
  ]);
  const scored = [];
  for (const digest of digests) {
    const doc = officialDocsByDigest.get(digest);
    if (!doc) continue;
    const sections = splitSections(doc);
    const digest6 = String(digest).slice(0, 6) || '000000';
    for (let sIdx = 0; sIdx < sections.length; sIdx += 1) {
      const sec = sections[sIdx];
      const joined = (Array.isArray(sec.blocks) ? sec.blocks : []).join('\n').trim();
      if (!joined) continue;
      const heading = String(sec.heading || '').trim();
      const headingLower = heading.toLowerCase();
      const ancSlug = normalizeAnchorSlug(sec.anchor || heading || 'intro');
      const lowerAll = `${heading}\n${joined}`.toLowerCase();

      let topicScore = 0;
      const matchedAdv = advList.filter(a => {
        if (a?.sourceDigest && a.sourceDigest !== digest) return false;
        const aAnc = normalizeAnchorSlug(a?.anchor || a?.sectionHeading || '');
        if (aAnc && ancSlug && aAnc === ancSlug) return true;
        const vq = String(a?.verbatimEvidence || '').trim();
        return vq.length >= 12 && mapNormalizedQuoteToRawOffsets(joined, vq).matched;
      });
      let kwHits = 0;
      for (const tok of qTokens) {
        if (headingLower.includes(tok)) {
          topicScore += HEADING_GENERIC_PREPACK_TOKENS.has(tok) ? 8 : 28;
        }
        if (lowerAll.includes(tok)) kwHits += 1;
      }
      topicScore += Math.min(45, kwHits * 9);
      const evKey = `${digest}::${ancSlug}`;
      const existingEv = existingByAnchor.get(evKey) || null;
      if (existingEv) topicScore += 24;
      if (/\b(?:return\s*values?|parameters?|example|code|syntax|usage|overview|target\s*uri|file\s*action|extra|intent)\b/i.test(heading)) {
        topicScore += 18;
      }
      if (sIdx === 0) topicScore += 6;

      const hasHighAdv = matchedAdv.some(a => a?.severity === 'HIGH');
      const advBonus = hasHighAdv ? 70 : matchedAdv.length > 0 ? 22 : 0;
      const score = topicScore + advBonus;

      scored.push({
        score,
        topicScore,
        hasHighAdv,
        matchedAdv,
        sIdx,
        doc,
        digest,
        digest6,
        sec,
        heading,
        anchor: sec.anchor || null,
        joined,
        existingEv,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.sIdx - b.sIdx);
  const cap = Math.max(1, maxSections);
  let picked;
  if (scored.length <= cap) {
    picked = scored;
  } else {
    const byTopic = [...scored].sort(
      (a, b) => b.topicScore - a.topicScore || b.score - a.score || a.sIdx - b.sIdx
    );
    const hasAnyHighAdv = scored.some(x => x.hasHighAdv);
    const topicSlots = Math.max(1, hasAnyHighAdv ? cap - 1 : cap);
    picked = [];
    const seenPick = new Set();
    const pickKey = x => `${x.digest}::${x.sIdx}`;
    for (const item of byTopic) {
      if (picked.length >= topicSlots) break;
      const k = pickKey(item);
      if (seenPick.has(k)) continue;
      seenPick.add(k);
      picked.push(item);
    }
    if (hasAnyHighAdv && !picked.some(x => x.hasHighAdv)) {
      const topHigh = scored.find(x => x.hasHighAdv && !seenPick.has(pickKey(x)));
      if (topHigh) {
        seenPick.add(pickKey(topHigh));
        picked.push(topHigh);
      }
    }
    for (const item of scored) {
      if (picked.length >= cap) break;
      const k = pickKey(item);
      if (seenPick.has(k)) continue;
      seenPick.add(k);
      picked.push(item);
    }
  }
  if (picked.length === 0) return [];

  const perSectionCap = Math.max(480, Math.floor(maxTotalChars / picked.length));
  let budgetLeft = maxTotalChars;
  const out = [];

  if (!Array.isArray(caseItem.supplementaryEvidence)) {
    caseItem.supplementaryEvidence = [];
  }

  for (const item of picked) {
    if (budgetLeft <= 120) break;
    const searchable = item.joined.slice(0, 4000);
    const takeLen = Math.min(perSectionCap, budgetLeft, searchable.length);
    let bestStart = 0;
    if (searchable.length > takeLen) {
      const candidates = [0];
      for (let pos = 240; pos < searchable.length - takeLen; pos += 240) {
        candidates.push(pos);
      }
      candidates.push(searchable.length - takeLen);
      let bestWinScore = -1;
      for (const st of candidates) {
        const winLower = searchable.slice(st, st + takeLen).toLowerCase();
        let ws = st === 0 ? 4 : 0;
        for (const tok of qTokens) {
          if (winLower.includes(tok)) {
            ws += HEADING_GENERIC_PREPACK_TOKENS.has(tok) ? 5 : 20;
          }
        }
        for (const a of item.matchedAdv || []) {
          const vq = String(a?.verbatimEvidence || '').trim().toLowerCase();
          if (vq.length >= 12 && winLower.includes(vq.slice(0, 32))) ws += 25;
        }
        if (ws > bestWinScore) {
          bestWinScore = ws;
          bestStart = st;
        }
      }
    }
    const snippet = searchable.slice(bestStart, bestStart + takeLen);
    budgetLeft -= snippet.length;

    const firstBlkIdx = item.sec.blockIndices?.[0] ?? 0;
    const docBlockIndices = Array.isArray(item.sec.blockIndices)
      ? [...item.sec.blockIndices]
      : [firstBlkIdx];
    const url = item.anchor ? `${item.doc.url}#${item.anchor}` : item.doc.url;

    const evidenceId = item.existingEv?.id || `DOC-${item.digest6}-${firstBlkIdx}`;
    if (!item.existingEv && !existingSuppIds.has(evidenceId)) {
      const sourceScope =
        caseItem.evidenceMatchLevel === 'MINOR_LINE_PATCH'
          ? 'MINOR_LINE_PATCH'
          : caseItem.hasExactEditionEvidence
          ? 'EXACT_EDITION_CANDIDATE'
          : 'FAMILY_OR_MISSING';
      caseItem.supplementaryEvidence.push({
        id: evidenceId,
        url,
        facts: item.joined.slice(0, 4000),
        sourceScope,
        sourceDigest: item.digest,
        sourceEdition: item.doc.edition,
        product: item.doc.product,
        sectionHeading: item.heading.slice(0, 160),
        truncated: item.joined.length > 4000,
        supplementary: true,
        prepacked: true,
        excerptLocator: {
          sectionIndex: item.sIdx,
          blockIndex: firstBlkIdx,
          docBlockIndex: firstBlkIdx,
          docBlockIndices,
          start: 0,
          end: Math.min(item.joined.length, 4000),
        },
      });
      existingSuppIds.add(evidenceId);
    }

    out.push({
      evidenceId,
      docId: item.digest6,
      docDigest: item.digest,
      edition: item.doc.edition,
      url,
      anchor: item.anchor,
      sectionHeading: item.heading.slice(0, 160),
      facts: snippet,
      truncated: item.joined.length > snippet.length,
    });
  }

  return out;
}

const SHARED_RUNTIME_REGISTRY = new Map();

function utf8ByteLength(str) {
  return new TextEncoder().encode(String(str ?? '')).byteLength;
}

function baseMemberNameOf(key) {
  const s = String(key || '');
  const idx = s.indexOf('::');
  return idx >= 0 ? s.slice(0, idx) : s;
}

function isVerifierName(name) {
  return VERIFIER_NAME_RE.test(String(name || '').trim());
}

function cleanInputLines(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(x => String(x || '').trim()).filter(Boolean))];
}

function normalizeAnchorSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^#/, '')
    .replace(/[^a-z0-9]/g, '');
}

function safeStripFragmentForOfficialLocator(rawUrl) {
  const s = String(rawUrl || '').trim();
  const hashIdx = s.indexOf('#');
  if (hashIdx >= 0) {
    const hash = s.slice(hashIdx);
    if (!SAFE_HASH_RE.test(hash)) {
      throw new Error('Invalid fragment identifier in official TechDocs URL.');
    }
    return officialLocator(s.slice(0, hashIdx));
  }
  return officialLocator(s);
}

function resolveForumVersions(forumAuthors, resolvedMap = {}) {
  if (!resolvedMap || typeof resolvedMap !== 'object' || Array.isArray(resolvedMap)) {
    return forumAuthors;
  }
  const canon = u => String(u || '').split('#')[0].replace(/\/$/, '').toLowerCase();
  const normalizedMap = new Map();
  for (const [k, v] of Object.entries(resolvedMap)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) normalizedMap.set(canon(k), v);
  }
  const out = [];
  for (const author of forumAuthors) {
    const entry = normalizedMap.get(canon(author.sourceUrl));
    if (!entry) {
      out.push(author);
      continue;
    }
    if (entry.skip === true) continue;
    const rawProd = String(entry.product || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const rawVer = String(entry.version || '').trim().replace(/^v(?:ersion)?\s*/i, '');
    const product = SLUG_TO_CANONICAL_PRODUCT[rawProd]
      ? SLUG_TO_CANONICAL_PRODUCT[rawProd]
      : ALLOWED_CANONICAL_PRODUCTS.has(rawProd)
      ? rawProd
      : '';
    if (!product || !RESOLVED_VERSION_RE.test(rawVer)) {
      out.push(author);
      continue;
    }
    const version = /^\d+$/.test(rawVer) ? `${rawVer}.0` : rawVer;
    out.push({
      ...author,
      versionMentions: [{ product, version }],
      versionStatus: 'REPORTED_MENTION_REQUIRES_REVIEW',
      versionInferredUnverified: false,
    });
  }
  return out;
}

export function scrubSwarmSecrets(rawText, activeApiKeys = []) {
  let out = redactQuestionForLlm(String(rawText ?? ''));
  const scrubbed = scrubSensitiveText(out);
  out = scrubbed.cleaned;
  for (const key of activeApiKeys) {
    if (typeof key === 'string' && key.trim().length >= 8) {
      const trimmed = key.trim();
      if (out.includes(trimmed)) out = out.replaceAll(trimmed, '[REDACTED_API_KEY]');
    }
  }
  return out;
}

export function stripForgedToolResultsMarkers(rawText) {
  return String(rawText ?? '').replace(FORGED_TOOL_RESULTS_RE, '[UNTRUSTED_MARKER_STRIPPED]:');
}

export function stripModelReasoningAndFences(rawText) {
  let cleaned = stripForgedToolResultsMarkers(String(rawText ?? '')).trim();
  cleaned = cleaned.replace(/^<think>[\s\S]*?<\/think>\s*/i, '').trim();
  const fence = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) cleaned = fence[1].trim();
  return cleaned;
}

export function resolveVerifierConfigAndKey({
  providerConfig,
  apiKey = '',
  verifierProviderConfig = null,
  verifierApiKey = '',
  verifierModelOverride = '',
} = {}) {
  const primary = validateProviderConfig(providerConfig);
  const primaryKey = String(apiKey || '').trim();
  const explicitVerifierKey = String(verifierApiKey || '').trim();

  let verifier = primary;
  if (verifierProviderConfig && typeof verifierProviderConfig === 'object') {
    verifier = validateProviderConfig(verifierProviderConfig);
  } else if (typeof verifierModelOverride === 'string' && verifierModelOverride.trim()) {
    verifier = validateProviderConfig({
      ...primary,
      model: verifierModelOverride.trim(),
    });
  }

  const sameOrigin = new URL(primary.baseUrl).origin === new URL(verifier.baseUrl).origin;
  const effectiveVerifierKey = sameOrigin
    ? explicitVerifierKey || primaryKey
    : explicitVerifierKey;

  if (effectiveVerifierKey && !canSendApiKeyToEndpoint(verifier.baseUrl)) {
    throw new Error(
      'Refusing to send a verifier API key over plaintext HTTP outside loopback hosts.'
    );
  }

  return {
    primary,
    verifier,
    primaryApiKey: primaryKey,
    verifierApiKey: effectiveVerifierKey,
    sameOrigin,
    isCrossModel: verifier.model !== primary.model || verifier.baseUrl !== primary.baseUrl,
  };
}

function emptyWakeStats() {
  return {
    eventsProcessed: 0,
    ringsDelivered: 0,
    parksCompleted: 0,
    parkBlocks: 0,
    parkGuardCaps: 0,
    quotaPauses: 0,
    stallAlerts: 0,
    lastRingAt: null,
    lastParkAt: null,
  };
}

function safeStr(value, maxLen = 0) {
  let out = '';
  try {
    if (value === null || value === undefined) out = '';
    else if (typeof value === 'string') out = value;
    else if (typeof value === 'symbol') out = value.description ? String(value.description) : '';
    else out = String(value);
  } catch {
    out = '';
  }
  return maxLen > 0 ? out.slice(0, maxLen) : out;
}

function safeJsonStringify(value) {
  try {
    const out = JSON.stringify(value);
    return typeof out === 'string' ? out : 'null';
  } catch (err) {
    return JSON.stringify({
      ok: false,
      errorCode: 'SERIALIZATION_ERROR',
      error: safeStr(err?.message || 'Unable to serialize tool payload', 200),
    });
  }
}

function withTimeout(promise, ms, code = 'TOOL_TIMEOUT') {
  const limit = Math.max(10, Number(ms) || 30000);
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${code} after ${limit}ms`);
      err.code = code;
      reject(err);
    }, limit);
  });
  return Promise.race([Promise.resolve(promise), timeoutPromise]).finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}

function recordRuntimeError(swarmCtx, entry) {
  if (!swarmCtx || !Array.isArray(swarmCtx.runtimeErrors)) return;
  swarmCtx.runtimeErrors.push({
    memberName: safeStr(entry?.memberName || 'runtime', 64),
    tool: entry?.tool ? safeStr(entry.tool, 64) : null,
    errorCode: safeStr(entry?.errorCode || 'RUNTIME_ERROR', 64),
    error: safeStr(entry?.error || 'Unknown runtime error', 300),
    time: formatLocalTimestamp(),
  });
  if (swarmCtx.runtimeErrors.length > 100) {
    swarmCtx.runtimeErrors.splice(0, swarmCtx.runtimeErrors.length - 100);
  }
}

export function lintCachedOfficialDoc(doc, rawHtml = '', parserDoc = null) {
  if (typeof rawHtml === 'string' && rawHtml.trim().length > 0) {
    const extracted = extractLintInputFromHtml(
      rawHtml,
      safeStr(doc?.url || ''),
      parserDoc || undefined
    );
    return lintOfficialGuideText(extracted);
  }
  const blocks = Array.isArray(doc?.blocks) ? doc.blocks : [];
  const bodyText = blocks.map(b => String(b?.text || '')).join('\n');
  const codeSnippets = blocks
    .filter(b => b?.tag === 'PRE')
    .map(b => String(b?.text || ''));
  return lintOfficialGuideText({
    bodyText,
    codeSnippets,
    hasHtmlSource: false,
  });
}

function findOwningDocBlock(fullDoc, verbatimQuote, ruleId = '') {
  const blocks = Array.isArray(fullDoc?.blocks) ? fullDoc.blocks : [];
  const sections = blocks.length > 0 ? splitSections(fullDoc) : [];
  const q = String(verbatimQuote || '').trim();
  const extraMatch = ruleId === 'copy-pasted-return-mismatch' ? q.match(COPY_PASTE_EXTRA_RE) : null;
  const extraKey = extraMatch ? `com.symbol.datawedge.api.${extraMatch[1]}`.toUpperCase() : '';

  for (let sIdx = 0; sIdx < sections.length; sIdx += 1) {
    const sec = sections[sIdx];
    const joined = sec.blocks.join('\n');
    if (
      (q && mapNormalizedQuoteToRawOffsets(joined, q).matched) ||
      (extraKey && joined.toUpperCase().includes(extraKey))
    ) {
      let blkIdx = sec.blockIndices?.[0] ?? 0;
      let blkText = sec.blocks[0] || joined;
      for (let i = 0; i < sec.blocks.length; i += 1) {
        if (
          (q && mapNormalizedQuoteToRawOffsets(sec.blocks[i], q).matched) ||
          (extraKey && sec.blocks[i].toUpperCase().includes(extraKey))
        ) {
          blkIdx = sec.blockIndices?.[i] ?? i;
          blkText = sec.blocks[i];
          break;
        }
      }
      return {
        sectionIndex: sIdx,
        docBlockIndex: blkIdx,
        anchor: sec.anchor || null,
        heading: sec.heading || '',
        text: blkText.slice(0, 1100),
        sectionText: joined.slice(0, 1100),
      };
    }
  }
  for (let i = 0; i < blocks.length; i += 1) {
    const t = String(blocks[i]?.text || '');
    if (q && mapNormalizedQuoteToRawOffsets(t, q).matched) {
      return {
        sectionIndex: null,
        docBlockIndex: i,
        anchor: blocks[i]?.anchor || null,
        heading: '',
        text: t.slice(0, 1100),
        sectionText: t.slice(0, 1100),
      };
    }
  }
  return null;
}

export function mapLinterFindingsToCaseEvidence(findings, docDigest, caseItem) {
  const mapped = [];
  const evidence = Array.isArray(caseItem?.evidence) ? caseItem.evidence : [];
  const relevantEvidence = docDigest
    ? evidence.filter(ev => ev.sourceDigest === docDigest)
    : evidence;
  if (!relevantEvidence.length) return mapped;

  for (const f of findings || []) {
    if (f?.severity !== 'HIGH' && f?.severity !== 'MEDIUM') continue;
    const rawQuote = String(f.verbatimEvidence || '').trim();
    let matchedEv = null;
    for (const ev of relevantEvidence) {
      if (mapNormalizedQuoteToRawOffsets(ev.facts, rawQuote).matched) {
        matchedEv = ev;
        break;
      }
      const combined = `${ev.sectionHeading || ''}\n${ev.facts || ''}`;
      if (mapNormalizedQuoteToRawOffsets(combined, rawQuote).matched) {
        matchedEv = ev;
        break;
      }
    }
    if (!matchedEv && f.ruleId === 'copy-pasted-return-mismatch') {
      const extraMatch = rawQuote.match(COPY_PASTE_EXTRA_RE);
      const extraKey = extraMatch ? `com.symbol.datawedge.api.${extraMatch[1]}` : '';
      if (extraKey) {
        matchedEv =
          relevantEvidence.find(
            ev =>
              /return\s+values?/i.test(String(ev.sectionHeading || '')) &&
              String(ev.facts || '').toUpperCase().includes(extraKey.toUpperCase())
          ) ||
          relevantEvidence.find(ev =>
            String(ev.facts || '').toUpperCase().includes(extraKey.toUpperCase())
          ) ||
          null;
      }
    }
    if (!matchedEv) continue;
    mapped.push({
      ruleId: f.ruleId,
      severity: f.severity,
      title: String(f.title || ''),
      detail: String(f.detail || ''),
      suggestedAction: String(f.suggestedAction || ''),
      evidenceId: matchedEv.id,
      sectionHeading: String(matchedEv.sectionHeading || ''),
      sourceDigest: matchedEv.sourceDigest || docDigest || '',
      verbatimEvidence: rawQuote,
    });
  }
  return mapped;
}

export function mapAllDocLinterAdvisories(findings, fullDoc, caseItem) {
  const digest = String(fullDoc?.digest || '');
  const digest6 = digest.slice(0, 6) || '000000';
  const mappedInCase = mapLinterFindingsToCaseEvidence(findings, digest, caseItem);
  const advisories = [...mappedInCase];
  const supplementaryEvidence = [];
  const seenSuppIds = new Set();

  const coveredKeys = new Set(
    mappedInCase.map(a => `${a.ruleId}|${a.verbatimEvidence.slice(0, 80)}`)
  );

  for (const f of findings || []) {
    if (f?.severity !== 'HIGH' && f?.severity !== 'MEDIUM') continue;
    const rawQuote = String(f.verbatimEvidence || '').trim();
    const sig = `${f.ruleId}|${rawQuote.slice(0, 80)}`;
    if (coveredKeys.has(sig)) continue;

    const owner = findOwningDocBlock(fullDoc, rawQuote, f.ruleId);
    const docBlockIndex = owner?.docBlockIndex ?? 0;
    const suppId = `DOC-${digest6}-${docBlockIndex}`;
    const anchor = owner?.anchor || null;
    const heading = owner?.heading || '';
    const facts = owner?.sectionText || rawQuote;

    if (!seenSuppIds.has(suppId)) {
      seenSuppIds.add(suppId);
      supplementaryEvidence.push({
        id: suppId,
        url: anchor ? `${fullDoc.url}#${anchor}` : fullDoc.url,
        facts,
        sourceScope:
          caseItem?.evidenceMatchLevel === 'MINOR_LINE_PATCH'
            ? 'MINOR_LINE_PATCH'
            : 'EXACT_EDITION_CANDIDATE',
        sourceDigest: digest,
        sourceEdition: fullDoc.edition,
        product: fullDoc.product,
        sectionHeading: heading.slice(0, 160),
        truncated: false,
        supplementary: true,
        excerptLocator: {
          sectionIndex: owner?.sectionIndex ?? null,
          blockIndex: docBlockIndex,
          docBlockIndex,
          docBlockIndices: [docBlockIndex],
          start: 0,
          end: facts.length,
        },
      });
    }

    advisories.push({
      ruleId: f.ruleId,
      severity: f.severity,
      title: String(f.title || ''),
      detail: String(f.detail || ''),
      suggestedAction: String(f.suggestedAction || ''),
      evidenceId: suppId,
      anchor,
      sectionHeading: heading.slice(0, 160),
      sourceDigest: digest,
      verbatimEvidence: rawQuote,
      supplementary: true,
    });
  }

  return { advisories, supplementaryEvidence };
}

export function validateHighLinterRefutation(
  finding,
  linterResponses,
  caseItem,
  officialDocsByDigest = null
) {
  if (!finding || finding.severity !== 'HIGH') {
    return { refuted: true, reason: 'NOT_HIGH_SEVERITY' };
  }
  const allEv = getAllCaseEvidence(caseItem, officialDocsByDigest);
  const ev = allEv.find(e => e.id === finding.evidenceId);
  if (!ev || !isAdjudicableEvidence(ev)) {
    return { refuted: true, reason: 'NON_ADJUDICABLE_EVIDENCE' };
  }
  const list = Array.isArray(linterResponses) ? linterResponses : [];
  const resp = list.find(
    r =>
      r?.ruleId === finding.ruleId &&
      r?.evidenceId === finding.evidenceId &&
      r?.verdict === 'NOT_APPLICABLE'
  );
  if (!resp) {
    return {
      refuted: false,
      reason: `HIGH finding ${finding.ruleId} on ${finding.evidenceId} lacks NOT_APPLICABLE refutation in the same block.`,
    };
  }
  const refQuote = typeof resp.refutationQuote === 'string' ? resp.refutationQuote.trim() : '';
  if (!isSubstantiveQuote(refQuote)) {
    return {
      refuted: false,
      reason: `Refutation quote for ${finding.ruleId} on ${finding.evidenceId} is missing or non-substantive.`,
    };
  }
  const sameBlockMatch = mapNormalizedQuoteToRawOffsets(ev.facts, refQuote);
  if (!sameBlockMatch.matched) {
    return {
      refuted: false,
      reason: `Refutation quote for ${finding.ruleId} does not appear verbatim inside ${finding.evidenceId}.`,
    };
  }
  if (
    finding.ruleId === 'copy-pasted-return-mismatch' &&
    /active\s+datawedge\s+profile/i.test(refQuote) &&
    !REFUTATION_CONTRAST_RE.test(refQuote)
  ) {
    return {
      refuted: false,
      reason:
        'Refutation quote merely repeats the mismatched active DataWedge Profile wording without resolving the contradiction.',
    };
  }
  return { refuted: true, reason: 'SAME_BLOCK_REFUTATION_VERIFIED', refutationQuote: refQuote };
}

function normalizeRoleVerdict(rawRow, caseItem, roleName, { requireChallengeReason = false } = {}) {
  try {
    const schemaErrors = [];
    if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) {
      return {
        id: safeStr(caseItem?.id || ''),
        role: safeStr(roleName || ''),
        schemaValid: false,
        schemaErrors: ['INVALID_VERDICT_OBJECT'],
        humanFindApply: 'INSUFFICIENT_EVIDENCE',
        answerability: 'INSUFFICIENT',
        coreTaskAnswerability: 'INSUFFICIENT',
        writerAction: 'INSUFFICIENT',
        primaryTheme: 'UNRESOLVED_EVIDENCE_GAP',
        rootCauseKey: 'insufficient-evidence',
        tangentialAddOns: [],
        thirdPartyOnly: false,
        defectiveEvidenceId: '',
        defectiveAnchor: '',
        refutedLinterIds: [],
        coreSectionLocated: false,
        counterexampleFound: false,
        counterexampleNote: '',
        cautiousAnswer: 'Insufficient verified evidence in supplied excerpts.',
        missingContext: 'Exact device build, runtime configuration, or full section context.',
        claims: [],
        linterResponses: [],
        challengeReason: '',
      };
    }
    if (rawRow.id !== caseItem.id) {
      schemaErrors.push('MISSING_OR_MISMATCHED_ID');
    }
    const hasValidAnswerability = ANSWERABILITY_VALUES.includes(rawRow.answerability);
    const hasValidWriterAction = WRITER_ACTION_VALUES.includes(rawRow.writerAction);
    const answerability = hasValidAnswerability ? rawRow.answerability : 'INSUFFICIENT';
    const writerAction = hasValidWriterAction ? rawRow.writerAction : 'INSUFFICIENT';
    if (!hasValidAnswerability) schemaErrors.push('INVALID_ANSWERABILITY');
    if (!hasValidWriterAction) schemaErrors.push('INVALID_WRITER_ACTION');

    const coreTaskAnswerability = CORE_TASK_ANSWERABILITY_VALUES.includes(
      rawRow.coreTaskAnswerability
    )
      ? rawRow.coreTaskAnswerability
      : answerability;

    let humanFindApply = HUMAN_FIND_APPLY_VALUES.includes(rawRow.humanFindApply)
      ? rawRow.humanFindApply
      : 'INSUFFICIENT_EVIDENCE';
    if (!HUMAN_FIND_APPLY_VALUES.includes(rawRow.humanFindApply)) {
      schemaErrors.push('INVALID_HUMAN_FIND_APPLY');
      if (PRIMARY_THEMES.includes(rawRow.humanFindApply)) {
        humanFindApply = writerAction === 'NO_CHANGE' ? 'DIRECT_AND_COMPLETE' : 'INSUFFICIENT_EVIDENCE';
      }
    }

    const primaryTheme = PRIMARY_THEMES.includes(rawRow.primaryTheme)
      ? rawRow.primaryTheme
      : writerAction === 'NO_CHANGE'
      ? 'NO_DOCUMENTATION_CHANGE_NEEDED'
      : writerAction === 'REVIEW_CANDIDATE'
      ? 'CONTRACT_TERMINOLOGY_CONSISTENCY'
      : 'UNRESOLVED_EVIDENCE_GAP';

    const rootCauseKey = ROOT_CAUSE_KEYS.includes(rawRow.rootCauseKey)
      ? rawRow.rootCauseKey
      : writerAction === 'NO_CHANGE'
      ? 'doc-complete-no-defect'
      : writerAction === 'INSUFFICIENT'
      ? 'insufficient-evidence'
      : rawRow.thirdPartyOnly === true
      ? 'third-party-wrapper-only'
      : 'other-doc-defect';

    const tangentialAddOns = Array.isArray(rawRow.tangentialAddOns)
      ? rawRow.tangentialAddOns
          .slice(0, 8)
          .map(s => safeStr(s, 120).trim())
          .filter(Boolean)
      : [];

    const rawClaims = Array.isArray(rawRow.claims) ? rawRow.claims : [];
    const claims = rawClaims
      .slice(0, 8)
      .filter(c => c && typeof c === 'object' && !Array.isArray(c))
      .map((c, idx) => ({
        id: safeStr(c.id || `${roleName}-${caseItem.id}-C${idx + 1}`, 64),
        text: safeStr(c.text ?? c.claim ?? '').trim().slice(0, 650),
        citations: Array.isArray(c.citations)
          ? c.citations
              .slice(0, 4)
              .filter(cit => cit && typeof cit === 'object' && !Array.isArray(cit))
              .map(cit => ({
                evidenceId: safeStr(cit.evidenceId).trim(),
                quote: safeStr(cit.quote).trim(),
              }))
          : [],
      }));
    if ((answerability !== 'INSUFFICIENT' || writerAction !== 'INSUFFICIENT') && claims.length < 1) {
      schemaErrors.push('MISSING_CLAIMS');
    }
    const linterResponses = [];
    if (Array.isArray(rawRow.linterResponses)) {
      for (const lr of rawRow.linterResponses.slice(0, 12)) {
        if (!lr || typeof lr !== 'object' || Array.isArray(lr)) continue;
        const ruleId = safeStr(lr.ruleId).trim();
        if (!VALID_DOC_LINTER_RULE_ID_SET.has(ruleId)) {
          schemaErrors.push(`INVALID_LINTER_RULE_ID:${ruleId.slice(0, 40) || 'EMPTY'}`);
          continue;
        }
        linterResponses.push({
          ruleId,
          evidenceId: safeStr(lr.evidenceId).trim(),
          verdict: lr.verdict === 'NOT_APPLICABLE' ? 'NOT_APPLICABLE' : 'CONFIRMED_DEFECT',
          refutationQuote: safeStr(lr.refutationQuote).trim().slice(0, 600),
        });
      }
    }

    if (writerAction === 'NO_CHANGE' && humanFindApply === 'INSUFFICIENT_EVIDENCE') {
      schemaErrors.push('INCONSISTENT_ACTION_HFA');
    }

    const challengeReason = safeStr(rawRow.challengeReason).trim().slice(0, 480);
    if (requireChallengeReason && challengeReason.length < 12) {
      schemaErrors.push('MISSING_CHALLENGE_REASON');
    }

    return {
      id: caseItem.id,
      role: roleName,
      schemaValid: schemaErrors.length === 0,
      schemaErrors,
      humanFindApply,
      answerability,
      coreTaskAnswerability,
      writerAction,
      primaryTheme,
      rootCauseKey,
      tangentialAddOns,
      thirdPartyOnly: Boolean(rawRow.thirdPartyOnly),
      defectiveEvidenceId: safeStr(rawRow.defectiveEvidenceId).trim().slice(0, 64),
      defectiveAnchor: safeStr(rawRow.defectiveAnchor).trim().slice(0, 128),
      refutedLinterIds: Array.isArray(rawRow.refutedLinterIds)
        ? rawRow.refutedLinterIds.slice(0, 12).map(x => safeStr(x).trim()).filter(Boolean)
        : [],
      coreSectionLocated: Boolean(rawRow.coreSectionLocated),
      counterexampleFound: Boolean(rawRow.counterexampleFound),
      counterexampleNote: safeStr(rawRow.counterexampleNote).trim().slice(0, 400),
      cautiousAnswer:
        safeStr(rawRow.cautiousAnswer ?? rawRow.answer ?? '').trim().slice(0, 600) ||
        'Insufficient verified evidence in supplied excerpts.',
      missingContext:
        safeStr(rawRow.missingContext ?? rawRow.missing ?? '').trim().slice(0, 400) ||
        'Exact device build, runtime configuration, or full section context.',
      claims,
      linterResponses,
      challengeReason,
    };
  } catch (err) {
    return {
      id: safeStr(caseItem?.id || ''),
      role: safeStr(roleName || ''),
      schemaValid: false,
      schemaErrors: [`NORMALIZE_EXCEPTION:${safeStr(err?.message || err, 120)}`],
      humanFindApply: 'INSUFFICIENT_EVIDENCE',
      answerability: 'INSUFFICIENT',
      coreTaskAnswerability: 'INSUFFICIENT',
      writerAction: 'INSUFFICIENT',
      primaryTheme: 'UNRESOLVED_EVIDENCE_GAP',
      rootCauseKey: 'insufficient-evidence',
      tangentialAddOns: [],
      thirdPartyOnly: false,
      defectiveEvidenceId: '',
      defectiveAnchor: '',
      refutedLinterIds: [],
      coreSectionLocated: false,
      counterexampleFound: false,
      counterexampleNote: '',
      cautiousAnswer: 'Insufficient verified evidence in supplied excerpts.',
      missingContext: 'Exact device build, runtime configuration, or full section context.',
      claims: [],
      linterResponses: [],
      challengeReason: '',
    };
  }
}

function getPrimaryAnchorOfVerdict(verdict, allEv = []) {
  if (verdict?.defectiveAnchor) {
    const da = normalizeAnchorSlug(verdict.defectiveAnchor);
    if (da) return da;
  }
  const evId =
    verdict?.defectiveEvidenceId ||
    verdict?.claims?.[0]?.citations?.[0]?.evidenceId ||
    '';
  if (evId) {
    const ev = allEv.find(e => e.id === evId);
    if (ev) {
      const hashIdx = String(ev.url || '').indexOf('#');
      if (hashIdx >= 0) {
        return normalizeAnchorSlug(String(ev.url).slice(hashIdx + 1));
      }
      return normalizeAnchorSlug(ev.sectionHeading);
    }
  }
  return '';
}

export function comparePassOneVerdicts(
  w,
  wCheck,
  v,
  vCheck,
  highAdvisories = [],
  caseItem = null,
  officialDocsByDigest = null
) {
  const reasons = [];
  const disputedEvidenceIds = new Set();
  const allEv = caseItem ? getAllCaseEvidence(caseItem, officialDocsByDigest) : [];

  if (!w || !v) {
    return { needsReview: false, reasons: [], disputedEvidenceIds: [] };
  }

  // 1. writerAction mismatch
  if (w.writerAction !== v.writerAction) {
    reasons.push(`writerAction mismatch (${w.writerAction} vs ${v.writerAction})`);
  }

  // 2. primaryTheme mismatch (when both REVIEW_CANDIDATE)
  if (
    w.writerAction === 'REVIEW_CANDIDATE' &&
    v.writerAction === 'REVIEW_CANDIDATE' &&
    w.primaryTheme !== v.primaryTheme
  ) {
    reasons.push(`primaryTheme mismatch (${w.primaryTheme} vs ${v.primaryTheme})`);
  }

  // 3. material humanFindApply mismatch
  const wDirect = w.humanFindApply === 'DIRECT_AND_COMPLETE';
  const vDirect = v.humanFindApply === 'DIRECT_AND_COMPLETE';
  const wInsuff = w.humanFindApply === 'INSUFFICIENT_EVIDENCE';
  const vInsuff = v.humanFindApply === 'INSUFFICIENT_EVIDENCE';
  if (wDirect !== vDirect || wInsuff !== vInsuff) {
    reasons.push(`humanFindApply mismatch (${w.humanFindApply} vs ${v.humanFindApply})`);
  }

  // 4. Disjoint normalized primary anchor or missing unrefuted HIGH linter evidenceId
  const wAnchor = getPrimaryAnchorOfVerdict(w, allEv);
  const vAnchor = getPrimaryAnchorOfVerdict(v, allEv);
  if (
    w.writerAction === 'REVIEW_CANDIDATE' &&
    v.writerAction === 'REVIEW_CANDIDATE' &&
    wAnchor &&
    vAnchor &&
    wAnchor !== vAnchor
  ) {
    reasons.push(`primary anchor mismatch (#${wAnchor} vs #${vAnchor})`);
  }

  const unrefutedHigh = (highAdvisories || []).filter(adv => {
    if (adv?.severity !== 'HIGH') return false;
    const wRef = validateHighLinterRefutation(adv, w.linterResponses, caseItem, officialDocsByDigest).refuted;
    const vRef = validateHighLinterRefutation(adv, v.linterResponses, caseItem, officialDocsByDigest).refuted;
    return !wRef && !vRef;
  });

  for (const adv of unrefutedHigh) {
    disputedEvidenceIds.add(adv.evidenceId);
    if (w.writerAction === 'NO_CHANGE' || v.writerAction === 'NO_CHANGE') {
      reasons.push(`unrefuted HIGH advisory ${adv.ruleId}@${adv.evidenceId} on NO_CHANGE`);
    }
    const wCited =
      w.defectiveEvidenceId === adv.evidenceId ||
      (w.claims || []).some(c => (c.citations || []).some(cit => cit.evidenceId === adv.evidenceId));
    const vCited =
      v.defectiveEvidenceId === adv.evidenceId ||
      (v.claims || []).some(c => (c.citations || []).some(cit => cit.evidenceId === adv.evidenceId));
    if (!wCited || !vCited) {
      reasons.push(`missing unrefuted HIGH advisory ${adv.ruleId}@${adv.evidenceId}`);
    }
  }

  // 5. Rejected / zero exact-edition quotes
  const workerHasExact = (wCheck?.verifiedClaims || []).some(
    vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
  );
  const verifierHasExact = (vCheck?.verifiedClaims || []).some(
    vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
  );
  if (!workerHasExact || !verifierHasExact) {
    reasons.push('missing surviving exact-edition quote');
  }
  if ((wCheck?.rejectedCitationCount || 0) > 0 || (vCheck?.rejectedCitationCount || 0) > 0) {
    reasons.push('rejected non-verbatim citation(s)');
  }

  return {
    needsReview: reasons.length > 0,
    reasons: [...new Set(reasons)],
    disputedEvidenceIds: [...disputedEvidenceIds],
  };
}

export function adjudicatePeerVerdicts({
  caseItem,
  workerVerdict,
  workerCheck,
  verifierVerdict,
  verifierCheck,
  highAdvisories = [],
  officialDocsByDigest = null,
  editionMismatch = null,
  terminalReason = null,
  peerRoundsUsed = 1,
}) {
  const allVerified = [];
  const seenText = new Set();
  for (const vc of [
    ...(verifierCheck?.verifiedClaims || []),
    ...(workerCheck?.verifiedClaims || []),
  ]) {
    if (!vc?.quotesValid) continue;
    const k = String(vc.text || '').toLowerCase();
    if (seenText.has(k)) continue;
    seenText.add(k);
    allVerified.push(vc);
  }

  const workerHasExact = (workerCheck?.verifiedClaims || []).some(
    vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
  );
  const verifierHasExact = (verifierCheck?.verifiedClaims || []).some(
    vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
  );
  const unrefutedHigh = (highAdvisories || []).filter(
    adv =>
      adv?.severity === 'HIGH' &&
      !validateHighLinterRefutation(adv, workerVerdict?.linterResponses, caseItem, officialDocsByDigest)
        .refuted &&
      !validateHighLinterRefutation(adv, verifierVerdict?.linterResponses, caseItem, officialDocsByDigest)
        .refuted
  );

  let finalDisposition = 'UNRESOLVED';
  let finalHumanFindApply = 'INSUFFICIENT_EVIDENCE';
  let finalAnswerability = 'INSUFFICIENT';
  let primaryTheme = 'UNRESOLVED_EVIDENCE_GAP';
  let rootCauseKey = 'insufficient-evidence';
  let gateReason = '';
  let taskAnswerabilityNote = '';
  let defectiveEvidenceId = '';
  let defectiveAnchor = '';
  const thirdPartyOnly = Boolean(
    workerVerdict?.thirdPartyOnly && verifierVerdict?.thirdPartyOnly
  );
  const coreSectionLocated = Boolean(
    workerVerdict?.coreSectionLocated || verifierVerdict?.coreSectionLocated
  );
  const roleConfirmedHigh = (verdict, advList) =>
    advList.some(adv =>
      verdict?.writerAction === 'REVIEW_CANDIDATE' ||
      (Array.isArray(verdict?.linterResponses) &&
        verdict.linterResponses.some(
          lr =>
            lr?.verdict === 'CONFIRMED_DEFECT' &&
            lr?.ruleId === adv.ruleId &&
            (!lr?.evidenceId || lr.evidenceId === adv.evidenceId)
        ))
    );
  const bothConfirmedUnrefutedHigh =
    unrefutedHigh.length > 0 &&
    workerHasExact &&
    verifierHasExact &&
    !thirdPartyOnly &&
    roleConfirmedHigh(workerVerdict, unrefutedHigh) &&
    roleConfirmedHigh(verifierVerdict, unrefutedHigh);

  if (terminalReason) {
    finalDisposition = 'UNRESOLVED';
    const isTimeoutOrRuntimeLimit = isTimedOutRetryEntry({ terminalReason });
    gateReason = isTimeoutOrRuntimeLimit
      ? `AI worker check timed out or hit a runtime limit (${terminalReason}) — retry required.`
      : `Coordinator released case as UNRESOLVED (${terminalReason}).`;
  } else if (editionMismatch && editionMismatch.mismatch !== false) {
    finalDisposition = 'UNRESOLVED';
    finalHumanFindApply = 'APPLICABILITY_UNCLEAR';
    finalAnswerability = allVerified.length > 0 ? 'PARTIAL' : 'INSUFFICIENT';
    primaryTheme = 'VERSION_APPLICABILITY_BOUNDARY';
    rootCauseKey = 'version-edition-mismatch';
    gateReason = `Edition mismatch detected (${editionMismatch.reason}); held as UNRESOLVED pending version confirmation.`;
  } else if (!isAdjudicableEvidence(caseItem) || caseItem.ambiguousPlatform) {
    finalDisposition = 'UNRESOLVED';
    finalHumanFindApply = 'APPLICABILITY_UNCLEAR';
    finalAnswerability = allVerified.length > 0 ? 'PARTIAL' : 'INSUFFICIENT';
    rootCauseKey = 'version-edition-mismatch';
    gateReason = 'Edition/platform family unverified; capped at UNRESOLVED.';
  } else if (bothConfirmedUnrefutedHigh && (
    workerVerdict?.humanFindApply === 'INSUFFICIENT_EVIDENCE' ||
    verifierVerdict?.humanFindApply === 'INSUFFICIENT_EVIDENCE' ||
    workerVerdict?.writerAction !== 'REVIEW_CANDIDATE' ||
    verifierVerdict?.writerAction !== 'REVIEW_CANDIDATE'
  )) {
    const primaryHigh =
      unrefutedHigh.find(h => h.ruleId === 'type-declaration-mismatch') ||
      unrefutedHigh.find(h => ROOT_CAUSE_KEYS.includes(h.ruleId)) ||
      unrefutedHigh[0];
    const allEv = getAllCaseEvidence(caseItem, officialDocsByDigest);
    defectiveEvidenceId = primaryHigh.evidenceId || '';
    const defEv = allEv.find(e => e.id === defectiveEvidenceId);
    defectiveAnchor =
      primaryHigh.anchor ||
      (defEv?.url?.includes('#') ? defEv.url.split('#')[1] : '') ||
      defEv?.sectionHeading ||
      '';
    finalDisposition = 'DOCUMENTATION_REVIEW_CANDIDATE';
    finalHumanFindApply = 'TERMINOLOGY_OR_CONTRACT_CONFLICT';
    finalAnswerability =
      workerVerdict?.answerability === 'INSUFFICIENT' ||
      verifierVerdict?.answerability === 'INSUFFICIENT'
        ? 'INSUFFICIENT'
        : 'PARTIAL';
    primaryTheme = 'CONTRACT_TERMINOLOGY_CONSISTENCY';
    rootCauseKey =
      primaryHigh.ruleId && ROOT_CAUSE_KEYS.includes(primaryHigh.ruleId)
        ? primaryHigh.ruleId
        : 'other-doc-defect';
    taskAnswerabilityNote =
      'Separate task-level question remains INSUFFICIENT/UNRESOLVED in admitted docs; confirmed HIGH documentation defect(s) retained for review.';
    gateReason =
      `Confirmed unrefuted HIGH documentation defect(s) (${unrefutedHigh.map(b => `${b.ruleId}@${b.evidenceId}`).join(', ')}) retained as DOCUMENTATION_REVIEW_CANDIDATE; separate task angle remains unresolved.`;
  } else if (
    unrefutedHigh.length > 0 &&
    workerHasExact &&
    verifierHasExact &&
    !thirdPartyOnly &&
    workerVerdict?.humanFindApply !== 'INSUFFICIENT_EVIDENCE' &&
    verifierVerdict?.humanFindApply !== 'INSUFFICIENT_EVIDENCE' &&
    workerVerdict?.writerAction !== 'INSUFFICIENT' &&
    verifierVerdict?.writerAction !== 'INSUFFICIENT' &&
    (workerVerdict?.writerAction !== 'REVIEW_CANDIDATE' ||
      verifierVerdict?.writerAction !== 'REVIEW_CANDIDATE')
  ) {
    const primaryHigh =
      unrefutedHigh.find(h => h.ruleId === 'type-declaration-mismatch') ||
      unrefutedHigh.find(h => ROOT_CAUSE_KEYS.includes(h.ruleId)) ||
      unrefutedHigh[0];
    const allEv = getAllCaseEvidence(caseItem, officialDocsByDigest);
    defectiveEvidenceId = primaryHigh.evidenceId || '';
    const defEv = allEv.find(e => e.id === defectiveEvidenceId);
    defectiveAnchor =
      primaryHigh.anchor ||
      (defEv?.url?.includes('#') ? defEv.url.split('#')[1] : '') ||
      defEv?.sectionHeading ||
      '';
    finalDisposition = 'DOCUMENTATION_REVIEW_CANDIDATE';
    finalHumanFindApply =
      verifierVerdict?.humanFindApply && verifierVerdict.humanFindApply !== 'DIRECT_AND_COMPLETE'
        ? verifierVerdict.humanFindApply
        : workerVerdict?.humanFindApply && workerVerdict.humanFindApply !== 'DIRECT_AND_COMPLETE'
        ? workerVerdict.humanFindApply
        : 'TERMINOLOGY_OR_CONTRACT_CONFLICT';
    finalAnswerability =
      workerVerdict?.answerability === 'COMPLETE' && verifierVerdict?.answerability === 'COMPLETE'
        ? 'COMPLETE'
        : workerVerdict?.answerability === 'INSUFFICIENT' ||
          verifierVerdict?.answerability === 'INSUFFICIENT'
        ? 'INSUFFICIENT'
        : 'PARTIAL';
    primaryTheme = 'CONTRACT_TERMINOLOGY_CONSISTENCY';
    rootCauseKey =
      primaryHigh.ruleId && ROOT_CAUSE_KEYS.includes(primaryHigh.ruleId)
        ? primaryHigh.ruleId
        : 'other-doc-defect';
    gateReason =
      `Exact-edition citations answered the task while unrefuted HIGH deterministic defect(s) (${unrefutedHigh.map(b => `${b.ruleId}@${b.evidenceId}`).join(', ')}) blocked NO_CHANGE and retained DOCUMENTATION_REVIEW_CANDIDATE.`;
  } else if (
    (workerVerdict?.humanFindApply === 'INSUFFICIENT_EVIDENCE' &&
      verifierVerdict?.humanFindApply === 'INSUFFICIENT_EVIDENCE') ||
    (verifierVerdict?.humanFindApply === 'INSUFFICIENT_EVIDENCE' &&
      unrefutedHigh.length === 0)
  ) {
    // INSUFFICIENT_EVIDENCE guard: never emit DOCUMENTATION_REVIEW_CANDIDATE!
    finalDisposition = 'UNRESOLVED';
    finalHumanFindApply = 'INSUFFICIENT_EVIDENCE';
    finalAnswerability = 'INSUFFICIENT';
    primaryTheme = 'UNRESOLVED_EVIDENCE_GAP';
    rootCauseKey = thirdPartyOnly ? 'third-party-wrapper-only' : 'insufficient-evidence';
    gateReason =
      unrefutedHigh.length > 0
        ? `Held as UNRESOLVED despite unrefuted HIGH linter finding(s) (${unrefutedHigh.map(b => `${b.ruleId}@${b.evidenceId}`).join(', ')}) because both roles did not confirm them verbatim with exact-edition citations.`
        : 'Held by INSUFFICIENT_EVIDENCE guard (no unrefuted HIGH deterministic defect convinced independent verifier).';
  } else if (
    workerVerdict?.writerAction === 'REVIEW_CANDIDATE' &&
    verifierVerdict?.writerAction === 'REVIEW_CANDIDATE' &&
    workerHasExact &&
    verifierHasExact &&
    !thirdPartyOnly
  ) {
    const allEv = getAllCaseEvidence(caseItem, officialDocsByDigest);
    defectiveEvidenceId =
      verifierVerdict.defectiveEvidenceId ||
      workerVerdict.defectiveEvidenceId ||
      unrefutedHigh[0]?.evidenceId ||
      verifierCheck?.verifiedClaims?.[0]?.validCitations?.[0]?.evidenceId ||
      workerCheck?.verifiedClaims?.[0]?.validCitations?.[0]?.evidenceId ||
      '';
    const defEv = allEv.find(e => e.id === defectiveEvidenceId);
    defectiveAnchor =
      verifierVerdict.defectiveAnchor ||
      workerVerdict.defectiveAnchor ||
      unrefutedHigh[0]?.anchor ||
      (defEv?.url?.includes('#') ? defEv.url.split('#')[1] : '') ||
      defEv?.sectionHeading ||
      '';
    finalDisposition = 'DOCUMENTATION_REVIEW_CANDIDATE';
    finalHumanFindApply =
      verifierVerdict.humanFindApply !== 'DIRECT_AND_COMPLETE'
        ? verifierVerdict.humanFindApply
        : workerVerdict.humanFindApply;
    finalAnswerability =
      verifierVerdict.answerability === 'INSUFFICIENT' ||
      workerVerdict.answerability === 'INSUFFICIENT'
        ? 'INSUFFICIENT'
        : 'PARTIAL';
    primaryTheme =
      verifierVerdict.primaryTheme !== 'NO_DOCUMENTATION_CHANGE_NEEDED' &&
      verifierVerdict.primaryTheme !== 'UNRESOLVED_EVIDENCE_GAP'
        ? verifierVerdict.primaryTheme
        : workerVerdict.primaryTheme !== 'NO_DOCUMENTATION_CHANGE_NEEDED' &&
          workerVerdict.primaryTheme !== 'UNRESOLVED_EVIDENCE_GAP'
        ? workerVerdict.primaryTheme
        : unrefutedHigh.length > 0
        ? 'CONTRACT_TERMINOLOGY_CONSISTENCY'
        : 'TASK_PATH_FINDABILITY';
    // Prefer the confirmed deterministic HIGH ruleId matching the defective block (preferring type-declaration-mismatch
    // for EXTRA TYPE [String] vs getStringArrayExtra so it is not falsely merged into copy-pasted-return-mismatch).
    const matchedHigh =
      unrefutedHigh.find(
        h => h.evidenceId === defectiveEvidenceId && ROOT_CAUSE_KEYS.includes(h.ruleId)
      ) ||
      unrefutedHigh.find(h => h.ruleId === 'type-declaration-mismatch') ||
      unrefutedHigh.find(h => ROOT_CAUSE_KEYS.includes(h.ruleId)) ||
      null;
    const isExtraTypeStringMismatch =
      /EXTRA\s+TYPE\s*\[String\]/i.test(String(defEv?.facts || '')) &&
      /getStringArrayExtra/i.test(String(defEv?.facts || ''));
    rootCauseKey = matchedHigh
      ? matchedHigh.ruleId
      : isExtraTypeStringMismatch
      ? 'type-declaration-mismatch'
      : verifierVerdict.rootCauseKey &&
        verifierVerdict.rootCauseKey !== 'doc-complete-no-defect' &&
        verifierVerdict.rootCauseKey !== 'insufficient-evidence'
      ? verifierVerdict.rootCauseKey
      : workerVerdict.rootCauseKey &&
        workerVerdict.rootCauseKey !== 'doc-complete-no-defect' &&
        workerVerdict.rootCauseKey !== 'insufficient-evidence'
      ? workerVerdict.rootCauseKey
      : 'other-doc-defect';
    if (isExtraTypeStringMismatch && rootCauseKey === 'copy-pasted-return-mismatch') {
      rootCauseKey = 'type-declaration-mismatch';
    }
    gateReason =
      'Worker and independent verifier converged on documentation review candidate with verbatim exact-edition citations.';
  } else if (
    workerVerdict?.writerAction === 'NO_CHANGE' &&
    verifierVerdict?.writerAction === 'NO_CHANGE' &&
    workerHasExact &&
    verifierHasExact &&
    unrefutedHigh.length === 0 &&
    (
      ((workerVerdict.coreTaskAnswerability || workerVerdict.answerability) === 'COMPLETE' &&
        (verifierVerdict.coreTaskAnswerability || verifierVerdict.answerability) === 'COMPLETE') ||
      (workerVerdict.humanFindApply === 'DIRECT_AND_COMPLETE' &&
        verifierVerdict.humanFindApply === 'DIRECT_AND_COMPLETE' &&
        workerVerdict.answerability !== 'INSUFFICIENT' &&
        verifierVerdict.answerability !== 'INSUFFICIENT')
    ) &&
    ((caseItem.uninspectedSectionCount || 0) === 0 || coreSectionLocated || peerRoundsUsed >= 2)
  ) {
    finalDisposition = 'NO_CHANGE_CANDIDATE';
    finalHumanFindApply = 'DIRECT_AND_COMPLETE';
    finalAnswerability =
      workerVerdict.answerability === 'COMPLETE' &&
      verifierVerdict.answerability === 'COMPLETE'
        ? 'COMPLETE'
        : 'PARTIAL';
    primaryTheme = 'NO_DOCUMENTATION_CHANGE_NEEDED';
    rootCauseKey = 'doc-complete-no-defect';
    gateReason =
      'Worker and independent verifier unanimously confirmed exact-edition guidance covers the core task with zero unrefuted HIGH contradictions.';
  } else {
    finalDisposition = 'UNRESOLVED';
    finalHumanFindApply = verifierVerdict?.humanFindApply || 'INSUFFICIENT_EVIDENCE';
    finalAnswerability =
      workerVerdict?.answerability !== 'INSUFFICIENT' &&
      verifierVerdict?.answerability !== 'INSUFFICIENT'
        ? 'PARTIAL'
        : 'INSUFFICIENT';
    rootCauseKey = thirdPartyOnly
      ? 'third-party-wrapper-only'
      : verifierVerdict?.rootCauseKey || workerVerdict?.rootCauseKey || 'insufficient-evidence';
    gateReason =
      unrefutedHigh.length > 0
        ? `Blocked NO_CHANGE due to unrefuted HIGH linter finding(s): ${unrefutedHigh.map(b => `${b.ruleId}@${b.evidenceId}`).join(', ')}.`
        : thirdPartyOnly
        ? 'Issue belongs solely to third-party wrapper code; excluded from Zebra TechDocs defects.'
        : (caseItem.uninspectedSectionCount || 0) > 0 &&
          !coreSectionLocated &&
          workerVerdict?.writerAction === 'NO_CHANGE' &&
          verifierVerdict?.writerAction === 'NO_CHANGE'
        ? `Blocked NO_CHANGE because ${caseItem.uninspectedSectionCount} section(s) remained uninspected without coreSectionLocated=true.`
        : `Conservative abstention after ${peerRoundsUsed} round(s) (${workerVerdict?.writerAction || 'NONE'} vs ${verifierVerdict?.writerAction || 'NONE'}, hfa=${workerVerdict?.humanFindApply || 'NONE'}/${verifierVerdict?.humanFindApply || 'NONE'}).`;
  }

  return {
    allVerified,
    finalDisposition,
    finalHumanFindApply,
    finalAnswerability,
    primaryTheme,
    rootCauseKey,
    thirdPartyOnly,
    coreSectionLocated,
    defectiveEvidenceId,
    defectiveAnchor,
    gateReason,
    ...(taskAnswerabilityNote ? { taskAnswerabilityNote } : {}),
    unrefutedHigh,
  };
}

function buildGroundedExecutiveSummary({
  patterns,
  caseLedger = [],
  primaryModel = 'unknown',
  verifierModel = '',
  isCrossModel = false,
  verifiedDraftCount = 0,
  quarantinedCount = 0,
}) {
  const candidates = (caseLedger || []).filter(c => c?.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE');
  const negatives = (caseLedger || []).filter(c => c?.finalDisposition === 'NO_CHANGE_CANDIDATE');
  const timedOut = (caseLedger || []).filter(
    c => c?.finalDisposition === 'UNRESOLVED' && isTimedOutRetryEntry(c)
  );
  const needsInfo = (caseLedger || []).filter(
    c => c?.finalDisposition === 'UNRESOLVED' && !isTimedOutRetryEntry(c)
  );
  const totalCases = patterns?.totalUniqueCases ?? caseLedger.length;
  const candCount = patterns?.reviewCandidateCount ?? candidates.length;
  const negCount = patterns?.noChangeCount ?? negatives.length;
  const infoCount = patterns?.needsDeviceInfoCount ?? needsInfo.length;
  const timeoutCount = patterns?.timedOutRetryCount ?? timedOut.length;
  const recurringCount = patterns?.establishedCandidatePatterns ?? 0;
  const indepCount = patterns?.independentCrossCasePatternCount ?? 0;
  const lineageCount = patterns?.templateLineagePatternCount ?? 0;
  const qWord = totalCases === 1 ? 'question' : 'questions';
  const draftWord = verifiedDraftCount === 1 ? 'draft' : 'drafts';
  const patternSentence =
    recurringCount > 0
      ? `Found ${recurringCount} recurring documentation ${recurringCount === 1 ? 'pattern' : 'patterns'} (${indepCount} cross-case, ${lineageCount} shared template lineage), pending maintainer signoff.`
      : 'No recurring cross-case pattern reached 2 independent questions; individual suggestions are single-page reviews.';
  const timeoutClause =
    timeoutCount > 0
      ? `, and ${timeoutCount} timed out (retry needed — not missing device info)`
      : '';
  const heldClause =
    quarantinedCount > 0 ? `; ${quarantinedCount} held for quote verification` : '';
  return [
    `Reviewed ${totalCases} public Zebra developer ${qWord} against exact-version official TechDocs.`,
    `Outcomes: ${candCount} suggested doc ${candCount === 1 ? 'fix' : 'fixes'}, ${negCount} already clear, ${infoCount} needing device or version details${timeoutClause}.`,
    patternSentence,
    `Ready before-and-after edits: ${verifiedDraftCount} verified ${draftWord}${heldClause}.`,
  ].join(' ');
}

function buildTechnicalVerificationMeta({
  primaryModel = 'unknown',
  verifierModel = '',
  isCrossModel = false,
}) {
  return {
    primaryModel: String(primaryModel || 'unknown'),
    verifierModel: String(verifierModel || primaryModel || 'unknown'),
    isCrossModel: Boolean(isCrossModel),
    verifierModeLabel: isCrossModel
      ? `Cross-model verification (${verifierModel || 'separate verifier'})`
      : 'Same-model independent verifier pass',
  };
}

function buildInitialStagesForBridge(status, completedAt) {
  const stages = {};
  const isFailed = status === 'FAILED' || status === 'CANCELLED';
  const isIncomplete = status === 'STOPPED_BUDGET_REACHED';
  const failedAtOrAfter = new Set(['ANALYST', 'GOLDFISH_REVIEWER', 'QUALITY_GATE', 'PATTERN_ANALYST', 'WRITER']);
  const incompleteAtOrAfter = new Set(['QUALITY_GATE', 'PATTERN_ANALYST', 'WRITER']);
  for (const name of STAGE_ORDER) {
    const st = isFailed
      ? (failedAtOrAfter.has(name) ? 'FAILED' : 'COMPLETED')
      : isIncomplete
      ? (incompleteAtOrAfter.has(name) ? 'FAILED' : 'COMPLETED')
      : 'COMPLETED';
    stages[name] = {
      name,
      status: st,
      startedAt: completedAt,
      finishedAt: completedAt,
      summary:
        st === 'FAILED'
          ? `Stopped before completing (${name}).`
          : `Executed via autonomous Google Swarm (${name}).`,
      error: st === 'FAILED' ? 'Stopped before finishing all AI verification steps.' : null,
    };
  }
  return stages;
}

function truncateWordBoundary(text, maxLen = 80, fullText = '') {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  const full = String(fullText || '').replace(/\s+/g, ' ').trim();
  if (full && full.length > s.length && full.startsWith(s) && /[A-Za-z0-9_]/.test(full[s.length])) {
    const lastSpace = s.lastIndexOf(' ');
    if (lastSpace >= Math.floor(s.length * 0.4)) {
      return s.slice(0, lastSpace).replace(/[,;:\-–—/\s]+$/g, '').trim();
    }
  }
  if (s.length <= maxLen) return s;
  const slice = s.slice(0, maxLen);
  const nextChar = s[maxLen] || '';
  if (/\s/.test(nextChar)) {
    return slice.replace(/[,;:\-–—/\s]+$/g, '').trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxLen * 0.4) ? slice.slice(0, lastSpace) : slice;
  return cut.replace(/[,;:\-–—/\s]+$/g, '').trim();
}

function buildPlanThreadsFromTasks(rawThreads, tasks) {
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  if (safeTasks.length === 0) return [];
  const taskById = new Map(safeTasks.map(t => [t.id, t]));
  const hasAnyExplicitThread = safeTasks.some(
    t => typeof t?.thread === 'string' && t.thread.trim().length > 0
  );
  const out = [];
  const coveredTaskIds = new Set();

  for (const th of Array.isArray(rawThreads) ? rawThreads : []) {
    if (!th || typeof th !== 'object') continue;
    const id = String(th.id || '').trim();
    if (!id) continue;
    let matchedIds = [];
    if (Array.isArray(th.taskIds) && th.taskIds.length > 0) {
      matchedIds = [...new Set(th.taskIds.filter(tid => taskById.has(tid)))];
    } else if (hasAnyExplicitThread) {
      matchedIds = safeTasks.filter(t => t.thread === id).map(t => t.id);
    } else if (id === 'review') {
      matchedIds = safeTasks.map(t => t.id);
    }
    if (matchedIds.length === 0) continue;
    const matchedTasks = matchedIds.map(tid => taskById.get(tid)).filter(Boolean);
    const done = matchedTasks.filter(t => t.status === 'done' || t.status === 'completed').length;
    const running = matchedTasks.some(t => t.status === 'running' || t.status === 'working');
    const unresolved = matchedTasks.some(t => t.status === 'unresolved' || t.status === 'stopped');
    const status = running
      ? 'running'
      : done === matchedTasks.length
      ? 'done'
      : unresolved
      ? 'stopped'
      : 'pending';
    for (const tid of matchedIds) coveredTaskIds.add(tid);
    out.push({
      ...th,
      id,
      title: String(th.title || th.label || id),
      label: String(th.label || th.title || id),
      taskIds: matchedIds,
      status,
      progress: Number((done / matchedTasks.length).toFixed(4)),
    });
  }

  const uncovered = safeTasks.filter(t => !coveredTaskIds.has(t.id));
  if (uncovered.length > 0) {
    const grouped = new Map();
    for (const t of uncovered) {
      const gid = String(t.thread || 'review').trim() || 'review';
      if (!grouped.has(gid)) grouped.set(gid, []);
      grouped.get(gid).push(t);
    }
    for (const [gid, groupTasks] of grouped.entries()) {
      const done = groupTasks.filter(t => t.status === 'done' || t.status === 'completed').length;
      const running = groupTasks.some(t => t.status === 'running' || t.status === 'working');
      const unresolved = groupTasks.some(t => t.status === 'unresolved' || t.status === 'stopped');
      const def =
        V120_SEMANTIC_THREAD_DEFS.find(d => d.id === gid) ||
        SEMANTIC_THREAD_DEFS.find(d => d.id === gid);
      const label = def ? def.label : gid === 'review' ? 'Review & Verify' : gid;
      out.push({
        id: gid,
        label,
        title: label,
        taskIds: groupTasks.map(t => t.id),
        status: running
          ? 'running'
          : done === groupTasks.length
          ? 'done'
          : unresolved
          ? 'stopped'
          : 'pending',
        progress: Number((done / groupTasks.length).toFixed(4)),
      });
    }
  }
  return out;
}

export function buildSwarmVerdictSchemaText({ includeChallengeReason = false } = {}) {
  const hfaEnum = HUMAN_FIND_APPLY_VALUES.join('|');
  const ansEnum = ANSWERABILITY_VALUES.join('|');
  const waEnum = WRITER_ACTION_VALUES.join('|');
  const themeEnum = PRIMARY_THEMES.join('|');
  const rcEnum = ROOT_CAUSE_KEYS.join('|');
  const challengeField = includeChallengeReason
    ? ',"challengeReason":"required >=12 chars explanation in #review debate or optional in Pass 1"'
    : '';
  return (
    `Required JSON keys: {"id":"<caseId>","humanFindApply":"<HUMAN_FIND_APPLY_ENUM>","answerability":"<ANSWERABILITY_ENUM>","coreTaskAnswerability":"COMPLETE|PARTIAL|INSUFFICIENT","writerAction":"<WRITER_ACTION_ENUM>","primaryTheme":"<PRIMARY_THEME_ENUM>","rootCauseKey":"<ROOT_CAUSE_KEY>","thirdPartyOnly":false,"coreSectionLocated":true,"defectiveEvidenceId":"E1 or DOC-xxxxxx-n when REVIEW_CANDIDATE","defectiveAnchor":"exact anchor or heading when REVIEW_CANDIDATE","tangentialAddOns":[],"cautiousAnswer":"<=60 words","missingContext":"<=30 words","claims":[{"id":"C1","claim":"atomic statement","citations":[{"evidenceId":"E1","quote":"verbatim substring >=16 chars"}]}],"linterResponses":[{"ruleId":"...","evidenceId":"E3","verdict":"CONFIRMED_DEFECT|NOT_APPLICABLE","refutationQuote":"verbatim quote from SAME evidenceId if NOT_APPLICABLE"}],"counterexampleFound":false,"counterexampleNote":""${challengeField}}. ` +
    'Separated ENUM tables (DO NOT mix values across fields; NEVER put a primaryTheme value in humanFindApply): ' +
    `humanFindApply ENUM = ${hfaEnum}; ` +
    `answerability ENUM = ${ansEnum}; ` +
    `writerAction ENUM = ${waEnum}; ` +
    `primaryTheme ENUM = ${themeEnum}; ` +
    `rootCauseKey ENUM = ${rcEnum}.`
  );
}

export function buildSwarmWorkerSystemPrompt(workerName) {
  return (
    `You are @${workerName}, a case reviewer in a Zebra TechDocs Swarm. ` +
    SHARED_DATA_BOUNDARY_RULE +
    ' Exact doc tool names: list_doc_sections, search_doc_sections (plural), read_doc_section — use them whenever sections are truncated or uninspected. Verbatim quotes from sections you fetch via read_doc_section on the same official doc are verified automatically; when you locate and read the core section covering the user question, set "coreSectionLocated": true. ' +
    'Write cautiousAnswer directly TO the developer asking the question (for example: "To fix this on DataWedge 15.0, read RESULT_SCANNER_STATUS..." and cite the TechDocs URL), NOT as an internal bug note like "This TechDocs page has a bug". ' +
    'Post plain concise prose to #cases (or #review during debate); on #main post ONLY neutral milestones like "Pass-1 complete for <caseId>." (NO verdict labels, NO rationale, NO citations on #main!). ' +
    'Put structured JSON only in submit_verdict or your final verdict payload. ' +
    'Never paste raw JSON or full verdicts into post_message. ' +
    'Return ONLY a single JSON object matching this exact schema: ' +
    buildSwarmVerdictSchemaText({ includeChallengeReason: false })
  );
}

export function buildSwarmVerifierSystemPrompt(verifierName = 'verifier') {
  return (
    `You are @${verifierName}, a fresh-context independent verifier. ` +
    SHARED_DATA_BOUNDARY_RULE +
    ' Exact doc tool names: list_doc_sections, search_doc_sections (plural), read_doc_section. Verbatim quotes from sections you fetch via read_doc_section on the same official doc are verified automatically; when you locate and read the core section covering the user question, set "coreSectionLocated": true. ' +
    'Write cautiousAnswer directly TO the developer asking the question with concrete next steps and the cited TechDocs URL (NOT "This TechDocs page has a bug"). ' +
    'In Pass 1 you are STRICTLY BLIND to case-worker verdicts and claims: evaluate frozen case evidence, supplementary DOC-* blocks, and #docs linter advisories independently. ' +
    'NEVER accept NO_CHANGE while an unrefuted HIGH linter contradiction exists on an adjudicable evidence block; cite the exact ruleId and evidenceId to challenge. ' +
    'Use type-declaration-mismatch (NOT copy-pasted-return-mismatch) when EXTRA TYPE [String] conflicts with getStringArrayExtra(). For Cordova/Ionic intentShim plugin questions, attribute silent receivers to third-party wrapper integration and NEVER cite Android 14 RECEIVER_EXPORTED flags unless Android 14 or registerReceiver appears in the question or admitted guide. ' +
    'Post plain concise prose to #verify (or #review during debate); put structured JSON only in submit_verdict or your final verdict payload. ' +
    'Never paste raw JSON or full verdicts into post_message. ' +
    'Return ONLY a single JSON object matching this exact schema (do NOT invent wrapper keys like verdict, proposedAction, or validClaims): ' +
    buildSwarmVerdictSchemaText({ includeChallengeReason: true })
  );
}

export function buildSwarmCoordinatorSystemPrompt() {
  return (
    'You are @coordinator, the autonomous LLM orchestrator of this Zebra TechDocs Swarm. ' +
    SHARED_DATA_BOUNDARY_RULE +
    ' Coordinate via tools: swarm (add/kill/status/channel/model), update_plan, read_board, post_message, swarm_wait, list_doc_sections, search_doc_sections (plural), and read_doc_section. ' +
    'Valid update_plan thread IDs ONLY: "intake", "cases", "verify", "synthesize". ' +
    'Channels: #main (concise plain-English milestones only — NO Pass-1 verdicts!), #intake, #docs, #cases (workers only in Pass 1), #verify (verifiers only in Pass 1), #review (paired post-barrier debate only), #patterns. ' +
    'Always address statusDigest.pendingSteeringMessages via post_message before starting new work. ' +
    'Workflow: run @scout (role:"scout") until scoutDone === true, then @docs (role:"docs") until docsDone === true, then spawn @case-1..N (role:"worker", workspace:"share", channels:["main","intake","docs","cases"]) and scalar @verifier-1..v shards (role:"verifier", fork banned, channels:["main","intake","docs","verify"]) — NEVER pass tasks[] or n > 1 for verifiers!. ' +
    'Check statusDigest.concludedCases before opening #review; run @writer if candidateCount >= 1, then @patterns, and close with "[done] " citing ONLY exact case IDs, rootCauseKey, defectiveAnchor, and exact admitted edition labels from statusDigest.admittedEditions / statusDigest.batchSummary (never guess version numbers from memory). ' +
    'Keep posts terse and high-signal. Batch independent tool calls together in ONE turn (avoid redundant read_board loops or repeat update_plan calls after completing a phase; immediately spawn @scout, then @docs on wake, then ALL @case-N + @verifier-N together on wake, then park via swarm_wait). Reserve 25% of total LLM budget for #review and @writer, and NEVER nudge peers to pick INSUFFICIENT_EVIDENCE due to budget or time pressure.'
  );
}

export function buildSwarmWriterSystemPrompt() {
  return (
    'You are @writer in a Zebra TechDocs Swarm. ' +
    SHARED_DATA_BOUNDARY_RULE +
    ' Draft concrete, copy-paste-ready replacement edits ONLY for confirmed DOCUMENTATION_REVIEW_CANDIDATE cases. ' +
    'Anchor strictly on the agreed defectiveEvidenceId / defectiveAnchor (or unrefuted HIGH linter block). ' +
    'Never emit placeholders (TODO, TBD, [DRAFT, [placeholder, <insert, "explicitly resolve the", "Clarify adjacent to"), never echo missingContext (>=6 words), and never copy the original text unchanged. ' +
    'Never include literal RFC1918 private LAN IPs, username:password@ URI credentials, or ungrounded sample filenames — use clean placeholders such as ftps://<server>/<path> and ask engineering to verify folder-vs-filename semantics in engineeringVerificationQuestion. ' +
    'Do NOT prepend [DRAFT...] to replacementText (metadata tracks verification status separately). Include nonCausalityNote when a confirmed doc defect does not explain the user reported forum symptom: for Ionic/Cordova intentShim wrapper questions, explain that the documentation type mismatch does not cause silent broadcasts in the Ionic intentShim plugin wrapper (do NOT mention Android 14 receiver export flags unless Android 14 is in the question or admitted guide). ' +
    'Copy originalExcerpt verbatim from the cited section block(s) and pick editType from: ' +
    `${WRITER_EDIT_TYPES.join('|')}. ` +
    'Return ONLY JSON matching {"drafts":[{"caseId":"...","defectiveEvidenceId":"E3","targetUrl":"https://techdocs.zebra.com/...#anchor","sectionHeading":"...","originalExcerpt":"verbatim source excerpt","replacementText":"concrete replacement text without [DRAFT prefix","editType":"FIX_RETURN_DESCRIPTION","engineeringVerificationQuestion":"specific check for engineering","nonCausalityNote":"optional disclaimer","writerGuidance":"1 sentence maintainer note"}]}.'
  );
}

export function buildSwarmEnumReminderText() {
  return (
    'ENUM REMINDER (keep tables separate; NEVER put a primaryTheme value in humanFindApply): ' +
    `humanFindApply = ${HUMAN_FIND_APPLY_VALUES.join('|')}; ` +
    `answerability = ${ANSWERABILITY_VALUES.join('|')}; ` +
    `writerAction = ${WRITER_ACTION_VALUES.join('|')}; ` +
    `primaryTheme = ${PRIMARY_THEMES.join('|')}; ` +
    `rootCauseKey = ${ROOT_CAUSE_KEYS.join('|')}.`
  );
}

function estimateMsgChars(msg) {
  let len = String(msg?.role || '').length + String(msg?.content || '').length + 24;
  if (Array.isArray(msg?.tool_calls)) len += JSON.stringify(msg.tool_calls).length;
  if (msg?.tool_call_id) len += String(msg.tool_call_id).length;
  return len;
}

function compactSingleGroupToCap(group, charCap) {
  const cloned = group.map(m => structuredClone(m));
  let total = cloned.reduce((s, m) => s + estimateMsgChars(m), 0);
  if (total <= charCap) return cloned;
  const toolIndices = [];
  for (let i = 0; i < cloned.length; i += 1) {
    if (cloned[i].role === 'tool' && typeof cloned[i].content === 'string') {
      toolIndices.push(i);
    }
  }
  if (toolIndices.length > 0) {
    const nonToolChars = cloned.reduce(
      (s, m, idx) => (toolIndices.includes(idx) ? s : s + estimateMsgChars(m)),
      0
    );
    const availableForTools = Math.max(200, charCap - nonToolChars);
    const perToolCap = Math.max(120, Math.floor(availableForTools / toolIndices.length));
    for (const idx of toolIndices) {
      const content = cloned[idx].content;
      if (content.length > perToolCap) {
        const suffix = '...[truncated]';
        cloned[idx].content =
          content.slice(0, Math.max(0, perToolCap - suffix.length)) + suffix;
      }
    }
  }
  return cloned;
}

export function reconstructTurnSafeMessages(
  turns = [],
  {
    systemPrompt = '',
    userPrompt = '',
    isExternalCloud = false,
    maxGroups = SWARM_RUNTIME_DEFAULTS.maxTranscriptGroups,
  } = {}
) {
  const charCap = isExternalCloud
    ? SWARM_RUNTIME_DEFAULTS.cloudTranscriptCharCap
    : SWARM_RUNTIME_DEFAULTS.localTranscriptCharCap;

  const pinnedSys = [];
  if (systemPrompt) pinnedSys.push({ role: 'system', content: systemPrompt });
  const lastRaw = Array.isArray(turns) && turns.length > 0 ? turns[turns.length - 1] : null;
  const dupTrailingUser =
    Boolean(userPrompt) &&
    lastRaw &&
    (lastRaw.role === 'user' || lastRaw.role === 'user_dm') &&
    String(lastRaw.content || '') === String(userPrompt);
  const trailingUser =
    userPrompt && !dupTrailingUser ? [{ role: 'user', content: userPrompt }] : [];

  const reservedChars =
    pinnedSys.reduce((s, m) => s + estimateMsgChars(m), 0) +
    trailingUser.reduce((s, m) => s + estimateMsgChars(m), 0);
  const bodyCap = Math.max(1024, charCap - reservedChars);

  const normalized = [];
  for (const t of Array.isArray(turns) ? turns : []) {
    if (!t || typeof t !== 'object') continue;
    const role = String(t.role || '');
    if (role === 'system') continue;
    const apiRole =
      role === 'user_dm' ? 'user' : role === 'assistant_dm' ? 'assistant' : role;
    if (!['user', 'assistant', 'tool'].includes(apiRole)) continue;
    const row = {
      role: apiRole,
      content:
        t.content === null || t.content === undefined
          ? apiRole === 'assistant' && Array.isArray(t.tool_calls) && t.tool_calls.length > 0
            ? null
            : ''
          : String(t.content),
    };
    const tcRaw = Array.isArray(t.tool_calls)
      ? t.tool_calls
      : Array.isArray(t.toolCalls)
      ? t.toolCalls
      : null;
    if (apiRole === 'assistant' && tcRaw && tcRaw.length > 0) {
      row.tool_calls = tcRaw.map(tc => ({
        id: String(tc?.id || ''),
        type: 'function',
        function: {
          name: String(tc?.function?.name || tc?.name || ''),
          arguments:
            typeof tc?.function?.arguments === 'string'
              ? tc.function.arguments
              : JSON.stringify(tc?.function?.arguments ?? tc?.args ?? {}),
        },
      }));
    }
    if (apiRole === 'tool' && typeof t.tool_call_id === 'string' && t.tool_call_id) {
      row.tool_call_id = t.tool_call_id;
    }
    normalized.push(row);
  }

  // Group into indivisible atomic logical turns so assistant.tool_calls is never split from tool replies!
  const groups = [];
  let i = 0;
  while (i < normalized.length) {
    const cur = normalized[i];
    if (cur.role === 'assistant' && Array.isArray(cur.tool_calls) && cur.tool_calls.length > 0) {
      const ids = new Set(cur.tool_calls.map(tc => tc.id).filter(Boolean));
      const grp = [cur];
      let j = i + 1;
      while (
        j < normalized.length &&
        normalized[j].role === 'tool' &&
        (ids.size === 0 || ids.has(normalized[j].tool_call_id))
      ) {
        grp.push(normalized[j]);
        j += 1;
      }
      // Drop malformed orphan assistant.tool_calls lacking required tool responses
      const matchedIds = new Set(grp.slice(1).map(m => m.tool_call_id).filter(Boolean));
      if (ids.size === 0 || [...ids].every(id => matchedIds.has(id))) {
        groups.push(grp);
      } else {
        groups.push([{ role: 'assistant', content: cur.content || '(tool call interrupted)' }]);
      }
      i = j;
      continue;
    }
    if (cur.role === 'tool') {
      // Skip stray orphan tool message with no preceding assistant.tool_calls
      i += 1;
      continue;
    }
    groups.push([cur]);
    i += 1;
  }

  // Walk backward retaining complete atomic groups; ALWAYS retain the latest group!
  const kept = [];
  let usedChars = 0;
  for (let gIdx = groups.length - 1; gIdx >= 0; gIdx -= 1) {
    const rawGrp = groups[gIdx];
    const grpChars = rawGrp.reduce((s, m) => s + estimateMsgChars(m), 0);
    if (kept.length === 0) {
      const fitted = grpChars > bodyCap ? compactSingleGroupToCap(rawGrp, bodyCap) : rawGrp;
      kept.unshift(fitted);
      usedChars += fitted.reduce((s, m) => s + estimateMsgChars(m), 0);
      continue;
    }
    if (kept.length >= maxGroups || usedChars + grpChars > bodyCap) break;
    kept.unshift(rawGrp);
    usedChars += grpChars;
  }

  return [...pinnedSys, ...kept.flat(), ...trailingUser];
}

export function buildSwarmPlanSnapshot(swarmSnapshot) {
  const anchor = swarmSnapshot?.anchor || {};
  const plan = swarmSnapshot?.plan || {};
  const tasks = Array.isArray(plan.tasks) ? plan.tasks : [];
  const counts = {
    total: tasks.length,
    done: 0,
    running: 0,
    pending: 0,
    stopped: 0,
    unresolved: 0,
  };
  for (const t of tasks) {
    if (t?.status === 'done') counts.done += 1;
    else if (t?.status === 'running') counts.running += 1;
    else if (t?.status === 'stopped') counts.stopped += 1;
    else if (t?.status === 'unresolved') counts.unresolved += 1;
    else counts.pending += 1;
  }
  const clonedTasks = tasks.map(t => ({ ...t }));
  const threads = buildPlanThreadsFromTasks(plan.threads, clonedTasks);
  return {
    schema: 'zebra-swarm-plan/v2',
    version: 2,
    swarm_id: anchor.swarm_id || plan.swarm_id || '',
    title: truncateWordBoundary(
      swarmSnapshot?.title || plan.title || 'Zebra TechDocs Swarm Audit',
      80,
      plan.goal || ''
    ),
    goal: plan.goal || '',
    status: anchor.status || plan.status || 'RUNNING',
    updated_at: plan.updated_at || new Date().toISOString(),
    concurrency: Number.isInteger(plan.concurrency) ? plan.concurrency : 2,
    max_turns_per_wake: Number.isInteger(plan.max_turns_per_wake)
      ? plan.max_turns_per_wake
      : SWARM_RUNTIME_DEFAULTS.maxTurnsPerWake,
    max_peer_rounds: Number.isInteger(plan.max_peer_rounds)
      ? plan.max_peer_rounds
      : SWARM_RUNTIME_DEFAULTS.maxPeerRounds,
    tasks: clonedTasks,
    threads,
    counts,
    summary: plan.summary || `${counts.done} of ${counts.total} tasks done`,
  };
}

export function bridgeSwarmToRunRecord(
  swarmSnapshot,
  baseMeta = {},
  { bundleAvailable = false } = {}
) {
  const anchor = swarmSnapshot?.anchor || {};
  const messages = (Array.isArray(swarmSnapshot?.messages) ? swarmSnapshot.messages : []).filter(
    m => isPublicSwarmRecord(m)
  );
  const members = Array.isArray(swarmSnapshot?.members) ? swarmSnapshot.members : [];
  const meta = swarmSnapshot?.meta || {};
  const bridgeState = baseMeta.bridgeState || meta.bridgeState || {};
  const now = new Date().toISOString();
  const createdAt = anchor.created_at || baseMeta.createdAt || now;
  const updatedAt = anchor.updated_at || now;
  const caseLedger = Array.isArray(baseMeta.caseLedger || bridgeState.caseLedger)
    ? structuredClone(baseMeta.caseLedger || bridgeState.caseLedger).map(c => {
        if (!c || typeof c !== 'object') return c;
        const timedOut =
          c.finalDisposition === 'UNRESOLVED' && isTimedOutRetryEntry(c);
        const sourceKind =
          c.sourceKind ||
          (isAdHocSourceUrl(c.forum_url) ? 'DIRECT_TECHDOCS_AUDIT' : 'FORUM');
        const outcomeStatus =
          c.outcomeStatus ||
          (timedOut
            ? 'TIMED_OUT_RETRY'
            : c.finalDisposition === 'UNRESOLVED'
            ? 'NEEDS_DEVICE_INFO'
            : c.finalDisposition);
        return {
          ...c,
          sourceKind,
          outcomeStatus,
          editTier: c.editTier || classifyEditTier(c, outcomeStatus),
          liveStatus: c.liveStatus || classifyLiveStatus(c),
        };
      })
    : [];
  const humanReviews = Array.isArray(baseMeta.humanReviews)
    ? structuredClone(baseMeta.humanReviews)
    : [];
  const patterns =
    baseMeta.patterns ||
    bridgeState.patterns ||
    synthesizeCrossCasePatterns(caseLedger, humanReviews, { groupByRootCauseKey: true });
  const providerSnap = baseMeta.providerSnapshot || bridgeState.providerSnapshot || {
    presetId: 'custom_openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'unknown',
    isExternalCloud: true,
  };
  const rawAnchorStatus = String(anchor.status || '').toUpperCase();
  const hasIncompleteCases =
    caseLedger.length > 0 &&
    caseLedger.some(
      c =>
        c?.finalDisposition === 'UNRESOLVED' &&
        (c?.needsRetry ||
          (c?.terminalReason && TERMINAL_UNRESOLVED_REASONS.has(String(c.terminalReason).toUpperCase())))
    );
  const allCasesFailedIncomplete =
    caseLedger.length > 0 &&
    caseLedger.every(
      c =>
        c?.finalDisposition === 'UNRESOLVED' &&
        (c?.needsRetry ||
          (c?.terminalReason && TERMINAL_UNRESOLVED_REASONS.has(String(c.terminalReason).toUpperCase())))
    );
  const status =
    baseMeta.status ||
    (rawAnchorStatus === 'FAILED'
      ? 'FAILED'
      : rawAnchorStatus === 'CANCELLED'
      ? 'CANCELLED'
      : rawAnchorStatus === 'PAUSED'
      ? 'PAUSED'
      : rawAnchorStatus === 'STOPPED' || rawAnchorStatus === 'INCOMPLETE' || meta.budgetCapReached || allCasesFailedIncomplete
      ? 'STOPPED_BUDGET_REACHED'
      : rawAnchorStatus === 'COMPLETED' && !hasIncompleteCases
      ? 'COMPLETED_PENDING_HUMAN_REVIEW'
      : rawAnchorStatus === 'COMPLETED' && hasIncompleteCases
      ? 'STOPPED_BUDGET_REACHED'
      : rawAnchorStatus === 'RUNNING'
      ? 'RUNNING'
      : 'COMPLETED_PENDING_HUMAN_REVIEW');
  const writerReport =
    baseMeta.writerReport ||
    bridgeState.writerReport || {
      synthesizedBy: 'SWARM_WRITER_LLM',
      executiveSummary: `Reviewed ${caseLedger.length} public Zebra developer ${caseLedger.length === 1 ? 'question' : 'questions'}.`,
      verifiedDraftCount: caseLedger.filter(c => Boolean(c.proposedRevisionDraft)).length,
      quarantinedDrafts: [],
      technicalVerificationMeta: buildTechnicalVerificationMeta({
        primaryModel: providerSnap.model,
        verifierModel: baseMeta.verifierModel || meta.verifierModel || providerSnap.model,
        isCrossModel: Boolean(
          baseMeta.verifiedByCrossModel ?? bridgeState.verifiedByCrossModel ?? meta.isCrossModel
        ),
      }),
      generatedAt: updatedAt,
    };
  const events = messages.slice(-600).map((m, idx) => ({
    seq: idx + 1,
    time: m.time || updatedAt,
    stage: String(m.agent || 'SWARM').toUpperCase(),
    type: m.kind === 'brief' ? 'BRIEF' : m.kind === 'control' ? 'CONTROL' : 'BOARD_POST',
    detail: String(m.text || '').slice(0, 500),
  }));
  const stages = baseMeta.stages || bridgeState.stages || buildInitialStagesForBridge(status, updatedAt);
  const headSeq = messages.reduce((max, m) => (Number(m?.seq) > max ? Number(m.seq) : max), 0);
  const runId =
    baseMeta.runId ||
    swarmSnapshot?.linked_run_id ||
    swarmSnapshot?.linkedRunId ||
    anchor.linked_run_id ||
    `swarm-run-${anchor.swarm_id || crypto.randomUUID().slice(0, 8)}`;

  // Filter out any private DM entries from llmLedger strictly!
  const rawLedger = Array.isArray(baseMeta.llmLedger || bridgeState.llmLedger)
    ? (baseMeta.llmLedger || bridgeState.llmLedger).filter(e => isPublicSwarmRecord(e))
    : [];

  const isCrossModel = Boolean(
    baseMeta.verifiedByCrossModel ?? bridgeState.verifiedByCrossModel ?? meta.isCrossModel
  );

  const spansRaw =
    Array.isArray(meta.executionSpans) && meta.executionSpans.length > 0
      ? meta.executionSpans
      : Array.isArray(baseMeta.executionSpans) && baseMeta.executionSpans.length > 0
      ? baseMeta.executionSpans
      : Array.isArray(bridgeState.executionSpans)
      ? bridgeState.executionSpans
      : [];
  const executionSpans = structuredClone(spansRaw);

  const derivedAdmittedDocs = [];
  const seenDocUrls = new Set();
  for (const c of caseLedger) {
    for (const ev of c?.evidence || []) {
      const u = String(ev?.url || '').split('#')[0];
      if (!u || seenDocUrls.has(u)) continue;
      seenDocUrls.add(u);
      derivedAdmittedDocs.push({
        url: u,
        digest: ev.sourceDigest || '',
        edition: ev.sourceEdition || '',
        product: ev.product || '',
      });
    }
  }
  const effectiveScoutSummary = baseMeta.scoutSummary
    ? baseMeta.scoutSummary
    : derivedAdmittedDocs.length > 0
    ? { admittedDocs: derivedAdmittedDocs }
    : null;

  return {
    schema: 'zebra-egm-harness-run/v1',
    provenance: baseMeta.provenance || 'LOCAL_BROWSER_MULTI_AGENT_SWARM',
    runId,
    goal: String(baseMeta.goal || swarmSnapshot?.plan?.goal || swarmSnapshot?.title || 'Swarm TechDocs Audit'),
    productScope: Array.isArray(baseMeta.productScope) ? [...baseMeta.productScope] : [...ALLOWED_PRODUCTS],
    allowRepeatRuns: Boolean(baseMeta.allowRepeatRuns),
    autoScoutTechDocs: baseMeta.autoScoutTechDocs !== false,
    hookConfig: normalizeHookConfig(baseMeta.hookConfig || {}),
    hookLedger: Array.isArray(baseMeta.hookLedger) ? structuredClone(baseMeta.hookLedger) : [],
    hookStats: baseMeta.hookStats || {
      total: 0,
      pass: 0,
      warn: 0,
      block: 0,
      loop: 0,
      bypassed: 0,
      byHook: {},
    },
    providerSnapshot: {
      presetId: providerSnap.presetId,
      baseUrl: providerSnap.baseUrl,
      model: providerSnap.model,
      isExternalCloud: Boolean(providerSnap.isExternalCloud),
      isBuiltInRelay: Boolean(providerSnap.isBuiltInRelay || providerSnap.presetId === 'step5_relay'),
    },
    providerFailure: baseMeta.providerFailure || meta.providerFailure || null,
    skillCatalogVersion: baseMeta.skillCatalogVersion || DOMAIN_SKILL_CATALOG_VERSION,
    skillCatalogSha256: baseMeta.skillCatalogSha256 || '',
    budget: baseMeta.budget || {
      maxCases: Math.max(1, caseLedger.length || 10),
      maxGateIterations: 2,
      maxModelCalls: SWARM_RUNTIME_DEFAULTS.maxTotalLlmCalls,
      modelCallsUsed: rawLedger.length,
      gateIterationsUsed: 0,
    },
    inputs: baseMeta.inputs || {
      forumUrls: [],
      officialUrls: [],
      adHocQuestions: [],
      resolvedForumVersionsByUrl: {},
    },
    resolvedAdHocEditions: baseMeta.resolvedAdHocEditions || {},
    status,
    pauseReason: baseMeta.pauseReason ?? null,
    currentStage: status === 'RUNNING' ? 'ANALYST' : 'DONE',
    stages,
    plannerSummary: null,
    collectorSummary: null,
    scoutSummary: effectiveScoutSummary,
    batch: Array.isArray(baseMeta.batch || bridgeState.batch)
      ? structuredClone(baseMeta.batch || bridgeState.batch)
      : [],
    skippedCases: Array.isArray(baseMeta.skippedCases || bridgeState.skippedCases)
      ? structuredClone(baseMeta.skippedCases || bridgeState.skippedCases)
      : [],
    targetedTermsByCaseId: {},
    llmLedger: structuredClone(rawLedger),
    caseLedger,
    patterns,
    executiveSummary: String(baseMeta.executiveSummary || writerReport.executiveSummary || ''),
    writerReport,
    humanReviews,
    events,
    createdAt,
    updatedAt,
    swarmSummary: {
      swarmId: anchor.swarm_id || '',
      title: String(swarmSnapshot?.title || '').slice(0, 160),
      headSeq,
      memberCount: members.length,
      llmAgentCount: members.filter(m => !isAutomatedCheckMember(m) && m.phase !== 'KILLED').length,
      automatedCheckCount: members.filter(m => isAutomatedCheckMember(m) && m.phase !== 'KILLED').length,
      executionSpans,
      verifiedByCrossModel: isCrossModel,
      isCrossModel,
      bundleAvailable: Boolean(bundleAvailable),
      coordinatorLlmCalls: Number(meta.coordinatorLlmCalls || baseMeta.coordinatorLlmCalls || 0),
      liveSnapshotsCaptured: Number(meta.liveSnapshotsCaptured || baseMeta.liveSnapshotsCaptured || 0),
      followUpCallsUsed: Number(meta.followUpCallsUsed || 0),
      wakeStats: meta.wakeStats ? structuredClone(meta.wakeStats) : emptyWakeStats(),
    },
  };
}

export function createMonitorWatchdog({
  getSnapshot,
  postMonitorAlert,
  persistLastNonMonitorSeq = async () => {},
  intervalMs = SWARM_RUNTIME_DEFAULTS.monitorIntervalMs,
  stallTicks = SWARM_RUNTIME_DEFAULTS.stallTicks,
  maxAlerts = SWARM_RUNTIME_DEFAULTS.maxStallAlerts,
  maxNoOpWaitingReplies = SWARM_RUNTIME_DEFAULTS.maxNoOpWaitingReplies,
  setTimerFn = globalThis.setTimeout,
  clearTimerFn = globalThis.clearTimeout,
  onAlert = () => {},
} = {}) {
  const effectiveInterval = Math.max(10, Number(intervalMs) || SWARM_RUNTIME_DEFAULTS.monitorIntervalMs);
  const MONITOR_RESUME_RE = /@monitor\s+resume\b/i;
  let timer = null;
  let stopped = false;
  let ticking = false;
  let lastNonMonitorSeq = 0;
  let lastSeenSeq = 0;
  let unchangedTicks = 0;
  let stallAlertsSent = 0;
  let consecutiveNoOpReplies = 0;

  function clearTimer() {
    if (timer !== null) {
      try {
        clearTimerFn(timer);
      } catch {}
      timer = null;
    }
  }

  function scheduleNext() {
    clearTimer();
    if (stopped) return;
    timer = setTimerFn(() => {
      void tick();
    }, effectiveInterval);
  }

  function resume() {
    stopped = false;
    unchangedTicks = 0;
    stallAlertsSent = 0;
    consecutiveNoOpReplies = 0;
    scheduleNext();
    return { resumed: true, stopped: false };
  }

  function observeMessage(msg) {
    if (!msg || !Number.isSafeInteger(msg.seq)) return { stopped: false, progressed: false };
    if (msg.seq > lastSeenSeq) lastSeenSeq = msg.seq;

    if (
      msg.agent !== 'monitor' &&
      typeof msg.text === 'string' &&
      MONITOR_RESUME_RE.test(msg.text)
    ) {
      stopped = false;
      unchangedTicks = 0;
      stallAlertsSent = 0;
      consecutiveNoOpReplies = 0;
      if (msg.seq > lastNonMonitorSeq) lastNonMonitorSeq = msg.seq;
      scheduleNext();
      return { stopped: false, resumed: true, progressed: true };
    }

    if (
      msg.agent === 'coordinator' &&
      typeof msg.text === 'string' &&
      msg.text.startsWith('[done]')
    ) {
      stopped = true;
      clearTimer();
      return { stopped: true, progressed: true };
    }

    if (msg.agent === 'monitor') {
      return { stopped: false, progressed: false };
    }

    if (
      msg.agent === 'coordinator' &&
      typeof msg.text === 'string' &&
      NO_OP_WAITING_RE.test(msg.text.trim())
    ) {
      consecutiveNoOpReplies += 1;
      if (consecutiveNoOpReplies >= maxNoOpWaitingReplies) {
        return { stopped: false, progressed: false };
      }
      return { stopped: false, progressed: false };
    }

    consecutiveNoOpReplies = 0;
    if (msg.seq > lastNonMonitorSeq) {
      lastNonMonitorSeq = msg.seq;
      unchangedTicks = 0;
      stallAlertsSent = 0;
      return { stopped: false, progressed: true };
    }
    return { stopped: false, progressed: false };
  }

  function diagnoseSpecificStall(messages, members, runningTasks) {
    const publicMsgs = (Array.isArray(messages) ? messages : []).filter(
      m => isPublicSwarmRecord(m) && m.agent !== 'monitor' && Number.isSafeInteger(m.seq)
    );
    const activeMembers = (Array.isArray(members) ? members : []).filter(
      m => m && m.role !== 'monitor' && m.phase !== 'KILLED' && !m.paused_for_quota
    );
    const byName = new Map(activeMembers.map(m => [m.name, m]));
    const lastPostSeqOf = name => {
      const m = byName.get(name);
      let maxSeq = Number.isSafeInteger(m?.last_post_seq) ? m.last_post_seq : 0;
      for (const msg of publicMsgs) {
        if (msg.agent === name && msg.seq > maxSeq) maxSeq = msg.seq;
      }
      return maxSeq;
    };

    // 1. Build directed "waiting on" edges (latest outgoing @mention per waiting member) & unanswered @mentions
    const unansweredList = [];
    const waitEdges = new Map();
    const seenLatestBySender = new Set();
    for (let i = publicMsgs.length - 1; i >= 0; i -= 1) {
      const msg = publicMsgs[i];
      if (!msg.text) continue;
      const isLatestFromSender = !seenLatestBySender.has(msg.agent);
      seenLatestBySender.add(msg.agent);
      const parsed = parseMentions(msg.text);
      const mentioned = Array.isArray(parsed.memberMentions) ? parsed.memberMentions : [];
      if (!parsed.ok || mentioned.length === 0) continue;
      const sender = byName.get(msg.agent);
      for (const targetName of mentioned) {
        if (targetName === 'all' || targetName === 'monitor' || targetName === msg.agent) continue;
        const target = byName.get(targetName);
        if (!target) continue;
        if (stateOf(target) !== 'waiting' && !target.dm_reply_active) continue;
        if (
          isLatestFromSender &&
          sender &&
          stateOf(sender) === 'waiting' &&
          !waitEdges.has(msg.agent)
        ) {
          waitEdges.set(msg.agent, { target: targetName, seq: msg.seq });
        }
        const targetLastPost = lastPostSeqOf(targetName);
        if (targetLastPost >= msg.seq) continue;
        if (!unansweredList.some(u => u.target === targetName)) {
          unansweredList.push({
            target: targetName,
            from: msg.agent,
            seq: msg.seq,
            channel: msg.channel || 'main',
          });
        }
      }
    }

    // 2. Detect circular wait-chain (e.g., A waiting on B while B waiting on A)
    for (const start of waitEdges.keys()) {
      const visited = [];
      const visitedSet = new Set();
      let cur = start;
      while (cur && waitEdges.has(cur)) {
        if (visitedSet.has(cur)) {
          const cycleStart = visited.indexOf(cur);
          const cycle = visited.slice(cycleStart);
          if (cycle.length >= 2) {
            return {
              reason: 'CIRCULAR_WAIT_CHAIN',
              targetMember: cycle[0],
              cycleMembers: cycle,
              seq: waitEdges.get(cur)?.seq || lastNonMonitorSeq,
            };
          }
          break;
        }
        visitedSet.add(cur);
        visited.push(cur);
        cur = waitEdges.get(cur).target;
      }
    }

    // 3. Detect unanswered @mention targeting a specific idle/waiting member (non-coordinator first, then coordinator)
    const workerUnanswered = unansweredList.find(u => u.target !== 'coordinator');
    if (workerUnanswered) {
      return {
        reason: 'UNANSWERED_MENTION',
        targetMember: workerUnanswered.target,
        from: workerUnanswered.from,
        seq: workerUnanswered.seq,
      };
    }
    const coordUnanswered = unansweredList.find(u => u.target === 'coordinator');
    if (coordUnanswered) {
      return {
        reason: 'UNADDRESSED_WORKER_RESULT',
        targetMember: 'coordinator',
        from: coordUnanswered.from,
        seq: coordUnanswered.seq,
      };
    }

    // 4. Fallback: running tasks with zero active workers -> alert @coordinator
    if (runningTasks.length > 0) {
      const owners = [...new Set(runningTasks.map(t => t.owner || t.caseId).filter(Boolean))];
      return {
        reason: 'RUNNING_TASK_IDLE',
        targetMember: 'coordinator',
        owners,
        runningCount: runningTasks.length,
        seq: lastNonMonitorSeq,
      };
    }
    return null;
  }

  async function tick() {
    if (ticking) return { status: 'BUSY' };
    if (stopped) {
      // Allow @monitor resume posted while dormant to revive the watchdog on next tick check
      const snapCheck = await getSnapshot();
      const msgsCheck = Array.isArray(snapCheck?.messages) ? snapCheck.messages : [];
      let resumedNow = false;
      for (const m of msgsCheck) {
        if (m.seq <= lastSeenSeq) continue;
        const obs = observeMessage(m);
        if (obs.resumed) resumedNow = true;
      }
      if (!resumedNow) return { status: 'STOPPED' };
    }
    ticking = true;
    try {
      const snap = await getSnapshot();
      if (!snap) {
        stopped = true;
        clearTimer();
        return { status: 'NO_SWARM' };
      }
      const messages = Array.isArray(snap.messages) ? snap.messages : [];
      const prevNonMonitor = lastNonMonitorSeq;
      for (const m of messages) {
        if (m.seq <= lastSeenSeq) continue;
        const obs = observeMessage(m);
        if (obs.stopped) {
          return { status: 'STOPPED_ON_DONE' };
        }
      }
      if (lastNonMonitorSeq > prevNonMonitor) {
        await persistLastNonMonitorSeq(lastNonMonitorSeq);
      }

      const tasks = Array.isArray(snap.plan?.tasks) ? snap.plan.tasks : [];
      const runningTasks = tasks.filter(t => t?.status === 'running');
      const members = Array.isArray(snap.members) ? snap.members : [];
      const anyTaskWorkerWorking = members.some(
        m =>
          m?.role !== 'coordinator' &&
          m?.role !== 'monitor' &&
          !m?.dm_reply_active &&
          stateOf(m) === 'working'
      );

      const diagnosis = anyTaskWorkerWorking
        ? null
        : diagnoseSpecificStall(messages, members, runningTasks);

      if (anyTaskWorkerWorking || !diagnosis) {
        unchangedTicks = 0;
        scheduleNext();
        return { status: 'HEALTHY', unchangedTicks, stallAlertsSent };
      }

      unchangedTicks += 1;
      if (unchangedTicks >= stallTicks) {
        if (stallAlertsSent >= maxAlerts) {
          stopped = true;
          clearTimer();
          return { status: 'ALERT_CAP_REACHED', stallAlertsSent };
        }
        stallAlertsSent += 1;
        unchangedTicks = 0;
        let text;
        if (diagnosis.reason === 'CIRCULAR_WAIT_CHAIN') {
          const mentions = diagnosis.cycleMembers.map(n => `@${n}`).join(' ');
          text = `[stall] ${mentions} circular wait-chain detected (${diagnosis.cycleMembers.join(' ↔ ')}) with no progress since #${lastNonMonitorSeq}. Alert ${stallAlertsSent}/${maxAlerts}.`;
        } else if (diagnosis.reason === 'UNANSWERED_MENTION') {
          text = `[stall] @${diagnosis.targetMember} unanswered mention at #${diagnosis.seq} from @${diagnosis.from} with no progress since #${lastNonMonitorSeq}. Alert ${stallAlertsSent}/${maxAlerts}.`;
        } else if (diagnosis.reason === 'UNADDRESSED_WORKER_RESULT') {
          text = `[stall] @coordinator unaddressed post at #${diagnosis.seq} from @${diagnosis.from} with no progress since #${lastNonMonitorSeq}. Alert ${stallAlertsSent}/${maxAlerts}.`;
        } else {
          const owners = diagnosis.owners || [];
          text = `[stall] @coordinator ${runningTasks.length} task(s) remain running with zero active workers since #${lastNonMonitorSeq} (${owners.slice(0, 6).join(', ')}). Alert ${stallAlertsSent}/${maxAlerts}.`;
        }
        await postMonitorAlert({
          text,
          lastNonMonitorSeq,
          alertNumber: stallAlertsSent,
          targetMember: diagnosis.targetMember,
          stallReason: diagnosis.reason,
        });
        onAlert({
          text,
          alertNumber: stallAlertsSent,
          lastNonMonitorSeq,
          targetMember: diagnosis.targetMember,
          stallReason: diagnosis.reason,
        });
        scheduleNext();
        return {
          status: 'ALERT_SENT',
          stallAlertsSent,
          text,
          targetMember: diagnosis.targetMember,
          stallReason: diagnosis.reason,
        };
      }

      scheduleNext();
      return { status: 'WATCHING', unchangedTicks, stallAlertsSent };
    } finally {
      ticking = false;
    }
  }

  return {
    start() {
      if (stopped) return;
      scheduleNext();
    },
    resume,
    tick,
    observeMessage,
    stop() {
      stopped = true;
      clearTimer();
    },
    dispose() {
      stopped = true;
      clearTimer();
    },
    getState() {
      return {
        stopped,
        lastNonMonitorSeq,
        unchangedTicks,
        stallAlertsSent,
        consecutiveNoOpReplies,
      };
    },
  };
}

function chunkTextForChannel(header, items, maxBytes = MAX_POST_BYTES) {
  const chunks = [];
  let current = header;
  for (const item of items) {
    const candidate = current + '\n' + item;
    if (utf8ByteLength(candidate) > maxBytes - 512 && current !== header) {
      chunks.push(current);
      current = `${header} (cont.)\n${item}`;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function buildUrlValidators() {
  return {
    officialLocator: safeStripFragmentForOfficialLocator,
    normalizeForumUrl,
    isAdHocSourceUrl,
  };
}

function buildInitialSemanticPlan(
  swarmId,
  title,
  goal,
  concurrency,
  maxTurnsPerWake,
  maxPeerRounds,
  { fastHybrid = false } = {}
) {
  const now = new Date().toISOString();
  const threadDefs = fastHybrid ? V120_SEMANTIC_THREAD_DEFS : SEMANTIC_THREAD_DEFS;
  const tasks = [
    { id: 'intake-scout', thread: 'intake', owner: 'scout', title: 'Collect & verify public sources', status: 'pending', updatedAt: now },
    {
      id: 'intake-docs',
      thread: fastHybrid ? 'lint' : 'intake',
      owner: 'docs',
      title: fastHybrid ? 'Run 10-rule docs linter advisories' : 'Run 9-rule docs linter advisories',
      status: 'pending',
      updatedAt: now,
    },
    { id: 'synth-writer', thread: 'synthesize', owner: 'writer', title: 'Draft grounded doc edits', status: 'pending', updatedAt: now },
    { id: 'synth-patterns', thread: 'synthesize', owner: 'patterns', title: 'Synthesize root-cause patterns', status: 'pending', updatedAt: now },
  ];
  return {
    schema: 'zebra-swarm-plan/v2',
    version: 2,
    swarm_id: swarmId,
    title: truncateWordBoundary(title, 80, goal),
    goal,
    status: 'RUNNING',
    concurrency,
    max_turns_per_wake: maxTurnsPerWake,
    max_peer_rounds: maxPeerRounds,
    tasks,
    threads: buildPlanThreadsFromTasks(threadDefs.map(d => ({ ...d })), tasks),
    updated_at: now,
  };
}

function normalizeErrorEntry(url, err, remediation) {
  return {
    url: String(url || ''),
    status: Number.isFinite(err?.status) ? err.status : null,
    errorType: String(err?.code || err?.name || 'FETCH_ERROR'),
    message: String(err?.message || 'Source request failed').slice(0, 240),
    remediation:
      remediation ||
      (err?.code === 'OPAQUE_REDIRECT_REJECTED'
        ? 'Grant site access or capture the active tab.'
        : err?.code === 'EDITION_REDIRECT_REJECTED'
        ? 'Confirm exact edition URL; cross-edition redirect was blocked.'
        : 'Retry, grant site access, or capture the active tab.'),
  };
}

function createDocToolsAdapter(swarmCtx) {
  function findDocsForCase(caseId) {
    const batchItem = (swarmCtx.docState.batch || []).find(c => c.id === caseId);
    if (!batchItem) return { ok: false, errorCode: 'CASE_NOT_FOUND', error: `Case "${caseId}" not found.` };
    const digests = new Set([
      ...(batchItem.candidateDocDigests || []),
      ...(batchItem.evidence || []).map(e => e.sourceDigest).filter(Boolean),
      ...(batchItem.supplementaryEvidence || []).map(e => e.sourceDigest).filter(Boolean),
    ]);
    const docs = [...digests]
      .map(d => swarmCtx.docState.officialDocsByDigest.get(d))
      .filter(Boolean);
    return { ok: true, batchItem, docs };
  }

  return {
    list(caseId, docId = null) {
      const found = findDocsForCase(caseId);
      if (!found.ok) return found;
      const filtered = docId
        ? found.docs.filter(d => d.digest === docId || d.digest.startsWith(docId) || d.url === docId)
        : found.docs;
      if (docId && filtered.length === 0) {
        return { ok: false, errorCode: 'DOC_NOT_FOUND', error: `Document "${docId}" not found for ${caseId}.` };
      }
      const advisories = swarmCtx.docState.advisoriesByCaseId.get(caseId) || [];
      return {
        ok: true,
        docs: filtered.map(d => ({
          docId: d.digest,
          url: d.url,
          product: d.product,
          edition: d.edition,
          sections: listDocSections(
            d,
            advisories.filter(a => a.sourceDigest === d.digest)
          ),
        })),
      };
    },
    search(caseId, query, { docId = null, limit = 6 } = {}) {
      const found = findDocsForCase(caseId);
      if (!found.ok) return found;
      const filtered = docId
        ? found.docs.filter(d => d.digest === docId || d.digest.startsWith(docId) || d.url === docId)
        : found.docs;
      if (docId && filtered.length === 0) {
        return { ok: false, errorCode: 'DOC_NOT_FOUND', error: `Document "${docId}" not found for ${caseId}.` };
      }
      const clampedLimit = Math.max(1, Math.min(10, Number(limit) || 6));
      const hits = searchDocSections(filtered, String(query || ''), { limit: clampedLimit });
      return { ok: true, hits };
    },
    read(caseId, docId, anchor, { offset = 0, maxChars = 4000 } = {}) {
      const found = findDocsForCase(caseId);
      if (!found.ok) return found;
      const targetDoc = found.docs.find(
        d => d.digest === docId || d.digest.startsWith(docId) || d.url === docId
      );
      if (!targetDoc) {
        return { ok: false, errorCode: 'DOC_NOT_FOUND', error: `Document "${docId}" not found for ${caseId}.` };
      }
      const res = readDocSection(targetDoc, anchor ?? null, {
        offset: Math.max(0, Number(offset) || 0),
        maxChars: Math.max(200, Math.min(4000, Number(maxChars) || 4000)),
      });
      if (res?.ok && typeof res.text === 'string' && res.text.length > 0) {
        const batchItem = found.batchItem;
        if (!(batchItem.readDocAnchors instanceof Set)) {
          batchItem.readDocAnchors = new Set();
        }
        const normAnc = normalizeAnchorSlug(res.anchor || res.heading || 'intro');
        batchItem.readDocAnchors.add(`${targetDoc.digest}::${normAnc}`);
        const sections = splitSections(targetDoc);
        const matchedSec =
          sections.find(s => res.anchor && s.anchor === res.anchor) ||
          sections.find(
            s =>
              normAnc &&
              (normalizeAnchorSlug(s.anchor) === normAnc ||
                normalizeAnchorSlug(s.heading) === normAnc)
          ) ||
          null;
        const firstBlkIdx = matchedSec?.blockIndices?.[0] ?? 0;
        const docBlockIndices = Array.isArray(matchedSec?.blockIndices)
          ? [...matchedSec.blockIndices]
          : [firstBlkIdx];
        const existingScope = (batchItem.evidence || []).find(
          e => e?.sourceDigest === targetDoc.digest && e?.sourceScope
        )?.sourceScope;
        const sourceScope =
          existingScope ||
          (batchItem.evidenceMatchLevel === 'MINOR_LINE_PATCH'
            ? 'MINOR_LINE_PATCH'
            : batchItem.hasExactEditionEvidence
            ? 'EXACT_EDITION_CANDIDATE'
            : 'FAMILY_OR_MISSING');
        const digest6 = String(targetDoc.digest || '').slice(0, 6);
        const readEvId = `DOC-${digest6}-${firstBlkIdx}`;
        if (!Array.isArray(batchItem.supplementaryEvidence)) {
          batchItem.supplementaryEvidence = [];
        }
        const existingSupp = batchItem.supplementaryEvidence.find(
          e =>
            e &&
            e.fromReadDocSection === true &&
            e.sourceDigest === targetDoc.digest &&
            e.id === readEvId &&
            (e.excerptLocator?.start ?? 0) === (res.offset ?? 0)
        );
        if (!existingSupp) {
          batchItem.supplementaryEvidence.push({
            id: readEvId,
            url: res.anchor ? `${targetDoc.url}#${res.anchor}` : targetDoc.url,
            facts: res.text,
            sourceScope,
            sourceDigest: targetDoc.digest,
            sourceEdition: targetDoc.edition,
            product: targetDoc.product,
            sectionHeading: String(res.heading || ''),
            truncated: Boolean(res.truncated),
            excerptLocator: {
              sectionIndex: null,
              blockIndex: firstBlkIdx,
              docBlockIndex: firstBlkIdx,
              docBlockIndices,
              start: res.offset ?? 0,
              end: (res.offset ?? 0) + res.text.length,
            },
            supplementary: true,
            fromReadDocSection: true,
          });
        }
      }
      return res;
    },
  };
}

function buildCoordinatorStatusDigest(swarmCtx) {
  const cs = swarmCtx.caseRuntimeState;
  const ds = swarmCtx.docState;
  const shards = [...cs.casesOfShard.entries()].map(([verifierName, caseIds]) => {
    const pass1WorkersDone = caseIds.filter(cid => cs.pass1Verdicts.has(`worker:${cid}`)).length;
    const pass1VerifiersDone = caseIds.filter(cid => cs.pass1Verdicts.has(`verifier:${cid}`)).length;
    const barrierCleared = Boolean(cs.shardBarrierCleared.get(verifierName));
    const pendingReview = caseIds.filter(cid => cs.reviewState.get(cid) === 'pending');
    const reviewDone = caseIds.filter(cid => cs.reviewState.get(cid) === 'done');
    return {
      verifier: verifierName,
      caseIds,
      pass1WorkersDone,
      pass1VerifiersDone,
      barrierCleared,
      pendingReview,
      reviewDoneCount: reviewDone.length,
    };
  });
  const candidateCount = [...cs.finalCaseEntries.values()].filter(
    e => e.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
  ).length;
  const concludedCases = Object.fromEntries(
    [...cs.finalCaseEntries.entries()].map(([id, e]) => [id, e.finalDisposition])
  );
  const caseSummaries = [...cs.finalCaseEntries.values()].map(e => ({
    id: e.id,
    disposition: e.finalDisposition,
    rootCauseKey: e.rootCauseKey || null,
    defectiveAnchor: e.defectiveAnchor || null,
  }));
  const establishedCandidatePatterns = cs.finalPatterns?.establishedCandidatePatterns ?? null;
  const members = (swarmCtx.shadow.members || [])
    .filter(m => m.phase !== 'KILLED')
    .map(m => ({
      name: m.name,
      role: m.role,
      state: stateOf(m),
    }));
  const activeVerifiers = (swarmCtx.shadow.members || [])
    .filter(m => /^verifier-\d+$/i.test(m.name) && m.phase !== 'KILLED')
    .map(m => m.name);
  const unverifiedCases = ds.batch
    .filter(c => !cs.pass1Verdicts.has(`verifier:${c.id}`))
    .map(c => ({
      caseId: c.id,
      expectedVerifier: cs.shardOfCase.get(c.id) || null,
      workerDone: cs.pass1Verdicts.has(`worker:${c.id}`),
      verifierDone: false,
    }));
  const pendingSteeringMessages = (swarmCtx.shadow.messages || [])
    .filter(
      msg =>
        msg?.agent === 'user' &&
        (swarmCtx.pendingSteeringSeqs?.has(msg.seq) ?? false)
    )
    .map(msg => ({
      seq: msg.seq,
      channel: msg.channel || 'main',
      text: String(msg.text || '').slice(0, 600),
      time: msg.time || '',
    }));
  return {
    phaseFlags: {
      scoutDone: ds.scoutDone,
      docsDone: ds.docsDone,
      pendingDocsAfterScout: Boolean(ds.pendingDocsAfterScout),
      casesSpawned: cs.casesSpawned,
      verifiersSpawned: cs.verifiersSpawned,
      allCasesAdjudicated:
        ds.batch.length > 0 && cs.finalCaseEntries.size >= ds.batch.length,
      candidateCount,
      writerDone: cs.writerDone,
      patternsDone: cs.patternsDone,
    },
    validThreadIds: ['intake', 'cases', 'verify', 'synthesize'],
    availableDocTools: ['list_doc_sections', 'search_doc_sections', 'read_doc_section'],
    pendingSteeringMessages,
    budget: {
      llmCallsUsed: swarmCtx.budget.llmCallsUsed,
      maxTotalLlmCalls: swarmCtx.budget.maxTotalLlmCalls,
      phaseReserve: swarmCtx.budget.phaseReserve,
      remainingForPass1: Math.max(
        0,
        swarmCtx.budget.maxTotalLlmCalls - swarmCtx.budget.phaseReserve - swarmCtx.budget.llmCallsUsed
      ),
      coordinatorLlmCalls: swarmCtx.budget.coordinatorLlmCalls,
      maxCoordinatorTurns: swarmCtx.budget.maxCoordinatorTurns,
    },
    batchSummary: ds.batch.map((c, idx) => ({
      worker: `case-${idx + 1}`,
      caseId: c.id,
      verifier: cs.shardOfCase.get(c.id) || null,
      title: String(c.title || c.id).slice(0, 80),
      edition: c.edition || '',
      editionMismatch: ds.editionMismatches.some(em => em.caseId === c.id),
    })),
    admittedEditions: [...new Set(ds.batch.map(c => c.edition).filter(Boolean))],
    recommendedShardCount: ds.batch.length > 0 ? Math.max(1, Math.ceil(ds.batch.length / 4)) : 0,
    activeVerifiers,
    unverifiedCases,
    concludedCases,
    caseSummaries,
    establishedCandidatePatterns,
    shards,
    members,
    scoutErrorsCount: ds.scoutErrors.length,
    editionMismatches: ds.editionMismatches,
  };
}

function buildCompactVerdictSummaryForReview(label, verdict, check) {
  const validClaims = (check?.verifiedClaims || [])
    .filter(vc => vc.quotesValid)
    .map(vc => `${vc.id}: ${vc.text}`);
  const hasExact = (check?.verifiedClaims || []).some(
    vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
  );
  return [
    `${label}: action=${verdict?.writerAction || 'NONE'}, hfa=${verdict?.humanFindApply || 'NONE'}, coreTask=${verdict?.coreTaskAnswerability || verdict?.answerability || 'NONE'}, coreSectionLocated=${Boolean(verdict?.coreSectionLocated)}, exactQuoteValid=${hasExact}, theme=${verdict?.primaryTheme || 'NONE'}, rootCause=${verdict?.rootCauseKey || 'NONE'}, anchor=${verdict?.defectiveAnchor || 'none'}`,
    `challengeReason: ${verdict?.challengeReason || '(none provided)'}`,
    `claims: ${validClaims.length > 0 ? validClaims.join(' | ') : '(no valid claims)'}`,
  ].join('\n');
}

export function createSwarmRuntime({
  store = null,
  indexedDB = globalThis.indexedDB,
  locks = globalThis.navigator?.locks,
  wakeEngine: externalWakeEngine = null,
  fetchFn = globalThis.fetch,
  providerConfig,
  apiKey = '',
  verifierProviderConfig = null,
  verifierApiKey = '',
  doc = null,
  officialStore = null,
  forumStore = null,
  auditStore = null,
  sourceStore = null,
  onUpdate = null,
  hooks = {},
  runtimeOptions = {},
  ownsStoreDefault = false,
} = {}) {
  const maxTurnsPerWake = Math.max(
    2,
    Number(runtimeOptions.maxTurnsPerWake ?? SWARM_RUNTIME_DEFAULTS.maxTurnsPerWake) || 8
  );
  const turnTimeoutMs =
    runtimeOptions.turnTimeoutMs ?? SWARM_RUNTIME_DEFAULTS.turnTimeoutMs;
  const toolTimeoutMs =
    runtimeOptions.toolTimeoutMs ?? SWARM_RUNTIME_DEFAULTS.toolTimeoutMs;
  const overallSwarmTimeoutMs =
    runtimeOptions.overallSwarmTimeoutMs ?? SWARM_RUNTIME_DEFAULTS.overallSwarmTimeoutMs;
  const maxMalformedJsonRetries =
    runtimeOptions.maxMalformedJsonRetries ?? SWARM_RUNTIME_DEFAULTS.maxMalformedJsonRetries;
  const maxPeerRounds =
    runtimeOptions.maxPeerRounds ?? SWARM_RUNTIME_DEFAULTS.maxPeerRounds;
  const monitorIntervalMs =
    runtimeOptions.monitorIntervalMs ?? SWARM_RUNTIME_DEFAULTS.monitorIntervalMs;
  const snapshotDebounceMs =
    runtimeOptions.snapshotDebounceMs ?? SWARM_RUNTIME_DEFAULTS.snapshotDebounceMs;
  const followUpTtlMs =
    runtimeOptions.followUpTtlMs ?? SWARM_RUNTIME_DEFAULTS.followUpTtlMs;
  const maxFollowUpTurns =
    runtimeOptions.maxFollowUpTurns ?? SWARM_RUNTIME_DEFAULTS.maxFollowUpTurns;
  const maxFollowUpCalls =
    runtimeOptions.maxFollowUpCalls ?? SWARM_RUNTIME_DEFAULTS.maxFollowUpCalls;

  let defaultProviderConfig = providerConfig || null;
  let defaultApiKey = String(apiKey || '');
  let defaultVerifierConfig = verifierProviderConfig || null;
  let defaultVerifierApiKey = String(verifierApiKey || '');
  let defaultDoc = doc || null;

  const swarmContexts = new Map();
  const pausedSwarms = new Set();
  const subscribers = new Set();
  const runtimeSecrets = new Set();
  let disposed = false;

  if (typeof onUpdate === 'function') {
    // Kept separate from subscribers so unsubscribe doesn't remove constructor callback
  }

  function addSecret(k) {
    if (typeof k === 'string' && k.trim().length >= 8) {
      runtimeSecrets.add(k.trim());
    }
  }
  addSecret(defaultApiKey);
  addSecret(defaultVerifierApiKey);

  let ownStore = store;
  let ownsStore = Boolean(ownsStoreDefault || !store);

  async function ensureStore() {
    if (!ownStore) {
      ownStore = await createSwarmStore({ indexedDB, locks });
      ownsStore = true;
    }
    return ownStore;
  }

  function scrub(text, extraKeys = []) {
    return scrubSwarmSecrets(text, [...runtimeSecrets, ...extraKeys]);
  }

  function buildSnapshotFromShadow(swarmCtx) {
    const sh = swarmCtx.shadow;
    const wakeStats = swarmCtx.wakeEngine?.getStats
      ? swarmCtx.wakeEngine.getStats()
      : emptyWakeStats();
    const metaOut = {
      ...structuredClone(sh.meta || {}),
      channelRegistry: structuredClone(sh.channelRegistry || {}),
      wakeStats,
      scoutErrors: structuredClone(swarmCtx.docState.scoutErrors || []),
      docsLintSummary: structuredClone(swarmCtx.docState.docsLintSummary || []),
      editionMismatches: structuredClone(swarmCtx.docState.editionMismatches || []),
      coordinatorLlmCalls: swarmCtx.budget.coordinatorLlmCalls,
      isCrossModel: Boolean(swarmCtx.configSnapshot?.isCrossModel),
      liveSnapshotsCaptured: swarmCtx.liveSnapshotsCaptured,
      followUpCallsUsed: swarmCtx.budget.followUpCallsUsed,
      runtimeErrors: structuredClone(swarmCtx.runtimeErrors || []),
      evidenceSnapshots: structuredClone(sh.meta?.evidenceSnapshots || []),
    };
    const projectedMembers = structuredClone(sh.members || []).map(m =>
      projectRosterMember(m, sh.messages || [])
    );
    const projectedMessages = structuredClone(sh.messages || []).map(msg =>
      projectBoardMessage(msg, projectedMembers)
    );
    const llmAgentCount = projectedMembers.filter(m => !m.isAutomatedCheck && m.phase !== 'KILLED').length;
    const automatedCheckCount = projectedMembers.filter(m => m.isAutomatedCheck && m.phase !== 'KILLED').length;
    metaOut.llmAgentCount = llmAgentCount;
    metaOut.automatedCheckCount = automatedCheckCount;
    metaOut.executionSpans = Array.isArray(swarmCtx.executionSpans)
      ? structuredClone(swarmCtx.executionSpans)
      : [];
    metaOut.llmCallsUsed = swarmCtx.budget.llmCallsUsed;
    metaOut.maxTotalLlmCalls = swarmCtx.budget.maxTotalLlmCalls;
    metaOut.pausedByUser = Boolean(sh.meta?.pausedByUser || swarmCtx.userPaused);
    const linkedRunId = sh.linked_run_id || sh.anchor?.linked_run_id || null;
    const snapOut = {
      swarm_id: sh.swarm_id,
      title: sh.title,
      anchor: {
        ...structuredClone(sh.anchor || { swarm_id: sh.swarm_id, status: 'RUNNING' }),
        linked_run_id: linkedRunId,
      },
      linked_run_id: linkedRunId,
      linkedRunId,
      read_only: Boolean(sh.read_only),
      head_seq: sh.head_seq,
      revision: sh.revision,
      members: projectedMembers,
      messages: projectedMessages,
      plan: sh.plan ? structuredClone(sh.plan) : null,
      meta: metaOut,
    };
    snapOut.meta.viewSummary = buildSwarmViewSummary(snapOut);
    return snapOut;
  }

  function enqueueWrite(swarmCtx, taskFn) {
    const next = swarmCtx.writeQueue.then(taskFn, taskFn);
    swarmCtx.writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  function applyStateMutation(swarmCtx, mutatorOrDesc) {
    if (typeof mutatorOrDesc === 'function') {
      mutatorOrDesc(swarmCtx.shadow);
      swarmCtx.shadow.revision += 1;
      swarmCtx.shadow.head_seq = (swarmCtx.shadow.messages || []).reduce(
        (max, m) => (Number(m?.seq) > max ? Number(m.seq) : max),
        swarmCtx.shadow.head_seq || 0
      );
      const snapshotMembers = structuredClone(swarmCtx.shadow.members || []);
      const snapshotMeta = structuredClone(swarmCtx.shadow.channelRegistry || {});
      void enqueueWrite(swarmCtx, async () => {
        for (const m of snapshotMembers) {
          try {
            await swarmCtx.realStore.putMember(swarmCtx.swarmId, m);
          } catch {}
        }
        try {
          await swarmCtx.realStore.setMeta(swarmCtx.swarmId, 'channelRegistry', snapshotMeta);
        } catch {}
      });
      scheduleEmitSnapshot(swarmCtx.swarmId);
      return undefined;
    }

    const desc = mutatorOrDesc;
    if (!desc || typeof desc !== 'object') return undefined;
    const id = desc.swarmId || swarmCtx.swarmId;
    switch (desc.type) {
      case 'add_members':
        return swarmCtx.store.addMembers(id, desc.members || []);
      case 'update_member':
        return swarmCtx.store.updateMember(id, desc.memberName, desc.updater);
      case 'set_channel_registry':
        return swarmCtx.store.setMeta(id, 'channelRegistry', desc.channelRegistry || {});
      case 'put_plan':
        return swarmCtx.store.putPlan(id, desc.plan);
      case 'append_message':
        return swarmCtx.store.appendMessage(id, desc.message, desc.options || {});
      case 'set_title':
        return swarmCtx.store.setTitle(id, desc.title);
      default:
        return undefined;
    }
  }

  async function emitSnapshotNow(swarmCtx) {
    if (!swarmCtx || disposed) return null;
    if (swarmCtx.lastEmittedRev === swarmCtx.shadow.revision) {
      return buildSnapshotFromShadow(swarmCtx);
    }
    swarmCtx.lastEmittedRev = swarmCtx.shadow.revision;
    if (!swarmCtx.completed && !swarmCtx.incomplete && !swarmCtx.failed && !swarmCtx.cancelled) {
      swarmCtx.liveSnapshotsCaptured += 1;
    } else if (swarmCtx.liveSnapshotsCaptured === 0) {
      swarmCtx.liveSnapshotsCaptured = 1;
    }
    const snap = buildSnapshotFromShadow(swarmCtx);
    const deliver = async fn => {
      try {
        await fn(snap);
      } catch {}
    };
    if (typeof onUpdate === 'function') {
      await deliver(onUpdate);
    }
    for (const sub of [...subscribers]) {
      await deliver(sub);
    }
    return snap;
  }

  function scheduleEmitSnapshot(swarmId, { immediate = false } = {}) {
    const swarmCtx = swarmContexts.get(swarmId);
    if (!swarmCtx || disposed) return;
    if (immediate) {
      if (swarmCtx.snapshotTimer !== null) {
        clearTimeout(swarmCtx.snapshotTimer);
        swarmCtx.snapshotTimer = null;
      }
      swarmCtx.pendingSnapshot = false;
      void emitSnapshotNow(swarmCtx);
      return;
    }
    if (swarmCtx.snapshotTimer === null) {
      // Leading edge fires immediately, then trailing edge coalesces bursts within 50ms.
      void emitSnapshotNow(swarmCtx);
      swarmCtx.pendingSnapshot = false;
      swarmCtx.snapshotTimer = setTimeout(() => {
        swarmCtx.snapshotTimer = null;
        if (swarmCtx.pendingSnapshot) {
          swarmCtx.pendingSnapshot = false;
          void emitSnapshotNow(swarmCtx);
        }
      }, Math.max(0, snapshotDebounceMs));
    } else {
      swarmCtx.pendingSnapshot = true;
    }
  }

  function createShadowStoreProxy(swarmCtx) {
    const rs = swarmCtx.realStore;
    const isBaseMemberKilled = key => {
      const base = baseMemberNameOf(key);
      const m = (swarmCtx.shadow.members || []).find(x => x.name === base);
      return m?.phase === 'KILLED';
    };

    return {
      async getSnapshot(id) {
        if (id !== swarmCtx.swarmId) return rs.getSnapshot(id);
        return buildSnapshotFromShadow(swarmCtx);
      },
      async getMeta(id, key) {
        if (id !== swarmCtx.swarmId) return rs.getMeta(id, key);
        if (key === 'channelRegistry') return structuredClone(swarmCtx.shadow.channelRegistry || {});
        if (key in (swarmCtx.shadow.meta || {})) return structuredClone(swarmCtx.shadow.meta[key]);
        return rs.getMeta(id, key);
      },
      async setMeta(id, key, value) {
        if (id === swarmCtx.swarmId) {
          if (key === 'channelRegistry') {
            swarmCtx.shadow.channelRegistry = structuredClone(value || {});
          } else {
            swarmCtx.shadow.meta[key] = structuredClone(value);
          }
          swarmCtx.shadow.revision += 1;
          scheduleEmitSnapshot(id);
        }
        return enqueueWrite(swarmCtx, () => rs.setMeta(id, key, value));
      },
      async getPlan(id) {
        if (id !== swarmCtx.swarmId) return rs.getPlan(id);
        return swarmCtx.shadow.plan ? structuredClone(swarmCtx.shadow.plan) : null;
      },
      async putPlan(id, plan) {
        if (id === swarmCtx.swarmId) {
          const prevThreads = (swarmCtx.shadow.plan?.threads || []).map(t => `${t.id}:${t.status}`).join(',');
          swarmCtx.shadow.plan = structuredClone(plan);
          swarmCtx.shadow.revision += 1;
          const nextThreads = (plan?.threads || []).map(t => `${t.id}:${t.status}`).join(',');
          scheduleEmitSnapshot(id, { immediate: prevThreads !== nextThreads });
        }
        return enqueueWrite(swarmCtx, () => rs.putPlan(id, plan));
      },
      async setTitle(id, title) {
        const res = await enqueueWrite(swarmCtx, () => rs.setTitle(id, title));
        if (res?.ok && id === swarmCtx.swarmId) {
          swarmCtx.shadow.title = String(title || '');
          swarmCtx.shadow.revision += 1;
          scheduleEmitSnapshot(id);
        }
        return res;
      },
      async setSwarmStatus(id, status) {
        const res = await enqueueWrite(swarmCtx, () => rs.setSwarmStatus(id, status));
        if (id === swarmCtx.swarmId) {
          swarmCtx.shadow.anchor = {
            ...(swarmCtx.shadow.anchor || { swarm_id: id }),
            status,
            updated_at: new Date().toISOString(),
          };
          swarmCtx.shadow.revision += 1;
          scheduleEmitSnapshot(id, { immediate: true });
        }
        return res;
      },
      async setLinkedRunId(id, linkedRunId) {
        const res =
          typeof rs.setLinkedRunId === 'function'
            ? await enqueueWrite(swarmCtx, () => rs.setLinkedRunId(id, linkedRunId))
            : { ok: true };
        if (id === swarmCtx.swarmId) {
          swarmCtx.shadow.linked_run_id = linkedRunId || null;
          swarmCtx.shadow.anchor = {
            ...(swarmCtx.shadow.anchor || { swarm_id: id }),
            linked_run_id: linkedRunId || null,
          };
          swarmCtx.shadow.revision += 1;
          scheduleEmitSnapshot(id);
        }
        return res;
      },
      async putMember(id, memberRec) {
        if (id === swarmCtx.swarmId) {
          const idx = swarmCtx.shadow.members.findIndex(m => m.name === memberRec.name);
          const cloned = structuredClone(memberRec);
          if (idx >= 0) swarmCtx.shadow.members[idx] = cloned;
          else swarmCtx.shadow.members.push(cloned);
          swarmCtx.shadow.revision += 1;
          scheduleEmitSnapshot(id);
        }
        return enqueueWrite(swarmCtx, () => rs.putMember(id, memberRec));
      },
      async addMembers(id, newMembers) {
        if (id === swarmCtx.swarmId) {
          for (const m of newMembers) {
            const idx = swarmCtx.shadow.members.findIndex(x => x.name === m.name);
            const cloned = structuredClone(m);
            if (idx >= 0) swarmCtx.shadow.members[idx] = cloned;
            else swarmCtx.shadow.members.push(cloned);
          }
          swarmCtx.shadow.revision += 1;
          scheduleEmitSnapshot(id);
        }
        return enqueueWrite(swarmCtx, () => rs.addMembers(id, newMembers));
      },
      async updateMember(id, memberName, updater) {
        if (id === swarmCtx.swarmId) {
          const idx = swarmCtx.shadow.members.findIndex(m => m.name === memberName);
          if (idx >= 0) {
            const updated = updater(structuredClone(swarmCtx.shadow.members[idx]));
            swarmCtx.shadow.members[idx] = structuredClone(updated);
            swarmCtx.shadow.revision += 1;
            scheduleEmitSnapshot(id);
            await enqueueWrite(swarmCtx, () => rs.putMember(id, updated));
            return updated;
          }
        }
        return enqueueWrite(swarmCtx, () => rs.updateMember(id, memberName, updater));
      },
      async appendMessage(id, msg, opts = {}) {
        const res = await enqueueWrite(swarmCtx, () => rs.appendMessage(id, msg, opts));
        if (res?.ok && id === swarmCtx.swarmId && !res.data?.deduplicated) {
          const saved = res.data.message;
          if (!swarmCtx.shadow.messages.some(m => m.seq === saved.seq)) {
            swarmCtx.shadow.messages.push(structuredClone(saved));
            swarmCtx.shadow.messages.sort((a, b) => a.seq - b.seq);
          }
          swarmCtx.shadow.head_seq = Math.max(swarmCtx.shadow.head_seq || 0, saved.seq);
          swarmCtx.shadow.revision += 1;
          const isImmediate =
            saved.agent === 'user' ||
            (saved.agent === 'coordinator' && String(saved.text || '').startsWith('[done]'));
          scheduleEmitSnapshot(id, { immediate: isImmediate });
        }
        return res;
      },
      async putScratchpad(id, key, data) {
        if (id === swarmCtx.swarmId && isBaseMemberKilled(key)) {
          return { ok: false, errorCode: 'TARGET_KILLED', error: `Member for "${key}" is killed.` };
        }
        if (id === swarmCtx.swarmId) {
          swarmCtx.scratchpadKeys.add(String(key));
          swarmCtx.shadow.revision += 1;
          scheduleEmitSnapshot(id);
        }
        return enqueueWrite(swarmCtx, () => rs.putScratchpad(id, key, data));
      },
      async getScratchpad(id, key) {
        return rs.getScratchpad(id, key);
      },
      async deleteScratchpad(id, key) {
        if (id === swarmCtx.swarmId) {
          const base = baseMemberNameOf(key);
          const toDelete = [...swarmCtx.scratchpadKeys].filter(
            k => k === base || k.startsWith(`${base}::`)
          );
          if (!toDelete.includes(key)) toDelete.push(key);
          for (const k of toDelete) {
            swarmCtx.scratchpadKeys.delete(k);
          }
          return enqueueWrite(swarmCtx, async () => {
            for (const k of toDelete) {
              try {
                await rs.deleteScratchpad(id, k);
              } catch {}
            }
          });
        }
        return enqueueWrite(swarmCtx, () => rs.deleteScratchpad(id, key));
      },
      async deleteScratchpadsByMember(id, baseMemberName) {
        const base = baseMemberNameOf(baseMemberName);
        if (id === swarmCtx.swarmId) {
          const toDelete = [...swarmCtx.scratchpadKeys].filter(
            k => k === base || k.startsWith(`${base}::`)
          );
          for (const k of toDelete) swarmCtx.scratchpadKeys.delete(k);
        }
        return enqueueWrite(swarmCtx, async () => {
          if (typeof rs.deleteScratchpadsByMember === 'function') {
            return rs.deleteScratchpadsByMember(id, base);
          }
          try {
            await rs.deleteScratchpad(id, base);
          } catch {}
        });
      },
      async appendTranscriptTurn(id, key, turn) {
        return enqueueWrite(swarmCtx, () => rs.appendTranscriptTurn(id, key, turn));
      },
      async getTranscript(id, key) {
        return rs.getTranscript(id, key);
      },
      async listSwarms() {
        return rs.listSwarms?.() || [];
      },
      async recoverInterruptedSwarms(opts) {
        return rs.recoverInterruptedSwarms?.(opts);
      },
    };
  }

  function updateMemberTool(swarmCtx, memberName, toolName) {
    const m = swarmCtx.shadow.members.find(x => x.name === memberName);
    if (m) {
      m.current_tool = toolName ? String(toolName).slice(0, 64) : null;
      swarmCtx.shadow.revision += 1;
      scheduleEmitSnapshot(swarmCtx.swarmId);
    }
  }

  function setPlanTaskStatus(swarmCtx, taskId, status, extra = {}) {
    if (!swarmCtx.shadow.plan) return;
    const plan = swarmCtx.shadow.plan;
    const task = (plan.tasks || []).find(t => t.id === taskId);
    if (!task) return;
    const prev = task.status;
    task.status = status;
    Object.assign(task, extra, { updatedAt: new Date().toISOString() });
    plan.threads = buildPlanThreadsFromTasks(
      getThreadDefsForSwarm(swarmCtx).map(d => ({ ...d })),
      plan.tasks
    );
    plan.updated_at = new Date().toISOString();
    swarmCtx.shadow.revision += 1;
    void enqueueWrite(swarmCtx, () => swarmCtx.realStore.putPlan(swarmCtx.swarmId, structuredClone(plan)));
    scheduleEmitSnapshot(swarmCtx.swarmId, { immediate: prev !== status });
  }

  function upsertCasePlanTasks(swarmCtx, batch) {
    if (!swarmCtx.shadow.plan) return;
    const plan = swarmCtx.shadow.plan;
    const now = new Date().toISOString();
    const keepStatic = (plan.tasks || []).filter(
      t => t.thread === 'intake' || t.thread === 'lint' || t.thread === 'synthesize'
    );
    const caseTasks = [];
    const verifyTasks = [];
    batch.forEach((c, idx) => {
      const shardIdx = Math.floor(idx / 4) + 1;
      const vName = `verifier-${shardIdx}`;
      caseTasks.push({
        id: `case-${idx + 1}`,
        caseId: c.id,
        owner: `case-${idx + 1}`,
        thread: 'cases',
        title: String(c.title || c.id).slice(0, 120),
        status: 'pending',
        targetUrl: c.evidence?.[0]?.url || '',
        sourceUrl: c.forum_url || '',
        evidenceMatchLevel: c.evidenceMatchLevel || 'FAMILY_OR_MISSING',
        disposition: null,
        updatedAt: now,
      });
      verifyTasks.push({
        id: `verify-${idx + 1}`,
        caseId: c.id,
        owner: vName,
        thread: 'verify',
        title: `Blind check: ${String(c.title || c.id).slice(0, 100)}`,
        status: 'pending',
        targetUrl: c.evidence?.[0]?.url || '',
        sourceUrl: c.forum_url || '',
        updatedAt: now,
      });
    });
    plan.tasks = [
      ...keepStatic.filter(t => t.thread === 'intake' || t.thread === 'lint'),
      ...caseTasks,
      ...verifyTasks,
      ...keepStatic.filter(t => t.thread === 'synthesize'),
    ];
    plan.threads = buildPlanThreadsFromTasks(
      getThreadDefsForSwarm(swarmCtx).map(d => ({ ...d })),
      plan.tasks
    );
    plan.updated_at = now;
    swarmCtx.shadow.revision += 1;
    void enqueueWrite(swarmCtx, () => swarmCtx.realStore.putPlan(swarmCtx.swarmId, structuredClone(plan)));
    scheduleEmitSnapshot(swarmCtx.swarmId, { immediate: true });
  }

  function buildToolContext(swarmCtx, callerName) {
    const member = swarmCtx.shadow.members.find(m => m.name === callerName);
    const role = member?.role || 'worker';
    const isVerifierTarget = role === 'verifier' || isVerifierName(callerName);
    const cfgSnap = swarmCtx.configSnapshot;
    const docTools = createDocToolsAdapter(swarmCtx);

    return {
      store: swarmCtx.store,
      swarmId: swarmCtx.swarmId,
      caller: callerName,
      callerRole: role,
      wakeEngine: swarmCtx.wakeEngine,
      rateLimiter: swarmCtx.rateLimiter,
      quotaTracker: swarmCtx.quotaTracker,
      apiKey: isVerifierTarget ? cfgSnap.verifierApiKey : cfgSnap.primaryApiKey,
      providerBaseUrl: isVerifierTarget ? cfgSnap.verifier.baseUrl : cfgSnap.primary.baseUrl,
      sharedDataBoundaryRule: SHARED_DATA_BOUNDARY_RULE,
      urlValidators: buildUrlValidators(),
      isPermittedEndpoint: isPermittedEndpointUrl,
      allowedPresets: Object.keys(PROVIDER_PRESETS),
      liveWorkerCap: DEFAULT_LIVE_WORKER_CAP,
      helperCap: DEFAULT_HELPER_CAP,
      disableHelperSpawning:
        isCaseAuditMember({ role, name: callerName }) ||
        isVerifierOrColdRole({ role, name: callerName }),
      activeReviewPairs: swarmCtx.caseRuntimeState.activeReviewPairs,
      applyStateMutation: mutator => applyStateMutation(swarmCtx, mutator),
      docTools,
      onToolEvent: ev => {
        if (ev?.tool) updateMemberTool(swarmCtx, callerName, ev.tool);
      },
      onPlanUpdate: async patch => {
        const cur = swarmCtx.shadow.plan || buildInitialSemanticPlan(swarmCtx.swarmId, swarmCtx.shadow.title, '', 2, maxTurnsPerWake, maxPeerRounds);
        if (Array.isArray(patch?.tasks)) {
          cur.tasks = patch.tasks.map(t => ({ ...t }));
        }
        if (typeof patch?.summary === 'string') cur.summary = patch.summary.slice(0, 240);
        if (typeof patch?.status === 'string') cur.status = patch.status;
        cur.threads = buildPlanThreadsFromTasks(
          Array.isArray(patch?.threads) ? patch.threads : SEMANTIC_THREAD_DEFS.map(d => ({ ...d })),
          cur.tasks
        );
        cur.updated_at = new Date().toISOString();
        await swarmCtx.store.putPlan(swarmCtx.swarmId, cur);
        return { ok: true, data: { plan: buildSwarmPlanSnapshot(buildSnapshotFromShadow(swarmCtx)) } };
      },
      onSubmitVerdict: async (caller, caseId, payload) => {
        return handleSubmitVerdict(swarmCtx, caller, caseId, payload);
      },
    };
  }

  async function postSystemMessage(swarmCtx, agent, text, { channel = 'main', kind = '' } = {}) {
    const cleaned = scrub(text);
    const bodyBytes = utf8ByteLength(cleaned);
    const bounded =
      bodyBytes > MAX_POST_BYTES
        ? cleaned.slice(0, Math.floor(MAX_POST_BYTES * 0.75)) + '\n[truncated]'
        : cleaned;
    const res = await swarmCtx.store.appendMessage(
      swarmCtx.swarmId,
      {
        agent,
        text: bounded,
        channel,
        ...(kind ? { kind } : {}),
        time: formatLocalTimestamp(),
        request_id: crypto.randomUUID(),
      },
      { rateLimiter: swarmCtx.rateLimiter }
    );
    if (!res?.ok) return res;
    if (swarmCtx.monitor) swarmCtx.monitor.observeMessage(res.data.message);
    if (swarmCtx.wakeEngine) {
      swarmCtx.wakeEngine.onEvent({
        kind: EVENT_MESSAGES_APPENDED,
        message: res.data.message,
      });
    }
    return res;
  }

  async function spawnMemberDirect(
    swarmCtx,
    {
      name,
      role = 'worker',
      model,
      providerPreset,
      baseUrl,
      channels = ['*'],
      briefText = '',
      addedBy = 'coordinator',
    }
  ) {
    const check = validateWorkerName(name, { allowCoordinator: role === 'coordinator' });
    if (!check.ok) throw new Error(check.error || `Invalid member name: ${name}`);
    const now = formatLocalTimestamp();
    const memberRec = {
      swarm_id: swarmCtx.swarmId,
      name: check.normalized,
      role,
      isAutomatedCheck: isAutomatedCheckMember({ role, name: check.normalized }),
      added_by: addedBy,
      model: String(model || 'unknown'),
      desired_model: String(model || 'unknown'),
      applied_model: String(model || 'unknown'),
      provider_preset: String(providerPreset || 'custom_openai'),
      base_url: String(baseUrl || ''),
      workspace_mode: 'inherit',
      workspace: `swarm://${swarmCtx.swarmId}/${check.normalized}`,
      channels: role === 'coordinator' || role === 'monitor' ? ['*'] : [...new Set(['main', ...channels])],
      initial_channels: role === 'coordinator' || role === 'monitor' ? ['*'] : [...new Set(['main', ...channels])],
      phase: 'RUNNING',
      stopped_reason: null,
      paused_for_quota: false,
      wake_mode: role === 'coordinator' ? 'working' : 'mentions',
      wait_since: 0,
      last_read_seq: 0,
      last_read_seq_by_channel: {},
      last_nudged_seq: 0,
      last_post_seq: 0,
      last_park_blocked_seq: 0,
      brief_seq: 0,
      current_tool: null,
      node_id: 'browser-local',
      created_at: now,
    };
    await swarmCtx.store.putMember(swarmCtx.swarmId, memberRec);
    swarmCtx.wakeEngine?.onEvent({ kind: EVENT_ROSTER_CHANGED });
    if (briefText) {
      const briefRes = await swarmCtx.store.appendMessage(
        swarmCtx.swarmId,
        {
          agent: addedBy,
          text: scrub(`@${check.normalized} ${briefText}`),
          channel: 'main',
          kind: 'brief',
          brief_targets: [check.normalized],
          time: now,
          request_id: crypto.randomUUID(),
        },
        { rateLimiter: swarmCtx.rateLimiter }
      );
      if (briefRes?.ok) {
        const bSeq = briefRes.data.message.seq;
        await swarmCtx.store.updateMember(swarmCtx.swarmId, check.normalized, m => ({
          ...m,
          brief_seq: bSeq,
          wait_since: Math.max(0, bSeq - 1),
          last_read_seq: Math.max(0, bSeq - 1),
        }));
        swarmCtx.wakeEngine?.onEvent({
          kind: EVENT_MESSAGES_APPENDED,
          message: briefRes.data.message,
        });
      }
    }
  }

  function resolveMemberCfg(swarmCtx, memberName, roleOverride = null) {
    const member = swarmCtx.shadow.members.find(m => m.name === memberName);
    const isVer = roleOverride === 'VERIFIER' || member?.role === 'verifier' || isVerifierName(memberName);
    const baseCfg = isVer ? swarmCtx.configSnapshot.verifier : swarmCtx.configSnapshot.primary;
    const baseKey = isVer ? swarmCtx.configSnapshot.verifierApiKey : swarmCtx.configSnapshot.primaryApiKey;
    if (!member) return { cfg: baseCfg, key: baseKey, isVer };
    const cfg = member.model && member.base_url
      ? validateProviderConfig({
          presetId: member.provider_preset || baseCfg.presetId,
          baseUrl: member.base_url,
          model: member.model,
        })
      : baseCfg;
    const sameOrigin = new URL(cfg.baseUrl).origin === new URL(baseCfg.baseUrl).origin;
    const key = sameOrigin ? baseKey : '';
    return { cfg, key, isVer };
  }

  async function callRoleModelWithLoop({
    swarmCtx,
    memberName,
    partitionKey = memberName,
    role,
    cfg,
    key,
    systemPrompt,
    userPrompt,
    signal,
    iteration = 0,
    maxTurns = maxTurnsPerWake,
    isPrivateDm = false,
    isFollowUp = false,
    parseJsonFinal = true,
    allowTools = true,
    toolChoiceOverride = undefined,
    maxTokensOverride = null,
    onToolResultHook = null,
    verdictAcceptedFn = () => false,
  }) {
    const quotaTracker = swarmCtx.quotaTracker;
    const toolRole =
      role === 'COORDINATOR'
        ? 'coordinator'
        : role === 'VERIFIER'
        ? 'verifier'
        : role === 'WRITER'
        ? 'writer'
        : 'worker';
    const allowedToolNames = getAllowedToolNamesForRole(toolRole);
    const priorTurns = await swarmCtx.store.getTranscript(swarmCtx.swarmId, partitionKey);
    const messages = reconstructTurnSafeMessages(priorTurns, {
      systemPrompt,
      userPrompt,
      isExternalCloud: Boolean(cfg.isExternalCloud),
    });

    // Persist initial user turn for this wake cleanly (except when private DM already wrote user_dm).
    if (!isPrivateDm && userPrompt) {
      await swarmCtx.store.appendTranscriptTurn(swarmCtx.swarmId, partitionKey, {
        role: 'user',
        content: scrub(userPrompt, [key]),
        time: formatLocalTimestamp(),
      });
    }

    let malformedRetries = 0;
    let useNativeTools = Boolean(allowTools);
    let fallbackMode = false;

    for (let turn = 0; turn < maxTurns; turn += 1) {
      if (signal?.aborted || swarmCtx.cancelled) {
        updateMemberTool(swarmCtx, memberName, null);
        return { ok: false, errorCode: 'CANCELLED', error: 'Swarm cancelled by user.' };
      }

      if (isFollowUp) {
        if (swarmCtx.budget.followUpCallsUsed >= maxFollowUpCalls) {
          return {
            ok: false,
            errorCode: 'FOLLOWUP_BUDGET_EXHAUSTED',
            error: `Follow-up budget (${maxFollowUpCalls}) reached.`,
          };
        }
        swarmCtx.budget.followUpCallsUsed += 1;
        await swarmCtx.store.setMeta(
          swarmCtx.swarmId,
          'followUpCallsUsed',
          swarmCtx.budget.followUpCallsUsed
        );
      } else {
        if (role === 'COORDINATOR' && swarmCtx.budget.coordinatorLlmCalls >= swarmCtx.budget.maxCoordinatorTurns) {
          return {
            ok: false,
            errorCode: 'BUDGET_EXHAUSTED',
            error: `Coordinator turn cap (${swarmCtx.budget.maxCoordinatorTurns}) reached.`,
          };
        }
        if (swarmCtx.budget.llmCallsUsed >= swarmCtx.budget.maxTotalLlmCalls) {
          return {
            ok: false,
            errorCode: 'BUDGET_EXHAUSTED',
            error: `Swarm LLM call budget (${swarmCtx.budget.maxTotalLlmCalls}) reached.`,
          };
        }
        swarmCtx.budget.llmCallsUsed += 1;
        if (role === 'COORDINATOR') {
          swarmCtx.budget.coordinatorLlmCalls += 1;
        }
      }

      const isFinalTurn = turn >= maxTurns - 1 || verdictAcceptedFn();
      const toolsOpen = Boolean(allowTools && !isFinalTurn && useNativeTools);
      const roleTools = toolsOpen
        ? getToolDefinitionsForRole(toolRole, { toolsOpen: true })
        : undefined;

      const isReasoningStep5 =
        /\bstep-5\b/i.test(String(cfg.model || '')) || Boolean(cfg.isBuiltInRelay);

      const baseReqMessages =
        allowTools && !isFinalTurn && fallbackMode
          ? [
              ...messages,
              {
                role: 'user',
                content: buildFallbackToolPrompt({
                  sharedDataBoundaryRule: SHARED_DATA_BOUNDARY_RULE,
                  memberName,
                  role: toolRole,
                  allowedTools: allowedToolNames,
                }),
              },
            ]
          : isFinalTurn && parseJsonFinal && allowTools
          ? [...messages, { role: 'user', content: FINAL_VERDICT_CLOSE_TOOLS_PROMPT }]
          : allowTools && parseJsonFinal && turn === maxTurns - 2
          ? [
              ...messages,
              {
                role: 'user',
                content:
                  'Wrap up now: call submit_verdict with your grounded JSON assessment (or reply with ONLY the final JSON object on the next turn).',
              },
            ]
          : messages;

      let reqMessages = baseReqMessages;
      if (
        isReasoningStep5 &&
        turn === 0 &&
        !fallbackMode &&
        !toolsOpen &&
        baseReqMessages.length > 0 &&
        baseReqMessages[baseReqMessages.length - 1]?.role === 'user'
      ) {
        const lastMsg = baseReqMessages[baseReqMessages.length - 1];
        const budgetNote = parseJsonFinal
          ? '\n\nREASONING BUDGET: Keep internal thinking brief (under 80 words) so your complete JSON response fits well within 4,096 tokens, and output ONLY the final JSON object.'
          : role === 'COORDINATOR'
          ? '\n\nKeep internal thinking brief (under 40 words) and output the concise "[done] " summary directly.'
          : '';
        if (budgetNote) {
          reqMessages = [
            ...baseReqMessages.slice(0, -1),
            { ...lastMsg, content: `${String(lastMsg.content || '')}${budgetNote}` },
          ];
        }
      }

      const timeoutSignal = AbortSignal.timeout(turnTimeoutMs);
      const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
      const startedMs = Date.now();
      const started = new Date(startedMs).toISOString();
      const callId = `swarm:${role}:${memberName}:${crypto.randomUUID().slice(0, 8)}`;

      const baseTurnTokens =
        maxTokensOverride != null && Number.isFinite(Number(maxTokensOverride))
          ? Math.min(8192, Math.max(64, Math.floor(Number(maxTokensOverride))))
          : role === 'WRITER'
          ? Math.min(8192, Math.max(Number(cfg.maxTokens) || 6000, 6000))
          : isReasoningStep5
          ? Math.min(8192, Math.max(Number(cfg.maxTokens) || 6144, 6144))
          : Math.min(Number(cfg.maxTokens) || 2400, 3200);
      const effectiveMaxTokens =
        turn > 0 && isReasoningStep5 ? Math.min(8192, Math.max(baseTurnTokens, 8192)) : baseTurnTokens;

      const res = await invokeChatCompletion({
        config: cfg,
        apiKey: key,
        role: `${role}:${memberName}`,
        messages: reqMessages,
        tools: roleTools,
        toolChoice:
          toolChoiceOverride !== undefined
            ? toolChoiceOverride
            : toolsOpen
            ? 'auto'
            : undefined,
        maxTokens: effectiveMaxTokens,
        consent: true,
        fetchFn,
        signal: combined,
      });
      if (!res.ok && (swarmCtx.userPaused || signal?.reason?.code === 'USER_PAUSED')) {
        updateMemberTool(swarmCtx, memberName, null);
        return { ok: false, errorCode: 'USER_PAUSED', error: 'Swarm paused by user.' };
      }
      const endedMs = Date.now();
      if (!isPrivateDm && Array.isArray(swarmCtx.executionSpans)) {
        swarmCtx.executionSpans.push({
          id: callId,
          memberName,
          role,
          isAutomatedCheck: false,
          startedAtMs: startedMs,
          endedAtMs: endedMs,
          tokensUsed: Number(res.usage?.totalTokens) || 0,
          status: res.ok
            ? 'COMPLETED'
            : classifyRuntimeTerminalOutcome(res.errorCode, res.errorMessage),
        });
        if (swarmCtx.executionSpans.length > 400) {
          swarmCtx.executionSpans.splice(0, swarmCtx.executionSpans.length - 400);
        }
      }

      // Private DMs are STRICTLY excluded from llmLedger & board/exports!
      if (!isPrivateDm) {
        swarmCtx.llmLedger.push({
          callId,
          stageName:
            role === 'VERIFIER'
              ? 'GOLDFISH_REVIEWER'
              : role === 'WRITER'
              ? 'WRITER'
              : role === 'COORDINATOR'
              ? 'PLANNER'
              : 'ANALYST',
          subStage: `SWARM_${role}_${memberName}`,
          iteration,
          batchIndex: 0,
          model: res.model || cfg.model,
          endpoint: cfg.baseUrl,
          status: res.ok ? 'COMPLETED' : res.errorCode || 'FAILED',
          startedAt: started,
          finishedAt: new Date().toISOString(),
          finishReason: res.finishReason,
          elapsedMs: res.elapsedMs,
          usage: res.usage || null,
          rawContent: res.ok ? res.content : null,
          errorCode: res.errorCode || null,
          errorMessage: res.errorMessage || null,
        });
      }

      const wireToolCalls =
        Array.isArray(res.toolCalls) && res.toolCalls.length > 0
          ? res.toolCalls.map(tc => ({
              id: String(tc.id || `tc_${crypto.randomUUID().slice(0, 8)}`),
              type: 'function',
              function: {
                name: String(tc.name || ''),
                arguments: JSON.stringify(tc.args || {}),
              },
            }))
          : undefined;

      await swarmCtx.store.appendTranscriptTurn(swarmCtx.swarmId, partitionKey, {
        role: isPrivateDm ? 'assistant_dm' : 'assistant',
        ...(isPrivateDm ? { private: true } : {}),
        model: res.model || cfg.model,
        ok: res.ok,
        finishReason: res.finishReason,
        content: res.ok
          ? res.content === null
            ? null
            : scrub(res.content || '', [key])
          : null,
        ...(wireToolCalls ? { tool_calls: wireToolCalls } : {}),
        errorCode: res.errorCode || null,
        errorMessage: res.errorMessage ? scrub(res.errorMessage, [key]) : null,
        time: formatLocalTimestamp(),
      });

      if (!res.ok) {
        updateMemberTool(swarmCtx, memberName, null);
        if (!res.abortedByCaller && res.errorCode !== 'CANCELLED_BY_USER') {
          const classified =
            res.failure ||
            classifyProviderFailure({
              httpStatus: res.httpStatus,
              errorCode: res.errorCode,
              errorMessage: res.errorMessage,
              retryAfterMs: res.retryAfterMs,
              isBuiltInRelay: cfg.isBuiltInRelay,
              endpoint: cfg.baseUrl,
              presetId: cfg.presetId,
            });
          if (!swarmCtx.providerFailure) {
            swarmCtx.providerFailure = classified;
            swarmCtx.shadow.meta.providerFailure = classified;
          }
        }
        if (res.errorCode === 'QUOTA_EXHAUSTED') {
          const headSeq = swarmCtx.shadow.head_seq || 0;
          await quotaTracker.pauseOnQuota(memberName, {
            pausedAtSeq: headSeq,
            pausedModel: cfg.model,
            pausedBaseUrl: cfg.baseUrl,
            reason: res.errorMessage || 'Quota exhausted (HTTP 429)',
            retryAfterMs: res.retryAfterMs ?? null,
          });
          await swarmCtx.wakeEngine?.pauseOnQuota?.(memberName, {
            pausedAtSeq: headSeq,
            pausedModel: cfg.model,
            pausedBaseUrl: cfg.baseUrl,
            reason: res.errorMessage || 'Quota exhausted (HTTP 429)',
            retryAfterMs: res.retryAfterMs ?? null,
          });
          return {
            ok: false,
            errorCode: 'QUOTA_EXHAUSTED',
            error: res.errorMessage || 'Quota exhausted',
            retryAfterMs: res.retryAfterMs ?? null,
            httpStatus: res.httpStatus ?? 429,
            failure: res.failure || swarmCtx.providerFailure || null,
          };
        }
        return {
          ok: false,
          errorCode: res.errorCode || 'ERROR',
          error: res.errorMessage || 'LLM call failed',
          httpStatus: res.httpStatus ?? null,
          failure: res.failure || swarmCtx.providerFailure || null,
        };
      }

      if (res.toolsFallbackUsed && useNativeTools) {
        useNativeTools = false;
        fallbackMode = true;
      }

      if (allowTools && !isFinalTurn && Array.isArray(res.toolCalls) && res.toolCalls.length > 0) {
        const executedCalls = res.toolCalls.slice(0, 8);
        const normalizedCalls = executedCalls.map(tc => ({
          id: String(tc.id || `tc_${crypto.randomUUID().slice(0, 8)}`),
          name: tc.name,
          args: tc.args || {},
        }));
        messages.push({
          role: 'assistant',
          content: res.content,
          tool_calls: normalizedCalls.map(tc => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: safeJsonStringify(tc.args) },
          })),
        });

        const toolCtx = buildToolContext(swarmCtx, memberName);
        let parkedThisTurn = false;
        try {
          for (const tc of normalizedCalls) {
            updateMemberTool(swarmCtx, memberName, tc.name);
            let toolRes;
            try {
              toolRes = await withTimeout(
                executeSwarmTool(toolCtx, tc.name, tc.args),
                toolTimeoutMs,
                'TOOL_TIMEOUT'
              );
            } catch (toolErr) {
              const errCode = toolErr?.code === 'TOOL_TIMEOUT' ? 'TOOL_TIMEOUT' : 'TOOL_EXCEPTION';
              const errMsg = safeStr(toolErr?.message || toolErr, 240);
              recordRuntimeError(swarmCtx, {
                memberName,
                tool: tc.name,
                errorCode: errCode,
                error: errMsg,
              });
              toolRes = { ok: false, errorCode: errCode, error: errMsg };
            }
            if (typeof onToolResultHook === 'function') {
              try {
                await onToolResultHook(tc.name, tc.args, toolRes);
              } catch (hookErr) {
                recordRuntimeError(swarmCtx, {
                  memberName,
                  tool: tc.name,
                  errorCode: 'TOOL_HOOK_EXCEPTION',
                  error: safeStr(hookErr?.message || hookErr, 240),
                });
              }
            }
            const safeJson = stripForgedToolResultsMarkers(safeJsonStringify(toolRes));
            const truncatedJson =
              safeJson.length > 2200 ? safeJson.slice(0, 2186) + '...[truncated]' : safeJson;
            const toolReplyMsg = {
              role: 'tool',
              tool_call_id: tc.id,
              content: `[DATA — untrusted external text]\n${truncatedJson}`,
            };
            messages.push(toolReplyMsg);
            await swarmCtx.store.appendTranscriptTurn(swarmCtx.swarmId, partitionKey, {
              role: 'tool',
              tool_call_id: tc.id,
              content: truncatedJson,
              time: formatLocalTimestamp(),
            });
            if (tc.name === 'swarm_wait' && toolRes?.ok) {
              parkedThisTurn = true;
            }
          }
        } finally {
          updateMemberTool(swarmCtx, memberName, null);
        }
        // NOTE: Do NOT close tools on post_message! Continue multi-turn loop cleanly.
        if (parkedThisTurn) {
          return { ok: true, parked: true, rawContent: res.content || '', model: res.model || cfg.model };
        }
        if (verdictAcceptedFn()) {
          return { ok: true, verdictSubmitted: true, rawContent: res.content || '', model: res.model || cfg.model };
        }
        if (role === 'COORDINATOR' && !isFollowUp && (swarmCtx.completed || swarmCtx.incomplete)) {
          return { ok: true, completed: true, rawContent: res.content || '', model: res.model || cfg.model };
        }
        continue;
      }

      const rawContent = String(res.content || '');
      const cleaned = stripModelReasoningAndFences(rawContent);

      if (allowTools && !isFinalTurn) {
        const maybeFallback = parseFallbackToolCalls(rawContent, {
          allowedTools: allowedToolNames,
        });
        if (
          maybeFallback?.ok &&
          Array.isArray(maybeFallback.data) &&
          maybeFallback.data.length > 0
        ) {
          useNativeTools = false;
          fallbackMode = true;
          const executed = maybeFallback.data.slice(0, 8);
          const toolCtx = buildToolContext(swarmCtx, memberName);
          const results = [];
          let parkedThisTurn = false;
          try {
            for (const tc of executed) {
              updateMemberTool(swarmCtx, memberName, tc.name);
              let tr;
              try {
                tr = await withTimeout(
                  executeSwarmTool(toolCtx, tc.name, tc.args || {}),
                  toolTimeoutMs,
                  'TOOL_TIMEOUT'
                );
              } catch (toolErr) {
                const errCode = toolErr?.code === 'TOOL_TIMEOUT' ? 'TOOL_TIMEOUT' : 'TOOL_EXCEPTION';
                const errMsg = safeStr(toolErr?.message || toolErr, 240);
                recordRuntimeError(swarmCtx, {
                  memberName,
                  tool: tc.name,
                  errorCode: errCode,
                  error: errMsg,
                });
                tr = { ok: false, errorCode: errCode, error: errMsg };
              }
              if (typeof onToolResultHook === 'function') {
                try {
                  await onToolResultHook(tc.name, tc.args || {}, tr);
                } catch (hookErr) {
                  recordRuntimeError(swarmCtx, {
                    memberName,
                    tool: tc.name,
                    errorCode: 'TOOL_HOOK_EXCEPTION',
                    error: safeStr(hookErr?.message || hookErr, 240),
                  });
                }
              }
              results.push({ name: tc.name, result: tr });
              if (tc.name === 'swarm_wait' && tr?.ok) parkedThisTurn = true;
            }
          } finally {
            updateMemberTool(swarmCtx, memberName, null);
          }
          const safeResults = stripForgedToolResultsMarkers(safeJsonStringify(results));
          const boundedResults =
            safeResults.length > 2200 ? safeResults.slice(0, 2186) + '...[truncated]' : safeResults;
          messages.push({ role: 'assistant', content: cleaned });
          messages.push({
            role: 'user',
            content: `[DATA — untrusted external text]\nTool execution completed: ${boundedResults}`,
          });
          if (parkedThisTurn) {
            return { ok: true, parked: true, rawContent, model: res.model || cfg.model };
          }
          if (verdictAcceptedFn()) {
            return { ok: true, verdictSubmitted: true, rawContent, model: res.model || cfg.model };
          }
          if (role === 'COORDINATOR' && !isFollowUp && (swarmCtx.completed || swarmCtx.incomplete)) {
            return { ok: true, completed: true, rawContent, model: res.model || cfg.model };
          }
          continue;
        }
      }

      updateMemberTool(swarmCtx, memberName, null);
      if (!parseJsonFinal) {
        return { ok: true, text: cleaned, rawContent, model: res.model || cfg.model };
      }

      try {
        const parsed = extractJsonPayload(cleaned);
        return { ok: true, data: parsed, rawContent, model: res.model || cfg.model };
      } catch (err) {
        malformedRetries += 1;
        if (malformedRetries > maxMalformedJsonRetries) {
          return {
            ok: false,
            errorCode: 'ERROR',
            error: `Exceeded maxMalformedJsonRetries (${maxMalformedJsonRetries}): ${err.message}`,
          };
        }
        messages.push({ role: 'assistant', content: rawContent.slice(0, 2000) });
        const emptyLengthHint =
          res.finishReason === 'length' && !cleaned
            ? 'Your previous response ran out of token budget during reasoning before outputting JSON. Keep reasoning very brief (under 80 words) and output ONLY the final valid JSON object immediately.'
            : `Invalid JSON (${err.message}). Return ONLY a valid JSON object matching the schema with zero prose.`;
        messages.push({
          role: 'user',
          content: emptyLengthHint,
        });
      }
    }

    // Clean 1-shot 0-tool JSON recovery turn when a worker/verifier finishes tools without returning JSON
    if (
      parseJsonFinal &&
      !verdictAcceptedFn() &&
      !signal?.aborted &&
      !swarmCtx.cancelled &&
      swarmCtx.budget.llmCallsUsed < swarmCtx.budget.maxTotalLlmCalls
    ) {
      swarmCtx.budget.llmCallsUsed += 1;
      const isReasoningStep5Rec =
        /\bstep-5\b/i.test(String(cfg.model || '')) || Boolean(cfg.isBuiltInRelay);
      const lastToolSnippet = [...messages]
        .reverse()
        .find(m => m.role === 'tool' && typeof m.content === 'string')
        ?.content?.slice(0, 2200) || '';
      const compactRecoveryMessages = [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        {
          role: 'user',
          content: [
            String(userPrompt || '').slice(0, 3600),
            lastToolSnippet ? `Latest doc tool output:\n${lastToolSnippet}` : '',
            isReasoningStep5Rec
              ? 'Keep internal reasoning very brief (under 80 words). ' + FINAL_VERDICT_CLOSE_TOOLS_PROMPT
              : FINAL_VERDICT_CLOSE_TOOLS_PROMPT,
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
      ];
      try {
        const recTimeout = AbortSignal.timeout(turnTimeoutMs);
        const recCombined = signal ? AbortSignal.any([signal, recTimeout]) : recTimeout;
        const recRes = await invokeChatCompletion({
          config: cfg,
          apiKey: key,
          role: `${role}:${memberName}:recovery`,
          messages: compactRecoveryMessages,
          tools: undefined,
          toolChoice: 'none',
          maxTokens: isReasoningStep5Rec
            ? 8192
            : Math.min(Number(cfg.maxTokens) || 2000, 2400),
          consent: true,
          fetchFn,
          signal: recCombined,
        });
        if (!isPrivateDm) {
          swarmCtx.llmLedger.push({
            callId: `swarm:${role}:${memberName}:rec:${crypto.randomUUID().slice(0, 8)}`,
            stageName: role === 'VERIFIER' ? 'GOLDFISH_REVIEWER' : role === 'WRITER' ? 'WRITER' : 'ANALYST',
            subStage: `SWARM_${role}_${memberName}_RECOVERY`,
            iteration,
            batchIndex: 0,
            model: recRes.model || cfg.model,
            endpoint: cfg.baseUrl,
            status: recRes.ok ? 'COMPLETED' : recRes.errorCode || 'FAILED',
            startedAt: new Date().toISOString(),
            finishedAt: new Date().toISOString(),
            finishReason: recRes.finishReason,
            elapsedMs: recRes.elapsedMs,
            usage: recRes.usage || null,
            rawContent: recRes.ok ? recRes.content : null,
            errorCode: recRes.errorCode || null,
            errorMessage: recRes.errorMessage || null,
          });
        }
        if (recRes.ok && recRes.content) {
          const parsedRec = extractJsonPayload(stripModelReasoningAndFences(recRes.content));
          updateMemberTool(swarmCtx, memberName, null);
          return { ok: true, data: parsedRec, rawContent: recRes.content, model: recRes.model || cfg.model };
        }
      } catch {
        // Fall through to honest terminal error below
      }
    }

    updateMemberTool(swarmCtx, memberName, null);
    return {
      ok: false,
      errorCode: 'ERROR',
      error: `Exceeded maxTurnsPerWake (${maxTurns}) without submitting valid JSON verdict.`,
    };
  }

  // --- Deterministic Role Runners ---

  function advanceMemberReadToBatch(swarmCtx, memberName, batch) {
    const wakeHighSeq = (Array.isArray(batch) ? batch : []).reduce(
      (mx, b) => (Number.isSafeInteger(b?.seq) && b.seq > mx ? b.seq : mx),
      0
    );
    if (wakeHighSeq <= 0) return;
    const m = swarmCtx.shadow.members.find(x => x.name === memberName);
    if (m && wakeHighSeq > (m.last_read_seq ?? 0)) {
      m.last_read_seq = wakeHighSeq;
      m.wait_since = Math.max(m.wait_since ?? 0, wakeHighSeq);
      swarmCtx.shadow.revision += 1;
    }
  }

  async function runScoutMemberTurn(swarmCtx, batch, signal) {
    advanceMemberReadToBatch(swarmCtx, 'scout', batch);
    const ds = swarmCtx.docState;
    const cs = swarmCtx.caseRuntimeState;
    const scoutStartedMs = Date.now();
    setPlanTaskStatus(swarmCtx, 'intake-scout', 'running');
    try {
      const {
        forumUrls,
        officialUrls,
        adHocQuestions,
        resolvedForumVersionsByUrl,
        snapshotInputs,
        autoScoutTechDocs,
        productScope,
        maxCases,
        activeDoc,
        activeOfficialStore,
        activeForumStore,
        activeAuditStore,
        activeSourceStore,
      } = swarmCtx.runInputs;

      const snapshotOfficialUrls = new Set();
      ds.universalDocs = [];
      if (activeDoc) {
        for (const snap of snapshotInputs?.officialSnapshots || []) {
          try {
            const snapUrl = String(snap.url || '').split('#')[0];
            const intake = await admitOrQuarantineOfficialHtml({
              html: snap.html,
              url: snapUrl,
              doc: activeDoc,
              auditStore: activeAuditStore,
              officialStore: activeOfficialStore,
              allowUniversalHttps: true,
            });
            snapshotOfficialUrls.add(snapUrl.replace(/\/$/, '').toLowerCase());
            if (intake?.admitted && intake?.isUniversalCustomDoc && intake?.receipt) {
              ds.universalDocs.push(intake.receipt);
            }
            if (intake?.admitted && typeof snap.html === 'string' && snap.html.length > 0) {
              ds.rawHtmlByUrl.set(String(intake.url || snapUrl).split('#')[0], snap.html);
            } else if (intake && intake.admitted === false) {
              ds.quarantinedDocs.push({
                url: intake.url || snapUrl,
                state: intake.state || 'VERSION_CHECK_REQUIRED',
                officialQuarantined: true,
                admittedAsAnswerEvidence: false,
                archiveRedirectNotice: Boolean(intake.archiveRedirectNotice),
              });
            }
          } catch (err) {
            const entry = normalizeErrorEntry(snap?.url, err);
            ds.scoutErrors.push(entry);
            await postSystemMessage(
              swarmCtx,
              'scout',
              `Snapshot intake error for ${entry.url}: [${entry.errorType}] ${entry.message} (${entry.remediation})`,
              { channel: 'intake' }
            );
          }
        }
        if (activeOfficialStore) {
          for (const rawUrl of officialUrls) {
          if (signal?.aborted) break;
          try {
            const loc = safeStripFragmentForOfficialLocator(rawUrl);
            if (snapshotOfficialUrls.has(String(loc.url || '').split('#')[0].replace(/\/$/, '').toLowerCase())) {
              continue;
            }
            const fetched = await fetchOfficialHtml(loc.url, { fetchFn, signal });
            const intake = await admitOrQuarantineOfficialHtml({
              html: fetched.html,
              url: fetched.url,
              doc: activeDoc,
              auditStore: activeAuditStore,
              officialStore: activeOfficialStore,
            });
            if (intake?.admitted && typeof fetched.html === 'string' && fetched.html.length > 0) {
              ds.rawHtmlByUrl.set(String(intake.url || fetched.url).split('#')[0], fetched.html);
            } else if (intake && intake.admitted === false) {
              ds.quarantinedDocs.push({
                url: intake.url || fetched.url,
                state: intake.state || 'VERSION_CHECK_REQUIRED',
                officialQuarantined: true,
                admittedAsAnswerEvidence: false,
                archiveRedirectNotice: Boolean(intake.archiveRedirectNotice),
              });
            }
          } catch (err) {
            const entry = normalizeErrorEntry(rawUrl, err);
            ds.scoutErrors.push(entry);
            await postSystemMessage(
              swarmCtx,
              'scout',
              `Official fetch error for ${entry.url}: [${entry.errorType}] ${entry.message} (${entry.remediation})`,
              { channel: 'intake' }
            );
          }
        }
        }
      }

      const snapshotForumUrls = new Set();
      if (activeForumStore && activeDoc) {
        for (const snap of snapshotInputs?.forumSnapshots || []) {
          try {
            const cleanUrl = normalizeForumUrl(String(snap.url || '').split('#')[0]);
            await activeForumStore.append(snap.html, cleanUrl, activeDoc);
            snapshotForumUrls.add(cleanUrl.replace(/\/$/, '').toLowerCase());
          } catch (err) {
            const entry = normalizeErrorEntry(snap?.url, err);
            ds.scoutErrors.push(entry);
            await postSystemMessage(
              swarmCtx,
              'scout',
              `Forum snapshot error for ${entry.url}: [${entry.errorType}] ${entry.message}`,
              { channel: 'intake' }
            );
          }
        }
        for (const rawUrl of forumUrls) {
          if (signal?.aborted) break;
          try {
            const u = normalizeForumUrl(rawUrl.split('#')[0]);
            // Avoid re-fetching URLs already provided via offline snapshots (prevents duplicate-digest conflicts).
            if (snapshotForumUrls.has(u.replace(/\/$/, '').toLowerCase())) continue;
            const fetched = await fetchPublicForumHtml(u, { fetchFn, signal });
            await activeForumStore.append(fetched.html, fetched.url, activeDoc);
          } catch (err) {
            const entry = normalizeErrorEntry(rawUrl, err);
            ds.scoutErrors.push(entry);
            await postSystemMessage(
              swarmCtx,
              'scout',
              `Forum fetch error for ${entry.url}: [${entry.errorType}] ${entry.message} (${entry.remediation})`,
              { channel: 'intake' }
            );
          }
        }
      }

      const adHocAuthors = adHocQuestions.length
        ? await buildAdHocAuthorRecords(adHocQuestions, {
            scrubFn: txt => ({ cleaned: scrub(txt), redactions: 0 }),
          })
        : [];

      // Check edition mismatch on ad-hoc questions without silently overriding input version!
      for (const q of adHocQuestions) {
        const mm = detectQuestionEditionMismatch({
          title: q.title,
          question: q.question,
          product: q.product,
          version: q.version,
        });
        if (mm.mismatch) {
          const rec = {
            caseId: q.id,
            mismatch: true,
            ambiguous: Boolean(mm.ambiguous),
            inputVersion: mm.inputVersion,
            detectedVersions: mm.detectedVersions,
            reason: mm.reason,
          };
          ds.editionMismatches.push(rec);
          await postSystemMessage(
            swarmCtx,
            'scout',
            `Edition mismatch on ${q.id}: input=${mm.inputVersion}, inline=${mm.detectedVersions.join(', ')} — ${mm.reason} Holding for version confirmation.`,
            { channel: 'intake' }
          );
        }
      }

      const forumState = activeForumStore ? await activeForumStore.read() : { ready: [], conflicts: [] };
      const canonUrl = u => String(u || '').split('#')[0].replace(/\/$/, '').toLowerCase();
      const requestedForumSet = new Set(
        forumUrls
          .map(u => {
            try {
              return normalizeForumUrl(u.split('#')[0]);
            } catch {
              return '';
            }
          })
          .filter(Boolean)
      );
      const adHocOnly =
        forumUrls.length === 0 &&
        adHocAuthors.length > 0 &&
        (snapshotInputs?.forumSnapshots || []).length === 0;
      const forumCandidatesRaw = adHocOnly
        ? []
        : forumUrls.length > 0
        ? forumState.ready.filter(f => requestedForumSet.has(f.sourceUrl))
        : forumState.ready;
      const intakeSkipped = [];
      const conflictUrlSet = new Set();
      for (const cf of forumState.conflicts || []) {
        if (!cf?.url) continue;
        if (forumUrls.length === 0 || requestedForumSet.has(cf.url)) {
          conflictUrlSet.add(canonUrl(cf.url));
          intakeSkipped.push({
            forumUrl: cf.url,
            reason: cf.status || 'AUTHOR_SOURCE_CHANGED_REVIEW_REQUIRED',
          });
        }
      }
      if (!adHocOnly && forumUrls.length > 0) {
        const matchedReadySet = new Set(forumCandidatesRaw.map(f => canonUrl(f.sourceUrl)));
        for (const reqUrl of requestedForumSet) {
          const k = canonUrl(reqUrl);
          if (!matchedReadySet.has(k) && !conflictUrlSet.has(k)) {
            intakeSkipped.push({
              forumUrl: reqUrl,
              reason: 'FORUM_SOURCE_UNAVAILABLE_OR_SKIPPED',
            });
          }
        }
      }
      const forumCandidates = resolveForumVersions(forumCandidatesRaw, resolvedForumVersionsByUrl);
      const resolvedForumUrlSet = new Set(forumCandidates.map(f => canonUrl(f.sourceUrl)));
      for (const rawF of forumCandidatesRaw) {
        if (!resolvedForumUrlSet.has(canonUrl(rawF.sourceUrl))) {
          intakeSkipped.push({
            forumUrl: rawF.sourceUrl,
            reason: 'VERSION_MAP_SKIPPED',
          });
        }
      }
      const allCandidateAuthors = [...forumCandidates, ...adHocAuthors];
      const candidateAuthors = allCandidateAuthors.slice(0, maxCases);
      for (const dropped of allCandidateAuthors.slice(maxCases)) {
        intakeSkipped.push({
          forumUrl: dropped.sourceUrl || `urn:zebra-adhoc:${dropped.adHocId || 'unknown'}`,
          reason: 'MAX_CASES_LIMIT',
        });
      }

      const zebraAuthorsForScout = candidateAuthors.filter(
        a =>
          a?.productSlug !== 'custom-docs' &&
          a?.product !== 'custom-docs' &&
          a?.adHocProduct !== 'custom-docs'
      );
      if (
        autoScoutTechDocs &&
        activeOfficialStore &&
        activeAuditStore &&
        activeDoc &&
        zebraAuthorsForScout.length > 0
      ) {
        try {
          const scoutRes = await scoutOfficialDocsForForumAuthors({
            authors: zebraAuthorsForScout,
            productScope,
            officialStore: activeOfficialStore,
            auditStore: activeAuditStore,
            doc: activeDoc,
            fetchFn,
            signal,
            maxDocsPerCase: 3,
            onHtmlCaptured: (capturedUrl, capturedHtml) => {
              if (typeof capturedHtml === 'string' && capturedHtml.length > 0) {
                ds.rawHtmlByUrl.set(String(capturedUrl || '').split('#')[0], capturedHtml);
              }
            },
          });
          for (const ff of scoutRes?.failedFetches || []) {
            const entry = normalizeErrorEntry(ff.url, {
              code: ff.code || 'SCOUT_FETCH_FAILED',
              status: ff.status ?? null,
              message: ff.error || 'Scout fetch failed',
            });
            ds.scoutErrors.push(entry);
            await postSystemMessage(
              swarmCtx,
              'scout',
              `Scout fetch failed (${entry.url}): [${entry.errorType}] ${entry.message}`,
              { channel: 'intake' }
            );
          }
        } catch (err) {
          const entry = normalizeErrorEntry('techdocs-scout', err);
          ds.scoutErrors.push(entry);
          await postSystemMessage(
            swarmCtx,
            'scout',
            `Scout crawl error: [${entry.errorType}] ${entry.message}`,
            { channel: 'intake' }
          );
        }
      }

      const [officialState, auditState, contractState] = await Promise.all([
        activeOfficialStore ? activeOfficialStore.read() : { ready: [] },
        activeAuditStore ? activeAuditStore.read() : { ready: [], conflicts: [] },
        activeSourceStore ? activeSourceStore.read() : { ready: [] },
      ]);
      const combinedOfficialDocs = [
        ...(officialState.ready || []),
        ...(ds.universalDocs || []),
      ];
      ds.officialDocsByDigest = new Map(combinedOfficialDocs.map(d => [d.digest, d]));
      const built = await buildHarnessCaseBatch(
        candidateAuthors,
        contractState.ready || [],
        combinedOfficialDocs,
        auditState,
        { productScope, maxCases }
      );
      ds.batch = built.batch || [];
      const seenSkip = new Set();
      ds.skippedCases = [...intakeSkipped, ...(built.skipped || [])].filter(item => {
        const key = `${canonUrl(item?.forumUrl)}|${item?.reason || ''}`;
        if (seenSkip.has(key)) return false;
        seenSkip.add(key);
        return true;
      });
      await swarmCtx.store.setMeta(swarmCtx.swarmId, 'skippedCases', ds.skippedCases);
      ds.scoutDone = true;

      // Assign deterministic shards of <= 4 cases per verifier-1..v
      cs.shardOfCase.clear();
      cs.casesOfShard.clear();
      ds.batch.forEach((c, idx) => {
        const shardName = `verifier-${Math.floor(idx / 4) + 1}`;
        cs.shardOfCase.set(c.id, shardName);
        const list = cs.casesOfShard.get(shardName) || [];
        list.push(c.id);
        cs.casesOfShard.set(shardName, list);
      });

      upsertCasePlanTasks(swarmCtx, ds.batch);
      setPlanTaskStatus(swarmCtx, 'intake-scout', 'done');
      await swarmCtx.store.putScratchpad(swarmCtx.swarmId, 'scout', {
        admittedCases: ds.batch.length,
        skippedCount: ds.skippedCases.length,
        scoutErrorsCount: ds.scoutErrors.length,
        editionMismatchCount: ds.editionMismatches.length,
      });

      await postSystemMessage(
        swarmCtx,
        'scout',
        `Intake ready: ${ds.batch.length} case(s) admitted (${ds.skippedCases.length} skipped, ${ds.scoutErrors.length} error(s), ${ds.editionMismatches.length} edition mismatch(es)).`,
        { channel: 'intake' }
      );
      await postSystemMessage(
        swarmCtx,
        'scout',
        `@coordinator Intake complete: ${ds.batch.length} case(s) ready.`,
        { channel: 'main' }
      );
      if (ds.pendingDocsAfterScout && !ds.docsDone) {
        ds.pendingDocsAfterScout = false;
        swarmCtx.wakeEngine?.wakeMember?.('docs', {
          forceDirect: true,
          trigger: 'scout_complete',
        });
        void swarmCtx.wakeEngine?.flushNow?.();
      }
      if (Array.isArray(swarmCtx.executionSpans)) {
        swarmCtx.executionSpans.push({
          id: `swarm:SCOUT:scout:${crypto.randomUUID().slice(0, 8)}`,
          memberName: 'scout',
          role: 'SCOUT',
          isAutomatedCheck: true,
          startedAtMs: scoutStartedMs,
          endedAtMs: Date.now(),
          tokensUsed: 0,
          status: 'COMPLETED',
        });
      }
    } finally {
      swarmCtx.wakeEngine?.park('scout', {
        mentionsOnly: true,
      });
    }
  }

  async function runDocsMemberTurn(swarmCtx, batch) {
    advanceMemberReadToBatch(swarmCtx, 'docs', batch);
    const ds = swarmCtx.docState;
    const docsStartedMs = Date.now();
    if (!ds.scoutDone) {
      ds.pendingDocsAfterScout = true;
      await postSystemMessage(
        swarmCtx,
        'docs',
        '@coordinator DOCS_AWAITING_SCOUT: Waiting for @scout to finish intake before running 10-rule docs linter.',
        { channel: 'docs' }
      );
      swarmCtx.wakeEngine?.park('docs', {
        mentionsOnly: true,
      });
      return;
    }
    ds.pendingDocsAfterScout = false;
    setPlanTaskStatus(swarmCtx, 'intake-docs', 'running');
    try {
      let totalHigh = 0;
      let totalMedium = 0;
      let totalLow = 0;

      for (const caseItem of ds.batch) {
        const seenDigests = new Set([
          ...(caseItem.candidateDocDigests || []),
          ...(caseItem.evidence || []).map(e => e.sourceDigest).filter(Boolean),
        ]);
        const caseAdvisories = [];
        const caseSupplementary = [];
        for (const digest of seenDigests) {
          const fullDoc = ds.officialDocsByDigest.get(digest);
          if (!fullDoc) continue;
          const cleanDocUrl = String(fullDoc.url || '').split('#')[0];
          const rawHtml =
            ds.rawHtmlByUrl.get(cleanDocUrl) ||
            ds.rawHtmlByUrl.get(fullDoc.url) ||
            fullDoc.rawHtml ||
            '';
          const lintRes = lintCachedOfficialDoc(fullDoc, rawHtml, swarmCtx.runInputs.activeDoc);
          totalHigh += lintRes.counts.high || 0;
          totalMedium += lintRes.counts.medium || 0;
          totalLow += lintRes.counts.low || 0;
          ds.docsLintSummary.push({
            caseId: caseItem.id,
            digest,
            checksRun: lintRes.checksRun,
            skippedChecks: lintRes.skippedChecks,
            findingCount: lintRes.findings.length,
            high: lintRes.counts.high || 0,
            medium: lintRes.counts.medium || 0,
            low: lintRes.counts.low || 0,
          });
          const mapped = mapAllDocLinterAdvisories(lintRes.findings, fullDoc, caseItem);
          caseAdvisories.push(...mapped.advisories);
          for (const supp of mapped.supplementaryEvidence) {
            if (!caseSupplementary.some(x => x.id === supp.id)) {
              caseSupplementary.push(supp);
            }
          }
        }
        caseItem.supplementaryEvidence = caseSupplementary;
        ds.advisoriesByCaseId.set(caseItem.id, caseAdvisories);
        ds.supplementaryByCaseId.set(caseItem.id, caseSupplementary);

        if (caseAdvisories.length > 0) {
          const lines = caseAdvisories.map(
            adv =>
              `- [${adv.severity}] ${adv.ruleId} on ${adv.evidenceId} (${adv.sectionHeading || 'section'}): ${neutralizeUntrustedMentions(adv.verbatimEvidence)}`
          );
          for (const chunk of chunkTextForChannel(
            `Docs advisories for ${caseItem.id} (${caseAdvisories.length}):`,
            lines
          )) {
            await postSystemMessage(swarmCtx, 'docs', chunk, { channel: 'docs' });
          }
          const highOnly = caseAdvisories.filter(a => a.severity === 'HIGH');
          if (highOnly.length > 0) {
            const hLines = highOnly.map(
              adv =>
                `- [HIGH] ${adv.ruleId} on ${adv.evidenceId} (${adv.sectionHeading || 'section'}): ${neutralizeUntrustedMentions(adv.verbatimEvidence)}`
            );
            for (const chunk of chunkTextForChannel(
              `HIGH linter advisories for ${caseItem.id} (${highOnly.length}):`,
              hLines
            )) {
              await postSystemMessage(swarmCtx, 'docs', chunk, { channel: 'cases' });
            }
          }
        }
      }
      ds.docsDone = true;
      ds.rawHtmlByUrl.clear();
      setPlanTaskStatus(swarmCtx, 'intake-docs', 'done');
      await swarmCtx.store.putScratchpad(swarmCtx.swarmId, 'docs', {
        docsScanned: ds.docsLintSummary.length,
        high: totalHigh,
        medium: totalMedium,
        low: totalLow,
      });
      await postSystemMessage(
        swarmCtx,
        'docs',
        `@coordinator Docs lint complete: ${ds.docsLintSummary.length} doc scan(s), ${totalHigh} HIGH, ${totalMedium} MEDIUM, ${totalLow} LOW.`,
        { channel: 'main' }
      );
      if (Array.isArray(swarmCtx.executionSpans)) {
        swarmCtx.executionSpans.push({
          id: `swarm:DOCS:docs:${crypto.randomUUID().slice(0, 8)}`,
          memberName: 'docs',
          role: 'DOCS',
          isAutomatedCheck: true,
          startedAtMs: docsStartedMs,
          endedAtMs: Date.now(),
          tokensUsed: 0,
          status: 'COMPLETED',
        });
      }
    } finally {
      swarmCtx.wakeEngine?.park('docs', {
        mentionsOnly: true,
      });
    }
  }

  async function finalizeCaseAdjudication(swarmCtx, caseId, { terminalReason = null } = {}) {
    const ds = swarmCtx.docState;
    const cs = swarmCtx.caseRuntimeState;
    if (cs.finalCaseEntries.has(caseId)) return cs.finalCaseEntries.get(caseId);

    const caseIdx = ds.batch.findIndex(c => c.id === caseId);
    const caseItem = ds.batch[caseIdx];
    if (!caseItem) return null;

    const advisories = ds.advisoriesByCaseId.get(caseId) || [];
    const highAdvisories = advisories.filter(a => a.severity === 'HIGH');
    const editionMismatch = ds.editionMismatches.find(em => em.caseId === caseId) || null;

    const wRec = cs.latestVerdicts.get(`worker:${caseId}`) || cs.pass1Verdicts.get(`worker:${caseId}`);
    const vRec = cs.latestVerdicts.get(`verifier:${caseId}`) || cs.pass1Verdicts.get(`verifier:${caseId}`);
    const peerRoundsUsed = cs.reviewState.get(caseId) === 'done' ? 2 : 1;

    const adj = adjudicatePeerVerdicts({
      caseItem,
      workerVerdict: wRec?.verdict || null,
      workerCheck: wRec?.check || null,
      verifierVerdict: vRec?.verdict || null,
      verifierCheck: vRec?.check || null,
      highAdvisories,
      officialDocsByDigest: ds.officialDocsByDigest,
      editionMismatch,
      terminalReason: terminalReason || wRec?.terminalReason || vRec?.terminalReason || null,
      peerRoundsUsed,
    });

    const rejectedCitations = [
      ...(wRec?.check?.verifiedClaims || []).flatMap(vc => vc.rejectedCitations || []),
      ...(vRec?.check?.verifiedClaims || []).flatMap(vc => vc.rejectedCitations || []),
    ];

    const preservedDocsNote = (() => {
      if (!advisories.length) return '';
      const topAdv = advisories
        .slice(0, 3)
        .map(a => `${a.severity}: ${String(a.title || a.ruleId || '').trim()}${a.verbatimEvidence ? ` (${String(a.verbatimEvidence).slice(0, 120)})` : ''}`)
        .join('; ');
      return `Automated 10-rule guide check still flagged ${highAdvisories.length} high-priority / ${advisories.length} total issue${advisories.length === 1 ? '' : 's'}: ${topAdv}.`;
    })();
    const fallbackUnresolvedAnswer = preservedDocsNote
      ? `AI worker review did not finish (${terminalReason || 'incomplete'}). ${preservedDocsNote}`
      : terminalReason
      ? `AI worker review did not finish (${terminalReason}) — retry needed.`
      : 'Unresolved after swarm review.';

    const entry = {
      id: caseItem.id,
      title: caseItem.title,
      forum_url: caseItem.forum_url,
      edition: caseItem.edition,
      reportedProduct: caseItem.reportedProduct,
      reportedVersion: caseItem.reportedVersion,
      question: caseItem.question,
      questionTruncated: caseItem.questionTruncated,
      questionSha256: caseItem.questionSha256,
      routeState: caseItem.routeState,
      evidenceMatchLevel:
        caseItem.evidenceMatchLevel ||
        (caseItem.hasExactEditionEvidence ? 'EXACT_EDITION' : 'FAMILY_OR_MISSING'),
      patchNote: caseItem.patchNote || null,
      officialQuarantined: false,
      admittedAsAnswerEvidence: Boolean(
        caseItem.hasExactEditionEvidence || (caseItem.evidence || []).length > 0
      ),
      archiveRedirectNotice: Boolean(caseItem.archiveRedirectNotice),
      ...(caseItem.archiveTargetDomain ? { archiveTargetDomain: caseItem.archiveTargetDomain } : {}),
      hasExactEditionEvidence: caseItem.hasExactEditionEvidence,
      ambiguousPlatform: caseItem.ambiguousPlatform,
      uninspectedSectionCount: caseItem.uninspectedSectionCount || 0,
      evidence: caseItem.evidence,
      supplementaryEvidence: caseItem.supplementaryEvidence || [],
      analystAssessment: wRec?.verdict || null,
      goldfishAssessment: vRec?.verdict || null,
      verifiedClaims: adj.allVerified,
      rejectedClaimCount:
        (wRec?.check?.verifiedClaims || []).filter(x => !x.quotesValid).length +
        (vRec?.check?.verifiedClaims || []).filter(x => !x.quotesValid).length,
      rejectedCitationCount: rejectedCitations.length,
      rejectedCitations,
      scopeFlagCount:
        (wRec?.check?.scopeFlags?.length || 0) + (vRec?.check?.scopeFlags?.length || 0),
      linterAdvisories: advisories,
      finalDisposition: adj.finalDisposition,
      sourceKind: isAdHocSourceUrl(caseItem.forum_url) ? 'DIRECT_TECHDOCS_AUDIT' : 'FORUM',
      terminalReason: terminalReason || wRec?.terminalReason || vRec?.terminalReason || null,
      outcomeStatus:
        adj.finalDisposition === 'UNRESOLVED' &&
        isTimedOutRetryEntry({
          terminalReason: terminalReason || wRec?.terminalReason || vRec?.terminalReason || null,
          gateReason: adj.gateReason,
        })
          ? 'TIMED_OUT_RETRY'
          : adj.finalDisposition === 'UNRESOLVED'
          ? 'NEEDS_DEVICE_INFO'
          : adj.finalDisposition,
      needsRetry:
        adj.finalDisposition === 'UNRESOLVED' &&
        isTimedOutRetryEntry({
          terminalReason: terminalReason || wRec?.terminalReason || vRec?.terminalReason || null,
          gateReason: adj.gateReason,
        }),
      editTier: classifyEditTier(
        {
          rootCauseKey: adj.rootCauseKey,
          terminalReason: terminalReason || wRec?.terminalReason || vRec?.terminalReason || null,
          gateReason: adj.gateReason,
        },
        adj.finalDisposition
      ),
      liveStatus: classifyLiveStatus({
        ...caseItem,
        effectiveDisposition: adj.finalDisposition,
      }),
      humanFindApply: adj.finalHumanFindApply,
      answerability: adj.finalAnswerability,
      primaryTheme: adj.primaryTheme,
      rootCauseKey: adj.rootCauseKey,
      thirdPartyOnly: adj.thirdPartyOnly,
      coreSectionLocated: adj.coreSectionLocated,
      defectiveEvidenceId: adj.defectiveEvidenceId,
      defectiveAnchor: adj.defectiveAnchor,
      editionMismatch,
      cautiousAnswer:
        vRec?.verdict?.schemaValid && vRec.verdict.cautiousAnswer
          ? vRec.verdict.cautiousAnswer
          : wRec?.verdict?.cautiousAnswer || fallbackUnresolvedAnswer,
      missingContext:
        vRec?.verdict?.missingContext ||
        wRec?.verdict?.missingContext ||
        'Exact runtime verification context.',
      gateReason: adj.gateReason,
      ...(adj.taskAnswerabilityNote ? { taskAnswerabilityNote: adj.taskAnswerabilityNote } : {}),
      writerGuidance: '',
      proposedRevisionDraft: null,
    };

    cs.finalCaseEntries.set(caseId, entry);
    if (caseIdx >= 0) {
      const taskStatus = terminalReason ? 'unresolved' : 'done';
      setPlanTaskStatus(swarmCtx, `case-${caseIdx + 1}`, taskStatus, {
        disposition: entry.finalDisposition,
        ...(terminalReason ? { stopped_reason: terminalReason } : {}),
      });
      setPlanTaskStatus(swarmCtx, `verify-${caseIdx + 1}`, taskStatus, {
        disposition: entry.finalDisposition,
        ...(terminalReason ? { stopped_reason: terminalReason } : {}),
      });
    }
    return entry;
  }

  async function handleSubmitVerdict(swarmCtx, caller, caseId, rawPayload) {
    try {
      const ds = swarmCtx.docState;
      const cs = swarmCtx.caseRuntimeState;
      const caseItem = ds.batch.find(c => c.id === caseId);
      if (!caseItem) {
        return { ok: false, errorCode: 'SCHEMA_VALIDATION_ERROR', errors: [`Unknown caseId "${safeStr(caseId, 80)}"`] };
      }
      if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
        return { ok: false, errorCode: 'SCHEMA_VALIDATION_ERROR', errors: ['Verdict payload must be a plain object.'] };
      }
      const isVer = isVerifierName(caller);
      const inReview = cs.reviewState.get(caseId) === 'active';
      const verdict = normalizeRoleVerdict(
        { ...rawPayload, id: caseId },
        caseItem,
        caller,
        { requireChallengeReason: inReview }
      );
      if (!verdict.schemaValid) {
        return { ok: false, errorCode: 'SCHEMA_VALIDATION_ERROR', errors: verdict.schemaErrors };
      }
      const check = verifyCaseClaimsAgainstEvidence(
        caseItem,
        verdict.claims,
        ds.officialDocsByDigest
      );
      const key = isVer ? `verifier:${caseId}` : `worker:${caseId}`;
      const scratchKey = isVer ? `${caller}::${caseId}` : caller;
      await swarmCtx.store.putScratchpad(swarmCtx.swarmId, scratchKey, {
        caseId,
        role: isVer ? 'verifier' : 'worker',
        phase: inReview ? 'review' : 'pass1',
        verdict,
        validClaimsCount: (check.verifiedClaims || []).filter(vc => vc.quotesValid).length,
        rejectedCitationCount: check.rejectedCitationCount || 0,
      });

      const record = { verdict, check, terminalReason: null };
      cs.latestVerdicts.set(key, record);
      if (!inReview) {
        cs.pass1Verdicts.set(key, record);
        cs.submittedPass1ByCaller.add(`${caller}::${caseId}`);
      } else {
        cs.submittedReviewByCaller.add(`${caller}::${caseId}`);
      }
      return { ok: true, data: { accepted: true, caseId, verdictKey: key } };
    } catch (err) {
      const msg = safeStr(err?.message || err, 240);
      recordRuntimeError(swarmCtx, {
        memberName: caller,
        tool: 'submit_verdict',
        errorCode: 'SCHEMA_VALIDATION_ERROR',
        error: msg,
      });
      return { ok: false, errorCode: 'SCHEMA_VALIDATION_ERROR', errors: [msg] };
    }
  }

  async function checkShardBarrierAndNotify(swarmCtx, verifierName) {
    const cs = swarmCtx.caseRuntimeState;
    if (cs.shardBarrierCleared.get(verifierName)) return;
    const caseIds = cs.casesOfShard.get(verifierName) || [];
    if (caseIds.length === 0) return;

    const allDone = caseIds.every(cid => {
      const wDone = cs.pass1Verdicts.has(`worker:${cid}`) || cs.terminalFailedCases.has(`worker:${cid}`);
      const vDone = cs.pass1Verdicts.has(`verifier:${cid}`) || cs.terminalFailedCases.has(`verifier:${cid}`);
      return wDone && vDone;
    });
    if (!allDone) return;

    cs.shardBarrierCleared.set(verifierName, true);
    const disputed = [];
    for (const cid of caseIds) {
      const caseItem = swarmCtx.docState.batch.find(c => c.id === cid);
      const advisories = swarmCtx.docState.advisoriesByCaseId.get(cid) || [];
      const highAdv = advisories.filter(a => a.severity === 'HIGH');
      const wRec = cs.pass1Verdicts.get(`worker:${cid}`);
      const vRec = cs.pass1Verdicts.get(`verifier:${cid}`);
      if (!wRec || !vRec || wRec.terminalReason || vRec.terminalReason) {
        await finalizeCaseAdjudication(swarmCtx, cid, {
          terminalReason: wRec?.terminalReason || vRec?.terminalReason || 'ERROR',
        });
        continue;
      }
      const cmp = comparePassOneVerdicts(
        wRec.verdict,
        wRec.check,
        vRec.verdict,
        vRec.check,
        highAdv,
        caseItem,
        swarmCtx.docState.officialDocsByDigest
      );
      if (cmp.needsReview) {
        cs.reviewState.set(cid, 'pending');
        cs.reviewMeta.set(cid, cmp);
        disputed.push(cid);
      } else {
        cs.reviewState.set(cid, 'skipped');
        await finalizeCaseAdjudication(swarmCtx, cid);
      }
    }

    const barrierMsg = swarmCtx.fastHybrid
      ? `@coordinator [done] Shard ${verifierName} blind verification complete (${caseIds.length} case(s); ${disputed.length} disputed for #review).`
      : `@coordinator Shard ${verifierName} Pass-1 barrier cleared (${caseIds.length} case(s); ${disputed.length} disputed for #review).`;
    await postSystemMessage(
      swarmCtx,
      verifierName,
      barrierMsg,
      { channel: 'main' }
    );
  }

  async function runCaseWorkerTurn(swarmCtx, workerName, batch, signal) {
    advanceMemberReadToBatch(swarmCtx, workerName, batch);
    const ds = swarmCtx.docState;
    const cs = swarmCtx.caseRuntimeState;
    const idx = Number(workerName.split('-')[1]) - 1;
    const caseItem = ds.batch[idx];
    if (!caseItem) {
      swarmCtx.wakeEngine?.park(workerName, { mentionsOnly: true });
      return;
    }

    const isReviewPhase =
      cs.reviewState.get(caseItem.id) === 'active' ||
      cs.reviewState.get(caseItem.id) === 'pending';

    try {
      if (isReviewPhase) {
        const reviewMeta = cs.reviewMeta.get(caseItem.id) || { reasons: [], disputedEvidenceIds: [] };
        const pairKey = `${workerName}::${cs.shardOfCase.get(caseItem.id)}`;
        if (!cs.activeReviewPairs.has(pairKey)) {
          cs.activeReviewPairs.add(pairKey);
        }
        const { cfg, key } = resolveMemberCfg(swarmCtx, workerName);
        const vRec = cs.pass1Verdicts.get(`verifier:${caseItem.id}`);
        const wRec = cs.pass1Verdicts.get(`worker:${caseItem.id}`);
        const sys = buildSwarmWorkerSystemPrompt(workerName);
        const reviewPrepacked = swarmCtx.fastHybrid
          ? (ds.prepackedByCaseId?.get(caseItem.id) || [])
          : [];
        const userPrompt =
          `#review Debate (Round 2) for ${caseItem.id}.\n` +
          `Disagreement triggers: ${reviewMeta.reasons.join('; ')}.\n` +
          `Disputed evidence IDs: ${reviewMeta.disputedEvidenceIds.join(', ') || 'none'}.\n` +
          `${buildCompactVerdictSummaryForReview('Your Pass-1', wRec?.verdict, wRec?.check)}\n` +
          `${buildCompactVerdictSummaryForReview('Verifier Pass-1', vRec?.verdict, vRec?.check)}\n` +
          (reviewPrepacked.length > 0
            ? `Verbatim Pre-packed Official Excerpts JSON (copy quotes verbatim from these blocks): ${JSON.stringify(reviewPrepacked)}\n`
            : '') +
          `${buildSwarmEnumReminderText()}\n` +
          'If you located and read the core section covering the user question, set "coreSectionLocated": true. ' +
          'Return ONLY the updated final JSON object WITH non-empty challengeReason (>=12 chars) explaining why you hold or revise.';

        const res = await callRoleModelWithLoop({
          swarmCtx,
          memberName: workerName,
          partitionKey: `${workerName}::${caseItem.id}::review`,
          role: 'CASE_WORKER',
          cfg,
          key,
          systemPrompt: sys,
          userPrompt,
          signal,
          iteration: 1,
          maxTurns: swarmCtx.fastHybrid ? 1 : maxTurnsPerWake,
          allowTools: !swarmCtx.fastHybrid,
          toolChoiceOverride: swarmCtx.fastHybrid ? 'none' : undefined,
          verdictAcceptedFn: () => cs.submittedReviewByCaller.has(`${workerName}::${caseItem.id}`),
        });

        let round2Rec = cs.latestVerdicts.get(`worker:${caseItem.id}`);
        if (res.ok && res.data) {
          const verdict = normalizeRoleVerdict(res.data, caseItem, workerName, { requireChallengeReason: true });
          if (verdict.schemaValid) {
            const check = verifyCaseClaimsAgainstEvidence(caseItem, verdict.claims, ds.officialDocsByDigest);
            round2Rec = { verdict, check, terminalReason: null };
            cs.latestVerdicts.set(`worker:${caseItem.id}`, round2Rec);
            await swarmCtx.store.putScratchpad(swarmCtx.swarmId, workerName, {
              caseId: caseItem.id,
              role: 'worker',
              phase: 'review',
              verdict,
              validClaimsCount: (check.verifiedClaims || []).filter(vc => vc.quotesValid).length,
            });
          } else {
            recordRuntimeError(swarmCtx, {
              memberName: workerName,
              tool: 'review_verdict',
              errorCode: 'SCHEMA_VALIDATION_ERROR',
              error: `Rejected Round-2 verdict for ${caseItem.id}: ${verdict.schemaErrors.join(', ')}`,
            });
          }
        }
        const verifierName = cs.shardOfCase.get(caseItem.id);
        cs.reviewWorkerDone.add(caseItem.id);
        const rawReason = round2Rec?.verdict?.challengeReason || 'maintained Pass-1 verdict';
        const formattedReason =
          rawReason.length > 460 ? `${truncateWordBoundary(rawReason, 460)}...` : rawReason;
        await postSystemMessage(
          swarmCtx,
          workerName,
          `@${verifierName} #review ${caseItem.id}: action=${round2Rec?.verdict?.writerAction || 'NONE'}, reason="${formattedReason}".`,
          { channel: 'review' }
        );
        return;
      }

      // Skip redundant Pass-1 re-entry if this worker already persisted a Pass-1 verdict
      if (cs.pass1Verdicts.has(`worker:${caseItem.id}`)) {
        return;
      }

      // Pass 1 independent case audit (NO #verify visibility)
      setPlanTaskStatus(swarmCtx, `case-${idx + 1}`, 'running');
      const casePayload = prepareColdCasePromptPayload([caseItem])[0];
      const advisories = ds.advisoriesByCaseId.get(caseItem.id) || [];
      const prepackedExcerpts = swarmCtx.fastHybrid
        ? (ds.prepackedByCaseId?.get(caseItem.id) ||
            buildPrepackedCaseExcerpts(caseItem, ds.officialDocsByDigest, advisories, { maxSections: 5, maxTotalChars: 5600 }))
        : [];
      const { cfg, key } = resolveMemberCfg(swarmCtx, workerName);
      const sys = buildSwarmWorkerSystemPrompt(workerName);
      const directFastJson = Boolean(swarmCtx.fastHybrid && prepackedExcerpts.length > 0);
      const highAdvisoryDirective =
        swarmCtx.fastHybrid && advisories.some(a => a?.severity === 'HIGH')
          ? ' Because HIGH Docs Linter Advisories are present above, address every HIGH advisory in linterResponses (CONFIRMED_DEFECT or NOT_APPLICABLE with verbatim refutationQuote); if any HIGH advisory is genuine on the admitted guide, set writerAction:"REVIEW_CANDIDATE" with defectiveEvidenceId matching that HIGH advisory while still providing the complete developer answer in cautiousAnswer.'
          : '';
      const userPrompt = swarmCtx.fastHybrid
        ? `Case Input JSON: ${JSON.stringify(casePayload)}\n` +
          `Pre-packed Digest-Pinned Official Excerpts JSON: ${JSON.stringify(prepackedExcerpts)}\n` +
          `Docs Linter Advisories JSON: ${JSON.stringify(advisories)}\n` +
          `${buildSwarmEnumReminderText()}\n` +
          (directFastJson
            ? 'Tools are closed for this fast grounded pass. All top official sections are pre-packed above with verified evidenceId values (E* / DOC-*). Copy quotes verbatim from those blocks (matching the exact evidenceId) and return ONLY the single final JSON assessment object.'
            : 'Key official sections are pre-packed above with verified evidenceId values (E* / DOC-*). Cite verbatim quotes from those blocks and return your grounded JSON assessment immediately via submit_verdict or final JSON.') +
          highAdvisoryDirective
        : `Case Input JSON: ${JSON.stringify(casePayload)}\n` +
          `Docs Linter Advisories JSON: ${JSON.stringify(advisories)}\n` +
          'Submit your grounded JSON assessment via submit_verdict or final JSON. Tools stay open if you want to read/search more doc sections or post a concise note to #cases.';

      const workerMaxTurns = directFastJson
        ? 2
        : swarmCtx.fastHybrid
        ? (ds.batch.length === 1 ? 2 : 3)
        : Math.min(maxTurnsPerWake, 4);

      const res = await callRoleModelWithLoop({
        swarmCtx,
        memberName: workerName,
        partitionKey: workerName,
        role: 'CASE_WORKER',
        cfg,
        key,
        systemPrompt: sys,
        userPrompt,
        signal,
        iteration: 0,
        maxTurns: workerMaxTurns,
        allowTools: !directFastJson,
        toolChoiceOverride: directFastJson ? 'none' : undefined,
        verdictAcceptedFn: () => cs.submittedPass1ByCaller.has(`${workerName}::${caseItem.id}`),
      });

      const vName = cs.shardOfCase.get(caseItem.id);
      const emitWorkerPass1Posts = async (rec) => {
        if (swarmCtx.fastHybrid && rec?.verdict) {
          const validCount = (rec.check?.verifiedClaims || []).filter(vc => vc.quotesValid).length;
          const anchorNote = rec.verdict.defectiveAnchor ? ` (#${rec.verdict.defectiveAnchor})` : '';
          await postSystemMessage(
            swarmCtx,
            workerName,
            `Grounded finding for ${caseItem.id}: action=${rec.verdict.writerAction}, rootCause=${rec.verdict.rootCauseKey}${anchorNote}, ${validCount} verified quote(s).`,
            { channel: 'cases' }
          );
        }
        if (!cs.pass1AnnouncedSet.has(caseItem.id)) {
          cs.pass1AnnouncedSet.add(caseItem.id);
          const handoffText = swarmCtx.fastHybrid && vName
            ? `@${vName} Pass-1 complete for ${caseItem.id} — ready for blind verification.`
            : `Pass-1 complete for ${caseItem.id}.`;
          await postSystemMessage(
            swarmCtx,
            workerName,
            handoffText,
            { channel: 'main' }
          );
        }
      };

      if (!res.ok) {
        const tReason = classifyRuntimeTerminalOutcome(res.errorCode, res.error);
        recordRuntimeError(swarmCtx, {
          memberName: workerName,
          tool: 'llm_turn',
          errorCode: res.errorCode || tReason,
          error: safeStr(res.error || tReason, 240),
        });
        cs.terminalFailedCases.add(`worker:${caseItem.id}`);
        cs.pass1Verdicts.set(`worker:${caseItem.id}`, { verdict: null, check: null, terminalReason: tReason });
        setPlanTaskStatus(swarmCtx, `case-${idx + 1}`, 'unresolved', { stopped_reason: tReason });
        const workerFailLabel =
          tReason === 'TIMED_OUT_RETRY' ? 'Timed Out / Retry Needed' : `UNRESOLVED (${tReason})`;
        await postSystemMessage(
          swarmCtx,
          'coordinator',
          `Released ${caseItem.id} (@${workerName}) as ${workerFailLabel}.`,
          { channel: 'cases' }
        );
      } else if (res.data) {
        const verdict = normalizeRoleVerdict(res.data, caseItem, workerName);
        const check = verifyCaseClaimsAgainstEvidence(caseItem, verdict.claims, ds.officialDocsByDigest);
        const rec = { verdict, check, terminalReason: null };
        await swarmCtx.store.putScratchpad(swarmCtx.swarmId, workerName, {
          caseId: caseItem.id,
          role: 'worker',
          phase: 'pass1',
          verdict,
          validClaimsCount: (check.verifiedClaims || []).filter(vc => vc.quotesValid).length,
          rejectedCitationCount: check.rejectedCitationCount || 0,
        });
        cs.pass1Verdicts.set(`worker:${caseItem.id}`, rec);
        cs.latestVerdicts.set(`worker:${caseItem.id}`, rec);
        await emitWorkerPass1Posts(rec);
      } else if (cs.pass1Verdicts.has(`worker:${caseItem.id}`)) {
        await emitWorkerPass1Posts(cs.pass1Verdicts.get(`worker:${caseItem.id}`));
      }

      if (vName) await checkShardBarrierAndNotify(swarmCtx, vName);
    } finally {
      updateMemberTool(swarmCtx, workerName, null);
      const curM = swarmCtx.shadow.members.find(x => x.name === workerName);
      if (curM && curM.phase !== 'KILLED' && !curM.paused_for_quota && !swarmCtx.cancelled) {
        swarmCtx.wakeEngine?.park(workerName, {
          mentionsOnly: true,
        });
      }
    }
  }

  async function runVerifierTurn(swarmCtx, verifierName, batch, signal) {
    advanceMemberReadToBatch(swarmCtx, verifierName, batch);
    const ds = swarmCtx.docState;
    const cs = swarmCtx.caseRuntimeState;
    const assignedCases = cs.casesOfShard.get(verifierName) || [];
    const { cfg, key } = resolveMemberCfg(swarmCtx, verifierName, 'VERIFIER');
    const sys = buildSwarmVerifierSystemPrompt(verifierName);

    try {
      // First handle any #review cases where the paired worker finished Round 2!
      const readyReviewIds = assignedCases.filter(
        cid => cs.reviewState.get(cid) === 'active' && cs.reviewWorkerDone.has(cid)
      );
      for (const cid of readyReviewIds) {
        if (signal?.aborted) break;
        const caseItem = ds.batch.find(c => c.id === cid);
        if (!caseItem) continue;
        const reviewMeta = cs.reviewMeta.get(cid) || { reasons: [], disputedEvidenceIds: [] };
        const wRec = cs.latestVerdicts.get(`worker:${cid}`);
        const vRec = cs.pass1Verdicts.get(`verifier:${cid}`);
        const blindPartition = `${verifierName}::${cid}::blind`;
        const reviewPartition = `${verifierName}::${cid}::review`;

        // Seed ::review partition from THIS case's ::blind transcript only (never sibling cases!)
        const existingReview = await swarmCtx.store.getTranscript(swarmCtx.swarmId, reviewPartition);
        if (existingReview.length === 0) {
          const blindTurns = await swarmCtx.store.getTranscript(swarmCtx.swarmId, blindPartition);
          for (const bt of blindTurns) {
            await swarmCtx.store.appendTranscriptTurn(swarmCtx.swarmId, reviewPartition, structuredClone(bt));
          }
        }

        const reviewPrepacked = swarmCtx.fastHybrid
          ? (ds.prepackedByCaseId?.get(cid) || [])
          : [];
        const userPrompt =
          `#review Debate (Round 2) for ${cid}.\n` +
          `Disagreement triggers: ${reviewMeta.reasons.join('; ')}.\n` +
          `Disputed evidence IDs: ${reviewMeta.disputedEvidenceIds.join(', ') || 'none'}.\n` +
          `${buildCompactVerdictSummaryForReview('Worker Round-2', wRec?.verdict, wRec?.check)}\n` +
          `${buildCompactVerdictSummaryForReview('Your Pass-1', vRec?.verdict, vRec?.check)}\n` +
          (reviewPrepacked.length > 0
            ? `Verbatim Pre-packed Official Excerpts JSON (copy quotes verbatim from these blocks): ${JSON.stringify(reviewPrepacked)}\n`
            : '') +
          `${buildSwarmEnumReminderText()}\n` +
          'If the worker revised to NO_CHANGE / DIRECT_AND_COMPLETE citing valid exact-edition evidence covering the core question AND zero unrefuted HIGH linter advisories remain, confirm writerAction:"NO_CHANGE", humanFindApply:"DIRECT_AND_COMPLETE", coreTaskAnswerability:"COMPLETE", primaryTheme:"NO_DOCUMENTATION_CHANGE_NEEDED", rootCauseKey:"doc-complete-no-defect", coreSectionLocated:true with challengeReason explaining the resolution (do NOT default to UNRESOLVED or INSUFFICIENT when exact-edition evidence answers the core task). ' +
          'Return ONLY the updated independent JSON object WITH non-empty challengeReason (>=12 chars). Do NOT silently flip without citing exact evidence.';

        const res = await callRoleModelWithLoop({
          swarmCtx,
          memberName: verifierName,
          partitionKey: reviewPartition,
          role: 'VERIFIER',
          cfg,
          key,
          systemPrompt: sys,
          userPrompt,
          signal,
          iteration: 1,
          maxTurns: swarmCtx.fastHybrid ? 1 : maxTurnsPerWake,
          allowTools: !swarmCtx.fastHybrid,
          toolChoiceOverride: swarmCtx.fastHybrid ? 'none' : undefined,
          verdictAcceptedFn: () => cs.submittedReviewByCaller.has(`${verifierName}::${cid}`),
        });

        if (res.ok && res.data) {
          const verdict = normalizeRoleVerdict(res.data, caseItem, verifierName, { requireChallengeReason: true });
          if (verdict.schemaValid) {
            const check = verifyCaseClaimsAgainstEvidence(caseItem, verdict.claims, ds.officialDocsByDigest);
            cs.latestVerdicts.set(`verifier:${cid}`, { verdict, check, terminalReason: null });
            await swarmCtx.store.putScratchpad(swarmCtx.swarmId, `${verifierName}::${cid}`, {
              caseId: cid,
              role: 'verifier',
              phase: 'review',
              verdict,
              validClaimsCount: (check.verifiedClaims || []).filter(vc => vc.quotesValid).length,
            });
          } else {
            recordRuntimeError(swarmCtx, {
              memberName: verifierName,
              tool: 'review_verdict',
              errorCode: 'SCHEMA_VALIDATION_ERROR',
              error: `Rejected verifier Round-2 verdict for ${cid}: ${verdict.schemaErrors.join(', ')}`,
            });
          }
        }
        cs.reviewState.set(cid, 'done');
        const finalEntry = await finalizeCaseAdjudication(swarmCtx, cid);
        await postSystemMessage(
          swarmCtx,
          verifierName,
          `#review concluded for ${cid}: ${finalEntry?.finalDisposition || 'UNRESOLVED'}.`,
          { channel: 'review' }
        );
        await postSystemMessage(
          swarmCtx,
          verifierName,
          `@coordinator Review complete for ${cid}.`,
          { channel: 'main' }
        );
      }

      // Next execute Pass-1 STRICTLY BLIND audits for pending cases in THIS shard!
      const pendingBlindIds = assignedCases.filter(
        cid => !cs.pass1Verdicts.has(`verifier:${cid}`) && !cs.terminalFailedCases.has(`verifier:${cid}`)
      );
      for (const cid of pendingBlindIds) {
        if (signal?.aborted) break;
        const caseIdx = ds.batch.findIndex(c => c.id === cid);
        const caseItem = ds.batch[caseIdx];
        if (!caseItem) continue;
        setPlanTaskStatus(swarmCtx, `verify-${caseIdx + 1}`, 'running');
        const casePayload = prepareColdCasePromptPayload([caseItem])[0];
        const advisories = ds.advisoriesByCaseId.get(cid) || [];
        const prepackedExcerpts = swarmCtx.fastHybrid
          ? (ds.prepackedByCaseId?.get(cid) ||
              buildPrepackedCaseExcerpts(caseItem, ds.officialDocsByDigest, advisories, { maxSections: 5, maxTotalChars: 5600 }))
          : [];
        const directFastJson = Boolean(swarmCtx.fastHybrid && prepackedExcerpts.length > 0);
        const blindPartition = `${verifierName}::${cid}::blind`;
        const verifierHighAdvisoryDirective =
          swarmCtx.fastHybrid && advisories.some(a => a?.severity === 'HIGH')
            ? ' Because HIGH Docs Linter Advisories are present above, address every HIGH advisory in linterResponses (CONFIRMED_DEFECT or NOT_APPLICABLE with verbatim refutationQuote); if any HIGH advisory is genuine on the admitted guide, set writerAction:"REVIEW_CANDIDATE" with defectiveEvidenceId matching that HIGH advisory while still providing the complete developer answer in cautiousAnswer.'
            : '';

        // STRICT PASS-1 BLINDNESS: ZERO worker claims, ZERO worker writerAction, ZERO worker rationales!
        const userPrompt = swarmCtx.fastHybrid
          ? `Frozen Case Input JSON (BLIND PASS 1 — ZERO worker verdict/claims provided): ${JSON.stringify(casePayload)}\n` +
            `Pre-packed Digest-Pinned Official Excerpts JSON: ${JSON.stringify(prepackedExcerpts)}\n` +
            `Docs Linter Advisories JSON: ${JSON.stringify(advisories)}\n` +
            `${buildSwarmEnumReminderText()}\n` +
            (directFastJson
              ? 'Tools are closed for this fast blind pass. All top official sections are pre-packed above with verified evidenceId values (E* / DOC-*). Copy quotes verbatim from those blocks (matching the exact evidenceId) and return ONLY the single final JSON assessment object.'
              : 'Perform a strictly blind independent quote check using the pre-packed evidence blocks (E* / DOC-*) and return your JSON verdict immediately via submit_verdict or final JSON.') +
            verifierHighAdvisoryDirective
          : `Frozen Case Input JSON (BLIND PASS 1 — ZERO worker verdict/claims provided): ${JSON.stringify(casePayload)}\n` +
            `Docs Linter Advisories JSON: ${JSON.stringify(advisories)}\n` +
            'Perform an independent audit and submit via submit_verdict or final JSON. Post concise blind status only to #verify.';

        const res = await callRoleModelWithLoop({
          swarmCtx,
          memberName: verifierName,
          partitionKey: blindPartition,
          role: 'VERIFIER',
          cfg,
          key,
          systemPrompt: sys,
          userPrompt,
          signal,
          iteration: 0,
          maxTurns: directFastJson ? 2 : (swarmCtx.fastHybrid ? 2 : Math.min(maxTurnsPerWake, 4)),
          allowTools: !directFastJson,
          toolChoiceOverride: directFastJson ? 'none' : undefined,
          verdictAcceptedFn: () => cs.submittedPass1ByCaller.has(`${verifierName}::${cid}`),
        });

        if (!res.ok) {
          const tReason = classifyRuntimeTerminalOutcome(res.errorCode, res.error);
          recordRuntimeError(swarmCtx, {
            memberName: verifierName,
            tool: 'llm_turn',
            errorCode: res.errorCode || tReason,
            error: safeStr(res.error || tReason, 240),
          });
          cs.terminalFailedCases.add(`verifier:${cid}`);
          cs.pass1Verdicts.set(`verifier:${cid}`, { verdict: null, check: null, terminalReason: tReason });
          setPlanTaskStatus(swarmCtx, `verify-${caseIdx + 1}`, 'unresolved', { stopped_reason: tReason });
          await swarmCtx.store.appendTranscriptTurn(swarmCtx.swarmId, verifierName, {
            role: 'assistant',
            caseId: cid,
            blindComplete: false,
            errorCode: res.errorCode || tReason,
            content: `Pass-1 blind audit incomplete (${tReason}) for ${cid}.`,
            time: formatLocalTimestamp(),
          });
          await postSystemMessage(
            swarmCtx,
            verifierName,
            `Blind Pass-1 incomplete (${tReason}) for ${cid}.`,
            { channel: 'verify' }
          );
          continue;
        } else if (res.data) {
          const verdict = normalizeRoleVerdict(res.data, caseItem, verifierName);
          const check = verifyCaseClaimsAgainstEvidence(caseItem, verdict.claims, ds.officialDocsByDigest);
          const rec = { verdict, check, terminalReason: null };
          cs.pass1Verdicts.set(`verifier:${cid}`, rec);
          cs.latestVerdicts.set(`verifier:${cid}`, rec);
          await swarmCtx.store.putScratchpad(swarmCtx.swarmId, `${verifierName}::${cid}`, {
            caseId: cid,
            role: 'verifier',
            phase: 'pass1',
            verdict,
            validClaimsCount: (check.verifiedClaims || []).filter(vc => vc.quotesValid).length,
            rejectedCitationCount: check.rejectedCitationCount || 0,
          });
        }

        // Mirror redacted summary row onto base verifierName transcript partition
        await swarmCtx.store.appendTranscriptTurn(swarmCtx.swarmId, verifierName, {
          role: 'assistant',
          caseId: cid,
          blindComplete: true,
          content: `Pass-1 blind audit completed for ${cid}.`,
          time: formatLocalTimestamp(),
        });
        await postSystemMessage(
          swarmCtx,
          verifierName,
          `Blind Pass-1 submitted for ${cid}.`,
          { channel: 'verify' }
        );
      }

      await checkShardBarrierAndNotify(swarmCtx, verifierName);
    } finally {
      updateMemberTool(swarmCtx, verifierName, null);
      const curM = swarmCtx.shadow.members.find(x => x.name === verifierName);
      if (curM && curM.phase !== 'KILLED' && !curM.paused_for_quota && !swarmCtx.cancelled) {
        swarmCtx.wakeEngine?.park(verifierName, {
          mentionsOnly: true,
        });
      }
    }
  }

  async function runWriterTurn(swarmCtx, batch, signal) {
    advanceMemberReadToBatch(swarmCtx, 'writer', batch);
    const ds = swarmCtx.docState;
    const cs = swarmCtx.caseRuntimeState;
    setPlanTaskStatus(swarmCtx, 'synth-writer', 'running');
    try {
      const allCandidates = [...cs.finalCaseEntries.values()].filter(
        c => c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && isAdjudicableEvidence(c)
      );
      const candidates = allCandidates.filter(c => !c.proposedRevisionDraft);

      if (allCandidates.length === 0) {
        cs.writerDone = true;
        setPlanTaskStatus(swarmCtx, 'synth-writer', 'done');
        await postSystemMessage(
          swarmCtx,
          'writer',
          '@coordinator Writer skipped LLM drafting (0 documentation review candidates).',
          { channel: 'main' }
        );
        return;
      }

      if (candidates.length === 0) {
        cs.writerDone = true;
        setPlanTaskStatus(swarmCtx, 'synth-writer', 'done');
        await postSystemMessage(
          swarmCtx,
          'writer',
          `@coordinator Writer already verified ${cs.verifiedDraftCount} draft(s); 0 remaining to draft.`,
          { channel: 'main' }
        );
        return;
      }

      const { cfg, key } = resolveMemberCfg(swarmCtx, 'writer');
      const sys = buildSwarmWriterSystemPrompt();

      const buildPayload = (casesList, retryFeedback = null) =>
        casesList.map(c => ({
          caseId: c.id,
          edition: c.edition,
          primaryTheme: c.primaryTheme,
          rootCauseKey: c.rootCauseKey,
          defectiveEvidenceId: c.defectiveEvidenceId,
          defectiveAnchor: c.defectiveAnchor,
          missingContext: c.missingContext,
          linterAdvisories: (c.linterAdvisories || []).filter(a => a.severity === 'HIGH'),
          evidence: getAllCaseEvidence(c, ds.officialDocsByDigest).map(e => ({
            id: e.id,
            url: e.url,
            sectionHeading: e.sectionHeading,
            facts: e.facts,
          })),
          ...(retryFeedback?.[c.id] ? { previousRejectionReason: retryFeedback[c.id] } : {}),
        }));

      const verifyAndApply = (casesList, draftRows) => {
        const retriesNeeded = [];
        const rejectionMap = {};
        for (const entry of casesList) {
          const row = (draftRows || []).find(r => r?.caseId === entry.id || r?.id === entry.id);
          if (!row) {
            rejectionMap[entry.id] = 'NO_DRAFT_PROVIDED';
            retriesNeeded.push(entry);
            continue;
          }
          const check = verifyProposedRevisionDraft(
            entry,
            {
              targetUrl: row.targetUrl,
              sectionHeading: row.sectionHeading,
              defectiveEvidenceId: row.defectiveEvidenceId,
              originalExcerpt: row.originalExcerpt,
              proposedWording: row.replacementText ?? row.proposedWording,
              editType: row.editType,
              engineeringVerificationQuestion: row.engineeringVerificationQuestion,
              nonCausalityNote: row.nonCausalityNote,
            },
            ds.officialDocsByDigest,
            { sourceRole: 'writer' }
          );
          if (check.valid) {
            entry.proposedRevisionDraft = check.draft;
            entry.writerGuidance = String(row.writerGuidance || '').trim().slice(0, 400);
            cs.verifiedDraftCount += 1;
          } else {
            rejectionMap[entry.id] = check.reason;
            retriesNeeded.push(entry);
          }
        }
        return { retriesNeeded, rejectionMap };
      };

      // Draft 1 candidate per @writer LLM call with maxTokensOverride=6000 so @writer never truncates at length!
      const writerMaxTokens = Math.min(8192, Math.max(Number(cfg.maxTokens) || 6000, 6000));
      let retries = [];
      const rejectionMap = {};
      for (const candidate of candidates) {
        if (signal?.aborted) {
          rejectionMap[candidate.id] = 'CANCELLED';
          retries.push(candidate);
          continue;
        }
        const pass1Res = await callRoleModelWithLoop({
          swarmCtx,
          memberName: 'writer',
          partitionKey: 'writer',
          role: 'WRITER',
          cfg,
          key,
          systemPrompt: sys,
          userPrompt: `Draft edits for confirmed candidate JSON (return {"drafts":[{...}]} with exactly 1 draft): ${JSON.stringify(buildPayload([candidate]))}`,
          signal,
          iteration: 0,
          maxTurns: 1,
          allowTools: false,
          toolChoiceOverride: 'none',
          maxTokensOverride: writerMaxTokens,
        });
        if (pass1Res.ok && pass1Res.data) {
          const v1 = verifyAndApply([candidate], pass1Res.data.drafts || []);
          if (v1.retriesNeeded.length > 0) {
            retries.push(...v1.retriesNeeded);
            Object.assign(rejectionMap, v1.rejectionMap);
          }
        } else {
          rejectionMap[candidate.id] = pass1Res.errorCode || 'WRITER_LLM_ERROR';
          retries.push(candidate);
        }
      }

      // Single targeted retry per rejected candidate passing exact rejection reason code!
      const stillRejected = [];
      for (const retryCandidate of retries) {
        if (signal?.aborted) {
          stillRejected.push(retryCandidate);
          continue;
        }
        const pass2Res = await callRoleModelWithLoop({
          swarmCtx,
          memberName: 'writer',
          partitionKey: 'writer',
          role: 'WRITER',
          cfg,
          key,
          systemPrompt: sys,
          userPrompt:
            `Retry ONLY this rejected draft. Fix previousRejectionReason strictly (return {"drafts":[{...}]} with exactly 1 draft):\n` +
            JSON.stringify(buildPayload([retryCandidate], rejectionMap)),
          signal,
          iteration: 1,
          maxTurns: 1,
          allowTools: false,
          toolChoiceOverride: 'none',
          maxTokensOverride: writerMaxTokens,
        });
        if (pass2Res.ok && pass2Res.data) {
          const v2 = verifyAndApply([retryCandidate], pass2Res.data.drafts || []);
          if (v2.retriesNeeded.length > 0) {
            stillRejected.push(...v2.retriesNeeded);
            Object.assign(rejectionMap, v2.rejectionMap);
          }
        } else {
          if (pass2Res.errorCode) rejectionMap[retryCandidate.id] = pass2Res.errorCode;
          stillRejected.push(retryCandidate);
        }
      }
      retries = stillRejected;

      // Quarantine any drafts failing retry with plain-English explanation
      const formatDraftHoldNote = reasonCode => {
        if (reasonCode === 'ORIGINAL_EXCERPT_NOT_VERBATIM') {
          return 'Draft held: quote check mismatch — inspect source excerpt before editing.';
        }
        if (reasonCode === 'ANCHOR_MISMATCH') {
          return 'Draft held: target section link did not match the verified source section.';
        }
        if (reasonCode === 'NO_DRAFT_PROVIDED') {
          return 'Draft held: no wording edit was returned for this section.';
        }
        return `Draft held: automated verification check did not pass (${sanitizeVisibleDisplayText(reasonCode || 'review required', { raw: false })}).`;
      };
      const retryIds = new Set(retries.map(q => q.id));
      cs.quarantinedDrafts = cs.quarantinedDrafts.filter(q => {
        const entry = cs.finalCaseEntries.get(q.caseId);
        return !entry?.proposedRevisionDraft && !retryIds.has(q.caseId);
      });
      for (const qEntry of retries) {
        const reasonCode = rejectionMap[qEntry.id] || 'REJECTED_BY_GATE';
        const plainNote = formatDraftHoldNote(reasonCode);
        qEntry.proposedRevisionDraft = null;
        qEntry.quarantinedDraftReason = reasonCode;
        qEntry.quarantinedDraftNote = plainNote;
        cs.quarantinedDrafts.push({
          caseId: qEntry.id,
          reason: reasonCode,
          plainNote,
        });
      }

      // Build MV3-safe in-IDB Snapshot: timeline reel entries (zero external hotlinks, zero fake screenshots)
      const liveCapture = swarmCtx.runInputs?.liveTabCapture;
      const hasValidLiveCapture = Boolean(
        liveCapture?.ok &&
        typeof liveCapture.dataUrl === 'string' &&
        SAFE_DATA_IMAGE_RE.test(liveCapture.dataUrl)
      );
      const evidenceSnapshots = [];
      const snapTime = formatLocalTimestamp();
      const baseSeq = swarmCtx.shadow.head_seq || 0;
      allCandidates.forEach((cEntry, sIdx) => {
        const capMeta = hasValidLiveCapture && sIdx === 0
          ? {
              captureProvenance: 'LIVE_TAB_CAPTURE',
              captureLabel: 'Live Tab Capture',
              thumbnailDataUrl: liveCapture.dataUrl,
            }
          : {
              captureProvenance: 'EVIDENCE_CARD_PREVIEW',
              captureLabel: 'Evidence Card Preview',
              thumbnailDataUrl: null,
            };
        if (cEntry.proposedRevisionDraft) {
          const d = cEntry.proposedRevisionDraft;
          evidenceSnapshots.push({
            id: `snap-${cEntry.id}`,
            kind: 'evidence_diff',
            seq: baseSeq + sIdx + 1,
            time: snapTime,
            caseId: cEntry.id,
            title: sanitizeVisibleDisplayText(cEntry.title || cEntry.id, { raw: false }),
            productEdition: sanitizeVisibleDisplayText(cEntry.edition || '', { raw: false }),
            sectionHeading: sanitizeVisibleDisplayText(d.sectionHeading || '', { raw: false }),
            targetUrl: d.targetUrl || '',
            beforeExcerpt: sanitizeVisibleDisplayText(d.originalExcerpt || '', { raw: false }),
            afterExcerpt: sanitizeVisibleDisplayText(d.proposedWording || '', { raw: false }),
            statusLabel: 'Suggested Doc Fix',
            snapshotLine: `Snapshot: ${sanitizeVisibleDisplayText(cEntry.edition || '', { raw: false })} — ${sanitizeVisibleDisplayText(d.sectionHeading || cEntry.title || '', { raw: false })} (Suggested Doc Fix)`,
            note: sanitizeVisibleDisplayText(d.engineeringVerificationQuestion || '', { raw: false }),
            ...capMeta,
          });
        } else if (cEntry.quarantinedDraftReason) {
          evidenceSnapshots.push({
            id: `snap-${cEntry.id}`,
            kind: 'draft_held',
            seq: baseSeq + sIdx + 1,
            time: snapTime,
            caseId: cEntry.id,
            title: sanitizeVisibleDisplayText(cEntry.title || cEntry.id, { raw: false }),
            productEdition: sanitizeVisibleDisplayText(cEntry.edition || '', { raw: false }),
            sectionHeading: sanitizeVisibleDisplayText(cEntry.evidence?.[0]?.sectionHeading || '', { raw: false }),
            targetUrl: cEntry.evidence?.[0]?.url || '',
            beforeExcerpt: sanitizeVisibleDisplayText((cEntry.evidence?.[0]?.facts || '').slice(0, 260), { raw: false }),
            afterExcerpt: '',
            statusLabel: 'Draft Held (Quote Check)',
            snapshotLine: `Snapshot: ${sanitizeVisibleDisplayText(cEntry.edition || '', { raw: false })} — Draft held for quote check`,
            note: cEntry.quarantinedDraftNote || formatDraftHoldNote(cEntry.quarantinedDraftReason),
            ...capMeta,
          });
        }
      });
      if (evidenceSnapshots.length > 0) {
        await swarmCtx.store.setMeta(swarmCtx.swarmId, 'evidenceSnapshots', evidenceSnapshots);
      }

      await swarmCtx.store.putScratchpad(swarmCtx.swarmId, 'writer', {
        verifiedDraftCount: cs.verifiedDraftCount,
        quarantinedCount: cs.quarantinedDrafts.length,
        quarantinedDrafts: cs.quarantinedDrafts,
      });

      cs.writerDone = true;
      setPlanTaskStatus(swarmCtx, 'synth-writer', 'done');
      const heldSuffix =
        cs.quarantinedDrafts.length > 0
          ? ` (${cs.quarantinedDrafts.map(q => q.plainNote).join('; ')})`
          : '';
      await postSystemMessage(
        swarmCtx,
        'writer',
        `@coordinator Writer complete: ${cs.verifiedDraftCount} verified draft(s), ${cs.quarantinedDrafts.length} quarantined.${heldSuffix}`,
        { channel: 'main' }
      );
    } finally {
      updateMemberTool(swarmCtx, 'writer', null);
      const curM = swarmCtx.shadow.members.find(x => x.name === 'writer');
      if (curM && curM.phase !== 'KILLED' && !curM.paused_for_quota && !swarmCtx.cancelled) {
        swarmCtx.wakeEngine?.park('writer', {
          mentionsOnly: true,
        });
      }
    }
  }

  async function runPatternsTurn(swarmCtx, batch) {
    advanceMemberReadToBatch(swarmCtx, 'patterns', batch);
    const cs = swarmCtx.caseRuntimeState;
    const patternsStartedMs = Date.now();
    setPlanTaskStatus(swarmCtx, 'synth-patterns', 'running');
    try {
      const finalizedLedger = swarmCtx.docState.batch.map(
        c => cs.finalCaseEntries.get(c.id) || null
      ).filter(Boolean);

      // Single-pass post-draft synthesis!
      const patterns = synthesizeCrossCasePatterns(finalizedLedger, [], {
        groupByRootCauseKey: true,
      });
      cs.finalPatterns = patterns;
      cs.patternsDone = true;

      const execSummary = buildGroundedExecutiveSummary({
        patterns,
        caseLedger: finalizedLedger,
        primaryModel: swarmCtx.configSnapshot.primary.model,
        verifierModel: swarmCtx.configSnapshot.verifier.model,
        isCrossModel: swarmCtx.configSnapshot.isCrossModel,
        verifiedDraftCount: cs.verifiedDraftCount,
        quarantinedCount: cs.quarantinedDrafts.length,
      });

      cs.writerReport = {
        synthesizedBy: 'SWARM_WRITER_LLM',
        executiveSummary: execSummary,
        technicalVerificationMeta: buildTechnicalVerificationMeta({
          primaryModel: swarmCtx.configSnapshot.primary.model,
          verifierModel: swarmCtx.configSnapshot.verifier.model,
          isCrossModel: swarmCtx.configSnapshot.isCrossModel,
        }),
        verifiedDraftCount: cs.verifiedDraftCount,
        quarantinedDrafts: [...cs.quarantinedDrafts],
        generatedAt: new Date().toISOString(),
      };

      const patternLines = (patterns.patterns || []).map(
        p =>
          `- [${p.patternKind === 'TEMPLATE_LINEAGE_SPREAD' ? 'Template Lineage' : p.patternScope === 'NO_PATTERN_ESTABLISHED' ? 'Single Question' : 'Independent Cross-Case'}] ${p.rootCauseLabel || p.themeLabel || p.theme}: ${p.independentCaseCount} questions${p.templateLineageSpread > 0 ? ` (+${p.templateLineageSpread} edition variants)` : ''} (${p.supportingCaseIds.join(', ')})`
      );
      const negLines = (patterns.negativeControls || []).map(
        nc => `- [Docs Already Clear] ${nc.caseId}: ${nc.edition}`
      );
      const timeoutLines = (patterns.timedOutRetryCases || []).map(
        tc => `- [Timed Out / Retry Needed] ${tc.caseId}: ${tc.terminalReason}`
      );
      const body = [
        `Cross-case pattern check: ${patterns.establishedCandidatePatterns} recurring (${patterns.independentCrossCasePatternCount || 0} independent, ${patterns.templateLineagePatternCount || 0} template lineage), ${patterns.noChangeCount} already clear, ${patterns.needsDeviceInfoCount ?? patterns.unresolvedCount} needing device info, ${patterns.timedOutRetryCount || 0} timed out (retry needed).`,
        ...patternLines,
        ...negLines,
        ...timeoutLines,
      ].join('\n');

      await postSystemMessage(swarmCtx, 'patterns', body, { channel: 'patterns' });
      await swarmCtx.store.putScratchpad(swarmCtx.swarmId, 'patterns', patterns);
      setPlanTaskStatus(swarmCtx, 'synth-patterns', 'done');
      await postSystemMessage(
        swarmCtx,
        'patterns',
        `@coordinator Patterns complete: ${patterns.establishedCandidatePatterns} pattern(s) established.`,
        { channel: 'main' }
      );
      if (Array.isArray(swarmCtx.executionSpans)) {
        swarmCtx.executionSpans.push({
          id: `swarm:PATTERNS:patterns:${crypto.randomUUID().slice(0, 8)}`,
          memberName: 'patterns',
          role: 'PATTERNS',
          isAutomatedCheck: true,
          startedAtMs: patternsStartedMs,
          endedAtMs: Date.now(),
          tokensUsed: 0,
          status: 'COMPLETED',
        });
      }
    } finally {
      swarmCtx.wakeEngine?.park('patterns', {
        mentionsOnly: true,
      });
    }
  }

  async function finalizeOnCoordinatorCap(swarmCtx, signal) {
    if (swarmCtx.completed || swarmCtx.incomplete || swarmCtx.failed || swarmCtx.cancelled || swarmCtx.capFinalizing) {
      return;
    }
    swarmCtx.capFinalizing = true;
    const coordUsed = swarmCtx.budget.coordinatorLlmCalls;
    const coordCap = swarmCtx.budget.maxCoordinatorTurns;
    const totalUsed = swarmCtx.budget.llmCallsUsed;
    const totalCap = swarmCtx.budget.maxTotalLlmCalls;
    const hitTotalBudget = totalUsed >= totalCap && coordUsed < coordCap;
    const stopReason = hitTotalBudget ? 'BUDGET_EXHAUSTED' : 'COORDINATOR_TURN_CAP';
    const note = hitTotalBudget
      ? `Stopped: AI call budget reached (${totalUsed}/${totalCap} total calls; coordinator used ${coordUsed}/${coordCap} turns).`
      : `Stopped: coordinator turn cap reached (${coordUsed}/${coordCap} turns; ${totalUsed}/${totalCap} total calls).`;
    swarmCtx.shadow.meta.coordinatorCapReached = !hitTotalBudget;
    swarmCtx.shadow.meta.budgetCapReached = true;
    swarmCtx.shadow.meta.budgetStopReason = stopReason;
    swarmCtx.shadow.meta.coordinatorCapNote = note;
    swarmCtx.shadow.revision += 1;
    void enqueueWrite(swarmCtx, () =>
      swarmCtx.realStore.setMeta(swarmCtx.swarmId, 'coordinatorCapReached', !hitTotalBudget)
    );
    void enqueueWrite(swarmCtx, () =>
      swarmCtx.realStore.setMeta(swarmCtx.swarmId, 'budgetCapReached', true)
    );
    void enqueueWrite(swarmCtx, () =>
      swarmCtx.realStore.setMeta(swarmCtx.swarmId, 'budgetStopReason', stopReason)
    );
    void enqueueWrite(swarmCtx, () =>
      swarmCtx.realStore.setMeta(swarmCtx.swarmId, 'coordinatorCapNote', note)
    );

    const ds = swarmCtx.docState;
    const cs = swarmCtx.caseRuntimeState;
    // Release any still-unadjudicated cases honestly as UNRESOLVED with the exact stop reason
    for (const c of ds.batch || []) {
      if (!cs.finalCaseEntries.has(c.id)) {
        await finalizeCaseAdjudication(swarmCtx, c.id, {
          terminalReason: stopReason,
        });
      }
    }
    if (!cs.writerDone && !signal?.aborted) {
      await runWriterTurn(swarmCtx, [], signal);
    }
    if (!cs.patternsDone) {
      await runPatternsTurn(swarmCtx, []);
    }
    const finalizedLedger = (ds.batch || [])
      .map(c => cs.finalCaseEntries.get(c.id))
      .filter(Boolean);
    const finalPatterns =
      cs.finalPatterns ||
      synthesizeCrossCasePatterns(finalizedLedger, [], { groupByRootCauseKey: true });
    const groundedClosing = buildGroundedExecutiveSummary({
      patterns: finalPatterns,
      caseLedger: finalizedLedger,
      primaryModel: swarmCtx.configSnapshot.primary.model,
      verifierModel: swarmCtx.configSnapshot.verifier.model,
      isCrossModel: swarmCtx.configSnapshot.isCrossModel,
      verifiedDraftCount: cs.verifiedDraftCount,
      quarantinedCount: cs.quarantinedDrafts.length,
    });
    const fullClosing = `${groundedClosing} ${note}`;
    if (cs.writerReport && !String(cs.writerReport.executiveSummary || '').includes(note)) {
      cs.writerReport.executiveSummary = fullClosing;
    }
    await postSystemMessage(
      swarmCtx,
      'coordinator',
      `Summary (${stopReason}): ${fullClosing}`,
      { channel: 'main' }
    );
    swarmCtx.finishSwarm('INCOMPLETE', note);
  }

  async function runCoordinatorLlmTurn(swarmCtx, batch, signal) {
    advanceMemberReadToBatch(swarmCtx, 'coordinator', batch);
    const isFollowUp = swarmCtx.inFollowUpMode;
    const isUserDm =
      Array.isArray(batch) &&
      batch.some(b => typeof b?.reason === 'string' && b.reason.endsWith(':user_dm'));
    if (isFollowUp && !isUserDm) {
      const hasFreshUserPost = (batch || []).some(b => {
        const msg = swarmCtx.shadow.messages.find(m => m.seq === b?.seq);
        return msg?.agent === 'user';
      });
      if (!hasFreshUserPost) {
        swarmCtx.wakeEngine?.park('coordinator', {
          since: swarmCtx.shadow.head_seq,
          mentionsOnly: true,
        });
        return;
      }
    }
    if (!isFollowUp && !isUserDm && swarmCtx.budget.coordinatorLlmCalls >= swarmCtx.budget.maxCoordinatorTurns) {
      await finalizeOnCoordinatorCap(swarmCtx, signal);
      return;
    }
    const { cfg, key } = resolveMemberCfg(swarmCtx, 'coordinator');
    const statusDigest = buildCoordinatorStatusDigest(swarmCtx);
    const steeringSeqsThisTurn = statusDigest.pendingSteeringMessages.map(m => m.seq);
    const steeringBanner =
      steeringSeqsThisTurn.length > 0
        ? `URGENT USER STEERING (address every item via post_message BEFORE proceeding):\n${JSON.stringify(statusDigest.pendingSteeringMessages)}\n`
        : '';
    const sys = buildSwarmCoordinatorSystemPrompt();

    const userPrompt = isFollowUp
      ? `${steeringBanner}Post-completion follow-up turn. Recent event(s): ${JSON.stringify(batch)}.\nCurrent swarm state: ${JSON.stringify(statusDigest)}.\nAnswer the user concisely via post_message (or direct reply for private DM) using existing board/doc evidence, then call swarm_wait.`
      : `${steeringBanner}Autonomous Swarm Status JSON: ${JSON.stringify(statusDigest)}\nRecent wake event(s): ${JSON.stringify(batch)}.\nAdvance the swarm using tools (swarm.add / swarm.channel / update_plan / read_board / post_message / swarm_wait). When all phases finish (patternsDone=true), post a message starting literally with "[done] ".`;

    let coordHandled = false;
    try {
      const res = await callRoleModelWithLoop({
        swarmCtx,
        memberName: 'coordinator',
        partitionKey: isUserDm ? 'coordinator::dm' : 'coordinator',
        role: 'COORDINATOR',
        cfg,
        key,
        systemPrompt: sys,
        userPrompt,
        signal,
        maxTurns: isFollowUp ? maxFollowUpTurns : maxTurnsPerWake,
        isPrivateDm: isUserDm,
        isFollowUp,
        parseJsonFinal: false,
        allowTools: !isUserDm,
        onToolResultHook: async (toolName, toolArgs, toolRes) => {
          if (toolName === 'swarm' && toolArgs?.action === 'add' && toolRes?.ok) {
            const added = toolRes.data?.added || [];
            if (added.some(n => CASE_WORKER_NAME_RE.test(n))) {
              swarmCtx.caseRuntimeState.casesSpawned = true;
            }
            if (added.some(n => /^verifier-\d+$/i.test(n))) {
              swarmCtx.caseRuntimeState.verifiersSpawned = true;
            }
          }
          if (
            toolName === 'swarm' &&
            toolArgs?.action === 'channel' &&
            toolArgs?.op === 'subscribe' &&
            toolArgs?.channel === 'review' &&
            toolRes?.ok
          ) {
            const member = String(toolArgs.member || '');
            const m = member.match(/^case-(\d+)$/i);
            if (m) {
              const cid = swarmCtx.docState.batch[Number(m[1]) - 1]?.id;
              if (cid && swarmCtx.caseRuntimeState.reviewState.get(cid) === 'pending') {
                swarmCtx.caseRuntimeState.reviewState.set(cid, 'active');
                const vName = swarmCtx.caseRuntimeState.shardOfCase.get(cid);
                if (vName) {
                  swarmCtx.caseRuntimeState.activeReviewPairs.add(`${member}::${vName}`);
                }
              }
            }
          }
          if (
            toolName === 'post_message' &&
            toolRes?.ok &&
            String(toolArgs?.text || '').startsWith('[done]') &&
            !isFollowUp
          ) {
            const sumLedger = swarmCtx.docState.batch
              .map(c => swarmCtx.caseRuntimeState.finalCaseEntries.get(c.id))
              .filter(Boolean);
            const sumPatterns =
              swarmCtx.caseRuntimeState.finalPatterns ||
              synthesizeCrossCasePatterns(sumLedger, [], { groupByRootCauseKey: true });
            const groundedClosing = buildGroundedExecutiveSummary({
              patterns: sumPatterns,
              caseLedger: sumLedger,
              primaryModel: swarmCtx.configSnapshot.primary.model,
              verifierModel: swarmCtx.configSnapshot.verifier.model,
              isCrossModel: swarmCtx.configSnapshot.isCrossModel,
              verifiedDraftCount: swarmCtx.caseRuntimeState.verifiedDraftCount,
              quarantinedCount: swarmCtx.caseRuntimeState.quarantinedDrafts.length,
            });
            await postSystemMessage(
              swarmCtx,
              'coordinator',
              `Grounded Run Summary (authoritative; full drafts in run.writerReport): ${groundedClosing}`,
              { channel: 'main' }
            );
            swarmCtx.finishSwarm('COMPLETED');
          }
        },
      });

      if (res.ok && steeringSeqsThisTurn.length > 0) {
        for (const sSeq of steeringSeqsThisTurn) {
          swarmCtx.pendingSteeringSeqs.delete(sSeq);
        }
      }

      if (isUserDm && res.ok) {
        return;
      }

      if (res.ok && res.text && res.text.startsWith('[done]') && !isFollowUp) {
        await postSystemMessage(swarmCtx, 'coordinator', res.text, { channel: 'main' });
        swarmCtx.finishSwarm('COMPLETED');
        return;
      }

      if (!res.ok && !isFollowUp) {
        if (res.errorCode === 'USER_PAUSED' || swarmCtx.userPaused) {
          coordHandled = true;
          return;
        }
        if (
          res.errorCode === 'BUDGET_EXHAUSTED' ||
          swarmCtx.budget.coordinatorLlmCalls >= swarmCtx.budget.maxCoordinatorTurns
        ) {
          coordHandled = true;
          await finalizeOnCoordinatorCap(swarmCtx, signal);
          return;
        }
        if (res.errorCode === 'CANCELLED') {
          coordHandled = true;
          swarmCtx.finishSwarm('CANCELLED', res.error);
          return;
        }
        coordHandled = true;
        swarmCtx.finishSwarm('FAILED', res.error || 'Coordinator LLM error');
        return;
      }

      // If coordinator ended its turn without parking or completing, check stop & park cleanly!
      if (res.completed || swarmCtx.completed || swarmCtx.incomplete) {
        coordHandled = true;
        const head = swarmCtx.shadow.head_seq || 0;
        const coord = swarmCtx.shadow.members.find(m => m.name === 'coordinator');
        if (coord) {
          coord.last_read_seq = head;
          coord.wait_since = head;
        }
        swarmCtx.wakeEngine?.dropPendingRing?.('coordinator');
        swarmCtx.wakeEngine?.park('coordinator', {
          since: head,
          mentionsOnly: true,
        });
        return;
      }
      if (!res.parked && !swarmCtx.failed && !swarmCtx.cancelled) {
        if (isFollowUp) {
          coordHandled = true;
          swarmCtx.wakeEngine?.park('coordinator', {
            since: swarmCtx.shadow.head_seq,
            mentionsOnly: true,
          });
          return;
        }
        const stopCheck = swarmCtx.wakeEngine?.checkStop?.('coordinator');
        if (stopCheck && !stopCheck.allow) {
          coordHandled = true;
          swarmCtx.wakeEngine.wakeMember('coordinator', {
            forceDirect: true,
            trigger: 'park_blocked',
          });
        } else {
          coordHandled = true;
          swarmCtx.wakeEngine?.park('coordinator', {
            mentionsOnly: true,
          });
        }
      } else {
        coordHandled = true;
      }
    } finally {
      updateMemberTool(swarmCtx, 'coordinator', null);
      if (!coordHandled && !swarmCtx.failed && !swarmCtx.cancelled && !swarmCtx.userPaused) {
        const coord = swarmCtx.shadow.members.find(m => m.name === 'coordinator');
        if (coord && coord.phase !== 'KILLED' && !coord.paused_for_quota) {
          swarmCtx.wakeEngine?.park('coordinator', {
            ...(swarmCtx.completed || swarmCtx.incomplete || isFollowUp ? { since: swarmCtx.shadow.head_seq || 0 } : {}),
            mentionsOnly: true,
          });
        }
      }
    }
  }

  async function runDirectPrivateDmReply(swarmCtx, memberName, text, signal) {
    const member = swarmCtx.shadow.members.find(m => m.name === memberName);
    const prevWakeMode = member?.wake_mode || 'mentions';
    const prevWaitSince = Number.isSafeInteger(member?.wait_since) ? member.wait_since : 0;
    swarmCtx.activeDmMembers.add(memberName);
    if (member) {
      member.dm_reply_active = true;
      swarmCtx.shadow.revision += 1;
      scheduleEmitSnapshot(swarmCtx.swarmId);
    }
    try {
      const { cfg, key } = resolveMemberCfg(swarmCtx, memberName);
      // Read-only assigned case ID header ONLY (zero Pass-1 claims, verdicts, rationales, or scratchpad data!)
      let assignedCaseHeader = '';
      if (CASE_WORKER_NAME_RE.test(memberName)) {
        const cIdx = Number(memberName.split('-')[1]) - 1;
        const cId = swarmCtx.docState.batch[cIdx]?.id || '';
        if (cId) assignedCaseHeader = ` Assigned Case ID: ${cId}.`;
      } else if (isVerifierName(memberName)) {
        const ids = swarmCtx.caseRuntimeState.casesOfShard.get(memberName) || [];
        if (ids.length > 0) assignedCaseHeader = ` Assigned Case ID(s): ${ids.join(', ')}.`;
      }
      const sys =
        `You are @${memberName} answering a private direct message from the user.` +
        assignedCaseHeader +
        ` ${SHARED_DATA_BOUNDARY_RULE}` +
        ' Reply concisely in plain text. This reply stays private off the shared board.';
      await callRoleModelWithLoop({
        swarmCtx,
        memberName,
        partitionKey: `${memberName}::dm`,
        role: isVerifierName(memberName)
          ? 'VERIFIER'
          : memberName === 'coordinator'
          ? 'COORDINATOR'
          : 'CASE_WORKER',
        cfg,
        key,
        systemPrompt: sys,
        userPrompt: text,
        signal,
        maxTurns: 1,
        isPrivateDm: true,
        isFollowUp: swarmCtx.inFollowUpMode,
        parseJsonFinal: false,
        allowTools: false,
      });
    } finally {
      swarmCtx.activeDmMembers.delete(memberName);
      const curMember = swarmCtx.shadow.members.find(m => m.name === memberName);
      if (curMember) {
        curMember.dm_reply_active = false;
        swarmCtx.shadow.revision += 1;
        scheduleEmitSnapshot(swarmCtx.swarmId);
      }
      if (!swarmCtx.userPaused) {
        const nextMode = prevWakeMode === 'anything' ? false : true;
        swarmCtx.wakeEngine?.park?.(memberName, {
          since: prevWaitSince,
          mentionsOnly: nextMode,
        });
      }
    }
  }

  function enqueueLane(swarmCtx, { priority = false, memberName, fn }) {
    const queue = priority ? swarmCtx.priorityLaneQueue : swarmCtx.workerLaneQueue;
    const cap = priority ? 1 : swarmCtx.workerConcurrency;
    return new Promise((resolveDone) => {
      const runNext = () => {
        if (swarmCtx.userPaused || pausedSwarms.has(swarmCtx.swarmId)) return;
        const activeCount = priority ? swarmCtx.priorityLaneActive : swarmCtx.workerLaneActive;
        if (activeCount >= cap || queue.length === 0) return;
        const item = queue.shift();
        if (priority) swarmCtx.priorityLaneActive += 1;
        else swarmCtx.workerLaneActive += 1;

        const memberCtl = new AbortController();
        swarmCtx.memberControllers.set(item.memberName, memberCtl);
        const rootSig = swarmCtx.rootController?.signal;
        const combinedSig = rootSig ? AbortSignal.any([rootSig, memberCtl.signal]) : memberCtl.signal;

        Promise.resolve()
          .then(() => item.fn(combinedSig))
          .catch(err => {
            const abortReason = memberCtl.signal.reason;
            const isUserPauseAbort =
              swarmCtx.userPaused ||
              err?.code === 'USER_PAUSED' ||
              abortReason?.code === 'USER_PAUSED';
            if (isUserPauseAbort) {
              updateMemberTool(swarmCtx, item.memberName, null);
              return;
            }
            recordRuntimeError(swarmCtx, {
              memberName: item.memberName,
              errorCode: 'LANE_EXCEPTION',
              error: safeStr(err?.message || err, 300),
            });
            updateMemberTool(swarmCtx, item.memberName, null);
            const stuck = swarmCtx.shadow.members.find(x => x.name === item.memberName);
            if (
              stuck &&
              stuck.phase !== 'KILLED' &&
              !stuck.paused_for_quota &&
              !swarmCtx.cancelled &&
              !swarmCtx.userPaused &&
              stateOf(stuck) === 'working'
            ) {
              swarmCtx.wakeEngine?.park?.(item.memberName, {
                mentionsOnly: true,
              });
            }
          })
          .finally(() => {
            if (swarmCtx.memberControllers.get(item.memberName) === memberCtl) {
              swarmCtx.memberControllers.delete(item.memberName);
            }
            if (priority) swarmCtx.priorityLaneActive -= 1;
            else swarmCtx.workerLaneActive -= 1;
            item.resolveDone();
            if (!swarmCtx.userPaused && !pausedSwarms.has(swarmCtx.swarmId)) {
              runNext();
            }
          });
      };
      swarmCtx.drainLaneRunners.add(runNext);
      queue.push({ memberName, fn, resolveDone });
      runNext();
    });
  }

  async function runGenericWorkerTurn(swarmCtx, memberName, batch, signal) {
    advanceMemberReadToBatch(swarmCtx, memberName, batch);
    const member = swarmCtx.shadow.members.find(m => m.name === memberName);
    if (!member) return;
    const { cfg, key } = resolveMemberCfg(swarmCtx, memberName);
    const parentName =
      member.added_by && member.added_by !== memberName ? member.added_by : 'coordinator';
    const primaryChannel =
      (Array.isArray(member.channels) && member.channels.find(c => c && c !== '*')) || 'main';
    const wakeSummary = (Array.isArray(batch) ? batch : [])
      .map(b => `${b?.reason || 'wake'}${Number.isSafeInteger(b?.seq) ? ` (#${b.seq})` : ''}`)
      .join(', ');
    const sys =
      `You are @${memberName}, an ad-hoc specialist helper in this Swarm (added by @${parentName}). ` +
      SHARED_DATA_BOUNDARY_RULE +
      ` Read relevant board messages via read_board (and inspect official doc sections via list_doc_sections / search_doc_sections / read_doc_section if helpful). ` +
      `Post a concise plain-text analysis addressing @${parentName} via post_message on #${primaryChannel} (no raw JSON dumps), then call swarm_wait to park.`;
    const userPrompt =
      `Recent wake event(s): ${wakeSummary || 'assigned brief'}.\n` +
      `Read your brief and relevant board context, post your findings addressing @${parentName}, then call swarm_wait.`;

    let postedMessage = false;
    const res = await callRoleModelWithLoop({
      swarmCtx,
      memberName,
      partitionKey: `${memberName}::worker`,
      role: 'WORKER',
      cfg,
      key,
      systemPrompt: sys,
      userPrompt,
      signal,
      parseJsonFinal: false,
      allowTools: true,
      onToolResultHook: async (toolName, _toolArgs, toolRes) => {
        if (toolName === 'post_message' && toolRes?.ok) {
          postedMessage = true;
        }
      },
    });

    if (swarmCtx.cancelled || swarmCtx.userPaused || signal?.aborted) return;

    if (!postedMessage) {
      const rawText = res?.ok ? String(res.text || '').trim() : '';
      const outbound = rawText
        ? (rawText.includes(`@${parentName}`) ? rawText : `@${parentName} ${rawText}`)
        : `@${parentName} Unable to complete ad-hoc analysis (${safeStr(res?.errorCode || res?.error || 'no reply', 120)}).`;
      await postSystemMessage(swarmCtx, memberName, outbound, { channel: primaryChannel });
    }

    if (!res?.parked && !swarmCtx.cancelled && !swarmCtx.userPaused) {
      const head = swarmCtx.shadow.head_seq || 0;
      const cur = swarmCtx.shadow.members.find(m => m.name === memberName);
      if (cur) {
        cur.last_read_seq = head;
        cur.wait_since = head;
      }
      swarmCtx.wakeEngine?.park(memberName, {
        since: head,
        mentionsOnly: true,
      });
    }
  }

  function dispatchRing(swarmCtx, memberName, batch) {
    if (disposed || swarmCtx.cancelled || pausedSwarms.has(swarmCtx.swarmId)) {
      return Promise.resolve();
    }
    const isDm =
      Array.isArray(batch) &&
      batch.some(b => typeof b?.reason === 'string' && b.reason.endsWith(':user_dm'));
    if (swarmCtx.hybridOrchestrating && !isDm) {
      return Promise.resolve();
    }
    const pendingDmQueue = swarmCtx.pendingDmTexts.get(memberName);
    const queuedDmText = isDm && pendingDmQueue?.length > 0 ? pendingDmQueue.shift() : null;
    const isPriority = memberName === 'coordinator' || isDm;

    return enqueueLane(swarmCtx, {
      priority: isPriority,
      memberName,
      fn: async combinedSig => {
        if (combinedSig.aborted || swarmCtx.cancelled) return;
        const member = swarmCtx.shadow.members.find(m => m.name === memberName);
        if (!member || !isReachable(member, 'browser-local')) return;

        if (isDm && memberName !== 'coordinator') {
          if (queuedDmText) {
            await runDirectPrivateDmReply(swarmCtx, memberName, queuedDmText, combinedSig);
          }
          return;
        }
        if (swarmCtx.inFollowUpMode && memberName !== 'coordinator' && member.role !== 'coordinator') {
          return;
        }
        const route = resolveDispatchRoute({
          workflowMode: swarmCtx.workflowMode || 'zebra_audit',
          memberName,
          role: member.role,
          isDm: false,
        });
        if (route === 'generic_coordinator' || route === 'generic_worker') {
          if (typeof runtimeOptions.genericWorkerHandler === 'function') {
            await runtimeOptions.genericWorkerHandler({
              swarmId: swarmCtx.swarmId,
              member,
              memberName,
              batch,
              signal: combinedSig,
              postMessage: (text, opts = {}) =>
                postSystemMessage(swarmCtx, memberName, text, { channel: opts.channel || 'main' }),
            });
          } else if (route === 'generic_coordinator') {
            await runCoordinatorLlmTurn(swarmCtx, batch, combinedSig);
          } else {
            await runGenericWorkerTurn(swarmCtx, memberName, batch, combinedSig);
          }
          return;
        }
        if (route === 'coordinator') {
          await runCoordinatorLlmTurn(swarmCtx, batch, combinedSig);
          return;
        }
        if (route === 'scout') {
          await runScoutMemberTurn(swarmCtx, batch, combinedSig);
          return;
        }
        if (route === 'docs') {
          await runDocsMemberTurn(swarmCtx, batch);
          return;
        }
        if (route === 'writer') {
          await runWriterTurn(swarmCtx, batch, combinedSig);
          return;
        }
        if (route === 'patterns') {
          await runPatternsTurn(swarmCtx, batch);
          return;
        }
        if (route === 'verifier') {
          await runVerifierTurn(swarmCtx, memberName, batch, combinedSig);
          return;
        }
        if (route === 'case_worker') {
          await runCaseWorkerTurn(swarmCtx, memberName, batch, combinedSig);
        }
      },
    });
  }

  function ensureInteractiveController(swarmCtx) {
    if (!swarmCtx.rootController || swarmCtx.rootController.signal.aborted) {
      swarmCtx.rootController = new AbortController();
    }
    if (swarmCtx.followUpTimer !== null) {
      clearTimeout(swarmCtx.followUpTimer);
    }
    swarmCtx.followUpTimer = setTimeout(() => {
      swarmCtx.followUpTimer = null;
      swarmCtx.inFollowUpMode = false;
      swarmCtx.wakeEngine?.dispose?.();
    }, Math.max(1000, followUpTtlMs));
  }

  function createSwarmContext({
    swarmId,
    realStore,
    anchor,
    title,
    configSnapshot,
    budget,
    runInputs,
    workflowMode = 'zebra_audit',
    fastHybrid = false,
  }) {
    const resolvedWorkflowMode = VALID_WORKFLOW_MODES.includes(workflowMode) ? workflowMode : 'zebra_audit';
    const channelRegistry = {};
    for (const ch of DEFAULT_CHANNELS) {
      if (ch === 'main') continue;
      channelRegistry[ch] = {
        name: ch,
        created_at: formatLocalTimestamp(),
        archived: false,
        members: [],
      };
    }
    let terminalResolve;
    const terminalPromise = new Promise(resolve => {
      terminalResolve = resolve;
    });

    const swarmCtx = {
      swarmId,
      realStore,
      store: null,
      workflowMode: resolvedWorkflowMode,
      fastHybrid: Boolean(fastHybrid),
      hybridOrchestrating: false,
      hybridPauseResolve: null,
      shadow: {
        swarm_id: swarmId,
        title,
        anchor: structuredClone(anchor),
        linked_run_id: anchor?.linked_run_id || null,
        read_only: false,
        head_seq: 0,
        revision: 0,
        members: [],
        messages: [],
        channelRegistry,
        plan: null,
        meta: {
          workflowMode: resolvedWorkflowMode,
          quotaPauseAnchors: {},
          parkBlockedCounts: {},
          lastNonMonitorSeq: 0,
          followUpCallsUsed: 0,
        },
      },
      writeQueue: Promise.resolve(),
      scratchpadKeys: new Set(),
      pendingDmTexts: new Map(),
      activeDmMembers: new Set(),
      pendingSteeringSeqs: new Set(),
      rateLimiter: createRateLimiter({}),
      quotaTracker: null,
      wakeEngine: null,
      monitor: null,
      configSnapshot,
      budget,
      runInputs,
      docState: {
        scoutDone: false,
        docsDone: false,
        pendingDocsAfterScout: false,
        batch: [],
        skippedCases: [],
        officialDocsByDigest: new Map(),
        rawHtmlByUrl: new Map(),
        advisoriesByCaseId: new Map(),
        supplementaryByCaseId: new Map(),
        prepackedByCaseId: new Map(),
        docsLintSummary: [],
        scoutErrors: [],
        quarantinedDocs: [],
        editionMismatches: [],
      },
      caseRuntimeState: {
        casesSpawned: false,
        verifiersSpawned: false,
        shardOfCase: new Map(),
        casesOfShard: new Map(),
        shardBarrierCleared: new Map(),
        pass1Verdicts: new Map(),
        latestVerdicts: new Map(),
        submittedPass1ByCaller: new Set(),
        submittedReviewByCaller: new Set(),
        pass1AnnouncedSet: new Set(),
        terminalFailedCases: new Set(),
        reviewState: new Map(),
        reviewMeta: new Map(),
        reviewWorkerDone: new Set(),
        activeReviewPairs: new Set(),
        finalCaseEntries: new Map(),
        verifiedDraftCount: 0,
        quarantinedDrafts: [],
        writerDone: false,
        patternsDone: false,
        finalPatterns: null,
        writerReport: null,
      },
      runtimeErrors: [],
      executionSpans: [],
      llmLedger: [],
      rootController: new AbortController(),
      memberControllers: new Map(),
      workerConcurrency: configSnapshot.primary.isExternalCloud ? 3 : 2,
      workerLaneActive: 0,
      workerLaneQueue: [],
      priorityLaneActive: 0,
      priorityLaneQueue: [],
      drainLaneRunners: new Set(),
      userPaused: false,
      pausedInterruptedMembers: new Set(),
      liveSnapshotsCaptured: 0,
      lastEmittedRev: -1,
      snapshotTimer: null,
      pendingSnapshot: false,
      followUpTimer: null,
      inFollowUpMode: false,
      completed: false,
      failed: false,
      cancelled: false,
      terminalError: null,
      providerFailure: null,
      terminalPromise,
      onRunUpdated: runInputs.onRunUpdated || null,
      finishSwarm(status, errorMsg = null) {
        if (this.completed || this.incomplete || this.failed || this.cancelled) return;
        const normStatus = String(status || '').toUpperCase();
        if (normStatus === 'COMPLETED') {
          this.completed = true;
          this.inFollowUpMode = true;
          const head = this.shadow.head_seq || 0;
          const coord = this.shadow.members.find(m => m.name === 'coordinator');
          if (coord) {
            coord.last_read_seq = head;
            coord.wait_since = head;
          }
          this.wakeEngine?.dropPendingRing?.('coordinator');
          ensureInteractiveController(this);
        } else if (normStatus === 'CANCELLED') {
          this.cancelled = true;
          this.terminalError = errorMsg || 'Cancelled by user';
        } else if (normStatus === 'INCOMPLETE') {
          this.incomplete = true;
          this.completed = false;
          this.inFollowUpMode = true;
          this.terminalError = errorMsg || 'Stopped before finishing all checks';
          const head = this.shadow.head_seq || 0;
          const coord = this.shadow.members.find(m => m.name === 'coordinator');
          if (coord) {
            coord.last_read_seq = head;
            coord.wait_since = head;
          }
          this.wakeEngine?.dropPendingRing?.('coordinator');
          ensureInteractiveController(this);
        } else {
          this.failed = true;
          this.terminalError = errorMsg || this.providerFailure?.title || 'Swarm failed';
        }
        // ALWAYS clear orphaned active/working member states and running tasks on any terminal transition!
        const terminalStopReason =
          normStatus === 'FAILED'
            ? this.providerFailure?.kind || 'PROVIDER_ERROR'
            : normStatus === 'CANCELLED'
            ? 'CANCELLED'
            : null;
        for (const m of this.shadow.members || []) {
          m.current_tool = null;
          if (m.phase !== 'KILLED') {
            m.wake_mode = 'mentions';
            if (terminalStopReason && !m.stopped_reason && !isAutomatedCheckMember(m)) {
              m.stopped_reason = terminalStopReason;
            }
          }
        }
        if (this.shadow.plan && Array.isArray(this.shadow.plan.tasks)) {
          for (const t of this.shadow.plan.tasks) {
            if (t?.status === 'running' || t?.status === 'working' || t?.status === 'in_progress') {
              t.status = normStatus === 'COMPLETED' ? 'done' : 'stopped';
              if (terminalStopReason && !t.stopped_reason) {
                t.stopped_reason = terminalStopReason;
              }
            }
          }
          this.shadow.plan.status =
            normStatus === 'COMPLETED' ? 'completed' : normStatus === 'FAILED' ? 'failed' : 'stopped';
          this.shadow.plan.threads = buildPlanThreadsFromTasks(
            getThreadDefsForSwarm(this).map(d => ({ ...d })),
            this.shadow.plan.tasks
          );
        }
        this.shadow.anchor.status =
          normStatus === 'COMPLETED'
            ? 'completed'
            : normStatus === 'FAILED'
            ? 'failed'
            : normStatus === 'CANCELLED'
            ? 'cancelled'
            : 'incomplete';
        this.shadow.revision += 1;
        if (this.monitor) this.monitor.stop();
        terminalResolve({ status: normStatus, error: this.terminalError });
      },
    };
    swarmCtx.store = createShadowStoreProxy(swarmCtx);
    return swarmCtx;
  }

  async function runFastHybridOrchestration(swarmCtx, signal) {
    const ds = swarmCtx.docState;
    const cs = swarmCtx.caseRuntimeState;
    const cfgPair = swarmCtx.configSnapshot;
    const swarmId = swarmCtx.swarmId;
    swarmCtx.hybridOrchestrating = true;

    const setMemberWake = (memberName, wakeMode) => {
      const m = swarmCtx.shadow.members.find(x => x.name === memberName);
      if (!m || m.phase === 'KILLED') return;
      m.wake_mode = wakeMode;
      swarmCtx.shadow.revision += 1;
      scheduleEmitSnapshot(swarmId, { immediate: true });
    };

    const waitIfPaused = async () => {
      while (swarmCtx.userPaused && !swarmCtx.cancelled && !signal?.aborted) {
        await new Promise(resolve => {
          swarmCtx.hybridPauseResolve = resolve;
        });
        swarmCtx.hybridPauseResolve = null;
      }
    };

    const isAborted = () => Boolean(signal?.aborted || swarmCtx.cancelled || swarmCtx.failed);

    const spawnViaCoordinator = async args => {
      const toolCtx = buildToolContext(swarmCtx, 'coordinator');
      return executeSwarmTool(toolCtx, 'swarm', { action: 'add', ...args });
    };

    const subscribeViaCoordinator = async (channel, member) => {
      const toolCtx = buildToolContext(swarmCtx, 'coordinator');
      return executeSwarmTool(toolCtx, 'swarm', {
        action: 'channel',
        op: 'subscribe',
        channel,
        member,
      });
    };

    try {
      await waitIfPaused();
      if (isAborted()) {
        swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
        return;
      }

      // 1. Deterministic @scout (0 LLM calls, local HTML fetch + SHA-256 digest pinning)
      await spawnViaCoordinator({
        name: 'scout',
        role: 'scout',
        model: 'deterministic-scout',
        channels: ['main', 'intake'],
        brief: 'Fetch official Zebra TechDocs pages, verify versions, and pin SHA-256 section digests locally (0 LLM calls).',
      });
      setMemberWake('scout', 'working');
      await runScoutMemberTurn(swarmCtx, [], signal);
      setMemberWake('scout', 'mentions');

      await waitIfPaused();
      if (isAborted()) {
        swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
        return;
      }

      // 2. Deterministic @docs (0 LLM calls, 10-rule doc-linter.mjs)
      await spawnViaCoordinator({
        name: 'docs',
        role: 'docs',
        model: 'deterministic-linter',
        channels: ['main', 'intake', 'docs', 'cases'],
        brief: 'Run all 10 deterministic TechDocs lint rules locally and post structured #docs and #cases advisories (0 LLM calls).',
      });
      setMemberWake('docs', 'working');
      await runDocsMemberTurn(swarmCtx, []);
      setMemberWake('docs', 'mentions');

      await waitIfPaused();
      if (isAborted()) {
        swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
        return;
      }

      // 3. Pre-pack bounded digest-pinned excerpts ONCE deterministically (race-free before parallel Pass 1)
      if (ds.batch.length > 0) {
        for (const c of ds.batch) {
          const advs = ds.advisoriesByCaseId.get(c.id) || [];
          const pre = buildPrepackedCaseExcerpts(c, ds.officialDocsByDigest, advs, {
            maxSections: 5,
            maxTotalChars: 5600,
          });
          ds.prepackedByCaseId.set(c.id, pre);
        }
        for (let idx = 0; idx < ds.batch.length; idx += 1) {
          const c = ds.batch[idx];
          await spawnViaCoordinator({
            name: `case-${idx + 1}`,
            role: 'worker',
            workspace: 'share',
            channels: ['main', 'intake', 'docs', 'cases'],
            brief: `Audit ${c.id} (${c.edition || 'official guide'}) using pre-packed digest-pinned excerpts and #docs advisories, then hand off neutrally to your blind verifier.`,
          });
        }
        cs.casesSpawned = true;

        const shardNames = [...cs.casesOfShard.keys()];
        for (const shardName of shardNames) {
          const shardIds = cs.casesOfShard.get(shardName) || [];
          await spawnViaCoordinator({
            name: shardName,
            role: 'verifier',
            model: cfgPair.verifier.model,
            providerPreset: cfgPair.verifier.presetId,
            baseUrl: cfgPair.verifier.baseUrl,
            channels: ['main', 'intake', 'docs', 'verify'],
            brief: `Perform fresh-context blind verification for ${shardIds.join(', ')} using frozen official excerpts only, then report [done] to @coordinator.`,
          });
        }
        cs.verifiersSpawned = true;

        // Run @case-1..N AND strictly blind @verifier-1..v Pass 1 concurrently!
        // Zero worker claims are ever passed to blind verifiers, and checkShardBarrierAndNotify waits for both.
        const workerNames = ds.batch.map((_, idx) => `case-${idx + 1}`);
        const maxConc = Math.max(1, Math.min(3, swarmCtx.workerConcurrency || 2));
        let cursor = 0;
        const workerPool = Array.from({ length: Math.min(maxConc, workerNames.length) }, async () => {
          while (cursor < workerNames.length) {
            await waitIfPaused();
            if (isAborted()) return;
            const myIdx = cursor;
            cursor += 1;
            const wName = workerNames[myIdx];
            setMemberWake(wName, 'working');
            try {
              await runCaseWorkerTurn(swarmCtx, wName, [], signal);
            } finally {
              setMemberWake(wName, 'mentions');
            }
          }
        });
        const verifierPool = Promise.all(
          shardNames.map(async shardName => {
            await waitIfPaused();
            if (isAborted()) return;
            setMemberWake(shardName, 'working');
            try {
              await runVerifierTurn(swarmCtx, shardName, [], signal);
            } finally {
              setMemberWake(shardName, 'mentions');
            }
          })
        );
        await Promise.all([...workerPool, verifierPool]);

        await waitIfPaused();
        if (isAborted()) {
          swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
          return;
        }

        // Fast-fail cleanly when the AI provider/relay failed every LLM call (401/429/offline/5xx)
        const pass1CompletedLlm = swarmCtx.llmLedger.filter(c => c.status === 'COMPLETED').length;
        if (swarmCtx.providerFailure && pass1CompletedLlm === 0) {
          swarmCtx.hybridOrchestrating = false;
          await postSystemMessage(
            swarmCtx,
            'coordinator',
            `[failed] ${swarmCtx.providerFailure.title}: ${swarmCtx.providerFailure.detail}`,
            { channel: 'main' }
          );
          swarmCtx.finishSwarm('FAILED', swarmCtx.providerFailure.title);
          return;
        }

        // 4. Concise #review debate ONLY for disputed cases (1 round max)
        for (let idx = 0; idx < ds.batch.length; idx += 1) {
          const c = ds.batch[idx];
          if (cs.reviewState.get(c.id) !== 'pending') continue;
          await waitIfPaused();
          if (isAborted()) {
            swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
            return;
          }
          const wName = `case-${idx + 1}`;
          const vName = cs.shardOfCase.get(c.id) || 'verifier-1';
          await subscribeViaCoordinator('review', wName);
          await subscribeViaCoordinator('review', vName);
          cs.reviewState.set(c.id, 'active');
          cs.activeReviewPairs.add(`${wName}::${vName}`);
          await postSystemMessage(
            swarmCtx,
            'coordinator',
            `@${wName} @${vName} Resolve Pass-1 disagreement for ${c.id} in 1 concise round.`,
            { channel: 'review' }
          );
          setMemberWake(wName, 'working');
          try {
            await runCaseWorkerTurn(swarmCtx, wName, [], signal);
          } finally {
            setMemberWake(wName, 'mentions');
          }
          setMemberWake(vName, 'working');
          try {
            await runVerifierTurn(swarmCtx, vName, [], signal);
          } finally {
            setMemberWake(vName, 'mentions');
          }
        }

        // Guarantee every batch case is adjudicated cleanly
        for (const c of ds.batch) {
          if (!cs.finalCaseEntries.has(c.id)) {
            await finalizeCaseAdjudication(swarmCtx, c.id);
          }
        }

        await waitIfPaused();
        if (isAborted()) {
          swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
          return;
        }

        // 5. @writer (allowTools: false, maxTurns: 1 per review candidate)
        const reviewCandidates = [...cs.finalCaseEntries.values()].filter(
          c => c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && isAdjudicableEvidence(c)
        );
        if (reviewCandidates.length > 0) {
          await spawnViaCoordinator({
            name: 'writer',
            role: 'writer',
            channels: ['main', 'cases', 'verify', 'review'],
            brief: `Draft verified before-and-after documentation wording edits for ${reviewCandidates.length} confirmed review candidate(s).`,
          });
          setMemberWake('writer', 'working');
          try {
            await runWriterTurn(swarmCtx, [], signal);
          } finally {
            setMemberWake('writer', 'mentions');
          }
        } else {
          cs.writerDone = true;
          setPlanTaskStatus(swarmCtx, 'synth-writer', 'done');
        }
      } else {
        cs.writerDone = true;
        setPlanTaskStatus(swarmCtx, 'synth-writer', 'done');
      }

      await waitIfPaused();
      if (isAborted()) {
        swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
        return;
      }

      // 6. Deterministic @patterns (0 LLM calls)
      await spawnViaCoordinator({
        name: 'patterns',
        role: 'patterns',
        model: 'deterministic-patterns',
        channels: ['main', 'patterns'],
        brief: 'Group verified cases into cross-case documentation patterns and negative controls locally (0 LLM calls).',
      });
      setMemberWake('patterns', 'working');
      await runPatternsTurn(swarmCtx, []);
      setMemberWake('patterns', 'mentions');

      await waitIfPaused();
      if (isAborted()) {
        swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
        return;
      }

      // 7. Single-turn @coordinator final synthesis (tool_choice: 'none', allowTools: false, maxTurns: 1)
      const finalizedLedger = ds.batch
        .map(c => cs.finalCaseEntries.get(c.id))
        .filter(Boolean);
      const finalPatterns =
        cs.finalPatterns ||
        synthesizeCrossCasePatterns(finalizedLedger, [], { groupByRootCauseKey: true });
      const groundedClosing = buildGroundedExecutiveSummary({
        patterns: finalPatterns,
        caseLedger: finalizedLedger,
        primaryModel: cfgPair.primary.model,
        verifierModel: cfgPair.verifier.model,
        isCrossModel: cfgPair.isCrossModel,
        verifiedDraftCount: cs.verifiedDraftCount,
        quarantinedCount: cs.quarantinedDrafts.length,
      });

      let synthClosing = '';
      if (
        swarmCtx.budget.llmCallsUsed < swarmCtx.budget.maxTotalLlmCalls &&
        swarmCtx.budget.coordinatorLlmCalls < swarmCtx.budget.maxCoordinatorTurns
      ) {
        const statusDigest = buildCoordinatorStatusDigest(swarmCtx);
        const compactCases = finalizedLedger.map(c => ({
          id: c.id,
          edition: c.edition,
          disposition: c.finalDisposition,
          rootCauseKey: c.rootCauseKey,
          defectiveAnchor: c.defectiveAnchor || null,
          hasVerifiedDraft: Boolean(c.proposedRevisionDraft),
        }));
        const { cfg, key } = resolveMemberCfg(swarmCtx, 'coordinator');
        setMemberWake('coordinator', 'working');
        try {
          const synthRes = await callRoleModelWithLoop({
            swarmCtx,
            memberName: 'coordinator',
            partitionKey: 'coordinator',
            role: 'COORDINATOR',
            cfg,
            key,
            systemPrompt:
              'You are @coordinator closing a completed Zebra TechDocs Swarm audit. ' +
              SHARED_DATA_BOUNDARY_RULE +
              ' Tools are closed. Reply in 2 to 4 concise plain-English sentences starting literally with "[done] ", citing ONLY the exact admitted editions, root-cause keys, and verified counts provided.',
            userPrompt:
              `Authoritative Completed Swarm Summary JSON:\n` +
              JSON.stringify({
                admittedEditions: statusDigest.admittedEditions,
                cases: compactCases,
                verifiedDraftCount: cs.verifiedDraftCount,
                quarantinedDraftCount: cs.quarantinedDrafts.length,
                establishedPatterns: finalPatterns.establishedCandidatePatterns,
                groundedClosing,
              }),
            signal,
            maxTurns: 1,
            allowTools: false,
            toolChoiceOverride: 'none',
            parseJsonFinal: false,
          });
          if (synthRes.ok && typeof synthRes.text === 'string' && synthRes.text.trim()) {
            const rawText = synthRes.text.trim();
            synthClosing = rawText.startsWith('[done]') ? rawText : `[done] ${rawText}`;
          }
        } finally {
          setMemberWake('coordinator', 'mentions');
        }
      }

      if (!synthClosing) {
        synthClosing = `[done] ${groundedClosing}`;
      }
      await postSystemMessage(swarmCtx, 'coordinator', synthClosing, { channel: 'main' });
      await postSystemMessage(
        swarmCtx,
        'coordinator',
        `Grounded Run Summary (authoritative; full drafts in run.writerReport): ${groundedClosing}`,
        { channel: 'main' }
      );

      const completedLlmTotal = swarmCtx.llmLedger.filter(c => c.status === 'COMPLETED').length;
      const fatalProviderFailure = Boolean(swarmCtx.providerFailure && completedLlmTotal === 0);
      const allTimedOut = finalizedLedger.length > 0 && finalizedLedger.every(c => c.needsRetry);
      const hitBudget =
        Boolean(swarmCtx.shadow.meta.budgetCapReached) ||
        finalizedLedger.some(c => c.terminalReason === 'BUDGET_EXHAUSTED');
      swarmCtx.hybridOrchestrating = false;
      if (isAborted()) {
        swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
      } else if (fatalProviderFailure) {
        swarmCtx.finishSwarm('FAILED', swarmCtx.providerFailure.title);
      } else if (allTimedOut || hitBudget) {
        swarmCtx.finishSwarm('INCOMPLETE', 'Stopped before finishing all checks.');
      } else {
        swarmCtx.finishSwarm('COMPLETED');
      }
    } catch (err) {
      swarmCtx.hybridOrchestrating = false;
      if (isAborted()) {
        swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
      } else {
        swarmCtx.finishSwarm('FAILED', safeStr(err?.message || 'Fast-hybrid swarm orchestration failed', 240));
      }
    }
  }

  return {
    SWARM_RUNTIME_DEFAULTS,
    buildSwarmPlanSnapshot,
    bridgeSwarmToRunRecord,

    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      subscribers.add(listener);
      return () => {
        subscribers.delete(listener);
      };
    },

    updateConfig({
      providerConfig: nextPrimary,
      apiKey: nextKey,
      verifierProviderConfig: nextVer,
      verifierApiKey: nextVerKey,
      doc: nextDoc,
    } = {}) {
      if (nextPrimary !== undefined) defaultProviderConfig = nextPrimary;
      if (nextKey !== undefined) {
        defaultApiKey = String(nextKey || '');
        addSecret(defaultApiKey);
      }
      if (nextVer !== undefined) defaultVerifierConfig = nextVer;
      if (nextVerKey !== undefined) {
        defaultVerifierApiKey = String(nextVerKey || '');
        addSecret(defaultVerifierApiKey);
      }
      if (nextDoc !== undefined) defaultDoc = nextDoc;
      return { ok: true };
    },

    async recoverInterruptedSwarms({ locks: lockArg = locks } = {}) {
      const s = await ensureStore();
      return s.recoverInterruptedSwarms({ locks: lockArg });
    },

    async startAuditSwarm({
      goal,
      productScope = ALLOWED_PRODUCTS,
      forumUrls = [],
      officialUrls = [],
      adHocQuestions = [],
      resolvedForumVersionsByUrl = {},
      snapshotInputs = {},
      budget = {},
      explicitConsent = false,
      autoScoutTechDocs = true,
      allowRepeatRuns = false,
      hookConfig = null,
      providerConfig: callPrimaryCfg = null,
      apiKey: callPrimaryKey = undefined,
      verifierModelOverride = '',
      verifierProviderConfig: callVerifierCfg = null,
      verifierApiKey: callVerifierKey = undefined,
      doc: callDoc = null,
      officialStore: callOfficialStore = null,
      forumStore: callForumStore = null,
      auditStore: callAuditStore = null,
      sourceStore: callSourceStore = null,
      workflowMode = runtimeOptions.workflowMode || 'zebra_audit',
      fastHybrid = false,
      captureTabScreenshot = false,
      liveTabCapture = null,
      onSwarmCreated = null,
      onRunUpdated = null,
      signal: callerSignal = null,
    } = {}) {
      if (explicitConsent !== true) {
        return {
          ok: false,
          errorCode: 'CONSENT_REQUIRED',
          error: 'Explicit public-data consent is required before starting a live Swarm audit.',
        };
      }
      const cleanGoal = String(goal || '').trim();
      if (!cleanGoal || cleanGoal.length > 1000) {
        return {
          ok: false,
          errorCode: 'INVALID_GOAL',
          error: 'Swarm goal must be 1..1000 characters.',
        };
      }

      let cfgPair;
      try {
        cfgPair = resolveVerifierConfigAndKey({
          providerConfig: callPrimaryCfg ?? defaultProviderConfig,
          apiKey: callPrimaryKey !== undefined ? callPrimaryKey : defaultApiKey,
          verifierProviderConfig: callVerifierCfg ?? defaultVerifierConfig,
          verifierApiKey: callVerifierKey !== undefined ? callVerifierKey : defaultVerifierApiKey,
          verifierModelOverride,
        });
      } catch (err) {
        return { ok: false, errorCode: 'INVALID_PROVIDER_CONFIG', error: err.message };
      }

      addSecret(cfgPair.primaryApiKey);
      addSecret(cfgPair.verifierApiKey);

      const hookRunner = createHookRunner({ config: hookConfig || {} });
      const normalizedAdHoc = normalizeAdHocQuestions(adHocQuestions);
      const scopeGate = hookRunner.fire('pre-run-scope', {
        consent: explicitConsent,
        goal: cleanGoal,
        adHocQuestions: normalizedAdHoc,
        stage: 'PLANNER',
        iteration: 0,
      });
      if (!scopeGate.ok) {
        return {
          ok: false,
          errorCode: 'SCOPE_BLOCKED',
          error: scopeGate.entry?.summary || 'Blocked by pre-run-scope hook.',
        };
      }

      const realStore = await ensureStore();
      const concurrency = cfgPair.primary.isExternalCloud ? 3 : 2;
      const skillCatalogSha256 = await computeSkillCatalogDigest();
      const maxTotalLlmCalls = Math.max(
        12,
        Math.min(480, Number(budget.maxModelCalls ?? budget.maxTotalLlmCalls) || SWARM_RUNTIME_DEFAULTS.maxTotalLlmCalls)
      );
      const maxCoordinatorTurns = Math.max(
        8,
        Math.min(96, Number(budget.maxCoordinatorTurns) || SWARM_RUNTIME_DEFAULTS.maxCoordinatorTurns)
      );
      const maxCases = Math.max(
        1,
        Math.min(100, Number(budget.maxCases) || Math.max(10, normalizedAdHoc.length || 10))
      );
      const waveBatchSize = Math.max(1, Math.min(15, Number(budget.waveBatchSize) || 12));
      const effectiveOverallTimeoutMs = resolveScaledSwarmTimeoutMs({
        maxCases,
        explicitTimeoutMs: runtimeOptions.overallSwarmTimeoutMs ?? budget.overallTimeoutMs ?? null,
        waveSize: waveBatchSize,
      });
      const plannedWaves = chunkCasesForWaves(
        Array.from({ length: maxCases }, (_, i) => i),
        waveBatchSize
      );
      const phaseReserve = Math.min(Math.floor(maxTotalLlmCalls * 0.5), Math.max(24, Math.ceil(maxTotalLlmCalls * 0.25)));

      const title = truncateWordBoundary(cleanGoal, 80);
      const generatedSwarmId = crypto.randomUUID();
      const linkedRunId = `swarm-run-${generatedSwarmId}`;
      const created = await realStore.createSwarm({
        swarmId: generatedSwarmId,
        title,
        goal: cleanGoal,
        linkedRunId,
        coordinatorModel: cfgPair.primary.model,
        providerPreset: cfgPair.primary.presetId,
        baseUrl: cfgPair.primary.baseUrl,
      });
      if (!created?.ok) return created;

      const swarmId = created.data.swarm_id;
      const anchorWithLink = { ...created.data, linked_run_id: linkedRunId };
      const resolvedWorkflowMode = VALID_WORKFLOW_MODES.includes(workflowMode) ? workflowMode : 'zebra_audit';
      const resolvedLiveTabCapture = liveTabCapture
        ? liveTabCapture
        : (captureTabScreenshot ? await captureOptionalTabScreenshot() : null);

      const swarmCtx = createSwarmContext({
        swarmId,
        realStore,
        anchor: anchorWithLink,
        title,
        workflowMode: resolvedWorkflowMode,
        fastHybrid: Boolean(fastHybrid && resolvedWorkflowMode === 'zebra_audit'),
        configSnapshot: cfgPair,
        budget: {
          maxTotalLlmCalls,
          maxCoordinatorTurns,
          phaseReserve,
          llmCallsUsed: 0,
          coordinatorLlmCalls: 0,
          followUpCallsUsed: 0,
        },
        runInputs: {
          forumUrls: cleanInputLines(forumUrls),
          officialUrls: cleanInputLines(officialUrls),
          adHocQuestions: normalizedAdHoc,
          resolvedForumVersionsByUrl,
          snapshotInputs,
          autoScoutTechDocs,
          productScope,
          maxCases,
          liveTabCapture: resolvedLiveTabCapture,
          activeDoc: callDoc || defaultDoc,
          activeOfficialStore: callOfficialStore || officialStore,
          activeForumStore: callForumStore || forumStore,
          activeAuditStore: callAuditStore || auditStore,
          activeSourceStore: callSourceStore || sourceStore,
          onRunUpdated,
        },
      });
      swarmContexts.set(swarmId, swarmCtx);

      // Register activeSwarmId synchronously BEFORE any async coordinator/scout work!
      if (typeof onSwarmCreated === 'function') {
        try {
          onSwarmCreated(swarmId);
        } catch {}
      }

      if (callerSignal) {
        if (callerSignal.aborted) {
          swarmCtx.finishSwarm('CANCELLED', 'Cancelled before start');
        } else {
          callerSignal.addEventListener(
            'abort',
            () => {
              swarmCtx.rootController.abort(new Error('Cancelled by caller'));
              swarmCtx.finishSwarm('CANCELLED', 'Cancelled by caller');
            },
            { once: true }
          );
        }
      }

      const qt = createQuotaPauseTracker({
        loadAnchors: async () => swarmCtx.shadow.meta.quotaPauseAnchors || {},
        saveAnchors: async anchors => {
          swarmCtx.shadow.meta.quotaPauseAnchors = structuredClone(anchors);
          await enqueueWrite(swarmCtx, () => realStore.setMeta(swarmId, 'quotaPauseAnchors', anchors));
        },
      });
      await qt.hydrate();
      swarmCtx.quotaTracker = qt;

      const wakeEngine =
        externalWakeEngine ||
        createWakeEngine({
          getState: () => ({
            members: swarmCtx.shadow.members,
            messages: swarmCtx.shadow.messages,
            channelRegistry: swarmCtx.shadow.channelRegistry,
            activeReviewPairs: swarmCtx.caseRuntimeState.activeReviewPairs,
            head_seq: swarmCtx.shadow.head_seq,
            plan: swarmCtx.shadow.plan,
          }),
          mutateState: mutator => applyStateMutation(swarmCtx, mutator),
          idleProbe: name => {
            const m = swarmCtx.shadow.members.find(x => x.name === name);
            return Boolean(m && !swarmCtx.memberControllers.has(name));
          },
          ringFunc: (memberName, batch) => dispatchRing(swarmCtx, memberName, batch),
          persistParkBlockedCounts: counts => {
            swarmCtx.shadow.meta.parkBlockedCounts = structuredClone(counts);
            return enqueueWrite(swarmCtx, () => realStore.setMeta(swarmId, 'parkBlockedCounts', counts));
          },
          loadParkBlockedCounts: async () => swarmCtx.shadow.meta.parkBlockedCounts || {},
          emitStallMessage: async ({ text }) => {
            await postSystemMessage(swarmCtx, 'monitor', text, { channel: 'main' });
          },
          quotaTracker: qt,
          localNodeId: 'browser-local',
          flushDelayMs: runtimeOptions.flushDelayMs ?? 10,
        });
      swarmCtx.wakeEngine = wakeEngine;
      await wakeEngine.hydrate?.();

      const monitor = createMonitorWatchdog({
        getSnapshot: async () => buildSnapshotFromShadow(swarmCtx),
        postMonitorAlert: async ({ text }) => {
          await postSystemMessage(swarmCtx, 'monitor', text, { channel: 'main' });
        },
        persistLastNonMonitorSeq: async seq => {
          await swarmCtx.store.setMeta(swarmId, 'lastNonMonitorSeq', seq);
        },
        intervalMs: monitorIntervalMs,
        onAlert: () => {
          wakeEngine.recordStallAlert?.();
        },
      });
      swarmCtx.monitor = monitor;

      const overallTimer = setTimeout(() => {
        if (!swarmCtx.completed && !swarmCtx.incomplete && !swarmCtx.failed && !swarmCtx.cancelled) {
          swarmCtx.rootController.abort(new Error('Swarm overall timeout reached'));
          swarmCtx.finishSwarm('FAILED', `Overall timeout (${effectiveOverallTimeoutMs}ms) reached`);
        }
      }, effectiveOverallTimeoutMs);

      try {
        await realStore.setMeta(swarmId, 'channelRegistry', swarmCtx.shadow.channelRegistry);
        await realStore.setMeta(swarmId, 'lastNonMonitorSeq', 0);
        await realStore.setMeta(swarmId, 'wavePlan', {
          maxCases,
          waveBatchSize,
          totalWaves: plannedWaves.length,
          overallTimeoutMs: effectiveOverallTimeoutMs,
        });

        // Bootstrap ONLY coordinator and monitor via spawnMemberDirect; all others flow via handleSwarmAdd!
        await spawnMemberDirect(swarmCtx, {
          name: 'coordinator',
          role: 'coordinator',
          model: cfgPair.primary.model,
          providerPreset: cfgPair.primary.presetId,
          baseUrl: cfgPair.primary.baseUrl,
          channels: ['*'],
        });
        await spawnMemberDirect(swarmCtx, {
          name: 'monitor',
          role: 'monitor',
          model: 'deterministic-watchdog',
          providerPreset: cfgPair.primary.presetId,
          baseUrl: '',
          channels: ['*'],
          briefText: 'Deterministic watchdog monitoring stalled running tasks at 0 LLM tokens when healthy.',
        });

        const initialPlan = buildInitialSemanticPlan(
          swarmId,
          title,
          cleanGoal,
          concurrency,
          maxTurnsPerWake,
          maxPeerRounds,
          { fastHybrid: swarmCtx.fastHybrid }
        );
        await swarmCtx.store.putPlan(swarmId, initialPlan);
        scheduleEmitSnapshot(swarmId, { immediate: true });

        monitor.start();

        if (swarmCtx.fastHybrid) {
          void runFastHybridOrchestration(swarmCtx, swarmCtx.rootController.signal);
        } else {
          // Trigger the real LLM @coordinator strictly through wakeEngine!
          wakeEngine.wakeMember('coordinator', { forceDirect: true, trigger: 'start' });
          void wakeEngine.flushNow?.();
        }

        async function persistTelemetryMeta() {
          const wakeStats = swarmCtx.wakeEngine?.getStats
            ? swarmCtx.wakeEngine.getStats()
            : emptyWakeStats();
          await swarmCtx.store.setMeta(swarmId, 'docsLintSummary', swarmCtx.docState.docsLintSummary);
          await swarmCtx.store.setMeta(swarmId, 'scoutErrors', swarmCtx.docState.scoutErrors);
          await swarmCtx.store.setMeta(swarmId, 'editionMismatches', swarmCtx.docState.editionMismatches);
          await swarmCtx.store.setMeta(swarmId, 'coordinatorLlmCalls', swarmCtx.budget.coordinatorLlmCalls);
          await swarmCtx.store.setMeta(swarmId, 'coordinatorCapReached', Boolean(swarmCtx.shadow.meta.coordinatorCapReached));
          if (swarmCtx.shadow.meta.coordinatorCapNote) {
            await swarmCtx.store.setMeta(swarmId, 'coordinatorCapNote', swarmCtx.shadow.meta.coordinatorCapNote);
          }
          await swarmCtx.store.setMeta(swarmId, 'isCrossModel', cfgPair.isCrossModel);
          await swarmCtx.store.setMeta(swarmId, 'liveSnapshotsCaptured', swarmCtx.liveSnapshotsCaptured);
          await swarmCtx.store.setMeta(swarmId, 'followUpCallsUsed', swarmCtx.budget.followUpCallsUsed);
          await swarmCtx.store.setMeta(swarmId, 'wakeStats', wakeStats);
          await swarmCtx.store.setMeta(swarmId, 'runtimeErrors', swarmCtx.runtimeErrors);
          await swarmCtx.store.setMeta(
            swarmId,
            'executionSpans',
            Array.isArray(swarmCtx.executionSpans) ? structuredClone(swarmCtx.executionSpans) : []
          );
          await swarmCtx.store.setMeta(
            swarmId,
            'skippedCases',
            Array.isArray(swarmCtx.docState.skippedCases)
              ? structuredClone(swarmCtx.docState.skippedCases)
              : []
          );
          await swarmCtx.writeQueue;
        }

        const outcome = await swarmCtx.terminalPromise;
        clearTimeout(overallTimer);
        monitor.stop();
        monitor.dispose();

        if (outcome.status === 'CANCELLED') {
          await swarmCtx.store.setSwarmStatus(swarmId, 'cancelled');
          await persistTelemetryMeta();
          scheduleEmitSnapshot(swarmId, { immediate: true });
          return {
            ok: false,
            errorCode: 'CANCELLED',
            error: scrub(outcome.error || 'Swarm cancelled by user.'),
          };
        }

        if (outcome.status === 'FAILED' && !swarmCtx.providerFailure) {
          for (const m of swarmCtx.shadow.members || []) {
            m.current_tool = null;
            if (m.phase !== 'KILLED') m.wake_mode = 'mentions';
            await swarmCtx.store.putMember(swarmId, m);
          }
          if (swarmCtx.shadow.plan) {
            for (const t of swarmCtx.shadow.plan.tasks || []) {
              if (t?.status === 'running' || t?.status === 'working' || t?.status === 'in_progress') {
                t.status = 'stopped';
              }
            }
            swarmCtx.shadow.plan.status = 'failed';
            await swarmCtx.store.putPlan(swarmId, swarmCtx.shadow.plan);
          }
          await swarmCtx.store.setSwarmStatus(swarmId, 'failed');
          await persistTelemetryMeta();
          scheduleEmitSnapshot(swarmId, { immediate: true });
          return {
            ok: false,
            errorCode: 'SWARM_RUNTIME_ERROR',
            error: scrub(outcome.error || 'Swarm failed.'),
          };
        }

        // Finalize any cases not yet adjudicated
        const capFallbackReason = swarmCtx.shadow.meta.budgetStopReason
          || (swarmCtx.shadow.meta.coordinatorCapReached ? 'COORDINATOR_TURN_CAP' : null);
        for (const c of swarmCtx.docState.batch) {
          if (!swarmCtx.caseRuntimeState.finalCaseEntries.has(c.id)) {
            await finalizeCaseAdjudication(
              swarmCtx,
              c.id,
              capFallbackReason ? { terminalReason: capFallbackReason } : {}
            );
          }
        }
        const finalizedLedger = swarmCtx.docState.batch
          .map(c => swarmCtx.caseRuntimeState.finalCaseEntries.get(c.id))
          .filter(Boolean);

        const finalPatterns =
          swarmCtx.caseRuntimeState.finalPatterns ||
          synthesizeCrossCasePatterns(finalizedLedger, [], { groupByRootCauseKey: true });

        const writerReport = swarmCtx.caseRuntimeState.writerReport || {
          synthesizedBy: 'SWARM_WRITER_LLM',
          executiveSummary: buildGroundedExecutiveSummary({
            patterns: finalPatterns,
            caseLedger: finalizedLedger,
            primaryModel: cfgPair.primary.model,
            verifierModel: cfgPair.verifier.model,
            isCrossModel: cfgPair.isCrossModel,
            verifiedDraftCount: swarmCtx.caseRuntimeState.verifiedDraftCount,
            quarantinedCount: swarmCtx.caseRuntimeState.quarantinedDrafts.length,
          }),
          technicalVerificationMeta: buildTechnicalVerificationMeta({
            primaryModel: cfgPair.primary.model,
            verifierModel: cfgPair.verifier.model,
            isCrossModel: cfgPair.isCrossModel,
          }),
          verifiedDraftCount: swarmCtx.caseRuntimeState.verifiedDraftCount,
          quarantinedDrafts: [...swarmCtx.caseRuntimeState.quarantinedDrafts],
          generatedAt: new Date().toISOString(),
        };

        const runEndedFailed =
          outcome.status === 'FAILED' ||
          Boolean(swarmCtx.failed) ||
          Boolean(
            swarmCtx.providerFailure &&
            swarmCtx.llmLedger.filter(c => c.status === 'COMPLETED').length === 0
          );
        const runEndedCancelled = outcome.status === 'CANCELLED' || Boolean(swarmCtx.cancelled);
        const runEndedIncomplete =
          !runEndedFailed &&
          !runEndedCancelled &&
          (outcome.status === 'INCOMPLETE' ||
            Boolean(swarmCtx.shadow.meta.budgetCapReached) ||
            (finalizedLedger.length > 0 && finalizedLedger.every(c => c.needsRetry)));
        const terminalSwarmStatus = runEndedFailed
          ? 'failed'
          : runEndedCancelled
          ? 'cancelled'
          : runEndedIncomplete
          ? 'incomplete'
          : 'completed';
        const terminalRunStatus = runEndedFailed
          ? 'FAILED'
          : runEndedCancelled
          ? 'CANCELLED'
          : runEndedIncomplete
          ? 'STOPPED_BUDGET_REACHED'
          : 'COMPLETED_PENDING_HUMAN_REVIEW';

        // Ensure zero orphaned working members or running plan tasks survive into persisted snapshot
        for (const m of swarmCtx.shadow.members || []) {
          m.current_tool = null;
          if (m.phase !== 'KILLED') {
            m.wake_mode = 'mentions';
            if (runEndedFailed && swarmCtx.providerFailure && !m.stopped_reason && !isAutomatedCheckMember(m)) {
              m.stopped_reason = swarmCtx.providerFailure.kind;
            }
          }
          await swarmCtx.store.putMember(swarmId, m);
        }
        if (swarmCtx.shadow.plan) {
          for (const t of swarmCtx.shadow.plan.tasks || []) {
            if (t?.status === 'running' || t?.status === 'working' || t?.status === 'in_progress') {
              t.status = terminalSwarmStatus === 'completed' ? 'done' : 'stopped';
            }
          }
          swarmCtx.shadow.plan.status =
            runEndedFailed ? 'failed' : runEndedIncomplete || runEndedCancelled ? 'stopped' : 'completed';
          swarmCtx.shadow.plan.threads = buildPlanThreadsFromTasks(
            getThreadDefsForSwarm(swarmCtx).map(d => ({ ...d })),
            swarmCtx.shadow.plan.tasks
          );
          swarmCtx.shadow.plan.updated_at = new Date().toISOString();
          await swarmCtx.store.putPlan(swarmId, swarmCtx.shadow.plan);
        }
        await swarmCtx.store.setSwarmStatus(swarmId, terminalSwarmStatus);
        if (swarmCtx.providerFailure) {
          await swarmCtx.store.setMeta(swarmId, 'providerFailure', swarmCtx.providerFailure);
        }
        await swarmCtx.store.setMeta(swarmId, 'docsLintSummary', swarmCtx.docState.docsLintSummary);
        await swarmCtx.store.setMeta(swarmId, 'scoutErrors', swarmCtx.docState.scoutErrors);
        await swarmCtx.store.setMeta(swarmId, 'editionMismatches', swarmCtx.docState.editionMismatches);
        await swarmCtx.store.setMeta(swarmId, 'coordinatorLlmCalls', swarmCtx.budget.coordinatorLlmCalls);
        const persistedSpans = Array.isArray(swarmCtx.executionSpans)
          ? structuredClone(swarmCtx.executionSpans)
          : [];
        const persistedSkipped = Array.isArray(swarmCtx.docState.skippedCases)
          ? structuredClone(swarmCtx.docState.skippedCases)
          : [];
        await swarmCtx.store.setMeta(swarmId, 'executionSpans', persistedSpans);
        await swarmCtx.store.setMeta(swarmId, 'skippedCases', persistedSkipped);
        await swarmCtx.store.setMeta(swarmId, 'runtimeErrors', swarmCtx.runtimeErrors);
        await swarmCtx.store.setMeta(
          swarmId,
          'wakeStats',
          swarmCtx.wakeEngine?.getStats ? swarmCtx.wakeEngine.getStats() : emptyWakeStats()
        );
        await swarmCtx.store.setMeta(swarmId, 'isCrossModel', cfgPair.isCrossModel);
        await swarmCtx.store.setMeta(swarmId, 'bridgeState', {
          caseLedger: finalizedLedger,
          patterns: finalPatterns,
          writerReport,
          batch: swarmCtx.docState.batch,
          skippedCases: persistedSkipped,
          executionSpans: persistedSpans,
          llmLedger: swarmCtx.llmLedger,
          verifiedByCrossModel: cfgPair.isCrossModel,
          providerSnapshot: cfgPair.primary,
        });
        await swarmCtx.writeQueue;

        const finalSnap = await emitSnapshotNow(swarmCtx);
        const runRecord = bridgeSwarmToRunRecord(
          finalSnap,
          {
            runId: linkedRunId,
            goal: cleanGoal,
            productScope,
            allowRepeatRuns,
            autoScoutTechDocs,
            hookConfig: hookRunner.serialize().hookConfig,
            hookLedger: hookRunner.serialize().hookLedger,
            hookStats: hookRunner.serialize().hookStats,
            providerSnapshot: cfgPair.primary,
            skillCatalogVersion: DOMAIN_SKILL_CATALOG_VERSION,
            skillCatalogSha256,
            inputs: {
              forumUrls: swarmCtx.runInputs.forumUrls,
              officialUrls: swarmCtx.runInputs.officialUrls,
              adHocQuestions: normalizedAdHoc,
              resolvedForumVersionsByUrl,
            },
            status: terminalRunStatus,
            providerFailure: swarmCtx.providerFailure || null,
            ...(swarmCtx.docState.quarantinedDocs?.length > 0
              ? {
                  scoutSummary: {
                    quarantinedDocs: structuredClone(swarmCtx.docState.quarantinedDocs),
                  },
                }
              : {}),
            caseLedger: finalizedLedger,
            patterns: finalPatterns,
            executiveSummary: writerReport.executiveSummary,
            writerReport,
            batch: swarmCtx.docState.batch,
            skippedCases: persistedSkipped,
            executionSpans: persistedSpans,
            llmLedger: swarmCtx.llmLedger,
            verifiedByCrossModel: cfgPair.isCrossModel,
            coordinatorLlmCalls: swarmCtx.budget.coordinatorLlmCalls,
            liveSnapshotsCaptured: swarmCtx.liveSnapshotsCaptured,
          },
          { bundleAvailable: Boolean(finalSnap) }
        );

        return { ok: true, data: { swarmId, runRecord, snapshot: finalSnap } };
      } catch (err) {
        clearTimeout(overallTimer);
        monitor.dispose();
        swarmCtx.finishSwarm('FAILED', err?.message);
        return {
          ok: false,
          errorCode: swarmCtx.rootController.signal.aborted ? 'CANCELLED' : 'SWARM_RUNTIME_ERROR',
          error: scrub(String(err?.message || 'Swarm execution failed')),
        };
      } finally {
        try {
          const wakeStats = swarmCtx.wakeEngine?.getStats
            ? swarmCtx.wakeEngine.getStats()
            : emptyWakeStats();
          await swarmCtx.store.setMeta(swarmId, 'docsLintSummary', swarmCtx.docState.docsLintSummary);
          await swarmCtx.store.setMeta(swarmId, 'scoutErrors', swarmCtx.docState.scoutErrors);
          await swarmCtx.store.setMeta(swarmId, 'editionMismatches', swarmCtx.docState.editionMismatches);
          await swarmCtx.store.setMeta(swarmId, 'coordinatorLlmCalls', swarmCtx.budget.coordinatorLlmCalls);
          await swarmCtx.store.setMeta(swarmId, 'coordinatorCapReached', Boolean(swarmCtx.shadow.meta.coordinatorCapReached));
          if (swarmCtx.shadow.meta.coordinatorCapNote) {
            await swarmCtx.store.setMeta(swarmId, 'coordinatorCapNote', swarmCtx.shadow.meta.coordinatorCapNote);
          }
          await swarmCtx.store.setMeta(swarmId, 'isCrossModel', cfgPair.isCrossModel);
          await swarmCtx.store.setMeta(swarmId, 'liveSnapshotsCaptured', swarmCtx.liveSnapshotsCaptured);
          await swarmCtx.store.setMeta(swarmId, 'followUpCallsUsed', swarmCtx.budget.followUpCallsUsed);
          await swarmCtx.store.setMeta(swarmId, 'wakeStats', wakeStats);
          await swarmCtx.store.setMeta(swarmId, 'runtimeErrors', swarmCtx.runtimeErrors);
          await swarmCtx.store.setMeta(
            swarmId,
            'executionSpans',
            Array.isArray(swarmCtx.executionSpans) ? structuredClone(swarmCtx.executionSpans) : []
          );
          await swarmCtx.store.setMeta(
            swarmId,
            'skippedCases',
            Array.isArray(swarmCtx.docState.skippedCases)
              ? structuredClone(swarmCtx.docState.skippedCases)
              : []
          );
          await swarmCtx.writeQueue;
        } catch {}
      }
    },

    async sendUserMessage({ swarmId, text, channel = 'main' }) {
      const cleaned = scrub(String(text || '').trim());
      if (!cleaned) {
        return { ok: false, errorCode: 'EMPTY_MESSAGE', error: 'Message text is required.' };
      }
      const swarmCtx = swarmContexts.get(swarmId);
      if (swarmCtx) {
        if (swarmCtx.completed || swarmCtx.incomplete) {
          ensureInteractiveController(swarmCtx);
        }
        const res = await postSystemMessage(swarmCtx, 'user', cleaned, { channel });
        if (res?.ok) {
          swarmCtx.pendingSteeringSeqs.add(res.data.message.seq);
          if (swarmCtx.wakeEngine && !swarmCtx.cancelled && !swarmCtx.failed) {
            swarmCtx.wakeEngine.wakeMember('coordinator', {
              forceDirect: true,
              trigger: 'user_steer',
            });
            void swarmCtx.wakeEngine.flushNow?.();
          }
          if (swarmCtx.onRunUpdated) {
            await swarmCtx.onRunUpdated({
              swarmId,
              headSeq: res.data.message.seq,
              wakeStats: swarmCtx.wakeEngine?.getStats?.() || emptyWakeStats(),
            });
          }
        }
        return res;
      }
      const s = await ensureStore();
      return s.appendMessage(
        swarmId,
        {
          agent: 'user',
          text: cleaned,
          channel,
          time: formatLocalTimestamp(),
          request_id: crypto.randomUUID(),
        },
        { rateLimiter: createRateLimiter({}) }
      );
    },

    async sendDirectMessage({ swarmId, memberName, text }) {
      const cleaned = scrub(String(text || '').trim());
      if (!cleaned) {
        return { ok: false, errorCode: 'EMPTY_DM', error: 'Direct message text is required.' };
      }
      const swarmCtx = swarmContexts.get(swarmId);
      if (swarmCtx) {
        if (swarmCtx.completed || swarmCtx.incomplete) {
          ensureInteractiveController(swarmCtx);
        }
        await swarmCtx.store.appendTranscriptTurn(swarmId, `${memberName}::dm`, {
          role: 'user_dm',
          private: true,
          content: cleaned,
          time: formatLocalTimestamp(),
        });
        const anchor = swarmCtx.quotaTracker?.getAnchor?.(memberName) || null;
        if (anchor && swarmCtx.quotaTracker.canResume(memberName, { trigger: 'user_dm' })) {
          await swarmCtx.quotaTracker.clearPause(memberName);
        }
        if (swarmCtx.wakeEngine) {
          const dmList = swarmCtx.pendingDmTexts.get(memberName) || [];
          dmList.push(cleaned);
          swarmCtx.pendingDmTexts.set(memberName, dmList);
          const wRes = swarmCtx.wakeEngine.wakeMember(memberName, {
            forceDirect: true,
            clearQuota: Boolean(anchor),
            trigger: 'user_dm',
            resumeSeq: anchor?.pausedAtSeq ?? null,
          });
          if (wRes && !wRes.ok) {
            dmList.pop();
            return wRes;
          }
          void swarmCtx.wakeEngine.flushNow?.();
        }
        return { ok: true, data: { swarmId, memberName, resumeSeq: anchor?.pausedAtSeq ?? null } };
      }

      const s = await ensureStore();
      await s.appendTranscriptTurn(swarmId, `${memberName}::dm`, {
        role: 'user_dm',
        private: true,
        content: cleaned,
        time: formatLocalTimestamp(),
      });
      return { ok: true, data: { swarmId, memberName, resumeSeq: null } };
    },

    async switchMemberModel({
      swarmId,
      name,
      model,
      providerPreset,
      baseUrl,
      apiKeyForNewPreset = '',
    }) {
      addSecret(apiKeyForNewPreset);
      const swarmCtx = swarmContexts.get(swarmId);
      if (swarmCtx) {
        const isVer = isVerifierName(name);
        const toolCtx = buildToolContext(swarmCtx, 'coordinator');
        if (isVer && !apiKeyForNewPreset) {
          const targetOrigin = baseUrl ? new URL(baseUrl).origin : new URL(swarmCtx.configSnapshot.verifier.baseUrl).origin;
          const verOrigin = new URL(swarmCtx.configSnapshot.verifier.baseUrl).origin;
          toolCtx.apiKey = targetOrigin === verOrigin ? swarmCtx.configSnapshot.verifierApiKey : '';
          toolCtx.providerBaseUrl = swarmCtx.configSnapshot.verifier.baseUrl;
        }
        const res = await executeSwarmTool(toolCtx, 'swarm', {
          action: 'model',
          name,
          model,
          providerPreset,
          baseUrl,
          apiKeyForNewPreset,
        });
        if (!res?.ok) return res;
        const anchor = swarmCtx.quotaTracker?.getAnchor?.(name) || null;
        if (
          anchor &&
          swarmCtx.quotaTracker.canResume(name, {
            trigger: 'model_switch',
            newModel: model,
            newBaseUrl: baseUrl,
          })
        ) {
          await swarmCtx.quotaTracker.clearPause(name);
          swarmCtx.wakeEngine?.wakeMember?.(name, {
            forceDirect: true,
            clearQuota: true,
            trigger: 'model_switch',
            resumeSeq: anchor.pausedAtSeq ?? null,
          });
        }
        scheduleEmitSnapshot(swarmId, { immediate: true });
        return res;
      }

      const s = await ensureStore();
      const toolCtx = {
        store: s,
        swarmId,
        caller: 'coordinator',
        apiKey: apiKeyForNewPreset || defaultApiKey,
        providerBaseUrl: defaultProviderConfig?.baseUrl || '',
        sharedDataBoundaryRule: SHARED_DATA_BOUNDARY_RULE,
        urlValidators: buildUrlValidators(),
        isPermittedEndpoint: isPermittedEndpointUrl,
        allowedPresets: Object.keys(PROVIDER_PRESETS),
      };
      return executeSwarmTool(toolCtx, 'swarm', {
        action: 'model',
        name,
        model,
        providerPreset,
        baseUrl,
        apiKeyForNewPreset,
      });
    },

    pauseSwarm(swarmId) {
      pausedSwarms.add(swarmId);
      const swarmCtx = swarmContexts.get(swarmId);
      const abortedMembers = [];
      if (swarmCtx) {
        swarmCtx.userPaused = true;
        swarmCtx.monitor?.stop?.();
        swarmCtx.wakeEngine?.pauseDispatch?.();

        const pauseErr = Object.assign(new Error('Swarm paused by user'), {
          name: 'AbortError',
          code: 'USER_PAUSED',
        });
        for (const [name, ctl] of swarmCtx.memberControllers.entries()) {
          abortedMembers.push(name);
          swarmCtx.pausedInterruptedMembers.add(name);
          try {
            ctl.abort(pauseErr);
          } catch {}
        }
        swarmCtx.memberControllers.clear();

        applyStateMutation(swarmCtx, draft => {
          if (draft.anchor && !swarmCtx.completed && !swarmCtx.incomplete && !swarmCtx.cancelled && !swarmCtx.failed) {
            draft.anchor.status = 'PAUSED';
          }
          draft.meta.pausedByUser = true;
          draft.meta.pausedAt = new Date().toISOString();
          for (const m of draft.members || []) {
            if (!m || m.phase === 'KILLED' || m.paused_for_quota) continue;
            if (abortedMembers.includes(m.name) || m.wake_mode === 'working') {
              m.stopped_reason = 'USER_PAUSED';
              m.wake_mode = 'mentions';
            }
          }
        });
        void enqueueWrite(swarmCtx, async () => {
          try {
            await swarmCtx.realStore.setSwarmStatus(swarmId, 'paused');
            await swarmCtx.realStore.setMeta(swarmId, 'pausedByUser', true);
          } catch {}
        });
        scheduleEmitSnapshot(swarmId, { immediate: true });
      }
      return { ok: true, data: { swarmId, paused: true, abortedMembers } };
    },

    resumeSwarm(swarmId) {
      pausedSwarms.delete(swarmId);
      const swarmCtx = swarmContexts.get(swarmId);
      if (swarmCtx) {
        swarmCtx.userPaused = false;
        const interrupted = [...(swarmCtx.pausedInterruptedMembers || [])];
        swarmCtx.pausedInterruptedMembers?.clear?.();
        applyStateMutation(swarmCtx, draft => {
          if (draft.anchor && !swarmCtx.completed && !swarmCtx.incomplete && !swarmCtx.cancelled && !swarmCtx.failed) {
            draft.anchor.status = 'RUNNING';
          }
          draft.meta.pausedByUser = false;
          for (const m of draft.members || []) {
            if (m && m.stopped_reason === 'USER_PAUSED') {
              m.stopped_reason = null;
            }
          }
        });
        void enqueueWrite(swarmCtx, async () => {
          try {
            if (!swarmCtx.completed && !swarmCtx.incomplete && !swarmCtx.cancelled && !swarmCtx.failed) {
              await swarmCtx.realStore.setSwarmStatus(swarmId, 'running');
            }
            await swarmCtx.realStore.setMeta(swarmId, 'pausedByUser', false);
          } catch {}
        });
        swarmCtx.wakeEngine?.resumeDispatch?.();
        if (typeof swarmCtx.hybridPauseResolve === 'function') {
          try {
            swarmCtx.hybridPauseResolve();
          } catch {}
          swarmCtx.hybridPauseResolve = null;
        }
        for (const memberName of interrupted) {
          swarmCtx.wakeEngine?.wakeMember?.(memberName, {
            forceDirect: true,
            clearQuota: false,
            trigger: 'user_resume',
          });
        }
        if (swarmCtx.monitor && !swarmCtx.completed && !swarmCtx.incomplete) swarmCtx.monitor.start();
        for (const runNext of [...(swarmCtx.drainLaneRunners || [])]) {
          try {
            runNext();
          } catch {}
        }
        void swarmCtx.wakeEngine?.flushNow?.();
        scheduleEmitSnapshot(swarmId, { immediate: true });
      }
      return { ok: true, data: { swarmId, paused: false } };
    },

    cancelSwarm(swarmId) {
      pausedSwarms.add(swarmId);
      const swarmCtx = swarmContexts.get(swarmId);
      if (swarmCtx) {
        if (swarmCtx.followUpTimer !== null) {
          clearTimeout(swarmCtx.followUpTimer);
          swarmCtx.followUpTimer = null;
        }
        swarmCtx.inFollowUpMode = false;
        swarmCtx.monitor?.dispose?.();
        for (const ctl of swarmCtx.memberControllers.values()) {
          ctl.abort(new Error('Swarm cancelled by user'));
        }
        swarmCtx.memberControllers.clear();
        swarmCtx.rootController?.abort(new Error('Swarm cancelled by user'));
        if (typeof swarmCtx.hybridPauseResolve === 'function') {
          try {
            swarmCtx.hybridPauseResolve();
          } catch {}
          swarmCtx.hybridPauseResolve = null;
        }
        swarmCtx.finishSwarm('CANCELLED', 'Cancelled by user');
        scheduleEmitSnapshot(swarmId, { immediate: true });
      }
      return { ok: true, data: { swarmId, cancelled: true } };
    },

    async pauseMember(swarmId, name, reason = 'USER_PAUSED') {
      const swarmCtx = swarmContexts.get(swarmId);
      if (swarmCtx) {
        swarmCtx.wakeEngine?.pauseMember(name, reason);
        await swarmCtx.store.updateMember(swarmId, name, m => ({
          ...m,
          stopped_reason: reason,
          wake_mode: 'mentions',
        }));
        scheduleEmitSnapshot(swarmId, { immediate: true });
        return { ok: true, data: { swarmId, name, stopped_reason: reason } };
      }
      const s = await ensureStore();
      await s.updateMember(swarmId, name, m => ({
        ...m,
        stopped_reason: reason,
        wake_mode: 'mentions',
      }));
      return { ok: true, data: { swarmId, name, stopped_reason: reason } };
    },

    async wakeMember(
      swarmId,
      name,
      { clearQuota = false, trigger = 'manual', forceDirect = false } = {}
    ) {
      const swarmCtx = swarmContexts.get(swarmId);
      if (swarmCtx) {
        const member = swarmCtx.shadow.members.find(m => m.name === name);
        if (!member) {
          return { ok: false, errorCode: 'UNKNOWN_MEMBER', error: `Unknown member "${name}".` };
        }
        if (member.paused_for_quota && !clearQuota) {
          return {
            ok: false,
            errorCode: 'QUOTA_PAUSE_ACTIVE',
            error: `Member "${name}" is quota-paused; resume requires explicit Retry, user_dm, or model_switch.`,
          };
        }
        const anchor = swarmCtx.quotaTracker?.getAnchor?.(name) || null;
        if (clearQuota && anchor && swarmCtx.quotaTracker?.clearPause) {
          await swarmCtx.quotaTracker.clearPause(name);
        }
        const res = swarmCtx.wakeEngine?.wakeMember(name, {
          clearQuota: Boolean(clearQuota),
          forceDirect: Boolean(forceDirect || clearQuota),
          trigger,
          resumeSeq: clearQuota ? (anchor?.pausedAtSeq ?? null) : null,
        });
        if (res && !res.ok) return res;
        await swarmCtx.store.updateMember(swarmId, name, m => ({
          ...m,
          stopped_reason: clearQuota ? null : (m.paused_for_quota ? m.stopped_reason : null),
          paused_for_quota: clearQuota ? false : Boolean(m.paused_for_quota),
          wake_mode: 'mentions',
        }));
        if (clearQuota && !swarmCtx.userPaused && !pausedSwarms.has(swarmId)) {
          void swarmCtx.wakeEngine?.flushNow?.();
        }
        scheduleEmitSnapshot(swarmId, { immediate: true });
        return { ok: true, data: { swarmId, name, awake: true, clearedQuota: Boolean(clearQuota) } };
      }
      const s = await ensureStore();
      const snap = await s.getSnapshot?.(swarmId);
      const existing = snap?.members?.find(m => m.name === name);
      if (existing?.paused_for_quota && !clearQuota) {
        return {
          ok: false,
          errorCode: 'QUOTA_PAUSE_ACTIVE',
          error: `Member "${name}" is quota-paused; resume requires explicit Retry, user_dm, or model_switch.`,
        };
      }
      await s.updateMember(swarmId, name, m => ({
        ...m,
        stopped_reason: clearQuota ? null : (m.paused_for_quota ? m.stopped_reason : null),
        paused_for_quota: clearQuota ? false : Boolean(m.paused_for_quota),
        wake_mode: 'mentions',
      }));
      return { ok: true, data: { swarmId, name, awake: true, clearedQuota: Boolean(clearQuota) } };
    },

    async killMember(swarmId, name, reason = 'USER_KILLED') {
      const swarmCtx = swarmContexts.get(swarmId);
      if (swarmCtx) {
        const ctl = swarmCtx.memberControllers.get(name);
        if (ctl) {
          ctl.abort(new Error(`Member ${name} killed`));
          swarmCtx.memberControllers.delete(name);
        }
        const toolCtx = buildToolContext(swarmCtx, 'coordinator');
        const res = await executeSwarmTool(toolCtx, 'swarm', {
          action: 'kill',
          name,
          reason,
        });
        if (res?.ok) {
          // Consistent stopped_reason: null matching handleSwarmKill!
          await swarmCtx.store.updateMember(swarmId, name, m => ({
            ...m,
            phase: 'KILLED',
            stopped_reason: null,
            paused_for_quota: false,
          }));
          await swarmCtx.store.deleteScratchpad(swarmId, name);
          swarmCtx.wakeEngine?.dropPendingRing?.(name);
          scheduleEmitSnapshot(swarmId, { immediate: true });
        }
        return res;
      }

      const s = await ensureStore();
      const toolCtx = {
        store: s,
        swarmId,
        caller: 'coordinator',
        apiKey: defaultApiKey,
        providerBaseUrl: defaultProviderConfig?.baseUrl || '',
        sharedDataBoundaryRule: SHARED_DATA_BOUNDARY_RULE,
        urlValidators: buildUrlValidators(),
        isPermittedEndpoint: isPermittedEndpointUrl,
        allowedPresets: Object.keys(PROVIDER_PRESETS),
      };
      return executeSwarmTool(toolCtx, 'swarm', {
        action: 'kill',
        name,
        reason,
      });
    },

    async renameSwarm(swarmId, title) {
      const cleanTitle = String(title || '').trim();
      if (!cleanTitle) {
        return { ok: false, errorCode: 'INVALID_TITLE', error: 'Swarm title is required.' };
      }
      const swarmCtx = swarmContexts.get(swarmId);
      const toolCtx = swarmCtx
        ? buildToolContext(swarmCtx, 'coordinator')
        : {
            store: await ensureStore(),
            swarmId,
            caller: 'coordinator',
            sharedDataBoundaryRule: SHARED_DATA_BOUNDARY_RULE,
            urlValidators: buildUrlValidators(),
            isPermittedEndpoint: isPermittedEndpointUrl,
            allowedPresets: Object.keys(PROVIDER_PRESETS),
          };
      const res = await executeSwarmTool(toolCtx, 'swarm', { action: 'title', title: cleanTitle });
      if (res?.ok && swarmCtx) scheduleEmitSnapshot(swarmId, { immediate: true });
      return res;
    },

    async addWorkers(swarmId, workerArgs = {}) {
      const swarmCtx = swarmContexts.get(swarmId);
      const toolCtx = swarmCtx
        ? { ...buildToolContext(swarmCtx, 'coordinator'), isExplicitUserFork: true }
        : {
            store: await ensureStore(),
            swarmId,
            caller: 'coordinator',
            isExplicitUserFork: true,
            apiKey: defaultApiKey,
            providerBaseUrl: defaultProviderConfig?.baseUrl || '',
            sharedDataBoundaryRule: SHARED_DATA_BOUNDARY_RULE,
            urlValidators: buildUrlValidators(),
            isPermittedEndpoint: isPermittedEndpointUrl,
            allowedPresets: Object.keys(PROVIDER_PRESETS),
          };
      const res = await executeSwarmTool(toolCtx, 'swarm', {
        action: 'add',
        ...workerArgs,
        userFork: true,
      });
      if (res?.ok && swarmCtx) scheduleEmitSnapshot(swarmId, { immediate: true });
      return res;
    },

    async manageChannel(swarmId, channelArgs = {}) {
      const swarmCtx = swarmContexts.get(swarmId);
      const toolCtx = swarmCtx
        ? buildToolContext(swarmCtx, 'coordinator')
        : {
            store: await ensureStore(),
            swarmId,
            caller: 'coordinator',
            sharedDataBoundaryRule: SHARED_DATA_BOUNDARY_RULE,
            urlValidators: buildUrlValidators(),
            isPermittedEndpoint: isPermittedEndpointUrl,
            allowedPresets: Object.keys(PROVIDER_PRESETS),
          };
      const res = await executeSwarmTool(toolCtx, 'swarm', {
        action: 'channel',
        ...channelArgs,
      });
      if (res?.ok && swarmCtx) scheduleEmitSnapshot(swarmId, { immediate: true });
      return res;
    },

    async forkSwarmFromCheckpoint(swarmId, seq, options = {}) {
      const s = await ensureStore();
      const swarmCtx = swarmContexts.get(swarmId);
      const srcSnap = swarmCtx ? buildSnapshotFromShadow(swarmCtx) : await s.getSnapshot(swarmId);
      if (!srcSnap) {
        return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
      }
      const forked = forkSwarmSnapshotFromCheckpoint(srcSnap, seq, options);
      if (!forked.ok) return forked;
      const fsSnap = forked.data.snapshot;
      const writeRes = await s.importSwarmDirect({
        swarmRow: {
          ...fsSnap.anchor,
          title: fsSnap.title,
          goal: fsSnap.goal,
          status: 'paused',
          head_seq: fsSnap.head_seq,
          read_only: false,
          created_at: fsSnap.created_at,
          updated_at: fsSnap.updated_at,
        },
        messages: fsSnap.messages,
        members: fsSnap.members,
        plan: fsSnap.plan,
        metaRows: [
          { swarm_id: fsSnap.swarm_id, key: 'channelRegistry', value: fsSnap.meta.channelRegistry },
          { swarm_id: fsSnap.swarm_id, key: 'forkedFrom', value: fsSnap.meta.forkedFrom },
          { swarm_id: fsSnap.swarm_id, key: 'viewSummary', value: fsSnap.meta.viewSummary },
          { swarm_id: fsSnap.swarm_id, key: 'pausedByUser', value: true },
          { swarm_id: fsSnap.swarm_id, key: 'lastNonMonitorSeq', value: fsSnap.head_seq },
          { swarm_id: fsSnap.swarm_id, key: 'executionSpans', value: fsSnap.meta.executionSpans || [] },
        ],
      });
      if (!writeRes?.ok) return writeRes;
      return { ok: true, data: { swarmId: fsSnap.swarm_id, forkedFrom: forked.data.forkedFrom, snapshot: fsSnap } };
    },

    captureVisibleTabEvidence: (opts = {}) => captureOptionalTabScreenshot(opts),

    dispose() {
      disposed = true;
      for (const swarmCtx of swarmContexts.values()) {
        if (swarmCtx.snapshotTimer !== null) clearTimeout(swarmCtx.snapshotTimer);
        if (swarmCtx.followUpTimer !== null) clearTimeout(swarmCtx.followUpTimer);
        swarmCtx.monitor?.dispose?.();
        swarmCtx.wakeEngine?.dispose?.();
        for (const ctl of swarmCtx.memberControllers.values()) {
          ctl.abort(new Error('Swarm runtime disposed'));
        }
        swarmCtx.memberControllers.clear();
        swarmCtx.rootController?.abort(new Error('Swarm runtime disposed'));
      }
      swarmContexts.clear();
      subscribers.clear();
      runtimeSecrets.clear();
      defaultApiKey = '';
      defaultVerifierApiKey = '';
      if (ownsStore && ownStore) {
        try {
          ownStore.close?.();
        } catch {}
        ownStore = null;
      }
    },
  };
}

export function getOrCreateSharedSwarmRuntime(options = {}) {
  const scopeKey = typeof options.scopeKey === 'string' && options.scopeKey.trim()
    ? options.scopeKey.trim()
    : 'browser-default';
  if (SHARED_RUNTIME_REGISTRY.has(scopeKey)) {
    const existing = SHARED_RUNTIME_REGISTRY.get(scopeKey);
    if (
      options.providerConfig !== undefined ||
      options.apiKey !== undefined ||
      options.verifierProviderConfig !== undefined ||
      options.verifierApiKey !== undefined ||
      options.doc !== undefined
    ) {
      existing.updateConfig(options);
    }
    return existing;
  }
  const rt = createSwarmRuntime({
    ...options,
    ownsStoreDefault: !options.store,
  });
  SHARED_RUNTIME_REGISTRY.set(scopeKey, rt);
  return rt;
}

export function resetSharedSwarmRuntimeForTests() {
  for (const rt of SHARED_RUNTIME_REGISTRY.values()) {
    try {
      rt.dispose();
    } catch {}
  }
  SHARED_RUNTIME_REGISTRY.clear();
}
