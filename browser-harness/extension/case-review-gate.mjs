import {collectClaimCandidates} from './claim-evidence-gate.mjs';
// Evidence-gated publication boundary: model agreement is not factual verification.
const ANSWERS=new Set(['COMPLETE','PARTIAL','INSUFFICIENT']);
const WRITER=new Set(['REVIEW_CANDIDATE','NO_CHANGE','INSUFFICIENT']);
const ROLES=['CASE_ANALYST','FRESH_COLD_REVIEW'];
const ID=/^[A-Za-z0-9_-]{1,64}$/;
function bounded(s,max){return typeof s==='string'&&s.trim().length>0&&s.length<=max}
function source(url,host){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname===host&&!u.username&&!u.password&&!u.port&&!u.search}catch{return false}}
export function preparePublicCaseBatch(batch){
 if(!Array.isArray(batch)||batch.length<1||batch.length>5)throw Error('Choose one to five public case candidates.');
 const ids=new Set();return batch.map(c=>{
  if(!c||!ID.test(c.id)||ids.has(c.id)||!bounded(c.edition,128)||!bounded(c.question,1200)||!source(c.forum_url,'developer.zebra.com')||!Array.isArray(c.evidence)||c.evidence.length<1||c.evidence.length>8)throw Error('Invalid public case scope.');
  ids.add(c.id);const evIds=new Set();
  const evidence=c.evidence.map(e=>{if(!e||!ID.test(e.id)||evIds.has(e.id)||!source(e.url,'techdocs.zebra.com')||!bounded(e.facts,1500))throw Error('Invalid or duplicate official evidence scope.');evIds.add(e.id);if(e.excerptLocator!==undefined&&(!e.excerptLocator||!Number.isInteger(e.excerptLocator.blockIndex)||e.excerptLocator.blockIndex<0||!Number.isInteger(e.excerptLocator.start)||!Number.isInteger(e.excerptLocator.end)||e.excerptLocator.start<0||e.excerptLocator.end-e.excerptLocator.start!==e.facts.length))throw Error('Invalid local excerpt locator');if(e.sourceScope!==undefined&&(!/^[a-f0-9]{64}$/.test(e.sourceDigest||'')||!['PATCH_FAMILY_UNVERIFIED','EXACT_EDITION_CANDIDATE'].includes(e.sourceScope)||!bounded(e.sourceEdition,32)||!bounded(e.sectionHeading,160)))throw Error('Invalid source scope metadata');return {id:e.id,facts:e.facts,...(e.sourceScope?{sourceScope:e.sourceScope,sourceEdition:e.sourceEdition,sectionHeading:e.sectionHeading}:{})}});
  // Intentionally send only the prepared question and short factual notes, not raw HTML, replies, IDs of users, or stored documents.
  const coverage=c.retrievalCoverage;if(coverage&&(!Array.isArray(coverage.covered)||!Array.isArray(coverage.missing)||[...coverage.covered,...coverage.missing].some(v=>typeof v!=='string'||!/^[a-z_]{1,64}$/.test(v))||coverage.covered.length+coverage.missing.length>24||new Set([...coverage.covered,...coverage.missing]).size!==coverage.covered.length+coverage.missing.length))throw Error('Invalid retrieval coverage metadata');return {id:c.id,edition:c.edition,question:c.question,evidence,...(coverage?{retrievalCoverage:{covered:[...coverage.covered],missing:[...coverage.missing],limitation:'Candidate retrieval, not answerability proof'}}:{})};
 });
}
export function parseRoleReceipt(batch,receipt,expectedRole){
 const shaped=preparePublicCaseBatch(batch),expected=new Map(shaped.map(c=>[c.id,c]));
 const fail=reason=>({role:expectedRole,status:'FORMAT_REJECTED',reason,cases:[]});
 if(!receipt||receipt.role!==expectedRole||typeof receipt.model!=='string'||receipt.finishReason!=='stop'||typeof receipt.content!=='string'||receipt.content.length>20000)return fail('Missing, truncated, or mismatched role response.');
 let rows;try{rows=JSON.parse(receipt.content)}catch{return fail('Invalid JSON.')}
 if(!Array.isArray(rows)||rows.length!==expected.size)return fail('Case coverage mismatch.');
 const seen=new Set(),keys='answer,answerability,evidence,id,missing,writerAction';
 for(const row of rows){
  if(!row||Object.keys(row).sort().join(',')!==keys||!expected.has(row.id)||seen.has(row.id)||!ANSWERS.has(row.answerability)||!WRITER.has(row.writerAction)||!Array.isArray(row.evidence)||(row.evidence.length<1&&!(row.answerability==='INSUFFICIENT'&&row.writerAction==='INSUFFICIENT'))||new Set(row.evidence).size!==row.evidence.length||!row.evidence.every(id=>expected.get(row.id).evidence.some(e=>e.id===id))||!bounded(row.answer,800)||!bounded(row.missing,400)||row.answer.trim().split(/\s+/).length>35||row.missing.trim().split(/\s+/).length>20)return fail('Invalid case schema or evidence binding.');
  seen.add(row.id);
 }
 return {role:expectedRole,status:'FORMAT_AND_SOURCE_SCOPE_VALID',reason:null,cases:rows};
}
export function reviewCaseRoles(batch,receipts){
 const valid=preparePublicCaseBatch(batch);
 const roles=ROLES.map(role=>{const rows=receipts.filter(r=>r?.role===role);return parseRoleReceipt(batch,rows.length===1?rows[0]:null,role)});
 const cases=valid.map(c=>{
  if(roles.some(r=>r.status!=='FORMAT_AND_SOURCE_SCOPE_VALID'))return {id:c.id,status:'MODEL_FORMAT_OR_COVERAGE_BLOCKED',approved:false};
  const [analyst,cold]=roles.map(r=>r.cases.find(x=>x.id===c.id));
  const disagreed=analyst.answerability!==cold.answerability||analyst.writerAction!==cold.writerAction;
  return {id:c.id,status:disagreed?'ROLE_DISAGREEMENT_REVIEW_REQUIRED':'AGREEMENT_NOT_SEMANTIC_VERIFICATION',analyst,cold,approved:false};
 });
 return {roles,cases,claimCandidates:collectClaimCandidates({cases}),claimVerification:'NOT_RUN',approvedAnswers:0,approvedRevisions:0,crossCasePattern:'NOT_ESTABLISHED',humanFindApply:'NOT_RUN',limitations:['Role agreement, valid format and known source IDs do not establish semantic correctness or independent pattern discovery.','A maintainer must adjudicate claims and applicability; no automatic publishing or customer causation.']};
}
export function checkExactIdentifierVerdicts(deterministicCheck,verdicts){
 const expected=deterministicCheck?.state==='DOCUMENT_IDENTIFIERS_DIFFER'?'DIFFER':deterministicCheck?.state==='DOCUMENT_IDENTIFIERS_AGREE'?'AGREE':null;
 if(!expected)return {status:'DETERMINISTIC_EVIDENCE_AMBIGUOUS',approved:false};
 if(!Array.isArray(verdicts)||verdicts.length!==2||verdicts.some(v=>v!==expected))return {status:'DETERMINISTIC_CONTRADICTION_OR_ABSTENTION',expected,verdicts,approved:false};
 return {status:'DETERMINISTIC_AND_ROLE_LABELS_MATCH_NOT_RUNTIME_PROOF',expected,verdicts,approved:false};
}
