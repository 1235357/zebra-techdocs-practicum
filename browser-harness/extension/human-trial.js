export function elapsedTrial(started, now) {
 if(!Number.isFinite(started)||!Number.isFinite(now)||now<started)throw Error('Invalid monotonic timer.');
 const seconds=Math.floor((now-started)/1000);
 return {elapsed:Math.min(300,seconds),capped:seconds>=300};
}
const outcomes=new Set(['FOUND_AND_APPLIED','FOUND_BUT_UNCLEAR','NOT_FOUND','INSUFFICIENT_EVIDENCE']);
export function buildHumanObservation(input){
 if(!/^PUBLIC-[a-f0-9]{24}$/.test(input.caseId)||!/^TRIAL-[a-f0-9]{16}$/.test(input.trialId))throw Error('Use an exact public case and trial identifier.');
 if(input.modelHidden!==true)throw Error('The model answer must remain hidden during the trial.');
 if(!Number.isInteger(input.elapsed)||input.elapsed<0||input.elapsed>300||!Number.isInteger(input.actions)||input.actions<0||input.actions>500)throw Error('Enter bounded observed time and navigation actions.');
 if(typeof input.capped!=='boolean'||input.capped!==(input.elapsed===300))throw Error('Invalid duration limit marker.');
 if(!outcomes.has(input.outcome))throw Error('Choose an observed outcome.');
 const found=input.outcome==='FOUND_AND_APPLIED'||input.outcome==='FOUND_BUT_UNCLEAR';
 let url=null,heading=null;
 if(found){
  let u;try{u=new URL(input.url)}catch{throw Error('Provide an exact official URL.');}
  if(u.protocol!=='https:'||u.hostname!=='techdocs.zebra.com'||u.username||u.password||u.port||u.search)throw Error('Provide an exact public TechDocs URL without a query.');
  if(typeof input.heading!=='string'||!input.heading.trim()||input.heading.length>512)throw Error('Record the exact target heading.');
  url=u.href;heading=input.heading.trim();
 }else if(input.url||input.heading)throw Error('Clear target URL and heading when no target was found.');
 if(typeof input.summary!=='string'||!input.summary.trim()||input.summary.length>2000)throw Error('Record the operator’s application summary.');
 return {schema:'zebra-human-findability-observation/v1',case_id:input.caseId,trial_id:input.trialId,status:'OBSERVED',model_answer_hidden:true,elapsed_seconds:input.elapsed,duration_capped:input.capped,navigation_actions:input.actions,operator_outcome:input.outcome,operator_target_url:url,operator_target_heading:heading,application_summary:input.summary.trim(),reviewer_verdict:'NOT_REVIEWED',customer_outcome_measured:false,publication_approved:false};
}
