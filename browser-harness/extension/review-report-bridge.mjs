import {reviewedRecord} from './workspace-ledger.mjs';
import {makePatternReport} from './pattern-report.mjs';
const categories=new Set(['FINDABILITY','INCONSISTENCY','VERSION_APPLICABILITY','MISSING_INFORMATION','NO_CHANGE','UNRESOLVED']);
// Family assignments are canonical, explicitly supplied by the reviewed question inventory;
// do not let the model's suggested grouping manufacture multiple independent observations.
export function reportFromReviews(records,families){
 if(!Array.isArray(records)||!(families instanceof Map))throw Error('Reviews and canonical question families required');
 const latest=new Map();for(const entry of records){const r=reviewedRecord(entry);const prior=latest.get(r.caseId);if(prior&&prior.runId!==r.runId)throw Error('Multiple runs require explicit case reconciliation');if(prior&&prior.revision===r.revision)throw Error('Duplicate revision');if(!prior||r.revision>prior.revision)latest.set(r.caseId,r)}
 const rows=[];for(const r of latest.values()){const family=families.get(r.caseId);if(typeof family!=='string'||!family.trim())throw Error('No canonical question family: '+r.caseId);const approved=r.status==='HUMAN_REVIEWED';if(approved&&!categories.has(r.review.decision))throw Error('Review decision not a report category');rows.push({caseId:r.caseId,runId:r.runId,familyId:family,category:approved?r.review.decision:'UNRESOLVED',status:approved?'HUMAN_REVIEWED':'UNRESOLVED',reviewReason:approved?r.review.reason:undefined,evidence:r.evidence})}
 return makePatternReport(rows);
}
