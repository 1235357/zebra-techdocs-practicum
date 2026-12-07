export function reviewDispositionDraft(kind,current){
 if(typeof current!=='string'||current.trim())throw new Error('Existing recommendation is not empty. Edit it directly to avoid overwriting your work.');
 if(kind==='NO_CHANGE')return {category:'Information sufficient',action:'No documentation change recommended in this draft. Rationale: [replace with evidence that resolves the question].'};
 if(kind==='EVIDENCE_GAP')return {category:'Insufficient evidence',action:'Defer a documentation change pending clarification. Needed evidence: [replace with the exact missing details].'};
 throw new Error('Unknown draft choice.');
}
export function unfinishedDisposition(action){
 return typeof action==='string'&&(action.includes('[replace with evidence that resolves the question]')||action.includes('[replace with the exact missing details]'));
}
