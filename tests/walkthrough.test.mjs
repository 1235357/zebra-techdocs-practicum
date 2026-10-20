import {caseCards} from '../demo/catalog.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {recordedRun,recordedRuns,secondRecordedRun,stage,replayStatus} from '../demo/walkthrough.mjs';
test('recorded run never implies live model/device or benchmark eligibility',()=>{assert.equal(recordedRun.live,false);assert.equal(recordedRun.deviceTested,false);assert.equal(recordedRun.baselineEligible,false);assert.equal(recordedRun.caseID,'DW-SO-67463829');assert.equal(recordedRun.steps.length,6);assert.match(recordedRun.model,/unknown/);});
test('bounded steps reject coercion and out of bounds; returned copies independent',()=>{for(const i of [-1,6,NaN,1.2,'0',null,{},[0]])assert.throws(()=>stage(i));for(let i=0;i<6;i++)assert.ok(stage(i).title);const x=stage(0);x.text='wrong';assert.notEqual(stage(0).text,'wrong');});
test('versioned official links only; no conversation URL/private transcripts',()=>{for(const x of recordedRun.sources){const u=new URL(x.url);assert.equal(u.protocol,'https:');assert.equal(u.hostname,'techdocs.zebra.com');assert.ok(u.pathname.startsWith('/datawedge/8-2/'));assert.equal(u.search,'');}assert.doesNotMatch(JSON.stringify(recordedRun),/chatgpt.com\/|Hammond|Rajarshi|Catherine|transcript/i);});
test('UI uses text rendering and no runtime calls/storage; task precedes review',async()=>{const ui=await readFile(new URL('../demo/walkthrough.mjs',import.meta.url),'utf8');assert.doesNotMatch(ui,/fetch\(|innerHTML|sendBeacon|localStorage|sessionStorage|XMLHttpRequest|WebSocket/);assert.match(ui,/renderText/);const html=await readFile(new URL('../demo/index.html',import.meta.url),'utf8');assert.ok(html.indexOf('id="walkthrough"')<html.indexOf('id="review-decisions"'));assert.match(html,/not a live chatbot/);assert.match(html,/No new model request/);});

test('second scenario preserves version uncertainty and recorded-only distinction',()=>{assert.equal(secondRecordedRun.caseID,'DW-SO-76280041');assert.equal(secondRecordedRun.live,false);assert.equal(secondRecordedRun.baselineEligible,false);assert.match(stage(2,'MC33X').text,/does not identify the installed version/);assert.match(stage(4,'MC33X').text,/unverified—not established as unsupported/);assert.match(stage(5,'MC33X').text,/190/);assert.equal(Object.keys(recordedRuns).length,2);for(const key of ['unknown',[],{},null,'__proto__'])assert.throws(()=>stage(0,key));});

test('case replay status is ID-specific and cannot leak across switches',()=>{
 const yes='Recorded exploratory replay available',no='No recorded exploratory replay in this demo';
 for(const [id,want] of [['DW-SO-67463829',yes],['DW-SO-76280041',yes],['other',no],['__proto__',no],[null,no],[{},no],['DW-SO-67463829',yes]])assert.equal(replayStatus(id),want);
});
test('case badge scopes NOT_RUN to benchmark and status uses selected case',async()=>{
 const html=await readFile(new URL('../demo/index.html',import.meta.url),'utf8');
 assert.match(html,/A\/B\/C benchmark: NOT_RUN/);assert.match(html,/id="case-replay-status"/);
 const app=await readFile(new URL('../demo/app.mjs',import.meta.url),'utf8');assert.match(app,/replayStatus\(c.id\)/);
});

test('all five catalog cases preserve exact two replay mappings through switches',()=>{const ids=new Set(Object.values(recordedRuns).map(r=>r.caseID));assert.equal(caseCards.length,5);for(const c of [...caseCards,...caseCards.toReversed()])assert.equal(replayStatus(c.id),ids.has(c.id)?'Recorded exploratory replay available':'No recorded exploratory replay in this demo');});
