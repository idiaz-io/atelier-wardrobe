// ============================================================================
// ATELIER Landing Page Interactions
// Photorealistic AI Try-On Studio · Combo Render Cache · Scanned Inputs View
// ============================================================================

(() => {
  // 1. Duplicate Marquee Items for Seamless Infinite Loop
  const marqueeTrack = document.getElementById('marqueeTrack');
  if (marqueeTrack) {
    marqueeTrack.innerHTML += marqueeTrack.innerHTML;
  }

  // 2. Photorealistic AI Try-On Studio
  const AI_LOOKS = {
    trench: {
      id: 'trench',
      name: 'Parisian Autumn',
      renderSrc: './assets/renders/look-trench.jpg',
      fitLabel: 'Tailored Coat + Baggy Drape',
      sweepLabel: 'Rendering wool trench & pleated drape…',
      note: 'Renders realistic wool weight, open-coat layering over knitwear, and full baggy trouser drape—then caches this exact combination so revisiting it loads in 0 ms.',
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
      note: 'Preserves full baggy selvedge denim volume and ankle break while rendering natural specular highlights across the espresso calfskin bomber.',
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
      note: 'Maintains the boxy workwear drape of the olive twill chore jacket over a tucked poplin shirt and full-volume pleated wool trousers.',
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
      note: 'Balances an oversized charcoal wool shoulder line over knitwear and relaxed wide-leg indigo denim with seamless 3-point studio lighting.',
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
  let previewMode = 'rendered'; // 'rendered' | 'inputs'
  let renderTimer = null;

  // Preload all 4 AI render images so switching feels instantaneous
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
  const outfitLogicNote = document.getElementById('outfitLogicNote');
  const modeRenderedBtn = document.getElementById('modeRenderedBtn');
  const modeInputsBtn = document.getElementById('modeInputsBtn');

  function setPreviewMode(mode) {
    previewMode = mode;
    const isInputs = mode === 'inputs';
    inputsOverlay?.classList.toggle('is-open', isInputs);
    inputsOverlay?.setAttribute('aria-hidden', String(!isInputs));
    modeRenderedBtn?.classList.toggle('is-active', !isInputs);
    modeRenderedBtn?.setAttribute('aria-selected', String(!isInputs));
    modeInputsBtn?.classList.toggle('is-active', isInputs);
    modeInputsBtn?.setAttribute('aria-selected', String(isInputs));
  }

  function updateCardsUI() {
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
        .map(
          (p) =>
            `<div class="rail-thumb" title="${p.title} (${p.tag})"><img src="${p.src}" alt="${p.title}" /></div>`
        )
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
    const alreadyCached = renderedCache.has(lookId);
    const shouldAnimate = forceAnimate || !alreadyCached;

    if (renderTimer) {
      clearTimeout(renderTimer);
      renderTimer = null;
    }

    // Always jump back to AI Rendered view when selecting or replaying a render
    setPreviewMode('rendered');
    populatePieces(look);
    if (fitBadge) fitBadge.textContent = look.fitLabel;
    if (outfitLogicNote) {
      outfitLogicNote.innerHTML = `<strong>AI Try-On Engine:</strong> ${look.note}`;
    }

    if (shouldAnimate) {
      if (renderSweepLabel) renderSweepLabel.textContent = look.sweepLabel;
      if (cacheBadge) cacheBadge.textContent = '✦ AI Rendering…';
      aiViewport?.classList.remove('is-rendering');
      // Force reflow so sweep animation reliably restarts
      void aiViewport?.offsetWidth;
      aiViewport?.classList.add('is-rendering');

      renderTimer = setTimeout(() => {
        if (aiRenderImg) {
          aiRenderImg.src = look.renderSrc;
          aiRenderImg.alt = `${look.name} — Photorealistic AI-rendered outfit on ATELIER studio model`;
        }
        renderedCache.add(lookId);
        updateCardsUI();
        setTimeout(() => {
          aiViewport?.classList.remove('is-rendering');
          if (cacheBadge) cacheBadge.textContent = '● AI Rendered · Cached';
        }, 260);
      }, 420);
    } else {
      aiViewport?.classList.remove('is-rendering');
      if (aiRenderImg) {
        aiRenderImg.src = look.renderSrc;
        aiRenderImg.alt = `${look.name} — Photorealistic AI-rendered outfit on ATELIER studio model`;
      }
      if (cacheBadge) cacheBadge.textContent = '● Instant · Combo Cache';
      updateCardsUI();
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
    const nextId = LOOK_ORDER[(idx + 1) % LOOK_ORDER.length];
    selectLook(nextId);
  });

  document.getElementById('replayRenderBtn')?.addEventListener('click', () => {
    selectLook(activeLookId, { forceAnimate: true });
  });

  modeRenderedBtn?.addEventListener('click', () => setPreviewMode('rendered'));
  modeInputsBtn?.addEventListener('click', () => setPreviewMode('inputs'));

  // Initial render
  populatePieces(AI_LOOKS[activeLookId]);
  updateCardsUI();

  // 3. TestFlight Waitlist Form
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

  // 4. Subtle Scroll Reveal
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
