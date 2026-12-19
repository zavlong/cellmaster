import React from 'react';

export type MaterialSwatchKind =
  | 'floor'
  | 'wall'
  | 'window'
  | 'door'
  | 'finish'
  | 'bed_base';

export interface MaterialSwatchButtonProps {
  kind: MaterialSwatchKind;
  id: string;
  label: string;
  cost?: number;
  active: boolean;
  onClick: () => void;
}

function renderFloorSvg(id: string): React.ReactNode {
  switch (id) {
    case 'concrete':
      return (
        <>
          <rect width="24" height="24" fill="#9ca3af" />
          <path d="M0 12h24" stroke="#7c8491" strokeWidth="0.6" strokeOpacity="0.6" />
          <circle cx="5" cy="5" r="0.8" fill="#64748b" />
          <circle cx="17" cy="4" r="0.7" fill="#cbd5e1" />
          <circle cx="11" cy="9" r="0.9" fill="#6b7280" />
          <circle cx="20" cy="15" r="0.8" fill="#64748b" />
          <circle cx="7" cy="18" r="1" fill="#cbd5e1" fillOpacity="0.7" />
          <circle cx="14" cy="20" r="0.7" fill="#475569" fillOpacity="0.7" />
        </>
      );
    case 'floor_tile':
      return (
        <>
          <rect width="24" height="24" fill="#94a3b8" />
          <rect x="0.5" y="0.5" width="11" height="11" fill="#e2e8f0" />
          <rect x="12.5" y="0.5" width="11" height="11" fill="#cbd5e1" />
          <rect x="0.5" y="12.5" width="11" height="11" fill="#cbd5e1" />
          <rect x="12.5" y="12.5" width="11" height="11" fill="#e2e8f0" />
          <path d="M2 2.5l3 0M14 14.5l3 0" stroke="#ffffff" strokeWidth="0.9" strokeOpacity="0.7" />
        </>
      );
    case 'floor_wood':
      return (
        <>
          <rect width="24" height="24" fill="#8b5a3c" />
          <rect y="0" width="24" height="5.5" fill="#9d6b49" />
          <rect y="6" width="24" height="5.5" fill="#835336" />
          <rect y="12" width="24" height="5.5" fill="#946241" />
          <rect y="18" width="24" height="6" fill="#7c4d31" />
          <path
            d="M0 5.8h24M0 11.8h24M0 17.8h24M14 0v5.8M7 6v5.8M18 12v5.8M10 18v6"
            stroke="#593520"
            strokeWidth="0.7"
          />
          <path
            d="M2 2.8c3-0.7 6 0.7 9 0M13 8.8c3 0.7 6-0.7 9 0M3 14.8c4-0.6 7 0.6 11 0M14 20.8c3-0.6 5 0.6 8 0"
            stroke="#b5835f"
            strokeWidth="0.7"
            fill="none"
            strokeOpacity="0.7"
          />
        </>
      );
    case 'floor_yard':
      return (
        <>
          <rect width="24" height="24" fill="#3f4652" />
          <circle cx="4" cy="6" r="0.8" fill="#64748b" />
          <circle cx="11" cy="4" r="0.6" fill="#272c35" />
          <circle cx="18" cy="7" r="0.9" fill="#525b6b" />
          <circle cx="7" cy="13" r="0.7" fill="#272c35" />
          <circle cx="15" cy="14" r="0.8" fill="#64748b" />
          <circle cx="21" cy="18" r="0.7" fill="#272c35" />
          <circle cx="5" cy="20" r="0.9" fill="#525b6b" />
          <circle cx="13" cy="21" r="0.6" fill="#94a3b8" fillOpacity="0.5" />
        </>
      );
    case 'grass':
      return (
        <>
          <rect width="24" height="24" fill="#3f6a34" />
          <rect y="0" width="24" height="24" fill="#4d7c3f" fillOpacity="0.45" />
          <path
            d="M4 11L3 6M4 11L5.5 6.5M11 8L10 3.5M11 8L13 4M18 12L17 7M18 12L20 8M7 20L5.5 15M7 20L8.5 15.5M16 21L15 16M16 21L18 16.5"
            stroke="#78b159"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M14 14l-1-3.5M20 5l-1-3"
            stroke="#2b4c23"
            strokeWidth="1"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case 'dirt':
      return (
        <>
          <rect width="24" height="24" fill="#6b4c35" />
          <ellipse cx="6" cy="7" rx="2.4" ry="1.6" fill="#543926" />
          <ellipse cx="17" cy="6" rx="1.8" ry="1.2" fill="#825e43" />
          <ellipse cx="13" cy="14" rx="2.8" ry="1.7" fill="#543926" />
          <ellipse cx="6" cy="18" rx="2" ry="1.3" fill="#825e43" />
          <ellipse cx="19" cy="19" rx="2.2" ry="1.4" fill="#493120" />
          <circle cx="10" cy="4" r="0.8" fill="#3d281a" />
          <circle cx="20" cy="12" r="0.9" fill="#3d281a" />
        </>
      );
    case 'stone':
      return (
        <>
          <rect width="24" height="24" fill="#78716c" />
          <polygon points="0,0 13,0 10,11 0,9" fill="#8a827d" />
          <polygon points="13,0 24,0 24,13 10,11" fill="#6d6661" />
          <polygon points="0,9 10,11 12,24 0,24" fill="#645e59" />
          <polygon points="10,11 24,13 24,24 12,24" fill="#837b76" />
          <path
            d="M0 9l10 2 3-11M10 11l14 2M10 11l2 13"
            stroke="#44403c"
            strokeWidth="1"
            fill="none"
          />
        </>
      );
    case 'sand':
      return (
        <>
          <rect width="24" height="24" fill="#dfc48c" />
          <path
            d="M0 6c4-2 8 2 12 0s8-2 12 0M0 13c4-2 8 2 12 0s8-2 12 0M0 20c4-2 8 2 12 0s8-2 12 0"
            stroke="#c4a568"
            strokeWidth="1.4"
            fill="none"
          />
          <circle cx="6" cy="9" r="0.6" fill="#b39255" />
          <circle cx="18" cy="16" r="0.6" fill="#b39255" />
        </>
      );
    case 'gravel':
      return (
        <>
          <rect width="24" height="24" fill="#7e7c77" />
          <circle cx="4.5" cy="4.5" r="2.2" fill="#a8a59e" />
          <circle cx="10.5" cy="4" r="2" fill="#65635e" />
          <circle cx="17.5" cy="5.5" r="2.4" fill="#9a9790" />
          <circle cx="21.5" cy="11" r="2.1" fill="#605e59" />
          <circle cx="6.5" cy="11" r="2.4" fill="#676560" />
          <circle cx="13.5" cy="11.5" r="2.5" fill="#b4b0a9" />
          <circle cx="4" cy="18.5" r="2.3" fill="#97948d" />
          <circle cx="10.5" cy="18.5" r="2.2" fill="#5e5c57" />
          <circle cx="17.5" cy="18" r="2.6" fill="#a7a49d" />
          <circle cx="22" cy="21.5" r="1.8" fill="#6d6b66" />
        </>
      );
    case 'water':
      return (
        <>
          <defs>
            <linearGradient id="swatch-floor-water" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="55%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" fill="url(#swatch-floor-water)" />
          <path
            d="M2 7c3-1.6 6 1.6 9 0s6-1.6 11 0"
            stroke="#e0f2fe"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeOpacity="0.85"
            fill="none"
          />
          <path
            d="M3 13c3-1.6 6 1.6 9 0s6-1.6 9 0"
            stroke="#ffffff"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeOpacity="0.78"
            fill="none"
          />
          <path
            d="M2 19c3.5-1.5 6.5 1.5 10 0s6-1.5 10 0"
            stroke="#bae6fd"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeOpacity="0.85"
            fill="none"
          />
        </>
      );
    default:
      return null;
  }
}

function renderWallSvg(id: string): React.ReactNode {
  switch (id) {
    case 'brick':
      return (
        <>
          <rect width="24" height="24" fill="#d6d0c4" />
          <rect x="0" y="0" width="11" height="5" fill="#b55245" />
          <rect x="12.5" y="0" width="11.5" height="5" fill="#a8493d" />
          <rect x="0" y="6.2" width="5.5" height="5" fill="#a8493d" />
          <rect x="7" y="6.2" width="10.5" height="5" fill="#c05b4d" />
          <rect x="19" y="6.2" width="5" height="5" fill="#b55245" />
          <rect x="0" y="12.4" width="11" height="5" fill="#bd5749" />
          <rect x="12.5" y="12.4" width="11.5" height="5" fill="#a4453a" />
          <rect x="0" y="18.6" width="5.5" height="5.4" fill="#b55245" />
          <rect x="7" y="18.6" width="10.5" height="5.4" fill="#aa4b3e" />
          <rect x="19" y="18.6" width="5" height="5.4" fill="#c05b4d" />
        </>
      );
    case 'concrete':
      return (
        <>
          <rect width="24" height="24" fill="#9ca3af" />
          <rect x="1" y="1" width="22" height="22" fill="#a7aeb8" />
          <path d="M0 12h24" stroke="#6b7280" strokeWidth="1" />
          <circle cx="5" cy="5.5" r="1.2" fill="#525866" />
          <circle cx="19" cy="5.5" r="1.2" fill="#525866" />
          <circle cx="5" cy="18.5" r="1.2" fill="#525866" />
          <circle cx="19" cy="18.5" r="1.2" fill="#525866" />
        </>
      );
    case 'stone_brick':
      return (
        <>
          <rect width="24" height="24" fill="#44403c" />
          <rect x="0.8" y="0.8" width="10.6" height="6.8" rx="0.6" fill="#87807a" />
          <rect x="12.6" y="0.8" width="10.6" height="6.8" rx="0.6" fill="#736c66" />
          <rect x="0.8" y="8.6" width="5.8" height="6.8" rx="0.6" fill="#6b645f" />
          <rect x="7.8" y="8.6" width="9.8" height="6.8" rx="0.6" fill="#908882" />
          <rect x="18.8" y="8.6" width="4.4" height="6.8" rx="0.6" fill="#78716c" />
          <rect x="0.8" y="16.4" width="11.2" height="6.8" rx="0.6" fill="#7d7670" />
          <rect x="13.2" y="16.4" width="10" height="6.8" rx="0.6" fill="#8b837c" />
        </>
      );
    case 'metal':
      return (
        <>
          <defs>
            <linearGradient id="swatch-wall-metal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" fill="url(#swatch-wall-metal)" />
          <rect x="1" y="1" width="22" height="22" fill="none" stroke="#cbd5e1" strokeWidth="0.7" strokeOpacity="0.5" />
          <circle cx="3.5" cy="3.5" r="1.1" fill="#e2e8f0" />
          <circle cx="20.5" cy="3.5" r="1.1" fill="#e2e8f0" />
          <circle cx="3.5" cy="20.5" r="1.1" fill="#e2e8f0" />
          <circle cx="20.5" cy="20.5" r="1.1" fill="#e2e8f0" />
        </>
      );
    case 'wood':
      return (
        <>
          <rect width="24" height="24" fill="#8c5a37" />
          <rect x="0" y="0" width="5.5" height="24" fill="#9c6844" />
          <rect x="6" y="0" width="5.5" height="24" fill="#855433" />
          <rect x="12" y="0" width="5.5" height="24" fill="#96623f" />
          <rect x="18" y="0" width="6" height="24" fill="#7d4e2f" />
          <path d="M5.7 0v24M11.7 0v24M17.7 0v24" stroke="#53311b" strokeWidth="0.8" />
          <path d="M2.5 3v18M8.8 2v19M14.6 4v17M20.8 2v18" stroke="#b6825c" strokeWidth="0.6" strokeOpacity="0.6" />
        </>
      );
    case 'iron_bars':
      return (
        <>
          <rect width="24" height="24" fill="#1e242d" />
          <rect x="0" y="10.5" width="24" height="3" fill="#64748b" />
          <rect x="3" y="0" width="2.4" height="24" fill="#94a3b8" />
          <rect x="8.2" y="0" width="2.4" height="24" fill="#94a3b8" />
          <rect x="13.4" y="0" width="2.4" height="24" fill="#94a3b8" />
          <rect x="18.6" y="0" width="2.4" height="24" fill="#94a3b8" />
          <path d="M3.5 0v24M8.7 0v24M13.9 0v24M19.1 0v24" stroke="#e2e8f0" strokeWidth="0.6" />
        </>
      );
    case 'fence':
      return (
        <>
          <rect width="24" height="24" fill="#2c353d" />
          <path
            d="M0 0l24 24M8 0l16 16M16 0l8 8M0 8l16 16M0 16l8 8M24 0L0 24M16 0L0 16M8 0L0 8M24 8L8 24M24 16L16 24"
            stroke="#cbd5e1"
            strokeWidth="1"
            strokeOpacity="0.85"
          />
        </>
      );
    case 'glass':
      return (
        <>
          <rect width="24" height="24" fill="#7dd3fc" />
          <rect x="1" y="1" width="22" height="22" fill="#bae6fd" />
          <path d="M3 17L17 3M9 21L21 9" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.8" />
          <rect x="0.5" y="0.5" width="23" height="23" fill="none" stroke="#38bdf8" strokeWidth="1" />
        </>
      );
    default:
      return null;
  }
}

function renderWindowSvg(id: string): React.ReactNode {
  switch (id) {
    case 'glass':
      return (
        <>
          <rect width="24" height="24" fill="#475569" />
          <rect x="2.5" y="2.5" width="19" height="19" fill="#bae6fd" />
          <path d="M5 16L16 5M11 19L19 11" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.85" />
          <path d="M12 2.5v19M2.5 12h19" stroke="#475569" strokeWidth="1.2" />
        </>
      );
    case 'iron_bars':
      return (
        <>
          <rect width="24" height="24" fill="#475569" />
          <rect x="2.5" y="2.5" width="19" height="19" fill="#1e293b" />
          <rect x="6" y="2.5" width="2" height="19" fill="#cbd5e1" />
          <rect x="11" y="2.5" width="2" height="19" fill="#cbd5e1" />
          <rect x="16" y="2.5" width="2" height="19" fill="#cbd5e1" />
          <rect x="2.5" y="11" width="19" height="2" fill="#94a3b8" />
        </>
      );
    case 'tinted_glass':
      return (
        <>
          <rect width="24" height="24" fill="#334155" />
          <rect x="2.5" y="2.5" width="19" height="19" fill="#1e3a5f" />
          <path d="M5 16L16 5M12 19L19 12" stroke="#93c5fd" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.55" />
        </>
      );
    case 'mesh':
      return (
        <>
          <rect width="24" height="24" fill="#475569" />
          <rect x="2.5" y="2.5" width="19" height="19" fill="#27303f" />
          <path
            d="M5.5 2.5v19M8.5 2.5v19M11.5 2.5v19M14.5 2.5v19M17.5 2.5v19M2.5 5.5h19M2.5 8.5h19M2.5 11.5h19M2.5 14.5h19M2.5 17.5h19"
            stroke="#94a3b8"
            strokeWidth="0.7"
          />
        </>
      );
    default:
      return null;
  }
}

function renderDoorSvg(id: string): React.ReactNode {
  switch (id) {
    case 'steel_bars':
      return (
        <>
          <rect width="24" height="24" fill="#2b3340" />
          <rect x="3" y="1.5" width="18" height="21" fill="#181e26" stroke="#64748b" strokeWidth="1.5" />
          <rect x="6.5" y="2" width="1.8" height="20" fill="#cbd5e1" />
          <rect x="11.1" y="2" width="1.8" height="20" fill="#cbd5e1" />
          <rect x="15.7" y="2" width="1.8" height="20" fill="#cbd5e1" />
          <rect x="3" y="11" width="18" height="2" fill="#94a3b8" />
          <rect x="16.5" y="9.5" width="2.2" height="5" rx="0.5" fill="#e2e8f0" />
        </>
      );
    case 'solid_steel':
      return (
        <>
          <rect width="24" height="24" fill="#334155" />
          <rect x="3.5" y="1.5" width="17" height="21" fill="#64748b" stroke="#1e293b" strokeWidth="1.2" />
          <rect x="6" y="4" width="12" height="7" fill="#526075" />
          <rect x="6" y="13" width="12" height="7" fill="#526075" />
          <rect x="16" y="10.8" width="2.6" height="2.4" rx="0.4" fill="#cbd5e1" />
        </>
      );
    case 'wood':
      return (
        <>
          <rect width="24" height="24" fill="#5c351a" />
          <rect x="3.5" y="1.5" width="17" height="21" fill="#92542b" stroke="#45240f" strokeWidth="1.2" />
          <rect x="6.5" y="4" width="11" height="6.5" fill="#7c4420" />
          <rect x="6.5" y="13" width="11" height="7" fill="#7c4420" />
          <circle cx="17.5" cy="12" r="1.4" fill="#fbbf24" />
        </>
      );
    case 'polymer':
      return (
        <>
          <rect width="24" height="24" fill="#94a3b8" />
          <rect x="3.5" y="1.5" width="17" height="21" fill="#f1f5f9" stroke="#64748b" strokeWidth="1.2" />
          <rect x="6.5" y="4" width="11" height="16" rx="1" fill="#e2e8f0" />
          <rect x="16" y="11" width="2.5" height="1.6" rx="0.5" fill="#475569" />
        </>
      );
    case 'glass_panel':
      return (
        <>
          <rect width="24" height="24" fill="#1e293b" />
          <rect x="3.5" y="1.5" width="17" height="21" fill="#334155" stroke="#0f172a" strokeWidth="1.2" />
          <rect x="6.5" y="3.5" width="11" height="9" fill="#93c5fd" />
          <path d="M8 11l7-6" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.8" />
          <rect x="16.5" y="14" width="2.2" height="1.6" rx="0.4" fill="#cbd5e1" />
        </>
      );
    default:
      return null;
  }
}

function renderFinishSvg(id: string): React.ReactNode {
  switch (id) {
    case 'metal':
      return (
        <>
          <defs>
            <linearGradient id="swatch-finish-metal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="45%" stopColor="#64748b" />
              <stop offset="70%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" fill="url(#swatch-finish-metal)" />
          <path d="M2 8l6-6M14 22l8-8" stroke="#ffffff" strokeWidth="1" strokeOpacity="0.55" />
        </>
      );
    case 'wood':
      return (
        <>
          <rect width="24" height="24" fill="#a86f44" />
          <path
            d="M0 5c6-2 12 2 24 0M0 11c8 2 14-2 24 0M0 17c7-2 13 2 24 0M0 22c6 1 14-1 24 0"
            stroke="#6e4223"
            strokeWidth="1.1"
            fill="none"
          />
          <ellipse cx="14" cy="11" rx="2.5" ry="1.2" fill="#6e4223" fillOpacity="0.45" />
        </>
      );
    case 'plastic':
      return (
        <>
          <rect width="24" height="24" fill="#cbd5e1" />
          <rect x="2" y="2" width="20" height="20" rx="4" fill="#e2e8f0" />
          <path d="M5 6.5c3-1.5 9-1.5 13 0" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none" />
          <rect x="2" y="2" width="20" height="20" rx="4" fill="none" stroke="#94a3b8" strokeWidth="0.8" />
        </>
      );
    default:
      return null;
  }
}

function renderBedBaseSvg(id: string): React.ReactNode {
  switch (id) {
    case 'metal':
      return (
        <>
          <rect width="24" height="24" fill="#e2dcd0" />
          <rect x="3" y="11" width="18" height="2.6" fill="#475569" />
          <rect x="4" y="13.6" width="2.2" height="7.4" fill="#334155" />
          <rect x="17.8" y="13.6" width="2.2" height="7.4" fill="#334155" />
          <rect x="3" y="7" width="2.2" height="5" fill="#475569" />
          <rect x="5.2" y="9" width="13.8" height="2" fill="#cbd5e1" />
        </>
      );
    case 'slab':
      return (
        <>
          <rect width="24" height="24" fill="#e2dcd0" />
          <rect x="2.5" y="11" width="19" height="10" rx="0.5" fill="#78716c" />
          <rect x="2.5" y="11" width="19" height="2.2" fill="#a8a29e" />
          <rect x="4" y="9" width="16" height="2" fill="#d6d3d1" />
        </>
      );
    default:
      return null;
  }
}

function renderFallbackSvg(): React.ReactNode {
  return (
    <>
      <rect width="24" height="24" fill="#cbd5e1" />
      <path d="M4 20L20 4" stroke="#64748b" strokeWidth="1.5" />
      <rect x="2" y="2" width="20" height="20" fill="none" stroke="#94a3b8" strokeWidth="1" />
    </>
  );
}

function renderSwatchContent(kind: MaterialSwatchKind, id: string): React.ReactNode {
  let content: React.ReactNode = null;
  switch (kind) {
    case 'floor':
      content = renderFloorSvg(id);
      break;
    case 'wall':
      content = renderWallSvg(id);
      break;
    case 'window':
      content = renderWindowSvg(id);
      break;
    case 'door':
      content = renderDoorSvg(id);
      break;
    case 'finish':
      content = renderFinishSvg(id);
      break;
    case 'bed_base':
      content = renderBedBaseSvg(id);
      break;
  }
  return content ?? renderFallbackSvg();
}

export const MaterialSwatchButton: React.FC<MaterialSwatchButtonProps> = React.memo(
  ({ kind, id, label, cost, active, onClick }) => {
    return (
      <button
        type="button"
        onClick={onClick}
        title={cost ? `${label} ($${cost})` : label}
        aria-label={label}
        aria-pressed={active}
        className={`w-[26px] h-[26px] p-0.5 rounded-xs border transition flex items-center justify-center cursor-pointer overflow-hidden shrink-0 ${
          active
            ? 'border-[#14110d] ring-2 ring-[#2c4360] scale-105 bg-[#efe7d4] shadow-xs'
            : 'border-[#8e7f64]/60 bg-[#eae1cb]/80 hover:border-[#26211b] hover:scale-105'
        }`}
      >
        <svg viewBox="0 0 24 24" className="w-full h-full rounded-[1px]">
          {renderSwatchContent(kind, id)}
        </svg>
      </button>
    );
  }
);

MaterialSwatchButton.displayName = 'MaterialSwatchButton';
