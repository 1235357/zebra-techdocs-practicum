import test from 'node:test';import assert from 'node:assert/strict';
import {createExecutionGuard} from './execution_guard.mjs';
const setup=(execute,extra={})=>{const records=[];return {records,run:createExecutionGuard({execute,persistFailure:async r=>records.push(r),timeoutMs:30,persistTimeoutMs:30,...extra})}};
test('exact successful output unchanged, no failure attestation',async()=>{const {run,records}=setup(async()=>'{raw}');assert.equal(await run({fixture:true}),'{raw}');assert.equal(records.length,0)});
test('exception is retained as category without error secret',async()=>{const {run,records}=setup(async()=>{throw Error('secret-token')});await assert.rejects(run({fixture:true}),/EXECUTION_FAILED/);assert.equal(records[0].failure,'EXECUTION_FAILED');assert.ok(!JSON.stringify(records).includes('secret-token'));assert.equal(records[0].actual_provider_execution,'NOT_VERIFIED')});
test('nonsettling execution has bounded failure',async()=>{const {run,records}=setup(()=>new Promise(()=>{}));await assert.rejects(run({fixture:true}),/TIMEOUT/);assert.equal(records[0].provider_stopped,'UNKNOWN')});
test('preabort never executes or journals an attempted run',async()=>{let n=0;const {run,records}=setup(async()=>{n++});await assert.rejects(run({}, {signal:AbortSignal.abort()}),/CANCELLED_BEFORE_EXECUTION/);assert.equal(n,0);assert.equal(records.length,0)});
test('inflight cancellation rejects with uncertain provider stop',async()=>{const c=new AbortController();const {run,records}=setup(()=>new Promise(()=>{}));const p=run({}, {signal:c.signal});c.abort();await assert.rejects(p,/CANCELLED/);assert.equal(records[0].failure,'CANCELLED')});
for(const [name,value] of [['NON_STRING_OUTPUT',{}],['OVERSIZED_OUTPUT','x'.repeat(2097153)]])test(name,async()=>{const {run,records}=setup(async()=>value);await assert.rejects(run({}),new RegExp(name));assert.equal(records[0].raw_output_retained,false)});
test('failed retention is not represented as durable',async()=>{const {run}=setup(async()=>{throw 1},{persistFailure:async()=>{throw 2}});await assert.rejects(run({}),/FAILURE_RETENTION_UNCONFIRMED/)});
test('nonsettling retention is bounded',async()=>{const {run}=setup(async()=>{throw 1},{persistFailure:()=>new Promise(()=>{})});await assert.rejects(run({}),/FAILURE_RETENTION_UNCONFIRMED/)});
test('late completion cannot become success or duplicate record',async()=>{let finish;const {run,records}=setup(()=>new Promise(r=>{finish=r}));await assert.rejects(run({}),/TIMEOUT/);finish('late');await new Promise(r=>setTimeout(r,5));assert.equal(records.length,1)});
test('independent failures use distinct attempt IDs',async()=>{const {run,records}=setup(async()=>{throw 1});await Promise.allSettled([run({}),run({})]);assert.notEqual(records[0].attempt_id,records[1].attempt_id)});
test('invalid deadline rejected',()=>assert.throws(()=>createExecutionGuard({execute:()=>{},persistFailure:()=>{},timeoutMs:Infinity}),/INVALID_DEADLINE/));
test('mutation after scheduling does not change captured input',async()=>{let seen;const input={text:'original'};const {run}=setup(async x=>{seen=x;return 'ok'});const p=run(input);input.text='changed';await p;assert.equal(seen.text,'original')});
test('cancel before callback microtask prevents provider callback',async()=>{let count=0;const c=new AbortController();const {run}=setup(async()=>{count++;return 'no'});const p=run({}, {signal:c.signal});c.abort();await assert.rejects(p,/CANCELLED/);assert.equal(count,0)});
test('caller attempt correlation retained in failure',async()=>{const id='12345678-1234-1234-1234-123456789abc';const {run,records}=setup(async()=>{throw 1});await assert.rejects(run({}, {attempt_id:id}),/EXECUTION_FAILED/);assert.equal(records[0].attempt_id,id)});
test('failure journal independently reopens host event without claiming model output',async()=>{
 const {mkdtemp,readdir}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {createFailureJournal}=await import('./execution_guard.mjs');const {readRecord}=await import('./journal.mjs');
 const dir=await mkdtemp(join(tmpdir(),'zebra-failure-'));const journal=await createFailureJournal(dir);
 const {run}=setup(async()=>{throw Error('do not log this')},journal);
 await assert.rejects(run({fixture:true}),/EXECUTION_FAILED/);const names=await readdir(dir);assert.equal(names.length,1);
 const saved=await readRecord(join(dir,names[0]));assert.equal(saved.input.record_kind,'host_execution_failure');assert.equal(JSON.parse(saved.envelope_text).failure,'EXECUTION_FAILED');assert.equal(saved.actual_provider_execution,'NOT_VERIFIED');
});

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const id='12345678-1234-1234-1234-123456789abc';
const assertPublicFailure=(e,code)=>{assert.equal(e.code,code);assert.equal(e.message,code);assert.equal(e.attempt_id,id);assert.ok(!JSON.stringify(e).includes('SECRET_SENTINEL'));return true;};
for(const suppliedId of [[id],new String(id),null,{},42,'../escape'])test(`reject invalid supplied UUID ${JSON.stringify(suppliedId)} before callback`,async()=>{
 let n=0;const {run,records}=setup(async()=>{n++;return 'ok'});await assert.rejects(run({}, {attempt_id:suppliedId}),/ATTEMPT_ID/);assert.equal(n,0);assert.equal(records.length,0);
});
for(const [code,execute] of [
 ['EXECUTION_FAILED',async()=>{throw Error('SECRET_SENTINEL');}],['TIMEOUT',()=>new Promise(()=>{})],
 ['NON_STRING_OUTPUT',async()=>({})],['OVERSIZED_OUTPUT',async()=>'x'.repeat(2097153)],
])test(`${code} exposes only bounded public category and correlated attempt`,{timeout:2000},async()=>{
 const {run,records}=setup(execute);await assert.rejects(run({}, {attempt_id:id}),e=>assertPublicFailure(e,code));
 assert.equal(records[0].attempt_id,id);assert.equal(records[0].provider_stopped,'UNKNOWN');assert.equal(records[0].raw_output_retained,false);
 assert.deepEqual(Object.keys(records[0]).sort(),['schema_version','attempt_id','input_sha256','failure','observed_at','actual_provider_execution','independent_accuracy','provider_stopped','raw_output_retained'].sort());
});
test('failure persistence rejection exposes no storage secret and retains attempt ID',async()=>{
 const {run}=setup(async()=>{throw Error('SECRET_SENTINEL callback');},{persistFailure:async()=>{throw Error('SECRET_SENTINEL storage');}});
 await assert.rejects(run({}, {attempt_id:id}),e=>assertPublicFailure(e,'FAILURE_RETENTION_UNCONFIRMED'));
});
test('execution timeout followed by stalled failure retention has independent bounded deadline',{timeout:2000},async()=>{
 let saved;const start=Date.now();const {run}=setup(()=>new Promise(()=>{}),{timeoutMs:25,persistTimeoutMs:30,persistFailure:record=>{saved=record;return new Promise(()=>{});}});
 await assert.rejects(run({}, {attempt_id:id}),e=>assertPublicFailure(e,'FAILURE_RETENTION_UNCONFIRMED'));
 assert.equal(saved.failure,'TIMEOUT');assert.equal(saved.attempt_id,id);assert.ok(Date.now()-start>=40);
});
test('already-cancelled execution still waits for independent failure retention',{timeout:2000},async()=>{
 const c=new AbortController();let retained=false;
 const {run}=setup(()=>new Promise(()=>{}),{persistTimeoutMs:200,persistFailure:async()=>{await delay(40);retained=true;}});
 const pending=run({}, {signal:c.signal,attempt_id:id});const result=assert.rejects(pending,e=>assertPublicFailure(e,'CANCELLED'));c.abort();await result;assert.equal(retained,true);
});
test('late execution rejection after timeout stays observed and never creates a second record',{timeout:2000},async()=>{
 let reject;const {run,records}=setup(()=>new Promise((_resolve,no)=>{reject=no}));
 await assert.rejects(run({}, {attempt_id:id}),e=>assertPublicFailure(e,'TIMEOUT'));
 reject(Error('SECRET_SENTINEL late callback'));await delay(5);assert.equal(records.length,1);assert.equal(records[0].raw_output_retained,false);
});
test('late failure retention rejection stays observed after its timeout',{timeout:2000},async()=>{
 let reject;const {run}=setup(async()=>{throw Error('SECRET_SENTINEL');},{persistFailure:()=>new Promise((_resolve,no)=>{reject=no;})});
 await assert.rejects(run({}, {attempt_id:id}),e=>assertPublicFailure(e,'FAILURE_RETENTION_UNCONFIRMED'));
 reject(Error('SECRET_SENTINEL late storage'));await delay(5);
});
test('failure input hash snapshots callback input before caller or callback mutation',async()=>{
 const {createHash}=await import('node:crypto');const input={text:'original'};
 const {run,records}=setup(async x=>{x.text='callback changed';throw Error('SECRET_SENTINEL');});const pending=run(input);input.text='caller changed';
 await assert.rejects(pending,/EXECUTION_FAILED/);assert.equal(records[0].input_sha256,createHash('sha256').update(JSON.stringify({text:'original'})).digest('hex'));
});
test('execution abort listener is removed for success and timeout',async()=>{
 const {getEventListeners}=await import('node:events');const c=new AbortController();
 await setup(async()=>'ok').run({}, {signal:c.signal});assert.equal(getEventListeners(c.signal,'abort').length,0);
 await assert.rejects(setup(()=>new Promise(()=>{})).run({}, {signal:c.signal}),/TIMEOUT/);assert.equal(getEventListeners(c.signal,'abort').length,0);
});
for(const extra of [{timeoutMs:0},{timeoutMs:120001},{timeoutMs:1.5},{timeoutMs:'10'},{persistTimeoutMs:0},{persistTimeoutMs:10001},{persistTimeoutMs:1.5},{persistTimeoutMs:'10'}])test(`reject invalid execution/failure deadline ${JSON.stringify(extra)}`,()=>assert.throws(()=>setup(async()=>'ok',extra),/INVALID_DEADLINE/));
