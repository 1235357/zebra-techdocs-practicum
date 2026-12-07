import {officialLocator} from './official-document-intake.mjs';
import {selectFollowupSections,classifyOperationScope} from './followup-section-selection.mjs';
const isDigest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const productOf=url=>{try{return officialLocator(new URL(url).origin+new URL(url).pathname).product}catch{return null}};
const reportedEdition=label=>String(label).match(/\b\d+(?:\.\d+){1,3}\b/)?.[0]||null;
export function routeFollowupSources(task,docReceipts){
 const expected=reportedEdition(task.edition),products=new Set(task.sourceUrls.map(productOf).filter(Boolean));
 if(!expected||products.size!==1)return {status:'CLARIFY_PRODUCT_OR_VERSION',sameEdition:[],familyOnly:[],differentEdition:[],approved:false};
 const [product]=products;
 const sameEdition=[],familyOnly=[],differentEdition=[],differentOperation=[];
 for(const d of docReceipts){
  if(!isDigest(d.digest)||d.product!==product)continue;
  const loc=officialLocator(d.url);if(loc.product!==d.product||loc.edition!==d.edition)continue;
  const scope=classifyOperationScope(task,d);const row={url:d.url,digest:d.digest,edition:d.edition,topicScope:scope,sections:selectFollowupSections(d,task,3),approved:false};
  if(scope==='RELATED_DIFFERENT_OPERATION_DIAGNOSTIC_ONLY'){differentOperation.push(row);continue;}
  if(d.edition===expected)sameEdition.push(row);
  else if(expected.startsWith(d.edition+'.'))familyOnly.push(row);
  else differentEdition.push(row);
 }
 return {status:sameEdition.length?'SAME_EDITION_CANDIDATES_REQUIRE_REVIEW':'NO_EXACT_EDITION_CANDIDATES',sameEdition,familyOnly,differentEdition,differentOperation,approved:false};
}
