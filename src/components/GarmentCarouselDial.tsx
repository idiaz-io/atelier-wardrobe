import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { Garment } from '../types';

export interface DialRowConfig {
  id: string;
  label: string;
  items: Garment[];
  activeId: string | null;
  compact?: boolean;
  onSelect: (g: Garment | null) => void;
}

interface GarmentCarouselDialProps {
  rows: DialRowConfig[];
  extraRows?: DialRowConfig[];
}

function DialRow({ row }: { row: DialRowConfig }) {
  const step = row.compact ? 64 : 74;
  const slots: Array<Garment | null> = [null, ...row.items];
  const activeIdx = row.activeId
    ? Math.max(0, slots.findIndex((s) => s?.id === row.activeId))
    : 0;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStartX = useRef<number | null>(null);
  const dragStartIdx = useRef<number>(activeIdx);
  const dragDeltaRef = useRef<number>(0);
  const [dragDelta, setDragDelta] = useState(0);
  const movedRef = useRef(false);
  const activeIdxRef = useRef(activeIdx);
  const onSelectRef = useRef(row.onSelect);
  const slotsRef = useRef(slots);

  activeIdxRef.current = activeIdx;
  onSelectRef.current = row.onSelect;
  slotsRef.current = slots;

  // Non-passive wheel listener so horizontal scroll navigates cleanly without console warnings
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onWheelNative = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 12) {
        e.preventDefault();
        const dir = e.deltaX > 0 ? 1 : -1;
        const cur = activeIdxRef.current;
        const nextIdx = Math.max(0, Math.min(slotsRef.current.length - 1, cur + dir));
        if (nextIdx !== cur) onSelectRef.current(slotsRef.current[nextIdx]);
      }
    };
    el.addEventListener('wheel', onWheelNative, { passive: false });
    return () => el.removeEventListener('wheel', onWheelNative);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragStartX.current = e.clientX;
    dragStartIdx.current = activeIdx;
    dragDeltaRef.current = 0;
    movedRef.current = false;

    const onMove = (ev: PointerEvent) => {
      if (dragStartX.current === null) return;
      const dx = ev.clientX - dragStartX.current;
      if (Math.abs(dx) > 6) movedRef.current = true;
      dragDeltaRef.current = dx;
      setDragDelta(dx);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (dragStartX.current === null) return;
      const dx = dragDeltaRef.current;
      dragStartX.current = null;
      dragDeltaRef.current = 0;
      setDragDelta(0);
      if (movedRef.current) {
        const shifted = Math.round(-dx / step);
        const nextIdx = Math.max(
          0,
          Math.min(slotsRef.current.length - 1, dragStartIdx.current + shifted)
        );
        if (nextIdx !== activeIdxRef.current) {
          onSelectRef.current(slotsRef.current[nextIdx]);
        }
        // Reset moved flag after click event tick
        setTimeout(() => {
          movedRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = Math.min(slots.length - 1, activeIdx + 1);
      if (nextIdx !== activeIdx) row.onSelect(slots[nextIdx]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIdx = Math.max(0, activeIdx - 1);
      if (nextIdx !== activeIdx) row.onSelect(slots[nextIdx]);
    }
  };

  const targetOffset = -activeIdx * step + dragDelta;

  return (
    <div
      ref={trackRef}
      tabIndex={0}
      className={`parc-dial-track${row.compact ? ' shoes' : ''}`}
      role="listbox"
      aria-label={row.label}
      data-row-id={row.id}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
    >
      <motion.div
        className="parc-dial-strip"
        animate={{ x: targetOffset }}
        transition={
          dragDelta !== 0
            ? { duration: 0 }
            : { type: 'spring', stiffness: 320, damping: 32, mass: 0.78 }
        }
      >
        {slots.map((item, idx) => {
          const dist = Math.abs(idx - activeIdx - -dragDelta / step);
          const isActive = idx === activeIdx && dragDelta === 0;
          const opacity =
            dist < 0.45 ? 1 : dist < 1.45 ? 0.44 : dist < 2.45 ? 0.25 : dist < 3.45 ? 0.14 : 0.08;
          const scale =
            dist < 0.45 ? 1.12 : dist < 1.45 ? 0.9 : dist < 2.45 ? 0.82 : 0.76;

          return (
            <button
              key={item ? item.id : `none-${row.id}`}
              type="button"
              role="option"
              aria-selected={isActive}
              aria-label={item ? item.title : `Remove ${row.label}`}
              title={item ? item.title : `None (${row.label})`}
              className={`parc-dial-item${isActive ? ' is-active' : ''}`}
              style={{
                width: step,
                left: idx * step - step / 2,
                opacity,
                transform: `scale(${scale})`,
                transition:
                  dragDelta !== 0
                    ? 'none'
                    : 'opacity 0.28s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              onClick={() => {
                if (!movedRef.current) {
                  row.onSelect(item);
                }
              }}
            >
              {item ? (
                <img src={item.cutoutUrl} alt={item.title} draggable={false} />
              ) : (
                <span className="parc-dial-none" aria-hidden="true">
                  ∅
                </span>
              )}
            </button>
          );
        })}
      </motion.div>
    </div>
  );
}

export function GarmentCarouselDial({ rows, extraRows = [] }: GarmentCarouselDialProps) {
  const [showExtra, setShowExtra] = useState(false);

  return (
    <div className="parc-dial-shell" aria-label="Outfit garment carousel">
      <div className="parc-axis-marker" aria-hidden="true" />
      {rows.map((row) => (
        <DialRow key={row.id} row={row} />
      ))}
      {showExtra && extraRows.map((row) => <DialRow key={row.id} row={row} />)}
      {extraRows.length > 0 && (
        <button
          id="btn-toggle-extra-dial"
          type="button"
          className="btn-ghost"
          style={{
            fontSize: 9.5,
            fontWeight: 600,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'var(--ink-muted)',
            padding: '2px 10px',
            borderRadius: 999,
            marginTop: 2,
          }}
          onClick={() => setShowExtra((v) => !v)}
        >
          {showExtra ? 'Hide Hats & Bags' : '+ Hats & Bags'}
        </button>
      )}
    </div>
  );
}
