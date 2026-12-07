// Restrict extraction to user-selected exact-edition public DataWedge API pages.
const official=/^https:\/\/techdocs\.zebra\.com\/datawedge\/(\d+)-(\d+)\/guide\/api\/([a-z0-9]+)\/?$/;
export function extractContractFromBlocks({url,title,blocks,captureMode}){
 const m=official.exec(url);if(!m||!Array.isArray(blocks)||blocks.length>4000)throw Error('Unsupported exact-edition source');
 const edition=m[1]+'.'+m[2], expected=m[3];
 const clean=s=>typeof s==='string'?s.replace(/\s+/g,' ').trim():'';
 const eligible=blocks.filter(b=>['H1','H2','H3','H4','P','PRE'].includes(b.tag)&&typeof b.text==='string');
 const versions=eligible.filter(b=>b.tag==='P'&&clean(b.text)==='DataWedge '+edition);
 if(versions.length!==1)throw Error('Version not confirmed from page content');
 const operations=eligible.filter(b=>/^H[1-4]$/.test(b.tag)&&/^[A-Z][A-Z0-9_]+$/.test(clean(b.text))&&clean(b.text).replaceAll('_','').toLowerCase()===expected);
 if(operations.length!==1)throw Error('Operation heading not confirmed');
 const operation=clean(operations[0].text), start=eligible.findIndex(b=>/^H[1-4]$/.test(b.tag)&&clean(b.text)==='Return Values');
 if(start<0||eligible.filter(b=>/^H[1-4]$/.test(b.tag)&&clean(b.text)==='Return Values').length!==1)throw Error('Unique Return Values section not found');
 const next=eligible.findIndex((b,i)=>i>start&&/^H[1-4]$/.test(b.tag));
 const statements=eligible.slice(start+1,next<0?undefined:next).filter(b=>b.tag==='P'&&/^EXTRA NAME\s*:/i.test(clean(b.text)));
 if(statements.length!==1)throw Error('Unique return declaration not found');
 const ex=eligible.findIndex((b,i)=>i>start&&/^H[1-4]$/.test(b.tag)&&/^Example Code$/i.test(clean(b.text)));
 if(ex<0)throw Error('Example Code section not found');
 const resultHeads=eligible.map((b,i)=>({b,i})).filter(({b,i})=>i>ex&&/^H[1-4]$/.test(b.tag)&&/^Receive\b.*\bresult\b/i.test(clean(b.text)));
 if(resultHeads.length>1)throw Error('Multiple receiver sections; review required');
 const receiverStart=resultHeads.length?resultHeads[0].i:ex;
 const receiverEnd=eligible.findIndex((b,i)=>i>receiverStart&&/^H[1-4]$/.test(b.tag));
 const receiverBlocks=eligible.slice(receiverStart+1,receiverEnd<0?undefined:receiverEnd).filter(b=>b.tag==='PRE'&&/\b(?:hasExtra|containsKey|getBundleExtra|getStringExtra|getBundle|getString)\(/.test(b.text));
 if(receiverBlocks.length!==1)throw Error('Receiver example is ambiguous or missing');
 if(receiverBlocks[0].text.length>65536)throw Error('Receiver example too large; review required');
 return {edition,url,operation,returnValueStatement:clean(statements[0].text),receiverExample:receiverBlocks[0].text,sourceTitle:clean(title).slice(0,300),captureMethod:captureMode==='STATIC_PUBLIC_HTML'?'STATIC_PUBLIC_HTML_SECTION_EXTRACTION':'ACTIVE_TAB_SECTION_EXTRACTION',runtimeContract:'NOT_VERIFIED'};
}
// Runs in the isolated main frame; never evaluates the original page's script.
export function captureContractBlocks(){
 const url=location.href,title=document.title;
 if(!/^https:\/\/techdocs\.zebra\.com\/datawedge\/\d+-\d+\/guide\/api\/[a-z0-9]+\/?$/.test(url))return {url,title,blocks:[]};
 const nodes=[...document.querySelectorAll('h1,h2,h3,h4,p,pre')].filter(e=>!e.closest('nav,header,footer,aside,[hidden],[aria-hidden="true"]')&&e.getClientRects().length);
 if(nodes.length>4000)return {url,title,blocks:[]};
 const blocks=nodes.map(e=>({tag:e.tagName,text:e.textContent||''}));
 if(blocks.some(b=>b.text.length>131072)||blocks.reduce((n,b)=>n+b.text.length,0)>1000000)return {url,title,blocks:[]};
 return {url,title,blocks};
}
