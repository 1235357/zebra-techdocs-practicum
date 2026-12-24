// Zero-import leaf helper for balanced HTML chrome stripping and TechDocs archive-redirect detection.
// Shared cleanly by version-label-audit.mjs, official-document-intake.mjs, and doc-linter.mjs.

export const ARCHIVE_TARGET_DOMAIN = 'zebra-techdocs-archive.netlify.app';
export const ARCHIVE_EMPTY_STUB_MAX_CHARS = 800;

const DEFAULT_CHROME_TAGS = Object.freeze([
  'header',
  'nav',
  'footer',
  'aside',
  'noscript',
  'template',
]);

const ARCHIVE_BANNER_RE =
  /\bid=["']redirecting-to-techdocs-archive-site["']|Redirecting\s+to\s+TechDocs\s+archive\s+site/i;

const ARCHIVE_JS_REDIRECT_RE =
  /<script\b[^>]*>[\s\S]*?zebra-techdocs-archive\.netlify\.app[\s\S]*?<\/script>/i;

const ARCHIVE_META_REFRESH_FWD_RE =
  /<meta\b[^>]*http-equiv=["']?refresh["']?[^>]*content=["'][^"']*zebra-techdocs-archive\.netlify\.app[^"']*["'][^>]*>/i;

const ARCHIVE_META_REFRESH_REV_RE =
  /<meta\b[^>]*content=["'][^"']*zebra-techdocs-archive\.netlify\.app[^"']*["'][^>]*http-equiv=["']?refresh["']?[^>]*>/i;

const BLOCK_SPACE_RE =
  /<\/?(?:p|div|li|tr|td|th|br|hr|h[1-6]|section|article|header|footer|pre|blockquote|ul|ol|table|thead|tbody|dt|dd)\b[^>]*>/gi;

function decodeBasicEntities(text) {
  return String(text || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

const STRIP_COMMENT_OR_SCRIPT_RE =
  /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi;

export function stripCommentsAndScripts(rawHtml) {
  // Single-pass ordered scan: comments match before <script>/<style>/<noscript> at the same position
  // so an unclosed <script> inside a comment cannot swallow body HTML, while a real <script>
  // containing literal "<!--" or "-->" inside JS is consumed as a script element first.
  return String(rawHtml || '').replace(STRIP_COMMENT_OR_SCRIPT_RE, ' ');
}

export function stripBalancedElements(html, tagNames = DEFAULT_CHROME_TAGS) {
  const source = String(html || '');
  if (!source) return '';
  const targetSet = new Set(
    (Array.isArray(tagNames) ? tagNames : DEFAULT_CHROME_TAGS)
      .map((t) => String(t || '').toLowerCase())
      .filter(Boolean)
  );
  if (!targetSet.size) return source;

  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)(?:\s+[^<>]*?)?(\/?)>/g;
  const stack = [];
  const completedSpans = [];
  let spanStart = -1;
  let match;

  while ((match = tagRe.exec(source)) !== null) {
    const isClose = match[1] === '/';
    const tagLower = match[2].toLowerCase();
    const isSelfClose = match[3] === '/';
    if (!targetSet.has(tagLower) || isSelfClose) continue;

    if (!isClose) {
      if (stack.length === 0) spanStart = match.index;
      stack.push(tagLower);
      continue;
    }

    if (stack.length === 0) continue;
    let matchedIdx = -1;
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      if (stack[i] === tagLower) {
        matchedIdx = i;
        break;
      }
    }
    if (matchedIdx < 0) continue;
    stack.length = matchedIdx;
    if (stack.length === 0 && spanStart >= 0) {
      completedSpans.push([spanStart, match.index + match[0].length]);
      spanStart = -1;
    }
  }

  // Unclosed-tag safeguard: if stack.length > 0 at EOF, discard the unclosed span and keep
  // only completed balanced spans so one unclosed tag can never wipe out body content.
  if (!completedSpans.length) return source;

  let out = '';
  let cursor = 0;
  for (const [start, end] of completedSpans) {
    if (start > cursor) out += source.slice(cursor, start);
    out += ' ';
    cursor = end;
  }
  if (cursor < source.length) out += source.slice(cursor);
  return out;
}

export function measureVisibleBodyTextLen(rawHtml) {
  const cleaned = stripCommentsAndScripts(rawHtml);
  const withoutChrome = stripBalancedElements(cleaned, DEFAULT_CHROME_TAGS);
  const bodyMatch = withoutChrome.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const mainSlice = bodyMatch ? bodyMatch[1] : withoutChrome;
  const plain = decodeBasicEntities(
    mainSlice.replace(BLOCK_SPACE_RE, ' ').replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length;
}

export function detectArchiveRedirect(rawHtml) {
  const raw = String(rawHtml || '');
  if (!raw) {
    return {
      isArchiveRedirect: false,
      archiveKind: null,
      archiveTargetDomain: null,
      visibleBodyTextLen: 0,
    };
  }
  const hasArchiveBannerText = ARCHIVE_BANNER_RE.test(raw);
  const hasArchiveJsRedirect = ARCHIVE_JS_REDIRECT_RE.test(raw);
  const hasArchiveMetaRefresh =
    ARCHIVE_META_REFRESH_FWD_RE.test(raw) || ARCHIVE_META_REFRESH_REV_RE.test(raw);
  const isArchiveRedirect =
    hasArchiveBannerText || hasArchiveJsRedirect || hasArchiveMetaRefresh;
  const visibleBodyTextLen = measureVisibleBodyTextLen(raw);

  if (!isArchiveRedirect) {
    return {
      isArchiveRedirect: false,
      archiveKind: null,
      archiveTargetDomain: null,
      visibleBodyTextLen,
    };
  }

  return {
    isArchiveRedirect: true,
    archiveKind:
      visibleBodyTextLen < ARCHIVE_EMPTY_STUB_MAX_CHARS
        ? 'ARCHIVE_EMPTY_STUB'
        : 'ARCHIVE_REDIRECT_WITH_CONTENT',
    archiveTargetDomain: ARCHIVE_TARGET_DOMAIN,
    visibleBodyTextLen,
  };
}
