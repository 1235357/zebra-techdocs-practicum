(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else api.mount(root);})(typeof window==='undefined'?null:window,function(){
'use strict';const MAX_BYTES=2*1024*1024;
function importer({engine,fixture,hash,apply,status,clearInput}){
 let generation=0;
 function clear(){generation++;clearInput();apply(fixture,false);status('Authored example. No file is loaded.');}
 async function load(file){const own=++generation;apply(fixture,false);status('Checking the local file…');
  try{
   if(!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>MAX_BYTES)throw Error('size');
   const buffer=await file.arrayBuffer();if(own!==generation)return false;
   if(!(buffer instanceof ArrayBuffer)||buffer.byteLength>MAX_BYTES||buffer.byteLength!==file.size)throw Error('bytes');
   const packet=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer));engine.validatePacket(packet);
   for(const d of packet.documents){const digest=await hash(d.original);if(own!==generation)return false;if(digest!==d.originalSha256)throw Error('digest');}
   if(own!==generation)return false;apply(packet,true);status('Local, unverified excerpts loaded in this tab. Fingerprints match; official authenticity and approval are not established.');return true;
  }catch(_){if(own===generation){clearInput();apply(fixture,false);status('The file could not be verified. Use a valid excerpt packet up to 2 MiB. The authored example has been restored.');}return false;}
 }
 return {clear,load};
}
function mount(win){const doc=win.document,el=id=>doc.getElementById(id),engine=win.RevisionEngine,fixture=win.PUBLIC_READER_EXAMPLE;let packet=fixture,imported=false,mode='tracked';
 const text=(tag,value)=>{const n=doc.createElement(tag);n.textContent=value;return n;};
 function draw(){const d=packet.documents.find(x=>x.id===el('reader-source').value)||packet.documents[0];if(!d)return;
  el('reader-title').textContent=d.title;el('reader-version').textContent=d.version+' · '+d.location;
  el('reader-provenance').textContent=imported?'LOCAL, UNVERIFIED EXCERPT · Not a complete document. A matching fingerprint does not verify official authenticity or approval.':'AUTHORED EXAMPLE · Fictional wording to demonstrate the interface. Not Zebra documentation or a customer case.';
  el('reader-official').hidden=!imported;if(imported)el('reader-official').href=d.url;else el('reader-official').removeAttribute('href');
  const p=el('reader-passage');p.replaceChildren();const noteAt=engine.noteOffset(d.original,d.edit,mode);let position=0,noteAdded=false;
  function note(){if(noteAdded||noteAt===null)return;noteAdded=true;const n=doc.createElement('details'),s=text('summary','[1] Review note'),body=text('p',d.edit.comment);n.className='inline-note';s.setAttribute('aria-label','Review note at this edit');n.append(s,body);p.append(n);}
  function chunk(kind,value){if(!value)return;const n=text(kind==='text'?'span':kind,value);if(kind==='del'||kind==='ins'){const a=text('span',kind==='del'?' [Deletion begins] ':' [Insertion begins] '),b=text('span',kind==='del'?' [Deletion ends] ':' [Insertion ends] ');a.className=b.className='sr-only';p.append(a,n,b);}else p.append(n);}
  for(const s of engine.segments(d.original,d.edit,mode)){const end=position+s.text.length;if(!noteAdded&&noteAt!==null&&noteAt>=position&&noteAt<=end){chunk(s.kind,s.text.slice(0,noteAt-position));note();chunk(s.kind,s.text.slice(noteAt-position));}else chunk(s.kind,s.text);position=end;}
  if(!noteAdded&&noteAt!==null&&noteAt===position)note();
  el('reader-limits').textContent=d.limits;el('reader-question').textContent=d.question;el('reader-digest').textContent='Excerpt SHA-256: '+d.originalSha256;
  const sources=el('reader-evidence');sources.replaceChildren();if(imported)for(const e of d.evidence){const li=doc.createElement('li'),a=text('a',e.title);a.href=e.url;a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';li.append(a);sources.append(li);}
  el('reader-evidence-detail').open=false;
  for(const b of doc.querySelectorAll('[data-reader-mode]'))b.setAttribute('aria-pressed',String(mode===b.dataset.readerMode));
 }
 function apply(next,isImported){packet=next;imported=isImported;mode='tracked';el('reader-source').replaceChildren();for(const d of next.documents){const o=text('option',d.title+' · '+d.version);o.value=d.id;el('reader-source').append(o);}el('reader-clear').disabled=!imported;draw();}
 try{engine.validatePacket(fixture);const control=importer({engine,fixture,hash:async value=>Array.from(new Uint8Array(await win.crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join(''),apply,status:value=>{el('reader-status').textContent=value;if(value==='Checking the local file…')el('reader-clear').disabled=false;},clearInput:()=>{el('reader-file').value='';}});
  el('reader-file').addEventListener('change',()=>{const file=el('reader-file').files[0];if(file)control.load(file);else control.clear();});el('reader-clear').addEventListener('click',()=>control.clear());el('reader-source').addEventListener('change',draw);for(const b of doc.querySelectorAll('[data-reader-mode]'))b.addEventListener('click',()=>{mode=b.dataset.readerMode;draw();});control.clear();
 }catch(_){el('reader-status').textContent='The reader could not start. No local file has been loaded.';for(const b of doc.querySelectorAll('button,input,select'))b.disabled=true;}
 const legacy=/^#case=([A-Z0-9-]{1,80})$/.exec(win.location.hash);if(legacy)win.location.replace('/case-review/'+win.location.hash);
}
return {importer,mount,MAX_BYTES};});
