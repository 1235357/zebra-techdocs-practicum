import test from 'node:test';
import assert from 'node:assert/strict';
import { openHarnessRunStore } from '../extension/harness-run-store.mjs';
import { createMemoryIndexedDB, createMemoryLocks } from './test-helpers.mjs';

test('reopening a persisted workspace distinguishes local checkpoint from unknown model outcome', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const config = {goal:'Recovery fixture',productScope:['DataWedge'],providerSnapshot:{presetId:'fixture',baseUrl:'https://example.invalid',model:'fixture'},skillCatalogSha256:'fixture',budget:{maxCases:2,maxGateIterations:1,maxModelCalls:2},inputs:{}};
  let store = await openHarnessRunStore(idb);
  const local = await store.createRun(config);
  const remote = await store.createRun(config);
  for (const r of [local,remote]) await store.mutateRun(r.runId, draft => {
    draft.status = 'RUNNING';
    draft.currentStage = 'ANALYST';
    draft.stages.ANALYST.status = 'RUNNING';
  });
  await store.beginLlmCall(remote.runId,{callId:'fixture-call',stageName:'ANALYST',subStage:'fixture',iteration:0,batchIndex:0,model:'fixture',endpoint:'https://example.invalid'});
  store.close();
  store = await openHarnessRunStore(idb);
  try {
    const result = await store.recoverInterruptedRuns({locks});
    assert.equal(result.recovered.length,2);
    const a = await store.getRun(local.runId);
    const b = await store.getRun(remote.runId);
    assert.equal(a.status,'PAUSED');
    assert.equal(a.pauseReason,'RECOVERED_AFTER_RELOAD');
    assert.equal(b.status,'INTERRUPTED_NEEDS_DECISION');
    assert.equal(b.stages.ANALYST.status,'OUTCOME_UNKNOWN');
    assert.equal(b.llmLedger[0].status,'OUTCOME_UNKNOWN');
    assert.equal(b.budget.modelCallsUsed,1);
    assert.equal((await store.recoverInterruptedRuns({locks})).recovered.length,0);
  } finally {store.close();}
});
