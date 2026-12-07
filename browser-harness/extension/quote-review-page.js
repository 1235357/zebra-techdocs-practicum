import {inspectQuoteBundle,parseUniqueJson} from './quote-review.js';
const $=id=>document.getElementById(id);
let result=null,generation=0;
function clear(){result=null;$('quote-results').hidden=true;$('quote-cards').replaceChildren();$('suggestions').replaceChildren();$('question-display').textContent='';$('export-quote').disabled=true;}
function text(tag,value,parent){const n=document.createElement(tag);n.textContent=value;parent.append(n);return n;}
$('bundle').addEventListener('change',async()=>{const current=++generation;clear();const f=$('bundle').files?.[0];if(!f||f.size>262144){$('quote-status').textContent='Choose an authorized JSON file up to 256 KiB.';return}
try{const x=await inspectQuoteBundle(parseUniqueJson(await f.text()));if(current!==generation)return;result=x;$('question-display').textContent=x.question;
 for(const q of x.quotes){const card=document.createElement('article');text('h3',q.citation_id+' — '+q.source_title,card);text('blockquote',q.quote,card);text('p',q.source_url,card);text('p','Exact span; relevance NOT REVIEWED.',card);$('quote-cards').append(card)}
 for(const q of x.rejected)text('p','Withheld unmatched quotation '+q.citation_id,$('quote-cards'));
 for(const v of [...x.untrusted_unknowns,...x.untrusted_next_checks])text('li',v,$('suggestions'));
 $('quote-results').hidden=false;$('export-quote').disabled=false;$('quote-status').textContent=x.decision+' · '+x.quotes.length+' exact spans; NOT APPROVED.';
}catch(e){if(current===generation){clear();$('quote-status').textContent='Not admitted: '+e.message}}});
$('export-quote').addEventListener('click',()=>{if(!result)return;const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)+'\n'],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='literal-evidence-REVIEW-DRAFT.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)});
