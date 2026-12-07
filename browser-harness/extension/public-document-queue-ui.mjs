import {createSourceQueue,recoverSourceQueue,executeSourceQueue,fetchPublicSource,normalizeSourceUrls} from './public-document-queue.mjs';
import {openSourceStore} from './source-intake-store.mjs';
import {sameJson} from './json-equivalence.mjs';
const $=id=>document.getElementById(id),key='zebra-public-document-queue-v1';let queue=null,busy=false,pauseRequested=false;
function render(){if(!queue)return;$('source-queue-status').textContent=queue.status+' · '+queue.jobs.filter(j=>j.state==='CAPTURED').length+'/'+queue.jobs.length+' captured';$('source-queue-jobs').replaceChildren();for(const j of queue.jobs){const p=document.createElement('p');const a=document.createElement('a');a.textContent=j.url;a.href=j.url;a.target='_blank';a.rel='noopener noreferrer';p.append(a,document.createTextNode(' · '+j.state+(j.error?' · '+j.error:'')));$('source-queue-jobs').append(p)}$('source-queue-resume').disabled=busy||!['QUEUED','PAUSED'].includes(queue.status);$('source-queue-pause').disabled=!busy;}
async function save(q){await chrome.storage.local.set({[key]:q});const got=(await chrome.storage.local.get(key))[key];if(!sameJson(got,q))throw Error('Source queue write not confirmed');queue=got;render()}
function buttons(){const allow=$('source-queue-consent').checked&&!busy;$('source-queue-start').disabled=!allow;$('source-queue-resume').disabled=!allow||!['QUEUED','PAUSED'].includes(queue?.status);$('source-queue-pause').disabled=!busy;$('source-queue-input').disabled=busy}
async function start(resume){if(busy||!$('source-queue-consent').checked)return;let candidate;try{candidate=resume?queue:createSourceQueue(normalizeSourceUrls($('source-queue-input').value))}catch(e){$('source-queue-status').textContent=e.message;return}
 busy=true;pauseRequested=false;buttons();try{
  if(!chrome.permissions?.request||!navigator.locks)throw Error('Installed extension permission/lock unavailable');
  const allowed=await chrome.permissions.request({origins:['https://techdocs.zebra.com/*']});if(!allowed)throw Error('Public TechDocs access not granted');
  await navigator.locks.request(key,{ifAvailable:true},async lock=>{if(!lock)throw Error('Another panel owns source collection');
   const previous=(await chrome.storage.local.get(key))[key];if(resume){if(!previous||previous.id!==candidate.id)throw Error('Saved queue changed');candidate=recoverSourceQueue(previous)}else if(previous&&['RUNNING','QUEUED','PAUSED'].includes(previous.status))throw Error('An unfinished source queue exists; resume it before creating another.');
   await save(candidate);
   const store=await openSourceStore();try{await executeSourceQueue(candidate,{save,collect:async url=>store.append(await fetchPublicSource(url)),shouldPause:()=>pauseRequested})}finally{store.close()}
  });
 }catch(e){$('source-queue-status').textContent='Collection blocked: '+e.message}finally{busy=false;$('source-queue-consent').checked=false;buttons()}
}
$('source-queue-consent').addEventListener('change',buttons);
$('source-queue-start').addEventListener('click',()=>start(false));
$('source-queue-resume').addEventListener('click',()=>start(true));
$('source-queue-pause').addEventListener('click',()=>{pauseRequested=true;$('source-queue-status').textContent='Pause requested; finishing current public source.'});
(async()=>{try{if(!globalThis.chrome?.storage?.local)return;const q=(await chrome.storage.local.get(key))[key];if(q){queue=q;render();if(q.status==='RUNNING'&&navigator.locks)await navigator.locks.request(key,{ifAvailable:true},async lock=>{if(lock){const latest=(await chrome.storage.local.get(key))[key];if(latest)await save(recoverSourceQueue(latest))}})}}catch(e){$('source-queue-status').textContent='Local source queue unavailable: '+e.message}finally{buttons()}})();
