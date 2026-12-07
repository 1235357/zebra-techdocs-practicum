// Contextual version timeline; only explicit language qualifies. Never infer
// installed software from a title or upgrade a family to an exact patch.
const esc=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const historic=/\b(?:years? ago|months? ago|previously|formerly|at that time|back then|used to|prior to|old version|before upgrading)\b/i;
const current=/\b(?:i(?:'m| am) testing|currently|now (?:using|testing|running)|this device|current version|installed version|we (?:are|use|have) (?:using|testing|running))\b/i;
export function interpretReportedVersions(author){
 const mentions=author.versionMentions||[];if(mentions.length===1)return {state:'SINGLE_REPORTED_VERSION',current:mentions[0],historical:[],unresolved:[],approved:false};
 const lines=String(author.authorQuestion||'').split(/\n+/).flatMap(x=>x.split(/(?<=[.!?])\s+/));
 const rows=mentions.map(m=>{
  const re=new RegExp(esc(m.product)+'\\s*(?:v(?:ersion)?\\s*)?'+esc(m.version)+'(?!\\.\\d|\\d)','i');
  const contexts=lines.filter(l=>re.test(l));const hasPast=contexts.some(l=>historic.test(l)),hasCurrent=contexts.some(l=>current.test(l));
  return {...m,role:hasPast&&!hasCurrent?'HISTORICAL_REPORTED':hasCurrent&&!hasPast?'CURRENT_REPORTED':'UNRESOLVED_MENTION',contexts:contexts.filter(l=>historic.test(l)||current.test(l)).map(l=>l.slice(0,500))};
 });
 const active=rows.filter(x=>x.role==='CURRENT_REPORTED'),past=rows.filter(x=>x.role==='HISTORICAL_REPORTED'),unresolved=rows.filter(x=>x.role==='UNRESOLVED_MENTION');
 return {state:active.length===1&&past.length===rows.length-1?'EXPLICIT_CURRENT_AND_HISTORICAL_REPORTED_VERSIONS':'CLARIFY_VERSION_TIMELINE',current:active.length===1&&past.length===rows.length-1?{product:active[0].product,version:active[0].version}:null,historical:past,unresolved,rows,approved:false};
}
