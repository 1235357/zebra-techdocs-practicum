const PRODUCTS={'datawedge':'datawedge','enterprise-browser':'enterprise browser','emdk-for-android':'emdk for android','emdk-for-xamarin':'emdk for xamarin','stagenow':'stagenow','ehs':'enterprise home screen'};
const EXACT=/^https:\/\/techdocs\.zebra\.com\/(datawedge|enterprise-browser|emdk-for-android|emdk-for-xamarin|stagenow|ehs)\/(\d+(?:-\d+){1,3})(?:\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+)?\/?$/;
export function officialLocator(input){const m=typeof input==='string'&&EXACT.exec(input);if(!m)throw Error('Exact edition-bound official TechDocs source required');return {url:input.replace(/\/$/,'')+'/',product:m[1],edition:m[2].replaceAll('-','.')} }
const trim=s=>String(s??'').replace(/\s+/g,' ').trim();
export function captureOfficialDocument(html,input,doc=globalThis.document){
 const loc=officialLocator(input);if(typeof html!=='string'||html.length>1500000||!doc)throw Error('Invalid bounded official HTML');
 const t=doc.createElement('template');t.innerHTML=html;
 const title=trim(t.content.querySelector('title')?.textContent);if(!title||title.length>500)throw Error('Official document title missing');
 const visible=e=>!e.closest('nav,header,footer,aside,script,style,noscript,template,[hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"]');
 const nodes=[...t.content.querySelectorAll('h1,h2,h3,h4,p,pre,li')].filter(visible);
 const label=PRODUCTS[loc.product],expected=label+' '+loc.edition;
 const labels=[...new Set(nodes.map(e=>trim(e.textContent).toLowerCase().replace(/\s*[-–]\s*/g,' ')).filter(s=>s===expected))];
 if(labels.length!==1)throw Error('Exact edition marker not found in page content');
 if(nodes.length>5000)throw Error('Too many document text blocks');
 const blocks=nodes.filter(e=>!(e.tagName==='LI'&&e.querySelector('p,pre,li'))).map(e=>({tag:e.tagName,anchor:/^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/.test(e.id)?e.id:null,text:e.textContent??''}));
 const size=blocks.reduce((n,b)=>n+b.text.length,0);if(!blocks.length||size>1000000||blocks.some(b=>b.text.length>150000))throw Error('Official text blocks exceed local bound or missing');
 return {...loc,title,editionMarker:expected,blocks,provenance:'VERSION_LABELLED_PUBLIC_HTML_TEXT_SNAPSHOT_NOT_RUNTIME_PROOF'}
}
export async function receiptForOfficialHtml(html,url,doc=globalThis.document){const body=captureOfficialDocument(html,url,doc),digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body))))].map(x=>x.toString(16).padStart(2,'0')).join('');return {...body,digest,capturedAt:new Date().toISOString()}}
export const EDITION_MARKER_MISSING_ERROR = 'Exact edition marker not found in page content';

export async function admitOrQuarantineOfficialHtml({
  html,
  url,
  doc = globalThis.document,
  auditStore,
  officialStore,
}) {
  const cleanUrl = officialLocator(url).url;
  const audit = await auditStore.append(html, cleanUrl, doc);
  const audSnapshot = await auditStore.read();
  if ((audSnapshot.conflicts || []).some((c) => c.url === audit.url)) {
    const state = 'CHANGED_SOURCE_REVIEW_REQUIRED';
    return {
      admitted: false,
      state,
      url: audit.url,
      audit,
      receipt: null,
      message: `Quarantined ${audit.url}: version audit returned ${state} (excluded from answer evidence).`,
    };
  }
  if (audit.state !== 'PATH_CONTENT_VERSION_AGREE') {
    return {
      admitted: false,
      state: audit.state,
      url: audit.url,
      audit,
      receipt: null,
      message: `Quarantined ${audit.url}: version audit returned ${audit.state} (excluded from answer evidence).`,
    };
  }
  try {
    const receipt = await officialStore.append(html, cleanUrl, doc);
    const offSnapshot = await officialStore.read();
    if ((offSnapshot.conflicts || []).some((c) => c.url === receipt.url)) {
      const state = 'CHANGED_SOURCE_REVIEW_REQUIRED';
      return {
        admitted: false,
        state,
        url: receipt.url,
        audit,
        receipt: null,
        message: `Quarantined ${receipt.url}: version audit returned ${state} (excluded from answer evidence).`,
      };
    }
    return {
      admitted: true,
      state: 'PATH_CONTENT_VERSION_AGREE',
      url: receipt.url,
      audit,
      receipt,
      message: `Captured exact-edition TechDocs: ${receipt.title} (${receipt.edition})`,
    };
  } catch (err) {
    if (String(err?.message || '') === EDITION_MARKER_MISSING_ERROR) {
      const state = 'BODY_EDITION_MARKER_MISSING';
      return {
        admitted: false,
        state,
        url: audit.url,
        audit,
        receipt: null,
        message: `Quarantined ${audit.url}: version audit returned ${state} (excluded from answer evidence).`,
      };
    }
    throw err;
  }
}

export async function fetchOfficialHtml(input,{fetchFn=globalThis.fetch,signal}={}){
 const {url}=officialLocator(input),timeout=AbortSignal.timeout(15000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
 const r=await fetchFn(url,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:combined});
 if(!r.ok||r.url&&r.url!==url)throw Error('Official source request unavailable');if(!/^text\/html\b/i.test(r.headers.get('content-type')||''))throw Error('Source response is not HTML');
 const reader=r.body.getReader(),dec=new TextDecoder();let n=0,html='';try{while(true){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>1500000){await reader.cancel();throw Error('Source too large')}html+=dec.decode(x.value,{stream:true})}html+=dec.decode()}finally{reader.releaseLock()}return {url,html}
}
