import {interpretReportedVersions} from './reported-version-timeline.mjs';
// Candidate routing does not equate a version mention with verified installed software.
const mapping={'datawedge':'datawedge','enterprise browser':'enterprise-browser','emdk for android':'emdk-for-android','emdk for xamarin':'emdk-for-xamarin','stagenow':'stagenow','enterprise home screen':'ehs'};
const genericTerms=new Set(['zebra','techdocs','technologies','document','guide','reference','version','android','emdk','enterprise','browser','xamarin']);
function score(a,d){const text=(a.title+' '+a.authorQuestion).toLowerCase();const terms=[...new Set((d.title+' '+d.blocks.filter(b=>/^H[1-4]$/.test(b.tag)).map(b=>b.text).join(' ')).toLowerCase().match(/[a-z][a-z0-9_]{3,}/g)||[])].filter(t=>!genericTerms.has(t));return terms.reduce((n,t)=>n+Number(text.includes(t)||text.includes(t.replace(/ing$|s$/,''))),0)}
const candidate=d=>({digest:d.digest,url:d.url,edition:d.edition,product:d.product,title:d.title});
export function routeAuthorCases(authors,official,generic=[]){
 return authors.map(a=>{
  const timeline=interpretReportedVersions(a);const base={authorDigest:a.digest,forumUrl:a.sourceUrl,title:a.title,versionMentions:a.versionMentions,timeline,currentMention:timeline.current};
  if(!timeline.current)return {...base,state:'CLARIFY_VERSION',candidateSources:[],approved:false};
  const v=timeline.current,exactProduct=mapping[v.product],inferredUnverified=Boolean(a.versionInferredUnverified);
  const text=a.title+' '+a.authorQuestion;
  if(v.product==='datawedge'&&!inferredUnverified){
   const matches=official.filter(r=>{const op=String(r.evidence?.operation||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return op&&r.evidence.edition===v.version&&new RegExp('\\b'+op+'\\b','i').test(text)});
   if(matches.length)return {...base,state:'SOURCE_CANDIDATES_REQUIRE_APPLICABILITY_REVIEW',candidateSources:matches.map(r=>({digest:r.digest,url:r.evidence.url,edition:r.evidence.edition,operation:r.evidence.operation})),approved:false};
  }
  const exact=generic.filter(d=>d.product===exactProduct&&d.edition===v.version).map(d=>({...candidate(d),topicScore:score(a,d)})).sort((a,b)=>b.topicScore-a.topicScore);
  if(exact.length&&!inferredUnverified)return {...base,state:'EXACT_EDITION_DOCUMENT_CANDIDATES_REQUIRE_TOPIC_REVIEW',candidateSources:exact,approved:false};
  const family=generic.filter(d=>(d.product===exactProduct||(v.product==='emdk'&&d.product.startsWith('emdk-for-'))||(v.product==='emdk for maui'&&d.product==='emdk-for-xamarin'))&&(v.version===d.edition||v.version.startsWith(d.edition+'.'))).map(d=>({...candidate(d),topicScore:score(a,d)})).sort((a,b)=>b.topicScore-a.topicScore);
  if(family.length)return {...base,state:'PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED',candidateSources:family,approved:false};
  return {...base,state:v.product==='datawedge'?'NEEDS_EXACT_EDITION_OPERATION_EVIDENCE':'NEEDS_MATCHING_PRODUCT_VERSION_SOURCE',candidateSources:[],approved:false};
 });
}
