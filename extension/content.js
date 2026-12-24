(() => {
  if (window.__atelierExtLoaded) return;
  window.__atelierExtLoaded = true;

  function inferCategory(text = '') {
    const t = text.toLowerCase();
    if (/coat|trench|blazer|jacket|bomber|parka|overshirt|chore|outerwear/.test(t)) return 'outerwear';
    if (/pant|trouser|jean|denim|skirt|short|chino|legging/.test(t)) return 'bottom';
    if (/shoe|sneaker|loafer|boot|heel|sandal|flat|mule/.test(t)) return 'footwear';
    if (/hat|cap|beanie|beret|bucket/.test(t)) return 'headwear';
    if (/bag|tote|scarf|belt|sunglass|watch/.test(t)) return 'accessory';
    if (/dress|gown|jumpsuit/.test(t)) return 'dress';
    return 'top';
  }

  function parsePrice(v) {
    if (typeof v === 'number') return Math.round(v);
    const m = String(v || '').replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
    return m ? Math.round(Number(m[1])) : 0;
  }

  function extractPageProduct() {
    let title = '';
    let brand = '';
    let priceUsd = 0;
    let imageUrl = '';
    let category = '';

    // 1. JSON-LD Product schema
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const s of scripts) {
      try {
        const json = JSON.parse(s.textContent || '{}');
        const list = Array.isArray(json) ? json : json['@graph'] || [json];
        const prod = list.find((x) => x && (x['@type'] === 'Product' || (Array.isArray(x['@type']) && x['@type'].includes('Product'))));
        if (prod) {
          title = title || prod.name || '';
          brand = brand || (typeof prod.brand === 'string' ? prod.brand : prod.brand?.name || '');
          const offer = Array.isArray(prod.offers) ? prod.offers[0] : prod.offers;
          if (offer?.price) priceUsd = parsePrice(offer.price);
          const img = Array.isArray(prod.image) ? prod.image[0] : prod.image;
          imageUrl = imageUrl || (typeof img === 'string' ? img : img?.url || '');
          category = category || prod.category || '';
          break;
        }
      } catch {
        // ignore invalid json-ld
      }
    }

    // 2. OpenGraph meta fallback
    const meta = (sel) => document.querySelector(sel)?.getAttribute('content') || '';
    title = title || meta('meta[property="og:title"]') || document.querySelector('h1')?.textContent?.trim() || document.title;
    brand = brand || meta('meta[property="og:site_name"]') || location.hostname.replace(/^www\./, '').split('.')[0];
    imageUrl = imageUrl || meta('meta[property="og:image"]');
    if (!priceUsd) priceUsd = parsePrice(meta('meta[property="product:price:amount"]') || meta('meta[property="og:price:amount"]'));

    // 3. Largest visible apparel photo heuristic
    if (!imageUrl) {
      let best = null;
      let bestArea = 0;
      for (const img of document.querySelectorAll('img')) {
        const r = img.getBoundingClientRect();
        const area = r.width * r.height;
        if (r.width >= 220 && r.height >= 240 && area > bestArea && img.src && /^https?:/.test(img.src)) {
          bestArea = area;
          best = img;
        }
      }
      if (best) imageUrl = best.currentSrc || best.src;
    }

    if (imageUrl) {
      try {
        imageUrl = new URL(imageUrl, location.href).toString();
      } catch {}
    }

    return {
      title: String(title || 'Detected Garment').trim().slice(0, 80),
      brand: String(brand || '').trim().slice(0, 50),
      storeName: location.hostname.replace(/^www\./, ''),
      sourceUrl: location.href,
      priceUsd,
      imageUrl,
      category: inferCategory(`${title} ${category} ${location.pathname}`),
    };
  }

  function looksLikeProductPage(item) {
    if (!item.imageUrl) return false;
    const text = `${location.pathname} ${document.title}`.toLowerCase();
    return /product|shop|item|coat|jacket|blazer|shirt|pant|trouser|jean|dress|skirt|shoe|loafer|sneaker|hat|cap|beanie|bag/.test(text);
  }

  function injectFloatingPill() {
    if (document.querySelector('.atelier-floating-pill')) return;
    const item = extractPageProduct();
    if (!looksLikeProductPage(item)) return;

    const btn = document.createElement('button');
    btn.className = 'atelier-floating-pill';
    btn.type = 'button';
    btn.innerHTML = `<span class="atelier-monogram">A</span><span>Try On</span>`;
    btn.addEventListener('click', () => {
      const fresh = extractPageProduct();
      chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL_WITH_ITEM', item: fresh });
    });
    document.body.appendChild(btn);
  }

  // Interactive "Pick Any Garment" cursor mode
  let pickActive = false;
  let hoveredImg = null;
  let bannerEl = null;

  function stopPickMode() {
    pickActive = false;
    if (hoveredImg) hoveredImg.classList.remove('atelier-pick-hover');
    hoveredImg = null;
    if (bannerEl) bannerEl.remove();
    bannerEl = null;
    document.removeEventListener('mouseover', onHover, true);
    document.removeEventListener('click', onPickClick, true);
    document.removeEventListener('keydown', onPickKey, true);
  }

  function onHover(e) {
    const img = e.target.closest('img');
    if (hoveredImg && hoveredImg !== img) hoveredImg.classList.remove('atelier-pick-hover');
    if (img) {
      hoveredImg = img;
      img.classList.add('atelier-pick-hover');
    }
  }

  function onPickClick(e) {
    const img = e.target.closest('img');
    if (!img) return;
    e.preventDefault();
    e.stopPropagation();
    const base = extractPageProduct();
    const picked = {
      ...base,
      imageUrl: img.currentSrc || img.src,
      title: (img.alt || base.title || 'Selected Piece').slice(0, 80),
      category: inferCategory(`${img.alt || ''} ${base.title}`),
    };
    stopPickMode();
    chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL_WITH_ITEM', item: picked });
  }

  function onPickKey(e) {
    if (e.key === 'Escape') stopPickMode();
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'EXTRACT_CURRENT_PAGE') {
      sendResponse({ ok: true, item: extractPageProduct() });
    } else if (msg.type === 'START_PICK_MODE') {
      if (!pickActive) {
        pickActive = true;
        bannerEl = document.createElement('div');
        bannerEl.className = 'atelier-pick-banner';
        bannerEl.textContent = 'Click any clothing image to try it on · Esc to cancel';
        document.body.appendChild(bannerEl);
        document.addEventListener('mouseover', onHover, true);
        document.addEventListener('click', onPickClick, true);
        document.addEventListener('keydown', onPickKey, true);
      }
      sendResponse({ ok: true });
    }
  });

  if (document.readyState === 'complete') {
    setTimeout(injectFloatingPill, 400);
  } else {
    window.addEventListener('load', () => setTimeout(injectFloatingPill, 400), { once: true });
  }
})();
