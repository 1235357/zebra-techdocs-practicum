// Review-ready spreadsheet export. Public forum cases are not internal SPRs.
import {csvRow,HEADERS} from './client-export.js';
export const WRITER_HEADERS=Object.freeze([...HEADERS,'Source Type','Public Forum URL','Reported Edition','Review Status','Evidence Scope','Run ID']);
export function formatWriterCSV(run){
 const w=run?.writer;
 if(w?.state!=='RESPONSE_RECEIVED'||!['NO_PATTERN_ESTABLISHED','PATTERN_CANDIDATES_REQUIRE_REVIEW'].includes(w.report?.status)||w.report.approved!==false||!Array.isArray(w.report.cases))throw Error('Writer candidate report unavailable');
 const rows=[],seenCases=new Set();
 for(const r of w.report.cases){
  const c=run.batch.find(x=>x.id===r.id);
  if(!c||seenCases.has(r.id)||r.approved!==false||!Array.isArray(r.evidence))throw Error('Unbound writer case');
  seenCases.add(r.id);
  const refs=c.evidence.filter(e=>r.evidence.includes(e.id)).map(e=>({id:e.id,url:e.url,heading:e.sectionHeading,scope:e.sourceScope}));
  const seen=new Set();
  for(const route of w.followup.routes.filter(x=>x.task.caseId===r.id))for(const d of route.sameEdition||[])for(const s of d.sections||[]){
   const k=d.digest+'|'+s.locator.blockIndex;
   if(seen.has(k)||c.evidence.length+seen.size>=12)continue;
   seen.add(k);const id='N'+seen.size;
   if(r.evidence.includes(id))refs.push({id,url:d.url,heading:s.heading,scope:c.routeState==='PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED'?'PRODUCT_OR_PATCH_FAMILY_UNVERIFIED':'EXACT_EDITION_OPERATION_CANDIDATE'});
  }
  if(r.evidence.some(id=>!refs.some(e=>e.id===id)))throw Error('Unbound writer source reference');
  const components=[...new Set(refs.map(e=>{try{const u=new URL(e.url);return u.hostname==='techdocs.zebra.com'?u.pathname.split('/').filter(Boolean)[0]:null}catch{return null}}).filter(Boolean))];
  const target=refs.map(e=>[e.id,e.url,e.heading].filter(Boolean).join(' | ')).join('\n')||'No cited candidate source';
  const row=['PUBLIC-FORUM/'+c.id,components.join('; ')||'Not established',r.category,target,
    '[MODEL RATIONALE — UNVERIFIED] '+r.reason,
    '[REVIEW REQUIRED — NOT AN APPROVED REVISION] '+r.writerGuidance,
    'Public forum — not an SPR',c.forum_url,c.edition,r.disposition+' / NOT_APPROVED',
    [r.scopeCheck,...refs.map(e=>e.id+': '+(e.scope||'candidate excerpt'))].join('\n'),run.runId];
  rows.push(csvRow(row));
 }
 if(seenCases.size!==run.batch.length)throw Error('Writer case coverage mismatch');
 return '\uFEFF'+csvRow(WRITER_HEADERS)+rows.join('');
}
