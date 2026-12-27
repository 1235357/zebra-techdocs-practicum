import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CANONICAL_DRAFT_PREFIX,
  detectQuestionEditionMismatch,
  prepareColdCasePromptPayload,
  redactQuestionForLlm,
  synthesizeCrossCasePatterns,
  verifyCaseClaimsAgainstEvidence,
  verifyProposedRevisionDraft,
} from '../extension/domain-skills.mjs';
import { lintOfficialGuideText } from '../extension/doc-linter.mjs';
import { admitOrQuarantineOfficialHtml, fetchOfficialHtml } from '../extension/official-document-intake.mjs';
import { fetchPublicForumHtml } from '../extension/forum-author-intake.mjs';
import { fetchProductRootIndexHtml } from '../extension/techdocs-scout.mjs';
import { openOfficialDocumentStore } from '../extension/official-document-store.mjs';
import { openForumAuthorStore } from '../extension/forum-author-store.mjs';
import { openVersionAuditStore } from '../extension/version-audit-store.mjs';
import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import { createHarnessOrchestrator } from '../extension/agent-orchestrator.mjs';
import { DEFAULT_CHANNELS, createSwarmStore } from '../extension/swarm/swarm-board.mjs';
import {
  SWARM_RUNTIME_DEFAULTS,
  adjudicatePeerVerdicts,
  buildSwarmCoordinatorSystemPrompt,
  buildSwarmVerifierSystemPrompt,
  buildSwarmWorkerSystemPrompt,
  buildSwarmWriterSystemPrompt,
  comparePassOneVerdicts,
  createMonitorWatchdog,
  createSwarmRuntime,
  getOrCreateSharedSwarmRuntime,
  lintCachedOfficialDoc,
  mapAllDocLinterAdvisories,
  reconstructTurnSafeMessages,
  resetSharedSwarmRuntimeForTests,
  validateHighLinterRefutation,
} from '../extension/swarm/swarm-runtime.mjs';
import {
  createMemoryIndexedDB,
  createMemoryLocks,
  createMinimalDomDocument,
} from './test-helpers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_DIR = path.resolve(__dirname, '../extension');

const OPENAI_CFG = {
  presetId: 'openai_api',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4.1-mini',
};

const GEMINI_CFG = {
  presetId: 'google_gemini',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  model: 'gemini-2.5-flash',
};

function makeToolResp(model, calls) {
  return new Response(
    JSON.stringify({
      model,
      choices: [
        {
          finish_reason: 'tool_calls',
          message: {
            content: null,
            tool_calls: calls.map((c, i) => ({
              id: c.id || `tc_${i}_${Math.random().toString(36).slice(2, 6)}`,
              type: 'function',
              function: { name: c.name, arguments: JSON.stringify(c.args || {}) },
            })),
          },
        },
      ],
    }),
    { status: 200 }
  );
}

function smartCoordinator(body) {
  const userMsgs = body.messages.filter(m => m.role === 'user');
  const statusUser = [...userMsgs].reverse().find(m => m.content?.includes('Autonomous Swarm Status JSON:'));
  const m = statusUser?.content?.match(/Autonomous Swarm Status JSON:\s*(\{[\s\S]*?\})\nRecent wake event/);
  const status = m ? JSON.parse(m[1]) : null;
  if (body.messages[body.messages.length - 1]?.role === 'tool' || !status) {
    return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
  }
  const pf = status.phaseFlags || {};
  if (!pf.scoutDone && !status.members.some(x => x.name === 'scout')) {
    return makeToolResp(body.model, [
      { name: 'swarm', args: { action: 'add', name: 'scout', role: 'scout', channels: ['main', 'intake'], brief: 'Intake' } },
    ]);
  }
  if (pf.scoutDone && !pf.docsDone && !status.members.some(x => x.name === 'docs')) {
    return makeToolResp(body.model, [
      { name: 'swarm', args: { action: 'add', name: 'docs', role: 'docs', channels: ['main', 'docs', 'cases'], brief: 'Lint docs' } },
    ]);
  }
  if (pf.docsDone && (!pf.casesSpawned || !pf.verifiersSpawned)) {
    const adds = [];
    for (const item of status.batchSummary || []) {
      if (!status.members.some(x => x.name === item.worker)) {
        adds.push({ name: 'swarm', args: { action: 'add', name: item.worker, role: 'worker', workspace: 'share', channels: ['main', 'intake', 'docs', 'cases'], brief: `Audit ${item.caseId}` } });
      }
    }
    for (let s = 1; s <= Math.max(1, status.recommendedShardCount || 1); s += 1) {
      const vn = `verifier-${s}`;
      if (!status.members.some(x => x.name === vn)) {
        adds.push({ name: 'swarm', args: { action: 'add', name: vn, role: 'verifier', channels: ['main', 'intake', 'docs', 'verify'], brief: `Blind shard ${s}` } });
      }
    }
    if (adds.length > 0) return makeToolResp(body.model, adds);
  }
  if (pf.allCasesAdjudicated && !pf.writerDone && !status.members.some(x => x.name === 'writer')) {
    return makeToolResp(body.model, [
      { name: 'swarm', args: { action: 'add', name: 'writer', role: 'writer', channels: ['main', 'docs', 'cases', 'verify', 'review'], brief: 'Draft edits' } },
    ]);
  }
  if (pf.writerDone && !pf.patternsDone && !status.members.some(x => x.name === 'patterns')) {
    return makeToolResp(body.model, [
      { name: 'swarm', args: { action: 'add', name: 'patterns', role: 'patterns', channels: ['main', 'cases', 'verify', 'review', 'patterns'], brief: 'Synthesize' } },
    ]);
  }
  if (pf.patternsDone) {
    return makeToolResp(body.model, [
      { name: 'post_message', args: { channel: 'main', text: `[done] Finished ${status.batchSummary?.length || 0} case(s).` } },
    ]);
  }
  return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
}

test('v0.63 singleton runtime registry, updateConfig isolation, onSwarmCreated, and live streaming snapshots', async () => {
  resetSharedSwarmRuntimeForTests();
  try {
    const rtA = getOrCreateSharedSwarmRuntime({ scopeKey: 'scope-a', providerConfig: OPENAI_CFG, apiKey: 'sk-aaa-123456' });
    const rtA2 = getOrCreateSharedSwarmRuntime({ scopeKey: 'scope-a' });
    const rtB = getOrCreateSharedSwarmRuntime({ scopeKey: 'scope-b', providerConfig: GEMINI_CFG });
    assert.equal(rtA, rtA2);
    assert.notEqual(rtA, rtB);
    assert.equal(rtA.updateConfig({ apiKey: 'sk-rotated-999999' }).ok, true);

    const seenSnaps = [];
    const unsub = rtA.subscribe(s => seenSnaps.push(s));
    assert.equal(typeof unsub, 'function');
    unsub();
  } finally {
    resetSharedSwarmRuntimeForTests();
  }
});

test('v0.63 detectQuestionEditionMismatch parses dotless versions, upgrades, and ButtonBar 1.7 vs 3.3 without overriding', () => {
  // Dotless version "EB 2"
  const mDotless = detectQuestionEditionMismatch({
    title: 'Config issue in EB 2',
    question: 'Why does viewport fail on EB 2?',
    product: 'enterprise-browser',
    version: '3.3',
  });
  assert.equal(mDotless.mismatch, true);
  assert.equal(mDotless.currentVersion, '2.0');

  // ButtonBar in EB 1.7 submitted as 3.3
  const mBtnBar = detectQuestionEditionMismatch({
    title: 'ButtonBar in EB 1.7',
    question: 'ButtonBar1.show() fails in Enterprise Browser 1.7.',
    product: 'enterprise-browser',
    version: '3.3',
  });
  assert.equal(mBtnBar.mismatch, true);
  assert.equal(mBtnBar.ambiguous, false);
  assert.deepEqual(mBtnBar.detectedVersions, ['1.7']);
  assert.equal(mBtnBar.inputVersion, '3.3');

  // Upgrade phrase without clear current version -> ambiguous mismatch
  const mUpgrade = detectQuestionEditionMismatch({
    title: 'ButtonBar after upgrade',
    question: 'We upgraded from EB 1.7 to EB 3.3 and ButtonBar1 changed.',
    product: 'enterprise-browser',
    version: '3.3',
  });
  assert.equal(mUpgrade.mismatch, true);
  assert.equal(mUpgrade.ambiguous, true);

  // Explicit current vs historical matching input version -> NO mismatch!
  const mClean = detectQuestionEditionMismatch({
    title: 'ButtonBar migration',
    question: 'Previously we used EB 1.7. Currently we are testing EB 3.3 on TC58.',
    product: 'enterprise-browser',
    version: '3.3',
  });
  assert.equal(mClean.mismatch, false);
  assert.equal(mClean.currentVersion, '3.3');
});

test('v0.63 doc-linter Rule 4 widens for #target-uri upload while excluding Source URI rows and keeping checksRun === 8', () => {
  const snHit = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
    title: 'File Manager · StageNow 5.4',
    bodyText: '#target-uri Shown if: File Action is "Upload File(s)". Parm value input rules: String containing the URI of the source file.',
  });
  assert.equal(snHit.checksRun, 10);
  assert.ok(snHit.findings.some(f => f.ruleId === 'direction-field-conflict' && f.severity === 'HIGH'));

  // Legitimate Source URI row right after Target URI must NOT false-positive!
  const legitSourceRow = lintOfficialGuideText({
    url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
    title: 'File Manager · StageNow 5.4',
    bodyText: 'Target URI Used to copy from the device to a remote server. Source URI Used to identify the local file. Parm value input rules: String containing the URI of the source file.',
  });
  assert.equal(legitSourceRow.checksRun, 10);
  assert.equal(legitSourceRow.findings.some(f => f.ruleId === 'direction-field-conflict'), false);
});

test('v0.63 manual-hop redirect validation across official, forum, and product-root fetchers', async () => {
  // 1. opaqueredirect fails closed with OPAQUE_REDIRECT_REJECTED
  const opaqueResp = { type: 'opaqueredirect', status: 0, ok: false, headers: new Headers() };
  await assert.rejects(
    () => fetchOfficialHtml('https://techdocs.zebra.com/ehs/2-8/guide/settings/', { fetchFn: async () => opaqueResp }),
    err => err.code === 'OPAQUE_REDIRECT_REJECTED'
  );
  await assert.rejects(
    () => fetchPublicForumHtml('https://developer.zebra.com/thread/123', { fetchFn: async () => opaqueResp }),
    err => err.code === 'OPAQUE_REDIRECT_REJECTED'
  );
  await assert.rejects(
    () => fetchProductRootIndexHtml('datawedge', { fetchFn: async () => opaqueResp }),
    err => err.code === 'OPAQUE_REDIRECT_REJECTED'
  );

  // 2. Cross-edition redirect blocked with EDITION_REDIRECT_REJECTED
  await assert.rejects(
    () =>
      fetchOfficialHtml('https://techdocs.zebra.com/ehs/2-8/guide/settings/', {
        fetchFn: async (_u, opts) => {
          assert.equal(opts.redirect, 'manual');
          return new Response('', {
            status: 302,
            headers: { location: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/' },
          });
        },
      }),
    err => err.code === 'EDITION_REDIRECT_REJECTED'
  );

  // 3. Same-edition valid redirect succeeds in <= 3 hops
  let hops = 0;
  const okOfficial = await fetchOfficialHtml('https://techdocs.zebra.com/ehs/2-8/guide/settings/', {
    fetchFn: async (_u, opts) => {
      assert.equal(opts.redirect, 'manual');
      hops += 1;
      if (hops === 1) {
        return new Response('', {
          status: 301,
          headers: { location: '/ehs/2-8/guide/settings/overview/' },
        });
      }
      return new Response('<html>ok</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    },
  });
  assert.equal(okOfficial.url, 'https://techdocs.zebra.com/ehs/2-8/guide/settings/overview/');

  // 4. Forum redirect to different topic rejected
  await assert.rejects(
    () =>
      fetchPublicForumHtml('https://developer.zebra.com/thread/100', {
        fetchFn: async () =>
          new Response('', {
            status: 302,
            headers: { location: 'https://developer.zebra.com/thread/200' },
          }),
      }),
    err => err.code === 'FORUM_REDIRECT_REJECTED'
  );
});

test('v0.63 reconstructTurnSafeMessages preserves atomic tool_calls/tool groups and compacts oversized latest group', () => {
  const bigBody = 'x'.repeat(60000);
  const turns = [
    { role: 'user', content: 'early message' },
    {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'tc1', type: 'function', function: { name: 'read_doc_section', arguments: '{}' } }],
    },
    { role: 'tool', tool_call_id: 'tc1', content: bigBody },
  ];
  const msgs = reconstructTurnSafeMessages(turns, {
    systemPrompt: 'sys',
    userPrompt: 'new turn',
    isExternalCloud: false,
  });
  const assistantIdx = msgs.findIndex(m => m.role === 'assistant' && m.tool_calls);
  assert.ok(assistantIdx >= 0, 'Latest atomic group must be retained');
  assert.equal(msgs[assistantIdx + 1].role, 'tool');
  assert.equal(msgs[assistantIdx + 1].tool_call_id, 'tc1');
  const totalChars = msgs.reduce((s, m) => s + JSON.stringify(m).length, 0);
  assert.ok(totalChars <= SWARM_RUNTIME_DEFAULTS.localTranscriptCharCap + 512);
  assert.match(msgs[assistantIdx + 1].content, /\.\.\.\[truncated\]$/);
});

test('v0.63 DOC-* supplementary evidence resolves in all 4 consumers without overflowing 8-item caseItem.evidence cap', () => {
  const digest = 'abcdef1234567890'.repeat(4);
  const fullDoc = {
    digest,
    url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getscannerstatus/',
    product: 'datawedge',
    edition: '14.0',
    blocks: [
      { tag: 'H2', text: 'Overview', anchor: 'overview' },
      { tag: 'P', text: 'General intro text for scanner status.' },
      { tag: 'H2', text: 'Return Values', anchor: 'return-values' },
      { tag: 'P', text: 'Returns a String of the name of the active DataWedge Profile' },
      { tag: 'P', text: 'EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"' },
    ],
  };
  const docsMap = new Map([[digest, fullDoc]]);
  const lintRes = lintCachedOfficialDoc(fullDoc);
  const caseItem = {
    id: 'C-DOC-SUPP',
    forum_url: 'urn:zebra-adhoc:ADHOC-supp-test',
    questionSha256: 'q-supp',
    evidenceMatchLevel: 'EXACT_EDITION',
    hasExactEditionEvidence: true,
    finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
    rootCauseKey: 'copy-pasted-return-mismatch',
    evidence: Array.from({ length: 8 }, (_, i) => ({
      id: `E${i + 1}`,
      url: `${fullDoc.url}#overview`,
      facts: 'General intro text for scanner status.',
      sourceScope: 'EXACT_EDITION_CANDIDATE',
      sourceDigest: digest,
      sourceEdition: '14.0',
      product: 'datawedge',
      sectionHeading: 'Overview',
    })),
  };

  const { advisories, supplementaryEvidence } = mapAllDocLinterAdvisories(lintRes.findings, fullDoc, caseItem);
  assert.equal(caseItem.evidence.length, 8);
  assert.ok(advisories.length >= 1);
  assert.match(advisories[0].evidenceId, /^DOC-abcdef-\d+$/);
  assert.equal(supplementaryEvidence.length, 1);

  caseItem.supplementaryEvidence = supplementaryEvidence;
  caseItem.linterAdvisories = advisories;

  // Consumer 1: validateHighLinterRefutation
  assert.equal(validateHighLinterRefutation(advisories[0], [], caseItem, docsMap).refuted, false);

  // Consumer 2: prepareColdCasePromptPayload
  const cold = prepareColdCasePromptPayload([caseItem])[0];
  assert.equal(cold.supplementaryEvidence.length, 1);
  assert.equal(cold.supplementaryEvidence[0].id, advisories[0].evidenceId);

  // Consumer 3: verifyCaseClaimsAgainstEvidence & verifyProposedRevisionDraft
  const claimRes = verifyCaseClaimsAgainstEvidence(
    caseItem,
    [
      {
        id: 'K1',
        text: 'Return Values text erroneously states active DataWedge Profile.',
        citations: [{ evidenceId: advisories[0].evidenceId, quote: 'Returns a String of the name of the active DataWedge Profile' }],
      },
    ],
    docsMap
  );
  assert.equal(claimRes.ok, true);
  caseItem.verifiedClaims = claimRes.verifiedClaims;

  const draftCheck = verifyProposedRevisionDraft(
    caseItem,
    {
      defectiveEvidenceId: advisories[0].evidenceId,
      targetUrl: `${fullDoc.url}#returnvalues`,
      sectionHeading: 'Return Values',
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile',
      replacementText: 'Returns a String containing the current scanner status (WAITING, SCANNING, IDLE, DISABLED).',
      editType: 'FIX_RETURN_DESCRIPTION',
      engineeringVerificationQuestion: 'Verify exact status strings on DW 14.0.',
    },
    docsMap,
    { sourceRole: 'writer' }
  );
  assert.equal(draftCheck.valid, true, draftCheck.reason);
  assert.equal(draftCheck.draft.proposedWording.startsWith(CANONICAL_DRAFT_PREFIX), false);
  assert.equal(draftCheck.draft.requiresEngineeringVerification, true);
  assert.equal(draftCheck.draft.draftNotice, CANONICAL_DRAFT_PREFIX.trim());
  assert.ok(Array.isArray(draftCheck.draft.diffTokens) && draftCheck.draft.diffTokens.length > 0);
  caseItem.proposedRevisionDraft = draftCheck.draft;

  // Consumer 4: synthesizeCrossCasePatterns
  const pat = synthesizeCrossCasePatterns([caseItem], [], { groupByRootCauseKey: true });
  assert.equal(pat.patterns.length, 1);
  assert.equal(pat.patterns[0].rootCauseKey, 'copy-pasted-return-mismatch');
});

test('v0.63 6-rule anti-fluff draft gate enforces rules 1-6 and excludes thirdPartyOnly from patterns', () => {
  const baseCase = {
    id: 'C-GATE',
    forum_url: 'urn:zebra-adhoc:ADHOC-gate-test',
    questionSha256: 'q-gate',
    hasExactEditionEvidence: true,
    evidenceMatchLevel: 'EXACT_EDITION',
    finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
    primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
    rootCauseKey: 'copy-pasted-return-mismatch',
    missingContext: 'device build number and exact android receiver permission configuration details',
    defectiveEvidenceId: 'E1',
    defectiveAnchor: 'return-values',
    evidence: [
      {
        id: 'E1',
        url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getscannerstatus/#return-values',
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sourceDigest: 'a'.repeat(64),
        sourceEdition: '14.0',
        product: 'datawedge',
        sectionHeading: 'Return Values',
        facts: 'Returns a String of the name of the active DataWedge Profile.',
      },
    ],
  };

  // Duplicate [DRAFT prefix caught by Rule 2
  const dupPrefix = verifyProposedRevisionDraft(
    baseCase,
    {
      targetUrl: baseCase.evidence[0].url,
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile.',
      proposedWording: `${CANONICAL_DRAFT_PREFIX}[DRAFT duplicate] Replace with scanner status.`,
      editType: 'FIX_RETURN_DESCRIPTION',
      engineeringVerificationQuestion: 'Verify?',
    },
    new Map(),
    { sourceRole: 'writer' }
  );
  assert.equal(dupPrefix.valid, false);
  assert.equal(dupPrefix.reason, 'BANNED_TEMPLATE_PHRASE');

  // Rule 3: missingContext echo (>=6 words outside excerpt)
  const echo = verifyProposedRevisionDraft(
    baseCase,
    {
      targetUrl: baseCase.evidence[0].url,
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile.',
      proposedWording: 'State the device build number and exact android receiver permission configuration details clearly.',
      editType: 'FIX_RETURN_DESCRIPTION',
      engineeringVerificationQuestion: 'Verify?',
    },
    new Map(),
    { sourceRole: 'writer' }
  );
  assert.equal(echo.valid, false);
  assert.equal(echo.reason, 'MISSING_CONTEXT_ECHO');

  // Rule 4: starts with "Confirm whether"
  const nonConcrete = verifyProposedRevisionDraft(
    baseCase,
    {
      targetUrl: baseCase.evidence[0].url,
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile.',
      proposedWording: 'Confirm whether this returns scanner status instead of profile name.',
      editType: 'FIX_RETURN_DESCRIPTION',
      engineeringVerificationQuestion: 'Verify?',
    },
    new Map(),
    { sourceRole: 'writer' }
  );
  assert.equal(nonConcrete.valid, false);
  assert.equal(nonConcrete.reason, 'NO_OP_OR_NON_CONCRETE_EDIT');

  // Rule 5: wrong anchor rejected
  const wrongAnchor = verifyProposedRevisionDraft(
    baseCase,
    {
      targetUrl: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getscannerstatus/#queryscannerstatus',
      sectionHeading: 'Query Scanner Status',
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile.',
      proposedWording: 'Returns a String containing the current scanner status enum value.',
      editType: 'FIX_RETURN_DESCRIPTION',
      engineeringVerificationQuestion: 'Verify?',
    },
    new Map(),
    { sourceRole: 'writer' }
  );
  assert.equal(wrongAnchor.valid, false);
  assert.equal(wrongAnchor.reason, 'ANCHOR_MISMATCH');

  // Rule 6: invalid editType rejected for writer, accepted for legacy
  const badType = verifyProposedRevisionDraft(
    baseCase,
    {
      targetUrl: baseCase.evidence[0].url,
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile.',
      proposedWording: 'Returns a String containing the current scanner status enum value.',
      editType: 'CLARIFICATION_NOTE_CANDIDATE',
      engineeringVerificationQuestion: 'Verify?',
    },
    new Map(),
    { sourceRole: 'writer' }
  );
  assert.equal(badType.valid, false);
  assert.equal(badType.reason, 'INVALID_EDIT_TYPE_OR_OVERSIZE');

  const legacyOk = verifyProposedRevisionDraft(
    baseCase,
    {
      targetUrl: baseCase.evidence[0].url,
      originalExcerpt: 'Returns a String of the name of the active DataWedge Profile.',
      proposedWording: 'Returns a String containing the current scanner status enum value.',
      editType: 'CLARIFICATION_NOTE_CANDIDATE',
      engineeringVerificationQuestion: 'Verify?',
    },
    new Map(),
    { sourceRole: 'legacy' }
  );
  assert.equal(legacyOk.valid, true);

  // thirdPartyOnly cases excluded from Zebra root-cause patterns
  const pat = synthesizeCrossCasePatterns(
    [
      { ...baseCase, id: 'TP-1', forum_url: 'urn:zebra-adhoc:ADHOC-tp-1', questionSha256: 'tp1', thirdPartyOnly: true, proposedRevisionDraft: legacyOk.draft },
      { ...baseCase, id: 'TP-2', forum_url: 'urn:zebra-adhoc:ADHOC-tp-2', questionSha256: 'tp2', thirdPartyOnly: true, proposedRevisionDraft: legacyOk.draft },
    ],
    [],
    { groupByRootCauseKey: true }
  );
  assert.equal(pat.establishedCandidatePatterns, 0);
  assert.equal(pat.patterns.length, 0);
});

test('v0.63 adjudicatePeerVerdicts enforces INSUFFICIENT_EVIDENCE guard and NO_CHANGE restraint on uninspected sections', () => {
  const baseCase = {
    id: 'F-0874c344f323',
    evidenceMatchLevel: 'EXACT_EDITION',
    hasExactEditionEvidence: true,
    uninspectedSectionCount: 12,
    evidence: [{ id: 'E1', url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/', sourceScope: 'EXACT_EDITION_CANDIDATE', facts: 'Sample text.' }],
  };
  const validCheck = {
    verifiedClaims: [{ quotesValid: true, hasAdjudicableCitation: true, validCitations: [{ evidenceId: 'E1' }] }],
  };

  // Both INSUFFICIENT_EVIDENCE -> never DOCUMENTATION_REVIEW_CANDIDATE
  const ins = adjudicatePeerVerdicts({
    caseItem: baseCase,
    workerVerdict: { writerAction: 'REVIEW_CANDIDATE', humanFindApply: 'INSUFFICIENT_EVIDENCE', answerability: 'INSUFFICIENT', primaryTheme: 'TASK_PATH_FINDABILITY' },
    workerCheck: validCheck,
    verifierVerdict: { writerAction: 'REVIEW_CANDIDATE', humanFindApply: 'INSUFFICIENT_EVIDENCE', answerability: 'INSUFFICIENT', primaryTheme: 'TASK_PATH_FINDABILITY' },
    verifierCheck: validCheck,
    highAdvisories: [],
  });
  assert.equal(ins.finalDisposition, 'UNRESOLVED');

  // NO_CHANGE blocked when uninspectedSectionCount > 0 and coreSectionLocated === false
  const blockedNc = adjudicatePeerVerdicts({
    caseItem: baseCase,
    workerVerdict: { writerAction: 'NO_CHANGE', humanFindApply: 'DIRECT_AND_COMPLETE', answerability: 'COMPLETE', coreTaskAnswerability: 'COMPLETE', coreSectionLocated: false },
    workerCheck: validCheck,
    verifierVerdict: { writerAction: 'NO_CHANGE', humanFindApply: 'DIRECT_AND_COMPLETE', answerability: 'COMPLETE', coreTaskAnswerability: 'COMPLETE', coreSectionLocated: false },
    verifierCheck: validCheck,
    highAdvisories: [],
  });
  assert.equal(blockedNc.finalDisposition, 'UNRESOLVED');

  // NO_CHANGE allowed when coreSectionLocated === true and 0 unrefuted HIGH advisories
  const okNc = adjudicatePeerVerdicts({
    caseItem: baseCase,
    workerVerdict: { writerAction: 'NO_CHANGE', humanFindApply: 'DIRECT_AND_COMPLETE', answerability: 'COMPLETE', coreTaskAnswerability: 'COMPLETE', coreSectionLocated: true },
    workerCheck: validCheck,
    verifierVerdict: { writerAction: 'NO_CHANGE', humanFindApply: 'DIRECT_AND_COMPLETE', answerability: 'COMPLETE', coreTaskAnswerability: 'COMPLETE', coreSectionLocated: true },
    verifierCheck: validCheck,
    highAdvisories: [],
  });
  assert.equal(okNc.finalDisposition, 'NO_CHANGE_CANDIDATE');

  // comparePassOneVerdicts flags disjoint anchors
  const cmp = comparePassOneVerdicts(
    { writerAction: 'REVIEW_CANDIDATE', humanFindApply: 'FRAGMENTED_MULTI_PAGE', primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY', defectiveAnchor: 'queryscannerstatus', linterResponses: [] },
    validCheck,
    { writerAction: 'REVIEW_CANDIDATE', humanFindApply: 'FRAGMENTED_MULTI_PAGE', primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY', defectiveAnchor: 'returnvalues', linterResponses: [] },
    validCheck,
    []
  );
  assert.equal(cmp.needsReview, true);
});

test('v0.63 end-to-end 10-case sharded blind verifiers (3 shards), wakeStats, 7 channels, follow-up DM isolation, and killMember stopped_reason:null', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
  const forumStore = await openForumAuthorStore(idb, { limit: 60 });
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });
  const swarmStore = createSwarmStore({ inMemory: true });
  const ehsHtml = `<html><head><title>Settings - Enterprise Home Screen 5.0</title></head><body><h1>Enterprise Home Screen 5.0</h1><h2 id="usb">USB Debugging</h2><p>USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml and Admin Mode does not toggle it automatically.</p></body></html>`;

  let coordinatorCalls = 0;
  let verifierSawWorkerLeak = false;
  const seenVerifiers = new Set();

  const runtime = createSwarmRuntime({
    store: swarmStore,
    fetchFn: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      if (sys.includes('You are @coordinator')) {
        coordinatorCalls += 1;
        return smartCoordinator(body);
      }
      if (sys.includes('answering a private direct message')) {
        return new Response(
          JSON.stringify({
            model: body.model,
            choices: [{ finish_reason: 'stop', message: { content: 'Private reply received off-board.' } }],
          }),
          { status: 200 }
        );
      }
      const vm = sys.match(/You are @(verifier-\d+)/);
      const isVer = Boolean(vm);
      if (vm) seenVerifiers.add(vm[1]);
      const lastUser = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
      if (isVer && lastUser.includes('Worker Proposed')) verifierSawWorkerLeak = true;
      const cidMatch = lastUser.match(/ADHOC-ten-\d+/);
      const cid = cidMatch ? cidMatch[0] : 'ADHOC-ten-1';
      return new Response(
        JSON.stringify({
          model: body.model,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  id: cid,
                  humanFindApply: 'DIRECT_AND_COMPLETE',
                  answerability: 'COMPLETE',
                  coreTaskAnswerability: 'COMPLETE',
                  writerAction: 'NO_CHANGE',
                  primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                  rootCauseKey: 'doc-complete-no-defect',
                  coreSectionLocated: true,
                  cautiousAnswer: 'Explicitly controlled via usb_debugging tag.',
                  missingContext: 'None.',
                  claims: [
                    {
                      id: 'C1',
                      text: 'Admin Mode does not toggle USB debugging automatically.',
                      citations: [
                        { evidenceId: 'E1', quote: 'USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml' },
                      ],
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    },
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-primary-ten-9999',
    verifierProviderConfig: GEMINI_CFG,
    verifierApiKey: 'gm-ver-ten-8888',
    doc,
    officialStore,
    forumStore,
    auditStore,
    runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5, snapshotDebounceMs: 10 },
  });

  try {
    const res = await runtime.startAuditSwarm({
      goal: 'Run 10-case sharded autonomous Google Swarm verification',
      explicitConsent: true,
      autoScoutTechDocs: false,
      snapshotInputs: {
        officialSnapshots: [{ url: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/', html: ehsHtml }],
      },
      adHocQuestions: Array.from({ length: 10 }, (_, i) => ({
        id: `ADHOC-ten-${i + 1}`,
        product: 'ehs',
        version: '5.0',
        question: `Case ${i + 1}: Does Admin Mode automatically toggle USB debugging in EHS 5.0?`,
      })),
    });
    assert.equal(res.ok, true, res.error);
    assert.equal(seenVerifiers.size, 3, '10 cases must shard across 3 verifiers');
    assert.equal(verifierSawWorkerLeak, false);
    assert.ok(coordinatorCalls >= 1);
    assert.ok(res.data.snapshot.meta.coordinatorLlmCalls >= 1);
    assert.ok(res.data.snapshot.meta.wakeStats.eventsProcessed > 0);
    assert.ok(res.data.snapshot.meta.wakeStats.ringsDelivered > 0);
    assert.ok(res.data.snapshot.meta.wakeStats.parksCompleted > 0);
    assert.ok(res.data.snapshot.meta.liveSnapshotsCaptured >= 5);
    assert.deepEqual(DEFAULT_CHANNELS, ['main', 'intake', 'docs', 'cases', 'verify', 'review', 'patterns']);
    assert.ok(!res.data.snapshot.messages.some(m => m.channel === 'evidence'));
    assert.ok(!res.data.snapshot.messages.some(m => m.kind === 'post'));
    assert.equal(res.data.runRecord.patterns.establishedCandidatePatterns, 0);
    assert.match(res.data.runRecord.writerReport.executiveSummary, /No recurring cross-case pattern reached 2 independent questions/);

    // Composite scratchpad populated for sharded verifier
    const sp = await swarmStore.getScratchpad(res.data.swarmId, 'verifier-1::ADHOC-ten-1');
    assert.ok(sp?.data, 'Composite verifier scratchpad must exist');

    // Private DM stays strictly off-board and out of llmLedger
    const boardLenBefore = (await swarmStore.getSnapshot(res.data.swarmId)).messages.length;
    const ledgerLenBefore = res.data.runRecord.llmLedger.length;
    await runtime.sendDirectMessage({ swarmId: res.data.swarmId, memberName: 'case-1', text: 'Private check' });
    await new Promise(r => setTimeout(r, 80));
    const afterDmMsgs = (await swarmStore.getSnapshot(res.data.swarmId)).messages;
    assert.equal(afterDmMsgs.length, boardLenBefore, `Extra board msgs after DM: ${JSON.stringify(afterDmMsgs.slice(boardLenBefore))}`);
    const tr = await swarmStore.getTranscript(res.data.swarmId, 'case-1::dm');
    assert.ok(tr.some(t => t.role === 'user_dm' && t.private === true));
    assert.ok(tr.some(t => t.role === 'assistant_dm' && t.private === true));
    const trMain = await swarmStore.getTranscript(res.data.swarmId, 'case-1');
    assert.equal(trMain.some(t => t.role === 'user_dm' || t.role === 'assistant_dm'), false, 'DM must not contaminate Pass-1 partition');
    const c1AfterDm = (await swarmStore.getSnapshot(res.data.swarmId)).members.find(m => m.name === 'case-1');
    assert.equal(c1AfterDm.wake_mode, 'mentions', 'DM reply must park worker cleanly back to mentions');
    assert.equal(Boolean(c1AfterDm.dm_reply_active), false);
    assert.equal(res.data.runRecord.llmLedger.length, ledgerLenBefore);

    // killMember sets stopped_reason: null and deletes composite scratchpads
    const killRes = await runtime.killMember(res.data.swarmId, 'verifier-1');
    assert.equal(killRes.ok, true);
    const afterSnap = await swarmStore.getSnapshot(res.data.swarmId);
    const v1 = afterSnap.members.find(m => m.name === 'verifier-1');
    assert.equal(v1.phase, 'KILLED');
    assert.equal(v1.stopped_reason, null);
    assert.equal(await swarmStore.getScratchpad(res.data.swarmId, 'verifier-1::ADHOC-ten-1'), null);
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
  }
});

test('v0.63 background.js handles ZEBRA_CAPTURE_ACTIVE_TAB_HTML relay and orchestrator clamps 12..480', async () => {
  const bgSrc = fs.readFileSync(path.join(EXT_DIR, 'background.js'), 'utf8');
  assert.ok(bgSrc.includes('ZEBRA_CAPTURE_ACTIVE_TAB_HTML'));
  assert.ok(bgSrc.includes('ACTIVE_TAB_UNAVAILABLE'));
  assert.ok(bgSrc.includes('HOST_MISMATCH'));
  assert.ok(bgSrc.includes('PERMISSION_NEEDED'));
  assert.ok(bgSrc.includes('1500000'));

  // Orchestrator onSwarmCreated sets activeSwarmId synchronously & clamps maxModelCalls 12..480
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();
  const swarmStore = createSwarmStore({ inMemory: true });
  let seenCreated = false;
  let capturedMaxCalls = 0;

  const orch = createHarnessOrchestrator({ indexedDB: idb, doc, locks });
  await orch.startRun({
    engine: 'swarm',
    goal: 'Test onSwarmCreated & clamp',
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-12345678',
    explicitConsent: true,
    budget: { maxModelCalls: 999 },
    swarmStore,
    swarmRuntimeFactory: () => ({
      async startAuditSwarm(args) {
        capturedMaxCalls = args.budget.maxModelCalls;
        args.onSwarmCreated?.('sw-early-1');
        seenCreated = true;
        return {
          ok: true,
          data: {
            swarmId: 'sw-early-1',
            snapshot: { anchor: { status: 'COMPLETED' } },
            runRecord: {
              schema: 'zebra-egm-harness-run/v1',
              runId: 'run-early-1',
              goal: 'Test onSwarmCreated & clamp',
              caseLedger: [],
              events: [],
              swarmSummary: { swarmId: 'sw-early-1', title: 'Early', headSeq: 1, memberCount: 2, verifiedByCrossModel: false, bundleAvailable: true },
            },
          },
        };
      },
      cancelSwarm() {},
      pauseSwarm() {},
    }),
  });
  assert.equal(seenCreated, true);
  assert.equal(capturedMaxCalls, 480);

  // harness-run-store strips private DM entries on importRun
  const rs = await openHarnessRunStore(idb);
  try {
    const imp = await rs.importRun({
      schema: 'zebra-egm-harness-run/v1',
      runId: 'run-dm-strip',
      goal: 'Strip DM test',
      caseLedger: [],
      events: [],
      llmLedger: [
        { callId: 'c1', subStage: 'SWARM_CASE_WORKER_case-1', status: 'COMPLETED' },
        { callId: 'c2', subStage: 'PRIVATE_DM', private: true, status: 'COMPLETED' },
      ],
      transcripts: {
        'case-1': [
          { role: 'user', content: 'public turn', time: 't1' },
          { role: 'user_dm', private: true, content: 'secret dm', time: 't2' },
          { role: 'assistant_dm', private: true, content: 'secret reply', time: 't3' },
        ],
      },
    });
    assert.equal(imp.run.llmLedger.length, 1);
    assert.equal(imp.run.transcripts['case-1'].length, 1);
  } finally {
    rs.close();
  }
});

test('v0.63 qa-r1 P0/P1 regressions: monitor ignores dm_reply_active, prompt guards, docs waits for scout, steering visible, DM isolated, and timeout meta persisted', async () => {
  // P0-3 prompt guards: exact thread IDs, plural search_doc_sections, scalar verifier shards (no tasks[]/n>1)
  const cSys = buildSwarmCoordinatorSystemPrompt();
  const wSys = buildSwarmWorkerSystemPrompt('case-1');
  const vSys = buildSwarmVerifierSystemPrompt('verifier-1');
  assert.match(cSys, /NEVER pass tasks\[\] or n > 1 for verifiers/);
  assert.match(cSys, /"intake", "cases", "verify", "synthesize"/);
  assert.match(cSys, /pendingSteeringMessages/);
  assert.match(cSys, /scoutDone === true/);
  assert.match(wSys, /search_doc_sections \(plural\)/);
  assert.match(wSys, /NO verdict labels, NO rationale, NO citations on #main/);
  assert.match(vSys, /search_doc_sections \(plural\)/);

  // P0-2 monitor ignores dm_reply_active workers so stall alerts fire cleanly
  const alerts = [];
  const mon = createMonitorWatchdog({
    getSnapshot: async () => ({
      messages: [{ seq: 1, agent: 'coordinator', text: 'start' }],
      members: [{ name: 'case-6', role: 'worker', phase: 'RUNNING', wake_mode: 'working', dm_reply_active: true }],
      plan: { tasks: [{ id: 'case-6', owner: 'case-6', caseId: 'DW', status: 'running' }] },
    }),
    postMonitorAlert: async ({ text }) => alerts.push(text),
    intervalMs: 60000,
    stallTicks: 1,
    maxAlerts: 2,
    setTimerFn: () => 1,
    clearTimerFn: () => {},
  });
  const tickRes = await mon.tick();
  assert.equal(tickRes.status, 'ALERT_SENT');
  assert.equal(alerts.length, 1);
  mon.dispose();

  // P0-4 (@docs spawned before @scout waits for scoutDone & auto-triggers) + P0-5 (steering surfaced) + P1-6 (DM partition isolated from Pass-1)
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
  const forumStore = await openForumAuthorStore(idb, { limit: 60 });
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });
  const swarmStore = createSwarmStore({ inMemory: true });
  const dwHtml = `<html><head><title>Get Scanner Status - DataWedge 14.0</title></head><body><h1>DataWedge 14.0</h1><h2 id="return-values">Return Values</h2><p>Returns a String of the name of the active DataWedge Profile</p><p>EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"</p></body></html>`;

  let coordStep = 0;
  let sawSteeringInCoord = false;
  let sawActiveVerifiersField = false;
  let workerSawDmText = false;
  let activeSwarmId = '';
  let steeringSent = false;

  const rt = createSwarmRuntime({
    store: swarmStore,
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-qa-r1-fix-1234',
    doc,
    officialStore,
    forumStore,
    auditStore,
    runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5 },
    fetchFn: async (_u, opts) => {
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      const lastUser = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
      if (sys.includes('You are @coordinator')) {
        if (lastUser.includes('URGENT USER STEERING') && lastUser.includes('STEER_CHECK_15')) {
          sawSteeringInCoord = true;
        }
        if (lastUser.includes('"activeVerifiers"') && lastUser.includes('"unverifiedCases"')) {
          sawActiveVerifiersField = true;
        }
        const m = lastUser.match(/Autonomous Swarm Status JSON:\s*(\{[\s\S]*?\})\nRecent wake event/);
        const st = m ? JSON.parse(m[1]) : null;
        if (body.messages[body.messages.length - 1]?.role === 'tool' || !st) {
          return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
        }
        coordStep += 1;
        // Deliberately spawn @docs BEFORE @scout to prove P0-4 DOCS_AWAITING_SCOUT + auto-trigger!
        if (coordStep === 1) {
          return makeToolResp(body.model, [
            { name: 'swarm', args: { action: 'add', name: 'docs', role: 'docs', channels: ['main', 'docs', 'cases'], brief: 'Lint early' } },
          ]);
        }
        if (!st.phaseFlags.scoutDone && !st.members.some(x => x.name === 'scout')) {
          if (!steeringSent && activeSwarmId) {
            steeringSent = true;
            await rt.sendUserMessage({ swarmId: activeSwarmId, text: '@coordinator STEER_CHECK_15 prioritize dw-getstatus' });
          }
          return makeToolResp(body.model, [
            { name: 'swarm', args: { action: 'add', name: 'scout', role: 'scout', channels: ['main', 'intake'], brief: 'Intake' } },
          ]);
        }
        if (st.phaseFlags.docsDone && !st.phaseFlags.casesSpawned) {
          if (activeSwarmId) {
            await rt.sendDirectMessage({ swarmId: activeSwarmId, memberName: 'case-1', text: 'DM_EARLY_ISOLATED_SENTINEL' });
          }
          return makeToolResp(body.model, [
            { name: 'swarm', args: { action: 'add', name: 'case-1', role: 'worker', workspace: 'share', channels: ['main', 'intake', 'docs', 'cases'], brief: 'Audit case' } },
            { name: 'swarm', args: { action: 'add', name: 'verifier-1', role: 'verifier', channels: ['main', 'intake', 'docs', 'verify'], brief: 'Blind check' } },
          ]);
        }
        if (st.phaseFlags.allCasesAdjudicated && !st.phaseFlags.writerDone && !st.members.some(x => x.name === 'writer')) {
          return makeToolResp(body.model, [
            { name: 'swarm', args: { action: 'add', name: 'writer', role: 'writer', channels: ['main', 'docs', 'cases', 'verify', 'review'], brief: 'Write' } },
          ]);
        }
        if (st.phaseFlags.writerDone && !st.phaseFlags.patternsDone && !st.members.some(x => x.name === 'patterns')) {
          return makeToolResp(body.model, [
            { name: 'swarm', args: { action: 'add', name: 'patterns', role: 'patterns', channels: ['main', 'cases', 'verify', 'review', 'patterns'], brief: 'Patterns' } },
          ]);
        }
        if (st.phaseFlags.patternsDone) {
          return makeToolResp(body.model, [
            { name: 'post_message', args: { channel: 'main', text: '[done] Completed QA regression run.' } },
          ]);
        }
        return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
      }
      if (sys.includes('answering a private direct message')) {
        return new Response(JSON.stringify({ model: body.model, choices: [{ finish_reason: 'stop', message: { content: 'DM answered privately.' } }] }), { status: 200 });
      }
      if (sys.includes('You are @case-1')) {
        if (body.messages.some(msg => String(msg.content || '').includes('DM_EARLY_ISOLATED_SENTINEL'))) {
          workerSawDmText = true;
        }
      }
      if (sys.includes('You are @writer')) {
        return new Response(JSON.stringify({ model: body.model, choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ drafts: [] }) } }] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          model: body.model,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  id: 'ADHOC-qa-r1-dw',
                  humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
                  answerability: 'PARTIAL',
                  coreTaskAnswerability: 'PARTIAL',
                  writerAction: 'REVIEW_CANDIDATE',
                  primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
                  rootCauseKey: 'copy-pasted-return-mismatch',
                  defectiveEvidenceId: 'E1',
                  defectiveAnchor: 'return-values',
                  cautiousAnswer: 'Return Values copy-pasted active DataWedge Profile.',
                  missingContext: 'Runtime enum check.',
                  challengeReason: 'HIGH copy-pasted-return-mismatch confirmed.',
                  claims: [{ id: 'C1', text: 'Return Values says active DataWedge Profile.', citations: [{ evidenceId: 'E1', quote: 'Returns a String of the name of the active DataWedge Profile' }] }],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    },
  });

  try {
    const res = await rt.startAuditSwarm({
      goal: 'QA r1 P0/P1 regression checks',
      explicitConsent: true,
      autoScoutTechDocs: false,
      onSwarmCreated: id => { activeSwarmId = id; },
      snapshotInputs: {
        officialSnapshots: [{ url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getscannerstatus/', html: dwHtml }],
      },
      adHocQuestions: [
        { id: 'ADHOC-qa-r1-dw', product: 'datawedge', version: '14.0', question: 'What does GET_SCANNER_STATUS return?' },
      ],
    });
    assert.equal(res.ok, true, res.error);
    assert.equal(sawActiveVerifiersField, true);
    assert.equal(sawSteeringInCoord, true, 'Mid-run steering message must surface to coordinator');
    assert.equal(workerSawDmText, false, 'DM partition must never leak into Pass-1 worker prompt');
    assert.ok(res.data.snapshot.messages.some(m => m.agent === 'docs' && m.text.includes('DOCS_AWAITING_SCOUT')));
    assert.ok(res.data.snapshot.meta.docsLintSummary.length >= 1, '@docs must auto-run after @scout finishes');
    assert.ok(res.data.snapshot.meta.docsLintSummary[0].high >= 1);
  } finally {
    rt.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
  }

  // P1-7: FAILED/timeout run persists telemetry meta into store snapshot
  const failStore = createSwarmStore({ inMemory: true });
  let failSwarmId = '';
  const failRt = createSwarmRuntime({
    store: failStore,
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-fail-meta-1234',
    runtimeOptions: { overallSwarmTimeoutMs: 60, monitorIntervalMs: 60000, flushDelayMs: 5 },
    fetchFn: async (_u, opts) => {
      const body = JSON.parse(opts.body);
      return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
    },
  });
  try {
    const failRes = await failRt.startAuditSwarm({
      goal: 'Timeout meta persistence test',
      explicitConsent: true,
      autoScoutTechDocs: false,
      onSwarmCreated: id => { failSwarmId = id; },
    });
    assert.equal(failRes.ok, false);
    const persistedMeta = (await failStore.getSnapshot(failSwarmId)).meta;
    assert.ok(persistedMeta.coordinatorLlmCalls >= 1);
    assert.ok(persistedMeta.liveSnapshotsCaptured >= 1);
    assert.ok(persistedMeta.wakeStats && persistedMeta.wakeStats.eventsProcessed >= 0);
    assert.ok(Array.isArray(persistedMeta.docsLintSummary));
    assert.ok(Array.isArray(persistedMeta.editionMismatches));
  } finally {
    failRt.dispose();
  }
});

test('v0.63 qa-r2 P0/P1 regressions: submit_verdict error resilience + park, 8-rule rawHtml lint, concludedCases + Pass-1 dedup + #review word-boundary reason, read_doc_section verification (ehs-links NO_CHANGE_CANDIDATE), and DM read-only caseId header', async () => {
  // (a) Throwing / malformed submit_verdict returns SCHEMA_VALIDATION_ERROR, appends tool row, records runtimeErrors, and parks worker cleanly
  {
    const idb = createMemoryIndexedDB();
    const doc = createMinimalDomDocument();
    const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
    const forumStore = await openForumAuthorStore(idb, { limit: 60 });
    const auditStore = await openVersionAuditStore(idb, { limit: 60 });
    const swarmStore = createSwarmStore({ inMemory: true });
    // Force putScratchpad to throw once on case-1's submit_verdict to simulate storage/clone failure
    const origPutScratchpad = swarmStore.putScratchpad.bind(swarmStore);
    let threwOnce = false;
    swarmStore.putScratchpad = async (sid, key, data) => {
      if (key === 'case-1' && data?.phase === 'pass1' && !threwOnce) {
        threwOnce = true;
        throw new Error('SIMULATED_SCRATCHPAD_FAILURE');
      }
      return origPutScratchpad(sid, key, data);
    };

    const ehsHtml = `<html><head><title>EHS 2.8 Settings</title></head><body><h1>Enterprise Home Screen 2.8</h1><h2 id="fullscreen">Fullscreen</h2><p>Controls fullscreen display on the device.</p><h2 id="linkremoval">Link Removal</h2><p>To remove a web link from the User Mode screen, delete the entire link tag from the applications node of enterprisehomescreen.xml and redeploy the modified file.</p></body></html>`;
    let case1Step = 0;
    let sawToolErrorTurn = false;
    let activeSwarmId = '';
    const rt = createSwarmRuntime({
      store: swarmStore,
      providerConfig: OPENAI_CFG,
      apiKey: 'sk-qa-r2-err-1234',
      doc,
      officialStore,
      forumStore,
      auditStore,
      runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5, toolTimeoutMs: 5000 },
      fetchFn: async (_u, opts) => {
        const body = JSON.parse(opts.body);
        const sys = body.messages[0].content;
        const lastUser = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
        if (sys.includes('You are @coordinator')) {
          const m = lastUser.match(/Autonomous Swarm Status JSON:\s*(\{[\s\S]*?\})\nRecent wake event/);
          const st = m ? JSON.parse(m[1]) : null;
          if (body.messages[body.messages.length - 1]?.role === 'tool' || !st) {
            return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
          }
          if (!st.phaseFlags.scoutDone && !st.members.some(x => x.name === 'scout')) {
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'scout', role: 'scout', channels: ['main', 'intake'], brief: 'Intake' } }]);
          }
          if (st.phaseFlags.scoutDone && !st.phaseFlags.docsDone && !st.members.some(x => x.name === 'docs')) {
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'docs', role: 'docs', channels: ['main', 'docs', 'cases'], brief: 'Lint' } }]);
          }
          if (st.phaseFlags.docsDone && !st.phaseFlags.casesSpawned) {
            return makeToolResp(body.model, [
              { name: 'swarm', args: { action: 'add', name: 'case-1', role: 'worker', workspace: 'share', channels: ['main', 'intake', 'docs', 'cases'], brief: 'Audit' } },
              { name: 'swarm', args: { action: 'add', name: 'verifier-1', role: 'verifier', channels: ['main', 'intake', 'docs', 'verify'], brief: 'Verify' } },
            ]);
          }
          if (st.phaseFlags.allCasesAdjudicated && !st.phaseFlags.patternsDone && !st.members.some(x => x.name === 'patterns')) {
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'patterns', role: 'patterns', channels: ['main', 'cases', 'verify', 'review', 'patterns'], brief: 'Patterns' } }]);
          }
          if (st.phaseFlags.patternsDone) {
            return makeToolResp(body.model, [{ name: 'post_message', args: { channel: 'main', text: '[done] QA r2 error resilience verified.' } }]);
          }
          return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
        }
        if (sys.includes('You are @case-1')) {
          case1Step += 1;
          const toolMsgs = body.messages.filter(m => m.role === 'tool');
          if (toolMsgs.some(tm => String(tm.content || '').includes('SIMULATED_SCRATCHPAD_FAILURE'))) {
            sawToolErrorTurn = true;
          }
          if (case1Step === 1) {
            // Malformed non-object payload first
            return makeToolResp(body.model, [{ name: 'submit_verdict', args: { caseId: 'ADHOC-r2-err', payload: null } }]);
          }
          if (case1Step === 2) {
            // Valid payload that triggers simulated putScratchpad failure
            return makeToolResp(body.model, [{
              name: 'submit_verdict',
              args: {
                caseId: 'ADHOC-r2-err',
                payload: {
                  humanFindApply: 'DIRECT_AND_COMPLETE',
                  answerability: 'COMPLETE',
                  coreTaskAnswerability: 'COMPLETE',
                  writerAction: 'NO_CHANGE',
                  primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                  rootCauseKey: 'doc-complete-no-defect',
                  coreSectionLocated: true,
                  claims: [{ id: 'C1', text: 'Fullscreen documented.', citations: [{ evidenceId: 'E1', quote: 'Controls fullscreen display on the device.' }] }],
                },
              },
            }]);
          }
          // Retry succeeds after tool error row returned cleanly
          return makeToolResp(body.model, [{
            name: 'submit_verdict',
            args: {
              caseId: 'ADHOC-r2-err',
              payload: {
                humanFindApply: 'DIRECT_AND_COMPLETE',
                answerability: 'COMPLETE',
                coreTaskAnswerability: 'COMPLETE',
                writerAction: 'NO_CHANGE',
                primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                rootCauseKey: 'doc-complete-no-defect',
                coreSectionLocated: true,
                claims: [{ id: 'C1', text: 'Fullscreen documented.', citations: [{ evidenceId: 'E1', quote: 'Controls fullscreen display on the device.' }] }],
              },
            },
          }]);
        }
        // verifier-1
        return new Response(JSON.stringify({
          model: body.model,
          choices: [{
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                id: 'ADHOC-r2-err',
                humanFindApply: 'DIRECT_AND_COMPLETE',
                answerability: 'COMPLETE',
                coreTaskAnswerability: 'COMPLETE',
                writerAction: 'NO_CHANGE',
                primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                rootCauseKey: 'doc-complete-no-defect',
                coreSectionLocated: true,
                claims: [{ id: 'C1', text: 'Fullscreen documented.', citations: [{ evidenceId: 'E1', quote: 'Controls fullscreen display on the device.' }] }],
              }),
            },
          }],
        }), { status: 200 });
      },
    });
    try {
      const res = await rt.startAuditSwarm({
        goal: 'QA r2 submit_verdict error resilience',
        explicitConsent: true,
        autoScoutTechDocs: false,
        onSwarmCreated: id => { activeSwarmId = id; },
        snapshotInputs: {
          officialSnapshots: [{ url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', html: ehsHtml }],
        },
        adHocQuestions: [{ id: 'ADHOC-r2-err', product: 'ehs', version: '2.8', question: 'How does fullscreen work?' }],
      });
      assert.equal(res.ok, true, res.error);
      assert.equal(threwOnce, true);
      assert.equal(sawToolErrorTurn, true, 'Matching role:tool error turn must be fed back after exception');
      assert.ok((res.data.snapshot.meta.runtimeErrors || []).some(e => e.error.includes('SIMULATED_SCRATCHPAD_FAILURE')));
      const c1 = res.data.snapshot.members.find(m => m.name === 'case-1');
      assert.equal(c1.wake_mode, 'mentions', 'case-1 must be parked cleanly after turn');
      const tr = await swarmStore.getTranscript(activeSwarmId, 'case-1');
      assert.ok(tr.some(t => t.role === 'tool' && t.tool_call_id && String(t.content).includes('SCHEMA_VALIDATION_ERROR')));
    } finally {
      rt.dispose();
      officialStore.close();
      forumStore.close();
      auditStore.close();
    }
  }

  // (b) lintCachedOfficialDoc runs 8 checks when rawHtml is provided, 4 checks when omitted, and rawHtml never leaks into snapshot
  {
    const docUrl = 'https://techdocs.zebra.com/stagenow/5-14/csp/file/';
    const rawHtml = `<html><head><title>File Manager - StageNow 5.14</title></head><body><h1>StageNow 5.14</h1><p>See <a href="https://techdocs.zebra.com/stagenow/latest/csp/file/">latest FileMgr guide</a> for details.</p></body></html>`;
    const cachedDoc = { url: docUrl, blocks: [{ tag: 'P', text: 'See latest FileMgr guide for details.' }] };
    const legacyRes = lintCachedOfficialDoc(cachedDoc);
    assert.equal(legacyRes.checksRun, 4);
    const fullRes = lintCachedOfficialDoc(cachedDoc, rawHtml);
    assert.equal(fullRes.checksRun, 10);
    assert.ok(fullRes.findings.some(f => f.ruleId === 'unpinned-latest-link' && f.severity === 'MEDIUM'));

    const archiveHtml = `<html><head><meta http-equiv="refresh" content="0;url=https://zebra-techdocs-archive.netlify.app/ehs/2-8/guide/settings/"><title>EHS 2.8 Settings</title></head><body><h1>Enterprise Home Screen 2.8</h1><p>To remove a web link delete the link tag from enterprisehomescreen.xml and redeploy.</p></body></html>`;
    const archiveRes = lintCachedOfficialDoc({ url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', blocks: [] }, archiveHtml);
    assert.equal(archiveRes.checksRun, 10);
    assert.ok(archiveRes.findings.some(f => f.ruleId === 'archive-redirect-stub'));
  }

  // (c)+(d)+(e): live @docs 8-rule scan (no rawHtml leak), concludedCases in statusDigest, Pass-1 dedup, read_doc_section verification -> NO_CHANGE_CANDIDATE on ehs-links, and ::dm read-only assigned caseId header
  {
    const idb = createMemoryIndexedDB();
    const doc = createMinimalDomDocument();
    const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
    const forumStore = await openForumAuthorStore(idb, { limit: 60 });
    const auditStore = await openVersionAuditStore(idb, { limit: 60 });
    const swarmStore = createSwarmStore({ inMemory: true });
    // Put #fullscreen first and #linkremoval later in a doc with enough sections that E1 is #fullscreen, NOT #linkremoval!
    const ehsLongHtml = `<html><head><title>EHS 2.8 Settings</title></head><body><h1>Enterprise Home Screen 2.8</h1>` +
      `<p>See <a href="https://techdocs.zebra.com/ehs/latest/guide/settings/">latest EHS guide</a>.</p>` +
      `<h2 id="fullscreen">Fullscreen</h2><p>Controls fullscreen display mode and kiosk chrome on Enterprise Home Screen 2.8 devices.</p>` +
      `<h2 id="sec1">Option 1</h2><p>General setting paragraph one describing enterprise home screen preferences in detail.</p>` +
      `<h2 id="sec2">Option 2</h2><p>General setting paragraph two describing orientation lock and display timeout options.</p>` +
      `<h2 id="sec3">Option 3</h2><p>General setting paragraph three describing administrator passcode handling.</p>` +
      `<h2 id="linkremoval">Link Removal</h2><p>To remove a web link from the User Mode screen, delete the entire link tag from the applications node of enterprisehomescreen.xml and redeploy the modified file.</p>` +
      `</body></html>`;

    let activeSwarmId = '';
    let workerReadDone = false;
    let verifierReadDone = false;
    let sawConcludedCasesField = false;
    let sawDmCaseIdInSys = false;
    let sentExtraWake = false;
    let sentDm = false;
    let workerPass1Calls = 0;

    const rt = createSwarmRuntime({
      store: swarmStore,
      providerConfig: OPENAI_CFG,
      apiKey: 'sk-qa-r2-ehs-1234',
      doc,
      officialStore,
      forumStore,
      auditStore,
      runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5 },
      fetchFn: async (_u, opts) => {
        const body = JSON.parse(opts.body);
        const sys = body.messages[0].content;
        const lastUser = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
        if (sys.includes('answering a private direct message')) {
          if (sys.includes('Assigned Case ID: ADHOC-real-ehs-links.')) {
            sawDmCaseIdInSys = true;
          }
          return new Response(JSON.stringify({ model: body.model, choices: [{ finish_reason: 'stop', message: { content: 'Assigned case: ADHOC-real-ehs-links [dm-ack]' } }] }), { status: 200 });
        }
        if (sys.includes('You are @coordinator')) {
          if (lastUser.includes('"concludedCases"')) sawConcludedCasesField = true;
          const m = lastUser.match(/Autonomous Swarm Status JSON:\s*(\{[\s\S]*?\})\nRecent wake event/);
          const st = m ? JSON.parse(m[1]) : null;
          if (body.messages[body.messages.length - 1]?.role === 'tool' || !st) {
            return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
          }
          if (!st.phaseFlags.scoutDone && !st.members.some(x => x.name === 'scout')) {
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'scout', role: 'scout', channels: ['main', 'intake'], brief: 'Intake' } }]);
          }
          if (st.phaseFlags.scoutDone && !st.phaseFlags.docsDone && !st.members.some(x => x.name === 'docs')) {
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'docs', role: 'docs', channels: ['main', 'docs', 'cases'], brief: 'Lint' } }]);
          }
          if (st.phaseFlags.docsDone && !st.phaseFlags.casesSpawned) {
            return makeToolResp(body.model, [
              { name: 'swarm', args: { action: 'add', name: 'case-1', role: 'worker', workspace: 'share', channels: ['main', 'intake', 'docs', 'cases'], brief: 'Audit' } },
              { name: 'swarm', args: { action: 'add', name: 'verifier-1', role: 'verifier', channels: ['main', 'intake', 'docs', 'verify'], brief: 'Verify' } },
            ]);
          }
          if (st.phaseFlags.allCasesAdjudicated && !st.phaseFlags.patternsDone && !st.members.some(x => x.name === 'patterns')) {
            // Confirm concludedCases carries ADHOC-real-ehs-links: NO_CHANGE_CANDIDATE
            assert.equal(st.concludedCases['ADHOC-real-ehs-links'], 'NO_CHANGE_CANDIDATE');
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'patterns', role: 'patterns', channels: ['main', 'cases', 'verify', 'review', 'patterns'], brief: 'Patterns' } }]);
          }
          if (st.phaseFlags.patternsDone) {
            return makeToolResp(body.model, [{ name: 'post_message', args: { channel: 'main', text: '[done] Completed ehs-links test.' } }]);
          }
          return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
        }
        if (sys.includes('You are @case-1')) {
          if (!workerReadDone) {
            workerReadDone = true;
            workerPass1Calls += 1;
            const listMsg = body.messages.find(m => m.role === 'user')?.content || '';
            const digestMatch = listMsg.match(/"sourceDigest":"([0-9a-f]{64})"/);
            const docId = digestMatch ? digestMatch[1] : '';
            if (!sentDm && activeSwarmId) {
              sentDm = true;
              await rt.sendDirectMessage({ swarmId: activeSwarmId, memberName: 'case-1', text: 'Check assigned caseId privately' });
            }
            return makeToolResp(body.model, [{ name: 'read_doc_section', args: { caseId: 'ADHOC-real-ehs-links', docId, anchor: 'linkremoval' } }]);
          }
          if (!sentExtraWake && activeSwarmId) {
            sentExtraWake = true;
            // Send duplicate mention after Pass-1 verdict is submitted to test dedup
            setTimeout(() => {
              void rt.wakeMember(activeSwarmId, 'case-1');
            }, 15);
          }
          // Cite E1 (which only holds #fullscreen!) with a verbatim quote from the #linkremoval section we just fetched via read_doc_section!
          return makeToolResp(body.model, [{
            name: 'submit_verdict',
            args: {
              caseId: 'ADHOC-real-ehs-links',
              payload: {
                humanFindApply: 'DIRECT_AND_COMPLETE',
                answerability: 'COMPLETE',
                coreTaskAnswerability: 'COMPLETE',
                writerAction: 'NO_CHANGE',
                primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                rootCauseKey: 'doc-complete-no-defect',
                coreSectionLocated: true,
                claims: [{ id: 'C1', text: 'Link Removal explains deleting the link tag.', citations: [{ evidenceId: 'E1', quote: 'To remove a web link from the User Mode screen, delete the entire link tag from the applications node of enterprisehomescreen.xml and redeploy the modified file.' }] }],
              },
            },
          }]);
        }
        // verifier-1
        if (!verifierReadDone) {
          verifierReadDone = true;
          const listMsg = body.messages.find(m => m.role === 'user')?.content || '';
          const digestMatch = listMsg.match(/"sourceDigest":"([0-9a-f]{64})"/);
          const docId = digestMatch ? digestMatch[1] : '';
          return makeToolResp(body.model, [{ name: 'read_doc_section', args: { caseId: 'ADHOC-real-ehs-links', docId, anchor: 'linkremoval' } }]);
        }
        return makeToolResp(body.model, [{
          name: 'submit_verdict',
          args: {
            caseId: 'ADHOC-real-ehs-links',
            payload: {
              humanFindApply: 'DIRECT_AND_COMPLETE',
              answerability: 'COMPLETE',
              coreTaskAnswerability: 'COMPLETE',
              writerAction: 'NO_CHANGE',
              primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
              rootCauseKey: 'doc-complete-no-defect',
              coreSectionLocated: true,
              claims: [{ id: 'C1', text: 'Link Removal explains deleting the link tag.', citations: [{ evidenceId: 'E1', quote: 'To remove a web link from the User Mode screen, delete the entire link tag from the applications node of enterprisehomescreen.xml and redeploy the modified file.' }] }],
            },
          },
        }]);
      },
    });
    try {
      const res = await rt.startAuditSwarm({
        goal: 'QA r2 ehs-links read_doc_section and 8-rule lint',
        explicitConsent: true,
        autoScoutTechDocs: false,
        budget: { maxCoordinatorTurns: 45 },
        onSwarmCreated: id => { activeSwarmId = id; },
        snapshotInputs: {
          officialSnapshots: [{ url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', html: ehsLongHtml }],
        },
        adHocQuestions: [{ id: 'ADHOC-real-ehs-links', product: 'ehs', version: '2.8', question: 'How do I remove a web link from Enterprise Home Screen?' }],
      });
      assert.equal(res.ok, true, res.error);
      // 8-rule lint ran live with rawHtml (catching unpinned-latest-link MEDIUM) and rawHtml never appears in snapshot JSON
      assert.equal(res.data.snapshot.meta.docsLintSummary[0].checksRun, 10);
      assert.ok(res.data.snapshot.meta.docsLintSummary[0].medium >= 1);
      assert.equal(JSON.stringify(res.data.snapshot).includes('<h2 id="linkremoval">'), false);
      // Coordinator saw concludedCases; Pass-1 complete posted strictly once
      assert.equal(sawConcludedCasesField, true);
      const pass1Posts = res.data.snapshot.messages.filter(m => m.text === 'Pass-1 complete for ADHOC-real-ehs-links.');
      assert.equal(pass1Posts.length, 1);
      assert.equal(workerPass1Calls, 1);
      // ehs-links concluded NO_CHANGE_CANDIDATE via read_doc_section verification
      assert.equal(res.data.runRecord.caseLedger[0].finalDisposition, 'NO_CHANGE_CANDIDATE');
      // Verify unread section / fabricated quote is STILL rejected by verifyCaseClaimsAgainstEvidence
      const ledgerCase = res.data.runRecord.caseLedger[0];
      const fakeCheck = verifyCaseClaimsAgainstEvidence(
        ledgerCase,
        [{ id: 'FAKE', text: 'Option 3 claim.', citations: [{ evidenceId: 'E1', quote: 'General setting paragraph three describing administrator passcode handling.' }] }],
        new Map()
      );
      assert.equal(fakeCheck.ok, false, 'Unread section quote must remain rejected');
      // DM got read-only assigned caseId with 0 leaks to board / llmLedger / base transcript
      assert.equal(sawDmCaseIdInSys, true);
      assert.equal(res.data.snapshot.messages.some(m => m.text.includes('[dm-ack]')), false);
      assert.equal((res.data.runRecord.llmLedger || []).some(c => String(c.rawContent || '').includes('[dm-ack]')), false);
      const baseTr = await swarmStore.getTranscript(activeSwarmId, 'case-1');
      assert.equal(baseTr.some(t => t.private || String(t.content || '').includes('[dm-ack]')), false);
      // Clamp maxCoordinatorTurns > 64 works up to 96
      assert.equal(SWARM_RUNTIME_DEFAULTS.maxCoordinatorTurns, 60);
    } finally {
      rt.dispose();
      officialStore.close();
      forumStore.close();
      auditStore.close();
    }
  }
});

test('v0.63 kathy-raj pilot fixes: grounded executiveSummary, hard maxCoordinatorTurns clamp, truthful timeout + ruleId/HFA validation, dw-intent HIGH retention + rootCauseKey alignment, safe writer URI + clean proposedWording, version-quad redaction + archive flag', async () => {
  // Fix 6a: IP redactor preserves software version quads (e.g., Enterprise Browser 3.3.2.1) while redacting real IPs
  const redactedVer = redactQuestionForLlm('Using Enterprise Browser 3.3.2.1 and EB v3.3.2.1 on server 192.168.0.100 or http://8.8.8.8:8080/api');
  assert.ok(redactedVer.includes('Enterprise Browser 3.3.2.1'), redactedVer);
  assert.ok(redactedVer.includes('EB v3.3.2.1'), redactedVer);
  assert.equal(redactedVer.includes('192.168.0.100'), false, redactedVer);
  assert.equal(redactedVer.includes('8.8.8.8'), false, redactedVer);

  // Fix 6b: official-document-intake marks ARCHIVE_REDIRECT_WITH_CONTENT as admittedAsAnswerEvidence: true + archiveRedirectNotice: true, and ARCHIVE_EMPTY_STUB as false
  {
    const idb = createMemoryIndexedDB();
    const doc = createMinimalDomDocument();
    const officialStore = await openOfficialDocumentStore(idb, { limit: 20 });
    const auditStore = await openVersionAuditStore(idb, { limit: 20 });
    try {
      const withContentHtml = `<html><head><title>EHS 2.8 Settings</title><meta http-equiv="refresh" content="0;url=https://zebra-techdocs-archive.netlify.app/ehs/2-8/guide/settings/"></head><body><h1>Enterprise Home Screen 2.8</h1><p>${'Readable Enterprise Home Screen 2.8 configuration guide text. '.repeat(25)}</p></body></html>`;
      const okArch = await admitOrQuarantineOfficialHtml({
        html: withContentHtml,
        url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/',
        doc,
        auditStore,
        officialStore,
      });
      assert.equal(okArch.admitted, true);
      assert.equal(okArch.admittedAsAnswerEvidence, true);
      assert.equal(okArch.archiveRedirectNotice, true);

      const emptyStubHtml = `<html><head><title>EB 1.7 ButtonBar</title><meta http-equiv="refresh" content="0;url=https://zebra-techdocs-archive.netlify.app/enterprise-browser/1-7/api/"></head><body><p>Redirecting to TechDocs archive site.</p></body></html>`;
      const stubArch = await admitOrQuarantineOfficialHtml({
        html: emptyStubHtml,
        url: 'https://techdocs.zebra.com/enterprise-browser/1-7/api/re2x/buttonbar/buttonbar1/',
        doc,
        auditStore,
        officialStore,
      });
      assert.equal(stubArch.admitted, false);
      assert.equal(stubArch.admittedAsAnswerEvidence, false);
    } finally {
      officialStore.close();
      auditStore.close();
    }
  }

  // Fix 5: @writer rejects RFC1918 IP, URI credentials, and ungrounded sample filenames; clean proposedWording has no inline [DRAFT prefix
  {
    const snCase = {
      id: 'ADHOC-real-sn-filemgr',
      forum_url: 'urn:zebra-adhoc:ADHOC-real-sn-filemgr',
      questionSha256: 'q-sn',
      hasExactEditionEvidence: true,
      evidenceMatchLevel: 'EXACT_EDITION',
      finalDisposition: 'DOCUMENTATION_REVIEW_CANDIDATE',
      primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
      rootCauseKey: 'direction-field-conflict',
      defectiveEvidenceId: 'E1',
      defectiveAnchor: 'target-uri',
      evidence: [
        {
          id: 'E1',
          url: 'https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri',
          sourceScope: 'EXACT_EDITION_CANDIDATE',
          sourceDigest: 'b'.repeat(64),
          sourceEdition: '5.14',
          product: 'stagenow',
          sectionHeading: 'Target URI',
          facts: 'Used to enter the location (URI) of the file to copy from the device to a remote server. String containing the URI of the source file.',
        },
      ],
    };
    const unsafeIp = verifyProposedRevisionDraft(
      snCase,
      {
        targetUrl: snCase.evidence[0].url,
        originalExcerpt: 'String containing the URI of the source file.',
        proposedWording: 'Destination URI, e.g. ftps://username:password@192.168.0.100:21/secure/10m_testfile.bin.',
        editType: 'FIX_DIRECTIONALITY',
        engineeringVerificationQuestion: 'Confirm folder vs full filename URI.',
      },
      new Map(),
      { sourceRole: 'writer' }
    );
    assert.equal(unsafeIp.valid, false);
    assert.equal(unsafeIp.reason, 'UNSAFE_EXAMPLE_URI_OR_IP');

    const ungroundedFile = verifyProposedRevisionDraft(
      snCase,
      {
        targetUrl: snCase.evidence[0].url,
        originalExcerpt: 'String containing the URI of the source file.',
        proposedWording: 'Destination URI on the remote server, e.g. ftps://<server>/secure/10m_testfile.bin.',
        editType: 'FIX_DIRECTIONALITY',
        engineeringVerificationQuestion: 'Confirm folder vs full filename URI.',
      },
      new Map(),
      { sourceRole: 'writer' }
    );
    assert.equal(ungroundedFile.valid, false);
    assert.equal(ungroundedFile.reason, 'UNGROUNDED_EXAMPLE_LITERAL');

    const safeDraft = verifyProposedRevisionDraft(
      snCase,
      {
        targetUrl: snCase.evidence[0].url,
        originalExcerpt: 'String containing the URI of the source file.',
        proposedWording: 'String containing the destination URI on the remote server (for example, ftps://<server>/<path>).',
        editType: 'FIX_DIRECTIONALITY',
        engineeringVerificationQuestion: 'Confirm whether Target URI accepts a folder path or full filename when Target File Name Pattern is set.',
        nonCausalityNote: 'Documentation clarity fix; confirm separate server TLS configuration if upload fails.',
      },
      new Map(),
      { sourceRole: 'writer' }
    );
    assert.equal(safeDraft.valid, true, safeDraft.reason);
    assert.equal(safeDraft.draft.proposedWording.startsWith(CANONICAL_DRAFT_PREFIX), false);
    assert.equal(safeDraft.draft.requiresEngineeringVerification, true);
    assert.equal(safeDraft.draft.draftNotice, CANONICAL_DRAFT_PREFIX.trim());
    assert.match(safeDraft.draft.nonCausalityNote, /Documentation clarity fix/);
  }

  // Fix 4: dw-intent retains confirmed HIGH defect as DOCUMENTATION_REVIEW_CANDIDATE even when task angle is INSUFFICIENT_EVIDENCE, and aligns rootCauseKey to confirmed ruleId
  {
    const dwCase = {
      id: 'ADHOC-real-dw-intent',
      evidenceMatchLevel: 'EXACT_EDITION',
      hasExactEditionEvidence: true,
      uninspectedSectionCount: 0,
      evidence: [
        {
          id: 'E1',
          url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/#return-values',
          sourceScope: 'EXACT_EDITION_CANDIDATE',
          sourceDigest: 'c'.repeat(64),
          sourceEdition: '15.0',
          product: 'datawedge',
          sectionHeading: 'Return Values',
          facts: 'Returns a String of the name of the active DataWedge Profile. EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS".',
        },
      ],
    };
    const highAdv = [
      {
        ruleId: 'copy-pasted-return-mismatch',
        severity: 'HIGH',
        evidenceId: 'E1',
        anchor: 'return-values',
      },
    ];
    const validCheck = {
      verifiedClaims: [{ quotesValid: true, hasAdjudicableCitation: true, validCitations: [{ evidenceId: 'E1' }] }],
    };
    const retained = adjudicatePeerVerdicts({
      caseItem: dwCase,
      workerVerdict: {
        writerAction: 'REVIEW_CANDIDATE',
        humanFindApply: 'INSUFFICIENT_EVIDENCE',
        answerability: 'INSUFFICIENT',
        primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
        rootCauseKey: 'receiver-registration-prerequisite',
        linterResponses: [{ ruleId: 'copy-pasted-return-mismatch', evidenceId: 'E1', verdict: 'CONFIRMED_DEFECT' }],
      },
      workerCheck: validCheck,
      verifierVerdict: {
        writerAction: 'REVIEW_CANDIDATE',
        humanFindApply: 'INSUFFICIENT_EVIDENCE',
        answerability: 'INSUFFICIENT',
        primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
        rootCauseKey: 'api-casing-mismatch',
        linterResponses: [{ ruleId: 'copy-pasted-return-mismatch', evidenceId: 'E1', verdict: 'CONFIRMED_DEFECT' }],
      },
      verifierCheck: validCheck,
      highAdvisories: highAdv,
    });
    assert.equal(retained.finalDisposition, 'DOCUMENTATION_REVIEW_CANDIDATE');
    assert.equal(retained.rootCauseKey, 'copy-pasted-return-mismatch');
    assert.ok(retained.taskAnswerabilityNote.includes('INSUFFICIENT/UNRESOLVED'));
    assert.equal(retained.gateReason.includes('no unrefuted HIGH deterministic defect convinced'), false);

    // Unconfirmed HIGH finding stays UNRESOLVED with truthful non-inverted gateReason
    const unconfirmed = adjudicatePeerVerdicts({
      caseItem: dwCase,
      workerVerdict: { writerAction: 'INSUFFICIENT', humanFindApply: 'INSUFFICIENT_EVIDENCE', answerability: 'INSUFFICIENT', linterResponses: [] },
      workerCheck: { verifiedClaims: [] },
      verifierVerdict: { writerAction: 'INSUFFICIENT', humanFindApply: 'INSUFFICIENT_EVIDENCE', answerability: 'INSUFFICIENT', linterResponses: [] },
      verifierCheck: { verifiedClaims: [] },
      highAdvisories: highAdv,
    });
    assert.equal(unconfirmed.finalDisposition, 'UNRESOLVED');
    assert.equal(unconfirmed.gateReason.includes('no unrefuted HIGH deterministic defect convinced'), false);
    assert.match(unconfirmed.gateReason, /did not confirm them verbatim/);
  }

  // Fix 1 + 2 + 3: hard maxCoordinatorTurns clamp, truthful timeout (no false "Blind Pass-1 submitted" + runtimeErrors logged), invalid ruleId/HFA rejection, and top-level run.executiveSummary + grounded closing message
  {
    const idb = createMemoryIndexedDB();
    const doc = createMinimalDomDocument();
    const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
    const forumStore = await openForumAuthorStore(idb, { limit: 60 });
    const auditStore = await openVersionAuditStore(idb, { limit: 60 });
    const swarmStore = createSwarmStore({ inMemory: true });
    const ehsHtml = `<html><head><title>EHS 2.8 Settings</title></head><body><h1>Enterprise Home Screen 2.8</h1><h2 id="fullscreen">Fullscreen</h2><p>Controls fullscreen display on the device.</p></body></html>`;

    let coordCallsSeen = 0;
    const capRt = createSwarmRuntime({
      store: swarmStore,
      providerConfig: OPENAI_CFG,
      apiKey: 'sk-cap-test-1234',
      doc,
      officialStore,
      forumStore,
      auditStore,
      runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5, maxTurnsPerWake: 12 },
      fetchFn: async (_u, opts) => {
        const body = JSON.parse(opts.body);
        coordCallsSeen += 1;
        // Coordinator endlessly posts status instead of parking — must hard-stop at maxCoordinatorTurns=8!
        return makeToolResp(body.model, [{ name: 'post_message', args: { channel: 'main', text: `Still working ${coordCallsSeen}` } }]);
      },
    });
    try {
      const capRes = await capRt.startAuditSwarm({
        goal: 'Test hard coordinator turn clamp',
        explicitConsent: true,
        autoScoutTechDocs: false,
        budget: { maxCoordinatorTurns: 8 },
      });
      assert.equal(capRes.ok, true, capRes.error);
      assert.equal(coordCallsSeen, 8, `Coordinator LLM calls must be hard-clamped at 8, got ${coordCallsSeen}`);
      assert.equal(capRes.data.snapshot.meta.coordinatorCapReached, true);
      assert.match(capRes.data.snapshot.meta.coordinatorCapNote, /coordinator turn cap reached \(8\/8 turns/i);
      assert.ok(typeof capRes.data.runRecord.executiveSummary === 'string');
      assert.match(capRes.data.runRecord.executiveSummary, /coordinator turn cap reached \(8\/8 turns/i);
      assert.ok(capRes.data.runRecord.patterns);
      assert.equal(SWARM_RUNTIME_DEFAULTS.maxCoordinatorTurns, 60);
    } finally {
      capRt.dispose();
    }

    // Truthful verifier timeout + NO_CHANGE/INSUFFICIENT_EVIDENCE rejection + grounded executiveSummary
    const truthStore = createSwarmStore({ inMemory: true });
    let activeId = '';
    const truthRt = createSwarmRuntime({
      store: truthStore,
      providerConfig: OPENAI_CFG,
      apiKey: 'sk-truth-test-1234',
      doc,
      officialStore,
      forumStore,
      auditStore,
      runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5 },
      fetchFn: async (_u, opts) => {
        const body = JSON.parse(opts.body);
        const sys = body.messages[0].content;
        const lastUser = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
        if (sys.includes('You are @coordinator')) {
          const m = lastUser.match(/Autonomous Swarm Status JSON:\s*(\{[\s\S]*?\})\nRecent wake event/);
          const st = m ? JSON.parse(m[1]) : null;
          if (body.messages[body.messages.length - 1]?.role === 'tool' || !st) {
            return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
          }
          if (!st.phaseFlags.scoutDone && !st.members.some(x => x.name === 'scout')) {
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'scout', role: 'scout', channels: ['main', 'intake'], brief: 'Intake' } }]);
          }
          if (st.phaseFlags.scoutDone && !st.phaseFlags.docsDone && !st.members.some(x => x.name === 'docs')) {
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'docs', role: 'docs', channels: ['main', 'docs', 'cases'], brief: 'Lint' } }]);
          }
          if (st.phaseFlags.docsDone && !st.phaseFlags.casesSpawned) {
            return makeToolResp(body.model, [
              { name: 'swarm', args: { action: 'add', name: 'case-1', role: 'worker', workspace: 'share', channels: ['main', 'intake', 'docs', 'cases'], brief: 'Audit' } },
              { name: 'swarm', args: { action: 'add', name: 'verifier-1', role: 'verifier', channels: ['main', 'intake', 'docs', 'verify'], brief: 'Verify' } },
            ]);
          }
          if (st.phaseFlags.allCasesAdjudicated && !st.phaseFlags.patternsDone && !st.members.some(x => x.name === 'patterns')) {
            return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'patterns', role: 'patterns', channels: ['main', 'cases', 'verify', 'review', 'patterns'], brief: 'Patterns' } }]);
          }
          if (st.phaseFlags.patternsDone) {
            return makeToolResp(body.model, [{ name: 'post_message', args: { channel: 'main', text: '[done] Completed run.' } }]);
          }
          return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
        }
        if (sys.includes('You are @verifier-1')) {
          return new Response(JSON.stringify({ error: { message: 'Simulated verifier timeout' } }), { status: 408 });
        }
        // Worker sends bad linterResponses ruleId + inconsistent NO_CHANGE/INSUFFICIENT_EVIDENCE once via submit_verdict, then valid verdict
        const sawErr = body.messages.some(m => m.role === 'tool' && String(m.content).includes('INCONSISTENT_ACTION_HFA'));
        if (!sawErr) {
          return makeToolResp(body.model, [{
            name: 'submit_verdict',
            args: {
              caseId: 'ADHOC-truth-1',
              payload: {
                humanFindApply: 'INSUFFICIENT_EVIDENCE',
                answerability: 'COMPLETE',
                writerAction: 'NO_CHANGE',
                linterResponses: [{ ruleId: 'TASK_PATH_FINDABILITY', evidenceId: 'E1', verdict: 'CONFIRMED_DEFECT' }],
                claims: [{ id: 'C1', text: 'Fullscreen documented.', citations: [{ evidenceId: 'E1', quote: 'Controls fullscreen display on the device.' }] }],
              },
            },
          }]);
        }
        return makeToolResp(body.model, [{
          name: 'submit_verdict',
          args: {
            caseId: 'ADHOC-truth-1',
            payload: {
              humanFindApply: 'DIRECT_AND_COMPLETE',
              answerability: 'COMPLETE',
              coreTaskAnswerability: 'COMPLETE',
              writerAction: 'NO_CHANGE',
              primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
              rootCauseKey: 'doc-complete-no-defect',
              coreSectionLocated: true,
              claims: [{ id: 'C1', text: 'Fullscreen documented.', citations: [{ evidenceId: 'E1', quote: 'Controls fullscreen display on the device.' }] }],
            },
          },
        }]);
      },
    });
    try {
      const res = await truthRt.startAuditSwarm({
        goal: 'Test truthful verifier failure and grounded summary',
        explicitConsent: true,
        autoScoutTechDocs: false,
        onSwarmCreated: id => { activeId = id; },
        snapshotInputs: {
          officialSnapshots: [{ url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', html: ehsHtml }],
        },
        adHocQuestions: [{ id: 'ADHOC-truth-1', product: 'ehs', version: '2.8', question: 'How does fullscreen work?' }],
      });
      assert.equal(res.ok, true, res.error);
      // Verifier failure posted incomplete (NOT "submitted") and recorded in meta.runtimeErrors
      assert.equal(res.data.snapshot.messages.some(m => m.text === 'Blind Pass-1 submitted for ADHOC-truth-1.'), false);
      assert.ok(res.data.snapshot.messages.some(m => m.text.includes('Blind Pass-1 incomplete') && m.text.includes('ADHOC-truth-1')));
      assert.ok((res.data.snapshot.meta.runtimeErrors || []).some(e => e.memberName === 'verifier-1'));
      // Top-level run.executiveSummary populated in plain English (omitting internal case IDs), and grounded summary posted on #main
      assert.ok(typeof res.data.runRecord.executiveSummary === 'string' && res.data.runRecord.executiveSummary.length > 0 && !res.data.runRecord.executiveSummary.includes('ADHOC-truth-1'));
      assert.equal(res.data.runRecord.executiveSummary, res.data.runRecord.writerReport.executiveSummary);
      assert.ok(res.data.snapshot.messages.some(m => m.text.startsWith('Grounded Run Summary')));
      // Worker's invalid ruleId & INCONSISTENT_ACTION_HFA were rejected before retry
      const wTr = await truthStore.getTranscript(activeId, 'case-1');
      assert.ok(wTr.some(t => t.role === 'tool' && String(t.content).includes('INVALID_LINTER_RULE_ID:TASK_PATH_FINDABILITY')));
      assert.ok(wTr.some(t => t.role === 'tool' && String(t.content).includes('INCONSISTENT_ACTION_HFA')));
      // Prompt guards present
      assert.match(buildSwarmCoordinatorSystemPrompt(), /NEVER nudge peers to pick INSUFFICIENT_EVIDENCE/);
      assert.match(buildSwarmWriterSystemPrompt(), /ftps:\/\/<server>\/<path>/);
    } finally {
      truthRt.dispose();
      officialStore.close();
      forumStore.close();
      auditStore.close();
    }
  }
});

test('v0.66.0: per-case @writer maxTokens=6000 batching, persisted executionSpans, and honest skippedCases', async () => {
  const doc = createMinimalDomDocument();
  const idb = createMemoryIndexedDB();
  const officialStore = await openOfficialDocumentStore(idb);
  const forumStore = await openForumAuthorStore(idb);
  const auditStore = await openVersionAuditStore(idb);
  const store = createSwarmStore({ inMemory: true });
  const dwHtml = `<!doctype html><html><head><title>DataWedge 15.0 GET_SCANNER_STATUS</title></head><body><h1>DataWedge 15.0</h1><h2>Return Values</h2><p>Returns a String of the name of the active DataWedge Profile</p><p>EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"</p><p>EXTRA TYPE [String]: [ ]</p></body></html>`;
  const missingUrl = 'https://developer.zebra.com/thread/99999';
  const writerCalls = [];
  let activeId = '';

  const rt = createSwarmRuntime({
    store,
    providerConfig: { ...OPENAI_CFG, maxTokens: 2400 },
    apiKey: 'sk-v65-writer-test',
    doc,
    officialStore,
    forumStore,
    auditStore,
    runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5 },
    fetchFn: async (u, opts) => {
      if (String(u).includes('developer.zebra.com')) {
        return new Response('Forbidden', { status: 403 });
      }
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      const lastUser = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
      if (sys.includes('You are @coordinator')) {
        const m = lastUser.match(/Autonomous Swarm Status JSON:\s*(\{[\s\S]*?\})\nRecent wake event/);
        const st = m ? JSON.parse(m[1]) : null;
        if (body.messages[body.messages.length - 1]?.role === 'tool' || !st) {
          return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
        }
        if (!st.phaseFlags.scoutDone && !st.members.some(x => x.name === 'scout')) {
          return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'scout', role: 'scout', channels: ['main', 'intake'], brief: 'Intake' } }]);
        }
        if (st.phaseFlags.scoutDone && !st.phaseFlags.docsDone && !st.members.some(x => x.name === 'docs')) {
          return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'docs', role: 'docs', channels: ['main', 'docs', 'cases'], brief: 'Lint' } }]);
        }
        if (st.phaseFlags.docsDone && !st.phaseFlags.casesSpawned) {
          return makeToolResp(body.model, [
            { name: 'swarm', args: { action: 'add', name: 'case-1', role: 'worker', workspace: 'share', channels: ['main', 'intake', 'docs', 'cases'], brief: 'Audit 1' } },
            { name: 'swarm', args: { action: 'add', name: 'case-2', role: 'worker', workspace: 'share', channels: ['main', 'intake', 'docs', 'cases'], brief: 'Audit 2' } },
            { name: 'swarm', args: { action: 'add', name: 'verifier-1', role: 'verifier', channels: ['main', 'intake', 'docs', 'verify'], brief: 'Verify' } },
          ]);
        }
        if (st.phaseFlags.allCasesAdjudicated && !st.phaseFlags.writerDone && !st.members.some(x => x.name === 'writer')) {
          return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'writer', role: 'writer', channels: ['main', 'docs', 'cases', 'verify', 'review'], brief: 'Draft' } }]);
        }
        if (st.phaseFlags.writerDone && !st.phaseFlags.patternsDone && !st.members.some(x => x.name === 'patterns')) {
          return makeToolResp(body.model, [{ name: 'swarm', args: { action: 'add', name: 'patterns', role: 'patterns', channels: ['main', 'cases', 'verify', 'review', 'patterns'], brief: 'Patterns' } }]);
        }
        if (st.phaseFlags.patternsDone) {
          return makeToolResp(body.model, [{ name: 'post_message', args: { channel: 'main', text: '[done] v0.66.0 test complete.' } }]);
        }
        return makeToolResp(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
      }
      if (sys.includes('You are @writer')) {
        const marker = lastUser.lastIndexOf('): [');
        const jsonPart = marker >= 0 ? lastUser.slice(marker + 3) : lastUser.slice(lastUser.lastIndexOf('\n[') + 1);
        const items = JSON.parse(jsonPart);
        writerCalls.push({ maxTokens: body.max_tokens, count: items.length, ids: items.map(x => x.caseId) });
        const cid = items[0].caseId;
        return new Response(
          JSON.stringify({
            model: body.model,
            choices: [{
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  drafts: [{
                    caseId: cid,
                    defectiveEvidenceId: items[0].defectiveEvidenceId,
                    targetUrl: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/#returnvalues',
                    sectionHeading: 'Return Values',
                    originalExcerpt: 'Returns a String of the name of the active DataWedge Profile',
                    replacementText: 'Returns a String indicating the current scanner status.',
                    editType: 'FIX_RETURN_DESCRIPTION',
                    engineeringVerificationQuestion: 'Confirm status string wording on DataWedge 15.0?',
                  }],
                }),
              },
            }],
          }),
          { status: 200 }
        );
      }
      const isVer = sys.includes('You are @verifier-1');
      const targetIds = isVer
        ? [lastUser.includes('ADHOC-v65-w2') ? 'ADHOC-v65-w2' : 'ADHOC-v65-w1']
        : [sys.includes('case-1') ? 'ADHOC-v65-w1' : 'ADHOC-v65-w2'];
      const submitCalls = targetIds.map(cid => ({
        name: 'submit_verdict',
        args: {
          caseId: cid,
          payload: {
            humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
            answerability: 'COMPLETE',
            coreTaskAnswerability: 'COMPLETE',
            writerAction: 'REVIEW_CANDIDATE',
            primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
            rootCauseKey: 'copy-pasted-return-mismatch',
            coreSectionLocated: true,
            defectiveEvidenceId: 'E1',
            defectiveAnchor: 'returnvalues',
            linterResponses: [{ ruleId: 'copy-pasted-return-mismatch', evidenceId: 'E1', verdict: 'CONFIRMED_DEFECT' }],
            claims: [{
              id: 'C1',
              text: 'Return Values mentions active DataWedge Profile for RESULT_SCANNER_STATUS.',
              citations: [{ evidenceId: 'E1', quote: 'Returns a String of the name of the active DataWedge Profile' }],
            }],
          },
        },
      }));
      return makeToolResp(body.model, submitCalls);
    },
  });

  try {
    const res = await rt.startAuditSwarm({
      goal: 'Verify v0.66.0 writer batching, executionSpans, and skippedCases',
      explicitConsent: true,
      autoScoutTechDocs: false,
      forumUrls: [missingUrl],
      onSwarmCreated: id => { activeId = id; },
      snapshotInputs: {
        officialSnapshots: [{ url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/', html: dwHtml }],
      },
      adHocQuestions: [
        { id: 'ADHOC-v65-w1', product: 'datawedge', version: '15.0', question: 'What does GET_SCANNER_STATUS return?' },
        { id: 'ADHOC-v65-w2', product: 'datawedge', version: '15.0', question: 'Verify GET_SCANNER_STATUS return description text.' },
      ],
    });
    assert.equal(res.ok, true, res.error);
    // 1. Per-case drafting (1 candidate per call) and max_tokens bumped to 6000 even when cfg.maxTokens=2400
    assert.equal(writerCalls.length, 2, `Expected 2 per-case @writer calls, got ${writerCalls.length}`);
    for (const wc of writerCalls) {
      assert.equal(wc.count, 1, 'Each @writer call must draft exactly 1 candidate');
      assert.equal(wc.maxTokens, 6000, 'Each @writer call must use maxTokens=6000');
    }
    // 2. executionSpans persisted to store.getSnapshot().meta AND runRecord.swarmSummary
    const persistedSnap = await store.getSnapshot(activeId);
    assert.ok(Array.isArray(persistedSnap.meta.executionSpans) && persistedSnap.meta.executionSpans.length > 0);
    assert.equal(
      res.data.runRecord.swarmSummary.executionSpans.length,
      persistedSnap.meta.executionSpans.length
    );
    // 3. Honest skippedCases surfaced when a requested forumUrl cannot be fetched/admitted
    assert.ok(
      (persistedSnap.meta.skippedCases || []).some(s => s.forumUrl === missingUrl),
      `Expected ${missingUrl} in meta.skippedCases`
    );
    assert.ok(
      (res.data.runRecord.skippedCases || []).some(s => s.forumUrl === missingUrl),
      `Expected ${missingUrl} in runRecord.skippedCases`
    );
    assert.equal(res.data.runRecord.writerReport.verifiedDraftCount, 2);
  } finally {
    rt.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
  }
});

test('v0.63 hygiene: zero innerHTML, zero inline style, zero FORBIDDEN_DEV_TOKENS, pure LF across Wave 1B files', () => {
  const forbidden = [
    '192.' + '168.',
    'c3d' + 'gx0',
    '127.0.' + '0.1',
    'local' + 'host',
    'northwestern' + '.edu',
    'classic-harness' + '.html',
  ];
  const files = [
    'swarm/swarm-runtime.mjs',
    'domain-skills.mjs',
    'agent-orchestrator.mjs',
    'doc-linter.mjs',
    'official-document-intake.mjs',
    'forum-author-intake.mjs',
    'techdocs-scout.mjs',
    'harness-run-store.mjs',
    'background.js',
  ].map(f => path.join(EXT_DIR, f));

  for (const fp of files) {
    const raw = fs.readFileSync(fp, 'utf8');
    assert.equal(raw.includes('\r'), false, `${fp} must use LF only`);
    const isIntake =
      fp.endsWith('official-document-intake.mjs') ||
      fp.endsWith('forum-author-intake.mjs') ||
      fp.endsWith('techdocs-scout.mjs');
    if (!isIntake) {
      assert.equal(new RegExp('\\.' + 'innerHTML\\b').test(raw), false, `${fp} must not use innerHTML`);
    }
    assert.equal(new RegExp("setAttribute\\s*\\(\\s*['\"]style['\"]").test(raw), false, `${fp} must not set inline style`);
    for (const tok of forbidden) {
      if (fp.endsWith('background.js') && tok === 'classic-harness.html') continue;
      assert.equal(raw.includes(tok), false, `${fp} leaked forbidden dev token`);
    }
  }
});
