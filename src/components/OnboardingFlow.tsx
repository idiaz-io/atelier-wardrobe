import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { TryOnCanvas } from './TryOnCanvas';
import {
  DEFAULT_STUDIO_MODELS,
  apiPressGarment,
  apiValidateModel,
} from '../data/store';
import { tryNeuralCutout } from '../utils/clientCutout';
import type {
  Garment,
  GarmentCategory,
  ModelValidationResult,
  UserModel,
} from '../types';

interface OnboardingFlowProps {
  garments: Garment[];
  geminiApiKey?: string;
  onComplete: (opts: {
    model: UserModel | null;
    addedGarments: Garment[];
  }) => void;
  onSaveModel: (modelData: Omit<UserModel, 'id' | 'ownerId' | 'updatedAt'>) => Promise<void>;
  onSaveGarment: (
    payload: Omit<Garment, 'id' | 'ownerId' | 'isFeatured' | 'createdAt' | 'updatedAt'>
  ) => Promise<Garment | void>;
  onSkip: () => void;
  onToast: (msg: string) => void;
}

const TEASER_IDS = ['g_trench_camel', 'g_blazer_charcoal', 'g_bomber_espresso'];

export function OnboardingFlow({
  garments,
  geminiApiKey,
  onComplete,
  onSaveModel,
  onSaveGarment,
  onSkip,
  onToast,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [teaserIdx, setTeaserIdx] = useState(0);

  // Step 2: Model + real validation
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [modelDraft, setModelDraft] = useState<UserModel>(DEFAULT_STUDIO_MODELS[0]);
  const [bodyFit, setBodyFit] = useState<'Tailored' | 'Relaxed' | 'Oversized'>('Tailored');
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<ModelValidationResult | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string>(DEFAULT_STUDIO_MODELS[0].id);

  // Step 3: Closet capture / magic press demo
  const garmentFileRef = useRef<HTMLInputElement | null>(null);
  const [pressing, setPressing] = useState(false);
  const [pressLabel, setPressLabel] = useState('Removing background & pressing creases…');
  const [pressedPreview, setPressedPreview] = useState<{ before: string; after: string; title: string } | null>(null);
  const [addedGarments, setAddedGarments] = useState<Garment[]>([]);

  const teaserPieces = TEASER_IDS.map((id) => garments.find((g) => g.id === id)).filter(
    (g): g is Garment => Boolean(g)
  );
  const activeTeaserOuterwear = teaserPieces[teaserIdx % Math.max(1, teaserPieces.length)];
  const teaserTrousers = garments.find((g) => g.id === 'g_trousers_oatmeal');
  const teaserLoafers = garments.find((g) => g.id === 'g_loafers_black');

  useEffect(() => {
    if (step !== 1 || teaserPieces.length < 2) return;
    const timer = setInterval(() => {
      setTeaserIdx((i) => (i + 1) % teaserPieces.length);
    }, 2200);
    return () => clearInterval(timer);
  }, [step, teaserPieces.length]);

  const handleModelFile = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result);
      setValidating(true);
      setValidation(null);
      setSelectedPreset('');
      setModelDraft((prev) => ({
        ...prev,
        id: 'custom-draft',
        label: 'My Photo',
        photoUrl: dataUrl,
      }));
      try {
        const res = await apiValidateModel(dataUrl);
        setValidation(res);
        if (res.processed) {
          setModelDraft({
            id: 'custom-validated',
            label: 'My Photo',
            photoUrl: res.processed.photoUrl,
            heightCm: 172,
            bodyFit,
            landmarks: res.processed.landmarks,
            templateId: '',
          });
        }
        onToast(res.valid ? 'Full-body photo verified!' : 'Check the tips to improve your photo.');
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Could not validate photo right now.');
      } finally {
        setValidating(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickPreset = (tpl: UserModel) => {
    setSelectedPreset(tpl.id);
    setModelDraft({ ...tpl, bodyFit });
    setValidation({
      ok: true,
      valid: true,
      score: 100,
      summary: 'Studio model pre-verified for exact alignment.',
      checks: [
        { id: 'resolution', label: 'Crisp resolution & sharpness', passed: true, detail: '720×960px studio capture' },
        { id: 'framing', label: 'Vertical full-body framing', passed: true, detail: 'Portrait ratio 1.33:1' },
        { id: 'lighting', label: 'Even natural lighting', passed: true, detail: 'Balanced gallery daylight' },
        { id: 'silhouette', label: 'Head-to-toe person silhouette', passed: true, detail: 'Landmarks locked' },
      ],
      processed: null,
    });
  };

  const handleConfirmModel = async () => {
    const chosen: UserModel = { ...modelDraft, bodyFit };
    await onSaveModel({
      label: chosen.label || 'My Photo',
      photoUrl: chosen.photoUrl,
      heightCm: chosen.heightCm || 172,
      bodyFit,
      landmarks: chosen.landmarks,
      templateId: selectedPreset || '',
    }).catch(() => {});
    setStep(3);
  };

  const runMagicPress = async (dataUrl: string, titleHint: string, categoryHint: GarmentCategory | '' = '') => {
    setPressing(true);
    setPressedPreview({ before: dataUrl, after: '', title: titleHint });
    setPressLabel('Isolating silhouette & stripping clutter…');
    try {
      const cutout = await tryNeuralCutout(dataUrl, setPressLabel);
      const inputBase64 = cutout.dataUrl;
      const alreadyCutout = cutout.usedNeural;
      setPressLabel('Pressing creases & balancing daylight…');
      const res = await apiPressGarment({
        imageBase64: inputBase64,
        alreadyCutout,
        pressStrength: 62,
        brightnessBoost: 1.04,
        categoryHint: categoryHint || undefined,
        geminiApiKey,
      });

      const resolvedCat = (res.category || categoryHint || 'outerwear') as GarmentCategory;
      const newTitle = res.aiMeta?.title || titleHint;
      setPressedPreview({ before: dataUrl, after: res.cutoutUrl, title: newTitle });

      const draft: Garment = {
        id: `onboard_${Date.now()}`,
        ownerId: 'local',
        creatorHandle: 'member',
        title: newTitle,
        brand: res.aiMeta?.brand || 'My Closet',
        category: resolvedCat,
        colorHex: res.dominantColorHex || '#62684B',
        colorName: res.dominantColorName || 'Olive',
        season: 'All-Season',
        priceUsd: 0,
        storeName: 'Personal Closet',
        sourceUrl: '',
        size: 'M',
        fitNotes: 'Added during guided setup.',
        cutoutUrl: res.cutoutUrl,
        originalUrl: '',
        pressedScore: res.pressedScore || 96,
        fitAdjust: res.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: resolvedCat === 'top' },
        isPublic: false,
        isFeatured: false,
        isWishlist: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      try {
        const saved = await onSaveGarment({
          creatorHandle: draft.creatorHandle,
          title: draft.title,
          brand: draft.brand,
          category: draft.category,
          colorHex: draft.colorHex,
          colorName: draft.colorName,
          season: draft.season,
          priceUsd: 0,
          storeName: draft.storeName,
          sourceUrl: '',
          size: draft.size,
          fitNotes: draft.fitNotes,
          cutoutUrl: draft.cutoutUrl,
          originalUrl: '',
          pressedScore: draft.pressedScore,
          fitAdjust: draft.fitAdjust,
          isPublic: false,
          isWishlist: false,
        });
        setAddedGarments((prev) => [saved || draft, ...prev]);
      } catch {
        setAddedGarments((prev) => [draft, ...prev]);
      }
      onToast(`Pressed "${newTitle}" into your closet.`);
    } catch {
      onToast('Could not process that photo right now — try a clearer picture.');
    } finally {
      setPressing(false);
    }
  };

  const handleGarmentFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      runMagicPress(String(reader.result), file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') || 'Scanned Piece');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDemoJacket = async () => {
    setPressing(true);
    setPressedPreview({
      before: '/assets/studio/sample_wrinkled_jacket.jpg',
      after: '',
      title: 'Pressed Olive Chore Jacket',
    });
    setPressLabel('Stripping background & pressing creases…');
    await new Promise((res) => setTimeout(res, 1200));
    const cutoutUrl = '/assets/cutouts/garment_olive_chore.webp';
    setPressedPreview({
      before: '/assets/studio/sample_wrinkled_jacket.jpg',
      after: cutoutUrl,
      title: 'Pressed Olive Chore Jacket',
    });
    const draft: Garment = {
      id: `onboard_demo_${Date.now()}`,
      ownerId: 'local',
      creatorHandle: 'member',
      title: 'Pressed Olive Chore Jacket',
      brand: 'Demo Scan',
      category: 'outerwear',
      colorHex: '#62684B',
      colorName: 'Olive',
      season: 'All-Season',
      priceUsd: 0,
      storeName: 'Personal Closet',
      sourceUrl: '',
      size: 'M',
      fitNotes: 'Cleaned and pressed from wrinkled bedroom jacket demo photo.',
      cutoutUrl,
      originalUrl: '/assets/studio/sample_wrinkled_jacket.jpg',
      pressedScore: 98,
      fitAdjust: { scale: 1, offsetX: 0, offsetY: 0, tuck: false },
      isPublic: false,
      isFeatured: false,
      isWishlist: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    try {
      const saved = await onSaveGarment({
        creatorHandle: draft.creatorHandle,
        title: draft.title,
        brand: draft.brand,
        category: draft.category,
        colorHex: draft.colorHex,
        colorName: draft.colorName,
        season: draft.season,
        priceUsd: 0,
        storeName: draft.storeName,
        sourceUrl: '',
        size: draft.size,
        fitNotes: draft.fitNotes,
        cutoutUrl: draft.cutoutUrl,
        originalUrl: draft.originalUrl,
        pressedScore: draft.pressedScore,
        fitAdjust: draft.fitAdjust,
        isPublic: false,
        isWishlist: false,
      });
      setAddedGarments((prev) => [saved || draft, ...prev]);
    } catch {
      setAddedGarments((prev) => [draft, ...prev]);
    } finally {
      setPressing(false);
    }
    onToast('Demo jacket pressed into your closet.');
  };

  return (
    <div className="onboard-overlay" role="dialog" aria-modal="true" aria-label="ATELIER guided setup">
      <div className="onboard-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <BrandMark size={26} />
          <span className="brand-wordmark" style={{ fontSize: 16 }}>ATELIER</span>
        </div>

        <div className="onboard-progress" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`onboard-dot${step === n ? ' active' : step > n ? ' done' : ''}`}
              style={{ width: step === n ? 28 : 10 }}
            />
          ))}
        </div>

        <button id="btn-onboard-skip" type="button" className="btn-ghost btn-sm" onClick={onSkip}>
          Skip to Fitting Room →
        </button>
      </div>

      <div className="onboard-body">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              className="onboard-welcome-grid"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            >
              <div>
                <span className="eyebrow">Private Digital Wardrobe</span>
                <h1 className="onboard-hero-title">
                  Dress yourself <em>before</em> you get dressed.
                </h1>
                <p style={{ marginTop: 18, fontSize: 15, lineHeight: 1.65, color: 'var(--ink-secondary)', maxWidth: 460 }}>
                  Save one full-body photo, snap the clothes already in your closet, and effortlessly swipe outfits on
                  yourself in a calm studio fitting room.
                </p>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 28, flexWrap: 'wrap' }}>
                  <button
                    id="btn-onboard-start"
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setStep(2)}
                  >
                    Start Setup <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-glass"
                    onClick={onSkip}
                  >
                    Explore with Studio Model
                  </button>
                </div>

                <div className="onboard-steps-row">
                  <div className="onboard-step-mini">
                    <span>01</span>
                    <strong>Your Photo</strong>
                    Checked automatically for full-body clarity.
                  </div>
                  <div className="onboard-step-mini">
                    <span>02</span>
                    <strong>Scan Closet</strong>
                    Bed photos become clean floating cutouts.
                  </div>
                  <div className="onboard-step-mini">
                    <span>03</span>
                    <strong>Swipe Outfits</strong>
                    Dial layers smoothly right over your look.
                  </div>
                </div>
              </div>

              <div className="onboard-teaser-stage">
                <div className="eyebrow" style={{ marginBottom: 6 }}>Monthly Edit ({garments.length || 15})</div>
                <div className="onboard-teaser-canvas">
                  <TryOnCanvas
                    model={DEFAULT_STUDIO_MODELS[0]}
                    equipped={{
                      ...(activeTeaserOuterwear ? { outerwear: activeTeaserOuterwear } : {}),
                      ...(teaserTrousers ? { bottom: teaserTrousers } : {}),
                      ...(teaserLoafers ? { footwear: teaserLoafers } : {}),
                    }}
                    fitOverrides={{}}
                    backdrop="pure-white"
                  />
                </div>
                <div style={{ width: 20, height: 1.5, background: 'var(--ink-primary)', margin: '8px 0 4px' }} />
                <div className="onboard-teaser-row">
                  {teaserPieces.map((p, idx) => (
                    <motion.img
                      key={p.id}
                      src={p.cutoutUrl}
                      alt={p.title}
                      animate={{
                        opacity: idx === teaserIdx ? 1 : 0.32,
                        scale: idx === teaserIdx ? 1.16 : 0.88,
                      }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              className="onboard-step-grid"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="onboard-preview-frame">
                <img src={modelDraft.photoUrl} alt={modelDraft.label || 'Model preview'} />
                <div className="onboard-posture-guide" aria-hidden="true" />
                {validating && (
                  <motion.div
                    className="onboard-scan-beam"
                    initial={{ top: '4%' }}
                    animate={{ top: ['4%', '94%', '4%'] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
              </div>

              <div className="onboard-panel">
                <div>
                  <span className="eyebrow">Step 01 of 02 · Your Model</span>
                  <h2 className="editorial-h1">Upload one full-body photo</h2>
                  <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
                    Stand straight in natural light against a plain wall. We automatically check framing, sharpness,
                    lighting, and head-to-toe visibility before saving. Your photo stays strictly private.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    id="btn-onboard-upload-model"
                    type="button"
                    className="btn btn-primary"
                    onClick={() => fileRef.current?.click()}
                    disabled={validating}
                  >
                    <Camera size={14} /> {validating ? 'Checking Photo…' : 'Upload Full-Body Photo'}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleModelFile(f);
                      e.target.value = '';
                    }}
                  />
                </div>

                <div>
                  <div className="eyebrow" style={{ marginBottom: 8 }}>Or Try With a Verified Studio Model</div>
                  <div className="onboard-model-picks">
                    {DEFAULT_STUDIO_MODELS.map((tpl) => (
                      <button
                        key={tpl.id}
                        id={`btn-onboard-model-${tpl.id}`}
                        type="button"
                        className={`filter-pill${selectedPreset === tpl.id ? ' active' : ''}`}
                        onClick={() => handlePickPreset(tpl)}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="eyebrow" style={{ marginBottom: 8 }}>Preferred Fit</div>
                  <div className="onboard-model-picks">
                    {(['Tailored', 'Relaxed', 'Oversized'] as const).map((fit) => (
                      <button
                        key={fit}
                        type="button"
                        className={`filter-pill${bodyFit === fit ? ' active' : ''}`}
                        onClick={() => setBodyFit(fit)}
                      >
                        {fit}
                      </button>
                    ))}
                  </div>
                </div>

                {validation && (
                  <div className="validation-list" role="status" aria-live="polite">
                    {validation.checks.map((c, idx) => (
                      <motion.div
                        key={c.id}
                        className={`validation-row ${c.passed ? 'pass' : 'fail'}`}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.08, duration: 0.28 }}
                      >
                        <span className={`validation-icon ${c.passed ? 'pass' : 'fail'}`}>
                          {c.passed ? <Check size={12} strokeWidth={2.5} /> : <AlertCircle size={12} />}
                        </span>
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{c.label}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>{c.detail}</div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingTop: 4 }}>
                  <button
                    id="btn-onboard-model-next"
                    type="button"
                    className="btn btn-primary"
                    onClick={handleConfirmModel}
                    disabled={validating}
                  >
                    {validation && !validation.valid ? 'Use Anyway & Continue' : 'Continue to Closet'} <ArrowRight size={14} />
                  </button>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setStep(1)}>
                    Back
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              className="onboard-step-grid"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="onboard-preview-frame" style={{ padding: pressedPreview?.after ? 26 : 0 }}>
                {pressedPreview ? (
                  <img
                    src={pressedPreview.after || pressedPreview.before}
                    alt={pressedPreview.title}
                    style={{
                      objectFit: pressedPreview.after ? 'contain' : 'cover',
                      filter: pressedPreview.after ? 'drop-shadow(0 20px 26px rgba(18,18,17,0.18))' : 'none',
                    }}
                  />
                ) : (
                  <img
                    src="/assets/studio/sample_wrinkled_jacket.jpg"
                    alt="Casual garment before cleanup"
                    style={{ objectFit: 'cover' }}
                  />
                )}
                {pressing && (
                  <motion.div
                    className="onboard-scan-beam"
                    initial={{ top: '5%' }}
                    animate={{ top: ['5%', '95%', '5%'] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
              </div>

              <div className="onboard-panel">
                <div>
                  <span className="eyebrow">Step 02 of 02 · Your Closet</span>
                  <h2 className="editorial-h1">Add your first piece</h2>
                  <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
                    Snap any jacket, shirt, or shoe on your bed or hanger. ATELIER strips the background and presses
                    creases into a clean floating cutout automatically.
                  </p>
                </div>

                <div
                  className="onboard-drop-zone"
                  onClick={() => !pressing && garmentFileRef.current?.click()}
                >
                  <Upload size={22} strokeWidth={1.4} style={{ margin: '0 auto 8px', color: 'var(--ink-secondary)' }} />
                  <div style={{ fontSize: 14, fontWeight: 500 }}>
                    {pressing ? pressLabel : 'Drop a garment photo or pick from your device'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                    We also include 15 starter archive pieces so you can try outfits right away.
                  </div>
                  <input
                    ref={garmentFileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleGarmentFile}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    id="btn-onboard-demo-jacket"
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleDemoJacket}
                    disabled={pressing}
                  >
                    <Sparkles size={13} /> {pressing ? 'Pressing…' : 'Try Demo: Wrinkled Jacket'}
                  </button>
                </div>

                {addedGarments.length > 0 && (
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 6 }}>
                      Added to Your Closet ({addedGarments.length})
                    </div>
                    <div className="onboard-tray">
                      {addedGarments.map((g) => (
                        <motion.div
                          key={g.id}
                          className="onboard-tray-item"
                          initial={{ opacity: 0, scale: 0.78 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                        >
                          <img src={g.cutoutUrl} alt={g.title} />
                          <span>{g.category}</span>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingTop: 4 }}>
                  <button
                    id="btn-onboard-finish"
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onComplete({ model: modelDraft, addedGarments })}
                    disabled={pressing}
                  >
                    Enter Fitting Room <ArrowRight size={14} />
                  </button>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setStep(2)}>
                    Back
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
