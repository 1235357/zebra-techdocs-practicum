/** Capture actual local execution. This is not the optional EGM runtime gate. */
import {spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname, resolve, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {classifyBrowserExecution} from './reporting.mjs';
const ui = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = dirname(ui);
const stamp = new Date().toISOString();
const id = stamp.replace(/[:.]/g, '-');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
mkdirSync(resolve(ui, 'tests/logs'), {recursive: true});
function sourceFiles(path = ui) {
  return readdirSync(path, {withFileTypes: true}).flatMap(entry => {
    const file = resolve(path, entry.name); const rel = relative(ui, file).replaceAll('\\', '/');
    if (entry.isDirectory()) return ['tests/logs', 'screenshots'].includes(rel) ? [] : sourceFiles(file);
    return /\.(mjs|html|css)$/.test(rel) || rel === 'fixtures/question-only.json' ? [{path: rel, sha256: sha(readFileSync(file)), bytes: readFileSync(file).byteLength}] : [];
  }).sort((a, b) => a.path.localeCompare(b.path));
}
const report = {
  format_version: 'ui-execution-evidence/1', module_id: '05', contract_version: '1.0', started_at: stamp,
  planned_base_commit: '072c98ba01698c0bbbe7d34227e46ef51fded37e',
  environment: {node: process.version, platform: process.platform, arch: process.arch},
  source_snapshot: sourceFiles(), checks: [],
  limits: ['All data in these tests is synthetic. These checks do not establish model answer correctness, citation support, device compatibility or client acceptance.', 'The controller suite uses an explicitly limited DOM stub. It does not execute HTML, layout or browser accessibility behavior.'],
  dependencies: {module04_real_e2e: {status: 'BLOCKED', command: null, reason: 'No real Module 04 service or authorized frozen real case was supplied to this module.'}}
};
for (const suite of ['core', 'controller', 'transport', 'reporting']) {
  const path = `ui/tests/${suite}.test.mjs`;
  if (!existsSync(resolve(root, path))) {
    report.checks.push({id: suite, status: 'BLOCKED', command: [process.execPath, '--test', path], exit_code: null, reason: 'Test file is unavailable; no test executed.'}); continue;
  }
  const started = new Date().toISOString();
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', path], {cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024});
  const log = `tests/logs/${id}-${suite}.log`;
  const raw = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? `\nExecution error: ${result.error.message}\n` : ''}`;
  writeFileSync(resolve(ui, log), raw);
  const counters = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].map(k => {
    const match = new RegExp(`^# ${k} (\\d+)`, 'm').exec(raw); return [k, match ? Number(match[1]) : null];
  }));
  report.checks.push({id: suite, category: suite === 'controller' ? 'DOM_STUB_NOT_BROWSER' : suite === 'transport' ? 'SYNTHETIC_LOOPBACK_HTTP' : 'NODE_BEHAVIOR',
    command: [process.execPath, '--test', '--test-reporter=tap', path], cwd: 'repository root', started_at: started, finished_at: new Date().toISOString(),
    status: result.error ? 'BLOCKED' : result.status === 0 && counters.pass > 0 ? 'PASS' : /EPERM|EACCES/.test(raw) ? 'BLOCKED' : result.status === 0 ? 'NOT_RUN' : 'FAIL', exit_code: result.status, signal: result.signal,
    counts: counters, raw_log: log, raw_log_sha256: sha(raw)});
}
if (process.argv.includes('--browser')) {
  const started = new Date().toISOString(); const path = 'ui/tests/browser.mjs';
  const result = spawnSync(process.execPath, [path], {cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024});
  const log = `tests/logs/${id}-browser.log`;
  const raw = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? `\nExecution error: ${result.error.message}\n` : ''}`;
  writeFileSync(resolve(ui, log), raw);
  let details;
  try { details = JSON.parse(result.stdout); } catch { details = {status: 'BLOCKED', reason: 'Browser runner did not produce its expected JSON; inspect raw log.'}; }
  report.checks.push({id: 'browser', category: 'ACTUAL_BROWSER_ONLY', command: [process.execPath, path], cwd: 'repository root',
    started_at: started, finished_at: new Date().toISOString(), status: classifyBrowserExecution(result, details),
    exit_code: result.status, raw_log: log, raw_log_sha256: sha(raw), details});
} else report.checks.push({id: 'browser', category: 'ACTUAL_BROWSER_ONLY', status: 'NOT_RUN', command: null, exit_code: null, reason: 'Browser checks were not requested in this invocation. Use --browser to attempt them.'});
report.finished_at = new Date().toISOString();
report.summary = Object.fromEntries(['PASS', 'FAIL', 'BLOCKED', 'NOT_RUN'].map(status => [status, report.checks.filter(c => c.status === status).length]));
writeFileSync(resolve(ui, 'tests/results.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(resolve(ui, `tests/logs/${id}-execution.json`), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({summary: report.summary, checks: report.checks.map(({id, status, counts, exit_code}) => ({id, status, counts, exit_code})), results: 'ui/tests/results.json'}, null, 2));
process.exitCode = report.checks.some(c => c.status === 'FAIL') ? 1 : report.checks.some(c => c.status === 'BLOCKED') ? 2 : 0;
