import {summarizeFamily} from './pattern-review.js';
import {buildClientExport} from './client-export.js';
import {emptyPacket} from './core.js';

export async function reopenCase(record) {
  await summarizeFamily([record],'Imported case integrity check');
  const r=structuredClone(record);
  const form={question:r.question,forumUrl:r.forumUrl??'',feature:r.row[1],section:r.targetHeading,category:r.row[2],breakdown:r.row[4],action:r.recommendationRaw,pattern:r.writerGuidance};
  const packet={...emptyPacket(),snapshots:r.evidence};
  const ids=r.evidence.map(s=>s.id);
  // Reconstruct all editable fields and never trust the embedded CSV or imported model receipt.
  const rebuilt=await buildClientExport(packet,ids,form,null,r.documentEditionFromUrl);
  if(rebuilt.caseId!==r.caseId || JSON.stringify(rebuilt.row)!==JSON.stringify(r.row))throw new Error('Imported row cannot be reconstructed.');
  return {caseId:r.caseId,originalRevisionId:r.revisionId,form,packet,ids,priorModelSummary:r.modelResult===null?null:{status:typeof r.modelResult.status==='string'?r.modelResult.status.slice(0,120):'UNKNOWN',receiptDigest:r.modelReceiptJsonSha256,warning:'Historical unverified summary only; its receipt and contents are not restored and will be omitted from every newly exported revision.'}};
}
export async function reviseCase(reopened, action, updates={}) {
  if(!updates||typeof updates!=='object'||Array.isArray(updates)||Object.keys(updates).some(k=>!['feature','category','breakdown','pattern'].includes(k)))throw Error('Only review fields can be revised; source, question, target and evidence remain unchanged.');
  return buildClientExport(reopened.packet,reopened.ids,{...reopened.form,...updates,action});
}
