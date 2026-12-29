import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const harnessRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
const BANNED_DEV_TOKENS = [
  '192.168.',
  'c3dgx0',
  '127.0.0.1',
  'localhost',
  'northwestern.edu',
  'classic-harness.html',
];
const EXPECTED_OPT_HOSTS = [
  'https://techdocs.zebra.com/*',
  'https://developer.zebra.com/*',
  'https://zebra-step5-relay.vercel.app/*',
  'https://co.air-outer.com/*',
  'https://generativelanguage.googleapis.com/*',
  'https://api.openai.com/*',
];

function assertPngIhdrDimensions(filePath, expectedSize) {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length >= 24, `PNG too small: ${filePath}`);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Bad PNG signature: ${filePath}`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', `Missing IHDR chunk: ${filePath}`);
  assert.equal(buf.readUInt32BE(16), expectedSize, `Unexpected PNG width in ${filePath}`);
  assert.equal(buf.readUInt32BE(20), expectedSize, `Unexpected PNG height in ${filePath}`);
}

const BANNED_NEON_HEXES = [
  /#ff6b35\b/i,
  /#c5e803\b/i,
  /#ffd500\b/i,
  /#2563eb\b/i,
  /#60a5fa\b/i,
  /#eff6ff\b/i,
  /#172554\b/i,
];

function assertCommonStoreBundle(unpackedDir, manifest) {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '1.2.2');
  assert.equal(manifest.default_locale, 'en');
  assert.equal(manifest.name, '__MSG_extensionName__');
  assert.equal(manifest.description, '__MSG_extensionDescription__');
  assert.equal(manifest.action?.default_popup, 'popup.html');
  assert.equal(manifest.action?.default_title, '__MSG_actionTitle__');
  assert.equal(manifest.key, undefined);
  assert.equal(manifest.host_permissions, undefined);
  assert.deepEqual(manifest.optional_host_permissions, EXPECTED_OPT_HOSTS);
  assert.deepEqual(manifest.options_ui, { page: 'harness.html', open_in_tab: true });
  assert.equal(manifest.commands?._execute_action?.suggested_key?.default, 'Alt+Shift+Y');
  assert.equal(manifest.commands?._execute_action?.description, '__MSG_actionTitle__');
  assert.equal(manifest.commands?.['open-studio-tab']?.suggested_key?.default, 'Alt+Shift+H');
  assert.equal(manifest.commands?.['open-studio-tab']?.description, '__MSG_openStudioTabDescription__');

  const csp = manifest.content_security_policy?.extension_pages || '';
  assert.ok(csp.includes("script-src 'self'"), 'Strict script-src self required');
  assert.ok(csp.includes("font-src 'self'"), 'Strict font-src self required for offline typography');
  assert.ok(!csp.includes('http://'), 'No plaintext http:// allowed in store CSP');
  assert.ok(!csp.includes('northwestern.edu'), 'No campus wildcard allowed in store CSP');
  assert.ok(!csp.includes('192.168.'), 'No private IP allowed in store CSP');
  assert.ok(!csp.includes('localhost') && !csp.includes('127.0.0.1'), 'No loopback allowed in store CSP');

  assert.equal(fs.existsSync(path.join(unpackedDir, 'classic-harness.html')), false);
  assert.equal(fs.existsSync(path.join(unpackedDir, 'showcase-run.mjs')), true, 'Expected showcase-run.mjs in store archive');
  assert.equal(fs.existsSync(path.join(unpackedDir, 'doc-linter.mjs')), true, 'Expected doc-linter.mjs in store archive');
  assert.equal(fs.existsSync(path.join(unpackedDir, 'universe-model.mjs')), true, 'Expected universe-model.mjs in store archive');
  assert.equal(fs.existsSync(path.join(unpackedDir, 'universe-canvas.mjs')), true, 'Expected universe-canvas.mjs in store archive');
  for (const rel of [
    '_locales/en/messages.json',
    'tokens/sunlit-paper.json',
    'fonts/newsreader-normal.woff2',
    'fonts/Newsreader-OFL.txt',
    'fonts/AtkinsonHyperlegibleNext-Variable.woff2',
    'fonts/AtkinsonHyperlegibleNext-OFL.txt',
    'fonts/AtkinsonHyperlegibleMono-Variable.woff2',
    'fonts/AtkinsonHyperlegibleMono-OFL.txt',
    'popup.html',
    'popup.css',
    'popup.js',
    'archive-detect.mjs',
    'word-diff.mjs',
    'swarm/swarm-board.mjs',
    'swarm/swarm-wake.mjs',
    'swarm/swarm-tools.mjs',
    'swarm/swarm-runtime.mjs',
    'swarm/swarm-ui.mjs',
    'swarm/swarm-recorded-run.mjs',
    'swarm/swarm.css',
  ]) {
    assert.equal(fs.existsSync(path.join(unpackedDir, rel)), true, `Expected ${rel} in store archive`);
  }
  const allEntries = [];
  const countFiles = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) countFiles(full);
      else allEntries.push(full);
    }
  };
  countFiles(unpackedDir);
  assert.equal(allEntries.length, 61, `Expected exact 61 entries in store archive, got ${allEntries.length}`);
  for (const sz of ['16', '32', '48', '128']) {
    const iconPath = path.join(unpackedDir, manifest.icons[sz]);
    assert.ok(fs.existsSync(iconPath), `Missing icon-${sz}`);
    assertPngIhdrDimensions(iconPath, Number(sz));
  }

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
        execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
      }
      if (/\.(json|js|mjs|html|css)$/i.test(entry.name)) {
        const text = fs.readFileSync(full, 'utf8');
        for (const tok of BANNED_DEV_TOKENS) {
          assert.equal(text.includes(tok), false, `Forbidden token "${tok}" leaked in ${entry.name}`);
        }
        for (const hx of BANNED_NEON_HEXES) {
          assert.equal(hx.test(text), false, `Banned neon/Tailwind hex ${hx} leaked in ${entry.name}`);
        }
      }
    }
  };
  walk(unpackedDir);

  const html = fs.readFileSync(path.join(unpackedDir, 'harness.html'), 'utf8');
  assert.ok(html.includes('value="no_ai_key"'));
  assert.ok(html.includes('https://generativelanguage.googleapis.com/v1beta/openai'));
  assert.ok(html.includes('gemini-2.5-flash'));
}

test('Chrome Web Store Pure build (--cws-pure) is byte-deterministic and satisfies strict v1.0.0 MV3 compliance', () => {
  const scratchA = fs.mkdtempSync(path.join(os.tmpdir(), 'zebra-cws-pure-a-'));
  const scratchB = fs.mkdtempSync(path.join(os.tmpdir(), 'zebra-cws-pure-b-'));
  const unpacked = path.join(scratchA, 'ext');
  fs.mkdirSync(unpacked, { recursive: true });

  try {
    const script = path.join(harnessRoot, 'scripts', 'build_cws_release.py');
    const outA = execFileSync(pythonCmd, [script, '--cws-pure', '--output-dir', scratchA], {
      cwd: harnessRoot,
      encoding: 'utf8',
    }).trim();
    const outB = execFileSync(pythonCmd, [script, '--cws-pure', '--output-dir', scratchB], {
      cwd: harnessRoot,
      encoding: 'utf8',
    }).trim();

    const zipA = outA.split(/\r?\n/).pop().trim();
    const zipB = outB.split(/\r?\n/).pop().trim();
    assert.ok(zipA.endsWith('v1.2.2-cws.zip') && fs.existsSync(zipA), `Expected v1.2.2 CWS Pure ZIP: ${zipA}`);
    assert.ok(fs.existsSync(path.join(scratchA, 'SHA256SUMS')), 'Expected SHA256SUMS alongside CWS ZIP');

    const shaA = crypto.createHash('sha256').update(fs.readFileSync(zipA)).digest('hex');
    const shaB = crypto.createHash('sha256').update(fs.readFileSync(zipB)).digest('hex');
    assert.equal(shaA, shaB, 'CWS Pure ZIP must be byte-for-byte deterministic across builds');

    const sumsLine = fs.readFileSync(path.join(scratchA, 'SHA256SUMS'), 'utf8').trim();
    assert.equal(sumsLine, `${shaA}  ${path.basename(zipA)}`);

    execFileSync(pythonCmd, ['-m', 'zipfile', '-e', zipA, unpacked], { cwd: harnessRoot });
    const manifest = JSON.parse(fs.readFileSync(path.join(unpacked, 'manifest.json'), 'utf8'));

    assertCommonStoreBundle(unpacked, manifest);
    assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'alarms', 'scripting', 'sidePanel', 'storage']);
    assert.equal(manifest.background?.service_worker, 'background.js');
    assert.equal(manifest.side_panel?.default_path, 'harness.html');
    assert.equal(manifest.browser_specific_settings, undefined);
    assert.equal(manifest.sidebar_action, undefined);
  } finally {
    fs.rmSync(scratchA, { recursive: true, force: true });
    fs.rmSync(scratchB, { recursive: true, force: true });
  }
});

test('Firefox 140+ MV3 build (--firefox) is byte-deterministic, satisfies Gecko MV3 rules, and preserves SHA256SUMS', () => {
  const scratchA = fs.mkdtempSync(path.join(os.tmpdir(), 'zebra-firefox-a-'));
  const scratchB = fs.mkdtempSync(path.join(os.tmpdir(), 'zebra-firefox-b-'));
  const unpacked = path.join(scratchA, 'ext');
  fs.mkdirSync(unpacked, { recursive: true });

  try {
    const sentinelSums = '0'.repeat(64) + '  techdocs-research-harness-v1.2.2-cws.zip\n';
    fs.writeFileSync(path.join(scratchA, 'SHA256SUMS'), sentinelSums, 'utf8');

    const script = path.join(harnessRoot, 'scripts', 'build_cws_release.py');
    const outA = execFileSync(pythonCmd, [script, '--firefox', '--output-dir', scratchA], {
      cwd: harnessRoot,
      encoding: 'utf8',
    }).trim();
    const outB = execFileSync(pythonCmd, [script, '--firefox', '--output-dir', scratchB], {
      cwd: harnessRoot,
      encoding: 'utf8',
    }).trim();

    const zipA = outA.split(/\r?\n/).pop().trim();
    const zipB = outB.split(/\r?\n/).pop().trim();
    assert.ok(zipA.endsWith('v1.2.2-firefox.zip') && fs.existsSync(zipA), `Expected v1.2.2 Firefox ZIP: ${zipA}`);

    // --firefox must NOT clobber existing SHA256SUMS or create one in scratchB
    assert.equal(fs.readFileSync(path.join(scratchA, 'SHA256SUMS'), 'utf8'), sentinelSums);
    assert.equal(fs.existsSync(path.join(scratchB, 'SHA256SUMS')), false);

    const shaA = crypto.createHash('sha256').update(fs.readFileSync(zipA)).digest('hex');
    const shaB = crypto.createHash('sha256').update(fs.readFileSync(zipB)).digest('hex');
    assert.equal(shaA, shaB, 'Firefox MV3 ZIP must be byte-for-byte deterministic across builds');

    execFileSync(pythonCmd, ['-m', 'zipfile', '-e', zipA, unpacked], { cwd: harnessRoot });
    const manifest = JSON.parse(fs.readFileSync(path.join(unpacked, 'manifest.json'), 'utf8'));

    assertCommonStoreBundle(unpacked, manifest);
    assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'alarms', 'scripting', 'storage']);
    assert.deepEqual(manifest.background, { scripts: ['background.js'], type: 'module' });
    assert.equal(manifest.side_panel, undefined);
    assert.equal(manifest.minimum_chrome_version, undefined);
    assert.equal(manifest.sidebar_action?.default_panel, 'harness.html');
    assert.equal(manifest.commands?._execute_action?.description, '__MSG_actionTitle__');
    assert.deepEqual(manifest.browser_specific_settings?.gecko, {
      id: 'techdocs-research-harness@zhentongye.dev',
      strict_min_version: '140.0',
      data_collection_permissions: { required: ['none'] },
    });
  } finally {
    fs.rmSync(scratchA, { recursive: true, force: true });
    fs.rmSync(scratchB, { recursive: true, force: true });
  }
});
