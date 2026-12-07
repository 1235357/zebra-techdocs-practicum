// Deterministic next-stage selection. This planner does not send requests,
// authorize network access, or turn a candidate into an approved finding.
import {prepareCorrectionBatch} from './correction-review.mjs';
import {prepareFreshCorrectionReview} from './fresh-correction-review.mjs';
const stop=(reason)=>({stage:'STOP',reason,approved:false});
const next=(stage,reason)=>({stage,reason,approved:false});
export function planResearchStage(run,{aborted=false,followup=null}={}){
 if(aborted)return stop('PAUSED_BY_USER');
 if(!run)return next('CASE_ROLES','NO_RUN');
 if(run.status!=='COMPLETE_REVIEW_REQUIRED')return stop(run.status==='RUNNING'?'IN_FLIGHT_NOT_REPLAYED':'INITIAL_REVIEW_INCOMPLETE');
 if(!run.semantic)return next('SEMANTIC','INITIAL_FORMAT_VALID');
 if(run.semantic.state!=='RESPONSE_RECEIVED'||run.semantic.review?.status==='SEMANTIC_REVIEW_BLOCKED')return stop('SEMANTIC_RECEIPT_UNAVAILABLE');
 if(!run.correction){
  if(!prepareCorrectionBatch(run.batch,run.receipts,run.semantic.review).length)return next('SKIP_EMPTY_CORRECTION','NO_CORRECTION_TRIGGER_NOT_APPROVED');
  return next('CORRECTION','PENDING_CORRECTIONS');
 }
 if(!['RESPONSE_RECEIVED','NOT_NEEDED_NO_TASKS'].includes(run.correction.state)||run.correction.review?.state==='CORRECTION_BLOCKED')return stop('CORRECTION_RECEIPT_UNAVAILABLE');
 if(!run.fresh){
  if(!prepareFreshCorrectionReview(run.batch,run.correction.review).length)return stop('NO_FRESH_CANDIDATE_UNRESOLVED');
  return next('FRESH','NARROWED_CANDIDATES');
 }
 if(!['RESPONSE_RECEIVED','NOT_NEEDED_NO_NARROWED'].includes(run.fresh.state)||run.fresh.review?.status==='FRESH_REVIEW_BLOCKED')return stop('FRESH_RECEIPT_UNAVAILABLE');
 if(run.writer){
  if(run.writer.state!=='RESPONSE_RECEIVED'||run.writer.report?.status==='WRITER_RECEIPT_BLOCKED')return stop('WRITER_RECEIPT_UNAVAILABLE');
  return stop('WRITER_CANDIDATES_REQUIRE_REVIEW');
 }
 if(!followup||followup.runId!==run.runId||followup.approved!==false)return next('LOCAL_FOLLOWUP','ROUTES_NOT_BOUND');
 return next('WRITER','LOCAL_ROUTES_PREPARED');
}
