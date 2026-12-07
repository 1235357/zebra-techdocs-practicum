const encoder=new TextEncoder();
async function sha(text){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('')}
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys.split(',').sort().join(',');
const bounded=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max;
function sourceUrl(u){try{const x=new URL(u);return x.origin==='https://techdocs.zebra.com'&&!x.username&&!x.password&&!x.search&&!x.hash&&x.href===u}catch{return false}}
// Validate duplicate-key absence on bounded JSON before using native parsing.
export function parseUniqueJson(raw){
 if(typeof raw!=='string'||raw.length>262144)throw Error('JSON size.');
 let i=0;const ws=()=>{while(i<raw.length&&/[ \t\n\r]/.test(raw[i]))i++};
 function tokenString(){ws();const start=i;if(raw[i++]!=='"')throw Error('Invalid JSON string.');while(i<raw.length){const c=raw[i++];if(c==='\\'){i++;continue}if(c==='"')return JSON.parse(raw.slice(start,i));}throw Error('Unterminated JSON string.')}
 function value(depth){if(depth>32)throw Error('JSON nesting limit.');ws();const c=raw[i];
  if(c==='{'){i++;ws();const keys=new Set();if(raw[i]==='}'){i++;return}while(true){const k=tokenString();if(keys.has(k))throw Error('Duplicate JSON key.');keys.add(k);ws();if(raw[i++]!==':')throw Error('Invalid object.');value(depth+1);ws();const t=raw[i++];if(t==='}')return;if(t!==',')throw Error('Invalid object delimiter.');}}
  if(c==='['){i++;ws();if(raw[i]===']'){i++;return}while(true){value(depth+1);ws();const t=raw[i++];if(t===']')return;if(t!==',')throw Error('Invalid array delimiter.');}}
  if(c==='"'){tokenString();return}
  const m=/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(raw.slice(i));if(!m)throw Error('Invalid JSON value.');i+=m[0].length;
 }
 value(0);ws();if(i!==raw.length)throw Error('Trailing JSON data.');return JSON.parse(raw);
}
export async function inspectQuoteBundle(bundle){
 if(!exact(bundle,'schema,case_id,question,evidence,request_json,request_json_sha256,model_output,model_output_sha256,approval')||bundle.schema!=='quote-review-bundle/v2'||bundle.approval!==false||!bounded(bundle.case_id,120)||!bounded(bundle.question,2000)||!bounded(bundle.model_output,12000)||await sha(bundle.model_output)!==bundle.model_output_sha256)throw Error('Invalid unapproved quote bundle or output digest.');
 if(!bounded(bundle.request_json,120000)||await sha(bundle.request_json)!==bundle.request_json_sha256)throw Error('Request bytes digest mismatch.');
 const request=parseUniqueJson(bundle.request_json);
 if(!exact(request,'question,evidence')||request.question!==bundle.question||!Array.isArray(request.evidence)||request.evidence.length!==bundle.evidence?.length)throw Error('Question or evidence request mismatch.');
 if(!Array.isArray(bundle.evidence)||bundle.evidence.length<1||bundle.evidence.length>12)throw Error('Invalid evidence list.');
 const refs=new Map();
 for(const e of bundle.evidence){
  if(!exact(e,'citation_id,url,source_title,excerpt,excerpt_sha256')||!/^E[1-9][0-9]?$/.test(e.citation_id)||refs.has(e.citation_id)||!sourceUrl(e.url)||!bounded(e.source_title,512)||!bounded(e.excerpt,12000)||await sha(e.excerpt)!==e.excerpt_sha256)throw Error('Invalid evidence identity or digest.');
  const r=request.evidence[refs.size];if(!r||r.citation_id!==e.citation_id||r.url!==e.url||r.source_title!==e.source_title||r.excerpt!==e.excerpt)throw Error('Evidence does not match request.');
  refs.set(e.citation_id,e);
 }
 let d;try{d=parseUniqueJson(bundle.model_output)}catch{throw Error('Model output is not JSON.')}
 if(!exact(d,'quotes,unknowns,next_checks')||!Array.isArray(d.quotes)||d.quotes.length>4)throw Error('Invalid quote contract.');
 const seen=new Set(),quotes=[],rejected=[];
 for(const q of d.quotes){
  if(!exact(q,'citation_id,quote')||!refs.has(q.citation_id)||!bounded(q.quote,1200)||Array.from(q.quote).length>300)throw Error('Quote fields violate original 300-character contract.');
  const identity=q.citation_id+'\u0000'+q.quote;if(seen.has(identity))throw Error('Duplicate quote.');seen.add(identity);
  const e=refs.get(q.citation_id),i=e.excerpt.indexOf(q.quote);
  if(i<0||e.excerpt.indexOf(q.quote,i+1)>=0){rejected.push({citation_id:q.citation_id,reason:'NOT_UNIQUE_LITERAL_SPAN'});continue}
  quotes.push({citation_id:q.citation_id,source_url:e.url,source_title:e.source_title,excerpt_sha256:e.excerpt_sha256,quote:q.quote,start_codepoint:Array.from(e.excerpt.slice(0,i)).length,semantic_status:'NOT_REVIEWED'});
 }
 for(const [key,max] of [['unknowns',8],['next_checks',4]])if(!Array.isArray(d[key])||d[key].length<1||d[key].length>max||d[key].some(x=>!bounded(x,1200)||Array.from(x).length>300||/[\x00-\x1f]/.test(x)))throw Error('Invalid untrusted suggestion fields.');
 return {case_id:bundle.case_id,question:bundle.question,request_json_sha256:bundle.request_json_sha256,model_output_sha256:bundle.model_output_sha256,quotes,rejected,untrusted_unknowns:d.unknowns,untrusted_next_checks:d.next_checks,decision:quotes.length?'LITERAL_EVIDENCE_REVIEW_REQUIRED':'NO_LITERAL_EVIDENCE_ADMITTED',authenticity_verified:false,semantic_status:'NOT_REVIEWED',answer_approved:false,publication_approved:false};
}
