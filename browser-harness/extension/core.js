export const SCHEMA = 'zebra-evidence-packet/1';
export const HOSTS = Object.freeze(['techdocs.zebra.com', 'developer.zebra.com', 'developer.android.com']);
export const MAX_EXCERPT_BYTES = 65536;
const utf8 = new TextEncoder();
export function text(value, name, max, required = true) {
  if (typeof value !== 'string' || (required && !value.trim())) throw new Error(`${name} is required.`);
  if (utf8.encode(value).length > max) throw new Error(`${name} exceeds ${max} bytes; it was not shortened or saved.`);
  return value;
}
export function sourceLocator(raw) {
  text(raw, 'Source URL', 8192);
  let u;
  try { u = new URL(raw); } catch { throw new Error('A valid official HTTPS source URL is required.'); }
  if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname) || u.username || u.password || (u.port && u.port !== '443')) {
    throw new Error('Only HTTPS on the three listed official hosts and default port is supported.');
  }
  const sanitized = !!(u.search || u.hash);
  u.search = ''; u.hash = '';
  return {sourceUrl: u.href, locatorSanitized: sanitized};
}
const LOCATOR_REASONS=new Set(['QUERY_BOUND_URL','NO_SINGLE_RANGE','UNSUPPORTED_RANGE','NO_UNIQUE_MAIN','NO_EXPLICIT_SECTION','INVALID_ANCHOR','NON_UNIQUE_ANCHOR','INVALID_HEADING','CROSS_SECTION_OR_HEADING']);
function sectionLocator(value,method){
  exactKeys(value,['status','headingText','anchor','reason']);
  if(method!=='browser-selection')throw new Error('Only browser capture may include section locator metadata.');
  if(value.status==='UNRESOLVED'&&value.headingText===null&&value.anchor===null&&LOCATOR_REASONS.has(value.reason))return {status:value.status,headingText:null,anchor:null,reason:value.reason};
  if(value.status!=='DOM_SECTION_BOUND'||!['EXPLICIT_LABELLED_SECTION','EXPLICIT_URL_FRAGMENT_SIBLING_BLOCK'].includes(value.reason)||typeof value.anchor!=='string'||! /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/.test(value.anchor))throw new Error('Invalid section locator.');
  return {status:value.status,headingText:text(value.headingText,'Observed heading',512),anchor:value.anchor,reason:value.reason};
}
export function evidenceContent(input) {
  if (!['browser-selection', 'manual-paste'].includes(input.captureMethod)) throw new Error('Invalid capture method.');
  const {sourceUrl, locatorSanitized} = sourceLocator(input.sourceUrl);
  const content={schema: 'zebra-evidence-snapshot/1', captureMethod: input.captureMethod, sourceUrl,
    sourceTitle: text(input.sourceTitle, 'Source title', 2048),
    locatorSanitized: locatorSanitized || input.locatorSanitized === true,
    excerpt: text(input.excerpt, 'Excerpt', MAX_EXCERPT_BYTES)};
  if(input.sectionLocator?.status==='DOM_SECTION_BOUND'&&new URL(input.sourceUrl).search)throw Error('Query-bearing URL cannot bind a section.');
  if(input.sectionLocator!==undefined){content.schema='zebra-evidence-snapshot/2';content.sectionLocator=sectionLocator(input.sectionLocator,input.captureMethod);}
  return content;
}
export async function digest(content) {
  const bytes = await crypto.subtle.digest('SHA-256', utf8.encode(JSON.stringify(content)));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
export async function snapshot(input) {
  const content = evidenceContent(input);
  return {...content, id: crypto.randomUUID(), capturedAt: new Date().toISOString(), sha256: await digest(content)};
}
export async function verifySnapshot(record) {
  try {
    const fields=['schema','captureMethod','sourceUrl','sourceTitle','locatorSanitized','excerpt','id','capturedAt','sha256'];
    if(record.schema==='zebra-evidence-snapshot/2')fields.push('sectionLocator');
    exactKeys(record,fields);
    if (!['zebra-evidence-snapshot/1','zebra-evidence-snapshot/2'].includes(record.schema) || !validId(record.id) || !validTime(record.capturedAt) ||
        typeof record.locatorSanitized !== 'boolean' || !/^[a-f0-9]{64}$/.test(record.sha256) || sourceLocator(record.sourceUrl).sourceUrl !== record.sourceUrl) return false;
    return record.sha256 === await digest(evidenceContent(record));
  } catch { return false; }
}
export function emptyPacket() { return {schema: SCHEMA, snapshots: [], reviews: []}; }
function exactKeys(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || JSON.stringify(Object.keys(value).sort()) !== JSON.stringify([...keys].sort())) throw new Error('Record contains missing or unsupported fields.');
}
function validId(value) { return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value); }
function validTime(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value; }
export function checkPacket(packet) {
  exactKeys(packet, ['schema','snapshots','reviews']);
  if (packet?.schema !== SCHEMA || !Array.isArray(packet.snapshots) || !Array.isArray(packet.reviews)) throw new Error('Saved packet has an unsupported format.');
  if (packet.snapshots.length > 500 || packet.reviews.length > 1000 || utf8.encode(JSON.stringify(packet)).length > 7 * 1024 * 1024) throw new Error('Saved packet exceeds supported limits.');
  return packet;
}
export async function validatePacket(packet) {
  checkPacket(packet);
  const ids = new Set();
  const sources = new Map();
  for (const s of packet.snapshots) {
    if (ids.has(s.id) || !await verifySnapshot(s)) throw new Error('Snapshot integrity or identity check failed.');
    ids.add(s.id); sources.set(s.id, s);
  }
  for (const r of packet.reviews) {
    exactKeys(r, ['id','snapshotId','snapshotSha256','question','proposedEdit','reviewerLabel','decision','reviewedAt','authenticatedSignoff']);
    if (!validId(r.id) || ids.has(r.id) || !validTime(r.reviewedAt) || r.authenticatedSignoff !== false ||
        !['draft','needs-review','review-recorded'].includes(r.decision) || !sources.has(r.snapshotId) || typeof r.snapshotSha256 !== 'string' || sources.get(r.snapshotId).sha256 !== r.snapshotSha256) throw new Error('Review integrity or evidence binding check failed.');
    text(r.question, 'Question', 8192); text(r.proposedEdit, 'Proposed edit', 32768); text(r.reviewerLabel, 'Reviewer label', 512); ids.add(r.id);
  }
  return packet;
}
export function review(input, evidence) {
  if (!evidence || input.snapshotId !== evidence.id) throw new Error('The selected snapshot no longer exists.');
  if (!['draft', 'needs-review', 'review-recorded'].includes(input.decision)) throw new Error('Invalid review status.');
  return {id: crypto.randomUUID(), snapshotId: evidence.id, snapshotSha256: evidence.sha256,
    question: text(input.question, 'Question', 8192), proposedEdit: text(input.proposedEdit, 'Proposed edit', 32768),
    reviewerLabel: text(input.reviewerLabel, 'Reviewer label', 512),
    decision: input.decision, reviewedAt: new Date().toISOString(), authenticatedSignoff: false};
}
export function assertSameCapture(beforeUrl, extraction, confirmation) {
  if (!extraction?.documentId || extraction.frameId !== 0 || !confirmation || confirmation.documentId !== extraction.documentId ||
      beforeUrl !== extraction.result?.url || extraction.result.url !== confirmation.result?.url) {
    throw new Error('The page changed during capture. Nothing from this attempt was saved. Select the text again.');
  }
  sourceLocator(extraction.result.url);
}
// Chrome storage may reorder JSON object properties. Compare validated values,
// retaining exact primitive values, nested keys and array order.
function sameStoredValue(a,b){
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameStoredValue(v,b[i]));
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameStoredValue(a[k],b[k]));
}
export function createStore(adapter) {
  let chain = Promise.resolve();
  const read = async () => validatePacket((await adapter.get('packet')).packet || emptyPacket());
  const append = (kind, record) => {
    const operation = chain.then(async () => {
      if (!['snapshots', 'reviews'].includes(kind)) throw new Error('Invalid record type.');
      const packet = await read();
      if (packet[kind].some(r => r.id === record.id)) throw new Error('This record is already saved; it was not duplicated.');
      if (kind === 'reviews' && !packet.snapshots.some(s => s.id === record.snapshotId && s.sha256 === record.snapshotSha256)) throw new Error('Review evidence does not match the saved snapshot.');
      const next = {...packet, [kind]: [...packet[kind], record]};
      if (utf8.encode(JSON.stringify(next)).length > 7 * 1024 * 1024) throw new Error('Local packet limit reached. Export your evidence; this new record was not saved.');
      await validatePacket(next);
      await adapter.set({packet: next});
      let persisted;
      try { persisted = await read(); } catch { throw new Error('Save outcome is uncertain: readback failed. Reopen the panel and check before repeating.'); }
      if (!sameStoredValue(persisted,next)) throw new Error('Save outcome is uncertain: readback differs. Export/check existing records before repeating.');
      return persisted;
    });
    chain = operation.catch(() => {});
    return operation;
  };
  const clearSaved = (expectedDigest, phrase) => {
    const operation=chain.then(async()=>{
      if(phrase!=='CLEAR SAVED EVIDENCE'||! /^[a-f0-9]{64}$/.test(expectedDigest))throw Error('Explicit confirmation and matching backup are required.');
      const current=await read();
      if(await digest(current)!==expectedDigest)throw Error('Saved evidence changed; export and verify a fresh backup before clearing.');
      const next=emptyPacket();
      try{await adapter.set({packet:next});}catch{throw Error('Clear outcome uncertain: write acknowledgement failed. Reopen and check current saved evidence; do not repeat without a freshly verified matching backup.');}
      let persisted;
      try{persisted=await read();}catch{throw Error('Clear outcome uncertain: readback failed. Reopen and check current saved evidence; do not repeat without a freshly verified matching backup.');}
      if(!sameStoredValue(persisted,next))throw Error('Clear outcome uncertain: readback differs. Reopen and check current saved evidence; do not repeat without a freshly verified matching backup.');
      return persisted;
    });
    chain=operation.catch(()=>{});
    return operation;
  };
  return {read, append, clearSaved};
}
