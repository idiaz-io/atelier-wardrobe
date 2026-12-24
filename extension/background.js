importScripts('config.js');

const DEFAULT_BASE = (self.ATELIER_CONFIG && self.ATELIER_CONFIG.DEFAULT_API_BASE) || 'http://localhost:8080';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'atelier-try-on',
    title: 'Try on with ATELIER',
    contexts: ['image'],
  });
  chrome.storage.local.get(['apiBase'], (res) => {
    if (!res.apiBase) {
      chrome.storage.local.set({ apiBase: DEFAULT_BASE });
    }
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'atelier-try-on' && info.srcUrl && tab?.id) {
    await chrome.storage.local.set({
      pendingGarment: {
        imageUrl: info.srcUrl,
        sourceUrl: tab.url || '',
        title: tab.title ? tab.title.split('|')[0].split('-')[0].trim().slice(0, 72) : 'Detected Garment',
        brand: '',
        priceUsd: 0,
        storeName: safeHostname(tab.url),
        category: inferCategoryFromText(tab.title || ''),
        capturedAt: Date.now(),
      },
    });
    if (chrome.sidePanel?.open) {
      chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
    }
  }
});

function safeHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Online Store';
  }
}

function inferCategoryFromText(text = '') {
  const t = text.toLowerCase();
  if (/coat|trench|blazer|jacket|bomber|parka|overshirt|chore/.test(t)) return 'outerwear';
  if (/pant|trouser|jean|denim|skirt|short|chino/.test(t)) return 'bottom';
  if (/shoe|sneaker|loafer|boot|heel|sandal|flat/.test(t)) return 'footwear';
  if (/hat|cap|beanie|beret/.test(t)) return 'headwear';
  if (/bag|tote|scarf|belt|sunglass/.test(t)) return 'accessory';
  if (/dress|gown/.test(t)) return 'dress';
  return 'top';
}

async function getApiBase() {
  const { apiBase } = await chrome.storage.local.get(['apiBase']);
  return (apiBase || DEFAULT_BASE).replace(/\/+$/, '');
}

async function fetchImageAsDataUrl(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const ab = await blob.arrayBuffer();
  const bytes = new Uint8Array(ab);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  const b64 = btoa(binary);
  const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
  return `data:${mime};base64,${b64}`;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'OPEN_SIDE_PANEL_WITH_ITEM') {
        await chrome.storage.local.set({ pendingGarment: { ...msg.item, capturedAt: Date.now() } });
        if (sender.tab?.id && chrome.sidePanel?.open) {
          await chrome.sidePanel.open({ tabId: sender.tab.id });
        }
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === 'FETCH_IMAGE_DATA_URL') {
        const dataUrl = await fetchImageAsDataUrl(msg.url);
        sendResponse({ ok: true, dataUrl });
        return;
      }

      if (msg.type === 'API_PRESS_GARMENT') {
        const base = await getApiBase();
        const res = await fetch(`${base}/api/ai/press-garment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msg.payload),
        });
        const data = await res.json();
        sendResponse(data);
        return;
      }

      if (msg.type === 'API_SYNC_CLOSET') {
        const base = await getApiBase();
        const { syncToken } = await chrome.storage.local.get(['syncToken']);
        const headers = {};
        const url = syncToken ? `${base}/api/extension/sync` : `${base}/api/extension/sync?demo=1`;
        if (syncToken) headers['X-Extension-Token'] = syncToken;
        const res = await fetch(url, { headers });
        const data = await res.json();
        sendResponse({ ...data, apiBase: base });
        return;
      }

      if (msg.type === 'API_SAVE_WISHLIST') {
        const base = await getApiBase();
        const { syncToken } = await chrome.storage.local.get(['syncToken']);
        const res = await fetch(`${base}/api/extension/wishlist`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(syncToken ? { 'X-Extension-Token': syncToken } : {}),
          },
          body: JSON.stringify(msg.payload),
        });
        const data = await res.json();
        sendResponse(data);
        return;
      }

      sendResponse({ ok: false, error: 'Unknown message' });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  })();
  return true;
});
