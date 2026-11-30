import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Layers,
  Share2,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { Complaint, ComplaintGroup } from "../types/grievance";
import {
  buildTabUrl,
  formatAllGroupsReport,
  formatGroupReport,
  shareOrCopyContent,
} from "../lib/share";

interface ComplaintGroupsViewProps {
  complaints: Complaint[];
  groups: ComplaintGroup[];
  onSelectForAnalysis: (complaintId: string) => void;
  onOpenSharePreview: (title: string, text: string) => void;
}

export default function ComplaintGroupsView({
  complaints,
  groups,
  onSelectForAnalysis,
  onOpenSharePreview,
}: ComplaintGroupsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const complaintMap = new Map(complaints.map((c) => [c.id, c]));

  const handleShareAll = async () => {
    const result = await shareOrCopyContent({
      title: "EduResolve AI — Repeated Complaint Groups",
      text: formatAllGroupsReport(groups),
      url: buildTabUrl("groups"),
    });
    if (result.status === "shared" || result.status === "copied") {
      setCopiedId("ALL");
      setTimeout(() => setCopiedId(null), 2200);
    } else if (result.status === "failed") {
      onOpenSharePreview("All Repeated Complaint Groups", result.fullText);
    }
  };

  const handleShareGroup = async (group: ComplaintGroup) => {
    const result = await shareOrCopyContent({
      title: `EduResolve AI — ${group.title}`,
      text: formatGroupReport(group),
      url: buildTabUrl("groups"),
    });
    if (result.status === "shared" || result.status === "copied") {
      setCopiedId(group.id);
      setTimeout(() => setCopiedId(null), 2200);
    } else if (result.status === "failed") {
      onOpenSharePreview(group.title, result.fullText);
    }
  };

  return (
    <div className="space-y-6">
      {/* Epistemic Guardrail Banner */}
      <div className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <h2 className="text-sm font-bold">
              Pattern Grouping Policy — Correlation Is Not Proven Cause
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              EduResolve AI clusters complaints that share similar symptoms,
              systems, or campus locations. Similar complaints are never claimed
              to share a proven common root cause until administrators complete
              physical, portal, or accounting verification.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleShareAll()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 whitespace-nowrap cursor-pointer"
        >
          {copiedId === "ALL" ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              Copied Groups
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5" />
              Share All Groups
            </>
          )}
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Layers className="mx-auto h-9 w-9 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-navy-900">
            No Repeated Complaint Groups Yet
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Load the demo dataset (C101–C110) or submit similar complaints to see
            repeated pattern clusters.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section
              key={group.id}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-mono font-semibold text-navy-900">
                      {group.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-700">
                      Common Cause: Unverified Pattern
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700">
                      Highest Urgency: {group.highestUrgency}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold text-navy-900">
                    {group.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {group.patternSummary}
                  </p>
                </div>

                <div className="flex flex-wrap shrink-0 items-center gap-3">
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-slate-600">
                    <span>Open: {group.openCount}</span>
                    <span aria-hidden="true">·</span>
                    <span>Investigating: {group.investigatingCount}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700">
                      Resolved: {group.resolvedCount}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleShareGroup(group)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-800 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    {copiedId === group.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" />
                        Share Group
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Linked Complaint Rows */}
              <div className="mt-4">
                <p className="text-xs font-semibold text-slate-500">
                  Linked Complaints ({group.complaintIds.length})
                </p>
                <div className="mt-2 divide-y divide-slate-100">
                  {group.complaintIds.map((id) => {
                    const item = complaintMap.get(id);
                    if (!item) return null;
                    return (
                      <div
                        key={id}
                        className="flex flex-col gap-2 py-3.5 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="space-y-1 flex-1 pr-4">
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-navy-900">
                              {item.id}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700">
                              {item.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                              {item.status === "Resolved" ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                              )}
                              {item.status}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-700">
                            {item.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectForAnalysis(item.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Inspect / Analyse
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Verification Checklist */}
              <div className="mt-4 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold text-navy-900">
                  {group.epistemicNotice}
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-700">
                  {group.recommendedVerificationSteps.map((step, idx) => (
                    <li key={idx}>• {step}</li>
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
