// Autonomous TechDocs Scout (v1.1.0) for Zero-Manual-URL Multi-Agent Research.
// Given author-only public Zebra developer forum receipts, derives exact-edition or patch-family
// TechDocs navigation hubs, discovers same-edition links via inert CSP-safe DOM parsing,
// ranks candidate pages against question API/feature tokens, and version-audits every fetched page
// (requiring PATH_CONTENT_VERSION_AGREE) before admitting into OfficialDocumentStore.

import {
  officialLocator,
  fetchOfficialHtml,
  admitOrQuarantineOfficialHtml,
} from './official-document-intake.mjs';
import { auditVersionLabelHtml } from './version-label-audit.mjs';
import { interpretReportedVersions } from './reported-version-timeline.mjs';
import { ALLOWED_PRODUCTS, SLUG_TO_CANONICAL_PRODUCT } from './domain-skills.mjs';

const PRODUCT_SLUG_MAP = Object.freeze({
  'datawedge': ['datawedge'],
  'enterprise browser': ['enterprise-browser'],
  'emdk for android': ['emdk-for-android'],
  'emdk for xamarin': ['emdk-for-xamarin'],
  'emdk for maui': ['emdk-for-xamarin'],
  'stagenow': ['stagenow'],
  'enterprise home screen': ['ehs'],
});

const SCOUT_STOP_TOKENS = new Set([
  'zebra', 'techdocs', 'technologies', 'developer', 'portal', 'guide', 'guides', 'about',
  'datawedge', 'data', 'wedge', 'enterprise', 'browser', 'emdk', 'android', 'xamarin', 'stagenow', 'ehs',
  'home', 'screen', 'version', 'versions', 'device', 'devices', 'using', 'application',
  'applications', 'app', 'apps', 'mobile', 'question', 'questions', 'issue', 'issues',
  'problem', 'problems', 'working', 'work', 'works', 'testing', 'test', 'tried', 'trying',
  'need', 'needs', 'help', 'please', 'thanks', 'thank', 'hello', 'with', 'from', 'that',
  'this', 'have', 'when', 'into', 'does', 'not', 'are', 'can', 'how', 'what', 'where', 'why',
  'would', 'could', 'should', 'some', 'more', 'only', 'also', 'even', 'after', 'before',
  'all', 'any', 'but', 'for', 'get', 'got', 'has', 'had', 'its', 'just', 'like', 'make',
  'many', 'much', 'new', 'now', 'one', 'other', 'our', 'out', 'page', 'run', 'running',
  'see', 'seem', 'set', 'show', 'shows', 'still', 'such', 'sure', 'than', 'their', 'them',
  'then', 'there', 'these', 'they', 'time', 'two', 'use', 'used', 'user', 'users', 'very',
  'want', 'way', 'web', 'well', 'were', 'which', 'while', 'will', 'windows', 'you', 'your',
  'start', 'started', 'starting', 'getting', 'search', 'download', 'downloads',
]);

export function deriveEditionSlug(rawVersion) {
  const parts = String(rawVersion || '')
    .trim()
    .split('.')
    .filter(p => /^\d+$/.test(p));
  if (parts.length === 0) return null;
  if (parts.length === 1) return `${parts[0]}-0`;
  return `${parts[0]}-${parts[1]}`;
}

export function buildEditionHubUrl(product, editionSlug) {
  if (product === 'stagenow') {
    return `https://techdocs.zebra.com/stagenow/${editionSlug}/about/`;
  }
  return `https://techdocs.zebra.com/${product}/${editionSlug}/guide/about/`;
}

const ROOT_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const ROOT_MAX_REDIRECT_HOPS = 3;

function makeScoutError(message, code, status = null) {
  const err = new Error(message);
  if (code) err.code = code;
  if (status !== null) err.status = status;
  return err;
}

function validateProductRootRedirectUrl(rawLocation, currentUrl, slug) {
  if (typeof rawLocation !== 'string' || !rawLocation.trim()) {
    throw makeScoutError('Product-root redirect missing Location header', 'REDIRECT_MISSING_LOCATION');
  }
  const trimmed = rawLocation.trim();
  if (/(?:^|\/)\.\.(?:\/|$)/.test(trimmed) || /%2e%2e/i.test(trimmed)) {
    throw makeScoutError('Product-root redirect contains invalid path traversal', 'PRODUCT_ROOT_REDIRECT_REJECTED');
  }
  let resolved;
  try {
    resolved = new URL(trimmed, currentUrl);
  } catch {
    throw makeScoutError('Product-root redirect URL is malformed', 'PRODUCT_ROOT_REDIRECT_REJECTED');
  }
  if (
    resolved.protocol !== 'https:' ||
    resolved.hostname !== 'techdocs.zebra.com' ||
    resolved.username ||
    resolved.password ||
    resolved.port ||
    resolved.search ||
    resolved.hash ||
    /(?:^|\/)\.\.(?:\/|$)/.test(resolved.pathname) ||
    !resolved.pathname.startsWith(`/${slug}/`)
  ) {
    throw makeScoutError(
      `Product-root index redirected outside https://techdocs.zebra.com/${slug}/ (${resolved.href})`,
      'PRODUCT_ROOT_REDIRECT_REJECTED'
    );
  }
  return resolved.href;
}

export async function fetchProductRootIndexHtml(
  productSlug,
  { fetchFn = globalThis.fetch, signal } = {}
) {
  const slug = String(productSlug || '').trim().toLowerCase();
  if (!ALLOWED_PRODUCTS.includes(slug)) {
    throw makeScoutError(`Unsupported EMC product slug for product-root discovery: ${slug || '(empty)'}`, 'INVALID_PRODUCT');
  }
  let currentUrl = `https://techdocs.zebra.com/${slug}/`;
  let r = null;

  for (let hop = 0; hop <= ROOT_MAX_REDIRECT_HOPS; hop += 1) {
    const timeout = AbortSignal.timeout(15000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    r = await fetchFn(currentUrl, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: combined,
    });
    if (r.type === 'opaqueredirect') {
      throw makeScoutError(
        'Browser blocked an opaque redirect for product-root index; grant site access or capture the active tab.',
        'OPAQUE_REDIRECT_REJECTED',
        r.status || 0
      );
    }
    if (ROOT_REDIRECT_STATUSES.has(r.status)) {
      if (hop >= ROOT_MAX_REDIRECT_HOPS) {
        throw makeScoutError('Product-root index exceeded max redirect hops (3)', 'REDIRECT_LIMIT_EXCEEDED', r.status);
      }
      const locHeader = r.headers?.get?.('location') ?? r.headers?.get?.('Location') ?? '';
      currentUrl = validateProductRootRedirectUrl(locHeader, currentUrl, slug);
      continue;
    }
    break;
  }

  if (!r || !r.ok) {
    throw makeScoutError(
      `Official product-root index unavailable${r?.status ? ` (HTTP ${r.status})` : ''}`,
      'HTTP_ERROR',
      r?.status ?? null
    );
  }
  if (r.redirected === true && !r.url) {
    throw makeScoutError('Product-root index redirected without target URL', 'OPAQUE_REDIRECT_REJECTED', r.status);
  }
  if (r.url) {
    let finalParsed;
    try {
      finalParsed = new URL(r.url);
    } catch {
      throw makeScoutError('Official product-root index returned malformed final URL', 'PRODUCT_ROOT_REDIRECT_REJECTED', r.status);
    }
    if (
      finalParsed.protocol !== 'https:' ||
      finalParsed.hostname !== 'techdocs.zebra.com' ||
      finalParsed.username ||
      finalParsed.password ||
      finalParsed.port ||
      finalParsed.search ||
      finalParsed.hash ||
      !finalParsed.pathname.startsWith(`/${slug}/`) ||
      finalParsed.href !== currentUrl
    ) {
      throw makeScoutError(`Official product-root index resolved to unexpected URL (${r.url})`, 'PRODUCT_ROOT_REDIRECT_REJECTED', r.status);
    }
    currentUrl = finalParsed.href;
  }
  if (!/^text\/html\b/i.test(r.headers.get('content-type') || '')) {
    throw makeScoutError('Product-root index response is not HTML', 'INVALID_CONTENT_TYPE', r.status);
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let n = 0;
  let html = '';
  try {
    while (true) {
      const x = await reader.read();
      if (x.done) break;
      n += x.value.byteLength;
      if (n > 1500000) {
        await reader.cancel();
        throw makeScoutError('Product-root index HTML too large', 'RESPONSE_TOO_LARGE', r.status);
      }
      html += dec.decode(x.value, { stream: true });
    }
    html += dec.decode();
  } finally {
    reader.releaseLock();
  }
  return { url: currentUrl, html };
}

export function discoverLatestEditionFromProductRootHtml(html, productSlug, doc) {
  const slug = String(productSlug || '').trim().toLowerCase();
  if (typeof html !== 'string' || !html || !doc || !ALLOWED_PRODUCTS.includes(slug)) {
    return null;
  }
  const baseUrl = `https://techdocs.zebra.com/${slug}/`;
  const pattern = new RegExp(`^/${slug}/(\\d+)-(\\d+)(?:/|$)`);
  const tpl = doc.createElement('template');
  tpl.innerHTML = html;
  const seen = new Map();
  for (const a of tpl.content.querySelectorAll('a[href]')) {
    const rawHref = String(
      (typeof a.getAttribute === 'function' ? a.getAttribute('href') : a.attrs?.href) || ''
    ).trim();
    if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel):/i.test(rawHref)) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, baseUrl);
      if (resolved.protocol !== 'https:' || resolved.hostname !== 'techdocs.zebra.com') continue;
      const m = pattern.exec(resolved.pathname);
      if (!m) continue;
      const maj = Number(m[1]);
      const min = Number(m[2]);
      if (!Number.isFinite(maj) || !Number.isFinite(min)) continue;
      const key = `${maj}.${min}`;
      if (!seen.has(key)) seen.set(key, [maj, min]);
    } catch {
      // ignore malformed href
    }
  }
  if (seen.size === 0) return null;
  const sorted = [...seen.values()].sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return `${sorted[0][0]}.${sorted[0][1]}`;
}

export function deriveCandidateScoutTargets(authorReceipt, productScope = []) {
  const scopeSet = new Set(productScope);
  const timeline = interpretReportedVersions(authorReceipt);
  if (!timeline?.current) {
    return { timeline, targets: [], skipReason: 'NO_UNAMBIGUOUS_CURRENT_VERSION' };
  }

  const { product: rawProduct, version: rawVersion } = timeline.current;
  const editionSlug = deriveEditionSlug(rawVersion);
  if (!editionSlug) {
    return { timeline, targets: [], skipReason: 'INVALID_EDITION_SLUG' };
  }

  let candidateProducts = PRODUCT_SLUG_MAP[rawProduct] || [];
  if (rawProduct === 'emdk') {
    const text = `${authorReceipt.title || ''} ${authorReceipt.authorQuestion || ''}`;
    candidateProducts = /\b(?:xamarin|c#|nuget|visual\s+studio|maui|\.net)\b/i.test(text)
      ? ['emdk-for-xamarin', 'emdk-for-android']
      : ['emdk-for-android', 'emdk-for-xamarin'];
  }

  const inScopeProducts = candidateProducts.filter(p => scopeSet.has(p));
  if (inScopeProducts.length === 0) {
    return { timeline, targets: [], skipReason: 'PRODUCT_EXCLUDED_BY_SCOPE' };
  }

  const editionDot = editionSlug.replaceAll('-', '.');
  const targets = inScopeProducts.map(product => ({
    product,
    editionSlug,
    editionDot,
    reportedProduct: rawProduct,
    reportedVersion: rawVersion,
    isExactTwoPartProductAndVersion:
      rawProduct !== 'emdk' &&
      rawProduct !== 'emdk for maui' &&
      rawVersion === editionDot,
    hubUrl: buildEditionHubUrl(product, editionSlug),
  }));

  return { timeline, targets, skipReason: null };
}

export function extractSameEditionTechDocsLinks(html, baseUrl, product, editionSlug, doc) {
  const links = new Map();
  if (typeof html !== 'string' || !html || !doc) return links;

  const editionDot = editionSlug.replaceAll('-', '.');
  const expectedPrefix = `https://techdocs.zebra.com/${product}/${editionSlug}/`;
  const tpl = doc.createElement('template');
  tpl.innerHTML = html;

  for (const a of tpl.content.querySelectorAll('a[href]')) {
    const rawHref = String(
      (typeof a.getAttribute === 'function' ? a.getAttribute('href') : a.attrs?.href) || ''
    ).trim();
    if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel):/i.test(rawHref)) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, baseUrl);
      if (resolved.protocol !== 'https:' || resolved.hostname !== 'techdocs.zebra.com') continue;
      resolved.hash = '';
      resolved.search = '';
      let cleanUrl = resolved.toString();
      if (!cleanUrl.endsWith('/')) cleanUrl += '/';
      if (!cleanUrl.startsWith(expectedPrefix)) continue;

      const loc = officialLocator(cleanUrl);
      if (loc.product !== product || loc.edition !== editionDot) continue;

      const anchorText = String(a.textContent || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160);
      const prev = links.get(loc.url) || '';
      if (anchorText.length > prev.length) {
        links.set(loc.url, anchorText);
      } else if (!links.has(loc.url)) {
        links.set(loc.url, anchorText);
      }
    } catch {
      // Ignore non-conforming or external links cleanly
    }
  }
  return links;
}

export function extractTechnicalQueryTokens(authorReceipt, extraTerms = []) {
  const combined = [
    authorReceipt?.title || '',
    authorReceipt?.authorQuestion || '',
    ...(Array.isArray(extraTerms) ? extraTerms : []),
  ].join(' ');

  // Split camelCase (e.g. FileMgr -> File Mgr, SimulScanConfig -> SimulScan Config) alongside raw tokens
  const camelExpanded = combined.replace(/([a-z])([A-Z])/g, '$1 $2');
  const rawTokens = `${combined} ${camelExpanded}`
    .toLowerCase()
    .match(/[a-z][a-z0-9_.-]{2,}/g) || [];

  const tokens = new Set();
  const collapsedCompounds = new Set();

  for (const raw of rawTokens) {
    const cleaned = raw.replace(/^[._-]+|[._-]+$/g, '');
    if (cleaned.length < 3 || /^\d+(?:[.-]\d+)*$/.test(cleaned)) continue;
    if (!SCOUT_STOP_TOKENS.has(cleaned)) {
      tokens.add(cleaned);
    }
    if (/[_.-]/.test(cleaned)) {
      const parts = cleaned.split(/[_.-]+/).filter(p => p.length >= 3 && !SCOUT_STOP_TOKENS.has(p));
      for (const p of parts) tokens.add(p);
      const joined = parts.join('');
      if (joined.length >= 6 && !SCOUT_STOP_TOKENS.has(joined)) {
        collapsedCompounds.add(joined);
      }
    } else if (cleaned.length >= 7 && !SCOUT_STOP_TOKENS.has(cleaned)) {
      collapsedCompounds.add(cleaned);
    }
  }

  return {
    tokens: [...tokens],
    collapsedCompounds: [...collapsedCompounds],
  };
}

export function scoreTechDocsCandidateUrls(linksMap, authorReceipt, { product, editionSlug, hubUrl, extraTerms = [] }) {
  const { tokens, collapsedCompounds } = extractTechnicalQueryTokens(authorReceipt, extraTerms);
  const titleTokens = new Set(
    (String(authorReceipt?.title || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .match(/[a-z][a-z0-9_.-]{3,}/g) || []
    ).filter(t => !SCOUT_STOP_TOKENS.has(t))
  );
  const prefix = `https://techdocs.zebra.com/${product}/${editionSlug}/`;
  const scored = [];

  for (const [url, anchorText] of linksMap.entries()) {
    if (url === hubUrl) continue;
    const relPath = url.startsWith(prefix) ? url.slice(prefix.length).toLowerCase() : url.toLowerCase();
    const collapsedSlug = relPath.replace(/[^a-z0-9]/g, '');
    const anchorLower = String(anchorText || '').toLowerCase();

    // Skip pure index landing shells unless they carry a specific sub-topic
    const isTopIndex = /^(?:guide|api|samples|tutorial|csp|mx|faq)\/$/.test(relPath);

    let score = 0;
    const matchedTerms = [];

    for (const comp of collapsedCompounds) {
      if (collapsedSlug.includes(comp)) {
        score += 14;
        matchedTerms.push(comp);
      }
    }

    for (const tok of tokens) {
      const tokCollapsed = tok.replace(/[^a-z0-9]/g, '');
      const titleBoost = titleTokens.has(tok) ? 5 : 0;
      const lenWeight = tokCollapsed.length >= 6 ? 8 : tokCollapsed.length >= 4 ? 5 : 2;
      let hit = false;
      if (tokCollapsed.length >= 3 && (relPath.includes(tok) || collapsedSlug.includes(tokCollapsed))) {
        score += lenWeight + titleBoost;
        hit = true;
      }
      if (anchorLower.includes(tok)) {
        score += Math.max(2, Math.floor(lenWeight * 0.6)) + (titleBoost ? 3 : 0);
        hit = true;
      }
      if (hit && matchedTerms.length < 8 && !matchedTerms.includes(tok)) {
        matchedTerms.push(tok);
      }
    }

    if (!isTopIndex && score > 0) {
      score += 2;
    }
    if (isTopIndex) {
      score = Math.max(0, score - 6);
    }

    scored.push({
      url,
      anchorText,
      relPath,
      isTopIndex,
      score,
      matchedTerms,
    });
  }

  scored.sort((a, b) => b.score - a.score || a.url.length - b.url.length || a.url.localeCompare(b.url));
  return scored;
}

function buildDirectHeuristicProbes(authorReceipt, product, editionSlug) {
  const text = `${authorReceipt.title || ''} ${authorReceipt.authorQuestion || ''}`.toLowerCase();
  const base = `https://techdocs.zebra.com/${product}/${editionSlug}`;
  const probes = [];

  if (/\b(?:setup|install|gradle|maven|mvn|jar|android\s+studio|integrator|sdk|dependency|compile|project|tutorial)\b/.test(text)) {
    if (product !== 'stagenow' && product !== 'ehs') {
      probes.push([`${base}/guide/setup/`, 'Setup Guide Gradle Maven MVN JAR Android Studio Integrator SDK Compile']);
    }
  }
  if (product === 'ehs') {
    probes.push([`${base}/guide/settings/`, 'Enterprise Home Screen Settings Link Removal User Mode']);
  }
  if (product === 'enterprise-browser' && /\b(?:config\.xml|debug|viewport|tag|parameter|crash|memory|log)\b/.test(text)) {
    probes.push([`${base}/guide/configreference/`, 'Config.xml Reference DebugButtons WebDebugging Viewport Logging']);
  }
  if (product === 'datawedge' && /\b(?:pause|resume|suspend|suspend_plugin|resume_plugin|lifecycle|onpause|onresume)\b/.test(text)) {
    probes.push([`${base}/guide/programmers-guides/dw-programming/`, 'DataWedge Programmer Guide Fast Pause Resume Suspend Lifecycle']);
  }
  if (product === 'datawedge' && /\b(?:intent|cordova|broadcast|receiver|output|barcode\s+reading)\b/.test(text)) {
    probes.push([`${base}/guide/output/intent/`, 'Intent Output Cordova Broadcast Barcode Reading Data']);
  }
  if (product === 'emdk-for-xamarin' && /\bsimulscan\b/.test(text)) {
    probes.push(
      [`${base}/api/simulscan/simulscanconfig/`, 'SimulScanConfig AutoCapture UI Place Document Imager'],
      [`${base}/api/simulscan/simulscanreader/`, 'SimulScanReader Read Hardware Trigger'],
      [`${base}/samples/simulscan/`, 'SimulScan Sample Imager Trigger']
    );
  }

  return probes;
}

const GENERIC_COVERAGE_TOKENS = new Set([
  'api', 'apis', 'config', 'configuration', 'file', 'files', 'input', 'mode',
  'output', 'param', 'params', 'parameter', 'parameters', 'plugin', 'sample',
  'samples', 'setting', 'settings', 'code', 'intent', 'intents',
]);

function docMatchesAuthorTopic(docRec, { tokens, collapsedCompounds }) {
  // Match strictly against edition-relative path and H2..H4/title (excluding product name & H1 edition banner!)
  const fullUrl = String(docRec.url || '').toLowerCase();
  const relMatch = fullUrl.match(/^https:\/\/techdocs\.zebra\.com\/[a-z0-9-]+\/\d+(?:-\d+){1,3}\/(.+)$/);
  const relSlug = relMatch ? relMatch[1] : fullUrl;
  const collapsedSlug = relSlug.replace(/[^a-z0-9]/g, '');
  const subHeadings = (docRec.blocks || [])
    .filter(b => /^H[2-4]$/.test(b.tag))
    .map(b => b.text)
    .join(' ');
  const hayText = `${docRec.title || ''} ${subHeadings}`.toLowerCase();
  const collapsedText = hayText.replace(/[^a-z0-9]/g, '');

  for (const comp of collapsedCompounds) {
    if (!GENERIC_COVERAGE_TOKENS.has(comp) && (collapsedSlug.includes(comp) || collapsedText.includes(comp))) {
      return true;
    }
  }
  for (const tok of tokens) {
    if (tok.length >= 4 && !GENERIC_COVERAGE_TOKENS.has(tok) && (relSlug.includes(tok) || hayText.includes(tok))) {
      return true;
    }
  }
  return false;
}

export async function scoutOfficialDocsForForumAuthors({
  authors = [],
  productScope = [],
  officialStore,
  auditStore,
  doc,
  fetchFn = globalThis.fetch,
  signal,
  isPauseRequested = () => false,
  maxDocsPerCase = 3,
  maxTotalFetches = 18,
  followupTermsByForumUrl = null,
  forceRescout = false,
  onHtmlCaptured = null,
} = {}) {
  if (!doc || !officialStore || !auditStore) {
    throw new Error('TECHDOCS_SCOUT requires inert DOM parser, officialStore, and auditStore.');
  }

  const [initialOfficial, initialAudits] = await Promise.all([
    officialStore.read(),
    auditStore.read(),
  ]);

  const conflictUrls = new Set([
    ...(initialAudits.conflicts || []).map(c => c.url),
    ...(initialOfficial.conflicts || []).map(c => c.url),
  ]);
  const priorAuditDigestsByUrl = new Map();
  for (const row of initialAudits.rows || []) {
    const set = priorAuditDigestsByUrl.get(row.url) || new Set();
    set.add(row.sourceDigest);
    priorAuditDigestsByUrl.set(row.url, set);
    if (set.size > 1) conflictUrls.add(row.url);
  }
  const priorOfficialDigestsByUrl = new Map();
  for (const row of initialOfficial.rows || []) {
    const set = priorOfficialDigestsByUrl.get(row.url) || new Set();
    set.add(row.digest);
    priorOfficialDigestsByUrl.set(row.url, set);
    if (set.size > 1) conflictUrls.add(row.url);
  }

  const agreedUrls = new Set(
    (initialAudits.ready || [])
      .filter(a => a.state === 'PATH_CONTENT_VERSION_AGREE' && !conflictUrls.has(a.url))
      .map(a => a.url)
  );
  const readyDocsByUrl = new Map(
    (initialOfficial.ready || [])
      .filter(d => agreedUrls.has(d.url) && !conflictUrls.has(d.url))
      .map(d => [d.url, d])
  );

  const attemptedFetchUrls = new Set();
  const htmlCacheByUrl = new Map();
  const hubsCrawled = [];
  const admittedDocs = [];
  const quarantinedDocs = [];
  const failedFetches = [];
  const perAuthorScout = [];
  const resolvedAdHocEditions = {};
  const discoveredEditionByProduct = new Map();
  let totalNetworkFetches = 0;
  let skippedCoveredAuthors = 0;
  let workspaceLimitReached = false;

  const shouldStop = () =>
    Boolean(signal?.aborted || isPauseRequested() || workspaceLimitReached);

  async function fetchAuditAndMaybeAdmit(
    rawUrl,
    channel,
    admitToOfficialStore = true,
    { requireHtml = false } = {}
  ) {
    let loc;
    try {
      loc = officialLocator(rawUrl);
    } catch (err) {
      return { status: 'INVALID_LOCATOR', error: err.message };
    }
    if (!productScope.includes(loc.product)) {
      return { status: 'OUT_OF_SCOPE', url: loc.url };
    }
    if (conflictUrls.has(loc.url)) {
      quarantinedDocs.push({
        url: loc.url,
        state: 'CHANGED_SOURCE_REVIEW_REQUIRED',
        visibleEditions: [],
        channel,
      });
      return { status: 'QUARANTINED', url: loc.url, state: 'CHANGED_SOURCE_REVIEW_REQUIRED', html: null };
    }
    if (readyDocsByUrl.has(loc.url)) {
      const cachedHtml = htmlCacheByUrl.get(loc.url) || null;
      if (!requireHtml || cachedHtml) {
        return { status: 'ALREADY_READY', url: loc.url, html: cachedHtml };
      }
      if (shouldStop() || totalNetworkFetches >= maxTotalFetches) {
        return { status: 'BUDGET_OR_ABORT', url: loc.url };
      }
      totalNetworkFetches += 1;
      try {
        const fetched = await fetchOfficialHtml(loc.url, { fetchFn, signal });
        const navAudit = auditVersionLabelHtml(fetched.html, fetched.url, doc);
        if (navAudit.state !== 'PATH_CONTENT_VERSION_AGREE') {
          return { status: 'QUARANTINED', url: loc.url, state: navAudit.state, html: null };
        }
        htmlCacheByUrl.set(fetched.url, fetched.html);
        return { status: 'ALREADY_READY', url: loc.url, html: fetched.html };
      } catch (err) {
        if (signal?.aborted) return { status: 'ABORTED', url: loc.url };
        failedFetches.push({
          url: loc.url,
          channel,
          code: err?.code || 'FETCH_FAILED',
          status: err?.status ?? null,
          error: String(err?.message || 'Scout HTML reload failed').slice(0, 160),
        });
        return { status: 'FETCH_FAILED', url: loc.url };
      }
    }
    if (attemptedFetchUrls.has(loc.url)) {
      return { status: 'ALREADY_ATTEMPTED', url: loc.url, html: htmlCacheByUrl.get(loc.url) || null };
    }
    if (shouldStop() || totalNetworkFetches >= maxTotalFetches) {
      return { status: 'BUDGET_OR_ABORT', url: loc.url };
    }

    attemptedFetchUrls.add(loc.url);
    totalNetworkFetches += 1;
    try {
      const fetched = await fetchOfficialHtml(loc.url, { fetchFn, signal });
      htmlCacheByUrl.set(fetched.url, fetched.html);
      if (!admitToOfficialStore) {
        // Navigation index TOC only (never admitted as evidence): block only on explicit version mismatch!
        const navAudit = auditVersionLabelHtml(fetched.html, fetched.url, doc);
        if (navAudit.state === 'PATH_CONTENT_VERSION_MISMATCH') {
          quarantinedDocs.push({
            url: navAudit.url,
            state: navAudit.state,
            visibleEditions: navAudit.visibleEditions,
            channel,
          });
          return { status: 'QUARANTINED', url: navAudit.url, state: navAudit.state, html: null };
        }
        return { status: 'NAV_INDEX_READ', url: fetched.url, html: fetched.html };
      }
      const intake = await admitOrQuarantineOfficialHtml({
        html: fetched.html,
        url: fetched.url,
        doc,
        auditStore,
        officialStore,
      });
      if (!intake.admitted) {
        if (intake.state === 'CHANGED_SOURCE_REVIEW_REQUIRED') {
          conflictUrls.add(intake.url);
          readyDocsByUrl.delete(intake.url);
          agreedUrls.delete(intake.url);
        }
        quarantinedDocs.push({
          url: intake.url,
          state: intake.state,
          visibleEditions: intake.audit?.visibleEditions || [],
          channel,
        });
        return {
          status: 'QUARANTINED',
          url: intake.url,
          state: intake.state,
          html: intake.state === 'LABEL_NOT_FOUND' ? fetched.html : null,
        };
      }
      const rec = intake.receipt;
      const priorAuditSet = priorAuditDigestsByUrl.get(rec.url) || new Set();
      if (intake.audit?.sourceDigest) priorAuditSet.add(intake.audit.sourceDigest);
      priorAuditDigestsByUrl.set(rec.url, priorAuditSet);
      const priorOffSet = priorOfficialDigestsByUrl.get(rec.url) || new Set();
      priorOffSet.add(rec.digest);
      priorOfficialDigestsByUrl.set(rec.url, priorOffSet);
      readyDocsByUrl.set(rec.url, rec);
      agreedUrls.add(rec.url);
      if (typeof onHtmlCaptured === 'function') {
        try {
          onHtmlCaptured(rec.url, fetched.html);
        } catch {}
      }
      admittedDocs.push({
        url: rec.url,
        product: rec.product,
        edition: rec.edition,
        title: rec.title,
        channel,
      });
      return { status: 'ADMITTED', url: fetched.url, html: fetched.html };
    } catch (err) {
      if (signal?.aborted) return { status: 'ABORTED', url: loc.url };
      const msg = String(err?.message || 'Scout fetch failed').slice(0, 160);
      if (/workspace limit reached/i.test(msg)) {
        workspaceLimitReached = true;
        failedFetches.push({ url: loc.url, channel, code: 'WORKSPACE_LIMIT_REACHED', error: msg });
        return { status: 'WORKSPACE_LIMIT_REACHED', url: loc.url };
      }
      failedFetches.push({
        url: loc.url,
        channel,
        code: err?.code || 'FETCH_FAILED',
        status: err?.status ?? null,
        error: msg,
      });
      return { status: 'FETCH_FAILED', url: loc.url };
    }
  }

  for (const author of authors) {
    if (shouldStop() || totalNetworkFetches >= maxTotalFetches) break;

    let { targets, skipReason } = deriveCandidateScoutTargets(author, productScope);
    if (
      targets.length === 0 &&
      author?.isAdHocQuestion &&
      author?.versionInferredUnverified &&
      author?.productSlug &&
      productScope.includes(author.productSlug)
    ) {
      if (!discoveredEditionByProduct.has(author.productSlug)) {
        if (!shouldStop() && totalNetworkFetches < maxTotalFetches) {
          totalNetworkFetches += 1;
          try {
            const rootRes = await fetchProductRootIndexHtml(author.productSlug, { fetchFn, signal });
            const latestDot = discoverLatestEditionFromProductRootHtml(
              rootRes.html,
              author.productSlug,
              doc
            );
            discoveredEditionByProduct.set(author.productSlug, latestDot);
          } catch (err) {
            if (!signal?.aborted) {
              failedFetches.push({
                url: `https://techdocs.zebra.com/${author.productSlug}/`,
                channel: 'scout-product-root',
                code: err?.code || 'FETCH_FAILED',
                status: err?.status ?? null,
                error: String(err?.message || 'Product-root discovery failed').slice(0, 160),
              });
            }
            discoveredEditionByProduct.set(author.productSlug, null);
          }
        }
      }
      const discoveredEdition = discoveredEditionByProduct.get(author.productSlug);
      if (discoveredEdition) {
        resolvedAdHocEditions[author.sourceUrl] = discoveredEdition;
        const editionSlug = deriveEditionSlug(discoveredEdition);
        if (editionSlug) {
          const canonicalProd = SLUG_TO_CANONICAL_PRODUCT[author.productSlug] || author.productSlug;
          targets = [
            {
              product: author.productSlug,
              editionSlug,
              editionDot: discoveredEdition,
              reportedProduct: canonicalProd,
              reportedVersion: discoveredEdition,
              isExactTwoPartProductAndVersion: false,
              hubUrl: buildEditionHubUrl(author.productSlug, editionSlug),
            },
          ];
          skipReason = null;
        }
      }
    }

    if (targets.length === 0) {
      perAuthorScout.push({
        forumUrl: author.sourceUrl,
        action: 'SKIPPED_NO_ROUTABLE_TARGET',
        reason: skipReason,
      });
      continue;
    }

    const extraTerms = followupTermsByForumUrl?.get(author.sourceUrl) || [];
    const isForcedFollowup = Boolean(followupTermsByForumUrl?.has(author.sourceUrl));
    const queryTerms = extractTechnicalQueryTokens(author, extraTerms);
    const hubUrlSet = new Set(targets.map(t => t.hubUrl));

    // Only treat an author as covered by existing workspace docs when at least one non-hub,
    // non-conflicted, version-agreed doc for (product, edition) also matches the author's topic tokens!
    const existingNonHubTopicMatches = [...readyDocsByUrl.values()].filter(
      d =>
        !hubUrlSet.has(d.url) &&
        targets.some(t => t.product === d.product && t.editionDot === d.edition) &&
        docMatchesAuthorTopic(d, queryTerms)
    );

    if (existingNonHubTopicMatches.length > 0 && !isForcedFollowup && !forceRescout) {
      skippedCoveredAuthors += 1;
      perAuthorScout.push({
        forumUrl: author.sourceUrl,
        action: 'COVERED_BY_EXISTING_WORKSPACE_DOCS',
        existingUrls: existingNonHubTopicMatches.map(d => d.url),
      });
      continue;
    }

    const authorAdmitted = [];
    for (const target of targets) {
      if (shouldStop() || totalNetworkFetches >= maxTotalFetches) break;
      if (authorAdmitted.length >= maxDocsPerCase) break;

      // 1. Fetch & version-audit edition hub (requireHtml: true so follow-up/resume crawls extract links!)
      const hubRes = await fetchAuditAndMaybeAdmit(target.hubUrl, 'scout-hub', true, {
        requireHtml: true,
      });
      hubsCrawled.push({
        hubUrl: target.hubUrl,
        product: target.product,
        edition: target.editionDot,
        status: hubRes.status,
      });

      if (hubRes.status !== 'ADMITTED' && hubRes.status !== 'ALREADY_READY') {
        // Edition hub failed version-label audit or HTTP fetch: do not crawl untrusted/unreachable edition!
        continue;
      }

      const discoveredLinks = new Map();
      if (hubRes.html) {
        for (const [u, anc] of extractSameEditionTechDocsLinks(
          hubRes.html,
          target.hubUrl,
          target.product,
          target.editionSlug,
          doc
        )) {
          discoveredLinks.set(u, anc);
        }
      }

      // Add or enrich direct heuristic same-edition probes
      for (const [probeUrl, probeLabel] of buildDirectHeuristicProbes(
        author,
        target.product,
        target.editionSlug
      )) {
        const existingAnchor = discoveredLinks.get(probeUrl) || '';
        discoveredLinks.set(probeUrl, `${existingAnchor} ${probeLabel}`.trim().slice(0, 240));
      }

      // 2. Expand 1-hop navigation indexes (/guide/, /guide/api/, /api/, /csp/, /mx/, /faq/, /samples/, /tutorial/)
      const qText = `${author.title || ''} ${author.authorQuestion || ''} ${extraTerms.join(' ')}`.toLowerCase();
      const indexCandidates = [...discoveredLinks.keys()]
        .filter(u => /\/(?:guide|guide\/api|api|csp|mx|faq|samples|tutorial)\/$/.test(u))
        .map(u => {
          let prio = 0;
          if (/\/guide\/$/.test(u)) prio += 10;
          if (/\/(?:guide\/)?api\/$/.test(u)) prio += 9;
          if (/\/(?:csp|mx)\/$/.test(u)) prio += 8;
          if (/\/samples\/$/.test(u) && /\b(?:sample|demo|example)\b/.test(qText)) prio += 6;
          if (/\/tutorial\/$/.test(u) && /\b(?:tutorial|project|studio)\b/.test(qText)) prio += 6;
          if (/\/faq\/$/.test(u)) prio += 3;
          return { u, prio };
        })
        .filter(x => x.prio > 0)
        .sort((a, b) => b.prio - a.prio)
        .map(x => x.u);

      for (const idxUrl of indexCandidates.slice(0, 4)) {
        if (shouldStop() || totalNetworkFetches >= maxTotalFetches) break;
        const idxRes = await fetchAuditAndMaybeAdmit(idxUrl, 'scout-index', false);
        if (idxRes.html) {
          for (const [u, anc] of extractSameEditionTechDocsLinks(
            idxRes.html,
            idxUrl,
            target.product,
            target.editionSlug,
            doc
          )) {
            if (!discoveredLinks.has(u) || anc.length > (discoveredLinks.get(u) || '').length) {
              discoveredLinks.set(u, anc);
            }
          }
        }
      }

      // 3. Score candidate leaf pages and fetch top matches
      let ranked = scoreTechDocsCandidateUrls(discoveredLinks, author, {
        product: target.product,
        editionSlug: target.editionSlug,
        hubUrl: target.hubUrl,
        extraTerms,
      }).filter(item => !item.isTopIndex && item.score > 0);

      const visitedCandidateSet = new Set();
      let cursor = 0;
      while (
        cursor < ranked.length &&
        authorAdmitted.length < maxDocsPerCase &&
        !shouldStop() &&
        totalNetworkFetches < maxTotalFetches
      ) {
        const candidate = ranked[cursor++];
        if (visitedCandidateSet.has(candidate.url)) continue;
        visitedCandidateSet.add(candidate.url);

        const wasAlreadyReady = readyDocsByUrl.has(candidate.url);
        if (wasAlreadyReady && !isForcedFollowup) {
          authorAdmitted.push(candidate.url);
          continue;
        }

        const leafRes = await fetchAuditAndMaybeAdmit(candidate.url, 'scout-leaf', true, {
          requireHtml: wasAlreadyReady && isForcedFollowup,
        });
        if (leafRes.status === 'ADMITTED') {
          authorAdmitted.push(candidate.url);
        }
        // Check if this page (or mid-level LABEL_NOT_FOUND directory like /api/simulscan/) exposes deeper child pages
        if (leafRes.html && authorAdmitted.length < maxDocsPerCase) {
          const childLinks = extractSameEditionTechDocsLinks(
            leafRes.html,
            candidate.url,
            target.product,
            target.editionSlug,
            doc
          );
          const subChildren = new Map();
          for (const [cu, canc] of childLinks) {
            if (cu !== candidate.url && cu.startsWith(candidate.url) && !visitedCandidateSet.has(cu)) {
              subChildren.set(cu, canc);
            }
          }
          if (subChildren.size > 0) {
            const subRanked = scoreTechDocsCandidateUrls(subChildren, author, {
              product: target.product,
              editionSlug: target.editionSlug,
              hubUrl: target.hubUrl,
              extraTerms,
            }).filter(x => x.score > 0);
            if (subRanked.length > 0) {
              ranked = [...ranked.slice(0, cursor), ...subRanked, ...ranked.slice(cursor)];
            }
          }
        }
      }
    }

    perAuthorScout.push({
      forumUrl: author.sourceUrl,
      action: isForcedFollowup ? 'FOLLOWUP_SCOUTED' : 'INITIAL_SCOUTED',
      admittedUrls: authorAdmitted,
    });
  }

  return {
    totalNetworkFetches,
    skippedCoveredAuthors,
    workspaceLimitReached,
    hubsCrawled,
    admittedDocs,
    quarantinedDocs,
    failedFetches,
    perAuthorScout,
    resolvedAdHocEditions,
  };
}
