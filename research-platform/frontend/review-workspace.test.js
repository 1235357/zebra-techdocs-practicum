'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('./review-workspace.js');
const [A, B] = api.CASE_IDS;
test('allowlist matches exact public seed and defaults never export', () => {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/seed.json'), 'utf8'));
  assert.deepEqual([...api.CASE_IDS].sort(), seed.cases.map(c => c.id).sort());
  const draft = api.emptyDraft(); draft.comment = 'A comment alone is not review';
  assert.equal(api.canExport(A, draft), false);
  assert.throws(() => api.createPacket(A, draft));
});
test('export schema is explicit and defensive, comments preserve literal text', () => {
  const hostile = '<img src=x onerror=alert(1)> & </script>';
  const draft = { ...api.emptyDraft(), sourceSupport: 'SUPPORTED', comment: hostile };
  const packet = api.createPacket(A, draft);
  assert.deepEqual(Object.keys(packet).sort(), ['schemaVersion', 'kind', 'caseId', 'review', 'modelExecution', 'customerAcceptance', 'deviceExecution', 'benchmark', 'assessmentProvenance'].sort());
  assert.equal(packet.kind, 'HUMAN_DEMO_REVIEW'); assert.equal(packet.schemaVersion, '1.1');
  assert.equal(packet.modelExecution, 'NOT_RUN'); assert.equal(packet.deviceExecution, 'NOT_RUN');
  assert.equal(packet.benchmark, 'NOT_RUN'); assert.equal(packet.customerAcceptance, 'NOT_ESTABLISHED');
  assert.equal(JSON.parse(JSON.stringify(packet)).review.comment, hostile);
  draft.comment = 'changed'; assert.equal(packet.review.comment, hostile);
  for (const field of api.FIELDS) assert.throws(() => api.createPacket(A, { ...draft, [field]: 'APPROVED' }));
  assert.throws(() => api.createPacket('unknown', draft));
  assert.throws(() => api.createPacket(A, { ...draft, secret: 'no extra properties' }));
  assert.equal(api.canExport(A, { ...draft, comment: '😀'.repeat(1000) }), true);
  assert.equal(api.canExport(A, { ...draft, comment: '😀'.repeat(1001) }), false);
});
test('draft isolation, null lifecycle, unknown events and reset', () => {
  const s = api.createSession(); assert.equal(s.selected(), null); assert.equal(s.draft(), null);
  assert.equal(s.update('comment', 'orphan'), false);
  s.select(A); s.update('sourceSupport', 'SUPPORTED'); s.update('comment', 'A');
  const copy = s.draft(); copy.comment = 'mutated'; assert.equal(s.draft().comment, 'A');
  s.select(B); assert.deepEqual(s.draft(), api.emptyDraft()); s.update('comment', 'B');
  s.select(null); assert.equal(s.selected(), null); assert.throws(() => s.packet());
  assert.equal(s.select('__proto__'), false); assert.equal(s.selected(), null);
  s.select(A); assert.equal(s.draft().comment, 'A'); s.reset(); assert.deepEqual(s.draft(), api.emptyDraft());
  s.select(B); assert.equal(s.draft().comment, 'B');
  assert.equal(api.createSession().draft(), null);
});
class Node {
  constructor(tag) { this.tagName = tag; this.children = []; this.listeners = {}; this.attributes = {}; this.value = ''; this.textContent = ''; }
  append(...nodes) { nodes.forEach(n => { n.parent = this; this.children.push(n); }); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(k, v) { this.attributes[k] = v; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  dispatch(k) { for (const fn of this.listeners[k] || []) fn({ target: this }); }
  click() { this.dispatch('click'); }
  remove() { this.parent.children = this.parent.children.filter(n => n !== this); }
}
function harness() {
  const host = new Node('section'), listeners = {}, blobs = [], urls = [], downloads = [];
  const win = { document: { getElementById: () => host, createElement(tag) { const n = new Node(tag); if (tag === 'a') n.addEventListener('click', () => downloads.push(n.download)); return n; } },
    location: { hash: '#case=' + A }, addEventListener(k, fn) { (listeners[k] ||= []).push(fn); },
    Blob: class { constructor(parts, options) { blobs.push({ parts, options }); } },
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL: u => urls.push(u) }, setTimeout: fn => fn(),
    fetch() { throw new Error('No network allowed'); } };
  for (const key of ['localStorage', 'sessionStorage']) Object.defineProperty(win, key, { get() { throw new Error('No storage allowed'); } });
  Object.defineProperty(win.document, 'cookie', { get() { throw new Error('No cookie allowed'); }, set() { throw new Error('No cookie allowed'); } });
  const controller = api.mount(win);
  return { win, host, controller, listeners, blobs, urls, downloads, event: detail => (listeners['zebra-case-selected'] || []).forEach(fn => fn({ detail })) };
}
const all = n => [n, ...n.children.flatMap(all)];
test('DOM lifecycle, explicit export only, literal input and single mount', () => {
  const h = harness(), nodes = () => all(h.host), get = id => nodes().find(n => n.id === id);
  const button = nodes().find(n => n.tagName === 'button' && n.textContent.startsWith('Export'));
  const reset = nodes().find(n => n.tagName === 'button' && n.textContent.startsWith('Reset'));
  assert.equal(h.controller.session.selected(), null); assert.equal(button.disabled, true);
  assert.equal(api.mount(h.win), h.controller); assert.equal(h.listeners['zebra-case-selected'].length, 1);
  h.event({ caseId: A }); assert.equal(h.downloads.length, 0);
  const comment = get('human-review-comment'); comment.value = '<script>bad()</script>'; comment.dispatch('input');
  assert.equal(button.disabled, true);
  const select = get('human-review-sourceSupport'); select.value = 'SUPPORTED'; select.dispatch('change');
  assert.equal(button.disabled, false); assert.equal(h.downloads.length, 0);
  button.click(); assert.deepEqual(h.downloads, ['human-demo-review-' + A + '.json']);
  assert.equal(JSON.parse(h.blobs[0].parts[0]).review.comment, comment.value); assert.deepEqual(h.urls, ['blob:test']);
  assert.equal(nodes().some(n => n.tagName === 'script'), false);
  h.event({ caseId: null }); assert.equal(button.disabled, true); button.click(); assert.equal(h.downloads.length, 1);
  h.event({ caseId: B }); assert.equal(comment.value, '');
  h.event({ caseId: A }); assert.equal(comment.value, '<script>bad()</script>');
  h.event({ caseId: 'unknown' }); h.event({}); assert.equal(h.controller.session.selected(), A);
  comment.value = '😀'.repeat(1001); comment.dispatch('input'); assert.equal(button.disabled, true); button.click(); assert.equal(h.downloads.length, 1);
  reset.click(); assert.equal(comment.value, ''); assert.equal(button.disabled, true);
  assert.equal(harness().controller.session.selected(), null);
});

// Client-requested judgments are separate, explicit human choices, not scores.
test('question relevance and explanation detail require explicit judgment and survive per-case export', () => {
  assert.deepEqual(api.FIELDS, ['questionRelevance', 'explanationDetail', 'sourceSupport', 'clarificationSufficiency', 'unresolvedBoundary']);
  for (const field of ['questionRelevance', 'explanationDetail']) {
    const s = api.createSession(); s.select(A);
    assert.equal(s.draft()[field], 'NOT_REVIEWED');
    assert.equal(api.canExport(A, s.draft()), false);
    assert.equal(s.update(field, 5), false);
    assert.equal(s.update(field, 'CUSTOMER_ACCEPTED'), false);
    s.update(field, 'NEEDS_REVISION');
    const packet = s.packet();
    assert.equal(packet.review[field], 'NEEDS_REVISION');
    assert.deepEqual(Object.keys(packet.review).sort(), [...api.FIELDS, 'comment'].sort());
    assert.equal(packet.customerAcceptance, 'NOT_ESTABLISHED');
    assert.equal(packet.benchmark, 'NOT_RUN');
    const missing = { ...s.draft() }; delete missing[field];
    assert.equal(api.validDraft(missing), false);
    s.select(B); assert.equal(s.draft()[field], 'NOT_REVIEWED');
    s.select(null); assert.throws(() => s.packet());
    s.select(A); assert.equal(s.draft()[field], 'NEEDS_REVISION');
    s.reset(); assert.equal(s.draft()[field], 'NOT_REVIEWED');
  }
});
test('new review controls are labelled, independently editable and exported only after click', () => {
  const h = harness(), nodes = () => all(h.host), get = id => nodes().find(n => n.id === id);
  const button = nodes().find(n => n.tagName === 'button' && n.textContent.startsWith('Export'));
  h.event({ caseId: A });
  for (const [field, choice] of [['questionRelevance', 'SUPPORTED'], ['explanationDetail', 'INSUFFICIENT_EVIDENCE']]) {
    const select = get('human-review-' + field);
    assert.ok(nodes().some(n => n.tagName === 'label' && n.attributes.for === select.id));
    assert.equal(select.value, 'NOT_REVIEWED');
    select.value = choice; select.dispatch('change');
    assert.equal(h.downloads.length, 0);
  }
  assert.equal(button.disabled, false); button.click();
  const packet = JSON.parse(h.blobs[0].parts[0]);
  assert.equal(packet.review.questionRelevance, 'SUPPORTED');
  assert.equal(packet.review.explanationDetail, 'INSUFFICIENT_EVIDENCE');
  assert.equal(packet.review.sourceSupport, 'NOT_REVIEWED');
  h.event({ caseId: B }); assert.equal(get('human-review-questionRelevance').value, 'NOT_REVIEWED');
  assert.equal(button.disabled, true);
  h.event({ caseId: A }); assert.equal(get('human-review-explanationDetail').value, 'INSUFFICIENT_EVIDENCE');
});
