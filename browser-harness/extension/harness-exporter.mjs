// Client Report, 12-Column CSV, and Spec-Compliant 3-Sheet Native OOXML (.xlsx) Exporter.
// Resolves all 7 OOXML hazards audited in HC-09: >26 col naming, 12-col auto-filter,
// conditional <hyperlinks> & rels, #anchor TechDocs URLs, non-overlapping rId1..rId4,
// ECMA-376 _x005F_xHHHH_ escaping, <=32K cell safe bound, and formula-prefix protection.

import { csvCell } from './client-export.js';
import {
  computeEffectiveCaseDisposition,
  isAdHocSourceUrl,
  isAdjudicableEvidence,
  synthesizeCrossCasePatterns,
} from './domain-skills.mjs';
import {
  formatHumanDisposition,
  formatHumanEditionLabel,
  formatHumanPatternRow,
  formatHumanRunStatus,
  sanitizeVisibleDisplayText,
} from './universe-model.mjs';

export const CLIENT_CSV_COLUMNS = Object.freeze([
  'Case Ref ID (Public Forum)',
  'Feature/Component',
  'Documentation Root Cause Category',
  'Target TechDocs Page/Section',
  'Root Cause Breakdown & Missing Content',
  'Recommended TechDocs Action',
  'Source Type',
  'Public Forum URL',
  'Reported Edition',
  'Review Status',
  'Evidence Scope',
  'Run ID',
]);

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

function validateSafeTechDocsHyperlink(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const u = new URL(rawUrl.trim());
    if (
      u.protocol !== 'https:' ||
      u.hostname !== 'techdocs.zebra.com' ||
      u.username ||
      u.password ||
      u.port ||
      u.search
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

function mapClientCategory(effectiveDisposition, effectiveTheme, humanFindApply) {
  if (effectiveDisposition === 'NO_CHANGE_CANDIDATE') return 'Information sufficient';
  if (effectiveDisposition === 'UNRESOLVED') return 'Insufficient evidence';
  switch (effectiveTheme) {
    case 'CONTRACT_TERMINOLOGY_CONSISTENCY':
      return 'Conflicting documentation';
    case 'TASK_PATH_FINDABILITY':
      return humanFindApply === 'FRAGMENTED_MULTI_PAGE' ? 'Hard to find' : 'Hard to apply';
    case 'VERSION_APPLICABILITY_BOUNDARY':
      return 'Hard to apply';
    case 'STATE_TROUBLESHOOTING_VERIFICATION':
      return 'Missing information';
    default:
      return 'Hard to apply';
  }
}

function buildClientMatrixRows(run) {
  const ledger = run?.caseLedger || [];
  const humanReviews = run?.humanReviews || [];

  return ledger.map(c => {
    const eff = computeEffectiveCaseDisposition(c, humanReviews);
    const draftTargetClean = String(c.proposedRevisionDraft?.targetUrl || '').split('#')[0];
    const citedEvId = (c.verifiedClaims || [])
      .flatMap(vc => vc.citations || [])
      .find(cit => cit.valid && isAdjudicableEvidence(cit))?.evidenceId;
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
    const safeLink = primaryEv ? validateSafeTechDocsHyperlink(primaryEv.url) : null;
    const targetDisplay = primaryEv
      ? `${primaryEv.url} (${primaryEv.sectionHeading || 'Section'})`
      : 'No verified exact-edition TechDocs target';

    const category = mapClientCategory(
      eff.effectiveDisposition,
      eff.effectiveTheme,
      c.humanFindApply
    );
    const feature = `${String(c.reportedProduct || 'EMC').toUpperCase()} · ${
      primaryEv?.sectionHeading || c.title || c.id
    }`.slice(0, 180);

    const breakdownParts = [
      `Outcome A (Pre-post Find/Apply): ${c.humanFindApply}.`,
      `Outcome B (Grounded AI Answerability): ${c.answerability}.`,
      `Summary: ${c.cautiousAnswer}`,
      `Missing/Unverified Context: ${c.missingContext}`,
      `Gate Audit: ${c.gateReason}`,
    ];
    if (c.patchNote) breakdownParts.push(`Patch Note: ${c.patchNote}`);
    if (c.archiveRedirectNotice) {
      breakdownParts.push('Archive Notice: Live browsers redirect this page to the TechDocs archive site.');
    }
    const breakdown = breakdownParts.join(' ');

    const actionText =
      eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
        ? c.proposedRevisionDraft
          ? `${c.proposedRevisionDraft.proposedWording} | Engineering Check: ${c.proposedRevisionDraft.engineeringVerificationQuestion}`
          : `[DRAFT — REVIEW CANDIDATE] ${c.writerGuidance || 'Review target section with engineering.'}`
        : eff.effectiveDisposition === 'NO_CHANGE_CANDIDATE'
        ? 'No documentation change recommended — existing exact-edition TechDocs directly cover the question.'
        : `Withhold edit (${eff.effectiveDisposition}): ${c.writerGuidance || c.missingContext}`;

    const reviewStatus = eff.humanReviewed
      ? `HUMAN_${eff.humanDecision}${eff.humanNote ? ': ' + eff.humanNote : ''}`
      : `MODEL_${eff.effectiveDisposition}_PENDING_HUMAN_REVIEW`;

    const scopeText = c.hasExactEditionEvidence
      ? 'EXACT_EDITION_VERIFIED'
      : c.evidenceMatchLevel === 'MINOR_LINE_PATCH'
      ? 'MINOR_LINE_PATCH_MATCH'
      : 'PATCH_OR_PLATFORM_UNVERIFIED';

    const isAdHoc = isAdHocSourceUrl(c.forum_url);

    return {
      caseId: c.id,
      safeLink,
      cells: [
        isAdHoc ? `L1-TRIAGE/${c.id}` : `PUBLIC-FORUM/${c.id}`,
        feature,
        category,
        targetDisplay,
        breakdown,
        actionText,
        isAdHoc ? 'Ad-Hoc L1 / Developer Question — not an SPR' : 'Public forum — not an SPR',
        isAdHoc ? '' : c.forum_url || '',
        c.edition || '',
        reviewStatus,
        scopeText,
        run.runId,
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
    const cleanAnswer = sanitizeVisibleDisplayText(c.cautiousAnswer || '');
    const copyableCitedReply = hasVerifiedCitations
      ? `${cleanAnswer}\n\nVerified Zebra TechDocs References:\n` +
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
        c.cautiousAnswer || c.writerGuidance || disp.shortAction
      ),
      targetUrl,
      targetSection,
      hasVerifiedCitations,
      copyableCitedReply,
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
  const rulesDetail =
    patterns.establishedCandidatePatterns > 0
      ? `${patterns.establishedCandidatePatterns} recurring writing ${ruleWord}${hasCrossProductPattern ? ' across products' : ''}: ${establishedThemes.join(', ')}.`
      : 'No cross-case writing patterns yet — verify more exact-version questions to spot shared trends.';
  const clarificationsDetail =
    patterns.reviewCandidateCount > 0
      ? `${patterns.reviewCandidateCount} exact-version TechDocs section${patterns.reviewCandidateCount === 1 ? ' is' : 's are'} ready for side-by-side editorial review before any wording change is published.`
      : 'No TechDocs wording edits proposed in this study.';
  const totalLabel = patterns.totalUniqueCases === 1 ? '1 question' : `${patterns.totalUniqueCases} questions`;
  const effCases = ledger.map((c) => ({
    c,
    eff: computeEffectiveCaseDisposition(c, humanReviews),
  }));
  const readyTotal = effCases.filter((x) => x.c.answerability === 'COMPLETE').length;
  const readyWithDocFix = effCases.filter(
    (x) =>
      x.c.answerability === 'COMPLETE' &&
      x.eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
  ).length;
  const partialTotal = effCases.filter((x) => x.c.answerability === 'PARTIAL').length;
  const insufficientTotal = effCases.filter((x) => x.c.answerability === 'INSUFFICIENT').length;
  const readyClause =
    readyWithDocFix > 0
      ? `${readyTotal} ready to send (including ${readyWithDocFix} doc-fix ${readyWithDocFix === 1 ? 'case' : 'cases'} whose core reply works today)`
      : `${readyTotal} ready to send`;
  const answersDetail = `Of ${totalLabel}: ${patterns.noChangeCount} already clear, ${patterns.reviewCandidateCount} doc-fix ${patterns.reviewCandidateCount === 1 ? 'suggestion' : 'suggestions'}, and ${patterns.unresolvedCount} held — giving ${readyClause}, ${partialTotal} partial cited ${partialTotal === 1 ? 'reply' : 'replies'}, and ${insufficientTotal} ${insufficientTotal === 1 ? 'case needing' : 'cases needing'} more info.`;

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

  return {
    runIdShort: String(run.runId || '').slice(0, 8),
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
  const isCampus = !run?.providerSnapshot?.isExternalCloud;

  return {
    databaseServerCost: '$0 / month — 100% browser-local IndexedDB & chrome.storage (zero PostgreSQL/SQLite/Redis or backend server to host or patch).',
    llmInferenceCost: isCampus
      ? `$0 API fee on Northwestern/enterprise self-hosted OpenAI-compatible vLLM (${completedCalls} model calls${totalTokens ? ', ' + totalTokens.toLocaleString('en-US') + ' total tokens' : ''}).`
      : `Metered external API (${run?.providerSnapshot?.baseUrl}): ${completedCalls} model calls${totalTokens ? ', ' + totalTokens.toLocaleString('en-US') + ' total tokens' : ''} (~$0.01–$0.05 per 5-case run on flash/mini-tier models).`,
    runtimeDependencies: '0 third-party npm runtime packages — native Chrome MV3 ES modules avoid supply-chain CVEs and bundler breakage.',
    routineMaintenanceTriggers: [
      'When Zebra launches a new EMC product slug on techdocs.zebra.com: add the slug to ALLOWED_PRODUCTS and official-document-intake.mjs (~5 lines).',
      'When developer.zebra.com updates its Drupal article CSS selector: update extractForumAuthorOnly selector in forum-author-intake.mjs.',
      'When switching enterprise LLM gateways: select or enter the new OpenAI-compatible /v1 URL in Console Settings (zero code edits).',
    ],
  };
}

export function buildHarnessMarkdownReport(run) {
  if (!run || typeof run !== 'object') {
    throw new Error('Valid HarnessRun object required to build Markdown report.');
  }
  const patterns = synthesizeCrossCasePatterns(run.caseLedger || [], run.humanReviews || []);
  const cost = buildUsageAndMaintenanceCostSummary(run);
  const lines = [];

  lines.push('# Zebra EMC TechDocs — Multi-Agent Evidence & Barrier Analysis Report');
  lines.push('');
  lines.push(`- **Run ID:** \`${run.runId}\``);
  lines.push(`- **Generated At:** \`${new Date().toISOString()}\``);
  lines.push(`- **Research Goal:** ${run.goal}`);
  lines.push(`- **Model & Endpoint:** \`${run.providerSnapshot?.model}\` via \`${run.providerSnapshot?.baseUrl}\``);
  lines.push(`- **EGM Skill Catalog:** \`v${run.skillCatalogVersion}\` (\`sha256:${String(run.skillCatalogSha256 || '').slice(0, 16)}…\`)`);
  lines.push(`- **Data Scope:** Public Zebra Enterprise Mobile Computing forum author first-posts + exact-edition official TechDocs only (**zero internal SPRs, zero forum replies, zero Stack Overflow stats**).`);
  lines.push('');

  lines.push('## 1. Executive Summary (Outcome A vs. Outcome B)');
  lines.push('');
  if (run.writerReport?.executiveSummary) {
    lines.push(run.writerReport.executiveSummary);
    lines.push('');
  }
  lines.push('| Metric | Count | Interpretation |');
  lines.push('|---|---:|---|');
  lines.push(`| Unique Public Forum Cases Analyzed | ${patterns.totalUniqueCases} | Deduplicated by canonical URL and question SHA-256 |`);
  lines.push(`| Documentation Review Candidates | ${patterns.reviewCandidateCount} | Exact-edition evidence + Analyst & stateless Goldfish convergence |`);
  lines.push(`| Sufficient-Doc Negative Controls (\`NO_CHANGE\`) | ${patterns.noChangeCount} | Existing TechDocs already answer the question; do **not** over-edit |`);
  lines.push(`| Unresolved / Context-Dependent Cases | ${patterns.unresolvedCount} | Honest abstention (patch/platform unverified or runtime context missing) |`);
  lines.push(`| Candidate Cross-Case Patterns (\`>= 2\` cases) | ${patterns.establishedCandidatePatterns} | Edition-stripped page-lineage & product proportionality enforced |`);
  lines.push(`| Human-Confirmed Patterns | ${patterns.humanConfirmedPatterns} | Requires \`>= 2\` human \`APPROVE_CANDIDATE\` signoffs |`);
  lines.push('');

  lines.push('## 2. Cross-Case Recurring Barrier Analysis & Proportionality');
  lines.push('');
  if (!patterns.patterns.length) {
    lines.push('> No documentation review candidates were identified in this run. Existing documentation sufficed or cases lacked exact-edition evidence.');
    lines.push('');
  } else {
    lines.push('| Theme | Independent Cases | Scope Classification | Approval Status | Supporting Cases | High-Level Writer Guidance |');
    lines.push('|---|---:|---|---|---|---|');
    for (const p of patterns.patterns) {
      lines.push(
        `| **${p.themeLabel}** | ${p.independentCaseCount} | \`${p.patternScope}\` | \`${p.approvalStatus}\` | ${p.supportingCaseIds.join(', ')} | ${p.writerGuidance} |`
      );
    }
    lines.push('');
  }

  lines.push('### Negative Controls & Unresolved Counter-Cases (Anti-Overgeneralization Ledger)');
  lines.push('');
  if (patterns.negativeControls.length) {
    for (const nc of patterns.negativeControls) {
      const ncSrc = isAdHocSourceUrl(nc.forumUrl)
        ? '[Ad-Hoc L1 / Developer Question]'
        : `<${nc.forumUrl}>`;
      lines.push(`- **Negative Control \`${nc.caseId}\` (${nc.edition}):** \`NO_CHANGE_CANDIDATE\` — ${nc.summary} (${ncSrc})`);
    }
  } else {
    lines.push('- *No `NO_CHANGE_CANDIDATE` cases in this batch.*');
  }
  if (patterns.unresolvedCounterCases.length) {
    for (const uc of patterns.unresolvedCounterCases) {
      const ucSrc = isAdHocSourceUrl(uc.forumUrl)
        ? '[Ad-Hoc L1 / Developer Question]'
        : `<${uc.forumUrl}>`;
      lines.push(`- **Unresolved Boundary \`${uc.caseId}\` (${uc.edition}):** \`UNRESOLVED\` — ${uc.reason} (${ucSrc})`);
    }
  }
  lines.push('');

  lines.push('## 3. Case-by-Case Evidence, Verbatim Quotes & Proposed Revision Drafts');
  lines.push('');
  for (const c of run.caseLedger || []) {
    const eff = computeEffectiveCaseDisposition(c, run.humanReviews || []);
    const isAdHoc = isAdHocSourceUrl(c.forum_url);
    lines.push(`### ${c.id}: ${c.title || (isAdHoc ? 'Ad-Hoc L1 / Developer Question' : c.forum_url)}`);
    if (isAdHoc) {
      lines.push('- **Source:** [Ad-Hoc L1 / Developer Question]');
    } else {
      lines.push(`- **Forum First Post:** <${c.forum_url}>`);
    }
    lines.push(`- **Reported Edition:** ${c.edition}`);
    lines.push(`- **Outcome A (Pre-post Developer Find & Apply):** \`${c.humanFindApply}\``);
    lines.push(`- **Outcome B (Post-post AI Answerability):** \`${c.answerability}\``);
    lines.push(`- **Effective Disposition:** \`${eff.effectiveDisposition}\`${eff.humanReviewed ? ` *(Human Adjudicated: \`${eff.humanDecision}\`)*` : ' *(Model Candidate — Pending Human Review)*'}`);
    lines.push(`- **Grounded Cautious Answer:** ${c.cautiousAnswer}`);
    lines.push(`- **Missing / Unverified Context:** ${c.missingContext}`);
    lines.push(`- **Quality Gate Rationale:** ${c.gateReason}`);
    if (c.patchNote) {
      lines.push(`- **Patch Note:** ${c.patchNote}`);
    }
    if (c.archiveRedirectNotice) {
      lines.push('- **Archive Notice:** Live browsers redirect this URL to the TechDocs archive site.');
    }
    if (c.writerGuidance) {
      lines.push(`- **Maintainer Guidance:** ${c.writerGuidance}`);
    }
    if (c.verifiedClaims?.length) {
      lines.push('- **Verified Exact Quotes:**');
      for (const vc of c.verifiedClaims) {
        for (const cit of vc.citations.filter(x => x.valid)) {
          lines.push(
            `  - \`[${cit.evidenceId}]\` <${cit.url}> (\`sha256:${String(cit.sourceDigest || '').slice(0, 12)}…\`, chars \`${cit.factsRawStart}..${cit.factsRawEnd}\`): *"${cit.quote}"*`
          );
        }
      }
    }
    if (c.proposedRevisionDraft && eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE') {
      const d = c.proposedRevisionDraft;
      lines.push('- **Proposed Revision Draft (Verified Exact-Edition Anchor):**');
      lines.push(`  - **Target Section:** <${d.targetUrl}> — *${d.sectionHeading}*`);
      lines.push(`  - **Current Verbatim Excerpt:** *"${d.originalExcerpt}"*`);
      lines.push(`  - **Candidate Revision:** ${d.proposedWording}`);
      lines.push(`  - **Engineering Verification Question:** ${d.engineeringVerificationQuestion}`);
    }
    lines.push('');
  }

  lines.push('## 4. Client Usage Cost & Maintenance Cost Guide');
  lines.push('');
  lines.push(`- **Database & Backend Server Cost:** ${cost.databaseServerCost}`);
  lines.push(`- **LLM Inference Cost:** ${cost.llmInferenceCost}`);
  lines.push(`- **Dependency & Security Maintenance:** ${cost.runtimeDependencies}`);
  lines.push('- **When Maintenance Updates Are Needed:**');
  for (const item of cost.routineMaintenanceTriggers) {
    lines.push(`  - ${item}`);
  }
  lines.push('');
  lines.push('---');
  lines.push('*Method Note: Forum posts establish developer questions, never proof that the author read TechDocs prior to posting. All outputs are candidate engineering/editorial aids requiring maintainer verification.*');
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

  // Sheet 1: Executive_and_Patterns
  const sheet1Rows = [
    ['Section / Theme', 'Metric / Scope', 'Status / Count', 'Details & Maintainer Guidance', 'Supporting / Counter Cases'],
    ['Run Metadata', 'Run ID & Model', run.status || 'COMPLETED', `Goal: ${run.goal} | Model: ${run.providerSnapshot?.model} (${run.providerSnapshot?.baseUrl})`, run.runId],
    ['Outcome Summary', 'Unique Public Forum Cases', String(patterns.totalUniqueCases), 'Strictly public forum first posts + exact-edition TechDocs (zero internal SPRs)', `Candidates: ${patterns.reviewCandidateCount}, No-Change: ${patterns.noChangeCount}, Unresolved: ${patterns.unresolvedCount}`],
    ['Cost & Operations', 'Database & Backend Cost', '$0 / Local Browser', cost.databaseServerCost, cost.runtimeDependencies],
    ['Cost & Operations', 'LLM Inference Cost', `${(run.llmLedger || []).filter(x => x.status === 'COMPLETED').length} calls`, cost.llmInferenceCost, `Skill Catalog v${run.skillCatalogVersion}`],
  ];
  for (const p of patterns.patterns) {
    sheet1Rows.push([
      `Theme: ${p.themeLabel}`,
      p.patternScope,
      `${p.independentCaseCount} case(s) (${p.approvalStatus})`,
      p.writerGuidance,
      p.supportingCaseIds.join(', '),
    ]);
  }
  for (const nc of patterns.negativeControls) {
    const ncSrc = isAdHocSourceUrl(nc.forumUrl) ? 'Ad-Hoc L1 / Developer Question' : nc.forumUrl;
    sheet1Rows.push([
      'Negative Control (No Edit)',
      nc.edition,
      'NO_CHANGE_CANDIDATE',
      nc.summary,
      `${nc.caseId} (${ncSrc})`,
    ]);
  }
  for (const uc of patterns.unresolvedCounterCases) {
    const ucSrc = isAdHocSourceUrl(uc.forumUrl) ? 'Ad-Hoc L1 / Developer Question' : uc.forumUrl;
    sheet1Rows.push([
      'Unresolved Counter-Case',
      uc.edition,
      'UNRESOLVED',
      uc.reason,
      `${uc.caseId} (${ucSrc})`,
    ]);
  }

  // Sheet 2: Case_Review_Matrix (12 columns, clickable TechDocs hyperlinks on col D = index 3)
  const sheet2Rows = [ [...CLIENT_CSV_COLUMNS] ];
  const sheet2Links = [];
  matrixRows.forEach((mr, idx) => {
    const rowIdx = idx + 1;
    sheet2Rows.push(mr.cells);
    if (mr.safeLink) {
      sheet2Links.push({
        rowIdx,
        colIdx: 3,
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
      const safeEvLink = validateSafeTechDocsHyperlink(ev.url);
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
    `<font><color rgb="FF005A9C"/><u/><sz val="10"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="3">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF18334A"/><bgColor indexed="64"/></patternFill></fill>` +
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
      colWidths: [24, 28, 26, 48, 62, 62, 24, 42, 26, 30, 26, 36],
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

      const safeDraftUrl = validateSafeTechDocsHyperlink(c.proposedRevisionDraft?.targetUrl);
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
                <div class="eyebrow">SUGGESTED CLEARER WORDING${draftLinkHtml}</div>
                <p>${htmlEscape(sanitizeVisibleDisplayText(c.proposedRevisionDraft.proposedWording))}</p>
                <p class="verify-q"><strong>Confirm with Engineering:</strong> ${htmlEscape(sanitizeVisibleDisplayText(c.proposedRevisionDraft.engineeringVerificationQuestion))}</p>
              </div>
            </div>`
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
        <p class="answer-box"><strong>Ready Reply:</strong> ${htmlEscape(sanitizeVisibleDisplayText(c.cautiousAnswer || disp.shortAction))}</p>
        ${c.patchNote ? `<p><span class="tag tag-info">${htmlEscape(sanitizeVisibleDisplayText(c.patchNote))}</span></p>` : ''}
        ${c.archiveRedirectNotice ? `<p><span class="tag tag-warn">Live browsers redirect this page to the TechDocs archive site.</span></p>` : ''}
        ${c.missingContext ? `<p><strong>Details to Confirm:</strong> ${htmlEscape(sanitizeVisibleDisplayText(c.missingContext))}</p>` : ''}
        ${verifiedQuotes ? `<ul class="quote-list">${verifiedQuotes}</ul>` : ''}
        ${draftBlock}
      </article>`;
    })
    .join('\n');

  const safeThemeAttr = htmlEscape(theme);
  const bg = isDark ? '#121417' : '#fafaf8';
  const paper = isDark ? '#181b20' : '#fdfdfb';
  const ink = isDark ? '#eceae4' : '#121417';
  const muted = isDark ? '#9ca3b0' : '#5a606d';
  const line = isDark ? '#2d323b' : '#d5d5ce';
  const accent = isDark ? '#8ab0ff' : '#002fa7';
  const orange = isDark ? '#e8957e' : '#a84a28';
  const green = isDark ? '#6fc7ae' : '#1f6354';

  const heroTitle =
    sanitizeVisibleDisplayText(run.goal) || 'Zebra TechDocs Question & Guide Review';
  const heroSummary = `Checked ${patterns.totalUniqueCases} public question${patterns.totalUniqueCases === 1 ? '' : 's'} against exact-version official Zebra TechDocs: ${patterns.reviewCandidateCount} suggested doc fix${patterns.reviewCandidateCount === 1 ? '' : 'es'}, ${patterns.noChangeCount} already clear, and ${patterns.unresolvedCount} needing device or version confirmation.`;
  const showcaseBadgeHtml = brief?.isBuiltinShowcase
    ? `<span class="tag tag-info">${htmlEscape(brief.showcaseLabel || 'Sample Study')}</span>`
    : '';

  return `<!doctype html>
<html lang="en" data-theme="${safeThemeAttr}" data-scheme="${isDark ? 'dark' : 'light'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Zebra TechDocs Assistant Report — ${htmlEscape(String(run.runId || '').slice(0, 8))}</title>
<style>
  *,*::before,*::after{box-sizing:border-box}
  body{margin:0;background:${bg};color:${ink};font-family:"Inter",system-ui,-apple-system,sans-serif;line-height:1.58;font-size:15px}
  .wrap{max-width:1040px;margin:0 auto;padding:32px 24px 64px}
  .hero{background:${paper};border:1px solid ${line};border-top:4px solid ${accent};padding:28px 32px;margin-bottom:24px}
  .eyebrow{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${muted};margin-bottom:8px;display:block}
  h1,h2,h3{font-family:"Source Serif 4",Georgia,serif;margin:0 0 10px;line-height:1.2}
  h1{font-size:28px;font-weight:700}
  h2{font-size:20px;margin-top:0}
  .meta-line{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:${muted};margin-top:12px}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));border:1px solid ${line};background:${paper};margin-bottom:24px}
  .stat{padding:16px 20px;border-right:1px solid ${line}}
  .stat:last-child{border-right:0}
  .stat-val{font-size:28px;font-weight:300;font-variant-numeric:tabular-nums;color:${ink}}
  .stat-lbl{font-size:12px;color:${muted};margin-top:4px}
  section.panel{background:${paper};border:1px solid ${line};padding:24px 28px;margin-bottom:22px}
  .sec-head{display:flex;align-items:baseline;justify-content:space-between;border-bottom:1px solid ${line};padding-bottom:10px;margin-bottom:16px}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{border:1px solid ${line};padding:10px 12px;text-align:left;vertical-align:top}
  th{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:${muted}}
  td.num{text-align:right;font-variant-numeric:tabular-nums}
  .tag{display:inline-block;padding:2px 8px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;font-weight:700;border:1px solid ${line}}
  .tag-ok{color:${green};border-color:${green}}
  .tag-warn{color:${orange};border-color:${orange}}
  .tag-info{color:${accent};border-color:${accent}}
  .tag-muted{color:${muted}}
  .takeaways{margin:0;padding-left:20px}
  .takeaways li{margin:6px 0}
  .case-card{border:1px solid ${line};padding:18px 20px;margin-bottom:16px}
  .case-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}
  .case-meta{display:flex;flex-wrap:wrap;gap:16px;font-size:12.5px;color:${muted};margin:10px 0}
  .answer-box{border-left:3px solid ${accent};padding:8px 14px;background:${bg};margin:10px 0}
  .quote-list{padding-left:18px;margin:10px 0}
  .quote-list blockquote{margin:4px 0 8px;padding-left:10px;border-left:2px solid ${line};color:${muted};font-style:italic}
  .diff-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:12px}
  .diff-col{border:1px solid ${line};padding:12px}
  .diff-orig{border-top:3px solid ${orange}}
  .diff-prop{border-top:3px solid ${green}}
  .verify-q{font-size:12.5px;color:${muted};margin-top:8px}
  code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px}
  a{color:${accent}}
  .muted{color:${muted}}
  @media (max-width:720px){.diff-grid{grid-template-columns:1fr}.stat{border-right:0;border-bottom:1px solid ${line}}}
  @media print{body{background:#fff;color:#000}.wrap{padding:0}.panel,.hero,.case-card{break-inside:avoid}}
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
      <span><strong>Run:</strong> <code>${htmlEscape(String(run.runId || '').slice(0, 8))}</code></span>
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

  <section class="panel">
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

