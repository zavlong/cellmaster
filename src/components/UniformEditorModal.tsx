import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { X, Shuffle } from 'lucide-react';
import {
  FootwearType,
  SecurityLevel,
  UniformConfig,
  UniformFontFamily,
  UniformFontStyle,
  UniformStyle,
  UniformTextPlacement,
} from '../types/prison';
import { buildUniformRig, UniformPreviewBody } from '../renderer/uniformBuilder';
import { HsvColorPicker } from './HsvColorPicker';

interface UniformEditorModalProps {
  open: boolean;
  securityLevel: SecurityLevel;
  uniform: UniformConfig;
  maxHairLength: number;
  onChangeMaxHairLength: (len: number) => void;
  onChange: (next: UniformConfig) => void;
  onClose: () => void;
}

const SWATCHES = ['#f59e0b', '#ea580c', '#dc2626', '#2563eb', '#16a34a', '#7c3aed', '#1e293b', '#f8fafc'];
const SKIN_POOL = ['#f1c9b8', '#d9a077', '#b87a52', '#8d5524', '#ecc5a8'];
const HAIR_POOL = ['#111827', '#4b5563', '#78350f', '#b45309', '#9ca3af'];

export const UniformEditorModal: React.FC<UniformEditorModalProps> = ({
  open,
  securityLevel,
  uniform,
  maxHairLength,
  onChangeMaxHairLength,
  onChange,
  onClose,
}) => {
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [bodyMode, setBodyMode] = useState<UniformPreviewBody>('mannequin');
  const [inmateGender, setInmateGender] = useState<'male' | 'female'>('male');
  const [randSeed, setRandSeed] = useState(0);
  const [activePicker, setActivePicker] = useState<
    'top' | 'bottom' | 'stripe' | 'foot' | 'text' | 'undershirt' | 'leggings' | 'wristband' | 'hat' | null
  >(null);

  const yawRef = useRef(0.45);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const rigHolderRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    if (!open || !previewRef.current) return;
    const container = previewRef.current;
    const w = container.clientWidth || 280;
    const h = container.clientHeight || 360;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 50);
    camera.position.set(0, 1.05, 3.2);
    camera.lookAt(0, 0.85, 0);

    const renderer = new WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xf0f6ff, 0x475569, 1.15));
    const dir = new THREE.DirectionalLight(0xffffff, 1.1);
    dir.position.set(2.4, 3.8, 3.2);
    scene.add(dir);
    const fill = new THREE.DirectionalLight(0xfff5eb, 0.55);
    fill.position.set(-2.2, 1.6, 3.0);
    scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 0.06, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    floor.position.y = -0.03;
    scene.add(floor);

    const holder = new THREE.Group();
    scene.add(holder);
    rigHolderRef.current = holder;

    let raf = 0;
    let cancelled = false;
    let ready = false;
    const animate = () => {
      if (cancelled || !ready) return;
      raf = requestAnimationFrame(animate);
      holder.rotation.y = yawRef.current;
      renderer.render(scene, camera);
    };

    renderer
      .init()
      .then(() => {
        if (cancelled) {
          void renderer.dispose();
          return;
        }
        ready = true;
        animate();
      })
      .catch((err) => {
        console.error('UniformEditorModal WebGPURenderer init failed:', err);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      rigHolderRef.current = null;
      if (ready) {
        void renderer.dispose();
      }
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, [open]);

  useEffect(() => {
    const holder = rigHolderRef.current;
    if (!open || !holder) return;
    while (holder.children.length > 0) {
      holder.remove(holder.children[0]);
    }
    const skin = SKIN_POOL[randSeed % SKIN_POOL.length];
    const hair = HAIR_POOL[(randSeed * 3) % HAIR_POOL.length];
    const built = buildUniformRig(
      uniform,
      bodyMode,
      skin,
      hair,
      maxHairLength,
      inmateGender
    );
    holder.add(built.group);
  }, [open, uniform, bodyMode, randSeed, maxHairLength, inmateGender]);

  if (!open) return null;

  const isTwoPiece = uniform.style === 'shirt_pants' || uniform.style === 'shirt_skirt';

  const renderColorRow = (
    label: string,
    key: 'top' | 'bottom' | 'stripe' | 'foot' | 'text' | 'undershirt' | 'leggings' | 'wristband' | 'hat',
    value: string,
    onSet: (hex: string) => void
  ) => (
    <div className="relative flex items-center justify-between gap-2">
      <span className="text-slate-300 font-medium">{label}</span>
      <div className="flex items-center gap-1">
        {SWATCHES.map((c) => (
          <button
            key={c}
            onClick={() => onSet(c)}
            className={`w-4 h-4 rounded-sm border ${
              value.toLowerCase() === c ? 'border-white scale-110' : 'border-slate-600'
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
        <button
          onClick={() => setActivePicker((p) => (p === key ? null : key))}
          className="w-5 h-4 rounded-sm bg-black text-white font-bold flex items-center justify-center border border-slate-500 hover:border-white"
          title="Custom HSV Color"
        >
          *
        </button>
      </div>
      {activePicker === key && (
        <div className="absolute right-0 top-6 z-50">
          <HsvColorPicker
            color={value}
            onChange={onSet}
            eyedropperActive={false}
            onToggleEyedropper={() => {}}
            onClose={() => setActivePicker(null)}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#14110d]/75 backdrop-blur-xs p-4">
      <div className="w-full max-w-4xl prison-panel rounded-none shadow-2xl overflow-hidden text-xs">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#ebe2ce] paper-rule-header">
          <div>
            <div className="prison-mono text-[9px] font-bold text-[#4c4335] uppercase tracking-widest">
              FORM DOC-Q3 · QUARTERMASTER UNIFORM SPECIFICATION
            </div>
            <h2 className="prison-heading text-xl font-bold text-[#14110d]">
              Inmate Uniform Designer ({securityLevel.toUpperCase()} Security)
            </h2>
            <p className="text-[11px] text-[#4c4335]">
              Drag the 3D preview to rotate. Changes apply live to all {securityLevel.toUpperCase()} inmates.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xs text-[#4c4335] hover:text-[#14110d] hover:bg-[#ddd1b7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left: 3D Preview */}
          <div className="md:col-span-5 bg-slate-950/60 border-r border-slate-800 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                {(
                  [
                    ['blank', 'Blank'],
                    ['mannequin', 'Mannequin'],
                    ['inmate', 'Random Inmate'],
                  ] as [UniformPreviewBody, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    onClick={() => setBodyMode(m)}
                    className={`px-2.5 py-1 rounded-md font-semibold border transition ${
                      bodyMode === m
                        ? 'bg-sky-500 border-sky-300 text-slate-950'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {bodyMode === 'inmate' && (
                <div className="flex items-center gap-1">
                  {(['male', 'female'] as const).map((g) => (
                    <button
                      key={g}
                      onClick={() => setInmateGender(g)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold capitalize border transition ${
                        inmateGender === g
                          ? 'bg-indigo-500 border-indigo-300 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {g === 'male' ? '♂' : '♀'}
                    </button>
                  ))}
                  <button
                    onClick={() => setRandSeed((s) => s + 1)}
                    title="Randomize Inmate"
                    className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div
              ref={previewRef}
              onPointerDown={(e) => {
                draggingRef.current = true;
                lastXRef.current = e.clientX;
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current) return;
                yawRef.current += (e.clientX - lastXRef.current) * 0.012;
                lastXRef.current = e.clientX;
              }}
              onPointerUp={() => {
                draggingRef.current = false;
              }}
              onPointerLeave={() => {
                draggingRef.current = false;
              }}
              className="w-full h-80 rounded-xl overflow-hidden border border-slate-800 cursor-grab active:cursor-grabbing"
            />

            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 space-y-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Max Hair Length</span>
                <span className="font-mono text-sky-400">
                  {maxHairLength <= 0.08
                    ? 'Bald'
                    : maxHairLength <= 0.35
                    ? 'Buzzcut'
                    : maxHairLength <= 0.65
                    ? 'Short'
                    : maxHairLength <= 0.9
                    ? 'Medium'
                    : 'Any / Long'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={maxHairLength}
                onChange={(e) => onChangeMaxHairLength(Number(e.target.value))}
                className="w-full accent-[#2c4360]"
              />
            </div>
          </div>

          {/* Right: Controls */}
          <div className="md:col-span-7 p-5 space-y-4 max-h-[75vh] overflow-y-auto">
            {/* Garment Style */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5">
                Garment Style
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['jumpsuit', 'Jumpsuit'],
                    ['shirt_pants', 'Shirt + Pants'],
                    ['shirt_skirt', 'Shirt + Skirt'],
                    ['dress', 'Dress'],
                  ] as [UniformStyle, string][]
                ).map(([st, label]) => (
                  <button
                    key={st}
                    onClick={() => onChange({ ...uniform, style: st })}
                    className={`py-1.5 rounded-lg font-semibold border transition ${
                      uniform.style === st
                        ? 'bg-amber-500 border-amber-300 text-slate-950'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Colors (matching Stripe Color = Solid Color) */}
            <div className="bg-slate-800/40 border border-slate-800 rounded-xl p-3 space-y-2.5">
              {(() => {
                const isSolid =
                  uniform.pattern === 'solid' ||
                  uniform.stripeColor.toLowerCase() === uniform.topColor.toLowerCase();
                const effectiveStripe = isSolid ? uniform.topColor : uniform.stripeColor;
                return (
                  <>
                    {renderColorRow(
                      isTwoPiece ? 'Shirt / Top Color' : 'Main Color',
                      'top',
                      uniform.topColor,
                      (hex) => {
                        if (isSolid) {
                          onChange({ ...uniform, topColor: hex, stripeColor: hex, pattern: 'solid' });
                        } else {
                          const nextPattern =
                            hex.toLowerCase() === uniform.stripeColor.toLowerCase()
                              ? 'solid'
                              : 'stripes';
                          onChange({ ...uniform, topColor: hex, pattern: nextPattern });
                        }
                      }
                    )}
                    {isTwoPiece &&
                      renderColorRow('Pants / Skirt Color', 'bottom', uniform.bottomColor, (hex) =>
                        onChange({ ...uniform, bottomColor: hex })
                      )}
                    {renderColorRow('Stripe Color', 'stripe', effectiveStripe, (hex) =>
                      onChange({
                        ...uniform,
                        stripeColor: hex,
                        pattern:
                          hex.toLowerCase() === uniform.topColor.toLowerCase()
                            ? 'solid'
                            : 'stripes',
                      })
                    )}
                  </>
                );
              })()}
            </div>

            {/* Lengths */}
            <div className="grid grid-cols-2 gap-3 bg-slate-800/40 border border-slate-800 rounded-xl p-3">
              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Sleeve Length</span>
                  <span className="font-mono text-amber-400">
                    {Math.round(uniform.sleeveLength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={uniform.sleeveLength}
                  onChange={(e) =>
                    onChange({ ...uniform, sleeveLength: Number(e.target.value) })
                  }
                  className="w-full accent-[#2c4360]"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Pants / Skirt Length</span>
                  <span className="font-mono text-amber-400">
                    {Math.round(uniform.bottomLength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={uniform.bottomLength}
                  onChange={(e) =>
                    onChange({ ...uniform, bottomLength: Number(e.target.value) })
                  }
                  className="w-full accent-[#2c4360]"
                />
              </div>
            </div>

            {/* Footwear */}
            <div className="bg-slate-800/40 border border-slate-800 rounded-xl p-3 space-y-2.5">
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    ['shoes', 'Shoes'],
                    ['boots', 'Boots'],
                    ['sandals', 'Sandals'],
                    ['socks', 'Socks'],
                    ['none', 'Nothing'],
                  ] as [FootwearType, string][]
                ).map(([fw, label]) => (
                  <button
                    key={fw}
                    onClick={() => onChange({ ...uniform, footwear: fw })}
                    className={`py-1 rounded font-semibold border transition ${
                      uniform.footwear === fw
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {uniform.footwear !== 'none' &&
                renderColorRow('Footwear Color', 'foot', uniform.footwearColor, (hex) =>
                  onChange({ ...uniform, footwearColor: hex })
                )}
            </div>

            {/* Uniform Text */}
            <div className="bg-slate-800/40 border border-slate-800 rounded-xl p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] uppercase text-slate-400 font-bold mb-1">
                    Uniform Text (Markdown &amp; Multi-line)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={48}
                    placeholder={'e.g. **DOC**\n*#402*'}
                    value={uniform.text}
                    onChange={(e) => onChange({ ...uniform, text: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100 font-mono text-[11px] resize-none leading-tight"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-slate-400 font-bold mb-1">
                    Placement
                  </label>
                  <select
                    value={uniform.textPlacement}
                    onChange={(e) =>
                      onChange({
                        ...uniform,
                        textPlacement: e.target.value as UniformTextPlacement,
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-100"
                  >
                    <option value="back">Back</option>
                    <option value="chest_front">Front Chest</option>
                    <option value="chest_pocket">Chest Pocket</option>
                    <option value="leg">Leg</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 items-end">
                <div>
                  <label className="block text-[10px] uppercase text-slate-400 font-bold mb-1">
                    Font Family
                  </label>
                  <select
                    value={uniform.textFont ?? 'Inter'}
                    onChange={(e) =>
                      onChange({
                        ...uniform,
                        textFont: e.target.value as UniformFontFamily,
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-100"
                  >
                    <option value="Inter">Sans (Inter)</option>
                    <option value="Impact">Condensed (Impact)</option>
                    <option value="Georgia">Serif (Georgia)</option>
                    <option value="Courier New">Mono (Courier)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] uppercase text-slate-400 font-bold mb-1">
                    Font Style
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        ['regular', 'Reg'],
                        ['bold', 'B'],
                        ['italic', 'I'],
                        ['bold_italic', 'BI'],
                      ] as [UniformFontStyle, string][]
                    ).map(([st, lbl]) => (
                      <button
                        key={st}
                        onClick={() => onChange({ ...uniform, textStyle: st })}
                        className={`py-1 rounded border text-[11px] transition ${
                          st.includes('bold') ? 'font-bold' : 'font-normal'
                        } ${st.includes('italic') ? 'italic' : ''} ${
                          (uniform.textStyle ?? 'bold') === st
                            ? 'bg-sky-600 border-sky-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Text Size</span>
                  <span className="font-mono text-amber-400">
                    {uniform.textSize ?? 48}px
                  </span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={72}
                  step={2}
                  value={uniform.textSize ?? 48}
                  onChange={(e) =>
                    onChange({ ...uniform, textSize: Number(e.target.value) })
                  }
                  className="w-full accent-[#2c4360]"
                />
              </div>

              {renderColorRow('Text Color', 'text', uniform.textColor, (hex) =>
                onChange({ ...uniform, textColor: hex })
              )}
            </div>

            {/* Underlayers */}
            <div className="bg-slate-800/40 border border-slate-800 rounded-xl p-3 space-y-2.5">
              <div className="text-[10px] uppercase text-slate-400 font-bold">
                Underlayers
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(uniform.undershirt)}
                    onChange={(e) =>
                      onChange({ ...uniform, undershirt: e.target.checked })
                    }
                    className="accent-[#2c4360]"
                  />
                  <span>Undershirt</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(uniform.leggings)}
                    onChange={(e) =>
                      onChange({ ...uniform, leggings: e.target.checked })
                    }
                    className="accent-[#2c4360]"
                  />
                  <span>Leggings</span>
                </label>
              </div>
              {uniform.undershirt &&
                renderColorRow(
                  'Undershirt Color',
                  'undershirt',
                  uniform.undershirtColor ?? '#f8fafc',
                  (hex) => onChange({ ...uniform, undershirtColor: hex })
                )}
              {uniform.leggings &&
                renderColorRow(
                  'Leggings Color',
                  'leggings',
                  uniform.leggingsColor ?? '#334155',
                  (hex) => onChange({ ...uniform, leggingsColor: hex })
                )}
            </div>

            {/* Prison Gear & Restraints */}
            <div className="bg-slate-800/40 border border-slate-800 rounded-xl p-3 space-y-2.5">
              <div className="text-[10px] uppercase text-slate-400 font-bold">
                Prison Gear &amp; Restraints
              </div>
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(uniform.handcuffs)}
                    onChange={(e) =>
                      onChange({ ...uniform, handcuffs: e.target.checked })
                    }
                    className="accent-[#2c4360]"
                  />
                  <span>Handcuffs</span>
                </label>
                {uniform.handcuffs && (
                  <div className="flex items-center gap-1">
                    {(['front', 'back'] as const).map((pose) => (
                      <button
                        key={pose}
                        onClick={() => onChange({ ...uniform, handcuffPose: pose })}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize border ${
                          (uniform.handcuffPose ?? 'front') === pose
                            ? 'bg-sky-600 border-sky-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        {pose}
                      </button>
                    ))}
                  </div>
                )}
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(uniform.legcuffs)}
                    onChange={(e) =>
                      onChange({ ...uniform, legcuffs: e.target.checked })
                    }
                    className="accent-[#2c4360]"
                  />
                  <span>Legcuffs</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(uniform.idCard)}
                    onChange={(e) =>
                      onChange({ ...uniform, idCard: e.target.checked })
                    }
                    className="accent-[#2c4360]"
                  />
                  <span>ID Card</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(uniform.wristband)}
                    onChange={(e) =>
                      onChange({ ...uniform, wristband: e.target.checked })
                    }
                    className="accent-[#2c4360]"
                  />
                  <span>Wristband</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(uniform.pillboxHat)}
                    onChange={(e) =>
                      onChange({ ...uniform, pillboxHat: e.target.checked })
                    }
                    className="accent-[#2c4360]"
                  />
                  <span>Pillbox Hat</span>
                </label>
              </div>
              {uniform.wristband &&
                renderColorRow(
                  'Wristband Color',
                  'wristband',
                  uniform.wristbandColor ?? '#ef4444',
                  (hex) => onChange({ ...uniform, wristbandColor: hex })
                )}
              {uniform.pillboxHat &&
                renderColorRow(
                  'Pillbox Hat Color',
                  'hat',
                  uniform.pillboxHatColor ?? uniform.topColor,
                  (hex) => onChange({ ...uniform, pillboxHatColor: hex })
                )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-800/70 border-t border-slate-700 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
          >
            Apply Uniform
          </button>
        </div>
      </div>
    </div>
  );
};
