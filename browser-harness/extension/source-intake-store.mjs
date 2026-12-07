import {extractContractFromBlocks} from './result-source-intake.mjs';
const DB='zebra-source-intake-v1', LIMIT=60;
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
const committed=t=>new Promise((resolve,reject)=>{t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error||Error('Source store transaction aborted'));t.onerror=()=>reject(t.error||Error('Source store transaction failed'))});
export async function makeReceipt(input){
 if(!input||typeof input.url!=='string'||typeof input.title!=='string'||!Array.isArray(input.blocks)||input.blocks.length>4000||input.blocks.some(b=>!b||typeof b.tag!=='string'||typeof b.text!=='string'||b.text.length>131072)||input.blocks.reduce((n,b)=>n+b.text.length,0)>1000000)throw Error('Bounded source snapshot required');
 extractContractFromBlocks(input);
 const snapshot={url:new URL(input.url).href.replace(/\/$/,'')+'/',title:input.title,blocks:input.blocks.map(b=>({tag:b.tag,text:b.text})),...(input.captureMode==='STATIC_PUBLIC_HTML'?{captureMode:'STATIC_PUBLIC_HTML'}:{})};
 const evidence=extractContractFromBlocks(snapshot);
 const bytes=new TextEncoder().encode(JSON.stringify(snapshot));
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
 return {digest,snapshot,evidence,capturedAt:new Date().toISOString(),provenance:input.captureMode==='STATIC_PUBLIC_HTML'?'PUBLIC_HTML_STATIC_TEXT_SNAPSHOT_NOT_FULL_HTML_OR_RUNTIME_PROOF':'ACTIVE_TAB_DOM_TEXT_SNAPSHOT_NOT_FULL_HTML_OR_RUNTIME_PROOF'};
}
export async function verifyReceipt(receipt){
 if(!receipt||typeof receipt.capturedAt!=='string'||!Number.isFinite(Date.parse(receipt.capturedAt)))throw Error('Invalid receipt time');
 const r=await makeReceipt(receipt.snapshot);
 if(r.digest!==receipt.digest||JSON.stringify(r.evidence)!==JSON.stringify(receipt.evidence)||r.provenance!==receipt.provenance)throw Error('Source receipt digest or evidence mismatch');
 return receipt;
}
export async function summarize(records){
 const seen=new Set(), groups=new Map();
 for(const r of records){await verifyReceipt(r);if(seen.has(r.digest))throw Error('Duplicate receipt digest');seen.add(r.digest);const key=r.snapshot.url;const g=groups.get(key)||[];g.push(r);groups.set(key,g)}
 const ready=[],conflicts=[];
 for(const [url,group] of groups){if(group.length===1)ready.push(group[0]);else conflicts.push({url,digests:group.map(r=>r.digest),status:'CHANGED_SOURCE_REVIEW_REQUIRED'});}
 return {records,ready,conflicts};
}
export async function openSourceStore(factory=globalThis.indexedDB){
 if(!factory)throw Error('Browser source workspace unavailable');
 const open=factory.open(DB,1);open.onupgradeneeded=()=>open.result.createObjectStore('receipts',{keyPath:'digest'});const db=await request(open);db.onversionchange=()=>db.close();
 return {async read(){const t=db.transaction('receipts','readonly');return summarize(await request(t.objectStore('receipts').getAll()))},
 async append(input){const receipt=await makeReceipt(input),t=db.transaction('receipts','readwrite',{durability:'strict'}),done=committed(t),s=t.objectStore('receipts');
 try{const prior=await request(s.get(receipt.digest));if(!prior){const n=await request(s.count());if(n>=LIMIT){t.abort();throw Error('Workspace source limit reached; stop collection and export existing evidence.')}s.add(receipt);}await done;return verifyReceipt(prior||receipt);}catch(e){await done.catch(()=>{});throw e}},close(){db.close()}};
}
