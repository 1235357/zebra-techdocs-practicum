/** Local bounded retention only. No credentials, model execution or network. */
import {open, lstat} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {createHash} from 'node:crypto';
const MAX=16*1024*1024;
const MAX_INPUT=256*1024;
const digest=s=>createHash('sha256').update(s).digest('hex');
function validate(record) {
  if (!record || typeof record.attempt_id!=='string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(record.attempt_id)) throw Error('ATTEMPT_ID');
  if (typeof record.envelope_text!=='string' || Buffer.byteLength(record.envelope_text)>2*1024*1024 || digest(record.envelope_text)!==record.envelope_sha256) throw Error('ENVELOPE_INTEGRITY');
  if (record.actual_provider_execution!=='NOT_VERIFIED' || record.independent_accuracy!=='NOT_RUN' || record.validation!=='NOT_RUN') throw Error('UNSUPPORTED_ATTESTATION');
  const input=JSON.stringify(record.input);
  if(typeof input!=='string'||Buffer.byteLength(input,'utf8')>MAX_INPUT)throw Error('INPUT_SIZE');
  const text=JSON.stringify(record);if(Buffer.byteLength(text)>MAX)throw Error('JOURNAL_SIZE');return text;
}
/** Directory must already exist in an authorized, trusted local workspace.
 * Reject symlink components. Directory replacement by another OS principal is
 * outside this adapter's threat model; never expose it as a multi-user service.
 * Exclusive creation rejects duplicate IDs. Failed writes may leave an invalid
 * file, retained for diagnosis; never silently overwrite/retry that attempt.
 * File sync plus immediate independent reopen verifies retention now, not
 * crash/power-loss durability. No directory sync or delivery-outcome append.
 */
export async function createFileJournal(directory) {
  const root=resolve(directory);let path=resolve('/');
  for(const part of root.split('/').filter(Boolean)){path=join(path,part);const st=await lstat(path);if(st.isSymbolicLink()||!st.isDirectory())throw Error('UNTRUSTED_DIRECTORY');}
  return Object.freeze({async persist(record){
    const text=validate(record);const file=join(root,record.attempt_id+'.json');
    const h=await open(file,'wx');
    try{await h.writeFile(text,'utf8');await h.sync();}finally{await h.close();}
    // Independent reopen before allowing the caller to deliver an answer.
    const got=await readRecord(file);if(JSON.stringify(got)!==text)throw Error('JOURNAL_READBACK');
    return {file,sha256:digest(text),bytes:Buffer.byteLength(text)};
  }});
}
export async function readRecord(file){
  const st=await lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.size>MAX)throw Error('JOURNAL_FILE');
  const h=await open(file,'r');try{const record=JSON.parse(await h.readFile('utf8'));validate(record);return record;}finally{await h.close();}
}
