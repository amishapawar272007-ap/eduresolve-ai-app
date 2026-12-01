import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  GitBranch,
  Layers,
  Link2,
  Loader2,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Users,
  Wrench,
  XCircle,
} from "lucide-react";
import type {
  Complaint,
  ComplaintCategory,
  ComplaintGroup,
  FixTrackerRecord,
  GroupIntelligenceReport,
  HypothesisVerificationStatus,
} from "../types/grievance";
import {
  buildLinkedProblemsChain,
  evaluateFixTracker,
  resolveGroupPolicyGap,
  resolveRootCauseType,
  searchComplaintsAndGroups,
} from "../lib/analytics";
import {
  buildTabUrl,
  formatAllGroupsReport,
  formatGroupReport,
  shareOrCopyContent,
} from "../lib/share";

interface ComplaintGroupsViewProps {
  complaints: Complaint[];
  groups: ComplaintGroup[];
  groupReports: Record<string, GroupIntelligenceReport>;
  fixTrackers?: FixTrackerRecord[];
  analyzingGroupId: string | null;
  groupAnalysisError: { groupId: string; message: string } | null;
  onRunGroupAnalysis: (groupId: string) => Promise<void>;
  onVerifyGroupHypothesis: (
    groupId: string,
    index: number,
    verificationStatus: HypothesisVerificationStatus
  ) => Promise<void>;
  onSelectForAnalysis: (complaintId: string) => void;
  onOpenSharePreview: (title: string, text: string) => void;
  onOpenPlaybook: (category: ComplaintCategory) => void;
}

export default function ComplaintGroupsView({
  complaints,
  groups,
  groupReports,
  fixTrackers = [],
  analyzingGroupId,
  groupAnalysisError,
  onRunGroupAnalysis,
  onVerifyGroupHypothesis,
  onSelectForAnalysis,
  onOpenSharePreview,
  onOpenPlaybook,
}: ComplaintGroupsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const complaintMap = new Map(complaints.map((c) => [c.id, c]));

  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return groups;
    return searchComplaintsAndGroups(searchQuery, complaints, groups)
      .matchingGroups;
  }, [searchQuery, complaints, groups]);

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
              Pattern Grouping &amp; AI Group Intelligence — Correlation Is Not
              Proven Cause
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              EduResolve AI clusters repeated symptom complaints and runs 5 Whys
              root-cause analysis, recurrence risk evaluation, and prevention
              planning. Observed facts, unverified hypotheses, and staff-verified
              causes remain strictly separated, and future recurrence is never
              predicted with certainty.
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

      {/* Search by problem across groups */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder='Search groups by problem keyword (e.g., "Wi-Fi", "projector", "stipend", "hostel")...'
            aria-label="Search repeated complaint groups"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-navy-700"
          />
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
          Showing {filteredGroups.length} of {groups.length} groups
        </span>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Layers className="mx-auto h-9 w-9 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-navy-900">
            No Repeated Complaint Groups Yet
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Reset Demo Data or submit similar complaints to see repeated pattern
            clusters.
          </p>
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Search className="mx-auto h-8 w-8 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-navy-900">
            No Groups Match &ldquo;{searchQuery.trim()}&rdquo;
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Try searching another problem keyword such as &ldquo;Wi-Fi&rdquo;,
            &ldquo;projector&rdquo;, &ldquo;geyser&rdquo;, or &ldquo;stipend&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-3 text-xs font-semibold text-navy-700 hover:underline cursor-pointer"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredGroups.map((group) => {
            const aiReport = groupReports[group.id];
            const policyGap = resolveGroupPolicyGap(group, aiReport);
            const members = group.complaintIds
              .map((id) => complaintMap.get(id))
              .filter((c): c is Complaint => Boolean(c));
            const linkedChain =
              aiReport?.linkedProblemsChain ??
              buildLinkedProblemsChain({ kind: "group", group, members });
            const groupTracker = fixTrackers.find(
              (t) => t.groupId === group.id
            );
            const trackerEval = groupTracker
              ? evaluateFixTracker(groupTracker, complaints, groups)
              : null;
            const primaryCategory = group.categories[0] ?? "Other";
            const isRunningThis = analyzingGroupId === group.id;
            const errForThis =
              groupAnalysisError?.groupId === group.id
                ? groupAnalysisError.message
                : null;

            const riskStyle =
              group.repeatRisk === "High"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : group.repeatRisk === "Medium"
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800";

            return (
              <section
                key={group.id}
                className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6"
              >
                <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-start lg:justify-between">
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
                    <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 font-semibold whitespace-nowrap ${riskStyle}`}
                      >
                        Repeat Risk: {group.repeatRisk}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded border border-navy-200 bg-navy-50 px-2 py-0.5 font-semibold text-navy-900 whitespace-nowrap">
                        <Users className="h-3.5 w-3.5 text-navy-700" />
                        Estimated students affected: ~
                        {group.estimatedStudentsAffected} (estimate)
                      </span>
                      {trackerEval && (
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-bold whitespace-nowrap ${
                            trackerEval.status === "failed"
                              ? "border-rose-200 bg-rose-50 text-rose-800"
                              : "border-emerald-200 bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          {trackerEval.label} · Before: {trackerEval.beforeCount}{" "}
                          · After: {trackerEval.afterCount}
                        </span>
                      )}
                      <span className="text-slate-600 font-mono tabular-nums">
                        {group.repeatRiskReason}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-600">
                      {group.patternSummary}
                    </p>
                  </div>

                  <div className="flex flex-wrap shrink-0 items-center gap-2.5">
                    <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums text-slate-600 mr-1">
                      <span>Open: {group.openCount}</span>
                      <span aria-hidden="true">·</span>
                      <span>Inv: {group.investigatingCount}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700">
                        Res: {group.resolvedCount}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenPlaybook(primaryCategory)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <ClipboardList className="h-3.5 w-3.5 text-navy-700" />
                      Playbook
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(analyzingGroupId)}
                      onClick={() => void onRunGroupAnalysis(group.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {isRunningThis ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Analysing Group...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          {aiReport
                            ? "Re-run Group AI"
                            : "Run AI Root-Cause & Prevention"}
                        </>
                      )}
                    </button>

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
                          Share
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Linked Problems Chain (Hypothesis) */}
                {linkedChain && (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/50 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-navy-900">
                        <Link2 className="h-3.5 w-3.5 text-amber-700" />
                        Linked Problems Chain: {linkedChain.chainTitle}
                      </span>
                      <span className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        Hypothesis
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      {linkedChain.steps.map((step, sIdx, arr) => (
                        <React.Fragment key={sIdx}>
                          <span className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-800">
                            {step}
                          </span>
                          {sIdx < arr.length - 1 && (
                            <ArrowRight className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}

                {errForThis && (
                  <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      {errForThis} Showing the standard Policy Gap template and
                      verification checklist below while Gemini AI recovers.
                    </span>
                  </div>
                )}

                {/* Policy Gap Finder Card (always shown per repeated group) */}
                <div className="mt-4 rounded-lg border border-navy-200 bg-navy-50/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-navy-900">
                      <FileText className="h-4 w-4 text-navy-700" />
                      <span>Policy Gap Finder — Suggested Missing Rule / SOP</span>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      {aiReport?.policyGap && !aiReport.policyGap.isFallback
                        ? "Gemini AI Recommendation"
                        : "Baseline SOP Suggestion"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-navy-900">
                    {policyGap.missingRuleOrSop}
                  </p>
                  {policyGap.rationale && (
                    <p className="mt-1 text-xs text-slate-600">
                      {policyGap.rationale}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-700">
                    <span>
                      <strong className="text-navy-900">Owner:</strong>{" "}
                      {policyGap.owner}
                    </span>
                    <span className="font-mono">
                      <strong className="font-sans text-navy-900">
                        Suggested deadline:
                      </strong>{" "}
                      {policyGap.suggestedDeadline}
                    </span>
                  </div>
                </div>

                {/* AI Group Intelligence & Prevention Recommendation Engine */}
                {aiReport && (
                  <div className="mt-5 space-y-5 rounded-xl border border-navy-200 bg-slate-50/70 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                      <div className="flex items-center gap-2 text-navy-900">
                        <Sparkles className="h-4 w-4 text-navy-700" />
                        <h4 className="text-sm font-bold">
                          AI Group Root-Cause, Recurrence &amp; Prevention
                          Intelligence
                        </h4>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        {aiReport.modelUsed || "Gemini AI"} ·{" "}
                        {aiReport.analyzedAt
                          ? new Date(aiReport.analyzedAt).toLocaleString()
                          : ""}
                      </span>
                    </div>

                    {/* Recurrence Risk Intelligence + Observed Facts */}
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="rounded-lg border border-slate-200 bg-white p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-navy-900">
                            Recurrence Risk Intelligence
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-xs font-bold ${
                              aiReport.recurrenceRisk.level === "High"
                                ? "border-rose-200 bg-rose-50 text-rose-800"
                                : aiReport.recurrenceRisk.level === "Medium"
                                  ? "border-amber-200 bg-amber-50 text-amber-800"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
                            }`}
                          >
                            {aiReport.recurrenceRisk.level} Risk
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-slate-700">
                          {aiReport.recurrenceRisk.explanation}
                        </p>
                        <p className="mt-2 rounded bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                          <strong>Epistemic Uncertainty:</strong>{" "}
                          {aiReport.recurrenceRisk.uncertaintyNote}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-white p-4">
                        <p className="text-xs font-bold text-navy-900">
                          Observed Facts Across Group Reports
                        </p>
                        <ul className="mt-2 space-y-1 text-xs text-slate-700">
                          {aiReport.observedFacts.map((f, idx) => (
                            <li key={idx}>• {f}</li>
                          ))}
                        </ul>
                        {aiReport.missingInformation.length > 0 && (
                          <div className="mt-3 border-t border-slate-100 pt-2">
                            <p className="text-[11px] font-bold text-amber-800">
                              Missing Verification Info:
                            </p>
                            <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                              {aiReport.missingInformation.map((m, idx) => (
                                <li key={idx}>• {m}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Group 5 Whys Hypothesis Chain */}
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                          <GitBranch className="h-3.5 w-3.5 text-navy-700" />
                          <span>Group 5 Whys Investigation Chain (Hypotheses)</span>
                        </div>
                        <span className="text-[11px] font-semibold text-amber-700">
                          Every step labeled Hypothesis
                        </span>
                      </div>
                      <div className="mt-3 space-y-2">
                        {aiReport.fiveWhysChain.map((step, idx, arr) => (
                          <div key={idx} className="space-y-1.5">
                            <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                              <span className="font-mono font-bold text-navy-900">
                                {step.stepLabel} [Hypothesis]:
                              </span>{" "}
                              <span className="text-slate-700">
                                {step.statement}
                              </span>
                            </div>
                            {idx < arr.length - 1 && (
                              <div className="flex justify-center text-slate-400">
                                <ArrowDown className="h-3.5 w-3.5" />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Multiple Possible Root Causes with Supporting & Contradictory Evidence */}
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <p className="text-xs font-bold text-navy-900">
                        Multiple Possible Root-Cause Hypotheses (Supporting &amp;
                        Contradictory Evidence)
                      </p>
                      <div className="mt-3 divide-y divide-slate-100">
                        {aiReport.possibleRootCauses.map((rc, idx) => {
                          const vStatus = rc.verificationStatus ?? "Unverified";
                          return (
                            <div
                              key={idx}
                              className="space-y-2.5 py-3 first:pt-0 last:pb-0 text-xs"
                            >
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-amber-700">
                                      Hypothesis {idx + 1} · Type:{" "}
                                      {resolveRootCauseType(rc)} ·{" "}
                                      {rc.confidence} Confidence
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={`font-semibold ${
                                        vStatus === "Verified"
                                          ? "text-emerald-700"
                                          : vStatus === "Rejected"
                                            ? "text-rose-700"
                                            : "text-slate-500"
                                      }`}
                                    >
                                      {vStatus === "Verified"
                                        ? "Staff Verified Cause"
                                        : vStatus}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-sm font-semibold text-navy-900">
                                    {rc.hypothesis}
                                  </p>
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onVerifyGroupHypothesis(
                                        group.id,
                                        idx,
                                        "Verified"
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    Verify
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onVerifyGroupHypothesis(
                                        group.id,
                                        idx,
                                        "Rejected"
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <XCircle className="h-3 w-3" />
                                    Reject
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                <div className="rounded bg-slate-50 p-2.5">
                                  <span className="font-semibold text-emerald-800">
                                    Supporting Evidence:
                                  </span>{" "}
                                  <span className="text-slate-700">
                                    {rc.supportingEvidence}
                                  </span>
                                </div>
                                <div className="rounded bg-slate-50 p-2.5">
                                  <span className="font-semibold text-amber-800">
                                    Contradictory / Gaps:
                                  </span>{" "}
                                  <span className="text-slate-700">
                                    {rc.contradictoryEvidence}
                                  </span>
                                </div>
                                <div className="rounded bg-slate-50 p-2.5">
                                  <span className="font-semibold text-navy-800">
                                    Verification Needed:
                                  </span>{" "}
                                  <span className="text-slate-700">
                                    {rc.verificationNeeded}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 6-Part AI Prevention Recommendation Engine */}
                    <div className="rounded-lg border border-emerald-200 bg-white p-4">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                        <Wrench className="h-3.5 w-3.5 text-emerald-700" />
                        <span>AI Prevention Recommendation Engine</span>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                        <div className="rounded bg-slate-50 p-3">
                          <p className="font-bold text-navy-900">
                            1. Immediate Corrective Action
                          </p>
                          <p className="mt-1 text-slate-700">
                            {aiReport.preventionPlan.immediateCorrectiveAction}
                          </p>
                        </div>
                        <div className="rounded bg-slate-50 p-3">
                          <p className="font-bold text-navy-900">
                            2. Long-Term Preventive Action
                          </p>
                          <p className="mt-1 text-slate-700">
                            {aiReport.preventionPlan.longTermPreventiveAction}
                          </p>
                        </div>
                        <div className="rounded bg-slate-50 p-3">
                          <p className="font-bold text-navy-900">
                            3. Suggested Department &amp; 4. Timeline
                          </p>
                          <p className="mt-1 font-semibold text-navy-800">
                            {
                              aiReport.preventionPlan
                                .suggestedResponsibleDepartment
                            }
                          </p>
                          <p className="mt-0.5 font-mono text-slate-600">
                            Timeline:{" "}
                            {aiReport.preventionPlan.implementationTimeline}
                          </p>
                        </div>
                        <div className="rounded bg-slate-50 p-3">
                          <p className="font-bold text-navy-900">
                            5. Resources Needed &amp; 6. Success Indicators
                          </p>
                          <p className="mt-1 text-slate-700">
                            <strong>Resources:</strong>{" "}
                            {aiReport.preventionPlan.resourcesOrInfoNeeded.join(
                              "; "
                            )}
                          </p>
                          <p className="mt-1 text-emerald-800">
                            <strong>Success KPIs:</strong>{" "}
                            {aiReport.preventionPlan.measurableSuccessIndicators.join(
                              "; "
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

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
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono font-semibold text-navy-900">
                                {item.id}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-slate-700">
                                {item.category}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-navy-800">
                                {item.urgency}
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
            );
          })}
        </div>
      )}
    </div>
  );
}
