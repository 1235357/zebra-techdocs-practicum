/* Zebra TechDocs Knowledge Universe (Sunlit Paper 2.0 · 3D-Tilted Observatory)
 * Modeled on 1235357.github.io: calm elliptical paper orbits, 3-tier semantic zoom LOD,
 * collision-aware non-overlapping pill solver, plain-English storylines, and collapsible inspector.
 * Zero innerHTML, zero inline styles, zero internal jargon.
 */
(function (root) {
  'use strict';

  var PRODUCT_GROUPS = [
    { key: 'DataWedge', label: 'DataWedge', match: ['DataWedge', 'Notify', 'Import Config', 'SET_CONFIG', 'Scanner Input Plug-in', 'Soft Scan Trigger'] },
    { key: 'EMDK', label: 'EMDK / Xamarin', match: ['EMDK', 'EMDK (Xamarin/MAUI)', 'EMDK / Xamarin'] },
    { key: 'StageNow', label: 'StageNow', match: ['StageNow'] },
    { key: 'Enterprise Browser', label: 'Enterprise Browser', match: ['Enterprise Browser'] },
    { key: 'EHS', label: 'Enterprise Home Screen', shortLabel: 'EHS', match: ['EHS', 'Enterprise Home Screen'] },
    { key: 'RFID', label: 'RFID', match: ['RFID'] },
    { key: 'MX', label: 'MX', match: ['MX'] },
    { key: 'OEMinfo', label: 'OEMinfo / Config', match: ['OEMinfo', 'OEMConfig', 'OEMinfo / OEMConfig'] }
  ];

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

  var COHORT_HUMAN = {
    core54: 'Deep-reviewed 54',
    pilot50: 'Original-docs pilot',
    title107: 'Broad title audit',
    targeted7: 'Targeted EB / EHS',
    harness9: 'Assistant audit',
    historicalSO: 'Historical Stack Overflow'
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
    var cs = getComputedStyle(document.documentElement);
    var v = function (name, fallback) {
      var val = cs.getPropertyValue(name);
      return val ? val.trim() : fallback;
    };
    var isDark = paper === 'dark';
    return {
      paper: paper,
      isDark: isDark,
      bgA: v('--canvas-bg-a', isDark ? '#181c23' : '#fffefa'),
      bgB: v('--canvas-bg-b', isDark ? '#13161b' : '#f2f3f6'),
      bgC: v('--canvas-bg-c', isDark ? '#121417' : '#fbfaf8'),
      ink: v('--ink', isDark ? '#eceae4' : '#121417'),
      body: v('--body', isDark ? '#d5d7dd' : '#252830'),
      muted: v('--muted', isDark ? '#9ca3b0' : '#555b68'),
      elevated: v('--elevated', isDark ? '#181b20' : '#fffefa'),
      line: v('--line', isDark ? '#2d323b' : '#d5d5ce'),
      orbit: v('--canvas-orbit', isDark ? 'rgba(236,234,228,0.13)' : 'rgba(18,20,23,0.11)'),
      accent: v('--accent', isDark ? '#8ab0ff' : '#002fa7'),
      ok: v('--ok', isDark ? '#6fc7ae' : '#155e4a'),
      warn: v('--warn', isDark ? '#e5be73' : '#7d5612'),
      danger: v('--danger', isDark ? '#e8957e' : '#9e3b28'),
      violet: v('--violet', isDark ? '#b6abeb' : '#4e4480'),
      patterns: {
        verification: isDark ? '#6fc7ae' : '#155e4a',
        scope: isDark ? '#e5be73' : '#8c5a18',
        findability: isDark ? '#b6abeb' : '#4e4480',
        clarity: isDark ? '#8ab0ff' : '#002fa7'
      }
    };
  }

  function linkHealthMeta(lh, redacted, caseObj) {
    if (redacted) return { label: 'Redacted thread', cls: 'is-neutral', ring: 'redacted' };
    if (caseObj && caseObj.liveCheckedAt) {
      if (caseObj.liveState20261225 === 'LIVE_200') {
        if (lh && lh.docsHttp === 404) return { label: 'Recovered Live 200', cls: 'is-ok', ring: 'ok' };
        return { label: caseObj.liveAnchorFound20261225 === true ? 'Live 200 · Anchor Verified' : (caseObj.liveAnchorFound20261225 === false ? 'Live 200 · Anchor Missing' : 'Live 200'), cls: caseObj.liveAnchorFound20261225 === false ? 'is-warn' : 'is-ok', ring: caseObj.liveAnchorFound20261225 === false ? 'warn' : 'ok' };
      }
      if (caseObj.liveState20261225 === 'ARCHIVE_STUB') {
        if (caseObj.liveHttp20261225 === 404 && !caseObj.liveArchiveRedirectTarget20261225) {
          return { label: 'HTTP 404 (no archive)', cls: 'is-danger', ring: 'danger' };
        }
        return { label: caseObj.liveAnchorFound20261225 === false ? 'Archive Stub (no anchor)' : 'Archive Stub', cls: 'is-warn', ring: 'warn' };
      }
    }
    if (!lh || typeof lh !== 'object') return { label: 'Archived snapshot', cls: 'is-neutral', ring: 'unchecked' };
    if (lh.docsHttp === 404) return { label: 'HTTP 404 (Dec 11)', cls: 'is-danger', ring: 'danger' };
    if (lh.anchorStatus === 'not_found') return { label: 'Archive Stub', cls: 'is-warn', ring: 'warn' };
    if (lh.docsHttp === 200) return { label: 'Live 200 (Dec 11)', cls: 'is-ok', ring: 'ok' };
    return { label: 'Archived snapshot', cls: 'is-neutral', ring: 'unchecked' };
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

    // 4 Pattern Stars placed symmetrically in 4 quadrants (radius 118)
    var patternOrder = ['verification', 'scope', 'findability', 'clarity'];
    var patternAngles = [-Math.PI * 0.72, -Math.PI * 0.25, Math.PI * 0.28, Math.PI * 0.76];
    var patternsById = Object.create(null);
    (corpus.patterns || []).forEach(function (p) { patternsById[p.key] = p; });
    patternOrder.forEach(function (key, idx) {
      var p = patternsById[key];
      if (!p) return;
      var angle = patternAngles[idx];
      var r = 118;
      addNode({
        id: 'pattern:' + key,
        kind: 'pattern',
        patternKey: key,
        label: p.shortName || p.name,
        fullTitle: p.name,
        subtitle: p.total + ' of 54 deep-reviewed threads · Writer check',
        summary: p.definition,
        baseX: Math.cos(angle) * r,
        baseY: Math.sin(angle) * r,
        radius: 17 + Math.sqrt(p.total) * 1.25,
        orbitR: r,
        orbitAngle: angle,
        orbitSpeed: 0.011,
        visibleDefault: true,
        raw: p
      });
    });

    // 8 Product Planets on outer orbital ring (radius 272)
    var productRingR = 272;
    PRODUCT_GROUPS.forEach(function (pg, idx) {
      var angle = -Math.PI * 0.52 + (idx / PRODUCT_GROUPS.length) * Math.PI * 2;
      addNode({
        id: 'product:' + pg.key,
        kind: 'product',
        productGroup: pg.key,
        label: pg.shortLabel || pg.label,
        fullTitle: pg.label,
        subtitle: 'Zebra Mobile Computing software',
        summary: 'Product cluster linking analyzed developer questions, reusable writer checks, and confirmed live TechDocs disagreements.',
        baseX: Math.cos(angle) * productRingR,
        baseY: Math.sin(angle) * productRingR,
        radius: 11.5,
        orbitR: productRingR,
        orbitAngle: angle,
        orbitSpeed: -0.0045,
        visibleDefault: true,
        raw: pg
      });
    });

    // 9 Live TechDocs Findings (radius 196, cleanly staggered between stars & planets)
    var findings = corpus.liveFindings || [];
    findings.forEach(function (lf, idx) {
      var angle = -Math.PI * 0.84 + (idx / Math.max(1, findings.length)) * Math.PI * 2;
      var r = 196;
      var pKey = lf.patternKey || 'clarity';
      var pgKey = productGroupKey(lf.product);
      addNode({
        id: lf.id,
        kind: 'finding',
        patternKey: pKey,
        productGroup: pgKey,
        pinText: String(lf.number),
        label: '#' + lf.number + ' ' + lf.product,
        fullTitle: lf.title,
        subtitle: lf.editions + (lf.affectedCount > 1 ? ' · ' + lf.affectedCount + ' pages' : ''),
        summary: lf.observed,
        baseX: Math.cos(angle) * r,
        baseY: Math.sin(angle) * r,
        radius: lf.affectedCount >= 10 ? 11.5 : 9,
        orbitR: r,
        orbitAngle: angle,
        orbitSpeed: 0.007,
        visibleDefault: true,
        raw: lf
      });
      edges.push({ from: lf.id, to: 'pattern:' + pKey, kind: 'pattern' });
      edges.push({ from: lf.id, to: 'product:' + pgKey, kind: 'product' });
      (lf.relatedCaseIds || []).forEach(function (cid) {
        edges.push({ from: lf.id, to: cid, kind: 'related' });
      });
    });

    // Enterprise Browser 10-edition Font Matrix hub
    addNode({
      id: 'eb-font-matrix',
      kind: 'finding',
      patternKey: 'clarity',
      productGroup: 'Enterprise Browser',
      label: 'EB Font Matrix (10)',
      fullTitle: 'Enterprise Browser useNativeFonts Matrix (10 Editions)',
      subtitle: 'EB 1.4–5.6 · cross-edition check',
      summary: 'All 10 inspected Enterprise Browser editions describe value 1 as "Device font engine" in prose while listing "FreeType font library" in allowed values.',
      baseX: -240,
      baseY: -175,
      radius: 9.5,
      orbitR: Math.hypot(-240, -175),
      orbitAngle: Math.atan2(-175, -240),
      orbitSpeed: 0.004,
      visibleDefault: true,
      raw: { matrix: true, url: '#live-techdocs-audit' }
    });
    edges.push({ from: 'eb-font-matrix', to: 'product:Enterprise Browser', kind: 'product' });
    edges.push({ from: 'eb-font-matrix', to: 'pattern:clarity', kind: 'pattern' });

    // Case satellites grouped cleanly around Product Planets (core54) and outer band (all 225)
    var cohortAngles = Object.create(null);
    (corpus.cases || []).forEach(function (c, idx) {
      var pgKey = productGroupKey(c.productFamily || c.product);
      var pNode = nodeMap['pattern:' + c.patternKey];
      var prodNode = nodeMap['product:' + pgKey];
      var jitter = deterministicHash(c.id);
      var bucketKey = c.cohort + ':' + (pNode ? c.patternKey : pgKey);
      var k = cohortAngles[bucketKey] || 0;
      cohortAngles[bucketKey] = k + 1;

      var bx = 0;
      var by = 0;
      var radius = 4.4;
      if (c.cohort === 'core54' && prodNode) {
        var theta = (k * 2.399963) + jitter * 0.5;
        var dist = 24 + Math.sqrt(k + 1) * 9.5;
        bx = prodNode.baseX + Math.cos(theta) * dist;
        by = prodNode.baseY + Math.sin(theta) * dist;
        radius = c.priority ? 6.6 : 4.8;
      } else {
        var prodIdx = 0;
        for (var pIdx = 0; pIdx < PRODUCT_GROUPS.length; pIdx++) {
          if (PRODUCT_GROUPS[pIdx].key === pgKey) { prodIdx = pIdx; break; }
        }
        var spread = (deterministicHash(c.id + ':a') - 0.5) * 0.65;
        var baseAng = -Math.PI * 0.52 + (prodIdx / PRODUCT_GROUPS.length) * Math.PI * 2 + spread;
        if (c.cohort === 'historicalSO') baseAng = Math.PI * 0.78 + (k - 1) * 0.14;
        var ringBase = c.cohort === 'pilot50' ? 328 : (c.cohort === 'title107' ? 366 : 344);
        var rr = ringBase + (jitter - 0.5) * 26;
        bx = Math.cos(baseAng) * rr;
        by = Math.sin(baseAng) * rr;
        radius = 3.7;
      }

      var lh = linkHealthMeta(c.linkHealth, c.redactedNoUrl, c);
      addNode({
        id: c.id,
        kind: 'case',
        cohort: c.cohort,
        patternKey: c.patternKey || null,
        productGroup: pgKey,
        label: c.title.length > 32 ? c.title.slice(0, 30) + '…' : c.title,
        fullTitle: c.title,
        subtitle: (c.productFamily || c.product) + (c.edition && c.edition !== 'Unspecified' ? ' · ' + c.edition : ''),
        summary: c.plainCause || c.questionSummary || '',
        ring: lh.ring,
        lh: lh,
        baseX: bx,
        baseY: by,
        radius: radius,
        orbitR: Math.hypot(bx, by),
        orbitAngle: Math.atan2(by, bx),
        orbitSpeed: c.cohort === 'core54' ? 0.003 : 0.002,
        visibleDefault: c.cohort === 'core54',
        raw: c,
        idx: idx
      });
      if (pNode) edges.push({ from: c.id, to: 'pattern:' + c.patternKey, kind: 'pattern' });
      edges.push({ from: c.id, to: 'product:' + pgKey, kind: 'product' });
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
      selectedId: 'pattern:clarity',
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
      palette: readPalette(),
      lastPlacedLabels: [],
      lastObstacles: []
    };

    var tourTimer = null;
    var rafId = null;
    var lastTs = 0;

    // Clean Observatory DOM (NO 5-row cohort jargon stack!)
    container.replaceChildren();
    var countPill = el('span', { className: 'sky-count', id: 'sky-count-pill', text: '4 patterns · 8 products · 54 deep-reviewed' });
    var lensWrap = el('div', { className: 'sky-lenses', role: 'group', 'aria-label': 'Filter map by pattern' });
    var lensButtons = {};
    [
      { key: 'all', label: 'All' },
      { key: 'verification', label: 'Verification Gap', dot: 'dot-verification' },
      { key: 'scope', label: 'Scope & Version', dot: 'dot-scope' },
      { key: 'findability', label: 'Scattered Steps', dot: 'dot-findability' },
      { key: 'clarity', label: 'Wording Conflict', dot: 'dot-clarity' }
    ].forEach(function (ls) {
      var btn = el('button', {
        type: 'button',
        className: 'chip-btn',
        'aria-pressed': String(ls.key === 'all')
      }, ls.dot ? el('span', { className: 'dot ' + ls.dot, 'aria-hidden': 'true' }) : null, ls.label);
      btn.addEventListener('click', function () {
        stopAutoTour();
        setPatternLens(ls.key);
      });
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

    // Compact Storylines bar
    var storyPills = el('div', { className: 'sky-story-pills' });
    var storyPillBtns = {};
    var autoBtn = el('button', { type: 'button', className: 'sky-story-auto', 'aria-pressed': 'false', text: 'Auto-tour' });
    var storyCaption = el('p', { className: 'sky-story-caption', text: 'Pick a guided storyline or click any star, product planet, or finding.' });
    var storySteps = el('div', { className: 'sky-story-steps' });

    function stopAutoTour() {
      state.autoTour = false;
      autoBtn.setAttribute('aria-pressed', 'false');
      autoBtn.textContent = 'Auto-tour';
      if (tourTimer) { clearInterval(tourTimer); tourTimer = null; }
    }

    function ensureVisibleForNode(nodeId) {
      var n = graph.nodeMap[nodeId];
      if (n && n.kind === 'case' && n.cohort !== 'core54' && !state.showAllThreads) {
        state.showAllThreads = true;
        allToggleBtn.setAttribute('aria-pressed', 'true');
        allToggleBtn.textContent = 'Showing all 225';
        syncCountsAndSelect();
      }
    }

    function renderStoryBar() {
      var story = (corpus.storylines || []).find(function (s) { return s.id === state.activeStoryId; });
      Object.keys(storyPillBtns).forEach(function (sid) {
        storyPillBtns[sid].setAttribute('aria-pressed', String(sid === state.activeStoryId));
      });
      storySteps.replaceChildren();
      if (!story) {
        storyCaption.textContent = 'Pick a guided storyline or click any star, product planet, or finding.';
        return;
      }
      var curStep = story.steps && story.steps[state.storyStepIdx];
      storyCaption.textContent = (curStep && curStep.caption) || story.subtitle || '';
      (story.steps || []).forEach(function (st, idx) {
        var b = el('button', {
          type: 'button',
          'aria-current': idx === state.storyStepIdx ? 'step' : null
        }, el('span', { className: 'sky-step-badge', text: String(idx + 1) }), st.label);
        b.addEventListener('click', function () {
          stopAutoTour();
          state.storyStepIdx = idx;
          ensureVisibleForNode(st.nodeId);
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
          if (s.id === 'blind-spot-audit' && !state.showAllThreads) {
            state.showAllThreads = true;
            allToggleBtn.setAttribute('aria-pressed', 'true');
            allToggleBtn.textContent = 'Showing all 225';
            syncCountsAndSelect();
          }
          var first = s.steps && s.steps[0];
          if (first) {
            ensureVisibleForNode(first.nodeId);
            selectNode(first.nodeId, true);
          }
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
      ensureVisibleForNode(story.steps[state.storyStepIdx].nodeId);
      selectNode(story.steps[state.storyStepIdx].nodeId, true);
      renderStoryBar();
      tourTimer = setInterval(function () {
        var cur = (corpus.storylines || []).find(function (s) { return s.id === state.activeStoryId; });
        if (!cur || !cur.steps || !cur.steps.length) { stopAutoTour(); return; }
        state.storyStepIdx = (state.storyStepIdx + 1) % cur.steps.length;
        ensureVisibleForNode(cur.steps[state.storyStepIdx].nodeId);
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

    // Canvas Stage + Clean Single Toolbar
    var canvas = el('canvas', {
      id: 'sky-canvas',
      tabindex: '0',
      role: 'img',
      'aria-label': 'Interactive constellation of 4 Zebra documentation patterns, 8 product families, 9 live fixes, and studied developer forum threads.'
    });
    var canvasBadge = el('span', { className: 'sky-canvas-badge', text: window.innerWidth < 520 ? 'Drag · Zoom · Tap node' : 'Drag to pan · Zoom in for live disagreements & thread titles · Click any node' });
    var skyWindow = el('div', { className: 'sky-window' }, canvas, canvasBadge);

    var pauseBtn = el('button', { type: 'button', text: state.paused ? 'Play' : 'Pause', 'aria-pressed': String(state.paused) });
    var zoomOutBtn = el('button', { type: 'button', text: '−', 'aria-label': 'Zoom out' });
    var zoomLbl = el('span', { className: 'sky-zoom-label', text: '100%' });
    var zoomInBtn = el('button', { type: 'button', text: '+', 'aria-label': 'Zoom in' });
    var allToggleBtn = el('button', { type: 'button', className: 'sky-theater', 'aria-pressed': 'false', text: 'Show all 225 threads' });
    var inspectorToggleBtn = el('button', { type: 'button', 'aria-pressed': 'false', text: 'Hide panel' });
    var resetBtn = el('button', { type: 'button', text: 'Reset' });
    var theaterBtn = el('button', { type: 'button', className: 'sky-theater', 'aria-pressed': 'false', text: 'Full view' });
    var toolbar = el('div', { className: 'sky-tools' }, pauseBtn, zoomOutBtn, zoomLbl, zoomInBtn, allToggleBtn, inspectorToggleBtn, resetBtn, theaterBtn);

    var stage = el('div', { className: 'sky-stage' }, storyBar, skyWindow, toolbar);

    // Right-Rail Docked Inspector
    var jumpSelect = el('select', { id: 'sky-jump', className: 'sky-jump', 'aria-label': 'Jump to any pattern, product, finding, or case' });
    jumpSelect.addEventListener('change', function () {
      stopAutoTour();
      if (jumpSelect.value) selectNode(jumpSelect.value, false);
    });

    var legend = el('details', { className: 'sky-key' },
      el('summary', { text: 'Map legend' }),
      el('div', { className: 'sky-key-grid' },
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-star' }), 'Writer pattern'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-planet' }), 'Zebra product'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-finding' }), 'Live disagreement'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-ok' }), 'Live 200 guide'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-warn' }), 'Archived redirect'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-danger' }), 'Broken link (404)')
      )
    );

    var detailsBox = el('div', { className: 'sky-details', id: 'sky-inspector-details', 'aria-live': 'polite' });
    var inspector = el('aside', { className: 'sky-inspector', 'aria-label': 'Selected node details' },
      el('div', { className: 'sky-inspector-head' },
        el('h3', { text: 'Node Inspector' }),
        el('small', { text: 'Verified Dec 25' })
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
      allToggleBtn.textContent = state.showAllThreads ? 'Showing all 225' : 'Show all 225 threads';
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
        if (n.cohort === 'core54') return true;
        if (n.cohort === 'historicalSO') return false;
        return state.showAllThreads;
      }
      return true;
    }

    function isNodeDimmed(n) {
      if (state.patternLens === 'all') return false;
      if (n.kind === 'pattern') return n.patternKey !== state.patternLens;
      if (n.kind === 'product') return false;
      if (n.kind === 'finding') return n.patternKey !== state.patternLens;
      return n.patternKey !== state.patternLens;
    }

    function syncCountsAndSelect() {
      var visUrls = 0;
      graph.nodes.forEach(function (n) {
        if (n.kind === 'case' && isNodeVisible(n) && !n.raw.redactedNoUrl && n.cohort !== 'historicalSO') {
          visUrls++;
        }
      });
      countPill.textContent = state.showAllThreads
        ? ('4 patterns · 8 products · ' + visUrls + ' Zebra threads')
        : '4 patterns · 8 products · 54 deep-reviewed';

      var curVal = state.selectedId;
      jumpSelect.replaceChildren();
      var groups = [
        { label: 'Recurring Patterns (4)', items: graph.nodes.filter(function (n) { return n.kind === 'pattern'; }) },
        { label: 'Confirmed Live Disagreements', items: graph.nodes.filter(function (n) { return n.kind === 'finding'; }) },
        { label: 'Zebra Products (8)', items: graph.nodes.filter(function (n) { return n.kind === 'product'; }) },
        { label: 'Studied Forum Threads (' + visUrls + ')', items: graph.nodes.filter(function (n) { return n.kind === 'case' && isNodeVisible(n); }) }
      ];
      groups.forEach(function (g) {
        var og = el('optgroup', { label: g.label });
        g.items.forEach(function (item) {
          og.appendChild(el('option', { value: item.id, text: item.fullTitle.length > 44 ? item.fullTitle.slice(0, 42) + '…' : item.fullTitle }));
        });
        jumpSelect.appendChild(og);
      });
      if (graph.nodeMap[curVal] && isNodeVisible(graph.nodeMap[curVal])) jumpSelect.value = curVal;
    }

    function renderInspector() {
      var n = graph.nodeMap[state.selectedId] || graph.nodeMap['pattern:clarity'];
      detailsBox.replaceChildren();
      if (!n) return;

      var metaRow = el('div', { className: 'sky-meta-row' });
      var kindLabel = n.kind === 'pattern' ? 'Writer pattern' : n.kind === 'product' ? 'Zebra product' : n.kind === 'finding' ? 'Confirmed disagreement' : 'Developer question';
      metaRow.appendChild(el('span', { className: 'pill is-accent', text: kindLabel }));
      if (n.kind === 'case') {
        metaRow.appendChild(el('span', { className: 'pill is-neutral', text: OUTCOME_LABEL[n.raw.outcome] || n.raw.outcome }));
        metaRow.appendChild(el('span', { className: 'pill ' + n.lh.cls, text: n.lh.label }));
      } else if (n.kind === 'finding' && n.raw && n.raw.engConfirmNeeded) {
        metaRow.appendChild(el('span', { className: 'pill is-warn', text: 'Eng check needed' }));
      } else if (n.kind === 'pattern') {
        metaRow.appendChild(el('span', { className: 'pill is-ok', text: n.raw.total + ' of 54 cases' }));
      }

      detailsBox.appendChild(metaRow);
      detailsBox.appendChild(el('h4', { className: 'sky-node-title', text: n.fullTitle }));
      detailsBox.appendChild(el('p', { className: 'sky-node-sub', text: n.subtitle }));
      detailsBox.appendChild(el('p', { className: 'sky-node-summary', text: n.summary }));

      if (n.kind === 'pattern' && n.raw.writerCheck) {
        detailsBox.appendChild(el('p', { className: 'sky-node-summary' },
          el('strong', { text: 'Pre-release habit: ' }),
          n.raw.writerCheck
        ));
      }

      if (n.kind === 'pattern' && n.raw.leaveAloneExample) {
        var la = n.raw.leaveAloneExample;
        if (typeof la === 'object') {
          detailsBox.appendChild(el('p', { className: 'leave-alone' },
            el('strong', { text: 'When NOT to edit: ' }),
            la.title && isSafeUrl(la.url)
              ? el('a', { href: la.url, target: '_blank', rel: 'noopener noreferrer', text: la.title })
              : (la.title ? el('strong', { text: la.title }) : null),
            la.title ? ' — ' : null,
            la.why || ''
          ));
        }
      }

      var actions = el('div', { className: 'sky-actions' });
      if (n.kind === 'pattern') {
        var filterBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Explore ' + n.raw.total + ' cases →' });
        filterBtn.addEventListener('click', function () {
          if (opts.onFilterCasesByPattern) opts.onFilterCasesByPattern(n.patternKey);
        });
        actions.appendChild(filterBtn);
      } else if (n.kind === 'finding') {
        var jBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Inspect 3-Way Diff →' });
        jBtn.addEventListener('click', function () {
          if (opts.onJumpToDiff) opts.onJumpToDiff(n.id);
        });
        actions.appendChild(jBtn);
      } else if (n.kind === 'case') {
        if (n.raw.replyDraft) {
          var cpBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy Cited Reply' });
          cpBtn.addEventListener('click', function () {
            if (opts.onCopyReply) opts.onCopyReply(n.raw);
          });
          actions.appendChild(cpBtn);
        }
        if (isSafeUrl(n.raw.revisionUrl)) {
          actions.appendChild(el('a', { className: 'btn-secondary btn-sm', href: n.raw.revisionUrl, text: 'Open Diff' }));
        }
        if (isSafeUrl(n.raw.docsUrl)) {
          actions.appendChild(el('a', { className: 'btn-secondary btn-sm', href: n.raw.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'TechDocs ↗' }));
        }
        if (n.raw.screenshots && (isSafeUrl(n.raw.screenshots.forumReading) || isSafeUrl(n.raw.screenshots.docsReading))) {
          var lbBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'Screenshots' });
          lbBtn.addEventListener('click', function () {
            if (opts.onOpenLightbox) opts.onOpenLightbox(n.raw);
          });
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
        neighbors.slice(0, 7).forEach(function (nb) {
          var nbBtn = el('button', { type: 'button', className: 'sky-neighbor-btn' },
            el('span', { text: nb.fullTitle.length > 42 ? nb.fullTitle.slice(0, 40) + '…' : nb.fullTitle }),
            el('span', { className: 'mono', text: '→' })
          );
          nbBtn.addEventListener('click', function () {
            stopAutoTour();
            selectNode(nb.id, false);
          });
          detailsBox.appendChild(nbBtn);
        });
      }

      if (n.kind === 'case') {
        detailsBox.appendChild(el('p', { className: 'sky-node-hash', text: (COHORT_HUMAN[n.cohort] || n.cohort) + ' · Public forum thread' }));
      } else if (n.kind === 'finding') {
        detailsBox.appendChild(el('p', { className: 'sky-node-hash', text: 'Re-checked live on techdocs.zebra.com (Dec 25, 2026) · 0 Zebra-approved edits' }));
      }
    }

    function nodePos(n) {
      var drift = n.orbitSpeed * state.time;
      var angle = Math.atan2(n.baseY, n.baseX) + drift;
      var r = Math.hypot(n.baseX, n.baseY);
      return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
    }

    function worldToScreen(wx, wy, w, h) {
      var narrow = w < 520;
      var maxExtentX = state.showAllThreads ? (narrow ? 880 : 815) : (narrow ? 760 : 700);
      var maxExtentY = state.showAllThreads ? 690 : 570;
      var topLift = state.showAllThreads ? 40 : 28;
      var baseScale = Math.min(w / maxExtentX, (h - topLift) / maxExtentY);
      var s = baseScale * state.zoom;
      return {
        x: w * 0.5 + (wx + state.panX) * s,
        y: (h - topLift) * 0.5 + (wy * state.tilt + state.panY) * s,
        s: s
      };
    }

    function resize() {
      var rect = skyWindow.getBoundingClientRect();
      var w = Math.max(300, Math.round(rect.width));
      var h = Math.max(260, Math.round(rect.height));
      canvasBadge.textContent = w < 520 ? 'Drag · Zoom · Tap node' : 'Drag to pan · Zoom in for live disagreements & thread titles · Click any node';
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

      // Calm Sunlit Paper radial backdrop
      var grad = ctx.createRadialGradient(w * 0.5, h * 0.48, 24, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
      grad.addColorStop(0, pal.bgA);
      grad.addColorStop(0.74, pal.bgB);
      grad.addColorStop(1, pal.bgC);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      var center = worldToScreen(0, 0, w, h);
      var s = center.s;

      // Subtle 3D-tilted elliptical paper orbits (matching 1235357.github.io)
      ctx.strokeStyle = pal.orbit;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      var orbitRadii = state.showAllThreads ? [118, 196, 272, 348] : [118, 196, 272];
      orbitRadii.forEach(function (r) {
        ctx.beginPath();
        ctx.ellipse(center.x, center.y, r * s, r * s * state.tilt, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Compute visible positions & node radii
      var posMap = Object.create(null);
      var radiusMap = Object.create(null);
      graph.nodes.forEach(function (n) {
        if (!isNodeVisible(n)) return;
        var wp = nodePos(n);
        var sp = worldToScreen(wp.x, wp.y, w, h);
        posMap[n.id] = { x: sp.x, y: sp.y, wx: wp.x, wy: wp.y };
        radiusMap[n.id] = Math.max(3.2, n.radius * Math.min(1.32, Math.max(0.76, s * 1.15)));
      });

      var activeStory = (corpus.storylines || []).find(function (st) { return st.id === state.activeStoryId; });
      var storyNodeSet = Object.create(null);
      if (activeStory && activeStory.steps) {
        activeStory.steps.forEach(function (st) { storyNodeSet[st.nodeId] = true; });
      }

      // Faint structural edges (highlight selected/hovered connections)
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
        if (hot) {
          ctx.strokeStyle = pal.accent;
          ctx.globalAlpha = 0.52;
          ctx.lineWidth = 1.5;
        } else {
          ctx.strokeStyle = pal.line;
          ctx.globalAlpha = isNodeDimmed(graph.nodeMap[e.from]) ? 0.06 : 0.24;
          ctx.lineWidth = 0.75;
        }
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      // Active storyline curved path arcs
      if (activeStory && activeStory.steps && activeStory.steps.length > 1) {
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        for (var si = 0; si < activeStory.steps.length - 1; si++) {
          var a = posMap[activeStory.steps[si].nodeId];
          var b = posMap[activeStory.steps[si + 1].nodeId];
          if (!a || !b) continue;
          var mx = (a.x + b.x) * 0.5 + (b.y - a.y) * 0.09;
          var my = (a.y + b.y) * 0.5 - (b.x - a.x) * 0.09;
          ctx.globalAlpha = si < state.storyStepIdx ? 0.92 : 0.45;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(mx, my, b.x, b.y);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      // Draw nodes back-to-front by kind + vertical depth
      var drawOrder = { case: 1, product: 2, finding: 3, pattern: 4 };
      var sortedNodes = graph.nodes.filter(isNodeVisible).sort(function (a, b) {
        return (drawOrder[a.kind] - drawOrder[b.kind]) || (posMap[a.id].y - posMap[b.id].y);
      });

      // Collect obstacle circles (every star, product planet, and finding diamond so pills NEVER cover icons/numbers!)
      var obstacles = [];
      sortedNodes.forEach(function (n) {
        var sp = posMap[n.id];
        var r = radiusMap[n.id];
        if (n.kind === 'pattern' || n.kind === 'product' || n.kind === 'finding') {
          obstacles.push({ id: n.id, cx: sp.x, cy: sp.y, r: r + (n.kind === 'pattern' ? 5 : 3) });
        }
      });

      sortedNodes.forEach(function (n) {
        var sp = posMap[n.id];
        var r = radiusMap[n.id];
        var dimmed = isNodeDimmed(n);
        var isSel = n.id === state.selectedId;
        var isHov = n.id === state.hoverId;

        ctx.save();
        ctx.globalAlpha = dimmed ? 0.16 : 1;

        // Soft paper drop shadow for stars and planets
        if (n.kind === 'pattern' || n.kind === 'product') {
          ctx.beginPath();
          ctx.arc(sp.x + 2, sp.y + 3, r, 0, Math.PI * 2);
          ctx.fillStyle = pal.isDark ? 'rgba(0,0,0,0.32)' : 'rgba(18,20,23,0.09)';
          ctx.fill();
        }

        if (isSel || isHov) {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r + 6.5, 0, Math.PI * 2);
          ctx.fillStyle = pal.accent;
          ctx.globalAlpha = dimmed ? 0.12 : (isSel ? 0.18 : 0.12);
          ctx.fill();
          ctx.globalAlpha = dimmed ? 0.16 : 1;
        }

        if (n.kind === 'pattern') {
          var pc = pal.patterns[n.patternKey] || pal.accent;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          ctx.fillStyle = pc;
          ctx.fill();
          ctx.lineWidth = isSel ? 2.8 : 1.6;
          ctx.strokeStyle = pal.elevated;
          ctx.stroke();

          ctx.font = '600 ' + Math.round(Math.max(11, Math.min(13.5, r * 0.56))) + 'px "Atkinson Hyperlegible Mono", monospace';
          ctx.fillStyle = pal.isDark ? '#121417' : '#fffefa';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(n.raw.total), sp.x, sp.y + 0.5);
        } else if (n.kind === 'product') {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          ctx.fillStyle = pal.elevated;
          ctx.fill();
          ctx.lineWidth = isSel ? 2.6 : 1.5;
          ctx.strokeStyle = isSel ? pal.accent : pal.muted;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r * 0.36, 0, Math.PI * 2);
          ctx.fillStyle = isSel ? pal.accent : pal.muted;
          ctx.fill();
        } else if (n.kind === 'finding') {
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = pal.patterns[n.patternKey] || pal.accent;
          ctx.strokeStyle = pal.elevated;
          ctx.lineWidth = isSel ? 2.4 : 1.25;
          ctx.beginPath();
          ctx.rect(-r * 0.84, -r * 0.84, r * 1.68, r * 1.68);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          if (n.pinText) {
            ctx.font = '700 8.5px "Atkinson Hyperlegible Mono", monospace';
            ctx.fillStyle = pal.isDark ? '#121417' : '#fffefa';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(n.pinText, sp.x, sp.y + 0.5);
          }
        } else {
          var fill = n.patternKey ? (pal.patterns[n.patternKey] || pal.muted) : pal.muted;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          if (n.ring === 'danger') {
            ctx.fillStyle = pal.elevated;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = pal.danger;
            ctx.stroke();
          } else if (n.ring === 'warn') {
            ctx.fillStyle = pal.elevated;
            ctx.fill();
            ctx.lineWidth = 1.7;
            ctx.strokeStyle = pal.warn;
            ctx.stroke();
          } else {
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.lineWidth = isSel ? 2 : 0.7;
            ctx.strokeStyle = isSel ? pal.ink : pal.elevated;
            ctx.stroke();
          }
        }
        ctx.restore();
      });

      // 3-Tier Semantic Zoom LOD + Multi-Pass Collision-Aware Pill Solver (Zero Overlap!)
      var labelJobs = [];
      var midZoom = state.zoom >= 1.28;
      var deepZoom = state.zoom >= 1.85;
      var deepCaseLabels = 0;

      sortedNodes.forEach(function (n) {
        var sp = posMap[n.id];
        var r = radiusMap[n.id];
        var isSel = n.id === state.selectedId;
        var isHov = n.id === state.hoverId;
        var isStory = !!storyNodeSet[n.id];
        var dimmed = isNodeDimmed(n);

        if (n.kind === 'pattern') {
          labelJobs.push({
            id: n.id, prio: isSel ? 0 : 1, cx: sp.x, cy: sp.y, r: r,
            text: n.label, font: '600 12px "Newsreader", Georgia, serif',
            padX: 7, padY: 3, lineH: 13, color: pal.ink,
            border: isSel ? pal.accent : pal.line, bgAlpha: 0.96, dimmed: dimmed, mustShow: true
          });
        } else if (n.kind === 'product') {
          labelJobs.push({
            id: n.id, prio: isSel ? 0 : 2, cx: sp.x, cy: sp.y, r: r,
            text: n.label, font: '600 10.5px "Atkinson Hyperlegible Next", system-ui, sans-serif',
            padX: 6, padY: 2.5, lineH: 12, color: pal.ink,
            border: isSel ? pal.accent : pal.line, bgAlpha: 0.94, dimmed: dimmed, mustShow: w >= 420
          });
        } else if (n.kind === 'finding' && (isSel || isHov || isStory || midZoom)) {
          labelJobs.push({
            id: n.id, prio: (isSel || isHov) ? 0 : 3, cx: sp.x, cy: sp.y, r: r,
            text: n.label, font: '600 10px "Atkinson Hyperlegible Mono", monospace',
            padX: 6, padY: 2.5, lineH: 11.5, color: pal.accent,
            border: pal.accent, bgAlpha: 0.96, dimmed: dimmed, mustShow: isSel || isHov
          });
        } else if (n.kind === 'case' && (isSel || isHov || (deepZoom && deepCaseLabels < 10))) {
          deepCaseLabels++;
          labelJobs.push({
            id: n.id, prio: (isSel || isHov) ? 0 : 4, cx: sp.x, cy: sp.y, r: r,
            text: n.label, font: '500 10px "Atkinson Hyperlegible Next", system-ui, sans-serif',
            padX: 5.5, padY: 2, lineH: 11.5, color: pal.ink,
            border: pal.line, bgAlpha: 0.95, dimmed: dimmed, mustShow: isSel || isHov
          });
        }
      });

      labelJobs.sort(function (a, b) { return a.prio - b.prio; });

      var placedRects = [];
      var placedDraws = [];
      var edgePad = 8;
      var bottomReserved = 46;

      labelJobs.forEach(function (job) {
        ctx.font = job.font;
        var tw = ctx.measureText(job.text).width;
        var bw = Math.ceil(tw + job.padX * 2);
        var bh = Math.ceil(job.lineH + job.padY * 2);

        // Build outward-first compass angles around the node
        var outAng = Math.atan2(job.cy - center.y, job.cx - center.x);
        var angleOffsets = [0, 0.35, -0.35, 0.72, -0.72, 1.15, -1.15, 1.57, -1.57, 2.2, -2.2, Math.PI];
        var ringsDist = [job.r + 12, job.r + 24, job.r + 38];

        var bestRect = null;
        var bestDist = 0;

        for (var rd = 0; rd < ringsDist.length && !bestRect; rd++) {
          var dist = ringsDist[rd];
          for (var ai = 0; ai < angleOffsets.length; ai++) {
            var ang = outAng + angleOffsets[ai];
            var anchorX = job.cx + Math.cos(ang) * dist;
            var anchorY = job.cy + Math.sin(ang) * dist;
            var rx = anchorX - bw * 0.5 + Math.cos(ang) * (bw * 0.28);
            var ry = anchorY - bh * 0.5 + Math.sin(ang) * (bh * 0.25);

            // Clamp inside canvas bounds
            rx = Math.max(edgePad, Math.min(w - bw - edgePad, rx));
            ry = Math.max(edgePad, Math.min(h - bh - bottomReserved, ry));
            var cand = { x: rx, y: ry, w: bw, h: bh, id: job.id, text: job.text };

            var hitLabel = false;
            for (var pi = 0; pi < placedRects.length; pi++) {
              if (rectsOverlap(cand, placedRects[pi], 5)) { hitLabel = true; break; }
            }
            if (hitLabel) continue;

            var hitDisk = false;
            for (var oi = 0; oi < obstacles.length; oi++) {
              var ob = obstacles[oi];
              if (rectHitsCircle(cand, ob.cx, ob.cy, ob.r, ob.id === job.id ? 2 : 3)) {
                hitDisk = true;
                break;
              }
            }
            if (hitDisk) continue;

            bestRect = cand;
            bestDist = dist;
            break;
          }
        }

        if (!bestRect) return;
        placedRects.push(bestRect);
        placedDraws.push({ job: job, rect: bestRect, needsLeader: bestDist > job.r + 16 });
      });

      // Pass A: draw subtle dashed leader hairlines first
      placedDraws.forEach(function (d) {
        if (!d.needsLeader) return;
        var mx = d.rect.x + d.rect.w * 0.5;
        var my = d.rect.y + d.rect.h * 0.5;
        ctx.save();
        ctx.strokeStyle = pal.muted;
        ctx.globalAlpha = d.job.dimmed ? 0.14 : 0.45;
        ctx.lineWidth = 0.9;
        ctx.setLineDash([2.5, 3]);
        ctx.beginPath();
        ctx.moveTo(d.job.cx, d.job.cy);
        ctx.lineTo(mx, my);
        ctx.stroke();
        ctx.restore();
      });

      // Pass B: draw crisp opaque rounded pill labels on top
      placedDraws.forEach(function (d) {
        var r = d.rect;
        var job = d.job;
        ctx.save();
        ctx.fillStyle = pal.elevated;
        ctx.globalAlpha = job.bgAlpha;
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, 5);
        ctx.fill();
        if (job.border) {
          ctx.globalAlpha = job.dimmed ? 0.25 : 0.72;
          ctx.strokeStyle = job.border;
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
        ctx.globalAlpha = job.dimmed ? 0.28 : 1;
        ctx.font = job.font;
        ctx.fillStyle = job.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(job.text, r.x + r.w * 0.5, r.y + r.h * 0.5 + 0.5);
        ctx.restore();
      });

      state.lastPlacedLabels = placedRects;
      state.lastObstacles = obstacles;

      // Clean hover tooltip for case dots without clutter
      if (state.hoverId && posMap[state.hoverId]) {
        var hn = graph.nodeMap[state.hoverId];
        var hp = posMap[state.hoverId];
        var tipText = hn.fullTitle.length > 48 ? hn.fullTitle.slice(0, 46) + '…' : hn.fullTitle;
        var tipSub = hn.subtitle || '';
        ctx.font = '600 12px "Atkinson Hyperlegible Next", sans-serif';
        var tipW = Math.max(ctx.measureText(tipText).width, 110);
        ctx.font = '500 10px "Atkinson Hyperlegible Mono", monospace';
        tipW = Math.max(tipW, ctx.measureText(tipSub).width) + 20;
        var tipH = tipSub ? 40 : 24;
        var tx = Math.max(10, Math.min(w - tipW - 10, hp.x - tipW * 0.5));
        var ty = hp.y - tipH - 16;
        if (ty < 10) ty = hp.y + 18;
        ctx.fillStyle = pal.isDark ? '#eceae4' : '#121417';
        ctx.beginPath();
        ctx.roundRect(tx, ty, tipW, tipH, 6);
        ctx.fill();
        ctx.fillStyle = pal.isDark ? '#121417' : '#fffefa';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = '600 12px "Atkinson Hyperlegible Next", sans-serif';
        ctx.fillText(tipText, tx + 10, ty + 6);
        if (tipSub) {
          ctx.font = '500 10px "Atkinson Hyperlegible Mono", monospace';
          ctx.globalAlpha = 0.78;
          ctx.fillText(tipSub, tx + 10, ty + 23);
          ctx.globalAlpha = 1;
        }
      }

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
        var hitR = Math.max(12, n.radius * sp.s * 1.3 + 4);
        if (dist <= hitR && dist < bestDist) {
          bestDist = dist;
          best = n;
        }
      });
      return best;
    }

    function selectNode(id, centerOn) {
      if (!graph.nodeMap[id]) return;
      ensureVisibleForNode(id);
      state.selectedId = id;
      jumpSelect.value = id;
      if (centerOn) {
        var wp = nodePos(graph.nodeMap[id]);
        state.panX = -wp.x * 0.42;
        state.panY = -wp.y * state.tilt * 0.42;
      }
      renderInspector();
      draw();
    }

    function setPatternLens(patternKey) {
      state.patternLens = patternKey || 'all';
      Object.keys(lensButtons).forEach(function (k) {
        lensButtons[k].setAttribute('aria-pressed', String(k === state.patternLens));
      });
      draw();
    }

    function setZoom(z) {
      state.zoom = Math.max(0.68, Math.min(2.8, z));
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
      var sx = ev.clientX - rect.left;
      var sy = ev.clientY - rect.top;
      if (state.dragging) {
        var dx = ev.clientX - state.dragStartX;
        var dy = ev.clientY - state.dragStartY;
        if (Math.hypot(dx, dy) > 4) state.dragMoved = true;
        var baseScale = Math.min(rect.width / 680, rect.height / 540);
        var s = baseScale * state.zoom;
        state.panX = state.panStartX + dx / s;
        state.panY = state.panStartY + dy / s;
        draw();
        return;
      }
      var hit = pickNode(sx, sy);
      var newHover = hit ? hit.id : null;
      if (newHover !== state.hoverId) {
        state.hoverId = newHover;
        canvas.setAttribute('data-hover', newHover ? '1' : '0');
        draw();
      }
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
    canvas.addEventListener('pointerleave', function () {
      state.hoverId = null;
      draw();
    });
    canvas.addEventListener('wheel', function (ev) {
      if (!state.theater && !ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      var delta = ev.deltaY > 0 ? 0.9 : 1.11;
      setZoom(state.zoom * delta);
    }, { passive: false });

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
      state.panX = 0;
      state.panY = 0;
      state.activeStoryId = null;
      setPatternLens('all');
      renderStoryBar();
      setZoom(1);
    });
    function toggleTheater(force) {
      state.theater = typeof force === 'boolean' ? force : !state.theater;
      container.classList.toggle('is-theater', state.theater);
      document.documentElement.classList.toggle('has-theater', state.theater);
      theaterBtn.setAttribute('aria-pressed', String(state.theater));
      theaterBtn.textContent = state.theater ? 'Exit full' : 'Full view';
      setTimeout(resize, 30);
    }
    theaterBtn.addEventListener('click', function () { toggleTheater(); });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && state.theater) toggleTheater(false);
    });

    function tick(ts) {
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (!state.paused && !container.closest('[hidden]')) {
        state.time += dt;
        draw();
      }
      rafId = requestAnimationFrame(tick);
    }

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(resize).observe(skyWindow);
    } else {
      window.addEventListener('resize', resize);
    }

    syncCountsAndSelect();
    renderStoryBar();
    renderInspector();
    resize();
    rafId = requestAnimationFrame(tick);

    var api = {
      selectNode: function (id) { selectNode(id, true); },
      setPatternLens: setPatternLens,
      resize: resize,
      refreshTheme: function () { state.palette = readPalette(); draw(); },
      getDebugSnapshot: function () {
        return {
          labels: state.lastPlacedLabels.slice(),
          obstacles: state.lastObstacles.slice(),
          zoom: state.zoom,
          showAllThreads: state.showAllThreads
        };
      },
      destroy: function () { stopAutoTour(); if (rafId) cancelAnimationFrame(rafId); }
    };
    root.__zebraUniverseDebug = api.getDebugSnapshot;
    return api;
  }

  root.ZebraKnowledgeUniverse = { mount: mount };
})(window);
