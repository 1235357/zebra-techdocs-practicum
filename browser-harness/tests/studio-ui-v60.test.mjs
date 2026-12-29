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
import {
  BUILTIN_SHOWCASE_RUN_ID,
  BUILTIN_ZEBRA_SHOWCASE_RUN,
  cloneBuiltinShowcaseRun,
} from '../extension/showcase-run.mjs';
import {
  COMET_ORBIT_PARAMS,
  UNIVERSE_CANVAS_PALETTES,
  computeKeplerCometPosition,
  createUniverseController,
} from '../extension/universe-canvas.mjs';
import {
  STUDIO_VERSION,
  VALID_VIEWS,
  formatPlainVerificationNote,
  getStudioStateForTest,
  getUniverseControllersForTest,
  initConsole,
  loadBuiltinShowcaseAction,
  renderCaseCards,
  renderExecutiveBriefDom,
  renderInstantLintResult,
  renderPatternsAndExports,
  renderUniverseNodeInspector,
  resetStudioStateForTest,
  selectUniverseNodeFromJump,
  stripDraftVerificationPrefix,
} from '../extension/console-ui.mjs';
import { LINT_SAMPLE_GUIDES, lintOfficialGuideText } from '../extension/doc-linter.mjs';
import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import { createMemoryIndexedDB } from './test-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');
const auditFixturePath = path.resolve(__dirname, '../deliverables/Zebra_EMC_Run_Audit.json');

// ---------- Minimal Interactive Mock DOM ----------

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
    this.label = '';
    this.selected = false;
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
    return el.className.split(/\s+/).includes(clsPart.slice(1)) && matchesSelector(el, `[${attrPart}`);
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
    if (insideClosedDetails && tag !== 'SUMMARY') return;

    const childClosed = tag === 'DETAILS' && !node.open && !node.hasAttribute?.('open');
    for (const child of node.childNodes || []) {
      if (childClosed) {
        if (child.nodeType === 1 && child.tagName === 'SUMMARY') walk(child, false);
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
    if (lower.includes(term.toLowerCase())) hits.push(`jargon:${term}`);
  }
  for (const acr of BANNED_VISIBLE_ACRONYMS) {
    const escaped = acr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(visibleText)) hits.push(`acronym:${acr}`);
  }
  if (checkChromeAbbrevs) {
    for (const ab of BANNED_CHROME_ABBREVIATIONS) {
      if (new RegExp(`\\b${ab}\\b`).test(visibleText)) hits.push(`chrome-abbrev:${ab}`);
    }
  }
  return hits;
}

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
    if (!voidTags.has(tag) && !full.endsWith('/>')) stack.push(el);
  }
  return root;
}

function createV60MockStudioDoc() {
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
  for (const v of VALID_VIEWS) reg('button', `nav-${v}`, { class: 'app-nav-btn', 'data-nav-view': v }, nav);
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
  reg('label', 'consent-callout-box', {}, viewConsole);
  reg('input', 'input-public-consent', { checked: false }, byId.get('consent-callout-box'));
  reg('div', 'inline-consent-prompt', { hidden: true }, viewConsole);
  reg('div', 'inline-consent-text', {}, byId.get('inline-consent-prompt'));
  reg('button', 'btn-inline-confirm-consent', {}, byId.get('inline-consent-prompt'));
  reg('section', 'quick-triage-card', {}, viewConsole);
  reg('button', 'btn-instant-lint', { text: 'Quick Guide Check (No Key)' }, viewConsole);
  reg('div', 'quick-triage-samples', {}, viewConsole);
  reg('select', 'quick-triage-product', {}, viewConsole);
  reg('input', 'quick-triage-version', {}, viewConsole);
  const titleGrp = reg('div', 'quick-triage-title-group', { hidden: true }, viewConsole);
  reg('input', 'quick-triage-title', {}, titleGrp);
  reg('textarea', 'quick-triage-question', {}, viewConsole);
  reg('div', 'err-quick-triage', { hidden: true }, viewConsole);
  reg('button', 'btn-run-quick-triage', {}, viewConsole);
  reg('button', 'btn-clear-quick-triage', {}, viewConsole);
  reg('section', 'batch-audit-card', { hidden: true }, viewConsole);
  reg('button', 'btn-load-showcase', { text: 'Explore 6-Case Verified Study' }, viewConsole);
  reg('div', 'product-chips', {}, viewConsole);
  reg('button', 'btn-launch-run', {}, viewConsole);
  reg('div', 'workbench-feedback', { hidden: true }, viewConsole);

  const lintCard = reg('section', 'instant-lint-card', { hidden: true }, viewConsole);
  reg('span', 'instant-lint-status-pill', { class: 'pill', text: 'Ready' }, lintCard);
  reg('button', 'btn-close-instant-lint', { text: 'Close' }, lintCard);
  reg('button', 'btn-lint-open-tab', { text: 'Check Open TechDocs Tab' }, lintCard);
  reg('div', 'instant-lint-samples', {}, lintCard);
  reg('div', 'instant-lint-meta', { hidden: true }, lintCard);
  reg('div', 'instant-lint-results', {}, lintCard);
  reg('button', 'btn-copy-lint-checklist', { text: 'Copy Writer Checklist' }, lintCard);

  const transportRow = reg('div', 'run-transport-row', { hidden: true }, viewConsole);
  reg('button', 'btn-pause-run', {}, transportRow);
  reg('button', 'btn-resume-run', {}, transportRow);
  reg('button', 'btn-cancel-run', {}, transportRow);
  reg('ol', 'human-stepper', {}, viewConsole);
  reg('div', 'live-progress-sentence', {}, viewConsole);
  const singleCard = reg('article', 'single-answer-card', { hidden: true }, viewConsole);
  reg('h3', 'single-answer-title', {}, singleCard);
  reg('span', 'single-answer-badge', {}, singleCard);
  reg('p', 'single-answer-body', {}, singleCard);
  reg('div', 'single-answer-guide-row', {}, singleCard);
  reg('button', 'btn-copy-single-reply', {}, singleCard);
  const miniStage = reg('div', 'mini-universe-stage', {}, viewConsole);
  reg('canvas', 'console-universe-canvas', {}, miniStage);
  reg('div', 'console-node-summary', {}, viewConsole);
  reg('button', 'btn-open-universe-view', {}, viewConsole);
  reg('button', 'btn-open-report-cta', {}, viewConsole);

  const viewUniverse = reg('section', 'view-universe', { class: 'studio-view', 'data-view': 'universe', hidden: true });
  reg('span', 'universe-counts-pill', {}, viewUniverse);
  const fullStage = reg('div', 'sky-stage', {}, viewUniverse);
  reg('canvas', 'universe-full-canvas', {}, fullStage);
  const inspector = reg('aside', 'universe-node-inspector', {}, viewUniverse);
  reg('span', 'uni-node-badge', {}, inspector);
  reg('h3', 'uni-node-title', {}, inspector);
  reg('select', 'select-uni-jump', {}, inspector);
  reg('p', 'uni-node-summary', {}, inspector);
  reg('blockquote', 'uni-node-quote', { hidden: true }, inspector);
  reg('div', 'uni-node-diff', { hidden: true }, inspector);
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
  reg('span', 'cases-sample-study-pill', { class: 'pill pill-info pill-sample', hidden: true, text: 'Sample Study' }, viewReports);
  const filterBar = reg('div', 'case-filter-bar', {}, viewReports);
  for (const f of ['ALL', 'DOCUMENTATION_REVIEW_CANDIDATE', 'NO_CHANGE_CANDIDATE', 'UNRESOLVED']) {
    reg('button', '', { 'data-case-filter': f }, filterBar);
  }
  reg('span', 'cases-pagination-info', {}, viewReports);
  reg('button', 'btn-prev-page', {}, viewReports);
  reg('button', 'btn-next-page', {}, viewReports);
  reg('div', 'cases-container', {}, viewReports);

  const viewSettings = reg('section', 'view-settings', { class: 'studio-view', 'data-view': 'settings', hidden: true });
  reg('select', 'select-provider-preset', { value: 'google_gemini' }, viewSettings);
  reg('input', 'input-api-key', { value: '' }, viewSettings);
  reg('input', 'input-base-url', { value: 'https://generativelanguage.googleapis.com/v1beta/openai' }, viewSettings);
  reg('input', 'input-model-id', { value: 'gemini-2.5-flash' }, viewSettings);
  reg('div', 'provider-alert', {}, viewSettings);
  reg('span', 'workspace-counts-pill', {}, viewSettings);
  const advDiag = reg('details', 'details-advanced-diagnostics', {}, viewSettings);
  reg('summary', '', { text: 'Advanced verification safeguards & activity log' }, advDiag);
  reg('div', 'metrics-bar', {}, advDiag);
  reg('select', 'select-retry-stage', {}, advDiag);
  reg('button', 'btn-retry-stage', {}, advDiag);
  reg('button', 'btn-append-followup', {}, advDiag);
  reg('div', 'legion-topology-svg-wrap', {}, advDiag);
  reg('div', 'dag-grid', {}, advDiag);
  reg('div', 'event-stream', {}, advDiag);
  reg('div', 'hooks-summary-strip', {}, advDiag);
  reg('div', 'hooks-inspector-grid', {}, advDiag);
  reg('div', 'hook-ledger-list', {}, advDiag);
  reg('div', 'skills-catalog-grid', {}, advDiag);

  return { doc, byId };
}

function createNoopCtx17() {
  return {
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
}

// ---------- v0.60/v0.61/v0.62 Compatibility Tests ----------

test('v1.0.0: Zero ASCII "->" across all UI/model/exporter/showcase/linter/swarm files + version parity markers', async () => {
  assert.equal(STUDIO_VERSION, '1.2.1');
  const files = [
    'harness.html',
    'console-ui.mjs',
    'universe-model.mjs',
    'universe-canvas.mjs',
    'harness-exporter.mjs',
    'showcase-run.mjs',
    'doc-linter.mjs',
    'swarm/swarm-board.mjs',
    'swarm/swarm-wake.mjs',
    'swarm/swarm-tools.mjs',
    'swarm/swarm-runtime.mjs',
    'swarm/swarm-ui.mjs',
    'swarm/swarm-recorded-run.mjs',
  ];
  const contents = await Promise.all(files.map((f) => fs.readFile(path.join(extDir, f), 'utf8')));
  const byFile = Object.fromEntries(files.map((f, i) => [f, contents[i]]));

  assert.ok(byFile['harness.html'].includes('v1.2.1'));
  assert.ok(byFile['universe-canvas.mjs'].includes('v1.2.1'));
  assert.ok(byFile['console-ui.mjs'].includes("STUDIO_VERSION = '1.2.1'"));

  const renderedHtml = byFile['harness.html']
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ');
  assert.equal(renderedHtml.includes('->'), false, 'harness.html must not render ASCII ->');

  const extractLiterals = (src) => {
    const noLineComments = src.replace(/(^|\s)\/\/.*$/gm, '');
    const out = [];
    for (const m of noLineComments.matchAll(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g)) {
      out.push(m[0]);
    }
    return out;
  };

  for (const f of files.slice(1)) {
    const bad = extractLiterals(byFile[f]).filter((lit) => lit.includes('->'));
    assert.deepEqual(bad, [], `${f} contains ASCII "->" in string literal(s): ${bad.join(', ')}`);
  }
});

test('v1.0.0: Consent-above-submit ordering, "above" prompt copy, hidden title group & contextual transport row', async () => {
  const html = await fs.readFile(path.join(extDir, 'harness.html'), 'utf8');
  const consentPos = html.indexOf('id="consent-callout-box"');
  const promptPos = html.indexOf('id="inline-consent-prompt"');
  const quickCardPos = html.indexOf('id="quick-triage-card"');
  const quickBtnPos = html.indexOf('id="btn-run-quick-triage"');
  const batchCardPos = html.indexOf('id="batch-audit-card"');
  const launchBtnPos = html.indexOf('id="btn-launch-run"');

  assert.ok(consentPos > 0 && promptPos > consentPos, 'Inline prompt must follow consent box');
  assert.ok(promptPos < quickCardPos && consentPos < quickBtnPos, 'Consent must sit above Ask & Audit submit button');
  assert.ok(promptPos < batchCardPos && consentPos < launchBtnPos, 'Consent must sit above Batch Audit submit button');
  assert.ok(html.includes('Confirm public Zebra sources above before starting.'));
  assert.match(html, /id="quick-triage-title-group"[^>]*hidden/);
  assert.match(html, /id="run-transport-row"[^>]*hidden/);
  assert.match(html, /id="instant-lint-card"[^>]*hidden/);
  assert.ok(html.includes('id="btn-load-showcase"'));
  assert.ok(html.includes('id="btn-instant-lint"'));
  assert.ok(html.includes('id="select-uni-jump"'));
  assert.ok(html.includes('id="uni-node-diff"'));
});

test('v1.0.0: Built-in showcase auto-loads on real empty IndexedDB only, keeps #run-status-pill === "Preview · Sample Study", disables mutation controls & isolates IDB', async () => {
  const { doc, byId } = createV60MockStudioDoc();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevIdb = globalThis.indexedDB;
  const prevLs = globalThis.localStorage;
  const memIdb = createMemoryIndexedDB();

  globalThis.document = doc;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: true }),
    addEventListener() {},
  };
  globalThis.localStorage = {
    _map: new Map(),
    getItem(k) { return this._map.has(k) ? this._map.get(k) : null; },
    setItem(k, v) { this._map.set(k, String(v)); },
  };
  globalThis.indexedDB = memIdb;

  try {
    // 1. Custom openRunStoreFn: returns null -> activeRun stays null (deterministic for unit tests)
    resetStudioStateForTest();
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({ config: { presetId: 'google_gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' }, apiKey: '' }),
      openRunStoreFn: async () => null,
    });
    assert.equal(getStudioStateForTest().activeRun, null, 'Custom openRunStoreFn must stay deterministic with activeRun === null');
    // Showcase option must still appear in #select-run-history even without loading
    const optsNoLoad = byId.get('select-run-history').querySelectorAll('option');
    assert.ok(optsNoLoad.some((o) => o.value === BUILTIN_SHOWCASE_RUN_ID));

    // 2. Real empty IndexedDB (no custom openRunStoreFn): auto-loads built-in 6-case showcase
    resetStudioStateForTest();
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({ config: { presetId: 'google_gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' }, apiKey: '' }),
    });

    const active = getStudioStateForTest().activeRun;
    assert.ok(active?.isBuiltinShowcase, 'Must auto-load built-in showcase on real empty IndexedDB');
    assert.equal(active.runId, BUILTIN_SHOWCASE_RUN_ID);
    assert.equal(byId.get('run-status-pill').textContent, 'Preview · Sample Study', 'Showcase must show Preview · Sample Study');
    assert.equal(byId.get('run-transport-row').hidden, true, 'Transport controls must stay hidden on showcase');
    assert.equal(byId.get('btn-retry-stage').disabled, true, 'Retry stage must be disabled on showcase');
    assert.equal(byId.get('btn-append-followup').disabled, true, 'Append followup must be disabled on showcase');
    assert.equal(byId.get('workbench-feedback').hidden, true, 'Must NOT show Analysis complete banner on showcase boot');
    assert.equal(byId.get('provider-pill').textContent, 'Set up AI Key', 'Showcase must NOT fake AI Ready without key');

    // IndexedDB must remain empty (never seeded on boot!)
    const store = await openHarnessRunStore(memIdb);
    try {
      const persisted = await store.listRuns();
      assert.equal(persisted.length, 0, 'Showcase must never be auto-written to IndexedDB');
    } finally {
      store.close();
    }

    // 3. Phantom-title guard: load sample -> type custom question -> title cleared immediately
    const sampleBtn = byId.get('quick-triage-samples').querySelector('button');
    assert.ok(sampleBtn);
    sampleBtn.click();
    assert.ok(byId.get('quick-triage-title').value.length > 0);
    byId.get('quick-triage-question').value = 'My custom StageNow question';
    byId.get('quick-triage-question').dispatchEvent('input');
    assert.equal(byId.get('quick-triage-title').value, '', 'Editing question must clear hidden sample title');

    // 4. Safe in-memory showcase review + unified UNRESOLVED Copy Reply gating across all 3 views
    const firstCard = byId.get('cases-container').querySelector('.case-card');
    assert.equal(firstCard.dataset.caseId, 'SHOW-SN-FILEMGR');
    const needsEngBtn = firstCard.querySelectorAll('button').find((b) => b.textContent === 'Needs Engineering Check');
    assert.ok(needsEngBtn, 'Must find Needs Engineering Check button');
    needsEngBtn.click();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(byId.get('studio-live-toast').hidden, false, 'In-memory review must display transient toast');
    assert.ok(byId.get('studio-live-toast').textContent.includes('this session only'));
    assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.humanReviews.length, 0, 'Frozen showcase constant must stay immutable');

    // NEEDS_ENGINEERING_CHECK preserves doc-fix classification, diffs, and partial cited reply count (with Pending Eng Check pill)
    const briefHost = byId.get('editorial-preview-summary');
    const card0 = briefHost.querySelector('[data-card-id="outcome-2-ready"]');
    assert.ok(card0.textContent.includes('2 / 6'), `Expected READY REPLIES 2 / 6 (COMPLETE), got: ${card0.textContent}`);
    assert.ok(card0.textContent.includes('+ 3 partial cited'), `Expected partial cited replies to stay 3 after NEEDS_ENGINEERING_CHECK, got: ${card0.textContent}`);
    assert.equal(briefHost.querySelectorAll('.exec-case-row').length, 0, 'Duplicate .exec-case-row removed in v1.0.2');

    const updatedCard = byId.get('cases-container').querySelectorAll('.case-card').find((c) => c.dataset.caseId === 'SHOW-SN-FILEMGR');
    assert.ok(updatedCard.textContent.includes('Pending Eng Check'), 'Expected Pending Eng Check pill');
    const cardCopyBtn = updatedCard.querySelectorAll('button').find((b) => b.textContent === 'Copy Reply');
    assert.equal(cardCopyBtn.disabled, false, 'Case card Copy Reply stays enabled under NEEDS_ENGINEERING_CHECK');

    const jumped = selectUniverseNodeFromJump('case:SHOW-SN-FILEMGR');
    assert.equal(jumped, true);
    assert.equal(byId.get('btn-uni-copy-reply').disabled, false, 'Knowledge Map inspector Copy Reply stays enabled under NEEDS_ENGINEERING_CHECK');

    // 5. #select-run-history works even when indexedDB === undefined
    globalThis.indexedDB = undefined;
    byId.get('select-run-history').value = BUILTIN_SHOWCASE_RUN_ID;
    byId.get('select-run-history').dispatchEvent('change');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(getStudioStateForTest().activeRun.isBuiltinShowcase, true);

    // 6. Contextual #run-transport-row visible on live PAUSED and RUNNING; history & showcase switches disabled during RUNNING
    for (const [liveStatus, expectSwitchDisabled] of [['PAUSED', false], ['RUNNING', true]]) {
      resetStudioStateForTest();
      const fakeLiveRun = {
        ...cloneBuiltinShowcaseRun(),
        runId: `live-${liveStatus.toLowerCase()}`,
        isBuiltinShowcase: false,
        status: liveStatus,
        currentStage: 'ANALYST',
      };
      await initConsole({
        loadPrefFn: async (_k, fb) => fb,
        loadProviderFn: async () => ({ config: { presetId: 'google_gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' }, apiKey: '' }),
        openRunStoreFn: async () => ({
          async recoverInterruptedRuns() {},
          async listRuns() { return [fakeLiveRun]; },
          close() {},
        }),
      });
      assert.equal(byId.get('run-transport-row').hidden, false, `Transport row must be visible on live ${liveStatus}`);
      assert.equal(byId.get('select-run-history').disabled, expectSwitchDisabled, `#select-run-history disabled mismatch on ${liveStatus}`);
      assert.equal(byId.get('btn-load-showcase').disabled, expectSwitchDisabled, `#btn-load-showcase disabled mismatch on ${liveStatus}`);
    }
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.indexedDB = prevIdb;
    globalThis.localStorage = prevLs;
  }
});

test('v1.0.0: Empty Executive Brief CTA, 3-item takeaways, 4-card lead order, non-contradictory Audit KPIs & merged 3-claim disclosure', async () => {
  const { doc, byId } = createV60MockStudioDoc();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    resetStudioStateForTest();

    // Empty brief renders load-showcase CTA when callback provided
    let ctaCalled = 0;
    const host = byId.get('editorial-preview-summary');
    renderExecutiveBriefDom(host, null, {
      doc,
      onLoadShowcase: () => { ctaCalled += 1; },
    });
    const ctaBtn = host.querySelector('[data-action="load-showcase"]');
    assert.ok(ctaBtn, 'Empty brief must render data-action="load-showcase" button');
    ctaBtn.click();
    assert.equal(ctaCalled, 1);

    // Real Showcase renders 3 takeaways + 4-card lead order: Patterns (2), Fixes (4), Ready Replies (2 / 6 + 3 partial), Needs Info (1)
    const showcase = cloneBuiltinShowcaseRun();
    const vm = renderExecutiveBriefDom(host, showcase, { doc });
    assert.equal(vm.readyReplyCount, 5);
    assert.equal(vm.takeaways.length, 3);
    assert.equal(host.querySelectorAll('.exec-takeaway-item').length, 3);
    assert.equal(host.querySelectorAll('.exec-hairline-cell')[0].querySelector('.exec-hairline-num').textContent, '2');
    assert.equal(host.querySelectorAll('.exec-hairline-cell')[1].querySelector('.exec-hairline-num').textContent, '4');
    assert.equal(host.querySelectorAll('.exec-hairline-cell')[2].querySelector('.exec-hairline-num').textContent, '2 / 6');
    assert.ok(host.querySelectorAll('.exec-hairline-cell')[2].textContent.includes('+ 3 partial cited'));
    assert.equal(host.querySelectorAll('.exec-hairline-cell')[3].querySelector('.exec-hairline-num').textContent, '1');
    assert.equal(host.querySelectorAll('button').length, 4, 'Must render 4 clickable phrasing-only KPI buttons');

    // Audit fixture (0 COMPLETE + 1 PARTIAL) shows non-contradictory 0 / 9 + "+ 1 partial cited" matching takeaway subtitle
    const auditRun = JSON.parse(await fs.readFile(auditFixturePath, 'utf8'));
    const auditVm = renderExecutiveBriefDom(host, auditRun, { doc });
    assert.equal(auditVm.readyReplyCount, 1);
    assert.equal(host.querySelectorAll('.exec-hairline-cell')[2].querySelector('.exec-hairline-num').textContent, '0 / 9');
    assert.ok(host.querySelectorAll('.exec-hairline-cell')[2].textContent.includes('+ 1 partial cited'));

    // Merged duplicate claim text + 3-claim upfront + .more-quotes-details
    const multiClaimRun = {
      runId: 'r-merge',
      status: 'COMPLETED_PENDING_HUMAN_REVIEW',
      humanReviews: [],
      llmLedger: [],
      caseLedger: [
        {
          id: 'Q-M1',
          title: 'Merged quote disclosure test',
          forum_url: 'urn:zebra-adhoc:Q-M1',
          edition: 'DataWedge 15.0',
          answerability: 'COMPLETE',
          finalDisposition: 'NO_CHANGE_CANDIDATE',
          cautiousAnswer: 'Use matching intent settings.',
          evidence: [
            { id: 'E1', url: 'https://techdocs.zebra.com/datawedge/15-0/a/', sectionHeading: 'Sec A' },
            { id: 'E2', url: 'https://techdocs.zebra.com/datawedge/15-0/b/', sectionHeading: 'Sec B' },
          ],
          verifiedClaims: [
            { id: 'C1', text: 'First repeated claim', citations: [{ evidenceId: 'E1', valid: true, url: 'https://techdocs.zebra.com/datawedge/15-0/a/', quote: 'Quote one' }] },
            { id: 'C2', text: '  first   repeated claim  ', citations: [{ evidenceId: 'E2', valid: true, url: 'https://techdocs.zebra.com/datawedge/15-0/b/', quote: 'Quote two' }] },
            { id: 'C3', text: 'Second distinct claim', citations: [{ evidenceId: 'E1', valid: true, url: 'https://techdocs.zebra.com/datawedge/15-0/a/', quote: 'Quote three' }] },
            { id: 'C4', text: 'Third distinct claim', citations: [{ evidenceId: 'E1', valid: true, url: 'https://techdocs.zebra.com/datawedge/15-0/a/', quote: 'Quote four' }] },
            { id: 'C5', text: 'Fourth distinct claim', citations: [{ evidenceId: 'E1', valid: true, url: 'https://techdocs.zebra.com/datawedge/15-0/a/', quote: 'Quote five' }] },
          ],
        },
      ],
    };
    renderCaseCards(multiClaimRun);
    const details = byId.get('cases-container').querySelector('.case-quotes-details');
    assert.ok(details.querySelector('summary').textContent.includes('(4)'), '5 claims with 1 duplicate must collapse to 4 distinct claims');
    const firstLiButtons = details.querySelector('.claim-list').querySelector('li').querySelectorAll('button');
    assert.equal(firstLiButtons.length, 2, 'Merged duplicate claim must preserve both distinct valid quotes');
    const moreDetails = details.querySelector('.more-quotes-details');
    assert.ok(moreDetails, 'More than 3 distinct claims must nest extras in .more-quotes-details');
    assert.ok(moreDetails.querySelector('summary').textContent.includes('Show all 4 verified quotes (1 more)'));
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
  }
});

test('v1.0.0: Knowledge Map #select-uni-jump, inline #uni-node-diff, single-source curvedLinks & Keplerian comet bounds under noopCtx', () => {
  const { doc, byId } = createV60MockStudioDoc();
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
    const showcase = cloneBuiltinShowcaseRun();
    const graph = buildKnowledgeUniverseGraph(showcase);
    assert.ok(Array.isArray(graph.curvedLinks) && graph.curvedLinks.length > 0, 'Graph must emit curvedLinks');
    getStudioStateForTest().activeRun = showcase;
    getStudioStateForTest().universeGraph = graph;

    // 1. Canvas single-source curvedLinks (no double-draw) + Keplerian comet strictly inside ring 0.94
    const noopCtx = createNoopCtx17();
    for (const [narrowW, narrowH] of [[312, 340], [332, 340], [720, 460]]) {
      const stage = doc.createElement('div');
      stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: narrowW, height: narrowH });
      const canvasEl = doc.createElement('canvas');
      canvasEl.getContext = () => noopCtx;
      stage.appendChild(canvasEl);

      const ctrl = createUniverseController(canvasEl, { compact: false });
      ctrl.setGraph(graph);
      ctrl.setActive(true);
      const st = ctrl.getState();
      assert.equal(st.lastUsedCurvedLinks, true);
      assert.equal(st.lastLinkCount, graph.curvedLinks.length, 'Must draw curvedLinks only, never double-draw edges');
      assert.ok(st.outerRingBounds.minX >= 6 && st.outerRingBounds.maxX <= narrowW - 6);
      assert.ok(st.outerRingBounds.minY >= 6 && st.outerRingBounds.maxY <= narrowH - 6);
      ctrl.destroy();
    }

    // Fallback to edges when curvedLinks absent
    const legacyGraph = { ...graph, curvedLinks: [] };
    const stageFb = doc.createElement('div');
    stageFb.getBoundingClientRect = () => ({ left: 0, top: 0, width: 640, height: 420 });
    const canvasFb = doc.createElement('canvas');
    canvasFb.getContext = () => noopCtx;
    stageFb.appendChild(canvasFb);
    const ctrlFb = createUniverseController(canvasFb, { compact: false });
    ctrlFb.setGraph(legacyGraph);
    ctrlFb.setActive(true);
    assert.equal(ctrlFb.getState().lastUsedCurvedLinks, false);
    assert.equal(ctrlFb.getState().lastLinkCount, graph.edges.length);
    ctrlFb.destroy();

    // Verify comet aphelion radius across full orbit sweep (0..2pi)
    assert.equal(COMET_ORBIT_PARAMS.a * (1 + COMET_ORBIT_PARAMS.e) < 0.94, true);
    for (let i = 0; i < 64; i++) {
      const p = computeKeplerCometPosition((i / 64) * Math.PI * 2);
      const dist = Math.hypot(p.x, p.y, p.z);
      assert.ok(dist <= 0.863, `Comet exceeded aphelion bound: ${dist}`);
    }

    // 2. #uni-node-diff populated on review candidate, cleared/hidden on NO_CHANGE_CANDIDATE
    const snNode = graph.nodes.find((n) => n.id === 'case:SHOW-SN-FILEMGR');
    assert.ok(snNode?.revisionDiff);
    renderUniverseNodeInspector(snNode);
    assert.equal(byId.get('uni-node-diff').hidden, false);
    const diffText = byId.get('uni-node-diff').textContent;
    assert.ok(diffText.includes('What TechDocs Says Today'));
    assert.ok(diffText.includes('Suggested Clearer Wording'));
    assert.ok(diffText.includes('Confirm with Engineering'));

    const dwNode = graph.nodes.find((n) => n.id === 'case:SHOW-DW-INTENT15');
    renderUniverseNodeInspector(dwNode);
    assert.equal(byId.get('uni-node-diff').hidden, true);
    assert.equal(byId.get('uni-node-diff').childNodes.length, 0);

    // 3. Re-exported formatPlainVerificationNote preserves device codes like CC600
    const note = formatPlainVerificationNote('Goldfish Reviewer counterexample: E1 on CC600 confirms C2 under G1.');
    assert.ok(note.includes('CC600'), 'Must not corrupt CC600 device code');
    assert.ok(!/independent check note verified/i.test(note));
    assert.ok(!/\bGoldfish\b/i.test(note));
    assert.ok(!/\bcounterexample\b/i.test(note));
    assert.ok(note.includes('source #1') && note.includes('claim #2') && note.includes('rule #1'));

    // 4. Wave-12 Qingzhi 2.0 / Midnight Ink 2.0 single-accent Klein canvas palette check
    assert.equal(UNIVERSE_CANVAS_PALETTES.light.ready, '#155e4a');
    assert.equal(UNIVERSE_CANVAS_PALETTES.dark.ready, '#6fc7ae');
    assert.equal(UNIVERSE_CANVAS_PALETTES.light.pattern, '#002fa7');
    assert.equal(UNIVERSE_CANVAS_PALETTES.dark.pattern, '#8ab0ff');
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('v1.0.0 (AC-NO-JARGON): Zero banned jargon/acronyms/abbreviations across showcase, #instant-lint-card, #select-uni-jump, #uni-node-diff & HTML export', async () => {
  const htmlRaw = await fs.readFile(path.join(extDir, 'harness.html'), 'utf8');
  const parsed = parseHtmlIntoDomTree(htmlRaw);
  const lintEl = parsed.querySelector('#instant-lint-card');
  lintEl.removeAttribute('hidden');
  assert.deepEqual(findJargonViolations(collectVisibleText(lintEl), { checkChromeAbbrevs: true }), []);

  const { doc, byId } = createV60MockStudioDoc();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = doc;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: true }),
    addEventListener() {},
  };
  let copiedChecklist = '';
  const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      clipboard: {
        async writeText(t) { copiedChecklist = t; },
      },
    },
  });

  try {
    resetStudioStateForTest();
    const showcase = cloneBuiltinShowcaseRun();
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({ config: { presetId: 'google_gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' }, apiKey: '' }),
      openRunStoreFn: async () => null,
    });
    await loadBuiltinShowcaseAction();

    // Check rendered Reports view + Knowledge Map inspector for every node
    byId.get('view-reports').hidden = false;
    assert.deepEqual(findJargonViolations(collectVisibleText(byId.get('view-reports'))), []);
    assert.deepEqual(findJargonViolations(collectVisibleText(byId.get('view-console'))), []);

    const graph = buildKnowledgeUniverseGraph(showcase);
    for (const node of [graph.sun, ...graph.nodes]) {
      renderUniverseNodeInspector(node);
      assert.deepEqual(
        findJargonViolations(collectVisibleText(byId.get('universe-node-inspector'))),
        [],
        `Inspector node ${node.id} violated AC-NO-JARGON`
      );
    }

    // Check #btn-instant-lint + offline samples + Copy Writer Checklist
    byId.get('btn-instant-lint').click();
    assert.equal(byId.get('instant-lint-card').hidden, false);
    for (const sample of LINT_SAMPLE_GUIDES) {
      const res = lintOfficialGuideText(sample);
      assert.ok(res.findings.length >= 1, `Expected sample ${sample.id} to flag real issue`);
      renderInstantLintResult(res, sample.label);
      assert.deepEqual(
        findJargonViolations(collectVisibleText(byId.get('instant-lint-card'))),
        [],
        `#instant-lint-card violated AC-NO-JARGON on ${sample.id}`
      );
    }
    byId.get('btn-copy-lint-checklist').click();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(copiedChecklist.includes('Quick Guide Check'), 'Must copy plain-English Markdown checklist');

    // Check standalone Editorial HTML export of 6-case showcase
    const exportedHtml = buildHarnessEditorialHtmlReport(showcase, { theme: 'klein', colorScheme: 'light' });
    assert.deepEqual(findJargonViolations(collectVisibleText(parseHtmlIntoDomTree(exportedHtml))), []);
    assert.equal(getUniverseControllersForTest().mini !== null, true);
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    if (origNavDesc) Object.defineProperty(globalThis, 'navigator', origNavDesc);
  }
});

test('v1.0.0 Round-2 Polish: compact Pattern legend, unclipped diff CSS, calm Draft pill, single Sample Study indicator & Ready Answer canvas label priority', async () => {
  const [htmlRaw, cssRaw] = await Promise.all([
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'console.css'), 'utf8'),
  ]);

  // 1. Compact Ask & Audit legend includes Pattern diamond matching View 2
  const tree = parseHtmlIntoDomTree(htmlRaw);
  const compactLegend = tree.querySelector('.universe-legend-compact');
  assert.ok(compactLegend, 'Missing .universe-legend-compact');
  assert.ok(compactLegend.querySelector('.legend-pattern'), 'Compact legend must include .legend-pattern swatch');
  assert.ok(collectVisibleText(compactLegend).includes('Pattern'), 'Compact legend must include Pattern label');
  assert.ok(htmlRaw.includes('id="cases-sample-study-pill"'), 'Missing persistent #cases-sample-study-pill in Reports header');

  // 2. CSS unclipped inspector diff, compact cards (<=2 scroll containers budget) & desktop >=1024px above-the-fold rhythm
  assert.match(cssRaw, /\.sky-quote\s*\{[\s\S]*?overflow-wrap:\s*anywhere;/);
  assert.match(cssRaw, /\.sky-inspector\s*\{[\s\S]*?padding:\s*12px 14px;[\s\S]*?gap:\s*8px;/);
  assert.match(cssRaw, /\.diff-col\s*\{[\s\S]*?padding:\s*8px 10px;[\s\S]*?font-size:\s*0\.8125rem;/);
  assert.match(cssRaw, /\.case-card\s*\{[\s\S]*?padding:\s*14px 16px;[\s\S]*?gap:\s*9px;/);
  assert.match(cssRaw, /\.reply-box\s*\{[\s\S]*?padding:\s*10px 12px;/);
  assert.match(cssRaw, /\.draft-box\s*\{[\s\S]*?padding:\s*10px 12px;/);
  assert.match(cssRaw, /@media\s*\(min-width:\s*1024px\)[\s\S]*?#instant-lint-card/);
  assert.equal(/transition\s*:[^;]*\ball\b/i.test(cssRaw), false);

  // 3. stripDraftVerificationPrefix() removes all-caps bracket prefix cleanly at display time
  const strippedRes = stripDraftVerificationPrefix(
    '[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION] Clarify Target URI.'
  );
  assert.equal(strippedRes.stripped, true);
  assert.equal(strippedRes.text, 'Clarify Target URI.');
  const plainRes = stripDraftVerificationPrefix('Already clean wording.');
  assert.equal(plainRes.stripped, false);
  assert.equal(plainRes.text, 'Already clean wording.');

  // 4. Live UI: #editorial-preview-summary hides "Analysis showcase", shows Sample Study pill;
  //    case cards persist Sample Study pill, strip noisy DRAFT prefix, and use "Needs More Info" tense.
  const { doc, byId } = createV60MockStudioDoc();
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
    const showcase = cloneBuiltinShowcaseRun();
    getStudioStateForTest().activeRun = showcase;
    const graph = buildKnowledgeUniverseGraph(showcase);
    getStudioStateForTest().universeGraph = graph;

    const briefHost = byId.get('editorial-preview-summary');
    renderExecutiveBriefDom(briefHost, showcase, { doc });
    const briefHeader = briefHost.querySelector('.exec-brief-header');
    const briefHeaderText = briefHeader.textContent;
    assert.equal(briefHeaderText.includes('Analysis showcase'), false, 'Must hide redundant "Analysis showcase" badge');
    assert.equal(
      briefHeader.querySelectorAll('.pill').some((p) => p.textContent.trim() === 'Sample Study'),
      false,
      'Standalone Sample Study badge lives on #run-status-pill only'
    );

    const liveRun = { ...cloneBuiltinShowcaseRun(), runId: 'live1234-5678', isBuiltinShowcase: false };
    renderExecutiveBriefDom(briefHost, liveRun, { doc });
    assert.ok(briefHost.querySelector('.exec-brief-header').textContent.includes('Analysis 12345678'));

    // Single Sample Study indicator policy keeps #cases-sample-study-pill & per-card badges clean
    renderCaseCards(showcase);
    assert.equal(byId.get('cases-sample-study-pill').hidden, true);
    const firstCard = byId.get('cases-container').querySelector('.case-card');
    assert.equal(firstCard.textContent.includes('Sample Study'), false, 'Case card must not repeat Sample Study badge');
    assert.equal(firstCard.textContent.includes('[DRAFT'), false, 'Case card must strip raw [DRAFT — ...] prefix');
    assert.ok(firstCard.textContent.includes('Draft · verify before publishing'));
    assert.ok(
      firstCard.querySelectorAll('button').some((b) => b.textContent === 'Needs More Info'),
      'Reviewer button must use consistent "Needs More Info" tense'
    );
    assert.equal(
      BUILTIN_ZEBRA_SHOWCASE_RUN.caseLedger[0].proposedRevisionDraft.proposedWording.startsWith('[DRAFT'),
      true,
      'Frozen showcase data must stay untouched'
    );

    // Knowledge Map inspector diff strips [DRAFT — ...] prefix and shows calm pill
    const snNode = graph.nodes.find((n) => n.id === 'case:SHOW-SN-FILEMGR');
    renderUniverseNodeInspector(snNode);
    const diffText = byId.get('uni-node-diff').textContent;
    assert.equal(diffText.includes('[DRAFT'), false, 'Inspector diff must strip raw [DRAFT — ...] prefix');
    assert.ok(diffText.includes('Draft · verify before publishing'));

    // Live (non-showcase) run hides #cases-sample-study-pill
    getStudioStateForTest().activeRun = liveRun;
    renderCaseCards(liveRun);
    assert.equal(byId.get('cases-sample-study-pill').hidden, true);

    // 5. Compact 3D canvas always labels green Ready Answer node, suppresses dense labels <500px (<=4), and shows crisp pattern labels at >=500px
    const noopCtx = createNoopCtx17();
    for (const [w, h, compact] of [[380, 260, true], [520, 320, true], [760, 460, false]]) {
      const stage = doc.createElement('div');
      stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h });
      const canvasEl = doc.createElement('canvas');
      canvasEl.getContext = () => noopCtx;
      stage.appendChild(canvasEl);

      const ctrl = createUniverseController(canvasEl, { compact });
      ctrl.setGraph(graph);
      ctrl.setActive(true);
      const st = ctrl.getState();
      const labelById = new Map(st.lastRenderedLabels.map((x) => [x.id, x.text]));

      assert.equal(labelById.get('case:SHOW-DW-INTENT15'), 'DW 15 · Intent Output', `Ready Answer node missing/wrong on w=${w}, compact=${compact}`);
      if (w < 500) {
        assert.ok(st.lastRenderedLabels.length <= 4, `Narrow viewport (<500px) must cap labels to <=4, got ${st.lastRenderedLabels.length}`);
      } else if (compact) {
        assert.equal(labelById.get('pattern:CONTRACT_TERMINOLOGY_CONSISTENCY'), 'API Key Terms');
        assert.equal(labelById.get('pattern:STATE_TROUBLESHOOTING_VERIFICATION'), 'State & Status');
        for (const lbl of st.lastRenderedLabels) {
          assert.equal(lbl.text.includes('…'), false, `Compact label truncated unexpectedly: "${lbl.text}"`);
        }
      } else {
        assert.ok(st.outerRingBounds.minX >= 6 && st.outerRingBounds.maxX <= w - 6);
        assert.ok(st.outerRingBounds.minY >= 6 && st.outerRingBounds.maxY <= h - 6);
      }
      ctrl.destroy();
    }
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});
