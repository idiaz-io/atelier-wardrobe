import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { BrandMark } from './components/BrandMark';
import { FittingStudioView } from './components/FittingStudioView';
import { WardrobeView } from './components/WardrobeView';
import { MarketplaceView } from './components/MarketplaceView';
import { ExtensionView } from './components/ExtensionView';
import { AddGarmentModal } from './components/AddGarmentModal';
import { ModelSetupModal } from './components/ModelSetupModal';
import {
  DEFAULT_STUDIO_MODELS,
  deleteGarmentFromCloset,
  fetchPublicBootstrap,
  saveCreatorProfile,
  saveGarmentToCloset,
  saveLookbook,
  saveUserModel,
  subscribePublicShowcase,
  subscribeUserPrivateData,
  updateGarmentInCloset,
} from './data/store';
import {
  ensureLocalhostOrigin,
  isEmbeddedIframe,
  isPopupFallbackError,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import type {
  ActiveTab,
  CreatorProfile,
  FitAdjust,
  Garment,
  GarmentCategory,
  Lookbook,
  ModelLandmarks,
  ReferralEvent,
  SimulatorItem,
  UserModel,
} from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authFallbackUrl, setAuthFallbackUrl] = useState<string | null>(null);

  const [publicGarments, setPublicGarments] = useState<Garment[]>([]);
  const [publicProfiles, setPublicProfiles] = useState<CreatorProfile[]>([]);
  const [publicLooks, setPublicLooks] = useState<Lookbook[]>([]);
  const [simulatorItems, setSimulatorItems] = useState<SimulatorItem[]>([]);

  const [myGarments, setMyGarments] = useState<Garment[]>([]);
  const [myLooks, setMyLooks] = useState<Lookbook[]>([]);
  const [myModel, setMyModel] = useState<UserModel | null>(null);
  const [myProfile, setMyProfile] = useState<CreatorProfile | null>(null);
  const [myReferrals, setMyReferrals] = useState<ReferralEvent[]>([]);

  const [previewModel, setPreviewModel] = useState<UserModel>(DEFAULT_STUDIO_MODELS[0]);
  const [equipped, setEquipped] = useState<Partial<Record<GarmentCategory, Garment>>>({});
  const [fitOverrides, setFitOverrides] = useState<Record<string, FitAdjust>>({});

  const [showAddModal, setShowAddModal] = useState(false);
  const [showModelModal, setShowModelModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [aiProvider, setAiProvider] = useState<'huggingface' | 'gemini'>('huggingface');
  const [hfToken, setHfToken] = useState('');
  const [hfSpace, setHfSpace] = useState('auto');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('auto');
  const [toast, setToast] = useState<string | null>(null);

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
  };

  // Boot public showcase immediately (no login wall)
  useEffect(() => {
    const standalone = ensureLocalhostOrigin();
    if (isEmbeddedIframe()) {
      setAuthFallbackUrl(standalone);
    }

    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (
      tabParam === 'home' ||
      tabParam === 'studio' ||
      tabParam === 'wardrobe' ||
      tabParam === 'marketplace' ||
      tabParam === 'extension'
    ) {
      setActiveTab(tabParam);
    }

    let publicUnsubs: Array<() => void> = [];
    (async () => {
      try {
        const boot = await fetchPublicBootstrap();
        setPublicGarments(boot.garments);
        setPublicProfiles(boot.profiles);
        setPublicLooks(boot.looks);
        setSimulatorItems(boot.simulatorItems);

        // Pre-equip an inviting luxury initial look on load
        const gById = (id: string) => boot.garments.find((g) => g.id === id);
        const initEquipped: Partial<Record<GarmentCategory, Garment>> = {};
        const trench = gById('g_trench_camel');
        const knit = gById('g_knit_cream');
        const trousers = gById('g_trousers_oatmeal');
        const loafers = gById('g_loafers_black');
        const bag = gById('g_bag_cognac');
        if (trench) initEquipped.outerwear = trench;
        if (knit) initEquipped.top = knit;
        if (trousers) initEquipped.bottom = trousers;
        if (loafers) initEquipped.footwear = loafers;
        if (bag) initEquipped.accessory = bag;
        setEquipped(initEquipped);
      } catch (err) {
        console.warn('[bootstrap]', err);
      }

      publicUnsubs = await subscribePublicShowcase({
        onGarments: setPublicGarments,
        onProfiles: setPublicProfiles,
        onLooks: setPublicLooks,
      });
    })();

    const authUnsub = subscribeUserPrivateData({
      onAuth: setUser,
      onMyGarments: setMyGarments,
      onMyLooks: setMyLooks,
      onMyModel: setMyModel,
      onMyProfile: setMyProfile,
      onMyReferrals: setMyReferrals,
    });

    return () => {
      publicUnsubs.forEach((u) => u());
      authUnsub();
    };
  }, []);

  const activeModel = myModel || previewModel;

  const studioGarments = useMemo(() => {
    const seen = new Set<string>();
    const merged: Garment[] = [];
    for (const g of [...myGarments, ...publicGarments]) {
      if (!seen.has(g.id)) {
        seen.add(g.id);
        merged.push(g);
      }
    }
    return merged;
  }, [myGarments, publicGarments]);

  const allLooks = useMemo(() => {
    const seen = new Set<string>();
    return [...myLooks, ...publicLooks].filter((l) => {
      if (seen.has(l.id)) return false;
      seen.add(l.id);
      return true;
    });
  }, [myLooks, publicLooks]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      setAuthFallbackUrl(null);
      showToast('Signed in to your ATELIER wardrobe.');
    } catch (err) {
      if (isPopupFallbackError(err)) {
        setAuthFallbackUrl(window.location.href);
        showToast('Popup blocked — use "Open in Browser to Sign In" above.');
      } else {
        showToast('Unable to sign in right now.');
      }
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    showToast('Signed out.');
  };

  const handleToggleGarment = (g: Garment) => {
    setEquipped((prev) => {
      const next = { ...prev };
      if (next[g.category]?.id === g.id) {
        delete next[g.category];
      } else {
        next[g.category] = g;
      }
      return next;
    });
  };

  const handleUpdateFit = (garmentId: string, next: FitAdjust) => {
    setFitOverrides((prev) => ({ ...prev, [garmentId]: next }));
  };

  const handleApplyLookIds = (ids: string[]) => {
    const next: Partial<Record<GarmentCategory, Garment>> = {};
    ids.forEach((id) => {
      const g = studioGarments.find((item) => item.id === id);
      if (g) next[g.category] = g;
    });
    setEquipped(next);
    handleSelectTab('studio');
  };

  const handleUpdateLandmarks = (lm: ModelLandmarks) => {
    if (myModel) {
      setMyModel({ ...myModel, landmarks: lm });
    } else {
      setPreviewModel((prev) => ({ ...prev, landmarks: lm }));
    }
  };

  const handleSaveGarment = async (
    payload: Omit<Garment, 'id' | 'ownerId' | 'isFeatured' | 'createdAt' | 'updatedAt'>
  ) => {
    try {
      const saved = await saveGarmentToCloset(payload);
      setEquipped((prev) => ({ ...prev, [saved.category]: saved }));
      showToast(`Saved "${saved.title}" to your wardrobe.`);
    } catch (err) {
      if (isPopupFallbackError(err)) setAuthFallbackUrl(window.location.href);
      showToast('Sign in with Google to save garments to your personal wardrobe.');
      throw err;
    }
  };

  const handleSaveModel = async (modelData: Omit<UserModel, 'id' | 'ownerId' | 'updatedAt'>) => {
    try {
      const saved = await saveUserModel(modelData);
      setMyModel(saved);
      showToast('Your fitting model is saved.');
    } catch (err) {
      if (isPopupFallbackError(err)) setAuthFallbackUrl(window.location.href);
      setPreviewModel({ ...modelData, id: modelData.templateId || 'custom' });
      showToast('Sign in with Google to persist your personal model.');
    }
  };

  const handleSaveLook = async (title: string, occasion: string, stylistNote: string) => {
    const ids = Object.values(equipped)
      .filter((g): g is Garment => Boolean(g))
      .map((g) => g.id);
    try {
      await saveLookbook({
        creatorHandle: myProfile?.handle || 'member',
        title,
        occasion,
        stylistNote,
        garmentIds: ids,
        modelTemplate: activeModel.templateId || activeModel.id,
        isPublic: false,
      });
      showToast(`Saved look "${title}".`);
    } catch (err) {
      if (isPopupFallbackError(err)) setAuthFallbackUrl(window.location.href);
      showToast('Sign in with Google to save looks.');
    }
  };

  const handleUpdateGarment = async (id: string, patch: Partial<Garment>) => {
    try {
      await updateGarmentInCloset(id, patch);
      showToast('Garment updated.');
    } catch {
      showToast('Unable to update garment.');
    }
  };

  const handleDeleteGarment = async (id: string) => {
    try {
      await deleteGarmentFromCloset(id);
      setEquipped((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(next) as GarmentCategory[]) {
          if (next[k]?.id === id) delete next[k];
        }
        return next;
      });
      showToast('Removed piece from wardrobe.');
    } catch {
      showToast('Unable to remove garment.');
    }
  };

  const handleSaveCreatorProfile = async (p: {
    handle: string;
    displayName: string;
    bio: string;
    styleTags: string[];
    isPublicCloset: boolean;
  }) => {
    try {
      const saved = await saveCreatorProfile(p);
      setMyProfile(saved);
    } catch (err) {
      if (isPopupFallbackError(err)) setAuthFallbackUrl(window.location.href);
      showToast('Sign in with Google to publish your creator closet.');
      throw err;
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-page)' }}>
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onAddGarment={() => setShowAddModal(true)}
        onOpenModel={() => setShowModelModal(true)}
        onOpenSettings={() => setShowSettingsModal(true)}
        user={user}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {authFallbackUrl && !user && (
        <div className="auth-notice">
          <span>Previewing ATELIER.</span>
          <a href={authFallbackUrl} target="_blank" rel="noopener noreferrer">
            Open in Browser to Sign In
          </a>
        </div>
      )}

      <main className="page-shell">
        {activeTab === 'home' && (
          <HomeView
            model={activeModel}
            garments={studioGarments}
            profiles={publicProfiles}
            equipped={equipped}
            fitOverrides={fitOverrides}
            onToggleGarment={handleToggleGarment}
            onNavigate={handleSelectTab}
            onAddGarment={() => setShowAddModal(true)}
            onOpenModel={() => setShowModelModal(true)}
            onTryGarment={(g) => {
              setEquipped((prev) => ({ ...prev, [g.category]: g }));
              handleSelectTab('studio');
            }}
          />
        )}

        {activeTab === 'studio' && (
          <FittingStudioView
            model={activeModel}
            garments={studioGarments}
            equipped={equipped}
            fitOverrides={fitOverrides}
            onToggleGarment={handleToggleGarment}
            onUpdateFit={handleUpdateFit}
            onClearOutfit={() => setEquipped({})}
            onApplyLookIds={handleApplyLookIds}
            onSaveLook={handleSaveLook}
            onOpenModel={() => setShowModelModal(true)}
            onAddGarment={() => setShowAddModal(true)}
            onUpdateLandmarks={handleUpdateLandmarks}
            aiProvider={aiProvider}
            hfToken={hfToken}
            hfSpace={hfSpace}
            geminiApiKey={geminiApiKey}
            geminiModel={geminiModel}
            onOpenSettings={() => setShowSettingsModal(true)}
            onToast={showToast}
          />
        )}

        {activeTab === 'wardrobe' && (
          <WardrobeView
            myGarments={myGarments}
            showcaseGarments={publicGarments}
            currentUserId={user?.uid || null}
            onAddGarment={() => setShowAddModal(true)}
            onTryOn={(g) => {
              setEquipped((prev) => ({ ...prev, [g.category]: g }));
              handleSelectTab('studio');
            }}
            onUpdateGarment={handleUpdateGarment}
            onDeleteGarment={handleDeleteGarment}
          />
        )}

        {activeTab === 'marketplace' && (
          <MarketplaceView
            profiles={publicProfiles}
            garments={publicGarments}
            looks={allLooks}
            myProfile={myProfile}
            myReferrals={myReferrals}
            myGarments={myGarments}
            onTryGarment={(g) => {
              setEquipped((prev) => ({ ...prev, [g.category]: g }));
              handleSelectTab('studio');
              showToast(`Trying "${g.title}" from @${g.creatorHandle}.`);
            }}
            onTryLookIds={(ids) => {
              handleApplyLookIds(ids);
              showToast('Loaded full lookbook onto your model.');
            }}
            onSaveProfile={handleSaveCreatorProfile}
            onToast={showToast}
          />
        )}

        {activeTab === 'extension' && (
          <ExtensionView
            model={activeModel}
            closet={studioGarments}
            simulatorItems={simulatorItems}
            onSaveToWishlist={async (item) => {
              try {
                await saveGarmentToCloset(item);
                showToast(`Saved "${item.title}" to your wishlist.`);
              } catch {
                showToast('Sign in with Google to save items to your wishlist.');
              }
            }}
            onToast={showToast}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-grid">
            <div className="footer-col">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <BrandMark size={26} />
                <span className="brand-wordmark" style={{ fontSize: 17 }}>ATELIER</span>
              </div>
              <p style={{ margin: '6px 0 0', maxWidth: 300, fontSize: 13, lineHeight: 1.55, color: 'var(--ink-secondary)' }}>
                Your private digital wardrobe and virtual fitting room. Turn casual photos into clean cutouts, preview
                full outfits on yourself, and shop curated closets.
              </p>
            </div>

            <div className="footer-col">
              <div className="footer-col-title">Explore</div>
              <button type="button" className="footer-link" onClick={() => handleSelectTab('home')}>Home</button>
              <button type="button" className="footer-link" onClick={() => handleSelectTab('studio')}>Fitting Room</button>
              <button type="button" className="footer-link" onClick={() => handleSelectTab('wardrobe')}>My Closet</button>
              <button type="button" className="footer-link" onClick={() => handleSelectTab('marketplace')}>Shop Closets</button>
              <button type="button" className="footer-link" onClick={() => handleSelectTab('extension')}>Browser Extension</button>
            </div>

            <div className="footer-col">
              <div className="footer-col-title">Quick Actions</div>
              <button type="button" className="footer-link" onClick={() => setShowAddModal(true)}>Add Clothes</button>
              <button type="button" className="footer-link" onClick={() => setShowModelModal(true)}>My Personal Photo</button>
              <button type="button" className="footer-link" onClick={() => setShowSettingsModal(true)}>AI Try-On Settings</button>
              {user ? (
                <button type="button" className="footer-link" onClick={handleSignOut}>Sign Out</button>
              ) : (
                <button type="button" className="footer-link" onClick={handleSignIn}>Sign In with Google</button>
              )}
            </div>

            <div className="footer-col">
              <div className="footer-col-title">Privacy &amp; Fit</div>
              <span style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--ink-secondary)' }}>
                Personal full-body photos remain private to your account. Share only the pieces you choose to publish.
              </span>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} ATELIER · Private Digital Wardrobe</span>
            <span>Clean cutouts · Instant outfit pairing · Chrome Extension</span>
          </div>
        </div>
      </footer>

      {showAddModal && (
        <AddGarmentModal
          onClose={() => setShowAddModal(false)}
          onSave={handleSaveGarment}
          creatorHandle={myProfile?.handle || 'member'}
          geminiApiKey={geminiApiKey}
          onToast={showToast}
        />
      )}

      {showModelModal && (
        <ModelSetupModal
          currentModel={activeModel}
          onClose={() => setShowModelModal(false)}
          onSaveModel={handleSaveModel}
          onSelectLocalPreview={setPreviewModel}
          onToast={showToast}
        />
      )}

      {showSettingsModal && (
        <div className="modal-backdrop" onClick={() => setShowSettingsModal(false)}>
          <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="meta-mono">Studio Preferences</span>
                <h2 className="editorial-h2">Editorial AI Enhancement</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowSettingsModal(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                className="stage-mode-toggle"
                role="tablist"
                aria-label="Virtual try-on engine"
                style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}
              >
                <button
                  id="settings-provider-hf"
                  type="button"
                  role="tab"
                  aria-selected={aiProvider === 'huggingface'}
                  className={aiProvider === 'huggingface' ? 'active' : ''}
                  onClick={() => setAiProvider('huggingface')}
                  style={{ width: '100%', textAlign: 'center', padding: '8px 10px' }}
                >
                  Free Try-On (HF)
                </button>
                <button
                  id="settings-provider-gemini"
                  type="button"
                  role="tab"
                  aria-selected={aiProvider === 'gemini'}
                  className={aiProvider === 'gemini' ? 'active' : ''}
                  onClick={() => setAiProvider('gemini')}
                  style={{ width: '100%', textAlign: 'center', padding: '8px 10px' }}
                >
                  Gemini (AI Ultra / Paid)
                </button>
              </div>

              {aiProvider === 'huggingface' ? (
                <>
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--ink-secondary)' }}>
                    Photorealistic full-outfit rendering with Black Forest Labs FLUX 3 Image Klein (layers coats, tops,
                    bottoms, shoes, hats &amp; bags in one pass) via Hugging Face ZeroGPU (~5 min/day free GPU quota, no
                    credit card).
                  </p>
                  <label className="field">
                    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span>Hugging Face Read Token (session only — never saved to server)</span>
                      <a
                        href="https://huggingface.co/settings/tokens"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: 'var(--ink-primary)', textDecoration: 'underline', fontSize: 11, whiteSpace: 'nowrap' }}
                      >
                        Create free token ↗
                      </a>
                    </span>
                    <input
                      id="input-hf-token"
                      type="password"
                      value={hfToken}
                      onChange={(e) => setHfToken(e.target.value)}
                      placeholder="hf_…"
                    />
                  </label>
                  <label className="field">
                    Try-On Engine
                    <select id="select-hf-space" value={hfSpace} onChange={(e) => setHfSpace(e.target.value)}>
                      <option value="auto">Auto (FLUX 3 Klein → FLUX 2 Klein → FASHN)</option>
                      <option value="flux-3-klein">FLUX 3 Image Klein (Full Outfit · Best)</option>
                      <option value="flux-2-klein">FLUX.2 Klein 9B (Full Outfit · Fast 4-Step)</option>
                      <option value="fashn-vton-1.5">FASHN VTON v1.5 (Single Garment)</option>
                      <option value="leffa">Leffa VTON (DressCode)</option>
                    </select>
                  </label>
                  <p style={{ margin: 0, fontSize: 11, lineHeight: 1.45, color: 'var(--ink-muted)' }}>
                    Single-pass full-outfit rendering typically completes in ~15–35s.
                  </p>
                </>
              ) : (
                <>
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--ink-secondary)' }}>
                    Single-pass full-outfit lookbook rendering (including hats, shoes, and bags) via Google AI Studio
                    Nano Banana models.
                  </p>
                  <label className="field">
                    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span>Gemini API Key (session only — never saved to server)</span>
                      <a
                        href="https://aistudio.google.com/prompts/new_chat?dialog=gdp-claim-credits"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: 'var(--ink-primary)', textDecoration: 'underline', fontSize: 11, whiteSpace: 'nowrap' }}
                      >
                        Claim Ultra credits ↗
                      </a>
                    </span>
                    <input
                      id="input-gemini-key"
                      type="password"
                      value={geminiApiKey}
                      onChange={(e) => setGeminiApiKey(e.target.value)}
                      placeholder="AIza…"
                    />
                  </label>
                  <label className="field">
                    Editorial Render Model
                    <select id="select-gemini-model" value={geminiModel} onChange={(e) => setGeminiModel(e.target.value)}>
                      <option value="auto">Auto (Nano Banana 3 → Fallback)</option>
                      <option value="gemini-nano-banana-3">Gemini Nano Banana 3 (Latest)</option>
                      <option value="gemini-nano-banana-2.1">Gemini Nano Banana 2.1</option>
                      <option value="gemini-3.1-flash-image">Gemini 3.1 Flash Image (Nano Banana 2)</option>
                      <option value="gemini-3-pro-image">Gemini 3 Pro Image (Nano Banana Pro)</option>
                      <option value="gemini-3.1-flash-lite-image">Gemini 3.1 Flash Lite Image</option>
                      <option value="gemini-2.5-flash-image">Gemini 2.5 Flash Image (Legacy)</option>
                    </select>
                  </label>
                  <p style={{ margin: 0, fontSize: 11, lineHeight: 1.45, color: 'var(--ink-muted)' }}>
                    Google AI Ultra includes $40/mo (5x) or $100/mo (20x) in monthly Gemini API credits (~1,190–2,970
                    Nano Banana 3 renders/mo). Claim them in AI Studio, then paste your linked API key here.
                  </p>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
                <button
                  id="btn-settings-done"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setShowSettingsModal(false);
                    showToast('Preferences updated.');
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast-container" role="status">{toast}</div>}
    </div>
  );
}
