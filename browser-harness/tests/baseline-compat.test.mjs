import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SOURCE_RECEIPT_LIMIT,
  sourceCapacity,
  capacityText,
  readBrowserCapacity,
  browserCapacityText,
} from '../extension/workspace-capacity.mjs';
import {
  normalizeForumUrl,
  extractForumAuthorOnly,
  fetchPublicForumHtml,
} from '../extension/forum-author-intake.mjs';
import { interpretReportedVersions } from '../extension/reported-version-timeline.mjs';
import { routeAuthorCases } from '../extension/forum-case-route.mjs';
import { selectIntentSections, splitSections } from '../extension/intent-section-selection.mjs';
import {
  officialLocator,
  captureOfficialDocument,
  EDITION_MARKER_MISSING_ERROR,
  admitOrQuarantineOfficialHtml,
} from '../extension/official-document-intake.mjs';
import { openOfficialDocumentStore } from '../extension/official-document-store.mjs';
import { openVersionAuditStore } from '../extension/version-audit-store.mjs';
import { auditVersionLabelHtml } from '../extension/version-label-audit.mjs';
import { adjudicateClaimLedger } from '../extension/claim-evidence-gate.mjs';
import { reviewClaimScope } from '../extension/claim-scope-skills.mjs';
import { createMemoryIndexedDB, createMinimalDomDocument } from './test-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');

test('manifest.json v0.66.0 adheres to strict MV3 CSP, required CWS icons, i18n naming, popup launcher, options_ui/commands, zero inline style/innerHTML, and portless optional_host_permissions', async () => {
  const raw = await fs.readFile(path.join(extDir, 'manifest.json'), 'utf8');
  const manifest = JSON.parse(raw);
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.default_locale, 'en');
  assert.equal(manifest.name, '__MSG_extensionName__');
  assert.equal(manifest.short_name, 'TechDocs Helper');
  assert.equal(manifest.version, '0.66.0');
  assert.equal(manifest.description, '__MSG_extensionDescription__');
  assert.equal(manifest.action?.default_popup, 'popup.html');
  assert.equal(manifest.action?.default_title, '__MSG_actionTitle__');
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'storage', 'sidePanel', 'alarms']);
  assert.deepEqual(manifest.options_ui, { page: 'harness.html', open_in_tab: true });
  assert.deepEqual(manifest.commands?._execute_action?.suggested_key, {
    default: 'Alt+Shift+Y',
    mac: 'Alt+Shift+Y',
  });
  assert.equal(manifest.commands?._execute_action?.description, '__MSG_actionTitle__');
  assert.deepEqual(manifest.commands?.['open-studio-tab']?.suggested_key, {
    default: 'Alt+Shift+H',
    mac: 'Alt+Shift+H',
  });
  assert.equal(
    manifest.commands?.['open-studio-tab']?.description,
    '__MSG_openStudioTabDescription__'
  );
  assert.ok(!manifest.host_permissions, 'Zero install-time host_permissions');
  for (const sz of ['16', '32', '48', '128']) {
    assert.ok(manifest.icons?.[sz], `Missing icon size ${sz} in manifest.json`);
    await fs.access(path.join(extDir, manifest.icons[sz]));
  }

  for (const pat of manifest.optional_host_permissions) {
    assert.match(
      pat,
      /^https?:\/\/(?:\*\.)?[a-z0-9.-]+\/\*$/,
      `optional_host_permissions pattern must be portless and end with /*: ${pat}`
    );
  }
  const csp = manifest.content_security_policy.extension_pages;
  assert.match(csp, /font-src 'self'/);
  assert.match(csp, /http:\/\/c3dgx0\.cs\.northwestern\.edu:8000/);
  assert.match(csp, /https:\/\/192\.168\.51\.18:19443/);
  assert.match(csp, /http:\/\/127\.0\.0\.1:\*/);
  assert.match(csp, /https:\/\/\*\.northwestern\.edu:\*/);

  const harnessHtml = await fs.readFile(path.join(extDir, 'harness.html'), 'utf8');
  const popupHtml = await fs.readFile(path.join(extDir, 'popup.html'), 'utf8');
  const popupCss = await fs.readFile(path.join(extDir, 'popup.css'), 'utf8');
  const popupJs = await fs.readFile(path.join(extDir, 'popup.js'), 'utf8');
  const wordDiffJs = await fs.readFile(path.join(extDir, 'word-diff.mjs'), 'utf8');
  const archiveDetectJs = await fs.readFile(path.join(extDir, 'archive-detect.mjs'), 'utf8');
  const consoleUiJs = await fs.readFile(path.join(extDir, 'console-ui.mjs'), 'utf8');
  const studioArtJs = await fs.readFile(path.join(extDir, 'studio-art.mjs'), 'utf8');
  assert.ok(!/\sstyle\s*=/i.test(harnessHtml), 'harness.html must not contain inline style attributes');
  assert.ok(!/\sstyle\s*=/i.test(popupHtml), 'popup.html must not contain inline style attributes');
  assert.ok(!/url\(\s*['"]?https?:/i.test(popupCss), 'popup.css must not load remote URLs');
  for (const [fname, src] of [
    ['console-ui.mjs', consoleUiJs],
    ['studio-art.mjs', studioArtJs],
    ['popup.js', popupJs],
    ['word-diff.mjs', wordDiffJs],
    ['archive-detect.mjs', archiveDetectJs],
  ]) {
    assert.ok(!/\.innerHTML\b/.test(src), `${fname} must not use innerHTML`);
    assert.ok(!/setAttribute\(\s*['"]style['"]/i.test(src), `${fname} must not set inline style attributes`);
  }

  // Extend hygiene & FORBIDDEN_DEV_TOKENS scan to all extension/swarm/* files
  const swarmDir = path.join(extDir, 'swarm');
  const swarmEntries = (await fs.readdir(swarmDir)).sort();
  assert.equal(swarmEntries.length, 7, `Expected 7 files in extension/swarm/, got ${swarmEntries.length}`);
  const bannedSwarmTokens = [
    '192.168.',
    'c3dgx0',
    '127.0.0.1',
    'localhost',
    'northwestern.edu',
    'classic-harness.html',
  ];
  for (const name of swarmEntries) {
    const src = await fs.readFile(path.join(swarmDir, name), 'utf8');
    const codeNoComments = name.endsWith('.css')
      ? src.replace(/\/\*[\s\S]*?\*\//g, '')
      : src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!/\.innerHTML\b/.test(codeNoComments), `swarm/${name} must not use innerHTML`);
    assert.ok(!/setAttribute\(\s*['"]style['"]/i.test(codeNoComments), `swarm/${name} must not set inline style attributes`);
    assert.ok(!/\sstyle\s*=\s*['"]/i.test(codeNoComments), `swarm/${name} must not contain inline style="" attributes`);
    for (const tok of bannedSwarmTokens) {
      assert.equal(src.includes(tok), false, `Forbidden dev token "${tok}" leaked in swarm/${name}`);
    }
  }
});

test('classic-harness.html preserves legacy 0.53 workspace and background.js authorizes both consoles', async () => {
  const classicHtml = await fs.readFile(path.join(extDir, 'classic-harness.html'), 'utf8');
  assert.match(classicHtml, /campus-review-ui\.mjs/);
  const bg = await fs.readFile(path.join(extDir, 'background.js'), 'utf8');
  assert.match(bg, /\/harness\.html/);
  assert.match(bg, /\/classic-harness\.html/);
  assert.ok(!bg.includes('openForumAuthorStore'), 'background.js service worker must not call DOM-dependent stores');
});

test('workspace-capacity preserves exact 60-receipt default contract', () => {
  assert.equal(SOURCE_RECEIPT_LIMIT, 60);
  assert.deepEqual(sourceCapacity([]), {
    count: 0,
    limit: 60,
    remaining: 60,
    serializedBytes: 2,
    atLimit: false,
  });
  const full = Array.from({ length: 60 }, (_, i) => ({ i }));
  assert.match(capacityText(full), /60\/60 receipts.*limit reached/);
});

test('baseline forum routing, version timeline, and intent section selection remain 100% compatible', async () => {
  const doc = createMinimalDomDocument();
  assert.equal(
    normalizeForumUrl('https://developer.zebra.com/thread/32127/'),
    'https://developer.zebra.com/thread/32127'
  );
  assert.equal(
    normalizeForumUrl('https://developer.zebra.com/forum/25581'),
    'https://developer.zebra.com/forum/25581'
  );
  assert.throws(() => normalizeForumUrl('https://developer.zebra.com/forum/25581?page=2'));

  const ms = [
    { product: 'datawedge', version: '11.4.122' },
    { product: 'datawedge', version: '7.6' },
  ];
  const tl = interpretReportedVersions({
    versionMentions: ms,
    authorQuestion:
      "I'm testing a Zebra Android 11, DataWedge 11.4.122.\nTwo years ago I used DataWedge 7.6 and at that time it worked.",
  });
  assert.equal(tl.state, 'EXPLICIT_CURRENT_AND_HISTORICAL_REPORTED_VERSIONS');
  assert.equal(tl.current.version, '11.4.122');

  const d = {
    digest: 'd',
    blocks: [
      { tag: 'H2', text: 'Install EMDK Plug-ins', anchor: 'install' },
      { tag: 'P', text: 'Generic introductory material '.repeat(80) },
      { tag: 'PRE', text: 'dependencies { compileOnly "com.symbol:emdk:7.6" }' },
    ],
  };
  const sel = selectIntentSections([d], 'Gradle compile dependency jar');
  assert.match(sel.sections[0].excerpt.text, /compileOnly/);
  assert.equal(sel.sections[0].excerpt.blockIndex, 1);
  assert.equal(sel.sections[0].excerpt.docBlockIndex, 2);

  const secs = splitSections(d);
  assert.equal(secs.length, 1);
  assert.deepEqual(secs[0].blockIndices, [1, 2]);

  const html = `<html><head><title>EHS 2.8 Settings</title></head><body><h1>Enterprise Home Screen 2.8</h1><h2 id="linkremoval">Link Removal</h2><p>Remove default web links in EnterpriseHomeScreen.xml.</p></body></html>`;
  const audit = auditVersionLabelHtml(html, 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', doc);
  assert.equal(audit.state, 'PATH_CONTENT_VERSION_AGREE');
  const captured = captureOfficialDocument(html, 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', doc);
  assert.equal(captured.product, 'ehs');
  assert.equal(captured.edition, '2.8');

  const xam9Html = `<html><body><header><button class="dropdown-toggle">EMDK For MAUI/Xamarin 9.0</button><ul class="dropdown-menu"><li>8.0</li></ul></header><h1>About EMDK</h1><h2>Version History</h2><h4>New in EMDK for Xamarin 6.0</h4></body></html>`;
  assert.equal(
    auditVersionLabelHtml(xam9Html, 'https://techdocs.zebra.com/emdk-for-xamarin/9-0/guide/about/', doc).state,
    'PATH_CONTENT_VERSION_AGREE'
  );
  const sn54Html = `<html><body><header><button class="dropdown-toggle">StageNow 5.4</button><ul class="dropdown-menu"><li>5.14</li></ul></header><h1>File Manager</h1></body></html>`;
  assert.equal(
    auditVersionLabelHtml(sn54Html, 'https://techdocs.zebra.com/stagenow/5-4/csp/file/', doc).state,
    'PATH_CONTENT_VERSION_AGREE'
  );
  const emdk31Html = `<html><body><header><div>EMDK For Android 2.3</div></header><h1>Setup</h1></body></html>`;
  assert.equal(
    auditVersionLabelHtml(emdk31Html, 'https://techdocs.zebra.com/emdk-for-android/3-1/guide/setup/', doc).state,
    'PATH_CONTENT_VERSION_MISMATCH'
  );

  const gate = adjudicateClaimLedger(
    { evidence: [{ id: 'E1', facts: 'ViewportEnabled in config.xml controls viewport.' }] },
    [{ id: 'C1', claim: 'ViewportEnabled controls viewport.', verdict: 'SUPPORTED', citations: [{ evidenceId: 'E1', quote: 'ViewportEnabled in config.xml' }] }]
  );
  assert.equal(gate.status, 'CLAIM_QUOTES_VALID_NOT_SEMANTIC_APPROVAL');
  assert.ok(reviewClaimScope('You must configure X because Y').some(f => f.code === 'NECESSITY_OR_CAUSALITY'));

  const cap = await readBrowserCapacity(null, null);
  assert.match(browserCapacityText(cap), /not available/);
  assert.equal(officialLocator('https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig').edition, '15.0');

  let called = 0;
  await fetchPublicForumHtml('https://developer.zebra.com/thread/1', {
    fetchFn: async (_u, opts) => {
      called++;
      assert.equal(opts.credentials, 'omit');
      return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
    },
  });
  assert.equal(called, 1);

  const route = routeAuthorCases(
    [{ digest: 'a', sourceUrl: 'https://developer.zebra.com/thread/1', title: 'T', authorQuestion: 'GET_CONFIG?', versionMentions: [{ product: 'datawedge', version: '15.0' }] }],
    [{ digest: 'e', evidence: { edition: '15.0', operation: 'GET_CONFIG', url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/' } }]
  );
  assert.equal(route[0].state, 'SOURCE_CANDIDATES_REQUIRE_APPLICABILITY_REVIEW');
});

test('admitOrQuarantineOfficialHtml enforces unified quarantine across 4 canonical TechDocs URLs and multi-digest conflicts (AC-04)', async () => {
  assert.equal(EDITION_MARKER_MISSING_ERROR, 'Exact edition marker not found in page content');
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const auditStore = await openVersionAuditStore(idb, { limit: 250 });
  const officialStore = await openOfficialDocumentStore(idb, { limit: 250 });

  try {
    // 1. ehs/2-8/guide/settings/ -> admitted (body edition marker agrees)
    const ehs28Html =
      '<html><head><title>EHS 2.8 Settings</title></head><body><h1>Enterprise Home Screen 2.8</h1><h2 id="linkremoval">Link Removal</h2><p>Remove default web links in enterprisehomescreen.xml.</p></body></html>';
    const r1 = await admitOrQuarantineOfficialHtml({
      html: ehs28Html,
      url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/',
      doc,
      auditStore,
      officialStore,
    });
    assert.equal(r1.admitted, true);
    assert.equal(r1.state, 'PATH_CONTENT_VERSION_AGREE');
    assert.ok(r1.receipt && r1.receipt.edition === '2.8');

    // 2. stagenow/5-4/csp/file/ -> header-only edition label, body lacks exact marker -> BODY_EDITION_MARKER_MISSING
    const sn54HeaderOnlyHtml =
      '<html><head><title>File Manager - StageNow 5.4</title></head><body><header><button class="dropdown-toggle">StageNow 5.4</button><ul class="dropdown-menu"><li>5.14</li></ul></header><h1>File Manager</h1><p>Transfers files onto the device.</p></body></html>';
    const r2 = await admitOrQuarantineOfficialHtml({
      html: sn54HeaderOnlyHtml,
      url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
      doc,
      auditStore,
      officialStore,
    });
    assert.equal(r2.admitted, false);
    assert.equal(r2.state, 'BODY_EDITION_MARKER_MISSING');
    assert.equal(r2.receipt, null);

    // 3. emdk-for-xamarin/8-0/guide/about/ -> multiple conflicting visible edition labels -> MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED
    const xam80MultiHtml =
      '<html><head><title>About EMDK for Xamarin 8.0</title></head><body><h1>EMDK for Xamarin 8.0</h1><p>EMDK for Xamarin 7.0</p><p>Overview of EMDK for Xamarin.</p></body></html>';
    const r3 = await admitOrQuarantineOfficialHtml({
      html: xam80MultiHtml,
      url: 'https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/',
      doc,
      auditStore,
      officialStore,
    });
    assert.equal(r3.admitted, false);
    assert.equal(r3.state, 'MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED');
    assert.equal(r3.receipt, null);

    // 4. ehs/8-0/guide/about/ -> multiple conflicting visible edition labels -> MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED
    const ehs80MultiHtml =
      '<html><head><title>About EHS 8.0</title></head><body><h1>Enterprise Home Screen 8.0</h1><p>Enterprise Home Screen 7.0</p><p>Overview of Enterprise Home Screen.</p></body></html>';
    const r4 = await admitOrQuarantineOfficialHtml({
      html: ehs80MultiHtml,
      url: 'https://techdocs.zebra.com/ehs/8-0/guide/about/',
      doc,
      auditStore,
      officialStore,
    });
    assert.equal(r4.admitted, false);
    assert.equal(r4.state, 'MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED');
    assert.equal(r4.receipt, null);

    // Exact workspace tally across the 4 canonical URLs: 1 admitted, 3 quarantined
    const audSnap = await auditStore.read();
    const offSnap = await officialStore.read();
    const conflictUrls = new Set([
      ...(audSnap.conflicts || []).map((c) => c.url),
      ...(offSnap.conflicts || []).map((c) => c.url),
    ]);
    const agreedAuditUrls = new Set(
      (audSnap.ready || [])
        .filter((r) => r.state === 'PATH_CONTENT_VERSION_AGREE' && !conflictUrls.has(r.url))
        .map((r) => r.url)
    );
    const validDocs = (offSnap.ready || []).filter(
      (d) => agreedAuditUrls.has(d.url) && !conflictUrls.has(d.url)
    );
    const validDocUrls = new Set(validDocs.map((d) => d.url));
    const allEvaluatedUrls = new Set([
      ...(audSnap.rows || []).map((r) => r.url),
      ...(offSnap.rows || []).map((r) => r.url),
      ...conflictUrls,
    ]);
    let quarantinedCount = 0;
    for (const u of allEvaluatedUrls) {
      if (!validDocUrls.has(u)) quarantinedCount += 1;
    }
    assert.equal(validDocs.length, 1);
    assert.equal(quarantinedCount, 3);

    // 5. Mutating a previously admitted URL produces CHANGED_SOURCE_REVIEW_REQUIRED conflict quarantine
    const mutatedEhs28Html =
      '<html><head><title>EHS 2.8 Settings</title></head><body><h1>Enterprise Home Screen 2.8</h1><h2 id="linkremoval">Link Removal</h2><p>Upstream page text changed silently.</p></body></html>';
    const r5 = await admitOrQuarantineOfficialHtml({
      html: mutatedEhs28Html,
      url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/',
      doc,
      auditStore,
      officialStore,
    });
    assert.equal(r5.admitted, false);
    assert.equal(r5.state, 'CHANGED_SOURCE_REVIEW_REQUIRED');
    assert.equal(r5.receipt, null);
  } finally {
    auditStore.close();
    officialStore.close();
  }
});
