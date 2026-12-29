// Client Report, 12-Column CSV, and Spec-Compliant 3-Sheet Native OOXML (.xlsx) Exporter.
// Resolves all 7 OOXML hazards audited in HC-09: >26 col naming, 12-col auto-filter,
// conditional <hyperlinks> & rels, #anchor TechDocs URLs, non-overlapping rId1..rId4,
// ECMA-376 _x005F_xHHHH_ escaping, <=32K cell safe bound, and formula-prefix protection.

import { csvCell } from './client-export.js';
import {
  CANONICAL_DRAFT_PREFIX,
  buildVocabularyMismatchTable,
  classifyEditTier,
  classifyLiveStatus,
  computeEffectiveCaseDisposition,
  extractVocabularyMismatches,
  getCanonicalPatternSummary,
  getEffectiveProposedWording,
  getEffectiveReplyText,
  isAdHocSourceUrl,
  isAdjudicableEvidence,
  isTimedOutRetryEntry,
  synthesizeCrossCasePatterns,
} from './domain-skills.mjs';
import {
  formatHumanDisposition,
  formatHumanEditionLabel,
  formatHumanPatternRow,
  formatHumanRunStatus,
  formatPlainVerificationNote,
  sanitizeVisibleDisplayText,
} from './universe-model.mjs';

export {
  buildVocabularyMismatchTable,
  classifyEditTier,
  classifyLiveStatus,
  extractVocabularyMismatches,
  getCanonicalPatternSummary,
  isTimedOutRetryEntry,
};

export const CLIENT_CSV_COLUMNS = Object.freeze([
  'Question Title',
  'Product & Version',
  'Outcome',
  'Recurring Pattern?',
  'Plain-English Cause',
  'Suggested Doc Edit',
  'Before Excerpt',
  'Ready Forum Reply',
  'Question for Engineering',
  'Official TechDocs Link',
  'Forum Post Link',
  'Review Status',
  'Live Status',
  'Edit Tier',
]);

const LIVE_STATUS_LABELS = Object.freeze({
  LIVE_BROKEN: 'Live — Needs Fix',
  FIXED_LIVE: 'Fixed Live',
  ARCHIVE_STUB: 'Archive / Redirect Stub',
  CONTROL: 'Clean Control',
  UNKNOWN: 'Pending Review',
});

const EDIT_TIER_LABELS = Object.freeze({
  BLOCKING: 'Blocking',
  CLARITY: 'Clarity',
  NO_CHANGE: 'No Change',
});

export function formatHumanLiveStatus(status) {
  return LIVE_STATUS_LABELS[String(status || '').trim().toUpperCase()] || 'Pending Review';
}

export function formatHumanEditTier(tier) {
  return EDIT_TIER_LABELS[String(tier || '').trim().toUpperCase()] || 'No Change';
}

function stripInternalHashIds(rawText) {
  return String(rawText ?? '')
    .replace(/\bADHOC-REAL-[A-Za-z0-9_-]+\b/gi, '')
    .replace(/\bADHOC-[A-Za-z0-9_-]+\b/gi, '')
    .replace(/\bF-[0-9a-f]{6,}\b/gi, '')
    .replace(/\bswarm-run-[0-9a-f-]{8,}\b/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function formatDeveloperFacingReply({ cleanAnswer, editionDisplay, safeLink, missingContext, eff, timedOut, answerability }) {
  if (timedOut) {
    return 'Retry needed: this automated check timed out before confirming exact-version official guidance.';
  }
  if (eff?.effectiveDisposition === 'UNRESOLVED' || answerability === 'INSUFFICIENT') {
    const ask = sanitizeVisibleDisplayText(missingContext || 'device model, OS build, and product version');
    return `Hi — to give you exact steps, could you confirm your ${ask}?`;
  }
  let body = sanitizeVisibleDisplayText(cleanAnswer || '');
  // Rewrite writer-internal phrasing into direct developer-facing reply copy
  body = body
    .replace(/^This\s+TechDocs\s+page\s+has\s+a\s+bug[:.,]?\s*/i, '')
    .replace(/^Documentation\s+review\s+candidate[:.,]?\s*/i, '')
    .replace(/^Suggested\s+doc\s+fix[:.,]?\s*/i, '')
    .trim();
  if (!body) {
    body = `Check the official ${editionDisplay || 'Zebra TechDocs'} section linked below for the verified procedure.`;
  }
  const hasEdition = editionDisplay && body.toLowerCase().includes(editionDisplay.toLowerCase());
  const framed =
    /^hi\b|^to\s+(?:fix|resolve|configure|check|use)\b|^on\s+/i.test(body)
      ? body
      : hasEdition
      ? `To resolve this, ${body.charAt(0).toLowerCase()}${body.slice(1)}`
      : `To resolve this on ${editionDisplay || 'your Zebra version'}, ${body.charAt(0).toLowerCase()}${body.slice(1)}`;
  if (!safeLink || framed.includes(safeLink)) return framed;
  return `${framed} (Official guide: ${safeLink})`;
}

export function buildExportSlug(run, { fallbackTopic = 'zebra-techdocs-audit' } = {}) {
  const dateSource = run?.createdAt || run?.updatedAt || new Date().toISOString();
  const parsedDate = new Date(dateSource);
  const datePrefix = Number.isFinite(parsedDate.getTime())
    ? parsedDate.toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const rawGoal = String(run?.goal || fallbackTopic)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
    .replace(/-+$/g, '');
  const topicSlug = rawGoal || fallbackTopic;
  const rawId = String(run?.runId || run?.swarmSummary?.swarmId || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const id8 = rawId.length >= 8 ? rawId.slice(-8) : (rawId || 'localrun').padStart(8, '0').slice(-8);
  return `${datePrefix}-${topicSlug}-${id8}`;
}

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const NS_OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const utf8Enc = new TextEncoder();

export function excelColName(zeroBasedIndex) {
  if (!Number.isInteger(zeroBasedIndex) || zeroBasedIndex < 0) {
    throw new Error('Invalid column index');
  }
  let n = zeroBasedIndex + 1;
  let name = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

export function sanitizeExcelCellString(rawValue, { protectFormula = true } = {}) {
  let s = String(rawValue ?? '');
  // Strip illegal XML 1.0 control code points (keep TAB=9, LF=10, CR=13)
  s = [...s]
    .filter(ch => {
      const cp = ch.codePointAt(0);
      return (
        cp === 9 ||
        cp === 10 ||
        cp === 13 ||
        (cp >= 32 && !(cp >= 0xd800 && cp <= 0xdfff) && cp !== 0xfffe && cp !== 0xffff)
      );
    })
    .join('');

  // Formula-injection protection matching csvCell
  if (protectFormula && (/^[\s\uFEFF]*[=+\-@]/u.test(s) || /^[\t\r\n]/u.test(s))) {
    s = "'" + s;
  }

  // ECMA-376 ST_Xstring escape for literal _xHHHH_ (e.g. GS1 _x001d_ in DataWedge docs!)
  s = s.replace(/_x([0-9a-fA-F]{4})_/g, '_x005F_x$1_');

  // Bound strictly below Excel's 32,767 UTF-16 code unit limit without splitting surrogate pairs
  if (s.length > 32000) {
    let cut = 31920;
    const prevCode = s.charCodeAt(cut - 1);
    if (prevCode >= 0xd800 && prevCode <= 0xdbff) cut -= 1;
    s = s.slice(0, cut) + '\n[TRUNCATED FOR EXCEL 32K CELL LIMIT — SEE JSON/MD]';
  }
  return s;
}

export function xmlEscape(rawValue) {
  return String(rawValue ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
    .replaceAll('\r', '&#13;');
}

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function concatBytes(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function makeZipHeader(byteLength, writer) {
  const arr = new Uint8Array(byteLength);
  const view = new DataView(arr.buffer);
  writer(
    (idx, val) => view.setUint16(idx, val, true),
    (idx, val) => view.setUint32(idx, val, true)
  );
  return arr;
}

function zipStore(fileMap) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const entries = Object.entries(fileMap);

  for (const [name, content] of entries) {
    const keyBytes = utf8Enc.encode(name);
    const dataBytes = utf8Enc.encode(content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;
    const localHdr = makeZipHeader(30, (u16, u32) => {
      u32(0, 0x04034b50);
      u16(4, 20);
      u16(12, 0x21);
      u32(14, crc);
      u32(18, size);
      u32(22, size);
      u16(26, keyBytes.length);
    });
    localParts.push(localHdr, keyBytes, dataBytes);

    const centralHdr = makeZipHeader(46, (u16, u32) => {
      u32(0, 0x02014b50);
      u16(4, 20);
      u16(6, 20);
      u16(14, 0x21);
      u32(16, crc);
      u32(20, size);
      u32(24, size);
      u16(28, keyBytes.length);
      u32(42, offset);
    });
    centralParts.push(centralHdr, keyBytes);
    offset += localHdr.length + keyBytes.length + size;
  }

  const centralDir = concatBytes(centralParts);
  const endHdr = makeZipHeader(22, (u16, u32) => {
    u32(0, 0x06054b50);
    u16(8, entries.length);
    u16(10, entries.length);
    u32(12, centralDir.length);
    u32(16, offset);
  });
  return concatBytes([...localParts, centralDir, endHdr]);
}

function isCustomDocsCaseEntry(c) {
  if (!c || typeof c !== 'object') return false;
  return (
    c.product === 'custom-docs' ||
    c.reportedProduct === 'custom-docs' ||
    c.productSlug === 'custom-docs' ||
    (Array.isArray(c.evidence) && c.evidence.some((e) => e?.product === 'custom-docs'))
  );
}

function validateSafeTechDocsHyperlink(rawUrl, { allowUniversalHttps = false } = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const u = new URL(rawUrl.trim());
    if (
      u.protocol !== 'https:' ||
      (!allowUniversalHttps && u.hostname !== 'techdocs.zebra.com') ||
      u.username ||
      u.password ||
      u.port ||
      (u.hostname === 'techdocs.zebra.com' && u.search)
    ) {
      return null;
    }
    if (u.hash && !/^#[A-Za-z0-9_.:-]+$/.test(u.hash)) {
      u.hash = '';
    }
    return u.href;
  } catch {
    return null;
  }
}

function stripDraftPrefix(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  if (s.startsWith(CANONICAL_DRAFT_PREFIX)) {
    return s.slice(CANONICAL_DRAFT_PREFIX.length).trim();
  }
  return s.replace(/^\[DRAFT[^\]]*\]\s*/i, '').trim();
}

function formatPlainReviewStatus(eff, timedOut = false) {
  if (timedOut) {
    return 'Timed Out — Retry Needed';
  }
  if (eff?.humanReviewed) {
    const map = {
      APPROVE_CANDIDATE: 'Reviewer Approved',
      RETAIN_CURRENT_DOCS: 'Reviewer Confirmed Docs Clear',
      NEEDS_ENGINEERING_CHECK: 'Needs Engineering Check',
      DEFER_INSUFFICIENT: 'Deferred — Needs Device Info',
      REOPEN_DOC_REVIEW: 'Reopened for Review',
    };
    const base = map[eff.humanDecision] || 'Reviewer Updated';
    return eff.humanNote ? `${base}: ${sanitizeVisibleDisplayText(eff.humanNote)}` : base;
  }
  if (eff?.effectiveDisposition === 'NO_CHANGE_CANDIDATE') {
    return 'Docs Clear — No Edit Needed';
  }
  if (eff?.effectiveDisposition === 'UNRESOLVED') {
    return 'Held — Needs Device Info';
  }
  return 'Pending Maintainer Review';
}

function buildPatternLookup(patterns) {
  const byCaseId = new Map();
  for (const p of patterns?.patterns || []) {
    if (p.patternScope === 'NO_PATTERN_ESTABLISHED' || (p.independentCaseCount || 0) < 2) continue;
    const hp = formatHumanPatternRow(p);
    const label = `Yes — ${hp.themeLabel} (${hp.caseCount} questions)`;
    for (const cid of p.supportingCaseIds || []) {
      byCaseId.set(cid, label);
    }
  }
  return byCaseId;
}

function buildClientMatrixRows(run) {
  const ledger = run?.caseLedger || [];
  const humanReviews = run?.humanReviews || [];
  const patterns = synthesizeCrossCasePatterns(ledger, humanReviews);
  const patternByCaseId = buildPatternLookup(patterns);

  return ledger.map(c => {
    const eff = computeEffectiveCaseDisposition(c, humanReviews);
    const timedOut = eff.effectiveDisposition === 'UNRESOLVED' && isTimedOutRetryEntry(c);
    const effectiveDispKey = timedOut ? 'TIMED_OUT_RETRY' : eff.effectiveDisposition;
    const disp = formatHumanDisposition(effectiveDispKey);
    const liveStatus = classifyLiveStatus({ ...c, effectiveDisposition: eff.effectiveDisposition });
    const editTier = classifyEditTier(c, effectiveDispKey);
    const draftTargetClean = String(c.proposedRevisionDraft?.targetUrl || '').split('#')[0];
    const validCitations = (c.verifiedClaims || []).flatMap(vc =>
      (vc.citations || []).filter(cit => cit.valid)
    );
    const citedEvId = validCitations.find(cit => isAdjudicableEvidence(cit))?.evidenceId;
    const primaryEv =
      (draftTargetClean
        ? (c.evidence || []).find(
            e =>
              isAdjudicableEvidence(e) &&
              String(e.url || '').split('#')[0] === draftTargetClean
          )
        : null) ||
      (citedEvId ? (c.evidence || []).find(e => e.id === citedEvId) : null) ||
      (c.evidence || []).find(e => isAdjudicableEvidence(e)) ||
      c.evidence?.[0] ||
      null;
    const isCustomCase = isCustomDocsCaseEntry(c);
    const targetUrlCandidate = c.proposedRevisionDraft?.targetUrl || primaryEv?.url || '';
    const safeLink = targetUrlCandidate
      ? validateSafeTechDocsHyperlink(targetUrlCandidate, { allowUniversalHttps: isCustomCase })
      : null;
    const isAdHoc = isAdHocSourceUrl(c.forum_url);

    const questionTitle = sanitizeVisibleDisplayText(
      c.title || (isAdHoc ? 'Direct TechDocs Audit' : 'Public Developer Question')
    ).slice(0, 180);

    const rawEdition = String(c.edition || '').trim();
    const formulaPrefixMatch = /^([\s\uFEFF]*[=+\-@]\S*\s*)/.exec(rawEdition);
    const editionDisplay = formulaPrefixMatch
      ? `${formulaPrefixMatch[1]}${formatHumanEditionLabel(rawEdition.slice(formulaPrefixMatch[1].length))}`.trim()
      : formatHumanEditionLabel(rawEdition) || 'Official TechDocs Check';

    const outcomeLabel = disp.label;
    const recurringPattern = patternByCaseId.get(c.id) || 'Single question';

    const causeParts = [];
    if (timedOut) {
      causeParts.push(
        `AI worker check timed out or hit a runtime limit (${sanitizeVisibleDisplayText(c.terminalReason || 'ERROR')}) — retry this case rather than asking the developer for device info.`
      );
    } else if (c.writerGuidance) {
      causeParts.push(sanitizeVisibleDisplayText(c.writerGuidance));
    } else if (c.gateReason) {
      causeParts.push(formatPlainVerificationNote(c.gateReason));
    }
    if (c.proposedRevisionDraft?.nonCausalityNote) {
      causeParts.push(sanitizeVisibleDisplayText(c.proposedRevisionDraft.nonCausalityNote));
    }
    if (c.patchNote) causeParts.push(sanitizeVisibleDisplayText(c.patchNote));
    if (c.archiveRedirectNotice) {
      causeParts.push('Note: Live browsers redirect this version to the TechDocs archive site.');
    }
    if (!timedOut && c.missingContext) {
      causeParts.push(`Context to confirm: ${sanitizeVisibleDisplayText(c.missingContext)}`);
    }
    const plainCause = causeParts.filter(Boolean).join(' ') || disp.shortAction;

    const heldDraftNote = c.quarantinedDraftNote
      ? sanitizeVisibleDisplayText(c.quarantinedDraftNote)
      : c.quarantinedDraftReason
      ? formatPlainVerificationNote(c.quarantinedDraftReason)
      : '';

    const suggestedEdit =
      eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
        ? c.proposedRevisionDraft
          ? sanitizeVisibleDisplayText(stripDraftPrefix(getEffectiveProposedWording(c.proposedRevisionDraft)))
          : heldDraftNote || 'Draft held — inspect official source section before editing.'
        : eff.effectiveDisposition === 'NO_CHANGE_CANDIDATE'
        ? 'No documentation change needed — current TechDocs page already covers this question.'
        : timedOut
        ? 'Retry this automated check before deciding whether a doc edit is needed.'
        : `Confirm device or version details first: ${sanitizeVisibleDisplayText(c.missingContext || disp.shortAction)}`;

    const beforeExcerpt = c.proposedRevisionDraft?.originalExcerpt
      ? sanitizeVisibleDisplayText(c.proposedRevisionDraft.originalExcerpt)
      : validCitations[0]?.quote
      ? sanitizeVisibleDisplayText(validCitations[0].quote)
      : primaryEv?.facts
      ? sanitizeVisibleDisplayText(String(primaryEv.facts).slice(0, 320))
      : '';

    const readyForumReply = formatDeveloperFacingReply({
      cleanAnswer: getEffectiveReplyText(c),
      editionDisplay,
      safeLink,
      missingContext: c.missingContext,
      eff,
      timedOut,
      answerability: c.answerability,
    });

    const engineeringQuestion = c.proposedRevisionDraft?.engineeringVerificationQuestion
      ? sanitizeVisibleDisplayText(c.proposedRevisionDraft.engineeringVerificationQuestion)
      : eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
      ? 'Please review the cited official section with engineering before publishing wording changes.'
      : '';

    const forumPostLink = isAdHoc
      ? 'Direct TechDocs Audit'
      : String(c.forum_url || '').trim() || 'Direct TechDocs Audit';
    const reviewStatus = formatPlainReviewStatus(eff, timedOut);

    return {
      caseId: c.id,
      safeLink,
      liveStatus,
      editTier,
      outcomeStatus: timedOut ? 'TIMED_OUT_RETRY' : eff.effectiveDisposition === 'UNRESOLVED' ? 'NEEDS_DEVICE_INFO' : eff.effectiveDisposition,
      cells: [
        questionTitle,
        editionDisplay,
        outcomeLabel,
        recurringPattern,
        plainCause,
        suggestedEdit,
        beforeExcerpt,
        readyForumReply,
        engineeringQuestion,
        safeLink || 'No verified exact-edition TechDocs link',
        forumPostLink,
        reviewStatus,
        formatHumanLiveStatus(liveStatus),
        formatHumanEditTier(editTier),
      ],
    };
  });
}

export function buildExecutiveBriefViewModel(run) {
  if (!run || typeof run !== 'object') return null;
  const ledger = Array.isArray(run.caseLedger) ? run.caseLedger : [];
  const humanReviews = Array.isArray(run.humanReviews) ? run.humanReviews : [];
  const patterns = synthesizeCrossCasePatterns(ledger, humanReviews);

  const seenUrls = new Set();
  const seenFingerprints = new Set();
  let answerableCount = 0;

  const caseRows = ledger.map((c) => {
    const eff = computeEffectiveCaseDisposition(c, humanReviews);
    const disp = formatHumanDisposition(eff.effectiveDisposition);
    const isAdHoc = isAdHocSourceUrl(c.forum_url);
    const validCitations = (c.verifiedClaims || []).flatMap((vc) =>
      (vc.citations || []).filter((cit) => cit.valid)
    );
    const hasVerifiedCitations =
      validCitations.length > 0 &&
      c.answerability !== 'INSUFFICIENT' &&
      eff.effectiveDisposition !== 'UNRESOLVED';
    const uniqueValidCitations = [
      ...new Map(validCitations.map((cit) => [`${cit.url}|${cit.quote}`, cit])).values(),
    ];
    const isCustomCase = isCustomDocsCaseEntry(c);
    const cleanAnswer = sanitizeVisibleDisplayText(getEffectiveReplyText(c));
    const refHeading = isCustomCase
      ? 'Verified Documentation References:'
      : 'Verified Zebra TechDocs References:';
    const copyableCitedReply = hasVerifiedCitations
      ? `${cleanAnswer}\n\n${refHeading}\n` +
        uniqueValidCitations
          .slice(0, 3)
          .map((cit) => `- ${cit.url} — "${cit.quote}"`)
          .join('\n')
      : null;

    const canonUrl = String(c.forum_url || '').replace(/\/$/, '').toLowerCase();
    const fp = c.questionSha256 || canonUrl;
    if (!seenUrls.has(canonUrl) && !seenFingerprints.has(fp)) {
      seenUrls.add(canonUrl);
      seenFingerprints.add(fp);
      if (hasVerifiedCitations) answerableCount += 1;
    }

    const targetUrl =
      c.proposedRevisionDraft?.targetUrl ||
      uniqueValidCitations[0]?.url ||
      (c.evidence || []).find((e) => isAdjudicableEvidence(e))?.url ||
      c.evidence?.[0]?.url ||
      null;
    const matchedEv = targetUrl
      ? (c.evidence || []).find(
          (e) => e.url === targetUrl || String(e.url || '').split('#')[0] === String(targetUrl).split('#')[0]
        )
      : null;
    const targetSection =
      sanitizeVisibleDisplayText(
        c.proposedRevisionDraft?.sectionHeading ||
          matchedEv?.sectionHeading ||
          c.evidence?.[0]?.sectionHeading ||
          ''
      ) || null;

    const heldDraftNote = c.quarantinedDraftNote
      ? sanitizeVisibleDisplayText(c.quarantinedDraftNote)
      : c.quarantinedDraftReason
      ? formatPlainVerificationNote(c.quarantinedDraftReason)
      : null;

    return {
      caseId: c.id,
      title: sanitizeVisibleDisplayText(
        c.title || (isAdHoc ? 'Single Question' : 'Public Developer Question')
      ),
      isAdHoc,
      sourceBadge: isAdHoc ? 'Single Question' : 'Public Developer Forum',
      sourceUrl: isAdHoc ? null : c.forum_url || null,
      edition: formatHumanEditionLabel(c.edition) || 'Official TechDocs Check',
      plainVerdictLabel: disp.label,
      verdictTone: disp.tone,
      plainTakeaway: sanitizeVisibleDisplayText(
        getEffectiveReplyText(c) || c.writerGuidance || disp.shortAction
      ),
      targetUrl,
      targetSection,
      isCustomDocs: isCustomCase,
      pendingEngCheck: Boolean(eff.pendingEngCheck),
      hasVerifiedCitations,
      copyableCitedReply,
      beforeExcerpt: c.proposedRevisionDraft?.originalExcerpt
        ? sanitizeVisibleDisplayText(c.proposedRevisionDraft.originalExcerpt)
        : null,
      suggestedEdit: c.proposedRevisionDraft
        ? sanitizeVisibleDisplayText(stripDraftPrefix(getEffectiveProposedWording(c.proposedRevisionDraft)))
        : null,
      engineeringQuestion: c.proposedRevisionDraft?.engineeringVerificationQuestion
        ? sanitizeVisibleDisplayText(c.proposedRevisionDraft.engineeringVerificationQuestion)
        : null,
      nonCausalityNote: c.proposedRevisionDraft?.nonCausalityNote
        ? sanitizeVisibleDisplayText(c.proposedRevisionDraft.nonCausalityNote)
        : null,
      quarantinedDraftNote: heldDraftNote,
    };
  });

  const isBuiltinShowcase = Boolean(run.isBuiltinShowcase);
  const showcaseLabel = isBuiltinShowcase
    ? sanitizeVisibleDisplayText(run.showcaseLabel || 'Sample Study · 6 Verified Zebra Examples')
    : null;
  const establishedThemes = patterns.patterns
    .filter((p) => p.patternScope !== 'NO_PATTERN_ESTABLISHED')
    .map((p) => formatHumanPatternRow(p).themeLabel);
  const hasCrossProductPattern = patterns.patterns.some(
    (p) => p.patternScope === 'CROSS_PRODUCT_PATTERN_CANDIDATE'
  );
  const ruleWord = patterns.establishedCandidatePatterns === 1 ? 'rule' : 'rules';
  const indPatCount = Number.isFinite(Number(patterns.independentCrossCasePatternCount))
    ? Number(patterns.independentCrossCasePatternCount)
    : patterns.patterns.filter((p) => p.patternKind === 'INDEPENDENT_CROSS_CASE').length;
  const linPatCount = Number.isFinite(Number(patterns.templateLineagePatternCount))
    ? Number(patterns.templateLineagePatternCount)
    : patterns.patterns.filter((p) => p.patternKind === 'TEMPLATE_LINEAGE_SPREAD').length;
  const rulesLead = linPatCount > 0
    ? `${indPatCount} cross-case ${indPatCount === 1 ? 'pattern' : 'patterns'} + ${linPatCount} shared-template ${linPatCount === 1 ? 'group' : 'groups'}`
    : `${patterns.establishedCandidatePatterns} recurring writing ${ruleWord}${hasCrossProductPattern ? ' across products' : ''}`;
  const rulesDetail =
    patterns.establishedCandidatePatterns > 0
      ? `${rulesLead}: ${establishedThemes.join(', ')}.`
      : 'No cross-case writing patterns yet — verify more exact-version questions to spot shared trends.';
  const clarificationsDetail =
    patterns.reviewCandidateCount > 0
      ? `${patterns.reviewCandidateCount} exact-version TechDocs section${patterns.reviewCandidateCount === 1 ? ' is' : 's are'} ready for side-by-side editorial review before any wording change is published.`
      : 'No TechDocs wording edits proposed in this study.';
  const totalLabel = patterns.totalUniqueCases === 1 ? '1 question' : `${patterns.totalUniqueCases} questions`;
  const effCases = ledger.map((c) => ({
    c,
    eff: computeEffectiveCaseDisposition(c, humanReviews),
    timedOut: isTimedOutRetryEntry(c),
  }));
  const readyTotal = effCases.filter((x) => x.c.answerability === 'COMPLETE' && x.eff.effectiveDisposition !== 'UNRESOLVED' && !x.timedOut).length;
  const readyWithDocFix = effCases.filter(
    (x) =>
      x.c.answerability === 'COMPLETE' &&
      x.eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
  ).length;
  const partialTotal = effCases.filter((x) => x.c.answerability === 'PARTIAL' && x.eff.effectiveDisposition !== 'UNRESOLVED' && !x.timedOut).length;
  const needsInfoOnly = effCases.filter((x) => x.eff.effectiveDisposition === 'UNRESOLVED' && !x.timedOut).length;
  const timedOutOnly = effCases.filter((x) => x.timedOut).length;
  const readyClause =
    readyWithDocFix > 0
      ? `${readyTotal} ready to send (including ${readyWithDocFix} doc-fix ${readyWithDocFix === 1 ? 'case' : 'cases'} whose core reply works today)`
      : `${readyTotal} ready to send`;
  const unresolvedClause =
    timedOutOnly > 0
      ? `${needsInfoOnly} needing device info, and ${timedOutOnly} timed-out ${timedOutOnly === 1 ? 'check' : 'checks'}`
      : `and ${needsInfoOnly} needing device info`;
  const answersDetail = `Of ${totalLabel}: ${patterns.noChangeCount} already clear, ${patterns.reviewCandidateCount} doc-fix ${patterns.reviewCandidateCount === 1 ? 'suggestion' : 'suggestions'}, ${unresolvedClause} — giving ${readyClause}, and ${partialTotal} partial cited ${partialTotal === 1 ? 'reply' : 'replies'}.`;

  const takeaways = [
    {
      id: 'rules',
      title: 'Recurring Writing Rules',
      detail: rulesDetail,
    },
    {
      id: 'clarifications',
      title: 'Pages to Clarify (Before vs. After)',
      detail: clarificationsDetail,
    },
    {
      id: 'answers',
      title: 'Ready Replies & When to Ask First',
      detail: answersDetail,
    },
  ];

  const exportSlug = buildExportSlug(run);
  return {
    runIdShort: exportSlug.slice(-8),
    exportSlug,
    modelLabel: String(run.providerSnapshot?.model || 'Configured AI Model'),
    operatingCostBadge: '$0/mo Local Browser Storage',
    readyReplyCount: answerableCount,
    isBuiltinShowcase,
    showcaseLabel,
    takeaways,
    cards: [
      {
        id: 'outcome-2-ready',
        eyebrow: 'READY REPLIES',
        value: `${answerableCount} / ${patterns.totalUniqueCases}`,
        title: 'Questions Answerable Today',
        detail: 'Quotes verified against exact-version guides (excludes version-unconfirmed holds).',
      },
      {
        id: 'outcome-1-action',
        eyebrow: 'DOC CLARIFICATIONS',
        value: String(patterns.reviewCandidateCount),
        title: 'Pages Needing Clarification',
        detail: 'Specific TechDocs sections where developers hit missing or fragmented steps.',
      },
      {
        id: 'negative-controls',
        eyebrow: 'ALREADY CLEAR',
        value: String(patterns.noChangeCount),
        title: 'Docs Already Clear',
        detail: 'Published guidance already answers the question — leave current page unchanged.',
      },
      {
        id: 'patterns-and-cost',
        eyebrow: 'PATTERNS',
        value: String(patterns.establishedCandidatePatterns),
        title: 'Recurring Patterns',
        detail: 'Shared writing issues seen across 2 or more exact-version questions (AI key fees billed separately).',
      },
    ],
    caseRows,
  };
}

export function buildUsageAndMaintenanceCostSummary(run) {
  const totalTokens = (run?.llmLedger || []).reduce(
    (sum, item) => sum + (Number(item?.usage?.totalTokens) || 0),
    0
  );
  const completedCalls = (run?.llmLedger || []).filter(x => x.status === 'COMPLETED').length;
  const isSelfHosted = !run?.providerSnapshot?.isExternalCloud;

  return {
    databaseServerCost: '$0 / month — 100% browser-local storage (zero backend server or database to host or patch).',
    llmInferenceCost: isSelfHosted
      ? `$0 API fee on self-hosted or local OpenAI-compatible endpoint (${completedCalls} model calls${totalTokens ? ', ' + totalTokens.toLocaleString('en-US') + ' total tokens' : ''}).`
      : `Metered external AI key (${run?.providerSnapshot?.baseUrl || 'configured provider'}): ${completedCalls} model calls${totalTokens ? ', ' + totalTokens.toLocaleString('en-US') + ' total tokens' : ''} (~$0.01–$0.05 per 5-question audit on flash/mini-tier models).`,
    runtimeDependencies: '0 third-party npm runtime packages — native browser extension ES modules avoid supply-chain CVEs and bundler breakage.',
    routineMaintenanceTriggers: [
      'When Zebra launches a new product slug on techdocs.zebra.com: add the slug to the supported product list (~5 lines).',
      'When developer.zebra.com updates its article selector: update the public forum question extractor.',
      'When switching AI providers: select Google Gemini, OpenAI, or a custom OpenAI-compatible endpoint in Settings (zero code edits).',
    ],
  };
}

export function buildHarnessMarkdownReport(run) {
  if (!run || typeof run !== 'object') {
    throw new Error('Valid HarnessRun object required to build Markdown report.');
  }
  const patterns = synthesizeCrossCasePatterns(run.caseLedger || [], run.humanReviews || []);
  const cost = buildUsageAndMaintenanceCostSummary(run);
  const patternByCaseId = buildPatternLookup(patterns);
  const lines = [];

  const exportSlug = buildExportSlug(run);
  lines.push('# Zebra TechDocs Assistant — Executive Documentation & Replies Brief');
  lines.push('');
  lines.push(`- **Study ID:** \`${exportSlug}\``);
  lines.push(`- **Generated At:** \`${new Date().toISOString()}\``);
  lines.push(`- **Goal:** ${sanitizeVisibleDisplayText(run.goal || 'Zebra TechDocs Review')}`);
  lines.push(`- **AI Model:** ${sanitizeVisibleDisplayText(run.providerSnapshot?.model || 'Configured AI Model')}`);
  lines.push('- **Data Scope:** Public Zebra developer questions and exact-version official TechDocs pages only (stored locally in your browser).');
  lines.push('');

  lines.push('## 1. Executive Summary');
  lines.push('');
  if (run.writerReport?.executiveSummary) {
    lines.push(sanitizeVisibleDisplayText(run.writerReport.executiveSummary));
    lines.push('');
  }
  lines.push('| Metric | Count | Meaning |');
  lines.push('|---|---:|---|');
  lines.push(`| Questions Reviewed | ${patterns.totalUniqueCases} | Deduplicated public questions matched to official guides |`);
  lines.push(`| Suggested Doc Fixes | ${patterns.reviewCandidateCount} | Exact-version sections verified independently for clearer wording |`);
  lines.push(`| Docs Already Clear | ${patterns.noChangeCount} | Published TechDocs already answer the question; leave page unchanged |`);
  lines.push(`| Needs Device Info | ${patterns.needsDeviceInfoCount ?? patterns.unresolvedCount} | Held pending device build or version confirmation |`);
  lines.push(`| Timed Out / Retry Needed | ${patterns.timedOutRetryCount || 0} | Automated check timed out or hit a runtime limit — retry required |`);
  lines.push(`| Recurring Writing Patterns | ${patterns.establishedCandidatePatterns} | Shared issues appearing across 2 or more independent questions |`);
  lines.push(`| Reviewer-Confirmed Patterns | ${patterns.humanConfirmedPatterns} | Patterns confirmed by 2 or more human approvals |`);
  lines.push('');

  lines.push('## 2. Top Recurring Writing Patterns');
  lines.push('');
  if (!patterns.patterns.length) {
    lines.push('> No recurring multi-question writing patterns were established in this audit. Individual doc fixes remain single-page reviews.');
    lines.push('');
  } else {
    lines.push('| Writing Pattern | Questions | Scope | Review Status | Recommendation |');
    lines.push('|---|---:|---|---|---|');
    for (const p of patterns.patterns) {
      const hp = formatHumanPatternRow(p);
      lines.push(
        `| **${hp.themeLabel}** | ${hp.caseCount} | ${hp.scopeLabel} | ${hp.statusLabel} | ${hp.recommendation} |`
      );
    }
    lines.push('');
  }

  lines.push('### Already-Clear Guides & Questions Needing Device Info');
  lines.push('');
  if (patterns.negativeControls.length) {
    for (const nc of patterns.negativeControls) {
      const ncSrc = isAdHocSourceUrl(nc.forumUrl) ? 'Single Question' : `<${nc.forumUrl}>`;
      lines.push(`- **Docs Already Clear (${formatHumanEditionLabel(nc.edition) || 'Verified Guide'}):** ${sanitizeVisibleDisplayText(nc.summary)} (${ncSrc})`);
    }
  } else {
    lines.push('- *No already-clear guide controls in this batch.*');
  }
  if (patterns.unresolvedCounterCases.length) {
    for (const uc of patterns.unresolvedCounterCases) {
      const ucSrc = isAdHocSourceUrl(uc.forumUrl) ? 'Single Question' : `<${uc.forumUrl}>`;
      lines.push(`- **Needs Device Info (${formatHumanEditionLabel(uc.edition) || 'Version Pending'}):** ${formatPlainVerificationNote(uc.reason)} (${ucSrc})`);
    }
  }
  lines.push('');

  lines.push('## 3. Suggested Doc Fixes, Before-and-After Edits & Ready Forum Replies');
  lines.push('');
  for (const c of run.caseLedger || []) {
    const eff = computeEffectiveCaseDisposition(c, run.humanReviews || []);
    const disp = formatHumanDisposition(eff.effectiveDisposition);
    const isAdHoc = isAdHocSourceUrl(c.forum_url);
    const editionLabel = formatHumanEditionLabel(c.edition) || 'Official TechDocs Check';
    const title = sanitizeVisibleDisplayText(c.title || (isAdHoc ? 'Single Question' : 'Public Developer Question'));
    lines.push(`### ${title} (${editionLabel})`);
    lines.push(`- **Outcome:** ${disp.label} (${formatPlainReviewStatus(eff)})`);
    lines.push(`- **Recurring Pattern:** ${patternByCaseId.get(c.id) || 'Single question'}`);
    if (!isAdHoc && c.forum_url) {
      lines.push(`- **Forum Post:** <${c.forum_url}>`);
    }
    lines.push(`- **Ready Forum Reply:** ${sanitizeVisibleDisplayText(getEffectiveReplyText(c) || disp.shortAction)}`);
    if (c.missingContext) {
      lines.push(`- **Details to Confirm:** ${sanitizeVisibleDisplayText(c.missingContext)}`);
    }
    if (c.patchNote) {
      lines.push(`- **Version Note:** ${sanitizeVisibleDisplayText(c.patchNote)}`);
    }
    if (c.archiveRedirectNotice) {
      lines.push('- **Archive Note:** Live browsers redirect this page to the TechDocs archive site.');
    }
    if (c.verifiedClaims?.length) {
      lines.push('- **Verified Official Quotes:**');
      for (const vc of c.verifiedClaims) {
        for (const cit of (vc.citations || []).filter(x => x.valid)) {
          lines.push(`  - <${cit.url}>: *"${sanitizeVisibleDisplayText(cit.quote)}"*`);
        }
      }
    }
    if (c.proposedRevisionDraft && eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE') {
      const d = c.proposedRevisionDraft;
      lines.push('- **Suggested Doc Edit:**');
      lines.push(`  - **Official TechDocs Section:** <${d.targetUrl}> — *${sanitizeVisibleDisplayText(d.sectionHeading)}*`);
      lines.push(`  - **Before Excerpt:** *"${sanitizeVisibleDisplayText(d.originalExcerpt)}"*`);
      lines.push(`  - **Clean Copy-Paste Edit:** ${sanitizeVisibleDisplayText(stripDraftPrefix(getEffectiveProposedWording(d)))}`);
      lines.push(`  - **Question for Engineering:** ${sanitizeVisibleDisplayText(d.engineeringVerificationQuestion)}`);
      if (d.nonCausalityNote) {
        lines.push(`  - **Scope Note:** ${sanitizeVisibleDisplayText(d.nonCausalityNote)}`);
      }
    } else if (eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && (c.quarantinedDraftNote || c.quarantinedDraftReason)) {
      lines.push(
        `- **Draft Status:** ${sanitizeVisibleDisplayText(c.quarantinedDraftNote || formatPlainVerificationNote(c.quarantinedDraftReason))}`
      );
    }
    lines.push('');
  }

  lines.push('## 4. Client Usage Cost & Maintenance Cost Guide');
  lines.push('');
  lines.push(`- **Hosting & Storage Cost:** ${cost.databaseServerCost}`);
  lines.push(`- **AI Inference Cost:** ${cost.llmInferenceCost}`);
  lines.push(`- **Dependency & Security Profile:** ${cost.runtimeDependencies}`);
  lines.push('- **When Maintenance Updates Are Needed:**');
  for (const item of cost.routineMaintenanceTriggers) {
    lines.push(`  - ${item}`);
  }
  lines.push('');
  lines.push('---');
  lines.push('*Method Note: Public forum questions identify areas where developers needed help, not proof that an author read TechDocs first. Every suggested wording edit requires maintainer and engineering signoff before publication.*');
  return lines.join('\n');
}

export function buildHarnessCsv(run) {
  if (!run || typeof run !== 'object') {
    throw new Error('Valid HarnessRun object required to build CSV.');
  }
  const matrixRows = buildClientMatrixRows(run);
  const headerLine = CLIENT_CSV_COLUMNS.map(csvCell).join(',') + '\r\n';
  const bodyLines = matrixRows
    .map(r => r.cells.map(csvCell).join(',') + '\r\n')
    .join('');
  return '\uFEFF' + headerLine + bodyLines;
}

function buildWorksheetXml({
  rows,
  colWidths,
  hyperlinks = [],
  autoFilterColCount = 0,
}) {
  const colsXml =
    '<cols>' +
    colWidths
      .map(
        (w, idx) =>
          `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
      )
      .join('') +
    '</cols>';

  const linkMap = new Map(hyperlinks.map(h => [`${h.colIdx}:${h.rowIdx}`, h]));

  const sheetDataXml =
    '<sheetData>' +
    rows
      .map((row, rIdx) => {
        const rowNum = rIdx + 1;
        const cellsXml = row
          .map((cellVal, cIdx) => {
            const ref = `${excelColName(cIdx)}${rowNum}`;
            const isHeader = rIdx === 0;
            const hasLink = linkMap.has(`${cIdx}:${rIdx}`);
            const styleIdx = isHeader ? 1 : hasLink ? 3 : 2;
            const cleaned = sanitizeExcelCellString(cellVal, {
              protectFormula: !isHeader,
            });
            return `<c r="${ref}" s="${styleIdx}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(cleaned)}</t></is></c>`;
          })
          .join('');
        return `<row r="${rowNum}">${cellsXml}</row>`;
      })
      .join('') +
    '</sheetData>';

  const filterXml =
    autoFilterColCount > 0 && rows.length >= 1
      ? `<autoFilter ref="A1:${excelColName(autoFilterColCount - 1)}${rows.length}"/>`
      : '';

  // HC-09 Fix #2: Omit <hyperlinks> completely when 0 links exist!
  const hyperlinksXml = hyperlinks.length
    ? '<hyperlinks>' +
      hyperlinks
        .map(
          h =>
            `<hyperlink ref="${excelColName(h.colIdx)}${h.rowIdx + 1}" r:id="${h.rId}"/>`
        )
        .join('') +
      '</hyperlinks>'
    : '';

  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_OFFICE}">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    colsXml +
    sheetDataXml +
    filterXml +
    hyperlinksXml +
    `</worksheet>`
  );
}

export function buildHarnessXlsx(run) {
  if (!run || typeof run !== 'object') {
    throw new Error('Valid HarnessRun object required to build XLSX workbook.');
  }
  const patterns = synthesizeCrossCasePatterns(run.caseLedger || [], run.humanReviews || []);
  const cost = buildUsageAndMaintenanceCostSummary(run);
  const matrixRows = buildClientMatrixRows(run);

  // Sheet 1: Executive_and_Patterns (100% plain English)
  const statusInfo = formatHumanRunStatus(run.status);
  const sheet1Rows = [
    ['Section / Writing Pattern', 'Scope / Metric', 'Status / Count', 'Plain-English Summary & Maintainer Guidance', 'Included Questions'],
    ['Study Metadata', 'Goal & Model', statusInfo.label, `${sanitizeVisibleDisplayText(run.goal || 'Zebra TechDocs Review')} | Model: ${sanitizeVisibleDisplayText(run.providerSnapshot?.model || 'Configured AI Model')}`, buildExportSlug(run)],
    ['Audit Summary', 'Questions Reviewed', String(patterns.totalUniqueCases), 'Public Zebra developer questions verified against exact-version official TechDocs only', `Doc Fixes: ${patterns.reviewCandidateCount}, Docs Clear: ${patterns.noChangeCount}, Needs Info: ${patterns.needsDeviceInfoCount ?? patterns.unresolvedCount}, Timed Out: ${patterns.timedOutRetryCount || 0}`],
    ['Cost & Privacy', 'Hosting & Storage', '$0 / month (Local Browser)', cost.databaseServerCost, cost.runtimeDependencies],
    ['Cost & Privacy', 'AI Inference', `${(run.llmLedger || []).filter(x => x.status === 'COMPLETED').length} calls`, cost.llmInferenceCost, '100% client-side execution'],
  ];
  for (const p of patterns.patterns) {
    const hp = formatHumanPatternRow(p);
    sheet1Rows.push([
      `Pattern: ${hp.themeLabel}`,
      hp.scopeLabel,
      `${hp.caseCount} question(s) (${hp.statusLabel})`,
      hp.recommendation,
      hp.caseIdsText,
    ]);
  }
  for (const nc of patterns.negativeControls) {
    const ncSrc = isAdHocSourceUrl(nc.forumUrl) ? 'Single Question' : nc.forumUrl;
    sheet1Rows.push([
      'Docs Already Clear (No Edit)',
      formatHumanEditionLabel(nc.edition) || 'Official Guide',
      'Docs Already Clear',
      sanitizeVisibleDisplayText(nc.summary),
      ncSrc,
    ]);
  }
  for (const uc of patterns.unresolvedCounterCases) {
    const ucSrc = isAdHocSourceUrl(uc.forumUrl) ? 'Single Question' : uc.forumUrl;
    sheet1Rows.push([
      'Needs Device Info',
      formatHumanEditionLabel(uc.edition) || 'Version Pending',
      'Needs Device Info',
      formatPlainVerificationNote(uc.reason),
      ucSrc,
    ]);
  }

  // Sheet 2: Case_Review_Matrix (12 clean columns, clickable TechDocs hyperlinks on col J = index 9)
  const sheet2Rows = [[...CLIENT_CSV_COLUMNS]];
  const sheet2Links = [];
  matrixRows.forEach((mr, idx) => {
    const rowIdx = idx + 1;
    sheet2Rows.push(mr.cells);
    if (mr.safeLink) {
      sheet2Links.push({
        rowIdx,
        colIdx: 9,
        rId: `rId${sheet2Links.length + 1}`,
        url: mr.safeLink,
      });
    }
  });

  // Sheet 3: Evidence_and_Audit
  const sheet3Rows = [
    [
      'Case ID',
      'Evidence ID',
      'Source Scope',
      'Edition',
      'TechDocs URL',
      'Section Heading',
      'Source SHA-256 Digest',
      'Block & Char Locator',
      'Captured Excerpt (Facts)',
    ],
  ];
  const sheet3Links = [];
  for (const c of run.caseLedger || []) {
    for (const ev of c.evidence || []) {
      const rowIdx = sheet3Rows.length;
      const loc = ev.excerptLocator
        ? `sec:${ev.excerptLocator.sectionIndex ?? '-'} docBlk:${ev.excerptLocator.docBlockIndex ?? '-'} [${ev.excerptLocator.start}..${ev.excerptLocator.end}]`
        : 'contract-receipt';
      sheet3Rows.push([
        c.id,
        ev.id,
        ev.sourceScope,
        ev.sourceEdition || '',
        ev.url || '',
        ev.sectionHeading || '',
        ev.sourceDigest || '',
        loc,
        ev.facts || '',
      ]);
      const safeEvLink = validateSafeTechDocsHyperlink(ev.url, {
        allowUniversalHttps: isCustomDocsCaseEntry(c) || ev.product === 'custom-docs',
      });
      if (safeEvLink) {
        sheet3Links.push({
          rowIdx,
          colIdx: 4,
          rId: `rId${sheet3Links.length + 1}`,
          url: safeEvLink,
        });
      }
    }
  }

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<Relationships xmlns="${NS_REL}">` +
    `<Relationship Id="rId1" Type="${NS_OFFICE}/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_OFFICE}">` +
    `<sheets>` +
    `<sheet name="Executive_and_Patterns" sheetId="1" r:id="rId1"/>` +
    `<sheet name="Case_Review_Matrix" sheetId="2" r:id="rId2"/>` +
    `<sheet name="Evidence_and_Audit" sheetId="3" r:id="rId3"/>` +
    `</sheets>` +
    `</workbook>`;

  // HC-09 Fix #5: Non-overlapping rId1..rId3 for sheets + rId4 for styles.xml!
  const workbookRels =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<Relationships xmlns="${NS_REL}">` +
    `<Relationship Id="rId1" Type="${NS_OFFICE}/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="${NS_OFFICE}/worksheet" Target="worksheets/sheet2.xml"/>` +
    `<Relationship Id="rId3" Type="${NS_OFFICE}/worksheet" Target="worksheets/sheet3.xml"/>` +
    `<Relationship Id="rId4" Type="${NS_OFFICE}/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<styleSheet xmlns="${NS_MAIN}">` +
    `<fonts count="3">` +
    `<font><sz val="10"/><name val="Calibri"/></font>` +
    `<font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Calibri"/></font>` +
    `<font><color rgb="FF002FA7"/><u/><sz val="10"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="3">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF002FA7"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="1"><border/></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="4">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>` +
    `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>` +
    `</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`;

  const files = {
    '[Content_Types].xml': contentTypes,
    '_rels/.rels': rootRels,
    'xl/workbook.xml': workbookXml,
    'xl/_rels/workbook.xml.rels': workbookRels,
    'xl/styles.xml': stylesXml,
    'xl/worksheets/sheet1.xml': buildWorksheetXml({
      rows: sheet1Rows,
      colWidths: [28, 28, 28, 68, 42],
      hyperlinks: [],
      autoFilterColCount: 5,
    }),
    'xl/worksheets/sheet2.xml': buildWorksheetXml({
      rows: sheet2Rows,
      colWidths: [24, 28, 26, 48, 62, 62, 24, 42, 26, 30, 26, 36, 22, 14],
      hyperlinks: sheet2Links,
      autoFilterColCount: CLIENT_CSV_COLUMNS.length,
    }),
    'xl/worksheets/sheet3.xml': buildWorksheetXml({
      rows: sheet3Rows,
      colWidths: [18, 12, 26, 14, 46, 28, 28, 28, 70],
      hyperlinks: sheet3Links,
      autoFilterColCount: 9,
    }),
  };

  if (sheet2Links.length > 0) {
    files['xl/worksheets/_rels/sheet2.xml.rels'] =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<Relationships xmlns="${NS_REL}">` +
      sheet2Links
        .map(
          h =>
            `<Relationship Id="${h.rId}" Type="${NS_OFFICE}/hyperlink" Target="${xmlEscape(h.url)}" TargetMode="External"/>`
        )
        .join('') +
      `</Relationships>`;
  }
  if (sheet3Links.length > 0) {
    files['xl/worksheets/_rels/sheet3.xml.rels'] =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<Relationships xmlns="${NS_REL}">` +
      sheet3Links
        .map(
          h =>
            `<Relationship Id="${h.rId}" Type="${NS_OFFICE}/hyperlink" Target="${xmlEscape(h.url)}" TargetMode="External"/>`
        )
        .join('') +
      `</Relationships>`;
  }

  return {
    bytes: zipStore(files),
    sheetNames: ['Executive_and_Patterns', 'Case_Review_Matrix', 'Evidence_and_Audit'],
    caseCount: matrixRows.length,
  };
}

function htmlEscape(rawValue) {
  return String(rawValue ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildHarnessEditorialHtmlReport(
  run,
  { theme = 'klein', colorScheme = 'light' } = {}
) {
  if (!run || typeof run !== 'object') {
    throw new Error('Valid HarnessRun object required to build HTML report.');
  }
  const patterns = synthesizeCrossCasePatterns(run.caseLedger || [], run.humanReviews || []);
  const brief = buildExecutiveBriefViewModel(run);
  const ledger = run.caseLedger || [];
  const humanReviews = run.humanReviews || [];
  const statusInfo = formatHumanRunStatus(run.status);
  const completedCalls = (run.llmLedger || []).filter((x) => x.status === 'COMPLETED').length;
  const isDark = colorScheme === 'dark';

  const answerableCount = brief?.readyReplyCount ?? 0;

  const takeawaysHtml = (brief?.takeaways || [])
    .map(
      (t) =>
        `<li><strong>${htmlEscape(t.title)}:</strong> ${htmlEscape(t.detail)}</li>`
    )
    .join('\n');

  const patternRowsHtml = patterns.patterns.length
    ? patterns.patterns
        .map((p) => {
          const hp = formatHumanPatternRow(p);
          return `<tr>
            <td><strong>${htmlEscape(hp.themeLabel)}</strong></td>
            <td class="num">${hp.caseCount}</td>
            <td>${htmlEscape(hp.scopeLabel)}</td>
            <td><span class="tag tag-${p.approvalStatus === 'HUMAN_CONFIRMED_PATTERN' ? 'ok' : 'warn'}">${htmlEscape(hp.statusLabel)}</span></td>
            <td>${htmlEscape(hp.caseIdsText)}</td>
            <td>${htmlEscape(hp.recommendation)}</td>
          </tr>`;
        })
        .join('\n')
    : `<tr><td colspan="6" class="muted">No multi-question documentation patterns established in this run (existing official guides were clear or questions needed more device details).</td></tr>`;

  const negControlsHtml = [
    ...patterns.negativeControls.map((nc) => {
      const srcHtml = isAdHocSourceUrl(nc.forumUrl)
        ? '<span class="tag tag-muted">Single Question</span>'
        : `<a href="${htmlEscape(nc.forumUrl)}" target="_blank" rel="noopener noreferrer">View Forum Post ↗</a>`;
      return `<li><span class="tag tag-ok">Docs Already Clear</span> <strong>${htmlEscape(nc.caseId)} (${htmlEscape(formatHumanEditionLabel(nc.edition) || 'Not specified')})</strong> — ${htmlEscape(sanitizeVisibleDisplayText(nc.summary))} ${srcHtml}</li>`;
    }),
    ...patterns.unresolvedCounterCases.map((uc) => {
      const srcHtml = isAdHocSourceUrl(uc.forumUrl)
        ? '<span class="tag tag-muted">Single Question</span>'
        : `<a href="${htmlEscape(uc.forumUrl)}" target="_blank" rel="noopener noreferrer">View Forum Post ↗</a>`;
      return `<li><span class="tag tag-muted">Needs Device Info</span> <strong>${htmlEscape(uc.caseId)} (${htmlEscape(formatHumanEditionLabel(uc.edition) || 'Not specified')})</strong> — ${htmlEscape(sanitizeVisibleDisplayText(uc.reason))} ${srcHtml}</li>`;
    }),
  ].join('\n');

  const casesHtml = ledger
    .map((c) => {
      const eff = computeEffectiveCaseDisposition(c, humanReviews);
      const disp = formatHumanDisposition(eff.effectiveDisposition);
      const isAdHoc = isAdHocSourceUrl(c.forum_url);
      const dispTag = disp.tone === 'warn' ? 'warn' : disp.tone === 'ok' ? 'ok' : 'muted';
      const verifiedQuotes = (c.verifiedClaims || [])
        .flatMap((vc) => (vc.citations || []).filter((cit) => cit.valid))
        .slice(0, 4)
        .map(
          (cit) =>
            `<li><a href="${htmlEscape(cit.url)}" target="_blank" rel="noopener noreferrer">Open Official Guide ↗</a> — <blockquote>“${htmlEscape(sanitizeVisibleDisplayText(cit.quote))}”</blockquote></li>`
        )
        .join('\n');

      const safeDraftUrl = validateSafeTechDocsHyperlink(c.proposedRevisionDraft?.targetUrl, {
        allowUniversalHttps: isCustomDocsCaseEntry(c),
      });
      const draftLinkHtml = safeDraftUrl
        ? ` · <a href="${htmlEscape(safeDraftUrl)}" target="_blank" rel="noopener noreferrer">Open Official Guide ↗</a>`
        : '';

      const draftBlock =
        c.proposedRevisionDraft && eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
          ? `<div class="diff-grid">
              <div class="diff-col diff-orig">
                <div class="eyebrow">WHAT TECHDOCS SAYS TODAY · ${htmlEscape(sanitizeVisibleDisplayText(c.proposedRevisionDraft.sectionHeading || 'Official Section'))}</div>
                <p>${htmlEscape(sanitizeVisibleDisplayText(c.proposedRevisionDraft.originalExcerpt))}</p>
              </div>
              <div class="diff-col diff-prop">
                <div class="eyebrow">CLEAN COPY-PASTE EDIT${draftLinkHtml}</div>
                <p>${htmlEscape(sanitizeVisibleDisplayText(stripDraftPrefix(getEffectiveProposedWording(c.proposedRevisionDraft))))}</p>
                <p class="verify-q"><strong>Question for Engineering:</strong> ${htmlEscape(sanitizeVisibleDisplayText(c.proposedRevisionDraft.engineeringVerificationQuestion))}</p>
                ${c.proposedRevisionDraft.nonCausalityNote ? `<p class="verify-q"><strong>Scope Note:</strong> ${htmlEscape(sanitizeVisibleDisplayText(c.proposedRevisionDraft.nonCausalityNote))}</p>` : ''}
              </div>
            </div>`
          : eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && (c.quarantinedDraftNote || c.quarantinedDraftReason)
          ? `<div class="held-note"><span class="tag tag-warn">Draft Held</span> ${htmlEscape(sanitizeVisibleDisplayText(c.quarantinedDraftNote || formatPlainVerificationNote(c.quarantinedDraftReason)))}</div>`
          : '';

      const sourceBadgeHtml = isAdHoc
        ? '<span class="tag tag-muted">Single Question</span>'
        : c.forum_url
        ? `<a href="${htmlEscape(c.forum_url)}" target="_blank" rel="noopener noreferrer">View Forum Post ↗</a>`
        : '';

      const clearDocBanner =
        eff.effectiveDisposition === 'NO_CHANGE_CANDIDATE'
          ? '<p><span class="tag tag-ok">Leave current TechDocs page unchanged</span></p>'
          : '';

      return `<article class="case-card">
        <header class="case-head">
          <div>
            <span class="eyebrow">[ ${htmlEscape(c.id)} · ${htmlEscape(formatHumanEditionLabel(c.edition) || 'Official TechDocs Check')} ]</span>
            <h3>${htmlEscape(sanitizeVisibleDisplayText(c.title || (isAdHoc ? 'Single Question' : 'Public Developer Question')))}</h3>
          </div>
          <span class="tag tag-${dispTag}">${htmlEscape(disp.label)}</span>
        </header>
        <div class="case-meta">
          ${sourceBadgeHtml ? `<span><strong>Source:</strong> ${sourceBadgeHtml}</span>` : ''}
          <span><strong>Recommended Action:</strong> ${htmlEscape(disp.shortAction)}</span>
        </div>
        ${clearDocBanner}
        <p class="answer-box"><strong>Ready Reply:</strong> ${htmlEscape(sanitizeVisibleDisplayText(getEffectiveReplyText(c) || disp.shortAction))}</p>
        ${c.patchNote ? `<p><span class="tag tag-info">${htmlEscape(sanitizeVisibleDisplayText(c.patchNote))}</span></p>` : ''}
        ${c.archiveRedirectNotice ? `<p><span class="tag tag-warn">Live browsers redirect this page to the TechDocs archive site.</span></p>` : ''}
        ${c.missingContext ? `<p><strong>Details to Confirm:</strong> ${htmlEscape(sanitizeVisibleDisplayText(c.missingContext))}</p>` : ''}
        ${verifiedQuotes ? `<ul class="quote-list">${verifiedQuotes}</ul>` : ''}
        ${draftBlock}
      </article>`;
    })
    .join('\n');

  const safeThemeAttr = htmlEscape(theme);
  const bg = isDark ? '#100f0d' : '#fbfaf8';
  const paper = isDark ? '#161513' : '#fffefa';
  const ink = isDark ? '#f4f3ef' : '#181715';
  const bodyInk = isDark ? '#e2e0da' : '#2b2926';
  const muted = isDark ? '#b9b7b2' : '#585653';
  const line = isDark ? '#393833' : '#c7c4c0';
  const accent = isDark ? '#8ab0ff' : '#002fa7';
  const terracotta = isDark ? '#e8957e' : '#9e3b28';
  const celadon = isDark ? '#6fc7ae' : '#155e4a';
  const ochre = isDark ? '#e5be73' : '#7d5612';

  const heroTitle =
    sanitizeVisibleDisplayText(run.goal) || 'Zebra TechDocs Question & Guide Review';
  const heroSummary = `Checked ${patterns.totalUniqueCases} public question${patterns.totalUniqueCases === 1 ? '' : 's'} against exact-version official Zebra TechDocs: ${patterns.reviewCandidateCount} suggested doc fix${patterns.reviewCandidateCount === 1 ? '' : 'es'}, ${patterns.noChangeCount} already clear, and ${patterns.unresolvedCount} needing device or version confirmation.`;
  const showcaseBadgeHtml = brief?.isBuiltinShowcase
    ? `<span class="tag tag-info">${htmlEscape(brief.showcaseLabel || 'Sample Study')}</span>`
    : '';

  const exportSlug = buildExportSlug(run);
  return `<!doctype html>
<html lang="en" data-theme="${safeThemeAttr}" data-scheme="${isDark ? 'dark' : 'light'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Zebra TechDocs Assistant Report — ${htmlEscape(exportSlug)}</title>
<style>
  *,*::before,*::after{box-sizing:border-box}
  body{margin:0;background:${bg};color:${bodyInk};font-family:"Atkinson Hyperlegible Next","Segoe UI","Noto Sans SC","Microsoft YaHei",sans-serif;line-height:1.58;font-size:15px}
  .wrap{max-width:1040px;margin:0 auto;padding:32px 24px 64px}
  .hero{background:${paper};border:1px solid ${line};border-top:4px solid ${accent};padding:28px 32px;margin-bottom:24px;border-radius:10px}
  .eyebrow{font-family:"Atkinson Hyperlegible Mono","Cascadia Code",monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:${muted};margin-bottom:8px;display:block}
  h1,h2,h3{font-family:"Newsreader",Georgia,serif;color:${ink};margin:0 0 10px;line-height:1.2}
  h1{font-size:28px;font-weight:700}
  h2{font-size:20px;margin-top:0}
  .meta-line{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:${muted};margin-top:12px}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));border:1px solid ${line};background:${paper};margin-bottom:24px;border-radius:10px;overflow:hidden}
  .stat{padding:16px 20px;border-right:1px solid ${line}}
  .stat:last-child{border-right:0}
  .stat-val{font-size:28px;font-weight:400;font-variant-numeric:tabular-nums;color:${ink}}
  .stat-lbl{font-size:12px;color:${muted};margin-top:4px}
  section.panel{background:${paper};border:1px solid ${line};padding:24px 28px;margin-bottom:22px;border-radius:10px}
  .sec-head{display:flex;align-items:baseline;justify-content:space-between;border-bottom:1px solid ${line};padding-bottom:10px;margin-bottom:16px}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{border:1px solid ${line};padding:10px 12px;text-align:left;vertical-align:top}
  th{font-family:"Atkinson Hyperlegible Mono","Cascadia Code",monospace;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:${muted}}
  td.num{text-align:right;font-variant-numeric:tabular-nums}
  .tag{display:inline-block;padding:2px 8px;border-radius:999px;font-family:"Atkinson Hyperlegible Mono","Cascadia Code",monospace;font-size:11px;font-weight:600;border:1px solid ${line}}
  .tag-ok{color:${celadon};border-color:${celadon}}
  .tag-warn{color:${terracotta};border-color:${terracotta}}
  .tag-info{color:${accent};border-color:${accent}}
  .tag-muted{color:${ochre};border-color:${line}}
  .held-note{margin-top:10px;padding:10px 14px;border-left:3px solid ${ochre};background:${bg};font-size:13px}
  .takeaways{margin:0;padding-left:20px}
  .takeaways li{margin:6px 0}
  .case-card{border:1px solid ${line};border-radius:8px;padding:18px 20px;margin-bottom:16px}
  .case-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}
  .case-meta{display:flex;flex-wrap:wrap;gap:16px;font-size:12.5px;color:${muted};margin:10px 0}
  .answer-box{border-left:3px solid ${accent};padding:8px 14px;background:${bg};margin:10px 0}
  .quote-list{padding-left:18px;margin:10px 0}
  .quote-list blockquote{margin:4px 0 8px;padding-left:10px;border-left:2px solid ${line};color:${muted};font-style:italic}
  .diff-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:12px}
  .diff-col{border:1px solid ${line};border-radius:6px;padding:12px}
  .diff-orig{border-top:3px solid ${terracotta}}
  .diff-prop{border-top:3px solid ${celadon}}
  .verify-q{font-size:12.5px;color:${muted};margin-top:8px}
  code{font-family:"Atkinson Hyperlegible Mono","Cascadia Code",monospace;font-size:12px}
  a{color:${accent}}
  .muted{color:${muted}}
  @page{size:letter;margin:0.5in}
  @media (max-width:720px){.diff-grid{grid-template-columns:1fr}.stat{border-right:0;border-bottom:1px solid ${line}}}
  @media print{body{background:#fbfaf8;color:#2b2926;font-size:11.5px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}.wrap{max-width:none;padding:0}.hero{padding:14px 18px;margin-bottom:12px}.stats{margin-bottom:12px}.stat{padding:10px 12px}.stat-val{font-size:20px}section.panel{padding:14px 16px;margin-bottom:12px;break-inside:avoid}.panel-patterns{break-after:page}.case-card{padding:10px 14px;margin-bottom:10px;break-inside:avoid}}
</style>
</head>
<body>
<main class="wrap">
  <header class="hero">
    <span class="eyebrow">[ ZEBRA TECHDOCS ASSISTANT · PLAIN-ENGLISH REPORT ]</span>
    <h1>${htmlEscape(heroTitle)}</h1>
    <p>${htmlEscape(heroSummary)}</p>
    <div class="meta-line">
      ${showcaseBadgeHtml}
      <span><strong>Run:</strong> <code>${htmlEscape(exportSlug)}</code></span>
      <span><strong>Status:</strong> ${htmlEscape(statusInfo.label)}</span>
      <span><strong>AI Model:</strong> <code>${htmlEscape(run.providerSnapshot?.model || 'Configured AI Model')}</code></span>
      <span><strong>Storage:</strong> $0/mo Local Browser Storage</span>
      <span><strong>Scope:</strong> Public Zebra developer questions &amp; official TechDocs only</span>
    </div>
  </header>

  <section class="stats" aria-label="Key Run Metrics">
    <div class="stat"><div class="stat-val">${patterns.totalUniqueCases}</div><div class="stat-lbl">Questions Reviewed</div></div>
    <div class="stat"><div class="stat-val">${patterns.reviewCandidateCount}</div><div class="stat-lbl">Suggested Doc Fixes</div></div>
    <div class="stat"><div class="stat-val">${patterns.noChangeCount}</div><div class="stat-lbl">Docs Already Clear</div></div>
    <div class="stat"><div class="stat-val">${patterns.unresolvedCount}</div><div class="stat-lbl">Needs Device Info</div></div>
    <div class="stat"><div class="stat-val">${answerableCount} / ${patterns.totalUniqueCases}</div><div class="stat-lbl">Answerable Today</div></div>
  </section>

  <section class="panel" aria-label="Executive Takeaways">
    <div class="sec-head">
      <h2>Executive Takeaways</h2>
      <span class="eyebrow">[ PLAIN-ENGLISH SUMMARY ]</span>
    </div>
    <ul class="takeaways">${takeawaysHtml}</ul>
  </section>

  <section class="panel panel-patterns">
    <div class="sec-head">
      <h2>01 · Recurring Writing Patterns</h2>
      <span class="eyebrow">[ ACROSS REVIEWED QUESTIONS ]</span>
    </div>
    <table>
      <thead><tr><th>Writing Pattern</th><th>Questions</th><th>Scope</th><th>Review Status</th><th>Questions Included</th><th>Recommendation</th></tr></thead>
      <tbody>${patternRowsHtml}</tbody>
    </table>
    ${negControlsHtml ? `<h3>Already-Clear Guides &amp; Questions Needing Device Details</h3><ul>${negControlsHtml}</ul>` : ''}
  </section>

  <section class="panel">
    <div class="sec-head">
      <h2>02 · Questions, Ready Replies &amp; Suggested Doc Fixes</h2>
      <span class="eyebrow">[ VERIFIED OFFICIAL QUOTES ]</span>
    </div>
    ${casesHtml || '<p class="muted">No questions recorded yet.</p>'}
  </section>

  <section class="panel">
    <div class="sec-head">
      <h2>03 · Storage &amp; Privacy Profile</h2>
      <span class="eyebrow">[ $0/MO LOCAL BROWSER STORAGE ]</span>
    </div>
    <ul>
      <li><strong>Storage Cost:</strong> $0/mo Local Browser Storage — everything stays privately inside your browser with zero external database servers.</li>
      <li><strong>AI Requests:</strong> ${completedCalls} completed request(s) via <code>${htmlEscape(run.providerSnapshot?.model || 'Configured AI Model')}</code>.</li>
      <li><strong>Privacy &amp; Footprint:</strong> Zero third-party libraries or tracking scripts; only public Zebra questions and official TechDocs pages are analyzed.</li>
    </ul>
  </section>
</main>
</body>
</html>`;
}

export function buildConsolidatedPatchBundleMarkdown(run) {
  if (!run || typeof run !== 'object') {
    throw new Error('Valid HarnessRun object required to build Mintlify patch bundle.');
  }
  const ledger = Array.isArray(run.caseLedger) ? run.caseLedger : [];
  const humanReviews = Array.isArray(run.humanReviews) ? run.humanReviews : [];
  const summary = getCanonicalPatternSummary(run);
  const slug = buildExportSlug(run);

  const templateCaseIds = new Set(
    (summary.patterns || [])
      .filter(p => p.patternKind === 'TEMPLATE_LINEAGE_SPREAD')
      .flatMap(p => p.supportingCaseIds || [])
  );

  const groups = {
    'Active Live': new Map(),
    'Template Lineage': new Map(),
    'Archive / Redirect Stub': new Map(),
  };

  const fixedLive = [];
  const controls = [];
  const timedOut = [];
  const needsInfo = [];

  for (const c of ledger) {
    const eff = computeEffectiveCaseDisposition(c, humanReviews);
    const isTimedOut = eff.effectiveDisposition === 'UNRESOLVED' && isTimedOutRetryEntry(c);
    const liveStatus = classifyLiveStatus({ ...c, effectiveDisposition: eff.effectiveDisposition });
    const editTier = classifyEditTier(c, isTimedOut ? 'TIMED_OUT_RETRY' : eff.effectiveDisposition);

    if (isTimedOut) {
      timedOut.push(c);
      continue;
    }
    if (eff.effectiveDisposition === 'UNRESOLVED') {
      needsInfo.push(c);
      continue;
    }
    if (eff.effectiveDisposition === 'NO_CHANGE_CANDIDATE') {
      controls.push(c);
      continue;
    }
    if (liveStatus === 'FIXED_LIVE') {
      fixedLive.push(c);
      continue;
    }
    if (eff.effectiveDisposition !== 'DOCUMENTATION_REVIEW_CANDIDATE' || !c.proposedRevisionDraft) {
      continue;
    }

    const bucketName =
      liveStatus === 'ARCHIVE_STUB'
        ? 'Archive / Redirect Stub'
        : templateCaseIds.has(c.id)
        ? 'Template Lineage'
        : 'Active Live';
    const pageUrl =
      validateSafeTechDocsHyperlink(c.proposedRevisionDraft.targetUrl, {
        allowUniversalHttps: isCustomDocsCaseEntry(c),
      }) || String(c.proposedRevisionDraft.targetUrl || 'Official TechDocs Page');
    const pageKey = pageUrl.split('#')[0];
    const bucket = groups[bucketName];
    const list = bucket.get(pageKey) || [];
    list.push({
      caseEntry: c,
      draft: c.proposedRevisionDraft,
      liveStatus,
      editTier,
      pendingEngCheck: Boolean(eff.pendingEngCheck),
      pageUrl,
    });
    bucket.set(pageKey, list);
  }

  const lines = [];
  lines.push(`# Zebra TechDocs Patch Bundle — ${slug}`);
  lines.push('');
  lines.push(`> Ready-to-review Mintlify-style documentation patch bundle generated locally on ${new Date().toISOString().slice(0, 10)}. Every edit requires maintainer and engineering verification before merging.`);
  lines.push('');
  lines.push(`- **Questions Reviewed:** ${summary.totalUniqueCases}`);
  lines.push(`- **Recurring Patterns:** ${summary.recurringPatternCount} (${summary.independentCrossCasePatternCount} independent cross-case, ${summary.templateLineagePatternCount} template lineage)`);
  lines.push(`- **Timed Out / Retry Needed:** ${timedOut.length}`);
  lines.push(`- **Needs Device Info:** ${needsInfo.length}`);
  lines.push('');

  for (const [bucketName, pageMap] of Object.entries(groups)) {
    lines.push(`## ${bucketName}`);
    lines.push('');
    if (pageMap.size === 0) {
      lines.push('*No pending edits in this group.*');
      lines.push('');
      continue;
    }
    for (const [pageKey, items] of pageMap.entries()) {
      lines.push(`### Page: <${pageKey}>`);
      lines.push('');
      for (const item of items) {
        const heading = stripInternalHashIds(sanitizeVisibleDisplayText(item.draft.sectionHeading || 'Target Section'));
        const orig = sanitizeVisibleDisplayText(item.draft.originalExcerpt || '').trim();
        const prop = sanitizeVisibleDisplayText(stripDraftPrefix(getEffectiveProposedWording(item.draft))).trim();
        const engQ = sanitizeVisibleDisplayText(item.draft.engineeringVerificationQuestion || '').trim();
        const ed = formatHumanEditionLabel(item.caseEntry.edition) || 'Official Guide';
        const srcUrl = !isAdHocSourceUrl(item.caseEntry.forum_url) && item.caseEntry.forum_url
          ? item.caseEntry.forum_url
          : 'Direct TechDocs Audit';
        lines.push(`#### ${heading} (${ed})${item.pendingEngCheck ? ' [Pending Eng Check]' : ''}`);
        lines.push(`- **Edit Tier:** ${formatHumanEditTier(item.editTier)} | **Live Status:** ${formatHumanLiveStatus(item.liveStatus)} | **Source:** ${srcUrl}`);
        lines.push('');
        lines.push('```diff');
        for (const l of orig.split('\n')) {
          lines.push(`- ${l}`);
        }
        for (const l of prop.split('\n')) {
          lines.push(`+ ${l}`);
        }
        lines.push('```');
        if (engQ) {
          lines.push(`- **Engineering Check:** ${engQ}`);
        }
        lines.push('');
      }
    }
  }

  if (fixedLive.length || controls.length || timedOut.length || needsInfo.length) {
    lines.push('## Non-Edit Summary');
    lines.push('');
    if (fixedLive.length) lines.push(`- **Fixed Live (${fixedLive.length}):** Verified resolved on live TechDocs.`);
    if (controls.length) lines.push(`- **Clean Controls / No Change (${controls.length}):** Published TechDocs already answer these questions.`);
    if (timedOut.length) lines.push(`- **Timed Out / Retry Needed (${timedOut.length}):** Automated checks timed out; re-run before editing.`);
    if (needsInfo.length) lines.push(`- **Needs Device Info (${needsInfo.length}):** Confirm device build or product version first.`);
    lines.push('');
  }
  return lines.join('\n');
}

export function buildHarnessPrintExecutiveBriefHtml(
  run,
  { theme = 'light', colorScheme = 'light', includeStyleTag = true } = {}
) {
  if (!run || typeof run !== 'object') {
    throw new Error('Valid HarnessRun object required to build 2-page executive brief.');
  }
  const ledger = Array.isArray(run.caseLedger) ? run.caseLedger : [];
  const humanReviews = Array.isArray(run.humanReviews) ? run.humanReviews : [];
  const summary = getCanonicalPatternSummary(run);
  const slug = buildExportSlug(run);
  const isForest = theme === 'forest';
  const isDark = colorScheme === 'dark';

  const bg = isForest ? '#f8f9f5' : isDark ? '#fbfaf8' : '#fbfaf8';
  const surface = isForest ? '#f0f3eb' : '#f5f4f1';
  const paper = isForest ? '#fcfdf9' : '#fffefa';
  const ink = isForest ? '#1d3b2a' : '#181715';
  const bodyInk = isForest ? '#233c2e' : '#2b2926';
  const muted = isForest ? '#4c5f53' : '#585653';
  const line = isForest ? '#9ca89d' : '#aba9a4';
  const accent = isForest ? '#1d3b2a' : '#002fa7';
  const warn = '#9e3b28';
  const ok = '#155e4a';

  const truncateAtWord = (val, maxLen) => {
    const s = String(val || '').replace(/\s+/g, ' ').trim();
    if (s.length <= maxLen) return s;
    const sliced = s.slice(0, maxLen);
    const lastBreak = Math.max(sliced.lastIndexOf(' '), sliced.lastIndexOf('/'), sliced.lastIndexOf(','));
    const cut = lastBreak >= Math.floor(maxLen * 0.55) ? sliced.slice(0, lastBreak) : sliced;
    return `${cut.replace(/[\s.,;:/—–-]+$/, '')}…`;
  };

  const cleanText = val =>
    stripInternalHashIds(sanitizeVisibleDisplayText(String(val || '')))
      .replace(/:\s*Click to enlarge;\s*ESC to exit\.?/gi, '')
      .replace(/\s*Click to enlarge;\s*ESC to exit\.?/gi, '')
      .replace(/\s*\(cross-model verifier:\s*[^)]*\)/gi, '')
      .replace(/\bZebra\s+EMC\s+case\(s\)/gi, 'public Zebra questions')
      .replace(/\bZebra\s+EMC\b/gi, 'Zebra')
      .replace(/\brecorded honestly in skippedCases\b/gi, 'that could not be loaded')
      .replace(/\bskippedCases\b/gi, 'unloaded forum links')
      .replace(/\bmaxTokens=\d+\s*@writer\s+completion\s+pass\b/gi, 'per-case drafting pass')
      .replace(/\b@writer\b/gi, 'drafting pass')
      .replace(/\bcandidate\(s\)/gi, 'candidates')
      .replace(/\bcontrol\(s\)/gi, 'controls')
      .replace(/\bcase\(s\)/gi, 'questions')
      .replace(/\bpattern\(s\)/gi, 'patterns')
      .replace(/\bdraft\(s\)/gi, 'drafts')
      .replace(/(\d+)\s+timed-out\s+retry\b/gi, '$1 timed-out checks')
      .trim();

  const recurringRows = (summary.patterns || []).filter(
    p => p.patternScope !== 'NO_PATTERN_ESTABLISHED'
  );
  const patternTableRowsHtml = recurringRows.length
    ? recurringRows
        .slice(0, 6)
        .map(p => {
          const hp = formatHumanPatternRow(p);
          const threadsLabel =
            hp.patternKind === 'TEMPLATE_LINEAGE_SPREAD'
              ? `${hp.caseCount} thread${hp.caseCount === 1 ? '' : 's'} (1 template lineage)`
              : `${hp.caseCount} independent thread${hp.caseCount === 1 ? '' : 's'}`;
          return `<tr>
            <td><strong>${htmlEscape(cleanText(hp.themeLabel))}</strong></td>
            <td><span class="tier tier-${hp.editTier === 'BLOCKING' ? 'blocking' : 'clarity'}">${htmlEscape(formatHumanEditTier(hp.editTier))}</span></td>
            <td>${htmlEscape(threadsLabel)}</td>
            <td>${htmlEscape(truncateAtWord(cleanText(hp.recommendation), 195))}</td>
          </tr>`;
        })
        .join('\n')
    : `<tr><td colspan="4" class="muted">No cross-case rule reached 2 independent questions in this study; individual page fixes are summarized on Page 2.</td></tr>`;

  const vocabRows = (summary.vocabularyMismatches || []).slice(0, 7);
  const vocabHtml = vocabRows.length
    ? vocabRows
        .map(v => {
          const safeUrl = validateSafeTechDocsHyperlink(v.techDocsUrl);
          const linkCell = safeUrl
            ? `<a href="${htmlEscape(safeUrl)}">${htmlEscape(formatHumanEditionLabel(v.productEdition) || 'Official Guide')}</a>`
            : htmlEscape(formatHumanEditionLabel(v.productEdition) || 'Official Guide');
          return `<tr>
            <td><code>${htmlEscape(cleanText(v.developerTerm))}</code></td>
            <td><strong>${htmlEscape(cleanText(v.officialTerm))}</strong></td>
            <td class="num">${v.count}</td>
            <td>${linkCell}</td>
          </tr>`;
        })
        .join('\n')
    : `<tr><td colspan="4" class="muted">No developer-to-official terminology mismatches flagged in this study.</td></tr>`;

  const sortedDiffCandidates = ledger
    .map(c => {
      const eff = computeEffectiveCaseDisposition(c, humanReviews);
      const isTimedOut = eff.effectiveDisposition === 'UNRESOLVED' && isTimedOutRetryEntry(c);
      const editTier = classifyEditTier(c, isTimedOut ? 'TIMED_OUT_RETRY' : eff.effectiveDisposition);
      const liveStatus = classifyLiveStatus({ ...c, effectiveDisposition: eff.effectiveDisposition });
      return { c, eff, editTier, liveStatus };
    })
    .filter(x => x.eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && x.c.proposedRevisionDraft)
    .sort((a, b) => (a.editTier === 'BLOCKING' ? -1 : 1) - (b.editTier === 'BLOCKING' ? -1 : 1));
  const seenDiffKeys = new Set();
  const dedupedDiffs = [];
  for (const item of sortedDiffCandidates) {
    const d = item.c.proposedRevisionDraft;
    const urlKey = String(d.targetUrl || '').split('#')[0].replace(/\/+$/, '').toLowerCase();
    const secKey = String(d.sectionHeading || '').trim().toLowerCase();
    const dedupKey = `${urlKey}|${secKey}`;
    if (urlKey && seenDiffKeys.has(dedupKey)) continue;
    if (urlKey) seenDiffKeys.add(dedupKey);
    dedupedDiffs.push(item);
  }
  const diffCandidates = dedupedDiffs.slice(0, 5);
  const diffShowingNote =
    dedupedDiffs.length > diffCandidates.length
      ? `<p class="muted diff-showing-note">Showing top ${diffCandidates.length} of ${dedupedDiffs.length} suggested edits (Blocking first). Full edit queue is included in the Markdown Patch Bundle and CSV/Excel exports.</p>`
      : '';

  const SPECIFIC_API_HEADINGS = {
    getprofileslist: 'GetProfilesList',
    getconfig: 'GetConfig',
    getscannerstatus: 'GetScannerStatus',
    enumeratescanners: 'EnumerateScanners',
    getactiveprofile: 'GetActiveProfile',
  };

  const diffsHtml = diffCandidates.length
    ? diffCandidates
        .map(({ c, eff, editTier, liveStatus }) => {
          const d = c.proposedRevisionDraft;
          const ed = formatHumanEditionLabel(c.edition) || 'Official Guide';
          const urlLower = String(d.targetUrl || '').toLowerCase();
          const apiKeyMatch = Object.keys(SPECIFIC_API_HEADINGS).find(k => urlLower.includes(`/${k}/`));
          const baseHeading = apiKeyMatch
            ? SPECIFIC_API_HEADINGS[apiKeyMatch]
            : cleanText(d.sectionHeading || c.title || 'Target Section');
          const heading = truncateAtWord(baseHeading, 64);
          const before = truncateAtWord(cleanText(d.originalExcerpt || ''), 210);
          const after = truncateAtWord(cleanText(stripDraftPrefix(getEffectiveProposedWording(d))), 320);
          const engQ = truncateAtWord(cleanText(d.engineeringVerificationQuestion || ''), 175);
          const safeUrl = validateSafeTechDocsHyperlink(d.targetUrl, {
            allowUniversalHttps: isCustomDocsCaseEntry(c),
          });
          const engBadge = eff.pendingEngCheck ? '<span class="badge badge-eng">Pending Eng Check</span>' : '';
          return `<article class="diff-item">
            <div class="diff-head">
              <strong>${htmlEscape(ed)} — ${htmlEscape(heading)}</strong>
              <span class="diff-badges">
                <span class="tier tier-${editTier === 'BLOCKING' ? 'blocking' : 'clarity'}">${htmlEscape(formatHumanEditTier(editTier))}</span>
                <span class="badge">${htmlEscape(formatHumanLiveStatus(liveStatus))}</span>
                ${engBadge}
              </span>
            </div>
            <div class="diff-cols">
              <div><span class="col-lbl">Before:</span> ${htmlEscape(before)}</div>
              <div><span class="col-lbl">After:</span> ${htmlEscape(after)}</div>
            </div>
            <div class="diff-foot">
              ${engQ ? `<span><strong>Engineering check:</strong> ${htmlEscape(engQ)}</span>` : ''}
              ${safeUrl ? `<span class="diff-link-wrap">${engQ ? '&nbsp;·&nbsp;' : ''}<a href="${htmlEscape(safeUrl)}">TechDocs</a></span>` : ''}
            </div>
          </article>`;
        })
        .join('\n')
    : `<p class="muted">No copy-paste CMS diffs pending in this batch.</p>`;

  const rawGoalTitle = cleanText(run.goal || '');
  const execHeadline =
    rawGoalTitle && rawGoalTitle.length <= 64
      ? rawGoalTitle
      : 'Zebra TechDocs Audit: Executive Brief';
  const execText =
    cleanText(run.writerReport?.executiveSummary) ||
    `Reviewed ${summary.totalUniqueCases} public Zebra developer questions against exact-version official TechDocs: ${summary.reviewCandidateCount} suggested edits, ${summary.noChangeCount} already clear, ${summary.needsDeviceInfoCount} needing device info, and ${summary.timedOutRetryCount} timed out (retry needed).`;

  const timeoutItem =
    summary.timedOutRetryCount > 0
      ? `<li><strong>Timed Out / Retry Needed (${summary.timedOutRetryCount}):</strong> Automated AI checks timed out or reached a runtime limit. Re-run these checks before assuming developer input is missing.</li>`
      : '';
  const needsInfoItem = `<li><strong>Needs Device Info (${summary.needsDeviceInfoCount}):</strong> Held honestly until exact device build, OS level, or product edition is confirmed.</li>`;
  const controlItem = `<li><strong>Clean Controls (${summary.noChangeCount}):</strong> Existing versioned TechDocs already answer these developer questions — no edit needed.</li>`;

  const pendingEngCount = ledger.filter(c => computeEffectiveCaseDisposition(c, humanReviews).pendingEngCheck).length;
  const pendingEngItem = pendingEngCount > 0
    ? `<li><strong>Pending Engineering Check (${pendingEngCount}):</strong> Kept in Suggested Doc Fixes with full Before → After diffs until engineering confirms the exact behavior.</li>`
    : '';
  const generatedDate = new Date().toISOString().slice(0, 10);
  const footerLabel = `Zebra TechDocs Assistant · ${generatedDate}`;
  const styleBlock = includeStyleTag
    ? `<style>
  @page{size:letter;margin:9mm 11mm}
  *,*::before,*::after{box-sizing:border-box}
  body{margin:0;background:${bg};color:${bodyInk};font-family:"Atkinson Hyperlegible Next","Segoe UI",sans-serif;font-size:8.8pt;line-height:1.34;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .brief-page{max-width:7.7in;margin:0 auto;padding:4px 0 2px;background:${bg}}
  .brief-page-1{page-break-after:always;break-after:page}
  .brief-page-2{page-break-before:always;break-before:page}
  .masthead{border-top:3px solid ${accent};border-bottom:1px solid ${line};padding:6px 0 8px;margin-bottom:8px}
  .eyebrow{font-family:"Atkinson Hyperlegible Mono","Cascadia Code",monospace;font-size:6.8pt;letter-spacing:.1em;text-transform:uppercase;color:${muted};display:block;margin-bottom:2px}
  h1{font-family:"Newsreader",Georgia,serif;font-size:17.5pt;line-height:1.14;color:${ink};margin:0 0 4px}
  h2{font-family:"Newsreader",Georgia,serif;font-size:11.2pt;line-height:1.2;color:${ink};margin:9px 0 4px;padding-bottom:2px;border-bottom:1px solid ${line}}
  p{margin:0 0 5px}
  .summary-lead{font-size:8.7pt;color:${bodyInk};background:${paper};border-left:2.5px solid ${accent};padding:6px 9px;margin:6px 0 8px}
  .kpi-row{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:6px 0 8px}
  .kpi{background:${surface};padding:5px 7px;border-top:2px solid ${accent}}
  .kpi-num{font-size:14pt;font-weight:700;color:${ink};line-height:1.1;font-variant-numeric:tabular-nums}
  .kpi-lbl{font-size:6.8pt;color:${muted};text-transform:uppercase;letter-spacing:.05em;margin-top:2px}
  table{width:100%;border-collapse:collapse;font-size:7.9pt;margin:3px 0 6px;break-inside:avoid}
  tr{break-inside:avoid}
  th,td{border-bottom:1px solid ${line};padding:4px 5px;text-align:left;vertical-align:top}
  th{font-family:"Atkinson Hyperlegible Mono","Cascadia Code",monospace;font-size:6.6pt;text-transform:uppercase;letter-spacing:.06em;color:${muted};background:${surface}}
  td.num{text-align:right;font-variant-numeric:tabular-nums}
  code{font-family:"Atkinson Hyperlegible Mono","Cascadia Code",monospace;font-size:7.3pt;color:${ink}}
  .diff-badges{white-space:nowrap}
  .tier,.badge{display:inline-block;font-family:"Atkinson Hyperlegible Mono","Cascadia Code",monospace;font-size:6.4pt;text-transform:uppercase;padding:1px 5px;border-radius:2px;margin-left:3px}
  .tier-blocking{background:${warn};color:#fffefa}
  .tier-clarity{background:${accent};color:#fffefa}
  .badge{background:${surface};color:${muted};border:1px solid ${line}}
  .badge-eng{background:#f8f3e7;color:#7d5612;border-color:#7d5612}
  .diff-item{background:${paper};border-bottom:1px solid ${line};border-left:2.5px solid ${accent};padding:5px 8px;margin-bottom:5px;break-inside:avoid}
  .diff-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:8.3pt;margin-bottom:2px;color:${ink}}
  .diff-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;font-size:7.5pt;line-height:1.3}
  .diff-cols>div,.diff-foot{min-width:0;overflow-wrap:anywhere;word-break:break-word}
  .col-lbl{font-weight:700;color:${ink}}
  .diff-foot{font-size:7.1pt;color:${muted};margin-top:2px}
  .limits-list{margin:3px 0 6px;padding-left:16px;font-size:8pt}
  .limits-list li{margin-bottom:2px}
  .brief-footer{border-top:1px solid ${line};padding-top:4px;margin-top:7px;display:flex;justify-content:space-between;font-size:6.8pt;color:${muted}}
  a{color:${accent};text-decoration:none}
  .muted{color:${muted}}
  .ok{color:${ok}}
  @media screen{body{padding:16px}.brief-page{box-shadow:0 1px 4px rgba(24,23,21,.08);padding:20px 24px;margin-bottom:16px}}
</style>`
    : '';

  return `<!doctype html>
<html lang="en" data-theme="${isForest ? 'forest' : 'light'}" data-scheme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Executive Brief (2-Page) — ${htmlEscape(slug)}</title>
${styleBlock}
</head>
<body>
<section class="brief-page brief-page-1">
  <header class="masthead">
    <span class="eyebrow">Zebra TechDocs Assistant · 2-Page Executive Brief · ${htmlEscape(generatedDate)}</span>
    <h1>${htmlEscape(execHeadline)}</h1>
    <p class="muted">Client-side local audit · $0/mo browser storage · Exact-version official TechDocs citations only</p>
  </header>

  <div class="summary-lead">${htmlEscape(execText)}</div>

  <div class="kpi-row">
    <div class="kpi"><div class="kpi-num">${summary.totalUniqueCases}</div><div class="kpi-lbl">Questions</div></div>
    <div class="kpi"><div class="kpi-num">${summary.reviewCandidateCount}</div><div class="kpi-lbl">Doc Edits</div></div>
    <div class="kpi"><div class="kpi-num">${summary.recurringPatternCount}</div><div class="kpi-lbl">Recurring Rules</div></div>
    <div class="kpi"><div class="kpi-num">${summary.noChangeCount}</div><div class="kpi-lbl">Already Clear</div></div>
    <div class="kpi"><div class="kpi-num">${summary.timedOutRetryCount > 0 ? summary.timedOutRetryCount : summary.needsDeviceInfoCount}</div><div class="kpi-lbl">${summary.timedOutRetryCount > 0 ? 'Timed Out' : 'Needs Info'}</div></div>
  </div>

  <h2>Top Recurring Writing Rules</h2>
  <table>
    <thead><tr><th>Writing Rule</th><th>Tier</th><th>Threads Affected</th><th>Editorial Action</th></tr></thead>
    <tbody>${patternTableRowsHtml}</tbody>
  </table>

  <h2>Developer-to-Official Vocabulary Mismatches</h2>
  <table>
    <thead><tr><th>Developer Term</th><th>Official Term</th><th>Refs</th><th>TechDocs Edition</th></tr></thead>
    <tbody>${vocabHtml}</tbody>
  </table>

  <h2>Audit Outcome Snapshot</h2>
  <table class="brief-scope-table">
    <thead><tr><th>Bucket</th><th>Count</th><th>Recommended Editorial Action</th></tr></thead>
    <tbody>
      <tr><td><strong>Suggested Doc Fixes</strong></td><td class="num">${summary.reviewCandidateCount}</td><td>Review Before → After edits on Page 2 and confirm runtime behavior with engineering.</td></tr>
      <tr><td><strong>Docs Already Clear</strong></td><td class="num">${summary.noChangeCount}</td><td>Leave published TechDocs unchanged; draft verified replies from exact-version sections.</td></tr>
      <tr><td><strong>Needs Device Info</strong></td><td class="num">${summary.needsDeviceInfoCount}</td><td>Request exact device build, OS level, or product version before editing docs.</td></tr>
      <tr><td><strong>Timed Out / Retry Needed</strong></td><td class="num">${summary.timedOutRetryCount}</td><td>Re-run timed-out worker checks separately so they are not confused with missing info.</td></tr>
    </tbody>
  </table>

  <footer class="brief-footer">
    <span>Page 1 of 2 · ${htmlEscape(footerLabel)}</span>
    <span>Independent cross-case patterns separated from edition template clones</span>
  </footer>
</section>

<section class="brief-page brief-page-2">
  <header class="masthead">
    <span class="eyebrow">Page 2 · Actionable Edits &amp; Honest Limits</span>
    <h2>Ready CMS Diffs (Blocking &amp; Clarity)</h2>
  </header>
  ${diffShowingNote}
  ${diffsHtml}

  <h2>Honest Limitations &amp; Engineering Checks</h2>
  <ul class="limits-list">
    ${controlItem}
    ${pendingEngItem}
    ${needsInfoItem}
    ${timeoutItem}
    <li><strong>Verification Boundary:</strong> Public forum questions show where developers asked for help; they do not prove a developer read TechDocs first. Every proposed edit requires maintainer and engineering signoff before publishing.</li>
    <li><strong>Live Redirect Safety:</strong> Archive redirect stubs are flagged separately so editors apply changes to active live TechDocs pages first.</li>
    <li><strong>Next Action:</strong> Use the consolidated Markdown Patch Bundle export to review grouped diffs directly inside Git/CMS pull requests.</li>
  </ul>

  <footer class="brief-footer">
    <span>Page 2 of 2 · ${htmlEscape(footerLabel)}</span>
    <span>Client-ready stakeholder brief · Local audit edition</span>
  </footer>
</section>
</body>
</html>`;
}

