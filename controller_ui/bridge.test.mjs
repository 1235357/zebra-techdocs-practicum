import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {convertFirstTurn, createFirstTurnAdapter} from './bridge.mjs';
const root=process.env.ZEBRA_MODULE04_ROOT;
assert.ok(root,'Set ZEBRA_MODULE04_ROOT to independently reviewed module04 source');
const py=`import json\nfrom pathlib import Path\nfrom rag import FixtureAdapter, ModelResponse, RagEngine, RunContext, load_corpus\np=Path('rag/fixtures')\npins=json.loads((p/'pins.json').read_text())\ncases=(p/'cases.json').read_bytes()\nc=RunContext.from_case_set(cases,expected_sha256=pins['case_set_sha256'],case_id='fixture-demo-01',allow_fixtures=True)\ne=RagEngine(load_corpus(json.loads((p/'corpus.json').read_text()),expected_sha256=pins['corpus_sha256'],allow_fixtures=True))\ndef stub(r):\n d=json.loads(r.user)['evidence'][0]\n return ModelResponse(json.dumps({'status':'ANSWERED','statements':[{'text':d['text'],'evidence_id':d['evidence_id'],'quote':d['text']}],'clarifying_questions':[],'uncertainty':['Synthetic callback; no model.']}))\nprint(json.dumps([e.answer(c.question,dict(c.context),run_context=c),e.answer(c.question,dict(c.context),run_context=c,adapter=FixtureAdapter(stub))]))`;
const result=spawnSync('python3',['-B','-c',py],{cwd:resolve(root),encoding:'utf8',timeout:10000,maxBuffer:2097152});
assert.equal(result.status,0,result.stderr);
const outputs=JSON.parse(result.stdout);
const pinned=JSON.parse(readFileSync(resolve(root,'rag/fixtures/cases.json'),'utf8'))[0];
const req=()=>({contract_version:'1.0',case:structuredClone(pinned),turns:[]});
const run=(e=outputs[1],r=req(),p=pinned)=>convertFirstTurn(r,p,JSON.stringify(e));
test('actual module04 fixture -> module05 validator preserves NOT_RUN and original envelope',()=>{
 const out=run(); assert.equal(out.response.answer.status,'ANSWERED');
 assert.equal(out.response.answer.model_run_id,null);assert.equal(out.response.evidence.length,1);
 assert.equal(out.provenance.envelope_text,JSON.stringify(outputs[1]));
 assert.equal(JSON.parse(out.provenance.envelope_text).run.status,'NOT_RUN');
 assert.equal(out.provenance.independent_accuracy,'NOT_RUN');
 assert.equal(JSON.parse(out.response.evidence[0].applicability).general_guidance,true);
});
test('no-model preflight remains an error, not an answered result',()=>{const o=run(outputs[0]);assert.equal(o.response.answer.status,'ERROR');assert.deepEqual(o.response.evidence,[]);});
for (const [label,change,pattern] of [
 ['unbound identity',e=>e.answer.case_id='unbound-preflight',/CASE_BINDING/],
 ['changed question',e=>{const x=JSON.parse(e.run.input);const u=JSON.parse(x[1].content);u.question+='changed';x[1].content=JSON.stringify(u);e.run.input=JSON.stringify(x);},/INPUT_BINDING/],
 ['changed context',e=>e.retrieval.context.feature='changed',/INPUT_BINDING/],
 ['holdout relabel',e=>e.run.settings.partition='pilot_holdout',/PARTITION_BINDING/],
 ['fixture relabel',e=>e.mode='official',/FIXTURE_BINDING/],
 ['invented model ID',e=>e.answer.model_run_id='invented',/RUN_BINDING/],
 ['missing hit',e=>e.retrieval.hits=[],/INPUT_EVIDENCE_BINDING/],
 ['duplicate hit',e=>e.retrieval.hits.push(e.retrieval.hits[0]),/INPUT_EVIDENCE_BINDING/],
 ['metadata mismatch',e=>e.citation_details[0].url+='changed',/CITATION_METADATA/],
 ['quote mismatch',e=>e.citation_details[0].quote='unseen text',/QUOTE_BINDING/],
 ['passage modification',e=>e.retrieval.hits[0].text+='changed',/INPUT_EVIDENCE_BINDING/],
 ['timestamp invalid',e=>e.retrieval.hits[0].observed_at='2026-02-30T00:00:00Z',/INPUT_EVIDENCE_BINDING/],
 ['UI overflow',e=>e.answer.answer='x'.repeat(16001),/16000/],
]) test(label,()=>{const e=structuredClone(outputs[1]);change(e);assert.throws(()=>run(e),pattern);});
test('supplements explicitly rejected',()=>{const r=req();r.turns=[{turn_id:'t1',text:'more',question_version_context:{}}];assert.throws(()=>run(outputs[1],r),/SUPPLEMENTS_NOT_SUPPORTED/);});
test('edited initial context rejected against independently supplied case',()=>{const r=req();r.case.question_version_context={feature:'changed'};assert.throws(()=>run(outputs[1],r),/PINNED_CASE_MISMATCH/);});
test('bounded source envelope',()=>assert.throws(()=>convertFirstTurn(req(),pinned,' '.repeat(2097153)),/ENVELOPE_SIZE/));
test('no mutation of supplied input or envelope',()=>{const before=JSON.stringify(outputs);run();assert.equal(JSON.stringify(outputs),before);});

function syncHits(e) { const x=JSON.parse(e.run.input);const u=JSON.parse(x[1].content);u.evidence=e.retrieval.hits;x[1].content=JSON.stringify(u);e.run.input=JSON.stringify(x); }
for(const [label,change,pattern] of [
 ['duplicate snapshot hit',e=>e.retrieval.hits.push(e.retrieval.hits[0]),/DUPLICATE_HIT/],
 ['same-snapshot text hash mismatch',e=>e.retrieval.hits[0].text+='changed',/PASSAGE_HASH/],
 ['same-snapshot invalid date',e=>e.retrieval.hits[0].observed_at='2026-02-30T00:00:00Z',/invalid calendar/],
 ['unrepresentable applicability',e=>e.retrieval.hits[0].applicability={feature:['x'.repeat(2001)]},/2000/],
]) test(label,()=>{const e=structuredClone(outputs[1]);change(e);syncHits(e);assert.throws(()=>run(e),pattern);});

test('host binding fails before execution or persistence',async()=>{let n=0;const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>{n++;},persist:async()=>{n++;}});const r=req();r.case.question+='changed';await assert.rejects(()=>a.answer(r),/PINNED_CASE_MISMATCH/);assert.equal(n,0);});
test('host persists raw output before returning a validated UI response',async()=>{const events=[];const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>{events.push('execute');return JSON.stringify(outputs[1]);},persist:async p=>{events.push('persist');assert.equal(p.validation,'NOT_RUN');assert.equal(p.envelope_text,JSON.stringify(outputs[1]));}});assert.equal((await a.answer(req())).answer.status,'ANSWERED');assert.deepEqual(events,['execute','persist']);});
test('persistence failure never returns an answer',async()=>{const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>JSON.stringify(outputs[1]),persist:async()=>{throw Error('retention failed');}});await assert.rejects(()=>a.answer(req()),/retention failed/);});
test('malformed output retained before validation failure',async()=>{let saved;const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>'{broken',persist:async p=>{saved=p;}});await assert.rejects(()=>a.answer(req()));assert.equal(saved.envelope_text,'{broken');});
test('pre-aborted request never executes',async()=>{let n=0;const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>{n++;},persist:async()=>{n++;}});await assert.rejects(()=>a.answer(req(),{signal:AbortSignal.abort()}),{name:'AbortError'});assert.equal(n,0);});
test('late completion after abort retained but never delivered',async()=>{const c=new AbortController();let saved;const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>{c.abort();return JSON.stringify(outputs[1]);},persist:async p=>{saved=p;}});await assert.rejects(()=>a.answer(req(),{signal:c.signal}),{name:'AbortError'});assert.equal(saved.cancelled_before_delivery,true);});
test('retries have separate retention attempt IDs',async()=>{const ids=[];const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>JSON.stringify(outputs[1]),persist:async p=>{ids.push(p.attempt_id);}});await a.answer(req());await a.answer(req());assert.notEqual(ids[0],ids[1]);});

test('real module04 fixture passes adapter with filesystem retention and reopen',async()=>{
 const {mkdtemp,readdir}=await import('node:fs/promises');const {tmpdir}=await import('node:os');
 const {createFileJournal,readRecord}=await import('./journal.mjs');
 const dir=await mkdtemp(resolve(tmpdir(),'zebra-bridge-journal-'));const journal=await createFileJournal(dir);
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>JSON.stringify(outputs[1]),persist:journal.persist});
 const response=await a.answer(req());assert.equal(response.answer.status,'ANSWERED');
 const files=await readdir(dir);assert.equal(files.length,1);
 const retained=await readRecord(resolve(dir,files[0]));assert.equal(retained.envelope_text,JSON.stringify(outputs[1]));
 assert.equal(JSON.parse(retained.envelope_text).run.status,'NOT_RUN');
});
test('guarded host execution failure keeps bridge attempt correlation',async()=>{
 const {createExecutionGuard}=await import('./execution_guard.mjs');let saved,executedId;
 const execute=createExecutionGuard({execute:async(_input,{attempt_id})=>{executedId=attempt_id;throw Error('fixture failure');},persistFailure:async record=>{saved=record;},timeoutMs:100,persistTimeoutMs:100});
 const adapter=createFirstTurnAdapter({pinnedCase:pinned,execute,persist:async()=>{assert.fail('No completed output should be persisted');}});
 await assert.rejects(adapter.answer(req()),/EXECUTION_FAILED/);assert.equal(saved.attempt_id,executedId);assert.equal(saved.actual_provider_execution,'NOT_VERIFIED');
});
