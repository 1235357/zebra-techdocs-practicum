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

test('Chrome Web Store Pure build (--cws-pure) is byte-deterministic and satisfies strict zero-wildcard MV3 compliance', () => {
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
    assert.ok(zipA.endsWith('-cws.zip') && fs.existsSync(zipA), `Expected CWS Pure ZIP: ${zipA}`);
    assert.ok(fs.existsSync(path.join(scratchA, 'SHA256SUMS')), 'Expected SHA256SUMS alongside CWS ZIP');

    const shaA = crypto.createHash('sha256').update(fs.readFileSync(zipA)).digest('hex');
    const shaB = crypto.createHash('sha256').update(fs.readFileSync(zipB)).digest('hex');
    assert.equal(shaA, shaB, 'CWS Pure ZIP must be byte-for-byte deterministic across builds');

    const sumsLine = fs.readFileSync(path.join(scratchA, 'SHA256SUMS'), 'utf8').trim();
    assert.equal(sumsLine, `${shaA}  ${path.basename(zipA)}`);

    execFileSync(pythonCmd, ['-m', 'zipfile', '-e', zipA, unpacked], { cwd: harnessRoot });
    const manifest = JSON.parse(fs.readFileSync(path.join(unpacked, 'manifest.json'), 'utf8'));

    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.key, undefined);
    assert.equal(manifest.host_permissions, undefined);
    assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'sidePanel', 'storage']);
    assert.deepEqual(manifest.optional_host_permissions, [
      'https://techdocs.zebra.com/*',
      'https://developer.zebra.com/*',
      'https://generativelanguage.googleapis.com/*',
      'https://api.openai.com/*',
    ]);

    const csp = manifest.content_security_policy?.extension_pages || '';
    assert.ok(csp.includes("script-src 'self'"), 'Strict script-src self required');
    assert.ok(!csp.includes('http://'), 'No plaintext http:// allowed in CWS CSP');
    assert.ok(!csp.includes('northwestern.edu'), 'No campus wildcard allowed in CWS CSP');
    assert.ok(!csp.includes('192.168.'), 'No private IP allowed in CWS CSP');
    assert.ok(!csp.includes('localhost') && !csp.includes('127.0.0.1'), 'No loopback allowed in CWS CSP');

    assert.equal(fs.existsSync(path.join(unpacked, 'classic-harness.html')), false);
    for (const sz of ['16', '32', '48', '128']) {
      assert.ok(fs.existsSync(path.join(unpacked, manifest.icons[sz])), `Missing icon-${sz}`);
    }

    // Syntax-check every packaged JS/MJS file and assert zero dev-host leaks
    const banned = ['192.168.', 'c3dgx0', '127.0.0.1', 'localhost', 'northwestern.edu', 'classic-harness.html'];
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
          for (const tok of banned) {
            assert.equal(text.includes(tok), false, `Forbidden token "${tok}" leaked in ${entry.name}`);
          }
        }
      }
    };
    walk(unpacked);

    // Verify default UI HTML boots directly to Google Gemini / OpenAI HTTPS BYOK
    const html = fs.readFileSync(path.join(unpacked, 'harness.html'), 'utf8');
    assert.ok(html.includes('https://generativelanguage.googleapis.com/v1beta/openai'));
    assert.ok(html.includes('gemini-2.5-flash'));
  } finally {
    fs.rmSync(scratchA, { recursive: true, force: true });
    fs.rmSync(scratchB, { recursive: true, force: true });
  }
});
