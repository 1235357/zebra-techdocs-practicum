import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  BANNED_CHROME_ABBREVIATIONS,
  BANNED_VISIBLE_ACRONYMS,
  BANNED_VISIBLE_JARGON,
  buildKnowledgeUniverseGraph,
} from '../extension/universe-model.mjs';
import { buildHarnessEditorialHtmlReport } from '../extension/harness-exporter.mjs';
import { createUniverseController } from '../extension/universe-canvas.mjs';
import {
  VALID_VIEWS,
  formatPlainVerificationNote,
  getStudioStateForTest,
  getUniverseControllersForTest,
  handlePageHide,
  handlePageShow,
  initConsole,
  jumpToReportCase,
  normalizeThemeChoice,
  renderCaseCards,
  renderExecutiveBriefDom,
  renderHumanStepperDom,
  renderPatternsAndExports,
  renderSingleAnswerCardDom,
  renderUniverseNodeInspector,
  resetStudioStateForTest,
  resolveLegacyViewRoute,
} from '../extension/console-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');
const auditFixturePath = path.resolve(__dirname, '../deliverables/Zebra_EMC_Run_Audit.json');

// ---------- Deterministic Node DOM Walker for AC-NO-JARGON ----------

class TextNode {
  constructor(text) {
    this.nodeType = 3;
    this.textContent = String(text ?? '');
    this.parentNode = null;
  }
}

class DomNode {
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
    this.target = '';
    this.rel = '';
    this.open = false;
    this.width = 0;
    this.height = 0;
    this.attrs = {};
    this.dataset = {};
    this.childNodes = [];
    this.parentNode = null;
    this._listeners = new Map();
    this.scrolledIntoView = false;
  }
  get parentElement() {
    return this.parentNode;
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(v) {
    const str = String(v ?? '');
    this.childNodes = str ? [new TextNode(str)] : [];
  }
  appendChild(child) {
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  prepend(child) {
    child.parentNode = this;
    this.childNodes.unshift(child);
    return child;
  }
  removeChild(child) {
    const idx = this.childNodes.indexOf(child);
    if (idx >= 0) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
    if (k === 'open') this.open = true;
    if (k === 'hidden') this.hidden = true;
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = String(v);
    }
  }
  getAttribute(k) {
    return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
  }
  hasAttribute(k) {
    return Object.prototype.hasOwnProperty.call(this.attrs, k);
  }
  removeAttribute(k) {
    delete this.attrs[k];
    if (k === 'open') this.open = false;
    if (k === 'hidden') this.hidden = false;
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  dispatchEvent(type, ev = {}) {
    for (const fn of this._listeners.get(type) || []) fn(ev);
  }
  click() {
    if (!this.disabled) this.dispatchEvent('click', { target: this });
  }
  focus() {}
  scrollIntoView() {
    this.scrolledIntoView = true;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 420, height: 320 };
  }
  getContext() {
    return null;
  }
  classList = {
    toggle: (cls, force) => {
      const parts = new Set(this.className.split(/\s+/).filter(Boolean));
      if (force === true) parts.add(cls);
      else if (force === false) parts.delete(cls);
      else if (parts.has(cls)) parts.delete(cls);
      else parts.add(cls);
      this.className = [...parts].join(' ');
    },
  };
  querySelectorAll(sel) {
    const out = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child instanceof DomNode) {
          if (matchesSelector(child, sel)) out.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
}

function matchesSelector(el, selector) {
  const s = selector.trim();
  if (s.includes(' ')) {
    const parts = s.split(/\s+/);
    return matchesSelector(el, parts[parts.length - 1]);
  }
  if (s.startsWith('#')) return el.id === s.slice(1);
  if (s.startsWith('.') && s.includes('[')) {
    const [clsPart, attrPart] = s.split('[');
    return (
      el.className.split(/\s+/).includes(clsPart.slice(1)) &&
      matchesSelector(el, `[${attrPart}`)
    );
  }
  if (s.startsWith('.')) return el.className.split(/\s+/).includes(s.slice(1));
  if (s.startsWith('[') && s.endsWith(']')) {
    const [attr, rawVal] = s.slice(1, -1).split('=');
    const val = rawVal?.replace(/^"|"$/g, '');
    const camel = attr.replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (val === undefined) return el.hasAttribute(attr) || Object.prototype.hasOwnProperty.call(el.dataset, camel);
    return el.getAttribute(attr) === val || el.dataset[camel] === val;
  }
  if (s.includes('.')) {
    const [tag, cls] = s.split('.');
    return el.tagName === tag.toUpperCase() && el.className.split(/\s+/).includes(cls);
  }
  return el.tagName === s.toUpperCase();
}

// Deterministic visible text collector matching §2.6 item 1:
// skips hidden subtrees, <script>/<style>, non-<summary> children of closed <details>, and <input>/<textarea> values.
function collectVisibleText(root) {
  const chunks = [];
  const walk = (node, insideClosedDetails = false) => {
    if (!node) return;
    if (node.nodeType === 3) {
      if (!insideClosedDetails) chunks.push(node.textContent);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'DIALOG') {
      return;
    }
    if (node.hidden || node.hasAttribute?.('hidden')) return;
    if (node.getAttribute?.('data-raw-evidence') === 'true' || node.dataset?.rawEvidence === 'true') return;
    if (insideClosedDetails && tag !== 'SUMMARY') return;

    const childClosed = tag === 'DETAILS' && !node.open && !node.hasAttribute?.('open');
    for (const child of node.childNodes || []) {
      if (childClosed) {
        if (child.nodeType === 1 && child.tagName === 'SUMMARY') {
          walk(child, false);
        }
      } else {
        walk(child, false);
      }
    }
  };
  walk(root, false);
  return chunks.join(' ').replace(/\s+/g, ' ').trim();
}

function findJargonViolations(visibleText, { checkChromeAbbrevs = false } = {}) {
  const hits = [];
  const lower = visibleText.toLowerCase();
  for (const term of BANNED_VISIBLE_JARGON) {
    if (lower.includes(term.toLowerCase())) {
      hits.push(`jargon:${term}`);
    }
  }
  for (const acr of BANNED_VISIBLE_ACRONYMS) {
    const escaped = acr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(visibleText)) {
      hits.push(`acronym:${acr}`);
    }
  }
  if (checkChromeAbbrevs) {
    for (const ab of BANNED_CHROME_ABBREVIATIONS) {
      if (new RegExp(`\\b${ab}\\b`).test(visibleText)) {
        hits.push(`chrome-abbrev:${ab}`);
      }
    }
  }
  return hits;
}

// Parse real static HTML into DomNode tree so collectVisibleText inspects actual harness.html markup
function parseHtmlIntoDomTree(htmlText) {
  const cleaned = String(htmlText)
    .replace(/<!doctype[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const root = new DomNode('ROOT', null);
  const stack = [root];
  const voidTags = new Set(['META', 'LINK', 'INPUT', 'BR', 'HR', 'IMG', 'AREA', 'BASE', 'COL', 'SOURCE']);
  const tokenRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>|([^<]+)/g;
  let m;
  while ((m = tokenRe.exec(cleaned))) {
    const parent = stack[stack.length - 1];
    if (m[3] !== undefined) {
      const decoded = m[3]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
      parent.appendChild(new TextNode(decoded));
      continue;
    }
    const full = m[0];
    const tag = m[1].toUpperCase();
    const attrStr = m[2] || '';
    if (full.startsWith('</')) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const el = new DomNode(tag, null);
    for (const am of attrStr.matchAll(/([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
      const k = am[1].toLowerCase();
      const v = am[2] ?? am[3] ?? '';
      el.setAttribute(k, v);
    }
    parent.appendChild(el);
    if (!voidTags.has(tag) && !full.endsWith('/>')) {
      stack.push(el);
    }
  }
  return root;
}

function createFullMockStudioDoc() {
  const byId = new Map();
  const doc = {
    hidden: false,
    documentElement: null,
    body: null,
    createElement(tag) {
      return new DomNode(tag, doc);
    },
    createElementNS(_ns, tag) {
      return new DomNode(tag, doc);
    },
    createTextNode(text) {
      return new TextNode(text);
    },
    getElementById(id) {
      return byId.get(id) || null;
    },
    querySelectorAll(sel) {
      return doc.body.querySelectorAll(sel);
    },
    querySelector(sel) {
      return doc.body.querySelector(sel);
    },
    _docListeners: new Map(),
    addEventListener(type, fn) {
      if (!this._docListeners.has(type)) this._docListeners.set(type, []);
      this._docListeners.get(type).push(fn);
    },
    dispatchDocEvent(type, ev = {}) {
      for (const fn of this._docListeners.get(type) || []) fn(ev);
    },
  };
  doc.documentElement = new DomNode('html', doc);
  doc.body = new DomNode('body', doc);
  doc.documentElement.appendChild(doc.body);

  const reg = (tag, id, attrs = {}, parent = doc.body) => {
    const el = new DomNode(tag, doc);
    if (id) {
      el.id = id;
      byId.set(id, el);
    }
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.className = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = Boolean(v);
      else if (k === 'hidden') el.hidden = Boolean(v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v);
    }
    parent.appendChild(el);
    return el;
  };

  const topbar = reg('header', 'app-topbar', { class: 'app-topbar' });
  reg('div', 'studio-brand-mark', {}, topbar);
  reg('button', 'provider-pill', { class: 'pill pill-btn' }, topbar);
  reg('span', 'run-status-pill', { class: 'pill' }, topbar);
  reg('button', 'btn-open-full-tab', { text: '↗ Full View' }, topbar);

  const nav = reg('nav', 'app-nav', { class: 'app-nav' });
  for (const v of VALID_VIEWS) {
    reg('button', `nav-${v}`, { class: 'app-nav-btn', 'data-nav-view': v }, nav);
  }
  reg('span', 'nav-badge-cases', { hidden: true }, nav);
  reg('div', 'studio-live-toast', { class: 'studio-toast', hidden: true });

  const viewConsole = reg('section', 'view-console', { class: 'studio-view', 'data-view': 'console' });
  reg('section', 'active-tab-context-bar', {}, viewConsole);
  reg('span', 'active-tab-kind-pill', { hidden: true }, viewConsole);
  reg('span', 'active-tab-summary', {}, viewConsole);
  reg('button', 'btn-active-tab-cta', { hidden: true }, viewConsole);
  reg('button', 'btn-detect-open-tab', {}, viewConsole);
  reg('button', 'mode-btn-single', {}, viewConsole);
  reg('button', 'mode-btn-batch', {}, viewConsole);
  reg('section', 'quick-triage-card', {}, viewConsole);
  reg('section', 'batch-audit-card', { hidden: true }, viewConsole);
  reg('select', 'quick-triage-product', {}, viewConsole);
  reg('div', 'quick-triage-samples', {}, viewConsole);
  reg('input', 'quick-triage-version', {}, viewConsole);
  reg('input', 'quick-triage-title', {}, viewConsole);
  reg('textarea', 'quick-triage-question', {}, viewConsole);
  reg('div', 'err-quick-triage', { hidden: true }, viewConsole);
  reg('button', 'btn-run-quick-triage', {}, viewConsole);
  reg('button', 'btn-clear-quick-triage', {}, viewConsole);
  reg('div', 'product-chips', {}, viewConsole);
  reg('input', 'input-public-consent', { checked: false }, viewConsole);
  reg('label', 'consent-callout-box', {}, viewConsole);
  reg('div', 'inline-consent-prompt', { hidden: true }, viewConsole);
  reg('button', 'btn-inline-confirm-consent', {}, viewConsole);
  reg('div', 'workbench-feedback', { hidden: true }, viewConsole);
  reg('button', 'btn-launch-run', {}, viewConsole);
  reg('ol', 'human-stepper', {}, viewConsole);
  reg('div', 'live-progress-sentence', {}, viewConsole);
  const singleCard = reg('article', 'single-answer-card', { hidden: true }, viewConsole);
  reg('h3', 'single-answer-title', {}, singleCard);
  reg('span', 'single-answer-badge', {}, singleCard);
  reg('p', 'single-answer-body', {}, singleCard);
  reg('div', 'single-answer-guide-row', {}, singleCard);
  reg('button', 'btn-copy-single-reply', {}, singleCard);
  const miniStage = reg('div', 'mini-universe-stage', { class: 'mini-universe-stage' }, viewConsole);
  reg('canvas', 'console-universe-canvas', {}, miniStage);
  reg('div', 'console-node-summary', {}, viewConsole);
  reg('button', 'btn-open-universe-view', {}, viewConsole);
  reg('button', 'btn-open-report-cta', {}, viewConsole);

  const viewUniverse = reg('section', 'view-universe', { class: 'studio-view', 'data-view': 'universe', hidden: true });
  reg('span', 'universe-counts-pill', {}, viewUniverse);
  const fullStage = reg('div', 'sky-stage', { class: 'sky-stage' }, viewUniverse);
  reg('canvas', 'universe-full-canvas', {}, fullStage);
  const inspector = reg('aside', 'universe-node-inspector', {}, viewUniverse);
  reg('span', 'uni-node-badge', {}, inspector);
  reg('h3', 'uni-node-title', {}, inspector);
  reg('p', 'uni-node-summary', {}, inspector);
  reg('blockquote', 'uni-node-quote', { hidden: true }, inspector);
  reg('button', 'btn-uni-copy-reply', { hidden: true }, inspector);
  reg('a', 'link-uni-guide', { hidden: true }, inspector);
  reg('button', 'btn-uni-jump-report', { hidden: true }, inspector);
  reg('button', 'btn-uni-open-reports', { hidden: true }, inspector);

  const viewReports = reg('section', 'view-reports', { class: 'studio-view', 'data-view': 'reports', hidden: true });
  reg('select', 'select-run-history', {}, viewReports);
  reg('div', 'editorial-preview-summary', {}, viewReports);
  reg('div', 'analytics-charts-wrap', {}, viewReports);
  reg('div', 'pattern-summary-container', {}, viewReports);
  const rawMdDetails = reg('details', 'details-raw-markdown', {}, viewReports);
  reg('summary', '', { text: 'View Markdown Source' }, rawMdDetails);
  reg('pre', 'markdown-report-preview', {}, rawMdDetails);
  const filterBar = reg('div', 'case-filter-bar', {}, viewReports);
  for (const f of ['ALL', 'DOCUMENTATION_REVIEW_CANDIDATE', 'NO_CHANGE_CANDIDATE', 'UNRESOLVED']) {
    reg('button', '', { 'data-case-filter': f }, filterBar);
  }
  reg('span', 'cases-pagination-info', {}, viewReports);
  reg('button', 'btn-prev-page', {}, viewReports);
  reg('button', 'btn-next-page', {}, viewReports);
  reg('div', 'cases-container', {}, viewReports);

  const viewSettings = reg('section', 'view-settings', { class: 'studio-view', 'data-view': 'settings', hidden: true });
  reg('select', 'select-provider-preset', { value: 'campus_c3dgx0' }, viewSettings);
  reg('input', 'input-api-key', { value: '' }, viewSettings);
  reg('input', 'input-base-url', { value: 'http://c3dgx0.cs.northwestern.edu:8000/v1' }, viewSettings);
  reg('input', 'input-model-id', { value: 'nvidia/Qwen3.8-Flash-Next-FP4-Local' }, viewSettings);
  reg('div', 'provider-alert', {}, viewSettings);
  const appearanceCard = reg('div', 'settings-appearance-card', {}, viewSettings);
  reg('button', 'btn-scheme-light', { 'data-scheme-choice': 'light', text: 'Clear Paper (Light)' }, appearanceCard);
  reg('button', 'btn-scheme-dark', { 'data-scheme-choice': 'dark', text: 'Night Ink (Dark)' }, appearanceCard);
  for (const [slug, lbl] of [
    ['klein', 'Klein Blue'],
    ['orange', 'Safety Orange'],
    ['lime', 'Citron Lime'],
    ['yellow', 'Bauhaus Yellow'],
  ]) {
    reg('button', `swatch-${slug}`, { 'data-theme-choice': slug, text: lbl }, appearanceCard);
  }
  reg('span', 'workspace-counts-pill', {}, viewSettings);
  const advDiag = reg('details', 'details-advanced-diagnostics', {}, viewSettings);
  reg('summary', '', { text: 'Advanced verification safeguards & activity log' }, advDiag);
  reg('div', 'metrics-bar', {}, advDiag);
  reg('select', 'select-retry-stage', {}, advDiag);
  reg('div', 'legion-topology-svg-wrap', {}, advDiag);
  reg('div', 'dag-grid', {}, advDiag);
  reg('div', 'event-stream', {}, advDiag);
  reg('div', 'hooks-summary-strip', {}, advDiag);
  reg('div', 'hooks-inspector-grid', {}, advDiag);
  reg('div', 'hook-ledger-list', {}, advDiag);
  reg('div', 'skills-catalog-grid', {}, advDiag);

  return { doc, byId };
}

// ---------- Tests ----------

test('AC-03 (AC-NO-JARGON): Static harness.html, live rendered Zebra_EMC_Run_Audit.json views, and HTML export have ZERO banned jargon/acronyms', async () => {
  const [htmlRaw, auditRaw] = await Promise.all([
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
    fs.readFile(auditFixturePath, 'utf8'),
  ]);
  const auditRun = JSON.parse(auditRaw);

  // 1. Static harness.html across all 4 primary views (unhiding each view independently while keeping closed <details> closed)
  const parsedTree = parseHtmlIntoDomTree(htmlRaw);
  const topbar = parsedTree.querySelector('.app-topbar');
  const appNav = parsedTree.querySelector('.app-nav');
  const appearanceCard = parsedTree.querySelector('#settings-appearance-card');
  assert.ok(topbar && appNav && appearanceCard, 'Must parse topbar, nav, and appearance card');

  assert.deepEqual(
    findJargonViolations(collectVisibleText(topbar), { checkChromeAbbrevs: true }),
    [],
    'Topbar must have zero jargon, acronyms, or chrome abbreviations'
  );
  assert.deepEqual(
    findJargonViolations(collectVisibleText(appNav), { checkChromeAbbrevs: true }),
    [],
    'Primary nav must have zero jargon, acronyms, or chrome abbreviations'
  );
  assert.deepEqual(
    findJargonViolations(collectVisibleText(appearanceCard), { checkChromeAbbrevs: true }),
    [],
    'Appearance card must use full accent names (no SW/KB/MG/FR)'
  );

  for (const vid of ['view-console', 'view-swarm', 'view-universe', 'view-reports', 'view-settings']) {
    const sec = parsedTree.querySelector(`#${vid}`);
    assert.ok(sec, `Missing #${vid} in harness.html`);
    sec.removeAttribute('hidden');
    const visible = collectVisibleText(sec);
    assert.deepEqual(
      findJargonViolations(visible),
      [],
      `Static #${vid} visible text violated AC-NO-JARGON`
    );
  }

  // 2. Live rendered MockDOM populated with REAL Read-Only Zebra_EMC_Run_Audit.json!
  const { doc, byId } = createFullMockStudioDoc();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    resetStudioStateForTest();
    renderHumanStepperDom(byId.get('human-stepper'), byId.get('live-progress-sentence'), auditRun, doc);
    renderPatternsAndExports(auditRun);
    renderCaseCards(auditRun);
    const graph = buildKnowledgeUniverseGraph(auditRun);
    for (const node of [graph.sun, ...graph.nodes]) {
      renderUniverseNodeInspector(node);
      assert.deepEqual(
        findJargonViolations(collectVisibleText(byId.get('universe-node-inspector'))),
        [],
        `Universe inspector node "${node.id}" violated AC-NO-JARGON`
      );
    }

    byId.get('view-reports').hidden = false;
    assert.deepEqual(
      findJargonViolations(collectVisibleText(byId.get('view-reports'))),
      [],
      'Live rendered Reports view with Zebra_EMC_Run_Audit.json violated AC-NO-JARGON'
    );
    assert.deepEqual(
      findJargonViolations(collectVisibleText(byId.get('view-console'))),
      [],
      'Live rendered Ask & Audit view violated AC-NO-JARGON'
    );
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
  }

  // 3. Standalone HTML editorial report export on real Zebra_EMC_Run_Audit.json
  const exportedHtml = buildHarnessEditorialHtmlReport(auditRun, { theme: 'klein', colorScheme: 'light' });
  const exportTree = parseHtmlIntoDomTree(exportedHtml);
  assert.deepEqual(
    findJargonViolations(collectVisibleText(exportTree)),
    [],
    'buildHarnessEditorialHtmlReport violated AC-NO-JARGON on Zebra_EMC_Run_Audit.json'
  );
});

test('AC-02: resolveLegacyViewRoute maps legacy overview/skills/workspace on startup and hashchange, plus theme migration', async () => {
  assert.deepEqual(resolveLegacyViewRoute('overview'), { view: 'console', openAdvancedDiagnostics: false });
  assert.deepEqual(resolveLegacyViewRoute('#skills'), { view: 'settings', openAdvancedDiagnostics: true });
  assert.deepEqual(resolveLegacyViewRoute('workspace'), { view: 'settings', openAdvancedDiagnostics: false });
  assert.deepEqual(resolveLegacyViewRoute('universe'), { view: 'universe', openAdvancedDiagnostics: false });
  assert.deepEqual(resolveLegacyViewRoute('unknown-tab'), { view: 'console', openAdvancedDiagnostics: false });

  assert.equal(normalizeThemeChoice('swiss'), 'klein');
  assert.equal(normalizeThemeChoice('magazine'), 'terracotta');
  assert.equal(normalizeThemeChoice('forest'), 'celadon');
  assert.equal(normalizeThemeChoice('yellow'), 'ochre');

  // Verify live hashchange listener redirects #skills -> settings and opens #details-advanced-diagnostics
  const { doc, byId } = createFullMockStudioDoc();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevIdb = globalThis.indexedDB;
  const winListeners = new Map();
  globalThis.document = doc;
  globalThis.indexedDB = undefined;
  globalThis.window = {
    location: { hash: '#overview', search: '' },
    matchMedia: () => ({ matches: true }),
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
  };
  resetStudioStateForTest();
  try {
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({ config: { presetId: 'campus_c3dgx0', baseUrl: 'http://c3dgx0.cs.northwestern.edu:8000/v1', model: 'm' }, apiKey: '' }),
      openRunStoreFn: async () => null,
    });
    assert.equal(getStudioStateForTest().activeView, 'console');
    assert.equal(byId.get('details-advanced-diagnostics').open, false);

    // Fire hashchange to legacy #skills
    globalThis.window.location.hash = '#skills';
    for (const fn of winListeners.get('hashchange') || []) fn();
    assert.equal(getStudioStateForTest().activeView, 'settings');
    assert.equal(byId.get('details-advanced-diagnostics').open, true, 'Legacy #skills redirect must open #details-advanced-diagnostics');

    // Non-duplicate toast must remain hidden on startup & view switches
    assert.equal(byId.get('studio-live-toast').hidden, true, 'Toast must stay hidden until transient notice');
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.indexedDB = prevIdb;
  }
});

test('AC-02: Strict single-active-canvas RAF lifecycle, ResizeObserver disconnect & bfcache pagehide/pageshow reactivation', async () => {
  const { doc, byId } = createFullMockStudioDoc();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevIdb = globalThis.indexedDB;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;
  const prevRO = globalThis.ResizeObserver;

  let nextRafId = 1;
  const activeRafs = new Set();
  let roCreated = 0;
  let roDisconnected = 0;

  globalThis.requestAnimationFrame = () => {
    const id = nextRafId++;
    activeRafs.add(id);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    activeRafs.delete(id);
  };
  globalThis.ResizeObserver = class MockRO {
    constructor() {
      roCreated += 1;
    }
    observe() {}
    disconnect() {
      roDisconnected += 1;
    }
  };
  globalThis.document = doc;
  globalThis.indexedDB = undefined;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
  };

  resetStudioStateForTest();
  try {
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({ config: { presetId: 'campus_c3dgx0', baseUrl: 'http://c3dgx0.cs.northwestern.edu:8000/v1', model: 'm' }, apiKey: '' }),
      openRunStoreFn: async () => null,
    });

    const { mini, full } = getUniverseControllersForTest();
    assert.ok(mini && full, 'Both mini and full universe controllers must initialize');
    assert.equal(roCreated, 2, 'ResizeObserver created for both stages');

    // On View 1 (console): ONLY mini canvas active (1 RAF max)
    assert.equal(mini.getState().isActive, true);
    assert.equal(full.getState().isActive, false);
    assert.equal(activeRafs.size, 1, 'Exactly one active RAF on console view');

    // Switch to View 2 (universe): mini stops, full starts synchronously
    byId.get('nav-universe').click();
    assert.equal(mini.getState().isActive, false);
    assert.equal(full.getState().isActive, true);
    assert.equal(activeRafs.size, 1, 'Exactly one active RAF on universe view');

    // Switch to View 3 (reports): BOTH stop (0 RAF)
    byId.get('nav-reports').click();
    assert.equal(mini.getState().isActive, false);
    assert.equal(full.getState().isActive, false);
    assert.equal(activeRafs.size, 0, 'Zero active RAFs on reports view');

    // Return to universe, test bfcache persisted pagehide -> pause without destroy, pageshow -> reactivate
    byId.get('nav-universe').click();
    assert.equal(activeRafs.size, 1);
    handlePageHide({ persisted: true });
    assert.equal(activeRafs.size, 0, 'Persisted pagehide must cancel RAF');
    assert.equal(full.getState().destroyed, false, 'Persisted pagehide must not destroy controller');

    handlePageShow({ persisted: true }, { onRestore: () => {} });
    assert.equal(full.getState().isActive, true, 'Persisted pageshow must reactivate visible canvas');
    assert.equal(activeRafs.size, 1);

    // Non-persisted pagehide destroys both controllers and disconnects ResizeObservers
    handlePageHide({ persisted: false });
    assert.equal(activeRafs.size, 0);
    assert.equal(roDisconnected, 2, 'Non-persisted pagehide must disconnect both ResizeObservers');
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.indexedDB = prevIdb;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
    globalThis.ResizeObserver = prevRO;
  }
});

test('AC-02: Single-question answer card citation gating, 5-step stepper & Knowledge Map jump-to-report pagination', async () => {
  const { doc, byId } = createFullMockStudioDoc();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = doc;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: true }),
    addEventListener() {},
  };

  try {
    resetStudioStateForTest();

    // 1. 5-step stepper renders 5 human steps
    const stepResult = renderHumanStepperDom(
      byId.get('human-stepper'),
      byId.get('live-progress-sentence'),
      {
        status: 'RUNNING',
        currentStage: 'TECHDOCS_SCOUT',
        stages: {
          PLANNER: { status: 'COMPLETED' },
          COLLECTOR: { status: 'COMPLETED' },
          TECHDOCS_SCOUT: { status: 'RUNNING' },
        },
      },
      doc
    );
    assert.equal(stepResult.steps.length, 5);
    assert.equal(stepResult.steps[0].state, 'done');
    assert.equal(stepResult.steps[1].state, 'active');

    // 2. #btn-copy-single-reply disabled without verified citation, enabled with verified citation
    const unverifiedRun = {
      runId: 'r-unv',
      status: 'COMPLETED_PENDING_HUMAN_REVIEW',
      humanReviews: [],
      llmLedger: [],
      caseLedger: [
        {
          id: 'ADHOC-unv',
          title: 'Question without exact guide',
          forum_url: 'urn:zebra-adhoc:ADHOC-unv',
          edition: 'Unknown',
          answerability: 'INSUFFICIENT',
          finalDisposition: 'UNRESOLVED',
          cautiousAnswer: 'Need device details.',
          evidence: [],
          verifiedClaims: [],
        },
      ],
    };
    renderSingleAnswerCardDom(byId.get('single-answer-card'), unverifiedRun, { doc });
    assert.equal(byId.get('single-answer-card').hidden, false);
    assert.equal(byId.get('btn-copy-single-reply').disabled, true, 'Copy Reply must stay disabled without verified citations');

    const verifiedRun = {
      runId: 'r-ver',
      status: 'COMPLETED_PENDING_HUMAN_REVIEW',
      humanReviews: [],
      llmLedger: [],
      caseLedger: [
        {
          id: 'ADHOC-ver',
          title: 'DataWedge 14.0 Intent Output setup',
          forum_url: 'urn:zebra-adhoc:ADHOC-ver',
          edition: 'DataWedge 14.0',
          answerability: 'COMPLETE',
          finalDisposition: 'NO_CHANGE_CANDIDATE',
          cautiousAnswer: 'Enable Broadcast intent in Intent Output.',
          evidence: [{ id: 'E1', url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/', sectionHeading: 'Intent Output' }],
          verifiedClaims: [
            {
              id: 'C1',
              text: 'Broadcast intent delivers payloads.',
              citations: [{ evidenceId: 'E1', valid: true, url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/', quote: 'Broadcast intent delivers scan payloads.' }],
            },
          ],
        },
      ],
    };
    renderSingleAnswerCardDom(byId.get('single-answer-card'), verifiedRun, { doc });
    assert.equal(byId.get('btn-copy-single-reply').disabled, false, 'Copy Reply must enable when verified citation exists');

    // 3. Knowledge Map Jump to Full Report Card: default pageSize=10 keeps Q-7 on page 0; explicit pageSize=5 paginates Q-7 to page 1
    const multiRun = {
      runId: 'r-multi',
      status: 'COMPLETED_PENDING_HUMAN_REVIEW',
      humanReviews: [],
      llmLedger: [],
      caseLedger: Array.from({ length: 7 }, (_, i) => ({
        id: `Q-${i + 1}`,
        title: `Question ${i + 1}`,
        forum_url: `https://developer.zebra.com/content/q-${i + 1}`,
        edition: 'DataWedge 14.0',
        answerability: 'COMPLETE',
        finalDisposition: 'NO_CHANGE_CANDIDATE',
        cautiousAnswer: 'Clear in TechDocs.',
        evidence: [],
        verifiedClaims: [],
      })),
    };
    getStudioStateForTest().activeRun = multiRun;
    getStudioStateForTest().caseFilter = 'DOCUMENTATION_REVIEW_CANDIDATE';
    getStudioStateForTest().casePage = 0;

    const jumpedDefault = jumpToReportCase('Q-7');
    assert.equal(jumpedDefault, true);
    assert.equal(getStudioStateForTest().activeView, 'reports');
    assert.equal(getStudioStateForTest().caseFilter, 'ALL');
    assert.equal(getStudioStateForTest().casePage, 0, 'With default casePageSize=10, 7th case lands on page index 0');

    getStudioStateForTest().casePageSize = 5;
    getStudioStateForTest().caseFilter = 'DOCUMENTATION_REVIEW_CANDIDATE';
    getStudioStateForTest().casePage = 0;
    const jumped = jumpToReportCase('Q-7');
    assert.equal(jumped, true);
    assert.equal(getStudioStateForTest().casePage, 1, 'With casePageSize=5, 7th case must land on page index 1');
    const card7 = byId.get('cases-container').querySelector('.case-card[data-case-id="Q-7"]');
    assert.ok(card7, 'Page 2 must render Q-7 card');
    assert.equal(card7.scrolledIntoView, true, 'Target card must be scrolled into view');

    // 4. Standalone createUniverseController works safely in Node MockDOM with null 2D context
    const ctrl = createUniverseController(byId.get('universe-full-canvas'));
    ctrl.setGraph(buildKnowledgeUniverseGraph(multiRun));
    ctrl.setActive(true);
    ctrl.zoomIn();
    ctrl.zoomOut();
    ctrl.fitView();
    ctrl.resetTilt();
    assert.equal(ctrl.getState().isActive, true);
    ctrl.destroy();
    assert.equal(ctrl.getState().destroyed, true);
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('V59 visual craft fixes (VIS-03, VIS-05..09): legend, hub CTA, dark color-scheme, multi-quote buttons, plain verification note & narrow 380px ring fit', async () => {
  const [htmlRaw, cssRaw, auditRaw] = await Promise.all([
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'console.css'), 'utf8'),
    fs.readFile(auditFixturePath, 'utf8'),
  ]);
  const auditRun = JSON.parse(auditRaw);

  // V59-VIS-03: #select-run-history expands cleanly with right chevron padding
  assert.ok(cssRaw.includes('.btn-row #select-run-history'), 'console.css must size #select-run-history cleanly');
  assert.ok(cssRaw.includes('padding-inline-end: 34px'), '#select-run-history must reserve space for native dropdown chevron');

  // V59-VIS-05: Both full and compact Knowledge Map legends present and 100% jargon-free
  const parsedTree = parseHtmlIntoDomTree(htmlRaw);
  const legends = parsedTree.querySelectorAll('.universe-legend');
  assert.equal(legends.length, 2, 'Both Ask & Audit mini map and Knowledge Map must render a visible legend');
  for (const leg of legends) {
    const legText = collectVisibleText(leg);
    assert.ok(legText.includes('Ready Answer') && legText.includes('Suggested Doc Fix') && legText.includes('Held for Version Check'));
    assert.deepEqual(findJargonViolations(legText, { checkChromeAbbrevs: true }), []);
  }

  // V59-VIS-07: Explicit light/dark color-scheme + checkbox accent-color
  assert.match(cssRaw, /:root\s*\{[\s\S]*?color-scheme:\s*light;/, ':root must set explicit color-scheme: light');
  assert.match(cssRaw, /:root\[data-scheme="dark"\]\s*\{[\s\S]*?color-scheme:\s*dark;/, 'Dark scheme root must set explicit color-scheme: dark');
  assert.match(cssRaw, /input\[type="checkbox"\][\s\S]*?accent-color:\s*var\(--brand\);/, 'Checkboxes must set accent-color: var(--brand)');

  // V59-VIS-06 & V59-VIS-08: Root hub hides Copy Reply and shows Open Report & Replies; multi-quote buttons differentiated; plain Verification Note
  const { doc, byId } = createFullMockStudioDoc();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    resetStudioStateForTest();
    getStudioStateForTest().activeRun = auditRun;
    const graph = buildKnowledgeUniverseGraph(auditRun);
    getStudioStateForTest().universeGraph = graph;

    renderUniverseNodeInspector(graph.sun);
    assert.equal(byId.get('btn-uni-copy-reply').hidden, true, 'Root hub must hide No Verified Reply button');
    assert.equal(byId.get('btn-uni-open-reports').hidden, false, 'Root hub must show Open Report & Replies CTA when analysis has questions');

    const qNode = graph.nodes.find((n) => n.kind === 'question');
    assert.ok(qNode, 'Live graph must include a question node');
    renderUniverseNodeInspector(qNode);
    assert.equal(byId.get('btn-uni-copy-reply').hidden, false, 'Question node must show Copy Reply button');
    assert.equal(byId.get('btn-uni-open-reports').hidden, true, 'Question node must hide root Open Report & Replies CTA');

    // Multi-citation claim buttons & plain-English Verification Note
    const multiCitRun = {
      runId: 'r-multicit',
      status: 'COMPLETED_PENDING_HUMAN_REVIEW',
      humanReviews: [],
      llmLedger: [],
      caseLedger: [
        {
          id: 'Q-MC1',
          title: 'Multi-citation claim check',
          forum_url: 'urn:zebra-adhoc:Q-MC1',
          edition: 'DataWedge 14.0',
          answerability: 'COMPLETE',
          finalDisposition: 'NO_CHANGE_CANDIDATE',
          cautiousAnswer: 'Enable Intent Output in profile settings.',
          gateReason: 'Goldfish Reviewer counterexample: E1 confirms Intent Output applies to Profile0.',
          evidence: [
            { id: 'E1', url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/', sectionHeading: 'Intent Output' },
            { id: 'E2', url: 'https://techdocs.zebra.com/datawedge/14-0/guide/profiles/', sectionHeading: 'Profiles' },
          ],
          verifiedClaims: [
            {
              id: 'C1',
              text: 'Intent Output sends broadcast intents.',
              citations: [
                { evidenceId: 'E1', valid: true, url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/', quote: 'Broadcast intent' },
                { evidenceId: 'E2', valid: true, url: 'https://techdocs.zebra.com/datawedge/14-0/guide/profiles/', quote: 'Profile0 applies' },
              ],
            },
          ],
        },
      ],
    };
    renderCaseCards(multiCitRun);
    const quoteBtns = byId
      .get('cases-container')
      .querySelector('.claim-list')
      .querySelectorAll('button')
      .map((b) => b.textContent);
    assert.deepEqual(quoteBtns, ['Inspect Quote 1', 'Inspect Quote 2'], 'Multi-quote claim must label buttons distinctly');

    const noteText = formatPlainVerificationNote('Goldfish Reviewer counterexample: E1 confirms C1 under G2.');
    assert.equal(/\bcounterexample\b/i.test(noteText), false, 'Verification Note must not leak internal "counterexample"');
    assert.equal(/\bE\d+\b/.test(noteText), false, 'Verification Note must not leak raw E1 evidence IDs');
    assert.ok(noteText.includes('source #1'), 'Verification Note must convert E1 to readable source #1');

    // V59-VIS-09: Narrow 380px & 360px canvas keeps outer orbitR=0.94 dashed ring strictly inside canvas padding
    const noopCtx = {
      save() {},
      restore() {},
      setTransform() {},
      clearRect() {},
      fillRect() {},
      createRadialGradient() {
        return { addColorStop() {} };
      },
      beginPath() {},
      closePath() {},
      arc() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      fill() {},
      stroke() {},
      setLineDash() {},
      measureText(t) {
        return { width: String(t || '').length * 6 };
      },
      fillText() {},
    };
    for (const [narrowW, narrowH] of [
      [332, 340],
      [312, 340],
    ]) {
      const stage = doc.createElement('div');
      stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: narrowW, height: narrowH });
      const canvasEl = doc.createElement('canvas');
      canvasEl.getContext = () => noopCtx;
      stage.appendChild(canvasEl);
      const narrowCtrl = createUniverseController(canvasEl, { compact: false });
      narrowCtrl.setGraph(graph);
      narrowCtrl.setActive(true);
      const b = narrowCtrl.getState().outerRingBounds;
      assert.ok(b, `Expected outerRingBounds on ${narrowW}x${narrowH}`);
      assert.ok(
        b.minX >= 6 && b.maxX <= narrowW - 6 && b.minY >= 6 && b.maxY <= narrowH - 6,
        `Outer dashed ring clipped at ${narrowW}x${narrowH}: ${JSON.stringify(b)}`
      );
      narrowCtrl.destroy();
    }
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
  }
});
