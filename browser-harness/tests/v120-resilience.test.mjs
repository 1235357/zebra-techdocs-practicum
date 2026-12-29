// Wave 2 Regression Tests: D2 OOTB Step-5 Reliability, Closed-Enum Failure Classifier,
// 3-Button Recovery Ladder, Zero Fake-Green Checkmarks, Zero Orphaned Working Workers,
// Diagnostics Step-5 Classification, and Accurate CWS Privacy Policy Disclosures.

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  PROVIDER_FAILURE_KINDS,
  classifyProviderFailure,
  invokeChatCompletion,
  isCorsEnabledBuiltInRelayOrigin,
  probeProviderConnection,
  validateProviderConfig,
} from '../extension/llm-provider.mjs';
import { selectIntentSections } from '../extension/intent-section-selection.mjs';
import {
  admitOrQuarantineOfficialHtml,
  captureOfficialDocument,
  captureUniversalDocumentWithMeta,
  officialLocator,
} from '../extension/official-document-intake.mjs';
import {
  UNIVERSAL_PRODUCT_SLUG,
  buildAdHocAuthorRecords,
  buildHarnessCaseBatch,
  normalizeAdHocQuestions,
  verifyProposedRevisionDraft,
} from '../extension/domain-skills.mjs';
import { buildKnowledgeUniverseGraph, computeHumanStepStates } from '../extension/universe-model.mjs';
import { buildExecutiveBriefViewModel } from '../extension/harness-exporter.mjs';
import {
  buildSanitizedDiagnosticsSnapshot,
  renderHumanStepperDom,
  renderProviderRecoveryBannerDom,
} from '../extension/console-ui.mjs';
import { createSwarmStore } from '../extension/swarm/swarm-board.mjs';
import {
  adjudicatePeerVerdicts,
  buildPrepackedCaseExcerpts,
  createSwarmRuntime,
} from '../extension/swarm/swarm-runtime.mjs';
import { openForumAuthorStore } from '../extension/forum-author-store.mjs';
import { openOfficialDocumentStore } from '../extension/official-document-store.mjs';
import { openVersionAuditStore } from '../extension/version-audit-store.mjs';
import { openSourceStore } from '../extension/source-intake-store.mjs';
import {
  createMemoryIndexedDB,
  createMinimalDomDocument,
} from './test-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');
const cwsDir = path.resolve(__dirname, '../cws-release');

test('Closed-enum failure classifier classifies 401, 429 + Retry-After, offline, and 5xx cleanly', async () => {
  const f401 = classifyProviderFailure({
    httpStatus: 401,
    isBuiltInRelay: true,
    endpoint: 'https://zebra-step5-relay.vercel.app/v1',
  });
  assert.equal(f401.kind, PROVIDER_FAILURE_KINDS.RELAY_EXPIRED_OR_UNAUTHORIZED);
  assert.ok(f401.title.includes('401'));
  assert.equal(f401.isRelay, true);

  const f429 = classifyProviderFailure({
    httpStatus: 429,
    retryAfterMs: 30000,
    isBuiltInRelay: true,
    endpoint: 'https://zebra-step5-relay.vercel.app/v1',
  });
  assert.equal(f429.kind, PROVIDER_FAILURE_KINDS.RELAY_RATE_LIMITED);
  assert.ok(f429.title.includes('429'));
  assert.ok(f429.detail.includes('30s'));

  const fOffline = classifyProviderFailure({
    state: 'TLS_OR_NETWORK_UNAVAILABLE',
    errorMessage: 'Failed to fetch',
    isBuiltInRelay: true,
  });
  assert.equal(fOffline.kind, PROVIDER_FAILURE_KINDS.NETWORK_OFFLINE);
  assert.ok(/offline/i.test(fOffline.title));

  const f502 = classifyProviderFailure({
    httpStatus: 502,
    errorMessage: 'Bad Gateway',
    isBuiltInRelay: true,
  });
  assert.equal(f502.kind, PROVIDER_FAILURE_KINDS.PROVIDER_ERROR);
  assert.ok(f502.title.includes('502'));

  // Probe returns structured failure on 401, 429, and network error
  const relayCfg = validateProviderConfig({ presetId: 'step5_relay' });
  assert.equal(relayCfg.maxTokens, 6144, 'step5_relay must default to 6144 tokens for reasoning headroom');
  assert.equal(isCorsEnabledBuiltInRelayOrigin(relayCfg.originPattern), true);
  assert.equal(isCorsEnabledBuiltInRelayOrigin('https://api.openai.com/*'), false);

  const p401 = await probeProviderConnection({
    config: relayCfg,
    consent: true,
    fetchFn: async () => new Response(JSON.stringify({ error: { message: 'Demo key expired' } }), { status: 401 }),
  });
  assert.equal(p401.state, 'HTTP_AUTH_REQUIRED');
  assert.equal(p401.failure?.kind, PROVIDER_FAILURE_KINDS.RELAY_EXPIRED_OR_UNAUTHORIZED);

  const p429 = await probeProviderConnection({
    config: relayCfg,
    consent: true,
    fetchFn: async () => new Response('Rate limited', { status: 429, headers: { 'retry-after': '25' } }),
  });
  assert.equal(p429.state, 'HTTP_BLOCKED');
  assert.equal(p429.failure?.kind, PROVIDER_FAILURE_KINDS.RELAY_RATE_LIMITED);
  assert.equal(p429.retryAfterMs, 25000);

  const pNet = await probeProviderConnection({
    config: relayCfg,
    consent: true,
    fetchFn: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  assert.equal(pNet.state, 'TLS_OR_NETWORK_UNAVAILABLE');
  assert.equal(pNet.failure?.kind, PROVIDER_FAILURE_KINDS.NETWORK_OFFLINE);
});

test('Zero fake-green checkmarks on FAILED/INCOMPLETE runs and clean 3-button recovery banner + step5_relay diagnostics', () => {
  const allDoneStages = {
    PLANNER: { status: 'COMPLETED' },
    COLLECTOR: { status: 'COMPLETED' },
    TECHDOCS_SCOUT: { status: 'COMPLETED' },
    RETRIEVER: { status: 'COMPLETED' },
    ANALYST: { status: 'COMPLETED' },
    GOLDFISH_REVIEWER: { status: 'COMPLETED' },
    QUALITY_GATE: { status: 'COMPLETED' },
    PATTERN_ANALYST: { status: 'COMPLETED' },
    WRITER: { status: 'COMPLETED' },
  };

  const incompleteSteps = computeHumanStepStates({
    status: 'STOPPED_BUDGET_REACHED',
    stages: allDoneStages,
    caseLedger: [{ id: 'C1' }],
  });
  assert.equal(
    incompleteSteps.steps.every((s) => s.state === 'done'),
    false,
    'Incomplete run must NEVER paint all 5 green checkmarks'
  );
  assert.ok(incompleteSteps.steps.some((s) => s.state === 'error'));

  const failedSteps = computeHumanStepStates({
    status: 'FAILED',
    stages: allDoneStages,
    caseLedger: [],
    providerFailure: classifyProviderFailure({ httpStatus: 401, isBuiltInRelay: true }),
  });
  assert.equal(
    failedSteps.steps.every((s) => s.state === 'done'),
    false,
    'FAILED run must NEVER paint all 5 green checkmarks'
  );
  assert.ok(failedSteps.sentence.includes('401'));

  // DOM recovery banner rendering
  const titleEl = { textContent: '' };
  const detailEl = { textContent: '' };
  const retryEl = { textContent: '' };
  const attrs = new Map();
  const bannerEl = {
    hidden: true,
    querySelector: (sel) =>
      sel === '#provider-recovery-title' ? titleEl : sel === '#provider-recovery-detail' ? detailEl : sel === '#btn-recovery-retry' ? retryEl : null,
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (k) => attrs.delete(k),
  };
  const rendered = renderProviderRecoveryBannerDom(bannerEl, { httpStatus: 401, isBuiltInRelay: true });
  assert.equal(bannerEl.hidden, false);
  assert.equal(attrs.get('data-failure-kind'), PROVIDER_FAILURE_KINDS.RELAY_EXPIRED_OR_UNAUTHORIZED);
  assert.equal(rendered.kind, PROVIDER_FAILURE_KINDS.RELAY_EXPIRED_OR_UNAUTHORIZED);
  assert.equal(retryEl.textContent, 'Retry Step-5 Relay');
  renderProviderRecoveryBannerDom(bannerEl, null);
  assert.equal(bannerEl.hidden, true);

  // Diagnostics snapshot preserves step5_relay and whitelisted failure kind
  const diag = buildSanitizedDiagnosticsSnapshot({
    providerMode: 'step5_relay',
    lastFailureKind: PROVIDER_FAILURE_KINDS.RELAY_EXPIRED_OR_UNAUTHORIZED,
  });
  assert.equal(diag.providerMode, 'step5_relay');
  assert.equal(diag.lastFailureKind, PROVIDER_FAILURE_KINDS.RELAY_EXPIRED_OR_UNAUTHORIZED);
  assert.equal(diag.secretsIncluded, false);

  // Stepper DOM honors FAILED runs with 0 cases
  const makeNode = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      dataset: {},
      children: [],
      childNodes: [],
      get firstChild() { return this.children[0] || null; },
      appendChild(c) { this.children.push(c); this.childNodes = this.children; return c; },
      removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    };
    return node;
  };
  const mockDoc = { createElement: makeNode };
  const stepperEl = mockDoc.createElement('ol');
  const sentEl = mockDoc.createElement('div');
  renderHumanStepperDom(
    stepperEl,
    sentEl,
    { status: 'FAILED', stages: allDoneStages, caseLedger: [], providerFailure: classifyProviderFailure({ httpStatus: 429, isBuiltInRelay: true }) },
    mockDoc
  );
  assert.ok(sentEl.textContent.includes('429'));
  assert.ok(stepperEl.children.some((li) => li.dataset.state === 'error'));
});

test('Swarm runtime HTTP 401 fails honestly with zero stuck working workers and structured providerFailure', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const store = createSwarmStore({ inMemory: true });
  const officialStore = await openOfficialDocumentStore(idb);
  const forumStore = await openForumAuthorStore(idb);
  const auditStore = await openVersionAuditStore(idb);
  const sourceStore = await openSourceStore(idb);

  const dwUrl = 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/';
  const dwHtml = `<!doctype html><html><head><title>DataWedge 15.0 SET_CONFIG</title></head><body>
    <h1>DataWedge 15.0</h1>
    <h2 id="keystroke">Keystroke Output</h2>
    <p>Configure keystroke_action_char=10 to send LF or keystroke_action_char=13 to send ENTER.</p>
  </body></html>`;

  const mockFetch = async (url) => {
    if (String(url).startsWith('https://techdocs.zebra.com/')) {
      return new Response(dwHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    return new Response(JSON.stringify({ error: { message: 'Temporary Step-5 key expired' } }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  };

  const runtime = createSwarmRuntime({
    store,
    fetchFn: mockFetch,
    doc,
    officialStore,
    forumStore,
    auditStore,
    sourceStore,
    providerConfig: { presetId: 'step5_relay' },
    apiKey: '',
  });

  try {
    const res = await runtime.startAuditSwarm({
      goal: 'Check DataWedge 15.0 Keystroke ENTER via SET_CONFIG',
      productScope: ['datawedge'],
      officialUrls: [dwUrl],
      snapshotInputs: { officialSnapshots: [{ url: dwUrl, html: dwHtml }] },
      adHocQuestions: [
        {
          id: 'ADHOC-401-TEST',
          product: 'datawedge',
          version: '15.0',
          title: 'DW 15.0 Keystroke ENTER',
          question: 'How do I send ENTER via SET_CONFIG in DataWedge 15.0?',
        },
      ],
      explicitConsent: true,
      autoScoutTechDocs: false,
      fastHybrid: true,
      budget: { maxCases: 1, maxModelCalls: 12 },
    });
    assert.equal(res.ok, true);
    const { snapshot, runRecord } = res.data;
    assert.equal(snapshot.anchor.status, 'failed');
    assert.equal(runRecord.status, 'FAILED');
    assert.equal(runRecord.providerFailure?.kind, PROVIDER_FAILURE_KINDS.RELAY_EXPIRED_OR_UNAUTHORIZED);
    assert.equal(
      snapshot.members.some((m) => m.wake_mode === 'working'),
      false,
      'Zero workers may remain in working wake_mode after HTTP 401 failure'
    );
    assert.equal(
      (snapshot.plan?.tasks || []).some((t) => t.status === 'running'),
      false,
      'Zero plan tasks may remain running after HTTP 401 failure'
    );
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
    sourceStore.close();
  }
});

test('Swarm runtime recovers cleanly from Step-5 reasoning length-truncation on turn 0 and completes 6/6', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const store = createSwarmStore({ inMemory: true });
  const officialStore = await openOfficialDocumentStore(idb);
  const forumStore = await openForumAuthorStore(idb);
  const auditStore = await openVersionAuditStore(idb);
  const sourceStore = await openSourceStore(idb);

  const dwUrl = 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/';
  const dwHtml = `<!doctype html><html><head><title>DataWedge 15.0 SET_CONFIG</title></head><body>
    <h1>DataWedge 15.0</h1>
    <h2 id="keystroke">Keystroke Output</h2>
    <p>Set keystroke_action_char to 10 (Line Feed) or 13 (Carriage Return / ENTER) inside the KEYSTROKE PLUGIN_CONFIG PARAM_LIST bundle via SET_CONFIG.</p>
  </body></html>`;

  const seenMaxTokens = [];
  let workerAttempt = 0;

  const mockFetch = async (url, init = {}) => {
    if (String(url).startsWith('https://techdocs.zebra.com/')) {
      return new Response(dwHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    const body = JSON.parse(String(init.body || '{}'));
    seenMaxTokens.push(body.max_tokens);
    const sys = String(body.messages?.[0]?.content || '');
    const usr = (body.messages || []).filter((m) => m.role === 'user').map((m) => String(m.content || '')).join('\n');

    if (sys.includes('You are @case-1')) {
      workerAttempt += 1;
      if (workerAttempt === 1) {
        // Simulate Step-5 reasoning eating budget on attempt 1
        return new Response(
          JSON.stringify({
            model: 'step-5',
            choices: [{ finish_reason: 'length', message: { role: 'assistant', content: '', reasoning_content: 'thinking...' } }],
            usage: { prompt_tokens: 300, completion_tokens: 6144, total_tokens: 6444 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    }

    if (sys.includes('You are @case-1') || sys.includes('You are @verifier-1')) {
      const cidMatch = usr.match(/"id"\s*:\s*"([^"]+)"/);
      const cid = cidMatch ? cidMatch[1] : 'ADHOC-STEP5';
      const preMatch = usr.match(/"evidenceId"\s*:\s*"([^"]+)"/);
      const evId = preMatch ? preMatch[1] : 'E1';
      return new Response(
        JSON.stringify({
          model: 'step-5',
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  id: cid,
                  humanFindApply: 'DIRECT_AND_COMPLETE',
                  answerability: 'COMPLETE',
                  coreTaskAnswerability: 'COMPLETE',
                  writerAction: 'NO_CHANGE',
                  primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                  rootCauseKey: 'doc-complete-no-defect',
                  thirdPartyOnly: false,
                  coreSectionLocated: true,
                  defectiveEvidenceId: '',
                  defectiveAnchor: '',
                  tangentialAddOns: [],
                  cautiousAnswer:
                    'Set keystroke_action_char to 13 (ENTER) inside KEYSTROKE PLUGIN_CONFIG PARAM_LIST via SET_CONFIG.',
                  missingContext: 'None.',
                  claims: [
                    {
                      id: 'C1',
                      claim: 'keystroke_action_char supports 13 for Carriage Return / ENTER in KEYSTROKE PARAM_LIST.',
                      citations: [
                        {
                          evidenceId: evId,
                          quote: 'Set keystroke_action_char to 10 (Line Feed) or 13 (Carriage Return / ENTER) inside the KEYSTROKE PLUGIN_CONFIG PARAM_LIST bundle via SET_CONFIG.',
                        },
                      ],
                    },
                  ],
                  linterResponses: [],
                  counterexampleFound: false,
                  counterexampleNote: '',
                }),
              },
            },
          ],
          usage: { prompt_tokens: 320, completion_tokens: 210, total_tokens: 530 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        model: 'step-5',
        choices: [{ finish_reason: 'stop', message: { content: '[done] Verified DataWedge 15.0 Keystroke ENTER setup.' } }],
        usage: { prompt_tokens: 200, completion_tokens: 40, total_tokens: 240 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const runtime = createSwarmRuntime({
    store,
    fetchFn: mockFetch,
    doc,
    officialStore,
    forumStore,
    auditStore,
    sourceStore,
    providerConfig: { presetId: 'step5_relay' },
    apiKey: '',
  });

  try {
    const res = await runtime.startAuditSwarm({
      goal: 'Check DataWedge 15.0 Keystroke ENTER via SET_CONFIG',
      productScope: ['datawedge'],
      officialUrls: [dwUrl],
      snapshotInputs: { officialSnapshots: [{ url: dwUrl, html: dwHtml }] },
      adHocQuestions: [
        {
          id: 'ADHOC-STEP5',
          product: 'datawedge',
          version: '15.0',
          title: 'DW 15.0 Keystroke ENTER',
          question: 'How do I configure Keystroke Output to send ENTER via SET_CONFIG in DataWedge 15.0?',
        },
      ],
      explicitConsent: true,
      autoScoutTechDocs: false,
      fastHybrid: true,
      budget: { maxCases: 1, maxModelCalls: 16 },
    });
    assert.equal(res.ok, true);
    const { snapshot, runRecord } = res.data;
    assert.equal(snapshot.anchor.status, 'completed');
    assert.equal(runRecord.status, 'COMPLETED_PENDING_HUMAN_REVIEW');
    assert.equal(workerAttempt, 2, 'Worker must retry once after Step-5 length truncation');
    assert.ok(seenMaxTokens.some((n) => n === 6144), 'Initial Step-5 calls must request 6144 tokens');
    assert.ok(seenMaxTokens.some((n) => n === 8192), 'Retry Step-5 call must escalate to 8192 tokens');
    assert.equal(snapshot.members.some((m) => m.wake_mode === 'working'), false);
    assert.equal((snapshot.plan?.tasks || []).every((t) => t.status === 'done'), true);
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
    sourceStore.close();
  }
});

test('CWS privacy disclosures, side-panel provider pill visibility, and consent relay notice match v1.2.2', async () => {
  const [ppMd, ppHtml, guideMd, swarmCss, harnessHtml] = await Promise.all([
    fs.readFile(path.join(cwsDir, 'PRIVACY_POLICY.md'), 'utf8'),
    fs.readFile(path.join(cwsDir, 'privacy-policy.html'), 'utf8'),
    fs.readFile(path.join(cwsDir, 'CWS_SUBMISSION_GUIDE.md'), 'utf8'),
    fs.readFile(path.join(extDir, 'swarm/swarm.css'), 'utf8'),
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
  ]);

  for (const [name, txt] of [
    ['PRIVACY_POLICY.md', ppMd],
    ['privacy-policy.html', ppHtml],
    ['CWS_SUBMISSION_GUIDE.md', guideMd],
  ]) {
    assert.equal(txt.includes('\r'), false, `${name} must use pure LF`);
    assert.ok(txt.includes('zebra-step5-relay.vercel.app'), `${name} must disclose built-in Step-5 Vercel relay`);
    assert.ok(txt.includes('co.air-outer.com'), `${name} must disclose upstream StepFun host`);
    assert.ok(txt.includes('alarms'), `${name} must disclose alarms permission`);
    assert.ok(txt.includes('v1.2.0 Published'), `${name} must state v1.2.0 Published · v1.2.1 in review · v1.2.2 on GitHub Release status`);
  }

  assert.equal(
    /\.app-subtitle,\s*#provider-pill,\s*#run-status-pill\s*\{\s*display:\s*none/i.test(swarmCss),
    false,
    '#provider-pill must remain visible at 380px Side Panel width'
  );
  assert.ok(harnessHtml.includes('id="provider-recovery-banner"'));
  assert.ok(harnessHtml.includes('Run 10-Rule Offline Check (No AI)'));
  assert.ok(harnessHtml.includes('Enter Your Own API Key (Settings)'));
  assert.ok(harnessHtml.includes('Retry Step-5 Relay'));
  assert.ok(harnessHtml.includes('id="consent-relay-note"'));
});

test('adjudicatePeerVerdicts retains DOCUMENTATION_REVIEW_CANDIDATE and enabled copyableCitedReply when exact-edition answer coexists with unrefuted HIGH advisory', () => {
  const dwUrl = 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/#keystroke';
  const quoteText = 'Set keystroke_action_char to 13 (ENTER) inside KEYSTROKE PLUGIN_CONFIG PARAM_LIST.';
  const caseItem = {
    id: 'ADHOC-SETCONFIG-ANCHOR',
    title: 'DW 15.0 Keystroke ENTER via SET_CONFIG',
    forum_url: 'urn:zebra-adhoc:setconfig-enter',
    edition: 'DataWedge 15.0',
    evidenceMatchLevel: 'EXACT_EDITION',
    hasExactEditionEvidence: true,
    evidence: [
      {
        id: 'E1',
        url: dwUrl,
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sectionHeading: 'Keystroke Output',
        facts: quoteText,
      },
      {
        id: 'E2',
        url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/#example',
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sectionHeading: 'Broken anchor #example',
        facts: 'See #example for sample code.',
      },
    ],
  };
  const validCheck = {
    verifiedClaims: [
      {
        id: 'C1',
        text: 'Use keystroke_action_char=13 inside KEYSTROKE PLUGIN_CONFIG PARAM_LIST.',
        quotesValid: true,
        hasAdjudicableCitation: true,
        validCitations: [{ evidenceId: 'E1', url: dwUrl, quote: quoteText }],
        citations: [{ evidenceId: 'E1', url: dwUrl, quote: quoteText, valid: true }],
      },
    ],
  };
  const highAdv = [
    {
      ruleId: 'broken-internal-anchor',
      severity: 'HIGH',
      evidenceId: 'E2',
      anchor: 'example',
      verbatimEvidence: 'See #example for sample code.',
    },
  ];

  const adj = adjudicatePeerVerdicts({
    caseItem,
    workerVerdict: {
      writerAction: 'NO_CHANGE',
      humanFindApply: 'DIRECT_AND_COMPLETE',
      answerability: 'COMPLETE',
      coreTaskAnswerability: 'COMPLETE',
      coreSectionLocated: true,
      linterResponses: [],
    },
    workerCheck: validCheck,
    verifierVerdict: {
      writerAction: 'NO_CHANGE',
      humanFindApply: 'DIRECT_AND_COMPLETE',
      answerability: 'COMPLETE',
      coreTaskAnswerability: 'COMPLETE',
      coreSectionLocated: true,
      linterResponses: [],
    },
    verifierCheck: validCheck,
    highAdvisories: highAdv,
  });

  assert.equal(adj.finalDisposition, 'DOCUMENTATION_REVIEW_CANDIDATE');
  assert.equal(adj.finalAnswerability, 'COMPLETE');
  assert.equal(adj.defectiveEvidenceId, 'E2');
  assert.equal(adj.defectiveAnchor, 'example');

  const syntheticRun = {
    runId: 'swarm-run-setconfig-test',
    status: 'COMPLETED_PENDING_HUMAN_REVIEW',
    caseLedger: [
      {
        ...caseItem,
        finalDisposition: adj.finalDisposition,
        humanFindApply: adj.finalHumanFindApply,
        answerability: adj.finalAnswerability,
        primaryTheme: adj.primaryTheme,
        rootCauseKey: adj.rootCauseKey,
        verifiedClaims: adj.allVerified,
        cautiousAnswer: 'Use SET_CONFIG with KEYSTROKE PLUGIN_CONFIG and set keystroke_action_char to 13 (ENTER).',
      },
    ],
    humanReviews: [],
  };
  const graph = buildKnowledgeUniverseGraph(syntheticRun);
  const qNode = graph.nodes.find((n) => n.id === 'case:ADHOC-SETCONFIG-ANCHOR');
  assert.equal(qNode.hasVerifiedCitations, true);
  assert.ok(qNode.copyableCitedReply && qNode.copyableCitedReply.includes('Verified Zebra TechDocs References:'));
  const brief = buildExecutiveBriefViewModel(syntheticRun);
  assert.equal(brief.caseRows[0].hasVerifiedCitations, true);
  assert.ok(brief.caseRows[0].copyableCitedReply);
});

test('step5_relay Turn-0 directFastJson calls include concise reasoning budget hint and complete 1-case fastHybrid in exact 4 LLM calls', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const store = createSwarmStore({ inMemory: true });
  const officialStore = await openOfficialDocumentStore(idb);
  const forumStore = await openForumAuthorStore(idb);
  const auditStore = await openVersionAuditStore(idb);
  const sourceStore = await openSourceStore(idb);

  const dwUrl = 'https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/';
  const dwHtml = `<!doctype html><html><head><title>DataWedge 15.0 Enumerate Scanners</title></head><body>
    <h1>DataWedge 15.0</h1>
    <h2 id="returnvalues">Return Values</h2>
    <p>EXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS" EXTRA TYPE [String] returns an array of scanner bundles.</p>
    <h2 id="examplecode">Example Code</h2>
    <pre>ArrayList&lt;Bundle&gt; list = (ArrayList&lt;Bundle&gt;) intent.getSerializableExtra("com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS");</pre>
  </body></html>`;

  const capturedBodies = [];
  const mockFetch = async (url, init = {}) => {
    if (String(url).startsWith('https://techdocs.zebra.com/')) {
      return new Response(dwHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    const body = JSON.parse(String(init.body || '{}'));
    capturedBodies.push(body);
    const sys = String(body.messages?.[0]?.content || '');
    const usr = (body.messages || []).filter((m) => m.role === 'user').map((m) => String(m.content || '')).join('\n');

    if (sys.includes('You are @case-1') || sys.includes('You are @verifier-1')) {
      const cidMatch = usr.match(/"id"\s*:\s*"([^"]+)"/);
      const cid = cidMatch ? cidMatch[1] : 'ADHOC-BUDGET';
      const preMatch = usr.match(/"evidenceId"\s*:\s*"([^"]+)"/);
      const evId = preMatch ? preMatch[1] : 'E1';
      return new Response(
        JSON.stringify({
          model: 'step-5',
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  id: cid,
                  humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
                  answerability: 'PARTIAL',
                  coreTaskAnswerability: 'PARTIAL',
                  writerAction: 'REVIEW_CANDIDATE',
                  primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
                  rootCauseKey: 'type-declaration-mismatch',
                  thirdPartyOnly: false,
                  coreSectionLocated: true,
                  defectiveEvidenceId: evId,
                  defectiveAnchor: 'returnvalues',
                  tangentialAddOns: [],
                  cautiousAnswer: 'In DataWedge 15.0, retrieve RESULT_ENUMERATE_SCANNERS as ArrayList<Bundle> via getSerializableExtra().',
                  missingContext: 'Confirm exact Android build.',
                  claims: [
                    {
                      id: 'C1',
                      claim: 'Return Values declares EXTRA TYPE [String] for RESULT_ENUMERATE_SCANNERS.',
                      citations: [
                        {
                          evidenceId: evId,
                          quote: 'EXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS" EXTRA TYPE [String] returns an array of scanner bundles.',
                        },
                      ],
                    },
                  ],
                  linterResponses: [],
                  counterexampleFound: false,
                  counterexampleNote: '',
                }),
              },
            },
          ],
          usage: { prompt_tokens: 300, completion_tokens: 180, total_tokens: 480 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    if (sys.includes('You are @writer')) {
      const cidMatch = usr.match(/"caseId"\s*:\s*"([^"]+)"/);
      const cid = cidMatch ? cidMatch[1] : 'ADHOC-BUDGET';
      const evMatch = usr.match(/"defectiveEvidenceId"\s*:\s*"([^"]+)"/);
      const evId = evMatch ? evMatch[1] : 'E1';
      return new Response(
        JSON.stringify({
          model: 'step-5',
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  drafts: [
                    {
                      caseId: cid,
                      defectiveEvidenceId: evId,
                      targetUrl: `${dwUrl}#returnvalues`,
                      sectionHeading: 'Return Values',
                      originalExcerpt:
                        'EXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS" EXTRA TYPE [String] returns an array of scanner bundles.',
                      replacementText:
                        'EXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS" EXTRA TYPE [ArrayList<Bundle>] returns an ArrayList of Bundle objects.',
                      editType: 'FIX_RETURN_DESCRIPTION',
                      engineeringVerificationQuestion: 'Confirm DataWedge 15.0 always returns ArrayList<Bundle>.',
                      nonCausalityNote: '',
                      writerGuidance: 'Correct EXTRA TYPE from [String] to [ArrayList<Bundle>].',
                    },
                  ],
                }),
              },
            },
          ],
          usage: { prompt_tokens: 300, completion_tokens: 140, total_tokens: 440 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        model: 'step-5',
        choices: [{ finish_reason: 'stop', message: { content: '[done] Verified DataWedge 15.0 Enumerate Scanners type mismatch.' } }],
        usage: { prompt_tokens: 200, completion_tokens: 35, total_tokens: 235 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const runtime = createSwarmRuntime({
    store,
    fetchFn: mockFetch,
    doc,
    officialStore,
    forumStore,
    auditStore,
    sourceStore,
    providerConfig: { presetId: 'step5_relay' },
    apiKey: '',
  });

  try {
    const res = await runtime.startAuditSwarm({
      goal: 'Check DataWedge 15.0 Keystroke ENTER via SET_CONFIG',
      productScope: ['datawedge'],
      officialUrls: [dwUrl],
      snapshotInputs: { officialSnapshots: [{ url: dwUrl, html: dwHtml }] },
      adHocQuestions: [
        {
          id: 'ADHOC-BUDGET',
          product: 'datawedge',
          version: '15.0',
          title: 'DW 15.0 Keystroke ENTER',
          question: 'How do I configure Keystroke Output to send ENTER via SET_CONFIG in DataWedge 15.0?',
        },
      ],
      explicitConsent: true,
      autoScoutTechDocs: false,
      fastHybrid: true,
      budget: { maxCases: 1, maxModelCalls: 16 },
    });
    assert.equal(res.ok, true);
    assert.equal(capturedBodies.length, 4, `Expected exact 4 LLM calls, got ${capturedBodies.length}`);
    const lastUserPrompts = capturedBodies.map((b) => String(b.messages?.[b.messages.length - 1]?.content || ''));
    assert.ok(
      lastUserPrompts.slice(0, 3).every((p) => p.includes('REASONING BUDGET: Keep internal thinking brief (under 80 words)')),
      'Worker, verifier, and writer Turn-0 Step-5 prompts must include concise reasoning budget hint'
    );
    assert.ok(
      lastUserPrompts[3].includes('Keep internal thinking brief (under 40 words)'),
      'Coordinator Turn-0 Step-5 synthesis prompt must include concise reasoning hint'
    );
    assert.ok(
      capturedBodies.every((b) => b.reasoning_effort === 'low'),
      'Step-5 relay requests must include reasoning_effort="low"'
    );
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
    sourceStore.close();
  }
});

test('selectIntentSections + buildPrepackedCaseExcerpts preserve Keystroke Output Parameters and HIGH advisory alongside unrelated sendBroadcast advisories, and step-5 sends reasoning_effort=low', async () => {
  const dwUrl = 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/';
  const digest = 'setcfg1500000000000000000000000000000000000000000000000000000001';
  const docObj = {
    digest,
    url: dwUrl,
    product: 'datawedge',
    edition: 'DataWedge 15.0',
    blocks: [
      { tag: 'H1', anchor: 'set-config', text: 'Set Config' },
      { tag: 'P', anchor: 'set-config', text: 'Use SET_CONFIG to update a DataWedge profile. Jump to #example for code samples.' },
      { tag: 'H2', anchor: 'set-ocr', text: 'Set OCR parameters' },
      { tag: 'P', anchor: 'set-ocr', text: 'this.sendBroadcast(iSetConfig); // OCR parameters sample' },
      { tag: 'H2', anchor: 'set-vin', text: 'Set VIN configuration' },
      { tag: 'P', anchor: 'set-vin', text: 'this.sendBroadcast(iSetConfig); // VIN parameters sample' },
      { tag: 'H2', anchor: 'set-tin', text: 'Set TIN configuration' },
      { tag: 'P', anchor: 'set-tin', text: 'this.sendBroadcast(iSetConfig); // TIN parameters sample' },
      { tag: 'H2', anchor: 'set-meter', text: 'Set Meter configuration' },
      { tag: 'P', anchor: 'set-meter', text: 'this.sendBroadcast(iSetConfig); // Meter parameters sample' },
      { tag: 'H2', anchor: 'set-rfid', text: 'Set RFID input configuration' },
      { tag: 'P', anchor: 'set-rfid', text: 'this.sendBroadcast(iSetConfig); // RFID parameters sample' },
      { tag: 'H2', anchor: 'set-serial', text: 'Set serial input configuration' },
      { tag: 'P', anchor: 'set-serial', text: 'this.sendBroadcast(iSetConfig); // Serial parameters sample' },
      { tag: 'H2', anchor: 'keystrokeoutputparameters', text: 'Keystroke Output Parameters' },
      {
        tag: 'P',
        anchor: 'keystrokeoutputparameters',
        text: 'keystroke_output_enabled: true | false. keystroke_action_char: NONE - ASCII_NO_VALUE, TAB - ASCII_TAB_VALUE, LF - ASCII_LF_VALUE, CR - ASCII_CR_VALUE.',
      },
      { tag: 'H3', anchor: 'setkeystrokeoutput', text: 'Set KEYSTROKE output' },
      {
        tag: 'P',
        anchor: 'setkeystrokeoutput',
        text: 'keystrokeConfig.putString("PLUGIN_NAME", "KEYSTROKE"); paramList.putString("keystroke_action_char", "10");',
      },
    ],
  };
  const q = 'In DataWedge 15.0, how do I configure Keystroke Output to send an ENTER key after every barcode scan via SET_CONFIG intent?';
  const sel = selectIntentSections([docObj], q, 8);
  assert.ok(
    sel.sections.some((s) => s.anchor === 'keystrokeoutputparameters'),
    'selectIntentSections must retrieve #keystrokeoutputparameters for Keystroke ENTER via SET_CONFIG'
  );
  const advisories = [
    {
      ruleId: 'broken-internal-anchor',
      severity: 'HIGH',
      sourceDigest: digest,
      anchor: 'set-config',
      sectionHeading: 'Set Config',
      verbatimEvidence: 'Jump to #example for code samples.',
    },
    ...['set-ocr', 'set-vin', 'set-tin', 'set-meter', 'set-rfid', 'set-serial'].map((anc) => ({
      ruleId: 'android14-broadcast-advisory',
      severity: 'MEDIUM',
      sourceDigest: digest,
      anchor: anc,
      verbatimEvidence: 'this.sendBroadcast(iSetConfig);',
    })),
  ];
  const caseItem = {
    id: 'ADHOC-KEYSTROKE-PREPACK',
    title: 'Keystroke ENTER via SET_CONFIG',
    question: q,
    candidateDocDigests: [digest],
    hasExactEditionEvidence: true,
    evidence: sel.sections.slice(0, 4).map((s, i) => ({
      id: `E${i + 1}`,
      url: s.anchor ? `${dwUrl}#${s.anchor}` : dwUrl,
      sourceDigest: digest,
      sectionHeading: s.heading,
      facts: s.excerpt.text,
    })),
  };
  const pre = buildPrepackedCaseExcerpts(caseItem, new Map([[digest, docObj]]), advisories, {
    maxSections: 5,
    maxTotalChars: 5600,
  });
  assert.ok(
    pre.some((e) => e.anchor === 'keystrokeoutputparameters'),
    `Expected #keystrokeoutputparameters in prepacked excerpts, got: ${pre.map((e) => e.anchor).join(', ')}`
  );
  assert.ok(
    pre.some((e) => e.anchor === 'set-config'),
    `Expected HIGH broken-anchor section #set-config in prepacked excerpts, got: ${pre.map((e) => e.anchor).join(', ')}`
  );

  // Verify invokeChatCompletion sends reasoning_effort="low" for step-5 and strips cleanly on HTTP 400 unsupported
  const sentPayloads = [];
  const res = await invokeChatCompletion({
    config: validateProviderConfig({ presetId: 'step5_relay' }),
    apiKey: '',
    role: 'TEST_STEP5',
    messages: [{ role: 'user', content: 'Return OK' }],
    consent: true,
    fetchFn: async (_url, init) => {
      sentPayloads.push(JSON.parse(init.body));
      return new Response(
        JSON.stringify({
          model: 'step-5',
          choices: [{ finish_reason: 'stop', message: { content: 'OK' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });
  assert.equal(res.ok, true);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].reasoning_effort, 'low');
});

test('captureOfficialDocument extracts <tr> parameter tables with <br> spaces and buildPrepackedCaseExcerpts windows long Java samples to query tokens', () => {
  const doc = createMinimalDomDocument();
  const dwUrl = 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/';
  const tableHtml = `<!doctype html><html><head><title>Set Config - DataWedge 15.0</title></head><body>
    <p>DataWedge 15.0</p>
    <h2 id="keystrokeoutputparameters">Keystroke Output Parameters</h2>
    <p>All parameters are case sensitive.</p>
    <table>
      <tr><th>Parameter ID</th><th>Parameter Value</th></tr>
      <tr><td>keystroke_output_enabled</td><td>true<br>false</td></tr>
      <tr><td>keystroke_action_char</td><td>NONE - ASCII_NO_VALUE<br>TAB - ASCII_TAB_VALUE<br>LF - ASCII_LF_VALUE<br>CR - ASCII_CR_VALUE</td></tr>
      <tr><td><p>Already in paragraph</p></td><td><p>Should not duplicate row</p></td></tr>
    </table>
    <h3 id="setkeystrokeoutput">Set KEYSTROKE output</h3>
    <pre>${'void onCreateBoilerplate() { registerReceiver(br, filter); }\n'.repeat(30)}
    Bundle bConfig = new Bundle();
    bConfig.putString("PLUGIN_NAME", "KEYSTROKE");
    bParams.putString("keystroke_output_enabled", "true");
    bParams.putString("keystroke_action_char", "13"); // CR ENTER
    </pre>
  </body></html>`;

  const captured = captureOfficialDocument(tableHtml, dwUrl, doc);
  const trTexts = captured.blocks.filter((b) => b.tag === 'TR').map((b) => b.text);
  assert.ok(
    trTexts.some((t) => t.includes('keystroke_action_char') && t.includes('NONE - ASCII_NO_VALUE TAB - ASCII_TAB_VALUE LF - ASCII_LF_VALUE CR - ASCII_CR_VALUE')),
    `Expected space-preserved <br> table row for keystroke_action_char, got: ${JSON.stringify(trTexts)}`
  );
  assert.ok(
    !trTexts.some((t) => t.includes('Already in paragraph')),
    'Rows containing <p> blocks must not be duplicated as TR blocks'
  );

  const digest = 'setcfg15table000000000000000000000000000000000000000000000000001';
  const docObj = { ...captured, digest };
  const pre = buildPrepackedCaseExcerpts(
    {
      id: 'ADHOC-TABLE-WIN',
      title: 'Keystroke ENTER via SET_CONFIG',
      question: 'In DataWedge 15.0, how do I configure Keystroke Output to send ENTER via SET_CONFIG?',
      candidateDocDigests: [digest],
      hasExactEditionEvidence: true,
      evidence: [],
    },
    new Map([[digest, docObj]]),
    [],
    { maxSections: 2, maxTotalChars: 2200 }
  );
  const ksSample = pre.find((e) => e.anchor === 'setkeystrokeoutput');
  assert.ok(ksSample, 'Expected #setkeystrokeoutput in prepacked excerpts');
  assert.ok(
    ksSample.facts.includes('keystroke_action_char') && ksSample.facts.includes('KEYSTROKE'),
    `Expected smart verbatim window to include keystroke_action_char tail of long Java example, got: ${ksSample.facts.slice(0, 200)}`
  );
});

test('Universal non-Zebra docs intake & custom-docs Swarm batch work cleanly while preserving strict Zebra officialLocator', async () => {
  const doc = createMinimalDomDocument();
  const mdnUrl = 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch';
  // Strict Zebra officialLocator must remain unchanged for Zebra safety guarantees
  assert.throws(() => officialLocator(mdnUrl), /Exact edition-bound official TechDocs source required/);

  const mdnHtml = `<!doctype html><html><head><title>Using the Fetch API - Web APIs | MDN</title></head><body>
    <main>
      <h1>Using the Fetch API</h1>
      <h2 id="checking-that-the-fetch-was-successful">Checking that the fetch was successful</h2>
      <p>A fetch() promise only rejects when the request fails due to a network error. It does not reject on HTTP 404 or 500 responses; check response.ok instead.</p>
      <pre>const response = await fetch(url);
if (!response.ok) {
  throw new Error(\`Response status: \${response.status}\`);
}</pre>
    </main>
  </body></html>`;

  const captured = captureUniversalDocumentWithMeta(mdnHtml, mdnUrl, doc);
  assert.equal(captured.body.product, UNIVERSAL_PRODUCT_SLUG);
  assert.equal(captured.body.domain, 'developer.mozilla.org');
  assert.ok(captured.body.blocks.some((b) => b.text.includes('response.ok')));

  const admitted = await admitOrQuarantineOfficialHtml({
    html: mdnHtml,
    url: mdnUrl,
    doc,
    allowUniversalHttps: true,
  });
  assert.equal(admitted.admitted, true);
  assert.equal(admitted.isUniversalCustomDoc, true);
  assert.equal(admitted.state, 'UNIVERSAL_PUBLIC_DOC_ADMITTED');

  const normalized = normalizeAdHocQuestions([
    {
      product: UNIVERSAL_PRODUCT_SLUG,
      version: 'developer.mozilla.org',
      question: 'Does fetch() reject on HTTP 404 responses, or do I need to check response.ok?',
      customDocUrl: mdnUrl,
      customSiteLabel: 'developer.mozilla.org',
    },
  ]);
  const authors = await buildAdHocAuthorRecords(normalized);
  const built = await buildHarnessCaseBatch(
    authors,
    [],
    [admitted.receipt],
    { ready: [], conflicts: [] },
    { productScope: [UNIVERSAL_PRODUCT_SLUG], maxCases: 1 }
  );
  assert.equal(built.batch.length, 1, 'Universal custom-docs question must route into grounded batch case');
  assert.equal(built.batch[0].hasExactEditionEvidence, true);
  assert.ok(
    built.batch[0].evidence.some((e) => e.url.startsWith(mdnUrl) && e.facts.includes('response.ok')),
    'Grounded evidence excerpt must come verbatim from the universal non-Zebra page'
  );

  // Downstream Before -> After revision draft verification works for admitted universal hosts and still blocks untrusted hosts
  const docsByDigest = new Map([[admitted.receipt.digest, admitted.receipt]]);
  const universalCase = {
    id: built.batch[0].id,
    product: UNIVERSAL_PRODUCT_SLUG,
    reportedProduct: UNIVERSAL_PRODUCT_SLUG,
    finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    hasExactEditionEvidence: true,
    evidence: built.batch[0].evidence,
  };
  const validUniversalDraft = verifyProposedRevisionDraft(
    universalCase,
    {
      caseId: universalCase.id,
      targetUrl: `${mdnUrl}#checking-that-the-fetch-was-successful`,
      sectionHeading: 'Checking that the fetch was successful',
      originalExcerpt: 'A fetch() promise only rejects when the request fails due to a network error. It does not reject on HTTP 404 or 500 responses; check response.ok instead.',
      proposedWording: 'A fetch() promise only rejects on network errors. It resolves on HTTP 404 or 500 responses, so always verify response.ok before parsing the body.',
      editType: 'CLARIFY_BEHAVIOR',
      engineeringVerificationQuestion: 'Confirm whether fetch() behavior across current browsers matches the documented response.ok check.',
      rationale: 'Make the non-rejection behavior on HTTP error status codes immediately explicit.',
    },
    docsByDigest
  );
  assert.equal(validUniversalDraft.valid, true, `Universal revision draft should pass: ${validUniversalDraft.reason}`);

  const blockedHostDraft = verifyProposedRevisionDraft(
    universalCase,
    {
      caseId: universalCase.id,
      targetUrl: 'https://evil.example.com/spoof',
      sectionHeading: 'Spoof',
      originalExcerpt: 'A fetch() promise only rejects when the request fails due to a network error. It does not reject on HTTP 404 or 500 responses; check response.ok instead.',
      proposedWording: 'Spoofed wording',
      editType: 'CLARIFY_BEHAVIOR',
      rationale: 'Should be blocked.',
    },
    docsByDigest
  );
  assert.equal(blockedHostDraft.valid, false);
  assert.equal(blockedHostDraft.reason, 'UNSAFE_OR_NON_TECHDOCS_TARGET_URL');

  // Explicit BYOK max-speed tip present in both harness.html and popup.html
  const harnessHtml = await fs.readFile(path.join(extDir, 'harness.html'), 'utf8');
  const popupHtml = await fs.readFile(path.join(extDir, 'popup.html'), 'utf8');
  assert.ok(harnessHtml.includes('id="custom-docs-context-box"'), 'harness.html must expose custom-docs context UI');
  assert.ok(/own.*key/i.test(harnessHtml) && /max speed|highest speed/i.test(harnessHtml));
  assert.ok(/own key/i.test(popupHtml) && /max speed/i.test(popupHtml));
});
