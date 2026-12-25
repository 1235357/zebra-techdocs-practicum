// Local-only accounting. JSON bytes are payload size, not browser disk usage.
export const SOURCE_RECEIPT_LIMIT=60;
export function sourceCapacity(rows,limit=SOURCE_RECEIPT_LIMIT){
 if(!Array.isArray(rows)||!Number.isSafeInteger(limit)||limit<1||rows.length>limit)throw Error('Invalid local receipt capacity');
 const bytes=new TextEncoder().encode(JSON.stringify(rows)).byteLength;
 return {count:rows.length,limit,remaining:limit-rows.length,serializedBytes:bytes,atLimit:rows.length===limit};
}
export function capacityText(rows){
 const s=sourceCapacity(rows);
 return `${s.count}/${s.limit} receipts · ${s.remaining} available slots · ${s.serializedBytes.toLocaleString('en-US')} serialized JSON bytes (not disk usage).`+(s.atLimit?' Workspace receipt limit reached; no additional receipts can be saved in this workspace. Export remains available; no data is deleted or recycled automatically.':'');
}

// StorageManager is origin-wide and approximate; chrome.storage.local has
// its own serialization-based quota. Never call persist() or request privileges.
export async function readBrowserCapacity(storageManager,local){
 let origin=null,checkpoint=null;
 try {
  if(typeof storageManager?.estimate==='function'){
   const {usage,quota}=await storageManager.estimate();
   if(Number.isFinite(usage)&&usage>=0&&Number.isFinite(quota)&&quota>0)origin={usageBytes:usage,quotaBytes:quota};
  }
 }catch{}
 try {
  if(typeof local?.getBytesInUse==='function'){
   const usage=await local.getBytesInUse(null),quota=local.QUOTA_BYTES;
   if(Number.isFinite(usage)&&usage>=0&&Number.isFinite(quota)&&quota>0)checkpoint={usageBytes:usage,quotaBytes:quota};
  }
 }catch{}
 return {origin,checkpoint};
}
export function formatHumanBytes(bytes) {
 const n=Number(bytes);
 if(!Number.isFinite(n)||n<0)return 'not available';
 if(n<1024)return `${Math.round(n)} B`;
 if(n<1024*1024)return `${(n/1024).toFixed(1)} KB`;
 if(n<1024*1024*1024)return `${(n/(1024*1024)).toFixed(1)} MB`;
 return `${(n/(1024*1024*1024)).toFixed(1)} GB`;
}
export function browserCapacityText({origin,checkpoint}){
 const show=x=>{
  if(!x||!Number.isFinite(x.usageBytes)||!Number.isFinite(x.quotaBytes)||x.quotaBytes<=0)return 'not available';
  const pct=(x.usageBytes/x.quotaBytes)*100;
  const pctLabel=pct>0&&pct<1?'<1%':`${Math.round(pct)}%`;
  return `${formatHumanBytes(x.usageBytes)} of ${formatHumanBytes(x.quotaBytes)} (${pctLabel})`;
 };
 return [
  'Browser storage used: '+show(origin),
  'Settings storage used: '+show(checkpoint),
 ].join('\n');
}
