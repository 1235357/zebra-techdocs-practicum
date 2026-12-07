import {extractContractFromBlocks} from './result-source-intake.mjs';
const EXACT=/^https:\/\/techdocs\.zebra\.com\/datawedge\/\d+-\d+\/guide\/api\/[a-z0-9]+\/?$/;
const MAX_PAGES=8,MAX_BYTES=1500000;
export function normalizeSourceUrls(raw){
 const values=Array.isArray(raw)?raw:String(raw??'').split(/\s+/);const urls=[...new Set(values.filter(Boolean).map(x=>{if(typeof x!=='string'||!EXACT.test(x))throw Error('Only exact-version official DataWedge API pages are accepted');return x.replace(/\/$/,'')+'/'}))];
 if(!urls.length||urls.length>MAX_PAGES)throw Error('Choose one to eight unique official pages per run');return urls;
}
export function staticBlocks(html,url,doc=globalThis.document){
 if(!EXACT.test(url)||typeof html!=='string'||html.length>MAX_BYTES||!doc)throw Error('Invalid public HTML snapshot');
 // A detached template is inert. Never adopt its source nodes into the visible page.
 const t=doc.createElement('template');t.innerHTML=html;
 const title=t.content.querySelector('title')?.textContent?.trim()??'';if(!title)throw Error('Document title missing');
 const nodes=[...t.content.querySelectorAll('h1,h2,h3,h4,p,pre')].filter(e=>!e.closest('nav,header,footer,aside,[hidden],[aria-hidden="true"],script,style,noscript,template')&&!e.closest('[style*="display:none"],[style*="display: none"]'));
 if(nodes.length>4000)throw Error('Too many text blocks');
 const blocks=nodes.map(e=>({tag:e.tagName,text:e.textContent||''}));if(blocks.some(b=>b.text.length>131072)||blocks.reduce((n,b)=>n+b.text.length,0)>1000000)throw Error('Source text limit exceeded');
 const snapshot={url,title,blocks,captureMode:'STATIC_PUBLIC_HTML'};extractContractFromBlocks(snapshot);return snapshot;
}
export async function fetchPublicSource(url,{fetchFn=globalThis.fetch,signal,parse=staticBlocks}={}){
 const [safe]=normalizeSourceUrls([url]);const timeout=AbortSignal.timeout(15000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
 const response=await fetchFn(safe,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:combined});
 if(!response.ok)throw Error('Official source HTTP '+response.status);
 if(response.url&&response.url!==safe)throw Error('Unexpected source URL');
 if(!/^text\/html\b/i.test(response.headers.get('content-type')||''))throw Error('Unexpected source content type');
 if(Number(response.headers.get('content-length')||0)>MAX_BYTES)throw Error('Source response exceeds local bound');
 const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,html='';try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('Source response exceeds local bound')}html+=decoder.decode(value,{stream:true})}html+=decoder.decode()}finally{reader.releaseLock()}
 return parse(html,safe);
}
const now=()=>new Date().toISOString();
export function createSourceQueue(urls){return {schema:'zebra-public-source-queue/v1',id:crypto.randomUUID(),status:'QUEUED',jobs:normalizeSourceUrls(urls).map(url=>({url,state:'QUEUED',digest:null,error:null})),events:[]}}
function record(q,j,state){q.events.push({time:now(),url:j.url,state})}
export function recoverSourceQueue(input){const q=structuredClone(input);if(q.status==='RUNNING'){q.status='PAUSED';for(const j of q.jobs)if(j.state==='FETCHING'){j.state='INTERRUPTED_NOT_REPLAYED';record(q,j,j.state)}}return q}
export async function executeSourceQueue(input,{save,collect,shouldPause=()=>false}){
 let q=structuredClone(input);if(!['QUEUED','PAUSED'].includes(q.status))throw Error('No queued source run');
 q.status='RUNNING';await save(structuredClone(q));
 for(const j of q.jobs){
  if(j.state!=='QUEUED')continue;
  if(shouldPause()){q.status='PAUSED';await save(structuredClone(q));return q}
  j.state='FETCHING';record(q,j,j.state);await save(structuredClone(q));
  try{const receipt=await collect(j.url);if(!receipt?.digest||!receipt?.evidence||receipt.evidence.url!==j.url)throw Error('Invalid source receipt');j.digest=receipt.digest;j.state='CAPTURED'}catch(e){j.state='FAILED';j.error=String(e.message).slice(0,220)}
  record(q,j,j.state);await save(structuredClone(q));
 }
 q.status=q.jobs.every(j=>j.state==='CAPTURED')?'COMPLETE':'COMPLETE_WITH_GAPS';await save(structuredClone(q));return q;
}
