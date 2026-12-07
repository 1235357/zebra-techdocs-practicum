import {openSourceStore} from './source-intake-store.mjs';
import {captureContractBlocks} from './result-source-intake.mjs';
import {extractSelectedSection} from './section-locator.js';
import {snapshot, review, sourceLocator, assertSameCapture, createStore, verifySnapshot} from './core.js';

const store = createStore(chrome.storage.local);
const ready = chrome.storage.local.setAccessLevel({accessLevel: 'TRUSTED_CONTEXTS'});
const activeActionTabs=new Set();
// A toolbar click explicitly requests capture of the current selected text; open the panel even if no selection exists.
chrome.action.onClicked.addListener(async tab => {
  if (!Number.isInteger(tab?.id)||activeActionTabs.has(tab.id)) return;
  activeActionTabs.add(tab.id);
  const pendingCapture=Promise.all([ready,capture(tab)]);
  chrome.sidePanel.open({tabId:tab.id}).catch(()=>{});
  try {
    const badge=chrome.action.setBadgeText({tabId:tab.id,text:'…'}).catch(()=>{});
    const [,captured]=await pendingCapture;
    await badge;
    await store.append('snapshots',captured);
    await chrome.action.setBadgeText({tabId:tab.id,text:'OK'});
  } catch {
    await chrome.action.setBadgeText({tabId:tab.id,text:'!'}).catch(()=>{});
  } finally {activeActionTabs.delete(tab.id);}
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
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !['panel.html','guided.html','result-contract.html'].some(page=>sender.url===chrome.runtime.getURL(page))) {
    respond({ok: false, error: 'Untrusted message source.'}); return false;
  }
  handle(message).then(data => respond({ok: true, data}), error => respond({ok: false,
    error: error?.message || 'Operation failed. No successful save is confirmed.'}));
  return true;
});
