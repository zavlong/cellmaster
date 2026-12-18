import React, { useEffect, useRef, useState } from 'react';
import { Pipette } from 'lucide-react';

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

export function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { h: 0, s: 0, v: 0.7 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

interface HsvColorPickerProps {
  color: string;
  onChange: (hex: string) => void;
  eyedropperActive: boolean;
  onToggleEyedropper: () => void;
  onClose: () => void;
}

export const HsvColorPicker: React.FC<HsvColorPickerProps> = ({
  color,
  onChange,
  eyedropperActive,
  onToggleEyedropper,
  onClose,
}) => {
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  const [hexInput, setHexInput] = useState(color);
  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<'sv' | 'hue' | null>(null);

  useEffect(() => {
    setHsv(hexToHsv(color));
    setHexInput(color);
  }, [color]);

  useEffect(() => {
    const updateSV = (clientX: number, clientY: number) => {
      const el = svRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const s = clamp((clientX - rect.left) / rect.width, 0, 1);
      const v = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
      setHsv((prev) => {
        const next = { ...prev, s, v };
        onChange(hsvToHex(next.h, next.s, next.v));
        return next;
      });
    };

    const updateHue = (clientX: number) => {
      const el = hueRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const h = clamp((clientX - rect.left) / rect.width, 0, 1) * 360;
      setHsv((prev) => {
        const next = { ...prev, h };
        onChange(hsvToHex(next.h, next.s, next.v));
        return next;
      });
    };

    const onMove = (e: PointerEvent) => {
      if (draggingRef.current === 'sv') updateSV(e.clientX, e.clientY);
      else if (draggingRef.current === 'hue') updateHue(e.clientX);
    };
    const onUp = () => {
      draggingRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [onChange]);

  const pureHueHex = hsvToHex(hsv.h, 1, 1);

  return (
    <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 shadow-2xl w-56 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-bold text-slate-200 text-[11px] uppercase tracking-wider">
          HSV Color Picker
        </span>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-white text-[11px] px-1.5 py-0.5 rounded bg-slate-800"
        >
          Done
        </button>
      </div>

      {/* 2D Saturation / Value Square */}
      <div
        ref={svRef}
        onPointerDown={(e) => {
          draggingRef.current = 'sv';
          const rect = e.currentTarget.getBoundingClientRect();
          const s = clamp((e.clientX - rect.left) / rect.width, 0, 1);
          const v = clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1);
          const next = { ...hsv, s, v };
          setHsv(next);
          onChange(hsvToHex(next.h, next.s, next.v));
        }}
        className="relative w-full h-32 rounded-lg cursor-crosshair overflow-hidden border border-slate-700"
        style={{ backgroundColor: pureHueHex }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
        <div
          className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_4px_rgba(0,0,0,0.8)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            left: `${hsv.s * 100}%`,
            top: `${(1 - hsv.v) * 100}%`,
            backgroundColor: color,
          }}
        />
      </div>

      {/* Hue Slider */}
      <div
        ref={hueRef}
        onPointerDown={(e) => {
          draggingRef.current = 'hue';
          const rect = e.currentTarget.getBoundingClientRect();
          const h = clamp((e.clientX - rect.left) / rect.width, 0, 1) * 360;
          const next = { ...hsv, h };
          setHsv(next);
          onChange(hsvToHex(next.h, next.s, next.v));
        }}
        className="relative w-full h-3.5 rounded-full cursor-pointer border border-slate-700"
        style={{
          background:
            'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)',
        }}
      >
        <div
          className="absolute top-1/2 w-3.5 h-3.5 rounded-full border-2 border-white bg-slate-900 shadow -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ left: `${(hsv.h / 360) * 100}%` }}
        />
      </div>

      {/* Hex Input + Swatch + Eyedropper */}
      <div className="flex items-center gap-1.5">
        <div
          className="w-6 h-6 rounded border border-slate-600 shrink-0"
          style={{ backgroundColor: color }}
        />
        <input
          type="text"
          value={hexInput}
          onChange={(e) => {
            const val = e.target.value;
            setHexInput(val);
            if (/^#[0-9a-fA-F]{6}$/.test(val)) {
              onChange(val.toLowerCase());
            }
          }}
          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 font-mono text-[11px] text-slate-100 focus:outline-none focus:border-sky-400"
        />
        <button
          onClick={onToggleEyedropper}
          title="Eyedropper: Click any element in 3D to copy its color"
          className={`p-1.5 rounded border transition ${
            eyedropperActive
              ? 'bg-sky-500 border-sky-300 text-slate-950'
              : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Pipette className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
