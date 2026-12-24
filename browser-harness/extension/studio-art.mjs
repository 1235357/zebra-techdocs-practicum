// Programmatic SVG vector art, halftone split banners, and inline UI icons for Zebra TechDocs Assistant.
// Zero innerHTML, zero inline style="" attributes, zero external assets — 100% MV3 CSP compliant.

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
  svg.appendChild(makeSvgEl('rect', { x: '1', y: '1', width: '22', height: '22', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '4', y: '4', width: '7', height: '7', fill: '#002FA7' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '13', y: '4', width: '7', height: '7', fill: '#FF6B35' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '4', y: '13', width: '7', height: '7', fill: '#C5E803' }, null, doc));
  svg.appendChild(makeSvgEl('rect', { x: '13', y: '13', width: '7', height: '7', fill: '#FFD500' }, null, doc));
  svg.appendChild(makeSvgEl('line', { x1: '12', y1: '2', x2: '12', y2: '22', stroke: 'currentColor', 'stroke-width': '1.2' }, null, doc));
  svg.appendChild(makeSvgEl('line', { x1: '2', y1: '12', x2: '22', y2: '12', stroke: 'currentColor', 'stroke-width': '1.2' }, null, doc));
  return svg;
}

export const STUDIO_ART_PALETTES = Object.freeze({
  ikb: Object.freeze({ bg: '#002FA7', fg: '#FFFFFF', sub: '#87A4FF', ink: '#0A194E' }),
  orange: Object.freeze({ bg: '#FF6B35', fg: '#0A0A0A', sub: '#FFE2D6', ink: '#4A1503' }),
  lime: Object.freeze({ bg: '#C5E803', fg: '#0A0A0A', sub: '#F4FFAF', ink: '#1D2900' }),
  yellow: Object.freeze({ bg: '#FFD500', fg: '#0A0A0A', sub: '#FFF5BA', ink: '#3B2F00' }),
});

export function createHalftoneArtSvg(variant = 'ikb', doc = globalThis.document) {
  const pal = STUDIO_ART_PALETTES[variant] || STUDIO_ART_PALETTES.ikb;
  const svg = makeSvgEl(
    'svg',
    {
      class: `mission-art-svg mission-art-${variant}`,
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
            opacity: '0.68',
          },
          null,
          doc
        )
      );
    }
  }

  if (variant === 'ikb') {
    svg.appendChild(makeSvgEl('circle', { cx: '124', cy: '60', r: '34', fill: 'none', stroke: pal.fg, 'stroke-width': '2' }, null, doc));
    svg.appendChild(makeSvgEl('circle', { cx: '124', cy: '60', r: '18', fill: 'none', stroke: pal.sub, 'stroke-width': '1.5', 'stroke-dasharray': '4 3' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '82', y1: '60', x2: '166', y2: '60', stroke: pal.fg, 'stroke-width': '1.5' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '124', y1: '18', x2: '124', y2: '102', stroke: pal.fg, 'stroke-width': '1.5' }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '119', y: '55', width: '10', height: '10', fill: pal.fg }, null, doc));
  } else if (variant === 'orange') {
    svg.appendChild(makeSvgEl('rect', { x: '84', y: '22', width: '36', height: '76', fill: pal.fg }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '126', y: '22', width: '36', height: '76', fill: 'none', stroke: pal.fg, 'stroke-width': '2' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '92', y1: '40', x2: '112', y2: '40', stroke: pal.bg, 'stroke-width': '3' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '92', y1: '52', x2: '108', y2: '52', stroke: pal.sub, 'stroke-width': '2' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '134', y1: '40', x2: '154', y2: '40', stroke: pal.fg, 'stroke-width': '3' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '134', y1: '52', x2: '150', y2: '52', stroke: pal.fg, 'stroke-width': '2' }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '134', y1: '64', x2: '154', y2: '64', stroke: pal.fg, 'stroke-width': '2' }, null, doc));
  } else if (variant === 'lime') {
    svg.appendChild(makeSvgEl('path', { d: 'M 94 94 L 126 26 L 158 94 Z', fill: 'none', stroke: pal.fg, 'stroke-width': '2.2' }, null, doc));
    svg.appendChild(makeSvgEl('circle', { cx: '126', cy: '26', r: '6', fill: pal.fg }, null, doc));
    svg.appendChild(makeSvgEl('circle', { cx: '94', cy: '94', r: '5', fill: pal.ink }, null, doc));
    svg.appendChild(makeSvgEl('circle', { cx: '158', cy: '94', r: '5', fill: pal.ink }, null, doc));
    svg.appendChild(makeSvgEl('line', { x1: '86', y1: '64', x2: '166', y2: '64', stroke: pal.fg, 'stroke-width': '1.4', 'stroke-dasharray': '3 3' }, null, doc));
  } else {
    svg.appendChild(makeSvgEl('rect', { x: '84', y: '24', width: '78', height: '14', fill: pal.fg }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '84', y: '46', width: '58', height: '10', fill: pal.ink }, null, doc));
    svg.appendChild(makeSvgEl('rect', { x: '84', y: '64', width: '72', height: '10', fill: pal.ink }, null, doc));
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
