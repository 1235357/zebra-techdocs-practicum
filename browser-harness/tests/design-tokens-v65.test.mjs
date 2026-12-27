import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');

const BANNED_HEX_PATTERNS = [
  /#ff6b35\b/i,
  /#c5e803\b/i,
  /#ffd500\b/i,
  /#2563eb\b/i,
  /#60a5fa\b/i,
  /#eff6ff\b/i,
  /#172554\b/i,
];

const FORBIDDEN_DEV_TOKENS = [
  '192.168.',
  'c3dgx0',
  '127.0.0.1',
  'localhost',
  'northwestern.edu',
  'classic-harness.html',
];

function parseHexColor(hex) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  assert.match(clean, /^[0-9a-fA-F]{6}$/, `Expected 6-digit hex, got "${hex}"`);
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = parseHexColor(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function extractVars(cssText, regex) {
  const m = cssText.match(regex);
  assert.ok(m, `Missing CSS block matching ${regex}`);
  const out = {};
  for (const hit of m[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    out[hit[1]] = hit[2].trim();
  }
  return out;
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

test('v1.0.0 tokens/sunlit-paper.json ships Wave-12 light + forest + optional dark with WCAG AA & 1.4.11 contrast', async () => {
  const raw = await fs.readFile(path.join(extDir, 'tokens/sunlit-paper.json'), 'utf8');
  assert.ok(!raw.includes('\r'), 'tokens/sunlit-paper.json must use LF line endings');
  const doc = JSON.parse(raw);

  const { light, forest, dark } = doc.theme || {};
  assert.ok(light && forest && dark, 'Must define theme.light, theme.forest, and theme.dark');

  // Canonical Sunlit Paper 2.0 Voice B Light
  assert.equal(light.sheet.$value, '#fafaf8');
  assert.equal(light.elevated.$value, '#fdfdfb');
  assert.equal(light.surface.$value, '#f3f3ef');
  assert.equal(light.ink.$value, '#121417');
  assert.equal(light.lineStrong.$value, '#9e9e96');
  assert.equal(light.lineUi.$value, '#7d7e78');
  assert.equal(light.accent.$value, '#002fa7');

  // Canonical Wave-12 Forest Ink
  assert.equal(forest.sheet.$value, '#f8f9f5');
  assert.equal(forest.elevated.$value, '#fcfdf9');
  assert.equal(forest.surface.$value, '#eff2ea');
  assert.equal(forest.ink.$value, '#1d3b2a');
  assert.equal(forest.lineStrong.$value, '#9ca89d');
  assert.equal(forest.lineUi.$value, '#6e7f72');
  assert.equal(forest.accent.$value, '#1d3b2a');

  // Optional Midnight Ink 2.0 Voice B preserved
  assert.equal(dark.sheet.$value, '#121417');
  assert.equal(dark.elevated.$value, '#181b20');
  assert.equal(dark.ink.$value, '#eceae4');
  assert.equal(dark.lineStrong.$value, '#616977');
  assert.equal(dark.lineUi.$value, '#828a99');

  for (const [modeName, pal, fgKeys] of [
    ['light', light, ['ink', 'body', 'muted', 'accent', 'ok', 'danger', 'warn', 'neutral', 'prussian', 'blueprint', 'plum']],
    ['forest', forest, ['ink', 'body', 'muted', 'accent', 'ok', 'danger', 'warn', 'neutral']],
    ['dark', dark, ['ink', 'body', 'muted', 'accent', 'ok', 'danger', 'warn', 'neutral', 'prussian', 'blueprint', 'plum']],
  ]) {
    assert.notEqual(
      pal.lineStrong.$value.toLowerCase(),
      pal.lineUi.$value.toLowerCase(),
      `[${modeName}] lineStrong must remain distinct from lineUi`
    );
    for (const bgKey of ['sheet', 'elevated', 'surface', 'surface2']) {
      const uiRatio = contrastRatio(pal.lineUi.$value, pal[bgKey].$value);
      assert.ok(
        uiRatio >= 3.0,
        `[${modeName}] lineUi (${pal.lineUi.$value}) vs ${bgKey} (${pal[bgKey].$value}) = ${uiRatio.toFixed(2)}:1 < 3.0:1`
      );
      for (const fgKey of fgKeys) {
        const ratio = contrastRatio(pal[fgKey].$value, pal[bgKey].$value);
        assert.ok(
          ratio >= 4.5,
          `[${modeName}] ${fgKey} (${pal[fgKey].$value}) vs ${bgKey} (${pal[bgKey].$value}) = ${ratio.toFixed(2)}:1 < 4.5:1`
        );
      }
    }
    for (const [fg, bg] of [
      ['ok', 'okSoft'],
      ['danger', 'dangerSoft'],
      ['warn', 'warnSoft'],
      ['neutral', 'neutralSoft'],
      ['accent', 'accentSoft'],
    ]) {
      const ratio = contrastRatio(pal[fg].$value, pal[bg].$value);
      assert.ok(
        ratio >= 4.5,
        `[${modeName}] ${fg} (${pal[fg].$value}) on ${bg} (${pal[bg].$value}) = ${ratio.toFixed(2)}:1 < 4.5:1`
      );
    }
  }
});

test('v1.0.0 console.css meets unbox budgets, --line-strong / --line-ui discipline, Wave-12 classes, and print rules', async () => {
  const [tokensRaw, consoleCss] = await Promise.all([
    fs.readFile(path.join(extDir, 'tokens/sunlit-paper.json'), 'utf8'),
    fs.readFile(path.join(extDir, 'console.css'), 'utf8'),
  ]);
  const tokens = JSON.parse(tokensRaw);
  const cleanCss = stripComments(consoleCss);

  // Token parity for light, forest, dark
  const lightVars = extractVars(consoleCss, /:root\s*\{([\s\S]*?)\n  \}/);
  const forestVars = extractVars(consoleCss, /:root\[data-scheme="forest"\]\s*\{([\s\S]*?)\n  \}/);
  const darkVars = extractVars(consoleCss, /:root\[data-scheme="dark"\]\s*\{([\s\S]*?)\n  \}/);

  assert.equal(lightVars['--line-strong'], tokens.theme.light.lineStrong.$value);
  assert.equal(lightVars['--line-ui'], tokens.theme.light.lineUi.$value);
  assert.equal(forestVars['--ground'], tokens.theme.forest.sheet.$value);
  assert.equal(forestVars['--paper'], tokens.theme.forest.elevated.$value);
  assert.equal(forestVars['--paper-2'], tokens.theme.forest.surface.$value);
  assert.equal(forestVars['--ink'], tokens.theme.forest.ink.$value);
  assert.equal(forestVars['--line-strong'], tokens.theme.forest.lineStrong.$value);
  assert.equal(forestVars['--line-ui'], tokens.theme.forest.lineUi.$value);
  assert.equal(darkVars['--line-strong'], tokens.theme.dark.lineStrong.$value);
  assert.ok(consoleCss.includes(':root[data-scheme="midnight"]'), 'console.css must support optional midnight scheme');
  assert.ok(consoleCss.includes(':root:not([data-scheme="light"]):not([data-scheme="forest"])'), 'prefers-color-scheme must not clobber explicit forest mode');

  // Strict unbox budgets (G1)
  const any1pxSolid = cleanCss.match(/border(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?\s*:\s*1px\s+solid\b/gi) || [];
  const fourSide1px = cleanCss.match(/\bborder\s*:\s*1px\s+solid\b/gi) || [];
  const scrollContainers = cleanCss.match(/overflow(?:-[xy])?\s*:\s*(?:auto|scroll)\b/gi) || [];
  const sub8Fonts = cleanCss.match(/font-size\s*:\s*0?\.[0-7]\d*rem\b/gi) || [];

  assert.ok(any1pxSolid.length <= 20, `console.css has ${any1pxSolid.length} 1px solid declarations (budget <= 20)`);
  assert.ok(fourSide1px.length <= 12, `console.css has ${fourSide1px.length} 4-sided 1px solid declarations (budget <= 12)`);
  assert.ok(scrollContainers.length <= 2, `console.css has ${scrollContainers.length} scroll containers (budget <= 2)`);
  assert.ok(sub8Fonts.length <= 3, `console.css has ${sub8Fonts.length} sub-0.8rem font-size rules (budget <= 3)`);

  // --line-ui strictly reserved for interactive controls (never on layout shells)
  const lineUiRules = [...cleanCss.matchAll(/([^{}]+)\{[^{}]*var\(--line-ui\)[^{}]*\}/gi)];
  assert.ok(lineUiRules.length >= 2, 'Expected --line-ui on button/input rules');
  for (const [, rawSelector] of lineUiRules) {
    const sel = rawSelector.trim();
    assert.equal(
      /\.(panel|case-card|exec-brief-card|exec-case-row|kapa-gap-card|timeline-strip|sky-inspector|active-tab-banner|chart-card|draft-box|diff-col)\b/.test(sel),
      false,
      `--line-ui leaked onto non-control layout selector: "${sel}"`
    );
  }

  // Required Wave-1A frozen contract classes & print rules
  for (const needle of [
    'em.brush-accent',
    'svg.brush-underline',
    '.display-popover',
    '.filters-popover',
    '.timeline-strip',
    '.kapa-gap-card',
    '.fern-vocab-table',
    '.tier-pill',
    '.live-status-pill',
    '.exec-takeaways-list',
    '@page',
    '@media print',
  ]) {
    assert.ok(cleanCss.includes(needle), `Missing required contract selector/rule: ${needle}`);
  }

  // Print safety: clears container-type & min-block-size so Chromium does not emit blank Page 1
  const printBlockMatch = cleanCss.match(/@media print\s*\{([\s\S]*?)\n  \}\s*\n\}/);
  assert.ok(printBlockMatch, 'Missing @media print block in @layer components');
  assert.ok(printBlockMatch[1].includes('container-type: normal'), '@media print must clear container-type to avoid blank p.1');
  assert.ok(printBlockMatch[1].includes('min-block-size: 0'), '@media print must reset .app-shell min-block-size');
  assert.ok(printBlockMatch[1].includes('view-transition-name: none'), '@media print must disable view transitions');
});

test('v1.0.0 console.css collapses .exec-takeaways-list to single column below 900px inside @layer components', async () => {
  const consoleCss = await fs.readFile(path.join(extDir, 'console.css'), 'utf8');
  const compStart = consoleCss.indexOf('@layer components {');
  const utilStart = consoleCss.indexOf('@layer utilities {');
  assert.ok(compStart >= 0 && utilStart > compStart);

  const compCss = consoleCss.slice(compStart, utilStart);
  const repeat3Idx = compCss.indexOf('grid-template-columns: repeat(3, minmax(0, 1fr))');
  assert.ok(repeat3Idx >= 0, 'Expected .exec-takeaways-list desktop 3-column grid inside @layer components');

  const afterRepeat3 = compCss.slice(repeat3Idx);
  assert.match(
    afterRepeat3,
    /@media\s*\(max-width:\s*900px\)\s*\{[\s\S]*?\.exec-takeaways-list[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/,
    '3-column .exec-takeaways-list must be overridden by a late @media (max-width: 900px) rule in @layer components'
  );
  assert.match(
    afterRepeat3,
    /@container\s+studio-root\s*\(max-inline-size:\s*900px\)\s*\{[\s\S]*?\.exec-takeaways-list[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/,
    '3-column .exec-takeaways-list must also collapse inside @container studio-root (max-inline-size: 900px)'
  );
});

test('v1.0.0 popup.css fixes 380px horizontal overflow and matches Wave-12 Forest Ink tokens', async () => {
  const [tokensRaw, popupCss, popupHtml] = await Promise.all([
    fs.readFile(path.join(extDir, 'tokens/sunlit-paper.json'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.css'), 'utf8'),
    fs.readFile(path.join(extDir, 'popup.html'), 'utf8'),
  ]);
  const tokens = JSON.parse(tokensRaw);
  const cleanPopupCss = stripComments(popupCss);

  assert.equal(/inline-size:\s*420px\s*;/.test(cleanPopupCss), false, 'popup.css must not lock fixed inline-size: 420px');
  assert.match(cleanPopupCss, /inline-size:\s*min\(420px,\s*100vw\)/, 'popup.css body must clamp inline-size to min(420px, 100vw)');
  assert.match(cleanPopupCss, /max-inline-size:\s*100%/, 'popup.css body must bound max-inline-size: 100%');
  assert.match(cleanPopupCss, /overflow-x:\s*clip/, 'popup.css must clip horizontal overflow');
  assert.match(cleanPopupCss, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/, 'popup.css must enforce [hidden]');
  assert.ok(cleanPopupCss.includes(`--line-strong: ${tokens.theme.light.lineStrong.$value};`));
  assert.ok(cleanPopupCss.includes(':root[data-scheme="forest"]'));
  assert.ok(cleanPopupCss.includes(tokens.theme.forest.sheet.$value));
  assert.ok(cleanPopupCss.includes(tokens.theme.forest.ink.$value));
  assert.equal(/\sstyle\s*=/i.test(popupHtml), false, 'popup.html must have zero inline style=""');
  assert.ok(popupHtml.includes('name="viewport"'), 'popup.html must include responsive viewport meta');
});

test('v1.0.0 Wave 1A files stay pure LF with zero banned hexes, remote fonts, transition:all, or dev tokens', async () => {
  const files = [
    'tokens/sunlit-paper.json',
    'console.css',
    'popup.html',
    'popup.css',
  ];
  for (const rel of files) {
    const content = await fs.readFile(path.join(extDir, rel), 'utf8');
    assert.ok(!content.includes('\r'), `${rel} must use LF line endings`);
    for (const pat of BANNED_HEX_PATTERNS) {
      assert.equal(pat.test(content), false, `Banned hex ${pat} found in ${rel}`);
    }
    for (const tok of FORBIDDEN_DEV_TOKENS) {
      assert.equal(content.includes(tok), false, `Forbidden dev token "${tok}" found in ${rel}`);
    }
    if (rel.endsWith('.css')) {
      assert.equal(/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(content), false, `${rel} must not load remote fonts`);
      assert.equal(/transition\s*:[^;]*\ball\b/i.test(content), false, `${rel} must not use transition: all`);
      assert.equal(/content-visibility\s*:\s*auto/i.test(content), false, `${rel} must not use content-visibility: auto`);
    }
  }
});
