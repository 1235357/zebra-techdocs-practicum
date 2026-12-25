import test from 'node:test';
import assert from 'node:assert/strict';

import { extractForumAuthorOnly } from '../extension/forum-author-intake.mjs';
import { interpretReportedVersions } from '../extension/reported-version-timeline.mjs';
import { routeAuthorCases } from '../extension/forum-case-route.mjs';
import {
  canonicalTechDocsLineage,
  extractJsonPayload,
  mapNormalizedQuoteToRawOffsets,
  redactQuestionForLlm,
  scanUninspectedBlocksForCounterexamples,
  synthesizeCrossCasePatterns,
  verifyCaseClaimsAgainstEvidence,
  verifyProposedRevisionDraft,
} from '../extension/domain-skills.mjs';
import { VERIFIED_PUBLIC_FORUM_SNAPSHOTS } from '../extension/sample-public-pack.mjs';
import { createMinimalDomDocument } from './test-helpers.mjs';

test('Multi-version EHS and EMDK for MAUI parse and route cleanly (HC-07)', () => {
  const doc = createMinimalDomDocument();
  const forumHtml = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">EHS 4.0 Wi-Fi settings after EHS 2.8</h1></header>
      <main class="forum-topic__content">
        <div class="forum-topic__body">
          <p>Previously we used EHS 2.8 on TC25.</p>
          <p>Currently we are testing EHS 4.0 on TC26.</p>
        </div>
      </main>
    </article>`;
  const parsed = extractForumAuthorOnly(forumHtml, 'https://developer.zebra.com/thread/9001', doc);
  assert.equal(parsed.versionMentions.length, 2);
  assert.equal(parsed.versionMentions[0].product, 'enterprise home screen');

  const timeline = interpretReportedVersions(parsed);
  assert.equal(timeline.state, 'EXPLICIT_CURRENT_AND_HISTORICAL_REPORTED_VERSIONS');
  assert.equal(timeline.current.version, '4.0');
  assert.equal(timeline.historical[0].version, '2.8');

  // EMDK for MAUI routes via family to emdk-for-xamarin as unverified migration family
  const mauiHtml = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">EMDK for MAUI 9.0 NuGet</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body"><p>Testing EMDK for MAUI 9.0.</p></div></main>
    </article>`;
  const mauiAuthor = {
    ...extractForumAuthorOnly(mauiHtml, 'https://developer.zebra.com/content/nuget-maui', doc),
    digest: 'm'.repeat(64),
  };
  const routes = routeAuthorCases(
    [mauiAuthor],
    [],
    [
      {
        digest: 'x'.repeat(64),
        url: 'https://techdocs.zebra.com/emdk-for-xamarin/9-0/guide/nuget/',
        edition: '9.0',
        product: 'emdk-for-xamarin',
        title: 'EMDK NuGet Setup',
        blocks: [{ tag: 'H1', text: 'NuGet' }],
      },
    ]
  );
  assert.equal(routes[0].state, 'PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED');
  assert.equal(routes[0].candidateSources.length, 1);
});

test('All 10 bundled public forum snapshots extract cleanly with zero comments', () => {
  const doc = createMinimalDomDocument();
  assert.equal(VERIFIED_PUBLIC_FORUM_SNAPSHOTS.length, 10);
  for (const snap of VERIFIED_PUBLIC_FORUM_SNAPSHOTS) {
    const res = extractForumAuthorOnly(snap.html, snap.url, doc);
    assert.ok(res.title.length > 5);
    assert.ok(res.authorQuestion.length > 20);
    assert.ok(!res.authorQuestion.includes('SYNTHETIC_REPLY'));
    assert.ok(res.versionMentions.length >= 1);
  }
});

test('extractJsonPayload strips <think> blocks and markdown fences while rejecting prose (HC-17)', () => {
  const raw = `<think>\nReasoning step...\n</think>\n\`\`\`json\n[{"id":"F-1","ok":true}]\n\`\`\``;
  assert.deepEqual(extractJsonPayload(raw), [{ id: 'F-1', ok: true }]);
  assert.throws(() => extractJsonPayload('Here is your JSON: [{"id":"F-1"}]'));
});

test('Substantive quote check rejects trivial 1-word quotes and maps normalized quotes to exact raw offsets (HC-11)', () => {
  const rawBlock = '  ViewportEnabled\n    in   config.xml controls viewport scaling on Windows Mobile.';
  const mapped = mapNormalizedQuoteToRawOffsets(
    rawBlock,
    'ViewportEnabled in config.xml controls'
  );
  assert.equal(mapped.matched, true);
  assert.equal(
    rawBlock.slice(mapped.rawStart, mapped.rawEnd),
    'ViewportEnabled\n    in   config.xml controls'
  );

  const caseItem = {
    id: 'F-1',
    evidence: [
      {
        id: 'E1',
        url: 'https://techdocs.zebra.com/enterprise-browser/1-8/guide/viewport/',
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sourceDigest: 'a'.repeat(64),
        sourceEdition: '1.8',
        facts: rawBlock,
        excerptLocator: { sectionIndex: 0, blockIndex: 0, docBlockIndex: 1, start: 0, end: rawBlock.length },
      },
    ],
  };

  // Trivial 1-word 9-char quote must fail
  const trivial = verifyCaseClaimsAgainstEvidence(caseItem, [
    { id: 'C1', text: 'DataWedge is mentioned.', citations: [{ evidenceId: 'E1', quote: 'ViewportEnabled' }] },
  ]);
  assert.equal(trivial.ok, false);

  // Substantive multi-word verbatim quote passes and maps docBlockOffsets
  const docsMap = new Map([
    [
      'a'.repeat(64),
      {
        digest: 'a'.repeat(64),
        edition: '1.8',
        blocks: [{ tag: 'H2', text: 'Viewport' }, { tag: 'P', text: rawBlock }],
      },
    ],
  ]);
  const valid = verifyCaseClaimsAgainstEvidence(
    caseItem,
    [
      {
        id: 'C1',
        text: 'ViewportEnabled in config.xml controls viewport scaling.',
        citations: [{ evidenceId: 'E1', quote: 'ViewportEnabled in config.xml controls viewport scaling' }],
      },
    ],
    docsMap
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.verifiedClaims[0].citations[0].docBlockOffsets.docBlockIndex, 1);
});

test('Uninspected-block counterexample scanner & edition-stripped pattern synthesis + Post-Writer gate (HC-10, HC-12, HC-13)', () => {
  // 1. Canonical page lineage strips edition so /11-3/ and /14-0/ stay SINGLE_PAGE_CANDIDATE
  assert.equal(
    canonicalTechDocsLineage('https://techdocs.zebra.com/datawedge/11-3/guide/api/setconfig/#foo'),
    canonicalTechDocsLineage('https://techdocs.zebra.com/datawedge/14-0/guide/api/setconfig/')
  );

  const ledger = [
    {
      id: 'F-1',
      forum_url: 'https://developer.zebra.com/thread/101',
      questionSha256: 'hash1',
      edition: 'DataWedge 11.3',
      hasExactEditionEvidence: true,
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
      primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
      proposedRevisionDraft: {
        targetUrl: 'https://techdocs.zebra.com/datawedge/11-3/guide/api/setconfig/',
        originalExcerpt: 'SET_CONFIG return bundle note',
        proposedWording: 'Clarify key name.',
        engineeringVerificationQuestion: 'Confirm bundle key?',
      },
      evidence: [{ id: 'E1', url: 'https://techdocs.zebra.com/datawedge/11-3/guide/api/setconfig/', product: 'datawedge', sourceScope: 'EXACT_EDITION_CANDIDATE' }],
    },
    {
      id: 'F-2',
      forum_url: 'https://developer.zebra.com/thread/102',
      questionSha256: 'hash2',
      edition: 'DataWedge 14.0',
      hasExactEditionEvidence: true,
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
      primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
      proposedRevisionDraft: {
        targetUrl: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/setconfig/',
        originalExcerpt: 'SET_CONFIG return bundle note',
        proposedWording: 'Clarify key name.',
        engineeringVerificationQuestion: 'Confirm bundle key?',
      },
      evidence: [{ id: 'E1', url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/setconfig/', product: 'datawedge', sourceScope: 'EXACT_EDITION_CANDIDATE' }],
    },
    // Duplicate repost with different URL but identical questionSha256 must be deduplicated!
    {
      id: 'F-2-DUP',
      forum_url: 'https://developer.zebra.com/content/repost-102',
      questionSha256: 'hash2',
      edition: 'DataWedge 14.0',
      hasExactEditionEvidence: true,
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
      primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
      proposedRevisionDraft: {
        targetUrl: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/otherpage/',
        originalExcerpt: 'SET_CONFIG return bundle note',
        proposedWording: 'Clarify key name.',
        engineeringVerificationQuestion: 'Confirm bundle key?',
      },
      evidence: [{ id: 'E1', url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/otherpage/', product: 'datawedge', sourceScope: 'EXACT_EDITION_CANDIDATE' }],
    },
    {
      id: 'F-NEG',
      forum_url: 'https://developer.zebra.com/thread/103',
      questionSha256: 'hash3',
      edition: 'EHS 2.8',
      hasExactEditionEvidence: true,
      finalDisposition: 'NO_CHANGE_CANDIDATE',
      primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
      cautiousAnswer: 'LinkRemoval explicitly documented.',
      evidence: [],
    },
  ];

  const syn = synthesizeCrossCasePatterns(ledger, []);
  assert.equal(syn.totalUniqueCases, 3);
  assert.equal(syn.duplicateCasesSkipped.length, 1);
  assert.equal(syn.patterns[0].patternScope, 'SINGLE_PAGE_CANDIDATE');
  assert.equal(syn.patterns[0].approvalStatus, 'UNREVIEWED_MODEL_PATTERN_CANDIDATE');
  assert.equal(syn.noChangeCount, 1);

  // Human review rejecting F-2 drops candidate count to 1 -> NO_PATTERN_ESTABLISHED!
  const afterHuman = synthesizeCrossCasePatterns(ledger, [
    { caseId: 'F-2', decision: 'RETAIN_CURRENT_DOCS', note: 'Already clear' },
  ]);
  assert.equal(afterHuman.establishedCandidatePatterns, 0);
  assert.equal(afterHuman.patterns[0].patternScope, 'NO_PATTERN_ESTABLISHED');

  // 2. Uninspected block scanner finds uninspected matching section
  const docDigest = 'b'.repeat(64);
  const fullDoc = {
    digest: docDigest,
    edition: '15.0',
    blocks: [
      { tag: 'H2', text: 'Overview' },
      { tag: 'P', text: 'Intro text.' },
      { tag: 'H2', text: 'Register BroadcastReceiver' },
      { tag: 'P', text: 'Call registerReceiver with RESULT_GET_PROFILES_LIST filter in Ionic.' },
    ],
  };
  const scan = scanUninspectedBlocksForCounterexamples(
    {
      question: 'How to registerReceiver for RESULT_GET_PROFILES_LIST in Ionic?',
      evidence: [
        {
          id: 'E1',
          sourceScope: 'EXACT_EDITION_CANDIDATE',
          sourceDigest: docDigest,
          truncated: false,
          excerptLocator: { sectionIndex: 0, blockIndex: 0, docBlockIndex: 1, start: 0, end: 11 },
        },
      ],
    },
    new Map([[docDigest, fullDoc]])
  );
  assert.equal(scan.hasUninspectedMatches, true);
  assert.equal(scan.candidateHints[0].heading, 'Register BroadcastReceiver');

  // 3. Post-Writer Gate rejects fabricated excerpt and accepts verbatim exact-edition excerpt
  const badDraft = verifyProposedRevisionDraft(
    {
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
      hasExactEditionEvidence: true,
      evidence: [
        {
          id: 'E1',
          url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getprofileslist/',
          sourceScope: 'EXACT_EDITION_CANDIDATE',
          sourceDigest: docDigest,
          sourceEdition: '15.0',
          facts: 'Intro text only here.',
        },
      ],
    },
    {
      targetUrl: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getprofileslist/',
      originalExcerpt: 'Fabricated sentence that is nowhere in the official document',
      proposedWording: 'Add note.',
      engineeringVerificationQuestion: 'Verify filter?',
    },
    new Map([[docDigest, fullDoc]])
  );
  assert.equal(badDraft.valid, false);

  // Redaction catches XML passphrase & MAC while preserving 8-digit EAN-8 barcode
  const redacted = redactQuestionForLlm(
    `MAC AA:BB:CC:DD:EE:FF <parm name="Passphrase" value="MyTopSecretWifi"/> EAN8 12345678`
  );
  assert.ok(!redacted.includes('AA:BB:CC:DD:EE:FF'));
  assert.ok(!redacted.includes('MyTopSecretWifi'));
  assert.ok(redacted.includes('12345678'));
});

test('v0.66.0: synthesizeCrossCasePatterns preserves undrafted converged candidates and tracks draftCoverage', () => {
  const baseEv = (url, product) => [
    {
      id: 'E1',
      url,
      product,
      sourceScope: 'EXACT_EDITION_CANDIDATE',
      sourceEdition: '15.0',
      facts: 'Returns a String array of items.',
    },
  ];
  const ledger = [
    {
      id: 'C-1',
      forum_url: 'https://developer.zebra.com/thread/9001',
      questionSha256: 'hash-9001',
      edition: 'Reported datawedge 15.0',
      hasExactEditionEvidence: true,
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
      primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
      rootCauseKey: 'type-declaration-mismatch',
      thirdPartyOnly: false,
      proposedRevisionDraft: null,
      evidence: baseEv('https://techdocs.zebra.com/datawedge/15-0/guide/api/getprofileslist/#returnvalues', 'datawedge'),
    },
    {
      id: 'C-2',
      forum_url: 'https://developer.zebra.com/thread/9002',
      questionSha256: 'hash-9002',
      edition: 'Reported datawedge 15.0',
      hasExactEditionEvidence: true,
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
      primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
      rootCauseKey: 'type-declaration-mismatch',
      thirdPartyOnly: false,
      proposedRevisionDraft: null,
      evidence: baseEv('https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/#returnvalues', 'datawedge'),
    },
  ];

  const syn0 = synthesizeCrossCasePatterns(ledger, [], { groupByRootCauseKey: true });
  assert.equal(syn0.establishedCandidatePatterns, 1);
  assert.equal(syn0.independentCrossCasePatternCount, 1);
  assert.equal(syn0.patterns[0].patternScope, 'SINGLE_PRODUCT_PATTERN_CANDIDATE');
  assert.equal(syn0.patterns[0].verifiedDraftCount, 0);
  assert.equal(syn0.patterns[0].draftCoverage, '0 of 2 drafted');

  ledger[0].proposedRevisionDraft = {
    targetUrl: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getprofileslist/#returnvalues',
    originalExcerpt: 'Returns a String array of items.',
    proposedWording: 'Returns a String[] array of items.',
    engineeringVerificationQuestion: 'Confirm String[]?',
  };
  const syn1 = synthesizeCrossCasePatterns(ledger, [], { groupByRootCauseKey: true });
  assert.equal(syn1.establishedCandidatePatterns, 1);
  assert.equal(syn1.patterns[0].verifiedDraftCount, 1);
  assert.equal(syn1.patterns[0].draftCoverage, '1 of 2 drafted');
});
