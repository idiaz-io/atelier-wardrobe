import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  Download,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { TryOnCanvas } from './TryOnCanvas';
import { GarmentCarouselDial, type DialRowConfig } from './GarmentCarouselDial';
import { apiVirtualTryOn } from '../data/store';
import { exportLookCard } from '../utils/tryOnRenderer';
import type {
  BackdropMode,
  FitAdjust,
  Garment,
  GarmentCategory,
  ModelLandmarks,
  UserModel,
} from '../types';

interface FittingStudioViewProps {
  model: UserModel;
  garments: Garment[];
  equipped: Partial<Record<GarmentCategory, Garment>>;
  fitOverrides: Record<string, FitAdjust>;
  onToggleGarment: (g: Garment) => void;
  onSetSlot: (cat: GarmentCategory, g: Garment | null) => void;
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

const OCCASIONS = ['All', 'Work', 'Weekend', 'Evening', 'Travel'] as const;

export function FittingStudioView({
  model,
  garments,
  equipped,
  fitOverrides,
  onSetSlot,
  onUpdateFit,
  onSaveLook,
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
  const [backdrop, setBackdrop] = useState<BackdropMode>('pure-white');
  const [calibrating, setCalibrating] = useState(false);
  const [occasion, setOccasion] = useState<string>('All');
  const [activePopoverCat, setActivePopoverCat] = useState<GarmentCategory | null>(null);

  const [aiRendering, setAiRendering] = useState(false);
  const [aiRenderUrl, setAiRenderUrl] = useState<string | null>(null);
  const [showAiRender, setShowAiRender] = useState(false);
  const [aiRenderError, setAiRenderError] = useState<string | null>(null);
  const [aiRenderErrorCode, setAiRenderErrorCode] = useState<string | null>(null);

  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [lookTitle, setLookTitle] = useState('Studio Edit');

  // Organize wardrobe into the 3 signature Parc Studio horizontal tracks (+ extra accents)
  const upperItems = useMemo(
    () => garments.filter((g) => g.category === 'outerwear' || g.category === 'top' || g.category === 'dress'),
    [garments]
  );
  const bottomItems = useMemo(() => garments.filter((g) => g.category === 'bottom'), [garments]);
  const footwearItems = useMemo(() => garments.filter((g) => g.category === 'footwear'), [garments]);
  const headwearItems = useMemo(() => garments.filter((g) => g.category === 'headwear'), [garments]);
  const accessoryItems = useMemo(() => garments.filter((g) => g.category === 'accessory'), [garments]);

  const activeUpper = equipped.outerwear || equipped.top || equipped.dress || null;
  const activeBottom = equipped.bottom || null;
  const activeFootwear = equipped.footwear || null;

  const equippedList = useMemo(
    () => Object.values(equipped).filter((g): g is Garment => Boolean(g)),
    [equipped]
  );

  const handleSelectUpper = (g: Garment | null) => {
    setShowAiRender(false);
    if (!g) {
      onSetSlot('outerwear', null);
      onSetSlot('top', null);
      onSetSlot('dress', null);
      return;
    }
    if (g.category === 'outerwear') {
      onSetSlot('outerwear', g);
    } else if (g.category === 'dress') {
      onSetSlot('outerwear', null);
      onSetSlot('top', null);
      onSetSlot('dress', g);
    } else {
      onSetSlot('outerwear', null);
      onSetSlot('top', g);
    }
  };

  // Choreographed staggered 3-row outfit shuffle
  const handleShuffle = (targetOccasion = occasion) => {
    setShowAiRender(false);
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)] || null;
    const pool = (arr: Garment[]) => {
      if (targetOccasion === 'Work') {
        const hits = arr.filter((g) => /blazer|trench|trouser|loafer|shirt|knit/i.test(g.title));
        return hits.length ? hits : arr;
      }
      if (targetOccasion === 'Weekend') {
        const hits = arr.filter((g) => /bomber|chore|denim|tee|sneaker|cap/i.test(g.title));
        return hits.length ? hits : arr;
      }
      if (targetOccasion === 'Evening') {
        const hits = arr.filter((g) => /leather|blazer|skirt|loafer|obsidian|charcoal/i.test(`${g.title} ${g.colorName}`));
        return hits.length ? hits : arr;
      }
      return arr;
    };

    const nextUpper = pick(pool(upperItems));
    const nextBottom = pick(pool(bottomItems));
    const nextShoes = pick(pool(footwearItems));

    setTimeout(() => handleSelectUpper(nextUpper), 0);
    setTimeout(() => onSetSlot('bottom', nextBottom), 120);
    setTimeout(() => onSetSlot('footwear', nextShoes), 240);
    if (targetOccasion !== 'All') {
      onToast(`Styled for ${targetOccasion}.`);
    }
  };

  const dialRows: DialRowConfig[] = [
    {
      id: 'upper',
      label: 'Coats & Tops',
      items: upperItems,
      activeId: activeUpper?.id || null,
      onSelect: handleSelectUpper,
    },
    {
      id: 'bottom',
      label: 'Bottoms',
      items: bottomItems,
      activeId: activeBottom?.id || null,
      onSelect: (g) => {
        setShowAiRender(false);
        onSetSlot('bottom', g);
      },
    },
    {
      id: 'footwear',
      label: 'Shoes',
      items: footwearItems,
      activeId: activeFootwear?.id || null,
      compact: true,
      onSelect: (g) => {
        setShowAiRender(false);
        onSetSlot('footwear', g);
      },
    },
  ];

  const extraDialRows: DialRowConfig[] = [
    ...(headwearItems.length
      ? [
          {
            id: 'headwear',
            label: 'Hats',
            items: headwearItems,
            activeId: equipped.headwear?.id || null,
            compact: true,
            onSelect: (g: Garment | null) => {
              setShowAiRender(false);
              onSetSlot('headwear', g);
            },
          },
        ]
      : []),
    ...(accessoryItems.length
      ? [
          {
            id: 'accessory',
            label: 'Bags',
            items: accessoryItems,
            activeId: equipped.accessory?.id || null,
            compact: true,
            onSelect: (g: Garment | null) => {
              setShowAiRender(false);
              onSetSlot('accessory', g);
            },
          },
        ]
      : []),
  ];

  const handleAiRender = async () => {
    if (!equippedList.length) {
      onToast('Pick at least one garment on the dial first.');
      return;
    }
    const activeProvider =
      aiProvider === 'huggingface' && hfToken
        ? 'huggingface'
        : aiProvider === 'gemini' && geminiApiKey
          ? 'gemini'
          : hfToken
            ? 'huggingface'
            : 'gemini';

    if (!hfToken && !geminiApiKey) {
      onOpenSettings();
      onToast('Add a free Hugging Face token or Gemini key in AI Setup to generate photorealistic try-on.');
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
        onToast(`Rendered via ${res.model || 'AI'}.`);
      } else {
        setAiRenderError(res.message || 'Could not generate photorealistic try-on.');
        setAiRenderErrorCode(res.code || null);
      }
    } catch {
      setAiRenderError('Photorealistic try-on is unavailable right now.');
      setAiRenderErrorCode('RENDER_FAILED');
    } finally {
      setAiRendering(false);
    }
  };

  const handleExport = async () => {
    if (!canvasRef.current) return;
    await exportLookCard(
      canvasRef.current,
      equippedList,
      activeUpper ? `${activeUpper.colorName} Edit` : 'ATELIER Edit'
    );
    onToast('Downloaded outfit card.');
  };

  const popoverGarment = activePopoverCat ? equipped[activePopoverCat] || null : null;
  const popoverFit = popoverGarment
    ? fitOverrides[popoverGarment.id] || popoverGarment.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: false }
    : null;

  return (
    <section className={`parc-studio${backdrop === 'alabaster' ? ' warm' : ''}`} aria-label="Virtual Fitting Room">
      {/* Utilitarian centered header — mirrors Parc Studio reference */}
      <div className="parc-header">
        <div className="parc-title-row">
          <span className="parc-title">
            Your Wardrobe ({garments.length})
          </span>
          <button
            type="button"
            className="btn-ghost"
            style={{ fontSize: 10, padding: '2px 8px', height: 22, letterSpacing: '0.1em', textTransform: 'uppercase' }}
            onClick={() => setBackdrop((b) => (b === 'pure-white' ? 'alabaster' : 'pure-white'))}
          >
            {backdrop === 'pure-white' ? 'Porcelain' : 'Warm'}
          </button>
        </div>

        <div className="parc-occ-strip" role="group" aria-label="Occasion">
          {OCCASIONS.map((occ) => (
            <button
              key={occ}
              type="button"
              className={`parc-occ-btn${occasion === occ ? ' active' : ''}`}
              onClick={() => {
                setOccasion(occ);
                if (occ !== 'All') handleShuffle(occ);
              }}
            >
              {occ}
            </button>
          ))}
        </div>
      </div>

      {/* Central Full-Body Stage with Floating Frosted Flank Pills */}
      <div className="parc-stage-wrap">
        <AnimatePresence>
          {activeUpper && (
            <motion.button
              key={`flank-upper-${activeUpper.id}`}
              type="button"
              className={`flank-pill flank-pill-left${activePopoverCat === activeUpper.category ? ' selected' : ''}`}
              title={`${activeUpper.title} — adjust fit`}
              aria-label={`Adjust ${activeUpper.title}`}
              initial={{ opacity: 0, scale: 0.72, x: -16 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.72, x: -16 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              onClick={() =>
                setActivePopoverCat((cur) => (cur === activeUpper.category ? null : activeUpper.category))
              }
            >
              <img src={activeUpper.cutoutUrl} alt={activeUpper.title} />
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {equipped.outerwear && equipped.top && (
            <motion.button
              key={`flank-top-${equipped.top.id}`}
              type="button"
              className={`flank-pill flank-pill-left-sub${activePopoverCat === 'top' ? ' selected' : ''}`}
              title={`${equipped.top.title} — adjust fit`}
              aria-label={`Adjust ${equipped.top.title}`}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              onClick={() => setActivePopoverCat((cur) => (cur === 'top' ? null : 'top'))}
            >
              <img src={equipped.top.cutoutUrl} alt={equipped.top.title} />
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {activeBottom && (
            <motion.button
              key={`flank-bottom-${activeBottom.id}`}
              type="button"
              className={`flank-pill flank-pill-right${activePopoverCat === 'bottom' ? ' selected' : ''}`}
              title={`${activeBottom.title} — adjust fit`}
              aria-label={`Adjust ${activeBottom.title}`}
              initial={{ opacity: 0, scale: 0.72, x: 16 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.72, x: 16 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              onClick={() => setActivePopoverCat((cur) => (cur === 'bottom' ? null : 'bottom'))}
            >
              <img src={activeBottom.cutoutUrl} alt={activeBottom.title} />
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {equipped.accessory && (
            <motion.button
              key={`flank-acc-${equipped.accessory.id}`}
              type="button"
              className={`flank-pill flank-pill-right-sub${activePopoverCat === 'accessory' ? ' selected' : ''}`}
              title={`${equipped.accessory.title} — adjust fit`}
              aria-label={`Adjust ${equipped.accessory.title}`}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              onClick={() => setActivePopoverCat((cur) => (cur === 'accessory' ? null : 'accessory'))}
            >
              <img src={equipped.accessory.cutoutUrl} alt={equipped.accessory.title} />
            </motion.button>
          )}
        </AnimatePresence>

        <div className="parc-stage-canvas">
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
        </div>

        {/* Sleek Floating Fit Popover when clicking any flank pill */}
        <AnimatePresence>
          {popoverGarment && popoverFit && (
            <motion.div
              key="fit-popover"
              className="fit-popover"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="fit-popover-head">
                <div style={{ minWidth: 0 }}>
                  <div className="eyebrow" style={{ fontSize: 9 }}>Adjust Fit</div>
                  <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {popoverGarment.title}
                  </div>
                </div>
                <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setActivePopoverCat(null)}>
                  <X size={13} />
                </button>
              </div>

              <label className="fit-popover-slider">
                <span>Size ({Math.round(popoverFit.scale * 100)}%)</span>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.01}
                  value={popoverFit.scale}
                  onChange={(e) => onUpdateFit(popoverGarment.id, { ...popoverFit, scale: Number(e.target.value) })}
                />
              </label>

              <label className="fit-popover-slider">
                <span>Up / Down</span>
                <input
                  type="range"
                  min={-0.12}
                  max={0.12}
                  step={0.005}
                  value={popoverFit.offsetY}
                  onChange={(e) => onUpdateFit(popoverGarment.id, { ...popoverFit, offsetY: Number(e.target.value) })}
                />
              </label>

              <label className="fit-popover-slider">
                <span>Left / Right</span>
                <input
                  type="range"
                  min={-0.1}
                  max={0.1}
                  step={0.005}
                  value={popoverFit.offsetX}
                  onChange={(e) => onUpdateFit(popoverGarment.id, { ...popoverFit, offsetX: Number(e.target.value) })}
                />
              </label>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                {popoverGarment.category === 'top' ? (
                  <button
                    type="button"
                    className={`filter-pill${popoverFit.tuck ? ' active' : ''}`}
                    style={{ height: 28, fontSize: 10 }}
                    onClick={() => onUpdateFit(popoverGarment.id, { ...popoverFit, tuck: !popoverFit.tuck })}
                  >
                    {popoverFit.tuck ? 'Tucked In' : 'Untucked'}
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  style={{ color: 'var(--accent-warn)' }}
                  onClick={() => {
                    onSetSlot(popoverGarment.category, null);
                    setActivePopoverCat(null);
                  }}
                >
                  <Trash2 size={12} /> Remove
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Exact Parc Studio 3-Row Center-Locked Horizontal Garment Carousel */}
      <GarmentCarouselDial rows={dialRows} extraRows={extraDialRows} />

      {/* AI Error Banner if any */}
      {aiRenderError && (
        <div className="parc-ai-error" role="alert">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <strong>{aiRenderErrorCode === 'BILLING_REQUIRED' ? 'API Credits Needed' : 'AI Render Notice'}</strong>
            <button type="button" className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => setAiRenderError(null)}>
              <X size={12} />
            </button>
          </div>
          <span style={{ color: 'var(--ink-secondary)' }}>{aiRenderError}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenSettings}>
              Open AI Setup
            </button>
          </div>
        </div>
      )}

      {/* Floating Bottom Frosted Action Dock */}
      <div className="parc-actions-bar" role="toolbar" aria-label="Fitting actions">
        <button
          id="btn-stage-ai-render"
          type="button"
          className="parc-action-pill primary"
          onClick={handleAiRender}
          disabled={aiRendering}
        >
          <Sparkles size={12} />
          {aiRendering ? 'Rendering…' : 'AI Try-On'}
        </button>

        {aiRenderUrl && (
          <button
            type="button"
            className={`parc-action-pill${showAiRender ? ' active' : ''}`}
            onClick={() => setShowAiRender((v) => !v)}
          >
            {showAiRender ? 'Live View' : 'AI Render'}
          </button>
        )}

        <div className="parc-action-sep" />

        <button
          id="btn-stage-shuffle"
          type="button"
          className="parc-action-pill"
          onClick={() => handleShuffle(occasion)}
        >
          <Shuffle size={12} /> Shuffle
        </button>
        <button
          id="btn-stage-calibrate"
          type="button"
          className={`parc-action-pill${calibrating ? ' active' : ''}`}
          onClick={() => setCalibrating((v) => !v)}
        >
          <SlidersHorizontal size={12} /> {calibrating ? 'Done' : 'Align'}
        </button>
        <button
          id="btn-stage-save-look"
          type="button"
          className="parc-action-pill"
          onClick={() => setSaveDialogOpen(true)}
          disabled={!equippedList.length}
        >
          <Bookmark size={12} /> Save
        </button>
        <button
          id="btn-stage-export"
          type="button"
          className="parc-action-pill"
          onClick={handleExport}
          disabled={!equippedList.length}
        >
          <Download size={12} /> Export
        </button>
      </div>

      {/* Save Outfit Modal */}
      {saveDialogOpen && (
        <div className="modal-backdrop" onClick={() => setSaveDialogOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">Save Look</span>
                <h2 className="editorial-h2">Name this outfit</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSaveDialogOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <form
              className="modal-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveLook(
                  lookTitle || 'Studio Edit',
                  occasion === 'All' ? 'Everyday' : occasion,
                  equippedList.map((g) => g.title).join(', ')
                );
                setSaveDialogOpen(false);
              }}
            >
              <label className="field">
                Outfit Title
                <input value={lookTitle} onChange={(e) => setLookTitle(e.target.value)} maxLength={60} />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSaveDialogOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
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
