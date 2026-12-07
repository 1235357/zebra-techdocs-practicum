import {openReviewArchive} from './review-archive.js';
import {digest, verifySnapshot, text, sourceLocator, emptyPacket} from './core.js';
import {HEADERS,isReviewCategory,documentEdition,validateRecordedEdition,targetReviewLocator} from './client-export.js';
import {prepareAgentInputs} from './agent-handoff.js';

// A family label is operator asserted, not a discovered independent pattern or publication approval.
export async function summarizeFamily(records, label){
  const familyLabel=text(label,'Family label',512);
  if(!Array.isArray(records)||records.length<1||records.length>50)throw new Error('Choose 1–50 case review JSON files.');
  const revisions=new Map(),caseGroups=new Map(),forumUrls=new Set(),pages=new Set(),editions=new Set(),categories=new Map(),caseCategories=new Map();
  for(const r of records){
    if(!r || r.schema!=='zebra-client-review/v1'||r.isSpr!==false||r.answerApproved!==false||r.publicationApproved!==false||r.runtimeVerified!==false||
       r.status!=='DRAFT_REVIEW_REQUIRED'||typeof r.caseId!=='string'||!/^PUBLIC-[a-f0-9]{24}$/.test(r.caseId)||
       typeof r.revisionId!=='string'||!/^REV-[a-f0-9]{24}$/.test(r.revisionId)||
       !Array.isArray(r.columns)||JSON.stringify(r.columns)!==JSON.stringify(HEADERS)||
       !Array.isArray(r.row)||r.row.length!==6||r.row[0]!==r.caseId||!r.row.every(x=>typeof x==='string')||
       !Array.isArray(r.evidence)||r.evidence.length<1||r.evidence.length>8)throw new Error('Unsupported or non-draft case review.');
    const forum=r.sourceType==='PUBLIC_FORUM_LINK_CALLER_ASSERTED';
    if(!forum && r.sourceType!=='PUBLIC_DOCUMENT_DISCOVERY')throw new Error('Unsupported source type.');
    if(forum){if(sourceLocator(r.forumUrl).sourceUrl!==r.forumUrl||new URL(r.forumUrl).hostname!=='developer.zebra.com')throw new Error('Invalid public forum link.');}
    else if(r.forumUrl!==null)throw new Error('Document-discovery case cannot claim a forum.');
    for(const s of r.evidence)if(!await verifySnapshot(s))throw new Error('Evidence snapshot integrity failed.');
    const expected='PUBLIC-'+(await digest({source:forum?r.forumUrl:r.evidence[0].sourceUrl,question:text(r.question,'Question',8192)})).slice(0,24);
    if(expected!==r.caseId)throw new Error('Case ID does not match source and question.');
    const recInput=await prepareAgentInputs({...emptyPacket(),snapshots:r.evidence},r.evidence.map(s=>s.id),r.question);
    const inputSha=await digest(recInput);
    if(r.evidenceInputSha256!==inputSha)throw new Error('Evidence input digest mismatch.');
    const feature=text(r.row[1],'Feature/component',512),category=text(r.row[2],'Barrier category',200),breakdown=text(r.row[4],'Observed barrier',8192),action=text(r.recommendationRaw,'Recommended action',32768),pattern=text(r.writerGuidance,'Writer guidance',8192);
    const target=r.row[3],edition=r.documentEditionFromUrl,heading=text(r.targetHeading,'Section heading',512);
    if(!isReviewCategory(category)||r.categoryProvenance!=='CALLER_ENTERED_NOT_VERIFIED'||!validateRecordedEdition(r.evidence[0].sourceUrl,edition)||r.installedVersion!==null)throw new Error('Category or edition metadata does not match the case review.');
    if(target!==targetReviewLocator(r.evidence[0],heading,edition)||r.row[5]!=='[DRAFT — REVIEW REQUIRED] '+action)throw new Error('Review row does not match the draft contract.');
    if((r.modelResult===null)!==(r.modelReceiptJsonSha256===null)|| (r.modelReceiptJsonSha256!==null&&!/^[a-f0-9]{64}$/.test(r.modelReceiptJsonSha256)))throw new Error('Invalid model summary identity.');
    const revision='REV-'+(await digest({caseId:r.caseId,target,feature,category,breakdown,action,pattern,inputSha,modelResult:r.modelResult,modelReceiptJsonSha256:r.modelReceiptJsonSha256})).slice(0,24);
    if(revision!==r.revisionId)throw new Error('Revision ID does not match the case review.');

    const hash=await digest(r);
    if(revisions.has(r.revisionId)){
      if(revisions.get(r.revisionId)!==hash)throw new Error('Conflicting records share the same revision ID.');
      continue;
    }
    revisions.set(r.revisionId,hash);
    const list=caseGroups.get(r.caseId)||[];list.push(r.revisionId);caseGroups.set(r.caseId,list);
    if(forum)forumUrls.add(r.forumUrl);
    for(const s of r.evidence){pages.add(s.sourceUrl);const edition=documentEdition(s.sourceUrl);if(edition)editions.add(edition);}
    categories.set(r.row[2],(categories.get(r.row[2])||0)+1);
    const perCase=caseCategories.get(r.caseId)||new Set();perCase.add(r.row[2]);caseCategories.set(r.caseId,perCase);
  }
  const caseCategoryCounts=new Map();let casesWithCategoryDisagreement=0;
  for(const set of caseCategories.values()){if(set.size!==1){casesWithCategoryDisagreement++;continue;}const category=[...set][0];caseCategoryCounts.set(category,(caseCategoryCounts.get(category)||0)+1);}
  return {schema:'zebra-family-summary/v1',familyLabel,groupingProvenance:'OPERATOR_ASSERTED_NOT_INDEPENDENTLY_VALIDATED',
    uniqueCaseIds:caseGroups.size,uniqueRevisionIds:revisions.size,distinctForumUrls:forumUrls.size,
    distinctSourcePages:pages.size,documentEditions:[...editions].sort(),revisionCategoryCounts:Object.fromEntries(categories),caseCategoryCounts:Object.fromEntries(caseCategoryCounts),casesWithCategoryDisagreement,
    caseRevisions:Object.fromEntries(caseGroups),sourcePages:[...pages].sort(),forumUrls:[...forumUrls].sort(),
    independentCaseCount:null,generalRecommendationApproved:false,customerOutcomeMeasured:false,
    status:forumUrls.size<2?'INSUFFICIENT_DISTINCT_FORUM_SOURCES':'REQUIRES_INDEPENDENT_BARRIER_REVIEW',
    warning:'Repeated editions, revisions and even distinct URLs do not establish independent developer barriers. Case categories count a stable case once, and cases with category disagreement are counted separately. A reviewer must assess independence and counterexamples.'};
}

// Reopen and verify detailed artifacts before projecting their existing draft record.
export async function summarizeFamilyArchives(records,label){
 if(!Array.isArray(records)||records.length<1||records.length>50)throw Error('Choose 1–50 case review or detailed archive JSON files.');
 const projected=[];
 for(const original of records){
   if(original?.schema==='zebra-portable-review/v1'){
     await openReviewArchive(original);
     projected.push(original.record);
   }else projected.push(original);
 }
 return summarizeFamily(projected,label);
}
