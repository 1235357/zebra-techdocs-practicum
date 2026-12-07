// Visual Console Controller for Zebra TechDocs Multi-Agent Research Harness (v0.54.0).
// Enforces zero-innerHTML DOM rendering, single-gesture multi-origin permission requests (HC-03),
// service-worker-safe Open-Tab DOM Capture (HC-02), Exact Source Quote Highlighting, and live exports.

import { openOfficialDocumentStore } from './official-document-store.mjs';
import { openForumAuthorStore } from './forum-author-store.mjs';
import { openVersionAuditStore } from './version-audit-store.mjs';
import {
  readBrowserCapacity,
  browserCapacityText,
} from './workspace-capacity.mjs';
import {
  PROVIDER_PRESETS,
  loadProviderConfig,
  saveProviderConfig,
  validateProviderConfig,
  probeProviderConnection,
} from './llm-provider.mjs';
import {
  computeEffectiveCaseDisposition,
  createInertHtmlDocument,
  mapNormalizedQuoteToRawOffsets,
  synthesizeCrossCasePatterns,
} from './domain-skills.mjs';
import {
  STAGE_ORDER,
  openHarnessRunStore,
  exportWorkspaceBundle,
  importWorkspaceBundle,
} from './harness-run-store.mjs';
import { createHarnessOrchestrator } from './agent-orchestrator.mjs';
import {
  buildHarnessMarkdownReport,
  buildHarnessCsv,
  buildHarnessXlsx,
  buildUsageAndMaintenanceCostSummary,
} from './harness-exporter.mjs';
import {
  VERIFIED_PUBLIC_FORUM_SNAPSHOTS,
  VERIFIED_PUBLIC_TECHDOCS_URLS,
  DEFAULT_PUBLIC_PACK_GOAL,
} from './sample-public-pack.mjs';

const WORKSPACE_LIMIT = 250;
const PAGE_SIZE = 15;
const inertParserDoc = createInertHtmlDocument(document);

const STAGE_TITLES = Object.freeze({
  PLANNER: '1. Planner',
  COLLECTOR: '2. Collector',
  RETRIEVER: '3. Retriever',
  ANALYST: '4. Analyst',
  GOLDFISH_REVIEWER: '5. Goldfish',
  QUALITY_GATE: '6. Quality Gate',
  PATTERN_ANALYST: '7. Pattern Analyst',
  WRITER: '8. Writer',
});

const state = {
  providerConfig: validateProviderConfig({}),
  apiKey: '',
  activeRun: null,
  runsList: [],
  pendingPublicSnapshots: [],
  caseFilter: 'ALL',
  casePage: 0,
  officialDocsByDigest: new Map(),
};

const $ = id => document.getElementById(id);

function clearChildren(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

function makeEl(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== '') el.textContent = text;
  return el;
}

function downloadBlob(bytesOrText, filename, mimeType) {
  const blob = new Blob([bytesOrText], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// HC-03 Fix: Compute all needed origins synchronously and call a SINGLE chrome.permissions.request
// as the very first await inside user click listeners!
async function requestOriginsFromGesture(origins) {
  const unique = [...new Set((origins || []).filter(Boolean))];
  if (!unique.length) return true;
  if (globalThis.__ZEBRA_E2E_SKIP_PERMISSION_PROMPT === true) return true;
  if (!globalThis.chrome?.permissions?.request) return true;
  return chrome.permissions.request({ origins: unique });
}

function collectSelectedProductScope() {
  const boxes = [...document.querySelectorAll('#product-chips input[type="checkbox"]')];
  const checked = boxes.filter(b => b.checked).map(b => b.value);
  return checked.length ? checked : ['datawedge'];
}

function readProviderFormSync() {
  return validateProviderConfig({
    presetId: $('select-provider-preset').value,
    baseUrl: $('input-base-url').value,
    model: $('input-model-id').value,
  });
}

function parseUrlLinesSync(textareaId) {
  return $(textareaId)
    .value.split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);
}

function setProviderAlert(message, tone = 'muted') {
  const box = $('provider-alert');
  box.className = `alert-box ${tone === 'ok' ? 'alert-ok' : tone === 'warn' ? 'alert-warn' : tone === 'danger' ? 'alert-danger' : 'muted'}`;
  box.textContent = message;
}

function setStatusPill(el, text, tone = 'neutral') {
  el.className = `pill ${tone === 'ok' ? 'pill-ok' : tone === 'warn' ? 'pill-warn' : tone === 'danger' ? 'pill-danger' : tone === 'info' ? 'pill-info' : ''}`;
  el.textContent = text;
}

async function refreshWorkspaceCounts() {
  const [officialStore, forumStore, auditStore] = await Promise.all([
    openOfficialDocumentStore(indexedDB, { limit: WORKSPACE_LIMIT }),
    openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT }),
    openVersionAuditStore(indexedDB, { limit: WORKSPACE_LIMIT }),
  ]);
  try {
    const [off, frm, aud] = await Promise.all([
      officialStore.read(),
      forumStore.read(),
      auditStore.read(),
    ]);
    state.officialDocsByDigest = new Map(off.ready.map(d => [d.digest, d]));
    $('workspace-counts-pill').textContent = `${frm.ready.length} Forum · ${off.ready.length} Docs (${aud.summary.mismatchPages} Quarantined)`;
  } finally {
    officialStore.close();
    forumStore.close();
    auditStore.close();
  }
}

function renderDag(run) {
  const grid = $('dag-grid');
  clearChildren(grid);
  for (const stName of STAGE_ORDER) {
    const st = run?.stages?.[stName] || { status: 'PENDING', summary: 'Waiting' };
    const card = makeEl('div', 'stage-node');
    card.dataset.status = st.status;
    const hdr = makeEl('div', 'stage-header');
    hdr.appendChild(makeEl('span', '', STAGE_TITLES[stName] || stName));
    hdr.appendChild(makeEl('span', 'stage-status', st.status));
    card.appendChild(hdr);
    card.appendChild(
      makeEl(
        'div',
        'stage-summary',
        st.error ? `Error: ${st.error}` : st.summary || 'Pending'
      )
    );
    grid.appendChild(card);
  }
}

function renderEventStream(run) {
  const box = $('event-stream');
  clearChildren(box);
  const events = run?.events || [];
  if (!events.length) {
    box.appendChild(makeEl('div', 'event-row', 'No run events recorded yet.'));
    return;
  }
  for (const ev of events.slice(-80)) {
    const ts = String(ev.time || '').slice(11, 19);
    box.appendChild(
      makeEl('div', 'event-row', `[${ts}] [${ev.stage}] ${ev.type}: ${ev.detail}`)
    );
  }
  box.scrollTop = box.scrollHeight;
}

function renderPatternsAndExports(run) {
  const container = $('pattern-summary-container');
  clearChildren(container);

  const hasRun = Boolean(run && Array.isArray(run.caseLedger));
  $('btn-export-md').disabled = !hasRun;
  $('btn-export-csv').disabled = !hasRun;
  $('btn-export-xlsx').disabled = !hasRun;
  $('btn-export-json').disabled = !hasRun;

  if (!hasRun) {
    container.appendChild(makeEl('p', 'muted', 'No completed or partial run selected yet.'));
    $('markdown-report-preview').textContent = 'Run multi-agent workflow to preview full client report.';
    return;
  }

  const patterns = synthesizeCrossCasePatterns(run.caseLedger, run.humanReviews);
  const cost = buildUsageAndMaintenanceCostSummary(run);

  const summaryBar = makeEl('div', 'btn-row');
  summaryBar.appendChild(makeEl('span', 'pill pill-info', `Unique Cases: ${patterns.totalUniqueCases}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-warn', `Review Candidates: ${patterns.reviewCandidateCount}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-ok', `Negative Controls (No Edit): ${patterns.noChangeCount}`));
  summaryBar.appendChild(makeEl('span', 'pill', `Unresolved: ${patterns.unresolvedCount}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-info', `Patterns (>=2): ${patterns.establishedCandidatePatterns}`));
  container.appendChild(summaryBar);

  if (patterns.patterns.length > 0) {
    const tbl = makeEl('table', 'pattern-table');
    const thead = makeEl('thead');
    const hr = makeEl('tr');
    for (const col of ['Theme', 'Cases', 'Proportional Scope', 'Approval', 'Maintainer Guidance']) {
      hr.appendChild(makeEl('th', '', col));
    }
    thead.appendChild(hr);
    tbl.appendChild(thead);

    const tbody = makeEl('tbody');
    for (const p of patterns.patterns) {
      const tr = makeEl('tr');
      tr.appendChild(makeEl('td', '', p.themeLabel));
      tr.appendChild(makeEl('td', '', `${p.independentCaseCount} (${p.supportingCaseIds.join(', ')})`));
      tr.appendChild(makeEl('td', '', p.patternScope));
      tr.appendChild(makeEl('td', '', p.approvalStatus));
      tr.appendChild(makeEl('td', '', p.writerGuidance));
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
    container.appendChild(tbl);
  } else {
    container.appendChild(
      makeEl(
        'p',
        'muted',
        'Zero documentation review candidates in this run — existing TechDocs sufficed or cases lacked exact-edition evidence.'
      )
    );
  }

  const costNote = makeEl(
    'div',
    'alert-box',
    `Operating Cost: ${cost.databaseServerCost} | ${cost.llmInferenceCost}`
  );
  container.appendChild(costNote);

  $('markdown-report-preview').textContent = buildHarnessMarkdownReport(run);
}

function openQuoteInspectorModal(caseEntry, citation) {
  const modal = $('quote-inspector-modal');
  const ev = (caseEntry.evidence || []).find(e => e.id === citation.evidenceId);
  $('inspector-title').textContent = `${caseEntry.id} · Citation [${citation.evidenceId}] Provenance`;
  $('inspector-meta').textContent = ev
    ? `Edition: ${ev.sourceEdition} | Scope: ${ev.sourceScope} | Section: ${ev.sectionHeading} | SHA-256: ${ev.sourceDigest}`
    : '';
  const link = $('inspector-link');
  let safeEvHref = 'https://techdocs.zebra.com/';
  try {
    const u = new URL(String(ev?.url || ''));
    if (u.protocol === 'https:' && u.hostname === 'techdocs.zebra.com') safeEvHref = u.href;
  } catch {}
  link.href = safeEvHref;
  link.textContent = safeEvHref;

  const box = $('inspector-excerpt');
  clearChildren(box);

  // Prefer full document block if available in memory, else ev.facts
  let rawSource = ev?.facts || '';
  const fullDoc = ev?.sourceDigest ? state.officialDocsByDigest.get(ev.sourceDigest) : null;
  const docBlkIdx = ev?.excerptLocator?.docBlockIndex;
  if (fullDoc && Number.isInteger(docBlkIdx) && fullDoc.blocks?.[docBlkIdx]) {
    rawSource = fullDoc.blocks[docBlkIdx].text;
  }

  const mapped = mapNormalizedQuoteToRawOffsets(rawSource, citation.quote);
  if (mapped.matched) {
    box.appendChild(document.createTextNode(rawSource.slice(0, mapped.rawStart)));
    const mark = makeEl('mark', 'quote-highlight', rawSource.slice(mapped.rawStart, mapped.rawEnd));
    box.appendChild(mark);
    box.appendChild(document.createTextNode(rawSource.slice(mapped.rawEnd)));
  } else {
    box.appendChild(document.createTextNode(rawSource));
  }

  if (typeof modal.showModal === 'function') {
    modal.showModal();
  } else {
    modal.setAttribute('open', 'open');
  }
}

function renderCaseCards(run) {
  const container = $('cases-container');
  clearChildren(container);

  const ledger = run?.caseLedger || [];
  const reviews = run?.humanReviews || [];
  const decorated = ledger.map(c => ({
    ...c,
    _eff: computeEffectiveCaseDisposition(c, reviews),
  }));

  const filtered =
    state.caseFilter === 'ALL'
      ? decorated
      : decorated.filter(c => c._eff.effectiveDisposition === state.caseFilter);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (state.casePage >= totalPages) state.casePage = totalPages - 1;
  const start = state.casePage * PAGE_SIZE;
  const slice = filtered.slice(start, start + PAGE_SIZE);

  $('cases-pagination-info').textContent = `${filtered.length} case(s) · Page ${state.casePage + 1}/${totalPages}`;
  $('btn-prev-page').disabled = state.casePage <= 0;
  $('btn-next-page').disabled = state.casePage + 1 >= totalPages;

  if (!slice.length) {
    container.appendChild(makeEl('p', 'muted', 'No cases match the current filter.'));
    return;
  }

  for (const c of slice) {
    const card = makeEl('article', 'case-card');
    const hdr = makeEl('div', 'case-card-header');
    hdr.appendChild(makeEl('span', 'case-title', `${c.id}: ${c.title || c.forum_url}`));

    const badges = makeEl('div', 'btn-row');
    const dispTone =
      c._eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE'
        ? 'warn'
        : c._eff.effectiveDisposition === 'NO_CHANGE_CANDIDATE'
        ? 'ok'
        : 'neutral';
    const dispPill = makeEl('span', '');
    setStatusPill(dispPill, c._eff.effectiveDisposition, dispTone);
    badges.appendChild(dispPill);
    if (c._eff.humanReviewed) {
      const hPill = makeEl('span', '');
      setStatusPill(hPill, `Human: ${c._eff.humanDecision}`, 'info');
      badges.appendChild(hPill);
    }
    hdr.appendChild(badges);
    card.appendChild(hdr);

    const kv = makeEl('div', 'kv-grid');
    kv.appendChild(makeEl('div', '', `Edition: ${c.edition}`));
    kv.appendChild(makeEl('div', '', `Outcome A (Find/Apply): ${c.humanFindApply}`));
    kv.appendChild(makeEl('div', '', `Outcome B (AI Answer): ${c.answerability}`));
    kv.appendChild(
      makeEl(
        'div',
        '',
        `Analyst vs Goldfish: ${c.analystAssessment?.writerAction || '-'} / ${c.goldfishAssessment?.writerAction || '-'}`
      )
    );
    card.appendChild(kv);

    const forumLinkP = makeEl('p', 'muted', 'Forum First Post: ');
    let safeForumHref = 'https://developer.zebra.com/';
    try {
      const fu = new URL(String(c.forum_url || ''));
      if (fu.protocol === 'https:' && fu.hostname === 'developer.zebra.com') safeForumHref = fu.href;
    } catch {}
    const aForum = makeEl('a', '', safeForumHref);
    aForum.href = safeForumHref;
    aForum.target = '_blank';
    aForum.rel = 'noopener noreferrer';
    forumLinkP.appendChild(aForum);
    card.appendChild(forumLinkP);

    card.appendChild(makeEl('p', '', `Grounded Answer: ${c.cautiousAnswer}`));
    card.appendChild(makeEl('p', 'muted', `Missing / Unverified Context: ${c.missingContext}`));
    card.appendChild(makeEl('p', 'muted', `Gate Rationale: ${c.gateReason}`));

    if (c.verifiedClaims?.length) {
      card.appendChild(makeEl('h3', '', `Verified Exact-Quote Claims (${c.verifiedClaims.length})`));
      const ul = makeEl('ul', 'claim-list');
      for (const vc of c.verifiedClaims) {
        const li = makeEl('li', '', `${vc.text} `);
        for (const cit of vc.citations.filter(x => x.valid)) {
          const btn = makeEl('button', '', `Inspect [${cit.evidenceId}] Quote`);
          btn.type = 'button';
          btn.addEventListener('click', () => openQuoteInspectorModal(c, cit));
          li.appendChild(btn);
        }
        ul.appendChild(li);
      }
      card.appendChild(ul);
    }

    if (c.proposedRevisionDraft && c._eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE') {
      const dBox = makeEl('div', 'draft-box');
      dBox.appendChild(makeEl('strong', '', `Proposed Revision Draft (${c.proposedRevisionDraft.sectionHeading}): `));
      dBox.appendChild(makeEl('p', '', c.proposedRevisionDraft.proposedWording));
      dBox.appendChild(
        makeEl(
          'p',
          'muted',
          `Engineering Verification: ${c.proposedRevisionDraft.engineeringVerificationQuestion}`
        )
      );
      card.appendChild(dBox);
    }

    // Human Adjudication Controls
    const adj = makeEl('div', 'adjudication-bar');
    const noteInput = makeEl('input', '');
    noteInput.type = 'text';
    noteInput.placeholder = 'Optional maintainer adjudication note...';
    noteInput.value = c._eff.humanNote || '';
    adj.appendChild(noteInput);

    const adjBtns = makeEl('div', 'btn-row');
    const decisions = [
      ['APPROVE_CANDIDATE', 'Approve Candidate', 'btn-ok'],
      ['RETAIN_CURRENT_DOCS', 'Retain Current Docs (No Edit)', ''],
      ['NEEDS_ENGINEERING_CHECK', 'Needs Engineering Check', ''],
      ['DEFER_INSUFFICIENT', 'Defer / Insufficient', ''],
    ];
    for (const [code, label, cls] of decisions) {
      const b = makeEl('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', async () => {
        try {
          const runStore = await openHarnessRunStore(indexedDB);
          try {
            const updated = await runStore.recordHumanReview(run.runId, {
              caseId: c.id,
              decision: code,
              note: noteInput.value,
            });
            await applyRunToUi(updated);
          } finally {
            runStore.close();
          }
        } catch (err) {
          setProviderAlert(`Adjudication error: ${err.message}`, 'danger');
        }
      });
      adjBtns.appendChild(b);
    }
    adj.appendChild(adjBtns);
    card.appendChild(adj);

    container.appendChild(card);
  }
}

async function refreshRunHistorySelector(selectedRunId = null) {
  const runStore = await openHarnessRunStore(indexedDB);
  try {
    state.runsList = await runStore.listRuns();
  } finally {
    runStore.close();
  }
  const sel = $('select-run-history');
  clearChildren(sel);
  if (!state.runsList.length) {
    const opt = makeEl('option', '', 'No saved runs');
    opt.value = '';
    sel.appendChild(opt);
    return;
  }
  for (const r of state.runsList) {
    const opt = makeEl(
      'option',
      '',
      `${r.runId.slice(0, 8)} · ${r.status} (${r.caseLedger?.length || 0} cases)`
    );
    opt.value = r.runId;
    if (r.runId === selectedRunId) opt.selected = true;
    sel.appendChild(opt);
  }
}

async function applyRunToUi(run) {
  state.activeRun = run;
  await refreshWorkspaceCounts();

  if (!run) {
    setStatusPill($('run-status-pill'), 'Idle', 'neutral');
    $('metrics-bar').textContent = 'Run: none | Status: IDLE';
    $('unknown-recovery-banner').hidden = true;
    renderDag(null);
    renderEventStream(null);
    renderPatternsAndExports(null);
    renderCaseCards(null);
    return;
  }

  const isRunning = run.status === 'RUNNING';
  const isUnknown = run.status === 'INTERRUPTED_NEEDS_DECISION';
  const isPaused = run.status === 'PAUSED';

  const statusTone = isRunning
    ? 'info'
    : run.status === 'COMPLETED_PENDING_HUMAN_REVIEW'
    ? 'ok'
    : isPaused
    ? 'warn'
    : isUnknown || run.status === 'FAILED'
    ? 'danger'
    : 'neutral';
  setStatusPill($('run-status-pill'), run.status, statusTone);

  const mb = $('metrics-bar');
  clearChildren(mb);
  mb.appendChild(makeEl('span', '', `Run: ${run.runId.slice(0, 8)}`));
  mb.appendChild(makeEl('span', '', `Stage: ${run.currentStage}`));
  mb.appendChild(
    makeEl('span', '', `LLM Calls: ${run.budget.modelCallsUsed}/${run.budget.maxModelCalls}`)
  );
  mb.appendChild(
    makeEl(
      'span',
      '',
      `Gate Loops: ${run.budget.gateIterationsUsed}/${run.budget.maxGateIterations}`
    )
  );

  $('unknown-recovery-banner').hidden = !isUnknown;
  $('btn-pause-run').disabled = !isRunning;
  $('btn-cancel-run').disabled = !isRunning;
  $('btn-resume-run').disabled = !(isPaused && run.currentStage !== 'DONE');
  $('btn-retry-stage').disabled = isRunning || isUnknown;
  $('btn-append-followup').disabled = isRunning || isUnknown;

  renderDag(run);
  renderEventStream(run);
  renderPatternsAndExports(run);
  renderCaseCards(run);
  await refreshRunHistorySelector(run.runId);
}

const orchestrator = createHarnessOrchestrator({
  hooks: {
    async onCheckpoint(updatedRun) {
      await applyRunToUi(updatedRun);
    },
  },
});

async function sendBackgroundMessage(type, input = {}) {
  if (!globalThis.chrome?.runtime?.sendMessage) {
    throw new Error('Chrome extension runtime messaging is unavailable outside extension context.');
  }
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, input }, res => {
      const lastErr = chrome.runtime.lastError;
      if (lastErr) {
        reject(new Error(lastErr.message));
        return;
      }
      if (!res?.ok) {
        reject(new Error(res?.error || 'Extension background action failed.'));
        return;
      }
      resolve(res.data);
    });
  });
}

async function initConsole() {
  renderDag(null);

  // Load saved provider config
  const loaded = await loadProviderConfig();
  state.providerConfig = loaded.config;
  state.apiKey = loaded.apiKey;
  $('select-provider-preset').value = state.providerConfig.presetId;
  $('input-base-url').value = state.providerConfig.baseUrl;
  $('input-model-id').value = state.providerConfig.model;
  $('input-api-key').value = state.apiKey;

  // Recover any interrupted runs safely under lock (HC-06)
  const runStore = await openHarnessRunStore(indexedDB);
  try {
    await runStore.recoverInterruptedRuns();
    const runs = await runStore.listRuns();
    state.runsList = runs;
    if (runs.length) {
      await applyRunToUi(runs[0]);
    } else {
      await refreshWorkspaceCounts();
    }
  } finally {
    runStore.close();
  }

  // Wire UI Events
  $('btn-open-full-tab').addEventListener('click', () => {
    const url = globalThis.chrome?.runtime?.getURL
      ? chrome.runtime.getURL('harness.html')
      : 'harness.html';
    if (globalThis.chrome?.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank', 'noopener');
    }
  });

  $('select-provider-preset').addEventListener('change', () => {
    const preset = PROVIDER_PRESETS[$('select-provider-preset').value];
    if (preset) {
      $('input-base-url').value = preset.baseUrl;
      $('input-model-id').value = preset.defaultModel;
      if (preset.requiresTlsTrustNote) {
        setProviderAlert(
          'Note: 192.168.51.18:19443 uses a local Caddy ECC certificate untrusted by default Windows SChannel. Prefer c3dgx0:8000/v1 unless Caddy root CA is installed.',
          'warn'
        );
      } else {
        setProviderAlert('Preset updated. Click Save Endpoint or Probe /v1/models.', 'muted');
      }
    }
  });

  $('input-public-consent').addEventListener('change', () => {
    $('btn-launch-run').disabled = !$('input-public-consent').checked;
  });

  $('btn-save-provider').addEventListener('click', async () => {
    try {
      const cfg = readProviderFormSync();
      const key = $('input-api-key').value;
      const saved = await saveProviderConfig(cfg, key);
      state.providerConfig = saved.config;
      state.apiKey = key.trim();
      setProviderAlert(
        saved.config.isExternalCloud
          ? `EXTERNAL CLOUD NOTICE: Configured ${saved.config.baseUrl}. Only PII-redacted public forum/TechDocs excerpts will be sent.`
          : `Saved endpoint ${saved.config.baseUrl} (${saved.config.model})${saved.hasSessionApiKey ? ' with session-only API key.' : '.'}`,
        saved.config.isExternalCloud ? 'warn' : 'ok'
      );
    } catch (err) {
      setProviderAlert(err.message, 'danger');
    }
  });

  $('btn-probe-provider').addEventListener('click', async () => {
    try {
      const cfg = readProviderFormSync();
      // Single-gesture permission request FIRST!
      const granted = await requestOriginsFromGesture([cfg.originPattern]);
      if (!granted) {
        setProviderAlert('Host permission declined for model endpoint.', 'warn');
        return;
      }
      const key = $('input-api-key').value.trim();
      setProviderAlert(`Probing ${cfg.baseUrl}/models ...`, 'muted');
      const res = await probeProviderConnection({
        config: cfg,
        apiKey: key,
        consent: true,
      });
      if (res.state === 'EXPECTED_MODEL_LISTED') {
        setStatusPill($('provider-pill'), `LLM Ready (${res.elapsedMs}ms)`, 'ok');
        setProviderAlert(
          `Verified: ${cfg.model} listed at ${cfg.baseUrl} (${res.elapsedMs} ms).`,
          'ok'
        );
      } else if (res.state === 'EXPECTED_MODEL_NOT_LISTED') {
        setStatusPill($('provider-pill'), 'Model Mismatch', 'warn');
        setProviderAlert(
          `Connected (${res.elapsedMs} ms), but ${cfg.model} not in list: [${res.availableModels.join(', ')}]`,
          'warn'
        );
      } else {
        setStatusPill($('provider-pill'), res.state, 'danger');
        setProviderAlert(
          `${res.state}: ${res.errorMessage || 'HTTP ' + res.httpStatus}${res.diagnosticNote ? ' — ' + res.diagnosticNote : ''}`,
          'danger'
        );
      }
    } catch (err) {
      setProviderAlert(err.message, 'danger');
    }
  });

  $('btn-load-public-pack').addEventListener('click', async () => {
    try {
      $('input-goal').value = DEFAULT_PUBLIC_PACK_GOAL;
      $('input-forum-urls').value = VERIFIED_PUBLIC_FORUM_SNAPSHOTS.map(s => s.url).join('\n');
      $('input-official-urls').value = VERIFIED_PUBLIC_TECHDOCS_URLS.join('\n');
      state.pendingPublicSnapshots = [...VERIFIED_PUBLIC_FORUM_SNAPSHOTS];

      const forumStore = await openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT });
      try {
        for (const snap of VERIFIED_PUBLIC_FORUM_SNAPSHOTS) {
          await forumStore.append(snap.html, snap.url, inertParserDoc);
        }
      } finally {
        forumStore.close();
      }
      await refreshWorkspaceCounts();
      setProviderAlert(
        'Loaded 5 SHA-256-verified public forum first-posts into local workspace and populated 9 live TechDocs URLs.',
        'ok'
      );
    } catch (err) {
      setProviderAlert(`Public pack error: ${err.message}`, 'danger');
    }
  });

  $('btn-capture-forum-tab').addEventListener('click', async () => {
    try {
      const granted = await requestOriginsFromGesture(['https://developer.zebra.com/*']);
      if (!granted) throw new Error('Host permission for developer.zebra.com was not granted.');
      const captured = await sendBackgroundMessage('CAPTURE_FORUM_TAB', {});
      const forumStore = await openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT });
      let receipt;
      try {
        receipt = await forumStore.append(captured.html, captured.url, inertParserDoc);
      } finally {
        forumStore.close();
      }
      const existing = parseUrlLinesSync('input-forum-urls');
      if (!existing.includes(receipt.sourceUrl)) {
        $('input-forum-urls').value = [...existing, receipt.sourceUrl].join('\n');
      }
      await refreshWorkspaceCounts();
      setProviderAlert(`Captured author-only forum post: ${receipt.title}`, 'ok');
    } catch (err) {
      setProviderAlert(`Forum tab capture: ${err.message}`, 'danger');
    }
  });

  $('btn-capture-techdocs-tab').addEventListener('click', async () => {
    try {
      const granted = await requestOriginsFromGesture(['https://techdocs.zebra.com/*']);
      if (!granted) throw new Error('Host permission for techdocs.zebra.com was not granted.');
      const captured = await sendBackgroundMessage('CAPTURE_TECHDOCS_TAB', {});
      const auditStore = await openVersionAuditStore(indexedDB, { limit: WORKSPACE_LIMIT });
      const officialStore = await openOfficialDocumentStore(indexedDB, { limit: WORKSPACE_LIMIT });
      try {
        const audit = await auditStore.append(captured.html, captured.url, inertParserDoc);
        if (audit.state !== 'PATH_CONTENT_VERSION_AGREE') {
          await refreshWorkspaceCounts();
          setProviderAlert(
            `Quarantined ${audit.url}: version audit returned ${audit.state} (excluded from answer evidence).`,
            'warn'
          );
          return;
        }
        const rec = await officialStore.append(captured.html, captured.url, inertParserDoc);
        const existing = parseUrlLinesSync('input-official-urls');
        if (!existing.includes(rec.url)) {
          $('input-official-urls').value = [...existing, rec.url].join('\n');
        }
        await refreshWorkspaceCounts();
        setProviderAlert(`Captured exact-edition TechDocs: ${rec.title} (${rec.edition})`, 'ok');
      } finally {
        auditStore.close();
        officialStore.close();
      }
    } catch (err) {
      setProviderAlert(`TechDocs tab capture: ${err.message}`, 'danger');
    }
  });

  $('btn-launch-run').addEventListener('click', async () => {
    try {
      const cfg = readProviderFormSync();
      const forumUrls = parseUrlLinesSync('input-forum-urls');
      const officialUrls = parseUrlLinesSync('input-official-urls');
      const neededOrigins = [cfg.originPattern];
      if (officialUrls.length) neededOrigins.push('https://techdocs.zebra.com/*');
      const forumSet = new Set(forumUrls.map(u => u.replace(/\/$/, '')));
      const matchingSnapshots = state.pendingPublicSnapshots.filter(s =>
        forumSet.has(s.url.replace(/\/$/, ''))
      );
      const snapUrls = new Set(matchingSnapshots.map(s => s.url.replace(/\/$/, '')));
      if (forumUrls.some(u => !snapUrls.has(u.replace(/\/$/, '')))) {
        neededOrigins.push('https://developer.zebra.com/*');
      }
      // Single user-gesture permission request as first await!
      const granted = await requestOriginsFromGesture(neededOrigins);
      if (!granted) {
        setProviderAlert('Required host permissions were declined.', 'warn');
        return;
      }

      const key = $('input-api-key').value.trim();
      await saveProviderConfig(cfg, key);
      state.providerConfig = cfg;
      state.apiKey = key;

      $('btn-launch-run').disabled = true;
      await orchestrator.startRun({
        goal: $('input-goal').value,
        productScope: collectSelectedProductScope(),
        providerConfig: cfg,
        apiKey: key,
        explicitConsent: $('input-public-consent').checked,
        forumUrls,
        officialUrls,
        snapshotInputs: {
          forumSnapshots: matchingSnapshots,
          officialSnapshots: [],
        },
        budget: {
          maxCases: Number($('input-max-cases').value) || 5,
          maxGateIterations: Number($('input-max-iter').value ?? 1),
          maxModelCalls: Number($('input-max-calls').value) || 14,
        },
        allowRepeatRuns: $('input-allow-repeat').checked,
      });
    } catch (err) {
      setProviderAlert(`Launch error: ${err.message}`, 'danger');
    } finally {
      $('btn-launch-run').disabled = !$('input-public-consent').checked;
    }
  });

  $('btn-pause-run').addEventListener('click', () => {
    orchestrator.requestPause();
  });

  $('btn-cancel-run').addEventListener('click', () => {
    orchestrator.cancelActiveRun();
  });

  $('btn-resume-run').addEventListener('click', async () => {
    if (!state.activeRun) return;
    try {
      if (!$('input-public-consent').checked) {
        setProviderAlert('Check the public-data consent box before resuming model execution.', 'warn');
        return;
      }
      const cfg = readProviderFormSync();
      const origins = [cfg.originPattern, 'https://techdocs.zebra.com/*'];
      if ((state.activeRun.inputs?.forumUrls || []).length) {
        origins.push('https://developer.zebra.com/*');
      }
      const granted = await requestOriginsFromGesture(origins);
      if (!granted) return;
      await orchestrator.resumeRun({
        runId: state.activeRun.runId,
        providerConfig: cfg,
        apiKey: $('input-api-key').value.trim(),
        explicitConsent: $('input-public-consent').checked,
      });
    } catch (err) {
      setProviderAlert(`Resume error: ${err.message}`, 'danger');
    }
  });

  $('btn-confirm-reset-unknown').addEventListener('click', async () => {
    if (!state.activeRun) return;
    const runStore = await openHarnessRunStore(indexedDB);
    try {
      const unknownStage =
        STAGE_ORDER.find(s => state.activeRun.stages[s]?.status === 'OUTCOME_UNKNOWN') ||
        state.activeRun.currentStage;
      const updated = await runStore.confirmResetUnknownStage(
        state.activeRun.runId,
        unknownStage,
        'Confirmed via Console UI'
      );
      await applyRunToUi(updated);
    } catch (err) {
      setProviderAlert(err.message, 'danger');
    } finally {
      runStore.close();
    }
  });

  $('btn-retry-stage').addEventListener('click', async () => {
    if (!state.activeRun) return;
    try {
      if (!$('input-public-consent').checked) {
        setProviderAlert('Check the public-data consent box before retrying model stages.', 'warn');
        return;
      }
      const cfg = readProviderFormSync();
      const origins = [cfg.originPattern, 'https://techdocs.zebra.com/*'];
      if ((state.activeRun.inputs?.forumUrls || []).length) {
        origins.push('https://developer.zebra.com/*');
      }
      const granted = await requestOriginsFromGesture(origins);
      if (!granted) return;
      await orchestrator.retryStage({
        runId: state.activeRun.runId,
        stageName: $('select-retry-stage').value,
        providerConfig: cfg,
        apiKey: $('input-api-key').value.trim(),
        explicitConsent: $('input-public-consent').checked,
      });
    } catch (err) {
      setProviderAlert(`Retry error: ${err.message}`, 'danger');
    }
  });

  $('btn-append-followup').addEventListener('click', async () => {
    if (!state.activeRun) return;
    try {
      if (!$('input-public-consent').checked) {
        setProviderAlert('Check the public-data consent box before appending follow-up cases.', 'warn');
        return;
      }
      const cfg = readProviderFormSync();
      const forumUrls = parseUrlLinesSync('input-forum-urls');
      const officialUrls = parseUrlLinesSync('input-official-urls');
      const origins = [cfg.originPattern, 'https://techdocs.zebra.com/*'];
      if (forumUrls.length) origins.push('https://developer.zebra.com/*');
      const granted = await requestOriginsFromGesture(origins);
      if (!granted) return;
      await orchestrator.appendFollowupCases({
        runId: state.activeRun.runId,
        forumUrls,
        officialUrls,
        providerConfig: cfg,
        apiKey: $('input-api-key').value.trim(),
        explicitConsent: $('input-public-consent').checked,
      });
    } catch (err) {
      setProviderAlert(`Append error: ${err.message}`, 'danger');
    }
  });

  $('select-run-history').addEventListener('change', async () => {
    const id = $('select-run-history').value;
    if (!id) return;
    try {
      const runStore = await openHarnessRunStore(indexedDB);
      try {
        const found = await runStore.getRun(id);
        if (found) {
          state.casePage = 0;
          await applyRunToUi(found);
        }
      } finally {
        runStore.close();
      }
    } catch (err) {
      setProviderAlert(`History load error: ${err.message}`, 'danger');
    }
  });

  for (const btn of document.querySelectorAll('.filter-tab')) {
    btn.addEventListener('click', () => {
      for (const b of document.querySelectorAll('.filter-tab')) b.classList.remove('is-active');
      btn.classList.add('is-active');
      state.caseFilter = btn.dataset.filter;
      state.casePage = 0;
      renderCaseCards(state.activeRun);
    });
  }

  $('btn-prev-page').addEventListener('click', () => {
    if (state.casePage > 0) {
      state.casePage -= 1;
      renderCaseCards(state.activeRun);
    }
  });

  $('btn-next-page').addEventListener('click', () => {
    state.casePage += 1;
    renderCaseCards(state.activeRun);
  });

  $('btn-close-inspector').addEventListener('click', () => {
    const modal = $('quote-inspector-modal');
    if (typeof modal.close === 'function') modal.close();
    else modal.removeAttribute('open');
  });

  // Export buttons
  $('btn-export-md').addEventListener('click', () => {
    if (!state.activeRun) return;
    const md = buildHarnessMarkdownReport(state.activeRun);
    downloadBlob(md, `zebra-techdocs-report-${state.activeRun.runId.slice(0, 8)}.md`, 'text/markdown;charset=utf-8');
  });

  $('btn-export-csv').addEventListener('click', () => {
    if (!state.activeRun) return;
    const csv = buildHarnessCsv(state.activeRun);
    downloadBlob(csv, `zebra-client-matrix-${state.activeRun.runId.slice(0, 8)}.csv`, 'text/csv;charset=utf-8');
  });

  $('btn-export-xlsx').addEventListener('click', () => {
    if (!state.activeRun) return;
    const { bytes } = buildHarnessXlsx(state.activeRun);
    downloadBlob(
      bytes,
      `zebra-client-workbook-${state.activeRun.runId.slice(0, 8)}.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  });

  $('btn-export-json').addEventListener('click', () => {
    if (!state.activeRun) return;
    downloadBlob(
      JSON.stringify(state.activeRun, null, 2),
      `zebra-harness-audit-${state.activeRun.runId.slice(0, 8)}.json`,
      'application/json;charset=utf-8'
    );
  });

  $('btn-check-storage').addEventListener('click', async () => {
    try {
      const cap = await readBrowserCapacity(navigator.storage, globalThis.chrome?.storage?.local);
      const cost = buildUsageAndMaintenanceCostSummary(state.activeRun);
      const box = $('storage-status-box');
      box.hidden = false;
      box.textContent = [
        browserCapacityText(cap),
        '',
        `Database & Server Cost: ${cost.databaseServerCost}`,
        `LLM Inference Cost: ${cost.llmInferenceCost}`,
        `Runtime Dependencies: ${cost.runtimeDependencies}`,
      ].join('\n');
    } catch (err) {
      setProviderAlert(`Storage check error: ${err.message}`, 'danger');
    }
  });

  $('btn-export-bundle').addEventListener('click', async () => {
    try {
      const [officialStore, forumStore, auditStore, runStore] = await Promise.all([
        openOfficialDocumentStore(indexedDB, { limit: WORKSPACE_LIMIT }),
        openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT }),
        openVersionAuditStore(indexedDB, { limit: WORKSPACE_LIMIT }),
        openHarnessRunStore(indexedDB),
      ]);
      try {
        const bundle = await exportWorkspaceBundle({
          officialStore,
          forumStore,
          auditStore,
          runStore,
        });
        downloadBlob(
          JSON.stringify(bundle, null, 2),
          `zebra-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`,
          'application/json;charset=utf-8'
        );
      } finally {
        officialStore.close();
        forumStore.close();
        auditStore.close();
        runStore.close();
      }
    } catch (err) {
      setProviderAlert(`Backup export error: ${err.message}`, 'danger');
    }
  });

  $('btn-import-bundle').addEventListener('click', () => {
    $('file-import-bundle').click();
  });

  $('file-import-bundle').addEventListener('change', async ev => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const [officialStore, forumStore, auditStore, runStore] = await Promise.all([
      openOfficialDocumentStore(indexedDB, { limit: WORKSPACE_LIMIT }),
      openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT }),
      openVersionAuditStore(indexedDB, { limit: WORKSPACE_LIMIT }),
      openHarnessRunStore(indexedDB),
    ]);
    try {
      const raw = JSON.parse(await file.text());
      const res = await importWorkspaceBundle(raw, {
        officialStore,
        forumStore,
        auditStore,
        runStore,
      });
      setProviderAlert(
        `Restored backup (SHA-256 verified): +${res.imported.forumReceipts} forum, +${res.imported.officialReceipts} docs, +${res.imported.harnessRuns} runs.`,
        'ok'
      );
      const runs = await runStore.listRuns();
      if (runs.length) await applyRunToUi(runs[0]);
      else await refreshWorkspaceCounts();
    } catch (err) {
      setProviderAlert(`Backup import failed: ${err.message}`, 'danger');
    } finally {
      ev.target.value = '';
      officialStore.close();
      forumStore.close();
      auditStore.close();
      runStore.close();
    }
  });
}

initConsole().catch(err => {
  setProviderAlert(`Initialization error: ${err.message}`, 'danger');
});
