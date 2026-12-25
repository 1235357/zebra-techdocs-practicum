/* Zebra TechDocs Flagship Report Portal Controller (v2 — Sunlit Paper 2.0)
 * Pure DOM creation (zero HTML injection, zero inline styling).
 * Harmonizes with legacy page.js (#doc=...) deep links.
 */
(function () {
  'use strict';

  var NS_SVG = 'http://www.w3.org/2000/svg';
  var THEME_KEY = 'zebra_portal_paper_theme';
  var THEMES = ['light', 'forest', 'dark'];
  var THEME_LABEL = {
    light: 'Sunlit Paper',
    forest: 'Forest',
    dark: 'Midnight'
  };
  var OUTCOME_LABEL = {
    candidate_edit: 'Suggested doc fix',
    keep_guide: 'Docs already clear',
    needs_evidence: 'Needs device details',
    draft_note_fix: 'Note correction',
    direct_scoped: 'Reply ready',
    conditional: 'Depends on edition',
    hold: 'Needs details',
    excluded: 'Outside scope',
    unresolved: 'Needs details',
    clarify: 'Clarify scope',
    no_change: 'Docs already clear',
    eligibility_unknown: 'Scope unclear',
    historical: 'Historical reference'
  };

  var COHORT_LABEL = {
    core54: 'Deep-reviewed 54',
    pilot50: 'Original-docs pilot',
    title107: 'Title audit',
    targeted7: 'Targeted EB/EHS',
    harness9: 'Assistant audit',
    aiCensus: 'Full-Census (AI)',
    historicalSO: 'Historical Stack Overflow'
  };

  var PATTERN_LABEL = {
    verification: 'Missing verification step',
    scope: 'Applicability unclear',
    findability: 'Scattered instructions',
    clarity: 'Wording conflicts',
    no_doc_gap: 'No doc gap',
    insufficient_info: 'Needs device/OS info',
    out_of_scope: 'Outside scope'
  };

  function canonForumUrl(u) {
    if (!u || typeof u !== 'string') return '';
    return u.trim().toLowerCase().split('#')[0].split('?')[0].replace(/\/+$/, '');
  }

  function unifiedProductFamily(c) {
    var raw = (c && (c.productFamily || c.product)) || 'Other';
    if (raw === 'EMDK / Xamarin') return 'EMDK / Xamarin / MAUI';
    if (raw === 'StageNow' || raw === 'MX') return 'StageNow / MX';
    return raw;
  }

  function normalizeCensusRow(r) {
    var ed = r.editionStated ? String(r.editionStated) : 'Unspecified';
    var fam = r.productFamily || 'Out of Scope';
    return {
      id: r.id,
      cohort: 'aiCensus',
      tier: 'ai_census',
      isAiScreened: true,
      title: r.title || '(Untitled thread)',
      forumUrl: r.forumUrl || '',
      docsUrl: r.matchedDocsUrl || '',
      matchedDocsTitle: r.matchedDocsTitle || '',
      product: fam,
      productFamily: fam,
      edition: ed,
      patternKey: r.patternKey || 'insufficient_info',
      outcome: r.outcome || 'needs_evidence',
      pass1Outcome: r.pass1Outcome || null,
      verifiedPass2: r.verifiedPass2,
      downgradedReason: r.downgradedReason || null,
      directDocCitation: !!r.directDocCitation,
      discoverySource: r.discoverySource || null,
      plainCause: r.plainCause || '',
      suggestedAction: r.suggestedAction || '',
      devTerm: r.devTerm || null,
      officialTerm: r.officialTerm || null,
      replyDraft: r.replyDraft || null,
      replyCount: r.replyCount != null ? r.replyCount : null,
      deviceValidation: 'NOT_RUN',
      replyMeta: r.replyDraft ? {
        needsVersionPrompt: ed === 'Unspecified',
        targetAnchor: r.matchedDocsTitle || null,
        isAiScreened: true,
        verifiedPass2: r.verifiedPass2 === true,
        nextStep: 'AI-screened draft (Pass-2 checked against saved TechDocs). Verify product version and exact URL before posting.',
        caveatReasons: ed === 'Unspecified' ? ['Thread did not state an explicit edition or version; confirm build before posting.'] : []
      } : null
    };
  }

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
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, String(attrs[k]));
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

  function csvSafe(val) {
    var s = val === null || val === undefined ? '' : String(val);
    if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function humanDec11Anchor(status) {
    if (status === 'found') return { label: 'Found', cls: 'is-ok' };
    if (status === 'not_found') return { label: 'Missing', cls: 'is-warn' };
    if (status === 'not_requested') return { label: 'No #anchor', cls: 'is-neutral' };
    return { label: 'Not checked', cls: 'is-neutral' };
  }

  function dec25StatusPill(c) {
    var lh = (c && c.linkHealth) || {};
    if (!c || !c.liveCheckedAt) {
      if (lh.docsHttp === 404) return { label: 'HTTP 404 (Dec 11)', cls: 'is-danger' };
      if (lh.docsHttp === 200) return { label: 'Live 200 (Dec 11)', cls: 'is-ok' };
      return { label: 'Not re-probed', cls: 'is-neutral' };
    }
    if (c.liveState20261225 === 'LIVE_200') {
      if (lh.docsHttp === 404) return { label: 'Recovered Live 200', cls: 'is-ok' };
      return { label: 'Live 200', cls: 'is-ok' };
    }
    if (c.liveState20261225 === 'ARCHIVE_STUB') {
      if (c.liveHttp20261225 === 404 && !c.liveArchiveRedirectTarget20261225) {
        return { label: 'HTTP 404 (no archive)', cls: 'is-danger' };
      }
      if (c.liveAnchorFound20261225 === false) {
        return { label: 'Archive Stub (no anchor)', cls: 'is-warn' };
      }
      return { label: 'Archive Stub', cls: 'is-warn' };
    }
    return { label: 'Not re-probed', cls: 'is-neutral' };
  }

  function dec25AnchorPill(c) {
    var lh = (c && c.linkHealth) || {};
    if (!c || !c.liveCheckedAt) return humanDec11Anchor(lh.anchorStatus);
    if (c.liveAnchorFound20261225 === true) return { label: 'Anchor Verified', cls: 'is-ok' };
    if (c.liveAnchorFound20261225 === false) {
      if (c.liveHttp20261225 === 404 && !c.liveArchiveRedirectTarget20261225) {
        return { label: 'No page (404)', cls: 'is-danger' };
      }
      if (c.liveIsArchiveStub20261225) return { label: 'Missing (archive stub)', cls: 'is-warn' };
      return { label: 'Anchor Missing', cls: 'is-warn' };
    }
    return { label: 'No #anchor', cls: 'is-neutral' };
  }

  function linkHealthPill(lh, redacted, caseObj) {
    if (redacted) return { label: 'Redacted thread', cls: 'is-neutral' };
    if (caseObj && caseObj.liveCheckedAt) return dec25StatusPill(caseObj);
    if (!lh || typeof lh !== 'object') return { label: 'Archived snapshot', cls: 'is-neutral' };
    if (lh.docsHttp === 404) return { label: 'HTTP 404 (Dec 11)', cls: 'is-danger' };
    if (lh.anchorStatus === 'not_found') return { label: 'Archive Stub', cls: 'is-warn' };
    if (lh.docsHttp === 200) return { label: 'Live 200 (Dec 11)', cls: 'is-ok' };
    return { label: 'Archived snapshot', cls: 'is-neutral' };
  }

  function parseMarkedDiff(markedStr, target) {
    target.replaceChildren();
    var text = String(markedStr || '');
    var re = /\[-([\s\S]*?)-\]|\{\+([\s\S]*?)\+\}/g;
    var last = 0;
    var prevTag = null;
    var prevText = '';
    var m;
    while ((m = re.exec(text)) !== null) {
      var gap = m.index > last ? text.slice(last, m.index) : '';
      if (gap) {
        target.appendChild(document.createTextNode(gap));
        prevTag = null;
        prevText = gap;
      }
      var isDel = m[1] !== undefined;
      var inner = isDel ? m[1] : m[2];
      // Ensure adjacent <del>/<ins> pairs never visually or textually jam together.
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

  var toastTimer = null;
  function clearToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    var t = document.getElementById('portal-toast');
    if (t) t.classList.remove('is-visible');
  }
  function showToast(msg) {
    var t = document.getElementById('portal-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-visible'); }, 2600);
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

  // Theme management
  var universeApi = null;
  var currentCorpus = null;
  var censusSummary = null;
  var liveBrowse = null;
  var censusRows = null;
  var censusRowsPromise = null;
  var censusRowsError = null;
  function applyTheme(theme) {
    var t = THEMES.indexOf(theme) !== -1 ? theme : 'light';
    document.documentElement.setAttribute('data-paper', t);
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      var nextTheme = THEMES[(THEMES.indexOf(t) + 1) % THEMES.length];
      btn.setAttribute('aria-label', 'Switch theme (current: ' + THEME_LABEL[t] + ', next: ' + THEME_LABEL[nextTheme] + ')');
      var lbl = document.getElementById('theme-toggle-label');
      if (lbl) lbl.textContent = THEME_LABEL[t];
    }
    try { localStorage.setItem(THEME_KEY, t); } catch (_err) { /* ignore private storage errors */ }
    if (universeApi && universeApi.refreshTheme) universeApi.refreshTheme();
    if (currentCorpus) {
      renderPatternChart(currentCorpus);
      renderForumFootprint(currentCorpus);
    }
    if (censusSummary) {
      renderCensusIntelligence(censusSummary);
    }
    if (liveBrowse) {
      renderLiveBrowseHighlights(liveBrowse);
    }
  }

  function initTheme() {
    var saved = 'light';
    try {
      var raw = localStorage.getItem(THEME_KEY);
      if (THEMES.indexOf(raw) !== -1) saved = raw;
    } catch (_err) { /* default light */ }
    applyTheme(saved);
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', function () {
        var cur = document.documentElement.getAttribute('data-paper') || 'light';
        var next = THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length];
        applyTheme(next);
      });
    }
  }

  // Tab ARIA sync + active pill state + keyboard arrow support (works alongside page.js!)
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
      else if (/^#(?:agent-progress|tool-demo|forge-demo)$/.test(h)) activeKey = 'tool';
    }
    var tabs = Array.prototype.slice.call(document.querySelectorAll('#portal-tabs [data-portal-tab]'));
    tabs.forEach(function (tab) {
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

  function initTabKeyboard() {
    var nav = document.getElementById('portal-tabs');
    if (!nav) return;
    var tabs = Array.prototype.slice.call(nav.querySelectorAll('[data-portal-tab]'));
    nav.addEventListener('keydown', function (ev) {
      var idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      var nextIdx = -1;
      if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'Home') nextIdx = 0;
      else if (ev.key === 'End') nextIdx = tabs.length - 1;
      if (nextIdx !== -1) {
        ev.preventDefault();
        tabs[nextIdx].focus();
        tabs[nextIdx].click();
      }
    });
    window.addEventListener('hashchange', function () {
      clearToast();
      setTimeout(function () {
        syncTabsAria();
        var h = window.location.hash || '';
        if (/^#(?:findings|live-techdocs-audit|cases|agent-progress)$/.test(h)) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }, 0);
    });
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        clearToast();
        setTimeout(function () {
          syncTabsAria();
          window.scrollTo({ top: 0, behavior: 'auto' });
        }, 0);
      });
    });
    setTimeout(syncTabsAria, 0);
  }

  // Modals (PDF Preview with crisp Sunlit Paper 2-page fallback + Screenshot Lightbox)
  var pdfSizeLabel = '1011 KiB';
  function populatePdfSummary(corpus) {
    var host = document.getElementById('pdf-modal-summary');
    if (!host || !corpus) return;
    var t = corpus.totals || {};
    var sw = corpus.liveSwarmHighlight || {};
    var cs = censusSummary;
    var totalUnique = (cs && cs.reconciliation && cs.reconciliation.combinedUniqueZebraThreads) || t.uniqueZebraUrls || 682;
    var totalReplies = (t.replyCandidates || 39) + ((cs && cs.outcomeBreakdown && cs.outcomeBreakdown.netNewAiCensus && cs.outcomeBreakdown.netNewAiCensus.keep_guide && cs.outcomeBreakdown.netNewAiCensus.keep_guide.count) || 15);
    host.replaceChildren(
      el('p', { className: 'pdf-preview-kicker', text: 'Inline PDF viewer unavailable or switched to summary preview — open or download the full 2-page PDF above.' }),
      el('div', { className: 'pdf-preview-grid' },
        el('article', { className: 'pdf-preview-card' },
          el('div', { className: 'diff-meta-row' },
            el('span', { className: 'pill is-accent', text: 'Page 1 of 2' }),
            el('span', { className: 'mono', text: 'Executive Summary' })
          ),
          el('h4', { text: 'Fix the pattern, not fifty threads.' }),
          el('ul', { className: 'pdf-preview-list' },
            el('li', { text: totalUnique + ' unique Zebra forum threads analyzed (611 confirmed MC SW: Core 54 deep + 557 AI-screened; +38 out-of-scope; +33 RFID-only).' }),
            el('li', { text: 'Core 54 → Full 611 shift: findability jumps 20.4% → 51.8% (+31.4 pts among doc-gap threads); 56.3% lack OS/device/SDK info.' }),
            el('li', { text: (t.liveFindings || 9) + ' confirmed live disagreements (pending sign-off; 1 ButtonBar template spans 50 pages).' }),
            el('li', { text: totalReplies + ' draft replies (' + (t.replyCandidates || 39) + ' curated + 15 Pass-2-verified AI); 69 Hold + 4 eligibility unknown deferred.' }),
            el('li', { text: 'Hardware tests: 0/57 (54 Zebra + 3 historical SO; not run).' })
          )
        ),
        el('article', { className: 'pdf-preview-card' },
          el('div', { className: 'diff-meta-row' },
            el('span', { className: 'pill is-ok', text: 'Page 2 of 2' }),
            el('span', { className: 'mono', text: 'Leaderboard & Limits' })
          ),
          el('h4', { text: 'Live disagreements, Top-5 gap pages & audit limits' }),
          el('ul', { className: 'pdf-preview-list' },
            el('li', { text: 'Top-5 coverage-gap TechDocs pages (Top 15 = 159/434, 36.6%): gettingstarted (24), emdk setup (13), ehs settings (13), tutbluetoothscannerapi (13), oeminfo/consume (12).' }),
            el('li', { text: 'Dec 25 live check (79 core + 20 census URLs): 9/9 live disagreements active; Top-20 census check 19 Live 200 · 1 Archive Stub (emdk-for-xamarin/5-0).' }),
            el('li', { text: 'Pass-2 skeptic audit caught & downgraded 7/35 (20.0%) ungrounded Pass-1 claims to Needs Info; 0 Zebra-approved edits.' }),
            el('li', { text: 'Assistant pilot (v1.0.0 local model): ' + (sw.curatedCases || 20) + ' cases, 0 HTTP 4xx/5xx, ' + (sw.timedOutRetry || 2) + ' client timeouts, ' + (sw.verifiedDrafts || 9) + ' citation-checked drafts.' })
          )
        )
      )
    );
  }

  function refreshPdfByteSize() {
    var meta = document.getElementById('pdf-modal-meta');
    if (!meta || typeof fetch !== 'function') return;
    fetch('/document-reader/Zebra_Executive_Brief_2p.pdf', { method: 'HEAD', credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) return;
        var len = parseInt(r.headers.get('content-length') || '', 10);
        if (len > 0) {
          pdfSizeLabel = (len / 1024).toFixed(0) + ' KiB';
          meta.textContent = 'Self-hosted Zebra_Executive_Brief_2p.pdf (2 pages · ' + pdfSizeLabel + '). Use "Open in new tab" or "Download PDF" above to view or print the full vector PDF.';
        }
      })
      .catch(function () { /* keep static fallback */ });
  }

  function initModals() {
    var pdfDialog = document.getElementById('pdf-modal');
    var pdfFrame = document.getElementById('pdf-modal-frame');
    var pdfSummary = document.getElementById('pdf-modal-summary');
    var pdfToggle = document.getElementById('pdf-modal-toggle-view');
    var pdfClose = document.getElementById('pdf-modal-close');
    var lastTrigger = null;
    var showingSummary = false;

    function setPdfMode(useSummary) {
      showingSummary = !!useSummary;
      if (pdfSummary) pdfSummary.hidden = !showingSummary;
      if (pdfFrame) {
        pdfFrame.hidden = showingSummary;
        if (!showingSummary && !pdfFrame.getAttribute('src')) {
          pdfFrame.setAttribute('src', '/document-reader/Zebra_Executive_Brief_2p.pdf');
        }
      }
      if (pdfToggle) {
        pdfToggle.hidden = false;
        pdfToggle.textContent = showingSummary ? 'Show inline PDF' : 'Show summary preview';
      }
    }

    if (pdfToggle) {
      pdfToggle.addEventListener('click', function () {
        setPdfMode(!showingSummary);
      });
    }

    document.querySelectorAll('[data-open-pdf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        lastTrigger = btn;
        refreshPdfByteSize();
        var canInlinePdf = (typeof navigator !== 'undefined' && navigator.pdfViewerEnabled === true) && window.innerWidth > 760;
        setPdfMode(!canInlinePdf);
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

    var exploreBtn = document.getElementById('hero-explore-map');
    if (exploreBtn) {
      exploreBtn.addEventListener('click', function () {
        var sky = document.getElementById('sky');
        if (sky) sky.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  function openLightbox(caseObj) {
    var lbDialog = document.getElementById('lightbox-modal');
    var lbTitle = document.getElementById('lightbox-title');
    var lbBody = document.getElementById('lightbox-body');
    if (!lbDialog || !lbBody || !caseObj) return;
    lbTitle.textContent = caseObj.title;
    lbBody.replaceChildren();
    var sc = caseObj.screenshots || {};
    var lh = caseObj.linkHealth || {};
    var panes = [];
    var fSrc = sc.forum || sc.forumReading;
    var dSrc = sc.docs || sc.docsReading;
    var forumCap = lh.forumHttp === 403
      ? 'bot-blocked (HTTP 403, archived copy shown)'
      : (lh.forumHttp ? 'HTTP ' + lh.forumHttp : 'not checked');
    var docsCap;
    if (caseObj.liveCheckedAt) {
      var st = dec25StatusPill(caseObj).label;
      var anc = caseObj.liveAnchorFound20261225 === true ? ' · #anchor verified'
        : (caseObj.liveAnchorFound20261225 === false ? ' · #anchor missing' : '');
      docsCap = 'Dec 25 live check: ' + st + anc;
    } else {
      docsCap = 'Dec 11 check: ' + (lh.docsHttp ? 'HTTP ' + lh.docsHttp : 'not checked');
    }
    if (isSafeUrl(fSrc)) panes.push({ src: fSrc, cap: 'Archived forum excerpt (Oct 26 snapshot) · live forum ' + forumCap });
    if (isSafeUrl(dSrc)) panes.push({ src: dSrc, cap: 'Highlighted TechDocs excerpt · ' + docsCap });
    lbBody.classList.toggle('is-single', panes.length <= 1);
    panes.forEach(function (p) {
      lbBody.appendChild(el('figure', { className: 'lightbox-pane' },
        el('img', { src: p.src, alt: p.cap }),
        el('figcaption', { text: p.cap })
      ));
    });
    if (typeof lbDialog.showModal === 'function') lbDialog.showModal();
  }

  // Pattern x Disposition SVG chart (Atkinson fonts)
  function renderPatternChart(corpus) {
    var wrap = document.getElementById('pattern-chart-wrap');
    if (!wrap) return;
    wrap.replaceChildren();

    var isDark = document.documentElement.getAttribute('data-paper') === 'dark';
    var ink = isDark ? '#eceae4' : '#121417';
    var muted = isDark ? '#9ca3b0' : '#555b68';
    var rowHover = isDark ? '#212630' : '#f3f3ef';
    var track = isDark ? '#232830' : '#ecebe6';
    var colors = {
      edit: isDark ? '#6fc7ae' : '#155e4a',
      keep: isDark ? '#8ab0ff' : '#002fa7',
      ev: isDark ? '#e5be73' : '#8c5a18',
      note: isDark ? '#b6abeb' : '#4e4480'
    };

    var width = 760;
    var rowH = 44;
    var padTop = 10;
    var labelW = 225;
    var barMaxW = 455;
    var maxTotal = 20;
    var height = padTop + corpus.patterns.length * rowH + 14;

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      class: 'chart-svg',
      role: 'img',
      'aria-label': 'Core 54 recurring documentation patterns broken down by editorial outcome'
    });

    corpus.patterns.forEach(function (p, i) {
      var y = padTop + i * rowH;
      var g = svgEl('g', { class: 'chart-row-hit', tabindex: '0', role: 'button', 'aria-label': p.name + ': ' + p.total + ' cases. Click to filter.' });
      g.appendChild(svgEl('rect', { x: 0, y: y, width: width, height: rowH - 4, rx: 6, fill: rowHover, opacity: 0, class: 'chart-row-bg' }));

      var lbl = svgEl('text', {
        x: 8, y: y + 20, fill: ink,
        'font-family': 'Atkinson Hyperlegible Next, sans-serif',
        'font-size': 13.5, 'font-weight': 600,
        'dominant-baseline': 'middle'
      });
      lbl.textContent = p.name;
      g.appendChild(lbl);

      g.appendChild(svgEl('rect', { x: labelW, y: y + 8, width: barMaxW, height: 24, rx: 4, fill: track }));

      var segs = [
        { val: p.outcomes.candidate_edit || 0, color: colors.edit, name: 'Candidate edit' },
        { val: p.outcomes.keep_guide || 0, color: colors.keep, name: 'Keep guide' },
        { val: p.outcomes.needs_evidence || 0, color: colors.ev, name: 'Needs evidence' },
        { val: p.outcomes.draft_note_fix || 0, color: colors.note, name: 'Draft note fix' }
      ];
      var cx = labelW;
      segs.forEach(function (seg) {
        if (seg.val <= 0) return;
        var sw = (seg.val / maxTotal) * barMaxW;
        g.appendChild(svgEl('rect', { x: cx, y: y + 8, width: Math.max(4, sw - 1), height: 24, rx: 3, fill: seg.color }));
        if (sw >= 22) {
          var nt = svgEl('text', {
            x: cx + sw * 0.5, y: y + 20.5,
            fill: isDark ? '#121417' : '#fffefa',
            'font-family': 'Atkinson Hyperlegible Mono, monospace',
            'font-size': 11, 'font-weight': 600,
            'text-anchor': 'middle', 'dominant-baseline': 'middle'
          });
          nt.textContent = String(seg.val);
          g.appendChild(nt);
        }
        cx += sw;
      });

      var tot = svgEl('text', {
        x: labelW + barMaxW + 14, y: y + 20.5, fill: muted,
        'font-family': 'Atkinson Hyperlegible Mono, monospace',
        'font-size': 12.5, 'font-weight': 600,
        'dominant-baseline': 'middle'
      });
      tot.textContent = p.total + ' / 54';
      g.appendChild(tot);

      var onPick = function () { filterCasesByPattern(p.key); };
      g.addEventListener('click', onPick);
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onPick(); } });
      svg.appendChild(g);
    });

    wrap.appendChild(svg);
  }

  // Writer Check Cards (inside #patterns)
  function formatLeaveAlone(la) {
    if (!la) return { title: '', why: '', url: '' };
    if (typeof la === 'string') return { title: '', why: la, url: '' };
    return { title: la.title || '', why: la.why || '', url: la.url || '' };
  }

  function renderWriterChecks(corpus) {
    var grid = document.getElementById('writer-checks-grid');
    if (!grid) return;
    grid.replaceChildren();
    corpus.patterns.forEach(function (p) {
      var la = formatLeaveAlone(p.leaveAloneExample);
      var laText = la.title ? (la.title + ' — ' + la.why) : la.why;
      var checklistMd = '## Writer Check: ' + p.name + ' (' + p.total + ' core cases)\n' +
        p.writerCheck + '\n\n' +
        (p.cmsChecklist || []).map(function (item) { return '- [ ] ' + item; }).join('\n') +
        '\n\nLeave alone when: ' + laText;

      var copyBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy Checklist' });
      copyBtn.addEventListener('click', function () { copyText(checklistMd, 'Checklist copied'); });

      var filterBtn = el('button', { type: 'button', className: 'btn-quiet btn-sm', text: 'View ' + p.total + ' cases →' });
      filterBtn.addEventListener('click', function () { filterCasesByPattern(p.key); });

      var laNode = el('p', { className: 'leave-alone' },
        el('strong', { text: 'Leave alone: ' }),
        la.title && isSafeUrl(la.url)
          ? el('a', { href: la.url, target: '_blank', rel: 'noopener noreferrer', text: la.title })
          : (la.title ? el('strong', { text: la.title }) : null),
        la.title ? ' — ' : null,
        la.why
      );

      var card = el('article', { className: 'check-card', dataset: { pattern: p.key } },
        el('div', { className: 'check-card-head' },
          el('span', { className: 'pill is-neutral', text: p.shortName }),
          el('span', { className: 'mono', text: p.total + ' of 54 threads' })
        ),
        el('h3', { text: p.name }),
        el('p', { className: 'check-rule' }, el('strong', { text: 'Writer habit: ' }), p.writerCheck),
        laNode,
        el('ul', { className: 'checklist-items' },
          (p.cmsChecklist || []).map(function (item) { return el('li', { text: item }); })
        ),
        el('div', { className: 'check-card-foot' }, copyBtn, filterBtn)
      );
      grid.appendChild(card);
    });
  }

  function renderForumFootprint(corpus) {
    var mount = document.getElementById('forum-footprint-mount');
    var fp = corpus && corpus.forumFootprint;
    if (!mount || !fp) return;
    mount.replaceChildren();

    var isDark = document.documentElement.getAttribute('data-paper') === 'dark';
    var accentCol = isDark ? '#8ab0ff' : '#002fa7';
    var okCol = isDark ? '#6fc7ae' : '#155e4a';
    var trackCol = isDark ? '#252b34' : '#ecebe6';

    function makeBarSvg(pct, color) {
      var w = Math.max(8, Math.min(400, Math.round((Number(pct) || 0) * 4)));
      return svgEl('svg', { viewBox: '0 0 400 8', class: 'fp-bar-svg', 'aria-hidden': 'true' },
        svgEl('rect', { x: 0, y: 0, width: 400, height: 8, rx: 4, fill: trackCol }),
        svgEl('rect', { x: 0, y: 0, width: w, height: 8, rx: 4, fill: color })
      );
    }

    var prodMax = Math.max.apply(null, (fp.products || []).map(function (x) { return x.threads; }).concat([1]));
    var prodList = el('div', { className: 'fp-list' });
    (fp.products || []).forEach(function (item) {
      var pct = (item.threads / prodMax) * 100;
      prodList.appendChild(el('div', { className: 'fp-row' },
        el('div', { className: 'fp-row-head' },
          el('span', { text: item.name }),
          el('span', { className: 'fp-row-val', text: item.threads + ' threads' })
        ),
        makeBarSvg(pct, accentCol)
      ));
    });

    var topicList = el('div', { className: 'fp-list' });
    (fp.painTopics || []).forEach(function (item) {
      topicList.appendChild(el('div', { className: 'fp-row' },
        el('div', { className: 'fp-row-head' },
          el('span', { text: item.name }),
          el('span', { className: 'fp-row-val', text: item.threads + ' (' + item.sharePct.toFixed(1) + '%)' })
        ),
        makeBarSvg(item.sharePct, okCol)
      ));
    });

    mount.appendChild(el('article', { className: 'fp-card' },
      el('h3', { text: 'Threads by Mobile Computing product' }),
      el('p', { className: 'fp-sub', text: '634 threads explicitly mentioning Zebra Mobile Computing software (Oct 26 archive).' }),
      prodList
    ));
    mount.appendChild(el('article', { className: 'fp-card' },
      el('h3', { text: 'Most frequent developer friction themes' }),
      el('p', { className: 'fp-sub', text: 'Share of the 634 Mobile Computing threads mentioning each workflow hurdle.' }),
      topicList
    ));
    mount.appendChild(el('p', { className: 'fp-note' },
      el('strong', { text: 'Counting note: ' }),
      fp.multiLabelNote
    ));
  }

  // Full-Population Census Intelligence (N = 611 confirmed MC SW, 682 unique Zebra URLs)
  function shortTechDocsPath(url) {
    return String(url || '').replace(/^https:\/\/techdocs\.zebra\.com\//, '');
  }

  function heatClass(count, rowTotal) {
    if (!count || count <= 0) return 'hm-0';
    var pct = rowTotal > 0 ? (count / rowTotal) * 100 : 0;
    if (pct >= 45) return 'hm-4';
    if (pct >= 25) return 'hm-3';
    if (pct >= 12) return 'hm-2';
    return 'hm-1';
  }

  function jumpToCensusFilter(opts) {
    ensureCensusRows(function () {
      explorerState.subtab = 'cases';
      explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: true, historicalSO: false };
      explorerState.pattern = (opts && opts.pattern) || 'all';
      explorerState.product = (opts && opts.product) || 'all';
      explorerState.query = '';
      explorerState.cardsLimit = 120;
      explorerState.tableLimit = 150;
      jumpToTab('#cases', function () {
        renderExplorer();
        var anchor = document.getElementById('cases');
        if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  function renderCensusIntelligence(summary) {
    var mount = document.getElementById('census-intelligence-mount');
    if (!mount || !summary) return;
    mount.replaceChildren();

    var paper = document.documentElement.getAttribute('data-paper') || 'light';
    var isDark = paper === 'dark';
    var ink = isDark ? '#eceae4' : (paper === 'forest' ? '#18261d' : '#121417');
    var muted = isDark ? '#9ca3b0' : (paper === 'forest' ? '#506357' : '#555b68');
    var track = isDark ? '#232830' : (paper === 'forest' ? '#e3ece0' : '#ecebe6');
    var coreCol = isDark ? '#707887' : (paper === 'forest' ? '#819385' : '#8c9099');
    var fullCol = isDark ? '#8ab0ff' : (paper === 'forest' ? '#1d3b2a' : '#002fa7');
    var hoverBg = isDark ? '#212630' : (paper === 'forest' ? '#edf2ea' : '#f3f3ef');

    var rec = summary.reconciliation || {};
    var ps = summary.passStats || {};
    var cmp = summary.core54VsFullComparison || {};
    var mat = summary.productPatternMatrix || {};
    var lb = summary.coverageGapLeaderboard || {};
    var l20 = summary.liveCheckTop20 || {};
    var fun = (summary.funnel && summary.funnel.censusReaderReconciliation) || {};

    // 1. Calm 4-stat KPI strip
    mount.appendChild(el('div', { className: 'census-kpi-strip' },
      el('div', { className: 'census-kpi-item' },
        el('p', { className: 'ck-num', text: String(rec.combinedUniqueZebraThreads || 682) }),
        el('p', { className: 'ck-lbl', text: 'Unique Zebra URLs analyzed' }),
        el('p', { className: 'ck-sub', text: (mat.totalInScope || 611) + ' MC SW + ' + (fun.aiOutOfScope || 38) + ' out-of-scope + ' + (rec.corpusV2RfidOutsideMcSw || 33) + ' RFID-only' })
      ),
      el('div', { className: 'census-kpi-item is-accent' },
        el('p', { className: 'ck-num', text: '+31.4 pts' }),
        el('p', { className: 'ck-lbl', text: 'Findability share shift' }),
        el('p', { className: 'ck-sub', text: '20.4% Core 54 → 51.8% Full 611 doc-gap (n = 253)' })
      ),
      el('div', { className: 'census-kpi-item' },
        el('p', { className: 'ck-num', text: String((mat.columnPct && mat.columnPct.insufficient_info != null ? mat.columnPct.insufficient_info.toFixed(1) : '56.3') + '%') }),
        el('p', { className: 'ck-lbl', text: 'Lack OS, device, or SDK info' }),
        el('p', { className: 'ck-sub', text: ((mat.columnTotals && mat.columnTotals.insufficient_info) || 344) + ' / ' + (mat.totalInScope || 611) + ' open-forum MC SW posts' })
      ),
      el('div', { className: 'census-kpi-item' },
        el('p', { className: 'ck-num', text: String((ps.pass2DowngradeRatePct != null ? ps.pass2DowngradeRatePct.toFixed(1) : '20.0') + '%') }),
        el('p', { className: 'ck-lbl', text: 'Pass-2 skeptic catch rate' }),
        el('p', { className: 'ck-sub', text: (ps.pass2Downgraded || 7) + ' / ' + (ps.pass2Checked || 35) + ' claims downgraded to Needs Info' })
      )
    ));

    // 2. Panel A: Core 54 vs Full 611 Pattern Shift SVG
    var shiftOrder = ['findability', 'verification', 'scope', 'clarity'];
    var shiftLabelMap = {
      findability: 'Findability (scattered steps)',
      verification: 'Verification step missing',
      scope: 'Scope & version unclear',
      clarity: 'Wording conflicts'
    };
    var byKey = {};
    (cmp.patterns || []).forEach(function (p) { byKey[p.patternKey] = p; });
    var shiftRows = shiftOrder.map(function (k) { return byKey[k]; }).filter(Boolean);

    var svgW = 780;
    var rowH = 54;
    var padTop = 10;
    var lblW = 215;
    var barMaxW = 410;
    var maxPct = 60;
    var svgH = padTop + shiftRows.length * rowH + 8;

    var shiftSvg = svgEl('svg', {
      viewBox: '0 0 ' + svgW + ' ' + svgH,
      class: 'chart-svg',
      role: 'img',
      'aria-label': 'Core 54 versus Full 611 doc-gap pattern share comparison showing findability jumping from 20.4% to 51.8%'
    });

    shiftRows.forEach(function (r, idx) {
      var y = padTop + idx * rowH;
      var cPct = Number(r.core54ShareAmong4GapPct != null ? r.core54ShareAmong4GapPct : r.core54Pct) || 0;
      var fPct = Number(r.fullShareAmong4GapPct != null ? r.fullShareAmong4GapPct : r.fullPct) || 0;
      var delta = Number(r.deltaAmong4GapPts != null ? r.deltaAmong4GapPts : (fPct - cPct));
      var dStr = (delta > 0 ? '+' : '') + delta.toFixed(1) + ' pts';

      var g = svgEl('g', {
        class: 'chart-row-hit',
        tabindex: '0',
        role: 'button',
        'aria-label': shiftLabelMap[r.patternKey] + ': Core 54 ' + cPct.toFixed(1) + '%, Full 611 ' + fPct.toFixed(1) + '% (' + dStr + '). Click to inspect cases.'
      });
      g.appendChild(svgEl('rect', { x: 0, y: y - 2, width: svgW, height: rowH - 6, rx: 6, fill: hoverBg, opacity: 0, class: 'chart-row-bg' }));

      var lbl = svgEl('text', {
        x: 6, y: y + 22, fill: ink,
        'font-family': 'Atkinson Hyperlegible Next, sans-serif',
        'font-size': 13.5, 'font-weight': r.patternKey === 'findability' ? 700 : 600,
        'dominant-baseline': 'middle'
      });
      lbl.textContent = shiftLabelMap[r.patternKey] || r.patternKey;
      g.appendChild(lbl);

      // Core 54 upper bar
      g.appendChild(svgEl('rect', { x: lblW, y: y + 6, width: barMaxW, height: 13, rx: 3, fill: track }));
      g.appendChild(svgEl('rect', { x: lblW, y: y + 6, width: Math.max(4, (cPct / maxPct) * barMaxW), height: 13, rx: 3, fill: coreCol }));
      var ct = svgEl('text', {
        x: lblW + Math.min(barMaxW - 2, (cPct / maxPct) * barMaxW + 7), y: y + 12.8, fill: muted,
        'font-family': 'Atkinson Hyperlegible Mono, monospace',
        'font-size': 10.5, 'font-weight': 560, 'dominant-baseline': 'middle'
      });
      ct.textContent = cPct.toFixed(1) + '%';
      g.appendChild(ct);

      // Full 611 lower bar
      g.appendChild(svgEl('rect', { x: lblW, y: y + 24, width: barMaxW, height: 15, rx: 3, fill: track }));
      g.appendChild(svgEl('rect', { x: lblW, y: y + 24, width: Math.max(4, (fPct / maxPct) * barMaxW), height: 15, rx: 3, fill: fullCol }));
      var ft = svgEl('text', {
        x: lblW + Math.min(barMaxW - 2, (fPct / maxPct) * barMaxW + 7), y: y + 31.8, fill: ink,
        'font-family': 'Atkinson Hyperlegible Mono, monospace',
        'font-size': 11, 'font-weight': 680, 'dominant-baseline': 'middle'
      });
      ft.textContent = fPct.toFixed(1) + '% (' + r.fullCount + ')';
      g.appendChild(ft);

      // Delta column
      var dt = svgEl('text', {
        x: svgW - 8, y: y + 23, fill: r.patternKey === 'findability' ? fullCol : muted,
        'font-family': 'Atkinson Hyperlegible Mono, monospace',
        'font-size': 12.5, 'font-weight': 700, 'text-anchor': 'end', 'dominant-baseline': 'middle'
      });
      dt.textContent = dStr;
      g.appendChild(dt);

      var onPick = function () { jumpToCensusFilter({ pattern: r.patternKey }); };
      g.addEventListener('click', onPick);
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onPick(); } });
      shiftSvg.appendChild(g);
    });

    mount.appendChild(el('div', { className: 'census-subsection' },
      el('div', { className: 'census-sub-head' },
        el('h3', { text: 'A. Core 54 vs. Full 611 pattern shift' }),
        el('span', { className: 'census-sub-meta', text: 'Share among doc-gap threads (n = 54 vs. n = 253)' })
      ),
      el('div', { className: 'census-shift-shell' },
        el('div', { className: 'chart-svg-wrap' }, shiftSvg),
        el('div', { className: 'census-shift-legend' },
          el('div', { className: 'census-shift-keys' },
            el('span', null, el('i', { className: 'chart-dot cd-core', 'aria-hidden': 'true' }), 'Core 54 (URL-linked, deep-reviewed)'),
            el('span', null, el('i', { className: 'chart-dot cd-full', 'aria-hidden': 'true' }), 'Full 611 doc-gap subset (n = 253; 54 deep + 199 AI)')
          ),
          el('span', { className: 'mono', text: 'Excludes 344 needing OS/device/SDK info + 14 with no doc gap' })
        )
      )
    ));

    // 3. Panel B: Product x Pattern Heatmap Matrix (N = 611)
    var pKeys = ['verification', 'scope', 'findability', 'clarity', 'no_doc_gap', 'insufficient_info'];
    var rowsSorted = (mat.rows || []).slice().sort(function (a, b) { return b.total - a.total; });
    var hBody = el('tbody');
    rowsSorted.forEach(function (row) {
      var prodBtn = el('button', { type: 'button', className: 'hm-prod-btn', text: row.productFamily });
      prodBtn.addEventListener('click', function () { jumpToCensusFilter({ product: row.productFamily }); });
      var tds = [
        el('td', null, prodBtn),
        el('td', { className: 'hm-cell' }, String(row.total), el('span', { className: 'hm-pct', text: row.sharePct.toFixed(1) + '%' }))
      ];
      pKeys.forEach(function (pk) {
        var val = (row.patterns && row.patterns[pk]) || 0;
        var pct = (row.patternPct && row.patternPct[pk]) || 0;
        tds.push(el('td', { className: 'hm-cell ' + heatClass(val, row.total) },
          String(val),
          val > 0 ? el('span', { className: 'hm-pct', text: pct.toFixed(0) + '%' }) : null
        ));
      });
      var oc = row.outcomes || {};
      tds.push(el('td', { className: 'hm-cell', text: (oc.candidate_edit || 0) + ' / ' + (oc.keep_guide || 0) }));
      hBody.appendChild(el('tr', null, tds));
    });
    var ctTotals = mat.columnTotals || {};
    var ctPct = mat.columnPct || {};
    var totalOut = (summary.outcomeBreakdown && summary.outcomeBreakdown.fullInScopeCombined) || {};
    var editTot = (totalOut.candidate_edit && totalOut.candidate_edit.count) || 42;
    var keepTot = (totalOut.keep_guide && totalOut.keep_guide.count) || 32;
    var totalRowTds = [
      el('td', { text: 'Total (confirmed MC SW)' }),
      el('td', { className: 'hm-cell' }, String(mat.totalInScope || 611), el('span', { className: 'hm-pct', text: '100%' }))
    ];
    pKeys.forEach(function (pk) {
      var val = ctTotals[pk] || 0;
      var pct = ctPct[pk] || 0;
      totalRowTds.push(el('td', { className: 'hm-cell' }, String(val), el('span', { className: 'hm-pct', text: pct.toFixed(1) + '%' })));
    });
    totalRowTds.push(el('td', { className: 'hm-cell', text: editTot + ' / ' + keepTot }));
    hBody.appendChild(el('tr', { className: 'hm-total-row' }, totalRowTds));

    mount.appendChild(el('div', { className: 'census-subsection' },
      el('div', { className: 'census-sub-head' },
        el('h3', { text: 'B. Product × Pattern matrix (N = 611)' }),
        el('span', { className: 'census-sub-meta', text: 'Core 54 authoritative + 557 AI-screened · click any family to filter' })
      ),
      el('div', { className: 'table-wrap' },
        el('table', { className: 'editorial-table heatmap-table' },
          el('thead', null, el('tr', null,
            el('th', { text: 'Product family' }),
            el('th', { text: 'Threads' }),
            el('th', { text: 'Verification' }),
            el('th', { text: 'Scope' }),
            el('th', { text: 'Findability' }),
            el('th', { text: 'Clarity' }),
            el('th', { text: 'No Gap' }),
            el('th', { text: 'Needs Info' }),
            el('th', { text: 'Edit / Keep' })
          )),
          hBody
        )
      )
    ));

    // 4. Panel C: Kapa.ai-Style Coverage Gap Leaderboard (Top 15 TechDocs Pages)
    var lbPages = lb.pages || [];
    var lbMax = Math.max.apply(null, lbPages.map(function (p) { return p.totalThreads; }).concat([1]));
    var lbList = el('div', { className: 'leaderboard-wrap' });
    lbPages.forEach(function (pg, i) {
      var barW = Math.max(8, Math.round((pg.totalThreads / lbMax) * 200));
      var barSvg = svgEl('svg', { viewBox: '0 0 200 8', preserveAspectRatio: 'none', class: 'lb-bar-svg', 'aria-hidden': 'true' },
        svgEl('rect', { x: 0, y: 0, width: 200, height: 8, rx: 3, fill: track }),
        svgEl('rect', { x: 0, y: 0, width: barW, height: 8, rx: 3, fill: fullCol })
      );
      var statusCls = pg.liveState === 'LIVE_200' ? 'is-ok' : (pg.liveState === 'ARCHIVE_STUB' ? 'is-warn' : 'is-neutral');
      var statusLbl = pg.liveState === 'LIVE_200' ? 'Live 200' : (pg.liveState === 'ARCHIVE_STUB' ? 'Archive Stub' : 'Unchecked');
      lbList.appendChild(el('div', { className: 'lb-row' },
        el('span', { className: 'lb-rank', text: '#' + (i + 1) }),
        el('div', { className: 'lb-main' },
          el('div', { className: 'lb-title-line' },
            isSafeUrl(pg.url)
              ? el('a', { className: 'lb-link', href: pg.url, target: '_blank', rel: 'noopener noreferrer', text: pg.title + ' ↗' })
              : el('span', { className: 'lb-link', text: pg.title }),
            pg.candidateEdit > 0 ? el('span', { className: 'pill is-warn', text: pg.candidateEdit + ' edit' }) : null,
            pg.keepGuide > 0 ? el('span', { className: 'pill is-accent', text: pg.keepGuide + ' keep' }) : null
          ),
          el('span', { className: 'lb-path', text: shortTechDocsPath(pg.url) })
        ),
        barSvg,
        el('div', { className: 'lb-stats' },
          el('span', { className: 'lb-count', text: pg.totalThreads + ' threads' }),
          el('span', { className: 'pill ' + statusCls, text: statusLbl })
        )
      ));
    });

    var l20Counts = (l20.countsByState) || {};
    mount.appendChild(el('div', { className: 'census-subsection' },
      el('div', { className: 'census-sub-head' },
        el('h3', { text: 'C. Top 15 coverage-gap TechDocs pages' }),
        el('span', { className: 'census-sub-meta', text: (lb.top15TotalThreads || 159) + ' / ' + (lb.matchedDocThreads || 434) + ' matched threads (' + (lb.top15ShareOfMatchedPct != null ? lb.top15ShareOfMatchedPct.toFixed(1) : '36.6') + '%)' })
      ),
      el('p', { className: 'census-sub-intro', text: 'Fixing or better surfacing these 15 pages addresses over a third of all doc-matched questions across the forum. Live Dec 25 check of the top 20 newly-surfaced TechDocs URLs: ' + (l20Counts.LIVE_200 || 19) + ' Live 200 · ' + (l20Counts.ARCHIVE_STUB || 1) + ' Archive Stub (emdk-for-xamarin/5-0 redirects to Zebra\'s archive site).' }),
      lbList
    ));

    // 5. Honest AI-Screening Audit Stamp + Funnel Disclosure
    var excl = fun.preScreenedExcludedBreakdown || {};
    var exclItems = Object.keys(excl).sort(function (a, b) { return excl[b] - excl[a]; }).map(function (k) {
      return el('li', { text: k + ': ' + excl[k] });
    });
    var dgItems = (ps.topDowngradeReasons || []).slice(0, 5).map(function (d) {
      return el('li', { text: d.reason });
    });
    mount.appendChild(el('div', { className: 'census-audit-stamp' },
      el('strong', { text: 'Honest AI-screening audit: ' }),
      'Pass-2 skeptic check caught & downgraded ',
      el('strong', { text: (ps.pass2Downgraded || 7) + '/' + (ps.pass2Checked || 35) + ' (' + (ps.pass2DowngradeRatePct != null ? ps.pass2DowngradeRatePct.toFixed(1) : '20.0') + '%)' }),
      ' ungrounded Pass-1 claims to Needs Info · ',
      el('strong', { text: '0 Zebra-approved edits' }),
      ' · ',
      el('strong', { text: 'Hardware tests: 0/57 (not run)' }),
      '. Screened first post only (zero reply leakage) via local OpenAI-compatible Qwen3.8-Flash-Next-FP4; 490 deduped local TechDocs pages indexed (of 3,603 queued).',
      el('details', { className: 'cohort-disclosure' },
        el('summary', { text: 'View full funnel reconciliation (2,922 → 611 MC SW + 33 RFID = 682) & Pass-2 catches' }),
        el('div', { className: 'census-funnel-grid' },
          el('div', null,
            el('strong', { text: 'Pre-screen exclusions (' + (fun.preScreenedExcluded || 2268) + ' of 2,917 distinct threads):' }),
            el('ul', { className: 'census-funnel-list' }, exclItems)
          ),
          el('div', null,
            el('strong', { text: 'Sample Pass-2 skeptic downgrades (' + (ps.pass2Downgraded || 7) + ' total, drafts stripped):' }),
            el('ul', { className: 'census-funnel-list' }, dgItems)
          )
        )
      )
    ));
  }

  // Live Site Check (Dec 25, 2026) — raw HTML merge-conflict markers, 404 utility routes, latest versions & post-Oct 26 pulse
  function renderLiveBrowseHighlights(lb) {
    if (!lb) return;
    var mc = lb.liveMergeConflicts || {};
    var pages = mc.pages || [];
    var pulse = lb.postOct26ForumPulse || {};
    var broken = lb.brokenUtilityRoutes || [];
    var versions = lb.latestPublishedVersions || [];

    // 1. Tab 1 compact 2-line strip right below Outcomes
    var tab1Mount = document.getElementById('live-browse-summary-mount');
    if (tab1Mount) {
      var jumpLink = el('a', { href: '#live-techdocs-audit', text: 'Inspect all 6 pages & 404 routes →' });
      jumpLink.addEventListener('click', function (ev) {
        ev.preventDefault();
        jumpToTab('#live-techdocs-audit', function () {
          var elT = document.getElementById('live-site-check-mount');
          if (elT) elT.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
      var notable = (pulse.notableMobileComputingThreads || []).slice(0, 3);
      var pulseLinks = notable.map(function (nt, idx) {
        var shortT = nt.product.replace('Enterprise Mobile Computing (TC501)', 'TC501 USB Host/Client').replace('Enterprise Browser 5.6 / DataWedge', 'EB 5.6 / Scoped Storage').replace('DataWedge 15.0.109', 'DW 15.0.109 PS30J snapshot');
        return el('span', null,
          idx > 0 ? ' · ' : '',
          isSafeUrl(nt.url)
            ? el('a', { href: nt.url, target: '_blank', rel: 'noopener noreferrer', text: shortT + ' ↗' })
            : shortT
        );
      });
      tab1Mount.replaceChildren(
        el('div', { className: 'live-pulse-strip', role: 'note', 'aria-label': 'Live site check December 25, 2026' },
          el('div', { className: 'live-pulse-item' },
            el('span', { className: 'live-pulse-kicker', text: 'Live Catch · Dec 25' }),
            el('strong', { text: (mc.totalRawMarkers || 102) + ' raw Git merge-conflict markers (<<<<<<< HEAD)' }),
            ' are live on ' + pages.length + ' /latest/ TechDocs pages (+' + broken.length + ' HTTP 404 utility routes). ',
            jumpLink
          ),
          el('div', { className: 'live-pulse-item is-pulse' },
            el('span', { className: 'live-pulse-kicker', text: 'Post–Oct 26 Pulse' }),
            el('strong', { text: (pulse.newThreadsAllProducts || 9) + ' new live forum threads' }),
            ' through Dec 16, 2026: ',
            pulseLinks
          )
        )
      );
    }

    // 2. Tab 2 urgent calm hygiene alert banner right above the 9 doc-content findings
    var tab2Mount = document.getElementById('live-site-check-mount');
    if (tab2Mount) {
      var conflictItems = pages.map(function (p) {
        var shortPath = shortTechDocsPath(p.url);
        return el('li', null,
          isSafeUrl(p.url)
            ? el('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer', text: shortPath + ' ↗' })
            : shortPath,
          ' — ',
          el('strong', { text: p.rawHeadMarkers + (p.rawHeadMarkers === 1 ? ' marker' : ' markers') }),
          p.url.indexOf('emdk-for-xamarin/latest/') !== -1 && p.url.indexOf('guide/about') === -1
            ? ' (serves 9.0 while /guide/about/ serves 11.2)'
            : ''
        );
      });
      var brokenItems = broken.map(function (b) {
        return el('li', null,
          el('code', { text: shortTechDocsPath(b.url) }),
          ' (HTTP ' + b.http + ') → working alternative: ',
          isSafeUrl(b.workingAlternative)
            ? el('a', { href: b.workingAlternative, target: '_blank', rel: 'noopener noreferrer', text: shortTechDocsPath(b.workingAlternative) + ' ↗' })
            : shortTechDocsPath(b.workingAlternative)
        );
      });
      var vBody = el('tbody');
      versions.forEach(function (v) {
        var isConf = v.status === 'MERGE_CONFLICT_LIVE';
        vBody.appendChild(el('tr', null,
          el('td', { className: 'td-title', text: v.product }),
          el('td', { className: 'mono', text: v.version }),
          el('td', null, el('span', { className: 'pill ' + (isConf ? 'is-danger' : 'is-ok'), text: isConf ? 'Conflict live' : 'Live 200' })),
          el('td', { text: v.notes }),
          el('td', null, isSafeUrl(v.url) ? el('a', { href: v.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }) : '—')
        ));
      });
      tab2Mount.replaceChildren(
        el('aside', { className: 'live-hygiene-alert', 'aria-labelledby': 'live-hygiene-title' },
          el('div', { className: 'live-hygiene-head' },
            el('h3', { id: 'live-hygiene-title', text: 'Urgent live TechDocs hygiene finding (Dec 25, 2026): ' + (mc.totalRawMarkers || 102) + ' raw Git merge-conflict markers (<<<<<<< HEAD) are live on ' + pages.length + ' /latest/ pages' }),
            el('span', { className: 'pill is-danger', text: 'Separate from 9 content disagreements below' })
          ),
          el('p', { className: 'muted-note', text: 'Verified via live Chromium browser + raw HTML HTTP check on Dec 25, 2026. These are unresolved build/publish conflicts in live pages—quick publishing fixes independent of the 9 content disagreements.' }),
          el('ul', { className: 'live-hygiene-list' }, conflictItems),
          el('p', { className: 'live-hygiene-sub', text: 'Also confirmed HTTP 404 on Dec 25 (' + broken.length + ' utility routes):' }),
          el('ul', { className: 'live-hygiene-list' }, brokenItems),
          el('details', { className: 'live-versions-details' },
            el('summary', { text: 'Latest published TechDocs versions verified Dec 25, 2026 (' + versions.length + ' products)' }),
            el('div', { className: 'table-wrap' },
              el('table', { className: 'editorial-table' },
                el('thead', null, el('tr', null,
                  el('th', { text: 'Product' }),
                  el('th', { text: 'Latest live version' }),
                  el('th', { text: 'Status' }),
                  el('th', { text: 'Dec 25 observation' }),
                  el('th', { text: 'Link' })
                )),
                vBody
              )
            )
          )
        )
      );
    }
  }

  // Tab 2: Live Diffs (9 findings + category filter + EB 10-edition matrix + Link-Health Ledger)
  var liveDiffFilter = 'all';
  function renderLiveDiffs(corpus) {
    var filterBar = document.getElementById('live-diffs-filter-bar');
    var allFindings = corpus.liveFindings || [];
    if (filterBar) {
      filterBar.replaceChildren();
      var cntCopy = allFindings.filter(function (f) { return !f.engConfirmNeeded && f.number !== 9; }).length;
      var cntEng = allFindings.filter(function (f) { return !!f.engConfirmNeeded; }).length;
      var cntLink = allFindings.filter(function (f) { return f.number === 9; }).length;
      [
        { k: 'all', lbl: 'All (' + allFindings.length + ')' },
        { k: 'copy', lbl: 'Quick Copy Edits (' + cntCopy + ')' },
        { k: 'eng', lbl: 'Confirm with Engineering (' + cntEng + ')' },
        { k: 'link', lbl: 'Links & Version Banners (' + cntLink + ')' }
      ].forEach(function (sp) {
        var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(liveDiffFilter === sp.k), text: sp.lbl });
        b.addEventListener('click', function () {
          liveDiffFilter = sp.k;
          renderLiveDiffs(corpus);
        });
        filterBar.appendChild(b);
      });
      filterBar.className = 'filter-row live-diffs-filter-wrap';
    }

    var filteredFindings = allFindings.filter(function (lf) {
      if (liveDiffFilter === 'copy') return !lf.engConfirmNeeded && lf.number !== 9;
      if (liveDiffFilter === 'eng') return !!lf.engConfirmNeeded;
      if (liveDiffFilter === 'link') return lf.number === 9;
      return true;
    });

    var list = document.getElementById('live-diffs-list');
    if (list) {
      list.replaceChildren();
      filteredFindings.forEach(function (lf) {
        var diffObj = lf.diff || {};
        var contentBox = el('div', { className: 'diff-content', 'aria-live': 'polite' });
        parseMarkedDiff(diffObj.marked || '', contentBox);

        var modeBtns = {};
        function setMode(mode) {
          ['marked', 'clean', 'original'].forEach(function (m) {
            if (modeBtns[m]) modeBtns[m].setAttribute('aria-pressed', String(m === mode));
          });
          if (mode === 'marked') parseMarkedDiff(diffObj.marked || '', contentBox);
          else if (mode === 'clean') contentBox.textContent = diffObj.clean || '';
          else contentBox.textContent = diffObj.original || '';
        }

        var seg = el('div', { className: 'seg-group', role: 'group', 'aria-label': 'Diff view mode for finding ' + lf.number });
        [{ k: 'marked', lbl: 'Marked' }, { k: 'clean', lbl: 'Clean' }, { k: 'original', lbl: 'Original' }].forEach(function (spec) {
          var b = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(spec.k === 'marked'), text: spec.lbl });
          b.addEventListener('click', function () { setMode(spec.k); });
          modeBtns[spec.k] = b;
          seg.appendChild(b);
        });

        var patchMd = [
          '### ' + lf.title,
          '- Ref: `' + lf.id + '` | Product: ' + lf.product + ' | Editions: ' + lf.editions,
          '- Affected pages: ' + lf.affectedCount + (lf.engConfirmNeeded ? ' | **Engineering confirmation needed**' : ''),
          '- Section: ' + (diffObj.section || 'See live page'),
          '',
          '**Observed:** ' + lf.observed,
          '',
          '**Original:** ' + (diffObj.original || ''),
          '**Proposed (Clean):** ' + (diffObj.clean || ''),
          '',
          '**Recommended Action:** ' + lf.recommendedAction,
          (lf.links && lf.links[0] ? '\nSource: ' + lf.links[0].url : '')
        ].join('\n');

        var copyPatchBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy Jira / PR Patch' });
        copyPatchBtn.addEventListener('click', function () { copyText(patchMd, 'Jira / PR patch copied'); });

        var pageLabel = lf.affectedCount === 1
          ? (/[–\-]/.test(String(lf.editions || '')) ? '1 page (multi-edition)' : '1 page')
          : (lf.affectedCount + ' pages');
        var metaRow = el('div', { className: 'diff-meta-row' },
          el('span', { className: 'pill is-accent', text: lf.badge }),
          el('span', { className: 'pill is-neutral', text: pageLabel }),
          lf.liveFindingStatus === 'STILL_BROKEN_LIVE' ? el('span', { className: 'pill is-danger', text: 'Reproduced live · Dec 25' }) : null,
          lf.liveFindingStatus === 'FIXED_LIVE' ? el('span', { className: 'pill is-ok', text: 'Fixed live · Dec 25' }) : null,
          lf.engConfirmNeeded ? el('span', { className: 'pill is-warn', text: 'Engineering confirmation needed' }) : el('span', { className: 'pill is-ok', text: 'Editorial clarity fix' })
        );

        var linksDiv = el('div', { className: 'diff-links' });
        (lf.links || []).forEach(function (lnk) {
          if (!isSafeUrl(lnk.url)) return;
          var isExt = lnk.url.indexOf('https://') === 0;
          linksDiv.appendChild(el('a', {
            href: lnk.url,
            target: isExt ? '_blank' : null,
            rel: isExt ? 'noopener noreferrer' : null,
            text: lnk.label + (isExt ? ' ↗' : '')
          }));
        });
        if (lf.previewUrl && isSafeUrl(lf.previewUrl) && (!lf.links || !lf.links.some(function (x) { return x.url === lf.previewUrl; }))) {
          linksDiv.appendChild(el('a', { href: lf.previewUrl, text: 'Full side-by-side preview' }));
        }

        list.appendChild(el('article', { className: 'diff-card', id: lf.id },
          el('div', { className: 'diff-card-head' },
            el('div', null,
              metaRow,
              el('h3', { className: 'diff-card-title', text: lf.title })
            ),
            copyPatchBtn
          ),
          el('p', { className: 'diff-observed', text: lf.observed }),
          el('div', { className: 'diff-box' },
            el('div', { className: 'diff-toolbar' },
              el('span', { className: 'mono', text: 'Section: ' + (diffObj.section || 'Live wording') }),
              seg
            ),
            contentBox,
            diffObj.note ? el('p', { className: 'diff-note', text: diffObj.note }) : null
          ),
          el('div', { className: 'diff-card-foot' },
            el('span', { className: 'muted-note', text: 'Action: ' + lf.recommendedAction }),
            linksDiv
          )
        ));
      });
    }

    // EB 10-Edition Font Matrix
    var ebBody = document.getElementById('eb-font-tbody');
    if (ebBody) {
      ebBody.replaceChildren();
      (corpus.ebFontMatrix || []).forEach(function (r) {
        var liveBadge = r.liveState20261225 === 'ARCHIVE_STUB'
          ? el('span', { className: 'pill is-neutral', text: 'Archive redirect' })
          : el('span', { className: 'pill is-danger', text: 'Live 200' });
        ebBody.appendChild(el('tr', null,
          el('td', { className: 'mono', text: 'EB ' + r.edition }),
          el('td', { text: r.scope }),
          el('td', { text: r.descriptionValue1 }),
          el('td', { text: r.allowedListValue1 }),
          el('td', null, el('div', { className: 'diff-meta-row' }, el('span', { className: 'pill is-warn', text: 'Description ≠ list' }), liveBadge)),
          el('td', null, isSafeUrl(r.docsUrl) ? el('a', { href: r.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }) : '—')
        ));
      });
    }

    // Link-Health Ledger (driven by Dec 25 live check)
    renderLinkHealthLedger(corpus, 'rechecked');
  }

  function renderLinkHealthLedger(corpus, filterMode) {
    var filters = document.getElementById('lh-filters');
    var tbody = document.getElementById('lh-tbody');
    if (!filters || !tbody) return;

    var core = (corpus.cases || []).filter(function (c) { return c.cohort === 'core54'; });
    var isDec25Issue = function (c) {
      return c.liveCheckedAt && c.liveState20261225 === 'ARCHIVE_STUB';
    };
    var isDec25Http404 = function (c) {
      return c.liveCheckedAt && c.liveHttp20261225 === 404 && !c.liveArchiveRedirectTarget20261225;
    };
    var isDec25ArchiveStub = function (c) {
      return c.liveCheckedAt && c.liveState20261225 === 'ARCHIVE_STUB' && !!c.liveArchiveRedirectTarget20261225;
    };
    var isDec25Recovered = function (c) {
      return c.liveCheckedAt && c.liveState20261225 === 'LIVE_200' && c.linkHealth && c.linkHealth.docsHttp === 404;
    };
    var isDec25AnchorOk = function (c) {
      return c.liveCheckedAt && c.liveAnchorFound20261225 === true;
    };
    var isDec25Rechecked = function (c) { return !!c.liveCheckedAt; };
    var isForum403 = function (c) { return c.linkHealth && c.linkHealth.forumHttp === 403; };

    var countIssues = core.filter(isDec25Issue).length;
    var countRechecked = core.filter(isDec25Rechecked).length;
    var count404 = core.filter(isDec25Http404).length;
    var countArchive = core.filter(isDec25ArchiveStub).length;
    var countRecovered = core.filter(isDec25Recovered).length;
    var countAnchorOk = core.filter(isDec25AnchorOk).length;
    var count403 = core.filter(isForum403).length;

    filters.replaceChildren();
    var specs = [
      { k: 'rechecked', label: 'All Dec 25 checks (' + countRechecked + ')' },
      { k: 'issues', label: 'Dec 25 issues (' + countIssues + ')' },
      { k: 'recovered', label: 'Recovered Live 200 (' + countRecovered + ')' },
      { k: 'anchor_ok', label: 'Anchor Verified (' + countAnchorOk + ')' },
      { k: 'archive', label: 'Archive Stub (' + countArchive + ')' },
      { k: '404', label: 'HTTP 404 (' + count404 + ')' },
      { k: '403', label: 'Forum 403 bot-blocked (' + count403 + ')' }
    ];
    specs.forEach(function (sp) {
      var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(sp.k === filterMode), text: sp.label });
      b.addEventListener('click', function () { renderLinkHealthLedger(corpus, sp.k); });
      filters.appendChild(b);
    });

    var rows = core.filter(function (c) {
      if (filterMode === 'issues') return isDec25Issue(c);
      if (filterMode === 'recovered') return isDec25Recovered(c);
      if (filterMode === 'anchor_ok') return isDec25AnchorOk(c);
      if (filterMode === 'archive') return isDec25ArchiveStub(c);
      if (filterMode === '404') return isDec25Http404(c);
      if (filterMode === '403') return isForum403(c);
      return isDec25Rechecked(c);
    });

    tbody.replaceChildren();
    rows.forEach(function (c) {
      var lh = c.linkHealth || {};
      var dec11Pill = lh.docsHttp === 404 ? el('span', { className: 'pill is-danger', text: 'HTTP 404' }) :
                      lh.docsHttp === 200 ? el('span', { className: 'pill is-ok', text: 'Live 200' }) :
                      el('span', { className: 'pill is-neutral', text: 'Not checked' });
      var d25 = dec25StatusPill(c);
      var anc = dec25AnchorPill(c);
      tbody.appendChild(el('tr', null,
        el('td', { className: 'td-title', text: c.title }),
        el('td', { className: 'td-id', text: c.productFamily || c.product }),
        el('td', null, dec11Pill),
        el('td', null, el('span', { className: 'pill ' + d25.cls, text: d25.label })),
        el('td', null, el('span', { className: 'pill ' + anc.cls, text: anc.label })),
        el('td', null, isSafeUrl(c.docsUrl) ? el('a', { href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Docs ↗' }) : '—')
      ));
    });
  }

  // Tab 3: Replies & Cases Explorer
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
    cardsLimit: 120,
    tableLimit: 150
  };

  function getMergedCases(corpus) {
    var out = [];
    var seenIds = Object.create(null);
    var seenUrls = Object.create(null);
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
    if (Array.isArray(censusRows)) {
      if (onReady) onReady(censusRows);
      return;
    }
    if (censusRowsPromise) {
      censusRowsPromise.then(function () { if (onReady) onReady(censusRows); });
      return;
    }
    censusRowsError = null;
    censusRowsPromise = fetch('/document-reader/corpus-census-rows.json', { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (payload) {
        var rows = (payload && Array.isArray(payload.rows)) ? payload.rows : [];
        censusRows = rows.map(normalizeCensusRow);
        censusRowsPromise = null;
        if (onReady) onReady(censusRows);
      })
      .catch(function (err) {
        censusRowsError = String((err && err.message) || err);
        censusRowsPromise = null;
        renderExplorer();
      });
  }

  function jumpToTab(hash, after) {
    if (window.location.hash !== hash) window.location.hash = hash;
    else setTimeout(syncTabsAria, 0);
    setTimeout(function () {
      syncTabsAria();
      if (after) after();
    }, 60);
  }

  function filterCasesByPattern(patternKey) {
    explorerState.subtab = 'cases';
    explorerState.cohorts.core54 = true;
    explorerState.pattern = patternKey;
    jumpToTab('#cases', function () {
      renderExplorer();
      var anchor = document.getElementById('cases');
      if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function jumpToDiff(findingId) {
    jumpToTab('#live-techdocs-audit', function () {
      var target = document.getElementById(findingId);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function getFilteredCases(corpus) {
    var q = explorerState.query.trim().toLowerCase();
    var useUnifiedFam = !!explorerState.cohorts.aiCensus;
    return getMergedCases(corpus).filter(function (c) {
      if (!explorerState.cohorts[c.cohort]) return false;
      if (explorerState.pattern !== 'all' && c.patternKey !== explorerState.pattern) return false;
      var fam = useUnifiedFam ? unifiedProductFamily(c) : (c.productFamily || c.product);
      if (explorerState.product !== 'all' && fam !== explorerState.product && (c.productFamily || c.product) !== explorerState.product) return false;
      if (q) {
        var hay = (c.id + ' ' + c.title + ' ' + fam + ' ' + c.product + ' ' + (c.edition || '') + ' ' + (c.plainCause || '') + ' ' + (c.suggestedAction || '') + ' ' + (c.matchedDocsTitle || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function exportFilteredCsv(rows) {
    var headers = [
      'Case ID', 'Cohort', 'Review Tier', 'Question Title', 'Product Family', 'Edition', 'Pattern',
      'Outcome', 'Plain-English Cause', 'Suggested Doc Edit',
      'Docs Live Status (Dec 25)', 'Anchor Status (Dec 25)', 'Forum Check',
      'Device Validation', 'Forum Post Link', 'TechDocs Citation'
    ];
    var lines = [headers.map(csvSafe).join(',')];
    rows.forEach(function (c) {
      var lh = c.linkHealth || {};
      var d25 = c.isAiScreened ? 'See leaderboard' : dec25StatusPill(c).label;
      var anc25 = c.isAiScreened ? '—' : dec25AnchorPill(c).label;
      var forumChk = c.isAiScreened ? 'Not checked' : (lh.forumHttp === 403 ? 'HTTP 403 (bot-blocked)' : (lh.forumHttp ? 'HTTP ' + lh.forumHttp : 'Not checked'));
      var tierLbl = c.isAiScreened ? 'AI-Screened · Unreviewed' : (c.cohort === 'core54' ? 'Deep-reviewed 54' : 'Curated audit');
      var row = [
        c.id,
        COHORT_LABEL[c.cohort] || c.cohort,
        tierLbl,
        c.title,
        c.productFamily || c.product,
        c.edition && c.edition !== 'Unspecified' ? c.edition : 'Unspecified',
        c.patternKey ? (PATTERN_LABEL[c.patternKey] || c.patternKey) : '—',
        OUTCOME_LABEL[c.outcome] || c.outcome || '',
        c.plainCause || '',
        c.suggestedAction || '',
        d25,
        anc25,
        forumChk,
        c.deviceValidation || 'NOT_RUN',
        c.forumUrl || '',
        c.docsUrl || ''
      ];
      lines.push(row.map(csvSafe).join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'zebra-cases-filtered-' + rows.length + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Exported ' + rows.length + ' rows to CSV');
  }

  function makeThumbButton(src, altText, captionText, fallbackText, onClick) {
    var img = el('img', { src: src, alt: altText, loading: 'lazy', decoding: 'async' });
    var btn = el('button', { type: 'button', className: 'shot-thumb-btn' },
      img,
      el('div', { className: 'shot-thumb-fallback', text: fallbackText }),
      el('span', { text: captionText })
    );
    img.addEventListener('error', function () { btn.classList.add('is-fallback'); });
    btn.addEventListener('click', onClick);
    return btn;
  }

  function buildCaseCard(c) {
    var lh = linkHealthPill(c.linkHealth, c.redactedNoUrl, c);
    var fam = c.productFamily || c.product;
    var outCls = (c.outcome === 'candidate_edit') ? 'is-ok'
      : (c.outcome === 'keep_guide' || c.outcome === 'direct_scoped' || c.outcome === 'no_change') ? 'is-accent'
      : (c.outcome === 'draft_note_fix') ? 'is-warn'
      : 'is-neutral';
    var meta = el('div', { className: 'diff-meta-row' },
      el('span', { className: 'pill ' + outCls, text: OUTCOME_LABEL[c.outcome] || c.outcome }),
      el('span', { className: 'pill is-neutral', text: fam + (c.edition && c.edition !== 'Unspecified' ? ' · ' + c.edition : '') }),
      c.isAiScreened ? el('span', { className: 'pill is-ai-screened', text: 'AI-Screened · Unreviewed' }) : null,
      c.isAiScreened && c.verifiedPass2 === true ? el('span', { className: 'pill is-ok', text: 'Pass-2 Verified' }) : null,
      c.isAiScreened && c.verifiedPass2 === false ? el('span', { className: 'pill is-warn', text: 'Pass-2 Downgraded' }) : null,
      !c.isAiScreened && lh.cls === 'is-danger' ? el('span', { className: 'pill is-danger', text: lh.label }) : null
    );

    var shots = null;
    if (c.screenshots && (isSafeUrl(c.screenshots.forumReading) || isSafeUrl(c.screenshots.docsReading))) {
      shots = el('div', { className: 'case-card-shots' });
      if (isSafeUrl(c.screenshots.forumReading || c.screenshots.forum)) {
        shots.appendChild(makeThumbButton(
          c.screenshots.forumReading || c.screenshots.forum,
          'Archived forum excerpt: ' + c.title,
          'Forum excerpt ↗',
          'Open archived forum excerpt ↗',
          function () { openLightbox(c); }
        ));
      }
      if (isSafeUrl(c.screenshots.docsReading || c.screenshots.docs)) {
        shots.appendChild(makeThumbButton(
          c.screenshots.docsReading || c.screenshots.docs,
          'Highlighted TechDocs excerpt: ' + c.title,
          'TechDocs excerpt ↗',
          'Open TechDocs excerpt ↗',
          function () { openLightbox(c); }
        ));
      }
    }

    var acts = el('div', { className: 'case-card-actions' });
    if (c.replyDraft) {
      var rBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy Reply' });
      rBtn.addEventListener('click', function () { copyText(c.replyDraft, 'Draft reply copied'); });
      acts.appendChild(rBtn);
    }
    if (isSafeUrl(c.revisionUrl)) acts.appendChild(el('a', { className: 'btn-quiet btn-sm', href: c.revisionUrl, text: 'Diff →' }));
    if (isSafeUrl(c.docsUrl)) acts.appendChild(el('a', { className: 'btn-quiet btn-sm', href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'TechDocs ↗' }));
    if (c.isAiScreened && isSafeUrl(c.forumUrl)) acts.appendChild(el('a', { className: 'btn-quiet btn-sm', href: c.forumUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Forum ↗' }));

    return el('article', { className: 'case-card' },
      meta,
      el('h4', { text: c.title }),
      el('p', { className: 'case-cause', text: c.plainCause || c.questionSummary || '' }),
      c.downgradedReason ? el('p', { className: 'muted-note', text: 'Pass-2 skeptic note: ' + c.downgradedReason }) : null,
      shots,
      el('div', { className: 'case-card-foot' },
        el('span', { className: 'case-id-mono', text: (COHORT_LABEL[c.cohort] || c.cohort) }),
        acts
      )
    );
  }

  function renderExplorer() {
    var corpus = currentCorpus;
    if (!corpus) return;
    var root = document.getElementById('explorer-root');
    if (!root) return;

    document.querySelectorAll('[data-subtab]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-subtab') === explorerState.subtab));
    });

    root.replaceChildren();

    if (explorerState.subtab === 'cases') {
      // Clean 3-button Scope Toggle (+457 Full-Census AI lazily loads corpus-census-rows.json!)
      var showingCurated225 = !!(explorerState.cohorts.core54 && explorerState.cohorts.pilot50 && explorerState.cohorts.title107 && explorerState.cohorts.targeted7 && explorerState.cohorts.harness9 && !explorerState.cohorts.aiCensus);
      var showingAll682 = !!(showingCurated225 === false && explorerState.cohorts.core54 && explorerState.cohorts.pilot50 && explorerState.cohorts.title107 && explorerState.cohorts.targeted7 && explorerState.cohorts.harness9 && explorerState.cohorts.aiCensus);
      var btnCore = el('button', {
        type: 'button',
        className: 'chip-btn',
        'aria-pressed': String(!showingCurated225 && !showingAll682 && explorerState.cohorts.core54 && !explorerState.cohorts.aiCensus),
        text: 'Deep-Reviewed 54'
      });
      btnCore.addEventListener('click', function () {
        explorerState.cohorts = { core54: true, pilot50: false, title107: false, targeted7: false, harness9: false, aiCensus: false, historicalSO: false };
        explorerState.cardsLimit = 120;
        explorerState.tableLimit = 150;
        renderExplorer();
      });
      var btnAll = el('button', {
        type: 'button',
        className: 'chip-btn',
        'aria-pressed': String(showingCurated225),
        text: 'All 225 Curated Audit'
      });
      btnAll.addEventListener('click', function () {
        explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: false, historicalSO: false };
        explorerState.pattern = 'all';
        explorerState.cardsLimit = 120;
        explorerState.tableLimit = 150;
        renderExplorer();
      });
      var btnCensus = el('button', {
        type: 'button',
        className: 'chip-btn is-census-toggle',
        id: 'btn-load-census-ai',
        'aria-pressed': String(!!explorerState.cohorts.aiCensus),
        text: '+457 Full-Census (AI)'
      });
      btnCensus.addEventListener('click', function () {
        if (explorerState.cohorts.aiCensus && showingAll682) {
          explorerState.cohorts.aiCensus = false;
          renderExplorer();
          return;
        }
        if (explorerState.product === 'EMDK / Xamarin') explorerState.product = 'EMDK / Xamarin / MAUI';
        if (explorerState.product === 'StageNow' || explorerState.product === 'MX') explorerState.product = 'StageNow / MX';
        explorerState.cohorts = { core54: true, pilot50: true, title107: true, targeted7: true, harness9: true, aiCensus: true, historicalSO: false };
        explorerState.pattern = 'all';
        explorerState.cardsLimit = 120;
        explorerState.tableLimit = 150;
        if (Array.isArray(censusRows)) {
          renderExplorer();
        } else {
          renderExplorer();
          ensureCensusRows(function () {
            renderExplorer();
            showToast('Loaded 457 AI-screened threads (682 unique Zebra URLs)');
          });
        }
      });

      var scopeRow = el('div', { className: 'filter-row' },
        el('span', { className: 'sky-kicker', text: 'Scope' }),
        btnCore,
        btnAll,
        btnCensus
      );

      // Granular dataset breakdown tucked inside a clean optional disclosure
      var cohortPillsRow = el('div', { className: 'filter-row' });
      var allCohortSpecs = (corpus.cohorts || []).slice();
      var hasAiPill = allCohortSpecs.some(function (ch) { return ch.key === 'aiCensus'; });
      if (!hasAiPill) {
        var soIdx = allCohortSpecs.findIndex(function (ch) { return ch.key === 'historicalSO'; });
        var aiSpec = { key: 'aiCensus', label: '+457 Full-Census (AI)', count: (censusSummary && censusSummary.reconciliation && censusSummary.reconciliation.netNewThreadsScreened) || 457 };
        if (soIdx >= 0) allCohortSpecs.splice(soIdx, 0, aiSpec);
        else allCohortSpecs.push(aiSpec);
      }
      allCohortSpecs.forEach(function (ch) {
        var labelText = ch.key === 'aiCensus' ? '+457 Full-Census (AI)' : ((COHORT_LABEL[ch.key] || ch.label) + ' (' + ch.count + ')');
        var b = el('button', {
          type: 'button',
          className: 'chip-btn is-cohort' + (ch.key === 'aiCensus' ? ' is-census-toggle' : ''),
          'aria-pressed': String(!!explorerState.cohorts[ch.key]),
          text: labelText
        });
        b.addEventListener('click', function () {
          var nextVal = !explorerState.cohorts[ch.key];
          explorerState.cohorts[ch.key] = nextVal;
          if (ch.key === 'aiCensus' && nextVal && !Array.isArray(censusRows)) {
            renderExplorer();
            ensureCensusRows(function () { renderExplorer(); });
            return;
          }
          renderExplorer();
        });
        cohortPillsRow.appendChild(b);
      });
      var datasetDisclosure = el('details', { className: 'cohort-disclosure' },
        el('summary', { text: 'Filter by individual audit pass (includes +457 AI census & 3 separated Stack Overflow refs)' }),
        cohortPillsRow
      );

      // Pattern pills (include census-only buckets when AI census is active)
      var patternRow = el('div', { className: 'filter-row' }, el('span', { className: 'sky-kicker', text: 'Pattern' }));
      var pSpecs = [{ k: 'all', label: 'All' }].concat(corpus.patterns.map(function (p) { return { k: p.key, label: p.shortName + ' (' + p.total + ')' }; }));
      if (explorerState.cohorts.aiCensus) {
        pSpecs.push({ k: 'no_doc_gap', label: 'No doc gap' });
        pSpecs.push({ k: 'insufficient_info', label: 'Needs info' });
        pSpecs.push({ k: 'out_of_scope', label: 'Out of scope' });
      }
      pSpecs.forEach(function (ps) {
        var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(explorerState.pattern === ps.k), text: ps.label });
        b.addEventListener('click', function () {
          explorerState.pattern = ps.k;
          explorerState.cardsLimit = 120;
          explorerState.tableLimit = 150;
          renderExplorer();
        });
        patternRow.appendChild(b);
      });

      // Search input created in JS (keeps static index.html 0 <input>/<form>!)
      var search = el('input', {
        type: 'search',
        className: 'filter-search',
        placeholder: 'Search developer questions, products, or causes…',
        'aria-label': 'Search cases'
      });
      search.value = explorerState.query;
      search.addEventListener('input', function () {
        explorerState.query = search.value;
        explorerState.cardsLimit = 120;
        explorerState.tableLimit = 150;
        renderCasesResults(corpus, resultsHost, metaLine);
      });

      var useUnifiedFam = !!explorerState.cohorts.aiCensus;
      var products = [];
      var pSeen = Object.create(null);
      getMergedCases(corpus).forEach(function (c) {
        var fam = useUnifiedFam ? unifiedProductFamily(c) : (c.productFamily || c.product);
        if (!pSeen[fam]) { pSeen[fam] = true; products.push(fam); }
      });
      products.sort();
      var prodSel = el('select', { className: 'filter-select', 'aria-label': 'Filter by Zebra product' },
        el('option', { value: 'all', text: 'All Zebra products' }),
        products.map(function (p) { return el('option', { value: p, text: p }); })
      );
      prodSel.value = explorerState.product;
      prodSel.addEventListener('change', function () {
        explorerState.product = prodSel.value;
        explorerState.cardsLimit = 120;
        explorerState.tableLimit = 150;
        renderCasesResults(corpus, resultsHost, metaLine);
      });

      var viewToggle = el('div', { className: 'seg-group', role: 'group', 'aria-label': 'Case layout view' });
      ['cards', 'table'].forEach(function (v) {
        var vb = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(explorerState.layout === v), text: v === 'cards' ? 'Cards' : 'Table' });
        vb.addEventListener('click', function () { explorerState.layout = v; renderExplorer(); });
        viewToggle.appendChild(vb);
      });

      var exportBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Export Filtered CSV' });
      exportBtn.addEventListener('click', function () { exportFilteredCsv(getFilteredCases(corpus)); });

      var searchRow = el('div', { className: 'filter-row' }, search, prodSel, viewToggle, exportBtn);
      var metaLine = el('div', { className: 'result-meta' });
      var resultsHost = el('div', { id: 'cases-results-host' });

      root.appendChild(el('div', { className: 'filter-bar' }, scopeRow, patternRow, searchRow, datasetDisclosure));
      if (explorerState.cohorts.aiCensus && !Array.isArray(censusRows)) {
        if (censusRowsError) {
          var retryBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Retry loading census rows' });
          retryBtn.addEventListener('click', function () {
            ensureCensusRows(function () { renderExplorer(); });
          });
          root.appendChild(el('div', { className: 'census-audit-stamp' }, 'Unable to load 457 full-census rows (' + censusRowsError + '). ', retryBtn));
        } else {
          root.appendChild(el('p', { className: 'muted-note', text: 'Loading 457 AI-screened full-census threads (on demand)…' }));
        }
      }
      root.appendChild(metaLine);
      root.appendChild(resultsHost);
      renderCasesResults(corpus, resultsHost, metaLine);
    } else if (explorerState.subtab === 'replies') {
      if (!Array.isArray(censusRows) && !censusRowsError) {
        root.appendChild(el('p', { className: 'muted-note', text: 'Loading 15 additional Pass-2-verified AI draft replies…' }));
        ensureCensusRows(function () {
          if (explorerState.subtab === 'replies') renderExplorer();
        });
      }
      var replies = getMergedCases(corpus).filter(function (c) { return !!c.replyDraft; });
      var curatedCount = replies.filter(function (c) { return !c.isAiScreened; }).length;
      var aiReplyCount = replies.filter(function (c) { return !!c.isAiScreened; }).length;
      var fRow = el('div', { className: 'filter-row' }, el('span', { className: 'sky-kicker', text: 'Filter replies' }));
      [
        { k: 'all', label: 'All draft replies (' + replies.length + ')' },
        { k: 'curated', label: 'Curated (' + curatedCount + ')' },
        { k: 'core54', label: 'Deep-reviewed 54 (14)' },
        { k: 'pilot50', label: 'Original-docs pilot (5)' },
        { k: 'title107', label: 'Broader title audit (20)' },
        { k: 'aiCensus', label: 'AI-Screened · Unreviewed (' + aiReplyCount + ')' },
        { k: 'version', label: 'Asks to confirm version' }
      ].forEach(function (sp) {
        var b = el('button', { type: 'button', className: 'chip-btn' + (sp.k === 'aiCensus' ? ' is-census-toggle' : ''), 'aria-pressed': String(explorerState.replyFilter === sp.k), text: sp.label });
        b.addEventListener('click', function () { explorerState.replyFilter = sp.k; renderExplorer(); });
        fRow.appendChild(b);
      });
      root.appendChild(el('div', { className: 'filter-bar' }, fRow));

      var shown = replies.filter(function (c) {
        if (explorerState.replyFilter === 'all') return true;
        if (explorerState.replyFilter === 'curated') return !c.isAiScreened;
        if (explorerState.replyFilter === 'version') return c.replyMeta && c.replyMeta.needsVersionPrompt;
        return c.cohort === explorerState.replyFilter;
      });
      root.appendChild(el('p', { className: 'result-meta', text: shown.length + ' clean draft replies (' + curatedCount + ' curated + ' + aiReplyCount + ' AI-screened Pass-2-verified) · Internal checks appear below each reply and are never copied' }));
      shown.forEach(function (c) {
        var rm = c.replyMeta || {};
        var fam = c.productFamily || c.product;
        var cpBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy Reply' });
        cpBtn.addEventListener('click', function () { copyText(c.replyDraft, 'Clean draft reply copied for ' + fam); });

        var reviewBadges = el('div', { className: 'diff-meta-row' },
          c.isAiScreened ? el('span', { className: 'pill is-ai-screened', text: 'AI-Screened · Unreviewed' }) : null,
          c.isAiScreened && c.verifiedPass2 === true ? el('span', { className: 'pill is-ok', text: 'Pass-2 Verified' }) : null,
          rm.dec25StatusLabel ? el('span', { className: 'pill ' + (rm.dec25LiveState === 'LIVE_200' ? 'is-ok' : (rm.dec25LiveState === 'ARCHIVE_STUB' ? 'is-warn' : 'is-neutral')), text: rm.dec25StatusLabel }) : null,
          rm.forumBotBlocked ? el('span', { className: 'pill is-warn', text: 'Forum bot-blocked (403)' }) : null,
          el('span', { className: 'pill is-neutral', text: 'Review before posting · No device test' })
        );
        var reviewNote = el('div', { className: 'reply-review-note' },
          reviewBadges,
          rm.nextStep ? el('p', { className: 'muted-note' }, el('strong', { text: 'Internal reviewer check: ' }), rm.nextStep) : null,
          (rm.caveatReasons && rm.caveatReasons.length)
            ? el('p', { className: 'muted-note' }, el('strong', { text: 'Caveat: ' }), rm.caveatReasons.join(' '))
            : null
        );

        root.appendChild(el('article', { className: 'reply-card' },
          el('div', { className: 'diff-card-head' },
            el('div', null,
              el('div', { className: 'diff-meta-row' },
                el('span', { className: 'pill is-accent', text: fam + (c.edition && c.edition !== 'Unspecified' ? ' · ' + c.edition : '') }),
                c.isAiScreened ? el('span', { className: 'pill is-ai-screened', text: 'AI-Screened' }) : null,
                rm.targetAnchor ? el('span', { className: 'pill is-ok', text: rm.targetAnchor }) : null,
                rm.needsVersionPrompt ? el('span', { className: 'pill is-warn', text: 'Confirms version first' }) : null
              ),
              el('h3', { className: 'diff-card-title', text: c.title })
            ),
            cpBtn
          ),
          el('div', { className: 'reply-text', text: c.replyDraft }),
          reviewNote,
          el('div', { className: 'diff-card-foot' },
            el('span', { className: 'case-id-mono', text: COHORT_LABEL[c.cohort] || c.cohort }),
            el('div', { className: 'diff-links' },
              isSafeUrl(c.docsUrl) ? el('a', { href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'TechDocs source ↗' }) : null,
              isSafeUrl(c.forumUrl) ? el('a', { href: c.forumUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Forum post ↗' }) : null
            )
          )
        ));
      });
    } else {
      // Glossary sub-view (responsive stacked cards on <=760px!)
      var gSearch = el('input', {
        type: 'search',
        className: 'filter-search',
        placeholder: 'Search terms or products…',
        'aria-label': 'Search glossary'
      });
      gSearch.value = explorerState.glossaryQuery;
      var caseById = {};
      (corpus.cases || []).forEach(function (c) { caseById[c.id] = c; });
      function friendlyGlossaryChip(cid) {
        if (cid.indexOf('live-finding-') === 0) return 'Live Fix #' + cid.replace('live-finding-', '');
        if (cid === 'eb-font-matrix') return 'EB Font Check';
        if (cid === 'DW-LIVE-GETACTIVE') return 'DW 15 · Get Active Profile';
        var c = caseById[cid];
        if (c) {
          var edClean = (c.edition && c.edition !== 'Unspecified' ? c.edition : 'Example').replace(/\s+documentation$/i, '');
          return (c.productFamily || c.product || 'Case') + ' · ' + edClean;
        }
        return 'View example';
      }
      var gTableBody = el('tbody');
      function fillGlossary() {
        var gq = explorerState.glossaryQuery.trim().toLowerCase();
        var items = (corpus.vocabGlossary || []).filter(function (g) {
          if (!gq) return true;
          return (g.devTerm + ' ' + g.officialTerm + ' ' + g.product + ' ' + g.edition + ' ' + g.issueType).toLowerCase().indexOf(gq) !== -1;
        });
        gTableBody.replaceChildren();
        items.forEach(function (g) {
          var chips = el('td', { dataset: { label: 'Cited cases' } });
          (g.caseIds || []).forEach(function (cid) {
            var cb = el('button', { type: 'button', className: 'glossary-chip-btn', text: friendlyGlossaryChip(cid), title: cid });
            cb.addEventListener('click', function () {
              if (cid.indexOf('live-finding-') === 0 || cid === 'eb-font-matrix') jumpToDiff(cid === 'eb-font-matrix' ? 'eb-font-matrix-section' : cid);
              else {
                jumpToTab('#findings', function () {
                  if (universeApi) universeApi.selectNode(cid);
                  var sky = document.getElementById('sky');
                  if (sky) sky.scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
              }
            });
            chips.appendChild(cb);
          });
          gTableBody.appendChild(el('tr', null,
            el('td', { className: 'td-title', dataset: { label: 'Developer phrasing' }, text: g.devTerm }),
            el('td', { dataset: { label: 'Official TechDocs term' } }, el('strong', { text: g.officialTerm })),
            el('td', { dataset: { label: 'Product' }, text: g.product }),
            el('td', { className: 'mono', dataset: { label: 'Edition' }, text: g.edition }),
            el('td', { dataset: { label: 'Mismatch type' }, text: g.issueType }),
            chips
          ));
        });
      }
      gSearch.addEventListener('input', function () { explorerState.glossaryQuery = gSearch.value; fillGlossary(); });
      fillGlossary();
      root.appendChild(el('div', { className: 'filter-bar' }, el('div', { className: 'filter-row' }, gSearch)));
      root.appendChild(el('div', { className: 'table-wrap glossary-table-wrap' },
        el('table', { className: 'editorial-table glossary-table' },
          el('thead', null, el('tr', null,
            el('th', { text: 'Developer phrasing' }),
            el('th', { text: 'Official TechDocs term' }),
            el('th', { text: 'Product' }),
            el('th', { text: 'Edition' }),
            el('th', { text: 'Mismatch type' }),
            el('th', { text: 'Cited cases' })
          )),
          gTableBody
        )
      ));

      var censusTerms = ((censusSummary && censusSummary.rankedVocabulary) || []).filter(function (v) {
        return v.source === 'ai_census' && Number(v.count) >= 2;
      });
      if (censusTerms.length) {
        var cBody = el('tbody');
        censusTerms.forEach(function (v) {
          cBody.appendChild(el('tr', null,
            el('td', { className: 'td-title', dataset: { label: 'Developer phrasing' }, text: v.devTerm }),
            el('td', { dataset: { label: 'Official term' } }, el('strong', { text: v.officialTerm })),
            el('td', { dataset: { label: 'Product' }, text: v.productFamily }),
            el('td', { className: 'mono', dataset: { label: 'Count' }, text: v.count + '×' }),
            el('td', { dataset: { label: 'Tier' } }, el('span', { className: 'pill is-ai-screened', text: 'AI-Screened' }))
          ));
        });
        root.appendChild(el('details', { className: 'vocab-census-details' },
          el('summary', { text: 'Additional census frequency-ranked terms (count ≥ 2, AI-screened · ' + censusTerms.length + ' terms)' }),
          el('p', { className: 'muted-note', text: 'Observed across the 595 AI-screened threads (single-occurrence 1× AI terms excluded for quality). Keep the 24 curated rows above as the primary guide.' }),
          el('div', { className: 'table-wrap glossary-table-wrap' },
            el('table', { className: 'editorial-table glossary-table' },
              el('thead', null, el('tr', null,
                el('th', { text: 'Developer phrasing' }),
                el('th', { text: 'Official TechDocs term' }),
                el('th', { text: 'Product' }),
                el('th', { text: 'Count' }),
                el('th', { text: 'Source tier' })
              )),
              cBody
            )
          )
        ));
      }
    }
  }

  function renderCasesResults(corpus, host, metaLine) {
    var rows = getFilteredCases(corpus);
    var urlCount = rows.filter(function (c) { return !c.redactedNoUrl && c.cohort !== 'historicalSO'; }).length;
    var redCount = rows.filter(function (c) { return c.redactedNoUrl; }).length;
    var soCount = rows.filter(function (c) { return c.cohort === 'historicalSO'; }).length;
    var aiCount = rows.filter(function (c) { return !!c.isAiScreened; }).length;
    metaLine.textContent = rows.length + ' shown (' + urlCount + ' unique Zebra URLs' + (aiCount ? ', incl. ' + aiCount + ' AI-screened' : '') + (redCount ? ' + ' + redCount + ' redacted no-URL' : '') + (soCount ? ' + ' + soCount + ' separate SO' : '') + ')';

    host.replaceChildren();
    if (!rows.length) {
      host.appendChild(el('p', { className: 'muted-note', text: 'No cases match the current cohort, pattern, and search filters.' }));
      return;
    }

    if (explorerState.layout === 'table') {
      var sorted = rows.slice().sort(function (a, b) {
        var av = String(a[explorerState.sortKey] || '');
        var bv = String(b[explorerState.sortKey] || '');
        return av.localeCompare(bv) * explorerState.sortDir;
      });
      var theadTr = el('tr');
      [
        { k: 'title', lbl: 'Question title' },
        { k: 'product', lbl: 'Product' },
        { k: 'patternKey', lbl: 'Pattern' },
        { k: 'outcome', lbl: 'Outcome' },
        { k: 'cohort', lbl: 'Cohort' },
        { k: null, lbl: 'Link health' },
        { k: 'id', lbl: 'ID' }
      ].forEach(function (col) {
        var th = el('th', { className: col.k ? 'is-sortable' : null, text: col.lbl + (col.k && explorerState.sortKey === col.k ? (explorerState.sortDir > 0 ? ' ↑' : ' ↓') : '') });
        if (col.k) {
          th.addEventListener('click', function () {
            if (explorerState.sortKey === col.k) explorerState.sortDir *= -1;
            else { explorerState.sortKey = col.k; explorerState.sortDir = 1; }
            renderCasesResults(corpus, host, metaLine);
          });
        }
        theadTr.appendChild(th);
      });
      var tLimit = explorerState.tableLimit || 150;
      var tSlice = sorted.slice(0, tLimit);
      var tbody = el('tbody');
      tSlice.forEach(function (c) {
        var lh = c.isAiScreened ? { label: 'See leaderboard', cls: 'is-neutral' } : linkHealthPill(c.linkHealth, c.redactedNoUrl, c);
        tbody.appendChild(el('tr', null,
          el('td', { className: 'td-title' },
            c.title,
            c.plainCause ? el('div', { className: 'muted-note', text: c.plainCause }) : null
          ),
          el('td', null, c.productFamily || c.product, c.edition && c.edition !== 'Unspecified' ? el('div', { className: 'case-id-mono', text: c.edition }) : null),
          el('td', null, c.patternKey ? (PATTERN_LABEL[c.patternKey] || c.patternKey) : '—'),
          el('td', null, el('span', { className: 'pill is-neutral', text: OUTCOME_LABEL[c.outcome] || c.outcome })),
          el('td', { className: 'mono td-cohort' },
            COHORT_LABEL[c.cohort] || c.cohort,
            c.isAiScreened ? el('div', null, el('span', { className: 'pill is-ai-screened', text: 'AI · Unreviewed' })) : null
          ),
          el('td', null, el('span', { className: 'pill ' + lh.cls, text: lh.label })),
          el('td', { className: 'td-id', text: c.id, title: c.id })
        ));
      });
      host.appendChild(el('div', { className: 'table-wrap' }, el('table', { className: 'editorial-table cases-table' }, el('thead', null, theadTr), tbody)));
      if (sorted.length > tSlice.length) {
        var moreT = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Show ' + Math.min(200, sorted.length - tSlice.length) + ' more rows' });
        moreT.addEventListener('click', function () { explorerState.tableLimit = tLimit + 200; renderCasesResults(corpus, host, metaLine); });
        var allT = el('button', { type: 'button', className: 'btn-quiet btn-sm', text: 'Show all ' + sorted.length + ' rows' });
        allT.addEventListener('click', function () { explorerState.tableLimit = sorted.length + 10; renderCasesResults(corpus, host, metaLine); });
        host.appendChild(el('div', { className: 'btn-show-more-wrap' },
          el('span', { className: 'mono muted-note', text: 'Showing ' + tSlice.length + ' of ' + sorted.length }),
          moreT, allT
        ));
      }
      return;
    }

    // Default Cards layout grouped cleanly by Pattern (surface Core 54 + Pass-2-verified AI edits/replies first!)
    var cLimit = explorerState.cardsLimit || 120;
    var orderedRows = rows.slice().sort(function (a, b) {
      var rank = function (x) {
        if (x.cohort === 'core54') return 0;
        if (x.isAiScreened && (x.outcome === 'candidate_edit' || x.outcome === 'keep_guide')) return 1;
        if (!x.isAiScreened && x.cohort !== 'historicalSO') return 2;
        if (x.isAiScreened && x.verifiedPass2 === false) return 3;
        if (x.isAiScreened) return 4;
        return 5;
      };
      return rank(a) - rank(b);
    });
    var visibleRows = orderedRows.slice(0, cLimit);
    var pOrder = ['verification', 'scope', 'findability', 'clarity', 'no_doc_gap', 'insufficient_info', 'out_of_scope'];
    var pTitles = {};
    corpus.patterns.forEach(function (p) { pTitles[p.key] = p.name; });
    pTitles.no_doc_gap = 'No doc gap observed (AI-screened)';
    pTitles.insufficient_info = 'Needs OS, device, or SDK details (AI-screened)';
    pTitles.out_of_scope = 'Ruled outside MC SW scope (AI-screened)';

    pOrder.forEach(function (pk) {
      var group = visibleRows.filter(function (c) { return c.patternKey === pk; });
      if (!group.length) return;
      host.appendChild(el('section', { className: 'pattern-group' },
        el('div', { className: 'pattern-group-head' },
          el('h3', { text: pTitles[pk] || pk }),
          el('span', { className: 'pill is-neutral', text: group.length + ' shown' })
        ),
        el('div', { className: 'cases-grid' }, group.map(buildCaseCard))
      ));
    });
    var uncat = visibleRows.filter(function (c) { return !c.patternKey && c.cohort !== 'historicalSO'; });
    if (uncat.length) {
      host.appendChild(el('section', { className: 'pattern-group' },
        el('div', { className: 'pattern-group-head' },
          el('h3', { text: 'Additional studied threads (wider audit passes)' }),
          el('span', { className: 'pill is-neutral', text: uncat.length + ' shown' })
        ),
        el('div', { className: 'cases-grid' }, uncat.map(buildCaseCard))
      ));
    }
    var hist = visibleRows.filter(function (c) { return c.cohort === 'historicalSO'; });
    if (hist.length) {
      host.appendChild(el('section', { className: 'pattern-group' },
        el('div', { className: 'pattern-group-head' },
          el('h3', { text: 'Historical Stack Overflow references (separate from Zebra totals)' }),
          el('span', { className: 'pill is-neutral', text: hist.length + ' separate' })
        ),
        el('div', { className: 'cases-grid' }, hist.map(buildCaseCard))
      ));
    }
    if (rows.length > visibleRows.length) {
      var moreC = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Show ' + Math.min(180, rows.length - visibleRows.length) + ' more cards' });
      moreC.addEventListener('click', function () { explorerState.cardsLimit = cLimit + 180; renderCasesResults(corpus, host, metaLine); });
      var allC = el('button', { type: 'button', className: 'btn-quiet btn-sm', text: 'Show all ' + rows.length + ' cards' });
      allC.addEventListener('click', function () { explorerState.cardsLimit = rows.length + 10; renderCasesResults(corpus, host, metaLine); });
      host.appendChild(el('div', { className: 'btn-show-more-wrap' },
        el('span', { className: 'mono muted-note', text: 'Showing ' + visibleRows.length + ' of ' + rows.length + ' cards' }),
        moreC, allC
      ));
    }
  }

  // Tab 4: Clean Plain-English 20-Question Pilot Summary (Technical telemetry tucked into <details>)
  function renderExtensionSwarm(corpus) {
    var box = document.getElementById('swarm-highlight-box');
    if (!box || !corpus.liveSwarmHighlight) return;
    var sw = corpus.liveSwarmHighlight;
    var linCount = Number(sw.templateLineagePatterns || 0);
    var spanCount = Number(sw.executionSpans || sw.wireCalls || 0);
    var postNote = sw.boardPosts ? (sw.boardPosts + ' team board updates') : '';

    var tokTotal = Number(sw.totalTokens || 7493652);
    var tokPer10 = (tokTotal / Math.max(1, Number(sw.curatedCases || 20) / 10) / 1e6).toFixed(2);
    var techDetails = el('details', { className: 'cohort-disclosure' },
      el('summary', { text: 'Technical pilot audit notes & honest limits' }),
      el('p', { className: 'muted-note', text: sw.note + ' Scope: ' + sw.breakdown + '. ' + sw.skippedReason + '.' }),
      el('p', { className: 'muted-note', text: sw.honestCorrection }),
      el('p', { className: 'muted-note', text: 'Execution trace: ' + spanCount + ' verified tool spans · ' + postNote + ' · ' + sw.httpErrors + ' HTTP 4xx/5xx responses · ' + (sw.timedOutRetry || 0) + ' client timeouts flagged for retry · ' + (tokTotal / 1e6).toFixed(2) + 'M tokens total (~' + tokPer10 + 'M tokens / 10 cases).' })
    );

    box.replaceChildren(
      el('div', { className: 'diff-meta-row' },
        el('span', { className: 'pill is-ok', text: 'End-to-end 20-question pilot · recorded on ' + (sw.sourceRunExtensionVersion || 'v1.0.0') }),
        el('span', { className: 'pill is-neutral', text: 'Counted separately from the 225-thread study' })
      ),
      el('h3', { className: 'diff-card-title', text: 'How the browser assistant performed on 20 real Zebra cases' }),
      el('p', { className: 'muted-note', text: 'Using the same multi-agent team workflow built into the extension (v1.0.0 local-model run; v1.0.1 ships polish fixes), the assistant audited 20 public Zebra questions against exact-version TechDocs—separating recurring patterns from already-clear pages without server infrastructure.' }),
      el('div', { className: 'swarm-stats' },
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.curatedCases) }), el('p', { className: 'lbl', text: 'Public Zebra cases audited' })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.verifiedDrafts != null ? sw.verifiedDrafts : sw.evaluatedCases) }), el('p', { className: 'lbl', text: 'Drafted fixes (pending eng sign-off)' })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.independentCrossCasePatterns) }), el('p', { className: 'lbl', text: 'Cross-case patterns' + (linCount > 0 ? ' (+' + linCount + ' shared templates)' : '') })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.noChangeControls || 0) }), el('p', { className: 'lbl', text: 'Clear guides left unchanged' }))
      ),
      techDetails
    );
  }

  function initSubtabs() {
    document.querySelectorAll('[data-subtab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        clearToast();
        explorerState.subtab = btn.getAttribute('data-subtab');
        renderExplorer();
      });
    });
  }

  function hydrate(corpus) {
    currentCorpus = corpus;
    var t = corpus.totals || {};

    // Verify dynamic hero counts match corpus
    var setTxt = function (id, val) { var n = document.getElementById(id); if (n) n.textContent = String(val); };
    var totalUnique = (censusSummary && censusSummary.reconciliation && censusSummary.reconciliation.combinedUniqueZebraThreads) || t.uniqueZebraUrls || 682;
    var aiKeepCount = (censusSummary && censusSummary.outcomeBreakdown && censusSummary.outcomeBreakdown.netNewAiCensus && censusSummary.outcomeBreakdown.netNewAiCensus.keep_guide && censusSummary.outcomeBreakdown.netNewAiCensus.keep_guide.count) || 15;
    var totalReplies = (t.replyCandidates || 39) + aiKeepCount;
    setTxt('metric-patterns', corpus.patterns.length);
    setTxt('metric-findings', t.liveFindings || corpus.liveFindings.length);
    setTxt('metric-unique-urls', totalUnique);
    setTxt('subtab-cases-count', 'Studied Cases (54 → ' + totalUnique + ')');
    setTxt('subtab-replies-count', 'Draft Replies (' + totalReplies + ')');
    setTxt('subtab-glossary-count', 'Terminology Guide (' + (t.vocabGlossary || 24) + ')');

    var skyRoot = document.getElementById('sky');
    if (skyRoot && window.ZebraKnowledgeUniverse) {
      universeApi = window.ZebraKnowledgeUniverse.mount({
        root: skyRoot,
        corpus: corpus,
        onJumpToDiff: jumpToDiff,
        onOpenLightbox: openLightbox,
        onCopyReply: function (c) { copyText(c.replyDraft || '', 'Clean draft reply copied'); },
        onFilterCasesByPattern: filterCasesByPattern,
        onToast: showToast
      });
    }

    renderPatternChart(corpus);
    renderWriterChecks(corpus);
    renderForumFootprint(corpus);
    if (censusSummary) renderCensusIntelligence(censusSummary);
    if (liveBrowse) renderLiveBrowseHighlights(liveBrowse);
    populatePdfSummary(corpus);
    var patternsEl = document.getElementById('patterns');
    if (patternsEl) patternsEl.open = true;
    renderLiveDiffs(corpus);
    renderExplorer();
    renderExtensionSwarm(corpus);
    syncTabsAria();
  }

  function initDemoVideoFacade() {
    var mount = document.getElementById('demo-video-mount');
    var playBtn = document.getElementById('demo-video-play-btn');
    if (!mount || !playBtn) return;
    playBtn.addEventListener('click', function () {
      var src = mount.getAttribute('data-video-src') || '';
      if (!isSafeUrl(src)) return;
      var video = el('video', {
        controls: true,
        autoplay: true,
        playsinline: true,
        poster: '/document-reader/demo-poster-v100.png',
        src: src,
        'aria-label': mount.getAttribute('data-video-label') || 'Walkthrough video'
      });
      mount.replaceChildren(video);
      try {
        var playRes = video.play();
        if (playRes && typeof playRes.catch === 'function') playRes.catch(function () { /* user gesture handles */ });
      } catch (_err) { /* ignore headless autoplay refusal */ }
    });
  }

  function boot() {
    initTheme();
    initTabKeyboard();
    initModals();
    initSubtabs();
    initDemoVideoFacade();

    var pCorpus = fetch('/document-reader/corpus-v2.json', { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      });
    var pCensus = fetch('/document-reader/corpus-census-summary.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    var pLiveBrowse = fetch('/document-reader/live-browse-20261225.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });

    Promise.all([pCorpus, pCensus, pLiveBrowse])
      .then(function (res) {
        censusSummary = res[1];
        liveBrowse = res[2];
        hydrate(res[0]);
      })
      .catch(function (err) {
        var sky = document.getElementById('sky');
        if (sky) sky.textContent = 'Unable to load corpus-v2.json (' + String(err.message || err) + ').';
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
