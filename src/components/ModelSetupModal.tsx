import React, { useRef, useState } from 'react';
import { Camera, Check, X } from 'lucide-react';
import { apiProcessModel, DEFAULT_STUDIO_MODELS } from '../data/store';
import { fileToCompressedDataUrl } from '../utils/clientCutout';
import type { ModelLandmarks, UserModel } from '../types';

interface ModelSetupModalProps {
  currentModel: UserModel;
  onClose: () => void;
  onSaveModel: (model: Omit<UserModel, 'id' | 'ownerId' | 'updatedAt'>) => Promise<void>;
  onSelectLocalPreview: (model: UserModel) => void;
  onToast: (msg: string) => void;
}

const GUIDE_KEYS: Array<{ key: keyof ModelLandmarks; label: string }> = [
  { key: 'headTopY', label: 'Head' },
  { key: 'shoulderY', label: 'Shoulders' },
  { key: 'waistY', label: 'Waist' },
  { key: 'hipY', label: 'Hips' },
  { key: 'ankleY', label: 'Ankles' },
];

export function ModelSetupModal({
  currentModel,
  onClose,
  onSaveModel,
  onSelectLocalPreview,
  onToast,
}: ModelSetupModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [photoUrl, setPhotoUrl] = useState(currentModel.photoUrl);
  const [label, setLabel] = useState(currentModel.label || 'My Personal Model');
  const [templateId, setTemplateId] = useState(currentModel.templateId || currentModel.id);
  const [heightCm, setHeightCm] = useState(currentModel.heightCm || 174);
  const [bodyFit, setBodyFit] = useState<'Tailored' | 'Relaxed' | 'Oversized'>(currentModel.bodyFit || 'Tailored');
  const [landmarks, setLandmarks] = useState<ModelLandmarks>(currentModel.landmarks);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await fileToCompressedDataUrl(file, 960);
      const res = await apiProcessModel(dataUrl);
      setPhotoUrl(res.photoUrl);
      setLabel('My Full-Body Model');
      setTemplateId('custom');
      setLandmarks(res.landmarks);
      onToast('Photo optimized. Drag the horizontal guides to align shoulders & waist.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to optimize model photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleDragGuide = (key: keyof ModelLandmarks, e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    e.preventDefault();
    const rect = stageRef.current.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const y = Math.max(0.02, Math.min(0.96, (ev.clientY - rect.top) / rect.height));
      setLandmarks((prev) => ({ ...prev, [key]: Number(y.toFixed(3)) }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const chooseTemplate = (tpl: UserModel) => {
    setPhotoUrl(tpl.photoUrl);
    setLabel(tpl.label || 'Studio Model');
    setTemplateId(tpl.id);
    setHeightCm(tpl.heightCm);
    setBodyFit(tpl.bodyFit);
    setLandmarks(tpl.landmarks);
    onSelectLocalPreview(tpl);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveModel({
        label,
        photoUrl,
        heightCm,
        bodyFit,
        landmarks,
        templateId,
      });
      onClose();
    } catch {
      // handled upstream
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="eyebrow">My Personal Photo</span>
            <h2 className="editorial-h2">Save one full-body photo for try-on</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body modal-two-col">
          {/* Interactive Calibration Stage */}
          <div>
            <div
              ref={stageRef}
              className="stage-canvas-box alabaster"
              style={{ border: '1px solid var(--border-hairline)', borderRadius: 4, maxHeight: 540 }}
            >
              <img
                src={photoUrl}
                alt={label}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
              <div className="calibration-overlay">
                {GUIDE_KEYS.map((g) => (
                  <div
                    key={g.key}
                    className="calib-line"
                    style={{ top: `${landmarks[g.key] * 100}%` }}
                    onPointerDown={(e) => handleDragGuide(g.key, e)}
                  >
                    <span>{g.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <p style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 8 }}>
              Drag the dashed lines to match your head, shoulders, waist, hips, and ankles so clothes line up naturally.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <span className="eyebrow">Upload Your Full-Body Photo</span>
              <p style={{ fontSize: 12, color: 'var(--ink-secondary)', margin: '4px 0 10px' }}>
                Stand straight facing good natural light against a plain wall. Your personal photo stays strictly
                private to your account.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <Camera size={14} /> {uploading ? 'Optimizing…' : 'Upload My Full-Body Photo'}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleUpload} />
            </div>

            <div>
              <span className="eyebrow">Or Try With a Studio Lookbook Model</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
                {DEFAULT_STUDIO_MODELS.map((tpl) => {
                  const active = templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      id={`btn-select-model-${tpl.id}`}
                      type="button"
                      onClick={() => chooseTemplate(tpl)}
                      style={{
                        border: active ? '1.5px solid var(--ink-primary)' : '1px solid var(--border-hairline)',
                        background: active ? '#fff' : 'var(--bg-studio)',
                        borderRadius: 4,
                        padding: 8,
                        textAlign: 'left',
                      }}
                    >
                      <img
                        src={tpl.photoUrl}
                        alt={tpl.label}
                        style={{ width: '100%', height: 140, objectFit: 'contain', marginBottom: 6 }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 500 }}>
                        <span>{tpl.label}</span>
                        {active && <Check size={13} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-grid">
              <label className="field">
                Model Name
                <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} />
              </label>
              <label className="field">
                Height (cm)
                <input
                  type="number"
                  min={120}
                  max={230}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                />
              </label>
            </div>

            <label className="field">
              Preferred Drape Fit
              <select value={bodyFit} onChange={(e) => setBodyFit(e.target.value as 'Tailored' | 'Relaxed' | 'Oversized')}>
                <option>Tailored</option>
                <option>Relaxed</option>
                <option>Oversized</option>
              </select>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button id="btn-save-user-model" type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save My Photo'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
