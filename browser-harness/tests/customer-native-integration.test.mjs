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
