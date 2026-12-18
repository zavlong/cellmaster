import React, { useRef, useState } from 'react';
import { Building2, DollarSign, Shield, Users, Play, Maximize2, Shuffle, Upload } from 'lucide-react';
import { InmateGender, PrisonConfig, SecurityRange } from '../types/prison';

interface CreatePrisonModalProps {
  open: boolean;
  hasActivePrison: boolean;
  onCreatePrison: (config: PrisonConfig) => void;
  onResume?: () => void;
  onImportPrison?: (file: File) => void;
}

const LOT_PRESETS = [32, 64, 96, 128, 192, 256];
const MONEY_PRESETS = [
  { label: '$10,000', value: 10000 },
  { label: '$25,000', value: 25000 },
  { label: '$50,000', value: 50000 },
  { label: '$100,000', value: 100000 },
  { label: '$250,000', value: 250000 },
  { label: 'Unlimited', value: 9999999 },
];

export const CreatePrisonModal: React.FC<CreatePrisonModalProps> = ({
  open,
  hasActivePrison,
  onCreatePrison,
  onResume,
  onImportPrison,
}) => {
  const [step, setStep] = useState<'menu' | 'setup'>('menu');
  const [name, setName] = useState('Blackwater Penitentiary');
  const [lotSize, setLotSize] = useState(64);
  const [startingMoney, setStartingMoney] = useState(50000);
  const [securityRange, setSecurityRange] = useState<SecurityRange>('all');
  const [inmateGender, setInmateGender] = useState<InmateGender>('mixed');
  const importInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleLaunch = (generateRandom: boolean) => {
    onCreatePrison({
      name: name.trim() || 'Cellmaster Prison',
      lotSize,
      startingMoney,
      securityRange,
      inmateGender,
      generateRandom,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090a0c]/90 prison-bars-bg backdrop-blur-sm p-4">
      {step === 'menu' ? (
        <div className="w-full max-w-md prison-panel rounded-sm overflow-hidden shadow-2xl text-center">
          <div className="prison-hazard-bar" />
          <div className="p-7 space-y-6 prison-bars-bg">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-amber-500/15 border border-amber-500/50 text-amber-300 prison-mono text-[10px] font-bold tracking-widest uppercase">
              DEPT. OF CORRECTIONS · ARCHITECT CONSOLE
            </div>
            <h1 className="prison-heading text-5xl font-extrabold tracking-widest text-slate-100">
              CELLMASTER
            </h1>
            <p className="text-xs text-slate-400">
              Construct cellblocks, enforce security regimes, and oversee facility operations.
            </p>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              onClick={() => setStep('setup')}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-sm bg-amber-500 hover:bg-amber-400 text-slate-950 prison-heading font-extrabold text-base tracking-wider shadow-lg border border-amber-300 transition cursor-pointer"
            >
              <Building2 className="w-4 h-4" />
              <span>Create Prison</span>
            </button>

            <button
              onClick={() => handleLaunch(true)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-sm bg-slate-800 hover:bg-slate-700 border border-amber-500/50 text-amber-200 prison-heading font-bold text-base tracking-wider shadow-lg transition cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-amber-400" />
              <span>Generate Random Prison</span>
            </button>

            <button
              onClick={() => importInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-sm bg-slate-900 hover:bg-slate-800 border border-slate-600 text-slate-100 prison-heading font-bold text-sm tracking-wider transition cursor-pointer"
            >
              <Upload className="w-4 h-4 text-amber-400" />
              <span>Import .cellmaster File</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".cellmaster,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportPrison?.(file);
                }
                e.target.value = '';
              }}
            />

            {hasActivePrison && onResume && (
              <button
                onClick={onResume}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-sm bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-600/60 text-emerald-200 prison-heading font-bold text-sm tracking-wider transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>Resume Current Facility</span>
              </button>
            )}
          </div>
          </div>
          <div className="prison-hazard-bar" />
        </div>
      ) : (
        <div className="w-full max-w-xl prison-panel rounded-sm shadow-2xl overflow-hidden text-xs">
          <div className="prison-hazard-bar" />
          <div className="flex items-center justify-between px-5 py-3.5 bg-slate-800/80 border-b border-slate-700 prison-bars-bg">
            <div>
              <h2 className="prison-heading text-xl font-extrabold text-slate-100">
                Create New Prison
              </h2>
              <p className="text-[11px] text-slate-400">
                Configure your facility lot size, funding, security tier, and inmate population.
              </p>
            </div>
            <button
              onClick={() => setStep('menu')}
              className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 font-medium"
            >
              Back
            </button>
          </div>

          <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
            {/* Prison Name */}
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Facility Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Lot Size (32x32 .. 256x256) */}
            <div className="bg-slate-800/50 border border-slate-700/70 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-slate-100">
                  <Maximize2 className="w-4 h-4 text-sky-400" />
                  <span>Lot Size</span>
                </div>
                <span className="font-mono font-bold text-sky-300 text-sm">
                  {lotSize} × {lotSize} blocks ({(lotSize * lotSize).toLocaleString()} m² / floor)
                </span>
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {LOT_PRESETS.map((sz) => (
                  <button
                    key={sz}
                    onClick={() => setLotSize(sz)}
                    className={`py-1.5 rounded-lg font-mono font-bold border transition ${
                      lotSize === sz
                        ? 'bg-sky-500 border-sky-300 text-slate-950'
                        : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {sz}×{sz}
                  </button>
                ))}
              </div>

              <input
                type="range"
                min={32}
                max={256}
                step={16}
                value={lotSize}
                onChange={(e) => setLotSize(Number(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            {/* Starting Money */}
            <div className="bg-slate-800/50 border border-slate-700/70 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-100">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span>Starting Funds</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {MONEY_PRESETS.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => setStartingMoney(m.value)}
                    className={`py-1.5 rounded-lg font-semibold border transition ${
                      startingMoney === m.value
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Security Range & Gender */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-800/50 border border-slate-700/70 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-100">
                  <Shield className="w-4 h-4 text-amber-400" />
                  <span>Security Range</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['min', 'Min Only'],
                      ['min_med', 'Min – Med'],
                      ['all', 'Min – Max'],
                      ['max', 'Max Only'],
                    ] as [SecurityRange, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => setSecurityRange(val)}
                      className={`py-1.5 rounded-lg font-semibold border transition ${
                        securityRange === val
                          ? 'bg-amber-500 border-amber-300 text-slate-950'
                          : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-slate-800/50 border border-slate-700/70 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-100">
                  <Users className="w-4 h-4 text-indigo-400" />
                  <span>Inmate Gender</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['male', 'Male'],
                      ['female', 'Female'],
                      ['mixed', 'Co-Ed'],
                    ] as [InmateGender, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => setInmateGender(val)}
                      className={`py-1.5 rounded-lg font-semibold border transition ${
                        inmateGender === val
                          ? 'bg-indigo-500 border-indigo-300 text-white'
                          : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 py-3.5 bg-slate-800/70 border-t border-slate-700 flex items-center justify-end gap-2.5">
            <button
              onClick={() => handleLaunch(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-800 hover:bg-slate-700 border border-amber-500/50 text-amber-200 prison-heading font-bold text-sm shadow-lg transition cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-amber-400" />
              <span>Generate Random Prison</span>
            </button>
            <button
              onClick={() => handleLaunch(false)}
              className="px-5 py-2 rounded-sm bg-amber-500 hover:bg-amber-400 text-slate-950 prison-heading font-extrabold text-sm tracking-wider shadow-lg border border-amber-300 transition cursor-pointer"
            >
              Launch Facility ({lotSize}×{lotSize})
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
