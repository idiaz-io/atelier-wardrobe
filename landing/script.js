// ============================================================================
// ATELIER Landing Page Interactions
// Theme Switcher · Live 3D Fitting Room · Alabaster/Obsidian Slider · Waitlist
// ============================================================================

(() => {
  // 1. Alabaster Light <-> Obsidian Dark Theme Toggle
  const root = document.documentElement;
  const themeBtn = document.getElementById('themeToggle');
  const themeLabel = document.getElementById('themeLabel');
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  function applyTheme(next) {
    root.setAttribute('data-theme', next);
    if (themeLabel) themeLabel.textContent = next === 'dark' ? 'Obsidian' : 'Alabaster';
    if (metaTheme) metaTheme.setAttribute('content', next === 'dark' ? '#0B0C0E' : '#F6F4F0');
    try {
      localStorage.setItem('atelier_landing_theme', next);
    } catch {
      // ignore storage errors
    }
  }

  try {
    const saved = localStorage.getItem('atelier_landing_theme');
    if (saved === 'dark' || saved === 'light') applyTheme(saved);
  } catch {
    // default light
  }

  themeBtn?.addEventListener('click', () => {
    const current = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // 2. Duplicate Marquee Items for Seamless Infinite Loop
  const marqueeTrack = document.getElementById('marqueeTrack');
  if (marqueeTrack) {
    marqueeTrack.innerHTML += marqueeTrack.innerHTML;
  }

  // 3. Interactive Live 3D Fitting Room Preview
  const MODELS = [
    { label: 'Studio I', src: './assets/models/editorial_f.webp' },
    { label: 'Studio II', src: './assets/models/editorial_m.webp' },
  ];
  let modelIdx = 0;

  const state = {
    outer: {
      id: 'trench',
      title: 'Wool Trench',
      silhouette: 'Tailored',
      src: './assets/cutouts/garment_trench.webp',
    },
    top: {
      id: 'knit',
      title: 'Cashmere Knit',
      silhouette: 'Relaxed',
      src: './assets/cutouts/garment_knit.webp',
    },
    bottom: {
      id: 'trousers',
      title: 'Pleated Trousers',
      silhouette: 'Baggy',
      src: './assets/cutouts/garment_trousers.webp',
    },
    shoes: {
      id: 'loafers',
      title: 'Penny Loafers',
      silhouette: 'Classic',
      src: './assets/cutouts/garment_loafers.webp',
    },
  };

  const layerEls = {
    outer: document.getElementById('layerOuter'),
    top: document.getElementById('layerTop'),
    bottom: document.getElementById('layerBottom'),
    shoes: document.getElementById('layerShoes'),
  };

  const stageModelImg = document.getElementById('stageModelImg');
  const activeModelLabel = document.getElementById('activeModelLabel');
  const equippedRail = document.getElementById('equippedRail');
  const fitBadge = document.getElementById('fitBadge');
  const cacheBadge = document.getElementById('cacheBadge');
  const outfitLogicNote = document.getElementById('outfitLogicNote');
  const seenCombos = new Set();

  function getComboKey() {
    return [modelIdx, state.outer?.id || '-', state.top?.id || '-', state.bottom?.id || '-', state.shoes?.id || '-'].join('|');
  }

  function renderStudio() {
    const m = MODELS[modelIdx];
    if (stageModelImg) stageModelImg.src = m.src;
    if (activeModelLabel) activeModelLabel.textContent = m.label;

    // Update layered transparent garment cutouts
    for (const slot of ['outer', 'top', 'bottom', 'shoes']) {
      const el = layerEls[slot];
      const item = state[slot];
      if (!el) continue;
      if (item?.src) {
        el.src = item.src;
        el.alt = item.title;
        el.setAttribute('data-garment', item.id || '');
        el.classList.add('is-visible');
      } else {
        el.removeAttribute('data-garment');
        el.classList.remove('is-visible');
      }
    }

    // Update active state on garment picker cards
    document.querySelectorAll('.garment-card').forEach((card) => {
      const slot = card.getAttribute('data-slot');
      const id = card.getAttribute('data-id');
      const isSelected = Boolean(slot && state[slot] && state[slot].id === id);
      card.classList.toggle('is-active', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    });

    // Update right-hand floating rail inside iPhone
    if (equippedRail) {
      equippedRail.innerHTML = '';
      for (const slot of ['outer', 'top', 'bottom', 'shoes']) {
        const item = state[slot];
        if (!item) continue;
        const thumb = document.createElement('div');
        thumb.className = 'rail-thumb';
        thumb.title = `${item.title} (${item.silhouette})`;
        const img = document.createElement('img');
        img.src = item.src;
        img.alt = item.title;
        thumb.appendChild(img);
        equippedRail.appendChild(thumb);
      }
    }

    // Update Silhouette & Cache Readout
    const silhouettes = [state.outer?.silhouette, state.bottom?.silhouette].filter(Boolean);
    if (fitBadge) {
      fitBadge.textContent = silhouettes.length ? silhouettes.join(' + ') : 'Minimal Base';
    }

    const comboKey = getComboKey();
    const isCached = seenCombos.has(comboKey);
    seenCombos.add(comboKey);
    if (cacheBadge) {
      cacheBadge.textContent = isCached ? '● Loaded from Combo Cache' : '● Instant Combo Ready';
    }

    if (outfitLogicNote) {
      const describePiece = (item, fallback) => {
        if (!item) return fallback;
        const sil = item.silhouette.toLowerCase();
        const title = item.title.toLowerCase();
        return title.includes(sil) ? title : `${sil} ${title}`;
      };
      const outerDesc = describePiece(state.outer, 'unlayered base');
      const bottomDesc = describePiece(state.bottom, 'tailored base');
      outfitLogicNote.innerHTML = `<strong>Silhouette Logic Active:</strong> Preserving ${bottomDesc} drape paired with your ${outerDesc} on ${m.label}.`;
    }
  }

  document.querySelectorAll('.garment-card').forEach((card) => {
    card.addEventListener('click', () => {
      const slot = card.getAttribute('data-slot');
      const id = card.getAttribute('data-id');
      if (!slot || !id) return;
      if (state[slot]?.id === id) {
        state[slot] = null;
      } else {
        state[slot] = {
          id,
          title: card.getAttribute('data-title') || '',
          silhouette: card.getAttribute('data-silhouette') || 'Tailored',
          src: card.getAttribute('data-src') || '',
        };
      }
      renderStudio();
    });
  });

  document.getElementById('switchModelBtn')?.addEventListener('click', () => {
    modelIdx = (modelIdx + 1) % MODELS.length;
    renderStudio();
  });

  document.getElementById('shuffleLookBtn')?.addEventListener('click', () => {
    for (const slot of ['outer', 'top', 'bottom', 'shoes']) {
      const cards = [...document.querySelectorAll(`.garment-card[data-slot="${slot}"]`)];
      if (!cards.length) continue;
      const pick = cards[Math.floor(Math.random() * cards.length)];
      state[slot] = {
        id: pick.getAttribute('data-id'),
        title: pick.getAttribute('data-title') || '',
        silhouette: pick.getAttribute('data-silhouette') || 'Tailored',
        src: pick.getAttribute('data-src') || '',
      };
    }
    renderStudio();
  });

  document.getElementById('clearLookBtn')?.addEventListener('click', () => {
    state.outer = {
      id: 'trench',
      title: 'Wool Trench',
      silhouette: 'Tailored',
      src: './assets/cutouts/garment_trench.webp',
    };
    state.top = {
      id: 'knit',
      title: 'Cashmere Knit',
      silhouette: 'Relaxed',
      src: './assets/cutouts/garment_knit.webp',
    };
    state.bottom = {
      id: 'trousers',
      title: 'Pleated Trousers',
      silhouette: 'Baggy',
      src: './assets/cutouts/garment_trousers.webp',
    };
    state.shoes = {
      id: 'loafers',
      title: 'Penny Loafers',
      silhouette: 'Classic',
      src: './assets/cutouts/garment_loafers.webp',
    };
    renderStudio();
  });

  renderStudio();

  // 4. Interactive Alabaster <-> Obsidian Comparison Slider
  const compareWrap = document.getElementById('compareWrap');
  const compareOverlay = document.getElementById('compareOverlay');
  const compareHandle = document.getElementById('compareHandle');
  let comparePct = 50;
  let dragging = false;

  function setCompare(pct) {
    comparePct = Math.max(5, Math.min(95, pct));
    if (compareOverlay) compareOverlay.style.clipPath = `inset(0 ${100 - comparePct}% 0 0)`;
    if (compareHandle) {
      compareHandle.style.left = `${comparePct}%`;
      compareHandle.setAttribute('aria-valuenow', String(Math.round(comparePct)));
    }
  }

  function updateFromClientX(clientX) {
    if (!compareWrap) return;
    const rect = compareWrap.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setCompare(pct);
  }

  compareWrap?.addEventListener('pointerdown', (e) => {
    dragging = true;
    compareWrap.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  });

  compareWrap?.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  });

  window.addEventListener('pointerup', () => {
    dragging = false;
  });

  compareHandle?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') setCompare(comparePct - 5);
    if (e.key === 'ArrowRight') setCompare(comparePct + 5);
  });

  setCompare(50);

  // 5. TestFlight Waitlist Form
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

  // 6. Subtle Scroll Reveal
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => obs.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }
})();
