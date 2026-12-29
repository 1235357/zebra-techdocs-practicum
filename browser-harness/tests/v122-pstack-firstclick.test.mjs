// Behavioral regression tests for v1.2.2 first-click MV3 user-gesture preservation,
// honest readiness reporting, Knowledge Map center hub exclusion, and unslop UI hygiene.

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  getStudioStateForTest,
  initConsole,
  requestOriginsFromGesture,
  resetStudioStateForTest,
} from '../extension/console-ui.mjs';
import {
  boxIntersectsHubExclusion,
  computeHubExclusionZone,
  createUniverseController,
} from '../extension/universe-canvas.mjs';
import { buildKnowledgeUniverseGraph } from '../extension/universe-model.mjs';
import { cloneBuiltinShowcaseRun } from '../extension/showcase-run.mjs';
import { buildRecordedSwarmRunRecord } from '../extension/swarm/swarm-recorded-run.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');

function createMiniDom() {
  const byId = new Map();
  class MiniEl {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase();
      this.id = '';
      this.className = '';
      this.textContent = '';
      this.value = '';
      this.checked = false;
      this.disabled = false;
      this.hidden = false;
      this.open = false;
      this.dataset = {};
      this.attrs = new Map();
      this.children = [];
      this.childNodes = [];
      this.listeners = new Map();
      this.parentElement = null;
      this.classList = {
        _set: new Set(),
        add: (...cls) => {
          for (const c of cls) this.classList._set.add(c);
          this.className = [...this.classList._set].join(' ');
        },
        remove: (...cls) => {
          for (const c of cls) this.classList._set.delete(c);
          this.className = [...this.classList._set].join(' ');
        },
        toggle: (c, force) => {
          const on = force === undefined ? !this.classList._set.has(c) : Boolean(force);
          if (on) this.classList._set.add(c);
          else this.classList._set.delete(c);
          this.className = [...this.classList._set].join(' ');
          return on;
        },
        contains: (c) => this.classList._set.has(c),
      };
    }
    get firstChild() {
      return this.childNodes[0] || null;
    }
    get firstElementChild() {
      return this.children[0] || null;
    }
    get options() {
      return this.children.filter((c) => c.tagName === 'OPTION');
    }
    setAttribute(k, v) {
      const s = String(v);
      this.attrs.set(k, s);
      if (k === 'id') {
        this.id = s;
        byId.set(s, this);
      } else if (k === 'class') {
        this.className = s;
        this.classList._set = new Set(s.split(/\s+/).filter(Boolean));
      } else if (k.startsWith('data-')) {
        const key = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[key] = s;
      }
    }
    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    }
    hasAttribute(k) {
      return this.attrs.has(k);
    }
    removeAttribute(k) {
      this.attrs.delete(k);
    }
    appendChild(child) {
      child.parentElement = this;
      this.childNodes.push(child);
      if (child.tagName && child.tagName !== '#TEXT') this.children.push(child);
      return child;
    }
    removeChild(child) {
      this.childNodes = this.childNodes.filter((c) => c !== child);
      this.children = this.children.filter((c) => c !== child);
      return child;
    }
    replaceChildren(...nodes) {
      this.childNodes = [];
      this.children = [];
      for (const n of nodes) this.appendChild(n);
    }
    prepend(child) {
      child.parentElement = this;
      this.childNodes.unshift(child);
      if (child.tagName && child.tagName !== '#TEXT') this.children.unshift(child);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(evOrType) {
      const ev = typeof evOrType === 'string'
        ? { type: evOrType, target: this, preventDefault() {}, stopPropagation() {} }
        : evOrType;
      for (const fn of this.listeners.get(ev.type) || []) {
        fn(ev);
      }
    }
    click() {
      this.dispatchEvent('click');
    }
    focus() {}
    scrollIntoView() {}
    closest() {
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          if (
            (sel === '[data-nav-view]' && c.dataset.navView) ||
            (sel === '[data-doc-source]' && c.dataset.docSource) ||
            (sel === 'option' && c.tagName === 'OPTION') ||
            (sel.startsWith('.') && c.className.split(/\s+/).includes(sel.slice(1)))
          ) {
            out.push(c);
          }
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
  }

  const doc = {
    documentElement: new MiniEl('html'),
    body: new MiniEl('body'),
    createElement: (tag) => new MiniEl(tag),
    createElementNS: (_ns, tag) => new MiniEl(tag),
    createTextNode: (txt) => {
      const t = new MiniEl('#TEXT');
      t.textContent = String(txt ?? '');
      return t;
    },
    getElementById: (id) => byId.get(id) || null,
    querySelector: (sel) => doc.body.querySelector(sel),
    querySelectorAll: (sel) => doc.body.querySelectorAll(sel),
    addEventListener() {},
  };

  const reg = (tag, id, attrs = {}, parent = doc.body) => {
    const el = new MiniEl(tag);
    if (id) {
      el.id = id;
      byId.set(id, el);
    }
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.setAttribute('class', v);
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
  reg('button', 'provider-pill', { class: 'pill pill-btn' }, topbar);
  reg('span', 'run-status-pill', { class: 'pill', hidden: true }, topbar);
  const nav = reg('nav', 'app-nav', { class: 'app-nav' });
  for (const v of ['console', 'swarm', 'universe', 'reports', 'settings']) {
    reg('button', `nav-${v}`, { class: 'app-nav-btn', 'data-nav-view': v }, nav);
  }
  reg('span', 'nav-badge-cases', { hidden: true }, nav);
  reg('div', 'studio-live-toast', { hidden: true });
  reg('span', 'studio-live-toast-text', {}, byId.get('studio-live-toast'));

  const viewConsole = reg('section', 'view-console', { 'data-view': 'console' });
  reg('button', 'mode-btn-lint', {}, viewConsole);
  reg('button', 'mode-btn-single', {}, viewConsole);
  reg('button', 'mode-btn-batch', {}, viewConsole);
  const consentBox = reg('label', 'consent-callout-box', {}, viewConsole);
  reg('input', 'input-public-consent', { checked: false }, consentBox);
  const inlinePrompt = reg('div', 'inline-consent-prompt', { hidden: true }, viewConsole);
  reg('div', 'inline-consent-text', { text: 'Confirm public Zebra sources above before starting.' }, inlinePrompt);
  reg('button', 'btn-inline-confirm-consent', {}, inlinePrompt);

  const qtCard = reg('section', 'quick-triage-card', {}, viewConsole);
  reg('button', 'btn-source-zebra', { class: 'source-scope-btn is-selected', 'data-doc-source': 'zebra' }, qtCard);
  reg('button', 'btn-source-custom', { class: 'source-scope-btn', 'data-doc-source': 'custom' }, qtCard);
  reg('input', 'toggle-custom-docs-mode', { checked: false }, qtCard);
  const zebraFields = reg('div', 'zebra-preset-fields', {}, qtCard);
  reg('select', 'quick-triage-product', { value: 'datawedge' }, zebraFields);
  reg('input', 'quick-triage-version', { value: '15.0' }, zebraFields);
  const customBox = reg('div', 'custom-docs-context-box', { hidden: true }, qtCard);
  reg('span', 'custom-docs-attached-pill', { hidden: true }, customBox);
  reg('input', 'custom-docs-url', { value: '' }, customBox);
  reg('textarea', 'custom-docs-text', { value: '' }, customBox);
  reg('div', 'quick-triage-title-group', { hidden: true }, qtCard);
  reg('input', 'quick-triage-title', { value: '' }, byId.get('quick-triage-title-group'));
  reg('textarea', 'quick-triage-question', { value: '' }, qtCard);
  reg('div', 'err-quick-triage', { hidden: true }, qtCard);
  reg('button', 'btn-run-quick-triage', {}, qtCard);

  const remCard = reg('div', 'permission-remediation-card', { hidden: true }, viewConsole);
  reg('div', 'permission-remediation-text', {}, remCard);
  reg('button', 'btn-grant-site-access', { text: 'Allow Site Access' }, remCard);
  reg('button', 'btn-switch-custom-docs-mode', { hidden: true, text: 'Use Open Tab / Custom URL Instead' }, remCard);
  reg('button', 'btn-switch-paste-mode', {}, remCard);
  reg('div', 'workbench-feedback', { hidden: true }, viewConsole);
  reg('ol', 'human-stepper', {}, viewConsole);
  reg('div', 'live-progress-sentence', {}, viewConsole);
  reg('article', 'single-answer-card', { hidden: true }, viewConsole);
  reg('div', 'run-transport-row', { hidden: true }, viewConsole);
  reg('button', 'btn-retry-stage', {}, viewConsole);
  reg('button', 'btn-append-followup', {}, viewConsole);

  const viewSettings = reg('section', 'view-settings', { 'data-view': 'settings', hidden: true });
  reg('select', 'select-provider-preset', { value: 'step5_relay' }, viewSettings);
  reg('select', 'select-academic-preset', { value: '' }, viewSettings);
  reg('input', 'input-base-url', { value: 'https://zebra-step5-relay.vercel.app/v1' }, viewSettings);
  reg('input', 'input-model-id', { value: 'step-5' }, viewSettings);
  reg('input', 'input-api-key', { value: '' }, viewSettings);
  reg('div', 'provider-alert', {}, viewSettings);
  reg('button', 'btn-run-connection-check', {}, viewSettings);
  reg('div', 'connection-check-card', { hidden: true }, viewSettings);

  return { doc, byId };
}

function stripHtmlToVisibleText(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

test('v1.2.2 (a): btn-inline-confirm-consent preserves MV3 user gesture synchronously before any await and surfaces inline remediation on denial', async () => {
  const { doc, byId } = createMiniDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevChrome = globalThis.chrome;
  const prevIdb = globalThis.indexedDB;
  const prevLs = globalThis.localStorage;

  const events = [];
  let pendingStorageSetResolve = null;
  let permGrantNext = false;

  globalThis.document = doc;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
  };
  globalThis.localStorage = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  globalThis.indexedDB = undefined;
  globalThis.chrome = {
    runtime: { lastError: null },
    storage: {
      local: {
        set(_obj, cb) {
          events.push('storage.set:start');
          pendingStorageSetResolve = () => {
            events.push('storage.set:done');
            cb?.();
          };
        },
        get(_key, cb) { cb?.({}); },
      },
    },
    permissions: {
      request(req, cb) {
        events.push(`permissions.request:sync:${(req?.origins || []).join(',')}`);
        cb?.(permGrantNext);
      },
      contains(_req, cb) {
        cb?.(false);
      },
    },
  };

  try {
    resetStudioStateForTest();
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({
        config: {
          presetId: 'step5_relay',
          baseUrl: 'https://zebra-step5-relay.vercel.app/v1',
          model: 'step-5',
          isBuiltInRelay: true,
          isExternalCloud: true,
          isOfflineMode: false,
          originPattern: 'https://zebra-step5-relay.vercel.app/*',
        },
        apiKey: '',
      }),
      openRunStoreFn: async () => null,
    });

    // 1. Fresh profile: consent unchecked, question typed, click Get Official Answer -> shows inline consent prompt
    byId.get('quick-triage-question').value = 'How do I configure DataWedge 15.0 Keystroke ENTER via SET_CONFIG?';
    byId.get('btn-run-quick-triage').click();
    assert.equal(byId.get('inline-consent-prompt').hidden, false, 'Inline consent prompt must appear when consent is unchecked');

    // 2. Click Confirm & Start -> chrome.permissions.request MUST fire SYNCHRONOUSLY before storage.set finishes!
    events.length = 0;
    permGrantNext = false;
    byId.get('btn-inline-confirm-consent').click();

    assert.ok(
      events.some((e) => e.startsWith('permissions.request:sync:https://techdocs.zebra.com/*')),
      `chrome.permissions.request must execute synchronously inside click gesture before any await! Events: ${JSON.stringify(events)}`
    );
    assert.equal(
      events.includes('storage.set:done'),
      false,
      'chrome.permissions.request must run BEFORE async storage persistence completes'
    );
    pendingStorageSetResolve?.();

    // Wait a tick for post-denial UI updates
    await new Promise((r) => setTimeout(r, 10));

    // 3. Denied permission MUST NOT fail silently: inline error + remediation card with Retry + Custom Docs switch
    assert.equal(byId.get('err-quick-triage').hidden, false, '#err-quick-triage must be visible when permission is declined');
    assert.match(byId.get('err-quick-triage').textContent, /Grant TechDocs Access & Retry/i);
    assert.equal(byId.get('permission-remediation-card').hidden, false, '#permission-remediation-card must be visible on denial');
    assert.equal(byId.get('btn-grant-site-access').textContent, 'Grant TechDocs Access & Retry');
    assert.equal(byId.get('btn-switch-custom-docs-mode').hidden, false, '1-click switch to open-tab/custom-docs mode must be visible');

    // 4. Clicking 1-click switch to Custom Docs mode switches source switcher cleanly and updates inline consent wording
    byId.get('btn-switch-custom-docs-mode').click();
    assert.equal(byId.get('toggle-custom-docs-mode').checked, true);
    assert.equal(byId.get('custom-docs-context-box').hidden, false);
    assert.equal(byId.get('zebra-preset-fields').hidden, true);
    assert.equal(byId.get('btn-source-custom').getAttribute('aria-pressed'), 'true');
    assert.equal(byId.get('btn-source-zebra').getAttribute('aria-pressed'), 'false');

    // Uncheck consent in Custom Docs mode -> dynamic wording says "public documentation sources" (not Zebra)
    byId.get('input-public-consent').checked = false;
    byId.get('custom-docs-url').value = 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API';
    byId.get('custom-docs-text').value = 'A fetch() promise only rejects on network errors; check response.ok.';
    byId.get('btn-run-quick-triage').click();
    assert.equal(
      byId.get('inline-consent-text').textContent,
      'Your question is ready. Confirm public documentation sources above before starting.'
    );
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.chrome = prevChrome;
    globalThis.indexedDB = prevIdb;
    globalThis.localStorage = prevLs;
  }
});

test('v1.2.2 (b & c): zero decorative emojis, zero em/en-dashes, and zero banned unslop words in visible popup.html & harness.html text', async () => {
  const [popupHtml, harnessHtml, popupJs, consoleUiSrc, swarmUiSrc] = await Promise.all([
    fs.readFile(path.join(extDir, 'popup.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.js'), 'utf8'),
    fs.readFile(path.join(extDir, 'console-ui.mjs'), 'utf8'),
    fs.readFile(path.join(extDir, 'swarm', 'swarm-ui.mjs'), 'utf8'),
  ]);

  // (b) Zero decorative emojis in popup.html, harness.html, and swarm-ui.mjs
  assert.equal(popupHtml.includes('⚡'), false, 'popup.html must contain zero decorative ⚡ emojis');
  assert.equal(harnessHtml.includes('⚡'), false, 'harness.html must contain zero decorative ⚡ emojis');
  assert.equal(swarmUiSrc.includes('⚡'), false, 'swarm/swarm-ui.mjs must contain zero decorative ⚡ emojis');
  assert.ok(swarmUiSrc.includes('Preview 6-Agent Audit (No Key)'), 'swarm/swarm-ui.mjs must label local preview cleanly without ⚡');
  assert.ok(popupHtml.includes('Preview 6-Agent Audit'), 'popup.html must label local preview clearly as Preview 6-Agent Audit');
  assert.equal(popupHtml.includes('Step-5 AI &amp; 10 offline rules ready'), false, 'popup.html hero must cut duplicate status copy');
  assert.ok(popupJs.includes('Step-5 Relay Built In · 10 Offline Rules'), 'popup.js initial pill must honestly report Built In rather than probed Ready');

  // Settings 3-Layer Diagnostics button and output container sit right next to Test Connection outside collapsed details
  const probeIdx = harnessHtml.indexOf('id="btn-probe-provider"');
  const diagBtnIdx = harnessHtml.indexOf('id="btn-run-connection-check"');
  const diagCardIdx = harnessHtml.indexOf('id="connection-check-card"');
  const customDetailsIdx = harnessHtml.indexOf('id="details-custom-endpoint"');
  assert.ok(
    probeIdx > 0 && probeIdx < diagBtnIdx && diagBtnIdx < diagCardIdx && diagCardIdx < customDetailsIdx,
    'Settings #btn-run-connection-check and #connection-check-card must be exposed next to #btn-probe-provider outside collapsed #details-custom-endpoint'
  );

  // (c) Zero em/en-dashes or banned unslop words in visible popup.html & harness.html text
  const bannedWordsRe = /\b(additionally|crucial|delve|enhance|foster|landscape|pivotal|showcase|testament|underscore|vibrant|leverage|utilize|harness|substrate|scaffolding|paradigm|flywheel)\b/i;
  for (const [name, html] of [
    ['popup.html', popupHtml],
    ['harness.html', harnessHtml],
  ]) {
    const visible = stripHtmlToVisibleText(html);
    assert.equal(visible.includes('—'), false, `${name} visible text must contain zero em-dashes`);
    assert.equal(visible.includes('–'), false, `${name} visible text must contain zero en-dashes`);
    const wordHit = visible.match(bannedWordsRe);
    assert.equal(wordHit, null, `${name} visible text contains banned unslop word: ${wordHit?.[0]}`);
  }

  // console-ui.mjs btn-inline-confirm-consent must not await before invoking fn()
  const inlineBlockMatch = consoleUiSrc.match(
    /\$\('btn-inline-confirm-consent'\)\?\.addEventListener\('click',\s*([\s\S]*?)\n  \}\);/
  );
  assert.ok(inlineBlockMatch, 'Expected btn-inline-confirm-consent click handler in console-ui.mjs');
  assert.equal(/\bawait\b/.test(inlineBlockMatch[1]), false, 'btn-inline-confirm-consent handler must have zero await before fn()');
});

test('v1.2.2 (d): Knowledge Map center hub exclusion keeps all floating node labels outside center blue orb and Current Analysis pill', () => {
  // 1. Direct unit test of exported hub exclusion helpers
  const sunCenter = { sx: 360, sy: 240, screenR: 18 };
  const sunLabelBox = { x: 312, y: 265, w: 96, h: 21 };
  const exclusion = computeHubExclusionZone(sunCenter, sunLabelBox, { compact: false });
  assert.ok(exclusion, 'computeHubExclusionZone must return an exclusion zone');
  assert.ok(exclusion.orbRadius >= sunCenter.screenR + 20, 'Orb exclusion radius must clear center orb + outer ring');

  // Box overlapping center orb -> rejected
  assert.equal(
    boxIntersectsHubExclusion({ x: 330, y: 228, w: 90, h: 21 }, exclusion),
    true,
    'Label overlapping center blue orb must intersect hub exclusion'
  );
  // Box overlapping "Current Analysis" pill -> rejected
  assert.equal(
    boxIntersectsHubExclusion({ x: 320, y: 262, w: 95, h: 21 }, exclusion),
    true,
    'Label overlapping Current Analysis hub pill must intersect hub exclusion'
  );
  // Box well outside hub bounding box -> accepted
  assert.equal(
    boxIntersectsHubExclusion({ x: 520, y: 120, w: 95, h: 21 }, exclusion),
    false,
    'Label placed outside hub bounding box must not intersect hub exclusion'
  );

  // 2. End-to-end canvas render on 1280x800 mini-map + full-map using the real 20-case recorded run (includes DW 15 · GetProfiles!)
  const { doc } = createMiniDom();
  const prevDoc = globalThis.document;
  const prevRAF = globalThis.requestAnimationFrame;
  const prevCAF = globalThis.cancelAnimationFrame;
  globalThis.document = doc;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  const recordedRun = buildRecordedSwarmRunRecord();
  const showcaseRun = cloneBuiltinShowcaseRun();

  try {
    for (const run of [recordedRun, showcaseRun]) {
      const graph = buildKnowledgeUniverseGraph(run);
      for (const [w, h, compact] of [[580, 260, true], [780, 480, false], [380, 260, true]]) {
        const drawnTexts = [];
        const stage = doc.createElement('div');
        stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h });
        const canvasEl = doc.createElement('canvas');
        canvasEl.getContext = () => ({
          save() {}, restore() {}, setTransform() {}, clearRect() {}, fillRect() {},
          beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
          arc() {}, ellipse() {}, fill() {}, stroke() {}, setLineDash() {},
          createRadialGradient() { return { addColorStop() {} }; },
          measureText(t) { return { width: String(t).length * 6.2 }; },
          fillText(text, x, y) { drawnTexts.push({ text: String(text), x, y }); },
        });
        stage.appendChild(canvasEl);

        const ctrl = createUniverseController(canvasEl, { compact });
        ctrl.setGraph(graph);
        ctrl.setActive(true);

        const sunDraw = drawnTexts.find((t) => t.text === 'Current Analysis');
        assert.ok(sunDraw, `Expected Current Analysis sun pill on ${w}x${h} compact=${compact}`);

        const padH = compact ? 18 : 21;
        const padX = compact ? 6 : 7;
        const sunW = Math.ceil(sunDraw.text.length * 6.2 + padX * 2);
        const sunBox = { x: sunDraw.x - sunW / 2, y: sunDraw.y - padH / 2, w: sunW, h: padH };
        // Center orb projects to (w * 0.5, h * 0.5)
        const hubExcl = computeHubExclusionZone(
          { sx: w * 0.5, sy: h * 0.5, screenR: compact ? 11 : 16 },
          sunBox,
          { compact }
        );

        for (const t of drawnTexts) {
          if (t.text === 'Current Analysis' || t.text.length <= 1) continue;
          const bw = Math.ceil(t.text.length * 6.2 + padX * 2);
          const box = { x: t.x - bw / 2, y: t.y - padH / 2, w: bw, h: padH };
          assert.equal(
            boxIntersectsHubExclusion(box, hubExcl),
            false,
            `Floating label "${t.text}" overlapped center hub orb or Current Analysis pill on ${w}x${h} compact=${compact}`
          );
        }
        ctrl.destroy();
      }
    }
  } finally {
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRAF;
    globalThis.cancelAnimationFrame = prevCAF;
  }
});

test('v1.2.2 (e): honest readiness pill distinguishes Sample Ready (20) from Run Complete, and Settings diagnostics reports L1-L3 layers', async () => {
  const { doc, byId } = createMiniDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevChrome = globalThis.chrome;
  const prevIdb = globalThis.indexedDB;
  const prevLs = globalThis.localStorage;
  const prevFetch = globalThis.fetch;

  globalThis.document = doc;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
  };
  globalThis.localStorage = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  globalThis.indexedDB = undefined;
  globalThis.chrome = {
    runtime: { lastError: null },
    storage: { local: { set(_o, cb) { cb?.(); }, get(_k, cb) { cb?.({}); } } },
    permissions: { contains(_req, cb) { cb?.(false); } },
  };
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ data: [{ id: 'step-5' }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

  try {
    // 1. Pre-loaded 20-case recorded sample shows "Sample Ready (20)", NEVER "Review Ready"
    resetStudioStateForTest();
    const recRun = buildRecordedSwarmRunRecord();
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({
        config: {
          presetId: 'step5_relay',
          baseUrl: 'https://zebra-step5-relay.vercel.app/v1',
          model: 'step-5',
          isBuiltInRelay: true,
          isExternalCloud: true,
          isOfflineMode: false,
          originPattern: 'https://zebra-step5-relay.vercel.app/*',
        },
        apiKey: '',
      }),
      openRunStoreFn: async () => ({
        async recoverInterruptedRuns() {},
        async listRuns() { return [recRun]; },
        close() {},
      }),
    });
    assert.equal(byId.get('run-status-pill').textContent, `Sample Ready (${recRun.caseLedger.length})`);
    assert.notEqual(byId.get('run-status-pill').textContent, 'Review Ready');

    // 2. Settings -> Run Endpoint Diagnostics reports 3 separate layers (L1, L2 with HTTP + ms, L3)
    byId.get('btn-run-connection-check').click();
    await new Promise((r) => setTimeout(r, 25));
    const diagCard = byId.get('connection-check-card');
    assert.equal(diagCard.hidden, false);
    const diagText = diagCard.children.map((c) => [c.textContent, ...(c.children || []).map((k) => k.textContent)].join(' ')).join('\n');
    assert.match(diagText, /L1 Local 10-Rule Engine[\s\S]*OK/);
    assert.match(diagText, /L2 Live AI Endpoint Reachability[\s\S]*HTTP 200[\s\S]*ms/);
    assert.match(diagText, /L3 Optional Zebra Site Access[\s\S]*Not yet granted, click Allow Access/);

    // 3. Actual completed user run shows "Run Complete"
    resetStudioStateForTest();
    const userRun = {
      ...cloneBuiltinShowcaseRun(),
      runId: 'live-user-run-1',
      isBuiltinShowcase: false,
      isRecordedSwarmStudy: false,
      status: 'COMPLETED_PENDING_HUMAN_REVIEW',
    };
    await initConsole({
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({
        config: {
          presetId: 'step5_relay',
          baseUrl: 'https://zebra-step5-relay.vercel.app/v1',
          model: 'step-5',
          isBuiltInRelay: true,
          isExternalCloud: true,
          isOfflineMode: false,
          originPattern: 'https://zebra-step5-relay.vercel.app/*',
        },
        apiKey: '',
      }),
      openRunStoreFn: async () => ({
        async recoverInterruptedRuns() {},
        async listRuns() { return [userRun]; },
        close() {},
      }),
    });
    assert.equal(byId.get('run-status-pill').textContent, 'Run Complete');
    assert.equal(getStudioStateForTest().activeRun.runId, 'live-user-run-1');
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.chrome = prevChrome;
    globalThis.indexedDB = prevIdb;
    globalThis.localStorage = prevLs;
    globalThis.fetch = prevFetch;
  }
});

test('v1.2.2 (f): requestOriginsFromGesture never hangs silently when chrome.permissions.request drops its callback and surfaces remediation', async () => {
  const { doc, byId } = createMiniDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevChrome = globalThis.chrome;
  const prevIdb = globalThis.indexedDB;
  const prevLs = globalThis.localStorage;

  const events = [];
  let droppedCb = null;

  globalThis.document = doc;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
  };
  globalThis.localStorage = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  globalThis.indexedDB = undefined;
  globalThis.chrome = {
    runtime: { lastError: null },
    storage: {
      local: {
        set(_obj, cb) { cb?.(); },
        get(_key, cb) { cb?.({}); },
      },
    },
    permissions: {
      request(req, cb) {
        events.push(`permissions.request:hung:${(req?.origins || []).join(',')}`);
        // Deliberately never invoke cb to simulate headless/policy-suppressed Chrome prompt
        droppedCb = cb;
      },
      contains(_req, cb) {
        cb?.(false);
      },
    },
  };

  try {
    // 1. Direct unit proof: synchronous request + immediate onPending + bounded timeout -> false + late cb ignored
    const pendingCalls = [];
    const t0 = Date.now();
    const directPromise = requestOriginsFromGesture(['https://techdocs.zebra.com/*'], {
      timeoutMs: 60,
      onPending: (origins) => pendingCalls.push(origins),
    });
    assert.equal(events.length, 1, 'chrome.permissions.request must be called synchronously');
    assert.deepEqual(pendingCalls, [['https://techdocs.zebra.com/*']], 'onPending must run immediately after issuing request');
    const directGranted = await directPromise;
    const elapsed = Date.now() - t0;
    assert.equal(directGranted, false, 'Dropped permission callback must resolve false within timeout');
    assert.ok(elapsed < 1000, `Expected bounded resolution within timeout, took ${elapsed}ms`);
    assert.doesNotThrow(() => droppedCb?.(true), 'Late callback after timeout settlement must be safely ignored');

    // 2. Full click-flow proof via btn-inline-confirm-consent -> launchQuickTriage
    events.length = 0;
    resetStudioStateForTest();
    await initConsole({
      permissionRequestTimeoutMs: 70,
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({
        config: {
          presetId: 'step5_relay',
          baseUrl: 'https://zebra-step5-relay.vercel.app/v1',
          model: 'step-5',
          isBuiltInRelay: true,
          isExternalCloud: true,
          isOfflineMode: false,
          originPattern: 'https://zebra-step5-relay.vercel.app/*',
        },
        apiKey: '',
      }),
      openRunStoreFn: async () => null,
    });

    byId.get('quick-triage-question').value = 'How do I configure DataWedge 15.0 Keystroke ENTER via SET_CONFIG?';
    byId.get('btn-run-quick-triage').click();
    assert.equal(byId.get('inline-consent-prompt').hidden, false);

    // Click Confirm & Start -> must fire permissions.request synchronously AND show immediate pending status
    byId.get('btn-inline-confirm-consent').click();
    assert.ok(
      events.some((e) => e.startsWith('permissions.request:hung:https://techdocs.zebra.com/*')),
      'Confirm & Start must synchronously invoke chrome.permissions.request'
    );
    assert.equal(byId.get('err-quick-triage').hidden, false, '#err-quick-triage must immediately show pending status while waiting');
    assert.match(byId.get('err-quick-triage').textContent, /Waiting for browser site access approval for techdocs\.zebra\.com/i);

    // Wait just past the bounded timeout -> remediation card + policy-blocked error MUST appear
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(byId.get('permission-remediation-card').hidden, false, '#permission-remediation-card must surface after timeout');
    assert.equal(byId.get('err-quick-triage').hidden, false, '#err-quick-triage must stay visible with actionable remediation');
    assert.match(byId.get('err-quick-triage').textContent, /was not approved \(or blocked by browser policy\)/i);
    assert.match(byId.get('err-quick-triage').textContent, /Grant TechDocs Access & Retry/i);
    assert.match(byId.get('err-quick-triage').textContent, /Use Open Tab \/ Custom URL Instead/i);
    assert.equal(byId.get('btn-switch-custom-docs-mode').hidden, false);
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.chrome = prevChrome;
    globalThis.indexedDB = prevIdb;
    globalThis.localStorage = prevLs;
  }
});

test('v1.2.2 (g): late chrome.permissions.request cb(true) after timeout fires onLateGrant once and auto-recovers launchQuickTriage without a second click', async () => {
  const { doc, byId } = createMiniDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevChrome = globalThis.chrome;
  const prevIdb = globalThis.indexedDB;
  const prevLs = globalThis.localStorage;
  const prevFetch = globalThis.fetch;

  let reqCount = 0;
  let capturedCb = null;

  globalThis.document = doc;
  globalThis.window = {
    location: { hash: '', search: '' },
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
  };
  globalThis.localStorage = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  globalThis.indexedDB = undefined;
  globalThis.fetch = async () => {
    throw new Error('offline-unit-stub');
  };
  globalThis.chrome = {
    runtime: { lastError: null },
    storage: {
      local: {
        set(_obj, cb) { cb?.(); },
        get(_key, cb) { cb?.({}); },
      },
    },
    permissions: {
      request(_req, cb) {
        reqCount += 1;
        capturedCb = cb;
      },
      contains(_req, cb) {
        cb?.(false);
      },
    },
  };

  try {
    // 1. Direct requestOriginsFromGesture unit proof: late false or lastError ignored; clean late true fires onLateGrant once
    const lateCalls = [];
    const p1 = requestOriginsFromGesture(['https://techdocs.zebra.com/*'], {
      timeoutMs: 40,
      onLateGrant: (origins) => lateCalls.push(origins),
    });
    assert.equal(await p1, false, 'Timed-out permission request resolves false');
    capturedCb?.(false);
    assert.equal(lateCalls.length, 0, 'Late cb(false) must not invoke onLateGrant');
    globalThis.chrome.runtime.lastError = { message: 'policy-blocked' };
    capturedCb?.(true);
    globalThis.chrome.runtime.lastError = null;
    assert.equal(lateCalls.length, 0, 'Late cb(true) with chrome.runtime.lastError must not invoke onLateGrant');
    capturedCb?.(true);
    capturedCb?.(true);
    assert.deepEqual(
      lateCalls,
      [['https://techdocs.zebra.com/*']],
      'Clean late cb(true) after timeout must invoke onLateGrant exactly once'
    );

    // 2. End-to-end launchQuickTriage auto-recovery when slow human clicks Allow after timeout
    reqCount = 0;
    capturedCb = null;
    resetStudioStateForTest();
    await initConsole({
      permissionRequestTimeoutMs: 50,
      loadPrefFn: async (_k, fb) => fb,
      loadProviderFn: async () => ({
        config: {
          presetId: 'step5_relay',
          baseUrl: 'https://zebra-step5-relay.vercel.app/v1',
          model: 'step-5',
          isBuiltInRelay: true,
          isExternalCloud: true,
          isOfflineMode: false,
          originPattern: 'https://zebra-step5-relay.vercel.app/*',
        },
        apiKey: '',
      }),
      openRunStoreFn: async () => null,
    });

    byId.get('quick-triage-question').value = 'How do I configure DataWedge 15.0 Keystroke ENTER via SET_CONFIG?';
    byId.get('btn-run-quick-triage').click();
    byId.get('btn-inline-confirm-consent').click();
    assert.equal(reqCount, 1, 'Initial click invokes chrome.permissions.request once');

    await new Promise((r) => setTimeout(r, 90));
    assert.equal(byId.get('permission-remediation-card').hidden, false, 'Remediation card visible after timeout');
    assert.equal(byId.get('err-quick-triage').hidden, false, 'Inline error visible after timeout');

    // Slow human clicks Allow in Chrome's native permission bubble after 4.5s timeout!
    capturedCb?.(true);
    assert.equal(byId.get('permission-remediation-card').hidden, true, 'Late grant must immediately hide remediation card');
    assert.equal(byId.get('err-quick-triage').hidden, true, 'Late grant must immediately clear #err-quick-triage');

    await new Promise((r) => setTimeout(r, 30));
    assert.equal(reqCount, 1, 'Auto-recovery must continue with skipPermissionRequest without re-prompting');
    assert.notEqual(
      byId.get('run-status-pill').hidden,
      true,
      'Auto-recovery must advance launchQuickTriage into live run execution'
    );

    // Second stray callback must be a no-op (guarded by lateRetried)
    capturedCb?.(true);
    assert.equal(reqCount, 1);
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.chrome = prevChrome;
    globalThis.indexedDB = prevIdb;
    globalThis.localStorage = prevLs;
    globalThis.fetch = prevFetch;
  }
});
