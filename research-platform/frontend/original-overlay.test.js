'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const overlay = require('./original/enhancement/overlay.js');
const source = path.resolve(__dirname, '..');
const seed = JSON.parse(fs.readFileSync(path.join(source, 'data/seed.json'), 'utf8'));
const reviews = JSON.parse(fs.readFileSync(path.join(source, 'backend/source_review_data.json'), 'utf8'));
function detail(id) {
  const item = seed.cases.find(c => c.id === id);
  return { case: structuredClone(item), runs: structuredClone(seed.runs.filter(r => r.caseId === id)), ...(reviews[id] ? { sourceReview: structuredClone(reviews[id]) } : {}) };
}
function catalog() {
  return { mode: 'PUBLIC_READ_ONLY', cases: seed.cases.map(c => ({ id: c.id, question: c.question, recordedRunCount: seed.runs.filter(r => r.caseId === c.id).length })) };
}
const fakeWindow = fetch => ({ fetch, location: { origin: 'http://127.0.0.1:8765' }, AbortController, setTimeout, clearTimeout });

test('actual retained five-case, two-run API projection and source reviews satisfy the overlay contract', () => {
  assert.equal(overlay.validateCatalog(catalog()).length, 5);
  assert.equal(seed.runs.length, 2);
  for (const item of seed.cases) assert.equal(overlay.validateDetail(detail(item.id), item.id).case.id, item.id);
});
test('fails closed on non-public, duplicate, malformed and excessive catalog records', () => {
  for (const mode of ['PERSISTENT_REVIEW', undefined, 'public_read_only']) assert.throws(() => overlay.validateCatalog({ ...catalog(), mode }), /PUBLIC_READ_ONLY/);
  const duplicate = catalog(); duplicate.cases.push(duplicate.cases[0]); assert.throws(() => overlay.validateCatalog(duplicate));
  const malformed = catalog(); malformed.cases[0].id = '../analyses'; assert.throws(() => overlay.validateCatalog(malformed));
  malformed.cases[0].id = seed.cases[0].id; malformed.cases[0].recordedRunCount = -1; assert.throws(() => overlay.validateCatalog(malformed));
});
test('does not accept live AI, fabricated device verification or cross-case runs', () => {
  const id = seed.runs[0].caseId;
  for (const [key, value] of [['live', true], ['deviceTested', true], ['baselineEligible', true], ['kind', 'LIVE_MODEL'], ['caseId', 'wrong-case']]) {
    const record = detail(id); record.runs[0][key] = value; assert.throws(() => overlay.validateDetail(record, id), /unexpected record/);
  }
  assert.throws(() => overlay.validateDetail(detail(id), 'wrong-case'));
});
test('source review must retain explicit non-model, non-device status and digest', () => {
  const id = Object.keys(reviews)[0];
  for (const [key, value] of [['kind', 'MODEL'], ['modelRun', true], ['deviceTested', true], ['caseSha256', 'wrong']]) {
    const record = detail(id); record.sourceReview[key] = value; assert.throws(() => overlay.validateDetail(record, id));
  }
});
test('only allowlisted HTTPS source links pass; lookalikes, credentials and protocols fail closed', () => {
  assert.equal(overlay.safeSourceUrl('https://techdocs.zebra.com/datawedge/8-2/guide/'), 'https://techdocs.zebra.com/datawedge/8-2/guide/');
  for (const url of ['javascript:alert(1)', 'https://techdocs.zebra.com.evil.test/', 'https://techdocs.zebra.com@evil.test/', 'https://u:p@techdocs.zebra.com/', 'https://techdocs.zebra.com:444/', '//techdocs.zebra.com/', 'data:text/html,x', null]) assert.equal(overlay.safeSourceUrl(url), null);
});
test('case route rejects separators, traversal and arbitrary URLs', () => {
  assert.equal(overlay.casePath('DW-SO-67463829'), '/api/cases/DW-SO-67463829');
  for (const id of ['', '..', 'x/y', 'x%2Fy', 'x?y', 'https://evil.test', 'a'.repeat(121), undefined]) assert.throws(() => overlay.casePath(id));
});
test('reader makes only same-origin GET, refuses redirects, and never accepts write options', async () => {
  const calls = [];
  const reader = overlay.createReader(fakeWindow(async (...args) => { calls.push(args); return { ok: true, text: async () => '{"cases":[]}' }; }));
  await reader('/api/cases');
  assert.equal(calls[0][0], 'http://127.0.0.1:8765/api/cases');
  assert.equal(calls[0][1].method, 'GET'); assert.equal(calls[0][1].redirect, 'error');
  assert.equal(calls[0][1].credentials, 'same-origin'); assert.equal(calls[0][1].cache, 'no-store');
  assert.equal('body' in calls[0][1], false);
  for (const route of ['/api/analyses', '//evil.test/api/cases', 'https://evil.test/api/cases', '/api/cases/../health', '/api/cases/x%2Fy', '/api/cases?next=https://evil.test', '/api/cases\\x']) await assert.rejects(reader(route), /Unsupported/);
  assert.equal(calls.length, 1);
});
test('reader rejects bad HTTP, invalid/oversized JSON, errors and times out', async () => {
  await assert.rejects(overlay.createReader(fakeWindow(async () => ({ ok: false, status: 503 })))('/api/cases'), /HTTP 503/);
  for (const body of ['not JSON', 'a'.repeat(500001)]) await assert.rejects(overlay.createReader(fakeWindow(async () => ({ ok: true, text: async () => body })))('/api/cases'), /unexpected record/);
  await assert.rejects(overlay.createReader(fakeWindow(async () => { throw new TypeError('network'); }))('/api/cases'), /could not be reached/);
  const reader = overlay.createReader(fakeWindow(async (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  })), 5);
  await assert.rejects(reader('/api/cases'), /timed out/);
});
test('caller cancellation propagates into the fetch AbortController', async () => {
  const controller = new AbortController(); let aborted = false;
  const reader = overlay.createReader(fakeWindow(async (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => { aborted = true; reject(new DOMException('aborted', 'AbortError')); });
  })));
  const request = reader('/api/cases', controller.signal); controller.abort();
  await assert.rejects(request, /cancelled/); assert.equal(aborted, true);
});
test('implementation uses text rendering and no persistence, iframe or arbitrary HTML parsing', () => {
  const js = fs.readFileSync(path.join(__dirname, 'original/enhancement/overlay.js'), 'utf8');
  assert.doesNotMatch(js, /\b(innerHTML|outerHTML|insertAdjacentHTML|localStorage|sessionStorage|indexedDB|XMLHttpRequest|WebSocket|eval)\b/);
  assert.doesNotMatch(js, /createElement\(['"]iframe/);
  assert.match(js, /attachShadow\(\{ mode: 'open' \}\)/);
  assert.match(js, /\/original\/enhancement\/overlay\.css/);
});

test('actual screenshot-derived forum case is supported without invented observation time',()=>{
 const item=require('../tests/forum_case_fixture.json'); const value={case:item,runs:[],sourceReview:reviews[item.id]};
 assert.equal(overlay.validateDetail(value,item.id).case.sourceObservedAt,null);
 assert.ok(overlay.safeSourceUrl(item.sourceUrl));
 assert.equal(overlay.safeSourceUrl('https://developer.zebra.com.evil.example/'),null);
 const invalid=structuredClone(value);invalid.case.reportedContext.privateSecret='not allowed';
 assert.throws(()=>overlay.validateDetail(invalid,item.id));
});

test('supplied meeting web-thread case validates independently of historical replies',()=>{const item=require('../tests/web_forum_case_fixture.json'); assert.equal(overlay.validateDetail({case:item,runs:[],sourceReview:reviews[item.id]},item.id).runs.length,0);});
