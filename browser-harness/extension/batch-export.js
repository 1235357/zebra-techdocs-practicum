import {HEADERS,csvRow} from './client-export.js';
import {digest} from './core.js';
import {reopenCase} from './case-restore.js';
import {openReviewArchive} from './review-archive.js';

// User selects the exact revision files. No automatic "latest" or approval choice.
export async function prepareBatchExport(records){
  if(!Array.isArray(records)||records.length<1||records.length>50)throw Error('Choose 1–50 case files.');
  const byCase=new Map();
  for(const [index,original] of records.entries()){
    const input=structuredClone(original);
    const archived=input?.schema==='zebra-portable-review/v1';
    const restored=archived?await openReviewArchive(input):await reopenCase(input);
    const record=archived?input.record:input;
    const hash=await digest(record);
    const previous=byCase.get(restored.caseId);
    if(previous){
      if(previous.record.revisionId!==restored.originalRevisionId){
        const error=Error('Multiple revisions of '+restored.caseId+': '+previous.record.revisionId+' and '+restored.originalRevisionId+'. Select exactly one revision file for this case.');
        error.conflictIndices=[previous.index,index];throw error;
      }
      if(previous.hash!==hash){
        const error=Error('Conflicting copies of '+restored.caseId+' revision '+restored.originalRevisionId+'. Select one intact file.');
        error.conflictIndices=[previous.index,index];throw error;
      }
      continue;
    }
    byCase.set(restored.caseId,{record:structuredClone(record),hash,index});
  }
  const selected=[...byCase.values()].sort((a,b)=>a.record.caseId.localeCompare(b.record.caseId,'en'));
  const rows=selected.map(x=>x.record.row);
  const csv='\uFEFF'+csvRow(HEADERS)+rows.map(csvRow).join('');
  const batch={schema:'zebra-client-batch/v1',columns:[...HEADERS],rows,caseCount:rows.length,
    selectedRevisions:selected.map(({record,hash})=>({caseId:record.caseId,revisionId:record.revisionId,serializedRecordSha256:hash})),
    // Evidence remains in the original individual files; digest refers to the parsed JSON.stringify serialization.
    sourceRecordsIncluded:false,answerApproved:false,publicationApproved:false,status:'DRAFT_REVIEW_REQUIRED',csv};
  return {batch,records:selected.map(x=>x.record)};
}
// Public presentation is an opt-in view, not a new canonical record schema.
export function publicPresentationColumns(batch){
  if(batch?.schema!=='zebra-client-batch/v1'||batch.rows.some(row=>typeof row[0]!=='string'||!row[0].startsWith('PUBLIC-')))throw Error('Public presentation requires public case records.');
  return ['Public Case ID',...batch.columns.slice(1)];
}
export async function buildPublicBatchCsv(records){
  const {batch}=await prepareBatchExport(records);
  return {caseCount:batch.caseCount,csv:'\uFEFF'+csvRow(publicPresentationColumns(batch))+batch.rows.map(csvRow).join('')};
}
export async function buildBatchExport(records){return (await prepareBatchExport(records)).batch;}
