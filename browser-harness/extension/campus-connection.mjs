// Read-only provider capability check; no inference, no document payload,
// no model credentials and no automatic permission changes.
import {CAMPUS_MODEL} from './campus-model-provider.mjs';
const MODEL_LIST='http://c3dgx0.cs.northwestern.edu:8000/v1/models';
export async function probeCampusModel({consent=false,fetchFn=globalThis.fetch,signal}={}){
 if(consent!==true)throw Error('Explicit model-list check consent required');
 try{
  const timeout=AbortSignal.timeout(12000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
  const response=await fetchFn(MODEL_LIST,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:combined});
  if(!response.ok)return {state:'HTTP_BLOCKED',httpStatus:response.status,inferenceRun:false};
  const reader=response.body?.getReader();if(!reader)return {state:'INVALID_RESPONSE',inferenceRun:false};
  let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128000){await reader.cancel();return {state:'INVALID_RESPONSE',inferenceRun:false}}chunks.push(value)}}finally{reader.releaseLock()}
  const raw=new Uint8Array(size);let at=0;for(const chunk of chunks){raw.set(chunk,at);at+=chunk.length}
  const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
  if(!Array.isArray(result.data)||result.data.length>500||!result.data.every(x=>typeof x?.id==='string'))return {state:'INVALID_RESPONSE',inferenceRun:false};
  return {state:result.data.some(x=>x.id===CAMPUS_MODEL)?'EXPECTED_MODEL_LISTED':'EXPECTED_MODEL_NOT_LISTED',inferenceRun:false};
 }catch{return {state:'CONNECTION_UNAVAILABLE_OR_CANCELLED',inferenceRun:false}}
}
