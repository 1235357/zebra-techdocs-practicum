import {renderText} from './core.mjs';
import {HYPOTHESES,PROJECT_QUESTIONS,CHOICES,ProjectDraftStore} from './project-review.mjs';
export function setupProjectReview(version){
 const $=id=>document.getElementById(id),store=new ProjectDraftStore(version);
 const node=(tag,text)=>{const n=document.createElement(tag);renderText(n,text);return n;};
 const invalidate=()=>{store.invalidate();$('project-download').disabled=true;renderText($('project-preview'),'Preview current project notes before downloading.');};
 function fields(){
  $('project-fields').replaceChildren();
  for(const [group,questions] of [['project',PROJECT_QUESTIONS],['hypotheses',HYPOTHESES]]){
   $('project-fields').append(node('h4',group==='project'?'Project direction and missing tasks':'Hypotheses · proposed, not confirmed requirements'));
   for(const [id,title] of Object.entries(questions)){
    const field=document.createElement('fieldset');field.append(node('legend',title));const choices=group==='hypotheses'?CHOICES.hypotheses:CHOICES[id];let select=null;
    if(choices){select=document.createElement('select');select.setAttribute('aria-label',title);for(const value of ['',...choices]){const o=node('option',value?value.toLowerCase().replaceAll('_',' '):'Choose explicitly…');o.value=value;select.append(o);}field.append(select);}
    const label=node('label',choices?'Optional reason or correction (2,000 Unicode characters maximum)':'Note (2,000 Unicode characters maximum)');label.htmlFor='project-note-'+id;const comment=document.createElement('textarea');comment.id=label.htmlFor;comment.rows=2;field.append(label,comment);
    const edit=()=>{invalidate();try{store.edit(group,id,{answer:choices?(select.value||null):'NOT_APPLICABLE',comment:comment.value});renderText($('project-status'),'Edited locally · NOT_SENT · unverified review opinion');}catch(e){renderText($('project-status'),e.message);}};
    const remove=node('button','Leave this item unanswered');remove.type='button';remove.className='secondary';remove.addEventListener('click',()=>{store.remove(group,id);if(select)select.value='';comment.value='';invalidate();renderText($('project-status'),'Item removed from draft · NOT_SENT');});field.append(remove);
    select?.addEventListener('change',edit);comment.addEventListener('input',edit);$('project-fields').append(field);
   }
  }
 }
 $('project-form').addEventListener('submit',e=>{e.preventDefault();try{const x=store.preview();renderText($('project-preview'),JSON.stringify(x,null,2)+'\n');$('project-download').disabled=false;renderText($('project-status'),'Preview ready · NOT_SENT. Browser timestamps and anonymous opinions are not verified approval.');}catch(e){invalidate();renderText($('project-status'),e.message);}});
 $('project-download').addEventListener('click',()=>{try{const bytes=store.download();renderText($('project-preview'),bytes);const url=URL.createObjectURL(new Blob([bytes],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`zebra-project-review-${version}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);renderText($('project-status'),'Download requested · NOT_SENT. Check your browser downloads.');}catch(e){invalidate();renderText($('project-status'),e.message);}});
 $('project-form').addEventListener('reset',e=>{e.preventDefault();store.clear();invalidate();fields();renderText($('project-status'),'Project notes cleared; case drafts unchanged · NOT_SENT');});fields();
}
