import { useMemo, useState } from 'react';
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
  { id: 'outerwear', label: 'Coats & Jackets' },
  { id: 'top', label: 'Tops' },
  { id: 'bottom', label: 'Bottoms' },
  { id: 'footwear', label: 'Shoes' },
  { id: 'headwear', label: 'Hats' },
  { id: 'accessory', label: 'Bags' },
];

const CAT_LABELS: Record<GarmentCategory, string> = {
  outerwear: 'Coat / Jacket',
  top: 'Top',
  bottom: 'Bottom',
  dress: 'Dress',
  footwear: 'Shoes',
  headwear: 'Hat',
  accessory: 'Bag / Accent',
};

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

  return (
    <section>
      <div className="studio-intro">
        <div>
          <span className="eyebrow">My Closet</span>
          <h1 className="editorial-h1">Your wardrobe, pressed &amp; ready to mix.</h1>
          <p>
            Upload everyday phone photos from your bed or closet. ATELIER removes clutter, smooths creases, and saves
            where each item was bought so everything stays easy to browse and wear.
          </p>
        </div>
        <button id="btn-wardrobe-add" type="button" className="btn btn-primary" onClick={onAddGarment}>
          <Plus size={14} />
          Add &amp; Clean Clothes
        </button>
      </div>

      {/* Onboarding Banner when personal uploads are empty */}
      {myGarments.length === 0 && (
        <div className="closet-onboarding-banner">
          <div className="closet-onboarding-pair" aria-hidden="true">
            <img src="/assets/studio/sample_wrinkled_jacket.jpg" alt="Original jacket photo" className="raw" />
            <span style={{ fontSize: 13, color: 'var(--accent-camel)' }}>→</span>
            <img src="/assets/cutouts/garment_olive_chore.webp" alt="Pressed jacket cutout" className="clean" />
          </div>
          <div>
            <span className="eyebrow" style={{ fontSize: 9.5 }}>Start Your Own Closet</span>
            <div style={{ fontSize: 15, fontWeight: 500, marginTop: 2, color: 'var(--ink-primary)' }}>
              Right now you are browsing the starter archive.
            </div>
            <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 2 }}>
              Upload a photo of anything in your room and see it cleaned, pressed, and added to your personal closet in seconds.
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddGarment}>
            Upload Your First Piece
          </button>
        </div>
      )}

      {/* Scope Tabs */}
      {(myGarments.length > 0 || wishlistCount > 0) && (
        <div className="scope-tabs" role="tablist" aria-label="Closet scope">
          <button type="button" role="tab" aria-selected={scope === 'all'} className={`scope-tab${scope === 'all' ? ' active' : ''}`} onClick={() => setScope('all')}>
            All Pieces ({combined.length})
          </button>
          <button type="button" role="tab" aria-selected={scope === 'mine'} className={`scope-tab${scope === 'mine' ? ' active' : ''}`} onClick={() => setScope('mine')}>
            My Uploads ({myGarments.length})
          </button>
          <button type="button" role="tab" aria-selected={scope === 'wishlist'} className={`scope-tab${scope === 'wishlist' ? ' active' : ''}`} onClick={() => setScope('wishlist')}>
            Wishlist ({wishlistCount})
          </button>
          <button type="button" role="tab" aria-selected={scope === 'archive'} className={`scope-tab${scope === 'archive' ? ' active' : ''}`} onClick={() => setScope('archive')}>
            Starter Archive
          </button>
        </div>
      )}

      {/* Category Pills + Search */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 14 }}>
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
          <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--ink-muted)' }} />
          <input
            className="search-input"
            style={{ paddingLeft: 32 }}
            placeholder="Search brand, item, or color…"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
          />
        </div>
      </div>

      {/* Visual Color Swatch Filter Row */}
      {colorOptions.length > 1 && (
        <div className="color-filter-row" aria-label="Filter by color">
          <button
            type="button"
            className={`color-swatch-btn${colorFilter === 'All' ? ' active' : ''}`}
            onClick={() => setColorFilter('All')}
          >
            All Colors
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
          <p style={{ margin: '0 0 12px' }}>No garments match these filters.</p>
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
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="wardrobe-grid">
          {filtered.map((g) => (
            <article key={g.id} className="garment-card">
              <div
                className="garment-frame"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setShowOriginal(false);
                  setSelected(g);
                }}
              >
                <img src={g.cutoutUrl} alt={g.title} loading="lazy" />
                {g.isWishlist && <span className="garment-status-tag">Wishlist</span>}
                <div className="garment-hover-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTryOn(g);
                    }}
                  >
                    Try On
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowOriginal(false);
                      setSelected(g);
                    }}
                  >
                    Details
                  </button>
                </div>
              </div>
              <div
                className="garment-meta"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setShowOriginal(false);
                  setSelected(g);
                }}
              >
                <div className="garment-meta-top">
                  <span className="garment-brand">{g.brand || g.storeName}</span>
                  <span className="garment-price">{g.priceUsd ? `$${g.priceUsd}` : g.size || ''}</span>
                </div>
                <span className="garment-title">{g.title}</span>
                <div className="garment-sub">
                  <span>
                    <span className="color-dot" style={{ background: g.colorHex }} />
                    {g.colorName}
                  </span>
                  <span>{CAT_LABELS[g.category]}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Detail & Edit Drawer */}
      {selected && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <div className="drawer-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="eyebrow" style={{ fontSize: 10 }}>
                {CAT_LABELS[selected.category]} · {selected.season || 'All-Season'}
              </span>
              <button type="button" className="icon-btn" onClick={() => setSelected(null)} aria-label="Close">
                <X size={15} />
              </button>
            </div>

            <div className="garment-frame" style={{ aspectRatio: '4 / 5' }}>
              <img
                src={showOriginal && selected.originalUrl ? selected.originalUrl : selected.cutoutUrl}
                alt={selected.title}
              />
              {selected.originalUrl && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ position: 'absolute', bottom: 12, right: 12 }}
                  onClick={() => setShowOriginal((v) => !v)}
                >
                  {showOriginal ? 'Show Pressed' : 'Show Original'}
                </button>
              )}
            </div>

            <div>
              <div className="meta-mono">{selected.brand || 'Archive Piece'}</div>
              <h2 className="editorial-h2" style={{ marginTop: 4 }}>{selected.title}</h2>
              <p style={{ color: 'var(--ink-secondary)', marginTop: 8, fontSize: 13.5, lineHeight: 1.55 }}>
                {selected.fitNotes}
              </p>
            </div>

            <div className="field-grid" style={{ padding: '14px 0', borderTop: '1px solid var(--border-hairline)', borderBottom: '1px solid var(--border-hairline)' }}>
              <div>
                <div className="meta-mono">Color</div>
                <div style={{ marginTop: 4 }}>
                  <span className="color-dot" style={{ background: selected.colorHex }} />
                  {selected.colorName}
                </div>
              </div>
              <div>
                <div className="meta-mono">Size</div>
                <div style={{ marginTop: 4 }}>{selected.size || '—'}</div>
              </div>
              <div>
                <div className="meta-mono">Price</div>
                <div style={{ marginTop: 4 }}>{selected.priceUsd ? `$${selected.priceUsd}` : '—'}</div>
              </div>
              <div>
                <div className="meta-mono">Where Bought</div>
                <div style={{ marginTop: 4 }}>{selected.storeName || 'Personal Closet'}</div>
              </div>
            </div>

            {isOwner(selected) && (
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                <span>Show in my public closet (enables referral link)</span>
                <input
                  type="checkbox"
                  checked={selected.isPublic}
                  onChange={async (e) => {
                    const nextVal = e.target.checked;
                    await onUpdateGarment(selected.id, { isPublic: nextVal });
                    setSelected({ ...selected, isPublic: nextVal });
                  }}
                />
              </label>
            )}

            <div style={{ display: 'flex', gap: 10, marginTop: 'auto' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => {
                  onTryOn(selected);
                  setSelected(null);
                }}
              >
                Try On in Fitting Room
              </button>
              {selected.sourceUrl && (
                <a
                  href={`/r/${encodeURIComponent(selected.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                >
                  Shop Store <ExternalLink size={13} />
                </a>
              )}
              {isOwner(selected) && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Delete garment"
                  onClick={async () => {
                    await onDeleteGarment(selected.id);
                    setSelected(null);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
