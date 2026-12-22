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
import {
  STUDY_REFERENCE_PATTERNS,
  summarizeCustomerOutcome,
  buildWriterPreventionPlaybook,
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

const DISPOSITION_LABELS = Object.freeze({
  DOCUMENTATION_REVIEW_CANDIDATE: 'Doc Edit Candidate',
  NO_CHANGE_CANDIDATE: 'Existing Doc Sufficient',
  UNRESOLVED: 'More Evidence Needed',
});

const FIND_APPLY_LABELS = Object.freeze({
  DIRECT_AND_COMPLETE: 'Direct & complete in docs',
  FRAGMENTED_MULTI_PAGE: 'Split across multiple pages',
  TERMINOLOGY_OR_CONTRACT_CONFLICT: 'Wording / contract conflict',
  APPLICABILITY_UNCLEAR: 'Version or scope unclear',
  INSUFFICIENT_EVIDENCE: 'Missing runtime context',
});

const SCOPE_LABELS = Object.freeze({
  CROSS_PRODUCT_PATTERN_CANDIDATE: 'Cross-product pattern',
  SINGLE_PRODUCT_PATTERN_CANDIDATE: 'Product-level pattern',
  SINGLE_PAGE_LINEAGE_CANDIDATE: 'Shared page template',
  NO_PATTERN_ESTABLISHED: 'Single isolated case',
});

function humanDisposition(code) {
  return DISPOSITION_LABELS[code] || String(code || 'Pending');
}

function humanFindApply(code) {
  return FIND_APPLY_LABELS[code] || String(code || 'Unclassified');
}

function humanScope(code) {
  return SCOPE_LABELS[code] || String(code || 'Candidate');
}

function wrapSvgText(text, maxChars = 34, maxLines = 3) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  if (!raw) return [''];
  const chunks = [];
  for (const word of raw.split(' ')) {
    if (word.length <= maxChars) {
      chunks.push(word);
    } else {
      const parts = word.split(/(?<=[./_-])/);
      let piece = '';
      for (const p of parts) {
        if (piece && (piece + p).length > maxChars) {
          chunks.push(piece);
          piece = p;
        } else {
          piece += p;
        }
      }
      if (piece) chunks.push(piece);
    }
  }
  const lines = [];
  let cur = '';
  for (const tok of chunks) {
    const next = cur ? `${cur} ${tok}` : tok;
    if (next.length <= maxChars) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) {
        cur = '';
        break;
      }
      cur = tok.length > maxChars ? `${tok.slice(0, maxChars - 1)}…` : tok;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && raw.length > lines.join(' ').length + 2) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }
  return lines;
}

function serializeSvgWithSize(svgNode) {
  const clone = svgNode.cloneNode(true);
  clone.setAttribute('xmlns', SVG_NS);
  const vb = String(clone.getAttribute('viewBox') || '').trim().split(/\s+/);
  if (vb.length === 4 && !clone.hasAttribute('width')) {
    clone.setAttribute('width', vb[2]);
    clone.setAttribute('height', vb[3]);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
}

function downloadSvgFile(svgNode, filename) {
  const blob = new Blob([serializeSvgWithSize(svgNode)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const LocalAudioBrief = (() => {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';
  let activeId = null;
  let activeBtn = null;
  let activeLabel = '';

  function stop() {
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (activeBtn) {
      activeBtn.textContent = activeLabel || '\uD83D\uDD0A Listen';
      activeBtn.classList.remove('is-speaking');
      activeBtn.setAttribute('aria-pressed', 'false');
    }
    activeId = null;
    activeBtn = null;
    activeLabel = '';
  }

  function toggle(id, spokenText, btn, defaultLabel) {
    if (!supported || !btn) return;
    const same = activeId === id;
    stop();
    if (same) return;
    try {
      const utter = new window.SpeechSynthesisUtterance(spokenText);
      utter.rate = 1.0;
      activeId = id;
      activeBtn = btn;
      activeLabel = defaultLabel;
      btn.textContent = '\u23F9 Stop';
      btn.classList.add('is-speaking');
      btn.setAttribute('aria-pressed', 'true');
      utter.onend = () => {
        if (activeId === id) stop();
      };
      utter.onerror = () => {
        if (activeId === id) stop();
      };
      window.speechSynthesis.speak(utter);
    } catch {
      stop();
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', stop);
  }
  return { supported, toggle, stop };
})();

function renderPatternVisualSvg(detectedPatterns, hasRun) {
  const isDetected = detectedPatterns.length > 0;
  const items = isDetected
    ? detectedPatterns.slice(0, 4).map(p => ({
        title: p.themeLabel,
        badge: `${p.independentCaseCount} case${p.independentCaseCount === 1 ? '' : 's'}`,
        rule: p.writerGuidance,
      }))
    : STUDY_REFERENCE_PATTERNS.map(p => ({
        title: p.themeLabel,
        badge: 'Study rule',
        rule: p.preventionRule,
      }));

  const rowH = 54;
  const topY = 58;
  const h = topY + items.length * rowH + 34;
  const svg = makeSvgEl('svg', {
    class: 'pattern-visual-svg',
    viewBox: `0 0 740 ${h}`,
    role: 'img',
    'aria-label': isDetected
      ? 'Detected cross-case documentation patterns and prevention rules'
      : 'Reference TechDocs recurring patterns and prevention rules',
  });

  svg.appendChild(makeSvgEl('rect', { x: 0, y: 0, width: 740, height: h, rx: 6, fill: '#f8fafc', stroke: '#d5dde6' }));
  svg.appendChild(makeSvgEl('rect', { x: 1, y: 1, width: 738, height: 32, rx: 5, fill: '#102536' }));
  svg.appendChild(
    makeSvgEl(
      'text',
      { x: 14, y: 21, fill: '#ffffff', 'font-size': '11.5', 'font-weight': '700' },
      isDetected
        ? 'Detected Cross-Case Pattern Map · Fix Once to Prevent Future Cases'
        : 'Recurring TechDocs Pattern Map · 4 Template Rules to Prevent Future Cases'
    )
  );
  svg.appendChild(
    makeSvgEl(
      'text',
      { x: 726, y: 21, fill: '#bae6fd', 'font-size': '10.5', 'text-anchor': 'end' },
      isDetected
        ? `${items.length} Pattern Group(s)`
        : hasRun
          ? 'Study Reference (0 Edit Patterns in Run)'
          : 'Study Reference (Pre-Run)'
    )
  );

  svg.appendChild(makeSvgEl('text', { x: 16, y: 49, fill: '#526577', 'font-size': '9.5', 'font-weight': '700' }, '1. RECURRING DOC PATTERN'));
  svg.appendChild(makeSvgEl('text', { x: 282, y: 49, fill: '#526577', 'font-size': '9.5', 'font-weight': '700', 'text-anchor': 'middle' }, 'SIGNAL'));
  svg.appendChild(makeSvgEl('text', { x: 344, y: 49, fill: '#526577', 'font-size': '9.5', 'font-weight': '700' }, '2. WRITER PREVENTION RULE (FEWER FUTURE CASES)'));

  items.forEach((item, idx) => {
    const y = topY + idx * rowH;
    svg.appendChild(makeSvgEl('rect', { x: 14, y, width: 220, height: 44, rx: 5, fill: '#fff8eb', stroke: '#e6b86a' }));
    wrapSvgText(item.title, 28, 2).forEach((ln, li) => {
      svg.appendChild(makeSvgEl('text', { x: 24, y: y + 18 + li * 15, fill: '#142433', 'font-size': '11', 'font-weight': '700' }, ln));
    });

    svg.appendChild(makeSvgEl('line', { x1: 234, y1: y + 22, x2: 336, y2: y + 22, stroke: '#0c4a6e', 'stroke-width': '1.5', 'stroke-dasharray': '4 3' }));
    svg.appendChild(makeSvgEl('rect', { x: 244, y: y + 12, width: 76, height: 20, rx: 10, fill: '#e8f2fc', stroke: '#9bc7ef' }));
    svg.appendChild(makeSvgEl('text', { x: 282, y: y + 25, fill: '#0c4a6e', 'font-size': '9.5', 'font-weight': '700', 'text-anchor': 'middle' }, item.badge));

    svg.appendChild(makeSvgEl('rect', { x: 336, y, width: 390, height: 44, rx: 5, fill: '#e6f6ee', stroke: '#8ad4b0' }));
    wrapSvgText(item.rule, 68, 2).forEach((ln, li) => {
      svg.appendChild(makeSvgEl('text', { x: 346, y: y + 18 + li * 15, fill: '#0b5d3b', 'font-size': '10.2' }, ln));
    });
  });

  svg.appendChild(
    makeSvgEl(
      'text',
      { x: 16, y: h - 11, fill: '#526577', 'font-size': '10' },
      isDetected
        ? 'Generated locally from verified case evidence. Confirm product behavior with engineering before editing TechDocs.'
        : hasRun
          ? 'No doc edit patterns triggered in this run (restraint applied). Reference rules shown above for writer checklists.'
          : 'Generated locally from study rules (not a live AI run). Run an analysis on the left to map new forum questions.'
    )
  );
  return svg;
}

function renderCaseUnderstandingSvg(c) {
  const disp = c._eff?.effectiveDisposition || c.finalDisposition || 'UNRESOLVED';
  const tone = disp === 'DOCUMENTATION_REVIEW_CANDIDATE'
    ? { fill: '#fff8eb', stroke: '#d97706', tag: 'DOC REVIEW' }
    : disp === 'NO_CHANGE_CANDIDATE'
      ? { fill: '#e6f6ee', stroke: '#16a34a', tag: 'KEEP DOC' }
      : { fill: '#eef2f6', stroke: '#64748b', tag: 'HOLD / TRIAGE' };

  const svg = makeSvgEl('svg', {
    class: 'case-visual-svg',
    viewBox: '0 0 720 198',
    role: 'img',
    'aria-label': `Visual understanding diagram for ${c.id}`,
  });

  svg.appendChild(makeSvgEl('rect', { x: 0, y: 0, width: 720, height: 198, rx: 6, fill: '#fafbfc', stroke: '#d5dde6' }));
  svg.appendChild(makeSvgEl('rect', { x: 1, y: 1, width: 718, height: 30, rx: 5, fill: '#eef2f6' }));
  const headerTitle = `${c.id} · ${String(c.title || c.forum_url || '').slice(0, 64)}`;
  svg.appendChild(makeSvgEl('text', { x: 14, y: 20, fill: '#142433', 'font-size': '11', 'font-weight': '700' }, headerTitle));
  svg.appendChild(makeSvgEl('text', { x: 706, y: 20, fill: tone.stroke, 'font-size': '10.5', 'font-weight': '700', 'text-anchor': 'end' }, humanDisposition(disp)));

  // Box 1: Developer Question & Friction
  svg.appendChild(makeSvgEl('rect', { x: 14, y: 44, width: 286, height: 112, rx: 5, fill: '#ffffff', stroke: '#b4c2d1' }));
  svg.appendChild(makeSvgEl('text', { x: 24, y: 61, fill: '#0c4a6e', 'font-size': '9.5', 'font-weight': '700' }, '1. DEVELOPER QUESTION & DOC FRICTION'));
  const leftSummary = `${c.edition || 'Edition unverified'} — ${humanFindApply(c.humanFindApply)}. ${c.cautiousAnswer || c.missingContext || ''}`;
  wrapSvgText(leftSummary, 42, 5).forEach((ln, i) => {
    svg.appendChild(makeSvgEl('text', { x: 24, y: 78 + i * 15, fill: '#142433', 'font-size': '10.5' }, ln));
  });

  // Connector
  svg.appendChild(makeSvgEl('line', { x1: 300, y1: 100, x2: 416, y2: 100, stroke: tone.stroke, 'stroke-width': '1.6', 'stroke-dasharray': '4 3' }));
  svg.appendChild(makeSvgEl('rect', { x: 316, y: 89, width: 84, height: 22, rx: 11, fill: tone.fill, stroke: tone.stroke }));
  svg.appendChild(makeSvgEl('text', { x: 358, y: 103, fill: tone.stroke, 'font-size': '9.5', 'font-weight': '700', 'text-anchor': 'middle' }, tone.tag));

  // Box 2: Prevention Rule / Next Action
  svg.appendChild(makeSvgEl('rect', { x: 416, y: 44, width: 290, height: 112, rx: 5, fill: tone.fill, stroke: tone.stroke }));
  svg.appendChild(makeSvgEl('text', { x: 426, y: 61, fill: tone.stroke, 'font-size': '9.5', 'font-weight': '700' }, '2. RECOMMENDED NEXT STEP / PREVENTION'));
  const rightSummary = c.writerGuidance || (c.missingContext ? `Ask for: ${c.missingContext}` : c.gateReason || 'Verify cited TechDocs passage with engineering.');
  wrapSvgText(rightSummary, 42, 5).forEach((ln, i) => {
    svg.appendChild(makeSvgEl('text', { x: 426, y: 78 + i * 15, fill: '#142433', 'font-size': '10.5' }, ln));
  });

  // Footer
  svg.appendChild(makeSvgEl('rect', { x: 14, y: 164, width: 692, height: 24, rx: 4, fill: '#ffffff', stroke: '#d5dde6' }));
  svg.appendChild(makeSvgEl('text', { x: 24, y: 180, fill: '#526577', 'font-size': '10' }, `Generated locally for ${c.id} · Verified quotes: ${(c.verifiedClaims || []).length} · Human & engineering review required.`));
  return svg;
}

const STAGE_TITLES = Object.freeze({
  PLANNER: '1. Planner',
  COLLECTOR: '2. Collector',
  TECHDOCS_SCOUT: '3. TechDocs Scout',
  RETRIEVER: '4. Retriever',
  ANALYST: '5. Analyst',
  GOLDFISH_REVIEWER: '6. Goldfish',
  QUALITY_GATE: '7. Quality Gate',
  PATTERN_ANALYST: '8. Pattern Analyst',
  WRITER: '9. Writer',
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
  activeRun: null,
  runsList: [],
  pendingPublicSnapshots: [],
  caseFilter: 'ALL',
  casePage: 0,
  selectedStage: null,
  officialDocsByDigest: new Map(),
};

const $ = id => document.getElementById(id);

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

function updateLaunchReadiness() {
  const missing = [];
  if (!parseUrlLinesSync('input-forum-urls').length) missing.push('choose a public forum question');
  if (!$('input-api-key').value.trim()) missing.push('add a provider API key');
  if (!$('input-public-consent').checked) missing.push('confirm public-data consent');
  const running = state.activeRun?.status === 'RUNNING';
  $('btn-launch-run').disabled = running || missing.length > 0;
  $('launch-readiness').textContent = running
    ? 'A run is in progress.'
    : missing.length
      ? `To start: ${missing.join('; ')}.`
      : 'Ready to start. Review the selected question and budget before launching.';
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
  clearChildren(grid);
  for (const stName of STAGE_ORDER) {
    const st = run?.stages?.[stName] || { status: 'PENDING', summary: 'Waiting' };
    const card = makeEl(
      'div',
      `stage-node${state.selectedStage === stName ? ' is-selected' : ''}`
    );
    card.dataset.status = st.status;
    card.dataset.stage = stName;
    card.addEventListener('click', () => {
      state.selectedStage = state.selectedStage === stName ? null : stName;
      renderLegionTopologySvg(state.activeRun);
      renderDag(state.activeRun);
      renderStageTelemetry(state.activeRun);
    });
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

  // Chart 1: Editorial Actionability & Restraint
  const dispCard = renderHorizontalBarSvg(
    'Documentation Action & Restraint (Where Edits Help)',
    [
      { label: 'Doc Edit Candidates', count: patterns.reviewCandidateCount, color: '#d97706' },
      { label: 'Existing Doc Sufficient', count: patterns.noChangeCount, color: '#16a34a' },
      { label: 'More Evidence Needed', count: patterns.unresolvedCount, color: '#64748b' },
      { label: 'Recurring Patterns (>=2)', count: patterns.establishedCandidatePatterns, color: '#0284c7' },
    ],
    total
  );
  wrap.appendChild(dispCard);

  // Chart 2: Pre-Post Self-Service (Outcome A) vs Post-Post Cited Support Reply (Outcome B)
  const countBy = fn => ledger.filter(fn).length;
  const rajCard = renderHorizontalBarSvg(
    'Developer Self-Service (A) vs. Cited Support Reply (B)',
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

function renderPatternsAndExports(run) {
  const container = $('pattern-summary-container');
  const mapWrap = $('pattern-visual-map');
  clearChildren(container);
  clearChildren($('analytics-charts-wrap'));
  if (mapWrap) clearChildren(mapWrap);

  const hasRun = Boolean(run && Array.isArray(run.caseLedger));
  $('btn-export-md').disabled = !hasRun;
  $('btn-export-csv').disabled = !hasRun;
  $('btn-export-xlsx').disabled = !hasRun;
  $('btn-export-json').disabled = !hasRun;

  if (!hasRun) {
    if (mapWrap) mapWrap.appendChild(renderPatternVisualSvg([], false));
    container.appendChild(
      makeEl(
        'div',
        'alert-box ref-notice',
        'Study Reference Patterns (pre-run guide — not a live AI run). These 4 recurring TechDocs patterns explain why developer forum questions repeat. Run a live analysis on the left to detect patterns in new cases.'
      )
    );
    const grid = makeEl('div', 'pattern-card-grid');
    for (const rp of STUDY_REFERENCE_PATTERNS) {
      const card = makeEl('article', 'pattern-card');
      const hdr = makeEl('div', 'pattern-card-head');
      hdr.appendChild(makeEl('strong', '', rp.themeLabel));
      hdr.appendChild(makeEl('span', 'pill pill-info', 'Prevention Rule'));
      card.appendChild(hdr);
      card.appendChild(makeEl('p', 'pattern-why', `Why developers get stuck: ${rp.whyStuck}`));
      card.appendChild(makeEl('p', 'pattern-rule', `Prevent future cases: ${rp.preventionRule}`));
      card.appendChild(makeEl('p', 'muted', rp.exampleNote));
      grid.appendChild(card);
    }
    container.appendChild(grid);
    $('markdown-report-preview').textContent = buildWriterPreventionPlaybook(null, null);
    return;
  }

  const patterns = synthesizeCrossCasePatterns(run.caseLedger, run.humanReviews);
  const cost = buildUsageAndMaintenanceCostSummary(run);

  if (mapWrap) mapWrap.appendChild(renderPatternVisualSvg(patterns.patterns, true));
  renderAnalyticsChartsSvg(run, patterns);

  const summaryBar = makeEl('div', 'btn-row');
  summaryBar.appendChild(makeEl('span', 'pill pill-info', `Unique Cases: ${patterns.totalUniqueCases}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-warn', `Doc Edit Candidates: ${patterns.reviewCandidateCount}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-ok', `Existing Doc Sufficient: ${patterns.noChangeCount}`));
  summaryBar.appendChild(makeEl('span', 'pill', `More Evidence Needed: ${patterns.unresolvedCount}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-info', `Recurring Patterns (>=2): ${patterns.establishedCandidatePatterns}`));
  container.appendChild(summaryBar);

  if (patterns.patterns.length > 0) {
    const grid = makeEl('div', 'pattern-card-grid');
    for (const p of patterns.patterns) {
      const card = makeEl('article', 'pattern-card');
      const hdr = makeEl('div', 'pattern-card-head');
      hdr.appendChild(makeEl('strong', '', p.themeLabel));
      hdr.appendChild(
        makeEl(
          'span',
          p.patternScope === 'NO_PATTERN_ESTABLISHED' ? 'pill' : 'pill pill-warn',
          `${p.independentCaseCount} case${p.independentCaseCount === 1 ? '' : 's'} · ${humanScope(p.patternScope)}`
        )
      );
      card.appendChild(hdr);
      card.appendChild(makeEl('p', 'pattern-rule', `Prevention recommendation: ${p.writerGuidance}`));
      card.appendChild(makeEl('p', 'muted', `Supporting cases: ${p.supportingCaseIds.join(', ')} · Status: ${p.approvalStatus}`));
      grid.appendChild(card);
    }
    container.appendChild(grid);
  } else {
    container.appendChild(
      makeEl(
        'div',
        'alert-box alert-ok',
        'Zero documentation edit candidates in this run — existing TechDocs already answered the question or exact-edition evidence is still needed. Restraint prevents unnecessary doc churn.'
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

function renderCustomerOutcome(run) {
  const box = $('customer-outcome-list');
  if (!box) return;
  clearChildren(box);
  const outcomes = (run?.caseLedger || []).map(summarizeCustomerOutcome);
  if (!outcomes.length) {
    box.appendChild(makeEl('p', 'muted', 'No case result yet. Run one public question on the left to see an answer or a specific next action.'));
    return;
  }
  const grid = makeEl('div', 'outcome-grid');
  for (const outcome of outcomes.slice(0, 5)) {
    const card = makeEl('article', 'case-card outcome-card');
    const hdr = makeEl('div', 'case-card-header');
    hdr.appendChild(makeEl('strong', 'case-title', outcome.title));
    const pill = makeEl('span', '');
    if (outcome.status === 'REVIEW_READY') setStatusPill(pill, 'Cited draft · review needed', 'ok');
    else if (outcome.status === 'PARTIAL_GUIDANCE') setStatusPill(pill, 'Partial guidance', 'warn');
    else setStatusPill(pill, 'Ask customer for facts', 'neutral');
    hdr.appendChild(pill);
    card.appendChild(hdr);
    if (outcome.answer) card.appendChild(makeEl('p', 'outcome-answer', outcome.answer));
    card.appendChild(makeEl('p', 'pattern-rule', `Next step: ${outcome.nextAction}`));
    if (outcome.sourceUrl) {
      const link = makeEl('a', 'outcome-source-link', 'Verify official TechDocs passage ↗');
      link.href = outcome.sourceUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      card.appendChild(link);
    }
    grid.appendChild(card);
  }
  box.appendChild(grid);
  if (outcomes.length > 5) {
    box.appendChild(makeEl('p', 'muted', `Showing the first 5 of ${outcomes.length} results. Inspect all cases in the section below.`));
  }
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
    setStatusPill(dispPill, humanDisposition(c._eff.effectiveDisposition), dispTone);
    badges.appendChild(dispPill);
    if (c._eff.humanReviewed) {
      const hPill = makeEl('span', '');
      setStatusPill(hPill, `Human: ${c._eff.humanDecision}`, 'info');
      badges.appendChild(hPill);
    }
    hdr.appendChild(badges);
    card.appendChild(hdr);

    const kv = makeEl('div', 'kv-grid');
    kv.appendChild(makeEl('div', '', `Edition: ${c.edition || 'Not specified'}`));
    kv.appendChild(makeEl('div', '', `Doc Clarity (A): ${humanFindApply(c.humanFindApply)}`));
    kv.appendChild(makeEl('div', '', `Cited Reply (B): ${c.answerability || 'Pending'}`));
    card.appendChild(kv);
    if (c.writerGuidance) {
      card.appendChild(makeEl('p', 'case-prevention-note', `Prevention note: ${c.writerGuidance}`));
    }

    // Multimodal doc understanding controls: Live Visual Diagram + Local Voice Brief
    const mmBar = makeEl('div', 'btn-row case-mm-bar');
    const diagBtn = makeEl('button', '', 'Visual Diagram');
    diagBtn.type = 'button';
    diagBtn.setAttribute('aria-expanded', 'false');
    const diagDrawer = makeEl('div', 'case-diagram-drawer');
    diagDrawer.hidden = true;
    let diagBuilt = false;
    diagBtn.addEventListener('click', () => {
      if (!diagBuilt) {
        const svg = renderCaseUnderstandingSvg(c);
        const dHead = makeEl('div', 'case-diagram-head');
        dHead.appendChild(makeEl('strong', '', 'Live Case Understanding Diagram'));
        const dlBtn = makeEl('button', '', 'Download SVG');
        dlBtn.type = 'button';
        dlBtn.addEventListener('click', () => downloadSvgFile(svg, `${String(c.id || 'case').toLowerCase()}-diagram.svg`));
        dHead.appendChild(dlBtn);
        diagDrawer.appendChild(dHead);
        diagDrawer.appendChild(svg);
        diagBuilt = true;
      }
      const nextOpen = diagDrawer.hidden;
      diagDrawer.hidden = !nextOpen;
      diagBtn.setAttribute('aria-expanded', String(nextOpen));
      diagBtn.textContent = nextOpen ? 'Hide Diagram' : 'Visual Diagram';
    });
    mmBar.appendChild(diagBtn);

    if (LocalAudioBrief.supported) {
      const listenCaseBtn = makeEl('button', 'btn-audio', '\uD83D\uDD0A Listen');
      listenCaseBtn.type = 'button';
      listenCaseBtn.setAttribute('aria-pressed', 'false');
      listenCaseBtn.addEventListener('click', () => {
        const spoken = `${c.title || c.id}. Decision: ${humanDisposition(c._eff.effectiveDisposition)}. ${c.cautiousAnswer || ''} ${c.writerGuidance ? `Prevention guidance: ${c.writerGuidance}` : c.missingContext ? `Missing facts to ask: ${c.missingContext}` : ''}`;
        LocalAudioBrief.toggle(`case-${c.id}`, spoken, listenCaseBtn, '\uD83D\uDD0A Listen');
      });
      mmBar.appendChild(listenCaseBtn);
    }
    card.appendChild(mmBar);
    card.appendChild(diagDrawer);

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

    const canCopyDraft = c.answerability === 'COMPLETE'
      && Boolean(String(c.cautiousAnswer || '').trim())
      && (c.verifiedClaims || []).length > 0;
    const copyBtn = makeEl('button', '', canCopyDraft ? 'Copy for Review' : 'Copy Unavailable');
    copyBtn.type = 'button';
    copyBtn.disabled = !canCopyDraft;
    copyBtn.title = canCopyDraft
      ? 'Copy a cited draft for human review, not direct publication.'
      : 'A complete, cited answer is required before a draft can be copied.';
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
          copyBtn.textContent = 'Copy for Review';
        }, 1600);
      } catch {
        copyBtn.textContent = 'Copy Blocked';
      }
    });
    outBActions.appendChild(copyBtn);
    outBHdr.appendChild(outBActions);
    outBBox.appendChild(outBHdr);
    outBBox.appendChild(makeEl('p', 'outcome-b-text', c.cautiousAnswer || 'No grounded answer synthesized.'));
    if (!canCopyDraft) {
      outBBox.appendChild(makeEl('p', 'muted', 'Draft copying is withheld until the answer is complete and backed by verified quotes. Review the missing context below.'));
    }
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

async function applyRunToUi(run) {
  state.activeRun = run;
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
    renderCustomerOutcome(null);
    renderCaseCards(null);
    updateLaunchReadiness();
    return;
  }

  const isRunning = run.status === 'RUNNING';
  const isUnknown = run.status === 'INTERRUPTED_NEEDS_DECISION';
  const isPaused = run.status === 'PAUSED';
  updateLaunchReadiness();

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

  // Reflect live verified LLM activity cleanly even after page reload
  const completedLlmCount = (run.llmLedger || []).filter(x => x.status === 'COMPLETED').length;
  const provPill = $('provider-pill');
  if (
    completedLlmCount > 0 &&
    provPill &&
    (provPill.textContent === 'LLM: Unchecked' || provPill.textContent.startsWith('LLM Active'))
  ) {
    setStatusPill(
      provPill,
      `LLM Active (${completedLlmCount} ${completedLlmCount === 1 ? 'call' : 'calls'})`,
      'ok'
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
  renderCustomerOutcome(run);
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
      renderPatternsAndExports(null);
      renderCustomerOutcome(null);
      await refreshWorkspaceCounts();
    }
  } finally {
    runStore.close();
  }
  updateLaunchReadiness();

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

  $('input-public-consent').addEventListener('change', updateLaunchReadiness);
  $('input-api-key').addEventListener('input', updateLaunchReadiness);
  $('input-forum-urls').addEventListener('input', updateLaunchReadiness);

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

  $('btn-try-one-case').addEventListener('click', async () => {
    try {
      const sample = VERIFIED_PUBLIC_FORUM_SNAPSHOTS[0];
      $('input-goal').value = 'Review one public Enterprise Browser 1.4 question against the exact-edition guide. Cite supported claims and state what is still unknown.';
      $('input-forum-urls').value = sample.url;
      $('input-official-urls').value = VERIFIED_PUBLIC_TECHDOCS_URLS.slice(0, 2).join('\n');
      $('input-max-cases').value = '1';
      $('input-max-calls').value = '12';
      state.pendingPublicSnapshots = [sample];
      const forumStore = await openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT });
      try {
        await forumStore.append(sample.html, sample.url, inertParserDoc);
      } finally {
        forumStore.close();
      }
      await refreshWorkspaceCounts();
      updateLaunchReadiness();
      setProviderAlert('One public Enterprise Browser question and two version-matched guide URLs are ready. Add an approved provider key, confirm consent, then start the review.', 'ok');
    } catch (err) {
      setProviderAlert(`Single-case setup error: ${err.message}`, 'danger');
    }
  });

  $('btn-load-public-pack').addEventListener('click', async () => {
    try {
      $('input-goal').value = DEFAULT_PUBLIC_PACK_GOAL;
      $('input-forum-urls').value = VERIFIED_PUBLIC_FORUM_SNAPSHOTS.map(s => s.url).join('\n');
      $('input-official-urls').value = VERIFIED_PUBLIC_TECHDOCS_URLS.join('\n');
      $('input-max-cases').value = String(VERIFIED_PUBLIC_FORUM_SNAPSHOTS.length);
      $('input-max-calls').value = '28';
      updateLaunchReadiness();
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
      updateLaunchReadiness();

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
      if (!granted) {
        setProviderAlert('Required host permissions were declined.', 'warn');
        return;
      }

      const key = $('input-api-key').value.trim();
      await saveProviderConfig(cfg, key);
      state.providerConfig = cfg;
      state.apiKey = key;

      $('btn-launch-run').disabled = true;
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
      updateLaunchReadiness();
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

  // Wire Pattern Playbook, Audio Brief & Pattern SVG Download
  const copyPlaybookBtn = $('btn-copy-playbook');
  if (copyPlaybookBtn) {
    copyPlaybookBtn.addEventListener('click', async () => {
      const patterns = state.activeRun?.caseLedger
        ? synthesizeCrossCasePatterns(state.activeRun.caseLedger, state.activeRun.humanReviews)
        : null;
      const md = buildWriterPreventionPlaybook(state.activeRun, patterns);
      try {
        await navigator.clipboard.writeText(md);
        copyPlaybookBtn.textContent = 'Copied Playbook \u2713';
        setTimeout(() => {
          copyPlaybookBtn.textContent = 'Copy Writer Playbook';
        }, 1700);
      } catch {
        copyPlaybookBtn.textContent = 'Copy Blocked';
      }
    });
  }

  const listenPatternsBtn = $('btn-listen-patterns');
  if (listenPatternsBtn) {
    if (!LocalAudioBrief.supported) {
      listenPatternsBtn.hidden = true;
    } else {
      listenPatternsBtn.addEventListener('click', () => {
        const patterns = state.activeRun?.caseLedger
          ? synthesizeCrossCasePatterns(state.activeRun.caseLedger, state.activeRun.humanReviews)
          : null;
        const spoken = patterns && patterns.patterns.length
          ? `Detected ${patterns.patterns.length} documentation pattern groups across ${patterns.totalUniqueCases} cases. Top recommendation: ${patterns.patterns[0].themeLabel}. ${patterns.patterns[0].writerGuidance}`
          : 'Four recurring Zebra TechDocs patterns explain why developer forum questions repeat: prose versus code mismatches, missing inline setup prerequisites, unpinned version links or scope drift, and missing command verification signals. Fix shared templates once to prevent future cases.';
        LocalAudioBrief.toggle('patterns-brief', spoken, listenPatternsBtn, '\uD83D\uDD0A Listen (Brief)');
      });
    }
  }

  const dlPatternSvgBtn = $('btn-download-pattern-svg');
  if (dlPatternSvgBtn) {
    dlPatternSvgBtn.addEventListener('click', () => {
      const svg = $('pattern-visual-map')?.querySelector('svg');
      if (svg) downloadSvgFile(svg, 'zebra-techdocs-pattern-map.svg');
    });
  }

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
