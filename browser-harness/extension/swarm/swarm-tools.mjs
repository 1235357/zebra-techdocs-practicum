// Exact 4-tool Google Antigravity Swarm contract: swarm (8 actions), post_message,
// read_board, and swarm_wait, plus JSON-action fallback parsing and prompt-boundary wrapping.

import {
  PROVIDER_PRESETS,
  canSendApiKeyToEndpoint,
  isPermittedEndpointUrl,
  validateProviderConfig,
} from '../llm-provider.mjs';
import {
  DEFAULT_HELPER_CAP,
  DEFAULT_LIVE_WORKER_CAP,
  DEFAULT_READ_LIMIT,
  MAX_BRIEF_BYTES,
  MAX_POST_BYTES,
  channelsAt,
  checkMemberMentions,
  expandWorkerNames,
  formatLocalTimestamp,
  importSwarmBundle,
  seesMessage,
  stripProtoKeys,
  validateChannelName,
  validateWorkerName,
} from './swarm-board.mjs';
import {
  EVENT_MESSAGES_APPENDED,
  EVENT_ROSTER_CHANGED,
  stateOf,
} from './swarm-wake.mjs';

export const SWARM_ACTIONS = Object.freeze([
  'add',
  'kill',
  'status',
  'title',
  'model',
  'models',
  'channel',
  'join',
]);

export const DEFAULT_FALLBACK_TOOL_CALL_CAP = 8;

const DEFAULT_PRESET_ID = Object.keys(PROVIDER_PRESETS)[0];
const ALLOWED_TOOLS = new Set(['swarm', 'post_message', 'read_board', 'swarm_wait']);
const VALID_WORKSPACES = new Set(['inherit', 'share', 'branch']);
const TOOL_RESULTS_FORGE_RE = /TOOL_RESULTS\s+JSON\s*:/gi;
const DIGIT_ONLY_RE = /^\d+$/;
const MAX_FORK_TURNS = 6;
const utf8Encoder = new TextEncoder();

export const SWARM_TOOL_DEFINITIONS = Object.freeze([
  Object.freeze({
    type: 'function',
    function: {
      name: 'swarm',
      description: 'Manage swarm workers, models, channels, title, status, or read-only bundle join.',
      parameters: {
        type: 'object',
        required: ['action'],
        properties: {
          action: { type: 'string', enum: [...SWARM_ACTIONS] },
          name: { type: 'string' },
          brief: { type: 'string' },
          n: { type: 'integer' },
          tasks: { type: 'array', items: { type: 'string' } },
          fork: { type: 'string' },
          workspace: { type: 'string', enum: ['inherit', 'share', 'branch'] },
          model: { type: 'string' },
          providerPreset: { type: 'string' },
          baseUrl: { type: 'string' },
          channels: { type: 'array', items: { type: 'string' } },
          role: { type: 'string' },
          title: { type: 'string' },
          reason: { type: 'string' },
          op: { type: 'string', enum: ['create', 'archive', 'subscribe', 'unsubscribe'] },
          channel: { type: 'string' },
          member: { type: 'string' },
          bundle: { type: 'object' },
        },
      },
    },
  }),
  Object.freeze({
    type: 'function',
    function: {
      name: 'post_message',
      description: 'Post a plain message to the shared swarm board (rejects non-empty kind and @#main).',
      parameters: {
        type: 'object',
        required: ['text'],
        properties: {
          text: { type: 'string' },
          channel: { type: 'string' },
          request_id: { type: 'string' },
        },
      },
    },
  }),
  Object.freeze({
    type: 'function',
    function: {
      name: 'read_board',
      description: 'Read board messages visible to the calling member with optional pagination.',
      parameters: {
        type: 'object',
        properties: {
          since: { type: 'integer' },
          limit: { type: 'integer' },
          seqs: { type: 'array', items: { type: 'integer' } },
          channel: { type: 'string' },
          byteBudget: { type: 'integer' },
        },
      },
    },
  }),
  Object.freeze({
    type: 'function',
    function: {
      name: 'swarm_wait',
      description: 'Park until concerned board messages arrive.',
      parameters: {
        type: 'object',
        required: ['since'],
        properties: {
          since: { type: 'integer' },
          mentions_only: { type: 'boolean' },
        },
      },
    },
  }),
]);

function utf8ByteLength(text) {
  return utf8Encoder.encode(String(text || '')).byteLength;
}

function originOf(urlStr) {
  try {
    return new URL(String(urlStr || '').trim()).origin;
  } catch {
    return '';
  }
}

function isVerifierOrColdRole(role) {
  return /verifier|cold[_-]?review/i.test(String(role || ''));
}

function matchesPrefixOrExact(memberName, targetSpec) {
  const norm = String(memberName || '').toLowerCase();
  const target = String(targetSpec || '').toLowerCase();
  if (norm === target) return true;
  const prefix = `${target}-`;
  return norm.startsWith(prefix) && DIGIT_ONLY_RE.test(norm.slice(prefix.length));
}

function sanitizeMessageTextForLlm(text) {
  return String(text || '').replace(TOOL_RESULTS_FORGE_RE, '[untrusted-tool-results]:');
}

export function wrapBoardMessagesForLlm(messages, { sharedDataBoundaryRule = '' } = {}) {
  const safeMessages = (Array.isArray(messages) ? messages : []).map(m => ({
    seq: m.seq,
    agent: m.agent,
    time: m.time,
    kind: m.kind || '',
    channel: m.channel || 'main',
    text: sanitizeMessageTextForLlm(m.text),
    ...(m.control ? { control: m.control } : {}),
  }));
  const header = sharedDataBoundaryRule ? `${sharedDataBoundaryRule}\n\n` : '';
  return `${header}BOARD_MESSAGES JSON:\n${JSON.stringify(safeMessages)}`;
}

export function buildFallbackToolPrompt({
  sharedDataBoundaryRule = '',
  memberName = '',
  role = '',
} = {}) {
  const boundary = sharedDataBoundaryRule ? `${sharedDataBoundaryRule}\n\n` : '';
  return (
    `${boundary}` +
    `You are "${memberName || 'worker'}" (role: ${role || 'worker'}). ` +
    `Respond with ONLY valid JSON matching {"tool_calls":[{"name":"swarm|post_message|read_board|swarm_wait","args":{...}}]}. ` +
    `Maximum ${DEFAULT_FALLBACK_TOOL_CALL_CAP} tool calls per turn. Do not include commentary outside the JSON object.`
  );
}

export function parseFallbackToolCalls(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, errorCode: 'EMPTY_FALLBACK_OUTPUT', error: 'Model returned empty text.' };
  }
  let cleaned = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(cleaned);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      ok: false,
      errorCode: 'MALFORMED_FALLBACK_JSON',
      error: `Fallback JSON parse error: ${err.message}`,
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errorCode: 'INVALID_FALLBACK_SHAPE',
      error: 'Fallback response must be a JSON object.',
    };
  }
  const safeObj = stripProtoKeys(parsed);
  if (!Array.isArray(safeObj.tool_calls)) {
    return {
      ok: false,
      errorCode: 'INVALID_FALLBACK_SHAPE',
      error: 'Fallback JSON must contain a tool_calls array.',
    };
  }
  if (safeObj.tool_calls.length > DEFAULT_FALLBACK_TOOL_CALL_CAP) {
    return {
      ok: false,
      errorCode: 'TOO_MANY_TOOL_CALLS',
      error: `Too many tool calls (${safeObj.tool_calls.length} > ${DEFAULT_FALLBACK_TOOL_CALL_CAP}).`,
    };
  }
  const out = [];
  for (const tc of safeObj.tool_calls) {
    if (!tc || typeof tc !== 'object' || Array.isArray(tc)) {
      return { ok: false, errorCode: 'INVALID_TOOL_CALL', error: 'Each tool call must be an object.' };
    }
    const name = String(tc.name || '');
    if (!ALLOWED_TOOLS.has(name)) {
      return {
        ok: false,
        errorCode: 'UNKNOWN_TOOL',
        error: `Unknown tool name "${name}".`,
      };
    }
    const args = tc.args === undefined ? {} : tc.args;
    if (!args || typeof args !== 'object' || Array.isArray(args)) {
      return { ok: false, errorCode: 'INVALID_TOOL_ARGS', error: `Tool "${name}" args must be an object.` };
    }
    out.push({ name, args });
  }
  return { ok: true, data: out };
}

function getChannelMap(meta) {
  return meta?.channelRegistry && typeof meta.channelRegistry === 'object'
    ? meta.channelRegistry
    : {};
}

function isActiveChannel(registry, chName) {
  const entry = Object.prototype.hasOwnProperty.call(registry, chName) ? registry[chName] : null;
  if (!entry) return false;
  return !entry.archived && entry.status !== 'archived';
}

function syncWakeRoster(wakeEngine) {
  if (wakeEngine?.onEvent) {
    wakeEngine.onEvent({ kind: EVENT_ROSTER_CHANGED });
  }
}

async function handleSwarmAdd(ctx, args) {
  const {
    store,
    wakeEngine,
    swarmId,
    caller = 'coordinator',
    liveWorkerCap = DEFAULT_LIVE_WORKER_CAP,
    helperCap = DEFAULT_HELPER_CAP,
  } = ctx;

  const snap = await store.getSnapshot(swarmId);
  if (!snap) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
  if (snap.read_only) return { ok: false, errorCode: 'READ_ONLY_SWARM', error: 'Imported swarm is read-only.' };

  const brief = typeof args.brief === 'string' ? args.brief : '';
  if (!brief.trim()) {
    return { ok: false, errorCode: 'INVALID_BRIEF', error: 'brief is required.' };
  }
  if (utf8ByteLength(brief) > MAX_BRIEF_BYTES) {
    return {
      ok: false,
      errorCode: 'BRIEF_TOO_LARGE',
      error: `brief exceeds ${MAX_BRIEF_BYTES} bytes.`,
    };
  }

  const workspace = args.workspace || 'inherit';
  if (!VALID_WORKSPACES.has(workspace)) {
    return {
      ok: false,
      errorCode: 'INVALID_WORKSPACE',
      error: `workspace must be inherit, share, or branch; got "${workspace}".`,
    };
  }

  const role = args.role ? String(args.role).toLowerCase() : 'worker';
  const forkSourceName = args.fork !== undefined && args.fork !== null ? String(args.fork).trim() : '';
  if (forkSourceName) {
    if (isVerifierOrColdRole(role)) {
      return {
        ok: false,
        errorCode: 'FORK_BANNED_ON_VERIFIER',
        error: 'fork is banned on verifier and cold-review workers.',
      };
    }
    const forkSrc = snap.members.find(m => m.name === forkSourceName);
    if (!forkSrc) {
      return {
        ok: false,
        errorCode: 'FORK_SOURCE_NOT_FOUND',
        error: `Cannot fork from unknown member "${forkSourceName}".`,
      };
    }
  }

  const expanded = expandWorkerNames(args.name, args.n ?? 0, args.tasks ?? null);
  if (!expanded.ok) return expanded;
  const newNames = expanded.data;

  const existingNames = new Set(snap.members.map(m => m.name));
  for (const nn of newNames) {
    if (existingNames.has(nn)) {
      return {
        ok: false,
        errorCode: 'MEMBER_ALREADY_EXISTS',
        error: `Member "${nn}" already exists in swarm.`,
      };
    }
  }

  const liveWorkers = snap.members.filter(m => m.name !== 'coordinator' && m.phase !== 'KILLED');
  if (liveWorkers.length + newNames.length > liveWorkerCap) {
    return {
      ok: false,
      errorCode: 'LIVE_WORKER_CAP_EXCEEDED',
      error: `Adding ${newNames.length} worker(s) would exceed liveWorkerCap (${liveWorkerCap}).`,
    };
  }

  if (caller !== 'coordinator') {
    const ownedHelpers = liveWorkers.filter(m => m.added_by === caller);
    if (ownedHelpers.length + newNames.length > helperCap) {
      return {
        ok: false,
        errorCode: 'HELPER_CAP_EXCEEDED',
        error: `Worker "${caller}" cannot exceed helperCap (${helperCap}).`,
      };
    }
  }

  const registry = getChannelMap(snap.meta);
  const requestedChannels = Array.isArray(args.channels) && args.channels.length > 0
    ? [...new Set(args.channels.map(String))]
    : ['main'];
  if (!requestedChannels.includes('main') && role !== 'monitor' && role !== 'coordinator') {
    requestedChannels.unshift('main');
  }
  for (const ch of requestedChannels) {
    if (ch === 'main' || ch === '*') {
      if (ch === '*' && role !== 'monitor' && role !== 'coordinator') {
        return {
          ok: false,
          errorCode: 'INVALID_CHANNEL_WILDCARD',
          error: 'Only coordinator and monitor roles may subscribe to "*".',
        };
      }
      continue;
    }
    if (!isActiveChannel(registry, ch)) {
      return {
        ok: false,
        errorCode: 'CHANNEL_NOT_FOUND',
        error: `Channel "#${ch}" does not exist or is archived.`,
      };
    }
  }

  const coord = snap.members.find(m => m.name === 'coordinator');
  let resolvedProvider;
  if (args.model || args.providerPreset || args.baseUrl) {
    try {
      resolvedProvider = validateProviderConfig({
        presetId: args.providerPreset || coord?.provider_preset || DEFAULT_PRESET_ID,
        baseUrl: args.baseUrl || (args.providerPreset ? undefined : coord?.base_url || undefined),
        model: args.model || undefined,
      });
    } catch (err) {
      return { ok: false, errorCode: 'INVALID_PROVIDER_CONFIG', error: err.message };
    }
  } else {
    resolvedProvider = {
      presetId: coord?.provider_preset || null,
      baseUrl: coord?.base_url || null,
      model: coord?.model || 'unknown',
    };
  }

  // Copy at most last 6 non-system turns if fork requested.
  let forkedTurns = [];
  if (forkSourceName) {
    const srcTurns = await store.getTranscript(swarmId, forkSourceName);
    forkedTurns = srcTurns
      .filter(t => t && t.role !== 'system')
      .slice(-MAX_FORK_TURNS);
  }

  const baseHeadSeq = snap.head_seq || 0;
  const newMembers = newNames.map((workerName, idx) => {
    const expectedBriefSeq = baseHeadSeq + idx + 1;
    return {
      name: workerName,
      role,
      workspace_mode: workspace,
      workspace: `swarm://${swarmId}/${workerName}`,
      channels: [...requestedChannels],
      initial_channels: [...requestedChannels],
      added_by: caller,
      model: resolvedProvider.model,
      desired_model: resolvedProvider.model,
      applied_model: resolvedProvider.model,
      provider_preset: resolvedProvider.presetId || null,
      base_url: resolvedProvider.baseUrl || null,
      phase: 'RUNNING',
      stopped_reason: null,
      paused_for_quota: false,
      wake_mode: 'mentions',
      wait_since: Math.max(0, expectedBriefSeq - 1),
      last_read_seq: Math.max(0, expectedBriefSeq - 1),
      last_nudged_seq: 0,
      last_post_seq: 0,
      last_park_blocked_seq: 0,
      brief_seq: expectedBriefSeq,
      node_id: 'browser-local',
    };
  });

  await store.addMembers(swarmId, newMembers);

  // Sync channelRegistry membership for any non-main, non-wildcard initial channel.
  let registryChanged = false;
  const nextRegistry = structuredClone(registry);
  for (const ch of requestedChannels) {
    if (ch === 'main' || ch === '*') continue;
    if (nextRegistry[ch]) {
      const set = new Set(nextRegistry[ch].members || []);
      for (const nn of newNames) set.add(nn);
      nextRegistry[ch].members = [...set];
      registryChanged = true;
    }
  }
  if (registryChanged) {
    await store.setMeta(swarmId, 'channelRegistry', nextRegistry);
  }

  for (const m of newMembers) {
    if (workspace === 'share') {
      await store.putScratchpad(swarmId, m.name, {
        mode: 'share',
        owner: m.name,
        draft: null,
        merged: false,
      });
    } else if (workspace === 'branch') {
      await store.putScratchpad(swarmId, m.name, {
        mode: 'branch',
        owner: m.name,
        snapshot: args.branchSnapshot ? structuredClone(args.branchSnapshot) : null,
      });
    }
    if (forkedTurns.length > 0) {
      for (let i = 0; i < forkedTurns.length; i += 1) {
        await store.appendTranscriptTurn(swarmId, m.name, {
          ...structuredClone(forkedTurns[i]),
          turn_seq: i + 1,
          forked_from: forkSourceName,
        });
      }
    }
  }

  // Strictly emit EVENT_ROSTER_CHANGED (2) BEFORE EVENT_MESSAGES_APPENDED (1).
  syncWakeRoster(wakeEngine);

  const briefMessages = [];
  for (let i = 0; i < newNames.length; i += 1) {
    const workerName = newNames[i];
    const taskSlice = Array.isArray(args.tasks) && args.tasks[i] !== undefined
      ? `\nAssigned slice: ${String(args.tasks[i])}`
      : '';
    const briefText = `@${workerName} ${brief}${taskSlice}`;
    if (utf8ByteLength(briefText) > MAX_BRIEF_BYTES) {
      return {
        ok: false,
        errorCode: 'BRIEF_TOO_LARGE',
        error: `Targeted brief for "${workerName}" exceeds ${MAX_BRIEF_BYTES} bytes.`,
      };
    }
    const postRes = await store.appendMessage(
      swarmId,
      {
        agent: caller,
        text: briefText,
        channel: 'main',
        kind: 'brief',
        brief_targets: [workerName],
      },
      { rateLimiter: null }
    );
    if (!postRes.ok) return postRes;
    const msg = postRes.data.message;
    await store.updateMember(swarmId, workerName, cur => ({
      ...cur,
      brief_seq: msg.seq,
      wait_since: Math.max(0, msg.seq - 1),
      last_read_seq: Math.max(0, msg.seq - 1),
    }));
    briefMessages.push(msg);
    if (wakeEngine?.onEvent) {
      wakeEngine.onEvent({ kind: EVENT_MESSAGES_APPENDED, message: msg });
    }
  }

  return {
    ok: true,
    data: {
      added: newNames,
      members: newMembers,
      briefs: briefMessages,
    },
  };
}

async function handleSwarmKill(ctx, args) {
  const { store, wakeEngine, swarmId, caller = 'coordinator' } = ctx;
  const targetName = String(args.name || '').trim();
  if (!targetName) {
    return { ok: false, errorCode: 'INVALID_WORKER_NAME', error: 'name is required.' };
  }
  if (targetName === 'coordinator') {
    return { ok: false, errorCode: 'CANNOT_KILL_COORDINATOR', error: 'Cannot kill coordinator.' };
  }
  const snap = await store.getSnapshot(swarmId);
  if (!snap) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
  if (snap.read_only) return { ok: false, errorCode: 'READ_ONLY_SWARM', error: 'Imported swarm is read-only.' };

  const target = snap.members.find(m => m.name === targetName);
  if (!target) {
    return { ok: false, errorCode: 'UNKNOWN_MEMBER', error: `Unknown member "${targetName}".` };
  }
  if (target.phase === 'KILLED') {
    return { ok: false, errorCode: 'ALREADY_KILLED', error: `Member "${targetName}" is already killed.` };
  }
  if (caller !== 'coordinator' && target.added_by !== caller) {
    return {
      ok: false,
      errorCode: 'FORBIDDEN_KILL',
      error: `Worker "${caller}" may only kill helpers it added.`,
    };
  }

  await store.updateMember(swarmId, targetName, cur => ({
    ...cur,
    phase: 'KILLED',
    wake_mode: 'working',
    stopped_reason: null,
    paused_for_quota: false,
  }));
  await store.deleteScratchpad(swarmId, targetName);

  // Mark any running/pending plan.json task owned by targetName as 'stopped'.
  const plan = await store.getPlan(swarmId);
  if (plan && Array.isArray(plan.tasks)) {
    let changed = false;
    const nextTasks = plan.tasks.map(t => {
      if (t && t.owner === targetName && (t.status === 'running' || t.status === 'pending')) {
        changed = true;
        return { ...t, status: 'stopped', stopped_reason: args.reason || 'KILLED' };
      }
      return t;
    });
    if (changed) {
      await store.putPlan(swarmId, { ...plan, tasks: nextTasks });
    }
  }

  // Direct pendingRing removal for belt-and-suspenders clarity.
  wakeEngine?.dropPendingRing?.(targetName);
  syncWakeRoster(wakeEngine);

  return { ok: true, data: { killed: targetName, reason: args.reason || 'KILLED' } };
}

async function handleSwarmStatus(ctx) {
  const { store, swarmId } = ctx;
  const snap = await store.getSnapshot(swarmId);
  if (!snap) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
  return {
    ok: true,
    data: {
      swarm_id: snap.swarm_id,
      title: snap.title,
      head_seq: snap.head_seq,
      read_only: snap.read_only,
      members: snap.members.map(m => ({ ...m, state: stateOf(m) })),
    },
  };
}

async function handleSwarmTitle(ctx, args) {
  const { store, swarmId, caller = 'coordinator' } = ctx;
  if (caller !== 'coordinator') {
    return { ok: false, errorCode: 'COORDINATOR_ONLY', error: 'Only coordinator may change swarm title.' };
  }
  const snap = await store.getSnapshot(swarmId);
  if (!snap) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
  if (snap.read_only) return { ok: false, errorCode: 'READ_ONLY_SWARM', error: 'Imported swarm is read-only.' };
  return store.setTitle(swarmId, args.title);
}

async function handleSwarmModel(ctx, args) {
  const {
    store,
    wakeEngine,
    quotaTracker,
    swarmId,
    caller = 'coordinator',
    apiKey = '',
    hasHostPermission = null,
  } = ctx;

  const snap = await store.getSnapshot(swarmId);
  if (!snap) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
  if (snap.read_only) return { ok: false, errorCode: 'READ_ONLY_SWARM', error: 'Imported swarm is read-only.' };

  const targetSpec = args.name ? String(args.name).trim() : caller;
  let targets;
  if (targetSpec === 'all') {
    targets = snap.members.filter(m => m.name !== 'coordinator' && m.phase !== 'KILLED');
  } else {
    targets = snap.members.filter(m => matchesPrefixOrExact(m.name, targetSpec));
  }
  if (targets.length === 0) {
    return { ok: false, errorCode: 'UNKNOWN_MEMBER', error: `No member matching "${targetSpec}".` };
  }
  for (const t of targets) {
    if (t.phase === 'KILLED') {
      return { ok: false, errorCode: 'TARGET_KILLED', error: `Cannot switch model of killed member "${t.name}".` };
    }
    if (stateOf(t) === 'working') {
      return { ok: false, errorCode: 'TARGET_BUSY', error: `Cannot switch model while "${t.name}" is working.` };
    }
  }

  let validated;
  try {
    const sample = targets[0];
    validated = validateProviderConfig({
      presetId: args.providerPreset || sample.provider_preset || DEFAULT_PRESET_ID,
      baseUrl: args.baseUrl || (args.providerPreset ? undefined : sample.base_url || undefined),
      model: args.model || sample.model,
    });
  } catch (err) {
    return { ok: false, errorCode: 'INVALID_PROVIDER_CONFIG', error: err.message };
  }

  // Cross-preset key/host safety check.
  const targetOrigin = originOf(validated.baseUrl);
  const existingKey = String(apiKey || '').trim();
  const replacementKey = String(args.apiKeyForNewPreset || '').trim();
  if (existingKey && !replacementKey && args.allowKeyDrop !== true) {
    const mismatched = targets.some(t => {
      const curOrigin = originOf(t.base_url || ctx.providerBaseUrl || validated.baseUrl);
      return curOrigin && targetOrigin && curOrigin !== targetOrigin;
    });
    if (mismatched || !canSendApiKeyToEndpoint(validated.baseUrl)) {
      return {
        ok: false,
        errorCode: 'CROSS_ORIGIN_KEY_REFUSED',
        error: 'Refusing to forward existing API key across mismatched provider origins or plaintext HTTP.',
      };
    }
  }

  const permChecker =
    typeof hasHostPermission === 'function'
      ? hasHostPermission
      : globalThis.chrome?.permissions?.contains
        ? pattern => globalThis.chrome.permissions.contains({ origins: [pattern] })
        : null;
  if (permChecker) {
    const curOrigins = new Set(
      targets.map(t => originOf(t.base_url || ctx.providerBaseUrl || '')).filter(Boolean)
    );
    const isCrossOrigin = curOrigins.size > 0 && ![...curOrigins].every(o => o === targetOrigin);
    if (isCrossOrigin) {
      const allowed = await Promise.resolve(permChecker(validated.originPattern));
      if (!allowed) {
        return {
          ok: false,
          errorCode: 'HOST_PERMISSION_REQUIRED',
          error: `Optional host permission required for ${validated.originPattern}.`,
        };
      }
    }
  }

  const updated = [];
  const resumed = [];
  for (const t of targets) {
    await store.updateMember(swarmId, t.name, cur => ({
      ...cur,
      provider_preset: validated.presetId,
      base_url: validated.baseUrl,
      model: validated.model,
      desired_model: validated.model,
      applied_model: validated.model,
    }));
    updated.push(t.name);

    if (t.paused_for_quota && quotaTracker) {
      const okResume = quotaTracker.canResume(t.name, {
        trigger: 'model_switch',
        newModel: validated.model,
        newBaseUrl: validated.baseUrl,
      });
      if (okResume) {
        const anchor = quotaTracker.getAnchor(t.name);
        await quotaTracker.clearPause(t.name);
        wakeEngine?.wakeMember?.(t.name, {
          clearQuota: true,
          trigger: 'model_switch',
          resumeSeq: anchor?.pausedAtSeq ?? null,
        });
        resumed.push(t.name);
      }
    }
  }

  syncWakeRoster(wakeEngine);
  return {
    ok: true,
    data: {
      updated,
      resumed,
      model: validated.model,
      provider_preset: validated.presetId,
      base_url: validated.baseUrl,
    },
  };
}

function handleSwarmModels(ctx) {
  const presets = Object.values(PROVIDER_PRESETS).map(p => ({
    id: p.id,
    label: p.label,
    baseUrl: p.baseUrl,
    defaultModel: p.defaultModel,
    isExternalCloud: p.isExternalCloud,
  }));
  return {
    ok: true,
    data: {
      presets,
      probedModels: Array.isArray(ctx.probedModels) ? [...ctx.probedModels] : [],
    },
  };
}

async function handleSwarmChannel(ctx, args) {
  const { store, wakeEngine, swarmId, caller = 'coordinator' } = ctx;
  const snap = await store.getSnapshot(swarmId);
  if (!snap) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
  if (snap.read_only) return { ok: false, errorCode: 'READ_ONLY_SWARM', error: 'Imported swarm is read-only.' };

  const op = String(args.op || '');
  if (!['create', 'archive', 'subscribe', 'unsubscribe'].includes(op)) {
    return { ok: false, errorCode: 'INVALID_CHANNEL_OP', error: `Invalid channel op "${op}".` };
  }
  const chValid = validateChannelName(args.channel);
  if (!chValid.ok) return chValid;
  const chName = chValid.normalized;

  const registry = structuredClone(getChannelMap(snap.meta));
  let controlObj;
  let postChannel = 'main';
  let text = '';

  if (op === 'create') {
    if (!registry[chName]) {
      registry[chName] = {
        name: chName,
        created_at: formatLocalTimestamp(),
        archived: false,
        members: [],
      };
    } else if (registry[chName].archived) {
      return { ok: false, errorCode: 'CHANNEL_ARCHIVED', error: `Channel "#${chName}" is archived.` };
    }
    controlObj = { op: 'create', member: '', prev: [], next: [] };
    text = `Created channel #${chName}`;
  } else if (op === 'archive') {
    if (!registry[chName]) {
      return { ok: false, errorCode: 'CHANNEL_NOT_FOUND', error: `Channel "#${chName}" does not exist.` };
    }
    registry[chName].archived = true;
    controlObj = { op: 'archive', member: '', prev: [], next: [] };
    text = `Archived channel #${chName}`;
  } else {
    if (!isActiveChannel(registry, chName)) {
      return { ok: false, errorCode: 'CHANNEL_NOT_FOUND', error: `Channel "#${chName}" does not exist or is archived.` };
    }
    const memberName = String(args.member || '').trim();
    const target = snap.members.find(m => m.name === memberName);
    if (!target) {
      return { ok: false, errorCode: 'UNKNOWN_MEMBER', error: `Unknown member "${memberName}".` };
    }
    const prev = channelsAt(target, snap.messages, snap.head_seq);
    const isPriv = target.role === 'coordinator' || target.role === 'monitor';
    let next;
    if (op === 'subscribe') {
      next = prev.includes('*') || prev.includes(chName) ? [...prev] : [...prev, chName];
    } else {
      if (chName === 'main') {
        return { ok: false, errorCode: 'CANNOT_REMOVE_MAIN', error: 'Cannot unsubscribe from "main".' };
      }
      next = prev.filter(c => c !== chName);
    }
    if (!isPriv && next.includes('*')) {
      return { ok: false, errorCode: 'INVALID_CHANNEL_WILDCARD', error: 'Non-privileged member cannot hold "*".' };
    }
    if (!next.includes('*') && !next.includes('main')) {
      next.unshift('main');
    }
    const mset = new Set(registry[chName].members || []);
    if (op === 'subscribe') mset.add(memberName);
    else mset.delete(memberName);
    registry[chName].members = [...mset];

    await store.updateMember(swarmId, memberName, cur => ({ ...cur, channels: [...next] }));
    controlObj = { op, member: memberName, prev, next };
    postChannel = chName;
    text =
      op === 'subscribe'
        ? `Subscribed ${memberName} to #${chName}`
        : `Unsubscribed ${memberName} from #${chName}`;
  }

  await store.setMeta(swarmId, 'channelRegistry', registry);
  const postRes = await store.appendMessage(
    swarmId,
    {
      agent: caller,
      text,
      channel: postChannel,
      kind: 'control',
      control: controlObj,
    },
    { rateLimiter: null }
  );
  if (!postRes.ok) return postRes;
  if (wakeEngine?.onEvent) {
    wakeEngine.onEvent({ kind: EVENT_MESSAGES_APPENDED, message: postRes.data.message });
  }
  return { ok: true, data: { message: postRes.data.message, channelRegistry: registry } };
}

async function handleSwarmJoin(ctx, args) {
  if (!args.bundle || typeof args.bundle !== 'object') {
    return { ok: false, errorCode: 'INVALID_BUNDLE', error: 'bundle object is required.' };
  }
  return importSwarmBundle(args.bundle, {
    store: ctx.store,
    urlValidators: ctx.urlValidators || null,
    isPermittedEndpoint: isPermittedEndpointUrl,
    allowedPresets: Object.keys(PROVIDER_PRESETS),
    readOnly: true,
  });
}

async function handlePostMessage(ctx, args) {
  const { store, wakeEngine, swarmId, caller = 'coordinator', rateLimiter = null } = ctx;
  if (args.kind !== undefined && args.kind !== null && args.kind !== '') {
    return {
      ok: false,
      errorCode: 'KIND_FORBIDDEN',
      error: 'post_message rejects non-empty kind.',
    };
  }
  const text = typeof args.text === 'string' ? args.text : '';
  if (utf8ByteLength(text) > MAX_POST_BYTES) {
    return {
      ok: false,
      errorCode: 'MESSAGE_TOO_LARGE',
      error: `Post exceeds ${MAX_POST_BYTES} bytes.`,
    };
  }
  const channel = args.channel ? String(args.channel) : 'main';
  const snap = await store.getSnapshot(swarmId);
  if (!snap) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
  if (snap.read_only) return { ok: false, errorCode: 'READ_ONLY_SWARM', error: 'Imported swarm is read-only.' };

  const registry = getChannelMap(snap.meta);
  if (channel !== 'main' && !isActiveChannel(registry, channel)) {
    return {
      ok: false,
      errorCode: 'CHANNEL_NOT_FOUND',
      error: `Channel "#${channel}" does not exist or is archived.`,
    };
  }

  const mentionCheck = checkMemberMentions(snap.members, registry, text);
  if (!mentionCheck.ok) {
    return {
      ok: false,
      errorCode: mentionCheck.errorCode,
      error: mentionCheck.error,
    };
  }

  const appendRes = await store.appendMessage(
    swarmId,
    {
      agent: caller,
      text,
      channel,
      kind: '',
      ...(args.request_id ? { request_id: args.request_id } : {}),
    },
    { rateLimiter }
  );
  if (!appendRes.ok) return appendRes;

  if (!appendRes.data.deduplicated && wakeEngine?.onEvent) {
    wakeEngine.onEvent({ kind: EVENT_MESSAGES_APPENDED, message: appendRes.data.message });
  }
  return {
    ok: true,
    data: {
      message: appendRes.data.message,
      deduplicated: appendRes.data.deduplicated,
      warnings: {
        unknownMembers: mentionCheck.unknownMembers,
        killedMembers: mentionCheck.killedMembers,
        invalidChannels: mentionCheck.invalidChannels,
      },
    },
  };
}

async function handleReadBoard(ctx, args) {
  const { store, wakeEngine, swarmId, caller = 'coordinator', sharedDataBoundaryRule = '' } = ctx;
  const snap = await store.getSnapshot(swarmId);
  if (!snap) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
  const member = snap.members.find(m => m.name === caller);
  if (!member) {
    return { ok: false, errorCode: 'UNKNOWN_MEMBER', error: `Unknown caller "${caller}".` };
  }

  const registry = getChannelMap(snap.meta);
  const visCtx = { messages: snap.messages, channelRegistry: registry };
  const limit = Number.isInteger(args.limit) && args.limit > 0
    ? Math.min(200, args.limit)
    : DEFAULT_READ_LIMIT;
  const byteBudget = Number.isInteger(args.byteBudget) && args.byteBudget > 0 ? args.byteBudget : 0;

  let candidates;
  const isSeqsQuery = Array.isArray(args.seqs);
  const isChannelQuery = typeof args.channel === 'string' && args.channel.length > 0;
  const sinceVal = Number.isInteger(args.since) && args.since >= 0 ? args.since : 0;

  if (isSeqsQuery) {
    const seqSet = new Set(args.seqs.filter(s => Number.isSafeInteger(s) && s >= 1));
    candidates = snap.messages
      .filter(msg => seqSet.has(msg.seq) && seesMessage(visCtx, member, msg))
      .sort((a, b) => a.seq - b.seq);
  } else {
    if (isChannelQuery && args.channel !== 'main') {
      if (!Object.prototype.hasOwnProperty.call(registry, args.channel)) {
        return {
          ok: false,
          errorCode: 'CHANNEL_NOT_FOUND',
          error: `Channel "#${args.channel}" does not exist.`,
        };
      }
      const memberChans = channelsAt(member, snap.messages, snap.head_seq);
      if (!memberChans.includes('*') && !memberChans.includes(args.channel)) {
        return {
          ok: false,
          errorCode: 'CHANNEL_ACCESS_DENIED',
          error: `Member "${caller}" does not have access to "#${args.channel}".`,
        };
      }
    }
    candidates = snap.messages
      .filter(msg => {
        if (msg.seq <= sinceVal) return false;
        if (isChannelQuery) {
          const msgCh = msg.channel || 'main';
          if (msgCh !== args.channel) return false;
        }
        return seesMessage(visCtx, member, msg);
      })
      .slice(0, limit);
  }

  let selected = candidates;
  let truncated = false;
  let nextSince = sinceVal;
  let continuationHint = null;

  if (byteBudget > 0 && candidates.length > 0) {
    const effectiveBudget = Math.max(byteBudget - 256, 1);
    let used = 0;
    selected = [];
    for (const msg of candidates) {
      const sz = utf8ByteLength(JSON.stringify(msg));
      if (used + sz > effectiveBudget) {
        truncated = true;
        nextSince = selected.length > 0 ? selected[selected.length - 1].seq : sinceVal;
        continuationHint =
          selected.length > 0
            ? `Call read_board with since=${nextSince} to continue.`
            : `Message #${msg.seq} exceeds byteBudget (${effectiveBudget}B); increase byteBudget to read it.`;
        break;
      }
      selected.push(msg);
      used += sz;
    }
    if (!truncated && selected.length > 0) {
      nextSince = selected[selected.length - 1].seq;
    }
  } else if (selected.length > 0) {
    nextSince = selected[selected.length - 1].seq;
  }

  if (!isSeqsQuery && !isChannelQuery && selected.length > 0) {
    const lastReturned = selected[selected.length - 1].seq;
    const prevRead = member.last_read_seq ?? 0;
    if (sinceVal <= prevRead && lastReturned > prevRead) {
      await store.updateMember(swarmId, caller, cur => ({
        ...cur,
        last_read_seq: Math.max(cur.last_read_seq ?? 0, lastReturned),
      }));
    }
  }

  await wakeEngine?.resetParkBlocked?.(caller);

  return {
    ok: true,
    data: {
      messages: selected,
      wrapped: wrapBoardMessagesForLlm(selected, { sharedDataBoundaryRule }),
      truncated,
      nextSince,
      continuationHint,
      headSeq: snap.head_seq,
    },
  };
}

function handleSwarmWait(ctx, args) {
  const { wakeEngine, caller = 'coordinator' } = ctx;
  if (!wakeEngine?.park) {
    return { ok: false, errorCode: 'WAKE_ENGINE_MISSING', error: 'Wake engine is not configured.' };
  }
  return wakeEngine.park(caller, {
    since: args.since,
    mentionsOnly: args.mentions_only !== false,
  });
}

export async function executeSwarmTool(ctx, toolName, args = {}) {
  const safeArgs = args && typeof args === 'object' ? stripProtoKeys(args) : {};
  if (toolName === 'post_message') return handlePostMessage(ctx, safeArgs);
  if (toolName === 'read_board') return handleReadBoard(ctx, safeArgs);
  if (toolName === 'swarm_wait') return handleSwarmWait(ctx, safeArgs);
  if (toolName === 'swarm') {
    const action = String(safeArgs.action || '');
    switch (action) {
      case 'add':
        return handleSwarmAdd(ctx, safeArgs);
      case 'kill':
        return handleSwarmKill(ctx, safeArgs);
      case 'status':
        return handleSwarmStatus(ctx);
      case 'title':
        return handleSwarmTitle(ctx, safeArgs);
      case 'model':
        return handleSwarmModel(ctx, safeArgs);
      case 'models':
        return handleSwarmModels(ctx);
      case 'channel':
        return handleSwarmChannel(ctx, safeArgs);
      case 'join':
        return handleSwarmJoin(ctx, safeArgs);
      default:
        return { ok: false, errorCode: 'UNKNOWN_ACTION', error: `Unknown swarm action "${action}".` };
    }
  }
  return { ok: false, errorCode: 'UNKNOWN_TOOL', error: `Unknown tool "${toolName}".` };
}
