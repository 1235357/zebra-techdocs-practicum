import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { computeWordDiffTokens } from '../extension/word-diff.mjs';
import { buildKnowledgeUniverseGraph } from '../extension/universe-model.mjs';
import { createUniverseController } from '../extension/universe-canvas.mjs';
import { cloneBuiltinShowcaseRun } from '../extension/showcase-run.mjs';
import {
  DEFAULT_LAYOUT,
  applyLayoutToDom,
  getFlaggedForumTopicsForQueue,
  getStudioStateForTest,
  handleGlobalEscapeKey,
  normalizeLayoutPrefs,
  renderBatchVersionQueue,
  renderCaseCards,
  renderExecutiveBriefDom,
  renderPatternsAndExports,
  renderWordDiffContainer,
  resetStudioStateForTest,
  toggleTheaterPanel,
} from '../extension/console-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');
const BANNED_TOKENS = [
  '192.168.',
  'c3dgx0',
  '127.0.0.1',
  'localhost',
  'northwestern.edu',
  'classic-harness.html',
];

class MockText {
  constructor(t) {
    this.nodeType = 3;
    this.textContent = String(t ?? '');
    this.parentNode = null;
  }
}

class MockEl {
  constructor(tag) {
    this.nodeType = 1;
    this.tagName = String(tag || 'div').toUpperCase();
    this.id = '';
    this.className = '';
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.open = false;
    this.value = '';
    this.type = '';
    this.href = '';
    this.title = '';
    this.dataset = {};
    this.attrs = {};
    this.childNodes = [];
    this.parentNode = null;
    this.styleMap = new Map();
    this._listeners = new Map();
    this.focused = false;
    this.scrolled = false;
    this.style = {
      setProperty: (k, v) => this.styleMap.set(k, String(v)),
      getPropertyValue: (k) => this.styleMap.get(k) || '',
    };
    this.classList = {
      add: (...cls) => {
        const s = new Set(this.className.split(/\s+/).filter(Boolean));
        for (const c of cls) s.add(c);
        this.className = [...s].join(' ');
      },
      remove: (...cls) => {
        const s = new Set(this.className.split(/\s+/).filter(Boolean));
        for (const c of cls) s.delete(c);
        this.className = [...s].join(' ');
      },
      contains: (c) => this.className.split(/\s+/).includes(c),
      toggle: (c, force) => {
        const s = new Set(this.className.split(/\s+/).filter(Boolean));
        const next = force === undefined ? !s.has(c) : Boolean(force);
        if (next) s.add(c);
        else s.delete(c);
        this.className = [...s].join(' ');
        return next;
      },
    };
  }
  get firstChild() { return this.childNodes[0] || null; }
  get parentElement() { return this.parentNode; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.childNodes = v ? [new MockText(v)] : []; }
  appendChild(c) { c.parentNode = this; this.childNodes.push(c); return c; }
  prepend(c) { c.parentNode = this; this.childNodes.unshift(c); return c; }
  removeChild(c) {
    const i = this.childNodes.indexOf(c);
    if (i >= 0) { this.childNodes.splice(i, 1); c.parentNode = null; }
    return c;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
    if (k === 'open') this.open = true;
    if (k === 'hidden') this.hidden = true;
    if (k.startsWith('data-')) {
      this.dataset[k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())] = String(v);
    }
  }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  removeAttribute(k) {
    delete this.attrs[k];
    if (k === 'open') this.open = false;
    if (k === 'hidden') this.hidden = false;
    if (k === 'href') this.href = '';
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  dispatchEvent(type, ev = {}) {
    for (const fn of this._listeners.get(type) || []) fn(ev);
  }
  click() { if (!this.disabled) this.dispatchEvent('click', { target: this }); }
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
  closest() { return null; }
  getBoundingClientRect() { return { left: 100, top: 100, right: 500, bottom: 400, width: 400, height: 300 }; }
  querySelectorAll(sel) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.childNodes || []) {
        if (ch instanceof MockEl) {
          if (selMatches(ch, sel)) out.push(ch);
          walk(ch);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function selMatches(el, sel) {
  const s = sel.trim();
  if (s.startsWith('#')) return el.id === s.slice(1);
  if (s.includes('.') && !s.startsWith('.')) {
    const [tag, cls] = s.split('.');
    return el.tagName === tag.toUpperCase() && el.classList.contains(cls);
  }
  if (s.startsWith('.')) return el.classList.contains(s.slice(1));
  if (s.startsWith('[') && s.endsWith(']')) {
    const [k, raw] = s.slice(1, -1).split('=');
    const val = raw?.replace(/^"|"$/g, '');
    return val === undefined ? el.hasAttribute(k) : el.getAttribute(k) === val;
  }
  return el.tagName === s.toUpperCase();
}

function createV61MockDoc() {
  const byId = new Map();
  const root = new MockEl('html');
  const doc = {
    hidden: false,
    documentElement: root,
    body: new MockEl('body'),
    createElement: (t) => new MockEl(t),
    createElementNS: (_ns, t) => new MockEl(t),
    createTextNode: (t) => new MockText(t),
    getElementById: (id) => byId.get(id) || null,
    querySelectorAll: (sel) => doc.body.querySelectorAll(sel),
    querySelector: (sel) => doc.body.querySelector(sel),
    addEventListener: () => {},
  };
  const reg = (tag, id, cls = '', parent = doc.body) => {
    const el = new MockEl(tag);
    el.id = id;
    if (cls) el.className = cls;
    byId.set(id, el);
    parent.appendChild(el);
    return el;
  };
  const shell = reg('div', 'app-shell', 'app-shell');
  reg('div', 'studio-live-toast', 'studio-toast', shell).hidden = true;
  reg('span', 'studio-live-toast-text', '', byId.get('studio-live-toast'));
  reg('button', 'btn-toast-undo', 'btn-sm', byId.get('studio-live-toast')).hidden = true;
  reg('div', 'console-grid', 'console-grid', shell);
  reg('div', 'sky-shell', 'sky-shell', shell);
  reg('div', 'mini-universe-stage', 'mini-universe-stage', shell);
  reg('div', 'splitter-console', 'pane-splitter', shell);
  reg('div', 'splitter-sky', 'pane-splitter', shell);
  reg('div', 'splitter-minimap', 'pane-splitter', shell);
  reg('button', 'btn-restore-console-left', '', shell);
  reg('button', 'btn-restore-console-right', '', shell);
  reg('button', 'btn-restore-sky-inspector', '', shell);
  reg('button', 'btn-collapse-console-left', '', shell);
  reg('button', 'btn-collapse-console-right', '', shell);
  reg('button', 'btn-collapse-sky-inspector', '', shell);
  reg('select', 'select-density', '', shell);
  reg('details', 'details-report-brief', '', shell);
  reg('details', 'details-report-charts', '', shell);
  reg('details', 'details-report-patterns', '', shell);
  reg('details', 'details-raw-markdown', '', shell);
  reg('div', 'editorial-preview-summary', '', shell);
  reg('div', 'analytics-charts-wrap', '', shell);
  reg('div', 'pattern-summary-container', '', shell);
  reg('pre', 'markdown-report-preview', '', shell);
  reg('span', 'cases-sample-study-pill', '', shell).hidden = true;
  reg('div', 'review-progress-bar', '', shell).hidden = true;
  reg('span', 'review-progress-text', '', byId.get('review-progress-bar'));
  reg('progress', 'review-progress-meter', '', byId.get('review-progress-bar'));
  reg('input', 'input-case-search', '', shell);
  reg('button', 'btn-clear-case-search', '', shell).hidden = true;
  reg('div', 'case-facet-row', '', shell).hidden = true;
  reg('div', 'cases-advisory-note', '', shell).hidden = true;
  reg('div', 'batch-action-bar', '', shell).hidden = true;
  reg('span', 'batch-selection-count', '', byId.get('batch-action-bar'));
  reg('span', 'cases-pagination-info', '', shell);
  reg('button', 'btn-prev-page', '', shell);
  reg('button', 'btn-next-page', '', shell);
  reg('div', 'cases-container', '', shell);
  reg('div', 'batch-version-queue', '', shell).hidden = true;
  reg('div', 'case-filter-bar', '', shell);
  reg('dialog', 'quote-inspector-modal', 'inspector-dialog', shell);
  reg('button', 'btn-maximize-inspector', '', shell);
  reg('section', 'instant-lint-card', 'panel', shell);
  reg('button', 'btn-maximize-lint', '', shell);
  return { doc, byId };
}

test('v0.64.0: word-diff.mjs pure-DOM LCS tokens and 400-token fallback bound', () => {
  assert.deepEqual(computeWordDiffTokens('', ''), []);
  assert.deepEqual(computeWordDiffTokens('same text', 'same text'), [{ op: 'equal', text: 'same text' }]);
  assert.deepEqual(computeWordDiffTokens('', 'added'), [{ op: 'ins', text: 'added' }]);
  assert.deepEqual(computeWordDiffTokens('removed', ''), [{ op: 'del', text: 'removed' }]);

  const tokens = computeWordDiffTokens(
    'URI of the source file on server.',
    'URI of the destination file on server.'
  );
  assert.ok(tokens.some((t) => t.op === 'del' && t.text.includes('source')));
  assert.ok(tokens.some((t) => t.op === 'ins' && t.text.includes('destination')));
  assert.equal(tokens.filter((t) => t.op !== 'ins').map((t) => t.text).join(''), 'URI of the source file on server.');
  assert.equal(tokens.filter((t) => t.op !== 'del').map((t) => t.text).join(''), 'URI of the destination file on server.');

  // >400 differing tokens triggers O(1) whole-block fallback cleanly
  const bigA = Array.from({ length: 450 }, (_, i) => `old${i}`).join(' ');
  const bigB = Array.from({ length: 450 }, (_, i) => `new${i}`).join(' ');
  const t0 = Date.now();
  const fb = computeWordDiffTokens(bigA, bigB);
  const elapsed = Date.now() - t0;
  assert.ok(elapsed < 100, `Fallback took too long: ${elapsed}ms`);
  assert.deepEqual(fb.map((x) => x.op), ['del', 'ins']);
});

test('v0.64.0: popup.* minimal import boundary, CSP hygiene, and background.js lint/activeTab separation', async () => {
  const [popupHtml, popupCss, popupJs, bgJs, harnessHtml, consoleCss] = await Promise.all([
    fs.readFile(path.join(extDir, 'popup.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.css'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.js'), 'utf8'),
    fs.readFile(path.join(extDir, 'background.js'), 'utf8'),
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'console.css'), 'utf8'),
  ]);

  // popup.js imports ONLY ./doc-linter.mjs
  const imports = [...popupJs.matchAll(/^\s*import\s+[\s\S]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['./doc-linter.mjs'], `popup.js must import ONLY ./doc-linter.mjs, got ${imports}`);

  // Zero innerHTML, zero HTML style="", zero banned dev tokens in all new popup files
  assert.equal(/\sstyle\s*=/i.test(popupHtml), false);
  assert.equal(/\sstyle\s*=/i.test(harnessHtml), false);
  assert.equal(/\.innerHTML\b/.test(popupJs), false);
  assert.equal(/setAttribute\(\s*['"]style['"]/i.test(popupJs), false);
  for (const [name, src] of [['popup.html', popupHtml], ['popup.css', popupCss], ['popup.js', popupJs]]) {
    for (const tok of BANNED_TOKENS) {
      assert.equal(src.includes(tok), false, `Banned token "${tok}" leaked in ${name}`);
    }
    assert.equal(src.includes('->'), false, `ASCII -> found in ${name}`);
  }

  // Gesture-safe pre-fetched windowId & explicit tabId in popup.js
  assert.match(popupJs, /chrome\.windows\?\.getCurrent/);
  assert.match(popupJs, /CAPTURE_TECHDOCS_TAB_FOR_LINT', \{ tabId: preFetchedTabId \}/);
  assert.match(popupJs, /chrome\.sidePanel\.open\(\{ windowId: winId \}\)/);

  // background.js updates
  assert.ok(bgJs.includes("'/popup.html'"), 'background.js ALLOWED_PAGES must include /popup.html');
  assert.ok(bgJs.includes('(?:thread|forum)\\/\\d{1,12}'), 'background.js must accept /forum/<id>');
  assert.equal(bgJs.includes('openPanelOnActionClick'), false, 'Must remove openPanelOnActionClick');
  assert.equal(bgJs.includes('chrome.action?.onClicked'), false, 'Must remove action.onClicked');
  assert.ok(bgJs.includes("case 'CAPTURE_TECHDOCS_TAB_FOR_LINT':"));
  assert.ok(bgJs.includes('activeTabMatch') && bgJs.includes('backgroundZebraTab'));

  // harness.html polish checks
  assert.ok(harnessHtml.includes('↗ Full Tab'), 'Topbar must read ↗ Full Tab');
  assert.equal(harnessHtml.includes('↗ Full View'), false);
  assert.equal(/id="link-uni-guide"[^>]*href=/.test(harnessHtml), false, '#link-uni-guide must omit fallback href');
  assert.equal(/id="inspector-link"[^>]*href=/.test(harnessHtml), false, '#inspector-link must omit fallback href');
  for (const splitterId of ['splitter-console', 'splitter-minimap', 'splitter-sky']) {
    const match = harnessHtml.match(new RegExp(`<div[\\s\\S]*?id="${splitterId}"[\\s\\S]*?>`));
    assert.ok(match, `Missing #${splitterId}`);
    assert.ok(match[0].includes('role="separator"'));
    assert.ok(match[0].includes('tabindex="0"'));
    assert.ok(match[0].includes('aria-orientation='));
    assert.ok(match[0].includes('aria-valuemin='));
    assert.ok(match[0].includes('aria-valuemax='));
    assert.ok(match[0].includes('aria-valuenow='));
    assert.ok(match[0].includes('aria-controls='));
  }

  // console.css removes content-visibility: auto from .case-card and keeps Emil rules
  assert.equal(/content-visibility\s*:\s*auto/i.test(consoleCss), false);
  assert.equal(/transition\s*:[^;]*\ball\b/i.test(consoleCss), false);
  assert.ok(consoleCss.includes('cubic-bezier(0.23, 1, 0.32, 1)'));
  assert.ok(popupCss.includes('cubic-bezier(0.23, 1, 0.32, 1)'));
  assert.ok(consoleCss.includes('.is-theater'));
});

test('v0.64.0: normalizeLayoutPrefs clamping/fallback, applyLayoutToDom CSSOM, Esc precedence & Theater focus', () => {
  const { doc, byId } = createV61MockDoc();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    resetStudioStateForTest();

    // Corrupt / wrong schemaVersion / NaN fallback
    assert.deepEqual(normalizeLayoutPrefs(null), DEFAULT_LAYOUT);
    assert.deepEqual(normalizeLayoutPrefs({ schemaVersion: 99, consoleSplitPct: 10 }), DEFAULT_LAYOUT);
    const clamped = normalizeLayoutPrefs({
      schemaVersion: 1,
      consoleSplitPct: 95,
      consoleLeftCollapsed: true,
      consoleRightCollapsed: true,
      skySplitPct: 10,
      miniMapHeightPx: 999,
      swarmDrawerWidthPx: 999,
      density: 'huge',
      uiDensity: 'huge',
      fontScale: '200',
      uiFontScale: 9,
      colorScheme: 'neon',
      accentPreset: 'orange',
    });
    assert.equal(clamped.consoleSplitPct, 68);
    assert.equal(clamped.consoleLeftCollapsed && clamped.consoleRightCollapsed, false, 'Both panes cannot collapse together');
    assert.equal(clamped.skySplitPct, 45);
    assert.equal(clamped.miniMapHeightPx, 520);
    assert.equal(clamped.swarmDrawerWidthPx, 760);
    assert.equal(clamped.density, 'comfortable');
    assert.equal(clamped.uiDensity, 'comfortable');
    assert.equal(clamped.fontScale, '100');
    assert.equal(clamped.uiFontScale, 1);
    assert.equal(clamped.colorScheme, 'system');
    assert.equal(clamped.accentPreset, 'terracotta');

    applyLayoutToDom(clamped, { save: false });
    assert.equal(byId.get('console-grid').styleMap.get('--console-split-pct'), '68');
    assert.equal(byId.get('sky-shell').styleMap.get('--sky-split-pct'), '45');
    assert.equal(byId.get('mini-universe-stage').styleMap.get('--mini-map-height-px'), '520');
    assert.equal(doc.documentElement.dataset.fontScale, '100');

    // Esc precedence: modal -> theater -> search -> noop
    const modal = byId.get('quote-inspector-modal');
    const lintCard = byId.get('instant-lint-card');
    const maxLintBtn = byId.get('btn-maximize-lint');
    const search = byId.get('input-case-search');
    search.value = 'scanner';
    toggleTheaterPanel(lintCard, maxLintBtn);
    assert.equal(lintCard.classList.contains('is-theater'), true);
    modal.open = true;

    assert.equal(handleGlobalEscapeKey(), 'modal');
    modal.open = false;
    assert.equal(handleGlobalEscapeKey(), 'theater');
    assert.equal(maxLintBtn.focused, true, 'Exiting Theater must restore trigger focus');
    assert.equal(handleGlobalEscapeKey(), 'search');
    assert.equal(search.value, '');
    assert.equal(handleGlobalEscapeKey(), 'noop');
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
  }
});

test('v0.64.0: Phrasing-only KPI buttons, role=group SVG bars, Pattern buttons without raw IDs, Approve guard, pure-DOM diff, version queue & Undo', () => {
  const { doc, byId } = createV61MockDoc();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    resetStudioStateForTest();
    const run = cloneBuiltinShowcaseRun();
    // Add an UNRESOLVED draftless case to verify disabled Approve guard + aria-describedby
    run.caseLedger.push({
      id: 'UNRES-NO-DRAFT',
      title: 'Unverified device question',
      product: 'datawedge',
      forum_url: 'https://developer.zebra.com/forum/25998',
      edition: 'DataWedge 13.0',
      evidenceMatchLevel: 'FAMILY_OR_MISSING',
      hasExactEditionEvidence: false,
      finalDisposition: 'UNRESOLVED',
      primaryTheme: 'UNRESOLVED_EVIDENCE_GAP',
      answerability: 'INSUFFICIENT',
      cautiousAnswer: 'Need exact version.',
      proposedRevisionDraft: null,
      evidence: [],
      verifiedClaims: [],
    });
    // Add a MINOR_LINE_PATCH case with patchNote & archiveRedirectNotice
    run.caseLedger[0].evidenceMatchLevel = 'MINOR_LINE_PATCH';
    run.caseLedger[0].hasExactEditionEvidence = false;
    run.caseLedger[0].patchNote = 'Matched minor line 5.4 for patch 5.4.1.';
    run.caseLedger[0].archiveRedirectNotice = true;
    getStudioStateForTest().activeRun = run;

    renderPatternsAndExports(run);
    const briefHost = byId.get('editorial-preview-summary');
    const kpiBtns = briefHost.querySelectorAll('button.exec-brief-card');
    assert.equal(kpiBtns.length, 4, 'All 4 KPI cards must be clickable <button> elements');
    for (const b of kpiBtns) {
      const nonPhrasing = b.childNodes.filter((c) => c.nodeType === 1 && c.tagName !== 'SPAN');
      assert.equal(nonPhrasing.length, 0, 'KPI <button> must contain ONLY phrasing <span> children');
    }

    // Analytics SVG uses role="group" + role="button" bar rows
    const svgs = byId.get('analytics-charts-wrap').querySelectorAll('svg');
    assert.ok(svgs.length >= 2);
    for (const s of svgs) assert.equal(s.getAttribute('role'), 'group');
    assert.ok(byId.get('analytics-charts-wrap').querySelectorAll('.analytics-bar-row').length >= 4);

    // Pattern table hides raw SHOW-* IDs and exposes dedicated Filter Cases + Map buttons
    const patText = byId.get('pattern-summary-container').textContent;
    assert.equal(patText.includes('SHOW-'), false, 'Pattern table must hide raw SHOW-* IDs');
    assert.ok(patText.includes('Filter Cases'));
    assert.ok(patText.includes('Inspect Pattern on Map →'));

    // Case cards: single Sample Study indicator, Approve guard, patchNote, archive notice, word diff <del>/<ins>, honest reply heading
    renderCaseCards(run);
    assert.equal(byId.get('cases-sample-study-pill').hidden, true);
    const unresCard = byId.get('cases-container').querySelectorAll('.case-card').find((c) => c.dataset.caseId === 'UNRES-NO-DRAFT');
    const approveDisabled = unresCard.querySelectorAll('button').find((b) => b.textContent === 'Approve Suggestion');
    assert.equal(approveDisabled.disabled, true);
    assert.equal(approveDisabled.getAttribute('aria-describedby'), 'approve-guard-UNRES-NO-DRAFT');
    assert.ok(unresCard.textContent.includes('Suggested Developer Reply'));

    // NO_CHANGE_CANDIDATE hides Approve Suggestion & offers Confirm Keep Unchanged
    const clearCard = byId.get('cases-container').querySelectorAll('.case-card').find((c) => c.dataset.caseId === 'SHOW-DW-INTENT15');
    assert.equal(clearCard.querySelectorAll('button').some((b) => b.textContent === 'Approve Suggestion'), false);
    assert.ok(clearCard.querySelectorAll('button').some((b) => b.textContent === 'Confirm Keep Unchanged'));
    assert.ok(clearCard.querySelectorAll('button').some((b) => b.textContent === 'Reopen for Review'));

    // MINOR_LINE_PATCH card with draft keeps Approve Suggestion enabled + displays patch & archive pills + column-split <del>/<ins>
    const snCard = byId.get('cases-container').querySelectorAll('.case-card').find((c) => c.dataset.caseId === 'SHOW-SN-FILEMGR');
    const snApprove = snCard.querySelectorAll('button').find((b) => b.textContent === 'Approve Suggestion');
    assert.equal(snApprove.disabled, false);
    assert.ok(snCard.textContent.includes('Matched minor line 5.4 for patch 5.4.1.'));
    assert.ok(snCard.textContent.includes('Live browser redirects to Zebra archive site'));
    const origCol = snCard.querySelector('.diff-col-original');
    const propCol = snCard.querySelector('.diff-col-proposed');
    assert.ok(origCol && propCol, 'Diff card must render both original and proposed columns');
    assert.ok(origCol.querySelectorAll('del').length >= 1, 'Left column must emit <del> nodes');
    assert.equal(origCol.querySelectorAll('ins').length, 0, 'Left column must emit zero <ins> nodes');
    assert.ok(propCol.querySelectorAll('ins').length >= 1, 'Right column must emit <ins> nodes');
    assert.equal(propCol.querySelectorAll('del').length, 0, 'Right column must emit zero <del> nodes');

    // Reopen hint appears only on cards showing Reopen for Review (uses Unicode ≥, never ASCII >=)
    const snNoteInput = snCard.querySelector('.adjudication-bar').querySelector('input');
    assert.equal(snNoteInput.placeholder, 'Optional reviewer note…');
    const reopenNoteInput = clearCard.querySelector('.adjudication-bar').querySelector('input');
    assert.ok(reopenNoteInput.placeholder.includes('≥ 10 characters'), `Expected ≥ 10 characters, got ${reopenNoteInput.placeholder}`);
    assert.equal(reopenNoteInput.placeholder.includes('>='), false);

    // Pure-DOM word diff helper check (both, original-only, proposed-only)
    const host = doc.createElement('div');
    renderWordDiffContainer(host, 'source file', 'destination file', doc);
    assert.equal(host.querySelectorAll('del')[0].textContent, 'source');
    assert.equal(host.querySelectorAll('ins')[0].textContent, 'destination');
    renderWordDiffContainer(host, 'source file', 'destination file', doc, 'original');
    assert.equal(host.querySelectorAll('del').length, 1);
    assert.equal(host.querySelectorAll('ins').length, 0);
    renderWordDiffContainer(host, 'source file', 'destination file', doc, 'proposed');
    assert.equal(host.querySelectorAll('del').length, 0);
    assert.equal(host.querySelectorAll('ins').length, 1);

    // safeComputeEffective parity: blocked APPROVE_CANDIDATE clears note, invalid <10 char REOPEN_DOC_REVIEW is rejected
    run.humanReviews.push(
      { caseId: 'UNRES-NO-DRAFT', decision: 'APPROVE_CANDIDATE', note: 'stale note should hide', timestamp: '2026-12-23T00:00:00.000Z' },
      { caseId: 'SHOW-DW-INTENT15', decision: 'REOPEN_DOC_REVIEW', note: 'too short', timestamp: '2026-12-23T00:00:01.000Z' }
    );
    renderCaseCards(run);
    const unresAfter = byId.get('cases-container').querySelectorAll('.case-card').find((c) => c.dataset.caseId === 'UNRES-NO-DRAFT');
    assert.equal(unresAfter.querySelector('.adjudication-bar').querySelector('input').value, '');
    const clearAfter = byId.get('cases-container').querySelectorAll('.case-card').find((c) => c.dataset.caseId === 'SHOW-DW-INTENT15');
    assert.ok(clearAfter.textContent.includes('Docs Already Clear'), 'Invalid <10 char REOPEN_DOC_REVIEW must not reopen card');

    // Inline version-confirmation queue filter + chips
    const flagged = getFlaggedForumTopicsForQueue(
      [
        { sourceUrl: 'https://developer.zebra.com/content/wt5400/', versionStatus: 'MULTIPLE_VERSIONS_NEEDS_SELECTION' },
        { sourceUrl: 'https://developer.zebra.com/content/unknown-ver', versionStatus: 'VERSION_UNKNOWN' },
        { sourceUrl: 'https://developer.zebra.com/content/single-ver', versionStatus: 'REPORTED_MENTION_REQUIRES_REVIEW' },
      ],
      ['https://developer.zebra.com/content/wt5400', 'https://developer.zebra.com/content/single-ver']
    );
    assert.deepEqual(flagged.map((f) => f.sourceUrl), ['https://developer.zebra.com/content/wt5400/']);

    renderBatchVersionQueue([
      {
        sourceUrl: 'https://developer.zebra.com/content/wt5400',
        title: 'WT5400 barcode decoders',
        versionStatus: 'MULTIPLE_VERSIONS_NEEDS_SELECTION',
        versionMentions: [
          { product: 'datawedge', version: '13.0.325' },
          { product: 'datawedge', version: '11.4.505' },
        ],
      },
    ]);
    const qHost = byId.get('batch-version-queue');
    assert.equal(qHost.hidden, false);
    const chip = qHost.querySelectorAll('button').find((b) => b.textContent === 'Use DataWedge 13.0.325');
    assert.ok(chip);
    chip.click();
    assert.equal(getStudioStateForTest().resolvedForumVersionsByUrl['https://developer.zebra.com/content/wt5400'].version, '13.0.325');
  } finally {
    resetStudioStateForTest();
    globalThis.document = prevDoc;
  }
});

test('v0.64.0: universe-canvas.mjs hard Sun-label exclusion (zero overlap with Current Analysis) & rAF ResizeObserver', () => {
  const { doc } = createV61MockDoc();
  const prevDoc = globalThis.document;
  const prevRO = globalThis.ResizeObserver;
  const prevRAF = globalThis.requestAnimationFrame;
  const prevCAF = globalThis.cancelAnimationFrame;

  const drawnBoxes = [];
  let roCallback = null;
  let rafQueue = [];
  globalThis.document = doc;
  globalThis.ResizeObserver = class {
    constructor(cb) { roCallback = cb; }
    observe() {}
    disconnect() {}
  };
  globalThis.requestAnimationFrame = (fn) => { rafQueue.push(fn); return rafQueue.length; };
  globalThis.cancelAnimationFrame = () => { rafQueue = []; };

  // Minimal canvas context capturing text labels drawn at (x, y)
  const makeCtx = () => ({
    save() {}, restore() {}, setTransform() {}, clearRect() {}, fillRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
    arc() {}, ellipse() {}, fill() {}, stroke() {}, setLineDash() {},
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t).length * 6 }; },
    fillText(text, x, y) { drawnBoxes.push({ text, x, y }); },
  });

  try {
    const graph = buildKnowledgeUniverseGraph(cloneBuiltinShowcaseRun());
    for (const [w, h, compact] of [[380, 260, true], [760, 460, false]]) {
      drawnBoxes.length = 0;
      const stage = doc.createElement('div');
      stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h });
      const canvasEl = doc.createElement('canvas');
      canvasEl.getContext = () => makeCtx();
      stage.appendChild(canvasEl);

      const ctrl = createUniverseController(canvasEl, { compact });
      ctrl.setGraph(graph);
      ctrl.setTheme({ scheme: 'dark', brandColor: '#8ab0ff', paperColor: '#181b20', inkColor: '#eceae4' });
      ctrl.setActive(true);

      const sunBox = drawnBoxes.find((b) => b.text === 'Current Analysis');
      assert.ok(sunBox, `Sun label must draw on compact=${compact}`);
      const padH = compact ? 18 : 21;
      for (const b of drawnBoxes) {
        if (b.text === 'Current Analysis' || b.text.length <= 1) continue; // skip single glyphs inside orbs
        const bw = b.text.length * 6 + 12;
        const sw = sunBox.text.length * 6 + 12;
        const overlapX = Math.abs(b.x - sunBox.x) < (bw + sw) / 2;
        const overlapY = Math.abs(b.y - sunBox.y) < padH;
        assert.equal(overlapX && overlapY, false, `Label "${b.text}" overlapped "Current Analysis" on compact=${compact}`);
      }

      // ResizeObserver coalesces multiple bursts into a single rAF callback
      rafQueue = [];
      roCallback?.();
      roCallback?.();
      roCallback?.();
      assert.equal(rafQueue.length, 1, 'ResizeObserver must coalesce bursts into one rAF');
      ctrl.destroy();
    }
  } finally {
    globalThis.document = prevDoc;
    globalThis.ResizeObserver = prevRO;
    globalThis.requestAnimationFrame = prevRAF;
    globalThis.cancelAnimationFrame = prevCAF;
  }
});

test('v0.64.0 polish: @layer utilities overrides, popup/background guards, console-ui polish & smart 3D labels', async () => {
  const [consoleCss, popupCss, popupJs, bgJs, uiJs] = await Promise.all([
    fs.readFile(path.join(extDir, 'console.css'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.css'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.js'), 'utf8'),
    fs.readFile(path.join(extDir, 'background.js'), 'utf8'),
    fs.readFile(path.join(extDir, 'console-ui.mjs'), 'utf8'),
  ]);

  // 1. @layer utilities contains density & Theater overrides (beats @layer components)
  const utilStart = consoleCss.indexOf('@layer utilities {');
  assert.ok(utilStart > consoleCss.indexOf('@layer components {'), '@layer utilities must follow @layer components');
  const utilBlock = consoleCss.slice(utilStart);
  const preUtil = consoleCss.slice(0, utilStart);
  for (const sel of [
    ':root[data-density="compact"] .case-card',
    ':root[data-density="detailed"] .case-card',
    '#universe-panel.is-theater .sky-stage',
    '.is-theater {',
  ]) {
    assert.ok(utilBlock.includes(sel), `Expected "${sel}" inside @layer utilities`);
    assert.equal(preUtil.includes(sel), false, `"${sel}" must not remain before @layer utilities`);
  }

  // Search box, progress bar track, matching diff column heights, sticky 380px CTA
  assert.match(consoleCss, /\.search-box-wrap\s*\{[\s\S]*?flex:\s*1 1 220px;[\s\S]*?min-inline-size:\s*210px;[\s\S]*?inline-size:\s*100%;/);
  assert.match(consoleCss, /\.review-progress-strip progress\s*\{[\s\S]*?border:\s*1px solid var\(--line-strong\);[\s\S]*?background-color:\s*var\(--paper\);/);
  assert.match(consoleCss, /\.diff-col\s*\{[\s\S]*?align-self:\s*stretch;[\s\S]*?height:\s*100%;/);
  assert.match(consoleCss, /@media \(max-width:\s*520px\)[\s\S]*?\.sticky-cta-dock/);

  // 2. popup.css [hidden], popup.js guards & checksRun=8, background.js activeFocused-only match
  assert.match(popupCss, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(popupJs, /result\?\.checksRun\s*\|\|\s*8/);
  assert.match(popupJs, /activeTabKind\s*!==\s*'internal'/);
  assert.match(popupJs, /activeTabKind\s*!==\s*'non-zebra'/);
  assert.match(popupJs, /await Promise\.all\(\[tabsReadyPromise,\s*inspectReadyPromise\]\)/);
  assert.equal(bgJs.includes('[...activeFocused, ...allActive]'), false, 'activeTabMatch must not pull background Chrome windows');
  assert.ok(bgJs.includes('activeTabKind'));

  // 3. console-ui.mjs polish (#177 #2, #7, #9-#14 + AI Ready probe honesty)
  assert.ok(uiJs.includes('syncBatchVersionQueueFromReceipts(state.readyForumReceipts);'));
  assert.equal(/if\s*\(state\.providerProbedOk === true \|\| completedLlmCount > 0\)/.test(uiJs), false, 'Must not fake AI Ready from imported run');
  assert.match(uiJs, /runInstantLintFetchUrl[\s\S]*?if\s*\(parsed\.search\)/);
  assert.match(uiJs, /runInstantLintFetchUrl[\s\S]*?1500000/);
  assert.match(uiJs, /runInstantLintFetchUrl[\s\S]*?AbortController/);
  assert.ok(uiJs.includes("el.addEventListener('pointercancel'"));
  assert.ok(uiJs.includes('btn-batch-export-csv'));
  assert.ok(uiJs.includes('buildHarnessCsv(subset)'));
  assert.ok(uiJs.includes('const resolvedVersionsCopy = { ...state.resolvedForumVersionsByUrl };'));
  assert.equal((uiJs.match(/resetKeyboardCaseFocus\(\)/g) || []).length >= 9, true);

  // 4. Smart 3D labels: strip trailing stop-words, split mashed slugs, enrich generic headings
  const labelRun = {
    runId: 'v61-smart-labels',
    status: 'COMPLETED_PENDING_HUMAN_REVIEW',
    humanReviews: [],
    caseLedger: [
      {
        id: 'F-stop-1',
        title: 'How to configure a scanner profile',
        product: 'datawedge',
        forum_url: 'https://developer.zebra.com/forum/1001',
        edition: 'DataWedge 15.0',
        hasExactEditionEvidence: true,
        finalDisposition: 'NO_CHANGE_CANDIDATE',
        primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
        answerability: 'COMPLETE',
        cautiousAnswer: 'Ok.',
        evidence: [
          {
            id: 'E1',
            url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/registerfornotification/',
            product: 'datawedge',
            sourceScope: 'EXACT_EDITION_CANDIDATE',
            sourceEdition: '15.0',
            sectionHeading: '',
            facts: 'Register notifications.',
          },
          {
            id: 'E2',
            url: 'https://techdocs.zebra.com/enterprise-browser/3-3/api/webview/',
            product: 'enterprise-browser',
            sourceScope: 'EXACT_EDITION_CANDIDATE',
            sourceEdition: '3.3',
            sectionHeading: 'Syntax',
            facts: 'Syntax block.',
          },
          {
            id: 'E3',
            url: 'https://techdocs.zebra.com/enterprise-browser/3-3/guide/configreference/',
            product: 'enterprise-browser',
            sourceScope: 'EXACT_EDITION_CANDIDATE',
            sourceEdition: '3.3',
            sectionHeading: 'Fullscreen',
            facts: 'Fullscreen option.',
          },
        ],
        verifiedClaims: [],
      },
      {
        id: 'F-stop-2',
        title: 'How to remove the link icon',
        product: 'ehs',
        forum_url: 'https://developer.zebra.com/forum/1002',
        edition: 'Enterprise Home Screen 2.8',
        hasExactEditionEvidence: true,
        finalDisposition: 'NO_CHANGE_CANDIDATE',
        primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
        answerability: 'COMPLETE',
        cautiousAnswer: 'Ok.',
        evidence: [],
        verifiedClaims: [],
      },
    ],
  };
  const graph = buildKnowledgeUniverseGraph(labelRun);
  const s1 = graph.nodes.find((n) => n.id === 'case:F-stop-1');
  const s2 = graph.nodes.find((n) => n.id === 'case:F-stop-2');
  assert.equal(/\s+(?:a|an|the|to|of|for|with|in|on)$/i.test(s1.shortLabel), false, `Trailing stop-word in "${s1.shortLabel}"`);
  assert.equal(/\s+(?:a|an|the|to|of|for|with|in|on)$/i.test(s2.shortLabel), false, `Trailing stop-word in "${s2.shortLabel}"`);
  const g1 = graph.nodes.find((n) => n.kind === 'guide' && n.url?.includes('registerfornotification'));
  const g2 = graph.nodes.find((n) => n.kind === 'guide' && n.url?.includes('/webview/'));
  const g3 = graph.nodes.find((n) => n.kind === 'guide' && n.url?.includes('/configreference/'));
  assert.equal(s1.shortLabel, 'DW 15 · configure');
  assert.equal(s2.shortLabel, 'EHS 2.8 · remove');
  assert.equal(g1.shortLabel, 'Register Notify');
  assert.equal(g2.shortLabel, 'Webview · Syntax');
  assert.equal(g3.shortLabel, 'EB · Fullscreen');
});
