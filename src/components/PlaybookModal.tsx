import React from "react";
import { CheckCircle2, ClipboardList, X } from "lucide-react";
import type { ComplaintCategory, PlaybookProgressMap } from "../types/grievance";
import { getPlaybookForCategory } from "../lib/analytics";

interface PlaybookModalProps {
  category: ComplaintCategory | null;
  progressMap: PlaybookProgressMap;
  onToggleStep: (
    category: ComplaintCategory,
    stepIndex: number,
    completed: boolean
  ) => Promise<void>;
  onClose: () => void;
}

export default function PlaybookModal({
  category,
  progressMap,
  onToggleStep,
  onClose,
}: PlaybookModalProps) {
  if (!category) return null;

  const playbook = getPlaybookForCategory(category);
  const stepsState = progressMap[category] ?? [false, false, false, false];
  const completedCount = stepsState.filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playbook-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-navy-700">
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span>Staff Response Playbook · {playbook.owner}</span>
            </div>
            <h3
              id="playbook-modal-title"
              className="mt-1 text-lg font-bold text-navy-900"
            >
              {playbook.category} — 4-Step Resolution Checklist
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
              {completedCount} / 4 steps ticked
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close playbook modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {playbook.steps.map((step, idx) => {
            const checked = Boolean(stepsState[idx]);
            return (
              <label
                key={step.phase}
                className={`flex items-start gap-3 rounded-lg border p-3.5 transition cursor-pointer ${
                  checked
                    ? "border-emerald-200 bg-emerald-50/60"
                    : "border-slate-200 bg-slate-50/70 hover:bg-slate-50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    void onToggleStep(category, idx, e.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-navy-900 focus:ring-navy-700 cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy-900">
                      Step {idx + 1}: {step.phase}
                    </span>
                    {checked && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Done
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-1 text-xs leading-relaxed ${
                      checked ? "text-slate-600 line-through" : "text-slate-700"
                    }`}
                  >
                    {step.instruction}
                  </p>
                </div>
              </label>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <span className="text-[11px] text-slate-500">
            Progress is saved automatically for staff workflow continuity.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
