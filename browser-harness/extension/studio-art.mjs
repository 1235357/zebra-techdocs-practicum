// Programmatic SVG vector art, mineral halftone banners, and inline UI icons for Zebra TechDocs Assistant.
// Qingzhi 2.0 (Variant A) printmaking mineral palette. Zero innerHTML, zero inline style="", zero external assets.

const SVG_NS = 'http://www.w3.org/2000/svg';

export function makeSvgEl(tag, attrs = {}, text = null, doc = globalThis.document) {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  if (text !== null) el.textContent = String(text);
  return el;
}

export function createBrandMarkSvg(size = 24, doc = globalThis.document) {
  const svg = makeSvgEl(
    'svg',
    {
      class: 'brand-mark-svg',
      width: String(size),
      height: String(size),
      viewBox: '0 0 24 24',
      role: 'img',
      'aria-label': 'Zebra TechDocs Assistant Mark',
    },
    null,
    doc
  );
  // Warm cotton paper ground with #181715 hairline and 4 harmonious mineral inks (IKB, Terracotta, Celadon, Ochre)
  svg.appendChild(makeSvgEl('rect', { x: '1', y: '1', width: '22', height: '22', rx: '3', fill: '#fbfaf8', stroke: '#181715', 'stroke-width': '1.4' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '4', y: '4', width: '7', height: '7', rx: '1', fill: '#002fa7' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '13', y: '4', width: '7', height: '7', rx: '1', fill: '#9e3b28' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '4', y: '13', width: '7', height: '7', rx: '1', fill: '#155e4a' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '13', y: '13', width: '7', height: '7', rx: '1', fill: '#7d5612' }, null, doc));
  svg.appendChild(makeSvgEl('line', { x1: '12', y1: '2.5', x2: '12', y2: '21.5', stroke: '#181715', 'stroke-width': '0.9', opacity: '0.28' }, null, doc));
  svg.appendChild(makeSvgEl('line', { x1: '2.5', y1: '12', x2: '21.5', y2: '12', stroke: '#181715', 'stroke-width': '0.9', opacity: '0.28' }, null, doc));
  return svg;
}

const IKB_PALETTE = Object.freeze({ bg: '#002fa7', fg: '#fffefa', sub: '#8ab0ff', ink: '#181715' });
const TERRACOTTA_PALETTE = Object.freeze({ bg: '#9e3b28', fg: '#fffefa', sub: '#faf1ef', ink: '#301b16' });
const CELADON_PALETTE = Object.freeze({ bg: '#155e4a', fg: '#fffefa', sub: '#edf6f3', ink: '#152822' });
const OCHRE_PALETTE = Object.freeze({ bg: '#7d5612', fg: '#fffefa', sub: '#f8f3e7', ink: '#2d2314' });

export const STUDIO_ART_PALETTES = Object.freeze({
  ikb: IKB_PALETTE,
  terracotta: TERRACOTTA_PALETTE,
  celadon: CELADON_PALETTE,
  ochre: OCHRE_PALETTE,
  // Legacy preset key aliases mapped to calm mineral inks (zero neon leaks)
  orange: TERRACOTTA_PALETTE,
  lime: CELADON_PALETTE,
  yellow: OCHRE_PALETTE,
});

export function createHalftoneArtSvg(variant = 'ikb', doc = globalThis.document) {
  const key = String(variant || 'ikb').toLowerCase();
  const normalized =
    key === 'orange' ? 'terracotta'
      : key === 'lime' ? 'celadon'
        : key === 'yellow' ? 'ochre'
          : key;
  const pal = STUDIO_ART_PALETTES[normalized] || STUDIO_ART_PALETTES.ikb;
  const svg = makeSvgEl(
    'svg',
    {
      class: `mission-art-svg mission-art-${normalized}`,
      viewBox: '0 0 180 120',
      'aria-hidden': 'true',
    },
    null,
    doc
  );
  svg.appendChild(makeSvgEl('rect', { x: '0', y: '0', width: '180', height: '120', fill: pal.bg }, null, doc));

  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 7; col++) {
      const r = Math.max(1.2, 4.4 - (col * 0.38) - (row * 0.12));
      svg.appendChild(
        makeSvgEl(
          'circle',
          {
            cx: String(16 + col * 14),
            cy: String(18 + row * 16),
            r: r.toFixed(1),
            fill: pal.sub,
            opacity: '0.52',
          },
          null,
          doc
        )
      );
    }
  }

  if (normalized === 'ikb') {
    svg.appendChild(makeSvgEl('circle', { cx: '124', cy: '60', r: '34', fill: 'none', stroke: pal.fg, 'stroke-width': '2' }, null, doc));
    svg.appendChild(makeSvgEl('circle', { cx: '124', cy: '60', r: '18', fill: 'none', stroke: pal.sub, 'stroke-width': '1.5', 'stroke-dasharray': '4 3' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '82', y1: '60', x2: '166', y2: '60', stroke: pal.fg, 'stroke-width': '1.5' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '124', y1: '18', x2: '124', y2: '102', stroke: pal.fg, 'stroke-width': '1.5' }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '119', y: '55', width: '10', height: '10', fill: pal.fg }, null, doc));
  } else if (normalized === 'terracotta') {
    svg.appendChild(makeSvgEl('rect', { x: '84', y: '22', width: '36', height: '76', fill: pal.fg }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '126', y: '22', width: '36', height: '76', fill: 'none', stroke: pal.fg, 'stroke-width': '2' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '92', y1: '40', x2: '112', y2: '40', stroke: pal.bg, 'stroke-width': '3' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '92', y1: '52', x2: '108', y2: '52', stroke: pal.ink, 'stroke-width': '2', opacity: '0.55' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '134', y1: '40', x2: '154', y2: '40', stroke: pal.fg, 'stroke-width': '3' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '134', y1: '52', x2: '150', y2: '52', stroke: pal.fg, 'stroke-width': '2' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '134', y1: '64', x2: '154', y2: '64', stroke: pal.fg, 'stroke-width': '2' }, null, doc));
  } else if (normalized === 'celadon') {
    svg.appendChild(makeSvgEl('path', { d: 'M 94 94 L 126 26 L 158 94 Z', fill: 'none', stroke: pal.fg, 'stroke-width': '2.2' }, null, doc));
    svg.appendChild(makeSvgEl('circle', { cx: '126', cy: '26', r: '6', fill: pal.fg }, null, doc));
    svg.appendChild(makeSvgEl('circle', { cx: '94', cy: '94', r: '5', fill: pal.sub }, null, doc));
    svg.appendChild(makeSvgEl('circle', { cx: '158', cy: '94', r: '5', fill: pal.sub }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '86', y1: '64', x2: '166', y2: '64', stroke: pal.fg, 'stroke-width': '1.4', 'stroke-dasharray': '3 3' }, null, doc));
  } else {
    svg.appendChild(makeSvgEl('rect', { x: '84', y: '24', width: '78', height: '14', fill: pal.fg }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '84', y: '46', width: '58', height: '10', fill: pal.sub, opacity: '0.85' }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '84', y: '64', width: '72', height: '10', fill: pal.sub, opacity: '0.85' }, null, doc));
    svg.appendChild(makeSvgEl('polygon', { points: '136,80 150,92 136,104 122,92', fill: 'none', stroke: pal.fg, 'stroke-width': '2.2' }, null, doc));
  }

  return svg;
}

const ICON_PATHS = {
  overview: ['M3 3h8v8H3z', 'M13 3h8v8h-8z', 'M3 13h8v8H3z', 'M13 13h8v8h-8z'],
  console: ['M4 5h16v12H4z', 'M8 21h8', 'M12 17v4', 'M7 9l3 3-3 3', 'M12 15h5'],
  reports: ['M6 3h9l5 5v13H6z', 'M15 3v5h5', 'M9 12h6', 'M9 16h6'],
  swarm: [
    'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z',
    'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    'M12 3v7',
    'M19.8 16.5l-6.1-3.5',
    'M4.2 16.5l6.1-3.5',
  ],
  skills: ['M12 2l3 6 6 .9-4.5 4.4 1.1 6.2L12 16.5l-5.6 3 1.1-6.2L3 8.9 9 8z'],
  workspace: ['M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3v12c0 1.7-3.6 3-8 3s-8-1.3-8-3z', 'M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'],
  sun: ['M12 4v2', 'M12 18v2', 'M4 12h2', 'M18 12h2', 'M6.3 6.3l1.4 1.4', 'M16.3 16.3l1.4 1.4', 'M6.3 17.7l1.4-1.4', 'M16.3 7.7l1.4-1.4', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  moon: ['M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z'],
  play: ['M6 4l14 8-14 8z'],
  pause: ['M6 4h4v16H6z', 'M14 4h4v16h-4z'],
  check: ['M4 12.5l5.2 5.2L20 7'],
  warn: ['M12 3l10 18H2z', 'M12 9v5', 'M12 17.5h.01'],
  lock: ['M6 11h12v10H6z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  download: ['M12 3v12', 'M7 10l5 5 5-5', 'M4 19h16'],
  probe: ['M4 12h4l2-5 4 10 2-5h4'],
  shield: ['M12 2l8 4v6c0 5.2-3.4 9.5-8 10-4.6-.5-8-4.8-8-10V6z'],
  bolt: ['M13 2L4 14h7l-1 8 9-12h-7l1-8z'],
  clipboard: ['M9 4h6v3H9z', 'M9 5H6v16h12V5h-3', 'M9 12h6', 'M9 16h4'],
  compass: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3 6.3-2.1z'],
  universe: ['M12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0', 'M3.5 14.5C2 11.2 6.2 7.2 12 6.2s10 2.2 8.5 5.6-6.2 6.2-12 5.4-4-1.2-5-2.7z', 'M18.5 7.2m-1.4 0a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0'],
  settings: ['M4 7h16', 'M4 12h16', 'M4 17h16', 'M9 5v4', 'M15 10v4', 'M11 15v4'],
  expand: ['M14 4h6v6', 'M10 14L20 4', 'M19 14v5H5V5h5'],
  copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
};

export function createUiIconSvg(name, size = 16, doc = globalThis.document) {
  const paths = ICON_PATHS[name] || ICON_PATHS.check;
  const svg = makeSvgEl(
    'svg',
    {
      class: `ui-icon ui-icon-${name}`,
      width: String(size),
      height: String(size),
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.8',
      'stroke-linecap': 'square',
      'stroke-linejoin': 'miter',
      'aria-hidden': 'true',
    },
    null,
    doc
  );
  for (const d of paths) {
    svg.appendChild(makeSvgEl('path', { d }, null, doc));
  }
  return svg;
}

// Calm Qingzhi 2.0 / Midnight Ink 2.0 mineral avatar palettes (zero neon or Tailwind blue leaks)
const PIXEL_BEE_PALETTES = Object.freeze([
  Object.freeze({ bg: '#1f1e1b', frame: '#393833', body: '#e5be73', shade: '#b58d3b', stripe: '#181715', wing: '#f4f3ef', wingEdge: '#b9b7b2', accent: '#f8f3e7', eye: '#100f0d', hat: '#9e3b28', hatType: 'crown' }),
  Object.freeze({ bg: '#152822', frame: '#2a453c', body: '#6fc7ae', shade: '#3c8f78', stripe: '#101d19', wing: '#edf6f3', wingEdge: '#9fd2c3', accent: '#edf6f3', eye: '#100f0d', hat: '#8ab0ff', hatType: 'visor' }),
  Object.freeze({ bg: '#1b2940', frame: '#334268', body: '#8ab0ff', shade: '#4c71b8', stripe: '#101824', wing: '#ebf0fc', wingEdge: '#9db0d4', accent: '#dde7f7', eye: '#100f0d', hat: '#e5be73', hatType: 'glasses' }),
  Object.freeze({ bg: '#301b16', frame: '#523128', body: '#e8957e', shade: '#b8624b', stripe: '#1e110d', wing: '#faf1ef', wingEdge: '#dfc0b7', accent: '#faf1ef', eye: '#100f0d', hat: '#8fb5ec', hatType: 'cap' }),
  Object.freeze({ bg: '#2d2314', frame: '#4a3a22', body: '#e5be73', shade: '#a68236', stripe: '#1c150c', wing: '#f8f3e7', wingEdge: '#d9caa4', accent: '#f8f3e7', eye: '#100f0d', hat: '#6fc7ae', hatType: 'antenna' }),
  Object.freeze({ bg: '#231f33', frame: '#3f3858', body: '#b6addf', shade: '#7b71a8', stripe: '#171422', wing: '#efedf7', wingEdge: '#ccc6e2', accent: '#efedf7', eye: '#100f0d', hat: '#e5be73', hatType: 'halo' }),
  Object.freeze({ bg: '#1f2431', frame: '#334268', body: '#9db0d4', shade: '#61749c', stripe: '#141720', wing: '#e1e5f0', wingEdge: '#b7c2da', accent: '#e1e5f0', eye: '#100f0d', hat: '#e8957e', hatType: 'visor' }),
  Object.freeze({ bg: '#1f232b', frame: '#3a414f', body: '#b9c0ce', shade: '#7e8696', stripe: '#14161b', wing: '#f2f3f6', wingEdge: '#ccd1dc', accent: '#f2f3f6', eye: '#100f0d', hat: '#6fc7ae', hatType: 'glasses' }),
]);

function hashPixelSeed(seed) {
  const s = String(seed || 'bee');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function createPixelBeeSvg(seed = 'coordinator', size = 32, doc = globalThis.document) {
  const key = String(seed || 'coordinator').trim().toLowerCase();
  const h = hashPixelSeed(key);
  const isCoord = key === 'coordinator';
  const pal = isCoord ? PIXEL_BEE_PALETTES[0] : PIXEL_BEE_PALETTES[1 + (h % (PIXEL_BEE_PALETTES.length - 1))];
  const px = (x, y, w, ht, fill) => makeSvgEl('rect', { x: String(x), y: String(y), width: String(w), height: String(ht), fill }, null, doc);

  const svg = makeSvgEl(
    'svg',
    {
      class: 'pixel-bee-svg swarm-avatar-svg',
      width: String(size),
      height: String(size),
      viewBox: '0 0 16 16',
      'shape-rendering': 'crispEdges',
      'aria-hidden': 'true',
      'data-bee-seed': key,
    },
    null,
    doc
  );

  // Background tile + subtle corner bevel
  svg.appendChild(makeSvgEl('rect', { x: '0', y: '0', width: '16', height: '16', rx: '2', fill: pal.bg }, null, doc));
  svg.appendChild(px(1, 1, 14, 1, pal.frame));
  svg.appendChild(px(1, 14, 14, 1, pal.frame));

  // Fuzzy wings
  svg.appendChild(px(3, 4, 4, 2, pal.wing));
  svg.appendChild(px(2, 5, 3, 2, pal.wingEdge));
  svg.appendChild(px(9, 4, 4, 2, pal.wing));
  svg.appendChild(px(11, 5, 3, 2, pal.wingEdge));

  // Rounded pixel bee body
  svg.appendChild(px(4, 6, 8, 6, pal.body));
  svg.appendChild(px(3, 7, 10, 4, pal.body));
  svg.appendChild(px(5, 5, 6, 1, pal.accent));
  svg.appendChild(px(4, 11, 8, 1, pal.shade));

  // Stripes (deterministic offset)
  const stripeOffset = (h % 2) === 0 ? 0 : 1;
  svg.appendChild(px(3, 8, 10, 1, pal.stripe));
  svg.appendChild(px(4 + stripeOffset, 10, 8 - stripeOffset, 1, pal.stripe));
  // Tiny stinger
  svg.appendChild(px(13, 9, 1, 1, pal.stripe));

  // Expressive eyes
  svg.appendChild(px(4, 7, 1, 1, pal.eye));
  svg.appendChild(px(7, 7, 1, 1, pal.eye));
  svg.appendChild(px(4, 6, 1, 1, '#fffefa'));
  svg.appendChild(px(7, 6, 1, 1, '#fffefa'));

  // Distinct deterministic accessory palette per role/seed
  const acc = isCoord ? 'crown' : pal.hatType;
  if (acc === 'crown') {
    svg.appendChild(px(5, 2, 1, 2, pal.accent));
    svg.appendChild(px(7, 1, 2, 3, pal.body));
    svg.appendChild(px(10, 2, 1, 2, pal.accent));
    svg.appendChild(px(5, 3, 6, 1, pal.hat));
  } else if (acc === 'visor') {
    svg.appendChild(px(3, 6, 6, 1, pal.hat));
    svg.appendChild(px(4, 7, 4, 1, pal.hat));
  } else if (acc === 'glasses') {
    svg.appendChild(px(3, 6, 3, 2, pal.hat));
    svg.appendChild(px(6, 7, 1, 1, pal.hat));
    svg.appendChild(px(7, 6, 2, 2, pal.hat));
    svg.appendChild(px(4, 7, 1, 1, pal.eye));
    svg.appendChild(px(7, 7, 1, 1, pal.eye));
  } else if (acc === 'cap') {
    svg.appendChild(px(4, 3, 7, 2, pal.hat));
    svg.appendChild(px(3, 4, 4, 1, pal.accent));
  } else if (acc === 'halo') {
    svg.appendChild(px(5, 2, 6, 1, pal.hat));
    svg.appendChild(px(4, 3, 1, 1, pal.hat));
    svg.appendChild(px(11, 3, 1, 1, pal.hat));
  } else {
    svg.appendChild(px(5, 2, 1, 2, pal.hat));
    svg.appendChild(px(4, 2, 1, 1, pal.accent));
    svg.appendChild(px(9, 2, 1, 2, pal.hat));
    svg.appendChild(px(10, 2, 1, 1, pal.accent));
  }

  return svg;
}
