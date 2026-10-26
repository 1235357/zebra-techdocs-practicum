'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('./review-workspace.js');
const [A, B] = api.CASE_IDS;
test('allowlist matches exact public seed and defaults never export', () => {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/seed.json'), 'utf8'));
  assert.deepEqual([...api.CASE_IDS].sort(), [...seed.cases.map(c => c.id), "ZF-TC52X-MAUI-SERIAL", "ZF-WEB-INTEGRATION"].sort());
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
  get('maintenance-reply').value = 'Please confirm the active profile.'; get('maintenance-reply').dispatch('input');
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
    s.setReply('Please confirm the active profile.'); s.update(field, 'NEEDS_REVISION');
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
  get('maintenance-reply').value = 'Please confirm the installed version.'; get('maintenance-reply').dispatch('input');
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

test('reply revisions invalidate every judgment; empty, stale and oversized drafts cannot export', () => {
  const s = api.createSession(); s.select(A);
  assert.equal(s.workflow().replyText, '');
  s.update('sourceSupport', 'SUPPORTED'); assert.equal(s.canExport(), false); assert.throws(() => s.packet());
  s.setReply('Confirm the active profile.'); assert.equal(s.workflow().revision, 1);
  assert.deepEqual(s.draft(), api.emptyDraft());
  for (const field of api.FIELDS) s.update(field, 'SUPPORTED');
  s.update('comment', 'Old revision comment');
  assert.equal(s.canExport(), true);
  const before = s.packet(); assert.equal(before.schemaVersion, '1.2');
  assert.equal(before.replyDraft.revision, before.replyDraft.reviewedRevision);
  s.setReply('Confirm the active profile and delivery mode.');
  assert.equal(s.workflow().revision, 2); assert.equal(s.workflow().reviewedRevision, null);
  assert.deepEqual(s.draft(), api.emptyDraft()); assert.equal(s.canExport(), false); assert.throws(() => s.packet());
  assert.equal(before.replyDraft.text, 'Confirm the active profile.');
  s.update('questionRelevance', 'SUPPORTED'); assert.equal(s.canExport(), true);
  s.setReply(s.workflow().replyText); assert.equal(s.workflow().revision, 2); assert.equal(s.canExport(), true);
  s.setReply('😀'.repeat(4001)); s.update('sourceSupport', 'SUPPORTED'); assert.equal(s.canExport(), false);
  s.setReply('   '); s.update('sourceSupport', 'SUPPORTED'); assert.equal(s.canExport(), false);
});
test('case-isolated prompt adoption is explicit and invalid inputs fail closed', () => {
  const s = api.createSession(); s.select(A, ['Check active profile.', 'Confirm delivery mode.']);
  assert.equal(s.workflow().replyText, ''); assert.equal(s.adoptPrompts(), true);
  assert.equal(s.workflow().replyText, 'Check active profile.\n\nConfirm delivery mode.');
  s.update('explanationDetail', 'SUPPORTED'); s.setPolicy('AUTOMATIC');
  s.select(B, ['Check installed version.']); assert.equal(s.workflow().replyText, '');
  assert.equal(s.workflow().policy, 'ASSISTED'); s.adoptPrompts();
  s.select(A); assert.equal(s.workflow().replyText, 'Check active profile.\n\nConfirm delivery mode.');
  assert.equal(s.workflow().policy, 'AUTOMATIC'); assert.equal(s.canExport(), true);
  assert.equal(s.adoptPrompts(), false); // old events have no prompts; manual editing remains usable
  s.select(null); assert.equal(s.setReply('orphan'), false); assert.equal(s.setPolicy('AUTOMATIC'), false);
  assert.equal(s.canExport(), false);
  for (const prompts of ['text', [null], [''], ['x'.repeat(2001)], ['a','b','c']]) {
    s.select(B, prompts); assert.deepEqual(s.workflow().prompts, []); assert.equal(s.adoptPrompts(), false);
  }
});
test('automatic policy never grants authority, executes a model or publishes even with complete review', () => {
  const s = api.createSession(); s.select(A); s.setReply('Please confirm your version.');
  for (const field of api.FIELDS) s.update(field, 'SUPPORTED');
  assert.equal(s.packet().policyPreview.state, 'REQUIRES_HUMAN');
  assert.equal(s.setPolicy('AUTOMATIC'), true);
  const packet = s.packet();
  assert.equal(packet.policyPreview.state, 'BLOCKED');
  assert.equal(packet.policyPreview.forumConnection, 'NOT_CONNECTED');
  assert.equal(packet.policyPreview.executionAuthorization, 'NOT_GRANTED');
  assert.equal(packet.publication, 'NOT_SENT'); assert.equal(packet.modelExecution, 'NOT_RUN');
  assert.equal(s.setPolicy('EXECUTE'), false); assert.throws(() => api.policyPlan('EXECUTE'));
});
test('DOM prompt adoption and policy preview never post; reply editing revokes export', () => {
  const h = harness(), nodes = () => all(h.host), get = id => nodes().find(n => n.id === id);
  const download = nodes().find(n => n.tagName === 'button' && n.textContent.startsWith('Export'));
  const adopt = nodes().find(n => n.tagName === 'button' && n.textContent.startsWith('Use existing'));
  h.event({ caseId: A, clarificationPrompts: ['<script>literal only</script>'], executionAuthorization: 'GRANTED' });
  const reply = get('maintenance-reply'); assert.equal(reply.value, ''); assert.equal(download.disabled, true);
  adopt.click(); assert.equal(reply.value, '<script>literal only</script>'); assert.equal(h.downloads.length, 0);
  const choice = get('human-review-questionRelevance'); choice.value = 'SUPPORTED'; choice.dispatch('change');
  assert.equal(download.disabled, false);
  const policy = get('maintenance-policy'); policy.value = 'AUTOMATIC'; policy.dispatch('change');
  assert.match(get('maintenance-plan').textContent, /BLOCKED/); assert.equal(h.downloads.length, 0);
  download.click(); assert.equal(JSON.parse(h.blobs[0].parts[0]).publication, 'NOT_SENT');
  reply.value = 'Changed'; reply.dispatch('input'); assert.equal(download.disabled, true);
  assert.equal(choice.value, 'NOT_REVIEWED'); download.click(); assert.equal(h.downloads.length, 1);
  assert.equal(nodes().some(n => n.tagName === 'script'), false);
});
