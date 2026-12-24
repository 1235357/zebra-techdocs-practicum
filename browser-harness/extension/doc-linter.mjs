// Zero-key deterministic guide checker for Zebra TechDocs Assistant v0.60.0.
// Pure ES module: zero DOM globals required, zero network calls, zero external packages,
// zero model key needed. Safe in browser side panels, workers, and Node unit tests.

const BLOCK_BOUNDARY_RE = /<\/?(?:p|div|li|tr|td|th|br|hr|h[1-6]|section|article|header|footer|pre|blockquote|ul|ol|table|thead|tbody|dt|dd)\b[^>]*>/gi;

const EDITION_BANNER_RE =
  /\b(?:StageNow|DataWedge|Enterprise\s+Browser|Enterprise\s+Home\s+Screen|EHS|EMDK(?:\s+for\s+(?:Android|Xamarin|MAUI|\.NET))?)\s+v?(\d+)\.(\d+)(?:\.\d+)*\b/i;

const BARE_EDITION_RE = /^\s*v?(\d+)\.(\d+)(?:\.\d+)*\s*$/i;

const URL_EDITION_RE = /\/(\d+)-(\d+)(?:\/|$)/;

const DW_SYMBOL_RE = /\bcom\.symbol\.datawedge\.api\.([A-Z][A-Z0-9_]*)\b/g;

const LATEST_TECHDOCS_LINK_RE =
  /^https:\/\/techdocs\.zebra\.com\/([a-z0-9-]+)\/latest(?:\/|$)/i;

const DIRECTION_UPLOAD_GLOBAL_RE =
  /\bTarget\s+URI\b[\s\S]{0,420}\bfrom\s+the\s+device\s+to\s+a\s+remote\s+server\b|\b(?:upload|copy)\s+(?:a\s+|the\s+)?file\s+from\s+the\s+device\s+to\s+a\s+remote\s+(?:server|system)\b/gi;

const SOURCE_URI_RULE_GLOBAL_RE = /String\s+containing\s+the\s+URI\s+of\s+the\s+source\s+file/gi;

const MIGRATION_TITLE_RE =
  /\bmigrat(?:e|ing|ion)\b.*\bfrom\b.*\bto\b|\bupgrad(?:e|ing)\s+from\b/i;

const DIRECTION_WINDOW_MAX_CHARS = 600;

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

function collectDataWedgeResultSymbols(text) {
  const found = new Map();
  const input = String(text || '');
  DW_SYMBOL_RE.lastIndex = 0;
  let match;
  while ((match = DW_SYMBOL_RE.exec(input)) !== null) {
    const info = classifyResultSymbol(match[1]);
    if (info && !found.has(info.name)) {
      found.set(info.name, {
        ...info,
        fullName: `com.symbol.datawedge.api.${info.name}`,
      });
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

function extractUsingDomParser(cleanedHtml, url, domParserCtor) {
  const safeHtml = sanitizeTagStyleAttrs(cleanedHtml);
  const parsed = new domParserCtor().parseFromString(safeHtml, 'text/html');
  const title = normalizeWhitespace(parsed.title || '');
  const h1Text = normalizeWhitespace(parsed.querySelector?.('h1')?.textContent || '');

  const bannerCandidates = [];
  const bannerSelectors = [
    '.page-title',
    '[class*="edition"]',
    '[class*="version-badge"]',
    '[class*="version-banner"]',
    'header .dropdown-toggle',
  ];
  for (const sel of bannerSelectors) {
    const el = parsed.querySelector?.(sel);
    if (el?.textContent) bannerCandidates.push(normalizeWhitespace(el.textContent));
  }

  let bannerEdition = '';
  for (const candidate of [title, h1Text, ...bannerCandidates]) {
    if (extractEditionFromText(candidate)) {
      bannerEdition = candidate;
      break;
    }
  }

  const codeSnippets = [];
  const seenSnippets = new Set();
  const preEls = [...(parsed.querySelectorAll?.('pre') || [])];
  for (const pre of preEls) {
    const text = String(pre.textContent || '').trim();
    if (text && !seenSnippets.has(text)) {
      seenSnippets.add(text);
      codeSnippets.push(text);
    }
  }
  const codeEls = [...(parsed.querySelectorAll?.('code') || [])];
  for (const code of codeEls) {
    if (code.closest?.('pre')) continue;
    const text = String(code.textContent || '').trim();
    if (text && text.includes('\n') && !seenSnippets.has(text)) {
      seenSnippets.add(text);
      codeSnippets.push(text);
    }
  }

  const links = [];
  const seenLinks = new Set();
  for (const a of parsed.querySelectorAll?.('a[href]') || []) {
    const rawHref = String(a.getAttribute?.('href') || '').trim();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue;
    let resolved = rawHref;
    try {
      resolved = url ? new URL(rawHref, url).href : rawHref;
    } catch {
      resolved = rawHref;
    }
    if (!seenLinks.has(resolved)) {
      seenLinks.add(resolved);
      links.push(resolved);
    }
  }

  const anchors = [];
  const seenAnchors = new Set();
  for (const el of parsed.querySelectorAll?.('[id]') || []) {
    const id = String(el.getAttribute?.('id') || '').trim();
    if (id && !seenAnchors.has(id)) {
      seenAnchors.add(id);
      anchors.push(id);
    }
  }

  // Clone body text without <pre> blocks so prose symbol checks stay separate from code blocks
  const cloneRoot = parsed.body?.cloneNode?.(true);
  if (cloneRoot) {
    for (const el of cloneRoot.querySelectorAll?.('pre, script, style, noscript') || []) {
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
    anchors,
    bannerEdition,
  };
}

function extractUsingRegex(cleanedHtml, url) {
  const titleMatch = cleanedHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTagsPreservingInlineTokens(titleMatch[1]) : '';

  const h1Match = cleanedHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const h1Text = h1Match ? stripTagsPreservingInlineTokens(h1Match[1]) : '';

  const bannerCandidates = [title, h1Text];
  const classBannerRe =
    /<[a-z][a-z0-9-]*\b[^>]*class=["'][^"']*(?:page-title|edition|version-badge|version-banner|dropdown-toggle)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z][a-z0-9-]*>/gi;
  let bm;
  while ((bm = classBannerRe.exec(cleanedHtml)) !== null) {
    bannerCandidates.push(stripTagsPreservingInlineTokens(bm[1]));
  }

  let bannerEdition = '';
  for (const candidate of bannerCandidates) {
    if (extractEditionFromText(candidate)) {
      bannerEdition = candidate;
      break;
    }
  }

  const codeSnippets = [];
  const seenSnippets = new Set();
  const bodyWithoutPre = cleanedHtml.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, inner) => {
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
  const seenLinks = new Set();
  const hrefRe = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/gi;
  let lm;
  while ((lm = hrefRe.exec(cleanedHtml)) !== null) {
    const rawHref = decodeHtmlEntities(lm[1] ?? lm[2] ?? lm[3] ?? '').trim();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue;
    let resolved = rawHref;
    try {
      resolved = url ? new URL(rawHref, url).href : rawHref;
    } catch {
      resolved = rawHref;
    }
    if (!seenLinks.has(resolved)) {
      seenLinks.add(resolved);
      links.push(resolved);
    }
  }

  const anchors = [];
  const seenAnchors = new Set();
  const idRe = /\bid\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let am;
  while ((am = idRe.exec(cleanedHtml)) !== null) {
    const id = decodeHtmlEntities(am[1] ?? am[2] ?? '').trim();
    if (id && !seenAnchors.has(id)) {
      seenAnchors.add(id);
      anchors.push(id);
    }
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
    anchors,
    bannerEdition,
  };
}

export function extractLintInputFromHtml(html, url = '', docOrOptions = {}) {
  const cleanedHtml = stripNonVisibleMarkup(html);
  const parserDoc =
    docOrOptions && typeof docOrOptions.createElement === 'function'
      ? docOrOptions
      : docOrOptions?.doc || null;
  const domParserCtor =
    typeof parserDoc?.defaultView?.DOMParser === 'function'
      ? parserDoc.defaultView.DOMParser
      : null;

  if (domParserCtor) {
    return extractUsingDomParser(cleanedHtml, url, domParserCtor);
  }
  return extractUsingRegex(cleanedHtml, url);
}

export function lintOfficialGuideText({
  url = '',
  title = '',
  bodyText = '',
  codeSnippets = [],
  links = [],
  bannerEdition = '',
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
  const fullBody = normalizeWhitespace(bodyText);
  const proseOnly = subtractCodeSnippets(fullBody, snippets);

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

  // Rule 1: symbol-name-mismatch (HIGH)
  const proseSymbols = collectDataWedgeResultSymbols(proseOnly);
  const codeSymbols = collectDataWedgeResultSymbols(snippets.join('\n'));
  const seenPairs = new Set();
  for (const ps of proseSymbols) {
    for (const cs of codeSymbols) {
      if (ps.root === cs.root && ps.name !== cs.name && ps.form !== cs.form) {
        const pairKey = [ps.name, cs.name].sort().join('|');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        pushFinding(
          'symbol-name-mismatch',
          'HIGH',
          'Return key name disagrees between guide text and code sample',
          `The guide text names "${ps.fullName}" while a code sample reads "${cs.fullName}". Developers who follow the text may miss the returned bundle.`,
          `Guide text: "${ps.fullName}" vs code sample: "${cs.fullName}"`,
          `Confirm which key this DataWedge version sends at runtime, then update both the Return Values text and every code sample to use the exact same name.`
        );
      }
    }
  }

  // Rule 2: edition-banner-mismatch (HIGH)
  const urlEdition = extractUrlEdition(cleanUrl);
  const visibleEditionSource = cleanBanner || cleanTitle;
  const isMigrationHeading =
    MIGRATION_TITLE_RE.test(visibleEditionSource) || MIGRATION_TITLE_RE.test(cleanTitle);
  const headingEdition =
    extractEditionFromText(cleanBanner) || extractEditionFromText(cleanTitle);
  if (urlEdition && headingEdition && urlEdition !== headingEdition && !isMigrationHeading) {
    pushFinding(
      'edition-banner-mismatch',
      'HIGH',
      'Page version label disagrees with the page address',
      `The page address specifies version ${urlEdition}, while the visible title or banner names version ${headingEdition}. Readers may copy instructions meant for the wrong release.`,
      `Address version ${urlEdition} vs visible label "${visibleEditionSource}"`,
      `Verify which product version this page documents and align both the visible banner heading and the version folder in the page address.`
    );
  }

  // Rule 3: unpinned-latest-link (MEDIUM)
  if (urlEdition) {
    const seenLatest = new Set();
    for (const link of linkList) {
      const m = link.match(LATEST_TECHDOCS_LINK_RE);
      if (!m) continue;
      if (seenLatest.has(link)) continue;
      seenLatest.add(link);
      const prodSlug = m[1];
      pushFinding(
        'unpinned-latest-link',
        'MEDIUM',
        'Versioned guide links to an unpinned "latest" page',
        `This version ${urlEdition} guide points to a rolling "latest" link for ${prodSlug}, which can drift after future releases and show mismatched instructions.`,
        link,
        `Replace the rolling "/latest/" segment with an explicit version folder matching the documented release.`
      );
    }
  }

  // Rule 4: direction-field-conflict (HIGH) — bounded to <= 600 chars around upload / Target URI
  const dirMatches = [];
  for (const m of fullBody.matchAll(DIRECTION_UPLOAD_GLOBAL_RE)) {
    dirMatches.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, text: m[0] });
  }
  const srcMatches = [];
  for (const m of fullBody.matchAll(SOURCE_URI_RULE_GLOBAL_RE)) {
    srcMatches.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, text: m[0] });
  }
  let bestPair = null;
  for (const d of dirMatches) {
    for (const s of srcMatches) {
      const spanStart = Math.min(d.start, s.start);
      const spanEnd = Math.max(d.end, s.end);
      const spanLen = spanEnd - spanStart;
      if (spanLen > DIRECTION_WINDOW_MAX_CHARS) continue;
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

  const high = findings.filter((f) => f.severity === 'HIGH').length;
  const medium = findings.filter((f) => f.severity === 'MEDIUM').length;

  return {
    url: cleanUrl,
    checkedAt: new Date().toISOString(),
    status: findings.length > 0 ? 'NEEDS_REVIEW' : 'CLEAR',
    counts: { total: findings.length, high, medium },
    checksRun: 4,
    findings,
  };
}

export function formatLintReportMarkdown(result) {
  const safeResult = result && typeof result === 'object' ? result : {};
  const findings = Array.isArray(safeResult.findings) ? safeResult.findings : [];
  const checksRun = Number.isFinite(Number(safeResult.checksRun)) ? Number(safeResult.checksRun) : 4;
  const lines = [];

  lines.push('# Quick Guide Check — Writer Checklist');
  lines.push('');
  lines.push(`- **Page Checked:** ${safeResult.url || 'Provided guide text'}`);
  lines.push(`- **Status:** ${findings.length > 0 ? `${findings.length} item${findings.length === 1 ? '' : 's'} flagged for review` : `All ${checksRun} checks clear`}`);
  lines.push(`- **Automated Checks Run:** ${checksRun} (no model key used)`);
  lines.push('');

  if (!findings.length) {
    lines.push('No wording, version label, link pinning, or upload-direction issues were detected by the quick checks.');
    lines.push('');
    lines.push('- [ ] Confirm device-specific steps and code samples still match the target release.');
    return lines.join('\n');
  }

  lines.push('## Items to Review');
  lines.push('');
  findings.forEach((f, idx) => {
    const priority = f.severity === 'HIGH' ? 'High Priority' : 'Medium Priority';
    lines.push(`### ${idx + 1}. [${priority}] ${f.title}`);
    lines.push('');
    lines.push(`- ${f.detail}`);
    lines.push(`- **Quoted Text:** ${f.verbatimEvidence}`);
    lines.push(`- [ ] **Suggested Edit:** ${f.suggestedAction}`);
    lines.push('');
  });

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
