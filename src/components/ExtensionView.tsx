import React, { useMemo, useState } from 'react';
import { Copy, Download, KeyRound, Search, ShoppingBag, Sparkles } from 'lucide-react';
import { TryOnCanvas } from './TryOnCanvas';
import { BrandMark } from './BrandMark';
import { apiExtractProductUrl, apiGenerateExtensionToken } from '../data/store';
import type { Garment, GarmentCategory, SimulatorItem, UserModel } from '../types';

interface ExtensionViewProps {
  model: UserModel;
  closet: Garment[];
  simulatorItems: SimulatorItem[];
  onSaveToWishlist: (item: Omit<Garment, 'id' | 'ownerId' | 'isFeatured' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onToast: (msg: string) => void;
}

export function ExtensionView({
  model,
  closet,
  simulatorItems,
  onSaveToWishlist,
  onToast,
}: ExtensionViewProps) {
  const [selectedStoreIdx, setSelectedStoreIdx] = useState(0);
  const [panelOpen, setPanelOpen] = useState(true);
  const [activeProduct, setActiveProduct] = useState<SimulatorItem | null>(simulatorItems[0] || null);
  const [customUrl, setCustomUrl] = useState('');
  const [extracting, setExtracting] = useState(false);

  const [trayCat, setTrayCat] = useState<GarmentCategory>('bottom');
  const [storeItemEquipped, setStoreItemEquipped] = useState(true);
  const [storeScale, setStoreScale] = useState(1.0);
  const [syncToken, setSyncToken] = useState('');
  const [tokenBusy, setTokenBusy] = useState(false);

  const currentItem = activeProduct || simulatorItems[selectedStoreIdx] || simulatorItems[0];

  const [pairedIds, setPairedIds] = useState<Partial<Record<GarmentCategory, string>>>(() => {
    const defTop = closet.find((g) => g.category === 'top');
    const defBottom = closet.find((g) => g.category === 'bottom');
    const defShoe = closet.find((g) => g.category === 'footwear');
    return {
      top: defTop?.id,
      bottom: defBottom?.id,
      footwear: defShoe?.id,
    };
  });

  const equippedMap = useMemo(() => {
    const map: Partial<Record<GarmentCategory, Garment>> = {};
    for (const [cat, id] of Object.entries(pairedIds)) {
      const found = closet.find((g) => g.id === id);
      if (found) map[cat as GarmentCategory] = found;
    }
    if (storeItemEquipped && currentItem) {
      map[currentItem.category] = {
        id: currentItem.id,
        ownerId: 'store',
        creatorHandle: currentItem.storeName,
        title: currentItem.title,
        brand: currentItem.brand,
        category: currentItem.category,
        colorHex: currentItem.colorHex,
        colorName: currentItem.colorName,
        season: 'All-Season',
        priceUsd: currentItem.priceUsd,
        storeName: currentItem.storeName,
        sourceUrl: currentItem.sourceUrl,
        size: currentItem.sizes[1] || currentItem.sizes[0] || 'M',
        fitNotes: currentItem.description,
        cutoutUrl: currentItem.cutoutUrl,
        originalUrl: currentItem.imageUrl,
        pressedScore: 98,
        fitAdjust: { scale: storeScale, offsetX: 0, offsetY: 0, tuck: currentItem.category === 'top' },
        isPublic: false,
        isFeatured: false,
        isWishlist: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    }
    return map;
  }, [pairedIds, closet, storeItemEquipped, currentItem, storeScale]);

  const trayItems = useMemo(() => closet.filter((g) => g.category === trayCat), [closet, trayCat]);

  const handleExtractUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.trim()) return;
    setExtracting(true);
    try {
      const prod = await apiExtractProductUrl(customUrl.trim());
      setActiveProduct({
        id: `ext_${Date.now()}`,
        storeDomain: prod.storeName,
        storeName: prod.storeName,
        breadcrumb: 'Live URL Capture',
        title: prod.title,
        brand: prod.brand,
        priceUsd: prod.priceUsd || 0,
        category: prod.category || 'outerwear',
        colorHex: prod.dominantColorHex || '#4A4B4E',
        colorName: prod.dominantColorName || 'Charcoal',
        sizes: ['S', 'M', 'L'],
        imageUrl: prod.imageUrl,
        cutoutUrl: prod.cutoutUrl,
        sourceUrl: prod.sourceUrl,
        description: 'Pulled from the product page and cleaned for preview.',
      });
      setStoreItemEquipped(true);
      setPanelOpen(true);
      onToast(`Loaded "${prod.title}" onto your model.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to fetch that link.');
    } finally {
      setExtracting(false);
    }
  };

  const handleGenerateToken = async () => {
    setTokenBusy(true);
    try {
      const tok = await apiGenerateExtensionToken();
      setSyncToken(tok);
      onToast('Sync key ready — paste it inside the Chrome extension.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Sign in first to get your closet sync key.');
    } finally {
      setTokenBusy(false);
    }
  };

  const handleWishlistSave = async () => {
    if (!currentItem) return;
    await onSaveToWishlist({
      creatorHandle: currentItem.storeName,
      title: currentItem.title,
      brand: currentItem.brand,
      category: currentItem.category,
      colorHex: currentItem.colorHex,
      colorName: currentItem.colorName,
      season: 'All-Season',
      priceUsd: currentItem.priceUsd,
      storeName: currentItem.storeName,
      sourceUrl: currentItem.sourceUrl,
      size: currentItem.sizes[1] || 'M',
      fitNotes: currentItem.description,
      cutoutUrl: currentItem.cutoutUrl,
      originalUrl: '',
      pressedScore: 98,
      fitAdjust: { scale: storeScale, offsetX: 0, offsetY: 0, tuck: false },
      isPublic: false,
      isWishlist: true,
    });
  };

  return (
    <section>
      <div className="ext-hero">
        <div>
          <span className="eyebrow">Chrome Browser Extension</span>
          <h1 className="editorial-h1" style={{ marginTop: 4 }}>
            Try on store finds with clothes you already own.
          </h1>
          <p style={{ color: 'var(--ink-secondary)', maxWidth: 620, marginTop: 10, lineHeight: 1.6 }}>
            Add the ATELIER Chrome Extension to detect jackets, tops, or trousers while shopping online, preview how
            they look on your saved photo, and pair them with items already hanging in your closet.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 22 }}>
            <a id="btn-download-extension" href="/api/extension/download" className="btn btn-primary">
              <Download size={14} /> Download Chrome Extension
            </a>
            <button
              id="btn-gen-sync-token"
              type="button"
              className="btn btn-secondary"
              onClick={handleGenerateToken}
              disabled={tokenBusy}
            >
              <KeyRound size={14} /> {tokenBusy ? 'Creating…' : 'Get Closet Sync Key'}
            </button>
          </div>
          {syncToken && (
            <div style={{ marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'var(--bg-studio)', border: '1px solid var(--border-strong)', borderRadius: 4 }}>
              <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{syncToken}</code>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  navigator.clipboard?.writeText(syncToken).catch(() => {});
                  onToast('Copied closet sync key.');
                }}
              >
                <Copy size={12} /> Copy
              </button>
            </div>
          )}
        </div>

        <div className="ext-steps">
          <div className="eyebrow" style={{ fontSize: 10 }}>Quick Setup (About 1 Minute)</div>
          <div className="ext-step-row">
            <span className="ext-step-num">01</span>
            <span>Download and unzip <strong>atelier-chrome-extension.zip</strong> (already linked to your studio).</span>
          </div>
          <div className="ext-step-row">
            <span className="ext-step-num">02</span>
            <span>Open <strong>chrome://extensions</strong>, turn on <strong>Developer mode</strong>, and choose <strong>Load unpacked</strong>.</span>
          </div>
          <div className="ext-step-row">
            <span className="ext-step-num">03</span>
            <span>Right-click any jacket or shirt while shopping and click <strong>Try on with ATELIER</strong>.</span>
          </div>
        </div>
      </div>

      {/* Live Interactive Demo */}
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <span className="eyebrow">Live Interactive Demo</span>
          <h2 className="editorial-h2">See how the Chrome side panel works while shopping</h2>
        </div>
        <div className="pill-row">
          {simulatorItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`filter-pill${currentItem?.id === item.id ? ' active' : ''}`}
              onClick={() => {
                setSelectedStoreIdx(idx);
                setActiveProduct(item);
                setStoreItemEquipped(true);
              }}
            >
              {item.brand}
            </button>
          ))}
        </div>
      </div>

      {currentItem && (
        <div className="simulator-shell">
          <div className="simulator-chrome-bar">
            <div className="chrome-dots"><span /><span /><span /></div>
            <form className="chrome-url-input" onSubmit={handleExtractUrl}>
              <input
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder={`Paste any real product URL or browse ${currentItem.storeDomain}`}
              />
              <button type="submit" className="btn btn-secondary btn-sm" disabled={extracting}>
                <Search size={12} /> {extracting ? 'Loading…' : 'Try Link'}
              </button>
            </form>
            <button
              id="btn-toggle-sim-panel"
              type="button"
              className={`btn btn-sm ${panelOpen ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPanelOpen((v) => !v)}
            >
              <Sparkles size={12} /> {panelOpen ? 'Hide Side Panel' : 'Open Side Panel'}
            </button>
          </div>

          <div className={`simulator-body${panelOpen ? '' : ' panel-closed'}`}>
            {/* Simulated Online Store Page */}
            <div className="store-page">
              <div className="store-img-stage">
                <img src={currentItem.imageUrl} alt={currentItem.title} />
                <button
                  type="button"
                  className="floating-ext-pill"
                  onClick={() => {
                    setStoreItemEquipped(true);
                    setPanelOpen(true);
                    onToast(`Opened "${currentItem.title}" in the side panel.`);
                  }}
                >
                  <BrandMark size={18} />
                  Try On
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="meta-mono">{currentItem.storeName} · {currentItem.breadcrumb}</div>
                <div>
                  <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-secondary)' }}>
                    {currentItem.brand}
                  </div>
                  <h3 className="editorial-h2" style={{ marginTop: 4 }}>{currentItem.title}</h3>
                </div>
                <div style={{ fontSize: 18, fontWeight: 500 }}>${currentItem.priceUsd} USD</div>
                <p style={{ color: 'var(--ink-secondary)', fontSize: 13.5, margin: 0, lineHeight: 1.55 }}>
                  {currentItem.description}
                </p>
                <div>
                  <div className="meta-mono" style={{ marginBottom: 8 }}>Select Size</div>
                  <div className="pill-row">
                    {currentItem.sizes.map((sz, i) => (
                      <span key={sz} className={`filter-pill${i === 1 ? ' active' : ''}`}>{sz}</span>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setStoreItemEquipped(true);
                      setPanelOpen(true);
                    }}
                  >
                    <ShoppingBag size={14} /> Pair With My Closet
                  </button>
                </div>
              </div>
            </div>

            {/* Simulated ATELIER Extension Side Panel */}
            {panelOpen && (
              <aside className="sim-sidepanel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottom: '1px solid var(--border-hairline)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <BrandMark size={20} />
                    <span style={{ fontFamily: 'var(--font-serif)', letterSpacing: '0.2em', fontSize: 14 }}>ATELIER</span>
                  </div>
                  <span className="meta-mono" style={{ fontSize: 10 }}>Side Panel</span>
                </div>

                <div style={{ background: 'var(--bg-studio)', border: '1px solid var(--border-hairline)', borderRadius: 4, padding: 10, display: 'flex', gap: 10, alignItems: 'center' }}>
                  <img src={currentItem.cutoutUrl} alt={currentItem.title} style={{ width: 46, height: 58, objectFit: 'contain', background: '#fff', borderRadius: 2, padding: 3 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="meta-mono" style={{ fontSize: 9 }}>Found on page</div>
                    <div style={{ fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {currentItem.title}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${storeItemEquipped ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setStoreItemEquipped((v) => !v)}
                      >
                        {storeItemEquipped ? 'Wearing' : 'Put On'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleWishlistSave}
                      >
                        Save to Wishlist
                      </button>
                    </div>
                  </div>
                </div>

                <div style={{ border: '1px solid var(--border-hairline)', borderRadius: 4, overflow: 'hidden' }}>
                  <TryOnCanvas
                    model={model}
                    equipped={equippedMap}
                    fitOverrides={{
                      [currentItem.id]: { scale: storeScale, offsetX: 0, offsetY: 0, tuck: false },
                    }}
                    backdrop="alabaster"
                  />
                </div>

                <label className="slider-field">
                  Fit Scale ({Math.round(storeScale * 100)}%)
                  <input
                    type="range"
                    min={0.8}
                    max={1.25}
                    step={0.02}
                    value={storeScale}
                    onChange={(e) => setStoreScale(Number(e.target.value))}
                  />
                </label>

                <div>
                  <div className="meta-mono" style={{ marginBottom: 6 }}>Pair With Your Closet</div>
                  <div className="pill-row" style={{ marginBottom: 8 }}>
                    {(['bottom', 'top', 'footwear', 'headwear'] as GarmentCategory[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`filter-pill${trayCat === c ? ' active' : ''}`}
                        style={{ padding: '4px 9px', fontSize: 10 }}
                        onClick={() => setTrayCat(c)}
                      >
                        {c === 'footwear' ? 'Shoes' : c === 'headwear' ? 'Hats' : `${c.charAt(0).toUpperCase() + c.slice(1)}s`}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {trayItems.slice(0, 6).map((g) => {
                      const active = pairedIds[g.category] === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() =>
                            setPairedIds((prev) => ({
                              ...prev,
                              [g.category]: prev[g.category] === g.id ? undefined : g.id,
                            }))
                          }
                          style={{
                            border: active ? '1px solid var(--ink-primary)' : '1px solid var(--border-hairline)',
                            background: active ? '#fff' : 'var(--bg-studio)',
                            borderRadius: 4,
                            padding: 5,
                            textAlign: 'center',
                          }}
                        >
                          <img src={g.cutoutUrl} alt={g.title} style={{ width: '100%', height: 56, objectFit: 'contain' }} />
                          <div style={{ fontSize: 9.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                            {g.colorName}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </aside>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
