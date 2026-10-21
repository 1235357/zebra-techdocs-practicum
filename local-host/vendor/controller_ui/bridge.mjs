/** Pure first-turn Module04 -> Module05 boundary. No fetch, model or scoring. */
import { createHash, randomUUID } from 'node:crypto';
import { LIMITS, normalizeContext, validateCase, validateRequest, validateResponse } from '../ui/core.mjs';

const fail = message => { throw new Error(message); };
const canonical = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
const equal = (a, b) => canonical(a) === canonical(b);
const publicError = (code, attempt_id) => Object.assign(new Error(code), {code, attempt_id});
const cancelled = attempt_id => Object.assign(new DOMException('CANCELLED', 'AbortError'), {attempt_id});
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function parseJSON(text, code) {
  if (typeof text !== 'string') fail(code);
  try { return JSON.parse(text); } catch { fail(code); }
}

/** Observe storage rejection even after timeout/cancellation. Neither confirms
 * that the write stopped; the caller must inspect attempt_id before retrying.
 */
async function retainCompleted(persist, record, signal, timeoutMs) {
  const {attempt_id} = record;
  let timer, onAbort;
  try {
    // Register cancellation before invoking even a synchronously acting hook.
    const interrupted = new Promise((_, reject) => {
      onAbort = () => reject(cancelled(attempt_id));
      signal?.addEventListener('abort', onAbort, {once: true});
      timer = setTimeout(() => reject(publicError('RETENTION_UNCONFIRMED', attempt_id)), timeoutMs);
    });
    const storage = Promise.resolve().then(() => persist(record)).catch(() => {
      throw publicError('RETENTION_UNCONFIRMED', attempt_id);
    });
    await Promise.race([storage, interrupted]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** pinnedCase must come from the caller's separately verified frozen case set.
 * This boundary checks equality, not the trustworthiness of the caller or model.
 * Return BOTH fields. Persist provenance before exposing response to the UI.
 */
export function validateBoundFirstTurn(request, pinnedCase) {
  const input = validateRequest(request);
  const pinned = validateCase(pinnedCase);
  if (input.turns.length) fail('SUPPLEMENTS_NOT_SUPPORTED: do not silently drop conversation turns');
  if (!equal(input.case, pinned)) fail('PINNED_CASE_MISMATCH');
  return {input, pinned};
}

export function convertFirstTurn(request, pinnedCase, envelopeText) {
  const {input, pinned} = validateBoundFirstTurn(request, pinnedCase);
  if (typeof envelopeText !== 'string' || Buffer.byteLength(envelopeText) > 2 * 1024 * 1024) fail('ENVELOPE_SIZE');
  const envelope = parseJSON(envelopeText, 'ENVELOPE_JSON');
  if (!object(envelope) || envelope.schema_version !== 1 || !['fixture', 'official'].includes(envelope.mode)) fail('ENVELOPE_SCHEMA');
  if (!envelope.execution || !envelope.run || !Array.isArray(envelope.citation_details) || !Array.isArray(envelope.retrieval?.hits)) fail('MISSING_PROVENANCE');
  if (envelope.answer?.case_id !== pinned.case_id || envelope.run.case_id !== pinned.case_id) fail('CASE_BINDING');
  if (envelope.run.settings?.partition !== pinned.partition || envelope.run.settings?.case_kind !== pinned.kind) fail('PARTITION_BINDING');
  if ((envelope.mode === 'fixture') !== (pinned.kind === 'synthetic_fixture')) fail('FIXTURE_BINDING');
  const {answer, execution, run} = envelope;
  if (envelope.mode === 'fixture') {
    if (answer.model_run_id !== null || execution.invoked !== false || run.status !== 'NOT_RUN' ||
        (answer.status === 'ANSWERED' && (execution.fixture_invoked !== true || execution.fixture_check !== 'PASS'))) fail('EXECUTION_BINDING');
  } else if (answer.status === 'ANSWERED' &&
      (execution.status !== 'PASS' || execution.invoked !== true || execution.fixture_invoked !== false ||
       run.status !== 'PASS' || typeof answer.model_run_id !== 'string' || !answer.model_run_id.trim() ||
       answer.model_run_id !== run.run_id)) fail('EXECUTION_BINDING');
  if (answer.model_run_id !== null && answer.model_run_id !== run.run_id) fail('RUN_BINDING');
  const captured = parseJSON(run.input, 'INPUT_JSON');
  let modelInput = captured;
  if (Array.isArray(captured)) {
    if (captured.length !== 2 || captured[0]?.role !== 'system' || captured[1]?.role !== 'user') fail('INPUT_SCHEMA');
    modelInput = parseJSON(captured[1].content, 'INPUT_JSON');
    if (!object(modelInput)) fail('INPUT_SCHEMA');
    if (!equal(modelInput.evidence, envelope.retrieval.hits)) fail('INPUT_EVIDENCE_BINDING');
  } else {
    if (!object(modelInput) || execution.invoked !== false || execution.fixture_invoked !== false ||
        run.status !== 'NOT_RUN' || answer.status === 'ANSWERED' || answer.model_run_id !== null ||
        !Array.isArray(answer.citations) || answer.citations.length !== 0) fail('INPUT_SCHEMA');
    if (Object.hasOwn(modelInput, 'evidence') && !equal(modelInput.evidence, envelope.retrieval.hits)) fail('INPUT_EVIDENCE_BINDING');
  }
  if (modelInput.question !== pinned.question || !equal(normalizeContext(modelInput.context), pinned.question_version_context) ||
      !equal(normalizeContext(envelope.retrieval.context), pinned.question_version_context)) fail('INPUT_BINDING');
  const citations = envelope.answer.citations;
  if (!Array.isArray(citations) || citations.length !== envelope.citation_details.length || citations.length > 25) fail('CITATION_COUNT');
  const hits = new Map();
  for (const hit of envelope.retrieval.hits) {
    if (hits.has(hit.evidence_id)) fail('DUPLICATE_HIT');
    hits.set(hit.evidence_id, hit);
  }
  const evidence = new Map();
  citations.forEach((citation, i) => {
    const detail = envelope.citation_details[i];
    const hit = hits.get(citation.evidence_id);
    if (!hit || detail.evidence_id !== citation.evidence_id || detail.claim !== citation.claim) fail('CITATION_BINDING');
    for (const key of ['url', 'document_version', 'content_sha256']) if (detail[key] !== hit[key]) fail('CITATION_METADATA');
    if (typeof hit.text !== 'string' || typeof detail.quote !== 'string' || !detail.quote.trim() || !hit.text.includes(detail.quote)) fail('QUOTE_BINDING');
    if (createHash('sha256').update(hit.text).digest('hex') !== hit.content_sha256) fail('PASSAGE_HASH');
    if (!hit.applicability || Array.isArray(hit.applicability) || typeof hit.applicability !== 'object' ||
        !Array.isArray(hit.requires_context) || typeof hit.general_guidance !== 'boolean' || typeof hit.scope !== 'string') fail('APPLICABILITY_SCHEMA');
    if (!evidence.has(hit.evidence_id)) evidence.set(hit.evidence_id, {
      evidence_id: hit.evidence_id, case_id: pinned.case_id, url: hit.url,
      document_version: hit.document_version, observed_at: hit.observed_at, content_sha256: hit.content_sha256,
      supported_claims: [], applicability: canonical({applicability: hit.applicability, requires_context: hit.requires_context,
        general_guidance: hit.general_guidance, scope: hit.scope}), uncertainty: hit.uncertainty,
    });
    evidence.get(hit.evidence_id).supported_claims.push(citation.claim);
  });
  const response = validateResponse({answer: envelope.answer, evidence: [...evidence.values()]}, pinned.case_id);
  if (Buffer.byteLength(JSON.stringify(response)) > LIMITS.responseBytes) fail('UI_RESPONSE_SIZE');
  return {response, provenance: {
    input, envelope_text: envelopeText, envelope_sha256: createHash('sha256').update(envelopeText).digest('hex'),
    claim_semantics: 'supported_claims are presented answer statements, NOT independently reviewed source support',
    validation: 'STRUCTURAL_ONLY', actual_provider_execution: 'NOT_VERIFIED', independent_accuracy: 'NOT_RUN',
  }};
}

/** Authorized host supplies execution and verified retention. No fallback fixture.
 * Cancellation suppresses UI delivery; it cannot prove an external call stopped.
 * execute must return exact JSON text. persist must reject on failed retention.
 * Only retention is bounded here. Use createGuardedFirstTurnAdapter to also
 * bound asynchronous execution. Synchronous host hooks cannot be preempted.
 */
export function createFirstTurnAdapter({pinnedCase, execute, persist, retentionTimeoutMs = 5000}) {
  if (typeof execute !== 'function' || typeof persist !== 'function') fail('HOST_HOOKS_REQUIRED');
  if (!Number.isInteger(retentionTimeoutMs) || retentionTimeoutMs < 1 || retentionTimeoutMs > 10000) fail('INVALID_DEADLINE');
  const frozenCase = structuredClone(pinnedCase);
  return Object.freeze({async answer(request, {signal} = {}) {
    const {input} = validateBoundFirstTurn(request, frozenCase);
    if (signal?.aborted) throw new DOMException('Cancelled before execution', 'AbortError');
    const attempt_id = randomUUID();
    const raw = await execute(structuredClone(input), {signal, attempt_id});
    if (typeof raw !== 'string' || Buffer.byteLength(raw) > 2 * 1024 * 1024) throw publicError('ENVELOPE_SIZE', attempt_id);
    // Retain bounded raw output before parsing, including invalid JSON and late completion.
    await retainCompleted(persist, {attempt_id, input: structuredClone(input), envelope_text: raw,
      envelope_sha256: createHash('sha256').update(raw).digest('hex'),
      cancelled_at_retention_start: Boolean(signal?.aborted), validation: 'NOT_RUN',
      actual_provider_execution: 'NOT_VERIFIED', independent_accuracy: 'NOT_RUN'}, signal, retentionTimeoutMs);
    if (signal?.aborted) throw cancelled(attempt_id);
    try { return convertFirstTurn(input, frozenCase, raw).response; }
    catch (error) { error.attempt_id = attempt_id; throw error; }
  }});
}
