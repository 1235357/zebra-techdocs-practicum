// 1:1 4-Tab Swarm Workspace UI (Overview | Board | Members | Graph).
// Sunlit Paper 2.0 / Midnight Ink 2.0, zero innerHTML, zero inline style="",
// zero ASCII arrows in UI strings, zero dev hostnames, full ARIA & MockDOM safety.

import {
  channelsAt,
  createSwarmStore,
  exportSwarmBundle,
  importSwarmBundle,
  parseMentions,
  seesMessage,
} from './swarm-board.mjs';
import {
  RECORDED_SWARM_AVAILABLE,
  cloneRecordedSwarmBundle,
} from './swarm-recorded-run.mjs';
import { sanitizeVisibleDisplayText } from '../universe-model.mjs';
import { createUiIconSvg, makeSvgEl } from '../studio-art.mjs';

export { RECORDED_SWARM_AVAILABLE, cloneRecordedSwarmBundle };

const SWARM_SUBTABS = Object.freeze(['overview', 'board', 'members', 'graph']);
const DEFAULT_CHANNELS = Object.freeze(['main', 'intake', 'docs', 'cases', 'patterns', 'review']);
const LONG_POST_CHARS = 420;
const LONG_POST_LINES = 6;
const REPLAY_INTERVAL_MS = 900;

const AVATAR_PALETTES = Object.freeze([
  Object.freeze({ bg: '#1e2433', fg: '#f4c44e', accent: '#ffffff', alt: '#e26f3e' }),
  Object.freeze({ bg: '#1f362d', fg: '#78d8b5', accent: '#f3f7f5', alt: '#d9a441' }),
  Object.freeze({ bg: '#2f211c', fg: '#f29d79', accent: '#fff4ee', alt: '#6fb4ff' }),
  Object.freeze({ bg: '#1a2747', fg: '#9ec0ff', accent: '#eef3ff', alt: '#e8b954' }),
  Object.freeze({ bg: '#2c2516', fg: '#ecc96e', accent: '#fdfbf2', alt: '#6fc7ae' }),
  Object.freeze({ bg: '#262030', fg: '#c8b0ff', accent: '#f6f2ff', alt: '#f09467' }),
]);

const SWARM_ENUM_DISPLAY = Object.freeze([
  [/\bQUOTA_EXHAUSTED\b/gi, 'Paused: Rate Limit'],
  [/\bPARK_GUARD_CAP\b/gi, 'Paused: Unread Limit'],
  [/\bRECOVERED_AFTER_RELOAD\b/gi, 'Paused After Reload'],
  [/\bUSER_PAUSED\b/gi, 'Paused'],
  [/\bUNRESOLVED_EVIDENCE_GAP\b/gi, 'Needs Device Info'],
  [/\bcopy-pasted-return-mismatch\b/gi, 'mismatched return description'],
]);

export function formatSwarmDisplayText(text, { raw = false } = {}) {
  const s = String(text ?? '');
  if (!s) return '';
  if (raw) return s;
  let out = sanitizeVisibleDisplayText(s);
  for (const [re, rep] of SWARM_ENUM_DISPLAY) {
    out = out.replace(re, rep);
  }
  return out;
}

function isSwarmCompleted(snapshot) {
  const status = String(snapshot?.anchor?.status || snapshot?.status || '').toUpperCase();
  return status === 'COMPLETED';
}

function safeGoalTitle(rawTitle, rawGoal) {
  const title = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  const goal = String(rawGoal || '').replace(/\s+/g, ' ').trim();
  if (!title) return 'Swarm Verification Run';
  if (goal && goal.length > title.length && goal.startsWith(title) && /[A-Za-z0-9_]/.test(goal[title.length])) {
    const lastSpace = title.lastIndexOf(' ');
    if (lastSpace >= Math.floor(title.length * 0.4)) {
      return title.slice(0, lastSpace).replace(/[,;:\-–—/\s]+$/g, '').trim();
    }
  }
  return title;
}

function deriveMemberState(member, snapshot = null) {
  if (!member || typeof member !== 'object') return 'waiting';
  if (member.phase === 'KILLED') return 'killed';
  if (member.stopped_reason || member.paused_for_quota) return 'stopped';
  if (isSwarmCompleted(snapshot)) {
    const isCoord = member.role === 'coordinator' || member.name === 'coordinator';
    return isCoord ? 'completed' : 'waiting';
  }
  if (member.wake_mode === 'mentions' || member.wake_mode === 'anything') return 'waiting';
  return 'working';
}

function formatMemberStatusLabel(member, { raw = false, snapshot = null } = {}) {
  const st = deriveMemberState(member, snapshot);
  if (raw) {
    if (st === 'killed') return 'KILLED';
    if (st === 'stopped') return String(member?.stopped_reason || (member?.paused_for_quota ? 'QUOTA_EXHAUSTED' : 'STOPPED'));
    return st;
  }
  if (st === 'killed') return 'Retired';
  if (st === 'completed') return 'Completed';
  if (st === 'working') return 'Working';
  if (st === 'waiting') return 'Standing by';
  const reason = String(member?.stopped_reason || (member?.paused_for_quota ? 'QUOTA_EXHAUSTED' : ''));
  if (reason === 'QUOTA_EXHAUSTED') return 'Paused: Rate Limit';
  if (reason === 'PARK_GUARD_CAP') return 'Paused: Unread Limit';
  if (reason === 'RECOVERED_AFTER_RELOAD') return 'Paused After Reload';
  if (reason === 'ERROR') return 'Stopped With Error';
  return 'Paused';
}

function formatMemberStatusTone(member, snapshot = null) {
  const st = deriveMemberState(member, snapshot);
  if (st === 'working') return 'info';
  if (st === 'waiting' || st === 'completed') return 'ok';
  if (st === 'stopped') return 'warn';
  return 'neutral';
}

function formatWorkspaceLabel(mode, { raw = false } = {}) {
  const m = String(mode || 'inherit');
  if (raw) return m;
  if (m === 'share') return 'Shared Workspace';
  if (m === 'branch') return 'Isolated Copy';
  return 'Read-Only View';
}

function formatKindLabel(kind, { raw = false } = {}) {
  const k = String(kind || 'post');
  if (raw) return k;
  if (k === 'brief') return 'Brief';
  if (k === 'control') return 'Channel Update';
  return '';
}

function hashName(name) {
  const s = String(name || 'worker');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function createPixelAvatarSvg(name, size = 24, doc = globalThis.document) {
  const key = String(name || 'all');
  const pal = AVATAR_PALETTES[hashName(key) % AVATAR_PALETTES.length];
  const svg = makeSvgEl(
    'svg',
    {
      class: 'swarm-avatar-svg',
      width: String(size),
      height: String(size),
      viewBox: '0 0 12 12',
      'aria-hidden': 'true',
    },
    null,
    doc
  );
  svg.appendChild(makeSvgEl('rect', { x: '0', y: '0', width: '12', height: '12', rx: '2', fill: pal.bg }, null, doc));
  if (key === 'all') {
    svg.appendChild(makeSvgEl('rect', { x: '2', y: '2', width: '3', height: '3', fill: pal.fg }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '7', y: '2', width: '3', height: '3', fill: pal.accent }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '2', y: '7', width: '3', height: '3', fill: pal.alt }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '7', y: '7', width: '3', height: '3', fill: pal.fg }, null, doc));
    return svg;
  }
  const seed = hashName(key);
  const bodyColor = key === 'coordinator' ? '#f4c44e' : pal.fg;
  for (let row = 2; row < 10; row += 1) {
    for (let col = 2; col < 6; col += 1) {
      const bit = ((seed >> ((row * 3 + col * 5) % 24)) & 1) === 1;
      const center = row >= 4 && row <= 8 && col >= 3;
      if (center || bit) {
        const fill = row === 5 && col === 4 ? pal.accent : (row === 3 ? pal.alt : bodyColor);
        svg.appendChild(makeSvgEl('rect', { x: String(col), y: String(row), width: '1', height: '1', fill }, null, doc));
        svg.appendChild(makeSvgEl('rect', { x: String(11 - col), y: String(row), width: '1', height: '1', fill }, null, doc));
      }
    }
  }
  svg.appendChild(makeSvgEl('rect', { x: '4', y: '5', width: '1', height: '1', fill: pal.bg }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '7', y: '5', width: '1', height: '1', fill: pal.bg }, null, doc));
  return svg;
}

function clearChildren(el) {
  if (!el) return;
  while (el.firstChild) el.removeChild(el.firstChild);
}

function makeEl(tag, className = '', text = null, doc = globalThis.document) {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text !== null) el.textContent = String(text);
  return el;
}

function toggleClass(el, cls, force) {
  if (!el) return;
  if (el.classList?.toggle) {
    el.classList.toggle(cls, force);
    return;
  }
  const parts = new Set(String(el.className || '').split(/\s+/).filter(Boolean));
  if (force) parts.add(cls);
  else parts.delete(cls);
  el.className = [...parts].join(' ');
}

function hasClass(el, cls) {
  if (!el) return false;
  if (el.classList?.contains) return el.classList.contains(cls);
  return String(el.className || '').split(/\s+/).includes(cls);
}

function normalizeMembersList(snapshot) {
  const raw = snapshot?.members;
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (raw && Array.isArray(raw.members)) return raw.members.filter(Boolean);
  if (raw && typeof raw === 'object') return Object.values(raw).filter((m) => m && typeof m === 'object' && m.name);
  return [];
}

function normalizeMessagesList(snapshot) {
  const raw = snapshot?.messages;
  if (!Array.isArray(raw)) return [];
  return [...raw]
    .filter((m) => m && Number.isSafeInteger(Number(m.seq)) && Number(m.seq) >= 1)
    .sort((a, b) => Number(a.seq) - Number(b.seq));
}

function getHeadSeq(snapshot, messages = null) {
  const list = messages || normalizeMessagesList(snapshot);
  const maxMsgSeq = list.length ? Number(list[list.length - 1].seq) : 0;
  const anchorHead = Number(snapshot?.anchor?.head_seq ?? snapshot?.head_seq ?? 0) || 0;
  return Math.max(maxMsgSeq, anchorHead);
}

function normalizeChannelRegistry(snapshot, messages) {
  const map = Object.create(null);
  const stored = snapshot?.meta?.channelRegistry;
  if (stored && typeof stored === 'object') {
    for (const [k, v] of Object.entries(stored)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      map[k] = v && typeof v === 'object' ? { ...v } : { name: k, archived: false };
    }
  }
  for (const ch of DEFAULT_CHANNELS) {
    if (!map[ch]) map[ch] = { name: ch, archived: false };
  }
  for (const m of messages || []) {
    const ch = String(m?.channel || '').trim();
    if (ch && !map[ch]) map[ch] = { name: ch, archived: false };
  }
  return map;
}

function collectChannelNames(snapshot, messages) {
  const seen = new Set(DEFAULT_CHANNELS);
  const reg = snapshot?.meta?.channelRegistry;
  if (reg && typeof reg === 'object') {
    for (const k of Object.keys(reg)) {
      if (k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') seen.add(k);
    }
  }
  for (const m of messages || []) {
    if (m?.channel) seen.add(String(m.channel));
  }
  return [...seen];
}

function isWatchdogMember(member) {
  return member?.role === 'monitor';
}

function safeParseMentions(text) {
  try {
    const res = parseMentions(String(text ?? ''));
    if (res && typeof res === 'object') return res;
  } catch {
    // Fallback ignores malformed channel mentions without crashing UI render.
  }
  return { ok: false, memberMentions: [], channelMentions: [], mentionsAll: false };
}

function safeSeesMessage(ctx, member, msg) {
  try {
    return Boolean(seesMessage(ctx, member, msg));
  } catch {
    return !msg?.channel || msg.channel === 'main' || msg.agent === member?.name;
  }
}

function safeChannelsAt(member, messages, atSeq) {
  try {
    const res = channelsAt(member, messages, atSeq);
    if (Array.isArray(res)) return res;
  } catch {
    // Fallback below.
  }
  return member?.role === 'coordinator' || member?.role === 'monitor'
    ? ['*']
    : (Array.isArray(member?.channels) ? member.channels : ['main']);
}

function buildOverviewModel(snapshot, messages, members, showWatchdog) {
  const plan = snapshot?.plan && typeof snapshot.plan === 'object' ? snapshot.plan : {};
  const visibleMembers = members.filter((m) => showWatchdog || !isWatchdogMember(m));
  const rawTasks = Array.isArray(plan.tasks) ? plan.tasks : [];

  const tasks = rawTasks.length
    ? rawTasks.map((t, idx) => ({
        id: String(t.id || `task-${idx + 1}`),
        title: String(t.title || t.id || `Task ${idx + 1}`),
        summary: String(t.summary || t.detail || ''),
        owner: String(t.owner || t.assignee || ''),
        thread: String(t.thread || t.group || 'Main work'),
        status: String(t.status || 'pending').toLowerCase(),
        seq: Number(t.seq || t.resultSeq || 0) || 0,
      }))
    : messages
        .filter((m) => m.kind === 'brief')
        .map((m, idx) => {
          const target = m.brief_targets?.[0] || safeParseMentions(m.text).memberMentions[0] || m.agent;
          const mem = members.find((x) => x.name === target);
          const st = mem ? deriveMemberState(mem, snapshot) : 'waiting';
          return {
            id: `brief-${m.seq}`,
            title: String(m.text || `Assignment ${idx + 1}`).split('\n')[0].replace(/^@\S+\s*/, '').slice(0, 72),
            summary: '',
            owner: String(target || ''),
            thread: m.channel ? `#${m.channel}` : 'Assignments',
            status: st === 'working' ? 'running' : st === 'killed' ? 'done' : st === 'stopped' ? 'stopped' : 'done',
            seq: Number(m.seq),
          };
        });

  let doneCount = 0;
  let runningCount = 0;
  let stoppedCount = 0;
  for (const t of tasks) {
    if (t.status === 'done' || t.status === 'completed' || t.status === 'passed') doneCount += 1;
    else if (t.status === 'running' || t.status === 'working' || t.status === 'in_progress') runningCount += 1;
    else if (t.status === 'stopped' || t.status === 'failed' || t.status === 'blocked' || t.status === 'unresolved') stoppedCount += 1;
  }

  const runningTasks = tasks.filter((t) => t.status === 'running' || t.status === 'working' || t.status === 'in_progress');
  const activeWorkers = visibleMembers.filter((m) => m.role !== 'coordinator' && deriveMemberState(m, snapshot) === 'working');
  const liveRunningRows = runningTasks.length
    ? runningTasks.map((t) => ({
        title: t.title,
        subtitle: t.summary || (t.owner ? `Assigned to @${t.owner}` : 'Active task'),
        owner: t.owner || 'coordinator',
        seq: t.seq,
      }))
    : activeWorkers.map((m) => ({
        title: m.current_task || `Active work by @${m.name}`,
        subtitle: m.model ? `Model: ${m.model}` : 'In progress',
        owner: m.name,
        seq: Number(m.last_post_seq) || 0,
      }));

  const threadMap = new Map();
  const taskThreadById = new Map();
  const explicitThreads = Array.isArray(plan.threads) ? plan.threads : [];
  for (const th of explicitThreads) {
    const id = String(th.id || th.title || th.label || 'thread');
    threadMap.set(id, {
      id,
      title: String(th.title || th.label || id),
      summary: String(th.summary || ''),
      now: String(th.now || th.statusText || ''),
      tasks: [],
    });
    if (Array.isArray(th.taskIds)) {
      for (const tid of th.taskIds) taskThreadById.set(String(tid), id);
    }
  }
  for (const t of tasks) {
    const key = taskThreadById.get(t.id) || t.thread || 'Other';
    if (!threadMap.has(key)) {
      threadMap.set(key, {
        id: key,
        title: key,
        summary: '',
        now: '',
        tasks: [],
      });
    }
    threadMap.get(key).tasks.push(t);
  }

  const threads = [...threadMap.values()]
    .filter((th) => th.tasks.length > 0)
    .map((th) => {
      const total = th.tasks.length;
      const done = th.tasks.filter((t) => t.status === 'done' || t.status === 'completed' || t.status === 'passed').length;
      const running = th.tasks.filter((t) => t.status === 'running' || t.status === 'working' || t.status === 'in_progress').length;
      const stopped = th.tasks.filter((t) => t.status === 'stopped' || t.status === 'failed' || t.status === 'blocked' || t.status === 'unresolved').length;
      const phase = running > 0 ? 'Moving' : stopped > 0 && done < total ? `${stopped} stopped` : done === total && total > 0 ? 'Done' : 'Open';
      const activeTask = th.tasks.find((t) => t.status === 'running' || t.status === 'working' || t.status === 'in_progress');
      return {
        ...th,
        total,
        done,
        running,
        stopped,
        open: running > 0 || (done + stopped < total),
        phase,
        now: th.now || activeTask?.title || '',
      };
    });

  const openThreadsCount = threads.filter((t) => t.open).length;
  const rawGoal = String(plan.goal || snapshot?.goal || 'Coordinate verification steps across specialist agents on a shared board.');
  return {
    goalTitle: safeGoalTitle(plan.goalTitle || snapshot?.title || 'Swarm Verification Run', rawGoal),
    goalSubtitle: rawGoal,
    totalTasks: tasks.length,
    doneCount,
    runningCount: Math.max(runningCount, liveRunningRows.length),
    stoppedCount,
    liveRunningRows,
    threads,
    openThreadsCount,
    visibleMembers,
  };
}

export function computeMentionGraphEdges(messages, members, upToSeq, snapshot = null) {
  const sorted = Array.isArray(messages)
    ? [...messages]
        .filter((m) => m && Number.isSafeInteger(Number(m.seq)) && Number(m.seq) >= 1)
        .sort((a, b) => Number(a.seq) - Number(b.seq))
    : [];
  const headSeq = sorted.length ? Number(sorted[sorted.length - 1].seq) : 0;
  const effSeq = headSeq === 0
    ? 0
    : (Number.isFinite(Number(upToSeq)) && Number(upToSeq) > 0
      ? Math.min(headSeq, Math.max(1, Math.floor(Number(upToSeq))))
      : headSeq);
  const activeMessages = effSeq === 0 ? [] : sorted.filter((m) => Number(m.seq) <= effSeq);
  const activePost = activeMessages.length ? activeMessages[activeMessages.length - 1] : null;

  const rosterList = Array.isArray(members)
    ? members.filter(Boolean)
    : (members && Array.isArray(members.members) ? members.members.filter(Boolean) : []);
  const nodeMap = new Map();
  for (const m of rosterList) {
    if (!m?.name) continue;
    nodeMap.set(m.name, {
      name: m.name,
      role: m.role || (m.name === 'coordinator' ? 'coordinator' : 'worker'),
      state: deriveMemberState(m, snapshot),
      model: String(m.applied_model || m.desired_model || m.model || ''),
      postCount: 0,
      incomingMentions: 0,
      outgoingMentions: 0,
      isCoordinator: m.role === 'coordinator' || m.name === 'coordinator',
      isWatchdog: m.role === 'monitor',
      x: 0,
      y: 0,
    });
  }
  const ensureNode = (name) => {
    if (!nodeMap.has(name)) {
      nodeMap.set(name, {
        name,
        role: name === 'user' ? 'user' : (name === 'coordinator' ? 'coordinator' : 'worker'),
        state: 'waiting',
        model: '',
        postCount: 0,
        incomingMentions: 0,
        outgoingMentions: 0,
        isCoordinator: name === 'coordinator',
        isWatchdog: false,
        x: 0,
        y: 0,
      });
    }
    return nodeMap.get(name);
  };

  const edgeMap = new Map();
  const addEdge = (from, to, seq, channel, isMentionAll) => {
    if (!from || !to || from === to) return;
    const key = `${from}\u0000${to}\u0000${isMentionAll ? 'all' : 'direct'}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, {
        from,
        to,
        weight: 0,
        lastSeq: seq,
        channel: channel || 'main',
        isMentionAll: Boolean(isMentionAll),
      });
    }
    const edge = edgeMap.get(key);
    edge.weight += 1;
    edge.lastSeq = Math.max(edge.lastSeq, seq);
    edge.channel = channel || edge.channel;
    ensureNode(from).outgoingMentions += 1;
    ensureNode(to).incomingMentions += 1;
  };

  for (const msg of activeMessages) {
    const sender = String(msg.agent || 'coordinator');
    ensureNode(sender).postCount += 1;
    if (msg.kind === 'control') continue;
    const parsed = safeParseMentions(msg.text);
    const matchedTargets = new Set();
    for (const rawTarget of parsed.memberMentions || []) {
      if (nodeMap.has(rawTarget)) {
        matchedTargets.add(rawTarget);
      } else {
        for (const cand of nodeMap.keys()) {
          if (cand.startsWith(`${rawTarget}-`)) matchedTargets.add(cand);
        }
      }
    }
    for (const target of matchedTargets) {
      addEdge(sender, target, Number(msg.seq), msg.channel, false);
    }
    if (parsed.mentionsAll) {
      for (const target of nodeMap.keys()) {
        if (target !== sender && target !== 'user' && !matchedTargets.has(target)) {
          addEdge(sender, target, Number(msg.seq), msg.channel, true);
        }
      }
    }
  }

  const nodes = [...nodeMap.values()].sort((a, b) => {
    if (a.isCoordinator !== b.isCoordinator) return a.isCoordinator ? -1 : 1;
    if (a.name === 'user' || b.name === 'user') return a.name === 'user' ? -1 : 1;
    if (a.isWatchdog !== b.isWatchdog) return a.isWatchdog ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  // Deterministic radial layout scaled dynamically so 96x40 boxes never overlap at 16+ members
  const coordNode = nodes.find((n) => n.isCoordinator);
  const others = nodes.filter((n) => n !== coordNode);
  const outerCount = Math.max(1, others.length);
  const rx = outerCount <= 8 ? 225 : Math.max(360, Math.round((outerCount * 108) / (2 * Math.PI) * 1.45));
  const ry = outerCount <= 8 ? 112 : Math.max(190, Math.round((outerCount * 54) / (2 * Math.PI) * 1.45));
  const viewWidth = Math.max(680, Math.round((rx + 72) * 2));
  const viewHeight = Math.max(340, Math.round((ry + 48) * 2));
  const cx = Math.round(viewWidth / 2);
  const cy = Math.round(viewHeight / 2);
  if (coordNode) {
    coordNode.x = cx;
    coordNode.y = cy;
  }
  others.forEach((n, idx) => {
    const angle = (-Math.PI / 2) + ((2 * Math.PI * idx) / outerCount);
    n.x = Math.round(cx + Math.cos(angle) * rx);
    n.y = Math.round(cy + Math.sin(angle) * ry);
  });

  const edges = [...edgeMap.values()].sort((a, b) => b.weight - a.weight || b.lastSeq - a.lastSeq);
  return { nodes, edges, activePost, viewBox: { width: viewWidth, height: viewHeight } };
}

function appendTokenizedMessageBody(container, text, { raw = false, onMentionClick = null, doc = globalThis.document }) {
  const src = String(text ?? '');
  // Split fenced code blocks first so URLs/code inside fences stay completely verbatim.
  const fenceRe = /(```[\s\S]*?```|~~~[\s\S]*?~~~)/g;
  const segments = src.split(fenceRe);

  const appendInlineSegment = (parent, seg) => {
    const inlineRe = /(`[^`]+`|https?:\/\/[^\s<>()"']+|@#[a-z][a-z0-9-]*|@[a-z0-9][a-z0-9_-]*)/gi;
    let lastIdx = 0;
    let match;
    while ((match = inlineRe.exec(seg)) !== null) {
      if (match.index > lastIdx) {
        const plainChunk = seg.slice(lastIdx, match.index);
        if (raw) {
          const rawSpan = makeEl('span', '', plainChunk, doc);
          rawSpan.setAttribute('data-raw-evidence', 'true');
          parent.appendChild(rawSpan);
        } else {
          parent.appendChild(doc.createTextNode(plainChunk));
        }
      }
      const token = match[0];
      if (token.startsWith('`') && token.endsWith('`')) {
        const codeEl = makeEl('code', 'swarm-inline-code', token.slice(1, -1), doc);
        codeEl.setAttribute('data-raw-evidence', 'true');
        parent.appendChild(codeEl);
      } else if (/^https?:\/\//i.test(token)) {
        let safeUrl = null;
        try {
          const parsed = new URL(token);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') safeUrl = parsed.href;
        } catch {
          safeUrl = null;
        }
        if (safeUrl) {
          const a = makeEl('a', 'swarm-raw-link', token, doc);
          a.href = safeUrl;
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          a.setAttribute('data-raw-evidence', 'true');
          parent.appendChild(a);
        } else {
          const rawSpan = makeEl('span', '', token, doc);
          rawSpan.setAttribute('data-raw-evidence', 'true');
          parent.appendChild(rawSpan);
        }
      } else if (token.startsWith('@')) {
        const btn = makeEl('button', 'swarm-mention-chip', token, doc);
        btn.type = 'button';
        btn.setAttribute('data-raw-evidence', 'true');
        if (typeof onMentionClick === 'function') {
          btn.addEventListener('click', () => onMentionClick(token));
        }
        parent.appendChild(btn);
      }
      lastIdx = inlineRe.lastIndex;
    }
    if (lastIdx < seg.length) {
      const tail = seg.slice(lastIdx);
      if (raw) {
        const rawSpan = makeEl('span', '', tail, doc);
        rawSpan.setAttribute('data-raw-evidence', 'true');
        parent.appendChild(rawSpan);
      } else {
        parent.appendChild(doc.createTextNode(tail));
      }
    }
  };

  for (const seg of segments) {
    if (!seg) continue;
    if ((seg.startsWith('```') && seg.endsWith('```')) || (seg.startsWith('~~~') && seg.endsWith('~~~'))) {
      const pre = makeEl('pre', 'swarm-code-block', seg, doc);
      pre.setAttribute('data-raw-evidence', 'true');
      container.appendChild(pre);
    } else {
      appendInlineSegment(container, seg);
    }
  }
}

export function createSwarmUiController({
  rootEl,
  store = null,
  runtime = null,
  onJumpToReports = null,
  onStartNewAudit = null,
  onLoadRecordedPreview = null,
  onSnapshotChange = null,
  onEscapeHandled = null,
  providerPresets = null,
  getAvailableModels = null,
  isViewActive = () => true,
  lifecycleSignal = null,
  doc = globalThis.document,
} = {}) {
  const uiState = {
    snapshot: null,
    readOnly: false,
    activeTab: 'overview',
    showWatchdog: true,
    raw: false,
    follow: true,
    channelFilter: 'all',
    memberFilter: 'all',
    viewingAs: '__all__',
    searchQuery: '',
    expandedPosts: new Set(),
    expandedThreads: new Set(),
    highlightedSeq: 0,
    focusedMember: null,
    selectedGraphNode: null,
    confirmKillMember: null,
    pendingModelChoice: new Map(),
    composerChannel: 'main',
    composerDraft: '',
    replaySeq: 0,
    replayLive: true,
    replayPlaying: false,
    shortcutsOpen: false,
    overlay: null, // { type: 'transcript' | 'dm', memberName, turns: [], loading: false, dmDraft: '', feedback: '' }
    feedbackText: '',
    feedbackTone: 'neutral',
  };

  let activeStore = store;
  let replayTimer = null;
  let keydownBound = false;
  let disposed = false;
  const abortCtrl = new AbortController();

  const stopReplayTimer = () => {
    if (replayTimer) {
      clearInterval(replayTimer);
      replayTimer = null;
    }
    uiState.replayPlaying = false;
  };

  const setFeedback = (text, tone = 'neutral') => {
    uiState.feedbackText = String(text || '');
    uiState.feedbackTone = tone;
    render();
  };

  const getCurrentMessages = () => normalizeMessagesList(uiState.snapshot);
  const getCurrentMembers = () => normalizeMembersList(uiState.snapshot);
  const getEffReadOnly = () => Boolean(uiState.readOnly || uiState.snapshot?.readOnly || uiState.snapshot?.read_only);

  const getVisibleBoardMessages = (messages, members, channelRegistry) => {
    const watchdogNames = new Set(members.filter(isWatchdogMember).map((m) => m.name));
    const viewerMember = uiState.viewingAs !== '__all__'
      ? members.find((m) => m.name === uiState.viewingAs) || null
      : null;
    const q = uiState.searchQuery.trim().toLowerCase();
    const ctx = { messages, channelRegistry };
    return messages.filter((m) => {
      if (!uiState.showWatchdog && watchdogNames.has(m.agent)) return false;
      if (viewerMember && !safeSeesMessage(ctx, viewerMember, m)) return false;
      if (uiState.channelFilter !== 'all') {
        const ch = m.channel || 'main';
        if (ch !== uiState.channelFilter) return false;
      }
      if (uiState.memberFilter !== 'all' && m.agent !== uiState.memberFilter) return false;
      if (q) {
        const hay = `#${m.seq} ${m.agent || ''} ${m.channel || 'main'} ${m.text || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  };

  const collectModelOptions = (member) => {
    const seen = new Set();
    const options = [];
    const addOpt = (model, label, presetId = '', baseUrl = '') => {
      const m = String(model || '').trim();
      if (!m) return;
      const key = `${presetId}\u0000${m}`;
      if (seen.has(key)) return;
      seen.add(key);
      options.push({ key, model: m, label: label || m, presetId, baseUrl });
    };
    const currentModel = member?.applied_model || member?.desired_model || member?.model || '';
    if (currentModel) {
      addOpt(currentModel, currentModel, member?.provider_preset || '', member?.base_url || '');
    }
    const dynamicModels = typeof getAvailableModels === 'function' ? (getAvailableModels() || []) : [];
    for (const item of dynamicModels) {
      if (typeof item === 'string') addOpt(item, item);
      else if (item?.model) addOpt(item.model, item.label || item.model, item.presetId || '', item.baseUrl || '');
    }
    if (providerPresets && typeof providerPresets === 'object') {
      for (const preset of Object.values(providerPresets)) {
        if (!preset?.defaultModel) continue;
        addOpt(
          preset.defaultModel,
          `${preset.defaultModel} (${formatSwarmDisplayText(preset.label || preset.id || 'Preset', { raw: false }).split('(')[0].trim()})`,
          preset.id || '',
          preset.baseUrl || ''
        );
      }
    }
    return options;
  };

  const handleExportBundle = () => {
    if (!uiState.snapshot) return;
    const bundle = exportSwarmBundle(uiState.snapshot);
    const json = JSON.stringify(bundle, null, 2);
    const fileName = `zebra-swarm-${String(uiState.snapshot?.anchor?.swarm_id || 'bundle').slice(0, 16)}.json`;
    try {
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = makeEl('a', '', null, doc);
      a.href = url;
      a.download = fileName;
      doc.body?.appendChild?.(a);
      a.click?.();
      a.remove?.();
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }, 1000);
      setFeedback('Exported 4-file Swarm bundle.', 'ok');
    } catch {
      setFeedback('Prepared Swarm bundle export.', 'ok');
    }
    return bundle;
  };

  const handleImportBundleFile = async (file) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const files = parsed?.files && typeof parsed.files === 'object' ? parsed.files : parsed;
      const res = await importSwarmBundle(files, { store: activeStore });
      if (!res?.ok) {
        setFeedback(`Import rejected: ${formatSwarmDisplayText(res?.error || res?.errorCode || 'Invalid bundle', { raw: uiState.raw })}`, 'danger');
        return;
      }
      if (activeStore?.getSnapshot && res.data?.swarmId) {
        const loaded = await activeStore.getSnapshot(res.data.swarmId);
        if (loaded) {
          uiState.snapshot = loaded;
          uiState.readOnly = true;
          uiState.viewingAs = '__all__';
          uiState.replayLive = true;
          uiState.replaySeq = getHeadSeq(loaded);
          stopReplayTimer();
          onSnapshotChange?.(loaded);
        }
      }
      const note = res.data?.skippedCorruptLines > 0
        ? `Imported read-only Swarm bundle (${res.data.skippedCorruptLines} damaged line(s) skipped).`
        : 'Imported read-only Swarm bundle.';
      setFeedback(note, 'ok');
    } catch (err) {
      setFeedback(`Import failed: ${formatSwarmDisplayText(err?.message || 'Could not parse JSON', { raw: uiState.raw })}`, 'danger');
    }
  };

  const triggerPreviewRecorded = () => {
    if (!RECORDED_SWARM_AVAILABLE) {
      setFeedback('No recorded live Swarm run is bundled yet.', 'neutral');
      return;
    }
    if (typeof onLoadRecordedPreview === 'function') {
      onLoadRecordedPreview();
      return;
    }
    const bundle = cloneRecordedSwarmBundle();
    if (!bundle) {
      setFeedback('Recorded Swarm bundle is unavailable.', 'neutral');
      return;
    }
    const files = bundle.files || bundle;
    const recordedSwarmId = (() => {
      try {
        const rawSwarm = files?.['swarm.json'];
        const parsed = typeof rawSwarm === 'string' ? JSON.parse(rawSwarm) : rawSwarm;
        return typeof parsed?.swarm_id === 'string' && parsed.swarm_id ? parsed.swarm_id : null;
      } catch {
        return null;
      }
    })();

    const applyLoadedPreview = (loaded) => {
      uiState.snapshot = loaded;
      uiState.readOnly = true;
      uiState.viewingAs = '__all__';
      uiState.replayLive = true;
      uiState.replaySeq = getHeadSeq(loaded);
      stopReplayTimer();
      onSnapshotChange?.(loaded);
      setFeedback('Loaded recorded Swarm preview (read-only).', 'ok');
    };

    const loadPreviewAsync = async () => {
      if (activeStore?.getSnapshot && recordedSwarmId) {
        const existing = await activeStore.getSnapshot(recordedSwarmId);
        if (existing) {
          applyLoadedPreview(existing);
          return existing;
        }
      }
      const targetStore = activeStore || createSwarmStore({ backend: 'memory' });
      const res = await importSwarmBundle(files, { store: targetStore });
      if (res?.ok && targetStore?.getSnapshot && res.data?.swarmId) {
        const loaded = await targetStore.getSnapshot(res.data.swarmId);
        if (loaded) {
          applyLoadedPreview(loaded);
          return loaded;
        }
      }
      if (res?.errorCode === 'SWARM_ID_COLLISION' && targetStore?.getSnapshot && recordedSwarmId) {
        const existing = await targetStore.getSnapshot(recordedSwarmId);
        if (existing) {
          applyLoadedPreview(existing);
          return existing;
        }
      }
      setFeedback(res?.error || 'Could not open recorded Swarm preview.', 'danger');
      return null;
    };

    return loadPreviewAsync();
  };

  const jumpToBoardSeq = (seq) => {
    const n = Number(seq) || 0;
    uiState.activeTab = 'board';
    if (n > 0) {
      uiState.highlightedSeq = n;
      uiState.channelFilter = 'all';
      uiState.memberFilter = 'all';
    }
    render();
    if (n > 0) {
      const target = rootEl?.querySelector?.(`#swarm-msg-${n}`);
      target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }
  };

  const focusMemberInTab = (memberName) => {
    uiState.focusedMember = memberName || null;
    uiState.activeTab = 'members';
    render();
    if (memberName) {
      const card = rootEl?.querySelector?.(`[data-member="${String(memberName).replace(/["\\]/g, '\\$&')}"]`);
      card?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const openTranscriptDrawer = async (memberName) => {
    if (!memberName) return;
    uiState.overlay = { type: 'transcript', memberName, turns: [], loading: Boolean(activeStore?.getTranscript), feedback: '' };
    render();
    const swarmId = uiState.snapshot?.anchor?.swarm_id;
    if (activeStore?.getTranscript && swarmId) {
      try {
        const turns = await activeStore.getTranscript(swarmId, memberName);
        if (uiState.overlay?.type === 'transcript' && uiState.overlay.memberName === memberName) {
          uiState.overlay.turns = Array.isArray(turns) ? turns : [];
          uiState.overlay.loading = false;
          render();
        }
      } catch (err) {
        if (uiState.overlay?.type === 'transcript' && uiState.overlay.memberName === memberName) {
          uiState.overlay.loading = false;
          uiState.overlay.feedback = `Could not load transcript: ${err?.message || 'Unknown error'}`;
          render();
        }
      }
    } else if (uiState.overlay?.type === 'transcript') {
      uiState.overlay.loading = false;
      render();
    }
  };

  const openDmModal = (memberName) => {
    if (!memberName || getEffReadOnly()) return;
    uiState.overlay = { type: 'dm', memberName, dmDraft: '', feedback: '' };
    render();
    rootEl?.querySelector?.('#swarm-dm-textarea')?.focus?.();
  };

  const closeActiveOverlay = () => {
    if (uiState.overlay) {
      uiState.overlay = null;
      render();
      return true;
    }
    if (uiState.shortcutsOpen) {
      uiState.shortcutsOpen = false;
      render();
      return true;
    }
    return false;
  };

  const setReplaySeq = (nextSeq) => {
    const headSeq = getHeadSeq(uiState.snapshot);
    if (headSeq === 0) {
      uiState.replaySeq = 0;
      uiState.replayLive = true;
      stopReplayTimer();
      render();
      return;
    }
    const clamped = Math.max(1, Math.min(headSeq, Math.floor(Number(nextSeq) || 1)));
    uiState.replaySeq = clamped;
    uiState.replayLive = clamped >= headSeq;
    if (uiState.replayLive) stopReplayTimer();
    render();
  };

  const setReplayLive = (live) => {
    const headSeq = getHeadSeq(uiState.snapshot);
    uiState.replayLive = Boolean(live);
    if (uiState.replayLive) {
      stopReplayTimer();
      uiState.replaySeq = headSeq;
    } else if (uiState.replaySeq < 1 && headSeq > 0) {
      uiState.replaySeq = 1;
    }
    render();
  };

  const toggleReplayPlay = () => {
    const headSeq = getHeadSeq(uiState.snapshot);
    if (headSeq === 0) return;
    if (uiState.replayPlaying) {
      stopReplayTimer();
      render();
      return;
    }
    if (uiState.replayLive || uiState.replaySeq >= headSeq || uiState.replaySeq < 1) {
      uiState.replaySeq = 1;
      uiState.replayLive = false;
    }
    uiState.replayPlaying = true;
    replayTimer = setInterval(() => {
      if (disposed) {
        stopReplayTimer();
        return;
      }
      const curHead = getHeadSeq(uiState.snapshot);
      if (curHead === 0 || uiState.replaySeq >= curHead) {
        stopReplayTimer();
        uiState.replayLive = true;
        uiState.replaySeq = curHead;
        render();
        return;
      }
      uiState.replaySeq += 1;
      render();
    }, REPLAY_INTERVAL_MS);
    render();
  };

  const buildProgressRingSvg = (done, total) => {
    const pct = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
    const isAllDone = total > 0 && done >= total;
    const r = 9;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - pct);
    const svg = makeSvgEl(
      'svg',
      { class: `swarm-progress-ring-svg${isAllDone ? ' is-complete' : ''}`, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      null,
      doc
    );
    if (isAllDone) {
      svg.appendChild(
        makeSvgEl(
          'circle',
          { cx: '12', cy: '12', r: '10', fill: 'var(--status-ok)', stroke: 'var(--status-ok)', 'stroke-width': '1.5' },
          null,
          doc
        )
      );
      svg.appendChild(
        makeSvgEl(
          'path',
          {
            d: 'M7.5 12.2l3 3 6-6.4',
            fill: 'none',
            stroke: 'var(--paper)',
            'stroke-width': '2.3',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          },
          null,
          doc
        )
      );
      return svg;
    }
    svg.appendChild(makeSvgEl('circle', { cx: '12', cy: '12', r: String(r), fill: 'none', stroke: 'var(--line-strong)', 'stroke-width': '2.4' }, null, doc));
    if (pct > 0) {
      svg.appendChild(
        makeSvgEl(
          'circle',
          {
            cx: '12',
            cy: '12',
            r: String(r),
            fill: 'none',
            stroke: 'var(--status-ok)',
            'stroke-width': '2.4',
            'stroke-linecap': 'round',
            'stroke-dasharray': circ.toFixed(2),
            'stroke-dashoffset': offset.toFixed(2),
            transform: 'rotate(-90 12 12)',
          },
          null,
          doc
        )
      );
    }
    return svg;
  };

  const buildSegmentedBarSvg = (done, running, stopped, total) => {
    const w = 64;
    const svg = makeSvgEl(
      'svg',
      { class: 'swarm-seg-bar-svg', viewBox: `0 0 ${w} 6`, 'aria-hidden': 'true' },
      null,
      doc
    );
    svg.appendChild(makeSvgEl('rect', { x: '0', y: '0', width: String(w), height: '6', rx: '3', fill: 'var(--line)' }, null, doc));
    if (total <= 0) return svg;
    let cursor = 0;
    const pushSeg = (count, fill) => {
      if (count <= 0) return;
      const segW = Math.max(2, (count / total) * w);
      svg.appendChild(makeSvgEl('rect', { x: cursor.toFixed(1), y: '0', width: Math.min(segW, w - cursor).toFixed(1), height: '6', rx: '2', fill }, null, doc));
      cursor += segW;
    };
    pushSeg(done, 'var(--status-ok)');
    pushSeg(running, 'var(--brand)');
    pushSeg(stopped, 'var(--status-warn)');
    return svg;
  };

  const renderOverviewPanel = (panel, messages, members) => {
    clearChildren(panel);
    if (!uiState.snapshot || (messages.length === 0 && members.length === 0)) {
      const empty = makeEl('div', 'swarm-empty-state', null, doc);
      empty.appendChild(makeEl('span', 'swarm-goal-eyebrow', 'GOAL', doc));
      empty.appendChild(makeEl('h3', 'swarm-goal-title', 'Ready for multi-agent verification', doc));
      empty.appendChild(
        makeEl(
          'p',
          'swarm-goal-sub',
          'Launch a live Swarm run from Ask & Audit, import a 4-file bundle, or preview a recorded run once available.',
          doc
        )
      );
      const actions = makeEl('div', 'btn-row', null, doc);
      const startBtn = makeEl('button', 'btn-primary btn-sm', 'Start Live Swarm Audit', doc);
      startBtn.type = 'button';
      startBtn.addEventListener('click', () => onStartNewAudit?.());
      actions.appendChild(startBtn);
      empty.appendChild(actions);
      panel.appendChild(empty);
      return;
    }

    const model = buildOverviewModel(uiState.snapshot, messages, members, uiState.showWatchdog);

    // 1. GOAL Card
    const goalCard = makeEl('section', 'swarm-card', null, doc);
    goalCard.setAttribute('aria-label', 'Swarm Goal');
    goalCard.appendChild(makeEl('span', 'swarm-goal-eyebrow', 'GOAL', doc));
    goalCard.appendChild(makeEl('h3', 'swarm-goal-title', formatSwarmDisplayText(model.goalTitle, { raw: uiState.raw }), doc));
    goalCard.appendChild(makeEl('p', 'swarm-goal-sub', formatSwarmDisplayText(model.goalSubtitle, { raw: uiState.raw }), doc));
    panel.appendChild(goalCard);

    // 2. Running <count> live card
    const runCard = makeEl('section', 'swarm-card', null, doc);
    runCard.setAttribute('aria-label', 'Running Tasks');
    const runHead = makeEl('div', 'swarm-running-head', null, doc);
    const runDotCls = (!getEffReadOnly() && model.liveRunningRows.length > 0) ? 'is-ok' : 'is-idle';
    runHead.appendChild(makeEl('span', `swarm-status-dot ${runDotCls}`, null, doc));
    runHead.appendChild(makeEl('span', '', 'Running', doc));
    runHead.appendChild(makeEl('span', 'swarm-count-num', String(model.liveRunningRows.length), doc));
    runCard.appendChild(runHead);

    if (model.liveRunningRows.length === 0) {
      runCard.appendChild(makeEl('p', 'swarm-goal-sub', 'No tasks actively running right now.', doc));
    } else {
      for (const row of model.liveRunningRows) {
        const rowEl = makeEl('div', 'swarm-running-row', null, doc);
        const left = makeEl('div', 'swarm-running-row-left', null, doc);
        left.appendChild(makeEl('span', 'swarm-spinner-ring', null, doc));
        const copy = makeEl('div', 'swarm-running-copy', null, doc);
        copy.appendChild(makeEl('span', 'swarm-running-title', formatSwarmDisplayText(row.title, { raw: uiState.raw }), doc));
        if (row.subtitle) {
          copy.appendChild(makeEl('span', 'swarm-running-sub', formatSwarmDisplayText(row.subtitle, { raw: uiState.raw }), doc));
        }
        left.appendChild(copy);
        rowEl.appendChild(left);

        const pill = makeEl('button', 'swarm-worker-pill', null, doc);
        pill.type = 'button';
        pill.appendChild(createPixelAvatarSvg(row.owner, 16, doc));
        pill.appendChild(makeEl('span', '', row.owner, doc));
        pill.addEventListener('click', () => focusMemberInTab(row.owner));
        rowEl.appendChild(pill);
        runCard.appendChild(rowEl);
      }
    }
    panel.appendChild(runCard);

    // 3. Progress Ring Bar (X of Y tasks done · S stopped)
    const progBar = makeEl('div', 'swarm-progress-bar', null, doc);
    const progLeft = makeEl('div', 'swarm-progress-left', null, doc);
    progLeft.appendChild(buildProgressRingSvg(model.doneCount, model.totalTasks));
    const progText = makeEl('span', '', null, doc);
    progText.appendChild(makeEl('span', 'swarm-progress-strong', `${model.doneCount} of ${model.totalTasks}`, doc));
    progText.appendChild(doc.createTextNode(' tasks done'));
    if (model.stoppedCount > 0) {
      progText.appendChild(doc.createTextNode(` · ${model.stoppedCount} stopped`));
    }
    progLeft.appendChild(progText);
    progBar.appendChild(progLeft);

    const threadsBtn = makeEl(
      'button',
      'swarm-progress-threads-btn',
      model.openThreadsCount === 1
        ? '1 thread open'
        : (model.openThreadsCount > 1 ? `${model.openThreadsCount} threads open` : 'All threads closed'),
      doc
    );
    threadsBtn.type = 'button';
    threadsBtn.addEventListener('click', () => {
      if (model.openThreadsCount > 0) {
        for (const th of model.threads) {
          if (th.open) uiState.expandedThreads.add(th.id);
        }
        render();
      }
    });
    progBar.appendChild(threadsBtn);
    panel.appendChild(progBar);

    // 4. Threads Section
    panel.appendChild(makeEl('h3', 'swarm-section-heading', 'Threads', doc));
    const threadsList = makeEl('div', 'swarm-threads-list', null, doc);
    if (!model.threads.length) {
      threadsList.appendChild(makeEl('p', 'swarm-goal-sub', 'No work threads yet.', doc));
    } else {
      for (const th of model.threads) {
        const card = makeEl('div', 'swarm-thread-card', null, doc);
        const isOpen = uiState.expandedThreads.has(th.id);
        const headBtn = makeEl('button', 'swarm-thread-header', null, doc);
        headBtn.type = 'button';
        headBtn.setAttribute('aria-expanded', String(isOpen));
        headBtn.addEventListener('click', () => {
          if (uiState.expandedThreads.has(th.id)) uiState.expandedThreads.delete(th.id);
          else uiState.expandedThreads.add(th.id);
          render();
        });

        const main = makeEl('div', 'swarm-thread-main', null, doc);
        const titleRow = makeEl('div', 'swarm-thread-title-row', null, doc);
        const dotCls = th.running > 0 ? 'is-running' : (th.stopped > 0 && th.done < th.total ? 'is-warn' : 'is-ok');
        titleRow.appendChild(makeEl('span', `swarm-status-dot ${dotCls}`, null, doc));
        titleRow.appendChild(makeEl('span', 'swarm-thread-title', formatSwarmDisplayText(th.title, { raw: uiState.raw }), doc));
        titleRow.appendChild(makeEl('span', 'swarm-thread-phase', th.phase, doc));
        main.appendChild(titleRow);
        if (th.summary) {
          main.appendChild(makeEl('span', 'swarm-thread-summary', formatSwarmDisplayText(th.summary, { raw: uiState.raw }), doc));
        }
        if (th.now) {
          const nowLine = makeEl('span', 'swarm-thread-now', null, doc);
          nowLine.appendChild(makeEl('span', 'swarm-thread-now-label', 'Now', doc));
          nowLine.appendChild(doc.createTextNode(formatSwarmDisplayText(th.now, { raw: uiState.raw })));
          main.appendChild(nowLine);
        }
        headBtn.appendChild(main);

        const prog = makeEl('div', 'swarm-thread-progress', null, doc);
        prog.appendChild(buildSegmentedBarSvg(th.done, th.running, th.stopped, th.total));
        prog.appendChild(makeEl('span', 'swarm-thread-fraction', `${th.done}/${th.total}`, doc));
        prog.appendChild(makeEl('span', 'swarm-thread-chevron', '›', doc));
        headBtn.appendChild(prog);
        card.appendChild(headBtn);

        if (isOpen) {
          const body = makeEl('div', 'swarm-thread-tasks', null, doc);
          for (const task of th.tasks) {
            const row = makeEl('div', 'swarm-task-row', null, doc);
            const left = makeEl('div', 'swarm-task-left', null, doc);
            const tDot = task.status === 'running' || task.status === 'working'
              ? 'is-running'
              : (task.status === 'stopped' || task.status === 'failed' || task.status === 'unresolved' ? 'is-warn' : 'is-ok');
            left.appendChild(makeEl('span', `swarm-status-dot ${tDot}`, null, doc));
            left.appendChild(makeEl('span', 'swarm-task-title', formatSwarmDisplayText(task.title, { raw: uiState.raw }), doc));
            row.appendChild(left);
            const meta = makeEl('div', 'swarm-task-meta', null, doc);
            if (task.owner) {
              const ownerBtn = makeEl('button', 'swarm-worker-pill', null, doc);
              ownerBtn.type = 'button';
              ownerBtn.appendChild(createPixelAvatarSvg(task.owner, 14, doc));
              ownerBtn.appendChild(makeEl('span', '', `@${task.owner}`, doc));
              ownerBtn.addEventListener('click', () => focusMemberInTab(task.owner));
              meta.appendChild(ownerBtn);
            }
            if (task.seq > 0) {
              const seqBtn = makeEl('button', 'swarm-seq-btn', `#${task.seq}`, doc);
              seqBtn.type = 'button';
              seqBtn.addEventListener('click', () => jumpToBoardSeq(task.seq));
              meta.appendChild(seqBtn);
            }
            row.appendChild(meta);
            body.appendChild(row);
          }
          card.appendChild(body);
        }
        threadsList.appendChild(card);
      }
    }
    panel.appendChild(threadsList);

    // 5. The team Section
    panel.appendChild(makeEl('h3', 'swarm-section-heading', 'The team', doc));
    const coord = members.find((m) => m.role === 'coordinator' || m.name === 'coordinator') || {
      name: 'coordinator',
      role: 'coordinator',
      model: uiState.snapshot?.anchor?.coordinator_model || '',
      brief_summary: 'Coordinates assignments, merges verified results, and writes the final summary.',
    };
    const coordCard = makeEl('button', 'swarm-team-coord-card', null, doc);
    coordCard.type = 'button';
    coordCard.appendChild(createPixelAvatarSvg('coordinator', 44, doc));
    const coordCopy = makeEl('div', 'swarm-team-coord-copy', null, doc);
    coordCopy.appendChild(makeEl('span', 'swarm-team-coord-name', 'Coordinator', doc));
    coordCopy.appendChild(
      makeEl(
        'span',
        'swarm-team-coord-desc',
        formatSwarmDisplayText(
          coord.brief_summary || coord.summary || (
            isSwarmCompleted(uiState.snapshot)
              ? 'Completed · Coordinated assignments and merged verified findings.'
              : (coord.model
                ? `Running ${coord.model} · Coordinates assignments and merges verified findings.`
                : 'Coordinates assignments, merges verified results, and closes the run.')
          ),
          { raw: uiState.raw }
        ),
        doc
      )
    );
    coordCard.appendChild(coordCopy);
    coordCard.addEventListener('click', () => focusMemberInTab(coord.name));
    panel.appendChild(coordCard);

    const strip = makeEl('div', 'swarm-team-strip', null, doc);
    const allTile = makeEl('button', 'swarm-avatar-tile-btn is-active', null, doc);
    allTile.type = 'button';
    allTile.setAttribute('aria-label', 'Show all messages on Board');
    const allFrame = makeEl('span', 'swarm-avatar-frame', null, doc);
    allFrame.appendChild(createPixelAvatarSvg('all', 34, doc));
    allTile.appendChild(allFrame);
    allTile.appendChild(makeEl('span', 'swarm-avatar-caption', 'All', doc));
    allTile.addEventListener('click', () => {
      uiState.memberFilter = 'all';
      uiState.channelFilter = 'all';
      uiState.activeTab = 'board';
      render();
    });
    strip.appendChild(allTile);

    for (const m of model.visibleMembers.filter((x) => x.name !== coord.name)) {
      const tile = makeEl('button', 'swarm-avatar-tile-btn', null, doc);
      tile.type = 'button';
      tile.setAttribute('aria-label', `Inspect @${m.name} (${formatMemberStatusLabel(m, { raw: false, snapshot: uiState.snapshot })})`);
      const frame = makeEl('span', 'swarm-avatar-frame', null, doc);
      frame.appendChild(createPixelAvatarSvg(m.name, 34, doc));
      const dot = makeEl('span', `swarm-avatar-corner-dot is-${deriveMemberState(m, uiState.snapshot)}`, null, doc);
      frame.appendChild(dot);
      tile.appendChild(frame);
      tile.appendChild(makeEl('span', 'swarm-avatar-caption', `@${m.name}`, doc));
      tile.addEventListener('click', () => focusMemberInTab(m.name));
      strip.appendChild(tile);
    }
    panel.appendChild(strip);
  };

  const renderBoardPanel = (panel, messages, members, channelRegistry) => {
    clearChildren(panel);
    const toolbar = makeEl('div', 'swarm-board-toolbar', null, doc);

    // Search + Viewer + Member filter + Toggles
    const row1 = makeEl('div', 'swarm-filter-row', null, doc);
    const searchWrap = makeEl('div', 'swarm-search-wrap', null, doc);
    const searchInput = makeEl('input', 'swarm-search-input', null, doc);
    searchInput.id = 'swarm-board-search';
    searchInput.type = 'search';
    searchInput.setAttribute('aria-label', 'Search message board');
    searchInput.placeholder = 'Search posts, #seq, @member…';
    searchInput.value = uiState.searchQuery;
    searchInput.addEventListener('input', () => {
      uiState.searchQuery = String(searchInput.value || '');
      render();
      const ref = rootEl?.querySelector?.('#swarm-board-search');
      ref?.focus?.();
    });
    searchWrap.appendChild(searchInput);
    if (uiState.searchQuery) {
      const clearBtn = makeEl('button', 'btn-sm', 'Clear', doc);
      clearBtn.type = 'button';
      clearBtn.addEventListener('click', () => {
        uiState.searchQuery = '';
        render();
      });
      searchWrap.appendChild(clearBtn);
    }
    row1.appendChild(searchWrap);

    const filterPair = makeEl('div', 'swarm-filter-selects', null, doc);
    const memberSel = makeEl('select', 'swarm-select', null, doc);
    memberSel.id = 'swarm-board-member-filter';
    memberSel.setAttribute('aria-label', 'Filter by member');
    const allMemOpt = makeEl('option', '', 'All members', doc);
    allMemOpt.value = 'all';
    memberSel.appendChild(allMemOpt);
    const senderSet = new Set(['user', ...members.map((m) => m.name), ...messages.map((m) => m.agent).filter(Boolean)]);
    for (const sName of [...senderSet].sort()) {
      const opt = makeEl('option', '', sName === 'user' ? 'You' : `@${sName}`, doc);
      opt.value = sName;
      memberSel.appendChild(opt);
    }
    memberSel.value = uiState.memberFilter;
    memberSel.addEventListener('change', () => {
      uiState.memberFilter = memberSel.value || 'all';
      render();
    });
    filterPair.appendChild(memberSel);

    const viewerSel = makeEl('select', 'swarm-select', null, doc);
    viewerSel.id = 'swarm-board-viewer';
    viewerSel.setAttribute('aria-label', 'Viewing as');
    const auditOpt = makeEl('option', '', 'Viewing as: All', doc);
    auditOpt.value = '__all__';
    viewerSel.appendChild(auditOpt);
    for (const m of members) {
      const opt = makeEl('option', '', `Viewing as: @${m.name}`, doc);
      opt.value = m.name;
      viewerSel.appendChild(opt);
    }
    viewerSel.value = uiState.viewingAs;
    viewerSel.addEventListener('change', () => {
      uiState.viewingAs = viewerSel.value || '__all__';
      render();
    });
    filterPair.appendChild(viewerSel);
    row1.appendChild(filterPair);

    const watchdogBtn = makeEl('button', 'swarm-toggle-btn', 'Show watchdog', doc);
    watchdogBtn.id = 'swarm-toggle-watchdog';
    watchdogBtn.type = 'button';
    watchdogBtn.setAttribute('aria-pressed', String(uiState.showWatchdog));
    watchdogBtn.addEventListener('click', () => {
      uiState.showWatchdog = !uiState.showWatchdog;
      render();
    });
    row1.appendChild(watchdogBtn);

    const rawBtn = makeEl('button', 'swarm-toggle-btn', 'Raw', doc);
    rawBtn.id = 'swarm-toggle-raw';
    rawBtn.type = 'button';
    rawBtn.setAttribute('aria-pressed', String(uiState.raw));
    rawBtn.addEventListener('click', () => {
      uiState.raw = !uiState.raw;
      render();
    });
    row1.appendChild(rawBtn);

    const followBtn = makeEl('button', 'swarm-toggle-btn', 'Follow', doc);
    followBtn.id = 'swarm-toggle-follow';
    followBtn.type = 'button';
    followBtn.setAttribute('aria-pressed', String(uiState.follow));
    followBtn.addEventListener('click', () => {
      uiState.follow = !uiState.follow;
      render();
    });
    row1.appendChild(followBtn);

    toolbar.appendChild(row1);

    // Channel tabs row
    const chRow = makeEl('div', 'swarm-channel-tabs', null, doc);
    chRow.setAttribute('role', 'group');
    chRow.setAttribute('aria-label', 'Filter by channel');
    const allChBtn = makeEl('button', 'swarm-channel-chip', 'All', doc);
    allChBtn.type = 'button';
    allChBtn.setAttribute('aria-pressed', String(uiState.channelFilter === 'all'));
    allChBtn.addEventListener('click', () => {
      uiState.channelFilter = 'all';
      render();
    });
    chRow.appendChild(allChBtn);

    const channelCounts = new Map();
    for (const m of messages) {
      const ch = String(m?.channel || 'main');
      channelCounts.set(ch, (channelCounts.get(ch) || 0) + 1);
    }
    for (const ch of collectChannelNames(uiState.snapshot, messages)) {
      if (ch !== 'main' && (channelCounts.get(ch) || 0) < 1 && uiState.channelFilter !== ch) continue;
      const chip = makeEl('button', 'swarm-channel-chip', `#${ch}`, doc);
      chip.type = 'button';
      chip.setAttribute('data-channel', ch);
      chip.setAttribute('aria-pressed', String(uiState.channelFilter === ch));
      chip.addEventListener('click', () => {
        uiState.channelFilter = ch;
        render();
      });
      chRow.appendChild(chip);
    }
    toolbar.appendChild(chRow);
    panel.appendChild(toolbar);

    // Feed
    const feed = makeEl('div', 'swarm-board-feed', null, doc);
    feed.id = 'swarm-board-feed';
    feed.setAttribute('role', 'log');
    feed.setAttribute('aria-live', 'polite');
    feed.setAttribute('aria-label', 'Swarm message board');

    const visibleMessages = getVisibleBoardMessages(messages, members, channelRegistry);
    const headSeq = getHeadSeq(uiState.snapshot, messages);

    const readOnly = getEffReadOnly();
    const isCompleted = isSwarmCompleted(uiState.snapshot);
    // Compute exact unread separator position (hidden on completed read-only Viewing as: All, or when caught up)
    let unreadAfterSeq = null;
    if (visibleMessages.length > 0 && headSeq > 0 && !(readOnly && isCompleted && uiState.viewingAs === '__all__')) {
      const viewerObj = uiState.viewingAs !== '__all__'
        ? members.find((m) => m.name === uiState.viewingAs)
        : (members.find((m) => m.role === 'coordinator' || m.name === 'coordinator') || null);
      if (viewerObj && Number.isFinite(Number(viewerObj.last_read_seq))) {
        const cursor = Number(viewerObj.last_read_seq);
        if (cursor < headSeq && visibleMessages.some((m) => Number(m.seq) > cursor)) {
          unreadAfterSeq = cursor;
        }
      }
    }

    if (visibleMessages.length === 0) {
      feed.appendChild(makeEl('p', 'swarm-goal-sub', 'No messages match the current filters.', doc));
    } else {
      let insertedUnread = false;
      for (const msg of visibleMessages) {
        if (!insertedUnread && unreadAfterSeq !== null && Number(msg.seq) > unreadAfterSeq) {
          const divider = makeEl('div', 'swarm-unread-divider', 'New', doc);
          divider.setAttribute('role', 'separator');
          divider.setAttribute('aria-label', 'New unread messages');
          divider.setAttribute('data-unread-after', String(unreadAfterSeq));
          feed.appendChild(divider);
          insertedUnread = true;
        }

        const seqNum = Number(msg.seq);
        const kind = String(msg.kind || 'post');
        const isHighlighted = uiState.highlightedSeq === seqNum;
        const post = makeEl(
          'article',
          `swarm-post${kind === 'brief' ? ' is-brief' : ''}${kind === 'control' ? ' is-control' : ''}${isHighlighted ? ' is-highlighted' : ''}`,
          null,
          doc
        );
        post.id = `swarm-msg-${seqNum}`;
        post.setAttribute('data-seq', String(seqNum));

        const head = makeEl('div', 'swarm-post-head', null, doc);
        const senderGroup = makeEl('div', 'swarm-post-sender-group', null, doc);
        senderGroup.appendChild(createPixelAvatarSvg(msg.agent || 'coordinator', 18, doc));
        senderGroup.appendChild(
          makeEl('span', 'swarm-post-agent', msg.agent === 'user' ? 'You' : `@${msg.agent || 'coordinator'}`, doc)
        );
        const chTag = makeEl('span', 'pill', `#${msg.channel || 'main'}`, doc);
        senderGroup.appendChild(chTag);
        const kindLabel = formatKindLabel(kind, { raw: uiState.raw });
        if (kindLabel) {
          senderGroup.appendChild(makeEl('span', 'pill pill-info', kindLabel, doc));
        }
        const senderMember = members.find((m) => m.name === msg.agent);
        if (senderMember && isWatchdogMember(senderMember)) {
          senderGroup.appendChild(makeEl('span', 'pill pill-warn', uiState.raw ? 'monitor' : 'Watchdog', doc));
        }
        head.appendChild(senderGroup);

        const rightMeta = makeEl('div', 'swarm-post-sender-group', null, doc);
        const seqBtn = makeEl('button', 'swarm-seq-btn', `#${seqNum}`, doc);
        seqBtn.type = 'button';
        seqBtn.setAttribute('aria-label', `Jump to post number ${seqNum}`);
        seqBtn.addEventListener('click', () => jumpToBoardSeq(seqNum));
        rightMeta.appendChild(seqBtn);
        if (msg.time) {
          rightMeta.appendChild(makeEl('span', 'swarm-post-time', String(msg.time), doc));
        }
        head.appendChild(rightMeta);
        post.appendChild(head);

        const rawText = String(msg.text || '');
        const isLong = rawText.length > LONG_POST_CHARS || rawText.split('\n').length > LONG_POST_LINES;
        const isExpanded = uiState.expandedPosts.has(seqNum);
        const displayBody = isLong && !isExpanded ? `${rawText.slice(0, LONG_POST_CHARS)}…` : rawText;

        const bodyEl = makeEl('div', 'swarm-post-body', null, doc);
        bodyEl.setAttribute('data-raw-evidence', 'true');
        appendTokenizedMessageBody(bodyEl, displayBody, {
          raw: uiState.raw,
          doc,
          onMentionClick: (tok) => {
            if (tok.startsWith('@#')) {
              uiState.channelFilter = tok.slice(2).toLowerCase();
            } else {
              const who = tok.slice(1).toLowerCase();
              if (who !== 'all') uiState.memberFilter = who;
              else uiState.memberFilter = 'all';
            }
            render();
          },
        });
        post.appendChild(bodyEl);

        if (isLong) {
          const expBtn = makeEl('button', 'btn-sm btn-ghost', isExpanded ? 'Show less' : 'Show full post', doc);
          expBtn.type = 'button';
          expBtn.setAttribute('aria-expanded', String(isExpanded));
          expBtn.addEventListener('click', () => {
            if (uiState.expandedPosts.has(seqNum)) uiState.expandedPosts.delete(seqNum);
            else uiState.expandedPosts.add(seqNum);
            render();
          });
          post.appendChild(expBtn);
        }

        feed.appendChild(post);
      }
    }
    panel.appendChild(feed);

    if (uiState.follow && typeof feed.scrollHeight === 'number') {
      feed.scrollTop = feed.scrollHeight;
    }

    // Steering Composer
    const composer = makeEl('form', 'swarm-composer', null, doc);
    composer.id = 'swarm-composer-form';
    const compRow = makeEl('div', 'swarm-composer-row', null, doc);
    const chSel = makeEl('select', 'swarm-select', null, doc);
    chSel.id = 'swarm-composer-channel';
    chSel.setAttribute('aria-label', 'Target channel');
    chSel.disabled = readOnly;
    for (const ch of collectChannelNames(uiState.snapshot, messages)) {
      const opt = makeEl('option', '', `#${ch}`, doc);
      opt.value = ch;
      chSel.appendChild(opt);
    }
    chSel.value = uiState.composerChannel;
    chSel.addEventListener('change', () => {
      uiState.composerChannel = chSel.value || 'main';
    });
    compRow.appendChild(chSel);

    for (const addr of ['@coordinator', '@all']) {
      const chip = makeEl('button', 'btn-sm', addr, doc);
      chip.type = 'button';
      chip.disabled = readOnly;
      chip.addEventListener('click', () => {
        if (!uiState.composerDraft.startsWith(addr)) {
          uiState.composerDraft = `${addr} ${uiState.composerDraft}`.trimStart();
          const ta = rootEl?.querySelector?.('#swarm-composer-input');
          if (ta) {
            ta.value = uiState.composerDraft;
            ta.focus?.();
          }
        }
      });
      compRow.appendChild(chip);
    }
    composer.appendChild(compRow);

    const ta = makeEl('textarea', 'swarm-composer-textarea', null, doc);
    ta.id = 'swarm-composer-input';
    ta.rows = 2;
    ta.disabled = readOnly;
    ta.placeholder = readOnly
      ? 'Read-only preview or imported bundle — steering is disabled.'
      : 'Steer the swarm (e.g. @coordinator prioritize DataWedge 14.0)…';
    ta.value = uiState.composerDraft;
    ta.addEventListener('input', () => {
      uiState.composerDraft = String(ta.value || '');
    });
    composer.appendChild(ta);

    const sendRow = makeEl('div', 'swarm-composer-row', null, doc);
    const sendBtn = makeEl('button', 'btn-primary btn-sm', 'Send Message', doc);
    sendBtn.id = 'swarm-composer-send';
    sendBtn.type = 'submit';
    sendBtn.disabled = readOnly || !uiState.snapshot;
    sendRow.appendChild(sendBtn);
    if (readOnly) {
      sendRow.appendChild(makeEl('span', 'swarm-readonly-note', 'Read-only mode — messaging disabled.', doc));
    }
    composer.appendChild(sendRow);

    composer.addEventListener('submit', async (ev) => {
      ev.preventDefault?.();
      if (readOnly) return;
      const text = uiState.composerDraft.trim();
      const swarmId = uiState.snapshot?.anchor?.swarm_id;
      if (!text || !swarmId) return;
      try {
        if (runtime?.sendUserMessage) {
          const res = await runtime.sendUserMessage({ swarmId, text, channel: uiState.composerChannel });
          if (res && res.ok === false) {
            setFeedback(res.error || 'Could not send message.', 'danger');
            return;
          }
        } else if (activeStore?.appendMessage) {
          const res = await activeStore.appendMessage(swarmId, {
            agent: 'user',
            text,
            channel: uiState.composerChannel,
            kind: 'post',
          });
          if (res && res.ok === false) {
            setFeedback(res.error || 'Could not send message.', 'danger');
            return;
          }
        }
        uiState.composerDraft = '';
        if (activeStore?.getSnapshot) {
          const refreshed = await activeStore.getSnapshot(swarmId);
          if (refreshed) {
            uiState.snapshot = refreshed;
            onSnapshotChange?.(refreshed);
          }
        }
        setFeedback('Posted message to board.', 'ok');
      } catch (err) {
        setFeedback(`Send failed: ${err?.message || 'Unknown error'}`, 'danger');
      }
    });

    panel.appendChild(composer);
  };

  const renderMemberCard = (member, messages, readOnly) => {
    const st = deriveMemberState(member, uiState.snapshot);
    const isCoord = member.role === 'coordinator' || member.name === 'coordinator';
    const isFocused = uiState.focusedMember === member.name;
    const card = makeEl('article', `swarm-member-card${isFocused ? ' is-focused' : ''}`, null, doc);
    card.setAttribute('data-member', member.name);

    const top = makeEl('div', 'swarm-member-top', null, doc);
    const ident = makeEl('div', 'swarm-member-identity', null, doc);
    ident.appendChild(createPixelAvatarSvg(member.name, 34, doc));
    const metaCol = makeEl('div', 'swarm-member-meta-col', null, doc);
    const nameRow = makeEl('div', 'swarm-member-name-row', null, doc);
    nameRow.appendChild(makeEl('span', 'swarm-member-name', isCoord ? 'Coordinator' : `@${member.name}`, doc));
    const tone = formatMemberStatusTone(member, uiState.snapshot);
    nameRow.appendChild(makeEl('span', `pill${tone === 'ok' ? ' pill-ok' : tone === 'warn' ? ' pill-warn' : tone === 'info' ? ' pill-info' : ''}`, formatMemberStatusLabel(member, { raw: uiState.raw, snapshot: uiState.snapshot }), doc));
    if (isWatchdogMember(member)) {
      nameRow.appendChild(makeEl('span', 'pill', uiState.raw ? 'monitor' : 'Watchdog', doc));
    }
    metaCol.appendChild(nameRow);

    const stats = makeEl('div', 'swarm-member-stats', null, doc);
    stats.appendChild(makeEl('span', '', formatWorkspaceLabel(member.workspace_mode, { raw: uiState.raw }), doc));
    const readSeq = Number(member.last_read_seq) || 0;
    const postSeq = Number(member.last_post_seq) || 0;
    stats.appendChild(makeEl('span', 'mono-val', `Read #${readSeq} · Posted #${postSeq}`, doc));
    const chs = safeChannelsAt(member, messages, getHeadSeq(uiState.snapshot, messages));
    stats.appendChild(makeEl('span', 'mono-val', chs.includes('*') ? 'All channels' : chs.map((c) => `#${c}`).join(' '), doc));
    metaCol.appendChild(stats);
    ident.appendChild(metaCol);
    top.appendChild(ident);
    card.appendChild(top);

    // Model badge + inline Switch Model (hide redundant disabled selector/button on read-only or retired cards)
    const modelRow = makeEl('div', 'swarm-model-row', null, doc);
    const curModel = String(member.applied_model || member.desired_model || member.model || 'Unknown model');
    modelRow.appendChild(makeEl('span', 'pill', curModel, doc));

    if (!readOnly && st !== 'killed') {
      const switchBlocked = st === 'working';
      const sel = makeEl('select', 'swarm-select', null, doc);
      sel.setAttribute('aria-label', `Switch model for ${member.name}`);
      sel.disabled = switchBlocked;
      const modelOpts = collectModelOptions(member);
      for (const optInfo of modelOpts) {
        const opt = makeEl('option', '', optInfo.label, doc);
        opt.value = optInfo.key;
        sel.appendChild(opt);
      }
      const chosenKey = uiState.pendingModelChoice.get(member.name) || modelOpts[0]?.key || '';
      sel.value = chosenKey;
      sel.addEventListener('change', () => {
        uiState.pendingModelChoice.set(member.name, sel.value);
      });
      modelRow.appendChild(sel);

      const applyModelBtn = makeEl('button', 'btn-sm', 'Switch Model', doc);
      applyModelBtn.type = 'button';
      applyModelBtn.disabled = switchBlocked;
      if (st === 'working') applyModelBtn.setAttribute('title', 'Wait for this member to finish its current turn before switching models.');
      applyModelBtn.addEventListener('click', async () => {
        const swarmId = uiState.snapshot?.anchor?.swarm_id;
        const picked = modelOpts.find((o) => o.key === (uiState.pendingModelChoice.get(member.name) || sel.value)) || modelOpts[0];
        if (!picked || !swarmId) return;
        try {
          if (runtime?.switchMemberModel) {
            const res = await runtime.switchMemberModel({
              swarmId,
              name: member.name,
              model: picked.model,
              providerPreset: picked.presetId || undefined,
              baseUrl: picked.baseUrl || undefined,
            });
            if (res && res.ok === false) {
              setFeedback(res.error || 'Could not switch model.', 'danger');
              return;
            }
            if (activeStore?.getSnapshot) {
              const refreshed = await activeStore.getSnapshot(swarmId);
              if (refreshed) uiState.snapshot = refreshed;
            }
            setFeedback(`Switched @${member.name} to ${picked.model} (conversation kept).`, 'ok');
          }
        } catch (err) {
          setFeedback(`Switch failed: ${err?.message || 'Unknown error'}`, 'danger');
        }
      });
      modelRow.appendChild(applyModelBtn);
    }
    card.appendChild(modelRow);

    // Action buttons
    const actions = makeEl('div', 'swarm-member-actions', null, doc);
    const transBtn = makeEl('button', 'btn-sm', 'Inspect Transcript', doc);
    transBtn.type = 'button';
    transBtn.addEventListener('click', () => openTranscriptDrawer(member.name));
    actions.appendChild(transBtn);

    const dmBtn = makeEl('button', 'btn-sm', 'Direct Message', doc);
    dmBtn.type = 'button';
    dmBtn.disabled = readOnly || st === 'killed';
    dmBtn.addEventListener('click', () => openDmModal(member.name));
    actions.appendChild(dmBtn);

    const pauseWakeBtn = makeEl('button', 'btn-sm', st === 'stopped' ? 'Wake' : 'Pause', doc);
    pauseWakeBtn.type = 'button';
    pauseWakeBtn.disabled = readOnly || st === 'killed';
    pauseWakeBtn.addEventListener('click', async () => {
      const swarmId = uiState.snapshot?.anchor?.swarm_id;
      if (!swarmId) return;
      try {
        const res = st === 'stopped'
          ? await runtime?.wakeMember?.(swarmId, member.name)
          : await runtime?.pauseMember?.(swarmId, member.name);
        if (res && res.ok === false) {
          setFeedback(res.error || 'Action failed.', 'danger');
          return;
        }
        if (activeStore?.getSnapshot) {
          const refreshed = await activeStore.getSnapshot(swarmId);
          if (refreshed) uiState.snapshot = refreshed;
        }
        setFeedback(st === 'stopped' ? `Woke @${member.name}.` : `Paused @${member.name}.`, 'ok');
      } catch (err) {
        setFeedback(`Action failed: ${err?.message || 'Unknown error'}`, 'danger');
      }
    });
    actions.appendChild(pauseWakeBtn);

    if (!isCoord) {
      if (uiState.confirmKillMember === member.name) {
        const confirmBtn = makeEl('button', 'btn-danger btn-sm', 'Confirm Kill', doc);
        confirmBtn.type = 'button';
        confirmBtn.disabled = readOnly || st === 'killed';
        confirmBtn.addEventListener('click', async () => {
          const swarmId = uiState.snapshot?.anchor?.swarm_id;
          uiState.confirmKillMember = null;
          if (!swarmId) return;
          try {
            const res = await runtime?.killMember?.(swarmId, member.name);
            if (res && res.ok === false) {
              setFeedback(res.error || 'Could not retire member.', 'danger');
              return;
            }
            if (activeStore?.getSnapshot) {
              const refreshed = await activeStore.getSnapshot(swarmId);
              if (refreshed) uiState.snapshot = refreshed;
            }
            setFeedback(`Retired @${member.name}.`, 'ok');
          } catch (err) {
            setFeedback(`Retire failed: ${err?.message || 'Unknown error'}`, 'danger');
          }
        });
        const cancelBtn = makeEl('button', 'btn-sm', 'Cancel', doc);
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', () => {
          uiState.confirmKillMember = null;
          render();
        });
        actions.appendChild(confirmBtn);
        actions.appendChild(cancelBtn);
      } else {
        const killBtn = makeEl('button', 'btn-danger btn-sm', 'Kill', doc);
        killBtn.type = 'button';
        killBtn.disabled = readOnly || st === 'killed';
        killBtn.addEventListener('click', () => {
          uiState.confirmKillMember = member.name;
          render();
        });
        actions.appendChild(killBtn);
      }
    }

    card.appendChild(actions);
    return card;
  };

  const renderMembersPanel = (panel, messages, members) => {
    clearChildren(panel);
    const readOnly = getEffReadOnly();
    const visible = members.filter((m) => uiState.showWatchdog || !isWatchdogMember(m));
    const coords = visible.filter((m) => m.role === 'coordinator' || m.name === 'coordinator');
    const active = visible.filter((m) => m.role !== 'coordinator' && m.name !== 'coordinator' && deriveMemberState(m, uiState.snapshot) === 'working');
    const standing = visible.filter((m) => {
      const st = deriveMemberState(m, uiState.snapshot);
      return m.role !== 'coordinator' && m.name !== 'coordinator' && (st === 'waiting' || st === 'stopped' || st === 'completed');
    });
    const retired = visible.filter((m) => m.role !== 'coordinator' && m.name !== 'coordinator' && deriveMemberState(m, uiState.snapshot) === 'killed');

    const toolbar = makeEl('div', 'swarm-members-toolbar', null, doc);
    const leftTools = makeEl('div', 'btn-row', null, doc);
    const wdBtn = makeEl('button', 'swarm-toggle-btn', 'Show watchdog', doc);
    wdBtn.type = 'button';
    wdBtn.setAttribute('aria-pressed', String(uiState.showWatchdog));
    wdBtn.addEventListener('click', () => {
      uiState.showWatchdog = !uiState.showWatchdog;
      render();
    });
    leftTools.appendChild(wdBtn);
    leftTools.appendChild(makeEl('span', 'muted', `${coords.length + active.length + standing.length} live · ${retired.length} retired`, doc));
    toolbar.appendChild(leftTools);

    if (!readOnly) {
      const rightTools = makeEl('div', 'btn-row', null, doc);
      const expBtn = makeEl('button', 'btn-sm', 'Export Swarm Bundle', doc);
      expBtn.type = 'button';
      expBtn.disabled = !uiState.snapshot;
      expBtn.addEventListener('click', handleExportBundle);
      rightTools.appendChild(expBtn);
      const impBtn = makeEl('button', 'btn-sm', 'Import Swarm Bundle', doc);
      impBtn.type = 'button';
      impBtn.addEventListener('click', () => rootEl?.querySelector?.('#swarm-import-file')?.click?.());
      rightTools.appendChild(impBtn);
      toolbar.appendChild(rightTools);
    }
    panel.appendChild(toolbar);

    if (visible.length === 0) {
      panel.appendChild(makeEl('p', 'swarm-goal-sub', 'No members in this Swarm yet.', doc));
      return;
    }

    const appendGroup = (title, list) => {
      if (!list.length) return;
      const grp = makeEl('section', 'swarm-member-group', null, doc);
      const head = makeEl('div', 'swarm-member-group-head', null, doc);
      head.appendChild(makeEl('span', '', title, doc));
      head.appendChild(makeEl('span', 'swarm-count-num', String(list.length), doc));
      grp.appendChild(head);
      for (const m of list) grp.appendChild(renderMemberCard(m, messages, readOnly));
      panel.appendChild(grp);
    };

    appendGroup('Coordinator', coords);
    appendGroup('Active', active);
    appendGroup('Standing by', standing);

    if (retired.length > 0) {
      const det = makeEl('details', 'swarm-retired-details', null, doc);
      det.appendChild(makeEl('summary', '', `Retired (${retired.length})`, doc));
      const body = makeEl('div', 'swarm-retired-body', null, doc);
      for (const m of retired) body.appendChild(renderMemberCard(m, messages, readOnly));
      det.appendChild(body);
      panel.appendChild(det);
    }
  };

  const renderGraphPanel = (panel, messages, members) => {
    clearChildren(panel);
    const headSeq = getHeadSeq(uiState.snapshot, messages);
    const effSeq = headSeq === 0
      ? 0
      : (uiState.replayLive ? headSeq : Math.max(1, Math.min(headSeq, uiState.replaySeq || 1)));
    const visibleMembers = members.filter((m) => uiState.showWatchdog || !isWatchdogMember(m));
    const graph = computeMentionGraphEdges(messages, visibleMembers, effSeq, uiState.snapshot);
    const vbW = graph.viewBox?.width || 680;
    const vbH = graph.viewBox?.height || 340;

    const legend = makeEl('div', 'swarm-graph-legend', null, doc);
    legend.appendChild(makeEl('span', '', `${graph.nodes.length} members · ${graph.edges.length} mention links · ${headSeq === 0 ? 'Empty' : `Up to #${effSeq}`}`, doc));
    legend.appendChild(makeEl('span', '', 'Solid = direct @mention · Dashed = broadcast @all', doc));
    panel.appendChild(legend);

    const wrap = makeEl('div', 'swarm-graph-wrap', null, doc);
    const svg = makeSvgEl(
      'svg',
      {
        class: 'swarm-graph-svg',
        viewBox: `0 0 ${vbW} ${vbH}`,
        role: 'img',
        'aria-label': 'Weighted directed mention graph',
      },
      null,
      doc
    );
    const defs = makeSvgEl('defs', {}, null, doc);
    const makeMarker = (id, fill) => {
      const marker = makeSvgEl('marker', { id, viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' }, null, doc);
      marker.appendChild(makeSvgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill }, null, doc));
      return marker;
    };
    defs.appendChild(makeMarker('swarm-arrow-normal', 'var(--line-strong)'));
    defs.appendChild(makeMarker('swarm-arrow-active', 'var(--brand)'));
    svg.appendChild(defs);

    const posMap = new Map(graph.nodes.map((n) => [n.name, n]));
    const activeSender = graph.activePost?.agent || '';

    for (const edge of graph.edges) {
      const src = posMap.get(edge.from);
      const dst = posMap.get(edge.to);
      if (!src || !dst) continue;
      const dx = dst.x - src.x;
      const dy = dst.y - src.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const startX = src.x + ux * 44;
      const startY = src.y + uy * 22;
      const endX = dst.x - ux * 44;
      const endY = dst.y - uy * 22;
      const mx = (startX + endX) / 2 - uy * 18;
      const my = (startY + endY) / 2 + ux * 18;

      const isActive = (uiState.selectedGraphNode && (edge.from === uiState.selectedGraphNode || edge.to === uiState.selectedGraphNode))
        || (activeSender && edge.from === activeSender && edge.lastSeq === effSeq);
      const sw = Math.min(5, 1.3 + Math.sqrt(edge.weight) * 0.9);
      const pathAttrs = {
        d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
        fill: 'none',
        stroke: isActive ? 'var(--brand)' : 'var(--line-strong)',
        'stroke-width': sw.toFixed(1),
        opacity: isActive ? '0.95' : (edge.isMentionAll ? '0.45' : '0.72'),
        'marker-end': isActive ? 'url(#swarm-arrow-active)' : 'url(#swarm-arrow-normal)',
      };
      if (edge.isMentionAll) pathAttrs['stroke-dasharray'] = '4 4';
      svg.appendChild(makeSvgEl('path', pathAttrs, null, doc));

      if (edge.weight >= 2) {
        svg.appendChild(makeSvgEl('circle', { cx: mx.toFixed(1), cy: my.toFixed(1), r: '8', fill: 'var(--paper)', stroke: isActive ? 'var(--brand)' : 'var(--line-strong)', 'stroke-width': '1' }, null, doc));
        svg.appendChild(makeSvgEl('text', { x: mx.toFixed(1), y: (my + 3).toFixed(1), 'text-anchor': 'middle', 'font-size': '9', fill: 'var(--ink)', 'font-family': 'var(--font-mono)' }, String(edge.weight), doc));
      }
    }

    for (const node of graph.nodes) {
      const selected = uiState.selectedGraphNode === node.name;
      const postWord = node.postCount === 1 ? 'post' : 'posts';
      const g = makeSvgEl(
        'g',
        {
          class: 'swarm-graph-node',
          role: 'button',
          tabindex: '0',
          'data-graph-node': node.name,
          'aria-label': `${node.isCoordinator ? 'Coordinator' : `@${node.name}`}, ${node.postCount} ${postWord}, ${node.incomingMentions} mentions received`,
          'aria-pressed': String(selected),
        },
        null,
        doc
      );
      const rect = makeSvgEl(
        'rect',
        {
          class: 'swarm-node-box',
          x: String(node.x - 48),
          y: String(node.y - 20),
          width: '96',
          height: '40',
          rx: '8',
          fill: selected ? 'var(--brand-soft)' : 'var(--paper)',
          stroke: selected ? 'var(--brand)' : (node.isCoordinator ? 'var(--ink)' : 'var(--line-strong)'),
          'stroke-width': selected ? '2.4' : (node.isCoordinator ? '1.8' : '1.2'),
        },
        null,
        doc
      );
      g.appendChild(rect);
      const dotColor = node.state === 'working'
        ? 'var(--brand)'
        : (node.state === 'waiting' || node.state === 'completed')
        ? 'var(--status-ok)'
        : node.state === 'stopped'
        ? 'var(--status-warn)'
        : 'var(--line-strong)';
      g.appendChild(makeSvgEl('circle', { cx: String(node.x - 36), cy: String(node.y - 4), r: '4', fill: dotColor }, null, doc));
      const shortLabel = node.name.length > 11 ? `${node.name.slice(0, 10)}…` : node.name;
      g.appendChild(makeSvgEl('text', { x: String(node.x + 4), y: String(node.y - 1), 'text-anchor': 'middle', 'font-size': '10.5', 'font-weight': '700', fill: 'var(--ink)', 'font-family': 'var(--font-mono)' }, shortLabel, doc));
      g.appendChild(makeSvgEl('text', { x: String(node.x), y: String(node.y + 13), 'text-anchor': 'middle', 'font-size': '9', fill: 'var(--text-muted)', 'font-family': 'var(--font-mono)' }, `${node.postCount} ${postWord}`, doc));

      const activate = () => {
        uiState.selectedGraphNode = uiState.selectedGraphNode === node.name ? null : node.name;
        render();
      };
      g.addEventListener('click', activate);
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault?.();
          activate();
        }
      });
      svg.appendChild(g);
    }

    wrap.appendChild(svg);
    panel.appendChild(wrap);

    if (uiState.selectedGraphNode && posMap.has(uiState.selectedGraphNode)) {
      const selNode = posMap.get(uiState.selectedGraphNode);
      const selPostWord = selNode.postCount === 1 ? 'post' : 'posts';
      const selBar = makeEl('div', 'swarm-graph-selection', null, doc);
      selBar.appendChild(
        makeEl(
          'span',
          '',
          `@${selNode.name} · ${selNode.postCount} ${selPostWord} · ${selNode.incomingMentions} incoming · ${selNode.outgoingMentions} outgoing`,
          doc
        )
      );
      const selBtns = makeEl('div', 'btn-row', null, doc);
      const filterBtn = makeEl('button', 'btn-sm', `Filter Board to @${selNode.name}`, doc);
      filterBtn.type = 'button';
      filterBtn.addEventListener('click', () => {
        uiState.memberFilter = selNode.name;
        uiState.activeTab = 'board';
        render();
      });
      selBtns.appendChild(filterBtn);
      if (selNode.name !== 'user') {
        const inspectBtn = makeEl('button', 'btn-sm', 'Inspect Member', doc);
        inspectBtn.type = 'button';
        inspectBtn.addEventListener('click', () => focusMemberInTab(selNode.name));
        selBtns.appendChild(inspectBtn);
      }
      selBar.appendChild(selBtns);
      panel.appendChild(selBar);
    }

    // Replay Scrubber Card
    const scrub = makeEl('section', 'swarm-scrubber-card', null, doc);
    scrub.setAttribute('aria-label', 'Board replay scrubber');
    const ctrls = makeEl('div', 'swarm-scrubber-controls', null, doc);

    const emptyBoard = headSeq === 0;
    const prevBtn = makeEl('button', 'btn-sm', 'Prev', doc);
    prevBtn.id = 'swarm-replay-prev';
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', 'Previous post');
    prevBtn.disabled = emptyBoard || effSeq <= 1;
    prevBtn.addEventListener('click', () => setReplaySeq(effSeq - 1));
    ctrls.appendChild(prevBtn);

    const playBtn = makeEl('button', 'btn-sm', uiState.replayPlaying ? 'Pause' : 'Play', doc);
    playBtn.id = 'swarm-replay-play';
    playBtn.type = 'button';
    playBtn.setAttribute('aria-pressed', String(uiState.replayPlaying));
    playBtn.disabled = emptyBoard;
    playBtn.addEventListener('click', toggleReplayPlay);
    ctrls.appendChild(playBtn);

    const nextBtn = makeEl('button', 'btn-sm', 'Next', doc);
    nextBtn.id = 'swarm-replay-next';
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', 'Next post');
    nextBtn.disabled = emptyBoard || effSeq >= headSeq;
    nextBtn.addEventListener('click', () => setReplaySeq(effSeq + 1));
    ctrls.appendChild(nextBtn);

    const slider = makeEl('input', 'swarm-scrubber-slider', null, doc);
    slider.id = 'swarm-replay-slider';
    slider.type = 'range';
    slider.setAttribute('aria-label', 'Replay post sequence');
    slider.min = '1';
    slider.max = String(Math.max(1, headSeq));
    slider.value = String(emptyBoard ? 1 : effSeq);
    slider.disabled = emptyBoard;
    slider.setAttribute('aria-valuemin', emptyBoard ? '0' : '1');
    slider.setAttribute('aria-valuemax', String(headSeq));
    slider.setAttribute('aria-valuenow', String(effSeq));
    slider.setAttribute('aria-valuetext', emptyBoard ? 'No posts yet' : `Post ${effSeq} of ${headSeq}`);
    slider.addEventListener('input', () => setReplaySeq(Number(slider.value)));
    ctrls.appendChild(slider);

    const liveBtn = makeEl('button', 'swarm-toggle-btn', 'Live', doc);
    liveBtn.id = 'swarm-replay-live';
    liveBtn.type = 'button';
    liveBtn.setAttribute('aria-pressed', String(uiState.replayLive));
    liveBtn.disabled = emptyBoard;
    liveBtn.addEventListener('click', () => setReplayLive(!uiState.replayLive));
    ctrls.appendChild(liveBtn);

    scrub.appendChild(ctrls);

    const snippet = makeEl('div', 'swarm-scrubber-snippet', null, doc);
    snippet.id = 'swarm-replay-snippet';
    snippet.setAttribute('aria-live', 'polite');
    if (emptyBoard || !graph.activePost) {
      snippet.textContent = 'No posts recorded yet.';
    } else {
      const p = graph.activePost;
      const previewText = String(p.text || '').replace(/\s+/g, ' ').slice(0, 140);
      snippet.appendChild(makeEl('strong', 'mono-val', `#${p.seq} `, doc));
      snippet.appendChild(makeEl('span', 'mono-val', `@${p.agent || 'coordinator'} · #${p.channel || 'main'} — `, doc));
      const textSpan = makeEl('span', '', previewText, doc);
      textSpan.setAttribute('data-raw-evidence', 'true');
      snippet.appendChild(textSpan);
      const jumpBtn = makeEl('button', 'btn-sm btn-ghost', `Jump to #${p.seq}`, doc);
      jumpBtn.type = 'button';
      jumpBtn.addEventListener('click', () => jumpToBoardSeq(p.seq));
      snippet.appendChild(doc.createTextNode(' '));
      snippet.appendChild(jumpBtn);
    }
    scrub.appendChild(snippet);
    panel.appendChild(scrub);
  };

  const renderOverlay = (shell) => {
    if (!uiState.overlay) return;
    const backdrop = makeEl('div', 'swarm-overlay-backdrop', null, doc);
    backdrop.addEventListener('click', closeActiveOverlay);
    shell.appendChild(backdrop);

    if (uiState.overlay.type === 'transcript') {
      const drawer = makeEl('aside', 'swarm-overlay-card', null, doc);
      drawer.id = 'swarm-transcript-drawer';
      drawer.setAttribute('role', 'dialog');
      drawer.setAttribute('aria-label', `Isolated transcript for ${uiState.overlay.memberName}`);
      const head = makeEl('div', 'swarm-overlay-head', null, doc);
      head.appendChild(makeEl('strong', '', `Transcript · @${uiState.overlay.memberName}`, doc));
      const closeBtn = makeEl('button', 'btn-sm', 'Close', doc);
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', closeActiveOverlay);
      head.appendChild(closeBtn);
      drawer.appendChild(head);
      drawer.appendChild(makeEl('p', 'swarm-readonly-note', 'Private member turn history (never shown on the shared board).', doc));
      if (uiState.overlay.feedback) {
        drawer.appendChild(makeEl('div', 'swarm-inline-feedback is-danger', uiState.overlay.feedback, doc));
      }
      const list = makeEl('div', 'swarm-transcript-list', null, doc);
      if (uiState.overlay.loading) {
        list.appendChild(makeEl('p', 'muted', 'Loading transcript…', doc));
      } else if (!uiState.overlay.turns.length) {
        list.appendChild(makeEl('p', 'muted', 'No private transcript turns stored for this member (imported bundles omit private transcripts).', doc));
      } else {
        for (const t of uiState.overlay.turns) {
          const turnCard = makeEl('div', 'swarm-turn-card', null, doc);
          turnCard.appendChild(makeEl('strong', 'mono-val', `Turn ${t.turn_seq ?? t.turnSeq ?? ''} · ${t.role || 'assistant'}`, doc));
          const body = makeEl('pre', 'swarm-code-block', String(t.content ?? t.text ?? JSON.stringify(t)), doc);
          body.setAttribute('data-raw-evidence', 'true');
          turnCard.appendChild(body);
          list.appendChild(turnCard);
        }
      }
      drawer.appendChild(list);
      shell.appendChild(drawer);
      return;
    }

    if (uiState.overlay.type === 'dm') {
      const modal = makeEl('div', 'swarm-overlay-modal', null, doc);
      modal.id = 'swarm-dm-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', `Direct message to ${uiState.overlay.memberName}`);
      const head = makeEl('div', 'swarm-overlay-head', null, doc);
      head.appendChild(makeEl('strong', '', `Direct Message · @${uiState.overlay.memberName}`, doc));
      const closeBtn = makeEl('button', 'btn-sm', 'Close', doc);
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', closeActiveOverlay);
      head.appendChild(closeBtn);
      modal.appendChild(head);
      modal.appendChild(makeEl('p', 'swarm-readonly-note', 'Sent privately outside the shared board. Also wakes paused members.', doc));

      const ta = makeEl('textarea', 'swarm-composer-textarea', null, doc);
      ta.id = 'swarm-dm-textarea';
      ta.rows = 3;
      ta.placeholder = `Message @${uiState.overlay.memberName} privately…`;
      ta.value = uiState.overlay.dmDraft || '';
      ta.addEventListener('input', () => {
        if (uiState.overlay?.type === 'dm') uiState.overlay.dmDraft = String(ta.value || '');
      });
      modal.appendChild(ta);

      if (uiState.overlay.feedback) {
        modal.appendChild(makeEl('div', 'swarm-inline-feedback', uiState.overlay.feedback, doc));
      }

      const btnRow = makeEl('div', 'btn-row', null, doc);
      const sendBtn = makeEl('button', 'btn-primary btn-sm', 'Send Direct Message', doc);
      sendBtn.type = 'button';
      sendBtn.addEventListener('click', async () => {
        const text = String(uiState.overlay?.dmDraft || '').trim();
        const swarmId = uiState.snapshot?.anchor?.swarm_id;
        if (!text || !swarmId) return;
        try {
          if (runtime?.sendDirectMessage) {
            const res = await runtime.sendDirectMessage({ swarmId, memberName: uiState.overlay.memberName, text });
            if (res && res.ok === false) {
              uiState.overlay.feedback = res.error || 'Could not send direct message.';
              render();
              return;
            }
          } else if (activeStore?.appendTranscriptTurn) {
            await activeStore.appendTranscriptTurn(swarmId, uiState.overlay.memberName, { role: 'user', content: text });
          }
          if (activeStore?.getSnapshot) {
            const refreshed = await activeStore.getSnapshot(swarmId);
            if (refreshed) uiState.snapshot = refreshed;
          }
          const targetName = uiState.overlay.memberName;
          uiState.overlay = null;
          setFeedback(`Sent private message to @${targetName}.`, 'ok');
        } catch (err) {
          if (uiState.overlay) uiState.overlay.feedback = err?.message || 'Send failed.';
          render();
        }
      });
      btnRow.appendChild(sendBtn);
      const cancelBtn = makeEl('button', 'btn-sm', 'Cancel', doc);
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', closeActiveOverlay);
      btnRow.appendChild(cancelBtn);
      modal.appendChild(btnRow);
      shell.appendChild(modal);
    }
  };

  const render = () => {
    if (!rootEl || disposed) return;
    clearChildren(rootEl);

    const messages = getCurrentMessages();
    const members = getCurrentMembers();
    const channelRegistry = normalizeChannelRegistry(uiState.snapshot, messages);
    const readOnly = getEffReadOnly();
    const liveMemberCount = members.filter((m) => (uiState.showWatchdog || !isWatchdogMember(m)) && deriveMemberState(m, uiState.snapshot) !== 'killed').length;

    const shell = makeEl('div', 'swarm-shell', null, doc);

    // Header + 4 sub-tabs
    const header = makeEl('div', 'swarm-header', null, doc);
    const topRow = makeEl('div', 'swarm-header-top', null, doc);
    const titleGroup = makeEl('div', 'swarm-title-group', null, doc);
    titleGroup.appendChild(
      makeEl(
        'h2',
        'swarm-title',
        formatSwarmDisplayText(
          uiState.snapshot ? safeGoalTitle(uiState.snapshot.title, uiState.snapshot?.plan?.goal || uiState.snapshot?.goal) : 'Swarm Workspace',
          { raw: uiState.raw }
        ),
        doc
      )
    );

    const isCompleted = isSwarmCompleted(uiState.snapshot);
    const isLiveRunning = Boolean(
      !readOnly &&
      !isCompleted &&
      (
        uiState.snapshot?.anchor?.status === 'RUNNING' ||
        uiState.snapshot?.status === 'RUNNING' ||
        members.some((m) => deriveMemberState(m, uiState.snapshot) === 'working')
      )
    );
    const statusLabel = !uiState.replayLive
      ? 'Replay'
      : (readOnly && uiState.snapshot ? 'Replay' : (isLiveRunning ? 'Live' : (isCompleted ? 'Completed' : 'Ready')));
    const statusCls = !uiState.replayLive || (readOnly && uiState.snapshot)
      ? 'is-replay'
      : (isLiveRunning ? 'is-live' : '');
    const ind = makeEl('span', `swarm-live-indicator ${statusCls}`.trim(), null, doc);
    const statusDotCls = (isLiveRunning && uiState.replayLive && !readOnly) ? 'is-ok' : 'is-idle';
    ind.appendChild(makeEl('span', `swarm-status-dot ${statusDotCls}`, null, doc));
    ind.appendChild(makeEl('span', '', statusLabel, doc));
    titleGroup.appendChild(ind);
    if (readOnly && uiState.snapshot) {
      titleGroup.appendChild(makeEl('span', 'pill pill-info', 'Read-Only', doc));
    }
    topRow.appendChild(titleGroup);

    const hdrActions = makeEl('div', 'swarm-header-actions', null, doc);
    const previewBtn = makeEl('button', 'btn-sm', 'Preview Recorded Swarm', doc);
    previewBtn.id = 'swarm-btn-preview-recorded';
    previewBtn.type = 'button';
    previewBtn.disabled = !RECORDED_SWARM_AVAILABLE;
    if (!RECORDED_SWARM_AVAILABLE) {
      previewBtn.setAttribute('title', 'Available once a live verified Swarm run is recorded.');
    }
    previewBtn.addEventListener('click', triggerPreviewRecorded);
    hdrActions.appendChild(previewBtn);

    const impBtn = makeEl('button', 'btn-sm', 'Import Bundle', doc);
    impBtn.id = 'swarm-btn-import';
    impBtn.type = 'button';
    impBtn.addEventListener('click', () => rootEl.querySelector?.('#swarm-import-file')?.click?.());
    hdrActions.appendChild(impBtn);

    const fileInput = makeEl('input', '', null, doc);
    fileInput.id = 'swarm-import-file';
    fileInput.type = 'file';
    fileInput.setAttribute('accept', '.json,application/json');
    fileInput.hidden = true;
    fileInput.addEventListener('change', async (ev) => {
      const f = ev.target?.files?.[0];
      await handleImportBundleFile(f);
      if (ev.target) ev.target.value = '';
    });
    hdrActions.appendChild(fileInput);

    const expBtn = makeEl('button', 'btn-sm', 'Export 4-File Bundle', doc);
    expBtn.id = 'swarm-btn-export';
    expBtn.type = 'button';
    expBtn.disabled = !uiState.snapshot;
    expBtn.addEventListener('click', handleExportBundle);
    hdrActions.appendChild(expBtn);

    if (typeof onJumpToReports === 'function' && uiState.snapshot?.linkedRunId) {
      const repBtn = makeEl('button', 'btn-sm', 'Open Report', doc);
      repBtn.type = 'button';
      repBtn.addEventListener('click', () => onJumpToReports(uiState.snapshot.linkedRunId));
      hdrActions.appendChild(repBtn);
    }

    const helpBtn = makeEl('button', 'btn-sm swarm-shortcuts-btn', '?', doc);
    helpBtn.id = 'swarm-btn-shortcuts';
    helpBtn.type = 'button';
    helpBtn.setAttribute('aria-label', 'Swarm keyboard shortcuts');
    helpBtn.setAttribute('aria-expanded', String(uiState.shortcutsOpen));
    helpBtn.addEventListener('click', () => {
      uiState.shortcutsOpen = !uiState.shortcutsOpen;
      render();
    });
    hdrActions.appendChild(helpBtn);

    topRow.appendChild(hdrActions);
    header.appendChild(topRow);

    // 4 Sub-tabs with full ARIA semantics
    const tablist = makeEl('div', 'swarm-tablist', null, doc);
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'Swarm views');

    const tabDefs = [
      { id: 'overview', label: 'Overview', count: null },
      { id: 'board', label: 'Board', count: messages.length },
      { id: 'members', label: 'Members', count: liveMemberCount },
      { id: 'graph', label: 'Graph', count: null },
    ];
    for (const def of tabDefs) {
      const selected = uiState.activeTab === def.id;
      const btn = makeEl('button', 'swarm-tab-btn', null, doc);
      btn.id = `swarm-tab-${def.id}`;
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(selected));
      btn.setAttribute('aria-controls', `swarm-panel-${def.id}`);
      btn.setAttribute('data-swarm-tab', def.id);
      btn.appendChild(makeEl('span', '', def.label, doc));
      if (def.count !== null) {
        btn.appendChild(makeEl('span', 'swarm-tab-count', String(def.count), doc));
      }
      btn.addEventListener('click', () => {
        uiState.activeTab = def.id;
        render();
      });
      tablist.appendChild(btn);
    }
    header.appendChild(tablist);
    shell.appendChild(header);

    if (uiState.feedbackText) {
      const fb = makeEl('div', `swarm-inline-feedback${uiState.feedbackTone === 'danger' ? ' is-danger' : (uiState.feedbackTone === 'ok' ? ' is-ok' : '')}`, uiState.feedbackText, doc);
      fb.setAttribute('role', 'status');
      fb.setAttribute('aria-live', 'polite');
      shell.appendChild(fb);
    }

    if (uiState.shortcutsOpen) {
      const pop = makeEl('div', 'swarm-shortcuts-popover', null, doc);
      pop.id = 'swarm-shortcuts-popover';
      pop.setAttribute('role', 'region');
      pop.setAttribute('aria-label', 'Keyboard shortcuts');
      const pHead = makeEl('div', 'swarm-shortcuts-head', null, doc);
      pHead.appendChild(makeEl('strong', '', 'Keyboard Shortcuts', doc));
      const pClose = makeEl('button', 'btn-sm', 'Close', doc);
      pClose.type = 'button';
      pClose.addEventListener('click', () => {
        uiState.shortcutsOpen = false;
        render();
      });
      pHead.appendChild(pClose);
      pop.appendChild(pHead);
      const grid = makeEl('div', 'swarm-shortcuts-grid', null, doc);
      const pairs = [
        ['j / ↓', 'Next post'],
        ['k / ↑', 'Previous post'],
        ['g / G', 'First / latest post'],
        ['f', 'Toggle follow'],
        ['p / Space', 'Play or pause replay'],
        ['[ / ]', 'Step replay back / forward'],
        ['?', 'Toggle shortcuts'],
        ['Esc', 'Close overlay or clear filter'],
      ];
      for (const [key, desc] of pairs) {
        const row = makeEl('div', 'swarm-shortcut-row', null, doc);
        row.appendChild(makeEl('span', 'swarm-kbd', key, doc));
        row.appendChild(makeEl('span', '', desc, doc));
        grid.appendChild(row);
      }
      pop.appendChild(grid);
      shell.appendChild(pop);
    }

    // 4 Tab Panels (exact active visible, siblings hidden)
    const panelOverview = makeEl('section', 'swarm-tabpanel', null, doc);
    panelOverview.id = 'swarm-panel-overview';
    panelOverview.setAttribute('role', 'tabpanel');
    panelOverview.setAttribute('aria-labelledby', 'swarm-tab-overview');
    panelOverview.hidden = uiState.activeTab !== 'overview';
    if (uiState.activeTab === 'overview') renderOverviewPanel(panelOverview, messages, members);
    shell.appendChild(panelOverview);

    const panelBoard = makeEl('section', 'swarm-tabpanel', null, doc);
    panelBoard.id = 'swarm-panel-board';
    panelBoard.setAttribute('role', 'tabpanel');
    panelBoard.setAttribute('aria-labelledby', 'swarm-tab-board');
    panelBoard.hidden = uiState.activeTab !== 'board';
    if (uiState.activeTab === 'board') renderBoardPanel(panelBoard, messages, members, channelRegistry);
    shell.appendChild(panelBoard);

    const panelMembers = makeEl('section', 'swarm-tabpanel', null, doc);
    panelMembers.id = 'swarm-panel-members';
    panelMembers.setAttribute('role', 'tabpanel');
    panelMembers.setAttribute('aria-labelledby', 'swarm-tab-members');
    panelMembers.hidden = uiState.activeTab !== 'members';
    if (uiState.activeTab === 'members') renderMembersPanel(panelMembers, messages, members);
    shell.appendChild(panelMembers);

    const panelGraph = makeEl('section', 'swarm-tabpanel', null, doc);
    panelGraph.id = 'swarm-panel-graph';
    panelGraph.setAttribute('role', 'tabpanel');
    panelGraph.setAttribute('aria-labelledby', 'swarm-tab-graph');
    panelGraph.hidden = uiState.activeTab !== 'graph';
    if (uiState.activeTab === 'graph') renderGraphPanel(panelGraph, messages, members);
    shell.appendChild(panelGraph);

    renderOverlay(shell);
    rootEl.appendChild(shell);
  };

  // Scoped Keyboard Shortcuts (gated on view active + modal/theater/input/BUTTON/A guards)
  const handleKeydown = (ev) => {
    if (disposed || !isViewActive()) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const quoteModal = doc?.getElementById?.('quote-inspector-modal');
    if (quoteModal && (quoteModal.open || quoteModal.hasAttribute?.('open'))) return;
    if (uiState.overlay?.type === 'dm') return;
    if (doc?.querySelector?.('.is-theater')) return;
    const tag = String(ev.target?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ev.target?.isContentEditable) return;
    if (ev.key === ' ' && (tag === 'BUTTON' || tag === 'A' || ev.target?.getAttribute?.('role') === 'button')) return;

    const messages = getCurrentMessages();
    const headSeq = getHeadSeq(uiState.snapshot, messages);

    if (ev.key === '?') {
      ev.preventDefault?.();
      uiState.shortcutsOpen = !uiState.shortcutsOpen;
      render();
    } else if (ev.key === 'j' || ev.key === 'ArrowDown') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      const next = uiState.highlightedSeq >= headSeq ? headSeq : (uiState.highlightedSeq || 0) + 1;
      uiState.highlightedSeq = next;
      if (uiState.activeTab === 'board') render();
    } else if (ev.key === 'k' || ev.key === 'ArrowUp') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      const prev = uiState.highlightedSeq <= 1 ? 1 : uiState.highlightedSeq - 1;
      uiState.highlightedSeq = prev;
      if (uiState.activeTab === 'board') render();
    } else if (ev.key === 'g') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      jumpToBoardSeq(1);
    } else if (ev.key === 'G') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      jumpToBoardSeq(headSeq);
    } else if (ev.key === 'f') {
      ev.preventDefault?.();
      uiState.follow = !uiState.follow;
      render();
    } else if (ev.key === 'p' || ev.key === ' ') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      toggleReplayPlay();
    } else if (ev.key === '[') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      const base = uiState.replayLive ? headSeq : (uiState.replaySeq || 1);
      setReplaySeq(base - 1);
    } else if (ev.key === ']') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      const base = uiState.replayLive ? headSeq : (uiState.replaySeq || 1);
      setReplaySeq(base + 1);
    } else if (ev.key === 'Escape' && typeof onEscapeHandled === 'function') {
      onEscapeHandled(ev);
    }
  };

  if (doc?.addEventListener) {
    const signal = lifecycleSignal || abortCtrl.signal;
    doc.addEventListener('keydown', handleKeydown, { signal });
    keydownBound = true;
  }

  // Initial paint
  render();

  return {
    setSnapshot(snapshot) {
      uiState.snapshot = snapshot || null;
      const headSeq = getHeadSeq(uiState.snapshot);
      if (snapshot?.readOnly || snapshot?.read_only) {
        uiState.readOnly = true;
      }
      if (uiState.replayLive) {
        uiState.replaySeq = headSeq;
      } else if (headSeq === 0) {
        uiState.replaySeq = 0;
        uiState.replayLive = true;
        stopReplayTimer();
      } else if (uiState.replaySeq > headSeq) {
        uiState.replaySeq = headSeq;
      }
      onSnapshotChange?.(uiState.snapshot);
      render();
    },
    setReadOnly(flag) {
      uiState.readOnly = Boolean(flag);
      render();
    },
    setStore(nextStore) {
      activeStore = nextStore || null;
    },
    selectSubTab(tab) {
      if (SWARM_SUBTABS.includes(tab)) {
        uiState.activeTab = tab;
        render();
      }
    },
    focusMember(name) {
      focusMemberInTab(name);
    },
    applyFilter(filter = {}) {
      if (!filter || typeof filter !== 'object') return;
      if (typeof filter.channel === 'string') uiState.channelFilter = filter.channel;
      if (typeof filter.member === 'string') uiState.memberFilter = filter.member;
      if (typeof filter.query === 'string') uiState.searchQuery = filter.query;
      if (typeof filter.showWatchdog === 'boolean') uiState.showWatchdog = filter.showWatchdog;
      if (typeof filter.raw === 'boolean') uiState.raw = filter.raw;
      if (typeof filter.follow === 'boolean') uiState.follow = filter.follow;
      if (typeof filter.viewingAs === 'string') uiState.viewingAs = filter.viewingAs;
      render();
    },
    openTranscriptDrawer,
    openDmModal,
    closeActiveOverlay,
    hasOpenOverlay() {
      return Boolean(uiState.overlay || uiState.shortcutsOpen);
    },
    hasActiveBoardFilter() {
      return Boolean(
        uiState.searchQuery.trim().length > 0 ||
        uiState.channelFilter !== 'all' ||
        uiState.memberFilter !== 'all'
      );
    },
    clearBoardFilters() {
      const hadFilter = Boolean(
        uiState.searchQuery.trim().length > 0 ||
        uiState.channelFilter !== 'all' ||
        uiState.memberFilter !== 'all'
      );
      uiState.searchQuery = '';
      uiState.channelFilter = 'all';
      uiState.memberFilter = 'all';
      if (hadFilter) render();
      return hadFilter;
    },
    setReplaySeq,
    toggleReplayPlay,
    setReplayLive,
    reset() {
      stopReplayTimer();
      uiState.snapshot = null;
      uiState.readOnly = false;
      uiState.activeTab = 'overview';
      uiState.showWatchdog = true;
      uiState.raw = false;
      uiState.follow = true;
      uiState.channelFilter = 'all';
      uiState.memberFilter = 'all';
      uiState.viewingAs = '__all__';
      uiState.searchQuery = '';
      uiState.expandedPosts.clear();
      uiState.expandedThreads.clear();
      uiState.highlightedSeq = 0;
      uiState.focusedMember = null;
      uiState.selectedGraphNode = null;
      uiState.confirmKillMember = null;
      uiState.pendingModelChoice.clear();
      uiState.composerChannel = 'main';
      uiState.composerDraft = '';
      uiState.replaySeq = 0;
      uiState.replayLive = true;
      uiState.shortcutsOpen = false;
      uiState.overlay = null;
      uiState.feedbackText = '';
      uiState.feedbackTone = 'neutral';
      onSnapshotChange?.(null);
      render();
    },
    dispose() {
      disposed = true;
      stopReplayTimer();
      abortCtrl.abort();
      if (keydownBound && !lifecycleSignal && doc?.removeEventListener) {
        doc.removeEventListener('keydown', handleKeydown);
      }
      keydownBound = false;
    },
  };
}
