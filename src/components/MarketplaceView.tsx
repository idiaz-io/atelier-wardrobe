import React, { useMemo, useState } from 'react';
import { ArrowLeft, Copy, ExternalLink, Sparkles } from 'lucide-react';
import { apiTrackReferral } from '../data/store';
import type { CreatorProfile, Garment, Lookbook, ReferralEvent } from '../types';

interface MarketplaceViewProps {
  profiles: CreatorProfile[];
  garments: Garment[];
  looks: Lookbook[];
  myProfile: CreatorProfile | null;
  myReferrals: ReferralEvent[];
  myGarments: Garment[];
  onTryGarment: (g: Garment) => void;
  onTryLookIds: (ids: string[]) => void;
  onSaveProfile: (p: {
    handle: string;
    displayName: string;
    bio: string;
    styleTags: string[];
    isPublicCloset: boolean;
  }) => Promise<void>;
  onToast: (msg: string) => void;
}

export function MarketplaceView({
  profiles,
  garments,
  looks,
  myProfile,
  myReferrals,
  myGarments,
  onTryGarment,
  onTryLookIds,
  onSaveProfile,
  onToast,
}: MarketplaceViewProps) {
  const [subTab, setSubTab] = useState<'closets' | 'looks' | 'hub'>('closets');
  const [styleFilter, setStyleFilter] = useState('All');
  const [activeCreator, setActiveCreator] = useState<CreatorProfile | null>(null);

  // Public Closet Profile form
  const [handle, setHandle] = useState(myProfile?.handle || 'my.atelier');
  const [displayName, setDisplayName] = useState(myProfile?.displayName || '');
  const [bio, setBio] = useState(myProfile?.bio || 'Curated everyday wardrobe with shoppable store links.');
  const [tagsText, setTagsText] = useState((myProfile?.styleTags || ['Minimalist', 'Neutral']).join(', '));
  const [isPublicCloset, setIsPublicCloset] = useState(myProfile?.isPublicCloset ?? true);
  const [savingHub, setSavingHub] = useState(false);

  const styleOptions = useMemo(() => {
    const s = new Set<string>(['All']);
    profiles.forEach((p) => p.styleTags?.forEach((t) => s.add(t)));
    return [...s];
  }, [profiles]);

  const filteredProfiles = useMemo(
    () =>
      styleFilter === 'All'
        ? profiles
        : profiles.filter((p) => p.styleTags?.includes(styleFilter)),
    [profiles, styleFilter]
  );

  const garmentsForCreator = (creator: CreatorProfile) =>
    garments.filter((g) => g.ownerId === creator.id || g.creatorHandle === creator.handle);

  const handleTryOn = (g: Garment) => {
    apiTrackReferral(g.id, 'try_on');
    onTryGarment(g);
  };

  const handleTryLook = (look: Lookbook) => {
    look.garmentIds.forEach((id) => apiTrackReferral(id, 'try_on'));
    onTryLookIds(look.garmentIds);
  };

  const handleSaveHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHub(true);
    try {
      await onSaveProfile({
        handle,
        displayName,
        bio,
        styleTags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 5),
        isPublicCloset,
      });
      onToast('Public closet profile updated.');
    } catch {
      // handled upstream
    } finally {
      setSavingHub(false);
    }
  };

  const copyShareUrl = () => {
    const url = `${window.location.origin}/?tab=marketplace&closet=${encodeURIComponent(myProfile?.handle || handle)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    onToast('Copied your shareable closet link.');
  };

  const totalShopClicks = myReferrals.filter((r) => r.eventType === 'shop_click').length;
  const totalTryOns = myReferrals.filter((r) => r.eventType === 'try_on').length;
  const estEarnings = myReferrals
    .filter((r) => r.eventType === 'shop_click')
    .reduce((acc, ev) => acc + (ev.priceUsd || 0) * 0.1 * 0.12, 0);

  return (
    <section>
      <div className="studio-intro">
        <div>
          <span className="eyebrow">Community Closets</span>
          <h1 className="editorial-h1">Explore real closets &amp; shop what people wear.</h1>
          <p>
            Browse curated wardrobes from real members and stylists, try any item directly on your saved photo, and
            visit the exact store where it was bought.
          </p>
        </div>
        <div className="stage-mode-toggle" role="tablist" aria-label="Marketplace view">
          <button type="button" role="tab" aria-selected={subTab === 'closets'} className={subTab === 'closets' ? 'active' : ''} onClick={() => { setActiveCreator(null); setSubTab('closets'); }}>
            Featured Closets
          </button>
          <button type="button" role="tab" aria-selected={subTab === 'looks'} className={subTab === 'looks' ? 'active' : ''} onClick={() => { setActiveCreator(null); setSubTab('looks'); }}>
            Full Outfits
          </button>
          <button id="mkt-tab-hub" type="button" role="tab" aria-selected={subTab === 'hub'} className={subTab === 'hub' ? 'active' : ''} onClick={() => { setActiveCreator(null); setSubTab('hub'); }}>
            My Public Closet
          </button>
        </div>
      </div>

      {/* Individual Creator Closet Detail */}
      {activeCreator ? (
        <div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ marginBottom: 16 }}
            onClick={() => setActiveCreator(null)}
          >
            <ArrowLeft size={14} /> Back to Featured Closets
          </button>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 20,
              padding: 24,
              background: 'var(--bg-studio)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 8,
              marginBottom: 24,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <img
                src={activeCreator.avatarUrl}
                alt={activeCreator.displayName}
                style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border-strong)' }}
              />
              <div>
                <div className="meta-mono">@{activeCreator.handle}</div>
                <h2 className="editorial-h2" style={{ marginTop: 2 }}>{activeCreator.displayName}</h2>
                <p style={{ color: 'var(--ink-secondary)', margin: '6px 0 0', maxWidth: 520, fontSize: 13.5 }}>
                  {activeCreator.bio}
                </p>
              </div>
            </div>
            <div className="pill-row">
              {activeCreator.styleTags?.map((tag) => (
                <span key={tag} className="filter-pill">{tag}</span>
              ))}
            </div>
          </div>

          <div className="wardrobe-grid">
            {garmentsForCreator(activeCreator).map((g) => (
              <article key={g.id} className="garment-card">
                <div className="garment-frame">
                  <img src={g.cutoutUrl} alt={g.title} />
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
                    <span>{g.storeName}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleTryOn(g)}
                    >
                      Try On Me
                    </button>
                    <a
                      href={`/r/${encodeURIComponent(g.id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                      title={`Shop via @${activeCreator.handle}`}
                    >
                      Shop Store <ExternalLink size={11} />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : subTab === 'closets' ? (
        <>
          <div className="pill-row" style={{ marginBottom: 22 }}>
            {styleOptions.map((s) => (
              <button
                key={s}
                type="button"
                className={`filter-pill${styleFilter === s ? ' active' : ''}`}
                onClick={() => setStyleFilter(s)}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="creator-grid">
            {filteredProfiles.map((p) => {
              const items = garmentsForCreator(p);
              return (
                <article
                  key={p.id}
                  id={`creator-card-${p.handle}`}
                  className="creator-card"
                  onClick={() => setActiveCreator(p)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="creator-preview-strip">
                    {items.slice(0, 3).map((g) => (
                      <div key={g.id}>
                        <img src={g.cutoutUrl} alt={g.title} />
                      </div>
                    ))}
                  </div>
                  <div className="creator-card-body">
                    <div className="creator-identity">
                      <img src={p.avatarUrl} alt={p.displayName} />
                      <div>
                        <div className="editorial-h3">{p.displayName}</div>
                        <div className="meta-mono">@{p.handle} · {items.length} pieces</div>
                      </div>
                    </div>
                    <p style={{ margin: '0 0 12px', color: 'var(--ink-secondary)', fontSize: 13 }}>{p.bio}</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div className="pill-row">
                        {p.styleTags?.slice(0, 2).map((t) => (
                          <span key={t} className="meta-mono" style={{ background: 'var(--bg-studio)', padding: '3px 7px', borderRadius: 2 }}>
                            {t}
                          </span>
                        ))}
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-primary)' }}>View Closet →</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : subTab === 'looks' ? (
        <div className="lookbook-grid">
          {looks.map((look) => {
            const pieces = look.garmentIds
              .map((id) => garments.find((g) => g.id === id))
              .filter((g): g is Garment => Boolean(g));
            const total = pieces.reduce((acc, g) => acc + (g.priceUsd || 0), 0);
            return (
              <div key={look.id} className="lookbook-card">
                <div className="lookbook-collage">
                  {pieces.slice(0, 3).map((p) => (
                    <img key={p.id} src={p.cutoutUrl} alt={p.title} />
                  ))}
                </div>
                <div className="lookbook-body">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="meta-mono">{look.occasion} · @{look.creatorHandle}</span>
                    {total > 0 && <span className="meta-mono">${total} total</span>}
                  </div>
                  <h3 className="editorial-h3">{look.title}</h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)', flex: 1, lineHeight: 1.5 }}>
                    {look.stylistNote}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => handleTryLook(look)}
                  >
                    <Sparkles size={12} /> Try Full Outfit on Me
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* My Public Closet */
        <div className="modal-two-col" style={{ gap: 36 }}>
          <form onSubmit={handleSaveHub} style={{ display: 'flex', flexDirection: 'column', gap: 14, border: '1px solid var(--border-hairline)', padding: 24, borderRadius: 8 }}>
            <div>
              <span className="eyebrow" style={{ fontSize: 10 }}>Your Closet Link</span>
              <h2 className="editorial-h2" style={{ marginTop: 4 }}>Share what you wear</h2>
            </div>

            <div className="field-grid">
              <label className="field">
                Public Handle
                <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="your.name" maxLength={28} />
              </label>
              <label className="field">
                Display Name
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your Name" maxLength={60} />
              </label>
            </div>

            <label className="field">
              Short Bio
              <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={240} />
            </label>

            <label className="field">
              Style Keywords (comma separated)
              <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <input type="checkbox" checked={isPublicCloset} onChange={(e) => setIsPublicCloset(e.target.checked)} />
              <span>List my closet publicly for others to browse</span>
            </label>

            <div style={{ display: 'flex', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary" disabled={savingHub}>
                {savingHub ? 'Saving…' : 'Publish Closet'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={copyShareUrl}>
                <Copy size={13} /> Copy Share Link
              </button>
            </div>
          </form>

          <div>
            <span className="eyebrow" style={{ fontSize: 10 }}>How Referral Links Work</span>
            <h2 className="editorial-h2" style={{ marginTop: 4 }}>Track tries &amp; store visits</h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: 13.5, marginTop: 6, lineHeight: 1.55 }}>
              Every public item with a store link automatically routes through your personal ATELIER referral link, so
              you can see how many people tried your style and clicked through to buy.
            </p>

            <div className="metrics-row">
              <div className="metric-tile">
                <div className="meta-mono">People Tried On</div>
                <div className="metric-val">{totalTryOns}</div>
              </div>
              <div className="metric-tile">
                <div className="meta-mono">Store Visits</div>
                <div className="metric-val">{totalShopClicks}</div>
              </div>
              <div className="metric-tile">
                <div className="meta-mono">Est. Earnings</div>
                <div className="metric-val">${estEarnings.toFixed(0)}</div>
              </div>
            </div>

            <div style={{ border: '1px solid var(--border-hairline)', borderRadius: 8, overflow: 'hidden' }}>
              <table className="clean-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Store</th>
                    <th>Sharing</th>
                    <th>Price</th>
                  </tr>
                </thead>
                <tbody>
                  {myGarments.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ color: 'var(--ink-muted)', textAlign: 'center', padding: 24 }}>
                        Sign in and upload your first garment to track store clicks here.
                      </td>
                    </tr>
                  ) : (
                    myGarments.slice(0, 8).map((g) => (
                      <tr key={g.id}>
                        <td>{g.title}</td>
                        <td>{g.storeName || '—'}</td>
                        <td>{g.isPublic ? 'Public' : 'Private'}</td>
                        <td>{g.priceUsd ? `$${g.priceUsd}` : '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
