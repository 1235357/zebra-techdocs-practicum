// Visual Console Controller for Zebra TechDocs Multi-Agent Research Harness (v0.55.0).
// Enforces zero-innerHTML DOM rendering, strict MV3 CSP-compliant pure-SVG topology & analytics charts
// (zero inline style="" attributes), single-gesture multi-origin permission requests (HC-03),
// service-worker-safe Open-Tab DOM Capture & Forum Link Discovery (HC-02), and live client exports.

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
  DOMAIN_SKILLS,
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
import { customerSummary, renderCustomerMarkdown } from './customer-report-summary.mjs';
import {
  buildHarnessMarkdownReport,
  buildHarnessCsv,
  buildHarnessXlsx,
  buildUsageAndMaintenanceCostSummary,
} from './harness-exporter.mjs';
import {
  VERIFIED_PUBLIC_FORUM_SNAPSHOTS,
  VERIFIED_PUBLIC_TECHDOCS_URLS,
  ZERO_URL_AUTONOMOUS_SCOUT_FORUM_URLS,
  DEFAULT_PUBLIC_PACK_GOAL,
} from './sample-public-pack.mjs';

const WORKSPACE_LIMIT = 250;
const PAGE_SIZE = 15;
const SVG_NS = 'http://www.w3.org/2000/svg';
const inertParserDoc = createInertHtmlDocument(document);

const STAGE_TITLES = Object.freeze({
  PLANNER: '1. Plan research',
  COLLECTOR: '2. Collect questions',
  TECHDOCS_SCOUT: '3. Find guides',
  RETRIEVER: '4. Retrieve evidence',
  ANALYST: '5. Assess answers',
  GOLDFISH_REVIEWER: '6. Check conclusions',
  QUALITY_GATE: '7. Verify evidence',
  PATTERN_ANALYST: '8. Find patterns',
  WRITER: '9. Draft report',
});

const STAGE_BADGES = Object.freeze({
  PLANNER: 'SCOPE',
  COLLECTOR: 'INTAKE',
  TECHDOCS_SCOUT: 'AUTO-CRAWL',
  RETRIEVER: 'EXACT-ED',
  ANALYST: 'LLM A/B',
  GOLDFISH_REVIEWER: 'COLD 0-CTX',
  QUALITY_GATE: 'PROVENANCE',
  PATTERN_ANALYST: 'LINEAGE >=2',
  WRITER: 'DIFF GATE',
});

const state = {
  providerConfig: validateProviderConfig({}),
  apiKey: '',
  modelListed: false,
  modelProbeEpoch: 0,
  launchPending: false,
  activeRun: null,
  runsList: [],
  pendingPublicSnapshots: [],
  caseFilter: 'ALL',
  casePage: 0,
  selectedStage: null,
  officialDocsByDigest: new Map(),
};

const $ = id => document.getElementById(id);

function syncLaunchAvailability() {
  const consent = $('input-public-consent').checked;
  const busy = state.launchPending || state.activeRun?.status === 'RUNNING';
  const message = busy ? 'Research task is running or starting.'
    : !state.modelListed ? 'First connect a model and verify that it is listed.'
    : !consent ? 'Model listed. Confirm public-data consent to start.'
    : 'Ready to launch. The model is listed; inference has not yet been tested.';
  $('btn-launch-run').disabled = busy || !state.modelListed || !consent;
  const status = $('launch-readiness');
  if (status) status.textContent = message;
}
function invalidateProviderProbe() {
  state.modelProbeEpoch++;
  state.modelListed = false;
  setStatusPill($('provider-pill'), 'LLM: Unchecked', 'neutral');
  syncLaunchAvailability();
  return state.modelProbeEpoch;
}
function acceptProviderProbe(epoch, result) {
  if (epoch !== state.modelProbeEpoch) return false;
  state.modelListed = result.state === 'EXPECTED_MODEL_LISTED';
  syncLaunchAvailability();
  return true;
}
function clearChildren(el) {
  if (!el) return;
  while (el.firstChild) el.removeChild(el.firstChild);
}

function makeEl(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== '') el.textContent = text;
  return el;
}

function makeSvgEl(tag, attrs = {}, text = '') {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      el.setAttribute(k, String(v));
    }
  }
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

function stageVisualPalette(status, isCurrent) {
  if (status === 'COMPLETED') {
    return { fill: '#e6f6ee', stroke: '#2c9d69', fg: '#0b5d3b', badgeBg: '#c8eedb' };
  }
  if (status === 'RUNNING' || status === 'IN_FLIGHT' || isCurrent) {
    return { fill: '#e0f2fe', stroke: '#0284c7', fg: '#0c4a6e', badgeBg: '#bae6fd' };
  }
  if (status === 'PAUSED') {
    return { fill: '#fef6e4', stroke: '#d97706', fg: '#824d05', badgeBg: '#fde68a' };
  }
  if (status === 'OUTCOME_UNKNOWN' || status === 'FAILED') {
    return { fill: '#fdecec', stroke: '#dc2626', fg: '#8f1d1d', badgeBg: '#fecaca' };
  }
  if (status === 'SKIPPED') {
    return { fill: '#f1f5f9', stroke: '#94a3b8', fg: '#475569', badgeBg: '#e2e8f0' };
  }
  return { fill: '#ffffff', stroke: '#cbd5e1', fg: '#334155', badgeBg: '#f1f5f9' };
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

function renderStageTelemetry(run) {
  const box = $('stage-telemetry-box');
  if (!box) return;
  if (!state.selectedStage) {
    box.hidden = true;
    return;
  }
  const stName = state.selectedStage;
  const skill = DOMAIN_SKILLS[stName];
  const st = run?.stages?.[stName] || { status: 'PENDING', summary: 'Not started' };
  const lines = [
    `[${STAGE_TITLES[stName] || stName}] · Skill: ${skill?.skillId || stName}@${skill?.version || '2.1.0'} · Status: ${st.status}`,
    `Purpose: ${skill?.purpose || ''}`,
  ];
  if (st.summary) lines.push(`Summary: ${st.summary}`);
  if (st.error) lines.push(`Error: ${st.error}`);

  if (stName === 'TECHDOCS_SCOUT' && run?.scoutSummary) {
    const ss = run.scoutSummary;
    lines.push(
      `Scout Telemetry: ${ss.totalNetworkFetches} live fetch(es), ${ss.admittedDocs?.length || 0} admitted, ${ss.quarantinedDocs?.length || 0} quarantined, ${ss.skippedCoveredAuthors || 0} local-cache covered.`
    );
    for (const ad of (ss.admittedDocs || []).slice(0, 6)) {
      lines.push(`  + [${ad.edition}] ${ad.url}`);
    }
  }

  const stageCalls = (run?.llmLedger || []).filter(c => c.stageName === stName);
  if (stageCalls.length > 0) {
    lines.push(`LLM Ledger Calls (${stageCalls.length}):`);
    for (const c of stageCalls) {
      lines.push(
        `  • ${c.subStage} (iter ${c.iteration}, batch ${c.batchIndex + 1}) -> ${c.status}${c.elapsedMs ? ` (${c.elapsedMs} ms)` : ''}`
      );
    }
  }
  box.textContent = lines.join('\n');
  box.hidden = false;
}

function renderLegionTopologySvg(run) {
  const wrap = $('legion-topology-svg-wrap');
  if (!wrap) return;
  clearChildren(wrap);

  const svg = makeSvgEl('svg', {
    class: 'topology-svg',
    viewBox: '0 0 880 186',
    role: 'img',
    'aria-label': '9-Role EGM Multi-Agent Pipeline Topology',
  });

  // Arrow marker definition
  const defs = makeSvgEl('defs');
  const marker = makeSvgEl('marker', {
    id: 'arrow-head',
    viewBox: '0 0 10 10',
    refX: '8',
    refY: '5',
    markerWidth: '6',
    markerHeight: '6',
    orient: 'auto-start-reverse',
  });
  marker.appendChild(makeSvgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#64748b' }));
  defs.appendChild(marker);

  const loopMarker = makeSvgEl('marker', {
    id: 'arrow-loop',
    viewBox: '0 0 10 10',
    refX: '8',
    refY: '5',
    markerWidth: '6',
    markerHeight: '6',
    orient: 'auto-start-reverse',
  });
  loopMarker.appendChild(makeSvgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#0284c7' }));
  defs.appendChild(loopMarker);
  svg.appendChild(defs);

  // Node coordinates: 5 nodes on top row, 4 nodes on bottom row
  const nodeW = 152;
  const nodeH = 56;
  const coords = {
    PLANNER: { x: 14, y: 16 },
    COLLECTOR: { x: 188, y: 16 },
    TECHDOCS_SCOUT: { x: 362, y: 16 },
    RETRIEVER: { x: 536, y: 16 },
    ANALYST: { x: 710, y: 16 },
    GOLDFISH_REVIEWER: { x: 100, y: 112 },
    QUALITY_GATE: { x: 310, y: 112 },
    PATTERN_ANALYST: { x: 520, y: 112 },
    WRITER: { x: 710, y: 112 },
  };

  // Forward pipeline edges
  const edges = [
    ['PLANNER', 'COLLECTOR'],
    ['COLLECTOR', 'TECHDOCS_SCOUT'],
    ['TECHDOCS_SCOUT', 'RETRIEVER'],
    ['RETRIEVER', 'ANALYST'],
    ['GOLDFISH_REVIEWER', 'QUALITY_GATE'],
    ['QUALITY_GATE', 'PATTERN_ANALYST'],
    ['PATTERN_ANALYST', 'WRITER'],
  ];

  for (const [from, to] of edges) {
    const a = coords[from];
    const b = coords[to];
    svg.appendChild(
      makeSvgEl('line', {
        x1: a.x + nodeW,
        y1: a.y + nodeH / 2,
        x2: b.x - 3,
        y2: b.y + nodeH / 2,
        stroke: '#64748b',
        'stroke-width': '1.7',
        'marker-end': 'url(#arrow-head)',
      })
    );
  }

  // Row 1 -> Row 2 transition (ANALYST -> GOLDFISH_REVIEWER cold-isolated boundary)
  const an = coords.ANALYST;
  const gf = coords.GOLDFISH_REVIEWER;
  svg.appendChild(
    makeSvgEl('path', {
      d: `M ${an.x + nodeW / 2} ${an.y + nodeH} L ${an.x + nodeW / 2} 90 L ${gf.x + nodeW / 2} 90 L ${gf.x + nodeW / 2} ${gf.y - 3}`,
      fill: 'none',
      stroke: '#64748b',
      'stroke-width': '1.6',
      'marker-end': 'url(#arrow-head)',
    })
  );

  // Quality Gate -> TechDocs Scout / Retriever iterative feedback loop arc
  const qg = coords.QUALITY_GATE;
  const sc = coords.TECHDOCS_SCOUT;
  const loopsUsed = run?.budget?.gateIterationsUsed || 0;
  const maxLoops = run?.budget?.maxGateIterations ?? 1;
  svg.appendChild(
    makeSvgEl('path', {
      d: `M ${qg.x + nodeW / 2 + 24} ${qg.y} C ${qg.x + nodeW / 2 + 24} 84, ${sc.x + nodeW / 2} 96, ${sc.x + nodeW / 2} ${sc.y + nodeH + 4}`,
      fill: 'none',
      stroke: '#0284c7',
      'stroke-width': loopsUsed > 0 ? '2.1' : '1.4',
      'stroke-dasharray': '4 3',
      'marker-end': 'url(#arrow-loop)',
    })
  );
  svg.appendChild(
    makeSvgEl(
      'text',
      {
        x: (qg.x + sc.x + nodeW) / 2 + 34,
        y: 101,
        fill: '#0369a1',
        'font-size': '10',
        'font-weight': '700',
        'font-family': 'monospace',
      },
      `Gate Loop ${loopsUsed}/${maxLoops}`
    )
  );

  // Render each of the 9 agent nodes
  for (const stName of STAGE_ORDER) {
    const pos = coords[stName];
    if (!pos) continue;
    const st = run?.stages?.[stName] || { status: 'PENDING' };
    const isCurrent = run?.status === 'RUNNING' && run?.currentStage === stName;
    const isSelected = state.selectedStage === stName;
    const pal = stageVisualPalette(st.status, isCurrent);
    const callCount = (run?.llmLedger || []).filter(
      x => x.stageName === stName && x.status === 'COMPLETED'
    ).length;

    const g = makeSvgEl('g', {
      class: 'svg-agent-group',
      'data-stage': stName,
    });
    g.addEventListener('click', () => {
      state.selectedStage = state.selectedStage === stName ? null : stName;
      renderLegionTopologySvg(state.activeRun);
      renderDag(state.activeRun);
      renderStageTelemetry(state.activeRun);
    });

    g.appendChild(
      makeSvgEl('rect', {
        class: 'svg-agent-box',
        x: pos.x,
        y: pos.y,
        width: nodeW,
        height: nodeH,
        rx: '7',
        fill: pal.fill,
        stroke: isSelected ? '#0c4a6e' : pal.stroke,
        'stroke-width': isSelected ? '2.6' : isCurrent ? '2.2' : '1.4',
      })
    );

    // Role title
    g.appendChild(
      makeSvgEl(
        'text',
        {
          x: pos.x + 8,
          y: pos.y + 18,
          fill: pal.fg,
          'font-size': '11.2',
          'font-weight': '700',
        },
        STAGE_TITLES[stName] || stName
      )
    );

    // Role specialty badge
    g.appendChild(
      makeSvgEl('rect', {
        x: pos.x + 8,
        y: pos.y + 25,
        width: 72,
        height: 14,
        rx: '3',
        fill: pal.badgeBg,
      })
    );
    g.appendChild(
      makeSvgEl(
        'text',
        {
          x: pos.x + 12,
          y: pos.y + 35,
          fill: pal.fg,
          'font-size': '8.8',
          'font-weight': '700',
          'font-family': 'monospace',
        },
        STAGE_BADGES[stName] || ''
      )
    );

    // Status + Call / Scout count
    const rightMeta =
      stName === 'TECHDOCS_SCOUT' && run?.scoutSummary
        ? `+${run.scoutSummary.admittedDocs?.length || 0} docs`
        : callCount > 0
        ? `${callCount} call${callCount > 1 ? 's' : ''}`
        : st.status.slice(0, 9);
    g.appendChild(
      makeSvgEl(
        'text',
        {
          x: pos.x + nodeW - 8,
          y: pos.y + 49,
          fill: pal.fg,
          'font-size': '9.2',
          'font-family': 'monospace',
          'text-anchor': 'end',
        },
        rightMeta
      )
    );

    svg.appendChild(g);
  }

  wrap.appendChild(svg);
}

function renderDag(run) {
  const grid = $('dag-grid');
  const active = document.activeElement;
  const focusedStage = grid.contains(active) ? active.dataset.stage : null;
  const groupNames = {PLANNER:'intake', COLLECTOR:'intake', TECHDOCS_SCOUT:'intake',
    RETRIEVER:'review', ANALYST:'review', GOLDFISH_REVIEWER:'review', QUALITY_GATE:'review',
    PATTERN_ANALYST:'synthesis', WRITER:'synthesis'};
  clearChildren(grid);
  for (const stName of STAGE_ORDER) {
    const st = run?.stages?.[stName] || { status: 'PENDING', summary: 'Waiting' };
    const selected = state.selectedStage === stName;
    const card = makeEl('button', `stage-node${selected ? ' is-selected' : ''}`);
    card.type = 'button';
    card.dataset.status = st.status;
    card.dataset.stage = stName;
    card.dataset.phase = groupNames[stName] || 'review';
    card.setAttribute('aria-pressed', String(selected));
    card.setAttribute('aria-controls', 'stage-telemetry-box');
    card.addEventListener('click', () => {
      state.selectedStage = selected ? null : stName;
      renderLegionTopologySvg(state.activeRun);
      renderDag(state.activeRun);
      renderStageTelemetry(state.activeRun);
    });
    const hdr = makeEl('span', 'stage-header');
    hdr.appendChild(makeEl('span', '', STAGE_TITLES[stName] || stName));
    hdr.appendChild(makeEl('span', 'stage-status', st.status));
    card.appendChild(hdr);
    grid.appendChild(card);
    if (focusedStage === stName) card.focus({preventScroll:true});
  }
}

function renderHorizontalBarSvg(title, rows, total) {
  const card = makeEl('div', 'chart-card');
  card.appendChild(makeEl('h3', '', title));

  const rowH = 24;
  const svgH = Math.max(40, rows.length * rowH + 10);
  const svg = makeSvgEl('svg', {
    class: 'analytics-svg',
    viewBox: `0 0 360 ${svgH}`,
    role: 'img',
    'aria-label': title,
  });

  const safeTotal = Math.max(1, total);
  const barStartX = 148;
  const maxBarW = 156;

  rows.forEach((r, idx) => {
    const y = 6 + idx * rowH;
    const w = Math.max(r.count > 0 ? 5 : 0, Math.round((r.count / safeTotal) * maxBarW));
    const pct = total > 0 ? Math.round((r.count / total) * 100) : 0;

    svg.appendChild(
      makeSvgEl(
        'text',
        {
          x: '2',
          y: y + 13,
          fill: '#334155',
          'font-size': '10.2',
          'font-weight': '600',
        },
        r.label
      )
    );
    svg.appendChild(
      makeSvgEl('rect', {
        x: barStartX,
        y: y + 2,
        width: maxBarW,
        height: '14',
        rx: '3',
        fill: '#eef2f6',
      })
    );
    if (w > 0) {
      svg.appendChild(
        makeSvgEl('rect', {
          x: barStartX,
          y: y + 2,
          width: w,
          height: '14',
          rx: '3',
          fill: r.color,
        })
      );
    }
    svg.appendChild(
      makeSvgEl(
        'text',
        {
          x: barStartX + maxBarW + 6,
          y: y + 13,
          fill: '#1e293b',
          'font-size': '10',
          'font-family': 'monospace',
        },
        `${r.count} (${pct}%)`
      )
    );
  });

  card.appendChild(svg);
  return card;
}

function renderAnalyticsChartsSvg(run, patterns) {
  const wrap = $('analytics-charts-wrap');
  if (!wrap) return;
  clearChildren(wrap);

  const ledger = run?.caseLedger || [];
  if (!ledger.length) return;

  const total = patterns.totalUniqueCases || ledger.length;

  // Chart 1: Catherine's Editorial Actionability Breakdown
  const dispCard = renderHorizontalBarSvg(
    'Case decisions (unique forum cases)',
    [
      { label: 'Review Candidates', count: patterns.reviewCandidateCount, color: '#d97706' },
      { label: 'Negative Controls', count: patterns.noChangeCount, color: '#16a34a' },
      { label: 'Unresolved / Capped', count: patterns.unresolvedCount, color: '#64748b' },
    ],
    total
  );
  wrap.appendChild(dispCard);

  // Chart 2: Raj's Pre-Post Find/Apply (Outcome A) vs Post-Post AI Answerability (Outcome B)
  const countBy = fn => ledger.filter(fn).length;
  const rajCard = renderHorizontalBarSvg(
    'Raj Goal: Outcome A (Find/Apply) & Outcome B (AI Answer)',
    [
      {
        label: 'A: Direct & Complete',
        count: countBy(c => c.humanFindApply === 'DIRECT_AND_COMPLETE'),
        color: '#16a34a',
      },
      {
        label: 'A: Multi-Page / Gap',
        count: countBy(
          c =>
            c.humanFindApply === 'FRAGMENTED_MULTI_PAGE' ||
            c.humanFindApply === 'TERMINOLOGY_OR_CONTRACT_CONFLICT'
        ),
        color: '#d97706',
      },
      {
        label: 'B: AI Complete',
        count: countBy(c => c.answerability === 'COMPLETE'),
        color: '#0284c7',
      },
      {
        label: 'B: AI Partial/Capped',
        count: countBy(c => c.answerability === 'PARTIAL'),
        color: '#6366f1',
      },
      {
        label: 'B: AI Insufficient',
        count: countBy(c => c.answerability === 'INSUFFICIENT'),
        color: '#94a3b8',
      },
    ],
    ledger.length
  );
  wrap.appendChild(rajCard);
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

function revealCustomerCase(runId, caseId) {
  const active = state.activeRun;
  if (!active || active.runId !== runId || !Array.isArray(active.caseLedger)) return false;
  const index = active.caseLedger.findIndex(c => c.id === caseId);
  if (index < 0) return false;
  state.caseFilter = 'ALL';
  state.casePage = Math.floor(index / PAGE_SIZE);
  for (const filter of document.querySelectorAll('.filter-tab')) {
    const selected = filter.dataset.filter === 'ALL';
    filter.classList.toggle('is-active', selected);
    filter.setAttribute('aria-pressed', String(selected));
  }
  renderCaseCards(active);
  const card = Array.from($('cases-container').querySelectorAll('.case-card')).find(c => c.dataset.caseId === caseId);
  if (!card) return false;
  card.focus();
  card.scrollIntoView({block: 'start'});
  return true;
}

function renderCustomerDecision(run) {
  const target = $('customer-result-summary');
  const button = $('btn-export-customer-md');
  if (!target || !button) return;
  clearChildren(target);
  button.disabled = true;
  const msg = (text) => target.appendChild(makeEl('p', '', text));
  if (!run || !Array.isArray(run.caseLedger)) { msg('No run selected. Choose a public question to start.'); return; }
  try {
    const s = customerSummary(run);
    target.appendChild(makeEl('h3', '', s.decision));
    msg(s.status + ' · ' + s.total + ' unique cases.');
    const outcomes = makeEl('div', 'customer-outcome-grid');
    const card = (title, kind, items) => {
      const block = makeEl('section', 'customer-outcome-card');
      block.dataset.outcome = kind;
      block.appendChild(makeEl('h4', '', title));
      const list = makeEl('ul', 'customer-outcome-values');
      for (const [label, value, needsReview] of items) {
        const row = makeEl('li', needsReview ? 'needs-review' : '');
        row.appendChild(makeEl('span', '', label));
        row.appendChild(makeEl('strong', '', String(value)));
        list.appendChild(row);
      }
      block.appendChild(list);
      outcomes.appendChild(block);
    };
    card('Improve existing documentation', 'documentation', [
      ['Review candidates', s.doc.DOCUMENTATION_REVIEW_CANDIDATE, false],
      ['Provisionally retain', s.doc.NO_CHANGE_CANDIDATE, false],
      ['Need more evidence', s.doc.UNRESOLVED, true],
    ]);
    card('Answer from existing documentation', 'support', [
      ['Complete according to run', s.answers.COMPLETE, false],
      ['Partially supported', s.answers.PARTIAL, false],
      ['Insufficient evidence', s.answers.INSUFFICIENT, true],
      ['Unknown', s.answers.UNKNOWN, true],
    ]);
    target.appendChild(outcomes);
    msg(s.patterns ? `${s.patterns} candidate patterns; ${s.confirmedPatterns} human-confirmed candidates. Review supporting cases below.` : 'No recurring pattern established in this run.');
    for (const pattern of s.patternDetails) {
      const detail = makeEl('details', 'customer-outcome-card');
      detail.appendChild(makeEl('summary', '', `${pattern.title} · ${pattern.independentCases} independent cases`));
      detail.appendChild(makeEl('p', '', `${pattern.scope}. ${pattern.status}.`));
      detail.appendChild(makeEl('p', '', `Next step: ${pattern.action}`));
      const evidence = makeEl('ul', '');
      const link = (url, label) => {
        const a = makeEl('a', '', label); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
      };
      for (const row of pattern.supporting) {
        const item = makeEl('li', '');
        item.appendChild(link(row.forumUrl, row.title));
        const review = makeEl('button', '', 'Review evidence and draft');
        review.type = 'button';
        review.addEventListener('click', () => {
          if (!revealCustomerCase(run.runId, row.id)) review.textContent = 'Case not available in the selected run';
        });
        item.appendChild(review);
        if (row.officialLinks.length) {
          const sources = makeEl('ul', '');
          for (const [i, url] of row.officialLinks.entries()) {
            const source = makeEl('li', ''); source.appendChild(link(url, `Official source ${i+1}`)); sources.appendChild(source);
          }
          item.appendChild(sources);
        } else item.appendChild(makeEl('p', '', 'No accepted official citation recorded.'));
        evidence.appendChild(item);
      }
      detail.appendChild(evidence); target.appendChild(detail);
    }
    // The summary remains useful when no recurring pattern passes the gate.
    // Every listed case is from this run's deduplicated public ledger.
    const nextGroups = [
      ['DOCUMENTATION_REVIEW_CANDIDATE', 'Review possible documentation changes'],
      ['UNRESOLVED', 'Resolve missing evidence'],
      ['NO_CHANGE_CANDIDATE', 'Consider keeping current guidance'],
    ];
    for (const [disposition, label] of nextGroups) {
      const rows = s.rows.filter(row => row.disposition === disposition);
      if (!rows.length) continue;
      const detail = makeEl('details', 'customer-case-group');
      detail.appendChild(makeEl('summary', '', label + ' · ' + rows.length));
      const list = makeEl('ul', 'customer-case-actions');
      for (const row of rows) {
        const item = makeEl('li', 'customer-case-action');
        const question = makeEl('a', '', row.title);
        question.href = row.forumUrl; question.target = '_blank'; question.rel = 'noopener noreferrer';
        item.appendChild(question);
        const evidenceCount = row.officialLinks.length;
        item.appendChild(makeEl('p', 'muted', (evidenceCount ? evidenceCount + ' accepted official source(s)' : 'No accepted official citation') + ' · ' + (row.humanReviewed ? 'human decision recorded' : 'human review pending')));
        const action = makeEl('button', '', 'Open case evidence');
        action.type = 'button';
        action.addEventListener('click', () => {
          if (!revealCustomerCase(run.runId, row.id)) action.textContent = 'Case unavailable in the selected run';
        });
        item.appendChild(action);
        list.appendChild(item);
      }
      detail.appendChild(list);
      target.appendChild(detail);
    }
    msg('A retain decision does not prove that the answer is complete. Review source links and case evidence before approving any change.');
    button.disabled = false;
  } catch {
    msg('The compact report cannot be established from this run. Review the detailed audit and public source identities.');
  }
}

function renderPatternsAndExports(run) {
  renderCustomerDecision(run);
  const container = $('pattern-summary-container');
  clearChildren(container);
  clearChildren($('analytics-charts-wrap'));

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

  renderAnalyticsChartsSvg(run, patterns);

  const summaryBar = makeEl('div', 'btn-row');
  summaryBar.appendChild(makeEl('span', 'pill pill-info', `Unique Cases: ${patterns.totalUniqueCases}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-warn', `Review Candidates: ${patterns.reviewCandidateCount}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-ok', `Negative Controls (No Edit): ${patterns.noChangeCount}`));
  summaryBar.appendChild(makeEl('span', 'pill', `Unresolved: ${patterns.unresolvedCount}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-info', `Candidate patterns (separate count): ${patterns.establishedCandidatePatterns}`));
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
        patterns.reviewCandidateCount > 0
          ? 'Documentation review candidates exist, but no cross-case pattern has met the evidence threshold yet. Review individual cases below.'
          : 'No documentation review candidates have been identified in this run so far. Review no-change and unresolved cases before drawing conclusions.'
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
    card.dataset.caseId = c.id;
    card.tabIndex = -1;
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

    // Outcome B (Raj Goal): Highlighted Grounded Forum Reply Draft with 1-click copy
    const outBBox = makeEl('div', 'outcome-b-box');
    const outBHdr = makeEl('div', 'outcome-b-header');
    const outBTitle = makeEl('span', 'outcome-b-label', 'Outcome B · Grounded Forum Reply Draft');
    outBHdr.appendChild(outBTitle);

    const outBActions = makeEl('div', 'btn-row');
    const ansTone =
      c.answerability === 'COMPLETE' ? 'ok' : c.answerability === 'PARTIAL' ? 'warn' : 'neutral';
    const ansPill = makeEl('span', '');
    setStatusPill(
      ansPill,
      c.answerability === 'COMPLETE'
        ? 'AI Complete (Review Ready)'
        : c.answerability === 'PARTIAL'
        ? 'AI Partial / Capped'
        : 'AI Insufficient',
      ansTone
    );
    outBActions.appendChild(ansPill);

    const copyBtn = makeEl('button', '', 'Copy Draft');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', async () => {
      const citedUrls = [...new Set((c.evidence || []).map(e => e.url).filter(Boolean))].slice(0, 3);
      const draftPayload = [
        c.cautiousAnswer || '',
        citedUrls.length ? `\nOfficial TechDocs References:\n- ${citedUrls.join('\n- ')}` : '',
      ]
        .join('')
        .trim();
      try {
        await navigator.clipboard.writeText(draftPayload);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => {
          copyBtn.textContent = 'Copy Draft';
        }, 1600);
      } catch {
        copyBtn.textContent = 'Copy Blocked';
      }
    });
    outBActions.appendChild(copyBtn);
    outBHdr.appendChild(outBActions);
    outBBox.appendChild(outBHdr);
    outBBox.appendChild(makeEl('p', 'outcome-b-text', c.cautiousAnswer || 'No grounded answer synthesized.'));
    card.appendChild(outBBox);

    card.appendChild(makeEl('p', 'muted', `Missing / Unverified Context: ${c.missingContext}`));
    card.appendChild(makeEl('p', 'muted', `Gate Rationale: ${c.gateReason}`));

    if (c.verifiedClaims?.length) {
      card.appendChild(makeEl('h3', '', `Verified Exact-Quote Claims (${c.verifiedClaims.length})`));
      const ul = makeEl('ul', 'claim-list');
      for (const vc of c.verifiedClaims) {
        const li = makeEl('li', '');
        const roleLabel =
          vc.originRole === 'GOLDFISH'
            ? 'Goldfish'
            : vc.originRole === 'ANALYST'
            ? 'Analyst'
            : String(vc.id || '').startsWith('G')
            ? 'Goldfish'
            : 'Analyst';
        li.appendChild(makeEl('span', 'role-chip', roleLabel));
        li.appendChild(document.createTextNode(`${vc.text} `));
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
      const dHdr = makeEl('div', 'case-card-header');
      dHdr.appendChild(
        makeEl('strong', '', `Proposed Revision Draft · Section: ${c.proposedRevisionDraft.sectionHeading}`)
      );
      dHdr.appendChild(makeEl('span', 'pill pill-info', c.proposedRevisionDraft.editType || 'CLARIFICATION_NOTE'));
      dBox.appendChild(dHdr);

      const diffGrid = makeEl('div', 'revision-diff-grid');
      const origCol = makeEl('div', 'diff-col diff-col-original');
      origCol.appendChild(makeEl('span', 'diff-col-label', 'ORIGINAL VERBATIM TECHDOCS EXCERPT'));
      origCol.appendChild(makeEl('div', '', `"${c.proposedRevisionDraft.originalExcerpt}"`));
      diffGrid.appendChild(origCol);

      const propCol = makeEl('div', 'diff-col diff-col-proposed');
      propCol.appendChild(makeEl('span', 'diff-col-label', 'CANDIDATE CLARIFICATION DRAFT'));
      propCol.appendChild(makeEl('div', '', c.proposedRevisionDraft.proposedWording));
      diffGrid.appendChild(propCol);

      dBox.appendChild(diffGrid);
      dBox.appendChild(
        makeEl(
          'p',
          'muted',
          `Mandatory Engineering Verification: ${c.proposedRevisionDraft.engineeringVerificationQuestion}`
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

function renderRunProgress(run) {
  const progress = $('run-stage-progress');
  const status = $('run-progress-status');
  if (!progress || !status) return;
  const completed = STAGE_ORDER.filter(name => run?.stages?.[name]?.status === 'COMPLETED').length;
  const skipped = STAGE_ORDER.filter(name => run?.stages?.[name]?.status === 'SKIPPED').length;
  progress.max = STAGE_ORDER.length;
  progress.value = completed + skipped;
  const current = STAGE_TITLES[run?.currentStage] || 'No active stage';
  const stateLabel = {
    RUNNING: 'Running', PAUSED: 'Paused',
    INTERRUPTED_NEEDS_DECISION: 'Interrupted; review before retrying',
    COMPLETED_PENDING_HUMAN_REVIEW: 'Finished; human review pending',
    FAILED: 'Failed', CANCELLED: 'Cancelled',
  }[run?.status] || 'Status unavailable';
  const message = run ? `${stateLabel}. ${completed} completed, ${skipped} skipped, out of ${STAGE_ORDER.length} stages. ${run.status === 'RUNNING' ? current : 'Stage completion is not evidence approval.'}` : 'No run selected.';
  if (status.textContent !== message) status.textContent = message;
}

async function applyRunToUi(run) {
  state.activeRun = run;
  renderRunProgress(run);
  await refreshWorkspaceCounts();

  if (!run) {
    setStatusPill($('run-status-pill'), 'Idle', 'neutral');
    $('metrics-bar').textContent = 'Run: none | Status: IDLE';
    $('unknown-recovery-banner').hidden = true;
    renderLegionTopologySvg(null);
    renderDag(null);
    renderStageTelemetry(null);
    renderEventStream(null);
    renderPatternsAndExports(null);
    renderCaseCards(null);
    syncLaunchAvailability();
    return;
  }

  const isRunning = run.status === 'RUNNING';
  const isUnknown = run.status === 'INTERRUPTED_NEEDS_DECISION';
  const isPaused = run.status === 'PAUSED';
  syncLaunchAvailability();

  const statusTone = isRunning
    ? 'info'
    : run.status === 'COMPLETED_PENDING_HUMAN_REVIEW'
    ? 'warn'
    : isPaused
    ? 'warn'
    : isUnknown || run.status === 'FAILED'
    ? 'danger'
    : 'neutral';
  setStatusPill($('run-status-pill'), run.status, statusTone);

  // Historical call counts are not a current connectivity check.
  const completedLlmCount = (run.llmLedger || []).filter(x => x.status === 'COMPLETED').length;
  const provPill = $('provider-pill');
  if (
    completedLlmCount > 0 &&
    provPill &&
    (provPill.textContent === 'LLM: Unchecked' || provPill.textContent.startsWith('Prior run:'))
  ) {
    setStatusPill(
      provPill,
      `Prior run: ${completedLlmCount} ${completedLlmCount === 1 ? 'call' : 'calls'}`,
      'neutral'
    );
  }
  const provAlert = $('provider-alert');
  if (
    run.status === 'COMPLETED_PENDING_HUMAN_REVIEW' &&
    provAlert &&
    /^(?:Running|Resuming)\s+9-role/i.test(provAlert.textContent || '')
  ) {
    setProviderAlert(
      `Completed run ${run.runId.slice(0, 8)} via ${run.providerSnapshot?.model || 'LLM'} (${completedLlmCount} calls).`,
      'ok'
    );
  }

  const scoutCount = run.scoutSummary?.admittedDocs?.length || 0;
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
  mb.appendChild(makeEl('span', '', `Scouted Docs: ${scoutCount}`));

  $('unknown-recovery-banner').hidden = !isUnknown;
  $('btn-pause-run').disabled = !isRunning;
  $('btn-cancel-run').disabled = !isRunning;
  $('btn-resume-run').disabled = !(isPaused && run.currentStage !== 'DONE');
  $('btn-retry-stage').disabled = isRunning || isUnknown;
  $('btn-append-followup').disabled = isRunning || isUnknown;

  renderLegionTopologySvg(run);
  renderDag(run);
  renderStageTelemetry(run);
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
  renderLegionTopologySvg(null);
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

  syncLaunchAvailability();
  for (const id of ['input-base-url', 'input-model-id', 'input-api-key']) {
    $(id).addEventListener('input', invalidateProviderProbe);
  }

  $('select-provider-preset').addEventListener('change', () => {
    invalidateProviderProbe();
    const preset = PROVIDER_PRESETS[$('select-provider-preset').value];
    if (preset) {
      $('input-base-url').value = preset.baseUrl;
      $('input-model-id').value = preset.defaultModel;
      if (preset.requiresTlsTrustNote) {
        setProviderAlert(
          'Note: 192.168.51.18:19443 uses a local Caddy ECC certificate untrusted by default Windows SChannel. Prefer c3dgx0:8000/v1 unless Caddy root CA is installed.',
          'warn'
        );
      } else if (preset.isExternalCloud) {
        setProviderAlert(
          `${preset.label}: paste your API key above (kept RAM-only in session storage) and click Probe /v1/models.`,
          'muted'
        );
      } else {
        setProviderAlert('Preset updated. Click Save Endpoint or Probe /v1/models.', 'muted');
      }
    }
  });

  $('input-public-consent').addEventListener('change', syncLaunchAvailability);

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
    const epoch = invalidateProviderProbe();
    try {
      const cfg = readProviderFormSync();
      const granted = await requestOriginsFromGesture([cfg.originPattern]);
      if (epoch !== state.modelProbeEpoch) return;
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
      if (!acceptProviderProbe(epoch, res)) return;
      if (res.state === 'EXPECTED_MODEL_LISTED') {
        setStatusPill($('provider-pill'), `Model listed (${res.elapsedMs}ms)`, 'ok');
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
      if (epoch !== state.modelProbeEpoch) return;
      setProviderAlert(err.message, 'danger');
    }
  });

  $('btn-load-public-pack').addEventListener('click', async () => {
    try {
      $('input-goal').value = DEFAULT_PUBLIC_PACK_GOAL;
      $('input-forum-urls').value = VERIFIED_PUBLIC_FORUM_SNAPSHOTS.map(s => s.url).join('\n');
      $('input-official-urls').value = VERIFIED_PUBLIC_TECHDOCS_URLS.join('\n');
      $('input-max-cases').value = String(VERIFIED_PUBLIC_FORUM_SNAPSHOTS.length);
      $('input-max-calls').value = '28';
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
        `Loaded ${VERIFIED_PUBLIC_FORUM_SNAPSHOTS.length} SHA-256-verified public forum first-posts into local workspace and populated ${VERIFIED_PUBLIC_TECHDOCS_URLS.length} live TechDocs URLs.`,
        'ok'
      );
    } catch (err) {
      setProviderAlert(`Public pack error: ${err.message}`, 'danger');
    }
  });

  $('btn-load-zero-url-scout').addEventListener('click', async () => {
    try {
      const targetSet = new Set(ZERO_URL_AUTONOMOUS_SCOUT_FORUM_URLS);
      const selectedSnaps = VERIFIED_PUBLIC_FORUM_SNAPSHOTS.filter(s => targetSet.has(s.url));
      $('input-goal').value = DEFAULT_PUBLIC_PACK_GOAL;
      $('input-forum-urls').value = selectedSnaps.map(s => s.url).join('\n');
      $('input-official-urls').value = '';
      $('input-auto-scout').checked = true;
      $('input-max-cases').value = String(selectedSnaps.length);
      $('input-max-calls').value = '16';
      state.pendingPublicSnapshots = [...selectedSnaps];

      const forumStore = await openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT });
      try {
        for (const snap of selectedSnaps) {
          await forumStore.append(snap.html, snap.url, inertParserDoc);
        }
      } finally {
        forumStore.close();
      }
      await refreshWorkspaceCounts();
      setProviderAlert(
        `Zero-URL Autonomous Scout Mode ready: loaded ${selectedSnaps.length} forum questions with ZERO manual TechDocs URLs. TECHDOCS_SCOUT will auto-crawl live techdocs.zebra.com hubs on launch.`,
        'ok'
      );
    } catch (err) {
      setProviderAlert(`Zero-URL Scout preset error: ${err.message}`, 'danger');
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

  $('btn-discover-forum-links').addEventListener('click', async () => {
    try {
      const granted = await requestOriginsFromGesture(['https://developer.zebra.com/*']);
      if (!granted) throw new Error('Host permission for developer.zebra.com was not granted.');
      const res = await sendBackgroundMessage('DISCOVER_OPEN_FORUM_LINKS', {});
      const discovered = res.discoveredForumUrls || [];
      if (!discovered.length) {
        setProviderAlert(
          `No canonical /content/... or /thread/... forum topic links found on ${res.pageUrl || 'open tab'}.`,
          'warn'
        );
        return;
      }
      const existing = parseUrlLinesSync('input-forum-urls');
      const merged = [...new Set([...existing, ...discovered])];
      $('input-forum-urls').value = merged.join('\n');
      setProviderAlert(
        `Discovered ${discovered.length} canonical forum topic URL(s) from open tab (${merged.length} total queued).`,
        'ok'
      );
    } catch (err) {
      setProviderAlert(`Forum link discovery: ${err.message}`, 'danger');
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
    if (state.launchPending || state.activeRun?.status === 'RUNNING' || !state.modelListed || !$('input-public-consent').checked) return;
    const launchEpoch = state.modelProbeEpoch;
    state.launchPending = true;
    syncLaunchAvailability();
    try {
      const cfg = readProviderFormSync();
      const forumUrls = parseUrlLinesSync('input-forum-urls');
      const officialUrls = parseUrlLinesSync('input-official-urls');
      const autoScout = $('input-auto-scout').checked;
      const neededOrigins = [cfg.originPattern];
      if (officialUrls.length || autoScout) {
        neededOrigins.push('https://techdocs.zebra.com/*');
      }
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
      if (launchEpoch !== state.modelProbeEpoch || !$('input-public-consent').checked) {
        setProviderAlert('Model settings or consent changed; verify the model before starting again.', 'warn');
        return;
      }
      if (!granted) {
        setProviderAlert('Required host permissions were declined.', 'warn');
        return;
      }

      const key = $('input-api-key').value.trim();
      await saveProviderConfig(cfg, key);
      if (launchEpoch !== state.modelProbeEpoch || !$('input-public-consent').checked) {
        setProviderAlert('Model settings or consent changed; verify the model before starting again.', 'warn');
        return;
      }
      state.providerConfig = cfg;
      state.apiKey = key;

      syncLaunchAvailability();
      setProviderAlert(`Running 9-role research pipeline via ${cfg.model}...`, 'ok');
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
          maxCases: Number($('input-max-cases').value) || 10,
          maxGateIterations: Number($('input-max-iter').value ?? 1),
          maxModelCalls: Number($('input-max-calls').value) || 24,
        },
        allowRepeatRuns: $('input-allow-repeat').checked,
        autoScoutTechDocs: autoScout,
      });
    } catch (err) {
      setProviderAlert(`Launch error: ${err.message}`, 'danger');
    } finally {
      state.launchPending = false;
      syncLaunchAvailability();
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
      setProviderAlert(`Resuming 9-role pipeline via ${cfg.model}...`, 'ok');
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
      if (forumUrls.length || (state.activeRun.inputs?.forumUrls || []).length) {
        origins.push('https://developer.zebra.com/*');
      }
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
      for (const b of document.querySelectorAll('.filter-tab')) {
        const selected = b === btn;
        b.classList.toggle('is-active', selected);
        b.setAttribute('aria-pressed', String(selected));
      }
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
  $('btn-export-customer-md').addEventListener('click', () => {
    if (!state.activeRun) return;
    try {
      const md = renderCustomerMarkdown(customerSummary(state.activeRun));
      downloadBlob(md, 'zebra-customer-summary.md', 'text/markdown;charset=utf-8');
    } catch {
      renderCustomerDecision(state.activeRun);
    }
  });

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
