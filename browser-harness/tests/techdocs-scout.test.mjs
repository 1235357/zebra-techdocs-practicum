import test from 'node:test';
import assert from 'node:assert/strict';

import {
  deriveEditionSlug,
  buildEditionHubUrl,
  deriveCandidateScoutTargets,
  extractSameEditionTechDocsLinks,
  scoreTechDocsCandidateUrls,
  scoutOfficialDocsForForumAuthors,
} from '../extension/techdocs-scout.mjs';
import {
  ALLOWED_PRODUCTS,
  buildHarnessCaseBatch,
  sanitizeHtmlForCspSafeParsing,
} from '../extension/domain-skills.mjs';
import { openOfficialDocumentStore } from '../extension/official-document-store.mjs';
import { extractForumAuthorOnly } from '../extension/forum-author-intake.mjs';
import { routeAuthorCases } from '../extension/forum-case-route.mjs';
import { openForumAuthorStore } from '../extension/forum-author-store.mjs';
import { VERIFIED_PUBLIC_FORUM_SNAPSHOTS } from '../extension/sample-public-pack.mjs';
import { openVersionAuditStore } from '../extension/version-audit-store.mjs';
import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import { createHarnessOrchestrator } from '../extension/agent-orchestrator.mjs';
import { buildHarnessMarkdownReport } from '../extension/harness-exporter.mjs';
import { DEFAULT_CAMPUS_MODEL } from '../extension/llm-provider.mjs';
import {
  createMemoryIndexedDB,
  createMemoryLocks,
  createMinimalDomDocument,
} from './test-helpers.mjs';

test('deriveCandidateScoutTargets handles exact 2-part, 3-part patch, StageNow hub, and bare EMDK disambiguation', () => {
  assert.equal(deriveEditionSlug('11.4.122'), '11-4');
  assert.equal(deriveEditionSlug('3.7.1.7'), '3-7');
  assert.equal(deriveEditionSlug('11.0'), '11-0');
  assert.equal(buildEditionHubUrl('stagenow', '5-11'), 'https://techdocs.zebra.com/stagenow/5-11/about/');
  assert.equal(
    buildEditionHubUrl('enterprise-browser', '1-4'),
    'https://techdocs.zebra.com/enterprise-browser/1-4/guide/about/'
  );

  const exactAuthor = {
    title: 'DataWedge 11.0 fast Pause/Resume',
    authorQuestion: 'Using DataWedge 11.0 with SWITCH_SCANNER_PARAMS.',
    versionMentions: [{ product: 'datawedge', version: '11.0' }],
  };
  const exactRes = deriveCandidateScoutTargets(exactAuthor, ALLOWED_PRODUCTS);
  assert.equal(exactRes.targets.length, 1);
  assert.equal(exactRes.targets[0].product, 'datawedge');
  assert.equal(exactRes.targets[0].editionSlug, '11-0');
  assert.equal(exactRes.targets[0].isExactTwoPartProductAndVersion, true);

  const bareEmdk = {
    title: 'EMDK 4.2 Android Studio Gradle',
    authorQuestion: 'Installed EMDK 4.2 and ran Integrator in Android Studio.',
    versionMentions: [{ product: 'emdk', version: '4.2' }],
  };
  const bareRes = deriveCandidateScoutTargets(bareEmdk, ALLOWED_PRODUCTS);
  assert.equal(bareRes.targets[0].product, 'emdk-for-android');
  assert.equal(bareRes.targets[0].isExactTwoPartProductAndVersion, false);

  const outOfScope = deriveCandidateScoutTargets(exactAuthor, ['stagenow']);
  assert.equal(outOfScope.targets.length, 0);
  assert.equal(outOfScope.skipReason, 'PRODUCT_EXCLUDED_BY_SCOPE');
});

test('public forum upgrade target and build artifact remain separate from the installed version', async () => {
  const doc = createMinimalDomDocument();
  const loadAuthor = id => {
    const snapshot = VERIFIED_PUBLIC_FORUM_SNAPSHOTS.find(entry => entry.id === id);
    assert.ok(snapshot);
    return extractForumAuthorOnly(snapshot.html, snapshot.url, doc);
  };

  const upgrade = loadAuthor('ZF-f7ca74dbf18efbf9');
  const scout = deriveCandidateScoutTargets(upgrade, ALLOWED_PRODUCTS);
  assert.equal(scout.skipReason, 'UPGRADE_TARGET_REPORTED_CURRENT_UNKNOWN');
  assert.deepEqual(scout.targets, []);
  assert.equal(scout.timeline.current, null);
  assert.equal(scout.timeline.upgradeTargets.length, 1);
  const [target] = scout.timeline.upgradeTargets;
  assert.equal(target.product, 'enterprise browser');
  assert.equal(target.version, '1.8');
  assert.match(target.contexts[0], /my customer is just moving to EB 1\.8/i);
  const [route] = routeAuthorCases([upgrade], []);
  assert.equal(route.state, 'CLARIFY_VERSION');
  assert.equal(route.currentMention, null);
  assert.deepEqual(route.timeline.upgradeTargets, scout.timeline.upgradeTargets);
  assert.deepEqual(await buildHarnessCaseBatch([upgrade]), {
    batch: [],
    skipped: [{
      forumUrl: upgrade.sourceUrl,
      reason: 'UPGRADE_TARGET_REPORTED_CURRENT_UNKNOWN',
      upgradeTargets: [{ product: 'enterprise browser', version: '1.8' }],
    }],
  });

  const idb = createMemoryIndexedDB();
  const officialStore = await openOfficialDocumentStore(idb);
  const auditStore = await openVersionAuditStore(idb);
  const audit = await scoutOfficialDocsForForumAuthors({
    authors: [upgrade],
    productScope: ALLOWED_PRODUCTS,
    officialStore,
    auditStore,
    doc,
    fetchFn: url => assert.fail(`Unexpected TechDocs fetch for upgrade target: ${url}`),
  });
  assert.equal(audit.totalNetworkFetches, 0);
  assert.deepEqual(audit.perAuthorScout, [{
    forumUrl: upgrade.sourceUrl,
    action: 'SKIPPED_NO_ROUTABLE_TARGET',
    reason: 'UPGRADE_TARGET_REPORTED_CURRENT_UNKNOWN',
    upgradeTargets: [{ product: 'enterprise browser', version: '1.8' }],
  }]);
  const artifact = loadAuthor('ZF-914ef9bfba2fa832');
  const artifactRoute = deriveCandidateScoutTargets(artifact, ALLOWED_PRODUCTS);
  assert.equal(artifactRoute.timeline.current, null);
  assert.deepEqual(artifactRoute.targets, []);
  assert.match(artifactRoute.timeline.artifactVersions[0].contexts[0], /looking for emdk-7\.6\.10\.jar/i);
  const artifactGap = {
    forumUrl: artifact.sourceUrl,
    reason: 'BUILD_ARTIFACT_REPORTED_CURRENT_UNKNOWN',
    artifactVersions: [{ product: 'emdk', version: '7.6.10' }],
  };
  assert.deepEqual(await buildHarnessCaseBatch([artifact]), { batch: [], skipped: [artifactGap] });
  const artifactAudit = await scoutOfficialDocsForForumAuthors({
    authors: [artifact], productScope: ALLOWED_PRODUCTS, officialStore, auditStore, doc,
    fetchFn: url => assert.fail(`Unexpected TechDocs fetch for build artifact: ${url}`),
  });
  assert.equal(artifactAudit.totalNetworkFetches, 0);
  assert.deepEqual(artifactAudit.perAuthorScout, [{ ...artifactGap, action: 'SKIPPED_NO_ROUTABLE_TARGET' }]);
  const report = buildHarnessMarkdownReport({ skippedCases: [artifactGap, ...(await buildHarnessCaseBatch([upgrade])).skipped] });
  assert.ok(report.includes(`Build artifact (emdk 7.6.10). Confirm the installed version before matching TechDocs. <${artifact.sourceUrl}>`));
  assert.ok(report.includes(`Upgrade target (enterprise browser 1.8). Confirm the installed version before matching TechDocs. <${upgrade.sourceUrl}>`));
  officialStore.close();
  auditStore.close();

  const existing = deriveCandidateScoutTargets(loadAuthor('ZF-bbb6d2a4311aaed3'), ALLOWED_PRODUCTS);
  assert.equal(existing.timeline.current.version, '1.4');
  assert.equal(existing.targets[0].editionDot, '1.4');
  const installedSdk = deriveCandidateScoutTargets(loadAuthor('ZF-6784026965e8cbd0'), ALLOWED_PRODUCTS);
  assert.equal(installedSdk.timeline.current.version, '4.0');
  const reportedHistory = deriveCandidateScoutTargets(loadAuthor('ZF-57e81a42a1c440ca'), ALLOWED_PRODUCTS);
  assert.equal(reportedHistory.timeline.current.version, '11.4.122');
  assert.equal(reportedHistory.timeline.historical[0].version, '7.6');
  assert.equal(reportedHistory.targets[0].isExactTwoPartProductAndVersion, false);
});

test('extractSameEditionTechDocsLinks and scoreTechDocsCandidateUrls enforce same-edition boundaries and technical specificity', () => {
  const doc = createMinimalDomDocument();
  const hubUrl = 'https://techdocs.zebra.com/datawedge/11-0/guide/about/';
  const html = `
    <html><body>
      <a href="/datawedge/11-0/guide/api/enabledatawedge/">Enable DataWedge</a>
      <a href="/datawedge/11-0/guide/api/switchscannerparams/#overview">Switch Scanner Params</a>
      <a href="../api/scannerinputplugin/">Scanner Input Plug-in</a>
      <a href="/datawedge/13-0/guide/api/switchscannerparams/">Wrong Edition 13.0</a>
      <a href="https://evil.example.com/datawedge/11-0/guide/api/switchscannerparams/">External Host</a>
      <a href="javascript:alert(1)">Script Link</a>
    </body></html>
  `;
  const links = extractSameEditionTechDocsLinks(html, hubUrl, 'datawedge', '11-0', doc);
  assert.equal(links.size, 3);
  assert.ok(links.has('https://techdocs.zebra.com/datawedge/11-0/guide/api/switchscannerparams/'));
  assert.ok(links.has('https://techdocs.zebra.com/datawedge/11-0/guide/api/scannerinputplugin/'));
  assert.ok(!links.has('https://techdocs.zebra.com/datawedge/13-0/guide/api/switchscannerparams/'));

  const author = {
    title: 'DataWedge 11.0 fast Pause/Resume',
    authorQuestion:
      'I am using DataWedge 11.0 with com.symbol.datawedge.api.SWITCH_SCANNER_PARAMS and SCANNER_INPUT_PLUGIN SUSPEND_PLUGIN.',
  };
  const scored = scoreTechDocsCandidateUrls(links, author, {
    product: 'datawedge',
    editionSlug: '11-0',
    hubUrl,
  });
  const topTwo = new Set([scored[0].url, scored[1].url]);
  assert.ok(topTwo.has('https://techdocs.zebra.com/datawedge/11-0/guide/api/switchscannerparams/'));
  assert.ok(topTwo.has('https://techdocs.zebra.com/datawedge/11-0/guide/api/scannerinputplugin/'));
  assert.ok(scored[1].score > scored[2].score);
});

test('scoutOfficialDocsForForumAuthors discovers leaf docs from zero manual URLs and quarantines mismatched edition hubs', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
  const forumStore = await openForumAuthorStore(idb, { limit: 60 });
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });

  const forumEb14 = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">Debugging Enterprise Browser 1.4 with Chrome</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body">
        <p>I have a TC8000 with Enterprise Browser 1.4. I enabled DebugButtonsEnabled in Config.xml and need JavaScript WebDebugging in Chrome.</p>
      </div></main>
    </article>`;
  const forumBadEmdk31 = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">EMDK for Android 3.1 Setup in Android Studio</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body">
        <p>Fresh install of EMDK for Android 3.1 in Android Studio fails setup.</p>
      </div></main>
    </article>`;

  await forumStore.append(forumEb14, 'https://developer.zebra.com/thread/32127', doc);
  await forumStore.append(forumBadEmdk31, 'https://developer.zebra.com/thread/30678', doc);

  const mockPages = new Map([
    [
      'https://techdocs.zebra.com/enterprise-browser/1-4/guide/about/',
      `<html><head><title>About EB 1.4</title></head><body><h1>Enterprise Browser 1.4</h1><p>About edition.</p><a href="/enterprise-browser/1-4/guide/">Guides</a></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/enterprise-browser/1-4/guide/',
      `<html><head><title>EB Guides Index</title></head><body><a href="/enterprise-browser/1-4/guide/debuggingjs/">On-Device JavaScript Debugging</a><a href="/enterprise-browser/1-4/guide/configreference/">Config.xml Reference</a></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/',
      `<html><head><title>Debugging JS - EB 1.4</title></head><body><h1>Enterprise Browser 1.4</h1><h2>WebDebugging</h2><p>Set WebDebugging value to 1 in Config.xml to inspect Enterprise Browser 1.4 WebViews via Chrome DevTools.</p></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/enterprise-browser/1-4/guide/configreference/',
      `<html><head><title>Config Reference - EB 1.4</title></head><body><h1>Enterprise Browser 1.4</h1><h2>DebugButtonsEnabled</h2><p>DebugButtonsEnabled displays on-screen debug buttons and does not enable remote Chrome WebDebugging.</p></body></html>`,
    ],
    [
      // Intentional path/content mismatch: /3-1/ displays "EMDK For Android 2.3"!
      'https://techdocs.zebra.com/emdk-for-android/3-1/guide/about/',
      `<html><head><title>About EMDK</title></head><body><h1>EMDK For Android 2.3</h1><p>Mismatched edition label.</p><a href="/emdk-for-android/3-1/guide/setup/">Setup</a></body></html>`,
    ],
  ]);

  const fetchedUrls = [];
  const mockFetch = async url => {
    fetchedUrls.push(url);
    const html = mockPages.get(url);
    if (!html) {
      return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
    }
    return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  };

  const authors = (await forumStore.read()).ready;
  const res = await scoutOfficialDocsForForumAuthors({
    authors,
    productScope: ALLOWED_PRODUCTS,
    officialStore,
    auditStore,
    doc,
    fetchFn: mockFetch,
    maxDocsPerCase: 3,
    maxTotalFetches: 15,
  });

  const admittedSet = new Set(res.admittedDocs.map(d => d.url));
  assert.ok(admittedSet.has('https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/'));
  assert.ok(admittedSet.has('https://techdocs.zebra.com/enterprise-browser/1-4/guide/configreference/'));

  // Broken /3-1/ hub must be quarantined and its child /guide/setup/ must NOT be crawled!
  assert.ok(
    res.quarantinedDocs.some(
      q =>
        q.url === 'https://techdocs.zebra.com/emdk-for-android/3-1/guide/about/' &&
        q.state === 'PATH_CONTENT_VERSION_MISMATCH'
    )
  );
  assert.ok(
    !fetchedUrls.includes('https://techdocs.zebra.com/emdk-for-android/3-1/guide/setup/'),
    'Must abort crawling an edition when its hub fails PATH_CONTENT_VERSION_AGREE'
  );

  officialStore.close();
  forumStore.close();
  auditStore.close();
});

test('9-Role Orchestrator completes Zero-URL Autonomous Scout run end-to-end when officialUrls is empty', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();

  const forumSnap = {
    url: 'https://developer.zebra.com/thread/32127',
    html: `<article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">Enterprise Browser 1.4 Chrome Debugging</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body">
        <p>I have a TC8000 with Enterprise Browser 1.4. I enabled DebugButtonsEnabled in Config.xml, connected USB, and Chrome inspect shows no browsers detected.</p>
      </div></main>
    </article>`,
  };

  const techDocsPages = new Map([
    [
      'https://techdocs.zebra.com/enterprise-browser/1-4/guide/about/',
      `<html><head><title>About EB 1.4</title></head><body><h1>Enterprise Browser 1.4</h1><p>Overview of Enterprise Browser 1.4.</p><a href="/enterprise-browser/1-4/guide/debuggingjs/">JavaScript Debugging</a></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/',
      `<html><head><title>Debugging JS - EB 1.4</title></head><body><h1>Enterprise Browser 1.4</h1><h2>WebDebugging Tag</h2><p>Set WebDebugging value to 1 in Config.xml to enable remote Chrome DevTools inspection on Android KitKat or higher.</p></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/enterprise-browser/1-4/guide/configreference/',
      `<html><head><title>Config Reference - EB 1.4</title></head><body><h1>Enterprise Browser 1.4</h1><h2>DebugButtonsEnabled</h2><p>DebugButtonsEnabled displays on-screen navigation buttons and does not activate remote WebView inspection.</p></body></html>`,
    ],
  ]);

  const mockFetch = async (url, init) => {
    if (String(url).startsWith('https://techdocs.zebra.com/')) {
      const html = techDocsPages.get(url);
      if (!html) return new Response('404', { status: 404, headers: { 'content-type': 'text/plain' } });
      return new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
    }

    // Mock OpenAI-compatible campus LLM endpoint
    const body = JSON.parse(init.body);
    const userMsg = body.messages.find(m => m.role === 'user')?.content || '';
    if (userMsg.includes('Input Cases JSON') || userMsg.includes('Frozen Public Case Input JSON')) {
      const match = userMsg.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/);
      const cases = JSON.parse(match[1]);
      const isCold = userMsg.includes('Frozen Public Case Input JSON');
      const out = cases.map(c => {
        const ev = c.evidence.find(e => e.facts.includes('Set WebDebugging value to 1')) || c.evidence[0];
        return {
          id: c.id,
          humanFindApply: 'FRAGMENTED_MULTI_PAGE',
          answerability: 'PARTIAL',
          writerAction: 'REVIEW_CANDIDATE',
          primaryTheme: 'TASK_PATH_FINDABILITY',
          counterexampleFound: false,
          counterexampleNote: '',
          cautiousAnswer: 'Enable WebDebugging in Config.xml rather than DebugButtonsEnabled.',
          missingContext: 'Exact Android OS build on TC8000.',
          claims: [
            {
              id: isCold ? 'G1' : 'C1',
              text: 'Set WebDebugging value to 1 in Config.xml to enable remote Chrome DevTools inspection.',
              citations: [
                {
                  evidenceId: ev.id,
                  quote: 'Set WebDebugging value to 1 in Config.xml',
                },
              ],
            },
          ],
        };
      });
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(out) } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (userMsg.includes('Neutralized Statements')) {
      const match = userMsg.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/);
      const batch = JSON.parse(match[1]);
      const out = batch.map(b => ({
        id: b.id,
        judgments: b.statements.map(s => ({
          neutralId: s.neutralId,
          verdict: 'SUPPORTED',
          reason: 'Directly stated.',
          citations: [{ evidenceId: b.evidence[0].id, quote: 'Set WebDebugging value to 1 in Config.xml' }],
        })),
      }));
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(out) } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    // WRITER
    const match = userMsg.match(/:\s*(\{[\s\S]*?\})\n\nReturn ONLY/);
    const ledger = JSON.parse(match[1]);
    const c0 = ledger.cases[0];
    const ev0 = c0.exactEvidence.find(e => e.facts.includes('Set WebDebugging value to 1')) || c0.exactEvidence[0];
    const writerOut = {
      executiveSummary: 'Zero-URL Scout discovered EB 1.4 pages and identified multi-page WebDebugging vs DebugButtonsEnabled split.',
      caseNarratives: [
        {
          id: c0.id,
          writerGuidance: 'Cross-link WebDebugging next to DebugButtonsEnabled in Config.xml Reference.',
          proposedRevisionDraft: {
            targetUrl: ev0.url,
            sectionHeading: ev0.sectionHeading,
            originalExcerpt: 'Set WebDebugging value to 1 in Config.xml',
            proposedWording: 'Add cross-reference clarifying DebugButtonsEnabled does not activate Chrome WebView debugging.',
            editType: 'CROSS_LINK',
            engineeringVerificationQuestion: 'Confirm Android KitKat WebView requirement on TC8000.',
          },
        },
      ],
    };
    return new Response(
      JSON.stringify({
        model: DEFAULT_CAMPUS_MODEL,
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(writerOut) } }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const orchestrator = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: mockFetch,
  });

  const finished = await orchestrator.startRun({
    goal: 'Test Zero-URL Autonomous TechDocs Scout end-to-end',
    providerConfig: {
      presetId: 'campus_c3dgx0',
      baseUrl: 'http://c3dgx0.cs.northwestern.edu:8000/v1',
      model: DEFAULT_CAMPUS_MODEL,
    },
    explicitConsent: true,
    forumUrls: [forumSnap.url],
    officialUrls: [], // ZERO manual TechDocs URLs!
    snapshotInputs: { forumSnapshots: [forumSnap], officialSnapshots: [] },
    autoScoutTechDocs: true,
  });

  assert.equal(finished.status, 'COMPLETED_PENDING_HUMAN_REVIEW');
  assert.equal(finished.stages.TECHDOCS_SCOUT.status, 'COMPLETED');
  assert.ok(finished.scoutSummary.admittedDocs.length >= 2);
  assert.equal(finished.caseLedger.length, 1);
  assert.equal(finished.caseLedger[0].finalDisposition, 'DOCUMENTATION_REVIEW_CANDIDATE');
  assert.ok(finished.caseLedger[0].proposedRevisionDraft);
});

test('sanitizeHtmlForCspSafeParsing preserves escaped code/prose style="..." while rewriting quote-adjacent & unquoted tag styles', () => {
  const raw =
    '<style>body{color:red}</style>' +
    '<div id="secret"style="display:none">HIDDEN_TEXT</div>' +
    '<span class="x" style=display:none>HIDDEN_UNQUOTED</span>' +
    '<p style="color:blue">Visible</p>' +
    '<pre>&lt;div style="display:none; width:240px"&gt;Code Example&lt;/div&gt;</pre>';
  const clean = sanitizeHtmlForCspSafeParsing(raw);

  assert.ok(!clean.includes('<style>'), 'Must strip <style> blocks');
  assert.ok(!/<div[^>]*\bstyle\s*=/i.test(clean), 'Must strip quote-adjacent style attribute');
  assert.ok(!/<span[^>]*\bstyle\s*=/i.test(clean), 'Must strip unquoted style attribute');
  assert.match(clean, /<div id="secret"[^>]*\bhidden=""/i);
  assert.match(clean, /<span class="x"[^>]*\bhidden=""/i);
  // Escaped code example inside <pre> must stay 100% untouched!
  assert.ok(
    clean.includes('&lt;div style="display:none; width:240px"&gt;Code Example&lt;/div&gt;'),
    'Must never mutate escaped style="..." inside <pre> or prose text'
  );
});

test('Same-edition distinct topics both scout leaf pages, and QUALITY_GATE -> TECHDOCS_SCOUT follow-up re-reads cached hub HTML', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
  const forumStore = await openForumAuthorStore(idb, { limit: 60 });
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });

  const q1 = `<article class="node node--type-forum forum-topic-page">
    <header class="forum-topic__header"><h1 class="forum-topic__title">DataWedge 11.0 Switch Scanner Params</h1></header>
    <main class="forum-topic__content"><div class="forum-topic__body">
      <p>Testing DataWedge 11.0 with SWITCH_SCANNER_PARAMS intent API.</p>
    </div></main></article>`;
  const q2 = `<article class="node node--type-forum forum-topic-page">
    <header class="forum-topic__header"><h1 class="forum-topic__title">DataWedge 11.0 Voice Input Configuration</h1></header>
    <main class="forum-topic__content"><div class="forum-topic__body">
      <p>Testing DataWedge 11.0 voice input speech recognition commands.</p>
    </div></main></article>`;

  await forumStore.append(q1, 'https://developer.zebra.com/thread/11001', doc);
  await forumStore.append(q2, 'https://developer.zebra.com/thread/11002', doc);

  const pages = new Map([
    [
      'https://techdocs.zebra.com/datawedge/11-0/guide/about/',
      `<html><head><title>About DW 11.0</title></head><body><h1>DataWedge 11.0</h1><p>About DataWedge.</p><a href="/datawedge/11-0/guide/api/switchscannerparams/">Switch Scanner Params</a><a href="/datawedge/11-0/guide/input/voice/">Voice Input</a><a href="/datawedge/11-0/guide/api/scannerinputplugin/">Scanner Input Plugin</a></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/datawedge/11-0/guide/api/switchscannerparams/',
      `<html><head><title>Switch Scanner Params</title></head><body><h1>DataWedge 11.0</h1><h2>SWITCH_SCANNER_PARAMS</h2><p>Temporarily updates barcode scanner parameters for the active profile.</p></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/datawedge/11-0/guide/input/voice/',
      `<html><head><title>Voice Input</title></head><body><h1>DataWedge 11.0</h1><h2>Voice Input</h2><p>Configures speech-to-data voice capture options.</p></body></html>`,
    ],
    [
      'https://techdocs.zebra.com/datawedge/11-0/guide/api/scannerinputplugin/',
      `<html><head><title>Scanner Input Plugin</title></head><body><h1>DataWedge 11.0</h1><h2>SUSPEND_PLUGIN</h2><p>Suspends the scanner temporarily from WAITING or SCANNING states.</p></body></html>`,
    ],
  ]);

  const mockFetch = async url => {
    const html = pages.get(url);
    if (!html) return new Response('404', { status: 404, headers: { 'content-type': 'text/plain' } });
    return new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
  };

  const authors = (await forumStore.read()).ready;
  // Pass 1: limit maxDocsPerCase=1 so q1 gets switchscannerparams and q2 must NOT be starved by q1's DW 11.0 doc!
  const pass1 = await scoutOfficialDocsForForumAuthors({
    authors,
    productScope: ALLOWED_PRODUCTS,
    officialStore,
    auditStore,
    doc,
    fetchFn: mockFetch,
    maxDocsPerCase: 1,
    maxTotalFetches: 15,
  });

  const admitted1 = new Set(pass1.admittedDocs.map(d => d.url));
  assert.ok(admitted1.has('https://techdocs.zebra.com/datawedge/11-0/guide/api/switchscannerparams/'));
  assert.ok(
    admitted1.has('https://techdocs.zebra.com/datawedge/11-0/guide/input/voice/'),
    'Second same-edition question with distinct topic must not be skipped'
  );

  // Pass 2: Simulate QUALITY_GATE follow-up iteration for q1 with extra term 'scannerinputplugin'
  // even though hubUrl is already in OfficialDocumentStore!
  const pass2 = await scoutOfficialDocsForForumAuthors({
    authors: authors.filter(a => a.sourceUrl.endsWith('11001')),
    productScope: ALLOWED_PRODUCTS,
    officialStore,
    auditStore,
    doc,
    fetchFn: mockFetch,
    maxDocsPerCase: 2,
    maxTotalFetches: 15,
    followupTermsByForumUrl: new Map([
      ['https://developer.zebra.com/thread/11001', ['scannerinputplugin', 'suspend_plugin']],
    ]),
  });

  const admitted2 = new Set(pass2.admittedDocs.map(d => d.url));
  assert.ok(
    admitted2.has('https://techdocs.zebra.com/datawedge/11-0/guide/api/scannerinputplugin/'),
    'Follow-up scout pass must re-read cached hub HTML and discover new sibling page'
  );

  // Also test importRun hardening against untrusted proposedRevisionDraft.targetUrl and autoScout default
  const runStore = await openHarnessRunStore(idb);
  await assert.rejects(
    () =>
      runStore.importRun({
        schema: 'zebra-egm-harness-run/v1',
        runId: 'malicious-run-1',
        goal: 'Test import guard',
        caseLedger: [
          {
            id: 'ZF-1',
            forum_url: 'https://developer.zebra.com/thread/32127',
            evidence: [],
            proposedRevisionDraft: {
              targetUrl: 'javascript:alert(1)',
            },
          },
        ],
        events: [],
      }),
    /Untrusted proposedRevisionDraft\.targetUrl/
  );

  const importedV54 = await runStore.importRun({
    schema: 'zebra-egm-harness-run/v1',
    runId: 'legacy-v54-run',
    goal: 'Legacy v0.54.0 run without autoScoutTechDocs',
    status: 'RUNNING',
    stages: { PLANNER: { name: 'PLANNER', status: 'COMPLETED' } },
    caseLedger: [],
    events: [],
  });
  assert.equal(importedV54.run.autoScoutTechDocs, false);
  assert.equal(importedV54.run.status, 'PAUSED');
  assert.equal(importedV54.run.stages.TECHDOCS_SCOUT.status, 'SKIPPED');

  officialStore.close();
  forumStore.close();
  auditStore.close();
  runStore.close();
});

