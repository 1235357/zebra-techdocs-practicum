import {setupWalkthrough,replayStatus} from './walkthrough.mjs';
import {setupProjectReview} from './project-ui.mjs';
import {caseCards, experimentState} from './catalog.mjs';
import {CONTEXT, QUESTIONS, DraftStore, validateCatalog, validateRelease, renderText} from './core.mjs';
const $ = id => document.getElementById(id);
const node = (tag,text) => {const n=document.createElement(tag);renderText(n,text);return n;};
// Same-origin static release metadata only; no model, feedback or remote-source requests.
const release=validateRelease(await (await fetch('./release.json',{cache:'no-store'})).json());
validateCatalog(caseCards,experimentState);
const store=new DraftStore(release.demoVersion,'DW-SO-67463829');
const labels={TASK_FIT:'Does this task reflect your users?',CONTEXT_GAP:'Which context should be requested?',EVIDENCE_NEED:'What evidence would help?',NEXT_PRIORITY:'What should we prioritize next?'};
for(const c of caseCards){for(const id of ['case-select','feedback-case']){const o=node('option',c.id);o.value=c.id;$(id).append(o);}const b=node('button',`${c.id}\n${c.taskSummary}`);b.type='button';b.dataset.case=c.id;b.addEventListener('click',()=>select(c.id));$('case-index').append(b);}
function invalidate(){store.invalidate();$('download').disabled=true;renderText($('feedback-preview'),'Preview invalidated. Preview current feedback before downloading.');}
function select(id){store.select(id);$('case-select').value=id;$('feedback-case').value=id;invalidate();renderCase();renderFields();renderText($('feedback-status'),'NOT_SENT · separate local draft for '+id);}
function renderCase(){const c=caseCards.find(c=>c.id===store.caseID);renderText($('case-replay-status'),replayStatus(c.id));for(const [id,v] of [['case-id',c.id],['case-question',c.taskSummary],['case-focus',c.attribution],['expected',c.expected??'Not provided'],['actual',c.actual??'Not provided']])renderText($(id),v);
$('reported').replaceChildren(...CONTEXT.map(k=>{const d=document.createElement('div');d.append(node('dt',k),node('dd',c.reportedContext[k]??'UNKNOWN'));return d;}));$('missing').replaceChildren(...c.missingContext.map(k=>node('li',k)));$('omissions').replaceChildren(...c.collectionOmissions.map(k=>node('li',k)));$('source-link').href=c.sourceURL;renderText($('source-link'),'Open original public question ↗');renderText($('source-meta'),`Source observed: ${c.provenance.sourceObservedAt??'Not provided'}. Observation inherited from the frozen catalog; not rechecked by this preview. Population acceptance: PENDING.`);for(const b of $('case-index').children)b.setAttribute('aria-pressed',String(b.dataset.case===c.id));}
function renderFields(){$('feedback-fields').replaceChildren();const rows=store.entries();for(const q of QUESTIONS){const saved=rows.find(r=>r.question_id===q);const field=document.createElement('fieldset');field.append(node('legend',labels[q]));let answer=null;const checks=[];
if(q==='TASK_FIT'){answer=document.createElement('select');answer.id='task-fit';answer.setAttribute('aria-label',labels[q]);for(const [v,l] of [['','Choose explicitly…'],['FITS','Fits'],['DOES_NOT_FIT','Does not fit'],['UNSURE','Unsure']]){const o=node('option',l);o.value=v;answer.append(o);}answer.value=saved?.answer??'';field.append(answer);}
if(q==='CONTEXT_GAP')for(const k of CONTEXT){const label=document.createElement('label');label.className='check';const check=document.createElement('input');check.type='checkbox';check.value=k;check.checked=saved?.contextFields.includes(k)??false;checks.push(check);label.append(check,node('span',k));field.append(label);}
const label=node('label','Comment (optional, maximum 2,000 Unicode characters)');label.htmlFor='comment-'+q;const comment=document.createElement('textarea');comment.id='comment-'+q;comment.rows=3;comment.value=saved?.comment??'';field.append(label,comment);
const edit=()=>{try{store.edit(q,{answer:q==='TASK_FIT'?(answer.value||null):'NOT_APPLICABLE',contextFields:checks.filter(c=>c.checked).map(c=>c.value),comment:comment.value});invalidate();renderText($('feedback-status'),'Edited locally · NOT_SENT');}catch(e){renderText($('feedback-status'),e.message);}};
comment.addEventListener('input',edit);answer?.addEventListener('change',edit);checks.forEach(c=>c.addEventListener('change',edit));$('feedback-fields').append(field);}}
for(const id of ['case-select','feedback-case'])$(id).addEventListener('change',e=>select(e.target.value));
for(const metric of ['Technical correctness','Citation support','Version fit','Clarification','Uncertainty','Critical error (separate gate)','Latency','Cost','Effect size']){const tr=document.createElement('tr');const th=node('th',metric);th.scope='row';tr.append(th);for(let i=0;i<3;i++)tr.append(node('td','NOT_RUN · null'));$('metrics').append(tr);}
$('feedback-form').addEventListener('submit',e=>{e.preventDefault();try{const x=store.preview();renderText($('feedback-preview'),JSON.stringify(x,null,2)+'\n');$('download').disabled=false;renderText($('feedback-status'),'Preview ready · NOT_SENT. Timestamps come from your browser, not a verified server.');}catch(error){invalidate();renderText($('feedback-status'),error.message);}});
$('download').addEventListener('click',()=>{try{const bytes=store.download();renderText($('feedback-preview'),bytes);const url=URL.createObjectURL(new Blob([bytes],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`zebra-feedback-${store.caseID}-${release.demoVersion}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);renderText($('feedback-status'),'Download requested · NOT_SENT. Check your browser downloads.');}catch(error){invalidate();renderText($('feedback-status'),error.message);}});
$('feedback-form').addEventListener('reset',e=>{e.preventDefault();store.clear();invalidate();renderFields();renderText($('feedback-status'),'Current case draft cleared · NOT_SENT');});
renderText($('release-info'),`v${release.demoVersion} · ${release.releaseStage} · Snapshot ${release.asOf} · No model connected`);select(store.caseID);

setupProjectReview(release.demoVersion);

setupWalkthrough();
