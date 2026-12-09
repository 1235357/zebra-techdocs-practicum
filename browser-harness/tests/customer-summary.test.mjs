import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {customerSummary,renderCustomerMarkdown} from '../customer-preview/customer-summary.mjs';
const archived=JSON.parse(fs.readFileSync(new URL('../deliverables/Zebra_EMC_Run_Audit.json',import.meta.url)));
test('archived real ledger preserves exact separate populations and does not leak endpoint',()=>{
 const x=customerSummary(archived);
 assert.equal(x.total,9);assert.deepEqual(x.doc,{DOCUMENTATION_REVIEW_CANDIDATE:0,NO_CHANGE_CANDIDATE:1,UNRESOLVED:8});
 assert.deepEqual(x.answers,{COMPLETE:0,PARTIAL:5,INSUFFICIENT:4,UNKNOWN:0});
 assert.equal(x.patterns,0);assert.equal(x.verifiedDrafts,0);
 const md=renderCustomerMarkdown(x);assert.match(md,/not proof that a generated answer is complete/);
 assert.doesNotMatch(md,/c3dgx0|northwestern\.edu:|apiKey|http:\/\//i);
});
test('no cases, incomplete and unknown state do not claim results',()=>{
 const x=customerSummary({caseLedger:[],humanReviews:[],status:'RUNNING'});
 assert.equal(x.total,0);assert.match(x.decision,/No cases reviewed/);assert.equal(x.verifiedDrafts,null);
 const c={...archived.caseLedger[0],answerability:'UNSUPPORTED_ENUM'};
 const y=customerSummary({caseLedger:[c],humanReviews:[],status:'RUNNING'});
 assert.equal(y.answers.UNKNOWN,1); assert.match(y.decision,/Wait for the run/);
});
test('duplicates count once even across answerability values',()=>{
 const c=archived.caseLedger[0]; const x=customerSummary({caseLedger:[c,{...c,id:'duplicate',answerability:'COMPLETE'}],humanReviews:[],status:'COMPLETED_PENDING_HUMAN_REVIEW'});
 assert.equal(x.total,1);assert.equal(x.answers.COMPLETE,0);
});
test('private URLs are rejected and nonofficial citations omitted',()=>{
 const c={...archived.caseLedger[0],forum_url:'https://private.example/secret'};
 assert.throws(()=>customerSummary({caseLedger:[c],humanReviews:[]}),/Invalid public case/);
 const d={...archived.caseLedger[0],verifiedClaims:[{citations:[{valid:true,url:'https://private.example/secret'}]}]};
 const x=customerSummary({caseLedger:[d],humanReviews:[]});assert.equal(x.rows[0].officialLinks.length,0);
});

test('URLs with arbitrary query fields never appear in the compact export',()=>{
 const c={...archived.caseLedger[0],forum_url:'https://developer.zebra.com/thread/123?token=private'};
 assert.throws(()=>customerSummary({caseLedger:[c],humanReviews:[]}),/Invalid public case/);
 const d={...archived.caseLedger[0],verifiedClaims:[{citations:[{valid:true,url:'https://techdocs.zebra.com/datawedge/15-0/guide/?token=private'}]}]};
 assert.equal(customerSummary({caseLedger:[d],humanReviews:[]}).rows[0].officialLinks.length,0);
});

test('standalone HTML gives action before cases; preserves classifications and source links',async()=>{
 const {renderCustomerHtml}=await import('../customer-preview/customer-summary.mjs');
 const html=renderCustomerHtml(archived);
 assert.ok(html.indexOf('What should we do?')<html.indexOf('Review each case'));
 assert.equal((html.match(/<article class="case">/g)||[]).length,9);
 assert.match(html,/Retain is not proof of a complete answer/);
 assert.match(html,/Official evidence \(3\)/);
 assert.match(html,/https:\/\/developer\.zebra\.com\/thread\/32127/);
 assert.doesNotMatch(html,/northwestern\.edu:|apiKey|<script\b|http:\/\//i);
});
test('HTML escapes display identity and marks incomplete and empty runs',async()=>{
 const {renderCustomerHtml}=await import('../customer-preview/customer-summary.mjs');
 const c={...archived.caseLedger[0],id:'<script>test</script>'};
 const html=renderCustomerHtml({caseLedger:[c],humanReviews:[],status:'RUNNING'});
 assert.doesNotMatch(html,/<script\b/);assert.match(html,/Unrecognized identifier/);assert.doesNotMatch(html,/test&lt;/);
 assert.match(html,/Wait for the run/);
 assert.match(renderCustomerHtml({caseLedger:[],humanReviews:[],status:'RUNNING'}),/No cases reviewed/);
});

test('customer reports identify questions by public title and keep unsafe title text out of exports',async()=>{
 const {renderCustomerHtml}=await import('../customer-preview/customer-summary.mjs');
 const md=renderCustomerMarkdown(customerSummary(archived));
 assert.match(md,/Debugging Enterprise Browser 1.4 on TC8000 with Chrome/);
 assert.match(renderCustomerHtml(archived),/Debugging Enterprise Browser 1.4 on TC8000 with Chrome/);
 const c={...archived.caseLedger[0],title:'Visit http://private.example/secret?token=123'};
 const run={caseLedger:[c],humanReviews:[],status:'RUNNING'};
 assert.doesNotMatch(renderCustomerMarkdown(customerSummary(run)),/private\.example|token=123/);
 assert.doesNotMatch(renderCustomerHtml(run),/private\.example|token=123/);
});

test('plain report links pattern supporting questions and keeps isolated cases from being called patterns',async()=>{
 const {renderCustomerHtml}=await import('../customer-preview/customer-summary.mjs');
 const actual=customerSummary(archived);
 assert.equal(actual.patternDetails.length,0);
 assert.equal(actual.retained.length,1);
 assert.match(renderCustomerMarkdown(actual),/No candidate pattern is established/);
 const first={...archived.caseLedger[0],finalDisposition:'DOCUMENTATION_REVIEW_CANDIDATE',primaryTheme:'CONTRACT_TERMINOLOGY_CONSISTENCY'};
 const second={...archived.caseLedger[1],finalDisposition:'DOCUMENTATION_REVIEW_CANDIDATE',primaryTheme:'CONTRACT_TERMINOLOGY_CONSISTENCY'};
 const fixture=cases=>({caseLedger:cases,humanReviews:[],status:'COMPLETED_PENDING_HUMAN_REVIEW'});
 const isolated=customerSummary(fixture([first]));
 assert.equal(isolated.patterns,0);
 assert.match(isolated.patternDetails[0].scope,/not a recurring pattern/);
 const paired=customerSummary(fixture([first,second]));
 assert.equal(paired.patterns,1);
 assert.equal(paired.confirmedPatterns,0);
 assert.equal(paired.patternDetails[0].supporting.length,2);
 assert.match(renderCustomerMarkdown(paired),/Consistent API and parameter wording/);
 assert.match(renderCustomerHtml(fixture([first,second])),/Patterns and counterexamples/);
});
