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
      renderVisualArchitecture(currentCorpus);
      renderSystemicPatterns(currentCorpus);
      renderPatternChart(currentCorpus);
      renderForumFootprint(currentCorpus);
      renderLiveTriageVisual(currentCorpus);
      renderPriorityQuadrant(currentCorpus, liveBrowse);
      renderExtWorkflowVisual();
      renderExtLinterScorecard();
    }
    if (censusSummary) {
      renderCensusIntelligence(censusSummary);
    }
    if (liveBrowse) {
      renderLiveBrowseHighlights(liveBrowse);
      renderTab1PortalHealthMatrix(liveBrowse);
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
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        setTimeout(function () {
          syncTabsAria();
          window.scrollTo({ top: 0, behavior: 'auto' });
        }, 0);
      });
    });
    window.addEventListener('hashchange', function () {
      var h = window.location.hash || '';
      if (/^#(?:findings|live-techdocs-audit|quick-fixes|cases|agent-progress|tool-demo)?$/.test(h)) {
        setTimeout(function () {
          syncTabsAria();
          window.scrollTo({ top: 0, behavior: 'auto' });
        }, 10);
      }
    });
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
  var pdfSizeLabel = '1,012 KiB';
  function populatePdfSummary(corpus) {
    var host = document.getElementById('pdf-modal-summary');
    if (!host || !corpus) return;
    var t = corpus.totals || {};
    var sw = corpus.liveSwarmHighlight || {};
    var cs = censusSummary;
    var mat = (cs && cs.productPatternMatrix) || {};
    var rec = (cs && cs.reconciliation) || {};
    var mc = (liveBrowse && liveBrowse.liveMergeConflicts) || {};
    var totalUnique = rec.combinedUniqueZebraThreads || t.uniqueZebraUrls || 682;
    var totalInScope = mat.totalInScope || 599;
    var aiReplies = (cs && cs.passStats && cs.passStats.cleanAiReplyDrafts != null) ? cs.passStats.cleanAiReplyDrafts : 14;
    var totalReplies = (t.replyCandidates || 39) + aiReplies;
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
            el('li', { text: totalUnique + ' unique Zebra forum threads screened (' + totalInScope + ' confirmed MC SW: 54 deep-reviewed + ' + (totalInScope - 54) + ' AI-screened; 50 out-of-scope & 33 RFID-only kept separate).' }),
            el('li', { text: '56.4% (' + ((mat.columnTotals && mat.columnTotals.insufficient_info) || 338) + '/' + totalInScope + ') of open-forum Mobile Computing posts omit OS, device, or SDK details — showing why upfront intake prompts beat guesswork.' }),
            el('li', { text: (t.liveFindings || 9) + ' confirmed live content disagreements (incl. 1 ButtonBar template spanning 50 pages) + ' + (mc.totalConflictPages || 157) + ' unique /latest/ pages hit by 1 Git merge commit.' }),
            el('li', { text: totalReplies + ' clean draft replies (' + (t.replyCandidates || 39) + ' curated + ' + aiReplies + ' AI-screened, all confirming version first); hardware tests: 0/57 (not run).' })
          )
        ),
        el('article', { className: 'pdf-preview-card' },
          el('div', { className: 'diff-meta-row' },
            el('span', { className: 'pill is-ok', text: 'Page 2 of 2' }),
            el('span', { className: 'mono', text: 'Live Fixes & Action Plan' })
          ),
          el('h4', { text: 'Live disagreements, publishing-pipeline catch & action plan' }),
          el('ul', { className: 'pdf-preview-list' },
            el('li', { text: 'Dec 27 canonical live sweep (' + (mc.totalPagesChecked || 567) + ' unique pages): ' + (mc.totalConflictPages || 157) + ' /latest/ pages across ' + (mc.affectedProductsCount || 5) + ' portals expose ' + ((mc.totalRawMarkers || 5149).toLocaleString()) + ' raw <<<<<<< HEAD markers from commit 02dae315 — fixable with 1 fail-closed CI gate.' }),
            el('li', { text: 'Top matched TechDocs pages & Developer → Official glossary grounded in live TechDocs editions (EHS & StageNow /latest/ guides flagged Conflict live).' }),
            el('li', { text: 'Optional Browser Assistant (v1.0.2 · $0/mo, zero database): separate 20-case pilot flagged 10 suggested doc fixes (' + (sw.verifiedDrafts || 9) + ' drafts), left ' + (sw.noChangeControls || 5) + ' clear guides unchanged, held ' + (sw.needsDeviceInfo || 3) + ' for device info, and flagged ' + (sw.timedOutRetry || 2) + ' timeouts for retry.' })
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
  function themePalette() {
    var paper = document.documentElement.getAttribute('data-paper') || 'light';
    var isDark = paper === 'dark';
    var isForest = paper === 'forest';
    return {
      paper: paper,
      isDark: isDark,
      sheet: isDark ? '#121417' : (isForest ? '#f8f9f7' : '#fafaf8'),
      elevated: isDark ? '#181b20' : (isForest ? '#fcfdfb' : '#fdfdfb'),
      surface: isDark ? '#1e232b' : (isForest ? '#eef2ec' : '#f3f3ef'),
      line: isDark ? '#2d323b' : (isForest ? '#cdd8cb' : '#d5d5ce'),
      ink: isDark ? '#eceae4' : (isForest ? '#18261d' : '#121417'),
      body: isDark ? '#d5d7dd' : (isForest ? '#2a3a30' : '#252830'),
      muted: isDark ? '#9ca3b0' : (isForest ? '#506357' : '#555b68'),
      accent: isDark ? '#8ab0ff' : (isForest ? '#155e4a' : '#002fa7'),
      accentSoft: isDark ? '#212b3d' : (isForest ? '#e8f3ef' : '#ebf0fc'),
      ok: isDark ? '#6fc7ae' : '#155e4a',
      okSoft: isDark ? '#152822' : '#edf6f3',
      danger: isDark ? '#e8957e' : '#9e3b28',
      dangerSoft: isDark ? '#301b16' : '#faf1ef',
      warn: isDark ? '#e5be73' : '#7d5612',
      warnSoft: isDark ? '#2d2314' : '#f8f3e7',
      violet: isDark ? '#b5a8f0' : '#4e4480',
      violetSoft: isDark ? '#231f33' : '#f2effa',
      track: isDark ? '#232830' : (isForest ? '#e3ece0' : '#ecebe6')
    };
  }

  // Visual #1 (Tab 1): End-to-End Diagnostic Architecture Flow SVG (5-Second Executive Read)
  function renderVisualArchitecture(corpus) {
    var mount = document.getElementById('visual-architecture-mount');
    if (!mount) return;
    var c = themePalette();
    var mc = (liveBrowse && liveBrowse.liveMergeConflicts) || {};
    var confPages = mc.totalConflictPages || 157;
    var confMarkers = mc.totalRawMarkers || 5149;
    var totalCheckedPages = mc.totalPagesChecked || 567;
    var mat = (censusSummary && censusSummary.productPatternMatrix) || {};
    var totalMc = mat.totalInScope || 599;
    var missPct = (mat.columnPct && mat.columnPct.insufficient_info != null) ? mat.columnPct.insufficient_info.toFixed(1) : '56.4';
    var aiRep = (censusSummary && censusSummary.passStats && censusSummary.passStats.cleanAiReplyDrafts != null) ? censusSummary.passStats.cleanAiReplyDrafts : 14;
    var totalRep = ((corpus && corpus.totals && corpus.totals.replyCandidates) || 39) + aiRep;

    var svg = svgEl('svg', {
      viewBox: '0 0 980 236',
      class: 'visual-svg-full',
      role: 'img',
      'aria-label': 'Visual diagnostic map showing how ' + totalMc + ' Mobile Computing forum threads and ' + totalCheckedPages + ' unique live TechDocs pages split into Engineering CI/Template Fixes and Cited Support Replies'
    });

    function box(x, y, w, h, fill, stroke, rx) {
      return svgEl('rect', { x: x, y: y, width: w, height: h, rx: rx || 10, fill: fill, stroke: stroke, 'stroke-width': 1.3 });
    }
    function txt(x, y, str, opts) {
      var o = opts || {};
      var node = svgEl('text', {
        x: x, y: y,
        fill: o.fill || c.ink,
        'font-family': o.mono ? 'Atkinson Hyperlegible Mono, monospace' : (o.serif ? 'Newsreader, Georgia, serif' : 'Atkinson Hyperlegible Next, sans-serif'),
        'font-size': o.size || 12,
        'font-weight': o.weight || 500,
        'text-anchor': o.anchor || 'start'
      });
      node.textContent = str;
      return node;
    }

    svg.appendChild(txt(18, 20, '1 · LIVE & ARCHIVE EVIDENCE', { mono: true, size: 10.5, weight: 700, fill: c.muted }));
    svg.appendChild(txt(332, 20, '2 · ROOT-CAUSE DIAGNOSIS', { mono: true, size: 10.5, weight: 700, fill: c.muted }));
    svg.appendChild(txt(640, 20, '3 · TWO MAINTENANCE LEVERS (CLICK TO OPEN)', { mono: true, size: 10.5, weight: 700, fill: c.muted }));

    svg.appendChild(box(16, 34, 266, 86, c.surface, c.line, 10));
    svg.appendChild(txt(30, 56, 'Developer Forum Corpus', { size: 13.5, weight: 700 }));
    svg.appendChild(txt(30, 77, totalMc + ' confirmed Mobile Computing SW', { mono: true, size: 11.2, weight: 600, fill: c.accent }));
    svg.appendChild(txt(30, 96, '54 deep-reviewed · 545 AI-screened', { size: 11, fill: c.muted }));
    svg.appendChild(txt(30, 111, 'Printers, scanners & RFID excluded', { size: 10.5, fill: c.muted }));

    svg.appendChild(box(16, 134, 266, 86, c.surface, c.line, 10));
    svg.appendChild(txt(30, 156, 'Live techdocs.zebra.com Sweep', { size: 13.5, weight: 700 }));
    svg.appendChild(txt(30, 177, totalCheckedPages + ' /latest/ + 42 DW 15 API pages', { mono: true, size: 10.6, weight: 600, fill: c.danger }));
    svg.appendChild(txt(30, 196, 'Canonical sweep Dec 27, 2026', { size: 11, fill: c.muted }));
    svg.appendChild(txt(30, 211, 'Zero hardware tests; zero Zebra edits', { size: 10.5, fill: c.muted }));

    svg.appendChild(svgEl('path', { d: 'M282 77 C 304 77, 304 122, 326 122', fill: 'none', stroke: c.line, 'stroke-width': 1.8 }));
    svg.appendChild(svgEl('path', { d: 'M282 177 C 304 177, 304 134, 326 134', fill: 'none', stroke: c.line, 'stroke-width': 1.8 }));

    svg.appendChild(box(328, 44, 246, 166, c.accentSoft, c.accent, 12));
    svg.appendChild(txt(344, 66, '6 Systemic Root Patterns', { serif: true, size: 16, weight: 600, fill: c.ink }));
    svg.appendChild(txt(344, 88, '1. Build/template fan-out (' + confPages + ' + 50)', { size: 10.6, fill: c.body }));
    svg.appendChild(txt(344, 105, '2. Spec vs. code drift (9 live APIs)', { size: 10.6, fill: c.body }));
    svg.appendChild(txt(344, 122, '3. Open loops / no verify (19/54)', { size: 10.6, fill: c.body }));
    svg.appendChild(txt(344, 139, '4. Edition / NuGet / 404 drift (14/54)', { size: 10.6, fill: c.body }));
    svg.appendChild(txt(344, 156, '5. Multi-tool setup splits (11/54)', { size: 10.6, fill: c.body }));
    svg.appendChild(txt(344, 173, '6. Intake gap (' + missPct + '% no OS/SDK)', { size: 10.6, fill: c.body }));
    svg.appendChild(txt(344, 196, 'Fix once in CI · Leave clear docs alone', { mono: true, size: 8.4, weight: 600, fill: c.accent }));

    svg.appendChild(svgEl('path', { d: 'M574 104 C 602 104, 602 78, 634 78', fill: 'none', stroke: c.accent, 'stroke-width': 2 }));
    svg.appendChild(svgEl('path', { d: 'M574 152 C 602 152, 602 178, 634 178', fill: 'none', stroke: c.ok, 'stroke-width': 2 }));

    var g1 = svgEl('g', { class: 'svg-click-node', tabindex: '0', role: 'button', 'aria-label': 'Open Engineering Fix Queue: ' + confPages + ' merge-conflict pages, 50 ButtonBar pages, 9 live content fixes' });
    g1.appendChild(box(636, 34, 328, 88, c.dangerSoft, c.danger, 10));
    g1.appendChild(txt(652, 56, 'LEVER 1 · ENGINEERING & DOCS CI', { mono: true, size: 10, weight: 700, fill: c.danger }));
    g1.appendChild(txt(652, 77, 'Fix shared templates & publish CI once', { size: 13.5, weight: 700, fill: c.ink }));
    g1.appendChild(txt(652, 96, confPages + ' conflict pgs (' + confMarkers.toLocaleString() + ') · 50 ButtonBar · 9 diffs', { mono: true, size: 9.8, fill: c.body }));
    g1.appendChild(txt(652, 113, 'Open Fix Queue →', { size: 11, weight: 700, fill: c.danger }));
    var goFix = function () { jumpToTab('#live-techdocs-audit'); };
    g1.addEventListener('click', goFix);
    g1.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); goFix(); } });
    svg.appendChild(g1);

    var g2 = svgEl('g', { class: 'svg-click-node', tabindex: '0', role: 'button', 'aria-label': 'Open 53 clean cited draft replies without editing clear TechDocs pages' });
    g2.appendChild(box(636, 134, 328, 88, c.okSoft, c.ok, 10));
    g2.appendChild(txt(652, 156, 'LEVER 2 · SUPPORT & INTAKE TRIAGE', { mono: true, size: 10, weight: 700, fill: c.ok }));
    g2.appendChild(txt(652, 177, 'Answer from today\'s docs + ask version first', { size: 13.5, weight: 700, fill: c.ink }));
    g2.appendChild(txt(652, 196, totalRep + ' cited replies (0 edits) · ' + missPct + '% intake gap', { mono: true, size: 9.8, fill: c.body }));
    g2.appendChild(txt(652, 213, 'Browse ' + totalRep + ' Draft Replies →', { size: 11, weight: 700, fill: c.ok }));
    var goRep = function () {
      explorerState.subtab = 'replies';
      jumpToTab('#cases', function () { renderExplorer(); });
    };
    g2.addEventListener('click', goRep);
    g2.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); goRep(); } });
    svg.appendChild(g2);

    mount.replaceChildren(
      el('div', { className: 'visual-arch-head' },
        el('h3', { text: 'At a glance: From ' + totalMc + ' developer threads & ' + (totalCheckedPages + 42) + ' live TechDocs page checks to two maintenance levers' }),
        el('span', { className: 'visual-arch-sub', text: 'Click either lever on the right to inspect fixes or ready replies' })
      ),
      el('div', { className: 'visual-svg-scroll' }, svg),
      el('p', { className: 'svg-swipe-hint', text: 'Swipe → to read full diagram' })
    );
  }

  // Visual #2 (Tab 1): Six Fundamental Systemic Root-Cause Patterns (Symmetrical 3x2 Engineering Grid)
  function renderSystemicPatterns(corpus) {
    var mount = document.getElementById('systemic-patterns-mount');
    if (!mount) return;
    var c = themePalette();
    mount.replaceChildren();

    function microFlow(leftTop, leftBot, rightTop, rightBot, leftCol, rightCol) {
      var s = svgEl('svg', { viewBox: '0 0 320 56', class: 'visual-svg-full', 'aria-hidden': 'true' });
      s.appendChild(svgEl('rect', { x: 2, y: 4, width: 138, height: 48, rx: 7, fill: c.elevated, stroke: leftCol, 'stroke-width': 1.25 }));
      var lt = svgEl('text', { x: 10, y: 21, fill: leftCol, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 8.2, 'font-weight': 700 });
      lt.textContent = leftTop;
      var lb = svgEl('text', { x: 10, y: 40, fill: c.ink, 'font-family': 'Atkinson Hyperlegible Next, sans-serif', 'font-size': 9.8, 'font-weight': 600 });
      lb.textContent = leftBot;
      s.appendChild(lt); s.appendChild(lb);

      s.appendChild(svgEl('line', { x1: 144, y1: 28, x2: 170, y2: 28, stroke: c.muted, 'stroke-width': 1.6 }));
      s.appendChild(svgEl('polygon', { points: '169,24 176,28 169,32', fill: c.muted }));

      s.appendChild(svgEl('rect', { x: 179, y: 4, width: 139, height: 48, rx: 7, fill: c.elevated, stroke: rightCol, 'stroke-width': 1.25 }));
      var rt = svgEl('text', { x: 187, y: 21, fill: rightCol, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 8.2, 'font-weight': 700 });
      rt.textContent = rightTop;
      var rb = svgEl('text', { x: 187, y: 40, fill: c.ink, 'font-family': 'Atkinson Hyperlegible Next, sans-serif', 'font-size': 9.8, 'font-weight': 600 });
      rb.textContent = rightBot;
      s.appendChild(rt); s.appendChild(rb);
      return s;
    }

    var confPages = (liveBrowse && liveBrowse.liveMergeConflicts && liveBrowse.liveMergeConflicts.totalConflictPages) || 157;
    var specs = [
      {
        tone: 'is-danger',
        pillCls: 'is-danger',
        owner: 'CI / Publishing',
        badge: confPages + ' conflict + 50 ButtonBar',
        title: '1. Shared Build & Template Fan-Out',
        flow: microFlow('1 UPSTREAM BUG', confPages + '+ live pages hit', '1 CI GATE', 'Blocks markers & case', c.danger, c.ok),
        rule: 'One unresolved Git merge (02dae315) or ButtonBar typo fans across 5+ portals—and even breaks inline SmartDocs JS—without a publish gate.',
        guard: 'Leave alone: Clean DataWedge 15.0 & MX 16.0 builds.',
        onClick: function () { jumpToTab('#live-techdocs-audit'); }
      },
      {
        tone: '',
        pillCls: 'is-accent',
        owner: 'SDK / API Eng',
        badge: '9 live APIs / tables',
        title: '2. Spec-Table vs. Code-Sample Drift',
        flow: microFlow('COPIED PROSE', 'Table ≠ Runnable Code', 'SCHEMA CHECK', 'Sync keys & types once', c.danger, c.accent),
        rule: 'Hand-copied Return Values tables diverge from Java/Kotlin samples across Get Config, Get Status, Enumerate Scanners & FileMgr Target URI.',
        guard: 'Leave alone: DataWedge 15.0 Get Active Profile.',
        onClick: function () { jumpToTab('#live-techdocs-audit'); }
      },
      {
        tone: 'is-ok',
        pillCls: 'is-ok',
        owner: 'Tech Writers',
        badge: '19 / 54 (35% · #1 gap)',
        title: '3. Open-Loop Workflows (No Verify)',
        flow: microFlow('FIRE & HOPE', 'Intent sent → ???', 'READ-BACK', 'Verify RESULT_INFO', c.warn, c.ok),
        rule: 'Guides show firing intents or saving profiles without showing how to read back RESULT_INFO, GET_CONFIG, or async scanner callbacks.',
        guard: 'Leave alone: DW 7.3 Scanner Input Plug-in.',
        onClick: function () { filterCasesByPattern('verification'); }
      },
      {
        tone: 'is-warn',
        pillCls: 'is-warn',
        owner: 'Release Ops',
        badge: '14 / 54 + 3 HTTP 404s',
        title: '4. Rolling /latest/ & Lifecycle Drift',
        flow: microFlow('STALE ALIAS', '/latest/ 9.0 ≠ 11.2', 'VERSION PIN', 'Pin OS, NuGet & build', c.warn, c.accent),
        rule: 'EMDK-Xamarin /latest/ serves 9.0 vs live 11.2, NuGet setup cites Win7/JDK 8u44, EHS 8.0 links unpinned, and 3 utility routes return 404.',
        guard: 'Leave alone: DW 8.1 MultiBarcode Licensing.',
        onClick: function () { filterCasesByPattern('scope'); }
      },
      {
        tone: 'is-violet',
        pillCls: 'is-violet',
        owner: 'Workflow UX',
        badge: '11 / 54 (20%)',
        title: '5. Multi-Tool Prerequisite Splits',
        flow: microFlow('4-TOOL TASK', 'Snippets hide setup', '1-LINE LINK', 'Same-version prereq', c.violet, c.ok),
        rule: 'Enterprise tasks cross StageNow, OEMinfo, DataWedge & Android code, yet snippets omit a same-version "Before running" setup link.',
        guard: 'Leave alone: EHS 2.8 Web-Link Removal.',
        onClick: function () { filterCasesByPattern('findability'); }
      },
      {
        tone: 'is-ok',
        pillCls: 'is-neutral',
        owner: 'Support Ops',
        badge: '56.4% (338/599) no ver',
        title: '6. Unstructured Intake & Queue Decay',
        flow: microFlow('0-REPLY POST', 'No OS / device / SDK', '3-FIELD FORM', 'Ask build + cite docs', c.warn, c.ok),
        rule: 'Over half of forum posts omit OS/device/SDK (6/6 newest live posts sit at 0 replies), while 26% of cases are already answered on TechDocs.',
        guard: 'Leave alone: 14 clear Core 54 guides (reply, don\'t edit).',
        onClick: function () { explorerState.subtab = 'replies'; jumpToTab('#cases', function () { renderExplorer(); }); }
      }
    ];

    specs.forEach(function (sp) {
      var btn = el('button', { type: 'button', className: 'btn-quiet btn-sm', text: 'Inspect →' });
      btn.addEventListener('click', sp.onClick);
      mount.appendChild(el('article', { className: 'systemic-card ' + sp.tone },
        el('div', { className: 'systemic-card-head' },
          el('span', { className: 'pill ' + sp.pillCls, text: sp.badge }),
          el('span', { className: 'pill is-neutral', text: sp.owner })
        ),
        el('h3', { text: sp.title }),
        el('div', { className: 'systemic-diagram' }, sp.flow),
        el('p', { className: 'systemic-rule', text: sp.rule }),
        el('div', { className: 'systemic-card-foot' },
          el('p', { className: 'systemic-guard', text: sp.guard }),
          btn
        )
      ));
    });
  }

  // Visual #2B (Tab 1): Unified 10-Portal Live TechDocs Health Matrix SVG (5 Affected + 5 Clean Controls)
  function renderTab1PortalHealthMatrix(lb) {
    var mount = document.getElementById('tab1-portal-health-svg');
    if (!mount || !lb) return;
    var c = themePalette();
    var mc = lb.liveMergeConflicts || {};
    var byProdMap = Object.create(null);
    (mc.byProduct || []).forEach(function (b) { byProdMap[b.product] = b; });
    var versions = lb.latestPublishedVersions || [];
    var rows = versions.map(function (v) {
      var hit = byProdMap[v.product];
      return {
        product: v.product.replace('Enterprise Home Screen (EHS)', 'Enterprise Home Screen').replace('MX (Mobility Extensions)', 'MX (Mobility Ext.)'),
        version: String(v.version || '').split(' ')[0],
        conflictPages: hit ? hit.conflictPages : 0,
        markers: hit ? hit.rawHeadMarkers : 0,
        clean: !hit && v.status === 'LIVE_200',
        url: (hit && hit.topPages && hit.topPages[0] && hit.topPages[0].url) || v.url
      };
    }).sort(function (a, b) {
      return (b.conflictPages - a.conflictPages) || a.product.localeCompare(b.product);
    });

    var maxP = Math.max.apply(null, rows.map(function (r) { return r.conflictPages; }).concat([1]));
    var rowH = 26;
    var svgH = 12 + rows.length * rowH + 8;
    var svg = svgEl('svg', {
      viewBox: '0 0 470 ' + svgH,
      class: 'visual-svg-full',
      role: 'img',
      'aria-label': 'All 10 Zebra Mobile Computing TechDocs portals checked live December 27: 5 with Git merge conflicts and 5 clean controls'
    });
    rows.forEach(function (r, idx) {
      var y = 10 + idx * rowH;
      var g = svgEl('g', { class: 'svg-click-node', tabindex: '0', role: 'button', 'aria-label': r.product + ': ' + (r.conflictPages > 0 ? r.conflictPages + ' conflict pages' : 'clean live 200') });
      var nm = svgEl('text', { x: 2, y: y + 14, fill: c.ink, 'font-family': 'Atkinson Hyperlegible Next, sans-serif', 'font-size': 11, 'font-weight': 600 });
      nm.textContent = r.product;
      g.appendChild(nm);
      g.appendChild(svgEl('rect', { x: 160, y: y + 5, width: 146, height: 11, rx: 3, fill: c.track }));
      if (r.conflictPages > 0) {
        var bw = Math.max(8, Math.round((r.conflictPages / maxP) * 146));
        g.appendChild(svgEl('rect', { x: 160, y: y + 5, width: bw, height: 11, rx: 3, fill: c.danger }));
        var st = svgEl('text', { x: 466, y: y + 14, 'text-anchor': 'end', fill: c.danger, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 9.8, 'font-weight': 700 });
        st.textContent = r.conflictPages + ' pgs · ' + r.markers.toLocaleString() + ' mkrs';
        g.appendChild(st);
      } else {
        g.appendChild(svgEl('rect', { x: 160, y: y + 5, width: 146, height: 11, rx: 3, fill: c.okSoft, stroke: c.ok, 'stroke-width': 0.8 }));
        var okT = svgEl('text', { x: 466, y: y + 14, 'text-anchor': 'end', fill: c.ok, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 9.8, 'font-weight': 700 });
        okT.textContent = '0 conflicts · Clean ✓';
        g.appendChild(okT);
      }
      var onAct = function () { jumpToTab('#live-techdocs-audit'); };
      g.addEventListener('click', onAct);
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onAct(); } });
      svg.appendChild(g);
    });
    mount.replaceChildren(svg);
  }

  // Visual #3 (Tab 2): Interactive Engineering Impact x Effort Priority Quadrant SVG
  function renderPriorityQuadrant(corpus, lb) {
    var mount = document.getElementById('live-priority-quadrant-mount');
    if (!mount) return;
    var c = themePalette();
    var mc = (lb && lb.liveMergeConflicts) || {};
    var confPages = mc.totalConflictPages || 157;

    var svg = svgEl('svg', {
      viewBox: '0 0 980 250',
      class: 'visual-svg-full',
      role: 'img',
      'aria-label': 'Interactive 2 by 2 engineering priority matrix plotting blast radius versus effort across all live Zebra TechDocs findings'
    });

    // Quadrant panels (X: Left = Ship Today / Low Effort, Right = Needs Eng Sign-off; Y: Top = High Blast Radius, Bottom = Targeted)
    var qX = 56, qY = 26, qW = 908, qH = 194, midX = qX + qW / 2, midY = qY + qH / 2;
    svg.appendChild(svgEl('rect', { x: qX, y: qY, width: qW / 2, height: qH / 2, fill: c.dangerSoft, stroke: c.line, 'stroke-width': 1 }));
    svg.appendChild(svgEl('rect', { x: midX, y: qY, width: qW / 2, height: qH / 2, fill: c.warnSoft, stroke: c.line, 'stroke-width': 1 }));
    svg.appendChild(svgEl('rect', { x: qX, y: midY, width: qW / 2, height: qH / 2, fill: c.okSoft, stroke: c.line, 'stroke-width': 1 }));
    svg.appendChild(svgEl('rect', { x: midX, y: midY, width: qW / 2, height: qH / 2, fill: c.surface, stroke: c.line, 'stroke-width': 1 }));

    function qText(x, y, str, opts) {
      var o = opts || {};
      var t = svgEl('text', {
        x: x, y: y,
        fill: o.fill || c.ink,
        'font-family': o.mono ? 'Atkinson Hyperlegible Mono, monospace' : 'Atkinson Hyperlegible Next, sans-serif',
        'font-size': o.size || 10.5,
        'font-weight': o.weight || 600,
        'text-anchor': o.anchor || 'start'
      });
      t.textContent = str;
      return t;
    }

    svg.appendChild(qText(qX + 10, qY + 16, 'P0 · SHIP THIS WEEK (1 GATE / 1 TEMPLATE → 207 PAGES)', { mono: true, size: 9.2, weight: 700, fill: c.danger }));
    svg.appendChild(qText(midX + 10, qY + 16, 'P2 · MULTI-EDITION CONTRACT CHECK (15-MIN ENG SIGN-OFF)', { mono: true, size: 9.2, weight: 700, fill: c.warn }));
    svg.appendChild(qText(qX + 10, midY + 16, 'P1 · WRITER PR TODAY (ZERO ENG BLOCK)', { mono: true, size: 9.2, weight: 700, fill: c.ok }));
    svg.appendChild(qText(midX + 10, midY + 16, 'P3 · SINGLE-API RUNTIME VERIFY (DATAWEDGE 15.0)', { mono: true, size: 9.2, weight: 700, fill: c.muted }));

    // Axis captions
    svg.appendChild(qText(qX + qW * 0.25, 240, '← LOWER EFFORT · CI GATE OR WRITER PR TODAY', { mono: true, size: 9.2, weight: 700, fill: c.ok, anchor: 'middle' }));
    svg.appendChild(qText(qX + qW * 0.75, 240, 'HIGHER EFFORT · CONFIRM RUNTIME CONTRACT W/ ENG →', { mono: true, size: 9.2, weight: 700, fill: c.warn, anchor: 'middle' }));
    var yLbl = qText(20, qY + qH / 2, 'BLAST RADIUS ↑', { mono: true, size: 9.5, weight: 700, fill: c.muted, anchor: 'middle' });
    yLbl.setAttribute('transform', 'rotate(-90 20 ' + (qY + qH / 2) + ')');
    svg.appendChild(yLbl);

    var nodes = [
      { x: 165, y: 74, r: 15, col: c.danger, lbl: 'CI Gate (' + confPages + ' pgs)', target: 'live-site-check-mount' },
      { x: 372, y: 86, r: 12, col: c.accent, lbl: 'ButtonBar (50 pgs)', target: 'live-finding-3', isDiff: true },
      { x: 640, y: 76, r: 11, col: c.warn, lbl: 'EB useNativeFonts (10 eds)', target: 'eb-font-matrix-section', openDetails: true },
      { x: 840, y: 90, r: 10, col: c.warn, lbl: 'StageNow/MX Target URI', target: 'live-finding-1', isDiff: true },
      { x: 145, y: 164, r: 8, col: c.ok, lbl: 'EB Feature Demo', target: 'live-finding-2', isDiff: true },
      { x: 295, y: 174, r: 8, col: c.ok, lbl: 'DW Scanner Status', target: 'live-finding-5', isDiff: true },
      { x: 432, y: 164, r: 8, col: c.ok, lbl: 'EHS 8.0 & Banners', target: 'live-finding-9', isDiff: true },
      { x: 622, y: 164, r: 8.5, col: c.accent, lbl: 'DW Get Config Key', target: 'live-finding-4', isDiff: true },
      { x: 765, y: 182, r: 8.5, col: c.accent, lbl: 'DW Status & Enum Types', target: 'live-finding-6', isDiff: true },
      { x: 890, y: 162, r: 8, col: c.muted, lbl: 'DW Notify / Ver', target: 'live-finding-8', isDiff: true }
    ];

    nodes.forEach(function (n) {
      var g = svgEl('g', { class: 'svg-click-node', tabindex: '0', role: 'button', 'aria-label': 'Jump to ' + n.lbl });
      g.appendChild(svgEl('circle', { cx: n.x, cy: n.y, r: n.r, fill: n.col, stroke: c.elevated, 'stroke-width': 2 }));
      var pillW = Math.max(94, n.lbl.length * 6.3 + 12);
      var px = Math.max(qX + 4, Math.min(qX + qW - pillW - 4, n.x - pillW / 2));
      var py = n.y + n.r + 4;
      if (py + 18 > qY + qH - 2) py = n.y - n.r - 22;
      g.appendChild(svgEl('rect', { x: px, y: py, width: pillW, height: 18, rx: 4, fill: c.elevated, stroke: n.col, 'stroke-width': 1 }));
      g.appendChild(qText(px + pillW / 2, py + 12.5, n.lbl, { size: 9.8, weight: 600, fill: c.ink, anchor: 'middle' }));
      var onJump = function () {
        if (n.isDiff && liveDiffFilter !== 'all' && currentCorpus) {
          liveDiffFilter = 'all';
          renderLiveDiffs(currentCorpus);
        }
        var elT = document.getElementById(n.target);
        if (elT) {
          if (n.openDetails && elT.tagName === 'DETAILS') elT.open = true;
          elT.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      };
      g.addEventListener('click', onJump);
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onJump(); } });
      svg.appendChild(g);
    });

    mount.replaceChildren(
      el('div', { className: 'visual-arch-head' },
        el('h3', { text: 'Sprint Priority Map: Blast radius vs. engineering effort' }),
        el('span', { className: 'visual-arch-sub', text: 'Click any plotted item to jump straight to its live diff or CI gate' })
      ),
      el('div', { className: 'visual-svg-scroll' }, svg),
      el('p', { className: 'svg-swipe-hint', text: 'Swipe → to explore priority map' })
    );
  }

  // Visual #4 (Tab 2): Quick-Win vs. Engineering-Sign-Off Triage Split SVG
  function renderLiveTriageVisual(corpus) {
    var mount = document.getElementById('live-triage-visual-mount');
    if (!mount || !corpus) return;
    var c = themePalette();
    var all = corpus.liveFindings || [];
    var nCopy = all.filter(function (f) { return !f.engConfirmNeeded && f.number !== 9; }).length;
    var nEng = all.filter(function (f) { return !!f.engConfirmNeeded; }).length;
    var nLink = all.filter(function (f) { return f.number === 9; }).length;
    var tot = Math.max(1, all.length);
    var wCopy = Math.round((nCopy / tot) * 840);
    var wEng = Math.round((nEng / tot) * 840);
    var wLink = Math.max(40, 840 - wCopy - wEng);

    var svg = svgEl('svg', { viewBox: '0 0 840 24', class: 'visual-svg-full', role: 'img', 'aria-label': 'Triage breakdown of 9 live TechDocs disagreements' });
    svg.appendChild(svgEl('rect', { x: 0, y: 4, width: Math.max(8, wCopy - 3), height: 16, rx: 4, fill: c.paper === 'forest' ? '#1f4e79' : c.accent }));
    svg.appendChild(svgEl('rect', { x: wCopy, y: 4, width: Math.max(8, wEng - 3), height: 16, rx: 4, fill: c.warn }));
    svg.appendChild(svgEl('rect', { x: wCopy + wEng, y: 4, width: Math.max(8, wLink), height: 16, rx: 4, fill: c.ok }));

    mount.replaceChildren(
      el('div', { className: 'triage-visual-card' },
        el('div', { className: 'triage-visual-head' },
          el('strong', { text: 'Content Disagreement Triage (9 Verified Live Findings · Filter Below)' }),
          el('span', { className: 'visual-arch-sub', text: 'Writers can ship ' + nCopy + ' fixes immediately (54 pages); ' + nEng + ' need a 15-min API check from engineering' })
        ),
        svg,
        el('div', { className: 'triage-visual-legend' },
          el('span', null, el('i', { className: 'chart-dot cd-edit', 'aria-hidden': 'true' }), 'Ready for Writer PR Today: ' + nCopy + ' (incl. 50 ButtonBar pages)'),
          el('span', null, el('i', { className: 'chart-dot cd-ev', 'aria-hidden': 'true' }), 'Confirm Runtime Contract Once: ' + nEng + ' (StageNow + 4 DW 15 APIs)'),
          el('span', null, el('i', { className: 'chart-dot cd-keep', 'aria-hidden': 'true' }), 'Link & Banner Pinning: ' + nLink + ' (EHS 8.0 + legacy banners)')
        )
      )
    );
  }

  // Visual #5 (Tab 4): 4-Step Local Browser Assistant Workflow SVG (Updated to 9 rules!)
  function renderExtWorkflowVisual() {
    var mount = document.getElementById('ext-workflow-visual-mount');
    if (!mount) return;
    var c = themePalette();
    var svg = svgEl('svg', {
      viewBox: '0 0 980 148',
      class: 'visual-svg-full',
      role: 'img',
      'aria-label': '4-step local browser assistant workflow: Capture open tab, run zero-key 9-rule linter, run optional local multi-agent Swarm, and export after human review'
    });
    var steps = [
      { x: 10, col: c.accent, bg: c.accentSoft, step: 'STEP 1 · CAPTURE', title: 'Open Any Zebra Tab', l1: 'TechDocs or Forum URL', l2: 'Or drop local .csv / .txt' },
      { x: 254, col: c.ok, bg: c.okSoft, step: 'STEP 2 · $0 INSTANT', title: 'Zero-Key Guide Check', l1: '9 rules incl. <<<<<<< HEAD', l2: '& return-type drift · <100ms' },
      { x: 498, col: c.violet, bg: c.violetSoft, step: 'STEP 3 · LOCAL SWARM', title: 'Multi-Agent Verification', l1: 'Coordinator + Case Analysts', l2: '+ Blind Verifier + Writer' },
      { x: 742, col: c.warn, bg: c.warnSoft, step: 'STEP 4 · HUMAN GATE', title: 'Edit & Export Artifacts', l1: 'Jira patch · Cited reply', l2: 'Excel · CSV · 2-page PDF' }
    ];
    steps.forEach(function (st, idx) {
      svg.appendChild(svgEl('rect', { x: st.x, y: 12, width: 224, height: 122, rx: 10, fill: st.bg, stroke: st.col, 'stroke-width': 1.3 }));
      var t0 = svgEl('text', { x: st.x + 14, y: 36, fill: st.col, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 10, 'font-weight': 700 });
      t0.textContent = st.step;
      var t1 = svgEl('text', { x: st.x + 14, y: 60, fill: c.ink, 'font-family': 'Newsreader, Georgia, serif', 'font-size': 15.5, 'font-weight': 600 });
      t1.textContent = st.title;
      var t2 = svgEl('text', { x: st.x + 14, y: 86, fill: c.body, 'font-family': 'Atkinson Hyperlegible Next, sans-serif', 'font-size': 11.5 });
      t2.textContent = st.l1;
      var t3 = svgEl('text', { x: st.x + 14, y: 106, fill: c.muted, 'font-family': 'Atkinson Hyperlegible Next, sans-serif', 'font-size': 11 });
      t3.textContent = st.l2;
      svg.appendChild(t0); svg.appendChild(t1); svg.appendChild(t2); svg.appendChild(t3);
      if (idx < steps.length - 1) {
        var ax = st.x + 228;
        svg.appendChild(svgEl('line', { x1: ax, y1: 73, x2: ax + 16, y2: 73, stroke: c.muted, 'stroke-width': 1.8 }));
        svg.appendChild(svgEl('polygon', { points: (ax + 14) + ',68 ' + (ax + 22) + ',73 ' + (ax + 14) + ',78', fill: c.muted }));
      }
    });
    mount.replaceChildren(
      el('div', { className: 'visual-arch-head' },
        el('h3', { text: 'How the browser assistant turns this audit into a repeatable team workflow' }),
        el('span', { className: 'visual-arch-sub', text: '100% browser-local · $0/mo server · human review required before every export' })
      ),
      el('div', { className: 'visual-svg-scroll' }, svg),
      el('p', { className: 'svg-swipe-hint', text: 'Swipe → to read full workflow' })
    );
  }

  // Visual #6 (Tab 4): Live 9-Rule Zero-Key Linter Proof Scorecard SVG
  function renderExtLinterScorecard() {
    var mount = document.getElementById('ext-linter-scorecard-mount');
    if (!mount) return;
    var c = themePalette();
    var svg = svgEl('svg', {
      viewBox: '0 0 980 124',
      class: 'visual-svg-full',
      role: 'img',
      'aria-label': 'Real Chromium verification of the built-in 9-rule zero-key TechDocs linter on live zebra.com pages'
    });
    var checks = [
      { x: 10, w: 230, col: c.danger, bg: c.dangerSoft, k: 'RULE 2B · MERGE CONFLICTS', n: '157 / 567', sub: 'Live /latest/ pages caught ($0)' },
      { x: 252, w: 230, col: c.accent, bg: c.accentSoft, k: 'RULES 1, 6 & 8 · DW 15 APIS', n: '5 / 5', sub: 'Broken live APIs flagged HIGH' },
      { x: 494, w: 230, col: c.ok, bg: c.okSoft, k: 'NEGATIVE CONTROL · LIVE', n: '0 false +', sub: 'Get Active Profile stays CLEAR' },
      { x: 736, w: 234, col: c.warn, bg: c.warnSoft, k: 'RUNTIME & PRIVACY', n: '< 100 ms', sub: 'Offline JS · 0 API keys · 0 servers' }
    ];
    checks.forEach(function (ch) {
      svg.appendChild(svgEl('rect', { x: ch.x, y: 10, width: ch.w, height: 102, rx: 10, fill: ch.bg, stroke: ch.col, 'stroke-width': 1.25 }));
      var t0 = svgEl('text', { x: ch.x + 14, y: 32, fill: ch.col, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 9.4, 'font-weight': 700 });
      t0.textContent = ch.k;
      var t1 = svgEl('text', { x: ch.x + 14, y: 68, fill: c.ink, 'font-family': 'Newsreader, Georgia, serif', 'font-size': 28, 'font-weight': 500 });
      t1.textContent = ch.n;
      var t2 = svgEl('text', { x: ch.x + 14, y: 94, fill: c.body, 'font-family': 'Atkinson Hyperlegible Next, sans-serif', 'font-size': 11.2 });
      t2.textContent = ch.sub;
      svg.appendChild(t0); svg.appendChild(t1); svg.appendChild(t2);
    });
    mount.replaceChildren(
      el('div', { className: 'visual-arch-head' },
        el('h3', { text: 'Live Chromium test results: Built-in 9-rule zero-key TechDocs linter (v1.0.2)' }),
        el('span', { className: 'visual-arch-sub', text: 'Verified live on techdocs.zebra.com · Dec 27, 2026' })
      ),
      el('div', { className: 'visual-svg-scroll' }, svg)
    );
  }

  function renderPatternChart(corpus) {
    var wrap = document.getElementById('pattern-chart-wrap');
    if (!wrap) return;
    wrap.replaceChildren();

    var paper = document.documentElement.getAttribute('data-paper') || 'light';
    var isDark = paper === 'dark';
    var isForest = paper === 'forest';
    var ink = isDark ? '#eceae4' : (isForest ? '#18261d' : '#121417');
    var muted = isDark ? '#9ca3b0' : (isForest ? '#506357' : '#555b68');
    var rowHover = isDark ? '#212630' : (isForest ? '#eaf0e7' : '#f3f3ef');
    var track = isDark ? '#232830' : (isForest ? '#e3ece0' : '#ecebe6');
    var colors = {
      edit: isDark ? '#8ab0ff' : (isForest ? '#1f4e79' : '#002fa7'),
      keep: isDark ? '#6fc7ae' : '#155e4a',
      ev: isDark ? '#e5be73' : '#8c5a18',
      note: isDark ? '#e8957e' : '#9e3b28'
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

  // Full-Population Census Intelligence (N = 599 confirmed MC SW, 682 unique Zebra URLs)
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
    var prevMatrixEl = document.getElementById('census-matrix-details');
    var prevLbEl = document.getElementById('census-leaderboard-details');
    var keepMatrixOpen = !!(prevMatrixEl && prevMatrixEl.open);
    var keepLbOpen = !!(prevLbEl && prevLbEl.open);
    mount.replaceChildren();

    var paper = document.documentElement.getAttribute('data-paper') || 'light';
    var isDark = paper === 'dark';
    var ink = isDark ? '#eceae4' : (paper === 'forest' ? '#18261d' : '#121417');
    var muted = isDark ? '#9ca3b0' : (paper === 'forest' ? '#506357' : '#555b68');
    var track = isDark ? '#232830' : (paper === 'forest' ? '#e3ece0' : '#ecebe6');
    var fullCol = isDark ? '#8ab0ff' : (paper === 'forest' ? '#1d3b2a' : '#002fa7');

    var rec = summary.reconciliation || {};
    var ps = summary.passStats || {};
    var mat = summary.productPatternMatrix || {};
    var lb = summary.coverageGapLeaderboard || {};
    var fun = (summary.funnel && summary.funnel.censusReaderReconciliation) || {};
    var totalInScope = mat.totalInScope || 599;
    var needsInfoCnt = (mat.columnTotals && mat.columnTotals.insufficient_info) || 338;
    var needsInfoPct = (mat.columnPct && mat.columnPct.insufficient_info != null) ? mat.columnPct.insufficient_info.toFixed(1) : '56.4';
    var aiReplies = ps.cleanAiReplyDrafts != null ? ps.cleanAiReplyDrafts : 14;
    var totalReplies = ((currentCorpus && currentCorpus.totals && currentCorpus.totals.replyCandidates) || 39) + aiReplies;

    // 1. Calm, executive-clear 4-KPI strip (single coherent reconciled numbers!)
    mount.appendChild(el('div', { className: 'census-kpi-strip' },
      el('div', { className: 'census-kpi-item' },
        el('p', { className: 'ck-num', text: String(rec.combinedUniqueZebraThreads || 682) }),
        el('p', { className: 'ck-lbl', text: 'Unique Zebra URLs screened' }),
        el('p', { className: 'ck-sub', text: totalInScope + ' confirmed MC SW · ' + (fun.aiOutOfScope || 50) + ' out-of-scope · ' + (rec.corpusV2RfidOutsideMcSw || 33) + ' RFID-only' })
      ),
      el('div', { className: 'census-kpi-item is-accent' },
        el('p', { className: 'ck-num', text: needsInfoPct + '%' }),
        el('p', { className: 'ck-lbl', text: 'Omit OS, device, or SDK info' }),
        el('p', { className: 'ck-sub', text: needsInfoCnt + ' of ' + totalInScope + ' open-forum MC SW posts need intake triage' })
      ),
      el('div', { className: 'census-kpi-item' },
        el('p', { className: 'ck-num', text: String(totalReplies) }),
        el('p', { className: 'ck-lbl', text: 'Clean draft replies ready' }),
        el('p', { className: 'ck-sub', text: '39 curated + ' + aiReplies + ' AI-screened (all confirm version first)' })
      ),
      el('div', { className: 'census-kpi-item' },
        el('p', { className: 'ck-num', text: '54 / ' + (totalInScope - 54) }),
        el('p', { className: 'ck-lbl', text: 'Deep-reviewed vs. AI-screened' }),
        el('p', { className: 'ck-sub', text: 'Strictly separated — AI drafts never mixed with manual edits' })
      )
    ));

    // 2. Concise Product Concentration Bars (ONE unified, non-contradictory product breakdown from N=599!)
    var rowsSorted = (mat.rows || []).slice().sort(function (a, b) { return b.total - a.total; });
    var prodMax = Math.max.apply(null, rowsSorted.map(function (r) { return r.total; }).concat([1]));
    var prodBars = el('div', { className: 'fp-list' });
    rowsSorted.forEach(function (row) {
      var pctW = Math.max(10, Math.round((row.total / prodMax) * 400));
      var missPct = (row.patternPct && row.patternPct.insufficient_info != null) ? Math.round(row.patternPct.insufficient_info) : 0;
      var btn = el('button', { type: 'button', className: 'hm-prod-btn', text: row.productFamily });
      btn.addEventListener('click', function () { jumpToCensusFilter({ product: row.productFamily }); });
      prodBars.appendChild(el('div', { className: 'fp-row' },
        el('div', { className: 'fp-row-head' },
          btn,
          el('span', { className: 'fp-row-val', text: row.total + ' threads (' + row.sharePct.toFixed(1) + '%) · ' + missPct + '% lack device/SDK details' })
        ),
        svgEl('svg', { viewBox: '0 0 400 8', class: 'fp-bar-svg', 'aria-hidden': 'true' },
          svgEl('rect', { x: 0, y: 0, width: 400, height: 8, rx: 4, fill: track }),
          svgEl('rect', { x: 0, y: 0, width: pctW, height: 8, rx: 4, fill: fullCol })
        )
      ));
    });
    mount.appendChild(el('div', { className: 'fp-card' },
      el('h3', { text: 'Confirmed Mobile Computing questions by product (N = ' + totalInScope + ')' }),
      el('p', { className: 'fp-sub', text: 'Single-label primary product assigned per thread (compare multi-label keyword mentions inside Data accounting below). Printers, standalone scanners, and RFID SDK threads are excluded.' }),
      prodBars
    ));

    // 3. Collapsible Deep Dive A: Full Product x Pattern Matrix (N = 599)
    var pKeys = ['verification', 'scope', 'findability', 'clarity', 'no_doc_gap', 'insufficient_info'];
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
    var editTot = rowsSorted.reduce(function (acc, r) { return acc + ((r.outcomes && r.outcomes.candidate_edit) || 0); }, 0);
    var keepTot = rowsSorted.reduce(function (acc, r) { return acc + ((r.outcomes && r.outcomes.keep_guide) || 0); }, 0);
    var totalRowTds = [
      el('td', { text: 'Total (confirmed MC SW)' }),
      el('td', { className: 'hm-cell' }, String(totalInScope), el('span', { className: 'hm-pct', text: '100%' }))
    ];
    pKeys.forEach(function (pk) {
      var val = ctTotals[pk] || 0;
      var pct = ctPct[pk] || 0;
      totalRowTds.push(el('td', { className: 'hm-cell' }, String(val), el('span', { className: 'hm-pct', text: pct.toFixed(1) + '%' })));
    });
    totalRowTds.push(el('td', { className: 'hm-cell', text: editTot + ' / ' + keepTot }));
    hBody.appendChild(el('tr', { className: 'hm-total-row' }, totalRowTds));

    mount.appendChild(el('details', { className: 'research-detail', id: 'census-matrix-details', open: keepMatrixOpen },
      el('summary', { text: 'Expand full Product × Pattern breakdown (N = ' + totalInScope + ' confirmed Mobile Computing threads)' }),
      el('p', { className: 'muted-note', text: 'Core 54 threads were deep-reviewed against live TechDocs; the remaining ' + (totalInScope - 54) + ' threads were AI-screened from opening posts only against 490/3,603 saved local pages. Because missing local pages or omitted versions increase Needs Info and generic-guide matches, do not treat AI screening percentages as identical to manual audit rates.' }),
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

    // 4. Collapsible Deep Dive B: Top 15 Matched TechDocs Pages (with honest Dec 26 CONFLICT_LIVE status!)
    var lbPages = lb.pages || [];
    var lbMax = Math.max.apply(null, lbPages.map(function (p) { return p.totalThreads; }).concat([1]));
    var lbList = el('div', { className: 'leaderboard-wrap' });
    lbPages.forEach(function (pg, i) {
      var barW = Math.max(8, Math.round((pg.totalThreads / lbMax) * 200));
      var barSvg = svgEl('svg', { viewBox: '0 0 200 8', preserveAspectRatio: 'none', class: 'lb-bar-svg', 'aria-hidden': 'true' },
        svgEl('rect', { x: 0, y: 0, width: 200, height: 8, rx: 3, fill: track }),
        svgEl('rect', { x: 0, y: 0, width: barW, height: 8, rx: 3, fill: fullCol })
      );
      var statusCls = pg.liveState === 'CONFLICT_LIVE' ? 'is-danger' : (pg.liveState === 'LIVE_200' ? 'is-ok' : (pg.liveState === 'ARCHIVE_STUB' ? 'is-warn' : 'is-neutral'));
      var statusLbl = pg.liveState === 'CONFLICT_LIVE' ? 'Conflict live' : (pg.liveState === 'LIVE_200' ? 'Live 200' : (pg.liveState === 'ARCHIVE_STUB' ? 'Archive Stub' : 'Unchecked'));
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

    mount.appendChild(el('details', { className: 'research-detail', id: 'census-leaderboard-details', open: keepLbOpen },
      el('summary', { text: 'Expand Top 15 most frequently matched TechDocs pages (' + (lb.top15TotalThreads || 159) + ' / ' + (lb.matchedDocThreads || 426) + ' matched threads)' }),
      el('p', { className: 'muted-note', text: 'Note: generic landing pages (such as DataWedge Get Started or FAQ) accumulate higher counts when local retrieval lacked a narrower API page. Pages marked Conflict live currently expose raw <<<<<<< HEAD markers on techdocs.zebra.com (verified Dec 27, 2026).' }),
      lbList
    ));
  }

  // Live Site Check (Dec 27, 2026) — canonical rstrip('/')-deduplicated /latest/ merge-conflict sweep, 404 utility routes, latest versions & verified post-Oct 26 pulse
  function renderLiveBrowseHighlights(lb) {
    if (!lb) return;
    var mc = lb.liveMergeConflicts || {};
    var byProd = (mc.byProduct || []).slice().sort(function (a, b) {
      return (b.conflictPages - a.conflictPages) || (b.rawHeadMarkers - a.rawHeadMarkers) || String(a.product).localeCompare(String(b.product));
    });
    var pages = mc.pages || [];
    var pulse = lb.postOct26ForumPulse || {};
    var broken = lb.brokenUtilityRoutes || [];
    var versions = lb.latestPublishedVersions || [];
    var totalConfPages = mc.totalConflictPages || pages.length || 157;
    var totalMarkers = mc.totalRawMarkers || 5149;
    var totalChecked = mc.totalPagesChecked || 567;
    var prodCount = mc.affectedProductsCount || byProd.length || 5;
    var shortCommit = String(mc.rootCauseCommit || '02dae315').slice(0, 8);

    // 1. Tab 1 compact 2-line strip right below Outcomes
    var tab1Mount = document.getElementById('live-browse-summary-mount');
    if (tab1Mount) {
      var jumpLink = el('a', { href: '#live-techdocs-audit', text: 'Inspect all ' + prodCount + ' affected portals & CI gate →' });
      jumpLink.addEventListener('click', function (ev) {
        ev.preventDefault();
        jumpToTab('#live-techdocs-audit', function () {
          var elT = document.getElementById('live-site-check-mount');
          if (elT) elT.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
      var notable = (pulse.notableMobileComputingThreads || []).slice(0, 3);
      var pulseLinks = notable.map(function (nt, idx) {
        var shortT = nt.product + ' (' + String(nt.date || '').slice(5) + ')';
        return el('span', null,
          idx > 0 ? ' · ' : '',
          isSafeUrl(nt.url)
            ? el('a', { href: nt.url, target: '_blank', rel: 'noopener noreferrer', text: shortT + ' ↗' })
            : shortT
        );
      });
      tab1Mount.replaceChildren(
        el('div', { className: 'live-pulse-strip', role: 'note', 'aria-label': 'Live site check December 27, 2026' },
          el('div', { className: 'live-pulse-item' },
            el('span', { className: 'live-pulse-kicker', text: 'Urgent Live Catch · Dec 27' }),
            el('strong', { text: totalConfPages + ' unique /latest/ TechDocs pages (' + totalMarkers.toLocaleString() + ' raw <<<<<<< HEAD markers)' }),
            ' across ' + prodCount + ' Mobile Computing portals (' + totalChecked + ' canonical URLs checked) share one unresolved Git merge commit (',
            el('code', { text: shortCommit }),
            '). ',
            jumpLink
          ),
          el('div', { className: 'live-pulse-item is-pulse' },
            el('span', { className: 'live-pulse-kicker', text: 'Post–Oct 26 Forum Pulse' }),
            el('strong', { text: (pulse.newThreadsAllProducts || 14) + ' new live threads' }),
            ' (Oct 27 – Dec 16; ' + (pulse.newThreadsMobileComputing || 3) + ' Mobile Computing, ' + (pulse.zeroReplyTopThreads || 6) + ' newest still at 0 replies): ',
            pulseLinks
          )
        )
      );
    }

    // 2. Tab 2 Visual Blast-Radius Chart (sorted & scaled strictly by conflictPages!) + Fail-Closed CI Merge-Conflict Gate Card
    var tab2Mount = document.getElementById('live-site-check-mount');
    if (tab2Mount) {
      var prevOpenIds = [];
      tab2Mount.querySelectorAll('details[id][open]').forEach(function (d) { prevOpenIds.push(d.id); });
      var pal = themePalette();
      var maxPages = Math.max.apply(null, byProd.map(function (b) { return b.conflictPages; }).concat([1]));
      var rowH = 34;
      var svgH = 26 + byProd.length * rowH + 6;
      var blastSvg = svgEl('svg', {
        viewBox: '0 0 540 ' + svgH,
        class: 'visual-svg-full',
        role: 'img',
        'aria-label': 'Blast radius of commit ' + shortCommit + ' across ' + prodCount + ' Zebra Mobile Computing portals totaling ' + totalConfPages + ' unique live pages and ' + totalMarkers.toLocaleString() + ' raw markers, sorted by unique conflict pages'
      });
      var hdr = svgEl('text', { x: 2, y: 14, fill: pal.muted, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 9.6, 'font-weight': 700 });
      hdr.textContent = 'UNIQUE /LATEST/ CONFLICT PAGES (SORTED & SCALED BY PAGE COUNT · CLICK BAR)';
      blastSvg.appendChild(hdr);
      byProd.forEach(function (bp, idx) {
        var y = 26 + idx * rowH;
        var bw = Math.max(8, Math.round((bp.conflictPages / maxPages) * 200));
        var topUrl = bp.topPages && bp.topPages[0] && bp.topPages[0].url;
        var g = svgEl('g', { class: topUrl && isSafeUrl(topUrl) ? 'svg-click-node' : '', tabindex: topUrl ? '0' : null, role: topUrl ? 'link' : null });
        var nm = svgEl('text', { x: 2, y: y + 15, fill: pal.ink, 'font-family': 'Atkinson Hyperlegible Next, sans-serif', 'font-size': 11.8, 'font-weight': 600 });
        nm.textContent = bp.product.replace('Enterprise Home Screen (EHS)', 'Enterprise Home Screen');
        g.appendChild(nm);
        g.appendChild(svgEl('rect', { x: 162, y: y + 4, width: 200, height: 14, rx: 4, fill: pal.track }));
        g.appendChild(svgEl('rect', { x: 162, y: y + 4, width: bw, height: 14, rx: 4, fill: pal.danger }));
        var st = svgEl('text', { x: 536, y: y + 15, 'text-anchor': 'end', fill: pal.danger, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 10.6, 'font-weight': 700 });
        st.textContent = bp.conflictPages + (bp.conflictPages === 1 ? ' pg · ' : ' pgs · ') + bp.rawHeadMarkers.toLocaleString() + ' mkrs ↗';
        g.appendChild(st);
        if (topUrl && isSafeUrl(topUrl)) {
          var openP = function () { window.open(topUrl, '_blank', 'noopener,noreferrer'); };
          g.addEventListener('click', openP);
          g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openP(); } });
        }
        blastSvg.appendChild(g);
      });

      var ciCmd = [
        'dir=_site',
        '[ -d "$dir" ] || { echo "ERROR: missing $dir" >&2; exit 2; }',
        'n=$(find "$dir" -type f \\( -name \'*.html\' -o -name \'*.htm\' -o -name \'*.xml\' -o -name \'*.js\' -o -name \'*.css\' -o -name \'*.md\' \\) | wc -l | tr -d \' \')',
        '[ "$n" -gt 0 ] || { echo "ERROR: no site files in $dir" >&2; exit 2; }',
        'hits=$(find "$dir" -type f \\( -name \'*.html\' -o -name \'*.htm\' -o -name \'*.xml\' -o -name \'*.js\' -o -name \'*.css\' -o -name \'*.md\' \\) -exec grep -EInH \'(<{7}|(&lt;|&#0*60;|&#x0*3c;){7})\' {} + 2>/dev/null | cut -c1-160 || true)',
        'if [ -n "$hits" ]; then',
        '  printf \'BLOCKED: merge-conflict marker(s) found:\\n%s\\n\' "$hits" >&2',
        '  exit 1',
        'fi',
        'echo "OK: scanned $n built files, 0 conflict markers."'
      ].join('\n');
      var copyCiBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy CI Gate' });
      copyCiBtn.addEventListener('click', function () { copyText(ciCmd, 'Copied fail-closed CI Merge-Conflict Gate'); });

      var brokenItems = broken.map(function (b) {
        return el('li', null,
          el('code', { text: shortTechDocsPath(b.url) }),
          ' (HTTP ' + b.http + ') → ',
          isSafeUrl(b.workingAlternative)
            ? el('a', { className: 'nowrap-link', href: b.workingAlternative, target: '_blank', rel: 'noopener noreferrer', text: shortTechDocsPath(b.workingAlternative) + ' ↗' })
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
          el('td', null, isSafeUrl(v.url) ? el('a', { className: 'nowrap-link', href: v.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }) : '—')
        ));
      });
      var apiSweep = lb.liveApiAndPrereqSweep || null;
      var apiSweepDetails = apiSweep && Array.isArray(apiSweep.highlights) && apiSweep.highlights.length
        ? el('details', { className: 'live-versions-details', id: 'live-api-sweep-details', open: prevOpenIds.indexOf('live-api-sweep-details') !== -1 },
            el('summary', { text: 'Additional Dec 26 live checks: ' + (apiSweep.dataWedge15ApiPagesChecked || 42) + ' DataWedge 15.0 API pages & EMDK-MAUI 11.2 prerequisites (' + apiSweep.highlights.length + ' findings)' }),
            el('ul', { className: 'live-hygiene-list' }, apiSweep.highlights.map(function (h) {
              return el('li', null,
                el('strong', { text: h.product + ' · ' + h.page + ': ' }),
                h.finding + ' ',
                isSafeUrl(h.url) ? el('a', { className: 'nowrap-link', href: h.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }) : null
              );
            }))
          )
        : null;

      tab2Mount.replaceChildren(
        el('aside', { className: 'live-hygiene-alert', 'aria-labelledby': 'live-hygiene-title' },
          el('div', { className: 'live-hygiene-head' },
            el('h3', { id: 'live-hygiene-title', text: 'Urgent publishing-pipeline catch (Dec 27, 2026): ' + totalConfPages + ' unique /latest/ pages expose ' + totalMarkers.toLocaleString() + ' raw Git merge-conflict markers' }),
            el('span', { className: 'pill is-danger', text: '1 shared merge commit (' + shortCommit + ')' })
          ),
          el('div', { className: 'blast-split' },
            el('div', { className: 'blast-chart-card' },
              el('div', { className: 'visual-svg-scroll is-blast-scroll' }, blastSvg),
              el('p', { className: 'svg-swipe-hint', text: 'Swipe → to view full counts' })
            ),
            el('div', { className: 'ci-gate-box' },
              el('h4', { text: '1-Step Fix: Fail-Closed CI Merge Gate' }),
              el('ul', { className: 'ci-gate-bullets' },
                el('li', { text: 'Blocks raw <<<<<<< HEAD & HTML-escaped markers across HTML, XML, JS, CSS & Markdown.' }),
                el('li', { text: 'Also prevents live SmartDocs JS SyntaxError crashes (confirmed in StageNow inline mxJSON).' }),
                el('li', { text: 'Fails closed on missing/empty _site/ build directories.' })
              ),
              el('div', { className: 'diff-meta-row' }, copyCiBtn),
              el('details', { className: 'ci-gate-details', id: 'ci-gate-script-details', open: prevOpenIds.indexOf('ci-gate-script-details') !== -1 },
                el('summary', { text: 'Inspect 10-line POSIX CI Gate script' }),
                el('pre', { className: 'ci-gate-code', text: ciCmd })
              )
            )
          ),
          el('details', { className: 'live-versions-details', id: 'live-broken-routes-details', open: prevOpenIds.indexOf('live-broken-routes-details') !== -1 },
            el('summary', { text: 'Confirmed HTTP 404 utility routes (' + broken.length + ' routes with live alternatives)' }),
            el('ul', { className: 'live-hygiene-list' }, brokenItems)
          ),
          apiSweepDetails,
          el('details', { className: 'live-versions-details', id: 'live-versions-list-details', open: prevOpenIds.indexOf('live-versions-list-details') !== -1 },
            el('summary', { text: 'Latest published TechDocs versions verified Dec 27, 2026 (' + versions.length + ' products)' }),
            el('div', { className: 'table-wrap' },
              el('table', { className: 'editorial-table' },
                el('thead', null, el('tr', null,
                  el('th', { text: 'Product' }),
                  el('th', { text: 'Latest live version' }),
                  el('th', { text: 'Status' }),
                  el('th', { text: 'Dec 27 observation' }),
                  el('th', { text: 'Link' })
                )),
                vBody
              )
            )
          ),
          el('p', { className: 'scope-pills-note' },
            'Canonical rstrip(\'/\')-deduplicated sweep across ' + totalChecked + ' URLs (0 duplicate URLs, 0 duplicate HTML bodies). ',
            el('a', { href: '/document-reader/live-browse-20261225.json', target: '_blank', rel: 'noopener noreferrer', text: 'Inspect full ' + totalConfPages + '-URL list (JSON) ↗' })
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
          lf.liveFindingStatus === 'STILL_BROKEN_LIVE' ? el('span', { className: 'pill is-danger', text: 'Verified live · Dec 27' }) : null,
          lf.liveFindingStatus === 'FIXED_LIVE' ? el('span', { className: 'pill is-ok', text: 'Fixed live · Dec 27' }) : null,
          lf.engConfirmNeeded
            ? el('span', { className: 'pill is-warn', text: 'Engineering confirmation needed' })
            : (lf.number === 9 ? el('span', { className: 'pill is-accent', text: 'Link & banner pinning' }) : el('span', { className: 'pill is-ok', text: 'Editorial clarity fix' }))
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
    cardsLimit: 12,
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
      if (explorerState.pattern !== 'all') {
        if (explorerState.pattern === 'unclassified') {
          if (c.patternKey) return false;
        } else if (c.patternKey !== explorerState.pattern) {
          return false;
        }
      }
      var fam = useUnifiedFam ? unifiedProductFamily(c) : (c.productFamily || c.product);
      if (explorerState.product !== 'all' && fam !== explorerState.product && (c.productFamily || c.product) !== explorerState.product) return false;
      if (q) {
        var hay = (c.id + ' ' + c.title + ' ' + fam + ' ' + c.product + ' ' + (c.edition || '') + ' ' + (c.plainCause || '') + ' ' + (c.suggestedAction || '') + ' ' + (c.matchedDocsTitle || '')).toLowerCase();
        var tokens = q.split(/\s+/).filter(Boolean);
        for (var ti = 0; ti < tokens.length; ti++) {
          if (hay.indexOf(tokens[ti]) === -1) return false;
        }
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
    var hasForumShot = c.screenshots && isSafeUrl(c.screenshots.forumReading || c.screenshots.forum);
    var hasDocsShot = c.screenshots && isSafeUrl(c.screenshots.docsReading || c.screenshots.docs);
    if (hasForumShot || hasDocsShot) {
      var evBtn = el('button', { type: 'button', className: 'case-evidence-btn', text: 'Compare Forum & TechDocs Excerpts ↗' });
      evBtn.addEventListener('click', function () { openLightbox(c); });
      shots = el('div', { className: 'case-evidence-strip' },
        evBtn,
        lh && lh.label ? el('span', { className: 'pill ' + lh.cls, text: lh.label }) : null
      );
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
        explorerState.cardsLimit = 12;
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
        explorerState.cardsLimit = 18;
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
        explorerState.cardsLimit = 18;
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

      // Pattern pills: compute LIVE dynamic counts for the currently active scope (fixes F-101-09!)
      var scopeSubset = getMergedCases(corpus).filter(function (c) { return !!explorerState.cohorts[c.cohort]; });
      var patCounts = Object.create(null);
      scopeSubset.forEach(function (c) {
        var pk = c.patternKey || 'none';
        patCounts[pk] = (patCounts[pk] || 0) + 1;
      });
      var patternRow = el('div', { className: 'filter-row' }, el('span', { className: 'sky-kicker', text: 'Pattern' }));
      var pSpecs = [{ k: 'all', label: 'All (' + scopeSubset.length + ')' }].concat(
        corpus.patterns.map(function (p) { return { k: p.key, label: p.shortName + ' (' + (patCounts[p.key] || 0) + ')' }; })
      );
      if (explorerState.cohorts.aiCensus) {
        pSpecs.push({ k: 'no_doc_gap', label: 'No doc gap (' + (patCounts.no_doc_gap || 0) + ')' });
        pSpecs.push({ k: 'insufficient_info', label: 'Needs info (' + (patCounts.insufficient_info || 0) + ')' });
        pSpecs.push({ k: 'out_of_scope', label: 'Out of scope (' + (patCounts.out_of_scope || 0) + ')' });
      }
      if (patCounts.none > 0) {
        pSpecs.push({ k: 'unclassified', label: (explorerState.cohorts.aiCensus ? 'Curated non-Core (' : 'Unassigned pass (') + patCounts.none + ')' });
      }
      var patternScopeNote = (explorerState.cohorts.aiCensus && patCounts.none > 0)
        ? el('p', { className: 'scope-pills-note', text: 'Per-row pattern pills cover all ' + scopeSubset.length + ' active rows: ' + (scopeSubset.length - patCounts.none) + ' tagged (Core 54 + 457 net-new AI) + ' + patCounts.none + ' curated non-Core rows preserving original pass dispositions. Tab 1\'s N = 599 Heatmap also folds in the 132 in-scope AI overlay counts.' })
        : null;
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
        placeholder: 'Search questions, products, IDs',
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

      // Compact 2-Row Toolbar + Live Visual Triage Bar (replaces 4-row filter tower!)
      var pal3 = themePalette();
      var cntEdit = 0, cntClear = 0, cntInfo = 0, cntOos = 0;
      scopeSubset.forEach(function (c) {
        if (c.outcome === 'candidate_edit' || c.outcome === 'draft_note_fix') cntEdit += 1;
        else if (c.outcome === 'keep_guide' || c.outcome === 'direct_scoped' || c.outcome === 'no_change') cntClear += 1;
        else if (c.outcome === 'out_of_scope') cntOos += 1;
        else cntInfo += 1;
      });
      var totS = Math.max(1, scopeSubset.length);
      var wE = Math.round((cntEdit / totS) * 840);
      var wC = Math.round((cntClear / totS) * 840);
      var wI = Math.round((cntInfo / totS) * 840);
      var wO = Math.max(0, 840 - wE - wC - wI);
      var triSvg = svgEl('svg', { viewBox: '0 0 840 14', class: 'visual-svg-full', role: 'img', 'aria-label': 'Outcome distribution for current scope' });
      var cx = 0;
      if (wE > 0) { triSvg.appendChild(svgEl('rect', { x: cx, y: 2, width: Math.max(4, wE - 2), height: 10, rx: 3, fill: pal3.accent })); cx += wE; }
      if (wC > 0) { triSvg.appendChild(svgEl('rect', { x: cx, y: 2, width: Math.max(4, wC - 2), height: 10, rx: 3, fill: pal3.ok })); cx += wC; }
      if (wI > 0) { triSvg.appendChild(svgEl('rect', { x: cx, y: 2, width: Math.max(4, wI - 2), height: 10, rx: 3, fill: pal3.warn })); cx += wI; }
      if (wO > 0) { triSvg.appendChild(svgEl('rect', { x: cx, y: 2, width: Math.max(4, wO), height: 10, rx: 3, fill: pal3.muted })); }

      // Interactive Product x Disposition mini bar chart SVG (click a product bar to filter!)
      var prodMap = Object.create(null);
      scopeSubset.forEach(function (c) {
        var fam = useUnifiedFam ? unifiedProductFamily(c) : (c.productFamily || c.product);
        if (!prodMap[fam]) prodMap[fam] = { name: fam, edit: 0, clear: 0, info: 0, total: 0 };
        prodMap[fam].total += 1;
        if (c.outcome === 'candidate_edit' || c.outcome === 'draft_note_fix') prodMap[fam].edit += 1;
        else if (c.outcome === 'keep_guide' || c.outcome === 'direct_scoped' || c.outcome === 'no_change') prodMap[fam].clear += 1;
        else prodMap[fam].info += 1;
      });
      var topProds = Object.keys(prodMap).map(function (k) { return prodMap[k]; })
        .sort(function (a, b) { return b.total - a.total; }).slice(0, 6);
      var maxProd = Math.max.apply(null, topProds.map(function (p) { return p.total; }).concat([1]));
      var pSvgH = 8 + topProds.length * 22 + 4;
      var prodSvg = svgEl('svg', { viewBox: '0 0 840 ' + pSvgH, class: 'visual-svg-full', role: 'img', 'aria-label': 'Top Zebra products in active scope; click any bar to filter cases' });
      topProds.forEach(function (pr, idx) {
        var py = 6 + idx * 22;
        var g = svgEl('g', { class: 'svg-click-node', tabindex: '0', role: 'button', 'aria-label': 'Filter by ' + pr.name + ' (' + pr.total + ' cases)' });
        var isSel = explorerState.product === pr.name;
        var lbl = svgEl('text', { x: 2, y: py + 12, fill: isSel ? pal3.accent : pal3.ink, 'font-family': 'Atkinson Hyperlegible Next, sans-serif', 'font-size': 11, 'font-weight': isSel ? 700 : 600 });
        lbl.textContent = pr.name;
        g.appendChild(lbl);
        g.appendChild(svgEl('rect', { x: 185, y: py + 3, width: 575, height: 11, rx: 3, fill: pal3.track }));
        var bx = 185;
        var swE = Math.round((pr.edit / maxProd) * 575);
        var swC = Math.round((pr.clear / maxProd) * 575);
        var swI = Math.round((pr.info / maxProd) * 575);
        if (swE > 0) { g.appendChild(svgEl('rect', { x: bx, y: py + 3, width: Math.max(3, swE - 1), height: 11, rx: 2, fill: pal3.accent })); bx += swE; }
        if (swC > 0) { g.appendChild(svgEl('rect', { x: bx, y: py + 3, width: Math.max(3, swC - 1), height: 11, rx: 2, fill: pal3.ok })); bx += swC; }
        if (swI > 0) { g.appendChild(svgEl('rect', { x: bx, y: py + 3, width: Math.max(3, swI), height: 11, rx: 2, fill: pal3.warn })); }
        var cntT = svgEl('text', { x: 836, y: py + 12, 'text-anchor': 'end', fill: pal3.muted, 'font-family': 'Atkinson Hyperlegible Mono, monospace', 'font-size': 10.2, 'font-weight': 600 });
        cntT.textContent = pr.total + (isSel ? ' (active)' : '');
        g.appendChild(cntT);
        var pickProd = function () {
          explorerState.product = (explorerState.product === pr.name) ? 'all' : pr.name;
          explorerState.cardsLimit = 18;
          renderExplorer();
        };
        g.addEventListener('click', pickProd);
        g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickProd(); } });
        prodSvg.appendChild(g);
      });

      var triageStrip = el('div', { className: 'triage-visual-card' },
        el('div', { className: 'triage-visual-head' },
          el('strong', { text: 'Active Scope Breakdown (' + scopeSubset.length + ' threads · Click a product bar to filter)' }),
          el('span', { className: 'visual-arch-sub', text: 'Suggested fix: ' + cntEdit + ' · Already clear: ' + cntClear + ' · Needs device/OS info: ' + cntInfo + (cntOos > 0 ? ' · Out of scope: ' + cntOos : '') })
        ),
        triSvg,
        prodSvg
      );

      var topControlRow = el('div', { className: 'compact-toolbar-top' }, btnCore, btnAll, btnCensus, search, prodSel, viewToggle, exportBtn);
      var metaLine = el('div', { className: 'result-meta' });
      var resultsHost = el('div', { id: 'cases-results-host' });

      root.appendChild(el('div', { className: 'compact-toolbar' }, topControlRow, patternRow, patternScopeNote, datasetDisclosure));
      root.appendChild(triageStrip);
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
        root.appendChild(el('p', { className: 'muted-note', text: 'Loading 14 additional clean AI draft replies…' }));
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
        { k: 'version', label: 'Confirms version' }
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
          var ghay = (g.devTerm + ' ' + g.officialTerm + ' ' + g.product + ' ' + g.edition + ' ' + g.issueType).toLowerCase();
          return gq.split(/\s+/).filter(Boolean).every(function (t) { return ghay.indexOf(t) !== -1; });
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
      var resetBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Reset filters' });
      resetBtn.addEventListener('click', function () {
        explorerState.query = '';
        explorerState.pattern = 'all';
        explorerState.product = 'all';
        renderExplorer();
      });
      host.appendChild(el('div', { className: 'empty-filter-state' },
        el('p', { className: 'muted-note', text: 'No cases match the current cohort, pattern, and search filters.' }),
        resetBtn
      ));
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
      var moreC = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Show ' + Math.min(18, rows.length - visibleRows.length) + ' more cards' });
      moreC.addEventListener('click', function () { explorerState.cardsLimit = cLimit + 18; renderCasesResults(corpus, host, metaLine); });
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

    var pal4 = themePalette();
    var pSvg = svgEl('svg', { viewBox: '0 0 800 18', class: 'visual-svg-full', role: 'img', 'aria-label': '20-case pilot breakdown: 10 suggested fixes, 5 clear unchanged, 3 need device info, 2 timed out' });
    pSvg.appendChild(svgEl('rect', { x: 0, y: 3, width: 396, height: 12, rx: 3, fill: pal4.accent }));
    pSvg.appendChild(svgEl('rect', { x: 400, y: 3, width: 196, height: 12, rx: 3, fill: pal4.ok }));
    pSvg.appendChild(svgEl('rect', { x: 600, y: 3, width: 116, height: 12, rx: 3, fill: pal4.warn }));
    pSvg.appendChild(svgEl('rect', { x: 720, y: 3, width: 80, height: 12, rx: 3, fill: pal4.danger }));

    box.replaceChildren(
      el('div', { className: 'diff-meta-row' },
        el('span', { className: 'pill is-ok', text: 'End-to-end 20-question pilot · recorded on ' + (sw.sourceRunExtensionVersion || 'v1.0.0') }),
        el('span', { className: 'pill is-neutral', text: 'Counted separately from the 682-thread study' })
      ),
      el('h3', { className: 'diff-card-title', text: 'How the browser assistant performed on 20 real Zebra cases' }),
      el('p', { className: 'muted-note', text: 'Using the same multi-agent team workflow built into the extension (v1.0.0 local-model run; v1.0.2 ships latest fixes), the assistant audited 20 public Zebra questions against exact-version TechDocs—separating recurring patterns from already-clear pages without server infrastructure.' }),
      pSvg,
      el('div', { className: 'swarm-stats' },
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: '10' }), el('p', { className: 'lbl', text: 'Suggested doc fixes (' + (sw.verifiedDrafts != null ? sw.verifiedDrafts : 9) + ' drafted)' })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.noChangeControls || 5) }), el('p', { className: 'lbl', text: 'Clear guides left unchanged' })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.needsDeviceInfo || 3) }), el('p', { className: 'lbl', text: 'Held for missing device info' })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.timedOutRetry || 2) }), el('p', { className: 'lbl', text: 'Timed out (flagged for retry) · total = 20' }))
      ),
      el('p', { className: 'muted-note', text: 'Cross-case grouping surfaced ' + sw.independentCrossCasePatterns + ' recurring cross-case patterns' + (linCount > 0 ? ' + ' + linCount + ' shared template lineages' : '') + ' across the 20 audited cases.' }),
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
    var totalMcSw = (censusSummary && censusSummary.productPatternMatrix && censusSummary.productPatternMatrix.totalInScope) || 599;
    var confPages = (liveBrowse && liveBrowse.liveMergeConflicts && liveBrowse.liveMergeConflicts.totalConflictPages) || 157;
    var aiKeepCount = (censusSummary && censusSummary.outcomeBreakdown && censusSummary.outcomeBreakdown.netNewAiCensus && censusSummary.outcomeBreakdown.netNewAiCensus.keep_guide && censusSummary.outcomeBreakdown.netNewAiCensus.keep_guide.count) || 14;
    var totalReplies = (t.replyCandidates || 39) + aiKeepCount;
    setTxt('metric-patterns', 6);
    setTxt('metric-findings', confPages);
    setTxt('metric-unique-urls', totalMcSw);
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

    renderVisualArchitecture(corpus);
    renderSystemicPatterns(corpus);
    renderPatternChart(corpus);
    renderWriterChecks(corpus);
    renderForumFootprint(corpus);
    if (censusSummary) renderCensusIntelligence(censusSummary);
    if (liveBrowse) {
      renderLiveBrowseHighlights(liveBrowse);
      renderTab1PortalHealthMatrix(liveBrowse);
    }
    renderPriorityQuadrant(corpus, liveBrowse);
    renderLiveTriageVisual(corpus);
    renderExtWorkflowVisual();
    renderExtLinterScorecard();
    populatePdfSummary(corpus);
    var patternsEl = document.getElementById('patterns');
    if (patternsEl) patternsEl.open = false;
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
