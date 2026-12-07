import {capacityText} from './workspace-capacity.mjs';
import {planLocalResearch} from './local-research-plan.mjs';
import {openModelRunStore} from './model-run-store.mjs';
import {partitionSourceInputs} from './source-batch-admission.mjs';
import {buildWorkspaceCaseBatch} from './workspace-case-builder.mjs';
import {loadWorkspaceBatch,clearWorkspaceBatch} from './campus-review-ui.mjs';
import {openOfficialDocumentStore} from './official-document-store.mjs';
import {openForumAuthorStore} from './forum-author-store.mjs';
import {normalizeForumUrl,fetchPublicForumHtml} from './forum-author-intake.mjs';
import {openSourceStore} from './source-intake-store.mjs';
import {routeAuthorCases} from './forum-case-route.mjs';
const $=id=>document.getElementById(id);let busy=false,workspace=null;
function create(tag,text){const e=document.createElement(tag);e.textContent=text;return e}
function buttons(){$('forum-live').disabled=busy||!$('forum-consent').checked;$('forum-archive').disabled=busy;$('forum-export').disabled=busy||!workspace;$('forum-plan').disabled=busy||!workspace;$('forum-prepare-next').disabled=busy||!workspace;$('forum-prepare-model').disabled=busy||!workspace}
async function refresh(){const a=await openForumAuthorStore();let d,g;try{const w=await a.read();d=await openSourceStore();g=await openOfficialDocumentStore();const official=await d.read(),generic=await g.read(),routes=routeAuthorCases(w.ready,official.ready,generic.ready);workspace={...w,routes};$('forum-results').replaceChildren(create('p',capacityText(w.rows)+' '+w.ready.length+' unique pages · '+w.conflicts.length+' changed source conflicts'));for(const r of routes){const detail=document.createElement('details');detail.append(create('summary',r.title+' · '+r.state.replaceAll('_',' ')));const link=create('a',r.forumUrl);link.href=r.forumUrl;link.target='_blank';link.rel='noopener noreferrer';detail.append(link,create('p','Reported version: '+JSON.stringify(r.versionMentions)),create('p',w.ready.find(a=>a.digest===r.authorDigest).authorQuestion));for(const c of r.candidateSources){const x=create('a','Candidate source '+(c.operation??c.title??c.product)+' '+c.edition);x.href=c.url;x.target='_blank';x.rel='noopener noreferrer';detail.append(x)}$('forum-results').append(detail)}for(const c of w.conflicts)$('forum-results').append(create('p','Changed author source excluded: '+c.url));buttons();return w}finally{a.close();d?.close();g?.close()}}
async function appendInputs(inputs){const a=await openForumAuthorStore();const outcomes=[];try{for(const input of inputs){try{const r=await a.append(input.html,input.url);outcomes.push({url:r.sourceUrl,state:'CAPTURED'})}catch(e){outcomes.push({url:input.url,state:'FAILED',reason:e.message.slice(0,160)})}}}finally{a.close()}return outcomes}
$('forum-consent').addEventListener('change',buttons);
$('forum-archive').addEventListener('change',async()=>{if(busy)return;busy=true;buttons();try{const f=$('forum-archive').files[0];if(!f)return;if(f.size>8*1024*1024)throw Error('Archive selection exceeds local limit');const items=JSON.parse(await f.text());if(!Array.isArray(items)||items.length<1||items.length>8)throw Error('Choose one to eight archive HTML entries');const admitted=partitionSourceInputs(items,normalizeForumUrl,{archive:true});const outcomes=await appendInputs(admitted.accepted);await refresh();for(const x of admitted.rejected)$('forum-results').append(create('p','Archive entry '+x.index+' · excluded: '+x.reason));for(const x of outcomes.filter(x=>x.state==='FAILED'))$('forum-results').append(create('p',x.url+' · failed: '+x.reason));$('forum-status').textContent=outcomes.filter(x=>x.state==='CAPTURED').length+'/'+admitted.total+' archived author pages captured; no replies or data sent.'}catch(e){$('forum-status').textContent='Archive capture blocked: '+e.message}finally{busy=false;buttons()}});
$('forum-live').addEventListener('click',async()=>{if(busy||!$('forum-consent').checked)return;busy=true;buttons();try{const admitted=partitionSourceInputs($('forum-urls').value.split(/\s+/).filter(Boolean),normalizeForumUrl);const urls=admitted.accepted.map(x=>x.url);if(!urls.length){await refresh();for(const x of admitted.rejected)$('forum-results').append(create('p','Entry '+x.index+' · excluded: '+x.reason));$('forum-status').textContent='0/'+admitted.total+' live author pages captured; no requests sent.';return;}if(!chrome.permissions?.request)throw Error('Installed extension permission API unavailable');const permission=await chrome.permissions.request({origins:['https://developer.zebra.com/*']});if(!permission)throw Error('Public forum host access not granted');if(!navigator.locks)throw Error('Exclusive forum collection lock unavailable');let n=0,failures=[];await navigator.locks.request('zebra-forum-collection-v1',{ifAvailable:true},async lock=>{if(!lock)throw Error('Another panel is collecting forum sources');const a=await openForumAuthorStore();try{for(const url of urls){$('forum-status').textContent='Collecting '+url;try{const p=await fetchPublicForumHtml(url);await a.append(p.html,p.url);n++}catch(e){failures.push(url+' · failed: '+e.message)}}}finally{a.close()}});await refresh();for(const x of admitted.rejected)$('forum-results').append(create('p','Entry '+x.index+' · excluded: '+x.reason));for(const f of failures)$('forum-results').append(create('p',f));$('forum-status').textContent=n+'/'+admitted.total+' live author pages captured; review missing sources.'}catch(e){$('forum-status').textContent='Forum collection blocked: '+e.message}finally{busy=false;$('forum-consent').checked=false;buttons()}});
$('forum-refresh').addEventListener('click',()=>refresh().catch(e=>$('forum-status').textContent=e.message));
$('forum-export').addEventListener('click',()=>{if(!workspace)return;const u=URL.createObjectURL(new Blob([JSON.stringify(workspace,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='techdocs-author-only-workspace.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
refresh().catch(e=>$('forum-status').textContent='Local author workspace unavailable: '+e.message);

async function prepareBatch(nextOnly){
 if(busy)return;busy=true;buttons();let a,d,g,m;try{
  clearWorkspaceBatch();
  a=await openForumAuthorStore();d=await openSourceStore();g=await openOfficialDocumentStore();const authors=await a.read(),official=await d.read(),generic=await g.read();
  let excludeForumUrls=new Set();if(nextOnly){m=await openModelRunStore();const prior=await m.list();excludeForumUrls=new Set(prior.flatMap(x=>x.batch.map(c=>c.forum_url)));}
  const r=buildWorkspaceCaseBatch(authors.ready,official.ready,generic.ready,{excludeForumUrls});
  if(!r.batch.length){$('forum-status').textContent=nextOnly?'No unreviewed local case is ready. Prior attempts are not replayed.':'No local author/official source pairs ready for candidate preview.';return}
  loadWorkspaceBatch(r.batch);const counts=r.skipped.reduce((o,x)=>(o[x.reason]=(o[x.reason]||0)+1,o),{});
  $('forum-status').textContent=r.batch.length+' candidates prepared · '+Object.entries(counts).map(([k,v])=>v+' '+k.replaceAll('_',' ').toLowerCase()).join(' · ')+' · no model request sent.';
 }catch(e){$('forum-status').textContent='Model preparation blocked: '+e.message}finally{a?.close();d?.close();g?.close();m?.close();busy=false;buttons()}
}
$('forum-prepare-next').addEventListener('click',()=>prepareBatch(true));
$('forum-prepare-model').addEventListener('click',()=>prepareBatch(false));

$('forum-plan').addEventListener('click',async()=>{
 if(busy)return;busy=true;buttons();let a,d,g,m;try{
  a=await openForumAuthorStore();d=await openSourceStore();g=await openOfficialDocumentStore();m=await openModelRunStore();
  const authors=await a.read(),official=await d.read(),generic=await g.read(),priorRuns=await m.list();
  const plan=planLocalResearch({authors:authors.ready,official:official.ready,generic:generic.ready,priorRuns,conflicts:authors.conflicts});
  $('forum-plan-status').textContent=plan.total+' unique local questions · '+plan.ready+' ready · '+plan.prior+' previously attempted · '+plan.withheld+' withheld · '+plan.batches.length+' planned batch(es). No model request sent.';
  const region=$('forum-plan-results');region.replaceChildren();for(const c of plan.cases){const row=create('p',c.state.replaceAll('_',' ')+(c.batch?' · Batch '+c.batch:'')+' · '+c.url);region.append(row)}
 }catch(e){$('forum-plan-status').textContent='Local coverage plan blocked: '+e.message}finally{a?.close();d?.close();g?.close();m?.close();busy=false;buttons()}
});
