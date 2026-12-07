// Bounded document-review orchestration with explicit user consent.
// Only the provided public case batch, derived claims and official excerpts
// are sent to the already-configured model. Additional sources stay local.
import {planResearchStage} from './research-workflow-plan.mjs';
import {runCampusCaseRoles,runCampusClaimVerifier,runCampusClaimCorrector,runCampusFreshCorrectionReview} from './campus-model-provider.mjs';
export async function runPreparedResearch({batch,store,consent=false,signal,onUpdate=()=>{},fetchFn}){
 if(consent!==true)throw Error('Explicit workflow consent required');
 if(signal?.aborted)return {run:null,reason:'PAUSED_BY_USER'};
 let run=await store.create(batch);
 const publish=async r=>{run=r;await onUpdate(r)};
 const opts={explicitPublicEvidenceConsent:true,signal,...(fetchFn?{fetchFn}:{})};
 await publish(run);
 try{
  await runCampusCaseRoles({...opts,batch:run.batch,onEvent:async e=>publish(await store.append(run.runId,e))});
  if(signal?.aborted){await publish(await store.interrupt(run.runId));return {run,reason:'PAUSED_BY_USER'}}
  await publish(await store.finalize(run.runId));
  for(let i=0;i<5;i++){
   const stage=planResearchStage(run,{aborted:signal?.aborted});
   if(stage.stage==='STOP'||stage.stage==='LOCAL_FOLLOWUP')return {run,reason:stage.reason};
   if(stage.stage==='SKIP_EMPTY_CORRECTION'){await publish(await store.skipEmptyCorrection(run.runId));continue}
   if(stage.stage==='SEMANTIC'){
    await publish(await store.startSemantic(run.runId));
    const result=await runCampusClaimVerifier({...opts,batch:run.batch,initialReceipts:run.receipts});
    await publish(await store.finishSemantic(run.runId,result.receipt));continue;
   }
   if(stage.stage==='CORRECTION'){
    await publish(await store.startCorrection(run.runId));
    const result=await runCampusClaimCorrector({...opts,batch:run.batch,initialReceipts:run.receipts,semantic:run.semantic.review});
    await publish(await store.finishCorrection(run.runId,result.receipt));continue;
   }
   if(stage.stage==='FRESH'){
    await publish(await store.startFresh(run.runId));
    const result=await runCampusFreshCorrectionReview({...opts,batch:run.batch,correction:run.correction.review});
    await publish(await store.finishFresh(run.runId,result.receipt));continue;
   }
   throw Error('Unexpected workflow stage');
  }
  return {run,reason:'STAGE_BUDGET_REACHED'};
 }catch(e){
  if(run.status==='RUNNING')await publish(await store.interrupt(run.runId));
  else if(run.semantic?.state==='STARTED')await publish(await store.interruptSemantic(run.runId));
  else if(run.correction?.state==='STARTED')await publish(await store.interruptCorrection(run.runId));
  else if(run.fresh?.state==='STARTED')await publish(await store.interruptFresh(run.runId));
  throw e;
 }
}
