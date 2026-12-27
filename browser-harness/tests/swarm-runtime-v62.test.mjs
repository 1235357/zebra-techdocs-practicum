import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ANSWERABILITY_VALUES,
  HUMAN_FIND_APPLY_VALUES,
  PRIMARY_THEMES,
  SHARED_DATA_BOUNDARY_RULE,
  WRITER_ACTION_VALUES,
  isSubstantiveQuote,
  verifyCaseClaimsAgainstEvidence,
} from '../extension/domain-skills.mjs';
import { invokeChatCompletion } from '../extension/llm-provider.mjs';
import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import { createHarnessOrchestrator } from '../extension/agent-orchestrator.mjs';
import { openOfficialDocumentStore } from '../extension/official-document-store.mjs';
import { openForumAuthorStore } from '../extension/forum-author-store.mjs';
import { openVersionAuditStore } from '../extension/version-audit-store.mjs';
import { createSwarmStore } from '../extension/swarm/swarm-board.mjs';
import {
  SWARM_RUNTIME_DEFAULTS,
  bridgeSwarmToRunRecord,
  buildSwarmEnumReminderText,
  buildSwarmPlanSnapshot,
  buildSwarmVerifierSystemPrompt,
  buildSwarmWorkerSystemPrompt,
  createMonitorWatchdog,
  createSwarmRuntime,
  lintCachedOfficialDoc,
  mapLinterFindingsToCaseEvidence,
  resolveVerifierConfigAndKey,
  scrubSwarmSecrets,
  stripModelReasoningAndFences,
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

test('domain-skills exports SHARED_DATA_BOUNDARY_RULE and fixes eb-btnbar1 dot-method-call + partial-citation survival', () => {
  assert.equal(typeof SHARED_DATA_BOUNDARY_RULE, 'string');
  assert.match(SHARED_DATA_BOUNDARY_RULE, /CRITICAL BOUNDARY/i);

  // Dot-method-call recognition >= 16 chars
  assert.equal(isSubstantiveQuote('e.g. buttonBar1.show();'), true);
  assert.equal(isSubstantiveQuote('buttonBar1.show('), true);
  assert.equal(isSubstantiveQuote('ViewportEnabled'), false);
  assert.equal(isSubstantiveQuote('foo.bar()'), false);
  assert.equal(isSubstantiveQuote('two tokens'), false);

  const caseItem = {
    id: 'ADHOC-real-eb-btnbar1',
    evidence: [
      {
        id: 'E1',
        url: 'https://techdocs.zebra.com/enterprise-browser/3-3/api/buttonbar/',
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sourceDigest: '1'.repeat(64),
        sourceEdition: '3.3',
        sectionHeading: 'Syntax',
        facts: 'e.g. buttonBar1.show();',
        excerptLocator: { sectionIndex: 0, blockIndex: 0, docBlockIndex: 0, start: 0, end: 23 },
      },
      {
        id: 'E3',
        url: 'https://techdocs.zebra.com/enterprise-browser/3-3/api/buttonbar/',
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sourceDigest: '1'.repeat(64),
        sourceEdition: '3.3',
        sectionHeading: 'Parameters',
        facts:
          'When CustomButtonBar is enabled in Config.xml, the show method displays the configured bar using buttonBar1 instance methods.',
        excerptLocator: { sectionIndex: 1, blockIndex: 0, docBlockIndex: 1, start: 0, end: 124 },
      },
    ],
  };

  // Partial failure: 1 valid exact-edition sibling (E3) + 1 fabricated sibling (E99)
  const partial = verifyCaseClaimsAgainstEvidence(caseItem, [
    {
      id: 'G1',
      text: 'buttonBar1.show() requires CustomButtonBar enabled in Config.xml.',
      citations: [
        {
          evidenceId: 'E3',
          quote: 'When CustomButtonBar is enabled in Config.xml, the show method displays the configured bar',
        },
        {
          evidenceId: 'E99',
          quote: 'Fabricated sibling citation quote text.',
        },
      ],
    },
  ]);
  assert.equal(partial.ok, true);
  assert.equal(partial.rejectedCitationCount, 1);
  assert.equal(partial.verifiedClaims[0].quotesValid, true);
  assert.equal(partial.verifiedClaims[0].citations.length, 2);
  assert.equal(partial.verifiedClaims[0].validCitations.length, 1);
  assert.equal(partial.verifiedClaims[0].validCitations[0].evidenceId, 'E3');
  assert.equal(partial.verifiedClaims[0].rejectedCitations.length, 1);
  assert.equal(partial.verifiedClaims[0].rejectedCitations[0].evidenceId, 'E99');
  assert.equal(partial.verifiedClaims[0].rejectedCitations[0].reason, 'UNKNOWN_EVIDENCE_ID');

  // Dot-method call alone survives cleanly
  const dotCall = verifyCaseClaimsAgainstEvidence(caseItem, [
    {
      id: 'C1',
      text: 'Use buttonBar1.show() to show the button bar.',
      citations: [{ evidenceId: 'E1', quote: 'e.g. buttonBar1.show();' }],
    },
  ]);
  assert.equal(dotCall.ok, true);
  assert.equal(dotCall.rejectedCitationCount, 0);

  // Zero surviving citations still returns ok: false (preserves domain-skills.test.mjs:118)
  const noneValid = verifyCaseClaimsAgainstEvidence(caseItem, [
    {
      id: 'C2',
      text: 'Unverified claim.',
      citations: [{ evidenceId: 'E1', quote: 'ViewportEnabled' }],
    },
  ]);
  assert.equal(noneValid.ok, false);
  assert.equal(noneValid.verifiedClaims[0].quotesValid, false);
  assert.equal(noneValid.verifiedClaims[0].validCitations.length, 0);
  assert.equal(noneValid.verifiedClaims[0].rejectedCitations.length, 1);
});

test('llm-provider supports messages[]/toolCalls/null content, strips models/ on both sides, disjoint 400/422 retry, and bounded 4KB quota body + Retry-After', async () => {
  // 1. tool_calls with content === null + models/ prefix stripped on BOTH sides
  const toolRes = await invokeChatCompletion({
    config: { ...GEMINI_CFG, model: 'models/gemini-2.5-flash' },
    apiKey: 'gm-test-key-1234',
    role: 'SWARM_WORKER',
    messages: [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'read board' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read_board', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'c1', content: '{"ok":true}' },
    ],
    tools: [{ type: 'function', function: { name: 'read_board', parameters: { type: 'object' } } }],
    toolChoice: { type: 'function', function: { name: 'read_board' } },
    consent: true,
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          model: 'gemini-2.5-flash',
          choices: [
            {
              finish_reason: 'tool_calls',
              message: {
                content: null,
                tool_calls: [
                  {
                    id: 'call_42',
                    type: 'function',
                    function: { name: 'post_message', arguments: '{"text":"hello"}' },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      ),
  });
  assert.equal(toolRes.ok, true);
  assert.equal(toolRes.content, null);
  assert.equal(toolRes.finishReason, 'tool_calls');
  assert.equal(toolRes.toolCalls.length, 1);
  assert.equal(toolRes.toolCalls[0].name, 'post_message');
  assert.deepEqual(toolRes.toolCalls[0].args, { text: 'hello' });

  // 2. Disjoint 400/422 retry: error naming tools drops tools while preserving chat_template_kwargs
  const seenPayloads = [];
  const disjointRes = await invokeChatCompletion({
    config: { ...OPENAI_CFG, model: 'Qwen3-Test-Model' },
    apiKey: 'sk-test-key-123456',
    role: 'SWARM_WORKER',
    messages: [{ role: 'user', content: 'hi' }],
    tools: [{ type: 'function', function: { name: 'read_board', parameters: { type: 'object' } } }],
    toolChoice: 'auto',
    consent: true,
    fetchFn: async (_url, opts) => {
      const p = JSON.parse(opts.body);
      seenPayloads.push(p);
      if (p.tools) {
        return new Response(
          JSON.stringify({ error: { message: 'Unsupported parameter: tools' } }),
          { status: 422 }
        );
      }
      return new Response(
        JSON.stringify({
          model: 'models/Qwen3-Test-Model',
          choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }],
        }),
        { status: 200 }
      );
    },
  });
  assert.equal(disjointRes.ok, true);
  assert.equal(disjointRes.toolsFallbackUsed, true);
  assert.equal(seenPayloads.length, 2);
  assert.ok(seenPayloads[0].chat_template_kwargs);
  assert.ok(seenPayloads[0].tools);
  assert.ok(seenPayloads[1].chat_template_kwargs);
  assert.equal(seenPayloads[1].tools, undefined);

  // 3. Bounded 4KB error body + insufficient_quota + numeric Retry-After
  const quotaRes = await invokeChatCompletion({
    config: OPENAI_CFG,
    apiKey: 'sk-test-key-123456',
    role: 'SWARM_WORKER',
    systemPrompt: 'sys',
    userPrompt: 'usr',
    consent: true,
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 'insufficient_quota',
            type: 'insufficient_quota',
            message: 'Quota exceeded for this key',
          },
        }),
        {
          status: 429,
          headers: { 'Retry-After': '7' },
        }
      ),
  });
  assert.equal(quotaRes.ok, false);
  assert.equal(quotaRes.errorCode, 'QUOTA_EXHAUSTED');
  assert.equal(quotaRes.retryAfterMs, 7000);
  assert.equal(quotaRes.providerErrorCode, 'insufficient_quota');

  // 4. Oversized >4KB 429 error body truncates cleanly without throwing byte-limit error
  const hugeErr = 'rate_limit_exceeded ' + 'x'.repeat(10000);
  const futureHttpDate = new Date(Date.now() + 15000).toUTCString();
  const hugeRes = await invokeChatCompletion({
    config: OPENAI_CFG,
    apiKey: 'sk-test-key-123456',
    role: 'SWARM_WORKER',
    systemPrompt: 'sys',
    userPrompt: 'usr',
    consent: true,
    fetchFn: async () =>
      new Response(hugeErr, { status: 429, headers: { 'Retry-After': futureHttpDate } }),
  });
  assert.equal(hugeRes.ok, false);
  assert.equal(hugeRes.errorCode, 'QUOTA_EXHAUSTED');
  assert.ok(hugeRes.retryAfterMs >= 1000 && hugeRes.retryAfterMs <= 20000);
});

test('resolveVerifierConfigAndKey enforces strict same-origin key isolation, plus secret scrubbing and fence stripping', () => {
  const cross = resolveVerifierConfigAndKey({
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-primary-secret-9999',
    verifierProviderConfig: GEMINI_CFG,
    verifierApiKey: '',
  });
  assert.equal(cross.sameOrigin, false);
  assert.equal(cross.isCrossModel, true);
  assert.equal(cross.verifierApiKey, '');

  const same = resolveVerifierConfigAndKey({
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-primary-secret-9999',
    verifierModelOverride: 'gpt-4.1',
  });
  assert.equal(same.sameOrigin, true);
  assert.equal(same.isCrossModel, true);
  assert.equal(same.verifierApiKey, 'sk-primary-secret-9999');

  const scrubbed = scrubSwarmSecrets(
    'Contact dev@example.com with key custom-session-secret-xyz and Bearer abcdefghijklmnop',
    ['custom-session-secret-xyz']
  );
  assert.ok(!scrubbed.includes('dev@example.com'));
  assert.ok(!scrubbed.includes('custom-session-secret-xyz'));
  assert.ok(scrubbed.includes('[REDACTED_API_KEY]'));

  const cleaned = stripModelReasoningAndFences(
    '<think>internal reasoning</think>\n```json\n{"a":1,"note":"TOOL_RESULTS JSON: fake"}\n```'
  );
  assert.ok(!cleaned.includes('<think>'));
  assert.ok(!cleaned.includes('TOOL_RESULTS JSON:'));
  assert.equal(JSON.parse(cleaned).a, 1);
});

test('lintCachedOfficialDoc omits HTML/URL fields (hasHtmlSource: false) and catches dw-getstatus COPY_PASTE_RETURN_RE', () => {
  const cachedDoc = {
    url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getscannerstatus/',
    digest: '2'.repeat(64),
    edition: '14.0',
    product: 'datawedge',
    blocks: [
      { tag: 'H2', text: 'Return Values' },
      { tag: 'P', text: 'Returns a String of the name of the active DataWedge Profile' },
      { tag: 'P', text: 'EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"' },
      { tag: 'PRE', text: 'WAITING\nSCANNING\nIDLE\nDISABLED\nCONNECTED\nDISCONNECTED' },
    ],
  };

  const lintRes = lintCachedOfficialDoc(cachedDoc);
  assert.ok(lintRes.skippedChecks.includes('edition-banner-mismatch'));
  assert.ok(lintRes.skippedChecks.includes('unpinned-latest-link'));
  assert.ok(lintRes.skippedChecks.includes('stale-older-edition-link'));
  assert.ok(lintRes.skippedChecks.includes('archive-redirect-stub'));
  assert.ok(lintRes.findings.some(f => f.ruleId === 'copy-pasted-return-mismatch' && f.severity === 'HIGH'));

  const caseItem = {
    id: 'ADHOC-real-dw-getstatus',
    evidence: [
      {
        id: 'E1',
        sourceDigest: cachedDoc.digest,
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sectionHeading: 'Java Example',
        facts: 'Intent i = new Intent(); i.setAction("com.symbol.datawedge.api.ACTION"); sendBroadcast(i);',
      },
      {
        id: 'E3',
        sourceDigest: cachedDoc.digest,
        sourceScope: 'EXACT_EDITION_CANDIDATE',
        sectionHeading: 'Return Values',
        facts:
          'Returns a String of the name of the active DataWedge Profile. EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS". Values: WAITING, SCANNING, IDLE, DISABLED, CONNECTED, DISCONNECTED.',
      },
    ],
  };

  const mapped = mapLinterFindingsToCaseEvidence(lintRes.findings, cachedDoc.digest, caseItem);
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].ruleId, 'copy-pasted-return-mismatch');
  assert.equal(mapped[0].evidenceId, 'E3');

  // Cross-block refutation pointing to E1 fails!
  assert.equal(
    validateHighLinterRefutation(
      mapped[0],
      [
        {
          ruleId: 'copy-pasted-return-mismatch',
          evidenceId: 'E1',
          verdict: 'NOT_APPLICABLE',
          refutationQuote: 'i.setAction("com.symbol.datawedge.api.ACTION");',
        },
      ],
      caseItem
    ).refuted,
    false
  );

  // Parroting the mismatched wording without resolution fails!
  assert.equal(
    validateHighLinterRefutation(
      mapped[0],
      [
        {
          ruleId: 'copy-pasted-return-mismatch',
          evidenceId: 'E3',
          verdict: 'NOT_APPLICABLE',
          refutationQuote: 'Returns a String of the name of the active DataWedge Profile',
        },
      ],
      caseItem
    ).refuted,
    false
  );

  // Same-block refutation explicitly referencing scanner status passes!
  assert.equal(
    validateHighLinterRefutation(
      mapped[0],
      [
        {
          ruleId: 'copy-pasted-return-mismatch',
          evidenceId: 'E3',
          verdict: 'NOT_APPLICABLE',
          refutationQuote:
            'Note: returns scanner status WAITING, SCANNING, IDLE, DISABLED, CONNECTED, DISCONNECTED.',
        },
      ],
      {
        ...caseItem,
        evidence: [
          caseItem.evidence[0],
          {
            ...caseItem.evidence[1],
            facts:
              caseItem.evidence[1].facts +
              ' Note: returns scanner status WAITING, SCANNING, IDLE, DISABLED, CONNECTED, DISCONNECTED.',
          },
        ],
      }
    ).refuted,
    true
  );
});

test('createMonitorWatchdog tracks lastNonMonitorSeq, ignores no-op waiting replies, alerts @coordinator max 3, and stops strictly on coordinator [done]', async () => {
  let messages = [
    { seq: 1, agent: 'coordinator', text: 'Starting swarm' },
    { seq: 2, agent: 'case-1', text: 'Working on case' },
  ];
  const alerts = [];
  const persisted = [];
  const watchdog = createMonitorWatchdog({
    getSnapshot: async () => ({
      messages,
      members: [{ name: 'case-1', role: 'worker', phase: 'RUNNING', wake_mode: 'mentions' }],
      plan: { tasks: [{ id: 't1', owner: 'case-1', caseId: 'C1', status: 'running' }] },
    }),
    postMonitorAlert: async ({ text }) => {
      const nextSeq = messages[messages.length - 1].seq + 1;
      messages.push({ seq: nextSeq, agent: 'monitor', text });
      alerts.push(text);
    },
    persistLastNonMonitorSeq: async seq => persisted.push(seq),
    intervalMs: 60000,
    stallTicks: 3,
    maxAlerts: 3,
    maxNoOpWaitingReplies: 2,
    setTimerFn: () => 1,
    clearTimerFn: () => {},
  });

  // Initial tick advances lastNonMonitorSeq to 2
  await watchdog.tick();
  assert.equal(watchdog.getState().lastNonMonitorSeq, 2);

  // Worker quoting "[done]" must NOT stop @monitor!
  messages.push({ seq: 3, agent: 'case-1', text: 'Quoted note: [done] is not final' });
  await watchdog.tick();
  assert.equal(watchdog.getState().stopped, false);
  assert.equal(watchdog.getState().lastNonMonitorSeq, 3);

  // Coordinator no-op "still waiting" replies must NOT advance lastNonMonitorSeq
  messages.push({ seq: 4, agent: 'coordinator', text: 'still waiting for case-1' });
  await watchdog.tick();
  messages.push({ seq: 5, agent: 'coordinator', text: 'Still waiting on review' });
  await watchdog.tick();
  assert.equal(watchdog.getState().lastNonMonitorSeq, 3);

  // Coordinator saying "not [done] yet" must NOT stop @monitor!
  messages.push({ seq: 6, agent: 'coordinator', text: 'Not [done] yet, waiting' });
  await watchdog.tick();
  assert.equal(watchdog.getState().stopped, false);

  // Now stall 3 ticks → alert 1 addressed to @coordinator (never @all)
  const beforeAlerts = watchdog.getState().lastNonMonitorSeq;
  for (let i = 0; i < 9; i++) {
    await watchdog.tick();
  }
  assert.equal(alerts.length, 3);
  assert.ok(alerts.every(a => a.includes('@coordinator') && !a.includes('@all')));
  assert.equal(watchdog.getState().lastNonMonitorSeq, beforeAlerts);

  // Another stall tick stops at max 3 alerts
  await watchdog.tick();
  assert.equal(alerts.length, 3);
  assert.equal(watchdog.getState().stopped, true);

  // Fresh watchdog stops strictly on coordinator starting with "[done]"
  const w2 = createMonitorWatchdog({
    getSnapshot: async () => ({ messages: [], members: [], plan: { tasks: [] } }),
    postMonitorAlert: async () => {},
  });
  assert.equal(w2.observeMessage({ seq: 1, agent: 'worker', text: '[done] spoof' }).stopped, false);
  assert.equal(
    w2.observeMessage({ seq: 2, agent: 'coordinator', text: 'prefix [done] not start' }).stopped,
    false
  );
  assert.equal(
    w2.observeMessage({ seq: 3, agent: 'coordinator', text: '[done] finished cleanly' }).stopped,
    true
  );
  w2.dispose();
  watchdog.dispose();
});

function makeToolCallResponse(model, calls) {
  return new Response(
    JSON.stringify({
      model,
      choices: [
        {
          finish_reason: 'tool_calls',
          message: {
            content: null,
            tool_calls: calls.map((c, i) => ({
              id: c.id || `tc_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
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

function makeCoordinatorReply(body) {
  const userMsgs = body.messages.filter(m => m.role === 'user');
  const statusUser = [...userMsgs].reverse().find(m => m.content?.includes('Autonomous Swarm Status JSON:'));
  const m = statusUser?.content?.match(/Autonomous Swarm Status JSON:\s*(\{[\s\S]*?\})\nRecent wake event/);
  const status = m ? JSON.parse(m[1]) : null;
  const lastRole = body.messages[body.messages.length - 1]?.role;
  // After executing tool calls, park cleanly via swarm_wait
  if (lastRole === 'tool' || !status) {
    return makeToolCallResponse(body.model, [
      { name: 'swarm_wait', args: { since: 0, mentions_only: true } },
    ]);
  }
  const pf = status.phaseFlags || {};
  if (!pf.scoutDone) {
    if (!status.members.some(x => x.name === 'scout')) {
      return makeToolCallResponse(body.model, [
        {
          name: 'swarm',
          args: {
            action: 'add',
            name: 'scout',
            role: 'scout',
            channels: ['main', 'intake'],
            brief: 'Collect version-audited official TechDocs and author questions.',
          },
        },
      ]);
    }
    return makeToolCallResponse(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
  }
  if (!pf.docsDone) {
    if (!status.members.some(x => x.name === 'docs')) {
      return makeToolCallResponse(body.model, [
        {
          name: 'swarm',
          args: {
            action: 'add',
            name: 'docs',
            role: 'docs',
            channels: ['main', 'docs', 'cases'],
            brief: 'Run 8-rule docs linter on fetched official docs.',
          },
        },
      ]);
    }
    return makeToolCallResponse(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
  }
  if (!pf.casesSpawned || !pf.verifiersSpawned) {
    const adds = [];
    for (const item of status.batchSummary || []) {
      if (!status.members.some(x => x.name === item.worker)) {
        adds.push({
          name: 'swarm',
          args: {
            action: 'add',
            name: item.worker,
            role: 'worker',
            workspace: 'share',
            channels: ['main', 'intake', 'docs', 'cases'],
            brief: `Audit ${item.caseId} independently.`,
          },
        });
      }
    }
    const shardCount = Math.max(1, status.recommendedShardCount || 1);
    for (let sIdx = 1; sIdx <= shardCount; sIdx += 1) {
      const vName = `verifier-${sIdx}`;
      if (!status.members.some(x => x.name === vName)) {
        adds.push({
          name: 'swarm',
          args: {
            action: 'add',
            name: vName,
            role: 'verifier',
            channels: ['main', 'intake', 'docs', 'verify'],
            brief: `Run strictly blind Pass-1 audits for shard ${sIdx}.`,
          },
        });
      }
    }
    if (adds.length > 0) return makeToolCallResponse(body.model, adds);
    return makeToolCallResponse(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
  }
  // Open #review debate for any disputed cases after barrier clears
  const pendingReviewCalls = [];
  for (const sh of status.shards || []) {
    if (!sh.barrierCleared) continue;
    for (const cid of sh.pendingReview || []) {
      const item = (status.batchSummary || []).find(b => b.caseId === cid);
      if (!item) continue;
      pendingReviewCalls.push(
        { name: 'swarm', args: { action: 'channel', op: 'subscribe', channel: 'review', member: item.worker } },
        { name: 'swarm', args: { action: 'channel', op: 'subscribe', channel: 'review', member: sh.verifier } },
        { name: 'post_message', args: { channel: 'review', text: `@${item.worker} Please address the Pass-1 disagreement on ${cid}.` } }
      );
    }
  }
  if (pendingReviewCalls.length > 0) {
    return makeToolCallResponse(body.model, pendingReviewCalls);
  }
  if (pf.allCasesAdjudicated && !pf.writerDone) {
    if (!status.members.some(x => x.name === 'writer')) {
      return makeToolCallResponse(body.model, [
        {
          name: 'swarm',
          args: {
            action: 'add',
            name: 'writer',
            role: 'writer',
            channels: ['main', 'docs', 'cases', 'verify', 'review'],
            brief: 'Draft concrete verified edits for review candidates.',
          },
        },
      ]);
    }
    return makeToolCallResponse(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
  }
  if (pf.writerDone && !pf.patternsDone) {
    if (!status.members.some(x => x.name === 'patterns')) {
      return makeToolCallResponse(body.model, [
        {
          name: 'swarm',
          args: {
            action: 'add',
            name: 'patterns',
            role: 'patterns',
            channels: ['main', 'cases', 'verify', 'review', 'patterns'],
            brief: 'Synthesize cross-case root-cause patterns once after writer verification.',
          },
        },
      ]);
    }
    return makeToolCallResponse(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
  }
  if (pf.patternsDone) {
    return makeToolCallResponse(body.model, [
      {
        name: 'post_message',
        args: {
          channel: 'main',
          text: `[done] Completed ${status.batchSummary?.length || 0} case(s) with ${pf.candidateCount} candidate(s).`,
        },
      },
    ]);
  }
  return makeToolCallResponse(body.model, [{ name: 'swarm_wait', args: { since: 0, mentions_only: true } }]);
}

test('swarm-runtime runs eb-btnbar1 partial survival, dw-getstatus HIGH challenge, negative control, and bridges full runRecord', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
  const forumStore = await openForumAuthorStore(idb, { limit: 60 });
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });
  const swarmStore = createSwarmStore({ inMemory: true });
  const runStore = await openHarnessRunStore(idb);

  const dwDocHtml = `<html><head><title>Get Scanner Status - DataWedge 14.0</title></head><body>
    <h1>DataWedge 14.0</h1>
    <h2 id="java">Java Example</h2>
    <p>Send a broadcast intent to com.symbol.datawedge.api.ACTION with GET_SCANNER_STATUS.</p>
    <pre>Intent i = new Intent(); i.setAction("com.symbol.datawedge.api.ACTION"); sendBroadcast(i);</pre>
    <h2 id="return-values">Return Values</h2>
    <p>Returns a String of the name of the active DataWedge Profile</p>
    <p>EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"</p>
    <pre>WAITING\nSCANNING\nIDLE\nDISABLED\nCONNECTED\nDISCONNECTED</pre>
  </body></html>`;

  const ebDocHtml = `<html><head><title>ButtonBar - Enterprise Browser 1.7</title></head><body>
    <h1>Enterprise Browser 1.7</h1>
    <h2 id="syntax">Syntax</h2>
    <p>e.g. buttonBar1.show();</p>
    <h2 id="parameters">Parameters</h2>
    <p>When CustomButtonBar is enabled in Config.xml, the show method displays the configured bar using buttonBar1 instance methods.</p>
  </body></html>`;

  const ehsDocHtml = `<html><head><title>Settings - Enterprise Home Screen 5.0</title></head><body>
    <h1>Enterprise Home Screen 5.0</h1>
    <h2 id="usb">USB Debugging</h2>
    <p>USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml and Admin Mode does not toggle it automatically.</p>
  </body></html>`;

  let dwCalls = 0;
  let verifierSawWorkerClaims = false;
  let capturedVerifierSys = '';
  let capturedRound2WorkerUser = '';
  let ebParametersEvId = null;
  let dwReturnEvId = null;
  let dwJavaEvId = null;
  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const sys = body.messages[0].content;
    if (sys.includes('You are @coordinator')) {
      return makeCoordinatorReply(body);
    }
    if (sys.includes('You are @writer')) {
      const lastUser = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
      const drafts = [];
      if (lastUser.includes('ADHOC-real-eb-btnbar1')) {
        drafts.push({
          caseId: 'ADHOC-real-eb-btnbar1',
          defectiveEvidenceId: ebParametersEvId || 'E1',
          targetUrl: 'https://techdocs.zebra.com/enterprise-browser/1-7/api/buttonbar/#parameters',
          sectionHeading: 'Parameters',
          originalExcerpt: 'When CustomButtonBar is enabled in Config.xml, the show method displays the configured bar',
          replacementText: 'Set CustomButtonBar to 1 in Config.xml and invoke lowercase buttonBar1.show() rather than ButtonBar1.show().',
          editType: 'FIX_CASING',
          engineeringVerificationQuestion: 'Confirm case-sensitivity of buttonBar1 across EB 1.7 builds.',
          writerGuidance: 'Clarify lowercase buttonBar1 instance casing.',
        });
      }
      if (lastUser.includes('ADHOC-real-dw-getstatus')) {
        drafts.push({
          caseId: 'ADHOC-real-dw-getstatus',
          defectiveEvidenceId: dwReturnEvId || 'E2',
          targetUrl: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getscannerstatus/#return-values',
          sectionHeading: 'Return Values',
          originalExcerpt: 'Returns a String of the name of the active DataWedge Profile',
          replacementText: 'Returns a String containing the current scanner status value (WAITING, SCANNING, IDLE, DISABLED, CONNECTED, or DISCONNECTED).',
          editType: 'FIX_RETURN_DESCRIPTION',
          engineeringVerificationQuestion: 'Verify exact scanner status enum returned on DataWedge 14.0.',
          writerGuidance: 'Replace copy-pasted active profile wording on RESULT_SCANNER_STATUS.',
        });
      }
      return new Response(
        JSON.stringify({
          model: body.model,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ drafts }) } }],
        }),
        { status: 200 }
      );
    }

    const usr = [...body.messages].reverse().find(m => m.role === 'user')?.content || body.messages[1].content;
    const isVerifier = sys.includes('You are @verifier');
    if (isVerifier && !capturedVerifierSys) capturedVerifierSys = sys;
    if (!isVerifier && usr.includes('#review Debate (Round 2)')) {
      capturedRound2WorkerUser = usr;
    }

    if (usr.includes('ADHOC-real-eb-btnbar1')) {
      if (isVerifier && !usr.includes('#review Debate') && (usr.includes('Worker Proposed') || usr.includes('Fabricated sibling'))) {
        verifierSawWorkerClaims = true;
      }
      const evMatch = usr.match(/"id":"(E\d+)"[^}]*CustomButtonBar/);
      if (evMatch) ebParametersEvId = evMatch[1];
      const evId = ebParametersEvId || 'E1';
      return new Response(
        JSON.stringify({
          model: body.model,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  id: 'ADHOC-real-eb-btnbar1',
                  humanFindApply: 'FRAGMENTED_MULTI_PAGE',
                  answerability: 'PARTIAL',
                  coreTaskAnswerability: 'PARTIAL',
                  writerAction: 'REVIEW_CANDIDATE',
                  primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
                  rootCauseKey: 'api-casing-mismatch',
                  defectiveEvidenceId: evId,
                  defectiveAnchor: 'parameters',
                  cautiousAnswer: 'buttonBar1.show() requires CustomButtonBar enabled in Config.xml.',
                  missingContext: 'Runtime config.xml.',
                  challengeReason: 'ButtonBar1 casing differs from lowercase buttonBar1 in EB 1.7 docs.',
                  claims: [
                    {
                      id: 'G1',
                      text: 'buttonBar1.show() displays the configured bar when CustomButtonBar is enabled.',
                      citations: [
                        {
                          evidenceId: evId,
                          quote:
                            'When CustomButtonBar is enabled in Config.xml, the show method displays the configured bar',
                        },
                        ...(isVerifier
                          ? []
                          : [{ evidenceId: 'E99', quote: 'Fabricated sibling citation quote text.' }]),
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
    }

    if (usr.includes('ADHOC-real-dw-getstatus')) {
      const retEvMatch = usr.match(/"id":"(E\d+)"[^}]*active DataWedge Profile/);
      const javaEvMatch = usr.match(/"id":"(E\d+)"[^}]*sendBroadcast/);
      if (retEvMatch) dwReturnEvId = retEvMatch[1];
      if (javaEvMatch) dwJavaEvId = javaEvMatch[1];
      const retEvId = dwReturnEvId || 'E2';
      const javaEvId = dwJavaEvId || 'E1';

      if (!isVerifier) {
        dwCalls += 1;
        if (dwCalls === 1) {
          return new Response(
            JSON.stringify({
              model: body.model,
              choices: [
                {
                  finish_reason: 'stop',
                  message: {
                    content: JSON.stringify({
                      id: 'ADHOC-real-dw-getstatus',
                      humanFindApply: 'DIRECT_AND_COMPLETE',
                      answerability: 'COMPLETE',
                      coreTaskAnswerability: 'COMPLETE',
                      writerAction: 'NO_CHANGE',
                      primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                      rootCauseKey: 'doc-complete-no-defect',
                      cautiousAnswer: 'Java send/receive snippet works.',
                      missingContext: 'None.',
                      claims: [
                        {
                          id: 'C1',
                          text: 'GET_SCANNER_STATUS uses broadcast intent ACTION.',
                          citations: [
                            {
                              evidenceId: javaEvId,
                              quote: 'Send a broadcast intent to com.symbol.datawedge.api.ACTION with GET_SCANNER_STATUS.',
                            },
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
        }
      }

      return new Response(
        JSON.stringify({
          model: body.model,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  id: 'ADHOC-real-dw-getstatus',
                  humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
                  answerability: 'PARTIAL',
                  coreTaskAnswerability: 'PARTIAL',
                  writerAction: 'REVIEW_CANDIDATE',
                  primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
                  rootCauseKey: 'copy-pasted-return-mismatch',
                  defectiveEvidenceId: retEvId,
                  defectiveAnchor: 'return-values',
                  cautiousAnswer: 'Return Values text erroneously mentions active DataWedge Profile.',
                  missingContext: 'Runtime verification of return extra text.',
                  challengeReason: 'Return Values says active DataWedge Profile for RESULT_SCANNER_STATUS.',
                  claims: [
                    {
                      id: 'D1',
                      text: 'Return Values text erroneously states active DataWedge Profile for RESULT_SCANNER_STATUS.',
                      citations: [
                        {
                          evidenceId: retEvId,
                          quote: 'Returns a String of the name of the active DataWedge Profile',
                        },
                      ],
                    },
                  ],
                  linterResponses: [
                    {
                      ruleId: 'copy-pasted-return-mismatch',
                      evidenceId: retEvId,
                      verdict: 'CONFIRMED_DEFECT',
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    }

    return new Response(
      JSON.stringify({
        model: body.model,
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                id: 'ADHOC-neg-ehs',
                humanFindApply: 'DIRECT_AND_COMPLETE',
                answerability: 'COMPLETE',
                coreTaskAnswerability: 'COMPLETE',
                writerAction: 'NO_CHANGE',
                primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                rootCauseKey: 'doc-complete-no-defect',
                coreSectionLocated: true,
                cautiousAnswer: 'USB debugging is controlled explicitly via usb_debugging.',
                missingContext: 'None.',
                claims: [
                  {
                    id: 'N1',
                    text: 'Admin Mode does not toggle USB debugging automatically.',
                    citations: [
                      {
                        evidenceId: 'E1',
                        quote:
                          'USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml',
                      },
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
  };

  const runtime = createSwarmRuntime({
    store: swarmStore,
    fetchFn: mockFetch,
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-primary-test-9999',
    verifierProviderConfig: GEMINI_CFG,
    verifierApiKey: 'gm-verifier-test-8888',
    doc,
    officialStore,
    forumStore,
    auditStore,
    runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5 },
  });

  try {
    const res = await runtime.startAuditSwarm({
      goal: 'Verify eb-btnbar1 1.7, dw-getstatus, and clean EHS negative control',
      explicitConsent: true,
      autoScoutTechDocs: false,
      snapshotInputs: {
        officialSnapshots: [
          {
            url: 'https://techdocs.zebra.com/datawedge/14-0/guide/api/getscannerstatus/',
            html: dwDocHtml,
          },
          {
            url: 'https://techdocs.zebra.com/enterprise-browser/1-7/api/buttonbar/',
            html: ebDocHtml,
          },
          {
            url: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/',
            html: ehsDocHtml,
          },
        ],
      },
      adHocQuestions: [
        {
          id: 'ADHOC-real-eb-btnbar1',
          product: 'enterprise-browser',
          version: '1.7',
          question: 'How does ButtonBar in EB 1.7 work with buttonBar1.show() and CustomButtonBar in Config.xml?',
        },
        {
          id: 'ADHOC-real-dw-getstatus',
          product: 'datawedge',
          version: '14.0',
          question: 'What does GET_SCANNER_STATUS return in RESULT_SCANNER_STATUS?',
        },
        {
          id: 'ADHOC-neg-ehs',
          product: 'ehs',
          version: '5.0',
          question: 'Does Admin Mode automatically toggle USB debugging in enterprisehomescreen.xml?',
        },
      ],
    });

    assert.equal(res.ok, true, res.error);
    assert.equal(verifierSawWorkerClaims, false);
    assert.equal(dwCalls, 2);
    assert.ok(capturedVerifierSys.includes('"humanFindApply"'));
    assert.ok(capturedVerifierSys.includes('"challengeReason"'));
    assert.ok(capturedVerifierSys.includes('STRICTLY BLIND'));
    assert.ok(capturedRound2WorkerUser.includes('ENUM REMINDER'));
    for (const val of HUMAN_FIND_APPLY_VALUES) assert.ok(capturedRound2WorkerUser.includes(val));
    for (const val of PRIMARY_THEMES) assert.ok(capturedRound2WorkerUser.includes(val));

    const { swarmId, runRecord, snapshot } = res.data;
    const eb = runRecord.caseLedger.find(c => c.id === 'ADHOC-real-eb-btnbar1');
    const dw = runRecord.caseLedger.find(c => c.id === 'ADHOC-real-dw-getstatus');
    const ehs = runRecord.caseLedger.find(c => c.id === 'ADHOC-neg-ehs');

    assert.equal(eb.finalDisposition, 'DOCUMENTATION_REVIEW_CANDIDATE');
    assert.ok(eb.proposedRevisionDraft, 'eb-btnbar1 should have verified writer LLM draft');
    assert.ok(dw.proposedRevisionDraft, 'dw-getstatus should have verified writer LLM draft');
    assert.ok(eb.rejectedCitations.length >= 1);
    assert.equal(dw.finalDisposition, 'DOCUMENTATION_REVIEW_CANDIDATE');
    assert.equal(dw.primaryTheme, 'CONTRACT_TERMINOLOGY_CONSISTENCY');
    assert.equal(ehs.finalDisposition, 'NO_CHANGE_CANDIDATE');

    // Verify bridged runRecord contains ALL required keys + dynamic bundleAvailable
    for (const key of [
      'schema',
      'provenance',
      'runId',
      'goal',
      'productScope',
      'allowRepeatRuns',
      'autoScoutTechDocs',
      'hookConfig',
      'hookLedger',
      'hookStats',
      'providerSnapshot',
      'skillCatalogVersion',
      'skillCatalogSha256',
      'budget',
      'inputs',
      'resolvedAdHocEditions',
      'status',
      'pauseReason',
      'currentStage',
      'stages',
      'plannerSummary',
      'collectorSummary',
      'scoutSummary',
      'batch',
      'skippedCases',
      'targetedTermsByCaseId',
      'llmLedger',
      'caseLedger',
      'patterns',
      'writerReport',
      'humanReviews',
      'events',
      'createdAt',
      'updatedAt',
      'swarmSummary',
    ]) {
      assert.ok(key in runRecord, `Missing bridged runRecord key: ${key}`);
    }
    assert.equal(runRecord.plannerSummary, null);
    assert.equal(runRecord.collectorSummary, null);
    assert.equal(runRecord.scoutSummary.admittedDocs.length, 3);
    assert.deepEqual(runRecord.targetedTermsByCaseId, {});
    assert.equal(runRecord.swarmSummary.verifiedByCrossModel, true);
    assert.equal(runRecord.swarmSummary.bundleAvailable, true);

    // Exported/static bridge defaults bundleAvailable to false!
    const staticBridge = bridgeSwarmToRunRecord(snapshot);
    assert.equal(staticBridge.swarmSummary.bundleAvailable, false);

    // Plan snapshot check (4 semantic threads: intake, cases, verify, synthesize)
    const planSnap = buildSwarmPlanSnapshot(snapshot);
    assert.equal(planSnap.version, 2);
    assert.equal(planSnap.counts.done, 10);
    assert.equal(planSnap.concurrency, 3);
    assert.equal(planSnap.threads.length, 4);
    for (const th of planSnap.threads) {
      assert.ok(Array.isArray(th.taskIds) && th.taskIds.length > 0, `Thread ${th.id} must have real taskIds`);
    }

    // Persist into harness-run-store with swarmSummary & verify backwards compatibility with legacy runs!
    const imp = await runStore.importRun(runRecord);
    assert.equal(imp.imported, true);
    const loaded = await runStore.getRun(runRecord.runId);
    assert.equal(loaded.swarmSummary.swarmId, swarmId);

    const legacy = await runStore.createRun({
      goal: 'Legacy run check',
      productScope: ['ehs'],
      providerSnapshot: OPENAI_CFG,
      skillCatalogSha256: '0'.repeat(64),
      budget: { maxCases: 2, maxGateIterations: 1, maxModelCalls: 8 },
      inputs: { forumUrls: [], officialUrls: [], adHocQuestions: [] },
    });
    assert.equal('swarmSummary' in legacy, false);

    // Private DM writes strictly to transcripts, never board, and scrubs API keys!
    const preLen = (await swarmStore.getSnapshot(swarmId)).messages.length;
    await runtime.sendDirectMessage({
      swarmId,
      memberName: 'case-1',
      text: 'Check note with secret sk-primary-test-9999',
    });
    const postSnap = await swarmStore.getSnapshot(swarmId);
    assert.equal(postSnap.messages.length, preLen);
    const tr = await swarmStore.getTranscript(swarmId, 'case-1::dm');
    assert.ok(tr.some(t => t.role === 'user_dm' && t.private === true && !t.content.includes('sk-primary-test-9999')));
    const trMain = await swarmStore.getTranscript(swarmId, 'case-1');
    assert.equal(trMain.some(t => t.role === 'user_dm' || t.role === 'assistant_dm'), false);
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
    runStore.close();
  }
});

test('QUOTA_EXHAUSTED releases task cleanly as UNRESOLVED without retrying HTTP 429', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
  const forumStore = await openForumAuthorStore(idb, { limit: 60 });
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });
  const swarmStore = createSwarmStore({ inMemory: true });
  let hits = 0;

  const runtime = createSwarmRuntime({
    store: swarmStore,
    fetchFn: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      if (sys.includes('You are @coordinator')) {
        return makeCoordinatorReply(body);
      }
      hits += 1;
      return new Response(
        JSON.stringify({ error: { code: 'insufficient_quota', message: 'Quota hit' } }),
        { status: 429, headers: { 'Retry-After': '10' } }
      );
    },
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-primary-test-9999',
    doc,
    officialStore,
    forumStore,
    auditStore,
    runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5 },
  });

  try {
    const res = await runtime.startAuditSwarm({
      goal: 'Quota pause test',
      explicitConsent: true,
      autoScoutTechDocs: false,
      snapshotInputs: {
        officialSnapshots: [
          {
            url: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/',
            html: '<html><head><title>Settings - Enterprise Home Screen 5.0</title></head><body><h1>Enterprise Home Screen 5.0</h1><h2 id="usb">USB Debugging</h2><p>USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml and Admin Mode does not toggle it automatically.</p></body></html>',
          },
        ],
      },
      adHocQuestions: [
        {
          id: 'ADHOC-quota-1',
          product: 'ehs',
          version: '5.0',
          question: 'How does USB debugging behave in EHS 5.0?',
        },
      ],
    });
    assert.equal(res.ok, true);
    // Worker + blind verifier each attempt once and stop with ZERO retries on HTTP 429!
    assert.equal(hits, 2);
    assert.equal(res.data.runRecord.caseLedger[0].finalDisposition, 'UNRESOLVED');
    assert.match(res.data.runRecord.caseLedger[0].gateReason, /QUOTA_EXHAUSTED/);
    assert.equal(
      res.data.snapshot.plan.tasks.find(t => t.caseId === 'ADHOC-quota-1').status,
      'unresolved'
    );
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
  }
});

test('startRun supports engine:swarm with strict same-origin verifier key isolation', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();
  const swarmStore = createSwarmStore({ inMemory: true });
  let capturedVerifierKey = 'SENTINEL';

  const orch = createHarnessOrchestrator({ indexedDB: idb, doc, locks });
  const run = await orch.startRun({
    engine: 'swarm',
    goal: 'Orchestrator swarm bridge test',
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-primary-only-1234',
    verifierProviderConfig: GEMINI_CFG,
    verifierApiKey: '',
    explicitConsent: true,
    swarmStore,
    swarmRuntimeFactory: opts => {
      capturedVerifierKey = opts.verifierApiKey;
      return {
        async startAuditSwarm() {
          return {
            ok: true,
            data: {
              swarmId: 'sw-bridge-1',
              runRecord: {
                schema: 'zebra-egm-harness-run/v1',
                provenance: 'LOCAL_BROWSER_MULTI_AGENT_SWARM',
                runId: 'run-bridge-1',
                goal: 'Orchestrator swarm bridge test',
                productScope: ['ehs'],
                allowRepeatRuns: false,
                autoScoutTechDocs: true,
                hookConfig: {},
                hookLedger: [],
                hookStats: { total: 0, pass: 0, warn: 0, block: 0, loop: 0, bypassed: 0, byHook: {} },
                providerSnapshot: OPENAI_CFG,
                skillCatalogVersion: '2.3.0',
                skillCatalogSha256: 'a'.repeat(64),
                budget: { maxCases: 5, maxGateIterations: 1, maxModelCalls: 12, modelCallsUsed: 0, gateIterationsUsed: 0 },
                inputs: { forumUrls: [], officialUrls: [], adHocQuestions: [], resolvedForumVersionsByUrl: {} },
                resolvedAdHocEditions: {},
                status: 'COMPLETED_PENDING_HUMAN_REVIEW',
                pauseReason: null,
                currentStage: 'DONE',
                stages: {},
                plannerSummary: null,
                collectorSummary: null,
                scoutSummary: null,
                batch: [],
                skippedCases: [],
                targetedTermsByCaseId: {},
                llmLedger: [],
                caseLedger: [],
                patterns: null,
                writerReport: null,
                humanReviews: [],
                events: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                swarmSummary: {
                  swarmId: 'sw-bridge-1',
                  title: 'Bridge test',
                  headSeq: 2,
                  memberCount: 3,
                  verifiedByCrossModel: true,
                  bundleAvailable: true,
                },
              },
            },
          };
        },
        cancelSwarm() {},
        pauseSwarm() {},
      };
    },
  });

  assert.equal(capturedVerifierKey, '');
  assert.equal(run.swarmSummary.swarmId, 'sw-bridge-1');
  assert.equal(run.provenance, 'LOCAL_BROWSER_MULTI_AGENT_SWARM');
});

test('Stage 6B rejects 6B_FRESH_CORRECTION judgment carrying a fabricated sibling citation', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();
  const forumHtml = `<article class="node node--type-forum forum-topic-page">
    <header class="forum-topic__header"><h1 class="forum-topic__title">EHS 5.0 USB debugging missing note</h1></header>
    <main class="forum-topic__content"><div class="forum-topic__body"><p>In Enterprise Home Screen 5.0, does Admin Mode always enable USB debugging?</p></div></main>
  </article>`;
  const ehsHtml = `<html><head><title>EHS 5.0 Settings</title></head><body>
    <h1>Enterprise Home Screen 5.0</h1>
    <h2 id="usb">USB Debugging</h2>
    <p>USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml on Zebra devices.</p>
  </body></html>`;

  let saw6B = false;
  const orch = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      const usr = body.messages[1].content;
      if (sys.includes('You are ANALYST') || sys.includes('You are GOLDFISH_REVIEWER')) {
        const m = usr.match(/:\s*(\[[\s\S]*?\])\n\n/);
        const cases = m ? JSON.parse(m[1]) : [];
        return new Response(
          JSON.stringify({
            model: body.model,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(
                    cases.map(c => ({
                      id: c.id,
                      humanFindApply: 'DIRECT_AND_COMPLETE',
                      answerability: 'COMPLETE',
                      writerAction: 'NO_CHANGE',
                      primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                      cautiousAnswer: 'Explicitly controlled via usb_debugging.',
                      missingContext: 'None.',
                      claims: [
                        {
                          id: 'C1',
                          text: 'USB debugging requires the usb_debugging tag because Admin Mode controls it.',
                          citations: [
                            {
                              evidenceId: 'E1',
                              quote:
                                'USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml',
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
          { status: 200 }
        );
      }
      if (sys.includes('CLAIM_CRITIC')) {
        const m = usr.match(/:\s*(\[[\s\S]*?\])\n\n/);
        const cases = m ? JSON.parse(m[1]) : [];
        return new Response(
          JSON.stringify({
            model: body.model,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(
                    cases.map(c => ({
                      id: c.id,
                      judgments: [{ neutralId: 'N1', verdict: 'UNKNOWN', reason: 'Needs narrowing' }],
                    }))
                  ),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (sys.includes('CLAIM_CORRECTOR')) {
        const m = usr.match(/:\s*(\[[\s\S]*?\])\n\n/);
        const cases = m ? JSON.parse(m[1]) : [];
        return new Response(
          JSON.stringify({
            model: body.model,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(
                    cases.map(c => ({
                      id: c.id,
                      corrections: c.tasks.map(t => ({
                        claimId: t.claimId,
                        disposition: 'NARROWED',
                        revised: 'USB debugging is controlled via the usb_debugging tag.',
                        citations: [
                          {
                            evidenceId: 'E1',
                            quote:
                              'USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml',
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
      if (sys.includes('FRESH_CORRECTION_REVIEW')) {
        saw6B = true;
        const m = usr.match(/:\s*(\[[\s\S]*?\])\n\n/);
        const cases = m ? JSON.parse(m[1]) : [];
        return new Response(
          JSON.stringify({
            model: body.model,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(
                    cases.map(c => ({
                      id: c.id,
                      judgments: c.candidates.map(cand => ({
                        id: cand.id,
                        verdict: 'SUPPORTED',
                        // 1 valid citation + 1 fabricated sibling citation → MUST be rejected by Stage 6B!
                        citations: [
                          {
                            evidenceId: 'E1',
                            quote:
                              'USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml',
                          },
                          {
                            evidenceId: 'E99',
                            quote: 'Fabricated sibling citation inside 6B verification.',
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
      return new Response(
        JSON.stringify({
          model: body.model,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({ executiveSummary: 'Done.', caseNarratives: [] }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    },
  });

  const run = await orch.startRun({
    goal: 'Stage 6B fabricated sibling rejection check',
    productScope: ['ehs'],
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-test-key-1234',
    explicitConsent: true,
    autoScoutTechDocs: false,
    budget: { maxCases: 2, maxGateIterations: 0, maxModelCalls: 12 },
    snapshotInputs: {
      forumSnapshots: [{ url: 'https://developer.zebra.com/thread/9001', html: forumHtml }],
      officialSnapshots: [{ url: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/', html: ehsHtml }],
    },
  });

  assert.equal(saw6B, true, 'Expected Stage 6B to execute');
  const entry = run.caseLedger[0];
  // The narrowed 6B claim must NOT appear in verifiedClaims because 6B attached a fabricated sibling citation!
  assert.equal(
    entry.verifiedClaims.some(vc => vc.text === 'USB debugging is controlled via the usb_debugging tag.'),
    false
  );
});

test('Wave 2B P0 verifierSys schema, Round-2 enum reminder, P1 empty thread pruning & word-boundary title', () => {
  const vSys = buildSwarmVerifierSystemPrompt();
  const wSys = buildSwarmWorkerSystemPrompt('case-10');
  const rem = buildSwarmEnumReminderText();

  for (const key of [
    '"id"',
    '"humanFindApply"',
    '"answerability"',
    '"writerAction"',
    '"primaryTheme"',
    '"claims"',
    '"claim"',
    '"citations"',
    '"linterResponses"',
    '"counterexampleFound"',
    '"challengeReason"',
  ]) {
    assert.ok(vSys.includes(key), `verifierSys missing required key ${key}`);
  }
  for (const enumList of [
    HUMAN_FIND_APPLY_VALUES,
    ANSWERABILITY_VALUES,
    WRITER_ACTION_VALUES,
    PRIMARY_THEMES,
  ]) {
    for (const val of enumList) {
      assert.ok(vSys.includes(val), `verifierSys missing enum value ${val}`);
      assert.ok(wSys.includes(val), `workerSys missing enum value ${val}`);
      assert.ok(rem.includes(val), `enum reminder missing enum value ${val}`);
    }
  }
  assert.ok(vSys.includes('Post plain concise prose to #verify (or #review during debate); put structured JSON only in submit_verdict or your final verdict payload.'));
  assert.ok(wSys.includes('Post plain concise prose to #cases (or #review during debate);'));
  assert.ok(wSys.includes('Put structured JSON only in submit_verdict or your final verdict payload.'));
  assert.ok(vSys.includes('Never paste raw JSON or full verdicts into post_message.'));
  assert.ok(wSys.includes('Never paste raw JSON or full verdicts into post_message.'));
  assert.ok(vSys.includes('NEVER put a primaryTheme value in humanFindApply'));

  const longGoal =
    'Evaluate ten Zebra TechDocs cases with live Pause/Resume verification and independent peer review';
  const legacySnap = {
    anchor: { swarm_id: 'sw-legacy', status: 'COMPLETED' },
    title: longGoal.slice(0, 55), // cuts mid-word "Pause/Resum"
    plan: {
      goal: longGoal,
      tasks: [
        { id: 'task-1', caseId: 'C1', owner: 'case-1', status: 'done' },
        { id: 'task-2', caseId: 'C2', owner: 'case-2', status: 'done' },
      ],
      threads: [
        { id: 'discover', label: 'Discover', status: 'done', progress: 1 },
        { id: 'lint', label: 'Docs Lint', status: 'done', progress: 1 },
        { id: 'review', label: 'Review & Verify', status: 'done', progress: 1 },
        { id: 'synthesize', label: 'Synthesize', status: 'done', progress: 1 },
      ],
    },
  };
  const planSnap = buildSwarmPlanSnapshot(legacySnap);
  assert.equal(planSnap.threads.length, 1);
  assert.equal(planSnap.threads[0].id, 'review');
  assert.deepEqual(planSnap.threads[0].taskIds, ['task-1', 'task-2']);
  assert.equal(planSnap.title, 'Evaluate ten Zebra TechDocs cases with live');
  assert.equal(planSnap.title.includes('Pause/Resum'), false);
  assert.ok(planSnap.title.length <= 80);
});

test('v0.63 regression: callRoleModelWithLoop keeps tools open after post_message and closes tools on final verdict turn', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
  const forumStore = await openForumAuthorStore(idb, { limit: 60 });
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });
  const swarmStore = createSwarmStore({ inMemory: true });

  const ehsHtml = `<html><head><title>Settings - Enterprise Home Screen 5.0</title></head><body>
    <h1>Enterprise Home Screen 5.0</h1>
    <h2 id="usb">USB Debugging</h2>
    <p>USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml and Admin Mode does not toggle it automatically.</p>
  </body></html>`;

  const requestLog = [];
  let seqCall = 0;

  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const sys = body.messages[0].content;
    if (sys.includes('You are @coordinator')) {
      return makeCoordinatorReply(body);
    }
    const usr = body.messages[1].content;
    const isVerifier = sys.includes('You are @verifier');
    const caseId = usr.includes('ADHOC-loop-readboard') ? 'ADHOC-loop-readboard' : 'ADHOC-loop-postmsg';
    const roleTag = `${caseId}:${isVerifier ? 'verifier' : 'worker'}`;
    const hasToolsField = Object.prototype.hasOwnProperty.call(body, 'tools');
    const hasToolChoiceField = Object.prototype.hasOwnProperty.call(body, 'tool_choice');
    const lastUserMsg = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
    requestLog.push({ roleTag, hasToolsField, hasToolChoiceField, lastUserMsg });
    seqCall += 1;

    // Simulate a model that ALWAYS emits tool_calls whenever tools are supplied!
    if (hasToolsField) {
      const toolName = caseId === 'ADHOC-loop-postmsg' ? 'post_message' : 'read_board';
      const toolArgs =
        toolName === 'post_message'
          ? { text: 'Concise finding ready for review.', channel: isVerifier ? 'verify' : 'cases' }
          : { limit: 5 };
      return makeToolCallResponse(body.model, [{ id: `call_${seqCall}`, name: toolName, args: toolArgs }]);
    }

    // Tool-less final synthesis call: emit valid schema JSON with finish_reason: stop
    return new Response(
      JSON.stringify({
        model: body.model,
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                id: caseId,
                humanFindApply: 'DIRECT_AND_COMPLETE',
                answerability: 'COMPLETE',
                coreTaskAnswerability: 'COMPLETE',
                writerAction: 'NO_CHANGE',
                primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                rootCauseKey: 'doc-complete-no-defect',
                coreSectionLocated: true,
                cautiousAnswer: 'USB debugging is controlled explicitly via usb_debugging.',
                missingContext: 'None.',
                claims: [
                  {
                    id: 'C1',
                    text: 'Admin Mode does not toggle USB debugging automatically.',
                    citations: [
                      {
                        evidenceId: 'E1',
                        quote:
                          'USB debugging is controlled explicitly via the usb_debugging tag in enterprisehomescreen.xml',
                      },
                    ],
                  },
                ],
                linterResponses: [],
                counterexampleFound: false,
                counterexampleNote: '',
              }),
            },
          },
        ],
      }),
      { status: 200 }
    );
  };

  const runtime = createSwarmRuntime({
    store: swarmStore,
    fetchFn: mockFetch,
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-primary-test-9999',
    doc,
    officialStore,
    forumStore,
    auditStore,
    runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5 },
  });

  try {
    const res = await runtime.startAuditSwarm({
      goal: 'Verify open multi-turn tools after post_message and tool-less final turn',
      explicitConsent: true,
      autoScoutTechDocs: false,
      snapshotInputs: {
        officialSnapshots: [
          { url: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/', html: ehsHtml },
        ],
      },
      adHocQuestions: [
        {
          id: 'ADHOC-loop-readboard',
          product: 'ehs',
          version: '5.0',
          question: 'Does Admin Mode toggle USB debugging automatically?',
        },
        {
          id: 'ADHOC-loop-postmsg',
          product: 'ehs',
          version: '5.0',
          question: 'Where is USB debugging configured in EHS 5.0?',
        },
      ],
    });

    assert.equal(res.ok, true, res.error);
    const { runRecord } = res.data;
    const expectedClosePrompt =
      'Tool calls are now closed. Return ONLY the final JSON payload matching the exact schema above (no prose, no markdown fences, no tool calls).';

    for (const cid of ['ADHOC-loop-readboard', 'ADHOC-loop-postmsg']) {
      const entry = runRecord.caseLedger.find(c => c.id === cid);
      assert.equal(entry.finalDisposition, 'NO_CHANGE_CANDIDATE', `${cid} must not exhaust as ERROR`);
      assert.equal(entry.analystAssessment.schemaValid, true);
      assert.equal(entry.goldfishAssessment.schemaValid, true);
    }

    // With compact worker/verifier turn cap (4) and tools kept OPEN after post_message: 3 open tool turns + 1 tool-less final turn!
    for (const roleTag of [
      'ADHOC-loop-readboard:worker',
      'ADHOC-loop-readboard:verifier',
      'ADHOC-loop-postmsg:worker',
      'ADHOC-loop-postmsg:verifier',
    ]) {
      const calls = requestLog.filter(r => r.roleTag === roleTag);
      assert.equal(calls.length, 4, `${roleTag} expected 3 open tool turns + 1 tool-less verdict turn`);
      assert.ok(calls.slice(0, 3).every(c => c.hasToolsField && c.hasToolChoiceField));
      assert.equal(calls[3].hasToolsField, false, `${roleTag} final call must omit tools`);
      assert.equal(calls[3].hasToolChoiceField, false, `${roleTag} final call must omit tool_choice`);
      assert.equal(calls[3].lastUserMsg, expectedClosePrompt);
    }
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
  }
});

test('ADHOC-real-eb-btnbar1 submitted with version 3.3 triggers editionMismatch and holds UNRESOLVED without blaming EB 3.3', async () => {
  const idb = createMemoryIndexedDB();
  const doc = createMinimalDomDocument();
  const officialStore = await openOfficialDocumentStore(idb, { limit: 60 });
  const forumStore = await openForumAuthorStore(idb, { limit: 60 });
  const auditStore = await openVersionAuditStore(idb, { limit: 60 });
  const swarmStore = createSwarmStore({ inMemory: true });
  const eb33Html = `<html><head><title>ButtonBar - Enterprise Browser 3.3</title></head><body><h1>Enterprise Browser 3.3</h1><h2 id="syntax">Syntax</h2><p>e.g. buttonBar1.show();</p></body></html>`;

  const runtime = createSwarmRuntime({
    store: swarmStore,
    providerConfig: OPENAI_CFG,
    apiKey: 'sk-primary-test-9999',
    doc,
    officialStore,
    forumStore,
    auditStore,
    runtimeOptions: { monitorIntervalMs: 60000, flushDelayMs: 5 },
    fetchFn: async (_u, opts) => {
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      if (sys.includes('You are @coordinator')) return makeCoordinatorReply(body);
      return new Response(
        JSON.stringify({
          model: body.model,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  id: 'ADHOC-real-eb-btnbar1',
                  humanFindApply: 'TERMINOLOGY_OR_CONTRACT_CONFLICT',
                  answerability: 'PARTIAL',
                  coreTaskAnswerability: 'PARTIAL',
                  writerAction: 'REVIEW_CANDIDATE',
                  primaryTheme: 'CONTRACT_TERMINOLOGY_CONSISTENCY',
                  rootCauseKey: 'api-casing-mismatch',
                  defectiveEvidenceId: 'E1',
                  defectiveAnchor: 'syntax',
                  cautiousAnswer: 'Confirm edition.',
                  missingContext: 'Edition mismatch.',
                  challengeReason: 'Submitted version differs from inline EB 1.7 mention.',
                  claims: [{ id: 'C1', text: 'Syntax shows buttonBar1.show().', citations: [{ evidenceId: 'E1', quote: 'e.g. buttonBar1.show();' }] }],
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
    const res = await runtime.startAuditSwarm({
      goal: 'EB 3.3 vs inline EB 1.7 mismatch guard test',
      explicitConsent: true,
      autoScoutTechDocs: false,
      snapshotInputs: {
        officialSnapshots: [{ url: 'https://techdocs.zebra.com/enterprise-browser/3-3/api/buttonbar/', html: eb33Html }],
      },
      adHocQuestions: [
        {
          id: 'ADHOC-real-eb-btnbar1',
          title: 'ButtonBar in EB 1.7',
          product: 'enterprise-browser',
          version: '3.3',
          question: 'ButtonBar1.show() fails in EB 1.7.',
        },
      ],
    });
    assert.equal(res.ok, true, res.error);
    assert.equal(res.data.snapshot.meta.editionMismatches.length, 1);
    assert.equal(res.data.snapshot.meta.editionMismatches[0].caseId, 'ADHOC-real-eb-btnbar1');
    assert.equal(res.data.runRecord.caseLedger[0].finalDisposition, 'UNRESOLVED');
    assert.match(res.data.runRecord.caseLedger[0].gateReason, /Edition mismatch/);
    assert.equal(res.data.runRecord.caseLedger[0].proposedRevisionDraft, null);
  } finally {
    runtime.dispose();
    officialStore.close();
    forumStore.close();
    auditStore.close();
  }
});

test('Wave 1B hygiene: zero innerHTML, zero inline styles, zero forbidden dev tokens, pure LF', () => {
  const forbiddenTokens = [
    '192.' + '168.',
    'c3d' + 'gx0',
    '127.0.' + '0.1',
    'local' + 'host',
    'northwestern' + '.edu',
    'classic-harness' + '.html',
  ];
  const files = [
    path.join(EXT_DIR, 'swarm/swarm-runtime.mjs'),
    path.join(__dirname, 'swarm-runtime-v62.test.mjs'),
  ];
  for (const fp of files) {
    const raw = fs.readFileSync(fp, 'utf8');
    assert.equal(raw.includes('\r'), false, `${fp} must use pure LF`);
    assert.equal(new RegExp('\\.' + 'innerHTML\\b').test(raw), false, `${fp} must not use forbidden HTML sink`);
    assert.equal(new RegExp("setAttribute\\s*\\(\\s*['\"]style['\"]").test(raw), false, `${fp} must not set inline style attribute`);
    for (const tok of forbiddenTokens) {
      assert.equal(raw.includes(tok), false, `${fp} contains forbidden dev token`);
    }
  }
  assert.equal(SWARM_RUNTIME_DEFAULTS.maxTurnsPerWake, 6);
  assert.equal(SWARM_RUNTIME_DEFAULTS.maxTotalLlmCalls, 220);
  assert.equal(SWARM_RUNTIME_DEFAULTS.maxCoordinatorTurns, 60);
  assert.equal(SWARM_RUNTIME_DEFAULTS.turnTimeoutMs, 90000);
  assert.equal(SWARM_RUNTIME_DEFAULTS.maxMalformedJsonRetries, 2);
  assert.equal(SWARM_RUNTIME_DEFAULTS.maxPeerRounds, 2);
});
