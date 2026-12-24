import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ARCHIVE_TARGET_DOMAIN,
  detectArchiveRedirect,
  measureVisibleBodyTextLen,
  stripBalancedElements,
  stripCommentsAndScripts,
} from '../extension/archive-detect.mjs';
import {
  ARCHIVE_EMPTY_STUB_ERROR,
  EDITION_MARKER_MISSING_ERROR,
  admitOrQuarantineOfficialHtml,
  captureOfficialDocument,
  receiptForOfficialHtml,
} from '../extension/official-document-intake.mjs';
import { openOfficialDocumentStore } from '../extension/official-document-store.mjs';
import { openVersionAuditStore } from '../extension/version-audit-store.mjs';
import { auditVersionLabelHtml } from '../extension/version-label-audit.mjs';
import {
  extractForumAuthorOnly,
  extractVersionMentions,
  normalizeForumUrl,
} from '../extension/forum-author-intake.mjs';
import { interpretReportedVersions } from '../extension/reported-version-timeline.mjs';
import { routeAuthorCases } from '../extension/forum-case-route.mjs';
import { selectIntentSections } from '../extension/intent-section-selection.mjs';
import {
  DOMAIN_SKILLS,
  HUMAN_DECISION_VALUES,
  buildHarnessCaseBatch,
  computeEffectiveCaseDisposition,
  isAdjudicableEvidence,
  synthesizeCrossCasePatterns,
  verifyCaseClaimsAgainstEvidence,
  verifyProposedRevisionDraft,
} from '../extension/domain-skills.mjs';
import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import {
  applyResolvedForumVersions,
  createHarnessOrchestrator,
} from '../extension/agent-orchestrator.mjs';
import { DEFAULT_CAMPUS_MODEL } from '../extension/llm-provider.mjs';
import {
  extractLintInputFromHtml,
  formatLintReportMarkdown,
  lintOfficialGuideText,
} from '../extension/doc-linter.mjs';
import { buildHarnessCsv } from '../extension/harness-exporter.mjs';
import {
  createMemoryIndexedDB,
  createMemoryLocks,
  createMinimalDomDocument,
} from './test-helpers.mjs';

test('archive-detect handles nested chrome, unclosed tag EOF safeguard, and normal meta refresh', () => {
  const nested = '<header><nav>menu <header>inner</header></nav></header><main><p>Keep this real body text.</p></main>';
  const stripped = stripBalancedElements(nested);
  assert.ok(stripped.includes('Keep this real body text.'));
  assert.ok(!stripped.includes('menu'));

  // Unclosed <header> at EOF must discard partial strip and preserve body text!
  const unclosed = '<header><div class="broken">nav <main><p>Preserved substantive guide body text.</p></main>';
  const safe = stripBalancedElements(unclosed);
  assert.ok(safe.includes('Preserved substantive guide body text.'));

  // Normal internal meta refresh must NOT be treated as archive redirect
  const normalMeta = '<html><head><meta http-equiv="refresh" content="0;url=/datawedge/15-0/guide/about/"></head><body><p>Normal redirect</p></body></html>';
  assert.equal(detectArchiveRedirect(normalMeta).isArchiveRedirect, false);

  // Archive empty stub (<800 chars) vs archive redirect with substantive body (>=800 chars)
  const stub = `<html><head><title>StageNow 5.4</title><script>window.location="https://${ARCHIVE_TARGET_DOMAIN}/stagenow/5-4/";</script></head><body><h2 id="redirecting-to-techdocs-archive-site">Redirecting to TechDocs archive site...</h2><p>TECHDOCS ARCHIVE</p></body></html>`;
  const stubRes = detectArchiveRedirect(stub);
  assert.equal(stubRes.isArchiveRedirect, true);
  assert.equal(stubRes.archiveKind, 'ARCHIVE_EMPTY_STUB');
  assert.equal(stubRes.archiveTargetDomain, ARCHIVE_TARGET_DOMAIN);

  const fullBody = `<html><head><title>EHS 2.8</title><script>window.location="https://${ARCHIVE_TARGET_DOMAIN}/ehs/2-8/";</script></head><body><h2>Redirecting to TechDocs archive site...</h2><p>${'Enterprise Home Screen configuration guide content. '.repeat(30)}</p></body></html>`;
  const fullRes = detectArchiveRedirect(fullBody);
  assert.equal(fullRes.isArchiveRedirect, true);
  assert.equal(fullRes.archiveKind, 'ARCHIVE_REDIRECT_WITH_CONTENT');
  assert.ok(fullRes.visibleBodyTextLen >= 800);
});

test('header-dropdown fallback admits substantive pages, keeps AC-04 short stub quarantined, blocks ARCHIVE_EMPTY_STUB, and upgrades legacy receipts', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });

  try {
    // 1. Short header-only page stays quarantined (AC-04)
    const shortHeaderOnly =
      '<html><head><title>File Manager - StageNow 5.4</title></head><body><header><button class="dropdown-toggle">StageNow 5.4</button><ul class="dropdown-menu"><li>5.14</li></ul></header><h1>File Manager</h1><p>Transfers files onto the device.</p></body></html>';
    const shortRes = await admitOrQuarantineOfficialHtml({
      html: shortHeaderOnly,
      url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
      doc,
      auditStore,
      officialStore,
    });
    assert.equal(shortRes.admitted, false);
    assert.equal(shortRes.state, 'BODY_EDITION_MARKER_MISSING');
    assert.throws(
      () => captureOfficialDocument(shortHeaderOnly, 'https://techdocs.zebra.com/stagenow/5-4/csp/file/', doc),
      new RegExp(EDITION_MARKER_MISSING_ERROR)
    );

    // 2. Substantive header-dropdown page (>=400 prose chars) admits with HEADER_DROPDOWN_SUBSTANTIVE_PAGE
    const substantive = `<html><head><title>File Manager - StageNow 5.14</title></head><body><header><button class="dropdown-toggle">StageNow 5.14</button><ul class="dropdown-menu"><li>5.4</li></ul></header><h1>File Manager</h1><p>${'Target URI specifies file transfer parameters for StageNow XML provisioning profiles on Zebra Android mobile computers. '.repeat(8)}</p></body></html>`;
    const subRes = await admitOrQuarantineOfficialHtml({
      html: substantive,
      url: 'https://techdocs.zebra.com/stagenow/5-14/csp/file/',
      doc,
      auditStore,
      officialStore,
    });
    assert.equal(subRes.admitted, true);
    assert.equal(subRes.receipt.intakeMeta.editionMarkerSource, 'HEADER_DROPDOWN_SUBSTANTIVE_PAGE');
    assert.equal(subRes.receipt.intakeMeta.archiveRedirectNotice, false);

    // 3. Archive empty stub blocked symmetrically both via audit check and direct append (use fresh URL to avoid 2-digest conflict with step 1)
    const stubUrl = 'https://techdocs.zebra.com/stagenow/5-3/csp/file/';
    const emptyArchiveStub = `<html><head><title>StageNow 5.3</title><script>window.location="https://${ARCHIVE_TARGET_DOMAIN}/stagenow/5-3/";</script></head><body><header><button class="dropdown-toggle">StageNow 5.3</button></header><h2 id="redirecting-to-techdocs-archive-site">Redirecting to TechDocs archive site...</h2><p>TECHDOCS ARCHIVE</p></body></html>`;
    await assert.rejects(
      () => officialStore.append(emptyArchiveStub, stubUrl, doc),
      new RegExp(ARCHIVE_EMPTY_STUB_ERROR)
    );
    const stubQuarantine = await admitOrQuarantineOfficialHtml({
      html: emptyArchiveStub,
      url: stubUrl,
      doc,
      auditStore,
      officialStore,
    });
    assert.equal(stubQuarantine.admitted, false);
    assert.equal(stubQuarantine.state, 'ARCHIVE_REDIRECT_STUB');

    // 4. Legacy pre-0.61 receipt without intakeMetaDigest verifies intact and upgrades on append()
    const ehsHtml = `<html><head><title>EHS 2.8 Settings</title><script>window.location="https://${ARCHIVE_TARGET_DOMAIN}/ehs/2-8/";</script></head><body><header><button class="dropdown-toggle">EHS 2.8</button></header><h1>Settings</h1><p>${'Enterprise Home Screen settings allow admins to configure user mode and link removal safely. '.repeat(12)}</p></body></html>`;
    const fullReceipt = await receiptForOfficialHtml(ehsHtml, 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', doc);
    assert.equal(fullReceipt.intakeMeta.archiveRedirectNotice, true);
    const legacyReceipt = { ...fullReceipt };
    delete legacyReceipt.intakeMeta;
    delete legacyReceipt.intakeMetaDigest;

    const impRes = await officialStore.importReceipt(legacyReceipt);
    assert.equal(impRes.imported, true);
    // Re-appending full HTML must upgrade prior legacy row with intakeMetaDigest + archiveRedirectNotice: true!
    const upgraded = await officialStore.append(ehsHtml, 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', doc);
    assert.equal(upgraded.intakeMeta.archiveRedirectNotice, true);
    assert.ok(upgraded.intakeMetaDigest);

    // Tampering with intakeMeta.archiveRedirectNotice must fail verification
    const tampered = {
      ...fullReceipt,
      intakeMeta: { ...fullReceipt.intakeMeta, archiveRedirectNotice: false },
    };
    await assert.rejects(() => officialStore.importReceipt(tampered), /intakeMeta digest mismatch/);

    // 5. Legacy version audit receipt without archive fields verifies without mutating body
    const auditRec = auditVersionLabelHtml(ehsHtml, 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', doc);
    assert.equal(auditRec.archiveKind, 'ARCHIVE_REDIRECT_WITH_CONTENT');
    assert.equal(auditRec.state, 'PATH_CONTENT_VERSION_AGREE');
  } finally {
    auditStore.close();
    officialStore.close();
  }
});

test('forum URL /forum/<id>, case-sensitive EB/DW/SN aliases, reverse phrasing, and 3-state versionStatus', () => {
  assert.equal(
    normalizeForumUrl('https://developer.zebra.com/forum/25998/'),
    'https://developer.zebra.com/forum/25998'
  );
  assert.equal(
    normalizeForumUrl('https://developer.zebra.com/forum/25998#reply-1'),
    'https://developer.zebra.com/forum/25998'
  );
  assert.throws(() => normalizeForumUrl('https://developer.zebra.com/forum/25998?page=2'));

  // Lowercase "sn 1.2" must NOT match StageNow!
  assert.deepEqual(extractVersionMentions('Serial number sn 1.2 failed to boot.'), []);
  assert.deepEqual(extractVersionMentions('Using DW 15.0 and version 3.3.2.1 of EB.'), [
    { product: 'datawedge', version: '15.0' },
    { product: 'enterprise browser', version: '3.3.2.1' },
  ]);

  const doc = createMinimalDomDocument();
  const multiHtml = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">WT5400 scanner customization</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body"><p>Tried DW 13.0.325 and DW 11.4.505 on WT5400.</p></div></main>
    </article>`;
  const multiParsed = extractForumAuthorOnly(multiHtml, 'https://developer.zebra.com/forum/25998', doc);
  assert.equal(multiParsed.versionStatus, 'MULTIPLE_VERSIONS_NEEDS_SELECTION');
  assert.equal(multiParsed.versionMentions.length, 2);

  const tl = interpretReportedVersions({
    title: 'EB switch',
    authorQuestion: 'Previously we used EB 2.0. Currently we are testing version 3.3 of EB.',
    versionMentions: [
      { product: 'enterprise browser', version: '2.0' },
      { product: 'enterprise browser', version: '3.3' },
    ],
  });
  assert.equal(tl.state, 'EXPLICIT_CURRENT_AND_HISTORICAL_REPORTED_VERSIONS');
  assert.equal(tl.current.version, '3.3');

  const unknownHtml = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">Scanner issue</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body"><p>Serial number sn 1.2 fails randomly.</p></div></main>
    </article>`;
  assert.equal(
    extractForumAuthorOnly(unknownHtml, 'https://developer.zebra.com/forum/25999', doc).versionStatus,
    'VERSION_UNKNOWN'
  );
});

test('retriever target-page lock keeps getscannerstatus/#returnvalues and router refuses topicScore===0 fallback', async () => {
  const docA = {
    digest: 'a'.repeat(64),
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/registerfornotification/',
    product: 'datawedge',
    edition: '15.0',
    title: 'Register for Notification',
    blocks: [
      { tag: 'H1', text: 'Register for Notification', anchor: 'top' },
      { tag: 'H2', text: 'Return Values', anchor: 'returnvalues' },
      { tag: 'P', text: 'Notification callback extra payload documentation.' },
    ],
  };
  const docB = {
    digest: 'b'.repeat(64),
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/',
    product: 'datawedge',
    edition: '15.0',
    title: 'Get Scanner Status',
    blocks: [
      { tag: 'H1', text: 'Get Scanner Status', anchor: 'top' },
      { tag: 'H2', text: 'Return Values', anchor: 'returnvalues' },
      { tag: 'P', text: 'Returns a String of the name of the active DataWedge Profile EXTRA NAME com.symbol.datawedge.api.RESULT_SCANNER_STATUS.' },
    ],
  };

  const sel = selectIntentSections([docA, docB], 'GET_SCANNER_STATUS return values', 4);
  assert.equal(sel.sections[0].doc.url, docB.url);
  assert.equal(sel.sections[0].heading, 'Return Values');

  // Router must refuse unrelated Feature Demo fallback for ButtonBar1 query!
  const routes = routeAuthorCases(
    [
      {
        digest: 'f1',
        sourceUrl: 'https://developer.zebra.com/forum/1234',
        title: 'ButtonBar1 in EB 1.7',
        authorQuestion: 'How do I hide ButtonBar1 on the screen?',
        versionMentions: [{ product: 'enterprise browser', version: '1.7' }],
      },
    ],
    [],
    [
      {
        digest: 'fd',
        url: 'https://techdocs.zebra.com/enterprise-browser/1-7/guide/featuredemo/',
        edition: '1.7',
        product: 'enterprise-browser',
        title: 'Feature Demo',
        blocks: [{ tag: 'H1', text: 'Feature Demo' }, { tag: 'P', text: 'Barcode scanning walkthrough.' }],
      },
    ]
  );
  assert.equal(routes[0].candidateSources.length, 0);
  assert.equal(routes[0].state, 'NEEDS_MATCHING_PRODUCT_VERSION_SOURCE');

  // Same-minor-line patch match sets MINOR_LINE_PATCH + patchNote while keeping hasExactEditionEvidence === false
  const built = await buildHarnessCaseBatch(
    [
      {
        digest: 'p1'.padEnd(64, '0'),
        sourceUrl: 'https://developer.zebra.com/forum/5555',
        title: 'DataWedge 15.0.9 GET_SCANNER_STATUS return value',
        authorQuestion: 'Testing DW 15.0.9 GET_SCANNER_STATUS.',
        versionMentions: [{ product: 'datawedge', version: '15.0.9' }],
      },
    ],
    [],
    [docB],
    {
      ready: [{ url: docB.url, state: 'PATH_CONTENT_VERSION_AGREE', archiveKind: null }],
      conflicts: [],
    }
  );
  assert.equal(built.batch.length, 1);
  assert.equal(built.batch[0].evidenceMatchLevel, 'MINOR_LINE_PATCH');
  assert.equal(built.batch[0].hasExactEditionEvidence, false);
  assert.equal(isAdjudicableEvidence(built.batch[0]), true);
  assert.match(built.batch[0].patchNote, /Matched minor line 15\.0 for reported patch build 15\.0\.9/);
  assert.match(built.batch[0].edition, /matched 15\.0 minor line/);

  // Draft verifier attaches patchVerificationNote as sibling without mutating engineeringVerificationQuestion
  const origEngQ = 'Confirm actual runtime extra returned.';
  const draftCheck = verifyProposedRevisionDraft(
    {
      ...built.batch[0],
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    },
    {
      targetUrl: `${docB.url}#returnvalues`,
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile',
      proposedWording: 'Update return description to describe scanner status.',
      engineeringVerificationQuestion: origEngQ,
    },
    new Map([[docB.digest, docB]])
  );
  assert.equal(draftCheck.valid, true);
  assert.equal(draftCheck.draft.engineeringVerificationQuestion, origEngQ);
  assert.match(draftCheck.draft.patchVerificationNote, /Matched minor line 15\.0/);

  // CSV exporter formats minor-line patch matches in plain English (zero raw enum tokens)
  const csv = buildHarnessCsv({
    runId: 'run-patch-1',
    caseLedger: [
      {
        ...built.batch[0],
        finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
        proposedRevisionDraft: draftCheck.draft,
        humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
        answerability: 'PARTIAL',
        primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
        cautiousAnswer: 'Description appears copy-pasted.',
        missingContext: 'Verify patch 15.0.9.',
        gateReason: 'Both roles converged.',
      },
    ],
    humanReviews: [],
  });
  assert.ok(csv.includes('matched 15.0 minor line'));
  assert.equal(csv.includes('MINOR_LINE_PATCH_MATCH'), false);
});

test('5-branch gateReason eliminates bogus INSUFFICIENT diverged string and tracks schemaRepairedFrom', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();

  const forumHtml = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">EHS 2.8 settings question</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body"><p>Currently testing EHS 2.8 settings link removal behavior.</p></div></main>
    </article>`;
  const ehsHtml = `
    <html><head><title>EHS 2.8 Settings</title></head><body>
      <h1>Enterprise Home Screen 2.8</h1>
      <h2 id="linkremoval">Link Removal</h2>
      <p>To remove default web links in User Mode, delete link entries in enterprisehomescreen.xml.</p>
    </body></html>`;

  const orchestrator = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      const usr = body.messages[1].content;
      if (sys.includes('You are ANALYST')) {
        const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\n(?:Do NOT|Return ONLY)/)[1]);
        return new Response(
          JSON.stringify({
            model: DEFAULT_CAMPUS_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify([
                    {
                      id: cases[0].id,
                      humanFindApply: 'STATE_TROUBLESHOOTING_VERIFICATION',
                      answerability: 'INSUFFICIENT',
                      writerAction: 'INSUFFICIENT',
                      primaryTheme: 'STATE_TROUBLESHOOTING_VERIFICATION',
                      cautiousAnswer: 'Needs more info.',
                      missingContext: 'Runtime device build.',
                      claims: [],
                    },
                  ]),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (sys.includes('You are GOLDFISH_REVIEWER')) {
        const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\n(?:Do NOT|Return ONLY)/)[1]);
        return new Response(
          JSON.stringify({
            model: DEFAULT_CAMPUS_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify([
                    {
                      id: cases[0].id,
                      humanFindApply: 'INSUFFICIENT_EVIDENCE',
                      answerability: 'INSUFFICIENT',
                      writerAction: 'INSUFFICIENT',
                      primaryTheme: 'UNRESOLVED_EVIDENCE_GAP',
                      cautiousAnswer: 'Insufficient context.',
                      missingContext: 'Device config.',
                      claims: [],
                    },
                  ]),
                },
              },
            ],
          }),
          { status: 200 }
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
                  executiveSummary: 'Done.',
                  caseNarratives: wIn.cases.map((c) => ({
                    id: c.id,
                    writerGuidance: 'Verify.',
                    proposedRevisionDraft: null,
                  })),
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    },
  });

  const res = await orchestrator.startRun({
    goal: 'Test schema drift and gateReason',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    snapshotInputs: {
      forumSnapshots: [{ url: 'https://developer.zebra.com/forum/9010', html: forumHtml }],
      officialSnapshots: [{ url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', html: ehsHtml }],
    },
  });

  const c0 = res.caseLedger[0];
  assert.ok(!c0.gateReason.includes('diverged'));
  assert.match(c0.gateReason, /failed field validation/i);
  assert.equal(c0.analystAssessment.schemaValid, false);
  assert.deepEqual(c0.analystAssessment.schemaRepairedFrom, {
    field: 'humanFindApply',
    raw: 'STATE_TROUBLESHOOTING_VERIFICATION',
  });
});

test('HUMAN_DECISION_VALUES guards APPROVE_CANDIDATE without draft, REOPEN_DOC_REVIEW note length, and append-only RESET_TO_MODEL Undo', async () => {
  assert.ok(HUMAN_DECISION_VALUES.includes('REOPEN_DOC_REVIEW'));
  assert.ok(HUMAN_DECISION_VALUES.includes('RESET_TO_MODEL'));

  const idb = createMemoryIndexedDB();
  const store = await openHarnessRunStore(idb);
  try {
    const run = await store.createRun({
      runId: 'run-guard-1',
      goal: 'Test human decision guards',
      productScope: ['datawedge'],
      providerSnapshot: { presetId: 'campus_c3dgx0', baseUrl: 'https://example.invalid/v1', model: 'm', isExternalCloud: false },
      skillCatalogSha256: '0'.repeat(64),
      budget: { maxCases: 5, maxGateIterations: 1, maxModelCalls: 10 },
      inputs: { forumUrls: [], officialUrls: [], adHocQuestions: [] },
    });
    await store.mutateRun(run.runId, (draft) => {
      draft.caseLedger = [
        {
          id: 'C-NO-DRAFT',
          forum_url: 'https://developer.zebra.com/forum/1',
          questionSha256: 'q1',
          hasExactEditionEvidence: true,
          finalDisposition: 'NO_CHANGE_CANDIDATE',
          primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
          proposedRevisionDraft: null,
          evidence: [],
        },
        {
          id: 'C-WITH-DRAFT',
          forum_url: 'https://developer.zebra.com/forum/2',
          questionSha256: 'q2',
          hasExactEditionEvidence: true,
          finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
          primaryTheme: 'TASK_PATH_FINDABILITY',
          proposedRevisionDraft: {
            targetUrl: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/',
            originalExcerpt: 'Example excerpt',
            proposedWording: 'Proposed wording',
            engineeringVerificationQuestion: 'Verify?',
          },
          evidence: [{ id: 'E1', url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/', product: 'datawedge', sourceScope: 'EXACT_EDITION_CANDIDATE' }],
        },
      ];
    });

    // Cannot approve draftless case
    await assert.rejects(
      () => store.recordHumanReview(run.runId, { caseId: 'C-NO-DRAFT', decision: 'APPROVE_CANDIDATE' }),
      /without an adjudicable proposed revision draft/
    );

    // Legacy imported APPROVE_CANDIDATE on draftless case is blocked without phantom pattern
    const legacyEff = computeEffectiveCaseDisposition(
      {
        id: 'C-NO-DRAFT',
        hasExactEditionEvidence: true,
        finalDisposition: 'NO_CHANGE_CANDIDATE',
        primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
        proposedRevisionDraft: null,
      },
      [{ caseId: 'C-NO-DRAFT', decision: 'APPROVE_CANDIDATE', note: '' }]
    );
    assert.equal(legacyEff.humanReviewed, false);
    assert.equal(legacyEff.blockedApprovalReason, 'NO_PROPOSED_DRAFT');
    assert.equal(
      synthesizeCrossCasePatterns(
        [
          {
            id: 'C-NO-DRAFT',
            forum_url: 'https://developer.zebra.com/forum/1',
            questionSha256: 'q1',
            hasExactEditionEvidence: true,
            finalDisposition: 'NO_CHANGE_CANDIDATE',
            primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
            proposedRevisionDraft: null,
            evidence: [],
          },
        ],
        [{ caseId: 'C-NO-DRAFT', decision: 'APPROVE_CANDIDATE', note: '' }]
      ).patterns.length,
      0
    );

    // REOPEN_DOC_REVIEW requires >= 10 char note
    await assert.rejects(
      () => store.recordHumanReview(run.runId, { caseId: 'C-NO-DRAFT', decision: 'REOPEN_DOC_REVIEW', note: 'too short' }),
      /10 characters/
    );
    const reopened = await store.recordHumanReview(run.runId, {
      caseId: 'C-NO-DRAFT',
      decision: 'REOPEN_DOC_REVIEW',
      note: 'Saw contradicting behavior on TC58 build',
    });
    assert.equal(
      computeEffectiveCaseDisposition(reopened.caseLedger[0], reopened.humanReviews).effectiveDisposition,
      'UNRESOLVED'
    );

    // Undo appends RESET_TO_MODEL preserving audit history!
    const undone = await store.recordHumanReview(run.runId, {
      caseId: 'C-NO-DRAFT',
      decision: 'RESET_TO_MODEL',
      note: 'Undo click',
    });
    assert.equal(undone.humanReviews.length, 2);
    const afterUndo = computeEffectiveCaseDisposition(undone.caseLedger[0], undone.humanReviews);
    assert.equal(afterUndo.humanReviewed, false);
    assert.equal(afterUndo.effectiveDisposition, 'NO_CHANGE_CANDIDATE');
  } finally {
    store.close();
  }
});

test('8-rule doc-linter catches rules 5, 6, 7, 8, skips 4 rules on plain text, and preserves EOL guard & LOW markdown label', () => {
  // Plain text without URL/HTML runs exactly 4 checks and lists 4 skipped checks
  const plainRes = lintOfficialGuideText({
    bodyText: 'Return Values Returns a String of the name of the active DataWedge Profile EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"',
  });
  assert.equal(plainRes.checksRun, 4);
  assert.equal(plainRes.skippedChecks.length, 4);
  assert.ok(plainRes.findings.some((f) => f.ruleId === 'copy-pasted-return-mismatch' && f.severity === 'HIGH'));

  // Rule 6: EOL-guarded link suppressed; unguarded >= 2 major gap flagged
  const eolSafe = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/emdk-for-xamarin/9-0/guide/about/',
    linkRecords: [
      {
        href: 'https://techdocs.zebra.com/emdk-for-xamarin/4-0/guide/about/',
        context: 'Support terminated for Android Nougat devices; use older version 4.0 only for legacy apps.',
      },
    ],
  });
  assert.equal(eolSafe.findings.some((f) => f.ruleId === 'stale-older-edition-link'), false);

  const staleHit = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/output/intent/',
    linkRecords: [
      {
        href: 'https://techdocs.zebra.com/datawedge/11-0/guide/api/',
        context: 'See the API guide for details on profile switching.',
      },
    ],
  });
  assert.ok(staleHit.findings.some((f) => f.ruleId === 'stale-older-edition-link' && f.severity === 'MEDIUM'));

  // Rule 7: archive-redirect-stub (HTML)
  const stubHtml = `<html><head><title>StageNow 5.4</title><script>window.location="https://${ARCHIVE_TARGET_DOMAIN}/stagenow/5-4/";</script></head><body><h2>Redirecting to TechDocs archive site...</h2></body></html>`;
  const stubLint = lintOfficialGuideText(
    extractLintInputFromHtml(stubHtml, 'https://techdocs.zebra.com/stagenow/5-4/csp/file/')
  );
  assert.ok(stubLint.findings.some((f) => f.ruleId === 'archive-redirect-stub' && f.severity === 'HIGH'));

  // Rule 8a + 8b: type-declaration-mismatch (prose vs EXTRA TYPE + EXTRA NAME/TYPE vs get*Extra)
  const typeMismatch = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getdatawedgestatus/',
    bodyText:
      'Returns status as a string extra. EXTRA NAME: "com.symbol.datawedge.api.RESULT_GET_DATAWEDGE_STATUS" EXTRA TYPE: Bundle',
    codeSnippets: [
      'String status = intent.getStringExtra("com.symbol.datawedge.api.RESULT_GET_DATAWEDGE_STATUS");',
    ],
  });
  assert.equal(
    typeMismatch.findings.filter((f) => f.ruleId === 'type-declaration-mismatch').length,
    2
  );

  // Rule 3b: /latest/ page ignores same-product /latest/ and groups cross-product into 1 LOW advisory
  const latestPage = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/datawedge/latest/guide/about/',
    linkRecords: [
      { href: 'https://techdocs.zebra.com/datawedge/latest/guide/api/', context: 'Same product' },
      { href: 'https://techdocs.zebra.com/stagenow/latest/about/', context: 'Other product 1' },
      { href: 'https://techdocs.zebra.com/ehs/latest/guide/about/', context: 'Other product 2' },
    ],
  });
  assert.equal(latestPage.counts.medium, 0);
  assert.equal(latestPage.counts.low, 1);
  const md = formatLintReportMarkdown(latestPage);
  assert.ok(md.includes('[Advisory]'));
  assert.ok(!md.includes('Medium Priority'));
});

test('stripCommentsAndScripts keeps body HTML after unclosed <script> inside HTML comment and JS comment tokens', () => {
  const commentedScript =
    '<html><body><!-- <script> unclosed example --><main><p>Real body text survives safely.</p></main><script>var a = 1;</script></body></html>';
  const cleaned1 = stripCommentsAndScripts(commentedScript);
  assert.ok(cleaned1.includes('Real body text survives safely.'));
  assert.ok(!cleaned1.includes('var a = 1'));
  assert.ok(measureVisibleBodyTextLen(commentedScript) >= 'Real body text survives safely.'.length);

  const jsCommentLiteral =
    '<html><body><script>var open = "<!--";</script><main><p>Middle body text survives.</p></main><script>var close = "-->";</script></body></html>';
  const cleaned2 = stripCommentsAndScripts(jsCommentLiteral);
  assert.ok(cleaned2.includes('Middle body text survives.'));
  assert.ok(!cleaned2.includes('var open'));
  assert.ok(!cleaned2.includes('var close'));
});

test('GET_SCANNER_STATUS multi-block Return Values and Parameters preserve leading <p> and EXTRA NAME/TYPE lines', async () => {
  const doc = createMinimalDomDocument();
  const html = `
    <html><head><title>Get Scanner Status - DataWedge 15.0</title></head><body>
      <h1>Get Scanner Status</h1><p>DataWedge 15.0</p>
      <h3 id="parameters">Parameters</h3>
      <p><strong>ACTION</strong> [String]: "com.symbol.datawedge.api.ACTION"</p>
      <p><strong>EXTRA_DATA</strong> [String]: "com.symbol.datawedge.api.GET_SCANNER_STATUS"</p>
      <p><strong>EXTRA VALUE</strong>: Empty string</p>
      <h3 id="returnvalues">Return Values</h3>
      <p>Returns a String of the name of the active DataWedge Profile</p>
      <p><strong>EXTRA NAME</strong>: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"</p>
      <p><strong>EXTRA TYPE</strong> [String]: [ ] <strong>Possible values</strong>:</p>
      <ul>
        <li><strong>WAITING</strong> - Scanner is ready to be triggered</li>
        <li><strong>SCANNING</strong> - Scanner is emitting a scanner beam</li>
        <li><strong>IDLE</strong> - Scanner is in one of the following states: enabled but not yet in the waiting state, in the suspended state by an intent or disabled due to the hardware trigger</li>
        <li><strong>DISABLED</strong> - Scanner is disabled</li>
        <li><strong>CONNECTED</strong> - An external Bluetooth or serial scanner is connected</li>
        <li><strong>DISCONNECTED</strong> - The external scanner is disconnected</li>
      </ul>
    </body></html>`;
  const url = 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/';
  const receipt = await receiptForOfficialHtml(html, url, doc);
  const query =
    'GET_SCANNER_STATUS I am currently trying to implement GET_SCANNER_STATUS into my project and need help with an enabled scanner state.';
  const built = await buildHarnessCaseBatch(
    [
      {
        digest: 'g'.repeat(64),
        sourceUrl: 'urn:zebra-adhoc:ADHOC-real-dw-getstatus',
        adHocId: 'ADHOC-real-dw-getstatus',
        isAdHocQuestion: true,
        title: 'GET_SCANNER_STATUS',
        authorQuestion: query,
        versionMentions: [{ product: 'datawedge', version: '15.0' }],
      },
    ],
    [],
    [receipt],
    {
      ready: [{ url, state: 'PATH_CONTENT_VERSION_AGREE', archiveKind: null }],
      conflicts: [],
    }
  );
  assert.equal(built.batch.length, 1);
  const evReturn = built.batch[0].evidence.find((e) => e.sectionHeading === 'Return Values');
  assert.ok(evReturn, 'Expected Return Values evidence item');
  assert.ok(evReturn.facts.includes('Returns a String of the name of the active DataWedge Profile'));
  assert.ok(evReturn.facts.includes('EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"'));
  assert.ok(evReturn.facts.includes('EXTRA TYPE [String]'));
  assert.ok(evReturn.facts.includes('IDLE - Scanner is in one of the following states'));
  assert.equal(evReturn.truncated, false);
  assert.ok(Array.isArray(evReturn.excerptLocator.docBlockIndices));

  // Verify docBlockOffsets accurately resolves quotes from block 1 (EXTRA NAME) inside multi-block facts!
  const verifyRes = verifyCaseClaimsAgainstEvidence(
    built.batch[0],
    [
      {
        id: 'C1',
        text: 'The documented extra name is RESULT_SCANNER_STATUS.',
        citations: [
          {
            evidenceId: evReturn.id,
            quote: 'EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"',
          },
        ],
      },
    ],
    new Map([[receipt.digest, receipt]])
  );
  assert.equal(verifyRes.ok, true);
  assert.ok(verifyRes.verifiedClaims[0].citations[0].docBlockOffsets);
  assert.equal(
    receipt.blocks[verifyRes.verifiedClaims[0].citations[0].docBlockOffsets.docBlockIndex].text,
    'EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"'
  );

  // Oversized leading <p> (> 1100 chars) must still preserve opening summary AND EXTRA NAME/TYPE lines!
  const longLeadDoc = {
    digest: 'l'.repeat(64),
    url,
    product: 'datawedge',
    edition: '15.0',
    title: 'Long API Return Values',
    blocks: [
      { tag: 'H1', text: 'Get Scanner Status', anchor: 'top' },
      { tag: 'H3', text: 'Return Values', anchor: 'returnvalues' },
      { tag: 'P', text: 'Opening summary sentence. ' + 'Additional prose explaining lifecycle details. '.repeat(30) },
      { tag: 'P', text: 'EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"' },
      { tag: 'P', text: 'EXTRA TYPE: String' },
      { tag: 'LI', text: 'WAITING - Scanner is ready to be triggered' },
    ],
  };
  const longSel = selectIntentSections([longLeadDoc], 'GET_SCANNER_STATUS return values', 4);
  const rv = longSel.sections.find((s) => s.heading === 'Return Values');
  assert.ok(rv.excerpt.text.startsWith('Opening summary sentence.'));
  assert.ok(rv.excerpt.text.includes('EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"'));
  assert.ok(rv.excerpt.text.includes('EXTRA TYPE: String'));
  assert.equal(rv.excerpt.truncated, true);

  // Parameters section preserves ACTION, EXTRA_DATA, and EXTRA VALUE together
  const evParams = built.batch[0].evidence.find((e) => e.sectionHeading === 'Parameters');
  assert.ok(evParams, 'Expected Parameters evidence item');
  assert.ok(evParams.facts.includes('ACTION [String]'));
  assert.ok(evParams.facts.includes('EXTRA_DATA [String]'));
  assert.ok(evParams.facts.includes('EXTRA VALUE: Empty string'));
});

test('Goldfish prompt separates enum tables, tightens counterexampleFound, and QUALITY_GATE notes self-contradiction without weakening NO_CHANGE', async () => {
  assert.match(
    DOMAIN_SKILLS.GOLDFISH_REVIEWER.systemInstruction,
    /REFUTES the proposed documentation defect/
  );
  assert.match(
    DOMAIN_SKILLS.GOLDFISH_REVIEWER.systemInstruction,
    /NEVER set counterexampleFound: true to restate the defect/
  );
  assert.match(
    DOMAIN_SKILLS.GOLDFISH_REVIEWER.systemInstruction,
    /Do NOT put primaryTheme values like STATE_TROUBLESHOOTING_VERIFICATION in humanFindApply/
  );
  assert.match(
    DOMAIN_SKILLS.ANALYST.systemInstruction,
    /ENUM TABLE 1 — humanFindApply/
  );
  assert.match(
    DOMAIN_SKILLS.ANALYST.systemInstruction,
    /ENUM TABLE 2 — primaryTheme/
  );

  // Verify live prompt emitted to Goldfish includes both constraints and QUALITY_GATE flags self-contradiction
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();
  const forumHtml = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">EB 3.3 buttonBar1 casing</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body"><p>Currently testing EB 3.3 ButtonBar1 parameter in config.xml.</p></div></main>
    </article>`;
  const ebHtml = `
    <html><head><title>Enterprise Browser 3.3 ButtonBar1</title></head><body>
      <h1>Enterprise Browser 3.3</h1>
      <h2 id="buttonbar1">ButtonBar1</h2>
      <p>The buttonBar1 parameter configures the first custom button bar inside config.xml for Enterprise Browser apps.</p>
    </body></html>`;

  const capturedPrompts = {};
  const orchestrator = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      const usr = body.messages[1].content;
      if (sys.includes('You are ANALYST')) {
        capturedPrompts.analyst = usr;
        const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
        return new Response(
          JSON.stringify({
            model: DEFAULT_CAMPUS_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify([
                    {
                      id: cases[0].id,
                      humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
                      answerability: 'PARTIAL',
                      writerAction: 'REVIEW_CANDIDATE',
                      primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
                      cautiousAnswer: 'Casing differs between heading and parameter text.',
                      missingContext: 'Case sensitivity.',
                      claims: [
                        {
                          id: 'C1',
                          text: 'The parameter is written as buttonBar1 in prose.',
                          citations: [
                            {
                              evidenceId: cases[0].evidence[0].id,
                              quote: 'The buttonBar1 parameter configures the first custom button bar',
                            },
                          ],
                        },
                      ],
                    },
                  ]),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (sys.includes('You are GOLDFISH_REVIEWER')) {
        capturedPrompts.goldfish = usr;
        const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
        return new Response(
          JSON.stringify({
            model: DEFAULT_CAMPUS_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify([
                    {
                      id: cases[0].id,
                      humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
                      answerability: 'PARTIAL',
                      writerAction: 'REVIEW_CANDIDATE',
                      primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
                      counterexampleFound: true,
                      counterexampleNote: 'Docs use lowercase buttonBar1 while user wrote ButtonBar1.',
                      cautiousAnswer: 'Casing mismatch exists.',
                      missingContext: 'Runtime behavior.',
                      claims: [
                        {
                          id: 'G1',
                          text: 'The parameter is written as buttonBar1 in prose.',
                          citations: [
                            {
                              evidenceId: cases[0].evidence[0].id,
                              quote: 'The buttonBar1 parameter configures the first custom button bar',
                            },
                          ],
                        },
                      ],
                    },
                  ]),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (sys.includes('CLAIM_CRITIC')) {
        const nBatch = JSON.parse(usr.match(/JSON:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
        return new Response(
          JSON.stringify({
            model: DEFAULT_CAMPUS_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(
                    nBatch.map((nb) => ({
                      id: nb.id,
                      judgments: nb.statements.map((st) => ({
                        neutralId: st.neutralId,
                        verdict: 'SUPPORTED',
                        reason: 'Exact quote matches.',
                        citations: [
                          {
                            evidenceId: nb.evidence[0].id,
                            quote: 'The buttonBar1 parameter configures the first custom button bar',
                          },
                        ],
                      })),
                    }))
                  ),
                },
              },
            ],
          }),
          { status: 200 }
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
                  executiveSummary: 'Done.',
                  caseNarratives: wIn.cases.map((c) => ({
                    id: c.id,
                    writerGuidance: 'Review casing.',
                    proposedRevisionDraft: null,
                  })),
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    },
  });

  const res = await orchestrator.startRun({
    goal: 'Verify Goldfish prompt constraints and self-contradiction gate message',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    snapshotInputs: {
      forumSnapshots: [{ url: 'https://developer.zebra.com/forum/9011', html: forumHtml }],
      officialSnapshots: [{ url: 'https://techdocs.zebra.com/enterprise-browser/3-3/guide/buttonbar1/', html: ebHtml }],
    },
  });

  assert.match(capturedPrompts.analyst, /Do NOT put primaryTheme values like STATE_TROUBLESHOOTING_VERIFICATION in humanFindApply/);
  assert.match(capturedPrompts.goldfish, /Do NOT put primaryTheme values like STATE_TROUBLESHOOTING_VERIFICATION in humanFindApply/);
  assert.match(capturedPrompts.goldfish, /REFUTES the proposed documentation defect/);
  const c0 = res.caseLedger[0];
  assert.equal(c0.finalDisposition, 'UNRESOLVED');
  assert.match(c0.gateReason, /self-contradiction/i);
});

test('applyResolvedForumVersions validates product allowlist and version format on direct non-UI inputs', () => {
  const baseAuthor = {
    sourceUrl: 'https://developer.zebra.com/forum/25998',
    versionMentions: [],
    versionStatus: 'VERSION_UNKNOWN',
    versionInferredUnverified: true,
  };

  // Valid slug & integer version normalization
  const validSlug = applyResolvedForumVersions([baseAuthor], {
    'https://developer.zebra.com/forum/25998/': { product: 'datawedge', version: 'v15' },
  });
  assert.deepEqual(validSlug[0].versionMentions, [{ product: 'datawedge', version: '15.0' }]);
  assert.equal(validSlug[0].versionStatus, 'REPORTED_MENTION_REQUIRES_REVIEW');
  assert.equal(validSlug[0].versionInferredUnverified, false);

  // Valid canonical product name & 4-segment patch version
  const validCanon = applyResolvedForumVersions([baseAuthor], {
    'https://developer.zebra.com/forum/25998': { product: 'enterprise home screen', version: '3.3.2.1' },
  });
  assert.deepEqual(validCanon[0].versionMentions, [{ product: 'enterprise home screen', version: '3.3.2.1' }]);

  // Invalid product allowlist entry rejected (author left untouched)
  const badProd = applyResolvedForumVersions([baseAuthor], {
    'https://developer.zebra.com/forum/25998': { product: 'unapproved-product', version: '14.0' },
  });
  assert.equal(badProd[0].versionStatus, 'VERSION_UNKNOWN');
  assert.deepEqual(badProd[0].versionMentions, []);

  // Invalid version formats rejected (author left untouched)
  for (const badVer of ['latest', '14.0; drop', '1.2.3.4.5', '../14.0', '']) {
    const res = applyResolvedForumVersions([baseAuthor], {
      'https://developer.zebra.com/forum/25998': { product: 'datawedge', version: badVer },
    });
    assert.equal(res[0].versionStatus, 'VERSION_UNKNOWN', `Expected rejection for version "${badVer}"`);
  }

  // Array input ignored; skip: true removes author
  assert.equal(applyResolvedForumVersions([baseAuthor], []).length, 1);
  assert.equal(
    applyResolvedForumVersions([baseAuthor], {
      'https://developer.zebra.com/forum/25998': { skip: true },
    }).length,
    0
  );
});
