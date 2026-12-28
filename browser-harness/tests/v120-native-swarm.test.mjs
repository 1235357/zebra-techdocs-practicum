// Regression tests for Deliverable 2 v1.2.0:
// - Sunlit Paper 2.0 Voice B design system & static hygiene (0 CJK, pure LF, 0 rainbow bars)
// - Zero-Key First UX (popup + Instant Guide Check first-class tab + 4 sample fixtures)
// - Zero-Blank Cold Start auto-hydration & 1:1 Google /swarm UI (5-thread Overview, Members, Mention Graph replay, 3D Universe)
// - Fast Deterministic-Hybrid Live Swarm runtime (0 LLM calls for @scout/@docs/@patterns, pre-packed excerpts, blind verifier, 1-turn @writer & @coordinator synthesis)

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  LINT_RULES_VERSION,
  V120_ZERO_KEY_SAMPLES,
  extractLintInputFromHtml,
  lintOfficialGuideText,
} from '../extension/doc-linter.mjs';
import {
  STUDIO_VERSION,
  buildSanitizedDiagnosticsSnapshot,
  classifyLocalSwarmSteeringQuery,
  renderExecutiveBriefDom,
} from '../extension/console-ui.mjs';
import { buildKnowledgeUniverseGraph } from '../extension/universe-model.mjs';
import { HOOK_CATALOG_VERSION } from '../extension/harness-hooks.mjs';
import { createSwarmStore, importSwarmBundle } from '../extension/swarm/swarm-board.mjs';
import {
  buildPrepackedCaseExcerpts,
  createSwarmRuntime,
} from '../extension/swarm/swarm-runtime.mjs';
import {
  cloneRecordedSwarmBundle,
  computeMentionGraphEdges,
  createSwarmUiController,
  getMentionGraphNodeBox,
  routeMentionGraphEdge,
} from '../extension/swarm/swarm-ui.mjs';
import { openForumAuthorStore } from '../extension/forum-author-store.mjs';
import { openOfficialDocumentStore } from '../extension/official-document-store.mjs';
import { openVersionAuditStore } from '../extension/version-audit-store.mjs';
import { openSourceStore } from '../extension/source-intake-store.mjs';
import {
  createMemoryIndexedDB,
  createMemoryLocks,
  createMinimalDomDocument,
} from './test-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');
const cwsDir = path.resolve(__dirname, '../cws-release');

const CJK_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;
const UNSAFE_DOM_RE = /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b|\beval\s*\(/;

function createSwarmMockDoc() {
  class MockClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _sync(v) {
      this._set = new Set(String(v || '').split(/\s+/).filter(Boolean));
    }
    _emit() {
      this._el._className = [...this._set].join(' ');
    }
    add(...cls) { cls.forEach((c) => { if (c) this._set.add(c); }); this._emit(); }
    remove(...cls) { cls.forEach((c) => this._set.delete(c)); this._emit(); }
    toggle(c, force) {
      if (force === undefined) {
        if (this._set.has(c)) this._set.delete(c); else this._set.add(c);
      } else if (force) this._set.add(c);
      else this._set.delete(c);
      this._emit();
      return this._set.has(c);
    }
    contains(c) { return this._set.has(c); }
  }

  class MockEl {
    constructor(tag, isText = false) {
      this.tagName = String(tag || 'DIV').toUpperCase();
      this.nodeType = isText ? 3 : 1;
      this._text = '';
      this._className = '';
      this.classList = new MockClassList(this);
      this.attributes = new Map();
      this.dataset = {};
      this.style = { setProperty() {}, removeProperty() {} };
      this.children = [];
      this.childNodes = this.children;
      this.parentNode = null;
      this.listeners = new Map();
      this.hidden = false;
      this.disabled = false;
      this.value = '';
      this.open = false;
      this.scrollTop = 0;
      this.scrollHeight = 100;
      this.clientHeight = 100;
    }
    get id() { return this.attributes.get('id') || ''; }
    set id(v) { this.attributes.set('id', String(v || '')); }
    get className() { return this._className; }
    set className(v) { this._className = String(v || ''); this.classList._sync(this._className); }
    get textContent() {
      if (this.nodeType === 3) return this._text;
      if (this.children.length === 0) return this._text;
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this._text = String(v ?? '');
      this.children.length = 0;
    }
    setAttribute(k, v) {
      const sv = String(v ?? '');
      this.attributes.set(k, sv);
      if (k === 'class') this.className = sv;
      if (k === 'hidden') this.hidden = true;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = sv;
      }
    }
    getAttribute(k) {
      if (k === 'class') return this._className;
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    removeAttribute(k) {
      this.attributes.delete(k);
      if (k === 'hidden') this.hidden = false;
    }
    hasAttribute(k) {
      if (k === 'hidden') return this.hidden || this.attributes.has('hidden');
      return this.attributes.has(k);
    }
    appendChild(child) {
      if (!child) return child;
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      const idx = this.children.indexOf(ref);
      child.parentNode = this;
      if (idx < 0) this.children.push(child);
      else this.children.splice(idx, 0, child);
      return child;
    }
    get firstChild() { return this.children[0] || null; }
    addEventListener(ev, fn) {
      if (!this.listeners.has(ev)) this.listeners.set(ev, []);
      this.listeners.get(ev).push(fn);
    }
    removeEventListener(ev, fn) {
      const list = this.listeners.get(ev);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    }
    dispatchEvent(evObj) {
      const ev = typeof evObj === 'string' ? { type: evObj } : evObj;
      const list = this.listeners.get(ev.type) || [];
      for (const fn of [...list]) fn({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...ev });
    }
    click() { this.dispatchEvent({ type: 'click' }); }
    focus() {}
    scrollIntoView() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 920, height: 520 }; }
    matches(sel) {
      if (sel.startsWith('#')) return this.id === sel.slice(1);
      if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
      if (sel.startsWith('[')) {
        const m = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
        if (!m) return false;
        if (m[2] !== undefined) return this.getAttribute(m[1]) === m[2];
        return this.hasAttribute(m[1]);
      }
      return this.tagName === sel.toUpperCase();
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (ch.nodeType === 1) {
            if (ch.matches(sel)) out.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches && cur.matches(sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
  }

  const root = new MockEl('div');
  root.id = 'swarm-root';
  const doc = {
    body: new MockEl('body'),
    documentElement: new MockEl('html'),
    createElement: (tag) => new MockEl(tag, false),
    createElementNS: (_ns, tag) => new MockEl(tag, false),
    createTextNode: (txt) => {
      const t = new MockEl('#text', true);
      t._text = String(txt ?? '');
      return t;
    },
    addEventListener() {},
    removeEventListener() {},
    getElementById: (id) => root.querySelector(`#${id}`),
  };
  doc.body.appendChild(root);
  return { doc, root };
}

test('v1.2.0 Voice B design system, version parity & strict static hygiene (0 CJK, pure LF, 0 rainbow bars, 0 unsafe DOM)', async () => {
  assert.equal(STUDIO_VERSION, '1.2.0');
  assert.equal(LINT_RULES_VERSION, '1.2.0');
  assert.equal(HOOK_CATALOG_VERSION, '1.2.0');

  const manifest = JSON.parse(await fs.readFile(path.join(extDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '1.2.0');

  const tokens = JSON.parse(await fs.readFile(path.join(extDir, 'tokens/sunlit-paper.json'), 'utf8'));
  assert.equal(tokens.theme.light.sheet.$value, '#fafaf8');
  assert.equal(tokens.theme.light.elevated.$value, '#fdfdfb');
  assert.equal(tokens.theme.light.surface.$value, '#f3f3ef');
  assert.equal(tokens.theme.light.ink.$value, '#121417');
  assert.equal(tokens.theme.light.accent.$value, '#002fa7');
  assert.equal(tokens.theme.light.danger.$value, '#9e3b28');
  assert.equal(tokens.theme.light.ok.$value, '#155e4a');
  assert.equal(tokens.theme.light.warn.$value, '#7d5612');
  assert.equal(tokens.theme.light.neutral.$value, '#495163');

  const checkedFiles = [
    'popup.html',
    'popup.css',
    'popup.js',
    'harness.html',
    'console.css',
    'console-ui.mjs',
    'doc-linter.mjs',
    'universe-canvas.mjs',
    'agent-orchestrator.mjs',
    'swarm/swarm.css',
    'swarm/swarm-ui.mjs',
    'swarm/swarm-tools.mjs',
    'swarm/swarm-runtime.mjs',
    'tokens/sunlit-paper.json',
  ];

  for (const rel of checkedFiles) {
    const src = await fs.readFile(path.join(extDir, rel), 'utf8');
    assert.equal(src.includes('\r'), false, `${rel} must use pure LF`);
    assert.equal(CJK_RE.test(src), false, `${rel} must contain 0 CJK characters`);
    const codeOnly = rel.endsWith('.js') || rel.endsWith('.mjs')
      ? src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1')
      : src;
    assert.equal(UNSAFE_DOM_RE.test(codeOnly), false, `${rel} must contain 0 innerHTML/outerHTML/insertAdjacentHTML/eval`);
    if (rel.endsWith('.html')) {
      assert.equal(/\sstyle\s*=\s*"/i.test(src), false, `${rel} must contain 0 inline style="" attributes`);
    }
  }

  const popupCss = await fs.readFile(path.join(extDir, 'popup.css'), 'utf8');
  const consoleCss = await fs.readFile(path.join(extDir, 'console.css'), 'utf8');
  assert.equal(/body::before\s*\{[\s\S]*?linear-gradient/i.test(popupCss), false, 'popup.css must NOT render a 4-color rainbow gradient bar');
  assert.equal(/linear-gradient\s*\(\s*90deg[^)]*#002fa7[^)]*#9e3b28/i.test(popupCss + consoleCss), false, 'No 4-color rainbow top bar allowed');
});

test('v1.2.0 Zero-Key First UX: popup CTA, first-class Instant Guide Check mode tab & all 4 sample fixtures', async () => {
  const popupHtml = await fs.readFile(path.join(extDir, 'popup.html'), 'utf8');
  const harnessHtml = await fs.readFile(path.join(extDir, 'harness.html'), 'utf8');

  assert.ok(popupHtml.includes('Check Open Zebra Guide (No Key · 10 Rules)'));
  assert.ok(popupHtml.includes('Step-5 AI Ready · 10 Offline Rules'));
  assert.ok(popupHtml.includes('Open Swarm &amp; Map →'));
  assert.ok(popupHtml.includes('Side Panel'));

  assert.ok(harnessHtml.includes('id="mode-btn-lint"'));
  assert.ok(harnessHtml.includes('Instant Guide Check (No Key · 10 Rules)'));
  assert.ok(harnessHtml.includes('id="mode-btn-single"'));
  assert.ok(harnessHtml.includes('Ask 1 Question (AI)'));
  assert.ok(harnessHtml.includes('id="mode-btn-batch"'));
  assert.ok(harnessHtml.includes('Swarm Batch Audit (AI)'));
  assert.ok(harnessHtml.includes('id="instant-lint-quick-samples"'));

  assert.equal(V120_ZERO_KEY_SAMPLES.length, 4);
  const byId = Object.fromEntries(V120_ZERO_KEY_SAMPLES.map((s) => [s.id, s]));

  const lintSample = (sample) =>
    lintOfficialGuideText(extractLintInputFromHtml(sample.rawHtml, sample.url));

  const snRes = lintSample(byId['stagenow-mxjson-crash']);
  assert.equal(snRes.status, 'NEEDS_REVIEW');
  assert.ok(
    snRes.findings.some((f) => f.ruleId === 'git-merge-conflict-marker' && f.title.includes('CRITICAL') && f.title.includes('mxJSON')),
    'StageNow mxJSON Crash sample must flag CRITICAL inline mxJSON merge conflict'
  );

  const exRes = lintSample(byId['dw15-broken-example']);
  assert.equal(exRes.status, 'NEEDS_REVIEW');
  assert.ok(exRes.findings.some((f) => f.ruleId === 'broken-internal-anchor'));

  const enumRes = lintSample(byId['dw15-enumerate-scanners']);
  assert.equal(enumRes.status, 'NEEDS_REVIEW');
  assert.ok(enumRes.findings.some((f) => f.ruleId === 'type-declaration-mismatch'));

  const cleanRes = lintSample(byId['clean-control']);
  assert.equal(cleanRes.status, 'CLEAR');
  assert.equal(cleanRes.findings.length, 0);
});

test('v1.2.0 Zero-Blank Cold Start & 1:1 Google /swarm UI (Recorded banner, 5-thread Overview, Members Standing by, Mention Graph replay)', async () => {
  const { doc, root } = createSwarmMockDoc();
  const recordedBundle = cloneRecordedSwarmBundle();
  assert.ok(recordedBundle, 'Recorded 20-case Swarm bundle must be bundled');
  const memStore = await createSwarmStore({ inMemory: true });
  const importedRec = await importSwarmBundle(recordedBundle, { store: memStore });
  assert.equal(importedRec.ok, true, `Recorded bundle import failed: ${importedRec.error}`);
  const recorded = await memStore.getSnapshot(importedRec.data.swarmId);

  let newLiveClicked = false;
  const ctrl = createSwarmUiController({
    rootEl: root,
    store: memStore,
    doc,
    onStartNewAudit: () => { newLiveClicked = true; },
  });

  ctrl.setSnapshot(recorded);

  // 1. Calm preview banner on recorded 20-case preview with New Live Swarm -> CTA
  const previewBanner = root.querySelector('#swarm-recorded-preview-banner');
  assert.ok(previewBanner && !previewBanner.hidden, 'Recorded preview must show calm top banner');
  assert.ok(previewBanner.textContent.includes('Recorded 20-Case Swarm Audit (Preview)'));
  const newLiveBtn = root.querySelector('#swarm-btn-new-live');
  assert.ok(newLiveBtn && newLiveBtn.textContent.includes('New Live Swarm →'));
  newLiveBtn.click();
  assert.equal(newLiveClicked, true);

  // 2. Members tab shows Standing by with 0 tokens and wake mode
  const membersTab = root.querySelector('#swarm-tab-members');
  membersTab.click();
  const membersPanel = root.querySelector('#swarm-panel-members');
  assert.ok(membersPanel.textContent.includes('Standing by'));
  assert.ok(membersPanel.textContent.includes('0 tokens'));

  // 3. Graph tab supports both 3D Knowledge Universe (Balanced | Wide Map | Maximize) & Swarm Mention Graph replay scrubber
  const graphTab = root.querySelector('#swarm-tab-graph');
  graphTab.click();
  const graphPanel = root.querySelector('#swarm-panel-graph');
  assert.ok(graphPanel.textContent.includes('3D Knowledge Universe'));
  assert.ok(graphPanel.textContent.includes('Swarm Mention Graph'));
  assert.ok(graphPanel.textContent.includes('Balanced'));
  assert.ok(graphPanel.textContent.includes('Wide Map'));
  assert.ok(graphPanel.textContent.includes('Maximize'));

  const mentionBtn = root.querySelector('#swarm-graph-mode-network');
  assert.ok(mentionBtn, 'Must provide Swarm Mention Graph toggle');
  mentionBtn.click();

  const slider = root.querySelector('#swarm-replay-slider');
  const firstBtn = root.querySelector('#swarm-replay-first');
  const nextBtn = root.querySelector('#swarm-replay-next');
  const playBtn = root.querySelector('#swarm-replay-play');
  const liveBtn = root.querySelector('#swarm-replay-live');
  assert.ok(slider && firstBtn && nextBtn && playBtn && liveBtn, 'All 5 replay controls must render');

  // Verify count badges exist on weighted @mention edges
  const badgeTexts = graphPanel.querySelectorAll('.swarm-graph-edge-badge').map((b) => b.textContent);
  assert.ok(badgeTexts.length >= 1, 'Swarm Mention Graph must render weighted count badges on edges');

  // Step replay back to #1 then forward to #2 and verify live toggle restores head
  root.querySelector('#swarm-replay-first').click();
  assert.ok(graphPanel.textContent.includes('Up to #1'));
  root.querySelector('#swarm-replay-next').click();
  assert.ok(graphPanel.textContent.includes('Up to #2'));
  root.querySelector('#swarm-replay-live').click();
  assert.equal(root.querySelector('#swarm-replay-live').getAttribute('aria-pressed'), 'true');

  // 4. Verify 5-thread v1.2.0 live plan renders all 5 Google /swarm outcome threads
  const v120LiveSnap = {
    swarm_id: 'sw-v120-threads',
    title: 'DW 15.0 Enumerate Scanners Live Check',
    read_only: false,
    head_seq: 6,
    anchor: { swarm_id: 'sw-v120-threads', status: 'COMPLETED', title: 'DW 15.0 Enumerate Scanners Live Check' },
    plan: {
      goal: 'Verify DW 15.0 ENUMERATE_SCANNERS return value type declaration',
      status: 'completed',
      tasks: [
        { id: 'intake-scout', thread: 'intake', owner: 'scout', title: 'Collect & verify public sources', status: 'done' },
        { id: 'intake-docs', thread: 'lint', owner: 'docs', title: 'Run 10-rule docs linter advisories', status: 'done' },
        { id: 'case-1', thread: 'cases', owner: 'case-1', title: 'Audit DW 15.0 ENUMERATE_SCANNERS', status: 'done' },
        { id: 'verify-1', thread: 'verify', owner: 'verifier-1', title: 'Blind check DW 15.0 ENUMERATE_SCANNERS', status: 'done' },
        { id: 'synth-writer', thread: 'synthesize', owner: 'writer', title: 'Draft grounded doc edits', status: 'done' },
        { id: 'synth-patterns', thread: 'synthesize', owner: 'patterns', title: 'Synthesize root-cause patterns', status: 'done' },
      ],
      threads: [
        { id: 'intake', title: 'Intake & Fetch', taskIds: ['intake-scout'], status: 'done', progress: 1 },
        { id: 'lint', title: '10-Rule Offline Lint', taskIds: ['intake-docs'], status: 'done', progress: 1 },
        { id: 'cases', title: 'Grounded Case Analysis', taskIds: ['case-1'], status: 'done', progress: 1 },
        { id: 'verify', title: 'Blind Cold Verification', taskIds: ['verify-1'], status: 'done', progress: 1 },
        { id: 'synthesize', title: 'Pattern Synthesis', taskIds: ['synth-writer', 'synth-patterns'], status: 'done', progress: 1 },
      ],
    },
    members: [
      { name: 'coordinator', role: 'coordinator', model: 'test-model', wake_mode: 'mentions', last_post_seq: 6 },
      { name: 'scout', role: 'scout', model: 'deterministic-scout', wake_mode: 'mentions', last_post_seq: 2 },
      { name: 'docs', role: 'docs', model: 'deterministic-linter', wake_mode: 'mentions', last_post_seq: 3 },
      { name: 'case-1', role: 'worker', model: 'test-model', wake_mode: 'mentions', last_post_seq: 4 },
      { name: 'verifier-1', role: 'verifier', model: 'test-model', wake_mode: 'mentions', last_post_seq: 5 },
      { name: 'old-helper', role: 'worker', model: 'test-model', phase: 'KILLED', wake_mode: 'mentions', last_post_seq: 0 },
    ],
    messages: [
      { seq: 1, agent: 'coordinator', channel: 'main', text: '@scout Fetch official TechDocs', time: '2026-12-27 04:00:00' },
      { seq: 2, agent: 'scout', channel: 'main', text: '@coordinator Intake complete: 1 case(s) ready.', time: '2026-12-27 04:00:01' },
      { seq: 3, agent: 'docs', channel: 'main', text: '@coordinator Docs lint complete: 1 doc scan(s), 1 HIGH.', time: '2026-12-27 04:00:01' },
      { seq: 4, agent: 'case-1', channel: 'main', text: '@verifier-1 Pass-1 complete for C1 — ready for blind verification.', time: '2026-12-27 04:00:03' },
      { seq: 5, agent: 'verifier-1', channel: 'main', text: '@coordinator [done] Shard verifier-1 blind verification complete.', time: '2026-12-27 04:00:05' },
      { seq: 6, agent: 'coordinator', channel: 'main', text: '[done] Completed 1-case DataWedge 15.0 audit with 1 verified diff.', time: '2026-12-27 04:00:06' },
    ],
    meta: { executionSpans: [] },
  };
  ctrl.setSnapshot(v120LiveSnap);
  const overviewTab = root.querySelector('#swarm-tab-overview');
  overviewTab.click();
  const overviewText = root.querySelector('#swarm-panel-overview').textContent;
  for (const threadTitle of [
    'Intake & Fetch',
    '10-Rule Offline Lint',
    'Grounded Case Analysis',
    'Blind Cold Verification',
    'Pattern Synthesis',
  ]) {
    assert.ok(overviewText.includes(threadTitle), `Overview must render v1.2.0 thread "${threadTitle}"`);
  }
  assert.equal(root.querySelector('#swarm-recorded-preview-banner').hidden, true, 'Live run must hide recorded preview banner');

  // Verify collapsible Retired group in Members tab
  membersTab.click();
  const retiredText = root.querySelector('#swarm-panel-members').textContent;
  assert.ok(retiredText.includes('Retired'));
  assert.ok(retiredText.includes('old-helper'));
  ctrl.dispose();
});

test('v1.2.0 Fast Deterministic-Hybrid Live Swarm completes in <= 6 LLM calls with 0-LLM scout/docs/patterns, pre-packed excerpts, blind verifier & 1-turn coordinator synthesis', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();
  const store = createSwarmStore({ inMemory: true });
  const officialStore = await openOfficialDocumentStore(idb);
  const forumStore = await openForumAuthorStore(idb);
  const auditStore = await openVersionAuditStore(idb);
  const sourceStore = await openSourceStore(idb);

  const dwUrl = 'https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/';
  const dwHtml = `<!doctype html><html><head><title>DataWedge 15.0 ENUMERATE_SCANNERS</title></head><body>
    <h1>DataWedge 15.0</h1>
    <p>Enumerate Scanners Official API Guide for listing scanner devices.</p>
    <h2 id="returnvalues">Return Values</h2>
    <p>EXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS" EXTRA TYPE [String] returns an array of scanner bundles.</p>
    <pre>ArrayList&lt;Bundle&gt; scannerList = (ArrayList&lt;Bundle&gt;) intent.getSerializableExtra("com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS");</pre>
    <h2 id="example">Example</h2>
    <p>Send com.symbol.datawedge.api.ACTION with com.symbol.datawedge.api.ENUMERATE_SCANNERS extra.</p>
  </body></html>`;

  const llmCalls = [];
  const mockFetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith('https://techdocs.zebra.com/')) {
      return new Response(dwHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    const body = JSON.parse(String(init.body || '{}'));
    const sys = String(body.messages?.[0]?.content || '');
    const usr = (body.messages || [])
      .filter((m) => m.role === 'user')
      .map((m) => String(m.content || ''))
      .join('\n');
    llmCalls.push({
      sys,
      usr,
      hasTools: Array.isArray(body.tools) && body.tools.length > 0,
      toolChoice: body.tool_choice,
      maxTokens: body.max_tokens,
    });

    if (sys.includes('You are @case-1') || sys.includes('You are @verifier-1')) {
      if (sys.includes('You are @verifier-1')) {
        assert.equal(usr.includes('Grounded finding for'), false, 'Blind verifier Pass-1 must never receive worker findings');
      }
      assert.ok(usr.includes('Pre-packed Digest-Pinned Official Excerpts JSON:'), 'Fast-hybrid worker/verifier must receive pre-packed excerpts');
      const caseIdMatch = usr.match(/"id"\s*:\s*"([^"]+)"/);
      const cid = caseIdMatch ? caseIdMatch[1] : 'ADHOC-1';
      const preMatch = usr.match(/Pre-packed Digest-Pinned Official Excerpts JSON:\s*(\[[\s\S]*?\])\nDocs Linter/);
      let evId = 'E1';
      if (preMatch) {
        try {
          const preArr = JSON.parse(preMatch[1]);
          const rv = preArr.find((p) => String(p.facts || '').includes('RESULT_ENUMERATE_SCANNERS'));
          if (rv?.evidenceId) evId = rv.evidenceId;
        } catch {}
      }
      return new Response(
        JSON.stringify({
          model: body.model,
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
                  cautiousAnswer:
                    'On DataWedge 15.0, read RESULT_ENUMERATE_SCANNERS as ArrayList<Bundle> via getSerializableExtra rather than a String extra, per https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/#returnvalues.',
                  missingContext: 'Confirm exact Android SDK target version on device.',
                  claims: [
                    {
                      id: 'C1',
                      claim: 'Return Values declares EXTRA TYPE [String] while the code sample reads ArrayList<Bundle> via getSerializableExtra.',
                      citations: [
                        {
                          evidenceId: evId,
                          quote: 'EXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS" EXTRA TYPE [String] returns an array of scanner bundles.',
                        },
                      ],
                    },
                  ],
                  linterResponses: [
                    {
                      ruleId: 'type-declaration-mismatch',
                      evidenceId: evId,
                      verdict: 'CONFIRMED_DEFECT',
                      refutationQuote: '',
                    },
                  ],
                  counterexampleFound: false,
                  counterexampleNote: '',
                }),
              },
            },
          ],
          usage: { prompt_tokens: 420, completion_tokens: 180, total_tokens: 600 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    if (sys.includes('You are @writer')) {
      assert.equal(body.tools, undefined, '@writer must execute with tools disabled');
      assert.equal(body.tool_choice, 'none', '@writer must set tool_choice="none"');
      assert.equal(body.max_tokens, 6000, '@writer must preserve maxTokens=6000');
      const cidMatch = usr.match(/"caseId"\s*:\s*"([^"]+)"/);
      const cid = cidMatch ? cidMatch[1] : 'ADHOC-1';
      const evIdMatch = usr.match(/"defectiveEvidenceId"\s*:\s*"([^"]+)"/);
      const evId = evIdMatch ? evIdMatch[1] : 'E1';
      return new Response(
        JSON.stringify({
          model: body.model,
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
                        'EXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS" EXTRA TYPE [ArrayList<Bundle>] returns an ArrayList of Bundle objects (retrieve with getSerializableExtra()).',
                      editType: 'FIX_RETURN_DESCRIPTION',
                      engineeringVerificationQuestion:
                        'Confirm whether DataWedge 15.0 always returns ArrayList<Bundle> via getSerializableExtra on Android 13+.',
                      nonCausalityNote: '',
                      writerGuidance: 'Correct Return Values EXTRA TYPE from [String] to [ArrayList<Bundle>].',
                    },
                  ],
                }),
              },
            },
          ],
          usage: { prompt_tokens: 500, completion_tokens: 190, total_tokens: 690 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    // 1-turn @coordinator final synthesis
    assert.equal(body.tools, undefined, 'Fast-hybrid @coordinator synthesis must disable tools');
    assert.equal(body.tool_choice, 'none', 'Fast-hybrid @coordinator synthesis must pass tool_choice="none"');
    return new Response(
      JSON.stringify({
        model: body.model,
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content:
                '[done] Verified 1 DataWedge 15.0 case: confirmed type-declaration-mismatch on #returnvalues with 1 verified wording diff ready for engineering review.',
            },
          },
        ],
        usage: { prompt_tokens: 310, completion_tokens: 45, total_tokens: 355 },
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
    providerConfig: {
      presetId: 'openai_api',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4.1-mini',
    },
    apiKey: 'sk-test-v120-hybrid-key',
  });

  try {
    const res = await runtime.startAuditSwarm({
      goal: 'Verify DW 15.0 ENUMERATE_SCANNERS Return Values type declaration',
      productScope: ['datawedge'],
      officialUrls: [dwUrl],
      snapshotInputs: {
        officialSnapshots: [{ url: dwUrl, html: dwHtml }],
      },
      adHocQuestions: [
        {
          id: 'ADHOC-V120-ENUM',
          product: 'datawedge',
          version: '15.0',
          title: 'DW 15.0 ENUMERATE_SCANNERS return extra type',
          question: 'Why does DataWedge 15.0 ENUMERATE_SCANNERS say EXTRA TYPE [String] when the sample casts getSerializableExtra to ArrayList<Bundle>?',
        },
      ],
      explicitConsent: true,
      autoScoutTechDocs: false,
      fastHybrid: true,
      budget: { maxCases: 1, maxModelCalls: 24 },
    });

    assert.equal(res.ok, true, `Fast-hybrid swarm failed: ${res.error}`);
    const { snapshot, runRecord } = res.data;

    assert.equal(snapshot.anchor.status, 'completed');
    assert.ok(llmCalls.length <= 6, `Expected <= 6 LLM calls for 1-case fast-hybrid run, got ${llmCalls.length}`);
    assert.equal(llmCalls.length, 4, `Expected exact 4 LLM calls (case-1, verifier-1, writer, coordinator), got ${llmCalls.length}; msgs=${JSON.stringify(snapshot.messages.map(m => m.agent + '#' + m.channel + ':' + m.text.slice(0, 80)))}`);

    // Verify 5-thread v1.2.0 plan.json
    const threadIds = (snapshot.plan?.threads || []).map((t) => t.id);
    assert.deepEqual(threadIds, ['intake', 'lint', 'cases', 'verify', 'synthesize']);
    for (const th of snapshot.plan.threads) {
      assert.equal(th.status, 'done', `Thread "${th.id}" must finish done`);
    }

    // Verify deterministic 0-token automated spans for @scout, @docs, @patterns
    const spans = snapshot.meta?.executionSpans || [];
    for (const autoMember of ['scout', 'docs', 'patterns']) {
      const sp = spans.find((s) => s.memberName === autoMember);
      assert.ok(sp, `Expected automated executionSpan for @${autoMember}`);
      assert.equal(sp.isAutomatedCheck, true);
      assert.equal(sp.tokensUsed, 0);
    }

    // Verify Mention Graph has case-1 -> verifier-1 neutral handoff and verifier-1 -> coordinator [done]
    assert.ok(
      snapshot.messages.some((m) => m.agent === 'case-1' && m.channel === 'main' && m.text.includes('@verifier-1')),
      'case-1 must post neutral @verifier-1 handoff on #main'
    );
    assert.ok(
      snapshot.messages.some((m) => m.agent === 'verifier-1' && m.channel === 'main' && m.text.includes('@coordinator [done]')),
      'verifier-1 must report [done] to @coordinator on #main'
    );
    assert.ok(
      snapshot.messages.some((m) => m.agent === 'coordinator' && m.channel === 'main' && m.text.startsWith('[done]')),
      'coordinator must post [done] synthesis on #main'
    );

    // Verify verified diff and case disposition surfaced in runRecord
    assert.equal(runRecord.caseLedger.length, 1);
    assert.equal(runRecord.caseLedger[0].finalDisposition, 'DOCUMENTATION_REVIEW_CANDIDATE');
    assert.ok(runRecord.caseLedger[0].proposedRevisionDraft, 'Expected verified before/after draft');
    assert.equal(runRecord.writerReport.verifiedDraftCount, 1);

    // Direct helper check on buildPrepackedCaseExcerpts
    const singleDocMap = new Map([
      [
        'abc123def456',
        {
          digest: 'abc123def456',
          url: dwUrl,
          product: 'datawedge',
          edition: 'DataWedge 15.0',
          blocks: [
            { tag: 'H2', anchor: 'returnvalues', text: 'Return Values' },
            { tag: 'P', anchor: 'returnvalues', text: 'EXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS" EXTRA TYPE [String].' },
          ],
        },
      ],
    ]);
    const pre = buildPrepackedCaseExcerpts(
      { id: 'TEST-1', title: 'Enumerate Scanners', question: 'Return Values EXTRA TYPE String', candidateDocDigests: ['abc123def456'], evidence: [], hasExactEditionEvidence: true },
      singleDocMap,
      []
    );
    assert.equal(pre.length, 1);
    assert.equal(pre[0].evidenceId, 'DOC-abc123-1');
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
    sourceStore.close();
  }
});

test('v1.2.0 Mention Replay Graph routes skip-column horizontal edges around intermediate node boxes and places count pills at true quadratic Bezier midpoint', async () => {
  const { doc, root } = createSwarmMockDoc();
  const memStore = await createSwarmStore({ inMemory: true });
  const snap = {
    swarm_id: 'sw-v120-skip-col',
    title: 'Single-Worker Skip-Column Routing Test',
    read_only: false,
    head_seq: 9,
    anchor: { swarm_id: 'sw-v120-skip-col', status: 'COMPLETED', title: 'Single-Worker Skip-Column Routing Test' },
    members: [
      { name: 'coordinator', role: 'coordinator', model: 'test-model', wake_mode: 'mentions', last_post_seq: 8 },
      { name: 'scout', role: 'scout', model: 'deterministic-scout', wake_mode: 'mentions', last_post_seq: 2 },
      { name: 'docs', role: 'docs', model: 'deterministic-linter', wake_mode: 'mentions', last_post_seq: 4 },
      { name: 'patterns', role: 'patterns', model: 'deterministic-patterns', wake_mode: 'mentions', last_post_seq: 0 },
      { name: 'case-1', role: 'worker', model: 'test-model', wake_mode: 'mentions', last_post_seq: 6 },
      { name: 'verifier-1', role: 'verifier', model: 'test-model', wake_mode: 'mentions', last_post_seq: 7 },
      { name: 'writer', role: 'writer', model: 'test-model', wake_mode: 'mentions', last_post_seq: 9 },
    ],
    messages: [
      { seq: 1, agent: 'coordinator', channel: 'main', text: '@scout Collect official TechDocs', time: '2026-12-27 04:00:00' },
      { seq: 2, agent: 'scout', channel: 'main', text: '@coordinator Intake complete', time: '2026-12-27 04:00:01' },
      { seq: 3, agent: 'coordinator', channel: 'main', text: '@docs Run 10-rule lint', time: '2026-12-27 04:00:02' },
      { seq: 4, agent: 'docs', channel: 'main', text: '@coordinator Lint complete', time: '2026-12-27 04:00:03' },
      { seq: 5, agent: 'coordinator', channel: 'main', text: '@case-1 Audit C1', time: '2026-12-27 04:00:04' },
      { seq: 6, agent: 'case-1', channel: 'main', text: '@verifier-1 Ready for blind verification', time: '2026-12-27 04:00:05' },
      { seq: 7, agent: 'verifier-1', channel: 'main', text: '@coordinator [done] Verified C1', time: '2026-12-27 04:00:06' },
      { seq: 8, agent: 'coordinator', channel: 'main', text: '@writer Draft fix', time: '2026-12-27 04:00:07' },
      { seq: 9, agent: 'writer', channel: 'main', text: '@coordinator [done] Draft ready', time: '2026-12-27 04:00:08' },
    ],
    meta: { executionSpans: [] },
  };

  const graph = computeMentionGraphEdges(snap.messages, snap.members, 9, snap);
  const byName = new Map(graph.nodes.map((n) => [n.name, n]));
  const coord = byName.get('coordinator');
  const patterns = byName.get('patterns');
  const docs = byName.get('docs');
  const scout = byName.get('scout');
  const case1 = byName.get('case-1');

  assert.equal(coord.y, patterns.y, 'coordinator and patterns share centerline y');
  assert.equal(coord.y, case1.y, 'coordinator and case-1 share centerline y');
  assert.ok(Math.abs(case1.col - coord.col) > 1, 'coordinator -> case-1 must span non-adjacent columns');

  // Pure router check on coordinator -> case-1
  const skipEdge = graph.edges.find((e) => e.from === 'coordinator' && e.to === 'case-1');
  assert.ok(skipEdge, 'Expected coordinator -> case-1 edge');
  const geom = routeMentionGraphEdge(skipEdge, coord, case1, graph.nodes, {
    viewHeight: graph.viewBox.height,
    pad: 12,
  });
  assert.equal(geom.routed, true);
  assert.ok(Math.abs(geom.cy - (geom.startY + geom.endY) / 2) >= 92, 'Skip-column Bezier control point must arc >= 92px above/below');

  // Verify every sampled point on coordinator -> case-1 clears all intermediate node boxes (padded by 12px)
  const intermediateBoxes = [docs, patterns, scout].map((n) => getMentionGraphNodeBox(n));
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const u = 1 - t;
    const px = u * u * geom.startX + 2 * u * t * geom.cx + t * t * geom.endX;
    const py = u * u * geom.startY + 2 * u * t * geom.cy + t * t * geom.endY;
    for (const box of intermediateBoxes) {
      const inside =
        px >= box.x - 12 && px <= box.x + box.w + 12 &&
        py >= box.y - 12 && py <= box.y + box.h + 12;
      assert.equal(inside, false, `Bezier point (${px.toFixed(1)}, ${py.toFixed(1)}) at t=${t} must clear padded box ${JSON.stringify(box)}`);
    }
  }

  // Verify rendered SVG DOM path & count pill at exact quadratic Bezier midpoint t = 0.5
  const ctrl = createSwarmUiController({ rootEl: root, store: memStore, doc });
  ctrl.setSnapshot(snap);
  root.querySelector('#swarm-tab-graph').click();
  root.querySelector('#swarm-graph-mode-network').click();

  const edgePath = root
    .querySelectorAll('path')
    .find((p) => p.getAttribute('data-edge-from') === 'coordinator' && p.getAttribute('data-edge-to') === 'case-1');
  assert.ok(edgePath, 'Rendered SVG must include coordinator -> case-1 path');
  const dMatch = String(edgePath.getAttribute('d') || '').match(
    /^M\s+([-\d.]+)\s+([-\d.]+)\s+Q\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)$/
  );
  assert.ok(dMatch, `Expected quadratic Bezier M...Q... path, got ${edgePath.getAttribute('d')}`);
  const [, p0x, p0y, cx, cy, p1x, p1y] = dMatch.map(Number);
  const expMidX = 0.25 * p0x + 0.5 * cx + 0.25 * p1x;
  const expMidY = 0.25 * p0y + 0.5 * cy + 0.25 * p1y;

  const pillBg = root
    .querySelectorAll('circle')
    .find((c) => c.getAttribute('data-edge-from') === 'coordinator' && c.getAttribute('data-edge-to') === 'case-1');
  assert.ok(pillBg, 'Rendered SVG must include count pill circle for coordinator -> case-1');
  assert.ok(Math.abs(Number(pillBg.getAttribute('cx')) - expMidX) <= 0.2, 'Pill cx must sit at quadratic Bezier t=0.5');
  assert.ok(Math.abs(Number(pillBg.getAttribute('cy')) - expMidY) <= 0.2, 'Pill cy must sit at quadratic Bezier t=0.5');

  // Verify F-120-03 KPI alignment (0 COMPLETE + 1 PARTIAL => "0 / 1" + "+ 1 partial cited")
  const briefHost = doc.createElement('div');
  const singlePartialRun = {
    runId: 'swarm-run-partial-only',
    provenance: 'LOCAL_BROWSER_MULTI_AGENT_SWARM',
    status: 'COMPLETED',
    providerSnapshot: { model: 'gpt-4.1-mini', isExternalCloud: true },
    caseLedger: [
      {
        id: 'C1',
        title: 'DW 15.0 ENUMERATE_SCANNERS return extra type',
        product: 'datawedge',
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        answerability: 'PARTIAL',
        coreTaskAnswerability: 'PARTIAL',
        cautiousAnswer: 'Read RESULT_ENUMERATE_SCANNERS as ArrayList<Bundle>.',
        evidence: [],
        claims: [],
      },
    ],
    humanReviews: [],
    patternSummary: { patterns: [], establishedCandidatePatterns: 0, independentCrossCasePatternCount: 0, templateLineagePatternCount: 0 },
  };
  renderExecutiveBriefDom(briefHost, singlePartialRun, { doc });
  const readyCell = briefHost
    .querySelectorAll('.exec-hairline-cell')
    .find((el) => el.dataset.cardId === 'outcome-2-ready');
  assert.ok(readyCell, 'Executive summary must render outcome-2-ready cell');
  assert.ok(readyCell.textContent.includes('0 / 1'), `Expected 0 / 1 Ready Cited Replies for 0 complete + 1 partial, got: ${readyCell.textContent}`);
  assert.ok(readyCell.textContent.includes('+ 1 partial cited'), `Expected + 1 partial cited sub-label, got: ${readyCell.textContent}`);

  // Verify F-120-05 shortened Ask-1-Question placeholder in popup.html
  const popupHtml = await fs.readFile(path.join(extDir, 'popup.html'), 'utf8');
  assert.ok(popupHtml.includes('placeholder="Ask a Zebra API or setup question…"'), 'popup.html must use unclipped placeholder');

  ctrl.dispose();
});

test('v1.2.0 CWS & Firefox release artifacts & SHA256SUMS are clean and stale v1.1.0 ZIPs are absent', async () => {
  const entries = await fs.readdir(cwsDir);
  assert.equal(entries.some((f) => f.includes('v1.1.0')), false, 'Stale v1.1.0 ZIPs must be removed');
  assert.ok(entries.includes('techdocs-research-harness-v1.2.0-cws.zip'), 'Missing v1.2.0 CWS Pure ZIP');
  assert.ok(entries.includes('techdocs-research-harness-v1.2.0-firefox.zip'), 'Missing v1.2.0 Firefox MV3 ZIP');
  const sumsRaw = await fs.readFile(path.join(cwsDir, 'SHA256SUMS'), 'utf8');
  assert.equal(sumsRaw.includes('\r'), false, 'SHA256SUMS must use pure LF');
  const lines = sumsRaw.trim().split('\n');
  assert.equal(lines.length, 2, 'SHA256SUMS must contain both CWS & Firefox v1.2.0 ZIP digests');
  assert.ok(lines.some((l) => l.endsWith('techdocs-research-harness-v1.2.0-cws.zip')));
  assert.ok(lines.some((l) => l.endsWith('techdocs-research-harness-v1.2.0-firefox.zip')));
});

test('Agent Continue craft: secret-free diagnostics snapshot uses strict allowlist (zero keys/prompts)', () => {
  const snap = buildSanitizedDiagnosticsSnapshot({
    version: '1.2.0',
    siteAccessGranted: true,
    providerMode: 'google_gemini',
    storageUsedBytes: 42190,
    storageQuotaBytes: 10_000_000,
    officialDocsCount: 12,
    forumPostsCount: 18,
    savedRunsCount: 3,
    activeSwarmStatus: 'completed',
    activeSwarmMessages: 9,
    apiKey: 'sk-secret-must-not-leak',
    prompt: 'private prompt text',
  });
  const serialized = JSON.stringify(snap);
  assert.equal(snap.schema, 'zebra-techdocs-diagnostics-v1');
  assert.equal(snap.secretsIncluded, false);
  assert.equal(snap.linterRuleCount, 10);
  assert.equal(snap.siteAccessGranted, true);
  assert.equal(snap.providerMode, 'google_gemini');
  assert.equal(snap.storage.officialGuidesStored, 12);
  assert.equal(serialized.includes('sk-secret'), false);
  assert.equal(serialized.includes('private prompt'), false);
});

test('Agent Continue craft: zero-key local Swarm steering classifier routes inline HTML, URLs, vocabulary, broadcast, mxJSON, and clarifying follow-ups', () => {
  assert.equal(classifyLocalSwarmSteeringQuery('<script><<<<<<< HEAD\nvar mxJSON = {};</script>').kind, 'LINT_INLINE');
  assert.equal(classifyLocalSwarmSteeringQuery('https://techdocs.zebra.com/stagenow/5-16/csp/file/').kind, 'LINT_URL');
  assert.equal(classifyLocalSwarmSteeringQuery('@linter check Android 14 sendBroadcast vs sendOrderedBroadcast').kind, 'TOPIC_BROADCAST');
  assert.equal(classifyLocalSwarmSteeringQuery('@patterns how to remap scan key or read device serial / IMEI').kind, 'TOPIC_VOCAB');
  assert.equal(classifyLocalSwarmSteeringQuery('Where are the 103 inline mxJSON crashes?').kind, 'TOPIC_MXJSON');
  assert.equal(classifyLocalSwarmSteeringQuery('Summarize the 6 root patterns').kind, 'TOPIC_PATTERNS');
  const genNoVer = classifyLocalSwarmSteeringQuery('How do I configure DataWedge profile?');
  assert.equal(genNoVer.kind, 'TOPIC_GENERAL');
  assert.equal(genNoVer.hasVersion, false);
  const genWithVer = classifyLocalSwarmSteeringQuery('DataWedge 15 on TC52 Android 14');
  assert.equal(genWithVer.kind, 'TOPIC_GENERAL');
  assert.equal(genWithVer.hasVersion, true);
});

test('Agent Continue craft: popup.html & popup.js support 1-click gesture permission, inline sample check, and Instant Local Swarm launcher', async () => {
  const [popupHtml, popupJs, harnessHtml] = await Promise.all([
    fs.readFile(path.join(extDir, 'popup.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.js'), 'utf8'),
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
  ]);
  assert.ok(popupHtml.includes('id="btn-popup-sample-lint"'));
  assert.ok(popupHtml.includes('id="btn-popup-run-local-swarm"'));
  assert.ok(popupJs.includes('chrome.permissions.request'));
  assert.ok(popupJs.includes('V120_ZERO_KEY_SAMPLES'));
  assert.ok(popupJs.includes('runLocalSwarm=1'));
  assert.ok(harnessHtml.includes('id="settings-readiness-strip"'));
  assert.ok(harnessHtml.includes('id="btn-settings-grant-access"'));
  assert.ok(harnessHtml.includes('id="settings-storage-meter"'));
  assert.ok(harnessHtml.includes('id="btn-export-diagnostics"'));
  assert.ok(harnessHtml.includes('id="btn-clear-local-data"'));
  assert.ok(harnessHtml.includes('data-theme-choice="terracotta"'));
});

test('Knowledge Map short label preserves NuGet without CamelCase space split', () => {
  const graph = buildKnowledgeUniverseGraph({
    runId: 'test-nuget',
    status: 'COMPLETED',
    caseLedger: [
      {
        id: 'F-6625afe56a9d',
        title: 'Nuget package for MAUI EMDK 9.0 not available',
        product: 'emdk-for-xamarin',
        edition: '9.0',
        disposition: 'REVIEW_CANDIDATE',
      },
    ],
  });
  const node = graph.nodes.find((n) => n.id === 'case:F-6625afe56a9d');
  assert.ok(node, 'Expected EMDK .NET 9 NuGet node');
  assert.equal(node.shortLabel, 'EMDK .NET 9 · NuGet');
  assert.equal(node.shortLabel.includes('Nu Get'), false);
});
