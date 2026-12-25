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
    forest: 'Forest Ink',
    dark: 'Midnight Ink'
  };
  var OUTCOME_LABEL = {
    candidate_edit: 'Candidate edit',
    keep_guide: 'Keep guide',
    needs_evidence: 'Needs evidence',
    draft_note_fix: 'Draft note fix',
    direct_scoped: 'Direct scoped',
    conditional: 'Conditional',
    hold: 'Hold',
    excluded: 'Excluded',
    unresolved: 'Unresolved',
    clarify: 'Clarify',
    no_change: 'No change',
    eligibility_unknown: 'Eligibility unknown',
    historical: 'Historical SO'
  };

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

  function linkHealthPill(lh, redacted) {
    if (redacted) return { label: 'Redacted · no URL', cls: 'is-neutral' };
    if (!lh || typeof lh !== 'object') return { label: 'Archive snapshot', cls: 'is-neutral' };
    if (lh.docsHttp === 404) return { label: 'Docs 404 ⚠', cls: 'is-danger' };
    if (lh.anchorStatus === 'not_found') return { label: 'Broken #anchor', cls: 'is-warn' };
    if (lh.docsHttp === 200 && lh.forumHttp === 403) return { label: 'Docs 200 · 403 Archive', cls: 'is-ok' };
    if (lh.docsHttp === 200) return { label: 'Docs 200 ✓', cls: 'is-ok' };
    if (lh.forumHttp === 403) return { label: 'Forum 403 Archive', cls: 'is-warn' };
    return { label: 'Unchecked Dec 11', cls: 'is-neutral' };
  }

  function parseMarkedDiff(markedStr, target) {
    target.replaceChildren();
    var text = String(markedStr || '');
    var re = /\[-([\s\S]*?)-\]|\{\+([\s\S]*?)\+\}/g;
    var last = 0;
    var m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) target.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1] !== undefined) target.appendChild(el('del', { text: m[1] }));
      else target.appendChild(el('ins', { text: m[2] }));
      last = re.lastIndex;
    }
    if (last < text.length) target.appendChild(document.createTextNode(text.slice(last)));
  }

  var toastTimer = null;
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
    if (currentCorpus) renderPatternChart(currentCorpus);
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
        setTimeout(function () {
          syncTabsAria();
          window.scrollTo({ top: 0, behavior: 'auto' });
        }, 0);
      });
    });
    setTimeout(syncTabsAria, 0);
  }

  // Modals (PDF Preview + Screenshot Lightbox)
  function initModals() {
    var pdfDialog = document.getElementById('pdf-modal');
    var pdfFrame = document.getElementById('pdf-modal-frame');
    var pdfClose = document.getElementById('pdf-modal-close');
    var lastTrigger = null;

    document.querySelectorAll('[data-open-pdf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        lastTrigger = btn;
        if (pdfFrame && !pdfFrame.getAttribute('src')) {
          pdfFrame.setAttribute('src', '/document-reader/Zebra_Executive_Brief_2p.pdf');
        }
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
    var panes = [];
    var fSrc = sc.forum || sc.forumReading;
    var dSrc = sc.docs || sc.docsReading;
    if (isSafeUrl(fSrc)) panes.push({ src: fSrc, cap: 'Archived forum excerpt (Oct 26 snapshot) · live forum ' + (caseObj.linkHealth && caseObj.linkHealth.forumHttp ? 'HTTP ' + caseObj.linkHealth.forumHttp : 'unchecked') });
    if (isSafeUrl(dSrc)) panes.push({ src: dSrc, cap: 'Highlighted TechDocs excerpt · Dec 11 docs ' + (caseObj.linkHealth && caseObj.linkHealth.docsHttp ? 'HTTP ' + caseObj.linkHealth.docsHttp : 'unchecked') });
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
          el('span', { className: 'mono', text: p.total + ' core cases' })
        ),
        el('h3', { text: p.name }),
        el('p', { className: 'check-rule', text: p.writerCheck }),
        laNode,
        el('ul', { className: 'checklist-items' },
          (p.cmsChecklist || []).map(function (item) { return el('li', { text: item }); })
        ),
        el('div', { className: 'check-card-foot' }, copyBtn, filterBtn)
      );
      grid.appendChild(card);
    });
  }

  // Tab 2: Live Diffs (9 findings + ButtonBar 50-page multiplier + EB 10-edition matrix + Link-Health Ledger)
  function renderLiveDiffs(corpus) {
    var list = document.getElementById('live-diffs-list');
    if (list) {
      list.replaceChildren();
      (corpus.liveFindings || []).forEach(function (lf) {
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

        var metaRow = el('div', { className: 'diff-meta-row' },
          el('span', { className: 'pill is-accent', text: lf.badge }),
          el('span', { className: 'pill is-neutral', text: lf.affectedCount + (lf.affectedCount === 1 ? ' page' : ' pages') }),
          lf.liveFindingStatus === 'STILL_BROKEN_LIVE' ? el('span', { className: 'pill is-danger', text: 'Still live · Dec 25' }) : null,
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
          ? el('span', { className: 'pill is-neutral', text: 'Archive stub (conflict)' })
          : el('span', { className: 'pill is-danger', text: 'Live 200 (conflict)' });
        ebBody.appendChild(el('tr', null,
          el('td', { className: 'mono', text: 'EB ' + r.edition }),
          el('td', { text: r.scope }),
          el('td', { text: r.descriptionValue1 }),
          el('td', { text: r.allowedListValue1 }),
          el('td', null, el('div', { className: 'diff-meta-row' }, el('span', { className: 'pill is-warn', text: r.status }), liveBadge)),
          el('td', null, isSafeUrl(r.docsUrl) ? el('a', { href: r.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }) : '—')
        ));
      });
    }

    // Link-Health Ledger (Dec 11)
    renderLinkHealthLedger(corpus, 'issues');
  }

  function renderLinkHealthLedger(corpus, filterMode) {
    var filters = document.getElementById('lh-filters');
    var tbody = document.getElementById('lh-tbody');
    if (!filters || !tbody) return;

    var core = (corpus.cases || []).filter(function (c) { return c.cohort === 'core54'; });
    var count404 = core.filter(function (c) { return c.linkHealth && c.linkHealth.docsHttp === 404; }).length;
    var countAnchor = core.filter(function (c) { return c.linkHealth && c.linkHealth.anchorStatus === 'not_found'; }).length;
    var countUnchecked = core.filter(function (c) { return !c.linkHealth || c.linkHealth.docsHttp === null; }).length;
    var count403 = core.filter(function (c) { return c.linkHealth && c.linkHealth.forumHttp === 403; }).length;

    filters.replaceChildren();
    var specs = [
      { k: 'issues', label: 'Actionable issues (' + (count404 + countAnchor + countUnchecked) + ')' },
      { k: '404', label: 'Docs HTTP 404 (' + count404 + ')' },
      { k: 'anchor', label: 'Broken #anchor (' + countAnchor + ')' },
      { k: 'unchecked', label: 'Unchecked Dec 11 (' + countUnchecked + ')' },
      { k: '403', label: 'Forum 403 bot-blocked (' + count403 + ')' }
    ];
    specs.forEach(function (sp) {
      var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(sp.k === filterMode), text: sp.label });
      b.addEventListener('click', function () { renderLinkHealthLedger(corpus, sp.k); });
      filters.appendChild(b);
    });

    var rows = core.filter(function (c) {
      var lh = c.linkHealth || {};
      if (filterMode === '404') return lh.docsHttp === 404;
      if (filterMode === 'anchor') return lh.anchorStatus === 'not_found';
      if (filterMode === 'unchecked') return lh.docsHttp === null;
      if (filterMode === '403') return lh.forumHttp === 403;
      return lh.docsHttp === 404 || lh.anchorStatus === 'not_found' || lh.docsHttp === null;
    });

    tbody.replaceChildren();
    rows.forEach(function (c) {
      var lh = c.linkHealth || {};
      var docsStatus = lh.docsHttp === 404 ? el('span', { className: 'pill is-danger', text: '404' }) :
                       lh.docsHttp === 200 ? el('span', { className: 'pill is-ok', text: '200' }) :
                       el('span', { className: 'pill is-neutral', text: 'Unchecked' });
      var dec25State = c.liveState20261225 === 'LIVE_200' ? el('span', { className: 'pill is-ok', text: 'Live 200' }) :
                       c.liveState20261225 === 'ARCHIVE_STUB' ? el('span', { className: 'pill is-warn', text: c.liveHttp20261225 === 404 ? '404 Stub' : 'Archive stub' }) :
                       el('span', { className: 'pill is-neutral', text: 'Not re-probed' });
      var anchStatus = lh.anchorStatus === 'not_found' ? el('span', { className: 'pill is-warn', text: 'Missing' }) :
                       lh.anchorStatus === 'found' ? el('span', { className: 'pill is-ok', text: 'Found' }) :
                       el('span', { className: 'pill is-neutral', text: lh.anchorStatus || '—' });
      var forumStatus = lh.forumHttp === 403 ? el('span', { className: 'pill is-warn', text: '403 · Archive' }) :
                        el('span', { className: 'pill is-neutral', text: 'Unchecked' });
      tbody.appendChild(el('tr', null,
        el('td', { className: 'td-title', text: c.title }),
        el('td', { className: 'td-id', text: c.id }),
        el('td', null, docsStatus),
        el('td', null, dec25State),
        el('td', null, anchStatus),
        el('td', null, forumStatus),
        el('td', null, isSafeUrl(c.docsUrl) ? el('a', { href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Docs ↗' }) : '—')
      ));
    });
  }

  // Tab 3: Replies & Cases Explorer
  var explorerState = {
    subtab: 'cases',
    cohorts: { core54: true, pilot50: false, title107: false, targeted7: false, harness9: false, historicalSO: false },
    pattern: 'all',
    product: 'all',
    query: '',
    layout: 'cards',
    sortKey: 'title',
    sortDir: 1,
    replyFilter: 'all',
    glossaryQuery: ''
  };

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
    return (corpus.cases || []).filter(function (c) {
      if (!explorerState.cohorts[c.cohort]) return false;
      if (explorerState.pattern !== 'all' && c.patternKey !== explorerState.pattern) return false;
      if (explorerState.product !== 'all' && c.product !== explorerState.product) return false;
      if (q) {
        var hay = (c.id + ' ' + c.title + ' ' + c.product + ' ' + (c.edition || '') + ' ' + (c.plainCause || '') + ' ' + (c.suggestedAction || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function exportFilteredCsv(rows) {
    var headers = [
      'Case ID', 'Cohort', 'Question Title', 'Product & Version', 'Pattern',
      'Outcome', 'Plain-English Cause', 'Suggested Doc Edit', 'Docs HTTP',
      'Anchor Status', 'Forum HTTP', 'Device Validation', 'Forum Post Link', 'TechDocs Citation'
    ];
    var lines = [headers.map(csvSafe).join(',')];
    rows.forEach(function (c) {
      var lh = c.linkHealth || {};
      var row = [
        c.id,
        c.cohort,
        c.title,
        c.product + (c.edition ? ' (' + c.edition + ')' : ''),
        c.patternKey || '',
        OUTCOME_LABEL[c.outcome] || c.outcome || '',
        c.plainCause || '',
        c.suggestedAction || '',
        lh.docsHttp === null || lh.docsHttp === undefined ? '' : lh.docsHttp,
        lh.anchorStatus || '',
        lh.forumHttp === null || lh.forumHttp === undefined ? '' : lh.forumHttp,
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

  function buildCaseCard(c) {
    var lh = linkHealthPill(c.linkHealth, c.redactedNoUrl);
    var meta = el('div', { className: 'diff-meta-row' },
      el('span', { className: 'pill is-neutral', text: c.cohort === 'historicalSO' ? 'Historical SO' : c.cohort }),
      el('span', { className: 'pill ' + (c.outcome === 'candidate_edit' ? 'is-ok' : c.outcome === 'keep_guide' || c.outcome === 'direct_scoped' ? 'is-accent' : 'is-neutral'), text: OUTCOME_LABEL[c.outcome] || c.outcome }),
      el('span', { className: 'pill ' + lh.cls, text: lh.label })
    );

    var shots = null;
    if (c.screenshots && (isSafeUrl(c.screenshots.forumReading) || isSafeUrl(c.screenshots.docsReading))) {
      shots = el('div', { className: 'case-card-shots' });
      if (isSafeUrl(c.screenshots.forumReading || c.screenshots.forum)) {
        var fb = el('button', { type: 'button', className: 'shot-thumb-btn' },
          el('img', { src: c.screenshots.forumReading || c.screenshots.forum, alt: 'Forum screenshot: ' + c.title, loading: 'lazy' }),
          el('span', { text: 'Forum ↗' })
        );
        fb.addEventListener('click', function () { openLightbox(c); });
        shots.appendChild(fb);
      }
      if (isSafeUrl(c.screenshots.docsReading || c.screenshots.docs)) {
        var db = el('button', { type: 'button', className: 'shot-thumb-btn' },
          el('img', { src: c.screenshots.docsReading || c.screenshots.docs, alt: 'TechDocs screenshot: ' + c.title, loading: 'lazy' }),
          el('span', { text: 'TechDocs ↗' })
        );
        db.addEventListener('click', function () { openLightbox(c); });
        shots.appendChild(db);
      }
    }

    var acts = el('div', { className: 'case-card-actions' });
    if (c.replyDraft) {
      var rBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Copy Reply' });
      rBtn.addEventListener('click', function () { copyText(c.replyDraft, 'Draft reply copied'); });
      acts.appendChild(rBtn);
    }
    if (isSafeUrl(c.revisionUrl)) acts.appendChild(el('a', { className: 'btn-quiet btn-sm', href: c.revisionUrl, text: 'Diff →' }));
    if (isSafeUrl(c.docsUrl)) acts.appendChild(el('a', { className: 'btn-quiet btn-sm', href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Docs ↗' }));

    return el('article', { className: 'case-card' },
      meta,
      el('h4', { text: c.title }),
      el('p', { className: 'case-cause', text: c.plainCause || c.questionSummary || '' }),
      shots,
      el('div', { className: 'case-card-foot' },
        el('span', { className: 'case-id-mono', text: c.id + ' · ' + c.product + (c.edition ? ' · ' + c.edition : '') }),
        acts
      )
    );
  }

  function renderExplorer() {
    var corpus = currentCorpus;
    if (!corpus) return;
    var root = document.getElementById('explorer-root');
    if (!root) return;

    // Sub-tab buttons sync
    document.querySelectorAll('[data-subtab]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-subtab') === explorerState.subtab));
    });

    root.replaceChildren();

    if (explorerState.subtab === 'cases') {
      // Cohort pills
      var cohortRow = el('div', { className: 'filter-row' }, el('span', { className: 'sky-kicker', text: 'Cohorts' }));
      (corpus.cohorts || []).forEach(function (ch) {
        var b = el('button', {
          type: 'button',
          className: 'chip-btn is-cohort',
          'aria-pressed': String(!!explorerState.cohorts[ch.key]),
          text: ch.label
        });
        b.addEventListener('click', function () {
          explorerState.cohorts[ch.key] = !explorerState.cohorts[ch.key];
          renderExplorer();
        });
        cohortRow.appendChild(b);
      });

      // Pattern pills
      var patternRow = el('div', { className: 'filter-row' }, el('span', { className: 'sky-kicker', text: 'Pattern' }));
      [{ k: 'all', label: 'All' }].concat(corpus.patterns.map(function (p) { return { k: p.key, label: p.shortName + ' (' + p.total + ')' }; })).forEach(function (ps) {
        var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(explorerState.pattern === ps.k), text: ps.label });
        b.addEventListener('click', function () { explorerState.pattern = ps.k; renderExplorer(); });
        patternRow.appendChild(b);
      });

      // Search input created in JS (keeps static index.html 0 <input>/<form>!)
      var search = el('input', {
        type: 'search',
        className: 'filter-search',
        placeholder: 'Search titles, products, causes, or case IDs…',
        'aria-label': 'Search cases'
      });
      search.value = explorerState.query;
      search.addEventListener('input', function () { explorerState.query = search.value; renderCasesResults(corpus, resultsHost, metaLine); });

      var products = [];
      var pSeen = Object.create(null);
      (corpus.cases || []).forEach(function (c) {
        if (!pSeen[c.product]) { pSeen[c.product] = true; products.push(c.product); }
      });
      products.sort();
      var prodSel = el('select', { className: 'filter-select', 'aria-label': 'Filter by product' },
        el('option', { value: 'all', text: 'All products' }),
        products.map(function (p) { return el('option', { value: p, text: p }); })
      );
      prodSel.value = explorerState.product;
      prodSel.addEventListener('change', function () { explorerState.product = prodSel.value; renderCasesResults(corpus, resultsHost, metaLine); });

      var viewToggle = el('div', { className: 'seg-group', role: 'group', 'aria-label': 'Case layout view' });
      ['cards', 'table'].forEach(function (v) {
        var vb = el('button', { type: 'button', className: 'seg-btn', 'aria-pressed': String(explorerState.layout === v), text: v === 'cards' ? 'Cards' : 'Table' });
        vb.addEventListener('click', function () { explorerState.layout = v; renderExplorer(); });
        viewToggle.appendChild(vb);
      });

      var exportBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Export CSV' });
      exportBtn.addEventListener('click', function () { exportFilteredCsv(getFilteredCases(corpus)); });

      var searchRow = el('div', { className: 'filter-row' }, search, prodSel, viewToggle, exportBtn);
      var metaLine = el('div', { className: 'result-meta' });
      var resultsHost = el('div', { id: 'cases-results-host' });

      root.appendChild(el('div', { className: 'filter-bar' }, cohortRow, patternRow, searchRow));
      root.appendChild(metaLine);
      root.appendChild(resultsHost);
      renderCasesResults(corpus, resultsHost, metaLine);
    } else if (explorerState.subtab === 'replies') {
      var replies = (corpus.cases || []).filter(function (c) { return !!c.replyDraft; });
      var fRow = el('div', { className: 'filter-row' }, el('span', { className: 'sky-kicker', text: 'Filter replies' }));
      [
        { k: 'all', label: 'All (' + replies.length + ')' },
        { k: 'core54', label: 'Core 54 keep-guide (14)' },
        { k: 'pilot50', label: 'Pilot scoped (5)' },
        { k: 'title107', label: 'Title-audit scoped (20)' },
        { k: 'version', label: 'Includes version prompt' }
      ].forEach(function (sp) {
        var b = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(explorerState.replyFilter === sp.k), text: sp.label });
        b.addEventListener('click', function () { explorerState.replyFilter = sp.k; renderExplorer(); });
        fRow.appendChild(b);
      });
      root.appendChild(el('div', { className: 'filter-bar' }, fRow));

      var shown = replies.filter(function (c) {
        if (explorerState.replyFilter === 'all') return true;
        if (explorerState.replyFilter === 'version') return c.replyMeta && c.replyMeta.needsVersionPrompt;
        return c.cohort === explorerState.replyFilter;
      });
      root.appendChild(el('p', { className: 'result-meta', text: shown.length + ' human-review draft replies shown · Always verify edition & link before posting' }));
      shown.forEach(function (c) {
        var rm = c.replyMeta || {};
        var cpBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy Reply' });
        cpBtn.addEventListener('click', function () { copyText(c.replyDraft, 'Reply copied for ' + c.product); });
        root.appendChild(el('article', { className: 'reply-card' },
          el('div', { className: 'diff-card-head' },
            el('div', null,
              el('div', { className: 'diff-meta-row' },
                el('span', { className: 'pill is-neutral', text: c.cohort }),
                el('span', { className: 'pill is-accent', text: c.product + (c.edition ? ' · ' + c.edition : '') }),
                rm.targetAnchor ? el('span', { className: 'pill is-ok', text: rm.targetAnchor }) : null,
                rm.needsVersionPrompt ? el('span', { className: 'pill is-warn', text: 'Version ask included' }) : null,
                rm.hasArchiveCaveat ? el('span', { className: 'pill is-warn', text: 'Archive caveat' }) : null
              ),
              el('h3', { className: 'diff-card-title', text: c.title })
            ),
            cpBtn
          ),
          el('div', { className: 'reply-text', text: c.replyDraft }),
          el('div', { className: 'diff-card-foot' },
            el('span', { className: 'case-id-mono', text: c.id }),
            el('div', { className: 'diff-links' },
              isSafeUrl(c.docsUrl) ? el('a', { href: c.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'TechDocs source ↗' }) : null,
              isSafeUrl(c.forumUrl) ? el('a', { href: c.forumUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Forum post ↗' }) : null
            )
          )
        ));
      });
    } else {
      // Glossary sub-view
      var gSearch = el('input', {
        type: 'search',
        className: 'filter-search',
        placeholder: 'Search developer terms, official terms, or products…',
        'aria-label': 'Search glossary'
      });
      gSearch.value = explorerState.glossaryQuery;
      var gTableBody = el('tbody');
      function fillGlossary() {
        var gq = explorerState.glossaryQuery.trim().toLowerCase();
        var items = (corpus.vocabGlossary || []).filter(function (g) {
          if (!gq) return true;
          return (g.devTerm + ' ' + g.officialTerm + ' ' + g.product + ' ' + g.edition + ' ' + g.issueType).toLowerCase().indexOf(gq) !== -1;
        });
        gTableBody.replaceChildren();
        items.forEach(function (g) {
          var chips = el('td');
          (g.caseIds || []).forEach(function (cid) {
            var cb = el('button', { type: 'button', className: 'glossary-chip-btn', text: cid });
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
            el('td', { className: 'td-title', text: g.devTerm }),
            el('td', null, el('strong', { text: g.officialTerm })),
            el('td', { text: g.product }),
            el('td', { className: 'mono', text: g.edition }),
            el('td', { text: g.issueType }),
            chips
          ));
        });
      }
      gSearch.addEventListener('input', function () { explorerState.glossaryQuery = gSearch.value; fillGlossary(); });
      fillGlossary();
      root.appendChild(el('div', { className: 'filter-bar' }, el('div', { className: 'filter-row' }, gSearch)));
      root.appendChild(el('div', { className: 'table-wrap' },
        el('table', { className: 'editorial-table' },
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
    }
  }

  function renderCasesResults(corpus, host, metaLine) {
    var rows = getFilteredCases(corpus);
    var urlCount = rows.filter(function (c) { return !c.redactedNoUrl && c.cohort !== 'historicalSO'; }).length;
    var redCount = rows.filter(function (c) { return c.redactedNoUrl; }).length;
    var soCount = rows.filter(function (c) { return c.cohort === 'historicalSO'; }).length;
    metaLine.textContent = rows.length + ' shown (' + urlCount + ' unique Zebra URLs' + (redCount ? ' + ' + redCount + ' redacted no-URL' : '') + (soCount ? ' + ' + soCount + ' separate SO' : '') + ')';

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
      var tbody = el('tbody');
      sorted.forEach(function (c) {
        var lh = linkHealthPill(c.linkHealth, c.redactedNoUrl);
        tbody.appendChild(el('tr', null,
          el('td', { className: 'td-title' },
            c.title,
            c.plainCause ? el('div', { className: 'muted-note', text: c.plainCause }) : null
          ),
          el('td', null, c.product, c.edition ? el('div', { className: 'case-id-mono', text: c.edition }) : null),
          el('td', { text: c.patternKey || '—' }),
          el('td', null, el('span', { className: 'pill is-neutral', text: OUTCOME_LABEL[c.outcome] || c.outcome })),
          el('td', { className: 'mono', text: c.cohort }),
          el('td', null, el('span', { className: 'pill ' + lh.cls, text: lh.label })),
          el('td', { className: 'td-id', text: c.id })
        ));
      });
      host.appendChild(el('div', { className: 'table-wrap' }, el('table', { className: 'editorial-table' }, el('thead', null, theadTr), tbody)));
      return;
    }

    // Default Cards layout grouped cleanly by Pattern
    var pOrder = ['verification', 'scope', 'findability', 'clarity'];
    var pMap = Object.create(null);
    corpus.patterns.forEach(function (p) { pMap[p.key] = p; });
    pOrder.forEach(function (pk) {
      var group = rows.filter(function (c) { return c.patternKey === pk; });
      if (!group.length) return;
      host.appendChild(el('section', { className: 'pattern-group' },
        el('div', { className: 'pattern-group-head' },
          el('h3', { text: pMap[pk].name }),
          el('span', { className: 'pill is-neutral', text: group.length + ' shown' })
        ),
        el('div', { className: 'cases-grid' }, group.map(buildCaseCard))
      ));
    });
    var uncat = rows.filter(function (c) { return !c.patternKey && c.cohort !== 'historicalSO'; });
    if (uncat.length) {
      host.appendChild(el('section', { className: 'pattern-group' },
        el('div', { className: 'pattern-group-head' },
          el('h3', { text: 'Additional cohorts (Pilot / Title Audit / Targeted / Harness)' }),
          el('span', { className: 'pill is-neutral', text: uncat.length + ' shown' })
        ),
        el('div', { className: 'cases-grid' }, uncat.map(buildCaseCard))
      ));
    }
    var hist = rows.filter(function (c) { return c.cohort === 'historicalSO'; });
    if (hist.length) {
      host.appendChild(el('section', { className: 'pattern-group' },
        el('div', { className: 'pattern-group-head' },
          el('h3', { text: 'Historical Stack Overflow references (separate from Zebra totals)' }),
          el('span', { className: 'pill is-neutral', text: hist.length + ' separate' })
        ),
        el('div', { className: 'cases-grid' }, hist.map(buildCaseCard))
      ));
    }
  }

  // Tab 4: liveSwarmHighlight summary
  function renderExtensionSwarm(corpus) {
    var box = document.getElementById('swarm-highlight-box');
    if (!box || !corpus.liveSwarmHighlight) return;
    var sw = corpus.liveSwarmHighlight;
    var runTag = sw.sourceRunId.indexOf('swarm-run-') === 0
      ? sw.sourceRunId.slice(10, 18)
      : sw.sourceRunId.slice(0, 8);
    var linCount = Number(sw.templateLineagePatterns || 0);
    var spanCount = Number(sw.executionSpans || sw.wireCalls || 0);
    var postNote = sw.boardPosts ? (' · ' + sw.boardPosts + ' posts') : '';
    var tokNote = sw.totalTokens ? (' · ' + (sw.totalTokens / 1e6).toFixed(2) + 'M tokens') : '';
    box.replaceChildren(
      el('div', { className: 'diff-meta-row' },
        el('span', { className: 'pill is-accent', text: 'Live ' + sw.extensionVersion + ' run · single-model local endpoint' }),
        el('span', { className: 'pill is-neutral', text: 'Run ' + runTag }),
        el('span', { className: 'pill is-warn', text: 'NOT summed into 225 URLs' })
      ),
      el('h3', { className: 'diff-card-title', text: 'Live autonomous Swarm benchmark summary' }),
      el('p', { className: 'muted-note', text: sw.note + ' Breakdown: ' + sw.breakdown + '. Skip status: ' + sw.skippedReason + '.' }),
      el('div', { className: 'swarm-stats' },
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.curatedCases) }), el('p', { className: 'lbl', text: 'Queued (' + sw.evaluatedCases + ' admitted · ' + sw.skippedCases + ' skipped)' })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.verifiedDrafts != null ? sw.verifiedDrafts : sw.evaluatedCases) }), el('p', { className: 'lbl', text: 'Verified drafts (' + (sw.noChangeControls || 0) + ' controls)' })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.independentCrossCasePatterns) }), el('p', { className: 'lbl', text: 'Cross-case patterns' + (linCount > 0 ? ' (+' + linCount + ' template)' : '') })),
        el('div', { className: 'scope-stat' }, el('p', { className: 'n', text: String(sw.httpErrors) }), el('p', { className: 'lbl', text: 'HTTP errors · ' + spanCount + ' spans' + postNote + tokNote }))
      ),
      el('p', { className: 'muted-note', text: 'Honest audit note: ' + sw.honestCorrection })
    );
  }

  function initSubtabs() {
    document.querySelectorAll('[data-subtab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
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
    setTxt('metric-patterns', corpus.patterns.length);
    setTxt('metric-findings', t.liveFindings || corpus.liveFindings.length);
    setTxt('metric-unique-urls', t.uniqueZebraUrls || 225);
    setTxt('subtab-replies-count', 'Ready Replies (' + (t.replyCandidates || 39) + ')');
    setTxt('subtab-glossary-count', 'Glossary (' + (t.vocabGlossary || 24) + ')');

    var skyRoot = document.getElementById('sky');
    if (skyRoot && window.ZebraKnowledgeUniverse) {
      universeApi = window.ZebraKnowledgeUniverse.mount({
        root: skyRoot,
        corpus: corpus,
        onJumpToDiff: jumpToDiff,
        onOpenLightbox: openLightbox,
        onCopyReply: function (c) { copyText(c.replyDraft || '', 'Draft reply copied'); },
        onFilterCasesByPattern: filterCasesByPattern,
        onToast: showToast
      });
    }

    renderPatternChart(corpus);
    renderWriterChecks(corpus);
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

    fetch('/document-reader/corpus-v2.json', { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(hydrate)
      .catch(function (err) {
        var sky = document.getElementById('sky');
        if (sky) sky.textContent = 'Unable to load corpus-v2.json (' + String(err.message || err) + ').';
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
