import {openReviewArchive} from './review-archive.js';
import {digest} from './core.js';
import {reopenCase} from './case-restore.js';
const LIMIT=5*1024*1024;
const TOTAL=50*1024*1024;
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
export function packValidated(records){
 const batches=[];
 for(const row of [...records].sort((a,b)=>a.caseId.localeCompare(b.caseId,'en'))){
   if(!Number.isSafeInteger(row.bytes)||row.bytes<1||row.bytes>LIMIT)throw Error('Archive exceeds batch limit.');
   let batch=batches.at(-1);
   if(!batch||batch.files.length>=50||batch.bytes+row.bytes>LIMIT){batch={number:batches.length+1,bytes:0,files:[]};batches.push(batch);}
   batch.files.push(row);batch.bytes+=row.bytes;
 }
 return batches;
}
export async function planArchiveBatches(files){
 if(!Array.isArray(files)||files.length<1||files.length>500)throw Error('Choose 1–500 case or detailed archive files.');
 if(files.some(f=>!Number.isSafeInteger(f.size)||f.size<1||f.size>LIMIT)||files.reduce((n,f)=>n+f.size,0)>TOTAL)throw Error('Choose case or archive files no larger than 5 MiB each and 50 MiB in total.');
 const known=new Map(), names=new Map();
 for(const f of files){
   if(typeof f.name!=='string'||!f.name||f.name.length>255||/[\x00-\x1f\x7f\/\\]/.test(f.name))throw Error('Choose a normal archive filename (or case filename).');
   const bytes=new Uint8Array(await f.arrayBuffer());
   if(bytes.byteLength!==f.size)throw Error('Archive byte count differs; choose intact UTF-8 JSON.');
   let raw;try{raw=decoder.decode(bytes)}catch{throw Error('Invalid UTF-8; choose intact UTF-8 JSON.');}
   const value=JSON.parse(raw);
   const detailed=value?.schema==='zebra-portable-review/v1';
   const restored=detailed?await openReviewArchive(value):await reopenCase(value);
   const hash=await digest(value),caseId=restored.caseId,previous=known.get(caseId);
   const rawFileSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
   const previousName=names.get(f.name);
   if(previousName&&previousName!==rawFileSha256)throw Error('Different files have the same filename. Rename copies before planning.');
   names.set(f.name,rawFileSha256);
   if(previous){if(previous.hash!==hash)throw Error('Different copies or revisions of '+caseId+'. Select one explicitly.');continue;}
   known.set(caseId,{caseId,revisionId:restored.originalRevisionId,name:f.name,bytes:f.size,hash,rawFileSha256,inputFormat:detailed?'DETAILED_ARCHIVE':'PLAIN_CASE'});
 }
 return {schema:'zebra-offline-review-batch-plan/v2',uniqueCases:known.size,duplicateInputs:files.length-known.size,batches:packValidated([...known.values()]),modifiesStorage:false,customerAccepted:false};
}

// A supplied plan is a caller assertion, not source authenticity or approval.
// Match the exact selected immutable File objects before an export, without
// automatically choosing revisions or reading any files outside the selection.
export async function verifyPlannedBatch(plan,number,files){
 if(plan?.schema!=='zebra-offline-review-batch-plan/v2'||!Array.isArray(plan.batches)||plan.batches.length<1||plan.batches.length>500||!Number.isSafeInteger(number)||number<1)throw Error('Choose a v2 plan and valid batch number.');
 const matches=plan.batches.filter(b=>b?.number===number);
 if(matches.length!==1)throw Error('The chosen batch is absent or ambiguous.');
 const expected=matches[0];
 if(!Array.isArray(files)||files.length<1||files.length>50||!Array.isArray(expected.files)||expected.files.length!==files.length)throw Error('Selected file count does not match the planned batch.');
 const actual=await planArchiveBatches(files);
 if(actual.batches.length!==1||actual.duplicateInputs!==0||actual.batches[0].bytes!==expected.bytes)throw Error('Selected file sizes or distinct cases do not match the planned batch.');
 const keys=['caseId','revisionId','name','bytes','hash','rawFileSha256','inputFormat'];
 const canonical=rows=>[...rows].sort((a,b)=>String(a?.caseId).localeCompare(String(b?.caseId),'en')).map(row=>keys.map(k=>row?.[k]));
 if(JSON.stringify(canonical(expected.files))!==JSON.stringify(canonical(actual.batches[0].files)))throw Error('Selected files do not exactly match the planned filenames, case revisions and byte hashes.');
 return {number,count:files.length,verifiedAgainstSuppliedPlan:true,approval:false};
}
