// Configurable OpenAI-compatible LLM adapter for Chrome MV3.
// Enforces MV3 CSP host allowlist, RAM-only session key isolation, and HTTPS/loopback-only credential transport.

export const DEFAULT_CAMPUS_MODEL = 'nvidia/Qwen3.8-Flash-Next-FP4-Local';
export const DEFAULT_CAMPUS_BASE_URL = 'http://c3dgx0.cs.northwestern.edu:8000/v1';
export const DEFAULT_UI_PRESET_ID = 'step5_relay';
export const PRIMARY_PROVIDER_PRESET_IDS = Object.freeze([
  'no_ai_key',
  'step5_relay',
  'stepfun_step5',
  'google_gemini',
  'openai_api',
]);
export const ACADEMIC_CUSTOM_PRESET_IDS = Object.freeze([
  'custom_openai',
  'campus_c3dgx0',
  'campus_alt_https',
]);
export const ACADEMIC_PRESET_ALIASES = Object.freeze({
  academic_http: 'campus_c3dgx0',
  academic_https: 'campus_alt_https',
});

export function resolveProviderPresetId(rawId) {
  const key = String(rawId || '').trim();
  if (Object.prototype.hasOwnProperty.call(ACADEMIC_PRESET_ALIASES, key)) {
    return ACADEMIC_PRESET_ALIASES[key];
  }
  return key;
}

export const PROVIDER_PRESETS = Object.freeze({
  no_ai_key: Object.freeze({
    id: 'no_ai_key',
    label: 'No AI Key (Quick Guide Check · $0/mo Local)',
    baseUrl: '',
    defaultModel: 'local-guide-check',
    requiresTlsTrustNote: false,
    isExternalCloud: false,
    isOfflineMode: true,
    isBuiltInRelay: false,
  }),
  step5_relay: Object.freeze({
    id: 'step5_relay',
    label: 'Built-in Step-5 Demo (No Key Needed · Relay)',
    baseUrl: 'https://zebra-step5-relay.vercel.app/v1',
    defaultModel: 'step-5',
    defaultMaxTokens: 6144,
    requiresTlsTrustNote: false,
    isExternalCloud: true,
    isOfflineMode: false,
    isBuiltInRelay: true,
  }),
  stepfun_step5: Object.freeze({
    id: 'stepfun_step5',
    label: 'StepFun Step-5 (Personal API Key)',
    baseUrl: 'https://co.air-outer.com/v1',
    defaultModel: 'step-5',
    defaultMaxTokens: 6144,
    requiresTlsTrustNote: false,
    isExternalCloud: true,
    isOfflineMode: false,
    isBuiltInRelay: false,
  }),
  google_gemini: Object.freeze({
    id: 'google_gemini',
    label: 'Google Gemini (Recommended · Personal API Key)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    requiresTlsTrustNote: false,
    isExternalCloud: true,
    isOfflineMode: false,
  }),
  openai_api: Object.freeze({
    id: 'openai_api',
    label: 'OpenAI (GPT · Personal API Key)',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    requiresTlsTrustNote: false,
    isExternalCloud: true,
    isOfflineMode: false,
  }),
  custom_openai: Object.freeze({
    id: 'custom_openai',
    label: 'Custom OpenAI-Compatible Endpoint',
    baseUrl: 'http://127.0.0.1:8000/v1',
    defaultModel: DEFAULT_CAMPUS_MODEL,
    requiresTlsTrustNote: false,
    isExternalCloud: false,
    isOfflineMode: false,
  }),
  campus_c3dgx0: Object.freeze({
    id: 'campus_c3dgx0',
    label: 'Academic Research Endpoint (HTTP)',
    baseUrl: DEFAULT_CAMPUS_BASE_URL,
    defaultModel: DEFAULT_CAMPUS_MODEL,
    requiresTlsTrustNote: false,
    isExternalCloud: false,
    isOfflineMode: false,
  }),
  campus_alt_https: Object.freeze({
    id: 'campus_alt_https',
    label: 'Academic Research Endpoint (HTTPS · Local CA Trust)',
    baseUrl: 'https://192.168.51.18:19443/v1',
    defaultModel: DEFAULT_CAMPUS_MODEL,
    requiresTlsTrustNote: true,
    isExternalCloud: false,
    isOfflineMode: false,
  }),
});

const STORAGE_CFG_KEY = 'zebra_harness_provider_v1';
const STORAGE_SESSION_KEY = 'zebra_harness_ephemeral_key_v1';

export const PROVIDER_FAILURE_KINDS = Object.freeze({
  RELAY_EXPIRED_OR_UNAUTHORIZED: 'RELAY_EXPIRED_OR_UNAUTHORIZED',
  RELAY_RATE_LIMITED: 'RELAY_RATE_LIMITED',
  NETWORK_OFFLINE: 'NETWORK_OFFLINE',
  PROVIDER_ERROR: 'PROVIDER_ERROR',
});

export function isCorsEnabledBuiltInRelayOrigin(rawOriginOrUrl) {
  const s = String(rawOriginOrUrl || '').trim().toLowerCase();
  return (
    s === 'https://zebra-step5-relay.vercel.app/*' ||
    s === 'https://zebra-step5-relay.vercel.app' ||
    s.startsWith('https://zebra-step5-relay.vercel.app/')
  );
}

export function classifyProviderFailure(input = {}) {
  const rawStatus = Number(input?.httpStatus ?? input?.status ?? 0);
  const httpStatus = Number.isInteger(rawStatus) && rawStatus >= 100 && rawStatus <= 599 ? rawStatus : null;
  const errorCode = String(input?.errorCode || '').trim().toUpperCase();
  const probeState = String(input?.state || '').trim().toUpperCase();
  const rawMsg = String(input?.errorMessage || input?.message || '').trim().slice(0, 260);
  const retryAfterMs =
    Number.isFinite(Number(input?.retryAfterMs)) && Number(input.retryAfterMs) > 0
      ? Math.round(Number(input.retryAfterMs))
      : null;
  const endpoint = String(input?.endpoint || input?.baseUrl || '').trim();
  const isRelay = Boolean(
    input?.isBuiltInRelay ||
    input?.presetId === 'step5_relay' ||
    isCorsEnabledBuiltInRelayOrigin(endpoint)
  );
  const providerLabel = isRelay ? 'Step-5 Relay' : 'AI Provider';

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    errorCode === 'AUTH_ERROR' ||
    probeState === 'HTTP_AUTH_REQUIRED'
  ) {
    const codeSuffix = httpStatus ? ` (HTTP ${httpStatus})` : ' (HTTP 401)';
    return {
      kind: PROVIDER_FAILURE_KINDS.RELAY_EXPIRED_OR_UNAUTHORIZED,
      title: `${providerLabel} Unavailable${codeSuffix}`,
      detail: isRelay
        ? 'The built-in Step-5 demo relay rejected authorization (the temporary demo key may have expired or rotated). Run the 10-Rule Offline Check (No AI), enter your own API key in Settings, or retry.'
        : 'Your API key was rejected by the provider. Enter a valid API key in Settings, run the 10-Rule Offline Check (No AI), or retry.',
      httpStatus: httpStatus || 401,
      retryAfterMs,
      isRelay,
      recoverable: true,
    };
  }

  if (
    httpStatus === 429 ||
    errorCode === 'QUOTA_EXHAUSTED' ||
    /rate[_\s-]?limit|insufficient[_\s-]?quota|too\s+many\s+requests/i.test(rawMsg)
  ) {
    const retrySec = retryAfterMs ? Math.max(1, Math.ceil(retryAfterMs / 1000)) : null;
    const waitNote = retrySec ? ` Retry suggested in ~${retrySec}s.` : '';
    return {
      kind: PROVIDER_FAILURE_KINDS.RELAY_RATE_LIMITED,
      title: `${providerLabel} Rate Limited (HTTP 429)`,
      detail: `${
        isRelay
          ? 'The built-in Step-5 demo relay reached its shared rate limit.'
          : 'Your AI provider rate limit or quota was reached.'
      }${waitNote} Run the 10-Rule Offline Check (No AI), use your own API key in Settings, or retry shortly.`,
      httpStatus: httpStatus || 429,
      retryAfterMs,
      isRelay,
      recoverable: true,
    };
  }

  if (
    (!httpStatus &&
      (probeState === 'TLS_OR_NETWORK_UNAVAILABLE' ||
        errorCode === 'NETWORK_OR_TIMEOUT_AFTER_SEND' ||
        /failed\s+to\s+fetch|network\s*error|err_internet_disconnected|err_name_not_resolved|offline|timed?\s*out|abort/i.test(
          rawMsg
        )))
  ) {
    return {
      kind: PROVIDER_FAILURE_KINDS.NETWORK_OFFLINE,
      title: isRelay ? 'Step-5 Relay Offline' : 'AI Provider Offline',
      detail:
        'Could not reach the AI endpoint over the network. Run the 10-Rule Offline Check (works 100% offline), check your connection or Settings, or retry.',
      httpStatus: null,
      retryAfterMs: null,
      isRelay,
      recoverable: true,
    };
  }

  const statusNote = httpStatus ? ` (HTTP ${httpStatus})` : '';
  return {
    kind: PROVIDER_FAILURE_KINDS.PROVIDER_ERROR,
    title: `${providerLabel} Unavailable${statusNote}`,
    detail: `${
      rawMsg ? `${rawMsg}. ` : 'The AI endpoint returned an unexpected error. '
    }Run the 10-Rule Offline Check (No AI), enter your own API key in Settings, or retry.`,
    httpStatus,
    retryAfterMs,
    isRelay,
    recoverable: true,
  };
}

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
    if (u.hostname === 'zebra-step5-relay.vercel.app' && (!u.port || u.port === '443')) return true;
    if (u.hostname === 'co.air-outer.com' && (!u.port || u.port === '443')) return true;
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
  const resolvedInputPreset = resolveProviderPresetId(input?.presetId);
  const presetId = Object.prototype.hasOwnProperty.call(PROVIDER_PRESETS, resolvedInputPreset)
    ? resolvedInputPreset
    : 'campus_c3dgx0';
  const preset = PROVIDER_PRESETS[presetId];
  if (preset.isOfflineMode) {
    const temperature = input?.temperature === undefined ? 0 : Number(input.temperature);
    const maxTokens = input?.maxTokens === undefined ? 2400 : Number(input.maxTokens);
    const timeoutMs = input?.timeoutMs === undefined ? 60000 : Number(input.timeoutMs);
    return {
      presetId: 'no_ai_key',
      baseUrl: '',
      model: String(input?.model || preset.defaultModel || 'local-guide-check').trim(),
      temperature: Number.isFinite(temperature) && temperature >= 0 && temperature <= 0.2 ? temperature : 0,
      maxTokens: Number.isInteger(maxTokens) && maxTokens >= 64 && maxTokens <= 8192 ? maxTokens : 2400,
      timeoutMs: Number.isInteger(timeoutMs) && timeoutMs >= 5000 && timeoutMs <= 120000 ? timeoutMs : 60000,
      originPattern: null,
      isExternalCloud: false,
      isOfflineMode: true,
      requiresTlsTrustNote: false,
    };
  }
  const rawBaseUrl = String(input?.baseUrl ?? preset.baseUrl).trim().replace(/\/+$/, '');
  if (!isPermittedEndpointUrl(rawBaseUrl)) {
    throw new Error(
      'Unsupported endpoint URL. Allowed hosts under MV3 CSP: zebra-step5-relay.vercel.app (HTTPS), co.air-outer.com (HTTPS), generativelanguage.googleapis.com (HTTPS), api.openai.com (HTTPS), c3dgx0.cs.northwestern.edu:8000, 192.168.51.18:19443, *.northwestern.edu (HTTPS), or 127.0.0.1/localhost (HTTP), with no embedded URL credentials.'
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
  const defaultMax = Number.isInteger(preset.defaultMaxTokens) ? preset.defaultMaxTokens : 2400;
  const maxTokens = input?.maxTokens === undefined ? defaultMax : Number(input.maxTokens);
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
      u.hostname === 'zebra-step5-relay.vercel.app' ||
      u.hostname === 'co.air-outer.com' ||
      u.hostname === 'api.openai.com' ||
      u.hostname === 'generativelanguage.googleapis.com',
    isBuiltInRelay: u.hostname === 'zebra-step5-relay.vercel.app',
    isOfflineMode: false,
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
    config = validateProviderConfig(saved || { presetId: DEFAULT_UI_PRESET_ID });
  } catch {
    config = validateProviderConfig({ presetId: DEFAULT_UI_PRESET_ID });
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
  const trimmedKey = config.isOfflineMode ? '' : String(rawApiKey || '').trim();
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

async function readBoundedUtf8Prefix(response, maxBytes) {
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (size < maxBytes) {
        const { done, value } = await reader.read();
        if (done) break;
        const remaining = maxBytes - size;
        if (value.byteLength > remaining) {
          chunks.push(value.subarray(0, remaining));
          size += remaining;
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
        size += value.byteLength;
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
    return new TextDecoder('utf-8', { fatal: false }).decode(merged);
  }
  const text = await response.text();
  return text.length > maxBytes ? text.slice(0, maxBytes) : text;
}

function parseRetryAfterMs(headerVal) {
  if (headerVal === null || headerVal === undefined) return null;
  const trimmed = String(headerVal).trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const secs = Number(trimmed);
    return Number.isFinite(secs) && secs >= 0 ? Math.round(secs * 1000) : null;
  }
  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) {
    return Math.max(0, parsed - Date.now());
  }
  return null;
}

function parseBoundedErrorBody(rawText) {
  const snippet = String(rawText || '').trim();
  if (!snippet) return { code: null, type: null, message: null, raw: '' };
  if (snippet.startsWith('{')) {
    try {
      const parsed = JSON.parse(snippet);
      const errObj = parsed?.error && typeof parsed.error === 'object' ? parsed.error : parsed;
      return {
        code: typeof errObj?.code === 'string' ? errObj.code : null,
        type: typeof errObj?.type === 'string' ? errObj.type : null,
        message: typeof errObj?.message === 'string' ? errObj.message.slice(0, 300) : null,
        raw: snippet,
      };
    } catch {
      // Truncated or non-strict JSON error body; fall through to raw text matching.
    }
  }
  return { code: null, type: null, message: snippet.slice(0, 300), raw: snippet };
}

function validateChatMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error('messages must be a non-empty array when provided.');
  }
  const allowedRoles = new Set(['system', 'user', 'assistant', 'tool']);
  return messages.map((m, idx) => {
    if (!m || typeof m !== 'object' || !allowedRoles.has(m.role)) {
      throw new Error(`Invalid chat message role at index ${idx}.`);
    }
    const hasToolCalls = Array.isArray(m.tool_calls) && m.tool_calls.length > 0;
    if (m.role === 'tool') {
      if (typeof m.tool_call_id !== 'string' || !m.tool_call_id.trim()) {
        throw new Error(`Tool message at index ${idx} requires tool_call_id.`);
      }
      if (typeof m.content !== 'string') {
        throw new Error(`Tool message at index ${idx} requires string content.`);
      }
      return { role: 'tool', tool_call_id: m.tool_call_id.trim(), content: m.content };
    }
    if (m.role === 'assistant' && m.content === null && hasToolCalls) {
      return { role: 'assistant', content: null, tool_calls: m.tool_calls };
    }
    if (typeof m.content !== 'string') {
      if (m.role === 'assistant' && hasToolCalls) {
        return { role: 'assistant', content: null, tool_calls: m.tool_calls };
      }
      throw new Error(`Message at index ${idx} requires string content.`);
    }
    const out = { role: m.role, content: m.content };
    if (m.role === 'assistant' && hasToolCalls) out.tool_calls = m.tool_calls;
    return out;
  });
}

function isValidToolChoice(toolChoice) {
  if (toolChoice === undefined || toolChoice === null) return true;
  if (toolChoice === 'auto' || toolChoice === 'none') return true;
  return (
    typeof toolChoice === 'object' &&
    toolChoice.type === 'function' &&
    typeof toolChoice.function?.name === 'string' &&
    toolChoice.function.name.trim().length > 0
  );
}

function parseAssistantToolCalls(rawToolCalls) {
  if (!Array.isArray(rawToolCalls) || rawToolCalls.length === 0) return [];
  return rawToolCalls.map((tc, idx) => {
    const fn = tc?.function && typeof tc.function === 'object' ? tc.function : {};
    const rawArgs = fn.arguments;
    let parsedArgs = {};
    let parseError = null;
    if (typeof rawArgs === 'string') {
      try {
        parsedArgs = rawArgs.trim() ? JSON.parse(rawArgs) : {};
      } catch (err) {
        parsedArgs = {};
        parseError = String(err?.message || 'Invalid tool_calls JSON arguments');
      }
    } else if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) {
      parsedArgs = rawArgs;
    }
    const entry = {
      id: typeof tc?.id === 'string' && tc.id.trim() ? tc.id.trim() : `call_${idx + 1}`,
      name: typeof fn.name === 'string' ? fn.name.trim() : '',
      args: parsedArgs,
    };
    if (parseError) {
      entry.parseError = parseError;
      entry.rawArguments = String(rawArgs || '').slice(0, 2000);
    }
    return entry;
  });
}

function stripModelsPrefix(id) {
  return String(id || '').replace(/^models\//i, '');
}

function matchesExpectedModel(actualModel, configuredModel) {
  if (typeof actualModel !== 'string' || !actualModel) return false;
  const actual = stripModelsPrefix(actualModel);
  const expected = stripModelsPrefix(configuredModel);
  if (!actual || !expected) return false;
  return (
    actual === expected ||
    actual.startsWith(expected + '-') ||
    actual.toLowerCase() === expected.toLowerCase()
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
  if (validated.isOfflineMode) {
    return {
      state: 'OFFLINE_READY',
      endpoint: '',
      configuredModel: validated.model,
      availableModels: [],
      elapsedMs: 0,
      inferenceRun: false,
    };
  }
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
      const rawErr = await readBoundedUtf8Prefix(response, 2048).catch(() => '');
      const parsedErr = parseBoundedErrorBody(rawErr);
      const failure = classifyProviderFailure({
        state: 'HTTP_AUTH_REQUIRED',
        httpStatus: response.status,
        errorMessage: parsedErr.message,
        isBuiltInRelay: validated.isBuiltInRelay,
        endpoint: validated.baseUrl,
        presetId: validated.presetId,
      });
      return {
        state: 'HTTP_AUTH_REQUIRED',
        httpStatus: response.status,
        endpoint: validated.baseUrl,
        configuredModel: validated.model,
        availableModels: [],
        elapsedMs,
        errorMessage: failure.title,
        failure,
        inferenceRun: false,
      };
    }
    if (!response.ok) {
      const rawErr = await readBoundedUtf8Prefix(response, 2048).catch(() => '');
      const parsedErr = parseBoundedErrorBody(rawErr);
      const retryAfterMs = parseRetryAfterMs(response.headers?.get?.('retry-after'));
      const failure = classifyProviderFailure({
        state: 'HTTP_BLOCKED',
        httpStatus: response.status,
        errorMessage: parsedErr.message,
        retryAfterMs,
        isBuiltInRelay: validated.isBuiltInRelay,
        endpoint: validated.baseUrl,
        presetId: validated.presetId,
      });
      return {
        state: 'HTTP_BLOCKED',
        httpStatus: response.status,
        retryAfterMs,
        endpoint: validated.baseUrl,
        configuredModel: validated.model,
        availableModels: [],
        elapsedMs,
        errorMessage: failure.title,
        failure,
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
    const failure = classifyProviderFailure({
      state: 'TLS_OR_NETWORK_UNAVAILABLE',
      errorMessage: baseMsg,
      isBuiltInRelay: validated.isBuiltInRelay,
      endpoint: validated.baseUrl,
      presetId: validated.presetId,
    });
    return {
      state: 'TLS_OR_NETWORK_UNAVAILABLE',
      endpoint: validated.baseUrl,
      configuredModel: validated.model,
      availableModels: [],
      elapsedMs,
      errorMessage: baseMsg,
      diagnosticNote,
      failure,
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
  messages,
  tools,
  toolChoice,
  modelOverride,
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
  const hasMessages = messages !== undefined && messages !== null;
  let normalizedMessages;
  if (hasMessages) {
    normalizedMessages = validateChatMessages(messages);
  } else {
    if (typeof systemPrompt !== 'string' || typeof userPrompt !== 'string') {
      throw new Error('System and user prompts must be strings.');
    }
    normalizedMessages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];
  }
  if (!isValidToolChoice(toolChoice)) {
    throw new Error('Invalid toolChoice value.');
  }
  const hasTools = Array.isArray(tools) && tools.length > 0;
  const effectiveInputConfig =
    typeof modelOverride === 'string' && modelOverride.trim()
      ? { ...(config || {}), model: modelOverride.trim() }
      : config;
  const validated = validateProviderConfig(effectiveInputConfig);
  if (validated.isOfflineMode) {
    throw new Error('No AI key configured. Select Google Gemini, OpenAI, or a custom endpoint in Settings to run full AI analysis.');
  }
  const headers = buildAuthHeaders(validated.baseUrl, apiKey, true);
  const effectiveMaxTokens = maxTokens ?? validated.maxTokens;
  if (!Number.isInteger(effectiveMaxTokens) || effectiveMaxTokens < 64 || effectiveMaxTokens > 8192) {
    throw new Error('Invalid maxTokens for chat completion.');
  }

  const basePayload = {
    model: validated.model,
    messages: normalizedMessages,
    temperature: validated.temperature,
    max_tokens: effectiveMaxTokens,
    stream: false,
  };
  const hasQwenKwargs = /qwen/i.test(validated.model);
  const hasStep5Effort = /\bstep-5\b/i.test(validated.model);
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
    let stripQwenKwargs = false;
    let stripStep5Effort = false;
    let stripTools = false;
    let response = null;
    let lastErrorBodyText = '';

    for (let attempt = 0; attempt < 3; attempt++) {
      const payload = { ...basePayload };
      if (hasQwenKwargs && !stripQwenKwargs) {
        payload.chat_template_kwargs = { enable_thinking: false };
      }
      if (hasStep5Effort && !stripStep5Effort) {
        payload.reasoning_effort = 'low';
      }
      if (hasTools && !stripTools) {
        payload.tools = tools;
        if (toolChoice !== undefined && toolChoice !== null) {
          payload.tool_choice = toolChoice;
        }
      } else if (!hasTools && toolChoice === 'none' && !stripTools) {
        payload.tool_choice = 'none';
      }
      response = await doPost(payload);
      lastErrorBodyText = '';
      if ((response.status === 400 || response.status === 422) && !signal?.aborted) {
        lastErrorBodyText = await readBoundedUtf8Prefix(response, 4096);
        const mentionsTools = /\b(?:tools?|tool_choice|functions?)\b/i.test(lastErrorBodyText);
        const mentionsQwen = /\b(?:chat_template_kwargs|enable_thinking)\b/i.test(lastErrorBodyText);
        const mentionsEffort = /\breasoning_effort\b/i.test(lastErrorBodyText);
        const mentionsUnknown = /\bunknown\b|\bunrecognized\b|\bunsupported\b|\bextra\b/i.test(
          lastErrorBodyText
        );

        if (toolChoice === 'none' && !hasTools && !stripTools && mentionsTools) {
          stripTools = true;
          continue;
        }
        if (hasTools && !stripTools && mentionsTools && !mentionsQwen) {
          stripTools = true;
          continue;
        }
        if (hasStep5Effort && !stripStep5Effort && (mentionsEffort || (response.status === 400 && mentionsUnknown && !mentionsTools && !mentionsQwen))) {
          stripStep5Effort = true;
          continue;
        }
        if (hasQwenKwargs && !stripQwenKwargs && (mentionsQwen || (response.status === 400 && (!mentionsTools || mentionsUnknown)))) {
          stripQwenKwargs = true;
          continue;
        }
        if (hasTools && !stripTools && (mentionsTools || mentionsUnknown || response.status === 422)) {
          stripTools = true;
          continue;
        }
      }
      break;
    }

    const elapsedMs = Math.round(performance.now() - started);
    if (!response.ok) {
      const rawErr = lastErrorBodyText || (await readBoundedUtf8Prefix(response, 4096).catch(() => ''));
      const parsedErr = parseBoundedErrorBody(rawErr);
      const retryAfterMs = parseRetryAfterMs(response.headers?.get?.('retry-after'));
      const quotaText = `${parsedErr.code || ''} ${parsedErr.type || ''} ${parsedErr.message || ''} ${parsedErr.raw || ''}`;
      const isQuota =
        response.status === 429 ||
        /insufficient_quota|rate_limit_exceeded|quota/i.test(quotaText);
      const errorCode = isQuota
        ? 'QUOTA_EXHAUSTED'
        : response.status === 401 || response.status === 403
        ? 'AUTH_ERROR'
        : 'HTTP_ERROR';
      const failure = classifyProviderFailure({
        httpStatus: response.status,
        errorCode,
        errorMessage: parsedErr.message || `Model endpoint returned HTTP ${response.status}`,
        retryAfterMs,
        isBuiltInRelay: validated.isBuiltInRelay,
        endpoint: validated.baseUrl,
        presetId: validated.presetId,
      });
      return {
        ok: false,
        role,
        endpoint: validated.baseUrl,
        model: validated.model,
        finishReason: 'HTTP_ERROR',
        httpStatus: response.status,
        content: null,
        toolCalls: [],
        toolsFallbackUsed: stripTools,
        retryAfterMs,
        providerErrorCode: parsedErr.code,
        providerErrorType: parsedErr.type,
        elapsedMs,
        sentRequest,
        errorCode,
        errorMessage: parsedErr.message || `Model endpoint returned HTTP ${response.status}`,
        failure,
      };
    }
    const raw = await readBoundedUtf8(response, 260000);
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
        toolCalls: [],
        toolsFallbackUsed: stripTools,
        elapsedMs,
        sentRequest,
        errorCode: 'UNEXPECTED_MODEL_OR_SHAPE',
        errorMessage: 'Provider returned unexpected model identifier or missing choices[0].',
      };
    }
    const toolCalls = parseAssistantToolCalls(choice.message?.tool_calls);
    const content = typeof choice.message?.content === 'string' ? choice.message.content : null;
    const finishReason = String(
      choice.finish_reason || (toolCalls.length > 0 ? 'tool_calls' : 'stop')
    );
    return {
      ok: true,
      role,
      endpoint: validated.baseUrl,
      model: data.model,
      finishReason,
      content,
      toolCalls,
      toolsFallbackUsed: stripTools,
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
    const errorCode = abortedByCaller ? 'CANCELLED_BY_USER' : 'NETWORK_OR_TIMEOUT_AFTER_SEND';
    const errorMessage = String(err?.message || 'Model invocation failed').slice(0, 220);
    const failure = abortedByCaller
      ? null
      : classifyProviderFailure({
          errorCode,
          errorMessage,
          isBuiltInRelay: validated.isBuiltInRelay,
          endpoint: validated.baseUrl,
          presetId: validated.presetId,
        });
    return {
      ok: false,
      role,
      endpoint: validated.baseUrl,
      model: validated.model,
      finishReason: abortedByCaller ? 'CANCELLED' : 'NETWORK_OR_TIMEOUT',
      content: null,
      toolCalls: [],
      elapsedMs,
      sentRequest,
      abortedByCaller,
      errorCode,
      errorMessage,
      failure,
    };
  }
}
