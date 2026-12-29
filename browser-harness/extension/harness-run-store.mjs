// Durable IndexedDB checkpointer, non-nested Web Lock coordinator, OUTCOME_UNKNOWN
// crash recovery, human adjudication ledger, and verified workspace backup/restore.
// Strictly avoids any async/WebCrypto/hook await inside open IDB transactions (HC-05).

import {
  ALLOWED_PRODUCTS,
  DOMAIN_SKILL_CATALOG_VERSION,
  HUMAN_DECISION_VALUES,
  applyCaseWordingEditToDraft,
  isAdHocSourceUrl,
  isAdjudicableEvidence,
  normalizeAdHocQuestions,
  synthesizeCrossCasePatterns,
} from './domain-skills.mjs';
import { normalizeHookConfig } from './harness-hooks.mjs';
import {
  RECORDED_SWARM_RUN_ID,
  buildRecordedSwarmRunRecord,
} from './swarm/swarm-recorded-run.mjs';

export const HARNESS_RUN_DB = 'zebra-egm-harness-runs-v1';
export const HARNESS_LOCK_NAME = 'zebra-egm-harness-lock-v1';
export const STAGE_ORDER = Object.freeze([
  'PLANNER',
  'COLLECTOR',
  'TECHDOCS_SCOUT',
  'RETRIEVER',
  'ANALYST',
  'GOLDFISH_REVIEWER',
  'QUALITY_GATE',
  'PATTERN_ANALYST',
  'WRITER',
]);

const MAX_STORED_RUNS = 100;

const idbReq = r =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error || new Error('IndexedDB request failed'));
  });

const idbTxDone = tx =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction error'));
  });

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(
    typeof value === 'string' ? value : JSON.stringify(value)
  );
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function withExclusiveHarnessLock(
  locks = globalThis.navigator?.locks,
  fn,
  { ifAvailable = false } = {}
) {
  if (locks && typeof locks.request === 'function') {
    return locks.request(
      HARNESS_LOCK_NAME,
      ifAvailable ? { mode: 'exclusive', ifAvailable: true } : { mode: 'exclusive' },
      async lock => {
        if (ifAvailable && !lock) return { acquired: false, value: null };
        const value = await fn(lock);
        return { acquired: true, value };
      }
    );
  }
  const value = await fn({ simulatedLock: true });
  return { acquired: true, value };
}

function normalizeWakeStats(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const nonNegInt = v => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
  return {
    eventsProcessed: nonNegInt(raw.eventsProcessed),
    ringsDelivered: nonNegInt(raw.ringsDelivered),
    parksCompleted: nonNegInt(raw.parksCompleted),
    parkBlocks: nonNegInt(raw.parkBlocks),
    parkGuardCaps: nonNegInt(raw.parkGuardCaps),
    quotaPauses: nonNegInt(raw.quotaPauses),
    stallAlerts: nonNegInt(raw.stallAlerts),
    lastRingAt: typeof raw.lastRingAt === 'string' ? raw.lastRingAt : null,
    lastParkAt: typeof raw.lastParkAt === 'string' ? raw.lastParkAt : null,
  };
}

function isPublicBridgeRecord(r) {
  return Boolean(
    r &&
      typeof r === 'object' &&
      r.private !== true &&
      r.kind !== 'dm' &&
      r.role !== 'user_dm' &&
      r.role !== 'assistant_dm' &&
      r.subStage !== 'PRIVATE_DM'
  );
}

function sanitizeTranscriptRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(r => isPublicBridgeRecord(r))
    .map(r => {
      const out = {
        role: String(r.role || 'assistant'),
        content: r.content === null || r.content === undefined ? null : String(r.content),
        time: typeof r.time === 'string' ? r.time : '',
      };
      if (Array.isArray(r.tool_calls)) {
        out.tool_calls = r.tool_calls.map(tc => ({
          id: String(tc?.id || ''),
          type: 'function',
          function: {
            name: String(tc?.function?.name || tc?.name || ''),
            arguments:
              typeof tc?.function?.arguments === 'string'
                ? tc.function.arguments
                : JSON.stringify(tc?.function?.arguments ?? tc?.args ?? {}),
          },
        }));
      }
      if (typeof r.tool_call_id === 'string' && r.tool_call_id) {
        out.tool_call_id = r.tool_call_id;
      }
      if (typeof r.model === 'string') out.model = r.model;
      if (typeof r.ok === 'boolean') out.ok = r.ok;
      if (typeof r.finishReason === 'string') out.finishReason = r.finishReason;
      return out;
    });
}

function normalizeSwarmSummary(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const swarmId = typeof raw.swarmId === 'string' ? raw.swarmId.trim().slice(0, 128) : '';
  if (!swarmId) return null;
  const out = {
    swarmId,
    title: String(raw.title || '').slice(0, 160),
    headSeq: Number.isSafeInteger(raw.headSeq) && raw.headSeq >= 0 ? raw.headSeq : 0,
    memberCount: Number.isSafeInteger(raw.memberCount) && raw.memberCount >= 0 ? raw.memberCount : 0,
    verifiedByCrossModel: Boolean(raw.verifiedByCrossModel),
    bundleAvailable: Boolean(raw.bundleAvailable),
  };
  if (Number.isSafeInteger(raw.followUpCallsUsed) && raw.followUpCallsUsed >= 0) {
    out.followUpCallsUsed = raw.followUpCallsUsed;
  }
  if (Number.isSafeInteger(raw.coordinatorLlmCalls) && raw.coordinatorLlmCalls >= 0) {
    out.coordinatorLlmCalls = raw.coordinatorLlmCalls;
  }
  if (Number.isSafeInteger(raw.liveSnapshotsCaptured) && raw.liveSnapshotsCaptured >= 0) {
    out.liveSnapshotsCaptured = raw.liveSnapshotsCaptured;
  }
  if (typeof raw.isCrossModel === 'boolean') {
    out.isCrossModel = raw.isCrossModel;
  }
  const wakeStats = normalizeWakeStats(raw.wakeStats);
  if (wakeStats) {
    out.wakeStats = wakeStats;
  }
  return out;
}

function createInitialStages() {
  const stages = {};
  for (const name of STAGE_ORDER) {
    stages[name] = {
      name,
      status: 'PENDING',
      startedAt: null,
      finishedAt: null,
      summary: null,
      error: null,
    };
  }
  return stages;
}

function appendEventSync(run, stage, type, detail) {
  const seq = (run.events?.length || 0) + 1;
  if (!Array.isArray(run.events)) run.events = [];
  if (run.events.length >= 600) run.events.shift();
  run.events.push({
    seq,
    time: new Date().toISOString(),
    stage: String(stage || 'SYSTEM'),
    type: String(type || 'INFO'),
    detail: String(detail || '').slice(0, 500),
  });
}

function sanitizeBridgeRunRecord(rawRun) {
  if (!rawRun || typeof rawRun !== 'object') return null;
  const run = structuredClone(rawRun);
  if (Array.isArray(run.llmLedger)) {
    run.llmLedger = run.llmLedger.filter(e => isPublicBridgeRecord(e));
  }
  if (Array.isArray(run.events)) {
    run.events = run.events.filter(e => isPublicBridgeRecord(e));
  }
  if (run.transcripts && typeof run.transcripts === 'object' && !Array.isArray(run.transcripts)) {
    const cleanTr = {};
    for (const [k, rows] of Object.entries(run.transcripts)) {
      if (String(k).endsWith('::dm')) continue;
      cleanTr[k] = sanitizeTranscriptRows(rows);
    }
    run.transcripts = cleanTr;
  }
  if (!run.patterns && Array.isArray(run.caseLedger)) {
    run.patterns = synthesizeCrossCasePatterns(run.caseLedger, run.humanReviews || [], {
      groupByRootCauseKey: true,
    });
  }
  return run;
}

const seededRunsById = new Map();

function ensureBuiltinSeededRuns() {
  if (!seededRunsById.has(RECORDED_SWARM_RUN_ID)) {
    const rec = sanitizeBridgeRunRecord(buildRecordedSwarmRunRecord());
    if (rec?.runId) seededRunsById.set(rec.runId, rec);
  }
}

export function registerSeededRun(run) {
  const clean = sanitizeBridgeRunRecord(run);
  if (!clean?.runId) return null;
  seededRunsById.set(clean.runId, clean);
  return structuredClone(clean);
}

export function getSeededRun(runId) {
  ensureBuiltinSeededRuns();
  if (!runId) return null;
  const found = seededRunsById.get(String(runId));
  return found ? sanitizeBridgeRunRecord(found) : null;
}

export function listSeededRuns() {
  ensureBuiltinSeededRuns();
  return [...seededRunsById.values()].map(r => sanitizeBridgeRunRecord(r));
}

export async function resolveHarnessRunById(runId, factory = globalThis.indexedDB) {
  if (!runId) return null;
  if (factory) {
    let store = null;
    try {
      store = await openHarnessRunStore(factory);
      const fromDb = await store.getRun(runId);
      if (fromDb) return fromDb;
    } catch {
      // Fall back to in-memory seeded runs when IDB is unavailable
    } finally {
      try {
        store?.close?.();
      } catch {}
    }
  }
  return getSeededRun(runId);
}

export async function openHarnessRunStore(factory = globalThis.indexedDB) {
  if (!factory) throw new Error('IndexedDB unavailable for HarnessRunStore.');
  const open = factory.open(HARNESS_RUN_DB, 1);
  open.onupgradeneeded = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains('runs')) {
      db.createObjectStore('runs', { keyPath: 'runId' });
    }
  };
  const db = await idbReq(open);
  db.onversionchange = () => db.close();

  // Strictly synchronous mutator inside readwrite transaction (zero non-IDB awaits!)
  async function mutateRun(runId, syncMutator) {
    const tx = db.transaction('runs', 'readwrite', { durability: 'strict' });
    const done = idbTxDone(tx);
    const store = tx.objectStore('runs');
    let updated;
    try {
      const existing = await idbReq(store.get(runId));
      if (!existing) throw new Error(`Harness run not found: ${runId}`);
      const draft = structuredClone(existing);
      syncMutator(draft);
      draft.updatedAt = new Date().toISOString();
      store.put(draft);
      updated = draft;
      await done;
      return updated;
    } catch (err) {
      try {
        tx.abort();
      } catch {}
      await done.catch(() => {});
      throw err;
    }
  }

  return {
    async createRun({
      runId = crypto.randomUUID(),
      goal,
      productScope,
      providerSnapshot,
      skillCatalogSha256,
      budget,
      inputs,
      allowRepeatRuns = false,
      autoScoutTechDocs = true,
      hookConfig = null,
      swarmSummary = undefined,
    }) {
      const cleanGoal = String(goal || '').trim();
      if (!cleanGoal || cleanGoal.length > 1000) {
        throw new Error('Research goal must be 1..1000 characters.');
      }
      const normalizedAdHoc = normalizeAdHocQuestions(inputs?.adHocQuestions || []);
      const now = new Date().toISOString();
      const run = {
        schema: 'zebra-egm-harness-run/v1',
        provenance: 'LOCAL_BROWSER_MULTI_AGENT_HARNESS',
        runId,
        goal: cleanGoal,
        productScope: [...productScope],
        allowRepeatRuns: Boolean(allowRepeatRuns),
        autoScoutTechDocs: Boolean(autoScoutTechDocs),
        hookConfig: normalizeHookConfig(hookConfig || {}),
        hookLedger: [],
        hookStats: { total: 0, pass: 0, warn: 0, block: 0, loop: 0, bypassed: 0, byHook: {} },
        providerSnapshot: {
          presetId: providerSnapshot.presetId,
          baseUrl: providerSnapshot.baseUrl,
          model: providerSnapshot.model,
          isExternalCloud: Boolean(providerSnapshot.isExternalCloud),
        },
        skillCatalogVersion: DOMAIN_SKILL_CATALOG_VERSION,
        skillCatalogSha256,
        budget: {
          maxCases: budget.maxCases,
          maxGateIterations: budget.maxGateIterations,
          maxModelCalls: budget.maxModelCalls,
          modelCallsUsed: 0,
          gateIterationsUsed: 0,
        },
        inputs: {
          forumUrls: [...(inputs?.forumUrls || [])],
          officialUrls: [...(inputs?.officialUrls || [])],
          adHocQuestions: normalizedAdHoc,
          resolvedForumVersionsByUrl:
            inputs?.resolvedForumVersionsByUrl && typeof inputs.resolvedForumVersionsByUrl === 'object'
              ? structuredClone(inputs.resolvedForumVersionsByUrl)
              : {},
        },
        resolvedAdHocEditions: {},
        status: 'QUEUED',
        pauseReason: null,
        currentStage: 'PLANNER',
        stages: createInitialStages(),
        plannerSummary: null,
        collectorSummary: null,
        scoutSummary: null,
        batch: [],
        skippedCases: [],
        targetedTermsByCaseId: {},
        llmLedger: [],
        caseLedger: [],
        patterns: null,
        writerReport: null,
        humanReviews: [],
        events: [],
        ...(swarmSummary !== undefined ? { swarmSummary: normalizeSwarmSummary(swarmSummary) } : {}),
        createdAt: now,
        updatedAt: now,
      };
      appendEventSync(run, 'SYSTEM', 'RUN_CREATED', `Created run ${runId} (${providerSnapshot.model})`);

      const tx = db.transaction('runs', 'readwrite', { durability: 'strict' });
      const done = idbTxDone(tx);
      const store = tx.objectStore('runs');
      try {
        const count = await idbReq(store.count());
        if (count >= MAX_STORED_RUNS) {
          throw new Error(`Harness run store limit (${MAX_STORED_RUNS}) reached; prune or clear archived runs.`);
        }
        store.add(run);
        await done;
        return run;
      } catch (err) {
        try {
          tx.abort();
        } catch {}
        await done.catch(() => {});
        throw err;
      }
    },

    async getRun(runId) {
      const tx = db.transaction('runs', 'readonly');
      const row = await idbReq(tx.objectStore('runs').get(runId));
      return row ? sanitizeBridgeRunRecord(row) : getSeededRun(runId);
    },

    async listRuns() {
      const tx = db.transaction('runs', 'readonly');
      const rows = await idbReq(tx.objectStore('runs').getAll());
      return rows
        .map(r => structuredClone(r))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    },

    mutateRun,

    async beginLlmCall(runId, { callId, stageName, subStage, iteration, batchIndex, model, endpoint }) {
      return mutateRun(runId, draft => {
        if (draft.budget.modelCallsUsed >= draft.budget.maxModelCalls) {
          throw new Error('Model call budget reached before dispatching LLM request.');
        }
        draft.budget.modelCallsUsed += 1;
        draft.stages[stageName].status = 'IN_FLIGHT';
        draft.stages[stageName].startedAt = draft.stages[stageName].startedAt || new Date().toISOString();
        draft.llmLedger.push({
          callId,
          stageName,
          subStage,
          iteration,
          batchIndex,
          model,
          endpoint,
          status: 'IN_FLIGHT',
          startedAt: new Date().toISOString(),
          finishedAt: null,
          finishReason: null,
          elapsedMs: null,
          usage: null,
          rawContent: null,
          errorCode: null,
          errorMessage: null,
        });
        appendEventSync(
          draft,
          stageName,
          'LLM_IN_FLIGHT',
          `Dispatched ${subStage} (iter ${iteration}, batch ${batchIndex + 1})`
        );
      });
    },

    async finalizeLlmCall(runId, callId, result) {
      return mutateRun(runId, draft => {
        const entry = draft.llmLedger.find(x => x.callId === callId);
        if (!entry) throw new Error(`LLM ledger callId not found: ${callId}`);
        entry.finishedAt = new Date().toISOString();
        entry.elapsedMs = result.elapsedMs ?? null;
        entry.finishReason = result.finishReason ?? null;
        entry.usage = result.usage ?? null;
        entry.errorCode = result.errorCode ?? null;
        entry.errorMessage = result.errorMessage ?? null;

        if (result.status === 'COMPLETED') {
          entry.status = 'COMPLETED';
          entry.rawContent = result.content ?? null;
          appendEventSync(
            draft,
            entry.stageName,
            'LLM_COMPLETED',
            `${entry.subStage} completed in ${entry.elapsedMs} ms`
          );
        } else if (result.status === 'CANCELLED_PRE_SEND') {
          entry.status = 'CANCELLED';
          draft.budget.modelCallsUsed = Math.max(0, draft.budget.modelCallsUsed - 1);
          draft.stages[entry.stageName].status = 'PENDING';
          appendEventSync(draft, entry.stageName, 'LLM_CANCELLED', `${entry.subStage} cancelled pre-send`);
        } else if (result.status === 'CANCELLED') {
          entry.status = 'CANCELLED';
          draft.stages[entry.stageName].status = 'PAUSED';
          draft.status = 'PAUSED';
          draft.pauseReason = 'USER_CANCELLED';
          appendEventSync(draft, entry.stageName, 'LLM_CANCELLED', `${entry.subStage} cancelled by user`);
        } else if (result.status === 'OUTCOME_UNKNOWN') {
          entry.status = 'OUTCOME_UNKNOWN';
          draft.stages[entry.stageName].status = 'OUTCOME_UNKNOWN';
          draft.stages[entry.stageName].error = result.errorMessage || 'Interrupted mid-flight; outcome unknown.';
          draft.status = 'INTERRUPTED_NEEDS_DECISION';
          appendEventSync(
            draft,
            entry.stageName,
            'LLM_OUTCOME_UNKNOWN',
            `${entry.subStage} interrupted after dispatch — automatic replay blocked`
          );
        } else {
          entry.status = 'HTTP_FAILED';
          draft.stages[entry.stageName].error = result.errorMessage || 'LLM HTTP request failed';
          appendEventSync(
            draft,
            entry.stageName,
            'LLM_FAILED',
            `${entry.subStage} failed: ${result.errorMessage || result.errorCode}`
          );
        }
      });
    },

    // Lock-guarded crash recovery (HC-06): never clobbers an actively locked run in another tab!
    async recoverInterruptedRuns({ locks = globalThis.navigator?.locks } = {}) {
      const lockOutcome = await withExclusiveHarnessLock(
        locks,
        async () => {
          const tx = db.transaction('runs', 'readwrite', { durability: 'strict' });
          const done = idbTxDone(tx);
          const store = tx.objectStore('runs');
          const recovered = [];
          try {
            const all = await idbReq(store.getAll());
            for (const row of all) {
              const hasInFlightLlm = (row.llmLedger || []).some(x => x.status === 'IN_FLIGHT');
              if (row.status !== 'RUNNING' && !hasInFlightLlm) continue;
              const draft = structuredClone(row);
              if (hasInFlightLlm) {
                for (const item of draft.llmLedger) {
                  if (item.status === 'IN_FLIGHT') {
                    item.status = 'OUTCOME_UNKNOWN';
                    item.finishedAt = new Date().toISOString();
                    item.errorMessage = 'Browser/panel closed while request was in flight.';
                    if (draft.stages[item.stageName]) {
                      draft.stages[item.stageName].status = 'OUTCOME_UNKNOWN';
                      draft.stages[item.stageName].error = item.errorMessage;
                    }
                  }
                }
                draft.status = 'INTERRUPTED_NEEDS_DECISION';
                appendEventSync(
                  draft,
                  draft.currentStage,
                  'RECOVERED_OUTCOME_UNKNOWN',
                  'Recovered interrupted in-flight LLM stage; manual confirmation required before retry.'
                );
              } else {
                for (const s of Object.values(draft.stages)) {
                  if (s.status === 'RUNNING' || s.status === 'IN_FLIGHT') s.status = 'PAUSED';
                }
                draft.status = 'PAUSED';
                draft.pauseReason = 'RECOVERED_AFTER_RELOAD';
                appendEventSync(
                  draft,
                  draft.currentStage,
                  'RECOVERED_PAUSED',
                  'Recovered local stage boundary after reload; ready to resume.'
                );
              }
              draft.updatedAt = new Date().toISOString();
              store.put(draft);
              recovered.push({ runId: draft.runId, status: draft.status });
            }
            await done;
            return recovered;
          } catch (err) {
            try {
              tx.abort();
            } catch {}
            await done.catch(() => {});
            throw err;
          }
        },
        { ifAvailable: true }
      );

      if (!lockOutcome.acquired) {
        return { skippedActiveLock: true, recovered: [] };
      }
      return { skippedActiveLock: false, recovered: lockOutcome.value };
    },

    async confirmResetUnknownStage(runId, stageName, note = '') {
      if (!STAGE_ORDER.includes(stageName)) {
        throw new Error(`Invalid stage name: ${stageName}`);
      }
      return mutateRun(runId, draft => {
        const hasUnknown =
          draft.stages[stageName]?.status === 'OUTCOME_UNKNOWN' ||
          draft.llmLedger.some(x => x.stageName === stageName && x.status === 'OUTCOME_UNKNOWN');
        if (!hasUnknown) {
          throw new Error(`Stage ${stageName} does not have an OUTCOME_UNKNOWN state to reset.`);
        }
        for (const item of draft.llmLedger) {
          if (item.stageName === stageName && item.status === 'OUTCOME_UNKNOWN') {
            item.status = 'RESET_BY_USER';
          }
        }
        draft.stages[stageName].status = 'PENDING';
        draft.stages[stageName].error = null;
        draft.currentStage = stageName;
        draft.status = 'PAUSED';
        draft.pauseReason = 'UNKNOWN_RESET_CONFIRMED';
        appendEventSync(
          draft,
          stageName,
          'USER_RESET_UNKNOWN_FOR_RETRY',
          `User explicitly confirmed resetting OUTCOME_UNKNOWN on ${stageName}${note ? ': ' + note : ''}`
        );
      });
    },

    async recordHumanReview(runId, { caseId, decision, note = '' }) {
      if (!HUMAN_DECISION_VALUES.includes(decision)) {
        throw new Error(`Unsupported human review decision: ${decision}`);
      }
      const cleanNote = String(note || '').trim().slice(0, 600);
      if (decision === 'REOPEN_DOC_REVIEW' && cleanNote.length < 10) {
        throw new Error('Please add a short note (>= 10 characters) explaining why this case should be reopened.');
      }
      return mutateRun(runId, draft => {
        const target = draft.caseLedger.find(c => c.id === caseId);
        if (!target) throw new Error(`Case ${caseId} not found in run ${runId}.`);
        if (
          decision === 'APPROVE_CANDIDATE' &&
          !(isAdjudicableEvidence(target) && Boolean(target.proposedRevisionDraft))
        ) {
          throw new Error('Cannot approve a suggestion without an adjudicable proposed revision draft.');
        }
        const seq = draft.humanReviews.length + 1;
        draft.humanReviews.push({
          seq,
          caseId,
          decision,
          note: cleanNote,
          timestamp: new Date().toISOString(),
        });
        // Dynamically recompute cross-case patterns against updated humanReviews (HC-12)!
        draft.patterns = synthesizeCrossCasePatterns(draft.caseLedger, draft.humanReviews);
        appendEventSync(
          draft,
          'HUMAN_REVIEW',
          'CASE_ADJUDICATED',
          `${caseId} — ${decision}${cleanNote ? ' (' + cleanNote.slice(0, 80) + ')' : ''}`
        );
      });
    },

    async recordHumanWordingEdit(runId, { caseId, proposedWording = undefined, replyDraft = undefined, revertField = null }) {
      return mutateRun(runId, draft => {
        const idx = draft.caseLedger.findIndex(c => c.id === caseId);
        if (idx < 0) throw new Error(`Case ${caseId} not found in run ${runId}.`);
        draft.caseLedger[idx] = applyCaseWordingEditToDraft(draft.caseLedger[idx], {
          proposedWording,
          replyDraft,
          revertField,
        });
        const label = revertField
          ? `Reverted ${revertField}`
          : proposedWording !== undefined
          ? 'Edited suggested doc fix'
          : 'Edited forum reply draft';
        appendEventSync(draft, 'HUMAN_REVIEW', 'WORDING_EDITED', `${caseId} — ${label}`);
      });
    },

    async deleteRun(runId) {
      const tx = db.transaction('runs', 'readwrite', { durability: 'strict' });
      const done = idbTxDone(tx);
      tx.objectStore('runs').delete(runId);
      await done;
    },

    async clearAll(phrase) {
      if (phrase !== 'CLEAR LOCAL WORKSPACE') {
        throw new Error('Confirmation phrase required to clear harness runs.');
      }
      const tx = db.transaction('runs', 'readwrite', { durability: 'strict' });
      const done = idbTxDone(tx);
      tx.objectStore('runs').clear();
      await done;
    },

    async importRun(rawRun) {
      const cloned = structuredClone(rawRun);
      if (
        cloned?.schema !== 'zebra-egm-harness-run/v1' ||
        typeof cloned.runId !== 'string' ||
        !cloned.runId ||
        typeof cloned.goal !== 'string' ||
        !Array.isArray(cloned.caseLedger) ||
        !Array.isArray(cloned.events)
      ) {
        throw new Error('Invalid harness run schema in imported bundle.');
      }
      if (!cloned.budget || typeof cloned.budget !== 'object') {
        cloned.budget = {
          maxCases: 5,
          maxGateIterations: 1,
          maxModelCalls: 12,
          modelCallsUsed: Array.isArray(cloned.llmLedger) ? cloned.llmLedger.length : 0,
          gateIterationsUsed: 0,
        };
      }
      if (!cloned.stages || typeof cloned.stages !== 'object') {
        cloned.stages = createInitialStages();
      } else {
        const defaults = createInitialStages();
        for (const st of STAGE_ORDER) {
          if (!cloned.stages[st] || typeof cloned.stages[st] !== 'object') {
            cloned.stages[st] = { ...defaults[st], status: 'SKIPPED', summary: 'Not present in earlier schema.' };
          }
        }
      }
      if (!Array.isArray(cloned.llmLedger)) {
        cloned.llmLedger = [];
      } else {
        cloned.llmLedger = cloned.llmLedger.filter(entry => isPublicBridgeRecord(entry));
      }
      if (Array.isArray(cloned.events)) {
        cloned.events = cloned.events.filter(ev => isPublicBridgeRecord(ev));
      }
      if (cloned.transcripts && typeof cloned.transcripts === 'object' && !Array.isArray(cloned.transcripts)) {
        const sanitizedTranscripts = {};
        for (const [key, rows] of Object.entries(cloned.transcripts)) {
          if (typeof key !== 'string' || !key) continue;
          sanitizedTranscripts[key] = sanitizeTranscriptRows(rows);
        }
        cloned.transcripts = sanitizedTranscripts;
      }
      if (cloned.scratchpads && typeof cloned.scratchpads === 'object' && !Array.isArray(cloned.scratchpads)) {
        const sanitizedScratchpads = {};
        for (const [key, val] of Object.entries(cloned.scratchpads)) {
          if (typeof key !== 'string' || !/^[a-z0-9][a-z0-9_-]*(?:::[A-Za-z0-9_-]+)?$/i.test(key)) continue;
          sanitizedScratchpads[key] = structuredClone(val);
        }
        cloned.scratchpads = sanitizedScratchpads;
      }
      if (cloned.meta && typeof cloned.meta === 'object' && Number.isSafeInteger(cloned.meta.followUpCallsUsed)) {
        cloned.meta.followUpCallsUsed = Math.max(0, cloned.meta.followUpCallsUsed);
      }
      if (!Array.isArray(cloned.humanReviews)) cloned.humanReviews = [];
      cloned.autoScoutTechDocs = Boolean(cloned.autoScoutTechDocs);
      const validScope = Array.isArray(cloned.productScope)
        ? cloned.productScope.filter(p => ALLOWED_PRODUCTS.includes(p))
        : [];
      cloned.productScope = validScope.length ? validScope : [...ALLOWED_PRODUCTS];
      if (!cloned.inputs || typeof cloned.inputs !== 'object') {
        cloned.inputs = { forumUrls: [], officialUrls: [], adHocQuestions: [] };
      } else {
        cloned.inputs = {
          forumUrls: Array.isArray(cloned.inputs.forumUrls) ? [...cloned.inputs.forumUrls] : [],
          officialUrls: Array.isArray(cloned.inputs.officialUrls) ? [...cloned.inputs.officialUrls] : [],
          adHocQuestions: normalizeAdHocQuestions(cloned.inputs.adHocQuestions || []),
          resolvedForumVersionsByUrl:
            cloned.inputs.resolvedForumVersionsByUrl &&
            typeof cloned.inputs.resolvedForumVersionsByUrl === 'object'
              ? structuredClone(cloned.inputs.resolvedForumVersionsByUrl)
              : {},
        };
      }
      if (!cloned.resolvedAdHocEditions || typeof cloned.resolvedAdHocEditions !== 'object') {
        cloned.resolvedAdHocEditions = {};
      }
      if (cloned.swarmSummary !== undefined) {
        cloned.swarmSummary = normalizeSwarmSummary(cloned.swarmSummary);
      }
      if (cloned.status === 'RUNNING') {
        cloned.status = 'PAUSED';
        cloned.pauseReason = cloned.pauseReason || 'IMPORTED_IN_PROGRESS_RUN';
        for (const s of Object.values(cloned.stages)) {
          if (s && (s.status === 'RUNNING' || s.status === 'IN_FLIGHT')) {
            s.status = 'PAUSED';
          }
        }
      }
      const assertTechDocsHttps = (rawUrl, label, allowUniversal = false) => {
        const eu = new URL(String(rawUrl));
        if (
          eu.protocol !== 'https:' ||
          eu.username ||
          eu.password ||
          eu.port ||
          (!allowUniversal && eu.hostname !== 'techdocs.zebra.com')
        ) {
          throw new Error(`Untrusted ${label} URL in imported run.`);
        }
      };
      for (const c of cloned.caseLedger) {
        const isCustomCase =
          c?.product === 'custom-docs' ||
          c?.reportedProduct === 'custom-docs' ||
          (Array.isArray(c?.evidence) && c.evidence.some((e) => e?.product === 'custom-docs'));
        if (c?.forum_url) {
          const rawForumUrl = String(c.forum_url);
          if (!isAdHocSourceUrl(rawForumUrl)) {
            const fu = new URL(rawForumUrl);
            if (fu.protocol !== 'https:' || fu.hostname !== 'developer.zebra.com') {
              throw new Error('Untrusted forum_url in imported run.');
            }
          }
        }
        for (const ev of c?.evidence || []) {
          if (ev?.url) assertTechDocsHttps(ev.url, 'evidence', isCustomCase || ev?.product === 'custom-docs');
        }
        if (c?.proposedRevisionDraft?.targetUrl) {
          assertTechDocsHttps(c.proposedRevisionDraft.targetUrl, 'proposedRevisionDraft.targetUrl', isCustomCase);
        }
        for (const vc of c?.verifiedClaims || []) {
          for (const cit of vc?.citations || []) {
            if (cit?.url) assertTechDocsHttps(cit.url, 'verifiedClaims.citations', isCustomCase);
          }
        }
      }
      cloned.provenance = 'IMPORTED_BUNDLE_UNAUTHENTICATED';
      const tx = db.transaction('runs', 'readwrite', { durability: 'strict' });
      const done = idbTxDone(tx);
      const store = tx.objectStore('runs');
      try {
        const existing = await idbReq(store.get(cloned.runId));
        if (!existing) {
          if ((await idbReq(store.count())) >= MAX_STORED_RUNS) {
            throw new Error('Harness run store limit reached during import.');
          }
          store.add(cloned);
        }
        await done;
        return { imported: !existing, run: existing || cloned };
      } catch (err) {
        try {
          tx.abort();
        } catch {}
        await done.catch(() => {});
        throw err;
      }
    },

    close() {
      db.close();
    },
  };
}

export async function exportWorkspaceBundle({
  officialStore,
  forumStore,
  auditStore,
  runStore,
}) {
  const [official, forum, audits, runs] = await Promise.all([
    officialStore ? officialStore.read() : { rows: [] },
    forumStore ? forumStore.read() : { rows: [] },
    auditStore ? auditStore.read() : { rows: [] },
    runStore ? runStore.listRuns() : [],
  ]);
  const payload = {
    officialReceipts: official.rows,
    forumReceipts: forum.rows,
    versionAuditReceipts: audits.rows,
    harnessRuns: runs,
  };
  const payloadSha256 = await sha256Hex(payload);
  return {
    schema: 'zebra-egm-workspace-bundle/v1',
    exportedAt: new Date().toISOString(),
    payloadSha256,
    counts: {
      officialReceipts: official.rows.length,
      forumReceipts: forum.rows.length,
      versionAuditReceipts: audits.rows.length,
      harnessRuns: runs.length,
    },
    payload,
  };
}

export async function importWorkspaceBundle(
  bundle,
  { officialStore, forumStore, auditStore, runStore }
) {
  if (
    !bundle ||
    bundle.schema !== 'zebra-egm-workspace-bundle/v1' ||
    !bundle.payload ||
    typeof bundle.payloadSha256 !== 'string'
  ) {
    throw new Error('Unsupported or malformed workspace bundle.');
  }
  const actualHash = await sha256Hex(bundle.payload);
  if (actualHash !== bundle.payloadSha256) {
    throw new Error('Workspace bundle SHA-256 integrity check failed.');
  }

  let officialImported = 0;
  let forumImported = 0;
  let auditsImported = 0;
  let runsImported = 0;

  if (auditStore && Array.isArray(bundle.payload.versionAuditReceipts)) {
    for (const r of bundle.payload.versionAuditReceipts) {
      const res = await auditStore.importReceipt(r);
      if (res.imported) auditsImported++;
    }
  }
  if (officialStore && Array.isArray(bundle.payload.officialReceipts)) {
    for (const r of bundle.payload.officialReceipts) {
      const res = await officialStore.importReceipt(r);
      if (res.imported) officialImported++;
    }
  }
  if (forumStore && Array.isArray(bundle.payload.forumReceipts)) {
    for (const r of bundle.payload.forumReceipts) {
      const res = await forumStore.importReceipt(r);
      if (res.imported) forumImported++;
    }
  }
  if (runStore && Array.isArray(bundle.payload.harnessRuns)) {
    for (const r of bundle.payload.harnessRuns) {
      const res = await runStore.importRun(r);
      if (res.imported) runsImported++;
    }
  }

  return {
    verifiedSha256: actualHash,
    imported: {
      officialReceipts: officialImported,
      forumReceipts: forumImported,
      versionAuditReceipts: auditsImported,
      harnessRuns: runsImported,
    },
  };
}
