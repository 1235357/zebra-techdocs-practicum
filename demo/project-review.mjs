import {keys,string,timestamp,validateRelease} from './core.mjs';
export const HYPOTHESIS_VERSION='1.0';
export const HYPOTHESES=Object.freeze({TASK_CONTEXT_CLARIFICATION:'Clarify the task and context',EVIDENCE_VERSION_FIT:'Check evidence and version fit',ANSWER_USEFULNESS:'Evaluate answer usefulness',UNCERTAINTY_ESCALATION:'Expose uncertainty and escalation',VISUAL_ASSISTANCE:'Visual and diagram assistance',SINGLE_ENTRY_NAVIGATION:'Single-entry navigation'});
export const PROJECT_QUESTIONS=Object.freeze({SCOPE_RELEVANCE:'Is this research direction relevant?',CASE_COVERAGE:'Do these public cases represent a priority?',PRIORITY_USER_TASK:'Who and what task should we prioritize?',MISSING_SCENARIO:'What scenario is missing?',SUCCESS_CRITERION:'What would a useful next step enable?',EVIDENCE_NEEDED:'What evidence would resolve your decision?'});
export const CHOICES=Object.freeze({SCOPE_RELEVANCE:['RELEVANT','NOT_RELEVANT','MISSING_SCENARIO','UNSURE'],CASE_COVERAGE:['SOME_REPRESENTATIVE','NONE_REPRESENTATIVE','UNSURE'],hypotheses:['TEST_FIRST','TEST_LATER','CHANGE','NOT_NEEDED','UNSURE']});
const clone=x=>JSON.parse(JSON.stringify(x));
const fail=message=>{throw new Error(message);};
function identity(group,id){if(typeof group!=='string'||typeof id!=='string'||!['project','hypotheses'].includes(group)||!Object.hasOwn(group==='project'?PROJECT_QUESTIONS:HYPOTHESES,id))fail('Unknown project review item.');}
export function validateProjectExport(x,version){
 keys(x,['schemaVersion','scope','demoVersion','hypothesisCatalogVersion','exportedAt','project','hypotheses']);
 if(x.schemaVersion!=='1.0'||x.scope!=='PROJECT_RESEARCH_FEEDBACK'||x.demoVersion!==version||x.hypothesisCatalogVersion!==HYPOTHESIS_VERSION)fail('Invalid project review identity.');
 validateRelease({schemaVersion:'1.0',demoVersion:x.demoVersion,asOf:x.exportedAt,sourceRevision:null,releaseStage:'REVIEW_PREVIEW'});
 for(const group of ['project','hypotheses']){
  if(!Array.isArray(x[group])||x[group].length>6)fail('Invalid project review entries.');
  const seen=new Set();for(const row of x[group]){
   keys(row,['question_id','answer','comment','eventAt']);identity(group,row.question_id);
   if(seen.has(row.question_id))fail('Duplicate project review item.');seen.add(row.question_id);
   const choices=group==='hypotheses'?CHOICES.hypotheses:CHOICES[row.question_id];
   if(choices?!choices.includes(row.answer):row.answer!=='NOT_APPLICABLE')fail('Choose an answer explicitly for '+row.question_id+'.');
   string(row.comment,0,2000);timestamp(row.eventAt);if(row.eventAt>x.exportedAt)fail('Export time precedes an edit. Check your device clock.');
   if(!choices&&!row.comment.trim())fail('Enter a nonblank note for '+row.question_id+'.');
  }
 }
 if(!x.project.length&&!x.hypotheses.length)fail('Edit at least one project review item.');return x;
}
export class ProjectDraftStore {
 constructor(version){this.version=version;this.rows={project:[],hypotheses:[]};this.snapshot=null;}
 invalidate(){this.snapshot=null;}
 entries(group){if(!Object.hasOwn(this.rows,group))fail('Unknown review group.');return clone(this.rows[group]);}
 edit(group,id,patch,at=new Date().toISOString()){
  this.invalidate();identity(group,id);keys(patch,['answer','comment']);timestamp(at);
  // Preserve incomplete/invalid field values so preview cannot silently export an older valid answer.
  const row={question_id:id,...clone(patch),eventAt:at},i=this.rows[group].findIndex(r=>r.question_id===id);
  if(i<0)this.rows[group].push(row);else this.rows[group][i]=row;
 }
 remove(group,id){this.invalidate();identity(group,id);this.rows[group]=this.rows[group].filter(r=>r.question_id!==id);}
 clear(){this.rows={project:[],hypotheses:[]};this.invalidate();}
 payload(at){return validateProjectExport({schemaVersion:'1.0',scope:'PROJECT_RESEARCH_FEEDBACK',demoVersion:this.version,hypothesisCatalogVersion:HYPOTHESIS_VERSION,exportedAt:at,...clone(this.rows)},this.version);}
 preview(at=new Date().toISOString()){this.invalidate();const x=this.payload(at);this.snapshot=clone(x);return clone(x);}
 download(at=new Date().toISOString()){
  if(!this.snapshot)fail('Preview the current project review before downloading.');const x=this.payload(at);
  for(const k of ['schemaVersion','scope','demoVersion','hypothesisCatalogVersion','project','hypotheses'])if(JSON.stringify(x[k])!==JSON.stringify(this.snapshot[k]))fail('Project preview is stale. Preview again.');
  this.snapshot=clone(x);return JSON.stringify(x,null,2)+'\n';
 }
}
