import {validatePacket} from './core.js';
const rawDigest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const identifiers=s=>new Set(s.match(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g)||[]);
export async function makeExampleAttachment(packet,snapshotId,identifier){
 await validatePacket(packet);
 if(typeof identifier!=='string'||! /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/.test(identifier))throw Error('Enter an exact uppercase API identifier, such as GET_SCANNER_STATUS.');
 const ev=packet.snapshots.find(s=>s.id===snapshotId);
 if(!ev)throw Error('Choose an exact saved evidence snapshot.');
 const u=new URL(ev.sourceUrl);
 if(u.hostname!=='techdocs.zebra.com')throw Error('Only a versioned TechDocs example is supported.');
 const parts=u.pathname.split('/').filter(Boolean),edition=parts.map((v,i)=>({v,i})).filter(x=>/^\d+(?:-\d+){1,4}$/.test(x.v));
 if(edition.length!==1||edition[0].i!==1||parts[0]!=='datawedge'||parts.length!==5||parts[2]!=='guide'||parts[3]!=='api'||parts[4]!==identifier.replaceAll('_','').toLowerCase())throw Error('Only the matching versioned DataWedge API reference is supported.');
 const heading=ev.sectionLocator?.status==='DOM_SECTION_BOUND'?ev.sectionLocator.headingText:'';
 // Whole native captured selection (not a claim of complete code). Version, section,
 // and exact snapshot are retained; don't reconstruct or interpret captured code.
 if(ev.captureMethod==='browser-selection'&&ev.sectionLocator?.status==='DOM_SECTION_BOUND'){
  const quote=ev.excerpt;
  const exactCalls=[...quote.matchAll(/\.putExtra\(\s*(['"])([A-Za-z0-9_.]+)\1/g)].filter(x=>x[2]==='com.symbol.datawedge.api.'+identifier);
  if(quote.split('\n').length<2||exactCalls.length!==1||quote.length>10000||!quote.includes('com.symbol.datawedge.api.ACTION')||!quote.includes('sendBroadcast('))throw Error('Selected native evidence does not meet the narrow multiline DataWedge Intent example cue. Keep the original snapshot.');
  return {schema:'extension-documented-example-attachment/v2',snapshot_id:ev.id,snapshot_sha256:ev.sha256,source_url:ev.sourceUrl,source_title:ev.sourceTitle,capture_method:ev.captureMethod,section_locator:ev.sectionLocator,source_target:ev.sourceUrl+'#'+ev.sectionLocator.anchor,excerpt_sha256:await rawDigest(quote),exact_span:{start_utf16:0,end_utf16:quote.length,observed_line_label:null,sha256:await rawDigest(quote),verbatim_text:quote},api_identifier:identifier,document_family:parts.slice(0,edition[0].i).join('/'),document_edition:edition[0].v,format:'EXACT_NATIVE_SELECTION_NOT_EXECUTED',format_note:'Preserves captured selection including line breaks; selection may be incomplete. Inspect official context before use. No generated or verified runnable code.',installed_version:'UNKNOWN',applicability:'NOT_VERIFIED',semantic_status:'NOT_REVIEWED',source_authenticated:false,executed:false,answer_approved:false};
 }

 if(!/\b(?:example code|code example|sample code|code sample)\b/i.test(ev.sourceTitle+' '+heading+' '+ev.excerpt.slice(0,512)))throw Error('No explicit example heading or label in the saved excerpt.');
 const spans=[...ev.excerpt.matchAll(/(?:^|\s)L([0-9]{1,7}):\s+`([^`\r\n]{1,10000})`/g)].filter(m=>identifiers(m[2]).has(identifier)&&[...m[2].matchAll(/\.putExtra\(\s*(['"])([A-Za-z0-9_.]+)\1/g)].some(x=>x[2].split('.').at(-1)===identifier));
 if(spans.length!==1)throw Error('No unique line-labelled example span for that API identifier. Keep the raw source and inspect the original page.');
 const m=spans[0],offset=m.index+m[0].indexOf('`')+1,quote=m[2];
 if(ev.excerpt.slice(offset,offset+quote.length)!==quote)throw Error('Exact excerpt binding failed.');
 return {schema:'extension-documented-example-attachment/v1',snapshot_id:ev.id,snapshot_sha256:ev.sha256,source_url:ev.sourceUrl,source_title:ev.sourceTitle,capture_method:ev.captureMethod,excerpt_sha256:await rawDigest(ev.excerpt),exact_span:{start_utf16:offset,end_utf16:offset+quote.length,observed_line_label:m[1],sha256:await rawDigest(quote),verbatim_text:quote},api_identifier:identifier,document_family:parts.slice(0,edition[0].i).join('/'),document_edition:edition[0].v,format:'CAPTURED_EXCERPT_DO_NOT_EXECUTE',format_note:'Capture may be flattened. Inspect original page formatting before using. No reconstructed code.',installed_version:'UNKNOWN',applicability:'NOT_VERIFIED',semantic_status:'NOT_REVIEWED',source_authenticated:false,executed:false,answer_approved:false};
}
