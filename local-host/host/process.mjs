/** Linux-only trusted process-group primitive. No shell or inherited environment. */
import {spawn} from 'node:child_process';
import {isAbsolute} from 'node:path';
const failure = code => Object.assign(new Error(code), {code});

export function runProcess({executable, args, cwd, stdin, signal,
  maxOutputBytes = 2 * 1024 * 1024, timeoutMs = 120000}) {
  if (process.platform !== 'linux') return Promise.reject(failure('LINUX_REQUIRED'));
  if (!isAbsolute(executable) || !isAbsolute(cwd) || !Array.isArray(args) ||
      args.some(x => typeof x !== 'string') || typeof stdin !== 'string' ||
      Buffer.byteLength(stdin) > 5 * 1024 * 1024 ||
      !Number.isInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > 2 * 1024 * 1024 ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000)
    return Promise.reject(failure('PROCESS_CONFIG'));
  if (signal?.aborted) return Promise.reject(failure('PROCESS_CANCELLED'));
  return new Promise((resolve, reject) => {
    let child, timer, killTimer, settled = false, reason, size = 0, errSize = 0;
    const chunks = [];
    const cleanup = () => {clearTimeout(timer); clearTimeout(killTimer); signal?.removeEventListener('abort', onAbort);};
    const finish = (error, text) => {if (settled) return; settled = true; cleanup(); error ? reject(error) : resolve(text);};
    // detached:true creates this child as leader of a new Linux session/group.
    // Never accept a PID from the request or signal our parent's group.
    const killGroup = signalName => {
      if (!Number.isInteger(child?.pid) || child.pid <= 0) return;
      try {process.kill(-child.pid, signalName);}
      catch (error) {if (error.code !== 'ESRCH') reason = failure('PROCESS_TERMINATION_UNCONFIRMED');}
    };
    const stop = code => {
      if (reason || settled) return;
      reason = failure(code); chunks.length = 0;
      killGroup('SIGTERM');
      killTimer = setTimeout(() => killGroup('SIGKILL'), 100);
    };
    const onAbort = () => stop('PROCESS_CANCELLED');
    try {
      child = spawn(executable, args, {cwd, env: {}, shell: false, detached: true, stdio: ['pipe', 'pipe', 'pipe']});
    } catch {finish(failure('PROCESS_START')); return;}
    signal?.addEventListener('abort', onAbort, {once: true});
    if (signal?.aborted) onAbort();
    timer = setTimeout(() => stop('PROCESS_TIMEOUT'), timeoutMs);
    child.on('error', () => finish(failure('PROCESS_START')));
    child.stdin.on('error', () => stop('PROCESS_INPUT'));
    child.stdout.on('data', chunk => {
      if (reason) return;
      size += chunk.length;
      if (size > maxOutputBytes) {stop('PROCESS_OUTPUT_SIZE'); return;}
      chunks.push(chunk);
    });
    child.stderr.on('data', chunk => {
      errSize += chunk.length;
      if (errSize > 64 * 1024) stop('PROCESS_STDERR_SIZE');
      // Count but never retain or expose potentially sensitive process stderr.
    });
    child.on('close', code => {
      // Reap leftover owned-group work even if the leader completed normally.
      // This is not a guarantee against deliberately escaped sessions.
      killGroup('SIGKILL');
      if (reason) {finish(reason); return;}
      if (code !== 0) {finish(failure('PROCESS_FAILED')); return;}
      try {finish(null, new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks)));}
      catch {finish(failure('PROCESS_UTF8'));}
    });
    child.stdin.end(stdin);
  });
}
