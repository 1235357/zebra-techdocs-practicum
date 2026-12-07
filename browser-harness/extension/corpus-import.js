// File data is untrusted, bounded and never executable. Imported digests are assertions.
const str=(v,n,min=1)=>typeof v==='string'&&v.length>=min&&v.length<=n;
export function parseCaptureCorpus(raw){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>2*1024*1024)throw Error('Local corpus exceeds 2 MiB.');
 const input=JSON.parse(raw);
 if(!input||input.schema!=='zebra-public-capture-corpus/v1'||!Array.isArray(input.rows)||!input.rows.length||input.rows.length>2500)throw Error('Unsupported corpus shape or count.');
 const rows=input.rows.map(r=>{
  if(!r||Array.isArray(r)||!str(r.url,2048)||!str(r.product,80)||!str(r.edition,40)||!str(r.title,512)||!str(r.heading,512,0)||!str(r.excerpt,3500,24)||!str(r.source_kind,512)||!str(r.capture_revision,512)||!(/^[a-f0-9]{64}$/.test(r.capture_sha256??'')))throw Error('Invalid corpus row.');
  const u=new URL(r.url);const m=u.pathname.match(/^\/([a-z0-9-]+)\/([0-9]+(?:-[0-9]+){1,4})\//);
  if(u.protocol!=='https:'||u.hostname!=='techdocs.zebra.com'||u.port||u.username||u.password||u.search||u.hash||u.pathname.includes('//')||!m||m[1]!==r.product||m[2].replaceAll('-','.')!==r.edition||r.url!==u.toString())throw Error('Corpus row is not an exact official document locator.');
  const anchor=r.anchor??'';if(typeof anchor!=='string'||anchor&&!/^[A-Za-z0-9_.:-]{1,180}$/.test(anchor))throw Error('Invalid section anchor.');
  return {url:r.url,product:r.product,edition:r.edition,title:r.title,heading:r.heading,anchor,excerpt:r.excerpt,capture_sha256:r.capture_sha256,source_kind:'Imported historical assertion; '+r.source_kind,capture_revision:r.capture_revision};
 });
 return {schema:input.schema,rows,scope:'Imported historical discovery candidates; no authenticity or applicability verification.'};
}
export function mergeCaptureCorpora(base,extra){
 const map=new Map();for(const r of [...base.rows,...extra.rows]){const key=JSON.stringify([r.url,r.heading,r.excerpt,r.capture_sha256]);if(!map.has(key))map.set(key,r);}
 return {schema:base.schema,rows:[...map.values()],scope:'Local built-in and imported historical discovery candidates.'};
}
export function editionChoices(pack){
 const map=new Map();for(const r of pack.rows)map.set(r.product+'|'+r.edition,{product:r.product,edition:r.edition});
 return [...map.values()].sort((a,b)=>a.product.localeCompare(b.product)||a.edition.localeCompare(b.edition));
}
