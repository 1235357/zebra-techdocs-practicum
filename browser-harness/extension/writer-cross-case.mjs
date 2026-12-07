import {preparePublicCaseBatch} from './case-review-gate.mjs';
const CATEGORIES=new Set(['FINDABILITY','VERSION_APPLICABILITY','INCONSISTENCY','MISSING_INFORMATION','NO_CHANGE','UNRESOLVED']);
const DISPOSITIONS=new Set(['DOCUMENTATION_REVIEW_CANDIDATE','NO_CHANGE_CANDIDATE','UNRESOLVED']);
const safe=s=>typeof s==='string'&&s.trim()&&s.length<=1000;
export function prepareWriterBatch(run,followup){
 const prepared=preparePublicCaseBatch(run.batch);
 if(!followup||followup.approved!==false||!Array.isArray(followup.routes)||followup.runId!==run.runId||!Array.isArray(followup.sourceDigests)||!run.fresh?.review||run.fresh.review.status==='FRESH_REVIEW_BLOCKED')throw Error('Completed public case workflow and followup routes required');
 return prepared.map(c=>{
  const original=run.batch.find(x=>x.id===c.id);
  const evidence=c.evidence.map(e=>({id:e.id,scope:e.sourceScope||'INITIAL_CANDIDATE_NOT_VERIFIED_RUNTIME',text:e.facts,...(e.sourceScope?{sourceEdition:e.sourceEdition,sectionHeading:e.sectionHeading}:{})}));
  const routes=followup.routes.filter(x=>x.task.caseId===c.id);
  const seen=new Set();for(const r of routes)for(const d of r.sameEdition||[])for(const s of d.sections||[]){if(!followup.sourceDigests.includes(d.digest))throw Error('Unbound followup source digest');const k=d.digest+'|'+s.locator.blockIndex;if(seen.has(k)||evidence.length>=12)continue;seen.add(k);evidence.push({id:'N'+seen.size,scope:(!run.writer||run.writer.scopePolicy==='MISSING_INFO_COUNTEREXAMPLE_V2')&&original.routeState==='PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED'?'SAME_EDITION_PRODUCT_OR_PATCH_UNVERIFIED':'EXACT_EDITION_OPERATION_CANDIDATE',text:s.excerpt.slice(0,850)});}
  return {id:c.id,edition:c.edition,question:c.question,evidence,openIssues:routes.map(x=>({claimId:x.task.claimId,claim:x.task.claim,reason:x.task.reason,exactCandidates:x.sameEdition?.length||0,familyLeads:x.familyOnly?.length||0,diagnosticOtherEdition:x.differentEdition?.length||0,diagnosticOtherOperation:x.differentOperation?.length||0})),limitation:original.routeState==='PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED'?'Exact reported patch applicability unverified.':'Reported version is not verified installed runtime.'};
 });
}
export function assessWriterReceipt(input,receipt,{strictMissing=true,strictFamily=true}={}){
 const fail=reason=>({status:'WRITER_RECEIPT_BLOCKED',reason,cases:[],patterns:[],approved:false});
 if(!receipt||receipt.role!=='WRITER_CASE_ASSESSOR'||receipt.finishReason!=='stop'||typeof receipt.content!=='string'||receipt.content.length>20000)return fail('Missing or truncated writer receipt');
 let rows;try{rows=JSON.parse(receipt.content)}catch{return fail('Invalid JSON')}
 if(!Array.isArray(rows)||rows.length!==input.length)return fail('Case coverage mismatch');
 const seen=new Set(),cases=[];
 for(const r of rows){
  const c=input.find(x=>x.id===r?.id);if(!c||seen.has(c.id)||!DISPOSITIONS.has(r.disposition)||!CATEGORIES.has(r.category)||!safe(r.reason)||!safe(r.writerGuidance)||!Array.isArray(r.evidence)||!r.evidence.every(id=>c.evidence.some(e=>e.id===id))||r.evidence.length>12)return fail('Malformed case or citation');
  if(r.disposition==='DOCUMENTATION_REVIEW_CANDIDATE'&&(!r.evidence.length||['NO_CHANGE','UNRESOLVED'].includes(r.category)))return fail('Unbound writer candidate');
  if(r.disposition==='NO_CHANGE_CANDIDATE'&&r.category!=='NO_CHANGE'||r.disposition==='UNRESOLVED'&&r.category!=='UNRESOLVED')return fail('Disposition/category mismatch');
  seen.add(c.id);const blockedNoChange=r.disposition==='NO_CHANGE_CANDIDATE'&&(c.openIssues?.length||c.limitation?.includes('patch applicability unverified'));const blockedMissing=strictMissing&&r.disposition==='DOCUMENTATION_REVIEW_CANDIDATE'&&r.category==='MISSING_INFORMATION'&&(c.openIssues?.length||(strictFamily&&c.limitation?.includes('patch applicability unverified')))&&c.evidence.some(e=>e.scope==='EXACT_EDITION_CANDIDATE'||e.scope==='PATCH_FAMILY_UNVERIFIED');cases.push({...r,...(blockedNoChange||blockedMissing?{originalDisposition:r.disposition,originalCategory:r.category,disposition:'UNRESOLVED',category:'UNRESOLVED',scopeCheck:blockedNoChange?'NO_CHANGE_WITH_UNRESOLVED_EVIDENCE_BLOCKED':'MISSING_INFORMATION_WITH_UNRESOLVED_EVIDENCE_REQUIRES_COUNTEREXAMPLE_REVIEW'}:{scopeCheck:'NOT_APPROVED'}),status:'CANDIDATE_REQUIRES_SCOPE_AND_COUNTEREXAMPLE_REVIEW',approved:false});
 }
 const patterns=[];for(const category of CATEGORIES){if(['NO_CHANGE','UNRESOLVED'].includes(category))continue;const supports=cases.filter(x=>x.disposition==='DOCUMENTATION_REVIEW_CANDIDATE'&&x.category===category);if(supports.length>=2)patterns.push({category,supports:supports.map(x=>x.id),counterexamples:cases.filter(x=>x.disposition==='NO_CHANGE_CANDIDATE').map(x=>x.id),unresolved:cases.filter(x=>x.disposition==='UNRESOLVED').map(x=>x.id),status:'REPEATED_MODEL_CANDIDATE_NOT_INDEPENDENT_PATTERN',approved:false})}
 return {status:patterns.length?'PATTERN_CANDIDATES_REQUIRE_REVIEW':'NO_PATTERN_ESTABLISHED',cases,patterns,approved:false,limitations:['Model classifications are not independent human-reviewed findings.','Forum posting does not prove documentation was consulted or a revision would prevent posting.','Model inference failures must not be counted as client documentation problems.']};
}
