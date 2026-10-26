'use strict';
// Synthetic unit records and DOM doubles only: not actual model or browser evidence.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createResearchView, createRequester, parseRoute, researchMetrics } = require('./app.js');
class Element {
  constructor(tag) { this.tagName=tag; this.children=[]; this.attrs={}; this.listeners={}; this._text=''; this.hidden=false; this.disabled=false; }
  set textContent(v) { this._text=String(v); this.children=[]; }
  get textContent() { return this._text+this.children.map(n=>n.textContent).join(''); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this._text=''; this.children=nodes; }
  setAttribute(k,v) { this.attrs[k]=v; }
  addEventListener(k,f) { this.listeners[k]=f; }
  focus() { this.focused=true; }
  select() { this.selected=true; }
}
const all = node => [node,...node.children.flatMap(all)];
const deferred = () => { let resolve,reject; const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject}; };
function fixture(id='SYNTHETIC') {
  const conditions=['D1','D2'].map((id,i)=>({id,label:id,sourcePolicy:i?'FIXED_DOCS_ONLY':'DOCS_DISCOVERY_OBSERVATIONAL',externalRetrievalAllowed:!i,preparationStatus:i?'DOCUMENTS_PENDING':'PREPARED',documents:[],modelInputText:'EXACT synthetic question-only '+id+'\n  preserved spaces\n',modelInputSha256:'a'.repeat(64),documentPacketSha256:'b'.repeat(64)}));
  return {id,title:'Synthetic research only',question:'<script>alert("not executable")</script>',questionSha256:'c'.repeat(64),reportedContext:{deviceModels:'unverified',androidVersion:null},missingContext:['androidVersion'],requirements:Array.from({length:7},(_,i)=>({id:'S'+(i+1),text:'Synthetic requirement '+(i+1)})),conditions,runs:conditions.map(c=>({id:'R'+c.id,conditionId:c.id,executionStatus:'NOT_RUN',isolationStatus:'NOT_AUDITED',reviewStatus:'NOT_REVIEWED',hardwareStatus:'NOT_RUN',exclusionReasons:[],claims:[],requirementResults:[],output:null})),recommendations:[{status:'PROPOSED',kind:'MISSING_EVIDENCE',text:'Capture evidence before evaluating.'}],heldoutReply:'SYNTHETIC HELDOUT MUST NEVER COPY',privateTranscript:'SYNTHETIC PRIVATE MUST NEVER COPY'};
}
function harness(request, clipboard) {
  const ids=['research-workbench','research-content','research-catalog','research-status','research-retry'];
  const nodes=Object.fromEntries(ids.map(id=>[id,new Element('div')]));
  const win={document:{getElementById:id=>nodes[id]||Object.values(nodes).flatMap(all).find(n=>n.id===id),createElement:tag=>new Element(tag)},navigator:{clipboard},history:{replaceState(a,b,hash){win.hash=hash;}}};
  const view=createResearchView(win,request);return{win,nodes,view,find:predicate=>Object.values(nodes).flatMap(all).find(predicate)};
}
function requester(item) { return async path=>path==='/api/research/cases'?{schemaVersion:1,mode:'PUBLIC_READ_ONLY',cases:[{id:item.id,title:item.title}]}:item; }
test('research paths are exact GET-only; old routes remain valid', async()=>{
  const calls=[];const request=createRequester(async(p,o)=>{calls.push([p,o]);return{ok:true,json:async()=>({})};});
  await request('/api/research/cases');await request('/api/research/cases/ABC_1');
  for (const path of ['/api/research','/api/research/cases/','/api/research/cases/a/b','/api/research/cases/%2e%2e','/api/research/cases?q=x','https://evil.test/api/research/cases']) await assert.rejects(request(path),/supported/);
  for(const options of [{method:'POST'},{method:'DELETE'},{body:'private'}]) await assert.rejects(request('/api/research/cases',options),/GET-only/);
  assert.equal(calls.length,2);assert.equal(calls[0][1].redirect,'error');
  assert.deepEqual(parseRoute('#research=ABC_1'),{type:'research',id:'ABC_1'});
});
test('no-run renders seven unevaluated requirements and literal hostile text, D2 copy disabled', async()=>{
  const item=fixture(), h=harness(requester(item)); await h.view.load();
  assert.equal(h.find(n=>n.tagName==='ol').children.length,7);
  assert.equal((h.nodes['research-content'].textContent.match(/Not evaluated/g)||[]).length,8);
  assert.ok(h.nodes['research-content'].textContent.includes(item.question));
  assert.equal(h.find(n=>n.tagName==='script'),undefined);
  assert.match(h.nodes['research-content'].textContent,/No model answer/);
  assert.match(h.nodes['research-content'].textContent,/Research plan, not an observed documentation defect/);
  const select=h.find(n=>n.tagName==='select');select.value='D2';select.listeners.change();
  assert.equal(h.find(n=>n.tagName==='button'&&n.textContent.startsWith('Copy')).disabled,true);
  assert.match(h.nodes['research-content'].textContent,/Documents pending/);
});
test('copy uses only exact condition input; success waits for clipboard promise',async()=>{
  const item=fixture(), pending=deferred(), copied=[];
  const h=harness(requester(item),{writeText:text=>{copied.push(text);return pending.promise;}});await h.view.load(item.id);
  const button=h.find(n=>n.tagName==='button'&&n.textContent.startsWith('Copy'));const task=button.listeners.click();
  assert.deepEqual(copied,[item.conditions[0].modelInputText]);assert.doesNotMatch(copied[0],/HELDOUT|PRIVATE/);
  assert.doesNotMatch(h.nodes['research-content'].textContent,/input copied/);assert.equal(button.disabled,true);
  pending.resolve();await task;assert.match(h.nodes['research-content'].textContent,/input copied/);
});
test('copy failure provides selectable exact fallback without success',async()=>{
  const item=fixture();const h=harness(requester(item),{writeText:async()=>{throw Error('denied');}});await h.view.load();
  await h.find(n=>n.tagName==='button'&&n.textContent.startsWith('Copy')).listeners.click();
  const fallback=h.find(n=>n.tagName==='textarea');assert.equal(fallback.value,item.conditions[0].modelInputText);assert.equal(fallback.readOnly,true);assert.equal(fallback.selected,true);
  assert.match(h.nodes['research-content'].textContent,/no successful copy is claimed/);
});
test('condition change discards stale clipboard success',async()=>{
  const item=fixture(), pending=deferred();const h=harness(requester(item),{writeText:()=>pending.promise});await h.view.load();
  const task=h.find(n=>n.tagName==='button'&&n.textContent.startsWith('Copy')).listeners.click();
  const select=h.find(n=>n.tagName==='select');select.value='D2';select.listeners.change();pending.resolve();await task;
  assert.doesNotMatch(h.nodes['research-content'].textContent,/input copied/);assert.match(h.nodes['research-content'].textContent,/Documents pending/);
});
test('stale detail and errors cannot overwrite newest case; cancel clears pending authority',async()=>{
  const a=fixture('A'),b=fixture('B'),slow=deferred();
  const h=harness(async path=>path==='/api/research/cases'?{schemaVersion:1,mode:'PUBLIC_READ_ONLY',cases:[a,b]}:path.endsWith('/A')?slow.promise:b);
  const first=h.view.load('A');await Promise.resolve();await h.view.load('B');slow.resolve(a);await first;assert.equal(h.view.getItem().id,'B');
  const late=deferred();const h2=harness(async()=>late.promise);const task=h2.view.load();h2.view.cancel();late.reject(Error('old failure'));await task;assert.doesNotMatch(h2.nodes['research-status'].textContent,/old failure/);
});
test('empty and unavailable states do not fabricate case, run, score or answer',async()=>{
  const empty=harness(async()=>({schemaVersion:1,mode:'PUBLIC_READ_ONLY',cases:[]}));await empty.view.load();assert.match(empty.nodes['research-status'].textContent,/No approved research cases/);assert.equal(empty.view.getItem(),null);
  const bad=harness(async()=>{throw Error('RESEARCH_UNAVAILABLE');});await bad.view.load();assert.match(bad.nodes['research-status'].textContent,/No outcome is inferred/);assert.equal(bad.nodes['research-retry'].hidden,false);assert.equal(bad.nodes['research-content'].children.length,0);
});
test('synthetic completed partial redacted output shows identities and rejects malicious source link',async()=>{
  const item=fixture(),run=item.runs[0];Object.assign(run,{executionStatus:'COMPLETED',isolationStatus:'OBSERVATIONAL',observedAt:'synthetic',providerDisplay:'synthetic',modelDisplay:'synthetic',exactModelVersion:null,output:{representation:'REDACTED',completeness:'PARTIAL',publishedText:'<img src=x onerror=alert(1)>',publishedTextSha256:'d'.repeat(64),originalOutputSha256:'e'.repeat(64),redactionNote:'Synthetic redaction'},claims:[{id:'C1',text:'Synthetic claim',severity:'CRITICAL',documentIds:['DOC'],review:{assessments:[{reviewerId:'reviewer',verdict:'INSUFFICIENT_EVIDENCE',reason:'synthetic missing support'}],adjudication:null}}]});item.conditions[0].documents=[{id:'DOC',url:'https://techdocs.zebra.com@evil.test/x',contentText:'<script>malicious literal</script>',contentSha256:'f'.repeat(64),documentVersion:'synthetic'}];
  const h=harness(requester(item));await h.view.load();assert.match(h.nodes['research-content'].textContent,/REDACTED · PARTIAL/);assert.match(h.nodes['research-content'].textContent,/observer-recorded, not publicly recomputed/);assert.equal(h.find(n=>n.href&&n.href.includes('evil.test')),undefined);assert.equal(h.find(n=>n.tagName==='img'),undefined);
  assert.equal(researchMetrics(item,item.conditions[0]).eligible,0);assert.match(h.nodes['research-content'].textContent,/1 unresolved or pending claims/);
});

test('critical contradiction stays prominently visible without requirement results during partial review',async()=>{
  const item=fixture(), run=item.runs[0];
  Object.assign(run,{executionStatus:'COMPLETED',reviewStatus:'IN_REVIEW',isolationStatus:'OBSERVATIONAL',observedAt:'synthetic',requirementResults:[],claims:[{id:'CRITICAL-OMITTED',text:'Synthetic unsafe assumption',severity:'CRITICAL',documentIds:[],review:{assessments:[{reviewerId:'R1',verdict:'CONTRADICTED',reason:'Synthetic contradicting evidence'}],adjudication:null}}]});
  const h=harness(requester(item));await h.view.load();
  const warning=h.find(n=>n.attrs['aria-label']==='Critical claim warnings');
  assert.ok(warning);assert.equal(warning.hidden,false);assert.match(warning.className,/error/);
  assert.match(warning.textContent,/CRITICAL-OMITTED/);assert.match(warning.textContent,/CONTRADICTED/);
  assert.match(warning.textContent,/Review unresolved or incomplete/);
  assert.ok(h.find(n=>n.tagName==='button'&&n.textContent==='Inspect claims and source support'));
  assert.equal((h.nodes['research-content'].textContent.match(/Not evaluated/g)||[]).length,7);
});

test('supplied source links are inspectable before claim scoring',async()=>{
  const item=fixture();item.conditions[0].documents=[{id:'DOC',url:'https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/',documentVersion:'Synthetic version label',contentText:'Synthetic excerpt',contentSha256:'f'.repeat(64)}];
  const h=harness(requester(item));await h.view.load();
  const link=h.find(n=>n.tagName==='a'&&n.textContent==='Open official source · DOC');
  assert.ok(link);assert.equal(link.href,item.conditions[0].documents[0].url);assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');
  assert.ok(h.find(n=>n.tagName==='button'&&n.textContent.startsWith('Claims unavailable')).disabled);
});
test('unscored source cards never link unsafe or nonofficial URLs',async()=>{
  for(const url of ['javascript:alert(1)','https://techdocs.zebra.com@evil.test/x','https://evil.test/x','http://techdocs.zebra.com/x']){
    const item=fixture();item.conditions[0].documents=[{id:'DOC',url,documentVersion:'Synthetic',contentText:'<script>literal</script>',contentSha256:'f'.repeat(64)}];
    const h=harness(requester(item));await h.view.load();assert.equal(h.find(n=>n.tagName==='a'&&n.textContent==='Open official source · DOC'),undefined);assert.equal(h.find(n=>n.tagName==='script'),undefined);
  }
});
