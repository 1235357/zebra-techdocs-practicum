(function(root){
'use strict';
function selectedPage(hash,pages){const match=/^#doc=([a-z-]{1,40})$/.exec(hash||'');return pages.find(p=>match&&p.id===match[1])||pages[0];}
function mount(win){
 const doc=win.document,pages=win.PUBLIC_REVISED_DOCUMENTS;
 if(/^#case=[A-Za-z0-9_-]{1,80}$/.test(win.location.hash)){win.location.replace('/case-review/'+win.location.hash);return;}
 const get=id=>doc.getElementById(id),make=(tag,text)=>{const el=doc.createElement(tag);el.textContent=text;return el;};
 function paragraphs(id,values,tag='p'){const el=get(id);el.replaceChildren(...values.map(v=>make(tag,v)));}
 const links=pages.map(page=>{const a=make('a',page.title);a.href='#doc='+page.id;get('page-list').appendChild(a);return a;});
 function render(){if(/^#case=[A-Za-z0-9_-]{1,80}$/.test(win.location.hash)){win.location.replace('/case-review/'+win.location.hash);return;}const page=selectedPage(win.location.hash,pages);doc.title=page.title+' · Revised documentation';get('breadcrumb').textContent=page.breadcrumb||('DataWedge / '+page.version+' / API');get('document-title').textContent=page.title;get('section-title').textContent=page.heading;paragraphs('revised-body',page.paragraphs);get('revised-code').hidden=!page.code.length;get('code-lines').textContent=page.code.join('\n');get('document-location').textContent='Section location: '+page.location;get('official-link').href=page.official;paragraphs('question-body',page.questions);get('forum-link').href=page.forum;get('additional-forum-links').replaceChildren(...(page.questionLinks||[]).slice(1).map(item=>{const a=make('a','Open forum question '+item.id+' ↗');a.href=item.url;a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';return a;}));get('evidence-link').href=page.evidence||'/documentation-proposals/#'+page.caseId;get('original-body').replaceChildren(...page.originals.map(source=>{const card=doc.createElement('div'),link=make('a',source.title+' · '+source.location);link.href=source.url;link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';card.appendChild(make('blockquote',source.text));card.appendChild(link);return card;}));if(!page.originals.length)get('original-body').appendChild(make('p','No original excerpt is reproduced here. Open the official source above.'));get('document-limits').textContent=page.limits;
 for(const id of ['question-panel','original-panel','limits-panel'])get(id).open=false;
 links.forEach((a,i)=>{if(pages[i].id===page.id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 }
 get('directory-toggle').addEventListener('click',()=>{const hidden=!get('directory').hidden;get('directory').hidden=hidden;get('directory-toggle').setAttribute('aria-expanded',String(!hidden));get('directory-toggle').textContent=hidden?'Show contents':'Hide contents';});
 get('skip-document').addEventListener('click',event=>{event.preventDefault();get('document').focus();get('document').scrollIntoView({block:'start'});});
 win.addEventListener('hashchange',render);render();return {render};
}
if(typeof module==='object'&&module.exports)module.exports={selectedPage,mount};else mount(root);
})(typeof window!=='undefined'?window:globalThis);
