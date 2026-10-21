/** Module 05's UI-local validation and request lifecycle. No DOM or network. */
export const CONTEXT_FIELDS = Object.freeze(['device_model', 'android_version', 'build_version', 'scan_engine', 'datawedge_version', 'feature']);
export const LIMITS = Object.freeze({question: 2000, context: 160, turns: 20, importBytes: 16384, responseBytes: 262144});
const CASE_KEYS = ['case_id', 'kind', 'question', 'source_url', 'source_observed_at', 'question_version_context', 'verification_status', 'partition', 'missing_facts'];
const UNKNOWN = new Set(['', 'unknown', 'n/a', 'not known', '?']);
const STATUSES = new Set(['ANSWERED', 'NEEDS_CLARIFICATION', 'INSUFFICIENT_EVIDENCE', 'ERROR']);
export class ValidationError extends Error { constructor(message) { super(message); this.name = 'ValidationError'; } }
const fail = message => { throw new ValidationError(message); };
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} must be an object.`);
  return value;
}
function keys(value, allowed, label) {
  object(value, label);
  if (Object.keys(value).length !== allowed.length || allowed.some(k => !own(value, k))) fail(`${label} must contain exactly the documented fields; answer or scoring fields are not accepted.`);
}
function text(value, label, max = 2000, blank = false) {
  if (typeof value !== 'string' || value.length > max || (!blank && !value.trim())) fail(`${label} must be ${blank ? 'a string' : 'nonblank text'} of at most ${max} characters.`);
  return value;
}
function list(value, label, maxItems = 20, maxLength = 2000) {
  if (!Array.isArray(value) || value.length > maxItems) fail(`${label} must be an array of at most ${maxItems} items.`);
  return value.map(x => text(x, label, maxLength));
}
function member(value, values, label) { if (!values.includes(value)) fail(`${label} has an unsupported value.`); return value; }
const clone = value => structuredClone(value);
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}

export function normalizeContext(input = {}) {
  object(input, 'Known context');
  if (Object.keys(input).some(k => !CONTEXT_FIELDS.includes(k))) fail('Only the six documented context fields are accepted.');
  return Object.fromEntries(CONTEXT_FIELDS.map(key => {
    const value = input[key];
    if (value === undefined || value === null) return [key, null];
    const normalized = text(value, 'Context value', LIMITS.context, true).trim();
    return [key, UNKNOWN.has(normalized.toLowerCase()) ? null : normalized];
  }));
}

export function validateTimestamp(value, label = 'Observed date') {
  text(value, label, 40);
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!m) fail(`${label} must be a full RFC 3339 timestamp with a timezone.`);
  const [y, mo, d, h, mi, sec] = m.slice(1, 7).map(Number);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > days[mo - 1] || h > 23 || mi > 59 || sec > 59 ||
      (m[7] !== 'Z' && (+m[7].slice(1, 3) > 23 || +m[7].slice(4) > 59)) || !Number.isFinite(Date.parse(value))) fail(`${label} contains an invalid calendar date or time.`);
  return value;
}

/** Null means show inert text, never silently repair a potentially unsafe URL. */
export function safeCitationURL(value, origin) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\u0000-\u001f\u007f\\]/u.test(value) || !/^https?:\/\//i.test(value)) return null;
  try {
    const u = new URL(value);
    if (u.username || u.password) return null;
    if (u.protocol === 'https:' || (u.protocol === 'http:' && u.origin === new URL(origin).origin)) return u.href;
  } catch { /* An invalid origin/URL is inert. */ }
  return null;
}
function publicSourceURL(value) {
  const safe = safeCitationURL(value, 'https://ui.invalid');
  if (!safe || new URL(safe).protocol !== 'https:') fail('Case source must be an absolute HTTPS URL without credentials.');
  const host = new URL(safe).hostname.toLowerCase().replace(/\.$/, '');
  // Reject local names and all IP literals. DNS/reachability are not verified here.
  if (!host.includes('.') || /(^|\.)(localhost|local|internal|test|invalid)$/.test(host) || host.startsWith('[') || /^\d+(?:\.\d+){3}$/.test(host)) fail('Case source must use a public hostname, not a local name or IP literal.');
  return value;
}

export function validateEndpoint(endpoint, origin) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048 || !/^\/(?!\/)/.test(endpoint) || /[\s\u0000-\u001f\u007f\\?#]/u.test(endpoint)) fail('Enter a same-origin path such as /api/answer, without a query or fragment.');
  let base;
  try { base = new URL(origin); } catch { fail('Serve this UI from a local HTTP server before connecting an adapter.'); }
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) fail('The UI must be served over HTTP or HTTPS.');
  const resolved = new URL(endpoint, base.origin);
  if (resolved.origin !== base.origin) fail('The endpoint must have the same origin as this page.');
  return resolved.href;
}

export function validateCase(record) {
  keys(record, CASE_KEYS, 'Question-only case');
  const kind = member(record.kind, ['forum_real', 'official_faq_dev', 'synthetic_fixture'], 'Case kind');
  const result = {
    case_id: text(record.case_id, 'Case ID', 160), kind,
    question: text(record.question, 'Question', LIMITS.question),
    source_url: record.source_url === null ? null : publicSourceURL(record.source_url),
    source_observed_at: record.source_observed_at === null ? null : validateTimestamp(record.source_observed_at, 'Source observed date'),
    question_version_context: normalizeContext(record.question_version_context),
    verification_status: member(record.verification_status, ['VERIFIED', 'PENDING', 'BLOCKED'], 'Supplied verification status'),
    partition: member(record.partition, ['development', 'pilot_holdout'], 'Partition'),
    missing_facts: list(record.missing_facts, 'Supplied missing facts', 20, 160)
  };
  if (kind !== 'synthetic_fixture' && (!result.source_url || !result.source_observed_at)) fail('A non-synthetic case requires a source URL and an observed timestamp.');
  return result;
}
export function parseCaseFile(jsonText) {
  if (typeof jsonText !== 'string' || new TextEncoder().encode(jsonText).byteLength > LIMITS.importBytes) fail('Case file exceeds 16 KiB.');
  let value;
  try { value = JSON.parse(jsonText); } catch { fail('Case file must contain valid JSON.'); }
  return validateCase(value);
}
let sequence = 0;
export const makeId = () => `ui-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${++sequence}`}`;
export function makeSyntheticCase(question, context, caseId = makeId()) {
  return validateCase({case_id: caseId, kind: 'synthetic_fixture', question, source_url: null, source_observed_at: null,
    question_version_context: context, verification_status: 'PENDING', partition: 'development', missing_facts: []});
}
export function validateRequest(request) {
  keys(request, ['contract_version', 'case', 'turns'], 'UI request');
  if (request.contract_version !== '1.0') fail('Unsupported contract version.');
  const caseRecord = validateCase(request.case);
  if (!Array.isArray(request.turns) || request.turns.length >= LIMITS.turns) fail('A conversation supports one original question and up to 19 supplements.');
  const ids = new Set();
  const turns = request.turns.map(turn => {
    keys(turn, ['turn_id', 'text', 'question_version_context'], 'Supplement');
    const id = text(turn.turn_id, 'Turn ID', 160);
    if (ids.has(id)) fail('Duplicate turn ID.'); ids.add(id);
    return {turn_id: id, text: text(turn.text, 'Follow-up', LIMITS.question), question_version_context: normalizeContext(turn.question_version_context)};
  });
  if (turns.length && JSON.stringify(turns.at(-1).question_version_context) !== JSON.stringify(caseRecord.question_version_context)) fail('The current case context must match the latest supplement snapshot.');
  return {contract_version: '1.0', case: caseRecord, turns};
}

export function validateResponse(envelope, caseId) {
  object(envelope, 'Adapter response');
  const a = object(envelope.answer, 'Answer');
  const required = ['case_id', 'status', 'answer', 'clarifying_questions', 'citations', 'uncertainty', 'model_run_id'];
  if (required.some(k => !own(a, k))) fail('Answer is missing a required contract field.');
  if (text(a.case_id, 'Answer case ID', 160) !== caseId) fail('Response belongs to a different case.');
  if (!STATUSES.has(a.status)) fail('Unsupported answer status.');
  const answer = a.answer === null ? null : text(a.answer, 'Answer text', 16000, true);
  if (a.status === 'ANSWERED' && !answer?.trim()) fail('An answered response must include nonblank answer text.');
  const clarifying = list(a.clarifying_questions, 'Clarification questions');
  if (a.status === 'NEEDS_CLARIFICATION' && !clarifying.length) fail('A clarification response must include a nonblank question.');
  if (!Array.isArray(a.citations) || a.citations.length > 25) fail('Citations must be an array of at most 25 items.');
  const citations = a.citations.map(c => { object(c, 'Citation'); return {claim: text(c.claim, 'Citation claim'), evidence_id: text(c.evidence_id, 'Citation evidence ID', 160)}; });
  if (!Array.isArray(envelope.evidence) || envelope.evidence.length > 25) fail('Evidence must be an array of at most 25 items.');
  const seen = new Set();
  const evidence = envelope.evidence.map(e => {
    object(e, 'Evidence');
    const eid = text(e.evidence_id, 'Evidence ID', 160);
    if (seen.has(eid)) fail('Duplicate evidence ID.'); seen.add(eid);
    if (text(e.case_id, 'Evidence case ID', 160) !== caseId) fail('Evidence belongs to a different case.');
    if (!own(e, 'content_sha256') || (e.content_sha256 !== null && (typeof e.content_sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(e.content_sha256)))) fail('Evidence hash must be null or a SHA-256 hex digest.');
    return {evidence_id: eid, case_id: caseId, url: text(e.url, 'Source URL', 2048),
      document_version: text(e.document_version, 'Document version', 160), observed_at: validateTimestamp(e.observed_at), content_sha256: e.content_sha256,
      supported_claims: list(e.supported_claims, 'Supplied supported claims'), applicability: text(e.applicability, 'Applicability'), uncertainty: list(e.uncertainty, 'Evidence uncertainty')};
  });
  return {answer: {case_id: caseId, status: a.status, answer, clarifying_questions: clarifying, citations,
    uncertainty: list(a.uncertainty, 'Answer uncertainty'), model_run_id: a.model_run_id === null ? null : text(a.model_run_id, 'Supplied run ID', 160)}, evidence};
}

/** A generation guard is required even when an adapter ignores AbortSignal. */
export class Conversation {
  #record = null; #turns = []; #generation = 0; #controller = null; #pending = false; #notify;
  constructor(onChange = () => {}) { this.#notify = onChange; }
  get caseRecord() { return this.#record ? clone(this.#record) : null; }
  get history() { return this.#turns.map(t => this.#public(t)); }
  get pending() { return this.#pending; }
  #public(t) { const {adapter, ...view} = t; return clone(view); }
  #emit(t) { this.#notify({type: 'turn', turn: this.#public(t), count: this.#turns.length, pending: this.#pending}); }
  reset() {
    ++this.#generation; this.#controller?.abort(); this.#controller = null;
    this.#pending = false; this.#record = null; this.#turns = [];
    this.#notify({type: 'reset', caseRecord: null, count: 0, pending: false});
  }
  loadCase(record) {
    const valid = freeze(validateCase(record)); // Atomic: validation precedes reset.
    this.reset(); this.#record = valid;
    this.#notify({type: 'case', caseRecord: clone(valid), count: 0, pending: false});
  }
  submit(textValue, context, {adapter, modeLabel}) {
    if (this.#pending) fail('Wait for the current response or cancel it first.');
    if (this.#turns.length >= LIMITS.turns) fail('This conversation has reached 20 turns. Start a new conversation to continue.');
    text(textValue, this.#turns.length ? 'Follow-up' : 'Question', LIMITS.question);
    if (!adapter || typeof adapter.answer !== 'function') fail('An adapter has not been configured.');
    const normalized = normalizeContext(context);
    const initial = this.#turns.length === 0;
    const base = this.#record ?? makeSyntheticCase(textValue, normalized);
    if (initial && textValue !== base.question) fail('The loaded question is read-only. Start a new conversation to change it.');
    const id = makeId();
    const supplements = this.#turns.slice(1).map(t => ({turn_id: t.id, text: t.text, question_version_context: clone(t.context)}));
    if (!initial) supplements.push({turn_id: id, text: textValue, question_version_context: normalized});
    const request = freeze(validateRequest({contract_version: '1.0', case: {...base, question_version_context: normalized}, turns: supplements}));
    this.#record = freeze(clone(base));
    const turn = {id, text: textValue, context: freeze(clone(normalized)), request, modeLabel: text(modeLabel, 'Mode label', 160),
      state: 'pending', response: null, error: null, adapter};
    this.#turns.push(turn);
    return this.#run(turn);
  }
  async #run(turn) {
    const generation = ++this.#generation;
    this.#controller = new AbortController(); const signal = this.#controller.signal;
    this.#pending = true; turn.state = 'pending'; turn.error = null; turn.response = null; this.#emit(turn);
    try {
      const raw = await turn.adapter.answer(clone(turn.request), {signal});
      if (generation !== this.#generation) return;
      const response = validateResponse(raw, turn.request.case.case_id);
      turn.response = freeze(response); turn.state = response.answer.status;
    } catch (error) {
      if (generation !== this.#generation) return;
      turn.state = 'ERROR'; turn.error = error instanceof Error ? error.message : 'The adapter failed to return a valid response.';
    } finally {
      if (generation === this.#generation) { this.#pending = false; this.#controller = null; this.#emit(turn); }
    }
  }
  cancel() {
    if (!this.#pending) return false;
    ++this.#generation; this.#controller?.abort(); this.#controller = null; this.#pending = false;
    const turn = this.#turns.at(-1); turn.state = 'cancelled'; turn.response = null;
    turn.error = 'Request cancelled. A service may still finish an already-sent request.'; this.#emit(turn); return true;
  }
  retry() {
    if (this.#pending) fail('Wait for the current response or cancel it first.');
    const turn = this.#turns.at(-1);
    if (!turn || !['ERROR', 'cancelled'].includes(turn.state)) fail('Only the latest failed or cancelled request can be retried.');
    return this.#run(turn);
  }
}
