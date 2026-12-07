import {planClaimCorrections} from './claim-scope-skills.mjs';
import {prepareSemanticReview} from './semantic-review.mjs';
export function prepareCorrectionBatch(batch,initialReceipts,semantic){
 const cases=prepareSemanticReview(batch,initialReceipts);
 const plan=planClaimCorrections(semantic);
 return cases.map(c=>({id:c.id,edition:c.edition,question:c.question,evidence:c.evidence,tasks:plan.tasks.filter(t=>t.caseId===c.id).map(t=>({id:t.claimId,text:t.original,flags:t.flags.map(f=>f.action)}))})).filter(c=>c.tasks.length);
}
export function assessCorrectionBatch(input,receipt){
 const fail=reason=>({state:'CORRECTION_BLOCKED',reason,cases:[],approved:false});
 if(!receipt||receipt.role!=='CLAIM_CORRECTOR'||receipt.finishReason!=='stop'||typeof receipt.content!=='string'||receipt.content.length>35000)return fail('Missing or truncated receipt');
 let rows;try{rows=JSON.parse(receipt.content)}catch{return fail('Invalid JSON')}
 if(!Array.isArray(rows)||rows.length!==input.length)return fail('Missing case coverage');
 const seen=new Set(),cases=[];
 for(const row of rows){
  const c=input.find(x=>x.id===row?.id);if(!c||seen.has(c.id)||!Array.isArray(row.corrections)||row.corrections.length!==c.tasks.length)return fail('Missing or duplicate case coverage');
  seen.add(c.id);const ids=new Set(),corrections=[];
  for(const x of row.corrections){
   const t=c.tasks.find(t=>t.id===x?.id);if(!t||ids.has(x.id)||!['NARROWED','ABSTAIN'].includes(x.disposition)||typeof x.revised!=='string'||!x.revised.trim()||x.revised.length>500||!Array.isArray(x.citations)||x.citations.length>6)return fail('Malformed correction');
   ids.add(x.id);
   const valid=x.citations.every(q=>q&&typeof q.quote==='string'&&q.quote.trim().length>=8&&q.quote.length<=1000&&c.evidence.some(e=>e.id===q.evidenceId&&e.facts.replace(/\s+/g,' ').includes(q.quote.replace(/\s+/g,' ').trim())));
   corrections.push({id:x.id,original:t.text,revised:x.revised,disposition:x.disposition,citations:x.citations,status:!valid?'QUOTE_MISMATCH':x.disposition==='ABSTAIN'?'UNRESOLVED':!x.citations.length?'MISSING_QUOTE':'FRESH_COLD_REVIEW_REQUIRED',approved:false});
  }
  cases.push({id:c.id,corrections});
 }
 return {state:cases.some(c=>c.corrections.some(x=>['QUOTE_MISMATCH','MISSING_QUOTE'].includes(x.status)))?'CORRECTION_RECHECK_REQUIRED':'CORRECTION_CANDIDATES_NOT_APPROVED',cases,approved:false};
}
