// Interactive 3D Perspective Orbital Knowledge Universe <canvas> Controller — v0.61.0
// Sunlit Paper 2.0 / Midnight Ink 2.0 palette, single-source curvedLinks arcs, Keplerian signal comet,
// noopCtx-safe paper drop shadows, zero external dependencies, zero innerHTML, strict single-active-canvas RAF lifecycle.

const FOCAL = 4.2;
const DEFAULT_YAW = -0.24;
const DEFAULT_PITCH = 0.62;
const MIN_PITCH = 0.15;
const MAX_PITCH = 1.38;
const MIN_ZOOM = 0.72;
const MAX_ZOOM = 3.8;
const INERTIA = 0.14;

export const UNIVERSE_CANVAS_PALETTES = Object.freeze({
  light: Object.freeze({
    fixes: '#a84a28',
    ready: '#1f6354',
    info: '#8c5a18',
    analyzing: '#002fa7',
    guide: '#002fa7',
    quarantined: '#8c5a18',
    pattern: '#4e4480',
  }),
  dark: Object.freeze({
    fixes: '#e8957e',
    ready: '#6fc7ae',
    info: '#e5be73',
    analyzing: '#8ab0ff',
    guide: '#8ab0ff',
    quarantined: '#e5be73',
    pattern: '#b6addf',
  }),
});

// Keplerian observatory signal comet strictly inside outer orbit ring (aphelion = 0.56 * 1.54 = 0.8624 < 0.94)
export const COMET_ORBIT_PARAMS = Object.freeze({
  a: 0.56,
  e: 0.54,
  inclination: 0.30,
  ascNode: 1.95,
  staticMeanAnomaly: 0.85,
  tailSamples: 7,
});

export function computeKeplerCometPosition(meanAnomaly = COMET_ORBIT_PARAMS.staticMeanAnomaly) {
  const { a, e, inclination, ascNode } = COMET_ORBIT_PARAMS;
  const M = ((Number(meanAnomaly) || 0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  let E = M;
  for (let i = 0; i < 5; i++) {
    E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  const xOrb = a * (Math.cos(E) - e);
  const zOrb = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cosI = Math.cos(inclination);
  const sinI = Math.sin(inclination);
  const y1 = -zOrb * sinI;
  const z1 = zOrb * cosI;
  const cosA = Math.cos(ascNode);
  const sinA = Math.sin(ascNode);
  return {
    x: xOrb * cosA - z1 * sinA,
    y: y1,
    z: xOrb * sinA + z1 * cosA,
  };
}

// Deterministic subtle starfield seeds (zero Math.random visual jitter across frames)
const STAR_SEEDS = Object.freeze(
  Array.from({ length: 48 }, (_, i) => {
    const a = ((i * 2654435761) >>> 0) % 1000 / 1000;
    const b = (((i + 17) * 2246822519) >>> 0) % 1000 / 1000;
    const r = 0.7 + (i % 3) * 0.45;
    const o = 0.16 + (i % 5) * 0.08;
    return Object.freeze({ x: a, y: b, r, o });
  })
);

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function prefersReducedMotion() {
  try {
    return Boolean(globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function nodeMatchesLens(node, lens) {
  if (!lens || lens === 'all') return true;
  if (!node) return false;
  if (Array.isArray(node.lensTags) && node.lensTags.length > 0) {
    return node.lensTags.includes(lens);
  }
  return node.id === 'sun' || node.kind === 'sun';
}

function resolveNodeColor(node, theme, pal) {
  if (!node) return pal.analyzing;
  if (node.id === 'sun' || node.kind === 'sun') return theme.brandColor || pal.analyzing;
  if (node.colorKey && pal[node.colorKey]) return pal[node.colorKey];
  if (node.kind === 'guide' || node.kind === 'moon') return pal.guide;
  if (node.kind === 'quarantined' || node.kind === 'shield') return pal.quarantined;
  if (node.kind === 'pattern' || node.kind === 'constellation') return pal.pattern;
  if (node.dispositionKey && pal[node.dispositionKey]) return pal[node.dispositionKey];
  if (node.tone === 'warn') return pal.fixes;
  if (node.tone === 'ok') return pal.ready;
  if (node.tone === 'neutral') return pal.info;
  return pal.analyzing;
}

function computeOrbitPosition(orbitR, inclination, ascNode, angle) {
  const asc = ascNode || 0;
  const localAngle = angle - asc;
  const x0 = orbitR * Math.cos(localAngle);
  const z0 = orbitR * Math.sin(localAngle);
  const cosI = Math.cos(inclination || 0);
  const sinI = Math.sin(inclination || 0);
  const y1 = -z0 * sinI;
  const z1 = z0 * cosI;
  const cosA = Math.cos(asc);
  const sinA = Math.sin(asc);
  return {
    x: x0 * cosA - z1 * sinA,
    y: y1,
    z: x0 * sinA + z1 * cosA,
  };
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#002fa7').replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(0, 47, 167, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawPaperShadow(ctx, sx, sy, r, zCam, dark) {
  const depthLift = 0.75 + 0.5 * clamp((zCam + 1) / 2, 0, 1);
  const ox = r * 0.18 * depthLift;
  const oy = r * 0.24 * depthLift;
  ctx.fillStyle = dark ? 'rgba(0, 0, 0, 0.24)' : 'rgba(18, 20, 23, 0.10)';
  ctx.beginPath();
  if (typeof ctx.ellipse === 'function') {
    ctx.ellipse(sx + ox, sy + oy, r * 0.92, r * 0.62, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(sx + ox, sy + oy, r * 0.78, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

const COMPACT_LABEL_ALIASES = Object.freeze({
  'EMDK for .NET / Xamarin': 'EMDK (.NET)',
  'EMDK for Android': 'EMDK (Android)',
  'Enterprise Home Screen': 'Home Screen',
  'StageNow 5.4 File Manager Target URI Input Rule': 'SN 5.4 · Target URI',
  'DataWedge 15.0 Intent Output Delivery & SingleTop Setup': 'DW 15 · Intent Output',
  'Removing a Default Web Link in Enterprise Home Screen': 'EHS · Default Web Link',
  'DataWedge 15.0 Get Config Result Extra Name Conflict': 'DW 15 · Get Config Key',
  'Enterprise Browser 3.3 Feature Demo Enable vs Start Behavior': 'EB 3.3 · Enable vs Start',
  'DataWedge 15.0 Soft Scan Trigger Readiness & Result Codes Link': 'DW 15 · Soft Scan Link',
  'Inconsistent API Terms': 'API Key Terms',
  'State & Troubleshooting Steps': 'State & Status',
});

const FULL_LABEL_ALIASES = Object.freeze({
  'StageNow 5.4 File Manager Target URI Input Rule': 'SN 5.4 · Target URI Rule',
  'DataWedge 15.0 Intent Output Delivery & SingleTop Setup': 'DW 15 · Intent Output',
  'Removing a Default Web Link in Enterprise Home Screen': 'EHS · Default Web Link',
  'DataWedge 15.0 Get Config Result Extra Name Conflict': 'DW 15 · Get Config Key',
  'Enterprise Browser 3.3 Feature Demo Enable vs Start Behavior': 'EB 3.3 · Enable vs Start',
  'DataWedge 15.0 Soft Scan Trigger Readiness & Result Codes Link': 'DW 15 · Soft Scan Trigger',
  'State & Troubleshooting Steps': 'State & Troubleshooting',
});

function formatNodeLabel(node, compact) {
  const raw = String(node?.shortLabel || node?.label || '').trim().replace(/_/g, ' ');
  if (!raw) return '';
  if (compact && Object.prototype.hasOwnProperty.call(COMPACT_LABEL_ALIASES, raw)) {
    return COMPACT_LABEL_ALIASES[raw];
  }
  if (!compact && Object.prototype.hasOwnProperty.call(FULL_LABEL_ALIASES, raw)) {
    return FULL_LABEL_ALIASES[raw];
  }
  const maxLen = compact ? 24 : 28;
  if (raw.length <= maxLen) return raw;
  const words = raw.split(/\s+/).filter(Boolean);
  let out = '';
  for (const w of words) {
    const cand = out ? `${out} ${w}` : w;
    if (cand.length <= (compact ? maxLen : maxLen - 1)) {
      out = cand;
    } else {
      break;
    }
  }
  if (compact) {
    return out || (words[0].length <= maxLen + 2 ? words[0] : words[0].slice(0, maxLen));
  }
  return out ? `${out}…` : `${words[0].slice(0, maxLen - 1)}…`;
}

function boxesOverlap(a, b, pad = 3) {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

function boxOverlapArea(a, b, pad = 2) {
  const ox = Math.min(a.x + a.w + pad, b.x + b.w + pad) - Math.max(a.x - pad, b.x - pad);
  const oy = Math.min(a.y + a.h + pad, b.y + b.h + pad) - Math.max(a.y - pad, b.y - pad);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}

function getDefaultZoom(compact) {
  return compact ? 1.18 : 1.16;
}

export function createUniverseController(canvas, { onSelectNode = null, onHoverNode = null, compact = false } = {}) {
  const state = {
    graph: null,
    lens: 'all',
    theme: {
      scheme: 'light',
      brandColor: '#002fa7',
      paperColor: '#fdfdfb',
      inkColor: '#121417',
    },
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    zoom: getDefaultZoom(compact),
    targetYaw: DEFAULT_YAW,
    targetPitch: DEFAULT_PITCH,
    targetZoom: getDefaultZoom(compact),
    simTime: 0,
    lastTs: 0,
    isPlaying: true,
    isActive: false,
    selectedId: null,
    hoveredId: null,
    width: compact ? 340 : 640,
    height: compact ? 240 : 420,
    dpr: 1,
    rafId: 0,
    destroyed: false,
    projected: [],
    outerRingBounds: null,
    lastLinkCount: 0,
    lastUsedCurvedLinks: false,
    lastRenderedLabels: [],
    cometPosition: computeKeplerCometPosition(COMET_ORBIT_PARAMS.staticMeanAnomaly),
  };

  let dragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let resizeObserver = null;
  let pendingResizeRaf = 0;
  const listenerAbort = new AbortController();

  function setCanvasCursor(mode) {
    if (canvas?.setAttribute) {
      canvas.setAttribute('data-cursor', mode);
    }
  }

  function measure() {
    if (!canvas || state.destroyed) return;
    const host = canvas.parentElement || canvas;
    const rect = typeof host.getBoundingClientRect === 'function' ? host.getBoundingClientRect() : null;
    const minW = compact ? 220 : 280;
    const minH = compact ? 220 : 320;
    const w = Math.max(minW, Math.round(rect?.width || state.width || (compact ? 340 : 640)));
    const h = Math.max(minH, Math.round(rect?.height || state.height || (compact ? 240 : 420)));
    const dpr = Math.min(Number(globalThis.devicePixelRatio) || 1, 2);
    state.width = w;
    state.height = h;
    state.dpr = dpr;
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  }

  function projectPoint(wx, wy, wz) {
    const cosY = Math.cos(state.yaw);
    const sinY = Math.sin(state.yaw);
    const cosP = Math.cos(state.pitch);
    const sinP = Math.sin(state.pitch);

    const xYaw = wx * cosY + wz * sinY;
    const zYaw = -wx * sinY + wz * cosY;
    const yCam = wy * cosP - zYaw * sinP;
    const zCam = wy * sinP + zYaw * cosP;
    const xCam = xYaw;

    const denom = Math.max(0.35, FOCAL + zCam);
    const depthFactor = FOCAL / denom;
    const widthFactor = state.width <= 420 ? 0.4 : 0.45;
    const heightFactor = compact ? 0.46 : 0.45;
    const baseScale = Math.min(state.width * widthFactor, state.height * heightFactor);
    const scale = depthFactor * state.zoom * baseScale;
    return {
      sx: state.width * 0.5 + xCam * scale,
      sy: state.height * 0.5 + yCam * scale,
      scale,
      zCam,
      depthFactor,
    };
  }

  function computeWorldPositions() {
    const g = state.graph;
    const posMap = new Map();
    if (!g) return posMap;

    const speedMul = g.isRunning ? 1.85 : 0.65;
    if (g.sun) {
      posMap.set(g.sun.id, { x: 0, y: 0, z: 0, node: g.sun });
    }

    const nodes = Array.isArray(g.nodes) ? g.nodes : [];
    // Pass 1: primary planets, shields, patterns
    for (const n of nodes) {
      if (n.parentId) continue;
      const r = Number.isFinite(n.orbitR) ? n.orbitR : 0.45;
      const ang = (n.phase || 0) + state.simTime * (n.speed ?? 0.14) * speedMul;
      const p = computeOrbitPosition(r, n.inclination || 0, n.ascNode || 0, ang);
      posMap.set(n.id, { ...p, node: n });
    }
    // Pass 2: moons orbiting parent planets
    for (const n of nodes) {
      if (!n.parentId) continue;
      const parent = posMap.get(n.parentId) || { x: 0, y: 0, z: 0 };
      const mr = Number.isFinite(n.moonOrbitR) ? n.moonOrbitR : 0.13;
      const ang = (n.phase || 0) + state.simTime * (n.speed ?? 0.42) * speedMul;
      const rel = computeOrbitPosition(mr, n.inclination ?? 0.32, n.ascNode ?? 0.4, ang);
      posMap.set(n.id, {
        x: parent.x + rel.x,
        y: parent.y + rel.y,
        z: parent.z + rel.z,
        node: n,
      });
    }
    return posMap;
  }

  function drawFrame() {
    if (!canvas || state.destroyed) return;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return;

    const w = state.width;
    const h = state.height;
    const dpr = state.dpr;
    const dark = state.theme.scheme === 'dark';
    const pal = UNIVERSE_CANVAS_PALETTES[dark ? 'dark' : 'light'];
    const paperColor = state.theme.paperColor || (dark ? '#181b20' : '#fdfdfb');
    const inkColor = state.theme.inkColor || (dark ? '#eceae4' : '#121417');
    const brandColor = state.theme.brandColor || (dark ? '#8ab0ff' : '#002fa7');

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 1. Opaque base + calm Sunlit Paper 2.0 / Midnight Ink 2.0 observatory backdrop
    ctx.fillStyle = dark ? '#121417' : paperColor;
    ctx.fillRect(0, 0, w, h);

    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 12, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
    if (dark) {
      bgGrad.addColorStop(0, hexToRgba(brandColor, 0.18));
      bgGrad.addColorStop(0.55, 'rgba(24, 27, 32, 0.72)');
      bgGrad.addColorStop(1, 'rgba(18, 20, 23, 0.96)');
    } else {
      bgGrad.addColorStop(0, hexToRgba(brandColor, 0.065));
      bgGrad.addColorStop(0.55, 'rgba(253, 253, 251, 0.48)');
      bgGrad.addColorStop(1, 'rgba(235, 235, 229, 0.78)');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle deterministic stars / mineral dust specks
    for (const s of STAR_SEEDS) {
      ctx.fillStyle = dark
        ? `rgba(236, 234, 228, ${(s.o * 0.78).toFixed(2)})`
        : `rgba(18, 20, 23, ${(s.o * 0.28).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const g = state.graph;
    if (!g) {
      ctx.restore();
      state.projected = [];
      return;
    }

    // 2. Projected 3D orbit rings (also tracks outerRingBounds for narrow-viewport clearance verification)
    const rings = Array.isArray(g.orbitRings) ? g.orbitRings : [];
    let outerBounds = null;
    for (const ring of rings) {
      const r = Number(ring.orbitR || 0.5);
      const inc = Number(ring.inclination || 0);
      const asc = Number(ring.ascNode || 0);
      const segments = 64;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const pt3 = computeOrbitPosition(r, inc, asc, a);
        const p2 = projectPoint(pt3.x, pt3.y, pt3.z);
        if (ring.dashed || r >= 0.9) {
          if (!outerBounds) {
            outerBounds = { minX: p2.sx, maxX: p2.sx, minY: p2.sy, maxY: p2.sy };
          } else {
            outerBounds.minX = Math.min(outerBounds.minX, p2.sx);
            outerBounds.maxX = Math.max(outerBounds.maxX, p2.sx);
            outerBounds.minY = Math.min(outerBounds.minY, p2.sy);
            outerBounds.maxY = Math.max(outerBounds.maxY, p2.sy);
          }
        }
        if (i === 0) ctx.moveTo(p2.sx, p2.sy);
        else ctx.lineTo(p2.sx, p2.sy);
      }
      if (ring.dashed) ctx.setLineDash([5, 5]);
      ctx.strokeStyle = ring.dashed
        ? hexToRgba(pal.quarantined, dark ? 0.52 : 0.45)
        : dark
        ? 'rgba(243, 243, 240, 0.16)'
        : 'rgba(10, 10, 10, 0.14)';
      ctx.lineWidth = ring.dashed ? 1.35 : 1;
      ctx.stroke();
      ctx.restore();
    }
    state.outerRingBounds = outerBounds;

    // 3. World positions & projections
    const worldMap = computeWorldPositions();
    const projMap = new Map();
    const allProjected = [];
    for (const [id, entry] of worldMap.entries()) {
      const proj = projectPoint(entry.x, entry.y, entry.z);
      const worldR = Number.isFinite(entry.node.radius)
        ? entry.node.radius
        : id === 'sun'
        ? 0.085
        : entry.node.parentId
        ? 0.028
        : 0.048;
      const screenR = clamp(worldR * proj.scale, compact ? 5 : 6, compact ? 22 : 30);
      const item = {
        id,
        node: entry.node,
        world: entry,
        proj,
        screenR,
        color: resolveNodeColor(entry.node, state.theme, pal),
        matchesLens: nodeMatchesLens(entry.node, state.lens),
      };
      projMap.set(id, item);
      allProjected.push(item);
    }

    // 4. Single-source elevated 3D curved constellation arcs + live travelling pulses (NEVER double-drawn)
    const hasCurvedLinks = Array.isArray(g.curvedLinks) && g.curvedLinks.length > 0;
    const links = hasCurvedLinks ? g.curvedLinks : (Array.isArray(g.edges) ? g.edges : []);
    state.lastUsedCurvedLinks = hasCurvedLinks;
    let drawnLinkCount = 0;
    const reduced = prefersReducedMotion();
    for (let eIdx = 0; eIdx < links.length; eIdx++) {
      const link = links[eIdx];
      const a = projMap.get(link.from);
      const b = projMap.get(link.to);
      if (!a || !b) continue;

      const touchedSelection =
        state.selectedId === a.id ||
        state.selectedId === b.id ||
        state.hoveredId === a.id ||
        state.hoveredId === b.id;
      const linkAllowedByLens =
        state.lens === 'all' ||
        (Array.isArray(link.lensTags) && link.lensTags.length > 0
          ? link.lensTags.includes(state.lens)
          : a.matchesLens && b.matchesLens);
      if (!linkAllowedByLens && !touchedSelection) continue;

      drawnLinkCount += 1;
      const highlighted = linkAllowedByLens || touchedSelection;
      const alpha = touchedSelection
        ? (dark ? 0.82 : 0.72)
        : highlighted
        ? (dark ? 0.56 : 0.46)
        : 0.14;
      const lift = Number.isFinite(link.lift) ? link.lift : 0.11;
      const mx = (a.world.x + b.world.x) * 0.5;
      const my = (a.world.y + b.world.y) * 0.5 - lift;
      const mz = (a.world.z + b.world.z) * 0.5;
      const ctrl = projectPoint(mx, my, mz);

      const linkColor =
        link.colorKey && pal[link.colorKey]
          ? pal[link.colorKey]
          : link.kind === 'quarantine'
          ? pal.quarantined
          : link.kind === 'pattern'
          ? pal.pattern
          : b.color;

      ctx.save();
      if (link.dashed === true || link.kind === 'quarantine') ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(a.proj.sx, a.proj.sy);
      ctx.quadraticCurveTo(ctrl.sx, ctrl.sy, b.proj.sx, b.proj.sy);
      ctx.strokeStyle = hexToRgba(linkColor, alpha);
      ctx.lineWidth = touchedSelection ? 2.1 : 1.25;
      ctx.stroke();

      // Travelling mineral light bead along active arcs (paused cleanly under reduced-motion or pause)
      if ((g.isRunning || link.activePulse) && !reduced && highlighted) {
        const rate = g.isRunning ? 0.95 : 0.36;
        const t = (state.simTime * rate + eIdx * 0.19) % 1;
        const u = 1 - t;
        const px = u * u * a.proj.sx + 2 * u * t * ctrl.sx + t * t * b.proj.sx;
        const py = u * u * a.proj.sy + 2 * u * t * ctrl.sy + t * t * b.proj.sy;
        ctx.fillStyle = hexToRgba(linkColor, dark ? 0.34 : 0.24);
        ctx.beginPath();
        ctx.arc(px, py, compact ? 4.4 : 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = linkColor;
        ctx.beginPath();
        ctx.arc(px, py, compact ? 2.3 : 2.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    state.lastLinkCount = drawnLinkCount;

    // 4b. Keplerian signal comet strictly inside outer orbit ring (static pose at M=0.85 when paused/reduced)
    const cometActive = state.isPlaying && !reduced;
    const cometMeanAnomaly = cometActive
      ? COMET_ORBIT_PARAMS.staticMeanAnomaly + state.simTime * (g.isRunning ? 0.95 : 0.38)
      : COMET_ORBIT_PARAMS.staticMeanAnomaly;
    const cometHead3 = computeKeplerCometPosition(cometMeanAnomaly);
    state.cometPosition = cometHead3;
    const cometHead2 = projectPoint(cometHead3.x, cometHead3.y, cometHead3.z);
    const cometColor = dark ? pal.analyzing : brandColor;
    const tailCount = COMET_ORBIT_PARAMS.tailSamples;
    ctx.save();
    for (let s = tailCount; s >= 1; s--) {
      const pPrev = computeKeplerCometPosition(cometMeanAnomaly - (s * 0.095));
      const pCurr = computeKeplerCometPosition(cometMeanAnomaly - ((s - 1) * 0.095));
      const sp1 = projectPoint(pPrev.x, pPrev.y, pPrev.z);
      const sp2 = projectPoint(pCurr.x, pCurr.y, pCurr.z);
      const fade = 1 - s / (tailCount + 1);
      ctx.beginPath();
      ctx.moveTo(sp1.sx, sp1.sy);
      ctx.lineTo(sp2.sx, sp2.sy);
      ctx.strokeStyle = hexToRgba(cometColor, fade * (dark ? 0.65 : 0.52));
      ctx.lineWidth = Math.max(0.8, (compact ? 2.2 : 2.8) * fade);
      ctx.stroke();
    }
    const cometGlow = ctx.createRadialGradient(cometHead2.sx, cometHead2.sy, 0.5, cometHead2.sx, cometHead2.sy, compact ? 7 : 9);
    cometGlow.addColorStop(0, hexToRgba(cometColor, dark ? 0.72 : 0.52));
    cometGlow.addColorStop(1, hexToRgba(cometColor, 0));
    ctx.fillStyle = cometGlow;
    ctx.beginPath();
    ctx.arc(cometHead2.sx, cometHead2.sy, compact ? 7 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark ? '#eceae4' : '#fdfdfb';
    ctx.beginPath();
    ctx.arc(cometHead2.sx, cometHead2.sy, compact ? 2.2 : 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cometColor;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    // 5. Painter's-order back-to-front depth sort (largest zCam = farthest)
    allProjected.sort((a, b) => b.proj.zCam - a.proj.zCam);
    state.projected = allProjected;

    for (const item of allProjected) {
      const { sx, sy } = item.proj;
      const r = item.screenR;
      const isSelected = state.selectedId === item.id;
      const isHovered = state.hoveredId === item.id;
      const isSun = item.id === 'sun' || item.node.kind === 'sun';
      const alpha = item.matchesLens || isSelected || isHovered ? 1 : 0.22;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Subtle directional paper drop shadow beneath Sun, Planets, and Pattern nodes (noopCtx-safe)
      if (isSun || !item.node.parentId) {
        drawPaperShadow(ctx, sx, sy, r, item.proj.zCam, dark);
      }

      // Ambient halo for Sun, selected/hovered, or active running pulse
      if (isSun || isSelected || isHovered) {
        const haloR = r * (isSun ? 2.15 : 1.75);
        const halo = ctx.createRadialGradient(sx, sy, r * 0.35, sx, sy, haloR);
        halo.addColorStop(0, hexToRgba(item.color, isSun ? 0.34 : 0.28));
        halo.addColorStop(1, hexToRgba(item.color, 0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (item.node.kind === 'pattern' || item.node.kind === 'constellation') {
        // Crisp 4-point star / diamond constellation marker
        const d = r * 1.15;
        ctx.beginPath();
        ctx.moveTo(sx, sy - d);
        ctx.lineTo(sx + d * 0.85, sy);
        ctx.lineTo(sx, sy + d);
        ctx.lineTo(sx - d * 0.85, sy);
        ctx.closePath();
        ctx.fillStyle = item.color;
        ctx.fill();
        ctx.strokeStyle = paperColor;
        ctx.lineWidth = isSelected ? 2.4 : 1.4;
        ctx.stroke();
      } else {
        // Shaded 3D orbital sphere with redundant non-color visual cues (colorblind-safe)
        const dispKey = item.node.dispositionKey || '';
        const isQuestion = item.node.kind === 'question';
        const isQuarantined = item.node.kind === 'quarantined' || item.node.kind === 'shield';
        const hasGlyph = isQuestion && (dispKey === 'fixes' || dispKey === 'ready' || dispKey === 'info');
        const hasAnyGlyph = hasGlyph || isQuarantined;

        const grad = ctx.createRadialGradient(
          sx - r * (hasAnyGlyph ? 0.48 : 0.32),
          sy - r * (hasAnyGlyph ? 0.48 : 0.32),
          r * 0.1,
          sx,
          sy,
          r
        );
        grad.addColorStop(0, hasAnyGlyph ? hexToRgba('#FFFFFF', dark ? 0.34 : 0.16) : '#FFFFFF');
        grad.addColorStop(hasAnyGlyph ? 0.28 : 0.28, item.color);
        grad.addColorStop(1, item.color);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isSelected || isHovered ? inkColor : paperColor;
        ctx.lineWidth = isSelected ? 2.6 : isHovered ? 2.1 : 1.3;
        ctx.stroke();

        // Non-color concentric outer rings for hub, Suggested Doc Fix, Needs Info, and Held nodes
        if (isSun) {
          ctx.beginPath();
          ctx.arc(sx, sy, r + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle = hexToRgba(item.color, dark ? 0.85 : 0.72);
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else if (isQuestion && dispKey === 'fixes') {
          ctx.beginPath();
          ctx.arc(sx, sy, r + 3.8, 0, Math.PI * 2);
          ctx.strokeStyle = item.color;
          ctx.lineWidth = 1.7;
          ctx.stroke();
        } else if (isQuestion && dispKey === 'info') {
          ctx.setLineDash([2, 2.5]);
          ctx.beginPath();
          ctx.arc(sx, sy, r + 3.6, 0, Math.PI * 2);
          ctx.strokeStyle = item.color;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (isQuarantined) {
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
          ctx.strokeStyle = item.color;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (item.node.kind === 'product' && Number(item.node.docCount) > 0) {
          ctx.beginPath();
          ctx.arc(sx, sy, r + 3, 0, Math.PI * 2);
          ctx.strokeStyle = hexToRgba(item.color, 0.65);
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }

        // High-contrast centered status glyph (! / ✓ / ? / ×) so status never depends on hue alone
        if (hasGlyph && r >= 5.5) {
          const glyph = dispKey === 'fixes' ? '!' : dispKey === 'ready' ? '✓' : '?';
          const fontPx = Math.round(clamp(r * 1.05, 8, 14));
          ctx.font = `800 ${fontPx}px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = dark ? '#121417' : '#fdfdfb';
          ctx.fillText(glyph, sx, sy + 0.5);
        } else if (isQuarantined && r >= 5) {
          const fontPx = Math.round(clamp(r * 1.02, 7.5, 12));
          ctx.font = `800 ${fontPx}px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = dark ? '#121417' : '#fdfdfb';
          ctx.fillText('×', sx, sy + 0.5);
        }
      }

      ctx.restore();
    }

    // 6. High-contrast --paper pill labels with --ink text, sun/satellite-orb avoidance & 2D overlap culling
    const sunItem = projMap.get('sun') || allProjected.find((it) => it.node.kind === 'sun') || null;
    const sphereObstacles = allProjected.map((it) => {
      const pad = it.id === 'sun' || it.node.kind === 'sun' ? 7 : 5;
      return {
        id: it.id,
        x: it.proj.sx - it.screenR - pad,
        y: it.proj.sy - it.screenR - pad,
        w: (it.screenR + pad) * 2,
        h: (it.screenR + pad) * 2,
      };
    });

    const isReadyAnswerNode = (n) =>
      n?.kind === 'question' && (n.dispositionKey === 'ready' || n.colorKey === 'ready');
    const isFixQuestionNode = (n) =>
      n?.kind === 'question' && (n.dispositionKey === 'fixes' || n.colorKey === 'fixes');
    const isPatternNode = (n) =>
      n?.kind === 'pattern' || n?.kind === 'constellation';

    const labelCandidates = [...allProjected]
      .filter((it) => {
        if (!it.node.label) return false;
        if (it.id === state.selectedId || it.id === state.hoveredId) return true;
        if (it.id === 'sun' || it.node.kind === 'sun') return true;
        if (!it.matchesLens) return false;
        if (compact && it.node.parentId) return false;
        return true;
      })
      .sort((a, b) => {
        const prio = (it) =>
          it.id === 'sun' || it.node.kind === 'sun'
            ? 0
            : it.id === state.selectedId
            ? 1
            : it.id === state.hoveredId
            ? 2
            : isReadyAnswerNode(it.node)
            ? 3
            : isFixQuestionNode(it.node)
            ? 4
            : isPatternNode(it.node)
            ? 5
            : it.node.parentId
            ? 7
            : 6;
        return prio(a) - prio(b) || a.proj.zCam - b.proj.zCam;
      });

    const maxLabels = compact ? 10 : 18;
    const placedBoxes = [];
    const renderedLabels = [];
    let sunLabelBox = null;
    ctx.font = compact
      ? '600 10px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
      : '600 11.5px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    let renderedCount = 0;
    for (const item of labelCandidates) {
      if (renderedCount >= maxLabels) break;
      const text = formatNodeLabel(item.node, compact);
      if (!text) continue;
      const metrics = typeof ctx.measureText === 'function' ? ctx.measureText(text) : { width: text.length * 6.5 };
      const padX = compact ? 6 : 7;
      const boxW = Math.ceil(metrics.width + padX * 2);
      const boxH = compact ? 18 : 21;
      const isSun = item.id === 'sun' || item.node.kind === 'sun';
      const isHovered = item.id === state.hoveredId;
      const isPriority =
        isSun ||
        item.id === state.selectedId ||
        isHovered ||
        isReadyAnswerNode(item.node) ||
        isFixQuestionNode(item.node) ||
        isPatternNode(item.node);
      const gap = 7;
      const farGap = compact ? 18 : 20;

      // Order candidate anchor slots radially away from the center Sun; include outer ring slots to clear satellite orbs
      const dyFromSun = sunItem ? item.proj.sy - sunItem.proj.sy : 1;
      const dxFromSun = sunItem ? item.proj.sx - sunItem.proj.sx : 0;
      const buildSlots = (gDist, outer) =>
        isSun
          ? [
              { x: item.proj.sx - boxW / 2, y: item.proj.sy + item.screenR + gDist, outer },
              { x: item.proj.sx - boxW / 2, y: item.proj.sy - item.screenR - gDist - boxH, outer },
            ]
          : [
              ...(dyFromSun < -4
                ? [
                    { x: item.proj.sx - boxW / 2, y: item.proj.sy - item.screenR - gDist - boxH, outer },
                    { x: item.proj.sx + (dxFromSun >= 0 ? item.screenR + gDist : -item.screenR - gDist - boxW), y: item.proj.sy - boxH / 2, outer },
                    { x: item.proj.sx - boxW / 2, y: item.proj.sy + item.screenR + gDist, outer },
                  ]
                : [
                    { x: item.proj.sx - boxW / 2, y: item.proj.sy + item.screenR + gDist, outer },
                    { x: item.proj.sx + (dxFromSun >= 0 ? item.screenR + gDist : -item.screenR - gDist - boxW), y: item.proj.sy - boxH / 2, outer },
                    { x: item.proj.sx - boxW / 2, y: item.proj.sy - item.screenR - gDist - boxH, outer },
                  ]),
              { x: item.proj.sx + (dxFromSun >= 0 ? -item.screenR - gDist - boxW : item.screenR + gDist), y: item.proj.sy - boxH / 2, outer },
            ];

      const scoreCand = (cand) => {
        let cost = cand.outer ? 18 : 0;
        if (!isSun && sunLabelBox && boxesOverlap(cand, sunLabelBox, 4)) {
          cost += 10000;
        }
        for (const ob of sphereObstacles) {
          if (ob.id !== item.id) cost += boxOverlapArea(cand, ob, 2) * 4;
        }
        for (const b of placedBoxes) {
          cost += boxOverlapArea(cand, b, 3) * 2;
        }
        return cost;
      };

      const slots = [...buildSlots(gap, false), ...(isPriority && !isSun ? buildSlots(farGap, true) : [])];
      let chosen = null;
      let bestFallback = null;
      let bestFallbackCost = Infinity;

      for (const rawSlot of slots) {
        const cand = {
          x: clamp(rawSlot.x, 6, Math.max(6, w - boxW - 6)),
          y: clamp(rawSlot.y, 6, Math.max(6, h - boxH - 6)),
          w: boxW,
          h: boxH,
          outer: rawSlot.outer,
        };
        const hitsSunLabel = !isSun && sunLabelBox && boxesOverlap(cand, sunLabelBox, 4);
        const hitsLabel = placedBoxes.some((b) => boxesOverlap(cand, b, 4));
        const hitsOtherSphere = sphereObstacles.some(
          (ob) => ob.id !== item.id && boxesOverlap(cand, ob, 2)
        );
        if (!hitsSunLabel && !hitsLabel && !hitsOtherSphere) {
          chosen = cand;
          break;
        }
        if (isPriority) {
          const cost = scoreCand(cand);
          if (cost < bestFallbackCost) {
            bestFallbackCost = cost;
            bestFallback = cand;
          }
        }
      }

      // Sun hub label is priority 0 and always renders (using best orb-clearing slot);
      // non-sun priority labels run two push-apart passes (±12px per pass, max 24px) to clear Sun & collisions
      if (!chosen && isSun && bestFallback) {
        chosen = bestFallback;
      } else if (!chosen && isPriority && !isSun && bestFallback) {
        let pushed = { ...bestFallback };
        for (let pass = 0; pass < 2; pass++) {
          let shiftX = 0;
          let shiftY = 0;
          if (sunLabelBox && boxesOverlap(pushed, sunLabelBox, 4)) {
            const cY = pushed.y + pushed.h / 2;
            const sY = sunLabelBox.y + sunLabelBox.h / 2;
            shiftY += cY < sY ? -12 : 12;
          }
          for (const b of placedBoxes) {
            if (!boxesOverlap(pushed, b, 4)) continue;
            const dx = pushed.x + pushed.w / 2 - (b.x + b.w / 2);
            const dy = pushed.y + pushed.h / 2 - (b.y + b.h / 2);
            if (Math.abs(dy) >= Math.abs(dx)) shiftY += dy < 0 ? -12 : 12;
            else shiftX += dx < 0 ? -12 : 12;
          }
          if (shiftX === 0 && shiftY === 0) break;
          const next = {
            x: clamp(pushed.x + clamp(shiftX, -12, 12), 6, Math.max(6, w - boxW - 6)),
            y: clamp(pushed.y + clamp(shiftY, -12, 12), 6, Math.max(6, h - boxH - 6)),
            w: boxW,
            h: boxH,
            outer: true,
          };
          if (scoreCand(next) <= scoreCand(pushed)) {
            pushed = next;
          }
        }
        chosen = pushed;
      }

      if (!chosen) continue;

      // Hard Sun-label exclusion: never draw a non-sun label over "Current Analysis" (unless actively hovered)
      if (!isSun && !isHovered && sunLabelBox && boxesOverlap(chosen, sunLabelBox, 3)) {
        continue;
      }

      if (isSun) {
        sunLabelBox = chosen;
      }
      placedBoxes.push(chosen);
      renderedLabels.push({ id: item.id, text });
      renderedCount += 1;

      const labelCenterX = chosen.x + chosen.w / 2;
      const labelCenterY = chosen.y + chosen.h / 2;
      const edgeGap = Math.max(
        0,
        Math.hypot(labelCenterX - item.proj.sx, labelCenterY - item.proj.sy) - item.screenR - chosen.h * 0.5
      );
      ctx.save();
      if ((chosen.outer || edgeGap > 10) && !isSun) {
        ctx.beginPath();
        ctx.moveTo(item.proj.sx, item.proj.sy);
        ctx.lineTo(labelCenterX, labelCenterY);
        ctx.strokeStyle = hexToRgba(item.color, dark ? 0.55 : 0.45);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      drawRoundedRectPath(ctx, chosen.x, chosen.y, chosen.w, chosen.h, 4);
      ctx.fillStyle = paperColor;
      ctx.fill();
      ctx.strokeStyle = item.id === state.selectedId ? item.color : hexToRgba(inkColor, dark ? 0.38 : 0.28);
      ctx.lineWidth = item.id === state.selectedId ? 1.6 : 1;
      ctx.stroke();

      ctx.fillStyle = inkColor;
      ctx.fillText(text, labelCenterX, labelCenterY + 0.5);
      ctx.restore();
    }

    state.lastRenderedLabels = renderedLabels;
    ctx.restore();
  }

  function stepAnimation(ts) {
    state.rafId = 0;
    if (!state.isActive || state.destroyed) return;

    const dt = state.lastTs ? Math.min(0.05, Math.max(0.001, (ts - state.lastTs) / 1000)) : 0.016;
    state.lastTs = ts;

    // Spring camera smoothing
    state.yaw += (state.targetYaw - state.yaw) * INERTIA;
    state.pitch += (state.targetPitch - state.pitch) * INERTIA;
    state.zoom += (state.targetZoom - state.zoom) * INERTIA;

    const reduced = prefersReducedMotion();
    if (state.isPlaying && !reduced) {
      state.simTime += dt;
    }

    drawFrame();

    const cameraMoving =
      Math.abs(state.targetYaw - state.yaw) > 0.0006 ||
      Math.abs(state.targetPitch - state.pitch) > 0.0006 ||
      Math.abs(state.targetZoom - state.zoom) > 0.0006;

    if ((state.isPlaying && !reduced) || cameraMoving) {
      scheduleFrame();
    }
  }

  function scheduleFrame() {
    if (!state.isActive || state.destroyed || state.rafId !== 0) return;
    if (typeof globalThis.requestAnimationFrame === 'function') {
      state.rafId = globalThis.requestAnimationFrame(stepAnimation);
    }
  }

  function cancelFrame() {
    if (state.rafId !== 0 && typeof globalThis.cancelAnimationFrame === 'function') {
      globalThis.cancelAnimationFrame(state.rafId);
    }
    state.rafId = 0;
    state.lastTs = 0;
  }

  function hitTest(localX, localY) {
    // Test front-to-back (reverse of back-to-front painter's sort)
    for (let i = state.projected.length - 1; i >= 0; i--) {
      const item = state.projected[i];
      const hitR = Math.max(16, item.screenR + 8);
      const dx = localX - item.proj.sx;
      const dy = localY - item.proj.sy;
      if (dx * dx + dy * dy <= hitR * hitR) {
        return item;
      }
    }
    return null;
  }

  function pointerCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top,
    };
  }

  // Bind DOM interaction listeners cleanly (safe in Node MockDOM)
  if (canvas?.addEventListener) {
    const sig = { signal: listenerAbort.signal };
    setCanvasCursor('grab');

    canvas.addEventListener(
      'pointerdown',
      (ev) => {
        if (state.destroyed) return;
        dragging = true;
        dragMoved = false;
        dragStartX = ev.clientX;
        dragStartY = ev.clientY;
        lastPointerX = ev.clientX;
        lastPointerY = ev.clientY;
        canvas.setPointerCapture?.(ev.pointerId);
        setCanvasCursor('grabbing');
      },
      sig
    );

    canvas.addEventListener(
      'pointermove',
      (ev) => {
        if (state.destroyed) return;
        if (dragging) {
          const dx = ev.clientX - lastPointerX;
          const dy = ev.clientY - lastPointerY;
          lastPointerX = ev.clientX;
          lastPointerY = ev.clientY;
          if (Math.hypot(ev.clientX - dragStartX, ev.clientY - dragStartY) >= 6) {
            dragMoved = true;
          }
          state.targetYaw += dx * 0.008;
          state.targetPitch = clamp(state.targetPitch + dy * 0.006, MIN_PITCH, MAX_PITCH);
          scheduleFrame();
          return;
        }
        const pt = pointerCoords(ev);
        const hit = hitTest(pt.x, pt.y);
        const nextHover = hit ? hit.id : null;
        if (nextHover !== state.hoveredId) {
          state.hoveredId = nextHover;
          setCanvasCursor(nextHover ? 'pointer' : 'grab');
          onHoverNode?.(hit ? hit.node : null, ev, state.graph);
          drawFrame();
        } else if (hit) {
          onHoverNode?.(hit.node, ev, state.graph);
        }
      },
      sig
    );

    canvas.addEventListener(
      'dblclick',
      (ev) => {
        if (state.destroyed) return;
        const pt = pointerCoords(ev);
        const hit = hitTest(pt.x, pt.y);
        if (hit) {
          state.selectedId = hit.id;
          onSelectNode?.(hit.node, state.graph);
          const target = clamp(1.9, MIN_ZOOM, MAX_ZOOM);
          state.targetZoom = target;
          if (prefersReducedMotion()) {
            state.zoom = target;
            drawFrame();
          } else {
            drawFrame();
            scheduleFrame();
          }
        } else {
          api.resetTilt();
          if (prefersReducedMotion()) {
            state.yaw = state.targetYaw;
            state.pitch = state.targetPitch;
            state.zoom = state.targetZoom;
            drawFrame();
          }
        }
      },
      sig
    );

    canvas.addEventListener(
      'pointerup',
      (ev) => {
        if (!dragging || state.destroyed) return;
        dragging = false;
        canvas.releasePointerCapture?.(ev.pointerId);
        setCanvasCursor('grab');
        if (!dragMoved) {
          const pt = pointerCoords(ev);
          const hit = hitTest(pt.x, pt.y);
          if (hit) {
            state.selectedId = hit.id;
            onSelectNode?.(hit.node, state.graph);
            drawFrame();
          }
        }
      },
      sig
    );

    canvas.addEventListener(
      'pointerleave',
      () => {
        dragging = false;
        if (state.hoveredId !== null) {
          state.hoveredId = null;
          setCanvasCursor('grab');
          onHoverNode?.(null, null, state.graph);
          drawFrame();
        }
      },
      sig
    );

    canvas.addEventListener(
      'wheel',
      (ev) => {
        if (state.destroyed) return;
        ev.preventDefault?.();
        const factor = ev.deltaY > 0 ? 0.9 : 1.12;
        state.targetZoom = clamp(state.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
        scheduleFrame();
      },
      { passive: false, signal: listenerAbort.signal }
    );

    canvas.addEventListener(
      'keydown',
      (ev) => {
        if (state.destroyed) return;
        if (ev.key === 'ArrowLeft') {
          ev.preventDefault?.();
          state.targetYaw -= 0.18;
          scheduleFrame();
        } else if (ev.key === 'ArrowRight') {
          ev.preventDefault?.();
          state.targetYaw += 0.18;
          scheduleFrame();
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault?.();
          state.targetPitch = clamp(state.targetPitch - 0.12, MIN_PITCH, MAX_PITCH);
          scheduleFrame();
        } else if (ev.key === 'ArrowDown') {
          ev.preventDefault?.();
          state.targetPitch = clamp(state.targetPitch + 0.12, MIN_PITCH, MAX_PITCH);
          scheduleFrame();
        } else if (ev.key === '+' || ev.key === '=') {
          ev.preventDefault?.();
          api.zoomIn();
        } else if (ev.key === '-') {
          ev.preventDefault?.();
          api.zoomOut();
        } else if (ev.key === '0' || ev.key === 'r' || ev.key === 'R') {
          ev.preventDefault?.();
          api.resetTilt();
        } else if (ev.key === 'f' || ev.key === 'F') {
          ev.preventDefault?.();
          api.fitView();
        } else if (ev.key === ' ') {
          ev.preventDefault?.();
          api.toggleMotion();
        }
      },
      sig
    );
  }

  if (typeof globalThis.ResizeObserver === 'function' && canvas?.parentElement) {
    resizeObserver = new globalThis.ResizeObserver(() => {
      if (!state.isActive || state.destroyed) return;
      if (typeof globalThis.requestAnimationFrame === 'function') {
        if (pendingResizeRaf !== 0) return;
        pendingResizeRaf = globalThis.requestAnimationFrame(() => {
          pendingResizeRaf = 0;
          if (state.isActive && !state.destroyed) {
            measure();
            drawFrame();
          }
        });
      } else {
        measure();
        drawFrame();
      }
    });
    resizeObserver.observe(canvas.parentElement);
  }

  const api = {
    setGraph(graph) {
      state.graph = graph || null;
      if (state.selectedId && graph) {
        const exists =
          graph.sun?.id === state.selectedId ||
          (graph.nodes || []).some((n) => n.id === state.selectedId);
        if (!exists) state.selectedId = graph.sun?.id || null;
      } else if (!state.selectedId && graph?.sun) {
        state.selectedId = graph.sun.id;
      }
      if (state.isActive && !state.destroyed) {
        drawFrame();
        if (state.isPlaying && !prefersReducedMotion()) scheduleFrame();
      }
    },

    setLens(lens) {
      state.lens = ['all', 'fixes', 'ready', 'guides', 'patterns'].includes(lens) ? lens : 'all';
      if (state.isActive && !state.destroyed) {
        drawFrame();
      }
    },

    setTheme({ scheme, brandColor, paperColor, inkColor } = {}) {
      if (scheme) state.theme.scheme = scheme === 'dark' ? 'dark' : 'light';
      if (brandColor) state.theme.brandColor = brandColor;
      if (paperColor) state.theme.paperColor = paperColor;
      if (inkColor) state.theme.inkColor = inkColor;
      if (state.isActive && !state.destroyed) {
        drawFrame();
      }
    },

    setActive(isVisible) {
      if (state.destroyed) return;
      const next = Boolean(isVisible);
      if (next) {
        state.isActive = true;
        measure();
        drawFrame();
        if (state.isPlaying && !prefersReducedMotion()) {
          scheduleFrame();
        }
      } else {
        state.isActive = false;
        cancelFrame();
      }
    },

    selectNode(nodeId) {
      state.selectedId = nodeId || null;
      if (state.graph) {
        const found =
          state.graph.sun?.id === nodeId
            ? state.graph.sun
            : (state.graph.nodes || []).find((n) => n.id === nodeId) || null;
        if (found) onSelectNode?.(found, state.graph);
      }
      if (state.isActive && !state.destroyed) {
        drawFrame();
      }
    },

    zoomIn() {
      state.targetZoom = clamp(state.targetZoom * 1.22, MIN_ZOOM, MAX_ZOOM);
      if (state.isActive) {
        drawFrame();
        scheduleFrame();
      }
    },

    zoomOut() {
      state.targetZoom = clamp(state.targetZoom * 0.82, MIN_ZOOM, MAX_ZOOM);
      if (state.isActive) {
        drawFrame();
        scheduleFrame();
      }
    },

    fitView() {
      state.targetZoom = getDefaultZoom(compact);
      if (state.isActive) {
        drawFrame();
        scheduleFrame();
      }
    },

    resetTilt() {
      state.targetYaw = DEFAULT_YAW;
      state.targetPitch = DEFAULT_PITCH;
      state.targetZoom = getDefaultZoom(compact);
      if (state.isActive) {
        drawFrame();
        scheduleFrame();
      }
    },

    toggleMotion() {
      state.isPlaying = !state.isPlaying;
      if (state.isPlaying && state.isActive && !prefersReducedMotion()) {
        scheduleFrame();
      } else {
        cancelFrame();
        if (state.isActive) drawFrame();
      }
      return state.isPlaying;
    },

    getState() {
      return {
        isActive: state.isActive,
        rafActive: state.rafId !== 0,
        isPlaying: state.isPlaying,
        lens: state.lens,
        selectedId: state.selectedId,
        hoveredId: state.hoveredId,
        zoom: state.zoom,
        yaw: state.yaw,
        pitch: state.pitch,
        width: state.width,
        height: state.height,
        destroyed: state.destroyed,
        projectedCount: state.projected.length,
        outerRingBounds: state.outerRingBounds,
        lastLinkCount: state.lastLinkCount,
        lastUsedCurvedLinks: state.lastUsedCurvedLinks,
        lastRenderedLabels: state.lastRenderedLabels.slice(),
        cometPosition: state.cometPosition,
      };
    },

    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      state.isActive = false;
      cancelFrame();
      if (pendingResizeRaf !== 0 && typeof globalThis.cancelAnimationFrame === 'function') {
        globalThis.cancelAnimationFrame(pendingResizeRaf);
      }
      pendingResizeRaf = 0;
      onHoverNode?.(null, null, state.graph);
      resizeObserver?.disconnect?.();
      resizeObserver = null;
      listenerAbort.abort();
      state.projected = [];
    },
  };

  return api;
}
