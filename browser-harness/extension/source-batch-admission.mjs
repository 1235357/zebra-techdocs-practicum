// Validate each supplied source independently. Never echo invalid raw URLs,
// since a rejected string could contain a credential or unrelated identifier.
export function partitionSourceInputs(items,normalize,{archive=false,limit=8}={}){
 if(!Array.isArray(items)||!items.length||items.length>limit)throw Error('Choose one to eight source entries');
 const accepted=[],rejected=[],seen=new Set();
 for(let i=0;i<items.length;i++){
  try{
   const entry=items[i],url=normalize(archive?entry?.url:entry);
   if(archive&&(typeof entry.html!=='string'||!entry.html.trim()||entry.html.length>1500000))throw Error('Invalid HTML entry');
   if(!archive&&seen.has(url)){rejected.push({index:i+1,reason:'DUPLICATE_URL'});continue}
   seen.add(url);accepted.push(archive?{url,html:entry.html}:{url});
  }catch{rejected.push({index:i+1,reason:'INVALID_OR_OUT_OF_SCOPE_SOURCE'});}
 }
 return {accepted,rejected,total:items.length};
}
