import test from 'node:test';
import assert from 'node:assert/strict';
import {Conversation, normalizeContext, validateTimestamp, safeCitationURL, validateEndpoint, validateCase, parseCaseFile, makeSyntheticCase, validateRequest, validateResponse} from '../core.mjs';

const answer = (id, status = 'ANSWERED') => ({answer: {case_id: id, status, answer: status === 'ANSWERED' ? 'Synthetic lifecycle test response.' : null,
  clarifying_questions: status === 'NEEDS_CLARIFICATION' ? ['Which version?'] : [], citations: [], uncertainty: [], model_run_id: null}, evidence: []});
const immediate = {answer: async req => answer(req.case.case_id)};
const modeLabel = 'SYNTHETIC FIXTURE · test only';
const options = {adapter: immediate, modeLabel};
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => {resolve = a; reject = b;}); return {promise, resolve, reject}; };
const evidence = id => ({evidence_id: 'fixture-e1', case_id: id, url: 'https://example.com/fixture', document_version: 'fixture-v1',
  observed_at: '2026-10-18T00:00:00Z', content_sha256: null, supported_claims: ['Synthetic claim.'], applicability: 'Synthetic validation only.', uncertainty: []});

test('context normalizes documented unknowns without declaring compatibility', () => {
  for (const value of ['', ' ', ' UNKNOWN ', 'N/A', 'Not Known', '?', null]) assert.equal(normalizeContext({datawedge_version: value}).datawedge_version, null);
  const original = {datawedge_version: ' 15.0 ', feature: 'Intent'};
  assert.deepEqual(normalizeContext(original), {device_model: null, android_version: null, build_version: null, scan_engine: null, datawedge_version: '15.0', feature: 'Intent'});
  assert.equal(original.datawedge_version, ' 15.0 ');
  assert.equal(normalizeContext({feature: '未知'}).feature, '未知');
  for (const bad of [{serial_number: 'not-accepted'}, {feature: 15}, {feature: 'x'.repeat(161)}, []]) assert.throws(() => normalizeContext(bad));
});
test('question-only import preserves identity/provenance and rejects answer/score fields', () => {
  const record = {...makeSyntheticCase('  Synthetic import question  ', {}, 'frozen-question-1'), kind: 'forum_real', source_url: 'https://example.com/forum/synthetic-case', source_observed_at: '2026-10-18T00:00:00Z', partition: 'pilot_holdout'};
  const parsed = parseCaseFile(JSON.stringify(record));
  assert.equal(parsed.question, record.question); assert.equal(parsed.case_id, record.case_id); assert.equal(parsed.partition, 'pilot_holdout');
  assert.equal(parsed.verification_status, 'PENDING');
  for (const key of ['answer', 'evidence', 'reference_answer', 'review', 'score']) assert.throws(() => validateCase({...record, [key]: 'not allowed'}));
  assert.throws(() => validateCase({...record, source_url: null}));
  assert.throws(() => validateCase({...record, source_url: 'https://localhost/private'}));
  assert.throws(() => parseCaseFile('{bad json'));
  assert.throws(() => parseCaseFile(' '.repeat(16385)));
  const missing = {...record}; delete missing.missing_facts; assert.throws(() => validateCase(missing));
});
test('calendar validation preserves valid timestamp and rejects coercible invalid dates', () => {
  for (const stamp of ['2024-02-29T23:59:59Z', '2026-10-18T09:30:00.123+05:30']) assert.equal(validateTimestamp(stamp), stamp);
  for (const stamp of ['2026-02-29T00:00:00Z', '2026-04-31T00:00:00Z', '2026-10-18', '2026-10-18T24:00:00Z', '2026-10-18T00:00:60Z', '2026-10-18T00:00:00+24:00']) assert.throws(() => validateTimestamp(stamp));
});
test('link policy leaves malicious and credentialed destinations inert', () => {
  const origin = 'http://127.0.0.1:8765';
  assert.equal(safeCitationURL(`${origin}/fixtures/source.html`, origin), `${origin}/fixtures/source.html`);
  assert.equal(safeCitationURL('https://example.com/path#anchor', origin), 'https://example.com/path#anchor');
  for (const url of ['javascript:alert(1)', 'data:text/html,<script>x</script>', 'file:///tmp/test', '//example.com', 'https://a:b@example.com/', 'http://example.com/', 'https://example.com/\nattack', 'https:\\example.com', 'relative.html']) assert.equal(safeCitationURL(url, origin), null);
});
test('endpoint is a same-origin path with no query credentials or protocol-relative escape', () => {
  assert.equal(validateEndpoint('/api/answer', 'http://127.0.0.1:8765'), 'http://127.0.0.1:8765/api/answer');
  for (const value of ['https://example.com/api', '//example.com/api', '/api?token=fake', '/api#x', '/api\\x', '/a b', 'api']) assert.throws(() => validateEndpoint(value, 'http://127.0.0.1:8765'));
});
test('response validation rejects empty answered and whitespace-only clarifications', () => {
  const a = answer('case1'); a.answer.answer = ' '; assert.throws(() => validateResponse(a, 'case1'));
  for (const questions of [[], [''], ['   '], ['Which version?', ' ']]) {
    const r = answer('case1', 'NEEDS_CLARIFICATION'); r.answer.clarifying_questions = questions; assert.throws(() => validateResponse(r, 'case1'));
  }
  assert.equal(validateResponse(answer('case1', 'INSUFFICIENT_EVIDENCE'), 'case1').answer.status, 'INSUFFICIENT_EVIDENCE');
});
test('response rejects wrong case, duplicate evidence, invalid hashes and dates', () => {
  const r = answer('case1'); r.evidence = [evidence('case1')];
  assert.throws(() => validateResponse(r, 'other-case'));
  assert.throws(() => validateResponse({...r, evidence: [evidence('case1'), evidence('case1')]}, 'case1'));
  for (const patch of [{case_id: 'other'}, {content_sha256: 'unknown'}, {observed_at: '2026-02-30T00:00:00Z'}]) assert.throws(() => validateResponse({...r, evidence: [{...evidence('case1'), ...patch}]}, 'case1'));
});
test('unresolved references and inert text survive validation without gaining verification', () => {
  const r = answer('case1'); const payload = '<img src=x onerror="globalThis.injected=true">';
  r.answer.answer = payload; r.answer.citations = [{claim: payload, evidence_id: 'missing'}];
  r.answer.unused_html = '<script>not interpreted</script>';
  const parsed = validateResponse(r, 'case1');
  assert.equal(parsed.answer.answer, payload); assert.equal(parsed.answer.citations[0].evidence_id, 'missing'); assert.equal(parsed.evidence.length, 0);
  assert.equal('unused_html' in parsed.answer, false); assert.equal(parsed.answer.model_run_id, null);
});
test('request prohibits answer-bearing envelope and inconsistent latest context', () => {
  const r = {contract_version: '1.0', case: makeSyntheticCase('Question', {datawedge_version: '15.0'}), turns: []};
  assert.deepEqual(validateRequest(r).turns, []);
  assert.throws(() => validateRequest({...r, answers: []}));
  assert.throws(() => validateRequest({...r, turns: [{turn_id: 't1', text: 'Follow-up', question_version_context: {datawedge_version: '14.0'}}]}));
});
test('each response captures immutable context and only user supplements enter requests', async () => {
  const sent = []; const s = new Conversation();
  const opt = {adapter: {answer: async req => {sent.push(structuredClone(req)); req.case.question = 'adapter mutation'; return answer(req.case.case_id);}}, modeLabel};
  const context = {datawedge_version: '15.0'};
  await s.submit('Original question', context, opt); context.datawedge_version = '16.0';
  await s.submit('Version changed', context, opt);
  assert.equal(s.caseRecord.question, 'Original question'); assert.equal(s.history[0].context.datawedge_version, '15.0');
  assert.equal(s.history[1].context.datawedge_version, '16.0'); assert.equal(sent[1].case.case_id, sent[0].case.case_id);
  assert.equal(sent[1].turns.length, 1); assert.equal(sent[1].turns[0].text, 'Version changed'); assert.equal('answer' in sent[1].turns[0], false);
  const view = s.history; view[0].context.datawedge_version = 'tampered'; assert.equal(s.history[0].context.datawedge_version, '15.0');
});
test('cancelled adapter that ignores abort cannot settle the turn late', async () => {
  const late = deferred(); const s = new Conversation(); const running = s.submit('Cancel me', {}, {adapter: {answer: () => late.promise}, modeLabel});
  assert.equal(s.pending, true); assert.throws(() => s.submit('Duplicate', {}, options));
  const id = s.caseRecord.case_id; assert.equal(s.cancel(), true);
  late.resolve(answer(id)); await running; assert.equal(s.history[0].state, 'cancelled'); assert.equal(s.pending, false);
});
test('late rejection after reset cannot clear the newer request pending state', async () => {
  const old = deferred(), current = deferred(); const s = new Conversation();
  const first = s.submit('Old question', {}, {adapter: {answer: () => old.promise}, modeLabel});
  s.reset(); const second = s.submit('Current question', {}, {adapter: {answer: () => current.promise}, modeLabel});
  old.reject(new Error('late old failure')); await first;
  assert.equal(s.pending, true); assert.equal(s.history.length, 1); assert.equal(s.history[0].text, 'Current question');
  current.resolve(answer(s.caseRecord.case_id)); await second; assert.equal(s.history[0].state, 'ANSWERED');
});
test('retry reuses the exact failed snapshot without a duplicate supplement', async () => {
  const sent = []; let failures = 0;
  const opt = {modeLabel, adapter: {answer: async r => {sent.push(structuredClone(r)); if (r.turns.length && failures++ === 0) throw new Error('synthetic failure'); return answer(r.case.case_id);}}};
  const s = new Conversation(); await s.submit('Initial', {}, opt); await s.submit('Supplement', {datawedge_version: '15'}, opt);
  assert.equal(s.history[1].state, 'ERROR'); const before = s.history[1].request;
  await s.retry(); assert.equal(s.history.length, 2); assert.deepEqual(sent[2], before); assert.equal(sent[2].turns.length, 1); assert.equal(s.history[1].state, 'ANSWERED');
});
test('new follow-up after cancelled supplement retains that user supplement once', async () => {
  const late = deferred(); const calls = []; let count = 0;
  const adapter = {answer: r => {calls.push(structuredClone(r)); return ++count === 2 ? late.promise : Promise.resolve(answer(r.case.case_id));}};
  const s = new Conversation(); await s.submit('Initial', {}, {adapter, modeLabel});
  const cancelled = s.submit('Cancelled supplement', {datawedge_version: '15'}, {adapter, modeLabel}); s.cancel();
  await s.submit('New supplement', {datawedge_version: '16'}, {adapter, modeLabel});
  assert.deepEqual(calls[2].turns.map(t => t.text), ['Cancelled supplement', 'New supplement']);
  late.resolve(answer(s.caseRecord.case_id)); await cancelled; assert.equal(s.history[1].state, 'cancelled'); assert.equal(s.history[2].state, 'ANSWERED');
});
test('invalid import leaves pending conversation intact; valid import invalidates late response', async () => {
  const late = deferred(); const s = new Conversation();
  const run = s.submit('Original', {}, {adapter: {answer: () => late.promise}, modeLabel}); const originalId = s.caseRecord.case_id;
  assert.throws(() => s.loadCase({question: 'incomplete'})); assert.equal(s.pending, true); assert.equal(s.caseRecord.case_id, originalId);
  s.loadCase(makeSyntheticCase('Imported question', {}, 'imported-id')); assert.equal(s.pending, false); assert.equal(s.history.length, 0);
  late.resolve(answer(originalId)); await run; assert.equal(s.caseRecord.case_id, 'imported-id'); assert.equal(s.history.length, 0);
});
test('twenty user turns means original plus 19 supplements; overflow preserves history', async () => {
  const s = new Conversation(); await s.submit('Initial', {}, options);
  for (let i = 1; i <= 19; ++i) await s.submit(`Supplement ${i}`, {}, options);
  assert.equal(s.history.length, 20); assert.equal(s.history.at(-1).request.turns.length, 19);
  assert.throws(() => s.submit('Overflow', {}, options)); assert.equal(s.history.length, 20);
});
