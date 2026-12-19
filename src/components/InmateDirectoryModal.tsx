import React, { useMemo, useState } from 'react';
import {
  X,
  Search,
  Users,
  ShieldAlert,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import { Inmate, InmateJob, PrisonRules, SecurityLevel } from '../types/prison';
import { INMATE_JOBS } from '../engine/ai/inmateJobs';

interface InmateDirectoryModalProps {
  open: boolean;
  inmates: Inmate[];
  rules: PrisonRules;
  onSelectInmate: (id: string) => void;
  onAssignJob?: (inmateId: string, job: InmateJob) => void;
  onClose: () => void;
}

type SecurityFilter = 'all' | SecurityLevel;
type StatusFilter = 'all' | 'active' | 'punished';

const SECURITY_FILTERS: Array<{ id: SecurityFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'min', label: 'MIN' },
  { id: 'med', label: 'MED' },
  { id: 'max', label: 'MAX' },
];

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'punished', label: 'Punished' },
];

export const InmateDirectoryModal: React.FC<InmateDirectoryModalProps> = ({
  open,
  inmates,
  rules,
  onSelectInmate,
  onAssignJob,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [securityFilter, setSecurityFilter] = useState<SecurityFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const filteredInmates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qNoHash = q.replace(/^#/, '');

    return inmates.filter((inm) => {
      if (securityFilter !== 'all' && inm.security !== securityFilter) {
        return false;
      }

      const isPunished = inm.punishmentTimer > 0;
      if (statusFilter === 'active' && isPunished) return false;
      if (statusFilter === 'punished' && !isPunished) return false;

      if (q.length > 0) {
        const nameMatch = inm.name.toLowerCase().includes(q);
        const codeLower = inm.code.toLowerCase();
        const codeMatch =
          codeLower.includes(q) || (qNoHash.length > 0 && codeLower.includes(qNoHash));
        if (!nameMatch && !codeMatch) return false;
      }

      return true;
    });
  }, [inmates, searchQuery, securityFilter, statusFilter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110d]/75 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl prison-panel rounded-none shadow-2xl overflow-hidden text-xs max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#ebe2ce] paper-rule-header shrink-0">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#1f3a5f]" />
            <div>
              <div className="prison-mono text-[9px] font-bold text-[#4c4335] uppercase tracking-widest">
                FORM DOC-I1 · MASTER COMMITMENT LEDGER
              </div>
              <h2 className="prison-heading text-xl font-bold text-[#14110d]">Inmate Roster</h2>
            </div>
            <span className="paper-stamp px-2 py-0.5 text-[#8c1d18] bg-[#faf5e9] font-bold text-[11px]">
              {inmates.length} {inmates.length === 1 ? 'Inmate' : 'Inmates'}
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xs text-[#4c4335] hover:text-[#14110d] hover:bg-[#ddd1b7] transition"
            aria-label="Close inmate directory"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-3 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Name or #Code..."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-8 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-0.5"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Security Filter */}
            <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg p-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 px-1.5">
                Sec
              </span>
              {SECURITY_FILTERS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setSecurityFilter(opt.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                    securityFilter === opt.id
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg p-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 px-1.5">
                Status
              </span>
              {STATUS_FILTERS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                    statusFilter === opt.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Directory Table */}
        <div className="flex-1 overflow-auto">
          {filteredInmates.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center mb-3">
                <UserCheck className="w-6 h-6 text-slate-500" />
              </div>
              <div className="text-sm font-semibold text-slate-200">
                No matching inmates found
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                {inmates.length === 0
                  ? 'There are currently no inmates in this facility. Use Intake to admit a new inmate.'
                  : 'Try adjusting your search query, security class, or status filter.'}
              </p>
              {(searchQuery || securityFilter !== 'all' || statusFilter !== 'all') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSecurityFilter('all');
                    setStatusFilter('all');
                  }}
                  className="mt-3 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-semibold transition"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-800/95 backdrop-blur-sm border-b border-slate-700 text-[10px] uppercase font-bold text-slate-400 tracking-wider z-10">
                <tr>
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-3">Inmate</th>
                  <th className="py-2.5 px-3">Sec</th>
                  <th className="py-2.5 px-3">Age / Gender</th>
                  <th className="py-2.5 px-3">Conviction</th>
                  <th className="py-2.5 px-3">Cell</th>
                  <th className="py-2.5 px-3">Job</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Mood</th>
                  <th className="py-2.5 px-4 text-right">Infractions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredInmates.map((inm) => {
                  const secBadge =
                    inm.security === 'max'
                      ? 'bg-red-500/20 text-red-300 border-red-500/40'
                      : inm.security === 'med'
                      ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40';

                  const moodColor =
                    inm.mood >= 65
                      ? 'text-emerald-400'
                      : inm.mood >= 40
                      ? 'text-amber-400'
                      : 'text-rose-400';

                  const uniformColor =
                    rules.securityRules[inm.security]?.uniformColor ?? '#f97316';

                  const isPunished = inm.punishmentTimer > 0;
                  const cellText = inm.assignedCell
                    ? `F${inm.assignedCell.floor + 1} [${inm.assignedCell.x}, ${inm.assignedCell.z}]`
                    : 'Unassigned';

                  return (
                    <tr
                      key={inm.id}
                      onClick={() => onSelectInmate(inm.id)}
                      className="hover:bg-slate-800/70 cursor-pointer transition-colors group"
                    >
                      <td className="py-2.5 px-4 font-mono font-bold text-amber-400 whitespace-nowrap">
                        {inm.code}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/20 shrink-0"
                            style={{ backgroundColor: uniformColor }}
                            title={`${inm.security.toUpperCase()} uniform`}
                          />
                          <span className="font-semibold text-slate-100 group-hover:text-sky-300 transition-colors whitespace-nowrap">
                            {inm.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`uppercase text-[10px] font-bold px-1.5 py-0.5 rounded border ${secBadge}`}
                        >
                          {inm.security.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap capitalize">
                        {inm.age} · {inm.gender ?? 'male'}
                      </td>
                      <td
                        className="py-2.5 px-3 text-slate-300 max-w-[180px] truncate"
                        title={inm.crime}
                      >
                        {inm.crime}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                        {cellText}
                      </td>
                      <td
                        className="py-2.5 px-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={inm.assignedJob ?? 'unassigned'}
                          onChange={(e) =>
                            onAssignJob?.(inm.id, e.target.value as InmateJob)
                          }
                          className="text-[11px] font-semibold bg-slate-800 text-slate-100 border border-slate-600 rounded px-1.5 py-0.5 cursor-pointer hover:border-amber-500/60"
                        >
                          {INMATE_JOBS.map((j) => (
                            <option key={j.id} value={j.id}>
                              {j.shortLabel}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {isPunished ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold uppercase">
                            <ShieldAlert className="w-3 h-3" />
                            {inm.punishmentType ?? 'Punished'}
                          </span>
                        ) : (
                          <span className="capitalize text-slate-300">
                            {inm.status.replace('_', ' ')}
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap ${moodColor}`}
                      >
                        {Math.round(inm.mood)}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                        {inm.misbehaviorCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                            <AlertTriangle className="w-3 h-3" />
                            {inm.misbehaviorCount}
                          </span>
                        ) : (
                          <span className="text-slate-500">0</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 bg-slate-800/60 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 shrink-0">
          <span>
            Showing <strong className="text-slate-200">{filteredInmates.length}</strong> of{' '}
            <strong className="text-slate-200">{inmates.length}</strong> inmates
          </span>
          <span>Click any row to open official ID Card &amp; Needs</span>
        </div>
      </div>
    </div>
  );
};
