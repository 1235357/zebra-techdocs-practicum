// Zebra TechDocs Assistant v1.2.1
// 1:1 Docked Resizable Conversation | Swarm Split Workbench (Overview | Board | Members | Graph).
// Sunlit Paper 2.0 Voice B / Midnight Ink 2.0, zero innerHTML, zero inline style="",
// zero ASCII arrows in UI strings, zero dev hostnames, full ARIA & MockDOM safety.

import {
  DEFAULT_CHANNELS,
  buildSwarmViewSummary,
  channelsAt,
  createSwarmStore,
  exportSwarmBundle,
  forkSwarmFromCheckpoint as forkSwarmSnapshotFromCheckpoint,
  importSwarmBundle,
  matchesMemberOrNumericGroup,
  parseMentions,
  seesMessage,
} from './swarm-board.mjs';
import { executeSwarmTool } from './swarm-tools.mjs';
import {
  RECORDED_SWARM_AVAILABLE,
  cloneRecordedSwarmBundle,
} from './swarm-recorded-run.mjs';
import { sanitizeVisibleDisplayText, buildKnowledgeUniverseGraph } from '../universe-model.mjs';
import { createPixelBeeSvg, makeSvgEl } from '../studio-art.mjs';
import { computeWordDiffTokens } from '../word-diff.mjs';
import {
  buildKnowledgeUniverseFromSwarmSnapshot,
  createKnowledgeUniverseSvg,
  createUniverseController,
  renderKnowledgeUniverseInspector,
} from '../universe-canvas.mjs';
import * as domainSkillsMod from '../domain-skills.mjs';

function resolveCanonicalPatternSummary(linkedRun) {
  if (!linkedRun || !Array.isArray(linkedRun.caseLedger)) {
    return { establishedCount: 0, patterns: [] };
  }
  const fn = domainSkillsMod.getCanonicalPatternSummary;
  if (typeof fn === 'function') {
    const res = fn(linkedRun);
    if (res && typeof res === 'object') {
      return {
        establishedCount: Number(res.establishedCandidatePatterns ?? res.establishedCount ?? res.recurringCount ?? 0) || 0,
        patterns: Array.isArray(res.patterns) ? res.patterns : [],
      };
    }
  }
  const synth = domainSkillsMod.synthesizeCrossCasePatterns?.(linkedRun.caseLedger, linkedRun.humanReviews || []);
  return {
    establishedCount: Number(synth?.establishedCandidatePatterns ?? 0) || 0,
    patterns: Array.isArray(synth?.patterns) ? synth.patterns : [],
  };
}

export function buildExecutionGanttModel(executionSpans = [], { members = [] } = {}) {
  const list = Array.isArray(executionSpans) ? executionSpans : [];
  const normalized = [];
  let minStartMs = Infinity;
  let maxEndMs = -Infinity;
  let totalTokens = 0;

  for (let i = 0; i < list.length; i += 1) {
    const raw = list[i];
    if (!raw || typeof raw !== 'object') continue;
    const startMs = Number(raw.startedAtMs ?? raw.startMs ?? NaN);
    const endMs = Number(raw.endedAtMs ?? raw.endMs ?? NaN);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) continue;
    const memberName = String(raw.memberName || raw.member || raw.agent || raw.role || 'worker').trim();
    const memberObj = members.find((m) => m && m.name === memberName) || null;
    const durationMs = Math.max(1, endMs - startMs);
    const tokens = Math.max(0, Number(raw.tokensUsed ?? raw.tokens ?? 0) || 0);
    totalTokens += tokens;
    if (startMs < minStartMs) minStartMs = startMs;
    if (endMs > maxEndMs) maxEndMs = endMs;
    normalized.push({
      id: String(raw.id || `span-${i + 1}`),
      memberName,
      role: String(raw.role || memberObj?.role || 'worker'),
      caseId: String(raw.caseId || ''),
      model: String(raw.model || memberObj?.applied_model || memberObj?.model || ''),
      startMs,
      endMs,
      durationMs,
      tokens,
      status: String(raw.status || 'COMPLETED').toUpperCase(),
      isAutomatedCheck: Boolean(raw.isAutomatedCheck || isAutomatedCheckMember(memberObj || memberName)),
      isSlowest: false,
    });
  }

  if (normalized.length === 0) {
    return {
      spans: [],
      lanes: [],
      minStartMs: 0,
      maxEndMs: 0,
      totalWallMs: 0,
      totalTokens: 0,
      bottleneckSpan: null,
    };
  }

  const totalWallMs = Math.max(1, maxEndMs - minStartMs);
  let bottleneck = normalized[0];
  for (const sp of normalized) {
    if (sp.durationMs > bottleneck.durationMs) bottleneck = sp;
  }
  bottleneck.isSlowest = true;

  const laneMap = new Map();
  const sorted = [...normalized].sort((a, b) => a.startMs - b.startMs);
  for (const sp of sorted) {
    sp.offsetMs = sp.startMs - minStartMs;
    sp.xPct = Number(((sp.offsetMs / totalWallMs) * 100).toFixed(2));
    sp.widthPct = Number(Math.max(1.2, (sp.durationMs / totalWallMs) * 100).toFixed(2));
    if (sp.xPct + sp.widthPct > 100) sp.widthPct = Number(Math.max(1.2, 100 - sp.xPct).toFixed(2));
    if (!laneMap.has(sp.memberName)) {
      laneMap.set(sp.memberName, { memberName: sp.memberName, role: sp.role, spans: [], totalMs: 0, totalTokens: 0 });
    }
    const lane = laneMap.get(sp.memberName);
    lane.spans.push(sp);
    lane.totalMs += sp.durationMs;
    lane.totalTokens += sp.tokens;
  }

  return {
    spans: sorted,
    lanes: [...laneMap.values()],
    minStartMs,
    maxEndMs,
    totalWallMs,
    totalTokens,
    bottleneckSpan: bottleneck,
  };
}

export function buildMemberHelperTree(members = []) {
  const list = Array.isArray(members) ? members.filter((m) => m && m.name) : [];
  const byName = new Map(list.map((m) => [m.name, m]));
  const childrenByParent = new Map();
  const roots = [];

  for (const m of list) {
    const parent = String(m.added_by || '').trim();
    if (parent && parent !== m.name && parent !== 'coordinator' && byName.has(parent)) {
      const arr = childrenByParent.get(parent) || [];
      arr.push(m);
      childrenByParent.set(parent, arr);
    } else {
      roots.push(m);
    }
  }

  const ordered = [];
  const visited = new Set();
  const naturalCmp = (a, b) => String(a?.name || '').localeCompare(String(b?.name || ''), undefined, { numeric: true });
  roots.sort(naturalCmp);
  for (const arr of childrenByParent.values()) arr.sort(naturalCmp);
  const walk = (member, depth, parentName) => {
    if (!member || visited.has(member.name)) return;
    visited.add(member.name);
    ordered.push({
      member,
      depth: Math.min(4, depth),
      parentName: depth > 0 ? parentName : '',
    });
    for (const child of childrenByParent.get(member.name) || []) {
      walk(child, depth + 1, member.name);
    }
  };

  for (const r of roots) walk(r, 0, '');
  // Safety pass in case a cycle existed
  for (const m of list) {
    if (!visited.has(m.name)) walk(m, 0, '');
  }
  return ordered;
}

function buildEvidenceCardPreviewSvg(sn, doc) {
  const truncateWord = (str, max) => {
    const clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= max) return clean;
    const cut = clean.slice(0, max);
    const sp = cut.lastIndexOf(' ');
    return `${(sp >= Math.floor(max * 0.55) ? cut.slice(0, sp) : cut).replace(/[\s.,;:/—–-]+$/, '')}…`;
  };
  const rawTitle = String(sn?.title || 'Finding').replace(/\s+/g, ' ').trim();
  const cleanTitle = truncateWord(rawTitle.replace(/\b(?:ADHOC-[A-Za-z0-9_-]+|F-[0-9a-f]{6,16})\b/gi, 'TechDocs Check'), 30);
  const kind = String(sn?.kind || 'evidence_diff');
  const accent = kind === 'draft_held'
    ? 'var(--status-warn, #7d5612)'
    : (kind === 'already_clear' || kind === 'no_change')
    ? 'var(--status-ok, #155e4a)'
    : 'var(--status-danger, #9e3b28)';
  const softBg = kind === 'draft_held'
    ? 'var(--status-warn-bg, #f8f3e7)'
    : (kind === 'already_clear' || kind === 'no_change')
    ? 'var(--status-ok-bg, #edf6f3)'
    : 'var(--status-danger-bg, #faf1ef)';
  const statusLbl = kind === 'draft_held'
    ? 'Held · Check'
    : (kind === 'already_clear' || kind === 'no_change')
    ? 'Clear'
    : 'Doc Fix';
  const prodMatch = rawTitle.match(/\b(DataWedge|StageNow|Enterprise\s+Browser|EMDK|EHS|Enterprise\s+Home\s+Screen)(?:\s+\d+(?:\.\d+)*)?/i);
  const normalizeProdCase = (raw) => String(raw || '')
    .replace(/\bdatawedge\b/i, 'DataWedge')
    .replace(/\bstagenow\b/i, 'StageNow')
    .replace(/\benterprise\s+browser\b/i, 'Enterprise Browser')
    .replace(/\benterprise\s+home\s+screen\b/i, 'EHS')
    .replace(/\bemdk\b/i, 'EMDK')
    .replace(/\behs\b/i, 'EHS');
  const pillText = prodMatch ? normalizeProdCase(prodMatch[0]).slice(0, 18) : (sn?.edition ? normalizeProdCase(sn.edition).slice(0, 18) : 'TechDocs');
  const rawExcerpt = String(sn?.excerpt || sn?.afterSummary || sn?.beforeSummary || sn?.after || sn?.before || 'Linked to verified team board finding.')
    .replace(/\s+/g, ' ')
    .replace(/\s*EXTRA NAME:[\s\S]*$/i, '')
    .trim();
  const excerpt = truncateWord(rawExcerpt, 38);
  const pillW = Math.max(46, Math.min(96, pillText.length * 4.8 + 12));

  const svg = makeSvgEl('svg', {
    class: 'swarm-snapshot-svg-thumb',
    viewBox: '0 0 180 72',
    role: 'img',
    'aria-label': `Evidence card preview for ${cleanTitle}`,
  }, null, doc);
  svg.appendChild(makeSvgEl('rect', { x: '1', y: '1', width: '178', height: '70', rx: '6', fill: 'var(--paper, #fffefa)', stroke: 'var(--swarm-line-ui, #aba9a4)', 'stroke-width': '1' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '1', y: '1', width: '5', height: '70', rx: '2', fill: accent }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '12', y: '9', width: String(pillW), height: '14', rx: '7', fill: softBg }, null, doc));
  svg.appendChild(makeSvgEl('text', { x: '18', y: '19', 'font-size': '7.4', 'font-weight': '700', fill: accent, 'font-family': 'var(--font-mono)' }, pillText, doc));
  svg.appendChild(makeSvgEl('text', { x: '170', y: '19', 'text-anchor': 'end', 'font-size': '7', 'font-weight': '700', fill: accent, 'font-family': 'var(--font-mono)' }, statusLbl, doc));
  svg.appendChild(makeSvgEl('text', { x: '12', y: '39', 'font-size': '8.8', 'font-weight': '700', fill: 'var(--ink, #181715)', 'font-family': 'var(--font-sans)' }, cleanTitle, doc));
  svg.appendChild(makeSvgEl('line', { x1: '12', y1: '46', x2: '168', y2: '46', stroke: 'var(--line-subtle, #d8d6d2)', 'stroke-width': '0.8' }, null, doc));
  svg.appendChild(makeSvgEl('text', { x: '12', y: '60', 'font-size': '7.1', fill: 'var(--text-muted, #585653)', 'font-family': 'var(--font-sans)' }, excerpt, doc));
  return svg;
}

const SAFE_DATA_IMAGE_THUMB_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i;

function computeMemberLastPostStats(member, messages) {
  const name = String(member?.name || '');
  const isForked = String(member?.swarm_id || '').startsWith('fork-');
  let maxSeq = isForked ? 0 : (Number(member?.last_post_seq) || 0);
  let postCount = 0;
  if (Array.isArray(messages)) {
    for (const m of messages) {
      if (m && m.agent === name && m.kind !== 'control') {
        postCount += 1;
        const s = Number(m.seq) || 0;
        if (s > maxSeq) maxSeq = s;
      }
    }
  }
  return { lastPostSeq: maxSeq, postCount };
}

export { RECORDED_SWARM_AVAILABLE, cloneRecordedSwarmBundle, matchesMemberOrNumericGroup };

const SWARM_SUBTABS = Object.freeze(['overview', 'board', 'members', 'graph']);
const LONG_POST_CHARS = 420;
const LONG_POST_LINES = 6;
const REPLAY_INTERVAL_MS = 900;
const FOLLOW_NEAR_BOTTOM_PX = 64;
const GRAPH_DRAG_THRESHOLD_PX = 4;
const GRAPH_LABEL_MAX_CHARS = 22;
const STORAGE_READ_SEQ_KEY = 'zebra_swarm_read_seq_v1';

const SEMANTIC_THREAD_META = Object.freeze({
  intake: Object.freeze({ title: 'Intake & Fetch', summary: 'Fetch official pages, verify versions, and pin SHA-256 digests.' }),
  lint: Object.freeze({ title: '10-Rule Offline Lint', summary: 'Run deterministic 10-rule official documentation checks locally.' }),
  cases: Object.freeze({ title: 'Grounded Case Analysis', summary: 'Investigate developer questions against exact-edition guides.' }),
  verify: Object.freeze({ title: 'Blind Cold Verification', summary: 'Independent fresh-context reviewers verify quotes verbatim.' }),
  synthesize: Object.freeze({ title: 'Pattern Synthesis', summary: 'Draft verified wording diffs and group cross-case patterns.' }),
});

const LEGACY_THREAD_META = Object.freeze({
  intake: Object.freeze({ title: 'Intake & Linting', summary: 'Collect public sources and run deterministic docs lint.' }),
  cases: Object.freeze({ title: 'Case Audits', summary: 'Investigate developer questions against exact-edition guides.' }),
  verify: Object.freeze({ title: 'Blind Verification', summary: 'Independent fresh-context reviewers verify quotes verbatim.' }),
  synthesize: Object.freeze({ title: 'Synthesis & Drafts', summary: 'Draft verified wording diffs and group cross-case patterns.' }),
});

const SLASH_COMMANDS = Object.freeze([
  Object.freeze({ token: '/status', desc: 'Show live run progress summary' }),
  Object.freeze({ token: '/pause', desc: 'Pause the active Swarm run' }),
  Object.freeze({ token: '/resume', desc: 'Resume a paused Swarm run' }),
  Object.freeze({ token: '/cancel', desc: 'Cancel the active Swarm run' }),
  Object.freeze({ token: '/dm ', desc: 'Send a private message: /dm @member text' }),
  Object.freeze({ token: '/model ', desc: 'Switch member model: /model @member model' }),
]);

const SWARM_ENUM_DISPLAY = Object.freeze([
  [/Treat\s+forum\s+text\s+as\s+untrusted\s+data[^.\n]*\.?/gi, ''],
  [/UNTRUSTED_FORUM_DATA/gi, 'forum text'],
  [/\bcaseId\s*=\s*[A-Za-z0-9._-]+/gi, ''],
  [/\[review-done\s+[^\]]*\]/gi, 'review complete'],
  [/\bDOC-[0-9a-f]{4,12}-\d+\b/gi, 'official guide'],
  [/\blinter\s+(?:HIGH|MEDIUM|LOW)\b/gi, 'guide check note'],
  [/\[(?:HIGH|MEDIUM|LOW)\]\s*/g, ''],
  [/\btemplate-lineage\s+spread\b/gi, 'shared source template'],
  [/\bHTTP\s+200\s+edition-bound\b/gi, 'exact edition verified'],
  [/(^|[\s(])#(\d{1,5})(?=[\s).,;:!?]|$)/g, '$1'],
  [/\b(?:ADHOC-\d+-)([0-9a-f]{4})[0-9a-f]{2,12}\b/gi, (_m, shortHex) => `Case ${String(shortHex).toUpperCase()}`],
  [/\b(?:ADHOC-real-|ADHOC-sample-|ADHOC-DW15-|ADHOC-DW-LIVE-|SHOW-)[A-Za-z0-9_-]+/gi, 'TechDocs API check'],
  [/\bF-([0-9a-f]{4})[0-9a-f]{2,12}\b/gi, (_m, shortHex) => `Case ${String(shortHex).toUpperCase()}`],
  [/\[done\]\s*Wave\s+[A-Z0-9]+\s+complete\s*[—–-]\s*/gi, 'Batch complete — '],
  [/\[done\]\s*/gi, ''],
  [/\bWave\s+[A-Z0-9]+\b/gi, 'Audit batch'],
  [/\bclean\s+live\s+waves\b/gi, 'audit batches'],
  [/\bEXACT_EDITION\b/g, 'exact edition'],
  [/\bversion-edition-mismatch\b/gi, 'version/edition mismatch'],
  [/\bPARTIAL\s+answerability\b/gi, 'partial answer'],
  [/\s*after\s+blind\s+verification\s*\+\s*paired\s+#review\s+debates;\s*writer\s+drafts\s+posted;?/gi, ' (double-checked by independent verifier; draft edits ready).'],
  [/\(cause\s+category\s+([^,)]+),\s*target\s+section\s+null,\s*edition\s+"Reported\s+([^"]+)"\)/gi, '($2 · $1)'],
  [/\(cause\s+category\s+([^,)]+),\s*target\s+section\s+([^,)]+),\s*edition\s+"Reported\s+([^"]+)"\)/gi, '($3 · #$2 · $1)'],
  [/\btarget\s+section\s+null\b/gi, 'page-level scope'],
  [/\btarget\s+section\s+returnvalues\b/gi, 'Return Values section'],
  [/\bBudget(?:\s+used)?:\s*\d+\/\d+\s*LLM\s+calls\.?/gi, ''],
  [/\bverifier-2\s+shard\b/gi, 'post-barrier peer review'],
  [/\bverifier\s+shard\b/gi, 'independent reviewers'],
  [/\bPaired\s+post-barrier\s+debate\s+for\s+([^.(]+?)\s*\(post-barrier\s+peer\s+review\)/gi, 'Peer review debate for $1'],
  [/\s*\(candidates=\d+\)/gi, ''],
  [/\bSummary\s*\(authoritative;\s*full\s*drafts\s*in\s*full\s*written\s*report\):/gi, 'Batch Summary:'],
  [/\bcause\s+category\b/gi, 'issue type'],
  [/\bquarantined\b/gi, 'held for quote check'],
  [/\bcaseId\b/gi, 'case'],
  [/\bBarrier\s+cleared\b/gi, 'Review checkpoint reached'],
  [/\bSpawning\s+writer\s+and\s+patterns\s+workers\b/gi, 'Starting draft summary'],
  [/\bUNRESOLVED\s*\(needs\s+device\s+or\s+version\s+details,\s*no\s+claims\)/gi, 'Needs device details'],
  [/\bno\s+RECEIVER_EXPORTED\s+citation\s+fabricated\b/gi, 'no unsupported Android flag claimed'],
  [/\bMAUI-family\s+claims\s+treated\s+as\s+diagnostic\s+leads\s+only\b/gi, 'MAUI notes treated as leads only'],
  [/\bReported\s+stagenow\b/gi, 'StageNow'],
  [/\bReported\s+datawedge\b/gi, 'DataWedge'],
  [/\bReported\s+enterprise\s+browser\b/gi, 'Enterprise Browser'],
  [/\bReported\s+emdk\b/gi, 'EMDK'],
  [/\bReported\s+ehs\b/gi, 'Enterprise Home Screen'],
  [/@?case-(\d+)\.\.(\d+)/gi, (_m, a, b) => `cases ${Math.min(Number(a), Number(b))}–${Math.max(Number(a), Number(b))}`],
  [/\bNuget\b/g, 'NuGet'],
  [/\bGetScanStat\b/g, 'GetScannerStatus'],
  [/\b(?:list_doc_sections|search_doc_sections|read_doc_section)\b/gi, 'official guide lookup'],
  [/\b(?:post_message|read_board|update_plan|swarm_wait|write_scratchpad|read_scratchpad)\b/gi, 'team update'],
  [/\b(?:caseDone|verifierDone|docsDone|scoutDone|patternsDone)\b/gi, 'check complete'],
  [/\brun\.writerReport\b/gi, 'summary report'],
  [/\bUNRESOLVED\s+due\s+to\s+ERROR\b/gi, 'Needs retry (connection interrupted)'],
  [/\brootCauseKey\b/gi, 'cause'],
  [/\bdefectiveAnchor\b/gi, 'guide section'],
  [/\bevidenceMatchLevel\b/gi, 'version match'],
  [/\bQUOTA_EXHAUSTED\b/gi, 'Paused: Rate Limit'],
  [/\bPARK_GUARD_CAP\b/gi, 'Paused: Unread Limit'],
  [/\bRECOVERED_AFTER_RELOAD\b/gi, 'Paused After Reload'],
  [/\bUSER_PAUSED\b/gi, 'Paused'],
  [/\bUNRESOLVED_EVIDENCE_GAP\b/gi, 'Needs device info'],
  [/\bNO_CHANGE_CANDIDATE\b/gi, 'Already Clear'],
  [/\bNO_CHANGE\b/gi, 'Already Clear'],
  [/\bDOCUMENTATION_REVIEW_CANDIDATE\b/gi, 'Suggested doc fix'],
  [/\bdocumentation review candidate\b/gi, 'suggested doc fix'],
  [/\bcross-model verifier:\s*same model\b/gi, 'double-check: same AI model'],
  [/\bstrict cause category grouping\b/gi, 'grouped by shared root cause'],
  [/\bGrounded Run Summary\b/gi, 'Summary'],
  [/\bdraft held for quote check\b/gi, 'needs manual quote check'],
  [/\badjudications\b/gi, 'reviews'],
  [/\badjudication\b/gi, 'review'],
  [/\badjudicated\b/gi, 'reviewed'],
  [/\badjudicate\b/gi, 'review'],
  [/\bverdicts\b/gi, 'AI suggestions'],
  [/\bverdict\b/gi, 'AI suggestion'],
  [/\bendpoint\b/gi, 'server URL'],
  [/\bPass-1\b/gi, 'first check'],
  [/\bRound-2\b/gi, 'peer review'],
  [/\bZebra\s+EMC\b/gi, 'Zebra TechDocs'],
  [/\bINSUFFICIENT_EVIDENCE\b/gi, 'Needs device info'],
  [/\baction\s*=\s*(?:INSUFFICIENT|Needs\s+device\s+info)\b/gi, 'needs device info'],
  [/\baction\s*=\s*(?:REVIEW_CANDIDATE|Suggested\s+Doc\s+Fix)\b/gi, 'suggested doc fix'],
  [/\baction\s*=\s*(?:Docs\s+Already\s+Clear|Already\s+Clear|NO_CHANGE)\b/gi, 'already clear'],
  [/\baction\s*=\s*/gi, ''],
  [/,?\s*reason\s*=\s*"([^"]*)"/gi, ' — $1'],
  [/,?\s*reason\s*=\s*"([^"]*)$/gi, ' — $1'],
  [/\bmaintained\s+first\s+check\s+AI\s+sugg\w*/gi, 'confirmed initial review'],
  [/\bmaintained\s+first\s+check\b/gi, 'confirmed initial review'],
  [/\bcase\(s\)/gi, 'cases'],
  [/\berror\(s\)/gi, 'errors'],
  [/\bmismatch\(es\)/gi, 'mismatches'],
  [/\bcandidate\(s\)/gi, 'candidates'],
  [/\bcontrol\(s\)/gi, 'controls'],
  [/\breviewed\s+Suggested\s+Doc\s+Fix\b/gi, 'marked as Suggested Doc Fix'],
  [/\bNot\s+insufficient\b/gi, 'Sufficient'],
  [/\binsufficient-evidence\b/gi, 'needs device info'],
  [/\binsufficient\b/gi, 'needs device info'],
  [/\bINSUFFICIENT\b/g, 'Needs device info'],
  [/\bDIRECT_AND_COMPLETE\b/gi, 'clear and complete'],
  [/\bFRAGMENTED_MULTI_PAGE\b/gi, 'spread across multiple pages'],
  [/\bTERMINOLOGY_OR_CONTRACT_CONFLICT\b/gi, 'wording mismatch'],
  [/\bGoldfish\b/gi, 'Independent reviewer'],
  [/\bcopy-pasted-return-mismatch\b/gi, 'mismatched return description'],
  [/\btype-declaration-mismatch\b/gi, 'parameter type mismatch'],
  [/\bnvidia\/[A-Za-z0-9._-]+\b/gi, 'AI model'],
  [/\bOutcome\s+A\b/gi, 'Documentation Clarity'],
  [/\bOutcome\s+B\b/gi, 'Answer Readiness'],
  [/\bSPRs?\b/gi, 'engineering ticket'],
  [/\bL1\b/g, 'support'],
]);

const RAW_DISPATCH_PROMPT_RE = /\b(?:caseId=|ADHOC-real-|list_doc_sections|search_doc_sections|read_doc_section|Treat forum text as untrusted data|caseDone|UNRESOLVED due to ERROR|rootCauseKey|run\.writerReport)\b/i;

export function formatSwarmDisplayText(text, { raw = false } = {}) {
  const s = String(text ?? '');
  if (!s) return '';
  if (raw) return s;
  // Normalize "(Fork #6)" → "(Fork from #6)" and preserve Fork labels, URLs, and code tokens verbatim
  const normalized = s.replace(/\(Fork\s+#(\d+)\)/gi, '(Fork from #$1)');
  const preserved = [];
  const masked = normalized.replace(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`]+`|https?:\/\/[^\s<>()"']+|Fork(?:ed)?\s+from\s+#\d+)/gi, (tok) => {
    const idx = preserved.push(tok) - 1;
    return `\uE000KEEP${idx}\uE001`;
  });
  let out = sanitizeVisibleDisplayText(masked);
  for (const [re, rep] of SWARM_ENUM_DISPLAY) {
    out = out.replace(re, rep);
  }
  // Collapse exact duplicate semicolon-separated phrases (e.g. repeated "forum question (...); forum question (...)")
  out = out.replace(/([^;\n]{12,160})(?:\s*;\s*\1)+/gi, '$1');
  out = out.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return out.replace(/\uE000KEEP(\d+)\uE001/g, (_m, i) => preserved[Number(i)] || '');
}

function isAutomatedCheckMember(memberOrName) {
  if (!memberOrName) return false;
  if (typeof memberOrName === 'string') {
    const clean = memberOrName.toLowerCase();
    return clean === 'scout' || clean === 'docs' || clean === 'patterns';
  }
  if (memberOrName.isAutomatedCheck === true || memberOrName.kind === 'check' || memberOrName.role === 'automated_check') {
    return true;
  }
  const n = String(memberOrName.name || '').toLowerCase();
  return n === 'scout' || n === 'docs' || n === 'patterns';
}

function resolveLinkedRunId(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const cand = snapshot.linkedRunId
    || snapshot.linked_run_id
    || snapshot.anchor?.linked_run_id
    || snapshot.anchor?.linkedRunId
    || snapshot.meta?.linked_run_id
    || snapshot.meta?.linkedRunId
    || null;
  return typeof cand === 'string' && cand.trim() ? cand.trim() : null;
}

function resolveMessageDisplayText(msg, { raw = false, devMode = false } = {}) {
  if (!msg) return '';
  if (raw) return String(msg.rawText ?? msg.text ?? '');
  if (!devMode && typeof msg.summaryText === 'string' && msg.summaryText.trim()) {
    return formatSwarmDisplayText(msg.summaryText, { raw: false });
  }
  return formatSwarmDisplayText(String(msg.text ?? ''), { raw: false });
}

function formatToolCallPlainSummary(toolName) {
  const n = String(toolName || '').trim().toLowerCase();
  if (n.includes('search_doc')) return 'Searched official TechDocs sections';
  if (n.includes('list_doc')) return 'Listed official TechDocs sections';
  if (n.includes('read_doc')) return 'Read official TechDocs excerpt';
  if (n.includes('post_message')) return 'Posted update to team board';
  if (n.includes('read_board')) return 'Checked team board updates';
  if (n.includes('scratchpad')) return 'Saved working notes';
  if (n.includes('plan')) return 'Updated review plan';
  if (n.includes('swarm_wait')) return 'Waited for team reply';
  if (n.includes('swarm')) return 'Coordinated team step';
  return 'Ran verification tool';
}

function isSwarmCompleted(snapshot) {
  const status = String(snapshot?.anchor?.status || snapshot?.status || '').toUpperCase();
  return status === 'COMPLETED';
}

function isSwarmPaused(snapshot) {
  const status = String(snapshot?.anchor?.status || snapshot?.status || '').toUpperCase();
  return status === 'PAUSED';
}

function isSwarmCancelled(snapshot) {
  const status = String(snapshot?.anchor?.status || snapshot?.status || '').toUpperCase();
  return status === 'CANCELLED';
}

function safeGoalTitle(rawTitle, rawGoal) {
  const title = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  const goal = String(rawGoal || '').replace(/\s+/g, ' ').trim();
  if (!title) return 'Swarm Verification Run';
  let cleaned = title;
  if (goal && goal.length > cleaned.length && goal.startsWith(cleaned) && /[A-Za-z0-9_]/.test(goal[cleaned.length])) {
    const lastSpace = cleaned.lastIndexOf(' ');
    if (lastSpace >= Math.floor(cleaned.length * 0.4)) {
      cleaned = cleaned.slice(0, lastSpace).replace(/[,;:\-–—/\s]+$/g, '').trim();
    }
  }
  const openIdx = cleaned.lastIndexOf('(');
  if (openIdx > 0 && cleaned.indexOf(')', openIdx) < 0) {
    cleaned = cleaned.slice(0, openIdx).replace(/[,;:\-–—/\s]+$/g, '').trim();
  }
  return cleaned || title;
}

function isSwarmTerminalStatus(snapshot = null) {
  const st = String(snapshot?.anchor?.status || snapshot?.status || '').toUpperCase();
  return st === 'COMPLETED' || st === 'INCOMPLETE' || st === 'FAILED' || st === 'CANCELLED' || st === 'STOPPED';
}

function deriveMemberState(member, snapshot = null) {
  if (!member || typeof member !== 'object') return 'waiting';
  if (member.phase === 'KILLED') return 'killed';
  if (member.stopped_reason || member.paused_for_quota) return 'stopped';
  if (isSwarmCompleted(snapshot)) {
    const isCoord = member.role === 'coordinator' || member.name === 'coordinator';
    return isCoord ? 'completed' : 'waiting';
  }
  if (isSwarmTerminalStatus(snapshot)) {
    return member.stopped_reason ? 'stopped' : 'waiting';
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
  if (st === 'waiting') return isSwarmCompleted(snapshot) ? 'Done · 0 tokens' : 'Standing by · 0 tokens';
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
  if (m === 'share') return 'Isolated Copy';
  if (m === 'branch') return 'Isolated Branch';
  return 'Read-Only View';
}

function formatKindLabel(kind, { raw = false } = {}) {
  const k = String(kind || '');
  if (raw) return k;
  if (k === 'brief') return 'Assignment';
  if (k === 'control') return 'Channel Update';
  return '';
}

function createAllSwarmBadgeSvg(size = 34, doc = globalThis.document) {
  const svg = makeSvgEl(
    'svg',
    {
      class: 'swarm-avatar-svg',
      width: String(size),
      height: String(size),
      viewBox: '0 0 16 16',
      'shape-rendering': 'crispEdges',
      'aria-hidden': 'true',
    },
    null,
    doc
  );
  // Variant A Qingzhi 2.0 archival paper + mineral printmaking inks (zero neon / Tailwind hexes)
  svg.appendChild(makeSvgEl('rect', { x: '0.5', y: '0.5', width: '15', height: '15', rx: '2', fill: '#fbfaf8', stroke: '#181715', 'stroke-width': '1' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '2', y: '2', width: '5', height: '5', fill: '#002fa7' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '9', y: '2', width: '5', height: '5', fill: '#155e4a' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '2', y: '9', width: '5', height: '5', fill: '#9e3b28' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '9', y: '9', width: '5', height: '5', fill: '#7d5612' }, null, doc));
  return svg;
}

function clearChildren(el) {
  if (!el) return;
  if (typeof el.replaceChildren === 'function') {
    el.replaceChildren();
    return;
  }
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

function clampNum(v, lo, hi, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

function safeEscapeSelector(value) {
  return String(value || '').replace(/["\\]/g, '\\$&');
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

function extractRecipientsForMessage(msg, members) {
  const targets = [];
  const seen = new Set();
  const sender = String(msg?.agent || '');
  const push = (t) => {
    const clean = String(t || '').trim().replace(/^@/, '');
    if (!clean || clean === sender || clean === 'main' || seen.has(clean)) return;
    seen.add(clean);
    targets.push(clean);
  };
  if (Array.isArray(msg?.brief_targets)) {
    for (const bt of msg.brief_targets) push(bt);
  }
  const parsed = safeParseMentions(msg?.text);
  const memberSet = new Set((members || []).map((m) => m.name));
  for (const tok of parsed.memberMentions || []) {
    if (memberSet.has(tok) || (members || []).some((m) => matchesMemberOrNumericGroup(m.name, tok))) {
      push(tok);
    }
  }
  if (parsed.mentionsAll) push('all');
  return targets.slice(0, 4);
}

function loadReadSeqMap() {
  try {
    const raw = globalThis.localStorage?.getItem?.(STORAGE_READ_SEQ_KEY);
    if (!raw) return new Map();
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return new Map();
    const m = new Map();
    for (const [k, v] of Object.entries(obj)) {
      const n = Number(v);
      if (k && Number.isFinite(n) && n >= 0) m.set(k, Math.floor(n));
    }
    return m;
  } catch {
    return new Map();
  }
}

function saveReadSeqMap(map) {
  try {
    const obj = {};
    for (const [k, v] of map.entries()) obj[k] = v;
    globalThis.localStorage?.setItem?.(STORAGE_READ_SEQ_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota/disabled errors.
  }
}

function extractOverviewSnapshots(snapshot, messages) {
  const items = [];
  const seen = new Set();
  const pushItem = (item) => {
    const key = `${item.seq || 0}|${item.title}|${item.before.slice(0, 40)}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  const explicitSnaps = [
    ...(Array.isArray(snapshot?.snapshots) ? snapshot.snapshots : []),
    ...(Array.isArray(snapshot?.meta?.snapshots) ? snapshot.meta.snapshots : []),
    ...(Array.isArray(snapshot?.evidenceSnapshots) ? snapshot.evidenceSnapshots : []),
    ...(Array.isArray(snapshot?.meta?.evidenceSnapshots) ? snapshot.meta.evidenceSnapshots : []),
  ];
  for (const sn of explicitSnaps) {
    if (!sn || typeof sn !== 'object') continue;
    const rawTitle = String(sn.title || sn.label || sn.sectionHeading || 'Evidence Diff Snapshot');
    const prodPrefix = String(sn.productEdition || '').trim();
    const titleHasProd = prodPrefix && rawTitle.toLowerCase().startsWith(prodPrefix.split(/\s+/)[0].toLowerCase());
    pushItem({
      seq: Number(sn.seq || 0) || 0,
      agent: String(sn.agent || sn.owner || 'coordinator'),
      title: prodPrefix && !titleHasProd ? `${prodPrefix} · ${rawTitle}` : rawTitle,
      beforeSummary: String(sn.beforeSummary || ''),
      afterSummary: String(sn.afterSummary || ''),
      before: String(sn.beforeExcerpt || sn.before || sn.originalExcerpt || ''),
      after: String(sn.afterExcerpt || sn.after || sn.proposedWording || sn.note || sn.summary || ''),
      excerpt: String(sn.excerpt || ''),
      kind: String(sn.kind || 'evidence_diff'),
      statusLabel: String(sn.statusLabel || ''),
      time: String(sn.time || sn.timestamp || ''),
    });
  }

  for (const m of messages || []) {
    if (m.snapshot && typeof m.snapshot === 'object') {
      pushItem({
        seq: Number(m.seq || 0) || 0,
        agent: String(m.agent || 'coordinator'),
        title: String(m.snapshot.title || m.snapshot.label || 'Evidence Diff Snapshot'),
        before: String(m.snapshot.before || m.snapshot.originalExcerpt || ''),
        after: String(m.snapshot.after || m.snapshot.proposedWording || ''),
        time: String(m.time || ''),
      });
    } else if (m.diff || (m.originalExcerpt && m.proposedWording)) {
      pushItem({
        seq: Number(m.seq || 0) || 0,
        agent: String(m.agent || 'coordinator'),
        title: String(m.diff?.sectionHeading || m.sectionHeading || 'Suggested Wording Diff'),
        before: String(m.diff?.originalExcerpt || m.originalExcerpt || ''),
        after: String(m.diff?.proposedWording || m.proposedWording || ''),
        time: String(m.time || ''),
      });
    } else if (/^Snapshot:\s*/im.test(String(m.text || ''))) {
      const line = String(m.text || '').split('\n').find((l) => /^Snapshot:\s*/i.test(l)) || '';
      pushItem({
        seq: Number(m.seq || 0) || 0,
        agent: String(m.agent || 'coordinator'),
        title: 'Evidence Snapshot',
        before: '',
        after: line.replace(/^Snapshot:\s*/i, '').trim(),
        time: String(m.time || ''),
      });
    }
  }
  return items.slice(0, 12);
}

function buildOverviewModel(snapshot, messages, members, showWatchdog) {
  const plan = snapshot?.plan && typeof snapshot.plan === 'object' ? snapshot.plan : {};
  const visibleMembers = members.filter((m) => showWatchdog || !isWatchdogMember(m));

  // Support BOTH canonical 3-key plan.json v2 (tasks: { [worker]: desc }, goal: { title, line }) AND legacy array plan.tasks
  let rawTasks = [];
  if (Array.isArray(plan.tasks)) {
    rawTasks = plan.tasks;
  } else if (plan.tasks && typeof plan.tasks === 'object') {
    rawTasks = Object.entries(plan.tasks).map(([workerName, desc], idx) => {
      const mem = members.find((x) => x.name === workerName);
      const st = mem ? deriveMemberState(mem, snapshot) : (isSwarmCompleted(snapshot) ? 'completed' : 'waiting');
      return {
        id: workerName || `task-${idx + 1}`,
        title: String(desc || workerName || `Task ${idx + 1}`),
        summary: '',
        owner: workerName,
        thread: 'Main work',
        status: st === 'working' ? 'running' : st === 'stopped' ? 'stopped' : 'done',
        seq: Number(mem?.last_post_seq || 0) || 0,
      };
    });
  }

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
            title: String(m.summaryText || m.text || `Assignment ${idx + 1}`).split('\n')[0].replace(/^@\S+\s*/, '').slice(0, 72),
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

  const terminalSnap = isSwarmTerminalStatus(snapshot);
  const runningTasks = terminalSnap
    ? []
    : tasks.filter((t) => t.status === 'running' || t.status === 'working' || t.status === 'in_progress');
  const activeWorkers = terminalSnap
    ? []
    : visibleMembers.filter((m) => m.role !== 'coordinator' && !isAutomatedCheckMember(m) && deriveMemberState(m, snapshot) === 'working');
  if (terminalSnap) {
    runningCount = 0;
  }
  const liveRunningRows = runningTasks.length
    ? runningTasks.map((t) => ({
        title: t.title,
        subtitle: t.summary || (t.owner ? `Assigned to @${t.owner}` : 'Active task'),
        owner: t.owner || 'coordinator',
        seq: t.seq,
      }))
    : activeWorkers.map((m) => ({
        title: m.current_task || (m.current_tool ? formatToolCallPlainSummary(m.current_tool) : `Active work by @${m.name}`),
        subtitle: m.applied_model || m.model ? `Model: ${formatSwarmDisplayText(m.applied_model || m.model, { raw: false })}` : 'In progress',
        owner: m.name,
        seq: Number(m.last_post_seq) || 0,
      }));

  const threadMap = new Map();
  const taskThreadById = new Map();
  const explicitThreads = Array.isArray(plan.threads) ? plan.threads : [];
  const hasSemanticV2 = explicitThreads.some((th) => Object.prototype.hasOwnProperty.call(SEMANTIC_THREAD_META, String(th?.id || '')));

  if (hasSemanticV2) {
    const hasLintThread = explicitThreads.some((x) => String(x?.id || '') === 'lint');
    const orderedIds = hasLintThread
      ? ['intake', 'lint', 'cases', 'verify', 'synthesize']
      : ['intake', 'cases', 'verify', 'synthesize'];
    for (const tid of orderedIds) {
      const explicit = explicitThreads.find((x) => String(x?.id || '') === tid);
      const defMeta = (hasLintThread ? SEMANTIC_THREAD_META[tid] : LEGACY_THREAD_META[tid]) || SEMANTIC_THREAD_META[tid];
      threadMap.set(tid, {
        id: tid,
        title: String(explicit?.title || explicit?.label || defMeta.title),
        summary: String(explicit?.summary || explicit?.goal || defMeta.summary),
        now: String(explicit?.now || explicit?.statusText || ''),
        tasks: [],
        keepWhenEmpty: Boolean(explicit && Array.isArray(explicit.tasks) && explicit.tasks.length > 0),
        explicitStatus: String(explicit?.status || '').toLowerCase(),
      });
      if (explicit && Array.isArray(explicit.taskIds)) {
        for (const taskId of explicit.taskIds) taskThreadById.set(String(taskId), tid);
      }
      if (explicit && Array.isArray(explicit.tasks)) {
        for (const st of explicit.tasks) {
          if (typeof st === 'string') {
            taskThreadById.set(st, tid);
            const matched = tasks.find((tk) => tk.id === st || tk.owner === st);
            if (matched && !threadMap.get(tid).tasks.some((ex) => ex.id === matched.id)) {
              threadMap.get(tid).tasks.push(matched);
            }
          } else if (st && typeof st === 'object') {
            threadMap.get(tid).tasks.push({
              id: String(st.id || `${tid}-${threadMap.get(tid).tasks.length + 1}`),
              title: String(st.title || st.id || 'Task'),
              summary: String(st.summary || ''),
              owner: String(st.owner || ''),
              thread: tid,
              status: String(st.status || 'pending').toLowerCase(),
              seq: Number(st.seq || 0) || 0,
            });
          }
        }
      }
    }
  } else {
    for (const th of explicitThreads) {
      const id = String(th.id || th.title || th.label || 'thread');
      threadMap.set(id, {
        id,
        title: String(th.title || th.label || id),
        summary: String(th.summary || th.goal || ''),
        now: String(th.now || th.statusText || ''),
        tasks: [],
      });
      if (Array.isArray(th.taskIds)) {
        for (const tid of th.taskIds) taskThreadById.set(String(tid), id);
      }
      if (Array.isArray(th.tasks)) {
        for (const st of th.tasks) {
          if (typeof st === 'string') {
            taskThreadById.set(st, id);
            const matched = tasks.find((tk) => tk.id === st || tk.owner === st);
            if (matched && !threadMap.get(id).tasks.some((ex) => ex.id === matched.id)) {
              threadMap.get(id).tasks.push(matched);
            }
          }
        }
      }
    }
  }

  for (const t of tasks) {
    const mappedId = taskThreadById.get(t.id) || (SEMANTIC_THREAD_META[t.thread] && hasSemanticV2 ? t.thread : null);
    const key = mappedId || t.thread || 'Other';
    if (!threadMap.has(key)) {
      const sem = SEMANTIC_THREAD_META[key];
      threadMap.set(key, {
        id: key,
        title: sem ? sem.title : key,
        summary: sem ? sem.summary : '',
        now: '',
        tasks: [],
      });
    }
    const targetThread = threadMap.get(key);
    if (!targetThread.tasks.some((existing) => existing.id === t.id)) {
      targetThread.tasks.push(t);
    }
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
  const planGoalObj = plan.goal && typeof plan.goal === 'object' ? plan.goal : null;
  const rawGoal = String(
    planGoalObj?.line || (typeof plan.goal === 'string' ? plan.goal : '') || snapshot?.goal || 'Coordinate verification steps across specialist agents on a shared board.'
  );
  const rawGoalTitle = planGoalObj?.title || plan.goalTitle || snapshot?.title || 'Swarm Verification Run';
  const snapshots = extractOverviewSnapshots(snapshot, messages);
  return {
    goalTitle: safeGoalTitle(rawGoalTitle, rawGoal),
    goalSubtitle: rawGoal,
    totalTasks: tasks.length,
    doneCount,
    runningCount: Math.max(runningCount, liveRunningRows.length),
    stoppedCount,
    liveRunningRows,
    threads,
    openThreadsCount,
    visibleMembers,
    snapshots,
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
      currentTool: String(m.current_tool || ''),
      postCount: 0,
      incomingMentions: 0,
      outgoingMentions: 0,
      isCoordinator: m.role === 'coordinator' || m.name === 'coordinator',
      isWatchdog: m.role === 'monitor',
      x: 0,
      y: 0,
      col: 0,
    });
  }
  const ensureNode = (name) => {
    if (!nodeMap.has(name)) {
      nodeMap.set(name, {
        name,
        role: name === 'user' ? 'user' : (name === 'coordinator' ? 'coordinator' : 'worker'),
        state: 'waiting',
        model: '',
        currentTool: '',
        postCount: 0,
        incomingMentions: 0,
        outgoingMentions: 0,
        isCoordinator: name === 'coordinator',
        isWatchdog: false,
        x: 0,
        y: 0,
        col: 0,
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
          if (matchesMemberOrNumericGroup(cand, rawTarget)) {
            matchedTargets.add(cand);
          }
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
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });

  // Clean layered topological columns (Coordinator → Checks → Workers → Verifiers & Writer)
  const coordNodes = nodes.filter((n) => n.isCoordinator || n.name === 'user');
  const checkNodes = nodes.filter((n) => !n.isCoordinator && n.name !== 'user' && isAutomatedCheckMember(n));
  const verifierNodes = nodes.filter((n) => !n.isCoordinator && n.name !== 'user' && (/^verifier/i.test(n.name) || n.name === 'writer'));
  const workerNodes = nodes.filter((n) => !n.isCoordinator && n.name !== 'user' && !verifierNodes.includes(n) && !checkNodes.includes(n));

  const placeColumn = (list, xPos, viewH, stepY = 58, colIndex = 0) => {
    if (!list.length) return;
    const totalH = (list.length - 1) * stepY;
    const startY = Math.max(56, Math.round(viewH / 2 - totalH / 2));
    list.forEach((n, idx) => {
      n.x = Math.round(xPos);
      n.y = Math.round(startY + idx * stepY);
      n.col = colIndex;
    });
  };

  const maxCol = Math.max(1, coordNodes.length, checkNodes.length, Math.min(8, Math.ceil(workerNodes.length / 2)), verifierNodes.length);
  const workerCols = workerNodes.length > 8 ? 2 : 1;
  const viewWidth = Math.max(920, workerCols > 1 ? 1060 : 880);
  const viewHeight = Math.max(460, maxCol * 60 + 110);

  placeColumn(coordNodes, 100, viewHeight, 72, 0);
  placeColumn(checkNodes, 290, viewHeight, 72, 1);
  if (workerCols === 2) {
    const half = Math.ceil(workerNodes.length / 2);
    placeColumn(workerNodes.slice(0, half), 490, viewHeight, 56, 2);
    placeColumn(workerNodes.slice(half), 680, viewHeight, 56, 3);
    placeColumn(verifierNodes, 890, viewHeight, 68, 4);
  } else {
    placeColumn(workerNodes, 510, viewHeight, 58, 2);
    placeColumn(verifierNodes, 740, viewHeight, 68, 3);
  }

  const edges = [...edgeMap.values()].sort((a, b) => b.weight - a.weight || b.lastSeq - a.lastSeq);
  return { nodes, edges, activePost, viewBox: { width: viewWidth, height: viewHeight } };
}

export function getMentionGraphNodeBox(node) {
  const w = Math.max(106, Math.min(204, String(node?.name || '').length * 7.8 + 30));
  const h = 40;
  return { x: node.x - w / 2, y: node.y - h / 2, w, h };
}

function segmentIntersectsPaddedBox(x0, y0, x1, y1, box, pad = 12) {
  const minX = box.x - pad;
  const maxX = box.x + box.w + pad;
  const minY = box.y - pad;
  const maxY = box.y + box.h + pad;
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const checks = [
    [-dx, x0 - minX],
    [dx, maxX - x0],
    [-dy, y0 - minY],
    [dy, maxY - y0],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function evalQuadraticBezier(p0x, p0y, cx, cy, p1x, p1y, t) {
  const u = 1 - t;
  return {
    x: u * u * p0x + 2 * u * t * cx + t * t * p1x,
    y: u * u * p0y + 2 * u * t * cy + t * t * p1y,
  };
}

function quadraticBezierIntersectsAnyBox(p0x, p0y, cx, cy, p1x, p1y, boxes, pad = 12, steps = 28) {
  let prev = { x: p0x, y: p0y };
  for (let i = 1; i <= steps; i++) {
    const cur = evalQuadraticBezier(p0x, p0y, cx, cy, p1x, p1y, i / steps);
    for (const box of boxes) {
      if (segmentIntersectsPaddedBox(prev.x, prev.y, cur.x, cur.y, box, pad)) {
        return true;
      }
    }
    prev = cur;
  }
  return false;
}

export function routeMentionGraphEdge(
  edge,
  src,
  dst,
  allNodes = [],
  { viewHeight = 460, pad = 12, pairIndex = 0, hasReverse = false } = {}
) {
  const dx = dst.x - src.x;
  const dy = dst.y - src.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const srcBox = getMentionGraphNodeBox(src);
  const dstBox = getMentionGraphNodeBox(dst);

  let startX = src.x + ux * Math.min(srcBox.w / 2, 48);
  let startY = src.y + uy * 20;
  let endX = dst.x - ux * Math.min(dstBox.w / 2, 48);
  let endY = dst.y - uy * 20;

  let nx = -uy;
  let ny = ux;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  if (Math.abs(ny) < 1e-6) {
    nx = 1;
    ny = 0;
  }

  const obstacles = allNodes
    .filter((n) => n && n.name !== src.name && n.name !== dst.name)
    .map((n) => getMentionGraphNodeBox(n));

  const defaultSign = dx >= 0 ? 1 : -1;
  const defaultMag = hasReverse ? 24 : 18;
  const defCx = (startX + endX) / 2 + nx * (defaultSign * defaultMag);
  const defCy = (startY + endY) / 2 + ny * (defaultSign * defaultMag);

  const fromCol = Number.isFinite(src.col) ? src.col : Math.round(src.x / 200);
  const toCol = Number.isFinite(dst.col) ? dst.col : Math.round(dst.x / 200);
  const spansNonAdjacent = Math.abs(toCol - fromCol) > 1;
  const straightHits = obstacles.some((box) => segmentIntersectsPaddedBox(startX, startY, endX, endY, box, pad));
  const shallowHits = quadraticBezierIntersectsAnyBox(startX, startY, defCx, defCy, endX, endY, obstacles, pad);

  let cx = defCx;
  let cy = defCy;
  let routed = false;

  if (spansNonAdjacent || straightHits || shallowHits) {
    const avgY = (src.y + dst.y) / 2;
    let prefSign;
    if (avgY < viewHeight / 2 - 4) prefSign = -1;
    else if (avgY > viewHeight / 2 + 4) prefSign = 1;
    else prefSign = dx >= 0 ? -1 : 1;

    const mags = [92, 116, 144, 176, 212, 252, 296, 344, 396];
    const laneBump = pairIndex * 56;
    let chosen = null;

    const tryMagnitudes = (padCheck, candMags) => {
      for (const baseMag of candMags) {
        for (const sgn of [prefSign, -prefSign]) {
          const sX = src.x + ux * (srcBox.w / 2);
          const sY = src.y + sgn * 10;
          const eX = dst.x - ux * (dstBox.w / 2 + 2);
          const eY = dst.y + sgn * 10;
          const baseCx = (sX + eX) / 2 + nx * (sgn * baseMag);
          const baseCy = (sY + eY) / 2 + ny * (sgn * baseMag);
          if (!quadraticBezierIntersectsAnyBox(sX, sY, baseCx, baseCy, eX, eY, obstacles, padCheck)) {
            const finalMag = baseMag + laneBump;
            const candCx = (sX + eX) / 2 + nx * (sgn * finalMag);
            const candCy = (sY + eY) / 2 + ny * (sgn * finalMag);
            if (laneBump === 0 || !quadraticBezierIntersectsAnyBox(sX, sY, candCx, candCy, eX, eY, obstacles, padCheck)) {
              return { sX, sY, eX, eY, cx: candCx, cy: candCy };
            }
            return { sX, sY, eX, eY, cx: baseCx, cy: baseCy };
          }
        }
      }
      return null;
    };

    chosen = tryMagnitudes(pad, mags);
    if (!chosen && pad > 0) {
      chosen = tryMagnitudes(0, [92, 144, 212, 296]);
    }
    if (!chosen) {
      const mag = 92 + laneBump;
      const sX = src.x + ux * (srcBox.w / 2);
      const sY = src.y + prefSign * 10;
      const eX = dst.x - ux * (dstBox.w / 2 + 2);
      const eY = dst.y + prefSign * 10;
      chosen = {
        sX,
        sY,
        eX,
        eY,
        cx: (sX + eX) / 2 + nx * (prefSign * mag),
        cy: (sY + eY) / 2 + ny * (prefSign * mag),
      };
    }

    startX = chosen.sX;
    startY = chosen.sY;
    endX = chosen.eX;
    endY = chosen.eY;
    cx = chosen.cx;
    cy = chosen.cy;
    routed = true;
  }

  // Exact quadratic Bezier midpoint at t = 0.5: 0.25*P0 + 0.5*C + 0.25*P1
  const midX = 0.25 * startX + 0.5 * cx + 0.25 * endX;
  const midY = 0.25 * startY + 0.5 * cy + 0.25 * endY;

  let minY = Math.min(startY, endY, midY);
  let maxY = Math.max(startY, endY, midY);
  const denomY = startY - 2 * cy + endY;
  if (Math.abs(denomY) > 1e-6) {
    const tExt = (startY - cy) / denomY;
    if (tExt > 0 && tExt < 1) {
      const extY = evalQuadraticBezier(startX, startY, cx, cy, endX, endY, tExt).y;
      minY = Math.min(minY, extY);
      maxY = Math.max(maxY, extY);
    }
  }

  return {
    startX,
    startY,
    cx,
    cy,
    endX,
    endY,
    midX,
    midY,
    minY,
    maxY,
    routed,
    spansNonAdjacent,
  };
}

function appendSafeDiffContainer(parent, originalText, proposedText, doc) {
  const box = makeEl('div', 'swarm-diff-block', null, doc);
  box.setAttribute('data-raw-evidence', 'true');
  const tokens = computeWordDiffTokens(String(originalText ?? ''), String(proposedText ?? ''));
  for (const tok of tokens) {
    if (tok.op === 'del') {
      box.appendChild(makeEl('del', 'swarm-diff-del', tok.text, doc));
    } else if (tok.op === 'ins') {
      box.appendChild(makeEl('ins', 'swarm-diff-ins', tok.text, doc));
    } else {
      box.appendChild(doc.createTextNode(tok.text));
    }
  }
  parent.appendChild(box);
}

function appendTokenizedMessageBody(container, text, { raw = false, onMentionClick = null, doc = globalThis.document, diff = null }) {
  const src = String(text ?? '');
  const fenceRe = /(```[\s\S]*?```|~~~[\s\S]*?~~~)/g;
  const segments = src.split(fenceRe);

  const appendInlineSegment = (parent, seg) => {
    const inlineRe = /(`[^`]+`|\[-[^\]\n]+-\]|\{\+[^\}\n]+\+\}|https?:\/\/[^\s<>()"']+|@#[a-z][a-z0-9-]*|@[a-z0-9][a-z0-9_-]*)/gi;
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
          const leadSpace = /^\s/.test(plainChunk) ? ' ' : '';
          const trailSpace = /\s$/.test(plainChunk) ? ' ' : '';
          const innerClean = formatSwarmDisplayText(plainChunk, { raw: false });
          const cleanChunk = innerClean
            ? `${leadSpace}${innerClean}${trailSpace}`
            : (leadSpace || trailSpace ? ' ' : '');
          if (cleanChunk) parent.appendChild(doc.createTextNode(cleanChunk));
        }
      }
      const token = match[0];
      if (token.startsWith('`') && token.endsWith('`')) {
        const codeEl = makeEl('code', 'swarm-inline-code', token.slice(1, -1), doc);
        codeEl.setAttribute('data-raw-evidence', 'true');
        parent.appendChild(codeEl);
      } else if (token.startsWith('[-') && token.endsWith('-]')) {
        const delText = raw ? token.slice(2, -2) : formatSwarmDisplayText(token.slice(2, -2), { raw: false });
        const del = makeEl('del', 'swarm-diff-del', delText, doc);
        del.setAttribute('data-raw-evidence', 'true');
        parent.appendChild(del);
      } else if (token.startsWith('{+') && token.endsWith('+}')) {
        const insText = raw ? token.slice(2, -2) : formatSwarmDisplayText(token.slice(2, -2), { raw: false });
        const ins = makeEl('ins', 'swarm-diff-ins', insText, doc);
        ins.setAttribute('data-raw-evidence', 'true');
        parent.appendChild(ins);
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
        const leadSpace = /^\s/.test(tail) ? ' ' : '';
        const innerTail = formatSwarmDisplayText(tail, { raw: false });
        const cleanTail = innerTail ? `${leadSpace}${innerTail}` : (leadSpace ? ' ' : '');
        if (cleanTail) parent.appendChild(doc.createTextNode(cleanTail));
      }
    }
  };

  for (const seg of segments) {
    if (!seg) continue;
    if ((seg.startsWith('```') && seg.endsWith('```')) || (seg.startsWith('~~~') && seg.endsWith('~~~'))) {
      const cleanedCode = seg.replace(/^(`{3}|~{3})[^\n]*\n?/, '').replace(/(`{3}|~{3})$/, '').trim();
      const det = makeEl('details', 'swarm-tool-pill', null, doc);
      det.appendChild(makeEl('summary', '', raw ? 'Code / structured snippet' : 'Technical snippet (click to expand)', doc));
      const bodyDiv = makeEl('div', 'swarm-tool-pill-body', cleanedCode || seg, doc);
      bodyDiv.setAttribute('data-raw-evidence', 'true');
      det.appendChild(bodyDiv);
      container.appendChild(det);
    } else {
      appendInlineSegment(container, seg);
    }
  }

  if (diff && typeof diff === 'object' && (diff.originalExcerpt || diff.proposedWording)) {
    const orig = raw ? (diff.originalExcerpt || '') : formatSwarmDisplayText(diff.originalExcerpt || '', { raw: false });
    const prop = raw ? (diff.proposedWording || '') : formatSwarmDisplayText(diff.proposedWording || '', { raw: false });
    appendSafeDiffContainer(container, orig, prop, doc);
  }
}

export function createSwarmUiController({
  rootEl,
  store = null,
  runtime = null,
  onJumpToReports = null,
  onStartNewAudit = null,
  onRunLocalSwarm = null,
  onLoadRecordedPreview = null,
  onSnapshotChange = null,
  onEscapeHandled = null,
  onRequestSiteAccess = null,
  onCaptureActiveTab = null,
  onOpenVerifierSettings = null,
  onEngineChange = null,
  onSplitChange = null,
  onDrawerWidthChange = null,
  onPopOut = null,
  getPrimaryModelLabel = null,
  getVerifierModelLabel = null,
  getEngineValue = null,
  getLinkedRun = null,
  getColorScheme = null,
  initialSplitPct = 42,
  initialDrawerWidthPx = 460,
  providerPresets = null,
  getAvailableModels = null,
  isViewActive = () => true,
  lifecycleSignal = null,
  doc = globalThis.document,
} = {}) {
  const uiState = {
    snapshot: null,
    parentSnapshotBeforeFork: null,
    readOnly: false,
    sidePanelOpen: true,
    leftPanelCollapsed: false,
    paneMaximized: false,
    mobilePane: 'swarm', // 'swarm' | 'chat'
    splitPct: clampNum(initialSplitPct, 28, 68, 42),
    drawerWidthPx: clampNum(initialDrawerWidthPx, 320, 760, 460),
    activeTab: 'overview',
    devMode: false, // Simple View (false) vs Developer / Agent Log (true)
    graphMode: 'universe', // 'universe' (3D Knowledge Universe) | 'network' (Swarm Mention Graph)
    kuLayoutMode: 'balanced', // 'balanced' | 'wide' | 'maximize'
    kuLens: 'all',
    kuZoom: 1,
    kuSelectedNodeId: null,
    showWatchdog: false,
    raw: false,
    follow: true,
    channelFilter: 'all',
    memberFilter: 'all',
    memberFilterMode: 'either', // 'either' | 'from' | 'to'
    productFilter: 'all',
    viewingAs: '__all__',
    searchQuery: '',
    membersSearchQuery: '',
    expandedPosts: new Set(),
    expandedThreads: new Set(),
    allThreadsExpanded: false,
    highlightedSeq: 0,
    focusedMember: null,
    selectedGraphNode: null,
    hoveredGraphNode: null,
    graphPanX: 0,
    graphPanY: 0,
    graphZoom: 1,
    nodePosOverrides: new Map(),
    confirmKillMember: null,
    pendingModelChoice: new Map(),
    composerChannel: 'main',
    composerDraft: '',
    acMode: null, // 'mention' | 'slash' | null
    acItems: [],
    acIndex: 0,
    acRange: null,
    menuOpen: false,
    replaySeq: 0,
    replayLive: true,
    replayPlaying: false,
    shortcutsOpen: false,
    drawerRawJson: false,
    overlay: null,
    channelsDrawerOpen: false,
    channelsCache: [],
    channelsSelectedMember: '',
    ganttSelectedSpanId: '',
    feedbackText: '',
    feedbackTone: 'neutral',
    localConvoNotes: [],
    userLastReadSeqBySwarm: loadReadSeqMap(),
  };

  let activeStore = store;
  let replayTimer = null;
  let swarmKuCanvasCtrl = null;
  let keydownBound = false;
  let docClickBound = false;
  let disposed = false;
  let shellMounted = false;
  const abortCtrl = new AbortController();

  // Persistent DOM handles (mounted once, patched incrementally)
  let refs = null;
  let boardShellMounted = false;
  let boardFeedNodes = new Map(); // seq → { el, sig }
  let boardUnreadNode = null;
  let membersSearchInputRef = null;
  let lastOverlayOpener = null;
  let activeGraphDrag = null;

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
    patchAll();
  };

  const getCurrentSwarmId = () => uiState.snapshot?.anchor?.swarm_id || '';
  const getCurrentMessages = () => normalizeMessagesList(uiState.snapshot);
  const getCurrentMembers = () => normalizeMembersList(uiState.snapshot);
  const getEffReadOnly = () => Boolean(uiState.readOnly || uiState.snapshot?.readOnly || uiState.snapshot?.read_only);

  const ensureInitialReadSeq = (snapshot, messages) => {
    const sid = snapshot?.anchor?.swarm_id;
    if (!sid) return;
    if (uiState.userLastReadSeqBySwarm.has(sid)) return;
    const head = getHeadSeq(snapshot, messages);
    const ro = Boolean(snapshot?.readOnly || snapshot?.read_only);
    const initVal = (ro && isSwarmCompleted(snapshot)) ? head : 0;
    uiState.userLastReadSeqBySwarm.set(sid, initVal);
  };

  const getUserLastReadSeq = (snapshot, messages) => {
    const sid = snapshot?.anchor?.swarm_id;
    if (!sid) return 0;
    ensureInitialReadSeq(snapshot, messages);
    return uiState.userLastReadSeqBySwarm.get(sid) ?? 0;
  };

  const setUserLastReadSeq = (swarmId, seq) => {
    if (!swarmId) return;
    const n = Math.max(0, Math.floor(Number(seq) || 0));
    uiState.userLastReadSeqBySwarm.set(swarmId, n);
    saveReadSeqMap(uiState.userLastReadSeqBySwarm);
  };

  const getEffectiveScheme = () => {
    const raw = typeof getColorScheme === 'function' ? getColorScheme() : (doc?.documentElement?.dataset?.scheme || 'light');
    if (raw === 'dark') return 'dark';
    if (raw === 'system') {
      try {
        return globalThis.window?.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      } catch {
        return 'light';
      }
    }
    return 'light';
  };

  const messageMatchesMemberFilter = (m, target, mode, members) => {
    if (!target || target === 'all') return true;
    const isFrom = m.agent === target;
    let isTo = false;
    if (Array.isArray(m.brief_targets) && m.brief_targets.includes(target)) {
      isTo = true;
    } else {
      const parsed = safeParseMentions(m.text);
      if (parsed.mentionsAll && target !== m.agent) {
        isTo = true;
      } else {
        for (const tok of parsed.memberMentions || []) {
          if (tok === target || matchesMemberOrNumericGroup(target, tok)) {
            isTo = true;
            break;
          }
        }
      }
    }
    if (mode === 'from') return isFrom;
    if (mode === 'to') return isTo;
    return isFrom || isTo;
  };

  const messageMatchesProductFilter = (m, prod) => {
    if (!prod || prod === 'all') return true;
    const hay = `${m.summaryText || ''} ${m.text || ''} ${m.agent || ''}`.toLowerCase();
    if (prod === 'datawedge') return hay.includes('datawedge') || hay.includes('softscan') || hay.includes('dw-');
    if (prod === 'stagenow') return hay.includes('stagenow') || hay.includes('filemgr') || hay.includes('sn-');
    if (prod === 'enterprise-browser') return hay.includes('enterprise browser') || hay.includes('enterprise-browser') || hay.includes('buttonbar') || hay.includes('eb-');
    if (prod === 'ehs') return hay.includes('home screen') || hay.includes('ehs');
    if (prod === 'emdk') return hay.includes('emdk') || hay.includes('xamarin') || hay.includes('maui');
    return true;
  };

  const getVisibleBoardMessages = (messages, members, channelRegistry) => {
    const watchdogNames = new Set(members.filter(isWatchdogMember).map((m) => m.name));
    const viewerMember = uiState.viewingAs !== '__all__'
      ? members.find((m) => m.name === uiState.viewingAs) || null
      : null;
    const q = uiState.searchQuery.trim().toLowerCase();
    const ctx = {
      messages,
      members,
      channelRegistry,
      activeReviewPairs: uiState.snapshot?.meta?.activeReviewPairs || null,
    };
    return messages.filter((m) => {
      if (!uiState.showWatchdog && watchdogNames.has(m.agent)) return false;
      if (viewerMember && !safeSeesMessage(ctx, viewerMember, m)) return false;
      if (uiState.channelFilter !== 'all') {
        const ch = m.channel || 'main';
        if (ch !== uiState.channelFilter) return false;
      }
      if (uiState.memberFilter !== 'all' && !messageMatchesMemberFilter(m, uiState.memberFilter, uiState.memberFilterMode, members)) {
        return false;
      }
      if (uiState.productFilter !== 'all' && !messageMatchesProductFilter(m, uiState.productFilter)) {
        return false;
      }
      if (q) {
        const hay = `#${m.seq} ${m.agent || ''} ${m.channel || 'main'} ${m.summaryText || ''} ${m.text || ''}`.toLowerCase();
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

  const getMemberPartitions = (memberName) => {
    const parts = [{ key: memberName, label: 'Main' }];
    const metaParts = uiState.snapshot?.meta?.transcriptPartitions?.[memberName];
    if (Array.isArray(metaParts)) {
      for (const p of metaParts) {
        if (typeof p === 'string' && p && p !== memberName) {
          const short = p.startsWith(`${memberName}::`)
            ? p.slice(memberName.length + 2).replace(/::blind$/i, ' Blind').replace(/::review$/i, ' Review').replace(/::/g, ' · ')
            : p;
          if (!parts.some((x) => x.key === p)) parts.push({ key: p, label: short });
        }
      }
    }
    const memberObj = getCurrentMembers().find((m) => m.name === memberName);
    const assignedCases = Array.isArray(memberObj?.assigned_cases) ? memberObj.assigned_cases : [];
    if (memberObj?.role === 'verifier' || String(memberName).startsWith('verifier')) {
      for (const cid of assignedCases) {
        const blindKey = `${memberName}::${cid}::blind`;
        const reviewKey = `${memberName}::${cid}::review`;
        if (!parts.some((x) => x.key === blindKey)) parts.push({ key: blindKey, label: `${cid} Blind` });
        if (!parts.some((x) => x.key === reviewKey)) parts.push({ key: reviewKey, label: `${cid} Review` });
      }
    }
    return parts;
  };

  const unwrapScratchpadData = (raw) => {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw, 'data')) {
      return raw.data;
    }
    return raw;
  };

  const loadDrawerData = async (memberName, partitionKey) => {
    const swarmId = getCurrentSwarmId();
    if (!swarmId || !activeStore) return;
    let turns = [];
    let scratchpad = null;
    let feedback = '';
    if (activeStore.getTranscript) {
      try {
        const res = await activeStore.getTranscript(swarmId, partitionKey || memberName);
        turns = Array.isArray(res) ? res : [];
      } catch (err) {
        feedback = `Could not load transcript: ${err?.message || 'Unknown error'}`;
      }
    }
    if (activeStore.getScratchpad) {
      try {
        const keyParts = String(partitionKey || memberName).split('::');
        const scratchKey = keyParts.length >= 2 ? `${keyParts[0]}::${keyParts[1]}` : memberName;
        const rawPad = await activeStore.getScratchpad(swarmId, scratchKey);
        scratchpad = unwrapScratchpadData(rawPad);
      } catch {
        scratchpad = null;
      }
    }
    if (uiState.overlay && uiState.overlay.memberName === memberName && (uiState.overlay.partitionKey || memberName) === (partitionKey || memberName)) {
      uiState.overlay.turns = turns;
      uiState.overlay.scratchpad = scratchpad;
      uiState.overlay.loading = false;
      if (feedback) uiState.overlay.feedback = feedback;
      patchOverlay();
    }
  };

  const closeOverflowMenu = ({ returnFocus = false } = {}) => {
    if (!uiState.menuOpen) return false;
    uiState.menuOpen = false;
    patchHeader();
    if (returnFocus) refs?.menuTrigger?.focus?.();
    return true;
  };

  const closeAutocomplete = () => {
    if (!uiState.acMode) return false;
    uiState.acMode = null;
    uiState.acItems = [];
    uiState.acIndex = 0;
    uiState.acRange = null;
    patchAutocomplete();
    return true;
  };

  const handleExportBundle = () => {
    if (!uiState.snapshot) return null;
    const bundle = exportSwarmBundle(uiState.snapshot);
    const json = JSON.stringify(bundle, null, 2);
    const fileName = `zebra-swarm-${String(getCurrentSwarmId() || 'bundle').slice(0, 16)}.json`;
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
      setFeedback('Exported 5-file Swarm bundle (swarm.json, board.jsonl, members.json, plan.json, view.json).', 'ok');
    } catch {
      setFeedback('Prepared 5-file Swarm bundle export.', 'ok');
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
          applyNewSnapshot(loaded, { forceReadOnly: true });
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
      return null;
    }
    if (typeof onLoadRecordedPreview === 'function') {
      return onLoadRecordedPreview();
    }
    const bundle = cloneRecordedSwarmBundle();
    if (!bundle) {
      setFeedback('Recorded Swarm bundle is unavailable.', 'neutral');
      return null;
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
      uiState.feedbackText = '';
      applyNewSnapshot(loaded, { forceReadOnly: true });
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

  const applyNewSnapshot = (snapshot, { forceReadOnly = false } = {}) => {
    const prevId = getCurrentSwarmId();
    uiState.snapshot = snapshot || null;
    const nextId = getCurrentSwarmId();
    if (prevId !== nextId) {
      uiState.nodePosOverrides.clear();
      boardFeedNodes.clear();
      if (refs?.boardFeed) clearChildren(refs.boardFeed);
      boardUnreadNode = null;
      uiState.expandedPosts.clear();
      uiState.expandedThreads.clear();
      uiState.localConvoNotes = [];
    }
    uiState.readOnly = Boolean(forceReadOnly || snapshot?.readOnly || snapshot?.read_only);
    const messages = getCurrentMessages();
    if (uiState.snapshot) ensureInitialReadSeq(uiState.snapshot, messages);
    const headSeq = getHeadSeq(uiState.snapshot, messages);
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
    patchAll();
  };

  const jumpToBoardSeq = (seq) => {
    const n = Number(seq) || 0;
    uiState.sidePanelOpen = true;
    uiState.activeTab = 'board';
    if (n > 0) {
      uiState.highlightedSeq = n;
      uiState.channelFilter = 'all';
      uiState.memberFilter = 'all';
    }
    patchAll();
    if (n > 0) {
      const target = rootEl?.querySelector?.(`#swarm-msg-${n}`);
      target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }
  };

  const focusMemberInTab = (memberName) => {
    uiState.sidePanelOpen = true;
    uiState.focusedMember = memberName || null;
    uiState.activeTab = 'members';
    patchAll();
    if (memberName) {
      const card = rootEl?.querySelector?.(`[data-member="${safeEscapeSelector(memberName)}"]`);
      card?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const openRenameModal = (openerEl = null) => {
    if (!uiState.snapshot || getEffReadOnly()) return;
    lastOverlayOpener = openerEl || doc?.activeElement || null;
    uiState.overlay = {
      type: 'rename',
      titleDraft: String(uiState.snapshot.title || ''),
      feedback: '',
    };
    patchOverlay();
    refs?.overlayHost?.querySelector?.('#swarm-rename-input')?.focus?.();
  };

  const openAddWorkerModal = (openerEl = null) => {
    if (!uiState.snapshot || getEffReadOnly()) return;
    lastOverlayOpener = openerEl || doc?.activeElement || null;
    uiState.overlay = {
      type: 'add_worker',
      name: '',
      role: 'worker',
      brief: '',
      n: '1',
      tasksText: '',
      workspace: 'inherit',
      model: '',
      feedback: '',
    };
    patchOverlay();
    refs?.overlayHost?.querySelector?.('#swarm-add-worker-name')?.focus?.();
  };

  const openBulkModelModal = (openerEl = null) => {
    if (!uiState.snapshot || getEffReadOnly()) return;
    lastOverlayOpener = openerEl || doc?.activeElement || null;
    const modelOpts = collectModelOptions(getCurrentMembers()[0] || {});
    uiState.overlay = {
      type: 'bulk_model',
      target: 'all',
      modelKey: modelOpts[0]?.key || '',
      feedback: '',
    };
    patchOverlay();
    refs?.overlayHost?.querySelector?.('#swarm-bulk-model-target')?.focus?.();
  };

  const invokeChannelOp = async (channelArgs) => {
    const swarmId = getCurrentSwarmId();
    if (!swarmId) return { ok: false, errorCode: 'NO_SWARM', error: 'No Swarm run loaded.' };
    if (typeof runtime?.manageChannel === 'function') {
      return runtime.manageChannel(swarmId, channelArgs);
    }
    if (activeStore) {
      return executeSwarmTool(
        { store: activeStore, swarmId, caller: 'coordinator' },
        'swarm',
        { action: 'channel', ...channelArgs }
      );
    }
    return { ok: false, errorCode: 'RUNTIME_UNAVAILABLE', error: 'Channel manager runtime is unavailable.' };
  };

  const refreshChannelList = async () => {
    const res = await invokeChannelOp({ op: 'list' });
    if (res?.ok && Array.isArray(res.data?.channels)) {
      uiState.channelsCache = res.data.channels;
    }
    return res;
  };

  const handleForkFromSeq = async (seqNum) => {
    const swarmId = getCurrentSwarmId();
    if (!swarmId || !uiState.snapshot) {
      setFeedback('Load a Swarm run before forking from a checkpoint.', 'danger');
      return null;
    }
    let res;
    try {
      if (typeof runtime?.forkSwarmFromCheckpoint === 'function') {
        res = await runtime.forkSwarmFromCheckpoint(swarmId, seqNum);
      } else {
        const forked = forkSwarmSnapshotFromCheckpoint(uiState.snapshot, seqNum);
        if (!forked.ok) {
          res = forked;
        } else if (activeStore?.importSwarmDirect) {
          const fsSnap = forked.data.snapshot;
          const wr = await activeStore.importSwarmDirect({
            swarmRow: {
              ...fsSnap.anchor,
              title: fsSnap.title,
              goal: fsSnap.goal,
              status: 'paused',
              head_seq: fsSnap.head_seq,
              read_only: false,
              created_at: fsSnap.created_at,
              updated_at: fsSnap.updated_at,
            },
            messages: fsSnap.messages,
            members: fsSnap.members,
            plan: fsSnap.plan,
            metaRows: [
              { swarm_id: fsSnap.swarm_id, key: 'channelRegistry', value: fsSnap.meta.channelRegistry },
              { swarm_id: fsSnap.swarm_id, key: 'forkedFrom', value: fsSnap.meta.forkedFrom },
              { swarm_id: fsSnap.swarm_id, key: 'viewSummary', value: fsSnap.meta.viewSummary },
              { swarm_id: fsSnap.swarm_id, key: 'pausedByUser', value: true },
              { swarm_id: fsSnap.swarm_id, key: 'lastNonMonitorSeq', value: fsSnap.head_seq },
              { swarm_id: fsSnap.swarm_id, key: 'executionSpans', value: fsSnap.meta.executionSpans || [] },
            ],
          });
          res = wr?.ok ? forked : wr;
        } else {
          res = forked;
        }
      }
    } catch (err) {
      res = { ok: false, error: err?.message || 'Checkpoint fork failed.' };
    }
    if (!res?.ok) {
      setFeedback(`Fork blocked: ${res?.error || res?.errorCode || 'Could not fork checkpoint.'}`, 'danger');
      return res;
    }
    const newSnap = res.data?.snapshot;
    if (newSnap) {
      uiState.parentSnapshotBeforeFork = uiState.snapshot;
      applyNewSnapshot(newSnap, { forceReadOnly: false });
      setFeedback(`Forked into new isolated Swarm session from post #${seqNum}.`, 'ok');
    }
    return res;
  };

  const openMemberDrawer = (memberName, { initialTab = 'all', openerEl = null } = {}) => {
    if (!memberName) return;
    lastOverlayOpener = openerEl || doc?.activeElement || null;
    const partitions = getMemberPartitions(memberName);
    const defaultPart = partitions[0]?.key || memberName;
    uiState.overlay = {
      type: initialTab === 'transcript' ? 'transcript' : 'drawer',
      memberName,
      partitionKey: defaultPart,
      partitions,
      turns: [],
      scratchpad: null,
      loading: Boolean(activeStore?.getTranscript || activeStore?.getScratchpad),
      dmDraft: '',
      feedback: '',
    };
    patchOverlay();
    loadDrawerData(memberName, defaultPart);
    const firstFocusable = rootEl?.querySelector?.('#swarm-member-drawer button, #swarm-transcript-drawer button');
    firstFocusable?.focus?.();
  };

  const openTranscriptDrawer = (memberName) => openMemberDrawer(memberName, { initialTab: 'transcript' });

  const openDmModal = (memberName) => {
    if (!memberName || getEffReadOnly()) return;
    lastOverlayOpener = doc?.activeElement || null;
    uiState.overlay = { type: 'dm', memberName, dmDraft: '', feedback: '' };
    patchOverlay();
    rootEl?.querySelector?.('#swarm-dm-textarea')?.focus?.();
  };

  const closeActiveOverlay = () => {
    if (uiState.menuOpen) {
      return closeOverflowMenu({ returnFocus: true });
    }
    if (uiState.acMode) {
      return closeAutocomplete();
    }
    if (uiState.hoveredGraphNode) {
      uiState.hoveredGraphNode = null;
      patchGraphTooltip();
      return true;
    }
    if (uiState.overlay) {
      const returnTo = lastOverlayOpener;
      lastOverlayOpener = null;
      uiState.overlay = null;
      patchOverlay();
      returnTo?.focus?.();
      return true;
    }
    if (uiState.paneMaximized) {
      uiState.paneMaximized = false;
      patchWorkbenchSplit();
      return true;
    }
    if (uiState.shortcutsOpen) {
      uiState.shortcutsOpen = false;
      patchShortcuts();
      refs?.menuTrigger?.focus?.();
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
      patchAll();
      return;
    }
    const clamped = Math.max(1, Math.min(headSeq, Math.floor(Number(nextSeq) || 1)));
    uiState.replaySeq = clamped;
    uiState.replayLive = clamped >= headSeq;
    if (uiState.replayLive) stopReplayTimer();
    patchAll();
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
    patchAll();
  };

  const toggleReplayPlay = () => {
    const headSeq = getHeadSeq(uiState.snapshot);
    if (headSeq === 0) return;
    if (uiState.replayPlaying) {
      stopReplayTimer();
      patchGraph();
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
        patchAll();
        return;
      }
      uiState.replaySeq += 1;
      patchAll();
    }, REPLAY_INTERVAL_MS);
    patchGraph();
  };

  // ---------- Composer Autocomplete (@mentions & /actions) ----------

  const computeAutocomplete = (value, caretPos) => {
    const text = String(value ?? '');
    const caret = Number.isFinite(caretPos) ? Math.max(0, Math.min(text.length, caretPos)) : text.length;
    const prefix = text.slice(0, caret);

    if (prefix.startsWith('/') && !prefix.includes('\n')) {
      const q = prefix.toLowerCase();
      if (!prefix.includes(' ')) {
        const items = SLASH_COMMANDS.filter((c) => c.token.toLowerCase().startsWith(q));
        if (items.length) {
          return { mode: 'slash', items, range: { start: 0, end: caret } };
        }
      }
    }

    const match = /(^|\s)@([a-z0-9_-]*)$/i.exec(prefix);
    if (match) {
      const query = String(match[2] || '').toLowerCase();
      const members = getCurrentMembers().filter((m) => m.phase !== 'KILLED');
      const candidates = [];
      const seen = new Set();
      const addCand = (name, desc) => {
        if (!name || name === 'main' || name === 'user' || seen.has(name)) return;
        if (query && !name.toLowerCase().startsWith(query)) return;
        seen.add(name);
        candidates.push({ token: `@${name}`, desc });
      };
      addCand('coordinator', 'Direct the lead coordinator');
      addCand('all', 'Broadcast to eligible team members');
      for (const m of members) {
        addCand(m.name, formatMemberStatusLabel(m, { raw: false, snapshot: uiState.snapshot }));
      }
      if (candidates.length) {
        return {
          mode: 'mention',
          items: candidates.slice(0, 10),
          range: { start: caret - query.length - 1, end: caret },
        };
      }
    }
    return null;
  };

  const applyAutocompleteItem = (item) => {
    if (!item || !refs?.composerInput || !uiState.acRange) return;
    const text = String(uiState.composerDraft || refs.composerInput.value || '');
    const before = text.slice(0, uiState.acRange.start);
    const after = text.slice(uiState.acRange.end);
    const insert = item.token.endsWith(' ') ? item.token : `${item.token} `;
    const next = `${before}${insert}${after}`;
    uiState.composerDraft = next;
    refs.composerInput.value = next;
    const newCaret = before.length + insert.length;
    refs.composerInput.setSelectionRange?.(newCaret, newCaret);
    refs.composerInput.focus?.();
    closeAutocomplete();
  };

  const patchAutocomplete = () => {
    if (!refs?.acBox) return;
    clearChildren(refs.acBox);
    if (!uiState.acMode || !uiState.acItems.length) {
      refs.acBox.hidden = true;
      refs.composerInput?.setAttribute?.('aria-expanded', 'false');
      return;
    }
    refs.acBox.hidden = false;
    refs.composerInput?.setAttribute?.('aria-expanded', 'true');
    uiState.acItems.forEach((item, idx) => {
      const btn = makeEl('button', 'swarm-ac-item', null, doc);
      btn.type = 'button';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === uiState.acIndex));
      btn.appendChild(makeEl('span', 'swarm-ac-token', item.token, doc));
      btn.appendChild(makeEl('span', 'swarm-ac-desc', item.desc, doc));
      btn.addEventListener('click', () => applyAutocompleteItem(item));
      refs.acBox.appendChild(btn);
    });
  };

  const executeComposerSubmit = async () => {
    const readOnly = getEffReadOnly();
    if (readOnly) return;
    const text = String(uiState.composerDraft || refs?.composerInput?.value || '').trim();
    const swarmId = getCurrentSwarmId();
    if (!text) return;

    // Handle slash actions first
    if (text.startsWith('/')) {
      const parts = text.split(/\s+/);
      const cmd = parts[0].toLowerCase();
      if (cmd === '/status') {
        const model = buildOverviewModel(uiState.snapshot, getCurrentMessages(), getCurrentMembers(), uiState.showWatchdog);
        uiState.localConvoNotes.push({ id: `note-${Date.now()}`, agent: 'coordinator', text: `Status: ${model.doneCount} of ${model.totalTasks} tasks done · ${model.liveRunningRows.length} running.` });
        uiState.composerDraft = '';
        if (refs?.composerInput) refs.composerInput.value = '';
        closeAutocomplete();
        patchConversation();
        return;
      }
      if (!swarmId) {
        setFeedback('Start or open a live Swarm run before using slash commands.', 'warn');
        return;
      }
      try {
        if (cmd === '/pause') {
          if (typeof runtime?.pauseSwarm !== 'function') {
            setFeedback('Could not pause Swarm — runtime unavailable.', 'danger');
            return;
          }
          const res = await runtime.pauseSwarm(swarmId);
          if (!res?.ok) {
            setFeedback(res?.error || res?.errorCode || 'Could not pause active Swarm.', 'danger');
            return;
          }
          setFeedback('Paused active Swarm.', 'ok');
        } else if (cmd === '/resume') {
          if (typeof runtime?.resumeSwarm !== 'function') {
            setFeedback('Could not resume Swarm — runtime unavailable.', 'danger');
            return;
          }
          const res = await runtime.resumeSwarm(swarmId);
          if (!res?.ok) {
            setFeedback(res?.error || res?.errorCode || 'Could not resume Swarm.', 'danger');
            return;
          }
          setFeedback('Resumed Swarm.', 'ok');
        } else if (cmd === '/cancel') {
          if (typeof runtime?.cancelSwarm !== 'function') {
            setFeedback('Could not cancel Swarm — runtime unavailable.', 'danger');
            return;
          }
          const res = await runtime.cancelSwarm(swarmId);
          if (!res?.ok) {
            setFeedback(res?.error || res?.errorCode || 'Could not cancel Swarm.', 'danger');
            return;
          }
          setFeedback('Cancelled active Swarm.', 'ok');
        } else if (cmd === '/dm') {
          const target = String(parts[1] || '').replace(/^@/, '');
          const body = text.slice(parts[0].length).trim().slice(String(parts[1] || '').length).trim();
          if (!target || !body) {
            setFeedback('Usage: /dm @member message', 'danger');
            return;
          }
          const res = await runtime?.sendDirectMessage?.({ swarmId, memberName: target, text: body });
          if (res && res.ok === false) {
            setFeedback(res.error || 'Could not send private message.', 'danger');
            return;
          }
          uiState.localConvoNotes.push({ id: `dm-${Date.now()}`, agent: 'dm', target, text: body });
          setFeedback(`Sent private message to @${target}.`, 'ok');
        } else if (cmd === '/model') {
          const target = String(parts[1] || '').replace(/^@/, '');
          const modelName = parts.slice(2).join(' ').trim();
          if (!target || !modelName) {
            setFeedback('Usage: /model @member model-name', 'danger');
            return;
          }
          const res = await runtime?.switchMemberModel?.({ swarmId, name: target, model: modelName });
          if (res && res.ok === false) {
            setFeedback(res.error || 'Could not switch model.', 'danger');
            return;
          }
          setFeedback(`Switched @${target} to ${modelName}.`, 'ok');
        } else {
          setFeedback(`Unknown command: ${cmd}. Try /status, /pause, /resume, /cancel, /dm, or /model.`, 'danger');
          return;
        }
        uiState.composerDraft = '';
        if (refs?.composerInput) refs.composerInput.value = '';
        closeAutocomplete();
        if (activeStore?.getSnapshot) {
          const refreshed = await activeStore.getSnapshot(swarmId);
          if (refreshed) applyNewSnapshot(refreshed);
        }
        patchConversation();
      } catch (err) {
        setFeedback(`Command failed: ${err?.message || 'Unknown error'}`, 'danger');
      }
      return;
    }

    if (!swarmId) return;
    try {
      if (runtime?.sendUserMessage) {
        const res = await runtime.sendUserMessage({ swarmId, text, channel: uiState.composerChannel });
        if (res && res.ok === false) {
          setFeedback(res.error || 'Could not send message.', 'danger');
          return;
        }
      } else if (activeStore?.appendMessage) {
        // Store plain posts with kind: '' (never 'post')
        const res = await activeStore.appendMessage(swarmId, {
          agent: 'user',
          text,
          channel: uiState.composerChannel,
          kind: '',
        });
        if (res && res.ok === false) {
          setFeedback(res.error || 'Could not send message.', 'danger');
          return;
        }
      }
      uiState.composerDraft = '';
      if (refs?.composerInput) refs.composerInput.value = '';
      closeAutocomplete();
      if (activeStore?.getSnapshot) {
        const refreshed = await activeStore.getSnapshot(swarmId);
        if (refreshed) applyNewSnapshot(refreshed);
      }
      setFeedback('Posted message to board.', 'ok');
    } catch (err) {
      setFeedback(`Send failed: ${err?.message || 'Unknown error'}`, 'danger');
    }
  };

  // ---------- SVG Builders ----------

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
      svg.appendChild(makeSvgEl('circle', { cx: '12', cy: '12', r: '10', fill: 'var(--status-ok)', stroke: 'var(--status-ok)', 'stroke-width': '1.5' }, null, doc));
      svg.appendChild(makeSvgEl('path', { d: 'M7.5 12.2l3 3 6-6.4', fill: 'none', stroke: 'var(--paper)', 'stroke-width': '2.3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, null, doc));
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
    const svg = makeSvgEl('svg', { class: 'swarm-seg-bar-svg', viewBox: `0 0 ${w} 6`, 'aria-hidden': 'true' }, null, doc);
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
    pushSeg(running, 'var(--status-info)');
    pushSeg(stopped, 'var(--status-warn)');
    return svg;
  };

  // ---------- One-Time Shell Mount ----------

  const mountShell = () => {
    if (!rootEl || shellMounted) return;
    clearChildren(rootEl);

    const mobileSwitcher = makeEl('div', 'swarm-mobile-switcher', null, doc);
    mobileSwitcher.id = 'swarm-mobile-switcher';
    mobileSwitcher.setAttribute('role', 'tablist');
    mobileSwitcher.setAttribute('aria-label', 'Mobile workspace pane');
    const mobileSwarmBtn = makeEl('button', 'swarm-mobile-tab-btn', 'Swarm', doc);
    mobileSwarmBtn.id = 'swarm-mobile-tab-swarm';
    mobileSwarmBtn.type = 'button';
    mobileSwarmBtn.setAttribute('role', 'tab');
    mobileSwarmBtn.setAttribute('aria-selected', String(uiState.mobilePane === 'swarm'));
    mobileSwarmBtn.addEventListener('click', () => {
      uiState.mobilePane = 'swarm';
      patchWorkbenchSplit();
    });
    const mobileChatBtn = makeEl('button', 'swarm-mobile-tab-btn', 'Chat', doc);
    mobileChatBtn.id = 'swarm-mobile-tab-chat';
    mobileChatBtn.type = 'button';
    mobileChatBtn.setAttribute('role', 'tab');
    mobileChatBtn.setAttribute('aria-selected', String(uiState.mobilePane === 'chat'));
    mobileChatBtn.addEventListener('click', () => {
      uiState.mobilePane = 'chat';
      patchWorkbenchSplit();
    });
    mobileSwitcher.appendChild(mobileSwarmBtn);
    mobileSwitcher.appendChild(mobileChatBtn);
    rootEl.appendChild(mobileSwitcher);

    const workbench = makeEl('div', 'swarm-workbench', null, doc);
    workbench.id = 'swarm-workbench';
    workbench.setAttribute('data-side-collapsed', String(!uiState.sidePanelOpen));
    workbench.setAttribute('data-left-collapsed', String(uiState.leftPanelCollapsed));
    workbench.setAttribute('data-mobile-pane', uiState.mobilePane);
    workbench.style?.setProperty?.('--swarm-split-pct', String(uiState.splitPct));

    // ===== LEFT PANE: CONVERSATION + COMPOSER =====
    const convoPane = makeEl('section', 'swarm-conversation-pane', null, doc);
    convoPane.id = 'swarm-conversation-pane';
    convoPane.setAttribute('aria-label', 'Coordinator conversation');

    const convoBar = makeEl('div', 'swarm-pane-bar', null, doc);
    convoBar.appendChild(makeEl('span', 'swarm-pane-bar-title', 'Conversation', doc));
    convoPane.appendChild(convoBar);

    const convoStream = makeEl('div', 'swarm-convo-stream', null, doc);
    convoStream.id = 'swarm-convo-stream';
    convoStream.setAttribute('role', 'log');
    convoStream.setAttribute('aria-live', 'polite');
    convoPane.appendChild(convoStream);

    const convoActions = makeEl('div', 'swarm-convo-actions-row', null, doc);
    const openUiBtn = makeEl('button', 'swarm-composer-pill', null, doc);
    openUiBtn.id = 'swarm-btn-open-ui';
    openUiBtn.type = 'button';
    openUiBtn.hidden = uiState.sidePanelOpen;
    openUiBtn.setAttribute('aria-expanded', String(uiState.sidePanelOpen));
    openUiBtn.setAttribute('aria-controls', 'swarm-side-panel');
    openUiBtn.appendChild(createPixelBeeSvg('coordinator', 16, doc));
    const openUiLabel = makeEl('span', '', 'Open Swarm UI', doc);
    openUiBtn.appendChild(openUiLabel);
    openUiBtn.addEventListener('click', () => {
      uiState.sidePanelOpen = true;
      patchWorkbenchSplit();
    });
    convoActions.appendChild(openUiBtn);
    const convoMeta = makeEl('span', 'swarm-convo-meta-line', '', doc);
    convoMeta.id = 'swarm-convo-meta';
    convoActions.appendChild(convoMeta);
    convoPane.appendChild(convoActions);

    // Rounded Composer
    const composer = makeEl('form', 'swarm-composer', null, doc);
    composer.id = 'swarm-composer-form';

    const quickChipsRow = makeEl('div', 'swarm-quick-chips', null, doc);
    quickChipsRow.id = 'swarm-quick-chips';
    quickChipsRow.hidden = true;
    const quickPrompts = [
      { label: 'Check sendBroadcast rule', prompt: '@linter Check Android 14 sendBroadcast vs sendOrderedBroadcast rule on DataWedge 15' },
      { label: 'Vocabulary: scan key & serial #', prompt: '@patterns Explain Zebra vocabulary gaps for remapping scan key and reading device serial number / IMEI' },
      { label: '6 Root Patterns', prompt: '@patterns @writer Summarize the 6 recurring Mobile Computing TechDocs root patterns and 1-gate fixes' },
    ];
    for (const qp of quickPrompts) {
      const chip = makeEl('button', 'swarm-quick-chip', qp.label, doc);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        if (getEffReadOnly()) return;
        uiState.composerDraft = qp.prompt;
        if (refs?.composerInput) refs.composerInput.value = qp.prompt;
        executeComposerSubmit();
      });
      quickChipsRow.appendChild(chip);
    }
    composer.appendChild(quickChipsRow);

    const composerReadonlyBar = makeEl('span', 'swarm-readonly-note', 'Read-only replay — steering disabled.', doc);
    composerReadonlyBar.id = 'swarm-composer-readonly-note';
    composerReadonlyBar.hidden = true;
    composer.appendChild(composerReadonlyBar);

    const acBox = makeEl('div', 'swarm-composer-autocomplete', null, doc);
    acBox.id = 'swarm-composer-ac';
    acBox.setAttribute('role', 'listbox');
    acBox.setAttribute('aria-label', 'Suggestions');
    acBox.hidden = true;
    composer.appendChild(acBox);

    const ta = makeEl('textarea', 'swarm-composer-textarea', null, doc);
    ta.id = 'swarm-composer-input';
    ta.rows = 2;
    ta.setAttribute('aria-label', 'Ask anything, @ to mention, / for actions');
    ta.setAttribute('aria-autocomplete', 'list');
    ta.setAttribute('aria-controls', 'swarm-composer-ac');
    ta.setAttribute('aria-expanded', 'false');
    ta.placeholder = 'Ask anything, @ to mention, / for actions';
    ta.addEventListener('input', () => {
      uiState.composerDraft = String(ta.value || '');
      const caret = Number.isFinite(ta.selectionStart) ? ta.selectionStart : uiState.composerDraft.length;
      const hit = computeAutocomplete(uiState.composerDraft, caret);
      if (hit) {
        uiState.acMode = hit.mode;
        uiState.acItems = hit.items;
        uiState.acIndex = 0;
        uiState.acRange = hit.range;
      } else {
        uiState.acMode = null;
        uiState.acItems = [];
        uiState.acRange = null;
      }
      patchAutocomplete();
    });
    ta.addEventListener('keydown', (ev) => {
      if (uiState.acMode && uiState.acItems.length) {
        if (ev.key === 'ArrowDown') {
          ev.preventDefault?.();
          uiState.acIndex = (uiState.acIndex + 1) % uiState.acItems.length;
          patchAutocomplete();
          return;
        }
        if (ev.key === 'ArrowUp') {
          ev.preventDefault?.();
          uiState.acIndex = (uiState.acIndex - 1 + uiState.acItems.length) % uiState.acItems.length;
          patchAutocomplete();
          return;
        }
        if (ev.key === 'Enter' || ev.key === 'Tab') {
          ev.preventDefault?.();
          applyAutocompleteItem(uiState.acItems[uiState.acIndex]);
          return;
        }
        if (ev.key === 'Escape') {
          ev.preventDefault?.();
          closeAutocomplete();
          return;
        }
      }
      if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229 && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
        ev.preventDefault?.();
        executeComposerSubmit();
      }
    });
    composer.appendChild(ta);

    const compToolbar = makeEl('div', 'swarm-composer-toolbar', null, doc);
    const compPills = makeEl('div', 'swarm-composer-pills', null, doc);

    const chSel = makeEl('select', 'swarm-select', null, doc);
    chSel.id = 'swarm-composer-channel';
    chSel.setAttribute('aria-label', 'Target channel');
    chSel.addEventListener('change', () => {
      uiState.composerChannel = chSel.value || 'main';
    });
    compPills.appendChild(chSel);

    const primaryPill = makeEl('span', 'swarm-composer-pill', 'Primary model', doc);
    primaryPill.id = 'swarm-composer-primary-pill';
    compPills.appendChild(primaryPill);

    const verifierBtn = makeEl('button', 'swarm-composer-pill', 'Verifier: Same', doc);
    verifierBtn.id = 'btn-composer-verifier-picker';
    verifierBtn.type = 'button';
    verifierBtn.setAttribute('aria-label', 'Configure independent verifier model');
    verifierBtn.addEventListener('click', () => {
      if (typeof onOpenVerifierSettings === 'function') onOpenVerifierSettings();
      else setFeedback('Open Settings to choose a separate independent verifier model.', 'neutral');
    });
    compPills.appendChild(verifierBtn);

    const engineSel = makeEl('select', 'swarm-select', null, doc);
    engineSel.id = 'swarm-composer-engine';
    engineSel.setAttribute('aria-label', 'Run engine');
    const optSwarm = makeEl('option', '', 'Swarm', doc);
    optSwarm.value = 'swarm';
    const optPipe = makeEl('option', '', 'Sequential', doc);
    optPipe.value = 'pipeline';
    engineSel.appendChild(optSwarm);
    engineSel.appendChild(optPipe);
    engineSel.addEventListener('change', () => {
      onEngineChange?.(engineSel.value === 'pipeline' ? 'pipeline' : 'swarm');
    });
    compPills.appendChild(engineSel);

    compToolbar.appendChild(compPills);

    const sendBtn = makeEl('button', 'swarm-composer-send-btn', 'Send', doc);
    sendBtn.id = 'swarm-composer-send';
    sendBtn.type = 'submit';
    compToolbar.appendChild(sendBtn);
    composer.appendChild(compToolbar);

    composer.addEventListener('submit', (ev) => {
      ev.preventDefault?.();
      executeComposerSubmit();
    });
    convoPane.appendChild(composer);
    workbench.appendChild(convoPane);

    // ===== DIVIDER: RESIZABLE SPLITTER =====
    const splitter = makeEl('div', 'pane-splitter pane-splitter-vertical', null, doc);
    splitter.id = 'splitter-swarm';
    splitter.setAttribute('role', 'separator');
    splitter.setAttribute('tabindex', '0');
    splitter.setAttribute('aria-orientation', 'vertical');
    splitter.setAttribute('aria-valuemin', '28');
    splitter.setAttribute('aria-valuemax', '68');
    splitter.setAttribute('aria-valuenow', String(uiState.splitPct));
    splitter.setAttribute('aria-controls', 'swarm-conversation-pane');
    splitter.setAttribute('aria-label', 'Resize Conversation and Swarm panel');

    let splitDragging = false;
    const setSplit = (pct, save) => {
      uiState.splitPct = Math.round(clampNum(pct, 28, 68, 42));
      patchWorkbenchSplit();
      onSplitChange?.(uiState.splitPct, save);
    };
    splitter.addEventListener('keydown', (ev) => {
      const step = ev.shiftKey ? 10 : 2;
      if (ev.key === 'ArrowLeft') setSplit(uiState.splitPct - step, true);
      else if (ev.key === 'ArrowRight') setSplit(uiState.splitPct + step, true);
      else if (ev.key === 'Home') setSplit(28, true);
      else if (ev.key === 'End') setSplit(68, true);
      else return;
      ev.preventDefault?.();
    });
    splitter.addEventListener('dblclick', () => setSplit(42, true));
    splitter.addEventListener('pointerdown', (ev) => {
      splitDragging = true;
      toggleClass(splitter, 'is-dragging', true);
      splitter.setPointerCapture?.(ev.pointerId);
    });
    splitter.addEventListener('pointermove', (ev) => {
      if (!splitDragging) return;
      const rect = workbench.getBoundingClientRect?.();
      if (!rect || !rect.width) return;
      setSplit(((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100, false);
    });
    const finishSplitDrag = (ev, save) => {
      if (!splitDragging) return;
      splitDragging = false;
      toggleClass(splitter, 'is-dragging', false);
      try {
        splitter.releasePointerCapture?.(ev.pointerId);
      } catch {}
      if (save) onSplitChange?.(uiState.splitPct, true);
    };
    splitter.addEventListener('pointerup', (ev) => finishSplitDrag(ev, true));
    splitter.addEventListener('pointercancel', (ev) => finishSplitDrag(ev, false));
    workbench.appendChild(splitter);

    // ===== RIGHT SIDE PANEL: SWARM WORKSPACE =====
    const shell = makeEl('aside', 'swarm-shell', null, doc);
    shell.id = 'swarm-side-panel';
    shell.setAttribute('aria-label', 'Swarm panel');

    // Minimal Header: Title • Live ⋯
    const header = makeEl('div', 'swarm-header', null, doc);
    const topRow = makeEl('div', 'swarm-header-top', null, doc);
    const titleGroup = makeEl('div', 'swarm-title-group', null, doc);
    const titleEl = makeEl('h2', 'swarm-title', 'Swarm Workspace', doc);
    titleGroup.appendChild(titleEl);
    const forkOriginBadge = makeEl('span', 'pill pill-info swarm-fork-origin-badge', '', doc);
    forkOriginBadge.id = 'swarm-fork-origin-badge';
    forkOriginBadge.hidden = true;
    titleGroup.appendChild(forkOriginBadge);
    const returnOrigBtn = makeEl('button', 'btn-sm btn-ghost swarm-fork-return-btn', '← Back to original run', doc);
    returnOrigBtn.id = 'swarm-btn-return-original';
    returnOrigBtn.type = 'button';
    returnOrigBtn.hidden = true;
    returnOrigBtn.addEventListener('click', () => {
      if (uiState.parentSnapshotBeforeFork) {
        const orig = uiState.parentSnapshotBeforeFork;
        uiState.parentSnapshotBeforeFork = null;
        applyNewSnapshot(orig, { forceReadOnly: Boolean(orig.read_only || orig.readOnly) });
        setFeedback('Returned to original run.', 'ok');
      } else {
        triggerPreviewRecorded();
      }
    });
    titleGroup.appendChild(returnOrigBtn);
    topRow.appendChild(titleGroup);

    const headerRight = makeEl('div', 'swarm-header-right', null, doc);
    const toggleSplitBtn = makeEl('button', 'btn-sm btn-ghost', uiState.leftPanelCollapsed ? 'Show Chat' : 'Hide Chat', doc);
    toggleSplitBtn.id = 'swarm-btn-toggle-split';
    toggleSplitBtn.type = 'button';
    toggleSplitBtn.setAttribute('aria-pressed', String(uiState.leftPanelCollapsed));
    toggleSplitBtn.addEventListener('click', () => {
      uiState.leftPanelCollapsed = !uiState.leftPanelCollapsed;
      uiState.sidePanelOpen = true;
      patchWorkbenchSplit();
    });
    headerRight.appendChild(toggleSplitBtn);

    const modeSwitch = makeEl('div', 'swarm-mode-switch', null, doc);
    modeSwitch.setAttribute('role', 'group');
    modeSwitch.setAttribute('aria-label', 'Swarm detail level');
    const simpleModeBtn = makeEl('button', 'swarm-mode-btn', 'Simple View', doc);
    simpleModeBtn.id = 'swarm-btn-simple-view';
    simpleModeBtn.type = 'button';
    simpleModeBtn.setAttribute('aria-pressed', String(!uiState.devMode));
    simpleModeBtn.addEventListener('click', () => {
      uiState.devMode = false;
      uiState.raw = false;
      patchAll();
    });
    const devModeBtn = makeEl('button', 'swarm-mode-btn', 'Developer Log', doc);
    devModeBtn.id = 'swarm-btn-dev-log';
    devModeBtn.type = 'button';
    devModeBtn.setAttribute('aria-pressed', String(uiState.devMode));
    devModeBtn.addEventListener('click', () => {
      uiState.devMode = true;
      patchAll();
    });
    modeSwitch.appendChild(simpleModeBtn);
    modeSwitch.appendChild(devModeBtn);
    headerRight.appendChild(modeSwitch);

    const maxPaneBtn = makeEl('button', 'btn-sm btn-ghost', 'Maximize', doc);
    maxPaneBtn.id = 'swarm-btn-maximize-pane';
    maxPaneBtn.type = 'button';
    maxPaneBtn.setAttribute('aria-pressed', String(uiState.paneMaximized));
    maxPaneBtn.setAttribute('title', 'Toggle maximize (z)');
    maxPaneBtn.addEventListener('click', () => {
      uiState.paneMaximized = !uiState.paneMaximized;
      patchWorkbenchSplit();
    });
    headerRight.appendChild(maxPaneBtn);

    const liveInd = makeEl('span', 'swarm-live-indicator', null, doc);
    const liveDot = makeEl('span', 'swarm-status-dot is-idle', null, doc);
    const liveLabel = makeEl('span', '', 'Ready', doc);
    liveInd.appendChild(liveDot);
    liveInd.appendChild(liveLabel);
    headerRight.appendChild(liveInd);

    const readOnlyPill = makeEl('span', 'pill pill-info', 'Read-Only', doc);
    readOnlyPill.hidden = true;
    headerRight.appendChild(readOnlyPill);

    const menuTrigger = makeEl('button', 'swarm-menu-trigger', '⋯', doc);
    menuTrigger.id = 'swarm-btn-overflow-menu';
    menuTrigger.type = 'button';
    menuTrigger.setAttribute('aria-label', 'Swarm actions menu');
    menuTrigger.setAttribute('aria-haspopup', 'menu');
    menuTrigger.setAttribute('aria-expanded', 'false');
    menuTrigger.setAttribute('aria-controls', 'swarm-overflow-menu');

    const menuPop = makeEl('div', 'swarm-overflow-menu', null, doc);
    menuPop.id = 'swarm-overflow-menu';
    menuPop.setAttribute('role', 'menu');
    menuPop.setAttribute('aria-label', 'Swarm actions');
    menuPop.hidden = true;

    const addMenuItem = (id, label, onClick, { danger = false } = {}) => {
      const btn = makeEl('button', `swarm-menu-item${danger ? ' is-danger' : ''}`, label, doc);
      btn.id = id;
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        closeOverflowMenu({ returnFocus: true });
        onClick();
      });
      menuPop.appendChild(btn);
      return btn;
    };

    const previewBtn = addMenuItem('swarm-btn-preview-recorded', 'Preview Recorded Swarm', triggerPreviewRecorded);
    const importBtn = addMenuItem('swarm-btn-import', 'Import Audit Archive', () => refs?.fileInput?.click?.());
    const exportBtn = addMenuItem('swarm-btn-export', 'Full Audit Archive (.json)', handleExportBundle);
    menuPop.appendChild(makeEl('div', 'swarm-menu-sep', null, doc));
    const renameBtn = addMenuItem('swarm-btn-rename-swarm', 'Rename Swarm…', () => openRenameModal(menuTrigger));
    const addWorkerBtn = addMenuItem('swarm-btn-add-worker', 'Add Worker / Pool…', () => openAddWorkerModal(menuTrigger));
    const bulkModelBtn = addMenuItem('swarm-btn-bulk-model', 'Switch Team Model…', () => openBulkModelModal(menuTrigger));
    menuPop.appendChild(makeEl('div', 'swarm-menu-sep', null, doc));
    const pauseBtn = addMenuItem('swarm-btn-pause-swarm', 'Pause Swarm', async () => {
      const sid = getCurrentSwarmId();
      if (!sid) return;
      if (typeof runtime?.pauseSwarm !== 'function') {
        setFeedback('Could not pause Swarm — runtime unavailable.', 'danger');
        return;
      }
      try {
        const res = await runtime.pauseSwarm(sid);
        if (!res?.ok) {
          setFeedback(res?.error || res?.errorCode || 'Could not pause active Swarm.', 'danger');
          return;
        }
        setFeedback('Paused active Swarm.', 'ok');
      } catch (err) {
        setFeedback(err?.message || 'Could not pause active Swarm.', 'danger');
      }
    });
    const resumeBtn = addMenuItem('swarm-btn-resume-swarm', 'Resume Swarm', async () => {
      const sid = getCurrentSwarmId();
      if (!sid) return;
      if (typeof runtime?.resumeSwarm !== 'function') {
        setFeedback('Could not resume Swarm — runtime unavailable.', 'danger');
        return;
      }
      try {
        const res = await runtime.resumeSwarm(sid);
        if (!res?.ok) {
          setFeedback(res?.error || res?.errorCode || 'Could not resume Swarm.', 'danger');
          return;
        }
        setFeedback('Resumed Swarm.', 'ok');
      } catch (err) {
        setFeedback(err?.message || 'Could not resume Swarm.', 'danger');
      }
    });
    const cancelBtn = addMenuItem('swarm-btn-cancel-swarm', 'Cancel Swarm', async () => {
      const sid = getCurrentSwarmId();
      if (!sid) return;
      if (typeof runtime?.cancelSwarm !== 'function') {
        setFeedback('Could not cancel Swarm — runtime unavailable.', 'danger');
        return;
      }
      try {
        const res = await runtime.cancelSwarm(sid);
        if (!res?.ok) {
          setFeedback(res?.error || res?.errorCode || 'Could not cancel Swarm.', 'danger');
          return;
        }
        setFeedback('Cancelled active Swarm.', 'ok');
      } catch (err) {
        setFeedback(err?.message || 'Could not cancel Swarm.', 'danger');
      }
    }, { danger: true });
    menuPop.appendChild(makeEl('div', 'swarm-menu-sep', null, doc));
    const openReportBtn = addMenuItem('swarm-btn-open-report', 'Open Full Report & Ready Replies →', () => {
      const rid = resolveLinkedRunId(uiState.snapshot);
      if (rid || uiState.snapshot) onJumpToReports?.(rid);
    });
    const popOutBtn = addMenuItem('swarm-btn-pop-out', 'Pop Out', () => {
      if (typeof onPopOut === 'function') {
        onPopOut();
      } else if (globalThis.chrome?.tabs?.create && globalThis.chrome?.runtime?.getURL) {
        globalThis.chrome.tabs.create({ url: globalThis.chrome.runtime.getURL('harness.html?view=swarm') });
      } else {
        globalThis.window?.open?.('harness.html?view=swarm', '_blank', 'noopener,noreferrer');
      }
    });
    const shortcutsBtn = addMenuItem('swarm-btn-shortcuts', 'Keyboard Shortcuts (?)', () => {
      uiState.shortcutsOpen = !uiState.shortcutsOpen;
      patchShortcuts();
    });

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
    headerRight.appendChild(fileInput);

    const getMenuItems = () => Array.from(menuPop.querySelectorAll('[role="menuitem"]') || []).filter((el) => !el.hidden && !el.disabled);
    menuTrigger.addEventListener('click', (ev) => {
      ev.stopPropagation?.();
      uiState.menuOpen = !uiState.menuOpen;
      patchHeader();
      if (uiState.menuOpen) {
        getMenuItems()[0]?.focus?.();
      }
    });
    menuPop.addEventListener('keydown', (ev) => {
      const items = getMenuItems();
      if (!items.length) return;
      const curIdx = Math.max(0, items.indexOf(doc?.activeElement));
      if (ev.key === 'ArrowDown') {
        ev.preventDefault?.();
        items[(curIdx + 1) % items.length]?.focus?.();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault?.();
        items[(curIdx - 1 + items.length) % items.length]?.focus?.();
      } else if (ev.key === 'Home') {
        ev.preventDefault?.();
        items[0]?.focus?.();
      } else if (ev.key === 'End') {
        ev.preventDefault?.();
        items[items.length - 1]?.focus?.();
      } else if (ev.key === 'Escape') {
        ev.preventDefault?.();
        closeOverflowMenu({ returnFocus: true });
      }
    });

    headerRight.appendChild(menuTrigger);
    headerRight.appendChild(menuPop);
    topRow.appendChild(headerRight);
    header.appendChild(topRow);

    // 4 Underline Sub-Tabs
    const tablist = makeEl('div', 'swarm-tablist', null, doc);
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'Swarm views');
    const tabBtns = {};
    const tabCounts = {};
    for (const def of [
      { id: 'overview', label: 'Overview', hasCount: false },
      { id: 'board', label: 'Board', hasCount: true },
      { id: 'members', label: 'Members', hasCount: true },
      { id: 'graph', label: 'Graph', hasCount: false },
    ]) {
      const btn = makeEl('button', 'swarm-tab-btn', null, doc);
      btn.id = `swarm-tab-${def.id}`;
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(uiState.activeTab === def.id));
      btn.setAttribute('aria-controls', `swarm-panel-${def.id}`);
      btn.setAttribute('data-swarm-tab', def.id);
      btn.appendChild(makeEl('span', '', def.label, doc));
      if (def.hasCount) {
        const cnt = makeEl('span', 'swarm-tab-count', '0', doc);
        tabCounts[def.id] = cnt;
        btn.appendChild(cnt);
      }
      btn.addEventListener('click', () => {
        uiState.activeTab = def.id;
        if (uiState.feedbackTone === 'ok' || uiState.feedbackTone === 'neutral') {
          uiState.feedbackText = '';
          patchHeader();
        }
        patchTabs();
        patchActivePanel();
      });
      tabBtns[def.id] = btn;
      tablist.appendChild(btn);
    }
    header.appendChild(tablist);
    shell.appendChild(header);

    const recordedBanner = makeEl('div', 'swarm-recorded-preview-banner', null, doc);
    recordedBanner.id = 'swarm-recorded-preview-banner';
    recordedBanner.setAttribute('role', 'status');
    recordedBanner.hidden = true;
    const recText = makeEl('span', 'swarm-recorded-preview-text', 'Recorded 20-Case Swarm Audit (Preview)', doc);
    const recActions = makeEl('div', 'btn-row swarm-recorded-actions', null, doc);
    const recPlayBtn = makeEl('button', 'btn-sm', '▶ Watch Live Playback', doc);
    recPlayBtn.id = 'swarm-btn-play-preview';
    recPlayBtn.type = 'button';
    recPlayBtn.addEventListener('click', () => {
      if (uiState.activeTab === 'overview') uiState.activeTab = 'graph';
      toggleReplayPlay();
      recPlayBtn.textContent = uiState.replayPlaying ? '⏸ Pause Playback' : '▶ Watch Live Playback';
      patchTabs();
      patchActivePanel();
    });
    const recLocalBtn = makeEl('button', 'btn-sm', '⚡ Instant Local Swarm (No Key)', doc);
    recLocalBtn.id = 'swarm-btn-instant-local';
    recLocalBtn.type = 'button';
    recLocalBtn.addEventListener('click', () => {
      if (typeof onRunLocalSwarm === 'function') onRunLocalSwarm();
    });
    const recBtn = makeEl('button', 'btn-primary btn-sm', 'New Live Swarm →', doc);
    recBtn.id = 'swarm-btn-new-live';
    recBtn.type = 'button';
    recBtn.addEventListener('click', () => onStartNewAudit?.());
    recActions.appendChild(recPlayBtn);
    recActions.appendChild(recLocalBtn);
    recActions.appendChild(recBtn);
    recordedBanner.appendChild(recText);
    recordedBanner.appendChild(recActions);
    shell.appendChild(recordedBanner);

    const feedbackEl = makeEl('div', 'swarm-inline-feedback', '', doc);
    feedbackEl.id = 'swarm-inline-feedback';
    feedbackEl.setAttribute('role', 'status');
    feedbackEl.setAttribute('aria-live', 'polite');
    feedbackEl.hidden = true;
    shell.appendChild(feedbackEl);

    const intakeAlert = makeEl('div', 'swarm-intake-alert', null, doc);
    intakeAlert.id = 'swarm-intake-alert';
    intakeAlert.hidden = true;
    shell.appendChild(intakeAlert);

    const quotaAlert = makeEl('div', 'swarm-quota-banner', null, doc);
    quotaAlert.id = 'swarm-quota-alert';
    quotaAlert.hidden = true;
    shell.appendChild(quotaAlert);

    const shortcutsHost = makeEl('div', '', null, doc);
    shortcutsHost.id = 'swarm-shortcuts-host';
    shell.appendChild(shortcutsHost);

    // 4 Persistent Tab Panels
    const panelOverview = makeEl('section', 'swarm-tabpanel', null, doc);
    panelOverview.id = 'swarm-panel-overview';
    panelOverview.setAttribute('role', 'tabpanel');
    panelOverview.setAttribute('aria-labelledby', 'swarm-tab-overview');

    const panelBoard = makeEl('section', 'swarm-tabpanel', null, doc);
    panelBoard.id = 'swarm-panel-board';
    panelBoard.setAttribute('role', 'tabpanel');
    panelBoard.setAttribute('aria-labelledby', 'swarm-tab-board');

    const panelMembers = makeEl('section', 'swarm-tabpanel', null, doc);
    panelMembers.id = 'swarm-panel-members';
    panelMembers.setAttribute('role', 'tabpanel');
    panelMembers.setAttribute('aria-labelledby', 'swarm-tab-members');

    const panelGraph = makeEl('section', 'swarm-tabpanel', null, doc);
    panelGraph.id = 'swarm-panel-graph';
    panelGraph.setAttribute('role', 'tabpanel');
    panelGraph.setAttribute('aria-labelledby', 'swarm-tab-graph');

    shell.appendChild(panelOverview);
    shell.appendChild(panelBoard);
    shell.appendChild(panelMembers);
    shell.appendChild(panelGraph);

    const overlayHost = makeEl('div', '', null, doc);
    overlayHost.id = 'swarm-overlay-host';
    shell.appendChild(overlayHost);

    workbench.appendChild(shell);
    rootEl.appendChild(workbench);

    refs = {
      mobileSwitcher,
      mobileSwarmBtn,
      mobileChatBtn,
      workbench,
      convoStream,
      convoMeta,
      openUiBtn,
      openUiLabel,
      toggleSplitBtn,
      simpleModeBtn,
      devModeBtn,
      maxPaneBtn,
      composer,
      quickChipsRow,
      composerReadonlyBar,
      acBox,
      composerInput: ta,
      composerChannel: chSel,
      composerPrimaryPill: primaryPill,
      composerVerifierBtn: verifierBtn,
      composerEngine: engineSel,
      composerSend: sendBtn,
      splitter,
      shell,
      titleEl,
      forkOriginBadge,
      returnOrigBtn,
      liveInd,
      liveDot,
      liveLabel,
      readOnlyPill,
      menuTrigger,
      menuPop,
      previewBtn,
      importBtn,
      exportBtn,
      renameBtn,
      addWorkerBtn,
      bulkModelBtn,
      pauseBtn,
      resumeBtn,
      cancelBtn,
      openReportBtn,
      popOutBtn,
      shortcutsBtn,
      fileInput,
      tabBtns,
      tabCounts,
      recordedBanner,
      feedbackEl,
      intakeAlert,
      quotaAlert,
      shortcutsHost,
      panelOverview,
      panelBoard,
      panelMembers,
      panelGraph,
      overlayHost,
      boardSearch: null,
      boardMemberSel: null,
      boardMemberModeSel: null,
      boardProductSel: null,
      boardViewerSel: null,
      boardWatchdogBtn: null,
      boardRawBtn: null,
      boardFollowBtn: null,
      boardChannelsMgrBtn: null,
      boardChannelsDrawer: null,
      boardChannelsRow: null,
      boardFeed: null,
      membersListHost: null,
      membersCountLabel: null,
      membersWatchdogBtn: null,
      graphTooltip: null,
      graphSvgWrap: null,
      graphSelBar: null,
      graphScrub: null,
      graphLegend: null,
    };
    shellMounted = true;
  };

  // ---------- Incremental Patchers ----------

  const patchWorkbenchSplit = () => {
    if (!refs) return;
    refs.workbench.setAttribute('data-side-collapsed', String(!uiState.sidePanelOpen));
    refs.workbench.setAttribute('data-left-collapsed', String(uiState.leftPanelCollapsed));
    refs.workbench.setAttribute('data-mobile-pane', uiState.mobilePane);
    toggleClass(refs.workbench, 'is-pane-maximized', uiState.paneMaximized);
    refs.workbench.style?.setProperty?.('--swarm-split-pct', String(uiState.splitPct));
    refs.splitter.setAttribute('aria-valuenow', String(uiState.splitPct));
    refs.openUiBtn.hidden = uiState.sidePanelOpen;
    refs.openUiBtn.setAttribute('aria-expanded', String(uiState.sidePanelOpen));
    if (refs.openUiLabel) refs.openUiLabel.textContent = 'Open Swarm UI';
    if (refs.toggleSplitBtn) {
      refs.toggleSplitBtn.hidden = uiState.paneMaximized;
      refs.toggleSplitBtn.setAttribute('aria-pressed', String(uiState.leftPanelCollapsed));
      refs.toggleSplitBtn.textContent = uiState.leftPanelCollapsed ? 'Show Chat' : 'Hide Chat';
    }
    if (refs.maxPaneBtn) {
      refs.maxPaneBtn.setAttribute('aria-pressed', String(uiState.paneMaximized));
      refs.maxPaneBtn.textContent = uiState.paneMaximized ? 'Restore' : 'Maximize';
    }
    if (refs.mobileSwarmBtn) refs.mobileSwarmBtn.setAttribute('aria-selected', String(uiState.mobilePane === 'swarm'));
    if (refs.mobileChatBtn) refs.mobileChatBtn.setAttribute('aria-selected', String(uiState.mobilePane === 'chat'));
  };

  const patchHeader = () => {
    if (!refs) return;
    const messages = getCurrentMessages();
    const members = getCurrentMembers();
    const readOnly = getEffReadOnly();
    const isCompleted = isSwarmCompleted(uiState.snapshot);
    const isPaused = isSwarmPaused(uiState.snapshot);
    const isCancelled = isSwarmCancelled(uiState.snapshot);
    const isLiveRunning = Boolean(
      !readOnly &&
      !isCompleted &&
      !isPaused &&
      !isCancelled &&
      (
        uiState.snapshot?.anchor?.status === 'RUNNING' ||
        uiState.snapshot?.status === 'RUNNING' ||
        members.some((m) => deriveMemberState(m, uiState.snapshot) === 'working')
      )
    );

    refs.titleEl.textContent = formatSwarmDisplayText(
      uiState.snapshot ? safeGoalTitle(uiState.snapshot.title, uiState.snapshot?.plan?.goal || uiState.snapshot?.goal) : 'Swarm Workspace',
      { raw: uiState.raw }
    );

    const statusLabel = !uiState.replayLive
      ? 'Replay'
      : (readOnly && uiState.snapshot ? 'Replay' : (isLiveRunning ? 'Live' : (isPaused ? 'Paused' : (isCancelled ? 'Cancelled' : (isCompleted ? 'Completed' : 'Ready')))));
    refs.liveLabel.textContent = statusLabel;
    refs.liveInd.className = `swarm-live-indicator${!uiState.replayLive || (readOnly && uiState.snapshot) ? ' is-replay' : (isLiveRunning ? ' is-live' : (isPaused ? ' is-paused' : (isCompleted ? ' is-completed' : '')))}`;
    const isReplayMode = !uiState.replayLive || (readOnly && uiState.snapshot);
    refs.liveDot.className = `swarm-status-dot${isReplayMode ? ' is-idle' : (isLiveRunning ? ' is-info' : (isPaused ? ' is-warn' : (isCompleted ? ' is-completed' : ' is-idle')))}`;
    refs.readOnlyPill.hidden = !(readOnly && uiState.snapshot);
    if (refs.recordedBanner) {
      const isRecordedSnap = Boolean(
        readOnly &&
        uiState.snapshot &&
        String(uiState.snapshot?.anchor?.swarm_id || uiState.snapshot?.swarm_id || '').includes('507a69d5')
      );
      refs.recordedBanner.hidden = !isRecordedSnap;
    }

    if (refs.forkOriginBadge) {
      const forkedFrom = uiState.snapshot?.meta?.forkedFrom
        || (uiState.snapshot?.anchor?.forked_from_seq
          ? { seq: Number(uiState.snapshot.anchor.forked_from_seq) }
          : null);
      if (forkedFrom && Number(forkedFrom.seq) > 0) {
        refs.forkOriginBadge.textContent = `Forked from #${forkedFrom.seq}`;
        refs.forkOriginBadge.hidden = false;
        if (refs.returnOrigBtn) refs.returnOrigBtn.hidden = false;
      } else {
        refs.forkOriginBadge.hidden = true;
        if (refs.returnOrigBtn) refs.returnOrigBtn.hidden = true;
      }
    }

    refs.menuTrigger.setAttribute('aria-expanded', String(uiState.menuOpen));
    refs.menuPop.hidden = !uiState.menuOpen;
    refs.previewBtn.disabled = !RECORDED_SWARM_AVAILABLE;
    refs.exportBtn.disabled = !uiState.snapshot;
    refs.exportBtn.hidden = !uiState.devMode && !uiState.snapshot;
    if (refs.renameBtn) refs.renameBtn.hidden = readOnly || !uiState.snapshot;
    if (refs.addWorkerBtn) refs.addWorkerBtn.hidden = readOnly || !uiState.snapshot;
    if (refs.bulkModelBtn) refs.bulkModelBtn.hidden = readOnly || !uiState.snapshot;
    refs.pauseBtn.hidden = readOnly || !isLiveRunning;
    refs.resumeBtn.hidden = readOnly || !isPaused;
    refs.cancelBtn.hidden = readOnly || !(isLiveRunning || isPaused);
    refs.openReportBtn.hidden = !(typeof onJumpToReports === 'function' && (resolveLinkedRunId(uiState.snapshot) || uiState.snapshot));
    if (refs.simpleModeBtn) refs.simpleModeBtn.setAttribute('aria-pressed', String(!uiState.devMode));
    if (refs.devModeBtn) refs.devModeBtn.setAttribute('aria-pressed', String(uiState.devMode));

    const liveMemberCount = members.filter((m) => (uiState.showWatchdog || !isWatchdogMember(m)) && deriveMemberState(m, uiState.snapshot) !== 'killed').length;
    const hiddenWatchdogCount = !uiState.showWatchdog
      ? members.filter((m) => isWatchdogMember(m) && deriveMemberState(m, uiState.snapshot) !== 'killed').length
      : 0;
    const visibleBoardCount = getVisibleBoardMessages(messages, members, normalizeChannelRegistry(uiState.snapshot, messages)).length;
    const hiddenBoardCount = Math.max(0, messages.length - visibleBoardCount);
    if (refs.tabCounts.board) {
      refs.tabCounts.board.textContent = hiddenBoardCount > 0 ? `${visibleBoardCount} (+${hiddenBoardCount})` : String(messages.length);
    }
    if (refs.tabCounts.members) {
      refs.tabCounts.members.textContent = hiddenWatchdogCount > 0 ? `${liveMemberCount} (+${hiddenWatchdogCount} check)` : String(liveMemberCount);
    }

    // Clear quota_pause banner when any member is paused on rate limit
    if (refs.quotaAlert) {
      const quotaMembers = members.filter((m) => m.paused_for_quota || m.stopped_reason === 'QUOTA_EXHAUSTED');
      clearChildren(refs.quotaAlert);
      if (quotaMembers.length > 0 && !readOnly) {
        refs.quotaAlert.hidden = false;
        const firstQm = quotaMembers[0];
        const tsText = firstQm.last_error_at || firstQm.paused_at || '';
        const copy = makeEl('span', '', `Paused on API rate limit (${quotaMembers.map((m) => `@${m.name}`).join(', ')})${tsText ? ` · Last check ${tsText}` : ''}. Retry when quota resets or switch to another model.`, doc);
        refs.quotaAlert.appendChild(copy);
        const qBtns = makeEl('div', 'btn-row', null, doc);
        const retryBtn = makeEl('button', 'btn-primary btn-sm', 'Retry', doc);
        retryBtn.type = 'button';
        retryBtn.addEventListener('click', async () => {
          const sid = getCurrentSwarmId();
          if (!sid) return;
          if (typeof runtime?.wakeMember !== 'function') {
            setFeedback('Could not retry right now — runtime unavailable.', 'danger');
            return;
          }
          retryBtn.disabled = true;
          const failures = [];
          let resumedCount = 0;
          try {
            for (const qm of quotaMembers) {
              try {
                const res = await runtime.wakeMember(sid, qm.name, {
                  clearQuota: true,
                  trigger: 'user_retry',
                  forceDirect: true,
                });
                if (!res?.ok) {
                  failures.push(`@${qm.name}: ${res?.error || res?.errorCode || 'Could not clear rate-limit pause.'}`);
                } else {
                  resumedCount += 1;
                }
              } catch (err) {
                failures.push(`@${qm.name}: ${err?.message || 'Retry failed.'}`);
              }
            }
          } finally {
            retryBtn.disabled = false;
          }
          if (failures.length > 0) {
            const prefix = resumedCount > 0 ? `Resumed ${resumedCount}, but failed on ` : 'Retry failed: ';
            setFeedback(`${prefix}${failures.join(' · ')}`, 'danger');
          } else if (resumedCount > 0) {
            setFeedback(`Resumed ${resumedCount} rate-limited team member${resumedCount === 1 ? '' : 's'}.`, 'ok');
          } else {
            setFeedback('No rate-limited team members were resumed.', 'danger');
          }
        });
        const switchBtn = makeEl('button', 'btn-sm', 'Switch Model', doc);
        switchBtn.type = 'button';
        switchBtn.addEventListener('click', () => openMemberDrawer(firstQm.name, { openerEl: switchBtn }));
        qBtns.appendChild(retryBtn);
        qBtns.appendChild(switchBtn);
        refs.quotaAlert.appendChild(qBtns);
      } else {
        refs.quotaAlert.hidden = true;
      }
    }

    if (uiState.feedbackText) {
      refs.feedbackEl.hidden = false;
      refs.feedbackEl.textContent = uiState.feedbackText;
      refs.feedbackEl.className = `swarm-inline-feedback${uiState.feedbackTone === 'danger' ? ' is-danger' : (uiState.feedbackTone === 'ok' ? ' is-ok' : '')}`;
    } else {
      refs.feedbackEl.hidden = true;
    }

    // Actionable #intake errors (only show Grant Site Access for permission errors, NEVER for HTTP 404!)
    const scoutErrors = Array.isArray(uiState.snapshot?.meta?.scoutErrors) ? uiState.snapshot.meta.scoutErrors : [];
    clearChildren(refs.intakeAlert);
    if (scoutErrors.length > 0) {
      refs.intakeAlert.hidden = false;
      const firstErr = scoutErrors[0];
      const errMsg = String(firstErr?.message || firstErr?.errorType || 'Source page could not be fetched directly.');
      const isHttp404 = /\b404\b|not\s+found/i.test(errMsg) || Number(firstErr?.status) === 404;
      refs.intakeAlert.appendChild(
        makeEl('strong', '', `${scoutErrors.length} intake fetch issue${scoutErrors.length === 1 ? '' : 's'}`, doc)
      );
      refs.intakeAlert.appendChild(
        makeEl(
          'span',
          '',
          isHttp404
            ? `Page not found (HTTP 404): ${formatSwarmDisplayText(errMsg, { raw: uiState.raw })}`
            : formatSwarmDisplayText(errMsg, { raw: uiState.raw }),
          doc
        )
      );
      if (!isHttp404) {
        const actRow = makeEl('div', 'btn-row', null, doc);
        const grantBtn = makeEl('button', 'btn-primary btn-sm', 'Grant Site Access', doc);
        grantBtn.id = 'swarm-intake-grant-access';
        grantBtn.type = 'button';
        grantBtn.addEventListener('click', () => {
          const origins = ['https://techdocs.zebra.com/*', 'https://developer.zebra.com/*'];
          onRequestSiteAccess?.(origins);
        });
        actRow.appendChild(grantBtn);
        const captureBtn = makeEl('button', 'btn-sm', 'Capture Active Tab', doc);
        captureBtn.id = 'swarm-intake-capture-tab';
        captureBtn.type = 'button';
        captureBtn.addEventListener('click', () => {
          onCaptureActiveTab?.(firstErr?.url || '');
        });
        actRow.appendChild(captureBtn);
        refs.intakeAlert.appendChild(actRow);
      }
    } else {
      refs.intakeAlert.hidden = true;
    }
  };

  const patchTabs = () => {
    if (!refs) return;
    for (const tab of SWARM_SUBTABS) {
      const selected = uiState.activeTab === tab;
      refs.tabBtns[tab]?.setAttribute('aria-selected', String(selected));
    }
    refs.panelOverview.hidden = uiState.activeTab !== 'overview';
    refs.panelBoard.hidden = uiState.activeTab !== 'board';
    refs.panelMembers.hidden = uiState.activeTab !== 'members';
    refs.panelGraph.hidden = uiState.activeTab !== 'graph';
  };

  const patchShortcuts = () => {
    if (!refs) return;
    clearChildren(refs.shortcutsHost);
    if (!uiState.shortcutsOpen) return;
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
      patchShortcuts();
    });
    pHead.appendChild(pClose);
    pop.appendChild(pHead);
    const grid = makeEl('div', 'swarm-shortcuts-grid', null, doc);
    const pairs = [
      ['j / ↓', 'Next post'],
      ['k / ↑', 'Previous post'],
      ['g / G', 'First / latest post'],
      ['f', 'Toggle follow'],
      ['Space', 'Expand post (Board) / Play replay (Graph)'],
      ['p', 'Filter author (Board) / Play replay (Graph)'],
      ['[ / ]', 'Step replay back / forward'],
      ['Alt+S', 'Toggle Swarm panel'],
      ['z', 'Maximize active pane'],
      ['?', 'Toggle shortcuts'],
      ['Esc', 'Close menu, drawer, or clear filter'],
    ];
    for (const [key, desc] of pairs) {
      const row = makeEl('div', 'swarm-shortcut-row', null, doc);
      row.appendChild(makeEl('span', 'swarm-kbd', key, doc));
      row.appendChild(makeEl('span', '', desc, doc));
      grid.appendChild(row);
    }
    pop.appendChild(grid);
    refs.shortcutsHost.appendChild(pop);
  };

  const patchConversation = () => {
    if (!refs) return;
    const messages = getCurrentMessages();
    const members = getCurrentMembers();
    const readOnly = getEffReadOnly();

    clearChildren(refs.convoStream);
    const currentSwarmId = getCurrentSwarmId() || '';
    const isLocalInteractiveSwarm = currentSwarmId.startsWith('local-swarm-');
    // Strict left Conversation filter: NEVER show kind === 'brief', kind === 'control', automated check noise,
    // or raw dispatch prompts! For live Instant Local Swarm sessions, surface the concise 6-agent handoffs too.
    const convoMsgs = [
      ...messages
        .filter((m) => {
          if (!m) return false;
          if (m.kind === 'brief' || m.kind === 'control') return false;
          if (m.agent === 'monitor') return false;
          if (!isLocalInteractiveSwarm && (m.isAutomatedCheck === true || isAutomatedCheckMember(m.agent))) return false;
          if (m.agent === 'user') return true;
          if (isLocalInteractiveSwarm && ['coordinator', 'scout', 'linter', 'verifier', 'patterns', 'writer'].includes(String(m.agent || '').toLowerCase())) {
            return true;
          }
          if (m.agent === 'coordinator') {
            if (!uiState.raw) {
              const ch = String(m.channel || 'main');
              if (ch !== 'main') return false;
              const rawTxt = String(m.text || '');
              if (/@monitor\s+the\s+stall\s+alert|spawned\s+as\s+blind\s+shard|quarantined|caseId|Barrier\s+cleared|Spawning\s+writer|Spawned\s+@case|Pass\s+1\s+barrier|paired\s+#review|verifier-2\s+shard/i.test(rawTxt)) return false;
            }
            if (typeof m.summaryText === 'string' && m.summaryText.trim()) return true;
            return !RAW_DISPATCH_PROMPT_RE.test(String(m.text || ''));
          }
          return false;
        })
        .slice(-24)
        .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')) || ((Number(a.seq) || 0) - (Number(b.seq) || 0))),
      ...uiState.localConvoNotes.slice(-6),
    ];

    const model = buildOverviewModel(uiState.snapshot, messages, members, uiState.showWatchdog);

    if (!convoMsgs.length && uiState.snapshot && messages.length > 0) {
      const milestone = makeEl('article', 'swarm-convo-msg is-coordinator', null, doc);
      const head = makeEl('div', 'swarm-convo-msg-head', null, doc);
      head.appendChild(makeEl('strong', '', 'Coordinator Update', doc));
      milestone.appendChild(head);
      const body = makeEl(
        'div',
        'swarm-convo-msg-body',
        formatSwarmDisplayText(
          `${model.goalTitle}: ${model.doneCount} of ${model.totalTasks} verification steps completed (${model.liveRunningRows.length} active). Open Board or Report & Replies to inspect full verified findings.`,
          { raw: false }
        ),
        doc
      );
      milestone.appendChild(body);
      refs.convoStream.appendChild(milestone);
    } else if (!convoMsgs.length) {
      const empty = makeEl('div', 'swarm-convo-empty', null, doc);
      empty.appendChild(makeEl('strong', '', 'Coordinator Conversation', doc));
      empty.appendChild(makeEl('span', 'muted', 'Steer a live Swarm run here, mention any specialist with @, or type / for quick actions.', doc));
      refs.convoStream.appendChild(empty);
    } else {
      const ROLE_TITLES = {
        coordinator: 'Coordinator',
        scout: 'Scout · Intake',
        linter: 'Linter · 10 Rules',
        verifier: 'Verifier · Citations',
        patterns: 'Patterns · Root Causes',
        writer: 'Writer · Fix Diffs',
      };
      for (const m of convoMsgs) {
        const agentKey = String(m.agent || '').toLowerCase();
        const isUser = agentKey === 'user';
        const isDm = agentKey === 'dm';
        const isCoordinator = agentKey === 'coordinator';
        const isVerifier = agentKey === 'verifier';
        const roleCls = isUser
          ? ' is-user'
          : isDm
            ? ' is-dm'
            : isCoordinator
              ? ' is-coordinator'
              : isVerifier
                ? ' is-verifier'
                : ' is-worker';
        const card = makeEl('article', `swarm-convo-msg${roleCls}`, null, doc);
        const head = makeEl('div', 'swarm-convo-msg-head', null, doc);
        const senderLabel = isUser
          ? 'You'
          : isDm
            ? `Private DM → @${m.target}`
            : (ROLE_TITLES[agentKey] || formatMemberDisplayName(agentKey) || 'Coordinator');
        head.appendChild(makeEl('strong', '', senderLabel, doc));
        if (m.seq && (uiState.raw || uiState.devMode)) head.appendChild(makeEl('span', 'mono-val', `#${m.seq}`, doc));
        if (m.time) head.appendChild(makeEl('span', 'mono-val', String(m.time), doc));
        card.appendChild(head);
        const body = makeEl('div', 'swarm-convo-msg-body', null, doc);
        const convoDisplay = isUser || isDm
          ? String(m.text || '')
          : resolveMessageDisplayText(m, { raw: false, devMode: false });
        const isLongSummary = !isUser && !isDm && (convoDisplay.length > 260 || /^Batch\s+Summary:/i.test(convoDisplay));
        if (isLongSummary) {
          const det = makeEl('details', 'swarm-handoff-chip', null, doc);
          const firstLine = convoDisplay.split(/\n/)[0].replace(/^Batch\s+Summary:\s*/i, '');
          const chipLabel = firstLine.length > 78 ? `${firstLine.slice(0, 76).trim()}…` : firstLine;
          det.appendChild(makeEl('summary', '', chipLabel || 'Batch Summary · click to expand', doc));
          const expandedBody = makeEl('div', 'swarm-handoff-chip-body', null, doc);
          appendTokenizedMessageBody(expandedBody, convoDisplay, {
            raw: false,
            doc,
            diff: m.diff || (m.originalExcerpt && m.proposedWording ? { originalExcerpt: m.originalExcerpt, proposedWording: m.proposedWording } : null),
            onMentionClick: (tok) => {
              if (!tok.startsWith('@#')) {
                uiState.memberFilter = tok.slice(1).toLowerCase() === 'all' ? 'all' : tok.slice(1).toLowerCase();
                uiState.activeTab = 'board';
                uiState.sidePanelOpen = true;
                patchAll();
              }
            },
          });
          det.appendChild(expandedBody);
          body.appendChild(det);
        } else {
          appendTokenizedMessageBody(body, convoDisplay, {
            raw: false,
            doc,
            diff: m.diff || (m.originalExcerpt && m.proposedWording ? { originalExcerpt: m.originalExcerpt, proposedWording: m.proposedWording } : null),
            onMentionClick: (tok) => {
              if (!tok.startsWith('@#')) {
                uiState.memberFilter = tok.slice(1).toLowerCase() === 'all' ? 'all' : tok.slice(1).toLowerCase();
                uiState.activeTab = 'board';
                uiState.sidePanelOpen = true;
                patchAll();
              }
            },
          });
        }
        card.appendChild(body);
        refs.convoStream.appendChild(card);
      }
    }

    const activeCount = members.filter((m) => m.role !== 'coordinator' && !isAutomatedCheckMember(m) && deriveMemberState(m, uiState.snapshot) === 'working').length;
    refs.convoMeta.textContent = uiState.snapshot
      ? `${activeCount} running · ${model.doneCount} of ${model.totalTasks} done`
      : 'No active Swarm';

    // Update composer channel select without destroying focused textarea
    const curChannels = collectChannelNames(uiState.snapshot, messages);
    const prevOpts = Array.from(refs.composerChannel.childNodes || []).map((o) => o.value).join(',');
    if (prevOpts !== curChannels.join(',')) {
      clearChildren(refs.composerChannel);
      for (const ch of curChannels) {
        const opt = makeEl('option', '', `#${ch}`, doc);
        opt.value = ch;
        refs.composerChannel.appendChild(opt);
      }
    }
    refs.composerChannel.value = curChannels.includes(uiState.composerChannel) ? uiState.composerChannel : 'main';
    const isCompactReadonly = Boolean(readOnly && uiState.snapshot);
    toggleClass(refs.composer, 'is-readonly', isCompactReadonly);
    if (refs.composerReadonlyBar) refs.composerReadonlyBar.hidden = !isCompactReadonly;
    if (refs.quickChipsRow) refs.quickChipsRow.hidden = readOnly || !isLocalInteractiveSwarm;
    refs.composerChannel.disabled = readOnly;
    refs.composerInput.disabled = readOnly;
    refs.composerInput.placeholder = readOnly
      ? 'Read-only preview or imported bundle — steering is disabled.'
      : (isLocalInteractiveSwarm ? 'Ask about Zebra docs, paste a TechDocs URL or HTML, @mention, or /status…' : 'Ask anything, @ to mention, / for actions');
    refs.composerSend.disabled = readOnly || !uiState.snapshot;
    if (refs.composerPrimaryPill) refs.composerPrimaryPill.hidden = isLocalInteractiveSwarm;
    if (refs.composerVerifierBtn) refs.composerVerifierBtn.hidden = isLocalInteractiveSwarm;

    if (typeof getPrimaryModelLabel === 'function') {
      refs.composerPrimaryPill.textContent = String(getPrimaryModelLabel() || 'Primary model');
    } else {
      const coord = members.find((m) => m.role === 'coordinator' || m.name === 'coordinator');
      refs.composerPrimaryPill.textContent = String(coord?.applied_model || coord?.model || 'Primary model');
    }
    if (typeof getVerifierModelLabel === 'function') {
      refs.composerVerifierBtn.textContent = String(getVerifierModelLabel() || 'Verifier: Same');
    }
    if (typeof getEngineValue === 'function') {
      refs.composerEngine.value = getEngineValue() === 'pipeline' ? 'pipeline' : 'swarm';
    }
    patchAutocomplete();
  };

  const patchOverviewPanel = (messages, members) => {
    const panel = refs.panelOverview;
    clearChildren(panel);
    if (!uiState.snapshot || (messages.length === 0 && members.length === 0)) {
      const empty = makeEl('div', 'swarm-empty-state', null, doc);
      empty.appendChild(makeEl('span', 'swarm-goal-eyebrow', 'GOAL', doc));
      empty.appendChild(makeEl('h3', 'swarm-goal-title', 'Ready for multi-agent verification', doc));
      empty.appendChild(makeEl('p', 'swarm-goal-sub', 'Launch a live team audit from Ask & Audit, import a saved audit archive, or preview the recorded 20-case study.', doc));
      const actions = makeEl('div', 'btn-row', null, doc);
      const startBtn = makeEl('button', 'btn-primary btn-sm', 'Start Live Swarm Audit', doc);
      startBtn.type = 'button';
      startBtn.addEventListener('click', () => onStartNewAudit?.());
      actions.appendChild(startBtn);
      if (RECORDED_SWARM_AVAILABLE) {
        const previewEmptyBtn = makeEl('button', 'btn-sm', 'Preview Recorded Swarm', doc);
        previewEmptyBtn.type = 'button';
        previewEmptyBtn.addEventListener('click', () => triggerPreviewRecorded());
        actions.appendChild(previewEmptyBtn);
      }
      empty.appendChild(actions);
      panel.appendChild(empty);
      return;
    }

    const model = buildOverviewModel(uiState.snapshot, messages, members, uiState.showWatchdog);
    const linkedId = resolveLinkedRunId(uiState.snapshot);
    const linkedRunObj = typeof getLinkedRun === 'function' ? getLinkedRun(linkedId) : null;

    // 1. GOAL Card (Official Google /swarm top hierarchy)
    const goalCard = makeEl('section', 'swarm-card', null, doc);
    goalCard.setAttribute('aria-label', 'Swarm Goal');
    goalCard.appendChild(makeEl('span', 'swarm-goal-eyebrow', 'GOAL', doc));
    goalCard.appendChild(makeEl('h3', 'swarm-goal-title', formatSwarmDisplayText(model.goalTitle, { raw: uiState.raw }), doc));
    const forkedGoalSeq = Number(uiState.snapshot?.meta?.forkedFrom?.seq || uiState.snapshot?.anchor?.forked_from_seq || 0);
    goalCard.appendChild(
      makeEl(
        'p',
        'swarm-goal-sub',
        forkedGoalSeq > 0
          ? `Forked checkpoint at post #${forkedGoalSeq} (${messages.length} board ${messages.length === 1 ? 'post' : 'posts'} shown).`
          : formatSwarmDisplayText(model.goalSubtitle, { raw: uiState.raw }),
        doc
      )
    );
    panel.appendChild(goalCard);

    // 2. Active / Replay Status + Narrator 4-Outcome Card backed by view.json (schema: zebra-swarm-view-v1)
    const viewSummary = (uiState.snapshot?.meta?.viewSummary && uiState.snapshot.meta.viewSummary.schema === 'zebra-swarm-view-v1')
      ? uiState.snapshot.meta.viewSummary
      : buildSwarmViewSummary(uiState.snapshot, linkedRunObj);
    const narratorCard = makeEl('section', 'swarm-card swarm-narrator-card', null, doc);
    narratorCard.id = 'swarm-narrator-brief-card';
    narratorCard.setAttribute('aria-label', 'Active and Replay Status');
    const narHead = makeEl('div', 'swarm-narrator-head', null, doc);
    const narTitleGroup = makeEl('div', 'swarm-running-head', null, doc);
    const narDotCls = (!getEffReadOnly() && model.liveRunningRows.length > 0)
      ? 'is-info'
      : (isSwarmCompleted(uiState.snapshot) ? 'is-ok' : 'is-idle');
    narTitleGroup.appendChild(makeEl('span', `swarm-status-dot ${narDotCls}`, null, doc));
    narTitleGroup.appendChild(
      makeEl(
        'span',
        'swarm-goal-eyebrow',
        getEffReadOnly()
          ? 'REPLAY STATUS'
          : (model.liveRunningRows.length > 0 ? `ACTIVE (${model.liveRunningRows.length} WORKING)` : 'SWARM STATUS'),
        doc
      )
    );
    narHead.appendChild(narTitleGroup);
    if (viewSummary.forked_from?.seq) {
      narHead.appendChild(makeEl('span', 'pill pill-info', `Forked from #${viewSummary.forked_from.seq}`, doc));
    }
    narratorCard.appendChild(narHead);
    narratorCard.appendChild(
      makeEl('p', 'swarm-narrator-headline', formatSwarmDisplayText(viewSummary.headline || '', { raw: uiState.raw }), doc)
    );
    const oc = viewSummary.outcome_counts || {};
    if ((Number(oc.total_cases) || 0) > 0) {
      const totN = Math.max(1, Number(oc.total_cases) || 1);
      const nFix = Number(oc.suggested_fix) || 0;
      const nClr = Number(oc.already_clear) || 0;
      const nInf = Number(oc.needs_info) || 0;
      const nTo = Number(oc.timed_out) || 0;
      const barWrap = makeEl('div', 'swarm-narrator-bar-wrap', null, doc);
      barWrap.setAttribute('role', 'img');
      barWrap.setAttribute(
        'aria-label',
        `Case outcome bar: ${nFix} suggested fixes, ${nClr} already clear, ${nInf} need device info, ${nTo} timed out`
      );
      const barSvg = makeSvgEl('svg', {
        class: 'swarm-narrator-bar-svg',
        viewBox: '0 0 1000 10',
        preserveAspectRatio: 'none',
        'aria-hidden': 'true',
      }, null, doc);
      const segs = [
        [nFix, 'is-fix'],
        [nClr, 'is-clear'],
        [nInf, 'is-info'],
        [nTo, 'is-timeout'],
      ].filter(([val]) => val > 0);
      const gapUnits = segs.length > 1 ? 4 : 0;
      let cumVal = 0;
      const totalSegVal = Math.max(totN, segs.reduce((acc, [v]) => acc + v, 0));
      segs.forEach(([val, cls], idx) => {
        const x0 = Math.round((cumVal / totalSegVal) * 1000);
        cumVal += val;
        const x1 = idx === segs.length - 1 ? 1000 : Math.round((cumVal / totalSegVal) * 1000);
        const start = idx === 0 ? x0 : x0 + Math.floor(gapUnits / 2);
        const end = idx === segs.length - 1 ? x1 : x1 - Math.ceil(gapUnits / 2);
        const w = Math.max(0, end - start);
        if (w <= 0) return;
        barSvg.appendChild(makeSvgEl('rect', {
          class: `swarm-nar-seg ${cls}`,
          x: String(start),
          y: '0',
          width: String(w),
          height: '10',
          rx: '0',
        }, null, doc));
      });
      barWrap.appendChild(barSvg);
      narratorCard.appendChild(barWrap);
      const countsRow = makeEl('div', 'swarm-narrator-counts', null, doc);
      countsRow.appendChild(makeEl('span', 'pill swarm-nar-pill is-fix', `${nFix} suggested fixes`, doc));
      countsRow.appendChild(makeEl('span', 'pill swarm-nar-pill is-clear', `${nClr} already clear`, doc));
      if (nInf > 0) {
        countsRow.appendChild(makeEl('span', 'pill swarm-nar-pill is-info', `${nInf} need device info`, doc));
      }
      if (nTo > 0) {
        countsRow.appendChild(makeEl('span', 'pill swarm-nar-pill is-timeout', `${nTo} timed out`, doc));
      }
      if (Number(oc.hold_for_review) > 0) countsRow.appendChild(makeEl('span', 'pill', `${Number(oc.hold_for_review)} held`, doc));
      narratorCard.appendChild(countsRow);
    }
    if (Array.isArray(viewSummary.pattern_highlights) && viewSummary.pattern_highlights.length > 0) {
      const patDet = makeEl('div', 'swarm-narrator-meta', null, doc);
      patDet.appendChild(makeEl('strong', '', 'Patterns: ', doc));
      patDet.appendChild(doc.createTextNode(formatSwarmDisplayText(viewSummary.pattern_highlights.slice(0, 3).join(' · '), { raw: uiState.raw })));
      narratorCard.appendChild(patDet);
    }
    if (Array.isArray(viewSummary.bottlenecks) && viewSummary.bottlenecks.length > 0) {
      const bnRow = makeEl('div', 'swarm-narrator-meta', null, doc);
      bnRow.appendChild(makeEl('strong', '', 'Bottleneck: ', doc));
      bnRow.appendChild(doc.createTextNode(formatSwarmDisplayText(viewSummary.bottlenecks[0], { raw: uiState.raw })));
      narratorCard.appendChild(bnRow);
    }
    if (Array.isArray(viewSummary.limitations) && viewSummary.limitations.length > 0) {
      const limDet = makeEl('details', 'swarm-narrator-limits', null, doc);
      limDet.appendChild(makeEl('summary', '', `Limitations & Scope (${viewSummary.limitations.length})`, doc));
      const limList = makeEl('ul', 'swarm-narrator-limit-list', null, doc);
      for (const lim of viewSummary.limitations) {
        limList.appendChild(makeEl('li', '', formatSwarmDisplayText(lim, { raw: uiState.raw }), doc));
      }
      limDet.appendChild(limList);
      narratorCard.appendChild(limDet);
    }
    panel.appendChild(narratorCard);

    // 1b. CrewAI AMP-style Single-Row Execution Timeline (Intake → Audits → Verification → Drafts & Patterns)
    const timelineEl = makeEl('div', 'timeline-strip', null, doc);
    timelineEl.id = 'swarm-execution-timeline';
    timelineEl.setAttribute('role', 'region');
    timelineEl.setAttribute('aria-label', 'Execution Timeline');
    const stageDefs = [
      { id: 'intake', label: 'Intake' },
      { id: 'cases', label: 'Audits' },
      { id: 'verify', label: 'Verification' },
      { id: 'synthesize', label: 'Drafts & Patterns' },
    ];
    for (const sd of stageDefs) {
      const th = model.threads.find((t) => t.id === sd.id);
      const stWrap = makeEl('div', 'timeline-stage', null, doc);
      const stHead = makeEl('div', 'timeline-stage-head', null, doc);
      stHead.appendChild(makeEl('span', '', sd.label, doc));
      const frac = th ? `${th.done}/${th.total}` : '—';
      stHead.appendChild(makeEl('span', 'mono-val', frac, doc));
      stWrap.appendChild(stHead);
      const track = makeEl('div', 'timeline-bar-track', null, doc);
      const toneCls = !th || th.total === 0 || (th.done === 0 && th.running === 0 && th.stopped === 0)
        ? 'is-idle'
        : (th.stopped > 0 && th.done < th.total ? 'is-warn' : (th.done >= th.total ? 'is-ok' : ''));
      track.appendChild(makeEl('div', `timeline-bar-fill ${toneCls}`, null, doc));
      stWrap.appendChild(track);
      const msgCount = messages.filter((m) => {
        const ch = String(m?.channel || 'main');
        if (ch === sd.id) return true;
        if (sd.id === 'intake' && ch === 'docs') return true;
        if (sd.id === 'synthesize' && (ch === 'patterns' || m?.agent === 'writer' || m?.agent === 'patterns')) return true;
        return false;
      }).length;
      const stageState = !th
        ? ''
        : th.done >= th.total && th.total > 0
        ? 'Done'
        : th.running > 0
        ? 'Active'
        : th.stopped > 0 && model.runningCount === 0
        ? `${th.stopped} timed out`
        : model.runningCount === 0 && ['completed', 'failed', 'cancelled', 'stopped'].includes(String(uiState.snapshot?.anchor?.status || '').toLowerCase())
        ? 'Ended'
        : 'Pending';
      const metaLabel = th
        ? `${stageState} · ${msgCount} ${msgCount === 1 ? 'post' : 'posts'}`
        : `${msgCount} ${msgCount === 1 ? 'post' : 'posts'}`;
      stWrap.appendChild(makeEl('span', 'timeline-stage-meta', metaLabel, doc));
      timelineEl.appendChild(stWrap);
    }
    panel.appendChild(timelineEl);

    // 1c. CrewAI AMP Parallel Gantt Execution Timeline (pure CSP-safe SVG, zero inline styles)
    const rawSpans = Array.isArray(uiState.snapshot?.meta?.executionSpans) && uiState.snapshot.meta.executionSpans.length > 0
      ? uiState.snapshot.meta.executionSpans
      : (Array.isArray(linkedRunObj?.swarmSummary?.executionSpans) ? linkedRunObj.swarmSummary.executionSpans : []);
    const gantt = buildExecutionGanttModel(rawSpans, { members });
    const ganttCard = makeEl('section', 'swarm-card swarm-gantt-card', null, doc);
    ganttCard.id = 'swarm-execution-gantt';
    ganttCard.setAttribute('aria-label', 'Parallel Execution Gantt Timeline');
    const gHead = makeEl('div', 'swarm-gantt-head', null, doc);
    gHead.appendChild(makeEl('span', 'swarm-goal-eyebrow', 'PARALLEL TIMELINE', doc));
    if (gantt.spans.length > 0) {
      const totalSec = gantt.totalWallMs / 1000;
      const wallLabel = totalSec >= 60
        ? `${Math.floor(totalSec / 60)}m ${Math.round(totalSec % 60)}s`
        : `${totalSec.toFixed(1)}s`;
      gHead.appendChild(
        makeEl(
          'span',
          'mono-val swarm-gantt-summary',
          `Wall ${wallLabel} · ${gantt.lanes.length} lanes · ${gantt.totalTokens.toLocaleString()} tokens${gantt.bottleneckSpan ? ` · Slowest: @${gantt.bottleneckSpan.memberName} (${(gantt.bottleneckSpan.durationMs / 1000).toFixed(1)}s)` : ''}`,
          doc
        )
      );
      const ganttSizeBtn = makeEl('button', 'btn-sm', uiState.ganttTall ? 'Compact Height' : 'Expand Timeline', doc);
      ganttSizeBtn.type = 'button';
      ganttSizeBtn.setAttribute('aria-pressed', String(Boolean(uiState.ganttTall)));
      ganttSizeBtn.addEventListener('click', () => {
        uiState.ganttTall = !uiState.ganttTall;
        ganttCard.classList.toggle('is-tall', Boolean(uiState.ganttTall));
        ganttSizeBtn.textContent = uiState.ganttTall ? 'Compact Height' : 'Expand Timeline';
        ganttSizeBtn.setAttribute('aria-pressed', String(Boolean(uiState.ganttTall)));
      });
      if (uiState.ganttTall) ganttCard.classList.add('is-tall');
      gHead.appendChild(ganttSizeBtn);
    }
    ganttCard.appendChild(gHead);
    if (gantt.spans.length === 0) {
      ganttCard.appendChild(
        makeEl('p', 'swarm-goal-sub swarm-gantt-empty', 'No per-call timing spans recorded for this run yet.', doc)
      );
    } else {
      const labelW = 112;
      const chartW = 508;
      const rowH = 24;
      const padTop = 18;
      const padBot = 14;
      const visibleLanes = gantt.lanes.slice(0, 24);
      const vbW = 640;
      const vbH = padTop + visibleLanes.length * rowH + padBot;
      const svg = makeSvgEl('svg', {
        class: 'swarm-gantt-svg',
        viewBox: `0 0 ${vbW} ${vbH}`,
        role: 'img',
        'aria-label': `Parallel execution timeline across ${visibleLanes.length} lanes totaling ${(gantt.totalWallMs / 1000).toFixed(1)} seconds`,
      }, null, doc);

      // Axis gridlines at 0%, 50%, 100%
      for (const [frac, lbl] of [[0, '0s'], [0.5, `${(gantt.totalWallMs / 2000).toFixed(1)}s`], [1, `${(gantt.totalWallMs / 1000).toFixed(1)}s`]]) {
        const gx = labelW + frac * chartW;
        svg.appendChild(makeSvgEl('line', {
          x1: gx.toFixed(1),
          y1: String(padTop - 4),
          x2: gx.toFixed(1),
          y2: String(vbH - padBot + 2),
          stroke: 'var(--swarm-line-ui)',
          'stroke-opacity': '0.3',
          'stroke-dasharray': frac === 0.5 ? '3,3' : 'none',
        }, null, doc));
        svg.appendChild(makeSvgEl('text', {
          x: gx.toFixed(1),
          y: '11',
          'text-anchor': frac === 0 ? 'start' : frac === 1 ? 'end' : 'middle',
          class: 'swarm-gantt-axis-text',
        }, lbl, doc));
      }

      const detailBox = makeEl('div', 'swarm-gantt-detail', null, doc);
      detailBox.id = 'swarm-gantt-detail';
      detailBox.setAttribute('role', 'status');
      const renderGanttDetail = (sp) => {
        clearChildren(detailBox);
        if (!sp) {
          detailBox.textContent = 'Select or focus a bar above to inspect timing, tokens, model, and status.';
          return;
        }
        const cleanStatus = uiState.raw
          ? String(sp.status || '')
          : String(sp.status || '')
              .replace(/\bTIMED_OUT_RETRY\b/gi, 'Timed out (retry needed)')
              .replace(/\bCOMPLETED\b/gi, 'Completed')
              .replace(/\bFAILED\b/gi, 'Needs retry');
        const cleanModel = uiState.raw ? (sp.model || '') : formatSwarmDisplayText(sp.model || '', { raw: false });
        detailBox.appendChild(makeEl('strong', '', `@${sp.memberName}${sp.caseId && uiState.raw ? ` · ${sp.caseId}` : ''}`, doc));
        detailBox.appendChild(
          doc.createTextNode(
            ` · ${(sp.durationMs / 1000).toFixed(2)}s (offset ${(sp.offsetMs / 1000).toFixed(1)}s → ${((sp.offsetMs + sp.durationMs) / 1000).toFixed(1)}s) · ${sp.tokens.toLocaleString()} tokens${cleanModel ? ` · ${cleanModel}` : ''} · ${cleanStatus}${sp.isSlowest ? ' · Slowest step' : ''}`
          )
        );
      };

      visibleLanes.forEach((lane, li) => {
        const ly = padTop + li * rowH;
        const laneLabel = lane.memberName.length > 14 ? `${lane.memberName.slice(0, 13)}…` : lane.memberName;
        svg.appendChild(makeSvgEl('rect', {
          x: String(labelW),
          y: String(ly + 3),
          width: String(chartW),
          height: String(rowH - 8),
          rx: '3',
          fill: 'var(--swarm-surface)',
        }, null, doc));
        svg.appendChild(makeSvgEl('text', {
          x: String(labelW - 6),
          y: String(ly + rowH - 8),
          'text-anchor': 'end',
          class: 'swarm-gantt-lane-text',
        }, laneLabel, doc));

        for (const sp of lane.spans) {
          const bx = labelW + (sp.xPct / 100) * chartW;
          const bw = Math.max(4, (sp.widthPct / 100) * chartW);
          const barColor = sp.isSlowest
            ? 'var(--status-danger, #9e3b28)'
            : sp.status !== 'COMPLETED' && sp.status !== 'DONE'
            ? 'var(--status-warn, #7d5612)'
            : 'var(--swarm-brand, #002fa7)';
          const rect = makeSvgEl('rect', {
            class: `swarm-gantt-bar${sp.isSlowest ? ' is-bottleneck' : ''}${uiState.ganttSelectedSpanId === sp.id ? ' is-selected' : ''}`,
            x: bx.toFixed(1),
            y: String(ly + 4),
            width: bw.toFixed(1),
            height: String(rowH - 10),
            rx: '3',
            fill: barColor,
            tabindex: '0',
            role: 'button',
            'data-span-id': sp.id,
            'aria-label': `@${sp.memberName} ${sp.role} ${(sp.durationMs / 1000).toFixed(2)}s ${sp.tokens} tokens ${sp.status}${sp.isSlowest ? ' slowest bottleneck' : ''}`,
          }, null, doc);
          const pick = () => {
            uiState.ganttSelectedSpanId = sp.id;
            renderGanttDetail(sp);
          };
          rect.addEventListener('click', pick);
          rect.addEventListener('focus', pick);
          rect.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault?.();
              pick();
            }
          });
          svg.appendChild(rect);
        }
      });

      const ganttScroll = makeEl('div', 'swarm-gantt-scroll', null, doc);
      ganttScroll.appendChild(svg);
      ganttCard.appendChild(ganttScroll);
      const initialSpan = gantt.spans.find((s) => s.id === uiState.ganttSelectedSpanId) || gantt.bottleneckSpan;
      renderGanttDetail(initialSpan);
      ganttCard.appendChild(detailBox);
    }
    panel.appendChild(ganttCard);

    if (typeof onJumpToReports === 'function') {
      const ctaBar = makeEl('div', 'swarm-overview-cta-bar', null, doc);
      const ctaCopy = makeEl('div', 'swarm-overview-cta-copy', null, doc);
      ctaCopy.appendChild(makeEl('span', 'swarm-overview-cta-title', 'Verified Findings, Doc Edits & Ready Replies', doc));
      ctaCopy.appendChild(makeEl('span', 'swarm-overview-cta-sub', 'Review recurring patterns, Before → After wording edits, and copyable cited replies.', doc));
      ctaBar.appendChild(ctaCopy);
      const reportCtaBtn = makeEl('button', 'btn-primary btn-sm', 'Open Full Report & Ready Replies →', doc);
      reportCtaBtn.id = 'swarm-overview-open-report';
      reportCtaBtn.type = 'button';
      reportCtaBtn.addEventListener('click', () => onJumpToReports(linkedId, uiState.snapshot));
      ctaBar.appendChild(reportCtaBtn);
      panel.appendChild(ctaBar);
    }

    const appendRunningCard = () => {
      const runCard = makeEl('section', 'swarm-card', null, doc);
      runCard.setAttribute('aria-label', 'Running Tasks');
      const runHead = makeEl('div', 'swarm-running-head', null, doc);
      const runDotCls = (!getEffReadOnly() && model.liveRunningRows.length > 0) ? 'is-info' : 'is-idle';
      runHead.appendChild(makeEl('span', `swarm-status-dot ${runDotCls}`, null, doc));
      runHead.appendChild(makeEl('span', '', 'Running', doc));
      runHead.appendChild(makeEl('span', 'swarm-count-num', String(model.liveRunningRows.length), doc));
      runCard.appendChild(runHead);

      if (model.liveRunningRows.length === 0) {
        runCard.appendChild(makeEl('p', 'swarm-goal-sub', 'No tasks actively running right now.', doc));
      } else {
        const runList = makeEl('div', 'swarm-running-list', null, doc);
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
          pill.appendChild(createPixelBeeSvg(row.owner, 16, doc));
          pill.appendChild(makeEl('span', '', row.owner, doc));
          pill.addEventListener('click', () => focusMemberInTab(row.owner));
          rowEl.appendChild(pill);
          runList.appendChild(rowEl);
        }
        runCard.appendChild(runList);
      }
      panel.appendChild(runCard);
    };

    // Show Running <N> above Threads ONLY when tasks are actively running; otherwise prioritize the 4 semantic Threads above the fold
    if (model.liveRunningRows.length > 0) {
      appendRunningCard();
    }

    // 2. Progress Ring Bar + Collapsible N threads chevron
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

    const anyExpanded = model.threads.some((th) => uiState.expandedThreads.has(th.id));
    const threadsBtn = makeEl('button', 'swarm-progress-threads-btn', null, doc);
    threadsBtn.id = 'swarm-btn-toggle-threads';
    threadsBtn.type = 'button';
    threadsBtn.setAttribute('aria-expanded', String(anyExpanded));
    const threadsLabel = model.openThreadsCount === 1
      ? '1 thread open'
      : model.openThreadsCount > 1
      ? `${model.openThreadsCount} threads open`
      : model.threads.length > 1
      ? (anyExpanded ? `Hide ${model.threads.length} thread tasks` : `${model.threads.length} threads done · Show tasks`)
      : 'All threads closed';
    threadsBtn.appendChild(makeEl('span', '', threadsLabel, doc));
    threadsBtn.appendChild(makeEl('span', 'swarm-threads-chevron', '›', doc));
    threadsBtn.addEventListener('click', () => {
      if (anyExpanded) {
        uiState.expandedThreads.clear();
        uiState.allThreadsExpanded = false;
      } else {
        for (const th of model.threads) uiState.expandedThreads.add(th.id);
        uiState.allThreadsExpanded = true;
      }
      patchOverviewPanel(messages, members);
    });
    progBar.appendChild(threadsBtn);
    panel.appendChild(progBar);

    // 3. Semantic Collapsible Threads (ALL 4 visible above the fold on Overview!)
    panel.appendChild(makeEl('h3', 'swarm-section-heading', 'Threads', doc));
    const threadsList = makeEl('div', 'swarm-threads-list', null, doc);
    if (!model.threads.length) {
      threadsList.appendChild(makeEl('p', 'swarm-goal-sub', 'No work threads yet.', doc));
    } else {
      for (const th of model.threads) {
        const card = makeEl('div', 'swarm-thread-card', null, doc);
        card.setAttribute('data-thread-id', th.id);
        const isOpen = uiState.expandedThreads.has(th.id);
        const headBtn = makeEl('button', 'swarm-thread-header', null, doc);
        headBtn.type = 'button';
        headBtn.setAttribute('aria-expanded', String(isOpen));
        headBtn.addEventListener('click', () => {
          if (uiState.expandedThreads.has(th.id)) uiState.expandedThreads.delete(th.id);
          else uiState.expandedThreads.add(th.id);
          patchOverviewPanel(messages, members);
        });

        const main = makeEl('div', 'swarm-thread-main', null, doc);
        const titleRow = makeEl('div', 'swarm-thread-title-row', null, doc);
        const dotCls = th.running > 0 ? 'is-info' : (th.stopped > 0 && th.done < th.total ? 'is-warn' : 'is-ok');
        titleRow.appendChild(makeEl('span', `swarm-status-dot ${dotCls}`, null, doc));
        titleRow.appendChild(makeEl('span', 'swarm-thread-title', formatSwarmDisplayText(th.title, { raw: uiState.raw }), doc));
        titleRow.appendChild(makeEl('span', 'swarm-thread-phase', th.phase, doc));
        main.appendChild(titleRow);
        if (th.summary && th.summary !== th.title) {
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
              ? 'is-info'
              : (task.status === 'stopped' || task.status === 'failed' || task.status === 'unresolved' ? 'is-warn' : 'is-ok');
            left.appendChild(makeEl('span', `swarm-status-dot ${tDot}`, null, doc));
            left.appendChild(makeEl('span', 'swarm-task-title', formatSwarmDisplayText(task.title, { raw: uiState.raw }), doc));
            row.appendChild(left);
            const meta = makeEl('div', 'swarm-task-meta', null, doc);
            if (task.owner) {
              const ownerBtn = makeEl('button', 'swarm-worker-pill', null, doc);
              ownerBtn.type = 'button';
              ownerBtn.appendChild(createPixelBeeSvg(task.owner, 14, doc));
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

    // 4. Evidence Diff / Snapshot Timeline Reel (concise human Before → After lines)
    if (Array.isArray(model.snapshots) && model.snapshots.length > 0) {
      panel.appendChild(makeEl('h3', 'swarm-section-heading', 'Evidence Diff Snapshots', doc));
      const reel = makeEl('div', 'swarm-snapshot-reel', null, doc);
      reel.id = 'swarm-snapshot-reel';
      reel.setAttribute('aria-label', 'Evidence diff snapshot timeline');
      for (const sn of model.snapshots) {
        const sc = makeEl('button', 'swarm-snapshot-card', null, doc);
        sc.type = 'button';
        const sh = makeEl('div', 'swarm-snapshot-head', null, doc);
        sh.appendChild(makeEl('span', '', formatSwarmDisplayText(sn.title, { raw: uiState.raw }), doc));
        if (sn.seq > 0) sh.appendChild(makeEl('span', 'mono-val', `#${sn.seq}`, doc));
        sc.appendChild(sh);
        const hasRealThumb = sn.captureProvenance === 'LIVE_TAB_CAPTURE' &&
          typeof sn.thumbnailDataUrl === 'string' &&
          SAFE_DATA_IMAGE_THUMB_RE.test(sn.thumbnailDataUrl);
        const thumbWrap = makeEl('div', 'swarm-snapshot-thumb-wrap', null, doc);
        if (hasRealThumb) {
          const img = makeEl('img', 'swarm-snapshot-thumb', null, doc);
          img.src = sn.thumbnailDataUrl;
          img.alt = `Live tab capture for ${String(sn.title || 'finding')}`;
          thumbWrap.appendChild(img);
        } else {
          thumbWrap.appendChild(buildEvidenceCardPreviewSvg(sn, doc));
        }
        const cleanEd = sn.edition
          ? String(sn.edition)
              .replace(/\bdatawedge\b/i, 'DataWedge')
              .replace(/\bstagenow\b/i, 'StageNow')
              .replace(/\bemdk\b/i, 'EMDK')
              .replace(/\behs\b/i, 'EHS')
              .slice(0, 26)
          : '';
        const cardBadgeText = hasRealThumb
          ? 'Live Tab Capture'
          : (sn.kind === 'draft_held'
            ? 'Held · Needs Check'
            : (sn.kind === 'already_clear' || sn.kind === 'no_change')
            ? (cleanEd ? `Clear · ${cleanEd}` : 'Already Clear')
            : (cleanEd ? `Verified Diff · ${cleanEd}` : 'Verified Diff'));
        thumbWrap.appendChild(
          makeEl(
            'span',
            `pill swarm-snapshot-provenance${hasRealThumb ? ' pill-ok' : ''}`,
            cardBadgeText,
            doc
          )
        );
        sc.appendChild(thumbWrap);
        const cleanBefore = sn.beforeSummary || formatSwarmDisplayText(sn.before, { raw: uiState.raw }).replace(/\s*EXTRA NAME:[\s\S]*$/i, '').trim();
        const cleanAfter = sn.afterSummary || formatSwarmDisplayText(sn.after, { raw: uiState.raw }).replace(/\s*EXTRA NAME:[\s\S]*$/i, '').trim();
        if (cleanBefore) {
          const bLine = makeEl('div', 'swarm-snapshot-line', null, doc);
          bLine.appendChild(makeEl('span', 'swarm-snapshot-tag is-before', 'Before:', doc));
          bLine.appendChild(doc.createTextNode(` ${cleanBefore}`));
          sc.appendChild(bLine);
        }
        if (cleanAfter) {
          const aLine = makeEl('div', 'swarm-snapshot-line', null, doc);
          aLine.appendChild(makeEl('span', 'swarm-snapshot-tag is-after', 'After:', doc));
          aLine.appendChild(doc.createTextNode(` ${cleanAfter}`));
          sc.appendChild(aLine);
        }
        sc.addEventListener('click', () => {
          if (sn.seq > 0) jumpToBoardSeq(sn.seq);
        });
        reel.appendChild(sc);
      }
      panel.appendChild(reel);
    }

    // 4b. Collapsible Live Progress Universe Strip (canonical pattern summary across all 3 views)
    const canonPat = resolveCanonicalPatternSummary(linkedRunObj);
    const kuModel = buildKnowledgeUniverseFromSwarmSnapshot(uiState.snapshot, linkedRunObj);
    const effPatternCount = linkedRunObj ? canonPat.establishedCount : kuModel.patterns.length;
    const uniDet = makeEl('details', 'swarm-overview-universe-details', null, doc);
    uniDet.id = 'swarm-overview-universe-strip';
    uniDet.open = false;
    const uniSum = makeEl('summary', '', null, doc);
    uniSum.appendChild(makeEl('span', '', 'Live Progress Universe', doc));
    uniSum.appendChild(
      makeEl(
        'span',
        'muted',
        `${kuModel.products.length} products · ${kuModel.questions.length} questions · ${effPatternCount} recurring ${effPatternCount === 1 ? 'pattern' : 'patterns'}`,
        doc
      )
    );
    uniDet.appendChild(uniSum);
    const uniBody = makeEl('div', 'swarm-overview-universe-body', null, doc);
    uniBody.appendChild(
      createKnowledgeUniverseSvg(kuModel, {
        doc,
        scheme: getEffectiveScheme(),
        compact: true,
        lens: 'all',
        selectedNodeId: uiState.kuSelectedNodeId,
        onSelectNode: (node) => {
          uiState.kuSelectedNodeId = node.id;
          uiState.graphMode = 'universe';
          uiState.activeTab = 'graph';
          patchTabs();
          patchActivePanel();
        },
      })
    );
    uniDet.appendChild(uniBody);
    panel.appendChild(uniDet);

    if (model.liveRunningRows.length === 0) {
      appendRunningCard();
    }

    // 5. The Team Strip (Pixel-Bees + Coordinator, showWatchdog: false default)
    panel.appendChild(makeEl('h3', 'swarm-section-heading', 'The team', doc));
    const coord = members.find((m) => m.role === 'coordinator' || m.name === 'coordinator') || {
      name: 'coordinator',
      role: 'coordinator',
      model: uiState.snapshot?.anchor?.coordinator_model || '',
    };
    const coordCard = makeEl('button', 'swarm-team-coord-card', null, doc);
    coordCard.type = 'button';
    coordCard.appendChild(createPixelBeeSvg('coordinator', 44, doc));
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
              : (coord.applied_model || coord.model
                ? `Running ${coord.applied_model || coord.model} · Coordinates assignments and merges verified findings.`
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
    allFrame.appendChild(createAllSwarmBadgeSvg(34, doc));
    allTile.appendChild(allFrame);
    allTile.appendChild(makeEl('span', 'swarm-avatar-caption', 'All', doc));
    allTile.addEventListener('click', () => {
      uiState.memberFilter = 'all';
      uiState.channelFilter = 'all';
      uiState.activeTab = 'board';
      patchTabs();
      patchActivePanel();
    });
    strip.appendChild(allTile);

    for (const m of model.visibleMembers.filter((x) => x.name !== coord.name)) {
      const isCheck = isAutomatedCheckMember(m);
      const tile = makeEl('button', 'swarm-avatar-tile-btn', null, doc);
      tile.type = 'button';
      tile.setAttribute(
        'aria-label',
        `Inspect @${m.name} (${isCheck ? 'Automated Check' : formatMemberStatusLabel(m, { raw: false, snapshot: uiState.snapshot })})`
      );
      tile.setAttribute('title', isCheck ? `${m.name} (Automated Check)` : `@${m.name}`);
      const frame = makeEl('span', 'swarm-avatar-frame', null, doc);
      frame.appendChild(createPixelBeeSvg(m.name, 34, doc));
      frame.appendChild(makeEl('span', `swarm-avatar-corner-dot is-${deriveMemberState(m, uiState.snapshot)}`, null, doc));
      tile.appendChild(frame);
      tile.appendChild(makeEl('span', 'swarm-avatar-caption', isCheck ? m.name : `@${m.name}`, doc));
      tile.addEventListener('click', () => focusMemberInTab(m.name));
      strip.appendChild(tile);
    }
    panel.appendChild(strip);
  };

  // ---------- Keyed Board Feed (preserves scrollTop, caret, focus!) ----------

  const mountBoardShellOnce = () => {
    if (boardShellMounted || !refs) return;
    const panel = refs.panelBoard;
    clearChildren(panel);
    const toolbar = makeEl('div', 'swarm-board-toolbar', null, doc);

    const row1 = makeEl('div', 'swarm-filter-row', null, doc);
    const searchWrap = makeEl('div', 'swarm-search-wrap', null, doc);
    const searchInput = makeEl('input', 'swarm-search-input', null, doc);
    searchInput.id = 'swarm-board-search';
    searchInput.type = 'search';
    searchInput.setAttribute('aria-label', 'Search message board');
    searchInput.placeholder = 'Search posts or @member…';
    searchInput.addEventListener('input', () => {
      uiState.searchQuery = String(searchInput.value || '');
      patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
    });
    searchWrap.appendChild(searchInput);
    row1.appendChild(searchWrap);

    const filterPair = makeEl('div', 'swarm-filter-selects', null, doc);
    const prodSel = makeEl('select', 'swarm-select', null, doc);
    prodSel.id = 'swarm-board-product-filter';
    prodSel.setAttribute('aria-label', 'Filter by Zebra product');
    for (const [val, lbl] of [
      ['all', 'All products'],
      ['datawedge', 'DataWedge'],
      ['stagenow', 'StageNow'],
      ['enterprise-browser', 'Enterprise Browser'],
      ['ehs', 'Enterprise Home Screen'],
      ['emdk', 'EMDK'],
    ]) {
      const opt = makeEl('option', '', lbl, doc);
      opt.value = val;
      prodSel.appendChild(opt);
    }
    prodSel.addEventListener('change', () => {
      uiState.productFilter = prodSel.value || 'all';
      patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
    });
    filterPair.appendChild(prodSel);

    const memberSel = makeEl('select', 'swarm-select', null, doc);
    memberSel.id = 'swarm-board-member-filter';
    memberSel.setAttribute('aria-label', 'Filter by member');
    memberSel.addEventListener('change', () => {
      uiState.memberFilter = memberSel.value || 'all';
      patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
    });
    filterPair.appendChild(memberSel);

    const memberModeSel = makeEl('select', 'swarm-select', null, doc);
    memberModeSel.id = 'swarm-board-member-mode';
    memberModeSel.setAttribute('aria-label', 'Member direction filter');
    for (const [val, lbl] of [
      ['either', 'Either (From / To)'],
      ['from', 'From'],
      ['to', 'To'],
    ]) {
      const opt = makeEl('option', '', lbl, doc);
      opt.value = val;
      memberModeSel.appendChild(opt);
    }
    memberModeSel.addEventListener('change', () => {
      uiState.memberFilterMode = memberModeSel.value || 'either';
      patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
    });
    filterPair.appendChild(memberModeSel);

    const viewerSel = makeEl('select', 'swarm-select', null, doc);
    viewerSel.id = 'swarm-board-viewer';
    viewerSel.setAttribute('aria-label', 'Viewing as');
    viewerSel.addEventListener('change', () => {
      uiState.viewingAs = viewerSel.value || '__all__';
      patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
    });
    filterPair.appendChild(viewerSel);

    const wdBtn = makeEl('button', 'swarm-toggle-btn', 'Health Check', doc);
    wdBtn.id = 'swarm-toggle-watchdog';
    wdBtn.type = 'button';
    wdBtn.addEventListener('click', () => {
      uiState.showWatchdog = !uiState.showWatchdog;
      patchAll();
    });
    row1.appendChild(wdBtn);

    const rawBtn = makeEl('button', 'swarm-toggle-btn', 'Raw', doc);
    rawBtn.id = 'swarm-toggle-raw';
    rawBtn.type = 'button';
    rawBtn.addEventListener('click', () => {
      uiState.raw = !uiState.raw;
      patchAll();
    });
    row1.appendChild(rawBtn);

    const followBtn = makeEl('button', 'swarm-toggle-btn', 'Follow', doc);
    followBtn.id = 'swarm-toggle-follow';
    followBtn.type = 'button';
    followBtn.addEventListener('click', () => {
      uiState.follow = !uiState.follow;
      followBtn.setAttribute('aria-pressed', String(uiState.follow));
      if (uiState.follow && refs.boardFeed && typeof refs.boardFeed.scrollHeight === 'number') {
        refs.boardFeed.scrollTop = refs.boardFeed.scrollHeight;
      }
    });
    row1.appendChild(followBtn);

    const chMgrBtn = makeEl('button', 'swarm-toggle-btn', 'Channels ▾', doc);
    chMgrBtn.id = 'swarm-btn-channels-manager';
    chMgrBtn.type = 'button';
    chMgrBtn.setAttribute('aria-expanded', String(uiState.channelsDrawerOpen));
    chMgrBtn.setAttribute('aria-controls', 'swarm-channel-manager-drawer');
    chMgrBtn.addEventListener('click', async () => {
      uiState.channelsDrawerOpen = !uiState.channelsDrawerOpen;
      chMgrBtn.setAttribute('aria-expanded', String(uiState.channelsDrawerOpen));
      if (uiState.channelsDrawerOpen) {
        await refreshChannelList();
      }
      patchChannelsDrawer();
    });
    row1.appendChild(chMgrBtn);
    toolbar.appendChild(row1);
    toolbar.appendChild(filterPair);

    const chDrawer = makeEl('div', 'swarm-channel-manager-drawer', null, doc);
    chDrawer.id = 'swarm-channel-manager-drawer';
    chDrawer.setAttribute('role', 'region');
    chDrawer.setAttribute('aria-label', 'Channel manager');
    chDrawer.hidden = true;
    toolbar.appendChild(chDrawer);

    const chRow = makeEl('div', 'swarm-channel-tabs', null, doc);
    chRow.setAttribute('role', 'group');
    chRow.setAttribute('aria-label', 'Filter by channel');
    toolbar.appendChild(chRow);
    panel.appendChild(toolbar);

    const feed = makeEl('div', 'swarm-board-feed', null, doc);
    feed.id = 'swarm-board-feed';
    feed.setAttribute('role', 'log');
    feed.setAttribute('aria-live', 'polite');
    feed.setAttribute('aria-label', 'Swarm message board');
    panel.appendChild(feed);

    refs.boardSearch = searchInput;
    refs.boardProductSel = prodSel;
    refs.boardMemberSel = memberSel;
    refs.boardMemberModeSel = memberModeSel;
    refs.boardViewerSel = viewerSel;
    refs.boardWatchdogBtn = wdBtn;
    refs.boardRawBtn = rawBtn;
    refs.boardFollowBtn = followBtn;
    refs.boardChannelsMgrBtn = chMgrBtn;
    refs.boardChannelsDrawer = chDrawer;
    refs.boardChannelsRow = chRow;
    refs.boardFeed = feed;
    boardShellMounted = true;
  };

  const patchChannelsDrawer = () => {
    const drawer = refs?.boardChannelsDrawer;
    if (!drawer) return;
    drawer.hidden = !uiState.channelsDrawerOpen;
    if (refs.boardChannelsMgrBtn) {
      refs.boardChannelsMgrBtn.setAttribute('aria-expanded', String(uiState.channelsDrawerOpen));
    }
    if (!uiState.channelsDrawerOpen) return;
    clearChildren(drawer);
    const readOnly = getEffReadOnly();
    const members = getCurrentMembers().filter((m) => m.phase !== 'KILLED');
    const registry = normalizeChannelRegistry(uiState.snapshot, getCurrentMessages());
    const channels = uiState.channelsCache.length > 0
      ? uiState.channelsCache
      : [
          { name: 'main', topic: 'Primary team coordination channel', subscriberCount: members.length, archived: false },
          ...Object.values(registry).filter((c) => c && c.name && c.name !== 'main').map((c) => ({
            name: c.name,
            topic: c.topic || '',
            subscriberCount: Array.isArray(c.members) ? c.members.length : 0,
            archived: Boolean(c.archived),
          })),
        ];

    const head = makeEl('div', 'swarm-channel-mgr-head', null, doc);
    head.appendChild(makeEl('strong', '', 'Channels', doc));
    head.appendChild(makeEl('span', 'muted', 'Blind audit guardrails stay active on #cases and #verify.', doc));
    drawer.appendChild(head);

    const list = makeEl('div', 'swarm-channel-mgr-list', null, doc);
    const memberPick = !readOnly && members.length > 0 ? makeEl('select', 'swarm-select', null, doc) : null;
    if (memberPick) {
      memberPick.id = 'swarm-channel-member-select';
      memberPick.setAttribute('aria-label', 'Member for channel subscribe or unsubscribe');
      for (const m of members) {
        const opt = makeEl('option', '', `@${m.name}`, doc);
        opt.value = m.name;
        memberPick.appendChild(opt);
      }
      memberPick.value = uiState.channelsSelectedMember && members.some((m) => m.name === uiState.channelsSelectedMember)
        ? uiState.channelsSelectedMember
        : members[0].name;
      memberPick.addEventListener('change', () => {
        uiState.channelsSelectedMember = memberPick.value;
      });
    }

    const DEFAULT_CHANNEL_TOPICS = {
      main: 'Primary team coordination and milestone updates',
      intake: 'Collect public forum questions and check links',
      docs: 'Fetch official TechDocs pages and verify version labels',
      cases: 'Independent case-by-case checks (blind Pass 1)',
      verify: 'Independent citation and quote verification',
      review: 'Post-barrier peer review and debate',
      synthesize: 'Draft Before → After edits and executive summary',
      patterns: 'Group recurring cross-case documentation issues',
    };
    for (const ch of channels) {
      const row = makeEl('div', 'swarm-channel-mgr-row', null, doc);
      const info = makeEl('div', 'swarm-channel-mgr-info', null, doc);
      const switchBtn = makeEl('button', 'swarm-channel-chip', `#${ch.name}`, doc);
      switchBtn.type = 'button';
      switchBtn.setAttribute('aria-pressed', String(uiState.channelFilter === ch.name));
      switchBtn.addEventListener('click', () => {
        uiState.channelFilter = ch.name;
        patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
        patchChannelsDrawer();
      });
      info.appendChild(switchBtn);
      const memberCount = Number(ch.subscriberCount) || 0;
      info.appendChild(makeEl('span', 'pill', `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`, doc));
      if (ch.archived) info.appendChild(makeEl('span', 'pill pill-warn', 'Archived', doc));
      if (ch.name === 'cases' || ch.name === 'verify') {
        const blindPill = makeEl('span', 'pill pill-info', 'Independent review', doc);
        blindPill.title = 'Keeps initial audits isolated before peer review.';
        info.appendChild(blindPill);
      }
      const topicText = formatSwarmDisplayText(ch.topic || DEFAULT_CHANNEL_TOPICS[ch.name] || 'Team discussion channel', { raw: uiState.raw });
      if (topicText) info.appendChild(makeEl('span', 'swarm-channel-topic', topicText, doc));
      row.appendChild(info);

      if (!readOnly && !ch.archived && ch.name !== 'main') {
        const acts = makeEl('div', 'btn-row', null, doc);
        const subBtn = makeEl('button', 'btn-sm', 'Sub', doc);
        subBtn.type = 'button';
        subBtn.addEventListener('click', async () => {
          const target = memberPick?.value || uiState.channelsSelectedMember || members[0]?.name || '';
          const res = await invokeChannelOp({ op: 'subscribe', channel: ch.name, member: target });
          if (!res?.ok) {
            setFeedback(res?.error || res?.errorCode || 'Subscribe refused.', 'danger');
            return;
          }
          await refreshChannelList();
          setFeedback(`Subscribed @${target} to #${ch.name}.`, 'ok');
          patchChannelsDrawer();
        });
        acts.appendChild(subBtn);
        const unsubBtn = makeEl('button', 'btn-sm', 'Unsub', doc);
        unsubBtn.type = 'button';
        unsubBtn.addEventListener('click', async () => {
          const target = memberPick?.value || uiState.channelsSelectedMember || members[0]?.name || '';
          const res = await invokeChannelOp({ op: 'unsubscribe', channel: ch.name, member: target });
          if (!res?.ok) {
            setFeedback(res?.error || res?.errorCode || 'Unsubscribe refused.', 'danger');
            return;
          }
          await refreshChannelList();
          setFeedback(`Unsubscribed @${target} from #${ch.name}.`, 'ok');
          patchChannelsDrawer();
        });
        acts.appendChild(unsubBtn);
        const archBtn = makeEl('button', 'btn-sm btn-ghost', 'Archive', doc);
        archBtn.type = 'button';
        archBtn.addEventListener('click', async () => {
          const res = await invokeChannelOp({ op: 'archive', channel: ch.name });
          if (!res?.ok) {
            setFeedback(res?.error || res?.errorCode || 'Archive failed.', 'danger');
            return;
          }
          await refreshChannelList();
          setFeedback(`Archived #${ch.name}.`, 'ok');
          patchChannelsDrawer();
        });
        acts.appendChild(archBtn);
        row.appendChild(acts);
      }
      list.appendChild(row);
    }
    drawer.appendChild(list);

    if (!readOnly) {
      const form = makeEl('div', 'swarm-channel-create-row', null, doc);
      if (memberPick) form.appendChild(memberPick);
      const nameIn = makeEl('input', 'swarm-search-input', null, doc);
      nameIn.id = 'swarm-channel-create-name';
      nameIn.type = 'text';
      nameIn.placeholder = 'New channel (e.g. triage)';
      nameIn.setAttribute('aria-label', 'New channel name');
      const topicIn = makeEl('input', 'swarm-search-input', null, doc);
      topicIn.id = 'swarm-channel-create-topic';
      topicIn.type = 'text';
      topicIn.placeholder = 'Optional topic…';
      topicIn.setAttribute('aria-label', 'New channel topic');
      const createBtn = makeEl('button', 'btn-primary btn-sm', 'Create Channel', doc);
      createBtn.id = 'swarm-channel-create-btn';
      createBtn.type = 'button';
      createBtn.addEventListener('click', async () => {
        const chName = String(nameIn.value || '').trim().replace(/^#/, '').toLowerCase();
        const topic = String(topicIn.value || '').trim();
        if (!chName) return;
        const res = await invokeChannelOp({ op: 'create', channel: chName, topic });
        if (!res?.ok) {
          setFeedback(res?.error || res?.errorCode || 'Could not create channel.', 'danger');
          return;
        }
        await refreshChannelList();
        nameIn.value = '';
        topicIn.value = '';
        setFeedback(`Created channel #${chName}.`, 'ok');
        patchChannelsDrawer();
      });
      form.appendChild(nameIn);
      form.appendChild(topicIn);
      form.appendChild(createBtn);
      drawer.appendChild(form);
    }
  };

  const buildBoardPostElement = (msg, members) => {
    const seqNum = Number(msg.seq);
    const kind = String(msg.kind || '');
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
    senderGroup.appendChild(createPixelBeeSvg(msg.agent || 'coordinator', 18, doc));
    senderGroup.appendChild(makeEl('span', 'swarm-post-agent', msg.agent === 'user' ? 'You' : `@${msg.agent || 'coordinator'}`, doc));

    const recipients = extractRecipientsForMessage(msg, members);
    for (const r of recipients) {
      const chip = makeEl('button', 'swarm-recipient-chip', `→ @${r}`, doc);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        if (r === 'all') uiState.memberFilter = 'all';
        else uiState.memberFilter = r;
        patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
      });
      senderGroup.appendChild(chip);
    }

    senderGroup.appendChild(makeEl('span', 'pill', `#${msg.channel || 'main'}`, doc));
    const kindLabel = formatKindLabel(kind, { raw: uiState.raw });
    if (kindLabel) senderGroup.appendChild(makeEl('span', 'pill pill-info', kindLabel, doc));
    const senderMember = members.find((m) => m.name === msg.agent);
    if (senderMember && isWatchdogMember(senderMember)) {
      senderGroup.appendChild(makeEl('span', 'pill pill-warn', uiState.raw ? 'monitor' : 'Health Check', doc));
    } else if (msg.isAutomatedCheck === true || isAutomatedCheckMember(senderMember || msg.agent)) {
      senderGroup.appendChild(makeEl('span', 'swarm-check-pill', 'Automated Check', doc));
    }
    const rawMsgCheck = String(msg.summaryText || msg.text || '');
    if (/\b8-rule\b/i.test(rawMsgCheck)) {
      senderGroup.appendChild(makeEl('span', 'pill', '10-rule live linter (v1.2.1)', doc));
    }
    head.appendChild(senderGroup);

    const rightMeta = makeEl('div', 'swarm-post-sender-group', null, doc);
    const seqBtn = makeEl('button', 'swarm-seq-btn', `#${seqNum}`, doc);
    seqBtn.type = 'button';
    seqBtn.setAttribute('aria-label', `Jump to post number ${seqNum}`);
    seqBtn.addEventListener('click', () => jumpToBoardSeq(seqNum));
    rightMeta.appendChild(seqBtn);
    if (msg.time) rightMeta.appendChild(makeEl('span', 'swarm-post-time', String(msg.time), doc));
    head.appendChild(rightMeta);
    post.appendChild(head);

    const resolvedBodyText = resolveMessageDisplayText(msg, { raw: uiState.raw, devMode: uiState.devMode });
    const isLong = resolvedBodyText.length > LONG_POST_CHARS || resolvedBodyText.split('\n').length > LONG_POST_LINES;
    const isExpanded = uiState.expandedPosts.has(seqNum);
    const displayBody = isLong && !isExpanded ? `${resolvedBodyText.slice(0, LONG_POST_CHARS)}…` : resolvedBodyText;

    const bodyEl = makeEl('div', 'swarm-post-body', null, doc);
    if (uiState.raw) bodyEl.setAttribute('data-raw-evidence', 'true');
    appendTokenizedMessageBody(bodyEl, displayBody, {
      raw: uiState.raw,
      doc,
      diff: msg.diff || (msg.originalExcerpt && msg.proposedWording ? { originalExcerpt: msg.originalExcerpt, proposedWording: msg.proposedWording } : null),
      onMentionClick: (tok) => {
        if (tok.startsWith('@#')) {
          uiState.channelFilter = tok.slice(2).toLowerCase();
        } else {
          const who = tok.slice(1).toLowerCase();
          uiState.memberFilter = who === 'all' ? 'all' : who;
        }
        patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
      },
    });
    post.appendChild(bodyEl);

    const postActions = makeEl('div', 'swarm-post-actions', null, doc);
    if (isLong) {
      const expBtn = makeEl('button', 'btn-sm swarm-expand-btn', isExpanded ? 'Show less' : 'Show full post', doc);
      expBtn.type = 'button';
      expBtn.setAttribute('aria-expanded', String(isExpanded));
      expBtn.addEventListener('click', () => {
        if (uiState.expandedPosts.has(seqNum)) uiState.expandedPosts.delete(seqNum);
        else uiState.expandedPosts.add(seqNum);
        patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
      });
      postActions.appendChild(expBtn);
    }
    if (!getEffReadOnly() || uiState.devMode) {
      const forkBtn = makeEl('button', 'btn-sm btn-ghost swarm-fork-btn', `Fork from #${seqNum}`, doc);
      forkBtn.type = 'button';
      forkBtn.setAttribute('aria-label', `Fork swarm checkpoint from post ${seqNum}`);
      forkBtn.addEventListener('click', () => {
        void handleForkFromSeq(seqNum);
      });
      postActions.appendChild(forkBtn);
    }
    post.appendChild(postActions);

    return post;
  };

  const patchBoardFeed = (messages, members, channelRegistry) => {
    mountBoardShellOnce();
    const feed = refs.boardFeed;
    if (!feed) return;

    // Keep toolbar controls synced without destroying focus/caret
    if (refs.boardSearch.value !== uiState.searchQuery && doc?.activeElement !== refs.boardSearch) {
      refs.boardSearch.value = uiState.searchQuery;
    }
    const senderSet = ['all', ...[...new Set(['user', ...members.map((m) => m.name), ...messages.map((m) => m.agent).filter(Boolean)])].sort()];
    if (Array.from(refs.boardMemberSel.childNodes || []).map((o) => o.value).join(',') !== senderSet.join(',')) {
      clearChildren(refs.boardMemberSel);
      for (const sName of senderSet) {
        const opt = makeEl('option', '', sName === 'all' ? 'All members' : (sName === 'user' ? 'You' : `@${sName}`), doc);
        opt.value = sName;
        refs.boardMemberSel.appendChild(opt);
      }
    }
    refs.boardMemberSel.value = uiState.memberFilter;
    if (refs.boardMemberModeSel) {
      refs.boardMemberModeSel.value = uiState.memberFilterMode;
      refs.boardMemberModeSel.hidden = uiState.memberFilter === 'all' && !uiState.devMode;
    }
    if (refs.boardProductSel) {
      refs.boardProductSel.value = uiState.productFilter;
    }

    const viewerList = ['__all__', ...members.map((m) => m.name)];
    if (Array.from(refs.boardViewerSel.childNodes || []).map((o) => o.value).join(',') !== viewerList.join(',')) {
      clearChildren(refs.boardViewerSel);
      for (const vName of viewerList) {
        const opt = makeEl('option', '', vName === '__all__' ? 'Viewing as: All' : `Viewing as: @${vName}`, doc);
        opt.value = vName;
        refs.boardViewerSel.appendChild(opt);
      }
    }
    refs.boardViewerSel.value = uiState.viewingAs;

    // Simple View (default) hides developer/forensic controls; Developer Log reveals them cleanly
    refs.boardViewerSel.hidden = !uiState.devMode && uiState.viewingAs === '__all__';
    refs.boardWatchdogBtn.hidden = !uiState.devMode && !uiState.showWatchdog;
    refs.boardRawBtn.hidden = !uiState.devMode && !uiState.raw;
    refs.boardChannelsRow.hidden = !uiState.devMode && uiState.channelFilter === 'all';

    refs.boardWatchdogBtn.setAttribute('aria-pressed', String(uiState.showWatchdog));
    refs.boardRawBtn.setAttribute('aria-pressed', String(uiState.raw));
    refs.boardFollowBtn.setAttribute('aria-pressed', String(uiState.follow));

    // Patch channel chips
    const channelCounts = new Map();
    for (const m of messages) {
      const ch = String(m?.channel || 'main');
      channelCounts.set(ch, (channelCounts.get(ch) || 0) + 1);
    }
    const chList = ['all', ...collectChannelNames(uiState.snapshot, messages).filter((ch) => ch === 'main' || (channelCounts.get(ch) || 0) >= 1 || uiState.channelFilter === ch)];
    clearChildren(refs.boardChannelsRow);
    for (const ch of chList) {
      const chip = makeEl('button', 'swarm-channel-chip', ch === 'all' ? 'All' : `#${ch}`, doc);
      chip.type = 'button';
      if (ch !== 'all') chip.setAttribute('data-channel', ch);
      chip.setAttribute('aria-pressed', String(uiState.channelFilter === ch));
      chip.addEventListener('click', () => {
        uiState.channelFilter = ch;
        patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
      });
      refs.boardChannelsRow.appendChild(chip);
    }

    // Track near-bottom state BEFORE mutating DOM
    const prevScrollTop = Number(feed.scrollTop) || 0;
    const prevScrollHeight = Number(feed.scrollHeight) || 0;
    const prevClientHeight = Number(feed.clientHeight) || 0;
    const wasNearBottom = prevClientHeight === 0 || (prevScrollHeight - prevScrollTop - prevClientHeight) <= FOLLOW_NEAR_BOTTOM_PX;

    const visibleMessages = getVisibleBoardMessages(messages, members, channelRegistry);
    const headSeq = getHeadSeq(uiState.snapshot, messages);
    const readOnly = getEffReadOnly();
    const isCompleted = isSwarmCompleted(uiState.snapshot);

    // Truthful New divider: userLastReadSeq for All, member.last_read_seq for specific viewer (suppress on fresh forks)
    let unreadAfterSeq = null;
    const isFreshFork = Boolean(uiState.snapshot?.meta?.forkedFrom || uiState.snapshot?.anchor?.forked_from_seq);
    if (visibleMessages.length > 0 && headSeq > 0 && !(readOnly && isCompleted && uiState.viewingAs === '__all__') && !(isFreshFork && uiState.viewingAs === '__all__')) {
      let cursor = null;
      if (uiState.viewingAs !== '__all__') {
        const viewerObj = members.find((m) => m.name === uiState.viewingAs);
        if (viewerObj && Number.isFinite(Number(viewerObj.last_read_seq))) cursor = Number(viewerObj.last_read_seq);
      } else {
        cursor = getUserLastReadSeq(uiState.snapshot, messages);
      }
      if (cursor !== null && cursor < headSeq && visibleMessages.some((m) => Number(m.seq) > cursor)) {
        unreadAfterSeq = cursor;
      }
    }

    // Empty state cleanup
    const emptyEl = feed.querySelector?.('.swarm-board-empty');
    if (visibleMessages.length === 0) {
      clearChildren(feed);
      boardFeedNodes.clear();
      boardUnreadNode = null;
      const p = makeEl('p', 'swarm-goal-sub swarm-board-empty', 'No messages match the current filters.', doc);
      feed.appendChild(p);
      return;
    }
    if (emptyEl) emptyEl.remove?.();

    const isRoutineHeartbeat = (m) => {
      if (uiState.devMode || uiState.raw || uiState.searchQuery.trim() || uiState.memberFilter !== 'all' || uiState.channelFilter !== 'all') return false;
      const t = String(m?.summaryText || m?.text || '');
      return /^(?:Started automatic progress health check|Started automated official guide search|Intake complete:|Docs lint complete:|Started cross-question writing pattern check)/i.test(t.trim());
    };
    const routineMsgs = visibleMessages.filter(isRoutineHeartbeat);
    const substantiveMsgs = visibleMessages.filter((m) => !isRoutineHeartbeat(m));
    let routineToggleNode = feed.querySelector?.('.swarm-routine-toggle') || null;
    if (routineMsgs.length > 0 && uiState.showRoutinePosts !== true) {
      if (!routineToggleNode) {
        routineToggleNode = makeEl('button', 'swarm-routine-toggle btn-sm btn-ghost', '', doc);
        routineToggleNode.type = 'button';
        routineToggleNode.addEventListener('click', () => {
          uiState.showRoutinePosts = true;
          patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
        });
      }
      routineToggleNode.textContent = `Show routine status updates (${routineMsgs.length})`;
    } else if (routineToggleNode) {
      routineToggleNode.remove?.();
      routineToggleNode = null;
    }

    const desiredSeqs = new Set((uiState.showRoutinePosts ? visibleMessages : substantiveMsgs).map((m) => Number(m.seq)));
    // Remove obsolete keyed article nodes
    for (const [seq, rec] of [...boardFeedNodes.entries()]) {
      if (!desiredSeqs.has(seq)) {
        rec.el.remove?.();
        boardFeedNodes.delete(seq);
      }
    }

    // Remove old unread divider if hidden or seq changed
    if (boardUnreadNode && unreadAfterSeq === null) {
      boardUnreadNode.remove?.();
      boardUnreadNode = null;
    } else if (boardUnreadNode && boardUnreadNode.getAttribute('data-unread-after') !== String(unreadAfterSeq)) {
      boardUnreadNode.remove?.();
      boardUnreadNode = null;
    }

    // Build ordered desired node sequence and reconcile in-place preserving untouched article DOM nodes!
    const orderedNodes = [];
    if (routineToggleNode) orderedNodes.push(routineToggleNode);
    let insertedUnread = false;
    for (const msg of (uiState.showRoutinePosts ? visibleMessages : substantiveMsgs)) {
      const seqNum = Number(msg.seq);
      if (!insertedUnread && unreadAfterSeq !== null && seqNum > unreadAfterSeq) {
        if (!boardUnreadNode) {
          boardUnreadNode = makeEl('div', 'swarm-unread-divider', 'New', doc);
          boardUnreadNode.setAttribute('role', 'separator');
          boardUnreadNode.setAttribute('aria-label', 'New unread messages');
          boardUnreadNode.setAttribute('data-unread-after', String(unreadAfterSeq));
        }
        orderedNodes.push(boardUnreadNode);
        insertedUnread = true;
      }

      const sig = `${msg.agent || ''}|${msg.channel || ''}|${msg.kind || ''}|${msg.summaryText || ''}|${msg.text || ''}|${uiState.raw ? 1 : 0}|${uiState.devMode ? 1 : 0}|${uiState.highlightedSeq === seqNum ? 1 : 0}|${uiState.expandedPosts.has(seqNum) ? 1 : 0}|${msg.originalExcerpt || ''}|${msg.proposedWording || ''}`;
      let rec = boardFeedNodes.get(seqNum);
      if (!rec) {
        rec = { el: buildBoardPostElement(msg, members), sig };
        boardFeedNodes.set(seqNum, rec);
      } else if (rec.sig !== sig) {
        const replacement = buildBoardPostElement(msg, members);
        if (rec.el.parentNode === feed && feed.replaceChild) {
          feed.replaceChild(replacement, rec.el);
        }
        rec = { el: replacement, sig };
        boardFeedNodes.set(seqNum, rec);
      }
      orderedNodes.push(rec.el);
    }

    // Sync exact order with minimal DOM moves
    for (let i = 0; i < orderedNodes.length; i += 1) {
      const want = orderedNodes[i];
      const cur = feed.childNodes[i];
      if (cur !== want) {
        if (cur && feed.insertBefore) {
          feed.insertBefore(want, cur);
        } else {
          feed.appendChild(want);
        }
      }
    }
    while (feed.childNodes.length > orderedNodes.length) {
      feed.removeChild(feed.childNodes[feed.childNodes.length - 1]);
    }

    if (uiState.follow && wasNearBottom && typeof feed.scrollHeight === 'number') {
      feed.scrollTop = feed.scrollHeight;
    } else {
      feed.scrollTop = prevScrollTop;
    }
  };

  // ---------- Members Tab (Search + Clean Cards + Expandable Focus-Trapped Drawer) ----------

  const getLatestPostSnippet = (member, messages) => {
    if (member.current_tool) return formatToolCallPlainSummary(member.current_tool);
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].agent === member.name) {
        const display = resolveMessageDisplayText(messages[i], { raw: uiState.raw, devMode: uiState.devMode })
          .replace(/https?:\/\/[^\s<>)"']+/gi, 'official guide');
        return display.replace(/\s+/g, ' ').slice(0, 120);
      }
    }
    return '';
  };

  const renderMemberCard = (member, messages, { helperDepth = 0, parentName = '' } = {}) => {
    const isCoord = member.role === 'coordinator' || member.name === 'coordinator';
    const isCheck = isAutomatedCheckMember(member);
    const isFocused = uiState.focusedMember === member.name;
    const depthCls = helperDepth > 0 ? ` is-helper-depth-${Math.min(4, helperDepth)}` : '';
    const card = makeEl('article', `swarm-member-card${isFocused ? ' is-focused' : ''}${depthCls}`, null, doc);
    card.setAttribute('data-member', member.name);
    if (helperDepth > 0 && parentName) {
      card.setAttribute('data-added-by', parentName);
    }

    const top = makeEl('div', 'swarm-member-top', null, doc);
    const ident = makeEl('div', 'swarm-member-identity', null, doc);
    ident.appendChild(createPixelBeeSvg(member.name, 34, doc));
    const metaCol = makeEl('div', 'swarm-member-meta-col', null, doc);
    const nameRow = makeEl('div', 'swarm-member-name-row', null, doc);
    nameRow.appendChild(makeEl('span', 'swarm-member-name', isCoord ? 'Coordinator' : `@${member.name}`, doc));
    if (helperDepth > 0 && parentName) {
      nameRow.appendChild(makeEl('span', 'pill swarm-helper-pill', `↳ helper of @${parentName}`, doc));
    }
    const tone = formatMemberStatusTone(member, uiState.snapshot);
    nameRow.appendChild(makeEl('span', `pill${tone === 'ok' ? ' pill-ok' : tone === 'warn' ? ' pill-warn' : tone === 'info' ? ' pill-info' : ''}`, formatMemberStatusLabel(member, { raw: uiState.raw, snapshot: uiState.snapshot }), doc));
    if (isCheck) {
      nameRow.appendChild(makeEl('span', 'swarm-check-pill', 'Automated Check', doc));
    }
    if (isWatchdogMember(member)) {
      nameRow.appendChild(makeEl('span', 'pill', uiState.raw ? 'monitor' : 'Health Check', doc));
    }
    metaCol.appendChild(nameRow);

    const stats = makeEl('div', 'swarm-member-stats', null, doc);
    const postStats = computeMemberLastPostStats(member, messages);
    stats.appendChild(makeEl('span', '', isCheck ? 'Deterministic Local ($0)' : formatWorkspaceLabel(member.workspace_mode, { raw: uiState.raw }), doc));
    const wakeLabel = String(member.wake_mode || 'mentions');
    stats.appendChild(makeEl('span', 'mono-val', `wake: ${wakeLabel}`, doc));
    const postedLabel = postStats.postCount > 0
      ? `Posted #${postStats.lastPostSeq} (${postStats.postCount})`
      : (postStats.lastPostSeq > 0 ? `Posted #${postStats.lastPostSeq}` : 'No posts yet');
    stats.appendChild(makeEl('span', 'mono-val', `Read #${Number(member.last_read_seq) || 0} · ${postedLabel}`, doc));
    if (uiState.devMode) {
      const chs = safeChannelsAt(member, messages, getHeadSeq(uiState.snapshot, messages));
      stats.appendChild(makeEl('span', 'mono-val', chs.includes('*') ? 'All channels' : chs.map((c) => `#${c}`).join(' '), doc));
    }
    metaCol.appendChild(stats);

    const snippet = getLatestPostSnippet(member, messages);
    if (snippet) {
      metaCol.appendChild(makeEl('span', 'swarm-member-snippet', formatSwarmDisplayText(snippet, { raw: uiState.raw }), doc));
    }
    ident.appendChild(metaCol);
    top.appendChild(ident);

    const right = makeEl('div', 'swarm-member-card-right', null, doc);
    if (isCheck) {
      right.appendChild(makeEl('span', 'swarm-check-pill', 'Local Check', doc));
    } else {
      const rawModel = String(member.applied_model || member.desired_model || member.model || 'AI model');
      const shownModel = (uiState.devMode || uiState.raw)
        ? rawModel
        : formatSwarmDisplayText(rawModel, { raw: false });
      right.appendChild(makeEl('span', 'pill', shownModel, doc));
    }
    const inspectBtn = makeEl('button', 'btn-sm', 'Inspect', doc);
    inspectBtn.type = 'button';
    inspectBtn.addEventListener('click', () => openMemberDrawer(member.name, { openerEl: inspectBtn }));
    right.appendChild(inspectBtn);
    top.appendChild(right);
    card.appendChild(top);
    return card;
  };

  const patchMembersPanel = (messages, members) => {
    const panel = refs.panelMembers;
    if (!refs.membersListHost) {
      clearChildren(panel);
      const toolbar = makeEl('div', 'swarm-members-toolbar', null, doc);
      const searchWrap = makeEl('div', 'swarm-search-wrap', null, doc);
      const mSearch = makeEl('input', 'swarm-search-input', null, doc);
      mSearch.id = 'swarm-members-search';
      mSearch.type = 'search';
      mSearch.setAttribute('aria-label', 'Search members');
      mSearch.placeholder = 'Search members…';
      mSearch.addEventListener('input', () => {
        uiState.membersSearchQuery = String(mSearch.value || '');
        patchMembersPanel(getCurrentMessages(), getCurrentMembers());
      });
      searchWrap.appendChild(mSearch);
      toolbar.appendChild(searchWrap);

      const rightRow = makeEl('div', 'btn-row', null, doc);
      const wdBtn = makeEl('button', 'swarm-toggle-btn', 'Health Check', doc);
      wdBtn.id = 'swarm-members-toggle-watchdog';
      wdBtn.type = 'button';
      wdBtn.addEventListener('click', () => {
        uiState.showWatchdog = !uiState.showWatchdog;
        patchAll();
      });
      rightRow.appendChild(wdBtn);
      const cntLbl = makeEl('span', 'muted', '', doc);
      rightRow.appendChild(cntLbl);
      toolbar.appendChild(rightRow);
      panel.appendChild(toolbar);

      const listHost = makeEl('div', 'swarm-member-group', null, doc);
      panel.appendChild(listHost);
      membersSearchInputRef = mSearch;
      refs.membersWatchdogBtn = wdBtn;
      refs.membersCountLabel = cntLbl;
      refs.membersListHost = listHost;
    }

    if (membersSearchInputRef && membersSearchInputRef.value !== uiState.membersSearchQuery && doc?.activeElement !== membersSearchInputRef) {
      membersSearchInputRef.value = uiState.membersSearchQuery;
    }
    refs.membersWatchdogBtn.setAttribute('aria-pressed', String(uiState.showWatchdog));
    refs.membersWatchdogBtn.textContent = uiState.showWatchdog ? 'Hide Health Check (@monitor)' : 'Show Health Check (@monitor)';
    refs.membersWatchdogBtn.hidden = false;

    const q = uiState.membersSearchQuery.trim().toLowerCase();
    const visible = members
      .filter((m) => uiState.showWatchdog || !isWatchdogMember(m))
      .filter((m) => !q || `${m.name} ${m.role || ''} ${m.model || ''} ${m.current_tool || ''}`.toLowerCase().includes(q));
    const coords = visible.filter((m) => m.role === 'coordinator' || m.name === 'coordinator');
    const checks = visible.filter((m) => !coords.includes(m) && isAutomatedCheckMember(m) && deriveMemberState(m, uiState.snapshot) !== 'killed');
    const llmMembers = visible.filter((m) => !coords.includes(m) && !isAutomatedCheckMember(m));
    const active = llmMembers.filter((m) => deriveMemberState(m, uiState.snapshot) === 'working');
    const standing = llmMembers.filter((m) => {
      const st = deriveMemberState(m, uiState.snapshot);
      return st === 'waiting' || st === 'stopped' || st === 'completed';
    });
    const retired = visible.filter((m) => m.role !== 'coordinator' && m.name !== 'coordinator' && deriveMemberState(m, uiState.snapshot) === 'killed');

    const hiddenMonitorCnt = uiState.showWatchdog
      ? 0
      : members.filter((m) => isWatchdogMember(m) && deriveMemberState(m, uiState.snapshot) !== 'killed').length;
    refs.membersCountLabel.textContent = `${coords.length + active.length + standing.length} AI agents${checks.length ? ` · ${checks.length} automated checks` : ''}${hiddenMonitorCnt ? ` · ${hiddenMonitorCnt} hidden monitor` : ''}${retired.length ? ` · ${retired.length} retired` : ''}`;
    clearChildren(refs.membersListHost);

    if (visible.length === 0) {
      refs.membersListHost.appendChild(makeEl('p', 'swarm-goal-sub', 'No members match your search.', doc));
      return;
    }

    const appendGroup = (title, list) => {
      if (!list.length) return;
      const grp = makeEl('section', 'swarm-member-group', null, doc);
      const head = makeEl('div', 'swarm-member-group-head', null, doc);
      head.appendChild(makeEl('span', '', title, doc));
      head.appendChild(makeEl('span', 'swarm-count-num', String(list.length), doc));
      grp.appendChild(head);
      const tree = buildMemberHelperTree(list);
      for (const entry of tree) {
        grp.appendChild(renderMemberCard(entry.member, messages, { helperDepth: entry.depth, parentName: entry.parentName }));
      }
      refs.membersListHost.appendChild(grp);
    };

    appendGroup('Coordinator', coords);
    appendGroup('Active', active);
    appendGroup('Standing by', standing);
    appendGroup('Automated Checks (Local · $0)', checks);

    if (retired.length > 0) {
      const det = makeEl('details', 'swarm-retired-details', null, doc);
      det.appendChild(makeEl('summary', '', `Retired (${retired.length})`, doc));
      const body = makeEl('div', 'swarm-retired-body', null, doc);
      for (const m of retired) body.appendChild(renderMemberCard(m, messages));
      det.appendChild(body);
      refs.membersListHost.appendChild(det);
    }
  };

  // ---------- Graph Tab (Pan / Zoom / Drag >=4px / Keyboard / Tooltip / Ellipsis >22) ----------

  const patchGraphTooltip = () => {
    if (!refs?.graphTooltip) return;
    const tip = refs.graphTooltip;
    const nodeName = uiState.hoveredGraphNode;
    if (!nodeName) {
      tip.hidden = true;
      tip.textContent = '';
      return;
    }
    const graph = computeMentionGraphEdges(
      getCurrentMessages(),
      getCurrentMembers().filter((m) => uiState.showWatchdog || !isWatchdogMember(m)),
      uiState.replayLive ? getHeadSeq(uiState.snapshot) : uiState.replaySeq,
      uiState.snapshot
    );
    const n = graph.nodes.find((x) => x.name === nodeName);
    if (!n) {
      tip.hidden = true;
      return;
    }
    tip.hidden = false;
    tip.textContent = `@${n.name} · ${n.state}${n.model ? ` · ${n.model}` : ''} · ${n.postCount} ${n.postCount === 1 ? 'post' : 'posts'} · ${n.incomingMentions} in / ${n.outgoingMentions} out${n.currentTool ? ` · Tool: ${n.currentTool}` : ''}`;
  };

  const patchGraph = () => {
    const panel = refs.panelGraph;
    const messages = getCurrentMessages();
    const members = getCurrentMembers();
    const headSeq = getHeadSeq(uiState.snapshot, messages);
    const effSeq = headSeq === 0
      ? 0
      : (uiState.replayLive ? headSeq : Math.max(1, Math.min(headSeq, uiState.replaySeq || 1)));
    const visibleMembers = members.filter((m) => uiState.showWatchdog || !isWatchdogMember(m));
    const graph = computeMentionGraphEdges(messages, visibleMembers, effSeq, uiState.snapshot);
    const vbW = graph.viewBox?.width || 680;
    const vbH = graph.viewBox?.height || 340;

    // Apply user dragged node coordinates across 50ms snapshots
    for (const node of graph.nodes) {
      const ov = uiState.nodePosOverrides.get(node.name);
      if (ov) {
        node.x = ov.x;
        node.y = ov.y;
      }
    }

    if (swarmKuCanvasCtrl) {
      try { swarmKuCanvasCtrl.destroy(); } catch {}
      swarmKuCanvasCtrl = null;
    }
    clearChildren(panel);

    // Top Graph Mode Switcher: 3D Knowledge Universe | Swarm Mention Graph
    const modeRow = makeEl('div', 'ku-controls-row', null, doc);
    const modeSwitch = makeEl('div', 'swarm-mode-switch', null, doc);
    modeSwitch.setAttribute('role', 'tablist');
    modeSwitch.setAttribute('aria-label', 'Graph visualization mode');
    const kuModeBtn = makeEl('button', 'swarm-mode-btn', '3D Knowledge Universe', doc);
    kuModeBtn.id = 'swarm-graph-mode-universe';
    kuModeBtn.type = 'button';
    kuModeBtn.setAttribute('role', 'tab');
    kuModeBtn.setAttribute('aria-selected', String(uiState.graphMode === 'universe'));
    kuModeBtn.setAttribute('aria-pressed', String(uiState.graphMode === 'universe'));
    kuModeBtn.addEventListener('click', () => {
      uiState.graphMode = 'universe';
      patchGraph();
    });
    const netModeBtn = makeEl('button', 'swarm-mode-btn', 'Swarm Mention Graph', doc);
    netModeBtn.id = 'swarm-graph-mode-network';
    netModeBtn.type = 'button';
    netModeBtn.setAttribute('role', 'tab');
    netModeBtn.setAttribute('aria-selected', String(uiState.graphMode === 'network'));
    netModeBtn.setAttribute('aria-pressed', String(uiState.graphMode === 'network'));
    netModeBtn.addEventListener('click', () => {
      uiState.graphMode = 'network';
      patchGraph();
    });
    modeSwitch.appendChild(kuModeBtn);
    modeSwitch.appendChild(netModeBtn);
    modeRow.appendChild(modeSwitch);

    const appendReplayScrubber = () => {
      const scrub = makeEl('section', 'swarm-scrubber-card', null, doc);
      scrub.setAttribute('aria-label', 'Board replay scrubber');
      const ctrls = makeEl('div', 'swarm-scrubber-controls', null, doc);
      const emptyBoard = headSeq === 0;

      const firstBtn = makeEl('button', 'btn-sm', '⏮', doc);
      firstBtn.id = 'swarm-replay-first';
      firstBtn.type = 'button';
      firstBtn.setAttribute('aria-label', 'First post');
      firstBtn.disabled = emptyBoard || effSeq <= 1;
      firstBtn.addEventListener('click', () => setReplaySeq(1));
      ctrls.appendChild(firstBtn);

      const prevBtn = makeEl('button', 'btn-sm', '◀', doc);
      prevBtn.id = 'swarm-replay-prev';
      prevBtn.type = 'button';
      prevBtn.setAttribute('aria-label', 'Previous post');
      prevBtn.disabled = emptyBoard || effSeq <= 1;
      prevBtn.addEventListener('click', () => setReplaySeq(effSeq - 1));
      ctrls.appendChild(prevBtn);

      const playBtn = makeEl('button', 'btn-sm', uiState.replayPlaying ? '⏸ Pause' : '▶ Play', doc);
      playBtn.id = 'swarm-replay-play';
      playBtn.type = 'button';
      playBtn.setAttribute('aria-pressed', String(uiState.replayPlaying));
      playBtn.disabled = emptyBoard;
      playBtn.addEventListener('click', toggleReplayPlay);
      ctrls.appendChild(playBtn);

      const nextBtn = makeEl('button', 'btn-sm', '▶', doc);
      nextBtn.id = 'swarm-replay-next';
      nextBtn.type = 'button';
      nextBtn.setAttribute('aria-label', 'Next post');
      nextBtn.disabled = emptyBoard || effSeq >= headSeq;
      nextBtn.addEventListener('click', () => setReplaySeq(effSeq + 1));
      ctrls.appendChild(nextBtn);

      const lastBtn = makeEl('button', 'btn-sm', '⏭', doc);
      lastBtn.id = 'swarm-replay-last';
      lastBtn.type = 'button';
      lastBtn.setAttribute('aria-label', 'Latest post');
      lastBtn.disabled = emptyBoard || effSeq >= headSeq;
      lastBtn.addEventListener('click', () => setReplaySeq(headSeq));
      ctrls.appendChild(lastBtn);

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

      const isCompletedReadonly = getEffReadOnly() && isSwarmCompleted(uiState.snapshot);
      const liveBtn = makeEl('button', 'swarm-toggle-btn', isCompletedReadonly ? '● End' : '● Live', doc);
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
        const rawPreview = resolveMessageDisplayText(p, { raw: uiState.raw, devMode: uiState.devMode })
          .replace(/https?:\/\/[^\s<>)"']+/gi, 'official guide')
          .replace(/\s+/g, ' ')
          .trim();
        let previewText = rawPreview;
        if (rawPreview.length > 140) {
          const cut = rawPreview.slice(0, 140);
          const sp = cut.lastIndexOf(' ');
          previewText = `${(sp >= 90 ? cut.slice(0, sp) : cut).replace(/[\s.,;:/—–-]+$/, '')}…`;
        }
        snippet.appendChild(makeEl('strong', 'mono-val', `#${p.seq} `, doc));
        snippet.appendChild(makeEl('span', 'mono-val', `@${p.agent || 'coordinator'} — `, doc));
        snippet.appendChild(makeEl('span', '', previewText, doc));
        const jumpBtn = makeEl('button', 'btn-sm btn-ghost', `Jump to #${p.seq}`, doc);
        jumpBtn.type = 'button';
        jumpBtn.addEventListener('click', () => jumpToBoardSeq(p.seq));
        snippet.appendChild(doc.createTextNode(' '));
        snippet.appendChild(jumpBtn);
      }
      scrub.appendChild(snippet);
      panel.appendChild(scrub);
    };

    if (uiState.graphMode === 'universe') {
      const linkedId = resolveLinkedRunId(uiState.snapshot);
      const linkedRunObj = typeof getLinkedRun === 'function' ? getLinkedRun(linkedId) : null;
      const slicedSnap = uiState.snapshot && effSeq > 0
        ? { ...uiState.snapshot, messages: messages.filter((m) => Number(m.seq) <= effSeq) }
        : uiState.snapshot;
      const kuModel = buildKnowledgeUniverseFromSwarmSnapshot(slicedSnap, linkedRunObj);
      const activeSet = new Set(
        visibleMembers.filter((m) => deriveMemberState(m, uiState.snapshot) === 'working').map((m) => m.name)
      );

      // Layout presets (Balanced | Wide Map | Maximize) + Zoom controls
      const kuZoomRow = makeEl('div', 'btn-row', null, doc);
      for (const [lmKey, lmLabel, lmId] of [
        ['balanced', 'Balanced', 'btn-swarm-ku-balanced'],
        ['wide', 'Wide Map', 'btn-swarm-ku-wide'],
        ['maximize', 'Maximize', 'btn-swarm-ku-max'],
      ]) {
        const lmBtn = makeEl('button', `btn-sm${uiState.kuLayoutMode === lmKey ? ' btn-primary' : ' btn-ghost'}`, lmLabel, doc);
        lmBtn.id = lmId;
        lmBtn.type = 'button';
        lmBtn.setAttribute('aria-pressed', String(uiState.kuLayoutMode === lmKey));
        lmBtn.addEventListener('click', () => {
          uiState.kuLayoutMode = lmKey;
          patchGraph();
        });
        kuZoomRow.appendChild(lmBtn);
      }
      const kuOut = makeEl('button', 'btn-sm', '−', doc);
      kuOut.type = 'button';
      kuOut.setAttribute('aria-label', 'Zoom out Knowledge Universe');
      kuOut.addEventListener('click', () => {
        if (swarmKuCanvasCtrl) swarmKuCanvasCtrl.zoomOut();
        else {
          uiState.kuZoom = clampNum(uiState.kuZoom / 1.2, 0.7, 2.0, 1);
          patchGraph();
        }
      });
      const kuFit = makeEl('button', 'btn-sm', 'Fit', doc);
      kuFit.type = 'button';
      kuFit.addEventListener('click', () => {
        if (swarmKuCanvasCtrl) swarmKuCanvasCtrl.fitView();
        else {
          uiState.kuZoom = 1;
          patchGraph();
        }
      });
      const kuIn = makeEl('button', 'btn-sm', '+', doc);
      kuIn.type = 'button';
      kuIn.setAttribute('aria-label', 'Zoom in Knowledge Universe');
      kuIn.addEventListener('click', () => {
        if (swarmKuCanvasCtrl) swarmKuCanvasCtrl.zoomIn();
        else {
          uiState.kuZoom = clampNum(uiState.kuZoom * 1.2, 0.7, 2.0, 1);
          patchGraph();
        }
      });
      kuZoomRow.appendChild(kuOut);
      kuZoomRow.appendChild(kuFit);
      kuZoomRow.appendChild(kuIn);
      modeRow.appendChild(kuZoomRow);
      panel.appendChild(modeRow);

      const kuStageWrap = makeEl(
        'div',
        `ku-stage-wrap${uiState.kuLayoutMode === 'wide' ? ' is-wide-map' : (uiState.kuLayoutMode === 'maximize' ? ' is-maximized' : '')}`,
        null,
        doc
      );
      const lensTrack = makeEl('div', 'ku-lens-track', null, doc);
      lensTrack.setAttribute('role', 'group');
      lensTrack.setAttribute('aria-label', 'Knowledge Universe lens');
      for (const [val, lbl] of [
        ['all', 'All Orbits'],
        ['fixes', 'Suggested Fixes'],
        ['ready', 'Ready Replies'],
        ['guides', 'Official Guides'],
        ['patterns', 'Patterns'],
      ]) {
        const chip = makeEl('button', 'ku-lens-chip', lbl, doc);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(uiState.kuLens === val));
        chip.addEventListener('click', () => {
          uiState.kuLens = val;
          if (swarmKuCanvasCtrl) swarmKuCanvasCtrl.setLens(val);
          else patchGraph();
        });
        lensTrack.appendChild(chip);
      }
      kuStageWrap.appendChild(lensTrack);

      const svgFrame = makeEl('div', 'ku-svg-frame', null, doc);
      const canUseReal3dCanvas = Boolean(
        typeof globalThis.HTMLCanvasElement === 'function' &&
        typeof globalThis.requestAnimationFrame === 'function'
      );
      if (canUseReal3dCanvas) {
        const canvasStage = makeEl('div', 'ku-canvas-stage', null, doc);
        const canvasEl = makeEl('canvas', 'ku-3d-canvas', null, doc);
        canvasEl.id = 'swarm-ku-3d-canvas';
        canvasEl.setAttribute('tabindex', '0');
        canvasEl.setAttribute('aria-label', 'Interactive 3D Knowledge Universe');
        canvasStage.appendChild(canvasEl);
        svgFrame.appendChild(canvasStage);
        const canvasGraph = linkedRunObj
          ? buildKnowledgeUniverseGraph(linkedRunObj)
          : buildKnowledgeUniverseGraph({
              status: uiState.snapshot?.anchor?.status || 'COMPLETED',
              caseLedger: kuModel.questions.map((q) => ({
                id: q.caseId || q.id,
                title: q.label,
                product: q.product || 'datawedge',
                finalDisposition: q.bucket === 'fixes' ? 'DOCUMENTATION_REVIEW_CANDIDATE' : (q.bucket === 'ready' ? 'NO_CHANGE_CANDIDATE' : 'UNRESOLVED'),
                cautiousAnswer: q.summary || '',
                evidence: q.targetUrl ? [{ url: q.targetUrl, sectionHeading: q.label }] : [],
              })),
            });
        swarmKuCanvasCtrl = createUniverseController(canvasEl, {
          compact: false,
          onSelectNode: (node) => {
            if (!node) return;
            const matched = (kuModel.nodes || []).find((n) => n.caseId === node.caseId || n.id === node.id || n.label === node.label);
            uiState.kuSelectedNodeId = matched?.id || node.id;
            const inspEl = panel.querySelector('#swarm-ku-inspector');
            if (inspEl) {
              renderKnowledgeUniverseInspector(inspEl, matched || {
                id: node.id,
                kind: node.kind,
                label: node.label || node.shortLabel || 'Zebra TechDocs',
                summary: node.summary || '',
                bucket: node.bucket || 'guide',
                targetUrl: node.url || '',
                replyText: node.copyableCitedReply || '',
              }, {
                doc,
                onJumpToReport: typeof onJumpToReports === 'function' ? () => onJumpToReports(linkedId, uiState.snapshot) : null,
                onCopyReply: async (replyText) => {
                  try {
                    await globalThis.navigator?.clipboard?.writeText?.(replyText);
                    setFeedback('Copied verified cited reply.', 'ok');
                  } catch {
                    setFeedback('Clipboard copy blocked.', 'danger');
                  }
                },
              });
            }
          },
        });
        swarmKuCanvasCtrl.setTheme({ scheme: getEffectiveScheme() });
        swarmKuCanvasCtrl.setGraph(canvasGraph);
        swarmKuCanvasCtrl.setLens(uiState.kuLens);
        swarmKuCanvasCtrl.setActive(true);
      } else {
        const kuSvg = createKnowledgeUniverseSvg(kuModel, {
          doc,
          scheme: getEffectiveScheme(),
          compact: false,
          lens: uiState.kuLens,
          zoomLevel: uiState.kuZoom,
          selectedNodeId: uiState.kuSelectedNodeId,
          activeWorkerCases: activeSet,
          onSelectNode: (node) => {
            uiState.kuSelectedNodeId = node.id;
            patchGraph();
          },
        });
        svgFrame.appendChild(kuSvg);
      }

      // Compact Legend explaining every visual glyph using canonical pattern summary
      const canonGraphPat = resolveCanonicalPatternSummary(linkedRunObj);
      const effGraphPatternCount = linkedRunObj ? canonGraphPat.establishedCount : kuModel.patterns.length;
      const legendBar = makeEl('div', 'ku-legend-bar', null, doc);
      legendBar.setAttribute('aria-label', 'Knowledge Universe legend');
      const legendItems = [
        { cls: 'is-fix', glyph: '!', label: 'Suggested Fix' },
        { cls: 'is-ready', glyph: '✓', label: 'Ready Reply' },
        { cls: 'is-info', glyph: '?', label: 'Needs Info' },
        { cls: 'is-guide', glyph: '', label: `Official Guide (${kuModel.guides.length})` },
        { cls: 'is-pattern', glyph: '', label: `${effGraphPatternCount} Recurring ${effGraphPatternCount === 1 ? 'Pattern' : 'Patterns'}` },
      ];
      for (const li of legendItems) {
        const it = makeEl('span', 'ku-legend-item', null, doc);
        it.appendChild(makeEl('span', `ku-legend-swatch ${li.cls}`, li.glyph || null, doc));
        it.appendChild(makeEl('span', '', li.label, doc));
        legendBar.appendChild(it);
      }
      svgFrame.appendChild(legendBar);
      kuStageWrap.appendChild(svgFrame);

      const inspBox = makeEl('div', 'ku-inspector-panel', null, doc);
      inspBox.id = 'swarm-ku-inspector';
      const selectedKuNode = (kuModel.nodes || []).find((n) => n.id === uiState.kuSelectedNodeId) || kuModel.questions[0] || kuModel.sun;
      renderKnowledgeUniverseInspector(inspBox, selectedKuNode, {
        doc,
        onJumpToReport: typeof onJumpToReports === 'function' ? () => onJumpToReports(linkedId, uiState.snapshot) : null,
        onCopyReply: async (replyText) => {
          try {
            await globalThis.navigator?.clipboard?.writeText?.(replyText);
            setFeedback('Copied verified cited reply.', 'ok');
          } catch {
            setFeedback('Clipboard copy blocked.', 'danger');
          }
        },
        onFilterBoard: (memberName, seq) => {
          uiState.memberFilter = memberName;
          uiState.activeTab = 'board';
          if (seq > 0) uiState.highlightedSeq = seq;
          patchTabs();
          patchActivePanel();
        },
      });
      kuStageWrap.appendChild(inspBox);
      panel.appendChild(kuStageWrap);
      appendReplayScrubber();
      return;
    }

    // ===== AGENT NETWORK SUB-VIEW (Weighted Directed Mention Graph) =====
    panel.appendChild(modeRow);
    const toolbar = makeEl('div', 'swarm-graph-toolbar', null, doc);
    const legend = makeEl('div', 'swarm-graph-legend', null, doc);
    const hasUserNode = graph.nodes.some((n) => n.name === 'user');
    const memberCountLabel = hasUserNode
      ? `${graph.nodes.length - 1} members + user`
      : `${graph.nodes.length} members`;
    legend.appendChild(makeEl('span', '', `${memberCountLabel} · ${graph.edges.length} mention links · ${headSeq === 0 ? 'Empty' : `Up to #${effSeq}`}`, doc));
    legend.appendChild(makeEl('span', '', 'Drag canvas to pan · Drag nodes to arrange · Shift+Arrows move', doc));
    toolbar.appendChild(legend);

    const zoomRow = makeEl('div', 'btn-row', null, doc);
    const zoomOutBtn = makeEl('button', 'btn-sm', '−', doc);
    zoomOutBtn.type = 'button';
    zoomOutBtn.setAttribute('aria-label', 'Zoom out graph');
    zoomOutBtn.addEventListener('click', () => {
      uiState.graphZoom = clampNum(uiState.graphZoom / 1.2, 0.4, 3.0, 1);
      patchGraph();
    });
    const zoomFitBtn = makeEl('button', 'btn-sm', 'Fit', doc);
    zoomFitBtn.type = 'button';
    zoomFitBtn.addEventListener('click', () => {
      uiState.graphZoom = 1;
      uiState.graphPanX = 0;
      uiState.graphPanY = 0;
      patchGraph();
    });
    const zoomInBtn = makeEl('button', 'btn-sm', '+', doc);
    zoomInBtn.type = 'button';
    zoomInBtn.setAttribute('aria-label', 'Zoom in graph');
    zoomInBtn.addEventListener('click', () => {
      uiState.graphZoom = clampNum(uiState.graphZoom * 1.2, 0.4, 3.0, 1);
      patchGraph();
    });
    const zoomResetBtn = makeEl('button', 'btn-sm', 'Reset', doc);
    zoomResetBtn.type = 'button';
    zoomResetBtn.addEventListener('click', () => {
      uiState.graphZoom = 1;
      uiState.graphPanX = 0;
      uiState.graphPanY = 0;
      uiState.nodePosOverrides.clear();
      patchGraph();
    });
    zoomRow.appendChild(zoomOutBtn);
    zoomRow.appendChild(zoomFitBtn);
    zoomRow.appendChild(zoomInBtn);
    zoomRow.appendChild(zoomResetBtn);
    toolbar.appendChild(zoomRow);
    panel.appendChild(toolbar);

    const tooltip = makeEl('div', 'swarm-graph-tooltip', '', doc);
    tooltip.id = 'swarm-graph-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    refs.graphTooltip = tooltip;
    panel.appendChild(tooltip);
    patchGraphTooltip();

    const wrap = makeEl('div', 'swarm-graph-wrap', null, doc);
    const posMap = new Map(graph.nodes.map((n) => [n.name, n]));
    const activeSender = graph.activePost?.agent || '';
    const directedKeySet = new Set(graph.edges.map((e) => `${e.from}\u0000${e.to}`));
    const pairCounts = new Map();
    const routedEdges = [];
    let contentMinY = 0;
    let contentMaxY = vbH;

    for (const node of graph.nodes) {
      contentMinY = Math.min(contentMinY, node.y - 30);
      contentMaxY = Math.max(contentMaxY, node.y + 30);
    }

    for (const edge of graph.edges) {
      const src = posMap.get(edge.from);
      const dst = posMap.get(edge.to);
      if (!src || !dst) continue;
      const pairKey = [edge.from, edge.to].sort().join('\u0000');
      const pairIndex = pairCounts.get(pairKey) || 0;
      pairCounts.set(pairKey, pairIndex + 1);
      const hasReverse = directedKeySet.has(`${edge.to}\u0000${edge.from}`);
      const geom = routeMentionGraphEdge(edge, src, dst, graph.nodes, {
        viewHeight: vbH,
        pad: 12,
        pairIndex,
        hasReverse,
      });
      contentMinY = Math.min(contentMinY, geom.minY - 22);
      contentMaxY = Math.max(contentMaxY, geom.maxY + 22);
      routedEdges.push({ edge, geom });
    }

    const paddedVbH = Math.max(vbH, contentMaxY - contentMinY);
    const effW = vbW / uiState.graphZoom;
    const effH = paddedVbH / uiState.graphZoom;
    const minX = (vbW - effW) / 2 - uiState.graphPanX;
    const minY = contentMinY + (paddedVbH - effH) / 2 - uiState.graphPanY;

    const svg = makeSvgEl(
      'svg',
      {
        class: 'swarm-graph-svg',
        viewBox: `${minX.toFixed(1)} ${minY.toFixed(1)} ${effW.toFixed(1)} ${effH.toFixed(1)}`,
        role: 'img',
        tabindex: '0',
        'aria-label': 'Interactive weighted directed mention graph',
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
    defs.appendChild(makeMarker('swarm-arrow-active', 'var(--status-info)'));
    svg.appendChild(defs);

    for (const { edge, geom } of routedEdges) {
      const { startX, startY, cx, cy, endX, endY, midX, midY } = geom;

      const isActive = (uiState.selectedGraphNode && (edge.from === uiState.selectedGraphNode || edge.to === uiState.selectedGraphNode))
        || (activeSender && edge.from === activeSender && edge.lastSeq === effSeq);
      const sw = Math.min(5, 1.3 + Math.sqrt(edge.weight) * 0.9);
      const pathAttrs = {
        d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
        'data-edge-from': edge.from,
        'data-edge-to': edge.to,
        fill: 'none',
        stroke: isActive ? 'var(--status-info)' : 'var(--line-strong)',
        'stroke-width': sw.toFixed(1),
        opacity: isActive ? '0.95' : (edge.isMentionAll ? '0.45' : '0.72'),
        'marker-end': isActive ? 'url(#swarm-arrow-active)' : 'url(#swarm-arrow-normal)',
      };
      if (edge.isMentionAll) pathAttrs['stroke-dasharray'] = '4 4';
      svg.appendChild(makeSvgEl('path', pathAttrs, null, doc));

      if (edge.weight >= 1) {
        svg.appendChild(makeSvgEl('circle', { class: 'swarm-graph-edge-badge-bg', 'data-edge-from': edge.from, 'data-edge-to': edge.to, cx: midX.toFixed(1), cy: midY.toFixed(1), r: '9', fill: isActive ? 'var(--status-info)' : 'var(--paper)', stroke: isActive ? 'var(--status-info)' : 'var(--line-strong)', 'stroke-width': '1.2' }, null, doc));
        svg.appendChild(makeSvgEl('text', { class: 'swarm-graph-edge-badge', 'data-edge-from': edge.from, 'data-edge-to': edge.to, x: midX.toFixed(1), y: (midY + 3.2).toFixed(1), 'text-anchor': 'middle', 'font-size': '9.5', 'font-weight': '700', fill: isActive ? 'var(--brand-on, #fdfdfb)' : 'var(--ink)', 'font-family': 'var(--font-mono)' }, String(edge.weight), doc));
      }
    }

    for (const node of graph.nodes) {
      const selected = uiState.selectedGraphNode === node.name;
      const postWord = node.postCount === 1 ? 'post' : 'posts';
      const boxW = Math.max(106, Math.min(204, node.name.length * 7.8 + 30));
      const halfW = boxW / 2;
      const g = makeSvgEl(
        'g',
        {
          class: 'swarm-graph-node',
          role: 'button',
          tabindex: '0',
          'data-graph-node': node.name,
          'aria-label': `${node.isCoordinator ? 'Coordinator' : `@${node.name}`}, ${node.postCount} ${postWord}, ${node.incomingMentions} mentions received`,
          'aria-pressed': String(selected),
          'aria-describedby': 'swarm-graph-tooltip',
        },
        null,
        doc
      );
      g.appendChild(makeSvgEl('title', {}, node.isCoordinator ? 'Coordinator' : `@${node.name}`, doc));
      g.appendChild(
        makeSvgEl(
          'rect',
          {
            class: 'swarm-node-box',
            x: String(node.x - halfW),
            y: String(node.y - 20),
            width: String(boxW),
            height: '40',
            rx: '8',
            fill: selected ? 'var(--status-info-bg)' : 'var(--paper)',
            stroke: selected ? 'var(--status-info)' : (node.isCoordinator ? 'var(--ink)' : 'var(--line-strong)'),
            'stroke-width': selected ? '2.4' : (node.isCoordinator ? '1.8' : '1.2'),
          },
          null,
          doc
        )
      );
      const dotColor = node.state === 'working'
        ? 'var(--status-info)'
        : (node.state === 'waiting' || node.state === 'completed')
        ? 'var(--status-ok)'
        : node.state === 'stopped'
        ? 'var(--status-warn)'
        : 'var(--line-strong)';
      g.appendChild(makeSvgEl('circle', { cx: String(node.x - halfW + 12), cy: String(node.y - 4), r: '4', fill: dotColor }, null, doc));
      const shortLabel = node.name.length > GRAPH_LABEL_MAX_CHARS ? `${node.name.slice(0, GRAPH_LABEL_MAX_CHARS - 1)}…` : node.name;
      g.appendChild(makeSvgEl('text', { x: String(node.x + 5), y: String(node.y - 1), 'text-anchor': 'middle', 'font-size': '12', 'font-weight': '700', fill: 'var(--ink)', 'font-family': 'var(--font-mono)' }, shortLabel, doc));
      g.appendChild(makeSvgEl('text', { x: String(node.x), y: String(node.y + 14), 'text-anchor': 'middle', 'font-size': '10.5', fill: 'var(--text-muted)', 'font-family': 'var(--font-mono)' }, `${node.postCount} ${postWord}`, doc));

      g.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation?.();
        activeGraphDrag = {
          kind: 'node',
          name: node.name,
          startX: Number(ev.clientX) || 0,
          startY: Number(ev.clientY) || 0,
          origX: node.x,
          origY: node.y,
          moved: false,
        };
        g.setPointerCapture?.(ev.pointerId);
      });
      g.addEventListener('pointermove', (ev) => {
        if (!activeGraphDrag || activeGraphDrag.kind !== 'node' || activeGraphDrag.name !== node.name) return;
        const dx = (Number(ev.clientX) || 0) - activeGraphDrag.startX;
        const dy = (Number(ev.clientY) || 0) - activeGraphDrag.startY;
        if (Math.hypot(dx, dy) >= GRAPH_DRAG_THRESHOLD_PX) {
          activeGraphDrag.moved = true;
          uiState.nodePosOverrides.set(node.name, {
            x: Math.round(activeGraphDrag.origX + dx / uiState.graphZoom),
            y: Math.round(activeGraphDrag.origY + dy / uiState.graphZoom),
          });
        }
      });
      g.addEventListener('pointerup', (ev) => {
        if (!activeGraphDrag || activeGraphDrag.kind !== 'node' || activeGraphDrag.name !== node.name) return;
        const didMove = activeGraphDrag.moved;
        activeGraphDrag = null;
        try {
          g.releasePointerCapture?.(ev.pointerId);
        } catch {}
        if (didMove) {
          patchGraph();
        } else {
          uiState.selectedGraphNode = uiState.selectedGraphNode === node.name ? null : node.name;
          patchGraph();
        }
      });
      g.addEventListener('pointerenter', () => {
        uiState.hoveredGraphNode = node.name;
        patchGraphTooltip();
      });
      g.addEventListener('pointerleave', () => {
        if (uiState.hoveredGraphNode === node.name) {
          uiState.hoveredGraphNode = null;
          patchGraphTooltip();
        }
      });
      g.addEventListener('focus', () => {
        uiState.hoveredGraphNode = node.name;
        patchGraphTooltip();
      });
      g.addEventListener('blur', () => {
        if (uiState.hoveredGraphNode === node.name) {
          uiState.hoveredGraphNode = null;
          patchGraphTooltip();
        }
      });
      g.addEventListener('keydown', (ev) => {
        if (ev.shiftKey && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) {
          ev.preventDefault?.();
          const step = 16;
          const dx = ev.key === 'ArrowLeft' ? -step : (ev.key === 'ArrowRight' ? step : 0);
          const dy = ev.key === 'ArrowUp' ? -step : (ev.key === 'ArrowDown' ? step : 0);
          uiState.nodePosOverrides.set(node.name, { x: node.x + dx, y: node.y + dy });
          patchGraph();
          return;
        }
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault?.();
          uiState.selectedGraphNode = uiState.selectedGraphNode === node.name ? null : node.name;
          patchGraph();
        } else if (ev.key === 'Escape') {
          uiState.hoveredGraphNode = null;
          patchGraphTooltip();
        }
      });
      svg.appendChild(g);
    }

    // Background pan + wheel zoom + keyboard pan/zoom
    svg.addEventListener('pointerdown', (ev) => {
      activeGraphDrag = {
        kind: 'pan',
        startX: Number(ev.clientX) || 0,
        startY: Number(ev.clientY) || 0,
        origPanX: uiState.graphPanX,
        origPanY: uiState.graphPanY,
      };
      toggleClass(svg, 'is-panning', true);
      svg.setPointerCapture?.(ev.pointerId);
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!activeGraphDrag || activeGraphDrag.kind !== 'pan') return;
      const dx = (Number(ev.clientX) || 0) - activeGraphDrag.startX;
      const dy = (Number(ev.clientY) || 0) - activeGraphDrag.startY;
      uiState.graphPanX = activeGraphDrag.origPanX + dx / uiState.graphZoom;
      uiState.graphPanY = activeGraphDrag.origPanY + dy / uiState.graphZoom;
    });
    svg.addEventListener('pointerup', (ev) => {
      if (!activeGraphDrag || activeGraphDrag.kind !== 'pan') return;
      activeGraphDrag = null;
      toggleClass(svg, 'is-panning', false);
      try {
        svg.releasePointerCapture?.(ev.pointerId);
      } catch {}
      patchGraph();
    });
    svg.addEventListener('wheel', (ev) => {
      ev.preventDefault?.();
      const factor = (Number(ev.deltaY) || 0) < 0 ? 1.12 : 1 / 1.12;
      uiState.graphZoom = clampNum(uiState.graphZoom * factor, 0.4, 3.0, 1);
      patchGraph();
    });
    svg.addEventListener('keydown', (ev) => {
      if (ev.target !== svg) return;
      const step = 30;
      if (ev.key === 'ArrowLeft') uiState.graphPanX += step;
      else if (ev.key === 'ArrowRight') uiState.graphPanX -= step;
      else if (ev.key === 'ArrowUp') uiState.graphPanY += step;
      else if (ev.key === 'ArrowDown') uiState.graphPanY -= step;
      else if (ev.key === '+' || ev.key === '=') uiState.graphZoom = clampNum(uiState.graphZoom * 1.2, 0.4, 3.0, 1);
      else if (ev.key === '-') uiState.graphZoom = clampNum(uiState.graphZoom / 1.2, 0.4, 3.0, 1);
      else if (ev.key === '0') {
        uiState.graphZoom = 1;
        uiState.graphPanX = 0;
        uiState.graphPanY = 0;
      } else {
        return;
      }
      ev.preventDefault?.();
      patchGraph();
    });

    wrap.appendChild(svg);
    panel.appendChild(wrap);

    if (uiState.selectedGraphNode && posMap.has(uiState.selectedGraphNode)) {
      const selNode = posMap.get(uiState.selectedGraphNode);
      const selPostWord = selNode.postCount === 1 ? 'post' : 'posts';
      const selBar = makeEl('div', 'swarm-graph-selection', null, doc);
      selBar.appendChild(
        makeEl('span', '', `@${selNode.name} · ${selNode.postCount} ${selPostWord} · ${selNode.incomingMentions} incoming · ${selNode.outgoingMentions} outgoing`, doc)
      );
      const selBtns = makeEl('div', 'btn-row', null, doc);
      const filterBtn = makeEl('button', 'btn-sm', `Filter Board to @${selNode.name}`, doc);
      filterBtn.type = 'button';
      filterBtn.addEventListener('click', () => {
        uiState.memberFilter = selNode.name;
        uiState.activeTab = 'board';
        patchTabs();
        patchActivePanel();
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
    appendReplayScrubber();
  };

  // ---------- Focus-Trapped Member Drawer / Transcript / Private DM Overlay ----------

  const trapFocusInContainer = (container, ev) => {
    if (ev.key !== 'Tab') return;
    const focusables = container
      .querySelectorAll('button, input, select, textarea, a')
      .filter((el) => !el.disabled && !el.hidden);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (ev.shiftKey && doc?.activeElement === first) {
      ev.preventDefault?.();
      last.focus?.();
    } else if (!ev.shiftKey && doc?.activeElement === last) {
      ev.preventDefault?.();
      first.focus?.();
    }
  };

  const patchOverlay = () => {
    if (!refs?.overlayHost) return;
    clearChildren(refs.overlayHost);
    if (!uiState.overlay) return;

    const backdrop = makeEl('div', 'swarm-overlay-backdrop', null, doc);
    backdrop.addEventListener('click', closeActiveOverlay);
    refs.overlayHost.appendChild(backdrop);

    const ov = uiState.overlay;
    if (ov.type === 'rename') {
      const modal = makeEl('div', 'swarm-overlay-modal', null, doc);
      modal.id = 'swarm-rename-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Rename Swarm run');
      modal.addEventListener('keydown', (ev) => trapFocusInContainer(modal, ev));
      const head = makeEl('div', 'swarm-overlay-head', null, doc);
      head.appendChild(makeEl('strong', '', 'Rename Swarm', doc));
      const closeBtn = makeEl('button', 'btn-sm', 'Close', doc);
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', closeActiveOverlay);
      head.appendChild(closeBtn);
      modal.appendChild(head);
      const input = makeEl('input', 'swarm-search-input', null, doc);
      input.id = 'swarm-rename-input';
      input.type = 'text';
      input.value = ov.titleDraft || '';
      input.placeholder = 'Enter Swarm title…';
      input.addEventListener('input', () => {
        if (uiState.overlay?.type === 'rename') uiState.overlay.titleDraft = String(input.value || '');
      });
      modal.appendChild(input);
      if (ov.feedback) modal.appendChild(makeEl('div', 'swarm-inline-feedback is-danger', ov.feedback, doc));
      const btnRow = makeEl('div', 'btn-row', null, doc);
      const saveBtn = makeEl('button', 'btn-primary btn-sm', 'Save Title', doc);
      saveBtn.id = 'swarm-rename-save';
      saveBtn.type = 'button';
      saveBtn.addEventListener('click', async () => {
        const sid = getCurrentSwarmId();
        const nextTitle = String(uiState.overlay?.titleDraft || '').trim();
        if (!sid || !nextTitle) {
          ov.feedback = 'Title cannot be empty.';
          patchOverlay();
          return;
        }
        let res;
        if (typeof runtime?.renameSwarm === 'function') {
          res = await runtime.renameSwarm(sid, nextTitle);
        } else if (activeStore) {
          res = await executeSwarmTool({ store: activeStore, swarmId: sid, caller: 'coordinator' }, 'swarm', { action: 'title', title: nextTitle });
        } else {
          res = { ok: false, error: 'Runtime unavailable.' };
        }
        if (!res?.ok) {
          ov.feedback = res?.error || res?.errorCode || 'Could not rename Swarm.';
          patchOverlay();
          return;
        }
        if (uiState.snapshot) uiState.snapshot = { ...uiState.snapshot, title: nextTitle };
        uiState.overlay = null;
        if (activeStore?.getSnapshot) {
          const refreshed = await activeStore.getSnapshot(sid);
          if (refreshed) applyNewSnapshot(refreshed);
        }
        setFeedback(`Renamed Swarm to "${nextTitle}".`, 'ok');
      });
      btnRow.appendChild(saveBtn);
      const cancelBtn = makeEl('button', 'btn-sm', 'Cancel', doc);
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', closeActiveOverlay);
      btnRow.appendChild(cancelBtn);
      modal.appendChild(btnRow);
      refs.overlayHost.appendChild(modal);
      return;
    }

    if (ov.type === 'add_worker') {
      const modal = makeEl('div', 'swarm-overlay-modal', null, doc);
      modal.id = 'swarm-add-worker-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Add worker or sharded pool');
      modal.addEventListener('keydown', (ev) => trapFocusInContainer(modal, ev));
      const head = makeEl('div', 'swarm-overlay-head', null, doc);
      head.appendChild(makeEl('strong', '', 'Add Worker / Sharded Pool', doc));
      const closeBtn = makeEl('button', 'btn-sm', 'Close', doc);
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', closeActiveOverlay);
      head.appendChild(closeBtn);
      modal.appendChild(head);

      const nameIn = makeEl('input', 'swarm-search-input', null, doc);
      nameIn.id = 'swarm-add-worker-name';
      nameIn.type = 'text';
      nameIn.placeholder = 'Worker base name (e.g. analyst or case)';
      nameIn.value = ov.name || '';
      nameIn.addEventListener('input', () => { if (uiState.overlay?.type === 'add_worker') uiState.overlay.name = nameIn.value; });
      modal.appendChild(nameIn);

      const row2 = makeEl('div', 'swarm-modal-grid', null, doc);
      const roleSel = makeEl('select', 'swarm-select', null, doc);
      roleSel.id = 'swarm-add-worker-role';
      roleSel.setAttribute('aria-label', 'Worker role');
      for (const [val, lbl] of [['worker', 'Worker'], ['verifier', 'Verifier (blind)'], ['reviewer', 'Reviewer']]) {
        const opt = makeEl('option', '', lbl, doc);
        opt.value = val;
        roleSel.appendChild(opt);
      }
      roleSel.value = ov.role || 'worker';
      roleSel.addEventListener('change', () => { if (uiState.overlay?.type === 'add_worker') uiState.overlay.role = roleSel.value; });
      row2.appendChild(roleSel);

      const wsSel = makeEl('select', 'swarm-select', null, doc);
      wsSel.id = 'swarm-add-worker-workspace';
      wsSel.setAttribute('aria-label', 'Workspace mode');
      for (const [val, lbl] of [['inherit', 'Inherit'], ['share', 'Share'], ['branch', 'Branch']]) {
        const opt = makeEl('option', '', lbl, doc);
        opt.value = val;
        wsSel.appendChild(opt);
      }
      wsSel.value = ov.workspace || 'inherit';
      wsSel.addEventListener('change', () => { if (uiState.overlay?.type === 'add_worker') uiState.overlay.workspace = wsSel.value; });
      row2.appendChild(wsSel);

      const nIn = makeEl('input', 'swarm-search-input', null, doc);
      nIn.id = 'swarm-add-worker-n';
      nIn.type = 'number';
      nIn.min = '1';
      nIn.max = '16';
      nIn.value = String(ov.n || '1');
      nIn.setAttribute('aria-label', 'Pool count n');
      nIn.addEventListener('input', () => { if (uiState.overlay?.type === 'add_worker') uiState.overlay.n = nIn.value; });
      row2.appendChild(nIn);
      modal.appendChild(row2);

      const briefTa = makeEl('textarea', 'swarm-dm-textarea', null, doc);
      briefTa.id = 'swarm-add-worker-brief';
      briefTa.rows = 2;
      briefTa.placeholder = 'Public brief for this worker or pool…';
      briefTa.value = ov.brief || '';
      briefTa.addEventListener('input', () => { if (uiState.overlay?.type === 'add_worker') uiState.overlay.brief = briefTa.value; });
      modal.appendChild(briefTa);

      const tasksTa = makeEl('textarea', 'swarm-dm-textarea', null, doc);
      tasksTa.id = 'swarm-add-worker-tasks';
      tasksTa.rows = 2;
      tasksTa.placeholder = 'Optional sharded tasks (one per line for <name>-1..k)…';
      tasksTa.value = ov.tasksText || '';
      tasksTa.addEventListener('input', () => { if (uiState.overlay?.type === 'add_worker') uiState.overlay.tasksText = tasksTa.value; });
      modal.appendChild(tasksTa);

      if (ov.feedback) modal.appendChild(makeEl('div', 'swarm-inline-feedback is-danger', ov.feedback, doc));
      const btnRow = makeEl('div', 'btn-row', null, doc);
      const spawnBtn = makeEl('button', 'btn-primary btn-sm', 'Spawn Worker', doc);
      spawnBtn.id = 'swarm-add-worker-submit';
      spawnBtn.type = 'button';
      spawnBtn.addEventListener('click', async () => {
        const sid = getCurrentSwarmId();
        const tasks = String(uiState.overlay?.tasksText || '')
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        const nVal = Number(uiState.overlay?.n);
        const payload = {
          name: String(uiState.overlay?.name || '').trim(),
          role: uiState.overlay?.role || 'worker',
          workspace: uiState.overlay?.workspace || 'inherit',
          brief: String(uiState.overlay?.brief || '').trim(),
          ...(tasks.length > 0 ? { tasks } : (Number.isInteger(nVal) && nVal > 1 ? { n: nVal } : {})),
        };
        let res;
        if (typeof runtime?.addWorkers === 'function') {
          res = await runtime.addWorkers(sid, payload);
        } else if (activeStore) {
          res = await executeSwarmTool({ store: activeStore, swarmId: sid, caller: 'coordinator' }, 'swarm', { action: 'add', ...payload });
        } else {
          res = { ok: false, error: 'Runtime unavailable.' };
        }
        if (!res?.ok) {
          ov.feedback = res?.error || res?.errorCode || 'Could not add worker.';
          patchOverlay();
          return;
        }
        const added = res.data?.added || [payload.name];
        uiState.overlay = null;
        if (activeStore?.getSnapshot) {
          const refreshed = await activeStore.getSnapshot(sid);
          if (refreshed) applyNewSnapshot(refreshed);
        }
        setFeedback(`Added ${added.map((x) => `@${x}`).join(', ')}.`, 'ok');
      });
      btnRow.appendChild(spawnBtn);
      const cancelBtn = makeEl('button', 'btn-sm', 'Cancel', doc);
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', closeActiveOverlay);
      btnRow.appendChild(cancelBtn);
      modal.appendChild(btnRow);
      refs.overlayHost.appendChild(modal);
      return;
    }

    if (ov.type === 'bulk_model') {
      const modal = makeEl('div', 'swarm-overlay-modal', null, doc);
      modal.id = 'swarm-bulk-model-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Switch team model');
      modal.addEventListener('keydown', (ev) => trapFocusInContainer(modal, ev));
      const head = makeEl('div', 'swarm-overlay-head', null, doc);
      head.appendChild(makeEl('strong', '', 'Bulk Model Switcher', doc));
      const closeBtn = makeEl('button', 'btn-sm', 'Close', doc);
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', closeActiveOverlay);
      head.appendChild(closeBtn);
      modal.appendChild(head);

      const members = getCurrentMembers().filter((m) => m.name !== 'coordinator' && m.phase !== 'KILLED');
      const groupPrefixes = [...new Set(members.map((m) => String(m.name).replace(/-\d+$/, '')).filter((p) => p && members.some((x) => x.name.startsWith(`${p}-`))))];

      const targetSel = makeEl('select', 'swarm-select', null, doc);
      targetSel.id = 'swarm-bulk-model-target';
      targetSel.setAttribute('aria-label', 'Target team group');
      const allOpt = makeEl('option', '', 'All non-coordinator workers (all)', doc);
      allOpt.value = 'all';
      targetSel.appendChild(allOpt);
      for (const gp of groupPrefixes) {
        const gOpt = makeEl('option', '', `Group: @${gp}-* (${gp})`, doc);
        gOpt.value = gp;
        targetSel.appendChild(gOpt);
      }
      targetSel.value = ov.target || 'all';
      targetSel.addEventListener('change', () => { if (uiState.overlay?.type === 'bulk_model') uiState.overlay.target = targetSel.value; });
      modal.appendChild(targetSel);

      const modelOpts = collectModelOptions(members[0] || {});
      const modelSel = makeEl('select', 'swarm-select', null, doc);
      modelSel.id = 'swarm-bulk-model-select';
      modelSel.setAttribute('aria-label', 'Target model');
      for (const optInfo of modelOpts) {
        const opt = makeEl('option', '', optInfo.label, doc);
        opt.value = optInfo.key;
        modelSel.appendChild(opt);
      }
      modelSel.value = ov.modelKey || modelOpts[0]?.key || '';
      modelSel.addEventListener('change', () => { if (uiState.overlay?.type === 'bulk_model') uiState.overlay.modelKey = modelSel.value; });
      modal.appendChild(modelSel);

      modal.appendChild(makeEl('p', 'swarm-readonly-note', 'Cross-origin provider switches require explicit matching API keys and host permissions.', doc));
      if (ov.feedback) modal.appendChild(makeEl('div', 'swarm-inline-feedback is-danger', ov.feedback, doc));
      const btnRow = makeEl('div', 'btn-row', null, doc);
      const applyBtn = makeEl('button', 'btn-primary btn-sm', 'Apply Model Switch', doc);
      applyBtn.id = 'swarm-bulk-model-submit';
      applyBtn.type = 'button';
      applyBtn.addEventListener('click', async () => {
        const sid = getCurrentSwarmId();
        const picked = modelOpts.find((o) => o.key === (uiState.overlay?.modelKey || modelSel.value)) || modelOpts[0];
        if (!sid || !picked) {
          ov.feedback = 'Pick a target model first.';
          patchOverlay();
          return;
        }
        const target = uiState.overlay?.target || 'all';
        const res = typeof runtime?.switchMemberModel === 'function'
          ? await runtime.switchMemberModel({
              swarmId: sid,
              name: target,
              model: picked.model,
              providerPreset: picked.presetId || undefined,
              baseUrl: picked.baseUrl || undefined,
            })
          : { ok: false, error: 'Runtime unavailable.' };
        if (!res?.ok) {
          ov.feedback = res?.error || res?.errorCode || 'Bulk model switch refused.';
          patchOverlay();
          return;
        }
        uiState.overlay = null;
        if (activeStore?.getSnapshot) {
          const refreshed = await activeStore.getSnapshot(sid);
          if (refreshed) applyNewSnapshot(refreshed);
        }
        const cnt = Array.isArray(res.data?.updated) ? res.data.updated.length : 0;
        setFeedback(`Switched ${cnt || target} worker(s) to ${picked.model}.`, 'ok');
      });
      btnRow.appendChild(applyBtn);
      const cancelBtn = makeEl('button', 'btn-sm', 'Cancel', doc);
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', closeActiveOverlay);
      btnRow.appendChild(cancelBtn);
      modal.appendChild(btnRow);
      refs.overlayHost.appendChild(modal);
      return;
    }

    if (ov.type === 'dm') {
      const modal = makeEl('div', 'swarm-overlay-modal', null, doc);
      modal.id = 'swarm-dm-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', `Private direct message to ${ov.memberName}`);
      modal.addEventListener('keydown', (ev) => trapFocusInContainer(modal, ev));

      const head = makeEl('div', 'swarm-overlay-head', null, doc);
      head.appendChild(makeEl('strong', '', `Private DM · @${ov.memberName}`, doc));
      head.appendChild(makeEl('span', 'pill pill-warn', 'Private', doc));
      const closeBtn = makeEl('button', 'btn-sm', 'Close', doc);
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', closeActiveOverlay);
      head.appendChild(closeBtn);
      modal.appendChild(head);
      modal.appendChild(makeEl('p', 'swarm-readonly-note', 'Sent privately outside the shared board. Also wakes paused members.', doc));

      const ta = makeEl('textarea', 'swarm-dm-textarea', null, doc);
      ta.id = 'swarm-dm-textarea';
      ta.rows = 3;
      ta.placeholder = `Message @${ov.memberName} privately…`;
      ta.value = ov.dmDraft || '';
      ta.addEventListener('input', () => {
        if (uiState.overlay?.type === 'dm') uiState.overlay.dmDraft = String(ta.value || '');
      });
      modal.appendChild(ta);

      if (ov.feedback) modal.appendChild(makeEl('div', 'swarm-inline-feedback', ov.feedback, doc));
      const btnRow = makeEl('div', 'btn-row', null, doc);
      const sendBtn = makeEl('button', 'btn-primary btn-sm', 'Send Direct Message', doc);
      sendBtn.type = 'button';
      sendBtn.addEventListener('click', async () => {
        const text = String(uiState.overlay?.dmDraft || '').trim();
        const swarmId = getCurrentSwarmId();
        if (!text || !swarmId) return;
        try {
          if (runtime?.sendDirectMessage) {
            const res = await runtime.sendDirectMessage({ swarmId, memberName: ov.memberName, text });
            if (res && res.ok === false) {
              ov.feedback = res.error || 'Could not send direct message.';
              patchOverlay();
              return;
            }
          } else if (activeStore?.appendTranscriptTurn) {
            await activeStore.appendTranscriptTurn(swarmId, ov.memberName, { role: 'user_dm', private: true, content: text });
          }
          const targetName = ov.memberName;
          uiState.localConvoNotes.push({ id: `dm-${Date.now()}`, agent: 'dm', target: targetName, text });
          uiState.overlay = null;
          if (activeStore?.getSnapshot) {
            const refreshed = await activeStore.getSnapshot(swarmId);
            if (refreshed) applyNewSnapshot(refreshed);
          }
          setFeedback(`Sent private message to @${targetName}.`, 'ok');
        } catch (err) {
          if (uiState.overlay) uiState.overlay.feedback = err?.message || 'Send failed.';
          patchOverlay();
        }
      });
      btnRow.appendChild(sendBtn);
      const cancelBtn = makeEl('button', 'btn-sm', 'Cancel', doc);
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', closeActiveOverlay);
      btnRow.appendChild(cancelBtn);
      modal.appendChild(btnRow);
      refs.overlayHost.appendChild(modal);
      return;
    }

    // Unified Resizable Member Inspector & Readable Chat Drawer
    const member = getCurrentMembers().find((m) => m.name === ov.memberName) || { name: ov.memberName, role: 'worker', phase: 'RUNNING' };
    const st = deriveMemberState(member, uiState.snapshot);
    const isCoord = member.role === 'coordinator' || member.name === 'coordinator';
    const isCheck = isAutomatedCheckMember(member);
    const readOnly = getEffReadOnly();

    const drawer = makeEl('aside', 'swarm-overlay-card', null, doc);
    drawer.id = ov.type === 'transcript' ? 'swarm-transcript-drawer' : 'swarm-member-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', `Member details for ${ov.memberName}`);
    drawer.style?.setProperty?.('--swarm-drawer-width', `${uiState.drawerWidthPx}px`);
    drawer.addEventListener('keydown', (ev) => trapFocusInContainer(drawer, ev));

    // Draggable left-edge resize handle for Member Drawer
    const resizer = makeEl('div', 'swarm-drawer-resizer', null, doc);
    resizer.id = 'swarm-drawer-resizer';
    resizer.setAttribute('role', 'separator');
    resizer.setAttribute('tabindex', '0');
    resizer.setAttribute('aria-orientation', 'vertical');
    resizer.setAttribute('aria-valuemin', '320');
    resizer.setAttribute('aria-valuemax', '760');
    resizer.setAttribute('aria-valuenow', String(uiState.drawerWidthPx));
    resizer.setAttribute('aria-label', 'Resize member drawer width');
    let drawerDragging = false;
    let drawerStartX = 0;
    let drawerStartW = uiState.drawerWidthPx;
    const setDrawerW = (nextW, save) => {
      uiState.drawerWidthPx = Math.round(clampNum(nextW, 320, 760, 460));
      drawer.style?.setProperty?.('--swarm-drawer-width', `${uiState.drawerWidthPx}px`);
      resizer.setAttribute('aria-valuenow', String(uiState.drawerWidthPx));
      onDrawerWidthChange?.(uiState.drawerWidthPx, save);
    };
    resizer.addEventListener('dblclick', () => setDrawerW(460, true));
    resizer.addEventListener('keydown', (ev) => {
      const step = ev.shiftKey ? 48 : 20;
      if (ev.key === 'ArrowLeft') setDrawerW(uiState.drawerWidthPx + step, true);
      else if (ev.key === 'ArrowRight') setDrawerW(uiState.drawerWidthPx - step, true);
      else return;
      ev.preventDefault?.();
    });
    resizer.addEventListener('pointerdown', (ev) => {
      drawerDragging = true;
      drawerStartX = Number(ev.clientX) || 0;
      drawerStartW = uiState.drawerWidthPx;
      toggleClass(resizer, 'is-dragging', true);
      resizer.setPointerCapture?.(ev.pointerId);
    });
    resizer.addEventListener('pointermove', (ev) => {
      if (!drawerDragging) return;
      const dx = drawerStartX - (Number(ev.clientX) || 0);
      setDrawerW(drawerStartW + dx, false);
    });
    const finishDrawerDrag = (ev, save) => {
      if (!drawerDragging) return;
      drawerDragging = false;
      toggleClass(resizer, 'is-dragging', false);
      try {
        resizer.releasePointerCapture?.(ev.pointerId);
      } catch {}
      if (save) onDrawerWidthChange?.(uiState.drawerWidthPx, true);
    };
    resizer.addEventListener('pointerup', (ev) => finishDrawerDrag(ev, true));
    resizer.addEventListener('pointercancel', (ev) => finishDrawerDrag(ev, false));
    drawer.appendChild(resizer);

    const head = makeEl('div', 'swarm-overlay-head', null, doc);
    const headTitle = makeEl('div', 'swarm-member-name-row', null, doc);
    headTitle.appendChild(makeEl('strong', '', `${isCoord ? 'Coordinator' : `@${ov.memberName}`}`, doc));
    if (isCheck) headTitle.appendChild(makeEl('span', 'swarm-check-pill', 'Automated Check', doc));
    head.appendChild(headTitle);
    const closeBtn = makeEl('button', 'btn-sm', 'Close', doc);
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', closeActiveOverlay);
    head.appendChild(closeBtn);
    drawer.appendChild(head);

    if (ov.feedback) {
      drawer.appendChild(makeEl('div', 'swarm-inline-feedback is-danger', ov.feedback, doc));
    }

    // 1. Model Switch & Lifecycle Controls
    const ctlSec = makeEl('section', 'swarm-drawer-section', null, doc);
    ctlSec.appendChild(makeEl('strong', 'swarm-goal-eyebrow', 'Controls', doc));
    const curModel = String(member.applied_model || member.desired_model || member.model || 'Unknown model');
    const displayModelLabel = uiState.devMode
      ? curModel
      : curModel === 'deterministic-watchdog'
      ? 'Automated Watchdog (0 AI tokens)'
      : /(?:^nvidia\/|-Local$|local_lab)/i.test(curModel)
      ? 'Local Research Model (Recorded Replay)'
      : curModel;
    const modelRow = makeEl('div', 'swarm-model-row', null, doc);
    const modelPill = makeEl('span', 'pill', displayModelLabel, doc);
    if (displayModelLabel !== curModel) modelPill.setAttribute('title', curModel);
    modelRow.appendChild(modelPill);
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
      sel.value = uiState.pendingModelChoice.get(member.name) || modelOpts[0]?.key || '';
      sel.addEventListener('change', () => uiState.pendingModelChoice.set(member.name, sel.value));
      modelRow.appendChild(sel);

      const applyModelBtn = makeEl('button', 'btn-sm', 'Switch Model', doc);
      applyModelBtn.type = 'button';
      applyModelBtn.disabled = switchBlocked;
      applyModelBtn.addEventListener('click', async () => {
        const swarmId = getCurrentSwarmId();
        const picked = modelOpts.find((o) => o.key === (uiState.pendingModelChoice.get(member.name) || sel.value)) || modelOpts[0];
        if (!picked || !swarmId) return;
        const res = await runtime?.switchMemberModel?.({
          swarmId,
          name: member.name,
          model: picked.model,
          providerPreset: picked.presetId || undefined,
          baseUrl: picked.baseUrl || undefined,
        });
        if (res && res.ok === false) {
          ov.feedback = res.error || 'Could not switch model.';
          patchOverlay();
          return;
        }
        if (activeStore?.getSnapshot) {
          const refreshed = await activeStore.getSnapshot(swarmId);
          if (refreshed) applyNewSnapshot(refreshed);
        }
        setFeedback(`Switched @${member.name} to ${picked.model}.`, 'ok');
      });
      modelRow.appendChild(applyModelBtn);
    }
    ctlSec.appendChild(modelRow);

    if (readOnly) {
      ctlSec.appendChild(makeEl('span', 'swarm-readonly-note', 'Read-only replay — Pause, Stop Agent, and model switching are disabled.', doc));
    } else {
      const actRow = makeEl('div', 'btn-row', null, doc);
      const pwBtn = makeEl('button', 'btn-sm', st === 'stopped' ? 'Wake' : 'Pause', doc);
      pwBtn.type = 'button';
      pwBtn.disabled = st === 'killed';
      pwBtn.addEventListener('click', async () => {
        const swarmId = getCurrentSwarmId();
        if (!swarmId) return;
        const res = st === 'stopped'
          ? await runtime?.wakeMember?.(swarmId, member.name)
          : await runtime?.pauseMember?.(swarmId, member.name);
        if (res && res.ok === false) {
          ov.feedback = res.error || 'Action failed.';
          patchOverlay();
          return;
        }
        if (activeStore?.getSnapshot) {
          const refreshed = await activeStore.getSnapshot(swarmId);
          if (refreshed) applyNewSnapshot(refreshed);
        }
        setFeedback(st === 'stopped' ? `Woke @${member.name}.` : `Paused @${member.name}.`, 'ok');
      });
      actRow.appendChild(pwBtn);

      if (!isCoord) {
        if (uiState.confirmKillMember === member.name) {
          const confirmBtn = makeEl('button', 'btn-danger btn-sm', 'Confirm Stop Agent', doc);
          confirmBtn.type = 'button';
          confirmBtn.disabled = st === 'killed';
          confirmBtn.addEventListener('click', async () => {
            const swarmId = getCurrentSwarmId();
            uiState.confirmKillMember = null;
            if (!swarmId) return;
            const res = await runtime?.killMember?.(swarmId, member.name);
            if (res && res.ok === false) {
              ov.feedback = res.error || 'Could not stop agent.';
              patchOverlay();
              return;
            }
            uiState.overlay = null;
            if (activeStore?.getSnapshot) {
              const refreshed = await activeStore.getSnapshot(swarmId);
              if (refreshed) applyNewSnapshot(refreshed);
            }
            setFeedback(`Stopped @${member.name}.`, 'ok');
          });
          const cancelKillBtn = makeEl('button', 'btn-sm', 'Cancel', doc);
          cancelKillBtn.type = 'button';
          cancelKillBtn.addEventListener('click', () => {
            uiState.confirmKillMember = null;
            patchOverlay();
          });
          actRow.appendChild(confirmBtn);
          actRow.appendChild(cancelKillBtn);
        } else {
          const killBtn = makeEl('button', 'btn-danger btn-sm', 'Stop Agent', doc);
          killBtn.type = 'button';
          killBtn.disabled = st === 'killed';
          killBtn.addEventListener('click', () => {
            uiState.confirmKillMember = member.name;
            patchOverlay();
          });
          actRow.appendChild(killBtn);
        }
      }
      ctlSec.appendChild(actRow);
    }
    drawer.appendChild(ctlSec);

    // 2. Readable Conversation / Activity Section (Chat Bubbles + Collapsible Tool Pills + Raw JSON Toggle)
    const transSec = makeEl('section', 'swarm-drawer-section', null, doc);
    const transHead = makeEl('div', 'swarm-member-name-row', null, doc);
    transHead.appendChild(makeEl('strong', 'swarm-goal-eyebrow', uiState.devMode ? 'Transcript' : 'Activity & Notes', doc));
    const rawJsonBtn = makeEl('button', 'swarm-toggle-btn', uiState.drawerRawJson ? 'Readable Chat' : 'Raw JSON', doc);
    rawJsonBtn.id = 'swarm-drawer-raw-toggle';
    rawJsonBtn.type = 'button';
    rawJsonBtn.setAttribute('aria-pressed', String(uiState.drawerRawJson));
    rawJsonBtn.addEventListener('click', () => {
      uiState.drawerRawJson = !uiState.drawerRawJson;
      patchOverlay();
    });
    transHead.appendChild(rawJsonBtn);
    transSec.appendChild(transHead);
    const parts = Array.isArray(ov.partitions) && ov.partitions.length ? ov.partitions : [{ key: ov.memberName, label: 'Main' }];
    if (parts.length > 1) {
      const partBar = makeEl('div', 'swarm-partition-tabs', null, doc);
      partBar.setAttribute('role', 'tablist');
      partBar.setAttribute('aria-label', 'Activity view');
      for (const p of parts) {
        const pBtn = makeEl('button', 'swarm-channel-chip', p.label, doc);
        pBtn.type = 'button';
        pBtn.setAttribute('role', 'tab');
        pBtn.setAttribute('aria-selected', String((ov.partitionKey || ov.memberName) === p.key));
        pBtn.setAttribute('aria-pressed', String((ov.partitionKey || ov.memberName) === p.key));
        pBtn.addEventListener('click', () => {
          ov.partitionKey = p.key;
          ov.loading = true;
          patchOverlay();
          loadDrawerData(ov.memberName, p.key);
        });
        partBar.appendChild(pBtn);
      }
      transSec.appendChild(partBar);
    }

    const list = makeEl('div', 'swarm-transcript-list', null, doc);
    const publicBoardPosts = getCurrentMessages().filter(
      (m) => m && m.agent === ov.memberName && m.kind !== 'control'
    );
    if (ov.loading) {
      list.appendChild(makeEl('p', 'muted', 'Loading activity…', doc));
    } else if (!ov.turns.length && !publicBoardPosts.length) {
      list.appendChild(makeEl('p', 'muted', 'No detailed turns stored for this view.', doc));
    } else if (!ov.turns.length && publicBoardPosts.length > 0) {
      list.appendChild(
        makeEl(
          'p',
          'swarm-readonly-note',
          `Public board activity (${publicBoardPosts.length} post${publicBoardPosts.length === 1 ? '' : 's'}) from this recorded replay.`,
          doc
        )
      );
      for (const m of publicBoardPosts.slice(-12)) {
        if (uiState.drawerRawJson) {
          const rawDet = makeEl('details', 'swarm-raw-details', null, doc);
          rawDet.appendChild(makeEl('summary', '', `Raw JSON · Post #${m.seq} · #${m.channel || 'main'}`, doc));
          const rawBody = makeEl('div', 'swarm-raw-body', JSON.stringify(m, null, 2), doc);
          rawBody.setAttribute('data-raw-evidence', 'true');
          rawDet.appendChild(rawBody);
          list.appendChild(rawDet);
          continue;
        }
        const bubble = makeEl('div', 'swarm-chat-bubble', null, doc);
        const bHead = makeEl('div', 'swarm-chat-bubble-head', null, doc);
        bHead.appendChild(makeEl('span', '', isCoord ? 'Coordinator' : `@${ov.memberName}`, doc));
        const timePart = m.time ? ` · ${String(m.time).split(' ').pop()}` : '';
        bHead.appendChild(makeEl('span', 'mono-val', `#${m.seq} · #${m.channel || 'main'}${timePart}`, doc));
        bubble.appendChild(bHead);

        const cleanBody = resolveMessageDisplayText(m, { raw: uiState.raw, devMode: uiState.devMode });
        bubble.appendChild(makeEl('div', '', cleanBody, doc));

        const isSubstantive = cleanBody.length > 70 || ['verify', 'review', 'cases', 'docs'].includes(String(m.channel || ''));
        if (isSubstantive) {
          const chName = String(m.channel || 'main');
          const toolLabel = chName === 'verify'
            ? 'Blind verification check'
            : chName === 'review'
            ? 'Round-2 peer review'
            : chName === 'cases'
            ? 'Case evidence check'
            : 'Board activity details';
          const pill = makeEl('details', 'swarm-tool-pill', null, doc);
          pill.appendChild(makeEl('summary', '', `${toolLabel} · #${chName} (#${m.seq})`, doc));
          const detailLines = [
            `Channel: #${chName}`,
            m.time ? `Timestamp: ${m.time}` : '',
            `Author: @${m.agent}`,
          ].filter(Boolean).join('\n');
          pill.appendChild(makeEl('div', 'swarm-tool-pill-body', detailLines, doc));
          bubble.appendChild(pill);
        }
        list.appendChild(bubble);
      }
    } else {
      for (const t of ov.turns) {
        const roleRaw = String(t.role || 'assistant').toLowerCase();
        const isDmTurn = Boolean(t.private || roleRaw.includes('dm'));
        const isUserTurn = roleRaw === 'user' || roleRaw === 'user_dm';
        const tcList = Array.isArray(t.tool_calls || t.toolCalls) ? (t.tool_calls || t.toolCalls) : [];

        if (uiState.drawerRawJson) {
          const roleLabel = isDmTurn ? `${roleRaw} (private)` : roleRaw;
          const rawDet = makeEl('details', 'swarm-raw-details', null, doc);
          rawDet.appendChild(makeEl('summary', '', `Raw JSON · Turn ${t.turn_seq ?? t.turnSeq ?? ''} · ${roleLabel}`, doc));
          const textVal = t.content ?? t.text ?? (tcList.length ? JSON.stringify(tcList, null, 2) : JSON.stringify(t));
          const body = makeEl('div', 'swarm-raw-body', String(textVal), doc);
          body.setAttribute('data-raw-evidence', 'true');
          rawDet.appendChild(body);
          list.appendChild(rawDet);
          continue;
        }

        // Readable chat bubble + collapsible tool pills
        const bubble = makeEl(
          'div',
          `swarm-chat-bubble${isDmTurn ? ' is-dm' : (isUserTurn ? ' is-user' : '')}`,
          null,
          doc
        );
        const bHead = makeEl('div', 'swarm-chat-bubble-head', null, doc);
        const niceRole = isDmTurn
          ? 'Private Message'
          : isUserTurn
          ? 'You'
          : roleRaw === 'tool'
          ? 'Tool Result'
          : roleRaw === 'system'
          ? 'Instructions'
          : (isCoord ? 'Coordinator' : `@${ov.memberName}`);
        bHead.appendChild(makeEl('span', '', niceRole, doc));
        if (t.turn_seq ?? t.turnSeq) {
          bHead.appendChild(makeEl('span', 'mono-val', `Step ${t.turn_seq ?? t.turnSeq}`, doc));
        }
        bubble.appendChild(bHead);

        const textBody = t.content ?? t.text ?? '';
        if (roleRaw === 'tool') {
          const pill = makeEl('details', 'swarm-tool-pill', null, doc);
          pill.appendChild(makeEl('summary', '', formatToolCallPlainSummary(t.tool_name || t.name || 'tool'), doc));
          const pBody = makeEl('div', 'swarm-tool-pill-body', formatSwarmDisplayText(String(textBody), { raw: uiState.raw }), doc);
          pill.appendChild(pBody);
          bubble.appendChild(pill);
        } else if (String(textBody).trim()) {
          bubble.appendChild(makeEl('div', '', formatSwarmDisplayText(String(textBody), { raw: uiState.raw }), doc));
        }

        for (const tc of tcList) {
          const fnName = tc?.function?.name || tc?.name || 'tool';
          const pill = makeEl('details', 'swarm-tool-pill', null, doc);
          pill.appendChild(makeEl('summary', '', formatToolCallPlainSummary(fnName), doc));
          const argsStr = typeof tc?.function?.arguments === 'string'
            ? tc.function.arguments
            : JSON.stringify(tc?.args || tc?.function?.arguments || tc, null, 2);
          pill.appendChild(makeEl('div', 'swarm-tool-pill-body', argsStr, doc));
          bubble.appendChild(pill);
        }
        list.appendChild(bubble);
      }
    }
    transSec.appendChild(list);
    drawer.appendChild(transSec);

    // 3. Scratchpad Section (expanded in Developer Log, collapsed disclosure in Simple View)
    if (uiState.devMode || ov.scratchpad !== null) {
      const padHost = uiState.devMode ? makeEl('section', 'swarm-drawer-section', null, doc) : makeEl('details', 'swarm-retired-details', null, doc);
      if (uiState.devMode) {
        padHost.appendChild(makeEl('strong', 'swarm-goal-eyebrow', 'Scratchpad', doc));
      } else {
        padHost.appendChild(makeEl('summary', '', 'Working Notes (Developer)', doc));
      }
      if (ov.scratchpad === null || ov.scratchpad === undefined) {
        padHost.appendChild(makeEl('p', 'muted', 'No working notes saved yet.', doc));
      } else {
        const padBody = makeEl(
          'div',
          'swarm-raw-body',
          typeof ov.scratchpad === 'string' ? ov.scratchpad : JSON.stringify(ov.scratchpad, null, 2),
          doc
        );
        padBody.setAttribute('data-raw-evidence', 'true');
        padHost.appendChild(padBody);
      }
      drawer.appendChild(padHost);
    }

    // 4. Private Direct Message Composer
    if (!readOnly && st !== 'killed') {
      const dmBox = makeEl('section', 'swarm-dm-box', null, doc);
      const dmHead = makeEl('div', 'swarm-member-name-row', null, doc);
      dmHead.appendChild(makeEl('strong', 'swarm-goal-eyebrow', 'Private Direct Message', doc));
      dmHead.appendChild(makeEl('span', 'pill pill-warn', 'Private · never posted to board', doc));
      dmBox.appendChild(dmHead);
      const dmTa = makeEl('textarea', 'swarm-dm-textarea', null, doc);
      dmTa.id = 'swarm-drawer-dm-textarea';
      dmTa.rows = 2;
      dmTa.placeholder = `Message @${ov.memberName} privately…`;
      dmTa.value = ov.dmDraft || '';
      dmTa.addEventListener('input', () => {
        if (uiState.overlay) uiState.overlay.dmDraft = String(dmTa.value || '');
      });
      dmBox.appendChild(dmTa);
      const sendDmBtn = makeEl('button', 'btn-primary btn-sm', 'Send Private DM', doc);
      sendDmBtn.type = 'button';
      sendDmBtn.addEventListener('click', async () => {
        const text = String(uiState.overlay?.dmDraft || '').trim();
        const swarmId = getCurrentSwarmId();
        if (!text || !swarmId) return;
        const res = await runtime?.sendDirectMessage?.({ swarmId, memberName: ov.memberName, text });
        if (res && res.ok === false) {
          ov.feedback = res.error || 'Could not send direct message.';
          patchOverlay();
          return;
        }
        ov.dmDraft = '';
        uiState.localConvoNotes.push({ id: `dm-${Date.now()}`, agent: 'dm', target: ov.memberName, text });
        setFeedback(`Sent private message to @${ov.memberName}.`, 'ok');
        loadDrawerData(ov.memberName, ov.partitionKey || ov.memberName);
      });
      dmBox.appendChild(sendDmBtn);
      drawer.appendChild(dmBox);
    }

    refs.overlayHost.appendChild(drawer);
  };

  const patchActivePanel = () => {
    if (!refs) return;
    const messages = getCurrentMessages();
    const members = getCurrentMembers();
    const channelRegistry = normalizeChannelRegistry(uiState.snapshot, messages);
    if (uiState.activeTab === 'overview') patchOverviewPanel(messages, members);
    else if (uiState.activeTab === 'board') patchBoardFeed(messages, members, channelRegistry);
    else if (uiState.activeTab === 'members') patchMembersPanel(messages, members);
    else if (uiState.activeTab === 'graph') patchGraph();
  };

  const patchAll = () => {
    if (!rootEl || disposed) return;
    if (!shellMounted || !refs?.workbench || !rootEl.querySelector?.('#swarm-workbench')) {
      shellMounted = false;
      boardShellMounted = false;
      boardFeedNodes.clear();
      boardUnreadNode = null;
      membersSearchInputRef = null;
      mountShell();
    }
    patchWorkbenchSplit();
    patchHeader();
    patchTabs();
    patchShortcuts();
    patchConversation();
    patchActivePanel();
    patchOverlay();
  };

  // ---------- Global Events ----------

  const handleKeydown = (ev) => {
    if (disposed || !isViewActive()) return;
    const quoteModal = doc?.getElementById?.('quote-inspector-modal');
    if (quoteModal && (quoteModal.open || quoteModal.hasAttribute?.('open'))) return;
    if (uiState.overlay?.type === 'dm') return;
    if (doc?.querySelector?.('.is-theater')) return;

    const tag = String(ev.target?.tagName || '').toUpperCase();
    const isTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(ev.target?.isContentEditable);

    // Alt+S toggles Swarm panel cleanly
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && String(ev.key || '').toLowerCase() === 's') {
      ev.preventDefault?.();
      uiState.sidePanelOpen = !uiState.sidePanelOpen;
      if (uiState.sidePanelOpen === false) uiState.leftPanelCollapsed = false;
      patchWorkbenchSplit();
      return;
    }

    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (isTextInput) return;
    if (ev.key === ' ' && (tag === 'BUTTON' || tag === 'A' || ev.target?.getAttribute?.('role') === 'button')) return;

    const messages = getCurrentMessages();
    const members = getCurrentMembers();
    const headSeq = getHeadSeq(uiState.snapshot, messages);

    if (ev.key === '?') {
      ev.preventDefault?.();
      uiState.shortcutsOpen = !uiState.shortcutsOpen;
      patchShortcuts();
    } else if (ev.key === 'z') {
      ev.preventDefault?.();
      uiState.paneMaximized = !uiState.paneMaximized;
      patchWorkbenchSplit();
    } else if (ev.key === 'j' || ev.key === 'ArrowDown') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      uiState.highlightedSeq = uiState.highlightedSeq >= headSeq ? headSeq : (uiState.highlightedSeq || 0) + 1;
      if (uiState.activeTab === 'board') patchBoardFeed(messages, members, normalizeChannelRegistry(uiState.snapshot, messages));
    } else if (ev.key === 'k' || ev.key === 'ArrowUp') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      uiState.highlightedSeq = uiState.highlightedSeq <= 1 ? 1 : uiState.highlightedSeq - 1;
      if (uiState.activeTab === 'board') patchBoardFeed(messages, members, normalizeChannelRegistry(uiState.snapshot, messages));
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
      if (refs?.boardFollowBtn) refs.boardFollowBtn.setAttribute('aria-pressed', String(uiState.follow));
    } else if (ev.key === ' ') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      if (uiState.activeTab === 'board') {
        const reg = normalizeChannelRegistry(uiState.snapshot, messages);
        const vis = getVisibleBoardMessages(messages, members, reg);
        const targetSeq = uiState.highlightedSeq || (vis[0] ? Number(vis[0].seq) : 0);
        if (targetSeq > 0) {
          uiState.highlightedSeq = targetSeq;
          if (uiState.expandedPosts.has(targetSeq)) uiState.expandedPosts.delete(targetSeq);
          else uiState.expandedPosts.add(targetSeq);
          patchBoardFeed(messages, members, reg);
        }
      } else {
        toggleReplayPlay();
      }
    } else if (ev.key === 'p') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      if (uiState.activeTab === 'board') {
        const reg = normalizeChannelRegistry(uiState.snapshot, messages);
        const vis = getVisibleBoardMessages(messages, members, reg);
        const targetMsg = vis.find((m) => Number(m.seq) === uiState.highlightedSeq) || vis[0];
        if (targetMsg?.agent) {
          uiState.memberFilter = uiState.memberFilter === targetMsg.agent ? 'all' : targetMsg.agent;
          patchBoardFeed(messages, members, reg);
        }
      } else {
        toggleReplayPlay();
      }
    } else if (ev.key === '[') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      setReplaySeq((uiState.replayLive ? headSeq : (uiState.replaySeq || 1)) - 1);
    } else if (ev.key === ']') {
      if (headSeq === 0) return;
      ev.preventDefault?.();
      setReplaySeq((uiState.replayLive ? headSeq : (uiState.replaySeq || 1)) + 1);
    } else if (ev.key === 'Escape' && typeof onEscapeHandled === 'function') {
      onEscapeHandled(ev);
    }
  };

  const handleDocClick = (ev) => {
    if (!uiState.menuOpen || disposed) return;
    const target = ev?.target;
    if (refs?.menuPop?.contains?.(target) || refs?.menuTrigger?.contains?.(target)) return;
    closeOverflowMenu({ returnFocus: false });
  };

  if (doc?.addEventListener) {
    const signal = lifecycleSignal || abortCtrl.signal;
    doc.addEventListener('keydown', handleKeydown, { signal });
    doc.addEventListener('click', handleDocClick, { signal });
    keydownBound = true;
    docClickBound = true;
  }

  // Initial one-time shell mount + paint
  patchAll();

  return {
    setSnapshot(snapshot) {
      applyNewSnapshot(snapshot, { forceReadOnly: false });
    },
    setReadOnly(flag) {
      uiState.readOnly = Boolean(flag);
      patchAll();
    },
    setStore(nextStore) {
      activeStore = nextStore || null;
    },
    setSplitPct(pct) {
      uiState.splitPct = Math.round(clampNum(pct, 28, 68, 42));
      patchWorkbenchSplit();
    },
    setDrawerWidthPx(px) {
      uiState.drawerWidthPx = Math.round(clampNum(px, 320, 760, 460));
      patchOverlay();
    },
    setDevMode(flag) {
      uiState.devMode = Boolean(flag);
      if (!uiState.devMode) uiState.raw = false;
      patchAll();
    },
    setGraphMode(mode) {
      uiState.graphMode = mode === 'network' ? 'network' : 'universe';
      if (uiState.activeTab === 'graph') patchGraph();
    },
    setMobilePane(pane) {
      uiState.mobilePane = pane === 'chat' ? 'chat' : 'swarm';
      patchWorkbenchSplit();
    },
    toggleMaximizePane(force) {
      uiState.paneMaximized = force === undefined ? !uiState.paneMaximized : Boolean(force);
      patchWorkbenchSplit();
    },
    triggerPreviewRecorded,
    selectSubTab(tab) {
      if (SWARM_SUBTABS.includes(tab)) {
        uiState.sidePanelOpen = true;
        uiState.activeTab = tab;
        patchAll();
      }
    },
    focusMember(name) {
      focusMemberInTab(name);
    },
    markBoardRead() {
      const sid = getCurrentSwarmId();
      if (!sid) return;
      setUserLastReadSeq(sid, getHeadSeq(uiState.snapshot));
      if (uiState.activeTab === 'board') {
        patchBoardFeed(getCurrentMessages(), getCurrentMembers(), normalizeChannelRegistry(uiState.snapshot, getCurrentMessages()));
      }
    },
    refreshMeta() {
      patchConversation();
      patchHeader();
    },
    applyFilter(filter = {}) {
      if (!filter || typeof filter !== 'object') return;
      if (typeof filter.channel === 'string') uiState.channelFilter = filter.channel;
      if (typeof filter.member === 'string') uiState.memberFilter = filter.member;
      if (typeof filter.memberMode === 'string') uiState.memberFilterMode = ['either', 'from', 'to'].includes(filter.memberMode) ? filter.memberMode : 'either';
      if (typeof filter.product === 'string') uiState.productFilter = filter.product;
      if (typeof filter.query === 'string') uiState.searchQuery = filter.query;
      if (typeof filter.showWatchdog === 'boolean') uiState.showWatchdog = filter.showWatchdog;
      if (typeof filter.raw === 'boolean') uiState.raw = filter.raw;
      if (typeof filter.devMode === 'boolean') uiState.devMode = filter.devMode;
      if (typeof filter.follow === 'boolean') uiState.follow = filter.follow;
      if (typeof filter.viewingAs === 'string') uiState.viewingAs = filter.viewingAs;
      patchAll();
    },
    openMemberDrawer,
    openTranscriptDrawer,
    openDmModal,
    openRenameModal,
    openAddWorkerModal,
    openBulkModelModal,
    invokeChannelOp,
    handleForkFromSeq,
    closeActiveOverlay,
    hasOpenOverlay() {
      return Boolean(uiState.menuOpen || uiState.acMode || uiState.hoveredGraphNode || uiState.overlay || uiState.shortcutsOpen || uiState.paneMaximized);
    },
    hasActiveBoardFilter() {
      return Boolean(
        uiState.searchQuery.trim().length > 0 ||
        uiState.channelFilter !== 'all' ||
        uiState.memberFilter !== 'all' ||
        uiState.productFilter !== 'all'
      );
    },
    clearBoardFilters() {
      const hadFilter = Boolean(
        uiState.searchQuery.trim().length > 0 ||
        uiState.channelFilter !== 'all' ||
        uiState.memberFilter !== 'all' ||
        uiState.productFilter !== 'all'
      );
      uiState.searchQuery = '';
      uiState.channelFilter = 'all';
      uiState.memberFilter = 'all';
      uiState.memberFilterMode = 'either';
      uiState.productFilter = 'all';
      if (hadFilter) patchAll();
      return hadFilter;
    },
    setReplaySeq,
    toggleReplayPlay,
    setReplayLive,
    reset() {
      stopReplayTimer();
      uiState.snapshot = null;
      uiState.readOnly = false;
      uiState.sidePanelOpen = true;
      uiState.leftPanelCollapsed = false;
      uiState.paneMaximized = false;
      uiState.mobilePane = 'swarm';
      uiState.activeTab = 'overview';
      uiState.devMode = false;
      uiState.graphMode = 'universe';
      uiState.kuLens = 'all';
      uiState.kuZoom = 1;
      uiState.kuSelectedNodeId = null;
      uiState.showWatchdog = false;
      uiState.raw = false;
      uiState.follow = true;
      uiState.channelFilter = 'all';
      uiState.memberFilter = 'all';
      uiState.memberFilterMode = 'either';
      uiState.productFilter = 'all';
      uiState.viewingAs = '__all__';
      uiState.drawerRawJson = false;
      uiState.searchQuery = '';
      uiState.membersSearchQuery = '';
      uiState.expandedPosts.clear();
      uiState.expandedThreads.clear();
      uiState.allThreadsExpanded = false;
      uiState.highlightedSeq = 0;
      uiState.focusedMember = null;
      uiState.selectedGraphNode = null;
      uiState.hoveredGraphNode = null;
      uiState.graphPanX = 0;
      uiState.graphPanY = 0;
      uiState.graphZoom = 1;
      uiState.nodePosOverrides.clear();
      uiState.confirmKillMember = null;
      uiState.pendingModelChoice.clear();
      uiState.composerChannel = 'main';
      uiState.composerDraft = '';
      uiState.acMode = null;
      uiState.acItems = [];
      uiState.acIndex = 0;
      uiState.acRange = null;
      uiState.menuOpen = false;
      uiState.replaySeq = 0;
      uiState.replayLive = true;
      uiState.shortcutsOpen = false;
      uiState.overlay = null;
      uiState.channelsDrawerOpen = false;
      uiState.channelsCache = [];
      uiState.channelsSelectedMember = '';
      uiState.ganttSelectedSpanId = '';
      uiState.feedbackText = '';
      uiState.feedbackTone = 'neutral';
      uiState.localConvoNotes = [];
      boardFeedNodes.clear();
      boardUnreadNode = null;
      if (refs?.boardFeed) clearChildren(refs.boardFeed);
      if (refs?.composerInput) refs.composerInput.value = '';
      onSnapshotChange?.(null);
      patchAll();
    },
    dispose() {
      disposed = true;
      stopReplayTimer();
      if (swarmKuCanvasCtrl) {
        try { swarmKuCanvasCtrl.destroy(); } catch {}
        swarmKuCanvasCtrl = null;
      }
      abortCtrl.abort();
      if (keydownBound && !lifecycleSignal && doc?.removeEventListener) {
        doc.removeEventListener('keydown', handleKeydown);
      }
      if (docClickBound && !lifecycleSignal && doc?.removeEventListener) {
        doc.removeEventListener('click', handleDocClick);
      }
      keydownBound = false;
      docClickBound = false;
    },
  };
}
