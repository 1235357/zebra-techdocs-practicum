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
  isCorsEnabledBuiltInRelayOrigin,
  probeProviderConnection,
  validateProviderConfig,
} from '../extension/llm-provider.mjs';
import { computeHumanStepStates } from '../extension/universe-model.mjs';
import {
  buildSanitizedDiagnosticsSnapshot,
  renderHumanStepperDom,
  renderProviderRecoveryBannerDom,
} from '../extension/console-ui.mjs';
import { createSwarmStore } from '../extension/swarm/swarm-board.mjs';
import { createSwarmRuntime } from '../extension/swarm/swarm-runtime.mjs';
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

test('CWS privacy disclosures, side-panel provider pill visibility, and consent relay notice match v1.2.0', async () => {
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
    assert.ok(txt.includes('v1.1.0 Published'), `${name} must state v1.1.0 Published · v1.2.0 status`);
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
