import {validatePacket,digest} from './core.js';
const MAX_FILE_BYTES=48*1024*1024;
const encoder=new TextEncoder();
export async function verifyBackup(raw, current){
  if(typeof raw!=='string'||encoder.encode(raw).length>MAX_FILE_BYTES)throw Error('Backup exceeds supported file size.');
  let parsed;
  try{parsed=JSON.parse(raw);}catch{throw Error('Choose a valid evidence backup JSON file.');}
  const {schema,snapshots,reviews,exportedAt,limitations,...extra}=parsed??{};
  if(Object.keys(extra).length||typeof exportedAt!=='string'||!Number.isFinite(Date.parse(exportedAt))||!Array.isArray(limitations)||limitations.some(x=>typeof x!=='string'))throw Error('Unsupported evidence backup format.');
  const backup=await validatePacket({schema,snapshots,reviews});
  await validatePacket(current);
  // Property order is preserved by the native export; conservatively require exact records.
  const matches=(kind)=> {
    const index=new Map(backup[kind].map(r=>[r.id,JSON.stringify(r)]));
    return current[kind].every(r=>index.get(r.id)===JSON.stringify(r));
  };
  const identical=matches('snapshots')&&matches('reviews')&&backup.snapshots.length===current.snapshots.length&&backup.reviews.length===current.reviews.length;
  return {identical,snapshotCount:backup.snapshots.length,reviewCount:backup.reviews.length,packetSha256:await digest(backup)};
}
