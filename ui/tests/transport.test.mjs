import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import http from 'node:http';
import { createFixtureAdapter, createHttpAdapter } from '../adapters.mjs';
import { LIMITS } from '../core.mjs';

// These tests use a real loopback HTTP server with synthetic payloads. They do
// not run a browser, retrieve product evidence, call a model, or test a device.
const realFetch = globalThis.fetch;
const received = [];
const arrivals = new Map();
let server;
let origin;

function context(version = null) {
  return {
    device_model: null,
    android_version: null,
    build_version: null,
    scan_engine: null,
    datawedge_version: version,
    feature: null,
  };
}

function request(version = null) {
  return {
    contract_version: '1.0',
    case: {
      case_id: 'synthetic-transport-001',
      kind: 'synthetic_fixture',
      question: 'How does this synthetic conversation fixture behave?',
      source_url: null,
      source_observed_at: null,
      question_version_context: context(version),
      verification_status: 'PENDING',
      partition: 'development',
      missing_facts: [],
    },
    turns: [],
  };
}

function response(caseId = 'synthetic-transport-001') {
  return {
    answer: {
      case_id: caseId,
      status: 'ANSWERED',
      answer: 'Synthetic transport response; no product diagnosis is made.',
      clarifying_questions: [],
      citations: [],
      uncertainty: ['This is a local HTTP test, not a model run.'],
      model_run_id: null,
    },
    evidence: [],
  };
}

function waitForArrival(path) {
  return new Promise(resolve => arrivals.set(path, resolve));
}

before(async () => {
  server = http.createServer(async (req, res) => {
    res.on('error', () => {});
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const entry = {
        path: req.url,
        method: req.method,
        headers: { ...req.headers },
        body: Buffer.concat(chunks).toString('utf8'),
      };
      received.push(entry);
      arrivals.get(req.url)?.(entry);
      arrivals.delete(req.url);
      if (req.url === '/stall' || req.url === '/cancel') return;
      if (req.url === '/redirect') {
        res.writeHead(302, { Location: '/redirect-target' });
        res.end();
        return;
      }
      if (req.url === '/http-error') {
        res.writeHead(503, { 'Content-Type': 'text/html' });
        res.end('<script>private error details must never become a UI answer</script>');
        return;
      }
      if (req.url !== '/missing-type') res.setHeader('Content-Type', 'application/json');
      if (req.url === '/slow-body') {
        res.writeHead(200);
        res.write('{"answer":');
        return;
      }
      if (req.url === '/empty') {
        res.end('   ');
      } else if (req.url === '/malformed') {
        res.end('{not valid JSON; do not show this body}');
      } else if (req.url === '/html') {
        res.setHeader('Content-Type', 'text/html');
        res.end('<h1>not a response envelope</h1>');
      } else if (req.url === '/declared-large') {
        res.setHeader('Content-Length', String(LIMITS.responseBytes + 1));
        res.end(JSON.stringify(response()));
      } else if (req.url === '/chunked-large') {
        // write() avoids an automatic Content-Length header; the adapter must
        // bound the bytes that actually arrive rather than trust the header.
        res.write(' '.repeat(LIMITS.responseBytes + 1));
        res.end(JSON.stringify(response()));
      } else if (req.url === '/unicode-large') {
        const text = `"${'é'.repeat(LIMITS.responseBytes / 2)}"`;
        assert.ok(text.length < LIMITS.responseBytes);
        res.write(text);
        res.end();
      } else if (req.url === '/exact-limit') {
        const body = JSON.stringify(response());
        res.write(body);
        res.end(' '.repeat(LIMITS.responseBytes - Buffer.byteLength(body)));
      } else if (req.url === '/bad-utf8') {
        res.end(Buffer.from([0x22, 0xc3, 0x28, 0x22]));
      } else if (req.url === '/problem-json') {
        res.setHeader('Content-Type', 'application/problem+json; charset=utf-8');
        res.end(JSON.stringify(response()));
      } else if (req.url === '/wrong-case') {
        res.end(JSON.stringify(response('a-different-case')));
      } else {
        res.end(JSON.stringify(response()));
      }
    } catch {
      // An aborted client can close while the request body is being read.
      res.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

function httpAdapter(path, options = {}) {
  return createHttpAdapter({ endpoint: path, origin, ...options });
}

test('guided fixture clarifies unknown version, then returns explicitly synthetic evidence', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('The local fixture must not fetch.'); };
  try {
    const adapter = createFixtureAdapter({ sourceURL: `${origin}/fixtures/source.html`, delayMs: 0 });
    const clarification = await adapter.answer(request('  UNKNOWN  '));
    assert.equal(clarification.answer.status, 'NEEDS_CLARIFICATION');
    assert.equal(clarification.answer.answer, null);
    assert.deepEqual(clarification.answer.clarifying_questions, [
      'Which DataWedge version is installed? Add it in Known context, then send a follow-up.',
    ]);
    const answered = await adapter.answer(request('  15.0  '));
    assert.equal(answered.answer.status, 'ANSWERED');
    assert.match(answered.answer.answer, /synthetic/u);
    assert.match(answered.answer.answer, /No diagnosis or device compatibility/u);
    assert.equal(answered.answer.model_run_id, null);
    assert.equal(answered.evidence[0].observed_at, '2026-10-18T00:00:00Z');
    assert.equal(answered.evidence[0].document_version, 'fixture-v1');
    assert.equal(answered.evidence[0].content_sha256, null);
    assert.equal(answered.evidence[0].url, `${origin}/fixtures/source.html`);
    assert.equal(answered.answer.citations[0].evidence_id, answered.evidence[0].evidence_id);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fixture failure and insufficient-evidence scenarios remain distinct for an imported case', async () => {
  const imported = request('15.0');
  imported.case.kind = 'forum_real';
  imported.case.source_url = 'https://developer.zebra.com/example-synthetic-test-location';
  imported.case.source_observed_at = '2026-10-18T00:00:00Z';
  for (const [scenario, status] of [['insufficient', 'INSUFFICIENT_EVIDENCE'], ['error', 'ERROR']]) {
    const result = await createFixtureAdapter({ scenario, sourceURL: `${origin}/fixtures/source.html`, delayMs: 0 }).answer(imported);
    assert.equal(result.answer.case_id, imported.case.case_id);
    assert.equal(result.answer.status, status);
    assert.equal(result.answer.model_run_id, null);
    assert.deepEqual(result.evidence, []);
    assert.match(result.answer.answer, /[Ff]ixture/u);
  }
});

test('fixture cancellation rejects instead of producing a replacement answer', async () => {
  const controller = new AbortController();
  const adapter = createFixtureAdapter({ sourceURL: `${origin}/fixtures/source.html`, delayMs: 1_000 });
  const pending = adapter.answer(request('15.0'), { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(adapter.answer(request(), { signal: controller.signal }), { name: 'AbortError' });
});

test('HTTP construction makes no request; explicit send posts the exact envelope with privacy options', async () => {
  const calls = [];
  const adapter = httpAdapter('/good', {
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return realFetch(url, options);
    },
  });
  assert.equal(calls.length, 0);
  const input = request('15.0');
  const result = await adapter.answer(input);
  assert.equal(result.answer.status, 'ANSWERED');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${origin}/good`);
  const options = calls[0].options;
  assert.equal(options.method, 'POST');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.redirect, 'error');
  assert.deepEqual(JSON.parse(options.body), input);
  const actual = received.findLast(item => item.path === '/good');
  assert.equal(actual.method, 'POST');
  assert.equal(actual.headers['content-type'], 'application/json');
  assert.equal(actual.headers.cookie, undefined);
  assert.equal(actual.headers.authorization, undefined);
  assert.equal(actual.headers.referer, undefined);
  assert.deepEqual(JSON.parse(actual.body), input);
});

test('unsafe endpoints, invalid input and a pre-aborted signal never call fetch', async () => {
  let calls = 0;
  const fetchImpl = () => { calls += 1; throw new Error('Unexpected fetch.'); };
  for (const endpoint of ['https://example.com/api', '//example.com/api', '/api?key=x', '/api#part', '/api\\answer', '/api answer']) {
    assert.throws(() => createHttpAdapter({ endpoint, origin, fetchImpl }));
  }
  const adapter = httpAdapter('/good', { fetchImpl });
  const invalid = request();
  invalid.case.question = '  ';
  await assert.rejects(adapter.answer(invalid));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(adapter.answer(request(), { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls, 0);
});

test('HTTP non-2xx rejects once without returning server body or falling back to a fixture', async () => {
  const beforeCount = received.filter(item => item.path === '/http-error').length;
  await assert.rejects(httpAdapter('/http-error').answer(request()), error => {
    assert.match(error.message, /HTTP 503/u);
    assert.doesNotMatch(error.message, /private error|script/u);
    return true;
  });
  assert.equal(received.filter(item => item.path === '/http-error').length - beforeCount, 1);
});

test('redirect rejection prevents a request reaching its destination', async () => {
  const beforeCount = received.filter(item => item.path === '/redirect-target').length;
  await assert.rejects(httpAdapter('/redirect').answer(request()));
  assert.equal(received.filter(item => item.path === '/redirect-target').length, beforeCount);
});

test('empty, malformed and non-JSON responses fail with local summaries', async () => {
  for (const [path, message] of [
    ['/empty', /empty response/u],
    ['/malformed', /invalid JSON/u],
    ['/html', /JSON Content-Type/u],
    ['/missing-type', /JSON Content-Type/u],
    ['/bad-utf8', /invalid UTF-8 JSON/u],
  ]) {
    await assert.rejects(httpAdapter(path).answer(request()), message);
  }
});

test('JSON structured media types are accepted and case mismatches are rejected', async () => {
  assert.equal((await httpAdapter('/problem-json').answer(request())).answer.status, 'ANSWERED');
  await assert.rejects(httpAdapter('/wrong-case').answer(request()), /case/iu);
});

test('response byte cap applies to declared, chunked and multibyte bodies', async () => {
  for (const path of ['/declared-large', '/chunked-large', '/unicode-large']) {
    await assert.rejects(httpAdapter(path).answer(request()), /size limit/u);
  }
  const result = await httpAdapter('/exact-limit').answer(request());
  assert.equal(result.answer.status, 'ANSWERED');
});

test('an explicit abort cancels a real pending HTTP request', async () => {
  const controller = new AbortController();
  const arrived = waitForArrival('/cancel');
  const pending = httpAdapter('/cancel').answer(request(), { signal: controller.signal });
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  await arrived;
  controller.abort();
  await rejected;
});

test('timeout covers both waiting for headers and a stalled response body', async () => {
  for (const path of ['/stall', '/slow-body']) {
    await assert.rejects(httpAdapter(path, { timeoutMs: 100 }).answer(request()), /timed out/u);
  }
});

test('an injected transport that ignores abort still cannot keep the UI request pending', async () => {
  let suppliedSignal;
  const adapter = httpAdapter('/good', {
    timeoutMs: 20,
    fetchImpl: (_url, options) => {
      suppliedSignal = options.signal;
      return new Promise(() => {});
    },
  });
  await assert.rejects(adapter.answer(request()), /timed out/u);
  assert.equal(suppliedSignal.aborted, true);

  let rejectLate;
  const controller = new AbortController();
  const late = httpAdapter('/good', {
    fetchImpl: () => new Promise((_resolve, reject) => { rejectLate = reject; }),
  });
  const pending = late.answer(request(), { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  rejectLate(new Error('Late transport rejection remains handled.'));
  await new Promise(resolve => setImmediate(resolve));
});
