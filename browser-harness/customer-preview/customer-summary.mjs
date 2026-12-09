import {synthesizeCrossCasePatterns,computeEffectiveCaseDisposition,ANSWERABILITY_VALUES} from '../extension/domain-skills.mjs';
const docLabels = Object.freeze({
  DOCUMENTATION_REVIEW_CANDIDATE:'Review a possible documentation change',
  NO_CHANGE_CANDIDATE:'Provisionally retain existing documentation',
  UNRESOLVED:'More evidence needed'
});
const answerLabels = Object.freeze({COMPLETE:'Complete according to run',PARTIAL:'Partially supported',INSUFFICIENT:'Evidence insufficient'});
function publicUrl(value,host){
  try{const u=new URL(value);if(u.protocol!=='https:'||u.hostname!==host||u.username||u.password||u.port)return null; if(u.search)return null; return u.href.replace(/\(/g,'%28').replace(/\)/g,'%29');}catch{return null;}
}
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
    rows.push({id:c.id,forumUrl:url,disposition,answer,humanReviewed:e.humanReviewed,officialLinks:docs});
  }
  const engine=synthesizeCrossCasePatterns(run.caseLedger,run.humanReviews);
  const doc={DOCUMENTATION_REVIEW_CANDIDATE:0,NO_CHANGE_CANDIDATE:0,UNRESOLVED:0},answers={COMPLETE:0,PARTIAL:0,INSUFFICIENT:0,UNKNOWN:0};
  for(const row of rows){doc[row.disposition]++;answers[row.answer]++;}
  if(engine.totalUniqueCases!==rows.length)throw Error('Case identity mismatch');
  const isTerminal=run.status==='COMPLETED_PENDING_HUMAN_REVIEW';
  return {status:isTerminal?'Analysis complete — human review pending':'Run not established as complete',total:rows.length,doc,answers,patterns:engine.establishedCandidatePatterns,confirmedPatterns:engine.humanConfirmedPatterns,verifiedDrafts:Number.isSafeInteger(run.writerReport?.verifiedDraftCount)?run.writerReport.verifiedDraftCount:null,rows,decision:rows.length===0?'No cases reviewed; do not infer outcomes.':!isTerminal?'Wait for the run to finish before making decisions.':doc.DOCUMENTATION_REVIEW_CANDIDATE===0?'Do not approve a document change from this run. Review missing evidence or provisionally keep existing guidance.':'Review candidate document changes before making a decision.'};
}
export function renderCustomerMarkdown(summary){
  const safeId=id=>String(id).replace(/[^a-zA-Z0-9_-]/g,'');
  return ['# Customer review summary','','## Decision','',summary.decision,'',summary.status,'',`Cases reviewed: ${summary.total}.`,'','## Document improvement decisions','',...Object.entries(summary.doc).map(([k,v])=>`- ${docLabels[k]}: ${v}`),`- Candidate patterns: ${summary.patterns}; human-confirmed patterns: ${summary.confirmedPatterns}.`,`- Verified revision drafts: ${summary.verifiedDrafts??'Not established'}.`,'','## Support answerability','',...Object.entries(summary.answers).map(([k,v])=>`- ${answerLabels[k]||'Unknown or not assessed'}: ${v}`),'','A decision to retain existing documentation is not proof that a generated answer is complete.','', '## Case evidence','',...summary.rows.map(r=>`- [${safeId(r.id)}](${r.forumUrl}) — ${docLabels[r.disposition]}; ${answerLabels[r.answer]||'Unknown'}; ${r.humanReviewed?'human decision recorded':'review pending'}.${r.officialLinks.length?' Archived cited sources: '+r.officialLinks.map((u,i)=>`[Source ${i+1}](${u})`).join(', ')+'.':' No accepted official citation recorded in the archived ledger.'}`),'','Internal audit retains full traces. This summary does not establish accuracy, device fixes, customer approval, or costs.'].join('\n');
}

// Standalone result view for design review, not the installed MV3 UI.
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nextAction = Object.freeze({
  DOCUMENTATION_REVIEW_CANDIDATE:'Ask a writer to review the evidence before approving a change.',
  NO_CHANGE_CANDIDATE:'Check the applicable version and whether the existing guidance answers the question.',
  UNRESOLVED:'Find missing facts or request an engineering review before proposing a change.'
});
export function renderCustomerHtml(run) {
  const s = customerSummary(run);
  const h = escapeHtml;
  const source = (url,label) => '<a href="'+h(url)+'" rel="noreferrer">'+h(label)+'</a>';
  const heading = 'Customer review — result preview';
  const cards = s.rows.map((row,i) => {
    const links = row.officialLinks.map((u,j)=>'<li>'+source(u,'Official source '+(j+1))+'</li>').join('');
    return '<article class="case"><h3>Case '+(i+1)+' <small>'+h(/^F-[a-f0-9]{12}$/i.test(row.id)?row.id:'Unrecognized identifier')+'</small></h3><p>'+source(row.forumUrl,'Open original developer question')+'</p><dl><dt>Documentation decision</dt><dd>'+h(docLabels[row.disposition])+'</dd><dt>Answer evidence</dt><dd>'+h(answerLabels[row.answer]||'Unknown or not assessed')+'</dd></dl><p><strong>Next action:</strong> '+h(nextAction[row.disposition])+'</p><details><summary>Official evidence ('+row.officialLinks.length+')</summary>'+(links?'<ul>'+links+'</ul>':'<p>No accepted official citation recorded.</p>')+'</details><p class="muted">'+(row.humanReviewed?'Human decision recorded.':'Review pending.')+'</p></article>';
  }).join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+heading+'</title><style>body{font:16px/1.55 system-ui,sans-serif;color:#171717;background:#fafafa;margin:0}main{max-width:58rem;margin:auto;padding:clamp(1rem,4vw,3rem)}h1{font-size:clamp(1.7rem,5vw,2.8rem);line-height:1.12}h2{font-size:1.35rem}h3{font-size:1.1rem;margin:0}section{padding:1.4rem 0;border-top:1px solid #c3c3c3}a{color:#143e91;text-underline-offset:.15em;overflow-wrap:anywhere}a:focus-visible,summary:focus-visible{outline:3px solid #143e91;outline-offset:4px}small,.muted{font-size:.85rem;color:#454545;font-weight:400;overflow-wrap:anywhere}.decision{border-left:4px solid #143e91;padding-left:1rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem}.case{background:#fff;border:1px solid #c3c3c3;padding:1rem}dl{margin:.5rem 0}dt{font-size:.85rem;color:#454545}dd{margin:0 0 .5rem;font-weight:600}summary{cursor:pointer}ul{padding-left:1.3rem}</style></head><body><main><p class="muted">TECHDOCS GUIDE / INTERNAL REVIEW PROTOTYPE</p><h1>'+heading+'</h1><p>Read the decision first. Open underlying sources when needed.</p><section class="decision"><h2>What should we do?</h2><p><strong>'+h(s.decision)+'</strong></p><p>'+h(s.status)+' · '+s.total+' unique cases.</p></section><section><h2>Two distinct outcomes</h2><div class="grid"><div><h3>Documentation</h3><ul>'+Object.entries(s.doc).map(([k,v])=>'<li>'+h(docLabels[k])+': '+v+'</li>').join('')+'</ul><p>Candidate patterns: '+s.patterns+'; confirmed: '+s.confirmedPatterns+'.</p></div><div><h3>Support answers</h3><ul>'+Object.entries(s.answers).map(([k,v])=>'<li>'+h(answerLabels[k]||'Unknown or not assessed')+': '+v+'</li>').join('')+'</ul><p>Retain is not proof of a complete answer.</p></div></div></section><section><h2>Review each case</h2><div class="grid">'+cards+'</div></section><footer class="muted">Archived classifications are not measured accuracy or device verification. Verified drafts: '+h(s.verifiedDrafts??'Not established')+'. Native plugin integration remains a separate acceptance step.</footer></main></body></html>';
}
