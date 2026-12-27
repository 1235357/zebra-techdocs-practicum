/* Zebra TechDocs 3D Knowledge Universe — Wave-9 Sunlit Paper 2.0 Orbital Observatory
 * True 3D tilted elliptical orbital projection (tilt ~0.52), central Zebra TechDocs Core,
 * 7 Pattern Stars (P1-P7), 7 Product Planets + orbiting Case & 14 Live-Portal Moons,
 * 1-click toggles for 225 Curated & 599 MC SW cluster halos,
 * clickable ①→⑤ Storyline stepper chips with elevated glowing 3D Bezier arcs & dual pulse dots,
 * 7s idle auto-tour (stops on any user interaction), and canvas-only wheel zoom (68%-350%, 0px page hijack).
 * Strict CSP-safe DOM APIs, zero inline styles, zero label collisions across 1440/1024/390.
 */
(function (root) {
  'use strict';

  var PI = Math.PI;
  var TURN = PI * 2;
  var FOCAL = 4.6;
  var DEFAULT_PITCH = 0.52;
  var DEFAULT_YAW = -0.22;
  var MIN_ZOOM = 0.68;
  var MAX_ZOOM = 3.50;
  var TOUR_INTERVAL_SEC = 7.0;
  var STEP_NUMERALS = ['①', '②', '③', '④', '⑤', '⑥'];

  var PRODUCT_GROUPS = [
    { key: 'DataWedge', label: 'DataWedge', mc599: 145, missing599: 54, inc: 0.08, asc: 0.35, match: ['DataWedge', 'Notify', 'Import Config', 'SET_CONFIG', 'Scanner Input Plug-in', 'Soft Scan Trigger'] },
    { key: 'EMDK', label: 'EMDK / MAUI', mc599: 227, missing599: 138, inc: -0.10, asc: 1.15, match: ['EMDK', 'EMDK (Xamarin/MAUI)', 'EMDK / Xamarin', 'EMDK for Android', 'EMDK for MAUI / Xamarin'] },
    { key: 'StageNow', label: 'StageNow', mc599: 103, missing599: 55, inc: 0.12, asc: 2.05, match: ['StageNow'] },
    { key: 'Enterprise Browser', label: 'Enterprise Browser', shortLabel: 'Ent. Browser', mc599: 92, missing599: 58, inc: -0.09, asc: 2.95, match: ['Enterprise Browser'] },
    { key: 'EHS', label: 'Enterprise Home Screen', shortLabel: 'EHS', mc599: 42, missing599: 17, inc: 0.11, asc: 3.90, match: ['EHS', 'Enterprise Home Screen'] },
    { key: 'MX', label: 'MX / DNA / OS', mc599: 275, missing599: 242, inc: -0.07, asc: 4.80, match: ['MX', 'Mobility DNA / Other MC SW'] },
    { key: 'OEMinfo', label: 'OEMinfo / Config', shortLabel: 'OEMinfo', mc599: 21, missing599: 6, inc: 0.09, asc: 5.55, match: ['OEMinfo', 'OEMConfig', 'OEMinfo / OEMConfig'] },
    { key: 'RFID', label: 'RFID (Excluded · 33)', shortLabel: 'RFID (Excl.)', excluded: true, mc599: 0, missing599: 0, inc: -0.06, asc: 0.9, match: ['RFID'] }
  ];

  var DEFAULT_LIVE_PORTALS = [
    { slug: 'stagenow', label: 'StageNow (72p · 45 JS)', short: 'StageNow 72p', parent: 'StageNow', pages: 72, markers: 2477, jsPages: 45, url: 'https://techdocs.zebra.com/stagenow/latest/csp/audio/' },
    { slug: 'emdk-for-xamarin', label: 'EMDK MAUI (36p · 29 JS)', short: 'EMDK-MAUI 36p', parent: 'EMDK', pages: 36, markers: 1404, jsPages: 29, url: 'https://techdocs.zebra.com/emdk-for-xamarin/latest/mx/wifi/' },
    { slug: 'emdk-for-android', label: 'EMDK Android (35p · 29 JS)', short: 'EMDK-And 35p', parent: 'EMDK', pages: 35, markers: 1171, jsPages: 29, url: 'https://techdocs.zebra.com/emdk-for-android/latest/mx/audiomgr/' },
    { slug: 'devicetracker', label: 'Device Tracker (8p · 43m)', short: 'DevTrack 8p', parent: 'MX', pages: 8, markers: 43, jsPages: 0, url: 'https://techdocs.zebra.com/devicetracker/latest/guide/config/time-zone/' },
    { slug: 'ehs', label: 'EHS (6p · 54m)', short: 'EHS 6p', parent: 'EHS', pages: 6, markers: 54, jsPages: 0, url: 'https://techdocs.zebra.com/ehs/latest/guide/about/' },
    { slug: 'wireless-insights', label: 'Wireless Insights (5p · 80m)', short: 'Wireless 5p', parent: 'MX', pages: 5, markers: 80, jsPages: 0, url: 'https://techdocs.zebra.com/wireless-insights/latest/guide/license/' },
    { slug: 'bti', label: 'Bluetooth Insights (5p · 11m)', short: 'BTI 5p', parent: 'MX', pages: 5, markers: 11, jsPages: 0, url: 'https://techdocs.zebra.com/bti/1-0/setup/' },
    { slug: 'zwc', label: 'Workstation Connect (4p · 88m)', short: 'ZWC 4p', parent: 'MX', pages: 4, markers: 88, jsPages: 0, url: 'https://techdocs.zebra.com/zwc/latest/about/' },
    { slug: 'dcs/rfid', label: 'DCS / RFID SDK (3p · 13m)', short: 'DCS/RFID 3p', parent: 'DataWedge', pages: 3, markers: 13, jsPages: 0, url: 'https://techdocs.zebra.com/dcs/rfid/sdk-ios-rfid/tutorial/' },
    { slug: 'det', label: 'Data Encryption Tool (2p · 8m)', short: 'DET 2p', parent: 'StageNow', pages: 2, markers: 8, jsPages: 0, url: 'https://techdocs.zebra.com/det/latest/' },
    { slug: 'oemconfig', label: 'OEMConfig (1p · 5m)', short: 'OEMCfg 1p', parent: 'OEMinfo', pages: 1, markers: 5, jsPages: 0, url: 'https://techdocs.zebra.com/oemconfig/latest/' },
    { slug: 'ssm', label: 'Secure Storage Mgr (1p · 4m)', short: 'SSM 1p', parent: 'OEMinfo', pages: 1, markers: 4, jsPages: 0, url: 'https://techdocs.zebra.com/ssm/latest/' },
    { slug: 'bestpractices', label: 'Best Practices (1p · 2m)', short: 'BestPrac 1p', parent: 'DataWedge', pages: 1, markers: 2, jsPages: 0, url: 'https://techdocs.zebra.com/bestpractices/' },
    { slug: 'zebradna', label: 'Zebra DNA Cloud (1p · 1m)', short: 'ZebraDNA 1p', parent: 'Enterprise Browser', pages: 1, markers: 1, jsPages: 0, url: 'https://techdocs.zebra.com/zebradna/' },
    { slug: 'datawedge-root', label: 'DataWedge root (1p · 2m)', short: 'DW root 1p', parent: 'DataWedge', pages: 1, markers: 2, jsPages: 0, url: 'https://techdocs.zebra.com/datawedge' },
    { slug: 'link-os', label: 'Link-OS Demos (2p · 9m)', short: 'Link-OS 2p', parent: 'MX', pages: 2, markers: 9, jsPages: 0, url: 'https://techdocs.zebra.com/link-os/latest/demos' },
    { slug: 'zds', label: 'Zebra Data Service (2p · 4m)', short: 'ZDS 2p', parent: 'OEMinfo', pages: 2, markers: 4, jsPages: 0, url: 'https://techdocs.zebra.com/zds/setup' },
    { slug: 'lifeguard', label: 'LifeGuard Search (1p · 2m)', short: 'LifeGuard 1p', parent: 'EHS', pages: 1, markers: 2, jsPages: 0, url: 'https://techdocs.zebra.com/lifeguard/search' }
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

  var SYSTEMIC_NODES = [
    { key: 'collision', label: 'P1 · Branch Crash', fullTitle: 'P1. Release-Branch Collision & JS Crash', subtitle: '18 portals · 217 exact pages · 5,377 markers · 103 mxJSON JS crashes', summary: 'Two-era merge commit 02dae315 breaks inline SmartDocs JS on 103 pages and corrupts 28 <head> blocks & 20 tables across 18 portals (incl. /datawedge root, /lifeguard, /link-os, /zds & 33 DCS pages).', tone: 'danger' },
    { key: 'clarity', label: 'P2 · API Drift', fullTitle: 'P2. API-Index-to-Sample Drift', subtitle: '68/69 sendBroadcast · 124 #anchor pgs · 70 EB re2x', summary: '68 of 69 live sendBroadcast() pages omit sendOrderedBroadcast(), 124 live pages carry 194 broken internal #anchors, and 70 EB re2x modules fail JS casing.', tone: 'fix' },
    { key: 'verification', label: 'P3 · Open Loop', fullTitle: 'P3. Open-Loop Workflows (No Verify)', subtitle: '19/54 Core · 61/905 MC SW · Dec 16 PS30J', summary: 'Guides show firing intents or saving configs without reading back RESULT_INFO, GET_CONFIG, or runtime state (confirmed again on Dec 16 DW 15.0.109 PS30J).', tone: 'ok' },
    { key: 'scope', label: 'P4 · /latest/ & EOL', fullTitle: 'P4. Rolling /latest/ & EOL Prereq Drift', subtitle: '30 live EOL pages · 52 MAUI · 92 Android 11–15', summary: '30 live pages still cite Win7/XP, VS 2012–2019, JDK 8, Yosemite & jcenter(); /emdk-for-xamarin/latest links to 404 /nuget & /maui.', tone: 'warn' },
    { key: 'findability', label: 'P5 · Vocab & Stack', fullTitle: 'P5. Vocabulary Bias & Cross-Platform Splits', subtitle: '80–100% vocab gap · 149 Flutter/RN/PWA · 167/905 MC', summary: '80% asking for Serial/MAC omit OEMinfo and 100% asking for scan keys omit KeyMappingMgr; 149 threads build on Flutter/RN/Cordova/PWA.', tone: 'violet' },
    { key: 'intake', label: 'P6 · Intake Gap', fullTitle: 'P6. Unstructured Intake & Queue Decay', subtitle: '586/905 (64.8%) omit OS/SDK · 58 replies ready', summary: 'Nearly two-thirds of confirmed MC SW forum questions omit device, OS, or SDK details — ask 3 fields upfront before rewriting docs.', tone: 'warn' },
    { key: 'seo', label: 'P7 · Search & 404', fullTitle: 'P7. Search, Crawl & 404 Governance', subtitle: '239 live 404s (134 linked) · missing /mx/ slash', summary: '134 live HTTP 404s are actively linked from live pages (EHS & DeviceGuardian drop leading / on mx/ links); robots.txt leaks zebra-stage.github.io.', tone: 'neutral' }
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
        else if (v === true) node.setAttribute(k, '');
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

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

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
      bgA: v('--canvas-bg-a', isDark ? '#181b20' : '#fdfdfb'),
      bgB: v('--canvas-bg-b', isDark ? '#14171c' : '#f3f3ef'),
      bgC: v('--canvas-bg-c', isDark ? '#121417' : '#fafaf8'),
      ink: v('--ink', isDark ? '#eceae4' : '#121417'),
      body: v('--body', isDark ? '#d5d7dd' : '#2c3038'),
      muted: v('--muted', isDark ? '#9ca3b0' : '#5a606d'),
      elevated: v('--elevated', isDark ? '#181b20' : '#fdfdfb'),
      sheet: v('--sheet', isDark ? '#121417' : '#fafaf8'),
      line: v('--line', isDark ? '#2d323b' : '#d5d5ce'),
      orbit: v('--canvas-orbit', isDark ? 'rgba(236,234,228,0.16)' : 'rgba(18,20,23,0.14)'),
      accent: v('--accent', isDark ? '#8ab0ff' : '#002fa7'),
      danger: v('--danger', isDark ? '#e8957e' : '#9e3b28'),
      fix: v('--fix', isDark ? '#8ab0ff' : '#002fa7'),
      ok: v('--ok', isDark ? '#6fc7ae' : '#1f6354'),
      warn: v('--warn', isDark ? '#e5be73' : '#8c5a18'),
      violet: v('--violet', isDark ? '#bdb4ea' : '#4e4480'),
      neutral: v('--neutral-ink', isDark ? '#b9c0ce' : '#495163')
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
        return { label: caseObj.liveAnchorFound20261225 === false ? 'Live 200 · No anchor' : 'Live 200', cls: caseObj.liveAnchorFound20261225 === false ? 'is-warn' : 'is-ok', ring: caseObj.liveAnchorFound20261225 === false ? 'warn' : 'ok' };
      }
      if (caseObj.liveState20261225 === 'ARCHIVE_STUB') {
        if (caseObj.liveHttp20261225 === 404 && !caseObj.liveArchiveRedirectTarget20261225) return { label: 'HTTP 404', cls: 'is-danger', ring: 'danger' };
        return { label: 'Archive redirect', cls: 'is-warn', ring: 'warn' };
      }
    }
    if (!lh || typeof lh !== 'object') return { label: 'Oct 26 archive', cls: 'is-neutral', ring: 'neutral' };
    if (lh.docsHttp === 404) return { label: 'HTTP 404', cls: 'is-danger', ring: 'danger' };
    if (lh.anchorStatus === 'not_found') return { label: 'Archive redirect', cls: 'is-warn', ring: 'warn' };
    if (lh.docsHttp === 200) return { label: 'Live 200', cls: 'is-ok', ring: 'ok' };
    return { label: 'Oct 26 archive', cls: 'is-neutral', ring: 'neutral' };
  }

  function orbit3D(a, inc, asc, phase, yExtra) {
    var x0 = a * Math.cos(phase);
    var z0 = a * Math.sin(phase);
    var y1 = -z0 * Math.sin(inc) + (yExtra || 0);
    var z1 = z0 * Math.cos(inc);
    var ca = Math.cos(asc);
    var sa = Math.sin(asc);
    return { wx: x0 * ca + z1 * sa, wy: y1, wz: -x0 * sa + z1 * ca };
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

  function buildGraph(corpus, liveBrowse) {
    var nodes = [];
    var nodeMap = Object.create(null);
    var edges = [];

    function addNode(n) {
      nodes.push(n);
      nodeMap[n.id] = n;
    }

    // 0. Central Zebra TechDocs Core Star (0, 0, 0)
    addNode({
      id: 'core:zebra',
      kind: 'core',
      tone: 'fix',
      label: 'Zebra TechDocs Core',
      fullTitle: 'Zebra TechDocs Core Audit (Dec 27, 2026)',
      subtitle: '18 infected portals (58 swept) · 217 exact pages · 5,377 markers · 905 MC SW (1,439 / 2,935)',
      summary: 'Central hub connecting 7 systemic patterns, 7 Mobile Computing product families, 18 infected portals (2,274 live pages linted; 603 flagged), 9 verified live disagreements, and 54 human deep-reviewed diffs across 1,439 individually screened Zebra threads (2,935 full portal).',
      a: 0, inc: 0, asc: 0, basePhase: 0, omega: 0, baseRadius: 20,
      wx: 0, wy: 0, wz: 0
    });

    // 1. Inner tilted elliptical ring: 7 Pattern Stars (P1-P7)
    var patternsById = Object.create(null);
    (corpus.patterns || []).forEach(function (p) { patternsById[p.key] = p; });
    SYSTEMIC_NODES.forEach(function (sn, idx) {
      var phase = -PI * 0.56 + (idx / SYSTEMIC_NODES.length) * TURN;
      var matched = patternsById[sn.key];
      addNode({
        id: 'pattern:' + sn.key,
        kind: 'pattern',
        patternKey: sn.key,
        tone: sn.tone,
        badgeText: 'P' + (idx + 1),
        label: sn.label,
        fullTitle: sn.fullTitle,
        subtitle: sn.subtitle,
        summary: (matched && matched.definition) || sn.summary,
        a: 0.43,
        inc: 0.06 * (idx % 2 ? 1 : -1),
        asc: 0.35,
        basePhase: phase,
        omega: 0.022,
        baseRadius: 15.5,
        raw: matched || sn
      });
      edges.push({ from: 'core:zebra', to: 'pattern:' + sn.key, kind: 'core' });
    });

    // 2. Middle tilted elliptical ring: 7 In-Scope Product Planets (plus RFID excluded beacon in 225 mode)
    var inScopeProds = PRODUCT_GROUPS.filter(function (pg) { return !pg.excluded; });
    inScopeProds.forEach(function (pg, idx) {
      var phase = -PI * 0.42 + (idx / inScopeProds.length) * TURN;
      addNode({
        id: 'product:' + pg.key,
        kind: 'product',
        productGroup: pg.key,
        excluded: false,
        mc599: pg.mc599,
        missing599: pg.missing599,
        label: pg.shortLabel || pg.label,
        fullTitle: pg.label + ' (' + pg.mc599 + ' MC SW threads)',
        subtitle: pg.mc599 + ' confirmed MC SW threads · ' + pg.missing599 + ' missing version (' + Math.round((pg.missing599 / Math.max(1, pg.mc599)) * 100) + '%)',
        summary: 'Mobile Computing product planet connecting deep-reviewed forum diffs, live TechDocs findings, and live-crawled portal health.',
        a: 0.78,
        inc: pg.inc,
        asc: pg.asc,
        basePhase: phase,
        omega: -0.014,
        baseRadius: 12.5,
        raw: pg
      });
    });

    // 3. 14 Live Infected Portal Moons orbiting their parent Product Planets (default visible!)
    var portalList = DEFAULT_LIVE_PORTALS;
    if (liveBrowse && liveBrowse.liveMergeConflicts && Array.isArray(liveBrowse.liveMergeConflicts.byProduct) && liveBrowse.liveMergeConflicts.byProduct.length >= 14) {
      portalList = liveBrowse.liveMergeConflicts.byProduct.map(function (b, idx) {
        var def = DEFAULT_LIVE_PORTALS.find(function (d) { return d.slug === b.slug; }) || DEFAULT_LIVE_PORTALS[idx % DEFAULT_LIVE_PORTALS.length];
        return {
          slug: b.slug,
          label: b.product + ' (' + b.conflictPages + 'p · ' + b.rawHeadMarkers + 'm)',
          short: def ? def.short : (b.slug + ' ' + b.conflictPages + 'p'),
          parent: def ? def.parent : 'MX',
          pages: b.conflictPages,
          markers: b.rawHeadMarkers,
          jsPages: b.mxjsonBrokenScriptPages || 0,
          headPages: b.inHeadConflictPages || 0,
          url: (b.topPages && b.topPages[0] && b.topPages[0].url) || (def && def.url) || 'https://techdocs.zebra.com/'
        };
      });
    }
    var portalCountsByParent = Object.create(null);
    portalList.forEach(function (lp) {
      var pk = lp.parent || 'MX';
      var k = portalCountsByParent[pk] || 0;
      portalCountsByParent[pk] = k + 1;
      addNode({
        id: 'portal:' + lp.slug,
        kind: 'portal',
        parentId: 'product:' + pk,
        patternKey: 'collision',
        productGroup: pk,
        tone: lp.jsPages > 0 ? 'danger' : 'warn',
        label: lp.short,
        fullTitle: 'Live Portal · ' + lp.label,
        subtitle: (lp.jsPages > 0 ? (lp.jsPages + ' mxJSON JS crashes · ') : '') + (lp.headPages > 0 ? (lp.headPages + ' <head> conflicts · ') : '') + '100% crawled Dec 27, 2026',
        summary: 'Complete Wave 1 crawl confirmed ' + lp.pages + ' exact conflict pages (' + lp.markers + ' raw markers, commit 02dae315) live on techdocs.zebra.com.',
        moonR: 0.105 + (k % 2) * 0.035,
        moonPhase: k * 1.48 + 0.5,
        moonInc: (k % 2 ? 0.16 : -0.14),
        moonAsc: 0.4 + k * 0.5,
        moonOmega: 0.065,
        baseRadius: lp.jsPages > 0 ? 6.8 : 5.4,
        raw: lp
      });
      edges.push({ from: 'portal:' + lp.slug, to: 'product:' + pk, kind: 'product' });
      edges.push({ from: 'portal:' + lp.slug, to: 'pattern:collision', kind: 'pattern' });
    });

    // 4. 9 Live TechDocs Findings on inner-mid orbital ring (a = 0.51)
    var findings = corpus.liveFindings || [];
    findings.forEach(function (lf, idx) {
      var phase = -PI * 0.8 + (idx / Math.max(1, findings.length)) * TURN;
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
        a: 0.60,
        inc: -0.07 + (idx % 3) * 0.05,
        asc: 1.25,
        basePhase: phase,
        omega: 0.017,
        baseRadius: lf.affectedCount >= 10 ? 10.5 : 8.5,
        raw: lf
      });
      edges.push({ from: lf.id, to: 'pattern:' + pKey, kind: 'pattern' });
      edges.push({ from: lf.id, to: 'product:' + pgKey, kind: 'product' });
    });

    // 5. Case Satellites (Core 54 orbit their parent products; 225 Curated & RFID orbit outer belt)
    var cohortCounts = Object.create(null);
    (corpus.cases || []).forEach(function (c) {
      var pgKey = productGroupKey(c.productFamily || c.product);
      var isRfid = pgKey === 'RFID';
      var prodNode = nodeMap['product:' + pgKey];
      var jitter = deterministicHash(c.id);
      var bKey = c.cohort + ':' + pgKey;
      var k = cohortCounts[bKey] || 0;
      cohortCounts[bKey] = k + 1;

      var lh = linkHealthMeta(c.linkHealth, c.redactedNoUrl, c);
      var tone = (c.outcome === 'candidate_edit') ? 'fix'
        : (c.outcome === 'keep_guide' || c.outcome === 'direct_scoped' || c.outcome === 'no_change') ? 'ok'
        : (c.outcome === 'draft_note_fix' || isRfid) ? 'neutral' : 'warn';

      var node = {
        id: c.id,
        kind: 'case',
        cohort: c.cohort,
        excludedRfid: isRfid,
        patternKey: c.patternKey || null,
        productGroup: pgKey,
        tone: tone,
        label: c.title.length > 30 ? c.title.slice(0, 28) + '…' : c.title,
        fullTitle: c.title,
        subtitle: (isRfid ? 'Excluded control · RFID' : (c.productFamily || c.product)) + (c.edition && c.edition !== 'Unspecified' ? ' · ' + c.edition : ''),
        summary: c.plainCause || c.questionSummary || '',
        ring: lh.ring,
        lh: lh,
        baseRadius: c.cohort === 'core54' ? (c.priority ? 5.6 : 4.2) : 3.4,
        raw: c
      };

      if (c.cohort === 'core54' && prodNode) {
        node.parentId = prodNode.id;
        node.moonR = 0.088 + (k % 3) * 0.030;
        node.moonPhase = (k * 2.399963) + jitter * 0.5;
        node.moonInc = (k % 2 ? 0.14 : -0.14);
        node.moonAsc = jitter * PI;
        node.moonOmega = 0.042;
      } else {
        node.a = isRfid ? (0.94 + (k % 3) * 0.025) : (0.85 + (k % 3) * 0.032);
        node.inc = isRfid ? -0.05 : ((k % 2 ? 0.08 : -0.08));
        node.asc = isRfid ? 1.8 : 0.7;
        node.basePhase = isRfid ? (PI * 0.78 + (k % 14) * 0.045) : (jitter * TURN);
        node.omega = 0.011;
      }

      addNode(node);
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

    var graph = buildGraph(corpus, opts.liveBrowse);
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var storylines = Array.isArray(corpus.storylines) ? corpus.storylines : [];

    var state = {
      show225: false,
      show599Halos: false,
      patternLens: 'all',
      selectedId: 'core:zebra',
      hoverId: null,
      activeStoryId: storylines.length ? storylines[0].id : null,
      storyStepIdx: 0,
      autoTour: !reducedMotion && storylines.length > 0,
      tourElapsed: 0,
      paused: reducedMotion,
      yaw: DEFAULT_YAW,
      pitch: DEFAULT_PITCH,
      targetYaw: DEFAULT_YAW,
      targetPitch: DEFAULT_PITCH,
      panX: 0,
      panY: 0,
      targetPanX: 0,
      targetPanY: 0,
      zoom: 1,
      targetZoom: 1,
      time: 0,
      theater: false,
      inspectorHidden: false,
      dragging: false,
      dragMoved: false,
      dragShift: false,
      dragStartX: 0,
      dragStartY: 0,
      startYaw: DEFAULT_YAW,
      startPitch: DEFAULT_PITCH,
      panStartX: 0,
      panStartY: 0,
      palette: readPalette()
    };

    var rafId = null;
    var lastTs = 0;

    container.replaceChildren();
    var countPill = el('span', { className: 'sky-count', id: 'sky-count-pill', text: 'Core · 7 patterns · 7 products · 18 infected portals · 54 deep cases' });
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
        el('h2', { id: 'sky-title', text: '3D Knowledge Universe' }),
        countPill
      ),
      lensWrap
    );

    var storyPills = el('div', { className: 'sky-story-pills' });
    var storyPillBtns = {};
    var autoBtn = el('button', { type: 'button', className: 'sky-story-auto', 'aria-pressed': String(state.autoTour), text: state.autoTour ? 'Auto-tour · 7s' : 'Auto-tour' });
    var storyCaption = el('p', { className: 'sky-story-caption', text: 'Drag to orbit in 3D · Scroll inside canvas to zoom · Pick a storyline ①→⑤.' });
    var storySteps = el('div', { className: 'sky-story-steps' });

    function stopAutoTour() {
      if (!state.autoTour) return;
      state.autoTour = false;
      state.tourElapsed = 0;
      autoBtn.setAttribute('aria-pressed', 'false');
      autoBtn.textContent = 'Auto-tour';
    }

    function renderStoryBar() {
      var story = storylines.find(function (s) { return s.id === state.activeStoryId; });
      Object.keys(storyPillBtns).forEach(function (sid) {
        storyPillBtns[sid].setAttribute('aria-pressed', String(sid === state.activeStoryId));
      });
      storySteps.replaceChildren();
      if (!story) {
        storyCaption.textContent = 'Drag to orbit in 3D · Wheel inside canvas to zoom (68%–350%) · Click any node.';
        return;
      }
      var curStep = story.steps && story.steps[state.storyStepIdx];
      storyCaption.textContent = (curStep && curStep.caption) || story.subtitle || '';
      (story.steps || []).forEach(function (st, idx) {
        var b = el('button', { type: 'button', 'aria-current': idx === state.storyStepIdx ? 'step' : null },
          el('span', { className: 'sky-step-badge', text: STEP_NUMERALS[idx] || String(idx + 1) }),
          st.label
        );
        b.addEventListener('click', function () {
          stopAutoTour();
          state.storyStepIdx = idx;
          selectNode(st.nodeId, false);
          renderStoryBar();
        });
        storySteps.appendChild(b);
      });
    }

    storylines.forEach(function (s) {
      var b = el('button', { type: 'button', 'aria-pressed': String(s.id === state.activeStoryId), text: s.title });
      b.addEventListener('click', function () {
        stopAutoTour();
        if (state.activeStoryId === s.id) {
          state.activeStoryId = null;
          state.storyStepIdx = 0;
        } else {
          state.activeStoryId = s.id;
          state.storyStepIdx = 0;
          var first = s.steps && s.steps[0];
          if (first) selectNode(first.nodeId, false);
        }
        renderStoryBar();
        draw();
      });
      storyPillBtns[s.id] = b;
      storyPills.appendChild(b);
    });

    autoBtn.addEventListener('click', function () {
      if (state.autoTour) { stopAutoTour(); return; }
      if (!state.activeStoryId && storylines.length) {
        state.activeStoryId = storylines[0].id;
        state.storyStepIdx = 0;
      }
      state.autoTour = true;
      state.tourElapsed = 0;
      autoBtn.setAttribute('aria-pressed', 'true');
      autoBtn.textContent = 'Auto-tour · 7s';
      var cur = storylines.find(function (s) { return s.id === state.activeStoryId; });
      if (cur && cur.steps && cur.steps[state.storyStepIdx]) {
        selectNode(cur.steps[state.storyStepIdx].nodeId, false);
      }
      renderStoryBar();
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
      'aria-label': 'Interactive 3D elliptical orbital map of Zebra TechDocs Core, 7 systemic patterns, 7 product planets, 14 live portals, and studied forum threads.'
    });
    var canvasBadge = el('span', { className: 'sky-canvas-badge', text: 'Drag to orbit 3D · Wheel here zooms (68%–350%) · Shift+drag pans' });
    var skyWindow = el('div', { className: 'sky-window' }, canvas, canvasBadge);

    var pauseBtn = el('button', { type: 'button', text: state.paused ? 'Play' : 'Pause', 'aria-pressed': String(state.paused) });
    var zoomOutBtn = el('button', { type: 'button', text: '−', 'aria-label': 'Zoom out' });
    var zoomLbl = el('span', { className: 'sky-zoom-label', text: '100%' });
    var zoomInBtn = el('button', { type: 'button', text: '+', 'aria-label': 'Zoom in' });
    var lodPill = el('span', { className: 'sky-lod-pill', text: 'System view' });
    var cur225Btn = el('button', { type: 'button', className: 'sky-scope-btn', 'aria-pressed': 'false', text: '+ 225 Curated' });
    var mc599Btn = el('button', { type: 'button', className: 'sky-scope-btn', 'aria-pressed': 'false', text: '+ 905 MC SW Halos' });
    var inspectorToggleBtn = el('button', { type: 'button', 'aria-pressed': 'false', text: 'Hide panel' });
    var resetBtn = el('button', { type: 'button', text: 'Reset 3D' });
    var theaterBtn = el('button', { type: 'button', className: 'sky-theater', 'aria-pressed': 'false', text: 'Full view' });
    var toolbar = el('div', { className: 'sky-tools' }, pauseBtn, zoomOutBtn, zoomLbl, zoomInBtn, lodPill, cur225Btn, mc599Btn, inspectorToggleBtn, resetBtn, theaterBtn);

    var stage = el('div', { className: 'sky-stage' }, storyBar, skyWindow, toolbar);

    var jumpSelect = el('select', { id: 'sky-jump', className: 'sky-jump', 'aria-label': 'Jump to any pattern, product, portal, finding, or case' });
    jumpSelect.addEventListener('change', function () { stopAutoTour(); if (jumpSelect.value) selectNode(jumpSelect.value, false); });

    var legend = el('details', { className: 'sky-key' },
      el('summary', { text: '3D Orbital Legend' }),
      el('div', { className: 'sky-key-grid' },
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-planet' }), 'Product planet'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-finding' }), 'Live finding / diff'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-danger' }), 'Infected portal (JS)'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-ok' }), 'Clear / Live 200'),
        el('span', { className: 'sky-key-item' }, el('span', { className: 'legend-swatch sw-warn' }), 'Needs info / HTML')
      )
    );

    var detailsBox = el('div', { className: 'sky-details', id: 'sky-inspector-details', 'aria-live': 'polite' });
    var inspector = el('aside', { className: 'sky-inspector', 'aria-label': 'Selected node details' },
      el('div', { className: 'sky-inspector-head' },
        el('h3', { text: 'Inspector' }),
        el('small', { text: 'Wave 1 · Dec 27, 2026' })
      ),
      jumpSelect,
      legend,
      detailsBox
    );

    var shell = el('div', { className: 'sky-shell' }, stage, inspector);
    container.appendChild(head);
    container.appendChild(shell);

    cur225Btn.addEventListener('click', function () {
      stopAutoTour();
      state.show225 = !state.show225;
      cur225Btn.setAttribute('aria-pressed', String(state.show225));
      syncCountsAndSelect();
      renderInspector();
      draw();
    });

    mc599Btn.addEventListener('click', function () {
      stopAutoTour();
      state.show599Halos = !state.show599Halos;
      mc599Btn.setAttribute('aria-pressed', String(state.show599Halos));
      syncCountsAndSelect();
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
        if (n.excludedRfid) return state.show225;
        return n.cohort === 'core54' || state.show225;
      }
      return true;
    }

    function isNodeDimmed(n) {
      if (state.patternLens === 'all') return false;
      if (n.kind === 'core' || n.kind === 'product') return false;
      return n.patternKey !== state.patternLens;
    }

    function syncCountsAndSelect() {
      var visInScope = 0, visRfid = 0;
      graph.nodes.forEach(function (n) {
        if (n.kind === 'case' && isNodeVisible(n) && !n.raw.redactedNoUrl && n.cohort !== 'historicalSO') {
          if (n.excludedRfid) visRfid++;
          else visInScope++;
        }
      });
      var parts = ['7 patterns', '7 products', '18 infected portals'];
      if (state.show599Halos) parts.push('905 MC SW halos');
      parts.push(state.show225 ? (visInScope + ' curated + ' + visRfid + ' RFID') : '54 deep cases');
      countPill.textContent = parts.join(' · ');

      var curVal = state.selectedId;
      jumpSelect.replaceChildren();
      [
        { label: 'Central Core', items: graph.nodes.filter(function (n) { return n.kind === 'core'; }) },
        { label: 'Systemic Patterns (7)', items: graph.nodes.filter(function (n) { return n.kind === 'pattern'; }) },
        { label: 'In-Scope Products (7)', items: graph.nodes.filter(function (n) { return n.kind === 'product'; }) },
        { label: 'Infected Live Portals (14)', items: graph.nodes.filter(function (n) { return n.kind === 'portal'; }) },
        { label: 'Confirmed Live Disagreements (9)', items: graph.nodes.filter(function (n) { return n.kind === 'finding'; }) },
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
      var n = graph.nodeMap[state.selectedId] || graph.nodeMap['core:zebra'];
      detailsBox.replaceChildren();
      if (!n) return;

      var metaRow = el('div', { className: 'sky-meta-row' });
      var kindLabel = n.kind === 'core' ? 'Central hub'
        : n.kind === 'pattern' ? 'Systemic pattern'
        : n.kind === 'product' ? 'Zebra product'
        : n.kind === 'portal' ? 'Live portal'
        : n.kind === 'finding' ? 'Live disagreement'
        : (n.excludedRfid ? 'Excluded control (RFID)' : 'Forum case');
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
      if (n.kind === 'core' || (n.kind === 'pattern' && ['collision', 'clarity', 'scope', 'seo'].indexOf(n.patternKey) !== -1)) {
        var fixBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Open Live Findings →' });
        fixBtn.addEventListener('click', function () { if (opts.onJumpToDiff) opts.onJumpToDiff('live-techdocs-audit'); });
        actions.appendChild(fixBtn);
      } else if (n.kind === 'pattern') {
        var fBtn = el('button', { type: 'button', className: 'btn-primary btn-sm', text: 'Explore Cases →' });
        fBtn.addEventListener('click', function () { if (opts.onFilterCasesByPattern) opts.onFilterCasesByPattern(n.patternKey === 'intake' ? 'insufficient_info' : n.patternKey); });
        actions.appendChild(fBtn);
      } else if (n.kind === 'portal') {
        if (n.raw && isSafeUrl(n.raw.url)) {
          actions.appendChild(el('a', { className: 'btn-primary btn-sm', href: n.raw.url, target: '_blank', rel: 'noopener noreferrer', text: 'Verify Live Portal ↗' }));
        }
        var gBtn = el('button', { type: 'button', className: 'btn-secondary btn-sm', text: 'CI Gate →' });
        gBtn.addEventListener('click', function () { if (opts.onJumpToDiff) opts.onJumpToDiff('gate-banner-anchor'); });
        actions.appendChild(gBtn);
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

      var neighbors = [], seenN = Object.create(null);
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
          : 'Complete Wave 1 sweep Dec 27, 2026 · 0 Zebra-approved edits'
      }));
    }

    function project3D(wx, wy, wz, w, h) {
      var cy = Math.cos(state.yaw);
      var sy = Math.sin(state.yaw);
      var rx = wx * cy + wz * sy;
      var rz0 = -wx * sy + wz * cy;
      var cp = Math.cos(state.pitch);
      var sp = Math.sin(state.pitch);
      var upCam = wy * cp + rz0 * sp;
      var zCam = rz0 * cp - wy * sp;
      var persp = FOCAL / Math.max(1.3, FOCAL + zCam);
      var baseUnit = Math.min(w * 0.45, (h - 24) * 0.56);
      var unit = Math.max(108, baseUnit) * state.zoom;
      return {
        x: w * 0.5 + state.panX + rx * unit * persp,
        y: (h - 14) * 0.5 + state.panY - upCam * unit * persp,
        zCam: zCam,
        persp: persp,
        unit: unit
      };
    }

    function updateWorldPositions() {
      // First pass: core, patterns, products, findings, free outer cases
      graph.nodes.forEach(function (n) {
        if (n.kind === 'core') {
          n.wx = 0; n.wy = 0; n.wz = 0;
        } else if (!n.parentId) {
          var pos = orbit3D(n.a, n.inc || 0, n.asc || 0, n.basePhase + (n.omega || 0) * state.time, 0);
          n.wx = pos.wx; n.wy = pos.wy; n.wz = pos.wz;
        }
      });
      // Second pass: satellites (14 portals + Core 54 cases) orbiting parent product planets
      var moonBoost = 1 + clamp((state.zoom - 1.0) * 0.28, 0, 0.55);
      graph.nodes.forEach(function (n) {
        if (!n.parentId) return;
        var parent = graph.nodeMap[n.parentId] || graph.nodeMap['core:zebra'];
        var off = orbit3D((n.moonR || 0.09) * moonBoost, n.moonInc || 0, n.moonAsc || 0, (n.moonPhase || 0) + (n.moonOmega || 0.04) * state.time, 0);
        n.wx = parent.wx + off.wx;
        n.wy = parent.wy + off.wy;
        n.wz = parent.wz + off.wz;
      });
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

    function draw3DRing(ctx, w, h, a, inc, asc, color, dash, alpha) {
      ctx.save();
      ctx.beginPath();
      var steps = 72;
      for (var k = 0; k <= steps; k++) {
        var th = (k / steps) * TURN;
        var p3 = orbit3D(a, inc, asc, th, 0);
        var sp = project3D(p3.wx, p3.wy, p3.wz, w, h);
        if (k === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha || 1;
      ctx.lineWidth = 1;
      if (dash) ctx.setLineDash(dash);
      ctx.stroke();
      ctx.restore();
    }

    function drawActiveStoryArcs(ctx, w, h, pal, phase) {
      var story = storylines.find(function (s) { return s.id === state.activeStoryId; });
      if (!story || !story.steps || story.steps.length < 2) return;
      var stepNodes = [];
      story.steps.forEach(function (st) {
        var nd = graph.nodeMap[st.nodeId];
        if (nd && isNodeVisible(nd)) stepNodes.push(nd);
      });
      if (stepNodes.length < 2) return;

      var storyCol = pal.accent;
      var hops = [];
      for (var i = 0; i < stepNodes.length - 1; i++) {
        var A = stepNodes[i];
        var B = stepNodes[i + 1];
        var dx = B.wx - A.wx, dz = B.wz - A.wz;
        var dLen = Math.hypot(dx, dz) || 0.2;
        var nx = -dz / dLen, nz = dx / dLen;
        var bow = Math.min(0.14, dLen * 0.28) * (i % 2 ? 1 : -1);
        var lift = Math.min(0.18, 0.07 + dLen * 0.24);
        var M = { wx: (A.wx + B.wx) * 0.5 + nx * bow, wy: (A.wy + B.wy) * 0.5 + lift, wz: (A.wz + B.wz) * 0.5 + nz * bow };
        var pts = [];
        for (var k = 0; k <= 24; k++) {
          var u = k / 24, inv = 1 - u;
          var wx = inv * inv * A.wx + 2 * inv * u * M.wx + u * u * B.wx;
          var wy = inv * inv * A.wy + 2 * inv * u * M.wy + u * u * B.wy;
          var wz = inv * inv * A.wz + 2 * inv * u * M.wz + u * u * B.wz;
          pts.push(project3D(wx, wy, wz, w, h));
        }
        hops.push({ A: A, B: B, M: M, pts: pts });
      }

      if (phase === 'ribbons') {
        hops.forEach(function (hop) {
          // Warm paper halo
          ctx.save();
          ctx.beginPath();
          hop.pts.forEach(function (pt, idx) { if (idx === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
          ctx.strokeStyle = pal.elevated;
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = 4.6;
          ctx.stroke();

          // Mineral ink glowing arc
          ctx.strokeStyle = storyCol;
          ctx.globalAlpha = 0.9;
          ctx.lineWidth = 2.1;
          ctx.stroke();

          // Mid-span directional chevron
          var mi = Math.floor(hop.pts.length * 0.54);
          var p0 = hop.pts[Math.max(0, mi - 1)];
          var p1 = hop.pts[Math.min(hop.pts.length - 1, mi + 1)];
          var ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
          ctx.translate(hop.pts[mi].x, hop.pts[mi].y);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(-4.8, -3.2); ctx.lineTo(2.6, 0); ctx.lineTo(-4.8, 3.2);
          ctx.strokeStyle = storyCol;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        });
        return;
      }

      // Foreground: Dual traveling pulse dots along the 3D Bezier curve
      var H = hops.length;
      for (var b = 0; b < 2; b++) {
        var prog = ((state.time * 0.24 + b * 0.5) % 1) * H;
        var hIdx = Math.min(H - 1, Math.floor(prog));
        var u = prog - hIdx;
        var hop = hops[hIdx];
        var inv = 1 - u;
        var wx = inv * inv * hop.A.wx + 2 * inv * u * hop.M.wx + u * u * hop.B.wx;
        var wy = inv * inv * hop.A.wy + 2 * inv * u * hop.M.wy + u * u * hop.B.wy;
        var wz = inv * inv * hop.A.wz + 2 * inv * u * hop.M.wz + u * u * hop.B.wz;
        var pt = project3D(wx, wy, wz, w, h);

        ctx.save();
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 6.2, 0, TURN);
        ctx.fillStyle = storyCol; ctx.globalAlpha = 0.24; ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.4, 0, TURN);
        ctx.fillStyle = pal.elevated; ctx.fill();
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.1, 0, TURN);
        ctx.fillStyle = storyCol; ctx.fill();
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 1.2, 0, TURN);
        ctx.fillStyle = pal.elevated; ctx.fill();
        ctx.restore();
      }
    }

    function draw() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = canvas.width / dpr;
      var h = canvas.height / dpr;
      if (w <= 0 || h <= 0) return;
      var ctx = canvas.getContext('2d');
      var pal = state.palette;

      updateWorldPositions();

      ctx.save();
      ctx.scale(dpr, dpr);

      // Sunlit Paper 2.0 / Midnight radial sky wash
      var grad = ctx.createRadialGradient(w * 0.5, h * 0.46, 18, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      grad.addColorStop(0, pal.bgA);
      grad.addColorStop(0.75, pal.bgB);
      grad.addColorStop(1, pal.bgC);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle archival paper stars
      for (var si = 0; si < 32; si++) {
        var sx = (((si * 0.6180339 + 0.13) % 1) * w - state.yaw * 22 + w) % w;
        var sy = (((si * 0.41391 + 0.09) % 1) * h + (state.pitch - DEFAULT_PITCH) * 20 + h) % h;
        ctx.beginPath();
        ctx.arc(sx, sy, si % 5 === 0 ? 1.25 : 0.75, 0, TURN);
        ctx.fillStyle = pal.muted;
        ctx.globalAlpha = si % 5 === 0 ? 0.24 : 0.14;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 3D tilted elliptical orbital rings
      draw3DRing(ctx, w, h, 0.43, 0.05, 0.35, pal.orbit, [4, 5], 0.9);
      draw3DRing(ctx, w, h, 0.60, -0.05, 1.25, pal.orbit, [3, 6], 0.65);
      draw3DRing(ctx, w, h, 0.78, 0.08, 0.35, pal.orbit, [5, 6], 0.95);
      draw3DRing(ctx, w, h, 0.78, -0.10, 1.15, pal.orbit, [2, 6], 0.55);
      if (state.show225) draw3DRing(ctx, w, h, 0.96, -0.05, 1.2, pal.orbit, [2, 7], 0.55);

      var posMap = Object.create(null);
      var radMap = Object.create(null);
      graph.nodes.forEach(function (n) {
        if (!isNodeVisible(n)) return;
        var sp = project3D(n.wx, n.wy, n.wz, w, h);
        posMap[n.id] = sp;
        var rScale = clamp(sp.persp * Math.pow(state.zoom, 0.35), 0.72, 1.45);
        radMap[n.id] = Math.max(3.2, n.baseRadius * rScale);
      });

      // Optional 599 MC SW proportional density halos around each Product Planet
      if (state.show599Halos) {
        graph.nodes.forEach(function (n) {
          if (n.kind !== 'product' || !posMap[n.id]) return;
          var sp = posMap[n.id];
          var hr = Math.sqrt(n.mc599 || 18) * 3.1 * sp.persp * Math.pow(state.zoom, 0.32);
          ctx.save();
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, hr, 0, TURN);
          ctx.fillStyle = pal.fix;
          ctx.globalAlpha = 0.09;
          ctx.fill();
          ctx.strokeStyle = pal.fix;
          ctx.globalAlpha = 0.34;
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 3]);
          ctx.stroke();
          // Missing-version proportion arc in Mineral Ochre
          var missFrac = (n.missing599 || 0) / Math.max(1, n.mc599 || 1);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, hr, -PI * 0.5, -PI * 0.5 + TURN * missFrac);
          ctx.strokeStyle = pal.warn;
          ctx.globalAlpha = 0.78;
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        });
      }

      // Highlight structural edges around selected / hovered node
      graph.edges.forEach(function (e) {
        var p1 = posMap[e.from];
        var p2 = posMap[e.to];
        if (!p1 || !p2) return;
        var hot = e.from === state.selectedId || e.to === state.selectedId || (state.hoverId && (e.from === state.hoverId || e.to === state.hoverId));
        if (!hot && e.kind !== 'core') return;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = hot ? pal.accent : pal.line;
        ctx.globalAlpha = hot ? 0.55 : 0.28;
        ctx.lineWidth = hot ? 1.45 : 0.8;
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      // Active 3D Bezier Storyline ribbons (behind nodes)
      drawActiveStoryArcs(ctx, w, h, pal, 'ribbons');

      // Depth-sorted rendering (back zCam -> front zCam)
      var visibleNodes = graph.nodes.filter(isNodeVisible).sort(function (a, b) {
        return (posMap[b.id].zCam - posMap[a.id].zCam);
      });

      var obstacles = [];
      visibleNodes.forEach(function (n) {
        if (n.kind !== 'case') {
          var sp = posMap[n.id];
          obstacles.push({ id: n.id, cx: sp.x, cy: sp.y, r: radMap[n.id] + 4 });
        }
      });

      visibleNodes.forEach(function (n) {
        var sp = posMap[n.id];
        var r = radMap[n.id];
        var dimmed = isNodeDimmed(n);
        var isSel = n.id === state.selectedId;
        var isHov = n.id === state.hoverId;
        var col = toneColor(pal, n.tone);

        ctx.save();
        ctx.globalAlpha = dimmed ? 0.16 : 1;

        // Soft paper depth shadow for major bodies
        if (n.kind === 'core' || n.kind === 'pattern' || n.kind === 'product') {
          ctx.beginPath();
          ctx.ellipse(sp.x + r * 0.16, sp.y + r * 0.22, r * 0.94, r * 0.78, 0.2, 0, TURN);
          ctx.fillStyle = pal.ink;
          ctx.globalAlpha = dimmed ? 0.03 : 0.10;
          ctx.fill();
          ctx.globalAlpha = dimmed ? 0.16 : 1;
        }

        if (isSel || isHov) {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r + 6.5, 0, TURN);
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.22;
          ctx.fill();
          ctx.globalAlpha = dimmed ? 0.16 : 1;
        }

        if (n.kind === 'core') {
          // Central Zebra TechDocs Core archival compass reticle
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r + 5, 0, TURN);
          ctx.strokeStyle = pal.accent; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, TURN);
          ctx.fillStyle = pal.elevated; ctx.fill();
          ctx.lineWidth = isSel ? 2.8 : 2; ctx.strokeStyle = pal.accent; ctx.stroke();
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r * 0.44, 0, TURN);
          ctx.fillStyle = pal.accent; ctx.fill();
        } else if (n.kind === 'pattern') {
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, TURN);
          ctx.fillStyle = col; ctx.fill();
          ctx.lineWidth = isSel ? 2.6 : 1.5; ctx.strokeStyle = pal.elevated; ctx.stroke();
          ctx.font = '700 12px "Atkinson Hyperlegible Mono", monospace';
          ctx.fillStyle = pal.isDark ? '#121417' : '#fdfdfb';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(n.badgeText, sp.x, sp.y + 0.5);
        } else if (n.kind === 'product') {
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, TURN);
          ctx.fillStyle = pal.elevated; ctx.fill();
          ctx.lineWidth = isSel ? 2.5 : 1.7; ctx.strokeStyle = isSel ? pal.accent : pal.ink; ctx.stroke();
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r * 0.42, 0, TURN);
          ctx.fillStyle = isSel ? pal.accent : pal.fix; ctx.fill();
        } else if (n.kind === 'portal') {
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, TURN);
          ctx.fillStyle = col; ctx.fill();
          ctx.lineWidth = isSel ? 2.2 : 1.1; ctx.strokeStyle = pal.elevated; ctx.stroke();
        } else if (n.kind === 'finding') {
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(PI / 4);
          ctx.fillStyle = col; ctx.strokeStyle = pal.elevated;
          ctx.lineWidth = isSel ? 2.4 : 1.2;
          ctx.beginPath(); ctx.rect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56);
          ctx.fill(); ctx.stroke();
          ctx.restore();
          ctx.font = '700 11px "Atkinson Hyperlegible Mono", monospace';
          ctx.fillStyle = pal.isDark ? '#121417' : '#fdfdfb';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(n.pinText, sp.x, sp.y + 0.5);
        } else {
          ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, TURN);
          ctx.fillStyle = n.excludedRfid ? pal.elevated : col;
          ctx.fill();
          ctx.lineWidth = isSel ? 2 : 0.8;
          ctx.strokeStyle = n.excludedRfid ? pal.neutral : (isSel ? pal.ink : pal.elevated);
          ctx.stroke();
        }
        ctx.restore();
      });

      // Foreground traveling pulse beads on active storyline
      drawActiveStoryArcs(ctx, w, h, pal, 'foreground');

      // Priority-sorted collision-free >= 12px pill solver (0 collisions at 1440/1024/390!)
      var centerSp = posMap['core:zebra'] || { x: w * 0.5, y: h * 0.5 };
      var labelJobs = [];
      visibleNodes.forEach(function (n) {
        var sp = posMap[n.id];
        var isSel = n.id === state.selectedId;
        var isHov = n.id === state.hoverId;
        var dimmed = isNodeDimmed(n);
        if (n.kind === 'core') {
          labelJobs.push({ id: n.id, prio: 0, cx: sp.x, cy: sp.y, r: radMap[n.id], text: 'Zebra Core', font: '700 12px "Atkinson Hyperlegible Next", sans-serif', padX: 7, padY: 3, lineH: 14, color: pal.accent, border: pal.accent, dimmed: false });
        } else if (n.kind === 'pattern') {
          labelJobs.push({ id: n.id, prio: isSel ? 0 : 1, cx: sp.x, cy: sp.y, r: radMap[n.id], text: n.label, font: '600 12px "Atkinson Hyperlegible Next", sans-serif', padX: 6.5, padY: 3, lineH: 14, color: pal.ink, border: isSel ? toneColor(pal, n.tone) : pal.line, dimmed: dimmed });
        } else if (n.kind === 'product' && w >= 420) {
          var pLbl = state.show599Halos ? (n.label + ' (' + n.mc599 + ')') : n.label;
          labelJobs.push({ id: n.id, prio: isSel ? 0 : 2, cx: sp.x, cy: sp.y, r: radMap[n.id], text: pLbl, font: '600 12px "Atkinson Hyperlegible Next", sans-serif', padX: 6, padY: 3, lineH: 14, color: pal.ink, border: isSel ? pal.accent : pal.line, dimmed: dimmed });
        } else if (n.kind === 'portal' && (isSel || isHov || state.zoom >= 1.45)) {
          labelJobs.push({ id: n.id, prio: isSel || isHov ? 0 : 3, cx: sp.x, cy: sp.y, r: radMap[n.id], text: n.label, font: '600 12px "Atkinson Hyperlegible Mono", monospace', padX: 6, padY: 3, lineH: 14, color: toneColor(pal, n.tone), border: toneColor(pal, n.tone), dimmed: dimmed });
        } else if (n.kind === 'finding' && (isSel || isHov || state.zoom >= 1.35)) {
          labelJobs.push({ id: n.id, prio: isSel || isHov ? 0 : 3, cx: sp.x, cy: sp.y, r: radMap[n.id], text: n.label, font: '600 12px "Atkinson Hyperlegible Mono", monospace', padX: 6, padY: 3, lineH: 14, color: pal.accent, border: pal.accent, dimmed: dimmed });
        } else if (n.kind === 'case' && (isSel || isHov || state.zoom >= 2.25)) {
          labelJobs.push({ id: n.id, prio: isSel || isHov ? 0 : 4, cx: sp.x, cy: sp.y, r: radMap[n.id], text: n.label, font: '500 12px "Atkinson Hyperlegible Next", sans-serif', padX: 6, padY: 3, lineH: 14, color: pal.ink, border: pal.line, dimmed: dimmed });
        }
      });
      labelJobs.sort(function (a, b) { return a.prio - b.prio; });

      var placedRects = [];
      var placedDraws = [];
      labelJobs.forEach(function (job) {
        ctx.font = job.font;
        var bw = Math.ceil(ctx.measureText(job.text).width + job.padX * 2);
        var bh = Math.ceil(job.lineH + job.padY * 2);
        var outAng = job.id === 'core:zebra' ? PI * 0.5 : Math.atan2(job.cy - centerSp.y, job.cx - centerSp.x);
        var offs = [0, 0.38, -0.38, 0.78, -0.78, 1.25, -1.25, 1.65, -1.65, PI];
        var dists = [job.r + 14, job.r + 27, job.r + 40];
        var best = null;
        for (var di = 0; di < dists.length && !best; di++) {
          for (var ai = 0; ai < offs.length; ai++) {
            var ang = outAng + offs[ai];
            var rx = clamp(job.cx + Math.cos(ang) * dists[di] - bw * 0.5 + Math.cos(ang) * bw * 0.26, 8, w - bw - 8);
            var ry = clamp(job.cy + Math.sin(ang) * dists[di] - bh * 0.5 + Math.sin(ang) * bh * 0.24, 8, h - bh - 42);
            var cand = { x: rx, y: ry, w: bw, h: bh };
            var hit = placedRects.some(function (pr) { return rectsOverlap(cand, pr, 7); }) ||
              obstacles.some(function (ob) { return ob.id !== job.id && rectHitsCircle(cand, ob.cx, ob.cy, ob.r, 4); });
            if (!hit) { best = cand; break; }
          }
        }
        if (best) { placedRects.push(best); placedDraws.push({ job: job, rect: best }); }
      });

      placedDraws.forEach(function (d) {
        ctx.save();
        ctx.fillStyle = pal.elevated;
        ctx.globalAlpha = d.job.dimmed ? 0.34 : 0.96;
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
      var best = null, bestDist = Infinity;
      graph.nodes.forEach(function (n) {
        if (!isNodeVisible(n)) return;
        var sp = project3D(n.wx, n.wy, n.wz, w, h);
        var dist = Math.hypot(sx - sp.x, sy - sp.y);
        var hitR = Math.max(13, n.baseRadius * sp.persp * 1.25 + 4);
        if (dist <= hitR && dist < bestDist) { bestDist = dist; best = n; }
      });
      return best;
    }

    function selectNode(id) {
      if (!graph.nodeMap[id]) return;
      state.selectedId = id;
      jumpSelect.value = id;
      renderInspector();
      draw();
    }

    function setPatternLens(patternKey) {
      state.patternLens = patternKey || 'all';
      Object.keys(lensButtons).forEach(function (k) { lensButtons[k].setAttribute('aria-pressed', String(k === state.patternLens)); });
      draw();
    }

    function updateLodAndZoomUi() {
      zoomLbl.textContent = Math.round(state.targetZoom * 100) + '%';
      lodPill.textContent = state.targetZoom >= 2.25 ? 'Case titles' : (state.targetZoom >= 1.35 ? 'Portals & Findings' : 'System view');
    }

    function setZoom(z, pivotX, pivotY) {
      var nextZ = clamp(z, MIN_ZOOM, MAX_ZOOM);
      var rect = canvas.getBoundingClientRect();
      if (typeof pivotX === 'number' && typeof pivotY === 'number' && rect.width > 0 && rect.height > 0) {
        var cx = rect.width * 0.5 + state.targetPanX;
        var cy = (rect.height - 14) * 0.5 + state.targetPanY;
        var ratio = nextZ / Math.max(0.1, state.targetZoom);
        state.targetPanX = clamp(state.targetPanX + (pivotX - cx) * (1 - ratio), -rect.width * 0.45 * nextZ, rect.width * 0.45 * nextZ);
        state.targetPanY = clamp(state.targetPanY + (pivotY - cy) * (1 - ratio), -rect.height * 0.45 * nextZ, rect.height * 0.45 * nextZ);
      }
      state.targetZoom = nextZ;
      updateLodAndZoomUi();
      draw();
    }

    // Canvas-ONLY wheel zoom (68%-350%, 0px window scroll hijack outside canvas!)
    canvas.addEventListener('wheel', function (ev) {
      if (ev.ctrlKey || ev.metaKey) return;
      ev.preventDefault();
      stopAutoTour();
      var rect = canvas.getBoundingClientRect();
      var px = ev.clientX - rect.left;
      var py = ev.clientY - rect.top;
      var scale = ev.deltaMode === 1 ? 16 : (ev.deltaMode === 2 ? Math.max(120, rect.height * 0.5) : 1);
      var step = clamp(ev.deltaY * scale, -320, 320);
      setZoom(state.targetZoom * Math.exp(-step * 0.002), px, py);
    }, { passive: false });

    canvas.addEventListener('pointerdown', function (ev) {
      stopAutoTour();
      state.dragging = true;
      state.dragMoved = false;
      state.dragShift = !!ev.shiftKey;
      state.dragStartX = ev.clientX;
      state.dragStartY = ev.clientY;
      state.startYaw = state.targetYaw;
      state.startPitch = state.targetPitch;
      state.panStartX = state.targetPanX;
      state.panStartY = state.targetPanY;
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', function (ev) {
      var rect = canvas.getBoundingClientRect();
      if (state.dragging) {
        var dx = ev.clientX - state.dragStartX;
        var dy = ev.clientY - state.dragStartY;
        if (Math.hypot(dx, dy) > 4) state.dragMoved = true;
        if (state.dragShift) {
          state.targetPanX = clamp(state.panStartX + dx, -rect.width * 0.5 * state.targetZoom, rect.width * 0.5 * state.targetZoom);
          state.targetPanY = clamp(state.panStartY + dy, -rect.height * 0.5 * state.targetZoom, rect.height * 0.5 * state.targetZoom);
        } else {
          state.targetYaw = state.startYaw + dx * 0.007;
          state.targetPitch = clamp(state.startPitch + dy * 0.006, 0.16, 1.32);
        }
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
        if (hit) selectNode(hit.id);
      }
    });
    canvas.addEventListener('pointerleave', function () { state.hoverId = null; draw(); });

    canvas.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
      stopAutoTour();
      if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); setZoom(state.targetZoom * 1.2); }
      else if (ev.key === '-') { ev.preventDefault(); setZoom(state.targetZoom / 1.2); }
      else if (ev.key === '0' || ev.key === 'r' || ev.key === 'R') { ev.preventDefault(); resetBtn.click(); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); state.targetYaw += 0.16; }
      else if (ev.key === 'ArrowRight') { ev.preventDefault(); state.targetYaw -= 0.16; }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); state.targetPitch = clamp(state.targetPitch - 0.1, 0.16, 1.32); }
      else if (ev.key === 'ArrowDown') { ev.preventDefault(); state.targetPitch = clamp(state.targetPitch + 0.1, 0.16, 1.32); }
    });

    pauseBtn.addEventListener('click', function () {
      stopAutoTour();
      state.paused = !state.paused;
      pauseBtn.textContent = state.paused ? 'Play' : 'Pause';
      pauseBtn.setAttribute('aria-pressed', String(state.paused));
    });
    zoomInBtn.addEventListener('click', function () { stopAutoTour(); setZoom(state.targetZoom * 1.22); });
    zoomOutBtn.addEventListener('click', function () { stopAutoTour(); setZoom(state.targetZoom / 1.22); });
    resetBtn.addEventListener('click', function () {
      stopAutoTour();
      state.targetYaw = DEFAULT_YAW;
      state.targetPitch = DEFAULT_PITCH;
      state.targetPanX = 0;
      state.targetPanY = 0;
      state.activeStoryId = storylines.length ? storylines[0].id : null;
      state.storyStepIdx = 0;
      setPatternLens('all');
      renderStoryBar();
      setZoom(1);
    });
    theaterBtn.addEventListener('click', function () {
      stopAutoTour();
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
      var visible = !container.closest('[hidden]');
      var lerp = 1 - Math.exp(-10 * dt);
      var moved = false;
      if (Math.abs(state.zoom - state.targetZoom) > 0.001) { state.zoom += (state.targetZoom - state.zoom) * lerp; moved = true; }
      if (Math.abs(state.yaw - state.targetYaw) > 0.0005) { state.yaw += (state.targetYaw - state.yaw) * lerp; moved = true; }
      if (Math.abs(state.pitch - state.targetPitch) > 0.0005) { state.pitch += (state.targetPitch - state.pitch) * lerp; moved = true; }
      if (Math.abs(state.panX - state.targetPanX) > 0.2) { state.panX += (state.targetPanX - state.panX) * lerp; moved = true; }
      if (Math.abs(state.panY - state.targetPanY) > 0.2) { state.panY += (state.targetPanY - state.panY) * lerp; moved = true; }

      if (visible && !state.paused) {
        state.time += dt;
        moved = true;
        if (state.autoTour && storylines.length) {
          state.tourElapsed += dt;
          if (state.tourElapsed >= TOUR_INTERVAL_SEC) {
            state.tourElapsed = 0;
            var curIdx = storylines.findIndex(function (s) { return s.id === state.activeStoryId; });
            var story = storylines[curIdx >= 0 ? curIdx : 0];
            if (story && story.steps && story.steps.length) {
              if (state.storyStepIdx + 1 < story.steps.length) {
                state.storyStepIdx += 1;
              } else {
                var nextS = storylines[(Math.max(0, curIdx) + 1) % storylines.length];
                state.activeStoryId = nextS.id;
                state.storyStepIdx = 0;
                story = nextS;
              }
              var step = story.steps[state.storyStepIdx];
              if (step && graph.nodeMap[step.nodeId]) {
                state.selectedId = step.nodeId;
                jumpSelect.value = step.nodeId;
                renderInspector();
              }
              renderStoryBar();
            }
          }
        }
      }
      if (visible && moved) draw();
      rafId = requestAnimationFrame(tick);
    }

    if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(skyWindow);
    else window.addEventListener('resize', resize);

    syncCountsAndSelect();
    updateLodAndZoomUi();
    renderStoryBar();
    renderInspector();
    resize();
    rafId = requestAnimationFrame(tick);

    return {
      selectNode: function (id) { stopAutoTour(); selectNode(id); },
      setPatternLens: setPatternLens,
      resize: resize,
      refreshTheme: function () { state.palette = readPalette(); draw(); },
      destroy: function () { stopAutoTour(); if (rafId) cancelAnimationFrame(rafId); }
    };
  }

  root.ZebraKnowledgeUniverse = { mount: mount };
})(window);
