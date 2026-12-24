import { ArrowRight, Download, Upload } from 'lucide-react';
import { TryOnCanvas } from './TryOnCanvas';
import type {
  ActiveTab,
  CreatorProfile,
  FitAdjust,
  Garment,
  GarmentCategory,
  UserModel,
} from '../types';

interface HomeViewProps {
  model: UserModel;
  garments: Garment[];
  profiles: CreatorProfile[];
  equipped: Partial<Record<GarmentCategory, Garment>>;
  fitOverrides: Record<string, FitAdjust>;
  onToggleGarment: (g: Garment) => void;
  onNavigate: (tab: ActiveTab) => void;
  onAddGarment: () => void;
  onOpenModel: () => void;
  onTryGarment: (g: Garment) => void;
}

export function HomeView({
  model,
  garments,
  profiles,
  equipped,
  fitOverrides,
  onToggleGarment,
  onNavigate,
  onAddGarment,
  onOpenModel,
  onTryGarment,
}: HomeViewProps) {
  const archiveShowcase = garments.slice(0, 5);

  const swapCandidates = (() => {
    const preferred = ['g_blazer_charcoal', 'g_bomber_espresso']
      .map((id) => garments.find((g) => g.id === id))
      .filter((g): g is Garment => Boolean(g));
    if (preferred.length >= 2) return preferred;
    return garments.filter((g) => g.category === 'outerwear' || g.category === 'top').slice(0, 2);
  })();

  const storeSpotlight =
    garments.find((g) => g.id === 'g_trench_camel') ||
    garments.find((g) => g.category === 'outerwear') ||
    garments[0];

  const creatorItems = (p: CreatorProfile) =>
    garments.filter((g) => g.ownerId === p.id || g.creatorHandle === p.handle);

  return (
    <div>
      {/* 1. Editorial Hero */}
      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="eyebrow">Private Digital Wardrobe · Virtual Fitting Room</span>
          <h1 className="home-hero-h1">
            Your entire closet, <em>pressed, organized &amp; worn on you.</em>
          </h1>
          <p className="home-hero-lead">
            Snap any clothing item on your bed or hanger. ATELIER clears the background, smooths creases into a clean
            studio cutout, and lets you try complete outfits on your saved full-body photo — or check any online store
            find before you buy.
          </p>

          <div className="home-hero-actions">
            <button
              id="btn-hero-try-on"
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('studio')}
            >
              Open Fitting Room <ArrowRight size={13} />
            </button>
            <button
              id="btn-hero-add-clothes"
              type="button"
              className="btn btn-secondary"
              onClick={onAddGarment}
            >
              <Upload size={13} /> Upload a Garment
            </button>
          </div>

          <button
            id="btn-hero-my-photo"
            type="button"
            className="btn-text-link home-hero-secondary-link"
            onClick={onOpenModel}
          >
            Save My Full-Body Photo →
          </button>

          <div className="home-value-strip">
            <div className="home-value-item">
              <strong>Automatic Cleanup</strong>
              Removes clutter and presses creases from casual phone photos.
            </div>
            <div className="home-value-item">
              <strong>Private Model</strong>
              Your body photo stays saved privately to your account only.
            </div>
            <div className="home-value-item">
              <strong>Shop Smarter</strong>
              Preview online jackets paired with pants you already own.
            </div>
          </div>
        </div>

        <div className="home-hero-visual">
          <div className="home-hero-stage">
            <TryOnCanvas
              model={model}
              equipped={equipped}
              fitOverrides={fitOverrides}
              backdrop="pure-white"
            />
            <div className="home-hero-stage-bar">
              <div>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-primary)' }}>
                  Live Fitting Preview
                </div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {Object.keys(equipped).length} pieces layered on {model.label || 'your photo'}
                </div>
              </div>
              <button
                type="button"
                className="btn-text-link"
                onClick={() => onNavigate('studio')}
              >
                Open Fitting Room →
              </button>
            </div>
          </div>

          <div className="home-hero-side">
            <button type="button" className="home-proof-card" onClick={onAddGarment}>
              <span className="eyebrow" style={{ fontSize: 9.5 }}>Photo Cleanup</span>
              <div className="home-proof-pair">
                <div className="home-proof-thumb raw">
                  <img src="/assets/studio/sample_wrinkled_jacket.jpg" alt="Original wrinkled jacket photo" />
                </div>
                <div className="home-proof-thumb clean">
                  <img src="/assets/cutouts/garment_olive_chore.webp" alt="Pressed studio cutout" />
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-primary)' }}>
                  Bedroom Photo → Pressed Cutout
                </div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                  Try the instant demo →
                </div>
              </div>
            </button>

            <div className="home-swap-card">
              <div>
                <span className="eyebrow" style={{ fontSize: 9.5 }}>Try Instant Swap</span>
                <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
                  Tap a jacket to try it on the preview.
                </div>
              </div>
              <div className="home-swap-grid">
                {swapCandidates.map((g) => {
                  const active = equipped[g.category]?.id === g.id;
                  return (
                    <button
                      key={g.id}
                      id={`hero-swap-${g.id}`}
                      type="button"
                      className={`home-swap-item${active ? ' active' : ''}`}
                      onClick={() => onToggleGarment(g)}
                    >
                      <img src={g.cutoutUrl} alt={g.title} />
                      <span>{g.colorName} {g.title.split(' ').slice(-1)[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. How It Works */}
      <section className="home-section">
        <div className="home-section-head">
          <div>
            <span className="eyebrow">How It Works</span>
            <h2 className="editorial-h2">From everyday closet photos to effortless outfits.</h2>
          </div>
        </div>

        <div className="home-steps">
          <article className="home-step-card">
            <span className="home-step-num">01</span>
            <h3 className="editorial-h3">Photograph &amp; Clean</h3>
            <p>
              Take quick photos of your tops, jackets, trousers, shoes, or hats. We isolate each garment, smooth out
              wrinkles, and balance lighting so every piece looks catalog-ready.
            </p>
            <button type="button" className="btn-text-link" onClick={onAddGarment}>
              Upload Your First Piece →
            </button>
          </article>

          <article className="home-step-card">
            <span className="home-step-num">02</span>
            <h3 className="editorial-h3">Save Your Photo &amp; Try On</h3>
            <p>
              Upload one full-body photo once — or start with a studio lookbook model. Layer outfits together, adjust
              fit and tuck, or generate a photorealistic AI try-on portrait.
            </p>
            <button type="button" className="btn-text-link" onClick={() => onNavigate('studio')}>
              Open Fitting Room →
            </button>
          </article>

          <article className="home-step-card">
            <span className="home-step-num">03</span>
            <h3 className="editorial-h3">Shop Anywhere &amp; Share</h3>
            <p>
              Use our Chrome extension to preview online jackets alongside clothes you already own. Publish a public
              closet with source links so friends and followers can shop your style.
            </p>
            <button type="button" className="btn-text-link" onClick={() => onNavigate('extension')}>
              Try Chrome Extension →
            </button>
          </article>
        </div>
      </section>

      {/* 3. Inside the Archive (Garment Showcase) */}
      <section className="home-section">
        <div className="home-section-head">
          <div>
            <span className="eyebrow">Inside the Archive</span>
            <h2 className="editorial-h2">Pressed pieces, ready to mix and wear.</h2>
          </div>
          <button type="button" className="btn-text-link" onClick={() => onNavigate('wardrobe')}>
            Explore Full Closet →
          </button>
        </div>

        <div className="home-archive-grid">
          {archiveShowcase.map((g) => (
            <div key={g.id} className="garment-card">
              <div className="garment-frame">
                <img src={g.cutoutUrl} alt={g.title} loading="lazy" />
                <div className="garment-hover-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ width: '100%' }}
                    onClick={() => onTryGarment(g)}
                  >
                    Try On
                  </button>
                </div>
              </div>
              <div className="garment-meta">
                <div className="garment-meta-top">
                  <span className="garment-brand">{g.brand || g.storeName}</span>
                  {g.priceUsd > 0 && <span className="garment-price">${g.priceUsd}</span>}
                </div>
                <span className="garment-title">{g.title}</span>
                <div className="garment-sub">
                  <span>
                    <span className="color-dot" style={{ background: g.colorHex }} />
                    {g.colorName}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Community Closets & Chrome Extension Split */}
      <section className="home-section">
        <div className="home-split-grid">
          <div className="home-feature-card">
            <div>
              <span className="eyebrow">Community Closets</span>
              <h2 className="editorial-h2">See what stylists own &amp; try their pieces.</h2>
              <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                Browse curated wardrobes with exact store links. Try any item straight on your model or publish your
                own closet to earn when others shop your picks.
              </p>
            </div>

            <div className="home-creator-list">
              {profiles.slice(0, 3).map((p) => {
                const items = creatorItems(p);
                return (
                  <div key={p.id} className="home-creator-row">
                    <div className="home-creator-meta">
                      <img src={p.avatarUrl} alt={p.displayName} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink-primary)' }}>
                          {p.displayName}
                        </div>
                        <div className="meta-mono" style={{ fontSize: 10 }}>
                          @{p.handle} · {items.length} pieces
                        </div>
                      </div>
                    </div>
                    <div className="home-creator-minis">
                      {items.slice(0, 3).map((g) => (
                        <img key={g.id} src={g.cutoutUrl} alt={g.title} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onNavigate('marketplace')}
              >
                Browse Community Closets <ArrowRight size={13} />
              </button>
            </div>
          </div>

          <div className="home-feature-card bright">
            <div>
              <span className="eyebrow">Browser Extension</span>
              <h2 className="editorial-h2">Try on online finds before you buy.</h2>
              <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                Browsing a store and unsure how a coat pairs with your trousers? Right-click any product photo in Chrome
                to preview it on your saved model next to pieces already in your closet.
              </p>
            </div>

            {storeSpotlight && (
              <div className="home-ext-preview">
                <div className="home-ext-preview-img">
                  <img src={storeSpotlight.cutoutUrl} alt={storeSpotlight.title} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span className="eyebrow" style={{ fontSize: 9.5 }}>While Shopping</span>
                  <div className="editorial-h3" style={{ fontSize: 20 }}>
                    {storeSpotlight.title}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                    Detected from store page &amp; paired with your existing trousers and loafers in one click.
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-primary)' }}>
                    {storeSpotlight.brand} · ${storeSpotlight.priceUsd}
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 'auto' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate('extension')}
              >
                Try Live Store Demo <ArrowRight size={13} />
              </button>
              <a href="/api/extension/download" className="btn btn-secondary">
                <Download size={13} /> Download Extension
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
