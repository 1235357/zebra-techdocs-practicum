'use strict';
// Independent offline DOM integration, not actual browser/layout/download acceptance.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const seed = require('../data/seed.json');
const { mount } = require('./app.js');
class EventBus {
  constructor() { this.listeners = new Map(); }
  addEventListener(name, fn) { if (!this.listeners.has(name)) this.listeners.set(name, []); this.listeners.get(name).push(fn); }
  removeEventListener(name, fn) { this.listeners.set(name, (this.listeners.get(name) || []).filter(f => f !== fn)); }
  dispatchEvent(event) { for (const fn of this.listeners.get(event.type) || []) fn(event); return true; }
}
class Element extends EventBus {
  constructor(tag) { super(); this.tagName = tag.toUpperCase(); this.children = []; this.attributes = {}; this._text = ''; this.hidden = false; this.disabled = false; this.value = ''; this.style = {}; this.dataset = {}; this.classList = {add(){},remove(){},toggle(){}}; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(n => n.textContent).join(''); }
  append(...nodes) { for (const n of nodes) { n.parentNode = this; this.children.push(n); } }
  appendChild(n) { this.append(n); return n; }
  replaceChildren(...nodes) { this._text = ''; this.children = []; this.append(...nodes); }
  setAttribute(k,v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  removeAttribute(k) { delete this.attributes[k]; }
  focus() {} scrollIntoView() {}
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(n => n !== this); }
  click() { if (!this.disabled) this.dispatchEvent({type:'click',target:this,preventDefault(){}}); }
}
const all = n => [n, ...n.children.flatMap(all)];
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness(extraCases = []) {
  const cases = [...extraCases, ...seed.cases];
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const nodes = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m => [m[1], new Element('div')]));
  const enhancedPanels = [new Element('section'), new Element('section')];
  const body = new Element('body'); body.append(...Object.values(nodes), ...enhancedPanels);
  const doc = new EventBus(); Object.assign(doc, {readyState:'complete', body, createElement:tag=>new Element(tag), getElementById:id=>nodes[id] || all(body).find(n=>n.id===id), querySelectorAll:selector=>selector === '.enhancement-panel, .readiness' ? enhancedPanels : []});
  const win = new EventBus(); const events = [], payloads = [], calls = [], pending = [];
  Object.assign(win, {document:doc, CustomEvent:class {constructor(type, options) {this.type=type;this.detail=options.detail;}}, location:{hash:''}, crypto:{randomUUID(){throw Error('write key forbidden');}}, Blob:globalThis.Blob,
    URL:{createObjectURL(){throw Error('automatic export forbidden');},revokeObjectURL(){}},
    history:{replaceState(a,b,hash){win.location.hash=hash;},pushState(a,b,hash){win.location.hash=hash;}},
    fetch:async (url,options)=>{ calls.push(url); assert.equal(options.method, undefined); if(url==='/api/cases') return {ok:true,json:async()=>({mode:'PUBLIC_READ_ONLY',cases:cases.map(c=>({id:c.id,question:c.question,recordedRunCount:0}))})}; return new Promise(resolve=>pending.push({url,resolve})); }});
  win.addEventListener('zebra-case-selected', e=>{events.push(e.detail.caseId);payloads.push(e.detail);});
  const concept = require('./concept-demo.js').mount(win);
  const review = require('./review-workspace.js').mount(win);
  const app = mount(win);
  function deliver(index, valid=true) { const p=pending[index]; const item=cases.find(c=>p.url==='/api/cases/'+c.id); p.resolve({ok:valid,status:valid?200:404,json:async()=> valid?{case:item,runs:seed.runs.filter(r=>r.caseId===item.id)}:{error:{message:'not found'}}}); }
  return {win,nodes,events,payloads,calls,pending,deliver,app,concept,review,body,enhancedPanels};
}
test('real multi-listener event dispatch follows validated render; loading, stale and invalid routes fail closed', async()=>{
  const h=harness(); await tick();
  assert.equal(h.events.at(-1), null);
  assert.deepEqual(h.payloads.at(-1).clarificationPrompts, []);
  h.deliver(0); await tick();
  assert.equal(h.events.at(-1), seed.cases[0].id);
  assert.equal(h.payloads.at(-1).clarificationPrompts.length, 2);
  assert.deepEqual(h.review.session.workflow().prompts, h.payloads.at(-1).clarificationPrompts);
  assert.ok(h.payloads.at(-1).clarificationPrompts.every(prompt => h.nodes['clarification-list'].textContent.includes(prompt)));
  h.win.location.hash='#case='+seed.cases[1].id; const first=h.app.loadRoute();
  assert.equal(h.events.at(-1),null);
  h.win.location.hash='#case='+seed.cases[2].id; const second=h.app.loadRoute();
  h.deliver(2); await second;
  assert.equal(h.events.at(-1),seed.cases[2].id);
  const count=h.events.length; h.deliver(1); await first;
  assert.equal(h.events.length,count,'stale response must never rebind modules');
  for(const hash of ['#case=unknown-case','#analysis=private-record','#bad=route']) {
    h.win.location.hash=hash; const task=h.app.loadRoute();
    assert.equal(h.events.at(-1),null);
    assert.deepEqual(h.payloads.at(-1).clarificationPrompts, []);
    if(hash==='#case=unknown-case' && h.pending.length===4) h.deliver(3,false);
    await task; assert.equal(h.events.at(-1),null);
  }
  assert.ok(h.calls.every(url=>url.startsWith('/api/cases')));
});

test('both modules receive direct events; clear disables export, unknown IDs cannot create or rebind drafts', async()=>{
  const h=harness();
  const send=caseId=>h.win.dispatchEvent(new h.win.CustomEvent('zebra-case-selected',{detail:{caseId}}));
  const exportButton=()=>all(h.nodes['review-workspace']).find(n=>n.tagName==='BUTTON' && n.textContent.startsWith('Export'));
  assert.equal(h.review.session.selected(),null);
  assert.equal(exportButton().disabled,true);
  send('not-public');
  assert.equal(h.review.session.selected(),null);
  assert.equal(h.concept.state.caseId,null);
  assert.equal(exportButton().disabled,true);
  await tick(); h.deliver(0); await tick();
  const first=seed.cases[0].id, second=seed.cases[1].id;
  assert.equal(h.review.session.selected(),first);
  assert.equal(h.concept.state.caseId,first);
  const reply=h.win.document.getElementById('maintenance-reply');
  reply.value='Please verify the active Profile before concluding a cause.'; reply.dispatchEvent({type:'input'});
  assert.equal(exportButton().disabled,true,'a draft alone is not a reviewed export');
  const select=h.win.document.getElementById('human-review-sourceSupport');
  select.value='SUPPORTED'; select.dispatchEvent({type:'change',target:select});
  assert.equal(exportButton().disabled,false);
  send(null);
  assert.equal(h.review.session.selected(),null);
  assert.equal(h.concept.state.caseId,null);
  assert.equal(exportButton().disabled,true);
  const fields=all(h.nodes['review-workspace']).find(n=>n.tagName==='FIELDSET');
  assert.equal(fields.disabled,true);
  send('not-public'); assert.equal(h.review.session.selected(),null);
  send(second); assert.equal(exportButton().disabled,true);
  assert.equal(h.review.session.draft().sourceSupport,'NOT_REVIEWED');
  send(first); assert.equal(exportButton().disabled,false);
  assert.equal(h.review.session.draft().sourceSupport,'SUPPORTED');
  assert.ok(h.nodes['review-workspace'].textContent.includes(first));
  send('__proto__');
  assert.equal(h.review.session.selected(),first,'unknown non-null selection is ignored');
  assert.equal(h.concept.state.caseId,first);
  assert.equal(h.review.session.packet().caseId,first);
  assert.equal(h.calls.length,2,'modules must not make API calls');
});

 test('view toggle hides only added panels and retains case drafts and recorded evidence', async()=>{
  const h=harness(); await tick(); h.deliver(0); await tick();
  const reply=h.win.document.getElementById('maintenance-reply'); reply.value='Public case clarification draft'; reply.dispatchEvent({type:'input'});
  const choice=h.win.document.getElementById('human-review-sourceSupport'); choice.value='SUPPORTED'; choice.dispatchEvent({type:'change'});
  const evidence=h.nodes.evidence.textContent;
  assert.equal(h.nodes['review-workspace'].hidden,false);
  h.nodes['view-source'].click();
  for(const n of [h.nodes['review-workspace'],h.nodes['concept-demo'],...h.enhancedPanels]) assert.equal(n.hidden,true);
  assert.equal(h.nodes.evidence.hidden,false); assert.equal(h.nodes.evidence.textContent,evidence);
  assert.equal(h.nodes['view-source'].getAttribute('aria-pressed'),'true');
  h.nodes['view-enhanced'].click();
  for(const n of [h.nodes['review-workspace'],h.nodes['concept-demo'],...h.enhancedPanels]) assert.equal(n.hidden,false);
  assert.equal(h.review.session.draft().sourceSupport,'SUPPORTED');
  assert.equal(h.review.session.packet().caseId,seed.cases[0].id);
});

test('validated prompts become an explicit unsent draft; edits invalidate review and export stays local', async()=>{
  const h=harness(); await tick(); h.deliver(0); await tick();
  const exportButton=()=>all(h.nodes['review-workspace']).find(n=>n.tagName==='BUTTON' && n.textContent.startsWith('Export'));
  const adopt=all(h.nodes['review-workspace']).find(n=>n.tagName==='BUTTON' && n.textContent==='Use existing clarification prompts');
  assert.equal(h.review.session.workflow().replyText,'');
  assert.equal(h.review.session.workflow().policy,'ASSISTED');
  assert.equal(exportButton().disabled,true);
  adopt.click();
  assert.equal(h.review.session.workflow().replyText,h.payloads.at(-1).clarificationPrompts.join('\n\n'));
  assert.equal(exportButton().disabled,true);
  const select=h.win.document.getElementById('human-review-questionRelevance');
  select.value='SUPPORTED'; select.dispatchEvent({type:'change'});
  assert.equal(exportButton().disabled,false);
  const reply=h.win.document.getElementById('maintenance-reply'); reply.value+=' Please confirm observed behavior.'; reply.dispatchEvent({type:'input'});
  assert.equal(exportButton().disabled,true);
  for(const field of require('./review-workspace.js').FIELDS) assert.equal(h.review.session.draft()[field],'NOT_REVIEWED');
  select.value='NEEDS_REVISION'; select.dispatchEvent({type:'change'});
  const policy=h.win.document.getElementById('maintenance-policy'); policy.value='AUTOMATIC'; policy.dispatchEvent({type:'change'});
  let blob, exports=0; h.win.URL.createObjectURL=value=>{blob=value;exports++;return 'blob:local-review';};h.win.setTimeout=fn=>fn();
  assert.equal(exports,0); exportButton().click(); assert.equal(exports,1);
  const packet=JSON.parse(await blob.text());
  assert.equal(packet.schemaVersion,'1.2'); assert.equal(packet.caseId,seed.cases[0].id);
  assert.equal(packet.replyDraft.text,reply.value); assert.equal(packet.replyDraft.revision,packet.replyDraft.reviewedRevision);
  assert.equal(packet.policyPreview.state,'BLOCKED'); assert.equal(packet.publication,'NOT_SENT');
  assert.equal(h.calls.length,2,'drafts, policies and export never call an external or posting endpoint');
});

test('Zebra forum first entry renders domain-specific context and unsent maintainer flow', async()=>{
  const item={id:'ZF-TC52X-MAUI-SERIAL',question:'Retrieve serial from MAUI',sourceUrl:'https://developer.zebra.com/content/retrieve-serial-number-zebra-device-0',sourceObservedAt:null,reportedContext:{deviceModel:'TC52x',androidVersion:null,oemInfoVersion:null,mxVersion:null,sourceProvenance:'User-provided public screenshot; live page unavailable'},missingContext:['androidVersion','oemInfoVersion','mxVersion']};
  const h=harness([item]);await tick();h.deliver(0);await tick();
  assert.equal(h.events.at(-1),item.id);assert.equal(h.review.session.selected(),item.id);
  assert.ok(h.nodes['version-guidance'].textContent.startsWith('Installed OEMinfo:'));
  assert.ok(h.nodes['clarification-list'].textContent.includes('Android 13+'));
  assert.ok(!h.nodes['clarification-list'].textContent.includes('DataWedge'));
  assert.equal(h.payloads.at(-1).clarificationPrompts.length,2);
  h.review.session.adoptPrompts();h.review.session.update('sourceSupport','NEEDS_REVISION');
  const packet=h.review.session.packet();assert.equal(packet.caseId,item.id);assert.equal(packet.publication,'NOT_SENT');assert.equal(packet.modelExecution,'NOT_RUN');
  h.review.session.setReply('Edited conditional draft');assert.equal(h.review.session.draft().sourceSupport,'NOT_REVIEWED');
  assert.equal(h.calls.length,2);
});
test('forum source links are exact-host HTTPS navigation, not lookalike fetch targets',()=>{
 const {safeSourceUrl}=require('./app.js');
 assert.ok(safeSourceUrl('https://developer.zebra.com/content/example'));
 for(const x of ['https://developer.zebra.com.evil.example/','https://developer.zebra.com@evil.example/','http://developer.zebra.com/','javascript:alert(1)'])assert.equal(safeSourceUrl(x),null);
});
