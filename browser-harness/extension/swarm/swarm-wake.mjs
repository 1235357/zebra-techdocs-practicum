// Zebra TechDocs Assistant v1.0.0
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

export function createQuotaPauseTracker({
  loadAnchors = null,
  saveAnchors = null,
  allowBoardPostResume = false,
} = {}) {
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

  /**
   * Determines whether a quota-paused member may resume.
   * Blind audit runs keep allowBoardPostResume=false by default so unrelated
   * board chatter cannot burn retry budget; explicit user Retry (`user_retry`),
   * direct messages (`user_dm`), and model switches (`model_switch`) always clear.
   */
  function canResume(memberName, { trigger = '', newModel = '', newBaseUrl = '' } = {}) {
    const anchor = anchors.get(memberName);
    if (!anchor) return true;
    if (trigger === 'user_dm' || trigger === 'user_retry' || trigger === 'manual_retry') {
      return true;
    }
    if (allowBoardPostResume && trigger === 'board_post') {
      return true;
    }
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
  const processedSeqs = new Set();
  const deferredCatchUps = new Map(); // seq -> Set<memberName> awaiting contiguousSeq drain
  const inFlightMembers = new Set();
  const wakeStats = {
    eventsProcessed: 0,
    ringsDelivered: 0,
    parksCompleted: 0,
    parkBlocks: 0,
    parkGuardCaps: 0,
    quotaPauses: 0,
    stallAlerts: 0,
    lastRingAt: null,
    lastParkAt: null,
  };
  let contiguousSeq = 0;
  let flushTimer = null;
  let flushing = false;
  let dispatchPaused = false;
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
      activeReviewPairs: st.activeReviewPairs || st.meta?.activeReviewPairs || null,
      headSeq,
      plan: st.plan || null,
    };
  }

  function hasDispatchablePending() {
    for (const memberName of pendingRing.keys()) {
      if (!inFlightMembers.has(memberName)) return true;
    }
    return false;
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
    if (disposed || dispatchPaused || flushTimer !== null || !hasDispatchablePending()) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushNow();
    }, Math.max(0, flushDelayMs));
  }

  function pauseDispatch() {
    dispatchPaused = true;
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    let pendingCount = 0;
    for (const list of pendingRing.values()) pendingCount += list.length;
    return { ok: true, paused: true, pendingCount };
  }

  function resumeDispatch() {
    dispatchPaused = false;
    let pendingCount = 0;
    for (const list of pendingRing.values()) pendingCount += list.length;
    if (!disposed && hasDispatchablePending()) {
      armFlushTimer();
    }
    return { ok: true, paused: false, pendingCount };
  }

  function enqueueRing(memberName, entry) {
    const list = pendingRing.get(memberName) || [];
    if (
      entry &&
      Number.isSafeInteger(entry.seq) &&
      list.some(existing => existing?.seq === entry.seq && existing?.reason === entry.reason)
    ) {
      return;
    }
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

  function drainContiguousCatchUps(touched) {
    const st = readLiveState();
    const memberByName = new Map(st.members.map(m => [m.name, m]));
    while (processedSeqs.has(contiguousSeq + 1)) {
      contiguousSeq += 1;
      processedSeqs.delete(contiguousSeq);
      const names = deferredCatchUps.get(contiguousSeq);
      deferredCatchUps.delete(contiguousSeq);
      if (!names || names.size === 0) continue;
      for (const name of names) {
        const base = touched.get(name) || memberByName.get(name);
        if (!base || !isReachable(base, localNodeId)) continue;
        const draft = touched.get(name) || structuredClone(base);
        if (strictCatchUp(draft, contiguousSeq)) {
          touched.set(name, draft);
        }
      }
    }
  }

  function evaluateLocked(msg) {
    if (!msg || !Number.isSafeInteger(msg.seq) || msg.seq < 1) return;
    if (msg.seq <= contiguousSeq || processedSeqs.has(msg.seq)) return;
    processedSeqs.add(msg.seq);
    wakeStats.eventsProcessed += 1;

    const st = readLiveState();
    const visCtx = {
      messages: st.messages,
      channelRegistry: st.channelRegistry,
      members: st.members,
      activeReviewPairs: st.activeReviewPairs,
    };
    const touched = new Map();
    const catchUpNames = new Set();

    const reachableMembers = st.members.filter(m => isReachable(m, localNodeId));

    // Defer strictCatchUp until contiguousSeq drains so out-of-order arrivals never stall wait_since.
    for (const m of reachableMembers) {
      if (m.name === msg.agent || msg.kind === 'control') {
        catchUpNames.add(m.name);
        continue;
      }
      if (msg.kind === 'brief' && !isFirstBriefTarget(m.name, msg)) {
        catchUpNames.add(m.name);
      }
    }

    if (msg.kind !== 'control') {
      // Step 4 & 5: visibility catchUp + enqueue pendingRing (never flip wake_mode here!).
      for (const m of reachableMembers) {
        if (m.name === msg.agent) continue;
        if (!seesMessage(visCtx, m, msg)) {
          catchUpNames.add(m.name);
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
    }

    deferredCatchUps.set(msg.seq, catchUpNames);
    drainContiguousCatchUps(touched);

    if (touched.size > 0) {
      mutateState(draftState => applyTouched(draftState, touched));
    }

    if (hasDispatchablePending()) {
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
      : readLiveState().messages.filter(
          m => Number.isSafeInteger(m?.seq) && m.seq > contiguousSeq && !processedSeqs.has(m.seq)
        );
    const sorted = [...candidates].sort((a, b) => (a?.seq || 0) - (b?.seq || 0));
    for (const msg of sorted) {
      evaluateLocked(msg);
    }
  }

  async function dispatchMemberRing(memberName, popped) {
    try {
      const liveState = readLiveState();
      const liveMember = liveState.members.find(m => m.name === memberName);
      if (disposed || !isReachable(liveMember, localNodeId)) {
        onDiagnostic({ type: 'ring_aborted_unreachable', member: memberName });
        return;
      }
      wakeStats.ringsDelivered += 1;
      wakeStats.lastRingAt = new Date().toISOString();
      await ringFunc(memberName, popped);
    } catch (err) {
      onDiagnostic({
        type: 'ring_error',
        member: memberName,
        error: String(err?.message || err),
      });
    } finally {
      inFlightMembers.delete(memberName);
      if (hasDispatchablePending() && !disposed) {
        armFlushTimer();
      }
    }
  }

  async function flushNow() {
    if (disposed || dispatchPaused || flushing) return;
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    flushing = true;
    try {
      const entries = [...pendingRing.entries()];
      for (const [memberName, batch] of entries) {
        if (dispatchPaused) break;
        if (!pendingRing.has(memberName)) continue;
        if (inFlightMembers.has(memberName)) {
          onDiagnostic({ type: 'pending_deferred_inflight', member: memberName, count: batch.length });
          continue;
        }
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

        // Re-check reachability and in-flight status after potential async idleProbe.
        if (inFlightMembers.has(memberName)) continue;
        const postProbeState = readLiveState();
        const postProbeMember = postProbeState.members.find(m => m.name === memberName);
        if (!isReachable(postProbeMember, localNodeId)) {
          pendingRing.delete(memberName);
          onDiagnostic({ type: 'pending_dropped_unreachable', member: memberName });
          continue;
        }

        const popped = pendingRing.get(memberName);
        pendingRing.delete(memberName);
        // Synchronously track in-flight BEFORE releasing flushing = false.
        inFlightMembers.add(memberName);
        mutateState(draftState => {
          const target = draftState?.members?.find(m => m.name === memberName);
          if (target) {
            target.wake_mode = 'working';
          }
        });
        // Non-blocking dispatch: starts synchronously up to first await so ringFunc never stalls flushing.
        void dispatchMemberRing(memberName, popped);
      }
    } finally {
      flushing = false;
      if (hasDispatchablePending() && !disposed) {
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
    wakeStats.parksCompleted += 1;
    wakeStats.lastParkAt = new Date().toISOString();

    const updatedMember = { ...member, wake_mode: nextMode, wait_since: nextWaitSince };
    const unread = isReachable(updatedMember, localNodeId)
      ? findUnreadMatching(st, updatedMember)
      : [];
    let immediatelyQueued = false;
    if (unread.length > 0) {
      enqueueRing(memberName, {
        member: memberName,
        seq: unread[unread.length - 1].seq,
        reason: 'park_unread',
      });
      immediatelyQueued = true;
      // Avoid 25ms idleProbe busy-loop while current turn exits; finally drains pendingRing.
      if (!inFlightMembers.has(memberName)) {
        armFlushTimer();
      }
    }

    return {
      ok: true,
      data: {
        name: memberName,
        wake_mode: nextMode,
        wait_since: nextWaitSince,
        immediatelyQueued,
        unreadCount: unread.length,
      },
    };
  }

  function resetParkBlocked(memberName) {
    if (!parkBlockedCounts.has(memberName)) return;
    parkBlockedCounts.delete(memberName);
    return persistCounts();
  }

  function findUnreadMatching(st, member) {
    const visCtx = {
      messages: st.messages,
      channelRegistry: st.channelRegistry,
      members: st.members,
      activeReviewPairs: st.activeReviewPairs,
    };
    const cursor =
      member.wake_mode === 'working'
        ? (member.last_read_seq ?? 0)
        : (member.wait_since ?? 0);
    const byChannel =
      member.last_read_seq_by_channel && typeof member.last_read_seq_by_channel === 'object'
        ? member.last_read_seq_by_channel
        : null;
    return st.messages.filter(msg => {
      if (!msg || !Number.isSafeInteger(msg.seq)) return false;
      const ch = msg.channel || 'main';
      const channelWatermark = Number.isInteger(byChannel?.[ch]) ? byChannel[ch] : 0;
      if (msg.seq <= Math.max(cursor, channelWatermark)) return false;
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
      wakeStats.parkBlocks += 1;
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
        unread,
        blockedSeq: st.headSeq,
        blockCount: nextCount,
        prompt: `Unread message(s) awaiting attention (${seqList}). Call read_board before parking.`,
      };
    }

    // PARK_GUARD_CAP reached: reset counter, park cleanly at headSeq, drop pending rings, alert @coordinator.
    parkBlockedCounts.delete(memberName);
    wakeStats.parkGuardCaps += 1;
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
        if (!target.paused_for_quota) {
          target.stopped_reason = reason;
        }
        target.wake_mode = 'mentions';
      }
    });
    return { ok: true, data: { name: memberName, stopped_reason: reason } };
  }

  async function pauseOnQuota(memberName, anchor = {}) {
    pendingRing.delete(memberName);
    wakeStats.quotaPauses += 1;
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
    { forceDirect = false, clearQuota = false, trigger = 'manual', resumeSeq = null } = {}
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
        error: `Member "${memberName}" is quota-paused; resume requires explicit Retry, user_dm, or model_switch.`,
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
    let ringEntry = null;
    if (unread.length > 0) {
      ringEntry = {
        member: memberName,
        seq: unread[unread.length - 1].seq,
        reason: `wake:${trigger}`,
      };
    } else if (shouldResumeMidTurn) {
      ringEntry = {
        member: memberName,
        seq: resumeSeq,
        reason: `quota_resume:${trigger}`,
      };
    } else if (forceDirect) {
      ringEntry = {
        member: memberName,
        seq: st.headSeq,
        reason: `direct:${trigger}`,
      };
    }

    if (ringEntry) {
      enqueueRing(memberName, ringEntry);
      queued = true;
    }

    const deferredBusy = inFlightMembers.has(memberName);
    if (queued && !deferredBusy) {
      armFlushTimer();
    }

    return {
      ok: true,
      data: {
        name: memberName,
        trigger,
        queued,
        deferredBusy,
        unreadCount: unread.length,
        resumedMidTurn: unread.length === 0 && shouldResumeMidTurn,
      },
    };
  }

  function recordStallAlert() {
    wakeStats.stallAlerts += 1;
    return wakeStats.stallAlerts;
  }

  function getStats() {
    return { ...wakeStats };
  }

  function dispose() {
    disposed = true;
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    pendingRing.clear();
    deferredCatchUps.clear();
    processedSeqs.clear();
    inFlightMembers.clear();
  }

  return {
    hydrate,
    onEvent,
    park,
    checkStop,
    resetParkBlocked,
    pauseMember,
    pauseOnQuota,
    pauseDispatch,
    resumeDispatch,
    isDispatchPaused: () => dispatchPaused,
    wakeMember,
    dropPendingRing,
    flushNow,
    recordStallAlert,
    getStats,
    isInFlight: memberName => inFlightMembers.has(memberName),
    getPendingCount: memberName => (pendingRing.get(memberName) || []).length,
    getParkBlockedCount: memberName => parkBlockedCounts.get(memberName) || 0,
    getContiguousSeq: () => contiguousSeq,
    getLastSeq: () => {
      let max = contiguousSeq;
      for (const s of processedSeqs) if (s > max) max = s;
      return max;
    },
    dispose,
  };
}
