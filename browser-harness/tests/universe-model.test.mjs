import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BANNED_CHROME_ABBREVIATIONS,
  BANNED_VISIBLE_ACRONYMS,
  BANNED_VISIBLE_JARGON,
  HUMAN_PIPELINE_STEPS,
  HUMAN_PRODUCT_LABELS,
  buildKnowledgeUniverseGraph,
  computeHumanStepStates,
  formatHumanDisposition,
  formatHumanEditionLabel,
  formatHumanPatternRow,
  formatHumanRunStatus,
  formatPlainVerificationNote,
  sanitizeVisibleDisplayText,
} from '../extension/universe-model.mjs';
import {
  buildExecutiveBriefViewModel,
  buildHarnessEditorialHtmlReport,
} from '../extension/harness-exporter.mjs';
import { BUILTIN_ZEBRA_SHOWCASE_RUN, cloneBuiltinShowcaseRun } from '../extension/showcase-run.mjs';
import { ALLOWED_PRODUCTS } from '../extension/domain-skills.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const auditJsonPath = path.resolve(__dirname, '../deliverables/Zebra_EMC_Run_Audit.json');

function assertZeroBannedJargon(text, contextLabel) {
  const lower = String(text || '').toLowerCase();
  for (const phrase of BANNED_VISIBLE_JARGON) {
    assert.ok(
      !lower.includes(phrase.toLowerCase()),
      `${contextLabel} leaked banned jargon "${phrase}"`
    );
  }
  for (const acr of BANNED_VISIBLE_ACRONYMS) {
    const escaped = acr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    assert.ok(!re.test(String(text || '')), `${contextLabel} leaked banned acronym "${acr}"`);
  }
}

function stripHtmlVisibleText(html) {
  return String(html || '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

test('formatHumanDisposition, formatHumanRunStatus, sanitizeVisibleDisplayText, and formatHumanPatternRow produce 100% plain English', () => {
  assert.equal(Object.keys(HUMAN_PRODUCT_LABELS).length, ALLOWED_PRODUCTS.length);
  assert.equal(HUMAN_PIPELINE_STEPS.length, 5);
  assert.deepEqual(BANNED_CHROME_ABBREVIATIONS, ['SW', 'KB', 'MG', 'FR']);

  assert.equal(formatHumanDisposition('DOCUMENTATION_REVIEW_CANDIDATE').label, 'Suggested Doc Fix');
  assert.equal(formatHumanDisposition('DOCUMENTATION_REVIEW_CANDIDATE').key, 'fixes');
  assert.equal(formatHumanDisposition('NO_CHANGE_CANDIDATE').label, 'Docs Already Clear');
  assert.equal(formatHumanDisposition('NO_CHANGE_CANDIDATE').key, 'ready');
  assert.equal(formatHumanDisposition('UNRESOLVED').label, 'Needs Device Info');
  assert.equal(formatHumanDisposition('UNRESOLVED').key, 'info');
  assert.equal(formatHumanDisposition(null).label, 'Analyzing');

  assert.deepEqual(formatHumanRunStatus('RUNNING'), { label: 'Analyzing...', tone: 'info' });
  assert.deepEqual(formatHumanRunStatus('PAUSED'), { label: 'Paused', tone: 'warn' });
  assert.deepEqual(formatHumanRunStatus('COMPLETED_PENDING_HUMAN_REVIEW'), { label: 'Review Ready', tone: 'ok' });
  assert.deepEqual(formatHumanRunStatus('FAILED'), { label: 'Needs Attention', tone: 'danger' });
  assert.deepEqual(formatHumanRunStatus('INTERRUPTED_NEEDS_DECISION'), { label: 'Needs Attention', tone: 'danger' });
  assert.deepEqual(formatHumanRunStatus('IDLE'), { label: 'Ready', tone: 'neutral' });
  assert.deepEqual(formatHumanRunStatus(null), { label: 'Ready', tone: 'neutral' });

  // Every single banned jargon phrase and acronym is scrubbed cleanly
  const dirtyText = [
    ...BANNED_VISIBLE_JARGON,
    ...BANNED_VISIBLE_ACRONYMS.map((a) => `Check ${a} status`),
    'urn:zebra-adhoc:ADHOC-1-abcdef12',
  ].join(' · ');
  const cleanText = sanitizeVisibleDisplayText(dirtyText);
  assertZeroBannedJargon(cleanText, 'sanitizeVisibleDisplayText(all banned tokens)');
  assert.ok(!cleanText.includes('urn:'), 'Sanitizer must strip synthetic URN references');

  const row = formatHumanPatternRow({
    theme: 'TASK_PATH_FINDABILITY',
    themeLabel: 'Task-Path & Cross-Page Findability',
    independentCaseCount: 3,
    distinctProducts: ['enterprise-browser', 'emdk-for-xamarin'],
    patternScope: 'CROSS_PRODUCT_PATTERN_CANDIDATE',
    approvalStatus: 'UNREVIEWED_MODEL_PATTERN_CANDIDATE',
    supportingCaseIds: ['F-1', 'F-2', 'F-3'],
    writerGuidance:
      'Cross-product candidate (enterprise-browser, emdk-for-xamarin): Add cross-links to setup steps.',
  });
  assert.equal(row.themeLabel, 'Hard-to-Find Steps');
  assert.equal(row.caseCount, 3);
  assert.equal(row.caseIdsText, 'F-1, F-2, F-3');
  assert.equal(row.scopeLabel, 'Across Enterprise Browser, EMDK for .NET / Xamarin');
  assert.equal(row.statusLabel, 'Pending Review');
  assertZeroBannedJargon(JSON.stringify(row), 'formatHumanPatternRow');
});

test('computeHumanStepStates enforces exact error > paused > active > done > pending precedence', () => {
  const idle = computeHumanStepStates(null);
  assert.equal(idle.steps.length, 5);
  assert.ok(idle.steps.every((s) => s.state === 'pending'));
  assert.match(idle.sentence, /Ready/);

  // Precedence test on step 4 (ANALYST, GOLDFISH_REVIEWER, QUALITY_GATE):
  // error (OUTCOME_UNKNOWN) overrides PAUSED & RUNNING
  const errRun = {
    status: 'INTERRUPTED_NEEDS_DECISION',
    currentStage: 'GOLDFISH_REVIEWER',
    stages: {
      PLANNER: { status: 'COMPLETED' },
      COLLECTOR: { status: 'COMPLETED' },
      TECHDOCS_SCOUT: { status: 'SKIPPED' },
      RETRIEVER: { status: 'COMPLETED' },
      ANALYST: { status: 'PAUSED' },
      GOLDFISH_REVIEWER: { status: 'OUTCOME_UNKNOWN' },
      QUALITY_GATE: { status: 'RUNNING' },
      PATTERN_ANALYST: { status: 'PENDING' },
      WRITER: { status: 'PENDING' },
    },
  };
  const errState = computeHumanStepStates(errRun);
  assert.deepEqual(
    errState.steps.map((s) => s.state),
    ['done', 'done', 'done', 'error', 'pending']
  );
  assertZeroBannedJargon(errState.sentence, 'error sentence');

  // Paused overrides active/done within the same multi-stage step
  const pausedRun = {
    status: 'PAUSED',
    currentStage: 'COLLECTOR',
    pauseReason: 'NEEDS_TAB_CAPTURE_OR_SNAPSHOT',
    stages: {
      PLANNER: { status: 'COMPLETED' },
      COLLECTOR: { status: 'PAUSED' },
      TECHDOCS_SCOUT: { status: 'PENDING' },
      RETRIEVER: { status: 'PENDING' },
      ANALYST: { status: 'PENDING' },
      GOLDFISH_REVIEWER: { status: 'PENDING' },
      QUALITY_GATE: { status: 'PENDING' },
      PATTERN_ANALYST: { status: 'PENDING' },
      WRITER: { status: 'PENDING' },
    },
  };
  const pausedState = computeHumanStepStates(pausedRun);
  assert.equal(pausedState.steps[0].state, 'paused');
  assert.match(pausedState.sentence, /Add Open Forum Post/);

  // Active via currentStage when run.status === 'RUNNING'
  const runningRun = {
    status: 'RUNNING',
    currentStage: 'TECHDOCS_SCOUT',
    stages: {
      PLANNER: { status: 'COMPLETED' },
      COLLECTOR: { status: 'COMPLETED' },
      TECHDOCS_SCOUT: { status: 'PENDING' },
      RETRIEVER: { status: 'PENDING' },
      ANALYST: { status: 'PENDING' },
      GOLDFISH_REVIEWER: { status: 'PENDING' },
      QUALITY_GATE: { status: 'PENDING' },
      PATTERN_ANALYST: { status: 'PENDING' },
      WRITER: { status: 'PENDING' },
    },
  };
  const runningState = computeHumanStepStates(runningRun);
  assert.equal(runningState.steps[0].state, 'done');
  assert.equal(runningState.steps[1].state, 'active');
  assert.equal(runningState.sentence, 'Finding official Zebra guides...');
});

test('buildKnowledgeUniverseGraph projects standby solar system, 0-case active run pulse, and live universe with deduplicated quarantined nodes', () => {
  // 1. Standby mode with workspaceSummary + 0-case RUNNING pulse
  const standby = buildKnowledgeUniverseGraph(
    { status: 'RUNNING', caseLedger: [] },
    {
      workspaceSummary: {
        forumCount: 2,
        validDocs: [
          { url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/', product: 'datawedge', title: 'Intent Output' },
          { url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', product: 'ehs', title: 'EHS Settings' },
        ],
        quarantinedCount: 2,
        quarantinedUrls: [
          'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
          'https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/',
        ],
        pillText: '2 Forum Posts · 2 Official Guides (2 Held for Version Check)',
      },
    }
  );
  assert.equal(standby.mode, 'standby');
  assert.equal(standby.isRunning, true);
  assert.equal(standby.sun.id, 'sun');
  assert.equal(standby.nodes.some((n) => n.id === 'sun'), false, 'sun must stay separate from nodes');
  assert.equal(standby.counts.totalNodes, 1 + standby.nodes.length);
  assert.equal(standby.nodes.filter((n) => n.kind === 'product').length, 6);
  const dwPlanet = standby.nodes.find((n) => n.id === 'product:datawedge');
  assert.equal(dwPlanet.docCount, 1);
  assert.equal(standby.nodes.filter((n) => n.kind === 'quarantined').length, 2);
  assert.equal(standby.edges.filter((e) => e.kind === 'quarantine' && e.from === 'sun').length, 2);
  assert.ok(standby.edges.every((e) => e.activePulse === true));

  // Ensure standby quarantined labels do not leak raw slug emdk-for-xamarin
  for (const n of standby.nodes) {
    assertZeroBannedJargon(`${n.label} ${n.subtitle} ${n.summary}`, `standby node ${n.id}`);
  }

  // 2. Live universe with 2 candidate cases forming a pattern + overlapping quarantined URLs ({url,state} & string[])
  const liveRun = {
    runId: '12345678-live',
    status: 'COMPLETED_PENDING_HUMAN_REVIEW',
    scoutSummary: {
      quarantinedDocs: [
        { url: 'https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/', state: 'MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED' },
      ],
    },
    caseLedger: [
      {
        id: 'F-case-1',
        title: 'Enterprise Browser 1.4 Chrome Debugging',
        forum_url: 'https://developer.zebra.com/thread/32127',
        edition: 'Reported enterprise browser 1.4',
        questionSha256: 'q-hash-1',
        hasExactEditionEvidence: true,
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        primaryTheme: 'TASK_PATH_FINDABILITY',
        answerability: 'PARTIAL',
        cautiousAnswer: 'Enable WebDebugging in Config.xml.',
        proposedRevisionDraft: {
          sectionHeading: 'WebDebugging',
          originalExcerpt: 'Set WebDebugging value to 1 in Config.xml.',
          proposedWording: 'Set WebDebugging to 1 in Config.xml and enable USB debugging on the device.',
          engineeringVerificationQuestion: 'Confirm USB debugging prerequisite on Android 13.',
          targetUrl: 'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/',
        },
        evidence: [
          {
            id: 'E1',
            url: 'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/',
            product: 'enterprise-browser',
            sourceScope: 'EXACT_EDITION_CANDIDATE',
            sourceEdition: '1.4',
            sectionHeading: 'WebDebugging',
            facts: 'Set WebDebugging value to 1 in Config.xml.',
          },
        ],
        verifiedClaims: [
          {
            id: 'C1',
            text: 'Set WebDebugging value to 1.',
            citations: [
              {
                evidenceId: 'E1',
                valid: true,
                url: 'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/',
                quote: 'Set WebDebugging value to 1 in Config.xml.',
              },
            ],
          },
        ],
      },
      {
        id: 'F-case-2',
        title: 'DataWedge 14.0 Intent Output Broadcast',
        forum_url: 'urn:zebra-adhoc:ADHOC-sample-dw-intent',
        edition: 'Reported datawedge 14.0',
        questionSha256: 'q-hash-2',
        hasExactEditionEvidence: true,
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        primaryTheme: 'TASK_PATH_FINDABILITY',
        answerability: 'COMPLETE',
        cautiousAnswer: 'Configure Broadcast intent action.',
        proposedRevisionDraft: {
          sectionHeading: 'Intent Output',
          originalExcerpt: 'Set Intent delivery to Broadcast intent.',
          proposedWording: 'Set Intent delivery to Broadcast intent and register the receiver action.',
          engineeringVerificationQuestion: 'Confirm receiver flag behavior on DataWedge 14.0.',
          targetUrl: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/',
        },
        evidence: [
          {
            id: 'E1',
            url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/',
            product: 'datawedge',
            sourceScope: 'EXACT_EDITION_CANDIDATE',
            sourceEdition: '14.0',
            sectionHeading: 'Intent Output',
            facts: 'Set Intent delivery to Broadcast intent.',
          },
        ],
        verifiedClaims: [],
      },
    ],
    humanReviews: [],
  };

  const live = buildKnowledgeUniverseGraph(liveRun, {
    workspaceSummary: {
      forumCount: 1,
      validDocs: [],
      quarantinedCount: 2,
      quarantinedUrls: [
        // Exact duplicate of scoutSummary.quarantinedDocs with trailing slash/hash variation -> must deduplicate to 1!
        'https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about#top',
        'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
      ],
      pillText: '1 Forum Posts · 0 Official Guides (2 Held for Version Check)',
    },
  });

  assert.equal(live.mode, 'live');
  assert.equal(live.isRunning, false);
  assert.equal(live.counts.totalNodes, 1 + live.nodes.length);
  assert.equal(live.counts.questions, 2);
  assert.equal(live.counts.fixes, 2);
  assert.equal(live.counts.patterns, 1);
  assert.equal(live.counts.quarantined, 2, 'Duplicate quarantined URL across scoutSummary & workspaceSummary must deduplicate');

  const moons = live.nodes.filter((n) => n.kind === 'guide');
  assert.equal(moons.length, 2);
  assert.ok(moons.every((m) => m.parentId && m.moonOrbitR === 0.13));
  assert.equal(live.edges.filter((e) => e.kind === 'citation').length, 2);
  assert.equal(live.edges.filter((e) => e.kind === 'pattern').length, 2);
  assert.equal(live.edges.filter((e) => e.kind === 'quarantine').length, 2);

  const q1Node = live.nodes.find((n) => n.id === 'case:F-case-1');
  assert.equal(q1Node.hasVerifiedCitations, true);
  assert.match(q1Node.copyableCitedReply, /Verified Zebra TechDocs References:/);
  const q2Node = live.nodes.find((n) => n.id === 'case:F-case-2');
  assert.equal(q2Node.hasVerifiedCitations, false);
  assert.equal(q2Node.copyableCitedReply, null);

  for (const n of [live.sun, ...live.nodes]) {
    assert.ok(n.radius >= 0.015 && n.radius <= 0.095, `radius in bounds for ${n.id}`);
    if (n.id !== 'sun') {
      assert.ok(n.orbitR >= 0.12 && n.orbitR <= 0.94, `orbitR in bounds for ${n.id}`);
    }
    assertZeroBannedJargon(`${n.label} ${n.subtitle} ${n.summary} ${n.badgeLabel || ''}`, `live node ${n.id}`);
  }
});

test('AC-NO-JARGON holds across real Read-Only Zebra_EMC_Run_Audit.json in buildExecutiveBriefViewModel, buildKnowledgeUniverseGraph, and buildHarnessEditorialHtmlReport', async () => {
  const realAudit = JSON.parse(await fs.readFile(auditJsonPath, 'utf8'));

  const brief = buildExecutiveBriefViewModel(realAudit);
  assert.ok(brief);
  assert.equal(brief.operatingCostBadge, '$0/mo Local Browser Storage');
  for (const card of brief.cards) {
    assertZeroBannedJargon(`${card.eyebrow} ${card.title} ${card.detail}`, `brief card ${card.id}`);
  }
  for (const row of brief.caseRows) {
    assertZeroBannedJargon(
      `${row.title} ${row.sourceBadge} ${row.edition} ${row.plainVerdictLabel} ${row.plainTakeaway} ${row.targetSection || ''}`,
      `brief row ${row.caseId}`
    );
  }

  const graph = buildKnowledgeUniverseGraph(realAudit);
  for (const n of [graph.sun, ...graph.nodes]) {
    assertZeroBannedJargon(
      `${n.label} ${n.subtitle} ${n.summary} ${n.badgeLabel || ''} ${n.quoteSnippet || ''}`,
      `audit universe node ${n.id}`
    );
  }

  const html = buildHarnessEditorialHtmlReport(realAudit, { theme: 'klein', colorScheme: 'light' });
  assert.ok(!/<script\b/i.test(html), 'HTML report must contain zero <script> tags');
  const visibleHtmlText = stripHtmlVisibleText(html);
  assertZeroBannedJargon(visibleHtmlText, 'buildHarnessEditorialHtmlReport(Zebra_EMC_Run_Audit.json)');
  assert.equal(brief.readyReplyCount, 1, 'Zebra_EMC_Run_Audit.json has 1 copyable reply (8 UNRESOLVED gated)');
  assert.equal(brief.cards[0].value, '1 / 9');
  assert.ok(html.includes('1 / 9'), 'HTML export must match Executive Brief readyReplyCount (1 / 9)');
});

test('formatHumanEditionLabel, formatPlainVerificationNote, curvedLinks, revisionDiff, and UNRESOLVED copy-reply gating work cleanly (v0.66.0)', () => {
  // formatHumanEditionLabel
  assert.equal(formatHumanEditionLabel(''), '');
  assert.equal(formatHumanEditionLabel(null), '');
  assert.equal(
    formatHumanEditionLabel('Reported emdk 7.6.10; patch or platform family unverified'),
    'EMDK 7.6.10 (exact patch/platform unconfirmed)'
  );
  assert.equal(
    formatHumanEditionLabel('Unverified latest datawedge 15.0 (user omitted version)'),
    'DataWedge 15.0 (version not stated — checked latest)'
  );
  assert.equal(
    formatHumanEditionLabel('Reported emdk-for-xamarin 9.0'),
    'EMDK for .NET / Xamarin 9.0'
  );
  assert.equal(
    formatHumanEditionLabel('Reported enterprise-browser 3.3'),
    'Enterprise Browser 3.3'
  );
  assert.equal(
    formatHumanEditionLabel('Reported ehs 2.8'),
    'Enterprise Home Screen 2.8'
  );
  assert.equal(
    formatHumanEditionLabel('EMDK 7.6.10 (exact patch/platform unconfirmed)'),
    'EMDK 7.6.10 (exact patch/platform unconfirmed)'
  );

  // formatPlainVerificationNote
  assert.equal(
    formatPlainVerificationNote('Goldfish counterexample verified.'),
    'Independently verified against official TechDocs'
  );
  assert.equal(
    formatPlainVerificationNote('Goldfish counterexample verified: E1 matches C2 and G1 on CC600.'),
    'Independently verified against official TechDocs: source #1 matches claim #2 and rule #1 on CC600.'
  );
  assert.equal(
    formatPlainVerificationNote('Analyst and stateless Goldfish Reviewer converged.'),
    'Independently verified against official TechDocs.'
  );
  assert.equal(
    formatPlainVerificationNote('Found 1 counterexample in E2.'),
    'Found 1 conflicting quote in source #2.'
  );
  assert.equal(
    formatPlainVerificationNote('independent check note verified'),
    'Independently verified against official TechDocs'
  );

  // curvedLinks, colon edge IDs (zero ASCII ->), and revisionDiff on Question & Pattern nodes
  const graph = buildKnowledgeUniverseGraph(BUILTIN_ZEBRA_SHOWCASE_RUN);
  assert.ok(Array.isArray(graph.curvedLinks) && graph.curvedLinks.length > 0);
  for (const e of graph.edges) {
    assert.ok(!e.id.includes('->'), `edge id must use ":" not "->": ${e.id}`);
  }
  for (const l of graph.curvedLinks) {
    assert.ok(!l.id.includes('->'), `curvedLink id must use ":" not "->": ${l.id}`);
    assert.ok(['pattern', 'citation', 'quarantine', 'product'].includes(l.kind));
    assert.equal(typeof l.lift, 'number');
    assert.equal(typeof l.dashed, 'boolean');
    assert.equal(typeof l.activePulse, 'boolean');
    assert.ok(Array.isArray(l.lensTags));
  }
  const snNode = graph.nodes.find((n) => n.id === 'case:SHOW-SN-FILEMGR');
  assert.ok(snNode.revisionDiff);
  assert.equal(snNode.revisionDiff.sectionHeading, 'Target URI');
  assert.ok(snNode.revisionDiff.engineeringQuestion.length > 0);
  const dwClearNode = graph.nodes.find((n) => n.id === 'case:SHOW-DW-INTENT15');
  assert.equal(dwClearNode.revisionDiff, null);
  const patNode = graph.nodes.find((n) => n.id === 'pattern:CONTRACT_TERMINOLOGY_CONSISTENCY');
  assert.ok(patNode.revisionDiff, 'Pattern node inherits revisionDiff from first supporting case');

  // Standby curvedLinks
  const standby = buildKnowledgeUniverseGraph(null);
  assert.equal(standby.curvedLinks.filter((l) => l.kind === 'product').length, 6);
  assert.ok(standby.curvedLinks.every((l) => l.activePulse === false));

  // NEEDS_ENGINEERING_CHECK keeps doc-fix classification, diffs, and counts intact with pendingEngCheck: true
  const overridden = cloneBuiltinShowcaseRun();
  overridden.humanReviews.push({
    seq: 1,
    caseId: 'SHOW-SN-FILEMGR',
    decision: 'NEEDS_ENGINEERING_CHECK',
    note: 'Check on hardware first.',
    timestamp: '2026-12-23T01:00:00.000Z',
  });
  const ovBrief = buildExecutiveBriefViewModel(overridden);
  const ovRow = ovBrief.caseRows.find((r) => r.caseId === 'SHOW-SN-FILEMGR');
  assert.equal(ovRow.pendingEngCheck, true);
  assert.equal(ovRow.hasVerifiedCitations, true);
  assert.ok(ovRow.copyableCitedReply);
  assert.equal(ovBrief.readyReplyCount, 5);

  const ovGraph = buildKnowledgeUniverseGraph(overridden);
  const ovNode = ovGraph.nodes.find((n) => n.id === 'case:SHOW-SN-FILEMGR');
  assert.ok(ovNode.revisionDiff, 'NEEDS_ENGINEERING_CHECK must preserve Before -> After revisionDiff');

  const ovHtml = buildHarnessEditorialHtmlReport(overridden);
  assert.ok(ovHtml.includes('5 / 6'));

  // DEFER_INSUFFICIENT (Needs More Info) maps effectiveDisposition -> UNRESOLVED and gates Copy Reply
  const deferred = cloneBuiltinShowcaseRun();
  deferred.humanReviews.push({
    seq: 2,
    caseId: 'SHOW-SN-FILEMGR',
    decision: 'DEFER_INSUFFICIENT',
    note: 'Missing exact device build.',
    timestamp: '2026-12-23T01:05:00.000Z',
  });
  const defBrief = buildExecutiveBriefViewModel(deferred);
  const defRow = defBrief.caseRows.find((r) => r.caseId === 'SHOW-SN-FILEMGR');
  assert.equal(defRow.hasVerifiedCitations, false);
  assert.equal(defRow.copyableCitedReply, null);
  assert.equal(defBrief.readyReplyCount, 4);

  // EXP-m1: buildHarnessEditorialHtmlReport validates proposedRevisionDraft.targetUrl via validateSafeTechDocsHyperlink
  const unsafeRun = cloneBuiltinShowcaseRun();
  unsafeRun.caseLedger[0].proposedRevisionDraft.targetUrl = 'javascript:alert(1)';
  unsafeRun.caseLedger[3].proposedRevisionDraft.targetUrl = 'https://evil.example.com/spoof';
  const unsafeHtml = buildHarnessEditorialHtmlReport(unsafeRun);
  assert.ok(!unsafeHtml.includes('javascript:alert(1)'), 'Unsafe javascript: draft targetUrl must be omitted');
  assert.ok(!unsafeHtml.includes('evil.example.com'), 'Non-TechDocs draft targetUrl must be omitted');
  assert.ok(
    unsafeHtml.includes('https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/#barcodescanning'),
    'Valid TechDocs draft targetUrl must remain linked'
  );

  // Visual MEDIUM #8: honest KPI & takeaway copy without contradicting 5/6
  const showBrief = buildExecutiveBriefViewModel(BUILTIN_ZEBRA_SHOWCASE_RUN);
  assert.equal(showBrief.takeaways[2].title, 'Ready Replies & When to Ask First');
  assert.match(showBrief.cards[0].detail, /excludes version-unconfirmed holds/);
  assert.equal(showBrief.cards[3].title, 'Recurring Patterns');
  assert.match(showBrief.cards[3].detail, /Shared writing issues seen across 2 or more exact-version questions/);

  // Visual MEDIUM #9: shortLabel values <= 24 chars on every showcase node
  const expectedShort = {
    'case:SHOW-SN-FILEMGR': 'SN 5.4 · Target URI',
    'case:SHOW-DW-INTENT15': 'DW 15 · Intent Output',
    'case:SHOW-EHS-LINKREMOVAL': 'EHS · Link Removal',
    'case:SHOW-DW-GETCONFIG': 'DW 15 · Get Config',
    'case:SHOW-EB-FEATUREDEMO': 'EB 3.3 · Feature Demo',
    'case:SHOW-DW-SOFTSCAN': 'DW 15 · Soft Scan',
    'pattern:CONTRACT_TERMINOLOGY_CONSISTENCY': 'API Key Terms',
    'pattern:STATE_TROUBLESHOOTING_VERIFICATION': 'State & Status',
  };
  for (const [id, want] of Object.entries(expectedShort)) {
    const n = graph.nodes.find((item) => item.id === id);
    assert.ok(n, `Missing showcase node ${id}`);
    assert.equal(n.shortLabel, want);
  }
  for (const n of [graph.sun, ...graph.nodes]) {
    assert.ok(typeof n.shortLabel === 'string' && n.shortLabel.length > 0 && n.shortLabel.length <= 24, `shortLabel invalid on ${n.id}: "${n.shortLabel}"`);
    assertZeroBannedJargon(n.shortLabel, `shortLabel ${n.id}`);
  }
});

test('v0.66.0: Token-safe smart labels, duplicate guide disambiguation, MINOR_LINE_PATCH sanitization & archiveRedirectNotice', () => {
  // Sanitizer scrubs all new v0.66.0 internal enum tokens
  const scrubbed = sanitizeVisibleDisplayText(
    'MINOR_LINE_PATCH MINOR_LINE_PATCH_MATCH ARCHIVE_REDIRECT_STUB ARCHIVE_REDIRECT_WITH_CONTENT MULTIPLE_VERSIONS_NEEDS_SELECTION VERSION_UNKNOWN REOPEN_DOC_REVIEW RESET_TO_MODEL'
  );
  for (const raw of [
    'MINOR_LINE_PATCH',
    'ARCHIVE_REDIRECT_STUB',
    'ARCHIVE_REDIRECT_WITH_CONTENT',
    'MULTIPLE_VERSIONS_NEEDS_SELECTION',
    'VERSION_UNKNOWN',
    'REOPEN_DOC_REVIEW',
    'RESET_TO_MODEL',
  ]) {
    assert.equal(scrubbed.includes(raw), false, `Must scrub ${raw}`);
  }

  // Real-run node labels avoid mid-token truncation, expand known APIs, and disambiguate duplicate guide headings
  const realRun = {
    runId: 'v61-labels-test',
    status: 'COMPLETED_PENDING_HUMAN_REVIEW',
    humanReviews: [],
    caseLedger: [
      {
        id: 'ADHOC-real-dw-getstatus',
        title: 'GET_SCANNER_STATUS returns active profile',
        product: 'datawedge',
        forum_url: 'https://developer.zebra.com/content/getscannerstatus',
        edition: 'DataWedge 15.0',
        evidenceMatchLevel: 'MINOR_LINE_PATCH',
        patchNote: 'Matched minor line 15.0 for reported patch build 15.0.9 — verify release notes.',
        archiveRedirectNotice: true,
        hasExactEditionEvidence: false,
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
        answerability: 'PARTIAL',
        cautiousAnswer: 'Check return value docs.',
        evidence: [
          {
            id: 'E1',
            url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/',
            product: 'datawedge',
            sourceScope: 'MINOR_LINE_PATCH',
            sourceEdition: '15.0',
            sectionHeading: 'Barcode Scanning',
            facts: 'Returns a String.',
          },
          {
            id: 'E2',
            url: 'https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/',
            product: 'enterprise-browser',
            sourceScope: 'EXACT_EDITION_CANDIDATE',
            sourceEdition: '3.3',
            sectionHeading: 'Barcode Scanning',
            facts: 'Enable scanner.',
          },
        ],
        verifiedClaims: [],
      },
      {
        id: 'F-how-to-implement',
        title: 'How to implement scanner setup on TC21',
        product: 'enterprise-browser',
        forum_url: 'https://developer.zebra.com/forum/25998',
        edition: 'Enterprise Browser 3.3',
        evidenceMatchLevel: 'EXACT_EDITION',
        hasExactEditionEvidence: true,
        finalDisposition: 'NO_CHANGE_CANDIDATE',
        primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
        answerability: 'COMPLETE',
        cautiousAnswer: 'Follow setup guide.',
        evidence: [],
        verifiedClaims: [],
      },
    ],
  };

  const g = buildKnowledgeUniverseGraph(realRun);
  const dwNode = g.nodes.find((n) => n.id === 'case:ADHOC-real-dw-getstatus');
  assert.ok(dwNode);
  assert.equal(dwNode.shortLabel.includes('GET_SCANNER_S'), false, `Mid-token chop found: ${dwNode.shortLabel}`);
  assert.match(dwNode.shortLabel, /Scanner Status|DW 15/);
  assert.equal(dwNode.url, 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/');
  assert.equal(dwNode.archiveRedirectNotice, true);
  assert.ok(dwNode.patchNote.includes('15.0.9'));
  assert.ok(dwNode.subtitle.includes('Minor-line match'));
  assert.ok(dwNode.subtitle.includes('Archived live redirect'));

  const howNode = g.nodes.find((n) => n.id === 'case:F-how-to-implement');
  assert.equal(howNode.shortLabel.includes('How to implem'), false, `Leading filler/mid-word chop: ${howNode.shortLabel}`);
  assert.equal(howNode.shortLabel.includes('How to'), false);

  const guides = g.nodes.filter((n) => n.kind === 'guide');
  assert.equal(guides.length, 2);
  assert.notEqual(
    guides[0].shortLabel,
    guides[1].shortLabel,
    `Duplicate guide headings must be disambiguated: "${guides[0].shortLabel}" vs "${guides[1].shortLabel}"`
  );
});
