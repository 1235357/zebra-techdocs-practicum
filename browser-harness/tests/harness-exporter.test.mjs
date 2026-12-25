import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CLIENT_CSV_COLUMNS,
  excelColName,
  sanitizeExcelCellString,
  buildHarnessMarkdownReport,
  buildHarnessCsv,
  buildHarnessXlsx,
} from '../extension/harness-exporter.mjs';
import { openOfficialDocumentStore } from '../extension/official-document-store.mjs';
import { openForumAuthorStore } from '../extension/forum-author-store.mjs';
import { openVersionAuditStore } from '../extension/version-audit-store.mjs';
import {
  openHarnessRunStore,
  exportWorkspaceBundle,
  importWorkspaceBundle,
} from '../extension/harness-run-store.mjs';
import { createMemoryIndexedDB, createMinimalDomDocument } from './test-helpers.mjs';

const SAMPLE_RUN = {
  schema: 'zebra-egm-harness-run/v1',
  runId: '11111111-2222-3333-4444-555555555555',
  goal: 'Verify CSV, Markdown, and 3-sheet OOXML export integrity',
  skillCatalogVersion: '2.0.0',
  skillCatalogSha256: 'f'.repeat(64),
  providerSnapshot: {
    presetId: 'campus_c3dgx0',
    baseUrl: 'http://c3dgx0.cs.northwestern.edu:8000/v1',
    model: 'nvidia/Qwen3.8-Flash-Next-FP4-Local',
    isExternalCloud: false,
  },
  status: 'COMPLETED_PENDING_HUMAN_REVIEW',
  llmLedger: [{ status: 'COMPLETED', usage: { totalTokens: 1420 } }],
  writerReport: {
    executiveSummary: 'Executive summary text.',
  },
  humanReviews: [],
  events: [],
  caseLedger: [
    {
      id: 'F-abc123',
      title: 'Debugging EB 1.4 with GS1 _x001d_ separator',
      forum_url: 'https://developer.zebra.com/thread/32127',
      edition: '=SUM(1,2) Reported enterprise browser 1.4',
      reportedProduct: 'enterprise browser',
      reportedVersion: '1.4',
      questionSha256: 'q1',
      hasExactEditionEvidence: true,
      humanFindApply: 'FRAGMENTED_MULTI_PAGE',
      answerability: 'PARTIAL',
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
      primaryTheme: 'TASK_PATH_FINDABILITY',
      cautiousAnswer: 'Use Weinre in EB 1.4; GS1 group separator _x001d_ is preserved.',
      missingContext: 'Android build.',
      gateReason: 'Analyst and Goldfish converged.',
      writerGuidance: 'Clarify DebugButtonsEnabled scope.',
      evidence: [
        {
          id: 'E1',
          url: 'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#weinre',
          sourceScope: 'EXACT_EDITION_CANDIDATE',
          sourceEdition: '1.4',
          product: 'enterprise-browser',
          sectionHeading: 'Debugging with Weinre',
          sourceDigest: 'd'.repeat(64),
          facts: 'Enterprise Browser 1.4 supports Weinre inspector and _x001d_ separator.',
          excerptLocator: { sectionIndex: 1, blockIndex: 0, docBlockIndex: 2, start: 0, end: 71 },
        },
      ],
      verifiedClaims: [
        {
          id: 'C1',
          text: 'Enterprise Browser 1.4 supports Weinre inspector.',
          citations: [
            {
              evidenceId: 'E1',
              valid: true,
              url: 'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#weinre',
              sourceDigest: 'd'.repeat(64),
              factsRawStart: 0,
              factsRawEnd: 49,
              quote: 'Enterprise Browser 1.4 supports Weinre inspector',
            },
          ],
        },
      ],
      proposedRevisionDraft: {
        targetUrl: 'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#weinre',
        sectionHeading: 'Debugging with Weinre',
        originalExcerpt: 'Enterprise Browser 1.4 supports Weinre inspector',
        proposedWording: '[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION] Add note.',
        engineeringVerificationQuestion: 'Confirm WebView flag?',
      },
    },
  ],
};

test('excelColName supports >26 columns and sanitizeExcelCellString handles formulas, _x001d_ hex, and >32K strings (HC-09)', () => {
  assert.equal(excelColName(0), 'A');
  assert.equal(excelColName(11), 'L');
  assert.equal(excelColName(25), 'Z');
  assert.equal(excelColName(26), 'AA');
  assert.equal(excelColName(27), 'AB');

  const sanitized = sanitizeExcelCellString('=CMD() with _x001d_ GS1');
  assert.ok(sanitized.startsWith("'=CMD()"));
  assert.ok(sanitized.includes('_x005F_x001d_'));

  const huge = sanitizeExcelCellString('X'.repeat(40000));
  assert.ok(huge.length <= 32767);
  assert.match(huge, /TRUNCATED FOR EXCEL 32K CELL LIMIT/);
});

test('Markdown, 14-column UTF-8 BOM CSV, and 3-sheet OOXML .xlsx export cleanly with #anchor hyperlinks and zero empty <hyperlinks> (HC-09)', () => {
  const md = buildHarnessMarkdownReport(SAMPLE_RUN);
  assert.match(md, /Executive Documentation & Replies Brief/);
  assert.match(md, /Client Usage Cost & Maintenance Cost Guide/);
  assert.match(md, /\$0 \/ month/);
  assert.equal(/\bOutcome [AB]\b|\bSPR\b|\bL1\b/.test(md), false, 'Markdown must emit zero Outcome A/B, SPR, or L1 jargon');

  const csv = buildHarnessCsv(SAMPLE_RUN);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.equal(CLIENT_CSV_COLUMNS.length, 14);
  assert.deepEqual(CLIENT_CSV_COLUMNS, [
    'Question Title',
    'Product & Version',
    'Outcome',
    'Recurring Pattern?',
    'Plain-English Cause',
    'Suggested Doc Edit',
    'Before Excerpt',
    'Ready Forum Reply',
    'Question for Engineering',
    'Official TechDocs Link',
    'Forum Post Link',
    'Review Status',
    'Live Status',
    'Edit Tier',
  ]);
  assert.equal(/\bOutcome [AB]\b|\bSPR\b|\bL1\b/.test(csv), false, 'CSV must emit zero Outcome A/B, SPR, or L1 jargon');
  assert.match(csv, /'=SUM\(1,2\)/);

  const xlsx = buildHarnessXlsx(SAMPLE_RUN);
  assert.ok(xlsx.bytes instanceof Uint8Array);
  assert.equal(xlsx.bytes[0], 0x50); // 'P'
  assert.equal(xlsx.bytes[1], 0x4b); // 'K'
  assert.deepEqual(xlsx.sheetNames, [
    'Executive_and_Patterns',
    'Case_Review_Matrix',
    'Evidence_and_Audit',
  ]);

  const rawZipText = new TextDecoder('utf-8', { fatal: false }).decode(xlsx.bytes);
  // Sheet 1 has 0 links -> must NOT contain <hyperlinks>
  const sheet1Part = rawZipText.split('xl/worksheets/sheet1.xml')[1].split('xl/worksheets/sheet2.xml')[0];
  assert.ok(!sheet1Part.includes('<hyperlinks>'), 'Empty <hyperlinks> omitted on sheet1');
  // Sheet 2 has 14-col autoFilter A1:N2 and #weinre external hyperlink on Col J (J2)
  assert.ok(rawZipText.includes('autoFilter ref="A1:N2"'));
  assert.ok(rawZipText.includes('hyperlink ref="J2"'));
  assert.ok(rawZipText.includes('https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#weinre'));
  assert.ok(rawZipText.includes('Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"'));

  // Empty run with 0 links on all sheets also produces valid XLSX with zero <hyperlinks> tags
  const emptyXlsx = buildHarnessXlsx({ ...SAMPLE_RUN, caseLedger: [] });
  const emptyText = new TextDecoder().decode(emptyXlsx.bytes);
  assert.ok(!emptyText.includes('<hyperlinks>'));
});

test('Workspace Backup & Restore round-trips Official Docs, Forum Posts, Version Audits, and Runs with SHA-256 verification', async () => {
  const idb1 = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();

  const off1 = await openOfficialDocumentStore(idb1);
  const frm1 = await openForumAuthorStore(idb1);
  const aud1 = await openVersionAuditStore(idb1);
  const run1 = await openHarnessRunStore(idb1);

  const htmlDoc = `<html><head><title>EHS 2.8</title></head><body><h1>Enterprise Home Screen 2.8</h1><p>LinkRemoval configuration text.</p></body></html>`;
  const htmlForum = `<article class="node node--type-forum forum-topic-page"><header class="forum-topic__header"><h1 class="forum-topic__title">EHS 2.8 Link</h1></header><main class="forum-topic__content"><div class="forum-topic__body"><p>Testing EHS 2.8.</p></div></main></article>`;

  await aud1.append(htmlDoc, 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', doc);
  await off1.append(htmlDoc, 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', doc);
  await frm1.append(htmlForum, 'https://developer.zebra.com/thread/32937', doc);
  await run1.importRun(SAMPLE_RUN);

  const bundle = await exportWorkspaceBundle({
    officialStore: off1,
    forumStore: frm1,
    auditStore: aud1,
    runStore: run1,
  });
  assert.equal(bundle.counts.officialReceipts, 1);
  assert.equal(bundle.counts.forumReceipts, 1);
  assert.equal(bundle.counts.versionAuditReceipts, 1);
  assert.equal(bundle.counts.harnessRuns, 1);

  off1.close();
  frm1.close();
  aud1.close();
  run1.close();

  // Restore into brand-new IndexedDB instance
  const idb2 = createMemoryIndexedDB();
  const off2 = await openOfficialDocumentStore(idb2);
  const frm2 = await openForumAuthorStore(idb2);
  const aud2 = await openVersionAuditStore(idb2);
  const run2 = await openHarnessRunStore(idb2);

  // Tampered bundle must fail SHA-256 verification
  await assert.rejects(() =>
    importWorkspaceBundle(
      { ...bundle, payloadSha256: '0'.repeat(64) },
      { officialStore: off2, forumStore: frm2, auditStore: aud2, runStore: run2 }
    )
  );

  const imported = await importWorkspaceBundle(bundle, {
    officialStore: off2,
    forumStore: frm2,
    auditStore: aud2,
    runStore: run2,
  });
  assert.deepEqual(imported.imported, {
    officialReceipts: 1,
    forumReceipts: 1,
    versionAuditReceipts: 1,
    harnessRuns: 1,
  });

  const restoredRuns = await run2.listRuns();
  assert.equal(restoredRuns[0].provenance, 'IMPORTED_BUNDLE_UNAUTHENTICATED');

  off2.close();
  frm2.close();
  aud2.close();
  run2.close();
});
