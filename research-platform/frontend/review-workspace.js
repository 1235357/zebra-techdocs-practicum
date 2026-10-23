/* In-memory public-material review. No server or browser-storage persistence. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root.document) {
    // Mount immediately when the deferred-script container exists: app.js may
    // complete its initial request before DOMContentLoaded listeners run.
    if (root.document.getElementById('review-workspace')) api.mount(root);
    else root.document.addEventListener('DOMContentLoaded', () => api.mount(root), { once: true });
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const CASE_IDS = Object.freeze(['DW-SO-67463829', 'DW-SO-63054714', 'DW-SO-76280041', 'DW-SO-58771736', 'DW-SO-69180232']);
  const FIELDS = Object.freeze(['questionRelevance', 'explanationDetail', 'sourceSupport', 'clarificationSufficiency', 'unresolvedBoundary']);
  const VALUES = Object.freeze(['NOT_REVIEWED', 'SUPPORTED', 'NEEDS_REVISION', 'INSUFFICIENT_EVIDENCE']);
  const mounts = new WeakMap();
  function emptyDraft() { return { questionRelevance: 'NOT_REVIEWED', explanationDetail: 'NOT_REVIEWED', sourceSupport: 'NOT_REVIEWED', clarificationSufficiency: 'NOT_REVIEWED', unresolvedBoundary: 'NOT_REVIEWED', comment: '' }; }
  function validDraft(draft) {
    return Boolean(draft && typeof draft === 'object' && !Array.isArray(draft) &&
      Object.keys(draft).length === FIELDS.length + 1 && [...FIELDS, 'comment'].every(field => Object.prototype.hasOwnProperty.call(draft, field)) && FIELDS.every(field => VALUES.includes(draft[field])) &&
      typeof draft.comment === 'string' && Array.from(draft.comment).length <= 1000);
  }
  function canExport(caseId, draft) {
    return CASE_IDS.includes(caseId) && validDraft(draft) && FIELDS.some(field => draft[field] !== 'NOT_REVIEWED');
  }
  function createPacket(caseId, draft) {
    if (!canExport(caseId, draft)) throw new Error('Choose a public case, review at least one rubric item, and limit the comment to 1,000 Unicode characters.');
    return { schemaVersion: '1.1', kind: 'HUMAN_DEMO_REVIEW', caseId,
      review: { questionRelevance: draft.questionRelevance, explanationDetail: draft.explanationDetail, sourceSupport: draft.sourceSupport, clarificationSufficiency: draft.clarificationSufficiency, unresolvedBoundary: draft.unresolvedBoundary, comment: draft.comment },
      modelExecution: 'NOT_RUN', customerAcceptance: 'NOT_ESTABLISHED', deviceExecution: 'NOT_RUN', benchmark: 'NOT_RUN',
      assessmentProvenance: 'UNAUTHENTICATED_HUMAN_REVIEW_OF_DISPLAYED_PUBLIC_MATERIAL' };
  }
  function createSession() {
    const drafts = new Map(); let selected = null;
    return {
      select(id) {
        if (id === null) { selected = null; return true; }
        if (!CASE_IDS.includes(id)) return false;
        selected = id;
        if (!drafts.has(id)) drafts.set(id, emptyDraft());
        return true;
      },
      selected: () => selected,
      draft: () => selected ? { ...drafts.get(selected) } : null,
      update(field, value) {
        if (!selected || !(FIELDS.includes(field) || field === 'comment')) return false;
        if (field === 'comment' ? typeof value !== 'string' : !VALUES.includes(value)) return false;
        drafts.get(selected)[field] = value; return true;
      },
      reset() { if (selected) drafts.set(selected, emptyDraft()); },
      packet() { return createPacket(selected, this.draft()); }
    };
  }
  function mount(win) {
    const doc = win.document, host = doc.getElementById('review-workspace');
    if (!host) return null;
    if (mounts.has(host)) return mounts.get(host);
    const session = createSession();
    const element = (tag, text) => { const n = doc.createElement(tag); if (text !== undefined) n.textContent = text; return n; };
    host.replaceChildren();
    const heading = element('h3', 'Session-only human review');
    const identity = element('p'); identity.className = 'review-case'; identity.setAttribute('aria-live', 'polite');
    const explanation = element('p', 'Your judgments concern the displayed public material—not model scores, device validation or customer approval. No reviewer identity is verified. Drafts stay only in this page’s memory; reload clears all drafts. Switching cases or views preserves drafts. Export downloads a local file only.');
    const fields = element('fieldset'), legend = element('legend', 'Review the displayed material'); fields.append(legend);
    const labels = {
      questionRelevance: 'Question relevance — does the displayed guidance address this question?',
      explanationDetail: 'Explanation detail — is the explanation sufficiently detailed to understand the guidance and its limits?',
      sourceSupport: 'Source support — are the displayed claims supported by the cited material?',
      clarificationSufficiency: 'Clarification sufficiency — do the suggested checks address the information needed?',
      unresolvedBoundary: 'Unresolved boundary — are the remaining unknowns and untested behavior stated clearly?'
    };
    const valueLabels = { NOT_REVIEWED: 'Not reviewed', SUPPORTED: 'Supported by my review', NEEDS_REVISION: 'Needs revision', INSUFFICIENT_EVIDENCE: 'Insufficient evidence to judge' };
    const controls = {};
    FIELDS.forEach(field => {
      const label = element('label', labels[field]);
      const select = element('select'); select.id = 'human-review-' + field; label.setAttribute('for', select.id);
      VALUES.forEach(value => { const option = element('option', valueLabels[value]); option.value = value; select.append(option); });
      select.addEventListener('change', () => { session.update(field, select.value); status.textContent = ''; updateAvailability(); });
      controls[field] = select; fields.append(label, select);
    });
    const commentLabel = element('label', 'Optional non-sensitive comment (maximum 1,000 Unicode characters). Do not enter private, customer or credential information.');
    const comment = element('textarea'); comment.id = 'human-review-comment'; comment.rows = 4; commentLabel.setAttribute('for', comment.id);
    const count = element('p'); count.className = 'review-count'; count.id = 'human-review-count'; count.setAttribute('aria-live', 'polite'); comment.setAttribute('aria-describedby', count.id);
    comment.addEventListener('input', () => { session.update('comment', comment.value); status.textContent = ''; updateAvailability(); });
    fields.append(commentLabel, comment, count);
    const download = element('button', 'Export this case’s review JSON'); download.type = 'button';
    const reset = element('button', 'Reset this case’s draft'); reset.type = 'button'; reset.className = 'secondary';
    const actions = element('div'); actions.className = 'review-actions'; actions.append(download, reset);
    const status = element('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    function updateAvailability() {
      const draft = session.draft(), selected = session.selected();
      fields.disabled = !selected; reset.disabled = !selected;
      download.disabled = !canExport(selected, draft);
      const length = draft ? Array.from(draft.comment).length : 0;
      count.textContent = length + ' / 1,000 characters' + (length > 1000 ? ' — shorten the comment before export; text has not been truncated.' : '');
      comment.setAttribute('aria-invalid', length > 1000 ? 'true' : 'false');
    }
    function render() {
      const draft = session.draft() || emptyDraft();
      identity.textContent = session.selected() ? 'Review and export case: ' + session.selected() : 'No validated case selected. Review controls are disabled while evidence loads.';
      FIELDS.forEach(field => { controls[field].value = draft[field]; }); comment.value = draft.comment;
      status.textContent = ''; updateAvailability();
    }
    reset.addEventListener('click', () => { if (!session.selected()) return; session.reset(); render(); status.textContent = 'Current case draft reset. Other case drafts are unchanged.'; });
    download.addEventListener('click', () => {
      if (!canExport(session.selected(), session.draft())) return;
      let url = null, link = null;
      try {
        const packet = session.packet();
        url = win.URL.createObjectURL(new win.Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' }));
        link = element('a'); link.href = url; link.download = 'human-demo-review-' + packet.caseId + '.json'; link.hidden = true;
        host.append(link); link.click();
        status.textContent = 'Local JSON download requested for ' + packet.caseId + '. This does not establish customer acceptance or a saved server record.';
      } catch (_) { status.textContent = 'Download could not be requested. Your in-memory draft is unchanged.'; }
      finally {
        if (link) link.remove();
        if (url) win.setTimeout(() => win.URL.revokeObjectURL(url), 0);
      }
    });
    host.append(heading, identity, explanation, fields, actions, status);
    win.addEventListener('zebra-case-selected', event => {
      if (!event || !event.detail || !Object.prototype.hasOwnProperty.call(event.detail, 'caseId')) return;
      if (session.select(event.detail.caseId)) render();
    });
    const controller = { session }; mounts.set(host, controller); render(); return controller;
  }
  return { CASE_IDS, FIELDS, VALUES, emptyDraft, validDraft, canExport, createPacket, createSession, mount };
});
