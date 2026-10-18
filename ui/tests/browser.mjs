/**
 * Real-browser acceptance checks. No browser download, DOM stub or live model.
 * Exit 0: all checks passed; 1: a check failed; 2: browser/harness NOT_RUN.
 * Run from any directory: node /absolute/path/to/ui/tests/browser.mjs
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const UI_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STARTED_AT = new Date().toISOString();
const RUN_ID = STARTED_AT.replace(/[:.]/g, '-');
const REPORT_PATH = resolve(UI_ROOT, 'tests', 'logs', `browser-${RUN_ID}.json`);
const BODY_MARKER = 'UNVALIDATED_SYNTHETIC_BODY_MUST_NOT_BE_RENDERED';
const HTML_PAYLOAD = '<img src=x onerror="window.__uiInjection=1"><script>window.__uiInjection=1</script>';
const checkDefinitions = [];
const screenshots = [];
const infrastructureErrors = [];

function check(id, acceptance, description, run) {
  checkDefinitions.push({ id, acceptance, description, run });
}

function errorInfo(error) {
  return { name: error?.name ?? 'Error', message: String(error?.message ?? error), stack: error?.stack ?? null };
}

function requirePlaywright() {
  const candidates = [];
  const explicit = process.env.ZEBRA05_PLAYWRIGHT_MODULE;
  if (explicit) {
    candidates.push({ label: 'ZEBRA05_PLAYWRIGHT_MODULE', resolve: () => require.resolve(explicit.startsWith('file:') ? fileURLToPath(explicit) : explicit) });
  } else {
    candidates.push({ label: 'installed playwright', resolve: () => require.resolve('playwright') });
    if (process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) {
      candidates.push({
        label: 'CODEX_PRIMARY_RUNTIME_NODE_MODULES',
        resolve: () => require.resolve('playwright', { paths: [process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES] }),
      });
    }
  }
  const failures = [];
  for (const candidate of candidates) {
    try {
      const modulePath = candidate.resolve();
      const playwright = require(modulePath);
      if (!playwright.chromium?.launch) throw new Error('Resolved module does not expose chromium.launch.');
      let version = null;
      try { version = require(resolve(dirname(modulePath), 'package.json')).version; } catch { /* Version may be unavailable for a custom module export. */ }
      return { playwright, modulePath, version, selectedBy: candidate.label, resolutionAttempts: failures };
    } catch (error) {
      failures.push({ candidate: candidate.label, ...errorInfo(error) });
    }
  }
  throw Object.assign(new Error('Playwright is not available through the installed package or the documented environment variables.'), { attempts: failures });
}

function makeEvidence(caseId, origin, overrides = {}) {
  return {
    evidence_id: 'synthetic-browser-evidence',
    case_id: caseId,
    url: `${origin}/fixtures/source.html`,
    document_version: 'fixture-v1',
    observed_at: '2026-10-18T00:00:00Z',
    content_sha256: null,
    supported_claims: ['This is synthetic evidence for a UI transport check.'],
    applicability: 'Synthetic browser acceptance only; no Zebra diagnosis or device compatibility is established.',
    uncertainty: ['No live model, actual support case or device is tested.'],
    ...overrides,
  };
}

function makeResponse(request, origin, overrides = {}) {
  const caseId = request.case.case_id;
  return {
    answer: {
      case_id: caseId,
      status: 'ANSWERED',
      answer: 'Synthetic HTTP adapter response for a browser check. No diagnosis or compatibility is established.',
      clarifying_questions: [],
      citations: [{ claim: 'The UI displays a supplied synthetic response.', evidence_id: 'synthetic-browser-evidence' }],
      uncertainty: ['This response tests transport and rendering only.'],
      model_run_id: null,
      ...(overrides.answer ?? {}),
    },
    evidence: overrides.evidence ?? [makeEvidence(caseId, origin)],
  };
}

function makeCase(overrides = {}) {
  return {
    case_id: 'synthetic-browser-import',
    kind: 'synthetic_fixture',
    question: 'Synthetic imported question for a browser check; no actual support case is represented.',
    source_url: null,
    source_observed_at: null,
    question_version_context: {
      device_model: null,
      android_version: null,
      build_version: null,
      scan_engine: null,
      datawedge_version: '15.0',
      feature: null,
    },
    verification_status: 'PENDING',
    partition: 'development',
    missing_facts: [],
    ...overrides,
  };
}

async function readRequestBody(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.byteLength;
    if (bytes > 128 * 1024) throw new Error('Synthetic test request exceeds harness limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function startServer() {
  const root = await realpath(UI_ROOT);
  const apiRequests = [];
  const sockets = new Set();
  const timers = new Set();
  let origin;
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, origin);
      if (url.pathname.startsWith('/api/')) {
        if (request.method !== 'POST') {
          response.writeHead(405, { 'Content-Type': 'text/plain' });
          response.end('Only explicit synthetic POST requests are accepted.');
          return;
        }
        const raw = await readRequestBody(request);
        const payload = JSON.parse(raw);
        const record = {
          path: url.pathname,
          method: request.method,
          received_at: new Date().toISOString(),
          headers: {
            cookie: request.headers.cookie ?? null,
            authorization: request.headers.authorization ?? null,
            referer: request.headers.referer ?? null,
            content_type: request.headers['content-type'] ?? null,
          },
          body: payload,
          settled: false,
        };
        apiRequests.push(record);
        let status = 200;
        let body = makeResponse(payload, origin);
        const path = url.pathname;
        if (path === '/api/error' || path === '/api/delayed-error') {
          status = 503;
          body = { message: BODY_MARKER };
        } else if (path === '/api/empty') {
          body = '';
        } else if (path === '/api/invalid') {
          body = `${BODY_MARKER}{ this is not JSON`;
        } else if (path === '/api/oversized') {
          body = `${BODY_MARKER}${'X'.repeat(270 * 1024)}`;
        } else if (path === '/api/redirect') {
          response.writeHead(302, { Location: '/api/redirect-destination', 'Cache-Control': 'no-store' });
          response.end();
          record.settled = true;
          return;
        } else if (path === '/api/wrong-case') {
          body.answer.case_id = 'different-synthetic-case';
          body.answer.answer = BODY_MARKER;
        } else if (path === '/api/duplicates') {
          body.evidence.push({ ...body.evidence[0] });
          body.answer.answer = BODY_MARKER;
        } else if (path === '/api/bad-date') {
          body.evidence[0].observed_at = '2026-02-30T00:00:00Z';
          body.answer.answer = BODY_MARKER;
        } else if (path === '/api/missing-evidence') {
          body.evidence = [];
        } else if (path === '/api/no-citations') {
          body.evidence = [];
          body.answer.citations = [];
        } else if (path === '/api/retry') {
          if (apiRequests.filter((entry) => entry.path === path).length === 1) {
            status = 503;
            body = { message: BODY_MARKER };
          }
        } else if (path === '/api/injected') {
          const firstTurn = payload.turns.length === 0;
          body = makeResponse(payload, origin, {
            answer: {
              status: firstTurn ? 'NEEDS_CLARIFICATION' : 'ANSWERED',
              answer: firstTurn ? null : `Synthetic answer ${HTML_PAYLOAD}`,
              clarifying_questions: firstTurn ? [`Synthetic clarification ${HTML_PAYLOAD}`] : [],
              citations: [{ claim: `Synthetic claim ${HTML_PAYLOAD}`, evidence_id: 'synthetic-browser-evidence' }],
              uncertainty: [`Synthetic uncertainty ${HTML_PAYLOAD}`],
            },
            evidence: [makeEvidence(payload.case.case_id, origin, {
              url: 'javascript:window.__uiInjection=1',
              document_version: `fixture-v1 ${HTML_PAYLOAD}`,
              supported_claims: [`Synthetic supplied claim ${HTML_PAYLOAD}`],
              applicability: `Synthetic applicability ${HTML_PAYLOAD}`,
              uncertainty: [`Synthetic evidence uncertainty ${HTML_PAYLOAD}`],
            })],
          });
        } else if (path === '/api/long-text') {
          body.answer.answer = `Synthetic wrapping check: ${'LongPlainText'.repeat(150)}`;
          body.evidence[0].url = `https://example.org/${'synthetic-long-path-'.repeat(80)}`;
        } else if (path === '/api/timeout') {
          // Intentionally never answer. The real UI's documented 30-second timeout must abort.
          response.on('close', () => { record.connection_closed_at = new Date().toISOString(); });
          return;
        } else if (!['/api/answer', '/api/delayed', '/api/redirect-destination'].includes(path)) {
          status = 404;
          body = { message: 'Unknown synthetic fixture endpoint.' };
        }
        const send = () => {
          record.settled = true;
          record.settled_at = new Date().toISOString();
          if (response.destroyed || response.writableEnded) return;
          response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          const serialized = typeof body === 'string' ? body : JSON.stringify(body);
          if (path === '/api/oversized') {
            // Explicit streaming, with no Content-Length header.
            for (let offset = 0; offset < serialized.length; offset += 4096) response.write(serialized.slice(offset, offset + 4096));
            response.end();
          } else response.end(serialized);
        };
        if (path === '/api/delayed' || path === '/api/delayed-error') {
          const timer = setTimeout(() => { timers.delete(timer); send(); }, 650);
          timers.add(timer);
        } else send();
        return;
      }
      if (!['GET', 'HEAD'].includes(request.method)) {
        response.writeHead(405);
        response.end();
        return;
      }
      if (url.pathname === '/favicon.ico') {
        response.writeHead(204, { 'Cache-Control': 'no-store' });
        response.end();
        return;
      }
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.includes('\0') || pathname.includes('\\')) throw new Error('Invalid static path.');
      const requestedPath = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
      const target = await realpath(requestedPath);
      if (target !== root && !target.startsWith(`${root}${sep}`)) throw new Error('Static file is outside ui/.');
      const metadata = await stat(target);
      if (!metadata.isFile()) throw new Error('Static path is not a file.');
      const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.md': 'text/plain' };
      response.writeHead(200, { 'Content-Type': `${types[extname(target)] ?? 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
      if (request.method === 'HEAD') response.end();
      else createReadStream(target).on('error', () => response.destroy()).pipe(response);
    } catch (error) {
      if (!response.headersSent) response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('Synthetic local test resource was unavailable.');
      infrastructureErrors.push({ at: new Date().toISOString(), request_path: request.url, ...errorInfo(error) });
    }
  });
  server.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  await new Promise((fulfill, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', fulfill);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    apiRequests,
    async close() {
      timers.forEach(clearTimeout);
      sockets.forEach((socket) => socket.destroy());
      await new Promise((fulfill) => server.close(fulfill));
    },
  };
}

async function waitUntil(predicate, timeout = 4500, label = 'condition') {
  const deadline = Date.now() + timeout;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((fulfill) => setTimeout(fulfill, 20));
  }
}

async function latestStatus(page, status, timeout = 4500) {
  await page.waitForFunction((expected) => {
    const turns = document.querySelectorAll('#thread article.turn');
    return turns.length > 0 && turns[turns.length - 1].dataset.status === expected;
  }, status, { timeout });
  return page.locator('#thread article.turn').last();
}

async function typeQuestion(page, text = 'Synthetic browser question; no real support case or diagnosis.', version = '') {
  await page.locator('#question').fill(text);
  await page.locator('#ctx-datawedge_version').fill(version);
}

async function sendQuestion(page, text, version = '') {
  await typeQuestion(page, text, version);
  await page.locator('#send-question').click();
}

async function connect(page, endpoint) {
  await page.locator('#mode').selectOption('http');
  await page.locator('#endpoint').fill(endpoint);
  await page.locator('#network-consent').check();
}

async function followUp(page, text, version) {
  if (version !== undefined) await page.locator('#ctx-datawedge_version').fill(version);
  await page.locator('#followup').fill(text);
  await page.locator('#send-followup').click();
}

async function capture(page, name) {
  const screenshotPath = resolve(UI_ROOT, 'screenshots', `${RUN_ID}-${name}.png`);
  await mkdir(dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled' });
  const bytes = await readFile(screenshotPath);
  const artifact = { path: relative(UI_ROOT, screenshotPath).split(sep).join('/'), bytes: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex'), actual_browser_capture: true };
  screenshots.push(artifact);
  return artifact;
}

async function importCase(page, value, name = 'synthetic-question-only.json') {
  const project = page.locator('#project-connection');
  if (!(await project.evaluate((node) => node.open))) await project.locator(':scope > summary').click();
  await page.locator('#case-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) });
}

async function assertNoOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert(dimensions.document <= dimensions.viewport + 1, `Document overflows: ${JSON.stringify(dimensions)}`);
  assert(dimensions.body <= dimensions.viewport + 1, `Body overflows: ${JSON.stringify(dimensions)}`);
}

check('A-local-default', ['A'], 'Local initial load and typing send no API or external requests; no browser persistence.', async ({ page, harness, externalRequests }) => {
  const before = harness.apiRequests.length;
  assert.equal(await page.locator('#mode').inputValue(), 'fixture');
  assert.match(await page.locator('#mode-badge').innerText(), /synthetic/i);
  await typeQuestion(page, 'Synthetic unsent input.');
  await page.waitForTimeout(150);
  assert.equal(harness.apiRequests.length, before);
  assert.deepEqual(externalRequests, []);
  const persistence = await page.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    cookies: document.cookie,
    databases: typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).length : null,
  }));
  assert.equal(persistence.local, 0);
  assert.equal(persistence.session, 0);
  assert.equal(persistence.cookies, '');
  if (persistence.databases !== null) assert.equal(persistence.databases, 0);
});

check('B-blank-question', ['B'], 'A blank question is rejected without a turn or request.', async ({ page, harness }) => {
  const before = harness.apiRequests.length;
  await typeQuestion(page, '   ');
  await page.locator('#send-question').click();
  assert.equal(await page.locator('#thread article.turn').count(), 0);
  assert.equal(harness.apiRequests.length, before);
  const error = await page.locator('#input-error').textContent();
  const validity = await page.locator('#question').evaluate((input) => input.checkValidity());
  assert(Boolean(error?.trim()) || !validity, 'Blank input must expose validation rather than silently succeeding.');
});

check('C-D-guided-evidence', ['C', 'D', 'J'], 'Clarification and versioned follow-up retain immutable snapshots; a keyboard-expanded citation opens the real local source page.', async ({ page, context, harness }) => {
  const before = harness.apiRequests.length;
  await sendQuestion(page, 'Synthetic guided browser case.', ' UNKNOWN ');
  await latestStatus(page, 'NEEDS_CLARIFICATION');
  assert.match(await page.locator('#thread').innerText(), /Which DataWedge version/i);
  const firstSnapshot = await page.locator('details.snapshot').first().getAttribute('data-context');
  assert.equal(JSON.parse(firstSnapshot).datawedge_version, null);
  await capture(page, 'clarification');
  await page.locator('#ctx-datawedge_version').fill('15.0');
  await page.locator('#followup').fill('Version confirmed for this synthetic check.');
  await page.locator('#followup').press('Control+Enter');
  const answerTurn = await latestStatus(page, 'ANSWERED');
  assert.equal(await page.locator('#thread article.turn').count(), 2);
  assert.equal(await page.locator('details.snapshot').first().getAttribute('data-context'), firstSnapshot);
  assert.equal(JSON.parse(await page.locator('details.snapshot').last().getAttribute('data-context')).datawedge_version, '15.0');
  for (const turn of await page.locator('#thread article.turn').all()) assert.match(await turn.innerText(), /synthetic/i);
  const evidence = answerTurn.locator('details.evidence-card').first();
  await evidence.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert(await evidence.evaluate((node) => node.open), 'Keyboard activation must expand native evidence details.');
  const evidenceText = await evidence.innerText();
  for (const pattern of [/fixture-v1/, /2026-10-18/, /applicab/i, /uncertaint/i, /claim/i, /hash|sha-256|sha256/i]) assert.match(evidenceText, pattern);
  const link = evidence.locator('a[href]').first();
  assert.equal(await link.getAttribute('target'), '_blank');
  assert.match(await link.getAttribute('rel'), /noopener/);
  assert.match(await link.getAttribute('rel'), /noreferrer/);
  assert.equal(await link.getAttribute('referrerpolicy'), 'no-referrer');
  const opened = context.waitForEvent('page');
  await link.click();
  const source = await opened;
  await source.waitForLoadState('domcontentloaded');
  assert.equal(new URL(source.url()).pathname, '/fixtures/source.html');
  assert.match(await source.locator('body').innerText(), /Synthetic evidence fixture/i);
  await source.close();
  await capture(page, 'desktop');
  assert.equal(harness.apiRequests.length, before, 'Local fixture submissions do not call the HTTP adapter.');
});

for (const [scenario, status] of [['insufficient', 'INSUFFICIENT_EVIDENCE'], ['error', 'ERROR']]) {
  check(`E-fixture-${scenario}`, ['E'], `The ${scenario} fixture exposes ${status} without an answered state.`, async ({ page }) => {
    await page.locator('#scenario').selectOption(scenario);
    await sendQuestion(page, `Synthetic ${scenario} check.`, '15.0');
    const turn = await latestStatus(page, status);
    assert.match(await turn.innerText(), /synthetic|fixture/i);
    assert.equal(await page.locator('#thread article.turn[data-status="ANSWERED"]').count(), 0);
    assert(Boolean((await turn.innerText()).trim()));
  });
}

check('F-J-cancel', ['F', 'J'], 'Keyboard Cancel preserves a cancelled turn after a delayed HTTP response; it does not fabricate an answer.', async ({ page, harness }) => {
  await connect(page, '/api/delayed');
  await sendQuestion(page, 'Synthetic delayed cancellation check.', '15.0');
  await latestStatus(page, 'pending');
  await waitUntil(() => harness.apiRequests.some((request) => request.path === '/api/delayed'), 4500, 'delayed request');
  const request = harness.apiRequests.filter((entry) => entry.path === '/api/delayed').at(-1);
  await page.locator('#cancel-request').focus();
  await page.keyboard.press('Enter');
  await latestStatus(page, 'cancelled');
  await waitUntil(() => request.settled, 4500, 'delayed response timer');
  await page.waitForTimeout(100);
  await latestStatus(page, 'cancelled');
  assert.equal(await page.locator('#thread article.turn[data-status="ANSWERED"]').count(), 0);
  assert.equal(JSON.parse(await page.locator('details.snapshot').last().getAttribute('data-context')).datawedge_version, '15.0');
});

check('F-new-conversation-race', ['F'], 'New conversation invalidates a pending HTTP result without clearing the next answer or busy state.', async ({ page, harness }) => {
  await connect(page, '/api/delayed');
  await sendQuestion(page, 'Synthetic obsolete response.', '15.0');
  await latestStatus(page, 'pending');
  await waitUntil(() => harness.apiRequests.some((entry) => entry.path === '/api/delayed' && entry.body.case.question === 'Synthetic obsolete response.'));
  const old = harness.apiRequests.find((entry) => entry.body.case.question === 'Synthetic obsolete response.');
  await page.locator('#new-conversation').click();
  assert(await page.locator('#question').evaluate((node) => document.activeElement === node));
  await page.locator('#endpoint').fill('/api/answer');
  await page.locator('#network-consent').check();
  await sendQuestion(page, 'Synthetic current response.', '16.0');
  await latestStatus(page, 'ANSWERED');
  await waitUntil(() => old.settled);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#thread article.turn').count(), 1);
  await latestStatus(page, 'ANSWERED');
  assert(!(await page.locator('#thread').innerText()).includes('Synthetic obsolete response.'));
});

check('F-mode-delayed-rejection', ['F'], 'A mode change clears old work and a delayed HTTP rejection cannot overwrite a new local fixture.', async ({ page, harness }) => {
  await connect(page, '/api/delayed-error');
  await sendQuestion(page, 'Synthetic obsolete rejected response.', '15.0');
  await latestStatus(page, 'pending');
  await waitUntil(() => harness.apiRequests.some((entry) => entry.path === '/api/delayed-error'));
  const old = harness.apiRequests.filter((entry) => entry.path === '/api/delayed-error').at(-1);
  await page.locator('#mode').selectOption('fixture');
  await sendQuestion(page, 'Synthetic current local fixture.', '16.0');
  await latestStatus(page, 'ANSWERED');
  await waitUntil(() => old.settled);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#thread article.turn').count(), 1);
  const turn = await latestStatus(page, 'ANSWERED');
  assert.match(await turn.innerText(), /synthetic/i);
  assert(!(await turn.innerText()).includes('obsolete rejected'));
});

check('F-G-import-race', ['F', 'G'], 'A valid local import cancels a pending response and sends no request for the imported case.', async ({ page, harness }) => {
  await connect(page, '/api/delayed');
  await sendQuestion(page, 'Synthetic pre-import request.', '15.0');
  await latestStatus(page, 'pending');
  await waitUntil(() => harness.apiRequests.some((entry) => entry.body.case.question === 'Synthetic pre-import request.'));
  const old = harness.apiRequests.find((entry) => entry.body.case.question === 'Synthetic pre-import request.');
  const count = harness.apiRequests.length;
  const imported = makeCase({ case_id: 'synthetic-import-during-request' });
  await importCase(page, imported);
  await page.waitForFunction((question) => document.querySelector('#question').value === question, imported.question);
  await waitUntil(() => old.settled);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#thread article.turn').count(), 0);
  assert.equal(harness.apiRequests.length, count);
  assert.equal(await page.locator('#question').inputValue(), imported.question);
  assert(await page.locator('#question').evaluate((node) => node.readOnly));
});

check('G-case-import-atomic', ['G'], 'Question-only import preserves supplied case metadata; an answer-bearing file is rejected atomically and never sent.', async ({ page, harness }) => {
  const before = harness.apiRequests.length;
  const imported = makeCase({
    case_id: 'synthetic-provenance-label-test',
    kind: 'forum_real',
    question: '  Synthetic provenance-shape test only; this is not an actual forum case.  ',
    source_url: 'https://example.org/synthetic-ui-case',
    source_observed_at: '2026-10-18T00:00:00Z',
    verification_status: 'VERIFIED',
    partition: 'pilot_holdout',
    missing_facts: ['Synthetic supplied missing-facts metadata.'],
  });
  await importCase(page, imported);
  await page.waitForFunction((question) => document.querySelector('#question').value === question, imported.question);
  assert(await page.locator('#question').evaluate((node) => node.readOnly));
  const caseDetails = page.locator('#case-summary details.case-details');
  await caseDetails.locator('summary').click();
  const metadata = await caseDetails.innerText();
  for (const pattern of [/synthetic-provenance-label-test/, /forum_real/, /pilot_holdout/, /VERIFIED/, /supplied/i, /not verified by this UI/i]) assert.match(metadata, pattern);
  await importCase(page, { ...imported, answer: 'Forbidden synthetic reference answer.' }, 'answer-bearing-rejected.json');
  await page.waitForFunction(() => Boolean(document.querySelector('#input-error').textContent.trim()));
  assert.equal(await page.locator('#question').inputValue(), imported.question);
  assert.equal(harness.apiRequests.length, before);
  // The fixture label must survive provenance metadata that claims VERIFIED.
  await page.locator('#send-question').click();
  const turn = await latestStatus(page, 'ANSWERED');
  assert.match(await turn.innerText(), /synthetic/i);
  assert.equal(harness.apiRequests.length, before);
  await page.locator('#new-conversation').click();
  assert.equal(await page.locator('#question').inputValue(), '');
  assert.equal(await page.locator('#question').evaluate((node) => node.readOnly), false);
});

check('H-explicit-http', ['G', 'H'], 'HTTP requires explicit consent and Send; the real request omits credentials/referrer and preserves the exact imported envelope.', async ({ page, context, harness }) => {
  const before = harness.apiRequests.length;
  await context.addCookies([{ name: 'synthetic_test_cookie', value: 'must_not_be_sent_to_adapter', url: harness.origin }]);
  await page.locator('#mode').selectOption('http');
  await page.locator('#endpoint').fill('/api/answer');
  const imported = makeCase({ case_id: 'synthetic-http-provenance', question: 'Synthetic HTTP provenance line 1.\r\nLine 2.\rLine 3.' });
  await importCase(page, imported);
  await page.waitForFunction((question) => document.querySelector('#question').value === question, imported.question.replace(/\r\n?/gu, '\n'));
  await page.locator('#send-question').click();
  assert.equal(harness.apiRequests.length, before, 'No consent must mean no POST.');
  await page.locator('#network-consent').check();
  await page.waitForTimeout(100);
  assert.equal(harness.apiRequests.length, before, 'Checking consent must not probe or submit.');
  await page.locator('#send-question').click();
  await latestStatus(page, 'ANSWERED');
  const sent = harness.apiRequests.at(-1);
  assert.equal(sent.path, '/api/answer');
  assert.equal(sent.method, 'POST');
  assert.equal(sent.headers.cookie, null);
  assert.equal(sent.headers.authorization, null);
  assert.equal(sent.headers.referer, null);
  assert.match(sent.headers.content_type, /application\/json/i);
  assert.deepEqual(Object.keys(sent.body).sort(), ['case', 'contract_version', 'turns']);
  assert.equal(sent.body.contract_version, '1.0');
  assert.deepEqual(sent.body.case, imported);
  assert.deepEqual(sent.body.turns, [], 'The initial question is in case.question; turns contains supplements only.');
  assert(await page.locator('#endpoint').isDisabled());
  assert(await page.locator('#network-consent').isDisabled());
  await followUp(page, 'Synthetic HTTP supplement; version updated.', '16.0');
  await latestStatus(page, 'ANSWERED');
  const supplemented = harness.apiRequests.at(-1);
  assert.equal(supplemented.body.case.question, imported.question);
  assert.equal(supplemented.body.case.case_id, imported.case_id);
  assert.equal(supplemented.body.case.question_version_context.datawedge_version, '16.0');
  assert.equal(supplemented.body.turns.length, 1);
  assert.equal(supplemented.body.turns[0].text, 'Synthetic HTTP supplement; version updated.');
  assert.equal(supplemented.body.turns[0].question_version_context.datawedge_version, '16.0');
  assert.equal(typeof supplemented.body.turns[0].turn_id, 'string');
  assert.deepEqual(Object.keys(supplemented.body.turns[0]).sort(), ['question_version_context', 'text', 'turn_id']);
});

check('H-explicit-retry-snapshot', ['H'], 'Retry requires a click and sends the failed turn snapshot exactly once, despite later context edits.', async ({ page, harness }) => {
  await connect(page, '/api/retry');
  await sendQuestion(page, 'Synthetic explicit retry check.', '15.0');
  await latestStatus(page, 'ERROR');
  const first = harness.apiRequests.filter((entry) => entry.path === '/api/retry').at(-1);
  await page.locator('#ctx-datawedge_version').fill('16.0');
  await page.waitForTimeout(150);
  assert.equal(harness.apiRequests.filter((entry) => entry.path === '/api/retry').length, 1, 'Failure must not automatically retry.');
  await page.locator('#retry-request').click();
  await latestStatus(page, 'ANSWERED');
  const sent = harness.apiRequests.filter((entry) => entry.path === '/api/retry');
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1].body, first.body);
  assert.equal(await page.locator('#thread article.turn').count(), 1, 'Retry must not append another user turn.');
  assert.equal(JSON.parse(await page.locator('details.snapshot').last().getAttribute('data-context')).datawedge_version, '15.0');
});

for (const endpoint of ['error', 'empty', 'invalid', 'oversized', 'redirect', 'wrong-case', 'duplicates', 'bad-date']) {
  check(`${['wrong-case', 'duplicates', 'bad-date'].includes(endpoint) ? 'K' : 'H'}-http-${endpoint}`, ['wrong-case', 'duplicates', 'bad-date'].includes(endpoint) ? ['K'] : ['H'], `The synthetic /api/${endpoint} response fails visibly without rendering its unvalidated body or falling back to a fixture.`, async ({ page, harness }) => {
    await connect(page, `/api/${endpoint}`);
    await sendQuestion(page, `Synthetic ${endpoint} validation check.`, '15.0');
    const turn = await latestStatus(page, 'ERROR');
    const text = await turn.innerText();
    assert(Boolean(text.trim()));
    assert(!text.includes(BODY_MARKER), 'An unvalidated server body must not appear as a response.');
    assert.equal(await page.locator('#thread article.turn[data-status="ANSWERED"]').count(), 0);
    assert.equal(await page.locator('#mode').inputValue(), 'http');
    if (endpoint === 'redirect') assert.equal(harness.apiRequests.filter((entry) => entry.path === '/api/redirect-destination').length, 0);
  });
}

check('H-unsafe-endpoint', ['H'], 'An external endpoint is rejected before any network request.', async ({ page, harness, externalRequests }) => {
  const before = harness.apiRequests.length;
  await connect(page, 'https://example.invalid/forbidden-adapter');
  await sendQuestion(page, 'Synthetic unsafe endpoint check.', '15.0');
  await page.waitForTimeout(100);
  assert.equal(harness.apiRequests.length, before);
  assert.deepEqual(externalRequests, []);
  const error = await page.locator('#input-error').textContent();
  const errorTurn = await page.locator('#thread article.turn[data-status="ERROR"]').count();
  assert(Boolean(error?.trim()) || errorTurn === 1, 'The endpoint failure must be visible.');
});

check('H-timeout', ['H'], 'The actual HTTP adapter times out its unanswered synthetic request at the documented 30-second boundary.', async ({ page }) => {
  await connect(page, '/api/timeout');
  const began = Date.now();
  await sendQuestion(page, 'Synthetic timeout check; no live service is contacted.', '15.0');
  await latestStatus(page, 'ERROR', 37000);
  const elapsed = Date.now() - began;
  assert(elapsed >= 27000 && elapsed <= 37000, `Expected approximately 30 seconds, observed ${elapsed} ms.`);
  assert.match(await page.locator('#thread').innerText(), /timeout|timed out|30.second/i);
});

for (const endpoint of ['missing-evidence', 'no-citations']) {
  check(`K-${endpoint}`, ['K'], `An answered response with ${endpoint} visibly discloses the absence instead of implying support.`, async ({ page }) => {
    await connect(page, `/api/${endpoint}`);
    await sendQuestion(page, `Synthetic ${endpoint} disclosure check.`, '15.0');
    const turn = await latestStatus(page, 'ANSWERED');
    assert.match(await turn.innerText(), endpoint === 'missing-evidence' ? /unresolved|missing evidence|evidence.*not (found|supplied|available)/i : /no (citations|evidence)|evidence.*(empty|not supplied)|citations.*not supplied/i);
  });
}

check('I-inert-content', ['I'], 'HTML in questions, supplements, clarification, answer and evidence stays inert; a javascript citation cannot be clicked.', async ({ page }) => {
  await connect(page, '/api/injected');
  await sendQuestion(page, `Synthetic question ${HTML_PAYLOAD}`, '15.0');
  await latestStatus(page, 'NEEDS_CLARIFICATION');
  assert((await page.locator('#thread').textContent()).includes(`Synthetic clarification ${HTML_PAYLOAD}`));
  await followUp(page, `Synthetic supplement ${HTML_PAYLOAD}`);
  const turn = await latestStatus(page, 'ANSWERED');
  for (const details of await turn.locator('details').all()) await details.evaluate((node) => { node.open = true; });
  const text = await page.locator('#thread').textContent();
  for (const prefix of ['Synthetic question', 'Synthetic supplement', 'Synthetic clarification', 'Synthetic answer', 'Synthetic uncertainty', 'Synthetic claim', 'Synthetic supplied claim', 'Synthetic applicability', 'Synthetic evidence uncertainty']) assert(text.includes(`${prefix} ${HTML_PAYLOAD}`), `Missing inert payload in ${prefix}.`);
  assert.equal(await page.evaluate(() => window.__uiInjection), 0);
  assert.equal(await page.locator('#thread script, #thread img, #thread iframe, #thread object, #thread embed').count(), 0);
  assert.equal(await page.locator('#thread a[href^="javascript:"], #thread a[href^="data:"], #thread a[href^="file:"]').count(), 0);
  assert.match(text, /javascript:window\.__uiInjection=1/);
  assert.match(text, /link disabled|unsafe|blocked|not clickable|disallowed/i);
});

check('J-keyboard-ime', ['J'], 'Textarea Enter adds a line; controlled IME composition events suppress Ctrl+Enter; Tab reaches Send and keyboard submission/reset work.', async ({ page }) => {
  await typeQuestion(page, 'Synthetic keyboard line');
  await page.locator('#question').press('End');
  await page.locator('#question').press('Enter');
  assert.equal(await page.locator('#question').inputValue(), 'Synthetic keyboard line\n');
  assert.equal(await page.locator('#thread article.turn').count(), 0);
  await page.locator('#question').dispatchEvent('compositionstart', { data: 'synthetic-composition' });
  await page.locator('#question').dispatchEvent('keydown', { key: 'Enter', code: 'Enter', ctrlKey: true, isComposing: true, bubbles: true });
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#thread article.turn').count(), 0);
  await page.locator('#question').dispatchEvent('compositionend', { data: 'synthetic-composition' });
  await page.locator('#question').focus();
  await page.keyboard.press('Tab');
  assert(await page.locator('#send-question').evaluate((node) => document.activeElement === node));
  await page.keyboard.press('Space');
  await latestStatus(page, 'NEEDS_CLARIFICATION');
  await page.locator('#new-conversation').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#thread article.turn').count(), 0);
  assert(await page.locator('#question').evaluate((node) => document.activeElement === node));
});

check('J-mobile-375', ['J'], 'The 375-pixel layout keeps controls and long unbroken strings within the viewport, with a real mobile screenshot.', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await sendQuestion(page, 'Synthetic narrow-screen workflow check.', '15.0');
  await latestStatus(page, 'ANSWERED');
  await assertNoOverflow(page);
  await page.locator('#followup').fill('Synthetic narrow-screen follow-up.');
  await page.locator('#send-followup').scrollIntoViewIfNeeded();
  assert(await page.locator('#send-followup').isVisible());
  await capture(page, 'mobile');
  await page.locator('#mode').selectOption('http');
  await page.locator('#endpoint').fill('/api/long-text');
  await page.locator('#network-consent').check();
  await sendQuestion(page, `Synthetic long question ${'Q'.repeat(1500)}`, '15.0');
  const turn = await latestStatus(page, 'ANSWERED');
  for (const details of await turn.locator('details').all()) await details.evaluate((node) => { node.open = true; });
  await assertNoOverflow(page);
});

async function runCheck(definition, browser, harness) {
  const began = performance.now();
  const startedAt = new Date().toISOString();
  const externalRequests = [];
  const pageErrors = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', locale: 'en-US' });
  let result;
  try {
    await context.addInitScript(() => { window.__uiInjection = 0; });
    await context.route('**/*', async (route) => {
      const requestURL = new URL(route.request().url());
      if (requestURL.origin !== harness.origin) {
        externalRequests.push({ url: requestURL.href, method: route.request().method(), blocked_by_harness: true });
        await route.abort('blockedbyclient');
      } else await route.continue();
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(errorInfo(error)));
    page.setDefaultTimeout(4500);
    await page.goto(`${harness.origin}/`, { waitUntil: 'networkidle', timeout: 10000 });
    await page.locator('#mode-badge').waitFor({ state: 'visible' });
    await definition.run({ page, context, harness, externalRequests });
    assert.deepEqual(externalRequests, [], 'UI attempted an external request; the harness blocked it.');
    assert.deepEqual(pageErrors, [], 'Browser recorded an uncaught page error.');
    result = { status: 'PASS' };
  } catch (error) {
    result = { status: 'FAIL', error: errorInfo(error) };
  } finally {
    await context.close();
  }
  return {
    id: definition.id,
    acceptance: definition.acceptance,
    description: definition.description,
    started_at: startedAt,
    completed_at: new Date().toISOString(),
    duration_ms: Math.round(performance.now() - began),
    ...result,
    external_requests: externalRequests,
    page_errors: pageErrors,
  };
}

async function main() {
  const report = {
    schema_version: '1.0',
    kind: 'actual_browser_execution_record',
    started_at: STARTED_AT,
    status: 'NOT_RUN',
    exit_code: 2,
    environment: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      playwright_version: null,
      playwright_module: null,
      browser_version: null,
      browser_executable_override: process.env.ZEBRA05_BROWSER_EXECUTABLE ?? null,
    },
    fixture_kind: 'synthetic_fixture',
    scope: 'Actual browser/UI and synthetic loopback HTTP transport only. No live Module 04 service, model, device or real support-case evaluation.',
    note: 'A controlled browser-dispatched IME event is not a full operating-system IME test. Fetch cancellation races do not replace the independent abort-ignoring adapter state tests.',
    screenshots,
    checks: [],
  };
  let browser;
  let harness;
  let phase = 'browser-resolution';
  try {
    const loaded = requirePlaywright();
    report.environment.playwright_version = loaded.version;
    report.environment.playwright_module = loaded.modulePath;
    report.environment.playwright_selected_by = loaded.selectedBy;
    report.environment.resolution_attempts = loaded.resolutionAttempts;
    phase = 'browser-launch';
    const launchOptions = { headless: true, timeout: 15000 };
    if (process.env.ZEBRA05_BROWSER_EXECUTABLE) {
      const supplied = process.env.ZEBRA05_BROWSER_EXECUTABLE;
      if (!isAbsolute(supplied)) throw new Error('ZEBRA05_BROWSER_EXECUTABLE must be an absolute path to an existing browser.');
      launchOptions.executablePath = supplied;
    }
    // Deliberately launch before opening a server. No installer is invoked.
    browser = await loaded.playwright.chromium.launch(launchOptions);
    report.environment.browser_version = browser.version();
    phase = 'loopback-server';
    harness = await startServer();
    report.environment.test_origin = harness.origin;
    phase = 'checks';
    for (const definition of checkDefinitions) report.checks.push(await runCheck(definition, browser, harness));
    report.status = report.checks.every((entry) => entry.status === 'PASS') ? 'PASS' : 'FAIL';
    report.exit_code = report.status === 'PASS' ? 0 : 1;
  } catch (error) {
    report.status = phase === 'checks' ? 'FAIL' : 'NOT_RUN';
    report.exit_code = report.status === 'NOT_RUN' ? 2 : 1;
    report.blocker = { phase, ...errorInfo(error), resolution_attempts: error.attempts ?? null };
    const completed = new Set(report.checks.map((entry) => entry.id));
    for (const definition of checkDefinitions) {
      if (!completed.has(definition.id)) report.checks.push({ id: definition.id, acceptance: definition.acceptance, description: definition.description, status: 'NOT_RUN', reason: `Execution unavailable at ${phase}.` });
    }
  } finally {
    if (browser) await browser.close().catch((error) => { infrastructureErrors.push({ phase: 'browser-close', ...errorInfo(error) }); });
    if (harness) {
      report.synthetic_api_requests = harness.apiRequests;
      await harness.close().catch((error) => { infrastructureErrors.push({ phase: 'server-close', ...errorInfo(error) }); });
    }
    report.infrastructure_errors = infrastructureErrors;
    report.completed_at = new Date().toISOString();
    report.counts = Object.fromEntries(['PASS', 'FAIL', 'NOT_RUN'].map((status) => [status, report.checks.filter((entry) => entry.status === status).length]));
    report.report_path = REPORT_PATH;
    try {
      await mkdir(dirname(REPORT_PATH), { recursive: true });
      await writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
    } catch (error) {
      report.report_write_error = errorInfo(error);
      if (report.status === 'PASS') { report.status = 'FAIL'; report.exit_code = 1; }
    }
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = report.exit_code;
  }
}

await main();
