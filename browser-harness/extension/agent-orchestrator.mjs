// 9-Role Browser-Native EGM Multi-Agent Orchestrator.
// Coordinates PLANNER → COLLECTOR → TECHDOCS_SCOUT → RETRIEVER → ANALYST → GOLDFISH_REVIEWER → QUALITY_GATE (loop) → PATTERN_ANALYST → WRITER
// with sub-stage checkpointing, Goldfish cold isolation, counterexample scanning, and Post-Writer verification.

import { normalizeForumUrl, fetchPublicForumHtml } from './forum-author-intake.mjs';
import {
  officialLocator,
  fetchOfficialHtml,
  admitOrQuarantineOfficialHtml,
} from './official-document-intake.mjs';
import { openOfficialDocumentStore } from './official-document-store.mjs';
import { openForumAuthorStore } from './forum-author-store.mjs';
import { openVersionAuditStore } from './version-audit-store.mjs';
import { openSourceStore } from './source-intake-store.mjs';
import { validateProviderConfig, invokeChatCompletion } from './llm-provider.mjs';
import {
  ALLOWED_PRODUCTS,
  ANSWERABILITY_VALUES,
  CLAIM_VERDICT_VALUES,
  DOMAIN_SKILLS,
  HUMAN_FIND_APPLY_VALUES,
  PRIMARY_THEMES,
  SLUG_TO_CANONICAL_PRODUCT,
  WRITER_ACTION_VALUES,
  buildAdHocAuthorRecords,
  buildHarnessCaseBatch,
  computeSkillCatalogDigest,
  createInertHtmlDocument,
  extractJsonPayload,
  isAdjudicableEvidence,
  normalizeAdHocQuestions,
  prepareColdCasePromptPayload,
  scanUninspectedBlocksForCounterexamples,
  synthesizeCrossCasePatterns,
  verifyCaseClaimsAgainstEvidence,
  verifyProposedRevisionDraft,
} from './domain-skills.mjs';
import {
  STAGE_ORDER,
  openHarnessRunStore,
  withExclusiveHarnessLock,
} from './harness-run-store.mjs';
import {
  createHookRunner,
  normalizeHookConfig,
  scrubSensitiveText,
} from './harness-hooks.mjs';
import { scoutOfficialDocsForForumAuthors } from './techdocs-scout.mjs';
import { createSwarmStore } from './swarm/swarm-board.mjs';
import {
  createSwarmRuntime,
  getOrCreateSharedSwarmRuntime,
} from './swarm/swarm-runtime.mjs';

const WORKSPACE_STORE_LIMIT = 250;

export function yieldMacrotask() {
  if (typeof MessageChannel === 'function') {
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        ch.port1.close();
        ch.port2.close();
        resolve();
      };
      ch.port2.postMessage(null);
    });
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function chunkArray(items, size = 5) {
  const out = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function cleanInputLines(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(x => String(x || '').trim()).filter(Boolean))];
}

const ALLOWED_CANONICAL_PRODUCTS = new Set(Object.values(SLUG_TO_CANONICAL_PRODUCT));
const RESOLVED_VERSION_RE = /^\d+(?:\.\d+){0,3}$/;

export function applyResolvedForumVersions(forumAuthors, resolvedMap = {}) {
  if (!resolvedMap || typeof resolvedMap !== 'object' || Array.isArray(resolvedMap)) {
    return forumAuthors;
  }
  const canon = u => String(u || '').split('#')[0].replace(/\/$/, '').toLowerCase();
  const normalizedMap = new Map();
  for (const [k, v] of Object.entries(resolvedMap)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) normalizedMap.set(canon(k), v);
  }
  const out = [];
  for (const author of forumAuthors) {
    const entry = normalizedMap.get(canon(author.sourceUrl));
    if (!entry) {
      out.push(author);
      continue;
    }
    if (entry.skip === true) continue;
    const rawProd = String(entry.product || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const rawVer = String(entry.version || '').trim().replace(/^v(?:ersion)?\s*/i, '');
    const product = SLUG_TO_CANONICAL_PRODUCT[rawProd]
      ? SLUG_TO_CANONICAL_PRODUCT[rawProd]
      : ALLOWED_CANONICAL_PRODUCTS.has(rawProd)
      ? rawProd
      : '';
    if (!product || !RESOLVED_VERSION_RE.test(rawVer)) {
      out.push(author);
      continue;
    }
    const version = /^\d+$/.test(rawVer) ? `${rawVer}.0` : rawVer;
    out.push({
      ...author,
      versionMentions: [{ product, version }],
      versionStatus: 'REPORTED_MENTION_REQUIRES_REVIEW',
      versionInferredUnverified: false,
    });
  }
  return out;
}

function normalizeAnalystOrColdRow(rawRow, caseItem, roleName) {
  const schemaErrors = [];
  if (!rawRow || rawRow.id !== caseItem.id) {
    schemaErrors.push('MISSING_OR_MISMATCHED_ID');
  }
  const hasValidAnswerability = ANSWERABILITY_VALUES.includes(rawRow?.answerability);
  const hasValidWriterAction = WRITER_ACTION_VALUES.includes(rawRow?.writerAction);
  const answerability = hasValidAnswerability ? rawRow.answerability : 'INSUFFICIENT';
  const writerAction = hasValidWriterAction ? rawRow.writerAction : 'INSUFFICIENT';
  if (!hasValidAnswerability) schemaErrors.push('INVALID_ANSWERABILITY');
  if (!hasValidWriterAction) schemaErrors.push('INVALID_WRITER_ACTION');

  let humanFindApply = HUMAN_FIND_APPLY_VALUES.includes(rawRow?.humanFindApply)
    ? rawRow.humanFindApply
    : 'INSUFFICIENT_EVIDENCE';
  let schemaRepairedFrom = null;
  if (!HUMAN_FIND_APPLY_VALUES.includes(rawRow?.humanFindApply)) {
    schemaErrors.push('INVALID_HUMAN_FIND_APPLY');
    if (PRIMARY_THEMES.includes(rawRow?.humanFindApply)) {
      schemaRepairedFrom = { field: 'humanFindApply', raw: rawRow.humanFindApply };
      humanFindApply = writerAction === 'NO_CHANGE' ? 'DIRECT_AND_COMPLETE' : 'INSUFFICIENT_EVIDENCE';
    }
  }

  const primaryTheme = PRIMARY_THEMES.includes(rawRow?.primaryTheme)
    ? rawRow.primaryTheme
    : writerAction === 'NO_CHANGE'
    ? 'NO_DOCUMENTATION_CHANGE_NEEDED'
    : writerAction === 'REVIEW_CANDIDATE'
    ? 'TASK_PATH_FINDABILITY'
    : 'UNRESOLVED_EVIDENCE_GAP';
  const cautiousAnswer = String(rawRow?.cautiousAnswer ?? rawRow?.answer ?? '')
    .trim()
    .slice(0, 600);
  const missingContext = String(rawRow?.missingContext ?? rawRow?.missing ?? '')
    .trim()
    .slice(0, 400);
  const counterexampleFound = Boolean(rawRow?.counterexampleFound);
  const counterexampleNote = String(rawRow?.counterexampleNote || '').trim().slice(0, 400);

  const rawClaims = Array.isArray(rawRow?.claims) ? rawRow.claims : [];
  const claims = rawClaims.slice(0, 8).map((c, idx) => ({
    id: String(c?.id || `${roleName}-${caseItem.id}-C${idx + 1}`).slice(0, 64),
    text: String(c?.text ?? c?.claim ?? '').trim().slice(0, 650),
    citations: Array.isArray(c?.citations)
      ? c.citations.slice(0, 4).map(cit => ({
          evidenceId: String(cit?.evidenceId || '').trim(),
          quote: String(cit?.quote || '').trim(),
        }))
      : [],
  }));

  const requiresClaims = answerability !== 'INSUFFICIENT' || writerAction !== 'INSUFFICIENT';
  if (requiresClaims && claims.length < 1) {
    schemaErrors.push('MISSING_CLAIMS');
  }
  const schemaValid = schemaErrors.length === 0;

  return {
    id: caseItem.id,
    role: roleName,
    schemaValid,
    schemaErrors,
    schemaRepairedFrom,
    humanFindApply,
    answerability,
    writerAction,
    primaryTheme,
    counterexampleFound,
    counterexampleNote,
    cautiousAnswer: cautiousAnswer || 'Insufficient verified evidence in supplied excerpts.',
    missingContext: missingContext || 'Exact device build, runtime configuration, or full section context.',
    claims,
  };
}

function buildDeterministicWriterOutput(run) {
  const patternSummary = run.patterns || synthesizeCrossCasePatterns(run.caseLedger, run.humanReviews);
  const executiveSummary = [
    `Evaluated ${patternSummary.totalUniqueCases} unique public Zebra forum questions under ${run.providerSnapshot.model}.`,
    `Outcome A (Pre-post Find & Apply) & Outcome B (Grounded AI Answerability): ${patternSummary.reviewCandidateCount} documentation review candidate(s), ${patternSummary.noChangeCount} sufficient-documentation negative control(s), and ${patternSummary.unresolvedCount} unresolved/context-dependent case(s).`,
    patternSummary.establishedCandidatePatterns > 0
      ? `${patternSummary.establishedCandidatePatterns} candidate cross-case theme(s) reached >=2 independent cases (pending human maintainer signoff).`
      : 'Zero cross-case patterns established (<2 independent cases converged on the same barrier theme); isolated candidates remain single-page reviews only.',
  ].join(' ');

  const caseNarratives = run.caseLedger.map(c => {
    let proposedRevisionDraft = null;
    if (c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE' && isAdjudicableEvidence(c)) {
      const exactClaim = (c.verifiedClaims || []).find(
        vc => vc.hasAdjudicableCitation ?? vc.hasExactEditionCitation
      );
      const exactCit = exactClaim?.citations?.find(
        cit => cit.valid && isAdjudicableEvidence(cit)
      );
      const ev = (c.evidence || []).find(e => e.id === exactCit?.evidenceId);
      if (exactCit && ev) {
        proposedRevisionDraft = {
          targetUrl: ev.url,
          sectionHeading: ev.sectionHeading,
          originalExcerpt: exactCit.quote,
          proposedWording: `[DRAFT — REQUIRES MAINTAINER & ENGINEERING VERIFICATION] Clarify adjacent to "${ev.sectionHeading}" (Edition ${ev.sourceEdition}): explicitly state the parameter/prerequisite/verification boundary addressed in ${c.id} (${c.missingContext}).`,
          editType: 'CLARIFICATION_NOTE_CANDIDATE',
          engineeringVerificationQuestion: `Confirm exact runtime behavior for ${c.edition} before revising "${ev.sectionHeading}": ${c.missingContext}`,
        };
      }
    }
    return {
      id: c.id,
      writerGuidance:
        c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
          ? `Review ${c.edition} section(s) for ${c.primaryTheme.replaceAll('_', ' ').toLowerCase()}; verify runtime assumptions with engineering first.`
          : c.finalDisposition === 'NO_CHANGE_CANDIDATE'
          ? 'Retain existing documentation; supplied exact-edition guidance directly addresses the question.'
          : `Withhold documentation edits until missing context is resolved: ${c.missingContext}`,
      proposedRevisionDraft,
    };
  });

  return {
    synthesizedBy: 'DETERMINISTIC_FALLBACK_SYNTHESIZER',
    executiveSummary,
    caseNarratives,
  };
}

export function createHarnessOrchestrator({
  indexedDB = globalThis.indexedDB,
  doc = createInertHtmlDocument(globalThis.document),
  locks = globalThis.navigator?.locks,
  fetchFn = globalThis.fetch,
  hooks = {},
} = {}) {
  let activeAbortController = null;
  let pauseRequested = false;
  let activeRunId = null;
  let activeSwarmRuntime = null;
  let activeSwarmId = null;
  const lastSwarmRevisionEmitted = new Map();

  async function notifyEvent(run, eventObj) {
    if (typeof hooks.onEvent === 'function') {
      await hooks.onEvent(eventObj, run);
    }
  }
  async function notifyCheckpoint(run) {
    if (typeof hooks.onCheckpoint === 'function') {
      await hooks.onCheckpoint(run);
    }
  }

  async function openStores() {
    const [officialStore, forumStore, auditStore, runStore] = await Promise.all([
      openOfficialDocumentStore(indexedDB, { limit: WORKSPACE_STORE_LIMIT }),
      openForumAuthorStore(indexedDB, { limit: WORKSPACE_STORE_LIMIT }),
      openVersionAuditStore(indexedDB, { limit: WORKSPACE_STORE_LIMIT }),
      openHarnessRunStore(indexedDB),
    ]);
    let sourceStore = null;
    try {
      sourceStore = await openSourceStore(indexedDB);
    } catch {
      sourceStore = null;
    }
    return { officialStore, forumStore, auditStore, runStore, sourceStore };
  }

  function closeStores(stores) {
    for (const s of Object.values(stores)) {
      try {
        s?.close?.();
      } catch {}
    }
  }

  async function runOrReuseLlmSubStage({
    runStore,
    runId,
    providerConfig,
    apiKey,
    consent,
    stageName,
    subStage,
    iteration,
    batchIndex,
    rolePromptKey,
    userPrompt,
    maxTokens,
    signal,
  }) {
    const current = await runStore.getRun(runId);
    const existingCompleted = current.llmLedger.find(
      x =>
        x.stageName === stageName &&
        x.subStage === subStage &&
        x.iteration === iteration &&
        x.batchIndex === batchIndex &&
        x.status === 'COMPLETED'
    );
    if (existingCompleted) {
      return {
        ok: true,
        reusedCheckpoint: true,
        content: existingCompleted.rawContent,
        model: existingCompleted.model,
        elapsedMs: existingCompleted.elapsedMs,
      };
    }

    const existingUnknown = current.llmLedger.find(
      x => x.stageName === stageName && x.status === 'OUTCOME_UNKNOWN'
    );
    if (existingUnknown) {
      throw new Error(
        `Stage ${stageName} has an unconfirmed OUTCOME_UNKNOWN request (${existingUnknown.subStage}). Confirm reset before retrying.`
      );
    }

    const callId = `${stageName}:${subStage}:it${iteration}:b${batchIndex}:${crypto.randomUUID().slice(0, 8)}`;
    const afterBegin = await runStore.beginLlmCall(runId, {
      callId,
      stageName,
      subStage,
      iteration,
      batchIndex,
      model: providerConfig.model,
      endpoint: providerConfig.baseUrl,
    });
    await notifyCheckpoint(afterBegin);

    const skill = DOMAIN_SKILLS[rolePromptKey];
    const response = await invokeChatCompletion({
      config: providerConfig,
      apiKey,
      role: subStage,
      systemPrompt: skill.systemInstruction,
      userPrompt,
      maxTokens,
      consent,
      fetchFn,
      signal,
    });

    if (response.ok) {
      const updated = await runStore.finalizeLlmCall(runId, callId, {
        status: 'COMPLETED',
        content: response.content,
        finishReason: response.finishReason,
        elapsedMs: response.elapsedMs,
        usage: response.usage,
      });
      await notifyCheckpoint(updated);
      return {
        ok: true,
        reusedCheckpoint: false,
        content: response.content,
        model: response.model,
        elapsedMs: response.elapsedMs,
      };
    }

    if (response.abortedByCaller) {
      const status = response.sentRequest ? 'CANCELLED' : 'CANCELLED_PRE_SEND';
      const updated = await runStore.finalizeLlmCall(runId, callId, {
        status,
        finishReason: 'CANCELLED',
        elapsedMs: response.elapsedMs,
        errorCode: response.errorCode,
        errorMessage: response.errorMessage,
      });
      await notifyCheckpoint(updated);
      return { ok: false, cancelled: true, errorMessage: response.errorMessage };
    }

    if (response.errorCode === 'NETWORK_OR_TIMEOUT_AFTER_SEND' && response.sentRequest) {
      const updated = await runStore.finalizeLlmCall(runId, callId, {
        status: 'OUTCOME_UNKNOWN',
        finishReason: response.finishReason,
        elapsedMs: response.elapsedMs,
        errorCode: response.errorCode,
        errorMessage: response.errorMessage,
      });
      await notifyCheckpoint(updated);
      return { ok: false, outcomeUnknown: true, errorMessage: response.errorMessage };
    }

    const updated = await runStore.finalizeLlmCall(runId, callId, {
      status: 'HTTP_FAILED',
      finishReason: response.finishReason,
      elapsedMs: response.elapsedMs,
      errorCode: response.errorCode,
      errorMessage: response.errorMessage,
    });
    await notifyCheckpoint(updated);
    return { ok: false, httpFailed: true, errorMessage: response.errorMessage };
  }

  async function executePipelineLocked({
    stores,
    runId,
    providerConfig,
    apiKey = '',
    explicitConsent = false,
    snapshotInputs = {},
    signal,
  }) {
    const { officialStore, forumStore, auditStore, runStore, sourceStore } = stores;

    let run = await runStore.mutateRun(runId, draft => {
      draft.status = 'RUNNING';
      draft.pauseReason = null;
    });
    const hookRunner = createHookRunner({
      config: run.hookConfig || {},
      initialLedger: run.hookLedger || [],
      onEntry: async (entry, stats) => {
        if (typeof hooks.onHook === 'function') {
          await hooks.onHook(entry, stats);
        }
      },
    });
    function syncHooksToDraft(draft) {
      const ser = hookRunner.serialize();
      draft.hookConfig = ser.hookConfig;
      draft.hookLedger = ser.hookLedger;
      draft.hookStats = ser.hookStats;
    }

    const scopeGate = hookRunner.fire('pre-run-scope', {
      consent: explicitConsent,
      goal: run.goal,
      adHocQuestions: run.inputs?.adHocQuestions || [],
      stage: 'PLANNER',
      iteration: run.budget?.gateIterationsUsed || 0,
    });
    if (!scopeGate.ok) {
      run = await runStore.mutateRun(runId, draft => {
        syncHooksToDraft(draft);
        draft.stages.PLANNER.status = 'FAILED';
        draft.stages.PLANNER.error = scopeGate.entry?.summary || 'Blocked by pre-run-scope hook.';
        draft.status = 'FAILED';
      });
      await notifyCheckpoint(run);
      throw new Error(scopeGate.entry?.summary || 'Blocked by pre-run-scope safety hook.');
    }
    await notifyCheckpoint(run);

    try {
    while (true) {
      run = await runStore.getRun(runId);
      if (!run) throw new Error('Active run disappeared from store.');

      if (signal?.aborted) {
        run = await runStore.mutateRun(runId, draft => {
          for (const s of Object.values(draft.stages)) {
            if (s.status === 'RUNNING' || s.status === 'IN_FLIGHT') s.status = 'PAUSED';
          }
          if (draft.status === 'RUNNING') {
            draft.status = 'PAUSED';
            draft.pauseReason = 'USER_CANCELLED';
          }
        });
        await notifyCheckpoint(run);
        return run;
      }
      if (pauseRequested) {
        run = await runStore.mutateRun(runId, draft => {
          for (const s of Object.values(draft.stages)) {
            if (s.status === 'RUNNING' || s.status === 'IN_FLIGHT') s.status = 'PAUSED';
          }
          draft.status = 'PAUSED';
          draft.pauseReason = 'USER_PAUSED';
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: draft.currentStage,
            type: 'PAUSED',
            detail: `Paused cleanly before ${draft.currentStage}.`,
          });
        });
        await notifyCheckpoint(run);
        return run;
      }

      const stage = run.currentStage;
      if (stage === 'DONE') return run;

      if (typeof hooks.beforeStage === 'function') {
        await hooks.beforeStage(stage, run);
      }

      // ==================== 1. PLANNER ====================
      if (stage === 'PLANNER') {
        const allRuns = await runStore.listRuns();
        const priorForumUrls = new Set();
        if (!run.allowRepeatRuns) {
          for (const pr of allRuns) {
            if (pr.runId === run.runId) continue;
            if (
              pr.status === 'COMPLETED_PENDING_HUMAN_REVIEW' ||
              pr.status === 'STOPPED_BUDGET_REACHED'
            ) {
              for (const c of pr.caseLedger || []) {
                if (c.forum_url) priorForumUrls.add(String(c.forum_url).replace(/\/$/, ''));
              }
            }
          }
        }

        const validForumUrls = [];
        const validOfficialUrls = [];
        const rejectedInputs = [];

        for (const rawUrl of cleanInputLines(run.inputs?.forumUrls)) {
          try {
            validForumUrls.push(normalizeForumUrl(rawUrl.split('#')[0]));
          } catch (e) {
            rejectedInputs.push({ url: rawUrl, kind: 'forum', reason: e.message });
          }
        }
        for (const rawUrl of cleanInputLines(run.inputs?.officialUrls)) {
          try {
            const loc = officialLocator(rawUrl.split('#')[0]);
            if (!run.productScope.includes(loc.product)) {
              rejectedInputs.push({
                url: rawUrl,
                kind: 'techdocs',
                reason: `Product ${loc.product} excluded by selected scope.`,
              });
            } else {
              validOfficialUrls.push(loc.url);
            }
          } catch (e) {
            rejectedInputs.push({ url: rawUrl, kind: 'techdocs', reason: e.message });
          }
        }

        const adHocQuestions = normalizeAdHocQuestions(run.inputs?.adHocQuestions || []);

        const plannerSummary = {
          validForumUrls,
          validOfficialUrls,
          adHocCount: adHocQuestions.length,
          adHocIds: adHocQuestions.map(q => q.id),
          rejectedInputs,
          priorForumUrlsExcluded: [...priorForumUrls],
          snapshotForumCount: (snapshotInputs?.forumSnapshots || []).length,
          snapshotOfficialCount: (snapshotInputs?.officialSnapshots || []).length,
        };

        run = await runStore.mutateRun(runId, draft => {
          draft.plannerSummary = plannerSummary;
          draft.stages.PLANNER.status = 'COMPLETED';
          draft.stages.PLANNER.startedAt = draft.stages.PLANNER.startedAt || new Date().toISOString();
          draft.stages.PLANNER.finishedAt = new Date().toISOString();
          draft.stages.PLANNER.summary =
            adHocQuestions.length > 0
              ? `${validForumUrls.length} forum URL(s), ${adHocQuestions.length} ad-hoc question(s), ${validOfficialUrls.length} TechDocs URL(s), ${rejectedInputs.length} rejected.`
              : `${validForumUrls.length} forum URL(s), ${validOfficialUrls.length} TechDocs URL(s), ${rejectedInputs.length} rejected.`;
          draft.currentStage = 'COLLECTOR';
          hookRunner.fire('telemetry-stage-pulse', {
            stage: 'PLANNER',
            summary: `PLANNER → ${draft.stages.PLANNER.summary}`,
            iteration: draft.budget?.gateIterationsUsed || 0,
          });
          syncHooksToDraft(draft);
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'PLANNER',
            type: 'STAGE_COMPLETED',
            detail: draft.stages.PLANNER.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('PLANNER', run);
        await yieldMacrotask();
        continue;
      }

      // ==================== 2. COLLECTOR ====================
      if (stage === 'COLLECTOR') {
        if (!doc) {
          throw new Error('DOM parser (document) required for HTML collection in COLLECTOR.');
        }
        run = await runStore.mutateRun(runId, draft => {
          draft.stages.COLLECTOR.status = 'RUNNING';
          draft.stages.COLLECTOR.startedAt =
            draft.stages.COLLECTOR.startedAt || new Date().toISOString();
        });
        await notifyCheckpoint(run);

        const collectedOfficial = [];
        const quarantinedOfficial = [];
        const collectedForum = [];
        const blockedForum = [];

        const initialDocs = await officialStore.read();
        const initialAudits = await auditStore.read();
        const conflictUrls = new Set([
          ...(initialDocs.conflicts || []).map(c => c.url),
          ...(initialAudits.conflicts || []).map(c => c.url),
        ]);

        async function admitCollectorTechDocs(html, cleanUrl, channel) {
          const intake = await admitOrQuarantineOfficialHtml({
            html,
            url: cleanUrl,
            doc,
            auditStore,
            officialStore,
          });
          if (intake.admitted) {
            collectedOfficial.push({
              url: intake.receipt.url,
              edition: intake.receipt.edition,
              channel,
            });
          } else {
            if (intake.state === 'CHANGED_SOURCE_REVIEW_REQUIRED') {
              conflictUrls.add(intake.url);
            }
            quarantinedOfficial.push({ url: intake.url, state: intake.state, channel });
          }
        }

        // 2a. Ingest verified inline snapshots if provided (e.g. Demo Pack or Archive Import)
        for (const snap of snapshotInputs?.officialSnapshots || []) {
          const cleanUrl = String(snap.url || '').split('#')[0];
          await admitCollectorTechDocs(snap.html, cleanUrl, 'verified-snapshot');
        }
        for (const snap of snapshotInputs?.forumSnapshots || []) {
          const cleanUrl = normalizeForumUrl(String(snap.url || '').split('#')[0]);
          const rec = await forumStore.append(snap.html, cleanUrl, doc);
          collectedForum.push({ url: rec.sourceUrl, title: rec.title, channel: 'verified-snapshot' });
        }

        // 2b. Live fetch Official TechDocs URLs not already ready+agreed
        const existingDocs = await officialStore.read();
        const existingAudits = await auditStore.read();
        const readyDocUrls = new Set(
          existingDocs.ready.filter(d => !conflictUrls.has(d.url)).map(d => d.url)
        );
        const agreedAuditUrls = new Set(
          existingAudits.ready
            .filter(a => a.state === 'PATH_CONTENT_VERSION_AGREE' && !conflictUrls.has(a.url))
            .map(a => a.url)
        );

        for (const url of run.plannerSummary?.validOfficialUrls || []) {
          await yieldMacrotask();
          if (signal?.aborted || pauseRequested) break;
          if (conflictUrls.has(url)) {
            quarantinedOfficial.push({
              url,
              state: 'CHANGED_SOURCE_REVIEW_REQUIRED',
              channel: 'local-cache',
            });
            continue;
          }
          if (readyDocUrls.has(url) && agreedAuditUrls.has(url)) {
            collectedOfficial.push({ url, channel: 'local-cache' });
            continue;
          }
          try {
            const originGate = hookRunner.fire('pre-fetch-origin', {
              stage: 'COLLECTOR',
              url,
              allowedOriginCheck: url.startsWith('https://techdocs.zebra.com/'),
            });
            if (!originGate.ok) {
              quarantinedOfficial.push({ url, state: 'ORIGIN_BLOCKED_BY_HOOK', channel: 'hook-guard' });
              continue;
            }
            const fetched = await fetchOfficialHtml(url, { fetchFn, signal });
            const scrubRes = scrubSensitiveText(fetched.html);
            if (scrubRes.redactions > 0) {
              hookRunner.fire('post-fetch-scrub', {
                stage: 'COLLECTOR',
                scrubbedCount: scrubRes.redactions,
                summary: `Redacted ${scrubRes.redactions} pattern(s) on ${url}`,
              });
            }
            await admitCollectorTechDocs(fetched.html, fetched.url, 'live-fetch');
          } catch (err) {
            if (signal?.aborted) break;
            const msg = String(err?.message || 'TechDocs fetch failed').slice(0, 160);
            if (/workspace limit reached/i.test(msg)) {
              quarantinedOfficial.push({ url, state: 'WORKSPACE_LIMIT_REACHED', error: msg });
              break;
            }
            quarantinedOfficial.push({
              url,
              state: 'LIVE_FETCH_FAILED',
              error: msg,
            });
          }
        }

        // 2c. Live fetch Public Forum URLs not already in ForumAuthorStore
        const existingForum = await forumStore.read();
        const readyForumUrls = new Set(existingForum.ready.map(f => f.sourceUrl));

        for (const url of run.plannerSummary?.validForumUrls || []) {
          await yieldMacrotask();
          if (signal?.aborted || pauseRequested) break;
          if (readyForumUrls.has(url)) {
            collectedForum.push({ url, channel: 'local-cache' });
            continue;
          }
          try {
            const originGate = hookRunner.fire('pre-fetch-origin', {
              stage: 'COLLECTOR',
              url,
              allowedOriginCheck: url.startsWith('https://developer.zebra.com/'),
            });
            if (!originGate.ok) {
              blockedForum.push({ url, reason: 'ORIGIN_BLOCKED_BY_HOOK', guidance: 'Blocked by pre-fetch-origin hook.' });
              continue;
            }
            const fetched = await fetchPublicForumHtml(url, { fetchFn, signal });
            const scrubRes = scrubSensitiveText(fetched.html);
            if (scrubRes.redactions > 0) {
              hookRunner.fire('post-fetch-scrub', {
                stage: 'COLLECTOR',
                scrubbedCount: scrubRes.redactions,
                summary: `Redacted ${scrubRes.redactions} sensitive token(s) on forum fetch`,
              });
            }
            const rec = await forumStore.append(fetched.html, fetched.url, doc);
            collectedForum.push({ url: rec.sourceUrl, title: rec.title, channel: 'live-fetch' });
          } catch (err) {
            if (signal?.aborted) break;
            let recoveredViaOpenTab = false;
            if (typeof hooks.captureOpenForumByUrl === 'function') {
              try {
                const tabSnap = await hooks.captureOpenForumByUrl(url);
                if (tabSnap && typeof tabSnap.html === 'string' && tabSnap.html.trim()) {
                  const scrubRes = scrubSensitiveText(tabSnap.html);
                  if (scrubRes.redactions > 0) {
                    hookRunner.fire('post-fetch-scrub', {
                      stage: 'COLLECTOR',
                      scrubbedCount: scrubRes.redactions,
                      summary: `Redacted ${scrubRes.redactions} sensitive token(s) on open-tab WAF fallback`,
                    });
                  }
                  const rec = await forumStore.append(scrubRes.cleaned, tabSnap.url || url, doc);
                  collectedForum.push({
                    url: rec.sourceUrl,
                    title: rec.title,
                    channel: 'open-tab-waf-fallback',
                  });
                  recoveredViaOpenTab = true;
                }
              } catch {
                // Fall through to blockedForum pause guidance
              }
            }
            if (!recoveredViaOpenTab) {
              blockedForum.push({
                url,
                reason: 'LIVE_FETCH_HTTP_403_OR_UNAVAILABLE',
                guidance:
                  'Open this forum topic in a Chrome tab and click "Capture Open Forum Tab", or import a verified author-only snapshot.',
                detail: String(err?.message || 'Forum fetch blocked').slice(0, 160),
              });
            }
          }
        }

        if (signal?.aborted || pauseRequested) {
          continue;
        }

        // 2d. Build scrubbed ad-hoc L1 question records (kept strictly out of ForumAuthorStore)
        const adHocQuestions = run.inputs?.adHocQuestions || [];
        const adHocAuthors = adHocQuestions.length
          ? await buildAdHocAuthorRecords(adHocQuestions, { scrubFn: scrubSensitiveText })
          : [];
        const adHocRedactions = adHocAuthors.reduce((sum, a) => sum + Number(a.redactions || 0), 0);
        if (adHocRedactions > 0) {
          hookRunner.fire('post-fetch-scrub', {
            stage: 'COLLECTOR',
            sourceKind: 'ad-hoc',
            scrubbedCount: adHocRedactions,
            summary: `Redacted ${adHocRedactions} sensitive pattern(s) across ${adHocAuthors.length} ad-hoc L1 question(s).`,
          });
        }

        const finalForumState = await forumStore.read();
        const explicitForumInputs = cleanInputLines(run.inputs?.forumUrls);
        const requestedForumSet = new Set(run.plannerSummary?.validForumUrls || []);
        const adHocOnly =
          explicitForumInputs.length === 0 &&
          adHocAuthors.length > 0 &&
          (run.plannerSummary?.snapshotForumCount || 0) === 0;
        const forumReadyInScope = adHocOnly
          ? []
          : explicitForumInputs.length > 0
          ? finalForumState.ready.filter(a => requestedForumSet.has(a.sourceUrl))
          : finalForumState.ready;
        const totalReadyInScope = forumReadyInScope.length + adHocAuthors.length;

        const collectorSummary = {
          collectedOfficial,
          quarantinedOfficial,
          collectedForum,
          collectedAdHoc: adHocAuthors.map(a => ({
            id: a.adHocId,
            url: a.sourceUrl,
            title: a.title,
            product: a.productSlug,
            versionStatus: a.versionStatus,
          })),
          blockedForum,
          totalWorkspaceForumReady: finalForumState.ready.length,
          readyInRunScope: totalReadyInScope,
        };

        if (totalReadyInScope === 0) {
          hookRunner.fire('post-fetch-scrub', {
            stage: 'COLLECTOR',
            scrubbedCount: 0,
            summary: 'Collector paused prior to downstream stages (awaiting forum source capture).',
          });
          run = await runStore.mutateRun(runId, draft => {
            syncHooksToDraft(draft);
            draft.collectorSummary = collectorSummary;
            draft.stages.COLLECTOR.status = 'PAUSED';
            draft.stages.COLLECTOR.summary =
              blockedForum.length > 0
                ? `Live forum fetch blocked (${blockedForum.length} URL(s), e.g. HTTP 403 WAF). Use "Capture Open Forum Tab" or "Load Public Pack" then Resume.`
                : 'Zero in-scope forum questions ready. Check rejected URLs, capture an open tab, or load the Verified Public Pack.';
            draft.status = 'PAUSED';
            draft.pauseReason = 'NEEDS_TAB_CAPTURE_OR_SNAPSHOT';
            draft.events.push({
              seq: draft.events.length + 1,
              time: new Date().toISOString(),
              stage: 'COLLECTOR',
              type: 'PAUSED_FOR_SOURCE_CAPTURE',
              detail: draft.stages.COLLECTOR.summary,
            });
          });
          await notifyCheckpoint(run);
          return run;
        }

        hookRunner.fire('post-fetch-scrub', {
          stage: 'COLLECTOR',
          sourceKind: adHocOnly ? 'ad-hoc' : undefined,
          scrubbedCount: 0,
          summary: `Verified ${forumReadyInScope.length} scrubbed forum author slice(s), ${adHocAuthors.length} ad-hoc L1 question(s), & ${collectedOfficial.length} official doc(s).`,
        });
        run = await runStore.mutateRun(runId, draft => {
          draft.collectorSummary = collectorSummary;
          draft.stages.COLLECTOR.status = 'COMPLETED';
          draft.stages.COLLECTOR.error = null;
          draft.stages.COLLECTOR.startedAt = draft.stages.COLLECTOR.startedAt || new Date().toISOString();
          draft.stages.COLLECTOR.finishedAt = new Date().toISOString();
          draft.stages.COLLECTOR.summary = `Ready in-scope questions: ${totalReadyInScope} (${forumReadyInScope.length} forum, ${adHocAuthors.length} ad-hoc); TechDocs admitted: ${collectedOfficial.length}; Quarantined/blocked: ${quarantinedOfficial.length + blockedForum.length}.`;
          draft.currentStage = 'TECHDOCS_SCOUT';
          hookRunner.fire('telemetry-stage-pulse', {
            stage: 'COLLECTOR',
            summary: draft.stages.COLLECTOR.summary,
            iteration: draft.budget?.gateIterationsUsed || 0,
          });
          syncHooksToDraft(draft);
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'COLLECTOR',
            type: 'STAGE_COMPLETED',
            detail: draft.stages.COLLECTOR.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('COLLECTOR', run);
        await yieldMacrotask();
        continue;
      }

      // ==================== 2.5 TECHDOCS_SCOUT (Autonomous Zero-URL Discovery) ====================
      if (stage === 'TECHDOCS_SCOUT') {
        if (!doc) {
          throw new Error('DOM parser (document) required for TECHDOCS_SCOUT.');
        }
        if (run.autoScoutTechDocs === false) {
          run = await runStore.mutateRun(runId, draft => {
            draft.stages.TECHDOCS_SCOUT.status = 'SKIPPED';
            draft.stages.TECHDOCS_SCOUT.summary = 'Autonomous TechDocs Scout disabled for this run.';
            draft.currentStage = 'RETRIEVER';
            draft.events.push({
              seq: draft.events.length + 1,
              time: new Date().toISOString(),
              stage: 'TECHDOCS_SCOUT',
              type: 'STAGE_SKIPPED',
              detail: draft.stages.TECHDOCS_SCOUT.summary,
            });
          });
          await notifyCheckpoint(run);
          if (typeof hooks.afterStage === 'function') await hooks.afterStage('TECHDOCS_SCOUT', run);
          continue;
        }

        const forceRescout = Boolean(run.forceRescout);
        run = await runStore.mutateRun(runId, draft => {
          draft.stages.TECHDOCS_SCOUT.status = 'RUNNING';
          draft.stages.TECHDOCS_SCOUT.startedAt =
            draft.stages.TECHDOCS_SCOUT.startedAt || new Date().toISOString();
        });
        await notifyCheckpoint(run);

        const forumState = await forumStore.read();
        const explicitForumInputs = cleanInputLines(run.inputs?.forumUrls);
        const requestedForumSet = new Set(run.plannerSummary?.validForumUrls || []);
        const priorExcluded = new Set(run.plannerSummary?.priorForumUrlsExcluded || []);
        const adHocQuestions = run.inputs?.adHocQuestions || [];
        const adHocAuthors = adHocQuestions.length
          ? await buildAdHocAuthorRecords(adHocQuestions, {
              scrubFn: scrubSensitiveText,
              resolvedAdHocEditions: run.resolvedAdHocEditions || {},
            })
          : [];
        const adHocOnly =
          explicitForumInputs.length === 0 &&
          adHocAuthors.length > 0 &&
          (run.plannerSummary?.snapshotForumCount || 0) === 0;
        const forumCandidateAuthorsRaw = adHocOnly
          ? []
          : explicitForumInputs.length > 0
          ? forumState.ready.filter(a => requestedForumSet.has(a.sourceUrl))
          : forumState.ready;
        const forumCandidateAuthors = applyResolvedForumVersions(
          forumCandidateAuthorsRaw,
          run.inputs?.resolvedForumVersionsByUrl || {}
        );
        const candidateAuthors = [...forumCandidateAuthors, ...adHocAuthors]
          .filter(a => !priorExcluded.has(String(a.sourceUrl || '').replace(/\/$/, '')))
          .slice(0, run.budget.maxCases);

        const followupEntries = Object.entries(run.scoutFollowupByForumUrl || {});
        const followupTermsByForumUrl =
          followupEntries.length > 0 ? new Map(followupEntries) : null;

        const scoutRes = await scoutOfficialDocsForForumAuthors({
          authors: candidateAuthors,
          productScope: run.productScope,
          officialStore,
          auditStore,
          doc,
          fetchFn,
          signal,
          isPauseRequested: () => pauseRequested,
          maxDocsPerCase: 3,
          maxTotalFetches: Math.min(56, Math.max(24, candidateAuthors.length * 7)),
          followupTermsByForumUrl,
          forceRescout,
        });

        if (signal?.aborted || pauseRequested) {
          continue;
        }

        run = await runStore.mutateRun(runId, draft => {
          draft.scoutSummary = scoutRes;
          draft.resolvedAdHocEditions = {
            ...(draft.resolvedAdHocEditions || {}),
            ...(scoutRes.resolvedAdHocEditions || {}),
          };
          draft.scoutFollowupByForumUrl = null;
          draft.forceRescout = false;
          draft.stages.TECHDOCS_SCOUT.status = 'COMPLETED';
          draft.stages.TECHDOCS_SCOUT.error = null;
          draft.stages.TECHDOCS_SCOUT.startedAt =
            draft.stages.TECHDOCS_SCOUT.startedAt || new Date().toISOString();
          draft.stages.TECHDOCS_SCOUT.finishedAt = new Date().toISOString();
          draft.stages.TECHDOCS_SCOUT.summary =
            scoutRes.totalNetworkFetches === 0
              ? `All ${scoutRes.skippedCoveredAuthors} case(s) covered by local version-verified TechDocs (0 live hub crawls needed).`
              : `Auto-discovered ${scoutRes.admittedDocs.length} version-agreed TechDocs page(s) across ${scoutRes.hubsCrawled.length} edition hub(s) (${scoutRes.quarantinedDocs.length} quarantined).`;
          draft.currentStage = 'RETRIEVER';
          hookRunner.fire('telemetry-stage-pulse', {
            stage: 'TECHDOCS_SCOUT',
            summary: draft.stages.TECHDOCS_SCOUT.summary,
            iteration: draft.budget?.gateIterationsUsed || 0,
          });
          syncHooksToDraft(draft);
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'TECHDOCS_SCOUT',
            type: 'STAGE_COMPLETED',
            detail: draft.stages.TECHDOCS_SCOUT.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('TECHDOCS_SCOUT', run);
        await yieldMacrotask();
        continue;
      }

      // ==================== 3. RETRIEVER ====================
      if (stage === 'RETRIEVER') {
        const [forumState, officialState, auditState, contractState] = await Promise.all([
          forumStore.read(),
          officialStore.read(),
          auditStore.read(),
          sourceStore ? sourceStore.read() : { ready: [] },
        ]);

        // Never silently substitute unrequested cached forum topics when user specified forumUrls or ad-hoc triage!
        const explicitForumInputs = cleanInputLines(run.inputs?.forumUrls);
        const requestedForumSet = new Set(run.plannerSummary?.validForumUrls || []);
        const adHocQuestions = run.inputs?.adHocQuestions || [];
        const adHocAuthors = adHocQuestions.length
          ? await buildAdHocAuthorRecords(adHocQuestions, {
              scrubFn: scrubSensitiveText,
              resolvedAdHocEditions: run.resolvedAdHocEditions || {},
            })
          : [];
        const adHocOnly =
          explicitForumInputs.length === 0 &&
          adHocAuthors.length > 0 &&
          (run.plannerSummary?.snapshotForumCount || 0) === 0;
        const forumCandidateAuthorsRaw = adHocOnly
          ? []
          : explicitForumInputs.length > 0
          ? forumState.ready.filter(a => requestedForumSet.has(a.sourceUrl))
          : forumState.ready;
        const forumCandidateAuthors = applyResolvedForumVersions(
          forumCandidateAuthorsRaw,
          run.inputs?.resolvedForumVersionsByUrl || {}
        );
        const candidateAuthors = [...forumCandidateAuthors, ...adHocAuthors];

        const iteration = run.budget.gateIterationsUsed;
        const priorBatchByCaseId = new Map((run.batch || []).map(c => [c.id, c]));
        const targetedTermsMap = new Map(
          Object.entries(run.targetedTermsByCaseId || {})
        );

        const built = await buildHarnessCaseBatch(
          candidateAuthors,
          contractState.ready || [],
          officialState.ready || [],
          auditState,
          {
            productScope: run.productScope,
            maxCases: run.budget.maxCases,
            excludeForumUrls: new Set(run.plannerSummary?.priorForumUrlsExcluded || []),
            iteration,
            priorBatchByCaseId,
            targetedTermsByCaseId: targetedTermsMap,
          }
        );

        if (built.batch.length === 0) {
          hookRunner.fire('post-retrieve-coverage', {
            stage: 'RETRIEVER',
            ok: false,
            iteration,
            summary: `0 routable cases with version-matched TechDocs (${built.skipped.length} skipped).`,
          });
          hookRunner.fire('stop-finalize-pack', {
            stage: 'RETRIEVER',
            ok: false,
            summary: 'Stopped cleanly due to insufficient exact-edition evidence.',
          });
          run = await runStore.mutateRun(runId, draft => {
            draft.batch = [];
            draft.skippedCases = built.skipped;
            draft.stages.RETRIEVER.status = 'COMPLETED';
            draft.stages.RETRIEVER.startedAt = draft.stages.RETRIEVER.startedAt || new Date().toISOString();
            draft.stages.RETRIEVER.finishedAt = new Date().toISOString();
            draft.stages.RETRIEVER.summary = `0 routable cases with matching version-verified TechDocs (${built.skipped.length} skipped).`;
            for (const rem of ['ANALYST', 'GOLDFISH_REVIEWER', 'QUALITY_GATE', 'PATTERN_ANALYST', 'WRITER']) {
              draft.stages[rem].status = 'SKIPPED';
              draft.stages[rem].summary = 'Skipped: no version-matched evidence batch.';
            }
            draft.patterns = synthesizeCrossCasePatterns([], []);
            draft.writerReport = buildDeterministicWriterOutput(draft);
            draft.status = 'STOPPED_INSUFFICIENT_EVIDENCE';
            draft.currentStage = 'DONE';
            syncHooksToDraft(draft);
            draft.events.push({
              seq: draft.events.length + 1,
              time: new Date().toISOString(),
              stage: 'RETRIEVER',
              type: 'STOPPED_INSUFFICIENT_EVIDENCE',
              detail: draft.stages.RETRIEVER.summary,
            });
          });
          await notifyCheckpoint(run);
          return run;
        }

        const totalEv = built.batch.reduce((n, c) => n + c.evidence.length, 0);
        hookRunner.fire('post-retrieve-coverage', {
          stage: 'RETRIEVER',
          ok: totalEv > 0,
          iteration,
          summary: `Coverage verified: ${built.batch.length} case(s) with ${totalEv} bounded exact-edition excerpt(s).`,
        });
        run = await runStore.mutateRun(runId, draft => {
          draft.batch = built.batch;
          draft.skippedCases = built.skipped;
          draft.stages.RETRIEVER.status = 'COMPLETED';
          draft.stages.RETRIEVER.startedAt = draft.stages.RETRIEVER.startedAt || new Date().toISOString();
          draft.stages.RETRIEVER.finishedAt = new Date().toISOString();
          draft.stages.RETRIEVER.summary = `Iteration ${iteration}: prepared ${built.batch.length} case(s) with ${totalEv} bounded evidence excerpt(s).`;
          draft.currentStage = 'ANALYST';
          hookRunner.fire('telemetry-stage-pulse', {
            stage: 'RETRIEVER',
            summary: draft.stages.RETRIEVER.summary,
            iteration,
          });
          syncHooksToDraft(draft);
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'RETRIEVER',
            type: 'STAGE_COMPLETED',
            detail: draft.stages.RETRIEVER.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('RETRIEVER', run);
        await yieldMacrotask();
        continue;
      }

      // ==================== 4. ANALYST ====================
      if (stage === 'ANALYST') {
        if (explicitConsent !== true) {
          throw new Error('Explicit public-data consent is required before running LLM stages.');
        }
        const iteration = run.budget.gateIterationsUsed;
        const groundedPreCount = run.batch.filter(c => c.question && (c.evidence?.length || 0) > 0).length;
        hookRunner.fire('pre-analyst-quote', {
          stage: 'ANALYST',
          iteration,
          ok: groundedPreCount > 0,
          summary: `Preflight grounded ${groundedPreCount}/${run.batch.length} case(s) with exact-edition excerpts before ANALYST inference.`,
        });
        const chunks = chunkArray(run.batch, 5);
        const analystOutputs = {};

        for (let bIdx = 0; bIdx < chunks.length; bIdx++) {
          await yieldMacrotask();
          if (signal?.aborted || pauseRequested) break;
          const chunk = chunks[bIdx];
          const payload = prepareColdCasePromptPayload(chunk);
          const userPrompt =
            `Input Cases JSON: ${JSON.stringify(payload)}\n\n` +
            `Return ONLY a JSON array with exactly ${chunk.length} object(s), one per input case id, matching this exact schema:\n` +
            `- "humanFindApply" allowed values ONLY: [DIRECT_AND_COMPLETE, FRAGMENTED_MULTI_PAGE, TERMINOLOGY_OR_CONTRACT_CONFLICT, APPLICABILITY_UNCLEAR, INSUFFICIENT_EVIDENCE] (Do NOT put primaryTheme values like STATE_TROUBLESHOOTING_VERIFICATION in humanFindApply.)\n` +
            `- "primaryTheme" allowed values ONLY: [TASK_PATH_FINDABILITY, CONTRACT_TERMINOLOGY_CONSISTENCY, VERSION_APPLICABILITY_BOUNDARY, STATE_TROUBLESHOOTING_VERIFICATION, NO_DOCUMENTATION_CHANGE_NEEDED, UNRESOLVED_EVIDENCE_GAP]\n` +
            `[{"id":"<caseId>","humanFindApply":"DIRECT_AND_COMPLETE|FRAGMENTED_MULTI_PAGE|TERMINOLOGY_OR_CONTRACT_CONFLICT|APPLICABILITY_UNCLEAR|INSUFFICIENT_EVIDENCE","answerability":"COMPLETE|PARTIAL|INSUFFICIENT","writerAction":"REVIEW_CANDIDATE|NO_CHANGE|INSUFFICIENT","primaryTheme":"TASK_PATH_FINDABILITY|CONTRACT_TERMINOLOGY_CONSISTENCY|VERSION_APPLICABILITY_BOUNDARY|STATE_TROUBLESHOOTING_VERIFICATION|NO_DOCUMENTATION_CHANGE_NEEDED|UNRESOLVED_EVIDENCE_GAP","cautiousAnswer":"<=60 words","missingContext":"<=30 words","claims":[{"id":"C1","text":"atomic factual statement","citations":[{"evidenceId":"E1","quote":"exact contiguous verbatim quote >=16 chars and >=3 words from facts"}]}]}]`;

          const res = await runOrReuseLlmSubStage({
            runStore,
            runId,
            providerConfig,
            apiKey,
            consent: explicitConsent,
            stageName: 'ANALYST',
            subStage: '4_ANALYST_ASSESSMENT',
            iteration,
            batchIndex: bIdx,
            rolePromptKey: 'ANALYST',
            userPrompt,
            maxTokens: Math.min(providerConfig.maxTokens, 3200),
            signal,
          });

          if (!res.ok) {
            if (res.cancelled || res.outcomeUnknown) return runStore.getRun(runId);
            run = await runStore.mutateRun(runId, draft => {
              draft.stages.ANALYST.status = 'FAILED';
              draft.status = 'FAILED';
            });
            await notifyCheckpoint(run);
            return run;
          }

          let parsedRows = [];
          try {
            const extracted = extractJsonPayload(res.content);
            parsedRows = Array.isArray(extracted) ? extracted : [extracted];
          } catch {
            parsedRows = [];
          }
          for (const caseItem of chunk) {
            const match = parsedRows.find(r => r?.id === caseItem.id) || null;
            analystOutputs[caseItem.id] = normalizeAnalystOrColdRow(match, caseItem, 'ANALYST');
          }
        }

        if (signal?.aborted || pauseRequested) continue;

        run = await runStore.mutateRun(runId, draft => {
          draft.stages.ANALYST.status = 'COMPLETED';
          draft.stages.ANALYST.error = null;
          draft.stages.ANALYST.finishedAt = new Date().toISOString();
          draft.stages.ANALYST.outputs = analystOutputs;
          draft.stages.ANALYST.summary = `Assessed ${Object.keys(analystOutputs).length} case(s) (Outcome A & Outcome B).`;
          draft.currentStage = 'GOLDFISH_REVIEWER';
          hookRunner.fire('telemetry-stage-pulse', {
            stage: 'ANALYST',
            summary: draft.stages.ANALYST.summary,
            iteration,
          });
          syncHooksToDraft(draft);
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'ANALYST',
            type: 'STAGE_COMPLETED',
            detail: draft.stages.ANALYST.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('ANALYST', run);
        await yieldMacrotask();
        continue;
      }

      // ==================== 5. GOLDFISH_REVIEWER (Stateless Cold 5A + 5B) ====================
      if (stage === 'GOLDFISH_REVIEWER') {
        const iteration = run.budget.gateIterationsUsed;
        const groundedPreCount = run.batch.filter(c => c.question && (c.evidence?.length || 0) > 0).length;
        hookRunner.fire('pre-analyst-quote', {
          stage: 'ANALYST',
          iteration,
          ok: groundedPreCount > 0,
          summary: `Preflight grounded ${groundedPreCount}/${run.batch.length} case(s) with exact-edition excerpts before ANALYST inference.`,
        });
        const chunks = chunkArray(run.batch, 5);
        const coldOutputs = {};
        const criticOutputs = {};

        // Stage 5A: Stateless Cold Verdict (physically zero ANALYST context!)
        for (let bIdx = 0; bIdx < chunks.length; bIdx++) {
          await yieldMacrotask();
          if (signal?.aborted || pauseRequested) break;
          const chunk = chunks[bIdx];
          const coldPayload = prepareColdCasePromptPayload(chunk);
          const coldPrompt =
            `Frozen Public Case Input JSON (stateless cold review — zero prior verdicts supplied): ${JSON.stringify(coldPayload)}\n\n` +
            `Return ONLY a JSON array with ${chunk.length} object(s), one per input case id:\n` +
            `- "humanFindApply" allowed values ONLY: [DIRECT_AND_COMPLETE, FRAGMENTED_MULTI_PAGE, TERMINOLOGY_OR_CONTRACT_CONFLICT, APPLICABILITY_UNCLEAR, INSUFFICIENT_EVIDENCE] (Do NOT put primaryTheme values like STATE_TROUBLESHOOTING_VERIFICATION in humanFindApply.)\n` +
            `- "primaryTheme" allowed values ONLY: [TASK_PATH_FINDABILITY, CONTRACT_TERMINOLOGY_CONSISTENCY, VERSION_APPLICABILITY_BOUNDARY, STATE_TROUBLESHOOTING_VERIFICATION, NO_DOCUMENTATION_CHANGE_NEEDED, UNRESOLVED_EVIDENCE_GAP]\n` +
            `- "counterexampleFound": set true ONLY when an exact-edition quoted passage REFUTES the proposed documentation defect (meaning the guide already clearly answers the question with zero ambiguity or mismatch). NEVER set true to restate the defect, confirm a button/casing/wording mismatch, or note that syntax details are sparse.\n` +
            `[{"id":"<caseId>","humanFindApply":"DIRECT_AND_COMPLETE|FRAGMENTED_MULTI_PAGE|TERMINOLOGY_OR_CONTRACT_CONFLICT|APPLICABILITY_UNCLEAR|INSUFFICIENT_EVIDENCE","answerability":"COMPLETE|PARTIAL|INSUFFICIENT","writerAction":"REVIEW_CANDIDATE|NO_CHANGE|INSUFFICIENT","primaryTheme":"TASK_PATH_FINDABILITY|CONTRACT_TERMINOLOGY_CONSISTENCY|VERSION_APPLICABILITY_BOUNDARY|STATE_TROUBLESHOOTING_VERIFICATION|NO_DOCUMENTATION_CHANGE_NEEDED|UNRESOLVED_EVIDENCE_GAP","counterexampleFound":false,"counterexampleNote":"","cautiousAnswer":"<=60 words","missingContext":"<=30 words","claims":[{"id":"G1","text":"atomic factual statement","citations":[{"evidenceId":"E1","quote":"exact contiguous verbatim quote >=16 chars and >=3 words from facts"}]}]}]`;

          const res5A = await runOrReuseLlmSubStage({
            runStore,
            runId,
            providerConfig,
            apiKey,
            consent: explicitConsent,
            stageName: 'GOLDFISH_REVIEWER',
            subStage: '5A_COLD_VERDICT',
            iteration,
            batchIndex: bIdx,
            rolePromptKey: 'GOLDFISH_REVIEWER',
            userPrompt: coldPrompt,
            maxTokens: Math.min(providerConfig.maxTokens, 3200),
            signal,
          });

          if (!res5A.ok) {
            if (res5A.cancelled || res5A.outcomeUnknown) return runStore.getRun(runId);
            run = await runStore.mutateRun(runId, draft => {
              draft.stages.GOLDFISH_REVIEWER.status = 'FAILED';
              draft.status = 'FAILED';
            });
            await notifyCheckpoint(run);
            return run;
          }

          let parsedRows = [];
          try {
            const extracted = extractJsonPayload(res5A.content);
            parsedRows = Array.isArray(extracted) ? extracted : [extracted];
          } catch {
            parsedRows = [];
          }
          for (const caseItem of chunk) {
            const match = parsedRows.find(r => r?.id === caseItem.id) || null;
            coldOutputs[caseItem.id] = normalizeAnalystOrColdRow(
              match,
              caseItem,
              'GOLDFISH_REVIEWER'
            );
          }

          // Stage 5B: Neutral Stateless Claim Critic (if budget allows while keeping 1 call for WRITER)
          const latestRun = await runStore.getRun(runId);
          const alreadyHas5B = latestRun.llmLedger.some(
            x =>
              x.stageName === 'GOLDFISH_REVIEWER' &&
              x.subStage === '5B_CLAIM_CRITIC' &&
              x.iteration === iteration &&
              x.batchIndex === bIdx &&
              x.status === 'COMPLETED'
          );
          const remaining5A = chunks.length - 1 - bIdx;
          const canAfford5B =
            alreadyHas5B ||
            latestRun.budget.modelCallsUsed + remaining5A + 1 < latestRun.budget.maxModelCalls;

          if (canAfford5B) {
            const neutralBatch = chunk.map(caseItem => {
              const aClaims = latestRun.stages.ANALYST?.outputs?.[caseItem.id]?.claims || [];
              const gClaims = coldOutputs[caseItem.id]?.claims || [];
              const deduped = [];
              const seenText = new Set();
              for (const cl of [...gClaims, ...aClaims]) {
                const key = cl.text.toLowerCase();
                if (!cl.text || seenText.has(key)) continue;
                seenText.add(key);
                deduped.push({
                  neutralId: `N${deduped.length + 1}`,
                  statement: cl.text,
                });
              }
              return {
                id: caseItem.id,
                edition: caseItem.edition,
                evidence: caseItem.evidence.map(e => ({
                  id: e.id,
                  sourceScope: e.sourceScope,
                  truncated: Boolean(e.truncated),
                  facts: e.facts,
                })),
                statements: deduped,
              };
            });

            if (neutralBatch.some(nb => nb.statements.length > 0)) {
              const prompt5B =
                `Neutralized Statements & Excerpts JSON: ${JSON.stringify(neutralBatch)}\n\n` +
                `Return ONLY a JSON array: [{"id":"<caseId>","judgments":[{"neutralId":"N1","verdict":"SUPPORTED|CONTRADICTED|UNKNOWN","reason":"<=200 chars","citations":[{"evidenceId":"E1","quote":"exact verbatim quote >=16 chars"}]}]}]`;

              const res5B = await runOrReuseLlmSubStage({
                runStore,
                runId,
                providerConfig,
                apiKey,
                consent: explicitConsent,
                stageName: 'GOLDFISH_REVIEWER',
                subStage: '5B_CLAIM_CRITIC',
                iteration,
                batchIndex: bIdx,
                rolePromptKey: 'CLAIM_CRITIC',
                userPrompt: prompt5B,
                maxTokens: Math.min(providerConfig.maxTokens, 2800),
                signal,
              });

              if (!res5B.ok && (res5B.cancelled || res5B.outcomeUnknown)) {
                return runStore.getRun(runId);
              }
              if (res5B.ok) {
                try {
                  const arr = extractJsonPayload(res5B.content);
                  const list = Array.isArray(arr) ? arr : [arr];
                  for (const nb of neutralBatch) {
                    const row = list.find(x => x?.id === nb.id);
                    const byText = {};
                    for (const st of nb.statements) {
                      const j = (row?.judgments || []).find(jj => jj?.neutralId === st.neutralId);
                      byText[st.statement.toLowerCase()] = {
                        verdict: CLAIM_VERDICT_VALUES.includes(j?.verdict) ? j.verdict : 'UNKNOWN',
                        reason: String(j?.reason || '').slice(0, 240),
                        citations: Array.isArray(j?.citations) ? j.citations : [],
                      };
                    }
                    criticOutputs[nb.id] = byText;
                  }
                } catch {
                  // Deterministic fallback in QUALITY_GATE handles unparsed critic outputs conservatively
                }
              }
            }
          }
        }

        if (signal?.aborted || pauseRequested) continue;

        const counterCount = Object.values(coldOutputs).filter(x => x.counterexampleFound).length;
        hookRunner.fire('post-critic-integrity', {
          stage: 'GOLDFISH_REVIEWER',
          iteration,
          status: counterCount > 0 ? 'warn' : 'pass',
          summary: `Stateless Goldfish & Claim Critic checked ${Object.keys(coldOutputs).length} case(s); counterexamples: ${counterCount}.`,
        });
        run = await runStore.mutateRun(runId, draft => {
          draft.stages.GOLDFISH_REVIEWER.status = 'COMPLETED';
          draft.stages.GOLDFISH_REVIEWER.error = null;
          draft.stages.GOLDFISH_REVIEWER.finishedAt = new Date().toISOString();
          draft.stages.GOLDFISH_REVIEWER.outputs = coldOutputs;
          draft.stages.GOLDFISH_REVIEWER.criticOutputs = criticOutputs;
          draft.stages.GOLDFISH_REVIEWER.summary = `Cold-reviewed ${Object.keys(coldOutputs).length} case(s); counterexamples flagged: ${counterCount}.`;
          draft.currentStage = 'QUALITY_GATE';
          hookRunner.fire('telemetry-stage-pulse', {
            stage: 'GOLDFISH_REVIEWER',
            summary: draft.stages.GOLDFISH_REVIEWER.summary,
            iteration,
          });
          syncHooksToDraft(draft);
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'GOLDFISH_REVIEWER',
            type: 'STAGE_COMPLETED',
            detail: draft.stages.GOLDFISH_REVIEWER.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('GOLDFISH_REVIEWER', run);
        await yieldMacrotask();
        continue;
      }

      // ==================== 6. QUALITY_GATE ====================
      if (stage === 'QUALITY_GATE') {
        const officialState = await officialStore.read();
        const officialDocsByDigest = new Map(officialState.ready.map(d => [d.digest, d]));
        const iteration = run.budget.gateIterationsUsed;
        const analystMap = run.stages.ANALYST?.outputs || {};
        const coldMap = run.stages.GOLDFISH_REVIEWER?.outputs || {};
        const criticMap = run.stages.GOLDFISH_REVIEWER?.criticOutputs || {};

        const needsFollowupByCaseId = {};
        const scoutFollowupByForumUrl = {};
        const preGateCases = [];

        for (const caseItem of run.batch) {
          const analyst = analystMap[caseItem.id] || normalizeAnalystOrColdRow(null, caseItem, 'ANALYST');
          const goldfish = coldMap[caseItem.id] || normalizeAnalystOrColdRow(null, caseItem, 'GOLDFISH_REVIEWER');
          const criticByText = criticMap[caseItem.id] || {};

          const aCheck = verifyCaseClaimsAgainstEvidence(caseItem, analyst.claims, officialDocsByDigest);
          const gCheck = verifyCaseClaimsAgainstEvidence(caseItem, goldfish.claims, officialDocsByDigest);
          const uninspectedScan = scanUninspectedBlocksForCounterexamples(
            caseItem,
            officialDocsByDigest
          );

          const proposesDefect =
            analyst.writerAction === 'REVIEW_CANDIDATE' ||
            goldfish.writerAction === 'REVIEW_CANDIDATE' ||
            analyst.humanFindApply !== 'DIRECT_AND_COMPLETE';
          const rolesDisagree =
            analyst.writerAction !== goldfish.writerAction ||
            analyst.answerability !== goldfish.answerability;

          // HC-10 Guard: Even if ANALYST and GOLDFISH agree on REVIEW_CANDIDATE, scan uninspected sections/tails!
          if (
            isAdjudicableEvidence(caseItem) &&
            uninspectedScan.hasUninspectedMatches &&
            (proposesDefect || rolesDisagree || !aCheck.ok || !gCheck.ok)
          ) {
            const hintTerms = [
              ...new Set(uninspectedScan.candidateHints.flatMap(h => h.matchedTokens)),
            ];
            needsFollowupByCaseId[caseItem.id] = hintTerms;
          } else if (
            run.autoScoutTechDocs !== false &&
            iteration === 0 &&
            isAdjudicableEvidence(caseItem) &&
            new Set((caseItem.evidence || []).map(e => e.sourceDigest)).size < 2 &&
            (analyst.humanFindApply === 'FRAGMENTED_MULTI_PAGE' ||
              goldfish.humanFindApply === 'FRAGMENTED_MULTI_PAGE' ||
              analyst.answerability === 'INSUFFICIENT' ||
              goldfish.answerability === 'INSUFFICIENT') &&
            caseItem.forum_url
          ) {
            const extra = [
              ...new Set(
                `${analyst.missingContext || ''} ${goldfish.missingContext || ''}`
                  .toLowerCase()
                  .match(/[a-z][a-z0-9_]{3,}/g) || []
              ),
            ];
            scoutFollowupByForumUrl[caseItem.forum_url] = extra.slice(0, 10);
          }

          preGateCases.push({
            caseItem,
            analyst,
            goldfish,
            criticByText,
            aCheck,
            gCheck,
            uninspectedScan,
            rolesDisagree,
          });
        }

        const followupIds = Object.keys(needsFollowupByCaseId);
        const scoutFollowupUrls = Object.keys(scoutFollowupByForumUrl);
        const chunkCount = chunkArray(run.batch, 5).length;
        const canIterate =
          (followupIds.length > 0 || scoutFollowupUrls.length > 0) &&
          iteration < run.budget.maxGateIterations &&
          run.budget.modelCallsUsed + chunkCount * 2 + 1 <= run.budget.maxModelCalls;

        if (canIterate) {
          const needsScoutExpansion = scoutFollowupUrls.length > 0;
          hookRunner.fire('gate-ralph-loop', {
            stage: 'QUALITY_GATE',
            iteration: iteration + 1,
            score: 55,
            threshold: 75,
            willRetry: true,
            summary: needsScoutExpansion
              ? `Ralph-Loop iteration ${iteration + 1}: expanding TECHDOCS_SCOUT for ${scoutFollowupUrls.length} case(s).`
              : `Ralph-Loop iteration ${iteration + 1}: re-retrieving ${followupIds.length} case(s) with uninspected TechDocs spans.`,
          });
          run = await runStore.mutateRun(runId, draft => {
            draft.budget.gateIterationsUsed += 1;
            draft.targetedTermsByCaseId = needsFollowupByCaseId;
            draft.scoutFollowupByForumUrl = needsScoutExpansion ? scoutFollowupByForumUrl : null;
            draft.stages.QUALITY_GATE.status = 'COMPLETED';
            draft.stages.QUALITY_GATE.summary = needsScoutExpansion
              ? `Triggered follow-up iteration ${draft.budget.gateIterationsUsed}: routing to TECHDOCS_SCOUT for ${scoutFollowupUrls.length} multi-page/insufficient case(s).`
              : `Triggered targeted follow-up iteration ${draft.budget.gateIterationsUsed} for ${followupIds.length} case(s) with uninspected matching TechDocs blocks.`;
            const resetStages = needsScoutExpansion
              ? ['TECHDOCS_SCOUT', 'RETRIEVER', 'ANALYST', 'GOLDFISH_REVIEWER', 'QUALITY_GATE']
              : ['RETRIEVER', 'ANALYST', 'GOLDFISH_REVIEWER', 'QUALITY_GATE'];
            for (const st of resetStages) {
              if (draft.stages[st]) draft.stages[st].status = 'PENDING';
            }
            draft.currentStage = needsScoutExpansion ? 'TECHDOCS_SCOUT' : 'RETRIEVER';
            syncHooksToDraft(draft);
            draft.events.push({
              seq: draft.events.length + 1,
              time: new Date().toISOString(),
              stage: 'QUALITY_GATE',
              type: 'ITERATE_TARGETED_EVIDENCE',
              detail: draft.stages.QUALITY_GATE.summary,
            });
          });
          await notifyCheckpoint(run);
          await yieldMacrotask();
          continue;
        }

        // Optional conservative Claim Corrector + Fresh Cold Review if scope flags exist and budget allows (preserving 1 call for WRITER)
        const correctionTasksByCase = [];
        for (const pg of preGateCases) {
          const gTagged = pg.gCheck.verifiedClaims.map(vc => ({ ...vc, originRole: 'GOLDFISH' }));
          const aTagged = pg.aCheck.verifiedClaims.map(vc => ({ ...vc, originRole: 'ANALYST' }));
          const allVerified = [...gTagged, ...aTagged];
          const flagged = allVerified.filter(
            vc => vc.quotesValid && vc.scopeFlags.length > 0
          );
          if (flagged.length && isAdjudicableEvidence(pg.caseItem)) {
            correctionTasksByCase.push({
              id: pg.caseItem.id,
              edition: pg.caseItem.edition,
              evidence: pg.caseItem.evidence.map(e => ({
                id: e.id,
                sourceScope: e.sourceScope,
                facts: e.facts,
              })),
              tasks: flagged.slice(0, 4).map((f, idx) => ({
                claimId: `${f.originRole}:${f.id}:${idx}`,
                originRole: f.originRole,
                original: f.text,
                scopeFlags: f.scopeFlags.map(sf => sf.code),
              })),
            });
          }
        }

        const narrowedApprovedByCase = {};
        const latestBeforeCorr = await runStore.getRun(runId);
        const hasCompletedCorr = latestBeforeCorr.llmLedger.some(
          x =>
            x.stageName === 'QUALITY_GATE' &&
            x.subStage === '6A_CLAIM_CORRECTOR' &&
            x.iteration === iteration &&
            x.status === 'COMPLETED'
        );
        const hasCompleted6B = latestBeforeCorr.llmLedger.some(
          x =>
            x.stageName === 'QUALITY_GATE' &&
            x.subStage === '6B_FRESH_CORRECTION' &&
            x.iteration === iteration &&
            x.status === 'COMPLETED'
        );
        const canAffordCorrection =
          correctionTasksByCase.length > 0 &&
          (hasCompleted6B ||
            latestBeforeCorr.budget.modelCallsUsed + (hasCompletedCorr ? 2 : 3) <=
              latestBeforeCorr.budget.maxModelCalls);

        if (canAffordCorrection) {
          const corrPromptPayload = correctionTasksByCase.map(ct => ({
            id: ct.id,
            edition: ct.edition,
            evidence: ct.evidence,
            tasks: ct.tasks.map(({ claimId, original, scopeFlags }) => ({
              claimId,
              original,
              scopeFlags,
            })),
          }));
          const corrPrompt =
            `Flagged Claims & Excerpts JSON: ${JSON.stringify(corrPromptPayload)}\n\n` +
            `Return ONLY a JSON array: [{"id":"<caseId>","corrections":[{"claimId":"<id>","disposition":"NARROWED|ABSTAIN","revised":"<=400 chars","citations":[{"evidenceId":"E1","quote":"exact verbatim quote >=16 chars"}]}]}]`;

          const res6A = await runOrReuseLlmSubStage({
            runStore,
            runId,
            providerConfig,
            apiKey,
            consent: explicitConsent,
            stageName: 'QUALITY_GATE',
            subStage: '6A_CLAIM_CORRECTOR',
            iteration,
            batchIndex: 0,
            rolePromptKey: 'CLAIM_CORRECTOR',
            userPrompt: corrPrompt,
            maxTokens: Math.min(providerConfig.maxTokens, 2400),
            signal,
          });
          if (!res6A.ok && (res6A.cancelled || res6A.outcomeUnknown)) {
            return runStore.getRun(runId);
          }

          if (res6A.ok) {
            let corrList = [];
            try {
              const p = extractJsonPayload(res6A.content);
              corrList = Array.isArray(p) ? p : [p];
            } catch {
              corrList = [];
            }

            const freshInput = [];
            for (const cTask of correctionTasksByCase) {
              const cRow = corrList.find(x => x?.id === cTask.id);
              const pg = preGateCases.find(x => x.caseItem.id === cTask.id);
              const taskRoleMap = new Map(cTask.tasks.map(t => [t.claimId, t.originRole]));
              const narrowed = (cRow?.corrections || [])
                .filter(c => c?.disposition === 'NARROWED' && typeof c.revised === 'string')
                .map(c => ({
                  id: String(c.claimId || 'N1'),
                  originRole: taskRoleMap.get(String(c.claimId || '')) || 'ANALYST',
                  text: c.revised.trim(),
                  citations: Array.isArray(c.citations) ? c.citations : [],
                }));
              if (narrowed.length && pg) {
                const recheck = verifyCaseClaimsAgainstEvidence(
                  pg.caseItem,
                  narrowed,
                  officialDocsByDigest
                );
                const docHasTruncated =
                  pg.caseItem.uninspectedSectionCount > 0 ||
                  pg.caseItem.evidence.some(e => e.truncated);
                const cleanNarrowed = recheck.verifiedClaims
                  .map((vc, idx) => ({ ...vc, originRole: narrowed[idx]?.originRole || 'ANALYST' }))
                  .filter(
                    vc =>
                      vc.quotesValid &&
                      !(
                        docHasTruncated &&
                        vc.scopeFlags.some(f => f.code === 'NEGATIVE_OR_ABSENCE_SCOPE')
                      )
                  );
                if (cleanNarrowed.length) {
                  freshInput.push({
                    id: cTask.id,
                    caseItem: pg.caseItem,
                    edition: cTask.edition,
                    evidence: cTask.evidence,
                    candidates: cleanNarrowed.map(cn => ({ id: cn.id, text: cn.text, _full: cn })),
                  });
                }
              }
            }

            if (freshInput.length) {
              const freshPayload = freshInput.map(fi => ({
                id: fi.id,
                edition: fi.edition,
                evidence: fi.evidence,
                candidates: fi.candidates.map(c => ({ id: c.id, text: c.text })),
              }));
              const freshPrompt =
                `Stateless Cold Verification Input JSON: ${JSON.stringify(freshPayload)}\n\n` +
                `Return ONLY a JSON array: [{"id":"<caseId>","judgments":[{"id":"<id>","verdict":"SUPPORTED|CONTRADICTED|UNKNOWN","citations":[{"evidenceId":"E1","quote":"exact verbatim quote >=16 chars"}]}]}]`;

              const res6B = await runOrReuseLlmSubStage({
                runStore,
                runId,
                providerConfig,
                apiKey,
                consent: explicitConsent,
                stageName: 'QUALITY_GATE',
                subStage: '6B_FRESH_CORRECTION',
                iteration,
                batchIndex: 0,
                rolePromptKey: 'FRESH_CORRECTION_REVIEW',
                userPrompt: freshPrompt,
                maxTokens: Math.min(providerConfig.maxTokens, 2200),
                signal,
              });
              if (!res6B.ok && (res6B.cancelled || res6B.outcomeUnknown)) {
                return runStore.getRun(runId);
              }
              if (res6B.ok) {
                try {
                  const p = extractJsonPayload(res6B.content);
                  const jList = Array.isArray(p) ? p : [p];
                  for (const fi of freshInput) {
                    const jr = jList.find(x => x?.id === fi.id);
                    const approvedClaims = [];
                    for (const cand of fi.candidates) {
                      const verd = (jr?.judgments || []).find(j => j?.id === cand.id);
                      if (verd?.verdict === 'SUPPORTED') {
                        // Verify 6B's own citations if supplied, else cand._full already passed quote verification
                        if (Array.isArray(verd.citations) && verd.citations.length > 0) {
                          const vCheck = verifyCaseClaimsAgainstEvidence(
                            fi.caseItem,
                            [{ id: cand.id, text: cand.text, citations: verd.citations }],
                            officialDocsByDigest
                          );
                          if (
                            !vCheck.ok ||
                            vCheck.verifiedClaims.some(
                              vc => (vc.rejectedCitations?.length || 0) > 0
                            )
                          ) {
                            continue;
                          }
                        }
                        approvedClaims.push(cand._full);
                      }
                    }
                    if (approvedClaims.length) narrowedApprovedByCase[fi.id] = approvedClaims;
                  }
                } catch {}
              }
            }
          }
        }

        // Finalize deterministic Quality Gate ledger per case
        const caseLedger = preGateCases.map(pg => {
          const { caseItem, analyst, goldfish, criticByText, aCheck, gCheck, uninspectedScan } = pg;
          const docHasTruncated =
            caseItem.uninspectedSectionCount > 0 || caseItem.evidence.some(e => e.truncated);
          const narrowedList = narrowedApprovedByCase[caseItem.id] || [];
          const narrowedSet = new Set(narrowedList);

          const gTagged = gCheck.verifiedClaims.map(vc => ({ ...vc, originRole: 'GOLDFISH' }));
          const aTagged = aCheck.verifiedClaims.map(vc => ({ ...vc, originRole: 'ANALYST' }));

          const survivingWithRole = [];
          for (const vc of [...narrowedList, ...gTagged, ...aTagged]) {
            if (!vc.quotesValid) continue;
            const criticEntry = criticByText[vc.text.toLowerCase()];
            if (criticEntry?.verdict === 'CONTRADICTED') continue;
            const wasNarrowedApproved = narrowedSet.has(vc);
            // Prohibit excerpt-absence overclaims whenever truncated/uninspected blocks exist!
            if (
              docHasTruncated &&
              vc.scopeFlags.some(f => f.code === 'NEGATIVE_OR_ABSENCE_SCOPE')
            ) {
              continue;
            }
            // Enforce all 4 scope triggers unless narrowed-approved or explicitly SUPPORTED by neutral 5B critic
            if (
              vc.scopeFlags.length > 0 &&
              !wasNarrowedApproved &&
              criticEntry?.verdict !== 'SUPPORTED'
            ) {
              continue;
            }
            survivingWithRole.push({
              ...vc,
              criticVerdict: criticEntry?.verdict || 'QUOTED_VERBATIM',
            });
          }

          // Track per-role adjudicable claim survival BEFORE text deduplication so neither role piggybacks!
          const analystHasSurvivingExact = survivingWithRole.some(
            x =>
              x.originRole === 'ANALYST' &&
              (x.hasAdjudicableCitation ?? x.hasExactEditionCitation)
          );
          const goldfishHasSurvivingExact = survivingWithRole.some(
            x =>
              x.originRole === 'GOLDFISH' &&
              (x.hasAdjudicableCitation ?? x.hasExactEditionCitation)
          );

          const combinedVerified = [];
          const seenQuoteText = new Set();
          for (const vc of survivingWithRole) {
            const k = vc.text.toLowerCase();
            if (seenQuoteText.has(k)) continue;
            seenQuoteText.add(k);
            combinedVerified.push(vc);
          }

          const hasSurvivingExactClaim = combinedVerified.some(
            x => x.hasAdjudicableCitation ?? x.hasExactEditionCitation
          );

          let finalDisposition = 'UNRESOLVED';
          let finalHumanFindApply = 'INSUFFICIENT_EVIDENCE';
          let finalAnswerability = 'INSUFFICIENT';
          let primaryTheme = 'UNRESOLVED_EVIDENCE_GAP';
          let gateReason = '';

          // HC-11 Cap: FAMILY_EDITION_UNVERIFIED / PATCH_FAMILY_UNVERIFIED or bare ambiguous EMDK cannot establish a confirmed defect or NO_CHANGE!
          if (!isAdjudicableEvidence(caseItem) || caseItem.ambiguousPlatform) {
            finalDisposition = 'UNRESOLVED';
            finalHumanFindApply = 'APPLICABILITY_UNCLEAR';
            finalAnswerability =
              combinedVerified.length > 0 && analyst.answerability !== 'INSUFFICIENT'
                ? 'PARTIAL'
                : 'INSUFFICIENT';
            primaryTheme = 'UNRESOLVED_EVIDENCE_GAP';
            gateReason = caseItem.ambiguousPlatform
              ? 'Reported product/platform family is ambiguous (e.g., bare EMDK or MAUI migration family); exact-edition applicability unverified.'
              : String(caseItem.edition || '').startsWith('Unverified latest ')
              ? 'User omitted product version; routed to latest discovered edition hub as unverified family evidence (capped at PARTIAL/UNRESOLVED; revision diffs withheld).'
              : 'Only patch-family unverified sources matched; capped at PARTIAL/UNRESOLVED per edition provenance rule.';
          } else if (!hasSurvivingExactClaim) {
            finalDisposition = 'UNRESOLVED';
            finalHumanFindApply = 'INSUFFICIENT_EVIDENCE';
            finalAnswerability = 'INSUFFICIENT';
            primaryTheme = 'UNRESOLVED_EVIDENCE_GAP';
            if (!analyst.schemaValid || !goldfish.schemaValid) {
              const allSchemaErrs = [
                ...(analyst.schemaErrors || []).map(e => `Analyst:${e}`),
                ...(goldfish.schemaErrors || []).map(e => `Goldfish:${e}`),
              ];
              gateReason = `Conservative abstention: model output failed field validation (${allSchemaErrs.join(', ') || 'SCHEMA_INVALID'}); queued for human adjudication.`;
            } else if (
              analyst.writerAction === 'INSUFFICIENT' &&
              goldfish.writerAction === 'INSUFFICIENT'
            ) {
              gateReason =
                'Both Analyst and stateless Goldfish agreed evidence is insufficient to decide; verify exact device context or retrieve additional sections.';
            } else {
              gateReason =
                'Zero substantive exact-edition verbatim quotes survived claim & scope verification.';
            }
          } else if (
            (analyst.writerAction === 'NO_CHANGE' &&
              goldfish.writerAction === 'NO_CHANGE' &&
              analystHasSurvivingExact &&
              goldfishHasSurvivingExact) ||
            (goldfish.writerAction === 'NO_CHANGE' &&
              goldfish.counterexampleFound &&
              goldfishHasSurvivingExact)
          ) {
            finalDisposition = 'NO_CHANGE_CANDIDATE';
            finalHumanFindApply = 'DIRECT_AND_COMPLETE';
            finalAnswerability =
              goldfish.answerability === 'COMPLETE' && analyst.answerability === 'COMPLETE'
                ? 'COMPLETE'
                : 'PARTIAL';
            primaryTheme = 'NO_DOCUMENTATION_CHANGE_NEEDED';
            gateReason = goldfish.counterexampleFound
              ? `Goldfish counterexample verified existing documentation suffices: ${goldfish.counterexampleNote || 'explicitly covered in exact-edition excerpt.'}`
              : 'Both Analyst and Goldfish independently verified that existing exact-edition TechDocs suffice.';
          } else if (
            analyst.writerAction === 'REVIEW_CANDIDATE' &&
            goldfish.writerAction === 'REVIEW_CANDIDATE' &&
            !goldfish.counterexampleFound &&
            analystHasSurvivingExact &&
            goldfishHasSurvivingExact
          ) {
            finalDisposition = 'DOCUMENTATION_REVIEW_CANDIDATE';
            finalHumanFindApply =
              goldfish.humanFindApply !== 'DIRECT_AND_COMPLETE'
                ? goldfish.humanFindApply
                : analyst.humanFindApply;
            finalAnswerability =
              goldfish.answerability === 'INSUFFICIENT' || analyst.answerability === 'INSUFFICIENT'
                ? 'INSUFFICIENT'
                : 'PARTIAL';
            primaryTheme =
              goldfish.primaryTheme !== 'NO_DOCUMENTATION_CHANGE_NEEDED' &&
              goldfish.primaryTheme !== 'UNRESOLVED_EVIDENCE_GAP'
                ? goldfish.primaryTheme
                : analyst.primaryTheme !== 'NO_DOCUMENTATION_CHANGE_NEEDED' &&
                  analyst.primaryTheme !== 'UNRESOLVED_EVIDENCE_GAP'
                ? analyst.primaryTheme
                : 'TASK_PATH_FINDABILITY';
            gateReason =
              'Independent Analyst and stateless Goldfish Reviewer converged on documentation review candidate with verified exact-edition quotes.';
          } else {
            finalDisposition = 'UNRESOLVED';
            finalHumanFindApply = goldfish.humanFindApply;
            finalAnswerability =
              analyst.answerability !== 'INSUFFICIENT' && goldfish.answerability !== 'INSUFFICIENT'
                ? 'PARTIAL'
                : 'INSUFFICIENT';
            primaryTheme = 'UNRESOLVED_EVIDENCE_GAP';
            if (!analyst.schemaValid || !goldfish.schemaValid) {
              const allSchemaErrs = [
                ...(analyst.schemaErrors || []).map(e => `Analyst:${e}`),
                ...(goldfish.schemaErrors || []).map(e => `Goldfish:${e}`),
              ];
              gateReason = `Conservative abstention: model output failed field validation (${allSchemaErrs.join(', ') || 'SCHEMA_INVALID'}); queued for human adjudication.`;
            } else if (
              analyst.writerAction === 'INSUFFICIENT' &&
              goldfish.writerAction === 'INSUFFICIENT'
            ) {
              gateReason =
                'Both Analyst and stateless Goldfish agreed evidence is insufficient to decide; verify exact device context or retrieve additional sections.';
            } else if (analyst.writerAction === goldfish.writerAction) {
              const guardReason =
                !analystHasSurvivingExact && !goldfishHasSurvivingExact
                  ? 'no surviving verified citation'
                  : !analystHasSurvivingExact
                  ? 'Analyst lacked a surviving verified citation'
                  : !goldfishHasSurvivingExact
                  ? 'Goldfish lacked a surviving verified citation'
                  : goldfish.counterexampleFound
                  ? analyst.writerAction === 'REVIEW_CANDIDATE'
                    ? 'Goldfish self-contradiction: returned REVIEW_CANDIDATE with counterexampleFound=true; human adjudication required'
                    : 'Goldfish flagged a counterexample'
                  : 'verification guard triggered';
              gateReason = `Both roles proposed ${analyst.writerAction}, but a verification guard blocked automatic promotion (${guardReason}).`;
            } else if (
              analyst.writerAction === 'INSUFFICIENT' ||
              goldfish.writerAction === 'INSUFFICIENT'
            ) {
              gateReason = `Conservative abstention: one reviewer abstained (${analyst.writerAction} vs ${goldfish.writerAction}); queued for human adjudication.`;
            } else {
              gateReason = `Conservative abstention: Analyst (${analyst.writerAction}) and stateless Goldfish (${goldfish.writerAction}) diverged; queued for human adjudication without forcing a defect label.`;
            }
          }

          return {
            id: caseItem.id,
            title: caseItem.title,
            forum_url: caseItem.forum_url,
            edition: caseItem.edition,
            reportedProduct: caseItem.reportedProduct,
            reportedVersion: caseItem.reportedVersion,
            question: caseItem.question,
            questionTruncated: caseItem.questionTruncated,
            questionSha256: caseItem.questionSha256,
            routeState: caseItem.routeState,
            evidenceMatchLevel:
              caseItem.evidenceMatchLevel ||
              (caseItem.hasExactEditionEvidence ? 'EXACT_EDITION' : 'FAMILY_OR_MISSING'),
            patchNote: caseItem.patchNote || null,
            archiveRedirectNotice: Boolean(caseItem.archiveRedirectNotice),
            archiveTargetDomain: caseItem.archiveTargetDomain || null,
            hasExactEditionEvidence: caseItem.hasExactEditionEvidence,
            ambiguousPlatform: caseItem.ambiguousPlatform,
            uninspectedSectionCount: uninspectedScan.uninspectedCount,
            evidence: caseItem.evidence,
            analystAssessment: analyst,
            goldfishAssessment: goldfish,
            verifiedClaims: combinedVerified,
            rejectedClaimCount:
              aCheck.verifiedClaims.filter(x => !x.quotesValid).length +
              gCheck.verifiedClaims.filter(x => !x.quotesValid).length,
            rejectedCitationCount:
              aCheck.verifiedClaims.reduce((n, x) => n + (x.rejectedCitations?.length || 0), 0) +
              gCheck.verifiedClaims.reduce((n, x) => n + (x.rejectedCitations?.length || 0), 0),
            scopeFlagCount: aCheck.scopeFlags.length + gCheck.scopeFlags.length,
            finalDisposition,
            humanFindApply: finalHumanFindApply,
            answerability: finalAnswerability,
            primaryTheme,
            cautiousAnswer:
              goldfish.schemaValid && goldfish.cautiousAnswer
                ? goldfish.cautiousAnswer
                : analyst.cautiousAnswer,
            missingContext: goldfish.missingContext || analyst.missingContext,
            gateReason,
            writerGuidance: '',
            proposedRevisionDraft: null,
          };
        });

        hookRunner.fire('gate-ralph-loop', {
          stage: 'QUALITY_GATE',
          iteration,
          score: 92,
          threshold: 75,
          willRetry: false,
          summary: `Ralph-Loop converged (${caseLedger.filter(c => c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE').length} candidates, ${caseLedger.filter(c => c.finalDisposition === 'NO_CHANGE_CANDIDATE').length} negative controls).`,
        });
        run = await runStore.mutateRun(runId, draft => {
          draft.caseLedger = caseLedger;
          draft.stages.QUALITY_GATE.status = 'COMPLETED';
          draft.stages.QUALITY_GATE.error = null;
          draft.stages.QUALITY_GATE.finishedAt = new Date().toISOString();
          const candCount = caseLedger.filter(
            c => c.finalDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
          ).length;
          const noChgCount = caseLedger.filter(
            c => c.finalDisposition === 'NO_CHANGE_CANDIDATE'
          ).length;
          const unresCount = caseLedger.filter(c => c.finalDisposition === 'UNRESOLVED').length;
          draft.stages.QUALITY_GATE.summary = `Gate finalized: ${candCount} review candidate(s), ${noChgCount} negative control(s), ${unresCount} unresolved.`;
          draft.currentStage = 'PATTERN_ANALYST';
          hookRunner.fire('telemetry-stage-pulse', {
            stage: 'QUALITY_GATE',
            summary: draft.stages.QUALITY_GATE.summary,
            iteration,
          });
          syncHooksToDraft(draft);
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'QUALITY_GATE',
            type: 'STAGE_COMPLETED',
            detail: draft.stages.QUALITY_GATE.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('QUALITY_GATE', run);
        await yieldMacrotask();
        continue;
      }

      // ==================== 7. PATTERN_ANALYST ====================
      if (stage === 'PATTERN_ANALYST') {
        const patterns = synthesizeCrossCasePatterns(run.caseLedger, run.humanReviews);
        run = await runStore.mutateRun(runId, draft => {
          draft.patterns = patterns;
          draft.stages.PATTERN_ANALYST.status = 'COMPLETED';
          draft.stages.PATTERN_ANALYST.startedAt =
            draft.stages.PATTERN_ANALYST.startedAt || new Date().toISOString();
          draft.stages.PATTERN_ANALYST.finishedAt = new Date().toISOString();
          draft.stages.PATTERN_ANALYST.summary = `${patterns.establishedCandidatePatterns} pattern candidate(s) (>=2 cases), ${patterns.noChangeCount} negative control(s), ${patterns.duplicateCasesSkipped.length} duplicate(s) excluded.`;
          draft.currentStage = 'WRITER';
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'PATTERN_ANALYST',
            type: 'STAGE_COMPLETED',
            detail: draft.stages.PATTERN_ANALYST.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('PATTERN_ANALYST', run);
        await yieldMacrotask();
        continue;
      }

      // ==================== 8. WRITER (+ Post-Writer Provenance Gate HC-13) ====================
      if (stage === 'WRITER') {
        const officialState = await officialStore.read();
        const officialDocsByDigest = new Map(officialState.ready.map(d => [d.digest, d]));
        const iteration = run.budget.gateIterationsUsed;

        let writerOutput = null;
        const alreadyHasWriter = run.llmLedger.some(
          x =>
            x.stageName === 'WRITER' &&
            x.subStage === '8_WRITER_SYNTHESIS' &&
            x.status === 'COMPLETED'
        );
        const canCallWriterLlm =
          alreadyHasWriter || run.budget.modelCallsUsed < run.budget.maxModelCalls;

        if (canCallWriterLlm) {
          const writerInput = {
            goal: run.goal,
            patterns: run.patterns?.patterns || [],
            negativeControlCount: run.patterns?.noChangeCount || 0,
            cases: run.caseLedger.map(c => ({
              id: c.id,
              edition: c.edition,
              finalDisposition: c.finalDisposition,
              evidenceMatchLevel: c.evidenceMatchLevel || (c.hasExactEditionEvidence ? 'EXACT_EDITION' : 'FAMILY_OR_MISSING'),
              patchNote: c.patchNote || null,
              hasExactEditionEvidence: c.hasExactEditionEvidence,
              humanFindApply: c.humanFindApply,
              answerability: c.answerability,
              primaryTheme: c.primaryTheme,
              cautiousAnswer: c.cautiousAnswer,
              missingContext: c.missingContext,
              exactEvidence: c.evidence
                .filter(e => isAdjudicableEvidence(e))
                .map(e => ({
                  id: e.id,
                  url: e.url,
                  sectionHeading: e.sectionHeading,
                  facts: e.facts,
                })),
            })),
          };

          const writerPrompt =
            `Adjudicated Research Ledger JSON: ${JSON.stringify(writerInput)}\n\n` +
            `Return ONLY a JSON object matching this exact schema:\n` +
            `{"executiveSummary":"<=120 words separating Outcome A (Find & Apply) and Outcome B (AI Answerability)","caseNarratives":[{"id":"<caseId>","writerGuidance":"<=60 words actionable maintainer note","proposedRevisionDraft":null | {"targetUrl":"<exact evidence url>","sectionHeading":"<heading>","originalExcerpt":"exact verbatim substring >=16 chars and >=3 words from exactEvidence.facts","proposedWording":"<=120 words candidate clarification","editType":"CLARIFICATION_NOTE|CROSS_LINK|CONTRACT_ALIGNMENT","engineeringVerificationQuestion":"<=50 words verification question for Zebra engineering"}}]}\n` +
            `Remember: proposedRevisionDraft MUST be null unless finalDisposition==="DOCUMENTATION_REVIEW_CANDIDATE" and (hasExactEditionEvidence===true or evidenceMatchLevel==="MINOR_LINE_PATCH").`;

          const res8 = await runOrReuseLlmSubStage({
            runStore,
            runId,
            providerConfig,
            apiKey,
            consent: explicitConsent,
            stageName: 'WRITER',
            subStage: '8_WRITER_SYNTHESIS',
            iteration,
            batchIndex: 0,
            rolePromptKey: 'WRITER',
            userPrompt: writerPrompt,
            maxTokens: Math.min(providerConfig.maxTokens, 3200),
            signal,
          });

          if (!res8.ok && (res8.cancelled || res8.outcomeUnknown)) {
            return runStore.getRun(runId);
          }
          if (res8.ok) {
            try {
              const parsed = extractJsonPayload(res8.content);
              if (
                parsed &&
                typeof parsed === 'object' &&
                !Array.isArray(parsed) &&
                typeof parsed.executiveSummary === 'string' &&
                Array.isArray(parsed.caseNarratives)
              ) {
                writerOutput = {
                  synthesizedBy: 'LLM_WRITER_ROLE',
                  executiveSummary: parsed.executiveSummary.trim().slice(0, 1200),
                  caseNarratives: parsed.caseNarratives,
                };
              }
            } catch {
              writerOutput = null;
            }
          }
        }

        const fallbackOutput = buildDeterministicWriterOutput(run);
        if (!writerOutput) writerOutput = fallbackOutput;

        // Mandatory Post-Writer Deterministic Provenance Gate (HC-13)!
        const quarantinedDrafts = [];
        const verifiedDraftCount = { count: 0 };

        const updatedLedger = run.caseLedger.map(entry => {
          const llmRow = (writerOutput.caseNarratives || []).find(x => x?.id === entry.id);
          const fbRow = (fallbackOutput.caseNarratives || []).find(x => x?.id === entry.id);
          const writerGuidance = String(
            llmRow?.writerGuidance || fbRow?.writerGuidance || ''
          )
            .trim()
            .slice(0, 600);

          let finalDraft = null;
          const candidateDraft = llmRow?.proposedRevisionDraft ?? fbRow?.proposedRevisionDraft ?? null;
          if (candidateDraft) {
            const check = verifyProposedRevisionDraft(
              entry,
              candidateDraft,
              officialDocsByDigest
            );
            if (check.valid) {
              finalDraft = check.draft;
              verifiedDraftCount.count += 1;
            } else {
              quarantinedDrafts.push({
                caseId: entry.id,
                reason: check.reason,
              });
              // Try deterministic fallback draft if LLM draft failed provenance!
              if (fbRow?.proposedRevisionDraft && candidateDraft !== fbRow.proposedRevisionDraft) {
                const fbCheck = verifyProposedRevisionDraft(
                  entry,
                  fbRow.proposedRevisionDraft,
                  officialDocsByDigest
                );
                if (fbCheck.valid) {
                  finalDraft = fbCheck.draft;
                  verifiedDraftCount.count += 1;
                }
              }
            }
          }

          return {
            ...entry,
            writerGuidance,
            proposedRevisionDraft: finalDraft,
          };
        });

        run = await runStore.mutateRun(runId, draft => {
          draft.caseLedger = updatedLedger;
          draft.patterns = synthesizeCrossCasePatterns(updatedLedger, draft.humanReviews);
          draft.writerReport = {
            synthesizedBy: writerOutput.synthesizedBy,
            executiveSummary: writerOutput.executiveSummary,
            verifiedDraftCount: verifiedDraftCount.count,
            quarantinedDrafts,
            generatedAt: new Date().toISOString(),
          };
          draft.stages.WRITER.status = 'COMPLETED';
          draft.stages.WRITER.error = null;
          draft.stages.WRITER.startedAt = draft.stages.WRITER.startedAt || new Date().toISOString();
          draft.stages.WRITER.finishedAt = new Date().toISOString();
          draft.stages.WRITER.summary = `Synthesized via ${writerOutput.synthesizedBy}; ${verifiedDraftCount.count} revision draft(s) passed Post-Writer provenance gate (${quarantinedDrafts.length} quarantined).`;
          draft.currentStage = 'DONE';
          draft.status = 'COMPLETED_PENDING_HUMAN_REVIEW';
          hookRunner.fire('stop-finalize-pack', {
            stage: 'WRITER',
            verifiedDrafts: verifiedDraftCount.count,
            patterns: draft.patterns?.establishedCandidatePatterns || 0,
            summary: `Deliverable lock complete: ${updatedLedger.length} cases, ${verifiedDraftCount.count} verified revision drafts, ${draft.patterns?.establishedCandidatePatterns || 0} cross-case pattern(s).`,
          });
          hookRunner.fire('telemetry-stage-pulse', {
            stage: 'WRITER',
            summary: draft.stages.WRITER.summary,
            iteration: draft.budget?.gateIterationsUsed || 0,
          });
          syncHooksToDraft(draft);
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: 'WRITER',
            type: 'RUN_COMPLETED',
            detail: draft.stages.WRITER.summary,
          });
        });
        await notifyCheckpoint(run);
        if (typeof hooks.afterStage === 'function') await hooks.afterStage('WRITER', run);
        await notifyEvent(run, { type: 'RUN_COMPLETED', runId });
        return run;
      }

      throw new Error(`Unknown orchestrator stage: ${stage}`);
    }
    } catch (err) {
      try {
        const failedRun = await runStore.mutateRun(runId, draft => {
          const cur = draft.currentStage;
          if (draft.stages[cur] && draft.stages[cur].status !== 'OUTCOME_UNKNOWN') {
            draft.stages[cur].status = 'FAILED';
            draft.stages[cur].error = String(err?.message || 'Stage execution failed').slice(0, 240);
          }
          if (draft.status !== 'INTERRUPTED_NEEDS_DECISION') {
            draft.status = 'FAILED';
          }
          draft.events.push({
            seq: draft.events.length + 1,
            time: new Date().toISOString(),
            stage: cur || 'SYSTEM',
            type: 'PIPELINE_ERROR',
            detail: String(err?.message || 'Unhandled error').slice(0, 300),
          });
        });
        await notifyCheckpoint(failedRun);
      } catch {}
      throw err;
    }
  }

  return {
    async startRun({
      goal,
      productScope = ALLOWED_PRODUCTS,
      providerConfig,
      apiKey = '',
      explicitConsent = false,
      forumUrls = [],
      officialUrls = [],
      adHocQuestions = [],
      resolvedForumVersionsByUrl = {},
      snapshotInputs = {},
      budget = {},
      allowRepeatRuns = false,
      autoScoutTechDocs = true,
      hookConfig = null,
      engine = 'pipeline',
      verifierProviderConfig = null,
      verifierApiKey = '',
      verifierModelOverride = '',
      swarmStore = null,
      swarmRuntimeFactory = null,
      scopeKey = 'browser-default',
    }) {
      if (activeRunId !== null) {
        throw new Error('A harness run is already active in this studio session.');
      }
      if (engine !== 'pipeline' && engine !== 'swarm') {
        throw new Error(`Unsupported orchestrator engine: ${engine}`);
      }
      const validatedProvider = validateProviderConfig(providerConfig);
      let validatedVerifier = null;
      let isolatedVerifierKey = '';
      if (verifierProviderConfig && typeof verifierProviderConfig === 'object') {
        validatedVerifier = validateProviderConfig(verifierProviderConfig);
        const sameOrigin =
          new URL(validatedProvider.baseUrl).origin === new URL(validatedVerifier.baseUrl).origin;
        isolatedVerifierKey = sameOrigin
          ? String(verifierApiKey || apiKey || '')
          : String(verifierApiKey || '');
      } else if (typeof verifierModelOverride === 'string' && verifierModelOverride.trim()) {
        validatedVerifier = validateProviderConfig({
          ...validatedProvider,
          model: verifierModelOverride.trim(),
        });
        isolatedVerifierKey = String(verifierApiKey || apiKey || '');
      }
      const normalizedAdHoc = normalizeAdHocQuestions(adHocQuestions);
      const rawIter = Number(budget.maxGateIterations);
      const defaultMaxCases =
        engine === 'swarm'
          ? Math.min(100, normalizedAdHoc.length > 0 ? Math.max(10, normalizedAdHoc.length) : 10)
          : normalizedAdHoc.length > 0
          ? Math.max(5, normalizedAdHoc.length)
          : 5;
      const cleanBudget = {
        maxCases: Math.max(
          1,
          Math.min(100, Number(budget.maxCases) || defaultMaxCases)
        ),
        maxGateIterations: Number.isFinite(rawIter)
          ? Math.max(0, Math.min(6, Math.trunc(rawIter)))
          : 1,
        maxModelCalls:
          engine === 'swarm'
            ? Math.max(12, Math.min(480, Number(budget.maxModelCalls) || 220))
            : Math.max(4, Math.min(480, Number(budget.maxModelCalls) || 12)),
      };
      activeRunId = '__PENDING__';
      try {
        const skillCatalogSha256 = await computeSkillCatalogDigest();

        const outcome = await withExclusiveHarnessLock(locks, async () => {
          pauseRequested = false;
          activeAbortController = new AbortController();
          const signal = activeAbortController.signal;
          const stores = await openStores();
          let localSwarmStore = swarmStore;
          const usingExplicitFactory = typeof swarmRuntimeFactory === 'function';
          let ownsSwarmStore = false;
          let retainSwarmForFollowUp = false;
          let unsubscribeSwarm = null;
          let runFailed = false;
          try {
            if (engine === 'swarm') {
              const emitDedupedSwarmUpdate = async snap => {
                if (typeof hooks.onSwarmUpdate !== 'function' || !snap) return;
                const sid = snap.swarm_id || snap.anchor?.swarm_id || '';
                const rev = snap.revision ?? snap.meta?.revision ?? null;
                if (sid && rev !== null) {
                  if (lastSwarmRevisionEmitted.get(sid) === rev) return;
                  lastSwarmRevisionEmitted.set(sid, rev);
                }
                await hooks.onSwarmUpdate(snap);
              };

              let swarmRuntime;
              if (usingExplicitFactory) {
                if (!localSwarmStore) {
                  localSwarmStore = await createSwarmStore({ indexedDB, locks });
                  ownsSwarmStore = true;
                }
                swarmRuntime = swarmRuntimeFactory({
                  store: localSwarmStore,
                  fetchFn,
                  providerConfig: validatedProvider,
                  apiKey,
                  verifierProviderConfig: validatedVerifier,
                  verifierApiKey: isolatedVerifierKey,
                  doc,
                  officialStore: stores.officialStore,
                  forumStore: stores.forumStore,
                  auditStore: stores.auditStore,
                  sourceStore: stores.sourceStore,
                  onUpdate: emitDedupedSwarmUpdate,
                  hooks,
                });
              } else {
                swarmRuntime = getOrCreateSharedSwarmRuntime({
                  scopeKey,
                  indexedDB,
                  locks,
                  store: localSwarmStore || null,
                  fetchFn,
                  providerConfig: validatedProvider,
                  apiKey,
                  verifierProviderConfig: validatedVerifier,
                  verifierApiKey: isolatedVerifierKey,
                  doc,
                  onUpdate: emitDedupedSwarmUpdate,
                  hooks,
                });
                // Singleton owns its store; never close it in startRun()'s finally.
                ownsSwarmStore = false;
              }

              activeSwarmRuntime = swarmRuntime;
              activeSwarmId = null;
              if (!usingExplicitFactory && typeof swarmRuntime.subscribe === 'function') {
                unsubscribeSwarm = swarmRuntime.subscribe(snap => {
                  void emitDedupedSwarmUpdate(snap);
                });
              }

              const res = await swarmRuntime.startAuditSwarm({
                goal,
                productScope,
                forumUrls,
                officialUrls,
                adHocQuestions: normalizedAdHoc,
                resolvedForumVersionsByUrl,
                snapshotInputs,
                budget: cleanBudget,
                explicitConsent,
                autoScoutTechDocs,
                allowRepeatRuns,
                fastHybrid: !usingExplicitFactory,
                hookConfig: normalizeHookConfig(hookConfig || {}),
                providerConfig: validatedProvider,
                apiKey,
                verifierModelOverride,
                verifierProviderConfig: validatedVerifier,
                verifierApiKey: isolatedVerifierKey,
                doc,
                officialStore: stores.officialStore,
                forumStore: stores.forumStore,
                auditStore: stores.auditStore,
                sourceStore: stores.sourceStore,
                onSwarmCreated: id => {
                  activeSwarmId = id;
                },
                onRunUpdated: async patch => {
                  if (typeof hooks.onRunUpdated === 'function') {
                    await hooks.onRunUpdated(patch);
                  }
                },
                signal,
              });
              if (!res?.ok) {
                runFailed = true;
                throw new Error(res?.error || 'Swarm execution failed.');
              }
              const bridgedRun = res.data.runRecord;
              activeSwarmId = res.data.swarmId;
              activeRunId = bridgedRun.runId;
              const imp = await stores.runStore.importRun(bridgedRun);
              // Keep live local provenance when generated locally (not imported external bundle)
              const savedRun = await stores.runStore.mutateRun(imp.run.runId, draft => {
                draft.provenance = bridgedRun.provenance || 'LOCAL_BROWSER_MULTI_AGENT_SWARM';
                draft.swarmSummary = bridgedRun.swarmSummary;
                draft.providerFailure = bridgedRun.providerFailure || null;
              });
              if (
                !signal.aborted &&
                !usingExplicitFactory &&
                String(res.data.snapshot?.anchor?.status || res.data.snapshot?.status || '').toUpperCase() === 'COMPLETED'
              ) {
                retainSwarmForFollowUp = true;
              }
              await notifyCheckpoint(savedRun);
              await notifyEvent(savedRun, {
                type: 'RUN_COMPLETED',
                runId: savedRun.runId,
                swarmId: res.data.swarmId,
              });
              return savedRun;
            }
            const created = await stores.runStore.createRun({
              goal,
              productScope,
              providerSnapshot: validatedProvider,
              skillCatalogSha256,
              budget: cleanBudget,
              inputs: {
                forumUrls,
                officialUrls,
                adHocQuestions: normalizedAdHoc,
                resolvedForumVersionsByUrl,
              },
              allowRepeatRuns,
              autoScoutTechDocs,
              hookConfig: normalizeHookConfig(hookConfig || {}),
            });
            activeRunId = created.runId;
            await notifyCheckpoint(created);
            return await executePipelineLocked({
              stores,
              runId: created.runId,
              providerConfig: validatedProvider,
              apiKey,
              explicitConsent,
              snapshotInputs,
              signal,
            });
          } finally {
            if (typeof unsubscribeSwarm === 'function') {
              try {
                unsubscribeSwarm();
              } catch {}
            }
            if (!retainSwarmForFollowUp || runFailed) {
              activeSwarmRuntime = null;
              activeSwarmId = null;
            }
            if (ownsSwarmStore && localSwarmStore) {
              try {
                localSwarmStore.close?.();
              } catch {}
            }
            closeStores(stores);
          }
        });
        return outcome.value;
      } finally {
        activeRunId = null;
        activeAbortController = null;
      }
    },

    async resumeRun({
      runId,
      providerConfig,
      apiKey = '',
      explicitConsent = false,
      snapshotInputs = {},
    }) {
      if (activeRunId !== null) {
        throw new Error('A harness run is already active in this studio session.');
      }
      const validatedProvider = validateProviderConfig(providerConfig);
      activeRunId = runId;
      try {
        const outcome = await withExclusiveHarnessLock(locks, async () => {
          pauseRequested = false;
          activeAbortController = new AbortController();
          const signal = activeAbortController.signal;
          const stores = await openStores();
          try {
            const existing = await stores.runStore.getRun(runId);
            if (!existing) throw new Error(`Run ${runId} not found.`);
            if (existing.status === 'INTERRUPTED_NEEDS_DECISION') {
              throw new Error(
                'Run has an unconfirmed OUTCOME_UNKNOWN LLM request. Confirm stage reset before resuming.'
              );
            }
            if (existing.currentStage === 'DONE') return existing;
            return await executePipelineLocked({
              stores,
              runId,
              providerConfig: validatedProvider,
              apiKey,
              explicitConsent,
              snapshotInputs,
              signal,
            });
          } finally {
            closeStores(stores);
          }
        });
        return outcome.value;
      } finally {
        activeRunId = null;
        activeAbortController = null;
      }
    },

    async retryStage({
      runId,
      stageName,
      providerConfig,
      apiKey = '',
      explicitConsent = false,
      snapshotInputs = {},
    }) {
      if (activeRunId !== null) {
        throw new Error('A harness run is already active in this studio session.');
      }
      const idx = STAGE_ORDER.indexOf(stageName);
      if (idx < 0) throw new Error(`Invalid stage name: ${stageName}`);
      const validatedProvider = validateProviderConfig(providerConfig);
      activeRunId = runId;
      try {
        const outcome = await withExclusiveHarnessLock(locks, async () => {
          pauseRequested = false;
          activeAbortController = new AbortController();
          const signal = activeAbortController.signal;
          const stores = await openStores();
          try {
            const existing = await stores.runStore.getRun(runId);
            if (!existing) throw new Error(`Run ${runId} not found.`);
            const downstreamSet = new Set(STAGE_ORDER.slice(idx));
            const hasUnknown =
              existing.status === 'INTERRUPTED_NEEDS_DECISION' ||
              existing.llmLedger.some(
                x => downstreamSet.has(x.stageName) && x.status === 'OUTCOME_UNKNOWN'
              );
            if (hasUnknown) {
              throw new Error(
                `Run has an unconfirmed OUTCOME_UNKNOWN state at or downstream of ${stageName}; call confirmResetUnknownStage first.`
              );
            }
            await stores.runStore.mutateRun(runId, draft => {
              for (let i = idx; i < STAGE_ORDER.length; i++) {
                const st = STAGE_ORDER[i];
                if (!draft.stages[st]) {
                  draft.stages[st] = { name: st, status: 'PENDING', startedAt: null, finishedAt: null, summary: null, error: null };
                }
                draft.stages[st].status = 'PENDING';
                draft.stages[st].error = null;
                delete draft.stages[st].outputs;
                delete draft.stages[st].criticOutputs;
              }
              // Mark completed LLM entries at or downstream of retried stage as SUPERSEDED and refund budget slots
              let refundedCalls = 0;
              for (const item of draft.llmLedger) {
                if (downstreamSet.has(item.stageName) && item.status === 'COMPLETED') {
                  item.status = 'SUPERSEDED_BY_RETRY';
                  refundedCalls += 1;
                }
              }
              draft.budget.modelCallsUsed = Math.max(0, draft.budget.modelCallsUsed - refundedCalls);
              if (idx <= STAGE_ORDER.indexOf('RETRIEVER')) {
                draft.budget.gateIterationsUsed = 0;
                draft.batch = [];
                draft.targetedTermsByCaseId = {};
                draft.scoutFollowupByForumUrl = null;
              }
              if (stageName === 'TECHDOCS_SCOUT') {
                draft.forceRescout = true;
              }
              if (idx <= STAGE_ORDER.indexOf('QUALITY_GATE')) {
                draft.caseLedger = [];
              }
              if (idx <= STAGE_ORDER.indexOf('PATTERN_ANALYST')) {
                draft.patterns = null;
              }
              draft.writerReport = null;
              draft.currentStage = stageName;
              draft.status = 'PAUSED';
              draft.events.push({
                seq: draft.events.length + 1,
                time: new Date().toISOString(),
                stage: stageName,
                type: 'STAGE_RETRY_SCHEDULED',
                detail: `Scheduled retry from ${stageName}.`,
              });
            });
            return await executePipelineLocked({
              stores,
              runId,
              providerConfig: validatedProvider,
              apiKey,
              explicitConsent,
              snapshotInputs,
              signal,
            });
          } finally {
            closeStores(stores);
          }
        });
        return outcome.value;
      } finally {
        activeRunId = null;
        activeAbortController = null;
      }
    },

    async appendFollowupCases({
      runId,
      forumUrls = [],
      officialUrls = [],
      adHocQuestions = [],
      providerConfig,
      apiKey = '',
      explicitConsent = false,
      snapshotInputs = {},
    }) {
      if (activeRunId !== null) {
        throw new Error('A harness run is already active in this studio session.');
      }
      const validatedProvider = validateProviderConfig(providerConfig);
      const appendedAdHoc = adHocQuestions.length ? normalizeAdHocQuestions(adHocQuestions) : [];
      activeRunId = runId;
      try {
        const outcome = await withExclusiveHarnessLock(locks, async () => {
          pauseRequested = false;
          activeAbortController = new AbortController();
          const signal = activeAbortController.signal;
          const stores = await openStores();
          try {
            const existing = await stores.runStore.getRun(runId);
            if (!existing) throw new Error(`Run ${runId} not found.`);
            if (
              existing.status === 'INTERRUPTED_NEEDS_DECISION' ||
              existing.llmLedger.some(x => x.status === 'OUTCOME_UNKNOWN')
            ) {
              throw new Error(
                'Run has an unconfirmed OUTCOME_UNKNOWN request; call confirmResetUnknownStage before appending cases.'
              );
            }
            await stores.runStore.mutateRun(runId, draft => {
              const mergedForum = cleanInputLines([...(draft.inputs?.forumUrls || []), ...forumUrls]);
              const mergedOfficial = cleanInputLines([
                ...(draft.inputs?.officialUrls || []),
                ...officialUrls,
              ]);
              const mergedAdHoc = [...(draft.inputs?.adHocQuestions || [])];
              const seenAdHocIds = new Set(mergedAdHoc.map(q => q.id));
              for (const q of appendedAdHoc) {
                if (!seenAdHocIds.has(q.id)) {
                  seenAdHocIds.add(q.id);
                  mergedAdHoc.push(q);
                }
              }
              draft.inputs = {
                forumUrls: mergedForum,
                officialUrls: mergedOfficial,
                adHocQuestions: mergedAdHoc,
              };
              draft.budget.maxCases = Math.min(
                25,
                Math.max(draft.budget.maxCases, (mergedForum.length + mergedAdHoc.length) || 5)
              );
              draft.budget.modelCallsUsed = 0;
              draft.budget.gateIterationsUsed = 0;
              draft.batch = [];
              draft.caseLedger = [];
              draft.patterns = null;
              draft.writerReport = null;
              draft.targetedTermsByCaseId = {};
              draft.scoutFollowupByForumUrl = null;
              for (const st of STAGE_ORDER) {
                if (!draft.stages[st]) {
                  draft.stages[st] = { name: st, status: 'PENDING', startedAt: null, finishedAt: null, summary: null, error: null };
                }
                draft.stages[st].status = 'PENDING';
                draft.stages[st].error = null;
                delete draft.stages[st].outputs;
                delete draft.stages[st].criticOutputs;
              }
              for (const item of draft.llmLedger) {
                if (item.status === 'COMPLETED') item.status = 'SUPERSEDED_BY_APPEND';
              }
              draft.currentStage = 'PLANNER';
              draft.status = 'PAUSED';
              draft.events.push({
                seq: draft.events.length + 1,
                time: new Date().toISOString(),
                stage: 'PLANNER',
                type: 'FOLLOWUP_CASES_APPENDED',
                detail: `Appended ${forumUrls.length} forum URL(s), ${appendedAdHoc.length} ad-hoc question(s), and ${officialUrls.length} TechDocs URL(s).`,
              });
            });
            return await executePipelineLocked({
              stores,
              runId,
              providerConfig: validatedProvider,
              apiKey,
              explicitConsent,
              snapshotInputs,
              signal,
            });
          } finally {
            closeStores(stores);
          }
        });
        return outcome.value;
      } finally {
        activeRunId = null;
        activeAbortController = null;
      }
    },

    requestPause() {
      pauseRequested = true;
      if (activeSwarmRuntime && activeSwarmId) {
        try {
          activeSwarmRuntime.pauseSwarm?.(activeSwarmId);
        } catch {}
      }
      return { pauseRequested: true, activeRunId };
    },

    cancelActiveRun() {
      pauseRequested = true;
      if (activeSwarmRuntime && activeSwarmId) {
        try {
          activeSwarmRuntime.cancelSwarm?.(activeSwarmId);
        } catch {}
      }
      activeSwarmRuntime = null;
      activeSwarmId = null;
      if (activeAbortController) {
        activeAbortController.abort(new Error('Cancelled by user'));
      }
      return { cancelled: true, activeRunId };
    },
  };
}
