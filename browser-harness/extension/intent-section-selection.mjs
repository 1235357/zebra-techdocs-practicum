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
 {id:'scanner_status_return',trigger:/\b(?:get_scanner_status|getscannerstatus|get_active_profile|getactiveprofile|scanner\s+status)\b/i,terms:['getscannerstatus','get_scanner_status','getactiveprofile','get_active_profile','extra_result','return values']},
 {id:'config_result_contract',trigger:/\b(?:get_config|set_config|import_config|result_info|send_result)\b/i,terms:['get_config','set_config','import_config','send_result','result_info','plugin_config']},
 {id:'profile_list_receiver',trigger:/\b(?:get_profiles_list|getprofileslist|profiles?\s+list)\b/i,terms:['getprofileslist','get_profiles_list','registerreceiver','result_get_profiles_list','broadcastreceiver']},
 {id:'ehs_link_deployment',trigger:/\b(?:linkremoval|default\s+web\s+link|persistent\s+launcher|ehs\.xml)\b/i,terms:['link removal','linkremoval','user mode','mass deployment','default launcher','enterprisehomescreen.xml']}
];
const stop=new Set(['this','that','with','from','have','does','what','when','which','using','used','device','zebra','version','need','would','could','please']);
const norm=s=>String(s??'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
const compact=s=>norm(s).replace(/[^a-z0-9]/g,'');
const queryTokens=s=>[...new Set((norm(s).match(/[a-z][a-z0-9_]{3,}/g)||[]).filter(t=>!stop.has(t)))];
export function splitSections(doc){const out=[];let section={heading:'Document introduction',anchor:null,level:0,blocks:[],blockIndices:[]};for(let idx=0;idx<doc.blocks.length;idx++){const b=doc.blocks[idx];if(/^H[1-4]$/.test(b.tag)){if(section.blocks.length)out.push(section);section={heading:b.text.replace(/\s+/g,' ').trim(),anchor:b.anchor,level:Number(b.tag.slice(1)),blocks:[],blockIndices:[]}}else if(b.text.trim()){section.blocks.push(b.text);section.blockIndices.push(idx)}}if(section.blocks.length)out.push(section);return out}
const matches=(text,term)=>text.includes(norm(term))||compact(text).includes(compact(term));
export function selectIntentSections(documents,query,limit=8){
 const viewportOnly=/\bviewport\b/i.test(query)&&!/\b(?:simulscan|capture|ocr|place document|confirmation|scan prompt)\b/i.test(query);const active=rules.filter(r=>r.trigger.test(query)&&!(viewportOnly&&['pre_capture_prompt','post_capture_confirmation'].includes(r.id))),tokens=queryTokens(query);
 const all=documents.flatMap(doc=>splitSections(doc).map((s,index)=>({...s,doc,index,text:s.blocks.join('\n').replace(/\s+/g,' ').trim()}))).filter(s=>s.text);
 const scored=all.map(s=>{const h=norm(s.heading),body=norm(s.text),base=tokens.reduce((n,t)=>n+2*Number(h.includes(t))+Number(body.includes(t)),0)-(s.level===1?8:0);const facets={};for(const f of active){let x=0;for(const term of f.terms){if(compact(h)===compact(term))x+=20;else if(matches(h,term))x+=8;if(matches(body,term))x+=2}if(x>0)facets[f.id]=x+(s.level>=3?3:0)-(s.level===1?8:0)}return {...s,base,facets}});
 const chosen=[],seen=new Set();
 function choose(s){const key=s.doc.digest+'|'+s.index;if(!seen.has(key)&&chosen.length<limit){seen.add(key);chosen.push(s);return true}return false}
 for(const f of active){const ranked=scored.filter(s=>(s.facets[f.id]||0)>0).sort((a,b)=>b.facets[f.id]-a.facets[f.id]||b.base-a.base||a.index-b.index);if(ranked.length){choose(ranked[0]);if(f.id==='dependency_artifact')choose(ranked[1]||ranked[0])}}
 // For no recognised intent, use only positive lexical candidates; never fabricate evidence.
 if(!active.length)for(const s of scored.filter(x=>x.base>0).sort((a,b)=>b.base-a.base).slice(0,Math.min(4,limit)))choose(s);
 const sections=chosen.map(s=>({...s,excerpt:relevantExcerpt(s,active,tokens)}));
 const covered=active.filter(f=>sections.some(s=>f.terms.some(t=>matches(norm(s.excerpt.text),t)))).map(f=>f.id);const missing=active.filter(f=>!covered.includes(f.id)).map(f=>f.id);
 return {sections,covered,missing,limitations:'Retrieval coverage means candidate text was located, not that the actual question is answered.'}
}

// Preserve original source words, selecting a bounded contiguous window around strong intent terms.
function relevantExcerpt(section,active,tokens){
 const applicable=active.filter(f=>(section.facets[f.id]||0)>0);
 const terms=[...new Set(applicable.flatMap(f=>f.terms))];
 const blocks=section.blocks.map((raw,index)=>({text:raw.replace(/\s+/g,' ').trim(),index})).filter(b=>b.text);
 const scored=blocks.map(b=>{const t=norm(b.text);let score=0;for(const term of terms)if(matches(t,term))score+=term==='compileonly'||term==='viewportwidth'||term==='actual physical device width'?30:term==='weinre'||term==='remote debug inspector'?12:4;for(const token of tokens)if(t.includes(token))score++;return {...b,score};}).sort((a,b)=>b.score-a.score||a.index-b.index);
 const best=scored[0];if(!best){const raw0=(section.blocks[0]||section.text||'').replace(/\s+/g,' ').trim(),text0=raw0.slice(0,850);return {text:text0,blockIndex:section.blocks.length?0:null,docBlockIndex:section.blockIndices?.length?section.blockIndices[0]:null,start:0,end:text0.length,truncated:raw0.length>text0.length};}
 const position=terms.map(t=>({t,p:best.text.toLowerCase().indexOf(t.toLowerCase())})).filter(x=>x.p>=0).sort((a,b)=>(b.t==='compileonly')-(a.t==='compileonly')||b.t.length-a.t.length)[0]?.p??0;
 const start=Math.max(0,Math.min(position-220,best.text.length-850));
 const text=best.text.slice(start,start+850);
 return {text,blockIndex:best.index,docBlockIndex:section.blockIndices?.[best.index]??best.index,start,end:start+text.length,truncated:start>0||start+text.length<best.text.length};
}
