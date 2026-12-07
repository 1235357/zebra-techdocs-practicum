// Configurable OpenAI-compatible LLM adapter for Chrome MV3.
// Enforces MV3 CSP host allowlist, RAM-only session key isolation, and HTTPS/loopback-only credential transport.

export const DEFAULT_CAMPUS_MODEL = 'nvidia/Qwen3.8-Flash-Next-FP4-Local';
export const DEFAULT_CAMPUS_BASE_URL = 'http://c3dgx0.cs.northwestern.edu:8000/v1';

export const PROVIDER_PRESETS = Object.freeze({
  campus_c3dgx0: Object.freeze({
    id: 'campus_c3dgx0',
    label: 'Northwestern Campus vLLM (c3dgx0:8000 · Live Simulation)',
    baseUrl: DEFAULT_CAMPUS_BASE_URL,
    defaultModel: DEFAULT_CAMPUS_MODEL,
    requiresTlsTrustNote: false,
    isExternalCloud: false,
  }),
  google_gemini: Object.freeze({
    id: 'google_gemini',
    label: 'Google Gemini API (OpenAI-Compatible · Client API Key)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    requiresTlsTrustNote: false,
    isExternalCloud: true,
  }),
  openai_api: Object.freeze({
    id: 'openai_api',
    label: 'OpenAI API (HTTPS · Client API Key)',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    requiresTlsTrustNote: false,
    isExternalCloud: true,
  }),
  campus_alt_https: Object.freeze({
    id: 'campus_alt_https',
    label: 'Campus Alt HTTPS (192.168.51.18:19443 · Needs Local Caddy CA Trust)',
    baseUrl: 'https://192.168.51.18:19443/v1',
    defaultModel: DEFAULT_CAMPUS_MODEL,
    requiresTlsTrustNote: true,
    isExternalCloud: false,
  }),
  custom_openai: Object.freeze({
    id: 'custom_openai',
    label: 'Custom Campus / Local / OpenAI Endpoint',
    baseUrl: 'http://127.0.0.1:8000/v1',
    defaultModel: DEFAULT_CAMPUS_MODEL,
    requiresTlsTrustNote: false,
    isExternalCloud: false,
  }),
});

const STORAGE_CFG_KEY = 'zebra_harness_provider_v1';
const STORAGE_SESSION_KEY = 'zebra_harness_ephemeral_key_v1';

export function isPermittedEndpointUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  let u;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (u.username || u.password || u.search || u.hash) return false;
  if (u.protocol === 'http:') {
    if (u.hostname === 'c3dgx0.cs.northwestern.edu' && u.port === '8000') return true;
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return true;
    return false;
  }
  if (u.protocol === 'https:') {
    if (u.hostname === '192.168.51.18' && u.port === '19443') return true;
    if (u.hostname === 'api.openai.com' && (!u.port || u.port === '443')) return true;
    if (u.hostname === 'generativelanguage.googleapis.com' && (!u.port || u.port === '443')) return true;
    if (u.hostname.endsWith('.northwestern.edu')) return true;
    return false;
  }
  return false;
}

export function originPermissionPattern(baseUrl) {
  if (!isPermittedEndpointUrl(baseUrl)) {
    throw new Error('Endpoint URL is outside manifest CSP connect-src allowlist.');
  }
  const u = new URL(baseUrl.trim());
  return `${u.protocol}//${u.hostname}/*`;
}

export function canSendApiKeyToEndpoint(baseUrl) {
  const u = new URL(baseUrl.trim());
  return u.protocol === 'https:' || u.hostname === '127.0.0.1' || u.hostname === 'localhost';
}

export function validateProviderConfig(input = {}) {
  const presetId = Object.prototype.hasOwnProperty.call(PROVIDER_PRESETS, input?.presetId)
    ? input.presetId
    : 'campus_c3dgx0';
  const preset = PROVIDER_PRESETS[presetId];
  const rawBaseUrl = String(input?.baseUrl ?? preset.baseUrl).trim().replace(/\/+$/, '');
  if (!isPermittedEndpointUrl(rawBaseUrl)) {
    throw new Error(
      'Unsupported endpoint URL. Allowed hosts under MV3 CSP: c3dgx0.cs.northwestern.edu:8000, 192.168.51.18:19443, *.northwestern.edu (HTTPS), 127.0.0.1/localhost (HTTP), generativelanguage.googleapis.com (HTTPS), or api.openai.com (HTTPS), with no embedded URL credentials.'
    );
  }
  const u = new URL(rawBaseUrl);
  const model = String(input?.model ?? preset.defaultModel).trim();
  if (!model || model.length > 160 || /[\u0000-\u001f]/.test(model)) {
    throw new Error('Model identifier must be 1..160 printable characters.');
  }
  const temperature = input?.temperature === undefined ? 0 : Number(input.temperature);
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 0.2) {
    throw new Error('Temperature must be between 0 and 0.2 for deterministic research review.');
  }
  const maxTokens = input?.maxTokens === undefined ? 2400 : Number(input.maxTokens);
  if (!Number.isInteger(maxTokens) || maxTokens < 64 || maxTokens > 8192) {
    throw new Error('maxTokens must be an integer between 64 and 8192.');
  }
  const timeoutMs = input?.timeoutMs === undefined ? 60000 : Number(input.timeoutMs);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 5000 || timeoutMs > 120000) {
    throw new Error('timeoutMs must be an integer between 5000 and 120000.');
  }
  return {
    presetId,
    baseUrl: rawBaseUrl,
    model,
    temperature,
    maxTokens,
    timeoutMs,
    originPattern: `${u.protocol}//${u.hostname}/*`,
    isExternalCloud:
      u.hostname === 'api.openai.com' || u.hostname === 'generativelanguage.googleapis.com',
    requiresTlsTrustNote: u.hostname === '192.168.51.18' && u.port === '19443',
  };
}

export async function loadProviderConfig({
  storageLocal = globalThis.chrome?.storage?.local,
  storageSession = globalThis.chrome?.storage?.session,
} = {}) {
  let saved = null;
  let apiKey = '';
  try {
    if (storageLocal?.get) {
      const res = await storageLocal.get(STORAGE_CFG_KEY);
      saved = res?.[STORAGE_CFG_KEY] || null;
    }
  } catch {
    saved = null;
  }
  try {
    if (storageSession?.get) {
      const res = await storageSession.get(STORAGE_SESSION_KEY);
      apiKey = typeof res?.[STORAGE_SESSION_KEY] === 'string' ? res[STORAGE_SESSION_KEY] : '';
    }
  } catch {
    apiKey = '';
  }
  let config;
  try {
    config = validateProviderConfig(saved || {});
  } catch {
    config = validateProviderConfig({});
  }
  return { config, apiKey };
}

export async function saveProviderConfig(
  rawConfig,
  rawApiKey = '',
  {
    storageLocal = globalThis.chrome?.storage?.local,
    storageSession = globalThis.chrome?.storage?.session,
  } = {}
) {
  const config = validateProviderConfig(rawConfig);
  const trimmedKey = String(rawApiKey || '').trim();
  if (trimmedKey && !canSendApiKeyToEndpoint(config.baseUrl)) {
    throw new Error(
      'Refusing to store or send an API key for plaintext HTTP outside localhost/127.0.0.1. Leave API key blank for campus HTTP endpoint or switch to HTTPS.'
    );
  }
  if (storageLocal?.set) {
    await storageLocal.set({
      [STORAGE_CFG_KEY]: {
        presetId: config.presetId,
        baseUrl: config.baseUrl,
        model: config.model,
        temperature: config.temperature,
        maxTokens: config.maxTokens,
        timeoutMs: config.timeoutMs,
      },
    });
  }
  if (storageSession) {
    if (trimmedKey && storageSession.set) {
      await storageSession.set({ [STORAGE_SESSION_KEY]: trimmedKey });
    } else if (!trimmedKey && storageSession.remove) {
      await storageSession.remove(STORAGE_SESSION_KEY);
    }
  }
  return { config, hasSessionApiKey: Boolean(trimmedKey) };
}

async function readBoundedUtf8(response, maxBytes) {
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          throw new Error('Provider response exceeded local byte bound.');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const merged = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(merged);
  }
  const text = await response.text();
  if (text.length > maxBytes) throw new Error('Provider response exceeded local character bound.');
  return text;
}

function buildAuthHeaders(baseUrl, apiKey, includeJsonContentType = false) {
  const headers = {};
  if (includeJsonContentType) headers['Content-Type'] = 'application/json';
  const trimmed = String(apiKey || '').trim();
  if (trimmed) {
    if (!canSendApiKeyToEndpoint(baseUrl)) {
      throw new Error(
        'Refusing to transmit API key over unencrypted HTTP outside localhost/127.0.0.1.'
      );
    }
    headers.Authorization = `Bearer ${trimmed}`;
  }
  return headers;
}

function matchesExpectedModel(actualModel, configuredModel) {
  if (typeof actualModel !== 'string' || !actualModel) return false;
  return (
    actualModel === configuredModel ||
    actualModel.startsWith(configuredModel + '-') ||
    actualModel.toLowerCase() === configuredModel.toLowerCase()
  );
}

export async function probeProviderConnection({
  config,
  apiKey = '',
  consent = false,
  fetchFn = globalThis.fetch,
  signal,
} = {}) {
  if (consent !== true) {
    throw new Error('Explicit consent is required before probing the model endpoint.');
  }
  const validated = validateProviderConfig(config);
  const headers = buildAuthHeaders(validated.baseUrl, apiKey, false);
  const started = performance.now();
  try {
    const timeout = AbortSignal.timeout(12000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await fetchFn(`${validated.baseUrl}/models`, {
      method: 'GET',
      headers,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: combined,
    });
    const elapsedMs = Math.round(performance.now() - started);
    if (response.status === 401 || response.status === 403) {
      return {
        state: 'HTTP_AUTH_REQUIRED',
        httpStatus: response.status,
        endpoint: validated.baseUrl,
        configuredModel: validated.model,
        availableModels: [],
        elapsedMs,
        inferenceRun: false,
      };
    }
    if (!response.ok) {
      return {
        state: 'HTTP_BLOCKED',
        httpStatus: response.status,
        endpoint: validated.baseUrl,
        configuredModel: validated.model,
        availableModels: [],
        elapsedMs,
        inferenceRun: false,
      };
    }
    const raw = await readBoundedUtf8(response, 256000);
    const parsed = JSON.parse(raw);
    if (
      !Array.isArray(parsed?.data) ||
      parsed.data.length > 500 ||
      !parsed.data.every(item => typeof item?.id === 'string')
    ) {
      return {
        state: 'INVALID_RESPONSE',
        endpoint: validated.baseUrl,
        configuredModel: validated.model,
        availableModels: [],
        elapsedMs,
        inferenceRun: false,
      };
    }
    const availableModels = parsed.data.map(x => x.id);
    const listed = availableModels.some(id => matchesExpectedModel(id, validated.model));
    return {
      state: listed ? 'EXPECTED_MODEL_LISTED' : 'EXPECTED_MODEL_NOT_LISTED',
      endpoint: validated.baseUrl,
      configuredModel: validated.model,
      availableModels: availableModels.slice(0, 50),
      elapsedMs,
      inferenceRun: false,
    };
  } catch (err) {
    const elapsedMs = Math.round(performance.now() - started);
    const baseMsg = String(err?.message || 'Network or TLS connection failed').slice(0, 220);
    const diagnosticNote = validated.requiresTlsTrustNote
      ? '192.168.51.18:19443 serves a local Caddy ECC certificate untrusted by the Windows OS root store (ERR_CERT_AUTHORITY_INVALID in Chrome) and returns 404 on CORS OPTIONS preflight. Use http://c3dgx0.cs.northwestern.edu:8000/v1 on campus network or install Caddy root CA.'
      : null;
    return {
      state: 'TLS_OR_NETWORK_UNAVAILABLE',
      endpoint: validated.baseUrl,
      configuredModel: validated.model,
      availableModels: [],
      elapsedMs,
      errorMessage: baseMsg,
      diagnosticNote,
      inferenceRun: false,
    };
  }
}

export async function invokeChatCompletion({
  config,
  apiKey = '',
  role,
  systemPrompt,
  userPrompt,
  maxTokens,
  consent = false,
  fetchFn = globalThis.fetch,
  signal,
} = {}) {
  if (consent !== true) {
    throw new Error('Explicit consent is required before sending public evidence to the model.');
  }
  if (typeof role !== 'string' || !role.trim()) {
    throw new Error('Model role identifier is required.');
  }
  if (typeof systemPrompt !== 'string' || typeof userPrompt !== 'string') {
    throw new Error('System and user prompts must be strings.');
  }
  const validated = validateProviderConfig(config);
  const headers = buildAuthHeaders(validated.baseUrl, apiKey, true);
  const effectiveMaxTokens = maxTokens ?? validated.maxTokens;
  if (!Number.isInteger(effectiveMaxTokens) || effectiveMaxTokens < 64 || effectiveMaxTokens > 8192) {
    throw new Error('Invalid maxTokens for chat completion.');
  }

  const basePayload = {
    model: validated.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: validated.temperature,
    max_tokens: effectiveMaxTokens,
    stream: false,
  };
  const includeQwenKwargs = /qwen/i.test(validated.model);
  const started = performance.now();
  let sentRequest = false;

  async function doPost(payloadObj) {
    const timeout = AbortSignal.timeout(validated.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    sentRequest = true;
    return fetchFn(`${validated.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: combined,
      body: JSON.stringify(payloadObj),
    });
  }

  try {
    let response = await doPost(
      includeQwenKwargs
        ? { ...basePayload, chat_template_kwargs: { enable_thinking: false } }
        : basePayload
    );
    if (response.status === 400 && includeQwenKwargs && !signal?.aborted) {
      response = await doPost(basePayload);
    }
    const elapsedMs = Math.round(performance.now() - started);
    if (!response.ok) {
      return {
        ok: false,
        role,
        endpoint: validated.baseUrl,
        model: validated.model,
        finishReason: 'HTTP_ERROR',
        httpStatus: response.status,
        content: null,
        elapsedMs,
        sentRequest,
        errorCode: response.status === 401 || response.status === 403 ? 'AUTH_ERROR' : 'HTTP_ERROR',
        errorMessage: `Model endpoint returned HTTP ${response.status}`,
      };
    }
    const raw = await readBoundedUtf8(response, 180000);
    const data = JSON.parse(raw);
    const choice = data?.choices?.[0];
    if (!choice || !matchesExpectedModel(data?.model, validated.model)) {
      return {
        ok: false,
        role,
        endpoint: validated.baseUrl,
        model: String(data?.model || validated.model).slice(0, 160),
        finishReason: 'INVALID_SHAPE',
        content: null,
        elapsedMs,
        sentRequest,
        errorCode: 'UNEXPECTED_MODEL_OR_SHAPE',
        errorMessage: 'Provider returned unexpected model identifier or missing choices[0].',
      };
    }
    return {
      ok: true,
      role,
      endpoint: validated.baseUrl,
      model: data.model,
      finishReason: String(choice.finish_reason || 'stop'),
      content: typeof choice.message?.content === 'string' ? choice.message.content : null,
      usage: data.usage
        ? {
            promptTokens: Number(data.usage.prompt_tokens) || 0,
            completionTokens: Number(data.usage.completion_tokens) || 0,
            totalTokens: Number(data.usage.total_tokens) || 0,
          }
        : null,
      elapsedMs,
      sentRequest,
      errorCode: null,
      errorMessage: null,
    };
  } catch (err) {
    const elapsedMs = Math.round(performance.now() - started);
    const abortedByCaller = Boolean(signal?.aborted);
    return {
      ok: false,
      role,
      endpoint: validated.baseUrl,
      model: validated.model,
      finishReason: abortedByCaller ? 'CANCELLED' : 'NETWORK_OR_TIMEOUT',
      content: null,
      elapsedMs,
      sentRequest,
      abortedByCaller,
      errorCode: abortedByCaller ? 'CANCELLED_BY_USER' : 'NETWORK_OR_TIMEOUT_AFTER_SEND',
      errorMessage: String(err?.message || 'Model invocation failed').slice(0, 220),
    };
  }
}
