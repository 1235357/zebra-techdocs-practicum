/* Zebra TechDocs Knowledge Universe (Sunlit Paper / Qingzhi · Borderless Observatory)
 * Synced to the 7 systemic patterns, unified semantic palette, Dec 27 2026 live checks.
 * RFID threads clearly marked as Excluded control (33) so counts never contradict "RFID excluded".
 * Strict CSP-safe DOM APIs, zero inline styles.
 */
(function (root) {
  'use strict';

  var PRODUCT_GROUPS = [
    { key: 'DataWedge', label: 'DataWedge', match: ['DataWedge', 'Notify', 'Import Config', 'SET_CONFIG', 'Scanner Input Plug-in', 'Soft Scan Trigger'] },
    { key: 'EMDK', label: 'EMDK / Xamarin', match: ['EMDK', 'EMDK (Xamarin/MAUI)', 'EMDK / Xamarin', 'EMDK for Android', 'EMDK for MAUI / Xamarin'] },
    { key: 'StageNow', label: 'StageNow', match: ['StageNow'] },
    { key: 'Enterprise Browser', label: 'Enterprise Browser', match: ['Enterprise Browser'] },
    { key: 'EHS', label: 'Enterprise Home Screen', shortLabel: 'EHS', match: ['EHS', 'Enterprise Home Screen'] },
    { key: 'MX', label: 'MX', match: ['MX'] },
    { key: 'OEMinfo', label: 'OEMinfo / Config', match: ['OEMinfo', 'OEMConfig', 'OEMinfo / OEMConfig'] },
    { key: 'RFID', label: 'RFID (Excluded control · 33)', shortLabel: 'RFID (Excl.)', excluded: true, match: ['RFID'] }
  ];

  var OUTCOME_LABEL = {
    candidate_edit: 'Suggested doc fix',
    keep_guide: 'Docs already clear',
    needs_evidence: 'Needs device details',
    draft_note_fix: 'Note correction',
    direct_scoped: 'Reply ready',
    conditional: 'Depends on edition',
    hold: 'Needs details',
    excluded: 'Excluded control',
    unresolved: 'Needs details',
    clarify: 'Clarify scope',
    no_change: 'Docs already clear',
    eligibility_unknown: 'Scope unclear',
    historical: 'Historical reference'
  };

  var COHORT_HUMAN = {
    core54: 'Deep-reviewed 54',
    pilot50: 'Original-docs pilot',
    title107: 'Broad title audit',
    targeted7: 'Targeted EB / EHS',
    harness9: 'Assistant audit',
    historicalSO: 'Historical Stack Overflow'
  };

  // Canonical 7 systemic patterns (synced with Tab 1, Tab 2, and corpus-v2)
  var SYSTEMIC_NODES = [
    { key: 'collision', label: 'P1 · Branch Crash', fullTitle: 'P1. Release-Branch Collision & JS Crash', subtitle: '14 portals · 180+ pages · 103 mxJSON crashes', summary: 'Two-era merge commit 02dae315 breaks inline SmartDocs JavaScript (mxJSON SyntaxError) and mixes 2022–23 and 2026 release notes across 14 portals.', tone: 'danger', jump: 'fix' },
    { key: 'clarity', label: 'P2 · API Drift', fullTitle: 'P2. API-Index-to-Sample Drift', subtitle: '41 DW15 APIs · 0/39 ordered · 16/41 #example', summary: 'DW 15 /api/ recommends sendOrderedBroadcast(), yet 0/39 samples use it, 16/41 link broken #example anchors, and 5 return specs conflict with sample code.', tone: 'fix', jump: 'fix' },
    { key: 'verification', label: 'P3 · Open Loop', fullTitle: 'P3. Open-Loop Workflows (No Verify)', subtitle: '19 of 54 deep-reviewed threads', summary: 'Guides show firing intents or saving configs without reading back RESULT_INFO, GET_CONFIG, or async callbacks.', tone: 'ok', jump: 'cases' },
    { key: 'scope', label: 'P4 · /latest/ Drift', fullTitle: 'P4. Rolling /latest/ & Lifecycle Drift', subtitle: '14 of 54 + OEMConfig / MX / EB skew', summary: 'OEMConfig /latest/ serves 11.5/11.9 vs 15.4, EMDK-Xamarin root serves 9.0 vs 11.2, MX lists 16.0 vs 15.4 matrix, and EB latest links to DataWedge 5.6.', tone: 'warn', jump: 'fix' },
    { key: 'findability', label: 'P5 · Split Prereqs', fullTitle: 'P5. Multi-Tool Prerequisite Splits', subtitle: '11 of 54 deep-reviewed threads', summary: 'Enterprise tasks cross StageNow, OEMinfo, DataWedge, and app code without a pinned same-version setup link.', tone: 'violet', jump: 'cases' },
    { key: 'intake', label: 'P6 · Intake Gap', fullTitle: 'P6. Unstructured Intake & Queue Decay', subtitle: '338 of 599 (56.4%) omit OS/SDK', summary: 'Over half of open-forum Mobile Computing questions omit device, OS, or SDK details — ask version upfront before guessing.', tone: 'warn', jump: 'cases' },
    { key: 'seo', label: 'P7 · Search & 404', fullTitle: 'P7. Search, Crawl & Portal-Index Governance', subtitle: 'robots.txt staging leak · 20+ live 404s', summary: 'robots.txt points to zebra-stage.github.io, sitemap.xml covers 4/46 portals and indexes /test.html, and /lifeguard/ carries the wrong title.', tone: 'neutral', jump: 'fix' }
  ];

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

  function isSafeUrl(url) {
    if (typeof url !== 'string' || !url) return false;
    if (url.charAt(0) === '/' && url.charAt(1) !== '/') return true;
    return /^https:\/\/[A-Za-z0-9.-]+(?:\/|$)/.test(url);
  }

  function productGroupKey(product) {
    var p = String(product || '');
    for (var i = 0; i < PRODUCT_GROUPS.length; i++) {
      if (PRODUCT_GROUPS[i].match.indexOf(p) !== -1) return PRODUCT_GROUPS[i].key;
    }
    return 'DataWedge';
  }

  function deterministicHash(str) {
    var h = 2166136261;
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  function readPalette() {
    var paper = document.documentElement.getAttribute('data-paper') || 'light';
    var isDark = paper === 'dark';
    var cs = getComputedStyle(document.documentElement);
    var v = function (name, fallback) {
      var val = cs.getPropertyValue(name);
      return val ? val.trim() : fallback;
    };
    return {
      paper: paper,
      isDark: isDark,
      bgA: v('--canvas-bg-a', isDark ? '#181c23' : '#fffefa'),
      bgB: v('--canvas-bg-b', isDark ? '#13161b' : '#f4f3ef'),
      bgC: v('--canvas-bg-c', isDark ? '#121417' : '#fbfaf8'),
      ink: v('--ink', isDark ? '#f0eee8' : '#121417'),
      muted: v('--muted', isDark ? '#a6adba' : '#525866'),
      elevated: v('--elevated', isDark ? '#181b20' : '#fffefa'),
      line: v('--line', isDark ? '#303642' : '#d6d4cc'),
      orbit: v('--canvas-orbit', isDark ? 'rgba(240,238,232,0.14)' : 'rgba(18,20,23,0.12)'),
      accent: v('--accent', isDark ? '#7aa2ff' : '#1e4fd6'),
      danger: v('--danger', isDark ? '#ff7b72' : '#b42318'),
      fix: v('--fix', isDark ? '#7aa2ff' : '#1e4fd6'),
      ok: v('--ok', isDark ? '#5cd3a2' : '#156c4d'),
      warn: v('--warn', isDark ? '#f2b955' : '#9a5b07'),
      violet: v('--violet', isDark ? '#c0b4f5' : '#52428c'),
      neutral: v('--neutral-ink', isDark ? '#cbd5e1' : '#475467')
    };
  }

  function toneColor(pal, tone) {
    if (tone === 'danger') return pal.danger;
    if (tone === 'ok' || tone === 'verification') return pal.ok;
    if (tone === 'warn' || tone === 'scope') return pal.warn;
    if (tone === 'violet' || tone === 'findability') return pal.violet;
    if (tone === 'neutral') return pal.neutral;
    return pal.fix;
  }

  function linkHealthMeta(lh, redacted, caseObj) {
    if (redacted) return { label: 'Redacted thread', cls: 'is-neutral', ring: 'neutral' };
    if (caseObj && caseObj.liveCheckedAt) {
      if (caseObj.liveState20261225 === 'LIVE_200') {
        if (lh && lh.docsHttp === 404) return { label: 'Recovered Live 200', cls: 'is-ok', ring: 'ok' };
        return { label: caseObj.liveAnchorFound20261225 === false ? 'Live 200 · Anchor Missing' : 'Live 200', cls: caseObj.liveAnchorFound20261225 === false ? 'is-warn' : 'is-ok', ring: caseObj.liveAnchorFound20261225 === false ? 'warn' : 'ok' };
      }
      if (caseObj.liveState20261225 === 'ARCHIVE_STUB') {
        if (caseObj.liveHttp20261225 === 404 && !caseObj.liveArchiveRedirectTarget20261225) {
          return { label: 'HTTP 404 (no archive)', cls: 'is-danger', ring: 'danger' };
        }
        return { label: 'Archive redirect', cls: 'is-warn', ring: 'warn' };
      }
    }
    if (!lh || typeof lh !== 'object') return { label: 'Oct 26 archive', cls: 'is-neutral', ring: 'neutral' };
    if (lh.docsHttp === 404) return { label: 'HTTP 404', cls: 'is-danger', ring: 'danger' };
    if (lh.anchorStatus === 'not_found') return { label: 'Archive redirect', cls: 'is-warn', ring: 'warn' };
    if (lh.docsHttp === 200) return { label: 'Live 200', cls: 'is-ok', ring: 'ok' };
    return { label: 'Oct 26 archive', cls: 'is-neutral', ring: 'neutral' };
  }

  function rectsOverlap(a, b, pad) {
    var p = pad || 0;
    return !(a.x + a.w + p <= b.x || b.x + b.w + p <= a.x || a.y + a.h + p <= b.y || b.y + b.h + p <= a.y);
  }

  function rectHitsCircle(rect, cx, cy, r, pad) {
    var closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    var closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    var dx = cx - closestX;
    var dy = cy - closestY;
    var rr = r + (pad || 0);
    return (dx * dx + dy * dy) < (rr * rr);
  }

  function buildGraph(corpus) {
    var nodes = [];
    var nodeMap = Object.create(null);
    var edges = [];

    function addNode(n) {
      nodes.push(n);
      nodeMap[n.id] = n;
    }

    // 7 Systemic Pattern Stars on inner ring (radius 126)
    var patternsById = Object.create(null);
    (corpus.patterns || []).forEach(function (p) { patternsById[p.key] = p; });
    SYSTEMIC_NODES.forEach(function (sn, idx) {
      var angle = -Math.PI * 0.58 + (idx / SYSTEMIC_NODES.length) * Math.PI * 2;
      var r = 126;
      var matched = patternsById[sn.key];
      var countNum = matched && matched.total ? String(matched.total) : ('P' + (idx + 1));
      addNode({
        id: 'pattern:' + sn.key,
        kind: 'pattern',
        patternKey: sn.key,
        tone: sn.tone,
        badgeText: countNum,
        label: sn.label,
        fullTitle: sn.fullTitle,
        subtitle: sn.subtitle,
        summary: (matched && matched.definition) || sn.summary,
        baseX: Math.cos(angle) * r,
        baseY: Math.sin(angle) * r,
        radius: 17,
        orbitR: r,
        orbitSpeed: 0.008,
        raw: matched || sn
      });
    });

    // 7 In-Scope Product Planets on outer ring (radius 278); RFID marked excluded control
    var inScopeProds = PRODUCT_GROUPS.filter(function (pg) { return !pg.excluded; });
    inScopeProds.forEach(function (pg, idx) {
      var angle = -Math.PI * 0.45 + (idx / inScopeProds.length) * Math.PI * 2;
      var pr = 278;
      addNode({
        id: 'product:' + pg.key,
        kind: 'product',
        productGroup: pg.key,
        excluded: false,
        label: pg.shortLabel || pg.label,
        fullTitle: pg.label,
        subtitle: 'In-scope Zebra Mobile Computing software',
        summary: 'Product cluster connecting analyzed developer questions, live TechDocs findings, and reusable writer checks.',
        baseX: Math.cos(angle) * pr,
        baseY: Math.sin(angle) * pr,
        radius: 12,
        orbitR: pr,
        orbitSpeed: -0.0035,
        raw: pg
      });
    });

    // 9 Live TechDocs Findings on middle ring (radius 204)
    var findings = corpus.liveFindings || [];
    findings.forEach(function (lf, idx) {
      var angle = -Math.PI * 0.8 + (idx / Math.max(1, findings.length)) * Math.PI * 2;
      var r = 204;
      var pKey = lf.patternKey || 'clarity';
      var pgKey = productGroupKey(lf.product);
      var tone = lf.engConfirmNeeded ? 'warn' : (lf.number === 9 ? 'ok' : 'fix');
      addNode({
        id: lf.id,
        kind: 'finding',
        patternKey: pKey,
        productGroup: pgKey,
        tone: tone,
        pinText: String(lf.number),
        label: '#' + lf.number + ' ' + lf.product,
        fullTitle: lf.title,
        subtitle: lf.editions + (lf.affectedCount > 1 ? ' · ' + lf.affectedCount + ' pages' : ''),
        summary: lf.observed,
        baseX: Math.cos(angle) * r,
        baseY: Math.sin(angle) * r,
        radius: lf.affectedCount >= 10 ? 11.5 : 9.5,
        orbitR: r,
        orbitSpeed: 0.0055,
        raw: lf
      });
      edges.push({ from: lf.id, to: 'pattern:' + pKey, kind: 'pattern' });
      edges.push({ from: lf.id, to: 'product:' + pgKey, kind: 'product' });
    });

    // Case satellites (exclude RFID from default in-scope view!)
    var cohortAngles = Object.create(null);
    (corpus.cases || []).forEach(function (c) {
      var pgKey = productGroupKey(c.productFamily || c.product);
      var isRfid = pgKey === 'RFID';
      var prodNode = nodeMap['product:' + pgKey];
      var jitter = deterministicHash(c.id);
      var bucketKey = c.cohort + ':' + (c.patternKey || pgKey);
      var k = cohortAngles[bucketKey] || 0;
      cohortAngles[bucketKey] = k + 1;

      var bx = 0;
      var by = 0;
      var radius = 4.5;
      if (c.cohort === 'core54' && prodNode) {
        var theta = (k * 2.399963) + jitter * 0.5;
        var dist = 26 + Math.sqrt(k + 1) * 9.5;
        bx = prodNode.baseX + Math.cos(theta) * dist;
        by = prodNode.baseY + Math.sin(theta) * dist;
        radius = c.priority ? 6.5 : 4.8;
      } else {
        var baseAng = isRfid ? (Math.PI * 0.85 + (k % 12) * 0.04) : (-Math.PI * 0.45 + jitter * Math.PI * 2);
        var rr = isRfid ? (356 + (k % 5) * 8) : (c.cohort === 'pilot50' ? 326 : 362);
        bx = Math.cos(baseAng) * rr;
        by = Math.sin(baseAng) * rr;
        radius = 3.8;
      }

      var lh = linkHealthMeta(c.linkHealth, c.redactedNoUrl, c);
      var tone = (c.outcome === 'candidate_edit') ? 'fix'
        : (c.outcome === 'keep_guide' || c.outcome === 'direct_scoped' || c.outcome === 'no_change') ? 'ok'
        : (c.outcome === 'draft_note_fix' || isRfid) ? 'neutral' : 'warn';

      addNode({
        id: c.id,
        kind: 'case',
        cohort: c.cohort,
        excludedRfid: isRfid,
        patternKey: c.patternKey || null,
        productGroup: pgKey,
        tone: tone,
        label: c.title.length > 32 ? c.title.slice(0, 30) + '…' : c.title,
        fullTitle: c.title,
        subtitle: (isRfid ? 'Excluded control · RFID' : (c.productFamily || c.product)) + (c.edition && c.edition !== 'Unspecified' ? ' · ' + c.edition : ''),
        summary: c.plainCause || c.questionSummary || '',
        ring: lh.ring,
        lh: lh,
        baseX: bx,
        baseY: by,
        radius: radius,
        orbitR: Math.hypot(bx, by),
        orbitSpeed: c.cohort === 'core54' ? 0.0025 : 0.0015,
        raw: c
      });
      if (nodeMap['pattern:' + c.patternKey]) edges.push({ from: c.id, to: 'pattern:' + c.patternKey, kind: 'pattern' });
      if (prodNode) edges.push({ from: c.id, to: 'product:' + pgKey, kind: 'product' });
    });

    var validEdges = edges.filter(function (e) { return nodeMap[e.from] && nodeMap[e.to]; });
    return { nodes: nodes, nodeMap: nodeMap, edges: validEdges };
  }

  function mount(opts) {
    var container = opts.root;
    var corpus = opts.corpus;
    if (!container || !corpus) return null;

    var graph = buildGraph(corpus);
    var state = {
      showAllThreads: false,
      patternLens: 'all',
      selectedId: 'pattern:collision',
      hoverId: null,
      activeStoryId: null,
      storyStepIdx: 0,
      autoTour: false,
      paused: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      panX: 0,
      panY: 0,
      zoom: 1,
      tilt: 0.78,
      time: 0,
      theater: false,
      inspectorHidden: false,
      dragging: false,
      dragMoved: false,
      dragStartX: 0,
      dragStartY: 0,
      panStartX: 0,
      panStartY: 0,
      palette: readPalette()
    };

    var tourTimer = null;
    var rafId = null;
    var lastTs = 0;

    container.replaceChildren();
    var countPill = el('span', { className: 'sky-count', id: 'sky-count-pill', text: '7 patterns · 7 in-scope products · 54 deep-reviewed (RFID excluded)' });
    var lensWrap = el('div', { className: 'sky-lenses', role: 'group', 'aria-label': 'Filter map by pattern' });
    var lensButtons = {};
    [
      { key: 'all', label: 'All' },
      { key: 'collision', label: 'P1 Branch', dot: 'dot-collision' },
      { key: 'clarity', label: 'P2 API Drift', dot: 'dot-clarity' },
      { key: 'verification', label: 'P3 Open Loop', dot: 'dot-verification' },
      { key: 'scope', label: 'P4 /latest/', dot: 'dot-scope' },
      { key: 'findability', label: 'P5 Prereqs', dot: 'dot-findability' },
      { key: 'intake', label: 'P6 Intake', dot: 'dot-intake' },
      { key: 'seo', label: 'P7 SEO/404', dot: 'dot-seo' }
    ].forEach(function (ls) {
      var btn = el('button', { type: 'button', className: 'chip-btn', 'aria-pressed': String(ls.key === 'all') },
        ls.dot ? el('span', { className: 'dot ' + ls.dot, 'aria-hidden': 'true' }) : null,
        ls.label
      );
      btn.addEventListener('click', function () { stopAutoTour(); setPatternLens(ls.key); });
      lensButtons[ls.key] = btn;
      lensWrap.appendChild(btn);
    });

    var head = el('div', { className: 'sky-head' },
      el('div', { className: 'sky-head-copy' },
        el('h2', { id: 'sky-title', text: 'Knowledge Universe' }),
        countPill
      ),
      lensWrap
    );

    var storyPills = el('div', { className: 'sky-story-pills' });
    var storyPillBtns = {};
    var autoBtn = el('button', { type: 'button', className: 'sky-story-auto', 'aria-pressed': 'false', text: 'Auto-tour' });
    var storyCaption = el('p', { className: 'sky-story-caption', text: 'Pick a storyline or click any pattern, product planet, or live finding.' });
    var storySteps = el('div', { className: 'sky-story-steps' });

    function stopAutoTour() {
      state.autoTour = false;
      autoBtn.setAttribute('aria-pressed', 'false');
      autoBtn.textContent = 'Auto-tour';
      if (tourTimer) { clearInterval(tourTimer); tourTimer = null; }
    }

    function renderStoryBar() {
      var story = (corpus.storylines || []).find(function (s) { return s.id === state.activeStoryId; });
      Object.keys(storyPillBtns).forEach(function (sid) {
        storyPillBtns[sid].setAttribute('aria-pressed', String(sid === state.activeStoryId));
      });
      storySteps.replaceChildren();
      if (!story) {
        storyCaption.textContent = 'Pick a storyline or click any pattern, product planet, or live finding.';
        return;
      }
      var curStep = story.steps && story.steps[state.storyStepIdx];
      storyCaption.textContent = (curStep && curStep.caption) || story.subtitle || '';
      (story.steps || []).forEach(function (st, idx) {
        var b = el('button', { type: 'button', 'aria-current': idx === state.storyStepIdx ? 'step' : null },
          el('span', { className: 'sky-step-badge', text: String(idx + 1) }),
          st.label
        );
        b.addEventListener('click', function () {
          stopAutoTour();
          state.storyStepIdx = idx;
          selectNode(st.nodeId, true);
          renderStoryBar();
        });
        storySteps.appendChild(b);
      });
    }

    (corpus.storylines || []).forEach(function (s) {
      var b = el('button', { type: 'button', 'aria-pressed': 'false', text: s.title });
      b.addEventListener('click', function () {
        stopAutoTour();
        if (state.activeStoryId === s.id) {
          state.activeStoryId = null;
          state.storyStepIdx = 0;
        } else {
          state.activeStoryId = s.id;
          state.storyStepIdx = 0;
          var first = s.steps && s.steps[0];
          if (first) selectNode(first.nodeId, true);
        }
        renderStoryBar();
        draw();
      });
      storyPillBtns[s.id] = b;
      storyPills.appendChild(b);
    });

    autoBtn.addEventListener('click', function () {
      if (state.autoTour) { stopAutoTour(); return; }
      if (!state.activeStoryId && corpus.storylines && corpus.storylines.length) {
        state.activeStoryId = corpus.storylines[0].id;
        state.storyStepIdx = 0;
      }
      var story = (corpus.storylines || []).find(function (s) { return s.id === state.activeStoryId; });
      if (!story || !story.steps || !story.steps.length) return;
      state.autoTour = true;
      autoBtn.setAttribute('aria-pressed', 'true');
      autoBtn.textContent = 'Stop tour';
      selectNode(story.steps[state.storyStepIdx].nodeId, true);
      renderStoryBar();
      tourTimer = setInterval(function () {
        var cur = (corpus.storylines || []).find(function (s) { return s.id === state.activeStoryId; });
        if (!cur || !cur.steps || !cur.steps.length) { stopAutoTour(); return; }
        state.storyStepIdx = (state.storyStepIdx + 1) % cur.steps.length;
        selectNode(cur.steps[state.storyStepIdx].nodeId, true);
        renderStoryBar();
      }, 3400);
    });

    var storyBar = el('div', { className: 'sky-story-bar' },
      el('div', { className: 'sky-story-top' },
        el('span', { className: 'sky-story-kicker', text: 'Storylines' }),
        storyPills,
        autoBtn
      ),
      el('div', { className: 'sky-story-caption-row' }, storyCaption, storySteps)
    );

    var canvas = el('canvas', {
      id: 'sky-canvas',
      tabindex: '0',
      role: 'img',
      'aria-label': 'Interactive map of 7 systemic Zebra TechDocs patterns, 7 in-scope products, live findings, and studied forum threads.'
    });
    var canvasBadge = el('span', { className: 'sky-canvas-badge', text: 'Drag to pan · Zoom in for findings · Click any node' });
    var skyWindow = el('div', { className: 'sky-window' }, canvas, canvasBadge);

    var pauseBtn = el('button', { type: 'button', text: state.paused ? 'Play' : 'Pause', 'aria-pressed': String(state.paused) });
    var zoomOutBtn = el('button', { type: 'button', text: '−', 'aria-label': 'Zoom out' });
    var zoomLbl = el('span', { className: 'sky-zoom-label', text: '100%' });
    var zoomInBtn = el('button', { type: 'button', text: '+', 'aria-label': 'Zoom in' });
    var allToggleBtn = el('button', { type: 'button', className: 'sky-theater', 'aria-pressed': 'false', text: 'Show 192 in-scope + 33 RFID' });
    var inspectorToggleBtn = el('button', { type: 'button', 'aria-pressed': 'false', text: 'Hide panel' });
    var resetBtn = el('button', { type: 'button', text: 'Reset' });
    var theaterBtn = el('button', { type: 'button', className: 'sky-theater', 'aria-pressed': 'false', text: 'Full view' });
    var toolbar = el('div', { className: 'sky-tools' }, pauseBtn, zoomOutBtn, zoomLbl, zoomInBtn, allToggleBtn, inspectorToggleBtn, resetBtn, theaterBtn);

    var stage = el('div', { className: 'sky-stage' }, storyBar, skyWindow, toolbar);

    var jumpSelect = el('select', { id: 'sky-jump', className: 'sky-jump', 'aria-label': 'Jump to any pattern, product, finding, or case' });
    jumpSelect.addEventListener('change', function () { stopAutoTour(); if (jumpSelect.value) selectNode(jumpSelect.value, false); });

    var legend = el('details', { className: 'sky-key' },
      el('summary', { text: 'Map legend' }),
      el('div', { className: 'sky-key-grid' },
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-finding' }), 'P1 Collision / Finding'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-planet' }), 'In-scope product'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-ok' }), 'Clear / Live 200'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-warn' }), 'Verify / Redirect'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-danger' }), 'Broken link (404)')
      )
    );

    var detailsBox = el('div', { className: 'sky-details', id: 'sky-inspector-details', 'aria-live': 'polite' });
    var inspector = el('aside', { className: 'sky-inspector', 'aria-label': 'Selected node details' },
      el('div', { className: 'sky-inspector-head' },
        el('h3', { text: 'Inspector' }),
        el('small', { text: 'Verified Dec 27, 2026' })
      ),
      jumpSelect,
      legend,
      detailsBox
    );

    var shell = el('div', { className: 'sky-shell' }, stage, inspector);
    container.appendChild(head);
    container.appendChild(shell);

    allToggleBtn.addEventListener('click', function () {
      stopAutoTour();
      state.showAllThreads = !state.showAllThreads;
      allToggleBtn.setAttribute('aria-pressed', String(state.showAllThreads));
      allToggleBtn.textContent = state.showAllThreads ? 'Show Core 54 only' : 'Show 192 in-scope + 33 RFID';
      syncCountsAndSelect();
      renderInspector();
      draw();
    });

    inspectorToggleBtn.addEventListener('click', function () {
      state.inspectorHidden = !state.inspectorHidden;
      shell.classList.toggle('is-inspector-hidden', state.inspectorHidden);
      inspectorToggleBtn.setAttribute('aria-pressed', String(state.inspectorHidden));
      inspectorToggleBtn.textContent = state.inspectorHidden ? 'Show panel' : 'Hide panel';
      setTimeout(resize, 25);
    });

    function isNodeVisible(n) {
      if (n.kind === 'case') {
        if (n.cohort === 'historicalSO') return false;
        if (n.excludedRfid) return state.showAllThreads;
        return n.cohort === 'core54' || state.showAllThreads;
      }
      return true;
    }

    function isNodeDimmed(n) {
      if (state.patternLens === 'all') return false;
      if (n.kind === 'product') return false;
      return n.patternKey !== state.patternLens;
    }

    function syncCountsAndSelect() {
      var visInScope = 0;
      var visRfid = 0;
      graph.nodes.forEach(function (n) {
        if (n.kind === 'case' && isNodeVisible(n) && !n.raw.redactedNoUrl && n.cohort !== 'historicalSO') {
          if (n.excludedRfid) visRfid++;
          else visInScope++;
        }
      });
      countPill.textContent = state.showAllThreads
        ? ('7 patterns · ' + visInScope + ' in-scope · ' + visRfid + ' RFID (excluded control)')
        : '7 patterns · 7 in-scope products · 54 deep-reviewed (RFID excluded)';

      var curVal = state.selectedId;
      jumpSelect.replaceChildren();
      [
        { label: 'Systemic Patterns (7)', items: graph.nodes.filter(function (n) { return n.kind === 'pattern'; }) },
        { label: 'Confirmed Live Disagreements', items: graph.nodes.filter(function (n) { return n.kind === 'finding'; }) },
        { label: 'In-Scope Products (7)', items: graph.nodes.filter(function (n) { return n.kind === 'product'; }) },
        { label: 'Studied Forum Threads (' + (visInScope + visRfid) + ')', items: graph.nodes.filter(function (n) { return n.kind === 'case' && isNodeVisible(n); }) }
      ].forEach(function (g) {
        var og = el('optgroup', { label: g.label });
        g.items.forEach(function (item) {
          og.appendChild(el('option', { value: item.id, text: item.fullTitle.length > 44 ? item.fullTitle.slice(0, 42) + '…' : item.fullTitle }));
        });
        jumpSelect.appendChild(og);
      });
      if (graph.nodeMap[curVal] && isNodeVisible(graph.nodeMap[curVal])) jumpSelect.value = curVal;
    }

    function renderInspector() {
      var n = graph.nodeMap[state.selectedId] || graph.nodeMap['pattern:collision'];
      detailsBox.replaceChildren();
      if (!n) return;

      var metaRow = el('div', { className: 'sky-meta-row' });
      var kindLabel = n.kind === 'pattern' ? 'Systemic pattern' : n.kind === 'product' ? 'Zebra product' : n.kind === 'finding' ? 'Live disagreement' : (n.excludedRfid ? 'Excluded control (RFID)' : 'Forum case');
      var badgeCls = n.tone === 'danger' ? 'is-danger' : (n.tone === 'ok' ? 'is-ok' : (n.tone === 'warn' ? 'is-warn' : (n.tone === 'neutral' ? 'is-neutral' : 'is-fix')));
      metaRow.appendChild(el('span', { className: 'pill ' + badgeCls, text: kindLabel }));
      if (n.kind === 'case') {
        metaRow.appendChild(el('span', { className: 'pill ' + n.lh.cls, text: n.lh.label }));
        if (!n.excludedRfid) metaRow.appendChild(el('span', { className: 'pill is-neutral', text: OUTCOME_LABEL[n.raw.outcome] || n.raw.outcome }));
      }
      detailsBox.appendChild(metaRow);
      detailsBox.appendChild(el('h4', { className: 'sky-node-title', text: n.fullTitle }));
      detailsBox.appendChild(el('p', { className: 'sky-node-sub', text: n.subtitle }));
      detailsBox.appendChild(el('p', { className: 'sky-node-summary', text: n.summary }));

      var actions = el('div', { className: 'sky-actions' });
      if (n.kind === 'pattern') {
        if (['collision', 'clarity', 'scope', 'seo'].indexOf(n.patternKey) !== -1) {
          var fixBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Open Live Findings →' });
          fixBtn.addEventListener('click', function () {
            if (opts.onJumpToDiff) opts.onJumpToDiff('live-techdocs-audit');
          });
          actions.appendChild(fixBtn);
        } else {
          var fBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Explore Cases →' });
          fBtn.addEventListener('click', function () {
            if (opts.onFilterCasesByPattern) opts.onFilterCasesByPattern(n.patternKey === 'intake' ? 'insufficient_info' : n.patternKey);
          });
          actions.appendChild(fBtn);
        }
      } else if (n.kind === 'finding') {
        var jBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Inspect Live Diff →' });
        jBtn.addEventListener('click', function () { if (opts.onJumpToDiff) opts.onJumpToDiff(n.id); });
        actions.appendChild(jBtn);
      } else if (n.kind === 'case') {
        if (n.raw.replyDraft) {
          var cpBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy Reply' });
          cpBtn.addEventListener('click', function () { if (opts.onCopyReply) opts.onCopyReply(n.raw); });
          actions.appendChild(cpBtn);
        }
        if (isSafeUrl(n.raw.docsUrl)) actions.appendChild(el('a', { className: 'btn-secondary btn-sm', href: n.raw.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'TechDocs ↗' }));
        if (n.raw.screenshots && (isSafeUrl(n.raw.screenshots.forumReading) || isSafeUrl(n.raw.screenshots.docsReading))) {
          var lbBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Compare' });
          lbBtn.addEventListener('click', function () { if (opts.onOpenLightbox) opts.onOpenLightbox(n.raw); });
          actions.appendChild(lbBtn);
        }
      }
      if (actions.childNodes.length) detailsBox.appendChild(actions);

      var neighbors = [];
      var seenN = Object.create(null);
      graph.edges.forEach(function (e) {
        var targetId = e.from === n.id ? e.to : (e.to === n.id ? e.from : null);
        if (!targetId || seenN[targetId]) return;
        var tn = graph.nodeMap[targetId];
        if (!tn || !isNodeVisible(tn)) return;
        seenN[targetId] = true;
        neighbors.push(tn);
      });
      if (neighbors.length) {
        detailsBox.appendChild(el('h5', { className: 'sky-neighbors-title', text: 'Connected (' + neighbors.length + ')' }));
        neighbors.slice(0, 6).forEach(function (nb) {
          var nbBtn = el('button', { type: 'button', className: 'sky-neighbor-btn' },
            el('span', { text: nb.fullTitle.length > 40 ? nb.fullTitle.slice(0, 38) + '…' : nb.fullTitle }),
            el('span', { className: 'mono', text: '→' })
          );
          nbBtn.addEventListener('click', function () { stopAutoTour(); selectNode(nb.id, false); });
          detailsBox.appendChild(nbBtn);
        });
      }

      detailsBox.appendChild(el('p', {
        className: 'sky-node-hash',
        text: n.kind === 'case'
          ? (COHORT_HUMAN[n.cohort] || n.cohort) + ' · Oct 26 archive / Dec 27 live check'
          : 'Live TechDocs verified Dec 27, 2026 · 0 Zebra-approved edits'
      }));
    }

    function nodePos(n) {
      var angle = Math.atan2(n.baseY, n.baseX) + n.orbitSpeed * state.time;
      var r = Math.hypot(n.baseX, n.baseY);
      return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
    }

    function worldToScreen(wx, wy, w, h) {
      var narrow = w < 520;
      var maxExtentX = state.showAllThreads ? (narrow ? 880 : 815) : (narrow ? 760 : 710);
      var maxExtentY = state.showAllThreads ? 690 : 580;
      var baseScale = Math.min(w / maxExtentX, (h - 34) / maxExtentY);
      var s = baseScale * state.zoom;
      return { x: w * 0.5 + (wx + state.panX) * s, y: (h - 24) * 0.5 + (wy * state.tilt + state.panY) * s, s: s };
    }

    function resize() {
      var rect = skyWindow.getBoundingClientRect();
      var w = Math.max(300, Math.round(rect.width));
      var h = Math.max(260, Math.round(rect.height));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      draw();
    }

    function draw() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = canvas.width / dpr;
      var h = canvas.height / dpr;
      if (w <= 0 || h <= 0) return;
      var ctx = canvas.getContext('2d');
      var pal = state.palette;
      ctx.save();
      ctx.scale(dpr, dpr);

      var grad = ctx.createRadialGradient(w * 0.5, h * 0.48, 24, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
      grad.addColorStop(0, pal.bgA);
      grad.addColorStop(0.75, pal.bgB);
      grad.addColorStop(1, pal.bgC);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      var center = worldToScreen(0, 0, w, h);
      var s = center.s;

      // Dashed paper orbits
      ctx.strokeStyle = pal.orbit;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      (state.showAllThreads ? [126, 204, 278, 356] : [126, 204, 278]).forEach(function (r) {
        ctx.beginPath();
        ctx.ellipse(center.x, center.y, r * s, r * s * state.tilt, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      var posMap = Object.create(null);
      var radiusMap = Object.create(null);
      graph.nodes.forEach(function (n) {
        if (!isNodeVisible(n)) return;
        var wp = nodePos(n);
        var sp = worldToScreen(wp.x, wp.y, w, h);
        posMap[n.id] = sp;
        radiusMap[n.id] = Math.max(3.5, n.radius * Math.min(1.25, Math.max(0.78, s * 1.12)));
      });

      // Highlight edges connected to selected/hovered node
      graph.edges.forEach(function (e) {
        var p1 = posMap[e.from];
        var p2 = posMap[e.to];
        if (!p1 || !p2) return;
        var hot = e.from === state.selectedId || e.to === state.selectedId || (state.hoverId && (e.from === state.hoverId || e.to === state.hoverId));
        if (!hot && e.kind !== 'pattern') return;
        if (!hot && graph.nodeMap[e.from].kind === 'case' && graph.nodeMap[e.from].cohort !== 'core54') return;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = hot ? pal.accent : pal.line;
        ctx.globalAlpha = hot ? 0.55 : 0.22;
        ctx.lineWidth = hot ? 1.5 : 0.75;
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      var drawOrder = { case: 1, product: 2, finding: 3, pattern: 4 };
      var sortedNodes = graph.nodes.filter(isNodeVisible).sort(function (a, b) {
        return (drawOrder[a.kind] - drawOrder[b.kind]) || (posMap[a.id].y - posMap[b.id].y);
      });

      var obstacles = [];
      sortedNodes.forEach(function (n) {
        if (n.kind !== 'case') {
          var sp = posMap[n.id];
          obstacles.push({ id: n.id, cx: sp.x, cy: sp.y, r: radiusMap[n.id] + 4 });
        }
      });

      sortedNodes.forEach(function (n) {
        var sp = posMap[n.id];
        var r = radiusMap[n.id];
        var dimmed = isNodeDimmed(n);
        var isSel = n.id === state.selectedId;
        var isHov = n.id === state.hoverId;
        var col = toneColor(pal, n.tone);

        ctx.save();
        ctx.globalAlpha = dimmed ? 0.16 : 1;

        if (isSel || isHov) {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r + 6, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.2;
          ctx.fill();
          ctx.globalAlpha = dimmed ? 0.16 : 1;
        }

        if (n.kind === 'pattern') {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
          ctx.lineWidth = isSel ? 2.6 : 1.5;
          ctx.strokeStyle = pal.elevated;
          ctx.stroke();
          ctx.font = '700 12px "Atkinson Hyperlegible Mono", monospace';
          ctx.fillStyle = pal.isDark ? '#121417' : '#fffefa';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(n.badgeText, sp.x, sp.y + 0.5);
        } else if (n.kind === 'product') {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          ctx.fillStyle = pal.elevated;
          ctx.fill();
          ctx.lineWidth = isSel ? 2.4 : 1.5;
          ctx.strokeStyle = isSel ? pal.accent : pal.muted;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r * 0.38, 0, Math.PI * 2);
          ctx.fillStyle = isSel ? pal.accent : pal.muted;
          ctx.fill();
        } else if (n.kind === 'finding') {
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = col;
          ctx.strokeStyle = pal.elevated;
          ctx.lineWidth = isSel ? 2.4 : 1.2;
          ctx.beginPath();
          ctx.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          ctx.font = '700 11px "Atkinson Hyperlegible Mono", monospace';
          ctx.fillStyle = pal.isDark ? '#121417' : '#fffefa';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(n.pinText, sp.x, sp.y + 0.5);
        } else {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          if (n.excludedRfid) {
            ctx.fillStyle = pal.elevated;
            ctx.fill();
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = pal.neutral;
            ctx.stroke();
          } else {
            ctx.fillStyle = col;
            ctx.fill();
            ctx.lineWidth = isSel ? 2 : 0.7;
            ctx.strokeStyle = isSel ? pal.ink : pal.elevated;
            ctx.stroke();
          }
        }
        ctx.restore();
      });

      // Collision-aware >=12px pill solver
      var labelJobs = [];
      sortedNodes.forEach(function (n) {
        var sp = posMap[n.id];
        var isSel = n.id === state.selectedId;
        var isHov = n.id === state.hoverId;
        var dimmed = isNodeDimmed(n);
        if (n.kind === 'pattern') {
          labelJobs.push({ id: n.id, prio: isSel ? 0 : 1, cx: sp.x, cy: sp.y, r: radiusMap[n.id], text: n.label, font: '600 12px "Atkinson Hyperlegible Next", sans-serif', padX: 7, padY: 3.5, lineH: 14, color: pal.ink, border: isSel ? toneColor(pal, n.tone) : pal.line, dimmed: dimmed });
        } else if (n.kind === 'product' && w >= 420) {
          labelJobs.push({ id: n.id, prio: isSel ? 0 : 2, cx: sp.x, cy: sp.y, r: radiusMap[n.id], text: n.label, font: '600 12px "Atkinson Hyperlegible Next", sans-serif', padX: 6, padY: 3, lineH: 14, color: pal.ink, border: isSel ? pal.accent : pal.line, dimmed: dimmed });
        } else if (n.kind === 'finding' && (isSel || isHov || state.zoom >= 1.3)) {
          labelJobs.push({ id: n.id, prio: 0, cx: sp.x, cy: sp.y, r: radiusMap[n.id], text: n.label, font: '600 12px "Atkinson Hyperlegible Mono", monospace', padX: 6, padY: 3, lineH: 14, color: pal.accent, border: pal.accent, dimmed: dimmed });
        } else if (n.kind === 'case' && (isSel || isHov)) {
          labelJobs.push({ id: n.id, prio: 0, cx: sp.x, cy: sp.y, r: radiusMap[n.id], text: n.label, font: '500 12px "Atkinson Hyperlegible Next", sans-serif', padX: 6, padY: 3, lineH: 14, color: pal.ink, border: pal.line, dimmed: dimmed });
        }
      });
      labelJobs.sort(function (a, b) { return a.prio - b.prio; });

      var placedRects = [];
      var placedDraws = [];
      labelJobs.forEach(function (job) {
        ctx.font = job.font;
        var bw = Math.ceil(ctx.measureText(job.text).width + job.padX * 2);
        var bh = Math.ceil(job.lineH + job.padY * 2);
        var outAng = Math.atan2(job.cy - center.y, job.cx - center.x);
        var offs = [0, 0.35, -0.35, 0.72, -0.72, 1.15, -1.15, 1.57, -1.57, Math.PI];
        var dists = [job.r + 14, job.r + 28, job.r + 42];
        var best = null;
        for (var di = 0; di < dists.length && !best; di++) {
          for (var ai = 0; ai < offs.length; ai++) {
            var ang = outAng + offs[ai];
            var rx = Math.max(8, Math.min(w - bw - 8, job.cx + Math.cos(ang) * dists[di] - bw * 0.5 + Math.cos(ang) * bw * 0.28));
            var ry = Math.max(8, Math.min(h - bh - 44, job.cy + Math.sin(ang) * dists[di] - bh * 0.5 + Math.sin(ang) * bh * 0.25));
            var cand = { x: rx, y: ry, w: bw, h: bh };
            var hit = placedRects.some(function (pr) { return rectsOverlap(cand, pr, 5); }) ||
              obstacles.some(function (ob) { return rectHitsCircle(cand, ob.cx, ob.cy, ob.r, 3); });
            if (!hit) { best = cand; break; }
          }
        }
        if (best) { placedRects.push(best); placedDraws.push({ job: job, rect: best }); }
      });

      placedDraws.forEach(function (d) {
        ctx.save();
        ctx.fillStyle = pal.elevated;
        ctx.globalAlpha = d.job.dimmed ? 0.35 : 0.96;
        ctx.beginPath();
        ctx.roundRect(d.rect.x, d.rect.y, d.rect.w, d.rect.h, 5);
        ctx.fill();
        ctx.strokeStyle = d.job.border;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = d.job.font;
        ctx.fillStyle = d.job.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(d.job.text, d.rect.x + d.rect.w * 0.5, d.rect.y + d.rect.h * 0.5 + 0.5);
        ctx.restore();
      });

      ctx.restore();
    }

    function pickNode(sx, sy) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = canvas.width / dpr;
      var h = canvas.height / dpr;
      var best = null;
      var bestDist = Infinity;
      graph.nodes.forEach(function (n) {
        if (!isNodeVisible(n)) return;
        var wp = nodePos(n);
        var sp = worldToScreen(wp.x, wp.y, w, h);
        var dist = Math.hypot(sx - sp.x, sy - sp.y);
        var hitR = Math.max(14, n.radius * sp.s * 1.3 + 4);
        if (dist <= hitR && dist < bestDist) { bestDist = dist; best = n; }
      });
      return best;
    }

    function selectNode(id, centerOn) {
      if (!graph.nodeMap[id]) return;
      state.selectedId = id;
      jumpSelect.value = id;
      if (centerOn) {
        var wp = nodePos(graph.nodeMap[id]);
        state.panX = -wp.x * 0.38;
        state.panY = -wp.y * state.tilt * 0.38;
      }
      renderInspector();
      draw();
    }

    function setPatternLens(patternKey) {
      state.patternLens = patternKey || 'all';
      Object.keys(lensButtons).forEach(function (k) { lensButtons[k].setAttribute('aria-pressed', String(k === state.patternLens)); });
      draw();
    }

    function setZoom(z) {
      state.zoom = Math.max(0.7, Math.min(2.6, z));
      zoomLbl.textContent = Math.round(state.zoom * 100) + '%';
      draw();
    }

    canvas.addEventListener('pointerdown', function (ev) {
      stopAutoTour();
      state.dragging = true;
      state.dragMoved = false;
      state.dragStartX = ev.clientX;
      state.dragStartY = ev.clientY;
      state.panStartX = state.panX;
      state.panStartY = state.panY;
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', function (ev) {
      var rect = canvas.getBoundingClientRect();
      if (state.dragging) {
        var dx = ev.clientX - state.dragStartX;
        var dy = ev.clientY - state.dragStartY;
        if (Math.hypot(dx, dy) > 4) state.dragMoved = true;
        var s = Math.min(rect.width / 710, rect.height / 580) * state.zoom;
        state.panX = state.panStartX + dx / s;
        state.panY = state.panStartY + dy / s;
        draw();
        return;
      }
      var hit = pickNode(ev.clientX - rect.left, ev.clientY - rect.top);
      var nh = hit ? hit.id : null;
      if (nh !== state.hoverId) { state.hoverId = nh; draw(); }
    });
    canvas.addEventListener('pointerup', function (ev) {
      if (!state.dragging) return;
      state.dragging = false;
      if (!state.dragMoved) {
        var rect = canvas.getBoundingClientRect();
        var hit = pickNode(ev.clientX - rect.left, ev.clientY - rect.top);
        if (hit) selectNode(hit.id, false);
      }
    });
    canvas.addEventListener('pointerleave', function () { state.hoverId = null; draw(); });

    pauseBtn.addEventListener('click', function () {
      stopAutoTour();
      state.paused = !state.paused;
      pauseBtn.textContent = state.paused ? 'Play' : 'Pause';
      pauseBtn.setAttribute('aria-pressed', String(state.paused));
    });
    zoomInBtn.addEventListener('click', function () { setZoom(state.zoom * 1.18); });
    zoomOutBtn.addEventListener('click', function () { setZoom(state.zoom / 1.18); });
    resetBtn.addEventListener('click', function () {
      stopAutoTour();
      state.panX = 0; state.panY = 0; state.activeStoryId = null;
      setPatternLens('all'); renderStoryBar(); setZoom(1);
    });
    theaterBtn.addEventListener('click', function () {
      state.theater = !state.theater;
      container.classList.toggle('is-theater', state.theater);
      document.documentElement.classList.toggle('has-theater', state.theater);
      theaterBtn.setAttribute('aria-pressed', String(state.theater));
      theaterBtn.textContent = state.theater ? 'Exit full' : 'Full view';
      setTimeout(resize, 30);
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && state.theater) theaterBtn.click();
    });

    function tick(ts) {
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (!state.paused && !container.closest('[hidden]')) { state.time += dt; draw(); }
      rafId = requestAnimationFrame(tick);
    }

    if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(skyWindow);
    else window.addEventListener('resize', resize);

    syncCountsAndSelect();
    renderStoryBar();
    renderInspector();
    resize();
    rafId = requestAnimationFrame(tick);

    return {
      selectNode: function (id) { selectNode(id, true); },
      setPatternLens: setPatternLens,
      resize: resize,
      refreshTheme: function () { state.palette = readPalette(); draw(); },
      destroy: function () { stopAutoTour(); if (rafId) cancelAnimationFrame(rafId); }
    };
  }

  root.ZebraKnowledgeUniverse = { mount: mount };
})(window);
