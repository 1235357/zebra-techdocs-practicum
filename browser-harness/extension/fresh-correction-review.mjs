import {preparePublicCaseBatch} from './case-review-gate.mjs';
import {adjudicateClaimLedger} from './claim-evidence-gate.mjs';
// Blind to prior verdicts, corrections and expected results. An unresolved
// original item stays unresolved; it does not get counted as a supported fact.
export function prepareFreshCorrectionReview(batch,correction){
 const cases=preparePublicCaseBatch(batch);
 if(!correction||!Array.isArray(correction.cases)||!correction.cases.length)throw Error('No prior corrections');
 return cases.map(c=>({id:c.id,edition:c.edition,question:c.question,evidence:c.evidence,claims:(correction.cases.find(x=>x.id===c.id)?.corrections||[]).filter(x=>x.status==='FRESH_COLD_REVIEW_REQUIRED').map(x=>({id:x.id,text:x.revised}))})).filter(c=>c.claims.length);
}
export function assessFreshCorrectionReview(input,receipt){
 const fail=reason=>({status:'FRESH_REVIEW_BLOCKED',reason,cases:[],approved:false});
 if(!receipt||receipt.role!=='FRESH_CORRECTION_REVIEW'||receipt.finishReason!=='stop'||typeof receipt.content!=='string'||receipt.content.length>30000)return fail('Missing or truncated response');
 let rows;try{rows=JSON.parse(receipt.content)}catch{return fail('Invalid JSON')}
 if(!Array.isArray(rows)||rows.length!==input.length)return fail('Case coverage mismatch');
 const seen=new Set(),out=[];
 for(const row of rows){
  const c=input.find(x=>x.id===row?.id);if(!c||seen.has(c.id)||!Array.isArray(row.judgments)||row.judgments.length!==c.claims.length)return fail('Missing or duplicate case');
  seen.add(c.id);const ids=new Set(),claims=[];
  for(const j of row.judgments){
   const x=c.claims.find(x=>x.id===j?.id);if(!x||ids.has(j.id)||!['SUPPORTED','UNKNOWN','CONTRADICTED'].includes(j.verdict)||!Array.isArray(j.citations)||j.citations.length>8||typeof j.reason!=='string'||!j.reason.trim()||j.reason.length>400)return fail('Malformed judgment');
   ids.add(j.id);claims.push({id:j.id,claim:x.text,verdict:j.verdict,citations:j.citations,reason:j.reason});
  }
  out.push({id:c.id,ledger:adjudicateClaimLedger(c,claims),approved:false});
 }
 return {status:out.some(c=>c.ledger.status!=='CLAIM_QUOTES_VALID_NOT_SEMANTIC_APPROVAL')?'FRESH_REVIEW_REQUIRES_MORE_EVIDENCE':'FRESH_REVIEW_CANDIDATES_NOT_APPROVED',cases:out,approved:false};
}
