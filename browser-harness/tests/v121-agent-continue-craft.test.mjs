import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildSanitizedDiagnosticsSnapshot,
  classifyLocalSwarmSteeringQuery,
} from '../extension/console-ui.mjs';
import { buildKnowledgeUniverseGraph } from '../extension/universe-model.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');

test('Agent Continue craft: secret-free diagnostics snapshot uses strict allowlist (zero keys/prompts)', () => {
  const snap = buildSanitizedDiagnosticsSnapshot({
    version: '1.2.0',
    siteAccessGranted: true,
    providerMode: 'google_gemini',
    storageUsedBytes: 42190,
    storageQuotaBytes: 10_000_000,
    officialDocsCount: 12,
    forumPostsCount: 18,
    savedRunsCount: 3,
    activeSwarmStatus: 'completed',
    activeSwarmMessages: 9,
    // Injected forbidden fields must NEVER survive allowlist serialization
    apiKey: 'sk-secret-must-not-leak',
    prompt: 'private prompt text',
  });
  const serialized = JSON.stringify(snap);
  assert.equal(snap.schema, 'zebra-techdocs-diagnostics-v1');
  assert.equal(snap.secretsIncluded, false);
  assert.equal(snap.linterRuleCount, 10);
  assert.equal(snap.siteAccessGranted, true);
  assert.equal(snap.providerMode, 'google_gemini');
  assert.equal(snap.storage.officialGuidesStored, 12);
  assert.equal(serialized.includes('sk-secret'), false);
  assert.equal(serialized.includes('private prompt'), false);
});

test('Agent Continue craft: zero-key local Swarm steering classifier routes inline HTML, URLs, vocabulary, broadcast, mxJSON, and clarifying follow-ups', () => {
  assert.equal(classifyLocalSwarmSteeringQuery('<script><<<<<<< HEAD\nvar mxJSON = {};</script>').kind, 'LINT_INLINE');
  assert.equal(classifyLocalSwarmSteeringQuery('https://techdocs.zebra.com/stagenow/5-16/csp/file/').kind, 'LINT_URL');
  assert.equal(classifyLocalSwarmSteeringQuery('@linter check Android 14 sendBroadcast vs sendOrderedBroadcast').kind, 'TOPIC_BROADCAST');
  assert.equal(classifyLocalSwarmSteeringQuery('@patterns how to remap scan key or read device serial / IMEI').kind, 'TOPIC_VOCAB');
  assert.equal(classifyLocalSwarmSteeringQuery('Where are the 103 inline mxJSON crashes?').kind, 'TOPIC_MXJSON');
  assert.equal(classifyLocalSwarmSteeringQuery('Summarize the 6 root patterns').kind, 'TOPIC_PATTERNS');
  const genNoVer = classifyLocalSwarmSteeringQuery('How do I configure DataWedge profile?');
  assert.equal(genNoVer.kind, 'TOPIC_GENERAL');
  assert.equal(genNoVer.hasVersion, false);
  const genWithVer = classifyLocalSwarmSteeringQuery('DataWedge 15 on TC52 Android 14');
  assert.equal(genWithVer.kind, 'TOPIC_GENERAL');
  assert.equal(genWithVer.hasVersion, true);
});

test('Agent Continue craft: popup.html & popup.js support 1-click gesture permission, inline sample check, and Instant Local Swarm launcher', async () => {
  const [popupHtml, popupJs, harnessHtml] = await Promise.all([
    fs.readFile(path.join(extDir, 'popup.html'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.js'), 'utf8'),
    fs.readFile(path.join(extDir, 'harness.html'), 'utf8'),
  ]);
  assert.ok(popupHtml.includes('id="btn-popup-sample-lint"'));
  assert.ok(popupHtml.includes('id="btn-popup-run-local-swarm"'));
  assert.ok(popupJs.includes('chrome.permissions.request'));
  assert.ok(popupJs.includes('V120_ZERO_KEY_SAMPLES'));
  assert.ok(popupJs.includes('runLocalSwarm=1'));
  assert.ok(harnessHtml.includes('id="settings-readiness-strip"'));
  assert.ok(harnessHtml.includes('id="btn-settings-grant-access"'));
  assert.ok(harnessHtml.includes('id="settings-storage-meter"'));
  assert.ok(harnessHtml.includes('id="btn-export-diagnostics"'));
  assert.ok(harnessHtml.includes('id="btn-clear-local-data"'));
  assert.ok(harnessHtml.includes('data-theme-choice="terracotta"'));
});

test('Knowledge Map short label preserves NuGet without CamelCase space split', () => {
  const graph = buildKnowledgeUniverseGraph({
    runId: 'test-nuget',
    status: 'COMPLETED',
    caseLedger: [
      {
        id: 'F-6625afe56a9d',
        title: 'Nuget package for MAUI EMDK 9.0 not available',
        product: 'emdk-for-xamarin',
        edition: '9.0',
        disposition: 'REVIEW_CANDIDATE',
      },
    ],
  });
  const node = graph.nodes.find((n) => n.id === 'case:F-6625afe56a9d');
  assert.ok(node, 'Expected EMDK .NET 9 NuGet node');
  assert.equal(node.shortLabel, 'EMDK .NET 9 · NuGet');
  assert.equal(node.shortLabel.includes('Nu Get'), false);
});
