/* Zebra TechDocs Maintenance Portal: Sunlit Paper 2.0 (Qingzhi 2.0)
 * Pure CSP-safe DOM creation (createElement / textContent / createElementNS; zero inline styles).
 * Unified mineral-ink semantic palette across all 4 tabs, Light / Forest / Midnight.
 */
(function () {
  'use strict';

  var NS_SVG = 'http://www.w3.org/2000/svg';
  var THEME_KEY = 'zebra_portal_paper_theme';
  var THEMES = ['light', 'forest', 'dark'];
  var THEME_LABEL = { light: 'Sunlit Paper', forest: 'Forest', dark: 'Midnight' };

  // Canonical 14 complete infected portals (Wave 1 exact Dec 27, 2026) + clean controls.
  // Automatically hydrated from live-browse-20261225.json when loaded.
  var DEFAULT_PORTAL_DATA = [
    { slug: 'stagenow', product: 'StageNow', conflictPages: 72, markers: 2477, jsPages: 45, headPages: 0, url: 'https://techdocs.zebra.com/stagenow/latest/csp/audio/' },
    { slug: 'emdk-for-xamarin', product: 'EMDK MAUI / Xamarin', conflictPages: 36, markers: 1404, jsPages: 29, headPages: 0, url: 'https://techdocs.zebra.com/emdk-for-xamarin/latest/mx/wifi/' },
    { slug: 'emdk-for-android', product: 'EMDK for Android', conflictPages: 35, markers: 1171, jsPages: 29, headPages: 0, url: 'https://techdocs.zebra.com/emdk-for-android/latest/mx/audiomgr/' },
    { slug: 'devicetracker', product: 'Device Tracker', conflictPages: 8, markers: 43, jsPages: 0, headPages: 0, url: 'https://techdocs.zebra.com/devicetracker/latest/guide/config/time-zone/' },
    { slug: 'ehs', product: 'Enterprise Home Screen', conflictPages: 6, markers: 54, jsPages: 0, headPages: 1, url: 'https://techdocs.zebra.com/ehs/latest/guide/about/' },
    { slug: 'wireless-insights', product: 'Wireless Insights', conflictPages: 5, markers: 80, jsPages: 0, headPages: 4, url: 'https://techdocs.zebra.com/wireless-insights/latest/guide/license/' },
    { slug: 'bti', product: 'Bluetooth Insights', conflictPages: 5, markers: 11, jsPages: 0, headPages: 1, url: 'https://techdocs.zebra.com/bti/1-0/setup/' },
    { slug: 'zwc', product: 'Workstation Connect', conflictPages: 4, markers: 88, jsPages: 0, headPages: 4, url: 'https://techdocs.zebra.com/zwc/latest/about/' },
    { slug: 'dcs/rfid', product: 'DCS / RFID SDK', conflictPages: 3, markers: 13, jsPages: 0, headPages: 1, url: 'https://techdocs.zebra.com/dcs/rfid/sdk-ios-rfid/tutorial/' },
    { slug: 'det', product: 'Data Encryption Tool', conflictPages: 2, markers: 8, jsPages: 0, headPages: 1, url: 'https://techdocs.zebra.com/det/latest/' },
    { slug: 'oemconfig', product: 'OEMConfig (/latest/)', conflictPages: 1, markers: 5, jsPages: 0, headPages: 0, url: 'https://techdocs.zebra.com/oemconfig/latest/' },
    { slug: 'ssm', product: 'Secure Storage Mgr', conflictPages: 1, markers: 4, jsPages: 0, headPages: 0, url: 'https://techdocs.zebra.com/ssm/latest/' },
    { slug: 'bestpractices', product: 'Best Practices', conflictPages: 1, markers: 2, jsPages: 0, headPages: 0, url: 'https://techdocs.zebra.com/bestpractices/' },
    { slug: 'zebradna', product: 'Zebra DNA Cloud', conflictPages: 1, markers: 1, jsPages: 0, headPages: 1, url: 'https://techdocs.zebra.com/zebradna/' },
    { slug: 'datawedge', product: 'DataWedge 15.0 (41 APIs)', conflictPages: 0, markers: 0, jsPages: 0, headPages: 0, clean: true, url: 'https://techdocs.zebra.com/datawedge/latest/guide/about/' },
    { slug: 'mx', product: 'MX 16.0 (Clean build)', conflictPages: 0, markers: 0, jsPages: 0, headPages: 0, clean: true, url: 'https://techdocs.zebra.com/mx/overview/' },
    { slug: 'enterprise-browser', product: 'Enterprise Browser 5.6', conflictPages: 0, markers: 0, jsPages: 0, headPages: 0, clean: true, url: 'https://techdocs.zebra.com/enterprise-browser/latest/guide/about/' },
    { slug: 'oeminfo', product: 'OEMinfo 9.0.1', conflictPages: 0, markers: 0, jsPages: 0, headPages: 0, clean: true, url: 'https://techdocs.zebra.com/oeminfo/about/' }
  ];

  // Unified Mineral-Ink Disposition Map (NEVER inverted across tabs or themes!)
  var OUTCOME_META = {
    candidate_edit:      { label: 'Suggested doc fix',     pill: 'is-fix',     card: 'is-fix',     bucket: 'fix' },
    keep_guide:          { label: 'Docs already clear',    pill: 'is-ok',      card: 'is-ok',      bucket: 'clear' },
    direct_scoped:       { label: 'Reply ready',           pill: 'is-ok',      card: 'is-ok',      bucket: 'clear' },
    no_change:           { label: 'Docs already clear',    pill: 'is-ok',      card: 'is-ok',      bucket: 'clear' },
    needs_evidence:      { label: 'Needs device/OS info',  pill: 'is-warn',    card: 'is-warn',    bucket: 'info' },
    conditional:         { label: 'Depends on edition',    pill: 'is-warn',    card: 'is-warn',    bucket: 'info' },
    hold:                { label: 'Needs device/OS info',  pill: 'is-warn',    card: 'is-warn',    bucket: 'info' },
    unresolved:          { label: 'Needs device/OS info',  pill: 'is-warn',    card: 'is-warn',    bucket: 'info' },
    clarify:             { label: 'Confirm scope',         pill: 'is-warn',    card: 'is-warn',    bucket: 'info' },
    eligibility_unknown: { label: 'Confirm scope',         pill: 'is-warn',    card: 'is-warn',    bucket: 'info' },
    draft_note_fix:      { label: 'Audit note correction', pill: 'is-neutral', card: 'is-neutral', bucket: 'note' },
    out_of_scope:        { label: 'Excluded control',      pill: 'is-neutral', card: 'is-neutral', bucket: 'excluded' },
    excluded:            { label: 'Excluded control',      pill: 'is-neutral', card: 'is-neutral', bucket: 'excluded' },
    historical:          { label: 'Historical ref',        pill: 'is-neutral', card: 'is-neutral', bucket: 'excluded' }
  };

  var COHORT_LABEL = {
    core54: 'Deep-reviewed 54',
    pilot50: 'Original-docs pilot',
    title107: 'Title audit',
    targeted7: 'Targeted EB/EHS',
    harness9: 'Assistant audit',
    aiCensus: 'AI-screened census',
    historicalSO: 'Historical Stack Overflow'
  };

  var PATTERN_LABEL = {
    clarity: 'P3 · Spec-vs-code drift',
    verification: 'P4 · Open-loop verify gap',
    scope: 'P5 · Edition, MDM & lifecycle drift',
    findability: 'P5 · Vocab & multi-tool split',
    no_doc_gap: 'Already clear (no gap)',
    insufficient_info: 'P6 · Missing context / boundary',
    out_of_scope: 'Excluded control'
  };

  var currentCorpus = null;
  var censusSummary = null;
  var liveBrowse = null;
  var censusRows = null;
  var censusRowsPromise = null;
  var censusRowsError = null;
  var universeApi = null;
  var liveDiffFilter = 'all';

  var explorerState = {
    subtab: 'cases',
    cohorts: { core54: true, pilot50: false, title107: false, targeted7: false, harness9: false, aiCensus: false, historicalSO: false },
    pattern: 'all',
    product: 'all',
    query: '',
    layout: 'cards',
    sortKey: 'title',
    sortDir: 1,
    replyFilter: 'all',
    replyProduct: 'all',
    replyQuery: '',
    glossaryQuery: '',
    cardsLimit: 18,
    tableLimit: 150
  };

  var demoStates = { mxjson: 'broken', dwcfg: 'broken', ehs: 'clear' };
  var portalPrefs = { depth: 'exec', scope: 'mc', scale: 'md', density: 'comfy' };
  var activeStoryIdx = 0;
  var OTHER_ORG_SLUGS = { dcs: true, 'link-os': true };

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'className') node.className = String(v);
        else if (k === 'text') node.textContent = String(v);
        else if (k === 'dataset') {
          for (var dk in v) {
            if (Object.prototype.hasOwnProperty.call(v, dk)) node.setAttribute('data-' + dk, String(v[dk]));
          }
        } else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      }
    }
    function appendAny(parent, child) {
      if (child === null || child === undefined || child === false) return;
      if (typeof child === 'string' || typeof child === 'number') parent.appendChild(document.createTextNode(String(child)));
      else if (Array.isArray(child)) {
        for (var j = 0; j < child.length; j++) appendAny(parent, child[j]);
      } else if (child && typeof child === 'object' && typeof child.nodeType === 'number') {
        parent.appendChild(child);
      }
    }
    for (var i = 2; i < arguments.length; i++) appendAny(node, arguments[i]);
    return node;
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(NS_SVG, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k] !== null && attrs[k] !== undefined) {
          node.setAttribute(k === 'className' ? 'class' : k, String(attrs[k]));
        }
      }
    }
    for (var i = 2; i < arguments.length; i++) {
      if (arguments[i]) node.appendChild(arguments[i]);
    }
    return node;
  }

  function svgText(x, y, text, opts) {
    var o = opts || {};
    var t = svgEl('text', {
      x: x,
      y: y,
      'text-anchor': o.anchor || 'start',
      fill: o.fill || 'var(--ink)',
      'font-family': o.mono ? 'Atkinson Hyperlegible Mono, monospace' : (o.serif ? 'Newsreader, Georgia, serif' : 'Atkinson Hyperlegible Next, sans-serif'),
      'font-size': o.size || 12.5,
      'font-weight': o.weight || 500
    });
    t.textContent = String(text);
    return t;
  }

  function isSafeUrl(url) {
    if (typeof url !== 'string' || !url) return false;
    if (url.charAt(0) === '/' && url.charAt(1) !== '/') return true;
    return /^https:\/\/[A-Za-z0-9.-]+(?:\/|$)/.test(url);
  }

  function cleanPortalDisplayText(str) {
    return String(str || '')
      .replace(/omitted \?/g, 'omitted:')
      .replace(/\uFFFD/g, '')
      .replace(/\s*\u2014\s*/g, ', ')
      .replace(/\s+\u2013\s+/g, ': ')
      .replace(/(\d)\u2013(\d)/g, '$1 to $2')
      .replace(/\u2013/g, ' to ');
  }

  function cleanText(s) {
    return cleanPortalDisplayText(s);
  }

  function canonForumUrl(u) {
    if (!u || typeof u !== 'string') return '';
    return u.trim().toLowerCase().split('#')[0].split('?')[0].replace(/\/+$/, '');
  }

  function outcomeInfo(key) {
    return OUTCOME_META[key] || { label: String(key || 'Other'), pill: 'is-neutral', card: 'is-neutral', bucket: 'info' };
  }

  function unifiedProductFamily(c) {
    var raw = (c && (c.productFamily || c.product)) || 'Other';
    if (raw === 'EMDK / Xamarin') return 'EMDK / Xamarin / MAUI';
    if (raw === 'StageNow' || raw === 'MX') return 'StageNow / MX';
    return raw;
  }

  function humanizeReplyDraft(c) {
    var raw = String((c && c.replyDraft) || '');
    if (!raw) return '';
    var fam = cleanPortalDisplayText((c.productFamily || c.product || 'Zebra').replace(/ documentation$/i, ''));
    var ed = (c.edition && c.edition !== 'Unspecified') ? (' (' + cleanPortalDisplayText(c.edition) + ')') : '';
    var replaced = raw.replace(
      /^Hi\s*[\u2014\u2013-]\s*regarding\s+.+?,\s*the official Zebra documentation covers this here:\s*/i,
      'Quick pointer from the ' + fam + ed + ' guide: '
    );
    return cleanPortalDisplayText(replaced);
  }

  function csvSafe(val) {
    var s = val === null || val === undefined ? '' : String(val);
    if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  var toastTimer = null;
  function showToast(msg) {
    var t = document.getElementById('portal-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-visible'); }, 2400);
  }

  function copyText(text, okMsg, btnEl) {
    function markCopied() {
      if (!btnEl || btnEl.dataset.origLabel === undefined) {
        if (btnEl) btnEl.dataset.origLabel = btnEl.textContent;
      }
      if (btnEl) {
        if (btnEl._copyTimer) clearTimeout(btnEl._copyTimer);
        btnEl.textContent = 'Copied \u2713';
        btnEl.classList.add('is-copied');
        btnEl._copyTimer = setTimeout(function () {
          btnEl.textContent = btnEl.dataset.origLabel || 'Copy';
          btnEl.classList.remove('is-copied');
        }, 1800);
      }
      showToast(okMsg || 'Copied to clipboard');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(markCopied, function () {
        showToast('Clipboard blocked; copy manually');
      });
    } else {
      showToast('Clipboard unavailable in this browser');
    }
  }

  function linkStatusPill(c) {
    var lh = (c && c.linkHealth) || {};
    if (c && c.redactedNoUrl) return { label: 'Redacted thread', cls: 'is-neutral' };
    if (c && c.liveCheckedAt) {
      if (c.liveState20261225 === 'LIVE_200') {
        if (lh.docsHttp === 404) return { label: 'Recovered Live 200', cls: 'is-ok' };
        return { label: c.liveAnchorFound20261225 === false ? 'Live 200 · No anchor' : 'Live 200', cls: c.liveAnchorFound20261225 === false ? 'is-warn' : 'is-ok' };
      }
      if (c.liveState20261225 === 'ARCHIVE_STUB') {
        if (c.liveHttp20261225 === 404 && !c.liveArchiveRedirectTarget20261225) return { label: 'HTTP 404', cls: 'is-danger' };
        return { label: 'Archive redirect', cls: 'is-warn' };
      }
    }
    if (lh.docsHttp === 404) return { label: 'HTTP 404', cls: 'is-danger' };
    if (lh.anchorStatus === 'not_found') return { label: 'Archive redirect', cls: 'is-warn' };
    if (lh.docsHttp === 200) return { label: 'Live 200', cls: 'is-ok' };
    return { label: 'Oct 26 archive', cls: 'is-neutral' };
  }

  function parseMarkedDiff(markedStr, target) {
    target.replaceChildren();
    var text = cleanText(markedStr);
    var re = /\[-([\s\S]*?)-\]|\{\+([\s\S]*?)\+\}/g;
    var last = 0, prevTag = null, prevText = '', m;
    while ((m = re.exec(text)) !== null) {
      var gap = m.index > last ? text.slice(last, m.index) : '';
      if (gap) { target.appendChild(document.createTextNode(gap)); prevTag = null; prevText = gap; }
      var isDel = m[1] !== undefined;
      var inner = isDel ? m[1] : m[2];
      if (prevTag && prevTag !== (isDel ? 'del' : 'ins') && !/\s$/.test(prevText) && !/^\s/.test(inner)) {
        target.appendChild(document.createTextNode(' '));
      }
      target.appendChild(el(isDel ? 'del' : 'ins', { text: inner }));
      prevTag = isDel ? 'del' : 'ins';
      prevText = inner;
      last = re.lastIndex;
    }
    if (last < text.length) target.appendChild(document.createTextNode(text.slice(last)));
  }

  function shortPortalName(name) {
    return cleanPortalDisplayText(String(name || '')
      .replace(/\s*\(incl\.[^)]*\)/i, '')
      .replace(/\s*\(EHS\)/i, '')
      .replace(/\s*\(SSM\)/i, '')
      .replace(/Secure Storage Manager/i, 'Secure Storage Mgr')
      .replace(/Zebra Workstation Connect/i, 'Workstation Connect')
      .replace(/EMDK for MAUI \/ Xamarin/i, 'EMDK MAUI / Xamarin')
      .replace(/Best Practices & Guides/i, 'Best Practices'));
  }

  // Extract exact 18-portal list from complete 58-portal live-browse JSON + 4 genuinely clean controls!
  function getPortalRows() {
    var mc = (liveBrowse && liveBrowse.liveMergeConflicts) || {};
    var bp = mc.byProduct || [];
    if (bp.length >= 14) {
      var rows = bp.map(function (b) {
        return {
          slug: b.portalSlug || b.slug || b.product,
          product: shortPortalName(b.product),
          conflictPages: Number(b.conflictPages || 0),
          markers: Number(b.rawHeadMarkers || b.markers || 0),
          jsPages: Number(b.jsCrashPages || b.mxjsonBrokenScriptPages || b.mxjsonScriptPages || b.jsPages || 0),
          headPages: Number(b.headConflictPages || b.inHeadConflictPages || 0),
          crawlComplete: b.crawlComplete !== false,
          url: (b.topPages && b.topPages[0] && b.topPages[0].url) || b.url || 'https://techdocs.zebra.com/'
        };
      });
      var cleanControls = [
        { slug: 'mx', product: 'MX 16.0 (Clean build)', conflictPages: 0, markers: 0, jsPages: 0, headPages: 0, clean: true, url: 'https://techdocs.zebra.com/mx/overview/' },
        { slug: 'enterprise-browser', product: 'Enterprise Browser 5.6', conflictPages: 0, markers: 0, jsPages: 0, headPages: 0, clean: true, url: 'https://techdocs.zebra.com/enterprise-browser/latest/guide/about/' },
        { slug: 'oeminfo', product: 'OEMinfo 9.0.1', conflictPages: 0, markers: 0, jsPages: 0, headPages: 0, clean: true, url: 'https://techdocs.zebra.com/oeminfo/about/' },
        { slug: 'ai-datacapture', product: 'AI Data Capture SDK', conflictPages: 0, markers: 0, jsPages: 0, headPages: 0, clean: true, url: 'https://techdocs.zebra.com/ai-datacapture/latest/about/' }
      ];
      return rows.concat(cleanControls);
    }
    return DEFAULT_PORTAL_DATA;
  }

  // ==================== Embed Mode, Theme & Navigation ====================
  function initEmbedMode() {
    var qs = (window.location && window.location.search) || '';
    if (/(?:^\?|&)(?:embed|present)=1(?:&|$)/i.test(qs)) {
      document.documentElement.classList.add('is-embedded');
    }
  }

  function applyTheme(theme) {
    var t = THEMES.indexOf(theme) !== -1 ? theme : 'light';
    document.documentElement.setAttribute('data-paper', t);
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      var next = THEMES[(THEMES.indexOf(t) + 1) % THEMES.length];
      btn.setAttribute('aria-label', 'Switch theme (current: ' + THEME_LABEL[t] + ', next: ' + THEME_LABEL[next] + ')');
      var lbl = document.getElementById('theme-toggle-label');
      if (lbl) lbl.textContent = THEME_LABEL[t];
    }
    try { localStorage.setItem(THEME_KEY, t); } catch (_e) { /* private mode */ }
    if (universeApi && universeApi.refreshTheme) universeApi.refreshTheme();
    if (currentCorpus) {
      renderOutcomeFlowSankey();
      renderMicroDemos();
      renderSystemicCards();
      renderPriorityBubbleChart(currentCorpus);
      renderExplorer();
    }
  }

  function initTheme() {
    var saved = 'light';
    try {
      var raw = localStorage.getItem(THEME_KEY);
      if (THEMES.indexOf(raw) !== -1) saved = raw;
    } catch (_e) { /* ignore */ }
    applyTheme(saved);
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', function () {
        var cur = document.documentElement.getAttribute('data-paper') || 'light';
        applyTheme(THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length]);
      });
    }
  }

  function syncTabsAria() {
    var activeKey = 'findings';
    var pFixes = document.getElementById('tab-panel-fixes');
    var pCases = document.getElementById('cases');
    var pTool = document.getElementById('tab-panel-tool');
    if (pFixes && !pFixes.hidden) activeKey = 'fixes';
    else if (pCases && !pCases.hidden) activeKey = 'cases';
    else if (pTool && !pTool.hidden) activeKey = 'tool';
    else {
      var h = window.location.hash || '';
      if (/^#(?:live-techdocs-audit|quick-fixes)$/.test(h)) activeKey = 'fixes';
      else if (/^#(?:cases|case-table)$/.test(h)) activeKey = 'cases';
      else if (/^#(?:agent-progress|tool-demo)$/.test(h)) activeKey = 'tool';
    }
    document.querySelectorAll('#portal-tabs [data-portal-tab]').forEach(function (tab) {
      var active = tab.getAttribute('data-portal-tab') === activeKey;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      if (active) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
      tab.setAttribute('tabindex', active ? '0' : '-1');
    });
    if (universeApi && activeKey === 'findings') {
      setTimeout(function () { universeApi.resize(); }, 20);
    }
  }

  function resetTopForTab() {
    window.scrollTo(0, 0);
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(function () { window.scrollTo(0, 0); });
    }
    setTimeout(function () { window.scrollTo(0, 0); }, 40);
  }

  function jumpToTab(hash, after) {
    if (window.location.hash !== hash) window.location.hash = hash;
    setTimeout(function () {
      syncTabsAria();
      if (!after) resetTopForTab();
      else after();
    }, 30);
  }

  function initTabKeyboard() {
    var nav = document.getElementById('portal-tabs');
    if (!nav) return;
    var tabs = Array.prototype.slice.call(nav.querySelectorAll('[data-portal-tab]'));
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        setTimeout(function () { syncTabsAria(); resetTopForTab(); }, 0);
      });
    });
    nav.addEventListener('keydown', function (ev) {
      var idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      var next = -1;
      if (ev.key === 'ArrowRight') next = (idx + 1) % tabs.length;
      else if (ev.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = tabs.length - 1;
      if (next !== -1) { ev.preventDefault(); tabs[next].focus(); tabs[next].click(); }
    });
    window.addEventListener('hashchange', function () {
      var h = window.location.hash || '';
      var isRootTab = /^#(?:findings|live-techdocs-audit|quick-fixes|cases|agent-progress|tool-demo)?$/.test(h);
      if (h && h.length > 1) {
        var targetEl = document.getElementById(h.slice(1));
        if (targetEl) {
          var anc = targetEl.tagName === 'DETAILS' ? targetEl : targetEl.closest('details');
          while (anc) {
            anc.open = true;
            anc = anc.parentElement ? anc.parentElement.closest('details') : null;
          }
        }
      }
      setTimeout(function () {
        syncTabsAria();
        if (isRootTab) resetTopForTab();
      }, 10);
    });
    setTimeout(function () {
      syncTabsAria();
      var initH = (location.hash || '').slice(1);
      if (initH) {
        var tEl = document.getElementById(initH);
        var anc = tEl ? (tEl.tagName === 'DETAILS' ? tEl : tEl.closest('details')) : null;
        while (anc) {
          anc.open = true;
          anc = anc.parentElement ? anc.parentElement.closest('details') : null;
        }
      }
    }, 0);
  }

  // ==================== PDF Modal & Evidence Lightbox ====================
  function populatePdfSummary() {
    var host = document.getElementById('pdf-modal-summary');
    if (!host) return;
    host.replaceChildren(
      el('p', { className: 'pdf-preview-kicker', text: 'Quick preview of the 2-page PDF brief (use Open in new tab or Download PDF above for the printable copy).' }),
      el('div', { className: 'pdf-preview-grid' },
        el('article', { className: 'pdf-preview-card' },
          el('span', { className: 'pill is-danger', text: 'Page 1 · What We Found' }),
          el('h4', { text: 'Fix the shared pattern, not fifty threads.' }),
          el('ul', { className: 'pdf-preview-list' },
            el('li', { text: '16 Mobile Computing portals ship broken live pages (182 pages, 14 Mobile Computer <head> breaks, and all 103 inline mxJSON JavaScript crashes); two adjacent-org portals bring site-wide totals to 18 portals, 217 pages, and 28 <head> breaks.' }),
            el('li', { text: 'AI tools hit four roadblocks right away: llms.txt returns 404, robots.txt still points to staging, sitemap.xml covers only 4 of 58 portals, and 124 pages contain 194 dead internal #anchor links.' }),
            el('li', { text: 'Across 905 confirmed Mobile Computing forum threads (1,439 screened of 2,935), 64.8% (586) leave out device, OS, or SDK (570 = 63.0% stall in insufficient context), 29.9% (271) ask for unsupported stacks, 23.1% (209) hit MDM handoffs, and 16.7% (151) fail Day-0 builds.' })
          )
        ),
        el('article', { className: 'pdf-preview-card' },
          el('span', { className: 'pill is-ok', text: 'Page 2 · Three Practical Fixes' }),
          el('h4', { text: 'Six root patterns, clear owners, zero new platform' }),
          el('ul', { className: 'pdf-preview-list' },
            el('li', { text: 'One pre-publish CI gate clears all 16 Mobile Computing portals permanently; updating shared templates aligns 68/69 DataWedge sendBroadcast() pages with Android 14\'s sendOrderedBroadcast().' }),
            el('li', { text: 'Guided 3-field forum intake, Supported vs. Not Supported boundary boxes, and a symptom-to-tool map (Scan Key → KeyMappingMgr, Serial/MAC → OEMinfo) pair with 58 cited draft replies (39 human-reviewed + 19 AI-screened; 0 Zebra-approved).' }),
            el('li', { text: 'TechDocs & Support Audit Assistant v1.2.2 works on any docs site (Zebra pre-loaded as the default preset) and pairs 10 offline rules ($0/mo) with the built-in Step-5 Vercel relay or your own API key for top speed (Chrome Web Store: v1.2.0 Published · v1.2.1 in review · v1.2.2 on GitHub Release).' })
          )
        )
      )
    );
  }

  function initModals() {
    var pdfDialog = document.getElementById('pdf-modal');
    var pdfObj = document.getElementById('pdf-modal-object');
    var pdfSummary = document.getElementById('pdf-modal-summary');
    var pdfToggle = document.getElementById('pdf-modal-toggle-view');
    var pdfClose = document.getElementById('pdf-modal-close');
    var lastTrigger = null;
    var showingSummary = false;
    var supportsClosedBy = typeof HTMLDialogElement !== 'undefined' && ('closedBy' in HTMLDialogElement.prototype);

    function setPdfMode(useSummary) {
      showingSummary = !!useSummary;
      if (pdfSummary) pdfSummary.hidden = !showingSummary;
      if (pdfObj) {
        pdfObj.hidden = showingSummary;
        if (!showingSummary && !pdfObj.getAttribute('data')) {
          pdfObj.setAttribute('data', '/document-reader/Zebra_Executive_Brief_2p.pdf');
        }
      }
      if (pdfToggle) {
        pdfToggle.hidden = false;
        pdfToggle.textContent = showingSummary ? 'Show inline PDF' : 'Show summary preview';
      }
    }

    if (pdfToggle) pdfToggle.addEventListener('click', function () { setPdfMode(!showingSummary); });

    document.querySelectorAll('[data-open-pdf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        lastTrigger = btn;
        var canInline = (typeof navigator !== 'undefined' && navigator.pdfViewerEnabled !== false) && window.innerWidth > 760;
        setPdfMode(!canInline);
        if (pdfDialog && typeof pdfDialog.showModal === 'function') pdfDialog.showModal();
        else window.open('/document-reader/Zebra_Executive_Brief_2p.pdf', '_blank', 'noopener');
      });
    });
    if (pdfClose && pdfDialog) {
      pdfClose.addEventListener('click', function () { pdfDialog.close(); });
      pdfDialog.addEventListener('close', function () { if (lastTrigger) lastTrigger.focus(); });
      if (!supportsClosedBy) {
        pdfDialog.addEventListener('click', function (ev) { if (ev.target === pdfDialog) pdfDialog.close(); });
      }
    }

    var lbDialog = document.getElementById('lightbox-modal');
    var lbClose = document.getElementById('lightbox-close');
    if (lbClose && lbDialog) {
      lbClose.addEventListener('click', function () { lbDialog.close(); });
      if (!supportsClosedBy) {
        lbDialog.addEventListener('click', function (ev) { if (ev.target === lbDialog) lbDialog.close(); });
      }
    }
  }

  function openLightbox(c) {
    var lbDialog = document.getElementById('lightbox-modal');
    var lbTitle = document.getElementById('lightbox-title');
    var lbBody = document.getElementById('lightbox-body');
    if (!lbDialog || !lbBody || !c) return;
    lbTitle.textContent = cleanText(c.title);
    lbBody.replaceChildren();

    var sc = c.screenshots || {};
    var ls = linkStatusPill(c);
    var oi = outcomeInfo(c.outcome);

    function makeAspectGatedImage(src, caption) {
      if (!isSafeUrl(src)) return null;
      var fig = el('figure', { className: 'ev-img-frame', hidden: true });
      var img = el('img', { src: src, alt: caption, loading: 'eager' });
      var cap = el('figcaption', { text: caption + ' · Click image to zoom' });
      img.addEventListener('click', function () { fig.classList.toggle('is-zoomed'); });
      img.addEventListener('load', function () {
        var nw = img.naturalWidth || 0;
        var nh = img.naturalHeight || 0;
        if (nh >= 130 && (nw / Math.max(1, nh)) <= 4.6) fig.hidden = false;
      });
      img.addEventListener('error', function () { fig.hidden = true; });
      fig.appendChild(img);
      fig.appendChild(cap);
      return fig;
    }

    var forumCard = el('article', { className: 'ev-card' },
      el('div', { className: 'diff-meta-row' },
        el('span', { className: 'pill is-fix', text: 'Developer Forum' }),
        el('span', { className: 'pill is-neutral', text: 'Oct 26 archive snapshot' })
      ),
      el('h4', { text: 'What the developer asked' }),
      el('blockquote', { className: 'ev-quote', text: cleanText(c.questionSummary || c.title) }),
      el('p', { className: 'ev-meta', text: 'Product: ' + cleanPortalDisplayText(c.productFamily || c.product) + (c.edition && c.edition !== 'Unspecified' ? ' · ' + cleanPortalDisplayText(c.edition) : ' · Version omitted') }),
      makeAspectGatedImage(sc.forumReading || null, 'Archived forum post context (Oct 26 snapshot)'),
      isSafeUrl(c.forumUrl) ? el('a', { className: 'btn-quiet btn-sm', href: c.forumUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Open original forum post ↗ (may block bots)' }) : null
    );

    var docsCard = el('article', { className: 'ev-card ' + (ls.cls === 'is-danger' ? 'is-danger' : 'is-docs') },
      el('div', { className: 'diff-meta-row' },
        el('span', { className: 'pill ' + ls.cls, text: 'TechDocs · ' + ls.label }),
        el('span', { className: 'pill is-neutral', text: c.liveCheckedAt ? 'Live check Dec 27, 2026' : 'Dec 27 audit context' })
      ),
      el('h4', { text: 'What TechDocs shows & diagnosis' }),
      el('blockquote', { className: 'ev-quote', text: cleanText(c.plainCause || c.suggestedAction || 'See official TechDocs guide linked below.') }),
      c.suggestedAction ? el('p', { className: 'muted-note' }, el('strong', { text: 'Recommended step: ' }), cleanText(c.suggestedAction)) : null,
      makeAspectGatedImage(sc.docsReading || null, 'TechDocs context capture (Dec 11 / Oct 26 reference)'),
      isSafeUrl(c.docsUrl) ? el('a', { className: 'btn-quiet btn-sm', href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Open live TechDocs section ↗' }) : null
    );

    var metaStrip = el('div', { className: 'diff-meta-row' },
      el('span', { className: 'pill ' + oi.pill, text: oi.label }),
      c.patternKey ? el('span', { className: 'pill is-neutral', text: PATTERN_LABEL[c.patternKey] || c.patternKey }) : null,
      el('span', { className: 'ev-meta', text: 'Provenance: Forum archive Oct 26, 2026 (automated forum re-fetch blocked HTTP 403) · TechDocs re-checked live Dec 27, 2026' })
    );

    lbBody.appendChild(metaStrip);
    lbBody.appendChild(el('div', { className: 'ev-compare-grid' }, forumCard, docsCard));
    if (typeof lbDialog.showModal === 'function') lbDialog.showModal();
  }

  // ==================== Interactive Controls, 4-Story Walkthrough, AI-Readiness & Vocab Gap ====================
  function applyPortalPrefs() {
    var root = document.documentElement;
    root.setAttribute('data-depth', portalPrefs.depth);
    root.setAttribute('data-scale', portalPrefs.scale);
    root.setAttribute('data-density', portalPrefs.density);
    var mNum = document.getElementById('metric-portals');
    var mTitle = document.getElementById('metric-portals-title');
    var mDesc = document.getElementById('metric-portals-desc');
    var pSub = document.getElementById('portal-chart-sub');
    var deepDet = document.getElementById('deep-visuals-disclosure');
    if (deepDet) deepDet.open = portalPrefs.depth === 'full';
    if (portalPrefs.scope === 'all') {
      if (mNum) mNum.textContent = '18';
      if (mTitle) mTitle.textContent = 'broken portals across all 58 swept';
      if (mDesc) mDesc.textContent = '217 live pages (103 JavaScript crashes); 603 of 2,274 pages flagged across Zebra.';
      if (pSub) pSub.textContent = 'Bar length shows affected pages across all 18 infected portals (+2 other-org portals: Scanners/RFID & Printers). Click any bar to inspect.';
    } else {
      if (mNum) mNum.textContent = '16';
      if (mTitle) mTitle.textContent = 'Mobile Computer portals ship broken pages';
      if (mDesc) mDesc.textContent = '182 live pages (including all 103 JavaScript crashes); two other-org portals sit outside your team.';
      if (pSub) pSub.textContent = 'Bar length shows affected pages across Mobile Computers & Tablets (16 infected portals plus 4 clean controls). Click any bar to inspect.';
    }
    renderPortalHealthBars();
  }

  function renderPortalControls() {
    var mount = document.getElementById('portal-controls-mount');
    if (!mount) return;
    function makeGroup(label, key, opts) {
      var seg = el('div', { className: 'ctrl-seg', role: 'group', 'aria-label': label });
      opts.forEach(function (opt) {
        var b = el('button', {
          type: 'button',
          className: 'ctrl-btn',
          'aria-pressed': String(portalPrefs[key] === opt.val),
          text: opt.lbl
        });
        b.addEventListener('click', function () {
          portalPrefs[key] = opt.val;
          renderPortalControls();
          applyPortalPrefs();
        });
        seg.appendChild(b);
      });
    var b = el('div', { className: 'ctrl-group' + (key === 'density' ? ' ctrl-group-layout' : '') }, el('span', { className: 'ctrl-lbl', text: label }), seg);
      return b;
    }
    mount.replaceChildren(
      makeGroup('Reading View', 'depth', [
        { val: 'exec', lbl: 'Executive (60s)' },
        { val: 'full', lbl: 'Full Engineering' }
      ]),
      makeGroup('Product Scope', 'scope', [
        { val: 'mc', lbl: 'Mobile Computers (Team Scope)' },
        { val: 'all', lbl: 'All 58 Zebra Portals' }
      ]),
      makeGroup('Text', 'scale', [
        { val: 'sm', lbl: 'A−' },
        { val: 'md', lbl: 'A' },
        { val: 'lg', lbl: 'A+' }
      ]),
      makeGroup('Layout', 'density', [
        { val: 'compact', lbl: 'Compact' },
        { val: 'comfy', lbl: 'Comfy' },
        { val: 'wide', lbl: 'Wide' }
      ])
    );
  }

  function initEvidenceStageTabs() {
    var tabBar = document.getElementById('evidence-stage-tabs');
    if (!tabBar) return;
    var btns = Array.prototype.slice.call(tabBar.querySelectorAll('[data-ev-pane]'));
    var panels = Array.prototype.slice.call(document.querySelectorAll('[data-ev-panel]'));
    function activate(key) {
      btns.forEach(function (b) {
        var on = b.getAttribute('data-ev-pane') === key;
        b.setAttribute('aria-selected', String(on));
      });
      panels.forEach(function (p) {
        p.hidden = p.getAttribute('data-ev-panel') !== key;
      });
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        activate(b.getAttribute('data-ev-pane'));
      });
    });
    var skyDet = document.getElementById('sky-disclosure');
    if (skyDet) {
      skyDet.addEventListener('toggle', function () {
        if (skyDet.open && universeApi && universeApi.resize) {
          setTimeout(function () { universeApi.resize(); }, 40);
        }
      });
    }
  }

  function renderStoryWalkthrough() {
    var mount = document.getElementById('story-walkthrough-mount');
    if (!mount) return;
    var stories = [
      {
        tone: 'is-danger',
        kicker: 'Example 1 · Broken live page',
        shortTitle: 'StageNow Upload & JS Crash',
        askShort: '“Copy device file to FTP in StageNow”',
        failShort: 'Target URI says “source file”; 45 pages crash JS',
        pattern: 'Broken publish + field conflict',
        outcomeShort: '1 CI gate + 1 sentence fix',
        trapText: 'Target URI says “source file” while 45 live StageNow pages ship raw Git conflict markers that break SmartDocs JS.',
        fixText: 'Clarify Target URI as remote destination and block conflict markers in CI before deploy.',
        resultText: 'Clears all 182 affected Mobile Computer pages and prevents copy-paste upload confusion.',
        url: 'https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri',
        linkText: 'Inspect live StageNow page ↗'
      },
      {
        tone: 'is-fix',
        kicker: 'Example 2 · Sample vs. spec',
        shortTitle: 'DataWedge 15 Intent Delay (Android 14)',
        askShort: '“DataWedge intents delayed on Android 14”',
        failShort: '68 of 69 live pages teach plain sendBroadcast()',
        pattern: 'Outdated copy-paste samples',
        outcomeShort: 'Update shared template + #anchors',
        trapText: '68 of 69 sendBroadcast() pages omit sendOrderedBroadcast(), and 16 of 41 API pages link to a dead #example anchor.',
        fixText: 'Switch the shared code template to sendOrderedBroadcast(dwIntent, null), add RESULT_INFO check, and fix #examplecode.',
        resultText: 'Aligns every DataWedge 15 sample with Android 14 behavior from one source.',
        url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/',
        linkText: 'Inspect live DataWedge 15 API ↗'
      },
      {
        tone: 'is-warn',
        kicker: 'Example 3 · Vocabulary gap',
        shortTitle: '“Read Serial Number” (80% miss OEMinfo)',
        askShort: '“Read serial number or remap scan key”',
        failShort: '80% miss OEMinfo; 100% miss KeyMappingMgr',
        pattern: 'Everyday words vs. Zebra names',
        outcomeShort: 'Symptom directory + cited reply',
        trapText: 'Developers search “get serial number Android 13” or “remap scan key” without knowing Zebra names those OEMinfo and KeyMappingMgr.',
        fixText: 'Add a short symptom-first task directory mapping common developer phrasing directly to OEMinfo, AccessMgr, and KeyMappingMgr.',
        resultText: 'Resolves existing-doc misses with zero API or firmware changes.',
        url: 'https://techdocs.zebra.com/oeminfo/consume/',
        linkText: 'Inspect live OEMinfo guide ↗'
      },
      {
        tone: 'is-ok',
        kicker: 'Example 4 · Docs already clear',
        shortTitle: 'EHS Link Removal (Clean Control)',
        askShort: '“Remove a default link from EHS” (no version)',
        failShort: '65% omit OS/SDK; live forum resolves ~1%',
        pattern: 'Missing context, not a doc bug',
        outcomeShort: 'Leave guide untouched · Ask version',
        trapText: 'Live forum shows 62 accepted solutions across 6,000+ posts (~1%) because threads without product version stall.',
        fixText: 'Confirm installed EHS version first, then cite EHS 2.8 Advanced Settings → Link Removal without editing a clear guide.',
        resultText: '58 cited draft replies (39 curated + 19 AI-screened; 0 Zebra-approved) ready to pilot.',
        url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval',
        linkText: 'Inspect clean EHS 2.8 guide ↗'
      }
    ];

    var st = stories[activeStoryIdx] || stories[0];
    var tabRow = el('div', { className: 'story-tabs', role: 'tablist', 'aria-label': 'End-to-end Zebra stories' });
    stories.forEach(function (item, idx) {
      var b = el('button', {
        type: 'button',
        className: 'story-tab ' + item.tone,
        'aria-pressed': String(idx === activeStoryIdx)
      },
        el('span', { className: 'story-tab-kicker', text: item.kicker }),
        el('span', { className: 'story-tab-title', text: item.shortTitle })
      );
      b.addEventListener('click', function () {
        activeStoryIdx = idx;
        renderStoryWalkthrough();
      });
      tabRow.appendChild(b);
    });

    // Responsive 4-step workflow cards (4-col desktop, 2-col tablet, clean stack on mobile)
    var stages = [
      { cls: 'is-fix',    k: '1 · DEVELOPER ASKS',      t: st.askShort },
      { cls: 'is-danger', k: '2 · TODAY (HUMAN / AI)',  t: st.failShort },
      { cls: 'is-warn',   k: '3 · ROOT PATTERN',        t: st.pattern },
      { cls: 'is-ok',     k: '4 · ZEBRA ACTION',        t: st.outcomeShort }
    ];
    var flowGrid = el('ol', { className: 'story-flow-steps', 'aria-label': st.shortTitle + ' four-step flow' },
      stages.map(function (s) {
        return el('li', { className: 'story-flow-step ' + s.cls },
          el('span', { className: 'story-flow-kicker', text: s.k }),
          el('p', { className: 'story-flow-text', text: s.t })
        );
      })
    );

    function arrowIcon() {
      var svg = svgEl('svg', { className: 'to-arrow', viewBox: '0 0 24 16', width: 20, height: 14, 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      svg.appendChild(svgEl('path', { d: 'M2 8h18M15 3l5 5-5 5' }));
      return svg;
    }

    var cmp = el('div', { className: 'tradeoff-strip story-tradeoff', role: 'region', 'aria-label': st.shortTitle + ' mechanism breakdown' },
      el('div', { className: 'to-card is-trap' },
        el('span', { className: 'to-kicker', text: 'Today · What breaks' }),
        el('p', { text: st.trapText })
      ),
      arrowIcon(),
      el('div', { className: 'to-card is-fix' },
        el('span', { className: 'to-kicker', text: 'Shared fix' }),
        el('p', { text: st.fixText })
      ),
      arrowIcon(),
      el('div', { className: 'to-card is-cost' },
        el('span', { className: 'to-kicker', text: 'Verified outcome' }),
        el('p', { text: st.resultText }),
        el('p', { className: 'story-link-line' }, el('a', { href: st.url, target: '_blank', rel: 'noopener noreferrer', text: st.linkText }))
      )
    );
    mount.replaceChildren(tabRow, flowGrid, cmp);
  }

  function buildGlobalFunnelSvg() {
    var W = 980, H = 196;
    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      className: 'global-funnel-svg',
      role: 'img',
      'aria-label': 'Global Zebra audit pipeline: 58 TechDocs portals (2,274 live pages) and 2,935 forum threads flow through 10-rule linting and edition verification into 6 systemic fixes and 58 cited draft replies'
    });
    function box(x, y, w, h, barCol) {
      var g = svgEl('g');
      g.appendChild(svgEl('rect', { x: x, y: y, width: w, height: h, rx: 7, fill: 'var(--elevated)', stroke: 'var(--line)', 'stroke-width': 1 }));
      g.appendChild(svgEl('rect', { x: x, y: y, width: w, height: 4, rx: 2, fill: barCol }));
      return g;
    }
    function wire(x1, y1, x2, y2, col) {
      var mx = (x1 + x2) * 0.5;
      var g = svgEl('g');
      g.appendChild(svgEl('path', { d: 'M ' + x1 + ' ' + y1 + ' C ' + mx + ' ' + y1 + ', ' + mx + ' ' + y2 + ', ' + x2 + ' ' + y2, fill: 'none', stroke: col, 'stroke-width': 2, opacity: '0.82' }));
      g.appendChild(svgEl('path', { d: 'M ' + (x2 - 6) + ' ' + (y2 - 4.5) + ' L ' + x2 + ' ' + y2 + ' L ' + (x2 - 6) + ' ' + (y2 + 4.5), fill: 'none', stroke: col, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      return g;
    }

    svg.appendChild(wire(262, 50, 356, 86, 'var(--danger)'));
    svg.appendChild(wire(262, 146, 356, 110, 'var(--fix)'));
    svg.appendChild(wire(608, 86, 704, 50, 'var(--danger)'));
    svg.appendChild(wire(608, 110, 704, 146, 'var(--ok)'));

    var b1 = box(8, 12, 254, 78, 'var(--danger)');
    b1.appendChild(svgText(22, 34, 'TECHDOCS GLOBAL SWEEP', { mono: true, size: 11.5, weight: 700, fill: 'var(--danger)' }));
    b1.appendChild(svgText(22, 56, '58 Portals · 2,274 Live Pages', { serif: true, size: 15.5, weight: 600, fill: 'var(--ink)' }));
    b1.appendChild(svgText(22, 76, '2,687 URLs · 603 flagged (26.5%)', { size: 12, fill: 'var(--muted)' }));
    svg.appendChild(b1);

    var b2 = box(8, 106, 254, 78, 'var(--fix)');
    b2.appendChild(svgText(22, 128, 'DEVELOPER FORUM CENSUS', { mono: true, size: 11.5, weight: 700, fill: 'var(--fix)' }));
    b2.appendChild(svgText(22, 150, '2,935 Threads · 905 MC SW', { serif: true, size: 15.5, weight: 600, fill: 'var(--ink)' }));
    b2.appendChild(svgText(22, 170, '1,439 screened · 586 omit OS/SDK', { size: 12, fill: 'var(--muted)' }));
    svg.appendChild(b2);

    var mid = box(356, 44, 252, 108, 'var(--ink)');
    mid.appendChild(svgText(482, 68, 'VERIFICATION & PATTERN GATE', { anchor: 'middle', mono: true, size: 11.5, weight: 700, fill: 'var(--muted)' }));
    mid.appendChild(svgText(482, 95, '10-Rule Linter + Edition Pin', { anchor: 'middle', serif: true, size: 16, weight: 600, fill: 'var(--ink)' }));
    mid.appendChild(svgText(482, 118, '6 Global Root Patterns (P1 to P6)', { anchor: 'middle', size: 12.5, weight: 600, fill: 'var(--accent)' }));
    mid.appendChild(svgText(482, 138, 'Separates real defects from clear guides', { anchor: 'middle', size: 11.5, fill: 'var(--muted)' }));
    svg.appendChild(mid);

    var o1 = box(704, 12, 268, 78, 'var(--danger)');
    o1.appendChild(svgText(718, 34, 'OUTCOME 1 · SYSTEMIC FIXES', { mono: true, size: 11.5, weight: 700, fill: 'var(--danger)' }));
    o1.appendChild(svgText(718, 56, '1 CI Gate + Aligned Templates', { serif: true, size: 15.5, weight: 600, fill: 'var(--ink)' }));
    o1.appendChild(svgText(718, 76, '182 MC pgs · 103 JS · 68/69 broadcasts', { size: 12, fill: 'var(--muted)' }));
    svg.appendChild(o1);

    var o2 = box(704, 106, 268, 78, 'var(--ok)');
    o2.appendChild(svgText(718, 128, 'OUTCOME 2 · CITED REPLIES', { mono: true, size: 11.5, weight: 700, fill: 'var(--ok)' }));
    o2.appendChild(svgText(718, 150, '58 Draft Replies · 0 Doc Edits', { serif: true, size: 15.5, weight: 600, fill: 'var(--ink)' }));
    o2.appendChild(svgText(718, 170, '3-field intake + Supported/Not box', { size: 12, fill: 'var(--muted)' }));
    svg.appendChild(o2);

    return svg;
  }

  function renderAiReadiness() {
    var mount = document.getElementById('ai-readiness-mount');
    if (!mount) return;
    var tiles = [
      { cls: '', k: 'AI Index (llms.txt)', val: '404 Missing', note: '/llms.txt and /llms-full.txt return HTTP 404, leaving AI tools without a map.', std: '2026 Std: llms.txt (Mintlify / ReadMe)' },
      { cls: '', k: 'Crawler Map (robots.txt)', val: 'Staging Leak', note: 'Live robots.txt points crawlers to zebra-stage.github.io instead of production.', std: 'Fix: Auto-generate in CI' },
      { cls: '', k: 'Sitemap Coverage', val: '4 / 58 (7%)', note: 'sitemap.xml skips 54 portals and indexes /test.html (“utiltiescomp”).', std: 'Fix: Full 58-portal sitemap' },
      { cls: '', k: 'Live Build Integrity', val: '16 Portals Broken', note: '182 Mobile Computer pages (217 site-wide) ship raw git conflicts; 103 crash JS.', std: 'Fix: 1 pre-publish CI gate' },
      { cls: 'is-warn', k: 'Live Forum Resolution', val: '62 / 6,000+', note: '~1% accepted solutions on developer.zebra.com; 64.8% omit OS/device/SDK.', std: 'Fix: 3-field intake + 58 replies' }
    ];
    mount.replaceChildren(
      el('div', { className: 'global-funnel-wrap' }, buildGlobalFunnelSvg()),
      el('div', { className: 'readiness-grid' }, tiles.map(function (t) {
        return el('article', { className: 'readiness-tile ' + t.cls },
          el('span', { className: 'readiness-kicker', text: t.k }),
          el('strong', { className: 'readiness-val', text: t.val }),
          el('p', { className: 'readiness-note', text: t.note }),
          el('span', { className: 'readiness-std', text: t.std })
        );
      }))
    );
  }

  function renderVocabGap() {
    var mount = document.getElementById('vocab-gap-mount');
    if (!mount) return;
    var bars = [
      { label: 'Remap scan key → omit “KeyMappingMgr” / “StageNow” (26/26)', pct: 100, cls: '', sub: '26 of 26 hardware-key posts omit Zebra’s tool name even though the guide exists.' },
      { label: 'Serial / MAC / IMEI → omit “OEMinfo” / “AccessMgr” (28/35)', pct: 80, cls: '', sub: '28 of 35 posts search “serial number Android 11+” instead of OEMinfo.' },
      { label: 'Mobile Computing posts omitting device, OS, or SDK (586/905)', pct: 64.8, cls: 'is-warn', sub: '586 of 905 threads need version confirmation before guessing an answer.' },
      { label: 'Live sendBroadcast() pages missing Android 14 note (68/69)', pct: 98.6, cls: 'is-fix', sub: '68 of 69 live pages teach plain sendBroadcast() despite DW 15’s warning.' }
    ];
    // Use crisp SVG bars instead of inline style="" for strict CSP hygiene!
    var svgBarList = el('div', { className: 'vocab-bar-list' }, bars.map(function (b) {
      var fillCol = b.cls === 'is-warn' ? 'var(--warn)' : (b.cls === 'is-fix' ? 'var(--fix)' : 'var(--danger)');
      var svg = svgEl('svg', { viewBox: '0 0 300 12', preserveAspectRatio: 'none', className: 'hbar-track', 'aria-hidden': 'true' });
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 300, height: 12, rx: 4, fill: 'var(--track)' }));
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: Math.round((b.pct / 100) * 300), height: 12, rx: 4, fill: fillCol }));
      return el('div', { className: 'vocab-row' },
        el('div', { className: 'vocab-row-head' },
          el('span', { text: b.label }),
          el('span', { className: 'vocab-pct', text: b.pct + '%' })
        ),
        svg,
        el('span', { className: 'vocab-sub', text: b.sub })
      );
    }));
    var stacks = el('div', { className: 'stack-tiles' },
      el('div', { className: 'stack-tile is-danger' }, el('strong', { text: '271 (29.9%)' }), el('span', { text: 'Capability Boundaries (“Not Supported”)' }), el('small', { text: 'Xamarin EOL→MAUI (122), WinCE (53), Flutter/RN/Cordova (50), security bypass (46), non-Zebra/iOS (35). Add a Supported vs. Not Supported box.' })),
      el('div', { className: 'stack-tile is-fix' }, el('strong', { text: '209 (23.1%)' }), el('span', { text: 'MDM & Enterprise Deployment Handoff' }), el('small', { text: 'Deploying StageNow XML, OEMConfig, and LifeGuard OTA through Intune, SOTI MobiControl, and Workspace ONE (461 portal-wide).' })),
      el('div', { className: 'stack-tile is-warn' }, el('strong', { text: '151 (16.7%)' }), el('span', { text: 'Day-0 Build & Packaging Breakage' }), el('small', { text: 'NuGet, Gradle/Maven, deprecated JCenter, and Android 11 to 15 <queries> manifest failures before calling an API (303 portal-wide).' })),
      el('div', { className: 'stack-tile' }, el('strong', { text: '92 / 74' }), el('span', { text: 'Android 11 to 15 & Kiosk Lock-Down' }), el('small', { text: 'Scoped storage, Serial/MAC blocks (92), and EHS/Enterprise Browser autostart & reboot persistence (74).' }))
    );
    mount.replaceChildren(el('div', { className: 'vocab-grid' }, svgBarList, stacks));
  }

  // ==================== Tab 1: Portal Bars, Two-Outcome Sankey, 3 Visual Schematics, 6 Pattern Blueprints ====================
  function renderPortalHealthBars() {
    var mount = document.getElementById('tab1-portal-bars');
    if (!mount) return;
    var rows = getPortalRows().filter(function (r) {
      if (portalPrefs.scope === 'all') return true;
      return !OTHER_ORG_SLUGS[r.slug];
    });
    var maxPages = Math.max.apply(null, rows.map(function (r) { return r.conflictPages; }).concat([1]));
    mount.replaceChildren();
    var svgGrid = el('div', { className: 'portal-bars' });
    rows.forEach(function (r) {
      var displayName = OTHER_ORG_SLUGS[r.slug] ? (r.product + ' · Other Org') : r.product;
      var btn = el('button', {
        type: 'button',
        className: 'hbar-row',
        'aria-label': displayName + ': ' + (r.clean ? '0 conflicts' : r.conflictPages + ' exact conflict pages, ' + r.markers + ' raw markers')
      });
      var barSvg = svgEl('svg', { viewBox: '0 0 200 12', preserveAspectRatio: 'none', className: 'hbar-track', 'aria-hidden': 'true' });
      barSvg.appendChild(svgEl('rect', { x: 0, y: 0, width: 200, height: 12, rx: 3, fill: 'var(--track)' }));
      var valTxt;
      var valCls = 'hbar-val';
      if (r.conflictPages > 0) {
        var jsW = Math.round((r.jsPages / maxPages) * 200);
        var htmlW = Math.round(((r.conflictPages - r.jsPages) / maxPages) * 200);
        if (r.jsPages > 0) {
          barSvg.appendChild(svgEl('rect', { x: 0, y: 0, width: Math.max(6, jsW), height: 12, rx: 2, fill: 'var(--danger)' }));
        }
        if (r.conflictPages > r.jsPages) {
          barSvg.appendChild(svgEl('rect', { x: jsW > 0 ? jsW + 1 : 0, y: 0, width: Math.max(5, htmlW), height: 12, rx: 2, fill: 'var(--warn)' }));
        }
        valTxt = r.jsPages > 0
          ? (r.conflictPages + 'p · ' + r.jsPages + ' JS')
          : (r.conflictPages + 'p · ' + r.markers + ' mkrs');
        valCls += r.jsPages > 0 ? ' is-danger' : ' is-warn';
      } else {
        barSvg.appendChild(svgEl('rect', { x: 0, y: 0, width: 4, height: 12, rx: 2, fill: 'var(--ok)' }));
        valTxt = '0p · Clean ✓';
        valCls += ' is-ok';
      }
      btn.appendChild(el('span', { className: 'hbar-label', text: displayName }));
      btn.appendChild(barSvg);
      btn.appendChild(el('span', { className: valCls, text: valTxt }));
      btn.addEventListener('click', function () { jumpToTab('#live-techdocs-audit'); });
      svgGrid.appendChild(btn);
    });
    mount.appendChild(svgGrid);
  }

  function renderOutcomeFlowSankey() {
    var mount = document.getElementById('outcome-flow-mount');
    if (!mount) return;
    var W = 1020, H = 320;
    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      className: 'sankey-svg',
      role: 'img',
      'aria-label': 'Two-outcome evidence flow connecting 1,439 screened forum threads and 58 live TechDocs portals into systemic fixes and ready cited replies'
    });

    function ribbon(x1, y1a, y1b, x2, y2a, y2b, fill, opacity) {
      var mx = (x1 + x2) * 0.5;
      var d = [
        'M', x1, y1a,
        'C', mx, y1a, mx, y2a, x2, y2a,
        'L', x2, y2b,
        'C', mx, y2b, mx, y1b, x1, y1b,
        'Z'
      ].join(' ');
      return svgEl('path', { d: d, fill: fill, opacity: opacity });
    }

    function flowStroke(x1, y1, x2, y2, stroke) {
      var mx = (x1 + x2) * 0.5;
      var d = ['M', x1, y1, 'C', mx, y1, mx, y2, x2, y2].join(' ');
      return svgEl('path', { d: d, fill: 'none', stroke: stroke, 'stroke-width': 1.75, opacity: '0.78' });
    }

    // Smooth mineral-ink Sankey ribbons (Left inputs -> Center verification -> Right 2 outcomes)
    svg.appendChild(ribbon(256, 44, 122, 346, 86, 154, 'var(--fix)', '0.16'));
    svg.appendChild(flowStroke(256, 83, 346, 120, 'var(--fix)'));
    svg.appendChild(ribbon(256, 194, 272, 346, 164, 232, 'var(--danger)', '0.16'));
    svg.appendChild(flowStroke(256, 233, 346, 198, 'var(--danger)'));

    svg.appendChild(ribbon(558, 86, 156, 650, 36, 130, 'var(--danger)', '0.17'));
    svg.appendChild(flowStroke(558, 121, 650, 83, 'var(--danger)'));
    svg.appendChild(ribbon(558, 164, 234, 650, 188, 282, 'var(--ok)', '0.19'));
    svg.appendChild(flowStroke(558, 199, 650, 235, 'var(--ok)'));

    function cardBox(x, y, w, h, topColor, fillBg) {
      var g = svgEl('g');
      g.appendChild(svgEl('rect', { x: x, y: y, width: w, height: h, rx: 7, fill: fillBg || 'var(--elevated)', stroke: 'var(--line)', 'stroke-width': 1 }));
      g.appendChild(svgEl('rect', { x: x, y: y, width: w, height: 4, rx: 2, fill: topColor }));
      return g;
    }

    // Left Top: 2,935 Forum Threads (1,439 Screened · 905 Confirmed MC SW)
    var leftTop = cardBox(10, 20, 246, 126, 'var(--fix)');
    leftTop.appendChild(svgText(26, 46, 'INPUT 1 · DEVELOPER FORUM', { mono: true, size: 12, weight: 600, fill: 'var(--fix)' }));
    leftTop.appendChild(svgText(26, 72, '1,439 / 2,935 Threads', { serif: true, size: 17, weight: 600, fill: 'var(--ink)' }));
    leftTop.appendChild(svgText(26, 95, '905 confirmed MC SW (+51%)', { size: 13, weight: 600, fill: 'var(--body)' }));
    leftTop.appendChild(svgText(26, 115, '501 non-MC · 33 RFID · 14 live', { size: 12.5, fill: 'var(--muted)' }));
    leftTop.appendChild(svgText(26, 135, '80 to 100% vocab bias proven', { mono: true, size: 12, fill: 'var(--muted)' }));
    svg.appendChild(leftTop);

    // Left Bottom: 58 Live Portals (2,687 URLs / 2,274 Pages Linted)
    var leftBot = cardBox(10, 172, 246, 126, 'var(--danger)');
    leftBot.appendChild(svgText(26, 198, 'INPUT 2 · LIVE TECHDOCS', { mono: true, size: 12, weight: 600, fill: 'var(--danger)' }));
    leftBot.appendChild(svgText(26, 224, '58 Live Portals Swept', { serif: true, size: 17, weight: 600, fill: 'var(--ink)' }));
    leftBot.appendChild(svgText(26, 247, '2,274 live pages linted', { size: 13, weight: 600, fill: 'var(--body)' }));
    leftBot.appendChild(svgText(26, 267, '18 infected · 239 live 404s', { size: 12.5, fill: 'var(--muted)' }));
    leftBot.appendChild(svgText(26, 287, '603/2,274 flagged (26.5%)', { mono: true, size: 12, fill: 'var(--muted)' }));
    svg.appendChild(leftBot);

    // Center: Evidence Gate / Pattern Triage (generous 212px width)
    var center = cardBox(346, 68, 212, 184, 'var(--ink)');
    center.appendChild(svgText(452, 96, 'EVIDENCE GATE', { anchor: 'middle', mono: true, size: 12, weight: 700, fill: 'var(--muted)' }));
    center.appendChild(svgText(452, 124, 'Live Verification', { anchor: 'middle', serif: true, size: 17, weight: 600, fill: 'var(--ink)' }));
    center.appendChild(svgText(452, 146, '& Pattern Triage', { anchor: 'middle', serif: true, size: 17, weight: 600, fill: 'var(--ink)' }));
    center.appendChild(svgEl('line', { x1: 368, y1: 162, x2: 536, y2: 162, stroke: 'var(--line-subtle)', 'stroke-width': 1 }));
    center.appendChild(svgText(452, 186, '6 Root Patterns', { anchor: 'middle', size: 13, weight: 600, fill: 'var(--accent)' }));
    center.appendChild(svgText(452, 208, '10-Rule Site Linter', { anchor: 'middle', size: 12.5, fill: 'var(--body)' }));
    center.appendChild(svgText(452, 232, '0 guesses · 0 mock runs', { anchor: 'middle', mono: true, size: 12, fill: 'var(--muted)' }));
    svg.appendChild(center);

    // Right Top: Outcome 1 (Fix Systemic Gaps Once, 360px width)
    var out1 = cardBox(650, 16, 360, 136, 'var(--danger)');
    out1.appendChild(svgText(668, 42, 'OUTCOME 1 · FIX SYSTEMIC GAPS ONCE', { mono: true, size: 12, weight: 700, fill: 'var(--danger)' }));
    out1.appendChild(svgText(668, 68, '18 Portals · 217 Exact Pages', { serif: true, size: 17, weight: 600, fill: 'var(--ink)' }));
    out1.appendChild(svgText(668, 92, '5,377 markers · 103 mxJSON JS crashes', { size: 13, weight: 600, fill: 'var(--body)' }));
    out1.appendChild(svgText(668, 113, '124 #anchor pgs · 68/69 sendBroadcast()', { size: 12.5, fill: 'var(--muted)' }));
    out1.appendChild(svgText(668, 136, '70 EB re2x · 134 linked 404s · 30 EOL', { mono: true, size: 12, fill: 'var(--fix)' }));
    svg.appendChild(out1);

    // Right Bottom: Outcome 2 (Answer From Today's Docs, 360px width)
    var out2 = cardBox(650, 168, 360, 136, 'var(--ok)');
    out2.appendChild(svgText(668, 194, 'OUTCOME 2 · ANSWER & BRIDGE VOCAB', { mono: true, size: 12, weight: 700, fill: 'var(--ok)' }));
    out2.appendChild(svgText(668, 220, '58 Cited Replies · 0 Doc Edits', { serif: true, size: 17, weight: 600, fill: 'var(--ink)' }));
    out2.appendChild(svgText(668, 244, '39 curated + 19 Pass-2 AI drafts (0 WinCE)', { size: 13, weight: 600, fill: 'var(--body)' }));
    out2.appendChild(svgText(668, 265, 'Map symptom words → OEMinfo / MX / EKB', { size: 12.5, fill: 'var(--muted)' }));
    out2.appendChild(svgText(668, 288, '586/905 (64.8%) ask OS/SDK upfront', { mono: true, size: 12, fill: 'var(--warn)' }));
    svg.appendChild(out2);

    // Subtle directional chevrons along ribbons
    [
      { x: 301, y: 102, c: 'var(--fix)' },
      { x: 301, y: 215, c: 'var(--danger)' },
      { x: 604, y: 102, c: 'var(--danger)' },
      { x: 604, y: 217, c: 'var(--ok)' }
    ].forEach(function (ch) {
      svg.appendChild(svgEl('path', {
        d: 'M ' + (ch.x - 4) + ' ' + (ch.y - 5) + ' L ' + (ch.x + 3) + ' ' + ch.y + ' L ' + (ch.x - 4) + ' ' + (ch.y + 5),
        fill: 'none', stroke: ch.c, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }));
    });

    var btnFix = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Inspect Outcome 1 Fixes →' });
    btnFix.addEventListener('click', function () { jumpToTab('#live-techdocs-audit'); });
    var btnRep = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Inspect Outcome 2 Replies →' });
    btnRep.addEventListener('click', function () { explorerState.subtab = 'replies'; jumpToTab('#cases', renderExplorer); });

    mount.replaceChildren(
      el('p', { className: 'sankey-mobile-cue', text: 'Swipe diagram horizontally to view both outcomes →' }),
      el('div', { className: 'sankey-svg-wrap' }, svg),
      el('div', { className: 'sankey-footer' },
        el('p', { className: 'sankey-footer-note', text: 'Zero doc edits proposed where official pages already answer the question; every fix links to a live URL or archived quote.' }),
        el('div', { className: 'diff-meta-row' }, btnFix, btnRep)
      )
    );
  }

  function makeSvgStackedBar(segs, total, height, cls) {
    var h = height || 12;
    var wTotal = 300;
    var svg = svgEl('svg', { viewBox: '0 0 ' + wTotal + ' ' + h, width: '100%', height: String(h), preserveAspectRatio: 'none', class: cls || 'hbar-track', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: wTotal, height: h, rx: 3, fill: 'var(--track)' }));
    var x = 0;
    var den = Math.max(1, total);
    segs.forEach(function (s) {
      if (!s.val || s.val <= 0) return;
      var sw = Math.max(4, Math.round((s.val / den) * wTotal));
      if (x + sw > wTotal) sw = Math.max(0, wTotal - x);
      svg.appendChild(svgEl('rect', { x: x, y: 0, width: sw, height: h, rx: 2, fill: s.fill }));
      x += sw + 1;
    });
    return svg;
  }

  // Build crisp mineral-ink schematic SVGs for the 3 interactive Failure Micro-Demos
  function buildDemoSchematicSvg(key, isFixed) {
    var svg = svgEl('svg', { viewBox: '0 0 360 184', className: 'demo-svg', 'aria-hidden': 'true' });

    function nodeRect(x, y, w, h, fill, stroke, dash) {
      return svgEl('rect', {
        x: x, y: y, width: w, height: h, rx: 6,
        fill: fill, stroke: stroke, 'stroke-width': 1.5,
        'stroke-dasharray': dash || null
      });
    }
    function arrowDown(x, y1, y2, color) {
      var g = svgEl('g');
      g.appendChild(svgEl('line', { x1: x, y1: y1, x2: x, y2: y2 - 4, stroke: color, 'stroke-width': 1.8 }));
      g.appendChild(svgEl('path', { d: 'M ' + (x - 4.5) + ' ' + (y2 - 7) + ' L ' + x + ' ' + y2 + ' L ' + (x + 4.5) + ' ' + (y2 - 7), fill: 'none', stroke: color, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      return g;
    }

    if (key === 'mxjson') {
      // Two branch source boxes at top
      svg.appendChild(nodeRect(14, 10, 148, 36, 'var(--elevated)', 'var(--warn)'));
      svg.appendChild(svgText(88, 32, '2022 to 2023 HEAD', { anchor: 'middle', mono: true, size: 12.5, weight: 600, fill: 'var(--warn)' }));
      svg.appendChild(nodeRect(198, 10, 148, 36, 'var(--elevated)', 'var(--fix)'));
      svg.appendChild(svgText(272, 32, '2026 02dae315', { anchor: 'middle', mono: true, size: 12.5, weight: 600, fill: 'var(--fix)' }));

      if (!isFixed) {
        // Converging collision lines into red <script> box
        svg.appendChild(svgEl('path', { d: 'M 88 46 L 154 74 M 272 46 L 206 74', fill: 'none', stroke: 'var(--danger)', 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }));
        svg.appendChild(nodeRect(26, 72, 308, 46, 'var(--danger-soft)', 'var(--danger)', '5 3'));
        svg.appendChild(svgEl('circle', { cx: 48, cy: 95, r: 11, fill: 'var(--danger)' }));
        svg.appendChild(svgText(48, 99.5, '✕', { anchor: 'middle', size: 13, weight: 700, fill: 'var(--elevated)' }));
        svg.appendChild(svgText(68, 91, '<script> var mxJSON = <<<<<<<', { mono: true, size: 12, weight: 700, fill: 'var(--danger)' }));
        svg.appendChild(svgText(68, 109, '103 / 217 pages · 1,661 script markers', { size: 12, fill: 'var(--body)' }));
        svg.appendChild(arrowDown(180, 118, 138, 'var(--danger)'));
        svg.appendChild(nodeRect(44, 138, 272, 36, 'var(--elevated)', 'var(--danger)'));
        svg.appendChild(svgText(180, 160, 'SyntaxError · SmartDocs Filter Dead', { anchor: 'middle', size: 12.5, weight: 700, fill: 'var(--danger)' }));
      } else {
        // Clean CI gate shield
        svg.appendChild(svgEl('path', { d: 'M 88 46 L 154 72 M 272 46 L 206 72', fill: 'none', stroke: 'var(--ok)', 'stroke-width': 1.8 }));
        svg.appendChild(nodeRect(26, 72, 308, 46, 'var(--ok-soft)', 'var(--ok)'));
        svg.appendChild(svgEl('circle', { cx: 48, cy: 95, r: 11, fill: 'var(--ok)' }));
        svg.appendChild(svgText(48, 99.5, '✓', { anchor: 'middle', size: 13, weight: 700, fill: 'var(--elevated)' }));
        svg.appendChild(svgText(68, 91, 'CI Merge + JS Syntax Gate', { mono: true, size: 12.5, weight: 700, fill: 'var(--ok)' }));
        svg.appendChild(svgText(68, 109, 'Blocks conflict markers before publish', { size: 12, fill: 'var(--body)' }));
        svg.appendChild(arrowDown(180, 118, 138, 'var(--ok)'));
        svg.appendChild(nodeRect(44, 138, 272, 36, 'var(--elevated)', 'var(--ok)'));
        svg.appendChild(svgText(180, 160, 'Valid mxJSON · SmartDocs Filter Ready', { anchor: 'middle', size: 12.5, weight: 700, fill: 'var(--ok)' }));
      }
      return svg;
    }

    if (key === 'dwcfg') {
      if (!isFixed) {
        // Split spec table vs sample code with red mismatch bolt
        svg.appendChild(nodeRect(10, 14, 152, 92, 'var(--elevated)', 'var(--warn)'));
        svg.appendChild(svgText(22, 36, 'SPEC TABLE', { mono: true, size: 12, weight: 700, fill: 'var(--warn)' }));
        svg.appendChild(svgText(22, 58, 'GET_CONFIG', { mono: true, size: 12, weight: 600, fill: 'var(--ink)' }));
        svg.appendChild(svgText(22, 74, '_RESULT', { mono: true, size: 12, weight: 600, fill: 'var(--ink)' }));
        svg.appendChild(svgText(22, 94, 'Ordered warning', { size: 12, fill: 'var(--muted)' }));

        svg.appendChild(nodeRect(198, 14, 152, 92, 'var(--danger-soft)', 'var(--danger)', '4 3'));
        svg.appendChild(svgText(210, 36, 'SAMPLE CODE', { mono: true, size: 12, weight: 700, fill: 'var(--danger)' }));
        svg.appendChild(svgText(210, 58, 'RESULT_GET', { mono: true, size: 12, weight: 600, fill: 'var(--danger)' }));
        svg.appendChild(svgText(210, 74, '_CONFIG', { mono: true, size: 12, weight: 600, fill: 'var(--danger)' }));
        svg.appendChild(svgText(210, 94, '0/39 ordered', { mono: true, size: 12, weight: 600, fill: 'var(--danger)' }));

        // Center mismatch badge
        svg.appendChild(svgEl('line', { x1: 162, y1: 60, x2: 198, y2: 60, stroke: 'var(--danger)', 'stroke-width': 2 }));
        svg.appendChild(svgEl('circle', { cx: 180, cy: 60, r: 13, fill: 'var(--danger)' }));
        svg.appendChild(svgText(180, 64.5, '≠', { anchor: 'middle', size: 14, weight: 700, fill: 'var(--elevated)' }));

        // Bottom anchor break bar
        svg.appendChild(nodeRect(14, 128, 332, 44, 'var(--elevated)', 'var(--danger)'));
        svg.appendChild(svgText(180, 147, '16/41 broken #example · //TODO stub', { anchor: 'middle', mono: true, size: 12, weight: 600, fill: 'var(--danger)' }));
        svg.appendChild(svgText(180, 164, 'Copy-paste fails silently on Android 14+', { anchor: 'middle', size: 12, fill: 'var(--muted)' }));
      } else {
        // Unified single-source schema at top feeding aligned spec + sample + anchor
        svg.appendChild(nodeRect(36, 10, 288, 42, 'var(--fix-soft)', 'var(--fix)'));
        svg.appendChild(svgText(180, 35, 'Single-Source API Spec & Snippets', { anchor: 'middle', size: 13, weight: 700, fill: 'var(--fix)' }));

        svg.appendChild(svgEl('path', { d: 'M 120 52 L 88 78 M 240 52 L 272 78', fill: 'none', stroke: 'var(--ok)', 'stroke-width': 1.8 }));
        svg.appendChild(nodeRect(12, 78, 158, 48, 'var(--ok-soft)', 'var(--ok)'));
        svg.appendChild(svgText(91, 98, 'Spec Table ✓', { anchor: 'middle', size: 12.5, weight: 700, fill: 'var(--ok)' }));
        svg.appendChild(svgText(91, 116, 'RESULT_GET_CONFIG', { anchor: 'middle', mono: true, size: 12, fill: 'var(--ink)' }));

        svg.appendChild(nodeRect(190, 78, 158, 48, 'var(--ok-soft)', 'var(--ok)'));
        svg.appendChild(svgText(269, 98, 'Sample Code ✓', { anchor: 'middle', size: 12.5, weight: 700, fill: 'var(--ok)' }));
        svg.appendChild(svgText(269, 116, 'sendOrderedBroadcast', { anchor: 'middle', mono: true, size: 12, fill: 'var(--ink)' }));

        svg.appendChild(nodeRect(36, 138, 288, 36, 'var(--elevated)', 'var(--ok)'));
        svg.appendChild(svgText(180, 160, 'Synced keys · Working #examplecode ✓', { anchor: 'middle', size: 12.5, weight: 600, fill: 'var(--ok)' }));
      }
      return svg;
    }

    // Demo 3: EHS 2.8 Clean Control / Decision Gate
    svg.appendChild(nodeRect(44, 10, 272, 34, 'var(--elevated)', 'var(--fix)'));
    svg.appendChild(svgText(180, 31, isFixed ? 'Question · Exact Edition (EHS 2.8)' : 'Forum Question · No OS / SDK Stated', { anchor: 'middle', size: 12.5, weight: 600, fill: 'var(--ink)' }));
    svg.appendChild(arrowDown(180, 44, 62, isFixed ? 'var(--ok)' : 'var(--warn)'));

    // Decision diamond
    var dColor = isFixed ? 'var(--ok)' : 'var(--warn)';
    var dFill = isFixed ? 'var(--ok-soft)' : 'var(--warn-soft)';
    svg.appendChild(svgEl('polygon', { points: '180,62 308,92 180,122 52,92', fill: dFill, stroke: dColor, 'stroke-width': 1.6 }));
    svg.appendChild(svgText(180, 96, isFixed ? 'Guide Already Clear?' : 'Version Missing? (64.8%)', { anchor: 'middle', size: 12.5, weight: 700, fill: dColor }));
    svg.appendChild(arrowDown(180, 122, 140, dColor));

    if (!isFixed) {
      svg.appendChild(nodeRect(24, 140, 312, 34, 'var(--warn-soft)', 'var(--warn)'));
      svg.appendChild(svgText(180, 161, 'Ask OS / Device / SDK First · Hold Edit', { anchor: 'middle', size: 12.5, weight: 700, fill: 'var(--warn)' }));
    } else {
      svg.appendChild(nodeRect(24, 140, 312, 34, 'var(--ok-soft)', 'var(--ok)'));
      svg.appendChild(svgText(180, 161, 'Cite Directly · Leave Guide Untouched ✓', { anchor: 'middle', size: 12.5, weight: 700, fill: 'var(--ok)' }));
    }
    return svg;
  }

  function renderMicroDemos() {
    var mount = document.getElementById('micro-demos-mount');
    if (!mount) return;
    var specs = [
      {
        key: 'mxjson',
        title: 'StageNow mxJSON JS Crash',
        aLabel: 'Current Live State',
        bLabel: 'After Merge Gate',
        capBroken: 'Live on 103 of 217 conflict pages across 18 infected portals (verified SyntaxError in Chromium).',
        capFixed: 'One pre-publish CI gate clears all 18 portals (217 exact pages, 5,377 raw markers, 28 <head> breaks) permanently.'
      },
      {
        key: 'dwcfg',
        title: 'Site-Wide API & Anchor Drift',
        aLabel: 'Current Live State',
        bLabel: 'Fixed Single Source',
        capBroken: '68 of 69 live sendBroadcast() pages omit sendOrderedBroadcast(), and 124 live pages carry 194 broken internal #anchors.',
        capFixed: 'Single-source schema generation keeps spec tables, code samples, and anchor IDs synchronized across all 58 portals.'
      },
      {
        key: 'ehs',
        title: 'Vocabulary & Intake Gate',
        aLabel: 'Ask Version First',
        bLabel: 'Clean Control',
        capBroken: '586 of 905 (64.8%) Mobile Computing posts omit version; 80% asking for Serial/MAC never name OEMinfo & 100% asking for scan keys never name KeyMappingMgr.',
        capFixed: 'Proves editorial restraint: 14 of 54 deep-reviewed guides already answer the question and need zero edits (58 cited replies ready).'
      }
    ];

    mount.replaceChildren();
    specs.forEach(function (sp) {
      var isFixed = demoStates[sp.key] === 'fixed' || demoStates[sp.key] === 'clear';
      var b1 = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(!isFixed), text: sp.aLabel });
      var b2 = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(isFixed), text: sp.bLabel });
      b1.addEventListener('click', function () { demoStates[sp.key] = 'broken'; renderMicroDemos(); });
      b2.addEventListener('click', function () { demoStates[sp.key] = 'fixed'; renderMicroDemos(); });

      mount.appendChild(el('article', { className: 'demo-card ' + (isFixed ? 'is-fixed' : 'is-broken') },
        el('h3', { text: sp.title }),
        el('div', { className: 'seg-group', role: 'group', 'aria-label': sp.title + ' state toggle' }, b1, b2),
        el('div', { className: 'demo-svg-stage' }, buildDemoSchematicSvg(sp.key, isFixed)),
        el('p', { className: 'demo-caption', text: isFixed ? sp.capFixed : sp.capBroken })
      ));
    });
  }

  // Editorial Before -> Fix schematic SVG inside each of the 7 Pattern Blueprint cards (>= 12px labels, generous breathing room!)
  function buildPatternSchematicSvg(badTop, badSub, goodTop, goodSub, badTone) {
    var svg = svgEl('svg', { viewBox: '0 0 376 68', className: 'pcard-svg', 'aria-hidden': 'true' });
    var bStroke = badTone === 'danger' ? 'var(--danger)' : (badTone === 'fix' ? 'var(--fix)' : (badTone === 'violet' ? 'var(--violet)' : 'var(--warn)'));
    var bFill = badTone === 'danger' ? 'var(--danger-soft)' : (badTone === 'fix' ? 'var(--fix-soft)' : (badTone === 'violet' ? 'var(--violet-soft)' : 'var(--warn-soft)'));

    var badSize = String(badTop || '').length > 17 ? 10.4 : 12;
    var goodSize = String(goodTop || '').length > 17 ? 10.4 : 12;
    var badSubSize = String(badSub || '').length > 22 ? 11 : 12;
    var goodSubSize = String(goodSub || '').length > 22 ? 11 : 12;

    // Before box (164px wide)
    svg.appendChild(svgEl('rect', { x: 2, y: 5, width: 164, height: 58, rx: 5, fill: bFill, stroke: bStroke, 'stroke-width': 1.3, 'stroke-dasharray': '4 2.5' }));
    svg.appendChild(svgText(14, 27, badTop, { mono: true, size: badSize, weight: 700, fill: bStroke }));
    svg.appendChild(svgText(14, 48, badSub, { size: badSubSize, fill: 'var(--body)' }));

    // Center arrow bridge
    svg.appendChild(svgEl('line', { x1: 173, y1: 34, x2: 201, y2: 34, stroke: 'var(--ink)', 'stroke-width': 1.8 }));
    svg.appendChild(svgEl('path', { d: 'M 196 28 L 203 34 L 196 40', fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));

    // Fix box (164px wide)
    svg.appendChild(svgEl('rect', { x: 210, y: 5, width: 164, height: 58, rx: 5, fill: 'var(--ok-soft)', stroke: 'var(--ok)', 'stroke-width': 1.4 }));
    svg.appendChild(svgText(222, 27, goodTop, { mono: true, size: goodSize, weight: 700, fill: 'var(--ok)' }));
    svg.appendChild(svgText(222, 48, goodSub, { size: goodSubSize, fill: 'var(--body)' }));

    return svg;
  }

  function renderSystemicCards() {
    var mount = document.getElementById('systemic-patterns-mount');
    if (!mount) return;
    var cards = [
      { tone: 'is-danger', pill: 'is-danger', badTone: 'danger', owner: 'Pillar A · Publishing CI', title: '1. Live Git Merge Conflicts & JS Crashes', badTop: '16 Portals · 182 Pgs', badSub: '103 JS crashes · 14 <head>', goodTop: '1 Pre-Publish Gate', goodSub: 'Blocks markers + JS ✓', stat: 'All 103 JS crashes & 14 Mobile Computer <head> breaks (28 site-wide)', act: function () { jumpToTab('#live-techdocs-audit'); } },
      { tone: 'is-danger', pill: 'is-danger', badTone: 'danger', owner: 'Pillar A · AI Readability', title: '2. AI-Invisible Crawl, Links & 404 Rot', badTop: 'llms.txt 404', badSub: '134 linked 404s · 4/58', goodTop: 'llms.txt + Link CI', goodSub: '58/58 clean AI index ✓', stat: 'robots.txt leaks staging host; 124 broken-#anchor pages', act: function () { jumpToTab('#live-techdocs-audit'); } },
      { tone: 'is-fix', pill: 'is-fix', badTone: 'fix', owner: 'Pillar B · SDK & Writers', title: '3. Spec Tables Contradict Code Samples', badTop: '68/69 Broadcast', badSub: '70 EB · key drift', goodTop: '1-Source Schema', goodSub: 'Synced code + tables ✓', stat: '98.6% of sendBroadcast() pages omit sendOrderedBroadcast()', act: function () { jumpToTab('#live-techdocs-audit'); } },
      { tone: 'is-ok', pill: 'is-ok', badTone: 'warn', owner: 'Pillar B · Task Templates', title: '4. Open-Loop Guides & Day-0 Build Breakage', badTop: '151 Build · 30 EOL', badSub: '16.7% NuGet/Gradle/jcenter', goodTop: 'Verify + Build Matrix', goodSub: 'RESULT_INFO + CI deps ✓', stat: '19/54 deep verify gaps · 151/905 (16.7%) Day-0 build & packaging failures', act: function () { filterCasesByPattern('verification'); } },
      { tone: 'is-violet', pill: 'is-violet', badTone: 'violet', owner: 'Pillar C · Workflows & Vocab', title: '5. MDM Handoff, Edition & Vocabulary Gaps', badTop: '209 MDM · 80%+', badSub: '23.1% Intune/SOTI/WS1', goodTop: 'MDM + Symptom Map', goodSub: 'OEMConfig + OEMinfo ✓', stat: '209/905 (23.1%) MDM handoff · 80% serial & 100% scan-key omit Zebra names', act: function () { filterCasesByPattern('findability'); } },
      { tone: 'is-warn', pill: 'is-warn', badTone: 'warn', owner: 'Pillar C · Forum & Boundaries', title: '6. Missing Context & Capability Boundaries', badTop: '65% No Version', badSub: '271/905 unsupported asks', goodTop: 'Intake + Boundary Box', goodSub: '58 draft replies ready ✓', stat: '586/905 omit OS/SDK · 271/905 (30%) ask for unsupported stacks or tools', act: function () { explorerState.subtab = 'replies'; jumpToTab('#cases', renderExplorer); } }
    ];
    mount.replaceChildren();
    cards.forEach(function (c) {
      var btn = el('button', { type: 'button', className: 'btn-quiet btn-sm', text: 'Open →' });
      btn.addEventListener('click', c.act);
      mount.appendChild(el('article', { className: 'pcard ' + c.tone },
        el('div', { className: 'pcard-head' },
          el('span', { className: 'pill ' + c.pill, text: c.owner })
        ),
        el('h3', { text: c.title }),
        el('div', { className: 'pcard-blueprint' }, buildPatternSchematicSvg(c.badTop, c.badSub, c.goodTop, c.goodSub, c.badTone)),
        el('div', { className: 'pcard-foot' }, el('span', { text: c.stat }), btn)
      ));
    });
  }

  function renderCore54Bars(corpus) {
    var mount = document.getElementById('core54-bars-mount');
    if (!mount || !corpus) return;
    var rows = corpus.patterns || [];
    var maxT = Math.max.apply(null, rows.map(function (r) { return r.total; }).concat([1]));
    var wrap = el('div', { className: 'stack-bars-wide' });
    rows.forEach(function (p) {
      var btn = el('button', { type: 'button', className: 'hbar-row', 'aria-label': p.name + ': ' + p.total + ' of 54 threads' });
      var bar = makeSvgStackedBar([
        { val: p.outcomes.candidate_edit || 0, fill: 'var(--fix)' },
        { val: p.outcomes.keep_guide || 0, fill: 'var(--ok)' },
        { val: p.outcomes.needs_evidence || 0, fill: 'var(--warn)' },
        { val: p.outcomes.draft_note_fix || 0, fill: 'var(--neutral-ink)' }
      ], maxT, 14, 'hbar-track is-lg');
      btn.appendChild(el('span', { className: 'hbar-label', text: cleanPortalDisplayText(p.name) }));
      btn.appendChild(bar);
      btn.appendChild(el('span', { className: 'hbar-val', text: p.total + ' / 54' }));
      btn.addEventListener('click', function () { filterCasesByPattern(p.key); });
      wrap.appendChild(btn);
    });
    mount.replaceChildren(wrap);
  }

  function renderProductVolumeBars(summary, targetEl) {
    var mount = targetEl || document.getElementById('product-volume-bars-mount');
    if (!mount) return;
    var mat = (summary && summary.productPatternMatrix) || {};
    var rows = (mat.rows || []).slice().sort(function (a, b) { return b.total - a.total; });
    if (!rows.length) {
      mount.replaceChildren(el('p', { className: 'muted-note', text: 'Loading product breakdown…' }));
      return;
    }
    var maxT = Math.max.apply(null, rows.map(function (r) { return r.total; }).concat([1]));
    var wrap = el('div', { className: 'stack-bars-wide' });
    rows.forEach(function (r) {
      var miss = (r.patterns && r.patterns.insufficient_info) || 0;
      var rest = Math.max(0, r.total - miss);
      var btn = el('button', { type: 'button', className: 'hbar-row', 'aria-label': r.productFamily + ': ' + r.total + ' threads (' + miss + ' missing version)' });
      var bar = makeSvgStackedBar([
        { val: rest, fill: 'var(--fix)' },
        { val: miss, fill: 'var(--warn)' }
      ], maxT, 14, 'hbar-track is-lg');
      btn.appendChild(el('span', { className: 'hbar-label', text: cleanPortalDisplayText(r.productFamily) }));
      btn.appendChild(bar);
      btn.appendChild(el('span', { className: 'hbar-val', text: String(r.total) }));
      btn.addEventListener('click', function () {
        ensureCensusRows(function () {
          explorerState.subtab = 'cases';
          explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: true, historicalSO: false };
          explorerState.product = r.productFamily;
          jumpToTab('#cases', renderExplorer);
        });
      });
      wrap.appendChild(btn);
    });
    mount.replaceChildren(wrap);
  }

  function renderWriterChecks(corpus) {
    var grid = document.getElementById('writer-checks-grid');
    if (!grid || !corpus) return;
    grid.replaceChildren();
    (corpus.patterns || []).forEach(function (p) {
      var la = (typeof p.leaveAloneExample === 'object' && p.leaveAloneExample) || { title: '', why: String(p.leaveAloneExample || '') };
      var cleanName = cleanPortalDisplayText(p.name);
      var cleanShort = cleanPortalDisplayText(p.shortName);
      var cleanCheck = cleanPortalDisplayText(p.writerCheck);
      var cleanLaTitle = cleanPortalDisplayText(la.title);
      var cleanLaWhy = cleanPortalDisplayText(la.why);
      var cleanItems = (p.cmsChecklist || []).map(function (it) { return cleanPortalDisplayText(it); });
      var md = '## Writer Check: ' + cleanName + '\n' + cleanCheck + '\n' +
        cleanItems.map(function (it) { return '- [ ] ' + it; }).join('\n');
      var cp = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy Checklist' });
      cp.addEventListener('click', function () { copyText(md, 'Checklist copied', cp); });
      var vw = el('button', { type: 'button', className: 'btn-quiet btn-sm', text: 'View ' + p.total + ' cases →' });
      vw.addEventListener('click', function () { filterCasesByPattern(p.key); });
      grid.appendChild(el('article', { className: 'check-card', dataset: { pattern: p.key } },
        el('div', { className: 'check-card-head' },
          el('span', { className: 'pill is-neutral', text: cleanShort }),
          el('span', { className: 'mono', text: p.total + ' / 54' })
        ),
        el('h3', { text: cleanName }),
        el('p', { className: 'check-rule', text: cleanCheck }),
        el('p', { className: 'leave-alone' }, el('strong', { text: 'Leave alone: ' }), (cleanLaTitle ? cleanLaTitle + ': ' : '') + cleanLaWhy),
        el('ul', { className: 'checklist-items' }, cleanItems.map(function (it) { return el('li', { text: it }); })),
        el('div', { className: 'check-card-foot' }, cp, vw)
      ));
    });
  }

  // ==================== Tab 2: Priority Bubble Matrix, CI/SEO Banner, Collapsible Diffs ====================
  function renderPriorityBubbleChart(corpus) {
    var mount = document.getElementById('live-priority-bubble-mount');
    if (!mount) return;

    var W = 960, H = 340, pL = 68, pR = 24, pT = 34, pB = 46;
    function yForPages(pg) {
      return Math.round(pT + (1 - Math.log10(Math.max(1, pg)) / Math.log10(300)) * (H - pT - pB));
    }
    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      className: 'bubble-svg',
      role: 'img',
      'aria-label': 'Priority bubble matrix plotting affected pages on an exact log scale against engineering effort across live TechDocs findings'
    });

    [1, 10, 50, 100, 220].forEach(function (pg) {
      var y = yForPages(pg);
      svg.appendChild(svgEl('line', { x1: pL, y1: y, x2: W - pR, y2: y, stroke: 'var(--line-subtle)', 'stroke-width': 1 }));
      svg.appendChild(svgText(pL - 10, y + 4, pg + 'p', { anchor: 'end', mono: true, size: 12, fill: 'var(--muted)' }));
    });
    var midX = 548;
    svg.appendChild(svgEl('line', { x1: midX, y1: pT, x2: midX, y2: H - pB, stroke: 'var(--line)', 'stroke-dasharray': '4 5', 'stroke-width': 1.2 }));

    svg.appendChild(svgText(pL + (midX - pL) * 0.5, 19, 'LOWER EFFORT · CI GATE / WRITER PR', { anchor: 'middle', size: 12, weight: 700, fill: 'var(--ok)' }));
    svg.appendChild(svgText(midX + (W - pR - midX) * 0.5, 19, 'VERIFY CONTRACT · 15-MIN ENG CHECK', { anchor: 'middle', size: 12, weight: 700, fill: 'var(--warn)' }));
    svg.appendChild(svgText(pL + (W - pL - pR) * 0.5, H - 10, 'Effort to fix (left = ship this week · right = confirm runtime contract once)  |  Exact log10 Y-axis = pages affected', { anchor: 'middle', size: 12, weight: 500, fill: 'var(--muted)' }));

    // Every bubble's cy is computed directly from exact yForPages(pg) so visual height always matches the log Y-axis!
    var items = [
      { pg: 217, cx: 104, r: 19, fill: 'var(--danger)', text: 'Merge Gate (217 pgs)',         tx: 130, ty: yForPages(217) - 3,  anchor: 'start',  target: 'gate-banner-anchor' },
      { pg: 164, cx: 356, r: 16, fill: 'var(--ok)',     text: '134 Linked 404s + 30 EOL',     tx: 378, ty: yForPages(164) + 4,  anchor: 'start',  target: 'gate-banner-anchor' },
      { pg: 124, cx: 290, r: 15, fill: 'var(--fix)',    text: 'Broken #anchors (124)',        tx: 290, ty: yForPages(124) + 33, anchor: 'middle', target: 'dw15-sweep-anchor' },
      { pg: 70,  cx: 448, r: 13, fill: 'var(--fix)',    text: 'EB re2x Casing (70 pgs)',      tx: 448, ty: yForPages(70) + 29,  anchor: 'middle', target: 'live-finding-3', isDiff: true },
      { pg: 68,  cx: 144, r: 13, fill: 'var(--fix)',    text: 'sendBroadcast (68/69)',        tx: 144, ty: yForPages(68) + 29,  anchor: 'middle', target: 'dw15-sweep-anchor' },
      { pg: 10,  cx: 626, r: 12, fill: 'var(--warn)',   text: 'EB useNativeFonts (10 eds)',   tx: 646, ty: yForPages(10) + 4,   anchor: 'start',  target: 'eb-font-matrix-section', openDetails: true },
      { pg: 5,   cx: 604, r: 10, fill: 'var(--warn)',   text: 'DW15 Get Config + Status (5)', tx: 622, ty: yForPages(5) + 4,    anchor: 'start',  target: 'live-finding-4', isDiff: true },
      { pg: 3,   cx: 792, r: 9,  fill: 'var(--warn)',   text: 'Target URI (3)',               tx: 808, ty: yForPages(3) + 4,    anchor: 'start',  target: 'live-finding-1', isDiff: true }
    ];

    items.forEach(function (it) {
      var cy = yForPages(it.pg);
      var g = svgEl('g', { class: 'bubble-svg-node', tabindex: '0', role: 'button', 'aria-label': 'Jump to ' + it.text });
      g.appendChild(svgEl('circle', { cx: it.cx, cy: cy, r: it.r, fill: it.fill, opacity: '0.9', stroke: 'var(--elevated)', 'stroke-width': 2 }));
      g.appendChild(svgText(it.tx, it.ty, it.text, { anchor: it.anchor, size: 12.2, weight: 600, fill: 'var(--ink)' }));
      var go = function () {
        if (it.isDiff && liveDiffFilter !== 'all' && corpus) {
          liveDiffFilter = 'all';
          renderLiveDiffs(corpus);
        }
        var target = document.getElementById(it.target);
        if (target) {
          if (it.openDetails && target.tagName === 'DETAILS') target.open = true;
          if (target.tagName === 'DETAILS' && target.classList.contains('sarif-row')) target.open = true;
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      };
      g.addEventListener('click', go);
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
      svg.appendChild(g);
    });

    mount.replaceChildren(
      el('div', { className: 'viz-head' },
        el('h2', { text: 'Priority Matrix: Affected pages (exact log scale) vs. effort' }),
        el('span', { className: 'viz-sub', text: 'Click any bubble to jump straight to its fix' })
      ),
      el('p', { className: 'bubble-mobile-cue', text: 'Swipe matrix horizontally to view all priorities →' }),
      el('div', { className: 'bubble-svg-wrap' }, svg),
      el('div', { className: 'legend-inline' },
        el('span', null, el('i', { className: 'ldot is-danger' }), 'P0 Merge / JS Crash (217 pgs · 18 portals · 5,377m)'),
        el('span', null, el('i', { className: 'ldot is-ok' }), '134 Linked 404s + 30 EOL Prereqs (164 total)'),
        el('span', null, el('i', { className: 'ldot is-fix' }), 'Writer / SDK PR (124 #anchors · 70 EB re2x · 68/69 sendBroadcast)'),
        el('span', null, el('i', { className: 'ldot is-warn' }), 'Needs Eng Check (EB useNativeFonts · DW15 Get Config · Target URI)')
      )
    );
  }

  function renderCiAndSeoBanner() {
    var mount = document.getElementById('gate-banner-mount');
    if (!mount) return;
    var ciCmd = [
      'dir=_site',
      '[ -d "$dir" ] || { echo "ERROR: missing $dir" >&2; exit 2; }',
      'hits=$(find "$dir" -type f \\( -name "*.html" -o -name "*.js" -o -name "*.xml" -o -name "*.md" \\) \\',
      '  -exec grep -EInH "<<<<<<<|>>>>>>>|&lt;&lt;&lt;&lt;&lt;&lt;&lt;" {} + 2>/dev/null | head -n 40 || true)',
      'if [ -n "$hits" ]; then echo "BLOCKED: conflict markers found"; echo "$hits"; exit 1; fi',
      'echo "OK: 0 conflict markers in $dir"'
    ].join('\n');
    var copyBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy Merge-Conflict Gate' });
    copyBtn.addEventListener('click', function () { copyText(ciCmd, 'Merge-conflict publish gate copied', copyBtn); });

    var portalTableBody = el('tbody');
    getPortalRows().filter(function (r) { return r.conflictPages > 0; }).forEach(function (r) {
      var impactPill = r.jsPages > 0
        ? el('span', { className: 'pill is-danger', text: r.jsPages + ' mxJSON JS crashes' })
        : (r.headPages > 0
          ? el('span', { className: 'pill is-warn', text: r.headPages + ' <head> + HTML conflict' })
          : el('span', { className: 'pill is-warn', text: 'HTML conflict' }));
      portalTableBody.appendChild(el('tr', null,
        el('td', { className: 'td-title', text: r.product }),
        el('td', { className: 'mono', text: String(r.conflictPages) }),
        el('td', { className: 'mono', text: r.markers.toLocaleString() }),
        el('td', null, impactPill),
        el('td', null, isSafeUrl(r.url) ? el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', text: 'Verify ↗' }) : 'N/A')
      ));
    });

    mount.replaceChildren(
      el('section', { className: 'gate-banner', id: 'gate-banner-anchor', 'aria-labelledby': 'gate-banner-title' },
        el('div', null,
          el('h3', { id: 'gate-banner-title', text: '1-Step P0 Fix: Block merge markers & broken inline JS in CI' }),
          el('p', { text: '18 infected portals across 58 crawled portals (217 exact live pages, 5,377 raw markers; newly catching /datawedge root, /lifeguard/search, /link-os/latest/demos, /zds/faq+/setup & 33 DCS pages) collide 2022 to 2023 HEAD with commit 02dae315. 103 pages crash inline var mxJSON (1,661 markers), 28 corrupt <head>, and 20 break HTML tables.' }),
          el('div', { className: 'diff-meta-row' }, copyBtn),
          el('details', { className: 'research-detail' },
            el('summary', null, el('span', { className: 'summary-title', text: 'View publish-gate script & complete 18-portal table' })),
            el('pre', { className: 'ci-gate-code', text: ciCmd }),
            el('div', { className: 'table-wrap' },
              el('table', { className: 'editorial-table' },
                el('thead', null, el('tr', null,
                  el('th', { text: 'Portal (58-portal sweep)' }),
                  el('th', { text: 'Exact pgs' }),
                  el('th', { text: 'Markers' }),
                  el('th', { text: 'Impact' }),
                  el('th', { text: 'Source' })
                )),
                portalTableBody
              )
            )
          )
        ),
        el('div', null,
          el('h3', { text: 'Full 58-Portal Linter, 404, Anchor & EOL Sweep' }),
          el('ul', { className: 'seo-list' },
            el('li', null, el('strong', { text: '10-rule live site lint. ' }), '603 / 2,274 unique live pages (26.5%) flagged in 10.7s (227 HIGH · 354 MED · 79 LOW).'),
            el('li', null, el('strong', { text: '124 broken-#anchor pages (194 jumps). ' }), 'Includes ', el('code', { text: 'ai-datacapture#textdetecdtion' }), ', ', el('code', { text: 'identityguardian#shareddevicesd' }), ', deviceguardian (15), rxlogger (15), lifeguard/faq (3/3), and DW15 (20).'),
            el('li', null, el('strong', { text: '239 live HTTP 404s (134 actively linked). ' }), 'EHS and DeviceGuardian drop the leading / (', el('code', { text: 'mx/uimgr' }), ' returns 404); ', el('code', { text: 'emdk-for-xamarin/latest' }), ' links to 404 ', el('code', { text: '/nuget' }), ' and ', el('code', { text: '/maui' }), '.'),
            el('li', null, el('strong', { text: '68 of 69 sendBroadcast() pages (98.6%) ' }), 'omit Android 14+ ', el('code', { text: 'sendOrderedBroadcast()' }), ' guidance, alongside 70 EB re2x casing bugs.'),
            el('li', null, el('strong', { text: '30 live EOL prereq pages. ' }), 'Win 7/XP (16), VS 2012 to 2019 (13), JDK 8 and AS 1 to 3 (4), macOS Yosemite (2), and ', el('code', { text: 'jcenter()' }), ' (2).'),
            el('li', null, el('strong', { text: 'robots.txt and page titles. ' }), 'Sitemap points to ', el('code', { text: 'zebra-stage.github.io' }), '; ', el('code', { text: '/lifeguard/' }), ' says "Zebra Data Service"; ', el('code', { text: '/test.html' }), ' is indexed.')
          )
        )
      )
    );
  }

  function renderLiveDiffs(corpus) {
    var filterBar = document.getElementById('live-diffs-filter-bar');
    var all = (corpus && corpus.liveFindings) || [];
    if (filterBar) {
      filterBar.replaceChildren();
      var nCopy = all.filter(function (f) { return !f.engConfirmNeeded && f.number !== 9; }).length;
      var nEng = all.filter(function (f) { return !!f.engConfirmNeeded; }).length;
      var nLink = all.filter(function (f) { return f.number === 9; }).length;
      [
        { k: 'all', lbl: 'All (' + all.length + ')' },
        { k: 'copy', lbl: 'Writer PR Ready (' + nCopy + ')' },
        { k: 'eng', lbl: 'Needs Eng Check (' + nEng + ')' },
        { k: 'link', lbl: 'Links & Banners (' + nLink + ')' }
      ].forEach(function (sp) {
        var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(liveDiffFilter === sp.k), text: sp.lbl });
        b.addEventListener('click', function () { liveDiffFilter = sp.k; renderLiveDiffs(corpus); });
        filterBar.appendChild(b);
      });
    }

    var filtered = all.filter(function (lf) {
      if (liveDiffFilter === 'copy') return !lf.engConfirmNeeded && lf.number !== 9;
      if (liveDiffFilter === 'eng') return !!lf.engConfirmNeeded;
      if (liveDiffFilter === 'link') return lf.number === 9;
      return true;
    });

    var list = document.getElementById('live-diffs-list');
    if (list) {
      list.replaceChildren();
      filtered.forEach(function (lf, idx) {
        var diffObj = lf.diff || {};
        var contentBox = el('div', { className: 'diff-content' });
        parseMarkedDiff(diffObj.marked || '', contentBox);

        var modeBtns = {};
        function setMode(mode) {
          ['marked', 'clean', 'original'].forEach(function (m) {
            if (modeBtns[m]) modeBtns[m].setAttribute('aria-pressed', String(m === mode));
          });
          if (mode === 'marked') parseMarkedDiff(diffObj.marked || '', contentBox);
          else if (mode === 'clean') contentBox.textContent = cleanText(diffObj.clean || '');
          else contentBox.textContent = cleanText(diffObj.original || '');
        }
        var seg = el('div', { className: 'seg-group', role: 'group', 'aria-label': 'Diff mode' });
        [{ k: 'marked', lbl: 'Marked' }, { k: 'clean', lbl: 'Clean' }, { k: 'original', lbl: 'Original' }].forEach(function (sp) {
          var b = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(sp.k === 'marked'), text: sp.lbl });
          b.addEventListener('click', function () { setMode(sp.k); });
          modeBtns[sp.k] = b;
          seg.appendChild(b);
        });

        var patchMd = [
          '### ' + cleanPortalDisplayText(lf.title),
          'Product: ' + cleanPortalDisplayText(lf.product) + ' | Editions: ' + cleanPortalDisplayText(lf.editions),
          'Affected pages: ' + lf.affectedCount,
          '',
          '- Original: ' + cleanText(diffObj.original || ''),
          '+ Proposed: ' + cleanText(diffObj.clean || ''),
          '',
          'Action: ' + cleanText(lf.recommendedAction),
          (lf.links && lf.links[0] ? 'Source: ' + lf.links[0].url : '')
        ].join('\n');
        var cpBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy PR Patch' });
        cpBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          copyText(patchMd, 'PR patch copied', cpBtn);
        });

        var toneCls = lf.engConfirmNeeded ? 'is-warn' : (lf.number === 9 ? 'is-ok' : 'is-fix');
        var pillLbl = lf.engConfirmNeeded ? 'Verify w/ Eng' : (lf.number === 9 ? 'Link Pinning' : 'Writer PR');
        var pagesLbl = lf.affectedCount > 1 ? ('Saves ' + lf.affectedCount + ' pgs') : '1 pg';

        var linksDiv = el('div', { className: 'diff-links' });
        (lf.links || []).forEach(function (lnk) {
          if (!isSafeUrl(lnk.url)) return;
          linksDiv.appendChild(el('a', {
            href: lnk.url,
            target: lnk.url.indexOf('https://') === 0 ? '_blank' : null,
            rel: lnk.url.indexOf('https://') === 0 ? 'noopener noreferrer' : null,
            text: cleanPortalDisplayText(lnk.label) + (lnk.url.indexOf('https://') === 0 ? ' ↗' : '')
          }));
        });

        list.appendChild(el('details', { className: 'sarif-row ' + toneCls, id: lf.id, open: idx === 0 },
          el('summary', null,
            el('span', { className: 'pill ' + toneCls, text: pillLbl }),
            el('div', null,
              el('div', { className: 'sarif-title', text: cleanText(lf.title) }),
              el('div', { className: 'sarif-sub', text: cleanPortalDisplayText(lf.product) + ' · ' + cleanPortalDisplayText(lf.editions) })
            ),
            el('span', { className: 'pill is-neutral sarif-meta-end', text: pagesLbl }),
            cpBtn
          ),
          el('div', { className: 'sarif-body' },
            el('div', { className: 'sarif-left' },
              el('p', { text: cleanText(lf.observed) }),
              el('p', null, el('strong', { text: 'Action: ' }), cleanText(lf.recommendedAction)),
              linksDiv
            ),
            el('div', { className: 'diff-box' },
              el('div', { className: 'diff-toolbar' },
                el('span', { className: 'mono', text: cleanText(diffObj.section || 'Live wording') }),
                seg
              ),
              contentBox,
              diffObj.note ? el('p', { className: 'diff-note', text: cleanText(diffObj.note) }) : null
            )
          )
        ));
      });
    }

    var ebBody = document.getElementById('eb-font-tbody');
    if (ebBody) {
      ebBody.replaceChildren();
      (corpus.ebFontMatrix || []).forEach(function (r) {
        var isArc = r.liveState20261225 === 'ARCHIVE_STUB';
        ebBody.appendChild(el('tr', null,
          el('td', { className: 'mono', text: 'EB ' + cleanPortalDisplayText(r.edition) }),
          el('td', { text: cleanPortalDisplayText(r.scope) }),
          el('td', { text: cleanPortalDisplayText(r.descriptionValue1) }),
          el('td', { text: cleanPortalDisplayText(r.allowedListValue1) }),
          el('td', null, el('span', { className: 'pill ' + (isArc ? 'is-neutral' : 'is-warn'), text: isArc ? 'Archive redirect' : 'Live mismatch' })),
          el('td', null, isSafeUrl(r.docsUrl) ? el('a', { href: r.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }) : 'N/A')
        ));
      });
    }
    renderLinkHealthLedger(corpus, 'rechecked');
  }

  function renderLinkHealthLedger(corpus, mode) {
    var filters = document.getElementById('lh-filters');
    var tbody = document.getElementById('lh-tbody');
    if (!filters || !tbody) return;
    var core = (corpus.cases || []).filter(function (c) { return c.cohort === 'core54'; });
    filters.replaceChildren();
    [
      { k: 'rechecked', lbl: 'All checked (' + core.filter(function (c) { return !!c.liveCheckedAt; }).length + ')' },
      { k: 'archive', lbl: 'Archive redirect (' + core.filter(function (c) { return c.liveState20261225 === 'ARCHIVE_STUB' && !!c.liveArchiveRedirectTarget20261225; }).length + ')' },
      { k: '404', lbl: 'HTTP 404 (' + core.filter(function (c) { return c.liveHttp20261225 === 404 && !c.liveArchiveRedirectTarget20261225; }).length + ')' },
      { k: '403', lbl: 'Forum 403 WAF (' + core.filter(function (c) { return c.linkHealth && c.linkHealth.forumHttp === 403; }).length + ')' }
    ].forEach(function (sp) {
      var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(sp.k === mode), text: sp.lbl });
      b.addEventListener('click', function () { renderLinkHealthLedger(corpus, sp.k); });
      filters.appendChild(b);
    });
    var rows = core.filter(function (c) {
      if (mode === 'archive') return c.liveState20261225 === 'ARCHIVE_STUB' && !!c.liveArchiveRedirectTarget20261225;
      if (mode === '404') return c.liveHttp20261225 === 404 && !c.liveArchiveRedirectTarget20261225;
      if (mode === '403') return c.linkHealth && c.linkHealth.forumHttp === 403;
      return !!c.liveCheckedAt;
    });
    tbody.replaceChildren();
    rows.forEach(function (c) {
      var ls = linkStatusPill(c);
      var lh = c.linkHealth || {};
      tbody.appendChild(el('tr', null,
        el('td', { className: 'td-title', text: cleanText(c.title) }),
        el('td', { text: cleanPortalDisplayText(c.productFamily || c.product) }),
        el('td', null, el('span', { className: 'pill ' + (lh.docsHttp === 404 ? 'is-danger' : lh.docsHttp === 200 ? 'is-ok' : 'is-neutral'), text: lh.docsHttp ? 'HTTP ' + lh.docsHttp : 'Unchecked' })),
        el('td', null, el('span', { className: 'pill ' + ls.cls, text: ls.label })),
        el('td', null, isSafeUrl(c.docsUrl) ? el('a', { href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Docs ↗' }) : 'N/A')
      ));
    });
  }

  // ==================== Tab 3: Dual-Scale 599 MC SW / Core 54 Panorama + Linear Triage ====================
  function normalizeCensusRow(r) {
    var ed = r.editionStated ? cleanPortalDisplayText(String(r.editionStated)) : 'Unspecified';
    var fam = cleanPortalDisplayText(r.productFamily || 'Out of Scope');
    return {
      id: r.id,
      cohort: 'aiCensus',
      isAiScreened: true,
      title: cleanText(r.title || '(Untitled thread)'),
      forumUrl: r.forumUrl || '',
      docsUrl: r.matchedDocsUrl || '',
      matchedDocsTitle: cleanPortalDisplayText(r.matchedDocsTitle || ''),
      product: fam,
      productFamily: fam,
      edition: ed,
      patternKey: r.patternKey || 'insufficient_info',
      outcome: r.outcome || 'needs_evidence',
      verifiedPass2: r.verifiedPass2,
      downgradedReason: r.downgradedReason || null,
      plainCause: cleanText(r.plainCause || ''),
      suggestedAction: cleanText(r.suggestedAction || ''),
      replyDraft: r.replyDraft || null,
      replyMeta: r.replyDraft ? {
        needsVersionPrompt: ed === 'Unspecified',
        targetAnchor: r.matchedDocsTitle || null,
        isAiScreened: true,
        verifiedPass2: r.verifiedPass2 === true,
        nextStep: 'AI-screened Pass-2 checked draft (awaiting human review). Confirm product version before posting.'
      } : null
    };
  }

  function getMergedCases(corpus) {
    var out = [], seenIds = Object.create(null), seenUrls = Object.create(null);
    (corpus.cases || []).forEach(function (c) {
      if (c.id) seenIds[c.id] = true;
      var cu = canonForumUrl(c.forumUrl);
      if (cu) seenUrls[cu] = true;
      out.push(c);
    });
    if (Array.isArray(censusRows)) {
      censusRows.forEach(function (r) {
        if (r.id && seenIds[r.id]) return;
        var cu = canonForumUrl(r.forumUrl);
        if (cu && seenUrls[cu]) return;
        if (r.id) seenIds[r.id] = true;
        if (cu) seenUrls[cu] = true;
        out.push(r);
      });
    }
    return out;
  }

  function ensureCensusRows(onReady) {
    if (Array.isArray(censusRows)) { if (onReady) onReady(censusRows); return; }
    if (censusRowsPromise) { censusRowsPromise.then(function () { if (onReady) onReady(censusRows); }); return; }
    censusRowsError = null;
    censusRowsPromise = fetch('/document-reader/corpus-census-rows.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (payload) {
        censusRows = ((payload && Array.isArray(payload.rows)) ? payload.rows : []).map(normalizeCensusRow);
        censusRowsPromise = null;
        if (onReady) onReady(censusRows);
      })
      .catch(function (err) {
        censusRowsError = String((err && err.message) || err);
        censusRowsPromise = null;
        renderExplorer();
      });
  }

  function filterCasesByPattern(patternKey) {
    explorerState.subtab = 'cases';
    explorerState.cohorts.core54 = true;
    explorerState.pattern = patternKey;
    if (patternKey === 'insufficient_info') {
      explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: true, historicalSO: false };
      ensureCensusRows(function () { jumpToTab('#cases', renderExplorer); });
      return;
    }
    jumpToTab('#cases', renderExplorer);
  }

  function jumpToDiff(findingId) {
    jumpToTab('#live-techdocs-audit', function () {
      var target = document.getElementById(findingId);
      if (target) {
        if (target.tagName === 'DETAILS') target.open = true;
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }

  var SEARCH_STOPS = {
    how: 1, do: 1, does: 1, did: 1, i: 1, a: 1, an: 1, the: 1, to: 1, from: 1,
    is: 1, are: 1, was: 1, in: 1, on: 1, for: 1, of: 1, can: 1, my: 1, we: 1,
    our: 1, it: 1, with: 1, when: 1, why: 1, what: 1, should: 1, could: 1,
    need: 1, want: 1, please: 1, help: 1, using: 1, use: 1
  };

  function stemToken(w) {
    var s = String(w || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
    if (s.length < 5 || /\d/.test(s)) return s;
    if (/(removing|removal)$/.test(s)) return s.replace(/(removing|removal)$/, 'remov');
    if (s.indexOf('scanning') === 0) return 'scan';
    if (s.slice(-3) === 'ing' && s.length >= 6) return s.slice(0, -3);
    if (s.slice(-3) === 'ies' && s.length >= 5) return s.slice(0, -3) + 'y';
    if (s.slice(-2) === 'ed' && s.length >= 5) return s.slice(0, -2);
    if (s.slice(-1) === 's' && s.slice(-2) !== 'ss' && s.length >= 5) return s.slice(0, -1);
    return s;
  }

  function expandUrlSlugs(url) {
    if (!url) return '';
    var cleaned = String(url).replace(/^https?:\/\/[^/]+/i, '').replace(/[-_/#:?&=]+/g, ' ');
    var verCopy = cleaned.replace(/\b(\d+)\s+(\d+)\b/g, '$1.$2');
    return cleaned + ' ' + verCopy;
  }

  function buildCaseHaystack(c, fam) {
    var raw = [
      c.id, c.title, fam, c.product, c.edition, c.plainCause, c.suggestedAction,
      c.matchedDocsTitle, c.questionSummary, c.replyDraft,
      c.patternKey ? (PATTERN_LABEL[c.patternKey] || c.patternKey) : '',
      expandUrlSlugs(c.docsUrl),
      expandUrlSlugs(c.forumUrl)
    ].join(' ').toLowerCase();
    var norm = raw.replace(/wi-fi/g, 'wifi');
    var flat = norm.replace(/[^a-z0-9]/g, '');
    return { norm: norm, flat: flat };
  }

  function scoreSmartMatch(hayObj, queryRaw) {
    var q = String(queryRaw || '').trim().toLowerCase().replace(/wi-fi/g, 'wifi');
    if (!q) return 0;
    var rawTokens = q.split(/\s+/).map(function (t) { return t.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''); }).filter(function (t) { return t.length >= 2 || /\d/.test(t); });
    if (!rawTokens.length) return 0;
    var tokens = rawTokens;
    if (rawTokens.length >= 3) {
      var noStops = rawTokens.filter(function (t) { return !SEARCH_STOPS[t]; });
      if (noStops.length >= 2) tokens = noStops;
    }
    var hits = 0;
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      var stem = stemToken(tok);
      var matched = hayObj.norm.indexOf(tok) !== -1 || (stem && stem !== tok && hayObj.norm.indexOf(stem) !== -1);
      if (!matched && i + 1 < tokens.length) {
        var pair = (tok + tokens[i + 1]).replace(/[^a-z0-9]/g, '');
        if (pair.length >= 4 && hayObj.flat.indexOf(pair) !== -1) matched = true;
      }
      if (!matched && i > 0) {
        var prevPair = (tokens[i - 1] + tok).replace(/[^a-z0-9]/g, '');
        if (prevPair.length >= 4 && hayObj.flat.indexOf(prevPair) !== -1) matched = true;
      }
      if (matched) hits++;
    }
    var needed = tokens.length <= 3 ? tokens.length : Math.max(2, Math.ceil(tokens.length * 0.6));
    return hits >= needed ? hits : 0;
  }

  function getFilteredCases(corpus) {
    var q = explorerState.query.trim();
    var useUnified = !!explorerState.cohorts.aiCensus;
    var scored = [];
    var src = getMergedCases(corpus);
    for (var i = 0; i < src.length; i++) {
      var c = src[i];
      if (!explorerState.cohorts[c.cohort]) continue;
      if (explorerState.pattern !== 'all') {
        if (explorerState.pattern === 'unclassified') { if (c.patternKey) continue; }
        else if (c.patternKey !== explorerState.pattern) continue;
      }
      var fam = useUnified ? unifiedProductFamily(c) : (c.productFamily || c.product);
      if (explorerState.product !== 'all' && fam !== explorerState.product && (c.productFamily || c.product) !== explorerState.product) continue;
      if (q) {
        var sc = scoreSmartMatch(buildCaseHaystack(c, fam), q);
        if (!sc) continue;
        scored.push({ c: c, score: sc, idx: i });
      } else {
        scored.push({ c: c, score: 0, idx: i });
      }
    }
    if (q) {
      scored.sort(function (a, b) {
        return (b.score - a.score) || (a.idx - b.idx);
      });
    }
    return scored.map(function (item) { return item.c; });
  }

  function exportFilteredCsv(rows) {
    var headers = ['Case ID', 'Cohort', 'Title', 'Product', 'Edition', 'Pattern', 'Disposition', 'Cause', 'Live Status', 'Docs URL', 'Forum URL'];
    var lines = [headers.map(csvSafe).join(',')];
    rows.forEach(function (c) {
      lines.push([
        c.id, COHORT_LABEL[c.cohort] || c.cohort, cleanText(c.title),
        c.productFamily || c.product, c.edition || 'Unspecified',
        c.patternKey ? (PATTERN_LABEL[c.patternKey] || c.patternKey) : '',
        outcomeInfo(c.outcome).label, cleanText(c.plainCause || ''),
        linkStatusPill(c).label, c.docsUrl || '', c.forumUrl || ''
      ].map(csvSafe).join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'zebra-cases-' + rows.length + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Exported ' + rows.length + ' rows to CSV');
  }

  function buildCaseCard(c) {
    var oi = outcomeInfo(c.outcome);
    var ls = linkStatusPill(c);
    var fam = cleanPortalDisplayText(c.productFamily || c.product);
    var acts = el('div', { className: 'case-card-actions' });
    if (c.replyDraft) {
      var rBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy Reply' });
      rBtn.addEventListener('click', function () { copyText(humanizeReplyDraft(c), 'Draft reply copied', rBtn); });
      acts.appendChild(rBtn);
    }
    var cmpBtn = el('button', { type: 'button', className: 'btn-quiet btn-sm', text: 'Compare →' });
    cmpBtn.addEventListener('click', function () { openLightbox(c); });
    acts.appendChild(cmpBtn);

    return el('article', { className: 'case-card ' + oi.card },
      el('div', { className: 'diff-meta-row' },
        el('span', { className: 'pill ' + oi.pill, text: oi.label }),
        el('span', { className: 'pill is-neutral', text: fam }),
        c.isAiScreened ? el('span', { className: 'pill is-ai-screened', text: 'AI · Needs Sign-Off' }) : null,
        (!c.isAiScreened && ls.cls === 'is-danger') ? el('span', { className: 'pill is-danger', text: ls.label }) : null
      ),
      el('h4', { text: cleanText(c.title) }),
      el('p', { className: 'case-cause', text: cleanText(c.plainCause || c.questionSummary || '') }),
      el('div', { className: 'case-card-foot' },
        el('span', { className: 'case-id-mono', text: COHORT_LABEL[c.cohort] || c.cohort }),
        acts
      )
    );
  }

  function renderCasesResults(corpus, host, metaLine) {
    var rows = getFilteredCases(corpus);
    metaLine.textContent = rows.length + ' matching threads';
    host.replaceChildren();
    if (!rows.length) {
      var rst = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Reset filters' });
      rst.addEventListener('click', function () { explorerState.query = ''; explorerState.pattern = 'all'; explorerState.product = 'all'; renderExplorer(); });
      host.appendChild(el('div', { className: 'empty-filter-state' }, el('p', { className: 'muted-note', text: 'No threads match those filters.' }), rst));
      return;
    }

    if (explorerState.layout === 'table') {
      var theadTr = el('tr');
      [{ k: 'title', l: 'Question' }, { k: 'product', l: 'Product' }, { k: 'outcome', l: 'Disposition' }, { k: 'cohort', l: 'Pass' }, { k: null, l: 'Docs' }].forEach(function (col) {
        var th = el('th', { className: col.k ? 'is-sortable' : null, text: col.l });
        if (col.k) th.addEventListener('click', function () {
          if (explorerState.sortKey === col.k) explorerState.sortDir *= -1;
          else { explorerState.sortKey = col.k; explorerState.sortDir = 1; }
          renderCasesResults(corpus, host, metaLine);
        });
        theadTr.appendChild(th);
      });
      var cmpFn = function (a, b) {
        return String(a[explorerState.sortKey] || '').localeCompare(String(b[explorerState.sortKey] || '')) * explorerState.sortDir;
      };
      var sorted = typeof rows.toSorted === 'function' ? rows.toSorted(cmpFn) : rows.slice().sort(cmpFn);
      var slice = sorted.slice(0, explorerState.tableLimit || 150);
      var tbody = el('tbody');
      slice.forEach(function (c) {
        var oi = outcomeInfo(c.outcome);
        var ls = linkStatusPill(c);
        tbody.appendChild(el('tr', null,
          el('td', { className: 'td-title', text: cleanText(c.title) }),
          el('td', { text: cleanPortalDisplayText(c.productFamily || c.product) }),
          el('td', null, el('span', { className: 'pill ' + oi.pill, text: oi.label })),
          el('td', { className: 'mono', text: COHORT_LABEL[c.cohort] || c.cohort }),
          el('td', null, el('span', { className: 'pill ' + ls.cls, text: ls.label }))
        ));
      });
      host.appendChild(el('div', { className: 'table-wrap' }, el('table', { className: 'editorial-table' }, el('thead', null, theadTr), tbody)));
      return;
    }

    var vis = rows.slice(0, explorerState.cardsLimit || 18);
    host.appendChild(el('div', { className: 'cases-grid' }, vis.map(buildCaseCard)));
    if (rows.length > vis.length) {
      var more = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Show ' + Math.min(24, rows.length - vis.length) + ' more' });
      more.addEventListener('click', function () { explorerState.cardsLimit = (explorerState.cardsLimit || 18) + 24; renderCasesResults(corpus, host, metaLine); });
      host.appendChild(el('div', { className: 'btn-show-more-wrap' },
        el('span', { className: 'mono muted-note', text: 'Showing ' + vis.length + ' of ' + rows.length }),
        more
      ));
    }
  }

  function buildDualScalePanorama(isCore54, isCur225, isAllScreened, scopeSeg) {
    var mcMount = el('div');
    renderProductVolumeBars(censusSummary, mcMount);

    var totMc = (censusSummary && censusSummary.productPatternMatrix && censusSummary.productPatternMatrix.totalInScope) || 905;
    var totScreened = (censusSummary && censusSummary.reconciliation && censusSummary.reconciliation.combinedUniqueZebraThreads) || 1439;
    var missN = (censusSummary && censusSummary.passStats && censusSummary.passStats.missingVersionTotal) || 586;
    var missPct = (censusSummary && censusSummary.passStats && censusSummary.passStats.missingVersionPct) || 64.8;
    var statedN = Math.max(0, totMc - missN);

    var coreBar = makeSvgStackedBar([
      { val: 31, fill: 'var(--fix)' },
      { val: 14, fill: 'var(--ok)' },
      { val: 8, fill: 'var(--warn)' },
      { val: 1, fill: 'var(--neutral-ink)' }
    ], 54, 16, 'hbar-track is-lg');

    return el('section', { className: 'tab3-panorama', id: 'tab3-panorama', 'aria-label': 'Dual-scale corpus panorama' },
      el('div', { className: 'panorama-top' },
        el('div', null,
          el('h2', { text: 'Forum Thread Overview · ' + totMc + ' Mobile Computing Threads (' + totScreened.toLocaleString() + ' Screened of 2,935) + 54 Deep Diffs' })
        ),
        scopeSeg
      ),
      el('div', { className: 'panorama-grid' },
        el('div', { className: 'panorama-col' },
          el('div', { className: 'panorama-col-head' },
            el('h3', { text: 'All ' + totMc + ' Mobile Computing Threads by Product' }),
            el('span', { className: 'panorama-col-stat', text: missN + '/' + totMc + ' (' + missPct + '%) omit OS/SDK' })
          ),
          mcMount,
          el('div', { className: 'legend-inline' },
            el('span', null, el('i', { className: 'ldot is-fix' }), 'Version/details stated (' + statedN + ')'),
            el('span', null, el('i', { className: 'ldot is-warn' }), 'Missing OS/device/SDK (' + missN + ' · ' + missPct + '%)')
          )
        ),
        el('div', { className: 'panorama-col is-core' },
          el('div', { className: 'panorama-col-head' },
            el('h3', { text: 'Core 54 Deep-Reviewed Diffs' }),
            el('span', { className: 'panorama-col-stat', text: '31 + 14 + 8 + 1 = 54' })
          ),
          coreBar,
          el('div', { className: 'panorama-kpi-strip' },
            el('div', { className: 'panorama-kpi is-fix' }, el('strong', { text: '31' }), el('span', { text: 'Doc fix' })),
            el('div', { className: 'panorama-kpi is-ok' }, el('strong', { text: '14' }), el('span', { text: 'Already clear' })),
            el('div', { className: 'panorama-kpi is-warn' }, el('strong', { text: '8' }), el('span', { text: 'Needs info' })),
            el('div', { className: 'panorama-kpi is-neutral' }, el('strong', { text: '1' }), el('span', { text: 'Audit note' }))
          ),
          el('p', { className: 'muted-note', text: 'Full-portal reconciliation (2,935 threads): ' + totScreened.toLocaleString() + ' individually screened = ' + totMc + ' confirmed Mobile Computing threads (54 deep + 132 curated + 719 AI Wave 1+2) + 501 verified out-of-scope + 33 RFID controls. Vocabulary gap: 80% asking Serial/MAC omit OEMinfo; 100% asking scan keys omit KeyMappingMgr.' })
        )
      )
    );
  }

  function renderExplorer() {
    var corpus = currentCorpus;
    var root = document.getElementById('explorer-root');
    if (!corpus || !root) return;
    document.querySelectorAll('[data-subtab]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-subtab') === explorerState.subtab));
    });
    root.replaceChildren();

    if (explorerState.subtab === 'cases') {
      var isAll682 = !!explorerState.cohorts.aiCensus;
      var isCur225 = !isAll682 && !!explorerState.cohorts.pilot50;
      var isCore54 = !isAll682 && !isCur225;

      var scopeSeg = el('div', { className: 'seg-group', role: 'group', 'aria-label': 'Thread scope switch' });
      [
        { lbl: 'Core 54 Deep Diffs', active: isCore54, fn: function () { explorerState.cohorts = { core54: true, pilot50: false, title107: false, targeted7: false, harness9: false, aiCensus: false, historicalSO: false }; explorerState.cardsLimit = 18; renderExplorer(); } },
        { lbl: '225 Curated', active: isCur225, fn: function () { explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: false, historicalSO: false }; explorerState.cardsLimit = 18; renderExplorer(); } },
        { lbl: 'All 905 Mobile Computing', active: isAll682, fn: function () {
            explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: true, historicalSO: false };
            if (Array.isArray(censusRows)) renderExplorer();
            else { renderExplorer(); ensureCensusRows(renderExplorer); }
          } }
      ].forEach(function (s) {
        var b = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(s.active), text: s.lbl });
        b.addEventListener('click', s.fn);
        scopeSeg.appendChild(b);
      });

      // Upfront Dual-Scale Panorama (Full 599 MC SW / 682 + Core 54 side by side!)
      root.appendChild(buildDualScalePanorama(isCore54, isCur225, isAll682, scopeSeg));

      var search = el('input', { type: 'search', className: 'filter-search', placeholder: 'Search questions, products, or IDs…', 'aria-label': 'Search cases' });
      search.value = explorerState.query;
      var useUnified = !!explorerState.cohorts.aiCensus;
      var pSeen = Object.create(null), prods = [];
      getMergedCases(corpus).forEach(function (c) {
        var f = useUnified ? unifiedProductFamily(c) : (c.productFamily || c.product);
        if (!pSeen[f]) { pSeen[f] = true; prods.push(f); }
      });
      prods.sort();
      var prodSel = el('select', { className: 'filter-select', 'aria-label': 'Filter by product' },
        el('option', { value: 'all', text: 'All products' }),
        prods.map(function (p) { return el('option', { value: p, text: p }); })
      );
      prodSel.value = explorerState.product;

      var scopeSubset = getMergedCases(corpus).filter(function (c) { return !!explorerState.cohorts[c.cohort]; });
      var patCounts = Object.create(null);
      scopeSubset.forEach(function (c) { var pk = c.patternKey || 'none'; patCounts[pk] = (patCounts[pk] || 0) + 1; });

      var patPills = el('div', { className: 'filter-row' });
      [{ k: 'all', lbl: 'All (' + scopeSubset.length + ')' }].concat(
        (corpus.patterns || []).map(function (p) { return { k: p.key, lbl: cleanPortalDisplayText(p.shortName) + ' (' + (patCounts[p.key] || 0) + ')' }; })
      ).concat(
        explorerState.cohorts.aiCensus ? [{ k: 'insufficient_info', lbl: 'Needs info (' + (patCounts.insufficient_info || 0) + ')' }, { k: 'out_of_scope', lbl: 'Excluded (' + (patCounts.out_of_scope || 0) + ')' }] : []
      ).forEach(function (ps) {
        var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(explorerState.pattern === ps.k), text: ps.lbl });
        b.addEventListener('click', function () { explorerState.pattern = ps.k; renderExplorer(); });
        patPills.appendChild(b);
      });

      var viewToggle = el('div', { className: 'seg-group', role: 'group', 'aria-label': 'Layout view' });
      ['cards', 'table'].forEach(function (v) {
        var vb = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(explorerState.layout === v), text: v === 'cards' ? 'Cards' : 'Table' });
        vb.addEventListener('click', function () { explorerState.layout = v; renderExplorer(); });
        viewToggle.appendChild(vb);
      });

      var morePop = el('details', { className: 'more-filters-pop' },
        el('summary', { text: 'More filters' }),
        el('div', { className: 'pop-panel' },
          el('div', null, el('p', { className: 'sky-kicker', text: 'Pattern' }), patPills),
          el('div', null, el('p', { className: 'sky-kicker', text: 'View' }), viewToggle)
        )
      );

      var exportBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Export CSV' });
      exportBtn.addEventListener('click', function () { exportFilteredCsv(getFilteredCases(corpus)); });

      root.appendChild(el('div', { className: 'linear-bar' }, search, prodSel, morePop, exportBtn));

      // Active Scope Reconciliation (strictly preserves candidate_edit: 31 separate from draft_note_fix: 1)
      var cntFix = 0, cntClear = 0, cntInfo = 0, cntNote = 0, cntExcl = 0;
      var prodMap = Object.create(null);
      scopeSubset.forEach(function (c) {
        var b = outcomeInfo(c.outcome).bucket;
        if (b === 'fix') cntFix++;
        else if (b === 'clear') cntClear++;
        else if (b === 'note') cntNote++;
        else if (b === 'excluded') cntExcl++;
        else cntInfo++;

        var fam = useUnified ? unifiedProductFamily(c) : (c.productFamily || c.product);
        if (!prodMap[fam]) prodMap[fam] = { name: fam, fix: 0, clear: 0, info: 0, note: 0, excluded: 0, total: 0 };
        prodMap[fam][b]++;
        prodMap[fam].total++;
      });

      var allProds = Object.keys(prodMap).map(function (k) { return prodMap[k]; }).sort(function (a, b) { return b.total - a.total; });
      var prodSum = allProds.reduce(function (acc, p) { return acc + p.total; }, 0);
      var maxP = Math.max.apply(null, allProds.map(function (p) { return p.total; }).concat([1]));

      var pList = el('div', { className: 'stack-bars-wide' });
      allProds.forEach(function (pr) {
        var isSel = explorerState.product === pr.name;
        var rowBtn = el('div', { role: 'button', tabindex: '0', className: 'hbar-row', 'aria-label': 'Filter by ' + pr.name + ' (' + pr.total + ')' });
        var bar = makeSvgStackedBar([
          { val: pr.fix, fill: 'var(--fix)' },
          { val: pr.clear, fill: 'var(--ok)' },
          { val: pr.info, fill: 'var(--warn)' },
          { val: pr.note + pr.excluded, fill: 'var(--neutral-ink)' }
        ], maxP, 13, 'hbar-track');
        rowBtn.appendChild(el('span', { className: 'hbar-label' + (isSel ? ' is-selected' : ''), text: pr.name }));
        rowBtn.appendChild(bar);
        rowBtn.appendChild(el('span', { className: 'hbar-val', text: String(pr.total) }));
        var toggleProd = function () { explorerState.product = isSel ? 'all' : pr.name; renderExplorer(); };
        rowBtn.addEventListener('click', toggleProd);
        rowBtn.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggleProd(); } });
        pList.appendChild(rowBtn);
      });

      var summaryParts = [
        'Doc fix: ' + cntFix,
        'Clear: ' + cntClear,
        'Needs info: ' + cntInfo
      ];
      if (cntNote > 0) summaryParts.push('Note fix: ' + cntNote);
      if (cntExcl > 0) summaryParts.push('Excluded: ' + cntExcl);
      summaryParts.push('Total: ' + prodSum);

      root.appendChild(el('div', { className: 'scope-breakdown-box' },
        el('div', { className: 'scope-head-row' },
          el('strong', { text: 'Active Filter Slice (' + scopeSubset.length + ' threads · Click product to filter)' }),
          el('span', { className: 'scope-summary-line', text: summaryParts.join(' · ') })
        ),
        pList,
        el('div', { className: 'legend-inline' },
          el('span', null, el('i', { className: 'ldot is-fix' }), 'Doc fix (' + cntFix + ')'),
          el('span', null, el('i', { className: 'ldot is-ok' }), 'Already clear (' + cntClear + ')'),
          el('span', null, el('i', { className: 'ldot is-warn' }), 'Needs device/OS info (' + cntInfo + ')'),
          (cntNote > 0 ? el('span', null, el('i', { className: 'ldot is-neutral' }), 'Note correction (' + cntNote + ')') : null),
          (cntExcl > 0 ? el('span', null, el('i', { className: 'ldot is-neutral' }), 'Excluded (' + cntExcl + ')') : null)
        )
      ));

      var metaLine = el('div', { className: 'result-meta' });
      var resultsHost = el('div', { id: 'cases-results-host' });
      search.addEventListener('input', function () { explorerState.query = search.value; renderCasesResults(corpus, resultsHost, metaLine); });
      prodSel.addEventListener('change', function () { explorerState.product = prodSel.value; renderCasesResults(corpus, resultsHost, metaLine); });

      if (explorerState.cohorts.aiCensus && !Array.isArray(censusRows)) {
        root.appendChild(el('p', { className: 'muted-note', text: censusRowsError ? ('Unable to load AI-screened rows (' + censusRowsError + ').') : 'Loading 1,214 AI-screened threads…' }));
      }
      root.appendChild(metaLine);
      root.appendChild(resultsHost);
      renderCasesResults(corpus, resultsHost, metaLine);
    } else if (explorerState.subtab === 'replies') {
      var censusLoading = !Array.isArray(censusRows) && !censusRowsError;
      if (censusLoading) {
        ensureCensusRows(function () { if (explorerState.subtab === 'replies') renderExplorer(); });
      }
      var replies = getMergedCases(corpus).filter(function (c) { return !!c.replyDraft; });
      var curCnt = replies.filter(function (c) { return !c.isAiScreened; }).length;
      var aiCnt = replies.filter(function (c) { return !!c.isAiScreened; }).length;
      var replyProductsMap = {};
      replies.forEach(function (c) {
        var pName = c.productFamily || c.product;
        if (pName) replyProductsMap[pName] = (replyProductsMap[pName] || 0) + 1;
      });
      var replyProducts = Object.keys(replyProductsMap).sort();

      var rSearch = el('input', {
        type: 'search',
        className: 'filter-search',
        placeholder: 'Search draft replies by product, API, or issue\u2026',
        'aria-label': 'Search draft replies'
      });
      rSearch.value = explorerState.replyQuery;
      var rProdSel = el('select', { className: 'filter-select', 'aria-label': 'Filter draft replies by product' },
        el('option', { value: 'all', text: 'All products (' + replies.length + ')' })
      );
      replyProducts.forEach(function (pName) {
        rProdSel.appendChild(el('option', { value: pName, text: pName + ' (' + replyProductsMap[pName] + ')' }));
      });
      rProdSel.value = replyProductsMap[explorerState.replyProduct] ? explorerState.replyProduct : 'all';

      var fRow = el('div', { className: 'filter-row' });
      [
        { k: 'all', lbl: censusLoading ? ('All (' + curCnt + '+)') : ('All (' + replies.length + ')') },
        { k: 'curated', lbl: 'Curated (' + curCnt + ')' },
        { k: 'aiCensus', lbl: censusLoading ? 'AI \u00b7 Pass-2 Checked (loading\u2026)' : ('AI \u00b7 Pass-2 Checked, Unreviewed (' + aiCnt + ')') },
        { k: 'version', lbl: 'Confirms version' }
      ].forEach(function (sp) {
        var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(explorerState.replyFilter === sp.k), text: sp.lbl });
        b.addEventListener('click', function () { explorerState.replyFilter = sp.k; renderExplorer(); });
        fRow.appendChild(b);
      });

      var replyMeta = el('p', { className: 'result-meta' });
      var replyListHost = el('div', { id: 'replies-results-host' });

      function fillReplies() {
        var rq = explorerState.replyQuery.trim();
        var scored = [];
        for (var ri = 0; ri < replies.length; ri++) {
          var rc = replies[ri];
          if (explorerState.replyFilter === 'curated' && rc.isAiScreened) continue;
          if (explorerState.replyFilter === 'aiCensus' && !rc.isAiScreened) continue;
          if (explorerState.replyFilter === 'version' && !(rc.replyMeta && rc.replyMeta.needsVersionPrompt)) continue;
          var rFam = rc.productFamily || rc.product;
          if (explorerState.replyProduct !== 'all' && rFam !== explorerState.replyProduct) continue;
          if (rq) {
            var rScore = scoreSmartMatch(buildCaseHaystack(rc, rFam), rq);
            if (!rScore) continue;
            scored.push({ c: rc, score: rScore, idx: ri });
          } else {
            scored.push({ c: rc, score: 0, idx: ri });
          }
        }
        if (rq) {
          scored.sort(function (a, b) { return (b.score - a.score) || (a.idx - b.idx); });
        }
        var shown = scored.map(function (it) { return it.c; });
        var expectedAi = (corpus.totals && corpus.totals.aiReplyDraftsCount) || 19;
        replyMeta.textContent = censusLoading
          ? (shown.length + ' cited draft replies (' + curCnt + ' curated \u00b7 loading ' + expectedAi + ' AI Pass-2 drafts\u2026)')
          : (shown.length + ' cited draft replies (' + curCnt + ' curated + ' + aiCnt + ' AI Pass-2 checked, awaiting human review)');

        replyListHost.replaceChildren();
        if (!shown.length) {
          var resetRepliesBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Reset filters' });
          resetRepliesBtn.addEventListener('click', function () {
            explorerState.replyFilter = 'all';
            explorerState.replyProduct = 'all';
            explorerState.replyQuery = '';
            renderExplorer();
          });
          replyListHost.appendChild(el('div', { className: 'empty-filter-state' },
            el('p', { className: 'muted-note', text: 'No draft replies match the current filter and search query.' }),
            resetRepliesBtn
          ));
          return;
        }
        shown.forEach(function (c) {
          var rm = c.replyMeta || {};
          var draft = humanizeReplyDraft(c);
          var cpBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy Reply' });
          cpBtn.addEventListener('click', function () { copyText(draft, 'Draft reply copied', cpBtn); });
          replyListHost.appendChild(el('article', { className: 'reply-card' },
            el('div', { className: 'diff-card-head' },
              el('div', null,
                el('div', { className: 'diff-meta-row' },
                  el('span', { className: 'pill is-ok', text: cleanPortalDisplayText(c.productFamily || c.product) + (c.edition && c.edition !== 'Unspecified' ? ' \u00b7 ' + cleanPortalDisplayText(c.edition) : '') }),
                  c.isAiScreened ? el('span', { className: 'pill is-ai-screened', text: 'AI \u00b7 Pass-2 Checked (Awaiting Human Review)' }) : null,
                  rm.needsVersionPrompt ? el('span', { className: 'pill is-warn', text: 'Confirms version' }) : null
                ),
                el('h3', { className: 'diff-card-title', text: cleanText(c.title) })
              ),
              cpBtn
            ),
            el('div', { className: 'reply-text', text: draft }),
            el('div', { className: 'diff-links' },
              isSafeUrl(c.docsUrl) ? el('a', { href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'TechDocs source \u2197' }) : null,
              isSafeUrl(c.forumUrl) ? el('a', { href: c.forumUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Forum post \u2197' }) : null
            )
          ));
        });
      }

      rSearch.addEventListener('input', function () { explorerState.replyQuery = rSearch.value; fillReplies(); });
      rProdSel.addEventListener('change', function () { explorerState.replyProduct = rProdSel.value; fillReplies(); });

      root.appendChild(el('div', { className: 'linear-bar' }, rSearch, rProdSel, fRow));
      root.appendChild(replyMeta);
      root.appendChild(replyListHost);
      fillReplies();
    } else {
      var gSearch = el('input', { type: 'search', className: 'filter-search', placeholder: 'Search terminology\u2026', 'aria-label': 'Search glossary' });
      gSearch.value = explorerState.glossaryQuery;
      var gBody = el('tbody');
      var gEmptyHost = el('div');
      function fillG() {
        var gq = explorerState.glossaryQuery.trim().toLowerCase().replace(/wi-fi/g, 'wifi');
        var gTokens = gq ? gq.split(/\s+/).filter(Boolean) : [];
        gBody.replaceChildren();
        var matches = (corpus.vocabGlossary || []).filter(function (g) {
          if (!gTokens.length) return true;
          var ghay = (g.devTerm + ' ' + g.officialTerm + ' ' + g.product + ' ' + g.edition).toLowerCase().replace(/wi-fi/g, 'wifi');
          return gTokens.every(function (t) { return ghay.indexOf(t) !== -1; });
        });
        gEmptyHost.replaceChildren();
        if (!matches.length) {
          var resetG = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Reset search' });
          resetG.addEventListener('click', function () {
            explorerState.glossaryQuery = '';
            gSearch.value = '';
            fillG();
            gSearch.focus();
          });
          gEmptyHost.appendChild(el('div', { className: 'empty-filter-state' },
            el('p', { className: 'muted-note', text: 'No glossary terms match your search.' }),
            resetG
          ));
          return;
        }
        matches.forEach(function (g) {
          gBody.appendChild(el('tr', null,
            el('td', { className: 'td-title', dataset: { label: 'Developer phrasing' }, text: cleanPortalDisplayText(g.devTerm) }),
            el('td', { dataset: { label: 'Official term' } }, el('strong', { text: cleanPortalDisplayText(g.officialTerm) })),
            el('td', { dataset: { label: 'Product' }, text: cleanPortalDisplayText(g.product) }),
            el('td', { className: 'mono', dataset: { label: 'Edition' }, text: cleanPortalDisplayText(g.edition) })
          ));
        });
      }
      gSearch.addEventListener('input', function () { explorerState.glossaryQuery = gSearch.value; fillG(); });
      fillG();
      root.appendChild(el('div', { className: 'linear-bar' }, gSearch));
      root.appendChild(gEmptyHost);
      root.appendChild(el('div', { className: 'table-wrap glossary-table-wrap' },
        el('table', { className: 'editorial-table glossary-table' },
          el('thead', null, el('tr', null,
            el('th', { text: 'Developer phrasing' }),
            el('th', { text: 'Official TechDocs term' }),
            el('th', { text: 'Product' }),
            el('th', { text: 'Edition' })
          )),
          gBody
        )
      ));
    }
  }

  function renderExtensionSwarm(corpus) {
    var box = document.getElementById('swarm-highlight-box');
    var sw = corpus && corpus.liveSwarmHighlight;
    if (!box || !sw) return;
    box.replaceChildren(
      el('div', { className: 'diff-meta-row' },
        el('span', { className: 'pill is-ok', text: 'Recorded 20-case pilot (v1.0.0 · upgraded to v1.2.2 with 10 offline rules + multi-agent replay)' }),
        el('span', { className: 'pill is-neutral', text: 'Counted separately from the 1,439-thread audit' })
      ),
      el('h3', { className: 'diff-card-title', text: 'Recorded 20-case pilot outcome & multi-agent citation replay' }),
      el('div', { className: 'swarm-stats' },
        el('div', { className: 'scope-stat is-fix' }, el('p', { className: 'n', text: '10' }), el('p', { className: 'lbl', text: 'Suggested fixes (' + (sw.verifiedDrafts || 9) + ' drafted)' })),
        el('div', { className: 'scope-stat is-ok' }, el('p', { className: 'n', text: String(sw.noChangeControls || 5) }), el('p', { className: 'lbl', text: 'Clear guides unchanged' })),
        el('div', { className: 'scope-stat is-warn' }, el('p', { className: 'n', text: String(sw.needsDeviceInfo || 3) }), el('p', { className: 'lbl', text: 'Held for device info' })),
        el('div', { className: 'scope-stat is-danger' }, el('p', { className: 'n', text: String(sw.timedOutRetry || 2) }), el('p', { className: 'lbl', text: 'Timed out for retry' }))
      ),
      el('p', { className: 'muted-note', text: 'Works on any docs site (Zebra pre-loaded as default preset). All 10 offline checks run in under 1 second at $0/mo with zero database. Built-in Step-5 Vercel relay works out of the box on public docs; connect your own Gemini, OpenAI, or StepFun API key in Settings for highest speed, large batch runs, and private docs.' })
    );
  }

  function initDemoVideoFacade() {
    var mount = document.getElementById('demo-video-mount');
    var playBtn = document.getElementById('demo-video-play-btn');
    if (!mount || !playBtn) return;
    playBtn.addEventListener('click', function () {
      var src = mount.getAttribute('data-video-src') || '';
      if (!isSafeUrl(src)) return;
      var video = el('video', { controls: true, autoplay: true, playsinline: true, poster: '/document-reader/demo-poster-v100.png', src: src });
      mount.replaceChildren(video);
      try { var p = video.play(); if (p && p.catch) p.catch(function () {}); } catch (_e) {}
    });
  }

  function hydrate(corpus) {
    currentCorpus = corpus;
    var t = corpus.totals || {};
    var totalUnique = (censusSummary && censusSummary.reconciliation && censusSummary.reconciliation.combinedUniqueZebraThreads) || 682;
    var aiReplies = (censusSummary && censusSummary.passStats && censusSummary.passStats.cleanAiReplyDrafts != null) ? censusSummary.passStats.cleanAiReplyDrafts : 14;
    var totalReplies = (t.replyCandidates || 39) + aiReplies;

    var setTxt = function (id, val) { var n = document.getElementById(id); if (n) n.textContent = String(val); };
    setTxt('subtab-cases-count', 'Studied Cases (54 → ' + totalUnique + ')');
    setTxt('subtab-replies-count', 'Draft Replies (' + totalReplies + ')');
    setTxt('subtab-glossary-count', 'Terminology (' + (t.vocabGlossary || 24) + ')');

    renderPortalControls();
    applyPortalPrefs();
    renderStoryWalkthrough();
    renderAiReadiness();
    renderVocabGap();
    renderOutcomeFlowSankey();
    renderMicroDemos();
    renderSystemicCards();
    renderCore54Bars(corpus);
    renderProductVolumeBars(censusSummary);
    renderWriterChecks(corpus);
    renderPriorityBubbleChart(corpus);
    renderCiAndSeoBanner();
    renderLiveDiffs(corpus);
    renderExplorer();
    renderExtensionSwarm(corpus);
    populatePdfSummary();

    var skyRoot = document.getElementById('sky');
    if (skyRoot && window.ZebraKnowledgeUniverse) {
      universeApi = window.ZebraKnowledgeUniverse.mount({
        root: skyRoot,
        corpus: corpus,
        liveBrowse: liveBrowse,
        censusSummary: censusSummary,
        onJumpToDiff: jumpToDiff,
        onOpenLightbox: openLightbox,
        onCopyReply: function (c) { copyText(humanizeReplyDraft(c), 'Draft reply copied'); },
        onFilterCasesByPattern: filterCasesByPattern
      });
    }
    syncTabsAria();
  }

  function initSubtabs() {
    document.querySelectorAll('[data-subtab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        explorerState.subtab = btn.getAttribute('data-subtab');
        renderExplorer();
      });
    });
  }

  function initSearchShortcut() {
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== '/' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ev.target && ev.target.isContentEditable)) return;
      var casesPanel = document.getElementById('cases');
      if (!casesPanel || casesPanel.hidden || !casesPanel.offsetWidth) return;
      var searchInput = casesPanel.querySelector('input.filter-search');
      if (!searchInput || !searchInput.offsetWidth) return;
      ev.preventDefault();
      searchInput.scrollIntoView({ block: 'center' });
      searchInput.focus();
    });
  }

  function boot() {
    initEmbedMode();
    initTheme();
    initTabKeyboard();
    initSearchShortcut();
    initEvidenceStageTabs();
    initModals();
    initSubtabs();
    initDemoVideoFacade();
    var patDet = document.getElementById('patterns');
    if (patDet) patDet.open = true;

    Promise.all([
      fetch('/document-reader/corpus-v2.json', { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
      fetch('/document-reader/corpus-census-summary.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      fetch('/document-reader/live-browse-20261225.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
    ]).then(function (res) {
      censusSummary = res[1];
      liveBrowse = res[2];
      hydrate(res[0]);
    }).catch(function (err) {
      var mount = document.getElementById('tab1-portal-bars');
      if (mount) mount.textContent = 'Unable to load report data (' + String(err.message || err) + ').';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
