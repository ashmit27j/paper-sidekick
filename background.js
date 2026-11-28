// Service worker: tracks the DOI for each tab and sets a warning badge on retracted papers.
import './lib/doi.js';
import { getCrossref } from './lib/api.js';
import { integrityFromCrossref } from './lib/parse.js';

const D = globalThis.DoiUtils;
const tabKey = (tabId) => 'tab:' + tabId;

// Clicking the toolbar icon opens the side panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
});

const BADGES = {
  retracted: { text: '!', color: '#dc2626', title: 'Retracted paper' },
  concern: { text: '?', color: '#d97706', title: 'Expression of concern' },
  corrected: { text: 'C', color: '#2563eb', title: 'Correction issued' },
  none: { text: '', color: '#2563eb', title: 'Paper detected' }
};

async function updateBadge(tabId, info) {
  try {
    if (!info || !info.doi) {
      await chrome.action.setBadgeText({ tabId, text: '' });
      await chrome.action.setTitle({ tabId, title: 'Paper Sidekick' });
      return;
    }
    // A quiet dot while we check, so people can see a paper was found.
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#64748b' });
    await chrome.action.setBadgeText({ tabId, text: '•' });

    let status = 'none';
    try {
      const integ = integrityFromCrossref(await getCrossref(info.doi));
      if (integ) status = integ.status;
    } catch (_) { /* network trouble: keep the neutral badge */ }

    const b = BADGES[status];
    await chrome.action.setBadgeBackgroundColor({ tabId, color: b.color });
    await chrome.action.setBadgeText({ tabId, text: b.text || '•' });
    await chrome.action.setTitle({ tabId, title: `Paper Sidekick – ${b.title}\n${info.doi}` });
  } catch (_) {
    // Tab closed mid-update.
  }
}

async function setTabDoi(tabId, info) {
  const key = tabKey(tabId);
  const prev = (await chrome.storage.session.get(key))[key];
  if (prev && info && prev.doi === info.doi && prev.source === info.source) return;
  if (info && info.doi) await chrome.storage.session.set({ [key]: info });
  else await chrome.storage.session.remove(key);
  await updateBadge(tabId, info);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'PAGE_DOI' && sender.tab) {
    setTabDoi(sender.tab.id, msg.doi ? { doi: msg.doi, source: msg.source } : null);
  }
  if (msg && msg.type === 'GET_TAB_STATE') {
    chrome.storage.session.get(tabKey(msg.tabId)).then((r) => sendResponse(r[tabKey(msg.tabId)] || null));
    return true; // async response
  }
});

// URL-based detection covers PDFs, where content scripts don't run.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!changeInfo.url) return;
  const doi = D.fromUrl(changeInfo.url);
  setTabDoi(tabId, doi ? { doi, source: 'url' } : null);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(tabKey(tabId));
});
