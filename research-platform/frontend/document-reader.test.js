const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const pages=require('./document-reader/fixture.js'),{selectedPage,selectedSection,mount}=require('./document-reader/page.js');
const source=fs.readFileSync(__dirname+'/mobile-evidence/documentation-proposals.html','utf8');
const text=s=>s.replace(/<[^>]+>/g,'').replace(/&#x([0-9a-f]+);/gi,(_,v)=>String.fromCodePoint(parseInt(v,16))).replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim();
const ps=s=>[...s.matchAll(/<p[^>]*>(.*?)<\/p>/gs)].map(m=>text(m[1]));
const sec=(s,id)=>s.match(new RegExp('<section[^>]*aria-labelledby="'+id+'"[^>]*>(.*?)</section>','s'))[1];
test('published extraction source remains the reviewed exact version',()=>{assert.equal(crypto.createHash('sha256').update(source).digest('hex'),'c2b0303cb904fc6159206d322d03c74a6e483642682e42bef357d2aaf6154a53');});
test('all three revised sections equal ordered published paragraphs, code and question evidence',()=>{
 assert.deepEqual(pages.slice(0,3).map(p=>[p.id,p.caseId]),[['notify','ZF-d19627eb162c4aee'],['import-config','ZF-9654d98532d21b1d'],['set-config','ZF-152088f63120d0f2']]);
 for(const p of pages.slice(0,3)){const article=source.match(new RegExp('<article class="case" id="'+p.caseId+'".*?</article>','s'))[0],tc=p.id==='set-config';let revised=sec(article,(tc?'tc21-proposal-':'after-')+p.caseId);if(tc)revised=revised.split('<p><strong>Proposed cross-reference, not applied:</strong>')[0];assert.equal(p.heading,text(revised.match(/<h4>(.*?)<\/h4>/s)[1]));let body=revised.split('</h4>').slice(1).join('</h4>');if(!tc)body=body.split('<p><a href=')[0];assert.deepEqual(p.paragraphs,ps(body));assert.equal(p.paragraphs.length,3);const code=tc?[]:[...revised.split('<h4>Suggested sample change</h4>')[1].split('</div>')[0].matchAll(/<code>(.*?)<\/code>/gs)].map(m=>text(m[1]));assert.deepEqual(p.code,code);assert.equal(p.forum,article.match(/href="(https:\/\/developer.zebra.com[^"]+)"/)[1]);assert.equal(p.official,revised.match(/href="(https:\/\/techdocs[^"]+)"/)[1]);assert.deepEqual(p.questions,ps(sec(article,(tc?'tc21-question-':'question-')+p.caseId)));const before=sec(article,(tc?'tc21-original-':'before-')+p.caseId);const originals=[...before.matchAll(/<div class="document-card">(.*?)<\/div>/gs)].map(m=>m[1]).map(card=>{const quote=ps(card).find(s=>/^(Official excerpt|Original official excerpt)/.test(s));if(!quote)return null;const link=card.match(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/s);return{text:quote.replace(/^(?:Official excerpt|Original official excerpt)\s*:\s*/,''),title:text(link[2]),url:link[1],location:text(card.match(/<p class="small">(.*?)<\/p>/s)[1])};}).filter(Boolean);assert.deepEqual(p.originals,originals);}
});
function mounted(hash='',data=pages){class Element{constructor(tag='div'){this.tag=tag;this.children=[];this.listeners={};this.hidden=false;this.open=false;}focus(){this.focused=true;}scrollIntoView(){this.scrolled=true;}replaceChildren(...n){this.children=n;}appendChild(n){this.children.push(n);}setAttribute(k,v){this[k]=v;}removeAttribute(k){delete this[k];}addEventListener(k,f){this.listeners[k]=f;}get content(){return this;}cloneNode(){return new Element('fragment');}querySelectorAll(){return [];}querySelector(){return this;}}const els={},events={},doc={getElementById:id=>els[id]??=new Element(),createElement:t=>new Element(t)};let redirect=null;const win={document:doc,PUBLIC_REVISED_DOCUMENTS:data,location:{hash,replace:v=>redirect=v},addEventListener:(k,f)=>events[k]=f};mount(win);return{els,doc,win,events,get redirect(){return redirect;}};}
test('explicit 13.0 Notify renders its reviewed section and links',()=>{const{els,doc}=mounted('#doc=notify');assert.equal(doc.title,'Notify · Revised documentation');assert.equal(els['document-title'].textContent,'Notify');assert.deepEqual(els['revised-body'].children.map(c=>c.textContent),pages[0].paragraphs);assert.equal(els['code-lines'].textContent,pages[0].code.join('\n'));assert.equal(els['official-link'].href,pages[0].official);assert.equal(els['original-panel'].open,false);});
test('all hash page switches and back restore matching body, source, code and selection',()=>{const{els,win,events}=mounted('#doc=notify');for(const p of [...pages,pages[0]]){els['original-panel'].open=true;win.location.hash='#doc='+p.id;events.hashchange();assert.equal(els['document-title'].textContent,p.title);assert.deepEqual(els['revised-body'].children.map(c=>c.textContent),p.paragraphs);assert.equal(els['forum-link'].href,p.forum);assert.equal(els['revised-code'].hidden,!p.code.length);assert.equal(els['original-panel'].open,false);}});
test('unknown hashes cannot select or redirect arbitrary content',()=>{for(const h of ['#doc=unknown','#doc=../../secret','#doc=notify<script>','#document',''])assert.equal(selectedPage(h,pages),pages.find(p=>p.fullTemplate));});
test('legacy case syntax preserves old route and rejects unbounded targets',()=>{for(const h of ['#case=ZEBRA-001','#case=../../secret','#case=hello?secret','#case='+('a'.repeat(81))]){const m=mounted(h);assert.equal(m.redirect,h==='#case=ZEBRA-001'?'/case-review/'+h:null);}});
test('document text stays text even with HTML-like source values',()=>{const p=JSON.parse(JSON.stringify(pages));p[0].paragraphs=['<script>alert(1)</script>'];const{els}=mounted('#doc=notify',p);assert.equal(els['revised-body'].children[0].textContent,p[0].paragraphs[0]);assert.equal(els['revised-body'].children[0].tag,'p');});
test('static reader has visible status, no import UI or transport/storage calls',()=>{const html=fs.readFileSync(__dirname+'/document-reader/index.html','utf8'),js=fs.readFileSync(__dirname+'/document-reader/page.js','utf8');assert.match(html,/Proposed revision/);assert.match(html,/Unapproved editorial proposal/);assert.match(html,/not the full original page/);assert.doesNotMatch(html,/<input|<form|engine\.js|reader-file|authored example/i);assert.doesNotMatch(js,/innerHTML|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|FileReader/);assert.doesNotMatch(html,/id="directory"|directory-toggle/);assert.match(html,/changed lines are shown/);});
test('responsive directory and code overflow remain present',()=>{const css=fs.readFileSync(__dirname+'/document-reader/style.css','utf8');assert.match(css,/@media\(max-width:760px\)/);assert.match(css,/overflow:auto/);assert.match(css,/\[hidden\]\{display:none!important\}/);});

test('legacy hash navigation also retains the old route',()=>{const m=mounted();m.win.location.hash='#case=ZEBRA-001';m.events.hashchange();assert.equal(m.redirect,'/case-review/#case=ZEBRA-001');});

test('each original excerpt displays its own source title, version location and URL',()=>{for(const p of pages.filter(p=>p.originals.length)){const{els}=mounted('#doc='+p.id);assert.deepEqual(els['original-body'].children.map(c=>({text:c.children[0].textContent,url:c.children[1].href,label:c.children[1].textContent})),p.originals.map(o=>({text:o.text,url:o.url,label:o.title+' · '+o.location})));}});

test('skip to document preserves the selected non-default page and focuses its main',()=>{const m=mounted('#doc=set-config');let prevented=false;m.els['skip-document'].listeners.click({preventDefault(){prevented=true;}});assert(prevented);assert.equal(m.win.location.hash,'#doc=set-config');assert.equal(m.els['document-title'].textContent,'SET_CONFIG');assert(m.els.document.focused);assert(m.els.document.scrolled);});

test('one EHS revision retains both distinct linked forum questions',()=>{const e=pages.find(p=>p.id==='ehs-lifecycle');const src=JSON.parse(fs.readFileSync(__dirname+'/../documentation-proposals/ehs-lifecycle.json','utf8'));const group=src.shared_revision_groups[0];assert.deepEqual(e.questionLinks.map(q=>q.id),group.question_ids);assert.deepEqual(e.questionLinks.map(q=>q.url),src.questions.map(q=>q.provenance.source_url));assert.deepEqual(e.paragraphs,[group.proposed_note.lead,...group.proposed_note.checklist.map(c=>c.label+': '+c.text)]);const m=mounted('#doc=ehs-lifecycle');assert.equal(m.els['forum-link'].href,e.questionLinks[0].url);assert.equal(m.els['additional-forum-links'].children[0].href,e.questionLinks[1].url);assert.equal(m.els['evidence-link'].href,'/documentation-proposals/ehs-lifecycle/');assert.match(e.limits,/NOT_RUN/);m.win.location.hash='#doc=notify';m.events.hashchange();assert.equal(m.els['additional-forum-links'].children.length,0);});

test('EHS source excerpt absence is explicit and version warning is not hardcoded',()=>{const m=mounted('#doc=ehs-lifecycle');assert.match(m.els['original-body'].children[0].textContent,/No original excerpt/);const h=fs.readFileSync(__dirname+'/document-reader/index.html','utf8');assert.match(h,/displayed version identifies/);assert.doesNotMatch(h,/13\.0 identifies the documentation branch/);});

test('product breadcrumb follows selected page and restores on navigation',()=>{const m=mounted('#doc=ehs-lifecycle');assert.equal(m.els.breadcrumb.textContent,'Enterprise Home Screen / 2.8 / Settings');m.win.location.hash='#doc=notify';m.events.hashchange();assert.equal(m.els.breadcrumb.textContent,'DataWedge / 13.0 / API');});

test('default shows full archived Notify without importing and preserves section anchors',()=>{const m=mounted('#doc=notify-latest');assert.equal(m.doc.title,'Notify · Complete archived page · Revised documentation');assert.equal(m.els['excerpt-article'].hidden,true);assert.equal(m.els['complete-article'].hidden,false);assert.match(m.els['document-scope'].textContent,/Complete archived/);const child=m.els['complete-article'].children[0];m.win.location.hash='#examplecode';m.events.hashchange();assert.equal(m.els['complete-article'].children[0],child);m.win.location.hash='#doc=notify';m.events.hashchange();assert.equal(m.els['complete-article'].hidden,true);assert.equal(m.els['excerpt-article'].hidden,false);});

test('full templates are parsed before synchronous page mount',()=>{const h=fs.readFileSync(__dirname+'/document-reader/index.html','utf8');assert(h.lastIndexOf('</template>')<h.indexOf('<script src="/document-reader/page.js"'));assert(h.lastIndexOf('</template>')<h.indexOf('<script src="/document-reader/fixture.js"'));});

test('complete Import section hashes preserve page identity and validate destinations',()=>{const p=pages.find(p=>p.id==='import-latest');assert.equal(selectedPage('#doc=import-latest&section=resultbundle',pages),p);assert.equal(selectedSection('#doc=import-latest&section=resultbundle',p),'resultbundle');assert.equal(selectedSection('#doc=import-latest&section=directory',p),null);assert.equal(selectedSection('#doc=notify-latest&section=resultbundle',p),null);const m=mounted('#doc=import-latest&section=resultbundle');assert.match(m.doc.title,/Import Config.*Complete/);assert(m.els.resultbundle.scrolled);const article=m.els['complete-article'].children[1];m.win.location.hash='#doc=import-latest&section=mainbundle';m.events.hashchange();assert.equal(m.els['complete-article'].children[1],article);assert(m.els.mainbundle.scrolled);m.win.location.hash='#doc=notify-latest';m.events.hashchange();assert.match(m.doc.title,/Notify.*Complete/);});

test('complete archive evidence explicitly identifies the earlier 13.0 proposal',()=>{for(const id of ['notify-latest','import-latest']){const m=mounted('#doc='+id);assert.match(m.els['evidence-link'].textContent,id==='import-latest'?/earlier 13.0 analysis.*15.0 disposition/:/earlier 13.0 analysis.*15.0 references/);}});

test('numbered edit markers open and focus the matching inline comment',()=>{const m=mounted('#doc=notify-latest&section=comment-n3');assert(m.els['comment-n3'].open);assert(m.els['comment-n3'].focused);assert(m.els['comment-n3'].scrolled);assert.equal(m.els['edit-legend'].hidden,false);m.win.location.hash='#doc=import-latest&section=comment-i1';m.events.hashchange();assert(m.els['comment-i1'].open);assert(m.els['comment-i1'].focused);m.win.location.hash='#doc=notify';m.events.hashchange();assert.equal(m.els['edit-legend'].hidden,true);});
test('redline templates distinguish Notify deletion from Import note-only changes',()=>{const h=fs.readFileSync(__dirname+'/document-reader/index.html','utf8'),n=h.match(/<template id="notify-latest-revised">(.*?)<\/template>/s)[1],i=h.match(/<template id="import-latest-revised">(.*?)<\/template>/s)[1];assert.equal((n.match(/<del class="deleted-copy"/g)||[]).length,1);assert.equal((i.match(/<del class="deleted-copy"/g)||[]).length,0);assert.equal((n.match(/<ins class="inserted-copy"/g)||[]).length,4);assert.equal((i.match(/<ins class="inserted-copy"/g)||[]).length,2);assert.match(i,/<strong>Added note[.]<\/strong>/);assert.doesNotMatch(i,/data-edit="I3"/);for(const label of ['n1','n2','n3','n4','i1','i2','i3'])assert(h.includes('id="comment-'+label+'"'));assert(n.includes('revised example; receiver registration is still required'));});

test('comment markers also reopen on click when the fragment does not change',()=>{const s=fs.readFileSync(__dirname+'/document-reader/page.js','utf8');assert.match(s,/section\.startsWith\('comment-'\)\)a\.addEventListener\('click'/);});

test('root and return show the table without a directory; old doc hashes still work',()=>{const m=mounted();assert.equal(m.doc.title,'Documentation improvement cases');assert.equal(m.els['case-table'].hidden,false);assert.equal(m.els['reader-workspace'].hidden,true);m.win.location.hash='#doc=notify-latest';m.events.hashchange();assert.equal(m.els['case-table'].hidden,true);m.win.location.hash='#cases';m.events.hashchange();assert.equal(m.els['case-table'].hidden,false);assert.equal(m.els['reader-workspace'].hidden,true);});

test('OEMinfo retains its own scope and insertion annotation without inherited DataWedge labels',()=>{const m=mounted('#doc=oeminfo-complete&section=comment-o1');assert.match(m.els.breadcrumb.textContent,/OEMinfo.*9.0.1.894/);assert.match(m.els['document-scope'].textContent,/marked insertion.*O1/);assert.match(m.els['evidence-link'].textContent,/OEMinfo/);assert.doesNotMatch(m.els['evidence-link'].textContent,/13.0/);assert(m.els['comment-o1'].open);assert(m.els['comment-o1'].focused);});

test("Import I3 opens with explicit version disposition",()=>{const m=mounted("#doc=import-latest&section=comment-i3");assert(m.els["comment-i3"].open);assert.match(m.els["document-scope"].textContent,/preserves the original example and receiver/);assert.match(m.els["evidence-link"].textContent,/15.0 disposition/);});

test("Notify N4 opens and preserves reader identity",()=>{const m=mounted("#doc=notify-latest&section=comment-n4");assert(m.els["comment-n4"].open);assert(m.els["comment-n4"].focused);assert.match(m.els["document-scope"].textContent,/two added sample lines/);assert.match(m.els["evidence-link"].textContent,/15.0 references/);m.win.location.hash="#cases";m.events.hashchange();assert.equal(m.els["case-table"].hidden,false);});

test('OEMinfo views are selectable in place and do not leak to other routes',()=>{
 const app=mounted('#doc=oeminfo-tc-review&section=caller-signature-not-device-serial');
 const x=app.els, pane=x['complete-article'];
 const id=()=>x['document-title'].textContent;
 assert.match(id(),/OEMinfo/);
 assert.equal(x['oem-view-controls'].hidden,false);
 assert.equal(pane['data-oem-view'],'marked');
 x['oem-view-clean'].listeners.click();
 assert.equal(pane['data-oem-view'],'clean');
 assert.equal(x['oem-view-clean']['aria-pressed'],'true');
 assert.equal(x['edit-legend'].hidden,true);
 x['oem-view-original'].listeners.click();
 assert.equal(pane['data-oem-view'],'original');
 assert.equal(pane.children.at(-1).id,'oem-original-active');
 x['oem-view-marked'].listeners.click();
 assert.equal(pane['data-oem-view'],'marked');
 assert.equal(x['edit-legend'].hidden,false);
 app.win.location.hash='#doc=notify';
 app.events.hashchange();
 assert.equal(x['oem-view-controls'].hidden,true);
 assert.equal(pane['data-oem-view'],undefined);
});

test('table and reader transitions focus the destination landmark, without stealing initial focus',()=>{
 const m=mounted(); const {els,win,events}=m;
 assert.equal(els['case-table'].focused,undefined);
 for (const [id,home] of [['notify-latest','#cases'],['import-latest','']]){
  if(els.document)els.document.focused=false;els['case-table'].focused=false;
  win.location.hash='#doc='+id;events.hashchange();
  assert.equal(els.document.focused,true);
  assert.equal(els['case-table'].hidden,true);
  win.location.hash=home;events.hashchange();
  assert.equal(els['case-table'].focused,true);
  assert.equal(els['case-table'].hidden,false);
 }
});
test('the table to inline-comment route still opens and focuses its comment summary',()=>{
 const {els,win,events}=mounted();
 win.location.hash='#doc=import-latest&section=comment-i3';events.hashchange();
 assert.equal(els['comment-i3'].open,true);
 assert.equal(els['comment-i3'].focused,true);
 assert.equal(els['comment-i3'].scrolled,true);
});

test('direct report anchor opens any enclosing collapsed sections before scrolling',()=>{const {revealReportAnchor}=require('./document-reader/page.js');const outer={open:false,parentElement:null},inner={open:false,parentElement:{closest:()=>outer}};const target={closest:()=>inner};revealReportAnchor(target);assert.equal(inner.open,true);assert.equal(outer.open,true);assert.doesNotThrow(()=>revealReportAnchor({}));});

test('direct patterns and scope links target their disclosure rather than its collapsed parent',()=>{const {revealReportAnchor}=require('./document-reader/page.js');const html=fs.readFileSync(__dirname+'/document-reader/index.html','utf8');for(const id of ['patterns','scope']){assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);assert.match(html,new RegExp('<details id="'+id+'" class="research-detail">'));const d={open:false,parentElement:null,closest:()=>d};revealReportAnchor(d);assert.equal(d.open,true);}});
