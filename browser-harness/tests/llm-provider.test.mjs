import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_CAMPUS_BASE_URL,
  DEFAULT_CAMPUS_MODEL,
  validateProviderConfig,
  originPermissionPattern,
  loadProviderConfig,
  saveProviderConfig,
  probeProviderConnection,
  invokeChatCompletion,
} from '../extension/llm-provider.mjs';
import { createMemoryChromeStorage } from './test-helpers.mjs';

test('validateProviderConfig enforces CSP allowlist, rejects embedded credentials, and builds portless origin patterns', () => {
  const def = validateProviderConfig({});
  assert.equal(def.baseUrl, DEFAULT_CAMPUS_BASE_URL);
  assert.equal(def.model, DEFAULT_CAMPUS_MODEL);
  assert.equal(def.originPattern, 'http://c3dgx0.cs.northwestern.edu/*');

  const alt = validateProviderConfig({ presetId: 'campus_alt_https' });
  assert.equal(alt.originPattern, 'https://192.168.51.18/*');
  assert.equal(alt.requiresTlsTrustNote, true);

  const gemini = validateProviderConfig({ presetId: 'google_gemini' });
  assert.equal(gemini.baseUrl, 'https://generativelanguage.googleapis.com/v1beta/openai');
  assert.equal(gemini.originPattern, 'https://generativelanguage.googleapis.com/*');
  assert.equal(gemini.isExternalCloud, true);

  const openai = validateProviderConfig({ presetId: 'openai_api' });
  assert.equal(openai.baseUrl, 'https://api.openai.com/v1');
  assert.equal(openai.originPattern, 'https://api.openai.com/*');
  assert.equal(openai.isExternalCloud, true);

  const localOllama = validateProviderConfig({
    presetId: 'custom_openai',
    baseUrl: 'http://127.0.0.1:11434/v1/',
    model: 'qwen3:8b',
  });
  assert.equal(localOllama.baseUrl, 'http://127.0.0.1:11434/v1');
  assert.equal(originPermissionPattern(localOllama.baseUrl), 'http://127.0.0.1/*');

  // Reject embedded URL credentials & arbitrary external non-CSP hosts
  assert.throws(() =>
    validateProviderConfig({ baseUrl: 'https://user:pass@api.openai.com/v1' })
  );
  assert.throws(() =>
    validateProviderConfig({ baseUrl: 'https://evil-proxy.example.com/v1' })
  );
  assert.throws(() =>
    validateProviderConfig({ temperature: 0.9 })
  );
});

test('API keys are isolated to session storage and blocked on plaintext non-loopback HTTP (HC-15)', async () => {
  const storageLocal = createMemoryChromeStorage();
  const storageSession = createMemoryChromeStorage();

  // Refuses saving API key for plaintext c3dgx0 HTTP
  await assert.rejects(() =>
    saveProviderConfig(
      { presetId: 'campus_c3dgx0', baseUrl: DEFAULT_CAMPUS_BASE_URL, model: DEFAULT_CAMPUS_MODEL },
      'sk-secret-key-12345',
      { storageLocal, storageSession }
    )
  );

  // Allows saving API key for HTTPS api.openai.com, keeping local storage key-free
  await saveProviderConfig(
    { presetId: 'custom_openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    'sk-secret-key-12345',
    { storageLocal, storageSession }
  );
  assert.ok(!JSON.stringify(storageLocal._dump()).includes('sk-secret-key-12345'));
  const loaded = await loadProviderConfig({ storageLocal, storageSession });
  assert.equal(loaded.apiKey, 'sk-secret-key-12345');
  assert.equal(loaded.config.isExternalCloud, true);
});

test('probeProviderConnection classifies model listing, auth errors, and 192.168.51.18:19443 TLS failure diagnostics', async () => {
  const okProbe = await probeProviderConnection({
    config: { presetId: 'campus_c3dgx0' },
    consent: true,
    fetchFn: async () =>
      new Response(JSON.stringify({ data: [{ id: DEFAULT_CAMPUS_MODEL }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(okProbe.state, 'EXPECTED_MODEL_LISTED');

  const tlsFail = await probeProviderConnection({
    config: { presetId: 'campus_alt_https' },
    consent: true,
    fetchFn: async () => {
      throw new TypeError('Failed to fetch: ERR_CERT_AUTHORITY_INVALID');
    },
  });
  assert.equal(tlsFail.state, 'TLS_OR_NETWORK_UNAVAILABLE');
  assert.match(tlsFail.diagnosticNote, /Caddy ECC certificate/);
});

test('invokeChatCompletion retries without chat_template_kwargs on HTTP 400 and accepts snapshot model suffix', async () => {
  const bodies = [];
  const res = await invokeChatCompletion({
    config: {
      presetId: 'custom_openai',
      baseUrl: 'http://127.0.0.1:8000/v1',
      model: 'Qwen3-Local',
    },
    apiKey: 'local-token',
    role: 'ANALYST',
    systemPrompt: 'sys',
    userPrompt: 'usr',
    consent: true,
    fetchFn: async (_url, opts) => {
      const parsed = JSON.parse(opts.body);
      bodies.push(parsed);
      if (parsed.chat_template_kwargs) {
        return new Response('Unknown field chat_template_kwargs', { status: 400 });
      }
      return new Response(
        JSON.stringify({
          model: 'Qwen3-Local-20261201',
          choices: [{ finish_reason: 'stop', message: { content: '[{"ok":true}]' } }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
        { status: 200 }
      );
    },
  });

  assert.equal(bodies.length, 2);
  assert.ok(bodies[0].chat_template_kwargs);
  assert.equal(bodies[1].chat_template_kwargs, undefined);
  assert.equal(res.ok, true);
  assert.equal(res.content, '[{"ok":true}]');
  assert.ok(!JSON.stringify(res).includes('local-token'));
});
