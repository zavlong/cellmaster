import React from 'react';

interface IsoIconProps {
  id: string;
  color?: string;
}

/**
 * Crisp 20x20 isometric SVG icons for structure, zone, furniture, and staff tools.
 */
export const IsoIcon: React.FC<IsoIconProps> = React.memo(({ id, color }) => {
  const s = 'currentColor';

  // Helper for an isometric floor tile diamond
  const isoTile = (top: string, side = '#334155', stroke = '#0f172a') => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
      <polygon points="12,5 21,10 12,15 3,10" fill={top} stroke={stroke} strokeWidth="0.9" />
      <polygon points="3,10 12,15 12,18 3,13" fill={side} stroke={stroke} strokeWidth="0.9" />
      <polygon points="21,10 12,15 12,18 21,13" fill="#1e293b" stroke={stroke} strokeWidth="0.9" />
    </svg>
  );

  // Helper for an isometric cube/block
  const isoBox = (top: string, left: string, right: string, stroke = '#0f172a') => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
      <polygon points="12,3 20,7.5 12,12 4,7.5" fill={top} stroke={stroke} strokeWidth="0.9" />
      <polygon points="4,7.5 12,12 12,21 4,16.5" fill={left} stroke={stroke} strokeWidth="0.9" />
      <polygon points="20,7.5 12,12 12,21 20,16.5" fill={right} stroke={stroke} strokeWidth="0.9" />
    </svg>
  );

  switch (id) {
    // Floors
    case 'floor':
    case 'concrete':
      return isoTile('#9ca3af', '#6b7280');
    case 'floor_tile':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,5 21,10 12,15 3,10" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
          <line x1="7.5" y1="7.5" x2="16.5" y2="12.5" stroke="#64748b" strokeWidth="0.7" />
          <line x1="16.5" y1="7.5" x2="7.5" y2="12.5" stroke="#64748b" strokeWidth="0.7" />
          <polygon points="3,10 12,15 12,18 3,13" fill="#64748b" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="21,10 12,15 12,18 21,13" fill="#475569" stroke="#0f172a" strokeWidth="0.9" />
        </svg>
      );
    case 'floor_wood':
      return isoTile('#a1623b', '#783f1d');
    case 'floor_yard':
      return isoTile('#475569', '#334155');
    case 'set_access':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,5 21,10 12,15 3,10" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="3,10 12,15 12,18 3,13" fill="#64748b" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="21,10 12,15 12,18 21,13" fill="#475569" stroke="#0f172a" strokeWidth="0.9" />
          <path d="M12,4 L16.5,6 L16.5,10.5 C16.5,13 14.2,14.8 12,15.5 C9.8,14.8 7.5,13 7.5,10.5 L7.5,6 Z" fill="#2c4360" stroke="#facc15" strokeWidth="0.9" />
        </svg>
      );

    // Walls, Windows, Doors, Stairs, Demolish
    case 'wall':
    case 'wall_inner':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,3 20,7 12,11 4,7" fill="#d98274" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="4,7 12,11 12,20 4,16" fill="#b96a5d" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20,7 12,11 12,20 20,16" fill="#8f4a40" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="4" y1="11.5" x2="12" y2="15.5" stroke="#e2e8f0" strokeOpacity="0.45" strokeWidth="0.7" />
          <line x1="12" y1="15.5" x2="20" y2="11.5" stroke="#e2e8f0" strokeOpacity="0.35" strokeWidth="0.7" />
        </svg>
      );
    case 'wall_outer':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,5 20,9 12,13 4,9" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="4,9 12,13 12,21 4,17" fill="#64748b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20,9 12,13 12,21 20,17" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="6" y1="7" x2="6" y2="10" stroke="#cbd5e1" strokeWidth="1.1" />
          <line x1="12" y1="4" x2="12" y2="7" stroke="#cbd5e1" strokeWidth="1.1" />
          <line x1="18" y1="7" x2="18" y2="10" stroke="#cbd5e1" strokeWidth="1.1" />
          <path d="M5,7 Q8,4 12,5 Q16,4 19,7" fill="none" stroke="#38bdf8" strokeWidth="1" />
          <path d="M6,8.5 Q9,6.5 12,7.5 Q15,6.5 18,8.5" fill="none" stroke="#e2e8f0" strokeWidth="0.8" />
        </svg>
      );
    case 'window':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,3 20,7 12,11 4,7" fill="#b96a5d" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="4,7 12,11 12,20 4,16" fill="#9c5449" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20,7 12,11 12,20 20,16" fill="#7c3f38" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="13.5,11.5 18.5,9 18.5,14.5 13.5,17" fill="#7dd3fc" stroke="#1e293b" strokeWidth="0.8" />
        </svg>
      );
    case 'door_jail':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="6,5 18,9 18,21 6,17" fill="#334155" stroke="#0f172a" strokeWidth="0.9" />
          <line x1="9" y1="6" x2="9" y2="18" stroke="#cbd5e1" strokeWidth="1.2" />
          <line x1="12" y1="7" x2="12" y2="19" stroke="#cbd5e1" strokeWidth="1.2" />
          <line x1="15" y1="8" x2="15" y2="20" stroke="#cbd5e1" strokeWidth="1.2" />
        </svg>
      );
    case 'door_wooden':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="6,5 18,9 18,21 6,17" fill="#92400e" stroke="#0f172a" strokeWidth="0.9" />
          <circle cx="15" cy="14" r="1.1" fill="#facc15" />
        </svg>
      );
    case 'door_fence':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="6" y1="4" x2="6" y2="20" stroke="#cbd5e1" strokeWidth="1.6" />
          <line x1="18" y1="7" x2="18" y2="22" stroke="#cbd5e1" strokeWidth="1.6" />
          <polygon points="6,6 18,9 18,20 6,17" fill="#94a3b8" fillOpacity="0.35" stroke="#cbd5e1" strokeWidth="0.9" />
          <line x1="8" y1="7" x2="16" y2="19" stroke="#e2e8f0" strokeWidth="0.8" />
          <line x1="16" y1="9" x2="8" y2="17" stroke="#e2e8f0" strokeWidth="0.8" />
        </svg>
      );
    case 'stairs_up':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="4,17 9,14 9,18 4,21" fill="#f59e0b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="9,13 14,10 14,18 9,18" fill="#d97706" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="14,9 19,6 19,18 14,18" fill="#b45309" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'elevator':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,3 20,7 12,11 4,7" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.85" />
          <polygon points="4,7 12,11 12,21 4,17" fill="#64748b" stroke="#0f172a" strokeWidth="0.85" />
          <polygon points="20,7 12,11 12,21 20,17" fill="#475569" stroke="#0f172a" strokeWidth="0.85" />
          <polygon points="13.5,11.8 18.5,9.3 18.5,17.5 13.5,20" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.75" />
          <line x1="16" y1="10.55" x2="16" y2="18.75" stroke="#0f172a" strokeWidth="0.85" />
          <line x1="14.4" y1="10.3" x2="17.6" y2="8.7" stroke="#38bdf8" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'roof':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          {/* Upper/back roof slope */}
          <polygon points="8,5.2 12,8.5 20,13 16,9.7" fill="#9c4a36" stroke="#0f172a" strokeWidth="0.85" strokeLinejoin="round" />
          {/* Dark underside gable triangle */}
          <polygon points="12,17.5 16,9.7 20,13" fill="#1e293b" stroke="#0f172a" strokeWidth="0.85" strokeLinejoin="round" />
          {/* Bright front roof slope */}
          <polygon points="8,5.2 16,9.7 12,17.5 4,13" fill="#c9654c" stroke="#0f172a" strokeWidth="0.85" strokeLinejoin="round" />
          {/* Subtle roof seam */}
          <line x1="12" y1="7.45" x2="8" y2="15.25" stroke="#7c3423" strokeOpacity="0.55" strokeWidth="0.75" />
          {/* Crisp ridge line */}
          <line x1="8" y1="5.2" x2="16" y2="9.7" stroke="#f1f5f9" strokeWidth="1.25" strokeLinecap="round" />
        </svg>
      );
    case 'demolish':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,5 20,9.5 12,14 4,9.5" fill="#7f1d1d" stroke="#ef4444" strokeWidth="1" />
          <line x1="8" y1="7" x2="16" y2="12" stroke="#fca5a5" strokeWidth="1.6" />
          <line x1="16" y1="7" x2="8" y2="12" stroke="#fca5a5" strokeWidth="1.6" />
        </svg>
      );

    // Furniture
    case 'bed':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="3,11 14,6 21,9.5 10,14.5" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="7,9.2 14,6 21,9.5 14,12.8" fill="#3b82f6" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="3,11 10,14.5 10,18 3,14.5" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="10,14.5 21,9.5 21,13 10,18" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'toilet':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="6,5 12,3 15,5 9,7" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="6,5 9,7 9,14 6,12" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="13" cy="13" rx="5" ry="3" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
          <ellipse cx="13" cy="13" rx="3" ry="1.6" fill="#1e3a5f" />
          <path d="M9,14 L10,19 L16,19 L17,14" fill="#64748b" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'sink':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="4,9 12,5 20,9 12,13" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="7,9 12,6.5 17,9 12,11.5" fill="#38bdf8" />
          <path d="M12,7 L12,4 L14,4" fill="none" stroke="#e2e8f0" strokeWidth="1.2" />
          <rect x="10.5" y="12.5" width="3" height="7" fill="#64748b" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'table':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,5 21,9.5 12,14 3,9.5" fill="#a1623b" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="6" y1="11.5" x2="6" y2="18.5" stroke="#475569" strokeWidth="1.5" />
          <line x1="12" y1="14" x2="12" y2="21" stroke="#475569" strokeWidth="1.5" />
          <line x1="18" y1="11.5" x2="18" y2="18.5" stroke="#475569" strokeWidth="1.5" />
        </svg>
      );
    case 'bench':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="4,12 16,6.5 20,8.5 8,14" fill="#a1623b" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="7" y1="13.5" x2="7" y2="18.5" stroke="#475569" strokeWidth="1.5" />
          <line x1="17" y1="10" x2="17" y2="15" stroke="#475569" strokeWidth="1.5" />
        </svg>
      );
    case 'chair':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="7,4 12,2 12,10 7,12" fill="#a1623b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="7,12 12,10 17,12.5 12,14.5" fill="#c27a4e" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="8" y1="13" x2="8" y2="19" stroke="#475569" strokeWidth="1.3" />
          <line x1="12" y1="14.5" x2="12" y2="20.5" stroke="#475569" strokeWidth="1.3" />
          <line x1="16" y1="13" x2="16" y2="19" stroke="#475569" strokeWidth="1.3" />
        </svg>
      );
    case 'stool':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <ellipse cx="12" cy="8" rx="5.5" ry="2.8" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.9" />
          <line x1="12" y1="10.8" x2="12" y2="19" stroke="#334155" strokeWidth="1.8" />
          <ellipse cx="12" cy="19" rx="4.5" ry="1.8" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'desk':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,5 21,9.5 12,14 3,9.5" fill="#9a6845" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="12,14 21,9.5 21,17 12,21" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="5" y1="10.5" x2="5" y2="18.5" stroke="#334155" strokeWidth="1.5" />
        </svg>
      );
    case 'simple_desk':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,6 20,10 12,14 4,10" fill="#a1623b" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="6" y1="11" x2="6" y2="18.5" stroke="#475569" strokeWidth="1.4" />
          <line x1="12" y1="14" x2="12" y2="20.5" stroke="#475569" strokeWidth="1.4" />
          <line x1="18" y1="11" x2="18" y2="18.5" stroke="#475569" strokeWidth="1.4" />
        </svg>
      );
    case 'shelf':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="4,10 16,5 20,7 8,12" fill="#a1623b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="4,10 8,12 8,13.5 4,11.5" fill="#783f1d" stroke="#0f172a" strokeWidth="0.7" />
          <line x1="7" y1="12" x2="7" y2="16" stroke="#475569" strokeWidth="1.4" />
          <line x1="16" y1="8.5" x2="16" y2="12.5" stroke="#475569" strokeWidth="1.4" />
        </svg>
      );
    case 'cabinet':
      return isoBox('#cbd5e1', '#94a3b8', '#64748b');
    case 'workbench':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,6 21,10.5 12,15 3,10.5" fill="#a1623b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="3,6 12,10.5 12,12 3,7.5" fill="#334155" stroke="#0f172a" strokeWidth="0.7" />
          <line x1="5" y1="11.5" x2="5" y2="19" stroke="#334155" strokeWidth="1.5" />
          <line x1="12" y1="15" x2="12" y2="21" stroke="#334155" strokeWidth="1.5" />
          <line x1="19" y1="11.5" x2="19" y2="19" stroke="#334155" strokeWidth="1.5" />
        </svg>
      );
    case 'serving_table':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="3,10 14,5 21,8.5 10,13.5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="6,9.5 10,7.5 12,8.5 8,10.5" fill="#eab308" />
          <polygon points="11,7 14,5.5 16,6.5 13,8" fill="#22c55e" />
          <polygon points="3,10 10,13.5 10,19 3,15.5" fill="#64748b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="10,13.5 21,8.5 21,14 10,19" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'stove':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,4 20,8 12,12 4,8" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.8" />
          <circle cx="9.5" cy="8" r="1.3" fill="#0f172a" />
          <circle cx="14.5" cy="8" r="1.3" fill="#0f172a" />
          <polygon points="4,8 12,12 12,20 4,16" fill="#64748b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20,8 12,12 12,20 20,16" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'fridge':
      return isoBox('#e2e8f0', '#cbd5e1', '#94a3b8');
    case 'showerhead':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <path d="M8,20 L8,6 L14,6 L16,8" fill="none" stroke="#cbd5e1" strokeWidth="2" />
          <polygon points="13,8 19,8 17,11 15,11" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.7" />
          <line x1="15" y1="13" x2="14" y2="17" stroke="#38bdf8" strokeWidth="1" />
          <line x1="17" y1="13" x2="17" y2="18" stroke="#38bdf8" strokeWidth="1" />
        </svg>
      );
    case 'drain':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,6 20,10.5 12,15 4,10.5" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="12,7.5 17.5,10.5 12,13.5 6.5,10.5" fill="#1e293b" stroke="#475569" strokeWidth="0.5" />
          <line x1="8" y1="9.6" x2="13.6" y2="12.6" stroke="#cbd5e1" strokeWidth="0.9" />
          <line x1="10" y1="8.6" x2="15.6" y2="11.6" stroke="#cbd5e1" strokeWidth="0.9" />
          <line x1="12" y1="7.6" x2="17.2" y2="10.4" stroke="#cbd5e1" strokeWidth="0.9" />
          <polygon points="4,10.5 12,15 12,17 4,12.5" fill="#64748b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20,10.5 12,15 12,17 20,12.5" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'shower_stall':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,3 20,7 12,11 4,7" fill="#e2e8f0" fillOpacity="0.35" stroke="#475569" strokeWidth="0.7" />
          <polygon points="4,7 12,3 12,14 4,18" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="12,3 20,7 20,18 12,14" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="12,13 20,17 12,21 4,17" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="12,15.5 15.5,17 12,18.5 8.5,17" fill="#334155" />
          <path d="M12,11 L12,7 L14,8" fill="none" stroke="#334155" strokeWidth="1.2" />
          <line x1="14" y1="9.5" x2="13.5" y2="14.5" stroke="#38bdf8" strokeWidth="1" />
          <line x1="15.5" y1="10" x2="15.5" y2="15" stroke="#38bdf8" strokeWidth="1" />
        </svg>
      );
    case 'shower_curtain':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="3" y1="5" x2="21" y2="5" stroke="#cbd5e1" strokeWidth="1.8" />
          <rect x="4" y="6.5" width="16" height="13" fill="#e2e8f0" stroke="#475569" strokeWidth="0.8" />
          <line x1="7" y1="6.5" x2="7" y2="19.5" stroke="#94a3b8" strokeWidth="0.9" />
          <line x1="10.5" y1="6.5" x2="10.5" y2="19.5" stroke="#94a3b8" strokeWidth="0.9" />
          <line x1="14" y1="6.5" x2="14" y2="19.5" stroke="#94a3b8" strokeWidth="0.9" />
          <line x1="17.5" y1="6.5" x2="17.5" y2="19.5" stroke="#94a3b8" strokeWidth="0.9" />
        </svg>
      );
    case 'weight_bench':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="5,13 15,8 18,9.5 8,14.5" fill="#1e293b" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="12" y1="5" x2="20" y2="9" stroke="#cbd5e1" strokeWidth="1.5" />
          <circle cx="12" cy="5" r="2" fill="#0f172a" />
          <circle cx="20" cy="9" r="2" fill="#0f172a" />
          <line x1="7" y1="14" x2="7" y2="19" stroke="#475569" strokeWidth="1.5" />
        </svg>
      );
    case 'tv':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="5,6 19,3 19,12 5,15" fill="#1d4ed8" stroke="#0f172a" strokeWidth="1" />
          <polygon points="4,15 19,11.5 21,13 6,16.5" fill="#783f1d" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'bookshelf':
      return isoBox('#9a6845', '#783f1d', '#5c3822');
    case 'cctv':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="8" y1="20" x2="8" y2="8" stroke="#64748b" strokeWidth="2" />
          <polygon points="7,6 17,9 15,13 6,10" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.8" />
          <circle cx="16" cy="11" r="1.2" fill="#ef4444" />
        </svg>
      );
    case 'metal_detector':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <path d="M6,20 L6,6 L18,6 L18,20" fill="none" stroke="#64748b" strokeWidth="2.8" />
          <rect x="10" y="5" width="4" height="2" fill="#22c55e" />
        </svg>
      );
    case 'visitation_booth':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="3,13 15,8 21,11 9,16" fill="#9a6845" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="6,6 18,3 18,10 6,13" fill="#7dd3fc" fillOpacity="0.65" stroke="#334155" strokeWidth="0.8" />
        </svg>
      );
    case 'phone':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <rect x="8" y="4" width="8" height="10" rx="1.5" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.9" />
          <rect x="10" y="6" width="2" height="5" fill="#0f172a" />
          <line x1="12" y1="14" x2="12" y2="21" stroke="#475569" strokeWidth="1.8" />
        </svg>
      );
    case 'vending_machine':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,3 19,6.5 19,20 12,22 5,18.5 5,6.5" fill="#1e3a8a" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="7,8 11,10 11,16 7,14" fill="#7dd3fc" />
        </svg>
      );
    case 'intake_desk':
      return isoBox('#cbd5e1', '#9a6845', '#783f1d');
    case 'scanner_station':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <rect x="5" y="4" width="11" height="16" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.9" />
          <line x1="7" y1="8" x2="14" y2="8" stroke="#334155" strokeWidth="1" />
          <line x1="7" y1="12" x2="14" y2="12" stroke="#334155" strokeWidth="1" />
          <circle cx="18" cy="14" r="2.2" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'uniform_rack':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <path d="M5,19 L5,6 L19,6 L19,19" fill="none" stroke="#cbd5e1" strokeWidth="1.6" />
          <rect x="7" y="8" width="3" height="8" fill="#f59e0b" />
          <rect x="11" y="8" width="3" height="8" fill="#ea580c" />
          <rect x="15" y="8" width="2.5" height="8" fill="#dc2626" />
        </svg>
      );
    case 'guard_tower':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="8" y1="22" x2="9" y2="11" stroke="#475569" strokeWidth="1.6" />
          <line x1="16" y1="22" x2="15" y2="11" stroke="#475569" strokeWidth="1.6" />
          <polygon points="12,3 18,6 12,9 6,6" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />
          <rect x="7" y="6" width="10" height="5" fill="#7dd3fc" fillOpacity="0.6" stroke="#334155" strokeWidth="0.8" />
          <circle cx="12" cy="3" r="1.5" fill="#facc15" />
        </svg>
      );
    case 'light':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="12" y1="2" x2="12" y2="6" stroke="#94a3b8" strokeWidth="1.5" />
          <polygon points="8,6 16,6 18,9 6,9" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
          <circle cx="12" cy="13" r="4" fill="#fde047" stroke="#f59e0b" strokeWidth="0.9" />
          <circle cx="12" cy="13" r="6.5" fill="#fef08a" fillOpacity="0.25" />
          <line x1="5" y1="15" x2="3" y2="17" stroke="#fde047" strokeWidth="1.1" strokeLinecap="round" />
          <line x1="19" y1="15" x2="21" y2="17" stroke="#fde047" strokeWidth="1.1" strokeLinecap="round" />
          <line x1="12" y1="19" x2="12" y2="21.5" stroke="#fde047" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );

    // Work Furniture
    case 'washing_machine':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,3 20,7.5 12,12 4,7.5" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="4,7.5 12,12 12,21 4,16.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20,7.5 12,12 12,21 20,16.5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="8" cy="14.5" rx="2.4" ry="3.1" fill="#38bdf8" stroke="#1e293b" strokeWidth="0.9" />
          <ellipse cx="8" cy="14.5" rx="1.4" ry="1.9" fill="#0284c7" />
          <circle cx="6" cy="9.8" r="0.6" fill="#334155" />
          <circle cx="9.8" cy="11.8" r="0.6" fill="#22c55e" />
        </svg>
      );
    case 'ironing_board':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="7" y1="12.5" x2="15.5" y2="19.5" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="15.5" y1="9" x2="7" y2="19.5" stroke="#64748b" strokeWidth="1.5" strokeLinecap="round" />
          <polygon points="3.5,11 14,5.5 20,7 18.5,8.8 7.5,13.5 3.5,12" fill="#93c5fd" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="3.5,12 7.5,13.5 18.5,8.8 18.5,9.8 7.5,14.5 3.5,13" fill="#475569" stroke="#0f172a" strokeWidth="0.7" />
          <polygon points="13.5,6.5 16.5,5.2 17.5,6.5 14.5,7.6" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.7" />
        </svg>
      );
    case 'workshop_press':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,13.5 20,17.5 12,21 4,17.5" fill="#64748b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="4,17.5 12,21 12,22.5 4,19" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20,17.5 12,21 12,22.5 20,19" fill="#1e293b" stroke="#0f172a" strokeWidth="0.8" />
          <rect x="6" y="8" width="2" height="9.5" fill="#475569" stroke="#0f172a" strokeWidth="0.7" />
          <rect x="16" y="8" width="2" height="9.5" fill="#334155" stroke="#0f172a" strokeWidth="0.7" />
          <rect x="11" y="10.5" width="2" height="5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.7" />
          <rect x="9.5" y="14.5" width="5" height="1.5" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.7" />
          <polygon points="12,3 19,6.5 12,10 5,6.5" fill="#fb923c" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="5,6.5 12,10 12,12 5,8.5" fill="#ea580c" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="19,6.5 12,10 12,12 19,8.5" fill="#c2410c" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'ore_cart':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="3" y1="15.5" x2="15.5" y2="21.5" stroke="#94a3b8" strokeWidth="1.1" />
          <line x1="8.5" y1="12.5" x2="21" y2="18.5" stroke="#94a3b8" strokeWidth="1.1" />
          <polygon points="5,10 13,6 19,9 11,13" fill="#27272a" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="8.5,9.2 12,7.2 15.5,8.8 12,10.8" fill="#facc15" stroke="#a16207" strokeWidth="0.7" />
          <circle cx="11" cy="8.5" r="1.4" fill="#fde047" />
          <polygon points="5,10 11,13 12,17.5 6.5,14.8" fill="#783f1d" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="11,13 19,9 17.5,14.5 12,17.5" fill="#52525b" stroke="#0f172a" strokeWidth="0.8" />
          <circle cx="8" cy="16.5" r="1.4" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />
          <circle cx="14.5" cy="18" r="1.4" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'crop_plot':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,6 21,10.5 12,15 3,10.5" fill="#783f1d" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="3,10.5 12,15 12,18.5 3,14" fill="#5c3822" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="21,10.5 12,15 12,18.5 21,14" fill="#451a03" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="6.5" y1="10.2" x2="12.5" y2="7.2" stroke="#16a34a" strokeWidth="1.7" strokeLinecap="round" />
          <line x1="9.5" y1="11.8" x2="15.5" y2="8.8" stroke="#22c55e" strokeWidth="1.7" strokeLinecap="round" />
          <line x1="12.5" y1="13.2" x2="18.2" y2="10.4" stroke="#4ade80" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'planter_box':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,8 20,12 12,16 4,12" fill="#451a03" stroke="#783f1d" strokeWidth="1" />
          <polygon points="4,12 12,16 12,20.5 4,16.5" fill="#9a6845" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20,12 12,16 12,20.5 20,16.5" fill="#783f1d" stroke="#0f172a" strokeWidth="0.8" />
          <circle cx="9.5" cy="9.5" r="2.8" fill="#16a34a" />
          <circle cx="14.5" cy="9.5" r="2.8" fill="#22c55e" />
          <circle cx="12" cy="7.5" r="3" fill="#4ade80" />
          <circle cx="9" cy="8.8" r="1.1" fill="#ef4444" />
          <circle cx="13" cy="6.8" r="1.1" fill="#facc15" />
          <circle cx="15.2" cy="9.5" r="1" fill="#ef4444" />
        </svg>
      );
    case 'reading_table':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="5" y1="12" x2="5" y2="19.5" stroke="#5c3822" strokeWidth="1.5" />
          <line x1="12" y1="15.5" x2="12" y2="21.5" stroke="#5c3822" strokeWidth="1.5" />
          <line x1="19" y1="12" x2="19" y2="19.5" stroke="#5c3822" strokeWidth="1.5" />
          <polygon points="12,6.5 21,11 12,15.5 3,11" fill="#9a6845" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="6.5,11 10,9.2 12.5,10.5 9,12.2" fill="#f8fafc" stroke="#334155" strokeWidth="0.6" />
          <line x1="15.5" y1="9.5" x2="15.5" y2="5.5" stroke="#eab308" strokeWidth="1.3" />
          <polygon points="13,5.5 18,5.5 17,3.5 14,3.5" fill="#16a34a" stroke="#0f172a" strokeWidth="0.7" />
          <circle cx="15.5" cy="7" r="1.6" fill="#fef08a" fillOpacity="0.4" />
        </svg>
      );
    case 'chalkboard':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="7" y1="16" x2="7" y2="21" stroke="#783f1d" strokeWidth="1.6" />
          <line x1="17" y1="13.5" x2="17" y2="19" stroke="#783f1d" strokeWidth="1.6" />
          <polygon points="4.5,5.5 19.5,2.5 19.5,13.5 4.5,16.5" fill="#9a6845" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="6,6.8 18,4.3 18,12.2 6,14.7" fill="#14532d" stroke="#0f172a" strokeWidth="0.7" />
          <line x1="8" y1="9" x2="13" y2="8" stroke="#e2e8f0" strokeOpacity="0.8" strokeWidth="0.9" />
          <line x1="8" y1="11.5" x2="15.5" y2="10" stroke="#e2e8f0" strokeOpacity="0.6" strokeWidth="0.9" />
        </svg>
      );

    // Utilities
    case 'power_generator':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,3.5 20.5,8 12,12.5 3.5,8" fill="#facc15" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="3.5,8 12,12.5 12,20.5 3.5,16" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20.5,8 12,12.5 12,20.5 20.5,16" fill="#1e293b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="8.5,12 6.8,15 8.2,15 7.2,17.8 10,14.2 8.4,14.2" fill="#fde047" />
          <circle cx="16.5" cy="12.5" r="1.1" fill="#22c55e" />
        </svg>
      );
    case 'power_cable':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="3.5" y1="17.5" x2="20.5" y2="8.5" stroke="#d97706" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="3.5" y1="17.5" x2="20.5" y2="8.5" stroke="#fbbf24" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="12" cy="12" r="6" fill="#fef08a" fillOpacity="0.22" />
          <polygon points="13,4.5 8.5,12.5 11.8,12.5 10.5,19.5 15.8,11 12.2,11" fill="#fde047" stroke="#b45309" strokeWidth="0.8" />
        </svg>
      );
    case 'water_pump':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <path d="M6,8 L6,17.5 A6,2.8 0 0,0 18,17.5 L18,8 Z" fill="#2563eb" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="12" cy="8" rx="6" ry="2.8" fill="#60a5fa" stroke="#0f172a" strokeWidth="0.8" />
          <path d="M18,13 L21,14.5" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="15.5" cy="9.5" r="2.3" fill="#e2e8f0" stroke="#334155" strokeWidth="0.8" />
          <line x1="15.5" y1="9.5" x2="16.7" y2="8.5" stroke="#ef4444" strokeWidth="1" strokeLinecap="round" />
        </svg>
      );
    case 'water_pipe':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="4" y1="16" x2="19" y2="8.5" stroke="#0f172a" strokeWidth="4.6" strokeLinecap="round" />
          <line x1="11.5" y1="12.2" x2="18.5" y2="16" stroke="#0f172a" strokeWidth="4.6" strokeLinecap="round" />
          <line x1="4" y1="16" x2="19" y2="8.5" stroke="#0ea5e9" strokeWidth="3" strokeLinecap="round" />
          <line x1="11.5" y1="12.2" x2="18.5" y2="16" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
          <circle cx="11.5" cy="12.2" r="2.3" fill="#7dd3fc" stroke="#0284c7" strokeWidth="0.8" />
        </svg>
      );
    case 'utility_remove':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="4" y1="16.5" x2="20" y2="8.5" stroke="#64748b" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="4" y1="16.5" x2="20" y2="8.5" stroke="#94a3b8" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="7" y1="6.5" x2="17" y2="17.5" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="17" y1="6.5" x2="7" y2="17.5" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'quarry_pit':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="10,7 16,9 19.5,13 12.5,16 5.5,13.5 4.5,10" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="9.5,7.2 14.5,8.8 12,11.5 7,10" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.7" />
          <polygon points="4.5,10 12.5,16 12,21 4,17" fill="#64748b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="19.5,13 12.5,16 12,21 20,17" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="13.5,16.5 17.5,14.5 18.4,15.8 14.4,17.8" fill="#f59e0b" stroke="#78350f" strokeWidth="0.6" />
          <circle cx="15.8" cy="16.1" r="0.9" fill="#fde047" />
          <line x1="11.5" y1="12" x2="17.5" y2="5" stroke="#783f1d" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M13.5,4.2 Q17.3,4.5 20,8.3 L18.5,8.8 Q16.4,5.9 13.5,5.5 Z" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'supply_box':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,9.5 20.5,13.8 12,18 3.5,13.8" fill="#a1623b" stroke="#1e293b" strokeWidth="0.9" />
          <polygon points="3.5,13.8 12,18 12,22.2 3.5,18" fill="#783f1d" stroke="#1e293b" strokeWidth="0.9" />
          <polygon points="20.5,13.8 12,18 12,22.2 20.5,18" fill="#5c3822" stroke="#1e293b" strokeWidth="0.9" />
          <line x1="3.5" y1="16" x2="12" y2="20.2" stroke="#1e293b" strokeWidth="0.9" />
          <line x1="20.5" y1="16" x2="12" y2="20.2" stroke="#1e293b" strokeWidth="0.9" />
          <polygon points="12,3 17.5,5.8 12,8.6 6.5,5.8" fill="#c27a4e" stroke="#1e293b" strokeWidth="0.9" />
          <polygon points="6.5,5.8 12,8.6 12,14 6.5,11.2" fill="#9a6845" stroke="#1e293b" strokeWidth="0.9" />
          <polygon points="17.5,5.8 12,8.6 12,14 17.5,11.2" fill="#783f1d" stroke="#1e293b" strokeWidth="0.9" />
          <line x1="7" y1="6.3" x2="11.5" y2="13.5" stroke="#334155" strokeWidth="0.9" />
          <line x1="17" y1="6.3" x2="12.5" y2="13.5" stroke="#334155" strokeWidth="0.9" />
        </svg>
      );
    case 'tree_plot':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,13 20.5,17 12,21 3.5,17" fill="#783f1d" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="3.5,17 12,21 12,22.8 3.5,18.8" fill="#5c3822" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="20.5,17 12,21 12,22.8 20.5,18.8" fill="#451a03" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="10.7,17.2 13.3,17.2 12.8,11 11.2,11" fill="#9a6845" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="12" cy="11" rx="6.2" ry="3.2" fill="#15803d" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="12" cy="8.2" rx="5" ry="2.8" fill="#16a34a" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="12" cy="5.5" rx="3.4" ry="2.2" fill="#22c55e" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="11.2" cy="5" rx="1.6" ry="1" fill="#4ade80" />
        </svg>
      );
    case 'floor_line':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,5 21,9.5 12,14 3,9.5" fill="#334155" stroke="#0f172a" strokeWidth="0.9" />
          <line x1="6.5" y1="8.2" x2="17.5" y2="11.2" stroke="#facc15" strokeWidth="2.2" strokeDasharray="2.5 1.8" />
          <polygon points="3,9.5 12,14 12,17 3,12.5" fill="#1e293b" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="21,9.5 12,14 12,17 21,12.5" fill="#0f172a" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'dryer':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,4 20,8 12,12 4,8" fill="#f1f5f9" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="4,8 12,12 12,21 4,17" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="20,8 12,12 12,21 20,17" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.9" />
          <ellipse cx="16" cy="15" rx="2.6" ry="3.2" fill="#ea580c" stroke="#475569" strokeWidth="1" />
          <circle cx="14.5" cy="11.5" r="0.8" fill="#f59e0b" />
        </svg>
      );
    case 'furnace':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <rect x="10.2" y="2" width="3.6" height="5" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />
          <polygon points="12,5 20,9 12,13 4,9" fill="#9a3412" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="4,9 12,13 12,21.5 4,17.5" fill="#7c2d12" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="20,9 12,13 12,21.5 20,17.5" fill="#431407" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="14.5,14.5 18.5,12.5 18.5,17 14.5,19" fill="#f97316" stroke="#fde047" strokeWidth="0.8" />
        </svg>
      );
    case 'metal_workbench':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,7 21,11.5 12,16 3,11.5" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="4,12 12,16 12,20 4,16" fill="#475569" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="20,12 12,16 12,20 20,16" fill="#334155" stroke="#0f172a" strokeWidth="0.9" />
          <rect x="6.5" y="7" width="3" height="2.4" fill="#2563eb" stroke="#0f172a" strokeWidth="0.7" />
        </svg>
      );
    case 'sewing_table':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,9 21,13.5 12,18 3,13.5" fill="#a1623b" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="9,7 14,7 14,11 10.5,11" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.8" />
          <rect x="13.5" y="5" width="1.8" height="2.2" fill="#f43f5e" stroke="#0f172a" strokeWidth="0.6" />
          <line x1="6" y1="15" x2="6" y2="21" stroke="#334155" strokeWidth="1.5" />
          <line x1="18" y1="15" x2="18" y2="21" stroke="#334155" strokeWidth="1.5" />
        </svg>
      );
    case 'table_saw':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,8 20.5,12.2 12,16.5 3.5,12.2" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="4.5,12.8 12,16.5 12,21.5 4.5,17.8" fill="#dc2626" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="19.5,12.8 12,16.5 12,21.5 19.5,17.8" fill="#991b1b" stroke="#0f172a" strokeWidth="0.9" />
          <path d="M9.5,11.8 A2.5,2.5 0 0,1 14.5,11.8 Z" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.8" />
        </svg>
      );
    case 'door_controller':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,9 20.5,13.2 12,17.5 3.5,13.2" fill="#475569" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="4,13.5 12,17.5 12,21.5 4,17.5" fill="#334155" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="20,13.5 12,17.5 12,21.5 20,17.5" fill="#1e293b" stroke="#0f172a" strokeWidth="0.9" />
          <rect x="7" y="4.5" width="4.5" height="4" fill="#1d4ed8" stroke="#0f172a" strokeWidth="0.8" />
          <rect x="12.5" y="4.5" width="4.5" height="4" fill="#1d4ed8" stroke="#0f172a" strokeWidth="0.8" />
          <circle cx="12" cy="13.5" r="1.1" fill="#c084fc" />
        </svg>
      );
    case 'light_controller':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,4 18,7 12,10 6,7" fill="#64748b" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="6,7 12,10 12,21 6,18" fill="#475569" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="18,7 12,10 12,21 18,18" fill="#334155" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="13.5,11 16.5,9.5 16.5,11.5 13.5,13" fill="#facc15" />
          <line x1="18.5" y1="12" x2="20.5" y2="9.5" stroke="#facc15" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'remote_wire':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <path d="M5,17 Q12,5 19,11" fill="none" stroke="#c084fc" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="5" cy="17" r="2.6" fill="#a855f7" stroke="#0f172a" strokeWidth="0.9" />
          <circle cx="19" cy="11" r="2.6" fill="#facc15" stroke="#0f172a" strokeWidth="0.9" />
        </svg>
      );
    case 'medical_bed':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="4,12 15,6.5 21,9.5 10,15" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="4,12 10,15 10,18 4,15" fill="#0284c7" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="10,15 21,9.5 21,12.5 10,18" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="13,7.5 16.5,5.8 19.5,7.2 16,8.9" fill="#ffffff" stroke="#0f172a" strokeWidth="0.7" />
        </svg>
      );
    case 'exam_table':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="4.5,11 14.5,6 20.5,9 10.5,14" fill="#0d9488" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="5.5,12 10.5,14.5 10.5,19.5 5.5,17" fill="#f1f5f9" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="10.5,14.5 19.5,10 19.5,15 10.5,19.5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
        </svg>
      );
    case 'medicine_cabinet':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,3 18,6 12,9 6,6" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="6,6 12,9 12,21 6,18" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="18,6 12,9 12,21 18,18" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
          <line x1="15" y1="12" x2="15" y2="16" stroke="#ef4444" strokeWidth="1.6" />
          <line x1="13" y1="14" x2="17" y2="14" stroke="#ef4444" strokeWidth="1.6" />
        </svg>
      );
    case 'vitals_monitor':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <rect x="6" y="4" width="12" height="9" rx="1.2" fill="#f1f5f9" stroke="#0f172a" strokeWidth="0.9" />
          <rect x="7.5" y="5.5" width="9" height="6" fill="#052e16" />
          <polyline points="8,8.5 10,8.5 11.2,6.2 12.6,10.5 14,8.5 16,8.5" fill="none" stroke="#4ade80" strokeWidth="1.2" />
          <line x1="12" y1="13" x2="12" y2="20" stroke="#64748b" strokeWidth="1.8" />
          <ellipse cx="12" cy="20" rx="4.5" ry="1.8" fill="#334155" />
        </svg>
      );
    case 'iv_stand':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <line x1="12" y1="4" x2="12" y2="20" stroke="#cbd5e1" strokeWidth="1.6" />
          <line x1="8.5" y1="5" x2="15.5" y2="5" stroke="#cbd5e1" strokeWidth="1.4" />
          <rect x="8" y="6" width="3.5" height="5" rx="0.8" fill="#7dd3fc" stroke="#0f172a" strokeWidth="0.7" />
          <line x1="8.5" y1="21" x2="15.5" y2="19" stroke="#64748b" strokeWidth="1.4" />
          <line x1="8.5" y1="19" x2="15.5" y2="21" stroke="#64748b" strokeWidth="1.4" />
        </svg>
      );
    case 'privacy_screen':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="3,6 9,4.5 9,19.5 3,21" fill="#ccfbf1" stroke="#475569" strokeWidth="0.9" />
          <polygon points="9,4.5 15,6 15,21 9,19.5" fill="#99f6e4" stroke="#475569" strokeWidth="0.9" />
          <polygon points="15,6 21,4.5 21,19.5 15,21" fill="#ccfbf1" stroke="#475569" strokeWidth="0.9" />
        </svg>
      );
    case 'defibrillator':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,8 19.5,11.8 12,15.5 4.5,11.8" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="4.5,11.8 12,15.5 12,21 4.5,17.2" fill="#dc2626" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="19.5,11.8 12,15.5 12,21 19.5,17.2" fill="#991b1b" stroke="#0f172a" strokeWidth="0.9" />
          <rect x="8.5" y="4.5" width="7" height="5" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.8" />
          <rect x="9.8" y="5.7" width="4.4" height="2.6" fill="#f59e0b" />
        </svg>
      );

    // Staff
    case 'guard':
      return isoBox('#3b82f6', '#1d4ed8', '#1e3a8a');
    case 'doctor':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <polygon points="12,4 20,8 12,12 4,8" fill="#ffffff" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="4,8 12,12 12,20 4,16" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="20,8 12,12 12,20 20,16" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.9" />
          <line x1="16" y1="12" x2="16" y2="16" stroke="#ef4444" strokeWidth="1.8" />
          <line x1="14" y1="14" x2="18" y2="14" stroke="#ef4444" strokeWidth="1.8" />
        </svg>
      );
    case 'cook':
      return isoBox('#ffffff', '#e2e8f0', '#cbd5e1');
    case 'janitor':
      return isoBox('#2dd4bf', '#0d9488', '#115e59');

    // Zones (fallback using zone color)
    default:
      if (color) {
        return isoTile(color === 'transparent' ? '#334155' : color);
      }
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
          <rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke={s} strokeWidth="1.5" />
        </svg>
      );
  }
});
