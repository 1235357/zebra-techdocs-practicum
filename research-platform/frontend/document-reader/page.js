(function(root){
'use strict';
function selectedPage(hash,pages){const match=/^#doc=([a-z-]{1,40})(?:&section=([a-z0-9_-]{1,64}))?$/.exec(hash||'');return pages.find(p=>match&&p.id===match[1])||pages.find(p=>p.fullTemplate)||pages[0];}
function selectedSection(hash,page){const match=/^#doc=([a-z-]{1,40})&section=([a-z0-9_-]{1,64})$/.exec(hash||'');return match&&page.id===match[1]&&(page.sections||[]).includes(match[2])?match[2]:null;}
function mount(win){
 const doc=win.document,pages=win.PUBLIC_REVISED_DOCUMENTS;
 if(/^#case=[A-Za-z0-9_-]{1,80}$/.test(win.location.hash)){win.location.replace('/case-review/'+win.location.hash);return;}
 const get=id=>doc.getElementById(id),make=(tag,text)=>{const el=doc.createElement(tag);el.textContent=text;return el;};
 function paragraphs(id,values,tag='p'){const el=get(id);el.replaceChildren(...values.map(v=>make(tag,v)));}

 let currentPage=null,activeView=null;
 const oemModes=['marked','clean','original'];
 const oemPage=p=>!!p&&p.fullTemplate==='oeminfo-complete';
 function selectOemView(mode,page,followAnchor){
  if(!oemModes.includes(mode)||!oemPage(page))return;
  const reader=get('complete-article');
  const old=get('oem-original-active');
  if(old&&old.parentNode===reader)old.remove();
  const revised=get('oem-revised-active');
  if(revised)for(const item of revised.querySelectorAll('[id], [data-oem-anchor]')){
   if(mode==='original'){if(item.id){item.setAttribute('data-oem-anchor',item.id);item.removeAttribute('id');}}
   else if(item.hasAttribute('data-oem-anchor')){item.id=item.getAttribute('data-oem-anchor');item.removeAttribute('data-oem-anchor');}
  }
  reader.setAttribute('data-oem-view',mode);
  get('edit-legend').hidden=mode!=='marked';
  for(const name of oemModes)get('oem-view-'+name).setAttribute('aria-pressed',String(name===mode));
  if(mode==='original'){
   const original=make('div','');original.id='oem-original-active';
   original.appendChild(get(page.fullTemplate+'-original').content.cloneNode(true));
   original.querySelectorAll('a[href^="#"]').forEach(a=>{
    const id=a.getAttribute('href').slice(1);
    if((page.sections||[]).includes(id))a.setAttribute('href','#doc='+page.id+'&section='+id);
   });
   reader.appendChild(original);
  }
  if(followAnchor){
   const section=selectedSection(win.location.hash,page);
   const id=section==='comment-o2'&&mode!=='marked'?'caller-signature-not-device-serial':section;
   if(id&&(!id.startsWith('comment-')||mode==='marked')){
    const target=(mode==='original'?get('oem-original-active'):get('oem-revised-active'));
    const el=target&&target.querySelector('[id="'+id+'"]');
    if(el)el.scrollIntoView({block:'start'});
   }
  }
 }
 function render(){const table=!(win.location.hash||'') || /^#(?:cases|case-table|findings|decision|patterns|live-techdocs-audit|agent-progress|scope|forge-demo)$/.test(win.location.hash);const previousView=activeView;activeView=table?'table':'reader';get('case-table').hidden=!table;get('reader-workspace').hidden=table;if(table){if(previousView==='reader')get('case-table').focus();currentPage=null;doc.title='Zebra EMC TechDocs · Final Research Report & Multi-Agent Harness';const anchor=win.location.hash&&win.location.hash.slice(1);if(anchor&&anchor!=='case-table'){const target=get(anchor);if(target)target.scrollIntoView({block:'start'});}return;}if(currentPage&&currentPage.fullTemplate){const section=selectedSection(win.location.hash,currentPage);if(section){if(oemPage(currentPage)&&get('complete-article').getAttribute&&get('complete-article').getAttribute('data-oem-view')!=='marked'){if(section.startsWith('comment-'))selectOemView('marked',currentPage,false);else{const pane=get('oem-original-active');const entry=pane&&pane.querySelector('[id="'+section+'"]');if(entry){entry.scrollIntoView({block:'start'});return;}}}if(section.startsWith('comment-')){get(section).open=true;get(section).querySelector('summary').focus();}get(section).scrollIntoView({block:'start'});return;}if(/^#(notify|functionprototype|parameters|resultcodes|examplecode|revision-evidence)$/.test(win.location.hash)&&currentPage.id==='notify-latest')return;}if(/^#case=[A-Za-z0-9_-]{1,80}$/.test(win.location.hash)){win.location.replace('/case-review/'+win.location.hash);return;}const page=selectedPage(win.location.hash,pages);currentPage=page;doc.title=page.title+' · Revised documentation';get('breadcrumb').textContent=page.breadcrumb||('DataWedge / '+page.version+' / API');get('document-title').textContent=page.title;get('section-title').textContent=page.heading;paragraphs('revised-body',page.paragraphs);get('revised-code').hidden=!page.code.length;get('code-lines').textContent=page.code.join('\n');get('document-location').textContent='Section location: '+page.location;get('official-link').href=page.official;paragraphs('question-body',page.questions);get('forum-link').href=page.forum;get('additional-forum-links').replaceChildren(...(page.questionLinks||[]).slice(1).map(item=>{const a=make('a','Open forum question '+item.id+' ↗');a.href=item.url;a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';return a;}));get('evidence-link').href=page.evidence||'/documentation-proposals/#'+page.caseId;get('original-body').replaceChildren(...page.originals.map(source=>{const card=doc.createElement('div'),link=make('a',source.title+' · '+source.location);link.href=source.url;link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';card.appendChild(make('blockquote',source.text));card.appendChild(link);return card;}));if(!page.originals.length)get('original-body').appendChild(make('p','No original excerpt is reproduced here. Open the official source above.'));get('document-limits').textContent=page.limits;
 const full=!!page.fullTemplate;get('edit-legend').hidden=!full;get('evidence-link').textContent=full?(page.evidenceLabel||'Read the earlier 13.0 proposal (not this archive version)'):'Read the published source comparison';get('excerpt-article').hidden=full;get('complete-article').hidden=!full;get('complete-article').replaceChildren();get('complete-article').removeAttribute('data-oem-view');get('oem-view-controls').hidden=!oemPage(page);get('document-scope').textContent=full?page.fullScope:'Revised wording shown directly. Selected section, not the full original page. Unapproved editorial proposal.';get('original-scope').textContent=full?'Complete original archived article. Display-only duplicate IDs and internal anchor links are removed in this comparison.':'Selected original excerpts only, not a complete original page or a reconstructed full-document diff.';
 if(full){const provenance=make('p',page.sourceLabel||'Source: public archive 3c7a050 · latest snapshot, navigation 15.0. '),archive=make('a','View the exact archived source ↗');archive.href=page.archive;archive.rel='noopener noreferrer';archive.referrerPolicy='no-referrer';provenance.appendChild(archive);get('complete-article').appendChild(provenance);const revised=get(page.fullTemplate+'-revised').content.cloneNode(true);revised.querySelectorAll('a[href^="#"]').forEach(a=>{const section=a.getAttribute('href').slice(1);if((page.sections||[]).includes(section)){a.setAttribute('href','#doc='+page.id+'&section='+section);if(section.startsWith('comment-'))a.addEventListener('click',()=>{get(section).open=true;get(section).querySelector('summary').focus();get(section).scrollIntoView({block:'start'});});}});if(oemPage(page)){const paired=make('div','');paired.id='oem-revised-active';paired.appendChild(revised);get('complete-article').appendChild(paired);selectOemView('marked',page,false);}else get('complete-article').appendChild(revised);const original=get(page.fullTemplate+'-original').content.cloneNode(true);original.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));original.querySelectorAll('a[href^="#"]').forEach(el=>el.removeAttribute('href'));get('original-body').replaceChildren(original);}
 for(const id of ['question-panel','original-panel','limits-panel'])get(id).open=false;
 const section=selectedSection(win.location.hash,page);
 if(previousView==='table')get('document').focus({preventScroll:!!section});
 if(section){if(section.startsWith('comment-')){get(section).open=true;get(section).querySelector('summary').focus();}get(section).scrollIntoView({block:'start'});}
 }

 get('skip-document').addEventListener('click',event=>{event.preventDefault();const target=get(get('case-table').hidden?'document':'case-table');target.focus();target.scrollIntoView({block:'start'});});
 for(const mode of oemModes)get('oem-view-'+mode).addEventListener('click',()=>selectOemView(mode,currentPage,true));
 win.addEventListener('hashchange',render);render();return {render};
}
if(typeof module==='object'&&module.exports)module.exports={selectedPage,selectedSection,mount};else mount(root);
})(typeof window!=='undefined'?window:globalThis);
