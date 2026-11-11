/* Read-only aggregate explorer. The only request is for the fixed public projection. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root.document) api.mount(root);
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const PAGE_SIZE = 20;
  const MAX_DATA_BYTES = 131072;
  const DATA_SHA256 = '9d40f65f6f1cd4d810a99e7222f03a75441f59682928ba02e5324d79957aef0b';
  const PRESETS = Object.freeze({
    all: null,
    quality: 'quality_flags',
    versions: 'version_mentions',
    document_links: 'unreviewed_document_links',
    preliminary: 'preliminary_artifacts',
    published: 'public_proposals',
  });
  const TOTALS = Object.freeze({
    records: 2854, product_term: 714, development_term: 541, platform_term: 186,
    no_rule_hit: 1413, version_mentions: 229, quality_flags: 187,
    unreviewed_document_links: 44, preliminary_artifacts: 50,
    integrated_preliminary: 34, standalone_preliminary: 16, public_proposals: 9,
  });
  const SCOPE = Object.freeze({
    coverage: '2,854 parsed records from one fixed offline archive, not all Zebra forum questions or admitted Q&A.',
    filter_counts: 'Filtering groups counts all records in matching groups, not records that individually meet the filter.',
    partition: 'New deterministic planning partition, not a reconstruction of the historical 143 workflow batches. Technical groups are not topic clusters or a representative sample.',
    preliminary_artifacts: 'Counts indicate existing local preliminary-review artifacts and their integration state, not validated answers, completed full reviews, expert signoff or new research.',
    public_proposals: 'Links lead only to existing public editorial proposals. They do not establish a verified fix or an official documentation change.',
    quality_flags: 'Records with existing quality flags, not flag occurrences. No flag does not establish completeness.',
    source_clearance: 'Underlying screening and review records remain local-only. Aggregate counts do not authorize their publication, training or model ingestion.',
    unreviewed_document_links: 'Records with unreviewed official-link candidates, not verified documentation matches.',
    version_mentions: 'Records with an inherited version-pattern match, not verified installed or affected versions.',
  });
  // The batch association is part of the allowlist, not just the URL and title.
  const PUBLIC_PROPOSALS = Object.freeze([
    ['SP-012', 'DataWedge Instant Reporting', '/documentation-proposals/#ZF-16e8ae12dd7704f0'],
    ['SP-018', 'Enterprise Browser listener diagnostics', '/documentation-proposals/enterprise-browser-listener/'],
    ['SP-026', 'DataWedge 6.2 broadcast delivery: documentation review', '/documentation-proposals/#ZF-2d4d077ffd880919'],
    ['SP-027', 'Keep field policy separate from scanner state', '/documentation-proposals/scanner-state/'],
    ['SP-054', 'AppManager installation source', '/documentation-proposals/#ZF-5fa823583b6e52d5'],
    ['SP-084', 'Import Config: storage access and result reporting', '/documentation-proposals/#ZF-9654d98532d21b1d'],
    ['SP-100', 'EHS Wi-Fi settings access', '/documentation-proposals/#ZF-b0ecae85e7c986ea'],
    ['SP-107', 'Proposed addition: choosing EMDK versions', '/documentation-proposals/#ZF-bcf0e6c203210172'],
    ['SP-118', 'Notify and TC21: scanner target versus host audio', '/documentation-proposals/#ZF-d19627eb162c4aee'],
  ].map(Object.freeze));
  const COUNT_KEYS = Object.freeze(Object.keys(TOTALS));
  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  function requireValue(condition) {
    if (!condition) throw new Error('Invalid public planning-group data.');
  }

  function exactKeys(value, keys) {
    requireValue(value !== null && typeof value === 'object' && !Array.isArray(value));
    requireValue(Object.getPrototypeOf(value) === Object.prototype);
    const actual = Object.keys(value);
    requireValue(actual.length === keys.length && keys.every(key => hasOwn(value, key)));
  }

  function validateCounts(counts, recordLimit) {
    exactKeys(counts, COUNT_KEYS);
    for (const key of COUNT_KEYS) {
      requireValue(Number.isSafeInteger(counts[key]) && counts[key] >= 0 && counts[key] <= recordLimit);
    }
    requireValue(counts.product_term + counts.development_term + counts.platform_term + counts.no_rule_hit === counts.records);
    requireValue(counts.integrated_preliminary + counts.standalone_preliminary === counts.preliminary_artifacts);
    requireValue(counts.preliminary_artifacts + counts.public_proposals <= counts.records);
  }

  // Structural validation is pure. The reader additionally pins every input byte.
  function validateAggregate(data) {
    exactKeys(data, ['schema_version', 'partition_id', 'title', 'archive_snapshot_date', 'as_of_date_utc', 'batch_count', 'batch_size_limit', 'scope', 'totals', 'batches']);
    requireValue(data.schema_version === 1 && data.partition_id === 'screening-plan-20261111-v1');
    requireValue(data.title === 'Archive screening planning groups');
    requireValue(data.archive_snapshot_date === '2026-10-26' && data.as_of_date_utc === '2026-11-11');
    requireValue(data.batch_count === 143 && data.batch_size_limit === PAGE_SIZE);
    exactKeys(data.scope, Object.keys(SCOPE));
    for (const key of Object.keys(SCOPE)) requireValue(data.scope[key] === SCOPE[key]);
    validateCounts(data.totals, TOTALS.records);
    for (const key of COUNT_KEYS) requireValue(data.totals[key] === TOTALS[key]);
    requireValue(Array.isArray(data.batches) && data.batches.length === data.batch_count);
    const sums = Object.fromEntries(COUNT_KEYS.map(key => [key, 0]));
    data.batches.forEach((batch, index) => {
      exactKeys(batch, ['batch_id', 'counts', 'public_proposal_links']);
      requireValue(batch.batch_id === 'SP-' + String(index + 1).padStart(3, '0'));
      const records = index === 142 ? 14 : PAGE_SIZE;
      validateCounts(batch.counts, records);
      requireValue(batch.counts.records === records);
      const expected = PUBLIC_PROPOSALS.filter(proposal => proposal[0] === batch.batch_id);
      requireValue(Array.isArray(batch.public_proposal_links) && batch.public_proposal_links.length === expected.length);
      requireValue(batch.counts.public_proposals === expected.length);
      batch.public_proposal_links.forEach((link, linkIndex) => {
        exactKeys(link, ['title', 'url']);
        requireValue(link.title === expected[linkIndex][1] && link.url === expected[linkIndex][2]);
      });
      for (const key of COUNT_KEYS) sums[key] += batch.counts[key];
    });
    for (const key of COUNT_KEYS) requireValue(sums[key] === TOTALS[key]);
    return data;
  }

  async function readPublicData(response, cryptoApi) {
    requireValue(response && response.ok && !response.redirected);
    requireValue(/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || ''));
    const length = response.headers.get('content-length');
    if (length !== null) requireValue(/^\d+$/.test(length) && Number(length) <= MAX_DATA_BYTES);
    requireValue(response.body && typeof response.body.getReader === 'function');
    requireValue(cryptoApi && cryptoApi.subtle && typeof cryptoApi.subtle.digest === 'function');
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        requireValue(size <= MAX_DATA_BYTES);
        chunks.push(value);
      }
    } catch (error) {
      try { await reader.cancel(); } catch (_) { /* The original failure is sufficient. */ }
      throw error;
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const digest = new Uint8Array(await cryptoApi.subtle.digest('SHA-256', bytes));
    const hex = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    // A byte pin also rejects duplicate JSON keys, reordered content and balanced count drift.
    requireValue(hex === DATA_SHA256);
    return validateAggregate(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  }

  function normalizeQuery(query) {
    if (typeof query !== 'string' || query.length > 6) return null;
    const normalized = query.toUpperCase();
    return /^(?:|S|SP|SP-\d{0,3})$/.test(normalized) ? normalized : null;
  }

  function filterBatches(batches, preset = 'all', query = '') {
    if (!hasOwn(PRESETS, preset)) throw new RangeError('Unknown planning-group filter.');
    const prefix = normalizeQuery(query);
    if (prefix === null) return [];
    const key = PRESETS[preset];
    return batches.filter(batch => (!key || batch.counts[key] > 0) && batch.batch_id.startsWith(prefix));
  }

  function paginate(batches, requestedPage = 1) {
    const pageCount = Math.ceil(batches.length / PAGE_SIZE);
    if (!pageCount) return { items: [], page: 0, pageCount: 0, first: 0, last: 0 };
    const requested = Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 1;
    const page = Math.max(1, Math.min(pageCount, requested));
    const start = (page - 1) * PAGE_SIZE;
    return { items: batches.slice(start, start + PAGE_SIZE), page, pageCount, first: start + 1, last: Math.min(start + PAGE_SIZE, batches.length) };
  }

  function summaryText(batches, pagination) {
    const records = batches.reduce((total, batch) => total + batch.counts.records, 0);
    return `${batches.length} of 143 planning groups match. These groups contain ${records.toLocaleString('en-US')} records in total. This contained-record total is NOT a count of records individually matching the filter. Showing groups ${pagination.first}\u2013${pagination.last} of ${batches.length}.`;
  }

  function element(document, tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function countList(document, entries, counts) {
    const list = element(document, 'dl', undefined, 'batch-stats');
    for (const [key, label] of entries) {
      const row = element(document, 'div');
      row.append(element(document, 'dt', label), element(document, 'dd', String(counts[key])));
      list.append(row);
    }
    return list;
  }

  function renderCard(document, batch) {
    const card = element(document, 'article', undefined, 'batch-card');
    const heading = element(document, 'h3', batch.batch_id);
    heading.id = 'batch-title-' + batch.batch_id;
    card.setAttribute('aria-labelledby', heading.id);
    card.append(heading, element(document, 'p', `${batch.counts.records} records in this planning group`, 'batch-record-count'));
    card.append(countList(document, [
      ['quality_flags', 'Records with quality flags'],
      ['version_mentions', 'Records with version-pattern matches'],
      ['unreviewed_document_links', 'Records with unreviewed link candidates'],
      ['preliminary_artifacts', 'Records with preliminary artifacts'],
      ['public_proposals', 'Existing public editorial proposals'],
    ], batch.counts));
    const details = element(document, 'details');
    details.append(element(document, 'summary', 'Supplemental group counts'));
    details.append(countList(document, [
      ['product_term', 'Product-term category'], ['development_term', 'Development-term category'],
      ['platform_term', 'Platform-term category'], ['no_rule_hit', 'No category-rule hit'],
      ['integrated_preliminary', 'Integrated preliminary artifacts'],
      ['standalone_preliminary', 'Standalone preliminary artifacts'],
    ], batch.counts));
    details.append(element(document, 'p', 'Metadata flags may overlap. Preliminary artifacts do not establish completed reviews or validated answers.', 'batch-caution'));
    card.append(details);
    if (batch.public_proposal_links.length) {
      card.append(element(document, 'h4', 'Existing public editorial proposals'));
      const links = element(document, 'ul', undefined, 'batch-proposals');
      for (const proposal of batch.public_proposal_links) {
        const item = element(document, 'li');
        const link = element(document, 'a', proposal.title);
        link.href = proposal.url;
        item.append(link);
        links.append(item);
      }
      card.append(links, element(document, 'p', 'Published editorial proposals do not establish a verified fix or an official documentation change.', 'batch-caution'));
    }
    return card;
  }

  const mounts = new WeakMap();
  function mount(win) {
    if (mounts.has(win.document)) return mounts.get(win.document);
    const pending = initialize(win);
    mounts.set(win.document, pending);
    return pending;
  }

  async function initialize(win) {
    const document = win.document;
    const ids = ['batch-filter', 'batch-search', 'batch-results', 'batch-summary', 'batch-page', 'batch-prev', 'batch-next', 'batch-error', 'batch-empty'];
    const nodes = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
    const get = id => nodes['batch-' + id];
    let timer;
    const fail = () => {
      if (get('results')) { get('results').replaceChildren(); get('results').setAttribute('aria-busy', 'false'); }
      for (const name of ['filter', 'search', 'prev', 'next']) if (get(name)) get(name).disabled = true;
      if (get('empty')) get('empty').hidden = true;
      if (get('page')) get('page').textContent = 'Pages unavailable';
      if (get('summary')) get('summary').textContent = 'Interactive planning-group data is unavailable. The static overview remains available.';
      if (get('error')) {
        get('error').textContent = 'The fixed public data could not be loaded and verified. No group results are shown. Reload the page to try again.';
        get('error').hidden = false;
      }
      return null;
    };
    try {
      requireValue(ids.every(id => nodes[id]));
      for (const name of ['filter', 'search', 'prev', 'next']) get(name).disabled = true;
      get('results').setAttribute('aria-busy', 'true');
      get('error').hidden = true;
      get('empty').hidden = true;
      get('summary').setAttribute('role', 'status');
      get('summary').setAttribute('aria-live', 'polite');
      get('summary').setAttribute('aria-atomic', 'true');
      get('summary').textContent = 'Loading and verifying the fixed public planning-group data…';
      get('search').maxLength = 6;
      const abort = new win.AbortController();
      timer = win.setTimeout(() => abort.abort(), 10000);
      const response = await win.fetch('/batch-review/data.json', {
        method: 'GET', mode: 'same-origin', credentials: 'omit', redirect: 'error',
        referrerPolicy: 'no-referrer', cache: 'no-store', signal: abort.signal,
      });
      const data = await readPublicData(response, win.crypto);
      const state = { preset: 'all', query: '', page: 1 };
      get('filter').value = state.preset;
      get('search').value = state.query;
      get('filter').disabled = false;
      get('search').disabled = false;

      function render() {
        const invalidSearch = normalizeQuery(state.query) === null;
        const matching = filterBatches(data.batches, state.preset, state.query);
        const page = paginate(matching, state.page);
        state.page = page.page;
        get('results').replaceChildren(...page.items.map(batch => renderCard(document, batch)));
        get('results').setAttribute('aria-busy', 'false');
        get('search').setAttribute('aria-invalid', String(invalidSearch));
        get('summary').textContent = summaryText(matching, page);
        get('page').textContent = `Page ${page.page} of ${page.pageCount}`;
        get('prev').disabled = page.page <= 1;
        get('next').disabled = !page.pageCount || page.page >= page.pageCount;
        get('empty').textContent = invalidSearch
          ? 'Enter a planning-group ID or prefix such as SP-001 or SP-01 (maximum 6 characters).'
          : 'No planning groups match both controls. Clear the search or choose All groups.';
        get('empty').hidden = matching.length !== 0;
      }

      function updateControls() {
        state.preset = get('filter').value;
        state.query = get('search').value;
        state.page = 1;
        try { render(); } catch (_) { fail(); }
      }
      get('filter').addEventListener('change', updateControls);
      get('search').addEventListener('input', updateControls);
      get('prev').addEventListener('click', () => { if (!get('prev').disabled) { state.page -= 1; render(); } });
      get('next').addEventListener('click', () => { if (!get('next').disabled) { state.page += 1; render(); } });
      render();
      return Object.freeze({ getState: () => ({ ...state }) });
    } catch (_) {
      return fail();
    } finally {
      if (timer !== undefined) win.clearTimeout(timer);
    }
  }

  return Object.freeze({ PAGE_SIZE, MAX_DATA_BYTES, DATA_SHA256, PRESETS, PUBLIC_PROPOSALS,
    validateAggregate, readPublicData, normalizeQuery, filterBatches, paginate, summaryText, mount });
});
