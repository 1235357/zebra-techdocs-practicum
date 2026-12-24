// Zebra TechDocs Assistant Controller — v0.60.0
// Sunlit Paper 2.0 / Midnight Ink 2.0, zero innerHTML, zero inline style="", instant 6-case showcase,
// Zero-Key Quick Guide Check, frictionless 2-click UX, interactive 3D Observatory,
// strict single-active-canvas RAF + bfcache safety, and 100% plain-English primary views.

import {
  ALLOWED_PRODUCTS,
  DOMAIN_SKILL_CATALOG_VERSION,
  ENRICHED_DOMAIN_SKILLS,
  SAMPLE_L1_TRIAGE_QUESTIONS,
  computeEffectiveCaseDisposition,
  createInertHtmlDocument,
  isAdHocSourceUrl,
  mapNormalizedQuoteToRawOffsets,
  normalizeAdHocQuestions,
  synthesizeCrossCasePatterns,
} from './domain-skills.mjs';
import {
  HOOK_DEFINITIONS,
  hydrateHookState,
  normalizeHookConfig,
} from './harness-hooks.mjs';
import {
  STAGE_ORDER,
  exportWorkspaceBundle,
  importWorkspaceBundle,
  openHarnessRunStore,
} from './harness-run-store.mjs';
import { createHarnessOrchestrator } from './agent-orchestrator.mjs';
import {
  buildExecutiveBriefViewModel,
  buildHarnessCsv,
  buildHarnessEditorialHtmlReport,
  buildHarnessMarkdownReport,
  buildHarnessXlsx,
} from './harness-exporter.mjs';
import {
  PROVIDER_PRESETS,
  loadProviderConfig,
  originPermissionPattern,
  probeProviderConnection,
  saveProviderConfig,
  validateProviderConfig,
} from './llm-provider.mjs';
import { admitOrQuarantineOfficialHtml } from './official-document-intake.mjs';
import { openOfficialDocumentStore } from './official-document-store.mjs';
import { openForumAuthorStore } from './forum-author-store.mjs';
import { openVersionAuditStore } from './version-audit-store.mjs';
import {
  DEFAULT_PUBLIC_PACK_GOAL,
  VERIFIED_PUBLIC_FORUM_SNAPSHOTS,
  VERIFIED_PUBLIC_TECHDOCS_URLS,
  ZERO_URL_AUTONOMOUS_SCOUT_FORUM_URLS,
} from './sample-public-pack.mjs';
import {
  browserCapacityText,
  readBrowserCapacity,
} from './workspace-capacity.mjs';
import {
  createBrandMarkSvg,
  createUiIconSvg,
  makeSvgEl,
} from './studio-art.mjs';
import {
  HUMAN_PIPELINE_STEPS,
  HUMAN_PRODUCT_LABELS,
  buildKnowledgeUniverseGraph,
  computeHumanStepStates,
  formatHumanDisposition,
  formatHumanEditionLabel,
  formatHumanPatternRow,
  formatHumanRunStatus,
  formatPlainVerificationNote,
  sanitizeVisibleDisplayText,
} from './universe-model.mjs';
import {
  UNIVERSE_CANVAS_PALETTES,
  createUniverseController,
} from './universe-canvas.mjs';
import {
  BUILTIN_SHOWCASE_LABEL,
  BUILTIN_SHOWCASE_RUN_ID,
  cloneBuiltinShowcaseRun,
} from './showcase-run.mjs';
import {
  LINT_SAMPLE_GUIDES,
  extractLintInputFromHtml,
  formatLintReportMarkdown,
  lintOfficialGuideText,
} from './doc-linter.mjs';

export { formatPlainVerificationNote };

export const STUDIO_VERSION = '0.60.0';
export const VALID_VIEWS = Object.freeze(['console', 'universe', 'reports', 'settings']);
export const STORAGE_PUBLIC_CONSENT_KEY = 'zebra_studio_public_consent_v1';

const WORKSPACE_LIMIT = 250;
const PAGE_SIZE = 5;
const STORAGE_APPEARANCE_KEY = 'zebra_studio_appearance_v1';
const STORAGE_HOOK_CFG_KEY = 'zebra_studio_hook_config_v1';

const SAMPLE_FRIENDLY_LABELS = Object.freeze({
  'ADHOC-sample-dw-intent': 'DataWedge 14.0 · Intent Output',
  'ADHOC-sample-ehs-admin': 'Enterprise Home Screen 5.0 · USB Debugging',
  'ADHOC-sample-sn-filemgr': 'StageNow 5.10 · FileMgr XML',
});

const THEME_CANVAS_TOKENS = Object.freeze({
  klein: Object.freeze({
    light: Object.freeze({ brandColor: '#002fa7', paperColor: '#fdfdfb', inkColor: '#121417' }),
    dark: Object.freeze({ brandColor: '#8ab0ff', paperColor: '#181b20', inkColor: '#eceae4' }),
  }),
  orange: Object.freeze({
    light: Object.freeze({ brandColor: '#a84a28', paperColor: '#fdfbf8', inkColor: '#161311' }),
    dark: Object.freeze({ brandColor: '#e8957e', paperColor: '#1c1815', inkColor: '#f2ede6' }),
  }),
  lime: Object.freeze({
    light: Object.freeze({ brandColor: '#1f6354', paperColor: '#fbfdfc', inkColor: '#101815' }),
    dark: Object.freeze({ brandColor: '#6fc7ae', paperColor: '#161f1c', inkColor: '#ebf2ee' }),
  }),
  yellow: Object.freeze({
    light: Object.freeze({ brandColor: '#8c5a18', paperColor: '#fdfcf8', inkColor: '#17140d' }),
    dark: Object.freeze({ brandColor: '#e5be73', paperColor: '#1c1912', inkColor: '#f4f0e4' }),
  }),
});

export const ANALYTICS_BAR_PALETTES = Object.freeze({
  light: Object.freeze({
    track: '#e6e6e1',
    label: '#2c3038',
    num: '#5a606d',
    ikb: '#002fa7',
    orange: '#a84a28',
    okCol: '#1f6354',
    limeCol: '#1f6354',
    yellowCol: '#8c5a18',
    neutral: '#5a606d',
  }),
  dark: Object.freeze({
    track: '#252a33',
    label: '#d5d7dd',
    num: '#9ca3b0',
    ikb: '#8ab0ff',
    orange: '#e8957e',
    okCol: '#6fc7ae',
    limeCol: '#6fc7ae',
    yellowCol: '#e5be73',
    neutral: '#9ca3b0',
  }),
});

const STAGE_TITLES = {
  PLANNER: '1. Planner',
  COLLECTOR: '2. Collector',
  TECHDOCS_SCOUT: '3. Guide Finder',
  RETRIEVER: '4. Section Matcher',
  ANALYST: '5. Analyst',
  GOLDFISH_REVIEWER: '6. Verifier',
  QUALITY_GATE: '7. Citation Gate',
  PATTERN_ANALYST: '8. Pattern Summary',
  WRITER: '9. Summary Writer',
};

const STAGE_BADGES = {
  PLANNER: 'SCOPE',
  COLLECTOR: 'PUBLIC',
  TECHDOCS_SCOUT: 'FIND',
  RETRIEVER: 'MATCH',
  ANALYST: 'DRAFT',
  GOLDFISH_REVIEWER: 'CHECK',
  QUALITY_GATE: 'VERIFY',
  PATTERN_ANALYST: 'THEMES',
  WRITER: 'WRITE',
};

const state = {
  activeView: 'console',
  activeMode: 'single',
  theme: 'klein',
  scheme: 'light',
  activeRun: null,
  runsList: [],
  providerConfig: null,
  apiKey: '',
  providerProbedOk: false,
  selectedStage: null,
  caseFilter: 'ALL',
  casePage: 0,
  pendingPublicSnapshots: [],
  officialDocsByDigest: new Map(),
  workspaceSummary: {
    forumCount: 0,
    validDocs: [],
    quarantinedCount: 0,
    quarantinedUrls: [],
    pillText: '0 Forum Posts · 0 Official Guides (0 Held for Version Check)',
  },
  hookConfig: normalizeHookConfig({}),
  detectedTab: null,
  universeLens: 'all',
  selectedUniverseNode: null,
  universeGraph: null,
  runningRunId: null,
  lastLoadedSampleTitle: '',
  lastLintResult: null,
  suppressJumpChange: false,
  dirtyBeforeHydration: {
    nav: false,
    appearance: false,
    consent: false,
    provider: false,
  },
  isPageUnloading: false,
  hydrated: false,
};

let uiLifecycleController = new AbortController();
let miniUniverseCtrl = null;
let fullUniverseCtrl = null;
let pendingInlineLaunchFn = null;
let toastClearTimer = null;
const pendingObjectUrls = new Set();

function getInertParserDoc() {
  return createInertHtmlDocument(globalThis.document);
}

function $(id) {
  return globalThis.document?.getElementById(id) || null;
}

function clearChildren(el) {
  if (!el) return;
  while (el.firstChild) el.removeChild(el.firstChild);
}

function makeEl(tag, className = '', text = null, doc = globalThis.document) {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text !== null) el.textContent = String(text);
  return el;
}

export function normalizeThemeChoice(rawTheme) {
  const val = String(rawTheme || '').trim().toLowerCase();
  if (val === 'swiss' || val === 'klein') return 'klein';
  if (val === 'magazine' || val === 'orange') return 'orange';
  if (val === 'forest' || val === 'lime') return 'lime';
  if (val === 'yellow') return 'yellow';
  return 'klein';
}

export function resolveLegacyViewRoute(rawView) {
  const clean = String(rawView || '').trim().replace(/^#/, '').toLowerCase();
  if (clean === 'overview') return { view: 'console', openAdvancedDiagnostics: false };
  if (clean === 'skills') return { view: 'settings', openAdvancedDiagnostics: true };
  if (clean === 'workspace') return { view: 'settings', openAdvancedDiagnostics: false };
  if (VALID_VIEWS.includes(clean)) return { view: clean, openAdvancedDiagnostics: false };
  return { view: 'console', openAdvancedDiagnostics: false };
}

function hideTransientToast() {
  if (toastClearTimer) {
    clearTimeout(toastClearTimer);
    toastClearTimer = null;
  }
  const toast = $('studio-live-toast');
  if (toast) {
    toast.textContent = '';
    toast.hidden = true;
  }
}

function showTransientToast(message) {
  const toast = $('studio-live-toast');
  if (!toast) return;
  const clean = sanitizeVisibleDisplayText(message || '');
  if (!clean) {
    hideTransientToast();
    return;
  }
  toast.textContent = clean;
  toast.hidden = false;
  if (toastClearTimer) clearTimeout(toastClearTimer);
  toastClearTimer = setTimeout(() => {
    hideTransientToast();
  }, 3200);
}

function setStatusPill(el, text, tone = 'neutral') {
  if (!el) return;
  const isBtn = el.tagName === 'BUTTON' || el.className.includes('pill-btn');
  const toneCls =
    tone === 'ok'
      ? 'pill-ok'
      : tone === 'warn'
      ? 'pill-warn'
      : tone === 'danger'
      ? 'pill-danger'
      : tone === 'info'
      ? 'pill-info'
      : '';
  el.className = ['pill', isBtn ? 'pill-btn' : '', toneCls].filter(Boolean).join(' ');
  el.textContent = text;
}

// View 1 feedback ONLY — never duplicates into #studio-live-toast
function setWorkbenchFeedback(text, tone = 'muted') {
  const box = $('workbench-feedback');
  if (!box) return;
  const clean = sanitizeVisibleDisplayText(text || '');
  if (!clean) {
    box.textContent = '';
    box.hidden = true;
    return;
  }
  box.className = `alert-box ${tone === 'ok' ? 'alert-ok' : tone === 'warn' ? 'alert-warn' : tone === 'danger' ? 'alert-danger' : ''}`.trim();
  clearChildren(box);
  box.textContent = clean;
  box.hidden = false;
}

// View 4 Settings feedback ONLY — never duplicates into #studio-live-toast
function setProviderAlert(text, tone = 'muted') {
  const box = $('provider-alert');
  if (!box) return;
  const clean = sanitizeVisibleDisplayText(text || '');
  box.className = `alert-box ${tone === 'ok' ? 'alert-ok' : tone === 'warn' ? 'alert-warn' : tone === 'danger' ? 'alert-danger' : ''}`.trim();
  clearChildren(box);
  box.textContent = clean;
}

function hideInlineConsentPrompt() {
  const box = $('inline-consent-prompt');
  if (box) box.hidden = true;
  pendingInlineLaunchFn = null;
}

function updateTopbarProviderPill() {
  const pill = $('provider-pill');
  if (!pill) return;
  let isExternal = false;
  try {
    const cfg = readProviderFormSync({ silent: true });
    isExternal = Boolean(cfg?.isExternalCloud);
  } catch {
    isExternal = Boolean(state.providerConfig?.isExternalCloud);
  }
  const hasKey = Boolean(String($('input-api-key')?.value || state.apiKey || '').trim());
  const completedLlmCount = (state.activeRun?.llmLedger || []).filter((x) => x.status === 'COMPLETED').length;

  if (state.providerProbedOk || completedLlmCount > 0 || !isExternal || hasKey) {
    setStatusPill(pill, 'AI Ready', 'ok');
  } else {
    setStatusPill(pill, 'Set up AI Key', 'warn');
  }
}

function parseUrlLinesSync(textareaId) {
  const el = $(textareaId);
  if (!el) return [];
  return [...new Set(String(el.value || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean))];
}

function getSelectedProductsSync() {
  const chips = $('product-chips');
  if (!chips) return [...ALLOWED_PRODUCTS];
  const checked = [...chips.querySelectorAll('input[type="checkbox"]:checked')].map((i) => i.value);
  return checked.length ? checked : [...ALLOWED_PRODUCTS];
}

function clearFieldInvalid(inputId, errorId) {
  const inp = $(inputId);
  const err = $(errorId);
  if (inp) inp.removeAttribute('aria-invalid');
  if (err) {
    err.textContent = '';
    err.hidden = true;
  }
}

function setFieldInvalid(inputId, errorId, msg) {
  const inp = $(inputId);
  const err = $(errorId);
  if (inp) inp.setAttribute('aria-invalid', 'true');
  if (err) {
    err.textContent = sanitizeVisibleDisplayText(msg);
    err.hidden = false;
  }
}

function readProviderFormSync({ silent = false } = {}) {
  const presetEl = $('select-provider-preset');
  const baseEl = $('input-base-url');
  const modelEl = $('input-model-id');
  const presetId = presetEl?.value || 'campus_c3dgx0';
  const preset = PROVIDER_PRESETS[presetId];
  const baseUrl = String(baseEl?.value ?? preset?.baseUrl ?? '').trim();
  const model = String(modelEl?.value ?? preset?.defaultModel ?? '').trim();

  if (!silent) {
    clearFieldInvalid('input-base-url', 'err-base-url');
    clearFieldInvalid('input-model-id', 'err-model-id');
  }

  if (!baseUrl) {
    if (!silent) setFieldInvalid('input-base-url', 'err-base-url', 'API Base URL is required.');
    throw new Error('API Base URL is required.');
  }
  if (!model) {
    if (!silent) setFieldInvalid('input-model-id', 'err-model-id', 'Model name is required.');
    throw new Error('Model name is required.');
  }

  try {
    originPermissionPattern(baseUrl);
  } catch (err) {
    if (!silent) setFieldInvalid('input-base-url', 'err-base-url', err.message);
    throw err;
  }

  return validateProviderConfig({ presetId, baseUrl, model });
}

function updateLaunchButtonsDisabledState() {
  const isRunning = Boolean(state.runningRunId || state.activeRun?.status === 'RUNNING');
  const consentChecked = Boolean($('input-public-consent')?.checked);
  const launchBtn = $('btn-launch-run');
  if (launchBtn) launchBtn.disabled = isRunning || !consentChecked;
  const triageBtn = $('btn-run-quick-triage');
  if (triageBtn) triageBtn.disabled = isRunning;
  const activeCta = $('btn-active-tab-cta');
  if (activeCta) activeCta.disabled = isRunning;
  const historySel = $('select-run-history');
  if (historySel) historySel.disabled = isRunning;
  const loadShowcaseBtn = $('btn-load-showcase');
  if (loadShowcaseBtn) loadShowcaseBtn.disabled = isRunning;
}

async function requestOriginsFromGesture(patterns) {
  const unique = [...new Set((patterns || []).filter(Boolean))];
  if (!unique.length) return true;
  if (!globalThis.chrome?.permissions?.request) return true;
  try {
    return await new Promise((resolve) => {
      chrome.permissions.request({ origins: unique }, (granted) => {
        if (chrome.runtime?.lastError) {
          resolve(false);
          return;
        }
        resolve(Boolean(granted));
      });
    });
  } catch {
    return false;
  }
}

function revokeAllPendingObjectUrls() {
  for (const url of [...pendingObjectUrls]) {
    pendingObjectUrls.delete(url);
    try {
      URL.revokeObjectURL(url);
    } catch {}
  }
}

function triggerDownload(filename, content, mimeType) {
  const blob =
    content instanceof Uint8Array
      ? new Blob([content], { type: mimeType })
      : new Blob([String(content)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  pendingObjectUrls.add(url);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => {
    if (pendingObjectUrls.has(url)) {
      pendingObjectUrls.delete(url);
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
  }, 4000);
}

function closeQuoteInspectorModal() {
  const m = $('quote-inspector-modal');
  if (!m) return;
  if (typeof m.close === 'function') {
    if (m.open || m.hasAttribute?.('open')) m.close();
  } else {
    m.removeAttribute?.('open');
  }
}

// ---------- Dual 3D Knowledge Universe Lifecycle ----------

export function syncActiveUniverseCanvases() {
  const visible = !state.isPageUnloading && !(globalThis.document?.hidden);
  miniUniverseCtrl?.setActive(visible && state.activeView === 'console');
  fullUniverseCtrl?.setActive(visible && state.activeView === 'universe');
}

export function getUniverseControllersForTest() {
  return { mini: miniUniverseCtrl, full: fullUniverseCtrl };
}

function pushThemeToUniverseCanvases() {
  const tokens =
    THEME_CANVAS_TOKENS[state.theme]?.[state.scheme] || THEME_CANVAS_TOKENS.klein.light;
  const payload = { scheme: state.scheme, ...tokens };
  miniUniverseCtrl?.setTheme(payload);
  fullUniverseCtrl?.setTheme(payload);
}

function populateUniverseJumpSelector(graph) {
  const sel = $('select-uni-jump');
  if (!sel || !graph) return;
  state.suppressJumpChange = true;
  try {
    clearChildren(sel);
    const addGroup = (label, items) => {
      if (!items.length) return;
      const grp = makeEl('optgroup', '');
      grp.label = label;
      for (const node of items) {
        const opt = makeEl('option', '', sanitizeVisibleDisplayText(node.label || node.shortLabel || node.id));
        opt.value = node.id;
        grp.appendChild(opt);
      }
      sel.appendChild(grp);
    };

    const nodes = Array.isArray(graph.nodes) ? graph.nodes : [];
    if (graph.sun) addGroup('Overview', [graph.sun]);
    addGroup('Recurring Writing Rules', nodes.filter((n) => n.kind === 'pattern' || n.kind === 'constellation'));
    addGroup('Questions', nodes.filter((n) => n.kind === 'question'));
    addGroup('Official Guides', nodes.filter((n) => n.kind === 'guide' || n.kind === 'moon'));
    addGroup('Held for Version Check', nodes.filter((n) => n.kind === 'quarantined' || n.kind === 'shield'));
    addGroup('Products', nodes.filter((n) => n.kind === 'product'));

    const targetId = state.selectedUniverseNode?.id || graph.sun?.id || '';
    if (targetId) sel.value = targetId;
  } finally {
    state.suppressJumpChange = false;
  }
}

export function selectUniverseNodeFromJump(nodeId) {
  if (!nodeId || state.suppressJumpChange) return false;
  const graph = state.universeGraph;
  if (!graph) return false;
  const found =
    graph.sun?.id === nodeId
      ? graph.sun
      : (graph.nodes || []).find((n) => n.id === nodeId) || null;
  if (!found) return false;

  state.suppressJumpChange = true;
  try {
    if (fullUniverseCtrl) {
      fullUniverseCtrl.selectNode(nodeId);
    } else {
      renderUniverseNodeInspector(found);
    }
    miniUniverseCtrl?.selectNode(nodeId);
    const sel = $('select-uni-jump');
    if (sel) sel.value = nodeId;
  } finally {
    state.suppressJumpChange = false;
  }
  return true;
}

function updateUniverseGraphs() {
  const graph = buildKnowledgeUniverseGraph(state.activeRun, {
    workspaceSummary: state.workspaceSummary,
  });
  state.universeGraph = graph;
  miniUniverseCtrl?.setGraph(graph);
  fullUniverseCtrl?.setGraph(graph);

  const pill = $('universe-counts-pill');
  if (pill) {
    if (graph.mode === 'standby') {
      const qSuffix =
        graph.counts.quarantined > 0 ? ` · ${graph.counts.quarantined} Held for Version Check` : '';
      pill.textContent = `${graph.counts.products} Zebra Products · Standby${qSuffix}`;
    } else {
      const parts = [
        `${graph.counts.questions} Question${graph.counts.questions === 1 ? '' : 's'}`,
        `${graph.counts.guides} Official Guide${graph.counts.guides === 1 ? '' : 's'}`,
      ];
      if (graph.counts.patterns > 0) {
        parts.push(`${graph.counts.patterns} Pattern${graph.counts.patterns === 1 ? '' : 's'}`);
      }
      if (graph.counts.quarantined > 0) {
        parts.push(`${graph.counts.quarantined} Held`);
      }
      const showcasePrefix = state.activeRun?.isBuiltinShowcase
        ? `${sanitizeVisibleDisplayText(state.activeRun.showcaseLabel || BUILTIN_SHOWCASE_LABEL)} · `
        : '';
      pill.textContent = `${showcasePrefix}${parts.join(' · ')}`;
    }
  }

  populateUniverseJumpSelector(graph);

  const currentSelId = state.selectedUniverseNode?.id;
  const refreshedNode =
    (currentSelId && graph.sun?.id === currentSelId
      ? graph.sun
      : (graph.nodes || []).find((n) => n.id === currentSelId)) || graph.sun;
  renderUniverseNodeInspector(refreshedNode);
}

const DRAFT_VERIFICATION_PREFIX_RE =
  /^\s*\[\s*DRAFT\s*[—–-]\s*REQUIRES\s+MAINTAINER\s*(?:&|AND)\s*ENGINEERING\s+VERIFICATION\s*\]\s*/i;

export function stripDraftVerificationPrefix(rawText) {
  const clean = sanitizeVisibleDisplayText(rawText || '');
  if (!DRAFT_VERIFICATION_PREFIX_RE.test(clean)) {
    return { text: clean, stripped: false };
  }
  return {
    text: clean.replace(DRAFT_VERIFICATION_PREFIX_RE, '').trim(),
    stripped: true,
  };
}

export function renderUniverseNodeInspector(node) {
  state.selectedUniverseNode = node || null;
  const badge = $('uni-node-badge');
  const title = $('uni-node-title');
  const summary = $('uni-node-summary');
  const quote = $('uni-node-quote');
  const diffBox = $('uni-node-diff');
  const jumpSel = $('select-uni-jump');
  const copyBtn = $('btn-uni-copy-reply');
  const guideLink = $('link-uni-guide');
  const jumpBtn = $('btn-uni-jump-report');
  const openReportsBtn = $('btn-uni-open-reports');
  const miniSummary = $('console-node-summary');

  if (!node) return;
  const cleanTitle = sanitizeVisibleDisplayText(node.label || 'Zebra TechDocs');
  const cleanSummary = sanitizeVisibleDisplayText(node.summary || node.subtitle || '');

  if (jumpSel && !state.suppressJumpChange) {
    state.suppressJumpChange = true;
    try {
      jumpSel.value = node.id || '';
    } finally {
      state.suppressJumpChange = false;
    }
  }

  if (miniSummary) {
    miniSummary.textContent = `${cleanTitle}: ${cleanSummary || 'Selected in Knowledge Map.'}`;
  }
  if (badge) {
    setStatusPill(badge, sanitizeVisibleDisplayText(node.badgeLabel || 'Knowledge Hub'), node.badgeTone || 'info');
  }
  if (title) title.textContent = cleanTitle;
  if (summary) summary.textContent = cleanSummary;

  if (quote) {
    if (node.quoteSnippet) {
      quote.textContent = `"${sanitizeVisibleDisplayText(node.quoteSnippet)}"`;
      quote.hidden = false;
    } else {
      quote.textContent = '';
      quote.hidden = true;
    }
  }

  if (diffBox) {
    clearChildren(diffBox);
    const diff = node.revisionDiff;
    if (diff && (diff.originalExcerpt || diff.proposedWording)) {
      const propCleaned = stripDraftVerificationPrefix(diff.proposedWording || '');
      const head = makeEl('div', 'sky-diff-head');
      head.appendChild(
        makeEl('span', '', `Suggested Doc Fix · ${sanitizeVisibleDisplayText(diff.sectionHeading || 'Official Guide')}`)
      );
      const headMeta = makeEl('span', 'sky-diff-head-meta');
      if (propCleaned.stripped) {
        headMeta.appendChild(makeEl('span', 'pill pill-draft', 'Draft · verify before publishing'));
      }
      if (diff.targetUrl) {
        try {
          const parsedDiff = new URL(String(diff.targetUrl));
          if (parsedDiff.protocol === 'https:' && parsedDiff.hostname === 'techdocs.zebra.com') {
            const aDiff = makeEl('a', '', 'Open Section ↗');
            aDiff.href = parsedDiff.href;
            aDiff.target = '_blank';
            aDiff.rel = 'noopener noreferrer';
            headMeta.appendChild(aDiff);
          }
        } catch {}
      }
      if (headMeta.firstChild) head.appendChild(headMeta);
      diffBox.appendChild(head);

      const origCol = makeEl('div', 'diff-col diff-col-original');
      origCol.appendChild(makeEl('span', 'diff-col-label', 'What TechDocs Says Today'));
      origCol.appendChild(makeEl('div', '', `"${sanitizeVisibleDisplayText(diff.originalExcerpt || '')}"`));
      diffBox.appendChild(origCol);

      const propCol = makeEl('div', 'diff-col diff-col-proposed');
      propCol.appendChild(makeEl('span', 'diff-col-label', 'Suggested Clearer Wording'));
      propCol.appendChild(makeEl('div', '', propCleaned.text));
      diffBox.appendChild(propCol);

      const engQ = sanitizeVisibleDisplayText(diff.engineeringQuestion || '');
      if (engQ) {
        const qCol = makeEl('div', 'diff-col diff-col-question');
        qCol.appendChild(makeEl('span', 'diff-col-label', 'Confirm with Engineering'));
        qCol.appendChild(makeEl('div', '', engQ));
        diffBox.appendChild(qCol);
      }
      diffBox.hidden = false;
    } else {
      diffBox.hidden = true;
    }
  }

  const isQuestionNode = node.kind === 'question';
  if (copyBtn) {
    if (!isQuestionNode) {
      copyBtn.hidden = true;
      copyBtn.disabled = true;
      copyBtn.textContent = 'Copy Reply';
    } else {
      const canCopy = node.hasVerifiedCitations === true && typeof node.copyableCitedReply === 'string';
      copyBtn.hidden = false;
      copyBtn.disabled = !canCopy;
      copyBtn.textContent = canCopy ? 'Copy Reply' : 'No Verified Reply';
    }
  }

  if (guideLink) {
    let safeHref = null;
    try {
      const parsed = new URL(String(node.url || ''));
      if (parsed.protocol === 'https:' && parsed.hostname === 'techdocs.zebra.com') {
        safeHref = parsed.href;
      }
    } catch {}
    if (safeHref) {
      guideLink.href = safeHref;
      guideLink.textContent = 'Open Official Guide ↗';
      guideLink.hidden = false;
    } else {
      guideLink.hidden = true;
    }
  }

  if (jumpBtn) {
    jumpBtn.hidden = !node.caseId;
  }

  if (openReportsBtn) {
    const isHub = node.id === 'sun' || node.kind === 'sun';
    const hasCases =
      (state.activeRun?.caseLedger?.length || 0) > 0 ||
      state.universeGraph?.mode === 'live' ||
      (isHub && /\b\d+\s+Question/i.test(String(node.subtitle || '')));
    openReportsBtn.hidden = !(isHub && hasCases);
  }
}

export function jumpToReportCase(caseId) {
  if (!caseId || !state.activeRun?.caseLedger?.length) return false;
  const idx = state.activeRun.caseLedger.findIndex((c) => c.id === caseId);
  if (idx < 0) return false;

  state.caseFilter = 'ALL';
  state.casePage = Math.floor(idx / PAGE_SIZE);
  for (const b of document.querySelectorAll('#case-filter-bar [data-case-filter]')) {
    b.classList.toggle('btn-primary', b.dataset.caseFilter === 'ALL');
  }
  navigateToView('reports');
  renderCaseCards(state.activeRun);

  const cardEl = document.querySelector(`.case-card[data-case-id="${caseId}"]`);
  cardEl?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  return true;
}

export function handlePageHide(
  event,
  {
    closeInspector = closeQuoteInspectorModal,
    revokeUrls = revokeAllPendingObjectUrls,
    controller = uiLifecycleController,
  } = {}
) {
  state.isPageUnloading = true;
  revokeUrls();
  closeInspector();
  if (event?.persisted) {
    miniUniverseCtrl?.setActive(false);
    fullUniverseCtrl?.setActive(false);
  } else {
    miniUniverseCtrl?.destroy();
    fullUniverseCtrl?.destroy();
    miniUniverseCtrl = null;
    fullUniverseCtrl = null;
    controller?.abort?.();
  }
}

export function handlePageShow(
  event,
  { onRestore = () => refreshActiveTabContext() } = {}
) {
  if (event?.persisted === true) {
    state.isPageUnloading = false;
    syncActiveUniverseCanvases();
    Promise.resolve(onRestore?.()).catch(() => {});
  }
}

// ---------- Appearance, Mode Switch & 4-View Router ----------

async function persistLocalPref(key, value) {
  try {
    if (globalThis.chrome?.storage?.local?.set) {
      await chrome.storage.local.set({ [key]: value });
      return;
    }
  } catch {}
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

async function loadLocalPref(key, fallback) {
  try {
    if (globalThis.chrome?.storage?.local?.get) {
      const res = await chrome.storage.local.get(key);
      if (res && res[key] !== undefined) return res[key];
    }
  } catch {}
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw);
  } catch {}
  return fallback;
}

function applyAppearance({ theme = state.theme, scheme = state.scheme, save = true } = {}) {
  state.theme = normalizeThemeChoice(theme);
  state.scheme = scheme === 'dark' ? 'dark' : 'light';
  if (globalThis.document?.documentElement) {
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.dataset.scheme = state.scheme;
  }

  for (const btn of document.querySelectorAll('[data-scheme-choice]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.schemeChoice === state.scheme));
  }
  for (const btn of document.querySelectorAll('[data-theme-choice]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.themeChoice === state.theme));
  }

  if (save) {
    persistLocalPref(STORAGE_APPEARANCE_KEY, { theme: state.theme, scheme: state.scheme });
  }
  pushThemeToUniverseCanvases();
  renderLegionTopologySvg(state.activeRun);
  if (state.activeRun?.caseLedger) {
    const patterns = synthesizeCrossCasePatterns(state.activeRun.caseLedger, state.activeRun.humanReviews);
    renderAnalyticsChartsSvg(state.activeRun, patterns);
  }
}

function setWorkbenchMode(mode) {
  state.activeMode = mode === 'batch' ? 'batch' : 'single';
  const isSingle = state.activeMode === 'single';
  const singleBtn = $('mode-btn-single');
  const batchBtn = $('mode-btn-batch');
  const singlePane = $('quick-triage-card');
  const batchPane = $('batch-audit-card');

  singleBtn?.setAttribute('aria-selected', String(isSingle));
  batchBtn?.setAttribute('aria-selected', String(!isSingle));
  if (singlePane) singlePane.hidden = !isSingle;
  if (batchPane) batchPane.hidden = isSingle;
}

function applyViewDom(viewName) {
  state.activeView = viewName;
  hideTransientToast();
  for (const sec of document.querySelectorAll('.studio-view')) {
    sec.hidden = sec.dataset.view !== viewName;
  }
  for (const btn of document.querySelectorAll('[data-nav-view]')) {
    if (btn.dataset.navView === viewName) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  }
  syncActiveUniverseCanvases();
}

function navigateToView(viewName, { useTransition = true, updateHash = true } = {}) {
  const routed = resolveLegacyViewRoute(viewName);
  const next = routed.view;
  if (routed.openAdvancedDiagnostics && $('details-advanced-diagnostics')) {
    $('details-advanced-diagnostics').open = true;
  }
  if (updateHash && globalThis.window?.location && window.location.hash !== `#${next}`) {
    try {
      history.replaceState(null, '', `#${next}`);
    } catch {
      window.location.hash = `#${next}`;
    }
  }
  const prefersReduced = globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (useTransition && !prefersReduced && typeof document.startViewTransition === 'function') {
    document.startViewTransition(() => applyViewDom(next));
  } else {
    applyViewDom(next);
  }
}

function decorateStudioIconsAndBrand() {
  const brandSlot = $('studio-brand-mark');
  if (brandSlot) {
    clearChildren(brandSlot);
    brandSlot.appendChild(createBrandMarkSvg(26));
  }
  for (const slotEl of document.querySelectorAll('[data-icon-slot]')) {
    const iconName = slotEl.dataset.iconSlot;
    if (!iconName || slotEl.querySelector('svg.ui-icon')) continue;
    slotEl.prepend(createUiIconSvg(iconName, 15));
  }
}

function populateQuickTriageFormControls() {
  const prodSel = $('quick-triage-product');
  if (prodSel) {
    clearChildren(prodSel);
    for (const prod of ALLOWED_PRODUCTS) {
      const opt = makeEl('option', '', HUMAN_PRODUCT_LABELS[prod] || prod);
      opt.value = prod;
      prodSel.appendChild(opt);
    }
  }

  const samplesWrap = $('quick-triage-samples');
  if (samplesWrap) {
    clearChildren(samplesWrap);
    for (const sample of SAMPLE_L1_TRIAGE_QUESTIONS) {
      const friendlyLabel = SAMPLE_FRIENDLY_LABELS[sample.id] || sanitizeVisibleDisplayText(sample.label);
      const btn = makeEl('button', 'btn-sm sample-pill-btn', friendlyLabel);
      btn.type = 'button';
      btn.dataset.sampleId = sample.id;
      btn.addEventListener('click', () => {
        setWorkbenchMode('single');
        state.lastLoadedSampleTitle = sample.title || '';
        if ($('quick-triage-product')) $('quick-triage-product').value = sample.product;
        if ($('quick-triage-version')) $('quick-triage-version').value = sample.version;
        if ($('quick-triage-title')) $('quick-triage-title').value = sample.title;
        if ($('quick-triage-question')) $('quick-triage-question').value = sample.question;
        clearFieldInvalid('quick-triage-question', 'err-quick-triage');
        showTransientToast(`Loaded sample question: ${friendlyLabel}`);
      });
      samplesWrap.appendChild(btn);
    }
  }
}

// ---------- Quiet 1-Line Active-Tab Bar ----------

function renderActiveTabContext(info) {
  state.detectedTab = info || { kind: 'OTHER', tabId: null, url: null, title: '', product: null, edition: null };
  const bar = $('active-tab-context-bar');
  const pill = $('active-tab-kind-pill');
  const summary = $('active-tab-summary');
  const cta = $('btn-active-tab-cta');
  const detectBtn = $('btn-detect-open-tab');
  if (!bar || !pill || !summary || !cta) return;

  const kind = state.detectedTab.kind || 'OTHER';
  bar.dataset.tabKind = kind;

  if (kind === 'FORUM_TOPIC') {
    pill.hidden = false;
    setStatusPill(pill, 'Forum Post', 'info');
    summary.textContent = sanitizeVisibleDisplayText(
      state.detectedTab.title || 'Open Zebra developer forum post detected.'
    );
    cta.textContent = 'Audit This Post →';
    cta.hidden = false;
    if (detectBtn) {
      detectBtn.textContent = 'Refresh Tab';
      detectBtn.hidden = false;
    }
  } else if (kind === 'FORUM_LISTING') {
    pill.hidden = false;
    setStatusPill(pill, 'Forum Page', 'info');
    summary.textContent = sanitizeVisibleDisplayText(
      state.detectedTab.title || 'Open Zebra developer forum page detected.'
    );
    cta.textContent = 'Find Posts on Page →';
    cta.hidden = false;
    if (detectBtn) {
      detectBtn.textContent = 'Refresh Tab';
      detectBtn.hidden = false;
    }
  } else if (kind === 'TECHDOCS_PAGE') {
    const prodLabel = state.detectedTab.product
      ? `${HUMAN_PRODUCT_LABELS[state.detectedTab.product] || state.detectedTab.product} ${state.detectedTab.edition || ''}`.trim()
      : 'Official Guide';
    pill.hidden = false;
    setStatusPill(pill, 'Official Guide', 'ok');
    summary.textContent = sanitizeVisibleDisplayText(
      state.detectedTab.title ? `${state.detectedTab.title} (${prodLabel})` : prodLabel
    );
    cta.textContent = 'Check This Guide →';
    cta.hidden = false;
    if (detectBtn) {
      detectBtn.textContent = 'Refresh Tab';
      detectBtn.hidden = false;
    }
  } else if (kind === 'PERMISSION_NEEDED') {
    pill.hidden = true;
    summary.textContent = 'Have a Zebra page open?';
    cta.textContent = 'Connect Active Tab';
    cta.hidden = false;
    if (detectBtn) detectBtn.hidden = true;
  } else {
    pill.hidden = true;
    summary.textContent = 'Have a Zebra page open?';
    cta.hidden = true;
    if (detectBtn) {
      detectBtn.textContent = 'Connect Active Tab';
      detectBtn.hidden = false;
    }
  }
  updateLaunchButtonsDisabledState();
}

async function refreshActiveTabContext({ fromUserGesture = false } = {}) {
  if (state.isPageUnloading) return;
  if (!globalThis.chrome?.runtime?.sendMessage) {
    renderActiveTabContext({ kind: 'OTHER', tabId: null, url: null, title: '', product: null, edition: null });
    return;
  }
  try {
    const info = await sendBackgroundMessage('INSPECT_ACTIVE_TAB', {});
    renderActiveTabContext(info);
    if (fromUserGesture && info?.kind === 'OTHER') {
      showTransientToast('No open Zebra TechDocs or Forum tab found right now.');
    }
  } catch {
    renderActiveTabContext({ kind: 'OTHER', tabId: null, url: null, title: '', product: null, edition: null });
  }
}

// ---------- Pre-Launch Explicit Consent & AI Key Verification ----------

function verifyReadyToLaunchOrPrompt(
  pendingLaunchFn,
  { capturedContextLabel = 'Ready to start' } = {}
) {
  let cfg;
  try {
    cfg = readProviderFormSync();
  } catch (err) {
    navigateToView('settings');
    setProviderAlert(err.message, 'danger');
    return null;
  }

  const apiKey = String($('input-api-key')?.value || '').trim();
  if (cfg.isExternalCloud && !apiKey) {
    navigateToView('settings');
    const keyEl = $('input-api-key');
    keyEl?.focus?.();
    keyEl?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    setProviderAlert(
      `${capturedContextLabel}. Paste your AI API key above (stored in memory only) to begin.`,
      'warn'
    );
    return null;
  }

  const consentCb = $('input-public-consent');
  if (!consentCb?.checked) {
    navigateToView('console');
    const callout = $('consent-callout-box');
    callout?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    consentCb?.focus?.();
    pendingInlineLaunchFn = pendingLaunchFn;
    const inlineText = $('inline-consent-text');
    if (inlineText) {
      inlineText.textContent = `${capturedContextLabel}. Confirm public Zebra sources above before starting.`;
    }
    const inlineBox = $('inline-consent-prompt');
    if (inlineBox) inlineBox.hidden = false;
    return null;
  }

  hideInlineConsentPrompt();
  return { cfg, apiKey };
}

// ---------- 5-Step Plain-English Stepper & Instant Single-Question Answer Card ----------

export function renderHumanStepperDom(stepperEl, sentenceEl, run, doc = globalThis.document) {
  if (!stepperEl || !doc) return null;
  const computed = computeHumanStepStates(run);
  clearChildren(stepperEl);
  for (const step of computed.steps) {
    const li = makeEl('li', 'human-step', null, doc);
    li.dataset.stepId = step.id;
    li.dataset.state = step.state;
    const badgeNum = step.state === 'done' ? '✓' : String(step.index);
    li.appendChild(makeEl('span', 'human-step-num', badgeNum, doc));
    li.appendChild(makeEl('span', 'human-step-lbl', step.label, doc));
    stepperEl.appendChild(li);
  }
  if (sentenceEl) {
    sentenceEl.textContent = sanitizeVisibleDisplayText(computed.sentence);
  }
  return computed;
}

export function renderSingleAnswerCardDom(
  cardEl,
  run,
  { doc = globalThis.document, clipboard = globalThis.navigator?.clipboard } = {}
) {
  if (!cardEl || !doc) return null;
  const ledger = run?.caseLedger || [];
  if (ledger.length !== 1) {
    cardEl.hidden = true;
    return null;
  }
  const vm = buildExecutiveBriefViewModel(run);
  const row = vm?.caseRows?.[0];
  if (!row) {
    cardEl.hidden = true;
    return null;
  }

  cardEl.hidden = false;
  const titleEl = cardEl.querySelector('#single-answer-title') || doc.getElementById('single-answer-title');
  const badgeEl = cardEl.querySelector('#single-answer-badge') || doc.getElementById('single-answer-badge');
  const bodyEl = cardEl.querySelector('#single-answer-body') || doc.getElementById('single-answer-body');
  const guideRow = cardEl.querySelector('#single-answer-guide-row') || doc.getElementById('single-answer-guide-row');
  const copyBtn = cardEl.querySelector('#btn-copy-single-reply') || doc.getElementById('btn-copy-single-reply');

  if (titleEl) titleEl.textContent = sanitizeVisibleDisplayText(row.title);
  if (badgeEl) setStatusPill(badgeEl, row.plainVerdictLabel, row.verdictTone);
  if (bodyEl) bodyEl.textContent = sanitizeVisibleDisplayText(row.plainTakeaway);

  if (guideRow) {
    clearChildren(guideRow);
    if (row.targetUrl) {
      let safeHref = null;
      try {
        const u = new URL(String(row.targetUrl));
        if (u.protocol === 'https:' && u.hostname === 'techdocs.zebra.com') safeHref = u.href;
      } catch {}
      if (safeHref) {
        const a = makeEl('a', 'btn btn-sm', row.targetSection ? `Guide: ${sanitizeVisibleDisplayText(row.targetSection)} ↗` : 'Open Official Guide ↗', doc);
        a.href = safeHref;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        guideRow.appendChild(a);
      }
    }
  }

  if (copyBtn) {
    const canCopy = row.hasVerifiedCitations === true && typeof row.copyableCitedReply === 'string';
    copyBtn.disabled = !canCopy;
    copyBtn.textContent = canCopy ? 'Copy Reply' : 'No Verified Reply Yet';
    copyBtn.dataset.copyPayload = canCopy ? row.copyableCitedReply : '';
    if (clipboard) {
      copyBtn._clipboardOverride = clipboard;
    }
  }

  return row;
}

// ---------- Collapsed Advanced Diagnostics (Settings Card 4) ----------

export function stageVisualPalette(status, isCurrent, scheme = state.scheme) {
  const dark = scheme === 'dark';
  if (status === 'COMPLETED') {
    return dark
      ? { fill: '#152924', stroke: '#6fc7ae', fg: '#d9f4ec', badgeBg: '#1c3730' }
      : { fill: '#eaf4f0', stroke: '#1f6354', fg: '#15473c', badgeBg: '#d7eae3' };
  }
  if (status === 'RUNNING' || status === 'IN_FLIGHT' || isCurrent) {
    return dark
      ? { fill: '#1b2538', stroke: '#8ab0ff', fg: '#e1ebff', badgeBg: '#23324d' }
      : { fill: '#ebf0fc', stroke: '#002fa7', fg: '#001d6b', badgeBg: '#d7e2fa' };
  }
  if (status === 'PAUSED') {
    return dark
      ? { fill: '#2e2415', stroke: '#e5be73', fg: '#faecc8', badgeBg: '#3f311c' }
      : { fill: '#fbf4e4', stroke: '#8c5a18', fg: '#6c4410', badgeBg: '#f4e5c4' };
  }
  if (status === 'OUTCOME_UNKNOWN' || status === 'FAILED') {
    return dark
      ? { fill: '#331d17', stroke: '#e8957e', fg: '#fce1d9', badgeBg: '#452820' }
      : { fill: '#fbeee8', stroke: '#a84a28', fg: '#82361b', badgeBg: '#f5dcd1' };
  }
  if (status === 'SKIPPED') {
    return dark
      ? { fill: '#1c2027', stroke: '#757d8c', fg: '#c4cad4', badgeBg: '#252a33' }
      : { fill: '#f3f3ef', stroke: '#767980', fg: '#2c3038', badgeBg: '#e6e6e1' };
  }
  return dark
    ? { fill: '#181b20', stroke: '#757d8c', fg: '#eceae4', badgeBg: '#1c2027' }
    : { fill: '#fdfdfb', stroke: '#767980', fg: '#121417', badgeBg: '#f3f3ef' };
}

function renderStageTelemetry(run) {
  const box = $('stage-telemetry-box');
  if (!box) return;
  if (!state.selectedStage) {
    box.hidden = true;
    return;
  }
  const stName = state.selectedStage;
  const skill = ENRICHED_DOMAIN_SKILLS[stName];
  const st = run?.stages?.[stName] || { status: 'PENDING', summary: 'Not started' };
  const lines = [
    `[${STAGE_TITLES[stName] || stName}] · Module: ${skill?.skillId || stName}@${skill?.version || DOMAIN_SKILL_CATALOG_VERSION} · Status: ${st.status}`,
    `Purpose: ${skill?.purpose || ''}`,
  ];
  if (st.summary) lines.push(`Summary: ${st.summary}`);
  if (st.error) lines.push(`Error: ${st.error}`);

  if (stName === 'TECHDOCS_SCOUT' && run?.scoutSummary) {
    const ss = run.scoutSummary;
    lines.push(
      `Guide Discovery: ${ss.totalNetworkFetches} live fetch(es), ${ss.admittedDocs?.length || 0} admitted, ${ss.quarantinedDocs?.length || 0} held for version check.`
    );
  }

  const stageCalls = (run?.llmLedger || []).filter((c) => c.stageName === stName);
  if (stageCalls.length > 0) {
    lines.push(`AI Calls (${stageCalls.length}):`);
    for (const c of stageCalls) {
      lines.push(
        `  • ${c.subStage} (pass ${c.iteration}, batch ${c.batchIndex + 1}) → ${c.status}${c.elapsedMs ? ` (${c.elapsedMs} ms)` : ''}`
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

  const isDark = state.scheme === 'dark';
  const lineCol = isDark ? '#9ca3b0' : '#5a606d';
  const loopCol = isDark ? '#8ab0ff' : '#002fa7';

  const svg = makeSvgEl('svg', {
    class: 'topology-svg',
    viewBox: '0 0 880 186',
    role: 'img',
    'aria-label': 'Verification Pipeline Diagnostics Diagram',
  });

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
  marker.appendChild(makeSvgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: lineCol }));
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
  loopMarker.appendChild(makeSvgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: loopCol }));
  defs.appendChild(loopMarker);
  svg.appendChild(defs);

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
        stroke: lineCol,
        'stroke-width': '1.6',
        'marker-end': 'url(#arrow-head)',
      })
    );
  }

  const an = coords.ANALYST;
  const gf = coords.GOLDFISH_REVIEWER;
  svg.appendChild(
    makeSvgEl('path', {
      d: `M ${an.x + nodeW / 2} ${an.y + nodeH} L ${an.x + nodeW / 2} 90 L ${gf.x + nodeW / 2} 90 L ${gf.x + nodeW / 2} ${gf.y - 3}`,
      fill: 'none',
      stroke: lineCol,
      'stroke-width': '1.6',
      'marker-end': 'url(#arrow-head)',
    })
  );

  const qg = coords.QUALITY_GATE;
  const sc = coords.TECHDOCS_SCOUT;
  const loopsUsed = run?.budget?.gateIterationsUsed || 0;
  const maxLoops = run?.budget?.maxGateIterations ?? 1;
  svg.appendChild(
    makeSvgEl('path', {
      d: `M ${qg.x + nodeW / 2 + 24} ${qg.y} C ${qg.x + nodeW / 2 + 24} 84, ${sc.x + nodeW / 2} 96, ${sc.x + nodeW / 2} ${sc.y + nodeH + 4}`,
      fill: 'none',
      stroke: loopCol,
      'stroke-width': loopsUsed > 0 ? '2.2' : '1.4',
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
        fill: loopCol,
        'font-size': '10',
        'font-weight': '700',
        'font-family': 'monospace',
      },
      `Verify Pass ${loopsUsed}/${maxLoops}`
    )
  );

  for (const stName of STAGE_ORDER) {
    const pos = coords[stName];
    if (!pos) continue;
    const st = run?.stages?.[stName] || { status: 'PENDING' };
    const isCurrent = run?.status === 'RUNNING' && run?.currentStage === stName;
    const isSelected = state.selectedStage === stName;
    const pal = stageVisualPalette(st.status, isCurrent);
    const callCount = (run?.llmLedger || []).filter(
      (x) => x.stageName === stName && x.status === 'COMPLETED'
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
        rx: '3',
        fill: pal.fill,
        stroke: isSelected ? loopCol : pal.stroke,
        'stroke-width': isSelected ? '2.6' : isCurrent ? '2.2' : '1.5',
      })
    );

    g.appendChild(
      makeSvgEl(
        'text',
        { x: pos.x + 8, y: pos.y + 18, fill: pal.fg, 'font-size': '11.2', 'font-weight': '700' },
        STAGE_TITLES[stName] || stName
      )
    );

    g.appendChild(makeSvgEl('rect', { x: pos.x + 8, y: pos.y + 25, width: 72, height: 14, rx: '2', fill: pal.badgeBg }));
    g.appendChild(
      makeSvgEl(
        'text',
        { x: pos.x + 12, y: pos.y + 35, fill: pal.fg, 'font-size': '8.6', 'font-weight': '700', 'font-family': 'monospace' },
        STAGE_BADGES[stName] || ''
      )
    );

    const rightMeta =
      stName === 'TECHDOCS_SCOUT' && run?.scoutSummary
        ? `+${run.scoutSummary.admittedDocs?.length || 0} guides`
        : callCount > 0
        ? `${callCount} call${callCount > 1 ? 's' : ''}`
        : st.status.slice(0, 9);
    g.appendChild(
      makeSvgEl(
        'text',
        { x: pos.x + nodeW - 8, y: pos.y + 49, fill: pal.fg, 'font-size': '9.2', 'font-family': 'monospace', 'text-anchor': 'end' },
        rightMeta
      )
    );

    svg.appendChild(g);
  }

  wrap.appendChild(svg);
}

function renderDag(run) {
  const grid = $('dag-grid');
  if (!grid) return;
  clearChildren(grid);
  for (const stName of STAGE_ORDER) {
    const st = run?.stages?.[stName] || { status: 'PENDING', summary: 'Waiting' };
    const card = makeEl('div', `stage-node${state.selectedStage === stName ? ' is-selected' : ''}`);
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
      makeEl('div', 'stage-summary', st.error ? `Error: ${st.error}` : st.summary || 'Pending')
    );
    grid.appendChild(card);
  }
}

function renderHorizontalBarSvg(title, rows, total) {
  const pal = ANALYTICS_BAR_PALETTES[state.scheme === 'dark' ? 'dark' : 'light'];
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
  const maxBarW = 152;

  rows.forEach((r, idx) => {
    const y = 6 + idx * rowH;
    const w = Math.max(r.count > 0 ? 5 : 0, Math.round((r.count / safeTotal) * maxBarW));
    const pct = total > 0 ? Math.round((r.count / total) * 100) : 0;

    svg.appendChild(
      makeSvgEl('text', { x: '2', y: y + 13, fill: pal.label, 'font-size': '10.2', 'font-weight': '600' }, r.label)
    );
    svg.appendChild(
      makeSvgEl('rect', { x: barStartX, y: y + 2, width: maxBarW, height: '14', rx: '2', fill: pal.track })
    );
    if (w > 0) {
      svg.appendChild(
        makeSvgEl('rect', { x: barStartX, y: y + 2, width: w, height: '14', rx: '2', fill: r.color })
      );
    }
    svg.appendChild(
      makeSvgEl(
        'text',
        { x: barStartX + maxBarW + 6, y: y + 13, fill: pal.num, 'font-size': '10', 'font-family': 'monospace' },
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
  const pal = ANALYTICS_BAR_PALETTES[state.scheme === 'dark' ? 'dark' : 'light'];

  const dispCard = renderHorizontalBarSvg(
    'Documentation Decisions',
    [
      { label: 'Suggested Doc Fixes', count: patterns.reviewCandidateCount, color: pal.orange },
      { label: 'Docs Already Clear', count: patterns.noChangeCount, color: pal.okCol },
      { label: 'Needs Device Info', count: patterns.unresolvedCount, color: pal.neutral },
      { label: 'Recurring Patterns', count: patterns.establishedCandidatePatterns, color: pal.ikb },
    ],
    total
  );
  wrap.appendChild(dispCard);

  const countBy = (fn) => ledger.filter(fn).length;
  const answerCard = renderHorizontalBarSvg(
    'Answer Readiness',
    [
      { label: 'Ready to Send', count: countBy((c) => c.answerability === 'COMPLETE'), color: pal.ikb },
      { label: 'Partial Answer', count: countBy((c) => c.answerability === 'PARTIAL'), color: pal.yellowCol },
      { label: 'Needs More Info', count: countBy((c) => c.answerability === 'INSUFFICIENT'), color: pal.limeCol },
      { label: 'Clear in Docs', count: countBy((c) => c.humanFindApply === 'DIRECT_AND_COMPLETE'), color: pal.okCol },
      {
        label: 'Hard to Find in Docs',
        count: countBy(
          (c) => c.humanFindApply === 'FRAGMENTED_MULTI_PAGE' || c.humanFindApply === 'TERMINOLOGY_OR_CONTRACT_CONFLICT'
        ),
        color: pal.orange,
      },
    ],
    ledger.length
  );
  wrap.appendChild(answerCard);
}

function renderEventStream(run) {
  const box = $('event-stream');
  if (!box) return;
  clearChildren(box);
  const events = run?.events || [];
  if (!events.length) {
    box.appendChild(makeEl('div', 'event-row', 'No activity events recorded yet.'));
    return;
  }
  for (const ev of events.slice(-80)) {
    const ts = String(ev.time || '').slice(11, 19);
    box.appendChild(makeEl('div', 'event-row', `[${ts}] [${ev.stage}] ${ev.type}: ${ev.detail}`));
  }
  box.scrollTop = box.scrollHeight;
}

// ---------- Zero-Key Deterministic Quick Guide Check ----------

function populateInstantLintSamples() {
  const wrap = $('instant-lint-samples');
  if (!wrap) return;
  clearChildren(wrap);
  const samples = Array.isArray(LINT_SAMPLE_GUIDES) ? LINT_SAMPLE_GUIDES : [];
  for (const sample of samples) {
    const label = sanitizeVisibleDisplayText(sample.label || sample.title || 'Sample Guide');
    const btn = makeEl('button', 'btn-sm', `Test ${label}`);
    btn.type = 'button';
    if (sample.id) btn.dataset.lintSampleId = sample.id;
    btn.addEventListener('click', () => {
      const result = lintOfficialGuideText(sample.input || sample);
      renderInstantLintResult(result, label);
    });
    wrap.appendChild(btn);
  }
}

export function renderInstantLintResult(result, sourceLabel = 'Official TechDocs guide') {
  state.lastLintResult = result || null;
  const card = $('instant-lint-card');
  const pill = $('instant-lint-status-pill');
  const meta = $('instant-lint-meta');
  const list = $('instant-lint-results');
  const copyBtn = $('btn-copy-lint-checklist');
  if (card) card.hidden = false;

  if (!result) {
    if (pill) setStatusPill(pill, 'Ready', 'neutral');
    if (meta) {
      meta.textContent = '';
      meta.hidden = true;
    }
    if (list) clearChildren(list);
    if (copyBtn) copyBtn.disabled = true;
    return null;
  }

  const total = Number(result.counts?.total || result.findings?.length || 0);
  const checksRun = Number(result.checksRun || 4);
  if (pill) {
    if (result.status === 'CLEAR' || total === 0) {
      setStatusPill(pill, `All ${checksRun} Checks Clear`, 'ok');
    } else {
      setStatusPill(pill, `${total} Issue${total === 1 ? '' : 's'} Flagged`, 'warn');
    }
  }
  if (meta) {
    meta.textContent = `Checked: ${sanitizeVisibleDisplayText(sourceLabel)} · ${checksRun} instant writing checks completed locally.`;
    meta.hidden = false;
  }
  if (copyBtn) {
    copyBtn.disabled = false;
    copyBtn.textContent = 'Copy Writer Checklist';
  }

  if (list) {
    clearChildren(list);
    const findings = Array.isArray(result.findings) ? result.findings : [];
    if (!findings.length) {
      list.appendChild(
        makeEl('div', 'lint-clear-box', `Pass — all ${checksRun} writing checks passed on this guide excerpt.`)
      );
    } else {
      for (const f of findings) {
        const item = makeEl('article', 'lint-finding');
        item.dataset.severity = f.severity === 'HIGH' ? 'HIGH' : 'MEDIUM';
        const head = makeEl('div', 'lint-finding-head');
        head.appendChild(makeEl('span', 'lint-finding-title', sanitizeVisibleDisplayText(f.title || 'Flagged Item')));
        const sevPill = makeEl('span', '');
        setStatusPill(
          sevPill,
          f.severity === 'HIGH' ? 'Flagged · High Priority' : 'Flagged · Worth Updating',
          f.severity === 'HIGH' ? 'danger' : 'warn'
        );
        head.appendChild(sevPill);
        item.appendChild(head);

        if (f.detail) {
          item.appendChild(makeEl('p', 'muted', sanitizeVisibleDisplayText(f.detail)));
        }
        if (f.verbatimEvidence) {
          item.appendChild(makeEl('blockquote', 'lint-evidence-quote', sanitizeVisibleDisplayText(f.verbatimEvidence)));
        }
        if (f.suggestedAction) {
          item.appendChild(makeEl('p', '', `Suggested edit: ${sanitizeVisibleDisplayText(f.suggestedAction)}`));
        }
        list.appendChild(item);
      }
    }
  }
  return result;
}

async function runInstantLintOnOpenTab() {
  const meta = $('instant-lint-meta');
  const card = $('instant-lint-card');
  if (card) card.hidden = false;
  try {
    const granted = await requestOriginsFromGesture(['https://techdocs.zebra.com/*']);
    if (!granted) {
      if (meta) {
        meta.textContent = 'Site access for techdocs.zebra.com was not granted. Use a built-in sample button above to test offline.';
        meta.hidden = false;
      }
      return null;
    }
    const captured = await sendBackgroundMessage('CAPTURE_TECHDOCS_TAB', {});
    const extracted = extractLintInputFromHtml(captured.html, captured.url, { doc: getInertParserDoc() });
    const result = lintOfficialGuideText(extracted);
    return renderInstantLintResult(result, extracted.title || captured.title || 'Open TechDocs Tab');
  } catch {
    if (meta) {
      meta.textContent = 'No open Zebra TechDocs tab was detected right now. Try one of the built-in sample buttons above.';
      meta.hidden = false;
    }
    return null;
  }
}

// ---------- Built-in Verified 6-Case Showcase Loader ----------

export async function loadBuiltinShowcaseAction() {
  if (state.runningRunId || state.activeRun?.status === 'RUNNING') return null;
  const sample = cloneBuiltinShowcaseRun();
  await applyRunToUi(sample);
  return sample;
}

// ---------- Pure-DOM 60-Second Executive Summary (100% Plain English) ----------

export function renderExecutiveBriefDom(
  summaryEl,
  run,
  { doc = globalThis.document, clipboard = globalThis.navigator?.clipboard, onLoadShowcase = null } = {}
) {
  if (!summaryEl || !doc) return null;
  clearChildren(summaryEl);

  const vm = buildExecutiveBriefViewModel(run);
  if (!vm) {
    summaryEl.appendChild(
      makeEl('p', 'muted', 'Ask a question or run a forum audit to view your 60-second summary and ready replies.', doc)
    );
    if (typeof onLoadShowcase === 'function') {
      const ctaBtn = makeEl('button', 'btn-primary btn-sm', 'Explore 6-Case Verified Study', doc);
      ctaBtn.type = 'button';
      ctaBtn.dataset.action = 'load-showcase';
      ctaBtn.addEventListener('click', () => {
        Promise.resolve(onLoadShowcase()).catch(() => {});
      });
      summaryEl.appendChild(ctaBtn);
    }
    return null;
  }

  const headerBar = makeEl('div', 'exec-brief-header', null, doc);
  if (!vm.isBuiltinShowcase) {
    headerBar.appendChild(makeEl('span', 'pill pill-info', `Analysis ${vm.runIdShort}`, doc));
  }
  headerBar.appendChild(makeEl('span', 'pill', sanitizeVisibleDisplayText(vm.modelLabel), doc));
  headerBar.appendChild(makeEl('span', 'pill pill-ok', sanitizeVisibleDisplayText(vm.operatingCostBadge), doc));
  if (vm.isBuiltinShowcase) {
    headerBar.appendChild(makeEl('span', 'pill pill-info pill-sample', 'Sample Study', doc));
  }
  summaryEl.appendChild(headerBar);

  if (Array.isArray(vm.takeaways) && vm.takeaways.length > 0) {
    const takeawaysGrid = makeEl('div', 'exec-takeaways-list', null, doc);
    for (const tk of vm.takeaways.slice(0, 3)) {
      const tkCard = makeEl('article', 'exec-takeaway-item', null, doc);
      tkCard.dataset.takeawayId = tk.id || '';
      tkCard.appendChild(makeEl('h3', 'exec-takeaway-title', sanitizeVisibleDisplayText(tk.title || ''), doc));
      tkCard.appendChild(makeEl('p', 'exec-takeaway-detail', sanitizeVisibleDisplayText(tk.detail || ''), doc));
      takeawaysGrid.appendChild(tkCard);
    }
    summaryEl.appendChild(takeawaysGrid);
  }

  const cardsGrid = makeEl('div', 'exec-brief-cards', null, doc);
  for (const card of vm.cards || []) {
    const article = makeEl('article', 'exec-brief-card', null, doc);
    article.dataset.cardId = card.id;
    article.appendChild(makeEl('span', 'eyebrow', sanitizeVisibleDisplayText(card.eyebrow), doc));
    article.appendChild(makeEl('div', 'exec-brief-val', sanitizeVisibleDisplayText(card.value), doc));
    article.appendChild(makeEl('h3', 'studio-h3', sanitizeVisibleDisplayText(card.title), doc));
    article.appendChild(makeEl('p', 'muted', sanitizeVisibleDisplayText(card.detail), doc));
    cardsGrid.appendChild(article);
  }
  summaryEl.appendChild(cardsGrid);

  const casesWrap = makeEl('div', 'exec-brief-cases', null, doc);
  for (const row of vm.caseRows || []) {
    const rowCard = makeEl('article', 'exec-case-row', null, doc);
    rowCard.dataset.caseId = row.caseId;

    const head = makeEl('div', 'exec-case-head', null, doc);
    head.appendChild(makeEl('h4', 'exec-case-title', sanitizeVisibleDisplayText(row.title), doc));
    const badgeClass =
      row.verdictTone === 'warn'
        ? 'pill pill-warn'
        : row.verdictTone === 'ok'
        ? 'pill pill-ok'
        : 'pill';
    head.appendChild(makeEl('span', badgeClass, sanitizeVisibleDisplayText(row.plainVerdictLabel), doc));
    rowCard.appendChild(head);

    const metaRow = makeEl('div', 'btn-row', null, doc);
    if (row.isAdHoc) {
      metaRow.appendChild(makeEl('span', 'pill pill-info', sanitizeVisibleDisplayText(row.sourceBadge || 'Single Question'), doc));
    } else if (row.sourceUrl) {
      let safeSourceHref = null;
      try {
        const parsed = new URL(String(row.sourceUrl));
        if (parsed.protocol === 'https:' && parsed.hostname === 'developer.zebra.com') {
          safeSourceHref = parsed.href;
        }
      } catch {}
      if (safeSourceHref) {
        const aSrc = makeEl('a', '', 'View Forum Post ↗', doc);
        aSrc.href = safeSourceHref;
        aSrc.target = '_blank';
        aSrc.rel = 'noopener noreferrer';
        metaRow.appendChild(aSrc);
      } else {
        metaRow.appendChild(makeEl('span', 'pill', 'Public Developer Forum', doc));
      }
    }
    metaRow.appendChild(makeEl('span', 'pill', `Version: ${sanitizeVisibleDisplayText(formatHumanEditionLabel(row.edition) || row.edition || 'Not specified')}`, doc));
    rowCard.appendChild(metaRow);

    rowCard.appendChild(makeEl('p', 'exec-case-takeaway', sanitizeVisibleDisplayText(row.plainTakeaway), doc));

    if (row.targetUrl) {
      let safeDocHref = null;
      try {
        const parsedDoc = new URL(String(row.targetUrl));
        if (parsedDoc.protocol === 'https:' && parsedDoc.hostname === 'techdocs.zebra.com') {
          safeDocHref = parsedDoc.href;
        }
      } catch {}
      if (safeDocHref) {
        const docLine = makeEl('p', 'muted', 'Official Guide: ', doc);
        const linkLabel = row.targetSection
          ? `${sanitizeVisibleDisplayText(row.targetSection)} ↗`
          : 'Open Official Guide ↗';
        const aDoc = makeEl('a', '', linkLabel, doc);
        aDoc.href = safeDocHref;
        aDoc.target = '_blank';
        aDoc.rel = 'noopener noreferrer';
        docLine.appendChild(aDoc);
        rowCard.appendChild(docLine);
      }
    }

    const actions = makeEl('div', 'btn-row', null, doc);
    const canCopy = row.hasVerifiedCitations === true && typeof row.copyableCitedReply === 'string';
    const copyBtn = makeEl(
      'button',
      canCopy ? 'btn-primary btn-sm' : 'btn-sm',
      canCopy ? 'Copy Cited Reply' : 'No Verified Citation to Copy',
      doc
    );
    copyBtn.type = 'button';
    copyBtn.disabled = !canCopy;
    copyBtn.dataset.action = 'copy-cited-reply';
    if (canCopy) {
      if (typeof doc.createElementNS === 'function') {
        copyBtn.prepend(createUiIconSvg('copy', 13, doc));
      }
      copyBtn.addEventListener('click', async () => {
        try {
          if (!clipboard?.writeText) throw new Error('Clipboard unavailable');
          await clipboard.writeText(row.copyableCitedReply);
          copyBtn.textContent = 'Copied Reply!';
          showTransientToast('Copied cited reply to clipboard.');
          setTimeout(() => {
            copyBtn.textContent = 'Copy Cited Reply';
            if (typeof doc.createElementNS === 'function') {
              copyBtn.prepend(createUiIconSvg('copy', 13, doc));
            }
          }, 1800);
        } catch {
          copyBtn.textContent = 'Copy Blocked';
        }
      });
    }
    actions.appendChild(copyBtn);
    rowCard.appendChild(actions);
    casesWrap.appendChild(rowCard);
  }
  summaryEl.appendChild(casesWrap);
  return vm;
}

export function renderPatternsAndExports(run) {
  const container = $('pattern-summary-container');
  const summaryEl = $('editorial-preview-summary');
  if (!container) return;
  clearChildren(container);
  clearChildren($('analytics-charts-wrap'));
  if (summaryEl) clearChildren(summaryEl);

  const hasRun = Boolean(run && Array.isArray(run.caseLedger));
  for (const btnId of ['btn-export-html', 'btn-export-md', 'btn-export-csv', 'btn-export-xlsx', 'btn-export-json']) {
    const b = $(btnId);
    if (b) b.disabled = !hasRun;
  }

  if (!hasRun) {
    container.appendChild(makeEl('p', 'muted', 'No analysis selected yet.'));
    if (summaryEl) renderExecutiveBriefDom(summaryEl, null, { onLoadShowcase: loadBuiltinShowcaseAction });
    if ($('markdown-report-preview')) {
      $('markdown-report-preview').textContent = 'Run an analysis to preview the full Markdown report.';
    }
    return;
  }

  const patterns = synthesizeCrossCasePatterns(run.caseLedger, run.humanReviews);
  renderAnalyticsChartsSvg(run, patterns);

  const summaryBar = makeEl('div', 'btn-row');
  summaryBar.appendChild(makeEl('span', 'pill pill-info', `Questions: ${patterns.totalUniqueCases}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-warn', `Suggested Doc Fixes: ${patterns.reviewCandidateCount}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-ok', `Docs Already Clear: ${patterns.noChangeCount}`));
  summaryBar.appendChild(makeEl('span', 'pill', `Needs Device Info: ${patterns.unresolvedCount}`));
  summaryBar.appendChild(makeEl('span', 'pill pill-info', `Recurring Patterns: ${patterns.establishedCandidatePatterns}`));
  container.appendChild(summaryBar);

  if (patterns.patterns.length > 0) {
    const tbl = makeEl('table', 'pattern-table');
    const thead = makeEl('thead');
    const hr = makeEl('tr');
    for (const col of ['Writing Pattern', 'Questions', 'Scope', 'Review Status', 'Recommendation']) {
      hr.appendChild(makeEl('th', '', col));
    }
    thead.appendChild(hr);
    tbl.appendChild(thead);

    const tbody = makeEl('tbody');
    for (const p of patterns.patterns) {
      const hp = formatHumanPatternRow(p);
      const tr = makeEl('tr');
      tr.appendChild(makeEl('td', '', hp.themeLabel));
      tr.appendChild(makeEl('td', '', `${hp.caseCount} (${hp.caseIdsText})`));
      tr.appendChild(makeEl('td', '', hp.scopeLabel));
      tr.appendChild(makeEl('td', '', hp.statusLabel));
      tr.appendChild(makeEl('td', '', hp.recommendation));
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
    container.appendChild(tbl);
  } else {
    container.appendChild(
      makeEl(
        'p',
        'muted',
        'No recurring documentation changes needed in this analysis — published TechDocs guides were already clear or need device version details first.'
      )
    );
  }

  container.appendChild(
    makeEl(
      'div',
      'alert-box',
      'Storage & Hosting Cost: $0/month — everything stays locally inside your browser.'
    )
  );

  if (summaryEl) {
    renderExecutiveBriefDom(summaryEl, run, { onLoadShowcase: loadBuiltinShowcaseAction });
  }

  if ($('markdown-report-preview')) {
    $('markdown-report-preview').textContent = buildHarnessMarkdownReport(run);
  }
}

function openQuoteInspectorModal(caseEntry, citation) {
  const modal = $('quote-inspector-modal');
  if (!modal) return;
  const ev = (caseEntry.evidence || []).find((e) => e.id === citation.evidenceId);
  if ($('inspector-title')) {
    $('inspector-title').textContent = `Verified Source Quote · ${sanitizeVisibleDisplayText(ev?.sectionHeading || 'Official TechDocs')}`;
  }
  if ($('inspector-meta')) {
    $('inspector-meta').textContent = ev
      ? `Version: ${sanitizeVisibleDisplayText(formatHumanEditionLabel(ev.sourceEdition) || ev.sourceEdition)} · Section: ${sanitizeVisibleDisplayText(ev.sectionHeading)}`
      : '';
  }
  const link = $('inspector-link');
  let safeEvHref = 'https://techdocs.zebra.com/';
  try {
    const u = new URL(String(ev?.url || ''));
    if (u.protocol === 'https:' && u.hostname === 'techdocs.zebra.com') safeEvHref = u.href;
  } catch {}
  if (link) {
    link.href = safeEvHref;
    link.textContent = 'Open Official TechDocs Page ↗';
  }

  const box = $('inspector-excerpt');
  if (box) {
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
      box.appendChild(makeEl('mark', 'quote-highlight', rawSource.slice(mapped.rawStart, mapped.rawEnd)));
      box.appendChild(document.createTextNode(rawSource.slice(mapped.rawEnd)));
    } else {
      box.appendChild(document.createTextNode(rawSource));
    }
  }

  if (typeof modal.showModal === 'function') {
    modal.showModal();
  } else {
    modal.setAttribute('open', 'open');
  }
}

export function renderCaseCards(run) {
  const container = $('cases-container');
  if (!container) return;
  clearChildren(container);

  const ledger = run?.caseLedger || [];
  const reviews = run?.humanReviews || [];
  const decorated = ledger.map((c) => ({
    ...c,
    _eff: computeEffectiveCaseDisposition(c, reviews),
  }));

  const filtered =
    state.caseFilter === 'ALL'
      ? decorated
      : decorated.filter((c) => c._eff.effectiveDisposition === state.caseFilter);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (state.casePage >= totalPages) state.casePage = totalPages - 1;
  const start = state.casePage * PAGE_SIZE;
  const slice = filtered.slice(start, start + PAGE_SIZE);

  if ($('cases-pagination-info')) {
    $('cases-pagination-info').textContent = `${filtered.length} question${filtered.length === 1 ? '' : 's'} · Page ${state.casePage + 1}/${totalPages}`;
  }
  if ($('btn-prev-page')) $('btn-prev-page').disabled = state.casePage <= 0;
  if ($('btn-next-page')) $('btn-next-page').disabled = state.casePage + 1 >= totalPages;

  const samplePill = $('cases-sample-study-pill');
  const isShowcaseRun = Boolean(run?.isBuiltinShowcase || state.activeRun?.isBuiltinShowcase);
  if (samplePill) samplePill.hidden = !isShowcaseRun;

  if (!slice.length) {
    container.appendChild(makeEl('p', 'muted', 'No questions match the current filter.'));
    return;
  }

  const HUMAN_DECISION_LABELS = {
    APPROVE_CANDIDATE: 'Approved Suggestion',
    RETAIN_CURRENT_DOCS: 'Keep Docs Unchanged',
    NEEDS_ENGINEERING_CHECK: 'Needs Engineering Check',
    DEFER_INSUFFICIENT: 'Needs More Info',
  };

  for (const c of slice) {
    const disp = formatHumanDisposition(c._eff.effectiveDisposition);
    const card = makeEl('article', 'case-card');
    card.dataset.caseId = c.id;

    const hdr = makeEl('div', 'case-card-header');
    hdr.appendChild(
      makeEl('span', 'case-title', sanitizeVisibleDisplayText(c.title || 'Developer Question'))
    );

    const badges = makeEl('div', 'btn-row');
    if (run?.isBuiltinShowcase) {
      badges.appendChild(makeEl('span', 'pill pill-info pill-sample', 'Sample Study'));
    }
    const dispPill = makeEl('span', '');
    setStatusPill(dispPill, disp.label, disp.tone);
    badges.appendChild(dispPill);
    if (c._eff.humanReviewed) {
      const hPill = makeEl('span', '');
      setStatusPill(hPill, `Reviewed: ${HUMAN_DECISION_LABELS[c._eff.humanDecision] || 'Updated'}`, 'info');
      badges.appendChild(hPill);
    }
    hdr.appendChild(badges);
    card.appendChild(hdr);

    const metaRow = makeEl('div', 'btn-row');
    if (isAdHocSourceUrl(c.forum_url)) {
      metaRow.appendChild(makeEl('span', 'pill pill-info', 'Single Question'));
    } else {
      let safeForumHref = 'https://developer.zebra.com/';
      try {
        const fu = new URL(String(c.forum_url || ''));
        if (fu.protocol === 'https:' && fu.hostname === 'developer.zebra.com') safeForumHref = fu.href;
      } catch {}
      const aForum = makeEl('a', '', 'View Forum Post ↗');
      aForum.href = safeForumHref;
      aForum.target = '_blank';
      aForum.rel = 'noopener noreferrer';
      metaRow.appendChild(aForum);
    }
    metaRow.appendChild(makeEl('span', 'pill', `Version: ${sanitizeVisibleDisplayText(formatHumanEditionLabel(c.edition) || 'Not specified')}`));
    if (c._eff.effectiveDisposition === 'NO_CHANGE_CANDIDATE') {
      metaRow.appendChild(makeEl('span', 'pill pill-ok', 'Leave current TechDocs page unchanged'));
    }
    card.appendChild(metaRow);

    // Ready-to-Send Reply Box
    const replyBox = makeEl('div', 'reply-box');
    const replyHdr = makeEl('div', 'reply-box-header');
    replyHdr.appendChild(makeEl('span', 'reply-box-label', 'Ready-to-Send Reply'));

    const replyActions = makeEl('div', 'btn-row');
    const ansTone = c.answerability === 'COMPLETE' ? 'ok' : c.answerability === 'PARTIAL' ? 'warn' : 'neutral';
    const ansPill = makeEl('span', '');
    setStatusPill(
      ansPill,
      c.answerability === 'COMPLETE'
        ? 'Ready to Send'
        : c.answerability === 'PARTIAL'
        ? 'Partial Answer'
        : 'Needs More Info',
      ansTone
    );
    replyActions.appendChild(ansPill);

    const validCitations = (c.verifiedClaims || []).flatMap((vc) =>
      (vc.citations || []).filter((cit) => cit.valid)
    );
    const hasVerifiedCitations =
      validCitations.length > 0 &&
      c.answerability !== 'INSUFFICIENT' &&
      c._eff.effectiveDisposition !== 'UNRESOLVED';
    const copyBtn = makeEl('button', hasVerifiedCitations ? 'btn-primary btn-sm' : 'btn-sm', 'Copy Reply');
    copyBtn.type = 'button';
    copyBtn.disabled = !hasVerifiedCitations;
    if (hasVerifiedCitations) {
      copyBtn.addEventListener('click', async () => {
        const citedUrls = [...new Set(validCitations.map((cit) => cit.url).filter(Boolean))].slice(0, 3);
        const draftPayload = [
          sanitizeVisibleDisplayText(c.cautiousAnswer || ''),
          citedUrls.length ? `\nOfficial TechDocs References:\n- ${citedUrls.join('\n- ')}` : '',
        ]
          .join('')
          .trim();
        try {
          await navigator.clipboard.writeText(draftPayload);
          copyBtn.textContent = 'Copied!';
          showTransientToast('Copied reply to clipboard.');
          setTimeout(() => {
            copyBtn.textContent = 'Copy Reply';
          }, 1600);
        } catch {
          copyBtn.textContent = 'Copy Blocked';
        }
      });
    }
    replyActions.appendChild(copyBtn);
    replyHdr.appendChild(replyActions);
    replyBox.appendChild(replyHdr);
    replyBox.appendChild(
      makeEl('p', '', sanitizeVisibleDisplayText(c.cautiousAnswer || 'Not enough matching documentation was found yet.'))
    );
    card.appendChild(replyBox);

    // Side-by-Side Suggested Clearer Wording
    if (c.proposedRevisionDraft && c._eff.effectiveDisposition === 'DOCUMENTATION_REVIEW_CANDIDATE') {
      const propCleaned = stripDraftVerificationPrefix(c.proposedRevisionDraft.proposedWording || '');
      const dBox = makeEl('div', 'draft-box');
      const dHdr = makeEl('div', 'case-card-header');
      dHdr.appendChild(
        makeEl(
          'strong',
          '',
          `Suggested Doc Fix · Section: ${sanitizeVisibleDisplayText(c.proposedRevisionDraft.sectionHeading || 'Official Guide')}`
        )
      );
      if (propCleaned.stripped) {
        dHdr.appendChild(makeEl('span', 'pill pill-draft', 'Draft · verify before publishing'));
      }
      dBox.appendChild(dHdr);

      const diffGrid = makeEl('div', 'revision-diff-grid');
      const origCol = makeEl('div', 'diff-col diff-col-original');
      origCol.appendChild(makeEl('span', 'diff-col-label', 'What TechDocs Says Today'));
      origCol.appendChild(
        makeEl('div', '', `"${sanitizeVisibleDisplayText(c.proposedRevisionDraft.originalExcerpt || '')}"`)
      );
      diffGrid.appendChild(origCol);

      const propCol = makeEl('div', 'diff-col diff-col-proposed');
      propCol.appendChild(makeEl('span', 'diff-col-label', 'Suggested Clearer Wording'));
      propCol.appendChild(makeEl('div', '', propCleaned.text));
      diffGrid.appendChild(propCol);

      dBox.appendChild(diffGrid);
      dBox.appendChild(
        makeEl(
          'p',
          'muted',
          `Confirm with Engineering: ${sanitizeVisibleDisplayText(c.proposedRevisionDraft.engineeringVerificationQuestion || '')}`
        )
      );
      card.appendChild(dBox);
    }

    // Collapsed verified source quotes: deduplicated by normalized claim text with merged citations
    // Shows first 3 distinct claims upfront and nests remaining quotes inside .more-quotes-details
    const distinctClaims = [];
    const claimsByKey = new Map();
    for (const vc of c.verifiedClaims || []) {
      const cleanText = sanitizeVisibleDisplayText(vc.text || '');
      const key = cleanText.replace(/\s+/g, ' ').trim().toLowerCase();
      let entry = claimsByKey.get(key);
      if (!entry) {
        entry = { text: cleanText, citations: [], seenCitKeys: new Set() };
        claimsByKey.set(key, entry);
        distinctClaims.push(entry);
      }
      for (const cit of (vc.citations || []).filter((x) => x.valid)) {
        const citKey = `${cit.evidenceId || ''}|${cit.url || ''}|${cit.quote || ''}`;
        if (!entry.seenCitKeys.has(citKey)) {
          entry.seenCitKeys.add(citKey);
          entry.citations.push(cit);
        }
      }
    }

    const renderClaimListUl = (items) => {
      const ul = makeEl('ul', 'claim-list');
      for (const vc of items) {
        const li = makeEl('li', '');
        li.appendChild(document.createTextNode(`${vc.text} `));
        vc.citations.forEach((cit, citIdx) => {
          if (citIdx > 0) li.appendChild(document.createTextNode(' '));
          const ev = (c.evidence || []).find((e) => e.id === cit.evidenceId);
          const btnLabel = vc.citations.length > 1 ? `Inspect Quote ${citIdx + 1}` : 'Inspect Source Quote';
          const btn = makeEl('button', 'btn-sm', btnLabel);
          btn.type = 'button';
          if (ev?.sectionHeading) {
            btn.setAttribute('title', sanitizeVisibleDisplayText(ev.sectionHeading));
          }
          btn.addEventListener('click', () => openQuoteInspectorModal(c, cit));
          li.appendChild(btn);
        });
        ul.appendChild(li);
      }
      return ul;
    };

    const claimCount = distinctClaims.length;
    const quotesDetails = makeEl('details', 'advanced-details case-quotes-details');
    quotesDetails.appendChild(
      makeEl('summary', '', `View verified source quotes (${claimCount})`)
    );
    const quotesBody = makeEl('div', 'advanced-details-body');

    if (claimCount > 0) {
      quotesBody.appendChild(renderClaimListUl(distinctClaims.slice(0, 3)));
      if (claimCount > 3) {
        const moreDetails = makeEl('details', 'advanced-details more-quotes-details');
        moreDetails.appendChild(
          makeEl('summary', '', `Show all ${claimCount} verified quotes (${claimCount - 3} more)`)
        );
        const moreBody = makeEl('div', 'advanced-details-body');
        moreBody.appendChild(renderClaimListUl(distinctClaims.slice(3)));
        moreDetails.appendChild(moreBody);
        quotesBody.appendChild(moreDetails);
      }
    } else {
      quotesBody.appendChild(makeEl('p', 'muted', 'No exact-edition source quote was matched for this question.'));
    }
    if (c.missingContext) {
      quotesBody.appendChild(
        makeEl('p', 'muted', `Missing Details: ${sanitizeVisibleDisplayText(c.missingContext)}`)
      );
    }
    if (c.gateReason) {
      quotesBody.appendChild(
        makeEl('p', 'muted', `Verification Note: ${formatPlainVerificationNote(c.gateReason)}`)
      );
    }
    quotesDetails.appendChild(quotesBody);
    card.appendChild(quotesDetails);

    // Human Reviewer Actions
    const adj = makeEl('div', 'adjudication-bar');
    const noteInput = makeEl('input', '');
    noteInput.type = 'text';
    noteInput.placeholder = 'Optional reviewer note…';
    noteInput.value = c._eff.humanNote || '';
    adj.appendChild(noteInput);

    const adjBtns = makeEl('div', 'btn-row');
    const decisions = [
      ['APPROVE_CANDIDATE', 'Approve Suggestion', 'btn-ok btn-sm'],
      ['RETAIN_CURRENT_DOCS', 'Keep Docs Unchanged', 'btn-sm'],
      ['NEEDS_ENGINEERING_CHECK', 'Needs Engineering Check', 'btn-sm'],
      ['DEFER_INSUFFICIENT', 'Needs More Info', 'btn-sm'],
    ];
    for (const [code, label, cls] of decisions) {
      const b = makeEl('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', async () => {
        if (run?.isBuiltinShowcase) {
          const next = structuredClone(run);
          if (!Array.isArray(next.humanReviews)) next.humanReviews = [];
          next.humanReviews.push({
            seq: next.humanReviews.length + 1,
            caseId: c.id,
            decision: code,
            note: sanitizeVisibleDisplayText(noteInput.value || ''),
            timestamp: new Date().toISOString(),
          });
          next.patterns = synthesizeCrossCasePatterns(next.caseLedger, next.humanReviews);
          await applyRunToUi(next);
          showTransientToast(
            'Saved review choice in this sample preview (this session only — run a live audit to save permanently).'
          );
          return;
        }
        try {
          const runStore = await openHarnessRunStore(indexedDB);
          try {
            const updated = await runStore.recordHumanReview(run.runId, {
              caseId: c.id,
              decision: code,
              note: noteInput.value,
            });
            await applyRunToUi(updated);
            showTransientToast(`Saved review decision: ${label}`);
          } finally {
            runStore.close();
          }
        } catch (err) {
          setWorkbenchFeedback(`Could not save review: ${err.message}`, 'danger');
        }
      });
      adjBtns.appendChild(b);
    }
    adj.appendChild(adjBtns);
    card.appendChild(adj);
    container.appendChild(card);
  }
}

// ---------- Collapsed Diagnostics Safeguards & Modules (Settings Card 4) ----------

function renderSkillsAndHooksInspector(run) {
  const hookStrip = $('hooks-summary-strip');
  const hookGrid = $('hooks-inspector-grid');
  const ledgerList = $('hook-ledger-list');
  const skillsGrid = $('skills-catalog-grid');
  if (!hookGrid || !skillsGrid) return;

  const { ledger, stats } = (() => {
    const hs = hydrateHookState(run);
    const s = run?.hookStats || { total: hs.ledger.length, pass: 0, warn: 0, block: 0, loop: 0, byHook: {} };
    return { ledger: hs.ledger, stats: s };
  })();

  if (hookStrip) {
    clearChildren(hookStrip);
    hookStrip.appendChild(makeEl('span', 'pill pill-info', `Checks Run: ${stats.total || ledger.length}`));
    hookStrip.appendChild(makeEl('span', 'pill pill-ok', `Passed: ${stats.pass || 0}`));
    hookStrip.appendChild(makeEl('span', 'pill pill-warn', `Warnings: ${(stats.warn || 0) + (stats.loop || 0)}`));
    hookStrip.appendChild(makeEl('span', 'pill pill-danger', `Blocked: ${stats.block || 0}`));
  }

  clearChildren(hookGrid);
  for (const h of HOOK_DEFINITIONS) {
    const card = makeEl('article', 'hook-card');
    card.dataset.category = h.category;
    card.dataset.hookId = h.id;

    const head = makeEl('div', 'hook-card-head');
    const titleWrap = makeEl('div', '');
    titleWrap.appendChild(makeEl('h3', 'studio-h3', sanitizeVisibleDisplayText(h.name)));
    head.appendChild(titleWrap);

    const toggleLbl = makeEl('label', 'hook-toggle');
    const cb = makeEl('input', '');
    cb.type = 'checkbox';
    cb.checked = h.locked ? true : state.hookConfig[h.id] !== false;
    cb.disabled = Boolean(h.locked);
    cb.setAttribute('aria-label', `${h.name} enabled`);
    cb.addEventListener('change', () => {
      state.hookConfig = normalizeHookConfig({ ...state.hookConfig, [h.id]: cb.checked });
      persistLocalPref(STORAGE_HOOK_CFG_KEY, state.hookConfig);
      showTransientToast(`Safeguard ${h.name} ${cb.checked ? 'enabled' : 'disabled'}.`);
    });
    toggleLbl.appendChild(cb);
    if (h.locked) {
      toggleLbl.appendChild(createUiIconSvg('lock', 13));
      toggleLbl.appendChild(document.createTextNode('LOCKED'));
    } else {
      toggleLbl.appendChild(document.createTextNode(cb.checked ? 'ACTIVE' : 'OFF'));
    }
    head.appendChild(toggleLbl);
    card.appendChild(head);

    card.appendChild(makeEl('p', 'muted', sanitizeVisibleDisplayText(h.ruleSummary)));
    hookGrid.appendChild(card);
  }

  if (ledgerList) {
    clearChildren(ledgerList);
    if (!ledger.length) {
      ledgerList.appendChild(makeEl('div', 'muted', 'No safeguard events recorded yet.'));
    } else {
      for (const entry of ledger.slice(-60).reverse()) {
        const row = makeEl('div', 'hook-ledger-row');
        row.appendChild(makeEl('span', 'mono-val', `#${entry.seq} [${String(entry.status).toUpperCase()}] ${entry.hookId}: ${entry.summary}`));
        ledgerList.appendChild(row);
      }
    }
  }

  clearChildren(skillsGrid);
  for (const [role, sk] of Object.entries(ENRICHED_DOMAIN_SKILLS)) {
    const card = makeEl('article', 'skill-card');
    const head = makeEl('div', 'skill-card-head');
    head.appendChild(makeEl('h3', 'studio-h3', `${STAGE_TITLES[role] || role}`));
    head.appendChild(makeEl('span', 'pill pill-info', `v${sk.version}`));
    card.appendChild(head);
    card.appendChild(makeEl('p', 'muted', sanitizeVisibleDisplayText(sk.purpose)));
    skillsGrid.appendChild(card);
  }
}

// ---------- Workspace Tally, Metrics Bar & Unknown Stage Resolution ----------

export function computeWorkspaceCountsSummary(off, frm, aud) {
  const conflictUrls = new Set([
    ...(aud?.conflicts || []).map((c) => c.url),
    ...(off?.conflicts || []).map((c) => c.url),
  ]);
  const agreedAuditUrls = new Set(
    (aud?.ready || [])
      .filter((r) => r.state === 'PATH_CONTENT_VERSION_AGREE' && !conflictUrls.has(r.url))
      .map((r) => r.url)
  );
  const validDocs = (off?.ready || []).filter(
    (d) => agreedAuditUrls.has(d.url) && !conflictUrls.has(d.url)
  );
  const validDocUrls = new Set(validDocs.map((d) => d.url));
  const allEvaluatedUrls = new Set([
    ...(aud?.rows || []).map((r) => r.url),
    ...(off?.rows || []).map((r) => r.url),
    ...conflictUrls,
  ]);
  const quarantinedUrls = [];
  for (const u of allEvaluatedUrls) {
    if (!validDocUrls.has(u)) quarantinedUrls.push(u);
  }
  const quarantinedCount = quarantinedUrls.length;
  const forumCount = (frm?.ready || []).length;
  return {
    forumCount,
    validDocs,
    quarantinedCount,
    quarantinedUrls,
    pillText: `${forumCount} Forum Posts · ${validDocs.length} Official Guides (${quarantinedCount} Held for Version Check)`,
  };
}

export function resolveUnknownStageName(run) {
  return (
    STAGE_ORDER.find((s) => run?.stages?.[s]?.status === 'OUTCOME_UNKNOWN') ||
    (run?.llmLedger || []).find((x) => x.status === 'OUTCOME_UNKNOWN')?.stageName ||
    (STAGE_ORDER.includes(run?.currentStage) ? run.currentStage : 'ANALYST')
  );
}

export function renderMetricsBarDom(mb, run, doc = globalThis.document) {
  if (!mb || !doc) return;
  if (!run) {
    clearChildren(mb);
    mb.textContent = 'Run: none · Status: IDLE';
    return;
  }
  const scoutCount = run.scoutSummary?.admittedDocs?.length || 0;
  const items = [
    `Run: ${String(run.runId || '').slice(0, 8)}`,
    `Stage: ${run.currentStage}`,
    `AI Calls: ${run.budget?.modelCallsUsed ?? 0}/${run.budget?.maxModelCalls ?? 0}`,
    `Verify Passes: ${run.budget?.gateIterationsUsed ?? 0}/${run.budget?.maxGateIterations ?? 0}`,
    `Guides Found: ${scoutCount}`,
  ];
  clearChildren(mb);
  items.forEach((txt, idx) => {
    if (idx > 0) {
      const sep = doc.createElement('span');
      sep.className = 'metrics-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = ' · ';
      mb.appendChild(sep);
    }
    const sp = doc.createElement('span');
    sp.textContent = txt;
    mb.appendChild(sp);
  });
}

// ---------- State Sync ----------

async function refreshWorkspaceCounts() {
  if (typeof globalThis.indexedDB === 'undefined') return;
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
    const summary = computeWorkspaceCountsSummary(off, frm, aud);
    state.workspaceSummary = summary;
    state.officialDocsByDigest = new Map(summary.validDocs.map((d) => [d.digest, d]));
    if ($('workspace-counts-pill')) {
      $('workspace-counts-pill').textContent = summary.pillText;
    }
    updateUniverseGraphs();
  } finally {
    officialStore.close();
    forumStore.close();
    auditStore.close();
  }
}

function renderRunHistoryOptions(selectedRunId = null) {
  const sel = $('select-run-history');
  if (!sel) return;
  clearChildren(sel);

  const showcaseOpt = makeEl('option', '', `${BUILTIN_SHOWCASE_LABEL} (Built-in)`);
  showcaseOpt.value = BUILTIN_SHOWCASE_RUN_ID;
  if (selectedRunId === BUILTIN_SHOWCASE_RUN_ID || (!selectedRunId && state.activeRun?.isBuiltinShowcase)) {
    showcaseOpt.selected = true;
  }
  sel.appendChild(showcaseOpt);

  for (const r of state.runsList) {
    const st = formatHumanRunStatus(r.status);
    const n = r.caseLedger?.length || 0;
    const opt = makeEl('option', '', `${r.runId.slice(0, 8)} · ${st.label} (${n} question${n === 1 ? '' : 's'})`);
    opt.value = r.runId;
    if (r.runId === selectedRunId) opt.selected = true;
    sel.appendChild(opt);
  }
  sel.disabled = Boolean(state.runningRunId || state.activeRun?.status === 'RUNNING');
}

async function refreshRunHistorySelector(selectedRunId = null) {
  if (typeof globalThis.indexedDB !== 'undefined') {
    const runStore = await openHarnessRunStore(indexedDB);
    try {
      state.runsList = await runStore.listRuns();
    } finally {
      runStore.close();
    }
  }
  renderRunHistoryOptions(selectedRunId);
}

function updateNavigationBadges(run) {
  const casesCount = run?.caseLedger?.length || 0;
  const badgeEl = $('nav-badge-cases');
  if (badgeEl) {
    badgeEl.textContent = String(casesCount);
    badgeEl.hidden = casesCount === 0;
  }
  const openReportBtn = $('btn-open-report-cta');
  if (openReportBtn) {
    openReportBtn.disabled = casesCount === 0;
  }
}

async function applyRunToUi(run) {
  if (state.isPageUnloading) return;
  state.activeRun = run;
  state.runningRunId = run && !run.isBuiltinShowcase && run.status === 'RUNNING' ? run.runId : null;
  await refreshWorkspaceCounts();
  if (state.isPageUnloading) return;

  const isShowcase = Boolean(run?.isBuiltinShowcase);
  if (isShowcase) {
    setStatusPill($('run-status-pill'), 'Ready', 'neutral');
  } else {
    const statusInfo = formatHumanRunStatus(run?.status);
    setStatusPill($('run-status-pill'), statusInfo.label, statusInfo.tone);
  }
  updateTopbarProviderPill();
  updateNavigationBadges(run);
  renderHumanStepperDom($('human-stepper'), $('live-progress-sentence'), run);
  if (isShowcase && $('live-progress-sentence')) {
    $('live-progress-sentence').textContent =
      'Exploring Sample Study · 6 Verified Zebra Examples. Ask a question above or open Report & Replies.';
  }
  renderSingleAnswerCardDom($('single-answer-card'), run);

  const showTransport = Boolean(run && !isShowcase && (run.status === 'RUNNING' || run.status === 'PAUSED'));
  const transportRow = $('run-transport-row');
  if (transportRow) transportRow.hidden = !showTransport;

  if (!run) {
    renderMetricsBarDom($('metrics-bar'), null);
    if ($('unknown-recovery-banner')) $('unknown-recovery-banner').hidden = true;
    renderLegionTopologySvg(null);
    renderDag(null);
    renderStageTelemetry(null);
    renderEventStream(null);
    renderPatternsAndExports(null);
    renderCaseCards(null);
    renderSkillsAndHooksInspector(null);
    await refreshRunHistorySelector(null);
    updateLaunchButtonsDisabledState();
    updateUniverseGraphs();
    return;
  }

  const isRunning = !isShowcase && run.status === 'RUNNING';
  const isUnknown = !isShowcase && run.status === 'INTERRUPTED_NEEDS_DECISION';
  const isPaused = !isShowcase && run.status === 'PAUSED';
  updateLaunchButtonsDisabledState();

  const completedLlmCount = (run.llmLedger || []).filter((x) => x.status === 'COMPLETED').length;
  if (!isShowcase && run.status === 'COMPLETED_PENDING_HUMAN_REVIEW' && completedLlmCount > 0) {
    setWorkbenchFeedback(
      `Analysis complete (${run.caseLedger?.length || 0} question${(run.caseLedger?.length || 0) === 1 ? '' : 's'} checked). Open Report & Replies or explore the Knowledge Map.`,
      'ok'
    );
  }

  renderMetricsBarDom($('metrics-bar'), run);

  if ($('unknown-recovery-banner')) $('unknown-recovery-banner').hidden = !isUnknown;
  if ($('btn-pause-run')) $('btn-pause-run').disabled = !isRunning;
  if ($('btn-cancel-run')) $('btn-cancel-run').disabled = !isRunning;
  if ($('btn-resume-run')) $('btn-resume-run').disabled = !(isPaused && run.currentStage !== 'DONE');
  if ($('btn-retry-stage')) $('btn-retry-stage').disabled = isShowcase || isRunning || isUnknown;
  if ($('btn-append-followup')) $('btn-append-followup').disabled = isShowcase || isRunning || isUnknown;

  await refreshRunHistorySelector(run.runId);
  renderLegionTopologySvg(run);
  renderDag(run);
  renderStageTelemetry(run);
  renderEventStream(run);
  renderPatternsAndExports(run);
  renderCaseCards(run);
  renderSkillsAndHooksInspector(run);
  updateUniverseGraphs();
}

const orchestrator = createHarnessOrchestrator({
  hooks: {
    async onCheckpoint(updatedRun) {
      if (state.isPageUnloading) return;
      await applyRunToUi(updatedRun);
    },
    async captureOpenForumByUrl(targetUrl) {
      if (!globalThis.chrome?.runtime?.sendMessage) return null;
      try {
        const captured = await sendBackgroundMessage('CAPTURE_FORUM_TAB', { targetUrl });
        if (captured && typeof captured.html === 'string' && captured.html.trim()) {
          return {
            url: captured.url || targetUrl,
            title: captured.title || '',
            html: captured.html,
          };
        }
        return null;
      } catch {
        return null;
      }
    },
  },
});

async function sendBackgroundMessage(type, input = {}) {
  if (!globalThis.chrome?.runtime?.sendMessage) {
    throw new Error('Browser extension messaging is unavailable outside the extension.');
  }
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, input }, (res) => {
      const lastErr = chrome.runtime.lastError;
      if (lastErr) {
        reject(new Error(lastErr.message));
        return;
      }
      if (!res?.ok) {
        reject(new Error(res?.error || 'Extension tab action failed.'));
        return;
      }
      resolve(res.data);
    });
  });
}

async function captureTechDocsTabAction(tabId = undefined) {
  const feedbackEl = $('workbench-feedback');
  // Synchronously clear previous capture state markers before capturing (prevents consecutive E2E polling race)
  if (feedbackEl) {
    feedbackEl.removeAttribute('data-capture-state');
    feedbackEl.removeAttribute('data-capture-url');
  }

  const granted = await requestOriginsFromGesture(['https://techdocs.zebra.com/*']);
  if (!granted) throw new Error('Site access for techdocs.zebra.com was not granted.');
  const captured = await sendBackgroundMessage(
    'CAPTURE_TECHDOCS_TAB',
    Number.isInteger(tabId) ? { tabId } : {}
  );
  const auditStore = await openVersionAuditStore(indexedDB, { limit: WORKSPACE_LIMIT });
  const officialStore = await openOfficialDocumentStore(indexedDB, { limit: WORKSPACE_LIMIT });
  try {
    const outcome = await admitOrQuarantineOfficialHtml({
      html: captured.html,
      url: captured.url,
      doc: getInertParserDoc(),
      auditStore,
      officialStore,
    });
    if (outcome.admitted && outcome.receipt) {
      const existing = parseUrlLinesSync('input-official-urls');
      if (!existing.includes(outcome.receipt.url)) {
        $('input-official-urls').value = [...existing, outcome.receipt.url].join('\n');
      }
      await refreshWorkspaceCounts();
      setWorkbenchFeedback(
        `Captured official guide: ${sanitizeVisibleDisplayText(outcome.receipt.title || 'Zebra TechDocs')} (${outcome.receipt.edition}).`,
        'ok'
      );
    } else {
      await refreshWorkspaceCounts();
      setWorkbenchFeedback(
        'Held back for version check: this page has missing or conflicting version labels and is excluded from answers.',
        'warn'
      );
    }
    if (feedbackEl) {
      feedbackEl.setAttribute('data-capture-state', String(outcome.state || ''));
      feedbackEl.setAttribute('data-capture-url', String(outcome.url || captured.url || ''));
    }
    return outcome;
  } finally {
    auditStore.close();
    officialStore.close();
  }
}

async function loadPublicPackAction() {
  setWorkbenchMode('batch');
  $('input-goal').value = DEFAULT_PUBLIC_PACK_GOAL;
  $('input-forum-urls').value = VERIFIED_PUBLIC_FORUM_SNAPSHOTS.map((s) => s.url).join('\n');
  $('input-official-urls').value = VERIFIED_PUBLIC_TECHDOCS_URLS.join('\n');
  $('input-max-cases').value = String(VERIFIED_PUBLIC_FORUM_SNAPSHOTS.length);
  $('input-max-calls').value = '28';
  state.pendingPublicSnapshots = [...VERIFIED_PUBLIC_FORUM_SNAPSHOTS];

  const forumStore = await openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT });
  try {
    for (const snap of VERIFIED_PUBLIC_FORUM_SNAPSHOTS) {
      await forumStore.append(snap.html, snap.url, getInertParserDoc());
    }
  } finally {
    forumStore.close();
  }
  await refreshWorkspaceCounts();
  setWorkbenchFeedback(
    `Loaded ${VERIFIED_PUBLIC_FORUM_SNAPSHOTS.length} sample forum questions and ${VERIFIED_PUBLIC_TECHDOCS_URLS.length} official Zebra guide links. Click Start Audit to begin.`,
    'ok'
  );
}

async function loadZeroUrlScoutAction() {
  setWorkbenchMode('batch');
  const targetSet = new Set(ZERO_URL_AUTONOMOUS_SCOUT_FORUM_URLS);
  const selectedSnaps = VERIFIED_PUBLIC_FORUM_SNAPSHOTS.filter((s) => targetSet.has(s.url));
  $('input-goal').value = DEFAULT_PUBLIC_PACK_GOAL;
  $('input-forum-urls').value = selectedSnaps.map((s) => s.url).join('\n');
  $('input-official-urls').value = '';
  $('input-auto-scout').checked = true;
  $('input-max-cases').value = String(selectedSnaps.length);
  $('input-max-calls').value = '16';
  state.pendingPublicSnapshots = [...selectedSnaps];

  const forumStore = await openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT });
  try {
    for (const snap of selectedSnaps) {
      await forumStore.append(snap.html, snap.url, getInertParserDoc());
    }
  } finally {
    forumStore.close();
  }
  await refreshWorkspaceCounts();
  setWorkbenchFeedback(
    `Auto-discover sample ready: ${selectedSnaps.length} forum questions loaded with automatic official guide discovery enabled.`,
    'ok'
  );
}

async function handleActiveTabCtaClick() {
  if (state.activeRun?.status === 'RUNNING') return;
  const info = state.detectedTab;
  if (!info) return;

  try {
    if (info.kind === 'PERMISSION_NEEDED') {
      const granted = await requestOriginsFromGesture([
        'https://developer.zebra.com/*',
        'https://techdocs.zebra.com/*',
      ]);
      if (!granted) {
        setWorkbenchFeedback('Site access for Zebra pages was not granted.', 'warn');
        return;
      }
      await refreshActiveTabContext({ fromUserGesture: true });
      return;
    }

    if (info.kind === 'FORUM_LISTING') {
      const granted = await requestOriginsFromGesture(['https://developer.zebra.com/*']);
      if (!granted) throw new Error('Site access for developer.zebra.com was not granted.');
      const res = await sendBackgroundMessage(
        'DISCOVER_OPEN_FORUM_LINKS',
        Number.isInteger(info.tabId) ? { tabId: info.tabId } : {}
      );
      const discovered = res.discoveredForumUrls || [];
      setWorkbenchMode('batch');
      navigateToView('console');
      if (!discovered.length) {
        setWorkbenchFeedback('No Zebra forum question links were found on the open page.', 'warn');
        return;
      }
      const existing = parseUrlLinesSync('input-forum-urls');
      const merged = [...new Set([...existing, ...discovered])];
      $('input-forum-urls').value = merged.join('\n');
      setWorkbenchFeedback(`Found ${discovered.length} forum question link(s) from your open tab (${merged.length} queued).`, 'ok');
      return;
    }

    if (info.kind === 'TECHDOCS_PAGE') {
      setWorkbenchMode('batch');
      navigateToView('console');
      await captureTechDocsTabAction(info.tabId);
      return;
    }

    if (info.kind === 'FORUM_TOPIC') {
      const granted = await requestOriginsFromGesture(['https://developer.zebra.com/*']);
      if (!granted) throw new Error('Site access for developer.zebra.com was not granted.');
      const captured = await sendBackgroundMessage(
        'CAPTURE_FORUM_TAB',
        Number.isInteger(info.tabId) ? { tabId: info.tabId } : {}
      );
      const forumStore = await openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT });
      let receipt;
      try {
        receipt = await forumStore.append(captured.html, captured.url, getInertParserDoc());
      } finally {
        forumStore.close();
      }
      setWorkbenchMode('batch');
      $('input-forum-urls').value = receipt.sourceUrl;
      $('input-official-urls').value = '';
      $('input-auto-scout').checked = true;
      $('input-max-cases').value = '1';
      await refreshWorkspaceCounts();
      navigateToView('console');

      const launchCapturedForumRun = async () => {
        const ready = verifyReadyToLaunchOrPrompt(launchCapturedForumRun, {
          capturedContextLabel: 'Captured forum question',
        });
        if (!ready) return;

        const runGranted = await requestOriginsFromGesture([
          'https://techdocs.zebra.com/*',
          ready.cfg.originPattern,
        ]);
        if (!runGranted) {
          setWorkbenchFeedback('Required site access was declined.', 'warn');
          return;
        }

        await saveProviderConfig(ready.cfg, ready.apiKey);
        state.providerConfig = ready.cfg;
        state.apiKey = ready.apiKey;
        updateTopbarProviderPill();

        if ($('btn-launch-run')) $('btn-launch-run').disabled = true;
        if ($('btn-active-tab-cta')) $('btn-active-tab-cta').disabled = true;
        if ($('btn-run-quick-triage')) $('btn-run-quick-triage').disabled = true;
        setWorkbenchFeedback('Analyzing your open forum post against official Zebra guides…', 'ok');

        try {
          const finished = await orchestrator.startRun({
            goal: $('input-goal')?.value.trim() || DEFAULT_PUBLIC_PACK_GOAL,
            productScope: getSelectedProductsSync(),
            providerConfig: ready.cfg,
            apiKey: ready.apiKey,
            explicitConsent: true,
            forumUrls: [receipt.sourceUrl],
            officialUrls: [],
            snapshotInputs: { forumSnapshots: [] },
            budget: {
              maxCases: 1,
              maxGateIterations: Number($('input-max-iter')?.value) || 1,
              maxModelCalls: Math.max(8, Number($('input-max-calls')?.value) || 18),
            },
            allowRepeatRuns: true,
            autoScoutTechDocs: true,
            hookConfig: state.hookConfig,
          });
          await applyRunToUi(finished);
        } finally {
          updateLaunchButtonsDisabledState();
        }
      };

      await launchCapturedForumRun();
    }
  } catch (err) {
    setWorkbenchFeedback(`Could not read open tab: ${err.message}`, 'danger');
  }
}

async function handleRunQuickTriageClick() {
  if (state.activeRun?.status === 'RUNNING') return;
  clearFieldInvalid('quick-triage-question', 'err-quick-triage');

  const rawTitle = String($('quick-triage-title')?.value || '').trim();
  const titleHidden = Boolean($('quick-triage-title-group')?.hidden);
  const safeTitle = titleHidden
    ? (rawTitle && rawTitle === state.lastLoadedSampleTitle ? rawTitle : '')
    : rawTitle;

  let normalized;
  try {
    normalized = normalizeAdHocQuestions([
      {
        product: $('quick-triage-product')?.value || ALLOWED_PRODUCTS[0],
        version: $('quick-triage-version')?.value || '',
        title: safeTitle,
        question: $('quick-triage-question')?.value || '',
      },
    ]);
  } catch (err) {
    setFieldInvalid('quick-triage-question', 'err-quick-triage', err.message);
    $('quick-triage-question')?.focus?.();
    return;
  }

  const launchQuickTriage = async () => {
    const ready = verifyReadyToLaunchOrPrompt(launchQuickTriage, {
      capturedContextLabel: 'Your question is ready',
    });
    if (!ready) return;

    const granted = await requestOriginsFromGesture([
      'https://techdocs.zebra.com/*',
      ready.cfg.originPattern,
    ]);
    if (!granted) {
      setWorkbenchFeedback('Required site access was declined.', 'warn');
      return;
    }

    await saveProviderConfig(ready.cfg, ready.apiKey);
    state.providerConfig = ready.cfg;
    state.apiKey = ready.apiKey;
    updateTopbarProviderPill();
    navigateToView('console');

    if ($('btn-launch-run')) $('btn-launch-run').disabled = true;
    if ($('btn-active-tab-cta')) $('btn-active-tab-cta').disabled = true;
    if ($('btn-run-quick-triage')) $('btn-run-quick-triage').disabled = true;
    setWorkbenchFeedback('Searching official Zebra TechDocs and drafting a verified answer…', 'ok');

    try {
      const finished = await orchestrator.startRun({
        goal: $('input-goal')?.value.trim() || DEFAULT_PUBLIC_PACK_GOAL,
        productScope: [normalized[0].product],
        providerConfig: ready.cfg,
        apiKey: ready.apiKey,
        explicitConsent: true,
        forumUrls: [],
        officialUrls: [],
        adHocQuestions: normalized,
        snapshotInputs: { forumSnapshots: [] },
        budget: {
          maxCases: 1,
          maxGateIterations: Math.max(1, Number($('input-max-iter')?.value) || 1),
          maxModelCalls: Math.max(8, Number($('input-max-calls')?.value) || 18),
        },
        allowRepeatRuns: true,
        autoScoutTechDocs: true,
        hookConfig: state.hookConfig,
      });
      await applyRunToUi(finished);
    } catch (err) {
      setWorkbenchFeedback(`Could not finish answer check: ${err.message}`, 'danger');
    } finally {
      updateLaunchButtonsDisabledState();
    }
  };

  await launchQuickTriage();
}

export function getStudioStateForTest() {
  return state;
}

export function resetStudioStateForTest() {
  uiLifecycleController?.abort?.();
  uiLifecycleController = new AbortController();
  miniUniverseCtrl?.destroy();
  fullUniverseCtrl?.destroy();
  miniUniverseCtrl = null;
  fullUniverseCtrl = null;
  pendingInlineLaunchFn = null;
  if (toastClearTimer) {
    clearTimeout(toastClearTimer);
    toastClearTimer = null;
  }
  pendingObjectUrls.clear();
  state.activeView = 'console';
  state.activeMode = 'single';
  state.theme = 'klein';
  state.scheme = 'light';
  state.activeRun = null;
  state.runsList = [];
  state.providerConfig = null;
  state.apiKey = '';
  state.providerProbedOk = false;
  state.selectedStage = null;
  state.caseFilter = 'ALL';
  state.casePage = 0;
  state.pendingPublicSnapshots = [];
  state.officialDocsByDigest = new Map();
  state.workspaceSummary = {
    forumCount: 0,
    validDocs: [],
    quarantinedCount: 0,
    quarantinedUrls: [],
    pillText: '0 Forum Posts · 0 Official Guides (0 Held for Version Check)',
  };
  state.hookConfig = normalizeHookConfig({});
  state.detectedTab = null;
  state.universeLens = 'all';
  state.selectedUniverseNode = null;
  state.universeGraph = null;
  state.runningRunId = null;
  state.lastLoadedSampleTitle = '';
  state.lastLintResult = null;
  state.suppressJumpChange = false;
  state.dirtyBeforeHydration = { nav: false, appearance: false, consent: false, provider: false };
  state.isPageUnloading = false;
  state.hydrated = false;
}

export async function initConsole({
  loadPrefFn = loadLocalPref,
  loadProviderFn = loadProviderConfig,
  openRunStoreFn = null,
  onPhase1Ready = null,
} = {}) {
  // ===== PHASE 1: SYNCHRONOUS DOM SETUP & LISTENER BINDING (ZERO AWAIT) =====
  state.dirtyBeforeHydration = { nav: false, appearance: false, consent: false, provider: false };
  state.isPageUnloading = false;
  state.hydrated = false;

  decorateStudioIconsAndBrand();

  // Populate friendly product chips (canonical slug values, human labels)
  const chipContainer = $('product-chips');
  if (chipContainer) {
    clearChildren(chipContainer);
    for (const prod of ALLOWED_PRODUCTS) {
      const lbl = makeEl('label', 'product-chip');
      const cb = makeEl('input', '');
      cb.type = 'checkbox';
      cb.value = prod;
      cb.checked = true;
      lbl.appendChild(cb);
      lbl.appendChild(document.createTextNode(HUMAN_PRODUCT_LABELS[prod] || prod));
      chipContainer.appendChild(lbl);
    }
  }

  populateQuickTriageFormControls();
  populateInstantLintSamples();
  renderRunHistoryOptions(null);

  const retrySel = $('select-retry-stage');
  if (retrySel) {
    clearChildren(retrySel);
    for (const st of STAGE_ORDER) {
      const opt = makeEl('option', '', `Retry from ${STAGE_TITLES[st] || st}`);
      opt.value = st;
      retrySel.appendChild(opt);
    }
  }

  // Instantiate dual 3D Knowledge Map canvas controllers (strictly single-active via syncActiveUniverseCanvases)
  miniUniverseCtrl?.destroy();
  fullUniverseCtrl?.destroy();
  const miniCanvas = $('console-universe-canvas');
  const fullCanvas = $('universe-full-canvas');
  miniUniverseCtrl = miniCanvas
    ? createUniverseController(miniCanvas, {
        compact: true,
        onSelectNode: (node) => renderUniverseNodeInspector(node),
      })
    : null;
  fullUniverseCtrl = fullCanvas
    ? createUniverseController(fullCanvas, {
        compact: false,
        onSelectNode: (node) => renderUniverseNodeInspector(node),
      })
    : null;

  pushThemeToUniverseCanvases();
  renderHumanStepperDom($('human-stepper'), $('live-progress-sentence'), null);
  updateUniverseGraphs();
  setWorkbenchMode('single');

  // Initial URL hash/query view applied synchronously (including legacy route redirects)
  const hashView = String(globalThis.window?.location?.hash || '').replace(/^#/, '');
  const queryView = new URLSearchParams(globalThis.window?.location?.search || '').get('view');
  const routedStart = resolveLegacyViewRoute(queryView || hashView || 'console');
  if (routedStart.openAdvancedDiagnostics && $('details-advanced-diagnostics')) {
    $('details-advanced-diagnostics').open = true;
  }
  navigateToView(routedStart.view, { useTransition: false, updateHash: false });
  updateTopbarProviderPill();

  // Primary 4-View Navigation & Topbar Actions
  for (const btn of document.querySelectorAll('[data-nav-view]')) {
    btn.addEventListener('click', () => {
      state.dirtyBeforeHydration.nav = true;
      navigateToView(btn.dataset.navView);
    });
  }

  $('provider-pill')?.addEventListener('click', () => {
    state.dirtyBeforeHydration.nav = true;
    navigateToView('settings');
    $('input-api-key')?.focus?.();
  });

  $('btn-open-full-tab')?.addEventListener('click', () => {
    const url = globalThis.chrome?.runtime?.getURL
      ? chrome.runtime.getURL('harness.html')
      : 'harness.html';
    if (globalThis.chrome?.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank', 'noopener');
    }
  });

  // Segmented Workbench Mode Switch
  $('mode-btn-single')?.addEventListener('click', () => setWorkbenchMode('single'));
  $('mode-btn-batch')?.addEventListener('click', () => setWorkbenchMode('batch'));

  // Inline consent confirm button
  $('btn-inline-confirm-consent')?.addEventListener('click', async () => {
    const cb = $('input-public-consent');
    if (cb) {
      cb.checked = true;
      state.dirtyBeforeHydration.consent = true;
      await persistLocalPref(STORAGE_PUBLIC_CONSENT_KEY, true);
      updateLaunchButtonsDisabledState();
    }
    const fn = pendingInlineLaunchFn;
    hideInlineConsentPrompt();
    if (typeof fn === 'function') {
      await fn();
    }
  });

  // Mini Universe & Full Observatory Controls
  $('btn-open-universe-view')?.addEventListener('click', () => {
    state.dirtyBeforeHydration.nav = true;
    navigateToView('universe');
  });
  $('btn-open-report-cta')?.addEventListener('click', () => {
    state.dirtyBeforeHydration.nav = true;
    navigateToView('reports');
  });

  for (const btn of document.querySelectorAll('[data-universe-lens]')) {
    btn.addEventListener('click', () => {
      const lens = btn.dataset.universeLens || 'all';
      state.universeLens = lens;
      for (const other of document.querySelectorAll('[data-universe-lens]')) {
        other.setAttribute('aria-pressed', String(other === btn));
      }
      miniUniverseCtrl?.setLens(lens);
      fullUniverseCtrl?.setLens(lens);
    });
  }

  $('btn-uni-play')?.addEventListener('click', () => {
    const playing = fullUniverseCtrl?.toggleMotion();
    if ($('btn-uni-play')) $('btn-uni-play').textContent = playing ? 'Pause' : 'Play';
  });
  $('btn-uni-in')?.addEventListener('click', () => fullUniverseCtrl?.zoomIn());
  $('btn-uni-out')?.addEventListener('click', () => fullUniverseCtrl?.zoomOut());
  $('btn-uni-fit')?.addEventListener('click', () => fullUniverseCtrl?.fitView());
  $('btn-uni-reset')?.addEventListener('click', () => fullUniverseCtrl?.resetTilt());

  $('btn-uni-copy-reply')?.addEventListener('click', async () => {
    const node = state.selectedUniverseNode;
    if (!node?.hasVerifiedCitations || typeof node?.copyableCitedReply !== 'string') return;
    try {
      await navigator.clipboard.writeText(node.copyableCitedReply);
      showTransientToast('Copied cited reply to clipboard.');
    } catch {
      showTransientToast('Clipboard copy was blocked by the browser.');
    }
  });

  $('btn-uni-jump-report')?.addEventListener('click', () => {
    if (state.selectedUniverseNode?.caseId) {
      jumpToReportCase(state.selectedUniverseNode.caseId);
    }
  });

  $('btn-uni-open-reports')?.addEventListener('click', () => {
    state.dirtyBeforeHydration.nav = true;
    navigateToView('reports');
  });

  $('select-uni-jump')?.addEventListener('change', () => {
    const val = $('select-uni-jump')?.value || '';
    if (val) selectUniverseNodeFromJump(val);
  });

  // Zero-Key Quick Guide Check (progressive disclosure)
  $('btn-instant-lint')?.addEventListener('click', () => {
    const card = $('instant-lint-card');
    if (!card) return;
    card.hidden = !card.hidden;
    if (!card.hidden) {
      card.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  });
  $('btn-close-instant-lint')?.addEventListener('click', () => {
    const card = $('instant-lint-card');
    if (card) card.hidden = true;
  });
  $('btn-lint-open-tab')?.addEventListener('click', () => {
    runInstantLintOnOpenTab().catch(() => {});
  });
  $('btn-copy-lint-checklist')?.addEventListener('click', async () => {
    const btn = $('btn-copy-lint-checklist');
    if (!state.lastLintResult || !btn || btn.disabled) return;
    try {
      const md = formatLintReportMarkdown(state.lastLintResult);
      if (!globalThis.navigator?.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await globalThis.navigator.clipboard.writeText(md);
      btn.textContent = 'Copied Checklist!';
      showTransientToast('Copied writer checklist to clipboard.');
      setTimeout(() => {
        if (btn) btn.textContent = 'Copy Writer Checklist';
      }, 1800);
    } catch {
      btn.textContent = 'Copy Blocked';
    }
  });

  $('btn-copy-single-reply')?.addEventListener('click', async () => {
    const btn = $('btn-copy-single-reply');
    const payload = btn?.dataset?.copyPayload || '';
    if (!payload || btn?.disabled) return;
    try {
      const clip = btn._clipboardOverride || globalThis.navigator?.clipboard;
      if (!clip?.writeText) throw new Error('Clipboard unavailable');
      await clip.writeText(payload);
      btn.textContent = 'Copied Reply!';
      showTransientToast('Copied verified reply to clipboard.');
      setTimeout(() => {
        if (btn) btn.textContent = 'Copy Reply';
      }, 1600);
    } catch {
      btn.textContent = 'Copy Blocked';
    }
  });

  // Appearance Controls (Settings Card 2)
  for (const btn of document.querySelectorAll('[data-scheme-choice]')) {
    btn.addEventListener('click', () => {
      state.dirtyBeforeHydration.appearance = true;
      applyAppearance({ scheme: btn.dataset.schemeChoice });
    });
  }
  for (const btn of document.querySelectorAll('[data-theme-choice]')) {
    btn.addEventListener('click', () => {
      state.dirtyBeforeHydration.appearance = true;
      applyAppearance({ theme: btn.dataset.themeChoice });
    });
  }

  // Active-Tab Bar & Quick Question Triage
  $('btn-detect-open-tab')?.addEventListener('click', () => {
    refreshActiveTabContext({ fromUserGesture: true });
  });
  $('btn-active-tab-cta')?.addEventListener('click', handleActiveTabCtaClick);

  $('quick-triage-question')?.addEventListener('input', () => {
    clearFieldInvalid('quick-triage-question', 'err-quick-triage');
    if ($('quick-triage-title')) $('quick-triage-title').value = '';
    state.lastLoadedSampleTitle = '';
  });
  $('btn-clear-quick-triage')?.addEventListener('click', () => {
    if ($('quick-triage-version')) $('quick-triage-version').value = '';
    if ($('quick-triage-title')) $('quick-triage-title').value = '';
    if ($('quick-triage-question')) $('quick-triage-question').value = '';
    state.lastLoadedSampleTitle = '';
    clearFieldInvalid('quick-triage-question', 'err-quick-triage');
    showTransientToast('Cleared question inputs.');
  });
  $('btn-run-quick-triage')?.addEventListener('click', handleRunQuickTriageClick);

  $('input-goal')?.addEventListener('input', () => clearFieldInvalid('input-goal', 'err-goal'));
  $('input-base-url')?.addEventListener('input', () => {
    state.dirtyBeforeHydration.provider = true;
    clearFieldInvalid('input-base-url', 'err-base-url');
    updateTopbarProviderPill();
  });
  $('input-model-id')?.addEventListener('input', () => {
    state.dirtyBeforeHydration.provider = true;
    clearFieldInvalid('input-model-id', 'err-model-id');
  });
  $('input-api-key')?.addEventListener('input', () => {
    state.dirtyBeforeHydration.provider = true;
    updateTopbarProviderPill();
  });

  $('select-provider-preset')?.addEventListener('change', () => {
    state.dirtyBeforeHydration.provider = true;
    state.providerProbedOk = false;
    const preset = PROVIDER_PRESETS[$('select-provider-preset').value];
    if (preset) {
      $('input-base-url').value = preset.baseUrl;
      $('input-model-id').value = preset.defaultModel;
      clearFieldInvalid('input-base-url', 'err-base-url');
      clearFieldInvalid('input-model-id', 'err-model-id');
      if (preset.requiresTlsTrustNote) {
        setProviderAlert(
          'Note: Local HTTPS gateway requires a trusted root certificate. Prefer the campus lab endpoint unless installed.',
          'warn'
        );
      } else if (preset.isExternalCloud) {
        setProviderAlert(
          'Paste your API key above (stored in browser memory only) and click Test Connection.',
          'muted'
        );
      } else {
        setProviderAlert('Provider updated. Click Save Connection or Test Connection.', 'muted');
      }
    }
    updateTopbarProviderPill();
  });

  $('input-public-consent')?.addEventListener('change', () => {
    state.dirtyBeforeHydration.consent = true;
    persistLocalPref(STORAGE_PUBLIC_CONSENT_KEY, Boolean($('input-public-consent').checked));
    if ($('input-public-consent').checked) hideInlineConsentPrompt();
    updateLaunchButtonsDisabledState();
  });

  $('btn-save-provider')?.addEventListener('click', async () => {
    try {
      const cfg = readProviderFormSync();
      const key = $('input-api-key').value;
      const saved = await saveProviderConfig(cfg, key);
      state.providerConfig = saved.config;
      state.apiKey = key.trim();
      updateTopbarProviderPill();
      setProviderAlert(
        saved.config.isExternalCloud
          ? `Saved connection (${saved.config.model}). Only public, scrubbed Zebra forum and TechDocs text is sent.`
          : `Saved connection (${saved.config.model}).`,
        saved.config.isExternalCloud ? 'ok' : 'ok'
      );
    } catch (err) {
      setProviderAlert(err.message, 'danger');
    }
  });

  $('btn-probe-provider')?.addEventListener('click', async () => {
    try {
      const cfg = readProviderFormSync();
      const granted = await requestOriginsFromGesture([cfg.originPattern]);
      if (!granted) {
        setProviderAlert('Site permission was declined for this AI provider.', 'warn');
        return;
      }
      const key = $('input-api-key').value.trim();
      setProviderAlert('Testing AI connection…', 'muted');
      const res = await probeProviderConnection({ config: cfg, apiKey: key, consent: true });
      if (res.state === 'EXPECTED_MODEL_LISTED') {
        state.providerProbedOk = true;
        updateTopbarProviderPill();
        setProviderAlert(`Connected: ${cfg.model} responded in ${res.elapsedMs} ms.`, 'ok');
      } else if (res.state === 'EXPECTED_MODEL_NOT_LISTED') {
        state.providerProbedOk = false;
        setStatusPill($('provider-pill'), 'Set up AI Key', 'warn');
        setProviderAlert(`Connected (${res.elapsedMs} ms), but model ${cfg.model} was not found on this provider.`, 'warn');
      } else {
        state.providerProbedOk = false;
        setStatusPill($('provider-pill'), 'Set up AI Key', 'danger');
        setProviderAlert(
          `${res.errorMessage || 'Could not reach AI provider (HTTP ' + res.httpStatus + ')'}${res.diagnosticNote ? ' — ' + res.diagnosticNote : ''}`,
          'danger'
        );
      }
    } catch (err) {
      setProviderAlert(err.message, 'danger');
    }
  });

  $('btn-load-showcase')?.addEventListener('click', async () => {
    try {
      await loadBuiltinShowcaseAction();
    } catch (err) {
      setWorkbenchFeedback(`Sample study error: ${err.message}`, 'danger');
    }
  });

  $('btn-load-public-pack')?.addEventListener('click', async () => {
    try {
      await loadPublicPackAction();
    } catch (err) {
      setWorkbenchFeedback(`Sample study error: ${err.message}`, 'danger');
    }
  });

  $('btn-load-zero-url-scout')?.addEventListener('click', async () => {
    try {
      await loadZeroUrlScoutAction();
    } catch (err) {
      setWorkbenchFeedback(`Auto-discover sample error: ${err.message}`, 'danger');
    }
  });

  $('btn-capture-forum-tab')?.addEventListener('click', async () => {
    try {
      const granted = await requestOriginsFromGesture(['https://developer.zebra.com/*']);
      if (!granted) throw new Error('Site access for developer.zebra.com was not granted.');
      const captured = await sendBackgroundMessage('CAPTURE_FORUM_TAB', {});
      const forumStore = await openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT });
      let receipt;
      try {
        receipt = await forumStore.append(captured.html, captured.url, getInertParserDoc());
      } finally {
        forumStore.close();
      }
      const existing = parseUrlLinesSync('input-forum-urls');
      if (!existing.includes(receipt.sourceUrl)) {
        $('input-forum-urls').value = [...existing, receipt.sourceUrl].join('\n');
      }
      await refreshWorkspaceCounts();
      setWorkbenchFeedback(`Added forum post: ${sanitizeVisibleDisplayText(receipt.title)}`, 'ok');
    } catch (err) {
      setWorkbenchFeedback(`Could not add open forum post: ${err.message}`, 'danger');
    }
  });

  $('btn-discover-forum-links')?.addEventListener('click', async () => {
    try {
      const granted = await requestOriginsFromGesture(['https://developer.zebra.com/*']);
      if (!granted) throw new Error('Site access for developer.zebra.com was not granted.');
      const res = await sendBackgroundMessage('DISCOVER_OPEN_FORUM_LINKS', {});
      const discovered = res.discoveredForumUrls || [];
      if (!discovered.length) {
        setWorkbenchFeedback('No Zebra forum question links were found on the open page.', 'warn');
        return;
      }
      const existing = parseUrlLinesSync('input-forum-urls');
      const merged = [...new Set([...existing, ...discovered])];
      $('input-forum-urls').value = merged.join('\n');
      setWorkbenchFeedback(`Found ${discovered.length} forum question link(s) from your open tab (${merged.length} queued).`, 'ok');
    } catch (err) {
      setWorkbenchFeedback(`Could not read open forum page: ${err.message}`, 'danger');
    }
  });

  $('btn-capture-techdocs-tab')?.addEventListener('click', async () => {
    try {
      await captureTechDocsTabAction();
    } catch (err) {
      setWorkbenchFeedback(`Could not check open guide: ${err.message}`, 'danger');
    }
  });

  $('btn-launch-run')?.addEventListener('click', async () => {
    if (state.activeRun?.status === 'RUNNING') return;
    try {
      const goalVal = $('input-goal').value.trim();
      clearFieldInvalid('input-goal', 'err-goal');
      if (!goalVal) {
        setFieldInvalid('input-goal', 'err-goal', 'Analysis goal must not be empty.');
        throw new Error('Analysis goal must not be empty.');
      }
      const cfg = readProviderFormSync();
      const key = $('input-api-key').value.trim();
      if (cfg.isExternalCloud && !key) {
        navigateToView('settings');
        $('input-api-key')?.focus?.();
        setProviderAlert('Paste your API key above (stored in browser memory only) before starting.', 'warn');
        return;
      }
      const forumUrls = parseUrlLinesSync('input-forum-urls');
      const officialUrls = parseUrlLinesSync('input-official-urls');
      const autoScout = $('input-auto-scout').checked;
      const neededOrigins = [cfg.originPattern];
      if (officialUrls.length || autoScout) {
        neededOrigins.push('https://techdocs.zebra.com/*');
      }
      const forumSet = new Set(forumUrls.map((u) => u.replace(/\/$/, '')));
      const matchingSnapshots = state.pendingPublicSnapshots.filter((s) => forumSet.has(s.url.replace(/\/$/, '')));
      const snapUrls = new Set(matchingSnapshots.map((s) => s.url.replace(/\/$/, '')));
      if (forumUrls.some((u) => !snapUrls.has(u.replace(/\/$/, '')))) {
        neededOrigins.push('https://developer.zebra.com/*');
      }

      const granted = await requestOriginsFromGesture(neededOrigins);
      if (!granted) {
        setWorkbenchFeedback('Required site permissions were declined.', 'warn');
        return;
      }

      await saveProviderConfig(cfg, key);
      state.providerConfig = cfg;
      state.apiKey = key;
      updateTopbarProviderPill();

      if ($('btn-launch-run')) $('btn-launch-run').disabled = true;
      if ($('btn-active-tab-cta')) $('btn-active-tab-cta').disabled = true;
      if ($('btn-run-quick-triage')) $('btn-run-quick-triage').disabled = true;
      setWorkbenchFeedback('Starting analysis against official Zebra guides…', 'ok');

      const finished = await orchestrator.startRun({
        goal: goalVal,
        productScope: getSelectedProductsSync(),
        providerConfig: cfg,
        apiKey: key,
        explicitConsent: $('input-public-consent').checked,
        forumUrls,
        officialUrls,
        snapshotInputs: { forumSnapshots: matchingSnapshots },
        budget: {
          maxCases: Number($('input-max-cases').value) || 10,
          maxGateIterations: Number($('input-max-iter').value),
          maxModelCalls: Number($('input-max-calls').value) || 24,
        },
        allowRepeatRuns: $('input-allow-repeat').checked,
        autoScoutTechDocs: autoScout,
        hookConfig: state.hookConfig,
      });
      await applyRunToUi(finished);
    } catch (err) {
      setWorkbenchFeedback(`Could not start audit: ${err.message}`, 'danger');
    } finally {
      updateLaunchButtonsDisabledState();
    }
  });

  $('btn-pause-run')?.addEventListener('click', () => {
    orchestrator.requestPause();
    setWorkbenchFeedback('Pausing safely after the current step finishes.', 'warn');
  });

  $('btn-cancel-run')?.addEventListener('click', () => {
    orchestrator.cancelActiveRun();
    setWorkbenchFeedback('Stopping the active analysis cleanly.', 'danger');
  });

  $('btn-resume-run')?.addEventListener('click', async () => {
    if (!state.activeRun) return;
    try {
      if (!$('input-public-consent').checked) {
        setWorkbenchFeedback('Confirm public Zebra sources consent before resuming.', 'warn');
        return;
      }
      const cfg = readProviderFormSync();
      const key = $('input-api-key').value.trim();
      if (cfg.isExternalCloud && !key) {
        navigateToView('settings');
        $('input-api-key')?.focus?.();
        setProviderAlert('Paste your API key above before resuming.', 'warn');
        return;
      }
      const granted = await requestOriginsFromGesture([cfg.originPattern, 'https://techdocs.zebra.com/*']);
      if (!granted) return;
      setWorkbenchFeedback('Resuming your saved analysis…', 'ok');
      const resumed = await orchestrator.resumeRun({
        runId: state.activeRun.runId,
        providerConfig: cfg,
        apiKey: key,
        explicitConsent: true,
      });
      await applyRunToUi(resumed);
    } catch (err) {
      setWorkbenchFeedback(`Could not resume analysis: ${err.message}`, 'danger');
    }
  });

  $('btn-retry-stage')?.addEventListener('click', async () => {
    if (!state.activeRun || state.activeRun.isBuiltinShowcase) return;
    try {
      if (!$('input-public-consent').checked) {
        setWorkbenchFeedback('Confirm public Zebra sources consent before retrying.', 'warn');
        return;
      }
      const cfg = readProviderFormSync();
      const stageName = $('select-retry-stage').value;
      const granted = await requestOriginsFromGesture([cfg.originPattern, 'https://techdocs.zebra.com/*']);
      if (!granted) return;
      const key = $('input-api-key').value.trim();
      const retried = await orchestrator.retryStage({
        runId: state.activeRun.runId,
        stageName,
        providerConfig: cfg,
        apiKey: key,
        explicitConsent: true,
      });
      await applyRunToUi(retried);
    } catch (err) {
      setWorkbenchFeedback(`Could not retry step: ${err.message}`, 'danger');
    }
  });

  $('btn-append-followup')?.addEventListener('click', async () => {
    if (!state.activeRun || state.activeRun.isBuiltinShowcase) return;
    try {
      if (!$('input-public-consent').checked) {
        setWorkbenchFeedback('Confirm public Zebra sources consent before adding posts.', 'warn');
        return;
      }
      const cfg = readProviderFormSync();
      const forumUrls = parseUrlLinesSync('input-forum-urls');
      const officialUrls = parseUrlLinesSync('input-official-urls');
      const granted = await requestOriginsFromGesture([
        cfg.originPattern,
        'https://techdocs.zebra.com/*',
        'https://developer.zebra.com/*',
      ]);
      if (!granted) return;
      const key = $('input-api-key').value.trim();
      const updated = await orchestrator.appendFollowupCases({
        runId: state.activeRun.runId,
        forumUrls,
        officialUrls,
        providerConfig: cfg,
        apiKey: key,
        explicitConsent: true,
      });
      await applyRunToUi(updated);
    } catch (err) {
      setWorkbenchFeedback(`Could not add posts: ${err.message}`, 'danger');
    }
  });

  $('btn-confirm-reset-unknown')?.addEventListener('click', async () => {
    const run = state.activeRun;
    if (!run) return;
    const stageName = resolveUnknownStageName(run);
    const runStore = await openHarnessRunStore(indexedDB);
    try {
      const reset = await runStore.confirmResetUnknownStage(run.runId, stageName);
      await applyRunToUi(reset);
      setWorkbenchFeedback('Reset the interrupted step cleanly. Click Resume when ready.', 'warn');
    } catch (err) {
      setWorkbenchFeedback(`Reset error: ${err.message}`, 'danger');
    } finally {
      runStore.close();
    }
  });

  $('select-run-history')?.addEventListener('change', async () => {
    if (state.runningRunId || state.activeRun?.status === 'RUNNING') return;
    const id = $('select-run-history').value;
    if (!id) return;
    if (id === BUILTIN_SHOWCASE_RUN_ID) {
      await loadBuiltinShowcaseAction();
      return;
    }
    const runStore = await openHarnessRunStore(indexedDB);
    try {
      const r = await runStore.getRun(id);
      if (r) await applyRunToUi(r);
    } finally {
      runStore.close();
    }
  });

  // Exports
  $('btn-export-html')?.addEventListener('click', () => {
    if (!state.activeRun) return;
    const html = buildHarnessEditorialHtmlReport(state.activeRun, {
      theme: state.theme,
      colorScheme: state.scheme,
    });
    triggerDownload(`zebra-techdocs-report-${state.activeRun.runId.slice(0, 8)}.html`, html, 'text/html;charset=utf-8');
  });

  $('btn-export-md')?.addEventListener('click', () => {
    if (!state.activeRun) return;
    triggerDownload(
      `zebra-techdocs-report-${state.activeRun.runId.slice(0, 8)}.md`,
      buildHarnessMarkdownReport(state.activeRun),
      'text/markdown;charset=utf-8'
    );
  });

  $('btn-export-csv')?.addEventListener('click', () => {
    if (!state.activeRun) return;
    triggerDownload(
      `zebra-techdocs-cases-${state.activeRun.runId.slice(0, 8)}.csv`,
      buildHarnessCsv(state.activeRun),
      'text/csv;charset=utf-8'
    );
  });

  $('btn-export-xlsx')?.addEventListener('click', () => {
    if (!state.activeRun) return;
    const { bytes } = buildHarnessXlsx(state.activeRun);
    triggerDownload(
      `zebra-techdocs-workbook-${state.activeRun.runId.slice(0, 8)}.xlsx`,
      bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  });

  $('btn-export-json')?.addEventListener('click', () => {
    if (!state.activeRun) return;
    triggerDownload(
      `zebra-harness-audit-${state.activeRun.runId.slice(0, 8)}.json`,
      JSON.stringify(state.activeRun, null, 2),
      'application/json;charset=utf-8'
    );
  });

  // Case Filters & Pagination
  for (const btn of document.querySelectorAll('#case-filter-bar [data-case-filter]')) {
    btn.addEventListener('click', () => {
      state.caseFilter = btn.dataset.caseFilter || 'ALL';
      state.casePage = 0;
      for (const b of document.querySelectorAll('#case-filter-bar [data-case-filter]')) {
        b.classList.toggle('btn-primary', b === btn);
      }
      renderCaseCards(state.activeRun);
    });
  }

  $('btn-prev-page')?.addEventListener('click', () => {
    if (state.casePage > 0) {
      state.casePage -= 1;
      renderCaseCards(state.activeRun);
    }
  });

  $('btn-next-page')?.addEventListener('click', () => {
    state.casePage += 1;
    renderCaseCards(state.activeRun);
  });

  $('btn-close-inspector')?.addEventListener('click', closeQuoteInspectorModal);

  // Settings Card 3: Local Storage & Backup
  $('btn-check-storage')?.addEventListener('click', async () => {
    try {
      const cap = await readBrowserCapacity(navigator.storage, chrome.storage?.local);
      const [officialStore, forumStore] = await Promise.all([
        openOfficialDocumentStore(indexedDB, { limit: WORKSPACE_LIMIT }),
        openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT }),
      ]);
      try {
        const [off, frm] = await Promise.all([officialStore.read(), forumStore.read()]);
        $('storage-status-box').textContent =
          `${browserCapacityText(cap)} · Official Guides: ${off.rows.length}/${WORKSPACE_LIMIT} · Forum Posts: ${frm.rows.length}/${WORKSPACE_LIMIT}`;
      } finally {
        officialStore.close();
        forumStore.close();
      }
    } catch (err) {
      $('storage-status-box').textContent = `Storage check error: ${err.message}`;
    }
  });

  $('btn-export-bundle')?.addEventListener('click', async () => {
    const [officialStore, forumStore, auditStore, runStoreInstance] = await Promise.all([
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
        runStore: runStoreInstance,
      });
      triggerDownload(
        `zebra-techdocs-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(bundle, null, 2),
        'application/json;charset=utf-8'
      );
      $('storage-status-box').textContent =
        `Exported verified backup (${bundle.counts.harnessRuns} analyses, ${bundle.counts.officialReceipts} official guides, ${bundle.counts.forumReceipts} forum posts).`;
    } finally {
      officialStore.close();
      forumStore.close();
      auditStore.close();
      runStoreInstance.close();
    }
  });

  $('btn-import-bundle')?.addEventListener('click', () => $('file-import-bundle')?.click());
  $('file-import-bundle')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const [officialStore, forumStore, auditStore, runStoreInstance] = await Promise.all([
        openOfficialDocumentStore(indexedDB, { limit: WORKSPACE_LIMIT }),
        openForumAuthorStore(indexedDB, { limit: WORKSPACE_LIMIT }),
        openVersionAuditStore(indexedDB, { limit: WORKSPACE_LIMIT }),
        openHarnessRunStore(indexedDB),
      ]);
      try {
        const res = await importWorkspaceBundle(parsed, {
          officialStore,
          forumStore,
          auditStore,
          runStore: runStoreInstance,
        });
        const runs = await runStoreInstance.listRuns();
        await applyRunToUi(runs[0] || null);
        $('storage-status-box').textContent =
          `Verified and imported backup (${res.imported.harnessRuns} analyses, ${res.imported.officialReceipts} guides, ${res.imported.forumReceipts} forum posts).`;
      } finally {
        officialStore.close();
        forumStore.close();
        auditStore.close();
        runStoreInstance.close();
      }
    } catch (err) {
      $('storage-status-box').textContent = `Import failed: ${err.message}`;
    } finally {
      e.target.value = '';
    }
  });

  // Global window/document listeners bound with AbortController + bfcache-safe pagehide/pageshow
  if (globalThis.window?.addEventListener) {
    window.addEventListener(
      'hashchange',
      () => {
        const routed = resolveLegacyViewRoute(window.location.hash);
        if (routed.openAdvancedDiagnostics && $('details-advanced-diagnostics')) {
          $('details-advanced-diagnostics').open = true;
        }
        if (routed.view !== state.activeView) {
          state.dirtyBeforeHydration.nav = true;
          navigateToView(routed.view, { useTransition: true, updateHash: false });
        }
      },
      { signal: uiLifecycleController.signal }
    );
    window.addEventListener(
      'focus',
      () => {
        if (!state.isPageUnloading) refreshActiveTabContext();
      },
      { signal: uiLifecycleController.signal }
    );
    window.addEventListener('pagehide', (ev) => handlePageHide(ev));
    window.addEventListener('pageshow', (ev) => handlePageShow(ev));
  }
  if (globalThis.document?.addEventListener) {
    document.addEventListener(
      'visibilitychange',
      () => {
        syncActiveUniverseCanvases();
        if (!document.hidden && !state.isPageUnloading) {
          refreshActiveTabContext();
        }
      },
      { signal: uiLifecycleController.signal }
    );
  }

  onPhase1Ready?.();

  // ===== PHASE 2: ASYNC HYDRATION (RESPECTS dirtyBeforeHydration FLAGS) =====
  const [savedApp, savedHooks, savedConsent, loadedProvider] = await Promise.all([
    loadPrefFn(STORAGE_APPEARANCE_KEY, { theme: 'klein', scheme: 'light' }),
    loadPrefFn(STORAGE_HOOK_CFG_KEY, {}),
    loadPrefFn(STORAGE_PUBLIC_CONSENT_KEY, false),
    loadProviderFn(),
  ]);

  if (!state.dirtyBeforeHydration.appearance) {
    applyAppearance({ ...savedApp, save: false });
  }

  state.hookConfig = normalizeHookConfig(savedHooks);

  if (!state.dirtyBeforeHydration.consent) {
    const cb = $('input-public-consent');
    if (cb) cb.checked = Boolean(savedConsent);
  }
  updateLaunchButtonsDisabledState();

  state.providerConfig = loadedProvider.config;
  state.apiKey = loadedProvider.apiKey;
  if (!state.dirtyBeforeHydration.provider) {
    if ($('select-provider-preset')) $('select-provider-preset').value = state.providerConfig.presetId;
    if ($('input-base-url')) $('input-base-url').value = state.providerConfig.baseUrl;
    if ($('input-model-id')) $('input-model-id').value = state.providerConfig.model;
    if ($('input-api-key')) $('input-api-key').value = state.apiKey;
  }
  updateTopbarProviderPill();

  const usedCustomStoreOpener = typeof openRunStoreFn === 'function';
  const storeOpener = usedCustomStoreOpener
    ? openRunStoreFn
    : typeof globalThis.indexedDB !== 'undefined'
    ? () => openHarnessRunStore(indexedDB)
    : null;
  if (storeOpener) {
    const runStore = await storeOpener();
    try {
      if (runStore) {
        await runStore.recoverInterruptedRuns();
        const runs = await runStore.listRuns();
        state.runsList = runs;
        if (runs.length) {
          await applyRunToUi(runs[0]);
        } else if (!usedCustomStoreOpener && typeof globalThis.indexedDB !== 'undefined') {
          await applyRunToUi(cloneBuiltinShowcaseRun());
        } else {
          await applyRunToUi(null);
        }
      }
    } finally {
      runStore?.close?.();
    }
  }

  state.hydrated = true;
  syncActiveUniverseCanvases();
  refreshActiveTabContext();
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    initConsole().catch((err) => {
      setWorkbenchFeedback(`Startup error: ${err.message}`, 'danger');
    });
  });
}
