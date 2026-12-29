// Reusable evidence-retrieval skills: distinguish topics, operations and missing coverage.
const rules=[
 {id:'intent_delivery',trigger:/\b(?:cordova|intent output|broadcast intent|barcode (?:reading )?data|receive(?:r|ing)? (?:barcode|scan) data)\b/i,terms:['intent output setup','intent delivery','intent action','intent category','broadcast intent','intent output','receiving data']},
 {id:'intent_profile',trigger:/\b(?:cordova|intent output|broadcast intent|barcode (?:reading )?data)\b/i,terms:['associated foreground application','profile','associated application','overview','intent output']},
 {id:'intent_payload',trigger:/\b(?:cordova|intent output|barcode (?:reading )?data)\b/i,terms:['data string','data_string','label_type','parameters','receiving data','intent extras']},
 {id:'viewport_width',trigger:/\b(?:viewport|screen resolution|device-width|dynamic(?:ally)? adjust)\b/i,terms:['specifying device widths','viewportwidth','device-width','physical device width','viewport width']},
 {id:'viewport_scale',trigger:/\b(?:viewport|screen resolution|scale|scaling|dynamic(?:ally)? adjust)\b/i,terms:['without specified initial-scale','with specified initial-scale','initial-scale','scale','scaling','resolution']},
 {id:'viewport_enable',trigger:/\bviewport\b/i,terms:['enabling viewport modification','viewportenabled','viewport modification','config.xml']},

 {id:'symbology_identifier',trigger:/\b(?:barcode type|symbology|code id|label type)\b/i,terms:['label_type','barcode label type','code id type','symbology','code id']},
 {id:'data_prefix',trigger:/\b(?:prefix|prepend)\b/i,terms:['prefix','prepend','basic data formatting','code id type']},
 {id:'sdk_compile_configuration',trigger:/\b(?:compile sdk|cannot resolve symbol|build errors?|errors? on build|android studio)\b/i,terms:['compile sdk','compilesdkversion','build.gradle','emdk sdk','import the project']},
 {id:'sample_import',trigger:/\b(?:tutorial|sample|existing project|loading)\b/i,terms:['loading the sample application','open an existing android studio project','import process','sample project','download']},
 {id:'sdk_integration',trigger:/\b(?:integrator|compile sdk|cannot resolve symbol|emdk.*android studio)\b/i,terms:['sdk add-on integration','emdk sdk add-on','integrator','sdk manager','compile sdk','android studio']},
 {id:'runtime_resource_diagnostics',trigger:/\b(?:crash|crashes|logmemory|memory)\b/i,terms:['logmemory','memory usage','memory log','memory statistics','memory']},
 {id:'runtime_logging',trigger:/\b(?:crash|crashes|logging|logmemory)\b/i,terms:['logmemory','memory usage','trace','fatal','logging','logerror']},
 {id:'dependency_artifact',trigger:/\b(?:jar|gradle|compile|repository|maven|artifact|dependency)\b/i,terms:['compileonly','dependencies','dependency','gradle','artifact','maven','repository','sdk']},
 {id:'debugging_method',trigger:/\b(?:debug|debugging|chrome|inspect)\b/i,terms:['debugging','weinre','chrome','webview','remote debug','prerequisites']},
 {id:'debugging_alternative',trigger:/\b(?:debug|debugging|chrome|inspect)\b/i,terms:['weinre','remote debug inspector','debugging with weinre']},
 {id:'debug_control',trigger:/debug\s*buttons?|debugbuttonsenabled/i,terms:['debugbuttonsenabled','debug buttons','debug controls']},
 {id:'pre_capture_prompt',trigger:/\b(?:suppress|prompt|screen|place document|display)\b/i,terms:['autocapture','auto capture','capture','prompt','screen']},
 {id:'post_capture_confirmation',trigger:/\b(?:suppress|prompt|screen|confirmation)\b/i,terms:['userconfirmationonscan','user confirmation on scan','confirmation','confirm']},
 {id:'reader_trigger',trigger:/\b(?:hardware trigger|trigger|read)\b/i,terms:['read','trigger','hardware','readpending']},
 {id:'imager_selection',trigger:/\b(?:imager|camera|scanner selection)\b/i,terms:['internalimager1','internal imager','imager','camera','deviceidentifier']},
 {id:'file_transfer_uri',trigger:/\b(?:filemgr|target\s*uri|upload\s+files?|copy\/transfer)\b/i,terms:['target uri','target-uri','source file','file action','upload file','file name pattern']},
 {id:'ui_keyboard_control',trigger:/\b(?:virtual\s+keyboard|keyboard\s+picker|onscreen\s+keyboard|gear\s+icon)\b/i,terms:['virtual keyboard','show/hide','gear icon','navigation bar','keyboard']},
 {id:'scanner_status_return',trigger:/\b(?:get_scanner_status|getscannerstatus|scanner\s+status)\b/i,terms:['getscannerstatus','get_scanner_status','extra_result','return values']},
 {id:'active_profile_return',trigger:/\b(?:get_active_profile|getactiveprofile|active\s+profile)\b/i,terms:['getactiveprofile','get_active_profile','result_get_active_profile']},
 {id:'config_result_contract',trigger:/\b(?:get_config|set_config|import_config|result_info|send_result)\b/i,terms:['get_config','set_config','import_config','send_result','result_info','plugin_config']},
 {id:'profile_list_receiver',trigger:/\b(?:get_profiles_list|getprofileslist|profiles?\s+list)\b/i,terms:['getprofileslist','get_profiles_list','registerreceiver','result_get_profiles_list','broadcastreceiver']},
 {id:'ehs_link_deployment',trigger:/\b(?:linkremoval|default\s+web\s+link|persistent\s+launcher|ehs\.xml)\b/i,terms:['link removal','linkremoval','user mode','mass deployment','default launcher','enterprisehomescreen.xml']},
 {id:'eb_feature_demo_scanner',trigger:/\b(?:feature\s*demo[\s\S]{0,60}(?:scan|barcode|enable)|(?:enable|start)\s+(?:the\s+)?scanner\b|cc600[\s\S]{0,40}scanner)\b/i,terms:['barcode scanning','enable','disable','start','troubleshooting','dedicated scanner button']},
 {id:'buttonbar_control',trigger:/\bbutton\s*bar\d*\b/i,terms:['buttonbar1','buttonbar','show','hide','syntax','parameters','config.xml']},
 {id:'scanner_input_pause_resume',trigger:/\b(?:suspend_plugin|resume_plugin|pause\/resume|fast\s+pause|power\s+button[\s\S]{0,40}scanner)\b/i,terms:['suspend_plugin','resume_plugin','disable_plugin','enable_plugin','notes','parameters','result codes']},
 {id:'keystroke_focus',trigger:/\b(?:keystroke[\s\S]{0,50}(?:not\s+working|initial|focus|discard)|displace[\s\S]{0,20}keyboard)\b/i,terms:['keystroke output setup','virtual keyboard','basic data formatting','android']},
 {id:'keystroke_parameters',trigger:/\b(?:keystroke[\s\S]{0,80}(?:enter|tab|action[_\s-]?char|lf\b|cr\b|set_config|bundle|parameter|append)|keystroke_action_char|keystroke_output_enabled)\b/i,terms:['keystroke output parameters','set keystroke output','keystroke_action_char','keystroke_output_enabled','ascii_lf_value','ascii_cr_value']}
];
const GENERIC_SLUGS=new Set(['file','index','guide','about','setup','settings','api','overview','parameters','notes','faq','samples','troubleshooting']);
const stop=new Set(['this','that','with','from','have','does','what','when','which','using','used','device','zebra','version','need','would','could','please']);
const norm=s=>String(s??'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
const compact=s=>norm(s).replace(/[^a-z0-9]/g,'');
const queryTokens=s=>[...new Set((norm(s).match(/[a-z][a-z0-9_]{3,}/g)||[]).filter(t=>!stop.has(t)))];
function scoreDocTargetAffinity(doc,query){
 const qCompact=compact(query);if(!qCompact)return 0;
 const segments=String(doc?.url||'').split('#')[0].split('?')[0].split('/').filter(Boolean);
 const lastSeg=segments.length?segments[segments.length-1]:'';
 const lastNorm=compact(lastSeg);
 if(lastNorm.length>=5&&!GENERIC_SLUGS.has(lastSeg.toLowerCase())&&!GENERIC_SLUGS.has(lastNorm)&&qCompact.includes(lastNorm))return 40;
 const h1Block=(doc?.blocks||[]).find(b=>b.tag==='H1');
 const h1Norm=compact(h1Block?.text||'');
 if(h1Norm.length>=5&&!GENERIC_SLUGS.has(h1Norm)&&qCompact.includes(h1Norm))return 40;
 return 0;
}
export function splitSections(doc){const out=[];let section={heading:'Document introduction',anchor:null,level:0,blocks:[],blockIndices:[]};for(let idx=0;idx<doc.blocks.length;idx++){const b=doc.blocks[idx];if(/^H[1-4]$/.test(b.tag)){if(section.blocks.length)out.push(section);section={heading:b.text.replace(/\s+/g,' ').trim(),anchor:b.anchor,level:Number(b.tag.slice(1)),blocks:[],blockIndices:[]}}else if(b.text.trim()){section.blocks.push(b.text);section.blockIndices.push(idx)}}if(section.blocks.length)out.push(section);return out}
const matches=(text,term)=>text.includes(norm(term))||compact(text).includes(compact(term));
export function selectIntentSections(documents,query,limit=8){
 const viewportOnly=/\bviewport\b/i.test(query)&&!/\b(?:simulscan|capture|ocr|place document|confirmation|scan prompt)\b/i.test(query);const active=rules.filter(r=>r.trigger.test(query)&&!(viewportOnly&&['pre_capture_prompt','post_capture_confirmation'].includes(r.id))),tokens=queryTokens(query);
 const docMeta=documents.map((doc,docOrder)=>({doc,docOrder,affinity:scoreDocTargetAffinity(doc,query)}));
 const all=docMeta.flatMap(({doc,docOrder,affinity})=>splitSections(doc).map((s,index)=>({...s,doc,docOrder,docAffinity:affinity,index,text:s.blocks.join('\n').replace(/\s+/g,' ').trim()}))).filter(s=>s.text);
 const scored=all.map(s=>{const h=norm(s.heading),body=norm(s.text),base=tokens.reduce((n,t)=>n+2*Number(h.includes(t))+Number(body.includes(t)),0)-(s.level===1?8:0);const facets={};let maxFacet=0;for(const f of active){let x=0;for(const term of f.terms){const exactH=compact(h)===compact(term);if(exactH)x+=f.id==='scanner_status_return'&&compact(term)==='returnvalues'?25:20;else if(matches(h,term))x+=8;if(matches(body,term))x+=2}if(x>0){const val=x+(s.level>=3?3:0)-(s.level===1?8:0);facets[f.id]=val;if(val>maxFacet)maxFacet=val}}return {...s,base,facets,maxFacet}});
 const chosen=[],seen=new Set(),perDocCount=new Map();
 function choose(s,maxPerDoc=Infinity){const docKey=s.doc.digest??String(s.docOrder);const curCount=perDocCount.get(docKey)||0;if(curCount>=maxPerDoc)return false;const key=docKey+'|'+s.index;if(!seen.has(key)&&chosen.length<limit){seen.add(key);perDocCount.set(docKey,curCount+1);chosen.push(s);return true}return false}

 // Pass 1: Target-Page Lock — reserve up to 4 slots across docs whose URL slug or H1 matches query.
 const targetDocs=docMeta.filter(m=>m.affinity>0).sort((a,b)=>b.affinity-a.affinity||a.docOrder-b.docOrder);
 if(targetDocs.length){
  const targetBudget=Math.min(4,limit);
  const selectedTargets=targetDocs.slice(0,2);
  const perTarget=selectedTargets.length===1?targetBudget:Math.max(2,Math.floor(targetBudget/selectedTargets.length));
  for(const td of selectedTargets){
   const rankedInTarget=scored.filter(s=>s.docOrder===td.docOrder&&(s.maxFacet>0||s.base>0)).sort((a,b)=>{
    const aSpecial=/^(?:return\s+values|barcode\s+scanning)$/i.test(String(a.heading||'').trim())?1:0;
    const bSpecial=/^(?:return\s+values|barcode\s+scanning)$/i.test(String(b.heading||'').trim())?1:0;
    return b.maxFacet-a.maxFacet||bSpecial-aSpecial||b.base-a.base||a.index-b.index;
   });
   let taken=0;
   for(const sec of rankedInTarget){if(taken>=perTarget||chosen.length>=targetBudget)break;if(choose(sec))taken++}
  }
 }

 // Pass 2: Cross-Page Support — fill remaining slots across active facets, capping non-target siblings at 2 each.
 for(const f of active){
  const ranked=scored.filter(s=>(s.facets[f.id]||0)>0).sort((a,b)=>b.docAffinity-a.docAffinity||b.facets[f.id]-a.facets[f.id]||b.base-a.base||a.index-b.index);
  if(ranked.length){
   for(const cand of ranked){const cap=cand.docAffinity>0?Infinity:2;if(choose(cand,cap))break}
   if(f.id==='dependency_artifact'&&ranked[1]){const cap=ranked[1].docAffinity>0?Infinity:2;choose(ranked[1],cap)}
  }
 }
 // Continue filling remaining slots from target docs if they carry more relevant sections, then siblings.
 if(chosen.length<limit&&active.length){
  const extras=scored.filter(s=>s.maxFacet>0||s.base>0).sort((a,b)=>b.docAffinity-a.docAffinity||b.maxFacet-a.maxFacet||b.base-a.base||a.index-b.index);
  for(const sec of extras){if(chosen.length>=limit)break;choose(sec,sec.docAffinity>0?Infinity:2)}
 }
 // For no recognised intent, use only positive lexical candidates; never fabricate evidence.
 if(!active.length)for(const s of scored.filter(x=>x.base>0).sort((a,b)=>b.docAffinity-a.docAffinity||b.base-a.base).slice(0,Math.min(4,limit)))choose(s,s.docAffinity>0?Infinity:2);
 const sections=chosen.map(s=>({...s,excerpt:relevantExcerpt(s,active,tokens)}));
 const covered=active.filter(f=>sections.some(s=>f.terms.some(t=>matches(norm(s.excerpt.text),t)))).map(f=>f.id);const missing=active.filter(f=>!covered.includes(f.id)).map(f=>f.id);
 return {sections,covered,missing,limitations:'Retrieval coverage means candidate text was located, not that the actual question is answered.'}
}

const API_SPEC_HEADING_RE=/^(?:return\s+values?|parameters?|result\s+codes?)$/i;
const API_CONTRACT_KEY_RE=/\b(?:EXTRA[_\s]+(?:NAME|TYPE|DATA|VALUE)|ACTION\s*\[)/i;
const API_CONTRACT_LEAD_RE=/\b(?:EXTRA[_\s]+(?:NAME|TYPE|DATA|VALUE)|ACTION\s*\[|RETURNS?\s+(?:A|AN|THE)\b|POSSIBLE\s+VALUES?)/i;
const normAnchor=s=>String(s??'').replace(/^#/,'').toLowerCase().replace(/[^a-z0-9]/g,'');

function findingMatchesSection(finding,doc,section,secTextNorm){
 if(!finding||typeof finding!=='object')return false;
 const docId=doc?.docId??doc?.digest??'';
 if(finding.docDigest&&doc?.digest&&finding.docDigest!==doc.digest)return false;
 if(finding.digest&&doc?.digest&&finding.digest!==doc.digest)return false;
 if(finding.docId&&docId&&finding.docId!==docId)return false;
 if(finding.url&&doc?.url&&String(finding.url).split('#')[0]!==String(doc.url).split('#')[0])return false;
 if(finding.anchor!==undefined&&finding.anchor!==null&&String(finding.anchor).trim()){
  if(normAnchor(finding.anchor)&&normAnchor(finding.anchor)===normAnchor(section.anchor||section.heading))return true;
 }
 if(Number.isInteger(finding.docBlockIndex)&&Array.isArray(section.blockIndices)){
  if(section.blockIndices.includes(finding.docBlockIndex))return true;
 }
 if(typeof finding.sectionHeading==='string'&&finding.sectionHeading.trim()){
  if(finding.sectionHeading.trim().toLowerCase()===String(section.heading||'').trim().toLowerCase())return true;
 }
 const ev=typeof finding.verbatimEvidence==='string'?norm(finding.verbatimEvidence).replace(/\s+/g,' ').trim():'';
 if(ev&&secTextNorm.includes(ev))return true;
 return false;
}

export function listDocSections(doc,lintFindings=[]){
 if(!doc||!Array.isArray(doc.blocks))return [];
 const findings=Array.isArray(lintFindings)?lintFindings:[];
 return splitSections(doc).map(sec=>{
  const joined=sec.blocks.join('\n');
  const secTextNorm=norm(joined).replace(/\s+/g,' ').trim();
  const lintHitCount=findings.filter(f=>findingMatchesSection(f,doc,sec,secTextNorm)).length;
  return {
   anchor:sec.anchor??null,
   heading:sec.heading,
   level:sec.level,
   charCount:joined.length,
   blockCount:sec.blocks.length,
   lintHitCount,
  };
 });
}

export function searchDocSections(docsArray,query,{limit=6}={}){
 const docs=Array.isArray(docsArray)?docsArray:[];
 const q=String(query||'').trim();
 if(!docs.length||!q)return [];
 const cappedLimit=Math.min(20,Math.max(1,Number.isInteger(limit)?limit:6));
 const qNorm=norm(q).replace(/\s+/g,' ').trim();
 const tokens=queryTokens(q);
 const active=rules.filter(r=>r.trigger.test(q));
 const candidates=[];
 docs.forEach((doc,docOrder)=>{
  if(!doc||!Array.isArray(doc.blocks))return;
  const docId=doc.docId||doc.digest||doc.url||String(docOrder);
  const url=doc.url||'';
  splitSections(doc).forEach((sec,secIndex)=>{
   const joined=sec.blocks.join('\n').replace(/\s+/g,' ').trim();
   if(!joined)return;
   const hNorm=norm(sec.heading);
   const bNorm=norm(joined);
   let score=0;
   if(qNorm.length>=3&&hNorm.includes(qNorm))score+=16;
   if(qNorm.length>=3&&bNorm.includes(qNorm))score+=8;
   for(const t of tokens){
    if(hNorm.includes(t))score+=4;
    if(bNorm.includes(t))score+=2;
   }
   const facets={};
   for(const f of active){
    let fx=0;
    for(const term of f.terms){
     if(matches(hNorm,term))fx+=6;
     if(matches(bNorm,term))fx+=2;
    }
    if(fx>0){facets[f.id]=fx;score+=fx;}
   }
   if(score>0){
    candidates.push({docId,url,docOrder,secIndex,sec:{...sec,facets,text:joined},score});
   }
  });
 });
 candidates.sort((a,b)=>b.score-a.score||a.docOrder-b.docOrder||a.secIndex-b.secIndex);
 return candidates.slice(0,cappedLimit).map(c=>{
  const excerpt=relevantExcerpt(c.sec,active,tokens);
  const snippetMax=600;
  let snippet=excerpt.text;
  let truncated=Boolean(excerpt.truncated);
  if(snippet.length>snippetMax){
   const lower=snippet.toLowerCase();
   const pos=tokens.map(t=>lower.indexOf(t)).filter(p=>p>=0).sort((a,b)=>a-b)[0]??0;
   const start=Math.max(0,Math.min(pos-120,snippet.length-snippetMax));
   snippet=snippet.slice(start,start+snippetMax);
   truncated=true;
  }
  return {
   docId:c.docId,
   url:c.url,
   anchor:c.sec.anchor??null,
   heading:c.sec.heading,
   snippet,
   blockIndex:excerpt.docBlockIndex??excerpt.blockIndex??0,
   truncated,
  };
 });
}

export function readDocSection(doc,anchor,{offset=0,maxChars=4000}={}){
 if(!doc||!Array.isArray(doc.blocks)){
  return {ok:false,errorCode:'DOC_NOT_FOUND',error:'Document not found.'};
 }
 const sections=splitSections(doc);
 let target=null;
 if(anchor===null||anchor===''){
  target=sections.find(s=>s.anchor===null||s.anchor===''||s.heading==='Document introduction')||null;
 }else{
  const rawAnchor=String(anchor).replace(/^#/,'');
  target=
   sections.find(s=>s.anchor===anchor||s.anchor===rawAnchor)||
   sections.find(s=>s.anchor!==null&&normAnchor(s.anchor)===normAnchor(rawAnchor))||
   sections.find(s=>normAnchor(s.heading)===normAnchor(rawAnchor))||
   null;
 }
 if(!target){
  return {ok:false,errorCode:'SECTION_NOT_FOUND',error:`Section "${String(anchor)}" not found.`};
 }
 const fullText=target.blocks.join('\n');
 const totalChars=fullText.length;
 const safeOffset=Math.max(0,Math.min(totalChars,Number.isInteger(offset)?offset:0));
 const safeMax=Math.max(1,Math.min(4000,Number.isInteger(maxChars)?maxChars:4000));
 const text=fullText.slice(safeOffset,safeOffset+safeMax);
 const endPos=safeOffset+text.length;
 const truncated=endPos<totalChars;
 return {
  ok:true,
  docId:doc.docId||doc.digest||doc.url||'',
  url:doc.url||'',
  anchor:target.anchor??null,
  heading:target.heading,
  text,
  offset:safeOffset,
  totalChars,
  nextOffset:truncated?endPos:null,
  truncated,
 };
}

// Preserve original source words, selecting a bounded contiguous window around strong intent terms.
// For API Return Values / Parameters / Result Codes sections (or sections carrying EXTRA NAME/TYPE keys),
// keep leading summary prose + contract key lines in document order so bullet scoring never drops them.
// For general prose/parameter sections, expand a contiguous sibling window (following blocks first,
// then preceding blocks) up to 1100 chars so short labels like "Shown if:" keep their rule text.
function relevantExcerpt(section,active,tokens){
 const heading=String(section.heading||'').trim();
 const maxLen=1100;
 const blocks=section.blocks.map((raw,index)=>({text:raw.replace(/\s+/g,' ').trim(),index})).filter(b=>b.text);
 if(blocks.length>1&&(API_SPEC_HEADING_RE.test(heading)||blocks.some(b=>API_CONTRACT_KEY_RE.test(b.text)))){
  const joinedAll=blocks.map(b=>b.text).join('\n');
  if(joinedAll.length<=maxLen){
   return {
    text:joinedAll,
    blockIndex:blocks[0].index,
    endBlockIndex:blocks[blocks.length-1].index,
    docBlockIndex:section.blockIndices?.[blocks[0].index]??blocks[0].index,
    docBlockIndices:blocks.map(b=>section.blockIndices?.[b.index]??b.index),
    start:0,
    end:joinedAll.length,
    truncated:false,
   };
  }
  const pinnedSet=new Set([0]);
  for(let i=1;i<blocks.length;i++){
   if(API_CONTRACT_KEY_RE.test(blocks[i].text)||(i<=2&&API_CONTRACT_LEAD_RE.test(blocks[i].text)))pinnedSet.add(i);
  }
  const contractAfter0=[...pinnedSet].filter(i=>i>0).sort((a,b)=>a-b);
  const reserveForContracts=contractAfter0.reduce((sum,i)=>sum+Math.min(blocks[i].text.length,220)+1,0);
  const block0Cap=Math.min(blocks[0].text.length,Math.max(160,maxLen-Math.min(reserveForContracts,Math.floor(maxLen*0.55))));
  const selectedTexts=new Map();
  const text0=blocks[0].text.slice(0,block0Cap);
  selectedTexts.set(0,text0);
  let usedLen=text0.length;
  let anyClipped=text0.length<blocks[0].text.length;
  for(const i of contractAfter0){
   const remaining=maxLen-usedLen-1;
   if(remaining<=0){anyClipped=true;continue;}
   const piece=blocks[i].text.slice(0,remaining);
   selectedTexts.set(i,piece);
   usedLen+=1+piece.length;
   if(piece.length<blocks[i].text.length)anyClipped=true;
  }
  let droppedAny=false;
  for(let i=1;i<blocks.length;i++){
   if(selectedTexts.has(i))continue;
   const remaining=maxLen-usedLen-1;
   if(blocks[i].text.length<=remaining){
    selectedTexts.set(i,blocks[i].text);
    usedLen+=1+blocks[i].text.length;
   }else{
    droppedAny=true;
    break;
   }
  }
  const includedPos=[...selectedTexts.keys()].sort((a,b)=>a-b);
  const text=includedPos.map(i=>selectedTexts.get(i)).join('\n');
  const firstBlk=blocks[includedPos[0]];
  const lastBlk=blocks[includedPos[includedPos.length-1]];
  return {
   text,
   blockIndex:firstBlk.index,
   endBlockIndex:lastBlk.index,
   docBlockIndex:section.blockIndices?.[firstBlk.index]??firstBlk.index,
   docBlockIndices:includedPos.map(i=>section.blockIndices?.[blocks[i].index]??blocks[i].index),
   start:0,
   end:text.length,
   truncated:includedPos.length<blocks.length||anyClipped||droppedAny,
  };
 }
 const applicable=active.filter(f=>(section.facets[f.id]||0)>0);
 const terms=[...new Set(applicable.flatMap(f=>f.terms))];
 const scored=blocks.map(b=>{const t=norm(b.text);let score=0;for(const term of terms)if(matches(t,term))score+=term==='compileonly'||term==='viewportwidth'||term==='actual physical device width'?30:term==='weinre'||term==='remote debug inspector'?12:4;for(const token of tokens)if(t.includes(token))score++;return {...b,score};}).sort((a,b)=>b.score-a.score||a.index-b.index);
 const best=scored[0];if(!best){const raw0=(section.blocks[0]||section.text||'').replace(/\s+/g,' ').trim(),text0=raw0.slice(0,maxLen);return {text:text0,blockIndex:section.blocks.length?0:null,docBlockIndex:section.blockIndices?.length?section.blockIndices[0]:null,docBlockIndices:section.blockIndices?.length?[section.blockIndices[0]]:[],start:0,end:text0.length,truncated:raw0.length>text0.length};}
 if(best.text.length>maxLen){
  const position=terms.map(t=>({t,p:best.text.toLowerCase().indexOf(t.toLowerCase())})).filter(x=>x.p>=0).sort((a,b)=>(b.t==='compileonly')-(a.t==='compileonly')||b.t.length-a.t.length)[0]?.p??0;
  const start=Math.max(0,Math.min(position-220,best.text.length-maxLen));
  const text=best.text.slice(start,start+maxLen);
  const docIdx=section.blockIndices?.[best.index]??best.index;
  return {text,blockIndex:best.index,endBlockIndex:best.index,docBlockIndex:docIdx,docBlockIndices:[docIdx],start,end:start+text.length,truncated:start>0||start+text.length<best.text.length};
 }
 const bestPos=blocks.findIndex(b=>b.index===best.index);
 let lo=bestPos;
 let hi=bestPos;
 let usedLen=blocks[bestPos].text.length;
 let pinLead0=false;
 if(bestPos>0&&blocks[0].text.length<=220&&usedLen+1+blocks[0].text.length<=maxLen){
  pinLead0=true;
  usedLen+=1+blocks[0].text.length;
  if(bestPos===1)lo=0;
 }
 // Expand following sibling blocks first so rule definitions after labels are preserved.
 while(hi+1<blocks.length){
  const addLen=1+blocks[hi+1].text.length;
  if(usedLen+addLen>maxLen)break;
  hi+=1;
  usedLen+=addLen;
 }
 // Then expand preceding sibling blocks while budget remains.
 const minLo=pinLead0?1:0;
 while(lo-1>=minLo){
  const addLen=1+blocks[lo-1].text.length;
  if(usedLen+addLen>maxLen)break;
  lo-=1;
  usedLen+=addLen;
 }
 const includedPos=[];
 if(pinLead0&&lo>0)includedPos.push(0);
 for(let i=lo;i<=hi;i++)includedPos.push(i);
 const text=includedPos.map(i=>blocks[i].text).join('\n');
 const firstBlk=blocks[includedPos[0]];
 const lastBlk=blocks[includedPos[includedPos.length-1]];
 return {
  text,
  blockIndex:firstBlk.index,
  endBlockIndex:lastBlk.index,
  docBlockIndex:section.blockIndices?.[firstBlk.index]??firstBlk.index,
  docBlockIndices:includedPos.map(i=>section.blockIndices?.[blocks[i].index]??blocks[i].index),
  start:0,
  end:text.length,
  truncated:includedPos.length<blocks.length,
 };
}
