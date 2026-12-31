// ============================================================================
// ATELIER Compact Visual-First Landing Page
// 4-Tab Visual Workbench · Photorealistic AI Try-On · Online Store Simulator
// ============================================================================

(() => {
  // 1. Unified 4-Tab Workbench Switcher (also wired to Hero tiles & Nav links)
  const tabs = document.querySelectorAll('.hub-tab');
  const panels = document.querySelectorAll('.hub-panel');

  function activateTab(tabId, { scrollToWorkbench = false } = {}) {
    tabs.forEach((btn) => {
      const isMatch = btn.getAttribute('data-tab') === tabId;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });
    panels.forEach((panel) => {
      panel.classList.toggle('is-active', panel.id === `panel-${tabId}`);
    });
    if (scrollToWorkbench) {
      document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-tab');
      if (id) activateTab(id);
    });
  });

  document.querySelectorAll('[data-jump-tab]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const id = el.getAttribute('data-jump-tab');
      if (!id) return;
      if (el.tagName === 'A') e.preventDefault();
      activateTab(id, { scrollToWorkbench: true });
    });
  });

  // 2. Tab 1 — Photorealistic AI Try-On Studio
  const AI_LOOKS = {
    trench: {
      id: 'trench',
      name: 'Parisian Autumn',
      renderSrc: './assets/renders/look-trench.jpg',
      fitLabel: 'Tailored Coat + Baggy Drape',
      sweepLabel: 'Rendering wool trench & pleated drape…',
      storeBrand: 'ZARA',
      storePrice: '$249',
      storeHost: 'zara.com',
      heroCutout: './assets/cutouts/garment_trench.webp',
      heroTitle: 'Double-Breasted Trench',
      pieces: [
        { title: 'Wool Trench', tag: 'Outerwear · Tailored', src: './assets/cutouts/garment_trench.webp' },
        { title: 'Cashmere Knit', tag: 'Top · Relaxed', src: './assets/cutouts/garment_knit.webp' },
        { title: 'Pleated Trousers', tag: 'Bottom · Baggy', src: './assets/cutouts/garment_trousers.webp' },
        { title: 'Penny Loafers', tag: 'Footwear · Classic', src: './assets/cutouts/garment_loafers.webp' },
      ],
    },
    leather: {
      id: 'leather',
      name: 'Downtown Leather',
      renderSrc: './assets/renders/look-leather.jpg',
      fitLabel: 'Relaxed Leather + Wide-Leg',
      sweepLabel: 'Rendering leather grain & wide-leg denim…',
      storeBrand: 'COS',
      storePrice: '$490',
      storeHost: 'cos.com',
      heroCutout: './assets/cutouts/garment_leather_jacket.webp',
      heroTitle: 'Espresso Leather Bomber',
      pieces: [
        { title: 'Leather Bomber', tag: 'Outerwear · Relaxed', src: './assets/cutouts/garment_leather_jacket.webp' },
        { title: 'Heavyweight Tee', tag: 'Top · Boxy', src: './assets/cutouts/garment_tee.webp' },
        { title: 'Wide-Leg Denim', tag: 'Bottom · Wide-Leg', src: './assets/cutouts/garment_denim.webp' },
        { title: 'Studio Sneakers', tag: 'Footwear · Low-Top', src: './assets/cutouts/garment_sneakers.webp' },
      ],
    },
    chore: {
      id: 'chore',
      name: 'Tokyo Utility',
      renderSrc: './assets/renders/look-chore.jpg',
      fitLabel: 'Boxy Chore + Loose Pleat',
      sweepLabel: 'Rendering twill structure & loose pleats…',
      storeBrand: 'UNIQLO U',
      storePrice: '$89',
      storeHost: 'uniqlo.com',
      heroCutout: './assets/cutouts/garment_olive_chore.webp',
      heroTitle: 'Olive Utility Chore Jacket',
      pieces: [
        { title: 'Olive Chore', tag: 'Outerwear · Boxy', src: './assets/cutouts/garment_olive_chore.webp' },
        { title: 'Poplin Shirt', tag: 'Top · Tailored', src: './assets/cutouts/garment_shirt.webp' },
        { title: 'Pleated Trousers', tag: 'Bottom · Baggy', src: './assets/cutouts/garment_trousers.webp' },
        { title: 'Penny Loafers', tag: 'Footwear · Classic', src: './assets/cutouts/garment_loafers.webp' },
      ],
    },
    blazer: {
      id: 'blazer',
      name: 'Modern Tailoring',
      renderSrc: './assets/renders/look-blazer.jpg',
      fitLabel: 'Oversized Blazer + Wide-Leg',
      sweepLabel: 'Rendering structured wool & relaxed denim…',
      storeBrand: 'MASSIMO DUTTI',
      storePrice: '$299',
      storeHost: 'massimodutti.com',
      heroCutout: './assets/cutouts/garment_blazer.webp',
      heroTitle: 'Oversized Charcoal Blazer',
      pieces: [
        { title: 'Charcoal Blazer', tag: 'Outerwear · Oversized', src: './assets/cutouts/garment_blazer.webp' },
        { title: 'Cashmere Knit', tag: 'Top · Relaxed', src: './assets/cutouts/garment_knit.webp' },
        { title: 'Wide-Leg Denim', tag: 'Bottom · Wide-Leg', src: './assets/cutouts/garment_denim.webp' },
        { title: 'Studio Sneakers', tag: 'Footwear · Low-Top', src: './assets/cutouts/garment_sneakers.webp' },
      ],
    },
  };

  const LOOK_ORDER = ['trench', 'leather', 'chore', 'blazer'];
  const renderedCache = new Set(['trench']);
  let activeLookId = 'trench';
  let renderTimer = null;

  // Preload renders for silky transitions
  LOOK_ORDER.forEach((id) => {
    const img = new Image();
    img.src = AI_LOOKS[id].renderSrc;
  });

  const aiViewport = document.getElementById('aiViewport');
  const aiRenderImg = document.getElementById('aiRenderImg');
  const renderSweepLabel = document.getElementById('renderSweepLabel');
  const inputsOverlay = document.getElementById('inputsOverlay');
  const inputsFlatlay = document.getElementById('inputsFlatlay');
  const equippedRail = document.getElementById('equippedRail');
  const pieceStrip = document.getElementById('pieceStrip');
  const fitBadge = document.getElementById('fitBadge');
  const cacheBadge = document.getElementById('cacheBadge');
  const modeRenderedBtn = document.getElementById('modeRenderedBtn');
  const modeInputsBtn = document.getElementById('modeInputsBtn');

  function setPreviewMode(mode) {
    const isInputs = mode === 'inputs';
    inputsOverlay?.classList.toggle('is-open', isInputs);
    inputsOverlay?.setAttribute('aria-hidden', String(!isInputs));
    modeRenderedBtn?.classList.toggle('is-active', !isInputs);
    modeRenderedBtn?.setAttribute('aria-selected', String(!isInputs));
    modeInputsBtn?.classList.toggle('is-active', isInputs);
    modeInputsBtn?.setAttribute('aria-selected', String(isInputs));
  }

  function updateLookCards() {
    document.querySelectorAll('.look-card').forEach((card) => {
      const id = card.getAttribute('data-look');
      card.classList.toggle('is-active', id === activeLookId);
      const badge = card.querySelector(`[data-status-for="${id}"]`);
      if (badge) {
        const cached = renderedCache.has(id);
        badge.textContent = cached ? '● Cached' : 'Tap to Render';
        badge.classList.toggle('is-cached', cached);
      }
    });
  }

  function populatePieces(look) {
    if (equippedRail) {
      equippedRail.innerHTML = look.pieces
        .map((p) => `<div class="rail-thumb" title="${p.title}"><img src="${p.src}" alt="${p.title}" /></div>`)
        .join('');
    }
    if (pieceStrip) {
      pieceStrip.innerHTML = look.pieces
        .map(
          (p) =>
            `<div class="piece-chip"><img src="${p.src}" alt="${p.title}" /><strong>${p.title}</strong><span>${p.tag}</span></div>`
        )
        .join('');
    }
    if (inputsFlatlay) {
      inputsFlatlay.innerHTML = look.pieces
        .map(
          (p) =>
            `<div class="flatlay-tile"><img src="${p.src}" alt="${p.title}" /><strong>${p.title}</strong><span>${p.tag}</span></div>`
        )
        .join('');
    }
  }

  function selectLook(lookId, { forceAnimate = false } = {}) {
    const look = AI_LOOKS[lookId];
    if (!look) return;
    activeLookId = lookId;
    const shouldAnimate = forceAnimate || !renderedCache.has(lookId);

    if (renderTimer) {
      clearTimeout(renderTimer);
      renderTimer = null;
    }

    setPreviewMode('rendered');
    populatePieces(look);
    if (fitBadge) fitBadge.textContent = look.fitLabel;

    if (shouldAnimate) {
      if (renderSweepLabel) renderSweepLabel.textContent = look.sweepLabel;
      if (cacheBadge) cacheBadge.textContent = '✦ AI Rendering…';
      aiViewport?.classList.remove('is-rendering');
      void aiViewport?.offsetWidth;
      aiViewport?.classList.add('is-rendering');

      renderTimer = setTimeout(() => {
        if (aiRenderImg) {
          aiRenderImg.src = look.renderSrc;
          aiRenderImg.alt = `${look.name} — Photorealistic AI-rendered outfit`;
        }
        renderedCache.add(lookId);
        updateLookCards();
        setTimeout(() => {
          aiViewport?.classList.remove('is-rendering');
          if (cacheBadge) cacheBadge.textContent = '● AI Rendered · Cached';
        }, 240);
      }, 400);
    } else {
      aiViewport?.classList.remove('is-rendering');
      if (aiRenderImg) {
        aiRenderImg.src = look.renderSrc;
        aiRenderImg.alt = `${look.name} — Photorealistic AI-rendered outfit`;
      }
      if (cacheBadge) cacheBadge.textContent = '● Instant · Combo Cache';
      updateLookCards();
    }
  }

  document.querySelectorAll('.look-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-look');
      if (id) selectLook(id);
    });
  });

  document.getElementById('shuffleLookBtn')?.addEventListener('click', () => {
    const idx = LOOK_ORDER.indexOf(activeLookId);
    selectLook(LOOK_ORDER[(idx + 1) % LOOK_ORDER.length]);
  });

  document.getElementById('replayRenderBtn')?.addEventListener('click', () => {
    selectLook(activeLookId, { forceAnimate: true });
  });

  modeRenderedBtn?.addEventListener('click', () => setPreviewMode('rendered'));
  modeInputsBtn?.addEventListener('click', () => setPreviewMode('inputs'));

  populatePieces(AI_LOOKS[activeLookId]);
  updateLookCards();

  // 3. Tab 3 — Interactive Online Store URL -> Try On Model
  const storeUrlForm = document.getElementById('storeUrlForm');
  const storeUrlInput = document.getElementById('storeUrlInput');
  const webResultPill = document.getElementById('webResultPill');
  const webRenderImg = document.getElementById('webRenderImg');
  const webCutoutImg = document.getElementById('webCutoutImg');
  const webCutoutTitle = document.getElementById('webCutoutTitle');
  const webCutoutMeta = document.getElementById('webCutoutMeta');

  function selectStoreItem(storeId, customHost) {
    const look = AI_LOOKS[storeId] || AI_LOOKS.trench;
    document.querySelectorAll('.store-card').forEach((c) => {
      c.classList.toggle('is-active', c.getAttribute('data-store') === look.id);
    });
    const host = customHost || look.storeHost;
    if (webResultPill) webResultPill.textContent = `✦ Extracted from ${host} → On Your Model`;
    if (webRenderImg) webRenderImg.src = look.renderSrc;
    if (webCutoutImg) webCutoutImg.src = look.heroCutout;
    if (webCutoutTitle) webCutoutTitle.textContent = look.heroTitle;
    if (webCutoutMeta) webCutoutMeta.textContent = `${look.storeBrand} · ${look.storePrice} · Saved to Wishlist`;
  }

  document.querySelectorAll('.store-card').forEach((card) => {
    card.addEventListener('click', () => {
      const storeId = card.getAttribute('data-store');
      const url = card.getAttribute('data-url');
      if (storeUrlInput && url) storeUrlInput.value = url;
      if (storeId) selectStoreItem(storeId);
    });
  });

  storeUrlForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = (storeUrlInput?.value || '').trim().toLowerCase();
    let host = 'store.com';
    try {
      const parsed = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
      host = parsed.hostname.replace(/^www\./, '') || host;
    } catch {
      host = raw.split('/')[0] || 'online store';
    }
    if (/leather|bomber|cos/.test(raw)) {
      selectStoreItem('leather', host);
    } else if (/chore|olive|uniqlo|jacket/.test(raw)) {
      selectStoreItem('chore', host);
    } else if (/blazer|suit|massimo|charcoal/.test(raw)) {
      selectStoreItem('blazer', host);
    } else {
      selectStoreItem('trench', host);
    }
  });

  // 4. TestFlight Waitlist Form
  const waitlistForm = document.getElementById('waitlistForm');
  const waitlistEmail = document.getElementById('waitlistEmail');
  const waitlistStatus = document.getElementById('waitlistStatus');

  waitlistForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (waitlistEmail?.value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      if (waitlistStatus) {
        waitlistStatus.style.color = '#b34235';
        waitlistStatus.textContent = 'Please enter a valid Apple ID email address.';
      }
      waitlistEmail?.focus();
      return;
    }
    if (waitlistStatus) {
      waitlistStatus.style.color = '';
      waitlistStatus.textContent = `Invite request noted for ${val} — we’ll send your ATELIER TestFlight link shortly.`;
    }
    if (waitlistEmail) waitlistEmail.value = '';
  });
})();
