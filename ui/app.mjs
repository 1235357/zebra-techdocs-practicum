import {Conversation, CONTEXT_FIELDS, LIMITS, normalizeContext, parseCaseFile, safeCitationURL, validateEndpoint} from './core.mjs';
import {createFixtureAdapter, createHttpAdapter} from './adapters.mjs';

const FIELD_LABELS = {device_model: 'Device model', android_version: 'Android version', build_version: 'Build version', scan_engine: 'Scan engine', datawedge_version: 'DataWedge version', feature: 'Feature / software area'};
const STATUS_LABELS = {pending: 'Preparing response', cancelled: 'Request cancelled', ANSWERED: 'Answer returned', NEEDS_CLARIFICATION: 'Needs clarification', INSUFFICIENT_EVIDENCE: 'Insufficient evidence', ERROR: 'Response error'};

/** Optional adapterFactory supports project integration and explicit test harnesses. */
export function mountApp(doc, {adapterFactory} = {}) {
  const required = ['mode', 'scenario', 'endpoint', 'network-consent', 'connection-options', 'fixture-options', 'new-conversation', 'case-file', 'case-summary',
    'question-form', 'question', 'send-question', 'followup-form', 'followup', 'send-followup', 'composer-help', 'input-error', 'thread', 'empty-state',
    'live-status', 'mode-badge', 'cancel-request', 'retry-request', 'progress-label'];
  const el = Object.fromEntries([...required, ...CONTEXT_FIELDS.map(k => `ctx-${k}`)].map(id => {
    const node = doc.getElementById(id); if (!node) throw new Error(`UI shell is missing ${id}.`); return [id, node];
  }));
  const origin = new URL(doc.baseURI).origin;
  const sourceURL = new URL('./fixtures/source.html', doc.baseURI).href;
  let importGeneration = 0;
  let activeAdapter = null;
  const cards = new Map();
  const session = new Conversation(onSessionChange);
  const node = (tag, content, className) => {
    const n = doc.createElement(tag); if (content !== undefined) n.textContent = String(content);
    if (className) n.className = className; return n;
  };
  const announce = message => { el['live-status'].textContent = message; };
  const clearError = () => { el['input-error'].textContent = ''; };
  function showError(error) { el['input-error'].textContent = error instanceof Error ? error.message : 'The request could not be processed.'; }
  function readContext() { return normalizeContext(Object.fromEntries(CONTEXT_FIELDS.map(k => [k, el[`ctx-${k}`].value]))); }
  function writeContext(context = {}) { for (const k of CONTEXT_FIELDS) el[`ctx-${k}`].value = context[k] ?? ''; }
  function addMetadata(parent, pairs) {
    const dl = node('dl', undefined, 'metadata');
    for (const [label, value] of pairs) { dl.append(node('dt', label), node('dd', value ?? 'Not supplied')); }
    parent.append(dl);
  }
  function addList(parent, items, className = '') {
    const ul = node('ul', undefined, className); items.forEach(item => ul.append(node('li', item))); parent.append(ul);
  }
  function linkFor(url) {
    const safe = safeCitationURL(url, origin);
    if (!safe) return node('p', `Link disabled: ${url}. Only HTTPS or same-origin HTTP links without credentials are clickable.`, 'muted unsafe-link');
    const a = node('a', url); a.href = safe; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.referrerPolicy = 'no-referrer'; return a;
  }
  function caseSummary(record) {
    el['case-summary'].replaceChildren();
    if (!record) { el['case-summary'].append(node('p', 'No project case loaded. A new question starts a synthetic development case.', 'muted')); return; }
    const details = node('details', undefined, 'case-details'); details.append(node('summary', `Case: ${record.case_id}`));
    addMetadata(details, [['Kind', record.kind], ['Partition', record.partition], ['Verification label supplied with case', `${record.verification_status} — not verified by this UI`],
      ['Source observed', record.source_observed_at], ['Context handling', 'Trimmed strings; unknown values become null.']]);
    if (record.source_url) details.append(linkFor(record.source_url));
    else details.append(node('p', 'No case source supplied.', 'muted'));
    if (record.missing_facts.length) { details.append(node('h3', 'Missing facts supplied with case')); addList(details, record.missing_facts); }
    el['case-summary'].append(details);
  }
  function modeLabel() { return el.mode.value === 'fixture' ? 'SYNTHETIC FIXTURE · local demo' : 'HTTP ADAPTER · not verified'; }
  function refreshControls() {
    const history = session.history; const started = history.length > 0; const last = history.at(-1);
    const http = el.mode.value === 'http';
    el['connection-options'].hidden = !http; el['fixture-options'].hidden = http;
    el.endpoint.disabled = started; el['network-consent'].disabled = started; el.scenario.disabled = started;
    el.question.readOnly = started || !!session.caseRecord;
    el['question-form'].hidden = started; el['followup-form'].hidden = !started;
    el['send-question'].disabled = session.pending; el['send-followup'].disabled = session.pending;
    el.followup.disabled = session.pending;
    el['cancel-request'].hidden = !session.pending;
    el['retry-request'].hidden = session.pending || !last || !['ERROR', 'cancelled'].includes(last.state);
    el['empty-state'].hidden = started;
    el.thread.setAttribute('aria-busy', String(session.pending));
    el['mode-badge'].textContent = modeLabel();
    el['mode-badge'].dataset.mode = el.mode.value;
    el['progress-label'].textContent = session.pending ? 'Waiting for the selected adapter…' : last ? STATUS_LABELS[last.state] : 'Ready when you are';
    el['composer-help'].textContent = started
      ? 'Add a short follow-up to submit updated context. Earlier answers keep their original version snapshot. Ctrl/Cmd + Enter sends.'
      : 'Describe the behavior and the software involved. Known context is optional. Ctrl/Cmd + Enter sends.';
  }
  function renderEvidence(parent, response) {
    const {answer, evidence} = response;
    const section = node('section', undefined, 'evidence-list'); section.append(node('h3', 'Evidence & citations'));
    if (!evidence.length) section.append(node('p', 'No evidence was supplied.', 'muted'));
    if (!answer.citations.length) section.append(node('p', 'No claim-level citations were supplied.', 'muted'));
    for (const e of evidence) {
      const claims = answer.citations.filter(c => c.evidence_id === e.evidence_id).map(c => c.claim);
      const details = node('details', undefined, 'evidence-card'); details.dataset.evidenceId = e.evidence_id;
      details.append(node('summary', `${e.evidence_id} · ${e.document_version}`));
      details.append(node('h4', claims.length ? 'Claims citing this source' : 'Additional source supplied; no claim cites it'));
      if (claims.length) addList(details, claims);
      details.append(linkFor(e.url));
      addMetadata(details, [['Document version', e.document_version], ['Observed date supplied', e.observed_at], ['Applicability supplied', e.applicability],
        ['Content SHA-256', e.content_sha256], ['Citation review', 'Support and version fit have not been independently checked.']]);
      details.append(node('h4', 'Supported claims supplied by adapter'));
      if (e.supported_claims.length) addList(details, e.supported_claims); else details.append(node('p', 'None supplied.', 'muted'));
      details.append(node('h4', 'Source uncertainty'));
      if (e.uncertainty.length) addList(details, e.uncertainty); else details.append(node('p', 'None supplied; this does not establish certainty.', 'muted'));
      section.append(details);
    }
    for (const citation of answer.citations.filter(c => !evidence.some(e => e.evidence_id === c.evidence_id))) {
      const unresolved = node('div', undefined, 'evidence-card unresolved');
      unresolved.append(node('h4', `Unresolved citation: ${citation.evidence_id}`), node('p', citation.claim), node('p', 'The matching evidence record was not supplied. This is not verified support.', 'muted'));
      section.append(unresolved);
    }
    parent.append(section);
  }
  function renderResponse(target, turn) {
    target.replaceChildren();
    const header = node('header', undefined, 'response-header');
    header.append(node('span', turn.modeLabel, 'badge mode-label'), node('h2', STATUS_LABELS[turn.state], 'response-status'));
    target.append(header);
    if (turn.state === 'pending') { target.append(node('p', 'Preparing a response with the submitted question and context…', 'response-text')); return; }
    if (turn.state === 'cancelled') { target.append(node('p', turn.error, 'response-text')); return; }
    if (turn.error) { target.append(node('p', turn.error, 'response-text'), node('p', 'No answer was accepted. Retry explicitly or add a follow-up.', 'muted')); return; }
    const answer = turn.response.answer;
    if (answer.answer) {
      if (answer.status !== 'ANSWERED') target.append(node('h3', 'Adapter note — not a final answer'));
      target.append(node('p', answer.answer, 'response-text'));
    } else if (answer.status === 'INSUFFICIENT_EVIDENCE') target.append(node('p', 'The adapter did not return a supported answer. Review what is still unknown below.', 'response-text'));
    else if (answer.status === 'ERROR') target.append(node('p', 'The adapter reported an error. No final answer is available.', 'response-text'));
    if (answer.clarifying_questions.length) {
      target.append(node('h3', answer.status === 'NEEDS_CLARIFICATION' ? 'Please clarify' : 'Follow-up questions'));
      addList(target, answer.clarifying_questions, 'clarifying-questions');
    }
    const uncertainty = node('section', undefined, 'uncertainty'); uncertainty.append(node('h3', 'What remains unknown'));
    if (answer.uncertainty.length) addList(uncertainty, answer.uncertainty, 'uncertainty-list');
    else uncertainty.append(node('p', 'No uncertainty was supplied; that is not a certainty judgement.', 'muted'));
    target.append(uncertainty);
    renderEvidence(target, turn.response);
    target.append(node('p', answer.model_run_id
      ? `Run ID supplied by adapter: ${answer.model_run_id}. Its run record has not been independently checked.`
      : turn.modeLabel.startsWith('SYNTHETIC') ? 'No model run. This is a synthetic fixture response.' : 'No model run ID was supplied.', 'muted run-note'));
  }
  function renderTurn(turn, count) {
    let card = cards.get(turn.id);
    if (!card) {
      const article = node('article', undefined, 'turn'); article.dataset.turnId = turn.id;
      const user = node('section', undefined, 'user-turn');
      user.append(node('h2', count === 1 ? 'Your question' : `Follow-up ${count - 1}`), node('p', turn.text, 'question-text'));
      const snapshot = node('details', undefined, 'snapshot'); snapshot.dataset.context = JSON.stringify(turn.context);
      snapshot.append(node('summary', `Submitted context · DataWedge ${turn.context.datawedge_version ?? 'unknown'} · ${turn.context.device_model ?? 'device unknown'}`));
      addMetadata(snapshot, CONTEXT_FIELDS.map(k => [FIELD_LABELS[k], turn.context[k] ?? 'Unknown']));
      snapshot.append(node('p', 'This snapshot stays with this response. Complete context does not establish compatibility.', 'muted'));
      user.append(snapshot);
      const response = node('section', undefined, 'response-card'); article.append(user, response); el.thread.append(article);
      card = {article, response}; cards.set(turn.id, card);
    }
    card.article.dataset.status = turn.state;
    renderResponse(card.response, turn);
  }
  function onSessionChange(event) {
    if (event.type === 'reset') { cards.clear(); el.thread.replaceChildren(); }
    if (event.type === 'case') caseSummary(event.caseRecord);
    if (event.type === 'turn') {
      renderTurn(event.turn, event.count);
      if (event.count === 1 && event.turn.state === 'pending') caseSummary(session.caseRecord);
      announce(`${STATUS_LABELS[event.turn.state]}.${event.turn.state === 'NEEDS_CLARIFICATION' ? ' Review the clarification and add a follow-up.' : ''}`);
    }
    refreshControls();
  }
  function resolveAdapter() {
    if (session.history.length && activeAdapter) return activeAdapter;
    const options = {mode: el.mode.value, scenario: el.scenario.value, endpoint: el.endpoint.value, origin, sourceURL};
    if (options.mode === 'http') {
      validateEndpoint(options.endpoint, origin);
      if (!el['network-consent'].checked) throw new Error('Confirm that Send will transmit the question and context to the configured service.');
    }
    return adapterFactory ? adapterFactory(options) : options.mode === 'fixture' ? createFixtureAdapter(options) : createHttpAdapter(options);
  }
  async function submit(event, followup) {
    event.preventDefault(); clearError(); const generation = importGeneration;
    try {
      // A native textarea normalizes CR/CRLF to LF. Imported question identity
      // comes from the canonical case record, not its read-only display value.
      const value = followup ? el.followup.value : session.caseRecord?.question ?? el.question.value;
      if (followup && !value.trim()) throw new Error('Add a short follow-up, such as Version confirmed.');
      const adapter = resolveAdapter();
      const running = session.submit(value, readContext(), {adapter, modeLabel: modeLabel()});
      activeAdapter = adapter;
      if (followup) el.followup.value = '';
      await running;
    } catch (error) { if (generation === importGeneration) showError(error); }
  }
  function resetApp(message) {
    ++importGeneration; activeAdapter = null; session.reset();
    el.question.value = ''; el.followup.value = ''; el['case-file'].value = ''; el['network-consent'].checked = false;
    writeContext(); clearError(); caseSummary(null); refreshControls(); announce(message); el.question.focus();
  }
  el['question-form'].addEventListener('submit', event => { void submit(event, false); });
  el['followup-form'].addEventListener('submit', event => { void submit(event, true); });
  for (const [input, form] of [[el.question, el['question-form']], [el.followup, el['followup-form']]]) {
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing && !event.repeat) { event.preventDefault(); form.requestSubmit(); }
    });
  }
  el['new-conversation'].addEventListener('click', () => resetApp('New conversation. Previous text has been cleared from this page.'));
  el.mode.addEventListener('change', () => resetApp('Mode changed. Previous conversation and context have been cleared.'));
  el['cancel-request'].addEventListener('click', () => { clearError(); session.cancel(); });
  el['retry-request'].addEventListener('click', async () => {
    clearError(); const generation = importGeneration;
    try { await session.retry(); } catch (error) { if (generation === importGeneration) showError(error); }
  });
  el['case-file'].addEventListener('change', async () => {
    const file = el['case-file'].files?.[0]; if (!file) return;
    const generation = ++importGeneration; clearError();
    try {
      if (file.size > LIMITS.importBytes) throw new Error('Case file exceeds 16 KiB.');
      const contents = await file.text(); if (generation !== importGeneration) return;
      const record = parseCaseFile(contents);
      session.loadCase(record); activeAdapter = null;
      el.question.value = record.question; el.followup.value = ''; el['network-consent'].checked = false;
      writeContext(record.question_version_context); refreshControls();
      announce('Question-only case loaded locally. No case data has been sent.');
    } catch (error) { if (generation === importGeneration) showError(error); }
    finally { if (generation === importGeneration) el['case-file'].value = ''; }
  });
  caseSummary(null); refreshControls(); announce('Local synthetic demo ready. No model is connected.');
  // An explicit integration/test mount can inspect state; nothing is persisted or exposed globally.
  return {session, reset: () => resetApp('New conversation.')};
}

if (typeof document !== 'undefined' && document.body?.dataset.appAutostart !== 'false') mountApp(document);
