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
  formatHumanPatternRow,
  formatHumanRunStatus,
  sanitizeVisibleDisplayText,
} from '../extension/universe-model.mjs';
import {
  buildExecutiveBriefViewModel,
  buildHarnessEditorialHtmlReport,
} from '../extension/harness-exporter.mjs';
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
});
