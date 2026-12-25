/* Zebra TechDocs Knowledge Universe (Canvas 2D + Docked Inspector)
 * Crafted in the Sunlit Paper 2.0 grammar: calm paper orbits, mineral accents,
 * 4 Pattern Stars -> 8 Product Planets -> Live Findings -> Core 54 (+ toggleable cohorts).
 * Zero innerHTML, zero inline styles, zero fake edges.
 */
(function (root) {
  'use strict';

  var NS_SVG = 'http://www.w3.org/2000/svg';

  var PRODUCT_GROUPS = [
    { key: 'DataWedge', label: 'DataWedge', match: ['DataWedge', 'Notify', 'Import Config', 'SET_CONFIG', 'Scanner Input Plug-in', 'Soft Scan Trigger'] },
    { key: 'EMDK', label: 'EMDK / Xamarin', match: ['EMDK', 'EMDK (Xamarin/MAUI)'] },
    { key: 'StageNow', label: 'StageNow', match: ['StageNow'] },
    { key: 'Enterprise Browser', label: 'Enterprise Browser', match: ['Enterprise Browser'] },
    { key: 'EHS', label: 'EHS', match: ['EHS'] },
    { key: 'RFID', label: 'RFID', match: ['RFID'] },
    { key: 'MX', label: 'MX', match: ['MX'] },
    { key: 'OEMinfo', label: 'OEMinfo / Config', match: ['OEMinfo', 'OEMConfig'] }
  ];

  var OUTCOME_LABEL = {
    candidate_edit: 'Candidate edit',
    keep_guide: 'Keep guide (reply ready)',
    needs_evidence: 'Needs more evidence',
    draft_note_fix: 'Draft note correction',
    direct_scoped: 'Direct scoped reply',
    conditional: 'Conditional',
    hold: 'Hold (facts needed)',
    excluded: 'Excluded (off-scope)',
    unresolved: 'Unresolved',
    clarify: 'Clarify scope',
    no_change: 'No change (control)',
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
      orbit: v('--canvas-orbit', isDark ? 'rgba(236,234,228,0.12)' : 'rgba(18,20,23,0.11)'),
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

  function linkHealthMeta(lh, redacted) {
    if (redacted) return { label: 'Redacted · no URL', cls: 'is-neutral', ring: 'redacted' };
    if (!lh || typeof lh !== 'object') return { label: 'Not checked Dec 11', cls: 'is-neutral', ring: 'unchecked' };
    if (lh.docsHttp === 404) return { label: 'Docs HTTP 404', cls: 'is-danger', ring: 'danger' };
    if (lh.anchorStatus === 'not_found') return { label: 'Broken #anchor', cls: 'is-warn', ring: 'warn' };
    if (lh.docsHttp === 200 && lh.forumHttp === 403) return { label: 'Docs 200 · Forum 403 Archive', cls: 'is-ok', ring: 'ok' };
    if (lh.docsHttp === 200) return { label: 'Docs HTTP 200', cls: 'is-ok', ring: 'ok' };
    if (lh.forumHttp === 403) return { label: 'Forum 403 Archive', cls: 'is-warn', ring: 'warn' };
    return { label: 'Archive snapshot', cls: 'is-neutral', ring: 'unchecked' };
  }

  function buildGraph(corpus) {
    var nodes = [];
    var nodeMap = Object.create(null);
    var edges = [];

    function addNode(n) {
      nodes.push(n);
      nodeMap[n.id] = n;
    }

    // 4 Pattern Stars orbiting calm central ring (radius ~98)
    var patternOrder = ['verification', 'scope', 'findability', 'clarity'];
    var patternsById = Object.create(null);
    corpus.patterns.forEach(function (p) { patternsById[p.key] = p; });
    patternOrder.forEach(function (key, idx) {
      var p = patternsById[key];
      if (!p) return;
      var angle = -Math.PI * 0.72 + idx * (Math.PI / 2);
      var r = 98;
      addNode({
        id: 'pattern:' + key,
        kind: 'pattern',
        patternKey: key,
        label: p.shortName || p.name,
        fullTitle: p.name,
        subtitle: p.total + ' core cases · Writer check star',
        summary: p.definition,
        baseX: Math.cos(angle) * r,
        baseY: Math.sin(angle) * r,
        radius: 17 + Math.sqrt(p.total) * 1.4,
        orbitR: r,
        orbitAngle: angle,
        orbitSpeed: 0.016,
        visibleDefault: true,
        raw: p
      });
    });

    // 8 Product Planets (radius ~232, evenly spaced starting top-left-shifted for airy balance)
    var productRingR = 232;
    PRODUCT_GROUPS.forEach(function (pg, idx) {
      var angle = -Math.PI / 2 + (idx / PRODUCT_GROUPS.length) * Math.PI * 2;
      addNode({
        id: 'product:' + pg.key,
        kind: 'product',
        productGroup: pg.key,
        label: pg.label,
        fullTitle: pg.label,
        subtitle: 'Zebra product family',
        summary: 'Product cluster connecting analyzed forum threads, recurring patterns, and live TechDocs findings.',
        baseX: Math.cos(angle) * productRingR,
        baseY: Math.sin(angle) * productRingR,
        radius: 11.5,
        orbitR: productRingR,
        orbitAngle: angle,
        orbitSpeed: -0.006,
        visibleDefault: true,
        raw: pg
      });
    });

    // Live Finding + EB Matrix Diamond Hubs (radius ~168, staggered cleanly between stars & planets!)
    var findings = corpus.liveFindings || [];
    findings.forEach(function (lf, idx) {
      var angle = -Math.PI * 0.78 + (idx / findings.length) * Math.PI * 2;
      var r = 168;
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
        radius: lf.affectedCount >= 10 ? 11.5 : 9.2,
        orbitR: r,
        orbitAngle: angle,
        orbitSpeed: 0.009,
        visibleDefault: true,
        raw: lf
      });
      edges.push({ from: lf.id, to: 'pattern:' + pKey, kind: 'pattern' });
      edges.push({ from: lf.id, to: 'product:' + pgKey, kind: 'product' });
      (lf.relatedCaseIds || []).forEach(function (cid) {
        edges.push({ from: lf.id, to: cid, kind: 'related' });
      });
    });

    // Special EB Font Matrix hub node (referenced by Template Multiplier storyline)
    addNode({
      id: 'eb-font-matrix',
      kind: 'finding',
      patternKey: 'clarity',
      productGroup: 'Enterprise Browser',
      label: 'EB Font Matrix',
      fullTitle: 'Enterprise Browser useNativeFonts Matrix (10 Editions)',
      subtitle: 'EB 1.4–5.6 · cross-edition wording check',
      summary: 'All 10 inspected Enterprise Browser editions describe value 1 as "Device font engine" in prose while listing "FreeType font library" in allowed values.',
      baseX: -275,
      baseY: -125,
      radius: 10,
      orbitR: 300,
      orbitAngle: Math.atan2(-125, -275),
      orbitSpeed: 0.005,
      visibleDefault: true,
      raw: { matrix: true, url: '#live-techdocs-audit' }
    });
    edges.push({ from: 'eb-font-matrix', to: 'product:Enterprise Browser', kind: 'product' });
    edges.push({ from: 'eb-font-matrix', to: 'pattern:clarity', kind: 'pattern' });

    // Case Satellites grouped gracefully around their Product Planet (and Pattern side for core54)
    var cohortAngles = Object.create(null);
    var cases = corpus.cases || [];
    cases.forEach(function (c, idx) {
      var pgKey = productGroupKey(c.product);
      var pNode = nodeMap['pattern:' + c.patternKey];
      var prodNode = nodeMap['product:' + pgKey];
      var jitter = deterministicHash(c.id);
      var bucketKey = c.cohort + ':' + (pNode ? c.patternKey : pgKey);
      var k = cohortAngles[bucketKey] || 0;
      cohortAngles[bucketKey] = k + 1;

      var bx = 0;
      var by = 0;
      var radius = 4.6;
      if (c.cohort === 'core54' && prodNode) {
        // Place core 54 in crisp flower halos around their Product Planet, nudged toward their Pattern Star
        var theta = (k * 2.399963) + jitter * 0.45;
        var dist = 24 + Math.sqrt(k + 1) * 10.5;
        var anchorX = pNode ? (prodNode.baseX * 0.78 + pNode.baseX * 0.22) : prodNode.baseX;
        var anchorY = pNode ? (prodNode.baseY * 0.78 + pNode.baseY * 0.22) : prodNode.baseY;
        bx = anchorX + Math.cos(theta) * dist;
        by = anchorY + Math.sin(theta) * dist;
        radius = c.priority ? 7.2 : 5.4;
      } else {
        // Outer cohort ring organized cleanly by product angle so toggling +50/+107 never collides with core
        var ringBase = c.cohort === 'pilot50' ? 286 :
                       c.cohort === 'title107' ? 338 :
                       c.cohort === 'targeted7' ? 308 :
                       c.cohort === 'harness9' ? 268 : 374;
        var prodIdx = 0;
        for (var pIdx = 0; pIdx < PRODUCT_GROUPS.length; pIdx++) {
          if (PRODUCT_GROUPS[pIdx].key === pgKey) { prodIdx = pIdx; break; }
        }
        var spread = (deterministicHash(c.id + ':a') - 0.5) * 0.62;
        var baseAng = -Math.PI / 2 + (prodIdx / PRODUCT_GROUPS.length) * Math.PI * 2 + spread;
        if (c.cohort === 'historicalSO') baseAng = Math.PI * 0.78 + (k - 1) * 0.16;
        var rr = ringBase + (jitter - 0.5) * 28;
        bx = Math.cos(baseAng) * rr;
        by = Math.sin(baseAng) * rr;
        radius = c.cohort === 'historicalSO' ? 5.2 : (c.cohort === 'title107' ? 3.8 : 4.4);
      }

      var lh = linkHealthMeta(c.linkHealth, c.redactedNoUrl);
      addNode({
        id: c.id,
        kind: 'case',
        cohort: c.cohort,
        patternKey: c.patternKey || null,
        productGroup: pgKey,
        label: c.title.length > 34 ? c.title.slice(0, 32) + '…' : c.title,
        fullTitle: c.title,
        subtitle: c.product + (c.edition ? ' · ' + c.edition : ''),
        summary: c.plainCause || c.questionSummary || '',
        ring: lh.ring,
        lh: lh,
        baseX: bx,
        baseY: by,
        radius: radius,
        orbitR: Math.hypot(bx, by),
        orbitAngle: Math.atan2(by, bx),
        orbitSpeed: c.cohort === 'core54' ? 0.004 : 0.0025,
        visibleDefault: c.cohort === 'core54',
        raw: c,
        idx: idx
      });
      if (pNode) edges.push({ from: c.id, to: 'pattern:' + c.patternKey, kind: 'pattern' });
      edges.push({ from: c.id, to: 'product:' + pgKey, kind: 'product' });
    });

    // Keep only edges with valid endpoints
    var validEdges = edges.filter(function (e) { return nodeMap[e.from] && nodeMap[e.to]; });
    return { nodes: nodes, nodeMap: nodeMap, edges: validEdges };
  }

  function mount(opts) {
    var container = opts.root;
    var corpus = opts.corpus;
    if (!container || !corpus) return null;

    var graph = buildGraph(corpus);
    var state = {
      activeCohorts: { core54: true, pilot50: false, title107: false, targeted7: false, harness9: false, historicalSO: false },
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
      time: 0,
      theater: false,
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

    // Build Observatory DOM
    container.replaceChildren();
    var countPill = el('span', { className: 'sky-count', id: 'sky-count-pill', text: '4 patterns · 8 products · 54 shown' });
    var lensWrap = el('div', { className: 'sky-lenses', role: 'group', 'aria-label': 'Filter map by pattern' });
    var lensButtons = {};
    var lensSpecs = [
      { key: 'all', label: 'All' },
      { key: 'verification', label: 'Verification', dot: 'dot-verification' },
      { key: 'scope', label: 'Scope', dot: 'dot-scope' },
      { key: 'findability', label: 'Findability', dot: 'dot-findability' },
      { key: 'clarity', label: 'Clarity', dot: 'dot-clarity' }
    ];
    lensSpecs.forEach(function (ls) {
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

    var cohortWrap = el('div', { className: 'sky-cohorts', role: 'group', 'aria-label': 'Toggle case cohorts on map' });
    var cohortButtons = {};
    (corpus.cohorts || []).forEach(function (ch) {
      var isCore = ch.key === 'core54';
      var btn = el('button', {
        type: 'button',
        className: 'chip-btn is-cohort',
        'aria-pressed': String(!!state.activeCohorts[ch.key]),
        'aria-disabled': isCore ? 'true' : null
      }, ch.label);
      btn.addEventListener('click', function () {
        if (isCore) return;
        stopAutoTour();
        state.activeCohorts[ch.key] = !state.activeCohorts[ch.key];
        btn.setAttribute('aria-pressed', String(state.activeCohorts[ch.key]));
        syncCountsAndSelect();
        renderInspector();
        draw();
      });
      cohortButtons[ch.key] = btn;
      cohortWrap.appendChild(btn);
    });

    var head = el('div', { className: 'sky-head' },
      el('div', { className: 'sky-head-copy' },
        el('h2', { id: 'sky-title', text: 'Knowledge Universe' }),
        countPill
      ),
      lensWrap
    );
    var cohortRow = el('div', { className: 'sky-cohort-row' },
      el('span', { className: 'sky-kicker', text: 'Cohort overlay (Core 54 + 171 net-new URLs + 3 redacted + 3 SO)' }),
      cohortWrap
    );

    // Storyline Bar
    var storyPills = el('div', { className: 'sky-story-pills' });
    var storyPillBtns = {};
    var autoBtn = el('button', { type: 'button', className: 'sky-story-auto', 'aria-pressed': 'false', text: 'Auto-tour' });
    var storyCaption = el('p', { className: 'sky-story-caption', text: 'Select any storyline to trace a real cross-case path, or click any star, planet, or thread.' });
    var storySteps = el('div', { className: 'sky-story-steps' });

    function stopAutoTour() {
      state.autoTour = false;
      autoBtn.setAttribute('aria-pressed', 'false');
      autoBtn.textContent = 'Auto-tour';
      if (tourTimer) { clearInterval(tourTimer); tourTimer = null; }
    }

    function ensureCohortForNode(nodeId) {
      var n = graph.nodeMap[nodeId];
      if (n && n.kind === 'case' && n.cohort && !state.activeCohorts[n.cohort]) {
        state.activeCohorts[n.cohort] = true;
        if (cohortButtons[n.cohort]) cohortButtons[n.cohort].setAttribute('aria-pressed', 'true');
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
        storyCaption.textContent = 'Select a storyline to trace a real cross-case path, or click any star, planet, or thread dot.';
        return;
      }
      storyCaption.textContent = story.subtitle || '';
      (story.steps || []).forEach(function (st, idx) {
        var b = el('button', {
          type: 'button',
          'aria-current': idx === state.storyStepIdx ? 'step' : null
        }, el('span', { className: 'sky-step-badge', text: String(idx + 1) }), st.label);
        b.addEventListener('click', function () {
          stopAutoTour();
          state.storyStepIdx = idx;
          ensureCohortForNode(st.nodeId);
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
          if (first) {
            ensureCohortForNode(first.nodeId);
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
      if (state.autoTour) {
        stopAutoTour();
        return;
      }
      if (!state.activeStoryId && corpus.storylines && corpus.storylines.length) {
        state.activeStoryId = corpus.storylines[0].id;
        state.storyStepIdx = 0;
      }
      var story = (corpus.storylines || []).find(function (s) { return s.id === state.activeStoryId; });
      if (!story || !story.steps || !story.steps.length) return;
      state.autoTour = true;
      autoBtn.setAttribute('aria-pressed', 'true');
      autoBtn.textContent = 'Stop tour';
      ensureCohortForNode(story.steps[state.storyStepIdx].nodeId);
      selectNode(story.steps[state.storyStepIdx].nodeId, true);
      renderStoryBar();
      tourTimer = setInterval(function () {
        var cur = (corpus.storylines || []).find(function (s) { return s.id === state.activeStoryId; });
        if (!cur || !cur.steps || !cur.steps.length) { stopAutoTour(); return; }
        state.storyStepIdx = (state.storyStepIdx + 1) % cur.steps.length;
        ensureCohortForNode(cur.steps[state.storyStepIdx].nodeId);
        selectNode(cur.steps[state.storyStepIdx].nodeId, true);
        renderStoryBar();
      }, 3200);
    });

    var storyBar = el('div', { className: 'sky-story-bar' },
      el('div', { className: 'sky-story-top' },
        el('span', { className: 'sky-story-kicker', text: 'Storylines' }),
        storyPills,
        autoBtn
      ),
      el('div', { className: 'sky-story-caption-row' }, storyCaption, storySteps)
    );

    // Canvas Stage + Toolbar
    var canvas = el('canvas', {
      id: 'sky-canvas',
      tabindex: '0',
      role: 'img',
      'aria-label': 'Interactive constellation of 4 Zebra documentation patterns, 8 product families, 9 live findings, and analyzed forum threads.'
    });
    var canvasBadge = el('span', { className: 'sky-canvas-badge', text: 'Drag to pan · Click node to inspect · Select dropdown for keyboard nav' });
    var skyWindow = el('div', { className: 'sky-window' }, canvas, canvasBadge);

    var pauseBtn = el('button', { type: 'button', text: state.paused ? 'Play' : 'Pause', 'aria-pressed': String(state.paused) });
    var zoomOutBtn = el('button', { type: 'button', text: '−', 'aria-label': 'Zoom out' });
    var zoomLbl = el('span', { className: 'sky-zoom-label', text: '100%' });
    var zoomInBtn = el('button', { type: 'button', text: '+', 'aria-label': 'Zoom in' });
    var resetBtn = el('button', { type: 'button', text: 'Reset' });
    var theaterBtn = el('button', { type: 'button', className: 'sky-theater', 'aria-pressed': 'false', text: 'Full view' });
    var toolbar = el('div', { className: 'sky-tools' }, pauseBtn, zoomOutBtn, zoomLbl, zoomInBtn, resetBtn, theaterBtn);

    var stage = el('div', { className: 'sky-stage' }, storyBar, skyWindow, toolbar);

    // Right-Rail Docked Inspector
    var jumpSelect = el('select', { id: 'sky-jump', className: 'sky-jump', 'aria-label': 'Jump to any pattern, product, finding, or case' });
    jumpSelect.addEventListener('change', function () {
      stopAutoTour();
      if (jumpSelect.value) selectNode(jumpSelect.value, false);
    });

    var legend = el('details', { className: 'sky-key' },
      el('summary', { text: 'Map key (evidence state)' }),
      el('div', { className: 'sky-key-grid' },
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-star' }), 'Pattern star'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-planet' }), 'Product planet'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-finding' }), 'Live finding'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-ok' }), 'HTTP 200 verified'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-warn' }), 'Anchor / 403 archive'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-danger' }), 'Docs HTTP 404')
      )
    );

    var detailsBox = el('div', { className: 'sky-details', id: 'sky-inspector-details', 'aria-live': 'polite' });
    var inspector = el('aside', { className: 'sky-inspector', 'aria-label': 'Selected node details' },
      el('div', { className: 'sky-inspector-head' },
        el('h3', { text: 'Node Inspector' }),
        el('small', { text: 'Live check · Dec 25' })
      ),
      jumpSelect,
      legend,
      detailsBox
    );

    var shell = el('div', { className: 'sky-shell' }, stage, inspector);
    container.appendChild(head);
    container.appendChild(cohortRow);
    container.appendChild(shell);

    function isNodeVisible(n) {
      if (n.kind === 'case') return !!state.activeCohorts[n.cohort];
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
      var visCases = 0;
      var visUrls = 0;
      var visRedacted = 0;
      var visSo = 0;
      graph.nodes.forEach(function (n) {
        if (n.kind === 'case' && isNodeVisible(n)) {
          visCases++;
          if (n.cohort === 'historicalSO') visSo++;
          else if (n.raw.redactedNoUrl) visRedacted++;
          else visUrls++;
        }
      });
      var parts = ['4 patterns', '8 products', visUrls + ' Zebra URLs'];
      if (visRedacted) parts.push('+' + visRedacted + ' redacted');
      if (visSo) parts.push('+' + visSo + ' SO');
      countPill.textContent = parts.join(' · ');

      // Rebuild accessible select options grouped cleanly
      var curVal = state.selectedId;
      jumpSelect.replaceChildren();
      var groups = [
        { label: 'Pattern Stars (4)', items: graph.nodes.filter(function (n) { return n.kind === 'pattern'; }) },
        { label: 'Live TechDocs Findings & Matrix', items: graph.nodes.filter(function (n) { return n.kind === 'finding'; }) },
        { label: 'Product Families (8)', items: graph.nodes.filter(function (n) { return n.kind === 'product'; }) },
        { label: 'Visible Forum Cases (' + visCases + ')', items: graph.nodes.filter(function (n) { return n.kind === 'case' && isNodeVisible(n); }) }
      ];
      groups.forEach(function (g) {
        var og = el('optgroup', { label: g.label });
        g.items.forEach(function (item) {
          og.appendChild(el('option', { value: item.id, text: item.fullTitle }));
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
      var kindLabel = n.kind === 'pattern' ? 'Pattern star' : n.kind === 'product' ? 'Product planet' : n.kind === 'finding' ? 'Live finding' : 'Forum case';
      metaRow.appendChild(el('span', { className: 'pill is-accent', text: kindLabel }));
      if (n.kind === 'case') {
        metaRow.appendChild(el('span', { className: 'pill is-neutral', text: n.cohort }));
        metaRow.appendChild(el('span', { className: 'pill ' + n.lh.cls, text: n.lh.label }));
        metaRow.appendChild(el('span', { className: 'pill is-neutral', text: OUTCOME_LABEL[n.raw.outcome] || n.raw.outcome }));
      } else if (n.kind === 'finding' && n.raw && n.raw.engConfirmNeeded) {
        metaRow.appendChild(el('span', { className: 'pill is-warn', text: 'Eng check needed' }));
      } else if (n.kind === 'pattern') {
        metaRow.appendChild(el('span', { className: 'pill is-ok', text: n.raw.total + ' core cases' }));
      }

      detailsBox.appendChild(metaRow);
      detailsBox.appendChild(el('h4', { className: 'sky-node-title', text: n.fullTitle }));
      detailsBox.appendChild(el('p', { className: 'sky-node-sub', text: n.subtitle }));
      detailsBox.appendChild(el('p', { className: 'sky-node-summary', text: n.summary }));

      if (n.kind === 'pattern' && n.raw.leaveAloneExample) {
        var la = n.raw.leaveAloneExample;
        if (typeof la === 'string') {
          detailsBox.appendChild(el('p', { className: 'leave-alone' },
            el('strong', { text: 'Leave alone: ' }),
            la
          ));
        } else if (typeof la === 'object') {
          detailsBox.appendChild(el('p', { className: 'leave-alone' },
            el('strong', { text: 'Leave alone: ' }),
            la.title && isSafeUrl(la.url)
              ? el('a', { href: la.url, target: '_blank', rel: 'noopener noreferrer', text: la.title })
              : (la.title ? el('strong', { text: la.title }) : null),
            la.title ? ' — ' : null,
            la.why || ''
          ));
        }
      }

      if (n.kind === 'case' && n.raw.screenshots && (isSafeUrl(n.raw.screenshots.forumReading) || isSafeUrl(n.raw.screenshots.docsReading))) {
        var sc = n.raw.screenshots;
        var shotsRow = el('div', { className: 'sky-shots' });
        if (isSafeUrl(sc.forumReading || sc.forum)) {
          var fUrl = sc.forumReading || sc.forum;
          var fb = el('button', { type: 'button', className: 'shot-thumb-btn' },
            el('img', { src: fUrl, alt: 'Archived forum excerpt for ' + n.fullTitle, loading: 'lazy' }),
            el('span', { text: 'Forum excerpt ↗' })
          );
          fb.addEventListener('click', function () {
            if (opts.onOpenLightbox) opts.onOpenLightbox(n.raw);
          });
          shotsRow.appendChild(fb);
        }
        if (isSafeUrl(sc.docsReading || sc.docs)) {
          var dUrl = sc.docsReading || sc.docs;
          var db = el('button', { type: 'button', className: 'shot-thumb-btn' },
            el('img', { src: dUrl, alt: 'Highlighted TechDocs excerpt for ' + n.fullTitle, loading: 'lazy' }),
            el('span', { text: 'TechDocs excerpt ↗' })
          );
          db.addEventListener('click', function () {
            if (opts.onOpenLightbox) opts.onOpenLightbox(n.raw);
          });
          shotsRow.appendChild(db);
        }
        detailsBox.appendChild(shotsRow);
      }

      // Action buttons
      var actions = el('div', { className: 'sky-actions' });
      if (n.kind === 'pattern') {
        var filterBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'View ' + n.raw.total + ' cases →' });
        filterBtn.addEventListener('click', function () {
          if (opts.onFilterCasesByPattern) opts.onFilterCasesByPattern(n.patternKey);
        });
        actions.appendChild(filterBtn);
      } else if (n.kind === 'finding') {
        var jBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Jump to Diff →' });
        jBtn.addEventListener('click', function () {
          if (opts.onJumpToDiff) opts.onJumpToDiff(n.id);
        });
        actions.appendChild(jBtn);
      } else if (n.kind === 'case') {
        if (n.raw.replyDraft) {
          var cpBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Copy Reply' });
          cpBtn.addEventListener('click', function () {
            if (opts.onCopyReply) opts.onCopyReply(n.raw);
          });
          actions.appendChild(cpBtn);
        }
        if (isSafeUrl(n.raw.revisionUrl)) {
          actions.appendChild(el('a', { className: 'btn-secondary btn-sm', href: n.raw.revisionUrl, text: 'Jump to Diff' }));
        }
        if (isSafeUrl(n.raw.docsUrl)) {
          actions.appendChild(el('a', { className: 'btn-secondary btn-sm', href: n.raw.docsUrl, target: '_blank', rel: 'noopener noreferrer', text: 'TechDocs ↗' }));
        }
        if (isSafeUrl(n.raw.forumUrl)) {
          actions.appendChild(el('a', { className: 'btn-secondary btn-sm', href: n.raw.forumUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Forum Post ↗' }));
        }
      }
      if (actions.childNodes.length) detailsBox.appendChild(actions);

      // Connected neighbors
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
        neighbors.slice(0, 8).forEach(function (nb) {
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
        var xref = n.raw.harnessCrossRef;
        var crossStr = '';
        if (typeof xref === 'string' && xref.trim()) crossStr = xref.trim();
        else if (Array.isArray(xref) && xref.length) crossStr = xref.filter(Boolean).join(', ');
        else if (xref && typeof xref === 'object' && xref.harnessId) crossStr = String(xref.harnessId);
        var cross = crossStr ? ' · also in harness: ' + crossStr : '';
        detailsBox.appendChild(el('p', { className: 'sky-node-hash', text: 'ID: ' + n.id + cross + ' · Hardware validation: NOT_RUN' }));
      } else if (n.kind === 'finding') {
        detailsBox.appendChild(el('p', { className: 'sky-node-hash' },
          'Ref: ' + n.id + ' · Re-checked live ',
          el('span', { className: 'nowrap-phrase', text: 'techdocs.zebra.com' }),
          ' (Dec 25, 2026)'
        ));
      }
    }

    function nodePos(n) {
      var drift = n.orbitSpeed * state.time;
      var angle = Math.atan2(n.baseY, n.baseX) + drift;
      var r = Math.hypot(n.baseX, n.baseY);
      return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
    }

    function worldToScreen(wx, wy, w, h) {
      var baseScale = Math.min(w, h) / 900;
      var s = baseScale * state.zoom;
      return {
        x: w * 0.5 + (wx + state.panX) * s,
        y: (h - 24) * 0.5 + (wy + state.panY) * s,
        s: s
      };
    }

    function screenToWorld(sx, sy, w, h) {
      var baseScale = Math.min(w, h) / 900;
      var s = baseScale * state.zoom;
      return {
        x: (sx - w * 0.5) / s - state.panX,
        y: (sy - (h - 24) * 0.5) / s - state.panY
      };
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

      // Paper radial backdrop
      var grad = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
      grad.addColorStop(0, pal.bgA);
      grad.addColorStop(0.74, pal.bgB);
      grad.addColorStop(1, pal.bgC);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      var center = worldToScreen(0, 0, w, h);
      var s = center.s;

      // Subtle dashed concentric paper orbits
      ctx.strokeStyle = pal.orbit;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      [98, 168, 232, 294, 344].forEach(function (r, idx) {
        if (idx === 3 && !state.activeCohorts.pilot50 && !state.activeCohorts.targeted7 && !state.activeCohorts.harness9) return;
        if (idx === 4 && !state.activeCohorts.title107) return;
        ctx.beginPath();
        ctx.arc(center.x, center.y, r * s, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Compute visible positions once
      var posMap = Object.create(null);
      graph.nodes.forEach(function (n) {
        if (!isNodeVisible(n)) return;
        var wp = nodePos(n);
        var sp = worldToScreen(wp.x, wp.y, w, h);
        posMap[n.id] = { x: sp.x, y: sp.y, wx: wp.x, wy: wp.y };
      });

      // Faint structural edges
      var activeStory = (corpus.storylines || []).find(function (st) { return st.id === state.activeStoryId; });
      ctx.lineWidth = 0.85;
      graph.edges.forEach(function (e) {
        var p1 = posMap[e.from];
        var p2 = posMap[e.to];
        if (!p1 || !p2) return;
        var connectedToSelected = e.from === state.selectedId || e.to === state.selectedId;
        var connectedToHover = state.hoverId && (e.from === state.hoverId || e.to === state.hoverId);
        if (!connectedToSelected && !connectedToHover && e.kind !== 'pattern') return;
        if (!connectedToSelected && !connectedToHover && graph.nodeMap[e.from].kind === 'case' && graph.nodeMap[e.from].cohort !== 'core54') return;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        if (connectedToSelected || connectedToHover) {
          ctx.strokeStyle = pal.accent;
          ctx.globalAlpha = 0.58;
          ctx.lineWidth = 1.6;
        } else {
          ctx.strokeStyle = pal.line;
          ctx.globalAlpha = isNodeDimmed(graph.nodeMap[e.from]) ? 0.08 : 0.34;
          ctx.lineWidth = 0.8;
        }
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      // Highlighted storyline directed path arcs
      if (activeStory && activeStory.steps && activeStory.steps.length > 1) {
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        for (var si = 0; si < activeStory.steps.length - 1; si++) {
          var a = posMap[activeStory.steps[si].nodeId];
          var b = posMap[activeStory.steps[si + 1].nodeId];
          if (!a || !b) continue;
          var mx = (a.x + b.x) * 0.5 + (b.y - a.y) * 0.08;
          var my = (a.y + b.y) * 0.5 - (b.x - a.x) * 0.08;
          ctx.globalAlpha = si < state.storyStepIdx ? 0.9 : 0.42;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(mx, my, b.x, b.y);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      // Draw nodes layered: cases -> products -> findings -> pattern stars
      var drawOrder = { case: 1, product: 2, finding: 3, pattern: 4 };
      var sortedNodes = graph.nodes.filter(isNodeVisible).sort(function (a, b) {
        return drawOrder[a.kind] - drawOrder[b.kind];
      });
      var labelQueue = [];

      function drawLabelPill(text, lx, ly, optsPill) {
        ctx.save();
        ctx.font = optsPill.font;
        var metrics = ctx.measureText(text);
        var padX = optsPill.padX || 6;
        var padY = optsPill.padY || 2.5;
        var lineH = optsPill.lineH || 13;
        var bw = metrics.width + padX * 2;
        var bh = lineH + padY * 2;
        var bx = optsPill.align === 'left' ? lx - padX : (optsPill.align === 'right' ? lx - metrics.width - padX : lx - bw * 0.5);
        var by = optsPill.baseline === 'bottom' ? ly - bh : (optsPill.baseline === 'middle' ? ly - bh * 0.5 : ly);
        ctx.fillStyle = pal.elevated;
        ctx.globalAlpha = optsPill.bgAlpha != null ? optsPill.bgAlpha : 0.92;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 5);
        ctx.fill();
        if (optsPill.border) {
          ctx.globalAlpha = optsPill.borderAlpha != null ? optsPill.borderAlpha : 0.6;
          ctx.strokeStyle = optsPill.border;
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
        ctx.globalAlpha = optsPill.dimmed ? 0.28 : 1;
        ctx.fillStyle = optsPill.color || pal.ink;
        ctx.textAlign = optsPill.align || 'center';
        ctx.textBaseline = 'middle';
        var tx = optsPill.align === 'left' ? lx : (optsPill.align === 'right' ? lx : bx + bw * 0.5);
        ctx.fillText(text, tx, by + bh * 0.5 + 0.5);
        ctx.restore();
      }

      sortedNodes.forEach(function (n) {
        var sp = posMap[n.id];
        if (!sp) return;
        var dimmed = isNodeDimmed(n);
        var isSel = n.id === state.selectedId;
        var isHov = n.id === state.hoverId;
        var r = Math.max(3, n.radius * Math.min(1.45, Math.max(0.72, s * 1.15)));

        ctx.save();
        ctx.globalAlpha = dimmed ? 0.16 : 1;

        if (isSel || isHov) {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r + 6, 0, Math.PI * 2);
          ctx.fillStyle = pal.accent;
          ctx.globalAlpha = dimmed ? 0.12 : (isSel ? 0.18 : 0.12);
          ctx.fill();
          ctx.globalAlpha = dimmed ? 0.16 : 1;
        }

        if (n.kind === 'pattern') {
          var pc = pal.patterns[n.patternKey] || pal.accent;
          var halo = ctx.createRadialGradient(sp.x, sp.y, r * 0.2, sp.x, sp.y, r * 1.6);
          halo.addColorStop(0, pc);
          halo.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = dimmed ? 0.1 : 0.22;
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r * 1.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = dimmed ? 0.18 : 1;

          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          ctx.fillStyle = pc;
          ctx.fill();
          ctx.lineWidth = isSel ? 2.8 : 1.5;
          ctx.strokeStyle = pal.elevated;
          ctx.stroke();

          ctx.font = '600 ' + Math.round(Math.max(10, Math.min(13, r * 0.54))) + 'px "Atkinson Hyperlegible Mono", monospace';
          ctx.fillStyle = pal.isDark ? '#121417' : '#fffefa';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(n.raw.total), sp.x, sp.y + 0.5);

          var pDx = sp.x - w * 0.5;
          var pOutX = sp.x + (pDx < -8 ? -16 : (pDx > 8 ? 16 : 0));
          var pOutY = sp.y + r + 8;
          labelQueue.push({
            order: 3,
            text: n.label,
            x: pOutX,
            y: pOutY,
            font: '600 12px "Newsreader", Georgia, serif',
            lineH: 13,
            padX: 6,
            padY: 2.5,
            align: 'center',
            baseline: 'top',
            color: pal.ink,
            border: pal.line,
            borderAlpha: 0.72,
            bgAlpha: 0.94,
            dimmed: dimmed
          });
        } else if (n.kind === 'product') {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          ctx.fillStyle = pal.elevated;
          ctx.fill();
          ctx.lineWidth = isSel ? 2.5 : 1.5;
          ctx.strokeStyle = isSel ? pal.accent : pal.muted;
          ctx.stroke();

          var dx = sp.x - w * 0.5;
          var dy = sp.y - (h - 24) * 0.5;
          var pLen = Math.hypot(dx, dy) || 1;
          var ux = dx / pLen;
          var uy = dy / pLen;
          var lx = sp.x + ux * (r + 15);
          var ly = sp.y + uy * (r + 13);
          var pAlign = Math.abs(ux) < 0.35 ? 'center' : (ux > 0 ? 'left' : 'right');
          var pBase = Math.abs(uy) < 0.35 ? 'middle' : (uy < 0 ? 'bottom' : 'top');
          labelQueue.push({
            order: 2,
            text: n.label,
            x: lx,
            y: ly,
            font: '600 10.5px "Atkinson Hyperlegible Next", system-ui, sans-serif',
            lineH: 12,
            padX: 5,
            padY: 2,
            align: pAlign,
            baseline: pBase,
            color: pal.ink,
            border: pal.line,
            borderAlpha: 0.55,
            bgAlpha: 0.9,
            dimmed: dimmed
          });
        } else if (n.kind === 'finding') {
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = pal.patterns[n.patternKey] || pal.accent;
          ctx.strokeStyle = pal.elevated;
          ctx.lineWidth = isSel ? 2.4 : 1.3;
          ctx.beginPath();
          ctx.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          if (n.pinText) {
            ctx.font = '700 9px "Atkinson Hyperlegible Mono", monospace';
            ctx.fillStyle = pal.isDark ? '#121417' : '#fffefa';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(n.pinText, sp.x, sp.y + 0.5);
          }
          if (isSel || isHov) {
            var fDx = sp.x - w * 0.5;
            var fDy = sp.y - (h - 24) * 0.5;
            var fRight = fDx > 15;
            var fUpper = fDy < -20;
            labelQueue.push({
              order: 4,
              text: n.label,
              x: fRight && fUpper ? sp.x - r - 8 : sp.x,
              y: fRight && fUpper ? sp.y - r - 2 : (fUpper ? sp.y - r - 9 : sp.y + r + 9),
              font: '600 10px "Atkinson Hyperlegible Mono", monospace',
              lineH: 12,
              padX: 6,
              padY: 2.5,
              align: fRight && fUpper ? 'right' : 'center',
              baseline: fUpper ? 'bottom' : 'top',
              color: pal.accent,
              border: pal.accent,
              borderAlpha: 0.65,
              bgAlpha: 0.96,
              dimmed: false
            });
          }
        } else {
          // Forum case dot ringed by honest live link-health evidence state
          var fill = n.patternKey ? (pal.patterns[n.patternKey] || pal.muted) : pal.muted;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          if (n.ring === 'danger') {
            ctx.fillStyle = pal.elevated;
            ctx.fill();
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = pal.danger;
            ctx.stroke();
          } else if (n.ring === 'warn') {
            ctx.fillStyle = pal.elevated;
            ctx.fill();
            ctx.lineWidth = 1.9;
            ctx.strokeStyle = pal.warn;
            ctx.stroke();
          } else if (n.ring === 'redacted') {
            ctx.setLineDash([2, 2]);
            ctx.fillStyle = pal.elevated;
            ctx.fill();
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = pal.muted;
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.lineWidth = isSel ? 2.2 : 0.8;
            ctx.strokeStyle = isSel ? pal.ink : pal.elevated;
            ctx.stroke();
          }
        }

        ctx.restore();
      });

      // Render all pill-backed labels cleanly on top of shapes/lines so text never crosses star disks
      labelQueue.sort(function (a, b) { return a.order - b.order; });
      labelQueue.forEach(function (lbl) {
        drawLabelPill(lbl.text, lbl.x, lbl.y, lbl);
      });

      // Hover tooltip card drawn cleanly on canvas (zero inline styles!)
      if (state.hoverId && posMap[state.hoverId]) {
        var hn = graph.nodeMap[state.hoverId];
        var hp = posMap[state.hoverId];
        var tipText = hn.fullTitle.length > 48 ? hn.fullTitle.slice(0, 46) + '…' : hn.fullTitle;
        var tipSub = hn.subtitle || '';
        ctx.font = '600 12px "Atkinson Hyperlegible Next", sans-serif';
        var tw = Math.max(ctx.measureText(tipText).width, 110);
        ctx.font = '500 10.5px "Atkinson Hyperlegible Mono", monospace';
        tw = Math.max(tw, ctx.measureText(tipSub).width) + 20;
        var th = tipSub ? 40 : 24;
        var tx = Math.max(10, Math.min(w - tw - 10, hp.x - tw * 0.5));
        var ty = hp.y - th - 16;
        if (ty < 10) ty = hp.y + 18;

        ctx.fillStyle = pal.isDark ? '#eceae4' : '#121417';
        ctx.beginPath();
        ctx.roundRect(tx, ty, tw, th, 6);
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
        var hitR = Math.max(11, n.radius * sp.s * 1.35 + 4);
        if (dist <= hitR && dist < bestDist) {
          bestDist = dist;
          best = n;
        }
      });
      return best;
    }

    function selectNode(id, centerOn) {
      if (!graph.nodeMap[id]) return;
      ensureCohortForNode(id);
      state.selectedId = id;
      jumpSelect.value = id;
      if (centerOn) {
        var wp = nodePos(graph.nodeMap[id]);
        state.panX = -wp.x * 0.45;
        state.panY = -wp.y * 0.45;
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
      state.zoom = Math.max(0.62, Math.min(2.6, z));
      zoomLbl.textContent = Math.round(state.zoom * 100) + '%';
      draw();
    }

    // Pointer & Wheel events (never traps normal page scroll unless Ctrl/Shift or zoomed inside theater)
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
        var baseScale = Math.min(rect.width, rect.height) / 760;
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

    // Toolbar actions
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

    // Animation loop (gentle ambient drift; honors Pause & prefers-reduced-motion)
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

    return {
      selectNode: function (id) { selectNode(id, true); },
      setPatternLens: setPatternLens,
      resize: resize,
      refreshTheme: function () {
        state.palette = readPalette();
        draw();
      },
      destroy: function () {
        stopAutoTour();
        if (rafId) cancelAnimationFrame(rafId);
      }
    };
  }

  root.ZebraKnowledgeUniverse = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
