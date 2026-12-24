const FORUM=/^https:\/\/developer\.zebra\.com\/(?:content\/[a-z0-9][a-z0-9-]{0,200}|(?:thread|forum)\/\d{1,12})\/?$/;
const PRODUCT_ALIASES=Object.freeze({
 'ehs':'enterprise home screen',
 'eb':'enterprise browser',
 'dw':'datawedge',
 'sn':'stagenow'
});
const FULL_NAME_FORWARD_RE=/\b(Enterprise\s+Home\s+Screen|Enterprise\s+Browser|EMDK\s+for\s+(?:Xamarin|Android|MAUI)|DataWedge|StageNow|EMDK|EHS)\s*[:_-]?\s*(?:v(?:ersion)?\s*)?(\d+(?:\.\d+){1,3})\b/gi;
const FULL_NAME_REVERSE_RE=/\b(?:version|v)\s*(\d+(?:\.\d+){1,3})\s+of\s+(Enterprise\s+Home\s+Screen|Enterprise\s+Browser|EMDK\s+for\s+(?:Xamarin|Android|MAUI)|DataWedge|StageNow|EMDK|EHS)\b/gi;
// Case-sensitive 2-letter aliases so lowercase prose like "serial number sn 1.2" never matches StageNow.
const SHORT_ALIAS_FORWARD_RE=/\b(EB|DW|SN)\s*[:_-]?\s*(?:v(?:ersion)?\s*)?(\d+(?:\.\d+){1,3})\b/g;
const SHORT_ALIAS_REVERSE_RE=/\b(?:version|v)\s*(\d+(?:\.\d+){1,3})\s+of\s+(EB|DW|SN)\b/g;
const canonProduct=raw=>{const norm=String(raw||'').toLowerCase().replace(/\s+/g,' ').trim();return PRODUCT_ALIASES[norm]||norm};
export function extractVersionMentions(text){
 const input=String(text||''),mentions=new Map();
 const add=(rawProd,ver)=>{const product=canonProduct(rawProd),key=product+'|'+ver;if(!mentions.has(key))mentions.set(key,{product,version:ver})};
 for(const m of input.matchAll(FULL_NAME_FORWARD_RE))add(m[1],m[2]);
 for(const m of input.matchAll(FULL_NAME_REVERSE_RE))add(m[2],m[1]);
 for(const m of input.matchAll(SHORT_ALIAS_FORWARD_RE))add(m[1],m[2]);
 for(const m of input.matchAll(SHORT_ALIAS_REVERSE_RE))add(m[2],m[1]);
 return [...mentions.values()];
}
export function normalizeForumUrl(url){if(typeof url!=='string')throw Error('Only exact public forum topic URLs are accepted');const withoutHash=url.split('#')[0];if(!FORUM.test(withoutHash))throw Error('Only exact public forum topic URLs are accepted');return withoutHash.replace(/\/$/,'')}
function canonicalText(node){const blocks=new Set(['P','DIV','LI','PRE','UL','OL','BLOCKQUOTE','BR','H1','H2','H3','H4']);let out='';function visit(n){if(n.nodeType===3){out+=n.textContent;return}if(n.nodeType!==1)return;if(n.matches('script,style,noscript,template,iframe,object,embed,form,aside,[hidden],[aria-hidden="true"],.comment,.forum-comments,[id^="comment"]'))return;const block=blocks.has(n.tagName);if(block&&out&&!out.endsWith('\n'))out+='\n';for(const c of n.childNodes)visit(c);if(block&&!out.endsWith('\n'))out+='\n'}visit(node);return out.replace(/\r\n?/g,'\n').split('\n').map(s=>s.replace(/[\t ]+/g,' ').trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim()}
export function extractForumAuthorOnly(html,sourceUrl,doc=globalThis.document){
 const url=normalizeForumUrl(sourceUrl);if(typeof html!=='string'||html.length>1500000||!doc)throw Error('Invalid forum HTML snapshot');
 const t=doc.createElement('template');t.innerHTML=html;
 const article=t.content.querySelectorAll('article.node--type-forum.forum-topic-page');if(article.length!==1)throw Error('Unique forum topic not found');
 const titles=article[0].querySelectorAll('header.forum-topic__header h1.forum-topic__title');
 const bodies=article[0].querySelectorAll('main.forum-topic__content > div.forum-topic__body');if(titles.length!==1||bodies.length!==1)throw Error('Unique author body not found; replies not used');
 // The source author body is selected by positive structure; comments elsewhere are never read.
 const body=canonicalText(bodies[0]),title=titles[0].textContent.trim();if(!title||title.length>500||!body||body.length>60000)throw Error('Author question missing or exceeds local bound');
 const versionMentions=extractVersionMentions(title+'\n'+body);
 const versionStatus=versionMentions.length===1?'REPORTED_MENTION_REQUIRES_REVIEW':versionMentions.length>=2?'MULTIPLE_VERSIONS_NEEDS_SELECTION':'VERSION_UNKNOWN';
 return {sourceUrl:url,title,authorQuestion:body,versionMentions,versionStatus,provenance:'AUTHOR_BODY_ONLY_STATIC_HTML_NO_REPLIES'};
}
export async function createForumReceipt(html,url,doc=globalThis.document){const r=extractForumAuthorOnly(html,url,doc);const content=JSON.stringify(r);const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content)))].map(v=>v.toString(16).padStart(2,'0')).join('');return {...r,digest,capturedAt:new Date().toISOString()}}
export async function fetchPublicForumHtml(input,{fetchFn=globalThis.fetch,signal}={}){
 const url=normalizeForumUrl(input),timeout=AbortSignal.timeout(15000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
 const response=await fetchFn(url,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:combined});
 if(!response.ok||response.url&&normalizeForumUrl(response.url)!==url)throw Error('Forum source unavailable or redirected; do not substitute another topic');
 if(!/^text\/html\b/i.test(response.headers.get('content-type')||''))throw Error('Forum source was not HTML');
 const reader=response.body.getReader(),decoder=new TextDecoder();let total=0,html='';try{while(true){const r=await reader.read();if(r.done)break;total+=r.value.byteLength;if(total>1500000){await reader.cancel();throw Error('Forum response exceeded local bound')}html+=decoder.decode(r.value,{stream:true})}html+=decoder.decode()}finally{reader.releaseLock()}
 return {url,html}
}
