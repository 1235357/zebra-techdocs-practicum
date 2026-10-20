export const CONTEXT = ['deviceModel','androidVersion','installedDataWedgeVersion','reportedApiVersion','developmentEnvironment'];
export const IDS = ['DW-SO-69180232','DW-SO-67463829','DW-SO-63054714','DW-SO-76280041','DW-SO-58771736'];
export const QUESTIONS = ['TASK_FIT','CONTEXT_GAP','EVIDENCE_NEED','NEXT_PRIORITY'];
const fail = message => { throw new Error(message); };
export function keys(value, expected) { if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join('|') !== [...expected].sort().join('|')) fail('Unexpected or missing fields.'); }
export function string(value, min, max) { if (typeof value !== 'string' || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value) || Array.from(value).length < min || Array.from(value).length > max) fail(`Text must contain ${min}–${max} valid Unicode characters.`); }
export function timestamp(value) { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) fail('Invalid UTC timestamp.'); }
function array(value, allowed) { if (!Array.isArray(value) || new Set(value).size !== value.length || value.some(v => !allowed.includes(v))) fail('Invalid or duplicate choices.'); }
export function validateRelease(r) { keys(r,['schemaVersion','demoVersion','asOf','sourceRevision','releaseStage']); if(r.schemaVersion !== '1.0' || r.releaseStage !== 'REVIEW_PREVIEW' || typeof r.demoVersion !== 'string' || r.demoVersion.length>40 || !/^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-z0-9.-]+)?$/.test(r.demoVersion) || (r.sourceRevision !== null && (typeof r.sourceRevision !== 'string' || !/^[a-f0-9]{40}$/.test(r.sourceRevision)))) fail('Invalid release metadata.'); timestamp(r.asOf); return r; }
export function sourceURL(raw,id) { if(typeof raw !== 'string' || typeof id !== 'string') return null; try { const u=new URL(raw); const n=id.replace('DW-SO-',''); if(u.protocol!=='https:' || u.hostname!=='stackoverflow.com' || u.username || u.password || u.port || u.search || u.hash || !new RegExp(`^/questions/${n}(?:/[a-z0-9-]+)?/?$`).test(u.pathname)) return null; return u.href; } catch {return null;} }
export function validateCatalog(cards,state) {
 if(!Array.isArray(cards) || cards.length!==5 || new Set(cards.map(c=>c.id)).size!==5) fail('Exactly five unique cases required.');
 for(const c of cards) { keys(c,['id','sourceURL','sourceKind','partition','role','taskSummary','reportedContext','expected','actual','collectionOmissions','missingContext','attribution','provenance']);
 if(!IDS.includes(c.id)||!sourceURL(c.sourceURL,c.id)||c.sourceKind!=='PUBLIC_STACK_OVERFLOW'||c.partition!=='development'||c.role!=='UNKNOWN') fail('Invalid case identity or scope.');
 string(c.taskSummary,1,600); keys(c.reportedContext,CONTEXT); for(const v of Object.values(c.reportedContext)) if(v!==null) string(v,1,200); for(const v of [c.expected,c.actual]) if(v!==null) string(v,1,600);
 array(c.collectionOmissions,['full_inline_code','linked_code','screenshot','revision_history']); array(c.missingContext,CONTEXT); if(JSON.stringify(c.missingContext)!==JSON.stringify(CONTEXT.filter(k=>c.reportedContext[k]===null))) fail('Missing context must match null fields in order.');
 if(['DW-SO-58771736','DW-SO-76280041'].includes(c.id)&&c.reportedContext.installedDataWedgeVersion!==null) fail('Installed version not established.'); if(c.id==='DW-SO-58771736'&&c.reportedContext.reportedApiVersion!=='6.8.50') fail('Reported API version must remain distinct.');
 if(c.attribution!=='Task-level paraphrase of a public Stack Overflow question; follow the source link for the original.') fail('Invalid attribution.');
 keys(c.provenance,['sourceCaseSetVersion','sourceObservedAt','summaryType','populationAcceptance']); if(c.provenance.sourceCaseSetVersion!=='dw-public-dev-2026-10-18-v1'||c.provenance.summaryType!=='TASK_LEVEL_PARAPHRASE'||c.provenance.populationAcceptance!=='PENDING') fail('Invalid provenance.'); if(c.provenance.sourceObservedAt!==null) timestamp(c.provenance.sourceObservedAt);
 }
 keys(state,['asOf','scope','conditions','metrics']); timestamp(state.asOf); if(state.scope!=='PUBLIC_DEVELOPMENT_PREVIEW') fail('Invalid experiment scope.'); keys(state.conditions,['A_question_only','B_given_evidence','C_retrieval']); for(const x of Object.values(state.conditions)){keys(x,['status']);if(x.status!=='NOT_RUN')fail('Unverified run status.');} keys(state.metrics,['effectSize','accuracy','latencyMs','cost','scores']); if(Object.values(state.metrics).some(v=>v!==null)) fail('Measurements must remain null.'); return true;
}
export function validateExport(x, version) {
 keys(x,['schemaVersion','demoVersion','caseID','exportedAt','feedback']); if(x.schemaVersion!=='1.0'||x.demoVersion!==version||!IDS.includes(x.caseID))fail('Invalid feedback identity.');timestamp(x.exportedAt);
 if(!Array.isArray(x.feedback)||!x.feedback.length||x.feedback.length>4)fail('Edit at least one feedback item.');const seen=new Set();
 for(const f of x.feedback){keys(f,['scope','question_id','answer','contextFields','comment','eventAt']);if(f.scope!=='CASE_RESEARCH_FEEDBACK'||!QUESTIONS.includes(f.question_id)||seen.has(f.question_id))fail('Invalid or repeated feedback question.');seen.add(f.question_id);
 if(f.question_id==='TASK_FIT'?!['FITS','DOES_NOT_FIT','UNSURE'].includes(f.answer):f.answer!=='NOT_APPLICABLE')fail('Choose a task-fit answer explicitly.');array(f.contextFields,CONTEXT);if(f.question_id!=='CONTEXT_GAP'&&f.contextFields.length)fail('Context choices belong only to context feedback.');string(f.comment,0,2000);timestamp(f.eventAt);if(f.eventAt>x.exportedAt)fail('Export time precedes an edit. Check your device clock.');}return x;
}
const clone=x=>JSON.parse(JSON.stringify(x));
export class DraftStore {
 constructor(version,caseID=IDS[0]){this.version=version;this.caseID=caseID;this.drafts=new Map();this.snapshot=null;}
 invalidate(){this.snapshot=null;}
 select(id){if(!IDS.includes(id))fail('Unknown case.');this.caseID=id;this.invalidate();}
 entries(){return clone(this.drafts.get(this.caseID)||[]);}
 edit(question,patch,at=new Date().toISOString()) {if(!QUESTIONS.includes(question))fail('Unknown question.');keys(patch,['answer','contextFields','comment']);timestamp(at);const rows=this.entries();const item={scope:'CASE_RESEARCH_FEEDBACK',question_id:question,...clone(patch),eventAt:at};const i=rows.findIndex(x=>x.question_id===question);if(i<0)rows.push(item);else rows[i]=item;this.drafts.set(this.caseID,rows);this.invalidate();}
 clear(){this.drafts.delete(this.caseID);this.invalidate();}
 payload(at){return validateExport({schemaVersion:'1.0',demoVersion:this.version,caseID:this.caseID,exportedAt:at,feedback:this.entries()},this.version);}
 preview(at=new Date().toISOString()){const x=this.payload(at);this.snapshot=clone(x);return clone(x);}
 download(at=new Date().toISOString()){if(!this.snapshot)fail('Preview the current feedback before downloading.');const x=this.payload(at);if(x.caseID!==this.snapshot.caseID||x.demoVersion!==this.snapshot.demoVersion||JSON.stringify(x.feedback)!==JSON.stringify(this.snapshot.feedback))fail('Preview is stale. Preview again.');this.snapshot=clone(x);return JSON.stringify(x,null,2)+'\n';}
}
export function renderText(node,value){node.textContent=String(value);}
