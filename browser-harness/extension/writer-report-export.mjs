// Human-readable review report. All model text remains explicitly unverified.
const safe=s=>String(s??'').replace(/[\r\n]+/g,' ').replace(/[<>]/g,'').trim();
export function formatWriterReport(run){
 if(run?.writer?.state!=='RESPONSE_RECEIVED'||!['NO_PATTERN_ESTABLISHED','PATTERN_CANDIDATES_REQUIRE_REVIEW'].includes(run.writer.report?.status))throw Error('Writer candidate report unavailable');
 const report=run.writer.report,cases=report.cases,unresolved=cases.filter(c=>c.disposition==='UNRESOLVED'),review=cases.filter(c=>c.disposition==='DOCUMENTATION_REVIEW_CANDIDATE');
 const lines=['# Technical documentation research — candidate findings','','**Review status: not approved.** This is a research work product, not a confirmed defect list or an instruction to revise documentation.','','## Summary','',`Cases assessed: ${cases.length}. Unresolved: ${unresolved.length}. Documentation review candidates: ${review.length}. Recurring model candidates: ${report.patterns.length}.`,'',report.patterns.length?'Repeated classifications require independent source and counterexample review.':'No cross-case pattern was established in this batch.','','A completed candidate report with unresolved cases is a valid research outcome, not a technical execution failure. This does not show that the available documentation has been exhaustively searched, or that no pattern exists.','','## Writer review questions',''];
 for(const row of cases){
  const source=run.batch.find(x=>x.id===row.id);if(!source)throw Error('Unbound writer case');
  lines.push('### '+safe(row.id)+' — '+safe(source.edition),'',`- Disposition: ${safe(row.disposition)}`,`- Evidence scope check: ${safe(row.scopeCheck)}`);
  if(row.originalCategory)lines.push('- Original model classification: '+safe(row.originalCategory)+' (not retained as a finding).');
  lines.push('- Model rationale (unverified): '+safe(row.reason),'- Proposed research question or guidance (not an approved recommendation): '+safe(row.writerGuidance),'','Source references:');
  lines.push('- Public forum question: '+safe(source.forum_url));
  for(const e of source.evidence.filter(e=>row.evidence.includes(e.id)))lines.push('- '+safe(e.id)+': '+safe(e.url)+' — '+safe(e.sourceScope||'candidate excerpt'));
  const routes=run.writer.followup.routes.filter(r=>r.task.caseId===row.id),seen=new Set();
  for(const r of routes){lines.push('- Follow-up '+safe(r.task.claimId)+': '+safe(r.status));
   if(r.status==='NO_EXACT_EDITION_CANDIDATES')lines.push('  - Next evidence needed: obtain the matching edition and relevant operation; do not substitute a family or different edition.');
   else if(r.status==='CLARIFY_PRODUCT_OR_VERSION')lines.push('  - Next evidence needed: clarify applicable product and version before drawing a conclusion.');
   else if(r.status==='SAME_EDITION_CANDIDATES_REQUIRE_REVIEW')lines.push('  - Next evidence needed: check the selected evidence for the specific claim, including counterexamples.');for(const d of r.sameEdition||[])for(const section of d.sections||[]){const k=d.digest+'|'+section.locator.blockIndex;if(seen.has(k)||source.evidence.length+seen.size>=12)continue;seen.add(k);const id='N'+seen.size;if(row.evidence.includes(id))lines.push('- '+id+': '+safe(d.url)+' — same edition candidate, '+safe(section.heading));}}
  lines.push('');
 }
 lines.push('## Method and limitations','','Independent analysis and cold review, claim/source verification, conservative correction, additional local evidence routing, and writer review.','',...report.limitations.map(x=>'- '+safe(x)),'- Absence from selected excerpts does not establish absence from the complete documentation.','- Reported product version is not proof of an installed runtime.','- No client acceptance or device test is implied.','',`Run identifier: ${safe(run.runId)}`);
 return lines.join('\n')+'\n';
}
