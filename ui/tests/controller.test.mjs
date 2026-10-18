/**
 * Controller integration through a deliberately limited DOM STUB.
 * These tests run app.mjs + core.mjs and, where identified, adapters.mjs.
 * They are not browser, layout, accessibility or JavaScript-execution evidence.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mountApp} from '../app.mjs';
import {createFixtureAdapter} from '../adapters.mjs';
import {createControllerDocument, fire, walk, STUB_LIMITATIONS} from './dom-stub.mjs';

const questionCase = JSON.parse(await readFile(new URL('../fixtures/question-only.json', import.meta.url), 'utf8'));
const flush = () => new Promise(resolve => setImmediate(resolve));

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
}

function responseFor(request, text = 'Synthetic controller test response.') {
  return {answer: {case_id: request.case.case_id, status: 'ANSWERED', answer: text,
    clarifying_questions: [], citations: [], uncertainty: ['Synthetic test payload; no model or device was run.'], model_run_id: null}, evidence: []};
}

function controlledMount() {
  const doc = createControllerDocument();
  const factoryCalls = [];
  const calls = [];
  const app = mountApp(doc, {adapterFactory(options) {
    factoryCalls.push(structuredClone(options));
    return {answer(request, {signal}) {
      const pending = deferred();
      calls.push({request, signal, ...pending});
      return pending.promise; // Deliberately ignores abort so generation guards matter.
    }};
  }});
  return {doc, app, calls, factoryCalls, el: id => doc.getElementById(id)};
}

async function until(predicate, message) {
  const deadline = Date.now() + 2000;
  while (!predicate()) {
    if (Date.now() >= deadline) assert.fail(`DOM stub wait exceeded 2 seconds: ${message}`);
    await new Promise(resolve => setTimeout(resolve, 1));
  }
}

function submitQuestion(h, text = 'Synthetic question for the conversation interface.') {
  h.el('question').value = text;
  const event = fire(h.el('question-form'), 'submit');
  assert.equal(event.defaultPrevented, true);
}

function loadFile(h, value, {textPromise} = {}) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  h.el('case-file').files = [{name: 'synthetic-case.json', size: Buffer.byteLength(text), text: () => textPromise ?? Promise.resolve(text)}];
  fire(h.el('case-file'), 'change');
}

function byClass(root, name) {
  return [...walk(root)].filter(node => node.className.split(/\s+/u).includes(name));
}

test('DOM STUB: default typing is passive; IME/repeat guards precede synthetic form submission', async t => {
  let networkCalls = 0;
  t.mock.method(globalThis, 'fetch', () => { ++networkCalls; throw new Error('Unexpected network call in controller stub test.'); });
  const h = controlledMount();
  assert.ok(STUB_LIMITATIONS.some(text => text.includes('No browser')));
  assert.equal(h.el('mode').value, 'fixture');
  assert.equal(h.el('scenario').value, 'guided');
  assert.equal(h.el('connection-options').hidden, true);
  assert.equal(h.el('fixture-options').hidden, false);
  assert.match(h.el('mode-badge').textContent, /SYNTHETIC FIXTURE/u);
  h.el('question').value = 'A synthetic keyboard question.';
  fire(h.el('question'), 'input');
  h.el('ctx-datawedge_version').value = '15';
  fire(h.el('ctx-datawedge_version'), 'input');
  await flush();
  assert.equal(h.factoryCalls.length, 0);
  assert.equal(h.calls.length, 0);
  assert.equal(networkCalls, 0);

  for (const init of [{key: 'Enter'}, {key: 'Enter', ctrlKey: true, isComposing: true}, {key: 'Enter', metaKey: true, isComposing: true}, {key: 'Enter', ctrlKey: true, repeat: true}]) {
    assert.equal(fire(h.el('question'), 'keydown', init).defaultPrevented, false);
  }
  assert.equal(h.el('question-form').requestSubmitCount, 0);
  assert.equal(h.calls.length, 0);
  const shortcut = fire(h.el('question'), 'keydown', {key: 'Enter', ctrlKey: true});
  assert.equal(shortcut.defaultPrevented, true);
  assert.equal(h.el('question-form').requestSubmitCount, 1);
  assert.equal(h.calls.length, 1);
  h.calls[0].resolve(responseFor(h.calls[0].request));
  await until(() => !h.app.session.pending, 'first keyboard response');
  h.el('followup').value = 'A synthetic follow-up.';
  fire(h.el('followup'), 'keydown', {key: 'Enter', metaKey: true});
  assert.equal(h.el('followup-form').requestSubmitCount, 1);
  assert.equal(h.calls.length, 2);
  h.calls[1].resolve(responseFor(h.calls[1].request));
  await until(() => !h.app.session.pending, 'follow-up keyboard response');
  assert.equal(networkCalls, 0);
});

test('DOM STUB: real fixture adapter clarifies, then preserves independent submitted context snapshots', async () => {
  const doc = createControllerDocument();
  const captured = [];
  const app = mountApp(doc, {adapterFactory(options) {
    const fixture = createFixtureAdapter({...options, delayMs: 0});
    return {answer(request, options) { captured.push(structuredClone(request)); return fixture.answer(request, options); }};
  }});
  const h = {doc, app, el: id => doc.getElementById(id)};
  h.el('ctx-datawedge_version').value = ' unknown ';
  h.el('question').focus();
  submitQuestion(h);
  await until(() => !app.session.pending, 'fixture clarification');
  assert.equal(app.session.history[0].state, 'NEEDS_CLARIFICATION');
  assert.match(h.el('thread').textContent, /Which DataWedge version is installed\?/u);
  assert.equal(h.el('question-form').hidden, true);
  assert.equal(h.el('question').readOnly, true);
  assert.equal(h.el('followup-form').hidden, false);
  assert.equal(doc.activeElement, h.el('question'), 'routine completion must not move focus');

  h.el('ctx-datawedge_version').value = ' 15.0 ';
  h.el('followup').value = 'Version confirmed.';
  fire(h.el('followup-form'), 'submit');
  await until(() => !app.session.pending, 'fixture answer');
  assert.deepEqual(app.session.history.map(turn => turn.state), ['NEEDS_CLARIFICATION', 'ANSWERED']);
  assert.equal(captured[0].case.case_id, captured[1].case.case_id);
  assert.equal(captured[0].case.question_version_context.datawedge_version, null);
  assert.equal(captured[1].case.question_version_context.datawedge_version, '15.0');
  assert.equal(captured[1].case.question, captured[0].case.question);
  assert.deepEqual(captured[1].turns.map(turn => turn.text), ['Version confirmed.']);
  assert.equal(h.el('followup').value, '');
  const snapshots = byClass(h.el('thread'), 'snapshot').map(node => JSON.parse(node.dataset.context));
  assert.deepEqual(snapshots.map(context => context.datawedge_version), [null, '15.0']);
  h.el('ctx-datawedge_version').value = '16';
  assert.deepEqual(byClass(h.el('thread'), 'snapshot').map(node => JSON.parse(node.dataset.context).datawedge_version), [null, '15.0']);
  const evidence = byClass(h.el('thread'), 'evidence-card');
  assert.equal(evidence.length, 1);
  assert.match(evidence[0].textContent, /fixture-v1/u);
  assert.match(evidence[0].textContent, /2026-10-18T00:00:00Z/u);
  assert.match(evidence[0].textContent, /Supported claims supplied by adapter/u);
  const link = [...walk(evidence[0])].find(node => node.tagName === 'A');
  assert.equal(link.href, 'http://127.0.0.1:4173/fixtures/source.html');
  assert.equal(link.rel, 'noopener noreferrer');
  assert.equal(link.referrerPolicy, 'no-referrer');
});

test('DOM STUB: insufficient evidence and simulated failure remain distinct non-answer states', async () => {
  for (const [scenario, status, label] of [['insufficient', 'INSUFFICIENT_EVIDENCE', 'Insufficient evidence'], ['error', 'ERROR', 'Response error']]) {
    const doc = createControllerDocument();
    doc.getElementById('scenario').value = scenario;
    const app = mountApp(doc, {adapterFactory: options => createFixtureAdapter({...options, delayMs: 0})});
    const h = {doc, app, el: id => doc.getElementById(id)};
    submitQuestion(h);
    await until(() => !app.session.pending, `${scenario} response`);
    assert.equal(app.session.history[0].state, status);
    assert.equal(h.el('thread').children[0].dataset.status, status);
    assert.match(h.el('thread').textContent, /Adapter note — not a final answer/u);
    assert.match(h.el('thread').textContent, /No evidence was supplied/u);
    assert.equal(h.el('progress-label').textContent, label);
    assert.equal(h.el('retry-request').hidden, status !== 'ERROR');
    assert.equal(h.el('followup-form').hidden, false);
  }
});

test('DOM STUB: cancellation and explicit retry ignore late output and reuse the original snapshot', async () => {
  const h = controlledMount();
  h.el('ctx-datawedge_version').value = '15';
  submitQuestion(h);
  const id = h.app.session.history[0].id;
  assert.equal(h.el('thread').getAttribute('aria-busy'), 'true');
  assert.equal(h.el('cancel-request').hidden, false);
  assert.equal(h.el('send-followup').disabled, true);
  fire(h.el('cancel-request'), 'click');
  assert.equal(h.calls[0].signal.aborted, true);
  assert.equal(h.app.session.history[0].state, 'cancelled');
  assert.equal(h.el('thread').getAttribute('aria-busy'), 'false');
  assert.equal(h.el('retry-request').hidden, false);
  h.el('ctx-datawedge_version').value = '16';
  h.el('followup').value = 'Unsent changed context.';
  fire(h.el('retry-request'), 'click');
  assert.equal(h.calls.length, 2);
  assert.equal(h.app.session.history.length, 1);
  assert.equal(h.app.session.history[0].id, id);
  assert.deepEqual(h.calls[1].request, h.calls[0].request);
  h.calls[0].resolve(responseFor(h.calls[0].request, 'STALE CANCELLED OUTPUT'));
  await flush();
  assert.equal(h.app.session.pending, true);
  assert.equal(h.el('thread').getAttribute('aria-busy'), 'true');
  assert.doesNotMatch(h.el('thread').textContent, /STALE CANCELLED OUTPUT/u);
  h.calls[1].resolve(responseFor(h.calls[1].request, 'Explicit retry response.'));
  await until(() => !h.app.session.pending, 'retry response');
  assert.equal(h.app.session.history[0].state, 'ANSWERED');
  assert.equal(h.app.session.history[0].context.datawedge_version, '15');
  assert.equal(h.el('followup').value, 'Unsent changed context.');
});

test('DOM STUB: new conversation and mode change suppress stale rejection/success without clearing newer busy state', async () => {
  const h = controlledMount();
  h.el('ctx-datawedge_version').value = '15';
  submitQuestion(h, 'First synthetic question.');
  fire(h.el('new-conversation'), 'click');
  assert.equal(h.calls[0].signal.aborted, true);
  assert.equal(h.app.session.history.length, 0);
  assert.equal(h.el('ctx-datawedge_version').value, '');
  assert.equal(h.doc.activeElement, h.el('question'));
  submitQuestion(h, 'Second synthetic question.');
  h.calls[0].reject(new Error('STALE RESET REJECTION'));
  await flush();
  assert.equal(h.app.session.pending, true);
  assert.equal(h.el('input-error').textContent, '');
  assert.equal(h.el('thread').getAttribute('aria-busy'), 'true');

  h.el('mode').value = 'http';
  fire(h.el('mode'), 'change');
  assert.equal(h.calls[1].signal.aborted, true);
  assert.equal(h.app.session.history.length, 0);
  assert.equal(h.el('question').value, '');
  assert.equal(h.el('network-consent').checked, false);
  assert.equal(h.el('connection-options').hidden, false);
  h.el('endpoint').value = '/api/answer';
  h.el('network-consent').checked = true;
  submitQuestion(h, 'Third synthetic transport question.');
  h.calls[1].resolve(responseFor(h.calls[1].request, 'STALE MODE OUTPUT'));
  await flush();
  assert.equal(h.app.session.pending, true);
  assert.equal(h.el('thread').getAttribute('aria-busy'), 'true');
  assert.doesNotMatch(h.el('thread').textContent, /STALE/u);
  h.calls[2].resolve(responseFor(h.calls[2].request));
  await until(() => !h.app.session.pending, 'current mode response');
  assert.equal(h.app.session.history.length, 1);
  assert.match(h.el('thread').textContent, /HTTP ADAPTER · not verified/u);
});

test('DOM STUB: connected mode requires valid endpoint and consent before creating an adapter', async () => {
  const h = controlledMount();
  h.el('mode').value = 'http';
  fire(h.el('mode'), 'change');
  h.el('endpoint').value = 'https://example.org/answer';
  fire(h.el('endpoint'), 'input');
  assert.equal(h.factoryCalls.length, 0);
  submitQuestion(h);
  assert.equal(h.calls.length, 0);
  assert.match(h.el('input-error').textContent, /path/u);
  h.el('endpoint').value = '/api/answer';
  submitQuestion(h);
  assert.equal(h.factoryCalls.length, 0);
  assert.match(h.el('input-error').textContent, /Confirm that Send will transmit/u);
  h.el('network-consent').checked = true;
  fire(h.el('network-consent'), 'change');
  assert.equal(h.factoryCalls.length, 0);
  submitQuestion(h);
  assert.equal(h.calls.length, 1);
  assert.equal(h.factoryCalls[0].mode, 'http');
  assert.equal(h.factoryCalls[0].endpoint, '/api/answer');
  assert.equal(h.el('endpoint').disabled, true);
  assert.equal(h.el('network-consent').disabled, true);
  h.calls[0].reject(new Error('Synthetic service failure.'));
  await until(() => !h.app.session.pending, 'synthetic service failure');
  assert.equal(h.app.session.history[0].state, 'ERROR');
  assert.equal(h.factoryCalls.length, 1, 'controller must not silently create a fallback fixture');
  assert.match(h.el('thread').textContent, /Synthetic service failure/u);
  assert.match(h.el('mode-badge').textContent, /HTTP ADAPTER/u);
  fire(h.el('new-conversation'), 'click');
  assert.equal(h.el('endpoint').disabled, false);
  assert.equal(h.el('network-consent').checked, false);
});

test('DOM STUB: local case import preserves supplied provenance without upgrading fixture output', async () => {
  const h = controlledMount();
  // Authored test data exercising the forum_real enum; this is not a real case.
  const imported = {...structuredClone(questionCase), case_id: 'synthetic-import-provenance-test', kind: 'forum_real',
    question: '  An authored import test question, with preserved spaces.  ', partition: 'pilot_holdout', verification_status: 'VERIFIED',
    source_url: 'https://example.org/test-question', source_observed_at: '2026-10-18T00:00:00Z'};
  imported.question_version_context.datawedge_version = ' 15 ';
  loadFile(h, imported);
  await until(() => h.app.session.caseRecord !== null, 'local case import');
  assert.equal(h.calls.length, 0);
  assert.equal(h.factoryCalls.length, 0);
  assert.equal(h.el('question').value, imported.question);
  assert.equal(h.el('question').readOnly, true);
  assert.equal(h.el('ctx-datawedge_version').value, '15');
  assert.equal(h.app.session.caseRecord.case_id, imported.case_id);
  assert.equal(h.app.session.caseRecord.partition, 'pilot_holdout');
  assert.match(h.el('case-summary').textContent, /VERIFIED — not verified by this UI/u);
  assert.match(h.el('live-status').textContent, /No case data has been sent/u);
  fire(h.el('question-form'), 'submit');
  assert.equal(h.calls[0].request.case.case_id, imported.case_id);
  assert.equal(h.calls[0].request.case.kind, 'forum_real');
  assert.equal(h.calls[0].request.case.source_url, imported.source_url);
  assert.equal(h.calls[0].request.case.question, imported.question);
  h.calls[0].resolve(responseFor(h.calls[0].request));
  await until(() => !h.app.session.pending, 'imported question fixture response');
  assert.match(h.el('thread').textContent, /SYNTHETIC FIXTURE · local demo/u);
});

test('DOM STUB: imported LF, CRLF and CR questions retain canonical identity despite textarea normalization', async () => {
  for (const newline of ['\n', '\r\n', '\r']) {
    const h = controlledMount();
    const imported = {...structuredClone(questionCase), question: `Synthetic line one.${newline}Synthetic line two.`};
    loadFile(h, imported);
    await until(() => h.app.session.caseRecord !== null, 'newline case import');
    assert.equal(h.el('question').value, 'Synthetic line one.\nSynthetic line two.');
    assert.equal(h.app.session.caseRecord.question, imported.question);
    fire(h.el('question-form'), 'submit');
    assert.equal(h.calls.length, 1, 'a read-only display normalization must not reject the original case');
    assert.equal(h.calls[0].request.case.question, imported.question);
    assert.equal(h.app.session.history[0].text, imported.question);
    h.calls[0].resolve(responseFor(h.calls[0].request));
    await until(() => !h.app.session.pending, 'newline case response');
    assert.equal(h.app.session.history[0].state, 'ANSWERED');
  }
});

test('DOM STUB: malformed and answer-bearing imports leave a pending conversation intact', async () => {
  const h = controlledMount();
  h.el('ctx-datawedge_version').value = '15';
  submitQuestion(h, 'Keep this synthetic conversation intact.');
  const initial = h.app.session.history[0];
  const card = h.el('thread').children[0];
  for (const invalid of ['{broken JSON', {...questionCase, answer: 'Forbidden reference answer'}]) {
    loadFile(h, invalid);
    await until(() => h.el('input-error').textContent !== '', 'invalid import error');
    assert.equal(h.app.session.pending, true);
    assert.equal(h.calls[0].signal.aborted, false);
    assert.equal(h.app.session.history.length, 1);
    assert.equal(h.app.session.history[0].id, initial.id);
    assert.equal(h.el('thread').children[0], card);
    assert.equal(h.el('question').value, initial.text);
    assert.equal(h.el('ctx-datawedge_version').value, '15');
  }
  assert.match(h.el('input-error').textContent, /answer or scoring fields/u);
  h.calls[0].resolve(responseFor(h.calls[0].request));
  await until(() => !h.app.session.pending, 'original conversation after invalid import');
  assert.equal(h.app.session.history[0].state, 'ANSWERED');
  assert.doesNotMatch(h.el('thread').textContent, /Forbidden reference answer/u);
});

test('DOM STUB: a delayed file read cannot restore a case after new conversation or mode change', async () => {
  for (const action of ['reset', 'mode']) {
    const h = controlledMount();
    const fileRead = deferred();
    loadFile(h, questionCase, {textPromise: fileRead.promise});
    if (action === 'reset') fire(h.el('new-conversation'), 'click');
    else { h.el('mode').value = 'http'; fire(h.el('mode'), 'change'); }
    fileRead.resolve(JSON.stringify(questionCase));
    await flush();
    assert.equal(h.app.session.caseRecord, null);
    assert.equal(h.app.session.history.length, 0);
    assert.equal(h.el('question').value, '');
    assert.equal(h.el('question').readOnly, false);
    assert.equal(h.el('network-consent').checked, false);
    assert.equal(h.factoryCalls.length, 0);
    assert.match(h.el('case-summary').textContent, /No project case loaded/u);
  }
});

test('DOM STUB: hostile strings use text sinks and unsafe citations remain non-clickable', async () => {
  const h = controlledMount();
  const question = '<img src=x onerror="globalThis.__uiPayloadRan=true">';
  const context = '<svg onload="globalThis.__uiPayloadRan=true">';
  const payload = '<script>globalThis.__uiPayloadRan=true</script>';
  h.el('ctx-datawedge_version').value = context;
  submitQuestion(h, question);
  const response = responseFor(h.calls[0].request, payload);
  response.answer.clarifying_questions = [`Clarification: ${payload}`];
  response.answer.uncertainty = [`Uncertainty: ${payload}`];
  response.answer.citations = [{claim: `Claim: ${payload}`, evidence_id: 'hostile-fixture'}, {claim: `Unresolved: ${payload}`, evidence_id: 'missing-fixture'}];
  response.evidence = [{evidence_id: 'hostile-fixture', case_id: h.calls[0].request.case.case_id, url: 'javascript:globalThis.__uiPayloadRan=true',
    document_version: '<b>fixture-v1</b>', observed_at: '2026-10-18T00:00:00Z', content_sha256: null,
    supported_claims: [`Supplied support: ${payload}`], applicability: `Applicability: ${payload}`, uncertainty: [`Source uncertainty: ${payload}`]}];
  h.calls[0].resolve(response);
  await until(() => !h.app.session.pending, 'hostile text response');
  assert.equal(h.app.session.history[0].state, 'ANSWERED');
  const rendered = h.el('thread').textContent;
  for (const text of [question, context, payload, 'Clarification:', 'Uncertainty:', 'Claim:', 'Supplied support:', 'Applicability:', 'Source uncertainty:']) assert.ok(rendered.includes(text), `Expected literal rendered text: ${text}`);
  assert.match(rendered, /Link disabled: javascript:/u);
  assert.match(rendered, /Unresolved citation: missing-fixture/u);
  assert.equal([...walk(h.el('thread'))].filter(node => node.tagName === 'A').length, 0);
  assert.equal(h.doc.htmlSinkCalls.length, 0);
  assert.equal(h.doc.createdElements.some(node => ['SCRIPT', 'IMG', 'SVG', 'IFRAME'].includes(node.tagName)), false);
  assert.ok(h.doc.textWrites.some(write => write.text === payload));
  // The stub cannot execute a payload. These assertions establish controller
  // text-sink selection only; actual browser injection acceptance is NOT_RUN.
});
