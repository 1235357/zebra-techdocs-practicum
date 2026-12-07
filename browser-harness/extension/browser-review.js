import {inspectAgentResponse} from './agent-response.js';
import {prepareAgentInputs} from './agent-handoff.js';
import {text} from './core.js';
import {reviewedReceipt} from './review-archive.js';
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
// Local caller-entered partial observations. Prior local review is revalidated,
// never mutated or silently replaced; no full coverage or approval is asserted.
export async function buildPartialReview(packet,ids,question,intake,form,prior=null,mode='both'){
 if(intake?.schema!=='structured-intake/v1')throw Error('Import a native draft before recording a partial review.');
 if(!['both','claim','question'].includes(mode)||(!prior&&mode!=='both'))throw Error('Record one claim and question part to start.');
 const input=await prepareAgentInputs(packet,ids,question);
 const result=await inspectAgentResponse(intake,input);
 if(result.status!=='UNAPPROVED_DRAFT')throw Error('No reviewable candidate is present.');
 let annotations=[],parts=[];
 if(prior){
  const checked=await reviewedReceipt(prior);
  await inspectAgentResponse(checked,input);
  if(JSON.stringify(checked.intake)!==JSON.stringify(intake)||checked.claim_review.coverage_asserted!==false||checked.question_coverage.coverage_asserted!==false)throw Error('Prior partial review does not match the native draft.');
  annotations=structuredClone(checked.claim_review.annotations);parts=structuredClone(checked.question_coverage.parts);
 }
 if(mode!=='question'){
  const selected=packet.snapshots.find(s=>s.id===form.snapshotId&&ids.includes(s.id));
  if(!selected||!result.sources.includes(selected.sourceUrl))throw Error('Choose an explicitly selected, cited snapshot.');
  const claim=text(form.claim,'Candidate claim excerpt',8192),excerpt=text(form.excerpt,'Source excerpt',65536),reason=text(form.reason,'Claim rationale',8192);
  if(!['SUPPORTED','CONTRADICTED','INSUFFICIENT'].includes(form.verdict))throw Error('Choose one claim review decision.');
  if(annotations.some(a=>a.claim===claim))throw Error('This exact claim is already recorded. Keep the original review or reimport the native draft to start a new review.');
  annotations.push({claim,url:selected.sourceUrl,verdict:form.verdict,reason,anchor:selected.sectionLocator?.status==='DOM_SECTION_BOUND'?'Observed section label: '+selected.sectionLocator.headingText:'Page-level caller-selected excerpt',excerpt,text_sha256:await hash(selected.excerpt)});
 }
 if(mode!=='claim'){
  const questionExcerpt=text(form.questionExcerpt,'Question excerpt',8192),questionReason=text(form.questionReason,'Question rationale',8192),draftExcerpt=text(form.draftExcerpt,'Response excerpt',8192,false);
  if(!['ADDRESSED','CLARIFICATION','OMITTED'].includes(form.questionStatus))throw Error('Choose one question review decision.');
  if(parts.some(p=>p.question_excerpt===questionExcerpt))throw Error('This exact question part is already recorded. Keep the original review or reimport the native draft to start a new review.');
  parts.push({question_excerpt:questionExcerpt,status:form.questionStatus,draft_excerpt:draftExcerpt,reason:questionReason});
 }
 if(annotations.length>32||parts.length>32)throw Error('A partial review can contain at most 32 claims and 32 question parts.');
 const claim_review={schema:'claim-review/v1',status:annotations.some(a=>a.verdict==='CONTRADICTED')?'REJECT_CONTRADICTED_CLAIM':annotations.some(a=>a.verdict==='INSUFFICIENT')?'RETRIEVE_OR_CLARIFY':'SEMANTIC_REVIEW_INCOMPLETE',
 draft_sha256:intake.projection_sha256,annotations,coverage_asserted:false,coverage_verified:false,semantic_entailment_verified:false,answer_approved:false};
 const question_coverage={schema:'question-coverage/v1',question_sha256:intake.question_sha256,draft_sha256:intake.projection_sha256,model_action:result.action,
 status:parts.some(p=>p.status==='OMITTED')?'INCOMPLETE_QUESTION_COVERAGE':parts.some(p=>p.status==='CLARIFICATION')&&result.action==='ANSWER'?'ACTION_REVIEW_REQUIRED':'QUESTION_DECOMPOSITION_REVIEW_REQUIRED',
 parts,coverage_asserted:false,coverage_verified:false,answer_approved:false,semantic_entailment_verified:false};
 const bundle={schema:'extension-review-bundle/v2',intake:structuredClone(intake),claim_review,question_coverage};
 if(new TextEncoder().encode(JSON.stringify(bundle)).length>524288)throw Error('Detailed receipt exceeds 512 KiB.');
 await inspectAgentResponse(bundle,input);
 return reviewedReceipt(bundle);
}
