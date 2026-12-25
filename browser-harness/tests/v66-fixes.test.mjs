// Regression & acceptance tests for Deliverable 2 (v0.66.0) surgical bug fixes & usability upgrades.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ALLOWED_PRODUCTS,
  applyCaseWordingEditToDraft,
  buildAdHocAuthorRecords,
  buildHarnessCaseBatch,
  getEffectiveProposedWording,
  getEffectiveReplyText,
  normalizeAdHocQuestions,
} from '../extension/domain-skills.mjs';
import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import {
  buildConsolidatedPatchBundleMarkdown,
  buildExecutiveBriefViewModel,
  buildHarnessCsv,
  buildHarnessMarkdownReport,
  buildHarnessPrintExecutiveBriefHtml,
} from '../extension/harness-exporter.mjs';
import { createSwarmStore } from '../extension/swarm/swarm-board.mjs';
import {
  createQuotaPauseTracker,
  createWakeEngine,
} from '../extension/swarm/swarm-wake.mjs';
import {
  chunkCasesForWaves,
  createSwarmRuntime,
  resolveScaledSwarmTimeoutMs,
} from '../extension/swarm/swarm-runtime.mjs';
import {
  createSwarmUiController,
  formatSwarmDisplayText,
} from '../extension/swarm/swarm-ui.mjs';
import { extractPublicZebraUrlsFromText } from '../extension/console-ui.mjs';
import {
  createMemoryIndexedDB,
  createMemoryLocks,
  createMinimalDomDocument,
} from './test-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');

function createEventMockDom() {
  const makeNode = (tag) => {
    const listeners = new Map();
    const el = {
      nodeType: 1,
      tagName: String(tag || 'div').toUpperCase(),
      id: '',
      className: '',
      hidden: false,
      disabled: false,
      value: '',
      type: '',
      textContent: '',
      attrs: {},
      dataset: {},
      childNodes: [],
      parentNode: null,
      get firstChild() { return el.childNodes[0] || null; },
      get children() { return el.childNodes.filter((c) => c.nodeType === 1); },
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); el.className = [...this._set].join(' '); },
        remove(c) { this._set.delete(c); el.className = [...this._set].join(' '); },
        toggle(c, force) {
          const on = force === undefined ? !this._set.has(c) : Boolean(force);
          if (on) this._set.add(c); else this._set.delete(c);
          el.className = [...this._set].join(' ');
          return on;
        },
        contains(c) { return this._set.has(c); },
      },
      style: {
        setProperty() {},
        removeProperty() {},
      },
      appendChild(child) {
        if (!child) return child;
        if (child.parentNode) child.parentNode.removeChild?.(child);
        child.parentNode = el;
        el.childNodes.push(child);
        return child;
      },
      removeChild(child) {
        const i = el.childNodes.indexOf(child);
        if (i >= 0) el.childNodes.splice(i, 1);
        child.parentNode = null;
        return child;
      },
      setAttribute(k, v) {
        el.attrs[k] = String(v);
        if (k === 'id') el.id = String(v);
        if (k === 'class') el.className = String(v);
      },
      getAttribute(k) { return el.attrs[k] ?? null; },
      removeAttribute(k) { delete el.attrs[k]; },
      addEventListener(type, fn) {
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener(type, fn) {
        const list = listeners.get(type) || [];
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
      async dispatch(type, ev = {}) {
        const list = listeners.get(type) || [];
        for (const fn of [...list]) {
          await fn({ target: el, preventDefault() {}, stopPropagation() {}, ...ev });
        }
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
          for (const ch of node.childNodes || []) {
            if (ch.nodeType !== 1) continue;
            if (sel.startsWith('#') && ch.id === sel.slice(1)) out.push(ch);
            else if (sel.startsWith('.') && String(ch.className || '').split(/\s+/).includes(sel.slice(1))) out.push(ch);
            else if (/^[a-z0-9-]+$/i.test(sel) && ch.tagName === sel.toUpperCase()) out.push(ch);
            walk(ch);
          }
        };
        walk(el);
        return out;
      },
      closest() { return null; },
      focus() {},
      scrollIntoView() {},
      contains(target) {
        if (target === el) return true;
        return el.childNodes.some((c) => c === target || c.contains?.(target));
      },
      getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; },
    };
    return el;
  };
  const doc = {
    createElement: (tag) => makeNode(tag),
    createElementNS: (_ns, tag) => makeNode(tag),
    createTextNode: (t) => ({ nodeType: 3, textContent: String(t ?? ''), parentNode: null }),
    createDocumentFragment: () => makeNode('#fragment'),
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
  };
  const root = makeNode('div');
  return { doc, root };
}

function findButtonByText(root, label) {
  for (const btn of root.querySelectorAll('button')) {
    if (String(btn.textContent || '').trim() === label) return btn;
  }
  return null;
}

function collectText(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.textContent;
  return [node.textContent || '', ...(node.childNodes || []).map(collectText)].join(' ');
}

test('v0.66.0 Quota Retry: canResume supports user_retry & opt-in allowBoardPostResume', async () => {
  const trackerDefault = createQuotaPauseTracker();
  await trackerDefault.pauseOnQuota('case-1', {
    pausedAtSeq: 4,
    pausedModel: 'gemini-2.5-flash',
    reason: 'QUOTA_EXHAUSTED',
  });
  assert.equal(trackerDefault.canResume('case-1', { trigger: 'board_post' }), false);
  assert.equal(trackerDefault.canResume('case-1', { trigger: 'user_retry' }), true);
  assert.equal(trackerDefault.canResume('case-1', { trigger: 'user_dm' }), true);
  assert.equal(
    trackerDefault.canResume('case-1', { trigger: 'model_switch', newModel: 'gpt-4.1-mini' }),
    true
  );

  const trackerBoardOptIn = createQuotaPauseTracker({ allowBoardPostResume: true });
  await trackerBoardOptIn.pauseOnQuota('case-1', { pausedAtSeq: 4, pausedModel: 'gemini-2.5-flash' });
  assert.equal(trackerBoardOptIn.canResume('case-1', { trigger: 'board_post' }), true);
});

test('v0.66.0 Quota Banner Retry: failed wakeMember NEVER shows green Resumed toast; Retry passes clearQuota:true', async () => {
  const { doc, root } = createEventMockDom();
  const calls = [];
  let shouldFail = true;
  const runtime = {
    async wakeMember(sid, name, opts) {
      calls.push({ sid, name, opts });
      if (shouldFail) {
        return { ok: false, errorCode: 'QUOTA_PAUSE_ACTIVE', error: 'Quota still exhausted upstream.' };
      }
      return { ok: true, data: { swarmId: sid, name, awake: true, clearedQuota: true } };
    },
  };
  const snap = {
    swarm_id: 'sw-quota-ui',
    title: 'Quota UI Test',
    anchor: { swarm_id: 'sw-quota-ui', status: 'RUNNING' },
    read_only: false,
    head_seq: 2,
    revision: 1,
    members: [
      {
        name: 'coordinator',
        role: 'coordinator',
        phase: 'RUNNING',
        wake_mode: 'mentions',
        model: 'gemini-2.5-flash',
      },
      {
        name: 'case-1',
        role: 'worker',
        phase: 'RUNNING',
        paused_for_quota: true,
        stopped_reason: 'QUOTA_EXHAUSTED',
        wake_mode: 'mentions',
        model: 'gemini-2.5-flash',
      },
    ],
    messages: [],
    plan: { goal: 'Test', status: 'running', threads: [], tasks: [] },
    meta: {},
  };

  const ctrl = createSwarmUiController({ rootEl: root, doc, runtime });
  ctrl.setSnapshot(snap);

  const retryBtn = findButtonByText(root, 'Retry');
  assert.ok(retryBtn, 'Expected Retry button in quota banner');

  // Case A: rejected wakeMember -> danger error, ZERO fake green "Resumed" toast
  await retryBtn.dispatch('click');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].sid, 'sw-quota-ui');
  assert.equal(calls[0].name, 'case-1');
  assert.deepEqual(calls[0].opts, {
    clearQuota: true,
    trigger: 'user_retry',
    forceDirect: true,
  });
  const feedbackAfterFail = root.querySelector('.swarm-inline-feedback');
  assert.ok(feedbackAfterFail, 'Expected inline feedback element');
  assert.equal(feedbackAfterFail.hidden, false);
  assert.match(feedbackAfterFail.className, /is-danger/);
  assert.match(feedbackAfterFail.textContent, /Quota still exhausted upstream/);
  assert.equal(/Resumed \d+ rate-limited/i.test(feedbackAfterFail.textContent), false);

  // Case B: successful wakeMember -> ok feedback
  shouldFail = false;
  await retryBtn.dispatch('click');
  assert.equal(calls.length, 2);
  assert.match(feedbackAfterFail.className, /is-ok/);
  assert.match(feedbackAfterFail.textContent, /Resumed 1 rate-limited team member/);
});

test('v0.66.0 wakeEngine pauseDispatch freezes queued rings without dropping them; resumeDispatch delivers cleanly', async () => {
  const delivered = [];
  const state = {
    head_seq: 1,
    members: [
      { name: 'coordinator', role: 'coordinator', phase: 'RUNNING', wake_mode: 'mentions', last_read_seq: 0, wait_since: 0 },
      { name: 'case-1', role: 'worker', phase: 'RUNNING', wake_mode: 'mentions', last_read_seq: 0, wait_since: 0 },
    ],
    messages: [{ seq: 1, agent: 'coordinator', channel: 'main', kind: '', text: '@case-1 check docs' }],
    channelRegistry: { main: { name: 'main', archived: false, subscribers: ['*'] } },
    plan: { tasks: [] },
  };
  const wake = createWakeEngine({
    getState: () => state,
    mutateState: (fn) => fn(state),
    ringFunc: async (member, batch) => {
      delivered.push({ member, batch });
    },
    flushDelayMs: 5,
  });

  const pRes = wake.pauseDispatch();
  assert.equal(pRes.paused, true);
  assert.equal(wake.isDispatchPaused(), true);

  wake.wakeMember('case-1', { forceDirect: true, trigger: 'manual' });
  assert.equal(wake.getPendingCount('case-1'), 1);
  await wake.flushNow();
  assert.equal(delivered.length, 0, 'Paused dispatch must NOT deliver queued wake');
  assert.equal(wake.getPendingCount('case-1'), 1, 'Paused dispatch must NOT drop queued wake');

  const rRes = wake.resumeDispatch();
  assert.equal(rRes.paused, false);
  await wake.flushNow();
  assert.equal(delivered.length, 1, 'Resumed dispatch must deliver preserved wake');
  assert.equal(delivered[0].member, 'case-1');
  wake.dispose();
});

test('v0.66.0 pauseSwarm aborts active memberController cleanly as USER_PAUSED (not error) and resumeSwarm continues', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();
  const swarmStore = createSwarmStore({ inMemory: true });

  let fetchCallCount = 0;
  let capturedFirstSignal = null;
  let notifyFirstFetchStarted;
  const firstFetchStarted = new Promise((res) => { notifyFirstFetchStarted = res; });
  let releaseSecondFetch;
  const secondFetchDone = new Promise((res) => { releaseSecondFetch = res; });

  const mockFetch = async (_url, init) => {
    fetchCallCount += 1;
    if (fetchCallCount === 1) {
      capturedFirstSignal = init?.signal;
      notifyFirstFetchStarted();
      return await new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        }, { once: true });
      });
    }
    releaseSecondFetch();
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          model: 'gemini-2.5-flash',
          choices: [{ finish_reason: 'stop', message: { content: 'Done after resume.' } }],
        };
      },
    };
  };

  let createdSwarmId = null;
  const snapshots = [];
  const runtime = createSwarmRuntime({
    store: swarmStore,
    locks,
    fetchFn: mockFetch,
    doc,
    providerConfig: {
      presetId: 'google_gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.5-flash',
      isExternalCloud: true,
    },
    apiKey: 'test-key-v66',
    runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5, overallSwarmTimeoutMs: 5000 },
    onUpdate: (snap) => snapshots.push(snap),
  });

  const runPromise = runtime.startAuditSwarm({
    goal: 'Verify pauseSwarm aborts active fetch cleanly',
    adHocQuestions: [{
      id: 'ADHOC-pause-v66',
      product: 'datawedge',
      version: '14.0',
      question: 'How does Intent Output work?',
    }],
    explicitConsent: true,
    budget: { maxCases: 1, maxTotalLlmCalls: 16 },
    onSwarmCreated: (sid) => { createdSwarmId = sid; },
  });

  await firstFetchStarted;
  assert.ok(createdSwarmId, 'Expected createdSwarmId');

  const pauseRes = runtime.pauseSwarm(createdSwarmId);
  assert.equal(pauseRes.ok, true);
  assert.equal(pauseRes.data.paused, true);
  assert.equal(capturedFirstSignal?.aborted, true, 'pauseSwarm must abort active fetch signal');

  await new Promise((r) => setTimeout(r, 40));
  const pausedSnap = snapshots[snapshots.length - 1];
  assert.equal(pausedSnap?.anchor?.status, 'PAUSED');
  assert.equal(pausedSnap?.meta?.pausedByUser, true);
  assert.equal(
    (pausedSnap?.runtimeErrors || []).filter((e) => e.errorCode === 'LANE_EXCEPTION').length,
    0,
    'User pause abort must NOT record LANE_EXCEPTION runtime error'
  );
  const coordMember = pausedSnap?.members?.find((m) => m.name === 'coordinator');
  assert.equal(coordMember?.stopped_reason, 'USER_PAUSED');

  // Verify runtime.wakeMember refuses quota-paused members when clearQuota=false and clears when clearQuota=true
  await swarmStore.updateMember(createdSwarmId, 'monitor', (m) => ({
    ...m,
    paused_for_quota: true,
    stopped_reason: 'QUOTA_EXHAUSTED',
  }));
  const resumeRes = runtime.resumeSwarm(createdSwarmId);
  assert.equal(resumeRes.ok, true);
  assert.equal(resumeRes.data.paused, false);
  await Promise.race([secondFetchDone, new Promise((r) => setTimeout(r, 500))]);

  runtime.cancelSwarm(createdSwarmId);
  await runPromise.catch(() => {});
  runtime.dispose();
  swarmStore.close?.();

  // Verify wakeMember quota guard on persisted offline swarm store (no live swarmCtx)
  const offlineStore = createSwarmStore({ inMemory: true });
  const offlineSw = await offlineStore.createSwarm({
    swarmId: 'sw-quota-rt',
    title: 'Quota RT',
    goal: 'Quota RT check',
  });
  await offlineStore.putMember('sw-quota-rt', {
    name: 'case-1',
    role: 'worker',
    phase: 'RUNNING',
    paused_for_quota: true,
    stopped_reason: 'QUOTA_EXHAUSTED',
    wake_mode: 'mentions',
  });
  const offlineRt = createSwarmRuntime({
    store: offlineStore,
    locks: createMemoryLocks(),
    doc: createMinimalDomDocument(),
  });
  const denied = await offlineRt.wakeMember('sw-quota-rt', 'case-1', { clearQuota: false });
  assert.equal(denied.ok, false);
  assert.equal(denied.errorCode, 'QUOTA_PAUSE_ACTIVE');
  const cleared = await offlineRt.wakeMember('sw-quota-rt', 'case-1', { clearQuota: true, trigger: 'user_retry' });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.data.clearedQuota, true);
  const afterSnap = await offlineStore.getSnapshot('sw-quota-rt');
  assert.equal(afterSnap.members.find((m) => m.name === 'case-1')?.paused_for_quota, false);
  assert.equal(afterSnap.members.find((m) => m.name === 'case-1')?.stopped_reason, null);
  assert.ok(offlineSw.ok);
  offlineRt.dispose();
});

test('v0.66.0 Scale: maxCases=100, chunkCasesForWaves, scaled timeout, and client-side CSV/TXT URL extractor', async () => {
    const q100 = Array.from({ length: 100 }, (_, i) => ({
    id: `ADHOC-scale-${String(i + 1).padStart(3, '0')}`,
    product: 'datawedge',
    version: '14.0',
    title: `DataWedge 14.0 Intent Output Question ${i + 1}`,
    question: `In DataWedge 14.0, how does Intent Output deliver barcode action payload for case ${i + 1}?`,
  }));
  assert.equal(normalizeAdHocQuestions(q100).length, 100);
  assert.throws(() => normalizeAdHocQuestions([...q100, { product: 'datawedge', question: '101st' }]));

  const authors = await buildAdHocAuthorRecords(q100);
  const officialDoc = {
    digest: 'b'.repeat(64),
    url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/',
    product: 'datawedge',
    edition: '14.0',
    title: 'Intent Output',
    blocks: [
      { tag: 'H2', text: 'Intent Output', anchor: 'intentoutput' },
      { tag: 'P', text: 'Intent Output delivers scanned barcode action payloads via broadcast intent.' },
    ],
  };
  const built = await buildHarnessCaseBatch(
    authors,
    [],
    [officialDoc],
    { ready: [{ url: officialDoc.url, state: 'PATH_CONTENT_VERSION_AGREE' }], conflicts: [] },
    { productScope: ALLOWED_PRODUCTS, maxCases: 100 }
  );
  assert.equal(built.batch.length, 100);

  const waves = chunkCasesForWaves(Array.from({ length: 30 }, (_, i) => i), 12);
  assert.deepEqual(waves.map((w) => w.length), [12, 12, 6]);
  assert.ok(resolveScaledSwarmTimeoutMs({ maxCases: 60 }) > 900000);
  assert.equal(resolveScaledSwarmTimeoutMs({ maxCases: 60, explicitTimeoutMs: 12345 }), 12345);

  const csvInput = [
    'url,note',
    '"https://developer.zebra.com/content/example-one/",keep',
    'http://developer.zebra.com/content/example-one#frag,dedup',
    'https://developer.zebra.com/forum/12345,keep2',
    'https://techdocs.zebra.com/datawedge/14-0/guide/api/getconfig/#returnvalues,doc',
    'https://evil.example.com/phish,ignore',
  ].join('\n');
  const extracted = extractPublicZebraUrlsFromText(csvInput);
  assert.deepEqual(extracted.forumUrls, [
    'https://developer.zebra.com/content/example-one',
    'https://developer.zebra.com/forum/12345',
  ]);
  assert.deepEqual(extracted.officialUrls, [
    'https://techdocs.zebra.com/datawedge/14-0/guide/api/getconfig/',
  ]);
});

test('v0.66.0 Inline Edit-Before-Approve persists edits, preserves AI originals, and propagates to all exports', async () => {
  const baseCase = {
    id: 'F-edit-1',
    title: 'GetConfig return wording mismatch',
    product: 'datawedge',
    edition: '14.0',
    forum_url: 'https://developer.zebra.com/content/getconfig-sample',
    finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
    rootCauseKey: 'copy-pasted-return-mismatch',
    answerability: 'COMPLETE',
    hasExactEditionEvidence: true,
    evidenceMatchLevel: 'EXACT_EDITION',
    cautiousAnswer: 'Original AI forum reply text.',
    evidence: [
      {
        id: 'E1',
        url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getconfig/#returnvalues',
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sectionHeading: 'Return Values',
        facts: 'Returns a String of the name of the active DataWedge Profile.',
      },
    ],
    verifiedClaims: [
      {
        id: 'C1',
        text: 'Check GetConfig return values.',
        quotesValid: true,
        citations: [
          {
            valid: true,
            url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getconfig/#returnvalues',
            quote: 'Returns a String of the name of the active DataWedge Profile.',
          },
        ],
      },
    ],
    proposedRevisionDraft: {
      targetUrl: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getconfig/#returnvalues',
      sectionHeading: 'Return Values',
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile.',
      proposedWording: 'Original AI suggested TechDocs wording.',
      engineeringVerificationQuestion: 'Confirm Bundle extra key with engineering.',
    },
  };

  const edited = applyCaseWordingEditToDraft(baseCase, {
    proposedWording: 'Kathy edited TechDocs wording for clarity.',
    replyDraft: 'Kathy edited forum reply text.',
  });
  assert.equal(edited.proposedRevisionDraft.aiOriginalWording, 'Original AI suggested TechDocs wording.');
  assert.equal(getEffectiveProposedWording(edited.proposedRevisionDraft), 'Kathy edited TechDocs wording for clarity.');
  assert.equal(edited.aiOriginalDraft, 'Original AI forum reply text.');
  assert.equal(getEffectiveReplyText(edited), 'Kathy edited forum reply text.');

  const run = {
    schema: 'zebra-egm-harness-run/v1',
    runId: 'run-edit-v66',
    goal: 'Test inline wording edit propagation',
    createdAt: '2026-12-25T00:00:00Z',
    status: 'COMPLETED_PENDING_HUMAN_REVIEW',
    caseLedger: [edited],
    humanReviews: [],
    llmLedger: [],
    events: [],
    budget: { maxCases: 5, maxGateIterations: 1, maxModelCalls: 12, modelCallsUsed: 0 },
  };

  const csv = buildHarnessCsv(run);
  const md = buildHarnessMarkdownReport(run);
  const patch = buildConsolidatedPatchBundleMarkdown(run);
  const briefHtml = buildHarnessPrintExecutiveBriefHtml(run);
  const vm = buildExecutiveBriefViewModel(run);

  for (const [label, text] of [['CSV', csv], ['Markdown', md], ['PatchBundle', patch]]) {
    assert.ok(text.includes('Kathy edited TechDocs wording for clarity.'), `${label} missing edited doc wording`);
  }
  assert.match(csv, /kathy edited forum reply text\./i, 'CSV missing edited reply');
  assert.ok(md.includes('Kathy edited forum reply text.'), 'Markdown missing edited reply');
  assert.ok(briefHtml.includes('Kathy edited TechDocs wording for clarity.'), 'PDF Brief HTML missing edited wording');
  assert.equal(vm.caseRows[0].suggestedEdit, 'Kathy edited TechDocs wording for clarity.');
  assert.equal(vm.caseRows[0].plainTakeaway, 'Kathy edited forum reply text.');

  // Persist & revert through IndexedDB run store
  const idb = createMemoryIndexedDB();
  const store = await openHarnessRunStore(idb);
  try {
    await store.importRun(run);
    const reverted = await store.recordHumanWordingEdit('run-edit-v66', {
      caseId: 'F-edit-1',
      revertField: 'proposedWording',
    });
    assert.equal(
      getEffectiveProposedWording(reverted.caseLedger[0].proposedRevisionDraft),
      'Original AI suggested TechDocs wording.'
    );
    const revertedBoth = await store.recordHumanWordingEdit('run-edit-v66', {
      caseId: 'F-edit-1',
      revertField: 'replyDraft',
    });
    assert.equal(getEffectiveReplyText(revertedBoth.caseLedger[0]), 'Original AI forum reply text.');
  } finally {
    store.close();
  }
});

test('v0.66.0 Jargon scrub, stale label fix, alarms permission, popup live strip, and swarm.css micro-font polish', async () => {
  const scrubbed = formatSwarmDisplayText(
    'adjudicated cross-model verifier: same model strict cause category grouping Grounded Run Summary draft held for quote check documentation review candidate verdict endpoint Pass-1 Round-2 Zebra EMC NO_CHANGE',
    { raw: false }
  );
  for (const banned of [
    /\badjudicated\b/i,
    /cross-model verifier:\s*same model/i,
    /strict cause category grouping/i,
    /Grounded Run Summary/i,
    /draft held for quote check/i,
    /documentation review candidate/i,
    /\bverdict\b/i,
    /\bendpoint\b/i,
    /\bPass-1\b/i,
    /\bRound-2\b/i,
    /\bZebra EMC\b/i,
    /\bNO_CHANGE\b/,
  ]) {
    assert.equal(banned.test(scrubbed), false, `Scrubbed text leaked ${banned}: ${scrubbed}`);
  }
  assert.ok(scrubbed.includes('Already Clear'));

  const [html, popupHtml, manifestRaw, swarmCss, backgroundJs] = await Promise.all([
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'manifest.json'), 'utf8'),
    fs.readFile(path.join(extDir, 'swarm/swarm.css'), 'utf8'),
    fs.readFile(path.join(extDir, 'background.js'), 'utf8'),
  ]);
  const manifest = JSON.parse(manifestRaw);

  assert.equal(manifest.version, '0.66.0');
  assert.ok(manifest.permissions.includes('alarms'));
  assert.equal(manifest.permissions.includes('notifications'), false);
  assert.ok(backgroundJs.includes('chrome.alarms'));
  assert.ok(backgroundJs.includes('SWARM_STATUS_UPDATE'));

  assert.ok(html.includes('Preview 14-Case Team Audit'));
  assert.equal(html.includes('Preview 9-Case Team Audit'), false);
  assert.ok(html.includes('id="setup-onboarding-strip"'));
  assert.ok(html.includes('id="url-upload-dropzone"'));
  assert.ok(html.includes('id="launch-blocker-hint"'));
  assert.ok(html.includes('id="btn-run-connection-check"'));

  assert.ok(popupHtml.includes('id="popup-live-status"'));
  assert.ok(popupHtml.includes('id="popup-key-pill"'));
  assert.ok(popupHtml.includes('id="btn-popup-open-swarm"'));

  // Zero font-size rules below 0.75rem (12px) in swarm.css
  const sub75 = swarmCss.match(/font-size\s*:\s*0?\.(?:[0-6]\d*|7[0-4]\d*)rem\b/gi) || [];
  assert.equal(sub75.length, 0, `Expected 0 font-size rules < 0.75rem in swarm.css, got ${sub75.join(', ')}`);
  const sub80 = swarmCss.match(/font-size\s*:\s*0?\.[0-7]\d*rem\b/gi) || [];
  assert.ok(sub80.length <= 8, `Expected <= 8 font-size rules < 0.8rem in swarm.css, got ${sub80.length}`);
});
