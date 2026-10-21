/** Local first-turn composition; no server, provider activation, DB or env reads. */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createGuardedFirstTurnAdapter, createFailureJournal} from '../vendor/controller_ui/execution_guard.mjs';
import {createFileJournal} from '../vendor/controller_ui/journal.mjs';
import {validateCase} from '../vendor/ui/core.mjs';
import {runProcess} from './process.mjs';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const sha = text => createHash('sha256').update(text).digest('hex');

export async function verifySources() {
  const manifest = JSON.parse(await readFile(resolve(ROOT, 'SOURCE_MANIFEST.json'), 'utf8'));
  for (const row of manifest) {
    if (sha(await readFile(resolve(ROOT, 'vendor', row.path))) !== row.sha256) throw Error('SOURCE_PIN');
  }
}

/** All config is trusted local host input, never browser-supplied paths/settings.
 * Corpus pin is module04 canonical JSON, case pin is exact UTF-8 file bytes.
 * CLI model availability is intentionally NOT_CONFIGURED; there is no fixture
 * answer fallback. Python run_request exposes the separate adapter injection seam.
 */
export async function createLocalHost({pythonExecutable, casesText, caseSha256, corpusText,
  corpusSha256, caseId, allowFixtures = false, completedDirectory, failureDirectory,
  timeoutMs = 30000, persistTimeoutMs = 5000, retentionTimeoutMs = 5000}) {
  await verifySources();
  if (typeof casesText !== 'string' || typeof corpusText !== 'string' ||
      Buffer.byteLength(casesText) > 2 * 1024 * 1024 || Buffer.byteLength(corpusText) > 2 * 1024 * 1024 ||
      typeof allowFixtures !== 'boolean' || !/^[0-9a-f]{64}$/.test(corpusSha256) ||
      sha(casesText) !== caseSha256) throw Error('SOURCE_INPUT');
  const cases = JSON.parse(casesText);
  if (!Array.isArray(cases)) throw Error('CASE_SET');
  const selected = cases.filter(row => row?.case_id === caseId);
  if (selected.length !== 1) throw Error('CASE_SET');
  const pinnedCase = validateCase(selected[0]);
  if (pinnedCase.kind === 'synthetic_fixture' && !allowFixtures) throw Error('FIXTURE_OPT_IN');
  if (resolve(completedDirectory) === resolve(failureDirectory)) throw Error('SEPARATE_JOURNALS_REQUIRED');
  const completed = await createFileJournal(completedDirectory);
  const failed = await createFailureJournal(failureDirectory);
  const execute = async (request, {signal}) => {
    await verifySources();
    if (signal?.aborted) throw Error('PROCESS_CANCELLED');
    const payload = {request, cases_text: casesText, case_sha256: caseSha256,
      corpus_text: corpusText, corpus_sha256: corpusSha256, allow_fixtures: allowFixtures};
    return runProcess({executable: pythonExecutable, args: ['-I', '-B', resolve(ROOT, 'host/worker.py')],
      cwd: ROOT, stdin: JSON.stringify(payload), signal});
  };
  const adapter = createGuardedFirstTurnAdapter({pinnedCase, execute, persist: completed.persist,
    persistFailure: failed.persistFailure, timeoutMs, persistTimeoutMs, retentionTimeoutMs});
  return Object.freeze({answer: adapter.answer, liveModel: 'NOT_CONFIGURED'});
}
