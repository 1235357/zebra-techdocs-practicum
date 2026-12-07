import {digest} from './core.js';
import {reopenCase} from './case-restore.js';
import {buildClientExport} from './client-export.js';

const allowed=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k));
const size=value=>new TextEncoder().encode(JSON.stringify(value)).length;
const limit=5*1024*1024;

// Explicit local archive only. Keep the exact accepted review receipt, never API/provider settings.
export async function reviewedReceipt(receipt){
 if(!allowed(receipt,['schema','intake','claim_review','question_coverage'])||receipt.schema!=='extension-review-bundle/v2'||
    !allowed(receipt.intake,['schema','canonical_record_sha256','raw_draft_sha256','question_sha256','evidence_sha256','binding_map','binding_map_sha256','binding_provenance','raw_assessment','projection','projection_sha256','status','answer_approved','publication_approved','semantic_entailment_verified','publisher_authenticity_verified','trace_sha256'])||
    !allowed(receipt.claim_review,['schema','status','draft_sha256','annotations','coverage_asserted','coverage_verified','semantic_entailment_verified','answer_approved','trace_sha256'])||
    !allowed(receipt.question_coverage,['schema','question_sha256','draft_sha256','parts','model_action','status','coverage_asserted','coverage_verified','answer_approved','semantic_entailment_verified','trace_sha256'])||
    (receipt.intake.raw_assessment!==undefined&&!allowed(receipt.intake.raw_assessment,['answer_approved','draft_accepted','next_action','reason','source_conflict'])))throw Error('Choose a native detailed review receipt with no extra fields.');
 // These optional metadata values are bounded inert primitive values, not provider settings.
 for(const [k,v] of Object.entries(receipt.intake)){
   if(k==='binding_map'||k==='raw_assessment')continue;
   if(typeof v!=='string'&&typeof v!=='boolean')throw Error('Invalid review receipt metadata.');
 }
 if(receipt.intake.raw_assessment&&(receipt.intake.raw_assessment.answer_approved!==false||Object.values(receipt.intake.raw_assessment).some(v=>typeof v!=='string'&&typeof v!=='boolean')))throw Error('Invalid review assessment metadata.');
 for(const obj of [receipt.claim_review,receipt.question_coverage]){
   for(const [k,v] of Object.entries(obj)){
     if(k==='annotations'||k==='parts')continue;
     if(typeof v!=='string'&&typeof v!=='boolean')throw Error('Invalid review receipt metadata.');
   }
 }
 for(const obj of [receipt.intake,receipt.claim_review,receipt.question_coverage])for(const [k,v] of Object.entries(obj))if(k.endsWith('_sha256')&&(typeof v!=='string'||! /^[a-f0-9]{64}$/.test(v)))throw Error('Invalid review digest metadata.');
 const i=receipt.intake;
 if(i.binding_provenance!==undefined&&i.binding_provenance!=='CALLER_REVIEW_ASSERTED_NOT_AUTHENTICATED')throw Error('Invalid source binding provenance.');
 if(i.raw_assessment!==undefined){
   const a=i.raw_assessment;let d;try{d=JSON.parse(i.projection);}catch{throw Error('Invalid native projection.');}
   if(Object.keys(a).length!==5||a.answer_approved!==false||a.draft_accepted!==true||a.next_action!==d.action||a.reason!=='CANDIDATE_REVIEW_REQUIRED'||a.source_conflict!==false)throw Error('Native assessment disagrees with the candidate.');
 }
 if(i.binding_map_sha256!==undefined){
   if(!i.binding_map||typeof i.binding_map!=='object'||Array.isArray(i.binding_map))throw Error('Invalid binding map.');
   const sorted=Object.fromEntries(Object.keys(i.binding_map).sort().map(k=>[k,i.binding_map[k]]));
   if(i.binding_map_sha256!==await digest(sorted))throw Error('Source binding digest mismatch.');
 }
 // Remaining producer digests refer to upstream objects not included here.
 // Their syntax is checked, not their upstream authenticity or preimages.
 if(size(receipt)>524288)throw Error('Detailed receipt exceeds 512 KiB.');
 return structuredClone(receipt);
}

export async function buildReviewArchive(record,receipt){
 const original=await reviewedReceipt(receipt);
 const reopened=await reopenCase(record);
 const rebuilt=await buildClientExport(reopened.packet,reopened.ids,reopened.form,original,record.documentEditionFromUrl);
 if(!rebuilt.modelResult?.reviewDetails||JSON.stringify(rebuilt)!==JSON.stringify(record))throw Error('Case and detailed receipt do not exactly reproduce the saved draft.');
 const result={schema:'zebra-portable-review/v1',status:'DRAFT_REVIEW_REQUIRED',answerApproved:false,publicationApproved:false,record:structuredClone(record),receipt:original};
 result.serializedPayloadSha256=await digest(result);
 if(new TextEncoder().encode(JSON.stringify(result,null,2)+'\n').length>limit)throw Error('Portable review exceeds 5 MiB.');
 return result;
}
export async function openReviewArchive(value){
 if(!allowed(value,['schema','status','answerApproved','publicationApproved','record','receipt','serializedPayloadSha256'])||value.schema!=='zebra-portable-review/v1'||value.status!=='DRAFT_REVIEW_REQUIRED'||value.answerApproved!==false||value.publicationApproved!==false||size(value)>limit)throw Error('Invalid portable draft archive.');
 const rebuilt=await buildReviewArchive(value.record,value.receipt);
 if(JSON.stringify(rebuilt)!==JSON.stringify(value))throw Error('Portable review digest or fields do not match.');
 const reopened=await reopenCase(rebuilt.record);
 return {...reopened,replayedHistoricalReview:rebuilt.record.modelResult,reviewArchiveSha256:rebuilt.serializedPayloadSha256};
}
