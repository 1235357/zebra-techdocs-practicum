import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BUILTIN_SHOWCASE_LABEL,
  BUILTIN_SHOWCASE_RUN_ID,
  BUILTIN_ZEBRA_SHOWCASE_RUN,
  cloneBuiltinShowcaseRun,
} from '../extension/showcase-run.mjs';
import {
  DOMAIN_SKILL_CATALOG_VERSION,
  mapNormalizedQuoteToRawOffsets,
  synthesizeCrossCasePatterns,
  verifyProposedRevisionDraft,
} from '../extension/domain-skills.mjs';
import { STAGE_ORDER } from '../extension/harness-run-store.mjs';
import {
  BANNED_VISIBLE_ACRONYMS,
  BANNED_VISIBLE_JARGON,
  buildKnowledgeUniverseGraph,
} from '../extension/universe-model.mjs';
import {
  buildExecutiveBriefViewModel,
  buildHarnessEditorialHtmlReport,
} from '../extension/harness-exporter.mjs';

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

function collapseHtmlText(s) {
  return String(s || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function assertZeroBannedJargon(text, label) {
  const input = String(text || '');
  const lower = input.toLowerCase();
  for (const phrase of BANNED_VISIBLE_JARGON) {
    assert.ok(!lower.includes(phrase.toLowerCase()), `${label} leaked banned jargon "${phrase}"`);
  }
  for (const acr of BANNED_VISIBLE_ACRONYMS) {
    const escaped = acr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    assert.ok(!re.test(input), `${label} leaked banned acronym "${acr}"`);
  }
}

function stripHtmlVisibleText(html) {
  return String(html || '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

test('showcase-run.mjs raw source has zero FORBIDDEN_DEV_TOKENS, zero ASCII -> arrows, and pure LF', async () => {
  const raw = await fs.readFile(path.resolve(__dirname, '../extension/showcase-run.mjs'), 'utf8');
  assert.ok(!raw.includes('\r'), 'showcase-run.mjs must use LF only (0 CR)');
  const lower = raw.toLowerCase();
  for (const tok of FORBIDDEN_DEV_TOKENS) {
    assert.ok(!lower.includes(tok), `showcase-run.mjs leaked forbidden token "${tok}"`);
  }
  assert.ok(!raw.includes('->'), 'showcase-run.mjs must not contain ASCII "->"');
});

test('BUILTIN_ZEBRA_SHOWCASE_RUN schema, immutability, clone safety, questionSha256, and STAGE_ORDER match spec', () => {
  assert.equal(BUILTIN_SHOWCASE_RUN_ID, 'showcase-zebra-verified-6case');
  assert.equal(BUILTIN_SHOWCASE_LABEL, 'Sample Study · 6 Verified Zebra Examples');
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.schema, 'zebra-egm-harness-run/v1');
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.provenance, 'BUILTIN_VERIFIED_ZEBRA_SHOWCASE');
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.isBuiltinShowcase, true);
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.skillCatalogVersion, DOMAIN_SKILL_CATALOG_VERSION);
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.llmLedger.length, 0);
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.scoutSummary.totalNetworkFetches, 0);
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.scoutSummary.admittedDocs.length, 5);
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.scoutSummary.quarantinedDocs.length, 0);
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.caseLedger.length, 6);
  assert.ok(Object.isFrozen(BUILTIN_ZEBRA_SHOWCASE_RUN));
  assert.ok(Object.isFrozen(BUILTIN_ZEBRA_SHOWCASE_RUN.caseLedger));

  for (const stage of STAGE_ORDER) {
    assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.stages[stage]?.status, 'COMPLETED');
  }

  const clone = cloneBuiltinShowcaseRun();
  assert.notEqual(clone, BUILTIN_ZEBRA_SHOWCASE_RUN);
  clone.humanReviews.push({ seq: 1, caseId: 'SHOW-SN-FILEMGR', decision: 'DEFER_INSUFFICIENT' });
  assert.equal(BUILTIN_ZEBRA_SHOWCASE_RUN.humanReviews.length, 0);

  const hashes = new Set();
  for (const c of BUILTIN_ZEBRA_SHOWCASE_RUN.caseLedger) {
    const expectedHash = crypto.createHash('sha256').update(c.questionText, 'utf8').digest('hex');
    assert.equal(c.questionSha256, expectedHash, `questionSha256 mismatch on ${c.id}`);
    assert.match(c.questionSha256, /^[0-9a-f]{64}$/);
    hashes.add(c.questionSha256);
    assert.ok(c.reportedProduct, `reportedProduct required on ${c.id}`);
    for (const ev of c.evidence) {
      assert.ok(ev.product, `evidence.product required on ${c.id}/${ev.id}`);
      assert.ok(ev.sourceEdition, `evidence.sourceEdition required on ${c.id}/${ev.id}`);
    }
    for (const vc of c.verifiedClaims) {
      for (const cit of vc.citations) {
        assert.ok(cit.sourceScope, `citation.sourceScope required on ${c.id}/${vc.id}`);
      }
    }
  }
  assert.equal(hashes.size, 6);

  // Page 1 top 3 cards represent all 3 outcomes
  assert.deepEqual(
    BUILTIN_ZEBRA_SHOWCASE_RUN.caseLedger.slice(0, 3).map((c) => c.finalDisposition),
    ['DOCUMENTATION_REVIEW_CANDIDATE', 'NO_CHANGE_CANDIDATE', 'UNRESOLVED']
  );
});

test('All 18 showcase quotes verify verbatim in evidence.facts AND in local archived HTML files, and all 4 revision drafts pass verifyProposedRevisionDraft', async () => {
  const archivePaths = {
    'SHOW-SN-FILEMGR': path.join(repoRoot, 'research-platform/frontend/document-reader/stagenow-filemgr54/original.html'),
    'SHOW-DW-INTENT15': path.join(repoRoot, 'research-platform/frontend/document-reader/datawedge-intent15/original.html'),
    'SHOW-EHS-LINKREMOVAL': path.join(repoRoot, 'research-platform/frontend/document-reader/ehs28-original.html'),
    'SHOW-DW-GETCONFIG': path.join(siblingArchive, 'Zebra_TechDocs_Backup_2026-10-26/raw/7e8b2b862fb3eec6b614736d.html'),
    'SHOW-EB-FEATUREDEMO': path.join(repoRoot, 'research-platform/frontend/document-reader/eb33-featuredemo/original.html'),
    'SHOW-DW-SOFTSCAN': path.join(repoRoot, 'research-platform/frontend/document-reader/soft-scan-trigger15/original.html'),
  };

  let totalQuotes = 0;
  let draftCount = 0;

  for (const c of BUILTIN_ZEBRA_SHOWCASE_RUN.caseLedger) {
    const archivePath = archivePaths[c.id];
    const isExternalSibling = archivePath.startsWith(siblingArchive);
    let rawHtml = null;
    try {
      rawHtml = await fs.readFile(archivePath, 'utf8');
    } catch (err) {
      if (!isExternalSibling || err?.code !== 'ENOENT') throw err;
    }
    const archiveText = rawHtml !== null ? collapseHtmlText(rawHtml) : null;

    for (const vc of c.verifiedClaims) {
      for (const cit of vc.citations) {
        totalQuotes += 1;
        const ev = c.evidence.find((item) => item.id === cit.evidenceId);
        assert.ok(ev, `Missing evidence ${cit.evidenceId} on ${c.id}`);
        const factMatch = mapNormalizedQuoteToRawOffsets(ev.facts, cit.quote);
        assert.equal(factMatch.matched, true, `Quote failed evidence.facts match on ${c.id}/${vc.id}`);
        assert.equal(cit.factsRawStart, factMatch.rawStart);
        assert.equal(cit.factsRawEnd, factMatch.rawEnd);
        assert.equal(cit.valid, true);
        if (archiveText !== null) {
          assert.equal(
            archiveText.includes(cit.quote),
            true,
            `Quote missing from real archive HTML for ${c.id}/${vc.id}: ${cit.quote}`
          );
        }
      }
    }

    if (c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE') {
      draftCount += 1;
      const check = verifyProposedRevisionDraft(c, c.proposedRevisionDraft);
      assert.equal(check.valid, true, `Draft failed verifier on ${c.id}: ${check.reason}`);
    } else {
      assert.equal(c.proposedRevisionDraft, null);
    }
  }

  assert.equal(totalQuotes, 18);
  assert.equal(draftCount, 4);
});

test('synthesizeCrossCasePatterns, Executive Brief, Knowledge Map, and Editorial HTML close at 6/4/1/1/2 with zero jargon', () => {
  const patterns = synthesizeCrossCasePatterns(BUILTIN_ZEBRA_SHOWCASE_RUN.caseLedger, []);
  assert.equal(patterns.totalUniqueCases, 6);
  assert.equal(patterns.reviewCandidateCount, 4);
  assert.equal(patterns.noChangeCount, 1);
  assert.equal(patterns.unresolvedCount, 1);
  assert.equal(patterns.establishedCandidatePatterns, 2);
  assert.ok(patterns.patterns.every((p) => p.patternScope === 'CROSS_PRODUCT_PATTERN_CANDIDATE'));

  const term = patterns.patterns.find((p) => p.theme === 'CONTRACT_TERMINOLOGY_CONSISTENCY');
  assert.deepEqual(term.supportingCaseIds, ['SHOW-SN-FILEMGR', 'SHOW-DW-GETCONFIG']);
  assert.deepEqual(term.distinctProducts, ['stagenow', 'datawedge']);

  const state = patterns.patterns.find((p) => p.theme === 'STATE_TROUBLESHOOTING_VERIFICATION');
  assert.deepEqual(state.supportingCaseIds, ['SHOW-EB-FEATUREDEMO', 'SHOW-DW-SOFTSCAN']);
  assert.deepEqual(state.distinctProducts, ['enterprise-browser', 'datawedge']);

  const brief = buildExecutiveBriefViewModel(BUILTIN_ZEBRA_SHOWCASE_RUN);
  assert.equal(brief.isBuiltinShowcase, true);
  assert.equal(brief.showcaseLabel, BUILTIN_SHOWCASE_LABEL);
  assert.equal(brief.readyReplyCount, 5);
  assert.equal(brief.cards[0].value, '5 / 6');
  assert.equal(brief.cards[1].value, '4');
  assert.equal(brief.cards[2].value, '1');
  assert.equal(brief.cards[3].value, '2 · $0/mo');
  assert.equal(brief.cards[3].title, 'Recurring Patterns · Local Storage');
  assert.match(brief.cards[3].detail, /AI provider fees billed separately/);
  assert.equal(brief.takeaways.length, 3);
  assert.deepEqual(
    brief.takeaways.map((t) => t.id),
    ['rules', 'clarifications', 'answers']
  );
  assert.equal(brief.takeaways[2].title, 'Ready Replies & When to Ask First');

  // Check zero jargon on visible text across brief, graph, and HTML export
  for (const t of brief.takeaways) assertZeroBannedJargon(`${t.title} ${t.detail}`, `takeaway ${t.id}`);
  for (const card of brief.cards) assertZeroBannedJargon(`${card.eyebrow} ${card.title} ${card.detail}`, card.id);
  for (const row of brief.caseRows) {
    assertZeroBannedJargon(
      `${row.title} ${row.sourceBadge} ${row.edition} ${row.plainVerdictLabel} ${row.plainTakeaway} ${row.targetSection || ''}`,
      row.caseId
    );
  }

  const graph = buildKnowledgeUniverseGraph(BUILTIN_ZEBRA_SHOWCASE_RUN);
  assert.equal(graph.isBuiltinShowcase, true);
  assert.equal(graph.showcaseLabel, BUILTIN_SHOWCASE_LABEL);
  for (const n of [graph.sun, ...graph.nodes]) {
    assert.ok(
      typeof n.shortLabel === 'string' && n.shortLabel.length > 0 && n.shortLabel.length <= 24,
      `shortLabel out of bounds on ${n.id}: "${n.shortLabel}"`
    );
    assertZeroBannedJargon(
      `${n.label} ${n.shortLabel} ${n.subtitle} ${n.summary} ${n.badgeLabel || ''} ${n.quoteSnippet || ''}`,
      `showcase node ${n.id}`
    );
  }

  const html = buildHarnessEditorialHtmlReport(BUILTIN_ZEBRA_SHOWCASE_RUN, {
    theme: 'klein',
    colorScheme: 'light',
  });
  assert.ok(html.includes('5 / 6'));
  assert.ok(html.includes('Executive Takeaways'));
  assert.ok(html.includes(BUILTIN_SHOWCASE_LABEL));
  assert.ok(!html.includes('urn:'));
  assertZeroBannedJargon(stripHtmlVisibleText(html), 'showcase HTML export');
});
