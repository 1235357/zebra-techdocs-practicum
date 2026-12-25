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

const EXPECTED_FONTS = Object.freeze({
  'newsreader-normal.woff2': 132000,
  'Newsreader-OFL.txt': 4520,
  'AtkinsonHyperlegibleNext-Variable.woff2': 48188,
  'AtkinsonHyperlegibleNext-OFL.txt': 4431,
  'AtkinsonHyperlegibleMono-Variable.woff2': 25752,
  'AtkinsonHyperlegibleMono-OFL.txt': 4436,
});

const TOKEN_CSS_PAIRS = Object.freeze([
  ['sheet', '--ground'],
  ['sheet', '--sheet'],
  ['elevated', '--paper'],
  ['elevated', '--elevated'],
  ['surface', '--paper-2'],
  ['surface', '--surface'],
  ['surface2', '--paper-3'],
  ['surface2', '--surface-2'],
  ['ink', '--ink'],
  ['body', '--text-body'],
  ['muted', '--text-muted'],
  ['line', '--line'],
  ['lineSubtle', '--line-subtle'],
  ['lineUi', '--line-ui'],
  ['accent', '--brand'],
  ['accentHover', '--brand-hover'],
  ['accentSoft', '--brand-soft'],
  ['ok', '--status-ok'],
  ['okSoft', '--status-ok-soft'],
  ['danger', '--status-danger'],
  ['dangerSoft', '--status-danger-soft'],
  ['warn', '--status-warn'],
  ['warnSoft', '--status-warn-soft'],
  ['neutral', '--status-neutral'],
  ['neutralSoft', '--status-neutral-soft'],
  ['prussian', '--orbit-secondary'],
  ['prussianSoft', '--orbit-secondary-soft'],
  ['blueprint', '--orbit-guide'],
  ['blueprintSoft', '--orbit-guide-soft'],
  ['plum', '--accent-plum'],
  ['plumSoft', '--accent-plum-soft'],
]);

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

function resolveVars(map) {
  const resolved = {};
  const walk = (val, depth = 0) => {
    if (depth > 8) return val;
    const m = /^var\((--[a-z0-9-]+)\)$/i.exec(String(val || '').trim());
    if (!m || !map[m[1]]) return String(val || '').trim();
    return walk(map[m[1]], depth + 1);
  };
  for (const [k, v] of Object.entries(map)) {
    resolved[k] = walk(v);
  }
  return resolved;
}

function resolveConsolePalette(css, theme, scheme) {
  const base = extractVars(css, /:root\s*\{([\s\S]*?)\n  \}/);
  const dark =
    scheme === 'dark'
      ? extractVars(css, /:root\[data-scheme="dark"\]\s*\{([\s\S]*?)\n  \}/)
      : {};
  const themeLight =
    theme !== 'klein'
      ? extractVars(css, new RegExp(`:root\\[data-theme="${theme}"\\][^{]*\\{([\\s\\S]*?)\\n  \\}`))
      : {};
  const themeDark =
    theme !== 'klein' && scheme === 'dark'
      ? extractVars(css, new RegExp(`:root\\[data-theme="${theme}"\\]\\[data-scheme="dark"\\][^{]*\\{([\\s\\S]*?)\\n  \\}`))
      : {};
  return resolveVars({ ...base, ...dark, ...themeLight, ...themeDark });
}

test('v0.65.0 tokens/sunlit-paper.json is canonical Variant A with WCAG AA & 1.4.11 contrast', async () => {
  const raw = await fs.readFile(path.join(extDir, 'tokens/sunlit-paper.json'), 'utf8');
  assert.ok(!raw.includes('\r'), 'tokens/sunlit-paper.json must use LF line endings');
  const doc = JSON.parse(raw);

  const light = doc.theme?.light;
  const dark = doc.theme?.dark;
  assert.ok(light && dark, 'Must define theme.light and theme.dark');

  // Assert exact Variant A (not cool-neutral Variant B #fafaf8 / #121417)
  assert.equal(light.sheet.$value, '#fbfaf8');
  assert.equal(light.elevated.$value, '#fffefa');
  assert.equal(light.surface.$value, '#f5f4f1');
  assert.equal(light.surface2.$value, '#ecebe7');
  assert.equal(light.ink.$value, '#181715');
  assert.equal(light.body.$value, '#2b2926');
  assert.equal(light.muted.$value, '#585653');
  assert.equal(light.lineUi.$value, '#85827c');
  assert.equal(light.accent.$value, '#002fa7');
  assert.equal(light.accentSoft.$value, '#ebf0fc');
  assert.equal(light.ok.$value, '#155e4a');
  assert.equal(light.danger.$value, '#9e3b28');
  assert.equal(light.warn.$value, '#7d5612');
  assert.equal(light.neutral.$value, '#495163');
  assert.equal(light.prussian.$value, '#1d4996');
  assert.equal(light.blueprint.$value, '#334268');
  assert.equal(light.plum.$value, '#4e4480');
  assert.equal(light.plumSoft.$value, '#efedf7');

  assert.equal(dark.sheet.$value, '#100f0d');
  assert.equal(dark.elevated.$value, '#161513');
  assert.equal(dark.surface.$value, '#161513');
  assert.equal(dark.surface2.$value, '#1f1e1b');
  assert.equal(dark.ink.$value, '#f4f3ef');
  assert.equal(dark.body.$value, '#e2e0da');
  assert.equal(dark.muted.$value, '#b9b7b2');
  assert.equal(dark.lineUi.$value, '#7d7a73');
  assert.equal(dark.accent.$value, '#8ab0ff');
  assert.equal(dark.accentSoft.$value, '#212b3d');
  assert.equal(dark.ok.$value, '#6fc7ae');
  assert.equal(dark.danger.$value, '#e8957e');
  assert.equal(dark.warn.$value, '#e5be73');

  // WCAG 2.1 1.4.11 non-text contrast for --line-ui >= 3.0 on sheet, elevated, surface, surface2
  for (const [modeName, pal] of [['light', light], ['dark', dark]]) {
    for (const bgKey of ['sheet', 'elevated', 'surface', 'surface2']) {
      const uiRatio = contrastRatio(pal.lineUi.$value, pal[bgKey].$value);
      assert.ok(
        uiRatio >= 3.0,
        `[${modeName}] lineUi (${pal.lineUi.$value}) vs ${bgKey} (${pal[bgKey].$value}) = ${uiRatio.toFixed(2)}:1 < 3.0:1`
      );
      for (const fgKey of ['ink', 'body', 'muted', 'accent', 'ok', 'danger', 'warn', 'neutral', 'prussian', 'blueprint', 'plum']) {
        const ratio = contrastRatio(pal[fgKey].$value, pal[bgKey].$value);
        assert.ok(
          ratio >= 4.5,
          `[${modeName}] ${fgKey} (${pal[fgKey].$value}) vs ${bgKey} (${pal[bgKey].$value}) = ${ratio.toFixed(2)}:1 < 4.5:1`
        );
      }
    }
  }
});

test('v0.65.0 console.css and popup.css match Variant A tokens, support system scheme, and pass all 4x2 WCAG modes', async () => {
  const rawTokens = await fs.readFile(path.join(extDir, 'tokens/sunlit-paper.json'), 'utf8');
  const tokens = JSON.parse(rawTokens);
  const consoleCss = await fs.readFile(path.join(extDir, 'console.css'), 'utf8');
  const popupCss = await fs.readFile(path.join(extDir, 'popup.css'), 'utf8');

  assert.ok(!consoleCss.includes('\r'), 'console.css must use LF');
  assert.ok(!popupCss.includes('\r'), 'popup.css must use LF');

  for (const scheme of ['light', 'dark']) {
    const resolved = resolveConsolePalette(consoleCss, 'klein', scheme);
    for (const [tokenKey, cssVar] of TOKEN_CSS_PAIRS) {
      assert.equal(
        resolved[cssVar]?.toLowerCase(),
        tokens.theme[scheme][tokenKey].$value.toLowerCase(),
        `console.css [${scheme}] ${cssVar} mismatch with tokens.theme.${scheme}.${tokenKey}`
      );
    }
    assert.equal(resolved['--status-info']?.toLowerCase(), tokens.theme[scheme].accent.$value.toLowerCase());
    assert.equal(resolved['--status-info-bg']?.toLowerCase(), tokens.theme[scheme].accentSoft.$value.toLowerCase());
  }

  for (const theme of ['klein', 'terracotta', 'celadon', 'ochre']) {
    for (const scheme of ['light', 'dark']) {
      const p = resolveConsolePalette(consoleCss, theme, scheme);
      for (const fg of ['--ink', '--text-body', '--text-muted', '--brand']) {
        for (const bg of ['--ground', '--paper', '--paper-2', '--paper-3', '--brand-soft']) {
          const ratio = contrastRatio(p[fg], p[bg]);
          assert.ok(
            ratio >= 4.5,
            `console.css [${theme}/${scheme}] ${fg} (${p[fg]}) on ${bg} (${p[bg]}) = ${ratio.toFixed(2)}:1 < 4.5:1`
          );
        }
      }
      const onBrand = contrastRatio(p['--brand-on'], p['--brand']);
      assert.ok(onBrand >= 4.5, `console.css [${theme}/${scheme}] --brand-on vs --brand = ${onBrand.toFixed(2)}:1`);
      const uiBorder = contrastRatio(p['--line-ui'], p['--paper-2']);
      assert.ok(uiBorder >= 3.0, `console.css [${theme}/${scheme}] --line-ui vs --paper-2 = ${uiBorder.toFixed(2)}:1`);
    }
  }

  for (const [name, css] of [['console.css', consoleCss], ['popup.css', popupCss]]) {
    assert.ok(css.includes('@media (prefers-color-scheme: dark)'), `${name} must honor prefers-color-scheme: dark`);
    assert.ok(css.includes(':root:not([data-scheme="light"])'), `${name} must support data-scheme="system"`);
    assert.ok(css.includes('url("fonts/newsreader-normal.woff2")'), `${name} must self-host Newsreader`);
    assert.ok(css.includes('url("fonts/AtkinsonHyperlegibleNext-Variable.woff2")'), `${name} must self-host Atkinson Hyperlegible Next`);
    assert.ok(css.includes('url("fonts/AtkinsonHyperlegibleMono-Variable.woff2")'), `${name} must self-host Atkinson Hyperlegible Mono`);
    assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(css), `${name} must not load remote Google Fonts`);
    assert.ok(css.includes('data-theme="terracotta"') && css.includes('data-theme="orange"'), `${name} must support terracotta + orange alias`);
    assert.ok(css.includes('data-theme="celadon"') && css.includes('data-theme="lime"'), `${name} must support celadon + lime alias`);
    assert.ok(css.includes('data-theme="ochre"') && css.includes('data-theme="yellow"'), `${name} must support ochre + yellow alias`);
  }
});

test('v0.65.0 zero neon/Tailwind hex leaks in Wave 1A owned files & warn on cross-wave files', async () => {
  const wave1aFiles = [
    'tokens/sunlit-paper.json',
    '_locales/en/messages.json',
    'console.css',
    'popup.css',
    'popup.html',
    'popup.js',
    'studio-art.mjs',
    'manifest.json',
  ];

  for (const rel of wave1aFiles) {
    const content = await fs.readFile(path.join(extDir, rel), 'utf8');
    assert.ok(!content.includes('\r'), `${rel} must use LF line endings`);
    for (const pat of BANNED_HEX_PATTERNS) {
      assert.equal(pat.test(content), false, `Banned hex ${pat} found in ${rel}`);
    }
    if (rel.endsWith('.html')) {
      assert.equal(/\sstyle\s*=/i.test(content), false, `${rel} must have zero inline style=""`);
    }
    if (rel.endsWith('.js') || rel.endsWith('.mjs')) {
      assert.equal(/\.innerHTML\b/.test(content), false, `${rel} must have zero .innerHTML`);
      assert.equal(/setAttribute\(\s*['"]style['"]/i.test(content), false, `${rel} must not set style attributes`);
    }
    if (rel !== 'manifest.json') {
      for (const tok of FORBIDDEN_DEV_TOKENS) {
        assert.equal(content.includes(tok), false, `Forbidden dev token "${tok}" found in ${rel}`);
      }
    }
  }

  // Informational note for Wave 1C pending cleanup (does not block Wave 1A until Wave 1C lands)
  const crossWaveFiles = ['swarm/swarm.css', 'swarm/swarm-ui.mjs', 'console-ui.mjs', 'universe-canvas.mjs'];
  for (const rel of crossWaveFiles) {
    const content = await fs.readFile(path.join(extDir, rel), 'utf8');
    for (const pat of BANNED_HEX_PATTERNS) {
      if (pat.test(content)) {
        process.stderr.write(`[warn][pending Wave 1C] ${rel} still contains ${pat}\n`);
      }
    }
  }
});

test('v0.65.0 self-hosted OFL fonts match exact verified byte sizes', async () => {
  const fontsDir = path.join(extDir, 'fonts');
  const entries = (await fs.readdir(fontsDir)).sort();
  assert.deepEqual(entries, Object.keys(EXPECTED_FONTS).sort(), 'fonts/ must contain exact 6 verified files');

  for (const [name, expectedBytes] of Object.entries(EXPECTED_FONTS)) {
    const stat = await fs.stat(path.join(fontsDir, name));
    assert.equal(stat.size, expectedBytes, `Font/license file ${name} size ${stat.size} !== ${expectedBytes}`);
  }
});

test('v0.65.0 _locales/en/messages.json and manifest.json satisfy MV3 i18n & font-src self CSP', async () => {
  const [localesRaw, manifestRaw] = await Promise.all([
    fs.readFile(path.join(extDir, '_locales/en/messages.json'), 'utf8'),
    fs.readFile(path.join(extDir, 'manifest.json'), 'utf8'),
  ]);
  const locales = JSON.parse(localesRaw);
  const manifest = JSON.parse(manifestRaw);

  for (const key of ['extensionName', 'extensionDescription', 'actionTitle', 'openStudioTabDescription']) {
    assert.equal(typeof locales[key]?.message, 'string', `Missing locales key ${key}.message`);
    assert.ok(locales[key].message.trim().length > 0, `Empty locales key ${key}.message`);
    for (const tok of FORBIDDEN_DEV_TOKENS) {
      assert.equal(locales[key].message.includes(tok), false, `Forbidden dev token "${tok}" in ${key}`);
    }
  }

  assert.equal(manifest.default_locale, 'en');
  assert.equal(manifest.name, '__MSG_extensionName__');
  assert.equal(manifest.description, '__MSG_extensionDescription__');
  assert.equal(manifest.action?.default_title, '__MSG_actionTitle__');
  assert.equal(manifest.commands?._execute_action?.description, '__MSG_actionTitle__');
  assert.equal(manifest.commands?.['open-studio-tab']?.description, '__MSG_openStudioTabDescription__');
  assert.equal(typeof manifest.author, 'string');
  assert.ok(manifest.author.trim().length > 0);
  assert.match(manifest.homepage_url, /^https:\/\//);

  const csp = manifest.content_security_policy?.extension_pages || '';
  assert.ok(csp.includes("script-src 'self'"));
  assert.ok(csp.includes("style-src 'self'"));
  assert.ok(csp.includes("font-src 'self'"));
});
