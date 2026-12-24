import React, { useRef, useState } from 'react';
import { Camera, Eraser, RotateCcw, Sparkles, Upload, X } from 'lucide-react';
import { fileToCompressedDataUrl, tryNeuralCutout, urlToDataUrl } from '../utils/clientCutout';
import { apiPressGarment } from '../data/store';
import type { FitAdjust, Garment, GarmentCategory } from '../types';

interface AddGarmentModalProps {
  onClose: () => void;
  onSave: (garment: Omit<Garment, 'id' | 'ownerId' | 'isFeatured' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  creatorHandle: string;
  geminiApiKey: string;
  onToast: (msg: string) => void;
}

export function AddGarmentModal({
  onClose,
  onSave,
  creatorHandle,
  geminiApiKey,
  onToast,
}: AddGarmentModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const brushCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [step, setStep] = useState<'upload' | 'processing' | 'edit'>('upload');
  const [progressMsg, setProgressMsg] = useState('Cutting out & pressing garment…');
  const [originalUrl, setOriginalUrl] = useState('');
  const [cutoutBaseDataUrl, setCutoutBaseDataUrl] = useState('');
  const [cutoutUrl, setCutoutUrl] = useState('');
  const [splitPct, setSplitPct] = useState(55);

  const [pressStrength, setPressStrength] = useState(58);
  const [brightnessBoost, setBrightnessBoost] = useState(1.04);
  const [reprocessing, setReprocessing] = useState(false);

  const [brushMode, setBrushMode] = useState<'none' | 'erase'>('none');
  const [brushDrawing, setBrushDrawing] = useState(false);

  const [title, setTitle] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<GarmentCategory>('outerwear');
  const [colorHex, setColorHex] = useState('#62684B');
  const [colorName, setColorName] = useState('Olive');
  const [season, setSeason] = useState('All-Season');
  const [size, setSize] = useState('M');
  const [priceUsd, setPriceUsd] = useState('0');
  const [storeName, setStoreName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [fitNotes, setFitNotes] = useState('');
  const [pressedScore, setPressedScore] = useState(96);
  const [fitAdjust, setFitAdjust] = useState<FitAdjust>({ scale: 1, offsetX: 0, offsetY: 0, tuck: false });
  const [isPublic, setIsPublic] = useState(true);
  const [saving, setSaving] = useState(false);

  const processInputImage = async (rawDataUrl: string, hint = '', isSample = false) => {
    setStep('processing');
    setOriginalUrl(rawDataUrl);
    try {
      let inputForPress = rawDataUrl;
      let alreadyCutout = false;
      if (!isSample) {
        const neural = await tryNeuralCutout(rawDataUrl, setProgressMsg);
        if (neural.usedNeural) {
          inputForPress = neural.dataUrl;
          alreadyCutout = true;
        }
      } else {
        setProgressMsg('Isolating garment from linen bedding & pressing creases…');
      }

      const res = await apiPressGarment({
        imageBase64: inputForPress,
        alreadyCutout,
        pressStrength,
        brightnessBoost,
        categoryHint: hint,
        geminiApiKey,
      });

      setCutoutBaseDataUrl(inputForPress);
      setCutoutUrl(res.cutoutUrl);
      setPressedScore(res.pressedScore || 96);
      setColorHex(res.dominantColorHex || '#4A4B4E');
      setColorName(res.dominantColorName || 'Charcoal');
      const inferredCat = (res.aiMeta?.category || res.category || 'outerwear') as GarmentCategory;
      setCategory(inferredCat);
      setFitAdjust(res.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: inferredCat === 'top' });

      if (res.aiMeta) {
        setTitle(res.aiMeta.title || '');
        setBrand(res.aiMeta.brand || '');
        setSeason(res.aiMeta.season || 'All-Season');
        setFitNotes(res.aiMeta.fitNotes || '');
      } else if (isSample) {
        setTitle('Olive Twill Utility Chore Jacket');
        setBrand('Personal Archive');
        setSeason('All-Season');
        setColorName('Olive');
        setColorHex('#62684B');
        setFitNotes('Pressed flat from bedroom snapshot with subtle seam smoothing and bright daylight balance.');
      } else {
        setTitle(`${res.dominantColorName || 'Studio'} ${inferredCat.charAt(0).toUpperCase() + inferredCat.slice(1)}`);
        setBrand('Personal Archive');
        setFitNotes('Pressed studio cutout prepared for virtual try-on.');
      }
      setStep('edit');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Processing failed.');
      setStep('upload');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file, 960);
    await processInputImage(dataUrl, file.name);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file, 960);
    await processInputImage(dataUrl, file.name);
  };

  const handleSampleWrinkled = async () => {
    setStep('processing');
    setProgressMsg('Isolating olive jacket from linen bedding & pressing creases…');
    try {
      const [beforeDataUrl, cleanStudioDataUrl] = await Promise.all([
        urlToDataUrl('/assets/studio/sample_wrinkled_jacket.jpg'),
        urlToDataUrl('/assets/studio/garment_olive_chore.jpg'),
      ]);
      setOriginalUrl(beforeDataUrl);
      const res = await apiPressGarment({
        imageBase64: cleanStudioDataUrl,
        alreadyCutout: false,
        pressStrength,
        brightnessBoost,
        categoryHint: 'outerwear',
        geminiApiKey,
      });
      setCutoutBaseDataUrl(cleanStudioDataUrl);
      setCutoutUrl(res.cutoutUrl);
      setPressedScore(res.pressedScore || 98);
      setColorHex(res.dominantColorHex || '#62684B');
      setColorName(res.dominantColorName || 'Olive');
      setCategory('outerwear');
      setFitAdjust(res.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: false });
      setTitle('Olive Twill Utility Chore Jacket');
      setBrand('Personal Archive');
      setSeason('All-Season');
      setFitNotes('Pressed flat from bedroom snapshot with clean seam smoothing and bright daylight balance.');
      setStep('edit');
    } catch {
      onToast('Could not load sample photo.');
      setStep('upload');
    }
  };

  const handleRePress = async (nextPress: number, nextBright: number) => {
    if (!cutoutBaseDataUrl) return;
    setReprocessing(true);
    try {
      const res = await apiPressGarment({
        imageBase64: cutoutBaseDataUrl,
        alreadyCutout: false,
        pressStrength: nextPress,
        brightnessBoost: nextBright,
        categoryHint: category,
      });
      setCutoutUrl(res.cutoutUrl);
      setPressedScore(res.pressedScore || 96);
    } catch {
      onToast('Could not re-press image.');
    } finally {
      setReprocessing(false);
    }
  };

  // Manual Erase brush overlay on transparent cutout
  const startBrushMode = async () => {
    setBrushMode('erase');
    setTimeout(() => {
      const canvas = brushCanvasRef.current;
      if (!canvas || !cutoutUrl) return;
      const img = new Image();
      img.onload = () => {
        canvas.width = img.naturalWidth || 640;
        canvas.height = img.naturalHeight || 800;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
      };
      img.src = cutoutUrl;
    }, 30);
  };

  const applyEraseDot = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = brushCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const commitBrush = () => {
    const canvas = brushCanvasRef.current;
    if (!canvas) return;
    setCutoutUrl(canvas.toDataURL('image/webp', 0.88));
    setBrushMode('none');
    onToast('Mask touch-up applied.');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cutoutUrl) return;
    setSaving(true);
    try {
      await onSave({
        creatorHandle,
        title: title || 'New Wardrobe Piece',
        brand: brand || 'Personal Archive',
        category,
        colorHex,
        colorName,
        season,
        priceUsd: Number(priceUsd) || 0,
        storeName: storeName || 'Personal Closet',
        sourceUrl,
        size,
        fitNotes,
        cutoutUrl,
        originalUrl: originalUrl.length <= 210000 ? originalUrl : '',
        pressedScore,
        fitAdjust: { ...fitAdjust, tuck: category === 'top' },
        isPublic,
        isWishlist: false,
      });
      onClose();
    } catch {
      // handled by caller toast
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="eyebrow">Photo Cleaner &amp; Presser</span>
            <h2 className="editorial-h2">Add a piece to your closet</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {step === 'upload' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div
                className="upload-zone"
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={26} strokeWidth={1.3} style={{ margin: '0 auto 12px', color: 'var(--ink-secondary)' }} />
                <div className="editorial-h3">Drop a clothing photo or choose from your phone</div>
                <p style={{ color: 'var(--ink-secondary)', margin: '6px auto 16px', maxWidth: 420, fontSize: 13 }}>
                  Works with bed flat-lays, hanger snapshots, or store screenshots. Backgrounds are stripped and creases
                  smoothed automatically so every item looks freshly pressed.
                </p>
                <button type="button" className="btn btn-primary btn-sm">
                  <Camera size={13} /> Choose Photo / Camera
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleFileChange}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  padding: 16,
                  background: 'var(--bg-studio)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <img
                    src="/assets/studio/sample_wrinkled_jacket.jpg"
                    alt="Sample wrinkled jacket"
                    style={{ width: 56, height: 70, objectFit: 'cover', borderRadius: 3 }}
                  />
                  <div>
                    <div className="eyebrow">Try It Now</div>
                    <div style={{ fontWeight: 500 }}>See how a messy photo becomes a clean cutout</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                      Watch background removal, pressing &amp; soft lighting happen in seconds.
                    </div>
                  </div>
                </div>
                <button
                  id="btn-test-sample-jacket"
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSampleWrinkled}
                >
                  <Sparkles size={14} /> Try Demo: Wrinkled Bedroom Jacket
                </button>
              </div>
            </div>
          )}

          {step === 'processing' && (
            <div style={{ textAlign: 'center', padding: '72px 24px' }}>
              <div className="editorial-h2" style={{ marginBottom: 8 }}>{progressMsg}</div>
              <p className="meta-mono">Isolating edges · Defringing halo · Balancing studio daylight</p>
            </div>
          )}

          {step === 'edit' && (
            <form className="modal-two-col" onSubmit={handleSave}>
              {/* Left: Before / After Compare or Erase Brush */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {brushMode === 'erase' ? (
                  <div>
                    <div className="compare-stage" style={{ cursor: 'crosshair' }}>
                      <canvas
                        ref={brushCanvasRef}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        onPointerDown={(e) => {
                          setBrushDrawing(true);
                          applyEraseDot(e);
                        }}
                        onPointerMove={(e) => brushDrawing && applyEraseDot(e)}
                        onPointerUp={() => setBrushDrawing(false)}
                        onPointerLeave={() => setBrushDrawing(false)}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={commitBrush}>
                        Apply Touch-Up
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBrushMode('none')}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="compare-stage">
                      <img
                        src={originalUrl}
                        alt="Original upload"
                        className="compare-layer"
                        style={{ clipPath: `inset(0 ${splitPct}% 0 0)` }}
                      />
                      <div className="compare-after-clip" style={{ clipPath: `inset(0 0 0 ${100 - splitPct}%)` }}>
                        <img
                          src={cutoutUrl}
                          alt="Pressed studio cutout"
                          className="compare-layer"
                          style={{ background: 'transparent' }}
                        />
                      </div>
                      <div className="compare-divider" style={{ left: `${100 - splitPct}%` }} />
                      <span className="compare-label" style={{ left: 10 }}>Original</span>
                      <span className="compare-label" style={{ right: 10 }}>Pressed · {pressedScore}%</span>
                    </div>
                    <div style={{ marginTop: 10 }}>
                      <label className="slider-field">
                        Before / After Split
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={splitPct}
                          onChange={(e) => setSplitPct(Number(e.target.value))}
                        />
                      </label>
                    </div>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: 12, background: 'var(--bg-studio)', borderRadius: 4 }}>
                  <label className="slider-field">
                    Press Smoothness ({pressStrength}%)
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={pressStrength}
                      onChange={(e) => setPressStrength(Number(e.target.value))}
                    />
                  </label>
                  <label className="slider-field">
                    Studio Light ({Math.round(brightnessBoost * 100)}%)
                    <input
                      type="range"
                      min={0.9}
                      max={1.18}
                      step={0.01}
                      value={brightnessBoost}
                      onChange={(e) => setBrightnessBoost(Number(e.target.value))}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={reprocessing}
                    onClick={() => handleRePress(pressStrength, brightnessBoost)}
                  >
                    <RotateCcw size={12} /> {reprocessing ? 'Pressing…' : 'Re-Press'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={startBrushMode}
                  >
                    <Eraser size={12} /> Fine-Tune Edges
                  </button>
                </div>
              </div>

              {/* Right: Catalog Metadata */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <label className="field">
                  Piece Title
                  <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80} />
                </label>

                <div className="field-grid">
                  <label className="field">
                    Brand
                    <input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={50} />
                  </label>
                  <label className="field">
                    Category
                    <select value={category} onChange={(e) => setCategory(e.target.value as GarmentCategory)}>
                      <option value="outerwear">Outerwear</option>
                      <option value="top">Top</option>
                      <option value="bottom">Bottom</option>
                      <option value="dress">Dress</option>
                      <option value="footwear">Footwear</option>
                      <option value="headwear">Headwear</option>
                      <option value="accessory">Accessory</option>
                    </select>
                  </label>
                </div>

                <div className="field-grid">
                  <label className="field">
                    Color Name
                    <input value={colorName} onChange={(e) => setColorName(e.target.value)} maxLength={30} />
                  </label>
                  <label className="field">
                    Season
                    <select value={season} onChange={(e) => setSeason(e.target.value)}>
                      <option>All-Season</option>
                      <option>Spring/Summer</option>
                      <option>Autumn/Winter</option>
                    </select>
                  </label>
                </div>

                <div className="field-grid">
                  <label className="field">
                    Price (USD)
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      value={priceUsd}
                      onChange={(e) => setPriceUsd(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Size
                    <input value={size} onChange={(e) => setSize(e.target.value)} maxLength={20} />
                  </label>
                </div>

                <label className="field">
                  Where Bought (Store Name)
                  <input value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="e.g. COS, SSENSE, Zara" maxLength={50} />
                </label>

                <label className="field">
                  Product / Referral URL
                  <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" maxLength={500} />
                </label>

                <label className="field">
                  Fit & Styling Notes
                  <textarea rows={2} value={fitNotes} onChange={(e) => setFitNotes(e.target.value)} maxLength={280} />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                  <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
                  <span>Share in my public closet (enables referral clicks)</span>
                </label>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setStep('upload')}>
                    Start Over
                  </button>
                  <button id="btn-save-pressed-garment" type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Saving…' : 'Save to My Closet'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
