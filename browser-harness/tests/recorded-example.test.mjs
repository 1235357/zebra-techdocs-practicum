import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeRecordedExample} from '../extension/recorded-example.mjs';
import {buildEvidenceAnswer,readEvidenceAnswer} from '../extension/domain-skills.mjs';
import {customerSummary,renderCustomerHtml} from '../extension/customer-report-summary.mjs';
const archive=JSON.parse(readFileSync(new URL('../deliverables/Zebra_EMC_Run_Audit.json',import.meta.url),'utf8'));

test('recorded example reproduces the current gate output from the actual public archive',()=>{
  const run=makeRecordedExample();
  const row=run.caseLedger[0];
  const original=archive.caseLedger.find(c=>c.forum_url===row.forum_url);
  assert.ok(original);
  assert.equal(original.id,row.id);
  assert.equal(row.answerability,original.answerability);
  assert.equal(row.finalDisposition,original.finalDisposition);
  assert.deepEqual([...buildEvidenceAnswer(row)],[...buildEvidenceAnswer(original)]);
  assert.equal(readEvidenceAnswer(row),[...buildEvidenceAnswer(original).keys()].join('\n\n'));
  assert.equal(customerSummary(run).checkedCaseCount,1);
  assert.equal(customerSummary(run).answers.PARTIAL,1);
  assert.equal(customerSummary(run).doc.NO_CHANGE_CANDIDATE,1);
  assert.equal(run.providerSnapshot,undefined);
  assert.equal(row.question,undefined);
  const html=renderCustomerHtml(run,{recordedExample:true});
  assert.match(html,/Recorded example/);
  assert.match(html,/No new model call, device test, or live document check/);
  assert.equal((html.match(/Official TechDocs excerpt/g)||[]).length,3);
  assert.doesNotMatch(html,/<script\b|northwestern\.edu|apiKey|NUMERIC_IDENTIFIER_REDACTED/i);
  assert.doesNotMatch(renderCustomerHtml(run),/Recorded public case replay/);
});

test('example preview is initialized before provider/storage work and never replaces the real run',()=>{
  const ui=readFileSync(new URL('../extension/console-ui.mjs',import.meta.url),'utf8');
  const html=readFileSync(new URL('../extension/harness.html',import.meta.url),'utf8');
  assert.ok(html.indexOf('id="recorded-example"')<html.indexOf('id="heading-provider"'));
  const fn=ui.slice(ui.indexOf('function wireRecordedExample()'),ui.indexOf('async function initConsole()'));
  assert.match(fn,/renderCustomerHtml\(example, \{recordedExample:true\}\)/);
  assert.doesNotMatch(fn,/state\.activeRun|requestOriginsFromGesture|\bfetch\(|\bindexedDB\b|orchestrator\./);
  const init=ui.slice(ui.indexOf('async function initConsole()'));
  assert.ok(init.indexOf('wireRecordedExample();')<init.indexOf('await loadProviderConfig()'));
});
