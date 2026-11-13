(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RevisionEngine = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  const MAX_DOCUMENTS = 100, PAGE_SIZE = 10, MAX_PACKET_BYTES = 2 * 1024 * 1024;
  const MAX_DOCUMENT_BYTES = 128 * 1024, MAX_EXPORT_BYTES = 256 * 1024, MAX_BUNDLE_BYTES = 8 * 1024 * 1024;
  const MAX_QUERY_LENGTH = 120, MAX_URL_LENGTH = 2048, LOAD_TIMEOUT_MS = 10000;
  const OPS = ['replace', 'delete', 'insert', 'comment'], DECISIONS = ['pending', 'included', 'excluded'];
  const MODES = ['original', 'tracked', 'revised'], FILTERS = ['all', ...DECISIONS, 'unapplied'];
  const clone = value => JSON.parse(JSON.stringify(value));
  const bytes = text => new TextEncoder().encode(text).byteLength;
  function fail(ok, reason) { if (!ok) throw new Error(reason); }
  function shape(value, required, optional = []) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) &&
      [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
      required.every(key => Object.prototype.hasOwnProperty.call(value, key)) &&
      Object.keys(value).every(key => required.includes(key) || optional.includes(key));
  }
  function isWellFormedUnicode(text) {
    if (typeof text !== 'string') return false;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code >= 0xD800 && code <= 0xDBFF) {
        const low = text.charCodeAt(++i); if (!(low >= 0xDC00 && low <= 0xDFFF)) return false;
      } else if (code >= 0xDC00 && code <= 0xDFFF) return false;
    }
    return true;
  }
  const bounded = (text, max, min = 1) => isWellFormedUnicode(text) && text.length >= min && text.length <= max;
  function boundary(text, offset) {
    return !(offset > 0 && offset < text.length && /[\uD800-\uDBFF]/.test(text[offset - 1]) && /[\uDC00-\uDFFF]/.test(text[offset]));
  }
  function validateEdit(original, edit) {
    fail(bounded(original, 4000), 'Invalid original excerpt or Unicode.');
    fail(shape(edit, ['operation', 'start', 'end', 'quote', 'replacement', 'comment', 'decision']) && OPS.includes(edit.operation) && DECISIONS.includes(edit.decision), 'Invalid operation or review state.');
    fail(Number.isInteger(edit.start) && Number.isInteger(edit.end) && edit.start >= 0 && edit.end > edit.start && edit.end <= original.length && boundary(original, edit.start) && boundary(original, edit.end), 'Invalid source location.');
    fail(bounded(edit.quote, 4000) && original.slice(edit.start, edit.end) === edit.quote, 'Source text changed: the anchor no longer matches.');
    fail(bounded(edit.replacement, 2000, 0), 'Proposed text must be well-formed Unicode of at most 2,000 characters.');
    fail(bounded(edit.comment, 4000) && edit.comment.trim().length > 0, 'Add a well-formed review comment of at most 4,000 characters.');
    fail(!['replace', 'insert'].includes(edit.operation) || edit.replacement.trim().length > 0, 'Add the proposed wording.');
    fail(!['delete', 'comment'].includes(edit.operation) || edit.replacement === '', 'This operation does not accept replacement text.');
    return edit;
  }
  function anchorEdit(original, fields, previous) {
    fail(fields && bounded(fields.quote, 4000), 'Enter the exact original words.');
    if (previous && previous.quote === fields.quote && original.slice(previous.start, previous.end) === fields.quote) {
      return validateEdit(original, { ...fields, start: previous.start, end: previous.end, decision: 'pending' });
    }
    const start = original.indexOf(fields.quote);
    fail(start >= 0, 'Those words do not match the original excerpt.');
    fail(original.indexOf(fields.quote, start + 1) < 0, 'The words appear more than once. Use a longer, unique anchor.');
    return validateEdit(original, { ...fields, start, end: start + fields.quote.length, decision: 'pending' });
  }
  function segments(original, edit, mode) {
    validateEdit(original, edit); fail(MODES.includes(mode), 'Unknown document view.');
    if (mode === 'original' || edit.decision === 'excluded') return [{ kind: 'text', text: original }];
    // Refine rendering only. Frozen source anchors and exports remain unchanged.
    if (edit.operation === 'replace') {
      const a = Array.from(edit.quote), b = Array.from(edit.replacement);
      let p=0, q=0;
      while(p<a.length && p<b.length && a[p]===b[p]) p++;
      while(q<a.length-p && q<b.length-p && a[a.length-1-q]===b[b.length-1-q]) q++;
      const prefix=a.slice(0,p).join(''), suffix=q?a.slice(a.length-q).join(''):'';
      const removed=a.slice(p,a.length-q).join(''), added=b.slice(p,b.length-q).join('');
      const result=[{kind:'text',text:original.slice(0,edit.start)+prefix}];
      if(mode==='tracked' && removed) result.push({kind:'del',text:removed});
      if(added) result.push({kind:mode==='tracked'?'ins':'text',text:added});
      result.push({kind:'text',text:suffix+original.slice(edit.end)});
      return result.filter(s=>s.text);
    }
    const before = original.slice(0, edit.start), after = original.slice(edit.end), out = [];
    const push = (kind, text) => { if (text) out.push({ kind, text }); };
    push('text', before);
    if (edit.operation === 'comment') push(mode === 'tracked' ? 'mark' : 'text', edit.quote);
    if (edit.operation === 'insert') { push('text', edit.quote); push(mode === 'tracked' ? 'ins' : 'text', edit.replacement); }
    if (edit.operation === 'delete' || edit.operation === 'replace') {
      if (mode === 'tracked') push('del', edit.quote);
      if (edit.operation === 'replace') push(mode === 'tracked' ? 'ins' : 'text', edit.replacement);
    }
    push('text', after); return out;
  }
  function safeUrl(url) {
    if (!bounded(url, MAX_URL_LENGTH) || /[\u0000-\u0020\u007f-\u009f]/.test(url)) return false;
    try { const u = new URL(url); return u.protocol === 'https:' && ['techdocs.zebra.com', 'developer.android.com', 'docs.zebra.com'].includes(u.hostname) && (!u.port || u.port === '443') && !u.username && !u.password; } catch (_) { return false; }
  }
  function validateDocument(doc) {
    fail(shape(doc, ['id', 'title', 'location', 'version', 'question', 'limits', 'checkedDate', 'url', 'original', 'originalSha256', 'evidence', 'edit'], ['originalScope', 'sourceObservation']), 'Invalid source record schema.');
    fail(bounded(doc.id, 60) && /^[a-z0-9-]{1,60}$/.test(doc.id), 'Invalid or duplicate document ID.');
    for (const key of ['title', 'location', 'version', 'question', 'limits', 'checkedDate']) fail(bounded(doc[key], 4000), 'Missing or invalid document metadata.');
    if ('originalScope' in doc) fail(bounded(doc.originalScope, 100), 'Invalid original scope.');
    if ('sourceObservation' in doc) fail(bounded(doc.sourceObservation, 4000), 'Invalid source observation.');
    fail(safeUrl(doc.url) && bounded(doc.originalSha256, 64) && /^[a-f0-9]{64}$/.test(doc.originalSha256), 'Invalid source provenance.');
    fail(Array.isArray(doc.evidence) && doc.evidence.length <= 5 && doc.evidence.every(e => shape(e, ['title', 'url']) && bounded(e.title, 1000) && safeUrl(e.url)), 'Invalid supporting evidence.');
    validateEdit(doc.original, doc.edit);
    fail(bytes(JSON.stringify(doc)) <= MAX_DOCUMENT_BYTES, 'Source record exceeds the 128 KiB limit.');
    return doc;
  }
  function validatePacket(packet) {
    fail(shape(packet, ['schemaVersion', 'documents'], ['artifactId', 'repositoryBaseline']) && packet.schemaVersion === 1 && Array.isArray(packet.documents), 'Unsupported source packet schema.');
    fail(packet.documents.length > 0 && packet.documents.length <= MAX_DOCUMENTS, 'Unsupported source packet: require 1–100 records.');
    for (const key of ['artifactId', 'repositoryBaseline']) if (key in packet) fail(bounded(packet[key], 200), 'Invalid packet metadata.');
    const ids = new Set();
    for (const doc of packet.documents) { validateDocument(doc); fail(!ids.has(doc.id), 'Invalid or duplicate document ID.'); ids.add(doc.id); }
    fail(bytes(JSON.stringify(packet)) <= MAX_PACKET_BYTES, 'Source packet exceeds the 2 MiB limit.');
    return packet;
  }
  function noteOffset(original, edit, mode) {
    validateEdit(original,edit);
    if(mode==='original'||edit.decision==='excluded') return null;
    let prefix=0,suffix=0;
    if(edit.operation==='replace') {
      const a=Array.from(edit.quote),b=Array.from(edit.replacement);let p=0,q=0;
      while(p<a.length&&p<b.length&&a[p]===b[p])p++;
      while(q<a.length-p&&q<b.length-p&&a[a.length-1-q]===b[b.length-1-q])q++;
      prefix=a.slice(0,p).join('').length;suffix=q?a.slice(a.length-q).join('').length:0;
      return edit.start+edit.replacement.length-suffix+(mode==='tracked'?edit.quote.length-prefix-suffix:0);
    }
    if(edit.operation==='delete')return mode==='tracked'?edit.end:edit.start;
    return edit.end+(edit.operation==='insert'?edit.replacement.length:0);
  }
  return {validatePacket, validateDocument, validateEdit, segments, safeUrl, noteOffset};
});
