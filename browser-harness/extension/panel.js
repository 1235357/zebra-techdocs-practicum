import {makeWriterStarter} from './writer-starter.js';
import {inspectReturnFields} from './contract-fields.js';
import {corpus} from './public-capture-corpus.js';
import {parseCaptureCorpus,mergeCaptureCorpora,editionChoices} from './corpus-import.js';
import {findCaptureCandidates} from './capture-discovery.js';
import {requestLocalDraft,explicitReleaseGate} from './connected-agent.js';
import {reviewDispositionDraft} from './review-disposition.js';
import {planArchiveBatches,verifyPlannedBatch} from './batch-plan.js';
import {buildPartialReview} from './browser-review.js';
import {evidenceLabel} from './evidence-label.js';
import {makeExampleAttachment} from './example-attachment.js';
import {suggestLocalEvidence} from './local-retrieval.js';
import {verifyBackup} from './backup-verify.js';
import {digest,snapshot,emptyPacket} from './core.js';
import {buildBatchXlsx} from './batch-xlsx.js';
import {buildBatchExport,buildPublicBatchCsv} from './batch-export.js';
import {reopenCase,reviseCase} from './case-restore.js';
import {buildReviewArchive,openReviewArchive} from './review-archive.js';
import {renderReviewHtml} from './review-html.js';
import {prepareAgentInputs} from './agent-handoff.js';
import {summarizeFamilyArchives} from './pattern-review.js';
import {buildClientExport} from './client-export.js';
import {inspectAgentResponse,formatReviewDisplay} from './agent-response.js';
import {inspectUnknownReview} from './unknown-review.js';
import {inspectLifecycleReview} from './lifecycle-review.js';
const $ = id => document.getElementById(id);
let packet = {snapshots: [], reviews: []};
let busy = false;
const drafts = new Map();
let formSnapshotId = '';
let matchedReceipt=null;
let automaticClarification=null;
let activeWriterStarter=null;
let uncertaintyInspection=null;
let localReview=null;
let reopened=null;
let verifiedClearDigest=null;
const caseFields=['forum-url','feature','section','category','breakdown','pattern'];
const additional = new Set();
function status(value, error = false) { $('status').textContent = value; $('status').className = error ? 'error' : ''; }
async function request(type, input) {
  let result;
  try{result=await chrome.runtime.sendMessage({type,input});}catch(error){
    if(type==='CLEAR_SAVED')throw Error('Clear outcome uncertain: message acknowledgement failed. Reopen and check current saved evidence; do not repeat without a freshly verified matching backup.');
    throw error;
  }
  if (!result?.ok) throw new Error(result?.error || (type==='CLEAR_SAVED'?'Clear outcome uncertain: no operation receipt. Reopen and check current saved evidence; do not repeat without a freshly verified matching backup.':'No operation receipt. Reopen and inspect records before trying again.'));
  return result.data;
}
function selected() { return packet.snapshots.find(s => s.id === $('snapshot-choice').value); }
function updateCaseReadiness(){
 const hasEvidence=!!selected(), hasQuestion=!!$('question').value.trim();
 $('case-readiness').textContent=!hasEvidence?'No evidence selected':!hasQuestion?'Question needed':'Ready for review';
 $('case-readiness').dataset.ready=String(hasEvidence&&hasQuestion);
}
$('case-copy-search').addEventListener('click',()=>{
 const search=$('discovery-question').value.trim();
 if(!search){status('Enter a developer question in Search & collect first.',true);return;}
 if($('question').value.trim()&&$('question').value.trim()!==search){status('Current case already has a different question. Edit it explicitly to avoid mixing cases.',true);return;}
 if(!selected()){status('Select or capture evidence first, then use the search question.',true);return;}
 $('question').value=search;$('question').dispatchEvent(new Event('input'));
 status('Search question copied into this case. No model request has been sent.');
});

function showPartialSource(){
 const item=packet.snapshots.find(s=>s.id===$('partial-source').value);
 $('partial-source-text').textContent=item?.excerpt||'No cited snapshot selected.';
 $('partial-source-meta').textContent=item?item.sourceUrl+' · '+item.captureMethod+' · SHA-256 '+item.sha256:'';
}
function clearWriterStarter(){
 if(activeWriterStarter){
  for(const [id,value] of Object.entries(activeWriterStarter))if($(id).value===value)$(id).value='';
  activeWriterStarter=null;
 }
}
function updateArchiveButton(){
 $('writer-starter').disabled=busy||!selected()||!matchedReceipt;
 const blocked=busy||!selected()||matchedReceipt?.schema!=='extension-review-bundle/v2';$('client-archive').disabled=blocked;$('client-html').disabled=blocked;
 const continuing=!!matchedReceipt&&matchedReceipt===localReview;
 const intake=continuing?matchedReceipt.intake:matchedReceipt;
 const native=!busy&&selected()&&intake?.schema==='structured-intake/v1'&&intake.status==='URL_BOUND_REVIEW_REQUIRED';
 if(!matchedReceipt){
  localReview=null;
  for(const id of ['partial-claim','partial-excerpt','partial-reason','partial-question','partial-draft-excerpt','partial-question-reason']) $(id).value='';
  $('partial-source').replaceChildren();$('partial-verdict').value='INSUFFICIENT';$('partial-question-status').value='OMITTED';
 }
 if(native){
  const previous=$('partial-source').value;
  const selectedIds=[selected().id,...additional];
  const sources=JSON.parse(intake.projection).sources;
  $('partial-source').replaceChildren();
  for(const item of packet.snapshots.filter(s=>selectedIds.includes(s.id)&&sources.includes(s.sourceUrl)))$('partial-source').add(new Option(evidenceLabel(item),item.id));
  if(Array.from($('partial-source').options).some(o=>o.value===previous))$('partial-source').value=previous;
 }
 const ready=!!native&&$('partial-source').options.length>0;
 $('partial-form').querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=!ready);
 $('uncertainty-download').disabled=busy||!uncertaintyInspection;
 $('partial-claim-only').disabled=!ready||!continuing;
 $('partial-question-only').disabled=!ready||!continuing;
 $('partial-state').textContent=busy?'Operation in progress.':ready?(continuing?localReview.claim_review.annotations.length+' claim(s), '+localReview.question_coverage.parts.length+' question part(s) recorded. Append more; full coverage remains unverified.':'Select one cited snapshot and record one claim and question part.'):native?'This draft cites no selected snapshot; claim review unavailable.':matchedReceipt?.schema==='extension-review-bundle/v2'?'Imported detailed review is read-only. Reimport the original native draft to start a new review.':'Import a reviewable native draft first.';
 showPartialSource();
}
function renderEvidence() {
  const evidence = selected();
  if (formSnapshotId !== (evidence?.id || '')) {
    $('suggestions').textContent='';$('example-result').textContent='';$('example-api').value='';
    $('local-agent-consent').checked=false;
    additional.clear(); // require explicit selection of supporting evidence for every primary snapshot
    $('response-display').textContent='';matchedReceipt=null;uncertaintyInspection=null;
    clearWriterStarter();
    if (formSnapshotId) drafts.set(formSnapshotId, {question: $('question').value, proposal: $('proposal').value, reviewer: $('reviewer').value, decision: $('decision').value,automaticClarification,...Object.fromEntries(caseFields.map(id=>[id,$(id).value]))});
    formSnapshotId = evidence?.id || '';
    const draft = drafts.get(formSnapshotId) || {question: '', proposal: '', reviewer: '', decision: 'draft'};
    automaticClarification=draft.automaticClarification??null;
    for (const id of ['question', 'proposal', 'reviewer', 'decision']) $(id).value = draft[id];
    for(const id of caseFields) $(id).value=draft[id] ?? (id==='category'?'Insufficient evidence':id==='section'&&evidence?.sectionLocator?.status==='DOM_SECTION_BOUND'?evidence.sectionLocator.headingText:'');
  }
  $('source-text').textContent = evidence?.excerpt || 'Capture or paste an excerpt to begin.';
  $('source-meta').textContent = evidence ? `${evidence.captureMethod} · ${evidence.sourceTitle}\n${evidence.sourceUrl}\nSHA-256 ${evidence.sha256}${evidence.locatorSanitized ? '\nSanitized locator: query/fragment omitted.' : ''}` : '';
  const locator=evidence?.sectionLocator;
  if(locator)$('source-meta').textContent+='\nObserved section: '+(locator.status==='DOM_SECTION_BOUND'?locator.headingText+' · #'+locator.anchor:'unresolved ('+locator.reason+')')+'; model citations remain page-level.';
  $('save-review').disabled = busy || !evidence;
  $('example-download').disabled=busy||!evidence;$('example-api').disabled=busy||!evidence;
  $('draft-no-change').disabled=busy||!evidence; $('draft-clarify').disabled=busy||!evidence;
  $('agent-export').disabled = busy || !evidence;
  $('agent-run').disabled = busy || !evidence || !$('local-agent-consent').checked;
  $('client-csv').disabled = busy || !evidence; $('client-json').disabled = busy || !evidence; updateArchiveButton();
  $('response-file').disabled = busy || !evidence;
  const extra = $('additional-evidence');
  extra.replaceChildren();
  for (const item of packet.snapshots.filter(s => s.id !== evidence?.id && new URL(s.sourceUrl).hostname === 'techdocs.zebra.com')) {
    const label=document.createElement('label'); label.className='evidence-option';
    const check=document.createElement('input'); check.type='checkbox'; check.dataset.snapshotId=item.id; check.checked=additional.has(item.id); check.disabled=busy;
    check.addEventListener('change',()=>{ clearWriterStarter(); $('local-agent-consent').checked=false; $('agent-run').disabled=true; $('response-display').textContent='';matchedReceipt=null;uncertaintyInspection=null;updateArchiveButton(); if(check.checked){ if(additional.size>=7){check.checked=false;status('Choose at most seven additional snapshots.',true);return;} additional.add(item.id); }else additional.delete(item.id); });
    label.append(check,document.createTextNode(evidenceLabel(item)+' · '+item.sourceUrl)); extra.append(label);
  }
  $('case-primary').textContent=evidence? evidence.sourceTitle : 'None';
  $('case-reviews').textContent=String(packet.reviews.filter(r=>r.snapshotId===evidence?.id).length);
  updateCaseReadiness();
  $('review-count').textContent = `${packet.reviews.filter(r => r.snapshotId === evidence?.id).length} reviews of this snapshot. ${packet.reviews.length} total.`;
  $('saved-reviews').replaceChildren();
  for (const r of packet.reviews.filter(r => r.snapshotId === evidence?.id)) {
    const entry = document.createElement('pre');entry.tabIndex=0;entry.setAttribute('aria-label','Saved review details');
    entry.textContent = `${r.decision} · ${r.reviewerLabel} (self-entered)\n${r.reviewedAt}\nQuestion: ${r.question}\nProposal: ${r.proposedEdit}`;
    $('saved-reviews').append(entry);
  }
}
function render(next, newest = false) {
  const previous = $('snapshot-choice').value;
  packet = next;
  const choice = $('snapshot-choice'); choice.replaceChildren();
  if (!packet.snapshots.length) { const o = new Option('No evidence yet', ''); choice.add(o); }
  for (const s of packet.snapshots) choice.add(new Option(`${s.captureMethod} · ${evidenceLabel(s)}`, s.id));
  if (newest) choice.value = packet.snapshots.at(-1)?.id || '';
  else if (packet.snapshots.some(s => s.id === previous)) choice.value = previous;
  renderEvidence();
}
async function operation(fn) {
  if (busy) return;
  const prior=document.activeElement;
  const focusId=prior?.id;const focusSnapshot=prior?.dataset?.snapshotId;
  busy = true; document.querySelectorAll('button, input, textarea, select').forEach(b => b.disabled = true);
  try { await fn(); } catch (e) { status(e.message, true); }
  finally {
    busy=false;
    document.querySelectorAll('button, input, textarea, select').forEach(b=>b.disabled=false);
    renderEvidence();
    $('clear-saved').disabled=!verifiedClearDigest||$('clear-confirm').value!=='CLEAR SAVED EVIDENCE';
    for(const id of ['reopen-action','reopen-feature','reopen-category','reopen-breakdown','reopen-pattern','reopen-export'])$(id).disabled=!reopened;
    const target=focusId?$(focusId):focusSnapshot?Array.from(document.querySelectorAll('[data-snapshot-id]')).find(e=>e.dataset.snapshotId===focusSnapshot):prior;
    if(target?.isConnected&&!target.disabled&&document.activeElement===document.body)target.focus({preventScroll:true});
  }
}
for(const [id,kind] of [['draft-no-change','NO_CHANGE'],['draft-clarify','EVIDENCE_GAP']]) $(id).addEventListener('click',()=>{
  try {
    if(!selected())throw Error('Choose evidence first.');
    const draft=reviewDispositionDraft(kind,$('proposal').value);
    $('proposal').value=draft.action;$('category').value=draft.category;
    status('Draft template inserted. Replace the placeholder with evidence and rationale before export. No approval.');
    $('proposal').focus();
  }catch(error){status(error.message,true);}
});
$('capture').addEventListener('click', () => operation(async () => {
  render(await request('CAPTURE'), true); status('Selected excerpt saved and read back locally. It is not independently source-verified.');
}));
$('paste-form').addEventListener('submit', event => {event.preventDefault(); operation(async () => {
  render(await request('PASTE', {sourceUrl: $('source-url').value, sourceTitle: $('source-title').value, excerpt: $('excerpt').value}), true);
  status('Manual-paste snapshot saved and read back locally. No source page was fetched.');
});});
$('review-form').addEventListener('submit', event => {event.preventDefault(); operation(async () => {
  const evidence = selected(); if (!evidence) throw new Error('Choose an evidence snapshot first.');
  render(await request('REVIEW', {snapshotId: evidence.id, question: $('question').value, proposedEdit: $('proposal').value,
    reviewerLabel: $('reviewer').value, decision: $('decision').value}));
  status('Separate review saved and read back. Reviewer identity and technical correctness are not authenticated.');
});});
$('snapshot-choice').addEventListener('change', () => { $('response-display').textContent='';matchedReceipt=null;uncertaintyInspection=null; renderEvidence(); status(selected()?'Primary evidence selected. Confirm the case question before analysis.':'No primary evidence selected.'); });
$('question').addEventListener('input', () => { clearWriterStarter(); if(automaticClarification&&automaticClarification.snapshotId===selected()?.id&&automaticClarification.question!==$('question').value){if($('proposal').value===automaticClarification.proposal)$('proposal').value='';automaticClarification=null;} updateCaseReadiness(); $('local-agent-consent').checked=false; $('agent-run').disabled=true; $('suggestions').textContent=''; $('response-display').textContent='';matchedReceipt=null;uncertaintyInspection=null;updateArchiveButton(); });
$('forum-url').addEventListener('input', () => { clearWriterStarter(); $('response-display').textContent='';matchedReceipt=null;uncertaintyInspection=null;updateArchiveButton(); });
$('export').addEventListener('click', () => operation(async () => {
  const value = await request('EXPORT');
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], {type: 'application/json'}));
  const a = document.createElement('a'); a.href = url; a.download = `zebra-evidence-${new Date().toISOString().slice(0,10)}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  status('Download requested. Check your browser downloads to confirm the file was saved.');
}));
$('agent-export').addEventListener('click', () => operation(async () => {
  const evidence = selected(); if (!evidence) throw new Error('Choose an evidence snapshot first.');
  const saved = await request('LIST'); // read/validate saved data, not unsaved provenance
  const ids=[evidence.id,...Array.from(additional).filter(id=>id!==evidence.id)];
  const value = await prepareAgentInputs(saved, ids, $('question').value);
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], {type:'application/json'}));
  const a=document.createElement('a'); a.href=url; a.download='cs496-agent-input.json'; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),30000);
  status('Agent input prepared locally. No model call, upload or approval occurred.');
}));
$('local-agent-pairing').addEventListener('input',()=>{$('local-agent-consent').checked=false;$('agent-run').disabled=true;});
$('local-agent-consent').addEventListener('change',()=>{ $('agent-run').disabled=busy||!selected()||!$('local-agent-consent').checked; });
$('agent-run').addEventListener('click',()=>operation(async()=>{
  if(!$('local-agent-consent').checked)throw Error('Authorize this request first.');
  $('local-agent-consent').checked=false;
  clearWriterStarter();
  matchedReceipt=null;uncertaintyInspection=null;$('response-display').textContent='';updateArchiveButton();
  const evidence=selected();if(!evidence)throw Error('Choose evidence first.');
  const saved=await request('LIST');
  const ids=[evidence.id,...Array.from(additional).filter(id=>id!==evidence.id)];
  const input=await prepareAgentInputs(saved,ids,$('question').value);
  const gate=explicitReleaseGate(input);
  if(gate){
    $('response-display').textContent='Agent next step: CLARIFY\n'+gate.question+'\nThe exact installed release is explicitly unresolved. Do not infer feature support.\n\nMODEL_NOT_RUN · No request sent. No model receipt or approval.';
    if(!$('proposal').value.trim()){$('proposal').value=gate.question;automaticClarification={snapshotId:evidence.id,question:$('question').value,proposal:gate.question};}
    status('Clarify the installed release first. No model request was sent.');
    return;
  }
  status('Requesting one local Agent draft; do not repeat if outcome unknown.');
  const {candidate,result}=await requestLocalDraft(input,{pairingCode:$('local-agent-pairing').value});
  matchedReceipt=candidate;
  $('response-display').textContent=formatReviewDisplay(result);
  status('Connected Agent receipt matched. Maintainer review required; no approval.');
}));
$('response-file').addEventListener('change', () => operation(async () => {
  const file=$('response-file').files?.[0]; clearWriterStarter(); $('response-display').textContent='';matchedReceipt=null;uncertaintyInspection=null;updateArchiveButton();
  try {
    if(!file || file.size>524288) throw new Error('Choose one result JSON file no larger than 512 KiB.');
    const evidence=selected(); if(!evidence) throw new Error('Choose the same evidence used for the request.');
    const saved=await request('LIST');
    const ids=[evidence.id,...Array.from(additional).filter(id=>id!==evidence.id)];
    const input=await prepareAgentInputs(saved,ids,$('question').value);
    const raw=await file.text(); const candidate=JSON.parse(raw);
    if(candidate?.schema==='lifecycle-review-inspection/v1'){
      const review=await inspectLifecycleReview(candidate,input);
      $('response-display').textContent=['Version lifecycle: '+review.route, review.reason,'Documented event: '+(review.documentedEvent??'not established'),'Caller-attested assertions bound to selected excerpts; not authenticated, not approved.','Inspection only: not associated with case exports.',...(review.sources??[])].join('\n');
      status('Lifecycle inspection matched; no model receipt associated.');
      return;
    }
    if(candidate?.schema==='uncertainty-review-inspection/v1'){
      if(Object.keys(candidate).sort().join(',')!=='intake,schema,uncertainty_review')throw Error('Invalid uncertainty inspection bundle.');
      const review=await inspectUnknownReview(candidate.intake,input,candidate.uncertainty_review);
      const draft=await inspectAgentResponse(candidate.intake,input);
      // Do not associate this diagnostic bundle with export until archive support is reviewed.
      uncertaintyInspection={raw,candidate};
      $('response-display').textContent=[formatReviewDisplay(draft),'Uncertainty review: '+review.status,'Read-only caller assertions; not authenticated or approved.',...review.assertions.flatMap(a=>[a.verdict+': '+a.claim,'Evidence: '+a.excerpt,'Source: '+a.url,'Reason: '+a.reason]),'Inspection only: not carried into case/model-result exports. Download the matched review separately.'].join('\n');
      status('Uncertainty review inspection matched; no model receipt associated with an export.');
      return;
    }
    const result=await inspectAgentResponse(candidate,input);
    matchedReceipt=candidate;
    $('response-display').textContent=formatReviewDisplay(result);
    status('Matched local receipt; hashes do not establish source truth or authenticate the backend.');
  } finally { $('response-file').value=''; }
}));
$('writer-starter').addEventListener('click',()=>operation(async()=>{
 const evidence=selected();if(!matchedReceipt||!evidence)throw Error('First obtain a matched model draft.');
 const saved=await request('LIST');
 const ids=[evidence.id,...Array.from(additional).filter(id=>id!==evidence.id)];
 const input=await prepareAgentInputs(saved,ids,$('question').value);
 const result=await inspectAgentResponse(matchedReceipt,input);
 const starter=makeWriterStarter(result);
 activeWriterStarter=activeWriterStarter||{};
 let added=0;
 for(const [id,value] of Object.entries(starter))if(!$(id).value.trim()){$(id).value=value;activeWriterStarter[id]=value;added++;}
 status(added?added+' empty writer review fields populated; classification, verification and export still require review.':'Existing review text retained; no fields overwritten.');
}));
$('uncertainty-download').addEventListener('click',()=>operation(async()=>{
 const inspection=uncertaintyInspection; const evidence=selected(); if(!inspection||!evidence)throw Error('Import a matching uncertainty review first.');
 const saved=await request('LIST'); const ids=[evidence.id,...Array.from(additional).filter(id=>id!==evidence.id)];const input=await prepareAgentInputs(saved,ids,$('question').value);
 await inspectUnknownReview(inspection.candidate.intake,input,inspection.candidate.uncertainty_review);
 const url=URL.createObjectURL(new Blob([inspection.raw],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='zebra-uncertainty-review-UNAPPROVED.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 status('Matched uncertainty review download requested; original bytes retained for separate review. No answer or publication approval.');
}));
$('partial-source').addEventListener('change',showPartialSource);
$('partial-form').addEventListener('submit',event=>{event.preventDefault();const mode=event.submitter?.id==='partial-claim-only'?'claim':event.submitter?.id==='partial-question-only'?'question':'both';operation(async()=>{
 const evidence=selected();if(!evidence)throw Error('Choose evidence first.');
 const saved=await request('LIST');
 const ids=[evidence.id,...Array.from(additional).filter(id=>id!==evidence.id)];
 const form={snapshotId:$('partial-source').value,claim:$('partial-claim').value,excerpt:$('partial-excerpt').value,verdict:$('partial-verdict').value,reason:$('partial-reason').value,questionExcerpt:$('partial-question').value,questionStatus:$('partial-question-status').value,draftExcerpt:$('partial-draft-excerpt').value,questionReason:$('partial-question-reason').value};
 const prior=matchedReceipt===localReview?localReview:null;
 const bundle=await buildPartialReview(saved,ids,$('question').value,prior?prior.intake:matchedReceipt,form,prior,mode);
 const input=await prepareAgentInputs(saved,ids,$('question').value);
 const result=await inspectAgentResponse(bundle,input);
 matchedReceipt=bundle;localReview=bundle;
 if(mode!=='question'){for(const id of ['partial-claim','partial-excerpt','partial-reason'])$(id).value='';$('partial-verdict').value='INSUFFICIENT';}
 if(mode!=='claim'){for(const id of ['partial-question','partial-draft-excerpt','partial-question-reason'])$(id).value='';$('partial-question-status').value='OMITTED';}
 $('response-display').textContent=formatReviewDisplay(result);
 status('Partial caller review recorded locally. Full claim and question coverage remains unverified; no approval.');
});});
async function exportClient(kind){
  const evidence=selected();if(!evidence)throw new Error('Choose evidence first.');
  const saved=await request('LIST');
  const ids=[evidence.id,...Array.from(additional).filter(id=>id!==evidence.id)];
  const result=await buildClientExport(saved,ids,{question:$('question').value,forumUrl:$('forum-url').value,feature:$('feature').value,section:$('section').value,category:$('category').value,breakdown:$('breakdown').value,action:$('proposal').value,pattern:$('pattern').value},matchedReceipt);
  const csv=kind==='csv';
  const html=kind==='html';
  const archive=kind==='archive'||html;
  const payload=archive?await buildReviewArchive(result,matchedReceipt):result;
  const htmlText=html?await renderReviewHtml(payload):null;
  const blob=new Blob([html?htmlText:csv?result.csv:JSON.stringify(payload,null,2)+'\n'],{type:html?'text/html;charset=utf-8':csv?'text/csv;charset=utf-8':'application/json'});
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=result.caseId+'-'+result.revisionId+(html?'-REVIEW-DRAFT.html':archive?'-REVIEW-ARCHIVE-DRAFT.json':'-DRAFT.'+kind);document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  status(html?'Offline draft review HTML download requested. Keep the original archive for replay.':archive?'Detailed review archive download requested; confirm it in browser downloads. No answer or publication approval.':'Draft customer-review download requested; confirm it in browser downloads. No answer or publication approval.');
}
$('client-form').addEventListener('submit',event=>{event.preventDefault();operation(()=>exportClient('csv'));});
$('client-json').addEventListener('click',()=>operation(()=>exportClient('json')));
$('client-archive').addEventListener('click',()=>operation(()=>exportClient('archive')));
$('client-html').addEventListener('click',()=>operation(()=>exportClient('html')));
$('reopen-file').addEventListener('change',()=>operation(async()=>{
  reopened=null;$('reopen-summary').textContent='';for(const key of ['action','feature','category','breakdown','pattern'])$('reopen-'+key).value='';
  const file=$('reopen-file').files?.[0];
  try {
    if(!file||file.size>5*1024*1024)throw new Error('Choose one saved case JSON no larger than 5 MiB.');
    const value=JSON.parse(await file.text());
    const candidate=value?.schema==='zebra-portable-review/v1'?await openReviewArchive(value):await reopenCase(value);
    reopened=candidate;for(const key of ['action','feature','category','breakdown','pattern'])$('reopen-'+key).value=candidate.form[key];
    $('reopen-summary').textContent=JSON.stringify({caseId:candidate.caseId,originalRevisionId:candidate.originalRevisionId,fields:candidate.form,sources:candidate.packet.snapshots.map(s=>({url:s.sourceUrl,excerpt:s.excerpt,sha256:s.sha256})),modelHistory:candidate.priorModelSummary,replayedHistoricalReview:candidate.replayedHistoricalReview?formatReviewDisplay(candidate.replayedHistoricalReview):null},null,2);
    status('Saved case integrity matched locally. Source truth, author identity, and model results are not authenticated.');
  } finally {$('reopen-file').value='';}
}));
$('reopen-form').addEventListener('submit',event=>{event.preventDefault();operation(async()=>{
  if(!reopened)throw new Error('Open a saved case first.');
  const result=await reviseCase(reopened,$('reopen-action').value,Object.fromEntries(['feature','category','breakdown','pattern'].map(k=>[k,$('reopen-'+k).value])));
  const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=result.caseId+'-'+result.revisionId+'-DRAFT.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  status('Revised case download requested. Check browser downloads. Prior model summary is not carried forward.');
});});
for(const id of ['family-label','family-files']) $(id).addEventListener('input',()=>{$('family-result').textContent='';});
$('pattern-family-form').addEventListener('submit',event=>{event.preventDefault();$('family-result').textContent='';operation(async()=>{
  const files=Array.from($('family-files').files||[]);
  if(files.length<1||files.length>50||files.reduce((a,f)=>a+f.size,0)>5*1024*1024)throw new Error('Choose up to 50 case JSON files totaling at most 5 MiB.');
  const records=[];for(const f of files)records.push(JSON.parse(await f.text()));
  const summary=await summarizeFamilyArchives(records,$('family-label').value);
  $('family-result').textContent=JSON.stringify(summary,null,2);
  const uri=URL.createObjectURL(new Blob([JSON.stringify(summary,null,2)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');link.href=uri;link.download='zebra-family-review-DRAFT.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),30000);
  status('Family review draft download requested. Confirm in browser downloads. Distinct sources are not independent barriers.');
});});
$('archive-plan-files').addEventListener('change',()=>{$('archive-plan-result').textContent='';});
$('archive-plan-form').addEventListener('submit',event=>{event.preventDefault();operation(async()=>{
 $('archive-plan-result').textContent='';
 try{
   const plan=await planArchiveBatches(Array.from($('archive-plan-files').files||[]));
   const uri=URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)+'\n'],{type:'application/json'}));
   const link=document.createElement('a');link.href=uri;link.download='zebra-offline-review-batch-plan.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),30000);
   $('archive-plan-result').textContent=plan.uniqueCases+' unique draft cases in '+plan.batches.length+' planned batches; '+plan.duplicateInputs+' identical copies omitted. No browser records changed.';
 }catch(error){$('archive-plan-result').textContent=error.message;throw error;}
});});
for(const id of ['batch-files','batch-plan-input','batch-plan-number'])$(id).addEventListener('change',()=>{$('batch-result').textContent='';});
async function exportBatch(kind){
  $('batch-result').textContent='';
  const files=Array.from($('batch-files').files||[]);
  try{
  if(files.length<1||files.length>50||files.reduce((n,f)=>n+f.size,0)>5*1024*1024)throw Error('Choose 1–50 case or archive files totaling at most 5 MiB.');
  const planFile=$('batch-plan-input').files?.[0];
  let planCheck=null;
  if(planFile){
    if(planFile.size<1||planFile.size>2*1024*1024)throw Error('Choose a plan JSON no larger than 2 MiB.');
    const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await planFile.arrayBuffer());
    planCheck=await verifyPlannedBatch(JSON.parse(raw),$('batch-plan-number').valueAsNumber,files);
  }
  const records=[];for(const file of files)records.push(JSON.parse(await file.text()));
  const publicPresentation=$('public-presentation').checked;
  const result=kind==='xlsx'?await buildBatchXlsx(records,{publicPresentation}):kind==='csv'&&publicPresentation?await buildPublicBatchCsv(records):await buildBatchExport(records);
  const mime=kind==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':kind==='csv'?'text/csv;charset=utf-8':'application/json';
  const url=URL.createObjectURL(new Blob([kind==='xlsx'?result.bytes:kind==='csv'?result.csv:JSON.stringify(result,null,2)+'\n'],{type:mime}));
  const link=document.createElement('a');link.href=url;link.download=(kind!=='json'&&publicPresentation?'zebra-public-case-table-DRAFT.':'zebra-client-table-DRAFT.')+kind;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  $('batch-result').textContent=result.caseCount+' unique draft cases; '+(files.length-result.caseCount)+' duplicate case records omitted. Keep the original evidence JSON or archive files.';
  if(planCheck)$('batch-result').textContent+=' Selected files exactly matched supplied batch '+planCheck.number+' (not source authenticity or approval).';
  status('Consolidated draft download requested. Verify your browser downloads; no approval occurred.');
  }catch(error){
    const indices=error.conflictIndices;
    if(Array.isArray(indices)&&indices.length===2&&indices.every(i=>Number.isInteger(i)&&i>=0&&i<files.length)){
      const names=indices.map(i=>'#'+(i+1)+' '+files[i].name).join(' / ');
      const detail=error.message+' Conflicting selections: '+names+'.';
      $('batch-result').textContent=detail;throw Error(detail);
    }
    $('batch-result').textContent=error.message;throw error;
  }
}
$('batch-form').addEventListener('submit',event=>{event.preventDefault();operation(()=>exportBatch('csv'));});
$('batch-json').addEventListener('click',()=>operation(()=>exportBatch('json')));
$('batch-xlsx').addEventListener('click',()=>operation(()=>exportBatch('xlsx')));
operation(async () => {render(await request('LIST')); status(`${packet.snapshots.length} snapshots loaded locally. No model calls or uploads.`);});

$('backup-file').addEventListener('change',()=>operation(async()=>{
  $('backup-result').textContent='';verifiedClearDigest=null;$('clear-confirm').value='';
  const file=$('backup-file').files[0];
  if(!file)return;
  if(file.size>48*1024*1024)throw Error('Backup exceeds supported file size.');
  const current=await request('LIST');const result=await verifyBackup(await file.text(),current);
  if(result.identical)verifiedClearDigest=await digest(current);
  $('backup-result').textContent=(result.identical?'Matches current saved records.':'Does not match current saved records; retain current data.')+' '+result.snapshotCount+' snapshots; '+result.reviewCount+' reviews. Packet SHA-256 '+result.packetSha256+'. No records changed.';
}));
$('clear-confirm').addEventListener('input',()=>{$('clear-saved').disabled=busy||!verifiedClearDigest||$('clear-confirm').value!=='CLEAR SAVED EVIDENCE';});
$('clear-saved').addEventListener('click',()=>operation(async()=>{
 if(!verifiedClearDigest)throw Error('Verify a matching exported backup first.');
 const expectedDigest=verifiedClearDigest,phrase=$('clear-confirm').value;
 verifiedClearDigest=null;$('clear-confirm').value='';$('backup-file').value='';
 $('backup-result').textContent='Verification consumed. Check the operation result.';
 render(await request('CLEAR_SAVED',{expectedDigest,phrase}));
 status('Saved evidence and review packet cleared and read back. Exported files and unsaved fields are not removed.');
}));


$('suggest-evidence').addEventListener('click',()=>operation(async()=>{
 const evidence=selected();
 const latest=await request('LIST');
 const result=await suggestLocalEvidence(latest,evidence?.id,$('question').value);
 $('suggestions').textContent=result.length?result.map(r=>evidenceLabel(latest.snapshots.find(s=>s.id===r.id))+' · '+r.url+' · matching terms: '+r.matchedTerms.join(', ')+(r.exampleCandidate?' · exact identifier + example cue (review complete code)': '')+(r.alternateSnapshotIds.length?' · same URL/text alternate snapshot IDs: '+r.alternateSnapshotIds.join(', '):'')).join('\n')+'\nSuggestions only. Review and select evidence manually.':'No matching local same-edition excerpts. Capture more relevant evidence or clarify version.';
}));

$('example-form').addEventListener('submit',event=>{event.preventDefault();operation(async()=>{
 $('example-result').textContent='';
 const ev=selected();const bundle=await makeExampleAttachment(await request('LIST'),ev?.id,$('example-api').value);
 const uri=URL.createObjectURL(new Blob([JSON.stringify(bundle,null,2)+'\n'],{type:'application/json'}));
 const link=document.createElement('a');link.href=uri;link.download=bundle.snapshot_id+'-EXAMPLE-EVIDENCE-NOT-REVIEWED.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),30000);
 $('example-result').textContent='Download requested: '+bundle.document_family+' '+bundle.document_edition+' · exact quote SHA-256 '+bundle.exact_span.sha256+' · not runnable or approved.';
});});

$('refresh-evidence').addEventListener('click',()=>operation(async()=>{render(await request('LIST'));status('Saved evidence refreshed. Check the snapshot list before repeating a capture.');}));
chrome.storage.onChanged?.addListener((changes,area)=>{
 if(area==='local'&&changes.packet&&!busy)operation(async()=>{render(await request('LIST'));status('Saved evidence changed. Check the snapshot list.');});
});

let activeCorpus=corpus;
function clearDiscovery(){ $('discovery-results').replaceChildren(); }
function selectedDiscoveryEdition(){
 const v=$('discovery-edition').value;
 if(v==='15.0')return ['datawedge','15.0'];
 if(v==='emdk14')return ['emdk-for-android','14.0'];
 if(v.includes('|'))return v.split('|');
 return ['',''];
}
$('corpus-file').addEventListener('change',()=>operation(async()=>{
 const f=$('corpus-file').files?.[0];clearDiscovery();activeCorpus=corpus;
 const select=$('discovery-edition');for(const o of [...select.options])if(o.dataset.imported==='yes')o.remove();select.value='';
 $('corpus-state').textContent='Built-in corpus only. Import not active.';
 if(!f)return;
 if(f.size>2*1024*1024)throw Error('Local corpus exceeds 2 MiB.');
 const parsed=parseCaptureCorpus(await f.text());activeCorpus=mergeCaptureCorpora(corpus,parsed);
 for(const item of editionChoices(activeCorpus)){
  if(item.product==='datawedge'&&item.edition==='15.0'||item.product==='emdk-for-android'&&item.edition==='14.0')continue;
  const opt=document.createElement('option');opt.value=item.product+'|'+item.edition;opt.textContent=item.product+' '+item.edition;opt.dataset.imported='yes';select.append(opt);
 }
 $('corpus-state').textContent='Local corpus active: '+activeCorpus.rows.length+' candidate passages; no network call. Imported capture identities are not independently verified.';
 status('Historical corpus loaded for discovery. Confirm source and applicable release before using a passage.');
}));
$('discovery-question').addEventListener('input',clearDiscovery);
$('discovery-edition').addEventListener('change',clearDiscovery);
$('discovery-run').addEventListener('click',()=>operation(async()=>{
 const question=$('discovery-question').value;
 const edition=$('discovery-edition').value;
 const [product,version]=selectedDiscoveryEdition();
 const result=findCaptureCandidates(question,product,version,activeCorpus);
 clearDiscovery();
 const summary=document.createElement('p');summary.textContent=result.reason;$('discovery-results').append(summary);
 if(result.route==='REVIEW_CONFLICT'){
 const guidance=document.createElement('p');guidance.textContent='Writer review: '+result.writer_action;$('discovery-results').append(guidance);
 for(const kind of ['json','csv']){
  const download=document.createElement('button');download.type='button';download.textContent='Download unapproved conflict '+kind.toUpperCase();
  download.addEventListener('click',()=>operation(async()=>{
   if(question!==$('discovery-question').value||edition!==$('discovery-edition').value)throw Error('Search context changed; run search again.');
   const snapshots=await Promise.all(result.candidates.map(row=>snapshot({sourceUrl:row.url,sourceTitle:row.title+' [historical capture '+row.capture_sha256.slice(0,16)+']',excerpt:row.excerpt,captureMethod:'manual-paste'})));
   const temp={...emptyPacket(),snapshots};
   const candidate=await buildClientExport(temp,snapshots.map(x=>x.id),{question,forumUrl:'',feature:result.review.feature,section:result.review.section,category:result.review.category,breakdown:result.review.breakdown,action:result.writer_action,pattern:result.review.pattern});
   const payload=kind==='csv'?candidate.csv:JSON.stringify(candidate,null,2)+'\n';const url=URL.createObjectURL(new Blob([payload],{type:kind==='csv'?'text/csv;charset=utf-8':'application/json'}));const a=document.createElement('a');a.href=url;a.download=candidate.caseId+'-CONFLICT-DRAFT.'+kind;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   status('Conflict review export requested, with both source excerpts in JSON. No model call or approval.');
  }));$('discovery-results').append(download);
 }
}
 for(const row of result.candidates){
  const item=document.createElement('section');
  const title=document.createElement('h3');title.textContent=row.title+' — '+row.heading;item.append(title);
  const link=document.createElement('a');link.href=row.anchor?row.url+'#'+row.anchor:row.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=row.url;item.append(link);
  const meta=document.createElement('p');meta.className='muted';meta.textContent='Historical '+row.source_kind+' · capture SHA-256 '+row.capture_sha256;item.append(meta);
  const excerpt=document.createElement('pre');excerpt.textContent=row.excerpt;excerpt.tabIndex=0;item.append(excerpt);
  const use=document.createElement('button');use.type='button';use.textContent='Use this reviewed historical excerpt';
  if(result.route==='REVIEW_CONFLICT'){const note=document.createElement('p');note.textContent='Conflict evidence — inspect both passages together; not available for one-excerpt model generation.';item.append(note);$('discovery-results').append(item);continue;}
  use.addEventListener('click',()=>operation(async()=>{
   if(question!==$('discovery-question').value||edition!==$('discovery-edition').value)throw Error('Search context changed; run search again.');
   render(await request('PASTE',{sourceUrl:row.url,sourceTitle:row.title+' [historical capture '+row.capture_sha256.slice(0,16)+']',excerpt:row.excerpt}),true);
   if(!$('question').value.trim()||$('question').value.trim()===question.trim()){
    $('question').value=question;$('question').dispatchEvent(new Event('input'));
   }else{
    status('Historical excerpt saved. This source already has a different case question; inspect it before changing it.',true);return;
   }
   status('Historical excerpt saved locally. Confirm current official page and applicable release before model use.');
  }));
  item.append(use);$('discovery-results').append(item);
 }
 status(result.route==='REVIEW_CANDIDATES'?'Candidate passages found. Review a passage before use.':result.reason);
}));

// No network, storage, or publication operation; operator-reviewed field lists only.
const contractForm=$('contract-fields-form'), contractResult=$('contract-fields-result');
const splitFields=s=>s.split(/[\n,]/).map(x=>x.trim()).filter(Boolean);
contractForm.addEventListener('input',()=>{contractResult.textContent='Inputs changed. Compare again.';});
contractForm.addEventListener('submit',event=>{
 event.preventDefault();
 contractResult.textContent='';
 try{
   const r=inspectReturnFields({return_name:$('contract-return-name').value,receiver_name:$('contract-receiver-name').value,listed_fields:splitFields($('contract-listed').value),example_reads:splitFields($('contract-reads').value)});
   contractResult.textContent='Response identifiers: '+(r.identifierMatch?'match':'do not match')+'\nExample fields omitted from the list: '+(r.missingExampleFields.join(', ')||'none in supplied fields')+'\n'+(r.status==='REVIEW_DOCUMENT_CONTRACT'?'Review the original document with engineering.':'No conflict in supplied fields.')+'\n'+r.warning;
 }catch(e){contractResult.textContent='Cannot assess: '+e.message;}
});
