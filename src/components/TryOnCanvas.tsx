import React, { useEffect, useRef } from 'react';
import { renderTryOnScene } from '../utils/tryOnRenderer';
import type { BackdropMode, FitAdjust, Garment, GarmentCategory, ModelLandmarks, UserModel } from '../types';

interface TryOnCanvasProps {
  model: UserModel;
  equipped: Partial<Record<GarmentCategory, Garment>>;
  fitOverrides: Record<string, FitAdjust>;
  backdrop: BackdropMode;
  calibrating?: boolean;
  onLandmarksChange?: (next: ModelLandmarks) => void;
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
  aiRenderUrl?: string | null;
  showAiRender?: boolean;
}

const GUIDE_LINES: Array<{ key: keyof ModelLandmarks; label: string }> = [
  { key: 'headTopY', label: 'Head' },
  { key: 'shoulderY', label: 'Shoulders' },
  { key: 'waistY', label: 'Waist' },
  { key: 'hipY', label: 'Hips' },
  { key: 'ankleY', label: 'Ankles' },
];

export function TryOnCanvas({
  model,
  equipped,
  fitOverrides,
  backdrop,
  calibrating = false,
  onLandmarksChange,
  canvasRef,
  aiRenderUrl,
  showAiRender = false,
}: TryOnCanvasProps) {
  const internalRef = useRef<HTMLCanvasElement | null>(null);
  const activeRef = canvasRef || internalRef;
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = activeRef.current;
    if (!canvas) return;
    let cancelled = false;
    (async () => {
      if (!cancelled) {
        await renderTryOnScene(canvas, model, equipped, fitOverrides, backdrop);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [model, equipped, fitOverrides, backdrop, activeRef]);

  const startDrag = (key: keyof ModelLandmarks, e: React.PointerEvent<HTMLDivElement>) => {
    if (!onLandmarksChange || !wrapRef.current) return;
    e.preventDefault();
    const rect = wrapRef.current.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      const y = Math.max(0.02, Math.min(0.96, (ev.clientY - rect.top) / rect.height));
      onLandmarksChange({
        ...model.landmarks,
        [key]: Number(y.toFixed(3)),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      ref={wrapRef}
      className={`stage-canvas-box${backdrop === 'alabaster' ? ' alabaster' : ''}`}
    >
      <canvas ref={activeRef} aria-label="Virtual fitting preview" />
      {showAiRender && aiRenderUrl && (
        <img
          src={aiRenderUrl}
          alt="Editorial photorealistic render"
          className="stage-render-overlay"
        />
      )}
      {calibrating && (
        <div className="calibration-overlay">
          {GUIDE_LINES.map((g) => (
            <div
              key={g.key}
              className="calib-line"
              style={{ top: `${model.landmarks[g.key] * 100}%` }}
              onPointerDown={(e) => startDrag(g.key, e)}
            >
              <span>{g.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
