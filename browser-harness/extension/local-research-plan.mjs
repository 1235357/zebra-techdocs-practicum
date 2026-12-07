import {buildWorkspaceCaseBatch} from './workspace-case-builder.mjs';
// Local, deterministic inventory only. It does not invoke a model or collect new URLs.
export function planLocalResearch({authors,official,generic,priorRuns=[],conflicts=[]}){
 if(!Array.isArray(authors)||authors.length>60||!Array.isArray(priorRuns)||priorRuns.length>50||!Array.isArray(conflicts))throw Error('Local research scope exceeds bounds');
 const canonical=url=>String(url).replace(/\/$/,'');
 const prior=new Set(priorRuns.flatMap(r=>r.batch.map(c=>canonical(c.forum_url))));
 const excluded=new Set(prior),batches=[],states=new Map();
 for(let i=0;i<12;i++){
  const r=buildWorkspaceCaseBatch(authors,official,generic,{excludeForumUrls:excluded});
  for(const x of r.skipped)if(!states.has(canonical(x.forumUrl)))states.set(canonical(x.forumUrl),{url:x.forumUrl,state:x.reason});
  if(!r.batch.length)break;
  const number=i+1;const cases=r.batch.map(x=>({id:x.id,url:x.forum_url,edition:x.edition}));
  batches.push({number,cases,modelRun:false});
  for(const c of cases){const key=canonical(c.url);excluded.add(key);states.set(key,{url:c.url,caseId:c.id,state:'READY',batch:number})}
 }
 for(const a of authors)if(prior.has(canonical(a.sourceUrl)))states.set(canonical(a.sourceUrl),{url:a.sourceUrl,state:'PRIOR_MODEL_RUN_EXISTS'});
 for(const c of conflicts)states.set(canonical(c.url),{url:c.url,state:'AUTHOR_SOURCE_CHANGED_REVIEW_REQUIRED'});
 const cases=[...states.values()];return {total:cases.length,ready:cases.filter(x=>x.state==='READY').length,prior:cases.filter(x=>x.state==='PRIOR_MODEL_RUN_EXISTS').length,withheld:cases.filter(x=>!['READY','PRIOR_MODEL_RUN_EXISTS'].includes(x.state)).length,batches,cases,modelRun:false,approved:false};
}
