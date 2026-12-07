// Claim-level review is separate from agreement and answerability. Exact quotation
// proves provenance, not implication. Unknown is never promoted to support.
const verdicts=new Set(['SUPPORTED','CONTRADICTED','UNKNOWN']);
const norm=s=>String(s).replace(/\s+/g,' ').trim();
export function adjudicateClaimLedger(caseInput,claims){
 const ev=new Map(caseInput.evidence.map(e=>[e.id,e.facts]));
 if(!Array.isArray(claims)||!claims.length||claims.length>20)return {status:'CLAIM_LEDGER_INVALID',approved:false,claims:[]};
 const seen=new Set(),out=[];
 for(const c of claims){
  if(!c||typeof c.id!=='string'||seen.has(c.id)||typeof c.claim!=='string'||!c.claim.trim()||c.claim.length>800||!verdicts.has(c.verdict)||!Array.isArray(c.citations)||c.citations.length>8)return {status:'CLAIM_LEDGER_INVALID',approved:false,claims:[]};
  seen.add(c.id);
  const valid=c.citations.every(q=>q&&ev.has(q.evidenceId)&&typeof q.quote==='string'&&norm(q.quote).length>=8&&norm(ev.get(q.evidenceId)).includes(norm(q.quote)));
  const status=!valid?'QUOTE_OR_SOURCE_MISMATCH':c.verdict==='UNKNOWN'?'UNKNOWN_REVIEW_REQUIRED':!c.citations.length?'MISSING_QUOTE':c.verdict==='CONTRADICTED'?'CONTRADICTION_REVIEW_REQUIRED':'QUOTED_CANDIDATE_REQUIRES_SEMANTIC_REVIEW';
  out.push({...c,status,approved:false});
 }
 return {status:out.some(c=>c.status!=='QUOTED_CANDIDATE_REQUIRES_SEMANTIC_REVIEW')?'CLAIM_GATE_BLOCKED':'CLAIM_QUOTES_VALID_NOT_SEMANTIC_APPROVAL',approved:false,claims:out};
}
export function collectClaimCandidates(review){
 return review.cases.flatMap(c=>['analyst','cold'].flatMap(role=>{const row=c[role];if(!row)return [];return row.answer.split(/(?<=[.!?])\s+/).filter(Boolean).map((claim,i)=>({id:role+'-'+(i+1),caseId:c.id,role,claim,evidenceIds:row.evidence,verdict:'UNKNOWN',citations:[]}))}));
}
