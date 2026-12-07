// Cross-run diagnostic inventory. Repeated inference of one question is one case,
// never independent support. A model-only run cannot establish a client pattern.
function canonical(raw){
 const u=new URL(raw);if(u.protocol!=='https:'||u.hostname!=='developer.zebra.com'||u.username||u.password||u.port||u.search)throw Error('Invalid public case URL');
 return u.origin+u.pathname.replace(/\/+$/,'');
}
export function aggregateResearchRuns(runs){
 if(!Array.isArray(runs)||runs.length>50)throw Error('Invalid model history');
 const groups=new Map(),runIds=new Set();let attempts=0,writerAttempts=0;
 for(const run of runs){
  if(!run||typeof run.runId!=='string'||runIds.has(run.runId)||!Array.isArray(run.batch))throw Error('Invalid or duplicate run');
  runIds.add(run.runId);
  for(const c of run.batch){
   const key=canonical(c.forum_url),rows=groups.get(key)||[];
   if(rows.some(x=>x.runId===run.runId))throw Error('Duplicate question in same run');
   const answer=run.report?.cases?.find(x=>x.id===c.id),writer=run.writer?.report?.cases?.find(x=>x.id===c.id);
   rows.push({runId:run.runId,caseId:c.id,edition:c.edition,analyst:answer?.analyst?.answerability??'NOT_AVAILABLE',cold:answer?.cold?.answerability??'NOT_AVAILABLE',writer:writer?.disposition??'NOT_RUN',category:writer?.category??null,approved:false});groups.set(key,rows);attempts++;if(writer)writerAttempts++;
  }
 }
 const cases=[...groups].map(([url,records])=>{
  const known=records.filter(x=>x.writer!=='NOT_RUN'),signatures=new Set(known.map(x=>x.writer+'|'+x.category));
  const status=signatures.size>1?'CONFLICT_REQUIRES_RECONCILIATION':!known.length?'WRITER_NOT_RUN':known.every(x=>x.writer==='UNRESOLVED')?'UNRESOLVED':'MODEL_CANDIDATE_ONLY';
  return {url,attempts:records.length,status,records,approved:false};
 });
 return {status:'MODEL_DIAGNOSTIC_PORTFOLIO_NOT_CLIENT_PATTERN',runCount:runs.length,uniqueQuestions:cases.length,caseAttempts:attempts,writerAttempts,repeatedQuestions:cases.filter(x=>x.attempts>1).length,unresolved:cases.filter(x=>x.status==='UNRESOLVED').length,conflicts:cases.filter(x=>x.status==='CONFLICT_REQUIRES_RECONCILIATION').length,cases,approvedPatterns:0,approved:false,limitations:['Same question across runs is one question; repeated outputs are not independent evidence.','Writer classifications require reconciliation and human evidence review.','Developer answerability does not measure whether the developer found or applied documentation.']};
}
