// ============================================================================
// ATELIER Minimalist Landing Page — Subtle AI Outfit & Online Store Previews
// ============================================================================

(() => {
  const LOOKS = {
    trench: {
      render: './assets/renders/look-trench.jpg',
      cutout: './assets/cutouts/garment_trench.webp',
      label: 'From zara.com',
    },
    leather: {
      render: './assets/renders/look-leather.jpg',
      cutout: './assets/cutouts/garment_leather_jacket.webp',
      label: 'From cos.com',
    },
    chore: {
      render: './assets/renders/look-chore.jpg',
      cutout: './assets/cutouts/garment_olive_chore.webp',
      label: 'From uniqlo.com',
    },
    blazer: {
      render: './assets/renders/look-blazer.jpg',
      cutout: './assets/cutouts/garment_blazer.webp',
      label: 'From massimodutti.com',
    },
  };

  Object.values(LOOKS).forEach((l) => {
    const img = new Image();
    img.src = l.render;
  });

  // 1. Hero AI Try-On Switcher
  const heroStage = document.getElementById('heroStage');
  const heroModelImg = document.getElementById('heroModelImg');
  let switchTimer = null;

  document.querySelectorAll('.look-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-look');
      const look = id && LOOKS[id];
      if (!look || !heroModelImg) return;

      document.querySelectorAll('.look-pill').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });

      if (switchTimer) clearTimeout(switchTimer);
      heroStage?.classList.remove('is-switching');
      void heroStage?.offsetWidth;
      heroStage?.classList.add('is-switching');

      switchTimer = setTimeout(() => {
        heroModelImg.src = look.render;
        setTimeout(() => heroStage?.classList.remove('is-switching'), 220);
      }, 240);
    });
  });

  // 2. Story 2 Online Store Switcher
  const storeCutoutImg = document.getElementById('storeCutoutImg');
  const storeRenderImg = document.getElementById('storeRenderImg');
  const storeSourceLabel = document.getElementById('storeSourceLabel');

  document.querySelectorAll('.store-dot').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-store');
      const look = id && LOOKS[id];
      if (!look) return;

      document.querySelectorAll('.store-dot').forEach((b) => b.classList.toggle('is-active', b === btn));
      if (storeCutoutImg) storeCutoutImg.src = look.cutout;
      if (storeRenderImg) storeRenderImg.src = look.render;
      if (storeSourceLabel) storeSourceLabel.textContent = look.label;
    });
  });

  // 3. TestFlight Waitlist
  const form = document.getElementById('waitlistForm');
  const emailInput = document.getElementById('waitlistEmail');
  const statusEl = document.getElementById('waitlistStatus');

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (emailInput?.value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      if (statusEl) {
        statusEl.style.color = '#b34235';
        statusEl.textContent = 'Please enter a valid email address.';
      }
      emailInput?.focus();
      return;
    }
    if (statusEl) {
      statusEl.style.color = '';
      statusEl.textContent = `Invite request saved for ${val}.`;
    }
    if (emailInput) emailInput.value = '';
  });
})();
