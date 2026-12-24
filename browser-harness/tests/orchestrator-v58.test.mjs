import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALLOWED_PRODUCTS,
  ADHOC_PRODUCT_LABELS,
  ADHOC_URN_PREFIX,
  ADHOC_VERSION_STATUS_VALUES,
  SAMPLE_L1_TRIAGE_QUESTIONS,
  SLUG_TO_CANONICAL_PRODUCT,
  buildAdHocAuthorRecords,
  buildHarnessCaseBatch,
  fnv1a32Hex,
  isAdHocSourceUrl,
  normalizeAdHocQuestions,
  normalizeAdHocVersion,
} from '../extension/domain-skills.mjs';
import { interpretReportedVersions } from '../extension/reported-version-timeline.mjs';
import { routeAuthorCases } from '../extension/forum-case-route.mjs';
import {
  fetchProductRootIndexHtml,
  discoverLatestEditionFromProductRootHtml,
} from '../extension/techdocs-scout.mjs';
import {
  createHarnessOrchestrator,
  yieldMacrotask,
} from '../extension/agent-orchestrator.mjs';
import {
  HARNESS_LOCK_NAME,
  openHarnessRunStore,
  withExclusiveHarnessLock,
} from '../extension/harness-run-store.mjs';
import {
  buildExecutiveBriefViewModel,
  buildHarnessCsv,
  buildHarnessEditorialHtmlReport,
  buildHarnessMarkdownReport,
  buildHarnessXlsx,
} from '../extension/harness-exporter.mjs';
import { scrubSensitiveText } from '../extension/harness-hooks.mjs';
import { DEFAULT_CAMPUS_MODEL } from '../extension/llm-provider.mjs';
import {
  createMemoryChromeStorage,
  createMemoryIndexedDB,
  createMemoryLocks,
  createMinimalDomDocument,
} from './test-helpers.mjs';

test('background.js loads cleanly in Firefox MV3 (no setAccessLevel, no documentId), never flashes ! badge, and handles INSPECT_ACTIVE_TAB & CAPTURE_FORUM_TAB { targetUrl } (AC-01)', async () => {
  const prevChrome = globalThis.chrome;
  const createdTabs = [];
  const badges = [];
  let actionClickHandler = null;
  let commandHandler = null;
  let messageHandler = null;
  let mockTabs = [];
  let mockHasZebraOrigins = false;
  let mockExecuteScript = async () => [];

  const memStorage = createMemoryChromeStorage();
  // Deliberately omit storage.local.setAccessLevel and sidePanel to emulate Firefox MV3!
  globalThis.chrome = {
    storage: { local: memStorage },
    runtime: {
      id: 'test-ext-id',
      getURL: (p) => `moz-extension://test-ext-id/${String(p || '').replace(/^\/+/, '')}`,
      onInstalled: { addListener: () => {} },
      onStartup: { addListener: () => {} },
      onMessage: { addListener: (fn) => { messageHandler = fn; } },
    },
    action: {
      setBadgeText: async (opts) => { badges.push(opts); },
      onClicked: { addListener: (fn) => { actionClickHandler = fn; } },
    },
    commands: {
      onCommand: { addListener: (fn) => { commandHandler = fn; } },
    },
    permissions: {
      contains: async () => mockHasZebraOrigins,
    },
    tabs: {
      create: async (opts) => { createdTabs.push(opts); return { id: 999, ...opts }; },
      get: async (id) => mockTabs.find((t) => t.id === id) || null,
      query: async (q = {}) => {
        return mockTabs.filter((t) => {
          if (q.active && !t.active) return false;
          if (q.lastFocusedWindow && !t.lastFocusedWindow) return false;
          if (Array.isArray(q.url)) {
            if (typeof t.url !== 'string') return false;
            return q.url.some((pat) => {
              const prefix = pat.replace(/\*$/, '');
              return t.url.startsWith(prefix);
            });
          }
          return true;
        });
      },
    },
    scripting: {
      executeScript: async (args) => mockExecuteScript(args),
    },
  };

  try {
    await import(`../extension/background.js?firefox_mv3_test=${Date.now()}`);
    assert.equal(actionClickHandler, null, 'v0.62.0 popup.html replaces chrome.action.onClicked');
    assert.ok(typeof commandHandler === 'function');
    assert.ok(typeof messageHandler === 'function');
    assert.ok(!badges.some((b) => b.text === '!'), 'Service worker boot must never flash ! badge');

    // 1. open-studio-tab command opens harness.html tab
    commandHandler('open-studio-tab');
    assert.equal(createdTabs.length, 1);
    assert.equal(createdTabs[0].url, 'moz-extension://test-ext-id/harness.html');

    const sendMsg = (type, input = {}) =>
      new Promise((resolve) => {
        messageHandler(
          { type, input },
          { id: 'test-ext-id', url: 'moz-extension://test-ext-id/harness.html' },
          resolve
        );
      });

    // 3. INSPECT_ACTIVE_TAB -> PERMISSION_NEEDED in Full-Tab mode with opaque external tab
    mockHasZebraOrigins = false;
    mockTabs = [
      { id: 1, active: true, lastFocusedWindow: true, url: 'moz-extension://test-ext-id/harness.html', title: 'Studio' },
      { id: 2, active: false, lastFocusedWindow: false, title: 'Opaque Tab' }, // !url && !pendingUrl
    ];
    let res = await sendMsg('INSPECT_ACTIVE_TAB');
    assert.equal(res.ok, true);
    assert.equal(res.data.kind, 'PERMISSION_NEEDED');
    assert.equal(res.data.tabId, 2);

    // 4. INSPECT_ACTIVE_TAB -> FORUM_TOPIC
    mockHasZebraOrigins = true;
    mockTabs = [
      { id: 1, active: true, lastFocusedWindow: true, url: 'moz-extension://test-ext-id/harness.html', title: 'Studio' },
      { id: 10, active: false, lastAccessed: 100, url: 'https://developer.zebra.com/thread/32127#top', title: 'EB 1.4 Debug' },
    ];
    res = await sendMsg('INSPECT_ACTIVE_TAB');
    assert.equal(res.ok, true);
    assert.equal(res.data.kind, 'FORUM_TOPIC');
    assert.equal(res.data.url, 'https://developer.zebra.com/thread/32127');
    assert.equal(res.data.tabId, 10);

    // 5. INSPECT_ACTIVE_TAB -> /forum/25581 is now FORUM_TOPIC (v0.62.0), /forums/ is FORUM_LISTING
    mockTabs = [
      { id: 11, active: true, lastFocusedWindow: true, url: 'https://developer.zebra.com/forum/25581', title: 'Forum Topic 25581' },
    ];
    res = await sendMsg('INSPECT_ACTIVE_TAB');
    assert.equal(res.ok, true);
    assert.equal(res.data.kind, 'FORUM_TOPIC');
    assert.equal(res.data.url, 'https://developer.zebra.com/forum/25581');

    mockTabs = [
      { id: 11, active: true, lastFocusedWindow: true, url: 'https://developer.zebra.com/forums/', title: 'Forum Listing' },
    ];
    res = await sendMsg('INSPECT_ACTIVE_TAB');
    assert.equal(res.ok, true);
    assert.equal(res.data.kind, 'FORUM_LISTING');

    // 6. INSPECT_ACTIVE_TAB -> TECHDOCS_PAGE
    mockTabs = [
      { id: 12, active: true, lastFocusedWindow: true, url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/#overview', title: 'DW Intent' },
    ];
    res = await sendMsg('INSPECT_ACTIVE_TAB');
    assert.equal(res.ok, true);
    assert.equal(res.data.kind, 'TECHDOCS_PAGE');
    assert.equal(res.data.product, 'datawedge');
    assert.equal(res.data.edition, '14.0');

    // 7. INSPECT_ACTIVE_TAB -> OTHER
    mockTabs = [
      { id: 13, active: true, lastFocusedWindow: true, url: 'https://example.org/docs', title: 'Other' },
    ];
    res = await sendMsg('INSPECT_ACTIVE_TAB');
    assert.equal(res.ok, true);
    assert.equal(res.data.kind, 'OTHER');

    // 8. CAPTURE_FORUM_TAB with targetUrl works without documentId (Firefox MV3 fallback)
    mockTabs = [
      { id: 20, active: false, lastAccessed: 500, url: 'https://developer.zebra.com/thread/99999', title: 'Other Forum' },
      { id: 21, active: false, lastAccessed: 400, url: 'https://developer.zebra.com/thread/32127/', title: 'Target Forum' },
    ];
    const execTargets = [];
    const stableHtml =
      '<article class="node node--type-forum forum-topic-page"><header class="forum-topic__header"><h1 class="forum-topic__title">T</h1></header><main class="forum-topic__content"><div class="forum-topic__body"><p>Body</p></div></main></article>';
    mockExecuteScript = async (args) => {
      execTargets.push(args.target);
      // Deliberately omit documentId (Firefox MV3)
      return [{ result: { url: 'https://developer.zebra.com/thread/32127', title: 'Target Forum', html: stableHtml } }];
    };
    res = await sendMsg('CAPTURE_FORUM_TAB', { targetUrl: 'https://developer.zebra.com/thread/32127' });
    assert.equal(res.ok, true);
    assert.equal(res.data.tabId, 21);
    assert.equal(execTargets.length, 2);
    assert.deepEqual(execTargets[1], { tabId: 21, frameIds: [0] });

    // Missing targetUrl tab rejects cleanly
    res = await sendMsg('CAPTURE_FORUM_TAB', { targetUrl: 'https://developer.zebra.com/thread/40404' });
    assert.equal(res.ok, false);
    assert.match(res.error, /No open Chrome tab matches/);
  } finally {
    globalThis.chrome = prevChrome;
  }
});

test('yieldMacrotask() closes both MessagePorts outside IDB transactions while preserving exclusive Web Lock (AC-03)', async () => {
  const OrigMessageChannel = globalThis.MessageChannel;
  let closedPort1 = 0;
  let closedPort2 = 0;

  globalThis.MessageChannel = class InstrumentedChannel extends OrigMessageChannel {
    constructor() {
      super();
      const origClose1 = this.port1.close.bind(this.port1);
      const origClose2 = this.port2.close.bind(this.port2);
      this.port1.close = () => {
        closedPort1 += 1;
        return origClose1();
      };
      this.port2.close = () => {
        closedPort2 += 1;
        return origClose2();
      };
    }
  };

  try {
    const locks = createMemoryLocks();
    const order = [];
    await withExclusiveHarnessLock(locks, async () => {
      assert.equal(locks.isHeld(HARNESS_LOCK_NAME), true);
      queueMicrotask(() => order.push('microtask'));
      await yieldMacrotask();
      order.push('after-yield');
      assert.equal(locks.isHeld(HARNESS_LOCK_NAME), true);
    });
    assert.deepEqual(order, ['microtask', 'after-yield']);
    assert.equal(closedPort1, 1);
    assert.equal(closedPort2, 1);
    assert.equal(locks.isHeld(HARNESS_LOCK_NAME), false);
  } finally {
    globalThis.MessageChannel = OrigMessageChannel;
  }
});

test('SAMPLE_L1_TRIAGE_QUESTIONS, normalizeAdHocQuestions, and buildAdHocAuthorRecords deduplicate explicit versions and avoid CLARIFY_VERSION_TIMELINE (AC-02)', async () => {
  assert.equal(ADHOC_URN_PREFIX, 'urn:zebra-adhoc:');
  assert.equal(Object.keys(ADHOC_PRODUCT_LABELS).length, 6);
  assert.equal(Object.keys(SLUG_TO_CANONICAL_PRODUCT).length, 6);
  assert.equal(ADHOC_VERSION_STATUS_VALUES.length, 4);
  assert.equal(SAMPLE_L1_TRIAGE_QUESTIONS.length, 3);
  assert.equal(fnv1a32Hex('datawedge|14.0|test'), fnv1a32Hex('datawedge|14.0|test'));
  assert.match(fnv1a32Hex('hello'), /^[0-9a-f]{8}$/);
  assert.equal(normalizeAdHocVersion('14'), '14.0');
  assert.equal(normalizeAdHocVersion('v5.10'), '5.10');
  assert.equal(normalizeAdHocVersion(''), '');
  assert.throws(() => normalizeAdHocVersion('abc'));

  const normalized = normalizeAdHocQuestions(SAMPLE_L1_TRIAGE_QUESTIONS);
  assert.equal(normalized.length, 3);
  const authors = await buildAdHocAuthorRecords(normalized, { scrubFn: scrubSensitiveText });
  for (const author of authors) {
    assert.equal(author.isAdHocQuestion, true);
    assert.equal(isAdHocSourceUrl(author.sourceUrl), true);
    assert.equal(author.versionStatus, 'EXPLICIT_ADHOC_VERSION_PROVIDED');
    assert.equal(author.versionInferredUnverified, false);
    assert.equal(author.versionMentions.length, 1);
    const tl = interpretReportedVersions(author);
    assert.equal(tl.state, 'SINGLE_REPORTED_VERSION');
    assert.ok(tl.current && tl.current.version);
  }

  // Blank version with inline single-integer mention normalizes to 14.0 without unverified flag
  const inlineRecords = await buildAdHocAuthorRecords(
    [
      {
        product: 'datawedge',
        version: '',
        title: '',
        question: 'Running DataWedge 14 on Android 13. Why does Intent Output miss scans?',
      },
    ],
    { scrubFn: scrubSensitiveText }
  );
  assert.equal(inlineRecords[0].versionStatus, 'REPORTED_MENTION_REQUIRES_REVIEW');
  assert.equal(inlineRecords[0].versionInferredUnverified, false);
  assert.deepEqual(inlineRecords[0].versionMentions, [{ product: 'datawedge', version: '14.0' }]);
  assert.match(inlineRecords[0].adHocId, /^ADHOC-1-[0-9a-f]{8}$/);
  assert.ok(inlineRecords[0].title.length > 0 && inlineRecords[0].title.length <= 96);

  // Validation guards
  assert.throws(() => normalizeAdHocQuestions([{ product: 'unknown', question: 'Test' }]));
  assert.throws(() => normalizeAdHocQuestions([{ product: 'datawedge', question: '   ' }]));
  assert.throws(() =>
    normalizeAdHocQuestions(
      Array.from({ length: 26 }, (_, i) => ({ product: 'datawedge', question: `Q ${i}` }))
    )
  );
});

test('buildHarnessCaseBatch supports maxCases = 25 and uses ADHOC-* case IDs (AC-02)', async () => {
  const questions = Array.from({ length: 25 }, (_, i) => ({
    id: `ADHOC-batch-${String(i + 1).padStart(2, '0')}`,
    product: 'datawedge',
    version: '14.0',
    title: `DataWedge 14.0 Intent Output Question ${i + 1}`,
    question: `In DataWedge 14.0, how does Intent Output deliver barcode action payload for case ${i + 1}?`,
  }));
  const authors = await buildAdHocAuthorRecords(questions);
  const officialDoc = {
    digest: 'a'.repeat(64),
    url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/',
    product: 'datawedge',
    edition: '14.0',
    title: 'Intent Output',
    blocks: [
      { tag: 'H2', text: 'Intent Output', anchor: 'intentoutput' },
      { tag: 'P', text: 'Intent Output delivers scanned barcode action payloads via broadcast intent.' },
    ],
  };
  const built = await buildHarnessCaseBatch(
    authors,
    [],
    [officialDoc],
    {
      ready: [{ url: officialDoc.url, state: 'PATH_CONTENT_VERSION_AGREE' }],
      conflicts: [],
    },
    { productScope: ALLOWED_PRODUCTS, maxCases: 25 }
  );
  assert.equal(built.batch.length, 25);
  assert.equal(built.batch[0].id, 'ADHOC-batch-01');
  assert.equal(built.batch[24].id, 'ADHOC-batch-25');

  await assert.rejects(
    () =>
      buildHarnessCaseBatch(authors, [], [officialDoc], { ready: [], conflicts: [] }, { maxCases: 26 }),
    /between 1 and 25/
  );
});

test('Versionless ad-hoc question discovers highest numeric product edition hub and caps evidence at FAMILY_EDITION_UNVERIFIED / UNRESOLVED (AC-02)', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();

  // Direct test of fetchProductRootIndexHtml & numeric descending edition sort (14.0 > 11.4 > 9.0)
  const rootHtml = `<html><body>
    <a href="/datawedge/9-0/guide/about/">9.0</a>
    <a href="/datawedge/14-0/guide/about/">14.0</a>
    <a href="/datawedge/11-4/guide/about/">11.4</a>
    <a href="https://evil.example.com/datawedge/99-0/guide/about/">Evil 99.0</a>
  </body></html>`;
  assert.equal(discoverLatestEditionFromProductRootHtml(rootHtml, 'datawedge', doc), '14.0');
  const rootFetched = await fetchProductRootIndexHtml('datawedge', {
    fetchFn: async (u) => {
      assert.equal(u, 'https://techdocs.zebra.com/datawedge/');
      return new Response(rootHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    },
  });
  assert.equal(rootFetched.url, 'https://techdocs.zebra.com/datawedge/');

  const pages = new Map([
    ['https://techdocs.zebra.com/datawedge/', rootHtml],
    [
      'https://techdocs.zebra.com/datawedge/14-0/guide/about/',
      `<html><head><title>About DataWedge 14.0</title></head><body><h1>DataWedge 14.0</h1><p>DataWedge overview.</p><a href="/datawedge/14-0/guide/output/intent/">Intent Output</a></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/',
      `<html><head><title>Intent Output - DataWedge 14.0</title></head><body><h1>DataWedge 14.0</h1><h2 id="broadcast">Broadcast Intent</h2><p>Configure Intent action and Intent delivery Broadcast intent in your associated DataWedge profile.</p></body></html>`,
    ],
  ]);

  const mockFetch = async (url, init) => {
    if (String(url).startsWith('https://techdocs.zebra.com/')) {
      const html = pages.get(url);
      if (!html) return new Response('404', { status: 404, headers: { 'content-type': 'text/plain' } });
      return new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    const body = JSON.parse(init.body);
    const sys = body.messages[0].content;
    const usr = body.messages[1].content;
    if (sys.includes('You are ANALYST') || sys.includes('You are GOLDFISH_REVIEWER')) {
      const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      const rows = cases.map((c) => {
        const ev = c.evidence.find((e) => e.facts.includes('Configure Intent action')) || c.evidence[0];
        return {
          id: c.id,
          humanFindApply: 'FRAGMENTED_MULTI_PAGE',
          answerability: 'COMPLETE',
          writerAction: 'REVIEW_CANDIDATE',
          primaryTheme: 'TASK_PATH_FINDABILITY',
          counterexampleFound: false,
          cautiousAnswer: 'Set Intent action and Broadcast intent delivery inside the associated DataWedge profile.',
          missingContext: 'Exact installed DataWedge edition on the device.',
          claims: [
            {
              id: 'C1',
              text: 'Configure Intent action and Intent delivery Broadcast intent in your associated DataWedge profile.',
              citations: [
                {
                  evidenceId: ev.id,
                  quote: 'Configure Intent action and Intent delivery Broadcast intent in your associated DataWedge profile',
                },
              ],
            },
          ],
        };
      });
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(rows) } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (sys.includes('CLAIM_CRITIC')) {
      const batch = JSON.parse(usr.match(/JSON:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify(
                  batch.map((b) => ({
                    id: b.id,
                    judgments: b.statements.map((s) => ({
                      neutralId: s.neutralId,
                      verdict: 'SUPPORTED',
                      reason: 'Quoted verbatim.',
                      citations: [],
                    })),
                  }))
                ),
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    const wIn = JSON.parse(usr.match(/JSON:\s*(\{[\s\S]*?\})\n\nReturn ONLY/)[1]);
    return new Response(
      JSON.stringify({
        model: DEFAULT_CAMPUS_MODEL,
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                executiveSummary: 'Drafted cautious L1 triage answer from latest DataWedge 14.0 hub.',
                caseNarratives: wIn.cases.map((c) => ({
                  id: c.id,
                  writerGuidance: 'Confirm installed DataWedge version before proposing doc changes.',
                  proposedRevisionDraft: null,
                })),
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const orchestrator = createHarnessOrchestrator({ indexedDB: idb, doc, locks, fetchFn: mockFetch });
  const finished = await orchestrator.startRun({
    goal: 'Quick L1 triage without explicit version',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    forumUrls: [],
    officialUrls: [],
    adHocQuestions: [
      {
        id: 'ADHOC-versionless-dw',
        product: 'datawedge',
        version: '',
        title: 'Broadcast intent delivery missing',
        question: 'Our Android app does not receive broadcast intent scan payloads in onReceive.',
      },
    ],
    autoScoutTechDocs: true,
  });

  assert.equal(finished.status, 'COMPLETED_PENDING_HUMAN_REVIEW');
  assert.equal(finished.resolvedAdHocEditions['urn:zebra-adhoc:ADHOC-versionless-dw'], '14.0');
  assert.equal(finished.caseLedger.length, 1);

  const c0 = finished.caseLedger[0];
  assert.equal(c0.id, 'ADHOC-versionless-dw');
  assert.equal(c0.forum_url, 'urn:zebra-adhoc:ADHOC-versionless-dw');
  assert.equal(c0.routeState, 'PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED');
  assert.equal(c0.hasExactEditionEvidence, false);
  assert.equal(c0.edition, 'Unverified latest datawedge 14.0 (user omitted version)');
  assert.ok(c0.evidence.every((e) => e.sourceScope === 'FAMILY_EDITION_UNVERIFIED'));
  // Quality gate withholds DOCUMENTATION_REVIEW_CANDIDATE & revision diffs while keeping PARTIAL cautious answer!
  assert.equal(c0.finalDisposition, 'UNRESOLVED');
  assert.equal(c0.answerability, 'PARTIAL');
  assert.equal(c0.proposedRevisionDraft, null);

  // Verify routeAuthorCases directly enforces PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED on inferred version
  const [inferredAuthor] = await buildAdHocAuthorRecords(
    [{ id: 'ADHOC-route-chk', product: 'datawedge', version: '', question: 'Intent delivery broadcast?' }],
    { resolvedAdHocEditions: { 'urn:zebra-adhoc:ADHOC-route-chk': '14.0' } }
  );
  const directRoute = routeAuthorCases(
    [inferredAuthor],
    [],
    [
      {
        digest: 'x'.repeat(64),
        url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/',
        edition: '14.0',
        product: 'datawedge',
        title: 'Intent Output',
        blocks: [{ tag: 'H2', text: 'Broadcast Intent' }],
      },
    ]
  );
  assert.equal(directRoute[0].state, 'PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED');
});

test('importRun restores urn:zebra-adhoc:* runs, appendFollowupCases preserves adHocQuestions, and activeRunId guard blocks concurrent launches (AC-02)', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();

  const runStore = await openHarnessRunStore(idb);
  try {
    const adHocRun = {
      schema: 'zebra-egm-harness-run/v1',
      runId: 'adhoc-import-run-1',
      goal: 'Imported L1 Quick Triage Run',
      inputs: {
        forumUrls: [],
        officialUrls: [],
        adHocQuestions: [SAMPLE_L1_TRIAGE_QUESTIONS[0]],
      },
      caseLedger: [
        {
          id: 'ADHOC-sample-dw-intent',
          forum_url: 'urn:zebra-adhoc:ADHOC-sample-dw-intent',
          edition: 'Reported datawedge 14.0',
          evidence: [],
        },
      ],
      events: [],
    };
    const imported = await runStore.importRun(adHocRun);
    assert.equal(imported.imported, true);
    assert.equal(imported.run.inputs.adHocQuestions.length, 1);
    assert.equal(imported.run.inputs.adHocQuestions[0].id, 'ADHOC-sample-dw-intent');

    // Still rejects untrusted non-Zebra / malformed URN forum_url
    await assert.rejects(
      () =>
        runStore.importRun({
          ...adHocRun,
          runId: 'bad-urn-run',
          caseLedger: [{ id: 'BAD', forum_url: 'urn:zebra-adhoc:evil!bad', evidence: [] }],
        }),
      /Untrusted forum_url/
    );
  } finally {
    runStore.close();
  }

  // Test appendFollowupCases preserves existing adHocQuestions AND concurrent activeRunId guard throws
  let releaseFirstFetch;
  const firstFetchBlocked = new Promise((resolve) => {
    releaseFirstFetch = resolve;
  });
  let inFlightCalls = 0;

  const orch = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: async (url) => {
      inFlightCalls += 1;
      if (inFlightCalls === 1) await firstFetchBlocked;
      if (String(url).startsWith('https://techdocs.zebra.com/')) {
        return new Response('404', { status: 404, headers: { 'content-type': 'text/plain' } });
      }
      return new Response('403', { status: 403, headers: { 'content-type': 'text/plain' } });
    },
  });

  const p1 = orch.startRun({
    goal: 'Concurrent guard + append preservation',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    forumUrls: [],
    officialUrls: ['https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/'],
    adHocQuestions: [SAMPLE_L1_TRIAGE_QUESTIONS[0]],
    autoScoutTechDocs: false,
  });

  // Immediately calling startRun again while p1 is active must reject synchronously via activeRunId guard
  await assert.rejects(
    () =>
      orch.startRun({
        goal: 'Second concurrent run',
        providerConfig: { presetId: 'campus_c3dgx0' },
        explicitConsent: true,
      }),
    /already active/
  );

  releaseFirstFetch();
  const r1 = await p1;
  assert.equal(r1.inputs.adHocQuestions.length, 1);

  // Append a new TechDocs URL and verify existing adHocQuestions are preserved!
  const appended = await orch.appendFollowupCases({
    runId: r1.runId,
    officialUrls: ['https://techdocs.zebra.com/ehs/5-0/guide/settings/'],
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
  });
  assert.equal(appended.inputs.adHocQuestions.length, 1);
  assert.equal(appended.inputs.adHocQuestions[0].id, SAMPLE_L1_TRIAGE_QUESTIONS[0].id);
  assert.equal(appended.inputs.officialUrls.length, 2);
});

test('COLLECTOR auto-recovers HTTP 403 WAF via hooks.captureOpenForumByUrl with PII redaction (AC-02)', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();

  const targetForumUrl = 'https://developer.zebra.com/thread/32937';
  const ehsHtml =
    '<html><head><title>EHS 2.8 Settings</title></head><body><h1>Enterprise Home Screen 2.8</h1><h2 id="linkremoval">Link Removal</h2><p>Delete the corresponding link entries inside the links section of enterprisehomescreen.xml.</p></body></html>';
  const openTabForumHtml = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">EHS 2.8 remove default web link</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body">
        <p>Testing EHS 2.8. Contact admin@customer.example for logs. How to remove default web links?</p>
      </div></main>
    </article>`;

  let fallbackCalledWith = null;
  const mockFetch = async (url, init) => {
    if (String(url).startsWith('https://developer.zebra.com/')) {
      return new Response('Forbidden WAF', { status: 403, headers: { 'content-type': 'text/html' } });
    }
    if (String(url).startsWith('https://techdocs.zebra.com/')) {
      return new Response(ehsHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    const body = JSON.parse(init.body);
    const sys = body.messages[0].content;
    const usr = body.messages[1].content;
    if (sys.includes('You are ANALYST') || sys.includes('You are GOLDFISH_REVIEWER')) {
      const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify(
                  cases.map((c) => ({
                    id: c.id,
                    humanFindApply: 'DIRECT_AND_COMPLETE',
                    answerability: 'COMPLETE',
                    writerAction: 'NO_CHANGE',
                    primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                    counterexampleFound: true,
                    counterexampleNote: 'Link Removal section covers it.',
                    cautiousAnswer: 'Delete the corresponding link entries inside enterprisehomescreen.xml.',
                    missingContext: 'None.',
                    claims: [
                      {
                        id: 'C1',
                        text: 'Delete the corresponding link entries inside the links section of enterprisehomescreen.xml.',
                        citations: [
                          {
                            evidenceId: c.evidence[0].id,
                            quote: 'Delete the corresponding link entries inside the links section of enterprisehomescreen.xml',
                          },
                        ],
                      },
                    ],
                  }))
                ),
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (sys.includes('CLAIM_CRITIC')) {
      const batch = JSON.parse(usr.match(/JSON:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify(
                  batch.map((b) => ({
                    id: b.id,
                    judgments: b.statements.map((s) => ({
                      neutralId: s.neutralId,
                      verdict: 'SUPPORTED',
                      reason: 'ok',
                      citations: [],
                    })),
                  }))
                ),
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    const wIn = JSON.parse(usr.match(/JSON:\s*(\{[\s\S]*?\})\n\nReturn ONLY/)[1]);
    return new Response(
      JSON.stringify({
        model: DEFAULT_CAMPUS_MODEL,
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                executiveSummary: 'Recovered 403 forum topic via open tab.',
                caseNarratives: wIn.cases.map((c) => ({
                  id: c.id,
                  writerGuidance: 'Retain docs.',
                  proposedRevisionDraft: null,
                })),
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const orch = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: mockFetch,
    hooks: {
      async captureOpenForumByUrl(url) {
        fallbackCalledWith = url;
        return { url, title: 'EHS 2.8 remove default web link', html: openTabForumHtml };
      },
    },
  });

  const finished = await orch.startRun({
    goal: 'Test HTTP 403 WAF open-tab auto-fallback',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    forumUrls: [targetForumUrl],
    officialUrls: ['https://techdocs.zebra.com/ehs/2-8/guide/settings/'],
    autoScoutTechDocs: false,
  });

  assert.equal(fallbackCalledWith, targetForumUrl);
  assert.equal(finished.status, 'COMPLETED_PENDING_HUMAN_REVIEW');
  assert.equal(finished.collectorSummary.collectedForum[0].channel, 'open-tab-waf-fallback');
  assert.ok(!finished.caseLedger[0].question.includes('admin@customer.example'));
});

test('Ad-hoc export hygiene emits zero urn: strings across CSV/XLSX/MD/HTML (including Negative Controls & Unresolved) and buildExecutiveBriefViewModel derives verified copyable replies (AC-02)', () => {
  const adHocRun = {
    schema: 'zebra-egm-harness-run/v1',
    runId: 'e986d35a-1111-2222-3333-444444444444',
    goal: 'Ad-Hoc L1 Support Triage Export Hygiene Verification',
    skillCatalogVersion: '2.2.0',
    skillCatalogSha256: 'c'.repeat(64),
    providerSnapshot: {
      presetId: 'campus_c3dgx0',
      baseUrl: 'http://c3dgx0.cs.northwestern.edu:8000/v1',
      model: DEFAULT_CAMPUS_MODEL,
      isExternalCloud: false,
    },
    status: 'COMPLETED_PENDING_HUMAN_REVIEW',
    llmLedger: [{ status: 'COMPLETED', usage: { totalTokens: 800 } }],
    writerReport: { executiveSummary: 'Triaged 3 ad-hoc L1 questions across all dispositions.' },
    humanReviews: [],
    events: [],
    caseLedger: [
      {
        id: 'ADHOC-sample-dw-intent',
        title: 'DataWedge 14.0 Intent Output receiver not firing',
        forum_url: 'urn:zebra-adhoc:ADHOC-sample-dw-intent',
        edition: 'Reported datawedge 14.0',
        reportedProduct: 'datawedge',
        reportedVersion: '14.0',
        questionSha256: 'hash-a',
        hasExactEditionEvidence: true,
        humanFindApply: 'FRAGMENTED_MULTI_PAGE',
        answerability: 'PARTIAL',
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        primaryTheme: 'TASK_PATH_FINDABILITY',
        cautiousAnswer: 'Set Broadcast intent delivery and match the Intent action string in your profile.',
        missingContext: 'Android 13 receiver export flag.',
        gateReason: 'Analyst & Goldfish converged.',
        writerGuidance: 'Cross-link receiver registration from Intent Output.',
        evidence: [
          {
            id: 'E1',
            url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/#broadcast',
            sourceScope: 'EXACT_EDITION_CANDIDATE',
            sourceEdition: '14.0',
            product: 'datawedge',
            sectionHeading: 'Broadcast Intent',
            sourceDigest: 'd'.repeat(64),
            facts: 'Set Intent delivery to Broadcast intent and register the matching Intent action.',
            excerptLocator: { sectionIndex: 0, blockIndex: 0, docBlockIndex: 1, start: 0, end: 78 },
          },
        ],
        verifiedClaims: [
          {
            id: 'C1',
            text: 'Set Intent delivery to Broadcast intent.',
            citations: [
              {
                evidenceId: 'E1',
                valid: true,
                url: 'https://techdocs.zebra.com/datawedge/14-0/guide/output/intent/#broadcast',
                sourceDigest: 'd'.repeat(64),
                factsRawStart: 0,
                factsRawEnd: 40,
                quote: 'Set Intent delivery to Broadcast intent',
              },
            ],
          },
        ],
      },
      {
        id: 'ADHOC-sample-ehs-admin',
        title: 'EHS 5.0 USB debugging in Admin Mode',
        forum_url: 'urn:zebra-adhoc:ADHOC-sample-ehs-admin',
        edition: 'Reported enterprise home screen 5.0',
        reportedProduct: 'enterprise home screen',
        reportedVersion: '5.0',
        questionSha256: 'hash-b',
        hasExactEditionEvidence: true,
        humanFindApply: 'DIRECT_AND_COMPLETE',
        answerability: 'COMPLETE',
        finalDisposition: 'NO_CHANGE_CANDIDATE',
        primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
        cautiousAnswer: 'USB debugging is controlled explicitly via enterprisehomescreen.xml.',
        missingContext: 'None.',
        gateReason: 'Docs already sufficient.',
        evidence: [
          {
            id: 'E1',
            url: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/#usb',
            sourceScope: 'EXACT_EDITION_CANDIDATE',
            sourceEdition: '5.0',
            product: 'ehs',
            sectionHeading: 'USB Debugging',
            sourceDigest: 'e'.repeat(64),
            facts: 'USB debugging behavior is governed by usb_debugging_disabled in enterprisehomescreen.xml.',
          },
        ],
        verifiedClaims: [
          {
            id: 'C2',
            text: 'USB debugging is governed by usb_debugging_disabled.',
            citations: [
              {
                evidenceId: 'E1',
                valid: true,
                url: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/#usb',
                sourceDigest: 'e'.repeat(64),
                factsRawStart: 0,
                factsRawEnd: 50,
                quote: 'USB debugging behavior is governed by usb_debugging_disabled',
              },
            ],
          },
        ],
      },
      {
        id: 'ADHOC-sample-sn-filemgr',
        title: 'StageNow FileMgr scoped storage path (unverified)',
        forum_url: 'urn:zebra-adhoc:ADHOC-sample-sn-filemgr',
        edition: 'Unverified latest stagenow 5.10 (user omitted version)',
        reportedProduct: 'stagenow',
        reportedVersion: '5.10',
        questionSha256: 'hash-c',
        hasExactEditionEvidence: false,
        humanFindApply: 'APPLICABILITY_UNCLEAR',
        answerability: 'INSUFFICIENT',
        finalDisposition: 'UNRESOLVED',
        primaryTheme: 'UNRESOLVED_EVIDENCE_GAP',
        cautiousAnswer: 'Confirm StageNow version and target Android build.',
        missingContext: 'Installed StageNow version.',
        gateReason: 'User omitted version; capped at UNRESOLVED.',
        evidence: [],
        verifiedClaims: [],
      },
    ],
  };

  const md = buildHarnessMarkdownReport(adHocRun);
  const csv = buildHarnessCsv(adHocRun);
  const xlsx = buildHarnessXlsx(adHocRun);
  const xlsxText = new TextDecoder('utf-8', { fatal: false }).decode(xlsx.bytes);
  const html = buildHarnessEditorialHtmlReport(adHocRun);

  for (const [label, output] of [
    ['Markdown', md],
    ['CSV', csv],
    ['XLSX', xlsxText],
    ['Editorial HTML', html],
  ]) {
    assert.ok(!output.includes('urn:'), `${label} export must not leak any urn: string`);
  }
  for (const [label, output] of [
    ['Markdown', md],
    ['CSV', csv],
    ['XLSX', xlsxText],
  ]) {
    assert.ok(
      output.includes('Ad-Hoc L1 / Developer Question'),
      `${label} export must include clean Ad-Hoc L1 / Developer Question label`
    );
  }
  assert.ok(
    html.includes('Single Question'),
    'Editorial HTML export must use plain-English Single Question label'
  );
  assert.ok(csv.includes('L1-TRIAGE/ADHOC-sample-dw-intent'));
  assert.ok(!csv.includes('ADHOC-L1/ADHOC-'));
  assert.ok(csv.includes('Ad-Hoc L1 / Developer Question — not an SPR'));

  // buildExecutiveBriefViewModel contract verification (v0.62.0 plain-English copy)
  assert.equal(buildExecutiveBriefViewModel(null), null);
  const brief = buildExecutiveBriefViewModel(adHocRun);
  assert.equal(brief.runIdShort, 'e986d35a');
  assert.equal(brief.operatingCostBadge, '$0/mo Local Browser Storage');
  assert.equal(brief.cards.length, 4);
  assert.equal(brief.cards[0].id, 'outcome-2-ready');
  assert.equal(brief.cards[0].eyebrow, 'READY REPLIES');
  assert.equal(brief.cards[0].value, '2 / 3');
  assert.equal(brief.cards[1].id, 'outcome-1-action');
  assert.equal(brief.cards[1].eyebrow, 'DOC CLARIFICATIONS');
  assert.equal(brief.cards[1].value, '1');
  assert.equal(brief.cards[2].id, 'negative-controls');
  assert.equal(brief.cards[2].eyebrow, 'ALREADY CLEAR');
  assert.equal(brief.cards[2].value, '1');
  assert.equal(brief.cards[3].id, 'patterns-and-cost');
  assert.equal(brief.cards[3].eyebrow, 'PATTERNS');
  assert.equal(brief.cards[3].value, '0');

  assert.equal(brief.caseRows.length, 3);
  const row0 = brief.caseRows[0];
  assert.equal(row0.isAdHoc, true);
  assert.equal(row0.sourceBadge, 'Single Question');
  assert.equal(row0.sourceUrl, null);
  assert.equal(row0.plainVerdictLabel, 'Suggested Doc Fix');
  assert.equal(row0.verdictTone, 'warn');
  assert.equal(row0.hasVerifiedCitations, true);
  assert.match(row0.copyableCitedReply, /Verified Zebra TechDocs References:/);
  assert.match(row0.copyableCitedReply, /Set Intent delivery to Broadcast intent/);

  const row1 = brief.caseRows[1];
  assert.equal(row1.plainVerdictLabel, 'Docs Already Clear');
  assert.equal(row1.verdictTone, 'ok');
  assert.equal(row1.hasVerifiedCitations, true);

  const row2 = brief.caseRows[2];
  assert.equal(row2.plainVerdictLabel, 'Needs Device Info');
  assert.equal(row2.verdictTone, 'neutral');
  assert.equal(row2.hasVerifiedCitations, false);
  assert.equal(row2.copyableCitedReply, null);
});
