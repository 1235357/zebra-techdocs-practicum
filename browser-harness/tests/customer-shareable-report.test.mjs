import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {customerSummary,renderCustomerHtml} from '../extension/customer-report-summary.mjs';
import {buildEvidenceAnswer,EVIDENCE_ANSWER_PROVENANCE} from '../extension/domain-skills.mjs';

const run=JSON.parse(readFileSync(new URL('../deliverables/Zebra_EMC_Run_Audit.json',import.meta.url),'utf8'));
const one=entry=>({...run,caseLedger:[entry],humanReviews:[],skippedCases:[]});

test('customer report preserves actual archived decisions but does not promote legacy replies',()=>{
  const s=customerSummary(run);
  assert.equal(s.total,9);
  assert.deepEqual(s.doc,{DOCUMENTATION_REVIEW_CANDIDATE:0,NO_CHANGE_CANDIDATE:1,UNRESOLVED:8});
  assert.deepEqual(s.answers,{COMPLETE:0,PARTIAL:5,INSUFFICIENT:4,UNKNOWN:0});
  assert.equal(s.checkedCaseCount,0);
  const html=renderCustomerHtml(run);
  assert.equal((html.match(/<article class="case">/g)||[]).length,9);
  assert.match(html,/Cases with reproducible answer excerpts: 0 of 9/);
  assert.match(html,/https:\/\/developer\.zebra\.com\/thread\/32127/);
  assert.match(html,/No reproducible answer excerpts/);
  assert.doesNotMatch(html,/<script\b|c3dgx0|northwestern\.edu:|apiKey|http:\/\//i);
});

test('only currently reconstructable answer evidence is exported as checked',()=>{
  const original=run.caseLedger.find(c=>c.forum_url==='https://developer.zebra.com/thread/32127');
  assert.ok(original);
  const text=[...buildEvidenceAnswer(original).keys()].join('\n\n');
  assert.ok(text);
  const entry={...original,cautiousAnswer:text,cautiousAnswerProvenance:EVIDENCE_ANSWER_PROVENANCE,title:'<script>alert(1)</script>'};
  const s=customerSummary(one(entry));
  assert.equal(s.checkedCaseCount,1);
  assert.equal(s.rows[0].answer,'PARTIAL');
  const html=renderCustomerHtml(one(entry));
  assert.match(html,/Cases with reproducible answer excerpts: 1 of 1/);
  assert.match(html,/Official TechDocs excerpt/);
  assert.doesNotMatch(html,/<script\b/);
  assert.equal(customerSummary(one({...entry,cautiousAnswer:'unverified free-form text'})).checkedCaseCount,0);
  assert.doesNotMatch(renderCustomerHtml(one({...entry,cautiousAnswer:'unverified free-form text'})),/unverified free-form text/);
  assert.throws(()=>customerSummary(one({...entry,forum_url:'https://developer.zebra.com/thread/32127?token=private'})),/Invalid public case identity/);
});

test('skipped version questions are separate and an empty review does not invent results',()=>{
  const empty={...run,caseLedger:[],humanReviews:[],status:'RUNNING',skippedCases:[{reason:'UPGRADE_TARGET_REPORTED_CURRENT_UNKNOWN',forumUrl:'https://developer.zebra.com/thread/32127',upgradeTargets:[{product:'enterprise browser',version:'1.8'}]}]};
  const s=customerSummary(empty);
  assert.equal(s.total,0);
  assert.equal(s.versionChecks.length,1);
  assert.match(s.decision,/No cases reviewed/);
  const html=renderCustomerHtml(empty);
  assert.match(html,/Confirm the installed version/);
  assert.match(html,/not included in the reviewed-case counts/);
  assert.match(html,/enterprise browser 1\.8/);
});

test('native results entry leads with shareable export and retains audit controls',()=>{
  const html=readFileSync(new URL('../extension/harness.html',import.meta.url),'utf8');
  const ui=readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
  assert.ok(html.indexOf('id="customer-result-summary"')<html.indexOf('id="analytics-charts-wrap"'));
  for(const id of ['customer-result-summary','btn-export-customer-html','customer-export-status','btn-export-md','btn-export-csv','btn-export-xlsx','btn-export-json']){
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
  }
  assert.match(ui,/renderCustomerDecision\(run\);/);
  assert.match(ui,/renderCustomerHtml\(state\.activeRun\)/);
});
