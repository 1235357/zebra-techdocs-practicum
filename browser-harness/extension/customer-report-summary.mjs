import {synthesizeCrossCasePatterns,computeEffectiveCaseDisposition,ANSWERABILITY_VALUES} from './domain-skills.mjs';
export const docLabels = Object.freeze({
  DOCUMENTATION_REVIEW_CANDIDATE:'Review a possible documentation change',
  NO_CHANGE_CANDIDATE:'Provisionally retain existing documentation',
  UNRESOLVED:'More evidence needed'
});
export const answerLabels = Object.freeze({COMPLETE:'Complete according to run',PARTIAL:'Partially supported',INSUFFICIENT:'Evidence insufficient'});
// Display public forum titles as data only; never turn title text into markup or links.
function publicTitle(value){
  if(typeof value!=='string'||/https?:|www\.|@|api[ _-]?key|token\s*[:=]|password\s*[:=]/i.test(value))return 'Open original developer question';
  return value.replace(/[^\p{L}\p{N} .,:!?()\/-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,140)||'Open original developer question';
}
function publicUrl(value,host){
  try{const u=new URL(value);if(u.protocol!=='https:'||u.hostname!==host||u.username||u.password||u.port)return null; if(u.search)return null; return u.href.replace(/\(/g,'%28').replace(/\)/g,'%29');}catch{return null;}
}
const patternThemes = Object.freeze({
  TASK_PATH_FINDABILITY:['Finding setup steps','Put required setup links next to the relevant example.'],
  CONTRACT_TERMINOLOGY_CONSISTENCY:['Consistent API and parameter wording','Compare the description, declared names and types, and example; confirm actual behavior with engineering.'],
  VERSION_APPLICABILITY_BOUNDARY:['Version and hardware applicability','State the applicable release and prerequisites at the point of use.'],
  STATE_TROUBLESHOOTING_VERIFICATION:['Verifying that an operation worked','Separate command dispatch from actual state and show a verification step.']
});
const patternScopes = Object.freeze({
  NO_PATTERN_ESTABLISHED:'Isolated case; not a recurring pattern',
  SINGLE_PAGE_CANDIDATE:'One document lineage; inspect related templates',
  SINGLE_PRODUCT_PATTERN_CANDIDATE:'Multiple page lineages in one product',
  CROSS_PRODUCT_PATTERN_CANDIDATE:'Multiple products'
});
export function customerSummary(run){
  if(!run||!Array.isArray(run.caseLedger)||!Array.isArray(run.humanReviews))throw new TypeError('Run ledger and reviews required');
  // Match the existing engine's deduplication keys, then use existing effective disposition.
  const seenUrl=new Set(),seenFingerprint=new Set(),rows=[];
  for(const c of run.caseLedger){
    const url=publicUrl(c.forum_url,'developer.zebra.com');
    if(!url||typeof c.id!=='string') throw new TypeError('Invalid public case identity');
    const canon=String(c.forum_url).replace(/\/$/,'').toLowerCase(),fp=c.questionSha256||canon;
    if(seenUrl.has(canon)||seenFingerprint.has(fp))continue;
    seenUrl.add(canon);seenFingerprint.add(fp);
    const e=computeEffectiveCaseDisposition(c,run.humanReviews);
    const disposition=docLabels[e.effectiveDisposition]?e.effectiveDisposition:'UNRESOLVED';
    const answer=ANSWERABILITY_VALUES.includes(c.answerability)?c.answerability:'UNKNOWN';
    const docs=[...new Set((c.verifiedClaims||[]).flatMap(x=>x.citations||[]).filter(x=>x.valid===true).map(x=>publicUrl(x.url,'techdocs.zebra.com')).filter(Boolean))];
    rows.push({id:c.id,title:publicTitle(c.title),forumUrl:url,disposition,answer,humanReviewed:e.humanReviewed,officialLinks:docs});
  }
  const engine=synthesizeCrossCasePatterns(run.caseLedger,run.humanReviews);
  const doc={DOCUMENTATION_REVIEW_CANDIDATE:0,NO_CHANGE_CANDIDATE:0,UNRESOLVED:0},answers={COMPLETE:0,PARTIAL:0,INSUFFICIENT:0,UNKNOWN:0};
  for(const row of rows){doc[row.disposition]++;answers[row.answer]++;}
  if(engine.totalUniqueCases!==rows.length)throw Error('Case identity mismatch');
  const isTerminal=run.status==='COMPLETED_PENDING_HUMAN_REVIEW';
  const patternDetails=engine.patterns.map(p=>{
    const [title,action]=patternThemes[p.theme]||['Other documentation concern','Ask a writer and engineer to review the cited evidence.'];
    return {title,scope:patternScopes[p.patternScope]||'Scope not established',
      status:p.approvalStatus==='HUMAN_CONFIRMED_PATTERN'?'Human-confirmed candidate; not an approved change':'Review pending',
      action,independentCases:p.independentCaseCount,
      supporting:rows.filter(r=>p.supportingCaseIds.includes(r.id)&&r.disposition==='DOCUMENTATION_REVIEW_CANDIDATE').map(r=>({id:r.id,title:r.title,forumUrl:r.forumUrl,officialLinks:r.officialLinks}))};
  });
  const retained=rows.filter(r=>r.disposition==='NO_CHANGE_CANDIDATE').map(r=>({title:r.title,forumUrl:r.forumUrl}));

  return {status:isTerminal?'Analysis complete — human review pending':'Run not established as complete',total:rows.length,doc,answers,patterns:engine.establishedCandidatePatterns,confirmedPatterns:engine.humanConfirmedPatterns,patternDetails,retained,verifiedDrafts:Number.isSafeInteger(run.writerReport?.verifiedDraftCount)?run.writerReport.verifiedDraftCount:null,rows,decision:rows.length===0?'No cases reviewed; do not infer outcomes.':!isTerminal?'Wait for the run to finish before making decisions.':doc.DOCUMENTATION_REVIEW_CANDIDATE===0?'Do not approve a document change from this run. Review missing evidence or provisionally keep existing guidance.':'Review candidate document changes before making a decision.'};
}
export function renderCustomerMarkdown(summary){
  const safeId=id=>String(id).replace(/[^a-zA-Z0-9_-]/g,'');
  return ['# Customer review summary','','## Decision','',summary.decision,'',summary.status,'',`Cases reviewed: ${summary.total}.`,'','## Document improvement decisions','',...Object.entries(summary.doc).map(([k,v])=>`- ${docLabels[k]}: ${v}`),`- Candidate patterns: ${summary.patterns}; human-confirmed patterns: ${summary.confirmedPatterns}.`,`- Verified revision drafts: ${summary.verifiedDrafts??'Not established'}.`,'','## Patterns and counterexamples','',
    ...(summary.patternDetails.length?summary.patternDetails.flatMap(p=>[`- **${p.title}** — ${p.independentCases} independent cases; ${p.scope}. ${p.status}.`,`  - Next step: ${p.action}`,...p.supporting.flatMap(r=>[`  - [${r.title}](${r.forumUrl})`,...(r.officialLinks.length?r.officialLinks.map((u,i)=>`    - [Official source ${i+1}](${u})`):['    - No accepted official citation recorded.'])])]):['No candidate pattern is established in this run.']),
    `Across this run: ${summary.retained.length} provisional retain case(s) and ${summary.doc.UNRESOLVED} unresolved case(s). These are not pattern-specific counterexamples.`,
    ...summary.retained.map(r=>`- [${r.title}](${r.forumUrl}) — provisional retain.`),'','## Support answerability','',...Object.entries(summary.answers).map(([k,v])=>`- ${answerLabels[k]||'Unknown or not assessed'}: ${v}`),'','A decision to retain existing documentation is not proof that a generated answer is complete.','', '## Case evidence','',...summary.rows.map(r=>`- [${r.title}](${r.forumUrl}) (${safeId(r.id)}) — ${docLabels[r.disposition]}; ${answerLabels[r.answer]||'Unknown'}; ${r.humanReviewed?'human decision recorded':'review pending'}.${r.officialLinks.length?' Archived cited sources: '+r.officialLinks.map((u,i)=>`[Source ${i+1}](${u})`).join(', ')+'.':' No accepted official citation recorded in the archived ledger.'}`),'','Internal audit retains full traces. This summary does not establish accuracy, device fixes, customer approval, or costs.'].join('\n');
}

