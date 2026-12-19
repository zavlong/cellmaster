import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  X,
} from 'lucide-react';
import {
  ChecklistItem,
  ChecklistQuickAction,
  EssentialsReport,
} from '../engine/essentialsChecklist';

interface EssentialsChecklistProps {
  report: EssentialsReport;
  open: boolean;
  onClose: () => void;
  onQuickAction: (action: ChecklistQuickAction) => void;
}

function StatusIcon({ status }: { status: ChecklistItem['status'] }) {
  if (status === 'done') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />;
  }
  if (status === 'partial') {
    return <AlertCircle className="w-3.5 h-3.5 text-[#b45309] shrink-0 mt-0.5" />;
  }
  return <Circle className="w-3.5 h-3.5 text-[#8e7f64] shrink-0 mt-0.5" />;
}

export const EssentialsChecklist: React.FC<EssentialsChecklistProps> = React.memo(
  ({ report, open, onClose, onQuickAction }) => {
    const [showRecommended, setShowRecommended] = useState(true);

    if (!open) return null;

    const essentials = report.items.filter((i) => i.group === 'essential');
    const recommended = report.items.filter((i) => i.group === 'recommended');
    const pct =
      report.essentialsTotal > 0
        ? Math.round((report.essentialsDone / report.essentialsTotal) * 100)
        : 0;
    const allReady = report.essentialsDone === report.essentialsTotal;

    return (
      <aside className="pointer-events-auto w-72 prison-panel rounded-none overflow-hidden text-xs max-h-[62vh] flex flex-col">
        <div className="px-3 py-1.5 bg-[#ebe2ce] paper-rule-header flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="prison-mono text-[10px] font-bold tracking-widest text-[#4c4335] uppercase truncate">
              FORM DOC-E1 · ESSENTIALS
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`paper-stamp prison-mono text-[10px] font-bold px-1.5 py-0.25 ${
                allReady ? 'text-[#166534]' : 'text-[#2c4360]'
              }`}
            >
              {report.essentialsDone}/{report.essentialsTotal}
            </span>
            <button
              type="button"
              onClick={onClose}
              title="Close Checklist"
              aria-label="Close Checklist"
              className="text-[#4c4335] hover:text-[#14110d] p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="px-3 pt-2 pb-1.5 shrink-0 border-b border-[#8e7f64]/30">
          <div className="h-1.5 rounded-xs bg-[#cfc3a8] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                allReady ? 'bg-[#166534]' : 'bg-[#2c4360]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {allReady && (
            <div className="mt-1 text-[10px] prison-mono font-bold text-[#166534] flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>Facility Ready for Intake</span>
            </div>
          )}
        </div>

        <div className="overflow-y-auto px-1.5 py-1.5 space-y-0.5">
          {essentials.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onQuickAction(item.action)}
              title={`Select tool for ${item.label}`}
              className="w-full text-left px-2 py-1.5 rounded-xs hover:bg-[#e2d6bc]/80 transition flex items-start gap-2 cursor-pointer"
            >
              <StatusIcon status={item.status} />
              <div className="min-w-0 flex-1 leading-tight">
                <div
                  className={`font-semibold text-[11px] ${
                    item.status === 'done'
                      ? 'text-[#5a4f3f] line-through decoration-[#166534]/50'
                      : 'text-[#14110d]'
                  }`}
                >
                  {item.label}
                </div>
                <div className="text-[10px] prison-mono text-[#5a4f3f] truncate mt-0.5">
                  {item.detail}
                </div>
              </div>
            </button>
          ))}

          <div className="pt-1 mt-1 border-t border-[#8e7f64]/30">
            <button
              type="button"
              onClick={() => setShowRecommended((v) => !v)}
              className="w-full px-2 py-1 flex items-center justify-between text-[10px] prison-mono font-bold uppercase tracking-wider text-[#5a4f3f] hover:text-[#14110d] cursor-pointer"
            >
              <span className="flex items-center gap-1">
                {showRecommended ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
                Security &amp; Welfare
              </span>
              <span>
                {report.recommendedDone}/{report.recommendedTotal}
              </span>
            </button>

            {showRecommended && (
              <div className="space-y-0.5 mt-0.5">
                {recommended.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onQuickAction(item.action)}
                    title={`Select tool for ${item.label}`}
                    className="w-full text-left px-2 py-1.5 rounded-xs hover:bg-[#e2d6bc]/80 transition flex items-start gap-2 cursor-pointer"
                  >
                    <StatusIcon status={item.status} />
                    <div className="min-w-0 flex-1 leading-tight">
                      <div
                        className={`font-semibold text-[11px] ${
                          item.status === 'done'
                            ? 'text-[#5a4f3f] line-through decoration-[#166534]/50'
                            : 'text-[#14110d]'
                        }`}
                      >
                        {item.label}
                      </div>
                      <div className="text-[10px] prison-mono text-[#5a4f3f] truncate mt-0.5">
                        {item.detail}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    );
  }
);
