import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  STUDIO_ART_PALETTES,
  createBrandMarkSvg,
  createHalftoneArtSvg,
  createUiIconSvg,
} from '../extension/studio-art.mjs';
import {
  ANALYTICS_BAR_PALETTES,
  STORAGE_PUBLIC_CONSENT_KEY,
  STUDIO_VERSION,
  computeWorkspaceCountsSummary,
  getStudioStateForTest,
  handlePageHide,
  handlePageShow,
  initConsole,
  renderExecutiveBriefDom,
  renderMetricsBarDom,
  resetStudioStateForTest,
  resolveUnknownStageName,
  stageVisualPalette,
} from '../extension/console-ui.mjs';
import { UNIVERSE_CANVAS_PALETTES } from '../extension/universe-canvas.mjs';
import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import { createMemoryIndexedDB } from './test-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');

// ---------- WCAG 2.1 sRGB Contrast Utilities ----------

function parseHexColor(hex) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  assert.match(clean, /^[0-9a-fA-F]{6}$/, `Expected 6-digit hex color, got "${hex}"`);
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = parseHexColor(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function extractCssRuleVars(cssText, selectorRegex) {
  const vars = {};
  const match = cssText.match(selectorRegex);
  assert.ok(match, `Missing CSS token block matching ${selectorRegex}`);
  const body = match[1];
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
}

function resolveCssTokenMap(cssText, theme, scheme) {
  const base = extractCssRuleVars(cssText, /:root\s*\{([\s\S]*?)\n  \}/);
  const darkBase =
    scheme === 'dark'
      ? extractCssRuleVars(cssText, /:root\[data-scheme="dark"\]\s*\{([\s\S]*?)\n  \}/)
      : {};
  const themeLight =
    theme !== 'klein'
      ? extractCssRuleVars(cssText, new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([\\s\\S]*?)\\n  \\}`))
      : {};
  const themeDark =
    theme !== 'klein' && scheme === 'dark'
      ? extractCssRuleVars(
          cssText,
          new RegExp(`:root\\[data-theme="${theme}"\\]\\[data-scheme="dark"\\]\\s*\\{([\\s\\S]*?)\\n  \\}`)
        )
      : {};

  const merged = { ...base, ...darkBase, ...themeLight, ...themeDark };
  const resolved = {};
  const resolveVal = (val, depth = 0) => {
    if (depth > 8) return val;
    const m = /^var\((--[a-z0-9-]+)\)$/i.exec(String(val || '').trim());
    if (!m) return String(val || '').trim();
    return resolveVal(merged[m[1]], depth + 1);
  };
  for (const [k, v] of Object.entries(merged)) {
    resolved[k] = resolveVal(v);
  }
  return resolved;
}

// ---------- Minimal Interactive Mock DOM ----------

class MockTextNode {
  constructor(text) {
    this.textContent = String(text ?? '');
    this.parentNode = null;
  }
}

class MockElement {
  constructor(tagName, ownerDocument) {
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
    this.attrs = {};
    this.dataset = {};
    this.childNodes = [];
    this.parentNode = null;
    this._listeners = new Map();
    this.focused = false;
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(v) {
    const str = String(v ?? '');
    this.childNodes = str ? [new MockTextNode(str)] : [];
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
  remove() {
    this.parentNode?.removeChild(this);
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
    if (k === 'open') this.open = true;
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
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  dispatchEvent(type, event = {}) {
    const list = this._listeners.get(type) || [];
    for (const fn of list) fn(event);
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent('click', { target: this });
  }
  focus() {
    this.focused = true;
  }
  scrollIntoView() {}
  close() {
    this.open = false;
    delete this.attrs.open;
  }
  querySelectorAll(selector) {
    const matches = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child instanceof MockElement) {
          if (matchesSimpleSelector(child, selector)) matches.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return matches;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function matchesSimpleSelector(el, sel) {
  const s = sel.trim();
  if (s.startsWith('#')) return el.id === s.slice(1);
  if (s.startsWith('.')) return el.className.split(/\s+/).includes(s.slice(1));
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1);
    const [attr, rawVal] = inner.split('=');
    const val = rawVal?.replace(/^"|"$/g, '');
    if (val === undefined) {
      const camel = attr.replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      return el.hasAttribute(attr) || Object.prototype.hasOwnProperty.call(el.dataset, camel);
    }
    return el.getAttribute(attr) === val;
  }
  if (s.includes(' ')) {
    const parts = s.split(/\s+/);
    return matchesSimpleSelector(el, parts[parts.length - 1]);
  }
  if (s.includes('.')) {
    const [tag, cls] = s.split('.');
    return el.tagName === tag.toUpperCase() && el.className.split(/\s+/).includes(cls);
  }
  return el.tagName === s.toUpperCase();
}

function createStudioMockDom() {
  const byId = new Map();
  const doc = {
    hidden: false,
    documentElement: null,
    body: null,
    createElement(tag) {
      return new MockElement(tag, doc);
    },
    createElementNS(_ns, tag) {
      return new MockElement(tag, doc);
    },
    createTextNode(text) {
      return new MockTextNode(text);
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
  doc.documentElement = new MockElement('html', doc);
  doc.body = new MockElement('body', doc);
  doc.documentElement.appendChild(doc.body);

  const register = (tag, id, attrs = {}) => {
    const el = new MockElement(tag, doc);
    if (id) {
      el.id = id;
      byId.set(id, el);
    }
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.className = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = Boolean(v);
      else if (k === 'hidden') el.hidden = Boolean(v);
      else el.setAttribute(k, v);
    }
    doc.body.appendChild(el);
    return el;
  };

  for (const v of ['console', 'universe', 'reports', 'settings']) {
    register('button', `nav-${v}`, { class: 'app-nav-btn', 'data-nav-view': v });
    register('section', `view-${v}`, { class: 'studio-view', 'data-view': v, hidden: v !== 'console' });
  }
  register('button', 'btn-scheme-light', { class: 'scheme-btn', 'data-scheme-choice': 'light' });
  register('button', 'btn-scheme-dark', { class: 'scheme-btn', 'data-scheme-choice': 'dark' });
  for (const th of ['klein', 'orange', 'lime', 'yellow']) {
    register('button', `swatch-${th}`, { class: 'swatch-btn', 'data-theme-choice': th });
  }
  register('div', 'studio-brand-mark');
  register('button', 'provider-pill', { class: 'pill pill-btn' });
  register('span', 'run-status-pill', { class: 'pill' });
  register('div', 'metrics-bar');
  register('div', 'studio-live-toast', { hidden: true });
  register('section', 'active-tab-context-bar');
  register('span', 'active-tab-kind-pill', { hidden: true });
  register('span', 'active-tab-summary');
  register('button', 'btn-active-tab-cta', { hidden: true });
  register('button', 'btn-detect-open-tab');
  register('button', 'mode-btn-single');
  register('button', 'mode-btn-batch');
  register('section', 'quick-triage-card');
  register('section', 'batch-audit-card', { hidden: true });
  register('div', 'product-chips');
  register('select', 'quick-triage-product');
  register('div', 'quick-triage-samples');
  register('input', 'quick-triage-version');
  register('input', 'quick-triage-title');
  register('textarea', 'quick-triage-question');
  register('div', 'err-quick-triage', { hidden: true });
  register('button', 'btn-run-quick-triage');
  register('button', 'btn-clear-quick-triage');
  register('select', 'select-retry-stage');
  register('select', 'select-provider-preset', { value: 'campus_c3dgx0' });
  register('input', 'input-base-url', { value: 'http://c3dgx0.cs.northwestern.edu:8000/v1' });
  register('input', 'input-model-id', { value: 'nvidia/Qwen3.8-Flash-Next-FP4-Local' });
  register('input', 'input-api-key', { value: '' });
  register('input', 'input-public-consent', { checked: false });
  register('label', 'consent-callout-box');
  register('div', 'inline-consent-prompt', { hidden: true });
  register('button', 'btn-inline-confirm-consent');
  register('div', 'workbench-feedback', { hidden: true });
  register('button', 'btn-launch-run');
  register('div', 'provider-alert');
  register('ol', 'human-stepper');
  register('div', 'live-progress-sentence');
  register('article', 'single-answer-card', { hidden: true });
  register('div', 'legion-topology-svg-wrap');
  register('div', 'analytics-charts-wrap');
  register('details', 'details-advanced-diagnostics');
  register('dialog', 'quote-inspector-modal');

  return { doc, byId };
}

// ---------- Preserved v0.58 Invariants Updated for v0.61.0 ----------

test('AC-02: MV3 CSP hygiene, v0.61.0 DOM IDs, studio-art exports & Emil CSS motion rules', async () => {
  assert.equal(STUDIO_VERSION, '0.61.0');
  assert.equal(STORAGE_PUBLIC_CONSENT_KEY, 'zebra_studio_public_consent_v1');

  const [html, css, uiJs, artJs, canvasJs] = await Promise.all([
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'console.css'), 'utf8'),
    fs.readFile(path.join(extDir, 'console-ui.mjs'), 'utf8'),
    fs.readFile(path.join(extDir, 'studio-art.mjs'), 'utf8'),
    fs.readFile(path.join(extDir, 'universe-canvas.mjs'), 'utf8'),
  ]);

  assert.ok(html.includes('v0.61.0'), 'harness.html must carry literal v0.61.0 marker');
  assert.ok(css.includes('v0.61.0'), 'console.css header must show v0.61.0');
  assert.ok(!/\sstyle\s*=/i.test(html), 'harness.html must contain zero inline style="" attributes');
  for (const [name, src] of [
    ['console-ui.mjs', uiJs],
    ['studio-art.mjs', artJs],
    ['universe-canvas.mjs', canvasJs],
  ]) {
    assert.ok(!/\.innerHTML\b/.test(src), `${name} must contain zero innerHTML`);
    assert.ok(!/setAttribute\(\s*['"]style['"]/i.test(src), `${name} must not set style attributes`);
  }

  const requiredIds = [
    'active-tab-context-bar',
    'active-tab-kind-pill',
    'active-tab-summary',
    'btn-active-tab-cta',
    'btn-detect-open-tab',
    'mode-btn-single',
    'mode-btn-batch',
    'quick-triage-card',
    'quick-triage-samples',
    'quick-triage-product',
    'quick-triage-version',
    'quick-triage-title',
    'quick-triage-question',
    'btn-run-quick-triage',
    'consent-callout-box',
    'inline-consent-prompt',
    'btn-inline-confirm-consent',
    'workbench-feedback',
    'human-stepper',
    'single-answer-card',
    'console-universe-canvas',
    'universe-full-canvas',
    'universe-node-inspector',
    'editorial-preview-summary',
    'details-raw-markdown',
    'markdown-report-preview',
    'heading-cases',
    'details-custom-endpoint',
    'details-advanced-diagnostics',
    'app-version-note',
  ];
  for (const id of requiredIds) {
    assert.ok(html.includes(`id="${id}"`), `Missing required DOM ID #${id} in harness.html`);
  }

  // Raw markdown <details> starts collapsed
  assert.match(
    html,
    /<details id="details-raw-markdown" class="advanced-details">\s*<summary>View Markdown Source<\/summary>/,
    'Raw markdown preview must be wrapped inside collapsed #details-raw-markdown'
  );

  // Emil motion & responsive CSS checks
  assert.equal(/transition\s*:[^;]*\ball\b/i.test(css), false, 'Zero transition: all allowed in console.css');
  assert.equal(/transition\s*:[^;]*\bbackground\s+/i.test(css), false, 'Zero transition: background shorthand allowed in console.css');
  assert.ok(css.includes('cubic-bezier(0.23, 1, 0.32, 1)'), 'Must use Emil ease-out curve');
  assert.ok(css.includes('150ms var(--ease-out)'), 'Must use 150ms Emil transition duration');
  assert.ok(css.includes('transform: scale(0.98)'), 'Must apply tactile :active scale(0.98)');
  assert.ok(css.includes('@media (hover: hover) and (pointer: fine)'), 'Must guard pointer hover styles');
  assert.ok(css.includes(':where(button, .btn):where(:hover:not(:disabled))'), 'Base hover must have zero specificity');
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'Must preserve reduced-motion support');
  assert.ok(css.includes('@media (forced-colors: active)'), 'Must preserve forced-colors support');
  assert.ok(css.includes('max-inline-size: min(230px, 100%)'), 'Select inside .btn-row must bound width cleanly');
  assert.ok(css.includes('overflow-wrap: anywhere'), 'Links and alert boxes must wrap long URLs without horizontal overflow');

  assert.equal(STUDIO_ART_PALETTES.ikb.bg, '#002FA7');
  assert.equal(STUDIO_ART_PALETTES.orange.bg, '#FF6B35');
  assert.equal(STUDIO_ART_PALETTES.lime.bg, '#C5E803');
  assert.equal(STUDIO_ART_PALETTES.yellow.bg, '#FFD500');

  const { doc } = createStudioMockDom();
  for (const icon of ['bolt', 'clipboard', 'compass', 'universe', 'settings', 'expand', 'copy']) {
    const svg = createUiIconSvg(icon, 16, doc);
    assert.equal(svg.tagName, 'SVG');
    assert.ok(svg.childNodes.length >= 1, `Icon ${icon} must render SVG paths`);
  }
  assert.equal(createBrandMarkSvg(24, doc).tagName, 'SVG');
  assert.equal(createHalftoneArtSvg('ikb', doc).tagName, 'SVG');
});

test('AC-02: Pinned WCAG 2.1 AA contrast matrix passes across all 8 (klein|orange|lime|yellow) × (light|dark) modes, --status-* & 3D canvas palettes', async () => {
  const css = await fs.readFile(path.join(extDir, 'console.css'), 'utf8');
  const themes = ['klein', 'orange', 'lime', 'yellow'];
  const schemes = ['light', 'dark'];

  for (const theme of themes) {
    for (const scheme of schemes) {
      const t = resolveCssTokenMap(css, theme, scheme);
      const label = `${theme}/${scheme}`;

      for (const fgKey of ['--ink', '--text-body', '--text-muted', '--brand']) {
        for (const bgKey of ['--ground', '--paper', '--paper-2', '--brand-soft']) {
          const ratio = contrastRatio(t[fgKey], t[bgKey]);
          assert.ok(
            ratio >= 4.5,
            `[${label}] Text pair ${fgKey} (${t[fgKey]}) on ${bgKey} (${t[bgKey]}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`
          );
        }
      }

      for (const bgKey of ['--brand', '--brand-hover']) {
        const ratio = contrastRatio(t['--brand-on'], t[bgKey]);
        assert.ok(
          ratio >= 4.5,
          `[${label}] --brand-on (${t['--brand-on']}) on ${bgKey} (${t[bgKey]}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`
        );
      }

      const schemeBtnRatio = contrastRatio(t['--paper'], t['--ink']);
      assert.ok(
        schemeBtnRatio >= 4.5,
        `[${label}] --paper (${t['--paper']}) on --ink (${t['--ink']}) contrast ${schemeBtnRatio.toFixed(2)}:1 < 4.5:1`
      );

      for (const [fgKey, bgKey] of [
        ['--status-ok', '--status-ok-bg'],
        ['--status-ok-hover-fg', '--status-ok-hover-bg'],
        ['--status-warn', '--status-warn-bg'],
        ['--status-danger', '--status-danger-bg'],
        ['--status-danger-hover-fg', '--status-danger-hover-bg'],
      ]) {
        const ratio = contrastRatio(t[fgKey], t[bgKey]);
        assert.ok(
          ratio >= 4.5,
          `[${label}] Status pair ${fgKey} (${t[fgKey]}) on ${bgKey} (${t[bgKey]}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`
        );
      }

      for (const bgKey of ['--ground', '--paper', '--paper-2']) {
        const ratio = contrastRatio(t['--line-strong'], t[bgKey]);
        assert.ok(
          ratio >= 3.0,
          `[${label}] Border --line-strong (${t['--line-strong']}) on ${bgKey} (${t[bgKey]}) contrast ${ratio.toFixed(2)}:1 < 3.0:1`
        );
      }

      const pendingStroke = stageVisualPalette('PENDING', false, scheme).stroke;
      for (const bgKey of ['--paper', '--paper-2']) {
        const ratio = contrastRatio(pendingStroke, t[bgKey]);
        assert.ok(
          ratio >= 3.0,
          `[${label}] PENDING SVG stroke (${pendingStroke}) on ${bgKey} (${t[bgKey]}) contrast ${ratio.toFixed(2)}:1 < 3.0:1`
        );
      }

      // 3D Knowledge Universe node colors must achieve >= 4.5:1 across all 24 theme surfaces
      const uniPal = UNIVERSE_CANVAS_PALETTES[scheme];
      for (const [nodeKey, nodeHex] of Object.entries(uniPal)) {
        for (const bgKey of ['--ground', '--paper', '--paper-2']) {
          const ratio = contrastRatio(nodeHex, t[bgKey]);
          assert.ok(
            ratio >= 4.5,
            `[${label}] Universe palette ${nodeKey} (${nodeHex}) on ${bgKey} (${t[bgKey]}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`
          );
        }
      }
    }
  }

  for (const scheme of schemes) {
    const pal = ANALYTICS_BAR_PALETTES[scheme];
    for (const barKey of ['ikb', 'orange', 'okCol', 'limeCol', 'yellowCol', 'neutral']) {
      const ratio = contrastRatio(pal[barKey], pal.track);
      assert.ok(
        ratio >= 3.0,
        `[${scheme}] SVG chart bar ${barKey} (${pal[barKey]}) on track (${pal.track}) contrast ${ratio.toFixed(2)}:1 < 3.0:1`
      );
    }
  }
});

test('AC-02: Zero ASCII "->" in rendered harness.html text and UI/event literals in console-ui.mjs & universe-canvas.mjs', async () => {
  const [html, uiJs, canvasJs, orchJs] = await Promise.all([
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'console-ui.mjs'), 'utf8'),
    fs.readFile(path.join(extDir, 'universe-canvas.mjs'), 'utf8'),
    fs.readFile(path.join(extDir, 'agent-orchestrator.mjs'), 'utf8'),
  ]);

  const renderedHtmlText = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ');
  assert.equal(renderedHtmlText.includes('->'), false, 'harness.html rendered DOM text must use Unicode → instead of ASCII ->');

  const extractStringLiterals = (src) => {
    const noLineComments = src.replace(/(^|\s)\/\/.*$/gm, '');
    const literals = [];
    for (const m of noLineComments.matchAll(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g)) {
      literals.push(m[0]);
    }
    return literals;
  };

  for (const [fname, src] of [
    ['console-ui.mjs', uiJs],
    ['universe-canvas.mjs', canvasJs],
    ['agent-orchestrator.mjs', orchJs],
  ]) {
    const bad = extractStringLiterals(src).filter((lit) => lit.includes('->'));
    assert.deepEqual(bad, [], `${fname} contains ASCII "->" in string literal(s): ${bad.join(', ')}`);
  }
});

test('AC-02: Two-phase initConsole() binds listeners synchronously and dirtyBeforeHydration guards early user clicks', async () => {
  const { doc, byId } = createStudioMockDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevIdb = globalThis.indexedDB;
  const prevLs = globalThis.localStorage;

  const winListeners = new Map();
  globalThis.document = doc;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: true }),
    addEventListener: (type, fn) => {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
  };
  globalThis.indexedDB = undefined;
  globalThis.localStorage = {
    _map: new Map(),
    getItem(k) {
      return this._map.has(k) ? this._map.get(k) : null;
    },
    setItem(k, v) {
      this._map.set(k, String(v));
    },
  };

  resetStudioStateForTest();

  let resolvePref;
  let resolveProvider;
  const prefGate = new Promise((r) => {
    resolvePref = r;
  });
  const providerGate = new Promise((r) => {
    resolveProvider = r;
  });

  try {
    let phase1Observed = false;
    const initPromise = initConsole({
      loadPrefFn: async (key, fallback) => {
        await prefGate;
        if (key === STORAGE_PUBLIC_CONSENT_KEY) return false;
        if (key === 'zebra_studio_appearance_v1') return { theme: 'klein', scheme: 'light' };
        return fallback;
      },
      loadProviderFn: async () => {
        await providerGate;
        return {
          config: {
            presetId: 'google_gemini',
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
            model: 'gemini-2.5-flash',
          },
          apiKey: 'stored-stale-key',
        };
      },
      openRunStoreFn: async () => null,
      onPhase1Ready: () => {
        phase1Observed = true;
        byId.get('nav-universe').click();
        byId.get('btn-scheme-dark').click();
        byId.get('input-public-consent').checked = true;
        byId.get('input-public-consent').dispatchEvent('change');
        byId.get('input-model-id').value = 'user-typed-model';
        byId.get('input-model-id').dispatchEvent('input');
      },
    });

    assert.equal(phase1Observed, true, 'Phase 1 must complete synchronously before Phase 2 awaits');
    assert.equal(getStudioStateForTest().activeView, 'universe');
    assert.equal(getStudioStateForTest().scheme, 'dark');
    assert.equal(byId.get('input-public-consent').checked, true);
    assert.equal(byId.get('btn-launch-run').disabled, false);

    resolvePref();
    resolveProvider();
    await initPromise;

    assert.equal(getStudioStateForTest().activeView, 'universe', 'Phase 2 must not clobber early nav click');
    assert.equal(getStudioStateForTest().scheme, 'dark', 'Phase 2 must not clobber early dark mode click');
    assert.equal(byId.get('input-public-consent').checked, true, 'Phase 2 must not clobber early consent check');
    assert.equal(byId.get('input-model-id').value, 'user-typed-model', 'Phase 2 must not clobber early model edit');
    assert.equal(byId.get('quick-triage-samples').childNodes.length, 3, 'Must populate 3 sample questions');
    assert.equal(byId.get('quick-triage-product').childNodes.length, 6, 'Must populate all 6 Zebra products');
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.indexedDB = prevIdb;
    globalThis.localStorage = prevLs;
  }
});

test('AC-02: #metrics-bar renders " · " delimiters with zero glued tokens', () => {
  const { doc, byId } = createStudioMockDom();
  const mb = byId.get('metrics-bar');

  renderMetricsBarDom(mb, null, doc);
  assert.equal(mb.textContent, 'Run: none · Status: IDLE');

  renderMetricsBarDom(
    mb,
    {
      runId: 'e986d35a-1111-2222-3333-444455556666',
      currentStage: 'DONE',
      budget: { modelCallsUsed: 8, maxModelCalls: 18, gateIterationsUsed: 0, maxGateIterations: 1 },
      scoutSummary: { admittedDocs: new Array(12).fill({}) },
    },
    doc
  );
  assert.equal(
    mb.textContent,
    'Run: e986d35a · Stage: DONE · AI Calls: 8/18 · Verify Passes: 0/1 · Guides Found: 12'
  );
});

test('AC-02: resolveUnknownStageName resolves OUTCOME_UNKNOWN stage and resets cleanly in HarnessRunStore', async () => {
  const idb = createMemoryIndexedDB();
  const store = await openHarnessRunStore(idb);
  try {
    const run = await store.createRun({
      goal: 'Verify OUTCOME_UNKNOWN stage reset',
      productScope: ['datawedge'],
      providerSnapshot: { presetId: 'google_gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
      inputs: { forumUrls: ['https://developer.zebra.com/content/test-1'], officialUrls: [] },
      budget: { maxCases: 5, maxGateIterations: 1, maxModelCalls: 12 },
    });
    await store.beginLlmCall(run.runId, {
      callId: 'call-1',
      stageName: 'GOLDFISH_REVIEWER',
      subStage: 'GOLDFISH_BATCH_1',
      iteration: 0,
      batchIndex: 0,
      model: 'gemini-2.5-flash',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
    });
    await store.recoverInterruptedRuns();
    const recovered = await store.getRun(run.runId);
    assert.equal(recovered.status, 'INTERRUPTED_NEEDS_DECISION');

    const resolvedStage = resolveUnknownStageName(recovered);
    assert.equal(resolvedStage, 'GOLDFISH_REVIEWER');

    const reset = await store.confirmResetUnknownStage(recovered.runId, resolvedStage);
    assert.equal(reset.status, 'PAUSED');
    assert.equal(reset.stages.GOLDFISH_REVIEWER.status, 'PENDING');
    assert.equal(reset.llmLedger[0].status, 'RESET_BY_USER');
  } finally {
    store.close();
  }
});

test('AC-02: pagehide / pageshow cleans up object URLs & modal while staying bfcache-safe on event.persisted', () => {
  resetStudioStateForTest();
  let revoked = 0;
  let closed = 0;
  let restored = 0;
  const ctrl = new AbortController();

  handlePageHide(
    { persisted: true },
    {
      revokeUrls: () => {
        revoked += 1;
      },
      closeInspector: () => {
        closed += 1;
      },
      controller: ctrl,
    }
  );
  assert.equal(getStudioStateForTest().isPageUnloading, true);
  assert.equal(revoked, 1);
  assert.equal(closed, 1);
  assert.equal(ctrl.signal.aborted, false, 'bfcache persisted pagehide must not abort lifecycle listeners');

  handlePageShow(
    { persisted: true },
    {
      onRestore: () => {
        restored += 1;
      },
    }
  );
  assert.equal(getStudioStateForTest().isPageUnloading, false);
  assert.equal(restored, 1);

  handlePageHide(
    { persisted: false },
    {
      revokeUrls: () => {
        revoked += 1;
      },
      closeInspector: () => {
        closed += 1;
      },
      controller: ctrl,
    }
  );
  assert.equal(ctrl.signal.aborted, true, 'Non-persisted pagehide must abort lifecycle controller');
  resetStudioStateForTest();
});

test('AC-02: computeWorkspaceCountsSummary returns quarantinedUrls and fixed-plural human pillText across 4 URLs + conflict', () => {
  const ehs28 = 'https://techdocs.zebra.com/ehs/2-8/guide/settings/';
  const sn54 = 'https://techdocs.zebra.com/stagenow/5-4/csp/file/';
  const xam80 = 'https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/';
  const ehs80 = 'https://techdocs.zebra.com/ehs/8-0/guide/about/';

  const summary = computeWorkspaceCountsSummary(
    {
      ready: [{ url: ehs28, digest: 'sha-ehs28' }],
      rows: [{ url: ehs28, digest: 'sha-ehs28' }],
      conflicts: [],
    },
    { ready: [] },
    {
      ready: [
        { url: ehs28, state: 'PATH_CONTENT_VERSION_AGREE' },
        { url: sn54, state: 'PATH_CONTENT_VERSION_AGREE' },
        { url: xam80, state: 'MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED' },
        { url: ehs80, state: 'MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED' },
      ],
      rows: [{ url: ehs28 }, { url: sn54 }, { url: xam80 }, { url: ehs80 }],
      conflicts: [],
    }
  );
  assert.equal(summary.validDocs.length, 1);
  assert.equal(summary.quarantinedCount, 3);
  assert.equal(summary.quarantinedUrls.length, 3);
  assert.equal(summary.pillText, '0 Forum Posts · 1 Official Guides (3 Held for Version Check)');

  const conflictSummary = computeWorkspaceCountsSummary(
    {
      ready: [{ url: ehs28, digest: 'sha-ehs28' }],
      rows: [{ url: ehs28, digest: 'sha-ehs28' }],
      conflicts: [{ url: ehs28 }],
    },
    { ready: [{ sourceUrl: 'https://developer.zebra.com/content/a' }] },
    {
      ready: [{ url: ehs28, state: 'PATH_CONTENT_VERSION_AGREE' }],
      rows: [{ url: ehs28 }],
      conflicts: [],
    }
  );
  assert.equal(conflictSummary.validDocs.length, 0);
  assert.equal(conflictSummary.quarantinedCount, 1);
  assert.deepEqual(conflictSummary.quarantinedUrls, [ehs28]);
  assert.equal(conflictSummary.pillText, '1 Forum Posts · 0 Official Guides (1 Held for Version Check)');
});

test('AC-02: Pure-DOM 60-Second Executive Brief renders 4 cards, zero urn links & citation-gated Copy Cited Reply', async () => {
  const { doc } = createStudioMockDom();
  const host = doc.createElement('div');
  let copiedText = '';
  const mockClipboard = {
    async writeText(txt) {
      copiedText = txt;
    },
  };

  const sampleRun = {
    runId: 'abcd1234-5678-90ef-1111-222233334444',
    providerSnapshot: { model: 'gemini-2.5-flash' },
    writerReport: { executiveSummary: 'Internal Ralph-Loop summary that must not appear verbatim.' },
    humanReviews: [],
    llmLedger: [],
    caseLedger: [
      {
        id: 'ADHOC-sample-dw-intent',
        title: 'DataWedge 14.0 broadcast intent receiver setup',
        forum_url: 'urn:zebra-adhoc:ADHOC-sample-dw-intent',
        edition: 'DataWedge 14.0',
        humanFindApply: 'FRAGMENTED_MULTI_PAGE',
        answerability: 'COMPLETE',
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        cautiousAnswer: 'Set Intent Delivery to Broadcast intent and register the exact action string in your BroadcastReceiver.',
        missingContext: 'None',
        gateReason: 'Confirmed exact-edition quote.',
        evidence: [
          {
            id: 'E1',
            url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/',
            sectionHeading: 'Intent Output',
            facts: 'Broadcast intent requires matching action and category in AndroidManifest.',
          },
        ],
        verifiedClaims: [
          {
            id: 'C1',
            text: 'Broadcast intent delivery requires matching action.',
            citations: [
              {
                evidenceId: 'E1',
                valid: true,
                url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/',
                quote: 'Broadcast intent requires matching action and category in AndroidManifest.',
              },
            ],
          },
        ],
      },
      {
        id: 'Q-2',
        title: 'Unverified patch behavior on older build',
        forum_url: 'https://developer.zebra.com/content/unverified-case',
        edition: 'Unverified latest DataWedge 15.0 (user omitted version)',
        humanFindApply: 'INSUFFICIENT_EVIDENCE',
        answerability: 'INSUFFICIENT',
        finalDisposition: 'UNRESOLVED',
        cautiousAnswer: 'Insufficient exact-edition documentation.',
        missingContext: 'Device BSP and exact edition.',
        gateReason: 'No verified exact-edition quote.',
        evidence: [],
        verifiedClaims: [],
      },
    ],
  };

  const vm = renderExecutiveBriefDom(host, sampleRun, { doc, clipboard: mockClipboard });
  assert.ok(vm, 'View model must be returned');
  assert.equal(host.querySelectorAll('.exec-brief-card').length, 4, 'Must render 4 clickable takeaway cards');
  assert.equal(host.querySelectorAll('.exec-case-row').length, 0, 'Duplicate .exec-case-row list removed in v0.61.0');

  for (const a of host.querySelectorAll('a')) {
    assert.equal(String(a.href || '').startsWith('urn:'), false, `Found illegal urn: anchor href: ${a.href}`);
  }

  // Verify phrasing-only KPI buttons and citation-gated copyableCitedReply on vm.caseRows
  const kpiButtons = host.querySelectorAll('button');
  assert.equal(kpiButtons.length, 4);
  for (const btn of kpiButtons) {
    assert.equal(btn.getAttribute('aria-pressed'), 'false');
    assert.ok(btn.childNodes.every((ch) => ch.tagName === 'SPAN'), 'KPI buttons must contain only phrasing <span> elements');
  }
  assert.equal(vm.caseRows.length, 2);
  assert.ok(vm.caseRows[0].copyableCitedReply.includes('Verified Zebra TechDocs References:'));
  assert.ok(vm.caseRows[0].copyableCitedReply.includes('https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/'));
  assert.equal(vm.caseRows[1].copyableCitedReply, null);
});
