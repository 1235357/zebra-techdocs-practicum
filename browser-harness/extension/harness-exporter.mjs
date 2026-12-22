// Client Report, 12-Column CSV, and Spec-Compliant 3-Sheet Native OOXML (.xlsx) Exporter.
// Resolves all 7 OOXML hazards audited in HC-09: >26 col naming, 12-col auto-filter,
// conditional <hyperlinks> & rels, #anchor TechDocs URLs, non-overlapping rId1..rId4,
// ECMA-376 _x005F_xHHHH_ escaping, <=32K cell safe bound, and formula-prefix protection.

import { csvCell } from './client-export.js';
import {
  computeEffectiveCaseDisposition,
  synthesizeCrossCasePatterns,
} from './domain-skills.mjs';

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
      .find(cit => cit.valid && cit.sourceScope === 'EXACT_EDITION_CANDIDATE')?.evidenceId;
    const primaryEv =
      (draftTargetClean
        ? (c.evidence || []).find(
            e =>
              e.sourceScope === 'EXACT_EDITION_CANDIDATE' &&
              String(e.url || '').split('#')[0] === draftTargetClean
          )
        : null) ||
      (citedEvId ? (c.evidence || []).find(e => e.id === citedEvId) : null) ||
      (c.evidence || []).find(e => e.sourceScope === 'EXACT_EDITION_CANDIDATE') ||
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

    const breakdown = [
      `Outcome A (Pre-post Find/Apply): ${c.humanFindApply}.`,
      `Outcome B (Grounded AI Answerability): ${c.answerability}.`,
      `Summary: ${c.cautiousAnswer}`,
      `Missing/Unverified Context: ${c.missingContext}`,
      `Gate Audit: ${c.gateReason}`,
    ].join(' ');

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
      : 'PATCH_OR_PLATFORM_UNVERIFIED';

    return {
      caseId: c.id,
      safeLink,
      cells: [
        `PUBLIC-FORUM/${c.id}`,
        feature,
        category,
        targetDisplay,
        breakdown,
        actionText,
        'Public forum — not an SPR',
        c.forum_url || '',
        c.edition || '',
        reviewStatus,
        scopeText,
        run.runId,
      ],
    };
  });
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

export const STUDY_REFERENCE_PATTERNS = Object.freeze([
  {
    theme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
    themeLabel: 'Prose vs. Code Contract Mismatch',
    whyStuck: 'Parameter names, return-bundle keys, types, or upload directions disagree between reference prose/tables and sample code.',
    preventionRule: 'Reconcile parameter keys, data types, casing, and source/target wording once in the shared page template before publishing.',
    exampleNote: 'e.g. StageNow Target URI wording; DataWedge GET_CONFIG_RESULT vs. RESULT_GET_CONFIG; ButtonBar1..50 casing.',
  },
  {
    theme: 'TASK_PATH_FINDABILITY',
    themeLabel: 'Missing Setup Path & Prerequisites',
    whyStuck: 'Copyable code snippets omit required same-version setup, receiver registration, or permission steps located on another page.',
    preventionRule: 'Place a short "Before running this code" link to same-version setup and permissions right next to every runnable snippet.',
    exampleNote: 'e.g. DataWedge broadcast receiver setup; Enterprise Browser debugging prerequisites.',
  },
  {
    theme: 'VERSION_APPLICABILITY_BOUNDARY',
    themeLabel: 'Version & Scope Boundary Drift',
    whyStuck: 'Unpinned /latest/ cross-links, mismatched release banners, or unstated OS/SDK/hardware limits send developers to the wrong guide.',
    preventionRule: 'Pin active cross-links to explicit editions (/X-Y/), check release banners when cloning templates, and state OS/hardware limits upfront.',
    exampleNote: 'e.g. EHS 8.0 unpinned /latest link; retired EMDK 3.1 banner showing 2.3; OEMinfo OS/LifeGuard prerequisites.',
  },
  {
    theme: 'STATE_TROUBLESHOOTING_VERIFICATION',
    themeLabel: 'Missing Verification Signal',
    whyStuck: 'Guides show how to dispatch a command (such as sendBroadcast) but not how to confirm the device actually applied the change.',
    preventionRule: 'Pair every command snippet with one observable verification step (RESULT_INFO, GET_CONFIG readback, or on-device status check).',
    exampleNote: 'e.g. DataWedge SET_CONFIG / Notify result visibility vs. command dispatch.',
  },
]);

export function summarizeCustomerOutcome(c) {
  const validCitation = (c.verifiedClaims || [])
    .flatMap(claim => claim.citations || [])
    .find(citation => citation.valid && validateSafeTechDocsHyperlink(citation.url));
  const sourceUrl = validateSafeTechDocsHyperlink(validCitation?.url);
  const answerText = String(c.cautiousAnswer || '').trim();
  const missing = String(c.missingContext || '').trim();
  const status = c.answerability === 'COMPLETE' && sourceUrl && answerText
    ? 'REVIEW_READY'
    : c.answerability === 'PARTIAL' && sourceUrl && answerText
      ? 'PARTIAL_GUIDANCE'
      : 'FOLLOW_UP_NEEDED';
  return {
    title: c.title || c.forum_url || c.id,
    status,
    answer: status === 'FOLLOW_UP_NEEDED' ? '' : answerText,
    nextAction: status === 'REVIEW_READY'
      ? 'Check the cited passage and installed edition before using this draft in a reply.'
      : missing
        ? `Before replying, obtain or verify: ${missing}`
        : 'Ask for the installed edition, device configuration, and observed result before replying.',
    sourceUrl,
  };
}

export function buildWriterPreventionPlaybook(run, patternsSummary) {
  const detected = patternsSummary?.patterns || [];
  const lines = [
    '# Zebra TechDocs Writer Prevention Playbook',
    '',
    detected.length
      ? `Generated from run \`${String(run?.runId || '').slice(0, 8)}\` (${patternsSummary.totalUniqueCases} unique cases analyzed). Apply these checks to shared templates so recurring developer questions stop repeating:`
      : 'Reference pre-release prevention checks from the Zebra TechDocs study (apply before publishing shared templates to prevent recurring forum cases):',
    '',
  ];
  if (detected.length) {
    detected.forEach((p, idx) => {
      lines.push(`- [ ] **${idx + 1}. ${p.themeLabel}** (${p.independentCaseCount} case${p.independentCaseCount === 1 ? '' : 's'}: ${p.supportingCaseIds.join(', ')}) — ${p.writerGuidance}`);
    });
  } else {
    STUDY_REFERENCE_PATTERNS.forEach((p, idx) => {
      lines.push(`- [ ] **${idx + 1}. ${p.themeLabel}:** ${p.preventionRule}`);
    });
  }
  lines.push('');
  lines.push('> Evidence boundary: Candidate editorial checks only — confirm actual product behavior with engineering before modifying live TechDocs.');
  return lines.join('\n');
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

  lines.push('## Start here: answer or next action for each question');
  lines.push('');
  const customerOutcomes = (run.caseLedger || []).map(summarizeCustomerOutcome);
  if (!customerOutcomes.length) {
    lines.push('No evidence-backed case result was produced. Check the input question and versioned sources before retrying.');
    lines.push('');
  }
  for (const outcome of customerOutcomes) {
    lines.push(`### ${outcome.title}`);
    lines.push(`- **Status:** ${outcome.status === 'REVIEW_READY' ? 'Cited draft for human review' : outcome.status === 'PARTIAL_GUIDANCE' ? 'Partial guidance; do not send as a final answer' : 'Follow-up needed; no answer ready'}`);
    if (outcome.answer) lines.push(`- **What the guide supports:** ${outcome.answer}`);
    lines.push(`- **Next action:** ${outcome.nextAction}`);
    if (outcome.sourceUrl) lines.push(`- **Official source to check:** <${outcome.sourceUrl}>`);
    lines.push('');
  }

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
      lines.push(`- **Negative Control \`${nc.caseId}\` (${nc.edition}):** \`NO_CHANGE_CANDIDATE\` — ${nc.summary} (<${nc.forumUrl}>)`);
    }
  } else {
    lines.push('- *No `NO_CHANGE_CANDIDATE` cases in this batch.*');
  }
  if (patterns.unresolvedCounterCases.length) {
    for (const uc of patterns.unresolvedCounterCases) {
      lines.push(`- **Unresolved Boundary \`${uc.caseId}\` (${uc.edition}):** \`UNRESOLVED\` — ${uc.reason} (<${uc.forumUrl}>)`);
    }
  }
  lines.push('');

  lines.push('## 3. Case-by-Case Evidence, Verbatim Quotes & Proposed Revision Drafts');
  lines.push('');
  for (const c of run.caseLedger || []) {
    const eff = computeEffectiveCaseDisposition(c, run.humanReviews || []);
    lines.push(`### ${c.id}: ${c.title || c.forum_url}`);
    lines.push(`- **Forum First Post:** <${c.forum_url}>`);
    lines.push(`- **Reported Edition:** ${c.edition}`);
    lines.push(`- **Outcome A (Pre-post Developer Find & Apply):** \`${c.humanFindApply}\``);
    lines.push(`- **Outcome B (Post-post AI Answerability):** \`${c.answerability}\``);
    lines.push(`- **Effective Disposition:** \`${eff.effectiveDisposition}\`${eff.humanReviewed ? ` *(Human Adjudicated: \`${eff.humanDecision}\`)*` : ' *(Model Candidate — Pending Human Review)*'}`);
    lines.push(`- **Grounded Cautious Answer:** ${c.cautiousAnswer}`);
    lines.push(`- **Missing / Unverified Context:** ${c.missingContext}`);
    lines.push(`- **Quality Gate Rationale:** ${c.gateReason}`);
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
    sheet1Rows.push([
      'Negative Control (No Edit)',
      nc.edition,
      'NO_CHANGE_CANDIDATE',
      nc.summary,
      `${nc.caseId} (${nc.forumUrl})`,
    ]);
  }
  for (const uc of patterns.unresolvedCounterCases) {
    sheet1Rows.push([
      'Unresolved Counter-Case',
      uc.edition,
      'UNRESOLVED',
      uc.reason,
      `${uc.caseId} (${uc.forumUrl})`,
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
