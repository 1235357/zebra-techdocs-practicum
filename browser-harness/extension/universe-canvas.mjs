// Interactive 3D Perspective Orbital Knowledge Universe <canvas> Controller — v1.2.2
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

// High-contrast Variant A mineral foreground inks (every swatch >= 5.9:1 WCAG AA on paper/ground)
export const UNIVERSE_CANVAS_PALETTES = Object.freeze({
  light: Object.freeze({
    fixes: '#9e3b28',
    ready: '#155e4a',
    info: '#7d5612',
    analyzing: '#002fa7',
    guide: '#334268',
    quarantined: '#7d5612',
    pattern: '#002fa7',
  }),
  forest: Object.freeze({
    fixes: '#9e3b28',
    ready: '#155e4a',
    info: '#7d5612',
    analyzing: '#1d3b2a',
    guide: '#2d4c3e',
    quarantined: '#7d5612',
    pattern: '#1d3b2a',
  }),
  dark: Object.freeze({
    fixes: '#e8957e',
    ready: '#6fc7ae',
    info: '#e5be73',
    analyzing: '#8ab0ff',
    guide: '#9db0d4',
    quarantined: '#e5be73',
    pattern: '#8ab0ff',
  }),
});

const KU_SURFACE_TOKENS = Object.freeze({
  light: Object.freeze({
    secondary: '#1d4996',
    slate: '#495163',
    brassCore: '#f6ead0',
    brassRing: '#8c6318',
    sheet: '#fafaf8',
    elevated: '#fdfdfb',
    surface: '#f3f3ef',
    ink: '#121417',
    body: '#252830',
    muted: '#555b68',
    line: '#9e9e96',
    lineUi: '#7d7e78',
  }),
  forest: Object.freeze({
    secondary: '#2d4c3e',
    slate: '#455449',
    brassCore: '#eef1e4',
    brassRing: '#6c5a1e',
    sheet: '#f8f9f5',
    elevated: '#fcfdf9',
    surface: '#f0f3eb',
    ink: '#1d3b2a',
    body: '#233c2e',
    muted: '#4d6054',
    line: '#9ca89d',
    lineUi: '#6e7f72',
  }),
  dark: Object.freeze({
    secondary: '#8fb5ec',
    slate: '#b9c0ce',
    brassCore: '#362a16',
    brassRing: '#e5be73',
    sheet: '#121417',
    elevated: '#181b20',
    surface: '#1f242c',
    ink: '#eceae4',
    body: '#d5d7dd',
    muted: '#9ca3b0',
    line: '#616977',
    lineUi: '#828a99',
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

export function computeHubExclusionZone(sunCenter, sunLabelBox = null, { compact = false } = {}) {
  if (!sunCenter || !Number.isFinite(sunCenter.sx) || !Number.isFinite(sunCenter.sy)) {
    return null;
  }
  const sunR = Math.max(0, Number(sunCenter.screenR) || 0);
  const orbPad = compact ? 16 : 22;
  const orbRadius = sunR + orbPad;
  const labelPad = compact ? 8 : 10;

  let minX = sunCenter.sx - orbRadius;
  let minY = sunCenter.sy - orbRadius;
  let maxX = sunCenter.sx + orbRadius;
  let maxY = sunCenter.sy + orbRadius;

  let labelRect = null;
  if (sunLabelBox && Number.isFinite(sunLabelBox.x) && Number.isFinite(sunLabelBox.y)) {
    labelRect = {
      x: sunLabelBox.x - labelPad,
      y: sunLabelBox.y - labelPad,
      w: sunLabelBox.w + labelPad * 2,
      h: sunLabelBox.h + labelPad * 2,
    };
    minX = Math.min(minX, labelRect.x);
    minY = Math.min(minY, labelRect.y);
    maxX = Math.max(maxX, labelRect.x + labelRect.w);
    maxY = Math.max(maxY, labelRect.y + labelRect.h);
  }

  return {
    cx: sunCenter.sx,
    cy: sunCenter.sy,
    orbRadius,
    labelRect,
    bounds: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
  };
}

export function boxIntersectsHubExclusion(box, exclusion, extraPad = 0) {
  if (!box || !exclusion) return false;
  const pad = Math.max(0, Number(extraPad) || 0);
  if (!boxesOverlap(box, exclusion.bounds, pad)) return false;

  const nearestX = clamp(exclusion.cx, box.x - pad, box.x + box.w + pad);
  const nearestY = clamp(exclusion.cy, box.y - pad, box.y + box.h + pad);
  const dist = Math.hypot(exclusion.cx - nearestX, exclusion.cy - nearestY);
  if (dist < exclusion.orbRadius + pad) return true;

  if (exclusion.labelRect) {
    if (boxesOverlap(box, exclusion.labelRect, pad)) return true;
    const bridgeLeft = Math.min(exclusion.cx - exclusion.orbRadius * 0.78, exclusion.labelRect.x);
    const bridgeRight = Math.max(exclusion.cx + exclusion.orbRadius * 0.78, exclusion.labelRect.x + exclusion.labelRect.w);
    const bridgeTop = Math.min(exclusion.cy - exclusion.orbRadius * 0.5, exclusion.labelRect.y);
    const bridgeBottom = Math.max(exclusion.cy + exclusion.orbRadius * 0.5, exclusion.labelRect.y + exclusion.labelRect.h);
    const bridgeRect = {
      x: bridgeLeft,
      y: bridgeTop,
      w: bridgeRight - bridgeLeft,
      h: bridgeBottom - bridgeTop,
    };
    if (boxesOverlap(box, bridgeRect, pad)) return true;
  }
  return false;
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
      paperColor: '#fffefa',
      inkColor: '#181715',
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
  let themeObserver = null;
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
    const rawScheme = state.theme.scheme === 'forest' ? 'forest' : (state.theme.scheme === 'dark' ? 'dark' : 'light');
    const dark = rawScheme === 'dark';
    const isForest = rawScheme === 'forest';
    const pal = UNIVERSE_CANVAS_PALETTES[rawScheme];
    const paperColor = state.theme.paperColor || (dark ? '#161513' : (isForest ? '#fcfdf9' : '#fffefa'));
    const inkColor = state.theme.inkColor || (dark ? '#f4f3ef' : (isForest ? '#1d3b2a' : '#181715'));
    const brandColor = state.theme.brandColor || (dark ? '#8ab0ff' : (isForest ? '#1d3b2a' : '#002fa7'));

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 1. Opaque base + calm Wave-12 Sunlit Paper / Forest Ink / optional Midnight Ink backdrop
    ctx.fillStyle = dark ? '#100f0d' : (isForest ? '#f8f9f5' : '#fbfaf8');
    ctx.fillRect(0, 0, w, h);

    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 12, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
    if (dark) {
      bgGrad.addColorStop(0, '#1f1e1b');
      bgGrad.addColorStop(0.55, '#141311');
      bgGrad.addColorStop(1, '#100f0d');
    } else if (isForest) {
      bgGrad.addColorStop(0, '#fcfdf9');
      bgGrad.addColorStop(0.55, '#f0f3eb');
      bgGrad.addColorStop(1, '#f8f9f5');
    } else {
      bgGrad.addColorStop(0, '#fffefa');
      bgGrad.addColorStop(0.55, '#f5f4f1');
      bgGrad.addColorStop(1, '#fbfaf8');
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

      // Ambient halo for Sun, selected/hovered, or active running pulse (strict 17-method Canvas 2D safe)
      if (isSun || isSelected || isHovered || item.node.isActive) {
        const haloR = r * (isSun ? 2.15 : 1.75);
        const halo = ctx.createRadialGradient(sx, sy, r * 0.35, sx, sy, haloR);
        halo.addColorStop(0, hexToRgba(item.color, isSun ? 0.34 : 0.28));
        halo.addColorStop(1, hexToRgba(item.color, 0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
        ctx.fill();
        if ((item.node.isActive || (g.isRunning && isSun)) && !reduced) {
          const pulsePhase = (state.simTime * 1.4) % 1;
          const pulseR = r + 4 + pulsePhase * 10;
          ctx.beginPath();
          ctx.arc(sx, sy, pulseR, 0, Math.PI * 2);
          ctx.strokeStyle = hexToRgba(item.color, Math.max(0.08, (1 - pulsePhase) * 0.65));
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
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
          ctx.font = `800 ${fontPx}px "Atkinson Hyperlegible Next", "Segoe UI", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = dark ? '#100f0d' : '#fffefa';
          ctx.fillText(glyph, sx, sy + 0.5);
        } else if (isQuarantined && r >= 5) {
          const fontPx = Math.round(clamp(r * 1.02, 7.5, 12));
          ctx.font = `800 ${fontPx}px "Atkinson Hyperlegible Next", "Segoe UI", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = dark ? '#100f0d' : '#fffefa';
          ctx.fillText('×', sx, sy + 0.5);
        }
      }

      ctx.restore();
    }

    // 6. High-contrast --paper pill labels with --ink text, strict center hub exclusion & 2D overlap culling
    const sunItem = projMap.get('sun') || allProjected.find((it) => it.node.kind === 'sun') || null;
    const sphereObstacles = allProjected.map((it) => {
      const pad = it.id === 'sun' || it.node.kind === 'sun' ? (compact ? 16 : 22) : 5;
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

    const isNarrowViewport = w < 500;
    const labelCandidates = [...allProjected]
      .filter((it) => {
        if (!it.node.label) return false;
        if (it.id === state.selectedId || it.id === state.hoveredId) return true;
        if (it.id === 'sun' || it.node.kind === 'sun') return true;
        if (!it.matchesLens) return false;
        // Suppress dense outer labels below 500px width to avoid 360px pill pileups
        if (isNarrowViewport && (it.node.parentId || it.node.kind === 'guide')) return false;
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

    const maxLabels = isNarrowViewport ? 3 : (compact ? 10 : 18);
    const placedBoxes = [];
    const renderedLabels = [];
    let sunLabelBox = null;
    ctx.font = compact
      ? '600 10px "Atkinson Hyperlegible Next", "Segoe UI", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif'
      : '600 11.5px "Atkinson Hyperlegible Next", "Segoe UI", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif';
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
      const isMustShow =
        isSun ||
        item.id === state.selectedId ||
        isHovered ||
        item.id === 'case:SHOW-DW-INTENT15';
      const gap = 7;
      const farGap = compact ? 18 : 22;
      const extraGap = compact ? 28 : 34;

      const hubExclusion = sunItem
        ? computeHubExclusionZone(
            { sx: sunItem.proj.sx, sy: sunItem.proj.sy, screenR: sunItem.screenR },
            sunLabelBox,
            { compact }
          )
        : null;

      // Order candidate anchor slots radially away from the center Sun; include extended outer ring slots to avoid collisions
      const dyFromSun = sunItem ? item.proj.sy - sunItem.proj.sy : 1;
      const dxFromSun = sunItem ? item.proj.sx - sunItem.proj.sx : 0;
      const radialMag = Math.hypot(dxFromSun, dyFromSun) || 1;
      const radUx = dxFromSun / radialMag;
      const radUy = dyFromSun / radialMag;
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

      const buildRadialClearSlots = () => {
        if (isSun || !hubExclusion) return [];
        const clearDist = hubExclusion.orbRadius + Math.max(boxW * 0.52, boxH * 0.65) + 12;
        return [
          {
            x: hubExclusion.cx + radUx * clearDist - boxW / 2,
            y: hubExclusion.cy + radUy * clearDist - boxH / 2,
            outer: true,
          },
          {
            x: hubExclusion.cx + radUx * (clearDist + 24) - boxW / 2,
            y: hubExclusion.cy + radUy * (clearDist + 24) - boxH / 2,
            outer: true,
          },
          {
            x: hubExclusion.cx + (dxFromSun >= 0 ? hubExclusion.orbRadius + 14 : -hubExclusion.orbRadius - boxW - 14),
            y: item.proj.sy - boxH / 2,
            outer: true,
          },
        ];
      };

      const scoreCand = (cand) => {
        let cost = cand.outer ? 18 : 0;
        if (!isSun && hubExclusion && boxIntersectsHubExclusion(cand, hubExclusion, 2)) {
          cost += 50000;
        }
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

      const slots = [
        ...buildSlots(gap, false),
        ...(!isSun ? buildSlots(farGap, true) : []),
        ...(isPriority && !isSun ? buildSlots(extraGap, true) : []),
        ...buildRadialClearSlots(),
      ];
      let chosen = null;
      let bestFallback = null;
      let bestFallbackCost = Infinity;

      const edgePad = isNarrowViewport ? 12 : 6;
      const bottomPad = isNarrowViewport ? 18 : edgePad;
      for (const rawSlot of slots) {
        const cand = {
          x: clamp(rawSlot.x, edgePad, Math.max(edgePad, w - boxW - edgePad)),
          y: clamp(rawSlot.y, edgePad, Math.max(edgePad, h - boxH - bottomPad)),
          w: boxW,
          h: boxH,
          outer: rawSlot.outer,
        };
        const hitsHub = !isSun && hubExclusion && boxIntersectsHubExclusion(cand, hubExclusion, 2);
        const hitsSunLabel = !isSun && sunLabelBox && boxesOverlap(cand, sunLabelBox, 4);
        const hitsLabel = placedBoxes.some((b) => boxesOverlap(cand, b, 4));
        const hitsOtherSphere = sphereObstacles.some(
          (ob) => ob.id !== item.id && boxesOverlap(cand, ob, 2)
        );
        if (!hitsHub && !hitsSunLabel && !hitsLabel && !hitsOtherSphere) {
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

      // Sun hub & must-show labels always render (with push-apart passes); other nodes NEVER collide with center hub or placed pills
      if (!chosen && isSun && bestFallback) {
        chosen = bestFallback;
      } else if (!chosen && isPriority && !isSun && bestFallback) {
        let pushed = { ...bestFallback };
        for (let pass = 0; pass < 5; pass++) {
          let shiftX = 0;
          let shiftY = 0;
          if (hubExclusion && boxIntersectsHubExclusion(pushed, hubExclusion, 2)) {
            const pcx = pushed.x + pushed.w / 2 - hubExclusion.cx;
            const pcy = pushed.y + pushed.h / 2 - hubExclusion.cy;
            const pm = Math.hypot(pcx, pcy) || 1;
            shiftX += (pcx / pm) * 18;
            shiftY += (pcy / pm) * 18;
          }
          if (sunLabelBox && boxesOverlap(pushed, sunLabelBox, 4)) {
            const cY = pushed.y + pushed.h / 2;
            const sY = sunLabelBox.y + sunLabelBox.h / 2;
            shiftY += cY < sY ? -16 : 16;
          }
          for (const b of placedBoxes) {
            if (!boxesOverlap(pushed, b, 4)) continue;
            const dx = pushed.x + pushed.w / 2 - (b.x + b.w / 2);
            const dy = pushed.y + pushed.h / 2 - (b.y + b.h / 2);
            if (Math.abs(dy) >= Math.abs(dx)) shiftY += dy < 0 ? -14 : 14;
            else shiftX += dx < 0 ? -14 : 14;
          }
          if (shiftX === 0 && shiftY === 0) break;
          const next = {
            x: clamp(pushed.x + clamp(shiftX, -20, 20), edgePad, Math.max(edgePad, w - boxW - edgePad)),
            y: clamp(pushed.y + clamp(shiftY, -20, 20), edgePad, Math.max(edgePad, h - boxH - bottomPad)),
            w: boxW,
            h: boxH,
            outer: true,
          };
          if (scoreCand(next) <= scoreCand(pushed)) {
            pushed = next;
          }
        }
        const stillHitsHub = hubExclusion && boxIntersectsHubExclusion(pushed, hubExclusion, 2);
        const stillHitsLabel = placedBoxes.some((b) => boxesOverlap(pushed, b, 2));
        if (!stillHitsHub && (!stillHitsLabel || isMustShow || state.zoom >= 1.35)) {
          chosen = pushed;
        }
      }

      if (!chosen) continue;

      // Hard center hub exclusion: never draw a non-sun label over the center blue orb or "Current Analysis" hub badge
      if (!isSun && !isHovered && hubExclusion && boxIntersectsHubExclusion(chosen, hubExclusion, 2)) {
        continue;
      }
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

  // Observe DOM data-scheme / data-theme mutations for instant canvas repaints
  if (typeof globalThis.MutationObserver === 'function' && globalThis.document?.documentElement) {
    const rootEl = globalThis.document.documentElement;
    themeObserver = new globalThis.MutationObserver(() => {
      if (state.destroyed) return;
      const domScheme = String(rootEl.getAttribute?.('data-scheme') || rootEl.dataset?.scheme || 'light');
      const nextScheme = domScheme === 'dark' ? 'dark' : (domScheme === 'forest' ? 'forest' : 'light');
      if (nextScheme !== state.theme.scheme) {
        state.theme.scheme = nextScheme;
        state.theme.paperColor = '';
        state.theme.inkColor = '';
        state.theme.brandColor = '';
      }
      if (state.isActive) drawFrame();
    });
    themeObserver.observe(rootEl, { attributes: true, attributeFilter: ['data-scheme', 'data-theme'] });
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
      if (scheme) {
        state.theme.scheme = scheme === 'dark' ? 'dark' : (scheme === 'forest' ? 'forest' : 'light');
      }
      if (brandColor !== undefined) state.theme.brandColor = brandColor;
      if (paperColor !== undefined) state.theme.paperColor = paperColor;
      if (inkColor !== undefined) state.theme.inkColor = inkColor;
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
      themeObserver?.disconnect?.();
      themeObserver = null;
      listenerAbort.abort();
      state.projected = [];
    },
  };

  return api;
}

// ---------- Live CSP-Safe SVG Knowledge Universe Constellation (v1.1.0) ----------

const SVG_NS = 'http://www.w3.org/2000/svg';

function kuSvgEl(tag, attrs = {}, text = null, doc = globalThis.document) {
  const el = doc.createElementNS
    ? doc.createElementNS(SVG_NS, tag)
    : doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  if (text !== null && text !== undefined) el.textContent = String(text);
  return el;
}

function kuDomEl(tag, className = '', text = null, doc = globalThis.document) {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text !== null && text !== undefined) el.textContent = String(text);
  return el;
}

function inferProductFromText(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('datawedge') || s.includes('softscan') || s.includes('dw-')) return { slug: 'datawedge', label: 'DataWedge' };
  if (s.includes('stagenow') || s.includes('filemgr') || s.includes('sn-')) return { slug: 'stagenow', label: 'StageNow' };
  if (s.includes('enterprise browser') || s.includes('enterprise-browser') || s.includes('buttonbar') || s.includes('eb-')) {
    return { slug: 'enterprise-browser', label: 'Enterprise Browser' };
  }
  if (s.includes('xamarin') || s.includes('maui') || s.includes('.net')) {
    return { slug: 'emdk-for-xamarin', label: 'EMDK for .NET' };
  }
  if (s.includes('emdk')) return { slug: 'emdk-for-android', label: 'EMDK for Android' };
  if (s.includes('home screen') || s.includes('ehs')) return { slug: 'ehs', label: 'Enterprise Home Screen' };
  return { slug: 'datawedge', label: 'Zebra TechDocs' };
}

function cleanKuLabel(raw, maxLen = 28) {
  const cleaned = String(raw || '')
    .replace(/\b(?:ADHOC-real-|ADHOC-sample-|SHOW-)[A-Za-z0-9_-]+/gi, '')
    .replace(/\bF-[0-9a-f]{6,16}\b/gi, '')
    .replace(/\bcaseId=[^\s,;)]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Zebra Question';
  if (cleaned.length <= maxLen) return cleaned;
  // Word-boundary truncation so pills never chop mid-word (e.g. "GET_SCANNER_STATUS re...")
  const hardCut = cleaned.slice(0, Math.max(8, maxLen - 1));
  const lastSpace = hardCut.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxLen * 0.52) ? hardCut.slice(0, lastSpace) : hardCut;
  return `${cut.replace(/[\s,.;:–—-]+$/, '').trim()}…`;
}

function conciseKuNodeShortLabel(raw, maxLen = 19) {
  const simplified = String(raw || '')
    .replace(/^How to\s+/i, '')
    .replace(/^Use\s+/i, '')
    .replace(/^Using\s+/i, '')
    .replace(/^Implement\s+/i, '')
    .replace(/^Remove the standard\s+/i, 'Remove ')
    .replace(/^Configure a\s+/i, 'Configure ')
    .replace(/\bprogrammatically\b/gi, '')
    .replace(/\s+with Xamarin using DataWedge\b/gi, ' (Xamarin)')
    .replace(/\s+from the enterprise home screen\??$/i, ' (EHS)')
    .replace(/\s+from Enterprise Home Screen$/i, ' (EHS)')
    .replace(/\s+from a Zebra device to a computer$/i, ' upload')
    .replace(/\s+return description and worked example$/i, ' return')
    .replace(/\s+during rapid Pause\/Resume with the power button$/i, ' pause/resume')
    .replace(/\s+not receiving intents from DataWedge$/i, ' intent receive')
    .replace(/\s+fails to enable scanner$/i, ' scanner')
    .replace(/\s+not working initially$/i, ' initial drop')
    .replace(/\s+in an Angular Ionic app\??$/i, ' (Ionic)')
    .replace(/\s+/g, ' ')
    .trim();
  return cleanKuLabel(simplified || raw, maxLen);
}

export function buildKnowledgeUniverseFromSwarmSnapshot(snapshot, linkedRun = null) {
  const productsMap = new Map();
  const questions = [];
  const guidesMap = new Map();
  const patternsMap = new Map();
  const edges = [];

  const ensureProduct = (slug, label) => {
    const id = `prod:${slug}`;
    if (!productsMap.has(id)) {
      productsMap.set(id, {
        id,
        kind: 'product',
        productSlug: slug,
        label,
        shortLabel: label,
        colorKey: productsMap.size % 2 === 0 ? 'analyzing' : 'secondary',
        badgeLabel: 'Zebra Product',
        summary: `Official TechDocs guides and developer questions for ${label}.`,
        lensTags: ['all', 'fixes', 'ready', 'guides', 'patterns'],
      });
    }
    return productsMap.get(id);
  };

  const activeWorkerCases = new Set();
  const members = Array.isArray(snapshot?.members)
    ? snapshot.members
    : (snapshot?.members && typeof snapshot.members === 'object' ? Object.values(snapshot.members) : []);
  for (const m of members) {
    if (m && m.phase !== 'KILLED' && m.wake_mode === 'working') {
      if (m.current_case) activeWorkerCases.add(String(m.current_case));
      if (m.name) activeWorkerCases.add(String(m.name));
    }
  }

  // Prefer structured caseLedger when linkedRun is available
  if (linkedRun && Array.isArray(linkedRun.caseLedger) && linkedRun.caseLedger.length > 0) {
    for (const c of linkedRun.caseLedger) {
      const prod = inferProductFromText(c.product || c.reportedProduct || c.edition || c.title);
      const pNode = ensureProduct(prod.slug, prod.label);
      const disp = String(c.finalDisposition || '');
      const colorKey = disp === 'DOCUMENTATION_REVIEW_CANDIDATE'
        ? 'fixes'
        : disp === 'NO_CHANGE_CANDIDATE'
        ? 'ready'
        : disp === 'UNRESOLVED'
        ? 'info'
        : 'analyzing';
      const qId = `case:${c.id}`;
      const lensTags = ['all'];
      if (colorKey === 'fixes') lensTags.push('fixes');
      if (colorKey === 'ready') lensTags.push('ready');
      const qNode = {
        id: qId,
        caseId: c.id,
        kind: 'question',
        productSlug: prod.slug,
        dispositionKey: colorKey,
        colorKey,
        label: cleanKuLabel(c.title || c.question || 'Developer Question', 44),
        shortLabel: conciseKuNodeShortLabel(c.title || c.question || 'Question', 19),
        edition: String(c.edition || ''),
        badgeLabel: colorKey === 'fixes' ? 'Suggested Doc Fix' : colorKey === 'ready' ? 'Ready Cited Reply' : colorKey === 'info' ? 'Needs Device Info' : 'Checking',
        contextNote: `${prod.label}${c.edition ? ` (${c.edition})` : ''}: ${cleanKuLabel(c.question || c.title || '', 160)}`,
        evidenceNote: (c.evidence?.[0]?.sectionHeading || c.evidence?.[0]?.url || 'Official Zebra TechDocs guide checked.'),
        evidenceUrl: c.evidence?.[0]?.url || '',
        quoteSnippet: c.evidence?.[0]?.facts ? String(c.evidence[0].facts).slice(0, 180) : '',
        diffNote: c.proposedRevisionDraft
          ? {
              originalExcerpt: String(c.proposedRevisionDraft.originalExcerpt || ''),
              proposedWording: String(c.proposedRevisionDraft.proposedWording || ''),
              engineeringQuestion: String(c.proposedRevisionDraft.engineeringQuestion || ''),
              sectionHeading: String(c.proposedRevisionDraft.sectionHeading || ''),
            }
          : null,
        verificationNote: String(c.cautiousAnswer || c.verificationReason || 'Checked against admitted official documentation.'),
        copyableCitedReply: colorKey !== 'info' ? String(c.cautiousAnswer || '') : null,
        activePulse: activeWorkerCases.has(String(c.id)),
        lensTags,
      };
      questions.push(qNode);
      edges.push({ from: pNode.id, to: qId, kind: 'product-question', colorKey });

      const firstEv = (c.evidence || [])[0];
      if (firstEv && (firstEv.url || firstEv.sectionHeading)) {
        const normUrl = firstEv.url
          ? String(firstEv.url).split('#')[0].replace(/\/+$/, '').toLowerCase()
          : '';
        const gKey = normUrl || `${prod.slug}:${String(firstEv.sectionHeading || '').trim().toLowerCase()}`;
        const gId = `guide:${gKey}`;
        if (!guidesMap.has(gId)) {
          const urlSlug = normUrl ? normUrl.split('/').filter(Boolean).pop() || '' : '';
          const rawHead = firstEv.sectionHeading || `${prod.label} Guide`;
          guidesMap.set(gId, {
            id: gId,
            kind: 'guide',
            productSlug: prod.slug,
            colorKey: 'guide',
            label: cleanKuLabel(rawHead, 38),
            shortLabel: cleanKuLabel(urlSlug && rawHead.length > 26 ? `${prod.label}: ${urlSlug}` : rawHead, 22),
            url: firstEv.url || '',
            badgeLabel: 'Official Guide',
            contextNote: `${prod.label} official TechDocs section`,
            evidenceNote: String(firstEv.facts || firstEv.sectionHeading || '').slice(0, 220),
            evidenceUrl: firstEv.url || '',
            verificationNote: 'Admitted exact-version official Zebra TechDocs evidence.',
            lensTags: ['all', 'guides'],
          });
        }
        edges.push({ from: qId, to: gId, kind: 'question-guide', colorKey: 'guide' });
      }

      if (c.primaryTheme && colorKey === 'fixes') {
        const patKey = `${String(c.primaryTheme)}::${String(c.rootCauseKey || 'general')}`;
        const patId = `pattern:${patKey}`;
        if (!patternsMap.has(patId)) {
          const prettyPat = String(c.primaryTheme)
            .replace(/TASK_PATH_FINDABILITY/gi, 'Hard-to-Find Steps')
            .replace(/CONTRACT_TERMINOLOGY_CONSISTENCY/gi, 'Inconsistent API Terms')
            .replace(/VERSION_APPLICABILITY_BOUNDARY/gi, 'Version & Platform Scope')
            .replace(/STATE_TROUBLESHOOTING_VERIFICATION/gi, 'State & Troubleshooting Steps')
            .replace(/_/g, ' ');
          patternsMap.set(patId, {
            id: patId,
            kind: 'pattern',
            colorKey: 'pattern',
            label: cleanKuLabel(prettyPat, 32),
            shortLabel: cleanKuLabel(prettyPat, 19),
            badgeLabel: 'Recurring Pattern',
            contextNote: 'Cross-case documentation clarity pattern observed across 2+ questions.',
            verificationNote: 'Generalized writer rule for improving Zebra TechDocs.',
            lensTags: ['all', 'patterns', 'fixes'],
            caseIds: [],
            questionIds: [],
          });
        }
        patternsMap.get(patId).caseIds.push(c.id);
        patternsMap.get(patId).questionIds.push(qId);
      }
    }
    // Keep ONLY established cross-case recurring patterns (>= 2 distinct cases sharing theme + root cause),
    // matching Report & Replies synthesizeCrossCasePatterns().establishedCandidatePatterns!
    for (const [patId, patNode] of [...patternsMap.entries()]) {
      if ((patNode.caseIds?.length || 0) < 2) {
        patternsMap.delete(patId);
      } else {
        for (const qId of patNode.questionIds || []) {
          edges.push({ from: qId, to: patId, kind: 'question-pattern', colorKey: 'pattern' });
        }
      }
    }
  } else {
    // Synthesize directly from Swarm snapshot tasks, messages & members
    const messages = Array.isArray(snapshot?.messages) ? snapshot.messages : [];
    const planTasks = Array.isArray(snapshot?.plan?.tasks)
      ? snapshot.plan.tasks
      : (snapshot?.plan?.tasks && typeof snapshot.plan.tasks === 'object'
        ? Object.entries(snapshot.plan.tasks).map(([owner, desc], i) => ({
            id: `task-${i + 1}`,
            title: String(desc || owner),
            owner,
            status: 'done',
          }))
        : []);

    const caseTasks = planTasks.filter((t) => {
      const own = String(t.owner || '');
      const th = String(t.thread || '');
      return own.startsWith('case-') || th === 'cases' || /audit|check|verify/i.test(String(t.title || ''));
    });

    const sourceItems = caseTasks.length > 0
      ? caseTasks.slice(0, 12)
      : messages.filter((m) => String(m.agent || '').startsWith('case-')).slice(0, 10).map((m) => ({
          id: `msg-${m.seq}`,
          title: cleanKuLabel(m.summaryText || m.text || 'Case Check', 44),
          owner: m.agent,
          status: 'done',
          seq: m.seq,
        }));

    for (const item of sourceItems) {
      const owner = String(item.owner || '');
      const relatedMsgs = messages.filter((m) => m.agent === owner || (Array.isArray(m.brief_targets) && m.brief_targets.includes(owner)));
      const combinedText = `${item.title || ''} ${relatedMsgs.map((m) => m.summaryText || m.text || '').join(' ')}`;
      const prod = inferProductFromText(combinedText);
      const pNode = ensureProduct(prod.slug, prod.label);
      const hasFix = /DOCUMENTATION_REVIEW_CANDIDATE|Suggested doc fix|proposed|before|mismatch|missing|unclear/i.test(combinedText);
      const hasNoChange = /NO_CHANGE_CANDIDATE|Docs Already Clear|No doc change|DIRECT_AND_COMPLETE/i.test(combinedText);
      const hasUnresolved = /UNRESOLVED|Needs device info|INSUFFICIENT_EVIDENCE|timed out|ERROR/i.test(combinedText);
      const colorKey = hasFix ? 'fixes' : hasNoChange ? 'ready' : hasUnresolved ? 'info' : 'analyzing';
      const qId = `q:${item.id || owner || questions.length + 1}`;
      const urlMatch = combinedText.match(/https:\/\/techdocs\.zebra\.com\/[^\s<>)"']+/i);
      const bestSummaryMsg = relatedMsgs.find((m) => m.agent === owner && m.kind !== 'brief') || relatedMsgs[0];
      const diffMsg = relatedMsgs.find((m) => m.diff || (m.originalExcerpt && m.proposedWording));
      const lensTags = ['all'];
      if (colorKey === 'fixes') lensTags.push('fixes');
      if (colorKey === 'ready') lensTags.push('ready');
      const isWorking = activeWorkerCases.has(owner) || String(item.status || '').toLowerCase() === 'running';

      questions.push({
        id: qId,
        kind: 'question',
        memberName: owner,
        seq: Number(item.seq || bestSummaryMsg?.seq || 0) || 0,
        productSlug: prod.slug,
        dispositionKey: colorKey,
        colorKey,
        label: cleanKuLabel(item.title || `${prod.label} Question`, 42),
        shortLabel: cleanKuLabel(item.title || prod.label, 22),
        badgeLabel: colorKey === 'fixes' ? 'Suggested Doc Fix' : colorKey === 'ready' ? 'Ready Cited Reply' : colorKey === 'info' ? 'Needs Device Info' : 'Checking',
        contextNote: `${prod.label}: ${cleanKuLabel(item.title || 'Developer question checked by team', 140)}`,
        evidenceNote: urlMatch ? `Official ${prod.label} TechDocs guide admitted and verified.` : `Verified against official ${prod.label} TechDocs.`,
        evidenceUrl: urlMatch ? urlMatch[0] : '',
        diffNote: diffMsg
          ? {
              originalExcerpt: String(diffMsg.diff?.originalExcerpt || diffMsg.originalExcerpt || ''),
              proposedWording: String(diffMsg.diff?.proposedWording || diffMsg.proposedWording || ''),
              engineeringQuestion: String(diffMsg.diff?.engineeringQuestion || ''),
              sectionHeading: prod.label,
            }
          : null,
        verificationNote: cleanKuLabel(bestSummaryMsg?.summaryText || bestSummaryMsg?.text || 'Verified on Swarm board.', 180),
        activePulse: isWorking,
        lensTags,
      });
      edges.push({ from: pNode.id, to: qId, kind: 'product-question', colorKey });

      if (urlMatch) {
        const gId = `guide:${urlMatch[0]}`;
        if (!guidesMap.has(gId)) {
          const seg = urlMatch[0].replace(/^https:\/\/techdocs\.zebra\.com\//i, '').replace(/\/$/, '');
          guidesMap.set(gId, {
            id: gId,
            kind: 'guide',
            productSlug: prod.slug,
            colorKey: 'guide',
            label: `${prod.label} · ${cleanKuLabel(seg.split('/').slice(-2).join(' / '), 26)}`,
            shortLabel: cleanKuLabel(seg.split('/').slice(-1)[0] || prod.label, 18),
            url: urlMatch[0],
            badgeLabel: 'Official Guide',
            contextNote: `${prod.label} Official TechDocs Page`,
            evidenceNote: `Admitted official ${prod.label} documentation page.`,
            evidenceUrl: urlMatch[0],
            verificationNote: 'Admitted official guide referenced in this Swarm run.',
            lensTags: ['all', 'guides'],
          });
        }
        edges.push({ from: qId, to: gId, kind: 'question-guide', colorKey: 'guide' });
      }
    }

    // Add recurring pattern diamonds ONLY when explicitly established across >= 2 cases
    const fixQs = questions.filter((q) => q.colorKey === 'fixes');
    const explicitEstablished = Number(snapshot?.meta?.establishedPatterns || 0);
    if (fixQs.length >= 2 && explicitEstablished > 0) {
      const patId = 'pattern:recurring-clarity';
      patternsMap.set(patId, {
        id: patId,
        kind: 'pattern',
        colorKey: 'pattern',
        label: `Recurring Clarity Patterns (${fixQs.length})`,
        shortLabel: `${fixQs.length} Clarity Fixes`,
        badgeLabel: 'Recurring Pattern',
        contextNote: `Connects ${fixQs.length} questions with suggested documentation wording improvements.`,
        verificationNote: 'Open Full Report & Ready Replies to review copy-paste edits.',
        lensTags: ['all', 'patterns', 'fixes'],
      });
      for (const fq of fixQs) {
        edges.push({ from: fq.id, to: patId, kind: 'question-pattern', colorKey: 'pattern' });
      }
    }
  }

  // Ensure standby fallback products if snapshot is empty
  if (productsMap.size === 0) {
    ensureProduct('datawedge', 'DataWedge');
    ensureProduct('stagenow', 'StageNow');
    ensureProduct('enterprise-browser', 'Enterprise Browser');
    ensureProduct('ehs', 'Enterprise Home Screen');
  }

  const sun = {
    id: 'sun',
    kind: 'sun',
    colorKey: 'analyzing',
    label: cleanKuLabel(snapshot?.title || linkedRun?.goal || 'Zebra TechDocs Study', 34),
    shortLabel: 'Study Hub',
    badgeLabel: 'Knowledge Universe',
    contextNote: `${productsMap.size} products · ${questions.length} questions · ${guidesMap.size} official guides · ${patternsMap.size} recurring ${patternsMap.size === 1 ? 'pattern' : 'patterns'}`,
    verificationNote: 'Click any product, question, official guide, or pattern diamond to inspect verified evidence.',
    lensTags: ['all', 'fixes', 'ready', 'guides', 'patterns'],
  };

  for (const p of productsMap.values()) {
    edges.push({ from: 'sun', to: p.id, kind: 'hub-product', colorKey: p.colorKey });
  }

  // Deduplicate any colliding shortLabels cleanly (e.g. "DataWedge 15.0…" x3 → "DW · GetConfig", "DW · Status", or "#1/#2")
  const usedShorts = new Map();
  const makeUniqueShort = (node) => {
    const base = String(node.shortLabel || node.label || 'Item').trim();
    const norm = base.toLowerCase();
    const count = (usedShorts.get(norm) || 0) + 1;
    usedShorts.set(norm, count);
    if (count === 1) return base;
    const urlSeg = String(node.evidenceUrl || node.url || '').split('#')[0].split('/').filter(Boolean).pop() || '';
    if (urlSeg && urlSeg.length <= 12) {
      const slugTag = urlSeg.replace(/[^a-z0-9]/gi, '').slice(0, 8);
      if (slugTag && !base.toLowerCase().includes(slugTag.toLowerCase())) {
        return `${base.replace(/…$/, '').slice(0, 12)}·${slugTag}`;
      }
    }
    return `${base.replace(/…$/, '').slice(0, 15)} #${count}`;
  };
  for (const node of [...productsMap.values(), ...questions, ...guidesMap.values(), ...patternsMap.values()]) {
    node.shortLabel = makeUniqueShort(node);
  }

  return {
    sun,
    products: [...productsMap.values()],
    questions,
    guides: [...guidesMap.values()],
    patterns: [...patternsMap.values()],
    nodes: [sun, ...productsMap.values(), ...questions, ...guidesMap.values(), ...patternsMap.values()],
    edges,
    isRunning: String(snapshot?.anchor?.status || snapshot?.status || '').toUpperCase() === 'RUNNING',
  };
}

function normalizeKuInputModel(model) {
  if (!model || typeof model !== 'object') {
    return buildKnowledgeUniverseFromSwarmSnapshot(null, null);
  }
  if (Array.isArray(model.products) && Array.isArray(model.questions) && model.sun) {
    return model;
  }
  if (model.sun && Array.isArray(model.nodes)) {
    const allNodes = model.nodes;
    const products = allNodes.filter((n) => n.kind === 'product');
    const questions = allNodes.filter((n) => n.kind === 'question');
    const guides = allNodes.filter((n) => n.kind === 'guide' || n.kind === 'moon' || n.kind === 'quarantined' || n.kind === 'shield');
    const patterns = allNodes.filter((n) => n.kind === 'pattern' || n.kind === 'constellation');
    const edges = Array.isArray(model.curvedLinks) && model.curvedLinks.length
      ? model.curvedLinks
      : (Array.isArray(model.edges) ? model.edges : []);
    return { sun: model.sun, products, questions, guides, patterns, nodes: [model.sun, ...allNodes], edges, isRunning: Boolean(model.isRunning) };
  }
  return buildKnowledgeUniverseFromSwarmSnapshot(model.snapshot || model, model.run || model.linkedRun || null);
}

export function createKnowledgeUniverseSvg(model, opts = {}) {
  const doc = opts.doc || globalThis.document;
  const rawScheme = opts.scheme === 'forest' ? 'forest' : (opts.scheme === 'dark' ? 'dark' : 'light');
  const dark = rawScheme === 'dark';
  const isForest = rawScheme === 'forest';
  const pal = {
    ...KU_SURFACE_TOKENS[rawScheme],
    ...UNIVERSE_CANVAS_PALETTES[rawScheme],
  };
  const compact = Boolean(opts.compact);
  const lens = ['all', 'fixes', 'ready', 'guides', 'patterns'].includes(opts.lens) ? opts.lens : 'all';
  const zoom = clamp(Number(opts.zoomLevel ?? opts.zoom ?? 1) || 1, 0.65, 2.2);
  const lod = zoom < 0.9 ? 'Overview' : zoom <= 1.45 ? 'Mid' : 'Micro';
  const selectedId = opts.selectedNodeId || null;
  const reduced = Boolean(opts.reducedMotion) || prefersReducedMotion();
  const activeWorkerSet = opts.activeWorkerCases instanceof Set
    ? opts.activeWorkerCases
    : new Set(Array.isArray(opts.activeWorkerCases) ? opts.activeWorkerCases : []);
  const onSelectNode = typeof opts.onSelectNode === 'function' ? opts.onSelectNode : null;

  const data = normalizeKuInputModel(model);
  const w = Number(opts.width) || (compact ? 680 : 900);
  const h = Number(opts.height) || (compact ? 195 : 376);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rxScale = compact ? 1.70 : 1.66;
  const baseR = compact
    ? Math.min(w / (2.35 * rxScale), h * 0.41)
    : Math.min(w / (2.75 * rxScale), h * 0.425);

  const gradId = `ku-paper-bg-${compact ? 'c' : 'f'}-${dark ? 'd' : (isForest ? 'f' : 'l')}`;
  const effW = w / zoom;
  const effH = h / zoom;
  const vx = (w - effW) / 2;
  const vy = (h - effH) / 2;

  const svg = kuSvgEl(
    'svg',
    {
      class: `ku-universe-svg${compact ? ' is-compact' : ''}${reduced ? ' is-reduced-motion' : ''}`,
      viewBox: `${vx.toFixed(1)} ${vy.toFixed(1)} ${effW.toFixed(1)} ${effH.toFixed(1)}`,
      role: 'img',
      'aria-label': `Knowledge Universe constellation (${lod} detail): ${data.products.length} products, ${data.questions.length} questions, ${data.guides.length} official guides, ${data.patterns.length} recurring patterns`,
      'data-lod': lod,
    },
    null,
    doc
  );

  const defs = kuSvgEl('defs', {}, null, doc);
  const radGrad = kuSvgEl('radialGradient', { id: gradId, cx: '50%', cy: '50%', r: '68%' }, null, doc);
  radGrad.appendChild(kuSvgEl('stop', { offset: '0%', 'stop-color': dark ? '#1f1e1b' : (isForest ? '#fcfdf9' : '#fffefa') }, null, doc));
  radGrad.appendChild(kuSvgEl('stop', { offset: '58%', 'stop-color': dark ? '#141311' : (isForest ? '#f0f3eb' : '#f5f4f1') }, null, doc));
  radGrad.appendChild(kuSvgEl('stop', { offset: '100%', 'stop-color': dark ? '#100f0d' : (isForest ? '#f8f9f5' : '#fbfaf8') }, null, doc));
  defs.appendChild(radGrad);
  svg.appendChild(defs);

  // Paper radial backdrop
  svg.appendChild(kuSvgEl('rect', { x: String(vx - 40), y: String(vy - 40), width: String(effW + 80), height: String(effH + 80), fill: `url(#${gradId})` }, null, doc));

  // Subtle deterministic cotton paper constellation dust
  const dustCount = compact ? 14 : 24;
  for (let i = 0; i < dustCount; i++) {
    const st = STAR_SEEDS[i % STAR_SEEDS.length];
    svg.appendChild(
      kuSvgEl('circle', {
        cx: (st.x * w).toFixed(1),
        cy: (st.y * h).toFixed(1),
        r: (st.r * 0.85).toFixed(1),
        fill: dark ? '#f4f3ef' : '#181715',
        opacity: dark ? '0.14' : '0.07',
      }, null, doc)
    );
  }

  // 3 Concentric Dashed Orbital Guides (Product / Question / Official Guide & Pattern)
  const orbitFactors = [0.40, 0.74, 1.0];
  for (let i = 0; i < orbitFactors.length; i++) {
    const f = orbitFactors[i];
    svg.appendChild(
      kuSvgEl('ellipse', {
        class: 'ku-orbit-ring',
        cx: cx.toFixed(1),
        cy: cy.toFixed(1),
        rx: (baseR * f * rxScale).toFixed(1),
        ry: (baseR * f).toFixed(1),
        fill: 'none',
        stroke: pal.line,
        'stroke-width': i === 2 ? '1.1' : '0.9',
        'stroke-dasharray': i === 2 ? '5 5' : '3 4',
        opacity: dark ? '0.55' : '0.75',
      }, null, doc)
    );
  }

  // Place nodes deterministically on staggered orbital rings with 8-round angular anti-stacking
  const posMap = new Map();
  const placeRing = (items, ringFactor, startAngle, radiusPx) => {
    const count = Math.max(1, items.length);
    const stagger = count > 8;
    const placed = items.map((node, idx) => {
      const subFactor = stagger ? ringFactor * (idx % 2 === 0 ? 0.90 : 1.07) : ringFactor;
      const angle = startAngle + (Math.PI * 2 * idx) / count;
      return { node, angle, subFactor, r: radiusPx };
    });
    // 8-round minimum chord separation (zero overlapping orbs)
    const minSep = compact ? 22 : 30;
    for (let round = 0; round < 8; round++) {
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i], b = placed[j];
          const ax = cx + Math.cos(a.angle) * baseR * a.subFactor * rxScale;
          const ay = cy + Math.sin(a.angle) * baseR * a.subFactor;
          const bx = cx + Math.cos(b.angle) * baseR * b.subFactor * rxScale;
          const by = cy + Math.sin(b.angle) * baseR * b.subFactor;
          const dist = Math.hypot(bx - ax, by - ay);
          if (dist < minSep) {
            const push = ((minSep - dist) / Math.max(40, baseR * ringFactor)) * 0.22;
            a.angle -= push;
            b.angle += push;
          }
        }
      }
    }
    for (const p of placed) {
      const x = cx + Math.cos(p.angle) * baseR * p.subFactor * rxScale;
      const y = cy + Math.sin(p.angle) * baseR * p.subFactor;
      posMap.set(p.node.id, { node: p.node, x, y, r: p.r, angle: p.angle });
    }
  };

  posMap.set(data.sun.id, { node: data.sun, x: cx, y: cy, r: compact ? 12 : 16, angle: 0 });
  // Place products diagonally in quadrants so labels clear Study Hub completely
  placeRing(data.products, 0.40, -Math.PI * 0.75, compact ? 8 : 10);
  // Offset questions slightly from cardinal axes so top/bottom/side outward pills fan out evenly
  placeRing(data.questions, 0.74, -Math.PI * 0.45, compact ? 7.5 : 10);
  const outerItems = [...data.guides, ...data.patterns];
  placeRing(outerItems, 1.0, -Math.PI * 0.30, compact ? 5.5 : 7.5);

  const colorForNode = (n) => {
    if (n.kind === 'sun') return pal.brassRing;
    if (n.colorKey && pal[n.colorKey]) return pal[n.colorKey];
    if (n.kind === 'guide' || n.kind === 'moon') return pal.guide;
    if (n.kind === 'pattern' || n.kind === 'constellation') return pal.pattern;
    if (n.kind === 'product') return pal.analyzing;
    return pal.analyzing;
  };

  // Curved mineral edges
  const edgeGroup = kuSvgEl('g', { class: 'ku-edges-layer' }, null, doc);
  for (const edge of data.edges) {
    const a = posMap.get(edge.from);
    const b = posMap.get(edge.to);
    if (!a || !b) continue;
    const matches = nodeMatchesLens(a.node, lens) && nodeMatchesLens(b.node, lens);
    const selectedTouch = selectedId && (selectedId === a.node.id || selectedId === b.node.id);
    if (!matches && !selectedTouch) continue;
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 - (compact ? 8 : 14);
    const strokeCol = (edge.colorKey && pal[edge.colorKey]) || colorForNode(b.node);
    const attrs = {
      d: `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
      fill: 'none',
      stroke: strokeCol,
      'stroke-width': selectedTouch ? '2.0' : '1.1',
      opacity: selectedTouch ? '0.92' : (edge.kind === 'hub-product' ? '0.32' : '0.46'),
    };
    if (edge.kind === 'question-pattern') attrs['stroke-dasharray'] = '4 3';
    edgeGroup.appendChild(kuSvgEl('path', attrs, null, doc));
  }
  svg.appendChild(edgeGroup);

  // Interactive Nodes Layer (circles/diamonds rendered beneath label layer)
  const nodesGroup = kuSvgEl('g', { class: 'ku-nodes-layer' }, null, doc);
  const allPlaced = [...posMap.values()];
  const pendingLabels = [];

  for (const item of allPlaced) {
    const { node, x, y, r } = item;
    const isSun = node.kind === 'sun';
    const isPattern = node.kind === 'pattern' || node.kind === 'constellation';
    const isGuide = node.kind === 'guide' || node.kind === 'moon';
    const isQuestion = node.kind === 'question';
    const isSelected = selectedId === node.id;
    const visibleByLens = isSun || nodeMatchesLens(node, lens) || isSelected;
    const col = colorForNode(node);
    const isPulsing = !reduced && (Boolean(node.activePulse) || activeWorkerSet.has(node.id) || (node.caseId && activeWorkerSet.has(node.caseId)) || (node.memberName && activeWorkerSet.has(node.memberName)));

    const g = kuSvgEl(
      'g',
      {
        class: `ku-node ku-node-${node.kind}${isSelected ? ' is-selected' : ''}${isPulsing ? ' is-pulsing' : ''}`,
        role: 'button',
        tabindex: '0',
        'data-ku-node-id': node.id,
        'data-ku-kind': node.kind,
        'aria-label': `${node.badgeLabel || node.kind}: ${node.label}`,
        'aria-pressed': String(isSelected),
        opacity: visibleByLens ? '1' : '0.24',
      },
      null,
      doc
    );
    g.appendChild(kuSvgEl('title', {}, `${node.label}${node.badgeLabel ? ` (${node.badgeLabel})` : ''}`, doc));

    if (isPulsing) {
      g.appendChild(
        kuSvgEl('circle', {
          class: 'ku-pulse-ring',
          cx: x.toFixed(1),
          cy: y.toFixed(1),
          r: (r + 7).toFixed(1),
          fill: 'none',
          stroke: col,
          'stroke-width': '1.6',
          opacity: '0.6',
        }, null, doc)
      );
    }

    if (isSun) {
      g.appendChild(kuSvgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (r + 4.5).toFixed(1), fill: 'none', stroke: pal.brassRing, 'stroke-width': '1.4', 'stroke-dasharray': '3 2' }, null, doc));
      g.appendChild(kuSvgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: r.toFixed(1), fill: pal.brassCore, stroke: isSelected ? pal.ink : pal.brassRing, 'stroke-width': isSelected ? '2.4' : '1.8' }, null, doc));
    } else if (isPattern) {
      const d = r * 1.18;
      const pts = `${x.toFixed(1)},${(y - d).toFixed(1)} ${(x + d * 0.88).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${(y + d).toFixed(1)} ${(x - d * 0.88).toFixed(1)},${y.toFixed(1)}`;
      g.appendChild(kuSvgEl('polygon', { points: pts, fill: col, stroke: isSelected ? pal.ink : pal.elevated, 'stroke-width': isSelected ? '2.2' : '1.4' }, null, doc));
    } else if (isGuide) {
      g.appendChild(kuSvgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: r.toFixed(1), fill: pal.elevated, stroke: col, 'stroke-width': isSelected ? '2.4' : '1.6' }, null, doc));
      g.appendChild(kuSvgEl('circle', { cx: (x + r * 0.22).toFixed(1), cy: (y - r * 0.14).toFixed(1), r: (r * 0.38).toFixed(1), fill: col }, null, doc));
    } else {
      if (isQuestion && node.dispositionKey === 'fixes') {
        g.appendChild(kuSvgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (r + 3.2).toFixed(1), fill: 'none', stroke: col, 'stroke-width': '1.4' }, null, doc));
      } else if (isQuestion && node.dispositionKey === 'info') {
        g.appendChild(kuSvgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (r + 3.0).toFixed(1), fill: 'none', stroke: col, 'stroke-width': '1.25', 'stroke-dasharray': '2.5 2.5' }, null, doc));
      }
      g.appendChild(kuSvgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: r.toFixed(1), fill: col, stroke: isSelected ? pal.ink : pal.elevated, 'stroke-width': isSelected ? '2.4' : '1.4' }, null, doc));
      if (isQuestion) {
        const glyph = node.dispositionKey === 'fixes' ? '!' : node.dispositionKey === 'ready' ? '✓' : node.dispositionKey === 'info' ? '?' : '·';
        g.appendChild(
          kuSvgEl('text', {
            x: x.toFixed(1),
            y: (y + 3.5).toFixed(1),
            'text-anchor': 'middle',
            'font-size': compact ? '8.5' : '10.5',
            'font-weight': '700',
            fill: dark ? '#100f0d' : '#fffefa',
            'font-family': 'var(--font-sans)',
          }, glyph, doc)
        );
      }
    }

    const showLabel = isSelected
      || isSun
      || node.kind === 'product'
      || isPattern
      || (!compact && lod !== 'Overview' && isQuestion)
      || (!compact && lod === 'Micro' && isGuide);

    if (showLabel && visibleByLens) {
      const priority = isSun ? 0 : isSelected ? 1 : node.kind === 'product' ? 2 : isPattern ? 3 : isQuestion ? 4 : 5;
      pendingLabels.push({ item, node, x, y, r, col, isSun, isSelected, priority });
    }

    if (onSelectNode) {
      g.addEventListener('click', (ev) => {
        ev.stopPropagation?.();
        onSelectNode(node);
      });
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault?.();
          onSelectNode(node);
        }
      });
    }
    nodesGroup.appendChild(g);
  }
  svg.appendChild(nodesGroup);

  // Dedicated Top Labels Layer with 2D Bounding-Box Collision Avoidance (zero occlusion of hub/badges/other pills)
  const labelsGroup = kuSvgEl('g', { class: 'ku-labels-layer' }, null, doc);
  const occupiedBoxes = [];
  // Reserve every node circle's footprint first so NO label can ever overlap ANY node circle, hub orb, or status glyph
  for (const item of allPlaced) {
    const pad = item.node.kind === 'sun' ? (compact ? 14 : 20) : 5;
    occupiedBoxes.push({
      x1: item.x - item.r - pad,
      y1: item.y - item.r - pad,
      x2: item.x + item.r + pad,
      y2: item.y + item.r + pad,
    });
  }

  const boxOverlapArea = (a, b, pad = 3) => {
    const ox = Math.min(a.x2 + pad, b.x2) - Math.max(a.x1 - pad, b.x1);
    const oy = Math.min(a.y2 + pad, b.y2) - Math.max(a.y1 - pad, b.y1);
    return ox > 0 && oy > 0 ? ox * oy : 0;
  };
  const totalOverlap = (box) => {
    let area = 0;
    for (const occ of occupiedBoxes) area += boxOverlapArea(box, occ, 3);
    return area;
  };

  pendingLabels.sort((a, b) => a.priority - b.priority);
  for (const entry of pendingLabels) {
    const { node, x, y, r, col, isSun, isSelected } = entry;
    const maxChars = isSun ? 14 : node.kind === 'product' ? (compact ? 14 : 18) : (compact ? 14 : 20);
      const rawShort = node.kind === 'product' && node.label === 'Enterprise Home Screen'
        ? 'Home Screen'
        : (node.shortLabel || node.label);
      const lblText = cleanKuLabel(rawShort, maxChars);
    const pillW = Math.max(54, Math.min(compact ? 112 : 148, Math.round(lblText.length * (compact ? 5.6 : 6.1) + 14)));
    const pillH = compact ? 15 : 18;
    const margin = 6;

    const makeBox = (lx, ly) => {
      const clx = clamp(lx, margin, Math.max(margin, w - pillW - margin));
      const cly = clamp(ly, margin, Math.max(margin, h - pillH - margin));
      return { x1: clx, y1: cly, x2: clx + pillW, y2: cly + pillH };
    };

    const candidates = [];
    if (isSun) {
      candidates.push(makeBox(x - pillW / 2, y + r + 5));
      candidates.push(makeBox(x - pillW / 2, y - r - pillH - 5));
    } else if (node.kind === 'product') {
      const dxSign = x >= cx ? 1 : -1;
      const dySign = y >= cy ? 1 : -1;
      // Place product pill cleanly outward from hub along its quadrant
      candidates.push(makeBox(dxSign > 0 ? x + r + 6 : x - r - pillW - 6, y - pillH / 2));
      candidates.push(makeBox(x - pillW / 2, dySign > 0 ? y + r + 5 : y - r - pillH - 5));
      candidates.push(makeBox(dxSign > 0 ? x + r + 6 : x - r - pillW - 6, y + dySign * 14 - pillH / 2));
      candidates.push(makeBox(dxSign > 0 ? x + r + 14 : x - r - pillW - 14, y - dySign * 14 - pillH / 2));
    } else {
      // Outward-directed question/pattern/guide pills (side-margin fan-out avoids crowding the rings!)
      const dx = x - cx;
      const dy = y - cy;
      const isRight = dx >= 24;
      const isLeft = dx <= -24;
      const isTop = dy < -baseR * 0.45;
      const isBottom = dy > baseR * 0.45;

      if (isTop && Math.abs(dx) < 85) {
        candidates.push(makeBox(x - pillW / 2, y - r - pillH - 6));
        candidates.push(makeBox(dx >= 0 ? x + r + 8 : x - r - pillW - 8, y - pillH / 2 - 4));
      } else if (isBottom && Math.abs(dx) < 85) {
        candidates.push(makeBox(x - pillW / 2, y + r + 6));
        candidates.push(makeBox(dx >= 0 ? x + r + 8 : x - r - pillW - 8, y - pillH / 2 + 4));
      }

      const sideX = isRight
        ? Math.max(x + r + 12, cx + baseR * rxScale * 0.86)
        : isLeft
        ? Math.min(x - r - pillW - 12, cx - baseR * rxScale * 0.86 - pillW)
        : x - pillW / 2;

      candidates.push(makeBox(sideX, y - pillH / 2));
      candidates.push(makeBox(isRight ? x + r + 8 : (isLeft ? x - r - pillW - 8 : x - pillW / 2), y - pillH / 2));
      for (const yOff of [-16, 16, -28, 28, -42, 42]) {
        candidates.push(makeBox(sideX, y - pillH / 2 + yOff));
      }
      candidates.push(makeBox(x - pillW / 2, dy >= 0 ? y + r + 6 : y - r - pillH - 6));
      candidates.push(makeBox(x - pillW / 2, dy >= 0 ? y - r - pillH - 6 : y + r + 6));
      for (const xOff of [24, -24, 48, -48]) {
        for (const yOff of [-20, 20, -36, 36]) {
          candidates.push(makeBox(sideX + xOff, y - pillH / 2 + yOff));
        }
      }
    }

    let bestBox = candidates[0];
    let bestScore = Infinity;
    let bestOv = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const ov = totalOverlap(cand);
      const distPenalty = Math.hypot((cand.x1 + pillW / 2) - x, (cand.y1 + pillH / 2) - y) * 0.08;
      const score = ov * 100 + distPenalty + i * 0.5;
      if (ov === 0) {
        bestBox = cand;
        bestScore = score;
        bestOv = 0;
        break;
      }
      if (score < bestScore) {
        bestScore = score;
        bestBox = cand;
        bestOv = ov;
      }
    }
    // Never pile secondary pills on top of each other or over node circles (dots still have hover titles & click inspection)
    if (!isSun && !isSelected && node.kind !== 'product' && bestOv > 0) {
      continue;
    }
    occupiedBoxes.push(bestBox);

    // Subtle leader tick whenever pill sits outward from its node
    const pillCx = (bestBox.x1 + bestBox.x2) * 0.5;
    const pillCy = (bestBox.y1 + bestBox.y2) * 0.5;
    const anchorX = pillCx > x + r ? bestBox.x1 : (pillCx < x - r ? bestBox.x2 : pillCx);
    const anchorY = pillCy > y + r ? bestBox.y1 : (pillCy < y - r ? bestBox.y2 : pillCy);
    const gapDist = Math.hypot(anchorX - x, anchorY - y);
    if (!isSun && gapDist > r + 7) {
      const ux = (anchorX - x) / Math.max(1, gapDist);
      const uy = (anchorY - y) / Math.max(1, gapDist);
      labelsGroup.appendChild(
        kuSvgEl('line', {
          class: 'ku-label-leader',
          x1: (x + ux * (r + 3)).toFixed(1),
          y1: (y + uy * (r + 3)).toFixed(1),
          x2: anchorX.toFixed(1),
          y2: anchorY.toFixed(1),
          stroke: isSelected ? col : pal.line,
          'stroke-width': isSelected ? '1.2' : '0.9',
          opacity: isSelected ? '0.85' : '0.65',
        }, null, doc)
      );
    }

    const lg = kuSvgEl('g', { class: `ku-label-pill${isSelected ? ' is-selected' : ''}` }, null, doc);
    lg.appendChild(
      kuSvgEl('rect', {
        x: bestBox.x1.toFixed(1),
        y: bestBox.y1.toFixed(1),
        width: pillW.toFixed(1),
        height: String(pillH),
        rx: '4',
        fill: pal.elevated,
        stroke: isSelected ? col : pal.line,
        'stroke-width': isSelected ? '1.5' : '0.9',
      }, null, doc)
    );
    lg.appendChild(
      kuSvgEl('text', {
        x: (bestBox.x1 + pillW / 2).toFixed(1),
        y: (bestBox.y1 + pillH / 2 + 3.2).toFixed(1),
        'text-anchor': 'middle',
        'font-size': compact ? '8.8' : '10.2',
        'font-weight': isSun || isSelected ? '700' : '600',
        fill: pal.ink,
        'font-family': 'var(--font-sans)',
      }, lblText, doc)
    );
    if (onSelectNode) {
      lg.addEventListener('click', (ev) => {
        ev.stopPropagation?.();
        onSelectNode(node);
      });
    }
    labelsGroup.appendChild(lg);
  }
  svg.appendChild(labelsGroup);
  svg._kuNodes = data.nodes;
  svg._kuLodLabel = lod;
  return svg;
}

export function renderKnowledgeUniverseInspector(
  container,
  node,
  { doc = globalThis.document, onJumpToReport = null, onCopyReply = null, onFilterBoard = null } = {}
) {
  if (!container || !doc) return;
  if (typeof container.replaceChildren === 'function') container.replaceChildren();
  else while (container.firstChild) container.removeChild(container.firstChild);
  if (!node) {
    container.appendChild(kuDomEl('p', 'ku-insp-empty', 'Click any product, question, official guide, or pattern diamond to inspect verified findings.', doc));
    return;
  }

  const head = kuDomEl('div', 'ku-insp-head', null, doc);
  const titleWrap = kuDomEl('div', 'ku-insp-title-wrap', null, doc);
  titleWrap.appendChild(kuDomEl('span', 'pill', node.badgeLabel || 'Knowledge Node', doc));
  titleWrap.appendChild(kuDomEl('h4', 'ku-insp-title', node.label || 'Zebra TechDocs', doc));
  head.appendChild(titleWrap);

  const actRow = kuDomEl('div', 'btn-row', null, doc);
  if (node.copyableCitedReply && typeof onCopyReply === 'function') {
    const copyBtn = kuDomEl('button', 'btn-sm', 'Copy Reply', doc);
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => onCopyReply(node.copyableCitedReply, node));
    actRow.appendChild(copyBtn);
  }
  if (node.memberName && typeof onFilterBoard === 'function') {
    const boardBtn = kuDomEl('button', 'btn-sm', 'View on Board', doc);
    boardBtn.type = 'button';
    boardBtn.addEventListener('click', () => onFilterBoard(node.memberName, node.seq));
    actRow.appendChild(boardBtn);
  }
  if (typeof onJumpToReport === 'function') {
    const repBtn = kuDomEl('button', 'btn-primary btn-sm', 'Open Full Report →', doc);
    repBtn.type = 'button';
    repBtn.addEventListener('click', () => onJumpToReport(node));
    actRow.appendChild(repBtn);
  }
  if (actRow.firstChild) head.appendChild(actRow);
  container.appendChild(head);

  // Unboxed left-rule #c / #e / #d / #v notes grid (Qingzhi 2.0 editorial rhythm)
  const notesGrid = kuDomEl('div', 'ku-insp-notes', null, doc);
  const appendRuleNote = (code, label, bodyText, cls, linkUrl = '') => {
    if (!bodyText && !linkUrl) return;
    const item = kuDomEl('div', `ku-rule-note ${cls}`, null, doc);
    const meta = kuDomEl('div', 'ku-rule-head', null, doc);
    if (code) meta.appendChild(kuDomEl('span', 'ku-rule-code', code, doc));
    meta.appendChild(kuDomEl('span', 'ku-rule-label', label, doc));
    item.appendChild(meta);
    if (bodyText) {
      const cleanBody = String(bodyText)
        .replace(/https?:\/\/[^\s<>)"']+/gi, 'official TechDocs guide')
        .replace(/\benterprise-browser\b/gi, 'Enterprise Browser')
        .replace(/\bemdk-for-xamarin\b/gi, 'EMDK for .NET / Xamarin')
        .replace(/\bemdk-for-android\b/gi, 'EMDK for Android');
      item.appendChild(kuDomEl('p', 'ku-rule-body', cleanBody, doc));
    }
    if (linkUrl) {
      try {
        const u = new URL(linkUrl);
        if (u.protocol === 'https:' && !u.username && !u.password && !u.port && (u.hostname === 'techdocs.zebra.com' || node.productSlug === 'custom-docs')) {
          const a = kuDomEl('a', 'ku-rule-link', u.hostname === 'techdocs.zebra.com' ? 'Open Official TechDocs ↗' : `Open ${u.hostname} ↗`, doc);
          a.href = u.href;
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          a.setAttribute('data-raw-evidence', 'true');
          item.appendChild(a);
        }
      } catch {}
    }
    notesGrid.appendChild(item);
  };

  appendRuleNote('', 'Context', node.contextNote || node.summary || node.subtitle || '', 'is-role-c');
  appendRuleNote('', 'Official Guide Evidence', node.quoteSnippet || node.evidenceNote || '', 'is-role-e', node.evidenceUrl || node.url || '');
  if (node.diffNote && (node.diffNote.originalExcerpt || node.diffNote.proposedWording)) {
    const diffText = [
      node.diffNote.originalExcerpt ? `Before: ${node.diffNote.originalExcerpt}` : '',
      node.diffNote.proposedWording ? `After: ${node.diffNote.proposedWording}` : '',
      node.diffNote.engineeringQuestion ? `Check with Engineering: ${node.diffNote.engineeringQuestion}` : '',
    ].filter(Boolean).join(' · ');
    appendRuleNote('', 'Suggested Doc Fix', diffText, 'is-role-d');
  }
  appendRuleNote('', 'Verification & Outcome', node.verificationNote || '', 'is-role-v');

  container.appendChild(notesGrid);
}
