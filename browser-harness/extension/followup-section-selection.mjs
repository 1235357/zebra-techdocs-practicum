// The follow-up query is the unresolved claim, not a broad rerun of the case.
const norm=s=>String(s||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
const stop=new Set(['provided','excerpts','establish','whether','documented','documentation','specific','version','does','not','this','that','their','effect','available','details','directly','device','zebra','official','before','after','when','with','from','required','requirements','configuration']);
const terms=s=>[...new Set(norm(s).match(/[a-z][a-z0-9]{3,}/g)||[])].filter(x=>!stop.has(x));
const count=(s,ts)=>ts.reduce((n,t)=>n+Number(s.includes(t)),0);
const families=[
 {re:/\b(?:jar|maven|artifact|repository|gradle|legacy)\b/i,terms:['jcenter','repository','maven','artifact','compileonly','dependency','gradle','sdk binaries']},
 {re:/\b(?:chrome|devtools|inspection|webview)\b/i,terms:['google remote debugging','chrome devtools','chrome web inspector','chrome','webview','remote debugging','debug buttons']},
 {re:/\b(?:hardware|trigger|button)\b/i,terms:['hardware trigger','hardware button','trigger','read button','simulscan','imager']},
 {re:/\b(?:autocapture|capture|prompt|confirmation)\b/i,terms:['autocapture','auto capture','userconfirmationonscan','user confirmation','prompt','form','read button']}
];
export function selectFollowupSections(doc,task,limit=3){
 const q=norm(task.claim),focused=terms(q),context=terms(task.question);
 const selected=families.filter(f=>f.re.test(task.claim));const expansions=[...new Set(selected.flatMap(f=>f.terms))];
 let heading='Document introduction',anchor=null;const rows=[];
 for(let i=0;i<doc.blocks.length;i++){const b=doc.blocks[i];if(/^H[1-4]$/.test(b.tag)){heading=b.text;anchor=b.anchor||null;continue}const text=b.text.replace(/\s+/g,' ').trim();if(!text)continue;const h=norm(heading),t=norm(text);const score=8*count(h,focused)+5*count(t,focused)+4*count(h,expansions)+3*count(t,expansions)+0.25*count(t,context);if(score>0)rows.push({heading,anchor,text,blockIndex:i,score})}
 const best=rows.sort((a,b)=>b.score-a.score||a.blockIndex-b.blockIndex);
 return best.slice(0,limit).map(x=>{const loc=[...focused,...expansions].map(t=>norm(x.text).indexOf(t)).filter(n=>n>=0).sort((a,b)=>a-b)[0]||0;const start=Math.max(0,Math.min(loc-200,x.text.length-850));return {heading:x.heading,anchor:x.anchor,excerpt:x.text.slice(start,start+850),locator:{blockIndex:x.blockIndex,start,end:Math.min(start+850,x.text.length)},score:x.score}});
}
export function classifyOperationScope(task,doc){
 const sl=doc.url.toLowerCase(),target=norm(task.question+' '+task.claim);
 const operations=['simulscan','barcode','scanandpair','rfid'];
 const compact=target.replace(/[^a-z0-9]/g,'');const explicit=operations.find(op=>compact.includes(op));
 const docOp=operations.find(op=>sl.includes('/api/'+op+'/')||sl.includes('/samples/'+op+'/'));
 if(explicit&&docOp&&explicit!==docOp)return 'RELATED_DIFFERENT_OPERATION_DIAGNOSTIC_ONLY';
 return 'TOPICAL_APPLICABILITY_REVIEW_REQUIRED';
}
