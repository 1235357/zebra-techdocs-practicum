import {corpus} from './public-capture-corpus.js';
const stop=new Set(['the','and','for','with','from','how','can','does','when','what','this','that','are','not','using','use','please','datawedge','emdk','android','according']);
const terms=s=>new Set((s.toLowerCase().match(/[a-z][a-z0-9_]{2,}/g)||[]).filter(t=>!stop.has(t)));
export function findCaptureCandidates(question,product,edition,searchCorpus=corpus){
 if(typeof question!=='string'||!question.trim()||question.length>1000)throw Error('Enter a bounded question.');
 if(!searchCorpus.rows.some(row=>row.product===product&&row.edition===edition))return {route:'CLARIFY_OR_RETRIEVE_MORE',candidates:[],reason:'No exact matching archived edition. Do not substitute latest or infer installed release.'};
 // Explicit, source-bound comparison of two descriptions in the same captured document.
// Applies only to the identified DataWedge edition and result question, not device behavior.
 const text=question.toLowerCase();
 if(product==='datawedge'&&edition==='15.0'&&(/get_scanner_status|scanner\s+status/.test(text))&&/return|result|response|meaning/.test(text)){
  const same=searchCorpus.rows.filter(x=>x.url==='https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/');
  const a=same.find(x=>/Returns the status of the scanner currently selected/i.test(x.excerpt));
  const b=same.find(x=>/Returns a String of the name of the active DataWedge Profile/i.test(x.excerpt));
  if(a&&b&&a.capture_sha256===b.capture_sha256){
   return {route:'REVIEW_CONFLICT',reason:'Two descriptions in the same captured page refer to different results. A maintainer should confirm the return meaning; no automatic answer.',candidates:[a,b].map(x=>({...x,score:0,source_eligible:false})),writer_action:'Align the operation description, response meaning and example; verify the exact documented edition before editing.',review:{category:'Conflicting documentation',feature:'DataWedge GET_SCANNER_STATUS',section:'Return Values',breakdown:'The operation describes scanner status, while a return-description passage names the active profile. Both are from the same historical capture; runtime and current page must be verified.',pattern:'Cross-check API operation, result meaning, declared type, and example; test against distinct product families before generalizing.'}};
  }
 }
 // A second scoped editorial check: the Target URI heading and its value description are ambiguous.
 if(product==='stagenow'&&edition==='5.4'&&/target[\s_-]+uri/.test(text)&&/upload|copy|source|destination|remote|value|mean/.test(text)){
  const same=searchCorpus.rows.filter(x=>x.product===product&&x.edition===edition&&x.url==='https://techdocs.zebra.com/stagenow/5-4/csp/file/'&&x.anchor==='target-uri'&&x.heading==='Target URI');
  const a=same.find(x=>x.excerpt==='Used to enter the location (URI) of the file to copy from the device to a remote server.');
  const b=same.find(x=>x.excerpt==='String containing the URI of the source file');
  if(a&&b&&a.capture_sha256===b.capture_sha256){
    return {route:'REVIEW_CONFLICT',reason:'The Target URI heading and source-file value description may be ambiguous for an upload. A maintainer should confirm source versus destination; no automatic answer.',candidates:[a,b].map(x=>({...x,score:0,source_eligible:false})),writer_action:'Verify the upload example and expected URI role, then align the Target URI heading, description, accepted value and example.',review:{category:'Insufficient evidence',feature:'StageNow File Manager — Target URI',section:'Target URI',breakdown:'The historical Target URI section describes copying from the device to a remote server, but the value description names a source file. The intended URI role is not established by these excerpts; confirm the current page and behavior.',pattern:'Check whether parameter names, descriptions, accepted values and examples consistently distinguish source and destination. Validate distinct document families before generalizing.'}};
  }
 }
 const q=[...terms(question)],matches=[];
 // Narrow explicit operation check: a candidate must contain the operation term, not just product words.
 const operations=new Set(['release','register','unregister','start','stop','enable','disable','export','import','configure','save','restore','delete','update','install','connect','disconnect']);
 const requested=q.filter(t=>operations.has(t));
 const identifiers=[...new Set(question.match(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g)||[])];
 for(const row of searchCorpus.rows){
  if(row.product!==product||row.edition!==edition)continue;
  const text=row.title+' '+row.heading+' '+row.excerpt;
  const h=terms(row.title+' '+row.heading),b=terms(row.excerpt);
  if(requested.some(t=>!h.has(t)&&!b.has(t)))continue;
  if(identifiers.some(id=>!text.includes(id)))continue;
  const score=q.reduce((n,t)=>n+3*Number(h.has(t))+Number(b.has(t)),0);
  if(score>0)matches.push({...row,score,source_eligible:false});
 }
 matches.sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url)||a.heading.localeCompare(b.heading)||a.excerpt.localeCompare(b.excerpt));
 const candidates=[],seen=new Set();
 for(const row of matches){const k=JSON.stringify([row.url,row.excerpt]);if(seen.has(k))continue;seen.add(k);candidates.push(row);if(candidates.length===5)break;}
 return {route:candidates.length?'REVIEW_CANDIDATES':'RETRIEVE_MORE',candidates,reason:candidates.length?'Historical candidate passages. Review relevance and applicable release before using evidence.':'No matching candidate in this limited archive; retrieve more evidence.'};
}
