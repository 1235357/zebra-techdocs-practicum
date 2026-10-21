import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, mkdir, readdir, stat} from 'node:fs/promises';
import {resolve, isAbsolute} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createLocalHost, verifySources} from '../host/host.mjs';
import {runProcess} from '../host/process.mjs';
import {readRecord} from '../vendor/controller_ui/journal.mjs';
import {createGuardedFirstTurnAdapter} from '../vendor/controller_ui/execution_guard.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const python = process.env.ZEBRA_TEST_PYTHON;
assert.ok(typeof python === 'string' && isAbsolute(python),
  'Set test-only ZEBRA_TEST_PYTHON to an existing absolute Python executable path.');
let pythonInfo;
try {pythonInfo = await stat(python);} catch {assert.fail('ZEBRA_TEST_PYTHON must name an existing file.');}
assert.ok(pythonInfo.isFile(), 'ZEBRA_TEST_PYTHON must name an existing file.');
const casesText = await readFile(resolve(root, 'vendor/rag/fixtures/cases.json'), 'utf8');
const corpusText = await readFile(resolve(root, 'vendor/rag/fixtures/corpus.json'), 'utf8');
const pins = JSON.parse(await readFile(resolve(root, 'vendor/rag/fixtures/pins.json'), 'utf8'));
const pinnedCase = JSON.parse(casesText)[0];
const request = () => ({contract_version: '1.0', case: structuredClone(pinnedCase), turns: []});
async function config(overrides = {}) {
  const dir = await mkdtemp(resolve(tmpdir(), 'zebra-local-host-'));
  const completedDirectory = resolve(dir, 'completed'), failureDirectory = resolve(dir, 'failure');
  await mkdir(completedDirectory); await mkdir(failureDirectory);
  return {pythonExecutable: python, casesText, corpusText, caseSha256: pins.case_set_sha256,
    corpusSha256: pins.corpus_sha256, caseId: pinnedCase.case_id, allowFixtures: true,
    completedDirectory, failureDirectory, ...overrides};
}
const processOptions = (code, rest = {}) => ({executable: process.execPath,
  args: ['-e', code], cwd: root, stdin: '', ...rest});

test('15 exact pinned source files verify', verifySources);
test('actual Python no-model process -> existing guard -> exact journal -> UI', async () => {
  const cfg = await config(); const host = await createLocalHost(cfg);
  const answer = await host.answer(request());
  assert.equal(host.liveModel, 'NOT_CONFIGURED'); assert.equal(answer.answer.status, 'ERROR');
  assert.equal(answer.answer.model_run_id, null);
  const files = await readdir(cfg.completedDirectory); assert.equal(files.length, 1);
  const record = await readRecord(resolve(cfg.completedDirectory, files[0]));
  const envelope = JSON.parse(record.envelope_text);
  assert.equal(envelope.execution.reason, 'MODEL_NOT_CONFIGURED');
  assert.equal(envelope.execution.invoked, false); assert.equal(envelope.run.status, 'NOT_RUN');
  assert.equal(record.actual_provider_execution, 'NOT_VERIFIED');
  assert.equal(record.independent_accuracy, 'NOT_RUN');
  assert.deepEqual(await readdir(cfg.failureDirectory), []);
});
test('concurrent attempts have distinct independently readable files', async () => {
  const cfg = await config(); const host = await createLocalHost(cfg);
  await Promise.all([host.answer(request()), host.answer(request())]);
  const files = await readdir(cfg.completedDirectory); assert.equal(files.length, 2);
  const records = await Promise.all(files.map(f => readRecord(resolve(cfg.completedDirectory, f))));
  assert.notEqual(records[0].attempt_id, records[1].attempt_id);
});
test('fixture requires explicit opt-in', async () => {
  await assert.rejects(createLocalHost(await config({allowFixtures: false})), /FIXTURE_OPT_IN/);
});
test('case byte pin mismatch rejected before execution', async () => {
  await assert.rejects(createLocalHost(await config({casesText: casesText + ' '})), /SOURCE_INPUT/);
});
test('corpus mismatch produces bounded failure event, no completed output', async () => {
  const cfg = await config({corpusSha256: '0'.repeat(64)}); const host = await createLocalHost(cfg);
  await assert.rejects(host.answer(request()), /EXECUTION_FAILED/);
  assert.deepEqual(await readdir(cfg.completedDirectory), []);
  const files = await readdir(cfg.failureDirectory); assert.equal(files.length, 1);
  const record = await readRecord(resolve(cfg.failureDirectory, files[0]));
  const event = JSON.parse(record.envelope_text);
  assert.equal(event.raw_output_retained, false); assert.equal(event.provider_stopped, 'UNKNOWN');
});
test('edited request and supplements reject before journal creation', async () => {
  const cfg = await config(); const host = await createLocalHost(cfg);
  const edited = request(); edited.case.question += ' changed';
  await assert.rejects(host.answer(edited), /PINNED_CASE_MISMATCH/);
  const followup = request(); followup.turns = [{turn_id:'t1',text:'more',question_version_context:{}}];
  await assert.rejects(host.answer(followup), /SUPPLEMENTS_NOT_SUPPORTED/);
  assert.deepEqual(await readdir(cfg.completedDirectory), []);
  assert.deepEqual(await readdir(cfg.failureDirectory), []);
});
test('pre-aborted host request never journals an invocation', async () => {
  const cfg = await config(); const host = await createLocalHost(cfg);
  await assert.rejects(host.answer(request(), {signal: AbortSignal.abort()}));
  assert.deepEqual(await readdir(cfg.completedDirectory), []);
  assert.deepEqual(await readdir(cfg.failureDirectory), []);
});
test('shared journal roots rejected', async () => {
  const cfg = await config(); cfg.failureDirectory = cfg.completedDirectory;
  await assert.rejects(createLocalHost(cfg), /SEPARATE_JOURNALS_REQUIRED/);
});
test('raw exact stdout, including whitespace, preserved', async () => {
  assert.equal(await runProcess(processOptions("process.stdout.write(' \\nraw\\t')")), ' \nraw\t');
});
test('process uses empty inherited environment', async () => {
  assert.equal(await runProcess(processOptions('process.stdout.write(JSON.stringify(process.env))')), '{}');
});
test('oversized stdout fails before successful capture', async () => {
  await assert.rejects(runProcess(processOptions("process.stdout.write('x'.repeat(20000))", {maxOutputBytes: 100})), /PROCESS_OUTPUT_SIZE/);
});
test('oversized stderr and error text never escape', async () => {
  await assert.rejects(runProcess(processOptions("process.stderr.write('SECRET'.repeat(20000))")), error => {
    assert.equal(error.message, 'PROCESS_STDERR_SIZE'); return true;
  });
  await assert.rejects(runProcess(processOptions("process.stderr.write('SECRET_SENTINEL');process.exit(2)")), {message:'PROCESS_FAILED'});
});
test('invalid UTF8 rejected rather than replacement decoded', async () => {
  await assert.rejects(runProcess(processOptions('process.stdout.write(Buffer.from([255]))')), /PROCESS_UTF8/);
});
test('process timeout terminates a real child', {timeout: 3000}, async () => {
  await assert.rejects(runProcess(processOptions('setInterval(()=>{},1000)', {timeoutMs: 30})), /PROCESS_TIMEOUT/);
});
test('abort propagates through existing guard to child; one failure record only', {timeout: 3000}, async () => {
  let observedAbort = false, failures = [], completed = [];
  const execute = async (input, {signal}) => {
    signal.addEventListener('abort', () => {observedAbort = true;}, {once:true});
    return runProcess(processOptions('setInterval(()=>{},1000)', {signal}));
  };
  const adapter = createGuardedFirstTurnAdapter({pinnedCase, execute,
    persist: async r => completed.push(r), persistFailure: async r => failures.push(r), timeoutMs: 30});
  await assert.rejects(adapter.answer(request()), /TIMEOUT/);
  assert.equal(observedAbort, true); assert.equal(failures.length, 1);
  assert.equal(failures[0].raw_output_retained, false); assert.deepEqual(completed, []);
});
test('malformed completed output retained exactly before conversion rejection', async () => {
  let saved;
  const adapter = createGuardedFirstTurnAdapter({pinnedCase,
    execute: () => runProcess(processOptions("process.stdout.write('{broken\\n')")),
    persist: async r => {saved = r;}, persistFailure: async () => assert.fail('not an execution failure')});
  await assert.rejects(adapter.answer(request()), /ENVELOPE_JSON/);
  assert.equal(saved.envelope_text, '{broken\n');
});
test('invalid executable fails bounded without raw path exposure', async () => {
  await assert.rejects(runProcess({...processOptions(''), executable:'/missing/zebra-python'}), {message:'PROCESS_START'});
});

test('abort escalates and reaps a SIGTERM-ignoring direct child', {timeout: 4000}, async () => {
  const dir = await mkdtemp(resolve(tmpdir(), 'zebra-child-proof-'));
  const pidFile = resolve(dir, 'pid');
  const controller = new AbortController();
  const code = `require('node:fs').writeFileSync(${JSON.stringify(pidFile)},String(process.pid));process.on('SIGTERM',()=>{});setInterval(()=>{},1000);`;
  const pending = runProcess(processOptions(code, {signal:controller.signal}));
  // Attach rejection observation before triggering cancellation.
  const rejection = assert.rejects(pending, /PROCESS_CANCELLED/);
  let pid;
  for (let n=0;n<100;n++) {
    try {pid=Number(await readFile(pidFile,'utf8'));break;} catch {await new Promise(r=>setTimeout(r,10));}
  }
  assert.ok(Number.isInteger(pid) && pid>0, 'real child startup receipt');
  controller.abort(); await rejection;
  assert.throws(()=>process.kill(pid,0), {code:'ESRCH'});
});

test('Linux owned group kills inherited-pipe grandchild after leader exit', {timeout:4000}, async () => {
  const dir = await mkdtemp(resolve(tmpdir(), 'zebra-group-proof-'));
  const receipt = resolve(dir, 'grandchild');
  const grandchild = "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)";
  const code = `const c=require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(grandchild)}],{stdio:['ignore','inherit','inherit']});require('node:fs').writeFileSync(${JSON.stringify(receipt)},String(c.pid));c.unref();process.exit(0);`;
  const before=performance.now();
  await assert.rejects(runProcess(processOptions(code,{timeoutMs:150})),/PROCESS_TIMEOUT/);
  assert.ok(performance.now()-before<1500,'bounded completion despite inherited pipes');
  const pid=Number(await readFile(receipt,'utf8'));
  // An adopted zombie can await container init reaping, but is no longer running.
  let state;
  try {const stat=await readFile(`/proc/${pid}/stat`,'utf8');state=stat.slice(stat.lastIndexOf(')')+2).split(' ')[0];}
  catch(error) {assert.equal(error.code,'ENOENT');state='gone';}
  assert.ok(['gone','Z'].includes(state),`grandchild still active: ${state}`);
});
