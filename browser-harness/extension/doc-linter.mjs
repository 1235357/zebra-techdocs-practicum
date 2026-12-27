// Zero-key deterministic 10-rule guide checker for Zebra TechDocs Assistant.
// Pure ES module: zero DOM globals required, zero network calls, zero external packages,
// zero model key needed. Safe in browser popups, side panels, workers, and Node unit tests.

import { detectArchiveRedirect, stripBalancedElements } from './archive-detect.mjs';

export const LINT_RULES_VERSION = '1.2.0';

export const ALL_RULE_IDS = Object.freeze([
  'symbol-name-mismatch',
  'edition-banner-mismatch',
  'git-merge-conflict-marker',
  'unpinned-latest-link',
  'direction-field-conflict',
  'copy-pasted-return-mismatch',
  'stale-older-edition-link',
  'archive-redirect-stub',
  'type-declaration-mismatch',
  'broken-internal-anchor',
]);

const HTML_OR_URL_ONLY_RULES = Object.freeze([
  'edition-banner-mismatch',
  'git-merge-conflict-marker',
  'unpinned-latest-link',
  'stale-older-edition-link',
  'archive-redirect-stub',
  'broken-internal-anchor',
]);

const CHROME_TAGS = Object.freeze(['header', 'nav', 'footer', 'aside', 'noscript', 'template']);

const BLOCK_BOUNDARY_RE = /<\/?(?:p|div|li|tr|td|th|br|hr|h[1-6]|section|article|header|footer|pre|blockquote|ul|ol|table|thead|tbody|dt|dd)\b[^>]*>/gi;

const EDITION_BANNER_RE =
  /\b(?:StageNow|DataWedge|Enterprise\s+Browser|Enterprise\s+Home\s+Screen|EHS|EMDK(?:\s+for\s+(?:Android|Xamarin|MAUI|\.NET))?)\s+v?(\d+)\.(\d+)(?:\.\d+)*\b/i;

const BARE_EDITION_RE = /^\s*v?(\d+)\.(\d+)(?:\.\d+)*\s*$/i;

const URL_EDITION_RE = /\/(\d+)-(\d+)(?:\/|$)/;
const URL_PRODUCT_RE = /^https:\/\/techdocs\.zebra\.com\/([a-z0-9-]+)\//i;
const URL_LATEST_PAGE_RE = /^https:\/\/techdocs\.zebra\.com\/([a-z0-9-]+)\/latest(?:\/|$)/i;
const URL_VERSIONED_PAGE_RE = /^https:\/\/techdocs\.zebra\.com\/([a-z0-9-]+)\/(\d+)-(\d+)(?:\/|$)/i;
const URL_EOL_SKIP_RE = /migrat|upgrad|release|history|about/i;

const SYMBOL_RE = /\bcom\.symbol\.([a-z0-9_.]+)\.([A-Z][A-Z0-9_]*)\b/g;

const DIRECTION_TARGET_GLOBAL_RE =
  /(?:\b(?:Target|Destination|Remote)\s+(?:URI|Path|Folder|URL)\b|#target-uri\b)[\s\S]{0,360}(?:\bfrom\s+the\s+device\s+to\s+(?:a\s+|the\s+)?(?:remote\s+)?(?:server|host|computer|system)\b|\bfile\s+action\s+is\s+["'“”]?upload\s+file(?:\(s\)|s)?["'“”]?|\bupload(?:ing|ed|s)?\s+(?:the\s+|a\s+)?file(?:\(s\)|s)?\b|\bto\s+a\s+remote\s+(?:server|host|computer|system|destination)\b)/gi;

const SOURCE_RULE_GLOBAL_RE =
  /\b(?:(?:parm\s+)?value\s+input\s+rules?|input\s+rules?)\s*[:\-–]?\s*[^.]{0,120}\b(?:uri|path)\s+of\s+the\s+source\s+file\b|\bstring\s+containing\s+the\s+(?:uri|path)\s+of\s+the\s+source\s+file\b/gi;

const SOURCE_PARAM_ROW_RE =
  /\bSource\s+(?:URI|Path|File(?:\s+Spec)?|Folder|URL)\b/i;

const TARGET_PARAM_ROW_RE =
  /(?:\b(?:Target|Destination|Remote)\s+(?:URI|Path|Folder|URL)\b|#target-uri\b)/i;

const CONTRAST_CLAUSE_RE =
  /\b(?:contrast\s+with|instead\s+of|unlike|whereas|compared\s+to)\b/i;

const MIGRATION_TITLE_RE =
  /\bmigrat(?:e|ing|ion)\b.*\bfrom\b.*\bto\b|\bupgrad(?:e|ing)\s+from\b/i;

const COPY_PASTE_RETURN_RE =
  /Return\s+Values[\s\S]{0,200}Returns\s+(?:a\s+)?String\s+of\s+the\s+name\s+of\s+the\s+active\s+DataWedge\s+Profile[\s\S]{0,240}EXTRA\s+NAME\s*[:\s]+["']?com\.symbol\.datawedge\.api\.([A-Z0-9_]+)/gi;

const EOL_CONTEXT_GUARD_RE =
  /(?:support(?:ed)?\s+terminated|legacy|older\s+version|deprecated|removed\s+in|to\s+target|android\s+[4-9]|nougat|oreo|marshmallow|lollipop|kitkat|migrat|upgrad|release\s+note|version\s+history|prior\s+to|before\s+version)/i;

const TYPE_PROSE_SCALAR_RE =
  /\bas\s+a\s+(string|boolean|integer)\s+(?:extra|value)\b[\s\S]{0,260}?EXTRA\s+TYPE\s*[:\s]*\[?(Bundle|String\s+Array|Array|Object)\]?/gi;

const TYPE_PROSE_BUNDLE_RE =
  /\bas\s+a\s+(bundle)\b[\s\S]{0,260}?EXTRA\s+TYPE\s*[:\s]*\[?(String(?!\s+Array\b)|Boolean|Integer)\]?/gi;

const EXTRA_DECL_RE =
  /EXTRA\s+NAME\s*[:\s]+["']?([a-z0-9_.]+)["']?[\s\S]{0,120}?EXTRA\s+TYPE\s*[:\s]*\[?(Bundle|String(?!\s+Array\b)|Integer|Boolean)\]?/gi;

const GET_EXTRA_CALL_RE =
  /\b(get(?:String|Bundle|Int|Boolean|StringArray|ParcelableArrayList)Extra)\s*\(\s*["']([^"']+)["']/g;

const EXPECTED_GETTERS = Object.freeze({
  string: Object.freeze(['getStringExtra']),
  bundle: Object.freeze(['getBundleExtra']),
  integer: Object.freeze(['getIntExtra']),
  boolean: Object.freeze(['getBooleanExtra']),
});

const DIRECTION_WINDOW_MAX_CHARS = 600;
const MAX_UNPINNED_MEDIUM_LINKS = 10;

function decodeHtmlEntities(raw) {
  return String(raw || '')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    })
    .replace(/&amp;/gi, '&');
}

const CONFLICT_START_SENTINEL = '\uE002CONFLICT_START\uE003';
const CONFLICT_END_SENTINEL = '\uE002CONFLICT_END\uE003';

function extractRenderedConflictText(rawHtml, fullBody) {
  const raw = String(rawHtml || '');
  if (!raw.trim()) {
    return String(fullBody || '');
  }
  let scrubbed = stripNonVisibleMarkup(raw);
  scrubbed = stripBalancedElements(scrubbed, ['template', 'pre', 'code']);
  const bodyMatch = scrubbed.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const scopeHtml = bodyMatch ? bodyMatch[1] : scrubbed;
  const protectedHtml = scopeHtml
    .replace(/(?:&lt;){7}|(?<!<)<{7}(?!<)/gi, CONFLICT_START_SENTINEL)
    .replace(/(?:&gt;){7}|(?<!>)>{7}(?!>)/gi, CONFLICT_END_SENTINEL);
  return stripTagsPreservingInlineTokens(protectedHtml)
    .replaceAll(CONFLICT_START_SENTINEL, '<<<<<<<')
    .replaceAll(CONFLICT_END_SENTINEL, '>>>>>>>');
}

function stripNonVisibleMarkup(rawHtml) {
  return String(rawHtml || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

function stripTagsPreservingInlineTokens(rawFragment) {
  const withBreaks = String(rawFragment || '').replace(BLOCK_BOUNDARY_RE, '\n');
  const noTags = withBreaks.replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(noTags)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeWhitespace(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeTagStyleAttrs(rawHtml) {
  return String(rawHtml || '').replace(
    /<([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[^<>]*?)?)(\/?)>/g,
    (_full, tagName, attrs, selfClose) => {
      const cleaned = attrs.replace(
        /(^|\s+)style\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>/]+)/gi,
        (_m, lead) => lead || ' '
      );
      return `<${tagName}${cleaned}${selfClose}>`;
    }
  );
}

function extractUrlEdition(url) {
  const m = String(url || '').match(URL_EDITION_RE);
  if (!m) return null;
  return `${m[1]}.${m[2]}`;
}

function extractUrlMajor(url) {
  const m = String(url || '').match(URL_EDITION_RE);
  if (!m) return null;
  return Number(m[1]);
}

function extractEditionFromText(text) {
  const source = normalizeWhitespace(text);
  if (!source) return null;
  const branded = source.match(EDITION_BANNER_RE);
  if (branded) return `${branded[1]}.${branded[2]}`;
  const bare = source.match(BARE_EDITION_RE);
  if (bare) return `${bare[1]}.${bare[2]}`;
  return null;
}

function classifyResultSymbol(name) {
  const upper = String(name || '').toUpperCase();
  if (upper.startsWith('RESULT_') && upper.length > 7) {
    return { name: upper, root: upper.slice(7), form: 'PREFIX' };
  }
  if (upper.endsWith('_RESULT') && upper.length > 7) {
    return { name: upper, root: upper.slice(0, -7), form: 'SUFFIX' };
  }
  return null;
}

function collectResultSymbols(text) {
  const found = new Map();
  const input = String(text || '');
  SYMBOL_RE.lastIndex = 0;
  let match;
  while ((match = SYMBOL_RE.exec(input)) !== null) {
    const pkg = match[1].toLowerCase();
    const info = classifyResultSymbol(match[2]);
    if (info) {
      const fullName = `com.symbol.${pkg}.${info.name}`;
      if (!found.has(fullName)) {
        found.set(fullName, { ...info, pkg, fullName });
      }
    }
  }
  return [...found.values()];
}

function subtractCodeSnippets(bodyText, codeSnippets) {
  let prose = String(bodyText || '');
  for (const rawSnippet of codeSnippets || []) {
    const snippet = String(rawSnippet || '').trim();
    if (!snippet) continue;
    prose = prose.split(snippet).join(' ');
    const normSnippet = normalizeWhitespace(snippet);
    if (normSnippet && normSnippet !== snippet) {
      prose = normalizeWhitespace(prose).split(normSnippet).join(' ');
    }
  }
  return prose;
}

function resolveHref(rawHref, baseUrl) {
  const trimmed = decodeHtmlEntities(rawHref).trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('javascript:')) return null;
  try {
    return baseUrl ? new URL(trimmed, baseUrl).href : trimmed;
  } catch {
    return trimmed;
  }
}

function extractScriptConflictInfo(rawHtml) {
  const raw = String(rawHtml || '');
  if (!raw.trim()) {
    return { count: 0, labels: [], hashes: [], affectsMxJson: false };
  }
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  const lineConflictRe = /^[ \t]*(?<!<)<{7}(?!<)(?:[ \t]+([^\r\n]*)|[ \t]*$)/gm;
  let count = 0;
  let affectsMxJson = false;
  const labels = [];
  const hashes = [];
  let sm;
  while ((sm = scriptRe.exec(raw)) !== null) {
    const body = sm[1] || '';
    lineConflictRe.lastIndex = 0;
    let cm;
    let foundInScript = false;
    while ((cm = lineConflictRe.exec(body)) !== null) {
      foundInScript = true;
      count += 1;
      const lbl = normalizeWhitespace(String(cm[1] || '').split(/\s+/)[0] || '');
      if (lbl && !labels.includes(lbl)) labels.push(lbl);
      const tail = body.slice(cm.index, cm.index + 12000);
      const hash = tail.match(/(?<!>)>{7}(?!>)[ \t]*([0-9a-f]{7,40})\b/i)?.[1]?.slice(0, 8) || '';
      if (hash && !hashes.includes(hash)) hashes.push(hash);
    }
    if (foundInScript && /\bmxJSON\b/i.test(body)) {
      affectsMxJson = true;
    }
  }
  return { count, labels, hashes, affectsMxJson };
}

function extractUsingDomParser(cleanedHtml, url, domParserCtor, archiveCheck) {
  const safeHtml = sanitizeTagStyleAttrs(cleanedHtml);
  const parsed = new domParserCtor().parseFromString(safeHtml, 'text/html');
  const title = normalizeWhitespace(parsed.title || '');
  const h1Text = normalizeWhitespace(parsed.querySelector?.('h1')?.textContent || '');

  const bannerCandidates = [];
  const headerToggle = parsed.querySelector?.('header .dropdown-toggle');
  if (headerToggle?.textContent && !headerToggle.closest?.('.dropdown-menu')) {
    bannerCandidates.push(normalizeWhitespace(headerToggle.textContent));
  }
  const bannerSelectors = [
    '.navbar-text',
    '.page-title',
    '[class*="edition"]',
    '[class*="version-badge"]',
    '[class*="version-banner"]',
  ];
  for (const sel of bannerSelectors) {
    const el = parsed.querySelector?.(sel);
    if (el?.textContent && !el.closest?.('.dropdown-menu')) {
      bannerCandidates.push(normalizeWhitespace(el.textContent));
    }
  }

  let bannerEdition = '';
  for (const candidate of [...bannerCandidates, title, h1Text]) {
    if (extractEditionFromText(candidate)) {
      bannerEdition = candidate;
      break;
    }
  }

  const cloneRoot = parsed.body?.cloneNode?.(true);
  if (cloneRoot) {
    for (const el of
      cloneRoot.querySelectorAll?.('header, nav, footer, aside, noscript, template, script, style') || []) {
      el.remove?.();
    }
  }

  const codeSnippets = [];
  const seenSnippets = new Set();
  for (const pre of [...(parsed.querySelectorAll?.('pre') || [])]) {
    if (pre.closest?.('header, nav, footer, aside, noscript, template')) continue;
    const text = String(pre.textContent || '').trim();
    if (text && !seenSnippets.has(text)) {
      seenSnippets.add(text);
      codeSnippets.push(text);
    }
  }
  for (const code of [...(parsed.querySelectorAll?.('code') || [])]) {
    if (code.closest?.('pre, header, nav, footer, aside, noscript, template')) continue;
    const text = String(code.textContent || '').trim();
    if (text && text.includes('\n') && !seenSnippets.has(text)) {
      seenSnippets.add(text);
      codeSnippets.push(text);
    }
  }

  const links = [];
  const linkRecords = [];
  const seenLinks = new Set();
  for (const a of parsed.querySelectorAll?.('a[href]') || []) {
    if (a.closest?.('header, nav, footer, aside, noscript, template')) continue;
    const resolved = resolveHref(String(a.getAttribute?.('href') || ''), url);
    if (!resolved || seenLinks.has(resolved)) continue;
    seenLinks.add(resolved);
    links.push(resolved);
    const parentText = normalizeWhitespace(a.parentElement?.textContent || a.textContent || '');
    const anchorText = normalizeWhitespace(a.textContent || '');
    const pos = anchorText ? parentText.indexOf(anchorText) : -1;
    const context =
      pos >= 0
        ? parentText.slice(Math.max(0, pos - 140), pos + anchorText.length + 140)
        : parentText.slice(0, 280);
    linkRecords.push({ href: resolved, context });
  }

  const anchors = [];
  const seenAnchors = new Set();
  for (const el of parsed.querySelectorAll?.('[id], a[name]') || []) {
    if (el.closest?.('header, nav, footer, aside, noscript, template')) continue;
    const id = String(el.getAttribute?.('id') || el.getAttribute?.('name') || '').trim();
    if (id && !seenAnchors.has(id)) {
      seenAnchors.add(id);
      anchors.push(id);
    }
  }

  const internalAnchorRefs = [];
  const seenInternalRefs = new Set();
  for (const a of parsed.querySelectorAll?.('a[href^="#"]') || []) {
    if (a.closest?.('header, nav, footer, aside, noscript, template')) continue;
    const rawHref = String(a.getAttribute?.('href') || '').trim();
    if (!rawHref || rawHref === '#' || rawHref.startsWith('#/') || rawHref.startsWith('#!')) continue;
    const frag = rawHref.slice(1).trim();
    if (!frag || frag.toLowerCase() === 'top' || seenInternalRefs.has(frag)) continue;
    seenInternalRefs.add(frag);
    internalAnchorRefs.push(frag);
  }

  if (cloneRoot) {
    for (const el of cloneRoot.querySelectorAll?.('pre') || []) {
      el.remove?.();
    }
  }
  const bodyText = normalizeWhitespace(
    cloneRoot ? cloneRoot.textContent || '' : parsed.body?.textContent || ''
  );

  return {
    url: String(url || '').trim(),
    title,
    bodyText,
    codeSnippets,
    links,
    linkRecords,
    anchors,
    internalAnchorRefs,
    bannerEdition,
    archiveCheck,
    hasHtmlSource: true,
  };
}

function extractUsingRegex(cleanedHtml, url, archiveCheck) {
  const titleMatch = cleanedHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTagsPreservingInlineTokens(titleMatch[1]) : '';

  const h1Match = cleanedHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const h1Text = h1Match ? stripTagsPreservingInlineTokens(h1Match[1]) : '';

  const bannerCandidates = [];
  const dropdownMatch = cleanedHtml.match(
    /<header\b[^>]*>[\s\S]{0,6000}?<button\b[^>]*class=["'][^"']*dropdown-toggle[^"']*["'][^>]*>([\s\S]*?)<\/button>/i
  );
  if (dropdownMatch) bannerCandidates.push(stripTagsPreservingInlineTokens(dropdownMatch[1]));

  const classBannerRe =
    /<[a-z][a-z0-9-]*\b[^>]*class=["'][^"']*(?:navbar-text|page-title|edition|version-badge|version-banner)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z][a-z0-9-]*>/gi;
  let bm;
  while ((bm = classBannerRe.exec(cleanedHtml)) !== null) {
    bannerCandidates.push(stripTagsPreservingInlineTokens(bm[1]));
  }
  bannerCandidates.push(title, h1Text);

  let bannerEdition = '';
  for (const candidate of bannerCandidates) {
    if (extractEditionFromText(candidate)) {
      bannerEdition = candidate;
      break;
    }
  }

  // Strip navigation/header/footer/aside/noscript/template with balanced stack + unclosed-tag fallback.
  const mainHtml = stripBalancedElements(cleanedHtml, CHROME_TAGS);

  const codeSnippets = [];
  const seenSnippets = new Set();
  const bodyWithoutPre = mainHtml.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, inner) => {
    const text = stripTagsPreservingInlineTokens(inner);
    if (text && !seenSnippets.has(text)) {
      seenSnippets.add(text);
      codeSnippets.push(text);
    }
    return ' ';
  });

  const codeTagRe = /<code\b[^>]*>([\s\S]*?)<\/code>/gi;
  let cm;
  while ((cm = codeTagRe.exec(bodyWithoutPre)) !== null) {
    const text = stripTagsPreservingInlineTokens(cm[1]);
    if (text && text.includes('\n') && !seenSnippets.has(text)) {
      seenSnippets.add(text);
      codeSnippets.push(text);
    }
  }

  const links = [];
  const linkRecords = [];
  const seenLinks = new Set();
  const anchorRe = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let lm;
  while ((lm = anchorRe.exec(bodyWithoutPre)) !== null) {
    const resolved = resolveHref(lm[1] ?? lm[2] ?? lm[3] ?? '', url);
    if (!resolved || seenLinks.has(resolved)) continue;
    seenLinks.add(resolved);
    links.push(resolved);
    const startIdx = Math.max(0, (lm.index ?? 0) - 220);
    const endIdx = Math.min(bodyWithoutPre.length, (lm.index ?? 0) + lm[0].length + 220);
    const rawContext = normalizeWhitespace(
      stripTagsPreservingInlineTokens(bodyWithoutPre.slice(startIdx, endIdx))
    );
    const anchorPlain = normalizeWhitespace(stripTagsPreservingInlineTokens(lm[4] || ''));
    const pos = anchorPlain ? rawContext.indexOf(anchorPlain) : -1;
    const context =
      pos >= 0
        ? rawContext.slice(Math.max(0, pos - 140), pos + anchorPlain.length + 140)
        : rawContext.slice(0, 280);
    linkRecords.push({ href: resolved, context });
  }

  const anchors = [];
  const seenAnchors = new Set();
  const idRe = /\b(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let am;
  while ((am = idRe.exec(mainHtml)) !== null) {
    const id = decodeHtmlEntities(am[1] ?? am[2] ?? '').trim();
    if (id && !seenAnchors.has(id)) {
      seenAnchors.add(id);
      anchors.push(id);
    }
  }

  const internalAnchorRefs = [];
  const seenInternalRefs = new Set();
  const hashAnchorRe = /<a\b[^>]*\bhref\s*=\s*(?:"#([^"]*)"|'#([^']*)')/gi;
  let hm;
  while ((hm = hashAnchorRe.exec(bodyWithoutPre)) !== null) {
    const frag = decodeHtmlEntities(hm[1] ?? hm[2] ?? '').trim();
    if (!frag || frag.startsWith('/') || frag.startsWith('!') || frag.toLowerCase() === 'top') continue;
    if (seenInternalRefs.has(frag)) continue;
    seenInternalRefs.add(frag);
    internalAnchorRefs.push(frag);
  }

  const bodyMatch = bodyWithoutPre.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const bodySource = bodyMatch ? bodyMatch[1] : bodyWithoutPre;
  const bodyText = normalizeWhitespace(stripTagsPreservingInlineTokens(bodySource));

  return {
    url: String(url || '').trim(),
    title,
    bodyText,
    codeSnippets,
    links,
    linkRecords,
    anchors,
    internalAnchorRefs,
    bannerEdition,
    archiveCheck,
    hasHtmlSource: true,
  };
}

export function extractLintInputFromHtml(html, url = '', docOrOptions = {}) {
  const rawHtml = String(html || '');
  const archiveCheck = detectArchiveRedirect(rawHtml);
  const cleanedHtml = stripNonVisibleMarkup(rawHtml);
  const parserDoc =
    docOrOptions && typeof docOrOptions.createElement === 'function'
      ? docOrOptions
      : docOrOptions?.doc || null;
  const domParserCtor =
    typeof parserDoc?.defaultView?.DOMParser === 'function'
      ? parserDoc.defaultView.DOMParser
      : null;

  const extracted = domParserCtor
    ? extractUsingDomParser(cleanedHtml, url, domParserCtor, archiveCheck)
    : extractUsingRegex(cleanedHtml, url, archiveCheck);
  return { ...extracted, rawHtml: String(html || '') };
}

export function lintOfficialGuideText({
  url = '',
  title = '',
  bodyText = '',
  codeSnippets = [],
  links = [],
  linkRecords = null,
  anchors = [],
  internalAnchorRefs = [],
  bannerEdition = '',
  archiveCheck = null,
  hasHtmlSource = false,
  rawHtml = '',
} = {}) {
  const cleanUrl = String(url || '').trim();
  const cleanTitle = normalizeWhitespace(title);
  const cleanBanner = normalizeWhitespace(bannerEdition);
  const snippets = Array.isArray(codeSnippets)
    ? codeSnippets.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const linkList = Array.isArray(links)
    ? links.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const effectiveLinkRecords = Array.isArray(linkRecords)
    ? linkRecords
        .map((r) => ({
          href: String(r?.href || '').trim(),
          context: normalizeWhitespace(r?.context || ''),
        }))
        .filter((r) => r.href)
    : linkList.map((href) => ({ href, context: '' }));

  const hasStructuredContext = Boolean(
    hasHtmlSource ||
      cleanUrl ||
      cleanBanner ||
      archiveCheck ||
      linkList.length ||
      effectiveLinkRecords.length
  );
  const skippedChecks = hasStructuredContext ? [] : [...HTML_OR_URL_ONLY_RULES];
  const applicableChecks = hasStructuredContext
    ? [...ALL_RULE_IDS]
    : ALL_RULE_IDS.filter((id) => !skippedChecks.includes(id));

  const fullBody = normalizeWhitespace(bodyText);
  const proseOnly = subtractCodeSnippets(fullBody, snippets);
  const codeText = snippets.join('\n');

  const findings = [];
  const ruleCounts = new Map();
  const pushFinding = (ruleId, severity, titleText, detail, verbatimEvidence, suggestedAction) => {
    const nextIdx = (ruleCounts.get(ruleId) || 0) + 1;
    ruleCounts.set(ruleId, nextIdx);
    findings.push({
      id: `lint:${ruleId}:${nextIdx}`,
      ruleId,
      severity,
      title: titleText,
      detail,
      verbatimEvidence: normalizeWhitespace(verbatimEvidence).slice(0, 320),
      suggestedAction,
    });
  };

  // Rule 1: symbol-name-mismatch (HIGH) — prefix/suffix inversion across com.symbol.<pkg>.*
  const proseSymbols = collectResultSymbols(proseOnly);
  const codeSymbols = collectResultSymbols(codeText);
  const seenPairs = new Set();
  for (const ps of proseSymbols) {
    for (const cs of codeSymbols) {
      if (ps.pkg === cs.pkg && ps.root === cs.root && ps.name !== cs.name && ps.form !== cs.form) {
        const pairKey = [ps.fullName, cs.fullName].sort().join('|');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        pushFinding(
          'symbol-name-mismatch',
          'HIGH',
          'Return key name disagrees between guide text and code sample',
          `The guide text lists "${ps.fullName}" while a code sample reads "${cs.fullName}". Developers who follow the text may miss the returned bundle.`,
          `Guide text: "${ps.fullName}" vs code sample: "${cs.fullName}"`,
          'Confirm which key this product version sends at runtime, then update both the Return Values text and every code sample to use the exact same name.'
        );
      }
    }
  }

  // Rule 2: edition-banner-mismatch (HIGH)
  const urlEdition = extractUrlEdition(cleanUrl);
  const urlProduct = cleanUrl.match(URL_PRODUCT_RE)?.[1]?.toLowerCase() || '';
  const visibleEditionSource = cleanBanner || cleanTitle;
  const isMigrationHeading =
    MIGRATION_TITLE_RE.test(visibleEditionSource) || MIGRATION_TITLE_RE.test(cleanTitle);
  const headingEdition =
    extractEditionFromText(cleanBanner) || extractEditionFromText(cleanTitle);
  if (
    hasStructuredContext &&
    urlEdition &&
    headingEdition &&
    urlEdition !== headingEdition &&
    !isMigrationHeading
  ) {
    pushFinding(
      'edition-banner-mismatch',
      'HIGH',
      'Page version label disagrees with the page address',
      `The page address specifies version ${urlEdition}, while the visible title or banner shows version ${headingEdition}. Readers may copy instructions meant for the wrong release.`,
      `Address version ${urlEdition} vs visible label "${visibleEditionSource}"`,
      'Verify which product version this page documents and align both the visible banner heading and the version folder in the page address.'
    );
  }

  // Rule 2b: git-merge-conflict-marker (HIGH) — scans rendered HTML AND multi-line inline <script>
  // blocks separately (so JS string literals like `var s = "<<<<<<< HEAD";` do NOT false-positive,
  // while real Git conflict lines corrupting inline JS such as `var mxJSON` are counted in full).
  const conflictSource = extractRenderedConflictText(rawHtml, fullBody);
  const conflictRe = /(?<!<)<{7}(?!<)(?:[ \t]+([^\r\n]*)|(?=[ \t]*(?:$|[\r\n])))/gm;
  const conflictBlocks = [];
  let cmHit;
  while ((cmHit = conflictRe.exec(conflictSource)) !== null) {
    const label = normalizeWhitespace(String(cmHit[1] || '').split(/\s+/)[0] || '');
    const tailSlice = conflictSource.slice(cmHit.index, cmHit.index + 12000);
    const tailHash = tailSlice.match(/(?<!>)>{7}(?!>)[ \t]*([0-9a-f]{7,40})\b/i)?.[1]?.slice(0, 8) || '';
    conflictBlocks.push({ label, tailHash, idx: cmHit.index });
  }
  const uniqueConflictStarts = [];
  const seenOffsets = new Set();
  for (const blk of conflictBlocks) {
    if (seenOffsets.has(blk.idx)) continue;
    seenOffsets.add(blk.idx);
    uniqueConflictStarts.push(blk);
  }
  const scriptConflicts = extractScriptConflictInfo(rawHtml);
  const totalConflictCount = uniqueConflictStarts.length + scriptConflicts.count;
  if (totalConflictCount > 0) {
    const rawFileHash =
      String(rawHtml || '').match(/(?:&gt;|>){7}[ \t]*([0-9a-f]{7,40})\b/i)?.[1]?.slice(0, 8) || '';
    const firstHash =
      uniqueConflictStarts.find((b) => b.tailHash)?.tailHash ||
      scriptConflicts.hashes[0] ||
      rawFileHash;
    const commitHint = firstHash ? ` (commit ${firstHash})` : '';
    const labels = [
      ...new Set([
        ...uniqueConflictStarts.map((b) => b.label).filter(Boolean),
        ...scriptConflicts.labels,
      ]),
    ];
    const sampleMarker = labels.length > 0 ? `<<<<<<< ${labels[0]}` : '<<<<<<<';
    const scriptNote =
      scriptConflicts.count > 0
        ? ` CRITICAL — Breaks inline JavaScript${scriptConflicts.affectsMxJson ? ' (mxJSON)' : ''} (${scriptConflicts.count} marker${scriptConflicts.count === 1 ? '' : 's'} inside <script>).`
        : '';
    const titleText =
      scriptConflicts.count > 0
        ? `CRITICAL — Unresolved Git merge-conflict markers break inline JavaScript${scriptConflicts.affectsMxJson ? ' (mxJSON)' : ''}`
        : 'Unresolved Git merge-conflict markers found in published guide HTML';
    pushFinding(
      'git-merge-conflict-marker',
      'HIGH',
      titleText,
      `Detected ${totalConflictCount} unresolved "${sampleMarker}" merge-conflict marker${totalConflictCount === 1 ? '' : 's'}${commitHint} in this page (${uniqueConflictStarts.length} visible HTML, ${scriptConflicts.count} inside <script>).${scriptNote} Navigation, content, and interactive filters may display duplicate releases or fail to load.`,
      `${sampleMarker} (${totalConflictCount} total marker${totalConflictCount === 1 ? '' : 's'}${scriptConflicts.count > 0 ? `: ${uniqueConflictStarts.length} HTML + ${scriptConflicts.count} <script>` : ''}${commitHint})`,
      'Resolve the Git conflict in the release branch and add a CI pre-publish check blocking unresolved conflict markers across HTML templates and inline <script> blocks.'
    );
  }

  // Rule 3: unpinned-latest-link (MEDIUM on versioned pages; 1 grouped LOW cross-product advisory on /latest/)
  if (hasStructuredContext) {
    const isLatestPage = !urlEdition && URL_LATEST_PAGE_RE.test(cleanUrl);
    if (urlEdition) {
      const seenLatest = new Set();
      let emitted = 0;
      for (const rec of effectiveLinkRecords) {
        if (emitted >= MAX_UNPINNED_MEDIUM_LINKS) break;
        const m = rec.href.match(URL_LATEST_PAGE_RE);
        if (!m || seenLatest.has(rec.href)) continue;
        seenLatest.add(rec.href);
        emitted += 1;
        const prodSlug = m[1];
        pushFinding(
          'unpinned-latest-link',
          'MEDIUM',
          'Versioned guide links to an unpinned "latest" page',
          `This version ${urlEdition} guide points to a rolling "latest" link for ${prodSlug}, which can drift after future releases and show mismatched instructions.`,
          rec.href,
          'Replace the rolling "/latest/" segment with an explicit version folder matching the documented release.'
        );
      }
    } else if (isLatestPage && urlProduct) {
      const crossProductTargets = [];
      const seenCross = new Set();
      for (const rec of effectiveLinkRecords) {
        const m = rec.href.match(URL_LATEST_PAGE_RE);
        if (!m) continue;
        const prodSlug = m[1].toLowerCase();
        if (prodSlug === urlProduct || seenCross.has(rec.href)) continue;
        seenCross.add(rec.href);
        crossProductTargets.push(rec.href);
      }
      if (crossProductTargets.length > 0) {
        const shown = crossProductTargets.slice(0, 5);
        pushFinding(
          'unpinned-latest-link',
          'LOW',
          'Rolling "latest" page links to other products on rolling "latest" addresses',
          `This page links to ${crossProductTargets.length} cross-product rolling "latest" link${crossProductTargets.length === 1 ? '' : 's'}. Cross-product compatibility can shift independently when another product releases.`,
          shown.join(' | '),
          'Note which version of the linked product was tested with this guide, or link to an explicit tested release folder.'
        );
      }
    }
  }

  // Rule 4: direction-field-conflict (HIGH) — tightened parameter-row check w/ contrast guard
  const dirMatches = [];
  for (const m of fullBody.matchAll(DIRECTION_TARGET_GLOBAL_RE)) {
    dirMatches.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, text: m[0] });
  }
  const srcMatches = [];
  for (const m of fullBody.matchAll(SOURCE_RULE_GLOBAL_RE)) {
    srcMatches.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, text: m[0] });
  }
  let bestPair = null;
  for (const d of dirMatches) {
    for (const s of srcMatches) {
      const spanStart = Math.min(d.start, s.start);
      const spanEnd = Math.max(d.end, s.end);
      const spanLen = spanEnd - spanStart;
      if (spanLen > DIRECTION_WINDOW_MAX_CHARS) continue;
      const candidateSpan = fullBody.slice(spanStart, spanEnd);
      if (CONTRAST_CLAUSE_RE.test(candidateSpan)) continue;
      // Exclude legitimate Source URI / Source Path parameter rows owning the source-file input rule.
      if (d.start <= s.start) {
        const betweenToSource = fullBody.slice(d.start, s.start);
        if (SOURCE_PARAM_ROW_RE.test(betweenToSource)) continue;
      } else {
        const leadBeforeSource = fullBody.slice(Math.max(0, s.start - 240), s.start);
        const lastSourceIdx = leadBeforeSource.search(/\bSource\s+(?:URI|Path|File(?:\s+Spec)?|Folder|URL)\b(?![\s\S]*\b(?:Target|Destination|Remote)\s+(?:URI|Path|Folder|URL)\b)/i);
        if (lastSourceIdx >= 0 && !TARGET_PARAM_ROW_RE.test(leadBeforeSource.slice(lastSourceIdx))) {
          continue;
        }
      }
      if (!bestPair || spanLen < bestPair.spanLen) {
        bestPair = { d, s, spanStart, spanEnd, spanLen };
      }
    }
  }
  if (bestPair) {
    const rawSlice = fullBody.slice(bestPair.spanStart, bestPair.spanEnd).trim();
    const snippet =
      rawSlice && rawSlice.length <= 320
        ? rawSlice
        : `${bestPair.d.text.slice(0, 140)} ... ${bestPair.s.text.slice(0, 140)}`;
    pushFinding(
      'direction-field-conflict',
      'HIGH',
      'Upload destination field describes a "source file" input rule',
      'The field description asks where to copy a file from the device to a remote server, yet the input rule asks for the "source file" address.',
      snippet,
      'Change the input rule wording from "source file" to clearly request the destination address on the remote server, and contrast it with the on-device source path field.'
    );
  }

  // Rule 5: copy-pasted-return-mismatch (HIGH)
  COPY_PASTE_RETURN_RE.lastIndex = 0;
  const seenCopyPasteExtras = new Set();
  let cpm;
  while ((cpm = COPY_PASTE_RETURN_RE.exec(fullBody)) !== null) {
    const extraKey = String(cpm[1] || '').toUpperCase();
    if (!extraKey || /ACTIVE_PROFILE/i.test(extraKey) || seenCopyPasteExtras.has(extraKey)) continue;
    seenCopyPasteExtras.add(extraKey);
    pushFinding(
      'copy-pasted-return-mismatch',
      'HIGH',
      'Return description refers to "active DataWedge Profile" for a different return key',
      `The Return Values description says it returns the active DataWedge Profile name, yet the extra key listed right below is "com.symbol.datawedge.api.${extraKey}".`,
      cpm[0].slice(0, 300),
      `Rewrite the Return Values sentence so it describes what "com.symbol.datawedge.api.${extraKey}" actually returns instead of reusing active-profile text.`
    );
  }

  // Rule 6: stale-older-edition-link (MEDIUM) — same-product >= 2 major versions behind, EOL-guarded
  if (hasStructuredContext && urlEdition && urlProduct && !URL_EOL_SKIP_RE.test(cleanUrl)) {
    const urlMajor = extractUrlMajor(cleanUrl);
    const seenStale = new Set();
    for (const rec of effectiveLinkRecords) {
      if (seenStale.has(rec.href)) continue;
      const m = rec.href.match(URL_VERSIONED_PAGE_RE);
      if (!m) continue;
      const linkProd = m[1].toLowerCase();
      const linkMajor = Number(m[2]);
      if (linkProd !== urlProduct || !Number.isFinite(urlMajor) || !Number.isFinite(linkMajor)) continue;
      if (urlMajor - linkMajor < 2 || linkMajor <= 0) continue;
      if (EOL_CONTEXT_GUARD_RE.test(rec.context)) continue;
      seenStale.add(rec.href);
      pushFinding(
        'stale-older-edition-link',
        'MEDIUM',
        'Guide links to a much older version of the same product without context',
        `This version ${urlEdition} guide links to version ${m[2]}.${m[3]} of ${linkProd} without noting legacy or end-of-support context.`,
        `${rec.href}${rec.context ? ' — ' + rec.context.slice(0, 160) : ''}`,
        'Update the link to the matching release folder, or add a short note explaining why readers need the older version.'
      );
    }
  }

  // Rule 7: archive-redirect-stub (HIGH for empty stub, MEDIUM for embedded content)
  if (hasStructuredContext && archiveCheck?.isArchiveRedirect) {
    if (archiveCheck.archiveKind === 'ARCHIVE_EMPTY_STUB') {
      pushFinding(
        'archive-redirect-stub',
        'HIGH',
        'Page redirects browsers to the TechDocs archive without readable content',
        `This page only shows an archive redirect notice (${archiveCheck.visibleBodyTextLen} readable characters) and sends live browsers to ${archiveCheck.archiveTargetDomain || 'the archive site'}.`,
        `Archive redirect stub (${archiveCheck.visibleBodyTextLen} readable chars) pointing to ${archiveCheck.archiveTargetDomain || 'archive'}.`,
        'Check whether a current supported edition replaces this page, and update inbound links or note clearly that this version is archived.'
      );
    } else if (archiveCheck.archiveKind === 'ARCHIVE_REDIRECT_WITH_CONTENT') {
      pushFinding(
        'archive-redirect-stub',
        'MEDIUM',
        'Page still holds guide content but redirects live browsers to the archive site',
        `Readable guide content (${archiveCheck.visibleBodyTextLen} characters) exists inside this page, yet embedded redirect markup sends live browsers to ${archiveCheck.archiveTargetDomain || 'the archive site'}.`,
        `Archive redirect script/banner present alongside ${archiveCheck.visibleBodyTextLen} readable chars.`,
        'Inform readers that live links open the archived copy, and confirm whether this release should point to an active replacement guide.'
      );
    }
  }

  // Rule 8: type-declaration-mismatch (HIGH) — 8a prose vs EXTRA TYPE, 8b EXTRA NAME/TYPE vs get*Extra(sameKey)
  const seenTypeIssues = new Set();
  for (const re of [TYPE_PROSE_SCALAR_RE, TYPE_PROSE_BUNDLE_RE]) {
    re.lastIndex = 0;
    let tm;
    while ((tm = re.exec(fullBody)) !== null) {
      const proseType = normalizeWhitespace(tm[1]).toLowerCase();
      const extraType = normalizeWhitespace(tm[2]);
      const sig = `8a|${proseType}|${extraType.toLowerCase()}`;
      if (seenTypeIssues.has(sig)) continue;
      seenTypeIssues.add(sig);
      pushFinding(
        'type-declaration-mismatch',
        'HIGH',
        'Description and EXTRA TYPE disagree on the returned data type',
        `The text describes this return value as "${proseType}", while EXTRA TYPE declares "${extraType}". Developers reading the prose may call the wrong getter method.`,
        tm[0].slice(0, 300),
        `Verify the actual runtime extra type and make the description sentence match EXTRA TYPE (${extraType}).`
      );
    }
  }

  if (codeText) {
    const declarations = [];
    EXTRA_DECL_RE.lastIndex = 0;
    let dm;
    while ((dm = EXTRA_DECL_RE.exec(fullBody)) !== null) {
      declarations.push({
        key: String(dm[1] || '').trim(),
        type: String(dm[2] || '').trim().toLowerCase(),
        snippet: dm[0].slice(0, 160),
      });
    }
    if (declarations.length > 0) {
      GET_EXTRA_CALL_RE.lastIndex = 0;
      let gm;
      while ((gm = GET_EXTRA_CALL_RE.exec(codeText)) !== null) {
        const getterName = gm[1];
        const callKey = gm[2];
        for (const decl of declarations) {
          if (decl.key !== callKey) continue;
          const allowedGetters = EXPECTED_GETTERS[decl.type];
          if (!allowedGetters || allowedGetters.includes(getterName)) continue;
          const sig = `8b|${decl.key}|${decl.type}|${getterName}`;
          if (seenTypeIssues.has(sig)) continue;
          seenTypeIssues.add(sig);
          pushFinding(
            'type-declaration-mismatch',
            'HIGH',
            'Code sample getter does not match the documented EXTRA TYPE',
            `EXTRA TYPE declares "${decl.type}" for "${decl.key}", yet the code sample reads it with "${getterName}" instead of ${allowedGetters.join(' or ')}.`,
            `${decl.snippet} vs code sample: ${gm[0]}`,
            `Confirm the real runtime return type for "${decl.key}" and align both EXTRA TYPE and the code sample getter.`
          );
        }
      }
    }
    // 8c: prose describes "returned as a string array" while sample code reads ArrayList<Bundle> / getParcelableArrayListExtra
    const strArrProse = proseOnly.match(/\breturned\s+as\s+a\s+string\s+array\b/i);
    const parcelableCode = codeText.match(/\bArrayList<\s*Bundle\s*>|\bgetParcelableArrayListExtra\b/);
    if (strArrProse && parcelableCode && !seenTypeIssues.has('8c|string-array-vs-bundle-list')) {
      seenTypeIssues.add('8c|string-array-vs-bundle-list');
      pushFinding(
        'type-declaration-mismatch',
        'HIGH',
        'Return Values prose says "string array" while sample code reads ArrayList<Bundle>',
        'The prose states the result is returned as a string array, whereas the sample code reads an ArrayList<Bundle>.',
        `Prose: "${strArrProse[0]}" vs code sample: "${parcelableCode[0]}"`,
        'Confirm the runtime container type with engineering and align the Return Values description and field types with the sample code.'
      );
    }
  }

  // Rule 10: broken-internal-anchor (MEDIUM) — href="#foo" missing matching id="foo" / name="foo"
  if (hasStructuredContext && Array.isArray(internalAnchorRefs) && internalAnchorRefs.length > 0) {
    const anchorSet = new Set((Array.isArray(anchors) ? anchors : []).map((id) => String(id || '').trim()).filter(Boolean));
    const missing = [];
    for (const ref of internalAnchorRefs) {
      const cleanRef = String(ref || '').trim();
      if (!cleanRef || anchorSet.has(cleanRef)) continue;
      if (!missing.includes(cleanRef)) missing.push(cleanRef);
    }
    if (missing.length > 0) {
      const shown = missing.slice(0, 5);
      const suggestions = [];
      for (const m of shown) {
        const lowerM = m.toLowerCase();
        const near = [...anchorSet].find(
          (cand) => cand.toLowerCase().startsWith(lowerM) || lowerM.startsWith(cand.toLowerCase())
        );
        if (near) suggestions.push(`#${m} (closest: #${near})`);
      }
      const nearNote = suggestions.length > 0 ? ` Closest existing anchor: ${suggestions.join(', ')}.` : '';
      pushFinding(
        'broken-internal-anchor',
        'MEDIUM',
        'Internal section link points to a missing page anchor',
        `Found ${missing.length} internal jump link${missing.length === 1 ? '' : 's'} (${shown.map((x) => `#${x}`).join(', ')}) with no matching id or name attribute on this page.${nearNote}`,
        shown.map((x) => `href="#${x}"`).join(' | '),
        'Update each broken jump link to match the real heading id attribute (for example "#examplecode" instead of "#example") and validate anchors during CI builds.'
      );
    }
  }

  // Separate non-rule-count advisory: Android 14+ DataWedge sendBroadcast() samples omitting sendOrderedBroadcast()
  const advisories = [];
  if (
    codeText &&
    /\bsendBroadcast\s*\(/.test(codeText) &&
    !/\bsendOrderedBroadcast\b/.test(`${fullBody}\n${codeText}`) &&
    (/\/datawedge\/(?:1[4-9]|[2-9]\d)-/i.test(cleanUrl) || /com\.symbol\.datawedge\.api/i.test(`${fullBody}\n${codeText}`))
  ) {
    advisories.push({
      id: 'advisory:send-ordered-broadcast',
      severity: 'LOW',
      title: 'Sample uses sendBroadcast() without Android 14+ sendOrderedBroadcast() note',
      detail:
        'Code samples call sendBroadcast() without mentioning sendOrderedBroadcast(), which Zebra DataWedge 15.0 recommends on Android 14+ to avoid broadcast delivery delays.',
      verbatimEvidence: 'sendBroadcast( ... ) found; sendOrderedBroadcast() not mentioned on page',
      suggestedAction:
        'Add a short Android 14+ note alongside the code sample showing when to switch from sendBroadcast() to sendOrderedBroadcast().',
    });
  }

  const high = findings.filter((f) => f.severity === 'HIGH').length;
  const medium = findings.filter((f) => f.severity === 'MEDIUM').length;
  const low = findings.filter((f) => f.severity === 'LOW').length;

  return {
    url: cleanUrl,
    checkedAt: new Date().toISOString(),
    rulesVersion: LINT_RULES_VERSION,
    status: findings.length > 0 ? 'NEEDS_REVIEW' : 'CLEAR',
    counts: { total: findings.length, high, medium, low },
    checksRun: applicableChecks.length,
    applicableChecks,
    skippedChecks,
    findings,
    advisories,
  };
}

export function formatLintReportMarkdown(result) {
  const safeResult = result && typeof result === 'object' ? result : {};
  const findings = Array.isArray(safeResult.findings) ? safeResult.findings : [];
  const advisories = Array.isArray(safeResult.advisories) ? safeResult.advisories : [];
  const checksRun = Number.isFinite(Number(safeResult.checksRun)) ? Number(safeResult.checksRun) : ALL_RULE_IDS.length;
  const skippedChecks = Array.isArray(safeResult.skippedChecks) ? safeResult.skippedChecks : [];
  const lines = [];

  lines.push('# Quick Guide Check — Writer Checklist');
  lines.push('');
  lines.push(`- **Page Checked:** ${safeResult.url || 'Provided guide text'}`);
  lines.push(`- **Status:** ${findings.length > 0 ? `${findings.length} item${findings.length === 1 ? '' : 's'} flagged for review` : `All ${checksRun} checks clear`}${advisories.length ? ` · ${advisories.length} Android 14+ advisory` : ''}`);
  lines.push(`- **Automated Checks Run:** ${checksRun} (no model key used)`);
  if (skippedChecks.length > 0) {
    lines.push(`- **Skipped Checks (need full page address or HTML):** ${skippedChecks.join(', ')}`);
  }
  lines.push('');

  if (!findings.length && !advisories.length) {
    lines.push('No wording, version label, link pinning, redirect, anchor, type, or upload-direction issues were detected by the quick checks.');
    lines.push('');
    lines.push('- [ ] Confirm device-specific steps and code samples still match the target release.');
    return lines.join('\n');
  }

  if (findings.length > 0) {
    lines.push('## Items to Review');
    lines.push('');
    findings.forEach((f, idx) => {
      const priority =
        f.severity === 'HIGH'
          ? 'High Priority'
          : f.severity === 'MEDIUM'
          ? 'Medium Priority'
          : 'Advisory';
      lines.push(`### ${idx + 1}. [${priority}] ${f.title}`);
      lines.push('');
      lines.push(`- ${f.detail}`);
      lines.push(`- **Quoted Text:** ${f.verbatimEvidence}`);
      lines.push(`- [ ] **Suggested Edit:** ${f.suggestedAction}`);
      lines.push('');
    });
  }

  if (advisories.length > 0) {
    lines.push('## Platform Advisories');
    lines.push('');
    advisories.forEach((adv, idx) => {
      lines.push(`### ${idx + 1}. [Advisory] ${adv.title}`);
      lines.push('');
      lines.push(`- ${adv.detail}`);
      lines.push(`- [ ] **Suggested Edit:** ${adv.suggestedAction}`);
      lines.push('');
    });
  }

  return lines.join('\n').trim();
}

export const LINT_SAMPLE_GUIDES = Object.freeze([
  Object.freeze({
    id: 'stagenow-5-4-filemgr',
    label: 'StageNow 5.4 File Manager Sample',
    product: 'stagenow',
    edition: '5.4',
    url: 'https://techdocs.zebra.com/stagenow/5-4/csp/file/',
    title: 'File Manager · StageNow 5.4',
    bannerEdition: 'File Manager · StageNow 5.4',
    bodyText:
      'Target URI Used to enter the location (URI) of the file to copy from the device to a remote server. Parm value input rules: String containing the URI of the source file. Shown if: File Action is "Upload File(s)". Source Path and File Spec Used to enter the path and name of an on-device file to be uploaded to a remote system.',
    codeSnippets: Object.freeze([]),
    links: Object.freeze([]),
  }),
  Object.freeze({
    id: 'datawedge-15-0-getconfig',
    label: 'DataWedge 15.0 Get Config Sample',
    product: 'datawedge',
    edition: '15.0',
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/',
    title: 'Get Config - Zebra Technologies TechDocs',
    bannerEdition: '',
    bodyText:
      'Return Values: EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT" BUNDLE: <mainbundle> (see parameters below).',
    codeSnippets: Object.freeze([
      'if (extras.containsKey("com.symbol.datawedge.api.RESULT_GET_CONFIG")) { Bundle bundle = intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG"); }',
    ]),
    links: Object.freeze([]),
  }),
]);

export const V120_ZERO_KEY_SAMPLES = Object.freeze([
  Object.freeze({
    id: 'stagenow-mxjson-crash',
    label: 'StageNow mxJSON Crash',
    product: 'stagenow',
    edition: 'latest',
    url: 'https://techdocs.zebra.com/stagenow/latest/csp/file/',
    rawHtml:
      '<!doctype html><html><head><title>File Manager - StageNow TechDocs</title><script>\n' +
      'var mxJSON = {\n' +
      '<<<<<<< HEAD\n' +
      '"MX": "14.2"\n' +
      '=======\n' +
      '"MX": "14.3"\n' +
      '>>>>>>> 02dae315830b971ac8f78a902c7e9804c7e72ea\n' +
      '};\n' +
      '</script></head><body><main><h1>File Manager</h1>' +
      '<p><<<<<<< HEAD\nTarget URI for uploading a file from the device to a remote server.\n=======\nTarget URI for uploading a file from the device to a remote host.\n>>>>>>> 02dae315830b971ac8f78a902c7e9804c7e72ea</p>' +
      '<p>Target URI Used to enter the location (URI) of the file to copy from the device to a remote server. Parm value input rules: String containing the URI of the source file. Shown if: File Action is "Upload File(s)".</p>' +
      '</main></body></html>',
  }),
  Object.freeze({
    id: 'dw15-broken-example',
    label: 'DW 15 Broken #example',
    product: 'datawedge',
    edition: '15.0',
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/',
    rawHtml:
      '<!doctype html><html><head><title>Set Config - DataWedge 15.0</title></head><body><main>' +
      '<h1>DataWedge 15.0 · Set Config</h1>' +
      '<p>See the <a href="#example">Example Code</a> section below for Java sample usage.</p>' +
      '<h2 id="examplecode">Example Code</h2>' +
      '<pre>Intent i = new Intent(); i.setAction("com.symbol.datawedge.api.ACTION"); i.putExtra("com.symbol.datawedge.api.SET_CONFIG", bMain); sendBroadcast(i);</pre>' +
      '</main></body></html>',
  }),
  Object.freeze({
    id: 'dw15-enumerate-scanners',
    label: 'DW 15 Enumerate Scanners',
    product: 'datawedge',
    edition: '15.0',
    url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/',
    rawHtml:
      '<!doctype html><html><head><title>Enumerate Scanners - DataWedge 15.0</title></head><body><main>' +
      '<h1>DataWedge 15.0 · Enumerate Scanners</h1>' +
      '<h2 id="returnvalues">Return Values</h2>' +
      '<p>The list of scanners is returned as a string array in com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS.</p>' +
      '<h2 id="examplecode">Example Code</h2>' +
      '<pre>ArrayList&lt;Bundle&gt; scannerList = (ArrayList&lt;Bundle&gt;) intent.getSerializableExtra("com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS");\nsendBroadcast(dwIntent);</pre>' +
      '</main></body></html>',
  }),
  Object.freeze({
    id: 'clean-control',
    label: 'Clean Control',
    product: 'ehs',
    edition: '5.0',
    url: 'https://techdocs.zebra.com/ehs/5-0/guide/settings/',
    rawHtml:
      '<!doctype html><html><head><title>Enterprise Home Screen 5.0 · Settings</title></head><body><main>' +
      '<h1>Enterprise Home Screen 5.0</h1>' +
      '<p>Jump to <a href="#usb-debugging">USB Debugging</a> or review <a href="https://techdocs.zebra.com/ehs/5-0/guide/setup/">EHS 5.0 Setup</a>.</p>' +
      '<h2 id="usb-debugging">USB Debugging</h2>' +
      '<p>Configure usb_debugging explicitly in enterprisehomescreen.xml for Enterprise Home Screen 5.0 deployments.</p>' +
      '</main></body></html>',
  }),
]);
