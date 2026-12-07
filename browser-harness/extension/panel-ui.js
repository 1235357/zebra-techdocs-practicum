// Presentation only: no network, storage, or extension authority.
const views={
  evidence:['Search & collect','Find official guidance and collect the exact passages needed for a review.'],
  review:['Review evidence','Compare what the source actually says with the reported question.'],
  answer:['Answer drafts','Review an optional model draft against selected evidence.'],
  findings:['Writer findings','Save a finding, then compare saved cases for reusable recommendations.'],
  exports:['Export','Consolidate case reviews into a portable client-compatible table.'],
  advanced:['Advanced tools','Independent evaluation, records, backups, and batch planning.'],
  all:['All tools','Choose a focused view above or keep the full workflow visible.']
};
const title=document.getElementById('workspace-view-title');
const description=document.getElementById('workspace-view-description');
const sections=[...document.querySelectorAll('[data-workspace]')];
const navigation=[...document.querySelectorAll('.workflow-nav [data-view]')];
function showView(view,focus=true){
    if(!Object.hasOwn(views,view))return;
    for(const section of sections)section.hidden=view!=='all'&&section.dataset.workspace!==view;
    for(const control of navigation){if(control.dataset.view===view)control.setAttribute('aria-current','page');else control.removeAttribute('aria-current');}
    title.textContent=views[view][0];description.textContent=views[view][1];
    if(focus){title.focus({preventScroll:true});title.scrollIntoView({block:'center',behavior:'instant'});}
}
for(const button of document.querySelectorAll('button[data-view]'))button.addEventListener('click',()=>showView(button.dataset.view));
showView('evidence',false);


// Render only the already-produced, validated local family summary.
// All output is textContent; original JSON remains available and export behavior is unchanged.
const raw=document.getElementById('family-result');
const dashboard=document.getElementById('family-dashboard');
const el=(name,content,cls)=>{const node=document.createElement(name);if(content!==undefined)node.textContent=content;if(cls)node.className=cls;return node};
function renderFamily(){
  dashboard.replaceChildren();dashboard.hidden=true;
  if(!raw.textContent.trim())return;
  let data;try{data=JSON.parse(raw.textContent)}catch{return}
  if(data.schema!=='zebra-family-summary/v1'||data.generalRecommendationApproved!==false)return;
  dashboard.hidden=false;
  dashboard.append(el('p','DRAFT • HUMAN REVIEW REQUIRED','section-kicker'));
  dashboard.append(el('h3',data.familyLabel));
  const metrics=el('div',undefined,'metric-grid');
  for(const [label,value] of [['Draft cases',data.uniqueCaseIds],['Document pages',data.distinctSourcePages],['Forum links',data.distinctForumUrls],['Revisions',data.uniqueRevisionIds]]){
    const tile=el('div',undefined,'metric-tile');tile.append(el('strong',String(value)),el('span',label));metrics.append(tile);
  }
  dashboard.append(metrics);
  const distinct=data.distinctForumUrls>=2;
  dashboard.append(el('p',distinct?'Candidate pattern: independent review is still required.':'Evidence limit: fewer than two distinct forum links.','result-alert'));
  const categories=Object.entries(data.caseCategoryCounts||{});
  if(categories.length){dashboard.append(el('h4','Reviewer classifications'));const list=el('dl',undefined,'result-counts');
    for(const [name,count] of categories){list.append(el('dt',name),el('dd',String(count)))}dashboard.append(list)}
  if(data.casesWithCategoryDisagreement)dashboard.append(el('p',String(data.casesWithCategoryDisagreement)+' case(s) have conflicting review classifications.','muted'));
  dashboard.append(el('p','Independent case count: not established. No customer outcome or general recommendation has been approved.','muted'));
  const sources=el('details');sources.append(el('summary','Source pages ('+String(data.sourcePages.length)+')'));const entries=el('ul');
  for(const page of data.sourcePages)entries.append(el('li',page));sources.append(entries);dashboard.append(sources);
}
new MutationObserver(renderFamily).observe(raw,{childList:true,characterData:true,subtree:true});
