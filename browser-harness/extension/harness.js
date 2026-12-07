import {auditFamily} from './result-contract-review.mjs';
import {inventorySummary,THEMES} from './guided-workflow.js';
const clone=structuredClone;
export const ROLES=['Inventory','Theme analysis','Evidence audit','Captured source audit','Report synthesis'];
const TASKS=['inventory','themes','audit','sourceAudit','report'];
export function createRun(goal,rows,sourceScope={status:'NO_CAPTURED_SOURCE',ready:[],conflicts:[]}){
 if(typeof goal!=='string'||!goal.trim()||goal.length>1000)throw Error('Specify a bounded research goal.');
 if(!Array.isArray(rows)||rows.length<1||rows.length>500)throw Error('Choose 1–500 public records.');
 inventorySummary(rows);
 validateScope(sourceScope);
 return {schema:'techdocs-harness-run/v1',id:crypto.randomUUID(),goal,scope:'Embedded public retrospective inventory',status:'QUEUED',rows:clone(rows),sourceScope:clone(sourceScope),tasks:TASKS.map((kind,i)=>({id:crypto.randomUUID(),kind,role:ROLES[i],status:'QUEUED'})),events:[],report:null};
}
function validateScope(s){
 if(!s||!['NO_CAPTURED_SOURCE','CAPTURED_SOURCE_SCOPE','LOCAL_SOURCE_WORKSPACE_UNAVAILABLE'].includes(s.status)||!Array.isArray(s.ready)||!Array.isArray(s.conflicts)||s.ready.length>60||s.conflicts.length>60||s.ready.some(r=>!r||typeof r.digest!=='string'||!r.digest.match(/^[a-f0-9]{64}$/)||!r.evidence)||new Set(s.ready.map(r=>r.digest)).size!==s.ready.length)throw Error('Invalid captured source scope.');
 if(s.ready.length) auditFamily(s.ready.map(r=>r.evidence));
 if(s.status!=='CAPTURED_SOURCE_SCOPE'&&(s.ready.length||s.conflicts.length))throw Error('Invalid source availability state.');
}
export function frozenSourceScope(w){
 const s={status:w.records.length?'CAPTURED_SOURCE_SCOPE':'NO_CAPTURED_SOURCE',ready:w.ready.map(r=>({digest:r.digest,evidence:r.evidence,capturedAt:r.capturedAt})),conflicts:clone(w.conflicts)};validateScope(s);return s;
}
export function auditFrozenSourceScope(s){
 if(!s) return {status:'LEGACY_RUN_SOURCE_SCOPE_NOT_CAPTURED',checks:[],conflicts:[],limitations:['No captured source scope was frozen for this earlier run.']};
 validateScope(s);
 if(!s.ready.length)return {status:s.conflicts.length?'SOURCE_CHANGES_NEED_REVIEW':s.status,checks:[],conflicts:s.conflicts,limitations:['No unique source snapshot admitted for document consistency audit.']};
 const result=auditFamily(s.ready.map(r=>r.evidence));
 return {...result,status:'DOCUMENT_CHECK_COMPLETED',sourceReceipts:s.ready.map(r=>({digest:r.digest,edition:r.evidence.edition,url:r.evidence.url,capturedAt:r.capturedAt})),conflicts:s.conflicts,limitations:['Document observations only; no causal attribution to a developer case, device/API truth or model claim.']};
}
function counts(rows,key){const out={};for(const r of rows){const v=r[key];out[v]=(out[v]||0)+1}return out}
function execute(kind,rows){
 switch(kind){
 case 'inventory':return {cases:rows.length,distinctForumUrls:new Set(rows.map(r=>r['Source URL'])).size,decisions:counts(rows,'Current review decision')};
 case 'themes':return inventorySummary(rows).map(({theme,count,writerCheck,cases})=>({theme,count,writerCheck,caseIds:cases.map(r=>r['Case ID']),decisions:counts(cases,'Current review decision')}));
 case 'audit':{const pages=new Map();for(const r of rows){const url=r['Target TechDocs Page / Section'].split('#')[0];if(!pages.has(url))pages.set(url,[]);pages.get(url).push(r['Case ID'])}return {sourceRecheck:counts(rows,'Current original source recheck'),sharedPages:[...pages].filter(([,v])=>v.length>1).map(([url,ids])=>({url,ids})),retained:rows.filter(r=>r['Current review decision'].includes('Retain')).map(r=>r['Case ID']),unresolved:rows.filter(r=>r['Current review decision'].includes('Verify')).map(r=>r['Case ID'])};}
 case 'report':return null;
 default:throw Error('Unsupported task.');
 }
}
export function recover(run){const r=clone(run);if(r.status==='RUNNING'){r.status='PAUSED';for(const t of r.tasks)if(t.status==='RUNNING')t.status='QUEUED';r.events.push({time:new Date().toISOString(),type:'RECOVERED_PAUSED'});}return r}
export function enqueueAudit(run){const r=clone(run);if(!['PAUSED','QUEUED','COMPLETE'].includes(r.status))throw Error('Pause the run before adding a task.');r.tasks.push({id:crypto.randomUUID(),kind:'audit',role:'Evidence audit',status:'QUEUED'},{id:crypto.randomUUID(),kind:'report',role:'Report synthesis',status:'QUEUED'});r.report=null;r.status='QUEUED';return r;}
export async function step(run,save,executeTask=execute){
 const r=clone(run);if(!['RUNNING','QUEUED'].includes(r.status))return r;
 const t=r.tasks.find(t=>t.status==='QUEUED');if(!t){r.status='COMPLETE';await save(clone(r));return r}
 r.status='RUNNING';t.status='RUNNING';r.events.push({time:new Date().toISOString(),task:t.id,type:'STARTED'});await save(clone(r));
 try{
  if(t.kind==='sourceAudit'){t.output=auditFrozenSourceScope(r.sourceScope);}
  else if(t.kind==='report'){const latest=kind=>r.tasks.filter(x=>x.kind===kind&&x.status==='COMPLETE').at(-1)?.output;
    const inventory=latest('inventory'),themes=latest('themes'),audit=latest('audit'),sourceAudit=latest('sourceAudit')||auditFrozenSourceScope(r.sourceScope);if(!inventory||!themes||!audit)throw Error('Required analysis tasks incomplete.');
    t.output={goal:r.goal,inventory,themes,audit,sourceAudit,conclusion:'Retrospective candidate themes warrant writer review; recurring independent barriers, current source completeness, and model answerability are not established.',limitations:['No fresh model inference.','No human trial.','No independent pattern adjudication.','Existing analyst labels are not automatically discovered patterns.']};r.report=t.output;
  }else t.output=await executeTask(t.kind,r.rows);
  t.status='COMPLETE';r.events.push({time:new Date().toISOString(),task:t.id,type:'COMPLETED'});r.status=r.tasks.some(x=>x.status==='QUEUED')?'RUNNING':'COMPLETE';
 }catch(e){t.status='FAILED';t.error=String(e.message??e).slice(0,500);r.status='FAILED';r.events.push({time:new Date().toISOString(),task:t.id,type:'FAILED'});}
 await save(clone(r));return r;
}
export function pause(run){const r=clone(run);if(r.status==='RUNNING'||r.status==='QUEUED')r.status='PAUSED';return r}
export function resume(run){const r=clone(run);if(r.status!=='PAUSED')throw Error('No paused run.');r.status='QUEUED';return r}
