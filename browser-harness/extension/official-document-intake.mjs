import { detectArchiveRedirect } from './archive-detect.mjs';

const PRODUCTS={'datawedge':'datawedge','enterprise-browser':'enterprise browser','emdk-for-android':'emdk for android','emdk-for-xamarin':'emdk for xamarin','stagenow':'stagenow','ehs':'enterprise home screen'};
const PRODUCT_PATTERNS={'datawedge':'datawedge','enterprise-browser':'enterprise\\s+browser','emdk-for-android':'emdk\\s+for\\s+android','emdk-for-xamarin':'emdk\\s+for\\s+(?:maui\\s*\\/\\s*)?xamarin','stagenow':'stagenow','ehs':'(?:enterprise\\s+home\\s+screen|zebra\\s+ehs|ehs)'};
const EXACT=/^https:\/\/techdocs\.zebra\.com\/(datawedge|enterprise-browser|emdk-for-android|emdk-for-xamarin|stagenow|ehs)\/(\d+(?:-\d+){1,3})(?:\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+)?\/?$/;
export const EDITION_MARKER_MISSING_ERROR = 'Exact edition marker not found in page content';
export const ARCHIVE_EMPTY_STUB_ERROR = 'Archived page redirects away without content';
export const INTAKE_META_SOURCE_VALUES = Object.freeze(['BODY', 'HEADER_DROPDOWN_SUBSTANTIVE_PAGE']);

export function officialLocator(input){const m=typeof input==='string'&&EXACT.exec(input);if(!m)throw Error('Exact edition-bound official TechDocs source required');return {url:input.replace(/\/$/,'')+'/',product:m[1],edition:m[2].replaceAll('-','.')} }

export function isZebraTechDocsHost(input) {
  if (typeof input !== 'string' || !input.trim()) return false;
  try {
    const parsed = new URL(input.split('#')[0].trim());
    return parsed.protocol === 'https:' && parsed.hostname === 'techdocs.zebra.com';
  } catch {
    return false;
  }
}

export function universalDocumentLocator(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 1500) {
    throw Error('Valid public https:// documentation URL required');
  }
  const clean = input.split('#')[0].trim();
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw Error('Invalid documentation URL');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw Error('Only clean https:// documentation URLs without embedded credentials are accepted');
  }
  const verMatch = parsed.pathname.match(/\/v?(\d+(?:[.-]\d+){0,2})(?:\/|$)/i);
  const edition = verMatch ? verMatch[1].replaceAll('-', '.') : parsed.hostname;
  return {
    url: parsed.href,
    product: 'custom-docs',
    domain: parsed.hostname,
    edition,
    isUniversalCustomDoc: true,
  };
}
const trim=s=>String(s??'').replace(/:\s*Click to enlarge;\s*ESC to exit\.?/gi,'').replace(/Click to enlarge;\s*ESC to exit\.?/gi,'').replace(/\s+/g,' ').trim();

export async function computeIntakeMetaDigest(coreDigest, intakeMeta) {
  const payload = JSON.stringify({
    digest: coreDigest,
    editionMarkerSource: intakeMeta.editionMarkerSource,
    archiveRedirectNotice: intakeMeta.archiveRedirectNotice,
    archiveTargetDomain: intakeMeta.archiveTargetDomain,
  });
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload)))]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}

function textWithBrSpaces(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.textContent ?? '';
  if (node.nodeType !== 1) return '';
  if (node.tagName === 'BR') return ' ';
  const kids = node.childNodes ? [...node.childNodes] : [];
  return kids.map(textWithBrSpaces).join('');
}

function extractTableRowText(trEl) {
  const cells = [...trEl.querySelectorAll('th,td')].filter((c) => c.closest('tr') === trEl);
  const raw =
    cells.length > 0
      ? cells
          .map((c) => textWithBrSpaces(c).replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .join(' ')
      : textWithBrSpaces(trEl);
  return raw.replace(/\s+/g, ' ').trim();
}

export function captureOfficialDocumentWithMeta(html, input, doc = globalThis.document) {
  const loc = officialLocator(input);
  if (typeof html !== 'string' || html.length > 1500000 || !doc) {
    throw Error('Invalid bounded official HTML');
  }
  const arch = detectArchiveRedirect(html);
  if (arch.archiveKind === 'ARCHIVE_EMPTY_STUB') {
    throw Error(ARCHIVE_EMPTY_STUB_ERROR);
  }
  const t = doc.createElement('template');
  t.innerHTML = html;
  const title = trim(t.content.querySelector('title')?.textContent);
  if (!title || title.length > 500) throw Error('Official document title missing');
  const visible = (e) =>
    !e.closest(
      'nav,header,footer,aside,script,style,noscript,template,[hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"]'
    );
  const nodes = [...t.content.querySelectorAll('h1,h2,h3,h4,p,pre,li,tr')].filter(visible);
  const label = PRODUCTS[loc.product];
  const expected = label + ' ' + loc.edition;
  const labels = [
    ...new Set(
      nodes
        .map((e) => trim(e.textContent).toLowerCase().replace(/\s*[-–]\s*/g, ' '))
        .filter((s) => s === expected)
    ),
  ];

  let editionMarkerSource = 'BODY';
  if (labels.length > 1) {
    throw Error(EDITION_MARKER_MISSING_ERROR);
  }
  if (labels.length === 0) {
    const editionRe = new RegExp(
      '^(?:techdocs\\s+)?' + PRODUCT_PATTERNS[loc.product] + '\\s*(?:[-–]\\s*)?(\\d+(?:\\.\\d+){1,3})$',
      'i'
    );
    const bodyObserved = [];
    for (const node of nodes) {
      if (/^(?:PRE|LI|TR)$/i.test(node.tagName)) continue;
      const text = trim(node.textContent);
      if (/^H[1-3]$/i.test(node.tagName) && /^version\s+history\b/i.test(text)) break;
      if (text.length > 0 && text.length < 100) {
        const em = text.match(editionRe);
        if (em?.[1] && !bodyObserved.includes(em[1])) bodyObserved.push(em[1]);
      }
    }
    const bodyConflictFree =
      bodyObserved.length === 0 || (bodyObserved.length === 1 && bodyObserved[0] === loc.edition);

    const excludeChrome = (e) =>
      !e.closest(
        '.dropdown-menu,ul.dropdown-menu,footer,script,style,noscript,template,[hidden],[aria-hidden="true"]'
      );
    const dropdownToggles = [...t.content.querySelectorAll('header button.dropdown-toggle')].filter(
      excludeChrome
    );
    const candidateHeaderNodes = dropdownToggles.length
      ? dropdownToggles
      : [...t.content.querySelectorAll('nav a, nav button, nav span, nav div')].filter(excludeChrome);
    const headerObserved = [
      ...new Set(
        candidateHeaderNodes
          .map((e) => trim(e.textContent))
          .filter((s) => s.length > 0 && s.length < 100)
          .map((s) => s.match(editionRe)?.[1])
          .filter(Boolean)
      ),
    ];
    const headerMatches = headerObserved.length === 1 && headerObserved[0] === loc.edition;

    const proseLen = nodes
      .filter((e) => /^(?:P|H[1-4])$/i.test(e.tagName))
      .reduce((sum, e) => sum + trim(e.textContent).length, 0);
    const substantivePage = proseLen >= 400 || arch.visibleBodyTextLen >= 1200;

    if (
      bodyConflictFree &&
      headerMatches &&
      arch.archiveKind !== 'ARCHIVE_EMPTY_STUB' &&
      substantivePage
    ) {
      editionMarkerSource = 'HEADER_DROPDOWN_SUBSTANTIVE_PAGE';
    } else {
      throw Error(EDITION_MARKER_MISSING_ERROR);
    }
  }

  if (nodes.length > 5000) throw Error('Too many document text blocks');
  const blocks = nodes
    .filter(
      (e) =>
        !(e.tagName === 'LI' && e.querySelector('p,pre,li')) &&
        !(e.tagName === 'TR' && e.querySelector('p,pre,li,tr'))
    )
    .map((e) => ({
      tag: e.tagName,
      anchor: /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/.test(e.id) ? e.id : null,
      text: e.tagName === 'TR' ? extractTableRowText(e) : (e.textContent ?? ''),
    }))
    .filter((b) => !(b.tag === 'TR' && !b.text));
  const size = blocks.reduce((n, b) => n + b.text.length, 0);
  if (!blocks.length || size > 1000000 || blocks.some((b) => b.text.length > 150000)) {
    throw Error('Official text blocks exceed local bound or missing');
  }
  const body = {
    ...loc,
    title,
    editionMarker: expected,
    blocks,
    provenance: 'VERSION_LABELLED_PUBLIC_HTML_TEXT_SNAPSHOT_NOT_RUNTIME_PROOF',
  };
  const intakeMeta = {
    editionMarkerSource,
    archiveRedirectNotice: arch.archiveKind === 'ARCHIVE_REDIRECT_WITH_CONTENT',
    archiveTargetDomain: arch.archiveTargetDomain,
  };
  return { body, intakeMeta };
}

export function captureOfficialDocument(html, input, doc = globalThis.document) {
  return captureOfficialDocumentWithMeta(html, input, doc).body;
}

export async function receiptForOfficialHtml(html, url, doc = globalThis.document) {
  const { body, intakeMeta } = captureOfficialDocumentWithMeta(html, url, doc);
  const digest = [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(body)))
    ),
  ]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
  const intakeMetaDigest = await computeIntakeMetaDigest(digest, intakeMeta);
  return {
    ...body,
    digest,
    intakeMeta,
    intakeMetaDigest,
    capturedAt: new Date().toISOString(),
  };
}

export function captureUniversalDocumentWithMeta(html, input, doc = globalThis.document) {
  const loc = universalDocumentLocator(input);
  if (typeof html !== 'string' || html.length > 1500000 || !doc) {
    throw Error('Invalid bounded documentation HTML');
  }
  const t = doc.createElement('template');
  t.innerHTML = html;
  const rawTitle = trim(t.content.querySelector('title')?.textContent);
  const firstH1 = trim(t.content.querySelector('h1')?.textContent);
  const title = (rawTitle || firstH1 || loc.domain).slice(0, 500);
  const visible = (e) =>
    !e.closest(
      'nav,header,footer,aside,script,style,noscript,template,[hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"]'
    );
  const mainContainer = t.content.querySelector('main, article, [role="main"]');
  let nodes = mainContainer
    ? [...mainContainer.querySelectorAll('h1,h2,h3,h4,p,pre,li,tr')].filter(visible)
    : [];
  if (nodes.length < 2) {
    nodes = [...t.content.querySelectorAll('h1,h2,h3,h4,p,pre,li,tr')].filter(visible);
  }
  if (!nodes.length) {
    const plain = trim(t.content.textContent);
    if (!plain) throw Error('Documentation page text missing');
    nodes = [{ tagName: 'P', id: '', textContent: plain, querySelector: () => null }];
  }
  if (nodes.length > 5000) nodes = nodes.slice(0, 5000);
  const blocks = nodes
    .filter(
      (e) =>
        !(e.tagName === 'LI' && typeof e.querySelector === 'function' && e.querySelector('p,pre,li')) &&
        !(e.tagName === 'TR' && typeof e.querySelector === 'function' && e.querySelector('p,pre,li,tr'))
    )
    .map((e) => ({
      tag: e.tagName,
      anchor: /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/.test(e.id || '') ? e.id : null,
      text: e.tagName === 'TR' ? extractTableRowText(e) : (e.textContent ?? ''),
    }))
    .filter((b) => String(b.text || '').trim().length > 0);
  const size = blocks.reduce((n, b) => n + b.text.length, 0);
  if (!blocks.length || size > 1000000 || blocks.some((b) => b.text.length > 150000)) {
    throw Error('Documentation text blocks exceed local bound or missing');
  }
  const body = {
    url: loc.url,
    product: loc.product,
    domain: loc.domain,
    edition: loc.edition,
    isUniversalCustomDoc: true,
    title,
    editionMarker: `${loc.domain} ${loc.edition}`,
    blocks,
    provenance: 'UNIVERSAL_PUBLIC_HTML_TEXT_SNAPSHOT_NOT_RUNTIME_PROOF',
  };
  const intakeMeta = {
    editionMarkerSource: 'BODY',
    archiveRedirectNotice: false,
    archiveTargetDomain: null,
  };
  return { body, intakeMeta };
}

export async function receiptForUniversalHtml(html, url, doc = globalThis.document) {
  const { body, intakeMeta } = captureUniversalDocumentWithMeta(html, url, doc);
  const digest = [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(body)))
    ),
  ]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
  const intakeMetaDigest = await computeIntakeMetaDigest(digest, intakeMeta);
  return {
    ...body,
    digest,
    intakeMeta,
    intakeMetaDigest,
    capturedAt: new Date().toISOString(),
  };
}

export async function admitOrQuarantineOfficialHtml({
  html,
  url,
  doc = globalThis.document,
  auditStore,
  officialStore,
  allowUniversalHttps = false,
}) {
  if (allowUniversalHttps && !isZebraTechDocsHost(url)) {
    const receipt = await receiptForUniversalHtml(html, url, doc);
    return {
      admitted: true,
      admittedAsAnswerEvidence: true,
      isUniversalCustomDoc: true,
      archiveRedirectNotice: false,
      state: 'UNIVERSAL_PUBLIC_DOC_ADMITTED',
      url: receipt.url,
      audit: {
        url: receipt.url,
        state: 'UNIVERSAL_PUBLIC_DOC_ADMITTED',
        archiveKind: 'NONE',
      },
      receipt,
      message: `Captured public documentation page: ${receipt.title} (${receipt.domain})`,
    };
  }
  const cleanUrl = officialLocator(url).url;
  const audit = await auditStore.append(html, cleanUrl, doc);
  const audSnapshot = await auditStore.read();
  if ((audSnapshot.conflicts || []).some((c) => c.url === audit.url)) {
    const state = 'CHANGED_SOURCE_REVIEW_REQUIRED';
    return {
      admitted: false,
      admittedAsAnswerEvidence: false,
      state,
      url: audit.url,
      audit,
      receipt: null,
      message: `Quarantined ${audit.url}: version audit returned ${state} (excluded from answer evidence).`,
    };
  }
  if (audit.archiveKind === 'ARCHIVE_EMPTY_STUB') {
    const state = 'ARCHIVE_REDIRECT_STUB';
    return {
      admitted: false,
      admittedAsAnswerEvidence: false,
      state,
      url: audit.url,
      audit,
      receipt: null,
      message: `Quarantined ${audit.url}: page redirects to the TechDocs archive without readable content (excluded from answer evidence).`,
    };
  }
  if (audit.state !== 'PATH_CONTENT_VERSION_AGREE') {
    return {
      admitted: false,
      admittedAsAnswerEvidence: false,
      state: audit.state,
      url: audit.url,
      audit,
      receipt: null,
      message: `Quarantined ${audit.url}: version audit returned ${audit.state} (excluded from answer evidence).`,
    };
  }
  try {
    const receipt = await officialStore.append(html, cleanUrl, doc);
    const offSnapshot = await officialStore.read();
    if ((offSnapshot.conflicts || []).some((c) => c.url === receipt.url)) {
      const state = 'CHANGED_SOURCE_REVIEW_REQUIRED';
      return {
        admitted: false,
        admittedAsAnswerEvidence: false,
        state,
        url: receipt.url,
        audit,
        receipt: null,
        message: `Quarantined ${receipt.url}: version audit returned ${state} (excluded from answer evidence).`,
      };
    }
    const isArchiveWithContent = audit.archiveKind === 'ARCHIVE_REDIRECT_WITH_CONTENT';
    return {
      admitted: true,
      admittedAsAnswerEvidence: true,
      archiveRedirectNotice: isArchiveWithContent,
      state: 'PATH_CONTENT_VERSION_AGREE',
      url: receipt.url,
      audit,
      receipt,
      message: isArchiveWithContent
        ? `Captured exact-edition TechDocs (archive redirect with readable content): ${receipt.title} (${receipt.edition})`
        : `Captured exact-edition TechDocs: ${receipt.title} (${receipt.edition})`,
    };
  } catch (err) {
    const errMsg = String(err?.message || '');
    if (errMsg === ARCHIVE_EMPTY_STUB_ERROR) {
      const state = 'ARCHIVE_REDIRECT_STUB';
      return {
        admitted: false,
        state,
        url: audit.url,
        audit,
        receipt: null,
        message: `Quarantined ${audit.url}: page redirects to the TechDocs archive without readable content (excluded from answer evidence).`,
      };
    }
    if (errMsg === EDITION_MARKER_MISSING_ERROR) {
      const state = 'BODY_EDITION_MARKER_MISSING';
      return {
        admitted: false,
        state,
        url: audit.url,
        audit,
        receipt: null,
        message: `Quarantined ${audit.url}: version audit returned ${state} (excluded from answer evidence).`,
      };
    }
    throw err;
  }
}

function makeIntakeError(message, code, status = null) {
  const err = new Error(message);
  if (code) err.code = code;
  if (status !== null) err.status = status;
  return err;
}

function validateRedirectHopUrl(rawLocation, currentUrl, initialLoc) {
  if (typeof rawLocation !== 'string' || !rawLocation.trim()) {
    throw makeIntakeError('Official source redirect missing Location header', 'REDIRECT_MISSING_LOCATION');
  }
  const trimmed = rawLocation.trim();
  if (/(?:^|\/)\.\.(?:\/|$)/.test(trimmed) || /%2e%2e/i.test(trimmed)) {
    throw makeIntakeError('Official source redirect contains invalid path traversal', 'EDITION_REDIRECT_REJECTED');
  }
  let resolved;
  try {
    resolved = new URL(trimmed, currentUrl);
  } catch {
    throw makeIntakeError('Official source redirect URL is malformed', 'EDITION_REDIRECT_REJECTED');
  }
  if (
    resolved.protocol !== 'https:' ||
    resolved.hostname !== 'techdocs.zebra.com' ||
    resolved.username ||
    resolved.password ||
    resolved.port ||
    resolved.search ||
    resolved.hash ||
    /(?:^|\/)\.\.(?:\/|$)/.test(resolved.pathname)
  ) {
    throw makeIntakeError(
      `Official source redirected to disallowed target (${resolved.origin}${resolved.pathname})`,
      'EDITION_REDIRECT_REJECTED'
    );
  }
  let nextLoc;
  try {
    nextLoc = officialLocator(resolved.href);
  } catch {
    throw makeIntakeError(
      `Official source redirected outside exact-edition TechDocs path (${resolved.href})`,
      'EDITION_REDIRECT_REJECTED'
    );
  }
  if (nextLoc.product !== initialLoc.product || nextLoc.edition !== initialLoc.edition) {
    throw makeIntakeError(
      `Official source redirected from ${initialLoc.product}/${initialLoc.edition} to ${nextLoc.product}/${nextLoc.edition}`,
      'EDITION_REDIRECT_REJECTED'
    );
  }
  return nextLoc.url;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECT_HOPS = 3;

export async function fetchOfficialHtml(input, { fetchFn = globalThis.fetch, signal } = {}) {
  const initialLoc = officialLocator(input);
  let currentUrl = initialLoc.url;
  let r = null;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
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
      throw makeIntakeError(
        'Browser blocked an opaque redirect for official TechDocs; grant site access or capture the active tab.',
        'OPAQUE_REDIRECT_REJECTED',
        r.status || 0
      );
    }
    if (REDIRECT_STATUSES.has(r.status)) {
      if (hop >= MAX_REDIRECT_HOPS) {
        throw makeIntakeError('Official source exceeded max redirect hops (3)', 'REDIRECT_LIMIT_EXCEEDED', r.status);
      }
      const locHeader = r.headers?.get?.('location') ?? r.headers?.get?.('Location') ?? '';
      currentUrl = validateRedirectHopUrl(locHeader, currentUrl, initialLoc);
      continue;
    }
    break;
  }

  if (!r || !r.ok) {
    throw makeIntakeError(
      `Official source request unavailable${r?.status ? ` (HTTP ${r.status})` : ''}`,
      'HTTP_ERROR',
      r?.status ?? null
    );
  }
  if (r.redirected === true && !r.url) {
    throw makeIntakeError('Official source redirected without target URL', 'OPAQUE_REDIRECT_REJECTED', r.status);
  }
  if (r.url) {
    let finalLoc;
    try {
      finalLoc = officialLocator(r.url);
    } catch {
      throw makeIntakeError(
        `Official source returned unexpected final URL (${r.url})`,
        'EDITION_REDIRECT_REJECTED',
        r.status
      );
    }
    if (
      finalLoc.product !== initialLoc.product ||
      finalLoc.edition !== initialLoc.edition ||
      finalLoc.url !== currentUrl
    ) {
      throw makeIntakeError(
        `Official source resolved to mismatched edition or URL (${r.url})`,
        'EDITION_REDIRECT_REJECTED',
        r.status
      );
    }
    currentUrl = finalLoc.url;
  }
  if (!/^text\/html\b/i.test(r.headers.get('content-type') || '')) {
    throw makeIntakeError('Source response is not HTML', 'INVALID_CONTENT_TYPE', r.status);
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
        throw makeIntakeError('Source too large', 'RESPONSE_TOO_LARGE', r.status);
      }
      html += dec.decode(x.value, { stream: true });
    }
    html += dec.decode();
  } finally {
    reader.releaseLock();
  }
  return { url: currentUrl, html };
}
