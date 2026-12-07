import {SOURCE_RECEIPT_LIMIT} from './workspace-capacity.mjs';
import {normalizeForumUrl,createForumReceipt} from './forum-author-intake.mjs';
const DB='zebra-forum-author-v1',LIMIT=SOURCE_RECEIPT_LIMIT;
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
const committed=t=>new Promise((resolve,reject)=>{t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error||Error('Author store transaction aborted'));t.onerror=()=>reject(t.error||Error('Author store transaction failed'))});
async function verifyReceipt(r){
 if(!r||normalizeForumUrl(r.sourceUrl)!==r.sourceUrl||typeof r.title!=='string'||!r.title||r.title.length>500||typeof r.authorQuestion!=='string'||!r.authorQuestion||r.authorQuestion.length>60000||!Array.isArray(r.versionMentions)||r.versionMentions.some(m=>typeof m.product!=='string'||!/^\d+(\.\d+){1,3}$/.test(m.version))||!Number.isFinite(Date.parse(r.capturedAt))||r.provenance!=='AUTHOR_BODY_ONLY_STATIC_HTML_NO_REPLIES')throw Error('Invalid author-only receipt');
 const body={sourceUrl:r.sourceUrl,title:r.title,authorQuestion:r.authorQuestion,versionMentions:r.versionMentions,versionStatus:r.versionStatus,provenance:r.provenance};const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body))))].map(v=>v.toString(16).padStart(2,'0')).join('');
 if(digest!==r.digest)throw Error('Author receipt digest mismatch');return r
}
export async function openForumAuthorStore(factory=globalThis.indexedDB){
 if(!factory)throw Error('Local forum workspace unavailable');const open=factory.open(DB,1);open.onupgradeneeded=()=>open.result.createObjectStore('receipts',{keyPath:'digest'});const db=await request(open);db.onversionchange=()=>db.close();
 return {async append(html,url,doc=globalThis.document){const receipt=await createForumReceipt(html,url,doc),t=db.transaction('receipts','readwrite',{durability:'strict'}),done=committed(t),s=t.objectStore('receipts');try{const prior=await request(s.get(receipt.digest));if(!prior){if(await request(s.count())>=LIMIT)throw Error('Forum author workspace limit reached');s.add(receipt)}await done;return verifyReceipt(prior||receipt)}catch(e){try{t.abort()}catch{}await done.catch(()=>{});throw e}},
 async read(){const t=db.transaction('receipts','readonly');const rows=await request(t.objectStore('receipts').getAll());const groups=new Map();for(const r of rows){await verifyReceipt(r);const g=groups.get(r.sourceUrl)||[];g.push(r);groups.set(r.sourceUrl,g)}return {rows,ready:[...groups.values()].filter(x=>x.length===1).map(x=>x[0]),conflicts:[...groups.entries()].filter(([,x])=>x.length>1).map(([url,rows])=>({url,digests:rows.map(r=>r.digest),status:'AUTHOR_SOURCE_CHANGED_REVIEW_REQUIRED'}))}},close(){db.close()}};
}
