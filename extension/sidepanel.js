const state = {
  apiBase: 'http://localhost:8080',
  model: null,
  closet: [],
  activeCat: 'bottom',
  detectedItem: null,
  pressedItem: null,
  equipped: {},
  adjust: { scale: 1.0, offsetY: 0 },
};

const el = (id) => document.getElementById(id);

function showBanner(text) {
  const b = el('status-banner');
  b.textContent = text;
  b.classList.remove('hidden');
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src.startsWith('/') ? `${state.apiBase}${src}` : src;
  });
}

const SLOTS = {
  headwear: { yRel: -0.02, hRel: 0.14, wScale: 0.62, anchor: 'head' },
  top: { yRel: 0.0, hRel: 0.30, wScale: 1.24, anchor: 'shoulder' },
  bottom: { yRel: -0.015, hRel: 0.49, wScale: 1.06, anchor: 'waist' },
  outerwear: { yRel: -0.012, hRel: 0.38, wScale: 1.48, anchor: 'shoulder' },
  footwear: { yRel: -0.03, hRel: 0.105, wScale: 0.85, anchor: 'ankle' },
  dress: { yRel: -0.01, hRel: 0.56, wScale: 1.22, anchor: 'shoulder' },
  accessory: { yRel: 0.06, hRel: 0.25, wScale: 0.72, anchor: 'shoulder' },
};

async function renderCanvas() {
  const canvas = el('tryon-canvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#F7F6F3';
  ctx.fillRect(0, 0, W, H);

  if (!state.model) return;
  const modelImg = await loadImage(state.model.photoUrl);
  if (modelImg) {
    ctx.drawImage(modelImg, 0, 0, W, H);
  }

  const lm = state.model.landmarks || {
    headTopY: 0.06,
    shoulderY: 0.225,
    waistY: 0.44,
    hipY: 0.53,
    ankleY: 0.90,
    shoulderWidthRatio: 0.285,
    centerX: 0.5,
  };

  const order = ['bottom', 'footwear', 'top', 'dress', 'outerwear', 'headwear', 'accessory'];
  for (const slot of order) {
    const item = state.equipped[slot];
    if (!item || !item.cutoutUrl) continue;
    const img = await loadImage(item.cutoutUrl);
    if (!img) continue;

    const spec = SLOTS[slot] || SLOTS.top;
    const isPressed = item.isStoreItem;
    const scale = (isPressed ? state.adjust.scale : item.fitAdjust?.scale || 1) * (slot === 'outerwear' && /trench|coat/i.test(item.title || '') ? 1.48 : 1);
    const offsetY = isPressed ? state.adjust.offsetY : item.fitAdjust?.offsetY || 0;

    let anchorY = lm.shoulderY * H;
    if (spec.anchor === 'head') anchorY = lm.headTopY * H;
    if (spec.anchor === 'waist') anchorY = lm.waistY * H;
    if (spec.anchor === 'ankle') anchorY = lm.ankleY * H;

    const targetW = W * lm.shoulderWidthRatio * spec.wScale * (slot === 'outerwear' && /trench|coat/i.test(item.title || '') ? 0.92 : scale);
    const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
    const drawW = targetW;
    const drawH = slot === 'outerwear' && /trench|coat/i.test(item.title || '') ? H * 0.56 * state.adjust.scale : Math.min(H * spec.hRel * 1.45, drawW * aspect);
    const x = lm.centerX * W - drawW / 2 + (slot === 'accessory' ? W * 0.16 : 0);
    const y = anchorY + spec.yRel * H + offsetY * H;

    ctx.save();
    ctx.shadowColor = 'rgba(17, 17, 17, 0.14)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(img, x, y, drawW, drawH);
    ctx.restore();
  }
}

function renderClosetTray() {
  const tray = el('closet-tray');
  const items = state.closet.filter((g) => g.category === state.activeCat);
  if (!items.length) {
    tray.innerHTML = '<div style="grid-column:span 3;font-size:11px;color:#5C5A56;">No items in this category yet.</div>';
    return;
  }
  tray.innerHTML = '';
  for (const g of items) {
    const selected = state.equipped[g.category]?.id === g.id;
    const btn = document.createElement('button');
    btn.className = `sp-garment-tile${selected ? ' selected' : ''}`;
    btn.type = 'button';
    const src = g.cutoutUrl.startsWith('/') ? `${state.apiBase}${g.cutoutUrl}` : g.cutoutUrl;
    btn.innerHTML = `<img src="${src}" alt="${g.title}" /><span>${g.title}</span>`;
    btn.addEventListener('click', () => {
      if (state.equipped[g.category]?.id === g.id) {
        delete state.equipped[g.category];
      } else {
        state.equipped[g.category] = g;
      }
      renderClosetTray();
      renderCanvas();
    });
    tray.appendChild(btn);
  }
}

function updateDetectedUI(item) {
  state.detectedItem = item;
  el('detected-img').src = item?.cutoutUrl || item?.imageUrl || '';
  el('detected-brand').textContent = (item?.brand || item?.storeName || 'ONLINE STORE').toUpperCase();
  el('detected-title').textContent = item?.title || 'Select a clothing item';
  el('detected-price').textContent = item?.priceUsd ? `$${item.priceUsd}` : '';
}

async function runCutoutAndTry() {
  if (!state.detectedItem?.imageUrl) {
    showBanner('No product image found yet. Click Pick and select a garment on the page.');
    return;
  }
  showBanner('Cutting out & pressing garment…');
  try {
    const fetchRes = await chrome.runtime.sendMessage({
      type: 'FETCH_IMAGE_DATA_URL',
      url: state.detectedItem.imageUrl,
    });
    if (!fetchRes?.ok) throw new Error(fetchRes?.error || 'Could not read image.');

    const pressRes = await chrome.runtime.sendMessage({
      type: 'API_PRESS_GARMENT',
      payload: {
        imageBase64: fetchRes.dataUrl,
        pressStrength: 55,
        brightnessBoost: 1.03,
        categoryHint: `${state.detectedItem.title} ${state.detectedItem.category}`,
      },
    });
    if (!pressRes?.ok) throw new Error(pressRes?.error || 'Processing failed.');

    const slot = pressRes.category || state.detectedItem.category || 'outerwear';
    state.pressedItem = {
      ...state.detectedItem,
      category: slot,
      cutoutUrl: pressRes.cutoutUrl,
      colorHex: pressRes.dominantColorHex,
      colorName: pressRes.dominantColorName,
      pressedScore: pressRes.pressedScore,
      fitAdjust: pressRes.fitAdjust,
      isStoreItem: true,
    };
    state.equipped[slot] = state.pressedItem;
    el('detected-img').src = pressRes.cutoutUrl;
    showBanner(`Pressed (${pressRes.pressedScore}% clean) · Paired on your model.`);
    renderCanvas();
  } catch (err) {
    showBanner(err.message || 'Unable to process image.');
  }
}

async function saveWishlist() {
  const target = state.pressedItem || state.detectedItem;
  if (!target?.cutoutUrl) {
    showBanner('Click "Cut Out & Try On" first to prepare this piece for your closet.');
    return;
  }
  showBanner('Saving to your ATELIER wishlist…');
  const res = await chrome.runtime.sendMessage({ type: 'API_SAVE_WISHLIST', payload: target });
  if (res?.ok) {
    showBanner('Saved to your ATELIER wishlist.');
  } else {
    showBanner(res?.error || 'Connect your Sync Key under Sync to save to your cloud closet.');
  }
}

async function syncCloset() {
  const res = await chrome.runtime.sendMessage({ type: 'API_SYNC_CLOSET' });
  if (res?.ok) {
    state.apiBase = res.apiBase || state.apiBase;
    state.model = res.model;
    state.closet = res.garments || [];
    el('btn-open-studio').href = `${state.apiBase}/`;
    el('sync-status').textContent = res.isDemo
      ? 'Studio Demo active — add your personal Sync Key from ATELIER → Extension to load your own model.'
      : `Synced personal model + ${state.closet.length} closet pieces.`;

    // Pre-equip clean base pairing if none yet
    if (!Object.keys(state.equipped).length && state.closet.length) {
      const top = state.closet.find((g) => g.category === 'top');
      const bottom = state.closet.find((g) => g.category === 'bottom');
      const shoe = state.closet.find((g) => g.category === 'footwear');
      if (top) state.equipped.top = top;
      if (bottom) state.equipped.bottom = bottom;
      if (shoe) state.equipped.footwear = shoe;
    }
    renderClosetTray();
    renderCanvas();
  } else {
    showBanner('Could not reach ATELIER server. Check your Studio URL in Sync settings.');
  }
}

async function init() {
  const stored = await chrome.storage.local.get(['apiBase', 'syncToken', 'pendingGarment']);
  if (stored.apiBase) {
    state.apiBase = stored.apiBase;
    el('input-api-base').value = stored.apiBase;
  }
  if (stored.syncToken) el('input-sync-token').value = stored.syncToken;

  await syncCloset();

  if (stored.pendingGarment) {
    updateDetectedUI(stored.pendingGarment);
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_CURRENT_PAGE' }, (res) => {
        if (res?.item?.imageUrl) updateDetectedUI(res.item);
      });
    }
  }

  el('btn-cutout-try').addEventListener('click', runCutoutAndTry);
  el('btn-wishlist').addEventListener('click', saveWishlist);
  el('btn-clear-outfit').addEventListener('click', () => {
    state.equipped = {};
    renderClosetTray();
    renderCanvas();
  });
  el('btn-pick').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'START_PICK_MODE' });
  });
  el('btn-settings').addEventListener('click', () => el('settings-drawer').classList.toggle('hidden'));
  el('btn-close-settings').addEventListener('click', () => el('settings-drawer').classList.add('hidden'));
  el('btn-save-settings').addEventListener('click', async () => {
    const apiBase = el('input-api-base').value.trim().replace(/\/+$/, '');
    const syncToken = el('input-sync-token').value.trim();
    await chrome.storage.local.set({ apiBase: apiBase || state.apiBase, syncToken });
    await syncCloset();
    el('settings-drawer').classList.add('hidden');
  });

  el('range-scale').addEventListener('input', (e) => {
    state.adjust.scale = Number(e.target.value);
    renderCanvas();
  });
  el('range-offset-y').addEventListener('input', (e) => {
    state.adjust.offsetY = Number(e.target.value);
    renderCanvas();
  });

  el('cat-tabs').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      el('cat-tabs').querySelectorAll('button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeCat = btn.dataset.cat;
      renderClosetTray();
    });
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.pendingGarment?.newValue) {
      updateDetectedUI(changes.pendingGarment.newValue);
      runCutoutAndTry();
    }
  });
}

init();
