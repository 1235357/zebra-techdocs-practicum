import {inspectAgentResponse} from './agent-response.js';
export async function requestLocalDraft(input,{transport=fetch,timeout=90000,pairingCode=""}={}){
 const body=JSON.stringify(input);
 if(typeof pairingCode!=='string'||(pairingCode&&!/^[A-Za-z0-9_-]{24,128}$/.test(pairingCode)))throw Error('Enter a valid temporary companion pairing code.');
 if(pairingCode&&body.includes(pairingCode))throw Error('Do not include the companion pairing code in the question or evidence.');
 const headers={'Content-Type':'application/json'};
 if(pairingCode)headers['X-Zebra-Session']=pairingCode;
 if(new TextEncoder().encode(body).length>160000)throw Error('Local Agent input is too large.');
 let response;
 try{response=await transport('http://127.0.0.1:8765/draft',{method:'POST',headers,body,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)});}
 catch{throw Error('Local service unavailable or outcome unknown. Check service before another request; no automatic retry.');}
 if(!response.ok)throw Error('Local Agent returned HTTP '+response.status+'. No automatic retry.');
 const reader=response.body?.getReader();if(!reader)throw Error('Missing response body.');
 let size=0;const parts=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>512000){await reader.cancel();throw Error('Local Agent receipt exceeds size limit.');}parts.push(value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(size);let offset=0;for(const part of parts){out.set(part,offset);offset+=part.length;}
 const candidate=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(out));
 if(candidate?.schema!=='api-agent-draft/v1'||candidate.receipt_projection!=='BROWSER_REDUCED_V1'||!/^[a-f0-9]{64}$/.test(candidate.origin_trace_sha256??''))throw Error('Invalid connected Agent receipt.');
 return {candidate,result:await inspectAgentResponse(candidate,input)};
}

// Narrow preflight for explicitly ambiguous installed software release in the question.
// This never infers availability, does not certify exact release, and does not change raw receipts.
export function explicitReleaseGate(input){
 const q=String(input?.question??'').toLowerCase();
 const versionContext=/\b(?:installed|device|running|datawedge|emdk|stagenow|release|version|patch)\b/.test(q);
 const ambiguity=/\b\d+\.(?:x|\d+\.x)\b|\b(?:unknown|unspecified|unconfirmed)\s+(?:installed\s+)?(?:patch|release|version)\b|\b(?:installed\s+)?(?:patch|release|version)\s+(?:is\s+)?(?:unknown|unspecified|unconfirmed)\b/.test(q);
 if(!versionContext||!ambiguity)return null;
 return {route:'CLARIFY',question:'What exact installed software version (including patch/build) is running?',answerApproved:false,publicationApproved:false};
}
