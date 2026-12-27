// Regression tests for Deliverable 2 v1.1.0 live QA fixes, Rule 10 linter, and UX polish.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ALL_RULE_IDS,
  LINT_RULES_VERSION,
  extractLintInputFromHtml,
  lintOfficialGuideText,
} from '../extension/doc-linter.mjs';
import {
  normalizeAdHocQuestions,
} from '../extension/domain-skills.mjs';
import {
  resolveLiveSwarmBannerState,
  resetLiveProgressForStart,
} from '../extension/console-ui.mjs';
import {
  sanitizeVisibleDisplayText as sanitizeBoardText,
} from '../extension/swarm/swarm-board.mjs';
import {
  formatSwarmDisplayText,
} from '../extension/swarm/swarm-ui.mjs';
import {
  bridgeSwarmToRunRecord,
  SWARM_RUNTIME_DEFAULTS,
} from '../extension/swarm/swarm-runtime.mjs';
import {
  buildKnowledgeUniverseGraph,
  formatHumanRunStatus,
  sanitizeVisibleDisplayText as sanitizeUniverseText,
} from '../extension/universe-model.mjs';
import {
  buildKnowledgeUniverseFromSwarmSnapshot,
} from '../extension/universe-canvas.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const harnessRoot = path.resolve(__dirname, '..');

test('v1.1.0 doc-linter counts inline <script> mxJSON conflicts, extracts distant commit hash, catches Rule 10 broken-internal-anchor & DW15 sendOrderedBroadcast advisory', () => {
  assert.equal(LINT_RULES_VERSION, '1.2.0');
  assert.equal(ALL_RULE_IDS.length, 10);
  assert.ok(ALL_RULE_IDS.includes('broken-internal-anchor'));

  // 1. Multi-line inline <script> mxJSON conflict + visible HTML conflict = total count 2 + CRITICAL message
  const scriptHtml = [
    '<html><head><script>',
    'var mxJSON = {',
    '<<<<<<< HEAD',
    '"v": 1',
    '=======',
    '"v": 2',
    '>>>>>>> 02dae315830b971ac8f78a902c7e9804c7e72ea',
    '};',
    '</script></head><body><main>',
    '<p><<<<<<< HEAD\n=======\n>>>>>>> 02dae315830b971ac8f78a902c7e9804c7e72ea</p>',
    '</main></body></html>',
  ].join('\n');
  const scriptRes = lintOfficialGuideText(
    extractLintInputFromHtml(scriptHtml, 'https://techdocs.zebra.com/stagenow/latest/csp/file/')
  );
  const mcFinding = scriptRes.findings.find((f) => f.ruleId === 'git-merge-conflict-marker');
  assert.ok(mcFinding, 'Must flag merge conflict markers');
  assert.match(mcFinding.title, /CRITICAL.*JavaScript \(mxJSON\)/i);
  assert.match(mcFinding.detail, /Detected 2 unresolved/);
  assert.match(mcFinding.detail, /1 visible HTML, 1 inside <script>/);
  assert.match(mcFinding.detail, /02dae315/);

  // 2. Distant commit hash (> 600 chars after <<<<<<< HEAD) is still extracted cleanly (Xamarin case)
  const distantHtml = `<body><main><p><<<<<<< HEAD\n${'x'.repeat(1200)}\n=======\n${'y'.repeat(1200)}\n>>>>>>> 02dae315830b971ac8f78a902c7e9804c7e72ea</p></main></body>`;
  const distantRes = lintOfficialGuideText(
    extractLintInputFromHtml(distantHtml, 'https://techdocs.zebra.com/emdk-for-xamarin/latest/')
  );
  assert.match(distantRes.findings.find((f) => f.ruleId === 'git-merge-conflict-marker').detail, /02dae315/);

  // 3. Rule 10: broken-internal-anchor catches #example when DOM has id="examplecode"
  const anchorHtml = '<body><main><p><a href="#example">Jump to Example</a></p><h2 id="examplecode">Example</h2></main></body>';
  const anchorRes = lintOfficialGuideText(
    extractLintInputFromHtml(anchorHtml, 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/')
  );
  const ancFinding = anchorRes.findings.find((f) => f.ruleId === 'broken-internal-anchor');
  assert.ok(ancFinding, 'Must catch broken #example anchor');
  assert.match(ancFinding.detail, /#example/);
  assert.match(ancFinding.detail, /#examplecode/);

  // 4. Separate non-rule-count advisory flags DW15 sendBroadcast() without sendOrderedBroadcast()
  const sbHtml = '<body><main><pre>sendBroadcast(i); // com.symbol.datawedge.api.ACTION</pre></main></body>';
  const sbRes = lintOfficialGuideText(
    extractLintInputFromHtml(sbHtml, 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getactiveprofile/')
  );
  assert.equal(sbRes.status, 'CLEAR', 'Clean DW15 page stays CLEAR under 10 core rules');
  assert.equal(sbRes.advisories.length, 1);
  assert.match(sbRes.advisories[0].title, /sendOrderedBroadcast/i);
});

test('v1.1.0 URL sanitizer preserves TechDocs slugs, case IDs become distinct Case labels, and live Swarm status/diet invariants hold', async () => {
  // swarm-board.mjs sanitizeVisibleDisplayText must NEVER corrupt URLs
  const url = 'https://techdocs.zebra.com/emdk-for-xamarin/7-6/guide/about/';
  assert.equal(sanitizeBoardText(`HTTP 404 for ${url}`), `HTTP 404 for ${url}`);

  // Case IDs retain unique short labels instead of erasing everything to "forum question"
  const formatted = formatSwarmDisplayText('Worker completed F-2d8794a3b981 and F-32da8c867373 and ADHOC-1-c8ed6e5f');
  assert.equal(/forum question/i.test(formatted), false);
  assert.equal(/ADHOC-1-c8ed6e5f/i.test(formatted), false);
  assert.ok(formatted.includes('Case 2D87') && formatted.includes('Case 32DA') && formatted.includes('Case C8ED'), formatted);

  // Honest incomplete terminal status (never green Review Ready!)
  const bridged = bridgeSwarmToRunRecord(
    {
      anchor: { swarm_id: 's1', status: 'incomplete' },
      messages: [],
      members: [],
      meta: { budgetCapReached: true },
    },
    {
      caseLedger: [
        {
          id: 'ADHOC-1',
          finalDisposition: 'UNRESOLVED',
          terminalReason: 'BUDGET_EXHAUSTED',
          evidence: [{ url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/' }],
        },
      ],
    }
  );
  assert.equal(bridged.status, 'STOPPED_BUDGET_REACHED');
  assert.equal(formatHumanRunStatus(bridged.status).label, 'Needs Retry · Incomplete');
  assert.equal(bridged.scoutSummary.admittedDocs.length, 1);

  // Token diet caps tightened significantly
  assert.ok(SWARM_RUNTIME_DEFAULTS.localTranscriptCharCap <= 20000);
  assert.ok(SWARM_RUNTIME_DEFAULTS.cloudTranscriptCharCap <= 36000);
  assert.ok(SWARM_RUNTIME_DEFAULTS.maxTranscriptGroups <= 12);

  // Knowledge Universe deduplicates colliding shortLabels
  const ku = buildKnowledgeUniverseFromSwarmSnapshot(null, {
    caseLedger: [
      {
        id: 'C1',
        title: 'DataWedge 15.0 API Issue',
        product: 'datawedge',
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        evidence: [{ url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/' }],
      },
      {
        id: 'C2',
        title: 'DataWedge 15.0 API Issue',
        product: 'datawedge',
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        evidence: [{ url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/' }],
      },
    ],
  });
  const shorts = ku.questions.map((q) => q.shortLabel);
  assert.equal(new Set(shorts).size, 2, `Duplicate short labels detected: ${JSON.stringify(shorts)}`);

  // Right-panel restore button moved OUTSIDE #live-universe-card
  const html = await fs.readFile(path.join(harnessRoot, 'extension', 'harness.html'), 'utf8');
  const cardStart = html.indexOf('id="live-universe-card"');
  const restoreBtn = html.indexOf('id="btn-restore-console-right"');
  assert.ok(restoreBtn > 0 && restoreBtn < cardStart, 'Restore button must sit outside #live-universe-card');

  // Popup font sizes raised >= 0.75rem (12px)
  const popupCss = await fs.readFile(path.join(harnessRoot, 'extension', 'popup.css'), 'utf8');
  assert.equal(/font-size:\s*0\.7[0-4]rem/i.test(popupCss), false, 'popup.css must keep all font sizes >= 12px');
});

test('v1.1.0 acceptance fixes: F-002 COMPLETED/terminal pills, F-003 Board/Universe Case <HEX>, word-boundary titles, DataWedge label, and stepper reset', () => {
  // F-002: resolveLiveSwarmBannerState handles COMPLETED, FAILED, CANCELLED, INCOMPLETE (takes precedence over COMPLETED), and RUNNING
  const runningBanner = resolveLiveSwarmBannerState({
    anchor: { swarm_id: 's-live', status: 'RUNNING' },
    plan: { tasks: [{ status: 'done' }, { status: 'done' }, { status: 'pending' }] },
  });
  assert.equal(runningBanner.kind, 'active');
  assert.equal(runningBanner.pillLabel, 'Live Run · Running (2/3)');
  assert.equal(runningBanner.pillTone, 'info');
  assert.equal(runningBanner.stageLabel, 'LIVE SWARM');

  const completedBanner = resolveLiveSwarmBannerState({
    anchor: { swarm_id: 's-live', status: 'COMPLETED' },
    plan: { tasks: Array.from({ length: 6 }, () => ({ status: 'done' })) },
  });
  assert.equal(completedBanner.kind, 'completed');
  assert.equal(completedBanner.pillLabel, 'Live Run · Completed (6/6)');
  assert.equal(completedBanner.pillTone, 'ok');
  assert.equal(completedBanner.stageLabel, 'COMPLETED');

  const completedNoTasks = resolveLiveSwarmBannerState({
    anchor: { swarm_id: 's-live', status: 'COMPLETED' },
    plan: { tasks: [] },
  });
  assert.equal(completedNoTasks.pillLabel, 'Live Run · Completed');

  const budgetOverridesCompleted = resolveLiveSwarmBannerState({
    anchor: { swarm_id: 's-live', status: 'COMPLETED' },
    meta: { budgetCapReached: true },
    plan: { tasks: [{ status: 'done' }, { status: 'pending' }] },
  });
  assert.equal(budgetOverridesCompleted.kind, 'incomplete');
  assert.equal(budgetOverridesCompleted.pillLabel, 'Live Run · Incomplete (1/2)');
  assert.equal(budgetOverridesCompleted.pillTone, 'danger');

  assert.equal(
    resolveLiveSwarmBannerState({ anchor: { status: 'FAILED' }, plan: { tasks: [{ status: 'pending' }] } }).pillLabel,
    'Live Run · Failed (0/1)'
  );
  assert.equal(
    resolveLiveSwarmBannerState({ anchor: { status: 'CANCELLED' }, plan: { tasks: [] } }).pillLabel,
    'Live Run · Cancelled'
  );
  assert.equal(
    resolveLiveSwarmBannerState({ read_only: true, anchor: { status: 'COMPLETED' } }),
    null
  );

  // F-003: ADHOC-<n>-<hex> and generic F-<hex> map cleanly to Case <HEX> in BOTH Board and Universe sanitizers
  const sampleRaw =
    'Milestone: ADHOC-1-c8ed6e5f and F-2d8794a3b981 alongside ADHOC-real-dw-getstatus and F-32d21ab0ec1d https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/';
  for (const [label, fn] of [
    ['swarm-board', sanitizeBoardText],
    ['universe-model', sanitizeUniverseText],
  ]) {
    const out = fn(sampleRaw);
    assert.equal(/ADHOC-1-c8ed6e5f/i.test(out), false, `${label} leaked ADHOC-1-c8ed6e5f: ${out}`);
    assert.equal(/F-2d8794a3b981/i.test(out), false, `${label} leaked F-2d8794a3b981: ${out}`);
    assert.ok(out.includes('Case C8ED'), `${label} missing Case C8ED: ${out}`);
    assert.ok(out.includes('Case 2D87'), `${label} missing Case 2D87: ${out}`);
    assert.ok(out.includes('DataWedge GET_SCANNER_STATUS'), `${label} lost specific ADHOC-real label: ${out}`);
    assert.ok(
      out.includes('https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/'),
      `${label} corrupted URL: ${out}`
    );
  }
  assert.ok(sanitizeBoardText('F-32d21ab0ec1d').includes('Enterprise Browser CC600 scanner'));

  // MINOR F-005: normalizeAdHocQuestions truncates auto-title on a word boundary with ellipsis
  const longQ =
    'In DataWedge 15.0, the ENUMERATE_SCANNERS API page says the list of scanners is returned as a string array, but Java examples show a Bundle.';
  const [normQ] = normalizeAdHocQuestions([{ product: 'datawedge', version: '15.0', question: longQ }]);
  assert.ok(normQ.title.endsWith('…'), `Expected trailing ellipsis, got: ${normQ.title}`);
  assert.equal(/as a st$/i.test(normQ.title), false, `Must not cut mid-word: ${normQ.title}`);
  assert.ok(normQ.title.length <= 96, `Title exceeded 96 chars: ${normQ.title.length}`);
  assert.equal(normQ.title, 'In DataWedge 15.0, the ENUMERATE_SCANNERS API page says the list of scanners is returned as a…');

  // MINOR F-011: compound Zebra product names like DataWedge stay intact in Knowledge Universe node short labels
  const ku = buildKnowledgeUniverseGraph({
    status: 'COMPLETED_PENDING_HUMAN_REVIEW',
    caseLedger: [
      {
        id: 'ADHOC-1-c8ed6e5f',
        title: 'In DataWedge 15.0, the ENUMERATE_SCANNERS API page says the list of scanners is returned as a…',
        product: 'datawedge',
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        evidence: [],
      },
    ],
  });
  const qNode = ku.nodes.find((n) => n.kind === 'question');
  assert.ok(qNode, 'Expected question node in Knowledge Universe graph');
  assert.equal(/Data\s+Wedge/.test(qNode.shortLabel), false, `Split DataWedge in shortLabel: ${qNode.shortLabel}`);
  assert.ok(qNode.shortLabel.includes('DataWedge'), `Expected intact DataWedge in shortLabel: ${qNode.shortLabel}`);

  // MINOR F-008: resetLiveProgressForStart clears stale green checkmarks immediately when a live run starts
  const makeMiniEl = (tag) => {
    const el = {
      tagName: String(tag).toUpperCase(),
      dataset: {},
      className: '',
      textContent: '',
      hidden: false,
      children: [],
      childNodes: [],
      get firstElementChild() {
        return this.children[0] || null;
      },
      get firstChild() {
        return this.childNodes[0] || null;
      },
      appendChild(c) {
        this.children.push(c);
        this.childNodes.push(c);
        return c;
      },
      removeChild(c) {
        this.children = this.children.filter((x) => x !== c);
        this.childNodes = this.childNodes.filter((x) => x !== c);
        return c;
      },
      setAttribute() {},
    };
    return el;
  };
  const miniDoc = { createElement: makeMiniEl };
  const stepperEl = makeMiniEl('ol');
  const stale = makeMiniEl('li');
  stale.dataset.state = 'done';
  stale.textContent = '✓';
  stepperEl.appendChild(stale);
  const sentenceEl = makeMiniEl('p');
  sentenceEl.textContent = 'Exploring Sample Study';
  const cardEl = makeMiniEl('section');
  cardEl.hidden = false;

  resetLiveProgressForStart(stepperEl, sentenceEl, cardEl, 'Starting live check…', miniDoc);
  assert.equal(stepperEl.children.length, 5);
  assert.equal(stepperEl.children[0].dataset.state, 'active');
  assert.ok(
    stepperEl.children.slice(1).every((li) => li.dataset.state === 'idle'),
    'Steps 2-5 must be idle with no stale green checkmarks'
  );
  assert.ok(
    stepperEl.children.every((li) => li.children[0].textContent !== '✓'),
    'No checkmark badges may remain right after live start'
  );
  assert.equal(sentenceEl.textContent, 'Starting live check…');
  assert.equal(cardEl.hidden, true);
});
