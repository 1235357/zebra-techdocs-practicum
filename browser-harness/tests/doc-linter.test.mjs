import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LINT_SAMPLE_GUIDES,
  extractLintInputFromHtml,
  formatLintReportMarkdown,
  lintOfficialGuideText,
} from '../extension/doc-linter.mjs';
import {
  BANNED_CHROME_ABBREVIATIONS,
  BANNED_VISIBLE_ACRONYMS,
  BANNED_VISIBLE_JARGON,
} from '../extension/universe-model.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const siblingArchive = path.resolve(repoRoot, '../zebra-public-site-archive');

const FORBIDDEN_DEV_TOKENS = [
  'localhost',
  '127.0.0.1',
  '192.168.',
  'c3dgx0',
  'northwestern.edu',
  'classic-harness.html',
];

function assertZeroBannedJargon(text, label) {
  // Never scan URL paths (such as /stagenow/5-4/csp/file/) as visible prose acronyms.
  const input = String(text || '').replace(/https?:\/\/\S+/gi, ' ');
  const lower = input.toLowerCase();
  for (const phrase of BANNED_VISIBLE_JARGON) {
    assert.ok(!lower.includes(phrase.toLowerCase()), `${label} leaked banned jargon "${phrase}"`);
  }
  for (const acr of BANNED_VISIBLE_ACRONYMS) {
    const escaped = acr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    assert.ok(!re.test(input), `${label} leaked banned acronym "${acr}"`);
  }
  for (const abbr of BANNED_CHROME_ABBREVIATIONS) {
    const re = new RegExp(`\\b${abbr}\\b`);
    assert.ok(!re.test(input), `${label} leaked banned abbreviation "${abbr}"`);
  }
}

test('doc-linter.mjs raw source has zero dev tokens, zero innerHTML, zero ASCII ->, and pure LF', async () => {
  const raw = await fs.readFile(path.resolve(__dirname, '../extension/doc-linter.mjs'), 'utf8');
  assert.ok(!raw.includes('\r'), 'doc-linter.mjs must use LF only (0 CR)');
  assert.ok(!/\.innerHTML\b/.test(raw), 'doc-linter.mjs must not use innerHTML');
  const withoutHtmlCommentRe = raw.replaceAll('/<!--[\\s\\S]*?-->/g', '');
  assert.ok(!withoutHtmlCommentRe.includes('->'), 'doc-linter.mjs must not contain ASCII "->" outside the HTML comment regex');
  assert.ok(raw.includes('/<!--[\\s\\S]*?-->/g'), 'doc-linter.mjs must use clean literal HTML comment regex');
  assert.ok(!raw.includes('\\x2d'), 'doc-linter.mjs must not use opaque \\x2d escape');
  const lower = raw.toLowerCase();
  for (const tok of FORBIDDEN_DEV_TOKENS) {
    assert.ok(!lower.includes(tok), `doc-linter.mjs leaked forbidden token "${tok}"`);
  }
});

test('all 4 deterministic rules catch exact real-world and synthetic Zebra guide issues', () => {
  // 1. symbol-name-mismatch
  const symRes = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/',
    title: 'Get Config - Zebra Technologies TechDocs',
    bodyText: 'Return Values EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"',
    codeSnippets: ['intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")'],
  });
  assert.equal(symRes.status, 'NEEDS_REVIEW');
  assert.equal(symRes.checksRun, 10);
  assert.equal(symRes.counts.high, 1);
  assert.equal(symRes.findings[0].ruleId, 'symbol-name-mismatch');

  // 2. edition-banner-mismatch (ignoring patch suffix)
  const edMismatch = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/enterprise-browser/3-1/guide/featuredemo/',
    title: 'Feature Demo · Enterprise Browser 3.3.1',
    bannerEdition: 'Enterprise Browser 3.3.1',
    bodyText: 'Overview of barcode scanning.',
  });
  assert.equal(edMismatch.status, 'NEEDS_REVIEW');
  assert.ok(edMismatch.findings.some((f) => f.ruleId === 'edition-banner-mismatch' && f.severity === 'HIGH'));

  const edMatchWithPatch = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/',
    title: 'Feature Demo · Enterprise Browser 3.3.10',
    bannerEdition: 'Enterprise Browser 3.3.10',
    bodyText: 'Overview of barcode scanning.',
  });
  assert.equal(edMatchWithPatch.status, 'CLEAR');

  // 3. unpinned-latest-link
  const latestRes = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/output/intent/',
    title: 'Intent Output · DataWedge 15.0',
    bodyText: 'See related profile settings.',
    links: [
      'https://techdocs.zebra.com/datawedge/latest/guide/profiles/',
      'https://techdocs.zebra.com/datawedge/latest/guide/profiles/',
      'https://techdocs.zebra.com/datawedge/15-0/guide/api/',
    ],
  });
  assert.equal(latestRes.status, 'NEEDS_REVIEW');
  assert.equal(latestRes.counts.medium, 1, 'Duplicate latest links must deduplicate');
  assert.equal(latestRes.findings[0].ruleId, 'unpinned-latest-link');

  // 4. direction-field-conflict
  const dirRes = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
    title: 'File Manager · StageNow 5.4',
    bodyText:
      'Target URI Used to enter the location (URI) of the file to copy from the device to a remote server. Parm value input rules: String containing the URI of the source file',
  });
  assert.equal(dirRes.status, 'NEEDS_REVIEW');
  assert.ok(dirRes.findings.some((f) => f.ruleId === 'direction-field-conflict' && f.severity === 'HIGH'));

  // Clean guide passes CLEAR
  const cleanRes = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/output/intent/',
    title: 'Intent Output · DataWedge 15.0',
    bannerEdition: 'DataWedge 15.0',
    bodyText: 'Match DataWedge Intent Output action and category values to your manifest.',
    codeSnippets: ['intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")'],
    links: ['https://techdocs.zebra.com/datawedge/15-0/guide/api/'],
  });
  assert.equal(cleanRes.status, 'CLEAR');
  assert.equal(cleanRes.counts.total, 0);
  assert.equal(cleanRes.findings.length, 0);
});

test('extractLintInputFromHtml strips HTML comments, script, and style tags and verifies both real archived HTML guides', async () => {
  // Commented-out GET_CONFIG_RESULT in a clean page must NOT trigger false symbol-name-mismatch
  const commentedHtml = `<!doctype html><html><head><title>Get Config</title><script>var x="com.symbol.datawedge.api.GET_CONFIG_RESULT";</script><style>.x{color:red;}</style></head><body><!-- com.symbol.datawedge.api.GET_CONFIG_RESULT --><pre>intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG");</pre></body></html>`;
  const commentedInput = extractLintInputFromHtml(
    commentedHtml,
    'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/',
    { doc: { createElement: () => ({}) } }
  );
  assert.equal(commentedInput.bodyText.includes('GET_CONFIG_RESULT'), false);
  assert.equal(
    lintOfficialGuideText(commentedInput).status,
    'CLEAR',
    'Commented-out or script symbols must not cause false matches'
  );

  // Real archived StageNow 5.4 File Manager
  const snHtml = await fs.readFile(
    path.join(repoRoot, 'research-platform/frontend/document-reader/stagenow-filemgr54/original.html'),
    'utf8'
  );
  const snInput = extractLintInputFromHtml(snHtml, 'https://techdocs.zebra.com/stagenow/5-4/csp/file/');
  assert.ok(snInput.anchors.includes('target-uri'));
  const snRes = lintOfficialGuideText(snInput);
  assert.ok(snRes.findings.some((f) => f.ruleId === 'direction-field-conflict'));
  assert.ok(!snRes.findings.some((f) => f.ruleId === 'edition-banner-mismatch'));
  assert.ok(!snRes.findings.some((f) => f.ruleId === 'unpinned-latest-link'));

  // Real archived DataWedge 15.0 Get Config (optional external sibling archive when absent on CI runners)
  const dwPath = path.join(siblingArchive, 'Zebra_TechDocs_Backup_2026-10-26/raw/7e8b2b862fb3eec6b614736d.html');
  let dwHtml = null;
  try {
    dwHtml = await fs.readFile(dwPath, 'utf8');
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  if (dwHtml !== null) {
    const dwInput = extractLintInputFromHtml(dwHtml, 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/');
    assert.ok(dwInput.anchors.includes('returnvalues'));
    const dwRes = lintOfficialGuideText(dwInput);
    assert.ok(dwRes.findings.some((f) => f.ruleId === 'symbol-name-mismatch'));
    assert.ok(!dwRes.findings.some((f) => f.ruleId === 'edition-banner-mismatch'));
    assert.ok(!dwRes.findings.some((f) => f.ruleId === 'unpinned-latest-link'));
  }

  // LINT-M1: inline <code> in prose must NOT be stripped out of proseOnly into codeSnippets
  const inlineCodeHtml =
    '<!doctype html><html><head><title>Get Config</title></head><body><p>Return Values: <code>com.symbol.datawedge.api.GET_CONFIG_RESULT</code></p><pre>intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG");</pre></body></html>';
  const inlineInput = extractLintInputFromHtml(
    inlineCodeHtml,
    'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/'
  );
  assert.equal(inlineInput.codeSnippets.length, 1, 'Only <pre>/multiline blocks belong in codeSnippets');
  assert.ok(inlineInput.bodyText.includes('GET_CONFIG_RESULT'));
  assert.equal(lintOfficialGuideText(inlineInput).findings[0]?.ruleId, 'symbol-name-mismatch');

  // LINT-M1 on real archived Enumerate Workflows (optional external sibling archive when absent on CI runners)
  const enumPath = path.join(siblingArchive, 'Zebra_TechDocs_Backup_2026-10-26/raw/82065481162b3b362c7dfb28.html');
  let enumHtml = null;
  try {
    enumHtml = await fs.readFile(enumPath, 'utf8');
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  if (enumHtml !== null) {
    const enumInput = extractLintInputFromHtml(
      enumHtml,
      'https://techdocs.zebra.com/datawedge/15-0/guide/api/enumerateworkflows/'
    );
    assert.ok(enumInput.bodyText.includes('com.symbol.datawedge.api.RESULT_ENUMERATE_WORKFLOWS'));
    assert.ok(
      !enumInput.codeSnippets.includes('com.symbol.datawedge.api.RESULT_ENUMERATE_WORKFLOWS'),
      'Inline <code> symbol in Enumerate Workflows must stay in prose, not codeSnippets'
    );
    const enumMutated = enumHtml.replace(
      '<code>com.symbol.datawedge.api.RESULT_ENUMERATE_WORKFLOWS</code>',
      '<code>com.symbol.datawedge.api.ENUMERATE_WORKFLOWS_RESULT</code>'
    );
    const enumMutatedRes = lintOfficialGuideText(
      extractLintInputFromHtml(enumMutated, 'https://techdocs.zebra.com/datawedge/15-0/guide/api/enumerateworkflows/')
    );
    assert.ok(
      enumMutatedRes.findings.some((f) => f.ruleId === 'symbol-name-mismatch'),
      'Inline <code> mismatch against <pre> in Enumerate Workflows must be caught'
    );
  }

  // LINT-M2: <script> containing "<!--" must NOT swallow subsequent prose before a later comment
  const scriptCommentHtml =
    '<!doctype html><html><head><title>Get Config</title></head><body><script>var s = "<!--";</script><p>com.symbol.datawedge.api.GET_CONFIG_RESULT</p><!-- tail --><pre>com.symbol.datawedge.api.RESULT_GET_CONFIG</pre></body></html>';
  const scriptCommentInput = extractLintInputFromHtml(
    scriptCommentHtml,
    'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/'
  );
  assert.ok(scriptCommentInput.bodyText.includes('GET_CONFIG_RESULT'));
  assert.equal(
    lintOfficialGuideText(scriptCommentInput).findings[0]?.ruleId,
    'symbol-name-mismatch'
  );
});

test('LINT-m1 and LINT-m2: direction-field-conflict windowing/reversed evidence, migration titles, and parserDoc.defaultView.DOMParser', () => {
  // Reversed order within <= 600 chars must still flag with non-empty verbatimEvidence
  const reversed = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
    title: 'File Manager · StageNow 5.4',
    bodyText:
      'Parm value input rules: String containing the URI of the source file. Target URI Used to enter the location (URI) of the file to copy from the device to a remote server.',
  });
  const revFinding = reversed.findings.find((f) => f.ruleId === 'direction-field-conflict');
  assert.ok(revFinding, 'Reversed local ordering must trigger direction-field-conflict');
  assert.ok(revFinding.verbatimEvidence.length > 0, 'verbatimEvidence must never be empty');
  assert.ok(revFinding.verbatimEvidence.includes('source file'));
  assert.ok(revFinding.verbatimEvidence.includes('Target URI'));

  // Unrelated sections > 600 chars apart must NOT false-positive
  const distantSpacer = ' configuration note '.repeat(45);
  const distant = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
    title: 'File Manager · StageNow 5.4',
    bodyText: `Target URI Used to enter the location (URI) of the file to copy from the device to a remote server.${distantSpacer}Other section: String containing the URI of the source file.`,
  });
  assert.equal(
    distant.findings.some((f) => f.ruleId === 'direction-field-conflict'),
    false,
    'Unrelated sections > 600 chars apart must not trigger direction-field-conflict'
  );

  // Migration / upgrade titles must NOT trigger edition-banner-mismatch
  for (const migTitle of [
    'Migrating from DataWedge 14.0 to 15.0',
    'Migration Guide from StageNow 5.3 to 5.4',
    'Upgrading from Enterprise Browser 3.1 to 3.3',
  ]) {
    const res = lintOfficialGuideText({
      url: 'https://techdocs.zebra.com/datawedge/15-0/guide/migrate/',
      title: migTitle,
      bannerEdition: migTitle,
      bodyText: 'Step-by-step migration guide.',
    });
    assert.equal(
      res.findings.some((f) => f.ruleId === 'edition-banner-mismatch'),
      false,
      `Migration title "${migTitle}" must not trigger edition-banner-mismatch`
    );
  }

  // parserDoc.defaultView.DOMParser must be honored when provided
  let parserCalled = 0;
  class MockDOMParser {
    parseFromString() {
      parserCalled += 1;
      return {
        title: 'Mock Guide',
        querySelector: () => null,
        querySelectorAll: (sel) => {
          if (sel === 'pre') return [{ textContent: 'com.symbol.datawedge.api.RESULT_GET_CONFIG' }];
          if (sel === 'code') {
            return [
              { textContent: 'com.symbol.datawedge.api.GET_CONFIG_RESULT', closest: () => null },
            ];
          }
          return [];
        },
        body: {
          textContent: 'Return Values com.symbol.datawedge.api.GET_CONFIG_RESULT',
          cloneNode: () => ({
            textContent: 'Return Values com.symbol.datawedge.api.GET_CONFIG_RESULT',
            querySelectorAll: () => [],
          }),
        },
      };
    }
  }
  const parsed = extractLintInputFromHtml(
    '<html><body>ignored</body></html>',
    'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/',
    { doc: { createElement: () => ({}), defaultView: { DOMParser: MockDOMParser } } }
  );
  assert.equal(parserCalled, 1, 'extractLintInputFromHtml must invoke parserDoc.defaultView.DOMParser');
  assert.deepEqual(parsed.codeSnippets, ['com.symbol.datawedge.api.RESULT_GET_CONFIG']);
  assert.equal(lintOfficialGuideText(parsed).findings[0]?.ruleId, 'symbol-name-mismatch');
});

test('LINT_SAMPLE_GUIDES and formatLintReportMarkdown produce plain-English zero-jargon checklists', () => {
  assert.equal(LINT_SAMPLE_GUIDES.length, 2);
  assert.ok(Object.isFrozen(LINT_SAMPLE_GUIDES));

  for (const sample of LINT_SAMPLE_GUIDES) {
    const res = lintOfficialGuideText(sample);
    assert.equal(res.status, 'NEEDS_REVIEW');
    assert.ok(res.findings.length >= 1);
    for (const f of res.findings) {
      assertZeroBannedJargon(`${f.title} ${f.detail} ${f.suggestedAction}`, f.id);
    }
    const md = formatLintReportMarkdown(res);
    assert.ok(!md.includes('->'), 'Checklist markdown must not use ASCII "->"');
    assert.ok(md.includes('- [ ]'));
    assertZeroBannedJargon(md, `formatLintReportMarkdown(${sample.id})`);
  }

  const clearMd = formatLintReportMarkdown({
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/',
    status: 'CLEAR',
    checksRun: 10,
    findings: [],
  });
  assert.match(clearMd, /All 10 checks clear/);
  assertZeroBannedJargon(clearMd, 'clear checklist');
});

test('Rule 8c catches Return Values "string array" prose vs ArrayList<Bundle> sample code without false-positiving clean guides', () => {
  const enumRes = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/',
    title: 'Enumerate Scanners',
    bodyText: 'Return Values: The list of scanners is returned as a string array inside RESULT_ENUMERATE_SCANNERS.',
    codeSnippets: ['ArrayList<Bundle> scannerList = (ArrayList<Bundle>) intent.getSerializableExtra("com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS");'],
  });
  assert.equal(enumRes.checksRun, 10);
  assert.ok(
    enumRes.findings.some((f) => f.ruleId === 'type-declaration-mismatch' && f.severity === 'HIGH'),
    'Rule 8c must flag string array prose vs ArrayList<Bundle> sample code'
  );
  const cleanRes = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getactiveprofile/',
    title: 'Get Active Profile',
    bodyText: 'Return Values: Returns the active profile name as a String extra.',
    codeSnippets: ['String activeProfile = intent.getStringExtra("com.symbol.datawedge.api.RESULT_GET_ACTIVE_PROFILE");'],
  });
  assert.equal(cleanRes.counts.high, 0, 'Clean Get Active Profile guide must stay CLEAR');
});
