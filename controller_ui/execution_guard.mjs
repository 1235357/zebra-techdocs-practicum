/** Host execution boundary. No provider, credentials, network or success scoring. */
import {randomUUID,createHash} from 'node:crypto';
import {createFirstTurnAdapter} from './bridge.mjs';
const MAX=2*1024*1024;
const error=(code,attempt_id)=>Object.assign(new Error(code),{code,...(attempt_id===undefined?{}:{attempt_id})});
const hash=s=>createHash('sha256').update(s).digest('hex');
async function bounded(operation,ms,code){
 let timer;try{return await Promise.race([Promise.resolve().then(operation),new Promise((_,reject)=>{timer=setTimeout(()=>reject(error(code)),ms);})]);}finally{clearTimeout(timer);}
}
/** persistFailure must verify retention of the supplied record before resolving.
 * Timeout/abort is a local delivery boundary, not proof the provider stopped.
 * Late provider completion is observed by Promise.race, but not delivered.
 * Input hash links failures without storing input or provider exception secrets.
 */
export function createExecutionGuard({execute,persistFailure,timeoutMs=30000,persistTimeoutMs=5000}){
 if(typeof execute!=='function'||typeof persistFailure!=='function')throw error('HOST_HOOKS_REQUIRED');
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000||!Number.isInteger(persistTimeoutMs)||persistTimeoutMs<1||persistTimeoutMs>10000)throw error('INVALID_DEADLINE');
 return async(input,{signal,attempt_id: suppliedId}={})=>{
  if(signal?.aborted)throw error('CANCELLED_BEFORE_EXECUTION');
  const snapshot=structuredClone(input);
  const serialized=JSON.stringify(snapshot);if(typeof serialized!=='string'||Buffer.byteLength(serialized)>MAX)throw error('INPUT_SIZE');
  if(signal?.aborted)throw error("CANCELLED_BEFORE_EXECUTION");
  if(suppliedId!==undefined&&(typeof suppliedId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(suppliedId)))throw error("ATTEMPT_ID");
  const attempt_id=suppliedId??randomUUID(),controller=new AbortController();let timer,onAbort;
  let outcome;
  const interrupted=new Promise(resolve=>{
   onAbort=()=>{resolve({kind:'CANCELLED'});controller.abort();};
   signal?.addEventListener('abort',onAbort,{once:true});
   timer=setTimeout(()=>{resolve({kind:'TIMEOUT'});controller.abort();},timeoutMs);
  });
  try{
   const execution=Promise.resolve().then(()=>{if(controller.signal.aborted)throw error("CANCELLED");return execute(snapshot,{signal:controller.signal,attempt_id});}).then(raw=>({kind:'RETURNED',raw}),()=>({kind:'EXECUTION_FAILED'}));
   outcome=await Promise.race([interrupted,execution]);
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',onAbort);}
  if(outcome.kind==='RETURNED'){
   if(typeof outcome.raw!=='string')outcome={kind:'NON_STRING_OUTPUT'};
   else if(Buffer.byteLength(outcome.raw)>MAX)outcome={kind:'OVERSIZED_OUTPUT'};
   else return outcome.raw;
  }
  const record={schema_version:1,attempt_id,input_sha256:hash(serialized),failure:outcome.kind,observed_at:new Date().toISOString(),actual_provider_execution:'NOT_VERIFIED',independent_accuracy:'NOT_RUN',provider_stopped:'UNKNOWN',raw_output_retained:false};
  try{await bounded(()=>persistFailure(record),persistTimeoutMs,'FAILURE_RETENTION_TIMEOUT');}
  catch{throw error('FAILURE_RETENTION_UNCONFIRMED',attempt_id);}
  throw error(outcome.kind,attempt_id);
 };
}

/** Protected first-turn entry point. Each phase owns an independent deadline.
 * The bridge generates one attempt ID, retained by execution and both journals.
 * A completed callback is retained only by the bridge, never as a guard failure.
 */
export function createGuardedFirstTurnAdapter({pinnedCase,execute,persist,persistFailure,timeoutMs=30000,persistTimeoutMs=5000,retentionTimeoutMs=5000}){
 return createFirstTurnAdapter({pinnedCase,execute:createExecutionGuard({execute,persistFailure,timeoutMs,persistTimeoutMs}),persist,retentionTimeoutMs});
}

/** Separate failure directory; these envelopes are host events, never model output. */
export async function createFailureJournal(directory){
 const {createFileJournal}=await import('./journal.mjs');
 const journal=await createFileJournal(directory);
 return Object.freeze({persistFailure:async record=>{
  const envelope_text=JSON.stringify(record);
  return journal.persist({attempt_id:record.attempt_id,input:{record_kind:'host_execution_failure',input_sha256:record.input_sha256},envelope_text,envelope_sha256:hash(envelope_text),cancelled_at_retention_start:record.failure==='CANCELLED',validation:'NOT_RUN',actual_provider_execution:'NOT_VERIFIED',independent_accuracy:'NOT_RUN'});
 }});
}
