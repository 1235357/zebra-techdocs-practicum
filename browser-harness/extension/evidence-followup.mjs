// A follow-up never authorizes network access or fabricates additional evidence.
const conditional=/\b(?:if|when|unless|provided\s+that|only\s+if)\b/i;
const explicitSetting=/\b(?:true|false|enabled|disabled|set\s+to|configured)\b/i;
export function planEvidenceFollowup({batch,correction,fresh}){
 const tasks=[];
 for(const c of correction?.cases||[]){
  const source=batch.find(x=>x.id===c.id);if(!source)throw Error('Unknown case');
  const cold=fresh?.cases?.find(x=>x.id===c.id)?.ledger.claims||[];
  for(const x of c.corrections){
   const checked=cold.find(y=>y.id===x.id);
   const allCitations=[...(checked?.citations||[]),...(x.citations||[])];const conditionQuotes=allCitations.filter(q=>conditional.test(q.quote)&&explicitSetting.test(q.quote));const conditionSource=allCitations.some(q=>source.evidence.some(e=>e.id===q.evidenceId&&conditional.test(e.facts)&&explicitSetting.test(e.facts)));
   const conditionRisk=(conditionQuotes.length||conditionSource)&&!explicitSetting.test(x.revised);
   const why=x.status==='UNRESOLVED'?'UNRESOLVED_EVIDENCE':['QUOTE_MISMATCH','MISSING_QUOTE'].includes(x.status)?'CORRECTION_QUOTE_NOT_VERIFIED':conditionRisk?'SETTING_CONDITION_MAY_BE_DROPPED':checked&&checked.status!=='QUOTED_CANDIDATE_REQUIRES_SEMANTIC_REVIEW'?'FRESH_REVIEW_BLOCKED':null;
   if(why)tasks.push({caseId:c.id,claimId:x.id,edition:source.edition,question:source.question,claim:x.revised,reason:why,sourceScope:'VERSIONED_OFFICIAL_TECHDOCS_ONLY',sourceUrls:source.evidence.map(e=>e.url),state:'PROPOSED_RETRIEVAL_NOT_RUN',approved:false});
  }
 }
 return {status:tasks.length?'ADDITIONAL_EVIDENCE_REQUIRED':'NO_ADDITIONAL_TRIGGER_NOT_APPROVED',tasks,pattern:'NOT_ESTABLISHED',approved:false};
}
