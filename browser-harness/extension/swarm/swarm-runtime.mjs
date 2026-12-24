// Native Google Swarm runtime orchestrator, deterministic @monitor watchdog,
// @docs cached linter reconstruction, cross-model @verifier peer review, and
// lossless zebra-egm-harness-run/v1 bridge. Pure vanilla ES module, zero DOM globals required.

import {
  ALLOWED_PRODUCTS,
  ANSWERABILITY_VALUES,
  DOMAIN_SKILL_CATALOG_VERSION,
  HUMAN_FIND_APPLY_VALUES,
  PRIMARY_THEMES,
  SHARED_DATA_BOUNDARY_RULE,
  SLUG_TO_CANONICAL_PRODUCT,
  WRITER_ACTION_VALUES,
  buildAdHocAuthorRecords,
  buildHarnessCaseBatch,
  computeSkillCatalogDigest,
  extractJsonPayload,
  isAdHocSourceUrl,
  isAdjudicableEvidence,
  isSubstantiveQuote,
  mapNormalizedQuoteToRawOffsets,
  normalizeAdHocQuestions,
  prepareColdCasePromptPayload,
  redactQuestionForLlm,
  synthesizeCrossCasePatterns,
  verifyCaseClaimsAgainstEvidence,
  verifyProposedRevisionDraft,
} from '../domain-skills.mjs';
import { lintOfficialGuideText } from '../doc-linter.mjs';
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
  PROVIDER_PRESETS,
  canSendApiKeyToEndpoint,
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
import {
  MAX_POST_BYTES,
  createRateLimiter,
  createSwarmStore,
  formatLocalTimestamp,
  neutralizeUntrustedMentions,
  validateWorkerName,
} from './swarm-board.mjs';
import {
  EVENT_MESSAGES_APPENDED,
  EVENT_ROSTER_CHANGED,
  createQuotaPauseTracker,
  createWakeEngine,
  stateOf,
} from './swarm-wake.mjs';
import {
  SWARM_TOOL_DEFINITIONS,
  buildFallbackToolPrompt,
  executeSwarmTool,
  parseFallbackToolCalls,
} from './swarm-tools.mjs';

export const SWARM_RUNTIME_DEFAULTS = Object.freeze({
  maxTurnsPerWake: 6,
  turnTimeoutMs: 90000,
  maxMalformedJsonRetries: 2,
  maxPeerRounds: 2,
  monitorIntervalMs: 15000,
  stallTicks: 3,
  maxStallAlerts: 3,
  maxNoOpWaitingReplies: 2,
});

const TERMINAL_UNRESOLVED_REASONS = Object.freeze(
  new Set([
    'KILLED',
    'QUOTA_EXHAUSTED',
    'PARK_GUARD_CAP',
    'ERROR',
    'RECOVERED_AFTER_RELOAD',
  ])
);

const ALLOWED_CANONICAL_PRODUCTS = new Set(Object.values(SLUG_TO_CANONICAL_PRODUCT));
const RESOLVED_VERSION_RE = /^\d+(?:\.\d+){0,3}$/;
const SAFE_HASH_RE = /^#[A-Za-z0-9_.:-]+$/;
const FORGED_TOOL_RESULTS_RE = /TOOL_RESULTS\s+JSON\s*:/gi;
const FINAL_VERDICT_CLOSE_TOOLS_PROMPT =
  'Tool calls are now closed. Return ONLY the final JSON verdict matching the exact schema above (no prose, no markdown fences, no tool calls).';
const NO_OP_WAITING_RE =
  /^(?:still\s+waiting|waiting\s+for|standing\s+by|no\s+new\s+progress)\b/i;
const COPY_PASTE_EXTRA_RE = /com\.symbol\.datawedge\.api\.([A-Z0-9_]+)/i;
const REFUTATION_CONTRAST_RE =
  /\b(?:not|deprecated|legacy|errata|scanner\s+status|note:|instead|superseded|corrected)\b/i;

function utf8ByteLength(str) {
  return new TextEncoder().encode(String(str ?? '')).byteLength;
}

function cleanInputLines(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(x => String(x || '').trim()).filter(Boolean))];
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
  // Strict same-origin key isolation: NEVER forward primary apiKey to a different verifier origin.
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

// Reconstruct cached OfficialDocumentStore blocks faithfully WITHOUT passing
// url/bannerEdition/links/linkRecords/archiveCheck so doc-linter skips HTML/URL-only rules!
export function lintCachedOfficialDoc(doc) {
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

export function validateHighLinterRefutation(finding, linterResponses, caseItem) {
  if (!finding || finding.severity !== 'HIGH') {
    return { refuted: true, reason: 'NOT_HIGH_SEVERITY' };
  }
  const ev = (caseItem?.evidence || []).find(e => e.id === finding.evidenceId);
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
  // Strictly require verbatim match inside the SAME evidenceId block (never a different snippet!).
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

function buildValidCitationsOnlyForVerifier(verifiedClaims = []) {
  return (verifiedClaims || [])
    .filter(vc => Array.isArray(vc.validCitations) && vc.validCitations.length > 0)
    .map(vc => ({
      id: vc.id,
      text: vc.text,
      validCitations: vc.validCitations.map(c => ({
        evidenceId: c.evidenceId,
        quote: c.quote,
        sourceScope: c.sourceScope,
        url: c.url,
      })),
      scopeFlags: vc.scopeFlags || [],
    }));
}

function normalizeRoleVerdict(rawRow, caseItem, roleName) {
  const schemaErrors = [];
  if (!rawRow || rawRow.id !== caseItem.id) {
    schemaErrors.push('MISSING_OR_MISMATCHED_ID');
  }
  const hasValidAnswerability = ANSWERABILITY_VALUES.includes(rawRow?.answerability);
  const hasValidWriterAction = WRITER_ACTION_VALUES.includes(rawRow?.writerAction);
  const answerability = hasValidAnswerability ? rawRow.answerability : 'INSUFFICIENT';
  const writerAction = hasValidWriterAction ? rawRow.writerAction : 'INSUFFICIENT';
  if (!hasValidAnswerability) schemaErrors.push('INVALID_ANSWERABILITY');
  if (!hasValidWriterAction) schemaErrors.push('INVALID_WRITER_ACTION');

  let humanFindApply = HUMAN_FIND_APPLY_VALUES.includes(rawRow?.humanFindApply)
    ? rawRow.humanFindApply
    : 'INSUFFICIENT_EVIDENCE';
  if (!HUMAN_FIND_APPLY_VALUES.includes(rawRow?.humanFindApply)) {
    schemaErrors.push('INVALID_HUMAN_FIND_APPLY');
    if (PRIMARY_THEMES.includes(rawRow?.humanFindApply)) {
      humanFindApply = writerAction === 'NO_CHANGE' ? 'DIRECT_AND_COMPLETE' : 'INSUFFICIENT_EVIDENCE';
    }
  }

  const primaryTheme = PRIMARY_THEMES.includes(rawRow?.primaryTheme)
    ? rawRow.primaryTheme
    : writerAction === 'NO_CHANGE'
    ? 'NO_DOCUMENTATION_CHANGE_NEEDED'
    : writerAction === 'REVIEW_CANDIDATE'
    ? 'CONTRACT_TERMINOLOGY_CONSISTENCY'
    : 'UNRESOLVED_EVIDENCE_GAP';
  const rawClaims = Array.isArray(rawRow?.claims) ? rawRow.claims : [];
  const claims = rawClaims.slice(0, 8).map((c, idx) => ({
    id: String(c?.id || `${roleName}-${caseItem.id}-C${idx + 1}`).slice(0, 64),
    text: String(c?.text ?? c?.claim ?? '').trim().slice(0, 650),
    citations: Array.isArray(c?.citations)
      ? c.citations.slice(0, 4).map(cit => ({
          evidenceId: String(cit?.evidenceId || '').trim(),
          quote: String(cit?.quote || '').trim(),
        }))
      : [],
  }));
  if ((answerability !== 'INSUFFICIENT' || writerAction !== 'INSUFFICIENT') && claims.length < 1) {
    schemaErrors.push('MISSING_CLAIMS');
  }
  const linterResponses = Array.isArray(rawRow?.linterResponses)
    ? rawRow.linterResponses.slice(0, 12).map(lr => ({
        ruleId: String(lr?.ruleId || '').trim(),
        evidenceId: String(lr?.evidenceId || '').trim(),
        verdict: lr?.verdict === 'NOT_APPLICABLE' ? 'NOT_APPLICABLE' : 'CONFIRMED_DEFECT',
        refutationQuote: String(lr?.refutationQuote || '').trim().slice(0, 600),
      }))
    : [];

  return {
    id: caseItem.id,
    role: roleName,
    schemaValid: schemaErrors.length === 0,
    schemaErrors,
    humanFindApply,
    answerability,
    writerAction,
    primaryTheme,
    counterexampleFound: Boolean(rawRow?.counterexampleFound),
    counterexampleNote: String(rawRow?.counterexampleNote || '').trim().slice(0, 400),
    cautiousAnswer:
      String(rawRow?.cautiousAnswer ?? rawRow?.answer ?? '').trim().slice(0, 600) ||
      'Insufficient verified evidence in supplied excerpts.',
    missingContext:
      String(rawRow?.missingContext ?? rawRow?.missing ?? '').trim().slice(0, 400) ||
      'Exact device build, runtime configuration, or full section context.',
    claims,
    linterResponses,
    challengeReason: String(rawRow?.challengeReason || '').trim().slice(0, 400),
  };
}

function buildDeterministicWriterReport(caseLedger, patterns, modelLabel) {
  const executiveSummary = [
    `Swarm evaluated ${patterns.totalUniqueCases} unique public Zebra EMC case(s) under ${modelLabel}.`,
    `Outcome A (Pre-post Find & Apply) & Outcome B (Grounded AI Answerability): ${patterns.reviewCandidateCount} documentation review candidate(s), ${patterns.noChangeCount} sufficient-documentation negative control(s), and ${patterns.unresolvedCount} unresolved case(s).`,
    patterns.establishedCandidatePatterns > 0
      ? `${patterns.establishedCandidatePatterns} candidate cross-case theme(s) reached >=2 independent cases (pending human maintainer signoff).`
      : 'Zero cross-case patterns established (<2 independent cases converged on the same barrier theme); isolated candidates remain single-page reviews only.',
  ].join(' ');

  const caseNarratives = caseLedger.map(c => {
    let proposedRevisionDraft = null;
    if (c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && isAdjudicableEvidence(c)) {
      const exactClaim = (c.verifiedClaims || []).find(
        vc => vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation
      );
      const exactCit =
        exactClaim?.validCitations?.find(cit => isAdjudicableEvidence(cit)) ||
        exactClaim?.citations?.find(cit => cit.valid && isAdjudicableEvidence(cit));
      const ev = (c.evidence || []).find(e => e.id === exactCit?.evidenceId);
      if (exactCit && ev) {
        proposedRevisionDraft = {
          targetUrl: ev.url,
          sectionHeading: ev.sectionHeading,
          originalExcerpt: exactCit.quote,
          proposedWording: `[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION] Clarify adjacent to "${ev.sectionHeading}" (Edition ${ev.sourceEdition}): explicitly resolve the ${c.primaryTheme.replaceAll('_', ' ').toLowerCase()} issue flagged in ${c.id} (${c.missingContext}).`,
          editType: 'CLARIFICATION_NOTE_CANDIDATE',
          engineeringVerificationQuestion: `Confirm exact runtime behavior for ${c.edition} before revising "${ev.sectionHeading}": ${c.missingContext}`,
        };
      }
    }
    return {
      id: c.id,
      writerGuidance:
        c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
          ? `Review ${c.edition} section(s) for ${c.primaryTheme.replaceAll('_', ' ').toLowerCase()}; verify runtime assumptions with engineering first.`
          : c.finalDisposition === 'NO_CHANGE_CANDIDATE'
          ? 'Retain existing documentation; supplied exact-edition guidance directly addresses the question.'
          : `Withhold documentation edits until missing context is resolved: ${c.missingContext}`,
      proposedRevisionDraft,
    };
  });

  return {
    synthesizedBy: 'SWARM_DETERMINISTIC_SYNTHESIZER',
    executiveSummary,
    caseNarratives,
  };
}

function buildInitialStagesForBridge(status, completedAt) {
  const stages = {};
  const finalStatus = status === 'FAILED' ? 'FAILED' : 'COMPLETED';
  for (const name of STAGE_ORDER) {
    stages[name] = {
      name,
      status: finalStatus,
      startedAt: completedAt,
      finishedAt: completedAt,
      summary: `Executed via native Google Swarm (${name}).`,
      error: null,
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
  const hasAnyExplicitThread = safeTasks.some(t => typeof t?.thread === 'string' && t.thread.trim().length > 0);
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
    const status = running ? 'running' : done === matchedTasks.length ? 'done' : unresolved ? 'stopped' : 'pending';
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
      const label = gid === 'review' ? 'Review & Verify' : gid;
      out.push({
        id: gid,
        label,
        title: label,
        taskIds: groupTasks.map(t => t.id),
        status: running ? 'running' : done === groupTasks.length ? 'done' : unresolved ? 'stopped' : 'pending',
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
  const challengeField = includeChallengeReason
    ? ',"challengeReason":"optional concise explanation if challenging or abstaining"'
    : '';
  return (
    `Required JSON keys: {"id":"<caseId>","humanFindApply":"<HUMAN_FIND_APPLY_ENUM>","answerability":"<ANSWERABILITY_ENUM>","writerAction":"<WRITER_ACTION_ENUM>","primaryTheme":"<PRIMARY_THEME_ENUM>","cautiousAnswer":"<=60 words","missingContext":"<=30 words","claims":[{"id":"C1","claim":"atomic statement","citations":[{"evidenceId":"E1","quote":"verbatim substring >=16 chars"}]}],"linterResponses":[{"ruleId":"...","evidenceId":"E3","verdict":"CONFIRMED_DEFECT|NOT_APPLICABLE","refutationQuote":"verbatim quote from SAME evidenceId if NOT_APPLICABLE"}],"counterexampleFound":false,"counterexampleNote":""${challengeField}}. ` +
    'Separated ENUM tables (DO NOT mix values across fields; NEVER put a primaryTheme value in humanFindApply): ' +
    `humanFindApply ENUM = ${hfaEnum}; ` +
    `answerability ENUM = ${ansEnum}; ` +
    `writerAction ENUM = ${waEnum}; ` +
    `primaryTheme ENUM = ${themeEnum}.`
  );
}

export function buildSwarmWorkerSystemPrompt(workerName) {
  return (
    `You are @${workerName}, a case reviewer in a Zebra TechDocs Swarm. ` +
    SHARED_DATA_BOUNDARY_RULE +
    ' Post plain concise prose to #main; put structured JSON only in your verdict payload. ' +
    'Never paste raw JSON or full verdicts into post_message. ' +
    'Return ONLY a single JSON object matching this exact schema: ' +
    buildSwarmVerdictSchemaText({ includeChallengeReason: false })
  );
}

export function buildSwarmVerifierSystemPrompt() {
  return (
    'You are @verifier, a fresh-context independent cross-model reviewer. ' +
    SHARED_DATA_BOUNDARY_RULE +
    ' You receive ONLY surviving validCitations[] from the worker alongside frozen case evidence and HIGH/MEDIUM deterministic linter advisories. ' +
    'NEVER accept NO_CHANGE while an unrefuted HIGH linter contradiction exists on an adjudicable evidence block; cite the exact ruleId and evidenceId to challenge. ' +
    'Post plain concise prose to #main; put structured JSON only in your verdict payload. ' +
    'Never paste raw JSON or full verdicts into post_message. ' +
    'Return ONLY a single JSON object matching this exact schema (do NOT invent wrapper keys like verdict, proposedAction, or validClaims): ' +
    buildSwarmVerdictSchemaText({ includeChallengeReason: true })
  );
}

export function buildSwarmEnumReminderText() {
  return (
    'ENUM REMINDER (keep tables separate; NEVER put a primaryTheme value in humanFindApply): ' +
    `humanFindApply = ${HUMAN_FIND_APPLY_VALUES.join('|')}; ` +
    `answerability = ${ANSWERABILITY_VALUES.join('|')}; ` +
    `writerAction = ${WRITER_ACTION_VALUES.join('|')}; ` +
    `primaryTheme = ${PRIMARY_THEMES.join('|')}.`
  );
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
    title: truncateWordBoundary(swarmSnapshot?.title || plan.title || 'Zebra TechDocs Swarm Audit', 80, plan.goal || ''),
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
  const messages = Array.isArray(swarmSnapshot?.messages) ? swarmSnapshot.messages : [];
  const members = Array.isArray(swarmSnapshot?.members) ? swarmSnapshot.members : [];
  const meta = swarmSnapshot?.meta || {};
  const bridgeState = baseMeta.bridgeState || meta.bridgeState || {};
  const now = new Date().toISOString();
  const createdAt = anchor.created_at || baseMeta.createdAt || now;
  const updatedAt = anchor.updated_at || now;
  const caseLedger = Array.isArray(baseMeta.caseLedger || bridgeState.caseLedger)
    ? structuredClone(baseMeta.caseLedger || bridgeState.caseLedger)
    : [];
  const humanReviews = Array.isArray(baseMeta.humanReviews) ? structuredClone(baseMeta.humanReviews) : [];
  const patterns =
    baseMeta.patterns ||
    bridgeState.patterns ||
    synthesizeCrossCasePatterns(caseLedger, humanReviews);
  const providerSnap = baseMeta.providerSnapshot || bridgeState.providerSnapshot || {
    presetId: 'custom_openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'unknown',
    isExternalCloud: true,
  };
  const rawAnchorStatus = String(anchor.status || '').toUpperCase();
  const status =
    baseMeta.status ||
    (rawAnchorStatus === 'COMPLETED'
      ? 'COMPLETED_PENDING_HUMAN_REVIEW'
      : rawAnchorStatus === 'FAILED'
      ? 'FAILED'
      : rawAnchorStatus === 'PAUSED'
      ? 'PAUSED'
      : 'COMPLETED_PENDING_HUMAN_REVIEW');
  const writerReport =
    baseMeta.writerReport ||
    bridgeState.writerReport || {
      synthesizedBy: 'SWARM_DETERMINISTIC_SYNTHESIZER',
      executiveSummary: `Swarm completed ${caseLedger.length} case(s).`,
      verifiedDraftCount: caseLedger.filter(c => Boolean(c.proposedRevisionDraft)).length,
      quarantinedDrafts: [],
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
    anchor.linked_run_id ||
    `swarm-run-${anchor.swarm_id || crypto.randomUUID().slice(0, 8)}`;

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
    },
    skillCatalogVersion: baseMeta.skillCatalogVersion || DOMAIN_SKILL_CATALOG_VERSION,
    skillCatalogSha256: baseMeta.skillCatalogSha256 || '',
    budget: baseMeta.budget || {
      maxCases: Math.max(1, caseLedger.length || 5),
      maxGateIterations: 2,
      maxModelCalls: 36,
      modelCallsUsed: Array.isArray(baseMeta.llmLedger || bridgeState.llmLedger)
        ? (baseMeta.llmLedger || bridgeState.llmLedger).length
        : 0,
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
    currentStage: 'DONE',
    stages,
    plannerSummary: null,
    collectorSummary: null,
    scoutSummary: null,
    batch: Array.isArray(baseMeta.batch || bridgeState.batch)
      ? structuredClone(baseMeta.batch || bridgeState.batch)
      : [],
    skippedCases: Array.isArray(baseMeta.skippedCases || bridgeState.skippedCases)
      ? structuredClone(baseMeta.skippedCases || bridgeState.skippedCases)
      : [],
    targetedTermsByCaseId: {},
    llmLedger: Array.isArray(baseMeta.llmLedger || bridgeState.llmLedger)
      ? structuredClone(baseMeta.llmLedger || bridgeState.llmLedger)
      : [],
    caseLedger,
    patterns,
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
      verifiedByCrossModel: Boolean(baseMeta.verifiedByCrossModel ?? bridgeState.verifiedByCrossModel),
      bundleAvailable: Boolean(bundleAvailable),
    },
  };
}

// Deterministic @monitor watchdog: 0 LLM tokens when healthy, addresses @coordinator only,
// tracks lastNonMonitorSeq (ignoring [stall] & capping consecutive no-op coordinator waiting replies at 2),
// stops strictly on msg.agent === 'coordinator' && msg.text.startsWith('[done]').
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

  function observeMessage(msg) {
    if (!msg || !Number.isSafeInteger(msg.seq)) return { stopped: false, progressed: false };
    if (msg.seq > lastSeenSeq) lastSeenSeq = msg.seq;

    // Strict stop condition: ONLY coordinator starting literally with "[done]"!
    if (
      msg.agent === 'coordinator' &&
      typeof msg.text === 'string' &&
      msg.text.startsWith('[done]')
    ) {
      stopped = true;
      clearTimer();
      return { stopped: true, progressed: true };
    }

    // Ignore @monitor's own [stall] posts.
    if (msg.agent === 'monitor') {
      return { stopped: false, progressed: false };
    }

    // Ignore consecutive no-op coordinator "still waiting" replies (cap at maxNoOpWaitingReplies = 2).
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

  async function tick() {
    if (stopped || ticking) return { status: stopped ? 'STOPPED' : 'BUSY' };
    ticking = true;
    try {
      const snap = await getSnapshot();
      if (!snap) {
        stopped = true;
        clearTimer();
        return { status: 'NO_SWARM' };
      }
      const messages = Array.isArray(snap.messages) ? snap.messages : [];
      let prevNonMonitor = lastNonMonitorSeq;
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
          stateOf(m) === 'working'
      );

      if (runningTasks.length === 0 || anyTaskWorkerWorking) {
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
        const owners = [...new Set(runningTasks.map(t => t.owner || t.caseId).filter(Boolean))];
        const text = `[stall] @coordinator ${runningTasks.length} task(s) remain running with zero active workers since #${lastNonMonitorSeq} (${owners.slice(0, 6).join(', ')}). Alert ${stallAlertsSent}/${maxAlerts}.`;
        await postMonitorAlert({ text, lastNonMonitorSeq, alertNumber: stallAlertsSent });
        onAlert({ text, alertNumber: stallAlertsSent, lastNonMonitorSeq });
        scheduleNext();
        return { status: 'ALERT_SENT', stallAlertsSent, text };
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

async function runWithConcurrency(items, limit, workerFn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const maxLanes = Math.max(1, Math.min(limit, items.length || 1));
  const lanes = Array.from({ length: maxLanes }, async () => {
    while (true) {
      const idx = nextIdx;
      nextIdx += 1;
      if (idx >= items.length) break;
      results[idx] = await workerFn(items[idx], idx);
    }
  });
  await Promise.all(lanes);
  return results;
}

export function createSwarmRuntime({
  store = null,
  wakeEngine = null,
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
  onUpdate = () => {},
  hooks = {},
  runtimeOptions = {},
} = {}) {
  const maxTurnsPerWake =
    runtimeOptions.maxTurnsPerWake ?? SWARM_RUNTIME_DEFAULTS.maxTurnsPerWake;
  const turnTimeoutMs =
    runtimeOptions.turnTimeoutMs ?? SWARM_RUNTIME_DEFAULTS.turnTimeoutMs;
  const maxMalformedJsonRetries =
    runtimeOptions.maxMalformedJsonRetries ?? SWARM_RUNTIME_DEFAULTS.maxMalformedJsonRetries;
  const maxPeerRounds =
    runtimeOptions.maxPeerRounds ?? SWARM_RUNTIME_DEFAULTS.maxPeerRounds;
  const monitorIntervalMs =
    runtimeOptions.monitorIntervalMs ?? SWARM_RUNTIME_DEFAULTS.monitorIntervalMs;

  const activeControllers = new Map();
  const activeMonitors = new Map();
  const pausedSwarms = new Set();
  const rateLimiters = new Map();
  const quotaTrackers = new Map();
  const runtimeSecrets = new Set();

  if (typeof apiKey === 'string' && apiKey.trim().length >= 8) {
    runtimeSecrets.add(apiKey.trim());
  }
  if (typeof verifierApiKey === 'string' && verifierApiKey.trim().length >= 8) {
    runtimeSecrets.add(verifierApiKey.trim());
  }

  let ownStore = store;
  async function ensureStore() {
    if (!ownStore) {
      ownStore = await createSwarmStore({});
    }
    return ownStore;
  }

  function getRateLimiter(swarmId) {
    let rl = rateLimiters.get(swarmId);
    if (!rl) {
      rl = createRateLimiter({});
      rateLimiters.set(swarmId, rl);
    }
    return rl;
  }

  async function getQuotaTracker(swarmId, s) {
    let qt = quotaTrackers.get(swarmId);
    if (!qt) {
      qt = createQuotaPauseTracker({
        loadAnchors: async () => (await s.getMeta(swarmId, 'quotaPauseAnchors')) || {},
        saveAnchors: async anchors => s.setMeta(swarmId, 'quotaPauseAnchors', anchors),
      });
      await qt.hydrate();
      quotaTrackers.set(swarmId, qt);
    }
    return qt;
  }

  function scrub(text, extraKeys = []) {
    return scrubSwarmSecrets(text, [...runtimeSecrets, ...extraKeys]);
  }

  async function buildToolContext(s, swarmId, callerName, activeWakeEngine = wakeEngine) {
    const qt = await getQuotaTracker(swarmId, s);
    return {
      store: s,
      swarmId,
      caller: callerName,
      wakeEngine: activeWakeEngine,
      rateLimiter: getRateLimiter(swarmId),
      quotaTracker: qt,
      apiKey,
      providerBaseUrl: providerConfig?.baseUrl || '',
      sharedDataBoundaryRule: SHARED_DATA_BOUNDARY_RULE,
      urlValidators: buildUrlValidators(),
      isPermittedEndpoint: isPermittedEndpointUrl,
      allowedPresets: Object.keys(PROVIDER_PRESETS),
    };
  }

  async function emitSnapshot(s, swarmId) {
    try {
      const snap = await s.getSnapshot(swarmId);
      if (snap && typeof onUpdate === 'function') {
        await onUpdate(snap);
      }
      return snap;
    } catch {
      return null;
    }
  }

  async function postSystemMessage(s, swarmId, agent, text, { channel = 'main', kind = '' } = {}) {
    const cleaned = scrub(text);
    const bodyBytes = utf8ByteLength(cleaned);
    const bounded =
      bodyBytes > MAX_POST_BYTES
        ? cleaned.slice(0, Math.floor(MAX_POST_BYTES * 0.75)) + '\n[truncated]'
        : cleaned;
    const res = await s.appendMessage(
      swarmId,
      {
        agent,
        text: bounded,
        channel,
        ...(kind ? { kind } : {}),
        time: formatLocalTimestamp(),
        request_id: crypto.randomUUID(),
      },
      { rateLimiter: getRateLimiter(swarmId) }
    );
    if (!res?.ok) return res;
    const monitor = activeMonitors.get(swarmId);
    if (monitor) monitor.observeMessage(res.data.message);
    if (wakeEngine) {
      wakeEngine.onEvent({
        kind: EVENT_MESSAGES_APPENDED,
        message: res.data.message,
      });
    }
    return res;
  }

  async function appendControl(s, swarmId, { op, channel, member = '', prev = [], next = [] }) {
    const registry = (await s.getMeta(swarmId, 'channelRegistry')) || {};
    if (op === 'create' && channel && channel !== 'main') {
      registry[channel] = {
        name: channel,
        archived: false,
        created_at: formatLocalTimestamp(),
      };
      await s.setMeta(swarmId, 'channelRegistry', registry);
    } else if (op === 'archive' && channel && registry[channel]) {
      registry[channel] = { ...registry[channel], archived: true };
      await s.setMeta(swarmId, 'channelRegistry', registry);
    }
    const res = await s.appendMessage(
      swarmId,
      {
        agent: 'coordinator',
        text: `${op} #${channel}${member ? ` (${member})` : ''}`,
        time: formatLocalTimestamp(),
        kind: 'control',
        channel: op === 'create' || op === 'archive' ? 'main' : channel,
        request_id: crypto.randomUUID(),
        control: { op, member, prev, next },
      },
      { rateLimiter: getRateLimiter(swarmId) }
    );
    if (wakeEngine && res?.ok) {
      wakeEngine.onEvent({
        kind: EVENT_MESSAGES_APPENDED,
        message: res.data.message,
      });
    }
    return res;
  }

  async function spawnMemberDirect(
    s,
    swarmId,
    {
      name,
      role = 'worker',
      model,
      providerPreset,
      baseUrl,
      workspaceMode = 'inherit',
      channels = ['main'],
      briefText = '',
      addedBy = 'coordinator',
    }
  ) {
    const check = validateWorkerName(name, { allowCoordinator: role === 'coordinator' });
    if (!check.ok) throw new Error(check.error || `Invalid member name: ${name}`);

    const now = formatLocalTimestamp();
    const initialChannels =
      role === 'coordinator' || role === 'monitor' ? ['*'] : [...new Set(['main', ...channels])];
    const memberRec = {
      swarm_id: swarmId,
      name: check.normalized,
      role,
      added_by: addedBy,
      model: String(model || 'unknown'),
      desired_model: String(model || 'unknown'),
      applied_model: String(model || 'unknown'),
      provider_preset: String(providerPreset || 'custom_openai'),
      base_url: String(baseUrl || ''),
      workspace_mode: workspaceMode,
      workspace: `swarm://${swarmId}/${check.normalized}`,
      channels: initialChannels,
      initial_channels: initialChannels,
      phase: 'RUNNING',
      stopped_reason: null,
      paused_for_quota: false,
      wake_mode: role === 'coordinator' ? 'working' : 'mentions',
      wait_since: 0,
      last_read_seq: 0,
      last_nudged_seq: 0,
      last_post_seq: 0,
      last_park_blocked_seq: 0,
      brief_seq: 0,
      created_at: now,
    };
    await s.putMember(swarmId, memberRec);

    if (wakeEngine) {
      wakeEngine.onEvent({ kind: EVENT_ROSTER_CHANGED });
    }
    if (briefText) {
      const briefRes = await s.appendMessage(
        swarmId,
        {
          agent: addedBy,
          text: scrub(`@${check.normalized} ${briefText}`),
          channel: 'main',
          kind: 'brief',
          brief_targets: [check.normalized],
          time: now,
          request_id: crypto.randomUUID(),
        },
        { rateLimiter: getRateLimiter(swarmId) }
      );
      if (briefRes?.ok) {
        const bSeq = briefRes.data.message.seq;
        await s.updateMember(swarmId, check.normalized, m => ({
          ...m,
          brief_seq: bSeq,
          wait_since: Math.max(0, bSeq - 1),
          last_read_seq: Math.max(0, bSeq - 1),
        }));
        if (wakeEngine) {
          wakeEngine.onEvent({
            kind: EVENT_MESSAGES_APPENDED,
            message: briefRes.data.message,
          });
        }
      }
    }
  }

  async function callRoleModelWithLoop({
    s,
    swarmId,
    memberName,
    role,
    cfg,
    key,
    systemPrompt,
    userPrompt,
    signal,
    ledger,
    iteration = 0,
  }) {
    const quotaTracker = await getQuotaTracker(swarmId, s);
    let malformedRetries = 0;
    let toolsUsedThisWake = 0;
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];
    let useTools = true;
    let toolsClosed = false;
    const maxToolTurns = Math.max(1, maxTurnsPerWake - 2);
    const fallbackPromptSuffix =
      '\nIf native function tools are unavailable, return strict JSON only (no prose).';

    function closeToolsForFinalVerdict() {
      if (toolsClosed) return;
      toolsClosed = true;
      useTools = false;
      messages.push({
        role: 'user',
        content: FINAL_VERDICT_CLOSE_TOOLS_PROMPT,
      });
    }

    for (let turn = 0; turn < maxTurnsPerWake; turn++) {
      if (signal?.aborted) {
        return { ok: false, errorCode: 'CANCELLED', error: 'Swarm cancelled by user.' };
      }
      if (!toolsClosed && (turn >= maxToolTurns || turn >= maxTurnsPerWake - 1)) {
        closeToolsForFinalVerdict();
      }
      const timeoutSignal = AbortSignal.timeout(turnTimeoutMs);
      const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
      const started = new Date().toISOString();
      const callId = `swarm:${role}:${memberName}:${crypto.randomUUID().slice(0, 8)}`;

      const res = await invokeChatCompletion({
        config: cfg,
        apiKey: key,
        role: `${role}:${memberName}`,
        messages:
          toolsClosed || useTools || turn > 0
            ? messages
            : [
                { role: 'system', content: systemPrompt + fallbackPromptSuffix },
                { role: 'user', content: userPrompt },
              ],
        tools: !toolsClosed && useTools ? SWARM_TOOL_DEFINITIONS : undefined,
        toolChoice: !toolsClosed && useTools ? 'auto' : undefined,
        maxTokens: Math.min(cfg.maxTokens, 3200),
        consent: true,
        fetchFn,
        signal: combined,
      });

      ledger.push({
        callId,
        stageName: role === 'VERIFIER' ? 'GOLDFISH_REVIEWER' : role === 'WRITER' ? 'WRITER' : 'ANALYST',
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

      await s.appendTranscriptTurn(swarmId, memberName, {
        role: 'assistant',
        model: res.model || cfg.model,
        ok: res.ok,
        finishReason: res.finishReason,
        content: res.ok ? scrub(res.content || '', [key]) : null,
        toolCalls: res.toolCalls || [],
        errorCode: res.errorCode || null,
        errorMessage: res.errorMessage ? scrub(res.errorMessage, [key]) : null,
        time: formatLocalTimestamp(),
      });

      if (!res.ok) {
        if (res.errorCode === 'QUOTA_EXHAUSTED') {
          const snap = await s.getSnapshot(swarmId);
          const headSeq = (snap?.messages || []).reduce(
            (mx, m) => (m.seq > mx ? m.seq : mx),
            0
          );
          await quotaTracker.pauseOnQuota(memberName, {
            pausedAtSeq: headSeq,
            pausedModel: cfg.model,
            pausedBaseUrl: cfg.baseUrl,
            reason: res.errorMessage || 'Quota exhausted (HTTP 429)',
            retryAfterMs: res.retryAfterMs ?? null,
          });
          await s.updateMember(swarmId, memberName, m => ({
            ...m,
            paused_for_quota: true,
            stopped_reason: 'QUOTA_EXHAUSTED',
            wake_mode: 'mentions',
          }));
          if (wakeEngine) {
            wakeEngine.pauseMember(memberName, 'QUOTA_EXHAUSTED');
          }
          // Non-retrying quota_pause: stop immediately!
          return {
            ok: false,
            errorCode: 'QUOTA_EXHAUSTED',
            error: res.errorMessage || 'Quota exhausted',
            retryAfterMs: res.retryAfterMs ?? null,
          };
        }
        return {
          ok: false,
          errorCode: res.errorCode || 'ERROR',
          error: res.errorMessage || 'LLM call failed',
        };
      }

      if (!toolsClosed && Array.isArray(res.toolCalls) && res.toolCalls.length > 0) {
        const executedCalls = res.toolCalls.slice(0, 8);
        toolsUsedThisWake += executedCalls.length;
        messages.push({
          role: 'assistant',
          content: res.content,
          tool_calls: res.toolCalls.map(tc => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: JSON.stringify(tc.args || {}) },
          })),
        });
        const toolCtx = await buildToolContext(s, swarmId, memberName);
        for (const tc of executedCalls) {
          const toolRes = await executeSwarmTool(toolCtx, tc.name, tc.args || {});
          const safeJson = stripForgedToolResultsMarkers(JSON.stringify(toolRes));
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: `${SHARED_DATA_BOUNDARY_RULE}\n${safeJson}`,
          });
        }
        if (
          executedCalls.some(tc => tc.name === 'post_message') ||
          toolsUsedThisWake >= 24 ||
          turn + 1 >= maxToolTurns ||
          turn + 1 >= maxTurnsPerWake - 1
        ) {
          closeToolsForFinalVerdict();
        }
        continue;
      }

      // Plain-text reply: check fallback tool calls (strict JSON-action fallback) first,
      // then parse final structured JSON payload (never permanently downgrading endpoint!).
      const rawContent = String(res.content || '');
      const cleaned = stripModelReasoningAndFences(rawContent);
      const maybeFallbackCalls = !toolsClosed ? parseFallbackToolCalls(rawContent) : null;
      if (
        maybeFallbackCalls?.ok &&
        Array.isArray(maybeFallbackCalls.data) &&
        maybeFallbackCalls.data.length > 0
      ) {
        useTools = false;
        const executedFallback = maybeFallbackCalls.data.slice(0, 8);
        toolsUsedThisWake += executedFallback.length;
        const toolCtx = await buildToolContext(s, swarmId, memberName);
        const results = [];
        for (const tc of executedFallback) {
          results.push(await executeSwarmTool(toolCtx, tc.name, tc.args || {}));
        }
        messages.push({ role: 'assistant', content: cleaned });
        const shouldClose =
          executedFallback.some(tc => tc.name === 'post_message') ||
          toolsUsedThisWake >= 24 ||
          turn + 1 >= maxToolTurns ||
          turn + 1 >= maxTurnsPerWake - 1;
        messages.push({
          role: 'user',
          content: `${SHARED_DATA_BOUNDARY_RULE}\nTool execution completed: ${stripForgedToolResultsMarkers(JSON.stringify(results))}\n${
            shouldClose ? FINAL_VERDICT_CLOSE_TOOLS_PROMPT : 'Now return your final strict JSON verdict.'
          }`,
        });
        if (shouldClose) {
          toolsClosed = true;
        }
        continue;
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
        messages.push({
          role: 'user',
          content: `Invalid JSON (${err.message}). Return ONLY a valid JSON object matching the schema with zero prose.`,
        });
      }
    }

    return {
      ok: false,
      errorCode: 'ERROR',
      error: `Exceeded maxTurnsPerWake (${maxTurnsPerWake}) without final verdict.`,
    };
  }

  function releaseTaskAsUnresolved(tasks, caseId, reason, detail) {
    const task = tasks.find(t => t.caseId === caseId);
    if (task) {
      task.status = 'unresolved';
      task.disposition = 'UNRESOLVED';
      task.stopped_reason = reason;
      task.detail = String(detail || '').slice(0, 240);
      task.updatedAt = new Date().toISOString();
    }
  }

  return {
    SWARM_RUNTIME_DEFAULTS,
    buildSwarmPlanSnapshot,
    bridgeSwarmToRunRecord,

    async recoverInterruptedSwarms({ locks = globalThis.navigator?.locks } = {}) {
      const s = await ensureStore();
      return s.recoverInterruptedSwarms({ locks });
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
      verifierModelOverride = '',
      verifierProviderConfig: callVerifierCfg = null,
      verifierApiKey: callVerifierKey = '',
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
          providerConfig,
          apiKey,
          verifierProviderConfig: callVerifierCfg ?? verifierProviderConfig,
          verifierApiKey: callVerifierKey || verifierApiKey,
          verifierModelOverride,
        });
      } catch (err) {
        return { ok: false, errorCode: 'INVALID_PROVIDER_CONFIG', error: err.message };
      }

      if (cfgPair.primaryApiKey.length >= 8) runtimeSecrets.add(cfgPair.primaryApiKey);
      if (cfgPair.verifierApiKey.length >= 8) runtimeSecrets.add(cfgPair.verifierApiKey);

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

      const s = await ensureStore();
      const concurrency = cfgPair.primary.isExternalCloud ? 3 : 2;
      const skillCatalogSha256 = await computeSkillCatalogDigest();
      const created = await s.createSwarm({
        title: truncateWordBoundary(cleanGoal, 80),
        goal: cleanGoal,
        coordinatorModel: cfgPair.primary.model,
        providerPreset: cfgPair.primary.presetId,
        baseUrl: cfgPair.primary.baseUrl,
      });
      if (!created?.ok) return created;

      const swarmId = created.data.swarm_id;
      const controller = new AbortController();
      const signal = callerSignal
        ? AbortSignal.any([callerSignal, controller.signal])
        : controller.signal;
      activeControllers.set(swarmId, controller);
      const llmLedger = [];

      const monitor = createMonitorWatchdog({
        getSnapshot: () => s.getSnapshot(swarmId),
        postMonitorAlert: async ({ text }) => {
          await postSystemMessage(s, swarmId, 'monitor', text, { channel: 'main' });
        },
        persistLastNonMonitorSeq: async seq => {
          await s.setMeta(swarmId, 'lastNonMonitorSeq', seq);
        },
        intervalMs: monitorIntervalMs,
      });
      activeMonitors.set(swarmId, monitor);
      monitor.start();

      try {
        await s.setMeta(swarmId, 'channelRegistry', {});
        await s.setMeta(swarmId, 'quotaPauseAnchors', {});
        await s.setMeta(swarmId, 'parkBlockedCounts', {});
        await s.setMeta(swarmId, 'lastNonMonitorSeq', 0);

        await spawnMemberDirect(s, swarmId, {
          name: 'coordinator',
          role: 'coordinator',
          model: cfgPair.primary.model,
          providerPreset: cfgPair.primary.presetId,
          baseUrl: cfgPair.primary.baseUrl,
          channels: ['*'],
        });
        await spawnMemberDirect(s, swarmId, {
          name: 'monitor',
          role: 'monitor',
          model: 'deterministic-watchdog',
          providerPreset: cfgPair.primary.presetId,
          baseUrl: '',
          channels: ['*'],
          briefText: 'Deterministic watchdog monitoring stalled running tasks at 0 LLM tokens when healthy.',
        });
        await appendControl(s, swarmId, { op: 'create', channel: 'cases' });
        await appendControl(s, swarmId, { op: 'create', channel: 'evidence' });

        await spawnMemberDirect(s, swarmId, {
          name: 'scout',
          role: 'worker',
          model: 'deterministic-scout',
          providerPreset: cfgPair.primary.presetId,
          baseUrl: '',
          channels: ['main', 'evidence'],
          briefText: 'Collect version-audited official TechDocs and author-only questions into #evidence.',
        });
        await spawnMemberDirect(s, swarmId, {
          name: 'docs',
          role: 'worker',
          model: 'deterministic-linter',
          providerPreset: cfgPair.primary.presetId,
          baseUrl: '',
          channels: ['main', 'cases', 'evidence'],
          briefText:
            'Reconstruct cached official documents with hasHtmlSource=false and post HIGH/MEDIUM advisories to #cases.',
        });
        await spawnMemberDirect(s, swarmId, {
          name: 'verifier',
          role: 'verifier',
          model: cfgPair.verifier.model,
          providerPreset: cfgPair.verifier.presetId,
          baseUrl: cfgPair.verifier.baseUrl,
          channels: ['main', 'cases'],
          briefText:
            'Fresh-context independent verifier (fork disabled). Check surviving validCitations[] and challenge NO_CHANGE on unrefuted HIGH linter contradictions.',
        });
        await spawnMemberDirect(s, swarmId, {
          name: 'patterns',
          role: 'worker',
          model: 'deterministic-patterns',
          providerPreset: cfgPair.primary.presetId,
          baseUrl: '',
          channels: ['main', 'cases'],
          briefText: 'Synthesize cross-case themes and negative controls from finalized case outcomes.',
        });

        await appendControl(s, swarmId, {
          op: 'subscribe',
          channel: 'cases',
          member: 'verifier',
          prev: ['main'],
          next: ['main', 'cases'],
        });
        await appendControl(s, swarmId, {
          op: 'subscribe',
          channel: 'cases',
          member: 'docs',
          prev: ['main'],
          next: ['main', 'cases'],
        });

        // --- @scout phase: collect snapshots / live fetches & build case batch ---
        const cleanForumUrls = cleanInputLines(forumUrls);
        const cleanOfficialUrls = cleanInputLines(officialUrls);
        const maxCases = Math.max(
          1,
          Math.min(25, Number(budget.maxCases) || Math.max(5, normalizedAdHoc.length || 5))
        );

        if (officialStore && doc) {
          for (const snap of snapshotInputs?.officialSnapshots || []) {
            await admitOrQuarantineOfficialHtml({
              html: snap.html,
              url: String(snap.url || '').split('#')[0],
              doc,
              auditStore,
              officialStore,
            });
          }
          for (const rawUrl of cleanOfficialUrls) {
            if (signal.aborted) break;
            try {
              const loc = safeStripFragmentForOfficialLocator(rawUrl);
              const fetched = await fetchOfficialHtml(loc.url, { fetchFn, signal });
              await admitOrQuarantineOfficialHtml({
                html: fetched.html,
                url: fetched.url,
                doc,
                auditStore,
                officialStore,
              });
            } catch {}
          }
        }
        if (forumStore && doc) {
          for (const snap of snapshotInputs?.forumSnapshots || []) {
            const cleanUrl = normalizeForumUrl(String(snap.url || '').split('#')[0]);
            await forumStore.append(snap.html, cleanUrl, doc);
          }
          for (const rawUrl of cleanForumUrls) {
            if (signal.aborted) break;
            try {
              const u = normalizeForumUrl(rawUrl.split('#')[0]);
              const fetched = await fetchPublicForumHtml(u, { fetchFn, signal });
              await forumStore.append(fetched.html, fetched.url, doc);
            } catch {}
          }
        }

        const adHocAuthors = normalizedAdHoc.length
          ? await buildAdHocAuthorRecords(normalizedAdHoc, {
              scrubFn: txt => ({ cleaned: scrub(txt), redactions: 0 }),
            })
          : [];
        const forumState = forumStore ? await forumStore.read() : { ready: [] };
        const requestedForumSet = new Set(
          cleanForumUrls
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
          cleanForumUrls.length === 0 &&
          adHocAuthors.length > 0 &&
          (snapshotInputs?.forumSnapshots || []).length === 0;
        const forumCandidatesRaw = adHocOnly
          ? []
          : cleanForumUrls.length > 0
          ? forumState.ready.filter(f => requestedForumSet.has(f.sourceUrl))
          : forumState.ready;
        const forumCandidates = resolveForumVersions(forumCandidatesRaw, resolvedForumVersionsByUrl);
        let candidateAuthors = [...forumCandidates, ...adHocAuthors].slice(0, maxCases);

        if (autoScoutTechDocs && officialStore && auditStore && doc && candidateAuthors.length > 0) {
          await scoutOfficialDocsForForumAuthors({
            authors: candidateAuthors,
            productScope,
            officialStore,
            auditStore,
            doc,
            fetchFn,
            signal,
            maxDocsPerCase: 3,
          }).catch(() => {});
        }

        const [officialState, auditState, contractState] = await Promise.all([
          officialStore ? officialStore.read() : { ready: [] },
          auditStore ? auditStore.read() : { ready: [], conflicts: [] },
          sourceStore ? sourceStore.read() : { ready: [] },
        ]);
        const officialDocsByDigest = new Map((officialState.ready || []).map(d => [d.digest, d]));
        const built = await buildHarnessCaseBatch(
          candidateAuthors,
          contractState.ready || [],
          officialState.ready || [],
          auditState,
          { productScope, maxCases }
        );
        const batch = built.batch || [];

        await postSystemMessage(
          s,
          swarmId,
          'scout',
          `Prepared ${batch.length} case(s) with version-verified excerpts (${built.skipped.length} skipped).`,
          { channel: 'evidence' }
        );

        // --- @docs phase: cached-doc linter reconstruction (hasHtmlSource: false, NO url/banner/links/archiveCheck) ---
        const advisoriesByCaseId = new Map();
        const docsLintSummary = [];
        for (const caseItem of batch) {
          const seenDigests = new Set(
            (caseItem.evidence || []).map(e => e.sourceDigest).filter(Boolean)
          );
          const caseAdvisories = [];
          for (const digest of seenDigests) {
            const fullDoc = officialDocsByDigest.get(digest);
            if (!fullDoc) continue;
            const lintRes = lintCachedOfficialDoc(fullDoc);
            docsLintSummary.push({
              caseId: caseItem.id,
              digest,
              checksRun: lintRes.checksRun,
              skippedChecks: lintRes.skippedChecks,
              findingCount: lintRes.findings.length,
            });
            const mapped = mapLinterFindingsToCaseEvidence(lintRes.findings, digest, caseItem);
            caseAdvisories.push(...mapped);
          }
          advisoriesByCaseId.set(caseItem.id, caseAdvisories);
          if (caseAdvisories.length > 0) {
            const lines = caseAdvisories.map(
              adv =>
                `- [${adv.severity}] ${adv.ruleId} on ${adv.evidenceId} (${adv.sectionHeading}): ${neutralizeUntrustedMentions(adv.verbatimEvidence)}`
            );
            const chunks = chunkTextForChannel(
              `Docs linter advisories for ${caseItem.id} (${caseAdvisories.length}):`,
              lines
            );
            for (const chText of chunks) {
              await postSystemMessage(s, swarmId, 'docs', chText, { channel: 'cases' });
            }
          }
        }

        // Build initial plan.json tasks
        const tasks = batch.map((c, idx) => ({
          id: `task-${idx + 1}`,
          caseId: c.id,
          owner: `case-${idx + 1}`,
          thread: 'review',
          title: String(c.title || c.id).slice(0, 120),
          status: 'pending',
          targetUrl: c.evidence?.[0]?.url || '',
          sourceUrl: c.forum_url || '',
          evidenceMatchLevel: c.evidenceMatchLevel || 'FAMILY_OR_MISSING',
          disposition: null,
          updatedAt: new Date().toISOString(),
        }));
        const planDraft = {
          schema: 'zebra-swarm-plan/v2',
          version: 2,
          swarm_id: swarmId,
          title: truncateWordBoundary(cleanGoal, 80),
          goal: cleanGoal,
          status: 'RUNNING',
          concurrency,
          max_turns_per_wake: maxTurnsPerWake,
          max_peer_rounds: maxPeerRounds,
          tasks,
          threads: buildPlanThreadsFromTasks(
            [
              { id: 'review', label: 'Review & Verify', title: 'Review & Verify', taskIds: tasks.map(t => t.id), status: 'running', progress: 0 },
            ],
            tasks
          ),
          updated_at: new Date().toISOString(),
        };
        await s.putPlan(swarmId, planDraft);

        // --- Spawn @case-<k> workers and execute bounded concurrent peer review ---
        for (let i = 0; i < batch.length; i++) {
          const workerName = `case-${i + 1}`;
          await spawnMemberDirect(s, swarmId, {
            name: workerName,
            role: 'worker',
            model: cfgPair.primary.model,
            providerPreset: cfgPair.primary.presetId,
            baseUrl: cfgPair.primary.baseUrl,
            workspaceMode: 'share',
            channels: ['main', 'cases'],
            briefText: `Analyze ${batch[i].id} strictly from exact-edition excerpts and #cases linter advisories; submit JSON for @verifier peer review.`,
          });
          await appendControl(s, swarmId, {
            op: 'subscribe',
            channel: 'cases',
            member: workerName,
            prev: ['main'],
            next: ['main', 'cases'],
          });
        }

        const caseLedger = await runWithConcurrency(batch, concurrency, async (caseItem, idx) => {
          const workerName = `case-${idx + 1}`;
          const task = tasks[idx];
          task.status = 'running';
          task.updatedAt = new Date().toISOString();

          const advisories = advisoriesByCaseId.get(caseItem.id) || [];
          const highAdvisories = advisories.filter(a => a.severity === 'HIGH');
          const casePayload = prepareColdCasePromptPayload([caseItem])[0];

          const workerSys = buildSwarmWorkerSystemPrompt(workerName);

          const verifierSys = buildSwarmVerifierSystemPrompt();

          let workerVerdict = null;
          let workerCheck = { ok: false, verifiedClaims: [], scopeFlags: [], rejectedCitationCount: 0 };
          let verifierVerdict = null;
          let verifierCheck = { ok: false, verifiedClaims: [], scopeFlags: [], rejectedCitationCount: 0 };
          let terminalReason = null;
          let feedbackForWorker = '';
          let peerRoundsUsed = 0;

          for (let round = 0; round < maxPeerRounds; round++) {
            peerRoundsUsed = round + 1;
            const snapCheck = await s.getSnapshot(swarmId);
            const workerRec = (snapCheck?.members || []).find(m => m.name === workerName);
            const wState = workerRec ? stateOf(workerRec) : 'killed';
            if (
              wState === 'killed' ||
              (workerRec?.stopped_reason && TERMINAL_UNRESOLVED_REASONS.has(workerRec.stopped_reason))
            ) {
              terminalReason = wState === 'killed' ? 'KILLED' : workerRec.stopped_reason;
              break;
            }
            if (pausedSwarms.has(swarmId)) {
              terminalReason = 'USER_PAUSED';
              break;
            }

            const workerUser =
              `Case Input JSON: ${JSON.stringify(casePayload)}\n` +
              `Docs Linter Advisories JSON: ${JSON.stringify(advisories)}\n` +
              (feedbackForWorker
                ? `Verifier Challenge (Round ${round}): ${neutralizeUntrustedMentions(feedbackForWorker)}\nAddress every rejected citation or unrefuted HIGH linter contradiction.\n${buildSwarmEnumReminderText()}\nReturn ONLY a single valid JSON object matching the schema.`
                : 'Submit your grounded JSON assessment.');

            const wRes = await callRoleModelWithLoop({
              s,
              swarmId,
              memberName: workerName,
              role: 'CASE_WORKER',
              cfg: cfgPair.primary,
              key: cfgPair.primaryApiKey,
              systemPrompt: workerSys,
              userPrompt: workerUser,
              signal,
              ledger: llmLedger,
              iteration: round,
            });
            if (!wRes.ok) {
              terminalReason =
                wRes.errorCode === 'QUOTA_EXHAUSTED'
                  ? 'QUOTA_EXHAUSTED'
                  : wRes.errorCode === 'CANCELLED'
                  ? 'ERROR'
                  : 'ERROR';
              break;
            }

            workerVerdict = normalizeRoleVerdict(wRes.data, caseItem, workerName);
            workerCheck = verifyCaseClaimsAgainstEvidence(
              caseItem,
              workerVerdict.claims,
              officialDocsByDigest
            );
            const survivingWorkerClaims = buildValidCitationsOnlyForVerifier(
              workerCheck.verifiedClaims
            );

            await postSystemMessage(
              s,
              swarmId,
              workerName,
              `@verifier Round ${round + 1} for ${caseItem.id}: action=${workerVerdict.writerAction}, survivingClaims=${survivingWorkerClaims.length}/${workerCheck.verifiedClaims.length}, rejectedCitations=${workerCheck.rejectedCitationCount}.`,
              { channel: 'cases' }
            );

            // Check worker surviving quotes + unrefuted HIGH contradictions deterministically before verifier turn.
            const rejectedQuoteReasons = workerCheck.verifiedClaims
              .flatMap(vc => vc.rejectedCitations || [])
              .map(rc => `${rc.evidenceId}:${rc.reason}`);
            const highBlockers =
              workerVerdict.writerAction === 'NO_CHANGE'
                ? highAdvisories.filter(
                    adv =>
                      !validateHighLinterRefutation(adv, workerVerdict.linterResponses, caseItem)
                        .refuted
                  )
                : [];

            // Cross-model @verifier sees STRICTLY surviving validCitations[] only!
            const verifierUser =
              `Frozen Case Input JSON: ${JSON.stringify(casePayload)}\n` +
              `Docs Linter Advisories JSON: ${JSON.stringify(advisories)}\n` +
              `Worker Proposed Claims (surviving validCitations ONLY): ${JSON.stringify(survivingWorkerClaims)}\n` +
              `Worker Proposed Action: ${workerVerdict.writerAction}\n` +
              `Return ONLY your independent JSON verdict.`;

            const vRes = await callRoleModelWithLoop({
              s,
              swarmId,
              memberName: 'verifier',
              role: 'VERIFIER',
              cfg: cfgPair.verifier,
              key: cfgPair.verifierApiKey,
              systemPrompt: verifierSys,
              userPrompt: verifierUser,
              signal,
              ledger: llmLedger,
              iteration: round,
            });
            if (!vRes.ok) {
              terminalReason =
                vRes.errorCode === 'QUOTA_EXHAUSTED' ? 'QUOTA_EXHAUSTED' : 'ERROR';
              break;
            }
            verifierVerdict = normalizeRoleVerdict(vRes.data, caseItem, 'verifier');
            verifierCheck = verifyCaseClaimsAgainstEvidence(
              caseItem,
              verifierVerdict.claims,
              officialDocsByDigest
            );
            const verifierHighBlockers =
              verifierVerdict.writerAction === 'NO_CHANGE'
                ? highAdvisories.filter(
                    adv =>
                      !validateHighLinterRefutation(adv, verifierVerdict.linterResponses, caseItem)
                        .refuted
                  )
                : [];

            const combinedBlockers = [...highBlockers, ...verifierHighBlockers];
            const workerHasExact = workerCheck.verifiedClaims.some(
              vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
            );
            const verifierHasExact = verifierCheck.verifiedClaims.some(
              vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
            );

            // Challenge on unrefuted HIGH contradictions or missing surviving citation!
            if (combinedBlockers.length > 0 && round + 1 < maxPeerRounds) {
              const blockerMsg = combinedBlockers
                .map(b => `${b.ruleId} on ${b.evidenceId} (${b.sectionHeading})`)
                .join('; ');
              feedbackForWorker = `Cannot accept NO_CHANGE while HIGH linter contradiction(s) remain unrefuted: ${blockerMsg}. Re-inspect those exact sections or provide a verbatim same-block NOT_APPLICABLE refutationQuote.`;
              await postSystemMessage(
                s,
                swarmId,
                'verifier',
                `@${workerName} Challenge on ${caseItem.id}: ${feedbackForWorker}`,
                { channel: 'cases' }
              );
              continue;
            }

            if (
              (!workerHasExact || !verifierHasExact || rejectedQuoteReasons.length > 0) &&
              round + 1 < maxPeerRounds &&
              (!workerHasExact || !verifierHasExact)
            ) {
              feedbackForWorker = `Citation verification rejected: ${rejectedQuoteReasons.join(', ') || 'missing surviving exact-edition quote'}. Re-quote verbatim (>=16 chars, >=3 tokens or dot-method call).`;
              await postSystemMessage(
                s,
                swarmId,
                'verifier',
                `@${workerName} Quote challenge on ${caseItem.id}: ${feedbackForWorker}`,
                { channel: 'cases' }
              );
              continue;
            }

            if (
              workerVerdict.writerAction === verifierVerdict.writerAction &&
              workerHasExact &&
              verifierHasExact &&
              combinedBlockers.length === 0
            ) {
              await postSystemMessage(
                s,
                swarmId,
                'verifier',
                `@${workerName} Sign-off on ${caseItem.id}: converged ${workerVerdict.writerAction} (round ${round + 1}).`,
                { channel: 'cases' }
              );
              break;
            }
          }

          // Final deterministic coordinator adjudication for this case!
          const allVerified = [];
          const seenText = new Set();
          for (const vc of [
            ...(verifierCheck.verifiedClaims || []),
            ...(workerCheck.verifiedClaims || []),
          ]) {
            if (!vc.quotesValid) continue;
            const k = vc.text.toLowerCase();
            if (seenText.has(k)) continue;
            seenText.add(k);
            allVerified.push(vc);
          }

          const workerHasExact = (workerCheck.verifiedClaims || []).some(
            vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
          );
          const verifierHasExact = (verifierCheck.verifiedClaims || []).some(
            vc => vc.quotesValid && (vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation)
          );
          const remainingHighBlockers = highAdvisories.filter(
            adv =>
              !validateHighLinterRefutation(adv, workerVerdict?.linterResponses, caseItem)
                .refuted &&
              !validateHighLinterRefutation(adv, verifierVerdict?.linterResponses, caseItem)
                .refuted
          );

          let finalDisposition = 'UNRESOLVED';
          let finalHumanFindApply = 'INSUFFICIENT_EVIDENCE';
          let finalAnswerability = 'INSUFFICIENT';
          let primaryTheme = 'UNRESOLVED_EVIDENCE_GAP';
          let gateReason = '';

          if (terminalReason) {
            finalDisposition = 'UNRESOLVED';
            gateReason = `Coordinator released @${workerName} as UNRESOLVED (${terminalReason}).`;
            releaseTaskAsUnresolved(tasks, caseItem.id, terminalReason, gateReason);
            await postSystemMessage(
              s,
              swarmId,
              'coordinator',
              `Released ${caseItem.id} (@${workerName}) as UNRESOLVED due to ${terminalReason}.`,
              { channel: 'cases' }
            );
          } else if (!isAdjudicableEvidence(caseItem) || caseItem.ambiguousPlatform) {
            finalDisposition = 'UNRESOLVED';
            finalHumanFindApply = 'APPLICABILITY_UNCLEAR';
            finalAnswerability = allVerified.length > 0 ? 'PARTIAL' : 'INSUFFICIENT';
            gateReason = 'Edition/platform family unverified; capped at UNRESOLVED.';
            task.status = 'done';
          } else if (
            workerVerdict?.writerAction === 'REVIEW_CANDIDATE' &&
            verifierVerdict?.writerAction === 'REVIEW_CANDIDATE' &&
            workerHasExact &&
            verifierHasExact
          ) {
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
                : remainingHighBlockers.length > 0
                ? 'CONTRACT_TERMINOLOGY_CONSISTENCY'
                : 'TASK_PATH_FINDABILITY';
            gateReason =
              'Swarm worker and independent verifier converged on documentation review candidate with surviving validCitations[].';
            task.status = 'done';
          } else if (
            workerVerdict?.writerAction === 'NO_CHANGE' &&
            verifierVerdict?.writerAction === 'NO_CHANGE' &&
            workerHasExact &&
            verifierHasExact &&
            remainingHighBlockers.length === 0
          ) {
            finalDisposition = 'NO_CHANGE_CANDIDATE';
            finalHumanFindApply = 'DIRECT_AND_COMPLETE';
            finalAnswerability =
              workerVerdict.answerability === 'COMPLETE' &&
              verifierVerdict.answerability === 'COMPLETE'
                ? 'COMPLETE'
                : 'PARTIAL';
            primaryTheme = 'NO_DOCUMENTATION_CHANGE_NEEDED';
            gateReason =
              'Swarm worker and independent verifier confirmed exact-edition guidance suffices with zero unrefuted HIGH linter contradictions.';
            task.status = 'done';
          } else {
            finalDisposition = 'UNRESOLVED';
            finalHumanFindApply = verifierVerdict?.humanFindApply || 'INSUFFICIENT_EVIDENCE';
            finalAnswerability =
              workerVerdict?.answerability !== 'INSUFFICIENT' &&
              verifierVerdict?.answerability !== 'INSUFFICIENT'
                ? 'PARTIAL'
                : 'INSUFFICIENT';
            gateReason =
              remainingHighBlockers.length > 0
                ? `Blocked NO_CHANGE due to unrefuted HIGH linter finding(s): ${remainingHighBlockers.map(b => `${b.ruleId}@${b.evidenceId}`).join(', ')}.`
                : `Conservative abstention after ${peerRoundsUsed} peer round(s) (${workerVerdict?.writerAction || 'NONE'} vs ${verifierVerdict?.writerAction || 'NONE'}).`;
            task.status = 'done';
          }

          task.disposition = finalDisposition;
          task.updatedAt = new Date().toISOString();

          const rejectedCitations = [
            ...(workerCheck.verifiedClaims || []).flatMap(vc => vc.rejectedCitations || []),
            ...(verifierCheck.verifiedClaims || []).flatMap(vc => vc.rejectedCitations || []),
          ];

          return {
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
            archiveRedirectNotice: Boolean(caseItem.archiveRedirectNotice),
            archiveTargetDomain: caseItem.archiveTargetDomain || null,
            hasExactEditionEvidence: caseItem.hasExactEditionEvidence,
            ambiguousPlatform: caseItem.ambiguousPlatform,
            uninspectedSectionCount: caseItem.uninspectedSectionCount || 0,
            evidence: caseItem.evidence,
            analystAssessment: workerVerdict,
            goldfishAssessment: verifierVerdict,
            verifiedClaims: allVerified,
            rejectedClaimCount:
              (workerCheck.verifiedClaims || []).filter(x => !x.quotesValid).length +
              (verifierCheck.verifiedClaims || []).filter(x => !x.quotesValid).length,
            rejectedCitationCount: rejectedCitations.length,
            rejectedCitations,
            scopeFlagCount:
              (workerCheck.scopeFlags?.length || 0) + (verifierCheck.scopeFlags?.length || 0),
            linterAdvisories: advisories,
            finalDisposition,
            humanFindApply: finalHumanFindApply,
            answerability: finalAnswerability,
            primaryTheme,
            cautiousAnswer:
              verifierVerdict?.schemaValid && verifierVerdict.cautiousAnswer
                ? verifierVerdict.cautiousAnswer
                : workerVerdict?.cautiousAnswer || 'Unresolved after swarm review.',
            missingContext:
              verifierVerdict?.missingContext ||
              workerVerdict?.missingContext ||
              'Exact runtime verification context.',
            gateReason,
            writerGuidance: '',
            proposedRevisionDraft: null,
          };
        });

        // --- @patterns phase ---
        const patterns = synthesizeCrossCasePatterns(caseLedger, []);
        await postSystemMessage(
          s,
          swarmId,
          'patterns',
          `Cross-case summary: ${patterns.reviewCandidateCount} review candidate(s), ${patterns.noChangeCount} negative control(s), ${patterns.unresolvedCount} unresolved, ${patterns.establishedCandidatePatterns} pattern candidate(s).`,
          { channel: 'main' }
        );

        // --- Writer synthesis + Post-Writer Provenance Gate ---
        const writerOutput = buildDeterministicWriterReport(
          caseLedger,
          patterns,
          cfgPair.primary.model
        );
        const quarantinedDrafts = [];
        let verifiedDraftCount = 0;
        const finalizedLedger = caseLedger.map(entry => {
          const fb = writerOutput.caseNarratives.find(n => n.id === entry.id);
          let finalDraft = null;
          if (fb?.proposedRevisionDraft) {
            const check = verifyProposedRevisionDraft(
              entry,
              fb.proposedRevisionDraft,
              officialDocsByDigest
            );
            if (check.valid) {
              finalDraft = check.draft;
              verifiedDraftCount += 1;
            } else {
              quarantinedDrafts.push({ caseId: entry.id, reason: check.reason });
            }
          }
          return {
            ...entry,
            writerGuidance: fb?.writerGuidance || '',
            proposedRevisionDraft: finalDraft,
          };
        });
        const finalPatterns = synthesizeCrossCasePatterns(finalizedLedger, []);
        const writerReport = {
          synthesizedBy: writerOutput.synthesizedBy,
          executiveSummary: writerOutput.executiveSummary,
          verifiedDraftCount,
          quarantinedDrafts,
          generatedAt: new Date().toISOString(),
        };

        // Update final plan.json
        planDraft.status = 'completed';
        planDraft.threads = buildPlanThreadsFromTasks(
          [
            { id: 'review', label: 'Review & Verify', title: 'Review & Verify', taskIds: tasks.map(t => t.id), status: 'done', progress: 1 },
          ],
          tasks
        );
        planDraft.updated_at = new Date().toISOString();
        await s.putPlan(swarmId, planDraft);
        await s.setSwarmStatus(swarmId, 'completed');

        await s.setMeta(swarmId, 'docsLintSummary', docsLintSummary);
        await s.setMeta(swarmId, 'bridgeState', {
          caseLedger: finalizedLedger,
          patterns: finalPatterns,
          writerReport,
          batch,
          skippedCases: built.skipped,
          llmLedger,
          verifiedByCrossModel: cfgPair.isCrossModel,
          providerSnapshot: cfgPair.primary,
        });

        // Strict coordinator "[done] " message stops @monitor cleanly!
        const doneMsg = `[done] Swarm completed ${finalizedLedger.length} case(s): ${finalPatterns.reviewCandidateCount} candidate(s), ${finalPatterns.noChangeCount} negative control(s), ${finalPatterns.unresolvedCount} unresolved; ${verifiedDraftCount} verified revision draft(s).`;
        await postSystemMessage(s, swarmId, 'coordinator', doneMsg, { channel: 'main' });
        monitor.stop();

        const finalSnap = await emitSnapshot(s, swarmId);
        const runRecord = bridgeSwarmToRunRecord(
          finalSnap,
          {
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
              forumUrls: cleanForumUrls,
              officialUrls: cleanOfficialUrls,
              adHocQuestions: normalizedAdHoc,
              resolvedForumVersionsByUrl,
            },
            status: 'COMPLETED_PENDING_HUMAN_REVIEW',
            caseLedger: finalizedLedger,
            patterns: finalPatterns,
            writerReport,
            batch,
            skippedCases: built.skipped,
            llmLedger,
            verifiedByCrossModel: cfgPair.isCrossModel,
          },
          { bundleAvailable: Boolean(finalSnap) }
        );

        return { ok: true, data: { swarmId, runRecord, snapshot: finalSnap } };
      } catch (err) {
        monitor.stop();
        return {
          ok: false,
          errorCode: signal.aborted ? 'CANCELLED' : 'SWARM_RUNTIME_ERROR',
          error: scrub(String(err?.message || 'Swarm execution failed')),
        };
      } finally {
        monitor.dispose();
        activeMonitors.delete(swarmId);
        activeControllers.delete(swarmId);
      }
    },

    async sendUserMessage({ swarmId, text, channel = 'main' }) {
      const s = await ensureStore();
      const cleaned = scrub(String(text || '').trim());
      if (!cleaned) return { ok: false, errorCode: 'EMPTY_MESSAGE', error: 'Message text is required.' };
      return postSystemMessage(s, swarmId, 'user', cleaned, { channel });
    },

    async sendDirectMessage({ swarmId, memberName, text }) {
      const s = await ensureStore();
      const cleaned = scrub(String(text || '').trim());
      if (!cleaned) {
        return { ok: false, errorCode: 'EMPTY_DM', error: 'Direct message text is required.' };
      }
      // Private off-board DM: strictly written to transcripts, NEVER onto the board!
      await s.appendTranscriptTurn(swarmId, memberName, {
        role: 'user_dm',
        private: true,
        content: cleaned,
        time: formatLocalTimestamp(),
      });
      const qt = await getQuotaTracker(swarmId, s);
      const anchors = (await s.getMeta(swarmId, 'quotaPauseAnchors')) || {};
      const anchor = anchors[memberName] || null;
      if (anchor) {
        if (qt.canResume(memberName, { trigger: 'user_dm' })) {
          await qt.clearPause(memberName);
        }
      }
      if (wakeEngine) {
        wakeEngine.wakeMember(memberName, {
          clearQuota: Boolean(anchor),
          trigger: 'user_dm',
          resumeSeq: anchor?.pausedAtSeq ?? null,
        });
      }
      return { ok: true, data: { swarmId, memberName, resumeSeq: anchor?.pausedAtSeq ?? null } };
    },

    async switchMemberModel({
      swarmId,
      name,
      model,
      providerPreset,
      baseUrl,
      apiKeyForNewPreset = '',
    }) {
      const s = await ensureStore();
      if (typeof apiKeyForNewPreset === 'string' && apiKeyForNewPreset.trim().length >= 8) {
        runtimeSecrets.add(apiKeyForNewPreset.trim());
      }
      const toolCtx = await buildToolContext(s, swarmId, 'coordinator');
      const res = await executeSwarmTool(toolCtx, 'swarm', {
        action: 'model',
        name,
        model,
        providerPreset,
        baseUrl,
        apiKeyForNewPreset,
      });
      if (!res?.ok) return res;

      const qt = await getQuotaTracker(swarmId, s);
      const anchors = (await s.getMeta(swarmId, 'quotaPauseAnchors')) || {};
      const anchor = anchors[name] || null;
      if (anchor && qt.canResume(name, { trigger: 'model_switch', newModel: model, newBaseUrl: baseUrl })) {
        await qt.clearPause(name);
        if (wakeEngine) {
          wakeEngine.wakeMember(name, {
            clearQuota: true,
            trigger: 'model_switch',
            resumeSeq: anchor.pausedAtSeq ?? null,
          });
        }
      }
      return res;
    },

    pauseSwarm(swarmId) {
      pausedSwarms.add(swarmId);
      const monitor = activeMonitors.get(swarmId);
      if (monitor) monitor.stop();
      return { ok: true, data: { swarmId, paused: true } };
    },

    resumeSwarm(swarmId) {
      pausedSwarms.delete(swarmId);
      const monitor = activeMonitors.get(swarmId);
      if (monitor) monitor.start();
      return { ok: true, data: { swarmId, paused: false } };
    },

    cancelSwarm(swarmId) {
      pausedSwarms.add(swarmId);
      const monitor = activeMonitors.get(swarmId);
      if (monitor) {
        monitor.dispose();
        activeMonitors.delete(swarmId);
      }
      const ctl = activeControllers.get(swarmId);
      if (ctl) {
        ctl.abort(new Error('Swarm cancelled by user'));
        activeControllers.delete(swarmId);
      }
      return { ok: true, data: { swarmId, cancelled: true } };
    },

    async pauseMember(swarmId, name, reason = 'USER_PAUSED') {
      const s = await ensureStore();
      if (wakeEngine) wakeEngine.pauseMember(name, reason);
      await s.updateMember(swarmId, name, m => ({
        ...m,
        stopped_reason: reason,
        wake_mode: 'mentions',
      }));
      return { ok: true, data: { swarmId, name, stopped_reason: reason } };
    },

    async wakeMember(swarmId, name) {
      const s = await ensureStore();
      if (wakeEngine) wakeEngine.wakeMember(name, { clearQuota: false, trigger: 'manual' });
      await s.updateMember(swarmId, name, m => ({
        ...m,
        stopped_reason: m.paused_for_quota ? m.stopped_reason : null,
        wake_mode: 'mentions',
      }));
      return { ok: true, data: { swarmId, name, awake: true } };
    },

    async killMember(swarmId, name, reason = 'USER_KILLED') {
      const s = await ensureStore();
      const toolCtx = await buildToolContext(s, swarmId, 'coordinator');
      const res = await executeSwarmTool(toolCtx, 'swarm', {
        action: 'kill',
        name,
        reason,
      });
      if (res?.ok && wakeEngine) {
        wakeEngine.pauseMember(name, 'KILLED');
      }
      return res;
    },

    dispose() {
      for (const mon of activeMonitors.values()) mon.dispose();
      activeMonitors.clear();
      for (const ctl of activeControllers.values()) {
        ctl.abort(new Error('Swarm runtime disposed'));
      }
      activeControllers.clear();
    },
  };
}
