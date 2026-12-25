import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createPixelBeeSvg } from '../extension/studio-art.mjs';
import {
  DEFAULT_LAYOUT,
  normalizeLayoutPrefs,
} from '../extension/console-ui.mjs';
import {
  computeMentionGraphEdges,
  createSwarmUiController,
  formatSwarmDisplayText,
  matchesMemberOrNumericGroup,
} from '../extension/swarm/swarm-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');

class TextNode {
  constructor(text) {
    this.nodeType = 3;
    this.textContent = String(text ?? '');
    this.parentNode = null;
  }
}

class MockEl {
  constructor(tagName, ownerDocument) {
    this.nodeType = 1;
    this.tagName = String(tagName || 'div').toUpperCase();
    this.ownerDocument = ownerDocument;
    this.id = '';
    this.className = '';
    this.hidden = false;
    this.disabled = false;
    this.value = '';
    this.type = '';
    this.href = '';
    this.open = false;
    this.scrollTop = 0;
    this.scrollHeight = 400;
    this.clientHeight = 200;
    this.selectionStart = 0;
    this.selectionEnd = 0;
    this.attrs = {};
    this.dataset = {};
    this.childNodes = [];
    this.parentNode = null;
    this._listeners = new Map();
    this._cssVars = new Map();
    this.style = {
      setProperty: (k, v) => { this._cssVars.set(k, String(v)); },
      removeProperty: (k) => { this._cssVars.delete(k); },
      getPropertyValue: (k) => this._cssVars.get(k) || '',
    };
    this._rect = { left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600 };
    this._captured = new Set();
  }
  get firstChild() { return this.childNodes[0] || null; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) {
    this.childNodes = v === null || v === undefined || v === '' ? [] : [new TextNode(v)];
    if (this.childNodes[0]) this.childNodes[0].parentNode = this;
  }
  getBoundingClientRect() { return { ...this._rect }; }
  setPointerCapture(id) { this._captured.add(id); }
  releasePointerCapture(id) { this._captured.delete(id); }
  appendChild(node) {
    if (!node) return node;
    const i = this.childNodes.indexOf(node);
    if (i >= 0) this.childNodes.splice(i, 1);
    node.parentNode = this;
    this.childNodes.push(node);
    if (node.nodeType === 1 && node.id) this.ownerDocument._byId.set(node.id, node);
    return node;
  }
  insertBefore(node, ref) {
    if (!node) return node;
    const prev = this.childNodes.indexOf(node);
    if (prev >= 0) this.childNodes.splice(prev, 1);
    const idx = ref ? this.childNodes.indexOf(ref) : -1;
    node.parentNode = this;
    if (idx < 0) this.childNodes.push(node);
    else this.childNodes.splice(idx, 0, node);
    if (node.nodeType === 1 && node.id) this.ownerDocument._byId.set(node.id, node);
    return node;
  }
  replaceChild(next, prev) {
    const idx = this.childNodes.indexOf(prev);
    if (idx < 0) return prev;
    next.parentNode = this;
    prev.parentNode = null;
    this.childNodes[idx] = next;
    if (next.nodeType === 1 && next.id) this.ownerDocument._byId.set(next.id, next);
    return prev;
  }
  removeChild(node) {
    const idx = this.childNodes.indexOf(node);
    if (idx >= 0) {
      this.childNodes.splice(idx, 1);
      node.parentNode = null;
    }
    return node;
  }
  remove() { this.parentNode?.removeChild(this); }
  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  closest(sel) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (this._matchesSimple(cur, sel)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  setSelectionRange(a, b) {
    this.selectionStart = Number(a) || 0;
    this.selectionEnd = Number(b) || 0;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') {
      this.id = String(v);
      this.ownerDocument._byId.set(this.id, this);
    } else if (k === 'class') {
      this.className = String(v);
    } else if (k === 'hidden') {
      this.hidden = true;
    }
  }
  getAttribute(k) {
    if (k === 'id') return this.id || null;
    if (k === 'class') return this.className || null;
    return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
  }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'hidden') this.hidden = false; }
  addEventListener(ev, fn, opts) {
    if (opts?.signal?.aborted) return;
    if (!this._listeners.has(ev)) this._listeners.set(ev, []);
    const arr = this._listeners.get(ev);
    arr.push(fn);
    opts?.signal?.addEventListener?.('abort', () => {
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    });
  }
  removeEventListener(ev, fn) {
    const arr = this._listeners.get(ev);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  dispatch(ev, extra = {}) {
    const event = {
      type: ev,
      target: this,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {},
      ...extra,
    };
    for (const fn of [...(this._listeners.get(ev) || [])]) fn(event);
    return event;
  }
  click() { if (!this.disabled) return this.dispatch('click'); }
  focus() {
    this.focused = true;
    this.ownerDocument.activeElement = this;
  }
  scrollIntoView() {}
  _matchesSimple(el, sel) {
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    if (sel.startsWith('.')) return String(el.className || '').split(/\s+/).includes(sel.slice(1));
    if (sel.startsWith('[') && sel.endsWith(']')) {
      const inner = sel.slice(1, -1);
      const eq = inner.indexOf('=');
      if (eq < 0) return el.hasAttribute(inner);
      const k = inner.slice(0, eq);
      const v = inner.slice(eq + 1).replace(/^"|"$/g, '');
      return el.getAttribute(k) === v;
    }
    return el.tagName === sel.toUpperCase();
  }
  querySelectorAll(sel) {
    const selectors = String(sel || '').split(',').map((s) => s.trim()).filter(Boolean);
    const out = [];
    const walk = (n) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 1) {
          if (selectors.some((s) => this._matchesSimple(c, s))) out.push(c);
          walk(c);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function createMockDoc() {
  const doc = {
    _byId: new Map(),
    _listeners: new Map(),
    createElement(tag) { return new MockEl(tag, doc); },
    createElementNS(_ns, tag) { return new MockEl(tag, doc); },
    createTextNode(t) { return new TextNode(t); },
    getElementById(id) { return doc._byId.get(id) || null; },
    addEventListener(ev, fn, opts) {
      if (opts?.signal?.aborted) return;
      if (!doc._listeners.has(ev)) doc._listeners.set(ev, []);
      doc._listeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = doc._listeners.get(ev);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchClick(target) {
      for (const fn of [...(doc._listeners.get('click') || [])]) fn({ target });
    },
  };
  doc.documentElement = new MockEl('html', doc);
  doc.body = new MockEl('body', doc);
  doc.activeElement = doc.body;
  doc.documentElement.appendChild(doc.body);
  return doc;
}

function makeV63Snapshot({ status = 'RUNNING', readOnly = false } = {}) {
  return {
    anchor: { version: 1, backend: 'local', swarm_id: 'sw-v63-test', head_seq: 3, status },
    title: 'Autonomous 10-case Swarm',
    goal: 'Audit Zebra docs with blind sharded reviewers.',
    status,
    readOnly,
    read_only: readOnly,
    linkedRunId: 'run-v63-1',
    meta: {
      channelRegistry: {
        main: { name: 'main' },
        intake: { name: 'intake' },
        docs: { name: 'docs' },
        cases: { name: 'cases' },
        verify: { name: 'verify' },
        review: { name: 'review' },
        patterns: { name: 'patterns' },
      },
      scoutErrors: [
        { url: 'https://techdocs.zebra.com/datawedge/14-0/', errorType: 'OPAQUE_REDIRECT_REJECTED', message: 'Redirect blocked; grant site access or capture tab.' },
      ],
      transcriptPartitions: {
        'verifier-1': ['verifier-1::case-a::blind', 'verifier-1::case-a::review'],
      },
    },
    members: [
      { name: 'coordinator', role: 'coordinator', phase: 'RUNNING', wake_mode: 'working', workspace_mode: 'inherit', model: 'coord-m', last_read_seq: 1, last_post_seq: 1, channels: ['*'] },
      { name: 'case-1', role: 'worker', phase: 'RUNNING', wake_mode: 'working', workspace_mode: 'share', model: 'worker-m', current_tool: 'search_doc_sections', last_read_seq: 2, last_post_seq: 2, channels: ['main', 'intake', 'docs', 'cases'] },
      { name: 'verifier-1', role: 'verifier', phase: 'RUNNING', wake_mode: 'mentions', workspace_mode: 'branch', model: 'verify-m', last_read_seq: 3, last_post_seq: 3, channels: ['main', 'intake', 'docs', 'verify'], assigned_cases: ['case-a'] },
      { name: 'very-long-specialist-member-name-for-ellipsis', role: 'worker', phase: 'RUNNING', wake_mode: 'mentions', workspace_mode: 'inherit', model: 'worker-m', last_read_seq: 0, last_post_seq: 0, channels: ['main'] },
      { name: 'monitor', role: 'monitor', phase: 'RUNNING', wake_mode: 'mentions', workspace_mode: 'inherit', model: 'watchdog', last_read_seq: 3, last_post_seq: 0, channels: ['*'] },
    ],
    messages: [
      { seq: 1, agent: 'coordinator', channel: 'main', kind: 'brief', brief_targets: ['case-1'], text: '@case-1 Audit stage filemgr docs.' },
      { seq: 2, agent: 'case-1', channel: 'cases', kind: '', text: '@case Checking [-old wording-]{+new wording+} safely.' },
      { seq: 3, agent: 'verifier-1', channel: 'verify', kind: '', text: 'Blind check complete: NO_CHANGE_CANDIDATE', originalExcerpt: 'returns active profile', proposedWording: 'returns scanner status' },
    ],
    plan: {
      goal: 'Audit Zebra docs with blind sharded reviewers.',
      threads: [
        { id: 'intake', title: 'Intake & Linting', status: 'done', taskIds: ['t-intake'] },
        { id: 'cases', title: 'Case Audits', status: 'running', taskIds: ['t-case1'] },
        { id: 'verify', title: 'Blind Verification', status: 'pending', taskIds: ['t-ver1'] },
        { id: 'synthesize', title: 'Synthesis & Drafts', status: 'pending', taskIds: ['t-syn1'] },
      ],
      tasks: [
        { id: 't-intake', title: 'Fetch docs', owner: 'coordinator', thread: 'intake', status: 'done', seq: 1 },
        { id: 't-case1', title: 'Audit case 1', owner: 'case-1', thread: 'cases', status: 'running', seq: 2 },
        { id: 't-ver1', title: 'Blind check', owner: 'verifier-1', thread: 'verify', status: 'pending', seq: 3 },
        { id: 't-syn1', title: 'Draft wording', owner: 'coordinator', thread: 'synthesize', status: 'pending', seq: 0 },
      ],
    },
  };
}

test('v0.66.0 CSS tokens, caps, Settings verifier card, and hygiene invariants', async () => {
  const consoleCss = await fs.readFile(path.join(extDir, 'console.css'), 'utf8');
  const swarmCss = await fs.readFile(path.join(extDir, 'swarm/swarm.css'), 'utf8');
  const html = await fs.readFile(path.join(extDir, 'harness.html'), 'utf8');
  const swarmJs = await fs.readFile(path.join(extDir, 'swarm/swarm-ui.mjs'), 'utf8');

  // Variant A IKB --brand / --brand-soft semantic tokens (zero Tailwind #2563eb / #60a5fa)
  assert.ok(consoleCss.includes('--brand: #002fa7;'));
  assert.ok(consoleCss.includes('--brand-soft: #ebf0fc;'));
  assert.ok(consoleCss.includes('--brand: #8ab0ff;'));
  assert.ok(consoleCss.includes('--brand-soft: #212b3d;'));
  assert.ok(consoleCss.includes('--status-info: var(--brand);'));
  assert.ok(consoleCss.includes('--status-info-bg: var(--brand-soft);'));
  assert.equal(/#2563eb\b|#60a5fa\b|#eff6ff\b|#172554\b/i.test(consoleCss), false);

  // Split workbench & @container swarm-panel; zero fixed 560px/480px caps
  assert.ok(swarmCss.includes('.swarm-workbench'));
  assert.ok(swarmCss.includes('container-name: swarm-panel;'));
  assert.ok(swarmCss.includes('@container swarm-panel (max-inline-size: 640px)'));
  assert.equal(/max-block-size:\s*560px/.test(swarmCss), false);
  assert.equal(/max-block-size:\s*480px/.test(swarmCss), false);
  assert.equal(/transition\s*:[^;]*\ball\b/i.test(swarmCss), false);
  assert.equal(/transition\s*:[^;]*\bbackground\s+/i.test(swarmCss), false);

  // harness.html caps + Settings verifier card + zero inline style=""
  assert.ok(/id="input-max-cases"[^>]*max="100"/.test(html));
  assert.ok(/id="input-max-calls"[^>]*max="480"[^>]*value="220"/.test(html));
  for (const id of ['select-verifier-preset', 'input-verifier-base-url', 'input-verifier-model-id', 'input-verifier-api-key']) {
    assert.ok(html.includes(`id="${id}"`), `Missing #${id}`);
  }
  assert.equal(/\sstyle\s*=\s*["']/i.test(html), false);
  assert.equal(swarmJs.includes('->'), false);
  assert.equal(/\.\s*innerHTML\b|\.\s*outerHTML\b|insertAdjacentHTML|document\.write\s*\(/i.test(swarmJs), false);
  assert.equal(/setAttribute\s*\(\s*['"]style['"]/i.test(swarmJs), false);
  assert.equal(consoleCss.includes('\r') || swarmCss.includes('\r') || html.includes('\r') || swarmJs.includes('\r'), false);

  // Layout clamping for swarmSplitPct 28..68
  assert.equal(DEFAULT_LAYOUT.swarmSplitPct, 42);
  assert.equal(normalizeLayoutPrefs({ schemaVersion: 1, swarmSplitPct: 10 }).swarmSplitPct, 28);
  assert.equal(normalizeLayoutPrefs({ schemaVersion: 1, swarmSplitPct: 90 }).swarmSplitPct, 68);
});

test('createPixelBeeSvg generates crisp deterministic CSP-safe sprites per seed', () => {
  const doc = createMockDoc();
  const a1 = createPixelBeeSvg('coordinator', 36, doc);
  const a2 = createPixelBeeSvg('coordinator', 36, doc);
  const b = createPixelBeeSvg('verifier-1', 36, doc);
  assert.equal(a1.tagName, 'SVG');
  assert.equal(a1.getAttribute('shape-rendering'), 'crispEdges');
  assert.equal(a1.getAttribute('style'), null);
  assert.notEqual(a1.childNodes[0].getAttribute('fill'), b.childNodes[0].getAttribute('fill'));
  assert.equal(a1.childNodes[0].getAttribute('fill'), a2.childNodes[0].getAttribute('fill'));
});

test('Split workbench, overflow menu ARIA/keyboard/outside-click, intake gesture callbacks, and semantic threads', async () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);

  let grantedOrigins = null;
  let capturedUrl = null;
  let splitSaved = null;

  const ctrl = createSwarmUiController({
    rootEl: root,
    doc,
    onRequestSiteAccess: (origins) => { grantedOrigins = origins; },
    onCaptureActiveTab: (url) => { capturedUrl = url; },
    onSplitChange: (pct, save) => { splitSaved = { pct, save }; },
  });

  ctrl.setSnapshot(makeV63Snapshot());

  // Docked Conversation | Swarm split + single #swarm-btn-toggle-split toggle
  const toggleBtn = root.querySelector('#swarm-btn-toggle-split');
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(root.querySelector('#swarm-btn-open-ui').hidden, true);
  toggleBtn.click();
  assert.equal(root.querySelector('#swarm-workbench').getAttribute('data-left-collapsed'), 'true');
  assert.equal(root.querySelector('#swarm-btn-toggle-split').getAttribute('aria-pressed'), 'true');
  toggleBtn.click();
  assert.equal(root.querySelector('#swarm-workbench').getAttribute('data-left-collapsed'), 'false');
  assert.equal(root.querySelector('#swarm-btn-toggle-split').getAttribute('aria-pressed'), 'false');

  // Splitter keyboard adjustment
  const splitter = root.querySelector('#splitter-swarm');
  splitter.dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(splitSaved.pct, 44);
  assert.equal(splitSaved.save, true);

  // Overflow menu ARIA + ArrowDown + outside click dismissal
  const trigger = root.querySelector('#swarm-btn-overflow-menu');
  const menu = root.querySelector('#swarm-overflow-menu');
  assert.equal(trigger.getAttribute('aria-haspopup'), 'menu');
  assert.equal(trigger.getAttribute('aria-controls'), 'swarm-overflow-menu');
  assert.equal(menu.hidden, true);
  trigger.click();
  assert.equal(menu.hidden, false);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  menu.dispatch('keydown', { key: 'ArrowDown' });
  doc.dispatchClick(doc.body);
  assert.equal(menu.hidden, true);

  // Actionable #intake remediation buttons fire callbacks
  root.querySelector('#swarm-intake-grant-access').click();
  assert.ok(Array.isArray(grantedOrigins) && grantedOrigins.includes('https://techdocs.zebra.com/*'));
  root.querySelector('#swarm-intake-capture-tab').click();
  assert.equal(capturedUrl, 'https://techdocs.zebra.com/datawedge/14-0/');

  // 4 semantic Threads + collapsible chevron
  const threadTitles = root.querySelectorAll('.swarm-thread-title').map((el) => el.textContent);
  assert.deepEqual(threadTitles, ['Intake & Linting', 'Case Audits', 'Blind Verification', 'Synthesis & Drafts']);
  root.querySelector('#swarm-btn-toggle-threads').click();
  assert.equal(root.querySelector('#swarm-btn-toggle-threads').getAttribute('aria-expanded'), 'true');
  root.querySelector('#swarm-btn-toggle-threads').click();
  assert.equal(root.querySelector('#swarm-btn-toggle-threads').getAttribute('aria-expanded'), 'false');

  // Chrome jargon sanitizer blocks internal enums
  const mapped = formatSwarmDisplayText('NO_CHANGE NO_CHANGE_CANDIDATE INSUFFICIENT_EVIDENCE DOCUMENTATION_REVIEW_CANDIDATE Goldfish');
  for (const banned of ['NO_CHANGE', 'NO_CHANGE_CANDIDATE', 'INSUFFICIENT_EVIDENCE', 'DOCUMENTATION_REVIEW_CANDIDATE', 'Goldfish']) {
    assert.equal(mapped.includes(banned), false, `Sanitizer leaked ${banned}`);
  }

  ctrl.dispose();
});

test('Composer @ and / autocomplete with Esc precedence and keyed incremental Board feed', () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);

  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot(makeV63Snapshot());

  // @mention autocomplete (never offers @main)
  const input = root.querySelector('#swarm-composer-input');
  input.value = '@c';
  input.setSelectionRange(2, 2);
  input.dispatch('input');
  const ac = root.querySelector('#swarm-composer-ac');
  assert.equal(ac.hidden, false);
  const tokens = ac.querySelectorAll('.swarm-ac-token').map((n) => n.textContent);
  assert.ok(tokens.includes('@coordinator'));
  assert.ok(tokens.includes('@case-1'));
  assert.equal(tokens.includes('@main'), false);
  assert.equal(ctrl.hasOpenOverlay(), true);
  assert.equal(ctrl.closeActiveOverlay(), true);
  assert.equal(ac.hidden, true);

  // /slash command autocomplete
  input.value = '/p';
  input.setSelectionRange(2, 2);
  input.dispatch('input');
  assert.ok(ac.querySelectorAll('.swarm-ac-token').some((n) => n.textContent === '/pause'));
  input.dispatch('keydown', { key: 'Enter' });
  assert.equal(input.value, '/pause ');

  // Keyed incremental Board feed preserves existing article DOM ref & safe <del>/<ins>
  ctrl.selectSubTab('board');
  const feedEl = root.querySelector('#swarm-board-feed');
  const post1Before = root.querySelector('#swarm-msg-1');
  const post2Before = root.querySelector('#swarm-msg-2');
  assert.ok(post2Before.querySelectorAll('del').length >= 1);
  assert.ok(post2Before.querySelectorAll('ins').length >= 1);
  assert.ok(root.querySelector('#swarm-msg-3').querySelectorAll('del').length >= 1);
  assert.ok(root.querySelector('#swarm-msg-3').querySelectorAll('ins').length >= 1);
  assert.ok(post1Before.textContent.includes('→ @case-1'));

  const snap2 = makeV63Snapshot();
  snap2.anchor.head_seq = 4;
  snap2.messages.push({ seq: 4, agent: 'coordinator', channel: 'main', kind: '', text: 'Update posted.' });
  ctrl.setSnapshot(snap2);

  assert.equal(root.querySelector('#swarm-board-feed'), feedEl, 'Board feed container must stay mounted');
  assert.equal(root.querySelector('#swarm-msg-1'), post1Before, 'Unchanged article[data-seq="1"] must be reused');
  assert.ok(root.querySelector('#swarm-msg-4'));

  ctrl.dispose();
});

test('Members Search, transcript partition switcher, scratchpad .data unwrapping, and Graph drag/tooltip/DIGIT_ONLY_RE', async () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);

  const transcriptCalls = [];
  const ctrl = createSwarmUiController({
    rootEl: root,
    doc,
    store: {
      async getTranscript(_sid, key) {
        transcriptCalls.push(key);
        return [{ turn_seq: 1, role: 'assistant', content: `Partition ${key}` }];
      },
      async getScratchpad(_sid, key) {
        return { swarm_id: 'sw-v63-test', member: key, data: { note: `Pad for ${key}` }, updated_at: '2026-12-24' };
      },
    },
  });

  const snap = makeV63Snapshot();
  ctrl.setSnapshot(snap);

  // Members search preserves input element identity
  ctrl.selectSubTab('members');
  const mSearch = root.querySelector('#swarm-members-search');
  mSearch.value = 'verifier';
  mSearch.dispatch('input');
  assert.equal(root.querySelector('#swarm-members-search'), mSearch);
  assert.equal(root.querySelectorAll('.swarm-member-card').length, 1);

  // Drawer partition switcher + unwrapped scratchpad .data
  root.querySelector('[data-member="verifier-1"]').querySelectorAll('button').find((b) => b.textContent === 'Inspect').click();
  await new Promise((r) => setTimeout(r, 15));
  const drawer = root.querySelector('#swarm-member-drawer');
  assert.ok(drawer.textContent.includes('Pad for verifier-1'));
  const blindTab = drawer.querySelectorAll('button').find((b) => b.textContent.includes('Blind'));
  assert.ok(blindTab);
  blindTab.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(transcriptCalls.includes('verifier-1::case-a::blind'));
  assert.ok(root.querySelector('#swarm-member-drawer').textContent.includes('Partition verifier-1::case-a::blind'));
  ctrl.closeActiveOverlay();

  // DIGIT_ONLY_RE numeric group matching (@case hits case-1, NOT case-notes)
  assert.equal(matchesMemberOrNumericGroup('case-1', 'case'), true);
  assert.equal(matchesMemberOrNumericGroup('case-notes', 'case'), false);
  const g = computeMentionGraphEdges(snap.messages, [...snap.members, { name: 'case-notes', role: 'worker' }], 3, snap);
  assert.equal(g.edges.some((e) => e.from === 'case-1' && e.to === 'case-notes'), false);

  // Graph node >22-char ellipsis + <title> + tooltip + drag >=4px preserved across snapshots (switch to Agent Network sub-toggle)
  ctrl.selectSubTab('graph');
  const netToggle = root.querySelector('#swarm-graph-mode-network');
  assert.ok(netToggle, 'Expected #swarm-graph-mode-network toggle');
  netToggle.click();
  const longNode = root.querySelector('[data-graph-node="very-long-specialist-member-name-for-ellipsis"]');
  assert.ok(longNode);
  assert.equal(longNode.querySelector('title').textContent, '@very-long-specialist-member-name-for-ellipsis');
  assert.ok(longNode.textContent.includes('…'));
  longNode.dispatch('focus');
  const tip = root.querySelector('#swarm-graph-tooltip');
  assert.equal(tip.getAttribute('role'), 'tooltip');
  assert.equal(tip.hidden, false);
  longNode.dispatch('keydown', { key: 'Escape' });
  assert.equal(tip.hidden, true);

  const cNode = root.querySelector('[data-graph-node="case-1"]');
  const xBefore = Number(cNode.querySelector('rect').getAttribute('x'));
  cNode.dispatch('pointerdown', { clientX: 100, clientY: 100, pointerId: 1 });
  cNode.dispatch('pointermove', { clientX: 140, clientY: 100, pointerId: 1 });
  cNode.dispatch('pointerup', { clientX: 140, clientY: 100, pointerId: 1 });
  ctrl.setSnapshot(makeV63Snapshot());
  const xAfter = Number(root.querySelector('[data-graph-node="case-1"]').querySelector('rect').getAttribute('x'));
  assert.equal(xAfter, xBefore + 40, 'Dragged node position must survive 50ms snapshot re-render');

  ctrl.dispose();
});
