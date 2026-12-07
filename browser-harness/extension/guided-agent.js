import {emptyPacket,validatePacket,digest} from './core.js';
import {documentEdition} from './client-export.js';
import {prepareAgentInputs} from './agent-handoff.js';
import {explicitReleaseGate,requestLocalDraft} from './connected-agent.js';
import {inspectAgentResponse} from './agent-response.js';

// Orchestration owns decisions and immutable evidence identity. The provider only
// generates a candidate; it never sees browser tools or performs publication.
export async function prepareGuidedRun({question,edition,evidence}){
 if(typeof question!=='string'||!question.trim())throw Error('Enter a developer question.');
 if(typeof edition!=='string'||! /^[a-z0-9-]+\|\d+(?:\.\d+){1,4}$/.test(edition))return Object.freeze({schema:'guided-agent-job/v1',state:'CLARIFY',reason:'Confirm the applicable documentation edition; do not substitute the latest.',modelRun:false,answerApproved:false});
 if(!Array.isArray(evidence)||evidence.length<1||evidence.length>8)return Object.freeze({schema:'guided-agent-job/v1',state:'RETRIEVE_MORE',reason:'Select one or more exact official passages.',modelRun:false,answerApproved:false});
 // Explicitly selected saved captures are review inputs, not source authentication.
 // Historical discovery candidates are excluded; an exact manual paste may be
 // considered only as caller-reviewed evidence and requires explicit confirmation.
 if(evidence.some(s=>!['browser-selection','manual-paste'].includes(s.captureMethod)||s.captureMethod==='manual-paste'&&/historical discovery|archived candidate/i.test(s.sourceTitle)))return Object.freeze({schema:'guided-agent-job/v1',state:'REVIEW_EVIDENCE',reason:'Select evidence reviewed against the official document, rather than historical discovery candidates.',modelRun:false,answerApproved:false});
 const packet={...emptyPacket(),snapshots:structuredClone(evidence)};await validatePacket(packet);
 const [product,version]=edition.split('|');
 if(packet.snapshots.some(s=>{const u=new URL(s.sourceUrl);return u.hostname!=='techdocs.zebra.com'||u.pathname.split('/')[1]!==product||documentEdition(s.sourceUrl)!==version}))return Object.freeze({schema:'guided-agent-job/v1',state:'REVIEW_EVIDENCE',reason:'Selected official passages do not all match the chosen product and edition. Review applicability before model analysis.',modelRun:false,answerApproved:false});
 const input=await prepareAgentInputs(packet,packet.snapshots.map(s=>s.id),question);
 const gate=explicitReleaseGate(input);
 if(gate)return Object.freeze({schema:'guided-agent-job/v1',state:'CLARIFY',reason:gate.question,modelRun:false,answerApproved:false});
 const evidenceProvenance=packet.snapshots.some(s=>s.captureMethod==='manual-paste')?'CALLER_SELECTED_MANUAL_PASTE_NOT_AUTHENTICATED':'CALLER_SELECTED_BROWSER_CAPTURE_NOT_AUTHENTICATED';
 const identity=await digest({input,edition,evidenceProvenance});
 return {schema:'guided-agent-job/v1',state:'READY_FOR_AUTHORIZED_ANALYSIS',identity,edition,input,evidenceProvenance,modelRun:false,answerApproved:false};
}
export async function runGuidedModel(job,{consent=false,sourceReviewConfirmed=false,pairingCode='',provider=requestLocalDraft}={}){
 if(job?.schema!=='guided-agent-job/v1'||job.state!=='READY_FOR_AUTHORIZED_ANALYSIS'||job.modelRun!==false||job.answerApproved!==false)throw Error('No ready evidence-bound analysis job.');
 if(await digest({input:job.input,edition:job.edition,evidenceProvenance:job.evidenceProvenance})!==job.identity)throw Error('Question or evidence changed; prepare a new analysis.');
 if(consent!==true)throw Error('Authorize this one model request first.');
 if(job.evidenceProvenance==='CALLER_SELECTED_MANUAL_PASTE_NOT_AUTHENTICATED'&&sourceReviewConfirmed!==true)throw Error('Confirm you reviewed the manually pasted excerpts against official sources.');
 if(typeof pairingCode!=='string'||!/^[A-Za-z0-9_-]{24,128}$/.test(pairingCode))throw Error('Use a valid temporary code for the already approved companion.');
 const {candidate}=await provider(structuredClone(job.input),{pairingCode});
 const result=await inspectAgentResponse(candidate,job.input);
 const state=result.status==='PROVIDER_FAILURE_UNAPPROVED'?'PROVIDER_FAILURE':result.status==='NATIVE_DRAFT_NOT_REVIEWABLE'?'CONTRACT_FAILURE':result.status!=='UNAPPROVED_DRAFT'?'ESCALATE':result.action==='ANSWER'?'REVIEW_ANSWER':result.action;
 // Treat all provider content as review material. Non-answer routes contain no
 // developer answer; raw candidate stays separate, never direct writer input.
 return {schema:'guided-agent-run/v1',identity:job.identity,state,modelRun:true,answerApproved:false,publicationApproved:false,
  developerCandidate:state==='REVIEW_ANSWER'?{text:result.answer,sources:result.sources,modelStatedUncertainty:result.unknown,status:'UNAPPROVED_REVIEW_REQUIRED'}:null,
  providerOutcome:result.providerOutcome??null,contractReason:result.contractReason??null,resultStatus:result.status,modelStatedUncertainty:result.status==='UNAPPROVED_DRAFT'?result.unknown:null,
  reason:state==='REVIEW_ANSWER'?'Review each claim against exact evidence.':state==='PROVIDER_FAILURE'?'The provider did not return a reviewable draft. Check the service before preparing a new request.':state==='CONTRACT_FAILURE'?'The draft did not meet the response or evidence-binding contract. No answer candidate.':'No developer answer is recommended. Confirm the unresolved facts.',
  rawReceipt:candidate};
}

// One panel instance owns a job's lifecycle. UI input changes invalidate the
// previous job; a lost provider acknowledgement requires explicit new review.
export function createGuidedSession(){
 let generation=0,current=null,state='IDLE',last=null;
 return {
  invalidate(){generation++;current=null;state='IDLE';last=null;},
  async prepare(args){const token=++generation;current=null;state='PREPARING';last=null;const job=await prepareGuidedRun(args);if(token!==generation)throw Error('Input changed during preparation.');current=job;state=job.state;return job;},
  async run(options){const job=current,token=generation;if(state!=='READY_FOR_AUTHORIZED_ANALYSIS'||!job)throw Error('Prepare a fresh analysis first.');state='RUNNING';try{const result=await runGuidedModel(job,options);if(token!==generation)throw Error('Input changed during analysis; the previous model request may already have reached the companion. Its result will not be displayed.');last=result;state=result.state;return result;}catch(e){if(token===generation)state='OUTCOME_UNKNOWN_OR_REJECTED';throw e;}},
  status(){return {state,last};},
  inputSnapshot(){return current?structuredClone(current):null;}
 };
}
