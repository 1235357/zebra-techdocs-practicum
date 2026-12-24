import {officialLocator} from './official-document-intake.mjs';
import {detectArchiveRedirect} from './archive-detect.mjs';
const PRODUCTS={
 'datawedge':'datawedge',
 'enterprise-browser':'enterprise\\s+browser',
 'emdk-for-android':'emdk\\s+for\\s+android',
 'emdk-for-xamarin':'emdk\\s+for\\s+(?:maui\\s*\\/\\s*)?xamarin',
 'stagenow':'stagenow',
 'ehs':'(?:enterprise\\s+home\\s+screen|zebra\\s+ehs|ehs)'
};
const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
export function assessVersionLabels(loc,labels){
 if(!loc||!PRODUCTS[loc.product]||!Array.isArray(labels))throw Error('Invalid version label audit');
 const re=new RegExp('^(?:techdocs\\s+)?'+PRODUCTS[loc.product]+'\\s*(?:[-–]\\s*)?(\\d+(?:\\.\\d+){1,3})$','i');
 const observed=[...new Set(labels.map(norm).map(raw=>({raw,version:raw.match(re)?.[1]})).filter(x=>x.version).map(x=>x.version))];
 const state=!observed.length?'LABEL_NOT_FOUND':observed.length>1?'MULTIPLE_CONTENT_LABELS_REVIEW_REQUIRED':observed[0]!==loc.edition?'PATH_CONTENT_VERSION_MISMATCH':'PATH_CONTENT_VERSION_AGREE';
 return {url:loc.url,product:loc.product,pathEdition:loc.edition,visibleEditions:observed,labels:labels.map(norm).filter(x=>re.test(x)).slice(0,12),state,admittedAsAnswerEvidence:false,limitations:'Version labeling observation only; not runtime compatibility, forum causation, or approval.'};
}
export function auditVersionLabelHtml(html,url,doc=globalThis.document){
 const loc=officialLocator(url);if(typeof html!=='string'||html.length>1500000||!doc)throw Error('Invalid bounded official HTML');
 const t=doc.createElement('template');t.innerHTML=html;
 const visibleBody=e=>!e.closest('nav,header,footer,aside,script,style,noscript,template,[hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"]');
 const allBodyNodes=[...t.content.querySelectorAll('h1,h2,h3,h4,p')].filter(visibleBody);
 if(allBodyNodes.length>5000)throw Error('Too many text blocks');
 const bodyLabels=[];
 for(const node of allBodyNodes){
  const text=norm(node.textContent);
  if(/^h[1-3]$/i.test(node.tagName)&&/^version\s+history\b/i.test(text))break;
  if(text.length>0&&text.length<100)bodyLabels.push(text);
 }
 let result=assessVersionLabels(loc,bodyLabels);
 if(result.state==='LABEL_NOT_FOUND'){
  const navNodes=[...t.content.querySelectorAll('header a, header button, header p, header span, header div, nav a, nav button, nav p, nav span, nav div')]
   .filter(e=>!e.closest('.dropdown-menu,ul.dropdown-menu,footer,script,style,noscript,template,[hidden],[aria-hidden="true"]'));
  const navLabels=navNodes.map(x=>norm(x.textContent)).filter(x=>x.length>0&&x.length<100);
  const navResult=assessVersionLabels(loc,navLabels);
  if(navResult.state!=='LABEL_NOT_FOUND')result=navResult;
 }
 const arch=detectArchiveRedirect(html);
 return {...result,isArchiveRedirect:arch.isArchiveRedirect,archiveKind:arch.archiveKind,archiveTargetDomain:arch.archiveTargetDomain,visibleBodyTextLen:arch.visibleBodyTextLen,title:norm(t.content.querySelector('title')?.textContent).slice(0,500),provenance:'ACTUAL_VERSION_LABEL_AUDIT_NOT_ANSWER_SOURCE'};
}
export async function createVersionAuditReceipt(html,url,doc=globalThis.document){
 const result=auditVersionLabelHtml(html,url,doc);const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(html)))].map(b=>b.toString(16).padStart(2,'0')).join('');return {...result,sourceDigest:digest,capturedAt:new Date().toISOString()};
}
export function summarizeVersionAudits(rows){
 if(!Array.isArray(rows)||rows.length>60)throw Error('Invalid audit batch');const seen=new Set();for(const r of rows){if(seen.has(r.url))throw Error('Duplicate URL audit');seen.add(r.url)}
 const mismatched=rows.filter(r=>r.state==='PATH_CONTENT_VERSION_MISMATCH');const families=new Set(mismatched.map(r=>r.product+'|'+r.pathEdition));return {pages:rows.length,mismatchPages:mismatched.length,distinctVersionFamilies:families.size,matchingPages:rows.filter(r=>r.state==='PATH_CONTENT_VERSION_AGREE').length,unresolvedPages:rows.filter(r=>!['PATH_CONTENT_VERSION_MISMATCH','PATH_CONTENT_VERSION_AGREE'].includes(r.state)).length,mismatched,pattern:families.size>=2?'REPEATED_VERSION_LABEL_OBSERVATION_REVIEW_REQUIRED':'NO_CROSS_FAMILY_PATTERN_ESTABLISHED',approved:false};
}
