// Deadlock-free wake engine, park_guard, and non-retrying quota_pause tracker.
// Imports only ./swarm-board.mjs.

import {
  isFirstBriefTarget,
  mentionsMember,
  seesMessage,
} from './swarm-board.mjs';

export const EVENT_MESSAGES_APPENDED = 1;
export const EVENT_ROSTER_CHANGED = 2;
export const DEFAULT_MAX_PARK_BLOCKED = 3;

export function stateOf(member) {
  if (!member) return 'stopped';
  if (member.phase === 'KILLED') return 'killed';
  if (Boolean(member.stopped_reason) || Boolean(member.paused_for_quota)) return 'stopped';
  if (member.wake_mode === 'mentions' || member.wake_mode === 'anything') return 'waiting';
  return 'working';
}

export function isReachable(member, localNodeId = 'browser-local') {
  if (!member) return false;
  if (member.phase === 'KILLED') return false;
  if (member.phase && member.phase !== 'RUNNING') return false;
  if (member.stopped_reason) return false;
  if (member.paused_for_quota) return false;
  if (member.node_id && localNodeId && member.node_id !== localNodeId) return false;
  return true;
}

function mapToPlainObject(map) {
  const out = {};
  for (const [k, v] of map.entries()) {
    out[k] = structuredClone(v);
  }
  return out;
}

export function createQuotaPauseTracker({ loadAnchors = null, saveAnchors = null } = {}) {
  const anchors = new Map();
  let hydrated = false;

  async function hydrate() {
    if (typeof loadAnchors === 'function') {
      const loaded = await loadAnchors();
      anchors.clear();
      if (loaded && typeof loaded === 'object') {
        for (const [name, anchor] of Object.entries(loaded)) {
          if (anchor && typeof anchor === 'object') {
            anchors.set(name, structuredClone(anchor));
          }
        }
      }
    }
    hydrated = true;
    return getAllAnchors();
  }

  async function persist() {
    if (typeof saveAnchors === 'function') {
      await saveAnchors(mapToPlainObject(anchors));
    }
  }

  async function pauseOnQuota(
    memberName,
    {
      pausedAtSeq = 0,
      pausedModel = '',
      pausedBaseUrl = null,
      reason = 'QUOTA_EXHAUSTED',
      retryAfterMs = null,
      pausedAt = new Date().toISOString(),
    } = {}
  ) {
    const anchor = {
      pausedAtSeq: Number.isSafeInteger(pausedAtSeq) && pausedAtSeq >= 0 ? pausedAtSeq : 0,
      pausedModel: String(pausedModel || ''),
      pausedBaseUrl: pausedBaseUrl ? String(pausedBaseUrl) : null,
      reason: String(reason || 'QUOTA_EXHAUSTED'),
      retryAfterMs: Number.isFinite(retryAfterMs) && retryAfterMs >= 0 ? retryAfterMs : null,
      pausedAt,
    };
    anchors.set(memberName, anchor);
    hydrated = true;
    await persist();
    return structuredClone(anchor);
  }

  function canResume(memberName, { trigger = '', newModel = '', newBaseUrl = '' } = {}) {
    const anchor = anchors.get(memberName);
    if (!anchor) return true;
    if (trigger === 'user_dm') return true;
    if (trigger === 'model_switch') {
      const modelChanged =
        typeof newModel === 'string' && newModel.length > 0 && newModel !== anchor.pausedModel;
      const normalizedNewBase = newBaseUrl ? String(newBaseUrl) : '';
      const normalizedOldBase = anchor.pausedBaseUrl ? String(anchor.pausedBaseUrl) : '';
      const baseUrlChanged =
        normalizedNewBase.length > 0 && normalizedNewBase !== normalizedOldBase;
      return modelChanged || baseUrlChanged;
    }
    return false;
  }

  async function clearPause(memberName) {
    anchors.delete(memberName);
    await persist();
  }

  function getAnchor(memberName) {
    const a = anchors.get(memberName);
    return a ? structuredClone(a) : null;
  }

  function getAllAnchors() {
    return mapToPlainObject(anchors);
  }

  return {
    hydrate,
    isHydrated: () => hydrated,
    pauseOnQuota,
    canResume,
    clearPause,
    getAnchor,
    getAllAnchors,
  };
}

export function createWakeEngine({
  getState,
  mutateState,
  idleProbe = () => true,
  ringFunc = () => {},
  persistParkBlockedCounts = null,
  loadParkBlockedCounts = null,
  emitStallMessage = null,
  quotaTracker = null,
  localNodeId = 'browser-local',
  flushDelayMs = 25,
  maxParkBlocked = DEFAULT_MAX_PARK_BLOCKED,
  nudgeWhileWorking = false,
  onDiagnostic = () => {},
} = {}) {
  const pendingRing = new Map();
  const parkBlockedCounts = new Map();
  let lastSeq = 0;
  let flushTimer = null;
  let flushing = false;
  let disposed = false;
  let rosterCache = null;

  async function hydrate() {
    if (typeof loadParkBlockedCounts === 'function') {
      const loaded = await loadParkBlockedCounts();
      parkBlockedCounts.clear();
      if (loaded && typeof loaded === 'object') {
        for (const [k, v] of Object.entries(loaded)) {
          if (Number.isInteger(v) && v > 0) parkBlockedCounts.set(k, v);
        }
      }
    }
    if (quotaTracker?.hydrate) {
      await quotaTracker.hydrate();
    }
  }

  function persistCounts() {
    if (typeof persistParkBlockedCounts === 'function') {
      return persistParkBlockedCounts(mapToPlainObject(parkBlockedCounts));
    }
    return undefined;
  }

  function readLiveState() {
    const st = typeof getState === 'function' ? getState() : null;
    if (!st) {
      return {
        members: [],
        messages: [],
        channelRegistry: {},
        headSeq: 0,
        plan: null,
      };
    }
    const messages = Array.isArray(st.messages) ? st.messages : [];
    const headSeq = Number.isInteger(st.head_seq)
      ? st.head_seq
      : messages.reduce((max, m) => Math.max(max, m?.seq || 0), 0);
    return {
      members: Array.isArray(st.members) ? st.members : [],
      messages,
      channelRegistry: st.channelRegistry || st.meta?.channelRegistry || {},
      headSeq,
      plan: st.plan || null,
    };
  }

  function strictCatchUp(member, msgSeq) {
    let changed = false;
    if ((member.wait_since ?? 0) === msgSeq - 1) {
      member.wait_since = msgSeq;
      changed = true;
    }
    if ((member.last_read_seq ?? 0) === msgSeq - 1) {
      member.last_read_seq = msgSeq;
      changed = true;
    }
    return changed;
  }

  function armFlushTimer() {
    if (disposed || flushTimer !== null || pendingRing.size === 0) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushNow();
    }, Math.max(0, flushDelayMs));
  }

  function enqueueRing(memberName, entry) {
    const list = pendingRing.get(memberName) || [];
    list.push(entry);
    pendingRing.set(memberName, list);
  }

  function dropPendingRing(memberName) {
    pendingRing.delete(memberName);
  }

  function concernedBy(member, msg, channelRegistry) {
    const mode = member.wake_mode || 'mentions';
    if (mode === 'working') {
      if (nudgeWhileWorking && mentionsMember(member.name, msg, channelRegistry)) {
        onDiagnostic({ type: 'nudge_while_working', member: member.name, seq: msg.seq });
      }
      return false;
    }
    if ((member.wait_since ?? 0) >= msg.seq) return false;
    if (mode === 'anything') return true;
    if (mode === 'mentions') {
      return msg.kind === 'brief'
        ? isFirstBriefTarget(member.name, msg)
        : mentionsMember(member.name, msg, channelRegistry);
    }
    return false;
  }

  function evaluateLocked(msg) {
    if (!msg || !Number.isSafeInteger(msg.seq) || msg.seq <= lastSeq) return;
    lastSeq = msg.seq;

    const st = readLiveState();
    const visCtx = { messages: st.messages, channelRegistry: st.channelRegistry };
    const touched = new Map();

    const getMutable = m => {
      if (!touched.has(m.name)) {
        touched.set(m.name, structuredClone(m));
      }
      return touched.get(m.name);
    };

    const reachableMembers = st.members.filter(m => isReachable(m, localNodeId));

    // Step 3: strict catchUp for author; for brief exclude isFirstBriefTarget;
    // for control catchUp all reachable non-authors and return without waking.
    for (const m of reachableMembers) {
      if (m.name === msg.agent) {
        const draft = getMutable(m);
        if (!strictCatchUp(draft, msg.seq)) touched.delete(m.name);
        continue;
      }
      if (msg.kind === 'control') {
        const draft = getMutable(m);
        if (!strictCatchUp(draft, msg.seq)) touched.delete(m.name);
        continue;
      }
      if (msg.kind === 'brief' && !isFirstBriefTarget(m.name, msg)) {
        const draft = getMutable(m);
        if (!strictCatchUp(draft, msg.seq)) touched.delete(m.name);
      }
    }

    if (msg.kind === 'control') {
      if (touched.size > 0) {
        mutateState(draftState => applyTouched(draftState, touched));
      }
      return;
    }

    // Step 4 & 5: visibility catchUp + enqueue pendingRing (never flip wake_mode here!).
    for (const m of reachableMembers) {
      if (m.name === msg.agent) continue;
      if (!seesMessage(visCtx, m, msg)) {
        const draft = touched.get(m.name) || structuredClone(m);
        const changed = strictCatchUp(draft, msg.seq);
        if (changed) touched.set(m.name, draft);
        continue;
      }
      if (concernedBy(m, msg, st.channelRegistry)) {
        const draft = touched.get(m.name) || structuredClone(m);
        draft.last_nudged_seq = Math.max(draft.last_nudged_seq || 0, msg.seq);
        touched.set(m.name, draft);
        enqueueRing(m.name, {
          member: m.name,
          seq: msg.seq,
          reason: msg.kind === 'brief' ? 'brief' : 'mention',
        });
      }
    }

    if (touched.size > 0) {
      mutateState(draftState => applyTouched(draftState, touched));
    }

    if (pendingRing.size > 0) {
      armFlushTimer();
    }
  }

  function applyTouched(draftState, touched) {
    if (!draftState || !Array.isArray(draftState.members)) return;
    for (let i = 0; i < draftState.members.length; i += 1) {
      const m = draftState.members[i];
      if (touched.has(m.name)) {
        draftState.members[i] = { ...m, ...touched.get(m.name) };
      }
    }
  }

  function onEvent(ev) {
    if (disposed || !ev) return;
    if (ev.kind === EVENT_ROSTER_CHANGED) {
      rosterCache = readLiveState().members.map(m => structuredClone(m));
      onDiagnostic({ type: 'roster_changed', count: rosterCache.length });
      return;
    }
    if (ev.kind !== EVENT_MESSAGES_APPENDED) return;

    if (ev.message) {
      evaluateLocked(ev.message);
      return;
    }
    const candidates = Array.isArray(ev.messages)
      ? ev.messages
      : readLiveState().messages.filter(m => (m?.seq || 0) > lastSeq);
    const sorted = [...candidates].sort((a, b) => (a?.seq || 0) - (b?.seq || 0));
    for (const msg of sorted) {
      evaluateLocked(msg);
    }
  }

  async function flushNow() {
    if (disposed || flushing) return;
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    flushing = true;
    try {
      const entries = [...pendingRing.entries()];
      for (const [memberName, batch] of entries) {
        if (!pendingRing.has(memberName)) continue;
        const st = readLiveState();
        const liveMember = st.members.find(m => m.name === memberName);

        // Re-check reachable(m) inside flush() BEFORE probing or ringing!
        if (!isReachable(liveMember, localNodeId)) {
          pendingRing.delete(memberName);
          onDiagnostic({ type: 'pending_dropped_unreachable', member: memberName });
          continue;
        }

        const isIdle = await Promise.resolve(idleProbe(memberName));
        if (!isIdle) {
          onDiagnostic({ type: 'pending_deferred_busy', member: memberName, count: batch.length });
          continue;
        }

        // Re-check reachability again after potential async idleProbe.
        const postProbeState = readLiveState();
        const postProbeMember = postProbeState.members.find(m => m.name === memberName);
        if (!isReachable(postProbeMember, localNodeId)) {
          pendingRing.delete(memberName);
          onDiagnostic({ type: 'pending_dropped_unreachable', member: memberName });
          continue;
        }

        const popped = pendingRing.get(memberName);
        pendingRing.delete(memberName);
        mutateState(draftState => {
          const target = draftState?.members?.find(m => m.name === memberName);
          if (target) {
            target.wake_mode = 'working';
          }
        });
        await Promise.resolve(ringFunc(memberName, popped));
      }
    } finally {
      flushing = false;
      if (pendingRing.size > 0 && !disposed) {
        armFlushTimer();
      }
    }
  }

  function park(memberName, { since = undefined, mentionsOnly = true } = {}) {
    const st = readLiveState();
    const member = st.members.find(m => m.name === memberName);
    if (!member) {
      return { ok: false, errorCode: 'UNKNOWN_MEMBER', error: `Unknown member "${memberName}".` };
    }
    const hasValidSince = Number.isInteger(since) && since >= 0;
    const nextWaitSince = hasValidSince
      ? Math.min(since, st.headSeq)
      : Math.min(member.last_read_seq ?? 0, st.headSeq);
    const nextMode = mentionsOnly === false ? 'anything' : 'mentions';

    mutateState(draftState => {
      const target = draftState?.members?.find(m => m.name === memberName);
      if (target) {
        target.wake_mode = nextMode;
        target.wait_since = nextWaitSince;
      }
    });
    return {
      ok: true,
      data: {
        name: memberName,
        wake_mode: nextMode,
        wait_since: nextWaitSince,
      },
    };
  }

  function resetParkBlocked(memberName) {
    if (!parkBlockedCounts.has(memberName)) return;
    parkBlockedCounts.delete(memberName);
    return persistCounts();
  }

  function findUnreadMatching(st, member) {
    const visCtx = { messages: st.messages, channelRegistry: st.channelRegistry };
    const cursor =
      member.wake_mode === 'working'
        ? (member.last_read_seq ?? 0)
        : (member.wait_since ?? 0);
    return st.messages.filter(msg => {
      if (!msg || !Number.isSafeInteger(msg.seq) || msg.seq <= cursor) return false;
      if (msg.agent === member.name || msg.kind === 'control') return false;
      if (!seesMessage(visCtx, member, msg)) return false;
      if (member.wake_mode === 'anything') return true;
      return msg.kind === 'brief'
        ? isFirstBriefTarget(member.name, msg)
        : mentionsMember(member.name, msg, st.channelRegistry);
    });
  }

  function checkStop(memberName) {
    const st = readLiveState();
    const member = st.members.find(m => m.name === memberName);
    if (!isReachable(member, localNodeId)) {
      return { allow: true, bypassedByUnreachable: true };
    }
    const unread = findUnreadMatching(st, member);
    if (unread.length === 0) {
      return { allow: true };
    }
    const currentCount = parkBlockedCounts.get(memberName) || 0;
    if (currentCount < maxParkBlocked) {
      const nextCount = currentCount + 1;
      parkBlockedCounts.set(memberName, nextCount);
      void persistCounts();
      mutateState(draftState => {
        const target = draftState?.members?.find(m => m.name === memberName);
        if (target) {
          target.last_park_blocked_seq = st.headSeq;
        }
      });
      const seqList = unread.map(m => `#${m.seq}`).join(', ');
      return {
        allow: false,
        blockedSeq: st.headSeq,
        blockCount: nextCount,
        prompt: `Unread message(s) awaiting attention (${seqList}). Call read_board before parking.`,
      };
    }

    // PARK_GUARD_CAP reached: reset counter, park cleanly at headSeq, drop pending rings, alert @coordinator.
    parkBlockedCounts.delete(memberName);
    void persistCounts();
    pendingRing.delete(memberName);
    mutateState(draftState => {
      const target = draftState?.members?.find(m => m.name === memberName);
      if (target) {
        target.wait_since = st.headSeq;
        target.wake_mode = 'mentions';
        target.stopped_reason = 'PARK_GUARD_CAP';
        target.last_park_blocked_seq = st.headSeq;
      }
    });
    if (typeof emitStallMessage === 'function') {
      void emitStallMessage({
        member: memberName,
        headSeq: st.headSeq,
        reason: 'PARK_GUARD_CAP',
        text: `@coordinator [stall] Worker ${memberName} hit park_guard cap (${maxParkBlocked}) at #${st.headSeq} and was paused.`,
      });
    }
    return {
      allow: true,
      bypassedByCap: true,
      stoppedReason: 'PARK_GUARD_CAP',
      headSeq: st.headSeq,
    };
  }

  function pauseMember(memberName, reason = 'USER_PAUSED') {
    pendingRing.delete(memberName);
    mutateState(draftState => {
      const target = draftState?.members?.find(m => m.name === memberName);
      if (target && target.phase !== 'KILLED') {
        target.stopped_reason = reason;
        target.wake_mode = 'mentions';
      }
    });
    return { ok: true, data: { name: memberName, stopped_reason: reason } };
  }

  async function pauseOnQuota(memberName, anchor = {}) {
    pendingRing.delete(memberName);
    const savedAnchor = quotaTracker
      ? await quotaTracker.pauseOnQuota(memberName, anchor)
      : anchor;
    mutateState(draftState => {
      const target = draftState?.members?.find(m => m.name === memberName);
      if (target && target.phase !== 'KILLED') {
        target.paused_for_quota = true;
        target.stopped_reason = 'QUOTA_EXHAUSTED';
        target.wake_mode = 'mentions';
      }
    });
    return { ok: true, data: { name: memberName, anchor: savedAnchor } };
  }

  function hasRunningOwnedTask(plan, memberName) {
    if (!plan || !Array.isArray(plan.tasks)) return false;
    return plan.tasks.some(t => t && t.owner === memberName && t.status === 'running');
  }

  function wakeMember(
    memberName,
    { clearQuota = false, trigger = 'manual', resumeSeq = null } = {}
  ) {
    const st = readLiveState();
    const member = st.members.find(m => m.name === memberName);
    if (!member) {
      return { ok: false, errorCode: 'UNKNOWN_MEMBER', error: `Unknown member "${memberName}".` };
    }
    if (member.phase === 'KILLED') {
      return { ok: false, errorCode: 'TARGET_KILLED', error: `Member "${memberName}" is killed.` };
    }
    if (member.paused_for_quota && !clearQuota) {
      return {
        ok: false,
        errorCode: 'QUOTA_PAUSE_ACTIVE',
        error: `Member "${memberName}" is quota-paused; resume requires user_dm or model_switch.`,
      };
    }

    const updatedMember = {
      ...member,
      stopped_reason: null,
      paused_for_quota: clearQuota ? false : Boolean(member.paused_for_quota),
      wake_mode: 'mentions',
    };
    mutateState(draftState => {
      const target = draftState?.members?.find(m => m.name === memberName);
      if (target) {
        target.stopped_reason = null;
        if (clearQuota) target.paused_for_quota = false;
        target.wake_mode = 'mentions';
      }
    });

    const unread = findUnreadMatching(st, updatedMember);
    const shouldResumeMidTurn =
      resumeSeq !== null &&
      Number.isSafeInteger(resumeSeq) &&
      hasRunningOwnedTask(st.plan, memberName);

    let queued = false;
    if (unread.length > 0) {
      enqueueRing(memberName, {
        member: memberName,
        seq: unread[unread.length - 1].seq,
        reason: `wake:${trigger}`,
      });
      queued = true;
    } else if (shouldResumeMidTurn) {
      enqueueRing(memberName, {
        member: memberName,
        seq: resumeSeq,
        reason: `quota_resume:${trigger}`,
      });
      queued = true;
    }

    if (queued) {
      armFlushTimer();
    }

    return {
      ok: true,
      data: {
        name: memberName,
        trigger,
        queued,
        unreadCount: unread.length,
        resumedMidTurn: unread.length === 0 && shouldResumeMidTurn,
      },
    };
  }

  function dispose() {
    disposed = true;
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    pendingRing.clear();
  }

  return {
    hydrate,
    onEvent,
    park,
    checkStop,
    resetParkBlocked,
    pauseMember,
    pauseOnQuota,
    wakeMember,
    dropPendingRing,
    flushNow,
    getPendingCount: memberName => (pendingRing.get(memberName) || []).length,
    getParkBlockedCount: memberName => parkBlockedCounts.get(memberName) || 0,
    getLastSeq: () => lastSeq,
    dispose,
  };
}
