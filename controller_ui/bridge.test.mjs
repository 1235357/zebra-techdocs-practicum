import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createGuardedFirstTurnAdapter} from './execution_guard.mjs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {convertFirstTurn, createFirstTurnAdapter} from './bridge.mjs';
const root=process.env.ZEBRA_MODULE04_ROOT;
assert.ok(root,'Set ZEBRA_MODULE04_ROOT to independently reviewed module04 source');
// Immutable Module04 input manifest, commit 817f319b45dd3b3dbd26ec3efd4687f988958336.
// Check exact bytes before executing Python, including the supplied source tests.
const module04Inputs = {
  "rag/__init__.py": "887eef2897bb6923d8b973c0867cc5cc5d64e3fab30737e93b0e10a9b9d7a314",
  "rag/__main__.py": "d7a71c20542700c058d935842725a0905feab84b3e892a794d608e00bd5748af",
  "rag/adapters.py": "200b0bd97c1657600c4379ccd142952bf1831477003d7e8fff9f6c07cfbb2a35",
  "rag/corpus.py": "f5e9847cf7d7391123d7433ab1c6d4702518385c6a55c359bac3769118695cb8",
  "rag/engine.py": "67eaa7ccb3f31b2bc09f2484e175a88cacdc7511cf594a6ed7133f8ec9ce17cf",
  "rag/fixtures/cases.json": "cd864f7b1412792de37648a6679dd914a751743c829bec0f6639afe00c9e51d0",
  "rag/fixtures/corpus.json": "4441404db77132f944b7d61bc446df95101bd6489666664d0d309958c60edc0f",
  "rag/fixtures/pins.json": "a4467e46abe3dffab9e127549b12edce4a0b9601aedcbeb8977ce2096f2f30ca",
  "rag/retrieval.py": "aa49fafcec045fd486a01c8bb5b20cf3eb3cc7ab236a51d4797df5ffe1a5ebe3",
  "rag/schema.py": "e19122b9e5dab97d9b58dda14591eee6160da71333d2042dbd770f4b0a804060",
  "rag/tests/__init__.py": "6a2c8dc64625bc4eb1d4dbb9f0e0fdd9264a85b0b98b03915236eb87d8dc235f",
  "rag/tests/helpers.py": "97fbb3b67c0ec3e38cc63214ac5fcb0be7d67fed32b5ce15880194bda3aa5eeb",
  "rag/tests/record_fixtures.py": "9f898f9062eb1924c48b4a1dbfd18041a96849c6e178ba9d9d09e12b3d089de9",
  "rag/tests/test_cli_and_files.py": "4da976fffbb2a9e78e63ffe6e41dfcf8021b47d0b64305c2d6aa7eefc908db50",
  "rag/tests/test_concurrent_snapshot.py": "74246f4771e31f9e32e40747426f547795c9ad0e450b93679a96aa4f37afd0c8",
  "rag/tests/test_contract_behavior.py": "69e3ba4908b0a7c9a1dec0cd1526e4e82211040f284cad9968f91918440c650f",
  "rag/tests/test_review_regressions.py": "ae7faa9bc3a1757952086bf4a1d247638b7cbf5c2d065707a761eb507d061e74"
};
for (const [path, expected] of Object.entries(module04Inputs)) {
 assert.equal(createHash('sha256').update(readFileSync(resolve(root,path))).digest('hex'),expected,`Module04 source pin: ${path}`);
}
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
 ['invented model ID',e=>e.answer.model_run_id='invented',/EXECUTION_BINDING/],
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
test('persistence failure never returns an answer',async()=>{const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>JSON.stringify(outputs[1]),persist:async()=>{throw Error('retention failed');}});await assert.rejects(()=>a.answer(req()),/RETENTION_UNCONFIRMED/);});
test('malformed output retained before validation failure',async()=>{let saved;const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>'{broken',persist:async p=>{saved=p;}});await assert.rejects(()=>a.answer(req()));assert.equal(saved.envelope_text,'{broken');});
test('pre-aborted request never executes',async()=>{let n=0;const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>{n++;},persist:async()=>{n++;}});await assert.rejects(()=>a.answer(req(),{signal:AbortSignal.abort()}),{name:'AbortError'});assert.equal(n,0);});
test('late completion after abort retained but never delivered',async()=>{const c=new AbortController();let saved;const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>{c.abort();return JSON.stringify(outputs[1]);},persist:async p=>{saved=p;}});await assert.rejects(()=>a.answer(req(),{signal:c.signal}),{name:'AbortError'});assert.equal(saved.cancelled_at_retention_start,true);});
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

const fixtureRaw=()=>JSON.stringify(outputs[1]);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject};};
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const assertPublicError=(error,code,id)=>{
 assert.equal(error.code,code);assert.equal(error.message,code);assert.match(error.attempt_id,uuid);
 if(id!==undefined)assert.equal(error.attempt_id,id);
 assert.ok(!JSON.stringify(error).includes('SECRET_SENTINEL'));return true;
};

test('successful output with stalled persistence is bounded and correlated',{timeout:2000},async()=>{
 let saved;
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:record=>{saved=record;return new Promise(()=>{});},retentionTimeoutMs:20});
 await assert.rejects(a.answer(req()),error=>assertPublicError(error,'RETENTION_UNCONFIRMED',saved.attempt_id));
 assert.equal(saved.cancelled_at_retention_start,false);assert.ok(!Object.hasOwn(saved,'cancelled_before_delivery'));
});
test('storage rejection is sanitized even when it contains a secret sentinel',async()=>{
 let id;
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:async record=>{id=record.attempt_id;throw Error('SECRET_SENTINEL storage location');}});
 await assert.rejects(a.answer(req()),error=>assertPublicError(error,'RETENTION_UNCONFIRMED',id));
});
test('synchronous abort inside persistence is observed before calling storage',{timeout:2000},async()=>{
 const c=new AbortController();let saved;const storage=deferred();
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:record=>{saved=record;c.abort();return storage.promise;},retentionTimeoutMs:500});
 await assert.rejects(a.answer(req(),{signal:c.signal}),error=>{
  assert.equal(error.name,'AbortError');assert.equal(error.attempt_id,saved.attempt_id);return true;
 });
 assert.equal(saved.cancelled_at_retention_start,false);
 // A late rejection stays observed. The outward API has already rejected.
 storage.reject(Error('SECRET_SENTINEL late storage failure'));await delay(5);
});
test('abort during pending persistence suppresses delivery but cannot stop late write',{timeout:2000},async()=>{
 const c=new AbortController();const started=deferred(),storage=deferred();let saved,writeFinished=false;
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:async record=>{saved=record;started.resolve();await storage.promise;writeFinished=true;},retentionTimeoutMs:500});
 const result=assert.rejects(a.answer(req(),{signal:c.signal}),error=>{assert.equal(error.name,'AbortError');assert.equal(error.attempt_id,saved.attempt_id);return true;});
 await started.promise;c.abort();await result;assert.equal(writeFinished,false);
 storage.resolve();await delay(5);assert.equal(writeFinished,true);assert.equal(saved.cancelled_at_retention_start,false);
});
test('already-aborted retention start retains output before cancellation',{timeout:2000},async()=>{
 const c=new AbortController();const storage=deferred(),started=deferred();let saved,settled=false;
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>{c.abort();return fixtureRaw();},persist:record=>{saved=record;started.resolve();return storage.promise;},retentionTimeoutMs:500});
 const result=assert.rejects(a.answer(req(),{signal:c.signal}),error=>{assert.equal(error.name,'AbortError');assert.equal(error.attempt_id,saved.attempt_id);return true;}).then(()=>{settled=true;});
 await started.promise;await delay(5);assert.equal(settled,false);assert.equal(saved.cancelled_at_retention_start,true);
 storage.resolve();await result;
});
test('already-aborted retention remains bounded when storage never settles',{timeout:2000},async()=>{
 const c=new AbortController();let saved;
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>{c.abort();return fixtureRaw();},persist:record=>{saved=record;return new Promise(()=>{});},retentionTimeoutMs:20});
 await assert.rejects(a.answer(req(),{signal:c.signal}),error=>assertPublicError(error,'RETENTION_UNCONFIRMED',saved.attempt_id));
 assert.equal(saved.cancelled_at_retention_start,true);
});
test('timed-out storage can later finish but never converts the rejection to an answer',{timeout:2000},async()=>{
 const storage=deferred();let written=false,saved;
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:async record=>{saved=record;await storage.promise;written=true;},retentionTimeoutMs:20});
 await assert.rejects(a.answer(req()),error=>assertPublicError(error,'RETENTION_UNCONFIRMED',saved.attempt_id));
 assert.equal(written,false);storage.resolve();await delay(5);assert.equal(written,true);
});
test('timed-out storage late rejection stays observed',{timeout:2000},async()=>{
 const storage=deferred();
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:()=>storage.promise,retentionTimeoutMs:20});
 await assert.rejects(a.answer(req()),/RETENTION_UNCONFIRMED/);
 storage.reject(Error('SECRET_SENTINEL'));await delay(5);
});
for(const retentionTimeoutMs of [0,-1,10001,1.5,Infinity,'5',null])test(`reject invalid retention deadline ${retentionTimeoutMs}`,()=>{
 assert.throws(()=>createFirstTurnAdapter({pinnedCase:pinned,execute:()=>{},persist:()=>{},retentionTimeoutMs}),/INVALID_DEADLINE/);
});
test('success and cancellation both remove the retention abort listener',async()=>{
 const {getEventListeners}=await import('node:events');const c=new AbortController();
 const a=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:async()=>{}});
 await a.answer(req(),{signal:c.signal});assert.equal(getEventListeners(c.signal,'abort').length,0);
 const b=createFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:()=>{c.abort();return new Promise(()=>{});},retentionTimeoutMs:100});
 await assert.rejects(b.answer(req(),{signal:c.signal}),{name:'AbortError'});assert.equal(getEventListeners(c.signal,'abort').length,0);
});

for(const [label,change] of [
 ['matching invented model/run IDs',e=>{e.answer.model_run_id=e.run.run_id='invented';}],
 ['claimed provider invocation',e=>e.execution.invoked=true],
 ['claimed successful model run',e=>e.run.status='PASS'],
 ['missing fixture invocation',e=>e.execution.fixture_invoked=false],
 ['failed fixture check',e=>e.execution.fixture_check='FAIL'],
])test(`fixture rejects ${label}`,()=>{const e=structuredClone(outputs[1]);change(e);assert.throws(()=>run(e),/EXECUTION_BINDING/);});
function objectPreflight(evidence) {
 const e=structuredClone(outputs[0]);const modelInput={question:pinned.question,context:pinned.question_version_context};
 if(arguments.length)modelInput.evidence=evidence;
 e.run.input=JSON.stringify(modelInput);return e;
}
test('legitimate object no-invocation preflight permits absent evidence',()=>assert.equal(run(objectPreflight()).response.answer.status,'ERROR'));
test('object preflight accepts matching optional evidence',()=>assert.equal(run(objectPreflight(outputs[0].retrieval.hits)).response.answer.status,'ERROR'));
test('object preflight rejects mismatching optional evidence',()=>assert.throws(()=>run(objectPreflight([])),/INPUT_EVIDENCE_BINDING/));
test('array evidence comparison canonicalizes nested object keys without changing array order',()=>{
 const e=structuredClone(outputs[1]);const captured=JSON.parse(e.run.input);const modelInput=JSON.parse(captured[1].content);
 const reverse=value=>Array.isArray(value)?value.map(reverse):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).reverse().map(([key,item])=>[key,reverse(item)])):value;
 modelInput.evidence=reverse(modelInput.evidence);captured[1].content=JSON.stringify(modelInput);e.run.input=JSON.stringify(captured);
 assert.equal(run(e).response.answer.status,'ANSWERED');
});
test('object input cannot produce an ANSWERED fixture even with matching evidence',()=>{
 const e=structuredClone(outputs[1]);e.run.input=JSON.stringify(JSON.parse(JSON.parse(e.run.input)[1].content));
 assert.throws(()=>run(e),/INPUT_SCHEMA/);
});
for(const value of [null,42,false,'text',[]])test(`captured preflight input rejects ${JSON.stringify(value)}`,()=>{
 const e=objectPreflight();e.run.input=JSON.stringify(value);assert.throws(()=>run(e),/INPUT_SCHEMA/);
});
for(const [label,change] of [
 ['fixture callback attempted',e=>e.execution.fixture_invoked=true],
 ['nonempty citations',e=>e.answer.citations=[{claim:'text',evidence_id:'id'}]],
])test(`object preflight rejects ${label}`,()=>{const e=objectPreflight();change(e);assert.throws(()=>run(e),/INPUT_SCHEMA/);});
for(const [label,change] of [
 ['wrong message order',e=>{const x=JSON.parse(e.run.input);x.reverse();e.run.input=JSON.stringify(x);}],
 ['null message',e=>{const x=JSON.parse(e.run.input);x[0]=null;e.run.input=JSON.stringify(x);}],
 ['scalar model input',e=>{const x=JSON.parse(e.run.input);x[1].content='null';e.run.input=JSON.stringify(x);}],
])test(`array input rejects ${label}`,()=>{const e=structuredClone(outputs[1]);change(e);assert.throws(()=>run(e),/INPUT_SCHEMA/);});
// These are synthetic official-shaped declarations, not real model/provider evidence.
function officialShape() {
 const p={...structuredClone(pinned),kind:'official_faq_dev',source_url:'https://example.com/fixture',source_observed_at:'2026-10-20T00:00:00Z'};
 const e=structuredClone(outputs[1]);e.mode='official';e.run.settings.case_kind=p.kind;e.run.status='PASS';
 Object.assign(e.execution,{status:'PASS',invoked:true,fixture_invoked:false});e.answer.model_run_id=e.run.run_id;
 return {p,e,r:{contract_version:'1.0',case:p,turns:[]}};
}
test('synthetic official-shaped ANSWERED declarations pass consistency checks only',()=>{
 const {p,e,r}=officialShape();const result=run(e,r,p);assert.equal(result.response.answer.status,'ANSWERED');assert.equal(result.provenance.actual_provider_execution,'NOT_VERIFIED');
});
for(const [label,change] of [
 ['execution status',e=>e.execution.status='NOT_RUN'],['invoked',e=>e.execution.invoked=false],
 ['fixture invoked',e=>e.execution.fixture_invoked=true],['run status',e=>e.run.status='NOT_RUN'],
 ['null model ID',e=>e.answer.model_run_id=null],['blank model ID',e=>e.answer.model_run_id=''],
 ['nonstring model ID',e=>e.answer.model_run_id=[e.run.run_id]],['unequal model ID',e=>e.answer.model_run_id='other'],
])test(`official-shaped ANSWERED rejects conflicting ${label}`,()=>{const {p,e,r}=officialShape();change(e);assert.throws(()=>run(e,r,p),/EXECUTION_BINDING/);});
test('official-shaped ANSWERED cannot evade evidence binding using object input',()=>{
 const {p,e,r}=officialShape();e.run.input=JSON.stringify(JSON.parse(JSON.parse(e.run.input)[1].content));assert.throws(()=>run(e,r,p),/INPUT_SCHEMA/);
});
test('JSON parse errors expose bounded categories without parser input',()=>{
 assert.throws(()=>convertFirstTurn(req(),pinned,'SECRET_SENTINEL'),error=>error.message==='ENVELOPE_JSON');
 for(const nested of [false,true]){
  const e=structuredClone(outputs[1]);
  if(nested){const x=JSON.parse(e.run.input);x[1].content='SECRET_SENTINEL';e.run.input=JSON.stringify(x);}else e.run.input='SECRET_SENTINEL';
  assert.throws(()=>run(e),error=>error.message==='INPUT_JSON');
 }
});

test('guarded composition processes exact Module04 fixture with separate retention budgets',{timeout:2000},async()=>{
 let executionId,saved;const failures=[];
 const a=createGuardedFirstTurnAdapter({pinnedCase:pinned,execute:async(_input,{attempt_id})=>{executionId=attempt_id;return fixtureRaw();},
  persist:async record=>{saved=record;await delay(40);},persistFailure:async record=>failures.push(record),timeoutMs:10,retentionTimeoutMs:500,persistTimeoutMs:10});
 assert.equal((await a.answer(req())).answer.status,'ANSWERED');assert.equal(saved.attempt_id,executionId);assert.deepEqual(failures,[]);
 assert.equal(JSON.parse(saved.envelope_text).run.status,'NOT_RUN');assert.equal(saved.actual_provider_execution,'NOT_VERIFIED');
});
test('guarded composition timeout plus stalled failure retention is bounded and correlated',{timeout:2000},async()=>{
 let executionId,saved;const started=Date.now();
 const a=createGuardedFirstTurnAdapter({pinnedCase:pinned,execute:(_input,{attempt_id})=>{executionId=attempt_id;return new Promise(()=>{});},
  persist:async()=>assert.fail('No completed output'),persistFailure:record=>{saved=record;return new Promise(()=>{});},timeoutMs:25,persistTimeoutMs:30,retentionTimeoutMs:10});
 await assert.rejects(a.answer(req()),error=>assertPublicError(error,'FAILURE_RETENTION_UNCONFIRMED',executionId));
 assert.equal(saved.attempt_id,executionId);assert.equal(saved.failure,'TIMEOUT');assert.equal(saved.raw_output_retained,false);assert.ok(Date.now()-started>=40);
});
test('guarded malformed completed output is retained only as completed output',async()=>{
 const records=[],failures=[];
 const a=createGuardedFirstTurnAdapter({pinnedCase:pinned,execute:async()=>'{SECRET_SENTINEL',persist:async r=>records.push(r),persistFailure:async r=>failures.push(r)});
 await assert.rejects(a.answer(req()),error=>{assert.equal(error.message,'ENVELOPE_JSON');assert.equal(error.attempt_id,records[0].attempt_id);return true;});
 assert.equal(records.length,1);assert.equal(records[0].envelope_text,'{SECRET_SENTINEL');assert.deepEqual(failures,[]);
});
test('guarded retention failure never creates an execution-failure record',async()=>{
 let id;const failures=[];
 const a=createGuardedFirstTurnAdapter({pinnedCase:pinned,execute:async()=>fixtureRaw(),persist:async r=>{id=r.attempt_id;throw Error('SECRET_SENTINEL');},persistFailure:async r=>failures.push(r)});
 await assert.rejects(a.answer(req()),error=>assertPublicError(error,'RETENTION_UNCONFIRMED',id));assert.deepEqual(failures,[]);
});
test('guarded fixture and no-model preflight both retain without model attestation',async()=>{
 const records=[];
 for(const output of outputs){
  const a=createGuardedFirstTurnAdapter({pinnedCase:pinned,execute:async()=>JSON.stringify(output),persist:async r=>records.push(r),persistFailure:async()=>assert.fail('No failure')});
  assert.equal((await a.answer(req())).answer.model_run_id,null);
 }
 assert.equal(records.length,2);assert.notEqual(records[0].attempt_id,records[1].attempt_id);
 for(const record of records)assert.equal(JSON.parse(record.envelope_text).run.status,'NOT_RUN');
});
