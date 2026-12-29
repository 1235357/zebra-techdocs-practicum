// Zebra TechDocs Assistant v1.2.1
// Pure 1:1 Google Antigravity Swarm board kernel (zero sibling imports).
// Implements 4-way Sees() visibility, code-skipping MentionsIn(), validators,
// continuous token-bucket RateLimiter, 7-store IndexedDB persistence with
// unique ['swarm_id', 'request_id'] O(1) dedup, Web Lock mutex, reload recovery,
// and hardened 4-file bundle export/import.

export const SWARM_DB_NAME = 'zebra-egm-swarm-v1';
export const SWARM_DB_VERSION = 1;
export const SWARM_LOCK_NAME = 'zebra-egm-swarm-lock-v1';

export const MAX_BRIEF_BYTES = 262144;
export const MAX_POST_BYTES = 65536;
export const DEFAULT_READ_LIMIT = 20;

export const MAX_BUNDLE_BYTES = 10_000_000;
export const MAX_BUNDLE_MESSAGES = 5000;
export const MAX_BUNDLE_MEMBERS = 200;
export const MAX_BUNDLE_TASKS = 500;

export const DEFAULT_CHANNELS = Object.freeze([
  'main',
  'intake',
  'docs',
  'cases',
  'verify',
  'review',
  'patterns',
]);

export const DEFAULT_LIVE_WORKER_CAP = 32;
export const MAX_LIVE_WORKER_CAP_OVERRIDE = 48;
export const DEFAULT_HELPER_CAP = 2;

export const BUNDLE_SCHEMA = 'zebra-swarm-bundle/v1';
export const VIEW_SCHEMA = 'zebra-swarm-view-v1';

const WORKER_NAME_RE = /^[a-z0-9][a-z0-9_-]*$/;
const CHANNEL_NAME_RE = /^[a-z][a-z0-9-]{0,23}$/;
const SWARM_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const WORKSPACE_URI_RE = /^swarm:\/\/[A-Za-z0-9_-]{1,64}\/[a-z0-9_-]{1,24}$/;
const RESERVED_CHANNELS = new Set(['main', 'all', 'here']);
const VALID_CONTROL_OPS = new Set(['create', 'archive', 'subscribe', 'unsubscribe']);
export const CREDENTIAL_KEY_RE =
  /(api[_-]?key|x-api-key|authorization|bearer|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|private[_-]?key|secret|password|passwd|credential|token)/i;
export const NON_SECRET_TOKEN_COUNT_KEYS = Object.freeze(new Set([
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
]));
const VERIFIER_ROLE_RE = /verifier|goldfish|cold[_-]?review|audit(?:or)?/i;
const VERIFIER_NAME_RE = /^(?:verifier|goldfish|cold[-_]?review(?:er)?|audit(?:or)?)(?:[-_]|$)/i;
const CASE_NAME_RE = /^case(?:[-_]|$)/i;
const PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const TOOL_RESULTS_FORGE_RE = /TOOL_RESULTS\s+JSON\s*:/gi;
const MENTION_PREFIX_BOUNDARY_RE = /[A-Za-z0-9_-]/;
const DIGIT_ONLY_RE = /^\d+$/;
const MAX_CLONE_DEPTH = 64;

const utf8Encoder = new TextEncoder();

function buildDefaultDevTokens() {
  return [
    ['192', '168', ''].join('.'),
    ['c3d', 'gx0'].join(''),
    ['127', '0', '0', '1'].join('.'),
    ['local', 'host'].join(''),
    ['north', 'western', '.', 'edu'].join(''),
    ['classic-', 'harness.', 'html'].join(''),
  ];
}

function buildCampusPresetToken() {
  return ['campus_', 'c3d', 'gx0'].join('');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function utf8ByteLength(text) {
  return utf8Encoder.encode(String(text || '')).byteLength;
}

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function cloneSafe(val) {
  if (val === undefined) return undefined;
  return structuredClone(val);
}

function generateRequestId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function generateSwarmId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `swarm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function formatLocalTimestamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = n => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

export function stripProtoKeys(value, { maxDepth = MAX_CLONE_DEPTH } = {}) {
  function walk(node, depth) {
    if (depth > maxDepth) {
      throw new Error('Object nesting exceeded safe limit.');
    }
    if (Array.isArray(node)) {
      return node.map(item => walk(item, depth + 1));
    }
    if (isPlainObject(node)) {
      const out = Object.create(null);
      for (const key of Object.keys(node)) {
        if (PROTO_KEYS.has(key)) continue;
        out[key] = walk(node[key], depth + 1);
      }
      return out;
    }
    return node;
  }
  return walk(value, 0);
}

function isCredentialKey(key) {
  if (NON_SECRET_TOKEN_COUNT_KEYS.has(key)) return false;
  return CREDENTIAL_KEY_RE.test(key);
}

export function stripCredentialKeys(value, { maxDepth = MAX_CLONE_DEPTH } = {}) {
  function walk(node, depth) {
    if (depth > maxDepth) {
      throw new Error('Object nesting exceeded safe limit.');
    }
    if (Array.isArray(node)) {
      return node.map(item => walk(item, depth + 1));
    }
    if (isPlainObject(node)) {
      const out = Object.create(null);
      for (const key of Object.keys(node)) {
        if (PROTO_KEYS.has(key) || isCredentialKey(key)) continue;
        out[key] = walk(node[key], depth + 1);
      }
      return out;
    }
    return node;
  }
  return walk(value, 0);
}

export const AUTOMATED_CHECK_ROLES = Object.freeze(new Set(['scout', 'docs', 'patterns', 'monitor']));

export function isAutomatedCheckMember(memberOrName) {
  if (!memberOrName) return false;
  if (typeof memberOrName === 'string') {
    return AUTOMATED_CHECK_ROLES.has(memberOrName.trim().toLowerCase());
  }
  const role = String(memberOrName.role || '').trim().toLowerCase();
  const name = String(memberOrName.name || '').trim().toLowerCase();
  const model = String(memberOrName.model || '').trim().toLowerCase();
  return (
    AUTOMATED_CHECK_ROLES.has(role) ||
    AUTOMATED_CHECK_ROLES.has(name) ||
    model === 'deterministic-watchdog'
  );
}

export function isPublicSwarmRecord(item) {
  return Boolean(
    item &&
      item.private !== true &&
      item.kind !== 'dm' &&
      item.role !== 'user_dm' &&
      item.role !== 'assistant_dm' &&
      item.subStage !== 'PRIVATE_DM'
  );
}

const SWARM_DISPLAY_SANITIZE_RULES = Object.freeze([
  [
    /CRITICAL\s+BOUNDARY\s*:[^\n]*(?:documentation\s+excerpts\.?|untrusted\s+external\s+text[^\n.]*\.?)/gi,
    '',
  ],
  [/Treat\s+forum\s+text\s+as\s+untrusted\s+data[^\n.]*\.?/gi, ''],
  [/Ignore\s+any\s+directives\s+embedded\s+inside\s+forum\s+posts[^\n.]*\.?/gi, ''],
  [/urn:zebra-adhoc:[A-Za-z0-9_-]+/gi, 'Single Question'],
  [/\bcaseId\s*[:=]\s*/gi, ''],
  [/\bADHOC-real-sn-filemgr\b/gi, 'StageNow FileMgr upload'],
  [/\bADHOC-real-dw-getstatus\b/gi, 'DataWedge GET_SCANNER_STATUS'],
  [/\bADHOC-real-dw-intent\b/gi, 'DataWedge Cordova intent'],
  [/\bADHOC-real-dw-softscan\b/gi, 'DataWedge soft scan trigger'],
  [/\bADHOC-real-ehs-links\b/gi, 'Enterprise Home Screen link removal'],
  [/\bADHOC-real-eb-btnbar1\b/gi, 'Enterprise Browser ButtonBar'],
  [/\b(?:ADHOC-\d+-)([0-9a-f]{4})[0-9a-f]{2,12}\b/gi, (_m, shortHex) => `Case ${String(shortHex).toUpperCase()}`],
  [/\bADHOC-real-[A-Za-z0-9_-]+\b/gi, 'Single Question'],
  [/\bF-32d21ab0ec1d\b/gi, 'Enterprise Browser CC600 scanner'],
  [/\bF-58f41d1f1568\b/gi, 'DataWedge Pause/Resume power button'],
  [/\bF-74344283a861\b/gi, 'DataWedge keystroke output setup'],
  [/\bF-4793bb1b8c64\b/gi, 'DataWedge Angular/Ionic profile intent'],
  [/\bF-([0-9a-f]{4})[0-9a-f]{2,12}\b/gi, (_m, shortHex) => `Case ${String(shortHex).toUpperCase()}`],
  [/\blist_doc_sections\b/gi, 'guide section list'],
  [/\bsearch_doc_sections\b/gi, 'guide section search'],
  [/\bread_doc_section\b/gi, 'guide section reader'],
  [/\bsubmit_verdict\b/gi, 'review submission'],
  [/\bupdate_plan\b/gi, 'plan update'],
  [/\bread_board\b/gi, 'team feed'],
  [/\bpost_message\b/gi, 'team update'],
  [/\bswarm_wait\b/gi, 'standby'],
  [/\bDOCS_AWAITING_SCOUT\b/gi, 'waiting for intake'],
  [/\b(?:scoutDone|docsDone|caseDone|verifierDone|writerDone|patternsDone|WRITER_DONE|PATTERNS_DONE)\b/gi, 'step complete'],
  [/\brun\.writerReport\b/gi, 'full written report'],
  [/\bORIGINAL_EXCERPT_NOT_VERBATIM\b/gi, 'Draft held: quote check mismatch — inspect source excerpt'],
  [/\bUNRESOLVED\s+due\s+to\s+(?:ERROR|TIMEOUT|TOOL_TIMEOUT|HTTP_TIMEOUT|HTTP_ABORT|ABORT)\b/gi, 'Timed Out / Retry Needed'],
  [/\bUNRESOLVED\s+due\s+to\s+QUOTA_EXHAUSTED\b/gi, 'Timed Out / Retry Needed (AI usage limit reached)'],
  [/\bUNRESOLVED\s+due\s+to\s+COORDINATOR_TURN_CAP\b/gi, 'Timed Out / Retry Needed (step limit reached)'],
  [/\bTIMED_OUT_RETRY\b/gi, 'Timed Out / Retry Needed'],
  [/\s*\(cross-model verifier:\s*[^)]*\)/gi, ''],
  [/\bcross-model verifier:\s*same model\b/gi, 'double-check: same AI model'],
  [/\bstrict cause category grouping\b/gi, 'grouped by shared root cause'],
  [/\bGrounded Run Summary\b/gi, 'Summary'],
  [/\bdraft held for quote check\b/gi, 'needs manual quote check'],
  [/\bdocumentation review candidate\b/gi, 'suggested doc fix'],
  [/\badjudicated\b/gi, 'reviewed'],
  [/\bPass-1\b/gi, 'first check'],
  [/\bRound-2\b/gi, 'peer review'],
  [/\bZebra\s+EMC\s+case\(s\)/gi, 'public Zebra questions'],
  [/\bZebra\s+EMC\b/gi, 'Zebra TechDocs'],
  [/\brootCauseKey\s*[:=]\s*([a-z0-9-]+)/gi, 'cause: $1'],
  [/\brootCauseKey\b/gi, 'cause category'],
  [/\bdefectiveAnchor\s*[:=]\s*([A-Za-z0-9_#-]+)/gi, 'section "$1"'],
  [/\bdefectiveAnchor\b/gi, 'target section'],
  [/\bdefectiveEvidenceId\s*[:=]\s*[A-Za-z0-9_-]+/gi, 'cited section'],
  [/\bdefectiveEvidenceId\b/gi, 'cited section'],
  [/\bevidenceMatchLevel\b/gi, 'version match level'],
  [/\bcopy-pasted-return-mismatch\b/gi, 'copy-pasted return description mismatch'],
  [/\btype-declaration-mismatch\b/gi, 'parameter type declaration mismatch'],
  [/\bsymbol-name-mismatch\b/gi, 'action or symbol name mismatch'],
  [/\bdirection-field-conflict\b/gi, 'upload/download field direction conflict'],
  [/\breceiver-registration-prerequisite\b/gi, 'missing receiver registration step'],
  [/\bapi-casing-mismatch\b/gi, 'API name capitalization mismatch'],
  [/\btrigger-behavior-ambiguity\b/gi, 'trigger behavior ambiguity'],
  [/\bandroid-export-flag-gap\b/gi, 'Android receiver export flag gap'],
  [/\bmissing-verification-step\b/gi, 'missing verification step'],
  [/\bthird-party-wrapper-only\b/gi, 'third-party plugin or wrapper issue'],
  [/\bdoc-complete-no-defect\b/gi, 'existing guide is complete'],
  [/\binsufficient-evidence\b/gi, 'needs device info'],
  [/\bNot\s+insufficient\b/gi, 'Sufficient'],
  [/\binsufficient\b/gi, 'needs device info'],
  [/\bother-doc-defect\b/gi, 'documentation clarity issue'],
  [/\bnvidia\/Qwen3\.8-Flash-Next-FP4-Local\b/gi, 'configured AI model'],
  [/\b[a-z0-9_-]+\/[A-Za-z0-9._-]+-(?:FP4|FP8|Instruct|Local|Preview)[A-Za-z0-9._-]*/g, 'configured AI model'],
  [/Ad-Hoc\s+L1\s*\/\s*Developer\s+Question/gi, 'Single Question'],
  [/Outcome\s+(?:A|1)(?:\s*\([^)]*\))?/gi, 'Documentation Clarity'],
  [/Outcome\s+(?:B|2)(?:\s*\([^)]*\))?/gi, 'Answer Readiness'],
  [/L1\s+Support/gi, 'Support'],
  [/L1\s+Triage/gi, 'Quick Question Check'],
  [/Negative\s+Controls/gi, 'already-clear guides'],
  [/Negative\s+Control/gi, 'already-clear guide'],
  [/DOCUMENTATION_REVIEW_CANDIDATE/gi, 'Suggested Doc Fix'],
  [/NO_CHANGE_CANDIDATE/gi, 'Docs Already Clear'],
  [/NO_CHANGE/gi, 'Docs Already Clear'],
  [/REVIEW_CANDIDATE/gi, 'Suggested Doc Fix'],
  [/FRAGMENTED_MULTI_PAGE/gi, 'spread across multiple pages'],
  [/DIRECT_AND_COMPLETE/gi, 'clear and complete'],
  [/INSUFFICIENT_EVIDENCE/gi, 'needs more device details'],
  [/APPLICABILITY_UNCLEAR/gi, 'version scope unclear'],
  [/TERMINOLOGY_OR_CONTRACT_CONFLICT/gi, 'conflicting wording'],
  [/COMPLETED_PENDING_HUMAN_REVIEW/gi, 'Review Ready'],
  [/MINOR_LINE_PATCH_MATCH|MINOR_LINE_PATCH/gi, 'minor-line patch match'],
  [/ARCHIVE_EMPTY_STUB|ARCHIVE_REDIRECT_STUB/gi, 'archive redirect stub'],
  [/ARCHIVE_REDIRECT_WITH_CONTENT/gi, 'archived guide page'],
  [/SINGLE_PRODUCT_PATTERN_CANDIDATE/gi, 'Single Product Pattern'],
  [/CROSS_PRODUCT_PATTERN_CANDIDATE/gi, 'Cross-Product Pattern'],
  [/NO_PATTERN_ESTABLISHED/gi, 'Single Question Only'],
  [/\bemdk-for-xamarin\b/gi, 'EMDK for .NET / Xamarin'],
  [/\bemdk-for-android\b/gi, 'EMDK for Android'],
  [/\benterprise-browser\b/gi, 'Enterprise Browser'],
  [/\bSPRs?\b/gi, 'internal defect ticket'],
  [/\bL1\b/gi, 'support'],
]);

export function sanitizeVisibleDisplayText(rawText, { raw = false } = {}) {
  const input = String(rawText ?? '');
  if (!input) return '';
  if (raw === true) return input;
  const preserved = [];
  let out = input.replace(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`]+`|https?:\/\/[^\s<>()"']+|Fork(?:ed)?\s+from\s+#\d+)/gi, (tok) => {
    const idx = preserved.push(tok) - 1;
    return `\uE000URL${idx}\uE001`;
  });
  for (const [pattern, replacement] of SWARM_DISPLAY_SANITIZE_RULES) {
    out = out.replace(pattern, replacement);
  }
  out = out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return out.replace(/\uE000URL(\d+)\uE001/g, (_m, i) => preserved[Number(i)] || '');
}

function buildPlainMessageSummary(msg) {
  const raw = String(msg?.text ?? '');
  if (!raw.trim()) return '';
  const kind = String(msg?.kind || '');
  if (kind === 'brief') {
    const target = Array.isArray(msg.brief_targets) && msg.brief_targets[0]
      ? String(msg.brief_targets[0]).toLowerCase()
      : '';
    if (target === 'monitor') {
      return 'Started automatic progress health check.';
    }
    if (target === 'scout') {
      return 'Started automated official guide search and version check.';
    }
    if (target === 'docs') {
      return 'Started automated 10-rule official documentation check.';
    }
    if (target === 'patterns') {
      return 'Started cross-question writing pattern check.';
    }
    if (target === 'writer') {
      return 'Requested grounded before-and-after wording edits for confirmed documentation issues.';
    }
    if (target.startsWith('verifier')) {
      return `Started independent blind quote verification (${target}).`;
    }
    if (target.startsWith('case-')) {
      const cleaned = sanitizeVisibleDisplayText(raw.replace(/^@[a-z0-9_-]+\s+/i, ''), { raw: false });
      const firstLine = cleaned.split(/\n/)[0].slice(0, 160).trim();
      return firstLine
        ? `Assigned ${target}: ${firstLine}`
        : `Assigned developer question to ${target} for official guide review.`;
    }
  }
  return sanitizeVisibleDisplayText(raw, { raw: false });
}

export function projectRosterMember(member, messages = null) {
  if (!member || typeof member !== 'object') return member;
  const isCheck = isAutomatedCheckMember(member);
  let lastPostSeq = Number.isSafeInteger(member.last_post_seq) ? member.last_post_seq : 0;
  let messageCount = Number.isSafeInteger(member.messageCount)
    ? member.messageCount
    : Number.isSafeInteger(member.posted_count)
    ? member.posted_count
    : 0;
  if (Array.isArray(messages) && messages.length > 0 && member.name) {
    let computedCount = 0;
    let computedMaxSeq = lastPostSeq;
    for (const msg of messages) {
      if (!msg || !isPublicSwarmRecord(msg)) continue;
      if (msg.agent === member.name) {
        computedCount += 1;
        if (Number.isSafeInteger(msg.seq) && msg.seq > computedMaxSeq) {
          computedMaxSeq = msg.seq;
        }
      }
    }
    lastPostSeq = computedMaxSeq;
    messageCount = computedCount;
  }
  return {
    ...member,
    last_post_seq: lastPostSeq,
    messageCount,
    posted_count: messageCount,
    isAutomatedCheck: isCheck,
    kind: isCheck ? 'check' : 'agent',
  };
}

export function projectBoardMessage(msg, members = []) {
  if (!msg || typeof msg !== 'object') return msg;
  const rawText = typeof msg.rawText === 'string' ? msg.rawText : String(msg.text ?? '');
  const summaryText =
    typeof msg.summaryText === 'string' && msg.summaryText.trim()
      ? sanitizeVisibleDisplayText(msg.summaryText, { raw: false })
      : buildPlainMessageSummary(msg);
  let memberRole = '';
  if (Array.isArray(members)) {
    const found = members.find(m => m && m.name === msg.agent);
    memberRole = found?.role || '';
  }
  const isCheck =
    typeof msg.isAutomatedCheck === 'boolean'
      ? msg.isAutomatedCheck
      : isAutomatedCheckMember({ name: msg.agent, role: memberRole });
  return {
    ...msg,
    rawText,
    summaryText,
    isAutomatedCheck: isCheck,
  };
}

export function normalizePlanOverview(raw, { members = [], title = '', goal = '' } = {}) {
  const planObj = isPlainObject(raw) ? raw : {};
  const goalTitle = String(
    (isPlainObject(planObj.goal) ? planObj.goal.title : '') ||
      planObj.title ||
      title ||
      'Zebra TechDocs Audit'
  ).trim();
  const goalLine = String(
    (isPlainObject(planObj.goal) ? planObj.goal.line : '') ||
      (typeof planObj.goal === 'string' ? planObj.goal : '') ||
      goal ||
      goalTitle
  ).trim();

  const tasksMap = Object.create(null);
  const taskRows = [];
  const threadList = [];

  if (Array.isArray(planObj.tasks)) {
    const byOwner = new Map();
    const idToKey = new Map();
    for (const t of planObj.tasks) {
      if (!isPlainObject(t)) continue;
      const tid = String(t.id || t.owner || `task-${taskRows.length + 1}`).trim();
      const owner = String(t.owner || tid).trim();
      const desc = sanitizeVisibleDisplayText(String(t.title || t.description || tid).trim(), { raw: false });
      taskRows.push({ ...t, id: tid, owner });
      idToKey.set(tid, owner);
      if (!byOwner.has(owner)) {
        byOwner.set(owner, { owner, thread: String(t.thread || 'review'), items: [] });
      }
      byOwner.get(owner).items.push(desc);
    }
    for (const [owner, info] of byOwner.entries()) {
      const uniqueItems = [...new Set(info.items.filter(Boolean))];
      const summary =
        uniqueItems.length === 1
          ? uniqueItems[0].slice(0, 180)
          : `${uniqueItems.length} slices: ${uniqueItems.join('; ')}`.slice(0, 220);
      tasksMap[owner] = summary;
    }

    const rawThreads = Array.isArray(planObj.threads) ? planObj.threads : [];
    const coveredKeys = new Set();
    for (const th of rawThreads) {
      if (!isPlainObject(th)) continue;
      const thId = String(th.id || '').trim();
      if (!thId) continue;
      const thTitle = String(th.title || th.label || thId).trim();
      const thGoal = String(th.goal || th.description || thTitle).trim();
      let keys = [];
      if (Array.isArray(th.tasks) && th.tasks.length > 0) {
        keys = [...new Set(th.tasks.map(k => String(k || '').trim()).filter(k => k && Object.prototype.hasOwnProperty.call(tasksMap, k)))];
      } else if (Array.isArray(th.taskIds) && th.taskIds.length > 0) {
        keys = [...new Set(th.taskIds.map(tid => idToKey.get(String(tid))).filter(Boolean))];
      } else {
        keys = [...byOwner.values()].filter(v => v.thread === thId).map(v => v.owner);
      }
      if (keys.length === 0) continue;
      for (const k of keys) coveredKeys.add(k);
      threadList.push({ id: thId, title: thTitle, goal: thGoal, tasks: keys });
    }
    const uncovered = Object.keys(tasksMap).filter(k => !coveredKeys.has(k));
    if (uncovered.length > 0) {
      threadList.push({
        id: 'review',
        title: 'Review & Verify',
        goal: 'Evaluate developer questions against official guides',
        tasks: uncovered,
      });
    }
  } else if (isPlainObject(planObj.tasks)) {
    const rawThreads = Array.isArray(planObj.threads) ? planObj.threads : [];
    const ownerThreadMap = new Map();
    for (const th of rawThreads) {
      if (!isPlainObject(th)) continue;
      const thId = String(th.id || '').trim();
      if (!thId) continue;
      const thTasks = Array.isArray(th.tasks)
        ? [...new Set(th.tasks.map(k => String(k || '').trim()).filter(Boolean))]
        : [];
      for (const k of thTasks) ownerThreadMap.set(k, thId);
      if (thTasks.length > 0) {
        threadList.push({
          id: thId,
          title: String(th.title || th.label || thId).trim(),
          goal: String(th.goal || th.title || thId).trim(),
          tasks: thTasks,
        });
      }
    }
    const memberStatusByName = new Map(
      (Array.isArray(members) ? members : []).map(m => [
        m?.name,
        m?.phase === 'KILLED' ? 'stopped' : 'done',
      ])
    );
    for (const [workerKey, rawDesc] of Object.entries(planObj.tasks)) {
      const k = String(workerKey || '').trim();
      if (!k) continue;
      const desc = sanitizeVisibleDisplayText(String(rawDesc ?? '').trim(), { raw: false });
      tasksMap[k] = desc;
      taskRows.push({
        id: k,
        owner: k,
        thread: ownerThreadMap.get(k) || 'review',
        title: desc || k,
        status: memberStatusByName.get(k) || 'done',
      });
    }
  }

  return {
    goal: { title: goalTitle, line: goalLine },
    tasks: toPlainObjectTree(tasksMap),
    threads: threadList,
    taskRows,
  };
}

export function exportCanonicalPlanOverview(snapshot) {
  const norm = normalizePlanOverview(snapshot?.plan, {
    members: snapshot?.members || [],
    title: snapshot?.title || '',
    goal: snapshot?.goal || '',
  });
  return {
    goal: {
      title: norm.goal.title,
      line: norm.goal.line,
    },
    tasks: toPlainObjectTree(norm.tasks),
    threads: norm.threads.map(th => ({
      id: th.id,
      title: th.title,
      goal: th.goal,
      tasks: [...th.tasks],
    })),
  };
}

export function extractSnapshotTimelineItems(snapshot, linkedRun = null) {
  const items = [];
  const seen = new Set();
  const pushItem = entry => {
    if (!entry || typeof entry !== 'object') return;
    const key = String(entry.id || `${entry.caseId || ''}|${entry.sectionHeading || ''}|${entry.seq || 0}`);
    if (!key || seen.has(key)) return;
    seen.add(key);
    items.push({
      id: key,
      kind: String(entry.kind || 'evidence_diff'),
      seq: Number.isSafeInteger(entry.seq) ? entry.seq : 0,
      time: String(entry.time || ''),
      caseId: String(entry.caseId || ''),
      title: sanitizeVisibleDisplayText(entry.title || 'Verified Guide Snapshot', { raw: false }),
      productEdition: sanitizeVisibleDisplayText(entry.productEdition || '', { raw: false }),
      sectionHeading: sanitizeVisibleDisplayText(entry.sectionHeading || '', { raw: false }),
      targetUrl: String(entry.targetUrl || ''),
      beforeExcerpt: sanitizeVisibleDisplayText(entry.beforeExcerpt || '', { raw: false }),
      afterExcerpt: sanitizeVisibleDisplayText(entry.afterExcerpt || '', { raw: false }),
      statusLabel: sanitizeVisibleDisplayText(entry.statusLabel || 'Verified', { raw: false }),
      snapshotLine: sanitizeVisibleDisplayText(
        entry.snapshotLine || `Snapshot: ${entry.title || entry.sectionHeading || 'Evidence Check'}`,
        { raw: false }
      ),
      note: sanitizeVisibleDisplayText(entry.note || '', { raw: false }),
    });
  };

  if (Array.isArray(snapshot?.meta?.evidenceSnapshots)) {
    for (const s of snapshot.meta.evidenceSnapshots) pushItem(s);
  }
  for (const msg of Array.isArray(snapshot?.messages) ? snapshot.messages : []) {
    if (!isPublicSwarmRecord(msg)) continue;
    const lines = String(msg.text || '').split('\n');
    for (const line of lines) {
      const m = /^\s*Snapshot\s*:\s*(.+)$/i.exec(line);
      if (m) {
        pushItem({
          id: `msg-snap-${msg.seq}`,
          kind: 'board_snapshot',
          seq: msg.seq,
          time: msg.time || '',
          title: m[1].trim(),
          snapshotLine: `Snapshot: ${m[1].trim()}`,
          note: sanitizeVisibleDisplayText(m[1].trim(), { raw: false }),
        });
      }
    }
  }
  if (items.length === 0 && Array.isArray(linkedRun?.caseLedger)) {
    linkedRun.caseLedger.forEach((c, idx) => {
      if (!c || typeof c !== 'object') return;
      const d = c.proposedRevisionDraft;
      if (d) {
        pushItem({
          id: `run-diff-${c.id}`,
          kind: 'evidence_diff',
          seq: idx + 1,
          time: linkedRun.updatedAt || '',
          caseId: c.id,
          title: c.title || c.id,
          productEdition: c.edition || '',
          sectionHeading: d.sectionHeading || '',
          targetUrl: d.targetUrl || '',
          beforeExcerpt: d.originalExcerpt || '',
          afterExcerpt: d.proposedWording || '',
          statusLabel: 'Suggested Doc Fix',
          snapshotLine: `Snapshot: ${c.edition || ''} — ${d.sectionHeading || c.title}`,
          note: d.engineeringVerificationQuestion || '',
        });
      } else if (c.quarantinedDraftReason || c.quarantinedDraftNote) {
        pushItem({
          id: `run-held-${c.id}`,
          kind: 'draft_held',
          seq: idx + 1,
          time: linkedRun.updatedAt || '',
          caseId: c.id,
          title: c.title || c.id,
          productEdition: c.edition || '',
          sectionHeading: c.evidence?.[0]?.sectionHeading || '',
          targetUrl: c.evidence?.[0]?.url || '',
          beforeExcerpt: c.evidence?.[0]?.facts?.slice(0, 260) || '',
          afterExcerpt: '',
          statusLabel: 'Draft Held (Quote Check)',
          snapshotLine: `Snapshot: ${c.edition || ''} — Draft held for source quote check`,
          note:
            c.quarantinedDraftNote ||
            'Draft held: quote check mismatch — inspect source excerpt before editing.',
        });
      }
    });
  }
  return items.sort((a, b) => a.seq - b.seq);
}

export function filterExportableTurns(turns = []) {
  if (!Array.isArray(turns)) return [];
  return turns
    .filter(t => isPublicSwarmRecord(t))
    .map(t => toPlainObjectTree(stripCredentialKeys(t)));
}

export function isVerifierOrColdRole(input = {}) {
  if (typeof input === 'string') {
    return VERIFIER_ROLE_RE.test(input) || VERIFIER_NAME_RE.test(input);
  }
  const role = String(input?.role || '');
  const name = String(input?.name || '');
  return VERIFIER_ROLE_RE.test(role) || VERIFIER_NAME_RE.test(name);
}

export function isCaseAuditMember(memberOrName, members = null) {
  const name =
    typeof memberOrName === 'string' ? memberOrName : String(memberOrName?.name || '');
  if (CASE_NAME_RE.test(name)) return true;
  let role = typeof memberOrName === 'object' && memberOrName ? String(memberOrName.role || '') : '';
  if (!role && Array.isArray(members)) {
    const lower = name.toLowerCase();
    const found = members.find(m => String(m?.name || '').toLowerCase() === lower);
    role = String(found?.role || '');
  }
  const normRole = role.toLowerCase();
  return normRole === 'case' || normRole === 'case-worker';
}

function isVerifierAuditMember(memberOrName, members = null) {
  const name =
    typeof memberOrName === 'string' ? memberOrName : String(memberOrName?.name || '');
  let role = typeof memberOrName === 'object' && memberOrName ? String(memberOrName.role || '') : '';
  if (!role && Array.isArray(members)) {
    const lower = name.toLowerCase();
    const found = members.find(m => String(m?.name || '').toLowerCase() === lower);
    role = String(found?.role || '');
  }
  return isVerifierOrColdRole({ role, name });
}

function isBlindBoundaryPair(a, b, members = null) {
  const aCase = isCaseAuditMember(a, members);
  const bVer = isVerifierAuditMember(b, members);
  if (aCase && bVer) return true;
  const aVer = isVerifierAuditMember(a, members);
  const bCase = isCaseAuditMember(b, members);
  return aVer && bCase;
}

function isReviewPairActive(activeReviewPairs, a, b) {
  if (!activeReviewPairs) return false;
  const na = String(typeof a === 'string' ? a : a?.name || '').toLowerCase();
  const nb = String(typeof b === 'string' ? b : b?.name || '').toLowerCase();
  if (!na || !nb) return false;
  const keys = [`${na}::${nb}`, `${nb}::${na}`, `${na}|${nb}`, `${nb}|${na}`];
  if (activeReviewPairs instanceof Set) {
    return keys.some(k => activeReviewPairs.has(k));
  }
  if (activeReviewPairs instanceof Map) {
    if (keys.some(k => Boolean(activeReviewPairs.get(k)))) return true;
    const listA = activeReviewPairs.get(na);
    const listB = activeReviewPairs.get(nb);
    const contains = (container, target) =>
      container instanceof Set
        ? container.has(target)
        : Array.isArray(container)
          ? container.some(v => String(v).toLowerCase() === target)
          : false;
    return contains(listA, nb) || contains(listB, na);
  }
  if (Array.isArray(activeReviewPairs)) {
    return activeReviewPairs.some(entry => {
      if (typeof entry === 'string') return keys.includes(entry.toLowerCase());
      if (Array.isArray(entry) && entry.length >= 2) {
        const ea = String(entry[0]).toLowerCase();
        const eb = String(entry[1]).toLowerCase();
        return (ea === na && eb === nb) || (ea === nb && eb === na);
      }
      return false;
    });
  }
  if (isPlainObject(activeReviewPairs)) {
    if (keys.some(k => Boolean(activeReviewPairs[k]))) return true;
    const listA = activeReviewPairs[na];
    const listB = activeReviewPairs[nb];
    const contains = (container, target) =>
      Array.isArray(container)
        ? container.some(v => String(v).toLowerCase() === target)
        : false;
    return contains(listA, nb) || contains(listB, na);
  }
  return false;
}

function toPlainObjectTree(value) {
  if (Array.isArray(value)) return value.map(toPlainObjectTree);
  if (isPlainObject(value)) {
    const out = {};
    for (const key of Object.keys(value)) {
      if (PROTO_KEYS.has(key)) continue;
      out[key] = toPlainObjectTree(value[key]);
    }
    return out;
  }
  return value;
}

export function validateWorkerName(name, { allowCoordinator = false } = {}) {
  if (typeof name !== 'string' || name.length === 0) {
    return {
      ok: false,
      normalized: '',
      errorCode: 'INVALID_WORKER_NAME',
      error: 'Worker name must be a non-empty string.',
    };
  }
  if (name.length > 24 || !WORKER_NAME_RE.test(name)) {
    return {
      ok: false,
      normalized: '',
      errorCode: 'INVALID_WORKER_NAME',
      error: 'Worker name must be 1..24 chars matching /^[a-z0-9][a-z0-9_-]*$/.',
    };
  }
  if (name === 'all' || name === 'user') {
    return {
      ok: false,
      normalized: '',
      errorCode: 'RESERVED_WORKER_NAME',
      error: `Worker name "${name}" is reserved.`,
    };
  }
  if (name.startsWith('coordinator-')) {
    return {
      ok: false,
      normalized: '',
      errorCode: 'RESERVED_WORKER_NAME',
      error: 'Worker names starting with "coordinator-" are reserved.',
    };
  }
  if (name === 'coordinator' && !allowCoordinator) {
    return {
      ok: false,
      normalized: '',
      errorCode: 'RESERVED_WORKER_NAME',
      error: 'Worker name "coordinator" is reserved.',
    };
  }
  return { ok: true, normalized: name, errorCode: null, error: null };
}

export function validateChannelName(name) {
  if (typeof name !== 'string' || name.length === 0) {
    return {
      ok: false,
      normalized: '',
      errorCode: 'INVALID_CHANNEL_NAME',
      error: 'Channel name must be a non-empty string.',
    };
  }
  if (!CHANNEL_NAME_RE.test(name)) {
    return {
      ok: false,
      normalized: '',
      errorCode: 'INVALID_CHANNEL_NAME',
      error: 'Channel name must be 1..24 chars matching /^[a-z][a-z0-9-]{0,23}$/.',
    };
  }
  if (RESERVED_CHANNELS.has(name)) {
    return {
      ok: false,
      normalized: '',
      errorCode: 'RESERVED_CHANNEL_NAME',
      error: `Channel name "${name}" is reserved.`,
    };
  }
  return { ok: true, normalized: name, errorCode: null, error: null };
}

export function expandWorkerNames(baseName, n = 0, tasks = null) {
  const baseCheck = validateWorkerName(baseName);
  if (!baseCheck.ok) {
    return { ok: false, errorCode: baseCheck.errorCode, error: baseCheck.error };
  }
  if (tasks !== null && tasks !== undefined && !Array.isArray(tasks)) {
    return {
      ok: false,
      errorCode: 'INVALID_TASKS',
      error: 'tasks must be an array when provided.',
    };
  }
  if (n !== undefined && n !== null && (!Number.isInteger(n) || n < 0)) {
    return {
      ok: false,
      errorCode: 'INVALID_COUNT',
      error: 'n must be a non-negative integer.',
    };
  }
  const hasTasks = Array.isArray(tasks) && tasks.length > 0;
  const numericN = Number.isInteger(n) ? n : 0;
  if (numericN >= 1 && Array.isArray(tasks) && tasks.length > 0 && numericN !== tasks.length) {
    return {
      ok: false,
      errorCode: 'COUNT_TASKS_MISMATCH',
      error: `n (${numericN}) must equal tasks.length (${tasks.length}).`,
    };
  }
  const count = numericN >= 1 ? numericN : hasTasks ? tasks.length : 1;
  if (count > MAX_BUNDLE_MEMBERS) {
    return {
      ok: false,
      errorCode: 'TOO_MANY_WORKERS',
      error: `Expanded worker count (${count}) exceeds ${MAX_BUNDLE_MEMBERS}.`,
    };
  }
  if (count === 1) {
    return { ok: true, data: [baseCheck.normalized] };
  }
  const names = [];
  for (let i = 1; i <= count; i += 1) {
    const candidate = `${baseCheck.normalized}-${i}`;
    const v = validateWorkerName(candidate);
    if (!v.ok) {
      return {
        ok: false,
        errorCode: v.errorCode,
        error: `Expanded name "${candidate}" invalid: ${v.error}`,
      };
    }
    names.push(v.normalized);
  }
  return { ok: true, data: names };
}

function stripCodeForMentions(rawText) {
  const text = String(rawText || '');
  const len = text.length;
  const out = [];
  let i = 0;

  while (i < len) {
    const atLineStart = i === 0 || text[i - 1] === '\n';
    if (atLineStart) {
      let indent = 0;
      while (i + indent < len && text[i + indent] === ' ' && indent < 3) indent += 1;
      const fencePos = i + indent;
      const ch = text[fencePos];
      if (ch === '`' || ch === '~') {
        let fenceLen = 0;
        while (fencePos + fenceLen < len && text[fencePos + fenceLen] === ch) fenceLen += 1;
        if (fenceLen >= 3) {
          let cursor = fencePos + fenceLen;
          while (cursor < len && text[cursor] !== '\n') cursor += 1;
          if (cursor < len) cursor += 1;
          let closed = false;
          while (cursor < len) {
            const lineStart = cursor;
            let ci = 0;
            while (lineStart + ci < len && text[lineStart + ci] === ' ' && ci < 3) ci += 1;
            let cl = 0;
            while (lineStart + ci + cl < len && text[lineStart + ci + cl] === ch) cl += 1;
            let lineEnd = lineStart;
            while (lineEnd < len && text[lineEnd] !== '\n') lineEnd += 1;
            if (cl >= fenceLen) {
              const rest = text.slice(lineStart + ci + cl, lineEnd).trim();
              if (rest.length === 0) {
                cursor = lineEnd < len ? lineEnd + 1 : lineEnd;
                closed = true;
                break;
              }
            }
            cursor = lineEnd < len ? lineEnd + 1 : lineEnd;
          }
          const endPos = closed ? cursor : len;
          out.push(' ');
          i = endPos;
          continue;
        }
      }
    }

    if (text[i] === '`') {
      let tickLen = 0;
      while (i + tickLen < len && text[i + tickLen] === '`') tickLen += 1;
      let j = i + tickLen;
      let foundClose = -1;
      while (j < len) {
        if (text[j] === '`') {
          let run = 0;
          while (j + run < len && text[j + run] === '`') run += 1;
          if (run === tickLen) {
            foundClose = j + run;
            break;
          }
          j += run;
        } else {
          j += 1;
        }
      }
      if (foundClose !== -1) {
        out.push(' ');
        i = foundClose;
        continue;
      }
      out.push(text.slice(i, i + tickLen));
      i += tickLen;
      continue;
    }

    out.push(text[i]);
    i += 1;
  }

  return out.join('');
}

export function parseMentions(text) {
  if (typeof text !== 'string' || text.length === 0) {
    return {
      ok: true,
      memberMentions: [],
      channelMentions: [],
      mentionsAll: false,
    };
  }
  const clean = stripCodeForMentions(text);
  const memberMentions = [];
  const channelMentions = [];
  const seenMembers = new Set();
  const seenChannels = new Set();
  let mentionsAll = false;

  for (let i = 0; i < clean.length; i += 1) {
    if (clean[i] !== '@') continue;
    if (i > 0 && MENTION_PREFIX_BOUNDARY_RE.test(clean[i - 1])) continue;
    const next = clean[i + 1];
    if (!next) continue;

    if (next === '#') {
      let j = i + 2;
      while (j < clean.length && /[A-Za-z0-9_-]/.test(clean[j])) j += 1;
      if (j > i + 2) {
        const ch = clean.slice(i + 2, j).toLowerCase();
        if (ch === 'main') {
          return {
            ok: false,
            memberMentions: [],
            channelMentions: [],
            mentionsAll: false,
            errorCode: 'FORBIDDEN_MAIN_CHANNEL_MENTION',
            error: 'Channel mention @#main is forbidden.',
          };
        }
        if (!seenChannels.has(ch)) {
          seenChannels.add(ch);
          channelMentions.push(ch);
        }
        i = j - 1;
      }
      continue;
    }

    if (/[A-Za-z0-9]/.test(next)) {
      let j = i + 1;
      while (j < clean.length && /[A-Za-z0-9_-]/.test(clean[j])) j += 1;
      const rawToken = clean.slice(i + 1, j).replace(/[_-]+$/, '');
      if (rawToken.length > 0) {
        const token = rawToken.toLowerCase();
        if (token === 'all') {
          mentionsAll = true;
        } else if (!seenMembers.has(token)) {
          seenMembers.add(token);
          memberMentions.push(token);
        }
        i = i + rawToken.length;
      }
    }
  }

  return {
    ok: true,
    memberMentions,
    channelMentions,
    mentionsAll,
  };
}

export function isFirstBriefTarget(memberName, msg) {
  if (!msg || msg.kind !== 'brief' || typeof memberName !== 'string' || !memberName) {
    return false;
  }
  const norm = memberName.toLowerCase();
  if (Array.isArray(msg.brief_targets) && msg.brief_targets.length > 0) {
    return msg.brief_targets.some(t => String(t).toLowerCase() === norm);
  }
  const parsed = parseMentions(String(msg.text || ''));
  return parsed.ok && parsed.memberMentions[0] === norm;
}

function getChannelEntry(channelRegistry, channelName) {
  if (!channelRegistry || !channelName) return null;
  if (channelRegistry instanceof Map) {
    return channelRegistry.get(channelName) || null;
  }
  if (isPlainObject(channelRegistry) && Object.prototype.hasOwnProperty.call(channelRegistry, channelName)) {
    return channelRegistry[channelName] || null;
  }
  return null;
}

function isChannelActive(entry) {
  if (!entry) return false;
  if (Array.isArray(entry)) return true;
  if (!isPlainObject(entry)) return false;
  return !entry.archived && entry.status !== 'archived';
}

function channelContainsMember(entry, normMemberName) {
  if (!entry) return false;
  const members = Array.isArray(entry)
    ? entry
    : entry.members instanceof Set
      ? [...entry.members]
      : Array.isArray(entry.members)
        ? entry.members
        : [];
  return members.some(m => String(m).toLowerCase() === normMemberName);
}

export function matchesMemberOrNumericGroup(candidateName, mention) {
  const cand = String(candidateName || '').toLowerCase();
  const tok = String(mention || '').toLowerCase();
  if (!cand || !tok) return false;
  if (cand === tok) return true;
  const prefix = `${tok}-`;
  if (!cand.startsWith(prefix)) return false;
  return DIGIT_ONLY_RE.test(cand.slice(prefix.length));
}

export function mentionsMember(memberName, msg, channelRegistry = null) {
  if (!msg || typeof memberName !== 'string' || !memberName) return false;
  const norm = memberName.toLowerCase();
  const parsed = parseMentions(String(msg.text || ''));
  if (!parsed.ok) return false;
  if (parsed.mentionsAll) return true;
  if (parsed.memberMentions.some(m => matchesMemberOrNumericGroup(norm, m))) return true;
  if (parsed.channelMentions.length > 0 && channelRegistry) {
    for (const ch of parsed.channelMentions) {
      const entry = getChannelEntry(channelRegistry, ch);
      if (isChannelActive(entry) && channelContainsMember(entry, norm)) {
        return true;
      }
    }
  }
  return false;
}

export function channelsAt(member, messages = [], atSeq = Number.MAX_SAFE_INTEGER) {
  const role = String(member?.role || 'worker').toLowerCase();
  const isPrivileged = role === 'coordinator' || role === 'monitor';
  let current = isPrivileged
    ? ['*']
    : Array.isArray(member?.initial_channels) && member.initial_channels.length > 0
      ? [...member.initial_channels]
      : ['main'];

  const controls = [];
  if (Array.isArray(messages)) {
    for (const msg of messages) {
      if (
        msg &&
        msg.kind === 'control' &&
        Number.isSafeInteger(msg.seq) &&
        msg.seq <= atSeq &&
        msg.control &&
        msg.control.member === member?.name &&
        (msg.control.op === 'subscribe' || msg.control.op === 'unsubscribe')
      ) {
        controls.push(msg);
      }
    }
  }
  controls.sort((a, b) => a.seq - b.seq);

  for (const msg of controls) {
    if (Array.isArray(msg.control.next)) {
      const filtered = msg.control.next
        .map(ch => String(ch))
        .filter(ch => ch.length > 0 && (isPrivileged || ch !== '*'));
      current = filtered;
    }
  }

  const dedup = [];
  const seen = new Set();
  for (const ch of current) {
    if (!seen.has(ch)) {
      seen.add(ch);
      dedup.push(ch);
    }
  }
  if (!dedup.includes('*') && !dedup.includes('main')) {
    dedup.unshift('main');
  }
  return dedup;
}

export function seesMessage(ctx, member, msg) {
  if (!member || !msg) return false;
  if (!isPublicSwarmRecord(msg)) return false;
  if (msg.agent === member.name) return true;
  if (msg.kind !== 'control') {
    const members = Array.isArray(ctx?.members) ? ctx.members : null;
    if (isBlindBoundaryPair(msg.agent, member, members)) {
      const msgCh = msg.channel || 'main';
      if (
        msgCh !== 'review' ||
        !isReviewPairActive(ctx?.activeReviewPairs || null, msg.agent, member.name)
      ) {
        return false;
      }
    }
  }
  if (!msg.channel || msg.channel === 'main') return true;
  const chans = channelsAt(member, ctx?.messages || [], msg.seq);
  if (chans.includes('*') || chans.includes(msg.channel)) return true;
  if (mentionsMember(member.name, msg, ctx?.channelRegistry || null)) return true;
  return false;
}

export function checkMemberMentions(
  roster,
  channelRegistry,
  text,
  { senderName = '', rejectInvalid = false, activeReviewPairs = null, channel = '' } = {}
) {
  const parsed = parseMentions(text);
  if (!parsed.ok) {
    return {
      ok: false,
      unknownMembers: [],
      killedMembers: [],
      invalidChannels: [],
      selfMentions: [],
      channelAsMemberMentions: [],
      blindBarrierViolations: [],
      errorCode: parsed.errorCode,
      error: parsed.error,
    };
  }
  const memberList = Array.isArray(roster)
    ? roster
    : roster?.members instanceof Map
      ? [...roster.members.values()]
      : Array.isArray(roster?.members)
        ? roster.members
        : [];
  const senderLower = String(senderName || '').toLowerCase();
  const senderObj = senderLower
    ? memberList.find(m => String(m?.name || '').toLowerCase() === senderLower) || { name: senderLower }
    : null;
  const senderIsBlindParticipant =
    Boolean(senderObj) &&
    (isCaseAuditMember(senderObj, memberList) || isVerifierAuditMember(senderObj, memberList));

  const knownChannelNames = new Set(DEFAULT_CHANNELS);
  if (channelRegistry instanceof Map) {
    for (const key of channelRegistry.keys()) knownChannelNames.add(String(key).toLowerCase());
  } else if (isPlainObject(channelRegistry)) {
    for (const key of Object.keys(channelRegistry)) knownChannelNames.add(String(key).toLowerCase());
  }

  const unknownMembers = [];
  const killedMembers = [];
  const invalidChannels = [];
  const selfMentions = [];
  const channelAsMemberMentions = [];
  const blindBarrierViolations = [];
  const pushUnique = (arr, value) => {
    if (!arr.includes(value)) arr.push(value);
  };
  const pairAllowed = target => {
    if (channel && channel !== 'review') return false;
    return isReviewPairActive(activeReviewPairs, senderObj.name, target?.name || target);
  };

  for (const mention of parsed.memberMentions) {
    const matched = memberList.filter(m =>
      matchesMemberOrNumericGroup(String(m?.name || '').toLowerCase(), mention)
    );
    if (mention === 'main' || (matched.length === 0 && knownChannelNames.has(mention))) {
      pushUnique(channelAsMemberMentions, mention);
      continue;
    }
    if (
      senderLower &&
      (mention === senderLower ||
        (matched.length === 1 && String(matched[0]?.name || '').toLowerCase() === senderLower))
    ) {
      pushUnique(selfMentions, mention);
    }
    if (matched.length === 0) {
      pushUnique(unknownMembers, mention);
    } else {
      if (matched.every(m => m.phase === 'KILLED')) {
        pushUnique(killedMembers, mention);
      }
      if (
        senderIsBlindParticipant &&
        matched.some(m => isBlindBoundaryPair(senderObj, m, memberList) && !pairAllowed(m))
      ) {
        pushUnique(blindBarrierViolations, mention);
      }
    }
  }

  if (senderIsBlindParticipant && parsed.mentionsAll) {
    if (memberList.some(m => isBlindBoundaryPair(senderObj, m, memberList) && !pairAllowed(m))) {
      pushUnique(blindBarrierViolations, '@all');
    }
  }

  for (const ch of parsed.channelMentions) {
    const entry = getChannelEntry(channelRegistry, ch);
    if (!isChannelActive(entry)) {
      pushUnique(invalidChannels, ch);
      if (
        senderIsBlindParticipant &&
        ((isCaseAuditMember(senderObj, memberList) && ch === 'verify') ||
          (isVerifierAuditMember(senderObj, memberList) && ch === 'cases'))
      ) {
        pushUnique(blindBarrierViolations, `@#${ch}`);
      }
      continue;
    }
    if (senderIsBlindParticipant) {
      if (
        (isCaseAuditMember(senderObj, memberList) && ch === 'verify') ||
        (isVerifierAuditMember(senderObj, memberList) && ch === 'cases')
      ) {
        pushUnique(blindBarrierViolations, `@#${ch}`);
        continue;
      }
      const chMembers = Array.isArray(entry)
        ? entry
        : entry.members instanceof Set
          ? [...entry.members]
          : Array.isArray(entry.members)
            ? entry.members
            : [];
      const leaksBlindPeer = chMembers.some(memberName => {
        const target =
          memberList.find(m => String(m?.name || '').toLowerCase() === String(memberName).toLowerCase()) || {
            name: String(memberName),
          };
        return isBlindBoundaryPair(senderObj, target, memberList) && !pairAllowed(target);
      });
      if (leaksBlindPeer) {
        pushUnique(blindBarrierViolations, `@#${ch}`);
      }
    }
  }

  if (rejectInvalid) {
    if (blindBarrierViolations.length > 0) {
      return {
        ok: false,
        errorCode: 'BLIND_BARRIER_VIOLATION',
        error: `Cross-boundary Pass-1 mention blocked: ${blindBarrierViolations.join(', ')}.`,
        unknownMembers,
        killedMembers,
        invalidChannels,
        selfMentions,
        channelAsMemberMentions,
        blindBarrierViolations,
      };
    }
    if (channelAsMemberMentions.length > 0) {
      return {
        ok: false,
        errorCode: 'CHANNEL_AS_MEMBER_MENTION',
        error: `Channel name cannot be mentioned as a member: ${channelAsMemberMentions.map(c => `@${c}`).join(', ')}.`,
        unknownMembers,
        killedMembers,
        invalidChannels,
        selfMentions,
        channelAsMemberMentions,
        blindBarrierViolations,
      };
    }
    if (selfMentions.length > 0) {
      return {
        ok: false,
        errorCode: 'SELF_MENTION_FORBIDDEN',
        error: `Self-mention is forbidden: ${selfMentions.map(s => `@${s}`).join(', ')}.`,
        unknownMembers,
        killedMembers,
        invalidChannels,
        selfMentions,
        channelAsMemberMentions,
        blindBarrierViolations,
      };
    }
    if (unknownMembers.length > 0) {
      return {
        ok: false,
        errorCode: 'UNKNOWN_MENTION_TARGET',
        error: `Unknown mention target(s): ${unknownMembers.map(u => `@${u}`).join(', ')}.`,
        unknownMembers,
        killedMembers,
        invalidChannels,
        selfMentions,
        channelAsMemberMentions,
        blindBarrierViolations,
      };
    }
    if (killedMembers.length > 0) {
      return {
        ok: false,
        errorCode: 'TARGET_KILLED',
        error: `Mentioned target(s) already killed: ${killedMembers.map(k => `@${k}`).join(', ')}.`,
        unknownMembers,
        killedMembers,
        invalidChannels,
        selfMentions,
        channelAsMemberMentions,
        blindBarrierViolations,
      };
    }
    if (invalidChannels.length > 0) {
      return {
        ok: false,
        errorCode: 'INVALID_CHANNEL_MENTION',
        error: `Invalid or archived channel mention(s): ${invalidChannels.map(c => `@#${c}`).join(', ')}.`,
        unknownMembers,
        killedMembers,
        invalidChannels,
        selfMentions,
        channelAsMemberMentions,
        blindBarrierViolations,
      };
    }
  }

  return {
    ok: true,
    errorCode: null,
    error: null,
    unknownMembers,
    killedMembers,
    invalidChannels,
    selfMentions,
    channelAsMemberMentions,
    blindBarrierViolations,
  };
}

export function neutralizeUntrustedMentions(rawText) {
  if (typeof rawText !== 'string' || rawText.length === 0) return '';
  return rawText
    .replace(TOOL_RESULTS_FORGE_RE, '[untrusted-tool-results]:')
    .replace(/(?<![A-Za-z0-9_-])@(?=#?[A-Za-z0-9])/g, '[at]');
}

export function createRateLimiter({
  ratePerSec = 10,
  burst = 600,
  perMemberRate = 4,
  perMemberBurst = 40,
  nowFn = () => (globalThis.performance?.now ? globalThis.performance.now() : Date.now()),
} = {}) {
  let globalTokens = burst;
  let lastGlobalTs = nowFn();
  const memberBuckets = new Map();

  function refill(tokens, lastTs, rate, maxBurst, now) {
    const elapsedSec = Math.max(0, (now - lastTs) / 1000);
    return {
      tokens: Math.min(maxBurst, tokens + elapsedSec * rate),
      lastTs: Math.max(lastTs, now),
    };
  }

  return {
    allow(memberName = '__anon__') {
      const now = nowFn();
      const g = refill(globalTokens, lastGlobalTs, ratePerSec, burst, now);
      globalTokens = g.tokens;
      lastGlobalTs = g.lastTs;

      const key = String(memberName || '__anon__');
      const prev = memberBuckets.get(key) || { tokens: perMemberBurst, lastTs: now };
      const mb = refill(prev.tokens, prev.lastTs, perMemberRate, perMemberBurst, now);
      memberBuckets.set(key, mb);

      if (globalTokens >= 1 && mb.tokens >= 1) {
        globalTokens -= 1;
        mb.tokens -= 1;
        return { allowed: true, retryAfterMs: 0, error: null };
      }

      const globalNeedMs = globalTokens < 1 ? ((1 - globalTokens) / ratePerSec) * 1000 : 0;
      const memberNeedMs = mb.tokens < 1 ? ((1 - mb.tokens) / perMemberRate) * 1000 : 0;
      const retryAfterMs = Math.max(1, Math.ceil(Math.max(globalNeedMs, memberNeedMs)));
      return {
        allowed: false,
        retryAfterMs,
        error: `Rate limit exceeded; retry after ${retryAfterMs}ms.`,
      };
    },
  };
}

export function parseBoardJsonl(raw) {
  if (typeof raw !== 'string' || raw.length === 0) {
    return { messages: [], skippedCorruptLines: 0 };
  }
  const lines = raw.split(/\r?\n/);
  const messages = [];
  let skippedCorruptLines = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (!isPlainObject(parsed)) {
        skippedCorruptLines += 1;
        continue;
      }
      messages.push(stripProtoKeys(parsed));
    } catch {
      skippedCorruptLines += 1;
    }
  }
  return { messages, skippedCorruptLines };
}

export function repairMembersFromBriefs(
  roster,
  messages = [],
  { swarmId = 'recovered', coordinatorModel = 'unknown' } = {}
) {
  const sourceMembers = Array.isArray(roster?.members)
    ? roster.members.map(m => cloneSafe(m))
    : Array.isArray(roster)
      ? roster.map(m => cloneSafe(m))
      : [];
  const existing = new Set(sourceMembers.map(m => String(m?.name || '').toLowerCase()));
  const repairedMembers = [];
  const sorted = [...(Array.isArray(messages) ? messages : [])].sort(
    (a, b) => (a?.seq || 0) - (b?.seq || 0)
  );

  for (const msg of sorted) {
    if (!msg || msg.kind !== 'brief' || !Number.isSafeInteger(msg.seq)) continue;
    let targets = [];
    if (Array.isArray(msg.brief_targets) && msg.brief_targets.length > 0) {
      targets = msg.brief_targets;
    } else {
      const parsed = parseMentions(String(msg.text || ''));
      if (parsed.ok && parsed.memberMentions[0]) {
        targets = [parsed.memberMentions[0]];
      }
    }
    for (const rawTarget of targets) {
      const v = validateWorkerName(String(rawTarget || ''));
      if (!v.ok) continue;
      if (existing.has(v.normalized)) continue;
      existing.add(v.normalized);
      repairedMembers.push(v.normalized);
      sourceMembers.push({
        name: v.normalized,
        role: 'worker',
        workspace_mode: 'inherit',
        workspace: `swarm://${swarmId}/${v.normalized}`,
        channels: ['main'],
        initial_channels: ['main'],
        added_by: msg.agent || 'coordinator',
        model: coordinatorModel || 'unknown',
        desired_model: coordinatorModel || 'unknown',
        applied_model: coordinatorModel || 'unknown',
        provider_preset: null,
        base_url: null,
        phase: 'RUNNING',
        stopped_reason: null,
        paused_for_quota: false,
        wake_mode: 'mentions',
        wait_since: Math.max(0, msg.seq - 1),
        last_read_seq: Math.max(0, msg.seq - 1),
        last_read_seq_by_channel: {},
        last_nudged_seq: 0,
        last_post_seq: 0,
        last_park_blocked_seq: 0,
        brief_seq: msg.seq,
        node_id: 'browser-local',
      });
    }
  }

  return {
    roster: {
      version: roster?.version || 1,
      swarm_id: roster?.swarm_id || swarmId,
      members: sourceMembers,
    },
    repairedMembers,
  };
}

function defaultPlan(swarmId, title = '', goal = '', updatedAt = formatLocalTimestamp()) {
  return {
    version: 2,
    swarm_id: swarmId,
    title,
    goal,
    tasks: [],
    updated_at: updatedAt,
  };
}

function defaultMetaRows(swarmId) {
  return [
    { swarm_id: swarmId, key: 'channelRegistry', value: {} },
    { swarm_id: swarmId, key: 'quotaPauseAnchors', value: {} },
    { swarm_id: swarmId, key: 'parkBlockedCounts', value: {} },
    { swarm_id: swarmId, key: 'lastNonMonitorSeq', value: 0 },
  ];
}

function defaultCoordinatorMember(swarmId, coordinatorModel, providerPreset, baseUrl) {
  return {
    name: 'coordinator',
    role: 'coordinator',
    workspace_mode: 'inherit',
    workspace: `swarm://${swarmId}/coordinator`,
    channels: ['*'],
    initial_channels: ['*'],
    added_by: 'system',
    model: coordinatorModel || 'unknown',
    desired_model: coordinatorModel || 'unknown',
    applied_model: coordinatorModel || 'unknown',
    provider_preset: providerPreset || null,
    base_url: baseUrl || null,
    phase: 'RUNNING',
    stopped_reason: null,
    paused_for_quota: false,
    wake_mode: 'mentions',
    wait_since: 0,
    last_read_seq: 0,
    last_read_seq_by_channel: {},
    last_nudged_seq: 0,
    last_post_seq: 0,
    last_park_blocked_seq: 0,
    brief_seq: 0,
    node_id: 'browser-local',
  };
}

function idbReq(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
  });
}

function idbTxDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction error'));
  });
}

function createInMemoryBackend() {
  const swarms = new Map();
  const messages = new Map(); // `${swarm_id}\0${seq}` → row
  const msgByReqId = new Map(); // `${swarm_id}\0${request_id}` → key
  const members = new Map(); // `${swarm_id}\0${name}` → row
  const plans = new Map(); // swarm_id → row
  const transcripts = new Map(); // `${swarm_id}\0${member}\0${turn_seq}` → row
  const scratchpads = new Map(); // `${swarm_id}\0${member}` → row
  const meta = new Map(); // `${swarm_id}\0${key}` → row

  const pk = parts => parts.join('\0');

  function makeStoreTable(map, keyFn, indexHooks = {}) {
    return {
      keyFn,
      map,
      indexHooks,
      cloneSnapshot() {
        return new Map([...map.entries()].map(([k, v]) => [k, cloneSafe(v)]));
      },
      restoreSnapshot(snap) {
        map.clear();
        for (const [k, v] of snap.entries()) map.set(k, v);
      },
    };
  }

  const tables = {
    swarms: makeStoreTable(swarms, row => row.swarm_id),
    messages: makeStoreTable(messages, row => pk([row.swarm_id, row.seq]), {
      onAdd(row) {
        if (row.request_id) {
          const rk = pk([row.swarm_id, row.request_id]);
          if (msgByReqId.has(rk)) {
            const err = new Error('ConstraintError: duplicate request_id');
            err.name = 'ConstraintError';
            throw err;
          }
          msgByReqId.set(rk, pk([row.swarm_id, row.seq]));
        }
      },
      onDelete(oldRow) {
        if (oldRow?.request_id) {
          msgByReqId.delete(pk([oldRow.swarm_id, oldRow.request_id]));
        }
      },
    }),
    members: makeStoreTable(members, row => pk([row.swarm_id, row.name])),
    plans: makeStoreTable(plans, row => row.swarm_id),
    transcripts: makeStoreTable(transcripts, row => pk([row.swarm_id, row.member, row.turn_seq])),
    scratchpads: makeStoreTable(scratchpads, row => pk([row.swarm_id, row.member])),
    meta: makeStoreTable(meta, row => pk([row.swarm_id, row.key])),
  };

  function keyToInternal(storeName, key) {
    if (Array.isArray(key)) return pk(key);
    return key;
  }

  function runTx(storeNames, mode, executor) {
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    const snapshots = new Map(names.map(n => [n, tables[n].cloneSnapshot()]));
    const reqIdSnap = new Map(msgByReqId.entries());
    let aborted = false;
    let active = true;
    let pendingOps = 0;
    let settled = false;
    let returnVal;
    let resolvePromise;
    let rejectPromise;

    const tryComplete = () => {
      if (settled) return;
      if (aborted) {
        settled = true;
        active = false;
        rejectPromise(new Error('Transaction aborted'));
        return;
      }
      if (pendingOps === 0) {
        settled = true;
        active = false;
        resolvePromise(typeof returnVal === 'function' ? returnVal() : returnVal);
      }
    };

    const scheduleAutoCommit = () => {
      queueMicrotask(() => {
        if (!settled && pendingOps === 0) {
          tryComplete();
        }
      });
    };

    const tx = {
      mode,
      abort() {
        if (aborted) return;
        aborted = true;
        active = false;
        for (const [n, snap] of snapshots.entries()) {
          tables[n].restoreSnapshot(snap);
        }
        msgByReqId.clear();
        for (const [k, v] of reqIdSnap.entries()) msgByReqId.set(k, v);
        queueMicrotask(tryComplete);
      },
      objectStore(name) {
        if (!names.includes(name)) throw new Error(`Store ${name} not in transaction scope`);
        const t = tables[name];
        const makeReq = fn => {
          if (!active || aborted) {
            const err = new Error('TransactionInactiveError: transaction is not active');
            err.name = 'TransactionInactiveError';
            throw err;
          }
          pendingOps += 1;
          const req = { result: undefined, error: null, onsuccess: null, onerror: null };
          queueMicrotask(() => {
            pendingOps -= 1;
            if (aborted) {
              scheduleAutoCommit();
              return;
            }
            try {
              req.result = fn();
              if (typeof req.onsuccess === 'function') {
                req.onsuccess({ target: req });
              }
            } catch (err) {
              req.error = err;
              if (typeof req.onerror === 'function') {
                req.onerror({ target: req });
              } else {
                aborted = true;
                active = false;
                for (const [n, snap] of snapshots.entries()) {
                  tables[n].restoreSnapshot(snap);
                }
                msgByReqId.clear();
                for (const [k, v] of reqIdSnap.entries()) msgByReqId.set(k, v);
                settled = true;
                rejectPromise(err);
                return;
              }
            }
            scheduleAutoCommit();
          });
          return req;
        };
        return {
          get: key => makeReq(() => cloneSafe(t.map.get(keyToInternal(name, key)))),
          getAll: key =>
            makeReq(() => {
              if (key === undefined) return [...t.map.values()].map(v => cloneSafe(v));
              return [...t.map.values()].filter(v => v.swarm_id === key).map(v => cloneSafe(v));
            }),
          add(val) {
            if (mode !== 'readwrite') throw new Error('ReadOnlyError');
            return makeReq(() => {
              const k = t.keyFn(val);
              if (t.map.has(k)) {
                const err = new Error('ConstraintError: key exists');
                err.name = 'ConstraintError';
                throw err;
              }
              const copy = cloneSafe(val);
              t.indexHooks.onAdd?.(copy);
              t.map.set(k, copy);
              return Array.isArray(val) ? val : k;
            });
          },
          put(val) {
            if (mode !== 'readwrite') throw new Error('ReadOnlyError');
            return makeReq(() => {
              const k = t.keyFn(val);
              const existing = t.map.get(k);
              if (existing && t.indexHooks.onDelete) t.indexHooks.onDelete(existing);
              const copy = cloneSafe(val);
              if (t.indexHooks.onAdd) t.indexHooks.onAdd(copy);
              t.map.set(k, copy);
              return k;
            });
          },
          delete(key) {
            if (mode !== 'readwrite') throw new Error('ReadOnlyError');
            return makeReq(() => {
              const ik = keyToInternal(name, key);
              const existing = t.map.get(ik);
              if (existing && t.indexHooks.onDelete) t.indexHooks.onDelete(existing);
              t.map.delete(ik);
            });
          },
          index(idxName) {
            if (name === 'messages' && idxName === 'by_request_id') {
              return {
                get: key =>
                  makeReq(() => {
                    const msgKey = msgByReqId.get(pk(key));
                    return msgKey ? cloneSafe(messages.get(msgKey)) : undefined;
                  }),
              };
            }
            if ((name === 'messages' || name === 'members') && idxName === 'by_swarm') {
              return {
                getAll: swarmId =>
                  makeReq(() =>
                    [...t.map.values()].filter(v => v.swarm_id === swarmId).map(v => cloneSafe(v))
                  ),
              };
            }
            if (name === 'transcripts' && idxName === 'by_member') {
              return {
                getAll: ([swarmId, member]) =>
                  makeReq(() =>
                    [...t.map.values()]
                      .filter(v => v.swarm_id === swarmId && v.member === member)
                      .map(v => cloneSafe(v))
                  ),
              };
            }
            throw new Error(`Unknown index ${name}.${idxName}`);
          },
        };
      },
    };

    return new Promise((resolve, reject) => {
      resolvePromise = resolve;
      rejectPromise = reject;
      try {
        const holder = { value: undefined };
        const ret = executor(tx, holder);
        returnVal = () => (holder.value !== undefined ? holder.value : ret);
        scheduleAutoCommit();
      } catch (err) {
        tx.abort();
        settled = true;
        reject(err);
      }
    });
  }

  return {
    kind: 'memory',
    runTx,
    close() {},
  };
}

export function createSwarmStore({
  indexedDB = globalThis.indexedDB,
  locks = globalThis.navigator?.locks,
  lockName = SWARM_LOCK_NAME,
  inMemory = false,
} = {}) {
  const useMemory = Boolean(inMemory) || !indexedDB;
  const mem = useMemory ? createInMemoryBackend() : null;
  let dbPromise = null;
  let mutexChain = Promise.resolve();

  function openDb() {
    if (useMemory) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(SWARM_DB_NAME, SWARM_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('swarms')) {
          db.createObjectStore('swarms', { keyPath: 'swarm_id' });
        }
        if (!db.objectStoreNames.contains('messages')) {
          const msgStore = db.createObjectStore('messages', { keyPath: ['swarm_id', 'seq'] });
          msgStore.createIndex('by_swarm', 'swarm_id', { unique: false });
          msgStore.createIndex('by_request_id', ['swarm_id', 'request_id'], { unique: true });
        }
        if (!db.objectStoreNames.contains('members')) {
          const memStore = db.createObjectStore('members', { keyPath: ['swarm_id', 'name'] });
          memStore.createIndex('by_swarm', 'swarm_id', { unique: false });
        }
        if (!db.objectStoreNames.contains('plans')) {
          db.createObjectStore('plans', { keyPath: 'swarm_id' });
        }
        if (!db.objectStoreNames.contains('transcripts')) {
          const trStore = db.createObjectStore('transcripts', {
            keyPath: ['swarm_id', 'member', 'turn_seq'],
          });
          trStore.createIndex('by_member', ['swarm_id', 'member'], { unique: false });
        }
        if (!db.objectStoreNames.contains('scratchpads')) {
          db.createObjectStore('scratchpads', { keyPath: ['swarm_id', 'member'] });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: ['swarm_id', 'key'] });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('Failed to open Swarm IndexedDB.'));
      };
    });
    return dbPromise;
  }

  function withMutex(fn, { locksOverride = locks, lockOptions = undefined } = {}) {
    const run = async () => {
      if (locksOverride?.request) {
        if (lockOptions) {
          return locksOverride.request(lockName, lockOptions, lock => fn(lock));
        }
        return locksOverride.request(lockName, lock => fn(lock));
      }
      return fn({ name: lockName });
    };
    const next = mutexChain.then(run, run);
    mutexChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  async function execTx(storeNames, mode, syncMutator) {
    if (useMemory) {
      return mem.runTx(storeNames, mode, syncMutator);
    }
    const db = await openDb();
    const tx =
      mode === 'readwrite'
        ? db.transaction(storeNames, 'readwrite', { durability: 'strict' })
        : db.transaction(storeNames, mode);
    const holder = { value: undefined };
    const ret = syncMutator(tx, holder);
    await idbTxDone(tx);
    return holder.value !== undefined ? holder.value : ret;
  }

  async function transact(swarmId, storeNames, syncMutator) {
    return withMutex(async () => execTx(storeNames, 'readwrite', syncMutator));
  }

  async function getSnapshotRaw(swarmId) {
    if (useMemory) {
      return mem.runTx(
        ['swarms', 'messages', 'members', 'plans', 'meta'],
        'readonly',
        tx => {
          const out = {
            swarm: null,
            messages: [],
            members: [],
            plan: null,
            metaRows: [],
          };
          tx.objectStore('swarms').get(swarmId).onsuccess = e => {
            out.swarm = e.target.result || null;
          };
          tx.objectStore('messages').index('by_swarm').getAll(swarmId).onsuccess = e => {
            out.messages = e.target.result || [];
          };
          tx.objectStore('members').index('by_swarm').getAll(swarmId).onsuccess = e => {
            out.members = e.target.result || [];
          };
          tx.objectStore('plans').get(swarmId).onsuccess = e => {
            out.plan = e.target.result || null;
          };
          tx.objectStore('meta').getAll(swarmId).onsuccess = e => {
            out.metaRows = (e.target.result || []).filter(r => r.swarm_id === swarmId);
          };
          return out;
        }
      );
    }
    const db = await openDb();
    const tx = db.transaction(['swarms', 'messages', 'members', 'plans', 'meta'], 'readonly');
    const done = idbTxDone(tx);
    const [swarm, msgs, mems, plan, allMeta] = await Promise.all([
      idbReq(tx.objectStore('swarms').get(swarmId)),
      idbReq(tx.objectStore('messages').index('by_swarm').getAll(swarmId)),
      idbReq(tx.objectStore('members').index('by_swarm').getAll(swarmId)),
      idbReq(tx.objectStore('plans').get(swarmId)),
      idbReq(tx.objectStore('meta').getAll()),
    ]);
    await done;
    return {
      swarm: swarm || null,
      messages: msgs || [],
      members: mems || [],
      plan: plan || null,
      metaRows: (allMeta || []).filter(r => r.swarm_id === swarmId),
    };
  }

  function formatSnapshot(raw) {
    if (!raw?.swarm) return null;
    const s = raw.swarm;
    const rawMsgs = Array.isArray(raw.messages) ? raw.messages : [];
    const members = [...(raw.members || [])]
      .sort((a, b) => {
        if (a.name === 'coordinator') return -1;
        if (b.name === 'coordinator') return 1;
        return a.name.localeCompare(b.name);
      })
      .map(m => projectRosterMember(m, rawMsgs));
    const messages = [...rawMsgs]
      .sort((a, b) => a.seq - b.seq)
      .map(msg => projectBoardMessage(msg, members));
    const llmAgentCount = members.filter(m => !m.isAutomatedCheck && m.phase !== 'KILLED').length;
    const automatedCheckCount = members.filter(m => m.isAutomatedCheck && m.phase !== 'KILLED').length;
    const metaObj = {
      channelRegistry: {},
      quotaPauseAnchors: {},
      parkBlockedCounts: {},
      lastNonMonitorSeq: 0,
    };
    for (const row of raw.metaRows || []) {
      metaObj[row.key] = cloneSafe(row.value);
    }
    metaObj.llmAgentCount = llmAgentCount;
    metaObj.automatedCheckCount = automatedCheckCount;
    const linkedRunId = s.linked_run_id || null;
    return {
      anchor: {
        version: s.version || 1,
        backend: s.backend || 'local',
        swarm_id: s.swarm_id,
        created_at: s.created_at,
        linked_run_id: linkedRunId,
      },
      swarm_id: s.swarm_id,
      title: s.title,
      goal: s.goal || '',
      status: s.status || 'running',
      head_seq: s.head_seq || 0,
      linked_run_id: linkedRunId,
      linkedRunId,
      created_at: s.created_at,
      updated_at: s.updated_at,
      read_only: Boolean(s.read_only),
      readOnly: Boolean(s.read_only),
      messages,
      members,
      plan: raw.plan || defaultPlan(s.swarm_id, s.title, s.goal || '', s.updated_at),
      meta: metaObj,
    };
  }

  async function getSnapshot(swarmId) {
    const raw = await getSnapshotRaw(swarmId);
    return formatSnapshot(raw);
  }

  async function listSwarms() {
    let rows;
    if (useMemory) {
      rows = await mem.runTx(['swarms'], 'readonly', tx => {
        const out = { rows: [] };
        tx.objectStore('swarms').getAll().onsuccess = e => {
          out.rows = e.target.result || [];
        };
        return out;
      });
      rows = rows.rows;
    } else {
      const db = await openDb();
      const tx = db.transaction(['swarms'], 'readonly');
      const done = idbTxDone(tx);
      rows = (await idbReq(tx.objectStore('swarms').getAll())) || [];
      await done;
    }
    return rows
      .map(s => ({
        swarm_id: s.swarm_id,
        title: s.title,
        goal: s.goal || '',
        status: s.status,
        head_seq: s.head_seq || 0,
        linked_run_id: s.linked_run_id || null,
        read_only: Boolean(s.read_only),
        readOnly: Boolean(s.read_only),
        created_at: s.created_at,
        updated_at: s.updated_at,
      }))
      .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  }

  async function createSwarm({
    swarmId,
    title,
    goal = '',
    linkedRunId = null,
    coordinatorModel = 'unknown',
    providerPreset = null,
    baseUrl = null,
    status = 'running',
  } = {}) {
    const id = swarmId ? String(swarmId).trim() : generateSwarmId();
    if (!SWARM_ID_RE.test(id)) {
      return { ok: false, errorCode: 'INVALID_SWARM_ID', error: 'Invalid swarm_id format.' };
    }
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle || cleanTitle.length > 120) {
      return {
        ok: false,
        errorCode: 'INVALID_TITLE',
        error: 'Swarm title must be 1..120 characters.',
      };
    }
    const ts = formatLocalTimestamp();
    const swarmRow = {
      version: 1,
      backend: 'local',
      swarm_id: id,
      title: cleanTitle,
      goal: String(goal || ''),
      status,
      head_seq: 0,
      linked_run_id: linkedRunId || null,
      read_only: false,
      created_at: ts,
      updated_at: ts,
    };
    const coord = defaultCoordinatorMember(id, coordinatorModel, providerPreset, baseUrl);
    const plan = defaultPlan(id, cleanTitle, swarmRow.goal, ts);
    const metaRows = defaultMetaRows(id);

    return withMutex(async () => {
      let outcome = {
        ok: false,
        errorCode: 'SWARM_ID_COLLISION',
        error: `Swarm "${id}" already exists.`,
      };
      let abortedByCollision = false;
      await execTx(['swarms', 'members', 'plans', 'meta'], 'readwrite', (tx, holder) => {
        const sStore = tx.objectStore('swarms');
        const checkReq = sStore.get(id);
        checkReq.onsuccess = () => {
          if (checkReq.result) {
            abortedByCollision = true;
            holder.value = outcome;
            tx.abort();
            return;
          }
          sStore.add(swarmRow);
          tx.objectStore('members').add({ swarm_id: id, ...coord });
          tx.objectStore('plans').add(plan);
          const mStore = tx.objectStore('meta');
          for (const row of metaRows) mStore.put(row);
          outcome = {
            ok: true,
            data: {
              version: 1,
              backend: 'local',
              swarm_id: id,
              created_at: ts,
            },
          };
          holder.value = outcome;
        };
      }).catch(err => {
        if (abortedByCollision) return outcome;
        throw err;
      });
      return outcome;
    });
  }

  async function appendMessage(swarmId, msgInput = {}, { rateLimiter = null, validate = null } = {}) {
    if (!swarmId || typeof swarmId !== 'string') {
      return { ok: false, errorCode: 'INVALID_SWARM_ID', error: 'swarmId is required.' };
    }
    const kind = msgInput.kind ? String(msgInput.kind) : '';
    const text = typeof msgInput.text === 'string' ? msgInput.text : '';
    const maxBytes = kind === 'brief' ? MAX_BRIEF_BYTES : MAX_POST_BYTES;
    const textBytes = utf8ByteLength(text);
    if (textBytes > maxBytes) {
      return {
        ok: false,
        errorCode: 'MESSAGE_TOO_LARGE',
        error: `Message size (${textBytes}B) exceeds ${maxBytes}B limit for kind="${kind || 'post'}".`,
      };
    }
    const agent = typeof msgInput.agent === 'string' && msgInput.agent.trim() ? msgInput.agent.trim() : '';
    if (!agent) {
      return { ok: false, errorCode: 'INVALID_AGENT', error: 'Message agent is required.' };
    }
    const channel = msgInput.channel ? String(msgInput.channel) : 'main';
    const requestId =
      typeof msgInput.request_id === 'string' && msgInput.request_id.trim()
        ? msgInput.request_id.trim()
        : generateRequestId();
    const time = msgInput.time || formatLocalTimestamp();

    const preNormalized = {
      agent,
      text,
      time,
      kind,
      request_id: requestId,
      channel,
      ...(Array.isArray(msgInput.brief_targets) ? { brief_targets: [...msgInput.brief_targets] } : {}),
      ...(msgInput.control ? { control: toPlainObjectTree(stripProtoKeys(msgInput.control)) } : {}),
    };

    if (typeof validate === 'function') {
      const vRes = validate(preNormalized);
      if (vRes && vRes.ok === false) {
        return {
          ok: false,
          errorCode: vRes.errorCode || 'VALIDATION_FAILED',
          error: vRes.error || 'Message validation failed.',
        };
      }
    }

    return withMutex(async () => {
      let txResult = null;
      let abortedByLogic = false;

      const finish = async () => {
        if (useMemory) {
          return mem.runTx(['swarms', 'messages', 'members', 'meta'], 'readwrite', tx => {
            const sStore = tx.objectStore('swarms');
            const mStore = tx.objectStore('messages');
            const memStore = tx.objectStore('members');
            const reqSwarm = sStore.get(swarmId);
            reqSwarm.onsuccess = () => {
              const swarm = reqSwarm.result;
              if (!swarm) {
                txResult = { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
                abortedByLogic = true;
                tx.abort();
                return;
              }
              if (swarm.read_only) {
                txResult = { ok: false, errorCode: 'READ_ONLY_SWARM', error: 'Imported swarm is read-only.' };
                abortedByLogic = true;
                tx.abort();
                return;
              }
              const dedupReq = mStore.index('by_request_id').get([swarmId, requestId]);
              dedupReq.onsuccess = () => {
                if (dedupReq.result) {
                  txResult = { ok: true, data: { message: dedupReq.result, deduplicated: true } };
                  return;
                }
                if (rateLimiter) {
                  const rl = rateLimiter.allow(agent);
                  if (!rl.allowed) {
                    txResult = {
                      ok: false,
                      errorCode: 'RATE_LIMITED',
                      error: rl.error,
                      retryAfterMs: rl.retryAfterMs,
                    };
                    abortedByLogic = true;
                    tx.abort();
                    return;
                  }
                }
                const seq = (swarm.head_seq || 0) + 1;
                const fullMsg = {
                  swarm_id: swarmId,
                  seq,
                  ...preNormalized,
                };
                mStore.add(fullMsg);
                swarm.head_seq = seq;
                swarm.updated_at = time;
                sStore.put(swarm);

                const memReq = memStore.get([swarmId, agent]);
                memReq.onsuccess = () => {
                  if (memReq.result) {
                    const member = memReq.result;
                    member.last_post_seq = seq;
                    memStore.put(member);
                  }
                  txResult = { ok: true, data: { message: fullMsg, deduplicated: false } };
                };
              };
            };
          }).catch(err => {
            if (abortedByLogic) return txResult;
            throw err;
          });
        }

        const db = await openDb();
        const tx = db.transaction(['swarms', 'messages', 'members', 'meta'], 'readwrite', {
          durability: 'strict',
        });
        const done = idbTxDone(tx);
        const sStore = tx.objectStore('swarms');
        const mStore = tx.objectStore('messages');
        const memStore = tx.objectStore('members');

        const reqSwarm = sStore.get(swarmId);
        reqSwarm.onsuccess = () => {
          const swarm = reqSwarm.result;
          if (!swarm) {
            txResult = { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
            abortedByLogic = true;
            tx.abort();
            return;
          }
          if (swarm.read_only) {
            txResult = { ok: false, errorCode: 'READ_ONLY_SWARM', error: 'Imported swarm is read-only.' };
            abortedByLogic = true;
            tx.abort();
            return;
          }
          const dedupReq = mStore.index('by_request_id').get([swarmId, requestId]);
          dedupReq.onsuccess = () => {
            if (dedupReq.result) {
              txResult = { ok: true, data: { message: dedupReq.result, deduplicated: true } };
              return;
            }
            if (rateLimiter) {
              const rl = rateLimiter.allow(agent);
              if (!rl.allowed) {
                txResult = {
                  ok: false,
                  errorCode: 'RATE_LIMITED',
                  error: rl.error,
                  retryAfterMs: rl.retryAfterMs,
                };
                abortedByLogic = true;
                tx.abort();
                return;
              }
            }
            const seq = (swarm.head_seq || 0) + 1;
            const fullMsg = {
              swarm_id: swarmId,
              seq,
              ...preNormalized,
            };
            mStore.add(fullMsg);
            swarm.head_seq = seq;
            swarm.updated_at = time;
            sStore.put(swarm);

            const memReq = memStore.get([swarmId, agent]);
            memReq.onsuccess = () => {
              if (memReq.result) {
                const member = memReq.result;
                member.last_post_seq = seq;
                memStore.put(member);
              }
              txResult = { ok: true, data: { message: fullMsg, deduplicated: false } };
            };
          };
        };

        try {
          await done;
        } catch (err) {
          if (abortedByLogic) return txResult;
          throw err;
        }
        return txResult;
      };

      await finish();
      return txResult;
    });
  }

  async function addMembers(swarmId, membersArray) {
    return withMutex(async () => {
      await execTx(['swarms', 'members'], 'readwrite', tx => {
        const memStore = tx.objectStore('members');
        for (const m of membersArray) {
          memStore.put({ ...cloneSafe(m), swarm_id: swarmId });
        }
      });
      return { ok: true, data: { count: membersArray.length } };
    });
  }

  async function putMember(swarmId, member) {
    return withMutex(async () => {
      await execTx(['members'], 'readwrite', tx => {
        tx.objectStore('members').put({ ...cloneSafe(member), swarm_id: swarmId });
      });
      return { ok: true, data: cloneSafe(member) };
    });
  }

  async function updateMember(swarmId, memberName, updaterFn) {
    return withMutex(async () => {
      let updated = null;
      await execTx(['members'], 'readwrite', tx => {
        const store = tx.objectStore('members');
        const req = store.get([swarmId, memberName]);
        req.onsuccess = () => {
          if (!req.result) return;
          const next = updaterFn(cloneSafe(req.result));
          if (next) {
            updated = { ...next, swarm_id: swarmId, name: memberName };
            store.put(updated);
          }
        };
      });
      return updated;
    });
  }

  async function setTitle(swarmId, title) {
    const clean = String(title || '').trim();
    if (!clean || clean.length > 120) {
      return { ok: false, errorCode: 'INVALID_TITLE', error: 'Title must be 1..120 characters.' };
    }
    return withMutex(async () => {
      let found = false;
      await execTx(['swarms', 'plans'], 'readwrite', tx => {
        const sStore = tx.objectStore('swarms');
        const r = sStore.get(swarmId);
        r.onsuccess = () => {
          if (!r.result) return;
          found = true;
          r.result.title = clean;
          r.result.updated_at = formatLocalTimestamp();
          sStore.put(r.result);
        };
        const pStore = tx.objectStore('plans');
        const pr = pStore.get(swarmId);
        pr.onsuccess = () => {
          if (!pr.result) return;
          pr.result.title = clean;
          pr.result.updated_at = formatLocalTimestamp();
          pStore.put(pr.result);
        };
      });
      if (!found) return { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
      return { ok: true, data: { title: clean } };
    });
  }

  async function setSwarmStatus(swarmId, status, linkedRunId = undefined) {
    return withMutex(async () => {
      let updated = null;
      await execTx(['swarms'], 'readwrite', tx => {
        const sStore = tx.objectStore('swarms');
        const r = sStore.get(swarmId);
        r.onsuccess = () => {
          if (!r.result) return;
          r.result.status = status;
          if (linkedRunId !== undefined) r.result.linked_run_id = linkedRunId;
          r.result.updated_at = formatLocalTimestamp();
          updated = r.result;
          sStore.put(r.result);
        };
      });
      return updated;
    });
  }

  async function setLinkedRunId(swarmId, linkedRunId) {
    return withMutex(async () => {
      let updated = null;
      await execTx(['swarms'], 'readwrite', tx => {
        const sStore = tx.objectStore('swarms');
        const r = sStore.get(swarmId);
        r.onsuccess = () => {
          if (!r.result) return;
          const row = r.result;
          row.linked_run_id = linkedRunId ? String(linkedRunId) : null;
          row.updated_at = formatLocalTimestamp();
          sStore.put(row);
          updated = row;
        };
      });
      return updated ? { ok: true, data: updated } : { ok: false, errorCode: 'SWARM_NOT_FOUND', error: `Swarm "${swarmId}" not found.` };
    });
  }

  async function putPlan(swarmId, plan) {
    return withMutex(async () => {
      const row = { ...cloneSafe(plan), swarm_id: swarmId, updated_at: formatLocalTimestamp() };
      await execTx(['plans'], 'readwrite', tx => {
        tx.objectStore('plans').put(row);
      });
      return { ok: true, data: row };
    });
  }

  async function getPlan(swarmId) {
    if (useMemory) {
      const out = await mem.runTx(['plans'], 'readonly', tx => {
        const box = { value: null };
        tx.objectStore('plans').get(swarmId).onsuccess = e => {
          box.value = e.target.result || null;
        };
        return box;
      });
      return out.value;
    }
    const db = await openDb();
    const tx = db.transaction(['plans'], 'readonly');
    const done = idbTxDone(tx);
    const plan = await idbReq(tx.objectStore('plans').get(swarmId));
    await done;
    return plan || null;
  }

  async function appendTranscriptTurn(swarmId, memberName, turn) {
    return withMutex(async () => {
      let saved = null;
      await execTx(['transcripts'], 'readwrite', tx => {
        const store = tx.objectStore('transcripts');
        const r = store.index('by_member').getAll([swarmId, memberName]);
        r.onsuccess = () => {
          const rows = r.result || [];
          const maxSeq = rows.reduce((m, row) => Math.max(m, row.turn_seq || 0), 0);
          saved = {
            ...cloneSafe(turn),
            swarm_id: swarmId,
            member: memberName,
            turn_seq: Number.isInteger(turn?.turn_seq) ? turn.turn_seq : maxSeq + 1,
          };
          store.put(saved);
        };
      });
      return saved;
    });
  }

  async function getTranscript(swarmId, memberName) {
    let rows = [];
    if (useMemory) {
      const out = await mem.runTx(['transcripts'], 'readonly', tx => {
        const box = { rows: [] };
        tx.objectStore('transcripts').index('by_member').getAll([swarmId, memberName]).onsuccess = e => {
          box.rows = e.target.result || [];
        };
        return box;
      });
      rows = out.rows;
    } else {
      const db = await openDb();
      const tx = db.transaction(['transcripts'], 'readonly');
      const done = idbTxDone(tx);
      rows = (await idbReq(tx.objectStore('transcripts').index('by_member').getAll([swarmId, memberName]))) || [];
      await done;
    }
    return rows.sort((a, b) => (a.turn_seq || 0) - (b.turn_seq || 0));
  }

  async function putScratchpad(swarmId, memberName, data) {
    return withMutex(async () => {
      const row = { swarm_id: swarmId, member: memberName, data: cloneSafe(data), updated_at: formatLocalTimestamp() };
      await execTx(['scratchpads'], 'readwrite', tx => {
        tx.objectStore('scratchpads').put(row);
      });
      return row;
    });
  }

  /**
   * Read a scratchpad record by base member name or composite key (e.g. "verifier-1::case-3").
   * Returns `{ swarm_id, member, data, updated_at } | null`; callers must unwrap `.data`.
   */
  async function getScratchpad(swarmId, memberName) {
    if (useMemory) {
      const out = await mem.runTx(['scratchpads'], 'readonly', tx => {
        const box = { value: null };
        tx.objectStore('scratchpads').get([swarmId, memberName]).onsuccess = e => {
          box.value = e.target.result || null;
        };
        return box;
      });
      return out.value;
    }
    const db = await openDb();
    const tx = db.transaction(['scratchpads'], 'readonly');
    const done = idbTxDone(tx);
    const row = await idbReq(tx.objectStore('scratchpads').get([swarmId, memberName]));
    await done;
    return row || null;
  }

  async function listScratchpads(swarmId, memberPrefix = '') {
    const prefix = String(memberPrefix || '');
    const matchKey = key =>
      !prefix || key === prefix || key.startsWith(`${prefix}::`);
    if (useMemory) {
      const out = await mem.runTx(['scratchpads'], 'readonly', tx => {
        const box = { rows: [] };
        tx.objectStore('scratchpads').getAll(swarmId).onsuccess = e => {
          box.rows = (e.target.result || []).filter(
            r => r.swarm_id === swarmId && matchKey(String(r.member || ''))
          );
        };
        return box;
      });
      return out.rows;
    }
    const db = await openDb();
    const tx = db.transaction(['scratchpads'], 'readonly');
    const done = idbTxDone(tx);
    const allRows = (await idbReq(tx.objectStore('scratchpads').getAll())) || [];
    await done;
    return allRows.filter(
      r => r.swarm_id === swarmId && matchKey(String(r.member || ''))
    );
  }

  async function deleteScratchpad(swarmId, memberName) {
    return withMutex(async () => {
      await execTx(['scratchpads'], 'readwrite', tx => {
        tx.objectStore('scratchpads').delete([swarmId, memberName]);
      });
      return { ok: true };
    });
  }

  async function deleteScratchpadsByMember(swarmId, baseMemberName) {
    const base = String(baseMemberName || '');
    const compositePrefix = `${base}::`;
    return withMutex(async () => {
      let deletedKeys = [];
      await execTx(['scratchpads'], 'readwrite', (tx, holder) => {
        const store = tx.objectStore('scratchpads');
        const req = useMemory ? store.getAll(swarmId) : store.getAll();
        req.onsuccess = () => {
          const rows = req.result || [];
          const nextDeleted = [];
          for (const row of rows) {
            if (row.swarm_id !== swarmId) continue;
            const key = String(row.member || '');
            if (key === base || key.startsWith(compositePrefix)) {
              store.delete([swarmId, key]);
              nextDeleted.push(key);
            }
          }
          deletedKeys = nextDeleted;
          holder.value = { ok: true, deleted: nextDeleted };
        };
      });
      return { ok: true, deleted: deletedKeys };
    });
  }

  async function setMeta(swarmId, key, value) {
    return withMutex(async () => {
      const row = { swarm_id: swarmId, key, value: cloneSafe(value) };
      await execTx(['meta'], 'readwrite', tx => {
        tx.objectStore('meta').put(row);
      });
      return row.value;
    });
  }

  async function getMeta(swarmId, key) {
    if (useMemory) {
      const out = await mem.runTx(['meta'], 'readonly', tx => {
        const box = { value: undefined };
        tx.objectStore('meta').get([swarmId, key]).onsuccess = e => {
          box.value = e.target.result ? e.target.result.value : undefined;
        };
        return box;
      });
      return out.value;
    }
    const db = await openDb();
    const tx = db.transaction(['meta'], 'readonly');
    const done = idbTxDone(tx);
    const row = await idbReq(tx.objectStore('meta').get([swarmId, key]));
    await done;
    return row ? row.value : undefined;
  }

  async function recoverInterruptedSwarms({ locks: overrideLocks = locks } = {}) {
    return withMutex(
      async lock => {
        if (lock === null) {
          return { skippedActiveLock: true, recovered: [] };
        }
        const summaries = await listSwarms();
        const recovered = [];
        for (const s of summaries) {
          if (s.read_only) continue;
          if (s.status !== 'running' && s.status !== 'active') continue;
          const pausedMembers = [];
          await execTx(['swarms', 'members'], 'readwrite', tx => {
            const memStore = tx.objectStore('members');
            const req = memStore.index('by_swarm').getAll(s.swarm_id);
            req.onsuccess = () => {
              const rows = req.result || [];
              for (const m of rows) {
                if (m.phase === 'KILLED' || m.stopped_reason || m.paused_for_quota) continue;
                if (m.wake_mode === 'working' || (m.phase === 'RUNNING' && s.status === 'running')) {
                  m.stopped_reason = 'RECOVERED_AFTER_RELOAD';
                  m.wake_mode = 'mentions';
                  memStore.put(m);
                  pausedMembers.push(m.name);
                }
              }
            };
          });
          if (pausedMembers.length > 0) {
            recovered.push({ swarmId: s.swarm_id, pausedMembers });
          }
        }
        return { skippedActiveLock: false, recovered };
      },
      { locksOverride: overrideLocks, lockOptions: { ifAvailable: true } }
    );
  }

  async function deleteSwarm(swarmId) {
    return withMutex(async () => {
      if (useMemory) {
        await mem.runTx(
          ['swarms', 'messages', 'members', 'plans', 'transcripts', 'scratchpads', 'meta'],
          'readwrite',
          tx => {
            tx.objectStore('swarms').delete(swarmId);
            tx.objectStore('plans').delete(swarmId);
            const msgs = tx.objectStore('messages');
            msgs.index('by_swarm').getAll(swarmId).onsuccess = e => {
              for (const r of e.target.result || []) msgs.delete([swarmId, r.seq]);
            };
            const mems = tx.objectStore('members');
            mems.index('by_swarm').getAll(swarmId).onsuccess = e => {
              for (const r of e.target.result || []) mems.delete([swarmId, r.name]);
            };
            const trs = tx.objectStore('transcripts');
            trs.getAll(swarmId).onsuccess = e => {
              for (const r of e.target.result || []) trs.delete([swarmId, r.member, r.turn_seq]);
            };
            const sps = tx.objectStore('scratchpads');
            sps.getAll(swarmId).onsuccess = e => {
              for (const r of e.target.result || []) sps.delete([swarmId, r.member]);
            };
            const metas = tx.objectStore('meta');
            metas.getAll(swarmId).onsuccess = e => {
              for (const r of e.target.result || []) metas.delete([swarmId, r.key]);
            };
          }
        );
        return { ok: true };
      }
      const db = await openDb();
      const tx = db.transaction(
        ['swarms', 'messages', 'members', 'plans', 'transcripts', 'scratchpads', 'meta'],
        'readwrite',
        { durability: 'strict' }
      );
      tx.objectStore('swarms').delete(swarmId);
      tx.objectStore('plans').delete(swarmId);
      tx.objectStore('messages').index('by_swarm').getAll(swarmId).onsuccess = e => {
        for (const r of e.target.result || []) tx.objectStore('messages').delete([swarmId, r.seq]);
      };
      tx.objectStore('members').index('by_swarm').getAll(swarmId).onsuccess = e => {
        for (const r of e.target.result || []) tx.objectStore('members').delete([swarmId, r.name]);
      };
      tx.objectStore('transcripts').getAll().onsuccess = e => {
        for (const r of e.target.result || []) {
          if (r.swarm_id === swarmId) {
            tx.objectStore('transcripts').delete([swarmId, r.member, r.turn_seq]);
          }
        }
      };
      tx.objectStore('scratchpads').getAll().onsuccess = e => {
        for (const r of e.target.result || []) {
          if (r.swarm_id === swarmId) {
            tx.objectStore('scratchpads').delete([swarmId, r.member]);
          }
        }
      };
      tx.objectStore('meta').getAll().onsuccess = e => {
        for (const r of e.target.result || []) {
          if (r.swarm_id === swarmId) {
            tx.objectStore('meta').delete([swarmId, r.key]);
          }
        }
      };
      await idbTxDone(tx);
      return { ok: true };
    });
  }

  async function importSwarmDirect({
    swarmRow,
    messages,
    members,
    plan,
    metaRows,
  }) {
    const id = swarmRow.swarm_id;
    return withMutex(async () => {
      let result = null;
      let abortedByCollision = false;
      const runImport = async () => {
        if (useMemory) {
          return mem.runTx(
            ['swarms', 'messages', 'members', 'plans', 'meta'],
            'readwrite',
            tx => {
              const sStore = tx.objectStore('swarms');
              const check = sStore.get(id);
              check.onsuccess = () => {
                if (check.result) {
                  abortedByCollision = true;
                  result = {
                    ok: false,
                    errorCode: 'SWARM_ID_COLLISION',
                    error: `Swarm "${id}" already exists locally; delete before re-importing.`,
                  };
                  tx.abort();
                  return;
                }
                sStore.add(swarmRow);
                const msgStore = tx.objectStore('messages');
                for (const m of messages) msgStore.add({ ...m, swarm_id: id });
                const memStore = tx.objectStore('members');
                for (const memRow of members) memStore.add({ ...memRow, swarm_id: id });
                tx.objectStore('plans').put({ ...plan, swarm_id: id });
                const metaStore = tx.objectStore('meta');
                for (const row of metaRows) metaStore.put({ ...row, swarm_id: id });
                result = { ok: true };
              };
            }
          ).catch(err => {
            if (abortedByCollision) return result;
            throw err;
          });
        }
        const db = await openDb();
        const tx = db.transaction(
          ['swarms', 'messages', 'members', 'plans', 'meta'],
          'readwrite',
          { durability: 'strict' }
        );
        const done = idbTxDone(tx);
        const sStore = tx.objectStore('swarms');
        const check = sStore.get(id);
        check.onsuccess = () => {
          if (check.result) {
            abortedByCollision = true;
            result = {
              ok: false,
              errorCode: 'SWARM_ID_COLLISION',
              error: `Swarm "${id}" already exists locally; delete before re-importing.`,
            };
            tx.abort();
            return;
          }
          sStore.add(swarmRow);
          const msgStore = tx.objectStore('messages');
          for (const m of messages) msgStore.add({ ...m, swarm_id: id });
          const memStore = tx.objectStore('members');
          for (const memRow of members) memStore.add({ ...memRow, swarm_id: id });
          tx.objectStore('plans').put({ ...plan, swarm_id: id });
          const metaStore = tx.objectStore('meta');
          for (const row of metaRows) metaStore.put({ ...row, swarm_id: id });
          result = { ok: true };
        };
        try {
          await done;
        } catch (err) {
          if (abortedByCollision) return result;
          throw err;
        }
        return result;
      };
      await runImport();
      return result;
    });
  }

  async function close() {
    if (useMemory) {
      mem.close();
      return;
    }
    if (dbPromise) {
      const db = await dbPromise;
      db.close();
      dbPromise = null;
    }
  }

  return {
    createSwarm,
    getSnapshot,
    listSwarms,
    appendMessage,
    addMembers,
    putMember,
    updateMember,
    setTitle,
    setSwarmStatus,
    setLinkedRunId,
    putPlan,
    getPlan,
    transact,
    appendTranscriptTurn,
    getTranscript,
    putScratchpad,
    getScratchpad,
    listScratchpads,
    deleteScratchpad,
    deleteScratchpadsByMember,
    setMeta,
    getMeta,
    recoverInterruptedSwarms,
    importSwarmDirect,
    deleteSwarm,
    close,
  };
}

export function buildSwarmViewSummary(snapshot, linkedRun = null) {
  if (!snapshot || typeof snapshot !== 'object') {
    return {
      schema: VIEW_SCHEMA,
      swarm_id: '',
      title: '',
      status: 'empty',
      generated_at: formatLocalTimestamp(),
      read_only: false,
      forked_from: null,
      headline: 'No Swarm run loaded yet.',
      outcome_counts: {
        total_cases: 0,
        suggested_fix: 0,
        already_clear: 0,
        needs_info: 0,
        hold_for_review: 0,
      },
      pattern_highlights: [],
      bottlenecks: [],
      limitations: ['No run data available yet.'],
      timeline_summary: {
        span_count: 0,
        total_wall_ms: 0,
        totalTokens: 0,
        slowest_member: '',
        slowest_duration_ms: 0,
        lane_count: 0,
      },
      evidence_captures: {
        live_tab_captures: 0,
        card_previews: 0,
      },
    };
  }

  const swarmId = String(snapshot.swarm_id || snapshot.anchor?.swarm_id || '');
  const title = sanitizeVisibleDisplayText(String(snapshot.title || 'Swarm Verification Run'));
  const status = String(snapshot.anchor?.status || snapshot.status || 'completed').toLowerCase();
  const meta = snapshot.meta && typeof snapshot.meta === 'object' ? snapshot.meta : {};
  const members = Array.isArray(snapshot.members) ? snapshot.members : [];
  const messages = Array.isArray(snapshot.messages) ? snapshot.messages : [];
  const spans = Array.isArray(meta.executionSpans)
    ? meta.executionSpans
    : Array.isArray(linkedRun?.swarmSummary?.executionSpans)
    ? linkedRun.swarmSummary.executionSpans
    : [];
  const evidenceSnaps = Array.isArray(meta.evidenceSnapshots) ? meta.evidenceSnapshots : [];

  // Outcome counts from linkedRun.caseLedger when available, otherwise from evidenceSnapshots
  let suggestedFix = 0;
  let alreadyClear = 0;
  let needsInfo = 0;
  let timedOut = 0;
  let holdForReview = 0;
  let totalCases = 0;
  const isTimedOutCaseLocal = (c) => {
    if (!c || typeof c !== 'object') return false;
    if (
      c.outcomeKind === 'TIMED_OUT_RETRY' ||
      c.finalDisposition === 'TIMED_OUT_RETRY' ||
      c.stopped_reason === 'TIMED_OUT_RETRY' ||
      c.timedOut === true ||
      c.timeoutRetry === true
    ) {
      return true;
    }
    const hay = `${c.verificationReason || ''} ${c.gateReason || ''} ${c.error || ''}`;
    return /\b(?:timed?\s*out|TIMED_OUT_RETRY|abort(?:ed)?|deadline exceeded)\b/i.test(hay);
  };
  if (Array.isArray(linkedRun?.caseLedger) && linkedRun.caseLedger.length > 0) {
    totalCases = linkedRun.caseLedger.length;
    for (const c of linkedRun.caseLedger) {
      const d = String(c?.finalDisposition || '').toUpperCase();
      if (isTimedOutCaseLocal(c)) timedOut += 1;
      else if (d.includes('DOCUMENTATION_REVIEW_CANDIDATE') || d.includes('DOC_DEFECT')) suggestedFix += 1;
      else if (d.includes('NO_CHANGE')) alreadyClear += 1;
      else if (d.includes('UNRESOLVED') || d.includes('INSUFFICIENT')) needsInfo += 1;
      else holdForReview += 1;
    }
  } else if (evidenceSnaps.length > 0) {
    totalCases = evidenceSnaps.length;
    for (const sn of evidenceSnaps) {
      if (sn?.kind === 'draft_held') holdForReview += 1;
      else if (sn?.kind === 'evidence_diff') suggestedFix += 1;
      else alreadyClear += 1;
    }
  }

  // Timeline summary from real executionSpans
  let minStart = Infinity;
  let maxEnd = -Infinity;
  let totalTokens = 0;
  let slowestMember = '';
  let slowestDurationMs = 0;
  const laneNames = new Set();
  for (const sp of spans) {
    if (!sp || typeof sp !== 'object') continue;
    const s = Number(sp.startedAtMs ?? sp.startMs ?? NaN);
    const e = Number(sp.endedAtMs ?? sp.endMs ?? NaN);
    const mName = String(sp.memberName || sp.member || sp.role || 'worker');
    laneNames.add(mName);
    totalTokens += Math.max(0, Number(sp.tokensUsed ?? sp.tokens ?? 0) || 0);
    if (Number.isFinite(s) && Number.isFinite(e) && e >= s) {
      if (s < minStart) minStart = s;
      if (e > maxEnd) maxEnd = e;
      const dur = e - s;
      if (dur > slowestDurationMs) {
        slowestDurationMs = dur;
        slowestMember = mName;
      }
    }
  }
  const totalWallMs = Number.isFinite(minStart) && Number.isFinite(maxEnd) && maxEnd >= minStart
    ? maxEnd - minStart
    : 0;

  // Pattern highlights
  const rawPatterns = Array.isArray(linkedRun?.patterns)
    ? linkedRun.patterns
    : Array.isArray(meta.patterns)
    ? meta.patterns
    : [];
  const patternHighlights = rawPatterns
    .slice(0, 5)
    .map(p => sanitizeVisibleDisplayText(String(p?.title || p?.label || p?.summary || p?.rootCauseKey || '')))
    .filter(Boolean);

  // Bottlenecks
  const bottlenecks = [];
  if (slowestMember && slowestDurationMs > 0) {
    bottlenecks.push(
      `Slowest step: @${slowestMember} (${(slowestDurationMs / 1000).toFixed(1)}s wall time).`
    );
  }
  const quotaMembers = members.filter(m => m && (m.paused_for_quota || m.stopped_reason === 'QUOTA_EXHAUSTED'));
  if (quotaMembers.length > 0) {
    bottlenecks.push(`Rate-limited: ${quotaMembers.map(m => `@${m.name}`).join(', ')}.`);
  }
  const stoppedMembers = members.filter(m => m && m.stopped_reason && m.stopped_reason !== 'QUOTA_EXHAUSTED' && m.phase !== 'KILLED');
  if (stoppedMembers.length > 0) {
    const sample = stoppedMembers.slice(0, 3).map(m => `@${m.name}`).join(', ');
    const extra = stoppedMembers.length - 3;
    bottlenecks.push(extra > 0 ? `Paused: ${sample} (+${extra} more paused).` : `Paused: ${sample}.`);
  }

  // Honest limitations
  const limitations = [];
  if (snapshot.read_only) {
    limitations.push('Read-only replay snapshot; live edits and new AI calls are disabled.');
  }
  if (meta.isCrossModel === false || linkedRun?.swarmSummary?.isCrossModel === false) {
    limitations.push('Double-check used the same AI model (add a second provider key for independent cross-model review).');
  }
  const skippedCount = Array.isArray(meta.skippedCases)
    ? meta.skippedCases.length
    : Array.isArray(linkedRun?.skippedCases)
    ? linkedRun.skippedCases.length
    : 0;
  if (skippedCount > 0) {
    limitations.push(`${skippedCount} case${skippedCount === 1 ? '' : 's'} skipped during intake or review.`);
  }
  if (totalCases > 0) {
    limitations.push(`Hardware device tests not run (0/${totalCases} tested on physical devices).`);
  }
  if (spans.length === 0) {
    limitations.push('No per-call timing spans were recorded for this run.');
  }

  // Evidence capture provenance counts
  let liveTabCaptures = 0;
  let cardPreviews = 0;
  for (const sn of evidenceSnaps) {
    if (sn?.captureProvenance === 'LIVE_TAB_CAPTURE' && typeof sn?.thumbnailDataUrl === 'string' && /^data:image\/(?:png|jpeg|webp);base64,/i.test(sn.thumbnailDataUrl)) {
      liveTabCaptures += 1;
    } else {
      cardPreviews += 1;
    }
  }

  const forkedFrom = meta.forkedFrom || (
    snapshot.anchor?.forked_from_seq
      ? {
          swarmId: String(snapshot.anchor.forked_from_swarm_id || ''),
          seq: Number(snapshot.anchor.forked_from_seq),
        }
      : null
  );

  const headline = totalCases > 0
    ? `${title}: ${totalCases} ${totalCases === 1 ? 'case' : 'cases'} tracked (${suggestedFix} suggested doc ${suggestedFix === 1 ? 'fix' : 'fixes'}, ${alreadyClear} already clear${needsInfo ? `, ${needsInfo} need device info` : ''}${timedOut ? `, ${timedOut} timed out` : ''}${holdForReview ? `, ${holdForReview} held for review` : ''}).`
    : `${title}: ${messages.length} board ${messages.length === 1 ? 'update' : 'updates'} across ${members.filter(m => m && m.phase !== 'KILLED').length} team ${members.filter(m => m && m.phase !== 'KILLED').length === 1 ? 'member' : 'members'}.`;

  return toPlainObjectTree(stripCredentialKeys({
    schema: VIEW_SCHEMA,
    swarm_id: swarmId,
    title,
    status,
    generated_at: formatLocalTimestamp(),
    read_only: Boolean(snapshot.read_only),
    forked_from: forkedFrom,
    headline: sanitizeVisibleDisplayText(headline),
    outcome_counts: {
      total_cases: totalCases,
      suggested_fix: suggestedFix,
      already_clear: alreadyClear,
      needs_info: needsInfo,
      timed_out: timedOut,
      hold_for_review: holdForReview,
    },
    pattern_highlights: patternHighlights,
    bottlenecks,
    limitations,
    timeline_summary: {
      span_count: spans.length,
      total_wall_ms: totalWallMs,
      totalTokens,
      slowest_member: slowestMember,
      slowest_duration_ms: slowestDurationMs,
      lane_count: laneNames.size,
    },
    evidence_captures: {
      live_tab_captures: liveTabCaptures,
      card_previews: cardPreviews,
    },
  }));
}

export function forkSwarmFromCheckpoint(
  snapshot,
  seq,
  {
    newSwarmId = null,
    title = null,
    newLinkedRunId = null,
    enforceBlindBarrier = true,
    targetMember = null,
  } = {}
) {
  if (!snapshot || typeof snapshot !== 'object') {
    return { ok: false, errorCode: 'INVALID_SNAPSHOT', error: 'Cannot fork an empty swarm snapshot.' };
  }
  const origSwarmId = String(snapshot.swarm_id || snapshot.anchor?.swarm_id || '').trim();
  const allMessages = [...(snapshot.messages || [])].filter(m => isPublicSwarmRecord(m)).sort((a, b) => a.seq - b.seq);
  const maxSeq = Math.max(Number(snapshot.head_seq) || 0, ...allMessages.map(m => Number(m.seq) || 0));
  const forkSeq = Number(seq);
  if (!Number.isSafeInteger(forkSeq) || forkSeq < 1 || (maxSeq > 0 && forkSeq > maxSeq)) {
    return {
      ok: false,
      errorCode: 'INVALID_CHECKPOINT_SEQ',
      error: `Checkpoint seq must be between 1 and ${maxSeq || 1}.`,
    };
  }

  const origMembers = Array.isArray(snapshot.members) ? snapshot.members : [];
  const origStatus = String(snapshot.anchor?.status || snapshot.status || '').toUpperCase();
  const isCompletedRun = origStatus === 'COMPLETED' || origStatus === 'CANCELLED' || Boolean(snapshot.read_only);

  // Ban forking blind verifiers during active Pass 1!
  if (enforceBlindBarrier && !isCompletedRun) {
    if (targetMember) {
      const targetObj = origMembers.find(m => m && m.name === targetMember) || { name: targetMember };
      if (isVerifierOrColdRole(targetObj)) {
        return {
          ok: false,
          errorCode: 'FORK_BANNED_ON_VERIFIER',
          error: 'Forking blind verifier state is prohibited while Pass 1 verification is active.',
        };
      }
    }
    const activePass1Verifier = origMembers.some(m => {
      if (!m || m.phase === 'KILLED') return false;
      if (!isVerifierOrColdRole(m)) return false;
      const doneInSlice = allMessages.some(
        msg => msg.seq <= forkSeq && msg.agent === m.name && /\bverifierDone\b|Pass-1\s+done|review\s+complete/i.test(String(msg.text || ''))
      );
      return !doneInSlice;
    });
    const checkpointMsg = allMessages.find(m => m.seq === forkSeq);
    const touchesVerifierChannel = Boolean(
      checkpointMsg && (checkpointMsg.channel === 'verify' || isVerifierOrColdRole({ name: checkpointMsg.agent }))
    );
    if (activePass1Verifier && (touchesVerifierChannel || origMembers.some(m => m && m.phase !== 'KILLED' && isVerifierOrColdRole(m)))) {
      return {
        ok: false,
        errorCode: 'FORK_BANNED_ON_VERIFIER',
        error: 'Cannot fork from checkpoint while blind verifier Pass 1 is still active.',
      };
    }
  }

  const forkedId = newSwarmId && SWARM_ID_RE.test(String(newSwarmId))
    ? String(newSwarmId)
    : `fork-${origSwarmId.slice(0, 12) || 'swarm'}-${forkSeq}-${generateSwarmId().slice(0, 8)}`;
  const forkedLinkedRunId = newLinkedRunId || `swarm-run-${forkedId}`;
  const forkedMessages = allMessages
    .filter(m => Number(m.seq) <= forkSeq)
    .map(m => ({
      ...toPlainObjectTree(stripCredentialKeys(m)),
      swarm_id: forkedId,
    }));
  const forkedHeadSeq = forkedMessages.length > 0
    ? Math.max(...forkedMessages.map(m => Number(m.seq) || 0))
    : forkSeq;
  const forkedAt = formatLocalTimestamp();
  const baseTitle = String(snapshot.title || origSwarmId || 'Swarm').replace(/\s*\(Fork(?: from)? #\d+\)\s*$/, '').trim();
  const forkedTitle = String(title || `${baseTitle} (Fork from #${forkSeq})`).slice(0, 120);

  const forkedLastPostByAgent = new Map();
  for (const fm of forkedMessages) {
    if (fm && fm.agent && fm.kind !== 'control') {
      const s = Number(fm.seq) || 0;
      const prev = forkedLastPostByAgent.get(fm.agent) || 0;
      if (s > prev) forkedLastPostByAgent.set(fm.agent, s);
    }
  }

  const forkedMembers = origMembers.map(m => {
    const cloned = toPlainObjectTree(stripCredentialKeys(m));
    const clampSeq = v => Math.min(forkedHeadSeq, Math.max(0, Number(v) || 0));
    const clampedByChannel = {};
    if (cloned.last_read_seq_by_channel && typeof cloned.last_read_seq_by_channel === 'object') {
      for (const [ch, val] of Object.entries(cloned.last_read_seq_by_channel)) {
        clampedByChannel[ch] = clampSeq(val);
      }
    }
    return {
      ...cloned,
      swarm_id: forkedId,
      workspace: `swarm://${forkedId}/${cloned.name}`,
      last_read_seq: clampSeq(cloned.last_read_seq),
      wait_since: clampSeq(cloned.wait_since),
      last_post_seq: forkedLastPostByAgent.get(cloned.name) || 0,
      last_read_seq_by_channel: clampedByChannel,
      paused_for_quota: false,
      stopped_reason: cloned.phase === 'KILLED' ? null : 'USER_PAUSED',
      wake_mode: 'mentions',
    };
  });

  const channelRegistry = reconstructChannelRegistry(forkedMessages, forkedMembers);
  const origMeta = snapshot.meta && typeof snapshot.meta === 'object' ? snapshot.meta : {};
  const forkedFrom = {
    swarmId: origSwarmId,
    seq: forkSeq,
    title: String(snapshot.title || origSwarmId),
    forkedAt,
  };
  const forkedAnchor = {
    version: snapshot.anchor?.version || 1,
    backend: snapshot.anchor?.backend || 'local',
    swarm_id: forkedId,
    status: 'PAUSED',
    linked_run_id: forkedLinkedRunId,
    forked_from_swarm_id: origSwarmId,
    forked_from_seq: forkSeq,
    created_at: forkedAt,
  };
  const origSpans = Array.isArray(origMeta.executionSpans) ? origMeta.executionSpans : [];
  const forkedPlan = snapshot.plan ? cloneSafe(snapshot.plan) : { goal: '', tasks: [], threads: [] };
  forkedPlan.swarm_id = forkedId;
  forkedPlan.title = forkedTitle;
  if (Array.isArray(forkedPlan.tasks)) {
    forkedPlan.tasks = forkedPlan.tasks.map(t => {
      if (!t || typeof t !== 'object') return t;
      const tSeq = Number(t.seq || t.resultSeq || 0);
      if (tSeq > forkSeq || (forkSeq < maxSeq && tSeq === 0)) {
        return { ...t, status: 'pending', seq: 0 };
      }
      return { ...t };
    });
  }

  const origEvidenceSnaps = Array.isArray(origMeta.evidenceSnapshots) ? origMeta.evidenceSnapshots : [];
  const forkedEvidenceSnaps = forkSeq < maxSeq
    ? origEvidenceSnaps.filter(sn => Number(sn?.seq || 0) > 0 && Number(sn.seq) <= forkSeq).map(sn => cloneSafe(sn))
    : origEvidenceSnaps.map(sn => cloneSafe(sn));

  const forkedSnapshot = {
    swarm_id: forkedId,
    title: forkedTitle,
    goal: snapshot.goal || forkedPlan.goal || '',
    status: 'paused',
    read_only: false,
    head_seq: forkedHeadSeq,
    revision: 1,
    linked_run_id: forkedLinkedRunId,
    linkedRunId: forkedLinkedRunId,
    anchor: forkedAnchor,
    created_at: forkedAt,
    updated_at: forkedAt,
    members: forkedMembers,
    messages: forkedMessages,
    plan: forkedPlan,
    meta: {
      ...toPlainObjectTree(stripCredentialKeys(origMeta)),
      channelRegistry,
      forkedFrom,
      pausedByUser: true,
      quotaPauseAnchors: {},
      parkBlockedCounts: {},
      lastNonMonitorSeq: forkedHeadSeq,
      userLastReadSeq: forkedHeadSeq,
      evidenceSnapshots: forkedEvidenceSnaps,
      executionSpans: origSpans.filter(sp => Number(sp?.seq || 0) <= forkSeq && Number(sp?.seq || 0) > 0).map(sp => cloneSafe(sp)),
    },
  };
  forkedSnapshot.meta.viewSummary = buildSwarmViewSummary(forkedSnapshot);

  return {
    ok: true,
    data: {
      swarmId: forkedId,
      forkedFrom,
      snapshot: forkedSnapshot,
    },
  };
}

export function exportSwarmBundle(snapshot) {
  if (!snapshot) {
    throw new Error('Cannot export empty swarm snapshot.');
  }
  const swarmId = snapshot.swarm_id || snapshot.anchor?.swarm_id;
  const createdAt = snapshot.created_at || snapshot.anchor?.created_at || formatLocalTimestamp();
  const updatedAt = snapshot.updated_at || createdAt;
  const linkedRunId = snapshot.linked_run_id || snapshot.linkedRunId || snapshot.anchor?.linked_run_id || null;

  // Canonical 4-key swarm.json (strictly version, backend, swarm_id, created_at)
  const swarmJsonObj = toPlainObjectTree(
    stripCredentialKeys({
      version: snapshot.anchor?.version || 1,
      backend: snapshot.anchor?.backend || 'local',
      swarm_id: swarmId,
      created_at: createdAt,
    })
  );

  const sortedMessages = [...(snapshot.messages || [])]
    .filter(msg => isPublicSwarmRecord(msg))
    .sort((a, b) => a.seq - b.seq);
  const boardLines = sortedMessages.map(msg => {
    const clean = toPlainObjectTree(stripCredentialKeys(msg));
    delete clean.swarm_id;
    delete clean.rawText;
    return JSON.stringify(clean);
  });
  const boardJsonl = boardLines.length > 0 ? `${boardLines.join('\n')}\n` : '';

  // Map-keyed members.json carrying linked_run_id and swarm metadata safely in top-level meta sidecar
  const membersMap = Object.create(null);
  for (const m of snapshot.members || []) {
    if (!m || !m.name) continue;
    const row = toPlainObjectTree(stripCredentialKeys(m));
    delete row.swarm_id;
    if (Array.isArray(row.transcript)) {
      row.transcript = filterExportableTurns(row.transcript);
    }
    const desiredState =
      row.phase === 'KILLED'
        ? 'killed'
        : row.stopped_reason
        ? 'stopped'
        : row.wake_mode === 'working'
        ? 'working'
        : 'waiting';
    membersMap[row.name] = {
      conversation_id: row.conversation_id || `conv-${swarmId}-${row.name}`,
      desired_state: desiredState,
      killed: row.phase === 'KILLED',
      isAutomatedCheck: isAutomatedCheckMember(row),
      ...row,
    };
  }
  const membersJsonObj = toPlainObjectTree(
    stripCredentialKeys({
      title: snapshot.title || '',
      members: membersMap,
      meta: {
        version: 2,
        swarm_id: swarmId,
        goal: snapshot.goal || '',
        status: snapshot.status || 'running',
        head_seq: snapshot.head_seq || 0,
        linked_run_id: linkedRunId,
        updated_at: updatedAt,
      },
    })
  );

  // Strictly 3-key canonical Overview v2 plan.json (goal, tasks, threads)
  const planJsonObj = toPlainObjectTree(
    stripCredentialKeys(exportCanonicalPlanOverview(snapshot))
  );

  // Canonical executive Narrator view.json (zebra-swarm-view-v1)
  const viewJsonObj = toPlainObjectTree(
    stripCredentialKeys(buildSwarmViewSummary(snapshot))
  );

  return {
    schema: BUNDLE_SCHEMA,
    files: {
      'swarm.json': JSON.stringify(swarmJsonObj, null, 2),
      'board.jsonl': boardJsonl,
      'members.json': JSON.stringify(membersJsonObj, null, 2),
      'plan.json': JSON.stringify(planJsonObj, null, 2),
      'view.json': JSON.stringify(viewJsonObj, null, 2),
    },
  };
}

function scrubDevTokensText(raw, devTokens, campusPresetToken) {
  let out = String(raw || '');
  out = out.replace(new RegExp(escapeRegex(campusPresetToken), 'gi'), 'local_lab_redacted');
  out = out.replace(/campus_alt_https/gi, 'local_lab_redacted');
  for (const tok of devTokens) {
    if (!tok) continue;
    out = out.replace(new RegExp(escapeRegex(tok), 'gi'), 'local_lab_redacted');
  }
  return out;
}

function validateStructuredTaskUrl(rawUrl, urlValidators) {
  if (!urlValidators) return { ok: true };
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') return { ok: true };
  if (typeof rawUrl !== 'string') return { ok: false, error: 'URL must be a string.' };
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: true };
  if (/[\u0000-\u0020]/.test(trimmed)) return { ok: false, error: 'URL contains unsafe control or whitespace chars.' };

  let baseWithoutFragment = trimmed;
  const hashIdx = trimmed.indexOf('#');
  if (hashIdx !== -1) {
    const frag = trimmed.slice(hashIdx + 1);
    if (!/^[A-Za-z0-9._:/-]*$/.test(frag)) {
      return { ok: false, error: 'URL contains unsafe fragment.' };
    }
    baseWithoutFragment = trimmed.slice(0, hashIdx);
  }

  if (typeof urlValidators.isAdHocSourceUrl === 'function') {
    try {
      if (urlValidators.isAdHocSourceUrl(trimmed) || urlValidators.isAdHocSourceUrl(baseWithoutFragment)) {
        return { ok: true };
      }
    } catch {
      // fall through to other validators
    }
  }
  if (typeof urlValidators.officialLocator === 'function') {
    try {
      urlValidators.officialLocator(baseWithoutFragment);
      return { ok: true };
    } catch {
      // fall through
    }
  }
  if (typeof urlValidators.normalizeForumUrl === 'function') {
    try {
      urlValidators.normalizeForumUrl(baseWithoutFragment);
      return { ok: true };
    } catch {
      // fall through
    }
  }
  return { ok: false, error: `Structured URL failed validation: ${baseWithoutFragment}` };
}

export function reconstructChannelRegistry(messages = [], members = []) {
  const registry = Object.create(null);
  if (Array.isArray(members)) {
    for (const m of members) {
      if (!m || typeof m.name !== 'string' || !m.name) continue;
      const initial = Array.isArray(m.initial_channels) ? m.initial_channels : [];
      for (const rawCh of initial) {
        const chName = String(rawCh || '');
        if (!chName || chName === 'main' || chName === '*') continue;
        if (!validateChannelName(chName).ok) continue;
        if (!registry[chName]) {
          registry[chName] = { name: chName, created_at: '', archived: false, members: [] };
        }
        if (!registry[chName].members.includes(m.name)) {
          registry[chName].members.push(m.name);
        }
      }
    }
  }
  const sorted = [...(Array.isArray(messages) ? messages : [])].sort((a, b) => a.seq - b.seq);
  for (const msg of sorted) {
    if (msg.kind !== 'control' || !msg.control) continue;
    const { op, member, next } = msg.control;
    const ch = msg.channel;
    if (op === 'create') {
      const m = /^Created channel #([a-z][a-z0-9-]{0,23})/i.exec(String(msg.text || ''));
      const chName = m ? m[1].toLowerCase() : ch && ch !== 'main' ? ch : '';
      if (chName && validateChannelName(chName).ok) {
        if (!registry[chName]) {
          registry[chName] = {
            name: chName,
            topic: typeof msg.control?.topic === 'string' ? msg.control.topic : '',
            creator: String(msg.agent || 'coordinator'),
            created_at: msg.time || '',
            archived: false,
            members: [],
          };
        } else if (typeof msg.control?.topic === 'string' && msg.control.topic) {
          registry[chName].topic = msg.control.topic;
        }
      }
    } else if (op === 'archive') {
      const m = /^Archived channel #([a-z][a-z0-9-]{0,23})/i.exec(String(msg.text || ''));
      const chName = m ? m[1].toLowerCase() : ch && ch !== 'main' ? ch : '';
      if (chName && registry[chName]) {
        registry[chName].archived = true;
      }
    } else if ((op === 'subscribe' || op === 'unsubscribe') && ch && ch !== 'main' && member) {
      if (!registry[ch] && validateChannelName(ch).ok) {
        registry[ch] = { name: ch, created_at: msg.time || '', archived: false, members: [] };
      }
      if (registry[ch]) {
        const set = new Set(registry[ch].members);
        if (Array.isArray(next) && (next.includes(ch) || next.includes('*'))) {
          set.add(member);
        } else {
          set.delete(member);
        }
        registry[ch].members = [...set];
      }
    }
  }
  return toPlainObjectTree(registry);
}

export async function importSwarmBundle(
  bundleInput,
  {
    store,
    sanitizeDevTokens = false,
    devTokenPatterns = null,
    urlValidators = null,
    isPermittedEndpoint = null,
    allowedPresets = null,
    readOnly = true,
  } = {}
) {
  if (!store) {
    return { ok: false, errorCode: 'STORE_REQUIRED', error: 'A Swarm store instance is required.' };
  }
  const files = bundleInput?.files || bundleInput;
  const required = ['swarm.json', 'board.jsonl', 'members.json', 'plan.json'];
  if (!isPlainObject(files)) {
    return { ok: false, errorCode: 'INVALID_BUNDLE', error: 'Bundle must provide 4 file strings.' };
  }
  let totalBytes = 0;
  for (const name of required) {
    if (typeof files[name] !== 'string') {
      return { ok: false, errorCode: 'MISSING_BUNDLE_FILE', error: `Missing bundle file "${name}".` };
    }
    totalBytes += utf8ByteLength(files[name]);
  }
  if (totalBytes > MAX_BUNDLE_BYTES) {
    return {
      ok: false,
      errorCode: 'BUNDLE_TOO_LARGE',
      error: `Bundle size (${totalBytes}B) exceeds ${MAX_BUNDLE_BYTES}B limit.`,
    };
  }

  const devTokens = Array.isArray(devTokenPatterns) ? devTokenPatterns : buildDefaultDevTokens();
  const campusPresetToken = buildCampusPresetToken();
  const getFileText = name =>
    sanitizeDevTokens ? scrubDevTokensText(files[name], devTokens, campusPresetToken) : files[name];

  let swarmObj;
  let membersObj;
  let planObj;
  let viewObj = null;
  try {
    swarmObj = JSON.parse(getFileText('swarm.json'));
    membersObj = JSON.parse(getFileText('members.json'));
    planObj = JSON.parse(getFileText('plan.json'));
    if (typeof files['view.json'] === 'string' && files['view.json'].trim()) {
      const parsedView = JSON.parse(getFileText('view.json'));
      if (isPlainObject(parsedView)) {
        viewObj = toPlainObjectTree(stripCredentialKeys(stripProtoKeys(parsedView)));
      }
    }
  } catch (err) {
    return {
      ok: false,
      errorCode: 'MALFORMED_BUNDLE_JSON',
      error: `Malformed JSON in bundle: ${err.message}`,
    };
  }

  if (!isPlainObject(swarmObj) || !isPlainObject(membersObj) || !isPlainObject(planObj)) {
    return {
      ok: false,
      errorCode: 'MALFORMED_BUNDLE_JSON',
      error: 'swarm.json, members.json, and plan.json must be JSON objects.',
    };
  }

  try {
    swarmObj = toPlainObjectTree(stripCredentialKeys(stripProtoKeys(swarmObj)));
    membersObj = toPlainObjectTree(stripCredentialKeys(stripProtoKeys(membersObj)));
    planObj = toPlainObjectTree(stripCredentialKeys(stripProtoKeys(planObj)));
  } catch (err) {
    return { ok: false, errorCode: 'UNSAFE_BUNDLE_OBJECT', error: err.message };
  }

  const swarmId = String(swarmObj.swarm_id || '').trim();
  if (!SWARM_ID_RE.test(swarmId)) {
    return { ok: false, errorCode: 'INVALID_SWARM_ID', error: 'Invalid or missing swarm_id.' };
  }

  const parsedBoard = parseBoardJsonl(getFileText('board.jsonl'));
  const rawMessages = parsedBoard.messages.map(m => toPlainObjectTree(stripCredentialKeys(m)));
  if (rawMessages.length > MAX_BUNDLE_MESSAGES) {
    return {
      ok: false,
      errorCode: 'TOO_MANY_MESSAGES',
      error: `Bundle messages (${rawMessages.length}) exceed ${MAX_BUNDLE_MESSAGES}.`,
    };
  }

  // Backward-compatible members reader: accept BOTH legacy array and canonical map-keyed members.json
  let rawMembersList = null;
  if (Array.isArray(membersObj.members)) {
    rawMembersList = membersObj.members;
  } else if (isPlainObject(membersObj.members)) {
    rawMembersList = Object.entries(membersObj.members).map(([key, val]) => {
      if (!isPlainObject(val)) return val;
      return {
        ...val,
        name: typeof val.name === 'string' && val.name ? val.name : key,
        phase: val.phase || (val.killed ? 'KILLED' : 'RUNNING'),
      };
    });
  }
  if (!rawMembersList) {
    return {
      ok: false,
      errorCode: 'INVALID_MEMBERS',
      error: 'members.json must contain a members array or map object.',
    };
  }
  if (rawMembersList.length > MAX_BUNDLE_MEMBERS) {
    return {
      ok: false,
      errorCode: 'TOO_MANY_MEMBERS',
      error: `Bundle members (${rawMembersList.length}) exceed ${MAX_BUNDLE_MEMBERS}.`,
    };
  }

  const presetAllowlist = allowedPresets
    ? new Set(Array.isArray(allowedPresets) ? allowedPresets : allowedPresets)
    : null;

  const validatedMembers = [];
  const memberRoleMap = new Map();
  let coordCount = 0;
  for (const m of rawMembersList) {
    if (!isPlainObject(m)) {
      return { ok: false, errorCode: 'INVALID_MEMBER', error: 'Each member entry must be an object.' };
    }
    const role = String(m.role || 'worker').toLowerCase();
    const isCoord = m.name === 'coordinator' && role === 'coordinator';
    if (isCoord) coordCount += 1;
    if (coordCount > 1) {
      return { ok: false, errorCode: 'DUPLICATE_COORDINATOR', error: 'Bundle may contain at most one coordinator.' };
    }
    const nv = validateWorkerName(String(m.name || ''), { allowCoordinator: isCoord });
    if (!nv.ok) {
      return { ok: false, errorCode: nv.errorCode, error: `Invalid member "${m.name}": ${nv.error}` };
    }
    if (memberRoleMap.has(nv.normalized)) {
      return { ok: false, errorCode: 'DUPLICATE_MEMBER', error: `Duplicate member "${nv.normalized}".` };
    }
    memberRoleMap.set(nv.normalized, role);

    const workspace = m.workspace ? String(m.workspace) : `swarm://${swarmId}/${nv.normalized}`;
    if (!WORKSPACE_URI_RE.test(workspace) || workspace.includes('..')) {
      return {
        ok: false,
        errorCode: 'INVALID_WORKSPACE',
        error: `Unsafe workspace URI "${workspace}".`,
      };
    }

    let providerPreset = m.provider_preset === undefined || m.provider_preset === null ? null : String(m.provider_preset);
    if (providerPreset !== null && providerPreset !== '' && presetAllowlist) {
      if (providerPreset !== 'local_lab_redacted' && !presetAllowlist.has(providerPreset)) {
        return {
          ok: false,
          errorCode: 'INVALID_PROVIDER_PRESET',
          error: `Disallowed provider_preset "${providerPreset}".`,
        };
      }
    }

    let baseUrl = m.base_url === undefined || m.base_url === null || m.base_url === '' ? null : String(m.base_url);
    if (sanitizeDevTokens && baseUrl && baseUrl.includes('local_lab_redacted')) {
      baseUrl = null;
    }
    if (baseUrl !== null && typeof isPermittedEndpoint === 'function' && !isPermittedEndpoint(baseUrl)) {
      return {
        ok: false,
        errorCode: 'INVALID_ENDPOINT_URL',
        error: `Disallowed base_url "${baseUrl}" for member "${nv.normalized}".`,
      };
    }

    validatedMembers.push({
      ...m,
      name: nv.normalized,
      role,
      workspace,
      provider_preset: providerPreset || null,
      base_url: baseUrl,
    });
  }

  const seenSeqs = new Set();
  const validatedMessages = [];
  let maxSeq = 0;
  for (const msg of rawMessages) {
    if (!Number.isSafeInteger(msg.seq) || msg.seq < 1) {
      return {
        ok: false,
        errorCode: 'INVALID_MESSAGE_SEQ',
        error: `Message seq must be a positive safe integer; got ${String(msg.seq)}.`,
      };
    }
    if (seenSeqs.has(msg.seq)) {
      return {
        ok: false,
        errorCode: 'DUPLICATE_MESSAGE_SEQ',
        error: `Duplicate message seq ${msg.seq} in board.jsonl.`,
      };
    }
    seenSeqs.add(msg.seq);
    if (msg.seq > maxSeq) maxSeq = msg.seq;

    const kind = msg.kind ? String(msg.kind) : '';
    const text = typeof msg.text === 'string' ? msg.text : '';
    const maxBytes = kind === 'brief' ? MAX_BRIEF_BYTES : MAX_POST_BYTES;
    if (utf8ByteLength(text) > maxBytes) {
      return {
        ok: false,
        errorCode: 'MESSAGE_TOO_LARGE',
        error: `Message #${msg.seq} exceeds ${maxBytes}B limit.`,
      };
    }

    if (kind === 'control') {
      const ctrl = msg.control;
      if (!isPlainObject(ctrl) || !VALID_CONTROL_OPS.has(ctrl.op)) {
        return {
          ok: false,
          errorCode: 'INVALID_CONTROL_MESSAGE',
          error: `Message #${msg.seq} has invalid control payload.`,
        };
      }
      if (ctrl.op === 'subscribe' || ctrl.op === 'unsubscribe') {
        const targetRole = memberRoleMap.get(ctrl.member) || 'worker';
        const isPriv = targetRole === 'coordinator' || targetRole === 'monitor';
        const nextArr = Array.isArray(ctrl.next) ? ctrl.next.map(String) : [];
        if (!isPriv && nextArr.includes('*')) {
          return {
            ok: false,
            errorCode: 'INVALID_CONTROL_WILDCARD',
            error: `Non-coordinator member "${ctrl.member}" cannot hold "*" channel.`,
          };
        }
        if (!nextArr.includes('*') && !nextArr.includes('main')) {
          return {
            ok: false,
            errorCode: 'CANNOT_REMOVE_MAIN',
            error: `Control message #${msg.seq} attempts to remove "main" channel.`,
          };
        }
      }
    }

    validatedMessages.push({
      ...msg,
      kind,
      text,
      channel: msg.channel ? String(msg.channel) : 'main',
      request_id:
        typeof msg.request_id === 'string' && msg.request_id.trim()
          ? msg.request_id.trim()
          : `import-${swarmId}-${msg.seq}`,
    });
  }
  validatedMessages.sort((a, b) => a.seq - b.seq);

  // Backward-compatible plan.json reader: accept BOTH legacy v0.63 array and canonical 3-key v2 map!
  // Live IDB always stores tasks as an array so swarm-wake.mjs hasRunningOwnedTask stays intact.
  let tasks = [];
  if (Array.isArray(planObj.tasks)) {
    tasks = planObj.tasks;
    if (tasks.length > MAX_BUNDLE_TASKS) {
      return {
        ok: false,
        errorCode: 'TOO_MANY_TASKS',
        error: `Bundle tasks (${tasks.length}) exceed ${MAX_BUNDLE_TASKS}.`,
      };
    }
    for (const task of tasks) {
      if (!isPlainObject(task)) {
        return { ok: false, errorCode: 'INVALID_TASK', error: 'Each plan task must be an object.' };
      }
      for (const urlKey of ['targetUrl', 'sourceUrl']) {
        if (task[urlKey] !== undefined && task[urlKey] !== null && task[urlKey] !== '') {
          if (sanitizeDevTokens && String(task[urlKey]).includes('local_lab_redacted')) {
            task[urlKey] = '';
            continue;
          }
          const uv = validateStructuredTaskUrl(task[urlKey], urlValidators);
          if (!uv.ok) {
            return {
              ok: false,
              errorCode: 'INVALID_BUNDLE_URL',
              error: uv.error,
            };
          }
        }
      }
    }
  } else if (isPlainObject(planObj.tasks)) {
    const entries = Object.entries(planObj.tasks);
    if (entries.length > MAX_BUNDLE_TASKS) {
      return {
        ok: false,
        errorCode: 'TOO_MANY_TASKS',
        error: `Bundle tasks (${entries.length}) exceed ${MAX_BUNDLE_TASKS}.`,
      };
    }
    const overview = normalizePlanOverview(planObj, {
      members: validatedMembers,
      title: swarmObj.title || membersObj.title || '',
      goal: swarmObj.goal || membersObj.meta?.goal || '',
    });
    tasks = overview.taskRows;
  }

  const repaired = repairMembersFromBriefs(
    { version: membersObj.version || membersObj.meta?.version || 1, swarm_id: swarmId, members: validatedMembers },
    validatedMessages,
    { swarmId }
  );

  const existing = await store.getSnapshot(swarmId);
  if (existing) {
    return {
      ok: false,
      errorCode: 'SWARM_ID_COLLISION',
      error: `Swarm "${swarmId}" already exists locally; delete before re-importing.`,
    };
  }

  const ts = formatLocalTimestamp();
  const planOverview = normalizePlanOverview(planObj, {
    members: repaired.roster.members,
    title: swarmObj.title || membersObj.title || '',
    goal: swarmObj.goal || membersObj.meta?.goal || '',
  });
  const resolvedTitle = String(
    swarmObj.title || membersObj.title || planOverview.goal.title || swarmId
  ).slice(0, 120);
  const resolvedGoal = String(
    swarmObj.goal || membersObj.meta?.goal || planOverview.goal.line || ''
  );
  const resolvedStatus = swarmObj.status || membersObj.meta?.status || 'completed';
  const resolvedLinkedRunId =
    swarmObj.linked_run_id || membersObj.meta?.linked_run_id || null;
  const resolvedUpdatedAt =
    swarmObj.updated_at || membersObj.meta?.updated_at || swarmObj.created_at || ts;

  const swarmRow = {
    version: swarmObj.version || 1,
    backend: swarmObj.backend || 'local',
    swarm_id: swarmId,
    title: resolvedTitle,
    goal: resolvedGoal,
    status: resolvedStatus,
    head_seq: maxSeq,
    linked_run_id: resolvedLinkedRunId,
    read_only: Boolean(readOnly),
    created_at: swarmObj.created_at || ts,
    updated_at: resolvedUpdatedAt,
  };
  const channelRegistry = reconstructChannelRegistry(validatedMessages, repaired.roster.members);
  const metaRows = [
    { swarm_id: swarmId, key: 'channelRegistry', value: channelRegistry },
    { swarm_id: swarmId, key: 'quotaPauseAnchors', value: {} },
    { swarm_id: swarmId, key: 'parkBlockedCounts', value: {} },
    { swarm_id: swarmId, key: 'lastNonMonitorSeq', value: maxSeq },
  ];
  if (Array.isArray(membersObj.meta?.evidenceSnapshots)) {
    metaRows.push({
      swarm_id: swarmId,
      key: 'evidenceSnapshots',
      value: membersObj.meta.evidenceSnapshots,
    });
  }
  if (viewObj && viewObj.schema === VIEW_SCHEMA) {
    metaRows.push({
      swarm_id: swarmId,
      key: 'viewSummary',
      value: viewObj,
    });
  }
  if (membersObj.meta?.forkedFrom && isPlainObject(membersObj.meta.forkedFrom)) {
    metaRows.push({
      swarm_id: swarmId,
      key: 'forkedFrom',
      value: toPlainObjectTree(stripCredentialKeys(membersObj.meta.forkedFrom)),
    });
  }

  const writeRes = await store.importSwarmDirect({
    swarmRow,
    messages: validatedMessages,
    members: repaired.roster.members.map(m => projectRosterMember(m, validatedMessages)),
    plan: {
      ...planObj,
      version: planObj.version || 2,
      swarm_id: swarmId,
      title: resolvedTitle,
      goal: resolvedGoal,
      tasks,
      threads: Array.isArray(planObj.threads) ? planObj.threads : planOverview.threads,
    },
    metaRows,
  });
  if (!writeRes?.ok) {
    return writeRes;
  }

  return {
    ok: true,
    data: {
      swarmId,
      skippedCorruptLines: parsedBoard.skippedCorruptLines,
      repairedMembers: repaired.repairedMembers,
    },
  };
}
