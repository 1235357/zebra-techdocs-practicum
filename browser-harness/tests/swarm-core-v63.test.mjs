import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CREDENTIAL_KEY_RE,
  DEFAULT_CHANNELS,
  DEFAULT_HELPER_CAP,
  DEFAULT_LIVE_WORKER_CAP,
  MAX_LIVE_WORKER_CAP_OVERRIDE,
  NON_SECRET_TOKEN_COUNT_KEYS,
  checkMemberMentions,
  createSwarmStore,
  exportSwarmBundle,
  filterExportableTurns,
  importSwarmBundle,
  isVerifierOrColdRole,
  matchesMemberOrNumericGroup,
  reconstructChannelRegistry,
  seesMessage,
  stripCredentialKeys,
} from '../extension/swarm/swarm-board.mjs';
import {
  EVENT_MESSAGES_APPENDED,
  createQuotaPauseTracker,
  createWakeEngine,
} from '../extension/swarm/swarm-wake.mjs';
import {
  SWARM_TOOL_DEFINITIONS,
  buildFallbackToolPrompt,
  executeSwarmTool,
  getAllowedToolNamesForRole,
  getToolDefinitionsForRole,
  parseFallbackToolCalls,
  putScratchpad,
} from '../extension/swarm/swarm-tools.mjs';
import {
  listDocSections,
  readDocSection,
  searchDocSections,
  selectIntentSections,
  splitSections,
} from '../extension/intent-section-selection.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');
const swarmDir = path.join(extDir, 'swarm');

function buildDynamicDevTokens() {
  return [
    ['192', '168', ''].join('.'),
    ['c3d', 'gx0'].join(''),
    ['127', '0', '0', '1'].join('.'),
    ['local', 'host'].join(''),
    ['north', 'western', '.', 'edu'].join(''),
    ['classic-', 'harness.', 'html'].join(''),
  ];
}

test('hygiene: LF-only, zero innerHTML, zero inline styles, zero forbidden dev tokens across Wave 1A files', async () => {
  const targets = [
    path.join(swarmDir, 'swarm-board.mjs'),
    path.join(swarmDir, 'swarm-wake.mjs'),
    path.join(swarmDir, 'swarm-tools.mjs'),
    path.join(extDir, 'intent-section-selection.mjs'),
  ];
  const tokens = buildDynamicDevTokens();
  for (const filePath of targets) {
    const raw = await fs.readFile(filePath, 'utf8');
    const name = path.basename(filePath);
    assert.equal(raw.includes('\r'), false, `${name} must use pure LF`);
    assert.equal(/\.innerHTML\b/.test(raw), false, `${name} must not use innerHTML`);
    assert.equal(/setAttribute\(\s*['"]style['"]/i.test(raw), false, `${name} must not set inline styles`);
    assert.equal(/\sstyle\s*=\s*['"]/i.test(raw), false, `${name} must not contain style=""`);
    for (const tok of tokens) {
      assert.equal(raw.toLowerCase().includes(tok.toLowerCase()), false, `${name} leaked restricted token`);
    }
  }
  const testSelf = await fs.readFile(fileURLToPath(import.meta.url), 'utf8');
  assert.equal(testSelf.includes('\r'), false, 'swarm-core-v63.test.mjs must use pure LF');
  for (const tok of tokens) {
    assert.equal(testSelf.toLowerCase().includes(tok.toLowerCase()), false, 'swarm-core-v63.test.mjs leaked restricted token');
  }
  const boardRaw = await fs.readFile(path.join(swarmDir, 'swarm-board.mjs'), 'utf8');
  assert.equal(/^\s*import\s+/m.test(boardRaw), false, 'swarm-board.mjs must remain import-free');
});

test('swarm-board v0.66.0: 7 channels, caps, matchesMemberOrNumericGroup, unanchored CREDENTIAL_KEY_RE + 10-key allowlist', () => {
  assert.deepEqual(DEFAULT_CHANNELS, [
    'main',
    'intake',
    'docs',
    'cases',
    'verify',
    'review',
    'patterns',
  ]);
  assert.equal(DEFAULT_LIVE_WORKER_CAP, 32);
  assert.equal(MAX_LIVE_WORKER_CAP_OVERRIDE, 48);
  assert.equal(DEFAULT_HELPER_CAP, 2);

  assert.equal(matchesMemberOrNumericGroup('case-1', 'case'), true);
  assert.equal(matchesMemberOrNumericGroup('CASE-12', 'case'), true);
  assert.equal(matchesMemberOrNumericGroup('case-1-sub', 'case'), false);
  assert.equal(matchesMemberOrNumericGroup('verifier-3', 'verifier'), true);
  assert.equal(matchesMemberOrNumericGroup('verifier-a', 'verifier'), false);
  assert.equal(matchesMemberOrNumericGroup('coordinator', 'coordinator'), true);

  // Unanchored secret stripping including camelCase/snake_case token and private_key/privateKey
  assert.equal(CREDENTIAL_KEY_RE.test('sessionToken'), true);
  assert.equal(CREDENTIAL_KEY_RE.test('csrfToken'), true);
  assert.equal(CREDENTIAL_KEY_RE.test('my_token'), true);
  assert.equal(CREDENTIAL_KEY_RE.test('verifierApiKey'), true);
  assert.equal(CREDENTIAL_KEY_RE.test('primaryApiKey'), true);
  assert.equal(CREDENTIAL_KEY_RE.test('apiKeyForNewPreset'), true);
  assert.equal(CREDENTIAL_KEY_RE.test('privateKey'), true);
  assert.equal(CREDENTIAL_KEY_RE.test('private_key'), true);
  assert.equal(CREDENTIAL_KEY_RE.test('private-key'), true);

  const allowlistedKeys = [
    'promptTokens',
    'completionTokens',
    'totalTokens',
    'maxTokens',
    'tokenCount',
    'tokensTotal',
    'tokensPrompt',
    'tokensCompletion',
    'inputTokens',
    'outputTokens',
  ];
  assert.equal(NON_SECRET_TOKEN_COUNT_KEYS.size, 10);
  const input = {
    verifierApiKey: 'sk-1',
    primaryApiKey: 'sk-2',
    apiKeyForNewPreset: 'sk-3',
    sessionToken: 'tok-1',
    csrfToken: 'tok-2',
    my_token: 'tok-3',
    privateKey: 'pk-1',
    private_key: 'pk-2',
    safeField: 'ok',
    promptTokensSecret: 'drop-me',
  };
  for (const k of allowlistedKeys) input[k] = 42;
  const cleaned = stripCredentialKeys(input);
  for (const secretKey of [
    'verifierApiKey',
    'primaryApiKey',
    'apiKeyForNewPreset',
    'sessionToken',
    'csrfToken',
    'my_token',
    'privateKey',
    'private_key',
    'promptTokensSecret',
  ]) {
    assert.equal(secretKey in cleaned, false, `${secretKey} must be stripped`);
  }
  assert.equal(cleaned.safeField, 'ok');
  for (const k of allowlistedKeys) {
    assert.equal(cleaned[k], 42, `allowlisted key ${k} must survive`);
  }
});

test('swarm-board v0.66.0: Pass-1 blindness barrier in seesMessage and checkMemberMentions (rejectInvalid)', () => {
  const members = [
    { name: 'coordinator', role: 'coordinator', phase: 'RUNNING', initial_channels: ['*'] },
    { name: 'docs', role: 'docs', phase: 'RUNNING', initial_channels: ['main', 'docs', 'cases'] },
    { name: 'case-1', role: 'worker', phase: 'RUNNING', initial_channels: ['main', 'intake', 'docs', 'cases'] },
    { name: 'case-2', role: 'worker', phase: 'RUNNING', initial_channels: ['main', 'intake', 'docs', 'cases'] },
    { name: 'verifier-1', role: 'verifier', phase: 'RUNNING', initial_channels: ['main', 'intake', 'docs', 'verify'] },
    { name: 'verifier-2', role: 'verifier', phase: 'RUNNING', initial_channels: ['main', 'intake', 'docs', 'verify'] },
    { name: 'dead-1', role: 'worker', phase: 'KILLED', initial_channels: ['main'] },
  ];
  const registry = reconstructChannelRegistry([], members);
  registry.review = { name: 'review', archived: false, members: ['case-1', 'verifier-1'] };

  // seesMessage blocks @all, numeric-group @verifier/@case, @#verify/@#cases across Pass-1 boundary
  const caseLeakAll = { seq: 1, agent: 'case-1', channel: 'main', kind: '', text: '@all verdict REVIEW_CANDIDATE' };
  const caseLeakGroup = { seq: 2, agent: 'case-1', channel: 'cases', kind: '', text: '@verifier check this' };
  const verifLeakCh = { seq: 3, agent: 'verifier-1', channel: 'verify', kind: '', text: '@#cases blind note' };
  const verifMainStatus = { seq: 4, agent: 'coordinator', channel: 'main', kind: '', text: '@all intake ready' };
  const ctxBlind = { messages: [caseLeakAll, caseLeakGroup, verifLeakCh, verifMainStatus], channelRegistry: registry, members };

  assert.equal(seesMessage(ctxBlind, members[4], caseLeakAll), false);
  assert.equal(seesMessage(ctxBlind, members[4], caseLeakGroup), false);
  assert.equal(seesMessage(ctxBlind, members[2], verifLeakCh), false);
  assert.equal(seesMessage(ctxBlind, members[2], verifMainStatus), true);
  assert.equal(seesMessage(ctxBlind, members[0], caseLeakAll), true); // coordinator sees all

  // Paired on #review with activeReviewPairs allows ONLY that pair on #review
  const reviewMsg = { seq: 5, agent: 'case-1', channel: 'review', kind: '', text: '@verifier-1 challenge' };
  const casesMsgAfterPair = { seq: 6, agent: 'case-1', channel: 'cases', kind: '', text: '@verifier-1 wrong channel' };
  const ctxPaired = {
    messages: [...ctxBlind.messages, reviewMsg, casesMsgAfterPair],
    channelRegistry: registry,
    members,
    activeReviewPairs: new Set(['case-1::verifier-1']),
  };
  assert.equal(seesMessage(ctxPaired, members[4], reviewMsg), true); // verifier-1 paired
  assert.equal(seesMessage(ctxPaired, members[5], reviewMsg), false); // verifier-2 NOT paired
  assert.equal(seesMessage(ctxPaired, members[4], casesMsgAfterPair), false); // wrong channel

  // Legacy default rejectInvalid = false remains ok:true with populated violation arrays
  const legacyRes = checkMemberMentions(members, registry, '@main @case-1 @verifier-1 @ghost @dead-1', {
    senderName: 'case-1',
  });
  assert.equal(legacyRes.ok, true);
  assert.deepEqual(legacyRes.channelAsMemberMentions, ['main']);
  assert.deepEqual(legacyRes.selfMentions, ['case-1']);
  assert.deepEqual(legacyRes.blindBarrierViolations, ['verifier-1']);
  assert.deepEqual(legacyRes.unknownMembers, ['ghost']);
  assert.deepEqual(legacyRes.killedMembers, ['dead-1']);

  // rejectInvalid = true enforces every code
  assert.equal(
    checkMemberMentions(members, registry, '@all leak', { senderName: 'case-1', rejectInvalid: true }).errorCode,
    'BLIND_BARRIER_VIOLATION'
  );
  assert.equal(
    checkMemberMentions(members, registry, '@verifier leak', { senderName: 'case-1', rejectInvalid: true }).errorCode,
    'BLIND_BARRIER_VIOLATION'
  );
  assert.equal(
    checkMemberMentions(members, registry, '@#verify leak', { senderName: 'case-1', rejectInvalid: true }).errorCode,
    'BLIND_BARRIER_VIOLATION'
  );
  assert.equal(
    checkMemberMentions(members, registry, '@#cases leak', { senderName: 'verifier-1', rejectInvalid: true }).errorCode,
    'BLIND_BARRIER_VIOLATION'
  );
  assert.equal(
    checkMemberMentions(members, registry, '@main hi', { senderName: 'coordinator', rejectInvalid: true }).errorCode,
    'CHANNEL_AS_MEMBER_MENTION'
  );
  assert.equal(
    checkMemberMentions(members, registry, '@cases hi', { senderName: 'coordinator', rejectInvalid: true }).errorCode,
    'CHANNEL_AS_MEMBER_MENTION'
  );
  // Real roster member named "docs" is allowed even though #docs is also a channel name
  assert.equal(
    checkMemberMentions(members, registry, '@docs check advisories', { senderName: 'coordinator', rejectInvalid: true }).ok,
    true
  );
  assert.equal(
    checkMemberMentions(members, registry, '@case-1 note', { senderName: 'case-1', rejectInvalid: true }).errorCode,
    'SELF_MENTION_FORBIDDEN'
  );
  assert.equal(
    checkMemberMentions(members, registry, '@ghost note', { senderName: 'coordinator', rejectInvalid: true }).errorCode,
    'UNKNOWN_MENTION_TARGET'
  );
  assert.equal(
    checkMemberMentions(members, registry, '@dead-1 note', { senderName: 'coordinator', rejectInvalid: true }).errorCode,
    'TARGET_KILLED'
  );
  assert.equal(
    checkMemberMentions(members, registry, '@verifier-1 challenge', {
      senderName: 'case-1',
      rejectInvalid: true,
      activeReviewPairs: new Set(['case-1::verifier-1']),
      channel: 'review',
    }).ok,
    true
  );
  assert.equal(
    checkMemberMentions(members, registry, '@verifier-1 leak', {
      senderName: 'case-1',
      rejectInvalid: true,
      activeReviewPairs: new Set(['case-1::verifier-1']),
      channel: 'cases',
    }).errorCode,
    'BLIND_BARRIER_VIOLATION'
  );
});

test('swarm-board v0.66.0: reconstructChannelRegistry seeds initial_channels, private DM export filter, composite scratchpads', async () => {
  const store = createSwarmStore({ inMemory: true });
  await store.createSwarm({ swarmId: 'sw-v63-board', title: 'V63 Board', coordinatorModel: 'm1' });
  await store.addMembers('sw-v63-board', [
    {
      name: 'case-1',
      role: 'worker',
      phase: 'RUNNING',
      initial_channels: ['main', 'intake', 'docs', 'cases'],
      channels: ['main', 'intake', 'docs', 'cases'],
      workspace: 'swarm://sw-v63-board/case-1',
    },
    {
      name: 'verifier-1',
      role: 'verifier',
      phase: 'RUNNING',
      initial_channels: ['main', 'intake', 'docs', 'verify'],
      channels: ['main', 'intake', 'docs', 'verify'],
      workspace: 'swarm://sw-v63-board/verifier-1',
    },
  ]);

  const seeded = reconstructChannelRegistry([], (await store.getSnapshot('sw-v63-board')).members);
  assert.deepEqual(seeded.cases.members, ['case-1']);
  assert.deepEqual(seeded.verify.members, ['verifier-1']);
  assert.deepEqual(seeded.intake.members.sort(), ['case-1', 'verifier-1']);

  // Export excludes private DMs and preserves exact 4 files
  const snap = await store.getSnapshot('sw-v63-board');
  snap.messages.push({ seq: 1, agent: 'user', kind: 'dm', private: true, channel: 'main', text: 'PRIVATE_DM_SECRET' });
  snap.messages.push({ seq: 2, agent: 'coordinator', kind: '', channel: 'main', text: 'public post' });
  snap.members[0].transcript = [
    { role: 'user_dm', private: true, content: 'PRIVATE_TURN_SECRET' },
    { role: 'assistant_dm', private: true, content: 'PRIVATE_REPLY_SECRET' },
    { role: 'assistant', content: 'PUBLIC_TURN_OK', sessionToken: 'DROP_TOK' },
  ];
  const bundle = exportSwarmBundle(snap);
  assert.deepEqual(Object.keys(bundle.files).sort(), ['board.jsonl', 'members.json', 'plan.json', 'swarm.json', 'view.json']);
  assert.equal(bundle.files['board.jsonl'].includes('PRIVATE_DM_SECRET'), false);
  assert.equal(bundle.files['board.jsonl'].includes('public post'), true);
  assert.equal(bundle.files['members.json'].includes('PRIVATE_TURN_SECRET'), false);
  assert.equal(bundle.files['members.json'].includes('PRIVATE_REPLY_SECRET'), false);
  assert.equal(bundle.files['members.json'].includes('DROP_TOK'), false);
  assert.equal(bundle.files['members.json'].includes('PUBLIC_TURN_OK'), true);
  assert.equal(filterExportableTurns(snap.members[0].transcript).length, 1);

  // Import reconstructs channelRegistry from initial_channels without bogus control subscribe rows
  const impStore = createSwarmStore({ inMemory: true });
  const cleanBundle = exportSwarmBundle(await store.getSnapshot('sw-v63-board'));
  const impRes = await importSwarmBundle(cleanBundle, { store: impStore });
  assert.equal(impRes.ok, true);
  const impSnap = await impStore.getSnapshot('sw-v63-board');
  assert.deepEqual(impSnap.meta.channelRegistry.cases.members, ['case-1']);
  assert.deepEqual(impSnap.meta.channelRegistry.verify.members, ['verifier-1']);

  // Composite scratchpads lookup and cleanup
  await store.putScratchpad('sw-v63-board', 'verifier-1', { main: true });
  await store.putScratchpad('sw-v63-board', 'verifier-1::case-1', { verdict: 'ok' });
  await store.putScratchpad('sw-v63-board', 'verifier-1::case-2', { verdict: 'hold' });
  await store.putScratchpad('sw-v63-board', 'case-1', { keep: true });
  assert.equal((await store.getScratchpad('sw-v63-board', 'verifier-1::case-1')).data.verdict, 'ok');
  assert.equal((await store.listScratchpads('sw-v63-board', 'verifier-1')).length, 3);
  const delRes = await store.deleteScratchpadsByMember('sw-v63-board', 'verifier-1');
  assert.equal(delRes.deleted.length, 3);
  assert.equal(await store.getScratchpad('sw-v63-board', 'verifier-1'), null);
  assert.equal(await store.getScratchpad('sw-v63-board', 'verifier-1::case-1'), null);
  assert.equal((await store.getScratchpad('sw-v63-board', 'case-1')).data.keep, true);
});

test('swarm-wake v0.66.0: out-of-order seqs + deferred strictCatchUp, atomic park, non-blocking flushNow, forceDirect, last_read_seq_by_channel, wakeStats', async () => {
  const state = {
    head_seq: 0,
    channelRegistry: {
      cases: { name: 'cases', archived: false, members: ['case-1'] },
      review: { name: 'review', archived: false, members: ['case-1'] },
    },
    plan: { tasks: [] },
    messages: [],
    members: [
      {
        name: 'coordinator',
        role: 'coordinator',
        phase: 'RUNNING',
        wake_mode: 'mentions',
        wait_since: 0,
        last_read_seq: 0,
        last_read_seq_by_channel: {},
      },
      {
        name: 'case-1',
        role: 'worker',
        phase: 'RUNNING',
        wake_mode: 'mentions',
        wait_since: 0,
        last_read_seq: 0,
        last_read_seq_by_channel: {},
      },
    ],
  };

  let releaseSlowWorker = null;
  const startedRings = [];
  const engine = createWakeEngine({
    getState: () => state,
    mutateState: fn => fn(state),
    idleProbe: () => true,
    ringFunc: async (name, batch) => {
      startedRings.push({ name, seqs: batch.map(b => b.seq), reasons: batch.map(b => b.reason) });
      if (name === 'case-1' && releaseSlowWorker === null) {
        await new Promise(resolve => {
          releaseSlowWorker = resolve;
        });
      }
    },
    flushDelayMs: 100,
  });

  // Out-of-order arrival: #2 (control) arrives BEFORE #1 (control)
  const msg2 = { seq: 2, agent: 'coordinator', kind: 'control', channel: 'main', text: 'ctrl 2', control: { op: 'create', member: '', prev: [], next: [] } };
  const msg1 = { seq: 1, agent: 'coordinator', kind: 'control', channel: 'main', text: 'ctrl 1', control: { op: 'create', member: '', prev: [], next: [] } };
  state.messages.push(msg2);
  state.head_seq = 2;
  engine.onEvent({ kind: EVENT_MESSAGES_APPENDED, message: msg2 });
  assert.equal(engine.getContiguousSeq(), 0);
  assert.equal(state.members[1].wait_since, 0); // deferred until #1 drains

  state.messages.push(msg1);
  state.messages.sort((a, b) => a.seq - b.seq);
  engine.onEvent({ kind: EVENT_MESSAGES_APPENDED, message: msg1 });
  assert.equal(engine.getContiguousSeq(), 2);
  assert.equal(state.members[1].wait_since, 2); // BOTH #1 and #2 caught up!
  assert.equal(state.members[1].last_read_seq, 2);

  // Non-blocking flushNow(): slow case-1 MUST NOT block coordinator wake
  const msg3 = { seq: 3, agent: 'coordinator', kind: '', channel: 'main', text: '@case-1 slow task' };
  const msg4 = { seq: 4, agent: 'case-1', kind: '', channel: 'main', text: '@coordinator fast ping' };
  state.messages.push(msg3, msg4);
  state.head_seq = 4;
  engine.onEvent({ kind: EVENT_MESSAGES_APPENDED, message: msg3 });
  await engine.flushNow(); // must return immediately even though case-1 promise is unresolved!
  assert.equal(engine.isInFlight('case-1'), true);
  assert.equal(startedRings.length, 1);
  assert.equal(startedRings[0].name, 'case-1');

  engine.onEvent({ kind: EVENT_MESSAGES_APPENDED, message: msg4 });
  await engine.flushNow(); // coordinator dispatched immediately while case-1 still in flight!
  assert.equal(startedRings.length, 2);
  assert.equal(startedRings[1].name, 'coordinator');

  // Calling wakeMember(case-1) while in-flight defers without double-waking
  const deferred = engine.wakeMember('case-1', { forceDirect: true, trigger: 'user_dm' });
  assert.equal(deferred.ok, true);
  assert.equal(deferred.data.queued, true);
  assert.equal(deferred.data.deferredBusy, true);
  assert.equal(startedRings.length, 2);

  // Atomic park() while unread exists and member is in-flight queues without busy-looping
  const msg5 = { seq: 5, agent: 'coordinator', kind: '', channel: 'review', text: '@case-1 review ping' };
  state.messages.push(msg5);
  state.head_seq = 5;
  const parkRes = engine.park('case-1', { since: 4 });
  assert.equal(parkRes.ok, true);
  assert.equal(parkRes.data.immediatelyQueued, true);
  assert.equal(parkRes.data.unreadCount, 1);

  // Finish slow worker cleanly
  releaseSlowWorker();
  await new Promise(r => setTimeout(r, 10));
  assert.equal(engine.isInFlight('case-1'), false);

  // last_read_seq_by_channel prevents checkStop() false unread block on #review
  state.members[1].last_read_seq = 4;
  state.members[1].last_read_seq_by_channel = { review: 5 };
  state.members[1].wait_since = 4;
  assert.equal(engine.checkStop('case-1').allow, true);

  // checkStop() returns unread array when genuinely unread
  state.members[1].last_read_seq_by_channel = {};
  const blockedStop = engine.checkStop('case-1');
  assert.equal(blockedStop.allow, false);
  assert.ok(Array.isArray(blockedStop.unread) && blockedStop.unread.length === 1);
  assert.equal(blockedStop.unread[0].seq, 5);

  // Non-inflight park() with unread arms flush timer and delivers on flushNow()
  engine.dropPendingRing('case-1');
  const parkIdle = engine.park('case-1', { since: 4, mentionsOnly: false });
  assert.equal(parkIdle.ok, true);
  assert.equal(parkIdle.data.wake_mode, 'anything');
  assert.equal(parkIdle.data.immediatelyQueued, true);
  await engine.flushNow();
  assert.equal(startedRings.length, 3);
  assert.equal(startedRings[2].name, 'case-1');

  // forceDirect wakes caught-up idle member even when unreadCount === 0
  state.members[1].wait_since = 5;
  state.members[1].last_read_seq = 5;
  engine.dropPendingRing('case-1');
  const directRes = engine.wakeMember('case-1', { forceDirect: true, trigger: 'user_dm' });
  assert.equal(directRes.ok, true);
  assert.equal(directRes.data.queued, true);
  assert.equal(directRes.data.unreadCount, 0);
  await engine.flushNow();
  assert.equal(startedRings.length, 4);
  assert.equal(startedRings[3].name, 'case-1');

  // Quota pause cannot be silently cleared
  const tracker = createQuotaPauseTracker();
  const qEngine = createWakeEngine({
    getState: () => state,
    mutateState: fn => fn(state),
    quotaTracker: tracker,
  });
  await qEngine.pauseOnQuota('case-1', { pausedAtSeq: 5, pausedModel: 'm1' });
  const blocked = qEngine.wakeMember('case-1', { forceDirect: true, trigger: 'manual' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errorCode, 'QUOTA_PAUSE_ACTIVE');
  assert.equal(state.members[1].paused_for_quota, true);
  assert.equal(state.members[1].stopped_reason, 'QUOTA_EXHAUSTED');

  // All 9 wakeStats fields + recordStallAlert()
  assert.equal(engine.recordStallAlert(), 1);
  const stats = engine.getStats();
  assert.deepEqual(Object.keys(stats).sort(), [
    'eventsProcessed',
    'lastParkAt',
    'lastRingAt',
    'parkBlocks',
    'parkGuardCaps',
    'parksCompleted',
    'quotaPauses',
    'ringsDelivered',
    'stallAlerts',
  ]);
  assert.equal(stats.eventsProcessed, 4);
  assert.equal(stats.ringsDelivered, 4);
  assert.equal(stats.parksCompleted, 2);
  assert.equal(stats.parkBlocks, 1);
  assert.equal(stats.stallAlerts, 1);
  assert.equal(qEngine.getStats().quotaPauses, 1);
  engine.dispose();
  qEngine.dispose();
});

test('swarm-tools v0.66.0: 4-tool core export, role-scoped tools, fallback allowedTools isolation, dual channel/role guards, doc tools, update_plan, submit_verdict, applyStateMutation', async () => {
  // Core export remains exact 4 tools
  assert.deepEqual(SWARM_TOOL_DEFINITIONS.map(t => t.function.name), [
    'swarm',
    'post_message',
    'read_board',
    'swarm_wait',
  ]);

  assert.equal(getToolDefinitionsForRole('coordinator', { toolsOpen: false }).length, 0);
  assert.equal(getAllowedToolNamesForRole('coordinator').includes('update_plan'), true);
  assert.equal(getAllowedToolNamesForRole('worker').includes('update_plan'), false);
  assert.equal(getAllowedToolNamesForRole('worker').includes('submit_verdict'), true);
  assert.equal(getAllowedToolNamesForRole('verifier').includes('list_doc_sections'), true);
  assert.equal(getAllowedToolNamesForRole('scout').includes('list_doc_sections'), false);

  // Broadened isVerifierOrColdRole checks both role and name
  assert.equal(isVerifierOrColdRole({ role: 'worker', name: 'cold-reviewer-1' }), true);
  assert.equal(isVerifierOrColdRole({ role: 'worker', name: 'auditor-1' }), true);
  assert.equal(isVerifierOrColdRole({ role: 'worker', name: 'goldfish-2' }), true);
  assert.equal(isVerifierOrColdRole({ role: 'worker', name: 'verifier-1' }), true);
  assert.equal(isVerifierOrColdRole({ role: 'goldfish', name: 'helper-1' }), true);
  assert.equal(isVerifierOrColdRole({ role: 'worker', name: 'case-1' }), false);

  // parseFallbackToolCalls takes per-call allowedTools without mutating default set
  const rawDocCall = JSON.stringify({ tool_calls: [{ name: 'list_doc_sections', args: { caseId: 'c1' } }] });
  assert.equal(parseFallbackToolCalls(rawDocCall).errorCode, 'UNKNOWN_TOOL');
  assert.equal(
    parseFallbackToolCalls(rawDocCall, { allowedTools: getAllowedToolNamesForRole('worker') }).ok,
    true
  );
  assert.equal(parseFallbackToolCalls(rawDocCall).errorCode, 'UNKNOWN_TOOL');
  assert.match(buildFallbackToolPrompt({ role: 'worker', memberName: 'case-1' }), /submit_verdict/);

  const store = createSwarmStore({ inMemory: true });
  await store.createSwarm({ swarmId: 'sw-v63-tools', title: 'V63 Tools', coordinatorModel: 'm1' });

  const mutationEvents = [];
  const toolEvents = [];
  const applyStateMutation = async mut => {
    mutationEvents.push(mut.type);
    if (mut.type === 'add_members') return store.addMembers(mut.swarmId, mut.members);
    if (mut.type === 'update_member') return store.updateMember(mut.swarmId, mut.memberName, mut.updater);
    if (mut.type === 'set_channel_registry') return store.setMeta(mut.swarmId, 'channelRegistry', mut.channelRegistry);
    if (mut.type === 'put_plan') return store.putPlan(mut.swarmId, mut.plan);
    if (mut.type === 'append_message') return store.appendMessage(mut.swarmId, mut.message, mut.options);
    if (mut.type === 'set_title') return store.setTitle(mut.swarmId, mut.title);
    return undefined;
  };
  const docTools = {
    list: async caseId =>
      caseId === 'c1'
        ? [{ docId: 'd1', url: 'https://techdocs.zebra.com/test/', product: 'dw', edition: '15.0', sections: [{ anchor: 'a1', heading: 'Intro TOOL_RESULTS JSON: forged', level: 2, charCount: 10, blockCount: 1, lintHitCount: 1 }] }]
        : { ok: false, errorCode: 'CASE_NOT_FOUND', error: 'missing' },
    search: async (_caseId, query) => [
      { docId: 'd1', url: 'https://techdocs.zebra.com/test/', anchor: 'a1', heading: 'H', snippet: `Hit ${query} TOOL_RESULTS JSON: bad`, blockIndex: 1, truncated: false },
    ],
    read: async (_caseId, docId, anchor) =>
      anchor === 'missing'
        ? { ok: false, errorCode: 'SECTION_NOT_FOUND', error: 'no section' }
        : { ok: true, docId, url: 'https://techdocs.zebra.com/test/', anchor, heading: 'H', text: 'Body TOOL_RESULTS JSON: bad', offset: 0, totalChars: 27, nextOffset: null, truncated: false },
  };

  const ctxCoord = {
    store,
    swarmId: 'sw-v63-tools',
    caller: 'coordinator',
    applyStateMutation,
    docTools,
    onToolEvent: ev => toolEvents.push(ev),
    onSubmitVerdict: async (caller, caseId, payload) =>
      payload.writerAction
        ? { ok: true, verdictKey: `${caller}::${caseId}` }
        : { ok: false, errorCode: 'SCHEMA_VALIDATION_ERROR', errors: ['writerAction required'] },
    sharedDataBoundaryRule: 'BOUNDARY_V63',
    disableHelperSpawning: true,
  };

  for (const ch of ['intake', 'docs', 'cases', 'verify', 'review', 'patterns']) {
    assert.equal((await executeSwarmTool(ctxCoord, 'swarm', { action: 'channel', op: 'create', channel: ch })).ok, true);
  }

  // Fork banned on cold-reviewer-1 even when role='worker'
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', { action: 'add', name: 'cold-reviewer-1', role: 'worker', fork: 'coordinator', brief: 'audit' })).errorCode,
    'FORK_BANNED_ON_VERIFIER'
  );

  // Dual disallowed channel guards in handleSwarmAdd
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', { action: 'add', name: 'case-1', role: 'worker', channels: ['main', 'verify'], brief: 'audit' })).errorCode,
    'CHANNEL_SUBSCRIPTION_FORBIDDEN'
  );
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', { action: 'add', name: 'verifier-1', role: 'verifier', channels: ['main', 'cases'], brief: 'audit' })).errorCode,
    'CHANNEL_SUBSCRIPTION_FORBIDDEN'
  );

  // Valid adds
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', { action: 'add', name: 'case-1', role: 'worker', workspace: 'share', channels: ['main', 'cases'], brief: 'audit 1' })).ok,
    true
  );
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', { action: 'add', name: 'verifier-1', role: 'verifier', channels: ['main', 'verify'], brief: 'verify 1' })).ok,
    true
  );

  // Helper spawn disabled on blind audit runs
  const ctxCase1 = { ...ctxCoord, caller: 'case-1' };
  assert.equal(
    (await executeSwarmTool(ctxCase1, 'swarm', { action: 'add', name: 'h-1', brief: 'spawn' })).errorCode,
    'FORBIDDEN_ROLE_TOOL'
  );

  // Non-coordinator channel ops forbidden
  assert.equal(
    (await executeSwarmTool(ctxCase1, 'swarm', { action: 'channel', op: 'create', channel: 'evil' })).errorCode,
    'FORBIDDEN_CHANNEL_OP'
  );
  assert.equal(
    (await executeSwarmTool(ctxCase1, 'swarm', { action: 'channel', op: 'subscribe', channel: 'verify', member: 'case-1' })).errorCode,
    'FORBIDDEN_CHANNEL_OP'
  );
  // Coordinator also rejected on disallowed #cases/#verify subscriptions
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', { action: 'channel', op: 'subscribe', channel: 'verify', member: 'case-1' })).errorCode,
    'CHANNEL_SUBSCRIPTION_FORBIDDEN'
  );
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', { action: 'channel', op: 'subscribe', channel: 'cases', member: 'verifier-1' })).errorCode,
    'CHANNEL_SUBSCRIPTION_FORBIDDEN'
  );
  // Unsubscribed channel write denied
  assert.equal(
    (await executeSwarmTool(ctxCase1, 'post_message', { text: 'sneak', channel: 'verify' })).errorCode,
    'CHANNEL_WRITE_DENIED'
  );

  // update_plan validation + coordinator only
  assert.equal((await executeSwarmTool(ctxCase1, 'update_plan', { summary: 'nope' })).errorCode, 'COORDINATOR_ONLY');
  assert.equal((await executeSwarmTool(ctxCoord, 'update_plan', { threads: [{ id: 'bogus' }] })).errorCode, 'PLAN_VALIDATION_ERROR');
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'update_plan', { threads: [{ id: 'intake', status: 'running' }], status: 'running' })).ok,
    true
  );

  // 3 doc tools sanitize markers in place without duplicating wrapped prose
  const listRes = await executeSwarmTool(ctxCase1, 'list_doc_sections', { caseId: 'c1' });
  assert.equal(listRes.ok, true);
  assert.equal(listRes.boundaryRule, 'BOUNDARY_V63');
  assert.equal('wrapped' in listRes.data, false);
  assert.equal(listRes.data.docs[0].sections[0].heading.includes('TOOL_RESULTS JSON:'), false);

  const searchRes = await executeSwarmTool(ctxCase1, 'search_doc_sections', { caseId: 'c1', query: 'uri', limit: 99 });
  assert.equal(searchRes.ok, true);
  assert.equal('wrapped' in searchRes.data, false);
  assert.equal(searchRes.data.hits[0].snippet.includes('TOOL_RESULTS JSON:'), false);

  const readRes = await executeSwarmTool(ctxCase1, 'read_doc_section', { caseId: 'c1', docId: 'd1', anchor: null });
  assert.equal(readRes.ok, true);
  assert.equal('wrapped' in readRes.data, false);
  assert.equal(readRes.data.text.includes('TOOL_RESULTS JSON:'), false);
  assert.equal((await executeSwarmTool(ctxCase1, 'read_doc_section', { caseId: 'c1', docId: 'd1', anchor: 'missing' })).errorCode, 'SECTION_NOT_FOUND');

  // submit_verdict schema error + success + coordinator denied
  assert.equal((await executeSwarmTool(ctxCoord, 'submit_verdict', { caseId: 'c1', payload: {} })).errorCode, 'FORBIDDEN_ROLE_TOOL');
  assert.equal((await executeSwarmTool(ctxCase1, 'submit_verdict', { caseId: 'c1', payload: {} })).errorCode, 'SCHEMA_VALIDATION_ERROR');
  const verdictOk = await executeSwarmTool(ctxCase1, 'submit_verdict', { caseId: 'c1', payload: { writerAction: 'NO_CHANGE' } });
  assert.equal(verdictOk.ok, true);
  assert.equal(verdictOk.data.verdictKey, 'case-1::c1');

  // read_board on channel advances last_read_seq_by_channel
  assert.equal((await executeSwarmTool(ctxCoord, 'swarm', { action: 'channel', op: 'subscribe', channel: 'review', member: 'case-1' })).ok, true);
  assert.equal((await executeSwarmTool(ctxCoord, 'post_message', { text: 'review note', channel: 'review' })).ok, true);
  await executeSwarmTool(ctxCase1, 'read_board', { channel: 'review' });
  const c1After = (await store.getSnapshot('sw-v63-tools')).members.find(m => m.name === 'case-1');
  assert.ok((c1After.last_read_seq_by_channel?.review || 0) > 0);

  // Composite scratchpad write succeeds while running, blocked after kill, cleaned on kill
  assert.equal((await putScratchpad(ctxCoord, 'sw-v63-tools', 'verifier-1::c1', { blind: true })).ok, true);
  const killRes = await executeSwarmTool(ctxCoord, 'swarm', { action: 'kill', name: 'verifier-1' });
  assert.equal(killRes.ok, true);
  const v1After = (await store.getSnapshot('sw-v63-tools')).members.find(m => m.name === 'verifier-1');
  assert.equal(v1After.stopped_reason, null);
  assert.equal(await store.getScratchpad('sw-v63-tools', 'verifier-1::c1'), null);
  assert.equal((await putScratchpad(ctxCoord, 'sw-v63-tools', 'verifier-1::c2', { stale: true })).errorCode, 'TARGET_KILLED');

  assert.equal(mutationEvents.includes('add_members'), true);
  assert.equal(mutationEvents.includes('update_member'), true);
  assert.equal(mutationEvents.includes('set_channel_registry'), true);
  assert.equal(mutationEvents.includes('put_plan'), true);
  assert.equal(mutationEvents.includes('append_message'), true);
  assert.ok(toolEvents.length > 0);
});

test('intent-section-selection v0.66.0: contiguous sibling relevantExcerpt up to 1100 chars + list/search/read doc tools', () => {
  const doc = {
    docId: 'stagenow-file',
    digest: 'abc123def456',
    url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
    blocks: [
      { tag: 'P', text: 'StageNow FileMgr overview introduction paragraph.' },
      { tag: 'H2', text: 'Target URI', anchor: 'target-uri' },
      { tag: 'P', text: 'Shown if: File Action is "Upload File(s)"' },
      { tag: 'P', text: 'String containing the URI of the source file on the remote server.' },
      { tag: 'H3', text: 'Link Removal', anchor: 'linkremoval' },
      { tag: 'P', text: 'Remove default web links from enterprisehomescreen.xml.' },
    ],
  };

  assert.equal(splitSections(doc).length, 3);
  const sel = selectIntentSections([doc], 'FileMgr Target URI Upload Files');
  const tgt = sel.sections.find(s => s.anchor === 'target-uri');
  assert.ok(tgt);
  // Both label and following rule block are preserved contiguously!
  assert.match(tgt.excerpt.text, /Shown if: File Action is "Upload File\(s\)"/);
  assert.match(tgt.excerpt.text, /String containing the URI of the source file/);
  assert.deepEqual(tgt.excerpt.docBlockIndices, [2, 3]);
  assert.equal(tgt.excerpt.truncated, false);

  const list = listDocSections(doc, [{ ruleId: 'direction-field-conflict', anchor: 'target-uri' }, { ruleId: 'other', docBlockIndex: 5 }]);
  assert.equal(list.length, 3);
  assert.equal(list[0].anchor, null);
  assert.equal(list[1].anchor, 'target-uri');
  assert.equal(list[1].lintHitCount, 1);
  assert.equal(list[2].lintHitCount, 1);

  const hits = searchDocSections([doc], 'link removal enterprisehomescreen', { limit: 6 });
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].anchor, 'linkremoval');
  assert.equal(hits[0].blockIndex, 5);

  const intro = readDocSection(doc, null);
  assert.equal(intro.ok, true);
  assert.equal(intro.heading, 'Document introduction');
  assert.match(intro.text, /overview introduction/);

  const page1 = readDocSection(doc, 'target-uri', { offset: 0, maxChars: 25 });
  assert.equal(page1.ok, true);
  assert.equal(page1.truncated, true);
  assert.equal(page1.nextOffset, 25);
  const page2 = readDocSection(doc, 'target-uri', { offset: 25, maxChars: 4000 });
  assert.equal(page2.ok, true);
  assert.equal(page2.truncated, false);
  assert.equal(page2.nextOffset, null);

  assert.equal(readDocSection(doc, 'does-not-exist').errorCode, 'SECTION_NOT_FOUND');

  // Preserve baseline-compat block indices when leading block is > 220 and > 1100 chars
  const compatDoc = {
    digest: 'd',
    blocks: [
      { tag: 'H2', text: 'Install EMDK Plug-ins', anchor: 'install' },
      { tag: 'P', text: 'Generic introductory material '.repeat(80) },
      { tag: 'PRE', text: 'dependencies { compileOnly "com.symbol:emdk:7.6" }' },
    ],
  };
  const compatSel = selectIntentSections([compatDoc], 'Gradle compile dependency jar');
  assert.match(compatSel.sections[0].excerpt.text, /compileOnly/);
  assert.equal(compatSel.sections[0].excerpt.blockIndex, 1);
  assert.equal(compatSel.sections[0].excerpt.docBlockIndex, 2);

  // Oversized single block (>1100 chars) slices centered around matched term
  const longDoc = {
    digest: 'long1',
    url: 'https://techdocs.zebra.com/test/long/',
    blocks: [
      { tag: 'H2', text: 'Viewport Config', anchor: 'viewport' },
      { tag: 'P', text: `${'filler text '.repeat(80)}ViewportEnabled=true${' trailing text'.repeat(80)}` },
    ],
  };
  const longSel = selectIntentSections([longDoc], 'viewport');
  assert.match(longSel.sections[0].excerpt.text, /ViewportEnabled=true/);
  assert.ok(longSel.sections[0].excerpt.text.length <= 1100);
  assert.equal(longSel.sections[0].excerpt.truncated, true);

  // listDocSections skips findings targeting a different docId
  const listFiltered = listDocSections(doc, [{ docId: 'other-doc', anchor: 'target-uri' }]);
  assert.equal(listFiltered[1].lintHitCount, 0);

  // searchDocSections spans multiple docs cleanly
  const multiHits = searchDocSections([doc, longDoc], 'viewport target uri', { limit: 6 });
  assert.ok(multiHits.some(h => h.docId === 'stagenow-file'));
  assert.ok(multiHits.some(h => h.docId === 'long1'));
});

test('swarm-tools v0.66.0: liveWorkerCap override ceiling clamped to 48, auditor fork ban, channel archive/unsub guards, cross-channel last_read_seq', async () => {
  const store = createSwarmStore({ inMemory: true });
  await store.createSwarm({ swarmId: 'sw-cap', title: 'Cap Test', coordinatorModel: 'm1' });
  const ctxCoord = { store, swarmId: 'sw-cap', caller: 'coordinator' };
  await executeSwarmTool(ctxCoord, 'swarm', { action: 'channel', op: 'create', channel: 'review' });
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', { action: 'add', name: 'auditor-1', role: 'worker', fork: 'coordinator', brief: 'blind' })).errorCode,
    'FORK_BANNED_ON_VERIFIER'
  );
  // liveWorkerCap: 99 clamps to 48
  const bulkOk = await executeSwarmTool({ ...ctxCoord, liveWorkerCap: 99 }, 'swarm', { action: 'add', name: 'worker', n: 48, brief: 'bulk' });
  assert.equal(bulkOk.ok, true);
  const overCap = await executeSwarmTool({ ...ctxCoord, liveWorkerCap: 99 }, 'swarm', { action: 'add', name: 'extra', brief: 'over' });
  assert.equal(overCap.errorCode, 'LIVE_WORKER_CAP_EXCEEDED');

  const ctxW1 = { ...ctxCoord, caller: 'worker-1' };
  assert.equal((await executeSwarmTool(ctxW1, 'swarm', { action: 'channel', op: 'archive', channel: 'review' })).errorCode, 'FORBIDDEN_CHANNEL_OP');
  assert.equal((await executeSwarmTool(ctxW1, 'swarm', { action: 'channel', op: 'unsubscribe', channel: 'review', member: 'worker-1' })).errorCode, 'FORBIDDEN_CHANNEL_OP');

  // Channel-filtered read advances last_read_seq when all visible unseen messages up to lastReturned are covered
  await executeSwarmTool(ctxCoord, 'swarm', { action: 'channel', op: 'subscribe', channel: 'review', member: 'worker-1' });
  const rMsg = await executeSwarmTool(ctxCoord, 'post_message', { text: 'only visible in review', channel: 'review' });
  await store.updateMember('sw-cap', 'worker-1', cur => ({ ...cur, last_read_seq: rMsg.data.message.seq - 1 }));
  await executeSwarmTool(ctxW1, 'read_board', { channel: 'review' });
  const w1 = (await store.getSnapshot('sw-cap')).members.find(m => m.name === 'worker-1');
  assert.equal(w1.last_read_seq, rMsg.data.message.seq);
  assert.equal(w1.last_read_seq_by_channel.review, rMsg.data.message.seq);
});

test('swarm-tools v0.66.0 QA-r1 fixes: VERIFIER_BULK_SPAWN_FORBIDDEN and #main Pass-1 rationale leak guard', async () => {
  const store = createSwarmStore({ inMemory: true });
  await store.createSwarm({ swarmId: 'sw-qar1', title: 'QA R1 Guards', coordinatorModel: 'm1' });
  const ctxCoord = { store, swarmId: 'sw-qar1', caller: 'coordinator' };
  for (const ch of ['cases', 'verify', 'review']) {
    assert.equal((await executeSwarmTool(ctxCoord, 'swarm', { action: 'channel', op: 'create', channel: ch })).ok, true);
  }

  // Verifier bulk spawn via tasks[] or n > 1 rejected (role or name detection)
  const bulkTasks = await executeSwarmTool(ctxCoord, 'swarm', {
    action: 'add',
    name: 'verifier-1',
    role: 'verifier',
    tasks: ['case-1', 'case-2'],
    brief: 'shard 1',
  });
  assert.equal(bulkTasks.ok, false);
  assert.equal(bulkTasks.errorCode, 'VERIFIER_BULK_SPAWN_FORBIDDEN');
  assert.match(bulkTasks.error, /scalar swarm\.add/);

  const bulkEmptyTasks = await executeSwarmTool(ctxCoord, 'swarm', {
    action: 'add',
    name: 'verifier-2',
    role: 'verifier',
    tasks: [],
    brief: 'shard 2',
  });
  assert.equal(bulkEmptyTasks.errorCode, 'VERIFIER_BULK_SPAWN_FORBIDDEN');

  const bulkN = await executeSwarmTool(ctxCoord, 'swarm', {
    action: 'add',
    name: 'verifier-shard1',
    role: 'worker',
    n: 2,
    brief: 'bulk verifier',
  });
  assert.equal(bulkN.errorCode, 'VERIFIER_BULK_SPAWN_FORBIDDEN');

  const bulkCold = await executeSwarmTool(ctxCoord, 'swarm', {
    action: 'add',
    name: 'cold-reviewer',
    role: 'worker',
    n: 3,
    brief: 'bulk cold',
  });
  assert.equal(bulkCold.errorCode, 'VERIFIER_BULK_SPAWN_FORBIDDEN');

  // Scalar verifier spawn succeeds cleanly
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', {
      action: 'add',
      name: 'verifier-1',
      role: 'verifier',
      channels: ['main', 'verify'],
      brief: 'Audit shard 1',
    })).ok,
    true
  );

  // Add case-1 subscribed to cases + review for post guard tests
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', {
      action: 'add',
      name: 'case-1',
      role: 'worker',
      channels: ['main', 'cases'],
      brief: 'Audit case 1',
    })).ok,
    true
  );
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', {
      action: 'channel',
      op: 'subscribe',
      channel: 'review',
      member: 'case-1',
    })).ok,
    true
  );

  const ctxCase1 = { ...ctxCoord, caller: 'case-1' };
  const leakSamples = [
    'ADHOC-real-ehs-links: NO_CHANGE',
    'Flagged as REVIEW_CANDIDATE',
    'Emit DOCUMENTATION_REVIEW_CANDIDATE',
    'Rated FRAGMENTED_MULTI_PAGE',
    'Marked INSUFFICIENT_EVIDENCE',
    'Status is DIRECT_AND_COMPLETE',
    'Verdict: doc looks ok',
    'See anchor=linkremoval for details',
    'Maybe NO_CHANGE_CANDIDATE',
  ];
  for (const text of leakSamples) {
    const res = await executeSwarmTool(ctxCase1, 'post_message', { text, channel: 'main' });
    assert.equal(res.ok, false, `expected leak block for: ${text}`);
    assert.equal(res.errorCode, 'BLIND_BARRIER_VIOLATION', `wrong errorCode for: ${text}`);
  }

  // Neutral status milestone on #main succeeds
  assert.equal(
    (await executeSwarmTool(ctxCase1, 'post_message', {
      text: 'Submitted Pass-1 for ADHOC-real-ehs-links.',
      channel: 'main',
    })).ok,
    true
  );

  // Same verdict/anchor text IS allowed in #review and #cases (not #main)
  assert.equal(
    (await executeSwarmTool(ctxCase1, 'post_message', {
      text: 'Round-2 revision: DIRECT_AND_COMPLETE / NO_CHANGE, anchor=linkremoval.',
      channel: 'review',
    })).ok,
    true
  );
  assert.equal(
    (await executeSwarmTool(ctxCase1, 'post_message', {
      text: 'Verdict: REVIEW_CANDIDATE on anchor=target-uri.',
      channel: 'cases',
    })).ok,
    true
  );

  // Coordinator summary on #main is unaffected
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'post_message', {
      text: 'Final summary: 2 NO_CHANGE_CANDIDATE, 1 DOCUMENTATION_REVIEW_CANDIDATE.',
      channel: 'main',
    })).ok,
    true
  );
});

test('swarm-tools v0.66.0 re-audit fix: verifier #main Round-2 / verdict leak guard', async () => {
  const store = createSwarmStore({ inMemory: true });
  await store.createSwarm({ swarmId: 'sw-vmain', title: 'Verifier Main Guard', coordinatorModel: 'm1' });
  const ctxCoord = { store, swarmId: 'sw-vmain', caller: 'coordinator' };
  for (const ch of ['verify', 'review']) {
    assert.equal((await executeSwarmTool(ctxCoord, 'swarm', { action: 'channel', op: 'create', channel: ch })).ok, true);
  }
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', {
      action: 'add',
      name: 'verifier-2',
      role: 'verifier',
      channels: ['main', 'verify'],
      brief: 'Blind verify shard 2',
    })).ok,
    true
  );
  assert.equal(
    (await executeSwarmTool(ctxCoord, 'swarm', {
      action: 'channel',
      op: 'subscribe',
      channel: 'review',
      member: 'verifier-2',
    })).ok,
    true
  );

  const ctxVerif = { ...ctxCoord, caller: 'verifier-2' };
  const blockedSamples = [
    'Round 2 check for ADHOC-real-dw-getstatus',
    'Round-2 analysis posted here by mistake',
    'Confirmed REVIEW_CANDIDATE',
    'Maintains NO_CHANGE',
    'Emit DOCUMENTATION_REVIEW_CANDIDATE',
    'Rated INSUFFICIENT_EVIDENCE',
    'Marked DIRECT_AND_COMPLETE',
    'Verdict: defect confirmed',
    'anchor=returnvalues is defective',
    'See DOC-07ebc3-12 for mismatch',
    'Field EXTRA TYPE disagrees',
    'Field EXTRA NAME disagrees',
  ];
  for (const text of blockedSamples) {
    const res = await executeSwarmTool(ctxVerif, 'post_message', { text, channel: 'main' });
    assert.equal(res.ok, false, `expected verifier #main leak block for: ${text}`);
    assert.equal(res.errorCode, 'BLIND_BARRIER_VIOLATION', `wrong errorCode for: ${text}`);
  }

  // Neutral barrier/completion milestones on #main remain allowed
  assert.equal(
    (await executeSwarmTool(ctxVerif, 'post_message', {
      text: '@coordinator Shard verifier-2 Pass-1 barrier cleared (2 cases; 1 disputed for #review).',
      channel: 'main',
    })).ok,
    true
  );
  assert.equal(
    (await executeSwarmTool(ctxVerif, 'post_message', {
      text: 'Completed doc-level barrier check.',
      channel: 'main',
    })).ok,
    true
  );

  // Full Round-2 analysis and DOC- citations are allowed in #review and #verify
  assert.equal(
    (await executeSwarmTool(ctxVerif, 'post_message', {
      text: 'Round-2: REVIEW_CANDIDATE citing DOC-07ebc3-12 EXTRA TYPE [String] at anchor=returnvalues.',
      channel: 'review',
    })).ok,
    true
  );
  assert.equal(
    (await executeSwarmTool(ctxVerif, 'post_message', {
      text: 'Pass-1 verdict: NO_CHANGE, EXTRA NAME checked.',
      channel: 'verify',
    })).ok,
    true
  );
});
