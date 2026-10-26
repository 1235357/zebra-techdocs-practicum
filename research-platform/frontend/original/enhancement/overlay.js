/* A separate read-only enhancement. Never rewrites the original TechDocs page. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ZebraEvidenceOverlay = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const mounts = new WeakMap();
  const CASE_ID = /^[A-Za-z0-9_-]{1,120}$/;
  const FIELDS = Object.freeze({
    deviceModel: 'Device', androidVersion: 'Android version',
    enterpriseBrowserVersion: "Enterprise Browser version", licensing: "Required feature licenses", integrationNeeds: "Requested capabilities", operatingConstraint: "Operating constraint", mxVersion:'MX version', oemInfoVersion:'OEMinfo version', symptoms:'Reported symptoms', futureRequirement:'Requested applicability', sourceProvenance:'Source provenance', resolutionStatus:'Resolution status',
    installedDataWedgeVersion: 'Installed DataWedge version', reportedApiVersion: 'Reported API version',
    developmentEnvironment: 'Development environment'
  });
  // Same bounded editorial prompts as the evidence workbench; not new runtime facts.
  const CHECKS_BY_CASE = {
        "ZF-WEB-INTEGRATION": ["Confirm exact device identifiers, installed Android/DataWedge/Enterprise Browser/MX versions and OCR licensing before device-specific guidance.", "For each requirement, distinguish the original question, versioned official evidence and an untested integration path; draft a bounded clarification instead of assuming Chrome and Enterprise Browser are equivalent."],
    "ZF-TC52X-MAUI-SERIAL": ["Confirm installed Android, MX and OEMinfo versions; Android 13+ is an applicability question, not a reported version.", "Compare the service URI, caller package and signing certificate with the authorization result before proposing a conditional next step."],
        "DW-SO-67463829": [
          "Confirm the active Profile and its Intent Output delivery mode, action and category.",
          "Inspect the application's receiver setup and logs to establish whether a broadcast or activity callback is reached; do not assume how Delphi registers the receiver."
        ],
        "DW-SO-63054714": [
          "Compare the actual application package and activity with PACKAGE_NAME and ACTIVITY_LIST in the association bundle.",
          "Inspect the API result and active profile before treating profile creation as successful application association."
        ],
        "DW-SO-76280041": [
          "Establish the installed DataWedge and Android versions before applying the supplied 15.0 documentation.",
          "Verify Barcode Input in the active Profile and clarify whether the intended interaction is one button press or scanning without repeated presses."
        ],
        "DW-SO-58771736": [
          "Verify the installed DataWedge version; the reported API version 6.8.50 is not a substitute.",
          "Inspect the active profile and delivery mode, then how application focus or navigation chooses the receiving text field."
        ],
        "DW-SO-69180232": [
          "Confirm which Profile is active when the enable/disable sample is used.",
          "Collect the command actually sent and any returned error or observed result before inferring a cause. No recorded run or supplementary source review establishes a fix."
        ]
  };
  const SOURCE_HOSTS = new Set(['techdocs.zebra.com', 'stackoverflow.com', 'developer.zebra.com']);
  const BAD_DATA = 'The evidence service returned an unexpected record. No result is being presented.';
  const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const isText = value => typeof value === 'string' && value.length <= 30000;
  const texts = value => Array.isArray(value) && value.length <= 100 && value.every(isText);

  function safeSourceUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || !SOURCE_HOSTS.has(url.hostname) || url.username || url.password ||
          (url.port && url.port !== '443')) return null;
      return url.href;
    } catch (_) { return null; }
  }
  function casePath(id) {
    if (typeof id !== 'string' || !CASE_ID.test(id)) throw new Error('Unsupported public case identifier.');
    return '/api/cases/' + id;
  }
  function validateCatalog(value) {
    if (!isObject(value) || value.mode !== 'PUBLIC_READ_ONLY') {
      throw new Error('This enhancement requires the fixed PUBLIC_READ_ONLY evidence service. No case details were requested.');
    }
    if (!Array.isArray(value.cases) || value.cases.length > 50 || value.cases.some(item =>
      !isObject(item) || typeof item.id !== 'string' || !CASE_ID.test(item.id) || !isText(item.question) ||
      !Number.isInteger(item.recordedRunCount) || item.recordedRunCount < 0 || item.recordedRunCount > 100) ||
      new Set(value.cases.map(item => item.id)).size !== value.cases.length) throw new Error(BAD_DATA);
    return value.cases;
  }
  function validateDetail(value, id) {
    const item = value && value.case;
    if (!isObject(value) || !isObject(item) || item.id !== id || !CASE_ID.test(id) ||
        !isText(item.question) || !isText(item.sourceUrl) || !(item.sourceObservedAt === null || isText(item.sourceObservedAt)) ||
        !isObject(item.reportedContext) || Object.keys(item.reportedContext).some(key =>
          !Object.hasOwn(FIELDS, key) || !(item.reportedContext[key] === null || isText(item.reportedContext[key]))) ||
        !texts(item.missingContext) || item.missingContext.some(key => !Object.hasOwn(FIELDS, key)) ||
        !Array.isArray(value.runs) || value.runs.length > 100) throw new Error(BAD_DATA);
    for (const run of value.runs) {
      if (!isObject(run) || !isText(run.id) || run.caseId !== id || run.kind !== 'RECORDED_EXPLORATORY' ||
          run.live !== false || run.deviceTested !== false || run.baselineEligible !== false ||
          !isText(run.modelDisplay) || !(run.exactModelVersion === null || isText(run.exactModelVersion)) ||
          !isText(run.observedAt) || !Array.isArray(run.steps) || run.steps.length > 100 ||
          run.steps.some(step => !isObject(step) || !isText(step.title) || !isText(step.text)) ||
          !Array.isArray(run.sources) || run.sources.length > 100 ||
          run.sources.some(source => !isObject(source) || !isText(source.title) || !isText(source.url))) throw new Error(BAD_DATA);
    }
    if (value.sourceReview !== undefined) {
      const review = value.sourceReview;
      if (!isObject(review) || review.kind !== 'OFFICIAL_SOURCE_REVIEW' || review.modelRun !== false ||
          review.deviceTested !== false || !/^[a-f0-9]{64}$/.test(review.caseSha256) ||
          ['reviewedAt', 'title', 'url', 'documentVersion', 'applicability', 'finding', 'condition', 'nextCheck', 'notEstablished']
            .some(key => !isText(review[key]))) throw new Error(BAD_DATA);
    }
    return value;
  }
  function createReader(win, timeoutMs = 15000) {
    return async function read(path, signal) {
      // No options/body/URL input: only GET the fixed same-origin public evidence routes.
      if (typeof path !== 'string' || !/^\/api\/cases(?:\/[A-Za-z0-9_-]{1,120})?$/.test(path)) {
        throw new Error('Unsupported read-only API route.');
      }
      const controller = new win.AbortController();
      const cancel = () => controller.abort();
      if (signal?.aborted) controller.abort();
      signal?.addEventListener('abort', cancel, { once: true });
      const timer = win.setTimeout(cancel, timeoutMs);
      try {
        // location, rather than document.baseURI, prevents an upstream <base> redirecting requests.
        const url = new URL(path, win.location.origin);
        const response = await win.fetch(url.href, {
          method: 'GET', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
          headers: { Accept: 'application/json' }, signal: controller.signal
        });
        if (!response.ok) throw new Error('Evidence is unavailable (HTTP ' + response.status + '). Retry when the read-only service is available.');
        const body = await response.text();
        if (body.length > 500000) throw new Error(BAD_DATA);
        try { return JSON.parse(body); } catch (_) { throw new Error(BAD_DATA); }
      } catch (error) {
        if (error.name === 'AbortError') throw new Error('The evidence request was cancelled or timed out. No result was inferred.');
        if (error instanceof TypeError) throw new Error('The read-only evidence service could not be reached. No result was inferred.');
        throw error;
      } finally {
        win.clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
      }
    };
  }

  function mount(win) {
    if (!win || !win.document || !win.document.body || !/^https?:$/.test(win.location.protocol)) {
      throw new Error('A served HTTP(S) document with a body is required.');
    }
    const doc = win.document;
    if (mounts.has(doc)) return mounts.get(doc);
    const previousFocus = doc.activeElement;
    const forumSnapshot = win.location.pathname === "/original/forum/index.html";
    const host = doc.createElement('div');
    host.setAttribute('data-zebra-evidence-overlay', 'public-read-only');
    if (typeof host.attachShadow !== 'function') throw new Error('Shadow DOM is required. Original content was not changed.');
    const shadow = host.attachShadow({ mode: 'open' });
    const read = createReader(win);
    const state = { mode: 'original', catalog: null, selectedId: null, detail: null, busy: false, detached: false, epoch: 0, controller: null };
    function el(tag, className, text) {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }
    function button(text, action, className = 'ze-button') {
      const node = el('button', className, text); node.type = 'button'; node.addEventListener('click', action); return node;
    }
    function sourceLink(text, value) {
      const safe = safeSourceUrl(value);
      if (!safe) return el('span', 'ze-muted', text + ' — source link withheld: unsupported URL');
      const link = el('a', 'ze-source', text + ' ↗'); link.href = safe;
      link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', text + ' (opens in a new tab)'); return link;
    }
    function row(list, label, text, unknown = false) {
      const pair = el('div', 'ze-context-row');
      pair.append(el('dt', null, label), el('dd', unknown ? 'ze-unknown' : null, text)); list.append(pair);
    }
    const css = el('link'); css.rel = 'stylesheet'; css.href = new URL('/original/enhancement/overlay.css', win.location.origin).href;
    const shell = el('section', 'ze-shell'); shell.setAttribute('aria-label', forumSnapshot ? 'Forum maintainer enhancement' : 'TechDocs project enhancement');
    const toolbar = el('div', 'ze-toolbar');
    toolbar.setAttribute('role', 'group'); toolbar.setAttribute('aria-label', 'Original or Enhanced view');
    const identity = el('div', 'ze-identity');
    identity.append(el('span', 'ze-mark', '+'), el('span', 'ze-label', forumSnapshot ? 'Forum snapshot · demo' : 'TechDocs snapshot · demo'));
    const modes = el('div', 'ze-modes');
    const original = button('Original', () => setMode('original'));
    const enhanced = button('Enhanced', () => setMode('enhanced'));
    for (const control of [original, enhanced]) control.setAttribute('aria-controls', 'ze-panel');
    modes.append(original, enhanced); toolbar.append(identity, modes);
    const panel = el('section', 'ze-panel'); panel.id = 'ze-panel'; panel.hidden = true;
    panel.setAttribute('aria-labelledby', 'ze-heading');
    const heading = el('h2', 'ze-heading', 'From question to evidence'); heading.id = 'ze-heading';
    const introduction = el('p', 'ze-intro', forumSnapshot ? 'Assist the responder alongside the supplied original forum thread.' : 'Explore a public development case alongside the static original TechDocs snapshot.');
    const disclosure = el('p', 'ze-disclosure', forumSnapshot ? 'Separate maintainer tools. Original thread and replies are historical source content. No live model call or forum post is performed.' : 'Separate project enhancement · read-only. The base is a static TechDocs snapshot; live search and dynamic controls are not reproduced. Historical exploratory responses, not a live AI assistant, verified device fix, or customer ticket.');
    const selectionLabel = el('label', 'ze-select-label', 'Public development question'); selectionLabel.htmlFor = 'ze-case';
    const select = el('select', 'ze-select'); select.id = 'ze-case'; select.disabled = true;
    select.append(el('option', null, 'Load the public cases to begin'));
    const status = el('p', 'ze-status', 'Enhancement hidden. Original source snapshot remains visible.'); status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite'); status.setAttribute('aria-atomic', 'true');
    const retry = button('Retry loading evidence', retryLoad, 'ze-button ze-retry'); retry.hidden = true;
    const content = el('div', 'ze-content');
    const footer = el('div', 'ze-footer');
    const workbench = el('a', 'ze-workbench', 'Open the evidence workbench →');
    workbench.href = new URL('/', win.location.origin).href;
    workbench.setAttribute('data-relative-href', '/');
    const close = button('Return to Original', () => { setMode('original'); enhanced.focus(); }, 'ze-text-button');
    footer.append(workbench, close);
    panel.append(heading, introduction, disclosure, selectionLabel, select, status, retry, content, footer);
    shell.append(toolbar, panel); shadow.append(css, shell);

    function cancelPending() {
      state.epoch += 1;
      state.controller?.abort(); state.controller = null; state.busy = false;
      content.setAttribute('aria-busy', 'false');
    }
    function begin(message) {
      cancelPending(); state.busy = true; state.controller = new win.AbortController();
      retry.hidden = true; status.textContent = message; content.setAttribute('aria-busy', 'true');
      return { epoch: state.epoch, signal: state.controller.signal };
    }
    function current(token) { return !state.detached && state.mode === 'enhanced' && token.epoch === state.epoch; }
    function fail(error, token) {
      if (!current(token)) return;
      state.busy = false; content.setAttribute('aria-busy', 'false');
      status.textContent = error.message || 'Evidence could not be loaded.'; retry.hidden = false;
    }
    function renderDetail(detail) {
      content.replaceChildren();
      const item = detail.case;
      const caseHeader = el('header', 'ze-case-heading');
      caseHeader.append(el('p', 'ze-eyebrow', item.id), el('h3', null, item.question),
        sourceLink('Original public question', item.sourceUrl),
        el('p', 'ze-muted', 'Source observed: ' + (item.sourceObservedAt || 'Not recorded; see provenance')));
      content.append(caseHeader);
      const contextSection = el('section', 'ze-section'); contextSection.append(el('h3', null, 'Reported context'));
      const context = el('dl', 'ze-context');
      for (const key of Object.keys(item.reportedContext)) {
        const label = FIELDS[key];
        const value = item.reportedContext[key]; row(context, label, value == null ? 'Not reported' : value, value == null);
      }
      contextSection.append(context); content.append(contextSection);
      const unknown = el('section', 'ze-section ze-unknown-box');
      unknown.append(el('h3', null, 'Known unknowns'));
      const missing = [...new Set([...item.missingContext, ...Object.keys(item.reportedContext).filter(key => item.reportedContext[key] == null)])];
      unknown.append(el('p', null, missing.length ? 'Not established: ' + missing.map(key => FIELDS[key]).join('; ') + '.' : 'No missing schema fields recorded. Runtime behavior is still unverified.'));
      unknown.append(el('p', null, 'No device execution or new model request is performed here. Unknown does not mean unsupported.'));
      content.append(unknown);
      const checks = Object.hasOwn(CHECKS_BY_CASE, item.id) ? CHECKS_BY_CASE[item.id] : [];
      const clarification = el('section', 'ze-section ze-key-clarification');
      clarification.append(el('h3', null, 'Key clarification before recommending'),
        el('p', 'ze-muted', 'Suggested checks from the existing public-case review, not a new model answer or a proven fix. Missing fields alone are not a diagnosis.'));
      const checkList = el('ul', 'ze-checks');
      for (const check of checks) checkList.append(el('li', null, check));
      if (!checks.length) checkList.append(el('li', null, 'No case-specific clarification is recorded. Inspect the available evidence before proposing a recommendation.'));
      clarification.append(checkList); content.append(clarification);
      const findings = el('section', 'ze-section ze-meeting-findings');
      findings.append(el('h3', null, 'This week’s review · findings and next experiment'),
        el('p', 'ze-muted', 'Existing evidence recap for this selected public case; no fresh experiment has been run.'));
      const recordedReviews = detail.runs.flatMap(run => run.steps
        .filter(step => step.title.startsWith('6 / '))
        .map(step => ({ run, step })));
      for (const { run, step } of recordedReviews) findings.append(
        el('p', 'ze-muted', 'Recorded review · ' + run.id + ' · observed ' + run.observedAt),
        el('p', null, step.text));
      if (detail.sourceReview) findings.append(el('p', 'ze-muted', 'Official-source review only · ' + detail.sourceReview.reviewedAt), el('p', null, detail.sourceReview.finding));
      if (!recordedReviews.length && !detail.sourceReview) findings.append(el('p', null, 'No recorded review finding is available for this case. Evidence absence is not a successful answer or a diagnosed documentation failure.'));
      findings.append(el('h4', null, 'Next experiment · planned only / NOT_RUN'),
        el('p', null, detail.runs.length ? 'Resolve the key clarification above, then compare a preserved answer against the same predefined source-support, relevance, detail and clarification rubric. Keep model settings, permitted outputs and unresolved failures; do not infer improvement from these exploratory records.' : 'Establish the missing case evidence and runtime context before an answer-quality experiment. A source review is not a model response; no response or score is supplied here.'),
        el('p', 'ze-limits', 'Any device-specific conclusion requires a separate authorized runtime test. No baseline result, measured improvement or customer acceptance is established.'));
      content.append(findings);
      const review = detail.sourceReview;
      if (review) {
        const section = el('section', 'ze-section');
        section.append(el('h3', null, 'Official-documentation review'),
          sourceLink(review.title + ' · version ' + review.documentVersion, review.url),
          el('p', 'ze-muted', 'Reviewed ' + review.reviewedAt + ' · ' + review.applicability),
          el('p', null, review.finding), el('p', 'ze-condition', review.condition),
          el('h4', null, 'Next verification'), el('p', null, review.nextCheck),
          el('p', 'ze-limits', review.notEstablished));
        content.append(section);
      }
      const records = el('section', 'ze-section'); records.append(el('h3', null, 'Historical exploratory evidence'));
      if (!detail.runs.length) records.append(el('p', null, 'No recorded model response is available for this case. An answer has not been generated.'));
      for (const run of detail.runs) {
        const record = el('article', 'ze-record');
        record.append(el('p', 'ze-badge', 'RECORDED EXPLORATORY · NOT A LIVE RESPONSE'),
          el('p', 'ze-muted', 'Observed ' + run.observedAt + ' · ' + run.id),
          el('p', 'ze-model', run.modelDisplay),
          el('p', 'ze-limits', 'Device tested: no · Baseline eligible: no · Exact model version: ' + (run.exactModelVersion || 'unknown')));
        const steps = el('div', 'ze-steps');
        for (const step of run.steps) {
          const block = el('details', 'ze-step'); block.append(el('summary', null, step.title), el('p', null, step.text)); steps.append(block);
        }
        record.append(steps, el('h4', null, 'Versioned sources used in this recorded run'));
        const sources = el('ul', 'ze-sources');
        for (const source of run.sources) { const li = el('li'); li.append(sourceLink(source.title, source.url)); sources.append(li); }
        record.append(sources); records.append(record);
      }
      content.append(records);
      const relative = '/#case=' + encodeURIComponent(item.id);
      workbench.href = new URL(relative, win.location.origin).href;
      workbench.setAttribute('data-relative-href', relative);
      status.textContent = 'Loaded from the read-only API · ' + detail.runs.length + ' historical exploratory run' + (detail.runs.length === 1 ? '' : 's') + (review ? ' · official-source review available.' : '.');
    }
    async function loadCase(id) {
      if (!state.catalog?.some(item => item.id === id) || state.detached || state.mode !== 'enhanced') return;
      state.selectedId = id; state.detail = null; select.value = id; content.replaceChildren();
      workbench.href = new URL('/#case=' + encodeURIComponent(id), win.location.origin).href;
      workbench.setAttribute('data-relative-href', '/#case=' + encodeURIComponent(id));
      const token = begin('Reading the selected public case…');
      try {
        const detail = validateDetail(await read(casePath(id), token.signal), id);
        if (!current(token)) return;
        state.detail = detail; state.busy = false; content.setAttribute('aria-busy', 'false'); renderDetail(detail);
      } catch (error) { fail(error, token); }
    }
    async function loadCatalog() {
      select.disabled = true; content.replaceChildren();
      const token = begin('Checking the public read-only evidence service…');
      try {
        const catalog = validateCatalog(await read('/api/cases', token.signal));
        if (!current(token)) return;
        state.catalog = catalog; select.replaceChildren();
        for (const item of catalog) {
          const option = el('option', null, item.question); option.value = item.id; select.append(option);
        }
        if (!catalog.length) {
          select.append(el('option', null, 'No public cases available'));
          state.busy = false; content.setAttribute('aria-busy', 'false');
          status.textContent = 'The read-only service returned no public cases.'; retry.hidden = false; return;
        }
        select.disabled = false;
        const selected = catalog.find(item => item.id === state.selectedId) || catalog.find(item => item.id === "ZF-WEB-INTEGRATION") || catalog.find(item => item.id === "ZF-TC52X-MAUI-SERIAL") || catalog.find(item => item.recordedRunCount > 0) || catalog[0];
        await loadCase(selected.id);
      } catch (error) { fail(error, token); }
    }
    function retryLoad() { if (state.mode !== 'enhanced' || state.detached) return; if (state.catalog?.length && state.selectedId) void loadCase(state.selectedId); else void loadCatalog(); }
    function onSelect() { void loadCase(select.value); }
    function setMode(next) {
      if (state.detached) throw new Error('Overlay is detached.');
      if (!['original', 'enhanced'].includes(next)) throw new Error('Unknown view mode.');
      const focusInPanel = panel.contains(shadow.activeElement);
      state.mode = next; panel.hidden = next === 'original'; shell.setAttribute('data-mode', next);
      original.setAttribute('aria-pressed', String(next === 'original')); enhanced.setAttribute('aria-pressed', String(next === 'enhanced'));
      enhanced.setAttribute('aria-expanded', String(next === 'enhanced'));
      if (next === 'original') {
        cancelPending(); if (focusInPanel) enhanced.focus();
      } else if (!state.busy && !state.detail) {
        retryLoad();
      }
      return next;
    }
    function onKey(event) {
      if (event.key === 'Escape' && state.mode === 'enhanced') {
        event.preventDefault(); event.stopPropagation(); setMode('original'); enhanced.focus();
      }
    }
    select.addEventListener('change', onSelect); shadow.addEventListener('keydown', onKey);
    const api = Object.freeze({
      host, get mode() { return state.mode; }, setMode,
      detach() {
        if (state.detached) return;
        const ownedFocus = doc.activeElement === host || !!shadow.activeElement;
        cancelPending(); state.detached = true;
        shadow.removeEventListener('keydown', onKey); select.removeEventListener('change', onSelect);
        host.remove(); mounts.delete(doc);
        if (ownedFocus && previousFocus?.isConnected && typeof previousFocus.focus === 'function') previousFocus.focus();
      }
    });
    setMode('original'); doc.body.append(host); mounts.set(doc, api); return api;
  }
  function detach(win) { mounts.get(win.document)?.detach(); }
  return Object.freeze({ mount, detach, safeSourceUrl, casePath, validateCatalog, validateDetail, createReader });
});
