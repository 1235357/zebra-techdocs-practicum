import { LIMITS, validateEndpoint, validateRequest, validateResponse } from './core.mjs';

const FIXTURE_DATE = '2026-10-18T00:00:00Z';
const FIXTURE_SCENARIOS = new Set(['guided', 'insufficient', 'error']);
const VERSION_QUESTION = 'Which DataWedge version is installed? Add it in Known context, then send a follow-up.';

function cancelledError() {
  return new DOMException('Request cancelled.', 'AbortError');
}

function assertNotAborted(signal) {
  if (signal?.aborted) throw cancelledError();
}

function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', onAbort);
    const onAbort = () => {
      cleanup();
      reject(cancelledError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(promise).then(value => {
      cleanup();
      resolve(value);
    }, error => {
      cleanup();
      reject(error);
    });
    if (signal.aborted) onAbort();
  });
}

function waitForFixture(delayMs, signal) {
  assertNotAborted(signal);
  return new Promise((resolve, reject) => {
    const finish = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(cancelledError());
    };
    const timer = setTimeout(finish, delayMs);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function fixtureURL(value) {
  if (typeof value !== 'string' || /[\u0000-\u0020\u007f\\]/u.test(value)) {
    throw new TypeError('A valid absolute fixture source URL is required.');
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError('A valid absolute fixture source URL is required.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new TypeError('The fixture source URL must use HTTP(S) without credentials.');
  }
  return url.href;
}

/** The controller supplies its absolute same-origin fixtures/source.html URL. */
export function createFixtureAdapter({ scenario = 'guided', sourceURL, delayMs = 250 } = {}) {
  if (!FIXTURE_SCENARIOS.has(scenario)) throw new TypeError('Unknown fixture scenario.');
  if (!Number.isFinite(delayMs) || delayMs < 0 || delayMs > 30_000) {
    throw new TypeError('Fixture delay must be between 0 and 30000 milliseconds.');
  }
  const url = fixtureURL(sourceURL);
  return Object.freeze({
    async answer(request, { signal } = {}) {
      assertNotAborted(signal);
      const snapshot = validateRequest(request);
      await waitForFixture(delayMs, signal);
      assertNotAborted(signal);
      const caseId = snapshot.case.case_id;
      const answer = {
        case_id: caseId,
        status: 'NEEDS_CLARIFICATION',
        answer: null,
        clarifying_questions: [],
        citations: [],
        uncertainty: ['Local synthetic fixture: no model, retrieval or device was run.'],
        model_run_id: null,
      };
      const evidence = [];

      if (scenario === 'insufficient') {
        answer.status = 'INSUFFICIENT_EVIDENCE';
        answer.answer = 'This local fixture simulates insufficient evidence; no product answer is available.';
      } else if (scenario === 'error') {
        answer.status = 'ERROR';
        answer.answer = 'Simulated adapter failure from a local synthetic fixture.';
      } else if (snapshot.case.question_version_context.datawedge_version === null) {
        answer.clarifying_questions = [VERSION_QUESTION];
      } else {
        answer.status = 'ANSWERED';
        answer.answer = `This synthetic response displays the context submitted for this turn. DataWedge version: ${snapshot.case.question_version_context.datawedge_version}. No diagnosis or device compatibility has been established.`;
        answer.citations = [{
          claim: 'The local demo exposes synthetic context and evidence metadata for UI inspection.',
          evidence_id: 'fixture-ui-behavior',
        }];
        evidence.push({
          evidence_id: 'fixture-ui-behavior',
          case_id: caseId,
          url,
          document_version: 'fixture-v1',
          observed_at: FIXTURE_DATE,
          content_sha256: null,
          supported_claims: ['The local source page describes this synthetic UI fixture.'],
          applicability: 'Conversation UI checks only; this is not product guidance.',
          uncertainty: ['No Zebra product behavior or official evidence is represented.'],
        });
      }
      return validateResponse({ answer, evidence }, caseId);
    },
  });
}

function isJSONContentType(value) {
  const mediaType = (value ?? '').split(';', 1)[0].trim().toLowerCase();
  return mediaType === 'application/json' || /^application\/[a-z0-9!#$&^_.+-]+\+json$/u.test(mediaType);
}

async function cancelBody(response) {
  try {
    await response.body?.cancel();
  } catch {
    // Cancellation is best effort; the original transport error remains useful.
  }
}

async function readBoundedJSON(response, signal) {
  const declaredLength = response.headers.get('content-length');
  if (declaredLength !== null && (!/^\d+$/u.test(declaredLength) || Number(declaredLength) > LIMITS.responseBytes)) {
    await cancelBody(response);
    throw new Error('Response exceeds the size limit or has an invalid Content-Length.');
  }
  if (!isJSONContentType(response.headers.get('content-type'))) {
    await cancelBody(response);
    throw new Error('Response must have a JSON Content-Type.');
  }
  if (!response.body) throw new Error('The service returned an empty response.');
  if (typeof response.body.getReader !== 'function') {
    await cancelBody(response);
    throw new Error('A bounded response body stream is unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      assertNotAborted(signal);
      const { done, value } = await reader.read();
      assertNotAborted(signal);
      if (done) break;
      bytes += value.byteLength;
      if (bytes > LIMITS.responseBytes) throw new Error('Response exceeds the 256 KiB size limit.');
      try {
        text += decoder.decode(value, { stream: true });
      } catch {
        throw new Error('The service returned invalid UTF-8 JSON.');
      }
    }
    try {
      text += decoder.decode();
    } catch {
      throw new Error('The service returned invalid UTF-8 JSON.');
    }
  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      // Preserve the original error when an aborted stream cannot be cancelled.
    }
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (!text.trim()) throw new Error('The service returned an empty response.');
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('The service returned invalid JSON.');
  }
}

/** This transport envelope is UI-local; the server must independently validate it. */
export function createHttpAdapter({ endpoint, origin, fetchImpl = globalThis.fetch, timeoutMs = 30_000 } = {}) {
  const url = validateEndpoint(endpoint, origin);
  if (typeof fetchImpl !== 'function') throw new TypeError('Fetch is unavailable.');
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 30_000) {
    throw new TypeError('HTTP timeout must be between 1 and 30000 milliseconds.');
  }
  return Object.freeze({
    async answer(request, { signal } = {}) {
      assertNotAborted(signal);
      const snapshot = validateRequest(request);
      const controller = new AbortController();
      let timedOut = false;
      const onAbort = () => controller.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      try {
        assertNotAborted(signal);
        const operation = (async () => {
          const response = await fetchImpl(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(snapshot),
            credentials: 'omit',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            redirect: 'error',
            signal: controller.signal,
          });
          if (controller.signal.aborted) {
            await cancelBody(response);
            throw cancelledError();
          }
          if (!response.ok) {
            await cancelBody(response);
            throw new Error(`Request failed (HTTP ${response.status}).`);
          }
          const envelope = await readBoundedJSON(response, controller.signal);
          assertNotAborted(controller.signal);
          return validateResponse(envelope, snapshot.case.case_id);
        })();
        // Native fetch honours AbortSignal. The outer race also preserves the
        // UI deadline when an injected transport does not honour that signal.
        return await abortable(operation, controller.signal);
      } catch (error) {
        if (timedOut) throw new Error('The request timed out. Check the service and retry explicitly.');
        if (signal?.aborted || controller.signal.aborted) throw cancelledError();
        throw error;
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', onAbort);
      }
    },
  });
}
