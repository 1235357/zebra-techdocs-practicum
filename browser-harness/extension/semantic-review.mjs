// The verifier receives neutral claims, not the producing role's assessment.
// It cannot approve publication. Source-match and semantic verdict are distinct.
import {preparePublicCaseBatch,reviewCaseRoles} from './case-review-gate.mjs';
import {adjudicateClaimLedger} from './claim-evidence-gate.mjs';
const VERDICTS=new Set(['SUPPORTED','CONTRADICTED','UNKNOWN']);
const sameKeys=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===keys;
export function prepareSemanticReview(batch,receipts){
 const cases=preparePublicCaseBatch(batch);
 const review=reviewCaseRoles(batch,receipts);
 if(review.roles.some(r=>r.status!=='FORMAT_AND_SOURCE_SCOPE_VALID'))throw Error('Initial role coverage is incomplete');
 return cases.map(c=>{
   const claims=review.claimCandidates.filter(x=>x.caseId===c.id).map((x,i)=>({id:'C'+(i+1),text:x.claim}));
   if(!claims.length||claims.length>20)throw Error('Claim coverage exceeds review bounds');
   return {id:c.id,edition:c.edition,question:c.question,evidence:c.evidence,claims};
 });
}
export function assessSemanticReceipt(batch,initialReceipts,receipt){
 const input=prepareSemanticReview(batch,initialReceipts);
 const fail=reason=>({status:'SEMANTIC_REVIEW_BLOCKED',reason,cases:[],approved:false});
 if(!receipt||receipt.role!=='CLAIM_VERIFIER'||receipt.finishReason!=='stop'||typeof receipt.content!=='string'||receipt.content.length>30000)return fail('Missing or truncated verification receipt');
 let rows;try{rows=JSON.parse(receipt.content)}catch{return fail('Invalid JSON')}
 if(!Array.isArray(rows)||rows.length!==input.length)return fail('Case coverage mismatch');
 const seen=new Set(),out=[];
 for(const row of rows){
  const c=input.find(x=>x.id===row?.id);
  if(!c||seen.has(c.id)||!sameKeys(row,'id,judgments')||!Array.isArray(row.judgments)||row.judgments.length!==c.claims.length)return fail('Invalid case or claim coverage');
  seen.add(c.id);const ids=new Set(),claims=[];
  for(const j of row.judgments){
   const claim=c.claims.find(x=>x.id===j?.id);
   if(!claim||ids.has(j.id)||!sameKeys(j,'citations,id,reason,verdict')||!VERDICTS.has(j.verdict)||typeof j.reason!=='string'||!j.reason.trim()||j.reason.length>400||!Array.isArray(j.citations)||j.citations.length>8||!j.citations.every(q=>sameKeys(q,'evidenceId,quote')&&typeof q.quote==='string'&&q.quote.length<=1000))return fail('Invalid or duplicate claim judgment');
   ids.add(j.id);claims.push({id:j.id,claim:claim.text,verdict:j.verdict,citations:j.citations,reason:j.reason});
  }
  const ledger=adjudicateClaimLedger(c,claims);
  out.push({id:c.id,ledger,approved:false});
 }
 return {status:out.some(c=>c.ledger.status==='CLAIM_GATE_BLOCKED')?'CLAIM_REVIEW_REQUIRES_CORRECTION':'VERIFIER_CANDIDATE_REQUIRES_HUMAN_REVIEW',cases:out,approved:false};
}
