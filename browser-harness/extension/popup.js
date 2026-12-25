// Zebra TechDocs Assistant v1.0.1
// Lightweight MV3 toolbar popup controller for Zebra TechDocs Assistant.
// Strict minimal import boundary: imports ONLY ./doc-linter.mjs (zero LLM/UI bundle overhead).
// Zero innerHTML, zero inline style attributes, gesture-safe pre-fetched windowId/activeTabId.

import { extractLintInputFromHtml, lintOfficialGuideText } from './doc-linter.mjs';

const STORAGE_APPEARANCE_KEY = 'zebra_studio_appearance_v1';
const STORAGE_LIVE_STATUS_KEY = 'zebra_studio_live_status_v1';
const MAX_POPUP_QUESTION_LEN = 500;
const PRODUCT_LABELS = Object.freeze({
  datawedge: 'DataWedge',
  stagenow: 'StageNow',
  'enterprise-browser': 'Enterprise Browser',
  'emdk-for-android': 'EMDK for Android',
  'emdk-for-xamarin': 'EMDK for .NET / Xamarin',
  ehs: 'Enterprise Home Screen',
});

let preFetchedWindowId = null;
let preFetchedTabId = null;
let preFetchedActiveMatch = null;
let tabsReadyPromise = Promise.resolve();
let inspectReadyPromise = Promise.resolve();
let storedAppearance = { theme: 'klein', scheme: 'system' };

function $(id) {
  return document.getElementById(id);
}

function clearEl(el) {
  while (el && el.firstChild) el.removeChild(el.firstChild);
}

function setPill(el, text, tone = 'neutral') {
  if (!el) return;
  const cls =
    tone === 'ok'
      ? 'pill pill-ok'
      : tone === 'warn'
        ? 'pill pill-warn'
        : tone === 'danger'
          ? 'pill pill-danger'
          : tone === 'info'
            ? 'pill pill-info'
            : 'pill';
  el.className = cls;
  el.textContent = text;
  el.hidden = false;
}

function normalizeTheme(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'terracotta' || v === 'orange' || v === 'magazine') return 'terracotta';
  if (v === 'celadon' || v === 'lime' || v === 'forest') return 'celadon';
  if (v === 'ochre' || v === 'yellow') return 'ochre';
  return 'klein';
}

function normalizeScheme(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'light' || v === 'dark') return v;
  return 'system';
}

function updateSchemeButtons(scheme) {
  for (const btn of document.querySelectorAll('[data-scheme-choice]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.schemeChoice === scheme));
  }
}

function applyScheme(scheme, { persist = false } = {}) {
  const norm = normalizeScheme(scheme);
  storedAppearance = { ...storedAppearance, scheme: norm };
  document.documentElement.dataset.scheme = norm;
  updateSchemeButtons(norm);
  if (persist) {
    try {
      chrome.storage?.local?.set?.({ [STORAGE_APPEARANCE_KEY]: storedAppearance });
    } catch {}
  }
}

function applyStoredAppearance() {
  document.documentElement.dataset.theme = storedAppearance.theme;
  document.documentElement.dataset.scheme = storedAppearance.scheme;
  updateSchemeButtons(storedAppearance.scheme);
  try {
    chrome.storage?.local?.get?.(STORAGE_APPEARANCE_KEY, (res) => {
      const app = res?.[STORAGE_APPEARANCE_KEY];
      if (!app || typeof app !== 'object') return;
      storedAppearance = {
        theme: normalizeTheme(app.theme),
        scheme: normalizeScheme(app.scheme),
      };
      document.documentElement.dataset.theme = storedAppearance.theme;
      document.documentElement.dataset.scheme = storedAppearance.scheme;
      updateSchemeButtons(storedAppearance.scheme);
    });
  } catch {}
}

function openExtensionPage(relPath) {
  const url = chrome.runtime?.getURL ? chrome.runtime.getURL(relPath) : relPath;
  if (chrome.tabs?.create) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

function sendBg(type, input = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, input }, (res) => {
      const err = chrome.runtime?.lastError;
      if (err) {
        reject(new Error(err.message));
        return;
      }
      if (!res?.ok) {
        reject(new Error(res?.error || 'Could not inspect active tab.'));
        return;
      }
      resolve(res.data);
    });
  });
}

function renderActiveStatus(inspectData) {
  const hero = $('popup-hero');
  const heroState = $('popup-hero-state');
  const pill = $('popup-tab-pill');
  const summary = $('popup-tab-summary');
  const bgNote = $('popup-bg-note');
  const active = inspectData?.activeTabMatch || null;
  const bg = inspectData?.backgroundZebraTab || null;
  preFetchedActiveMatch = active;

  let tone = 'neutral';
  if (active?.kind === 'TECHDOCS_PAGE') {
    tone = 'ok';
    const prod = active.product ? PRODUCT_LABELS[active.product] || active.product : '';
    const chip = prod
      ? `TechDocs · ${prod}${active.edition ? ` ${active.edition}` : ''}`
      : 'TechDocs Guide';
    if (heroState) heroState.textContent = 'Ready to check this guide';
    setPill(pill, chip, 'ok');
    summary.textContent = active.title || active.url || 'Official Zebra guide open.';
  } else if (active?.kind === 'FORUM_TOPIC' || active?.kind === 'FORUM_LISTING') {
    tone = 'info';
    if (heroState) heroState.textContent = 'Forum thread detected';
    setPill(pill, 'Forum Thread', 'info');
    summary.textContent = active.title || 'Zebra developer forum page open.';
  } else if (
    inspectData?.kind === 'PERMISSION_NEEDED' &&
    inspectData?.activeTabKind !== 'internal' &&
    inspectData?.activeTabKind !== 'non-zebra' &&
    inspectData?.activeTabKind !== 'opaque' &&
    inspectData?.activeTabKind !== 'none'
  ) {
    tone = 'warn';
    if (heroState) heroState.textContent = 'Optional access needed';
    setPill(pill, 'Site Access', 'warn');
    summary.textContent = 'Grant access on this tab or paste guide text in the full workbench.';
  } else {
    tone = 'neutral';
    if (heroState) heroState.textContent = 'No Zebra guide open';
    setPill(pill, 'Offline Ready', 'neutral');
    summary.textContent = 'Open a Zebra guide tab, ask below, or try the no-key sample in Full Tab.';
  }

  if (hero) hero.dataset.tone = tone;

  if (bgNote) {
    if (!active && bg?.kind) {
      bgNote.textContent = 'Another tab has a Zebra page open — switch to it or open Full Tab.';
      bgNote.hidden = false;
    } else {
      bgNote.textContent = '';
      bgNote.hidden = true;
    }
  }
}

function showLintMessage(text, tone = 'warn', { showPaste = true, showChecklist = false } = {}) {
  const msg = $('popup-lint-message');
  const footer = $('popup-lint-footer');
  const pasteBtn = $('btn-popup-open-paste');
  const checkBtn = $('btn-popup-open-checklist');
  if (msg) {
    msg.textContent = text;
    msg.dataset.tone = tone;
    msg.hidden = false;
  }
  if (footer) footer.hidden = !(showPaste || showChecklist);
  if (pasteBtn) pasteBtn.hidden = !showPaste;
  if (checkBtn) checkBtn.hidden = !showChecklist;
}

function renderLintFindings(result) {
  const pill = $('popup-lint-pill');
  const list = $('popup-lint-results');
  const findings = Array.isArray(result?.findings) ? result.findings : [];
  const checksRun = Number(result?.checksRun || 8);
  clearEl(list);

  if (!findings.length) {
    if (list) list.hidden = true;
    setPill(pill, `${checksRun} Checks Clear`, 'ok');
    showLintMessage(`All ${checksRun} instant checks passed on this guide.`, 'ok', {
      showPaste: false,
      showChecklist: true,
    });
    return;
  }

  setPill(pill, `${findings.length} Flagged`, 'warn');
  showLintMessage(
    `Found ${findings.length} item${findings.length === 1 ? '' : 's'} worth reviewing (no AI key used).`,
    'warn',
    { showPaste: false, showChecklist: true }
  );

  for (const f of findings.slice(0, 3)) {
    const item = document.createElement('div');
    item.className = 'popup-finding';
    item.dataset.severity = f.severity === 'HIGH' ? 'HIGH' : f.severity === 'LOW' ? 'LOW' : 'MEDIUM';

    const title = document.createElement('div');
    title.className = 'popup-finding-title';
    title.textContent = String(f.title || 'Flagged Item');
    item.appendChild(title);

    if (f.verbatimEvidence) {
      const q = document.createElement('div');
      q.className = 'popup-finding-quote';
      q.textContent = String(f.verbatimEvidence).slice(0, 140);
      item.appendChild(q);
    }
    list.appendChild(item);
  }
  if (findings.length > 3) {
    const more = document.createElement('p');
    more.className = 'popup-note';
    more.textContent = `+ ${findings.length - 3} more item${findings.length - 3 === 1 ? '' : 's'} in Full Checklist.`;
    list.appendChild(more);
  }
  list.hidden = false;
}

async function runPopupQuickCheck() {
  const btn = $('btn-popup-lint');
  const resultsEl = $('popup-lint-results');
  clearEl(resultsEl);
  if (resultsEl) resultsEl.hidden = true;

  btn.disabled = true;
  try {
    await Promise.all([tabsReadyPromise, inspectReadyPromise]);
    if (!Number.isInteger(preFetchedTabId) || preFetchedActiveMatch?.kind !== 'TECHDOCS_PAGE') {
      showLintMessage(
        'Open a techdocs.zebra.com guide in this tab first, or paste text in the full workbench.',
        'warn',
        { showPaste: true, showChecklist: false }
      );
      return;
    }
    const captured = await sendBg('CAPTURE_TECHDOCS_TAB_FOR_LINT', { tabId: preFetchedTabId });
    const extracted = extractLintInputFromHtml(captured.html, captured.url);
    const result = lintOfficialGuideText(extracted);
    renderLintFindings(result);
  } catch (err) {
    showLintMessage(
      err?.message || 'Could not read this guide tab. Open Full Paste Check instead.',
      'warn',
      { showPaste: true, showChecklist: false }
    );
  } finally {
    btn.disabled = false;
  }
}

function openSidePanelSynchronously() {
  // MUST invoke sidePanel.open / sidebarAction.open synchronously inside click gesture (zero await before call!)
  const winId = preFetchedWindowId;
  if (chrome.sidePanel?.open && Number.isInteger(winId)) {
    chrome.sidePanel.open({ windowId: winId }).then(
      () => window.close(),
      () => openExtensionPage('harness.html')
    );
    return;
  }
  const firefoxSidebar = globalThis.browser?.sidebarAction;
  if (firefoxSidebar?.open) {
    Promise.resolve(firefoxSidebar.open()).then(
      () => window.close(),
      () => openExtensionPage('harness.html')
    );
    return;
  }
  openExtensionPage('harness.html');
}

function renderLiveStatusSnapshot(snap) {
  const keyPill = $('popup-key-pill');
  const swarmLabel = $('popup-swarm-label');
  const prog = $('popup-swarm-progress');
  const openSwarmBtn = $('btn-popup-open-swarm');
  if (!snap || typeof snap !== 'object') {
    setPill(keyPill, 'No AI Key', 'neutral');
    if (swarmLabel) swarmLabel.textContent = 'No team audit running';
    if (prog) prog.hidden = true;
    return;
  }
  const hasKey = Boolean(snap.hasKey);
  const offline = Boolean(snap.isOfflineMode);
  const provLabel = String(snap.providerLabel || (offline ? 'Quick Check Only' : hasKey ? 'AI Connected' : 'No AI Key'));
  setPill(keyPill, provLabel, hasKey ? 'ok' : offline ? 'neutral' : 'warn');

  const st = String(snap.swarmStatus || 'IDLE').toUpperCase();
  const done = Math.max(0, Number(snap.completedCases) || 0);
  const total = Math.max(0, Number(snap.totalCases) || 0);
  if (st === 'RUNNING') {
    if (swarmLabel) swarmLabel.textContent = total > 0 ? `Auditing ${done}/${total} cases…` : 'Team audit running…';
    if (prog) {
      prog.hidden = total <= 0;
      prog.max = Math.max(1, total);
      prog.value = Math.min(done, Math.max(1, total));
    }
    if (openSwarmBtn) openSwarmBtn.textContent = 'Open Team Audit →';
  } else if (st === 'PAUSED') {
    if (swarmLabel) swarmLabel.textContent = total > 0 ? `Paused (${done}/${total})` : 'Team audit paused';
    if (prog) {
      prog.hidden = total <= 0;
      prog.max = Math.max(1, total);
      prog.value = Math.min(done, Math.max(1, total));
    }
    if (openSwarmBtn) openSwarmBtn.textContent = 'Resume Team Audit →';
  } else if (st === 'QUOTA_EXHAUSTED' || st === 'RATE_LIMITED') {
    if (swarmLabel) swarmLabel.textContent = 'Rate limit hit — Retry';
    if (prog) prog.hidden = true;
    if (openSwarmBtn) openSwarmBtn.textContent = 'Open Team Audit →';
  } else if (st === 'COMPLETED' && total > 0) {
    if (swarmLabel) swarmLabel.textContent = `Last run complete (${done}/${total})`;
    if (prog) {
      prog.hidden = false;
      prog.max = total;
      prog.value = done;
    }
    if (openSwarmBtn) openSwarmBtn.textContent = 'View Team Audit →';
  } else {
    if (swarmLabel) swarmLabel.textContent = 'No team audit running';
    if (prog) prog.hidden = true;
    if (openSwarmBtn) openSwarmBtn.textContent = 'Open Team Audit →';
  }
}

function hydrateLiveStatus() {
  try {
    chrome.storage?.local?.get?.(STORAGE_LIVE_STATUS_KEY, (res) => {
      renderLiveStatusSnapshot(res?.[STORAGE_LIVE_STATUS_KEY] || null);
    });
    chrome.storage?.onChanged?.addListener?.((changes, areaName) => {
      if (areaName === 'local' && changes?.[STORAGE_LIVE_STATUS_KEY]) {
        renderLiveStatusSnapshot(changes[STORAGE_LIVE_STATUS_KEY].newValue || null);
      }
    });
  } catch {
    renderLiveStatusSnapshot(null);
  }
}

function initPopup() {
  applyStoredAppearance();
  hydrateLiveStatus();

  for (const btn of document.querySelectorAll('[data-scheme-choice]')) {
    btn.addEventListener('click', () => {
      applyScheme(btn.dataset.schemeChoice, { persist: true });
    });
  }

  // Pre-fetch windowId & activeTabId immediately so user gestures never drop activation across awaits
  try {
    chrome.windows?.getCurrent?.((win) => {
      if (Number.isInteger(win?.id)) preFetchedWindowId = win.id;
    });
  } catch {}
  tabsReadyPromise = new Promise((resolve) => {
    try {
      if (!chrome.tabs?.query) {
        resolve();
        return;
      }
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = Array.isArray(tabs) ? tabs[0] : null;
        if (Number.isInteger(tab?.id)) preFetchedTabId = tab.id;
        resolve();
      });
    } catch {
      resolve();
    }
  });

  inspectReadyPromise = sendBg('INSPECT_ACTIVE_TAB', {}).then(renderActiveStatus, () => {
    renderActiveStatus({ kind: 'OTHER', activeTabMatch: null, backgroundZebraTab: null, activeTabKind: 'none' });
  });

  $('btn-popup-lint')?.addEventListener('click', () => {
    runPopupQuickCheck().catch(() => {});
  });
  $('btn-popup-open-checklist')?.addEventListener('click', () => {
    openExtensionPage('harness.html?view=console&lint=1');
  });
  $('btn-popup-open-paste')?.addEventListener('click', () => {
    openExtensionPage('harness.html?view=console&paste=1');
  });
  $('btn-popup-sidepanel')?.addEventListener('click', openSidePanelSynchronously);
  $('btn-popup-open-swarm')?.addEventListener('click', () => {
    openExtensionPage('harness.html?view=swarm');
  });
  $('btn-popup-fulltab')?.addEventListener('click', () => {
    openExtensionPage('harness.html?view=reports');
  });

  $('popup-ask-form')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const raw = String($('popup-question-input')?.value || '').trim().slice(0, MAX_POPUP_QUESTION_LEN);
    const target = raw
      ? `harness.html?view=console&q=${encodeURIComponent(raw)}`
      : 'harness.html?view=console';
    openExtensionPage(target);
  });
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', initPopup);
}
