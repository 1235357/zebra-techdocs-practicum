import {synthesizeCrossCasePatterns,computeEffectiveCaseDisposition,ANSWERABILITY_VALUES,readEvidenceAnswer,buildEvidenceAnswer} from './domain-skills.mjs';
import {normalizeForumUrl} from './forum-author-intake.mjs';
import {versionReviewRows} from './harness-exporter.mjs';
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
    let url;
    try { url=normalizeForumUrl(c.forum_url); } catch { throw new TypeError('Invalid public case identity'); }
    if(typeof c.id!=='string') throw new TypeError('Invalid public case identity');
    const canon=String(c.forum_url).replace(/\/$/,'').toLowerCase(),fp=c.questionSha256||canon;
    if(seenUrl.has(canon)||seenFingerprint.has(fp))continue;
    seenUrl.add(canon);seenFingerprint.add(fp);
    const e=computeEffectiveCaseDisposition(c,run.humanReviews);
    const disposition=docLabels[e.effectiveDisposition]?e.effectiveDisposition:'UNRESOLVED';
    const answer=ANSWERABILITY_VALUES.includes(c.answerability)?c.answerability:'UNKNOWN';
    const docs=[...new Set((c.verifiedClaims||[]).flatMap(x=>x.citations||[]).filter(x=>x.valid===true && x.sourceScope==='EXACT_EDITION_CANDIDATE').map(x=>{
      const item=(c.evidence||[]).find(ev=>ev.id===x.evidenceId && ev.sourceScope==='EXACT_EDITION_CANDIDATE' && ev.url===x.url);
      return item ? publicUrl(item.url,'techdocs.zebra.com') : null;
    }).filter(Boolean))];
    const checkedExcerpts=readEvidenceAnswer(c) ? [...buildEvidenceAnswer(c)].map(([text,url])=>({text,url})) : [];
    rows.push({id:c.id,title:publicTitle(c.title),forumUrl:url,disposition,answer,humanReviewed:e.humanReviewed,officialLinks:docs,checkedExcerpts});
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
  const checkedCaseCount=rows.filter(r=>r.checkedExcerpts.length>0).length;
  const versionChecks=versionReviewRows(run.skippedCases).filter(r=>!seenUrl.has(r.forumUrl.toLowerCase()));

  return {status:isTerminal?'Analysis complete — human review pending':'Run not established as complete',total:rows.length,doc,answers,checkedCaseCount,versionChecks,patterns:engine.establishedCandidatePatterns,confirmedPatterns:engine.humanConfirmedPatterns,patternDetails,retained,verifiedDrafts:Number.isSafeInteger(run.writerReport?.verifiedDraftCount)?run.writerReport.verifiedDraftCount:null,rows,decision:rows.length===0?'No cases reviewed; do not infer outcomes.':!isTerminal?'Wait for the run to finish before making decisions.':doc.DOCUMENTATION_REVIEW_CANDIDATE===0?'Do not approve a document change from this run. Review missing evidence or provisionally keep existing guidance.':'Review candidate document changes before making a decision.'};
}

// Offline customer export, adapted from the existing #65 review prototype; no scripts or model calls.
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nextAction = Object.freeze({
  DOCUMENTATION_REVIEW_CANDIDATE:'Ask a writer to review the evidence before approving a change.',
  NO_CHANGE_CANDIDATE:'Check the applicable version and whether the existing guidance answers the question.',
  UNRESOLVED:'Find missing facts or request an engineering review before proposing a change.'
});
export function renderCustomerHtml(run, {recordedExample=false} = {}) {
  const s = customerSummary(run);
  const h = escapeHtml;
  const source = (url,label) => '<a href="'+h(url)+'" rel="noreferrer">'+h(label)+'</a>';
  const heading = recordedExample ? 'Recorded example — TechDocs review' : 'TechDocs review — shareable results';
  const exampleNotice=recordedExample?'<p><strong>Recorded public case replay.</strong> This example reconstructs excerpts from a committed research archive. No new model call, device test, or live document check was performed.</p>':'';
  const patternHtml = s.patternDetails.length?s.patternDetails.map(p=>'<div class="case"><h3>'+h(p.title)+'</h3><p>'+p.independentCases+' independent cases · '+h(p.scope)+' · '+h(p.status)+'</p><p><strong>Next step:</strong> '+h(p.action)+'</p><ul>'+p.supporting.map(r=>'<li>'+source(r.forumUrl,r.title)+(r.officialLinks.length?'<ul>'+r.officialLinks.map((u,i)=>'<li>'+source(u,'Official source '+(i+1))+'</li>').join('')+'</ul>':'<p>No accepted official citation recorded.</p>')+'</li>').join('')+'</ul></div>').join(''):'<p>No candidate pattern is established in this run.</p>';
  const retainedHtml=s.retained.map(r=>'<li>'+source(r.forumUrl,r.title)+' — provisional retain.</li>').join('');

  const versionHtml=s.versionChecks.length?'<section><h2>Confirm the installed version</h2><p>These questions were not included in the reviewed-case counts.</p><ul>'+s.versionChecks.map(r=>'<li>'+source(r.forumUrl,'Original question')+' — '+h(r.message)+'</li>').join('')+'</ul></section>':'';
  const cards = s.rows.map(row => {
    const links = row.officialLinks.map((u,j)=>'<li>'+source(u,'Official source '+(j+1))+'</li>').join('');
    const checked = row.checkedExcerpts.length ? '<ul>'+row.checkedExcerpts.map(e=>'<li><p>'+h(e.text.slice(1,-(e.url.length+2)))+'</p>'+source(e.url,'Official TechDocs excerpt')+'</li>').join('')+'</ul>' : '<p>No reproducible answer excerpts in this run. Do not use this as a support answer.</p>';
    return '<article class="case"><h3>'+h(row.title)+' <small>'+h(/^F-[a-f0-9]{12}$/i.test(row.id)?row.id:'Unrecognized identifier')+'</small></h3><p>'+source(row.forumUrl,'Open original developer question')+'</p><dl><dt>Documentation decision</dt><dd>'+h(docLabels[row.disposition])+'</dd><dt>Recorded answerability</dt><dd>'+h(answerLabels[row.answer]||'Unknown or not assessed')+'</dd></dl><p><strong>Next action:</strong> '+h(nextAction[row.disposition])+'</p><h4>Current answer evidence</h4>'+checked+'<details><summary>Recorded exact-edition citations ('+row.officialLinks.length+')</summary><p>These citations are historical review leads, not a complete or currently verified answer.</p>'+(links?'<ul>'+links+'</ul>':'<p>No exact-edition citation recorded.</p>')+'</details><p class="muted">'+(row.humanReviewed?'Human decision recorded.':'Review pending.')+'</p></article>';
  }).join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>'+heading+'</title><style>body{font:16px/1.55 system-ui,sans-serif;color:#171717;background:#fafafa;margin:0}main{max-width:58rem;margin:auto;padding:clamp(1rem,4vw,3rem)}h1{font-size:clamp(1.7rem,5vw,2.8rem);line-height:1.12}h2{font-size:1.35rem}h3{font-size:1.1rem;margin:0}section{padding:1.4rem 0;border-top:1px solid #c3c3c3}a{color:#143e91;text-underline-offset:.15em;overflow-wrap:anywhere}a:focus-visible,summary:focus-visible{outline:3px solid #143e91;outline-offset:4px}small,.muted{font-size:.85rem;color:#454545;font-weight:400;overflow-wrap:anywhere}.decision{border-left:4px solid #143e91;padding-left:1rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem}.case{background:#fff;border:1px solid #c3c3c3;padding:1rem}dl{margin:.5rem 0}dt{font-size:.85rem;color:#454545}dd{margin:0 0 .5rem;font-weight:600}summary{cursor:pointer}ul{padding-left:1.3rem}</style></head><body><main><p class="muted">TECHDOCS GUIDE / REVIEW EXPORT</p><h1>'+heading+'</h1><p>Read the decision first. Open underlying sources when needed.</p>'+exampleNotice+'<section class="decision"><h2>What should we do?</h2><p><strong>'+h(s.decision)+'</strong></p><p>'+h(s.status)+' · '+s.total+' unique cases.</p></section><section><h2>Two distinct outcomes</h2><div class="grid"><div><h3>Documentation</h3><ul>'+Object.entries(s.doc).map(([k,v])=>'<li>'+h(docLabels[k])+': '+v+'</li>').join('')+'</ul><p>Candidate patterns: '+s.patterns+'; confirmed: '+s.confirmedPatterns+'.</p></div><div><h3>Support answers</h3><ul>'+Object.entries(s.answers).map(([k,v])=>'<li>'+h(answerLabels[k]||'Unknown or not assessed')+': '+v+'</li>').join('')+'</ul><p>Retain is not proof of a complete answer.</p><p>Cases with reproducible answer excerpts: '+s.checkedCaseCount+' of '+s.total+'.</p><p>Recorded answerability is a run classification, not device verification.</p></div></div></section><section><h2>Patterns and counterexamples</h2>'+patternHtml+'<p>Across this run: '+s.retained.length+' provisional retain and '+s.doc.UNRESOLVED+' unresolved cases. These are not pattern-specific counterexamples.</p>'+(retainedHtml?'<ul>'+retainedHtml+'</ul>':'')+'</section>'+versionHtml+'<section><h2>Review each case</h2><div class="grid">'+cards+'</div></section><footer class="muted">Archived classifications are not measured accuracy or device verification. Verified drafts: '+h(s.verifiedDrafts??'Not established')+'. No installation or API key is required to read this file. Device behavior and customer acceptance are not verified.</footer></main></body></html>';
}
