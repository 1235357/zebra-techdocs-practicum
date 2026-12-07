import {openSourceStore} from './source-intake-store.mjs';
import {auditFamily} from './result-contract-review.mjs';
const $=id=>document.getElementById(id);
let active=null, generation=0, sourceWorkspace=null, workspaceGeneration=0;
function el(tag,value){const e=document.createElement(tag);e.textContent=value;return e}
function clear(){active=null;$('results').replaceChildren();$('download').disabled=true;}
function view(input,provenance){
 const audit=auditFamily(input);
 const root=$('results');root.replaceChildren();
 root.append(el('h2',audit.documentMismatchCount+' selected excerpt disagreements'),el('p',audit.distinctOperations+' operation families · '+audit.independentDeveloperCases+' independent developer cases established · runtime NOT_VERIFIED'));
 for(const [i,c] of audit.checks.entries()){
 const d=document.createElement('details');
 d.append(el('summary',c.operation+' · '+c.edition+' · '+c.state.replaceAll('_',' ')));
 const a=el('a','Open versioned official source');a.href=c.url;a.target='_blank';a.rel='noopener noreferrer';
 d.append(a,el('h3','Return statement'),el('p',input[i].returnValueStatement),el('h3','Receiver example'),el('pre',input[i].receiverExample),el('p',c.limitation));
 root.append(d);
 }
 active={provenance,input,audit};$('download').disabled=false;$('status').textContent='Audit complete · source excerpts only; device/API behavior not verified.';
}
async function handle(load,provenance){const id=++generation;clear();$('status').textContent='Reading local evidence…';try{const data=await load();if(id===generation)view(data,provenance)}catch(e){if(id===generation){clear();$('status').textContent='Unable to audit: '+String(e.message).slice(0,200)}}}
$('input').addEventListener('change',()=>{const file=$('input').files[0];if(!file){++generation;clear();$('status').textContent='No evidence loaded.';return}handle(async()=>{if(file.size>10*1024*1024)throw Error('Evidence file exceeds local limit');return JSON.parse(await file.text())},'USER_SELECTED_EXCERPTS_NOT_INDEPENDENTLY_FETCHED')});
$('capture').addEventListener('click',()=>handle(async()=>{if(!globalThis.chrome?.runtime?.sendMessage)throw Error('Capture is available only in the installed extension.');const response=await chrome.runtime.sendMessage({type:'CAPTURE_RESULT_CONTRACT'});if(!response?.ok)throw Error(response?.error||'Capture unavailable');return (await loadWorkspace()).ready.map(r=>r.evidence)},'BROWSER_LOCAL_CAPTURED_SOURCE_AUDIT_NOT_RUNTIME_VERIFIED'));
async function loadWorkspace(){
 const id=++workspaceGeneration;sourceWorkspace=null;$('export-sources').disabled=true;$('source-conflicts').replaceChildren();const store=await openSourceStore();try{const w=await store.read();if(id!==workspaceGeneration)return w;sourceWorkspace=w;$('source-count').textContent=w.records.length+' retained source revisions · '+w.ready.length+' unique source pages ready · '+w.conflicts.length+' changed pages excluded pending review.';for(const c of w.conflicts){const a=el('a','Changed source: '+c.url);a.href=c.url;a.target='_blank';a.rel='noopener noreferrer';const d=el('p',c.digests.length+' retained revisions; not counted until reviewed. ');d.append(a);$('source-conflicts').append(d);}$('export-sources').disabled=w.records.length===0;return w}finally{store.close()}
}
$('saved').addEventListener('click',()=>handle(async()=>{const w=await loadWorkspace();if(!w.ready.length)throw Error('No unique verified source pages ready; changed versions need review.');return w.ready.map(r=>r.evidence)},'BROWSER_LOCAL_CAPTURED_SOURCE_AUDIT_NOT_RUNTIME_VERIFIED'));
$('export-sources').addEventListener('click',()=>{if(!sourceWorkspace)return;const u=URL.createObjectURL(new Blob([JSON.stringify(sourceWorkspace,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='techdocs-captured-source-workspace.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
loadWorkspace().catch(e=>{$('source-count').textContent='Source workspace unavailable: '+e.message});
$('samples').addEventListener('click',()=>handle(async()=>{const response=await fetch('./result-contract-samples.json');if(!response.ok)throw Error('Sample unavailable');return response.json()},'PREVIOUSLY_SELECTED_OFFICIAL_EXCERPTS_NOT_NEW_DISCOVERY'));
$('download').addEventListener('click',()=>{if(!active)return;const u=URL.createObjectURL(new Blob([JSON.stringify(active,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='techdocs-return-field-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
