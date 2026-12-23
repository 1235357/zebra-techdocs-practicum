import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HOOK_CATALOG_VERSION,
  HOOK_DEFINITIONS,
  DEFAULT_HOOK_CONFIG,
  normalizeHookConfig,
  scrubSensitiveText,
  createHookRunner,
  hydrateHookState,
} from '../extension/harness-hooks.mjs';
import {
  DOMAIN_SKILL_CATALOG_VERSION,
  ENRICHED_DOMAIN_SKILLS,
} from '../extension/domain-skills.mjs';
import { buildHarnessEditorialHtmlReport } from '../extension/harness-exporter.mjs';

test('Declarative hook registry exposes 9 hooks (3 locked safety, 6 configurable quality/telemetry) and locks safety guards', () => {
  assert.equal(HOOK_CATALOG_VERSION, '1.0.0');
  assert.equal(HOOK_DEFINITIONS.length, 9);

  const locked = HOOK_DEFINITIONS.filter(h => h.locked);
  const toggleable = HOOK_DEFINITIONS.filter(h => !h.locked);
  assert.equal(locked.length, 3);
  assert.equal(toggleable.length, 6);
  assert.deepEqual(
    locked.map(h => h.id).sort(),
    ['post-fetch-scrub', 'pre-fetch-origin', 'pre-run-scope']
  );

  // Attempting to turn off locked safety hooks must keep them enabled
  const normalized = normalizeHookConfig({
    'pre-run-scope': false,
    'pre-fetch-origin': false,
    'post-fetch-scrub': false,
    'gate-ralph-loop': false,
  });
  assert.equal(normalized['pre-run-scope'], true);
  assert.equal(normalized['pre-fetch-origin'], true);
  assert.equal(normalized['post-fetch-scrub'], true);
  assert.equal(normalized['gate-ralph-loop'], false);

  const runner = createHookRunner({ config: DEFAULT_HOOK_CONFIG });
  const deny = runner.setHookEnabled('pre-run-scope', false);
  assert.equal(deny.ok, false);
  assert.equal(deny.locked, true);
  assert.equal(runner.getConfig()['pre-run-scope'], true);

  const allow = runner.setHookEnabled('telemetry-stage-pulse', false);
  assert.equal(allow.ok, true);
  assert.equal(runner.getConfig()['telemetry-stage-pulse'], false);
});

test('Hook runner enforces scope blocking, Ralph-Loop transition status, PII scrub, and serialization', () => {
  const events = [];
  const runner = createHookRunner({
    config: { 'telemetry-stage-pulse': false },
    onEntry: (entry) => events.push(entry),
  });

  const blocked = runner.fire('pre-run-scope', { consent: false, goal: 'Audit DataWedge' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 'block');

  const loop = runner.fire('gate-ralph-loop', { score: 62, threshold: 75, willRetry: true, iteration: 1 });
  assert.equal(loop.ok, true);
  assert.equal(loop.status, 'loop');

  const bypassed = runner.fire('telemetry-stage-pulse', { stage: 'WRITER' });
  assert.equal(bypassed.ok, true);
  assert.equal(bypassed.status, 'bypassed');

  const scrub = scrubSensitiveText('Contact dev@example.com with Bearer abcdef1234567890 token.');
  assert.equal(scrub.redactions, 2);
  assert.ok(!scrub.cleaned.includes('dev@example.com'));

  const ser = runner.serialize();
  assert.equal(ser.hookStats.total, 3);
  assert.equal(ser.hookStats.block, 1);
  assert.equal(ser.hookStats.loop, 1);
  assert.equal(ser.hookStats.bypassed, 1);
  assert.equal(events.length, 3);

  const hydrated = hydrateHookState(ser);
  assert.equal(hydrated.ledger.length, 3);
  assert.equal(hydrated.config['pre-run-scope'], true);
});

test('Enriched EGM Skill Catalog v2.2.0 attaches trigger, colorToken, and I/O contracts to all 12 roles', () => {
  assert.equal(DOMAIN_SKILL_CATALOG_VERSION, '2.2.0');
  const entries = Object.values(ENRICHED_DOMAIN_SKILLS);
  assert.equal(entries.length, 12);
  for (const sk of entries) {
    assert.equal(sk.version, '2.2.0');
    assert.ok(sk.trigger && sk.trigger.length > 5);
    assert.ok(['ikb', 'orange', 'lime', 'yellow'].includes(sk.colorToken));
    assert.ok(sk.inputContract && sk.outputContract);
  }
});

test('buildHarnessEditorialHtmlReport builds standalone zero-script Swiss HTML editorial report in light & dark schemes', () => {
  const sampleRun = {
    runId: '12345678-abcd-efgh',
    goal: 'Verify Zebra DataWedge Intent docs against public forum symptoms',
    skillCatalogVersion: '2.2.0',
    providerSnapshot: { model: 'gemini-2.5-flash', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' },
    hookStats: { total: 6, pass: 5, warn: 0, block: 0, loop: 1 },
    llmLedger: [{ status: 'COMPLETED', usage: { total_tokens: 420 } }],
    writerReport: { executiveSummary: 'Separated findability gaps from complete docs.' },
    caseLedger: [
      {
        id: 'CASE-1',
        title: 'Power-button fast pause/resume forces trigger enabled',
        forum_url: 'https://developer.zebra.com/content/example-1',
        edition: 'DataWedge 11.0',
        humanFindApply: 'FRAGMENTED_MULTI_PAGE',
        answerability: 'COMPLETE',
        primaryTheme: 'STATE_TROUBLESHOOTING_VERIFICATION',
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        cautiousAnswer: 'Call SUSPEND_PLUGIN only after state stabilizes.',
        gateReason: 'Analyst & Goldfish converged.',
        missingContext: '',
        verifiedClaims: [],
        proposedRevisionDraft: {
          sectionHeading: 'SUSPEND_PLUGIN State Timing',
          targetUrl: 'https://techdocs.zebra.com/datawedge/11-0/guide/api/scannerinputplugin/',
          originalExcerpt: 'Suspends the scanner input plugin immediately.',
          proposedWording: 'Note rapid lifecycle transitions require confirming receiver state.',
          engineeringVerificationQuestion: 'Confirm race window under Android 11.',
        },
      },
      {
        id: 'CASE-2',
        title: 'Sufficient doc control case',
        forum_url: 'https://developer.zebra.com/thread/32127',
        edition: 'Enterprise Browser 1.4',
        humanFindApply: 'DIRECT_AND_COMPLETE',
        answerability: 'COMPLETE',
        primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
        finalDisposition: 'NO_CHANGE_CANDIDATE',
        cautiousAnswer: 'Docs already explain Remote Debugging steps.',
        gateReason: 'Existing docs suffice.',
        missingContext: '',
        verifiedClaims: [],
      },
    ],
    humanReviews: [],
  };

  const lightHtml = buildHarnessEditorialHtmlReport(sampleRun, { theme: 'magazine', colorScheme: 'light' });
  const darkHtml = buildHarnessEditorialHtmlReport(sampleRun, { theme: 'klein', colorScheme: 'dark' });

  assert.ok(!/<script\b/i.test(lightHtml), 'Editorial report must not emit inline script tags');
  assert.ok(lightHtml.includes('data-theme="magazine"') && lightHtml.includes('data-scheme="light"'));
  assert.ok(darkHtml.includes('data-theme="klein"') && darkHtml.includes('data-scheme="dark"'));
  assert.ok(lightHtml.includes('CASE-1') && lightHtml.includes('Docs Already Clear') && lightHtml.includes('SUSPEND_PLUGIN State Timing'));
});

test('pre-run-scope validates adHocQuestions and post-fetch-scrub logs ad-hoc PII redactions', () => {
  const runner = createHookRunner({ config: DEFAULT_HOOK_CONFIG });

  const validScope = runner.fire('pre-run-scope', {
    consent: true,
    goal: 'Quick L1 triage for DataWedge 14.0',
    adHocQuestions: [
      {
        id: 'ADHOC-1-test',
        product: 'datawedge',
        version: '14.0',
        title: 'Intent Output',
        question: 'Why does RESULT_ACTION not arrive?',
      },
    ],
  });
  assert.equal(validScope.ok, true);
  assert.equal(validScope.status, 'pass');
  assert.match(validScope.entry.summary, /1 ad-hoc L1 question/);

  const badProduct = runner.fire('pre-run-scope', {
    consent: true,
    goal: 'Invalid product check',
    adHocQuestions: [{ product: 'unsupported-product', question: 'Test?' }],
  });
  assert.equal(badProduct.ok, false);
  assert.equal(badProduct.status, 'block');

  const emptyQuestion = runner.fire('pre-run-scope', {
    consent: true,
    goal: 'Empty question check',
    adHocQuestions: [{ product: 'ehs', question: '   ' }],
  });
  assert.equal(emptyQuestion.ok, false);
  assert.equal(emptyQuestion.status, 'block');

  const tooMany = runner.fire('pre-run-scope', {
    consent: true,
    goal: 'Upper bound check',
    adHocQuestions: Array.from({ length: 26 }, (_, i) => ({
      product: 'datawedge',
      question: `Question ${i + 1}`,
    })),
  });
  assert.equal(tooMany.ok, false);
  assert.equal(tooMany.status, 'block');

  const rawAdHoc = 'Contact support@zebra-customer.test with sk-secret1234567890abcdef and AIzaSyDummyKey123456789012345';
  const scrubbed = scrubSensitiveText(rawAdHoc);
  assert.equal(scrubbed.redactions, 3);
  assert.ok(!scrubbed.cleaned.includes('support@zebra-customer.test'));
  assert.ok(!scrubbed.cleaned.includes('sk-secret1234567890abcdef'));

  const scrubWarn = runner.fire('post-fetch-scrub', {
    sourceKind: 'ad-hoc',
    scrubbedCount: scrubbed.redactions,
  });
  assert.equal(scrubWarn.ok, true);
  assert.equal(scrubWarn.status, 'warn');
  assert.match(scrubWarn.entry.summary, /Scrubbed 3 sensitive pattern\(s\) from ad-hoc question\(s\)/);

  const scrubClean = runner.fire('post-fetch-scrub', {
    sourceKind: 'ad-hoc',
    scrubbedCount: 0,
  });
  assert.equal(scrubClean.ok, true);
  assert.equal(scrubClean.status, 'pass');
  assert.match(scrubClean.entry.summary, /ad-hoc question\(s\)/);
});
