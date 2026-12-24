document.getElementById('open-panel').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && chrome.sidePanel?.open) {
    await chrome.sidePanel.open({ tabId: tab.id });
    window.close();
  }
});

document.getElementById('pick-item').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'START_PICK_MODE' });
    window.close();
  }
});

document.getElementById('open-web').addEventListener('click', async () => {
  const { apiBase } = await chrome.storage.local.get(['apiBase']);
  chrome.tabs.create({ url: apiBase || 'http://localhost:8080' });
  window.close();
});
