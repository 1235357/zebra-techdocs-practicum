import {openSourceStore} from './source-intake-store.mjs';
import {captureContractBlocks} from './result-source-intake.mjs';
import {extractSelectedSection} from './section-locator.js';
import {snapshot, review, sourceLocator, assertSameCapture, createStore, verifySnapshot} from './core.js';
import {normalizeForumUrl} from './forum-author-intake.mjs';
import {officialLocator} from './official-document-intake.mjs';

const store = createStore(chrome.storage.local);
const ready = Promise.resolve(
  chrome.storage?.local?.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })
).catch(() => {});
const ALLOWED_PAGES=new Set(['/panel.html','/guided.html','/result-contract.html','/harness.html','/popup.html','/classic-harness.html']);
const ALLOWED_TAB_PATTERNS=new Set(['https://developer.zebra.com/*','https://techdocs.zebra.com/*']);

function isInternalBrowserUrl(u) {
  return (
    typeof u === 'string' &&
    /^(?:chrome-extension|moz-extension|chrome|about|edge|devtools|view-source):/i.test(u)
  );
}

function extractForumPageSnapshot(){
  const cleanUrl=String(location.href||'').split('#')[0];
  const articles=document.querySelectorAll('article.node--type-forum.forum-topic-page');
  const html=articles.length===1?articles[0].outerHTML:document.documentElement.outerHTML;
  return {url:cleanUrl,title:String(document.title||'').slice(0,500),html};
}
function extractOfficialPageSnapshot(){
  const cleanUrl=String(location.href||'').split('#')[0];
  return {url:cleanUrl,title:String(document.title||'').slice(0,500),html:document.documentElement.outerHTML};
}
function extractForumListingCandidateLinks(){
  const seen=new Set();
  const topicPath=/^\/(?:content\/[a-z0-9][a-z0-9-]{0,200}|(?:thread|forum)\/\d{1,12})\/?$/;
  const add=raw=>{
    if(!raw)return;
    try{
      const u=new URL(raw,location.href);
      if(u.protocol==='https:'&&u.hostname==='developer.zebra.com'&&topicPath.test(u.pathname)){
        u.hash='';u.search='';
        seen.add(u.toString().replace(/\/$/,''));
      }
    }catch{}
  };
  add(location.href);
  for(const a of document.querySelectorAll('a[href]')){
    add(a.getAttribute('href'));
    if(seen.size>=120)break;
  }
  return {pageUrl:String(location.href||'').split('#')[0],candidates:[...seen]};
}
async function resolveTargetTab(explicitTabId,urlPattern,kindLabel){
  if(Number.isInteger(explicitTabId)){
    const tab=await chrome.tabs.get(explicitTabId);
    if(!tab?.url)throw new Error(`Grant host permission for ${kindLabel} before capturing tab #${explicitTabId}.`);
    return tab;
  }
  const candidates=await chrome.tabs.query({url:[urlPattern]});
  const withUrls=candidates.filter(t=>Number.isInteger(t?.id)&&typeof t.url==='string');
  if(!withUrls.length)throw new Error(`No open ${kindLabel} tab found (or host permission not yet granted). Open the page in Chrome first.`);
  withUrls.sort((a,b)=>Number(Boolean(b.active))-Number(Boolean(a.active))||(b.lastAccessed||0)-(a.lastAccessed||0));
  return withUrls[0];
}
async function captureDoubleReadHtml(tab, pageFunc, validateUrl) {
  const cleanTabUrl = String(tab.url || '').split('#')[0];
  validateUrl(cleanTabUrl);
  const first = (
    await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, func: pageFunc })
  )[0];
  if (!first?.result?.html) throw new Error('Cannot read document from target tab.');
  validateUrl(first.result.url);
  if (first.result.html.length > 1500000) {
    throw new Error('Captured HTML exceeds 1.5 MB local safety bound.');
  }
  const secondTarget = first.documentId
    ? { tabId: tab.id, documentIds: [first.documentId] }
    : { tabId: tab.id, frameIds: [0] };
  const second = (await chrome.scripting.executeScript({ target: secondTarget, func: pageFunc }))[0];
  if (
    (first.documentId && second?.documentId !== first.documentId) ||
    second?.result?.url !== first.result.url ||
    second?.result?.html !== first.result.html
  ) {
    throw new Error('Page DOM mutated during double-read capture; retry once page finishes loading.');
  }
  return { tabId: tab.id, url: first.result.url, title: first.result.title, html: first.result.html };
}

function validateTechDocsLintUrl(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 1000) {
    throw new Error('Open a Zebra TechDocs page before running Quick Guide Check.');
  }
  const clean = input.split('#')[0].trim();
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error('Invalid TechDocs page address.');
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'techdocs.zebra.com') {
    throw new Error('Quick Guide Check supports https://techdocs.zebra.com pages only.');
  }
  if (parsed.search) {
    throw new Error('Remove query parameters from the TechDocs address before checking.');
  }
  return parsed.href;
}

function validateUniversalHttpsUrl(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 1500) {
    throw new Error('Open an https:// documentation or forum page first.');
  }
  const clean = input.split('#')[0].trim();
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error('Invalid page URL.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error('Only clean https:// pages without embedded credentials can be captured.');
  }
  return parsed.href;
}

function classifyUniversalHttpsTab(tab) {
  if (!Number.isInteger(tab?.id) || typeof tab?.url !== 'string') return null;
  const cleanUrl = String(tab.url || '').split('#')[0];
  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return {
      kind: 'CUSTOM_WEB_PAGE',
      tabId: tab.id,
      url: parsed.href,
      title: String(tab.title || parsed.hostname).slice(0, 300),
      hostname: parsed.hostname,
      product: 'custom-docs',
      edition: parsed.hostname,
    };
  } catch {
    return null;
  }
}

function classifyZebraTab(tab) {
  if (!Number.isInteger(tab?.id) || typeof tab?.url !== 'string') return null;
  const cleanUrl = String(tab.url || '').split('#')[0];
  const title = String(tab.title || '').slice(0, 300);
  try {
    const normForum = normalizeForumUrl(cleanUrl);
    return {
      kind: 'FORUM_TOPIC',
      tabId: tab.id,
      url: normForum,
      title,
      product: null,
      edition: null,
    };
  } catch {}
  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol === 'https:' && parsed.hostname === 'developer.zebra.com') {
      return {
        kind: 'FORUM_LISTING',
        tabId: tab.id,
        url: cleanUrl,
        title,
        product: null,
        edition: null,
      };
    }
  } catch {}
  try {
    const loc = officialLocator(cleanUrl);
    return {
      kind: 'TECHDOCS_PAGE',
      tabId: tab.id,
      url: loc.url,
      title,
      product: loc.product,
      edition: loc.edition,
    };
  } catch {}
  try {
    const lintUrl = validateTechDocsLintUrl(cleanUrl);
    return {
      kind: 'TECHDOCS_PAGE',
      tabId: tab.id,
      url: lintUrl,
      title,
      product: null,
      edition: null,
    };
  } catch {}
  return null;
}

const SWARM_STATUS_STORAGE_KEY = 'zebra_studio_live_status_v1';
const SWARM_WATCHDOG_ALARM = 'zebra-swarm-watchdog';

function applySwarmStatusBadge(statusSnap) {
  const action = chrome.action;
  if (!action?.setBadgeText) return;
  const st = String(statusSnap?.swarmStatus || '').toUpperCase();
  const done = Number(statusSnap?.completedCases) || 0;
  const total = Number(statusSnap?.totalCases) || 0;
  let text = '';
  let color = '#002fa7';
  if (st === 'RUNNING') {
    text = total > 0 ? `${Math.min(done, total)}/${total}` : 'RUN';
    color = '#002fa7';
  } else if (st === 'PAUSED') {
    text = 'PAUS';
    color = '#7d5612';
  } else if (st === 'QUOTA_EXHAUSTED' || st === 'RATE_LIMITED') {
    text = 'LIM';
    color = '#9e3b28';
  } else if (st === 'COMPLETED' && total > 0) {
    text = 'DONE';
    color = '#155e4a';
  }
  Promise.resolve(action.setBadgeText({ text })).catch(() => {});
  if (text && action.setBadgeBackgroundColor) {
    Promise.resolve(action.setBadgeBackgroundColor({ color })).catch(() => {});
  }
}

function syncWatchdogAlarm(statusSnap) {
  const alarms = chrome.alarms;
  if (!alarms?.create) return;
  const st = String(statusSnap?.swarmStatus || '').toUpperCase();
  if (st === 'RUNNING') {
    alarms.create(SWARM_WATCHDOG_ALARM, { periodInMinutes: 1 });
  } else if (alarms.clear) {
    Promise.resolve(alarms.clear(SWARM_WATCHDOG_ALARM)).catch(() => {});
  }
}

function refreshBadgeFromStorage() {
  try {
    chrome.storage?.local?.get?.(SWARM_STATUS_STORAGE_KEY, (res) => {
      const snap = res?.[SWARM_STATUS_STORAGE_KEY];
      if (!snap || typeof snap !== 'object') {
        Promise.resolve(chrome.action?.setBadgeText?.({ text: '' })).catch(() => {});
        return;
      }
      applySwarmStatusBadge(snap);
      syncWatchdogAlarm(snap);
    });
  } catch {
    Promise.resolve(chrome.action?.setBadgeText?.({ text: '' })).catch(() => {});
  }
}

function configureStudioActionSurface() {
  refreshBadgeFromStorage();
}
configureStudioActionSurface();
chrome.runtime?.onInstalled?.addListener(configureStudioActionSurface);
chrome.runtime?.onStartup?.addListener(configureStudioActionSurface);
chrome.alarms?.onAlarm?.addListener((alarm) => {
  if (alarm?.name === SWARM_WATCHDOG_ALARM) {
    refreshBadgeFromStorage();
  }
});
chrome.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName === 'local' && changes?.[SWARM_STATUS_STORAGE_KEY]) {
    const next = changes[SWARM_STATUS_STORAGE_KEY].newValue || null;
    applySwarmStatusBadge(next);
    syncWatchdogAlarm(next);
  }
});

chrome.commands?.onCommand?.addListener((command) => {
  if (command === 'open-studio-tab') {
    chrome.tabs.create({ url: chrome.runtime.getURL('harness.html') });
  }
});
async function capture(actionTab=null) {
  const [tab] = actionTab?[actionTab]:await chrome.tabs.query({active: true, lastFocusedWindow: true});
  if (!Number.isInteger(tab?.id)) throw new Error('No active document tab.');
  sourceLocator(tab.url);
  const result = await chrome.scripting.executeScript({target: {tabId: tab.id, frameIds: [0]},
    func: extractSelectedSection});
  const extracted = result[0];
  if (!extracted?.documentId) throw new Error('Cannot bind capture to the active document.');
  const confirmation = await chrome.scripting.executeScript({target: {tabId: tab.id, documentIds: [extracted.documentId]},
    func: extractSelectedSection});
  assertSameCapture(tab.url, extracted, confirmation[0]);
  if(JSON.stringify(extracted.result)!==JSON.stringify(confirmation[0].result))throw new Error('Selection or chapter changed during capture. Nothing was saved.');
  return snapshot({captureMethod: 'browser-selection', sourceUrl: extracted.result.url,
    sourceTitle: extracted.result.title, excerpt: extracted.result.excerpt,sectionLocator:extracted.result.sectionLocator});
}
async function handle(message) {
  await ready;
  switch (message?.type) {
    case 'INSPECT_ACTIVE_TAB': {
      const activeFocused = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
      const focusedTab = Array.isArray(activeFocused) ? activeFocused[0] : null;
      const seenActiveIds = new Set();
      const externalActiveWithUrls = [];
      for (const t of activeFocused) {
        if (!Number.isInteger(t?.id) || seenActiveIds.has(t.id)) continue;
        seenActiveIds.add(t.id);
        if (typeof t.url === 'string' && t.url && !isInternalBrowserUrl(t.url)) {
          externalActiveWithUrls.push(t);
        }
      }
      const zebraTabs = (
        await chrome.tabs.query({ url: ['https://developer.zebra.com/*', 'https://techdocs.zebra.com/*'] }).catch(() => [])
      )
        .filter((t) => Number.isInteger(t?.id) && typeof t.url === 'string')
        .sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)) || (b.lastAccessed || 0) - (a.lastAccessed || 0));

      let activeTabMatch = null;
      let customActiveTab = null;
      for (const t of externalActiveWithUrls) {
        const hit = classifyZebraTab(t);
        if (hit) {
          activeTabMatch = hit;
          break;
        }
        if (!customActiveTab) {
          customActiveTab = classifyUniversalHttpsTab(t);
        }
      }

      const activeTabKind = !focusedTab
        ? 'none'
        : typeof focusedTab.url === 'string' && focusedTab.url
          ? isInternalBrowserUrl(focusedTab.url)
            ? 'internal'
            : activeTabMatch
              ? 'zebra'
              : 'non-zebra'
          : !focusedTab.pendingUrl
            ? 'opaque'
            : 'non-zebra';

      let backgroundZebraTab = null;
      for (const t of zebraTabs) {
        if (activeTabMatch && t.id === activeTabMatch.tabId) continue;
        const hit = classifyZebraTab(t);
        if (hit) {
          backgroundZebraTab = hit;
          break;
        }
      }

      if (activeTabMatch) {
        return { ...activeTabMatch, activeTabMatch, customActiveTab: null, backgroundZebraTab, activeTabKind };
      }
      if (backgroundZebraTab) {
        return { ...backgroundZebraTab, activeTabMatch: null, customActiveTab, backgroundZebraTab, activeTabKind };
      }

      const hasZebraOrigins = await Promise.resolve(
        chrome.permissions?.contains?.({
          origins: ['https://developer.zebra.com/*', 'https://techdocs.zebra.com/*'],
        })
      ).catch(() => false);
      const allTabs = await chrome.tabs.query({}).catch(() => []);
      const opaqueExternal = allTabs.find((t) => Number.isInteger(t?.id) && !t.url && !t.pendingUrl);
      if (!hasZebraOrigins && opaqueExternal) {
        return {
          kind: 'PERMISSION_NEEDED',
          tabId: opaqueExternal.id,
          url: null,
          title: '',
          product: null,
          edition: null,
          activeTabMatch: null,
          backgroundZebraTab: null,
          activeTabKind,
        };
      }
      return {
        kind: 'OTHER',
        tabId: externalActiveWithUrls[0]?.id ?? null,
        url: null,
        title: '',
        product: null,
        edition: null,
        activeTabMatch: null,
        customActiveTab,
        backgroundZebraTab: null,
        activeTabKind,
      };
    }
    case 'LIST_CANDIDATE_TABS': {
      const requested=Array.isArray(message.input?.urlPatterns)?message.input.urlPatterns:['https://developer.zebra.com/*','https://techdocs.zebra.com/*'];
      const patterns=requested.filter(p=>ALLOWED_TAB_PATTERNS.has(p));
      if(!patterns.length)throw new Error('Unsupported tab query pattern.');
      const tabs=await chrome.tabs.query({url:patterns});
      return {tabs:tabs.filter(t=>Number.isInteger(t?.id)&&typeof t.url==='string').map(t=>({tabId:t.id,url:t.url,title:String(t.title||'').slice(0,300),active:Boolean(t.active),lastAccessed:t.lastAccessed||0}))};
    }
    case 'CAPTURE_FORUM_TAB': {
      if (typeof message.input?.targetUrl === 'string' && message.input.targetUrl.trim()) {
        const wanted = normalizeForumUrl(message.input.targetUrl.split('#')[0]);
        const candidates = await chrome.tabs.query({ url: ['https://developer.zebra.com/*'] });
        const sorted = candidates
          .filter((t) => Number.isInteger(t?.id) && typeof t.url === 'string')
          .sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)) || (b.lastAccessed || 0) - (a.lastAccessed || 0));
        const match = sorted.find((t) => {
          try {
            return normalizeForumUrl(t.url.split('#')[0]) === wanted;
          } catch {
            return false;
          }
        });
        if (!match) throw new Error(`No open Chrome tab matches ${wanted}`);
        return captureDoubleReadHtml(match, extractForumPageSnapshot, normalizeForumUrl);
      }
      const tab=await resolveTargetTab(message.input?.tabId,'https://developer.zebra.com/*','Zebra Developer Forum');
      return captureDoubleReadHtml(tab,extractForumPageSnapshot,normalizeForumUrl);
    }
    case 'DISCOVER_OPEN_FORUM_LINKS': {
      const tab=await resolveTargetTab(message.input?.tabId,'https://developer.zebra.com/*','Zebra Developer Forum');
      const res=(await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:extractForumListingCandidateLinks}))[0];
      const candidates=Array.isArray(res?.result?.candidates)?res.result.candidates:[];
      const discoveredForumUrls=[];
      for(const c of candidates){
        try{
          const norm=normalizeForumUrl(c);
          if(!discoveredForumUrls.includes(norm))discoveredForumUrls.push(norm);
        }catch{}
      }
      return {tabId:tab.id,pageUrl:String(res?.result?.pageUrl||tab.url||'').slice(0,300),discoveredForumUrls:discoveredForumUrls.slice(0,40)};
    }
    case 'CAPTURE_TECHDOCS_TAB': {
      const tab=await resolveTargetTab(message.input?.tabId,'https://techdocs.zebra.com/*','Zebra TechDocs');
      return captureDoubleReadHtml(tab,extractOfficialPageSnapshot,officialLocator);
    }
    case 'CAPTURE_TECHDOCS_TAB_FOR_LINT': {
      const tab=await resolveTargetTab(message.input?.tabId,'https://techdocs.zebra.com/*','Zebra TechDocs');
      return captureDoubleReadHtml(tab,extractOfficialPageSnapshot,validateTechDocsLintUrl);
    }
    case 'CAPTURE_ACTIVE_HTTPS_TAB': {
      let tab = null;
      if (Number.isInteger(message.input?.tabId)) {
        tab = await chrome.tabs.get(message.input.tabId);
      } else {
        const activeTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        tab = Array.isArray(activeTabs) ? activeTabs[0] : null;
      }
      if (!Number.isInteger(tab?.id) || typeof tab?.url !== 'string' || !tab.url) {
        throw new Error('Click the toolbar icon on an open https:// documentation tab to inspect it.');
      }
      return captureDoubleReadHtml(tab, extractOfficialPageSnapshot, validateUniversalHttpsUrl);
    }
    case 'CAPTURE_RESULT_CONTRACT': {
      const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
      if(!Number.isInteger(tab?.id)||!/^https:\/\/techdocs\.zebra\.com\/datawedge\/\d+-\d+\/guide\/api\/[a-z0-9]+\/?$/.test(tab.url||''))throw Error('Open an exact-edition DataWedge API page and invoke the extension toolbar first.');
      const a=(await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:captureContractBlocks}))[0];
      if(!a?.documentId||a.result?.url!==tab.url)throw Error('Source changed before capture');
      const b=(await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[a.documentId]},func:captureContractBlocks}))[0];
      if(b?.documentId!==a.documentId||JSON.stringify(a.result)!==JSON.stringify(b.result))throw Error('Document changed during capture');
      const sourceStore=await openSourceStore();try{const receipt=await sourceStore.append(a.result);return {digest:receipt.digest,evidence:receipt.evidence};}finally{sourceStore.close();}
    }
    case 'LIST': return store.read();
    case 'CLEAR_SAVED': return store.clearSaved(message.input?.expectedDigest,message.input?.phrase);
    case 'CAPTURE': return store.append('snapshots', await capture());
    case 'PASTE': return store.append('snapshots', await snapshot({sourceUrl:message.input?.sourceUrl,sourceTitle:message.input?.sourceTitle,excerpt:message.input?.excerpt,captureMethod:'manual-paste'}));
    case 'REVIEW': {
      const packet = await store.read();
      const evidence = packet.snapshots.find(s => s.id === message.input?.snapshotId);
      if (!evidence || !await verifySnapshot(evidence)) throw new Error('Snapshot integrity check failed.');
      return store.append('reviews', review(message.input, evidence));
    }
    case 'SWARM_STATUS_UPDATE': {
      const raw = message.input && typeof message.input === 'object' ? message.input : {};
      const snapshot = {
        providerLabel: String(raw.providerLabel || 'No AI Key').slice(0, 64),
        hasKey: Boolean(raw.hasKey),
        isOfflineMode: Boolean(raw.isOfflineMode),
        swarmStatus: String(raw.swarmStatus || 'IDLE').slice(0, 32).toUpperCase(),
        completedCases: Math.max(0, Math.min(1000, Number(raw.completedCases) || 0)),
        totalCases: Math.max(0, Math.min(1000, Number(raw.totalCases) || 0)),
        updatedAt: new Date().toISOString(),
      };
      await chrome.storage?.local?.set?.({ [SWARM_STATUS_STORAGE_KEY]: snapshot });
      applySwarmStatusBadge(snapshot);
      syncWatchdogAlarm(snapshot);
      return snapshot;
    }
    case 'EXPORT': {
      const packet = await store.read();
      for (const evidence of packet.snapshots) if (!await verifySnapshot(evidence)) throw new Error('Snapshot integrity check failed; export stopped.');
      return {...packet, exportedAt: new Date().toISOString(), limitations: [
        'No model receipt is included in this evidence packet; connected result review is separate.', 'Digests identify content, not authenticity or correctness.',
        'Reviewer labels are self-entered, not authenticated signoff.', 'Source locators omit query and fragment and may not reproduce dynamic content.'
      ]};
    }
    default: throw new Error('Unsupported action.');
  }
}
function isTrustedExtensionSender(sender){
  if(sender?.id!==chrome.runtime.id||typeof sender?.url!=='string')return false;
  try{
    const u=new URL(sender.url),base=new URL(chrome.runtime.getURL('/'));
    return u.origin===base.origin&&ALLOWED_PAGES.has(u.pathname);
  }catch{return false;}
}
const ALLOWED_CAPTURE_HOSTS = new Set(['techdocs.zebra.com', 'developer.zebra.com']);

function validateActiveTabCaptureUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').split('#')[0].trim());
  } catch {
    return { ok: false, errorCode: 'HOST_MISMATCH', message: 'Invalid active tab URL.' };
  }
  if (
    parsed.protocol !== 'https:' ||
    !ALLOWED_CAPTURE_HOSTS.has(parsed.hostname) ||
    parsed.username ||
    parsed.password ||
    parsed.port
  ) {
    return {
      ok: false,
      errorCode: 'HOST_MISMATCH',
      message: 'Active tab must be on https://techdocs.zebra.com or https://developer.zebra.com.',
    };
  }
  return { ok: true, parsed, cleanUrl: parsed.href };
}

async function captureActiveTabHtmlRelay(expectedUrl) {
  let expectedParsed = null;
  if (typeof expectedUrl === 'string' && expectedUrl.trim()) {
    const checkExp = validateActiveTabCaptureUrl(expectedUrl);
    if (!checkExp.ok) {
      return { ok: false, errorCode: checkExp.errorCode, message: checkExp.message };
    }
    expectedParsed = checkExp.parsed;
  }

  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  } catch {
    return {
      ok: false,
      errorCode: 'PERMISSION_NEEDED',
      message: 'Site access or toolbar active-tab grant is required to read the active tab.',
    };
  }
  const tab = Array.isArray(tabs) ? tabs[0] : null;
  if (!Number.isInteger(tab?.id)) {
    return {
      ok: false,
      errorCode: 'ACTIVE_TAB_UNAVAILABLE',
      message: 'No active browser tab is available. Open the Zebra page in the side panel or click the toolbar icon.',
    };
  }
  if (typeof tab.url !== 'string' || !tab.url) {
    return {
      ok: false,
      errorCode: 'PERMISSION_NEEDED',
      message: 'Open the page in the side panel or click the toolbar icon, or grant site access above.',
    };
  }
  const tabCheck = validateActiveTabCaptureUrl(tab.url);
  if (!tabCheck.ok) {
    return { ok: false, errorCode: 'HOST_MISMATCH', message: tabCheck.message };
  }
  if (expectedParsed && tabCheck.parsed.hostname !== expectedParsed.hostname) {
    return {
      ok: false,
      errorCode: 'HOST_MISMATCH',
      message: `Active tab host (${tabCheck.parsed.hostname}) does not match requested host (${expectedParsed.hostname}).`,
    };
  }
  try {
    const captured = await captureDoubleReadHtml(tab, extractOfficialPageSnapshot, u => {
      const v = validateActiveTabCaptureUrl(u);
      if (!v.ok) throw new Error(v.message);
      return v.cleanUrl;
    });
    return { ok: true, url: captured.url, html: captured.html };
  } catch (err) {
    const msg = String(err?.message || 'Unable to capture active tab HTML.');
    if (/permission|access|cannot access contents/i.test(msg)) {
      return { ok: false, errorCode: 'PERMISSION_NEEDED', message: msg };
    }
    return { ok: false, errorCode: 'ACTIVE_TAB_UNAVAILABLE', message: msg };
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!isTrustedExtensionSender(sender)) {
    respond({ok: false, error: 'Untrusted message source.'}); return false;
  }
  if (message?.type === 'ZEBRA_CAPTURE_ACTIVE_TAB_HTML') {
    ready
      .then(() => captureActiveTabHtmlRelay(message.expectedUrl))
      .then(result => respond(result), error => respond({
        ok: false,
        errorCode: 'ACTIVE_TAB_UNAVAILABLE',
        message: error?.message || 'Active tab capture failed.',
      }));
    return true;
  }
  handle(message).then(data => respond({ok: true, data}), error => respond({ok: false,
    error: error?.message || 'Operation failed. No successful save is confirmed.'}));
  return true;
});
