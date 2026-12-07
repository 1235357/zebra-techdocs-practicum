import {validatePacket} from './core.js';
const terms=s=>new Set(s.toLowerCase().match(/[a-z][a-z0-9_-]{2,}/g)||[]);
const apiIdentifiers=s=>new Set(s.match(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g)||[]);
const exampleIntent=s=>/\b(example|sample|snippet|code)\b/i.test(s);
const exampleHeading=s=>/(?:\bexample\s+code\b|\bcode\s+example\b|\bsample\s+code\b|\bcode\s+sample\b)/i.test(s);
const stop=new Set(['the','and','for','with','from','how','can','does','when','what','this','that','are','not','using','use','please']);
function edition(url){
 const u=new URL(url);
 if(u.hostname!=='techdocs.zebra.com')return null;
 const parts=u.pathname.split('/').filter(Boolean);
 const i=parts.findIndex(p=>/^\d+(?:-\d+){1,4}$/.test(p));
 return i>0?{family:parts.slice(0,i).join('/'),version:parts[i]}:null;
}
export async function suggestLocalEvidence(packet,primaryId,question){
 await validatePacket(packet);
 const primary=packet.snapshots.find(s=>s.id===primaryId);
 if(!primary||typeof question!=='string')throw Error('Choose primary evidence and enter a question.');
 const e=edition(primary.sourceUrl);
 if(!e)return [];
 const q=[...terms(question)].filter(t=>!stop.has(t));
 if(!q.length)return [];
 const candidates=[];
 const requestedIds=[...apiIdentifiers(question)];
 const wantsExample=exampleIntent(question)&&requestedIds.length>0;
 for(const s of packet.snapshots){
   if(s.id===primary.id||s.sha256===primary.sha256||s.sourceUrl===primary.sourceUrl&&s.excerpt===primary.excerpt)continue;
   const se=edition(s.sourceUrl);
   if(!se||se.family!==e.family||se.version!==e.version)continue;
   const title=terms(s.sourceTitle+' '+new URL(s.sourceUrl).pathname);
   const body=terms(s.excerpt);
   const matches=q.filter(t=>title.has(t)||body.has(t));
   if(!matches.length)continue;
   const score=matches.reduce((n,t)=>n+(title.has(t)?2:0)+(body.has(t)?1:0),0);
   const exactIds=requestedIds.filter(id=>apiIdentifiers(s.excerpt).has(id));
   const exampleCandidate=wantsExample&&exactIds.length===requestedIds.length&&exampleHeading(s.sourceTitle+' '+s.excerpt.slice(0,512))&&requestedIds.every(id=>[...s.excerpt.matchAll(/\.putExtra\(\s*(['"])([A-Za-z0-9_.]+)\1/g)].some(x=>x[2].split('.').at(-1)===id));
   candidates.push({id:s.id,title:s.sourceTitle,url:s.sourceUrl,score,matchedTerms:matches,exactIdentifiers:exactIds,exampleCandidate,excerpt:s.excerpt});
 }
 const ordered=candidates.sort((a,b)=>Number(b.exampleCandidate)-Number(a.exampleCandidate)||b.score-a.score||a.url.localeCompare(b.url)||a.id.localeCompare(b.id));
 const unique=new Map();
 for(const r of ordered){const key=JSON.stringify([r.url,r.excerpt]);const existing=unique.get(key);if(existing)existing.alternateSnapshotIds.push(r.id);else unique.set(key,{...r,alternateSnapshotIds:[]});}
 return [...unique.values()].slice(0,7).map(({excerpt,...row})=>row);
}
