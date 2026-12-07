// Chrome extension storage may canonicalize object key order; arrays remain ordered.
function normalize(value){
 if(Array.isArray(value))return value.map(normalize);
 if(value!==null&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,normalize(value[k])]));
 return value;
}
export const sameJson=(a,b)=>JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
