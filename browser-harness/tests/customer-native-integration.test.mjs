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
