/* Zebra TechDocs Maintenance Portal (Sunlit Paper / Qingzhi)
 * Pure CSP-safe DOM creation (createElement / textContent / createElementNS; zero inline styles).
 * Unified semantic palette across all 4 tabs, Light / Forest / Midnight.
 */
(function () {
  'use strict';

  var NS_SVG = 'http://www.w3.org/2000/svg';
  var THEME_KEY = 'zebra_portal_paper_theme';
  var THEMES = ['light', 'forest', 'dark'];
  var THEME_LABEL = { light: 'Sunlit Paper', forest: 'Forest', dark: 'Midnight' };

  // Canonical 14 infected top-level portals + clean controls (live Dec 27, 2026 verification)
  // Automatically overridden if live-browse JSON supplies an updated portal list.
  var DEFAULT_PORTAL_DATA = [
    { slug: 'stagenow', product: 'StageNow', conflictPages: 72, markers: 2477, jsPages: 45, jsMarkers: 654, url: 'https://techdocs.zebra.com/stagenow/latest/csp/audio/' },
    { slug: 'emdk-for-xamarin', product: 'EMDK for MAUI / Xamarin', conflictPages: 36, markers: 1404, jsPages: 29, jsMarkers: 524, url: 'https://techdocs.zebra.com/emdk-for-xamarin/latest/mx/wifi/' },
    { slug: 'emdk-for-android', product: 'EMDK for Android', conflictPages: 35, markers: 1171, jsPages: 29, jsMarkers: 483, url: 'https://techdocs.zebra.com/emdk-for-android/latest/mx/audiomgr/' },
    { slug: 'devicetracker', product: 'Device Tracker', conflictPages: 8, markers: 43, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/devicetracker/latest/guide/config/time-zone/' },
    { slug: 'ehs', product: 'Enterprise Home Screen', conflictPages: 6, markers: 54, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/ehs/latest/guide/about/' },
    { slug: 'wireless-insights', product: 'Wireless Insights', conflictPages: 5, markers: 80, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/wireless-insights/latest/guide/license/' },
    { slug: 'bti', product: 'Bluetooth Insights', conflictPages: 5, markers: 11, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/bti/1-0/setup/' },
    { slug: 'zwc', product: 'Workstation Connect', conflictPages: 4, markers: 88, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/zwc/latest/about/' },
    { slug: 'dcs/rfid', product: 'DCS / RFID SDK (296 queued)', conflictPages: 3, markers: 13, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/dcs/rfid/sdk-ios-rfid/tutorial/', lowerBound: true },
    { slug: 'det', product: 'Data Encryption Tool', conflictPages: 2, markers: 8, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/det/latest/' },
    { slug: 'oemconfig', product: 'OEMConfig (11.5 vs 11.9)', conflictPages: 1, markers: 5, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/oemconfig/latest/' },
    { slug: 'ssm', product: 'Secure Storage Manager', conflictPages: 1, markers: 4, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/ssm/latest/' },
    { slug: 'bestpractices', product: 'Best Practices Guides', conflictPages: 1, markers: 2, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/bestpractices/' },
    { slug: 'zebradna', product: 'Zebra DNA Cloud', conflictPages: 1, markers: 1, jsPages: 0, jsMarkers: 0, url: 'https://techdocs.zebra.com/zebradna/' },
    { slug: 'datawedge', product: 'DataWedge 15.0 (41 APIs)', conflictPages: 0, markers: 0, jsPages: 0, jsMarkers: 0, clean: true, url: 'https://techdocs.zebra.com/datawedge/latest/guide/about/' },
    { slug: 'mx', product: 'MX 16.0 (Clean build)', conflictPages: 0, markers: 0, jsPages: 0, jsMarkers: 0, clean: true, url: 'https://techdocs.zebra.com/mx/overview/' },
    { slug: 'enterprise-browser', product: 'Enterprise Browser 5.6', conflictPages: 0, markers: 0, jsPages: 0, jsMarkers: 0, clean: true, url: 'https://techdocs.zebra.com/enterprise-browser/latest/guide/about/' },
    { slug: 'oeminfo', product: 'OEMinfo 9.0.1', conflictPages: 0, markers: 0, jsPages: 0, jsMarkers: 0, clean: true, url: 'https://techdocs.zebra.com/oeminfo/about/' }
  ];

  // Unified Semantic Disposition Map (NEVER inverted across tabs!)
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
    verification: 'P3 · Open-loop verify gap',
    scope: 'P4 · /latest/ & version drift',
    findability: 'P5 · Multi-tool prereq split',
    clarity: 'P2 · Spec-vs-code drift',
    no_doc_gap: 'Already clear (no gap)',
    insufficient_info: 'P6 · Missing device/OS info',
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
    glossaryQuery: '',
    cardsLimit: 18,
    tableLimit: 150
  };

  var demoStates = { mxjson: 'broken', dwcfg: 'broken', ehs: 'clear' };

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

  function isSafeUrl(url) {
    if (typeof url !== 'string' || !url) return false;
    if (url.charAt(0) === '/' && url.charAt(1) !== '/') return true;
    return /^https:\/\/[A-Za-z0-9.-]+(?:\/|$)/.test(url);
  }

  function cleanText(s) {
    return String(s || '')
      .replace(/omitted \?/g, 'omitted —')
      .replace(/\uFFFD/g, '');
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

  function shortTechDocsPath(url) {
    return String(url || '').replace(/^https:\/\/techdocs\.zebra\.com\//, '');
  }

  function humanizeReplyDraft(c) {
    var raw = cleanText(c && c.replyDraft);
    if (!raw) return '';
    var fam = (c.productFamily || c.product || 'Zebra').replace(/ documentation$/i, '');
    var ed = (c.edition && c.edition !== 'Unspecified') ? (' (' + c.edition + ')') : '';
    return raw.replace(
      /^Hi\s*[—–-]\s*regarding\s+.+?,\s*the official Zebra documentation covers this here:\s*/i,
      'Quick pointer from the ' + fam + ed + ' guide: '
    );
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

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(okMsg || 'Copied to clipboard');
      }, function () {
        showToast('Clipboard blocked — copy manually');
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
    return String(name || '')
      .replace(/\s*\(incl\.[^)]*\)/i, '')
      .replace(/\s*\(EHS\)/i, '')
      .replace(/Secure Storage Manager/i, 'Secure Storage Mgr')
      .replace(/Zebra Workstation Connect/i, 'Workstation Connect')
      .replace(/EMDK for MAUI \/ Xamarin/i, 'EMDK MAUI / Xamarin')
      .replace(/Best Practices & Guides/i, 'Best Practices');
  }

  // Extract 14-portal list cleanly from updated live-browse JSON if present, else canonical Dec 27 audit data
  function getPortalRows() {
    var mc = (liveBrowse && liveBrowse.liveMergeConflicts) || {};
    var bp = mc.byProduct || mc.portals14 || [];
    if (bp.length >= 14) {
      var rows = bp.map(function (b) {
        return {
          slug: b.slug || b.product,
          product: shortPortalName(b.product),
          conflictPages: Number(b.conflictPages || 0),
          markers: Number(b.rawHeadMarkers || b.markers || 0),
          jsPages: Number(b.mxjsonBrokenScriptPages || b.mxjsonScriptPages || b.jsPages || 0),
          lowerBound: !!b.lowerBound || /rfid/i.test(String(b.slug || '')),
          url: (b.topPages && b.topPages[0] && b.topPages[0].url) || b.url || 'https://techdocs.zebra.com/'
        };
      });
      var cleanControls = [
        { product: 'DataWedge 15.0', conflictPages: 0, markers: 0, jsPages: 0, clean: true, url: 'https://techdocs.zebra.com/datawedge/latest/guide/about/' },
        { product: 'MX 16.0', conflictPages: 0, markers: 0, jsPages: 0, clean: true, url: 'https://techdocs.zebra.com/mx/overview/' },
        { product: 'Enterprise Browser 5.6', conflictPages: 0, markers: 0, jsPages: 0, clean: true, url: 'https://techdocs.zebra.com/enterprise-browser/latest/guide/about/' },
        { product: 'OEMinfo 9.0.1', conflictPages: 0, markers: 0, jsPages: 0, clean: true, url: 'https://techdocs.zebra.com/oeminfo/about/' }
      ];
      return rows.concat(cleanControls);
    }
    return DEFAULT_PORTAL_DATA;
  }

  // ==================== Theme & Navigation ====================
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
      setTimeout(function () {
        syncTabsAria();
        if (isRootTab) resetTopForTab();
      }, 10);
    });
    setTimeout(syncTabsAria, 0);
  }

  // ==================== PDF Modal (ZERO HEAD requests -> 0 console 404s!) ====================
  function populatePdfSummary(corpus) {
    var host = document.getElementById('pdf-modal-summary');
    if (!host) return;
    host.replaceChildren(
      el('p', { className: 'pdf-preview-kicker', text: 'Quick 2-page summary preview — use Open in new tab or Download PDF above for the full formatted vector PDF.' }),
      el('div', { className: 'pdf-preview-grid' },
        el('article', { className: 'pdf-preview-card' },
          el('span', { className: 'pill is-danger', text: 'Page 1 · Executive Summary' }),
          el('h4', { text: 'Fix the pattern, not fifty threads.' }),
          el('ul', { className: 'pdf-preview-list' },
            el('li', { text: '14 infected top-level TechDocs portals (180+ pages, 5,361+ conflict markers from commit 02dae315) — including 103/157 inline mxJSON JavaScript crashes.' }),
            el('li', { text: 'DataWedge 15.0 full sweep (41 unique APIs): 0/39 sendBroadcast samples mention sendOrderedBroadcast(), 16/41 link broken #example anchors.' }),
            el('li', { text: '682 unique Zebra forum threads screened (599 confirmed MC SW · 50 out-of-scope · 33 RFID excluded); 56.4% omit OS/device/SDK info.' })
          )
        ),
        el('article', { className: 'pdf-preview-card' },
          el('span', { className: 'pill is-ok', text: 'Page 2 · Fixes & Monday Plan' }),
          el('h4', { text: '7 patterns, exact owners & zero new platform' }),
          el('ul', { className: 'pdf-preview-list' },
            el('li', { text: '31 suggested doc edits + 1 audit note fix (kept separate), 14 already-clear guides left unchanged, 8 needing device logs/eng check.' }),
            el('li', { text: 'Search & crawl hygiene: robots.txt points to zebra-stage.github.io; sitemap.xml covers 4/46 portals and indexes /test.html; 20+ live 404s.' }),
            el('li', { text: 'Optional Browser Assistant v1.1.0: 10 instant offline checks ($0/mo, zero servers), tested live in Chromium (<560 ms, 0 false positives).' })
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
      pdfDialog.addEventListener('click', function (ev) { if (ev.target === pdfDialog) pdfDialog.close(); });
    }

    var lbDialog = document.getElementById('lightbox-modal');
    var lbClose = document.getElementById('lightbox-close');
    if (lbClose && lbDialog) {
      lbClose.addEventListener('click', function () { lbDialog.close(); });
      lbDialog.addEventListener('click', function (ev) { if (ev.target === lbDialog) lbDialog.close(); });
    }
  }

  // ==================== Tab 3 Evidence Lightbox (Readable Quote vs Excerpt Cards + Aspect-Ratio Gate!) ====================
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
        // Only display screenshots that are genuinely readable (no squished 518x30px strips!)
        if (nh >= 130 && (nw / Math.max(1, nh)) <= 4.6) {
          fig.hidden = false;
        }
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
      el('p', { className: 'ev-meta', text: 'Product: ' + (c.productFamily || c.product) + (c.edition && c.edition !== 'Unspecified' ? ' · ' + c.edition : ' · Version omitted') }),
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

  // ==================== Tab 1: 14-Portal Chart, 3 Interactive Micro-Demos, 7 Pattern Cards, Core 54 Bars ====================
  function renderPortalHealthBars() {
    var mount = document.getElementById('tab1-portal-bars');
    if (!mount) return;
    var rows = getPortalRows();
    var maxPages = Math.max.apply(null, rows.map(function (r) { return r.conflictPages; }).concat([1]));
    mount.replaceChildren();
    var svgGrid = el('div', { className: 'portal-bars' });
    rows.forEach(function (r) {
      var btn = el('button', {
        type: 'button',
        className: 'hbar-row',
        'aria-label': r.product + ': ' + (r.clean ? '0 conflicts' : r.conflictPages + ' conflict pages, ' + r.markers + ' markers')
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
          barSvg.appendChild(svgEl('rect', { x: jsW > 0 ? jsW + 1 : 0, y: 0, width: Math.max(4, htmlW), height: 12, rx: 2, fill: 'var(--warn)' }));
        }
        valTxt = r.conflictPages + (r.lowerBound ? '+' : '') + (r.jsPages > 0 ? (' · ' + r.jsPages + ' JS') : 'p');
        valCls += r.jsPages > 0 ? ' is-danger' : ' is-warn';
      } else {
        barSvg.appendChild(svgEl('rect', { x: 0, y: 0, width: 200, height: 12, rx: 3, fill: 'var(--ok)', opacity: '0.32' }));
        valTxt = 'Clean ✓';
        valCls += ' is-ok';
      }
      btn.appendChild(el('span', { className: 'hbar-label', text: r.product }));
      btn.appendChild(barSvg);
      btn.appendChild(el('span', { className: valCls, text: valTxt }));
      btn.addEventListener('click', function () { jumpToTab('#live-techdocs-audit'); });
      svgGrid.appendChild(btn);
    });
    mount.appendChild(svgGrid);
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

  function renderMicroDemos() {
    var mount = document.getElementById('micro-demos-mount');
    if (!mount) return;
    var specs = [
      {
        key: 'mxjson',
        title: 'StageNow mxJSON JS Crash',
        aLabel: 'Current Broken Doc',
        bLabel: 'After Merge Gate',
        broken: [
          { cls: 'is-warn', text: '2022–23 HEAD + 02dae315 merge' },
          { cls: 'is-danger', text: 'var mxJSON = <<<<<<< HEAD' },
          { cls: 'is-danger', text: 'SyntaxError · SmartDocs filter dead' }
        ],
        fixed: [
          { cls: 'is-ok', text: 'CI Gate blocks conflict markers' },
          { cls: 'is-ok', text: 'JS syntax check passes on <script>' },
          { cls: 'is-ok', text: 'SmartDocs filter loads cleanly ✓' }
        ],
        capBroken: 'Live on 103 of 157 checked pages (StageNow 45, EMDK-MAUI 29, EMDK-Android 29).',
        capFixed: 'One pre-publish gate prevents all 14 portals from shipping raw markers.'
      },
      {
        key: 'dwcfg',
        title: 'DataWedge 15 Get Config',
        aLabel: 'Current Broken Doc',
        bLabel: 'Fixed Guide',
        broken: [
          { cls: 'is-warn', text: 'Spec table: GET_CONFIG_RESULT' },
          { cls: 'is-danger', text: 'Sample code: RESULT_GET_CONFIG' },
          { cls: 'is-danger', text: '//TODO consume the params' }
        ],
        fixed: [
          { cls: 'is-ok', text: 'Table + code match RESULT_GET_CONFIG' },
          { cls: 'is-fix', text: 'Notes sendOrderedBroadcast() (Android 14+)' },
          { cls: 'is-ok', text: 'Working #examplecode anchor ✓' }
        ],
        capBroken: 'Same API-index-to-sample gap leaves 0/39 DW 15 snippets updated and 16/41 links broken.',
        capFixed: 'Single-source sample generation keeps spec tables, keys, and anchors aligned.'
      },
      {
        key: 'ehs',
        title: 'EHS 2.8 Web-Link Removal',
        aLabel: 'Ask Version First',
        bLabel: 'Clean Control',
        broken: [
          { cls: 'is-warn', text: 'Forum post omits EHS version' },
          { cls: 'is-fix', text: 'Support asks: "Which EHS build?"' },
          { cls: 'is-ok', text: 'Zero premature doc rewrite' }
        ],
        fixed: [
          { cls: 'is-ok', text: 'EHS 2.8 guide already explains steps' },
          { cls: 'is-ok', text: 'Cite official page directly in reply' },
          { cls: 'is-ok', text: 'Leave docs unchanged ✓' }
        ],
        capBroken: '56.4% of Mobile Computing posts omit device, OS, or SDK version.',
        capFixed: 'Proves restraint: 14 of 54 deep-reviewed guides need zero edits.'
      }
    ];

    mount.replaceChildren();
    specs.forEach(function (sp) {
      var isFixed = demoStates[sp.key] === 'fixed' || demoStates[sp.key] === 'clear';
      var b1 = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(!isFixed), text: sp.aLabel });
      var b2 = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(isFixed), text: sp.bLabel });
      b1.addEventListener('click', function () { demoStates[sp.key] = 'broken'; renderMicroDemos(); });
      b2.addEventListener('click', function () { demoStates[sp.key] = 'fixed'; renderMicroDemos(); });

      var nodes = isFixed ? sp.fixed : sp.broken;
      var flow = el('div', { className: 'demo-flow' });
      nodes.forEach(function (n, idx) {
        if (idx > 0) flow.appendChild(el('span', { className: 'demo-arrow', text: '↓', 'aria-hidden': 'true' }));
        flow.appendChild(el('div', { className: 'demo-node ' + n.cls, text: n.text }));
      });

      mount.appendChild(el('article', { className: 'demo-card ' + (isFixed ? 'is-fixed' : 'is-broken') },
        el('h3', { text: sp.title }),
        el('div', { className: 'seg-group', role: 'group', 'aria-label': sp.title + ' state toggle' }, b1, b2),
        flow,
        el('p', { className: 'demo-caption', text: isFixed ? sp.capFixed : sp.capBroken })
      ));
    });
  }

  function renderSystemicCards() {
    var mount = document.getElementById('systemic-patterns-mount');
    if (!mount) return;
    var cards = [
      { tone: 'is-danger', pill: 'is-danger', owner: 'CI / Publishing', title: 'P1. Branch Collision & JS Crash', bad: '14 portals · 103 JS crashes', good: '1 CI merge + JS gate', stat: '180+ pages · 5,361+ markers', act: function () { jumpToTab('#live-techdocs-audit'); } },
      { tone: 'is-fix', pill: 'is-fix', owner: 'SDK / API', title: 'P2. API-Index-to-Sample Drift', bad: '0/39 ordered · 16/41 #example', good: 'Generated single-source samples', stat: '41 DW 15 APIs swept', act: function () { jumpToTab('#live-techdocs-audit'); } },
      { tone: 'is-ok', pill: 'is-ok', owner: 'Tech Writers', title: 'P3. Open-Loop Workflows', bad: 'Fire intent → silent failure', good: 'Read back RESULT_INFO', stat: '19 / 54 deep-reviewed', act: function () { filterCasesByPattern('verification'); } },
      { tone: 'is-warn', pill: 'is-warn', owner: 'Release Ops', title: 'P4. Rolling /latest/ Drift', bad: 'OEMConfig 11.5 ≠ 15.4 · EB → DW 5.6', good: 'Atomic /latest/ flips', stat: '14 / 54 + 4 portals skewed', act: function () { jumpToTab('#live-techdocs-audit'); } },
      { tone: 'is-neutral', pill: 'is-violet', owner: 'Workflow UX', title: 'P5. Multi-Tool Prereq Splits', bad: '4-tool setup hidden', good: '1-line versioned prereq link', stat: '11 / 54 deep-reviewed', act: function () { filterCasesByPattern('findability'); } },
      { tone: 'is-warn', pill: 'is-warn', owner: 'Support Ops', title: 'P6. Unstructured Intake Gap', bad: '56.4% omit OS / SDK', good: '3-field intake + cite docs', stat: '338 / 599 threads', act: function () { explorerState.subtab = 'replies'; jumpToTab('#cases', renderExplorer); } },
      { tone: 'is-neutral', pill: 'is-neutral', owner: 'Web / SEO', title: 'P7. Search, Crawl & 404 Governance', bad: 'zebra-stage.github.io · /test.html', good: 'CI sitemap + link check', stat: '22 live 404s · 4/46 sitemap', act: function () { jumpToTab('#live-techdocs-audit'); } }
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
        el('div', { className: 'pcard-flow' },
          el('span', { className: 'pcard-bad', text: c.bad }),
          el('span', { text: '→', 'aria-hidden': 'true' }),
          el('span', { className: 'pcard-good', text: c.good })
        ),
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
      btn.appendChild(el('span', { className: 'hbar-label', text: p.name }));
      btn.appendChild(bar);
      btn.appendChild(el('span', { className: 'hbar-val', text: p.total + ' / 54' }));
      btn.addEventListener('click', function () { filterCasesByPattern(p.key); });
      wrap.appendChild(btn);
    });
    mount.replaceChildren(wrap);
  }

  function renderProductVolumeBars(summary) {
    var mount = document.getElementById('product-volume-bars-mount');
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
      var btn = el('button', { type: 'button', className: 'hbar-row', 'aria-label': r.productFamily + ': ' + r.total + ' threads' });
      var bar = makeSvgStackedBar([
        { val: rest, fill: 'var(--fix)' },
        { val: miss, fill: 'var(--warn)' }
      ], maxT, 14, 'hbar-track is-lg');
      btn.appendChild(el('span', { className: 'hbar-label', text: r.productFamily }));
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
      var md = '## Writer Check: ' + p.name + '\n' + p.writerCheck + '\n' +
        (p.cmsChecklist || []).map(function (it) { return '- [ ] ' + it; }).join('\n');
      var cp = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy Checklist' });
      cp.addEventListener('click', function () { copyText(md, 'Checklist copied'); });
      var vw = el('button', { type: 'button', className: 'btn-quiet btn-sm', text: 'View ' + p.total + ' cases →' });
      vw.addEventListener('click', function () { filterCasesByPattern(p.key); });
      grid.appendChild(el('article', { className: 'check-card', dataset: { pattern: p.key } },
        el('div', { className: 'check-card-head' },
          el('span', { className: 'pill is-neutral', text: p.shortName }),
          el('span', { className: 'mono', text: p.total + ' / 54' })
        ),
        el('h3', { text: p.name }),
        el('p', { className: 'check-rule', text: p.writerCheck }),
        el('p', { className: 'leave-alone' }, el('strong', { text: 'Leave alone: ' }), (la.title ? la.title + ' — ' : '') + la.why),
        el('ul', { className: 'checklist-items' }, (p.cmsChecklist || []).map(function (it) { return el('li', { text: it }); })),
        el('div', { className: 'check-card-foot' }, cp, vw)
      ));
    });
  }

  // ==================== Tab 2: Bubble Priority Matrix, DW15 + SEO Strips, 2-Col Collapsible Diffs ====================
  function renderPriorityBubbleChart(corpus) {
    var mount = document.getElementById('live-priority-bubble-mount');
    if (!mount) return;

    // Log-scaled Y = log10(pagesAffected), X = Effort (1=CI/Template/Writer today, 2=Eng verify)
    // Carefully positioned coordinates guarantee ZERO label/border collisions!
    var W = 960, H = 300, pL = 68, pR = 26, pT = 30, pB = 46;
    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      className: 'bubble-svg',
      role: 'img',
      'aria-label': 'Priority bubble matrix plotting log of affected pages against engineering effort across live TechDocs issues'
    });

    // Gridlines (subtle single-axis hairlines — NO boxy borders!)
    [1, 10, 50, 180].forEach(function (pg) {
      var y = pT + (1 - Math.log10(pg) / Math.log10(260)) * (H - pT - pB);
      svg.appendChild(svgEl('line', { x1: pL, y1: y, x2: W - pR, y2: y, stroke: 'var(--line-subtle)', 'stroke-width': 1 }));
      var t = svgEl('text', { x: pL - 10, y: y + 4, 'text-anchor': 'end', fill: 'var(--muted)', 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 12 });
      t.textContent = pg + 'p';
      svg.appendChild(t);
    });
    // Vertical midpoint divider
    var midX = pL + (W - pL - pR) * 0.5;
    svg.appendChild(svgEl('line', { x1: midX, y1: pT, x2: midX, y2: H - pB, stroke: 'var(--line)', 'stroke-dasharray': '4 5', 'stroke-width': 1.2 }));

    function lbl(x, y, s, anchor, fill, weight, size) {
      var t = svgEl('text', {
        x: x, y: y, 'text-anchor': anchor || 'middle', fill: fill || 'var(--muted)',
        'font-family': 'Atkinson Hyperlegible Next, sans-serif',
        'font-size': size || 12, 'font-weight': weight || 600
      });
      t.textContent = s;
      return t;
    }

    svg.appendChild(lbl(pL + (midX - pL) * 0.5, 18, 'LOWER EFFORT · CI GATE / WRITER PR', 'middle', 'var(--ok)', 700, 12));
    svg.appendChild(lbl(midX + (W - pR - midX) * 0.5, 18, 'VERIFY CONTRACT · 15-MIN ENG CHECK', 'middle', 'var(--warn)', 700, 12));
    svg.appendChild(lbl(pL + (W - pL - pR) * 0.5, H - 10, 'Effort to fix (left = ship this week · right = confirm runtime contract once)  |  Bubble area ∝ pages affected', 'middle', 'var(--muted)', 500, 12));

    var items = [
      { cx: 175, cy: 62,  r: 22, fill: 'var(--danger)', text: 'Merge Gate (180+ pgs)', tx: 206, ty: 67, anchor: 'start', target: 'gate-banner-anchor' },
      { cx: 345, cy: 108, r: 17, fill: 'var(--fix)',    text: 'ButtonBar (50 pgs)',    tx: 345, ty: 141, anchor: 'middle', target: 'live-finding-3', isDiff: true },
      { cx: 215, cy: 138, r: 14, fill: 'var(--fix)',    text: 'DW15 Ordered (39)',     tx: 215, ty: 168, anchor: 'middle', target: 'dw15-sweep-anchor' },
      { cx: 405, cy: 170, r: 12, fill: 'var(--fix)',    text: 'Broken #example (16)',  tx: 405, ty: 197, anchor: 'middle', target: 'dw15-sweep-anchor' },
      { cx: 615, cy: 148, r: 12, fill: 'var(--warn)',   text: 'EB useNativeFonts (10 eds)', tx: 634, ty: 153, anchor: 'start', target: 'eb-font-matrix-section', openDetails: true },
      { cx: 816, cy: 186, r: 10, fill: 'var(--warn)',   text: 'Target URI (3)',        tx: 834, ty: 191, anchor: 'start', target: 'live-finding-1', isDiff: true },
      { cx: 160, cy: 222, r: 9,  fill: 'var(--ok)',     text: 'EHS 8.0 / EB Demo',     tx: 176, ty: 227, anchor: 'start', target: 'live-finding-9', isDiff: true },
      { cx: 595, cy: 222, r: 10, fill: 'var(--warn)',   text: 'DW15 Get Config + Status', tx: 612, ty: 227, anchor: 'start', target: 'live-finding-4', isDiff: true }
    ];

    items.forEach(function (it) {
      var g = svgEl('g', { class: 'bubble-svg-node', tabindex: '0', role: 'button', 'aria-label': 'Jump to ' + it.text });
      g.appendChild(svgEl('circle', { cx: it.cx, cy: it.cy, r: it.r, fill: it.fill, opacity: '0.88', stroke: 'var(--elevated)', 'stroke-width': 2 }));
      g.appendChild(lbl(it.tx, it.ty, it.text, it.anchor, 'var(--ink)', 600, 12));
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
        el('h2', { text: 'Priority Matrix: Affected pages (log scale) vs. effort' }),
        el('span', { className: 'viz-sub', text: 'Click any bubble to jump straight to its fix' })
      ),
      el('div', { className: 'bubble-svg-wrap' }, svg),
      el('div', { className: 'legend-inline' },
        el('span', null, el('i', { className: 'ldot is-danger' }), 'P0 Merge / JS Crash'),
        el('span', null, el('i', { className: 'ldot is-fix' }), 'Suggested Doc Fix / Writer PR'),
        el('span', null, el('i', { className: 'ldot is-warn' }), 'Needs Eng Check (incl. EB useNativeFonts: 1 shared table across 10 editions)'),
        el('span', null, el('i', { className: 'ldot is-ok' }), 'Link & Banner Pinning')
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
    copyBtn.addEventListener('click', function () { copyText(ciCmd, 'Merge-conflict publish gate copied'); });

    var portalTableBody = el('tbody');
    getPortalRows().filter(function (r) { return r.conflictPages > 0; }).forEach(function (r) {
      portalTableBody.appendChild(el('tr', null,
        el('td', { className: 'td-title', text: r.product }),
        el('td', { className: 'mono', text: r.conflictPages + (r.lowerBound ? '+' : '') }),
        el('td', { className: 'mono', text: r.markers.toLocaleString() + (r.lowerBound ? '+' : '') }),
        el('td', null, r.jsPages > 0
          ? el('span', { className: 'pill is-danger', text: r.jsPages + ' mxJSON JS crashes' })
          : el('span', { className: 'pill is-warn', text: 'HTML / head conflict' })),
        el('td', null, isSafeUrl(r.url) ? el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', text: 'Verify ↗' }) : '—')
      ));
    });

    mount.replaceChildren(
      el('section', { className: 'gate-banner', id: 'gate-banner-anchor', 'aria-labelledby': 'gate-banner-title' },
        el('div', null,
          el('h3', { id: 'gate-banner-title', text: '1-Step P0 Fix: Block merge markers & broken inline JS in CI' }),
          el('p', { text: '14 live portals (180+ pages, 5,361+ raw markers) collide a 2022–23 branch (HEAD) with 2026 commit 02dae315. 103 of 157 tracked pages throw a runtime SyntaxError inside var mxJSON — breaking SmartDocs filtering.' }),
          el('div', { className: 'diff-meta-row' }, copyBtn),
          el('details', { className: 'research-detail' },
            el('summary', null, el('span', { className: 'summary-title', text: 'View publish-gate script & 14-portal table' })),
            el('pre', { className: 'ci-gate-code', text: ciCmd }),
            el('div', { className: 'table-wrap' },
              el('table', { className: 'editorial-table' },
                el('thead', null, el('tr', null,
                  el('th', { text: 'Portal' }),
                  el('th', { text: 'Conflict pgs' }),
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
          el('h3', { text: 'Live SEO, Crawl & 404 Governance Gaps (New)' }),
          el('ul', { className: 'seo-list' },
            el('li', null, el('strong', { text: 'robots.txt staging leak: ' }), 'points Sitemap to ', el('code', { text: 'zebra-stage.github.io' }), '.'),
            el('li', null, el('strong', { text: 'sitemap.xml blind spot: ' }), 'covers 4/46 portals & indexes ', el('code', { text: '/test.html' }), ' ("utiltiescomp").'),
            el('li', null, el('strong', { text: 'Wrong title tag: ' }), el('code', { text: '/lifeguard/' }), ' renders "Zebra Data Service".'),
            el('li', null, el('strong', { text: '22 live 404s: ' }), 'incl. EB samples, OEMConfig mc/https, 6 ZebraDNA routes.'),
            el('li', null, el('strong', { text: 'MX skew: ' }), 'overview lists MX 16.0; compatibility stops at 15.4.'),
            el('li', null, el('strong', { text: 'EB → DW 5.6: ' }), 'Enterprise Browser latest still links to 2016 DataWedge 5.6.')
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
          '### ' + lf.title,
          'Product: ' + lf.product + ' | Editions: ' + lf.editions,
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
          copyText(patchMd, 'PR patch copied');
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
            text: lnk.label + (lnk.url.indexOf('https://') === 0 ? ' ↗' : '')
          }));
        });

        list.appendChild(el('details', { className: 'sarif-row ' + toneCls, id: lf.id, open: idx === 0 },
          el('summary', null,
            el('span', { className: 'pill ' + toneCls, text: pillLbl }),
            el('div', null,
              el('div', { className: 'sarif-title', text: cleanText(lf.title) }),
              el('div', { className: 'sarif-sub', text: lf.product + ' · ' + lf.editions })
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
          el('td', { className: 'mono', text: 'EB ' + r.edition }),
          el('td', { text: r.scope }),
          el('td', { text: r.descriptionValue1 }),
          el('td', { text: r.allowedListValue1 }),
          el('td', null, el('span', { className: 'pill ' + (isArc ? 'is-neutral' : 'is-warn'), text: isArc ? 'Archive redirect' : 'Live mismatch' })),
          el('td', null, isSafeUrl(r.docsUrl) ? el('a', { href: r.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }) : '—')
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
        el('td', { text: c.productFamily || c.product }),
        el('td', null, el('span', { className: 'pill ' + (lh.docsHttp === 404 ? 'is-danger' : lh.docsHttp === 200 ? 'is-ok' : 'is-neutral'), text: lh.docsHttp ? 'HTTP ' + lh.docsHttp : 'Unchecked' })),
        el('td', null, el('span', { className: 'pill ' + ls.cls, text: ls.label })),
        el('td', null, isSafeUrl(c.docsUrl) ? el('a', { href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Docs ↗' }) : '—')
      ));
    });
  }

  // ==================== Tab 3: Linear 1-Row Triage + Strictly Reconciled Bars ====================
  function normalizeCensusRow(r) {
    var ed = r.editionStated ? String(r.editionStated) : 'Unspecified';
    var fam = r.productFamily || 'Out of Scope';
    return {
      id: r.id,
      cohort: 'aiCensus',
      isAiScreened: true,
      title: cleanText(r.title || '(Untitled thread)'),
      forumUrl: r.forumUrl || '',
      docsUrl: r.matchedDocsUrl || '',
      matchedDocsTitle: r.matchedDocsTitle || '',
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

  function getFilteredCases(corpus) {
    var q = explorerState.query.trim().toLowerCase();
    var useUnified = !!explorerState.cohorts.aiCensus;
    return getMergedCases(corpus).filter(function (c) {
      if (!explorerState.cohorts[c.cohort]) return false;
      if (explorerState.pattern !== 'all') {
        if (explorerState.pattern === 'unclassified') { if (c.patternKey) return false; }
        else if (c.patternKey !== explorerState.pattern) return false;
      }
      var fam = useUnified ? unifiedProductFamily(c) : (c.productFamily || c.product);
      if (explorerState.product !== 'all' && fam !== explorerState.product && (c.productFamily || c.product) !== explorerState.product) return false;
      if (q) {
        var hay = (c.id + ' ' + c.title + ' ' + fam + ' ' + (c.edition || '') + ' ' + (c.plainCause || '') + ' ' + (c.suggestedAction || '')).toLowerCase();
        return q.split(/\s+/).filter(Boolean).every(function (tok) { return hay.indexOf(tok) !== -1; });
      }
      return true;
    });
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
    var fam = c.productFamily || c.product;
    var acts = el('div', { className: 'case-card-actions' });
    if (c.replyDraft) {
      var rBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy Reply' });
      rBtn.addEventListener('click', function () { copyText(humanizeReplyDraft(c), 'Draft reply copied'); });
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
      var sorted = rows.slice().sort(function (a, b) {
        return String(a[explorerState.sortKey] || '').localeCompare(String(b[explorerState.sortKey] || '')) * explorerState.sortDir;
      });
      var slice = sorted.slice(0, explorerState.tableLimit || 150);
      var tbody = el('tbody');
      slice.forEach(function (c) {
        var oi = outcomeInfo(c.outcome);
        var ls = linkStatusPill(c);
        tbody.appendChild(el('tr', null,
          el('td', { className: 'td-title', text: cleanText(c.title) }),
          el('td', { text: c.productFamily || c.product }),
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

      var scopeSeg = el('div', { className: 'seg-group', role: 'group', 'aria-label': 'Thread scope' });
      [
        { lbl: 'Core 54', active: isCore54, fn: function () { explorerState.cohorts = { core54: true, pilot50: false, title107: false, targeted7: false, harness9: false, aiCensus: false, historicalSO: false }; explorerState.cardsLimit = 18; renderExplorer(); } },
        { lbl: '225 Curated', active: isCur225, fn: function () { explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: false, historicalSO: false }; explorerState.cardsLimit = 18; renderExplorer(); } },
        { lbl: '682 All', active: isAll682, fn: function () {
            explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: true, historicalSO: false };
            if (Array.isArray(censusRows)) renderExplorer();
            else { renderExplorer(); ensureCensusRows(renderExplorer); }
          } }
      ].forEach(function (s) {
        var b = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(s.active), text: s.lbl });
        b.addEventListener('click', s.fn);
        scopeSeg.appendChild(b);
      });

      var search = el('input', { type: 'search', className: 'filter-search', placeholder: 'Search questions or products…', 'aria-label': 'Search cases' });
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
        (corpus.patterns || []).map(function (p) { return { k: p.key, lbl: p.shortName + ' (' + (patCounts[p.key] || 0) + ')' }; })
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

      var exportBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'CSV' });
      exportBtn.addEventListener('click', function () { exportFilteredCsv(getFilteredCases(corpus)); });

      root.appendChild(el('div', { className: 'linear-bar' }, scopeSeg, search, prodSel, morePop, exportBtn));

      // STRICT RECONCILIATION: count EVERY SINGLE row cleanly; NEVER merge candidate_edit (31) + draft_note_fix (1) = 32!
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

      // Guarantee bar sum === scopeSubset.length STRICTLY (show ALL products — zero silent .slice(0,6)!)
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
          el('strong', { text: 'Active Scope Breakdown (' + scopeSubset.length + ' threads · Click product to filter)' }),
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
        root.appendChild(el('p', { className: 'muted-note', text: censusRowsError ? ('Unable to load AI-screened rows (' + censusRowsError + ').') : 'Loading 457 AI-screened threads…' }));
      }
      root.appendChild(metaLine);
      root.appendChild(resultsHost);
      renderCasesResults(corpus, resultsHost, metaLine);
    } else if (explorerState.subtab === 'replies') {
      if (!Array.isArray(censusRows) && !censusRowsError) {
        ensureCensusRows(function () { if (explorerState.subtab === 'replies') renderExplorer(); });
      }
      var replies = getMergedCases(corpus).filter(function (c) { return !!c.replyDraft; });
      var curCnt = replies.filter(function (c) { return !c.isAiScreened; }).length;
      var aiCnt = replies.filter(function (c) { return !!c.isAiScreened; }).length;
      var fRow = el('div', { className: 'filter-row' });
      [
        { k: 'all', lbl: 'All (' + replies.length + ')' },
        { k: 'curated', lbl: 'Curated (' + curCnt + ')' },
        { k: 'aiCensus', lbl: 'AI · Pass-2 Checked, Unreviewed (' + aiCnt + ')' },
        { k: 'version', lbl: 'Confirms version' }
      ].forEach(function (sp) {
        var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(explorerState.replyFilter === sp.k), text: sp.lbl });
        b.addEventListener('click', function () { explorerState.replyFilter = sp.k; renderExplorer(); });
        fRow.appendChild(b);
      });
      root.appendChild(el('div', { className: 'linear-bar' }, fRow));
      var shown = replies.filter(function (c) {
        if (explorerState.replyFilter === 'curated') return !c.isAiScreened;
        if (explorerState.replyFilter === 'aiCensus') return !!c.isAiScreened;
        if (explorerState.replyFilter === 'version') return c.replyMeta && c.replyMeta.needsVersionPrompt;
        return true;
      });
      root.appendChild(el('p', { className: 'result-meta', text: shown.length + ' cited draft replies (' + curCnt + ' curated + ' + aiCnt + ' AI Pass-2 checked, awaiting human review)' }));
      shown.forEach(function (c) {
        var rm = c.replyMeta || {};
        var draft = humanizeReplyDraft(c);
        var cpBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy Reply' });
        cpBtn.addEventListener('click', function () { copyText(draft, 'Draft reply copied'); });
        root.appendChild(el('article', { className: 'reply-card' },
          el('div', { className: 'diff-card-head' },
            el('div', null,
              el('div', { className: 'diff-meta-row' },
                el('span', { className: 'pill is-ok', text: (c.productFamily || c.product) + (c.edition && c.edition !== 'Unspecified' ? ' · ' + c.edition : '') }),
                c.isAiScreened ? el('span', { className: 'pill is-ai-screened', text: 'AI · Pass-2 Checked (Awaiting Human Review)' }) : null,
                rm.needsVersionPrompt ? el('span', { className: 'pill is-warn', text: 'Confirms version' }) : null
              ),
              el('h3', { className: 'diff-card-title', text: cleanText(c.title) })
            ),
            cpBtn
          ),
          el('div', { className: 'reply-text', text: draft }),
          el('div', { className: 'diff-links' },
            isSafeUrl(c.docsUrl) ? el('a', { href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'TechDocs source ↗' }) : null,
            isSafeUrl(c.forumUrl) ? el('a', { href: c.forumUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Forum post ↗' }) : null
          )
        ));
      });
    } else {
      var gSearch = el('input', { type: 'search', className: 'filter-search', placeholder: 'Search terminology…', 'aria-label': 'Search glossary' });
      gSearch.value = explorerState.glossaryQuery;
      var gBody = el('tbody');
      function fillG() {
        var gq = explorerState.glossaryQuery.trim().toLowerCase();
        gBody.replaceChildren();
        (corpus.vocabGlossary || []).filter(function (g) {
          if (!gq) return true;
          return (g.devTerm + ' ' + g.officialTerm + ' ' + g.product + ' ' + g.edition).toLowerCase().indexOf(gq) !== -1;
        }).forEach(function (g) {
          gBody.appendChild(el('tr', null,
            el('td', { className: 'td-title', dataset: { label: 'Developer phrasing' }, text: g.devTerm }),
            el('td', { dataset: { label: 'Official term' } }, el('strong', { text: g.officialTerm })),
            el('td', { dataset: { label: 'Product' }, text: g.product }),
            el('td', { className: 'mono', dataset: { label: 'Edition' }, text: g.edition })
          ));
        });
      }
      gSearch.addEventListener('input', function () { explorerState.glossaryQuery = gSearch.value; fillG(); });
      fillG();
      root.appendChild(el('div', { className: 'linear-bar' }, gSearch));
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
        el('span', { className: 'pill is-ok', text: 'Recorded 20-case pilot (v1.0.0 · 8 rules → 10 in v1.1.0)' }),
        el('span', { className: 'pill is-neutral', text: 'Counted separately from the 682-thread audit' })
      ),
      el('h3', { className: 'diff-card-title', text: 'Recorded 20-case pilot outcome & honest live limits' }),
      el('div', { className: 'swarm-stats' },
        el('div', { className: 'scope-stat is-fix' }, el('p', { className: 'n', text: '10' }), el('p', { className: 'lbl', text: 'Suggested fixes (' + (sw.verifiedDrafts || 9) + ' drafted)' })),
        el('div', { className: 'scope-stat is-ok' }, el('p', { className: 'n', text: String(sw.noChangeControls || 5) }), el('p', { className: 'lbl', text: 'Clear guides unchanged' })),
        el('div', { className: 'scope-stat is-warn' }, el('p', { className: 'n', text: String(sw.needsDeviceInfo || 3) }), el('p', { className: 'lbl', text: 'Held for device info' })),
        el('div', { className: 'scope-stat is-danger' }, el('p', { className: 'n', text: String(sw.timedOutRetry || 2) }), el('p', { className: 'lbl', text: 'Timed out for retry' }))
      ),
      el('p', { className: 'muted-note', text: 'Honest live test note: Zero-key Quick Guide Check finishes in <560 ms with 0 false positives. Multi-agent Swarm runs are token-heavy (~7.5M tokens recorded for 20 cases); use Quick Guide Check first for day-to-day PR reviews.' })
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

    renderPortalHealthBars();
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
    populatePdfSummary(corpus);

    var skyRoot = document.getElementById('sky');
    if (skyRoot && window.ZebraKnowledgeUniverse) {
      universeApi = window.ZebraKnowledgeUniverse.mount({
        root: skyRoot,
        corpus: corpus,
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

  function boot() {
    initTheme();
    initTabKeyboard();
    initModals();
    initSubtabs();
    initDemoVideoFacade();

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
