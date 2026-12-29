const FORUM=/^https:\/\/developer\.zebra\.com\/(?:content\/[a-z0-9][a-z0-9-]{0,200}|(?:thread|forum)\/\d{1,12})\/?$/;
const PRODUCT_ALIASES=Object.freeze({
 'ehs':'enterprise home screen',
 'eb':'enterprise browser',
 'dw':'datawedge',
 'sn':'stagenow'
});
const FULL_NAME_FORWARD_RE=/\b(Enterprise\s+Home\s+Screen|Enterprise\s+Browser|EMDK\s+for\s+(?:Xamarin|Android|MAUI)|DataWedge|StageNow|EMDK|EHS)\s*[:_-]?\s*(?:v(?:ersion)?\s*)?(\d+(?:\.\d+){1,3})\b/gi;
const FULL_NAME_REVERSE_RE=/\b(?:version|v)\s*(\d+(?:\.\d+){1,3})\s+of\s+(Enterprise\s+Home\s+Screen|Enterprise\s+Browser|EMDK\s+for\s+(?:Xamarin|Android|MAUI)|DataWedge|StageNow|EMDK|EHS)\b/gi;
// Case-sensitive 2-letter aliases so lowercase prose like "serial number sn 1.2" never matches StageNow.
const SHORT_ALIAS_FORWARD_RE=/\b(EB|DW|SN)\s*[:_-]?\s*(?:v(?:ersion)?\s*)?(\d+(?:\.\d+){1,3})\b/g;
const SHORT_ALIAS_REVERSE_RE=/\b(?:version|v)\s*(\d+(?:\.\d+){1,3})\s+of\s+(EB|DW|SN)\b/g;
const canonProduct=raw=>{const norm=String(raw||'').toLowerCase().replace(/\s+/g,' ').trim();return PRODUCT_ALIASES[norm]||norm};
export function extractVersionMentions(text){
 const input=String(text||''),mentions=new Map();
 const add=(rawProd,ver)=>{const product=canonProduct(rawProd),key=product+'|'+ver;if(!mentions.has(key))mentions.set(key,{product,version:ver})};
 for(const m of input.matchAll(FULL_NAME_FORWARD_RE))add(m[1],m[2]);
 for(const m of input.matchAll(FULL_NAME_REVERSE_RE))add(m[2],m[1]);
 for(const m of input.matchAll(SHORT_ALIAS_FORWARD_RE))add(m[1],m[2]);
 for(const m of input.matchAll(SHORT_ALIAS_REVERSE_RE))add(m[2],m[1]);
 return [...mentions.values()];
}
export function normalizeForumUrl(url){if(typeof url!=='string')throw Error('Only exact public forum topic URLs are accepted');const withoutHash=url.split('#')[0];if(!FORUM.test(withoutHash))throw Error('Only exact public forum topic URLs are accepted');return withoutHash.replace(/\/$/,'')}
function canonicalText(node){const blocks=new Set(['P','DIV','LI','PRE','UL','OL','BLOCKQUOTE','BR','H1','H2','H3','H4']);let out='';function visit(n){if(n.nodeType===3){out+=n.textContent;return}if(n.nodeType!==1)return;if(n.matches('script,style,noscript,template,iframe,object,embed,form,aside,[hidden],[aria-hidden="true"],.comment,.forum-comments,[id^="comment"]'))return;const block=blocks.has(n.tagName);if(block&&out&&!out.endsWith('\n'))out+='\n';for(const c of n.childNodes)visit(c);if(block&&!out.endsWith('\n'))out+='\n'}visit(node);return out.replace(/\r\n?/g,'\n').split('\n').map(s=>s.replace(/[\t ]+/g,' ').trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim()}
export function extractForumAuthorOnly(html,sourceUrl,doc=globalThis.document){
 const url=normalizeForumUrl(sourceUrl);if(typeof html!=='string'||html.length>1500000||!doc)throw Error('Invalid forum HTML snapshot');
 const t=doc.createElement('template');t.innerHTML=html;
 const article=t.content.querySelectorAll('article.node--type-forum.forum-topic-page');if(article.length!==1)throw Error('Unique forum topic not found');
 const titles=article[0].querySelectorAll('header.forum-topic__header h1.forum-topic__title');
 const bodies=article[0].querySelectorAll('main.forum-topic__content > div.forum-topic__body');if(titles.length!==1||bodies.length!==1)throw Error('Unique author body not found; replies not used');
 // The source author body is selected by positive structure; comments elsewhere are never read.
 const body=canonicalText(bodies[0]),title=titles[0].textContent.trim();if(!title||title.length>500||!body||body.length>60000)throw Error('Author question missing or exceeds local bound');
 const versionMentions=extractVersionMentions(title+'\n'+body);
 const versionStatus=versionMentions.length===1?'REPORTED_MENTION_REQUIRES_REVIEW':versionMentions.length>=2?'MULTIPLE_VERSIONS_NEEDS_SELECTION':'VERSION_UNKNOWN';
 return {sourceUrl:url,title,authorQuestion:body,versionMentions,versionStatus,provenance:'AUTHOR_BODY_ONLY_STATIC_HTML_NO_REPLIES'};
}
export function extractUniversalQuestionSnapshot(html, sourceUrl, doc = globalThis.document) {
  if (typeof sourceUrl !== 'string' || !sourceUrl.trim()) throw Error('Valid https:// question URL required');
  let parsed;
  try {
    parsed = new URL(sourceUrl.split('#')[0].trim());
  } catch {
    throw Error('Invalid question URL');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw Error('Only clean https:// URLs without credentials are accepted');
  }
  if (typeof html !== 'string' || html.length > 1500000 || !doc) {
    throw Error('Invalid HTML snapshot');
  }
  const t = doc.createElement('template');
  t.innerHTML = html;
  const h1 = t.content.querySelector('h1');
  const titleEl = t.content.querySelector('title');
  const title = String(h1?.textContent || titleEl?.textContent || parsed.hostname).replace(/\s+/g, ' ').trim().slice(0, 500);
  const mainNode = t.content.querySelector('main, article, [role="main"]') || t.content;
  const body = canonicalText(mainNode).slice(0, 60000);
  if (!body) throw Error('Question body missing');
  return {
    sourceUrl: parsed.href,
    title,
    authorQuestion: body,
    versionMentions: extractVersionMentions(`${title}\n${body}`),
    versionStatus: 'UNIVERSAL_PUBLIC_PAGE_SNAPSHOT',
    provenance: 'UNIVERSAL_PUBLIC_HTML_SNAPSHOT',
  };
}

export async function createForumReceipt(html,url,doc=globalThis.document){const r=extractForumAuthorOnly(html,url,doc);const content=JSON.stringify(r);const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content)))].map(v=>v.toString(16).padStart(2,'0')).join('');return {...r,digest,capturedAt:new Date().toISOString()}}
function makeForumError(message, code, status = null) {
  const err = new Error(message);
  if (code) err.code = code;
  if (status !== null) err.status = status;
  return err;
}

const FORUM_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const FORUM_MAX_REDIRECT_HOPS = 3;

function validateForumRedirectUrl(rawLocation, currentUrl, initialUrl) {
  if (typeof rawLocation !== 'string' || !rawLocation.trim()) {
    throw makeForumError('Forum redirect missing Location header', 'REDIRECT_MISSING_LOCATION');
  }
  const trimmed = rawLocation.trim();
  if (/(?:^|\/)\.\.(?:\/|$)/.test(trimmed) || /%2e%2e/i.test(trimmed)) {
    throw makeForumError('Forum redirect contains invalid path traversal', 'FORUM_REDIRECT_REJECTED');
  }
  let resolved;
  try {
    resolved = new URL(trimmed, currentUrl);
  } catch {
    throw makeForumError('Forum redirect URL is malformed', 'FORUM_REDIRECT_REJECTED');
  }
  if (
    resolved.protocol !== 'https:' ||
    resolved.hostname !== 'developer.zebra.com' ||
    resolved.username ||
    resolved.password ||
    resolved.port ||
    resolved.search ||
    resolved.hash ||
    /(?:^|\/)\.\.(?:\/|$)/.test(resolved.pathname)
  ) {
    throw makeForumError(
      `Forum source redirected to disallowed target (${resolved.origin}${resolved.pathname})`,
      'FORUM_REDIRECT_REJECTED'
    );
  }
  let nextNorm;
  try {
    nextNorm = normalizeForumUrl(resolved.href);
  } catch {
    throw makeForumError(
      `Forum source redirected outside exact topic URL (${resolved.href})`,
      'FORUM_REDIRECT_REJECTED'
    );
  }
  if (nextNorm !== initialUrl) {
    throw makeForumError(
      `Forum source redirected from ${initialUrl} to ${nextNorm}; do not substitute another topic`,
      'FORUM_REDIRECT_REJECTED'
    );
  }
  return nextNorm;
}

export async function fetchPublicForumHtml(input, { fetchFn = globalThis.fetch, signal } = {}) {
  const initialUrl = normalizeForumUrl(input);
  let currentUrl = initialUrl;
  let response = null;

  for (let hop = 0; hop <= FORUM_MAX_REDIRECT_HOPS; hop += 1) {
    const timeout = AbortSignal.timeout(15000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    response = await fetchFn(currentUrl, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: combined,
    });
    if (response.type === 'opaqueredirect') {
      throw makeForumError(
        'Browser blocked an opaque redirect for the forum topic; grant site access or capture the active tab.',
        'OPAQUE_REDIRECT_REJECTED',
        response.status || 0
      );
    }
    if (FORUM_REDIRECT_STATUSES.has(response.status)) {
      if (hop >= FORUM_MAX_REDIRECT_HOPS) {
        throw makeForumError('Forum source exceeded max redirect hops (3)', 'REDIRECT_LIMIT_EXCEEDED', response.status);
      }
      const locHeader = response.headers?.get?.('location') ?? response.headers?.get?.('Location') ?? '';
      currentUrl = validateForumRedirectUrl(locHeader, currentUrl, initialUrl);
      continue;
    }
    break;
  }

  if (!response || !response.ok) {
    throw makeForumError(
      `Forum source unavailable${response?.status ? ` (HTTP ${response.status})` : ''}; do not substitute another topic`,
      'HTTP_ERROR',
      response?.status ?? null
    );
  }
  if (response.redirected === true && !response.url) {
    throw makeForumError('Forum source redirected without target URL', 'OPAQUE_REDIRECT_REJECTED', response.status);
  }
  if (response.url) {
    let finalNorm;
    try {
      finalNorm = normalizeForumUrl(response.url);
    } catch {
      throw makeForumError('Forum source unavailable or redirected; do not substitute another topic', 'FORUM_REDIRECT_REJECTED', response.status);
    }
    if (finalNorm !== initialUrl) {
      throw makeForumError('Forum source unavailable or redirected; do not substitute another topic', 'FORUM_REDIRECT_REJECTED', response.status);
    }
    currentUrl = finalNorm;
  }
  if (!/^text\/html\b/i.test(response.headers.get('content-type') || '')) {
    throw makeForumError('Forum source was not HTML', 'INVALID_CONTENT_TYPE', response.status);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let html = '';
  try {
    while (true) {
      const r = await reader.read();
      if (r.done) break;
      total += r.value.byteLength;
      if (total > 1500000) {
        await reader.cancel();
        throw makeForumError('Forum response exceeded local bound', 'RESPONSE_TOO_LARGE', response.status);
      }
      html += decoder.decode(r.value, { stream: true });
    }
    html += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return { url: currentUrl, html };
}
