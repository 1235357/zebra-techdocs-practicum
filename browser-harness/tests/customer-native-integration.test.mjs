import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {customerSummary,renderCustomerMarkdown} from '../extension/customer-report-summary.mjs';
import {customerSummary as previewSummary} from '../customer-preview/customer-summary.mjs';
const run=JSON.parse(fs.readFileSync(new URL('../deliverables/Zebra_EMC_Run_Audit.json',import.meta.url)));
test('native candidate and preview share archived decision contract',()=>{
 assert.deepEqual(customerSummary(run),previewSummary(run));
 const md=renderCustomerMarkdown(customerSummary(run));
 assert.match(md,/Cases reviewed: 9/);
 assert.match(md,/Partially supported: 5/);
 assert.match(md,/Evidence insufficient: 4/);
 assert.doesNotMatch(md,/northwestern\.edu:|apiKey|http:\/\//i);
});
test('controller has explicit default decision, compact download and existing audit controls',()=>{
 const html=fs.readFileSync(new URL('../extension/harness.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 assert.ok(html.indexOf('id="customer-result-summary"')<html.indexOf('id="analytics-charts-wrap"'));
 for(const id of ['customer-result-summary','btn-export-customer-md','btn-export-md','btn-export-csv','btn-export-xlsx','btn-export-json','markdown-report-preview']) {
   assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 }
 assert.match(js,/renderCustomerDecision\(run\);/);
 assert.match(js,/renderCustomerMarkdown\(customerSummary\(state.activeRun\)\)/);
 assert.doesNotMatch(js,/\.innerHTML\b|setAttribute\(\s*['"]style/);
});

test('stage list is visible before optional diagram and exposes native keyboard controls',()=>{
 const html=fs.readFileSync(new URL('../extension/harness.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../extension/console.css',import.meta.url),'utf8');
 assert.ok(html.indexOf('id="dag-grid"')<html.indexOf('id="details-stage-cards"'));
 assert.match(js,/makeEl\('button', `stage-node/);
 assert.match(js,/setAttribute\('aria-pressed', String\(selected\)\)/);
 assert.match(js,/focusedStage === stName\) card\.focus/);
 assert.match(css,/stage-node:focus-visible/);
 for(const phase of ['intake','review','synthesis']) assert.ok(css.includes('data-phase="'+phase+'"'));
 assert.match(js,/Prior run: \$\{completedLlmCount\}/);
 assert.doesNotMatch(js,/LLM Active \(/);
 assert.match(js,/COMPLETED_PENDING_HUMAN_REVIEW'\s*\? 'warn'/);
});

test('stage selector preserves focus and toggles selection with a deterministic DOM fixture',()=>{
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 const start=js.indexOf('function renderDag(run) {'); const end=js.indexOf('function renderHorizontalBarSvg',start);
 const doc={activeElement:null};
 const el=(tag,cls,text='')=>({tag,cls,text,dataset:{},attrs:{},children:[],handlers:{},
   appendChild(c){this.children.push(c)},setAttribute(k,v){this.attrs[k]=v},
   addEventListener(k,fn){this.handlers[k]=fn},focus(){doc.activeElement=this}});
 const grid=el('div','grid'); grid.contains=x=>grid.children.includes(x);
 const stageOrder=Object.keys(run.stages), state={selectedStage:null,activeRun:run};
 const f=new Function('$','document','STAGE_ORDER','STAGE_TITLES','state','clearChildren','makeEl','renderLegionTopologySvg','renderStageTelemetry',js.slice(start,end)+';return renderDag;')(
   ()=>grid,doc,stageOrder,{},state,e=>{e.children=[]},el,()=>{},()=>{});
 f(run); assert.equal(grid.children.length,9);
 assert.ok(grid.children.every(x=>x.tag==='button'&&x.type==='button'&&x.attrs['aria-pressed']==='false'));
 const target=grid.children.find(x=>x.dataset.stage==='QUALITY_GATE'); target.focus();
 target.handlers.click();
 const current=grid.children.find(x=>x.dataset.stage==='QUALITY_GATE');
 assert.equal(state.selectedStage,'QUALITY_GATE'); assert.equal(current.attrs['aria-pressed'],'true');
 assert.equal(doc.activeElement,current); assert.equal(current.dataset.phase,'review');
 f(run); assert.equal(doc.activeElement.dataset.stage,'QUALITY_GATE');
 doc.activeElement.handlers.click(); assert.equal(state.selectedStage,null);
});

test('evidence filters expose the selected state and citation dialog has a native accessible name',()=>{
 const html=fs.readFileSync(new URL('../extension/harness.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 assert.match(html,/class="filter-tabs" role="group" aria-label="Filter cases"/);
 assert.doesNotMatch(html,/class="filter-tabs" role="tablist"/);
 const filters=html.match(/data-filter="[^"]+" aria-pressed="(?:true|false)" aria-controls="cases-container"/g);
 assert.equal(filters.length,4);
 assert.equal(filters.filter(x=>x.includes('aria-pressed="true"')).length,1);
 assert.match(js,/b\.classList\.toggle\('is-active', selected\)/);
 assert.match(js,/b\.setAttribute\('aria-pressed', String\(selected\)\)/);
 assert.match(html,/id="quote-inspector-modal" class="inspector-modal" aria-labelledby="inspector-title"/);
 assert.match(html,/id="btn-close-inspector" class="btn-primary" autofocus/);
 assert.match(js,/modal\.showModal\(\)/);
});

import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import { createMemoryIndexedDB, createMemoryLocks } from './test-helpers.mjs';

test('reopening a persisted workspace distinguishes local checkpoint from unknown model outcome', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const config = {goal:'Recovery fixture',productScope:['DataWedge'],providerSnapshot:{presetId:'fixture',baseUrl:'https://example.invalid',model:'fixture'},skillCatalogSha256:'fixture',budget:{maxCases:2,maxGateIterations:1,maxModelCalls:2},inputs:{}};
  let store = await openHarnessRunStore(idb);
  const local = await store.createRun(config);
  const remote = await store.createRun(config);
  for (const r of [local,remote]) await store.mutateRun(r.runId, draft => {
    draft.status = 'RUNNING';
    draft.currentStage = 'ANALYST';
    draft.stages.ANALYST.status = 'RUNNING';
  });
  await store.beginLlmCall(remote.runId,{callId:'fixture-call',stageName:'ANALYST',subStage:'fixture',iteration:0,batchIndex:0,model:'fixture',endpoint:'https://example.invalid'});
  store.close();
  store = await openHarnessRunStore(idb);
  try {
    const result = await store.recoverInterruptedRuns({locks});
    assert.equal(result.recovered.length,2);
    const a = await store.getRun(local.runId);
    const b = await store.getRun(remote.runId);
    assert.equal(a.status,'PAUSED');
    assert.equal(a.pauseReason,'RECOVERED_AFTER_RELOAD');
    assert.equal(b.status,'INTERRUPTED_NEEDS_DECISION');
    assert.equal(b.stages.ANALYST.status,'OUTCOME_UNKNOWN');
    assert.equal(b.llmLedger[0].status,'OUTCOME_UNKNOWN');
    assert.equal(b.budget.modelCallsUsed,1);
    assert.equal((await store.recoverInterruptedRuns({locks})).recovered.length,0);
  } finally {store.close();}
});

test('customer decision UI renders distinct documentation and support metric groups with readable labels',()=>{
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 const start=js.indexOf('function renderCustomerDecision(run) {'),end=js.indexOf('function renderPatternsAndExports',start);
 const el=(tag,cls,text='')=>({tag,cls,text,dataset:{},children:[],appendChild(c){this.children.push(c)},addEventListener(){}});
 const summary=el('div','summary'),button={disabled:true};
 const f=new Function('$','clearChildren','makeEl','customerSummary',js.slice(start,end)+';return renderCustomerDecision;')(
   id=>id==='customer-result-summary'?summary:button,e=>{e.children=[]},el,customerSummary);
 f(run);
 assert.equal(button.disabled,false);
 const grid=summary.children.find(c=>c.cls==='customer-outcome-grid');
 assert.deepEqual(grid.children.map(c=>c.dataset.outcome),['documentation','support']);
 const rows=grid.children.map(c=>c.children[1].children.map(r=>r.children.map(v=>v.text)));
 assert.deepEqual(rows[0],[['Review candidates','0'],['Provisionally retain','1'],['Need more evidence','8']]);
 assert.deepEqual(rows[1],[['Complete according to run','0'],['Partially supported','5'],['Insufficient evidence','4'],['Unknown','0']]);
 assert.equal(grid.children[0].children[1].children[2].cls,'needs-review');
 assert.ok(summary.children.some(c=>c.text==='No recurring pattern established in this run.'));
 f(null);assert.equal(button.disabled,true);assert.equal(summary.children.length,1);
});

test('launch readiness requires a current listed model and consent; stale probes do not reenable it',()=>{
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 const start=js.indexOf('function syncLaunchAvailability()'),end=js.indexOf('function clearChildren',start);
 const button={disabled:false},consent={checked:false},status={textContent:''},pill={};
 const state={modelListed:false,modelProbeEpoch:0,launchPending:false,activeRun:null};
 const f=new Function('$','state','setStatusPill',js.slice(start,end)+';return {syncLaunchAvailability,invalidateProviderProbe,acceptProviderProbe};')(
   id=>({'input-public-consent':consent,'btn-launch-run':button,'launch-readiness':status,'provider-pill':pill}[id]),state,()=>{});
 f.syncLaunchAvailability();assert.equal(button.disabled,true);
 consent.checked=true;f.syncLaunchAvailability();assert.equal(button.disabled,true);
 const epoch=f.invalidateProviderProbe();f.acceptProviderProbe(epoch,{state:'EXPECTED_MODEL_LISTED'});
 assert.equal(button.disabled,false);assert.match(status.textContent,/inference has not yet been tested/);
 const next=f.invalidateProviderProbe();assert.equal(button.disabled,true);
 assert.equal(f.acceptProviderProbe(epoch,{state:'EXPECTED_MODEL_LISTED'}),false);
 assert.equal(button.disabled,true);f.acceptProviderProbe(next,{state:'EXPECTED_MODEL_NOT_LISTED'});assert.equal(button.disabled,true);
 f.acceptProviderProbe(next,{state:'EXPECTED_MODEL_LISTED'});consent.checked=false;f.syncLaunchAvailability();assert.equal(button.disabled,true);
 consent.checked=true;state.launchPending=true;f.syncLaunchAvailability();assert.equal(button.disabled,true);
 assert.match(js,/launchEpoch !== state.modelProbeEpoch/);
});

test('pattern card shows public question and accepted official links together',()=>{
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 const start=js.indexOf('function renderCustomerDecision(run) {'),end=js.indexOf('function renderPatternsAndExports',start);
 const el=(tag,cls,text='')=>({tag,cls,text,dataset:{},children:[],handlers:{},appendChild(c){this.children.push(c)},addEventListener(k,fn){this.handlers[k]=fn}});
 const summary=el('div','summary'),button={disabled:true};
 const a={...run.caseLedger[0],finalDisposition:'DOCUMENTATION_REVIEW_CANDIDATE',primaryTheme:'CONTRACT_TERMINOLOGY_CONSISTENCY'};
 const b={...run.caseLedger[1],finalDisposition:'DOCUMENTATION_REVIEW_CANDIDATE',primaryTheme:'CONTRACT_TERMINOLOGY_CONSISTENCY',verifiedClaims:[]};
 const fixture={caseLedger:[a,b],humanReviews:[],status:'COMPLETED_PENDING_HUMAN_REVIEW'};
 const expected=customerSummary(fixture);
 const f=new Function('$','clearChildren','makeEl','customerSummary',js.slice(start,end)+';return renderCustomerDecision;')(id=>id==='customer-result-summary'?summary:button,e=>{e.children=[]},el,customerSummary);
 f(fixture);
 const flat=n=>[n,...n.children.flatMap(flat)];
 const card=summary.children.find(c=>c.tag==='details');
 assert.ok(card); assert.equal(card.children[0].tag,'summary');
 const links=flat(card).filter(n=>n.tag==='a');
 for(const row of expected.patternDetails[0].supporting){
   assert.ok(links.some(l=>l.href===row.forumUrl&&l.text===row.title));
   for(const u of row.officialLinks) assert.ok(links.some(l=>l.href===u));
 }
 assert.ok(links.every(a=>a.rel==='noopener noreferrer'));
 assert.equal(flat(card).filter(n=>n.tag==='button'&&n.text==='Review evidence and draft').length,expected.patternDetails[0].supporting.length);
 assert.ok(flat(card).some(n=>n.text==='No accepted official citation recorded.'));
 const md=renderCustomerMarkdown(expected); assert.match(md,/No accepted official citation recorded/);
});

test('customer evidence navigation selects exact current-run case page and rejects stale runs',()=>{
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 const start=js.indexOf('function revealCustomerCase('),end=js.indexOf('function renderCustomerDecision(',start);
 const state={activeRun:{runId:'active',caseLedger:[{id:'a'},{id:'b'},{id:'c'}]},caseFilter:'UNRESOLVED',casePage:0};
 let focused=false,scrolled=false,rendered=0;
 const card={dataset:{caseId:'c'},focus(){focused=true},scrollIntoView(){scrolled=true}};
 const filter={dataset:{filter:'ALL'},classList:{toggle(){}},setAttribute(k,v){this[k]=v}};
 const doc={querySelectorAll:()=>[filter]};
 const f=new Function('state','PAGE_SIZE','document','renderCaseCards','$',js.slice(start,end)+';return revealCustomerCase;')(state,2,doc,()=>rendered++,()=>({querySelectorAll:()=>[card]}));
 assert.equal(f('previous','c'),false);assert.equal(rendered,0);assert.equal(state.caseFilter,'UNRESOLVED');
 assert.equal(f('active','missing'),false);assert.equal(rendered,0);
 assert.equal(f('active','c'),true);assert.equal(state.casePage,1);assert.equal(state.caseFilter,'ALL');
 assert.equal(filter['aria-pressed'],'true');assert.equal(rendered,1);assert.equal(focused,true);assert.equal(scrolled,true);
});

test('native progress distinguishes completed, skipped, failed and unknown work',()=>{
 const html=fs.readFileSync(new URL('../extension/harness.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 assert.match(html,/<label for="run-stage-progress">Research stages finished<\/label>/);
 assert.match(html,/<progress id="run-stage-progress"[^>]*aria-describedby="run-progress-status"/);
 assert.match(html,/id="run-progress-status" role="status" aria-atomic="true"/);
 assert.doesNotMatch(html,/Zero external database or server maintenance required/);
 const start=js.indexOf('function renderRunProgress('),end=js.indexOf('async function applyRunToUi(',start);
 let updates=0;let current='';const status={get textContent(){return current},set textContent(v){current=v;updates++}};
 const progress={}; const f=new Function('$','STAGE_ORDER','STAGE_TITLES',js.slice(start,end)+';return renderRunProgress;')(id=>id==='run-stage-progress'?progress:status,['A','B','C'],{B:'Collector'});
 const r={status:'RUNNING',currentStage:'B',stages:{A:{status:'COMPLETED'},B:{status:'RUNNING'},C:{status:'SKIPPED'}}};
 f(r);assert.equal(progress.max,3);assert.equal(progress.value,2);assert.match(current,/1 completed, 1 skipped, out of 3/);assert.match(current,/Collector/);
 f(r);assert.equal(updates,1);
 f({...r,status:'INTERRUPTED_NEEDS_DECISION'});assert.match(current,/review before retrying/);
 f({...r,status:'COMPLETED_PENDING_HUMAN_REVIEW'});assert.match(current,/human review pending/);assert.match(current,/not evidence approval/);
 f(null);assert.equal(progress.value,0);assert.equal(current,'No run selected.');
});

test('first-use report preview is separate from the launch and from current-run findings',()=>{
 const html=fs.readFileSync(new URL('../extension/harness.html',import.meta.url),'utf8');
 const example=html.match(/<details id="first-use-example"[\s\S]*?<\/details>/)?.[0];
 assert.ok(example); assert.ok(html.indexOf(example)<html.indexOf('id="btn-launch-run"'));
 assert.match(example,/no model needed/);assert.match(example,/not a new run/);
 assert.match(example,/0 complete, 5 partial, 4 insufficient/);
 assert.match(example,/separate from that replay/);
 assert.equal((example.match(/data-example=/g)||[]).length,2);
 const links=[...example.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(links.length,2);assert.ok(links.every(x=>new URL(x).hostname==='techdocs.zebra.com'));
 assert.doesNotMatch(example,/<button|<input|<script|api.?key|campus/i);
 assert.equal((example.match(/rel="noopener noreferrer"/g)||[]).length,2);
});

test('four plain-language workflow links lead to unique local sections without a model',()=>{
 const h=fs.readFileSync(new URL('../extension/harness.html',import.meta.url),'utf8');
 const nav=h.match(/<nav class="task-flow"[^>]*>([\s\S]*?)<\/nav>/)[1];
 const links=[...nav.matchAll(/href="#([^"]+)"/g)].map(x=>x[1]);
 assert.deepEqual(links,['heading-mission','heading-provider','heading-pipeline','heading-patterns-export']);
 for(const id of links)assert.equal((h.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(h,/<title>TechDocs Research Console · source preview<\/title>/);
 assert.match(h,/id="btn-launch-run"[^>]*disabled>Start research/);
});

test('archived zero-pattern run still exposes all nine public cases with true disposition and exact navigation',()=>{
 const js=fs.readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
 const start=js.indexOf('function renderCustomerDecision(run) {'),end=js.indexOf('function renderPatternsAndExports',start);
 const el=(tag,cls,text='')=>({tag,cls,text,dataset:{},children:[],handlers:{},appendChild(c){this.children.push(c)},addEventListener(k,fn){this.handlers[k]=fn}});
 const summary=el('div','summary'),button={disabled:true},calls=[];
 const f=new Function('$','clearChildren','makeEl','customerSummary','revealCustomerCase',js.slice(start,end)+';return renderCustomerDecision;')(
 id=>id==='customer-result-summary'?summary:button,e=>{e.children=[]},el,customerSummary,(runId,caseId)=>{calls.push([runId,caseId]);return true;});
 f(run);
 const groups=summary.children.filter(c=>c.cls==='customer-case-group');
 assert.equal(groups.length,2);
 assert.deepEqual(groups.map(g=>g.children[0].text),['Resolve missing evidence · 8','Consider keeping current guidance · 1']);
 const rows=groups.flatMap(g=>g.children[1].children);
 assert.equal(rows.length,9);
 for(const row of rows) {
   assert.ok(row.children[0].href.startsWith('https://developer.zebra.com/'));
   assert.equal(row.children[0].rel,'noopener noreferrer');
   assert.equal(row.children[2].text,'Open case evidence');
   row.children[2].handlers.click();
 }
 assert.deepEqual(new Set(calls.map(x=>x[1])),new Set(run.caseLedger.map(x=>x.id)));
 assert.ok(calls.every(x=>x[0]===run.runId)); assert.equal(button.disabled,false);
});
