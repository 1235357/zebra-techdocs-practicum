import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,symlink,readdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID,createHash} from 'node:crypto';
import {createFileJournal,readRecord} from './journal.mjs';
const rec=()=>({attempt_id:randomUUID(),input:{fixture:true},envelope_text:'invalid JSON retained',envelope_sha256:createHash('sha256').update('invalid JSON retained').digest('hex'),cancelled_at_retention_start:false,validation:'NOT_RUN',actual_provider_execution:'NOT_VERIFIED',independent_accuracy:'NOT_RUN'});
const setup=async()=>{const dir=await mkdtemp(join(tmpdir(),'zebra-journal-'));return {dir,journal:await createFileJournal(dir)}};
test('exact invalid JSON envelope survives filesystem reopen',async()=>{const {journal}=await setup();const r=rec();const out=await journal.persist(r);assert.deepEqual(await readRecord(out.file),r)});
test('same attempt never overwrites',async()=>{const {journal}=await setup();const r=rec();const out=await journal.persist(r);await assert.rejects(journal.persist(r),{code:'EEXIST'});assert.deepEqual(await readRecord(out.file),r)});
test('eight concurrent independent attempts persist separately',async()=>{const {journal}=await setup();const rows=Array.from({length:8},rec);const out=await Promise.all(rows.map(r=>journal.persist(r)));assert.equal(new Set(out.map(o=>o.file)).size,8);for(let i=0;i<8;i++)assert.deepEqual(await readRecord(out[i].file),rows[i])});
test('concurrent duplicate attempt has exactly one winner',async()=>{const {journal}=await setup();const r=rec();const out=await Promise.allSettled([journal.persist(r),journal.persist(r)]);assert.equal(out.filter(o=>o.status==='fulfilled').length,1)});
test('path traversal attempt rejected',async()=>{const {journal}=await setup();await assert.rejects(journal.persist({...rec(),attempt_id:'../escape'}),/ATTEMPT_ID/)});
test('envelope hash tampering rejected',async()=>{const {journal}=await setup();await assert.rejects(journal.persist({...rec(),envelope_sha256:'0'.repeat(64)}),/ENVELOPE_INTEGRITY/)});
test('unsupported execution success claim rejected',async()=>{const {journal}=await setup();await assert.rejects(journal.persist({...rec(),actual_provider_execution:'PASS'}),/UNSUPPORTED_ATTESTATION/)});
test('overall size bound includes input',async()=>{const {journal}=await setup();await assert.rejects(journal.persist({...rec(),input:{large:'x'.repeat(3*1024*1024)}}),/INPUT_SIZE/)});
test('symlink directory rejected',async()=>{const {dir}=await setup();await symlink(dir,join(dir,'link'));await assert.rejects(createFileJournal(join(dir,'link')),/UNTRUSTED_DIRECTORY/)});
test('partial file rejected without deletion',async()=>{const {dir}=await setup();const file=join(dir,randomUUID()+'.json');await writeFile(file,'{"attempt_id":');await assert.rejects(readRecord(file));assert.equal(await readFile(file,'utf8'),'{"attempt_id":')});
test('cancelled completion is retained honestly',async()=>{const {journal}=await setup();const r={...rec(),cancelled_at_retention_start:true};const out=await journal.persist(r);assert.equal((await readRecord(out.file)).cancelled_at_retention_start,true)});

test('array-coerced UUID is rejected before file creation',async()=>{
 const {dir,journal}=await setup();await assert.rejects(journal.persist({...rec(),attempt_id:[randomUUID()]}),/ATTEMPT_ID/);assert.deepEqual(await readdir(dir),[]);
});
for(const value of [null,42,{},new String('12345678-1234-1234-1234-123456789abc')])test(`nonstring UUID ${JSON.stringify(value)} is rejected`,async()=>{
 const {dir,journal}=await setup();await assert.rejects(journal.persist({...rec(),attempt_id:value}),/ATTEMPT_ID/);assert.deepEqual(await readdir(dir),[]);
});
test('worst-case 2 MiB raw-envelope escaping plus 256 KiB serialized input reopens exactly',async()=>{
 const {journal}=await setup();const envelope_text='\u0000'.repeat(2*1024*1024);
 const r={...rec(),input:'x'.repeat(256*1024-2),envelope_text,envelope_sha256:createHash('sha256').update(envelope_text).digest('hex')};
 assert.equal(Buffer.byteLength(JSON.stringify(r.input),'utf8'),256*1024);
 const serialized=JSON.stringify(r);assert.ok(Buffer.byteLength(serialized)>12*1024*1024);assert.ok(Buffer.byteLength(serialized)<16*1024*1024);
 const out=await journal.persist(r);assert.equal(out.bytes,Buffer.byteLength(serialized));assert.deepEqual(await readRecord(out.file),r);
});
test('oversized serialized input is rejected before creating a file',async()=>{
 const {dir,journal}=await setup();await assert.rejects(journal.persist({...rec(),input:'x'.repeat(256*1024-1)}),/INPUT_SIZE/);assert.deepEqual(await readdir(dir),[]);
});
test('serialized input bound counts UTF-8 bytes and JSON escaping',async()=>{
 const {dir,journal}=await setup();
 for(const input of ['界'.repeat(90000),'\u0000'.repeat(44000)])await assert.rejects(journal.persist({...rec(),input}),/INPUT_SIZE/);
 assert.deepEqual(await readdir(dir),[]);
});
test('oversized total record is rejected before creating a file',async()=>{
 const {dir,journal}=await setup();await assert.rejects(journal.persist({...rec(),extra:'x'.repeat(16*1024*1024)}),/JOURNAL_SIZE/);assert.deepEqual(await readdir(dir),[]);
});
test('exact 16 MiB serialized record is accepted and independently reopened',async()=>{
 const {journal}=await setup();const r={...rec(),extra:''};r.extra='x'.repeat(16*1024*1024-Buffer.byteLength(JSON.stringify(r)));
 assert.equal(Buffer.byteLength(JSON.stringify(r)),16*1024*1024);const out=await journal.persist(r);assert.equal(out.bytes,16*1024*1024);assert.deepEqual(await readRecord(out.file),r);
});
test('envelope bound counts UTF-8 bytes before JSON escaping',async()=>{
 const {dir,journal}=await setup();const envelope_text='界'.repeat(700000);
 await assert.rejects(journal.persist({...rec(),envelope_text,envelope_sha256:createHash('sha256').update(envelope_text).digest('hex')}),/ENVELOPE_INTEGRITY/);assert.deepEqual(await readdir(dir),[]);
});
test('historical cancellation field and extra metadata remain readable and unmodified',async()=>{
 const {dir}=await setup();const r=rec();delete r.cancelled_at_retention_start;r.cancelled_before_delivery=true;r.historical_note='preserved';
 const file=join(dir,r.attempt_id+'.json');const text=JSON.stringify(r);await writeFile(file,text);
 assert.deepEqual(await readRecord(file),r);assert.equal(await readFile(file,'utf8'),text);
});
test('valid JSON raw envelope at 2 MiB also survives outer-record escaping',async()=>{
 const {journal}=await setup();const envelope_text='"'+'\\'.repeat(2*1024*1024-2)+'"';
 assert.equal(Buffer.byteLength(envelope_text),2*1024*1024);assert.equal(typeof JSON.parse(envelope_text),'string');
 const r={...rec(),envelope_text,envelope_sha256:createHash('sha256').update(envelope_text).digest('hex')};const out=await journal.persist(r);assert.deepEqual(await readRecord(out.file),r);
});
