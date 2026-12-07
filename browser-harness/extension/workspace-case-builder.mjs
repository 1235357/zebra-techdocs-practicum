import {selectIntentSections} from './intent-section-selection.mjs';
import {routeAuthorCases} from './forum-case-route.mjs';
import {preparePublicCaseBatch} from './case-review-gate.mjs';
function redact(text){return text.replace(/\n(?:thanks|thank you|regards|best)[^\n]*\n(?:\s*\n)*[^\n]{0,60}$/i,'\n[SIGNATURE OMITTED]').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[EMAIL REDACTED]').replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g,'[IP REDACTED]').replace(/\b(?:serial(?:\s+number)?|imei|mac(?:\s+address)?)\s*[:#=]?\s*[A-Z0-9:-]{6,}\b/gi,'[DEVICE IDENTIFIER REDACTED]').replace(/\b\d{8,}\b/g,'[LONG IDENTIFIER REDACTED]')}
export function buildWorkspaceCaseBatch(authors,official,generic,{excludeForumUrls=new Set()}={}){
 if(!(excludeForumUrls instanceof Set))throw Error('Prior case scope must be a set');
 const canonical=url=>String(url).replace(/\/$/,'');const excluded=new Set([...excludeForumUrls].map(canonical));
 const routes=routeAuthorCases(authors,official,generic),batch=[],skipped=[];
 for(const r of routes){
  if(excluded.has(canonical(r.forumUrl))){skipped.push({forumUrl:r.forumUrl,reason:'PRIOR_MODEL_RUN_EXISTS'});continue}
  if(!r.candidateSources.length||batch.length>=5){skipped.push({forumUrl:r.forumUrl,reason:r.candidateSources.length?'BATCH_LIMIT':'NO_MATCHING_SOURCE'});continue}
  const a=authors.find(x=>x.digest===r.authorDigest),question=redact(a.title+'\n'+a.authorQuestion);
  const limited=question.length>1150?question.slice(0,700)+'\n[OMITTED MIDDLE FOR PREVIEW]\n'+question.slice(-400):question;
  const evidence=[];const docs=r.candidateSources.slice(0,4).map(c=>generic.find(x=>x.digest===c.digest)).filter(Boolean);
  const selected=selectIntentSections(docs,question,8);
  for(const s of selected.sections){const d=s.doc;const localUrl=s.anchor?d.url+'#'+s.anchor:d.url;const scope=r.state==='PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED'?'PATCH_FAMILY_UNVERIFIED':'EXACT_EDITION_CANDIDATE';evidence.push({id:'E'+(evidence.length+1),url:localUrl,facts:s.excerpt.text,sourceScope:scope,sourceDigest:d.digest,sourceEdition:d.edition,sectionHeading:s.heading.slice(0,160),excerptLocator:{blockIndex:s.excerpt.blockIndex,start:s.excerpt.start,end:s.excerpt.end}})}
  for(const c of r.candidateSources.slice(0,4)){if(evidence.length>=8)break;const x=official.find(y=>y.digest===c.digest);if(x?.evidence){const e=x.evidence;for(const [heading,text] of [['Return values',e.returnValueStatement],['Receiver example',e.receiverExample]]){if(evidence.length>=8)break;evidence.push({id:'E'+(evidence.length+1),url:e.url,facts:text.slice(0,850),sourceScope:'EXACT_EDITION_CANDIDATE',sourceDigest:x.digest,sourceEdition:e.edition,sectionHeading:heading})}}}
  if(!evidence.length){skipped.push({forumUrl:r.forumUrl,reason:'NO_RELEVANT_SECTION_CANDIDATE'});continue}
  const v=r.currentMention||a.versionMentions[0];const edition=('Reported '+v.product+' '+v.version+(r.state==='PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED'?'; product or patch family unverified':'')).slice(0,128);
  batch.push({id:'F-'+a.digest.slice(0,12),edition,question:limited,forum_url:a.sourceUrl,authorDigest:a.digest,routeState:r.state,retrievalCoverage:{covered:selected.covered,missing:selected.missing,limitation:'Candidate retrieval, not answerability proof'},evidence});
 }
 if(batch.length)preparePublicCaseBatch(batch);
 return {batch,skipped,provenance:'LOCAL_AUTHOR_AND_OFFICIAL_RECEIPT_CANDIDATES_REQUIRE_TOPIC_AND_APPLICABILITY_REVIEW'}
}
