'use strict';
// Minimal SYNTHETIC DOM double. Proves contract/state behavior, NOT browser rendering.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mount } = require('./original/enhancement/overlay.js');
const source = path.resolve(__dirname, '..');
const seed = JSON.parse(fs.readFileSync(path.join(source, 'data/seed.json'), 'utf8'));
const reviews = JSON.parse(fs.readFileSync(path.join(source, 'backend/source_review_data.json'), 'utf8'));
const catalog = { mode: 'PUBLIC_READ_ONLY', cases: seed.cases.map(c => ({ id: c.id, question: c.question, recordedRunCount: seed.runs.filter(r => r.caseId === c.id).length })) };
const details = id => ({ case: seed.cases.find(c => c.id === id), runs: seed.runs.filter(r => r.caseId === id), ...(reviews[id] ? { sourceReview: reviews[id] } : {}) });
const response = value => ({ ok: true, text: async () => JSON.stringify(value) });
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
class Node {
  constructor(tag, document) { this.tagName = tag; this.ownerDocument = document; this.children = []; this.attributes = {}; this.listeners = new Map(); this._text = ''; this.hidden = false; this.parentNode = null; }
  set textContent(text) { this._text = text; this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  getAttribute(key) { return this.attributes[key] ?? null; }
  append(...nodes) { for (const node of nodes) { node.parentNode = this; this.children.push(node); } }
  replaceChildren(...nodes) { this.children.forEach(node => { node.parentNode = null; }); this.children = []; this._text = ''; this.append(...nodes); }
  attachShadow() { this.shadowRoot = new Node('#shadow', this.ownerDocument); this.shadowRoot.host = this; return this.shadowRoot; }
  contains(node) { return this === node || this.children.some(child => child.contains(node)); }
  get isConnected() { return this === this.ownerDocument.body || !!this.parentNode?.isConnected || !!this.host?.isConnected; }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  emit(type, data = {}) { for (const fn of this.listeners.get(type) || []) fn(data); }
  focus() { for (const host of this.ownerDocument.body.children) if (host.shadowRoot) host.shadowRoot.activeElement = null; let root = this; while (root.parentNode) root = root.parentNode; if (root.host) { root.activeElement = this; this.ownerDocument.activeElement = root.host; } else this.ownerDocument.activeElement = this; }
  remove() { if (this.parentNode) { const p = this.parentNode; p.children.splice(p.children.indexOf(this), 1); this.parentNode = null; } }
}
function fixture(fetchImpl) {
  const calls = [];
  const doc = { createElement(tag) { return new Node(tag, this); } };
  doc.body = doc.createElement('body');
  const original = doc.createElement('main'); original.textContent = 'SYNTHETIC ORIGINAL FIXTURE';
  const control = doc.createElement('button'); control.textContent = 'Synthetic original control';
  doc.body.append(original, control); control.focus();
  const win = { document: doc, location: { protocol: 'http:', origin: 'http://127.0.0.1:8765' }, AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => { calls.push({ url, options }); return fetchImpl ? fetchImpl(url, options) : response(url.endsWith('/api/cases') ? catalog : details(url.split('/').pop())); } };
  return { win, doc, original, control, calls };
}
function find(root, predicate) { if (predicate(root)) return root; for (const child of root.children) { const result = find(child, predicate); if (result) return result; } return null; }
const get = (api, id) => find(api.host.shadowRoot, node => node.id === id);
const byText = (api, text) => find(api.host.shadowRoot, node => node._text === text);
const byClass = (api, cls) => find(api.host.shadowRoot, node => node.className === cls);

test('Original mode preserves original node identity and handlers; fetch starts only in Enhanced', async () => {
  const { win, doc, original, control, calls } = fixture(); let clicks = 0; control.addEventListener('click', () => clicks++);
  const api = mount(win); assert.equal(mount(win), api); assert.equal(calls.length, 0); assert.equal(doc.body.children.length, 3);
  assert.equal(doc.body.children[0], original); assert.equal(doc.activeElement, control);
  api.setMode('enhanced'); await flush();
  assert.equal(calls.length, 2); assert.equal(get(api, 'ze-case').children.length, 5);
  assert.match(api.host.shadowRoot.textContent, /Historical exploratory evidence/);
  api.setMode('original'); control.emit('click'); assert.equal(clicks, 1);
  assert.equal(get(api, 'ze-panel').hidden, true); api.detach(); assert.deepEqual(doc.body.children, [original, control]);
  assert.equal(original.textContent, 'SYNTHETIC ORIGINAL FIXTURE');
});
test('public-case changes render real review and missing context, never invented responses', async () => {
  const { win } = fixture(); const api = mount(win); api.setMode('enhanced'); await flush();
  const select = get(api, 'ze-case'); select.value = 'DW-SO-63054714'; select.emit('change'); await flush();
  assert.match(api.host.shadowRoot.textContent, /Official-documentation review/);
  assert.match(api.host.shadowRoot.textContent, /No recorded model response is available/);
  assert.match(api.host.shadowRoot.textContent, /VERSION_FAMILY_MATCH_NOT_DEVICE_VERIFIED/);
  select.value = 'DW-SO-76280041'; select.emit('change'); await flush();
  assert.match(api.host.shadowRoot.textContent, /Not established: Android version; Installed DataWedge version/);
  assert.match(byClass(api, 'ze-workbench').href, /\/#case=DW-SO-76280041$/);
  api.detach();
});
test('scoped Escape restores trigger focus; detach restores original focus', async () => {
  const { win, doc, control } = fixture(); const api = mount(win); api.setMode('enhanced'); await flush();
  const shadow = api.host.shadowRoot; get(api, 'ze-case').focus();
  let prevented = false; shadow.emit('keydown', { key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, true); assert.equal(api.mode, 'original');
  assert.equal(shadow.activeElement, byText(api, 'Enhanced'));
  api.detach(); assert.equal(doc.activeElement, control);
});
test('switching to Original cancels fetch and ignores stale response even if transport does not abort', async () => {
  let pending; const { win, calls } = fixture(() => new Promise(resolve => { pending = resolve; }));
  const api = mount(win); api.setMode('enhanced'); assert.equal(calls.length, 1);
  api.setMode('original'); assert.equal(calls[0].options.signal.aborted, true);
  pending(response(catalog)); await flush();
  assert.equal(calls.length, 1); assert.equal(get(api, 'ze-case').children.length, 1);
  assert.equal(get(api, 'ze-panel').hidden, true); api.detach();
});
test('rapid selections ignore an older delayed detail response', async () => {
  let pending;
  const { win } = fixture(url => url.endsWith('/DW-SO-58771736') ? new Promise(resolve => { pending = resolve; }) : Promise.resolve(response(url.endsWith('/api/cases') ? catalog : details(url.split('/').pop()))));
  const api = mount(win); api.setMode('enhanced'); await flush(); const select = get(api, 'ze-case');
  select.value = 'DW-SO-58771736'; select.emit('change'); select.value = 'DW-SO-63054714'; select.emit('change'); await flush();
  pending(response(details('DW-SO-58771736'))); await flush();
  assert.equal(byClass(api, 'ze-eyebrow').textContent, 'DW-SO-63054714'); api.detach();
});
test('non-public catalog is refused before case detail; retry can recover', async () => {
  let blocked = true;
  const { win, calls } = fixture(url => Promise.resolve(response(blocked ? { mode: 'PERSISTENT_REVIEW', cases: [] } : url.endsWith('/api/cases') ? catalog : details(url.split('/').pop()))));
  const api = mount(win); api.setMode('enhanced'); await flush();
  assert.equal(calls.length, 1); assert.equal(get(api, 'ze-case').disabled, true);
  assert.match(api.host.shadowRoot.textContent, /requires the fixed PUBLIC_READ_ONLY/);
  blocked = false; byText(api, 'Retry loading evidence').emit('click'); await flush();
  assert.equal(calls.length, 3); assert.equal(get(api, 'ze-case').disabled, false); api.detach();
});
test('API text remains literal and unsupported source links are withheld', async () => {
  const bad = structuredClone(details('DW-SO-67463829'));
  bad.case.question = '<img src=x onerror=evil()>Test'; bad.case.sourceUrl = 'javascript:alert(1)';
  const { win } = fixture(url => Promise.resolve(response(url.endsWith('/api/cases') ? catalog : bad)));
  const api = mount(win); api.setMode('enhanced'); await flush();
  assert.ok(byText(api, bad.case.question)); assert.equal(byText(api, bad.case.question).children.length, 0);
  assert.match(api.host.shadowRoot.textContent, /source link withheld/);
  assert.equal(find(api.host.shadowRoot, node => node.tagName === 'img'), null); api.detach();
});

test('meeting findings reuse the exact selected recorded review and case-specific checks without new calls', async () => {
  const { win, calls } = fixture(); const api = mount(win); api.setMode('enhanced'); await flush();
  const select = get(api, 'ze-case');
  for (const id of ['DW-SO-67463829', 'DW-SO-76280041']) {
    const before = calls.length; select.value = id; select.emit('change'); await flush();
    assert.equal(calls.length, before + 1);
    const finding = byClass(api, 'ze-section ze-meeting-findings');
    const run = seed.runs.find(run => run.caseId === id);
    assert.ok(finding.textContent.includes(run.steps.find(step => step.title.startsWith('6 / ')).text));
    assert.ok(finding.textContent.includes(run.id));
    assert.match(finding.textContent, /planned only \/ NOT_RUN/);
    assert.match(finding.textContent, /No baseline result, measured improvement or customer acceptance/);
    const checks = byClass(api, 'ze-checks'); assert.equal(checks.children.length, 2);
    assert.match(checks.textContent, id === 'DW-SO-67463829' ? /do not assume how Delphi/ : /before applying the supplied 15.0 documentation/);
    assert.doesNotMatch(checks.textContent, id === 'DW-SO-67463829' ? /one button press/ : /Delphi/);
  }
  assert.ok(calls.every(call => call.options.method === 'GET'));
  api.detach();
});
test('source-only and absent-evidence cases never inherit a recorded finding or manufacture a model response', async () => {
  const { win } = fixture(); const api = mount(win); api.setMode('enhanced'); await flush();
  const select = get(api, 'ze-case');
  for (const id of ['DW-SO-63054714', 'DW-SO-58771736', 'DW-SO-69180232']) {
    select.value = id; select.emit('change'); await flush();
    const finding = byClass(api, 'ze-section ze-meeting-findings');
    assert.doesNotMatch(finding.textContent, /Recorded review ·|209 words|190whitespace/);
    assert.match(finding.textContent, /no response or score is supplied/);
    if (reviews[id]) assert.ok(finding.textContent.includes(reviews[id].finding));
    else assert.match(finding.textContent, /No recorded review finding is available/);
  }
  api.detach();
});
test('new recap clears while another case loads and renders API review text literally', async () => {
  let pending;
  const { win } = fixture(url => {
    if (url.endsWith('/DW-SO-76280041')) return new Promise(resolve => { pending = resolve; });
    return Promise.resolve(response(url.endsWith('/api/cases') ? catalog : details(url.split('/').pop())));
  });
  const api = mount(win); api.setMode('enhanced'); await flush();
  const select = get(api, 'ze-case'); select.value = 'DW-SO-76280041'; select.emit('change');
  assert.equal(byClass(api, 'ze-section ze-meeting-findings'), null);
  const value = structuredClone(details('DW-SO-76280041'));
  value.runs[0].steps.find(step => step.title.startsWith('6 / ')).text = '<img src=x onerror=alert(1)>';
  pending(response(value)); await flush();
  const finding = byClass(api, 'ze-section ze-meeting-findings');
  assert.ok(finding.textContent.includes('<img src=x onerror=alert(1)>'));
  assert.equal(find(finding, node => node.tagName === 'img'), null);
  api.detach();
});
