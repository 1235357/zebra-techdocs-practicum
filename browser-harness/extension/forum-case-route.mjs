import {interpretReportedVersions} from './reported-version-timeline.mjs';
// Candidate routing does not equate a version mention with verified installed software.
const mapping={'datawedge':'datawedge','enterprise browser':'enterprise-browser','emdk for android':'emdk-for-android','emdk for xamarin':'emdk-for-xamarin','stagenow':'stagenow','enterprise home screen':'ehs'};
const genericTerms=new Set([
 'zebra','techdocs','technologies','document','guide','reference','version','android','emdk','enterprise','browser','xamarin',
 'scanner','scanning','profile','barcode','intent','output','status','config','device','error','issue','working','fails','enable','disable','mobile','application','button','screen',
 'system','default','custom','values','setting','settings','overview','feature','example','return','using','should','would','could','there','which','about','after','before'
]);
const genericLeafSlugs=new Set(['file','index','guide','about','setup','settings','api','overview','parameters','notes','faq','samples','troubleshooting']);
const compact=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function normalizeMinorLine(version){
 const m=String(version||'').trim().match(/^(\d+)\.(\d+)((?:\.\d+){0,2})$/);
 if(!m)return null;
 return {minor:`${m[1]}.${m[2]}`,isPatch:Boolean(m[3])};
}
function urlLeaf(rawUrl){
 const parts=String(rawUrl||'').split('#')[0].split('?')[0].split('/').filter(Boolean);
 return parts.length?parts[parts.length-1]:'';
}
function score(a,d){
 const rawText=(a.title+' '+a.authorQuestion).toLowerCase();
 const compactText=compact(rawText);
 const h1Text=(d.blocks||[]).filter(b=>b.tag==='H1').map(b=>b.text).join(' ');
 const leaf=urlLeaf(d.url);
 const leafNorm=compact(leaf);
 const h1Norm=compact(h1Text);
 const titlePhrase=String(d.title||'').toLowerCase().replace(/\s+/g,' ').trim();
 let total=0;
 if(leafNorm.length>=4&&!genericLeafSlugs.has(leaf.toLowerCase())&&!genericTerms.has(leafNorm)&&compactText.includes(leafNorm))total+=8;
 else if(h1Norm.length>=5&&!genericLeafSlugs.has(h1Norm)&&!genericTerms.has(h1Norm)&&compactText.includes(h1Norm))total+=8;
 else if(titlePhrase.includes(' ')&&titlePhrase.length>=8&&rawText.includes(titlePhrase))total+=8;
 const headingTerms=[...new Set((d.title+' '+(d.blocks||[]).filter(b=>/^H[1-4]$/.test(b.tag)).map(b=>b.text).join(' ')).toLowerCase().match(/[a-z][a-z0-9_]{3,}/g)||[])].filter(t=>!genericTerms.has(t));
 total+=headingTerms.reduce((n,t)=>n+Number(rawText.includes(t)||rawText.includes(t.replace(/ing$|s$/,''))),0);
 const bodyTerms=[...new Set(((d.blocks||[]).filter(b=>!/^H[1-4]$/.test(b.tag)).map(b=>b.text).join(' ')).toLowerCase().match(/[a-z][a-z0-9_]{5,}/g)||[])].filter(t=>!genericTerms.has(t));
 total+=bodyTerms.reduce((n,t)=>n+Number(rawText.includes(t)),0);
 return total;
}
const candidate=d=>({digest:d.digest,url:d.url,edition:d.edition,product:d.product,title:d.title});
export function routeAuthorCases(authors,official,generic=[]){
 return authors.map(a=>{
  const timeline=interpretReportedVersions(a);const base={authorDigest:a.digest,forumUrl:a.sourceUrl,title:a.title,versionMentions:a.versionMentions,timeline,currentMention:timeline.current};
  if(!timeline.current)return {...base,state:'CLARIFY_VERSION',candidateSources:[],approved:false};
  const v=timeline.current,exactProduct=mapping[v.product],inferredUnverified=Boolean(a.versionInferredUnverified);
  const attachedSet=new Set((a.explicitlyAttachedOfficialUrls||[]).map(u=>String(u||'').split('#')[0].replace(/\/$/,'')+'/'));
  const isAttached=d=>attachedSet.has(String(d.url||'').split('#')[0].replace(/\/$/,'')+'/');
  const text=a.title+' '+a.authorQuestion;
  if(v.product==='datawedge'&&!inferredUnverified){
   const matches=official.filter(r=>{const op=String(r.evidence?.operation||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return op&&r.evidence.edition===v.version&&new RegExp('\\b'+op+'\\b','i').test(text)});
   if(matches.length)return {...base,state:'SOURCE_CANDIDATES_REQUIRE_APPLICABILITY_REVIEW',candidateSources:matches.map(r=>({digest:r.digest,url:r.evidence.url,edition:r.evidence.edition,operation:r.evidence.operation})),approved:false};
  }
  const exact=generic.filter(d=>d.product===exactProduct&&d.edition===v.version).map(d=>({...candidate(d),topicScore:score(a,d),_attached:isAttached(d)})).filter(d=>d.topicScore>=1||d._attached).sort((x,y)=>y.topicScore-x.topicScore).map(({_attached,...rest})=>rest);
  if(exact.length&&!inferredUnverified)return {...base,state:'EXACT_EDITION_DOCUMENT_CANDIDATES_REQUIRE_TOPIC_REVIEW',candidateSources:exact,approved:false};
  const normVer=normalizeMinorLine(v.version);
  if(exactProduct&&normVer?.isPatch&&!inferredUnverified){
   const minorMatches=generic.filter(d=>d.product===exactProduct&&d.edition===normVer.minor).map(d=>({...candidate(d),topicScore:score(a,d),_attached:isAttached(d)})).filter(d=>d.topicScore>=1||d._attached).sort((x,y)=>y.topicScore-x.topicScore).map(({_attached,...rest})=>rest);
   if(minorMatches.length)return {...base,state:'MINOR_LINE_PATCH_CANDIDATES_REQUIRE_REVIEW',matchedMinorLine:normVer.minor,candidateSources:minorMatches,approved:false};
  }
  const family=generic.filter(d=>(d.product===exactProduct||(v.product==='emdk'&&d.product.startsWith('emdk-for-'))||(v.product==='emdk for maui'&&d.product==='emdk-for-xamarin'))&&(v.version===d.edition||v.version.startsWith(d.edition+'.'))).map(d=>({...candidate(d),topicScore:score(a,d),_attached:isAttached(d)})).filter(d=>d.topicScore>=1||d._attached).sort((x,y)=>y.topicScore-x.topicScore).map(({_attached,...rest})=>rest);
  if(family.length)return {...base,state:'PRODUCT_OR_PATCH_FAMILY_CANDIDATES_UNVERIFIED',candidateSources:family,approved:false};
  return {...base,state:v.product==='datawedge'?'NEEDS_EXACT_EDITION_OPERATION_EVIDENCE':'NEEDS_MATCHING_PRODUCT_VERSION_SOURCE',candidateSources:[],approved:false};
 });
}
