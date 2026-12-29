// Regression tests for Deliverable 2 v1.0.2 cold-read fixes (MAJOR #1-#4 + key MINORs).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ALL_RULE_IDS,
  LINT_RULES_VERSION,
  lintOfficialGuideText,
} from '../extension/doc-linter.mjs';
import {
  buildKnowledgeUniverseGraph,
  sanitizeVisibleDisplayText,
} from '../extension/universe-model.mjs';
import {
  buildKnowledgeUniverseFromSwarmSnapshot,
  renderKnowledgeUniverseInspector,
} from '../extension/universe-canvas.mjs';
import {
  buildHarnessPrintExecutiveBriefHtml,
  formatHumanLiveStatus,
} from '../extension/harness-exporter.mjs';
import {
  RECORDED_SWARM_BUNDLE,
  buildRecordedSwarmRunRecord,
} from '../extension/swarm/swarm-recorded-run.mjs';
import {
  createSwarmUiController,
  formatSwarmDisplayText,
} from '../extension/swarm/swarm-ui.mjs';
import { HOOK_CATALOG_VERSION } from '../extension/harness-hooks.mjs';
import { STUDIO_VERSION } from '../extension/console-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const harnessRoot = path.resolve(__dirname, '..');

function makeMiniDom() {
  class MiniEl {
    constructor(tag, doc) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.ownerDocument = doc;
      this.nodeType = 1;
      this.attributes = new Map();
      this.dataset = {};
      this.childNodes = [];
      this.parentNode = null;
      this.listeners = new Map();
      this.hidden = false;
      this.disabled = false;
      this.open = false;
      this.value = '';
      this._text = '';
      this.className = '';
      this.style = { setProperty() {} };
      const self = this;
      this.classList = {
        add(...cls) {
          const cur = new Set(String(self.className || '').split(/\s+/).filter(Boolean));
          for (const c of cls) if (c) cur.add(c);
          self.className = [...cur].join(' ');
        },
        remove(...cls) {
          const cur = new Set(String(self.className || '').split(/\s+/).filter(Boolean));
          for (const c of cls) cur.delete(c);
          self.className = [...cur].join(' ');
        },
        toggle(c, force) {
          const has = this.contains(c);
          const next = force === undefined ? !has : Boolean(force);
          if (next) this.add(c);
          else this.remove(c);
          return next;
        },
        contains(c) {
          return String(self.className || '').split(/\s+/).includes(c);
        },
      };
    }
    get id() { return this.attributes.get('id') || ''; }
    set id(v) { this.attributes.set('id', String(v)); }
    get textContent() {
      if (this.childNodes.length === 0) return this._text;
      return this.childNodes.map((c) => c.textContent || '').join('');
    }
    set textContent(v) {
      this.childNodes = [];
      this._text = String(v ?? '');
    }
    get firstChild() { return this.childNodes[0] || null; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    removeAttribute(k) { this.attributes.delete(k); }
    appendChild(child) {
      if (!child) return child;
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) this.childNodes.splice(idx, 1);
      child.parentNode = null;
      return child;
    }
    replaceChild(next, prev) {
      const idx = this.childNodes.indexOf(prev);
      if (idx >= 0) this.childNodes[idx] = next;
      next.parentNode = this;
      prev.parentNode = null;
      return prev;
    }
    insertBefore(next, ref) {
      const idx = this.childNodes.indexOf(ref);
      if (idx < 0) return this.appendChild(next);
      next.parentNode = this;
      this.childNodes.splice(idx, 0, next);
      return next;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    matches(sel) {
      if (!sel) return false;
      if (sel.startsWith('#')) return this.id === sel.slice(1);
      if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
      const attrMatch = sel.match(/^\[([a-z0-9-]+)="([^"]*)"\]$/i);
      if (attrMatch) return this.getAttribute(attrMatch[1]) === attrMatch[2];
      return this.tagName === sel.toUpperCase();
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.childNodes || []) {
          if (c.nodeType === 1) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  const doc = {
    body: null,
    documentElement: null,
    activeElement: null,
    createElement(tag) { return new MiniEl(tag, doc); },
    createElementNS(_ns, tag) { return new MiniEl(tag, doc); },
    createTextNode(txt) {
      return { nodeType: 3, textContent: String(txt ?? ''), parentNode: null, remove() {} };
    },
    addEventListener() {},
  };
  doc.body = new MiniEl('body', doc);
  doc.documentElement = new MiniEl('html', doc);
  doc.documentElement.appendChild(doc.body);
  return { doc, root: new MiniEl('div', doc) };
}

test('v1.0.2 MAJOR #1: doc-linter git-merge-conflict-marker counts uniquely, skips unrendered/code, matches all branches', () => {
  assert.equal(LINT_RULES_VERSION, '1.2.2');
  assert.equal(ALL_RULE_IDS.length, 10);
  assert.ok(ALL_RULE_IDS.includes('git-merge-conflict-marker'));

  const runHtml = (rawHtml) =>
    lintOfficialGuideText({
      url: 'https://techdocs.zebra.com/stagenow/latest/csp/file/',
      title: 'File Manager',
      rawHtml,
      bodyText: 'File Manager guide.',
      hasHtmlSource: true,
    });

  // Raw marker in <main> -> exact count 1
  const rawMain = runHtml('<body><main><p><<<<<<< HEAD\n=======\n>>>>>>> 02dae315830b971ac8f78a902c76e9804c7e72ea</p></main></body>');
  const rawHit = rawMain.findings.filter((f) => f.ruleId === 'git-merge-conflict-marker');
  assert.equal(rawHit.length, 1);
  assert.match(rawHit[0].detail, /Detected 1 unresolved/);
  assert.match(rawHit[0].detail, /02dae315/);
  assert.equal(rawMain.findings.some((f) => f.ruleId === 'edition-banner-mismatch'), false);

  // HTML-escaped marker in <main> -> exact count 1 (NO double-counting!)
  const escapedMain = runHtml('<body><main><p>&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD\n=======\n&gt;&gt;&gt;&gt;&gt;&gt;&gt; 02dae315830b971ac8f78a902c76e9804c7e72ea</p></main></body>');
  const escHit = escapedMain.findings.filter((f) => f.ruleId === 'git-merge-conflict-marker');
  assert.equal(escHit.length, 1);
  assert.match(escHit[0].detail, /Detected 1 unresolved/);

  // Two distinct markers -> exact count 2
  const twoMain = runHtml('<body><main><p><<<<<<< main\n=======\n>>>>>>> aaaaaaa</p><p><<<<<<< Updated upstream\n=======\n>>>>>>> bbbbbbb</p></main></body>');
  const twoHit = twoMain.findings.filter((f) => f.ruleId === 'git-merge-conflict-marker');
  assert.equal(twoHit.length, 1);
  assert.match(twoHit[0].detail, /Detected 2 unresolved/);

  // Extra spaces & standalone <<<<<<<
  assert.equal(runHtml('<body><main><p><<<<<<<   HEAD</p></main></body>').findings.filter((f) => f.ruleId === 'git-merge-conflict-marker').length, 1);
  assert.equal(runHtml('<body><main><p><<<<<<< </p></main></body>').findings.filter((f) => f.ruleId === 'git-merge-conflict-marker').length, 1);

  // Unrendered <script>, <style>, <!-- comment -->, and <pre><code> examples -> 0 hits!
  const unrendered = runHtml(
    '<html><head><script>var s = "<<<<<<< HEAD";</script><style>/* <<<<<<< main */</style></head>' +
      '<body><!-- <<<<<<< HEAD --><main><p>Git guide example:</p>' +
      '<pre><code>&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD\n=======\n&gt;&gt;&gt;&gt;&gt;&gt;&gt; abcdef0</code></pre></main></body></html>'
  );
  assert.equal(unrendered.findings.filter((f) => f.ruleId === 'git-merge-conflict-marker').length, 0);

  // Clean HTML -> 0 hits
  const clean = runHtml('<body><main><p>Clean File Manager documentation.</p></main></body>');
  assert.equal(clean.findings.filter((f) => f.ruleId === 'git-merge-conflict-marker').length, 0);
});

test('v1.0.2 MAJOR #2: sanitizeVisibleDisplayText never mutates TechDocs URLs containing /csp/ or product slugs', () => {
  const input = 'Checked: https://techdocs.zebra.com/stagenow/latest/csp/file/ and https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/ (CSP module).';
  const out = sanitizeVisibleDisplayText(input);
  assert.ok(out.includes('https://techdocs.zebra.com/stagenow/latest/csp/file/'), `URL mutated: ${out}`);
  assert.ok(out.includes('https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/'), `URL mutated: ${out}`);
  assert.ok(out.includes('configuration module module'), `Prose CSP rule must still apply outside URLs: ${out}`);
});

test('v1.0.2 MAJOR #3: Narrator Brief bar aligns 1:1 with semantic pills and separates Forest Ink cobalt vs emerald', async () => {
  const css = await fs.readFile(path.join(harnessRoot, 'extension', 'swarm', 'swarm.css'), 'utf8');
  assert.match(css, /:root\[data-scheme="forest"\][\s\S]*?--nar-fix:\s*#1d4996/);
  assert.match(css, /\.swarm-nar-pill\.is-fix/);
  assert.match(css, /\.swarm-nar-pill\.is-clear/);
  assert.match(css, /\.swarm-nar-pill\.is-info/);
  assert.match(css, /\.swarm-nar-pill\.is-timeout/);
  assert.equal(/style\s*=/i.test(css), false);

  const { doc, root } = makeMiniDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot({
    swarm_id: 'nar-test',
    title: 'Test Narrator',
    status: 'completed',
    read_only: true,
    members: [{ name: 'coordinator', role: 'coordinator', phase: 'WAITING' }],
    messages: [{ seq: 1, agent: 'coordinator', channel: 'main', text: 'Done.' }],
    plan: { goal: 'Audit', tasks: [] },
    meta: {
      viewSummary: {
        schema: 'zebra-swarm-view-v1',
        headline: '20-case replay recorded on v1.0.0',
        outcome_counts: { total_cases: 20, suggested_fix: 10, already_clear: 5, needs_info: 3, timed_out: 2, hold_for_review: 0 },
      },
    },
  });
  const barWrap = root.querySelector('.swarm-narrator-bar-wrap');
  assert.ok(barWrap, 'Expected rounded HTML wrapper around narrator SVG bar');
  const svg = barWrap.querySelector('svg');
  assert.equal(svg.getAttribute('viewBox'), '0 0 1000 10');
  const rects = svg.querySelectorAll('rect');
  assert.equal(rects.length, 4);
  const last = rects[rects.length - 1];
  assert.ok(Number(last.getAttribute('x')) + Number(last.getAttribute('width')) <= 1000);
  const pills = root.querySelectorAll('.swarm-nar-pill');
  assert.deepEqual(
    pills.map((p) => p.className.split(/\s+/).find((c) => c.startsWith('is-'))),
    ['is-fix', 'is-clear', 'is-info', 'is-timeout']
  );
  ctrl.dispose();
});

test('v1.0.2 MAJOR #4 + MINORs: replay hygiene, Graph 18==18 parity, no #c/#e/#d tags, Board read-only Fork hidden, PDF & Settings polish', async () => {
  const recSrc = await fs.readFile(path.join(harnessRoot, 'extension', 'swarm', 'swarm-recorded-run.mjs'), 'utf8');
  assert.equal(/campus_research-gpu-node/.test(recSrc), false);
  assert.equal(/Qwen3\.8-Flash-Next-FP4-Local/.test(recSrc), false);
  assert.equal(/https:\/\/techdo(?![a-z.])/.test(recSrc), false);
  assert.equal(/https:\/\/techdocs\.ze(?![a-z.])/.test(recSrc), false);
  const viewObj = JSON.parse(RECORDED_SWARM_BUNDLE.files['view.json']);
  assert.match(viewObj.title, /recorded on v1\.0\.0/i);
  assert.match(viewObj.headline, /recorded on v1\.0\.0/i);

  // Lowercase insufficient scrubbed in Simple View
  const cleanIns = formatSwarmDisplayText('Not insufficient; insufficient-evidence and insufficient context.', { raw: false });
  assert.equal(/\binsufficient\b/i.test(cleanIns), false, cleanIns);

  // Graph vs Knowledge Map Official Guide count parity (18 === 18) & zero #c/#e/#d/#v chips
  const recRun = buildRecordedSwarmRunRecord();
  const mapGraph = buildKnowledgeUniverseGraph(recRun);
  const kuSnap = buildKnowledgeUniverseFromSwarmSnapshot(
    {
      messages: RECORDED_SWARM_BUNDLE.files['board.jsonl'].split('\n').filter(Boolean).map(JSON.parse),
      members: Object.values(JSON.parse(RECORDED_SWARM_BUNDLE.files['members.json']).members),
    },
    recRun
  );
  assert.equal(kuSnap.guides.length, mapGraph.counts.guides, 'Swarm Graph & Knowledge Map must agree on unique Official Guide count');

  const { doc } = makeMiniDom();
  const insp = doc.createElement('div');
  renderKnowledgeUniverseInspector(insp, kuSnap.questions[0], { doc });
  assert.equal(insp.querySelectorAll('.ku-rule-code').length, 0, 'Raw #c/#e/#d/#v code tags must be hidden');

  // Board Simple View hides Fork from #N on read-only replay
  const { doc: bDoc, root: bRoot } = makeMiniDom();
  const bCtrl = createSwarmUiController({ rootEl: bRoot, doc: bDoc });
  bCtrl.setSnapshot({
    swarm_id: 'ro-replay',
    title: 'Read Only Replay',
    status: 'completed',
    read_only: true,
    members: [{ name: 'coordinator', role: 'coordinator', phase: 'WAITING' }],
    messages: [{ seq: 1, agent: 'coordinator', channel: 'main', text: 'Reviewed.' }],
    plan: { goal: 'Audit', tasks: [] },
  });
  bCtrl.selectSubTab('board');
  assert.equal(bRoot.querySelectorAll('.swarm-fork-btn').length, 0, 'Fork button hidden on Read-Only Simple View replay');
  bCtrl.dispose();

  // 2-page PDF Brief polishes
  assert.equal(formatHumanLiveStatus('UNKNOWN'), 'Pending Review');
  const briefHtml = buildHarnessPrintExecutiveBriefHtml(recRun, { includeStyleTag: false });
  assert.equal(/UNCHECKED/.test(briefHtml), false);
  assert.equal(/candidate\(s\)|control\(s\)|timed-out retry/i.test(briefHtml), false);
  assert.match(briefHtml, /Audit Outcome Snapshot/);
  assert.match(briefHtml, /diff-link-wrap/);

  // Settings placement & version constants
  const html = await fs.readFile(path.join(harnessRoot, 'extension', 'harness.html'), 'utf8');
  const probeBtn = html.indexOf('id="btn-probe-provider"');
  const detStart = html.indexOf('id="details-custom-endpoint"');
  const diagBtn = html.indexOf('id="btn-run-connection-check"');
  const diagCard = html.indexOf('id="connection-check-card"');
  assert.ok(probeBtn > 0 && probeBtn < diagBtn && diagBtn < diagCard && diagCard < detStart, 'connection-check-card must render visibly in the main AI Connection card right below its trigger');
  assert.equal(/\sstyle\s*=/i.test(html), false);
  assert.equal(STUDIO_VERSION, '1.2.2');
  assert.equal(HOOK_CATALOG_VERSION, '1.2.2');
});
