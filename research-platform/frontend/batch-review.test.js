'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash, webcrypto } = require('node:crypto');
const api = require('./batch-review/app.js');

// This fixture is the public aggregate only. Tests never read the private source archive.
const source = fs.readFileSync(path.join(__dirname, '../batch-review/aggregate.json'));
const reference = JSON.parse(source);
const copy = () => JSON.parse(source);
const response = (body = source, options = {}) => new Response(body, {
  status: 200, headers: { 'Content-Type': 'application/json' }, ...options,
});

test('the fixed public projection passes its exact byte pin and strict schema', async () => {
  assert.equal(source.length, 71522);
  assert.equal(createHash('sha256').update(source).digest('hex'), api.DATA_SHA256);
  assert.equal(api.validateAggregate(reference), reference);
  assert.deepEqual(await api.readPublicData(response(), webcrypto), reference);
  assert.equal(reference.batches.length, 143);
  assert.equal(reference.batches[142].counts.records, 14);
});

test('strict validation rejects hidden fields at every public schema level', () => {
  const mutations = [
    d => { d.private_records = ['not public']; },
    d => { d.scope.reviewed = 'all'; },
    d => { d.totals.admitted_answers = 2854; },
    d => { d.batches[0].record_ids = ['not public']; },
    d => { d.batches[0].counts.model_runs = 20; },
    d => { d.batches[11].public_proposal_links[0].source_url = 'https://example.invalid'; },
    d => { delete d.batches[0].counts.no_rule_hit; },
    d => { Object.setPrototypeOf(d.scope, { inherited: true }); },
  ];
  for (const mutate of mutations) {
    const data = copy(); mutate(data);
    assert.throws(() => api.validateAggregate(data), /Invalid public planning-group data/);
  }
  assert.throws(() => api.validateAggregate(null));
  assert.throws(() => api.validateAggregate([]));
});

test('schema, dates, scope, count types, partition order and arithmetic fail closed', () => {
  const mutations = [
    d => { d.schema_version = '1'; },
    d => { d.partition_id = 'historical-workflow'; },
    d => { d.archive_snapshot_date = '2026-11-11'; },
    d => { d.as_of_date_utc = '2026-11-12'; },
    d => { d.title = '<script>injected()</script>'; },
    d => { d.scope.coverage = 'All Zebra questions reviewed'; },
    d => { d.batch_count = 142; },
    d => { d.batch_size_limit = 100; },
    d => { d.batches.pop(); },
    d => { [d.batches[0], d.batches[1]] = [d.batches[1], d.batches[0]]; },
    d => { d.batches[1].batch_id = 'SP-001'; },
    d => { d.batches[0].counts.product_term += 1; },
    d => { d.batches[0].counts.integrated_preliminary = 0; },
    d => { d.batches[142].counts.records = 20; },
    d => { d.totals.quality_flags += 1; },
    d => { d.batches[0].counts.quality_flags += 1; },
  ];
  for (const badValue of [true, false, '1', -1, 0.5, NaN, Infinity, 21, null]) {
    mutations.push(d => { d.batches[0].counts.quality_flags = badValue; });
  }
  for (const mutate of mutations) {
    const data = copy(); mutate(data);
    assert.throws(() => api.validateAggregate(data));
  }
});

test('all nine public links require the exact approved group, title and URL', () => {
  const actual = reference.batches.flatMap(batch => batch.public_proposal_links.map(link => [batch.batch_id, link.title, link.url]));
  assert.deepEqual(actual, api.PUBLIC_PROPOSALS);
  assert.equal(actual.length, 9);
  assert.equal(new Set(actual.map(item => item[2])).size, 9);
  for (const [batchId] of api.PUBLIC_PROPOSALS) {
    const index = Number(batchId.slice(3)) - 1;
    for (const mutate of [
      d => { d.batches[index].public_proposal_links[0].url = 'javascript:alert(1)'; },
      d => { d.batches[index].public_proposal_links[0].url = '//example.invalid/'; },
      d => { d.batches[index].public_proposal_links[0].url += '?unapproved=true'; },
      d => { d.batches[index].public_proposal_links[0].title = '<img src=x onerror=alert(1)>'; },
      d => { d.batches[index].public_proposal_links.push(d.batches[index].public_proposal_links[0]); },
      d => { d.batches[index].public_proposal_links = []; },
    ]) {
      const data = copy(); mutate(data);
      assert.throws(() => api.validateAggregate(data));
    }
  }
  const misplaced = copy();
  misplaced.batches[0].public_proposal_links = misplaced.batches[11].public_proposal_links;
  misplaced.batches[0].counts.public_proposals = 1;
  misplaced.batches[11].public_proposal_links = [];
  misplaced.batches[11].counts.public_proposals = 0;
  assert.throws(() => api.validateAggregate(misplaced));
});

test('byte validation rejects duplicate keys, balanced count drift and formatting drift', async () => {
  const originalText = source.toString('utf8');
  const duplicate = originalText.replace('"schema_version": 1', '"schema_version": 0, "schema_version": 1');
  // JSON.parse alone loses the first key. The byte pin still rejects this document.
  assert.deepEqual(JSON.parse(duplicate), reference);
  await assert.rejects(api.readPublicData(response(duplicate), webcrypto));
  await assert.rejects(api.readPublicData(response(originalText + '\n'), webcrypto));
  const balanced = copy();
  balanced.batches[0].counts.quality_flags += 1;
  balanced.batches[1].counts.quality_flags -= 1;
  api.validateAggregate(balanced); // Structural validity is not acceptance of new content.
  await assert.rejects(api.readPublicData(response(JSON.stringify(balanced)), webcrypto));
});

test('reader refuses HTTP errors, redirects, wrong MIME, missing crypto and excessive input', async () => {
  await assert.rejects(api.readPublicData(response('no', { status: 503 }), webcrypto));
  await assert.rejects(api.readPublicData(response(source, { headers: { 'Content-Type': 'text/html' } }), webcrypto));
  await assert.rejects(api.readPublicData(response(source, { headers: { 'Content-Type': 'application/json', 'Content-Length': String(api.MAX_DATA_BYTES + 1) } }), webcrypto));
  await assert.rejects(api.readPublicData(response(source, { headers: { 'Content-Type': 'application/json', 'Content-Length': '-1' } }), webcrypto));
  await assert.rejects(api.readPublicData(response(), null));
  const redirected = response();
  Object.defineProperty(redirected, 'redirected', { value: true });
  await assert.rejects(api.readPublicData(redirected, webcrypto));
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(api.MAX_DATA_BYTES + 1)); },
    cancel() { cancelled = true; },
  });
  await assert.rejects(api.readPublicData(response(stream), webcrypto));
  assert.equal(cancelled, true);
});

test('all presets select groups, with honest contained-record totals', () => {
  const expected = { all: [143, 2854], quality: [102, 2040], versions: [115, 2300], document_links: [36, 720], preliminary: [34, 680], published: [9, 180] };
  assert.deepEqual(Object.keys(api.PRESETS), Object.keys(expected));
  for (const [preset, [count, contained]] of Object.entries(expected)) {
    const groups = api.filterBatches(reference.batches, preset);
    assert.equal(groups.length, count, preset);
    assert.equal(groups.reduce((sum, batch) => sum + batch.counts.records, 0), contained, preset);
    assert.deepEqual(groups.map(batch => batch.batch_id), groups.map(batch => batch.batch_id).sort());
    const summary = api.summaryText(groups, api.paginate(groups));
    assert.ok(summary.includes(`${count} of 143 planning groups match`));
    assert.ok(summary.includes(contained.toLocaleString('en-US') + ' records in total'));
    assert.ok(summary.includes('NOT a count of records individually matching the filter'));
  }
  assert.equal(api.filterBatches(reference.batches, 'preliminary').length, 34);
  assert.notEqual(680, reference.totals.preliminary_artifacts);
  assert.throws(() => api.filterBatches(reference.batches, '__proto__'), /Unknown/);
  assert.throws(() => api.filterBatches(reference.batches, 'constructor'), /Unknown/);
});

test('case-insensitive bounded group-prefix search composes with presets without mutating data', () => {
  assert.equal(api.normalizeQuery('sp-001'), 'SP-001');
  assert.equal(api.normalizeQuery(''), '');
  assert.equal(api.filterBatches(reference.batches, 'all', 'sp-01').length, 10);
  assert.equal(api.filterBatches(reference.batches, 'published', 'sp-01').length, 2);
  assert.equal(api.filterBatches(reference.batches, 'all', 'SP-143')[0].counts.records, 14);
  assert.equal(api.filterBatches(reference.batches, 'all', 'SP-999').length, 0);
  for (const prefix of ['', 's', 'sP', 'sp-']) assert.equal(api.filterBatches(reference.batches, 'all', prefix).length, 143);
  for (const invalid of ['SP-0011', ' SP-01', 'SP-01 ', '001', 'SP--', '<img>', 'SP-\n', null, 1]) {
    assert.equal(api.normalizeQuery(invalid), null, String(invalid));
    assert.deepEqual(api.filterBatches(reference.batches, 'all', invalid), []);
  }
  assert.deepEqual(reference, copy());
});

test('pagination is fixed at 20 groups, clamps boundaries and distinguishes empty pages', () => {
  const first = api.paginate(reference.batches, 1);
  assert.deepEqual([first.page, first.pageCount, first.first, first.last, first.items.length], [1, 8, 1, 20, 20]);
  const last = api.paginate(reference.batches, 999);
  assert.deepEqual([last.page, last.pageCount, last.first, last.last, last.items.length], [8, 8, 141, 143, 3]);
  assert.equal(last.items.at(-1).batch_id, 'SP-143');
  for (const page of [-1, 0, NaN, Infinity, '8', null]) assert.equal(api.paginate(reference.batches, page).page, 1);
  assert.equal(api.paginate(reference.batches, 2.8).page, 2);
  assert.deepEqual(api.paginate([], 8), { items: [], page: 0, pageCount: 0, first: 0, last: 0 });
});

class FakeNode {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.attributes = {}; this.listeners = {};
    this.value = ''; this.hidden = false; this.disabled = false; this._text = '';
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
  set innerHTML(_) { throw new Error('HTML sinks are forbidden'); }
  get innerHTML() { throw new Error('HTML sinks are forbidden'); }
  insertAdjacentHTML() { throw new Error('HTML sinks are forbidden'); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this._text = ''; this.children = [...children]; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
  dispatch(name) { for (const fn of this.listeners[name] || []) fn({ target: this }); }
  click() { this.dispatch('click'); }
}

function harness(fetcher = async () => response()) {
  const tags = { filter: 'select', search: 'input', results: 'div', summary: 'p', page: 'span', prev: 'button', next: 'button', error: 'p', empty: 'p' };
  const nodes = Object.fromEntries(Object.entries(tags).map(([name, tag]) => [name, new FakeNode(tag)]));
  const requests = [], created = [];
  const document = {
    getElementById(id) { return nodes[id.replace(/^batch-/, '')] || null; },
    createElement(tag) { const node = new FakeNode(tag); created.push(node); return node; },
  };
  Object.defineProperty(document, 'cookie', { get() { throw new Error('No cookie access'); }, set() { throw new Error('No cookie writes'); } });
  const win = { document, crypto: webcrypto, AbortController, setTimeout, clearTimeout,
    fetch: async (...args) => { requests.push(args); return fetcher(...args); },
  };
  for (const key of ['localStorage', 'sessionStorage', 'indexedDB', 'navigator']) {
    Object.defineProperty(win, key, { get() { throw new Error('No persistence or external action: ' + key); } });
  }
  return { win, nodes, requests, created };
}
const walk = node => [node, ...node.children.flatMap(walk)];
const change = (node, value, event) => { node.value = value; node.dispatch(event); };

test('DOM loading is single-mount, one fixed read request, and accessible rendered counts', async () => {
  const h = harness();
  const firstMount = api.mount(h.win);
  assert.equal(h.nodes.filter.disabled, true);
  assert.equal(h.nodes.results.attributes['aria-busy'], 'true');
  assert.equal(api.mount(h.win), firstMount);
  const controller = await firstMount;
  assert.equal(await api.mount(h.win), controller);
  assert.equal(h.requests.length, 1);
  const [url, options] = h.requests[0];
  assert.equal(url, '/batch-review/data.json');
  assert.equal(options.method, 'GET');
  assert.equal(options.mode, 'same-origin');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.signal.aborted, false);
  assert.equal(h.nodes.results.children.length, 20);
  assert.equal(h.nodes.results.attributes['aria-busy'], 'false');
  assert.equal(h.nodes.summary.attributes.role, 'status');
  assert.equal(h.nodes.summary.attributes['aria-live'], 'polite');
  assert.equal(h.nodes.search.maxLength, 6);
  assert.equal(h.nodes.error.hidden, true);
  assert.equal(h.nodes.prev.disabled, true);
  assert.equal(h.nodes.next.disabled, false);
  assert.equal(h.nodes.page.textContent, 'Page 1 of 8');
  assert.ok(h.nodes.summary.textContent.includes('2,854 records in total'));
  const firstCard = h.nodes.results.children[0];
  assert.equal(firstCard.tagName, 'article');
  assert.equal(firstCard.attributes['aria-labelledby'], firstCard.children[0].id);
  assert.ok(walk(firstCard).some(node => node.tagName === 'details'));
  assert.ok(walk(firstCard).some(node => node.tagName === 'summary'));
  assert.ok(firstCard.textContent.includes('do not establish completed reviews or validated answers'));
  assert.equal(walk(h.nodes.results).some(node => ['script', 'iframe', 'form', 'textarea'].includes(node.tagName)), false);
});

test('DOM filters and search reset page; repeated pagination clamps; empty and invalid search recover', async () => {
  const h = harness();
  const controller = await api.mount(h.win);
  h.nodes.next.click(); h.nodes.next.click();
  assert.equal(controller.getState().page, 3);
  change(h.nodes.filter, 'quality', 'change');
  assert.equal(controller.getState().page, 1);
  assert.ok(h.nodes.summary.textContent.includes('102 of 143'));
  for (let i = 0; i < 20; i += 1) h.nodes.next.click();
  assert.equal(controller.getState().page, 6);
  assert.equal(h.nodes.results.children.length, 2);
  assert.equal(h.nodes.next.disabled, true);
  change(h.nodes.search, 'sp-001', 'input');
  assert.equal(h.nodes.results.children.length, 0); // SP-001 has no quality flags.
  assert.equal(h.nodes.empty.hidden, false);
  assert.equal(h.nodes.page.textContent, 'Page 0 of 0');
  assert.equal(h.nodes.next.disabled, true);
  assert.equal(h.nodes.prev.disabled, true);
  assert.ok(h.nodes.summary.textContent.includes('0 records in total'));
  change(h.nodes.filter, 'all', 'change');
  assert.equal(h.nodes.results.children.length, 1);
  assert.equal(controller.getState().page, 1);
  assert.equal(h.nodes.empty.hidden, true);
  change(h.nodes.search, '<img>', 'input');
  assert.equal(h.nodes.search.attributes['aria-invalid'], 'true');
  assert.equal(h.nodes.empty.hidden, false);
  assert.ok(h.nodes.empty.textContent.includes('maximum 6 characters'));
  assert.equal(walk(h.nodes.results).some(node => node.tagName === 'img'), false);
  change(h.nodes.search, 'SP-143', 'input');
  assert.equal(h.nodes.search.attributes['aria-invalid'], 'false');
  assert.ok(h.nodes.results.textContent.includes('14 records in this planning group'));
  change(h.nodes.search, '', 'input');
  assert.equal(h.nodes.page.textContent, 'Page 1 of 8');
  for (let i = 0; i < 20; i += 1) h.nodes.next.click();
  assert.equal(h.nodes.page.textContent, 'Page 8 of 8');
  assert.equal(h.nodes.results.children.length, 3);
  for (let i = 0; i < 20; i += 1) h.nodes.prev.click();
  assert.equal(h.nodes.page.textContent, 'Page 1 of 8');
  assert.equal(h.requests.length, 1);
  const stateCopy = controller.getState(); stateCopy.page = 999;
  assert.equal(controller.getState().page, 1);
});

test('DOM published preset renders only the nine approved navigable proposal links', async () => {
  const h = harness();
  await api.mount(h.win);
  change(h.nodes.filter, 'published', 'change');
  const links = walk(h.nodes.results).filter(node => node.tagName === 'a');
  assert.equal(h.nodes.results.children.length, 9);
  assert.deepEqual(links.map(node => [node.textContent, node.href]), api.PUBLIC_PROPOSALS.map(item => item.slice(1)));
  assert.equal(h.nodes.page.textContent, 'Page 1 of 1');
  assert.equal(h.nodes.prev.disabled, true);
  assert.equal(h.nodes.next.disabled, true);
  assert.ok(h.nodes.summary.textContent.includes('180 records in total'));
  assert.equal(links.some(node => node.download || node.target), false);
});

test('DOM errors never show stale results, secret error details or falsely claim an empty dataset', async () => {
  for (const fetcher of [
    async () => { throw new Error('private server diagnostic must not appear'); },
    async () => response('bad json'),
    async () => response(source, { status: 503 }),
    async () => response(JSON.stringify({ ...reference, raw_records: ['private'] })),
  ]) {
    const h = harness(fetcher);
    h.nodes.results.append(new FakeNode('stale-result'));
    assert.equal(await api.mount(h.win), null);
    assert.equal(h.nodes.results.children.length, 0);
    assert.equal(h.nodes.error.hidden, false);
    assert.equal(h.nodes.empty.hidden, true);
    assert.equal(h.nodes.page.textContent, 'Pages unavailable');
    assert.ok(h.nodes.summary.textContent.includes('static overview remains available'));
    assert.equal(h.nodes.error.textContent.includes('private'), false);
    for (const name of ['filter', 'search', 'prev', 'next']) assert.equal(h.nodes[name].disabled, true);
    assert.equal(h.requests.length, 1);
  }
});

test('timeout aborts the only request and missing DOM contract does not request data', async () => {
  const h = harness((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  }));
  let timeout, delay, cleared;
  h.win.setTimeout = (fn, ms) => { timeout = fn; delay = ms; return 7; };
  h.win.clearTimeout = id => { cleared = id; };
  const pending = api.mount(h.win);
  assert.equal(delay, 10000);
  timeout();
  assert.equal(await pending, null);
  assert.equal(cleared, 7);
  assert.equal(h.nodes.error.hidden, false);
  const broken = harness(); delete broken.nodes.filter;
  assert.equal(await api.mount(broken.win), null);
  assert.equal(broken.requests.length, 0);
  assert.equal(broken.nodes.error.hidden, false);
});

test('assets contain no HTML sinks, extra endpoints, writes, persistence or remote resources', () => {
  const js = fs.readFileSync(path.join(__dirname, 'batch-review/app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'batch-review/style.css'), 'utf8');
  assert.equal((js.match(/\.fetch\(/g) || []).length, 1);
  assert.equal((js.match(/\/batch-review\/data\.json/g) || []).length, 1);
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new\s+Function/);
  assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|sendBeacon|WebSocket|XMLHttpRequest|\.cookie|\bPOST\b|\bPUT\b|\bDELETE\b/);
  assert.doesNotMatch(css, /@import|url\s*\(/i);
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  assert.match(css, /focus-visible/);
  assert.match(css, /@media\s*\(max-width:\s*48rem\)/);
  assert.match(css, /min-height:\s*2\.75rem/);
});
