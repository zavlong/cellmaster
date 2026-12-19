import React, { useMemo, useState } from 'react';
import {
  X,
  Search,
  ShieldCheck,
  Utensils,
  Sparkles,
  HeartPulse,
  Video,
  UserCheck,
} from 'lucide-react';
import { StaffMember, StaffRole } from '../types/prison';

interface StaffDirectoryModalProps {
  open: boolean;
  staff: StaffMember[];
  onSelectStaff: (id: string) => void;
  onClose: () => void;
}

type RoleFilter = 'all' | StaffRole;

const ROLE_FILTERS: Array<{ id: RoleFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'guard', label: 'Guard' },
  { id: 'doctor', label: 'Doctor' },
  { id: 'cook', label: 'Cook' },
  { id: 'janitor', label: 'Janitor' },
];

const ROLE_STYLES: Record<
  StaffRole,
  { badge: string; dot: string; label: string }
> = {
  guard: {
    badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    dot: 'bg-blue-400',
    label: 'Guard',
  },
  cook: {
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    dot: 'bg-amber-400',
    label: 'Cook',
  },
  janitor: {
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    dot: 'bg-emerald-400',
    label: 'Janitor',
  },
  doctor: {
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    dot: 'bg-rose-400',
    label: 'Doctor',
  },
};

const STATE_STYLES: Record<StaffMember['state'], string> = {
  patrolling: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  cooking: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  searching: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
  responding: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  treating: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  idle: 'bg-slate-700/60 text-slate-300 border-slate-600',
  escorting: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  opening_door: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  guarding_post: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
};

function RoleIcon({ role }: { role: StaffRole }) {
  if (role === 'guard') return <ShieldCheck className="w-3 h-3" />;
  if (role === 'cook') return <Utensils className="w-3 h-3" />;
  if (role === 'doctor') return <HeartPulse className="w-3 h-3" />;
  return <Sparkles className="w-3 h-3" />;
}

export const StaffDirectoryModal: React.FC<StaffDirectoryModalProps> = ({
  open,
  staff,
  onSelectStaff,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return staff.filter((st) => {
      if (roleFilter !== 'all' && st.role !== roleFilter) {
        return false;
      }

      if (q.length > 0 && !st.name.toLowerCase().includes(q)) {
        return false;
      }

      return true;
    });
  }, [staff, searchQuery, roleFilter]);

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
            <ShieldCheck className="w-5 h-5 text-[#1f3a5f]" />
            <div>
              <div className="prison-mono text-[9px] font-bold text-[#4c4335] uppercase tracking-widest">
                FORM DOC-S1 · PERSONNEL PAYROLL &amp; DUTY ROSTER
              </div>
              <h2 className="prison-heading text-xl font-bold text-[#14110d]">Staff Roster</h2>
            </div>
            <span className="paper-stamp px-2 py-0.5 text-[#1f3a5f] bg-[#faf5e9] font-bold text-[11px]">
              {staff.length} {staff.length === 1 ? 'Officer' : 'Personnel'}
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xs text-[#4c4335] hover:text-[#14110d] hover:bg-[#ddd1b7] transition"
            aria-label="Close staff directory"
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
              placeholder="Search by staff name..."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-8 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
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

          {/* Role Filter */}
          <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg p-0.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 px-1.5">
              Role
            </span>
            {ROLE_FILTERS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setRoleFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                  roleFilter === opt.id
                    ? 'bg-blue-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Directory Table */}
        <div className="flex-1 overflow-auto">
          {filteredStaff.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center mb-3">
                <UserCheck className="w-6 h-6 text-slate-500" />
              </div>
              <div className="text-sm font-semibold text-slate-200">
                No matching staff found
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                {staff.length === 0
                  ? 'There are currently no staff members employed in this facility. Hire guards, cooks, or janitors from the Staff dock.'
                  : 'Try adjusting your search query or role filter.'}
              </p>
              {(searchQuery || roleFilter !== 'all') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setRoleFilter('all');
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
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">State</th>
                  <th className="py-2.5 px-3">Location</th>
                  <th className="py-2.5 px-3">Current Activity</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredStaff.map((st) => {
                  const roleStyle = ROLE_STYLES[st.role];
                  const stateStyle = STATE_STYLES[st.state];
                  const locationText = `Floor ${st.floor + 1} [${Math.round(st.x)}, ${Math.round(st.z)}]`;

                  return (
                    <tr
                      key={st.id}
                      onClick={() => onSelectStaff(st.id)}
                      className="hover:bg-slate-800/70 cursor-pointer transition-colors group"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full border border-white/20 shrink-0 ${roleStyle.dot}`}
                          />
                          <span className="font-semibold text-slate-100 group-hover:text-blue-300 transition-colors">
                            {st.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 uppercase text-[10px] font-bold px-2 py-0.5 rounded border ${roleStyle.badge}`}
                        >
                          <RoleIcon role={st.role} />
                          {roleStyle.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center capitalize text-[11px] font-semibold px-2 py-0.5 rounded border ${stateStyle}`}
                        >
                          {st.state}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                        {locationText}
                      </td>
                      <td
                        className="py-2.5 px-3 text-slate-300 max-w-[260px] truncate"
                        title={st.thought}
                      >
                        {st.thought || 'On duty'}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectStaff(st.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white border border-slate-600 hover:border-blue-500 font-semibold text-[11px] transition"
                          title="Inspect and follow staff member"
                        >
                          <Video className="w-3 h-3" />
                          <span>Follow</span>
                        </button>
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
            Showing <strong className="text-slate-200">{filteredStaff.length}</strong> of{' '}
            <strong className="text-slate-200">{staff.length}</strong> staff
          </span>
          <span>Click any row to inspect &amp; follow staff</span>
        </div>
      </div>
    </div>
  );
};
