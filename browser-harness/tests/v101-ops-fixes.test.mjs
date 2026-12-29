// Regression tests for Deliverable 2 v1.0.1 operator-audit fixes (P0-1, P0-2, P1-1..P1-11, P2 polish).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  computeEffectiveCaseDisposition,
  normalizeAdHocVersion,
} from '../extension/domain-skills.mjs';
import {
  buildExecutiveBriefViewModel,
  buildHarnessPrintExecutiveBriefHtml,
  buildConsolidatedPatchBundleMarkdown,
} from '../extension/harness-exporter.mjs';
import {
  browserCapacityText,
  formatHumanBytes,
} from '../extension/workspace-capacity.mjs';
import {
  STUDIO_VERSION,
  extractPublicZebraUrlsFromText,
} from '../extension/console-ui.mjs';
import { cloneBuiltinShowcaseRun } from '../extension/showcase-run.mjs';
import { lintOfficialGuideText } from '../extension/doc-linter.mjs';
import {
  buildSwarmViewSummary,
  forkSwarmFromCheckpoint,
} from '../extension/swarm/swarm-board.mjs';
import {
  buildMemberHelperTree,
  computeMentionGraphEdges,
  createSwarmUiController,
  formatSwarmDisplayText,
} from '../extension/swarm/swarm-ui.mjs';
import { cloneRecordedSwarmBundle } from '../extension/swarm/swarm-recorded-run.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const harnessRoot = path.resolve(__dirname, '..');

function makeDom() {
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
    dispatch(type, ev = {}) {
      for (const fn of this.listeners.get(type) || []) fn({ target: this, preventDefault() {}, stopPropagation() {}, ...ev });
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

test('v1.0.1 P0-1: Print brief omits <style> when includeStyleTag=false and console.css styles #print-brief-host', async () => {
  const run = cloneBuiltinShowcaseRun();
  const htmlNoStyle = buildHarnessPrintExecutiveBriefHtml(run, { includeStyleTag: false });
  assert.equal(/<style\b/i.test(htmlNoStyle), false, 'includeStyleTag=false must emit zero <style> tags');
  assert.equal(/\sstyle\s*=/i.test(htmlNoStyle), false, 'Print brief markup must have zero inline style attrs');
  assert.equal(/ied6case/i.test(htmlNoStyle.match(/<footer[\s\S]*?<\/footer>/g).join(' ')), false, 'Footer must not leak raw slug');

  const css = await fs.readFile(path.join(harnessRoot, 'extension', 'console.css'), 'utf8');
  assert.match(css, /:root\.is-printing-brief\s+#print-brief-host/);
  assert.match(css, /#print-brief-host\s+\.brief-page-2\s*\{[\s\S]*break-before:\s*page/);
  assert.match(css, /#print-brief-host\s+\.kpi-row\s*\{[\s\S]*grid-template-columns:\s*repeat\(5/);
});

test('v1.0.1 P0-2: NEEDS_ENGINEERING_CHECK preserves doc-fix disposition, diffs, and counts', () => {
  const run = cloneBuiltinShowcaseRun();
  const target = run.caseLedger.find((c) => c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && c.proposedRevisionDraft);
  assert.ok(target);
  const beforeVm = buildExecutiveBriefViewModel(run);
  const beforeFixes = beforeVm.caseRows.filter((r) => r.suggestedEdit).length;

  run.humanReviews.push({
    seq: 99,
    caseId: target.id,
    decision: 'NEEDS_ENGINEERING_CHECK',
    note: 'Ask firmware engineer to confirm.',
    timestamp: '2026-12-25T12:00:00.000Z',
  });

  const eff = computeEffectiveCaseDisposition(target, run.humanReviews);
  assert.equal(eff.effectiveDisposition, 'DOCUMENTATION_REVIEW_CANDIDATE');
  assert.equal(eff.pendingEngCheck, true);

  const afterVm = buildExecutiveBriefViewModel(run);
  assert.equal(afterVm.caseRows.filter((r) => r.suggestedEdit).length, beforeFixes);
  const targetRow = afterVm.caseRows.find((r) => r.caseId === target.id);
  assert.equal(targetRow.pendingEngCheck, true);

  const briefHtml = buildHarnessPrintExecutiveBriefHtml(run, { includeStyleTag: false });
  assert.match(briefHtml, /Pending Eng Check/);

  const patchMd = buildConsolidatedPatchBundleMarkdown(run);
  assert.match(patchMd, /\[Pending Eng Check\]/);
});

test('v1.0.1 P1-2: Simple View scrubs Budget used, quarantined, caseId, backwards ranges, and duplicate phrases', () => {
  const raw = 'Spawned @case-6..3. One draft quarantined (caseId=F-12345678). forum question (Reported stagenow 5.14 · conflict); forum question (Reported stagenow 5.14 · conflict). Budget used: 75/360 LLM calls. (Fork #6)';
  const clean = formatSwarmDisplayText(raw, { raw: false });
  assert.equal(/Budget used:/i.test(clean), false, clean);
  assert.equal(/quarantined/i.test(clean), false, clean);
  assert.equal(/caseId/i.test(clean), false, clean);
  assert.equal(/case-6\.\.3/i.test(clean), false, clean);
  assert.match(clean, /cases 3–6/);
  assert.match(clean, /StageNow 5\.14/);
  assert.match(clean, /\(Fork from #6\)/);
  assert.equal((clean.match(/forum question \(StageNow 5\.14/gi) || []).length, 1, `Duplicate phrase not collapsed: ${clean}`);
  assert.equal(formatSwarmDisplayText(raw, { raw: true }), raw);
});

test('v1.0.1 P1-3: Fork preserves (Fork from #N), avoids false Posted #1, collapses bottlenecks, and suppresses stray New', () => {
  const parent = {
    swarm_id: 'sw-parent',
    title: 'Zebra TechDocs Audit',
    status: 'completed',
    read_only: true,
    head_seq: 3,
    anchor: { swarm_id: 'sw-parent', status: 'COMPLETED', head_seq: 3 },
    members: [
      { name: 'coordinator', role: 'coordinator', phase: 'WAITING', last_post_seq: 3, last_read_seq: 3 },
      { name: 'case-1', role: 'worker', phase: 'WAITING', last_post_seq: 2, last_read_seq: 3 },
      { name: 'case-2', role: 'worker', phase: 'WAITING', last_post_seq: 3, last_read_seq: 3 },
      { name: 'case-3', role: 'worker', phase: 'WAITING', last_post_seq: 3, last_read_seq: 3 },
      { name: 'case-4', role: 'worker', phase: 'WAITING', last_post_seq: 3, last_read_seq: 3 },
      { name: 'case-5', role: 'worker', phase: 'WAITING', last_post_seq: 3, last_read_seq: 3 },
    ],
    messages: [
      { seq: 1, agent: 'coordinator', channel: 'main', text: 'Run started.' },
      { seq: 2, agent: 'case-1', channel: 'cases', text: 'Checked case 1.' },
      { seq: 3, agent: 'coordinator', channel: 'main', text: 'Done.' },
    ],
    plan: { goal: 'Audit', tasks: [{ id: 't1', status: 'done', seq: 2 }, { id: 't2', status: 'done', seq: 3 }] },
    meta: { evidenceSnapshots: [{ seq: 3, title: 'Later finding', kind: 'evidence_diff' }] },
  };
  const forked = forkSwarmFromCheckpoint(parent, 1);
  assert.equal(forked.ok, true);
  const fSnap = forked.data.snapshot;
  assert.match(fSnap.title, /\(Fork from #1\)$/);
  const case1 = fSnap.members.find((m) => m.name === 'case-1');
  const coord = fSnap.members.find((m) => m.name === 'coordinator');
  assert.equal(coord.last_post_seq, 1);
  assert.equal(case1.last_post_seq, 0, 'Silent member in forked slice must have last_post_seq=0');
  assert.equal(fSnap.meta.evidenceSnapshots.length, 0, 'Future evidenceSnapshots must not leak into fork');

  const summary = buildSwarmViewSummary(fSnap);
  assert.match(summary.bottlenecks[0], /\+\d+ more paused/);

  const { doc, root } = makeDom();
  const ctrl = createSwarmUiController({ rootEl: root, doc });
  ctrl.setSnapshot(fSnap);
  assert.equal(root.querySelector('#swarm-btn-return-original').hidden, false);
  assert.equal(root.querySelector('.swarm-unread-divider'), null);
  ctrl.selectSubTab('members');
  assert.match(root.querySelector('[data-member="case-1"]').textContent, /No posts yet/);
  ctrl.dispose();
});

test('v1.0.1 P1-4, P1-8, P1-11, P2-1, P2-5 & recorded summary consistency', () => {
  const urls = extractPublicZebraUrlsFromText(
    'https://developer.zebra.com/content/a\nhttps://developer.zebra.com/content/a\nhttps://stackoverflow.com/q/123\nhttps://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/'
  );
  assert.equal(urls.forumUrls.length, 1);
  assert.equal(urls.officialUrls.length, 1);
  assert.equal(urls.duplicateCount, 1);
  assert.equal(urls.nonZebraCount, 1);

  assert.equal(formatHumanBytes(200), '200 B');
  assert.equal(formatHumanBytes(664191), '648.6 KB');
  assert.equal(formatHumanBytes(10738082431), '10.0 GB');
  assert.match(browserCapacityText({ origin: { usageBytes: 664191, quotaBytes: 10738082431 }, checkpoint: { usageBytes: 200, quotaBytes: 10485760 } }), /648\.6 KB of 10\.0 GB/);

  assert.throws(() => normalizeAdHocVersion('abc'), /Enter a version number/);

  const ordered = buildMemberHelperTree([
    { name: 'case-10' },
    { name: 'case-2' },
    { name: 'case-1' },
  ]);
  assert.deepEqual(ordered.map((x) => x.member.name), ['case-1', 'case-2', 'case-10']);

  const graph = computeMentionGraphEdges([], [{ name: 'coordinator', role: 'coordinator' }, { name: 'case-10' }, { name: 'case-2' }], 0);
  assert.deepEqual(graph.nodes.map((n) => n.name), ['coordinator', 'case-2', 'case-10']);
  assert.ok(graph.viewBox.height >= 420);

  const rec = cloneRecordedSwarmBundle();
  assert.equal(/5 need info/i.test(JSON.stringify(rec)), false, 'No stale 5 need info in recorded bundle');
  assert.equal(STUDIO_VERSION, '1.2.2');
});

test('v1.0.1 Dec 26 live upgrades: zero-key linter detects raw Git merge conflicts (checksRun===9, dedicated ruleId), Members Simple View scrubs action=/reason=, and Settings deduplicates check button', async () => {
  const res = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/stagenow/latest/csp/file/',
    title: 'File Manager - TechDocs',
    rawHtml: '<header><<<<<<< HEAD\n=======\n>>>>>>> 02dae315830b971ac8f78a902c76e9804c7e72ea About</header><main><p>File Manager guide.</p></main>',
    bodyText: 'File Manager guide.',
    hasHtmlSource: true,
  });
  assert.equal(res.checksRun, 10, 'Linter runs 10 deterministic checks on HTML/URL pages');
  assert.ok(
    res.findings.some((f) => f.ruleId === 'git-merge-conflict-marker' && /merge-conflict/i.test(f.title) && f.severity === 'HIGH'),
    'Zero-key linter catches raw <<<<<<< HEAD merge-conflict markers under dedicated git-merge-conflict-marker ruleId'
  );

  const memberClean = formatSwarmDisplayText(
    '@verifier-1 #review Enterprise Browser CC600 scanner: action=INSUFFICIENT, reason="maintained first check AI suggestion"',
    { raw: false }
  );
  assert.equal(/action=|reason=|INSUFFICIENT|maintained first check/i.test(memberClean), false, `Member preview leaked protocol syntax: ${memberClean}`);
  assert.match(memberClean, /needs device info/i);

  const html = await fs.readFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../extension/harness.html'), 'utf8');
  const probeBtn = html.indexOf('id="btn-probe-provider"');
  const diagBtn = html.indexOf('id="btn-run-connection-check"');
  const detailsStart = html.indexOf('id="details-custom-endpoint"');
  assert.ok(probeBtn > 0 && diagBtn > probeBtn && diagBtn < detailsStart, 'Endpoint diagnostics button is exposed in 1 click next to Test Connection before Advanced disclosure');
});
