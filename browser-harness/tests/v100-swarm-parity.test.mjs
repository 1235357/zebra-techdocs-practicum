// Deliverable 2 v1.0.0 acceptance tests: True 1:1 Swarm parity, competitor features & F-06/F-07/F-08 fixes.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  VIEW_SCHEMA,
  buildSwarmViewSummary,
  createSwarmStore,
  exportSwarmBundle,
  forkSwarmFromCheckpoint,
  importSwarmBundle,
} from '../extension/swarm/swarm-board.mjs';
import {
  MAX_FORK_TURNS,
  executeSwarmTool,
} from '../extension/swarm/swarm-tools.mjs';
import {
  captureOptionalTabScreenshot,
  createSwarmRuntime,
  resolveDispatchRoute,
} from '../extension/swarm/swarm-runtime.mjs';
import {
  buildExecutionGanttModel,
  buildMemberHelperTree,
  createSwarmUiController,
  formatSwarmDisplayText,
} from '../extension/swarm/swarm-ui.mjs';
import {
  buildExecutiveBriefViewModel,
  buildHarnessPrintExecutiveBriefHtml,
} from '../extension/harness-exporter.mjs';
import { buildKnowledgeUniverseGraph } from '../extension/universe-model.mjs';
import {
  buildRecordedSwarmRunRecord,
  cloneRecordedSwarmBundle,
} from '../extension/swarm/swarm-recorded-run.mjs';
import {
  MAX_URL_UPLOAD_BYTES,
  STUDIO_VERSION,
  readUrlUploadFileWithCap,
} from '../extension/console-ui.mjs';
import {
  createMemoryLocks,
  createMinimalDomDocument,
} from './test-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const harnessRoot = path.resolve(__dirname, '..');

function createInteractiveDom() {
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
      src: '',
      alt: '',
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
      style: { setProperty() {}, removeProperty() {} },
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
      insertBefore(node, ref) {
        if (!node) return node;
        if (node.parentNode) node.parentNode.removeChild?.(node);
        const idx = el.childNodes.indexOf(ref);
        if (idx >= 0) el.childNodes.splice(idx, 0, node);
        else el.childNodes.push(node);
        node.parentNode = el;
        return node;
      },
      replaceChild(next, prev) {
        const idx = el.childNodes.indexOf(prev);
        if (idx >= 0) {
          prev.parentNode = null;
          el.childNodes[idx] = next;
          next.parentNode = el;
        }
        return prev;
      },
      remove() {
        el.parentNode?.removeChild?.(el);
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
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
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
            else if (sel.startsWith('[') && sel.endsWith(']')) {
              const inner = sel.slice(1, -1);
              const eq = inner.indexOf('=');
              if (eq > 0) {
                const k = inner.slice(0, eq);
                const v = inner.slice(eq + 1).replace(/^["']|["']$/g, '');
                if (ch.attrs[k] === v) out.push(ch);
              } else if (inner in ch.attrs) out.push(ch);
            } else if (/^[a-z0-9-]+$/i.test(sel) && ch.tagName === sel.toUpperCase()) out.push(ch);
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
  return { doc, root: makeNode('div') };
}

function collectText(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.textContent;
  return [node.textContent || '', ...(node.childNodes || []).map(collectText)].join(' ');
}

test('v1.0.0 Gantt execution timeline computes lanes, wall time, bottleneck, and renders SVG detail card', () => {
  const emptyModel = buildExecutionGanttModel([]);
  assert.equal(emptyModel.spans.length, 0);
  assert.equal(emptyModel.totalWallMs, 0);
  assert.equal(emptyModel.bottleneckSpan, null);

  const spans = [
    { id: 's1', memberName: 'coordinator', role: 'coordinator', startedAtMs: 1000, endedAtMs: 2200, tokensUsed: 320, status: 'COMPLETED' },
    { id: 's2', member: 'case-1', role: 'worker', caseId: 'F-1', startMs: 2000, endMs: 6500, tokens: 1200, status: 'COMPLETED', model: 'gemini-2.5-flash' },
    { id: 's3', member: 'case-2', role: 'worker', caseId: 'F-2', startMs: 2100, endMs: 4100, tokens: 700, status: 'COMPLETED', model: 'gemini-2.5-flash' },
  ];
  const model = buildExecutionGanttModel(spans);
  assert.equal(model.totalWallMs, 5500);
  assert.equal(model.totalTokens, 2220);
  assert.equal(model.lanes.length, 3);
  assert.equal(model.bottleneckSpan?.id, 's2');
  assert.equal(model.bottleneckSpan?.isSlowest, true);

  const { doc, root } = createInteractiveDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot({
    swarm_id: 'sw-gantt-v1',
    title: 'Gantt Check',
    anchor: { swarm_id: 'sw-gantt-v1', status: 'COMPLETED' },
    read_only: true,
    head_seq: 1,
    members: [{ name: 'coordinator', role: 'coordinator', phase: 'RUNNING' }],
    messages: [{ seq: 1, agent: 'coordinator', channel: 'main', text: 'Done.' }],
    plan: { goal: 'Check Gantt', tasks: [], threads: [] },
    meta: { executionSpans: spans },
  });

  const ganttEl = root.querySelector('#swarm-execution-gantt');
  assert.ok(ganttEl, 'Expected #swarm-execution-gantt on Overview');
  const bars = ganttEl.querySelectorAll('.swarm-gantt-bar');
  assert.equal(bars.length, 3);
  const bottleneckBars = ganttEl.querySelectorAll('.is-bottleneck');
  assert.equal(bottleneckBars.length, 1);
  assert.equal(bottleneckBars[0].getAttribute('data-span-id'), 's2');
  const detail = ganttEl.querySelector('#swarm-gantt-detail');
  assert.match(collectText(detail), /case-1.*Slowest step/s);
  assert.equal(ganttEl.querySelectorAll('[style]').length, 0, 'Zero inline style attributes in Gantt');

  // Graceful empty state
  ctrl.setSnapshot({
    swarm_id: 'sw-gantt-empty',
    title: 'Empty Spans',
    anchor: { swarm_id: 'sw-gantt-empty', status: 'COMPLETED' },
    head_seq: 1,
    members: [{ name: 'coordinator', role: 'coordinator', phase: 'RUNNING', wake_mode: 'mentions' }],
    messages: [{ seq: 1, agent: 'coordinator', channel: 'main', text: 'Done.' }],
    meta: { executionSpans: [] },
  });
  assert.match(collectText(root.querySelector('#swarm-execution-gantt')), /No per-call timing spans/i);
});

test('v1.0.0 Channel Manager UI CRUD + #cases/#verify blind guardrails', async () => {
  const store = createSwarmStore({ inMemory: true });
  await store.createSwarm({ swarmId: 'sw-ch-v1', title: 'Channels Test', goal: 'Channel test' });
  await store.putMember('sw-ch-v1', { name: 'coordinator', role: 'coordinator', phase: 'RUNNING', channels: ['*'] });
  await store.putMember('sw-ch-v1', { name: 'case-1', role: 'worker', phase: 'RUNNING', channels: ['main', 'cases'] });
  await store.putMember('sw-ch-v1', { name: 'verifier-1', role: 'verifier', phase: 'RUNNING', channels: ['main', 'verify'] });
  await store.setMeta('sw-ch-v1', 'channelRegistry', {
    cases: { name: 'cases', topic: 'Case audits', archived: false, members: ['case-1'] },
    verify: { name: 'verify', topic: 'Blind verify', archived: false, members: ['verifier-1'] },
  });

  // Create custom channel, list, subscribe, unsubscribe, archive
  const cRes = await executeSwarmTool(
    { store, swarmId: 'sw-ch-v1', caller: 'coordinator' },
    'swarm',
    { action: 'channel', op: 'create', channel: 'triage', topic: 'Manager triage notes' }
  );
  assert.equal(cRes.ok, true);

  const listRes = await executeSwarmTool(
    { store, swarmId: 'sw-ch-v1', caller: 'coordinator' },
    'swarm',
    { action: 'channel', op: 'list' }
  );
  assert.equal(listRes.ok, true);
  assert.ok(listRes.data.channels.some((c) => c.name === 'triage' && c.topic === 'Manager triage notes'));

  // Blind guardrail: verifier-1 MUST be refused subscription to #cases
  const forbiddenSub = await executeSwarmTool(
    { store, swarmId: 'sw-ch-v1', caller: 'coordinator' },
    'swarm',
    { action: 'channel', op: 'subscribe', channel: 'cases', member: 'verifier-1' }
  );
  assert.equal(forbiddenSub.ok, false);
  assert.equal(forbiddenSub.errorCode, 'CHANNEL_SUBSCRIPTION_FORBIDDEN');

  // Cannot archive #main
  const archMain = await executeSwarmTool(
    { store, swarmId: 'sw-ch-v1', caller: 'coordinator' },
    'swarm',
    { action: 'channel', op: 'archive', channel: 'main' }
  );
  assert.equal(archMain.ok, false);

  // Valid subscribe -> unsubscribe -> archive on #triage
  const sub = await executeSwarmTool(
    { store, swarmId: 'sw-ch-v1', caller: 'coordinator' },
    'swarm',
    { action: 'channel', op: 'subscribe', channel: 'triage', member: 'case-1' }
  );
  assert.equal(sub.ok, true);
  const unsub = await executeSwarmTool(
    { store, swarmId: 'sw-ch-v1', caller: 'coordinator' },
    'swarm',
    { action: 'channel', op: 'unsubscribe', channel: 'triage', member: 'case-1' }
  );
  assert.equal(unsub.ok, true);
  const arch = await executeSwarmTool(
    { store, swarmId: 'sw-ch-v1', caller: 'coordinator' },
    'swarm',
    { action: 'channel', op: 'archive', channel: 'triage' }
  );
  assert.equal(arch.ok, true);

  // UI Channel Manager drawer opens and renders channels
  const { doc, root } = createInteractiveDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc, store });
  ctrl.setSnapshot(await store.getSnapshot('sw-ch-v1'));
  ctrl.selectSubTab('board');
  const chBtn = root.querySelector('#swarm-btn-channels-manager');
  assert.ok(chBtn, 'Expected Channels toggle button in Board toolbar');
  await chBtn.dispatch('click');
  const drawer = root.querySelector('#swarm-channel-manager-drawer');
  assert.equal(drawer.hidden, false);
  const txt = collectText(drawer);
  assert.match(txt, /#triage/);
  assert.match(txt, /Archived/);
  assert.match(txt, /Independent review/);
});

test('v1.0.0 Add Worker, VERIFIER_BULK_SPAWN_FORBIDDEN, Helper Tree, Bulk Model Switch & Watchdog toggle', async () => {
  const tree = buildMemberHelperTree([
    { name: 'case-1', role: 'worker', added_by: 'coordinator' },
    { name: 'helper-a', role: 'worker', added_by: 'case-1' },
    { name: 'helper-b', role: 'worker', added_by: 'helper-a' },
    { name: 'case-2', role: 'worker', added_by: 'coordinator' },
  ]);
  assert.deepEqual(
    tree.map((x) => [x.member.name, x.depth, x.parentName]),
    [
      ['case-1', 0, ''],
      ['helper-a', 1, 'case-1'],
      ['helper-b', 2, 'helper-a'],
      ['case-2', 0, ''],
    ]
  );

  // Cycle safety
  const cyclic = buildMemberHelperTree([
    { name: 'a', added_by: 'b' },
    { name: 'b', added_by: 'a' },
  ]);
  assert.equal(cyclic.length, 2);

  const store = createSwarmStore({ inMemory: true });
  await store.createSwarm({ swarmId: 'sw-ctl-v1', title: 'Initial Title', goal: 'Test controls' });
  await store.putMember('sw-ctl-v1', {
    name: 'coordinator',
    role: 'coordinator',
    phase: 'RUNNING',
    model: 'gemini-2.5-flash',
    provider_preset: 'google_gemini',
    base_url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    channels: ['*'],
  });
  await store.putMember('sw-ctl-v1', {
    name: 'monitor',
    role: 'monitor',
    phase: 'RUNNING',
    wake_mode: 'mentions',
    model: 'deterministic-watchdog',
    channels: ['*'],
  });

  const rt = createSwarmRuntime({
    store,
    locks: createMemoryLocks(),
    doc: createMinimalDomDocument(),
    providerConfig: {
      presetId: 'google_gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.5-flash',
      isExternalCloud: true,
    },
    apiKey: 'secret-gemini-key',
  });

  const renameRes = await rt.renameSwarm('sw-ctl-v1', 'Renamed Team Run');
  assert.equal(renameRes.ok, true);
  assert.equal((await store.getSnapshot('sw-ctl-v1')).title, 'Renamed Team Run');

  // Bulk verifier spawn remains strictly forbidden
  const badVer = await rt.addWorkers('sw-ctl-v1', {
    name: 'verifier',
    role: 'verifier',
    brief: 'Bulk verifier should fail',
    n: 2,
  });
  assert.equal(badVer.ok, false);
  assert.equal(badVer.errorCode, 'VERIFIER_BULK_SPAWN_FORBIDDEN');

  // Sharded pool spawn succeeds
  const poolRes = await rt.addWorkers('sw-ctl-v1', {
    name: 'analyst',
    role: 'worker',
    brief: 'Analyze shard',
    tasks: ['Shard A', 'Shard B'],
  });
  assert.equal(poolRes.ok, true);
  assert.deepEqual(poolRes.data.added, ['analyst-1', 'analyst-2']);

  // Bulk model switch across origin WITHOUT replacement key is strictly refused
  const crossOrigin = await rt.switchMemberModel({
    swarmId: 'sw-ctl-v1',
    name: 'all',
    model: 'gpt-4.1-mini',
    providerPreset: 'openai_api',
    baseUrl: 'https://api.openai.com/v1',
  });
  assert.equal(crossOrigin.ok, false);
  assert.equal(crossOrigin.errorCode, 'CROSS_ORIGIN_KEY_REFUSED');

  // Same-origin bulk switch succeeds
  const sameOrigin = await rt.switchMemberModel({
    swarmId: 'sw-ctl-v1',
    name: 'analyst',
    model: 'gemini-2.5-pro',
    providerPreset: 'google_gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  });
  assert.equal(sameOrigin.ok, true);
  assert.deepEqual(sameOrigin.data.updated.sort(), ['analyst-1', 'analyst-2']);

  // UI Members tab keeps Watchdog toggle visible even in Simple View
  const { doc, root } = createInteractiveDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc, store, runtime: rt });
  ctrl.setSnapshot(await store.getSnapshot('sw-ctl-v1'));
  ctrl.selectSubTab('members');
  const wdBtn = root.querySelector('#swarm-members-toggle-watchdog');
  assert.ok(wdBtn, 'Expected Watchdog toggle button in Members tab');
  assert.equal(wdBtn.hidden, false, 'Show Watchdog (@monitor) toggle must remain visible in Simple View');
  assert.match(wdBtn.textContent, /Show Health Check/);
  await wdBtn.dispatch('click');
  assert.match(wdBtn.textContent, /Hide Health Check/);
  assert.ok(root.querySelector('[data-member="monitor"]'), 'Expected @monitor visible after toggling on');

  rt.dispose();
});

test('v1.0.0 MAX_FORK_TURNS=24, checkpoint fork isolation, origin badge & Pass-1 blind verifier ban', async () => {
  assert.equal(MAX_FORK_TURNS, 24);

  const store = createSwarmStore({ inMemory: true });
  await store.createSwarm({ swarmId: 'sw-fork-src', title: 'Original Audit', goal: 'Fork test' });
  await store.putMember('sw-fork-src', { name: 'coordinator', role: 'coordinator', phase: 'RUNNING', channels: ['*'] });
  await store.putMember('sw-fork-src', { name: 'case-1', role: 'worker', phase: 'RUNNING', channels: ['main', 'cases'] });
  for (let i = 1; i <= 30; i += 1) {
    await store.appendTranscriptTurn('sw-fork-src', 'case-1', { role: 'user', content: `Turn ${i}` });
  }
  const addUserFork = await executeSwarmTool(
    { store, swarmId: 'sw-fork-src', caller: 'coordinator', isExplicitUserFork: true },
    'swarm',
    { action: 'add', name: 'case-fork', role: 'worker', brief: 'Forked case', fork: 'case-1', userFork: true }
  );
  assert.equal(addUserFork.ok, true);
  assert.equal((await store.getTranscript('sw-fork-src', 'case-fork')).length, 24);

  // Worker/non-explicit fork stays capped at 6
  const addWorkerFork = await executeSwarmTool(
    { store, swarmId: 'sw-fork-src', caller: 'coordinator' },
    'swarm',
    { action: 'add', name: 'case-short', role: 'worker', brief: 'Default fork', fork: 'case-1' }
  );
  assert.equal(addWorkerFork.ok, true);
  assert.equal((await store.getTranscript('sw-fork-src', 'case-short')).length, 6);

  // Active Pass-1 blind verifier checkpoint fork is banned
  const activeSnap = {
    swarm_id: 'sw-blind-active',
    title: 'Blind Active',
    anchor: { swarm_id: 'sw-blind-active', status: 'RUNNING' },
    head_seq: 3,
    members: [
      { name: 'coordinator', role: 'coordinator', phase: 'RUNNING' },
      { name: 'verifier-1', role: 'verifier', phase: 'RUNNING' },
    ],
    messages: [
      { seq: 1, agent: 'coordinator', channel: 'main', text: 'Started' },
      { seq: 2, agent: 'case-1', channel: 'cases', text: 'Finding' },
      { seq: 3, agent: 'verifier-1', channel: 'verify', text: 'Checking...' },
    ],
  };
  const blockedFork = forkSwarmFromCheckpoint(activeSnap, 2);
  assert.equal(blockedFork.ok, false);
  assert.equal(blockedFork.errorCode, 'FORK_BANNED_ON_VERIFIER');

  // Completed snapshot forks cleanly into an isolated new session up to #seq
  const doneSnap = {
    ...activeSnap,
    anchor: { swarm_id: 'sw-blind-active', status: 'COMPLETED' },
    read_only: true,
  };
  const forked = forkSwarmFromCheckpoint(doneSnap, 2);
  assert.equal(forked.ok, true);
  assert.notEqual(forked.data.swarmId, 'sw-blind-active');
  assert.equal(forked.data.snapshot.messages.length, 2);
  assert.equal(forked.data.snapshot.head_seq, 2);
  assert.equal(forked.data.snapshot.meta.forkedFrom.seq, 2);
  assert.equal(doneSnap.messages.length, 3, 'Original snapshot must remain unmutated');

  // UI renders Forked from #2 origin badge
  const { doc, root } = createInteractiveDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot(forked.data.snapshot);
  const badge = root.querySelector('#swarm-fork-origin-badge');
  assert.ok(badge);
  assert.equal(badge.hidden, false);
  assert.equal(badge.textContent, 'Forked from #2');
});

test('v1.0.0 view.json 5-file bundle export/import roundtrip & legacy 4-file compatibility', async () => {
  const snap = {
    swarm_id: 'sw-view-v1',
    title: 'Quarterly TechDocs Audit',
    goal: 'Check 2 guides',
    anchor: { swarm_id: 'sw-view-v1', status: 'completed', version: 1, backend: 'local', created_at: '2026-12-25 10:00:00' },
    read_only: false,
    head_seq: 1,
    members: [{ name: 'coordinator', role: 'coordinator', phase: 'RUNNING', api_key: 'SHOULD_STRIP' }],
    messages: [{ seq: 1, agent: 'coordinator', channel: 'main', text: 'Complete.' }],
    plan: { goal: 'Check 2 guides', tasks: [], threads: [] },
    meta: {
      isCrossModel: false,
      executionSpans: [
        { id: 'sp1', memberName: 'case-1', role: 'worker', startedAtMs: 0, endedAtMs: 2500, tokensUsed: 400, status: 'COMPLETED' },
      ],
      evidenceSnapshots: [
        { id: 'sn1', kind: 'evidence_diff', title: 'GetConfig', captureProvenance: 'EVIDENCE_CARD_PREVIEW' },
      ],
    },
  };

  const view = buildSwarmViewSummary(snap);
  assert.equal(view.schema, VIEW_SCHEMA);
  assert.equal(view.timeline_summary.slowest_member, 'case-1');
  assert.equal(view.timeline_summary.totalTokens, 400);
  assert.ok(view.limitations.some((l) => /same AI model/i.test(l)));

  const bundle = exportSwarmBundle(snap);
  assert.deepEqual(Object.keys(bundle.files).sort(), [
    'board.jsonl',
    'members.json',
    'plan.json',
    'swarm.json',
    'view.json',
  ]);
  assert.equal(bundle.files['view.json'].includes('SHOULD_STRIP'), false);
  const parsedView = JSON.parse(bundle.files['view.json']);
  assert.equal(parsedView.schema, 'zebra-swarm-view-v1');

  // 5-file import preserves viewSummary
  const s5 = createSwarmStore({ inMemory: true });
  const r5 = await importSwarmBundle(bundle, { store: s5 });
  assert.equal(r5.ok, true);
  assert.equal((await s5.getSnapshot('sw-view-v1')).meta?.viewSummary?.schema, 'zebra-swarm-view-v1');

  // Legacy 4-file import (no view.json) still succeeds cleanly
  const legacy4 = { ...bundle.files };
  delete legacy4['view.json'];
  const s4 = createSwarmStore({ inMemory: true });
  const r4 = await importSwarmBundle({ files: legacy4 }, { store: s4 });
  assert.equal(r4.ok, true);

  // Overview renders Narrator Brief card
  const { doc, root } = createInteractiveDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot(await s5.getSnapshot('sw-view-v1'));
  const nar = root.querySelector('#swarm-narrator-brief-card');
  assert.ok(nar, 'Expected Narrator Brief card on Swarm Overview');
  assert.match(collectText(nar), /Quarterly TechDocs Audit/);
});

test('v1.0.0 optional Screenshot hook provenance & generic dispatchRing routing', async () => {
  const unavailable = await captureOptionalTabScreenshot({ tabsApi: null });
  assert.equal(unavailable.ok, false);
  assert.equal(unavailable.provenance, 'EVIDENCE_CARD_PREVIEW');
  assert.equal(unavailable.label, 'Evidence Card Preview');

  const validJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const okCap = await captureOptionalTabScreenshot({
    tabsApi: { captureVisibleTab: async () => validJpeg },
  });
  assert.equal(okCap.ok, true);
  assert.equal(okCap.provenance, 'LIVE_TAB_CAPTURE');
  assert.equal(okCap.label, 'Live Tab Capture');

  const badCap = await captureOptionalTabScreenshot({
    tabsApi: { captureVisibleTab: async () => 'https://evil.example.com/fake.png' },
  });
  assert.equal(badCap.ok, false);
  assert.equal(badCap.provenance, 'EVIDENCE_CARD_PREVIEW');

  // Generic vs zebra_audit routing
  assert.equal(resolveDispatchRoute({ workflowMode: 'zebra_audit', memberName: 'scout', role: 'scout' }), 'scout');
  assert.equal(resolveDispatchRoute({ workflowMode: 'zebra_audit', memberName: 'docs', role: 'docs' }), 'docs');
  assert.equal(resolveDispatchRoute({ workflowMode: 'generic', memberName: 'scout', role: 'scout' }), 'generic_worker');
  assert.equal(resolveDispatchRoute({ workflowMode: 'generic', memberName: 'writer', role: 'writer' }), 'generic_worker');
  assert.equal(resolveDispatchRoute({ workflowMode: 'generic', memberName: 'coordinator', role: 'coordinator' }), 'generic_coordinator');
  assert.equal(resolveDispatchRoute({ workflowMode: 'generic', memberName: 'case-1', isDm: true }), 'dm');
});

test('v1.0.0 F-06 prose scrub, F-07 failed Pause/Resume/Cancel feedback & F-08 2 MB upload cap + dual SHA256SUMS', async () => {
  // F-06: Simple View scrubs remaining historical protocol tokens while raw stays untouched
  const dirty = '[review-done case] on DOC-0b5d0b-0 linter HIGH template-lineage spread HTTP 200 edition-bound see #42';
  const clean = formatSwarmDisplayText(dirty, { raw: false });
  assert.equal(/\[review-done/i.test(clean), false, clean);
  assert.equal(/DOC-0b5d0b-0/.test(clean), false, clean);
  assert.equal(/linter HIGH/i.test(clean), false, clean);
  assert.equal(/template-lineage spread/i.test(clean), false, clean);
  assert.equal(/HTTP 200 edition-bound/i.test(clean), false, clean);
  assert.equal(/#42/.test(clean), false, clean);
  assert.equal(formatSwarmDisplayText(dirty, { raw: true }), dirty);

  // F-07: Pause / Resume / Cancel check res?.ok before showing green feedback
  const { doc, root } = createInteractiveDom();
  const runtime = {
    pauseSwarm: () => ({ ok: false, errorCode: 'PAUSE_FAILED', error: 'Pause refused by runtime.' }),
    resumeSwarm: () => ({ ok: false, errorCode: 'RESUME_FAILED', error: 'Resume refused by runtime.' }),
    cancelSwarm: () => ({ ok: false, errorCode: 'CANCEL_FAILED', error: 'Cancel refused by runtime.' }),
  };
  const ctrl = createSwarmUiController({ rootEl: root, doc, runtime });
  ctrl.setSnapshot({
    swarm_id: 'sw-f07',
    title: 'F07 Test',
    anchor: { swarm_id: 'sw-f07', status: 'RUNNING' },
    read_only: false,
    head_seq: 1,
    members: [{ name: 'coordinator', role: 'coordinator', phase: 'RUNNING' }],
    messages: [],
    meta: {},
  });
  await root.querySelector('#swarm-btn-pause-swarm').dispatch('click');
  const fb = root.querySelector('#swarm-inline-feedback');
  assert.match(fb.className, /is-danger/);
  assert.match(fb.textContent, /Pause refused/);

  await root.querySelector('#swarm-btn-resume-swarm').dispatch('click');
  assert.match(fb.className, /is-danger/);
  assert.match(fb.textContent, /Resume refused/);

  await root.querySelector('#swarm-btn-cancel-swarm').dispatch('click');
  assert.match(fb.className, /is-danger/);
  assert.match(fb.textContent, /Cancel refused/);

  // F-08: 2 MB upload cap rejects oversized file BEFORE calling .text()
  assert.equal(MAX_URL_UPLOAD_BYTES, 2 * 1024 * 1024);
  let textCalled = false;
  const tooBig = await readUrlUploadFileWithCap({
    size: MAX_URL_UPLOAD_BYTES + 1,
    text: async () => {
      textCalled = true;
      return 'https://developer.zebra.com/content/a';
    },
  });
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.errorCode, 'FILE_TOO_LARGE');
  assert.equal(textCalled, false);

  const okFile = await readUrlUploadFileWithCap({
    size: 40,
    text: async () => 'https://developer.zebra.com/content/ok\n',
  });
  assert.equal(okFile.ok, true);

  // Version check & dual-entry SHA256SUMS check
  assert.equal(STUDIO_VERSION, '1.1.0');
  const sums = await fs.readFile(path.join(harnessRoot, 'cws-release', 'SHA256SUMS'), 'utf8');
  const lines = sums.trim().split(/\r?\n/).filter(Boolean);
  assert.equal(lines.length, 2, `Expected 2 SHA256SUMS entries (CWS + Firefox), got: ${lines.join(' | ')}`);
  assert.ok(lines.some((l) => l.endsWith('techdocs-research-harness-v1.1.0-cws.zip')));
  assert.ok(lines.some((l) => l.endsWith('techdocs-research-harness-v1.1.0-firefox.zip')));
});

test('v1.0.0 ad-hoc role="worker" without case-N slice routes to generic_worker and does not stall', async () => {
  // Route checks: case-N stays case_worker; ad-hoc workers route to generic_worker
  assert.equal(resolveDispatchRoute({ workflowMode: 'zebra_audit', memberName: 'case-1', role: 'worker' }), 'case_worker');
  assert.equal(resolveDispatchRoute({ workflowMode: 'zebra_audit', memberName: 'case-20', role: 'worker' }), 'case_worker');
  assert.equal(resolveDispatchRoute({ workflowMode: 'zebra_audit', memberName: 'review-v1', role: 'worker' }), 'generic_worker');
  assert.equal(resolveDispatchRoute({ workflowMode: 'zebra_audit', memberName: 'review-enumscan', role: 'worker' }), 'generic_worker');
  assert.equal(resolveDispatchRoute({ workflowMode: 'zebra_audit', memberName: 'helper-a', role: 'worker' }), 'generic_worker');

  // End-to-end runtime check: @coordinator spawns review-enumscan (role:'worker', no case-N slice)
  // in zebra_audit mode; helper executes LLM turn, posts @coordinator analysis, and coordinator closes.
  const store = createSwarmStore({ inMemory: true });
  const helperPrompts = [];
  let helperSpawned = false;
  let helperPostedSeenByCoord = false;
  let activeId = '';

  const toolResp = (model, calls) =>
    new Response(
      JSON.stringify({
        model,
        choices: [
          {
            finish_reason: 'tool_calls',
            message: {
              content: null,
              tool_calls: calls.map((c, i) => ({
                id: `tc_${i}_${Math.random().toString(36).slice(2, 6)}`,
                type: 'function',
                function: { name: c.name, arguments: JSON.stringify(c.args || {}) },
              })),
            },
          },
        ],
      }),
      { status: 200 }
    );

  const rt = createSwarmRuntime({
    store,
    locks: createMemoryLocks(),
    doc: createMinimalDomDocument(),
    providerConfig: {
      presetId: 'openai_api',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4.1-mini',
    },
    apiKey: 'sk-adhoc-helper-test',
    runtimeOptions: {
      monitorIntervalMs: 60000,
      flushDelayMs: 5,
      overallSwarmTimeoutMs: 15000,
    },
    fetchFn: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const sys = String(body.messages?.[0]?.content || '');
      const lastMsg = body.messages?.[body.messages.length - 1];

      if (sys.includes('You are @review-enumscan')) {
        helperPrompts.push(sys);
        if (lastMsg?.role === 'tool') {
          return toolResp(body.model, [
            { name: 'swarm_wait', args: { since: 0, mentions_only: true } },
          ]);
        }
        return toolResp(body.model, [
          {
            name: 'post_message',
            args: {
              channel: 'main',
              text: '@coordinator Ad-hoc enumscan review complete: prose says String array while sample reads ArrayList<Bundle>.',
            },
          },
        ]);
      }

      if (sys.includes('You are @coordinator')) {
        const joinedMsgs = body.messages.map((m) => String(m.content || '')).join('\n');
        if (joinedMsgs.includes('Ad-hoc enumscan review complete')) {
          helperPostedSeenByCoord = true;
          return toolResp(body.model, [
            { name: 'post_message', args: { channel: 'main', text: '[done] Ad-hoc helper review integrated.' } },
          ]);
        }
        if (lastMsg?.role === 'tool') {
          return toolResp(body.model, [
            { name: 'swarm_wait', args: { since: 0, mentions_only: true } },
          ]);
        }
        if (!helperSpawned) {
          helperSpawned = true;
          return toolResp(body.model, [
            {
              name: 'swarm',
              args: {
                action: 'add',
                name: 'review-enumscan',
                role: 'worker',
                channels: ['main'],
                brief: 'Review enumerate scanners return type mismatch and report back to @coordinator.',
              },
            },
          ]);
        }
        return toolResp(body.model, [
          { name: 'read_board', args: { since: 0, limit: 20 } },
        ]);
      }

      return new Response(
        JSON.stringify({ model: body.model, choices: [{ finish_reason: 'stop', message: { content: 'ok' } }] }),
        { status: 200 }
      );
    },
  });

  try {
    const res = await rt.startAuditSwarm({
      title: 'Ad-hoc Worker Dispatch Test',
      goal: 'Verify review-enumscan runs generic worker loop and wakes coordinator',
      explicitConsent: true,
      autoScoutTechDocs: false,
      forumUrls: [],
      onSwarmCreated: (id) => { activeId = id; },
    });
    assert.equal(res.ok, true, res.error);
    assert.equal(helperPrompts.length > 0, true, 'Expected @review-enumscan LLM turn to run instead of silently parking');
    assert.equal(helperPostedSeenByCoord, true, 'Expected @coordinator to wake and see @review-enumscan post');
    const snap = await store.getSnapshot(activeId);
    const helperPosts = snap.messages.filter((m) => m.agent === 'review-enumscan');
    assert.equal(helperPosts.length >= 1, true, 'Expected >=1 board post from @review-enumscan');
    assert.match(helperPosts[0].text, /Ad-hoc enumscan review complete/);
  } finally {
    rt.dispose();
  }
});

test('v1.0.0 Goldfish regressions: F-100-01 lineage badge, F-100-02 PDF diff dedup, F-100-03 split timed_out, F-100-05/06', async () => {
  const run = buildRecordedSwarmRunRecord();
  const bundle = cloneRecordedSwarmBundle();

  // F-100-01: template-lineage card badge checks patternKind (not only patternScope)
  const consoleSrc = await fs.readFile(path.join(harnessRoot, 'extension', 'console-ui.mjs'), 'utf8');
  assert.match(consoleSrc, /\(p\.patternKind \|\| p\.patternScope\) === 'TEMPLATE_LINEAGE_SPREAD'/);
  assert.match(consoleSrc, /Shared Template · 1 Guide Page/);
  assert.match(consoleSrc, /trigger\.textContent === 'Collapse Section'/);

  // F-100-02: PDF editorial HTML report deduplicates top-5 BLOCKING diffs by (targetUrl, sectionHeading)
  const html = buildHarnessPrintExecutiveBriefHtml(run);
  const diffTitles = [...html.matchAll(/<div class="diff-head">\s*<strong>([^<]+)<\/strong>/g)].map((m) => m[1].trim());
  assert.equal(diffTitles.length, 5, `Expected 5 distinct top diffs, got ${diffTitles.length}: ${diffTitles.join(' | ')}`);
  assert.equal(new Set(diffTitles).size, 5, `Duplicate diffs found on PDF p2: ${diffTitles.join(' | ')}`);

  // F-100-03: view.json + buildSwarmViewSummary + Narrator Brief split 3 need device info + 2 timed out
  const recordedView = JSON.parse(bundle.files['view.json']);
  assert.equal(recordedView.outcome_counts.needs_info, 3);
  assert.equal(recordedView.outcome_counts.timed_out, 2);
  assert.match(recordedView.headline, /3 need device info, 2 timed out/);
  assert.equal(/5 need info/i.test(recordedView.headline), false);

  const computedView = buildSwarmViewSummary({ swarm_id: 'sw-f100-03', title: 'Audit', read_only: true }, run);
  assert.equal(computedView.outcome_counts.needs_info, 3);
  assert.equal(computedView.outcome_counts.timed_out, 2);
  assert.match(computedView.headline, /3 need device info, 2 timed out/);

  const { doc, root } = createInteractiveDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot({
    swarm_id: 'sw-f100-03-ui',
    title: 'Audit',
    anchor: { swarm_id: 'sw-f100-03-ui', status: 'COMPLETED' },
    read_only: true,
    head_seq: 1,
    members: [{ name: 'coordinator', role: 'coordinator', phase: 'RUNNING' }],
    messages: [{ seq: 1, agent: 'coordinator', channel: 'main', text: 'Done.' }],
    meta: { viewSummary: recordedView },
  });
  const narText = collectText(root.querySelector('#swarm-narrator-brief-card'));
  assert.match(narText, /3 need device info/);
  assert.match(narText, /2 timed out/);
  assert.equal(/5 need info/i.test(narText), false);

  // F-100-05: honest rule separation in Executive Brief takeaway
  const vm = buildExecutiveBriefViewModel(run);
  const rulesTk = vm.takeaways.find((t) => t.id === 'rules');
  assert.ok(rulesTk);
  assert.match(rulesTk.detail, /3 cross-case patterns \+ 2 shared-template groups/);
  assert.equal(/5 recurring writing rules across products/i.test(rulesTk.detail), false);

  // F-100-06: zero duplicate Knowledge Map short labels across 20-case run
  const graph = buildKnowledgeUniverseGraph(run);
  const qLabels = graph.nodes.filter((n) => n.kind === 'question').map((n) => n.shortLabel);
  assert.equal(qLabels.length, 20);
  assert.equal(new Set(qLabels).size, 20, `Duplicate question labels: ${qLabels.join(', ')}`);
  assert.equal(qLabels.some((l) => /GetScanStat|Nuget/.test(l)), false, 'No GetScanStat or Nuget casing typos');
});

test('v1.0.0 Client-UX polish: Simple View scrubs Wave/Budget/ADHOC/EXACT_EDITION protocol dumps, filters #review from Conversation, and Gantt resize keeps zero inline styles', () => {
  const sampleRaw = '[done] Wave B1 complete — 3/3 cases reviewed Suggested Doc Fix after blind verification + paired #review debates; writer drafts posted; ADHOC-DW15-GETCONFIG (cause category version-edition-mismatch, target section null, edition "Reported datawedge 15.0"). PARTIAL answerability against EXACT_EDITION. [done] Budget: 134/360 LLM calls.';
  const plain = formatSwarmDisplayText(sampleRaw, { raw: false });
  assert.equal(/\[done\]|Wave\s+B1|target\s+section\s+null|ADHOC-DW15|Budget:\s*134\/360|EXACT_EDITION|version-edition-mismatch|PARTIAL\s+answerability/.test(plain), false, `Leaked protocol token: ${plain}`);
  assert.match(plain, /Batch complete/);
  assert.match(plain, /exact edition/);
  assert.equal(formatSwarmDisplayText(sampleRaw, { raw: true }), sampleRaw, 'Developer raw mode stays verbatim');

  const { doc, root } = createInteractiveDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot({
    swarm_id: 'sw-gantt-resize',
    title: 'Audit',
    anchor: { swarm_id: 'sw-gantt-resize', status: 'COMPLETED' },
    read_only: true,
    head_seq: 2,
    members: [{ name: 'coordinator', role: 'coordinator', phase: 'RUNNING' }],
    messages: [
      { seq: 1, agent: 'coordinator', channel: 'main', text: 'Done.' },
      { seq: 2, agent: 'coordinator', channel: 'review', text: 'Internal shard review prompt should not appear in Simple View conversation.' },
    ],
    meta: {
      executionSpans: [
        { id: 'sp-1', memberName: 'coordinator', role: 'coordinator', startMs: 1000, endMs: 2500, tokens: 500, status: 'COMPLETED' },
      ],
    },
  });
  const convoText = collectText(root.querySelector('.swarm-convo-stream'));
  assert.equal(/Internal shard review prompt/.test(convoText), false, 'Simple View conversation excludes #review channel posts');
  const ganttEl = root.querySelector('#swarm-execution-gantt');
  assert.ok(ganttEl);
  assert.equal(ganttEl.querySelectorAll('[style]').length, 0, 'Zero inline styles inside Gantt');
  const toggleBtn = ganttEl.querySelectorAll('button').find((b) => /Expand Timeline/i.test(collectText(b)));
  assert.ok(toggleBtn, 'Gantt height toggle exists');
  toggleBtn.dispatch('click');
  assert.equal(ganttEl.classList.contains('is-tall'), true, 'Gantt expands cleanly via CSS class');
  assert.equal(ganttEl.querySelectorAll('[style]').length, 0, 'Zero inline styles after expand toggle');
});
