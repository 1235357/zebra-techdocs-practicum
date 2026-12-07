import {unfinishedDisposition} from './review-disposition.js';
import {digest, text, validatePacket, sourceLocator} from './core.js';
import {prepareAgentInputs} from './agent-handoff.js';
import {inspectAgentResponse} from './agent-response.js';
export const HEADERS=Object.freeze(['SPR Key','Feature/Component','Documentation Root Cause Category','Target TechDocs Page/Section','Root Cause Breakdown & Missing Content','Recommended TechDocs Action']);
const CATEGORIES=new Set(['Information sufficient','Hard to find','Hard to apply','Missing information','Conflicting documentation','Insufficient evidence']);
export const isReviewCategory=value=>CATEGORIES.has(value);
export function legacyDocumentEdition(sourceUrl){
 const match=new URL(sourceUrl).pathname.match(/^\/[^/]+\/(\d+(?:-\d+)+)\//);
 return match?match[1].replaceAll('-','.'):null;
}
export function documentEdition(sourceUrl){
 const u=new URL(sourceUrl);
 if(u.protocol!=='https:'||u.hostname!=='techdocs.zebra.com')return null;
 const rfid=u.pathname.match(/^\/dcs\/rfid\/android\/(\d+(?:-\d+){1,4})\//);
 return rfid?rfid[1].replaceAll('-','.'):legacyDocumentEdition(sourceUrl);
}
// Old archives recorded the nested RFID edition as unknown. Preserve their exact
// historical target and digest; only a new export gets the corrected edition.
export function validateRecordedEdition(sourceUrl,recorded){
 return recorded===documentEdition(sourceUrl)||(
   recorded===null&&legacyDocumentEdition(sourceUrl)===null&&documentEdition(sourceUrl)!==null
 );
}
export function csvCell(value){
  const v=String(value);
  // Spreadsheet cells must stay text, including Unicode and embedded line breaks.
  const safe=/^[\s\uFEFF]*[=+\-@]/u.test(v)||/^[\t\r\n]/u.test(v)?"'"+v:v;
  return '"'+safe.replaceAll('"','""')+'"';
}
export function csvRow(values){return values.map(csvCell).join(',')+'\r\n';}
function forumLocator(raw){
  if (!raw.trim()) return null;
  const s=sourceLocator(raw);
  const u=new URL(s.sourceUrl);
  if (u.hostname!=='developer.zebra.com') throw new Error('Use the official developer forum source URL or leave it blank for document discovery.');
  return s.sourceUrl;
}
export function targetReviewLocator(snapshot,heading,edition){
 const loc=snapshot.sectionLocator;
 const observed=loc?.status==='DOM_SECTION_BOUND'&&loc.headingText===heading;
 return (observed?snapshot.sourceUrl+'#'+loc.anchor+' | observed capture heading (not independently verified): '+heading:snapshot.sourceUrl+' | caller-entered section: '+heading)+' | URL edition: '+(edition||'unknown');
}
export async function buildClientExport(packet,ids,form,modelReceipt=null,recordedEdition=undefined){
  await validatePacket(packet);
  const input=await prepareAgentInputs(packet,ids,form.question);
  const forumUrl=forumLocator(text(form.forumUrl,'Forum source URL',8192,false));
  const feature=text(form.feature,'Feature/component',512);
  const category=text(form.category,'Barrier category',200);
  if(!isReviewCategory(category)) throw new Error('Select a supported barrier category.');
  const breakdown=text(form.breakdown,'Observed barrier and missing content',8192);
  const action=text(form.action,'Recommended action',32768);
  if(recordedEdition===undefined&&unfinishedDisposition(action))throw Error('Replace the draft placeholder with case-specific evidence before export.');
  const pattern=text(form.pattern,'Reusable writer guidance or reason to withhold it',8192);
  const section=text(form.section,'Section heading',512);
  const evidence=packet.snapshots.filter(s=>ids.includes(s.id));
  const byId=new Map(evidence.map(s=>[s.id,s]));
  const ordered=ids.map(id=>byId.get(id));
  const caseId='PUBLIC-'+(await digest({source:forumUrl||ordered[0].sourceUrl,question:input.question})).slice(0,24);
  const edition=recordedEdition===undefined?documentEdition(ordered[0].sourceUrl):recordedEdition;
  if(!validateRecordedEdition(ordered[0].sourceUrl,edition))throw Error("Invalid recorded edition.");
  const target=targetReviewLocator(ordered[0],section,edition);
  const inputSha=await digest(input);
  const modelResult=modelReceipt===null?null:await inspectAgentResponse(modelReceipt,input);
  const modelReceiptJsonSha256=modelReceipt===null?null:await digest(modelReceipt);
  const revisionId='REV-'+(await digest({caseId,target,feature,category,breakdown,action,pattern,inputSha,modelResult,modelReceiptJsonSha256})).slice(0,24);
  const values=[caseId,feature,category,target,breakdown,'[DRAFT — REVIEW REQUIRED] '+action];
  return {schema:'zebra-client-review/v1',caseId,revisionId,sourceType:forumUrl?'PUBLIC_FORUM_LINK_CALLER_ASSERTED':'PUBLIC_DOCUMENT_DISCOVERY',forumUrl,
    question:input.question,recommendationRaw:action,columns:[...HEADERS],row:values,writerGuidance:pattern,categoryProvenance:'CALLER_ENTERED_NOT_VERIFIED',targetHeading:section,documentEditionFromUrl:edition,installedVersion:null,
    evidence:ordered.map(s=>({...s})),evidenceInputSha256:inputSha,modelResult,modelReceiptJsonSha256,modelResultProvenance:modelResult===null?'NOT_IMPORTED':'MATCHED_LOCAL_RECEIPT_NOT_AUTHENTICATED',
    status:'DRAFT_REVIEW_REQUIRED',isSpr:false,answerApproved:false,publicationApproved:false,runtimeVerified:false,
    csv:'\uFEFF'+csvRow(HEADERS)+csvRow(values)};
}
