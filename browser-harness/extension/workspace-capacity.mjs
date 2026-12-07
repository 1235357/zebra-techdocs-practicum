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
export function browserCapacityText({origin,checkpoint}){
 const show=x=>x?x.usageBytes.toLocaleString('en-US')+' / '+x.quotaBytes.toLocaleString('en-US')+' bytes':'not available';
 return [
  'Browser-origin estimate (approximate; includes IndexedDB): '+show(origin),
  'Chrome local-storage accounting: '+show(checkpoint),
  'These measurements do not certify capacity for the complete corpus; application receipt limits remain separate.'
 ].join('\n');
}
