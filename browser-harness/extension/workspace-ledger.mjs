// Browser-local document-review ledger. No network, credentials, or executable tools.
// One atomic transaction stores a review revision and its corresponding event.
const DB='zebra-document-review-v1';
const text=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const statuses=new Set(['DRAFT','NEEDS_SEMANTIC_REVIEW','NEEDS_CRITIC_DISAGREEMENT','UNRESOLVED_PROVIDER','UNRESOLVED_CONTRACT','HUMAN_REVIEWED']);
export function reviewedRecord(input){
 if(!input||!text(input.caseId,128)||!text(input.runId,128)||!statuses.has(input.status)||!Number.isSafeInteger(input.revision)||input.revision<1||!Array.isArray(input.evidence)||input.evidence.length>50||!text(input.summary,20000))throw Error('Invalid review record');
 const ids=new Set();
 for(const e of input.evidence){let u;try{u=new URL(e.url)}catch{throw Error('Invalid evidence URL')};if(!text(e.id,128)||ids.has(e.id)||u.protocol!=='https:'||u.hostname!=='techdocs.zebra.com'||u.username||u.password||u.port||!text(e.edition,32)||u.pathname.split('/')[2]!==e.edition.replaceAll('.','-')||!text(e.excerpt,65536))throw Error('Invalid official evidence');ids.add(e.id)}
 if(input.status==='HUMAN_REVIEWED'&&(!input.review||!text(input.review.reviewer,128)||!text(input.review.decision,128)||!text(input.review.reason,20000)||!input.evidence.length))throw Error('Human review receipt · evidence required');
 if(input.status!=='HUMAN_REVIEWED'&&input.review!=null)throw Error('Unreviewed candidate cannot carry human approval');
 return {caseId:input.caseId,runId:input.runId,revision:input.revision,status:input.status,summary:input.summary,evidence:input.evidence.map(({id,url,edition,excerpt})=>({id,url,edition,excerpt})),review:input.review?{reviewer:input.review.reviewer,decision:input.review.decision,reason:input.review.reason}:null};
}
export function nextReview(previous,record){
 const clean=reviewedRecord(record);
 if(previous?(previous.caseId!==clean.caseId||previous.runId!==clean.runId||clean.revision!==previous.revision+1):clean.revision!==1)throw Error('Revision conflict');
 return clean;
}
function request(r){return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function committed(t){return new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('Transaction aborted'));t.onerror=()=>reject(t.error||Error('Transaction failed'))})}
export async function openWorkspace(factory=globalThis.indexedDB){
 if(!factory)throw Error('IndexedDB unavailable');const req=factory.open(DB,1);
 req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore('records',{keyPath:['caseId','runId']});db.createObjectStore('events',{keyPath:['caseId','runId','revision']})};
 const db=await request(req);db.onversionchange=()=>db.close();
 return {
  async save(record){const candidate=reviewedRecord(record);const tx=db.transaction(['records','events'],'readwrite',{durability:'strict'});const done=committed(tx);try{const rows=tx.objectStore('records');const previous=await request(rows.get([candidate.caseId,candidate.runId]));const clean=nextReview(previous,candidate);rows.put(clean);tx.objectStore('events').add({caseId:clean.caseId,runId:clean.runId,revision:clean.revision,status:clean.status,record:clean});await done;return clean}catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}},
  async read(caseId,runId){const tx=db.transaction('records','readonly');return request(tx.objectStore('records').get([caseId,runId]))},
  async history(caseId,runId){const tx=db.transaction('events','readonly');const range=IDBKeyRange.bound([caseId,runId,1],[caseId,runId,Number.MAX_SAFE_INTEGER]);return request(tx.objectStore('events').getAll(range))},
  close(){db.close()}
 };
}
