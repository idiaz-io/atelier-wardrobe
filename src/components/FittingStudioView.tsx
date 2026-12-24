import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  Download,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { TryOnCanvas } from './TryOnCanvas';
import { exportLookCard } from '../utils/tryOnRenderer';
import { apiStyleOutfits, apiVirtualTryOn } from '../data/store';
import type {
  BackdropMode,
  FitAdjust,
  Garment,
  GarmentCategory,
  ModelLandmarks,
  StyledOutfitSuggestion,
  UserModel,
} from '../types';

interface FittingStudioViewProps {
  model: UserModel;
  garments: Garment[];
  equipped: Partial<Record<GarmentCategory, Garment>>;
  fitOverrides: Record<string, FitAdjust>;
  onToggleGarment: (g: Garment) => void;
  onUpdateFit: (garmentId: string, next: FitAdjust) => void;
  onClearOutfit: () => void;
  onApplyLookIds: (ids: string[]) => void;
  onSaveLook: (title: string, occasion: string, stylistNote: string) => Promise<void>;
  onOpenModel: () => void;
  onAddGarment: () => void;
  onUpdateLandmarks: (lm: ModelLandmarks) => void;
  aiProvider: 'huggingface' | 'gemini';
  hfToken: string;
  hfSpace: string;
  geminiApiKey: string;
  geminiModel: string;
  onOpenSettings: () => void;
  onToast: (msg: string) => void;
}

const CATEGORIES: Array<{ id: GarmentCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'outerwear', label: 'Coats' },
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

export function FittingStudioView({
  model,
  garments,
  equipped,
  fitOverrides,
  onToggleGarment,
  onUpdateFit,
  onClearOutfit,
  onApplyLookIds,
  onSaveLook,
  onOpenModel,
  onAddGarment,
  onUpdateLandmarks,
  aiProvider,
  hfToken,
  hfSpace,
  geminiApiKey,
  geminiModel,
  onOpenSettings,
  onToast,
}: FittingStudioViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [railTab, setRailTab] = useState<'rack' | 'look'>('rack');
  const [category, setCategory] = useState<GarmentCategory | 'all'>('all');
  const [rackSearch, setRackSearch] = useState('');
  const [backdrop, setBackdrop] = useState<BackdropMode>('pure-white');
  const [calibrating, setCalibrating] = useState(false);

  const [occasion, setOccasion] = useState('Work');
  const [suggestions, setSuggestions] = useState<StyledOutfitSuggestion[]>([]);
  const [stylingBusy, setStylingBusy] = useState(false);
  const [suggestionIdx, setSuggestionIdx] = useState(0);

  const [aiRenderUrl, setAiRenderUrl] = useState<string | null>(null);
  const [showAiRender, setShowAiRender] = useState(false);
  const [aiRendering, setAiRendering] = useState(false);
  const [aiRenderError, setAiRenderError] = useState<string | null>(null);
  const [aiRenderErrorCode, setAiRenderErrorCode] = useState<string | null>(null);

  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [lookTitle, setLookTitle] = useState('Morning Gallery Edit');
  const [lookOccasion, setLookOccasion] = useState('Work');
  const [lookNote, setLookNote] = useState('');

  const equippedList = useMemo(
    () =>
      (['headwear', 'outerwear', 'top', 'dress', 'bottom', 'footwear', 'accessory'] as GarmentCategory[])
        .map((c) => equipped[c])
        .filter((g): g is Garment => Boolean(g)),
    [equipped]
  );

  const filteredRack = useMemo(() => {
    const q = rackSearch.trim().toLowerCase();
    return garments.filter((g) => {
      if (category !== 'all' && g.category !== category) return false;
      if (!q) return true;
      return `${g.title} ${g.brand} ${g.colorName} ${g.category} ${g.storeName}`.toLowerCase().includes(q);
    });
  }, [garments, category, rackSearch]);

  const handleStyleMe = async (nextOccasion?: string, cycleNext = false) => {
    const targetOccasion = nextOccasion || occasion;
    setOccasion(targetOccasion);
    setStylingBusy(true);
    try {
      let list = suggestions;
      if (!cycleNext || nextOccasion || list.length === 0) {
        list = await apiStyleOutfits(garments, targetOccasion);
        setSuggestions(list);
      }
      if (list.length > 0) {
        const pickIdx = cycleNext ? (suggestionIdx + 1) % list.length : 0;
        setSuggestionIdx(pickIdx);
        setShowAiRender(false);
        onApplyLookIds(list[pickIdx].garmentIds);
        onToast(`Applied "${list[pickIdx].title}" for ${targetOccasion}.`);
      }
    } catch {
      onToast('Unable to compose outfit ideas right now.');
    } finally {
      setStylingBusy(false);
    }
  };

  const handleAiRender = async () => {
    if (!equippedList.length) {
      onToast('Pick at least one garment on the right first.');
      return;
    }
    const activeProvider =
      aiProvider === 'huggingface'
        ? hfToken
          ? 'huggingface'
          : geminiApiKey
            ? 'gemini'
            : 'huggingface'
        : geminiApiKey
          ? 'gemini'
          : hfToken
            ? 'huggingface'
            : 'gemini';

    if (!hfToken && !geminiApiKey) {
      onOpenSettings();
      onToast('Add a free Hugging Face token or Gemini key in AI Setup to generate photorealistic portraits.');
      return;
    }
    setAiRendering(true);
    setAiRenderError(null);
    setAiRenderErrorCode(null);
    try {
      const toDataUrl = async (url: string) => {
        if (url.startsWith('data:')) return url;
        const r = await fetch(url);
        const b = await r.blob();
        return new Promise<string>((res) => {
          const fr = new FileReader();
          fr.onload = () => res(String(fr.result));
          fr.readAsDataURL(b);
        });
      };
      const modelB64 = await toDataUrl(model.photoUrl);
      const garmentPayloads = await Promise.all(
        equippedList.slice(0, 5).map(async (g) => ({
          imageBase64: await toDataUrl(g.cutoutUrl),
          category: g.category,
          title: g.title,
          colorName: g.colorName,
        }))
      );
      const res = await apiVirtualTryOn({
        provider: activeProvider,
        modelImageBase64: modelB64,
        garments: garmentPayloads,
        garmentImages: garmentPayloads.map((g) => g.imageBase64),
        outfitSummary: equippedList.map((g) => `${g.colorName} ${g.title} by ${g.brand}`).join(', '),
        geminiApiKey,
        preferredModel: geminiModel !== 'auto' ? geminiModel : undefined,
        hfToken,
        hfSpace,
      });
      if (res.ok && res.imageUrl) {
        setAiRenderUrl(res.imageUrl);
        setShowAiRender(true);
        setAiRenderError(null);
        setAiRenderErrorCode(null);
        onToast(`Photorealistic try-on rendered via ${res.model || 'AI'}.`);
      } else {
        setAiRenderError(res.message || 'Could not generate photorealistic try-on.');
        setAiRenderErrorCode(res.code || null);
        onToast('AI try-on could not finish — see details below the photo.');
      }
    } catch {
      setAiRenderError('Photorealistic try-on is unavailable right now.');
      setAiRenderErrorCode('RENDER_FAILED');
      onToast('Photorealistic try-on is unavailable right now.');
    } finally {
      setAiRendering(false);
    }
  };

  const handleExport = async () => {
    if (!canvasRef.current) return;
    await exportLookCard(
      canvasRef.current,
      equippedList,
      equippedList[0] ? `${equippedList[0].colorName} Edit` : 'ATELIER Outfit'
    );
    onToast('Downloaded outfit card.');
  };

  const handleSaveLookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equippedList.length) return;
    await onSaveLook(
      lookTitle || 'Saved Outfit',
      lookOccasion,
      lookNote || `Styled with ${equippedList.map((g) => g.title).join(', ')}.`
    );
    setSaveDialogOpen(false);
    setLookNote('');
  };

  return (
    <section>
      <div className="studio-intro studio-intro-compact">
        <div>
          <span className="eyebrow">Fitting Room</span>
          <h1 className="editorial-h1">Try outfits on yourself.</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            id="btn-stage-change-model"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenModel}
          >
            <UserCheck size={13} />
            My Photo ({model.label || 'Saved Photo'})
          </button>
          <button
            id="btn-studio-add-piece"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onAddGarment}
          >
            <Camera size={13} strokeWidth={1.7} />
            Add Clothes
          </button>
        </div>
      </div>

      <div className="studio-grid">
        {/* Left: Sticky Full-Body Fitting Stage */}
        <div className="stage-panel">
          <div className="stage-top-bar">
            <div className="stage-top-left">
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-primary)' }}>
                {model.label || 'Saved Photo'}
              </span>
              <span style={{ color: 'var(--border-strong)' }}>·</span>
              <span className="meta-mono" style={{ fontSize: 10 }}>
                {equippedList.length} {equippedList.length === 1 ? 'piece' : 'pieces'}
              </span>
            </div>
            <div className="stage-mode-toggle" role="group" aria-label="Backdrop">
              <button
                type="button"
                className={!showAiRender && backdrop === 'pure-white' ? 'active' : ''}
                onClick={() => {
                  setShowAiRender(false);
                  setBackdrop('pure-white');
                }}
              >
                Clean White
              </button>
              <button
                type="button"
                className={!showAiRender && backdrop === 'alabaster' ? 'active' : ''}
                onClick={() => {
                  setShowAiRender(false);
                  setBackdrop('alabaster');
                }}
              >
                Warm Studio
              </button>
              {aiRenderUrl && (
                <button
                  type="button"
                  className={showAiRender ? 'active' : ''}
                  onClick={() => setShowAiRender(true)}
                >
                  AI Render
                </button>
              )}
            </div>
          </div>

          <TryOnCanvas
            model={model}
            equipped={equipped}
            fitOverrides={fitOverrides}
            backdrop={backdrop}
            calibrating={calibrating}
            onLandmarksChange={onUpdateLandmarks}
            canvasRef={canvasRef}
            aiRenderUrl={aiRenderUrl}
            showAiRender={showAiRender}
          />

          {calibrating && (
            <div className="calib-banner">
              Drag the dashed lines to align head, shoulders, waist, hips, and ankles.
            </div>
          )}

          <div className="stage-bottom-bar">
            <div className="stage-btn-group">
              <button
                id="btn-stage-ai-render"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleAiRender}
                disabled={aiRendering}
              >
                <Sparkles size={12} />
                {aiRendering ? 'Rendering…' : 'Photorealistic AI Try-On'}
              </button>
              <button
                id="btn-stage-calibrate"
                type="button"
                className={`btn btn-sm ${calibrating ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setCalibrating((v) => !v)}
              >
                <SlidersHorizontal size={12} />
                {calibrating ? 'Done Aligning' : 'Align Fit'}
              </button>
            </div>
            <div className="stage-btn-group">
              <button
                id="btn-stage-save-look"
                type="button"
                className="btn btn-secondary btn-sm"
                aria-label="Save Outfit"
                onClick={() => setSaveDialogOpen(true)}
                disabled={!equippedList.length}
              >
                <Bookmark size={12} />
                Save
              </button>
              <button
                id="btn-stage-export"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExport}
                disabled={!equippedList.length}
              >
                <Download size={12} />
                Download
              </button>
              <button
                id="btn-stage-clear"
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setAiRenderUrl(null);
                  setShowAiRender(false);
                  setAiRenderError(null);
                  setAiRenderErrorCode(null);
                  onClearOutfit();
                }}
              >
                <RotateCcw size={12} />
                Clear
              </button>
            </div>
          </div>

          {/* Wearing Now Strip */}
          <div className="stage-wearing-strip">
            <div className="stage-wearing-items">
              {equippedList.length === 0 ? (
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Nothing on yet — tap any piece on the right to try it on.
                </span>
              ) : (
                equippedList.map((g) => (
                  <div key={g.id} className="stage-wearing-chip" title={g.title}>
                    <img src={g.cutoutUrl} alt={g.title} />
                    <button
                      type="button"
                      className="stage-wearing-remove"
                      onClick={() => {
                        setShowAiRender(false);
                        onToggleGarment(g);
                      }}
                      aria-label={`Remove ${g.title}`}
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))
              )}
            </div>
            {equippedList.length > 0 && (
              <button
                type="button"
                className="btn-text-link"
                style={{ fontSize: 11.5, whiteSpace: 'nowrap', flexShrink: 0 }}
                onClick={() => setRailTab('look')}
              >
                Adjust Fit →
              </button>
            )}
          </div>

          {aiRenderError && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 16px',
                background: '#fdf4f2',
                borderTop: '1px solid #eccfc9',
                color: '#8f2d23',
                fontSize: 12,
                lineHeight: 1.45,
                wordBreak: 'break-word',
              }}
            >
              <span>{aiRenderError}</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                {(aiRenderErrorCode === 'BILLING_REQUIRED' ||
                  aiRenderErrorCode === 'TOKEN_REQUIRED' ||
                  aiRenderErrorCode === 'QUOTA_EXCEEDED') && (
                  <button
                    id="btn-error-open-preferences"
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={onOpenSettings}
                    style={{ borderColor: '#d9b1aa', color: '#8f2d23', background: '#fff' }}
                  >
                    AI Setup
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAiRenderError(null);
                    setAiRenderErrorCode(null);
                  }}
                  aria-label="Dismiss error"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#8f2d23',
                    padding: 2,
                    flexShrink: 0,
                    display: 'inline-flex',
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Rail: Spacious 2-Col Clothes Rack + Fit Controls */}
        <div className="rail-panel">
          <div className="rail-tabs">
            <button
              id="rail-tab-rack"
              type="button"
              className={`rail-tab${railTab === 'rack' ? ' active' : ''}`}
              onClick={() => setRailTab('rack')}
            >
              Pick Clothes ({garments.length})
            </button>
            <button
              id="rail-tab-look"
              type="button"
              className={`rail-tab${railTab === 'look' ? ' active' : ''}`}
              onClick={() => setRailTab('look')}
            >
              Wearing Now &amp; Fit ({equippedList.length})
            </button>
          </div>

          {railTab === 'rack' ? (
            <>
              {/* Instant Outfit Ideas */}
              <div className="stylist-strip">
                <div className="stylist-head">
                  <div>
                    <span className="eyebrow" style={{ fontSize: 9.5 }}>Instant Outfit Ideas</span>
                    <div className="editorial-h3" style={{ fontSize: 17, marginTop: 2 }}>
                      Tap an occasion to get dressed
                    </div>
                  </div>
                  <button
                    id="btn-studio-style-me"
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleStyleMe(occasion, true)}
                    disabled={stylingBusy}
                  >
                    <Sparkles size={12} />
                    {stylingBusy ? 'Styling…' : 'New Ideas'}
                  </button>
                </div>

                <div className="pill-row" style={{ marginTop: 10 }}>
                  {['Work', 'Weekend', 'Evening', 'Travel'].map((occ) => (
                    <button
                      key={occ}
                      id={`occasion-pill-${occ.toLowerCase()}`}
                      type="button"
                      className={`filter-pill${occasion === occ ? ' active' : ''}`}
                      onClick={() => handleStyleMe(occ, false)}
                      disabled={stylingBusy}
                    >
                      {occ}
                    </button>
                  ))}
                </div>

                {suggestions.length > 0 && (
                  <div className="stylist-cards">
                    {suggestions.slice(0, 4).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="stylist-card"
                        onClick={() => {
                          setShowAiRender(false);
                          onApplyLookIds(s.garmentIds);
                        }}
                      >
                        <div className="stylist-thumbs">
                          {s.pieces.slice(0, 4).map((p) => (
                            <img key={p.id} src={p.cutoutUrl} alt={p.title} />
                          ))}
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--ink-primary)' }}>{s.title}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                          {s.stylistNote}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Category Pills + Search */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="pill-row">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      id={`rack-cat-${c.id}`}
                      type="button"
                      className={`filter-pill${category === c.id ? ' active' : ''}`}
                      onClick={() => setCategory(c.id)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Search size={14} style={{ position: 'absolute', left: 11, color: 'var(--ink-muted)' }} />
                  <input
                    className="search-input"
                    style={{ width: '100%', paddingLeft: 34 }}
                    placeholder="Search clothes, color, or brand…"
                    value={rackSearch}
                    onChange={(e) => setRackSearch(e.target.value)}
                  />
                </div>
              </div>

              {/* 2-Column Museum Garment Rack */}
              <div className="rack-grid">
                {filteredRack.map((g) => {
                  const isSelected = equipped[g.category]?.id === g.id;
                  return (
                    <button
                      key={g.id}
                      id={`rack-item-${g.id}`}
                      type="button"
                      className={`garment-card${isSelected ? ' selected' : ''}`}
                      onClick={() => {
                        setShowAiRender(false);
                        onToggleGarment(g);
                      }}
                    >
                      <div className="garment-frame">
                        <img src={g.cutoutUrl} alt={g.title} loading="lazy" />
                        {isSelected && (
                          <span className="garment-wearing-pill">
                            <Check size={10} strokeWidth={2.5} /> Wearing
                          </span>
                        )}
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
                          <span>{CAT_LABELS[g.category]}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="garment-card"
                  onClick={onAddGarment}
                >
                  <div
                    className="garment-frame"
                    style={{
                      background: 'var(--bg-studio)',
                      borderStyle: 'dashed',
                      flexDirection: 'column',
                      gap: 8,
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <Plus size={22} strokeWidth={1.4} />
                    <span style={{ fontSize: 12, fontWeight: 500 }}>Add Clothes</span>
                  </div>
                </button>
              </div>
            </>
          ) : (
            <div className="active-look-list">
              {equippedList.length === 0 ? (
                <div className="empty-state">
                  <p style={{ margin: '0 0 12px' }}>You are not wearing any pieces yet.</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRailTab('rack')}>
                    Pick Clothes
                  </button>
                </div>
              ) : (
                equippedList.map((g) => {
                  const fit = fitOverrides[g.id] || g.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: false };
                  return (
                    <div key={g.id} className="active-piece-row">
                      <div className="active-piece-head">
                        <div className="active-piece-thumb">
                          <img src={g.cutoutUrl} alt={g.title} />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="garment-brand">{g.brand} · {CAT_LABELS[g.category]}</div>
                          <div style={{ fontWeight: 500, fontSize: 13.5 }}>{g.title}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                            {g.colorName} {g.priceUsd ? `· $${g.priceUsd}` : ''} {g.creatorHandle ? `· @${g.creatorHandle}` : ''}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {g.category === 'top' && (
                            <button
                              type="button"
                              className={`btn btn-sm ${fit.tuck ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() => onUpdateFit(g.id, { ...fit, tuck: !fit.tuck })}
                            >
                              {fit.tuck ? 'Tucked In' : 'Untucked'}
                            </button>
                          )}
                          {g.sourceUrl && (
                            <a
                              href={`/r/${encodeURIComponent(g.id)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="icon-btn"
                              title="Shop this piece"
                            >
                              <ExternalLink size={13} />
                            </a>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => onToggleGarment(g)}
                            title="Take off"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="active-piece-controls">
                        <label className="slider-field">
                          Size ({Math.round(fit.scale * 100)}%)
                          <input
                            type="range"
                            min={0.75}
                            max={1.32}
                            step={0.02}
                            value={fit.scale}
                            onChange={(e) => onUpdateFit(g.id, { ...fit, scale: Number(e.target.value) })}
                          />
                        </label>
                        <label className="slider-field">
                          Up / Down
                          <input
                            type="range"
                            min={-0.12}
                            max={0.12}
                            step={0.005}
                            value={fit.offsetY}
                            onChange={(e) => onUpdateFit(g.id, { ...fit, offsetY: Number(e.target.value) })}
                          />
                        </label>
                        <label className="slider-field">
                          Left / Right
                          <input
                            type="range"
                            min={-0.12}
                            max={0.12}
                            step={0.005}
                            value={fit.offsetX}
                            onChange={(e) => onUpdateFit(g.id, { ...fit, offsetX: Number(e.target.value) })}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Save Outfit Modal */}
      {saveDialogOpen && (
        <div className="modal-backdrop" onClick={() => setSaveDialogOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="eyebrow" style={{ fontSize: 9.5 }}>Save Outfit</span>
                <h2 className="editorial-h2">Keep this look for later</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSaveDialogOpen(false)} aria-label="Close">
                <X size={15} />
              </button>
            </div>
            <form className="modal-body" onSubmit={handleSaveLookSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label className="field">
                Outfit Name
                <input
                  value={lookTitle}
                  onChange={(e) => setLookTitle(e.target.value)}
                  required
                  maxLength={80}
                />
              </label>
              <label className="field">
                Occasion
                <select value={lookOccasion} onChange={(e) => setLookOccasion(e.target.value)}>
                  <option>Work</option>
                  <option>Weekend</option>
                  <option>Evening</option>
                  <option>Travel</option>
                </select>
              </label>
              <label className="field">
                Styling Notes
                <textarea
                  rows={3}
                  value={lookNote}
                  onChange={(e) => setLookNote(e.target.value)}
                  placeholder="Optional layering or sizing notes…"
                  maxLength={280}
                />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setSaveDialogOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Outfit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
