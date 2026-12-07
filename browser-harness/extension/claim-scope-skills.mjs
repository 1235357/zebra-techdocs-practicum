// Conservative review triggers extracted from observed development failures.
// These are review requests, never proof of entailment or contradiction.
const patterns=[
 {code:'NECESSITY_OR_CAUSALITY',pattern:/\b(?:requires?|must|necessary|therefore|because|prevents?|suppresses?|eliminates?)\b/i,action:'Identify the exact statement establishing the required causal or necessary relationship; otherwise narrow the claim.'},
 {code:'OPTION_VS_RECOMMENDATION',pattern:/\b(?:recommend(?:s|ed|ation)?|rather than|instead of|preferred?|should)\b/i,action:'Separate a documented available option from a recommendation or comparative preference.'},
 {code:'NEGATIVE_OR_ABSENCE_SCOPE',pattern:/\b(?:does not|do not|cannot|not supported|not documented|no evidence|not explicitly|none|not address|unverified)\b/i,action:'Limit absence to the supplied excerpts and edition; do not infer feature absence or a positive alternative from missing evidence.'},
 {code:'COMPOUND_CLAIM',pattern:/[;]|\b(?:but|whereas|although|while)\b/i,action:'Assess each assertion independently, and preserve separate evidence or unknowns.'},
];
export function reviewClaimScope(claim){
 if(typeof claim!=='string'||!claim.trim())throw Error('Invalid claim');
 return patterns.filter(p=>p.pattern.test(claim)).map(({code,action})=>({code,action}));
}
export function planClaimCorrections(semantic){
 if(!semantic||!Array.isArray(semantic.cases))throw Error('Semantic review unavailable');
 const tasks=[];
 for(const c of semantic.cases)for(const x of c.ledger.claims){
  const flags=reviewClaimScope(x.claim);
  if(x.status!=='QUOTED_CANDIDATE_REQUIRES_SEMANTIC_REVIEW'||flags.length)tasks.push({caseId:c.id,claimId:x.id,original:x.claim,verdict:x.verdict,flags,task:flags.length?'NARROW_OR_PROVIDE_EXACT_SUPPORT':'RECHECK_EVIDENCE_OR_ABSTAIN',state:'QUEUED_REVIEW_NOT_EXECUTED',approved:false});
 }
 return {tasks,status:tasks.length?'CORRECTIONS_REQUIRED':'NO_SCOPE_TRIGGER_NOT_APPROVED',approved:false};
}
