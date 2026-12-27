import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  BANNED_CHROME_ABBREVIATIONS,
  BANNED_VISIBLE_ACRONYMS,
  BANNED_VISIBLE_JARGON,
} from '../extension/universe-model.mjs';
import { createUiIconSvg } from '../extension/studio-art.mjs';
import {
  RECORDED_SWARM_AVAILABLE,
  RECORDED_SWARM_BUNDLE,
  cloneRecordedSwarmBundle,
} from '../extension/swarm/swarm-recorded-run.mjs';
import {
  computeMentionGraphEdges,
  createSwarmUiController,
  formatSwarmDisplayText,
} from '../extension/swarm/swarm-ui.mjs';
import {
  VALID_VIEWS,
  getStudioStateForTest,
  getSwarmControllerForTest,
  handleGlobalEscapeKey,
  initConsole,
  resetStudioStateForTest,
} from '../extension/console-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');

const DEV_TOKEN_A = ['192', '168', ''].join('.');
const DEV_TOKEN_B = ['c3', 'dgx0'].join('');
const DEV_TOKEN_C = ['127', '0', '0', '1'].join('.');
const DEV_TOKEN_D = ['local', 'host'].join('');
const DEV_TOKEN_E = ['northwestern', 'edu'].join('.');
const DEV_TOKEN_F = ['classic', 'harness.html'].join('-');
const FORBIDDEN_TOKENS = [DEV_TOKEN_A, DEV_TOKEN_B, DEV_TOKEN_C, DEV_TOKEN_D, DEV_TOKEN_E, DEV_TOKEN_F];

// ---------- Minimal Deterministic MockDOM ----------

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
    this.checked = false;
    this.value = '';
    this.type = '';
    this.href = '';
    this.open = false;
    this.rows = 2;
    this.min = '';
    this.max = '';
    this.placeholder = '';
    this.scrollTop = 0;
    this.scrollHeight = 0;
    this.clientHeight = 0;
    this.selectionStart = 0;
    this.selectionEnd = 0;
    this.isContentEditable = false;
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
    this.focused = false;
    this._rect = { left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600 };
    this._capturedPointers = new Set();
  }
  getBoundingClientRect() {
    return { ...this._rect };
  }
  setPointerCapture(pointerId) {
    this._capturedPointers.add(pointerId);
  }
  releasePointerCapture(pointerId) {
    this._capturedPointers.delete(pointerId);
  }
  insertBefore(node, refNode) {
    if (!node) return node;
    const prevIdx = this.childNodes.indexOf(node);
    if (prevIdx >= 0) this.childNodes.splice(prevIdx, 1);
    const refIdx = refNode ? this.childNodes.indexOf(refNode) : -1;
    node.parentNode = this;
    if (refIdx < 0) this.childNodes.push(node);
    else this.childNodes.splice(refIdx, 0, node);
    if (node.nodeType === 1 && node.id) this.ownerDocument._byId.set(node.id, node);
    return node;
  }
  replaceChild(newNode, oldNode) {
    const idx = this.childNodes.indexOf(oldNode);
    if (idx < 0) return oldNode;
    newNode.parentNode = this;
    oldNode.parentNode = null;
    this.childNodes[idx] = newNode;
    if (newNode.nodeType === 1 && newNode.id) this.ownerDocument._byId.set(newNode.id, newNode);
    return oldNode;
  }
  closest(sel) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (this._matchesSimple(cur, sel)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  setSelectionRange(start, end) {
    this.selectionStart = Number(start) || 0;
    this.selectionEnd = Number(end) || 0;
  }
  _matchesSimple(el, sel) {
    if (!el || el.nodeType !== 1) return false;
    const s = String(sel || '').trim();
    if (!s) return false;
    if (s.startsWith('#')) return el.id === s.slice(1);
    if (s.startsWith('.')) return String(el.className || '').split(/\s+/).includes(s.slice(1));
    if (s.startsWith('[') && s.endsWith(']')) {
      const inner = s.slice(1, -1);
      const eq = inner.indexOf('=');
      if (eq < 0) return el.hasAttribute(inner);
      const key = inner.slice(0, eq);
      const val = inner.slice(eq + 1).replace(/^"|"$/g, '');
      return el.getAttribute(key) === val;
    }
    return el.tagName === s.toUpperCase();
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(v) {
    this.childNodes = v === null || v === undefined || v === '' ? [] : [new TextNode(v)];
    if (this.childNodes[0]) this.childNodes[0].parentNode = this;
  }
  appendChild(node) {
    if (!node) return node;
    node.parentNode = this;
    this.childNodes.push(node);
    if (node.nodeType === 1 && node.id) this.ownerDocument._byId.set(node.id, node);
    return node;
  }
  prepend(node) {
    if (!node) return node;
    node.parentNode = this;
    this.childNodes.unshift(node);
    if (node.nodeType === 1 && node.id) this.ownerDocument._byId.set(node.id, node);
    return node;
  }
  removeChild(node) {
    const idx = this.childNodes.indexOf(node);
    if (idx >= 0) {
      this.childNodes.splice(idx, 1);
      node.parentNode = null;
    }
    return node;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') {
      this.id = String(v);
      this.ownerDocument._byId.set(this.id, this);
    } else if (k === 'class') {
      this.className = String(v);
    } else if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[camel] = String(v);
    } else if (k === 'hidden') {
      this.hidden = true;
    }
  }
  getAttribute(k) {
    if (k === 'id') return this.id || null;
    if (k === 'class') return this.className || null;
    return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
  }
  hasAttribute(k) {
    if (k === 'open') return Boolean(this.open);
    return Object.prototype.hasOwnProperty.call(this.attrs, k);
  }
  removeAttribute(k) {
    delete this.attrs[k];
    if (k === 'hidden') this.hidden = false;
  }
  addEventListener(ev, fn, opts) {
    if (opts?.signal?.aborted) return;
    if (!this._listeners.has(ev)) this._listeners.set(ev, []);
    const arr = this._listeners.get(ev);
    arr.push(fn);
    if (opts?.signal?.addEventListener) {
      opts.signal.addEventListener('abort', () => {
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      });
    }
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
      preventDefault() {
        this.defaultPrevented = true;
      },
      defaultPrevented: false,
      ...extra,
    };
    const arr = [...(this._listeners.get(ev) || [])];
    for (const fn of arr) fn(event);
    return event;
  }
  click() {
    if (this.disabled) return;
    return this.dispatch('click');
  }
  focus() {
    this.focused = true;
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }
  scrollIntoView() {}
  querySelectorAll(sel) {
    const selectors = String(sel || '').split(',').map((s) => s.trim()).filter(Boolean);
    const results = [];
    const match = (el) => selectors.some((s) => this._matchesSimple(el, s));
    const walk = (n) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 1) {
          if (match(c)) results.push(c);
          walk(c);
        }
      }
    };
    walk(this);
    return results;
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
}

function createMockDoc() {
  const doc = {
    hidden: false,
    _byId: new Map(),
    _listeners: new Map(),
    createElement(tag) {
      return new MockEl(tag, doc);
    },
    createElementNS(_ns, tag) {
      return new MockEl(tag, doc);
    },
    createTextNode(text) {
      return new TextNode(text);
    },
    getElementById(id) {
      const candidate = doc._byId.get(id);
      if (!candidate) return null;
      // Walk up to verify still connected to body/documentElement
      let cur = candidate;
      while (cur) {
        if (cur === doc.body || cur === doc.documentElement) return candidate;
        cur = cur.parentNode;
      }
      return candidate;
    },
    querySelectorAll(sel) {
      return doc.body.querySelectorAll(sel);
    },
    querySelector(sel) {
      return doc.body.querySelector(sel);
    },
    addEventListener(ev, fn, opts) {
      if (opts?.signal?.aborted) return;
      if (!doc._listeners.has(ev)) doc._listeners.set(ev, []);
      const arr = doc._listeners.get(ev);
      arr.push(fn);
      if (opts?.signal?.addEventListener) {
        opts.signal.addEventListener('abort', () => {
          const i = arr.indexOf(fn);
          if (i >= 0) arr.splice(i, 1);
        });
      }
    },
    removeEventListener(ev, fn) {
      const arr = doc._listeners.get(ev);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchKey(key, extra = {}) {
      const ev = {
        key,
        target: extra.target || doc.body,
        ctrlKey: Boolean(extra.ctrlKey),
        metaKey: Boolean(extra.metaKey),
        altKey: Boolean(extra.altKey),
        preventDefault() {
          this.defaultPrevented = true;
        },
        defaultPrevented: false,
      };
      for (const fn of [...(doc._listeners.get('keydown') || [])]) fn(ev);
      return ev;
    },
  };
  doc.documentElement = new MockEl('html', doc);
  doc.body = new MockEl('body', doc);
  doc.activeElement = doc.body;
  doc.documentElement.appendChild(doc.body);
  return doc;
}

function collectNonRawVisibleText(el, out = []) {
  if (!el || el.hidden) return out;
  if (el.nodeType === 3) {
    out.push(el.textContent);
    return out;
  }
  if (el.nodeType !== 1) return out;
  if (el.getAttribute?.('data-raw-evidence') === 'true') return out;
  if (el.tagName === 'DETAILS' && !el.open) {
    const sum = el.childNodes.find((c) => c.tagName === 'SUMMARY');
    if (sum) collectNonRawVisibleText(sum, out);
    return out;
  }
  for (const c of el.childNodes) collectNonRawVisibleText(c, out);
  return out;
}

function findJargonViolations(rawText) {
  const text = String(rawText || '');
  const hits = [];
  for (const j of BANNED_VISIBLE_JARGON) {
    if (text.toLowerCase().includes(j.toLowerCase())) hits.push(`jargon:${j}`);
  }
  for (const acr of BANNED_VISIBLE_ACRONYMS) {
    if (new RegExp(`\\b${acr}\\b`).test(text)) hits.push(`acronym:${acr}`);
  }
  for (const abbr of BANNED_CHROME_ABBREVIATIONS) {
    if (new RegExp(`\\b${abbr}\\b`).test(text)) hits.push(`abbrev:${abbr}`);
  }
  return hits;
}

function makeFixtureSnapshot({ readOnly = false } = {}) {
  return {
    anchor: {
      version: 1,
      backend: 'local',
      swarm_id: 'sw-demo-v62',
      created_at: '2026-12-24 04:00:00',
      head_seq: 4,
      status: 'running',
    },
    title: 'DataWedge & Enterprise Browser Verification',
    goal: 'Check live public developer questions against exact Zebra guides.',
    status: 'running',
    head_seq: 4,
    read_only: readOnly,
    readOnly,
    linkedRunId: 'run-demo-01',
    meta: {
      channelRegistry: {
        main: { name: 'main', archived: false },
        intake: { name: 'intake', archived: false },
        docs: { name: 'docs', archived: false },
        cases: { name: 'cases', archived: false },
        patterns: { name: 'patterns', archived: false },
        review: { name: 'review', archived: false },
      },
    },
    members: [
      {
        name: 'coordinator',
        role: 'coordinator',
        phase: 'RUNNING',
        wake_mode: 'mentions',
        workspace_mode: 'inherit',
        model: 'model-alpha',
        applied_model: 'model-alpha',
        last_read_seq: 2,
        last_post_seq: 1,
        channels: ['*'],
      },
      {
        name: 'case-1',
        role: 'worker',
        phase: 'RUNNING',
        wake_mode: 'working',
        workspace_mode: 'share',
        model: 'model-alpha',
        applied_model: 'model-alpha',
        last_read_seq: 3,
        last_post_seq: 3,
        channels: ['main', 'cases'],
      },
      {
        name: 'verifier',
        role: 'verifier',
        phase: 'RUNNING',
        wake_mode: 'mentions',
        workspace_mode: 'branch',
        model: 'model-beta',
        applied_model: 'model-beta',
        last_read_seq: 4,
        last_post_seq: 4,
        channels: ['main', 'cases', 'review'],
      },
      {
        name: 'monitor',
        role: 'monitor',
        phase: 'RUNNING',
        wake_mode: 'mentions',
        workspace_mode: 'inherit',
        model: 'watchdog-timer',
        applied_model: 'watchdog-timer',
        last_read_seq: 4,
        last_post_seq: 0,
        channels: ['*'],
      },
      {
        name: 'scout-old',
        role: 'worker',
        phase: 'KILLED',
        wake_mode: 'working',
        workspace_mode: 'inherit',
        model: 'model-alpha',
        applied_model: 'model-alpha',
        last_read_seq: 2,
        last_post_seq: 2,
        channels: ['main', 'intake'],
      },
    ],
    messages: [
      {
        seq: 1,
        agent: 'coordinator',
        channel: 'main',
        kind: 'brief',
        brief_targets: ['case-1'],
        time: '2026-12-24 04:00:01',
        text: '@case-1 Verify Enterprise Browser buttonBar1.show() against https://techdocs.zebra.com/enterprise-browser/5-0/api/buttonbar/ and check CSP rules.',
      },
      {
        seq: 2,
        agent: 'scout-old',
        channel: 'intake',
        kind: 'control',
        time: '2026-12-24 04:00:10',
        text: 'Subscribed case-1 to #cases',
        control: { op: 'subscribe', member: 'case-1', prev: ['main'], next: ['main', 'cases'] },
      },
      {
        seq: 3,
        agent: 'case-1',
        channel: 'cases',
        kind: 'post',
        time: '2026-12-24 04:00:25',
        text: '@verifier Checked `e.g. buttonBar1.show();` inside https://techdocs.zebra.com/enterprise-browser/5-0/api/buttonbar/ and found copy-pasted-return-mismatch.\n```js\nbuttonBar1.show();\n```',
      },
      {
        seq: 4,
        agent: 'verifier',
        channel: 'review',
        kind: 'post',
        time: '2026-12-24 04:00:40',
        text: '@all Verified surviving exact-edition quote and opened review item.',
      },
    ],
    plan: {
      goalTitle: 'Live guide accuracy check',
      goal: 'Verify exact wording across active developer threads.',
      tasks: [
        { id: 't1', title: 'Check Enterprise Browser buttonBar1', owner: 'case-1', thread: 'Final review', status: 'running', seq: 1 },
        { id: 't2', title: 'Collect intake links', owner: 'scout-old', thread: 'Intake', status: 'done', seq: 2 },
        { id: 't3', title: 'Confirm DataWedge return value', owner: 'verifier', thread: 'Final review', status: 'done', seq: 4 },
        { id: 't4', title: 'Check archived edition', owner: 'case-1', thread: 'Intake', status: 'stopped', seq: 3 },
      ],
    },
  };
}

function extractStringLiterals(source) {
  const lits = [];
  const re = /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g;
  let m;
  while ((m = re.exec(source)) !== null) lits.push(m[0]);
  return lits;
}

// ---------- Tests ----------

test('Wave 1C hygiene: zero innerHTML, zero inline styles, zero dev tokens, zero ASCII arrows, LF only, 1.0.0 parity', async () => {
  const files = [
    'swarm/swarm-ui.mjs',
    'swarm/swarm.css',
    'swarm/swarm-recorded-run.mjs',
    'studio-art.mjs',
    'harness.html',
    'console.css',
    'console-ui.mjs',
  ];
  const contents = {};
  for (const rel of files) {
    const raw = await fs.readFile(path.join(extDir, rel), 'utf8');
    contents[rel] = raw;
    assert.equal(raw.includes('\r'), false, `${rel} must use LF line endings only`);
    assert.equal(/\.\s*innerHTML\b|\.\s*outerHTML\b|insertAdjacentHTML|document\.write\s*\(/i.test(raw), false, `${rel} must not use unsafe HTML sinks`);
    assert.equal(/setAttribute\s*\(\s*['"]style['"]/i.test(raw), false, `${rel} must not call setAttribute('style', ...)`);
    if (rel.endsWith('.html')) {
      assert.equal(/\sstyle\s*=\s*["']/i.test(raw), false, `${rel} must not use inline style=""`);
    }
  }

  for (const rel of ['swarm/swarm-ui.mjs', 'swarm/swarm.css', 'swarm/swarm-recorded-run.mjs']) {
    for (const tok of FORBIDDEN_TOKENS) {
      assert.equal(contents[rel].toLowerCase().includes(tok.toLowerCase()), false, `${rel} leaked dev token ${tok}`);
    }
  }

  assert.equal(/transition\s*:[^;]*\ball\b/i.test(contents['swarm/swarm.css']), false, 'swarm.css must not use transition: all');
  assert.equal(/transition\s*:[^;]*\bbackground\s+/i.test(contents['swarm/swarm.css']), false, 'swarm.css must not transition background shorthand');

  for (const rel of ['swarm/swarm-ui.mjs', 'swarm/swarm-recorded-run.mjs', 'studio-art.mjs', 'console-ui.mjs']) {
    const bad = extractStringLiterals(contents[rel]).filter((l) => l.includes('->'));
    assert.deepEqual(bad, [], `${rel} contains ASCII "->" in string literal(s)`);
  }

  assert.ok(contents['harness.html'].includes('v1.1.0'), 'Expected v1.1.0 in harness.html');
  assert.ok(contents['console.css'].includes('v1.1.0'), 'Expected v1.1.0 in console.css');
  assert.ok(contents['console-ui.mjs'].includes("STUDIO_VERSION = '1.1.0'"), 'Expected 1.1.0 in console-ui.mjs');
  assert.ok(contents['console.css'].includes('grid-template-columns: repeat(5, minmax(0, 1fr))'), 'Compact .app-nav must use 5 columns');
  assert.ok(contents['harness.html'].includes('swarm/swarm.css'), 'harness.html must link swarm/swarm.css');
  assert.ok(contents['harness.html'].includes('id="nav-swarm"'), 'harness.html must include #nav-swarm');
  assert.ok(contents['harness.html'].includes('id="view-swarm"'), 'harness.html must include #view-swarm');
  assert.ok(contents['harness.html'].includes('id="select-audit-engine"'), 'harness.html must include engine selector');

  assert.equal(RECORDED_SWARM_AVAILABLE, true);
  assert.equal(RECORDED_SWARM_BUNDLE?.schema, 'zebra-swarm-bundle/v1');
  const clonedBundle = cloneRecordedSwarmBundle();
  assert.deepEqual(Object.keys(clonedBundle.files).sort(), ['board.jsonl', 'members.json', 'plan.json', 'swarm.json', 'view.json']);
  assert.notEqual(clonedBundle, RECORDED_SWARM_BUNDLE, 'cloneRecordedSwarmBundle must return a deep clone');
  clonedBundle.schema = 'mutated';
  assert.equal(RECORDED_SWARM_BUNDLE.schema, 'zebra-swarm-bundle/v1');
  const serializedBundle = JSON.stringify(RECORDED_SWARM_BUNDLE).toLowerCase();
  for (const tok of FORBIDDEN_TOKENS) {
    assert.equal(serializedBundle.includes(tok.toLowerCase()), false, `RECORDED_SWARM_BUNDLE leaked dev token ${tok}`);
  }

  const doc = createMockDoc();
  const icon = createUiIconSvg('swarm', 16, doc);
  assert.equal(icon.tagName, 'SVG');
  assert.ok(icon.className.includes('ui-icon-swarm'));
});

test('Overview tab renders empty state then GOAL, Running, Progress ring, expandable Threads, and The team strip', () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  let startedAudit = false;

  const ctrl = createSwarmUiController({
    rootEl: root,
    doc,
    onStartNewAudit: () => { startedAudit = true; },
  });

  // Empty state + enabled Preview button (present in overflow menu and empty-state CTA)
  const previewBtns = root.querySelectorAll('button').filter((b) => b.textContent === 'Preview Recorded Swarm');
  assert.ok(previewBtns.length >= 1, 'Preview Recorded Swarm must be accessible on cold-empty state');
  assert.equal(previewBtns[0].disabled, false, 'Preview Recorded Swarm must be enabled with bundled R3 trace');
  const startBtn = root.querySelectorAll('button').find((b) => b.textContent === 'Start Live Swarm Audit');
  assert.ok(startBtn);
  startBtn.click();
  assert.equal(startedAudit, true);

  // Populated state
  ctrl.setSnapshot(makeFixtureSnapshot());
  const ovText = root.querySelector('#swarm-panel-overview').textContent;
  assert.ok(ovText.includes('GOAL'));
  assert.ok(ovText.includes('Live guide accuracy check'));
  assert.ok(ovText.includes('Running'));
  assert.ok(ovText.includes('2 of 4'));
  assert.ok(ovText.includes('1 stopped'));
  assert.ok(ovText.includes('Threads'));
  assert.ok(ovText.includes('The team'));
  assert.ok(ovText.includes('Coordinator'));

  // Expand thread and jump to #1 on Board
  const threadBtn = root.querySelector('.swarm-thread-header');
  assert.equal(threadBtn.getAttribute('aria-expanded'), 'false');
  threadBtn.click();
  const threadBtnExpanded = root.querySelector('.swarm-thread-header');
  assert.equal(threadBtnExpanded.getAttribute('aria-expanded'), 'true');
  const seqLink = root.querySelector('#swarm-panel-overview').querySelectorAll('button').find((b) => b.textContent === '#1');
  assert.ok(seqLink);
  seqLink.click();
  assert.equal(root.querySelector('#swarm-tab-board').getAttribute('aria-selected'), 'true');
  assert.ok(root.querySelector('#swarm-msg-1').className.includes('is-highlighted'));

  ctrl.dispose();
});

test('Board tab: unread New separator, Raw toggle, data-raw-evidence preservation, filters, watchdog toggle, composer', async () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const sent = [];

  const ctrl = createSwarmUiController({
    rootEl: root,
    doc,
    runtime: {
      async sendUserMessage(payload) {
        sent.push(payload);
        return { ok: true };
      },
    },
  });

  const snap = makeFixtureSnapshot();
  ctrl.setSnapshot(snap);
  ctrl.selectSubTab('board');

  // Fresh live run has userLastReadSeq=0 and head_seq=4 -> New separator MUST appear before #1!
  const sep = root.querySelector('.swarm-unread-divider');
  assert.ok(sep, 'New unread separator must appear when userLastReadSeq < head_seq');
  assert.equal(sep.getAttribute('role'), 'separator');
  assert.equal(sep.textContent, 'New');
  assert.equal(sep.getAttribute('data-unread-after'), '0');

  // Viewing as coordinator (last_read_seq=2, head_seq=4) moves divider to after #2
  ctrl.applyFilter({ viewingAs: 'coordinator' });
  const sepCoord = root.querySelector('.swarm-unread-divider');
  assert.ok(sepCoord);
  assert.equal(sepCoord.getAttribute('data-unread-after'), '2');
  ctrl.applyFilter({ viewingAs: '__all__' });

  // Verbatim URL and code span live inside [data-raw-evidence="true"]; default prose sanitizes jargon while Raw reveals verbatim text
  const rawLinks = root.querySelectorAll('.swarm-raw-link');
  assert.ok(rawLinks.some((a) => a.href.includes('enterprise-browser')));
  assert.ok(rawLinks.every((a) => a.getAttribute('data-raw-evidence') === 'true'));
  const toolPills = root.querySelectorAll('.swarm-tool-pill');
  assert.ok(toolPills.length >= 1, 'Expected collapsible .swarm-tool-pill for code/tool output');
  const toolBodies = root.querySelectorAll('.swarm-tool-pill-body');
  assert.ok(toolBodies.some((c) => c.getAttribute('data-raw-evidence') === 'true'));
  assert.equal(root.querySelector('#swarm-msg-1').textContent.includes('CSP rules'), false, 'Default Simple View prose sanitizes internal CSP jargon when Raw is OFF');

  // Raw toggle switches button aria-pressed & reveals verbatim text
  const rawToggle = root.querySelector('#swarm-toggle-raw');
  assert.equal(rawToggle.getAttribute('aria-pressed'), 'false');
  rawToggle.click();
  assert.equal(root.querySelector('#swarm-toggle-raw').getAttribute('aria-pressed'), 'true');
  assert.ok(root.querySelector('#swarm-msg-1').textContent.includes('CSP rules'), 'Toggling Raw ON must reveal verbatim post content');
  assert.equal(formatSwarmDisplayText('QUOTA_EXHAUSTED', { raw: false }), 'Paused: Rate Limit');
  assert.equal(formatSwarmDisplayText('QUOTA_EXHAUSTED', { raw: true }), 'QUOTA_EXHAUSTED');

  // showWatchdog defaults to false (3 live); toggling shows watchdog (4 live)
  assert.equal(root.querySelector('#swarm-tab-members').textContent, 'Members3 (+1 check)');
  root.querySelector('#swarm-toggle-watchdog').click();
  assert.equal(root.querySelector('#swarm-tab-members').textContent, 'Members4');
  root.querySelector('#swarm-toggle-watchdog').click();

  // Viewing as verifier (last_read_seq=4 === head_seq=4) hides New separator!
  ctrl.applyFilter({ viewingAs: 'verifier' });
  assert.equal(root.querySelector('.swarm-unread-divider'), null, 'Hide New divider when viewer caught up');

  // Steering composer works when live, disabled when readOnly
  const input = root.querySelector('#swarm-composer-input');
  input.value = '@coordinator prioritize DataWedge';
  input.dispatch('input');
  root.querySelector('#swarm-composer-form').dispatch('submit');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].text, '@coordinator prioritize DataWedge');

  ctrl.setReadOnly(true);
  assert.equal(root.querySelector('#swarm-composer-input').disabled, true);
  assert.equal(root.querySelector('#swarm-composer-send').disabled, true);

  ctrl.dispose();
});

test('Members tab: groups, plain-English labels, Switch Model disable guard, Transcript drawer, DM modal, 2-click Kill', async () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const calls = [];

  const ctrl = createSwarmUiController({
    rootEl: root,
    doc,
    store: {
      async getTranscript(swarmId, memberName) {
        calls.push(['transcript', swarmId, memberName]);
        return [{ turn_seq: 1, role: 'assistant', content: 'Verified citation verbatim.' }];
      },
      async getSnapshot() {
        return makeFixtureSnapshot();
      },
    },
    runtime: {
      async switchMemberModel(args) {
        calls.push(['model', args]);
        return { ok: true };
      },
      async sendDirectMessage(args) {
        calls.push(['dm', args]);
        return { ok: true };
      },
      async killMember(swarmId, name) {
        calls.push(['kill', swarmId, name]);
        return { ok: true };
      },
    },
    providerPresets: {
      beta: { id: 'beta', label: 'Cloud Provider B', defaultModel: 'model-beta', baseUrl: 'https://api.openai.com/v1' },
    },
  });

  ctrl.setSnapshot(makeFixtureSnapshot());
  ctrl.selectSubTab('members');

  const workingCard = root.querySelector('[data-member="case-1"]');
  const waitingCard = root.querySelector('[data-member="verifier"]');
  assert.ok(workingCard && waitingCard);
  assert.ok(workingCard.textContent.includes('Isolated Copy'));
  assert.ok(waitingCard.textContent.includes('Isolated Branch'));
  assert.ok(waitingCard.textContent.includes('Read #4 · Posted #4'));

  // Switch Model disabled when working, enabled when waiting (inside Member Drawer)
  workingCard.querySelectorAll('button').find((b) => b.textContent === 'Inspect').click();
  const workingDrawer = root.querySelector('#swarm-member-drawer');
  assert.ok(workingDrawer);
  assert.equal(workingDrawer.querySelectorAll('button').find((b) => b.textContent === 'Switch Model').disabled, true);
  ctrl.closeActiveOverlay();

  waitingCard.querySelectorAll('button').find((b) => b.textContent === 'Inspect').click();
  await new Promise((r) => setTimeout(r, 15));
  const waitingDrawer = root.querySelector('#swarm-member-drawer');
  assert.ok(waitingDrawer && waitingDrawer.textContent.includes('Verified citation verbatim.'));
  const waitingSwitchBtn = waitingDrawer.querySelectorAll('button').find((b) => b.textContent === 'Switch Model');
  assert.equal(waitingSwitchBtn.disabled, false);
  waitingSwitchBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(calls.some((c) => c[0] === 'model' && c[1].name === 'verifier'));

  // Private DM composer inside drawer
  const dmTa = root.querySelector('#swarm-drawer-dm-textarea');
  assert.ok(dmTa);
  dmTa.value = 'Check edition marker carefully';
  dmTa.dispatch('input');
  root.querySelector('#swarm-member-drawer').querySelectorAll('button').find((b) => b.textContent === 'Send Private DM').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(calls.some((c) => c[0] === 'dm' && c[1].memberName === 'verifier'));
  ctrl.closeActiveOverlay();

  // 2-click Stop Agent inside drawer (hidden for coordinator!)
  const coordCard = root.querySelector('[data-member="coordinator"]');
  coordCard.querySelectorAll('button').find((b) => b.textContent === 'Inspect').click();
  assert.equal(root.querySelector('#swarm-member-drawer').querySelectorAll('button').some((b) => b.textContent === 'Stop Agent'), false);
  ctrl.closeActiveOverlay();

  root.querySelector('[data-member="verifier"]').querySelectorAll('button').find((b) => b.textContent === 'Inspect').click();
  const killBtn = root.querySelector('#swarm-member-drawer').querySelectorAll('button').find((b) => b.textContent === 'Stop Agent');
  killBtn.click();
  const confirmBtn = root.querySelector('#swarm-member-drawer').querySelectorAll('button').find((b) => b.textContent === 'Confirm Stop Agent');
  assert.ok(confirmBtn);
  confirmBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(calls.some((c) => c[0] === 'kill' && c[2] === 'verifier'));

  // Retired group collapsed by default
  const retired = root.querySelector('.swarm-retired-details');
  assert.ok(retired && !retired.open);

  ctrl.dispose();
});

test('Graph tab: computeMentionGraphEdges, focusable ARIA SVG nodes, Replay Scrubber empty & populated states', () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const ctrl = createSwarmUiController({ rootEl: root, doc });

  // Empty head_seq === 0 disables entire scrubber cleanly
  ctrl.setSnapshot({ anchor: { swarm_id: 'sw-empty', head_seq: 0 }, messages: [], members: [] });
  ctrl.selectSubTab('graph');
  assert.equal(root.querySelector('#swarm-replay-prev').disabled, true);
  assert.equal(root.querySelector('#swarm-replay-play').disabled, true);
  assert.equal(root.querySelector('#swarm-replay-next').disabled, true);
  const emptySlider = root.querySelector('#swarm-replay-slider');
  assert.equal(emptySlider.disabled, true);
  assert.equal(emptySlider.getAttribute('aria-valuetext'), 'No posts yet');
  assert.equal(root.querySelector('#swarm-replay-live').disabled, true);

  // Populated graph + scrubber ARIA
  const snap = makeFixtureSnapshot();
  const g = computeMentionGraphEdges(snap.messages, snap.members, 4);
  assert.ok(g.edges.some((e) => e.from === 'coordinator' && e.to === 'case-1' && !e.isMentionAll));
  assert.ok(g.edges.some((e) => e.from === 'case-1' && e.to === 'verifier' && !e.isMentionAll));
  assert.ok(g.edges.some((e) => e.from === 'verifier' && e.isMentionAll));

  ctrl.setSnapshot(snap);
  ctrl.selectSubTab('graph');
  const slider = root.querySelector('#swarm-replay-slider');
  assert.equal(slider.disabled, false);
  assert.equal(slider.getAttribute('aria-valuemin'), '1');
  assert.equal(slider.getAttribute('aria-valuemax'), '4');
  assert.equal(slider.getAttribute('aria-valuenow'), '4');
  assert.equal(root.querySelector('#swarm-replay-live').getAttribute('aria-pressed'), 'true');

  // Step Prev -> Live becomes false, aria-valuenow updates
  root.querySelector('#swarm-replay-prev').click();
  assert.equal(root.querySelector('#swarm-replay-slider').getAttribute('aria-valuenow'), '3');
  assert.equal(root.querySelector('#swarm-replay-live').getAttribute('aria-pressed'), 'false');

  // Switch to Agent Network sub-toggle to test focusable mention-graph SVG nodes (Graph defaults to Knowledge Universe)
  const netBtn = root.querySelector('#swarm-graph-mode-network');
  assert.ok(netBtn, 'Expected #swarm-graph-mode-network toggle in Swarm Graph');
  netBtn.click();

  // Keyboard Enter selects SVG node
  const node = root.querySelector('[data-graph-node="case-1"]');
  assert.equal(node.getAttribute('role'), 'button');
  assert.equal(node.getAttribute('tabindex'), '0');
  node.dispatch('keydown', { key: 'Enter' });
  assert.equal(root.querySelector('[data-graph-node="case-1"]').getAttribute('aria-pressed'), 'true');
  assert.ok(root.querySelector('.swarm-graph-selection').textContent.includes('@case-1'));

  ctrl.dispose();
});

test('AC-NO-JARGON across all 4 Swarm sub-tabs (chrome only; raw URLs/evidence preserved)', () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot(makeFixtureSnapshot());

  for (const tab of ['overview', 'board', 'members', 'graph']) {
    ctrl.selectSubTab(tab);
    const chromeText = collectNonRawVisibleText(root).join(' ');
    assert.deepEqual(findJargonViolations(chromeText), [], `Tab "${tab}" chrome violated AC-NO-JARGON / chrome abbrev check`);
  }

  ctrl.dispose();
});

test('Scoped shortcuts, Space button guard, VALID_VIEWS order, handleGlobalEscapeKey order & resetStudioStateForTest', async () => {
  assert.deepEqual(VALID_VIEWS, ['console', 'swarm', 'universe', 'reports', 'settings']);

  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  let active = false;
  const ctrl = createSwarmUiController({ rootEl: root, doc, isViewActive: () => active });
  ctrl.setSnapshot(makeFixtureSnapshot());
  ctrl.selectSubTab('board');

  // Inactive view ignores shortcuts completely
  doc.dispatchKey('?');
  assert.equal(root.querySelector('#swarm-shortcuts-popover'), null);

  // Active view opens shortcuts on '?', ignores Space on BUTTON
  active = true;
  doc.dispatchKey('?');
  assert.ok(root.querySelector('#swarm-shortcuts-popover'));
  const btnEl = doc.createElement('button');
  const spaceOnBtn = doc.dispatchKey(' ', { target: btnEl });
  assert.equal(spaceOnBtn.defaultPrevented, false, 'Space must not hijack BUTTON');
  const spaceOnBody = doc.dispatchKey(' ', { target: doc.body });
  assert.equal(spaceOnBody.defaultPrevented, true, 'Space toggles replay on neutral focus');
  ctrl.dispose();

  // Console integration + Esc precedence + MockDOM null-guards
  const prevDoc = globalThis.document;
  const studioDoc = createMockDoc();
  for (const v of VALID_VIEWS) {
    const btn = studioDoc.createElement('button');
    btn.id = `nav-${v}`;
    btn.setAttribute('data-nav-view', v);
    studioDoc.body.appendChild(btn);
    const sec = studioDoc.createElement('section');
    sec.id = `view-${v}`;
    sec.setAttribute('data-view', v);
    sec.hidden = v !== 'console';
    studioDoc.body.appendChild(sec);
  }
  const swarmHost = studioDoc.createElement('div');
  swarmHost.id = 'swarm-view-root';
  studioDoc.getElementById('view-swarm').appendChild(swarmHost);
  const swarmBadge = studioDoc.createElement('span');
  swarmBadge.id = 'nav-badge-swarm';
  swarmBadge.hidden = true;
  swarmBadge.textContent = '0';
  studioDoc.getElementById('nav-swarm').appendChild(swarmBadge);
  const caseSearch = studioDoc.createElement('input');
  caseSearch.id = 'input-case-search';
  caseSearch.value = 'datawedge';
  studioDoc.body.appendChild(caseSearch);

  globalThis.document = studioDoc;
  try {
    resetStudioStateForTest();
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({ config: { presetId: 'custom_openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', isExternalCloud: true, originPattern: 'https://api.openai.com/*' }, apiKey: '' }),
      openRunStoreFn: async () => null,
    });
    const st = getStudioStateForTest();
    const sc = getSwarmControllerForTest();
    assert.ok(sc, 'initConsole must mount Swarm controller when #swarm-view-root exists');
    sc.setSnapshot(makeFixtureSnapshot());
    assert.equal(studioDoc.getElementById('nav-badge-swarm').textContent, '4');
    assert.equal(studioDoc.getElementById('nav-badge-swarm').hidden, false);
    st.activeView = 'swarm';
    sc.applyFilter({ query: 'buttonBar' });
    sc.openTranscriptDrawer('verifier');

    assert.equal(handleGlobalEscapeKey(), 'swarm-drawer');
    assert.equal(handleGlobalEscapeKey(), 'swarm-filter');
    assert.equal(handleGlobalEscapeKey(), 'search');
    assert.equal(handleGlobalEscapeKey(), 'noop');

    sc.reset();
    assert.equal(studioDoc.getElementById('nav-badge-swarm').textContent, '0');
    assert.equal(studioDoc.getElementById('nav-badge-swarm').hidden, true);
    resetStudioStateForTest();
    assert.equal(getSwarmControllerForTest(), null);
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
  }
});

test('Wave 2B UI polish: 0/0 threads hidden, word-boundary title, completed read-only badges & hidden redundant controls, channel filtering, 16-member non-overlapping graph, singular 1 post', () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const ctrl = createSwarmUiController({ rootEl: root, doc });

  const fullGoal = 'Run multi-agent verification with live Pause/Resume recovery across ten Zebra cases';
  const members16 = [
    { name: 'coordinator', role: 'coordinator', phase: 'RUNNING', wake_mode: 'working', workspace_mode: 'inherit', model: 'model-alpha', last_read_seq: 0, last_post_seq: 1, channels: ['*'] },
    { name: 'monitor', role: 'monitor', phase: 'RUNNING', wake_mode: 'mentions', workspace_mode: 'inherit', model: 'watchdog', last_read_seq: 0, last_post_seq: 0, channels: ['*'] },
    { name: 'verifier', role: 'verifier', phase: 'RUNNING', wake_mode: 'mentions', workspace_mode: 'branch', model: 'model-alpha', last_read_seq: 0, last_post_seq: 2, channels: ['main', 'cases'] },
    { name: 'scout', role: 'worker', phase: 'RUNNING', wake_mode: 'mentions', workspace_mode: 'inherit', model: 'scout', last_read_seq: 0, last_post_seq: 3, channels: ['main', 'evidence'] },
    ...Array.from({ length: 12 }, (_, i) => ({
      name: `case-${i + 1}`,
      role: 'worker',
      phase: 'RUNNING',
      wake_mode: 'working',
      workspace_mode: 'share',
      model: 'model-alpha',
      last_read_seq: 0,
      last_post_seq: i === 0 ? 4 : 0,
      channels: ['main', 'cases'],
    })),
  ];
  const snap = {
    anchor: { swarm_id: 'sw-completed-16', status: 'COMPLETED', head_seq: 4 },
    status: 'COMPLETED',
    readOnly: true,
    read_only: true,
    title: fullGoal.slice(0, 50), // mid-word "Pause/Resum"
    goal: fullGoal,
    members: members16,
    messages: [
      { seq: 1, agent: 'coordinator', channel: 'main', kind: 'post', text: 'Started run' },
      { seq: 2, agent: 'verifier', channel: 'cases', kind: 'post', text: '@case-1 checked' },
      { seq: 3, agent: 'scout', channel: 'evidence', kind: 'post', text: 'Prepared 10 cases' },
      { seq: 4, agent: 'case-1', channel: 'cases', kind: 'post', text: '@verifier done' },
    ],
    plan: {
      goal: fullGoal,
      tasks: [{ id: 'task-1', title: 'Review case 1', owner: 'case-1', status: 'done', seq: 4 }],
      threads: [
        { id: 'discover', label: 'Discover', status: 'done', progress: 1 },
        { id: 'lint', label: 'Docs Lint', status: 'done', progress: 1 },
        { id: 'review', label: 'Review & Verify', status: 'done', progress: 1 },
        { id: 'synthesize', label: 'Synthesize', status: 'done', progress: 1 },
      ],
    },
  };

  ctrl.setSnapshot(snap);

  // Overview: zero 0/0 threads, word-boundary goal title (no Pause/Resum)
  const ov = root.querySelector('#swarm-panel-overview');
  assert.equal(ov.textContent.includes('0/0'), false);
  const goalTitleEl = ov.querySelector('.swarm-goal-title');
  assert.ok(goalTitleEl);
  assert.equal(goalTitleEl.textContent.includes('Pause/Resum'), false);
  assert.equal(goalTitleEl.textContent, 'Run multi-agent verification with live');
  assert.ok(ov.textContent.includes('All threads closed'));
  assert.ok(ov.textContent.includes('Main work'));

  // Board: paired selects, zero unused 0-post channel chips, no NEW divider on completed readOnly Viewing as: All
  ctrl.selectSubTab('board');
  const filterSelects = root.querySelector('.swarm-filter-selects');
  assert.ok(filterSelects);
  assert.ok(filterSelects.querySelector('#swarm-board-member-filter'));
  assert.ok(filterSelects.querySelector('#swarm-board-viewer'));
  const chipNames = root.querySelectorAll('.swarm-channel-chip').map((c) => c.textContent);
  assert.ok(chipNames.includes('All'));
  assert.ok(chipNames.includes('#main'));
  assert.ok(chipNames.includes('#cases'));
  assert.ok(chipNames.includes('#evidence'));
  assert.equal(chipNames.includes('#intake'), false);
  assert.equal(chipNames.includes('#docs'), false);
  assert.equal(chipNames.includes('#patterns'), false);
  assert.equal(chipNames.includes('#review'), false);
  assert.equal(root.querySelector('.swarm-unread-divider'), null);

  // Members: Coordinator shows Completed (green pill-ok, not blue Working); workers show Standing by; redundant controls hidden
  ctrl.selectSubTab('members');
  const coordCard = root.querySelector('[data-member="coordinator"]');
  assert.ok(coordCard.textContent.includes('Completed'));
  assert.equal(coordCard.textContent.includes('Working'), false);
  assert.ok(coordCard.querySelector('.pill-ok'));
  assert.equal(coordCard.querySelector('select'), null);
  assert.equal(coordCard.querySelectorAll('button').some((b) => b.textContent === 'Switch Model'), false);
  const case1Card = root.querySelector('[data-member="case-1"]');
  assert.ok(case1Card.textContent.includes('Done'));
  assert.equal(case1Card.textContent.includes('Working'), false);
  const membersPanel = root.querySelector('#swarm-panel-members');
  assert.equal(membersPanel.querySelectorAll('button').some((b) => b.textContent === 'Export Swarm Bundle'), false);
  assert.equal(membersPanel.querySelectorAll('button').some((b) => b.textContent === 'Import Swarm Bundle'), false);

  // Graph: zero pairwise box overlap at 16 members + singular "1 post"
  const g16 = computeMentionGraphEdges(snap.messages, members16, 4, snap);
  assert.equal(g16.nodes.length, 16);
  for (let i = 0; i < g16.nodes.length; i += 1) {
    for (let j = i + 1; j < g16.nodes.length; j += 1) {
      const a = g16.nodes[i];
      const b = g16.nodes[j];
      const overlapX = Math.abs(a.x - b.x) < 96;
      const overlapY = Math.abs(a.y - b.y) < 40;
      assert.equal(overlapX && overlapY, false, `Graph nodes ${a.name} and ${b.name} overlap!`);
    }
  }
  ctrl.selectSubTab('graph');
  const netBtn16 = root.querySelector('#swarm-graph-mode-network');
  assert.ok(netBtn16, 'Expected #swarm-graph-mode-network toggle in Swarm Graph');
  netBtn16.click();
  const scoutNode = root.querySelector('[data-graph-node="scout"]');
  assert.ok(scoutNode.getAttribute('aria-label').includes('1 post,'));
  assert.ok(scoutNode.textContent.includes('1 post'));
  assert.equal(scoutNode.textContent.includes('1 posts'), false);
  // Watchdog is hidden by default (showWatchdog: false); enable to inspect monitor node
  assert.equal(root.querySelector('[data-graph-node="monitor"]'), null);
  ctrl.applyFilter({ showWatchdog: true });
  const monitorNode = root.querySelector('[data-graph-node="monitor"]');
  assert.ok(monitorNode.textContent.includes('0 posts'));

  ctrl.dispose();
});

test('Wave 2C recorded replay: clicking Preview Recorded Swarm loads real r4 Swarm across all 4 tabs', async () => {
  const doc = createMockDoc();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  let lastSnapshot = null;

  const ctrl = createSwarmUiController({
    rootEl: root,
    doc,
    onSnapshotChange: (s) => { lastSnapshot = s; },
  });

  const previewBtn = root.querySelector('#swarm-btn-preview-recorded');
  assert.ok(previewBtn);
  assert.equal(previewBtn.disabled, false);
  previewBtn.click();
  await new Promise((r) => setTimeout(r, 30));

  assert.ok(lastSnapshot, 'Preview Recorded Swarm must emit loaded snapshot');
  assert.equal(lastSnapshot.head_seq, 320);
  assert.equal(lastSnapshot.messages.length, 320);
  assert.equal(lastSnapshot.members.length, 28);
  assert.equal(lastSnapshot.plan.tasks.length, 56);
  assert.equal(lastSnapshot.plan.threads.length, 4);
  assert.equal(lastSnapshot.readOnly, true);

  // Overview: 52 of 56 worker tasks done (4 unresolved from 2 honest TIMED_OUT_RETRY cases), all 4 semantic threads, 27 team avatars (showWatchdog: false hides monitor!)
  const ovText = root.querySelector('#swarm-panel-overview').textContent;
  assert.ok(ovText.includes('52 of 56'), `Overview must show 52 of 56 tasks done, got: ${ovText.slice(0, 240)}`);
  for (const label of ['Intake & Linting', 'Case Audits', 'Blind Verification', 'Synthesis & Drafts']) {
    assert.ok(ovText.includes(label), `Overview must show semantic thread "${label}"`);
  }
  assert.equal(ovText.includes('0/0'), false, 'Overview must not show empty 0/0 threads');
  assert.equal(root.querySelectorAll('.swarm-avatar-tile-btn').length, 27, 'Overview team strip hides watchdog by default');
  assert.equal(root.querySelector('#swarm-tab-board').textContent, 'Board314 (+6)');
  assert.equal(root.querySelector('#swarm-tab-members').textContent, 'Members27 (+1 check)');

  // Board: routine heartbeats collapsed behind 1 toggle button; expanding shows all 314 visible posts (320 total minus 6 @monitor posts)
  ctrl.selectSubTab('board');
  const rutBtn = root.querySelector('.swarm-routine-toggle');
  if (rutBtn) rutBtn.click();
  assert.equal(root.querySelectorAll('.swarm-post').length, 314);
  assert.equal(root.querySelector('.swarm-unread-divider'), null);
  assert.equal(root.querySelector('#swarm-composer-input').disabled, true);

  // Members: Coordinator shows Completed (green pill-ok), redundant controls hidden
  ctrl.selectSubTab('members');
  const coordCard = root.querySelector('[data-member="coordinator"]');
  assert.ok(coordCard.textContent.includes('Completed'));
  assert.equal(coordCard.querySelector('select'), null);
  assert.equal(coordCard.querySelectorAll('button').some((b) => b.textContent === 'Switch Model'), false);

  // Graph: defaults to Knowledge Universe; switching to Agent Network shows 28 nodes (27 visible + @monitor referenced in brief #1), 28 with watchdog shown, Live #320
  ctrl.selectSubTab('graph');
  assert.ok(root.querySelector('#swarm-graph-mode-network'), 'Expected #swarm-graph-mode-network toggle');
  root.querySelector('#swarm-graph-mode-network').click();
  assert.equal(root.querySelectorAll('.swarm-graph-node').length, 28);
  ctrl.applyFilter({ showWatchdog: true });
  assert.equal(root.querySelectorAll('.swarm-graph-node').length, 28);
  assert.equal(root.querySelector('#swarm-replay-slider').getAttribute('aria-valuemax'), '320');

  ctrl.dispose();
});
