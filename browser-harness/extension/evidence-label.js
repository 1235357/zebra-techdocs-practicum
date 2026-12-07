// A UI-only cue, not a unique key or proof of source authenticity.
// Keep the immutable full snapshot ID visible because two excerpts can share
// the same initial words or digest prefix.
function preview(value,limit){
  const points=Array.from(String(value??'').replace(/\s+/gu,' ').trim());
  return points.length>limit?points.slice(0,limit).join('')+'…':points.join('');
}
export function evidenceLabel(snapshot){
  const section=snapshot.sectionLocator?.status==='DOM_SECTION_BOUND'?preview(snapshot.sectionLocator.headingText,60):'';
  return [preview(snapshot.sourceTitle,80),section?'Section: '+section:'Page-level excerpt',
    '“'+preview(snapshot.excerpt,100)+'”','ID: '+snapshot.id].join(' · ');
}
