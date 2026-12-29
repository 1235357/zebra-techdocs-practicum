// Declarative lifecycle hook registry and runtime ledger for TechDocs Research Harness Studio.
// Zero network calls, zero DOM/innerHTML assumptions — safe in SW, browser, and Node tests.

export const HOOK_CATALOG_VERSION = '1.2.1';

export const HOOK_CATEGORIES = Object.freeze({
  safety: { id: 'safety', label: 'Safety Guard', colorToken: 'orange' },
  quality: { id: 'quality', label: 'Ralph-Loop Gate', colorToken: 'ikb' },
  telemetry: { id: 'telemetry', label: 'Studio Telemetry', colorToken: 'yellow' },
});

export const HOOK_DEFINITIONS = Object.freeze([
  Object.freeze({
    id: 'pre-run-scope',
    name: 'Scope & Public Consent Guard',
    phase: 'Pre-Run',
    category: 'safety',
    locked: true,
    defaultEnabled: true,
    colorToken: 'orange',
    skillRef: 'PLANNER',
    ruleSummary: 'Requires explicit public-source authorization and non-empty research scope before any worker launches.',
  }),
  Object.freeze({
    id: 'pre-fetch-origin',
    name: 'Origin Allowlist & Permission Gate',
    phase: 'Pre-Tool',
    category: 'safety',
    locked: true,
    defaultEnabled: true,
    colorToken: 'orange',
    skillRef: 'COLLECTOR',
    ruleSummary: 'Permits HTTP fetches strictly against verified public Zebra domains with active MV3 host permissions.',
  }),
  Object.freeze({
    id: 'post-fetch-scrub',
    name: 'PII & Credential Redaction Scrub',
    phase: 'Post-Tool',
    category: 'safety',
    locked: true,
    defaultEnabled: true,
    colorToken: 'orange',
    skillRef: 'TECHDOCS_SCOUT',
    ruleSummary: 'Sanitizes captured forum and documentation excerpts to strip emails, API keys, tokens, and session strings.',
  }),
  Object.freeze({
    id: 'post-retrieve-coverage',
    name: 'Coverage & Negative Control Check',
    phase: 'Stage 3-4',
    category: 'quality',
    locked: false,
    defaultEnabled: true,
    colorToken: 'ikb',
    skillRef: 'RETRIEVER',
    ruleSummary: 'Verifies multi-theme coverage and ensures confirmed-working official docs remain separated as negative controls.',
  }),
  Object.freeze({
    id: 'pre-analyst-quote',
    name: 'Verbatim Span Grounding Preflight',
    phase: 'Stage 5',
    category: 'quality',
    locked: false,
    defaultEnabled: true,
    colorToken: 'lime',
    skillRef: 'ANALYST',
    ruleSummary: 'Checks that each case pairs a verbatim forum symptom quote with a cited TechDocs page before LLM synthesis.',
  }),
  Object.freeze({
    id: 'post-critic-integrity',
    name: 'Claim Critic & Goldfish Blind Audit',
    phase: 'Stage 6-8',
    category: 'quality',
    locked: false,
    defaultEnabled: true,
    colorToken: 'ikb',
    skillRef: 'CLAIM_CRITIC',
    ruleSummary: 'Audits cross-case pattern claims and revision diffs against cold-reader evidence with zero extrapolated versions.',
  }),
  Object.freeze({
    id: 'gate-ralph-loop',
    name: 'Ralph-Loop Convergence Gate',
    phase: 'Stage 9',
    category: 'quality',
    locked: false,
    defaultEnabled: true,
    colorToken: 'ikb',
    skillRef: 'QUALITY_GATE',
    ruleSummary: 'Evaluates gate completeness and triggers bounded autonomous follow-up iterations until threshold or cap.',
  }),
  Object.freeze({
    id: 'stop-finalize-pack',
    name: 'Deliverable Completeness Lock',
    phase: 'Stop',
    category: 'telemetry',
    locked: false,
    defaultEnabled: true,
    colorToken: 'yellow',
    skillRef: 'WRITER',
    ruleSummary: 'Confirms Outcome 1 Pattern Matrix, Outcome 2 Revision Diffs, and Case Ledger are ready for inline preview/export.',
  }),
  Object.freeze({
    id: 'telemetry-stage-pulse',
    name: 'Live Studio Stage Pulse',
    phase: 'Observe',
    category: 'telemetry',
    locked: false,
    defaultEnabled: true,
    colorToken: 'yellow',
    skillRef: 'PLANNER',
    ruleSummary: 'Logs stage transitions, iteration counts, and model call telemetry to the workspace hook ledger.',
  }),
]);

export const DEFAULT_HOOK_CONFIG = Object.freeze(
  Object.fromEntries(HOOK_DEFINITIONS.map((h) => [h.id, h.defaultEnabled !== false])),
);

const HOOK_MAP = new Map(HOOK_DEFINITIONS.map((h) => [h.id, h]));

export function getHookDefinition(hookId) {
  return HOOK_MAP.get(String(hookId || '')) || null;
}

export function normalizeHookConfig(rawConfig = {}) {
  const src = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const normalized = {};
  for (const def of HOOK_DEFINITIONS) {
    normalized[def.id] = def.locked ? true : (src[def.id] !== undefined ? Boolean(src[def.id]) : def.defaultEnabled);
  }
  return normalized;
}

const PII_TOKEN_RE = /(?:bearer\s+[a-z0-9._-]{12,}|AIza[0-9A-Za-z_-]{20,}|sk-[a-zA-Z0-9_-]{16,}|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi;
const ALLOWED_ADHOC_PRODUCTS = new Set([
  'datawedge',
  'stagenow',
  'enterprise-browser',
  'emdk-for-android',
  'emdk-for-xamarin',
  'ehs',
  'custom-docs',
]);

export function scrubSensitiveText(text) {
  const str = String(text ?? '');
  let redactions = 0;
  const cleaned = str.replace(PII_TOKEN_RE, () => {
    redactions += 1;
    return '[REDACTED]';
  });
  return { cleaned, redactions };
}

function evaluateHookOutcome(def, context) {
  if (context.status === 'pass' || context.status === 'warn' || context.status === 'block' || context.status === 'loop') {
    return {
      status: context.status,
      summary: String(context.summary || `${def.name}: ${context.status}`),
    };
  }

  switch (def.id) {
    case 'pre-run-scope': {
      if ('consent' in context && !context.consent) {
        return { status: 'block', summary: 'Blocked: public-source authorization is required.' };
      }
      if ('goal' in context && !String(context.goal || '').trim()) {
        return { status: 'block', summary: 'Blocked: research goal cannot be empty.' };
      }
      if ('adHocQuestions' in context && context.adHocQuestions !== undefined && context.adHocQuestions !== null) {
        if (!Array.isArray(context.adHocQuestions)) {
          return { status: 'block', summary: 'Blocked: adHocQuestions must be an array.' };
        }
        if (context.adHocQuestions.length > 25) {
          return { status: 'block', summary: 'Blocked: ad-hoc triage supports at most 25 questions per run.' };
        }
        const invalid = context.adHocQuestions.find(
          (q) =>
            !q ||
            typeof q !== 'object' ||
            !String(q.question || '').trim() ||
            !ALLOWED_ADHOC_PRODUCTS.has(String(q.product || '').trim().toLowerCase())
        );
        if (invalid) {
          return {
            status: 'block',
            summary: 'Blocked: ad-hoc question must specify a supported EMC product and non-empty question text.',
          };
        }
        if (context.adHocQuestions.length > 0 && !context.summary) {
          return {
            status: 'pass',
            summary: `Scope and public consent verified (${context.adHocQuestions.length} ad-hoc L1 question(s)).`,
          };
        }
      }
      return { status: 'pass', summary: String(context.summary || 'Scope and public consent verified.') };
    }
    case 'pre-fetch-origin': {
      if (context.allowedOriginCheck === false) {
        return { status: 'block', summary: String(context.summary || `Blocked disallowed origin: ${context.url || 'unknown'}`) };
      }
      return { status: 'pass', summary: String(context.summary || `Allowed public origin fetch${context.url ? `: ${context.url}` : '.'}`) };
    }
    case 'post-fetch-scrub': {
      const count = Number(context.scrubbedCount || 0);
      const sourceLabel = context.sourceKind === 'ad-hoc' ? 'ad-hoc question(s)' : 'captured text';
      if (count > 0) {
        return { status: 'warn', summary: String(context.summary || `Scrubbed ${count} sensitive pattern(s) from ${sourceLabel}.`) };
      }
      return { status: 'pass', summary: String(context.summary || `Zero PII/secret tokens detected in ${sourceLabel}.`) };
    }
    case 'gate-ralph-loop': {
      const score = Number(context.score);
      const threshold = Number(context.threshold ?? 75);
      if (Number.isFinite(score) && score < threshold) {
        return {
          status: context.willRetry ? 'loop' : 'warn',
          summary: String(
            context.summary ||
            (context.willRetry
              ? `Gate score ${score}/${threshold} below threshold — queuing Ralph-Loop retry.`
              : `Gate score ${score}/${threshold} below threshold at iteration cap.`),
          ),
        };
      }
      return {
        status: 'pass',
        summary: String(context.summary || (Number.isFinite(score) ? `Gate passed (${score}/100).` : 'Ralph-Loop gate passed.')),
      };
    }
    default: {
      if (context.ok === false) {
        return { status: 'warn', summary: String(context.summary || `${def.name} reported a warning.`) };
      }
      return { status: 'pass', summary: String(context.summary || `${def.name} verified.`) };
    }
  }
}

export function hydrateHookState(saved = null) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const config = normalizeHookConfig(s.hookConfig || s.config || {});
  const ledger = Array.isArray(s.hookLedger || s.ledger) ? [...(s.hookLedger || s.ledger)] : [];
  return { config, ledger };
}

export function createHookRunner({ config = {}, initialLedger = [], onEntry = null, maxEntries = 240 } = {}) {
  let activeConfig = normalizeHookConfig(config);
  const ledger = Array.isArray(initialLedger) ? initialLedger.slice(-maxEntries).map((e) => ({ ...e })) : [];
  let seq = ledger.reduce((m, e) => Math.max(m, Number(e.seq || 0)), 0);

  function computeStats() {
    const counts = { total: ledger.length, pass: 0, warn: 0, block: 0, loop: 0, bypassed: 0, byHook: {} };
    for (const def of HOOK_DEFINITIONS) {
      counts.byHook[def.id] = { total: 0, pass: 0, warn: 0, block: 0, loop: 0, bypassed: 0, lastStatus: 'idle', lastSummary: '' };
    }
    for (const entry of ledger) {
      const st = entry.status || 'pass';
      if (st in counts) counts[st] += 1;
      if (!counts.byHook[entry.hookId]) {
        counts.byHook[entry.hookId] = { total: 0, pass: 0, warn: 0, block: 0, loop: 0, bypassed: 0, lastStatus: 'idle', lastSummary: '' };
      }
      const b = counts.byHook[entry.hookId];
      b.total += 1;
      if (st in b) b[st] += 1;
      b.lastStatus = st;
      b.lastSummary = entry.summary || '';
    }
    return counts;
  }

  function getConfig() {
    return { ...activeConfig };
  }

  function setHookEnabled(hookId, enabled) {
    const def = getHookDefinition(hookId);
    if (!def) return { ok: false, reason: 'unknown_hook', config: getConfig() };
    if (def.locked && !enabled) {
      return { ok: false, locked: true, reason: 'locked_safety_hook', config: getConfig() };
    }
    activeConfig = { ...activeConfig, [def.id]: def.locked ? true : Boolean(enabled) };
    return { ok: true, locked: def.locked, config: getConfig() };
  }

  function fire(hookId, context = {}) {
    const def = getHookDefinition(hookId);
    if (!def) {
      return { ok: true, status: 'skipped', entry: null };
    }

    const enabled = def.locked ? true : activeConfig[def.id] !== false;
    let status = 'bypassed';
    let summary = context.summary || `Bypassed (${def.name} disabled by user toggle).`;

    if (enabled) {
      const outcome = evaluateHookOutcome(def, context);
      status = outcome.status;
      summary = outcome.summary;
    }

    seq += 1;
    const entry = {
      seq,
      ts: new Date().toISOString(),
      hookId: def.id,
      name: def.name,
      phase: def.phase,
      category: def.category,
      locked: def.locked,
      status,
      iteration: context.iteration ?? null,
      stage: context.stage || null,
      summary,
      detail: context.detail ? String(context.detail) : null,
    };

    ledger.push(entry);
    if (ledger.length > maxEntries) {
      ledger.splice(0, ledger.length - maxEntries);
    }

    const stats = computeStats();
    if (typeof onEntry === 'function') {
      try {
        onEntry(entry, stats);
      } catch {
        // telemetry listener must never break pipeline
      }
    }

    return { ok: status !== 'block', status, entry, stats };
  }

  function getLedger() {
    return ledger.map((e) => ({ ...e }));
  }

  function serialize() {
    return {
      hookConfig: getConfig(),
      hookLedger: getLedger(),
      hookStats: computeStats(),
    };
  }

  return {
    fire,
    getConfig,
    setHookEnabled,
    getLedger,
    getStats: computeStats,
    serialize,
  };
}
