import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Plus, Search, Trash2, X } from 'lucide-react';
import type { Garment, GarmentCategory } from '../types';

interface WardrobeViewProps {
  myGarments: Garment[];
  showcaseGarments: Garment[];
  currentUserId: string | null;
  onAddGarment: () => void;
  onTryOn: (g: Garment) => void;
  onUpdateGarment: (id: string, patch: Partial<Garment>) => Promise<void>;
  onDeleteGarment: (id: string) => Promise<void>;
}

const CATS: Array<{ id: GarmentCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'outerwear', label: 'Outerwear' },
  { id: 'top', label: 'Tops' },
  { id: 'bottom', label: 'Bottoms' },
  { id: 'footwear', label: 'Shoes' },
  { id: 'headwear', label: 'Hats' },
  { id: 'accessory', label: 'Bags' },
];

const RAIL_GROUPS: Array<{ id: string; title: string; cats: GarmentCategory[] }> = [
  { id: 'outerwear', title: 'Outerwear', cats: ['outerwear'] },
  { id: 'tops', title: 'Tops & Knits', cats: ['top', 'dress'] },
  { id: 'bottoms', title: 'Trousers & Skirts', cats: ['bottom'] },
  { id: 'footwear', title: 'Footwear', cats: ['footwear'] },
  { id: 'acc', title: 'Hats & Bags', cats: ['headwear', 'accessory'] },
];

export function WardrobeView({
  myGarments,
  showcaseGarments,
  currentUserId,
  onAddGarment,
  onTryOn,
  onUpdateGarment,
  onDeleteGarment,
}: WardrobeViewProps) {
  const [scope, setScope] = useState<'all' | 'mine' | 'wishlist' | 'archive'>('all');
  const [filterCat, setFilterCat] = useState<GarmentCategory | 'all'>('all');
  const [colorFilter, setColorFilter] = useState<string>('All');
  const [queryText, setQueryText] = useState('');
  const [selected, setSelected] = useState<Garment | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  const combined = useMemo(() => {
    const ids = new Set(myGarments.map((g) => g.id));
    return [...myGarments, ...showcaseGarments.filter((g) => !ids.has(g.id))];
  }, [myGarments, showcaseGarments]);

  const wishlistCount = useMemo(() => combined.filter((g) => g.isWishlist).length, [combined]);

  const colorOptions = useMemo(() => {
    const seen = new Map<string, string>();
    combined.forEach((g) => {
      if (g.colorName && !seen.has(g.colorName)) {
        seen.set(g.colorName, g.colorHex || '#888888');
      }
    });
    return [...seen.entries()].slice(0, 10);
  }, [combined]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return combined.filter((g) => {
      if (scope === 'mine' && !(currentUserId && g.ownerId === currentUserId)) return false;
      if (scope === 'wishlist' && !g.isWishlist) return false;
      if (scope === 'archive' && currentUserId && g.ownerId === currentUserId) return false;
      if (filterCat !== 'all' && g.category !== filterCat) return false;
      if (colorFilter !== 'All' && g.colorName !== colorFilter) return false;
      if (!q) return true;
      return `${g.title} ${g.brand} ${g.colorName} ${g.storeName} ${g.season}`.toLowerCase().includes(q);
    });
  }, [combined, scope, filterCat, colorFilter, queryText, currentUserId]);

  const isOwner = (g: Garment) => Boolean(currentUserId && g.ownerId === currentUserId);

  const renderTile = (g: Garment, idx: number) => (
    <motion.div
      key={g.id}
      className="float-garment-tile"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.25), ease: [0.22, 1, 0.36, 1] }}
      onClick={() => {
        setShowOriginal(false);
        setSelected(g);
      }}
    >
      <div className="float-garment-art">
        <img src={g.cutoutUrl} alt={g.title} loading="lazy" />
        <button
          type="button"
          className="float-wear-pill"
          onClick={(e) => {
            e.stopPropagation();
            onTryOn(g);
          }}
        >
          Wear
        </button>
      </div>
      <div className="float-garment-caption">
        <span className="float-garment-title">{g.title}</span>
        <span className="float-garment-sub">
          <span className="color-dot" style={{ background: g.colorHex }} />
          {g.colorName}
        </span>
      </div>
    </motion.div>
  );

  const showRails = filterCat === 'all' && colorFilter === 'All' && !queryText.trim();

  return (
    <section>
      <div className="closet-header">
        <div>
          <span className="eyebrow">My Closet · {combined.length} Pieces</span>
          <h1 className="editorial-h1">Floating archive.</h1>
        </div>
        <button id="btn-wardrobe-add" type="button" className="btn btn-primary" onClick={onAddGarment}>
          <Plus size={14} /> Scan Clothes
        </button>
      </div>

      {myGarments.length === 0 && (
        <div className="closet-onboarding-strip">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="closet-onboarding-pair" aria-hidden="true">
              <img src="/assets/studio/sample_wrinkled_jacket.jpg" alt="" className="raw" />
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>→</span>
              <img src="/assets/cutouts/garment_olive_chore.webp" alt="" className="clean" />
            </div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}>Showing the starter edit</div>
              <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                Snap a piece from your room and it appears right here, pressed and ready to wear.
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddGarment}>
            Upload First Piece
          </button>
        </div>
      )}

      {(myGarments.length > 0 || wishlistCount > 0) && (
        <div className="scope-tabs" role="tablist" aria-label="Closet scope">
          <button type="button" role="tab" aria-selected={scope === 'all'} className={`scope-tab${scope === 'all' ? ' active' : ''}`} onClick={() => setScope('all')}>
            All ({combined.length})
          </button>
          <button type="button" role="tab" aria-selected={scope === 'mine'} className={`scope-tab${scope === 'mine' ? ' active' : ''}`} onClick={() => setScope('mine')}>
            Mine ({myGarments.length})
          </button>
          <button type="button" role="tab" aria-selected={scope === 'wishlist'} className={`scope-tab${scope === 'wishlist' ? ' active' : ''}`} onClick={() => setScope('wishlist')}>
            Wishlist ({wishlistCount})
          </button>
          <button type="button" role="tab" aria-selected={scope === 'archive'} className={`scope-tab${scope === 'archive' ? ' active' : ''}`} onClick={() => setScope('archive')}>
            Starter Edit
          </button>
        </div>
      )}

      <div className="closet-controls">
        <div className="pill-row">
          {CATS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`filter-pill${filterCat === c.id ? ' active' : ''}`}
              onClick={() => setFilterCat(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search size={13} style={{ position: 'absolute', left: 12, color: 'var(--ink-muted)' }} />
          <input
            className="search-input"
            placeholder="Search closet…"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
          />
        </div>
      </div>

      {colorOptions.length > 1 && (
        <div className="color-filter-row" aria-label="Filter by color">
          <button
            type="button"
            className={`color-swatch-btn${colorFilter === 'All' ? ' active' : ''}`}
            onClick={() => setColorFilter('All')}
          >
            All
          </button>
          {colorOptions.map(([name, hex]) => (
            <button
              key={name}
              type="button"
              className={`color-swatch-btn${colorFilter === name ? ' active' : ''}`}
              onClick={() => setColorFilter((cur) => (cur === name ? 'All' : name))}
            >
              <span className="color-swatch-circle" style={{ background: hex }} />
              {name}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p style={{ margin: '0 0 12px' }}>No pieces match those filters.</p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setScope('all');
              setFilterCat('all');
              setColorFilter('All');
              setQueryText('');
            }}
          >
            Reset
          </button>
        </div>
      ) : showRails ? (
        RAIL_GROUPS.map((group) => {
          const items = filtered.filter((g) => group.cats.includes(g.category));
          if (!items.length) return null;
          return (
            <div key={group.id} className="closet-rail-section">
              <div className="closet-rail-head">
                <h2>{group.title}</h2>
                <span className="meta-mono">{items.length}</span>
              </div>
              <div className="closet-float-grid">{items.map(renderTile)}</div>
            </div>
          );
        })
      ) : (
        <div className="closet-float-grid">{filtered.map(renderTile)}</div>
      )}

      {/* Slide-Over Detail Sheet */}
      {selected && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <div className="drawer-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="eyebrow">{selected.brand} · {selected.category}</span>
              <button type="button" className="icon-btn" onClick={() => setSelected(null)} aria-label="Close">
                <X size={15} />
              </button>
            </div>

            <div className="garment-frame" style={{ aspectRatio: '4 / 5', background: 'var(--bg-stage)' }}>
              <img
                src={showOriginal && selected.originalUrl ? selected.originalUrl : selected.cutoutUrl}
                alt={selected.title}
              />
            </div>

            {selected.originalUrl && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowOriginal((v) => !v)}
              >
                {showOriginal ? 'Show Clean Cutout' : 'Show Original Photo'}
              </button>
            )}

            <div>
              <h2 className="editorial-h2">{selected.title}</h2>
              <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span><span className="color-dot" style={{ background: selected.colorHex }} /> {selected.colorName}</span>
                <span>·</span>
                <span>{selected.season}</span>
                {selected.size && (
                  <>
                    <span>·</span>
                    <span>Size {selected.size}</span>
                  </>
                )}
              </div>
              {selected.fitNotes && (
                <p style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.6, marginTop: 12 }}>
                  {selected.fitNotes}
                </p>
              )}
              {(selected.storeName || selected.sourceUrl) && (
                <div style={{ marginTop: 12, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  From <strong>{selected.storeName || 'Personal Closet'}</strong>
                  {selected.priceUsd ? ` · $${selected.priceUsd}` : ''}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => {
                  onTryOn(selected);
                  setSelected(null);
                }}
              >
                Wear in Fitting Room
              </button>
              {selected.sourceUrl && (
                <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                  <ExternalLink size={13} /> Store
                </a>
              )}
            </div>

            {isOwner(selected) && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid var(--border-hairline)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                  <input
                    type="checkbox"
                    checked={selected.isPublic}
                    onChange={async (e) => {
                      const next = e.target.checked;
                      await onUpdateGarment(selected.id, { isPublic: next });
                      setSelected({ ...selected, isPublic: next });
                    }}
                  />
                  Share publicly
                </label>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  style={{ color: 'var(--accent-warn)' }}
                  onClick={async () => {
                    await onDeleteGarment(selected.id);
                    setSelected(null);
                  }}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
