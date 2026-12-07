const STAGES=[
 ['CASE_ANALYST','Analyze cases'],['FRESH_COLD_REVIEW','Independent cold read'],
 ['CLAIM_VERIFIER','Verify claims'],['CLAIM_CORRECTOR','Narrow or abstain'],
 ['FRESH_CORRECTION_REVIEW','Review narrowed claims'],['LOCAL_FOLLOWUP','Route further evidence'],
 ['WRITER_CASE_ASSESSOR','Draft writer guidance']
];
function state(role,run,followup){
 if(!run)return 'NOT_STARTED';
 if(role==='LOCAL_FOLLOWUP')return followup?.runId===run.runId?'ROUTES_PREPARED':run.writer?.followup?'ROUTES_PREPARED':'NOT_STARTED';
 const initial=run.roles?.find(x=>x.role===role);
 if(initial)return initial.state;
 const stage={CLAIM_VERIFIER:run.semantic,CLAIM_CORRECTOR:run.correction,FRESH_CORRECTION_REVIEW:run.fresh,WRITER_CASE_ASSESSOR:run.writer}[role];
 if(!stage)return 'NOT_STARTED';
 const verdict=stage.review?.status||stage.review?.state||stage.report?.status;
 if(stage.state==='RESPONSE_RECEIVED'&&verdict?.endsWith('_BLOCKED'))return 'RECEIPT_BLOCKED';
 return stage.state;
}
const labels={NOT_STARTED:'Not started',QUEUED:'Queued',STARTED:'Running',RESPONSE_RECEIVED:'Candidate received',BLOCKED:'Blocked',RECEIPT_BLOCKED:'Receipt blocked',OUTCOME_UNKNOWN:'Interrupted; outcome unknown',NOT_NEEDED_NO_TASKS:'Skipped: no correction trigger',NOT_NEEDED_NO_NARROWED:'Skipped: no narrowed candidate',ROUTES_PREPARED:'Local routes prepared'};
export function researchTimeline(run,followup){
 return STAGES.map(([role,title])=>{const s=state(role,run,followup);return {role,title,state:s,label:labels[s]||'Unknown state',approved:false}});
}
