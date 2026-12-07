import {parseCaptureCorpus,mergeCaptureCorpora,editionChoices} from './corpus-import.js';
import {corpus} from './public-capture-corpus.js';
import {archivedCorpus} from './guided-corpus.js';
import {analystInventory} from './guided-inventory.js';
import {findCaptureCandidates} from './capture-discovery.js';
import {emptyPacket,snapshot,validatePacket,digest,sourceLocator} from './core.js';
import {buildClientExport} from './client-export.js';
import {prepareBatchExport,buildPublicBatchCsv} from './batch-export.js';
import {buildBatchXlsx} from './batch-xlsx.js';
import {summarizeFamilyArchives} from './pattern-review.js';

export const THEMES=Object.freeze({
 'Task path and discoverability':'Link the prerequisites, steps, expected results and troubleshooting at the task entry point.',
 'Contract and terminology consistency':'Check that operation names, input roles, returned values and examples agree; ask engineering when they do not.',
 'Applicability and boundaries':'Show the exact supported software versions, devices and prerequisites at the point of use.',
 'Troubleshooting and observable state':'Separate command acknowledgement, returned results and actual device behavior.'
});
export function inventorySummary(rows=analystInventory){
 const ids=new Set();const groups=Object.fromEntries(Object.keys(THEMES).map(t=>[t,[]]));
 for(const row of rows){
  const src=new URL(row['Source URL']);
  if(!/^ZF-[a-f0-9]+$/.test(row['Case ID'])||ids.has(row['Case ID'])||src.protocol!=='https:'||src.hostname!=='developer.zebra.com'||!Object.hasOwn(groups,row['Primary analyst theme']))throw Error('Invalid public review inventory.');
  ids.add(row['Case ID']);groups[row['Primary analyst theme']].push(row);
 }
 return Object.entries(groups).map(([theme,cases])=>({theme,count:cases.length,writerCheck:THEMES[theme],cases,provenance:'RETROSPECTIVE_ANALYST_CODING_NOT_INDEPENDENTLY_VERIFIED'}));
}
export function getCorpus(){return mergeCaptureCorpora(corpus,parseCaptureCorpus(JSON.stringify(archivedCorpus)));}
export const getEditions=pack=>editionChoices(pack);
export function discover({question,edition},pack=getCorpus()){
 const [product,version,...extra]=String(edition).split('|');
 if(extra.length||!product||!version)return {route:'CLARIFY_OR_RETRIEVE_MORE',reason:'Choose the documentation edition or confirm the installed software version first. No latest-version substitution.',candidates:[]};
 return findCaptureCandidates(question,product,version,pack);
}
export async function makeCandidateRecord({question,forumUrl='',passages,selectedSnapshots=[],form,allowHistorical=false}){
 if(!Array.isArray(passages)||!Array.isArray(selectedSnapshots))throw Error('Choose evidence.');
 const all=[];
 if(passages.length&&!allowHistorical)throw Error('Confirm that historical excerpts are unverified discovery candidates.');
 for(const p of passages){
  const url=sourceLocator(p.url).sourceUrl;
  if(url!==p.url||new URL(url).hostname!=='techdocs.zebra.com')throw Error('Only exact official TechDocs passages are supported.');
  all.push(await snapshot({captureMethod:'manual-paste',sourceUrl:url,sourceTitle:p.title+' · '+p.edition+' [historical discovery; archive revision '+p.capture_revision+'; asserted capture SHA-256 '+p.capture_sha256+'; not independently verified]',excerpt:p.excerpt}));
 }
 for(const p of selectedSnapshots)all.push(p);
 if(!all.length||all.length>8)throw Error('Select 1–8 exact evidence passages.');
 const packet={...emptyPacket(),snapshots:all};await validatePacket(packet);
 if(passages.length){if(!selectedSnapshots.length&&form.category==='Information sufficient')throw Error('Archived passages alone cannot establish current answerability. Choose Insufficient evidence or capture current official text.');form={...form,breakdown:'Historical discovery passages; current original text, device applicability and runtime are not independently verified. '+form.breakdown};}
 return buildClientExport(packet,all.map(p=>p.id),{...form,question,forumUrl});
}
export async function exportDrafts(records){
 const {batch}=await prepareBatchExport(records);
 return {batch,csv:(await buildPublicBatchCsv(records)).csv,xlsx:(await buildBatchXlsx(records,{publicPresentation:true})).bytes};
}
export async function compareDrafts(records,label){return summarizeFamilyArchives(records,label);}
export function draftKey(record){if(!/^REV-[a-f0-9]{24}$/.test(record?.revisionId??''))throw Error('Invalid draft revision.');return 'guided-review:'+record.revisionId;}
function exactValue(a,b){
 if(Object.is(a,b))return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>exactValue(v,b[i]));
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&exactValue(a[k],b[k]));
}
function comparableRecord(record){return {...record,evidence:record.evidence.map(({id,capturedAt,...rest})=>rest)};}
export async function storeDraft(storage,record){
 await prepareBatchExport([record]);
 const key=draftKey(record),old=(await storage.get(key))[key];
 if(old){
  await prepareBatchExport([old]);
  if(!exactValue(comparableRecord(old),comparableRecord(record)))throw Error('A conflicting record uses this revision. No write performed.');
  return old;
 }
 await storage.set({[key]:record});
 const read=(await storage.get(key))[key];
 if(!read||!exactValue(read,record))throw Error('Draft save not confirmed.');
 return read;
}
export async function loadDrafts(storage){
 const saved=await storage.get(null);
 const records=Object.entries(saved).filter(([k])=>k.startsWith('guided-review:')).map(([k,v])=>{if(draftKey(v)!==k)throw Error('Saved draft identity mismatch.');return v});
 for(const r of records)await prepareBatchExport([r]);
 return records;
}

export async function compareWriterChecks(records,label,assignments){
 const {records:selected}=await prepareBatchExport(records);
 const baseline=await summarizeFamilyArchives(selected,label);
 const groups={supports:[],counterexample:[],unresolved:[]};
 if(!assignments||typeof assignments!=='object'||Array.isArray(assignments))throw Error('Assign each selected case.');
 const seen=new Set();
 for(const r of selected){
  const group=assignments[r.revisionId];
  if(!Object.hasOwn(groups,group)||seen.has(r.caseId))throw Error('Choose exactly one group per selected case.');
  seen.add(r.caseId);groups[group].push(r.caseId);
 }
 if(Object.keys(assignments).length!==selected.length)throw Error('Assignments must match selected revisions.');
 const pages=new Map();
 for(const r of selected)for(const s of r.evidence){const cases=pages.get(s.sourceUrl)||new Set();cases.add(r.caseId);pages.set(s.sourceUrl,cases)}
 const sharedSourcePages=[...pages].filter(([,cases])=>cases.size>1).map(([url,cases])=>({url,cases:[...cases]}));
 return {...baseline,groupingProvenance:'OPERATOR_ASSERTED_NOT_INDEPENDENTLY_VALIDATED',groups,groupCounts:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length])),sharedSourcePages,independentCaseCount:null,generalRecommendationApproved:false};
}
