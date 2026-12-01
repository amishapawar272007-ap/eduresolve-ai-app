import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Download,
  FileText,
  Loader2,
  Printer,
  Share2,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  COMPLAINT_STATUSES,
  type AuditReport,
  type Complaint,
  type ComplaintCategory,
  type ComplaintGroup,
  type ComplaintStatus,
  type FixTrackerRecord,
  type GroupIntelligenceReport,
} from "../types/grievance";
import {
  buildTabUrl,
  downloadTextFile,
  formatComplaintsCsv,
  formatPreventionAndAuditReport,
  formatRecommendationsCsv,
  shareOrCopyContent,
} from "../lib/share";
import {
  computeDepartmentPerformance,
  computeRootCauseTypeBreakdown,
  evaluateComplaintSla,
  evaluateFixTracker,
  resolveDepartmentLabel,
  resolveGroupPolicyGap,
} from "../lib/analytics";

interface PreventionInsightsViewProps {
  complaints: Complaint[];
  groups: ComplaintGroup[];
  groupReports?: Record<string, GroupIntelligenceReport>;
  fixTrackers: FixTrackerRecord[];
  authHeaders?: Record<string, string>;
  onMarkFixDone: (payload: {
    groupId: string;
    groupTitle: string;
    actionTitle: string;
    markedDoneAt?: string;
    keywords?: string[];
  }) => Promise<void>;
  onUpdateStatus: (
    id: string,
    status: ComplaintStatus,
    adminNotes?: string
  ) => Promise<void>;
  onSelectForAnalysis: (id: string) => void;
  onOpenSharePreview: (title: string, text: string) => void;
  onOpenPlaybook: (category: ComplaintCategory) => void;
}

const PREVENTIVE_WORKFLOW_GROUP_MAP: Record<
  string,
  { groupId: string; keywords: string[] }
> = {
  scholarship: {
    groupId: "GRP-SCHOLARSHIP",
    keywords: ["scholarship", "renewal", "attendance", "portal"],
  },
  payment: {
    groupId: "GRP-EXAM-FEE",
    keywords: ["504", "gateway", "fee", "receipt", "debited", "transaction"],
  },
  projector: {
    groupId: "GRP-PROJECTOR-AV",
    keywords: ["projector", "hdmi", "lh-204", "flicker", "shutdown"],
  },
};

export default function PreventionInsightsView({
  complaints,
  groups,
  groupReports = {},
  fixTrackers,
  authHeaders = {},
  onMarkFixDone,
  onUpdateStatus,
  onSelectForAnalysis,
  onOpenSharePreview,
  onOpenPlaybook,
}: PreventionInsightsViewProps) {
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [markingFixKey, setMarkingFixKey] = useState<string | null>(null);
  const [fixDateDraft, setFixDateDraft] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [reportShared, setReportShared] = useState(false);

  const deptPerf = useMemo(
    () => computeDepartmentPerformance(complaints, groups),
    [complaints, groups]
  );

  const causeTypeBreakdown = useMemo(
    () => computeRootCauseTypeBreakdown(complaints, groupReports),
    [complaints, groupReports]
  );

  const maxTypeCount = Math.max(
    1,
    ...causeTypeBreakdown.counts.map((item) => item.count)
  );

  const investigationQueue = complaints.filter(
    (c) => c.status !== "Resolved"
  );

  const analyzedPreventions = complaints.filter((c) =>
    Boolean(c.aiAnalysis?.longTermPreventionStrategy)
  );

  const evaluatedFixes = useMemo(
    () =>
      fixTrackers.map((tracker) => ({
        tracker,
        evaluation: evaluateFixTracker(tracker, complaints, groups),
      })),
    [fixTrackers, complaints, groups]
  );

  const handleMarkFixAction = async (
    key: string,
    payload: {
      groupId: string;
      groupTitle: string;
      actionTitle: string;
      keywords?: string[];
    }
  ) => {
    setMarkingFixKey(key);
    try {
      const markedDoneAt = fixDateDraft
        ? new Date(`${fixDateDraft}T23:59:59.000Z`).toISOString()
        : undefined;
      await onMarkFixDone({ ...payload, markedDoneAt });
    } finally {
      setMarkingFixKey(null);
    }
  };

  const handleShareInsights = async () => {
    const result = await shareOrCopyContent({
      title: "EduResolve AI — Prevention & Audit Report",
      text: formatPreventionAndAuditReport(complaints, groups, auditReport),
      url: buildTabUrl("insights"),
    });
    if (result.status === "shared" || result.status === "copied") {
      setReportShared(true);
      setTimeout(() => setReportShared(false), 2200);
    } else if (result.status === "failed") {
      onOpenSharePreview("Prevention & Audit Report", result.fullText);
    }
  };

  const handleDownloadInsights = () => {
    downloadTextFile(
      `eduresolve-prevention-audit-${new Date().toISOString().slice(0, 10)}.txt`,
      formatPreventionAndAuditReport(complaints, groups, auditReport)
    );
  };

  const handleDownloadComplaintsCsv = () => {
    const csv = formatComplaintsCsv(
      complaints,
      evaluateComplaintSla,
      resolveDepartmentLabel
    );
    downloadTextFile(
      `eduresolve-complaints-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      "text/csv;charset=utf-8"
    );
  };

  const handleDownloadRecommendationsCsv = () => {
    const csv = formatRecommendationsCsv(complaints, groups, groupReports);
    downloadTextFile(
      `eduresolve-prevention-recommendations-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`,
      csv,
      "text/csv;charset=utf-8"
    );
  };

  const runAudit = async () => {
    setIsAuditing(true);
    setAuditError(null);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { ...authHeaders },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Audit failed.");
      }
      setAuditReport(data.report);
    } catch (err: unknown) {
      setAuditError(
        err instanceof Error ? err.message : "Failed to run AI Audit."
      );
    } finally {
      setIsAuditing(false);
    }
  };

  const handleSaveStatus = async (id: string, status: ComplaintStatus) => {
    setSavingId(id);
    try {
      const current = complaints.find((c) => c.id === id);
      const note = notesDraft[id] ?? current?.adminNotes;
      await onUpdateStatus(id, status, note);
    } finally {
      setSavingId(null);
    }
  };

  const handlePrintReport = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  return (
    <div className="space-y-6">
      {/* Clean Print / Save as PDF Summary (only visible in print output) */}
      <div className="hidden print:block space-y-6 text-slate-900">
        <div className="border-b border-slate-300 pb-4">
          <p className="text-xs font-semibold text-slate-600">
            EduResolve AI — Prevention &amp; Root-Cause Intelligence Summary
          </p>
          <h1 className="mt-1 text-2xl font-bold text-navy-900">
            Campus Grievance Groups, Hypotheses &amp; Preventive Actions
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Generated: {new Date().toLocaleString()} · Total Complaints:{" "}
            {complaints.length} · Repeated Groups: {groups.length}
          </p>
          <p className="mt-2 text-xs font-medium text-amber-800">
            Policy Notice: AI suggests, staff verify. All listed root causes are
            unverified hypotheses until confirmed through institutional inspection.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold text-navy-900">
            1. Repeated Complaint Groups &amp; AI Prevention Plans (
            {groups.length})
          </h2>
          <div className="mt-2 space-y-3">
            {groups.map((g) => {
              const aiRep = groupReports[g.id];
              return (
                <div
                  key={g.id}
                  className="border-b border-slate-200 pb-3 text-xs leading-relaxed"
                >
                  <p className="font-bold text-navy-900">
                    {g.title} ({g.id}) — Repeat Risk:{" "}
                    {aiRep?.recurrenceRisk.level ?? g.repeatRisk} (
                    {g.repeatRiskReason})
                  </p>
                  <p className="mt-0.5 text-slate-700">{g.patternSummary}</p>
                  <p className="mt-0.5 font-mono text-slate-600">
                    Linked IDs: {g.complaintIds.join(", ")} · Open: {g.openCount}{" "}
                    · Investigating: {g.investigatingCount} · Resolved:{" "}
                    {g.resolvedCount}
                  </p>
                  {aiRep && (
                    <div className="mt-1 space-y-0.5 pl-3 text-slate-700">
                      <p>
                        Immediate Action:{" "}
                        {aiRep.preventionPlan.immediateCorrectiveAction}
                      </p>
                      <p>
                        Long-Term Prevention:{" "}
                        {aiRep.preventionPlan.longTermPreventiveAction} (
                        {aiRep.preventionPlan.suggestedResponsibleDepartment} ·{" "}
                        {aiRep.preventionPlan.implementationTimeline})
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="text-base font-bold text-navy-900">
            1b. Root-Cause Hypothesis Type Breakdown &amp; Policy Gaps
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-800">
            {causeTypeBreakdown.oneLineSummary} (All causes remain hypotheses
            until verified by staff.)
          </p>
          <p className="mt-1 font-mono text-xs text-slate-600">
            {causeTypeBreakdown.counts
              .map((c) => `${c.type}: ${c.count} (${c.pct}%)`)
              .join(" · ")}
          </p>
          <div className="mt-2 space-y-1.5 text-xs text-slate-700">
            {groups.map((g) => {
              const gap = resolveGroupPolicyGap(g, groupReports[g.id]);
              return (
                <p key={g.id}>
                  <strong>Policy Gap ({g.title}):</strong>{" "}
                  {gap.missingRuleOrSop} — Owner: {gap.owner} · Suggested
                  deadline: {gap.suggestedDeadline}
                </p>
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="text-base font-bold text-navy-900">
            1c. Department Performance Summary ({deptPerf.length} offices)
          </h2>
          <div className="mt-2 space-y-1 text-xs text-slate-700">
            {deptPerf.map((d) => (
              <p key={d.department}>
                <strong>{d.department}:</strong> {d.totalReceived} received ·{" "}
                {d.resolvedCount} resolved · {d.unresolvedCount} open · Avg{" "}
                {d.avgResolutionLabel} · Repeat {d.repeatFrequencyPct}% ·{" "}
                {d.overdueCount} overdue
              </p>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-base font-bold text-navy-900">
            2. Root-Cause Hypotheses &amp; Recommended Actions (AI-Assisted)
          </h2>
          <div className="mt-2 space-y-3">
            {complaints
              .filter((c) => Boolean(c.aiAnalysis))
              .slice(0, 12)
              .map((c) => (
                <div
                  key={c.id}
                  className="border-b border-slate-200 pb-3 text-xs leading-relaxed"
                >
                  <p className="font-bold text-navy-900">
                    {c.id} ({c.category} · {c.status}) — Dept:{" "}
                    {c.aiAnalysis!.suggestedResponsibleDepartment}
                  </p>
                  <p className="mt-0.5 text-slate-700">
                    Summary: {c.aiAnalysis!.summary}
                  </p>
                  <ul className="mt-1 space-y-0.5 pl-4 text-slate-700">
                    {c.aiAnalysis!.possibleRootCauses.map((rc, i) => (
                      <li key={i}>
                        • Hypothesis ({rc.confidence ?? "Low"} confidence ·{" "}
                        {rc.verificationStatus ?? "Unverified"}):{" "}
                        {rc.hypothesis}
                      </li>
                    ))}
                  </ul>
                  {c.aiAnalysis!.fiveWhysChain &&
                    c.aiAnalysis!.fiveWhysChain.length > 0 && (
                      <p className="mt-1 text-slate-700">
                        5 Whys Chain (Hypotheses):{" "}
                        {c
                          .aiAnalysis!.fiveWhysChain.slice(0, 4)
                          .map(
                            (s) => `${s.stepLabel} [Hypothesis]: ${s.statement}`
                          )
                          .join(" → ")}
                      </p>
                    )}
                  <p className="mt-1 text-slate-800">
                    Immediate Action: {c.aiAnalysis!.recommendedImmediateAction}
                  </p>
                  <p className="mt-0.5 text-slate-800">
                    Long-Term Prevention:{" "}
                    {c.aiAnalysis!.longTermPreventionStrategy}
                  </p>
                </div>
              ))}
          </div>
        </div>

        <div>
          <h2 className="text-base font-bold text-navy-900">
            3. Fix Tracker (Recurrence Check — {evaluatedFixes.length})
          </h2>
          <div className="mt-2 space-y-2">
            {evaluatedFixes.map(({ tracker, evaluation }) => (
              <div
                key={tracker.id}
                className="border-b border-slate-200 pb-2 text-xs"
              >
                <p className="font-bold text-navy-900">
                  {tracker.actionTitle} ({tracker.groupTitle}) —{" "}
                  {evaluation.label}
                </p>
                <p className="text-slate-600">
                  Marked Done:{" "}
                  {new Date(tracker.markedDoneAt).toLocaleDateString()} ·{" "}
                  {evaluation.reason}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Action Bar for Prevention, Reports & Exports */}
      <div className="print:hidden flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-navy-900">
            Reports, Prevention Insights &amp; Independent AI Audit
          </h2>
          <p className="text-xs text-slate-500">
            Export complaints and root-cause prevention plans as CSV, print PDF
            summaries, monitor fixed clusters, and run 7-point AI audits
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrintReport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save as PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadComplaintsCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-900 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Complaints CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadRecommendationsCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-900 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Prevention CSV
          </button>
          <button
            type="button"
            onClick={() => void handleShareInsights()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-800 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            {reportShared ? (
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
          <button
            type="button"
            onClick={handleDownloadInsights}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Summary (.txt)
          </button>
        </div>
      </div>

      {/* Root-Cause Hypothesis Type Chart + Policy Gap Finder */}
      <div className="print:hidden grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2 text-navy-900">
                <BarChart3 className="h-4 w-4 text-navy-700" />
                <div>
                  <h3 className="text-base font-bold">
                    Root-Cause Hypothesis Types
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Process, People, Technology &amp; Policy classification
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                {causeTypeBreakdown.totalHypotheses} hypotheses
              </span>
            </div>

            <div className="mt-4 space-y-3.5">
              {causeTypeBreakdown.counts.map((item) => {
                const barWidth =
                  item.count === 0
                    ? 0
                    : Math.max(Math.round((item.count / maxTypeCount) * 100), 6);
                const barColor =
                  item.type === "Process"
                    ? "bg-navy-900"
                    : item.type === "Technology"
                      ? "bg-sky-700"
                      : item.type === "Policy"
                        ? "bg-amber-600"
                        : "bg-slate-600";
                return (
                  <div key={item.type} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-navy-900">
                        {item.type}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {item.count}{" "}
                        <span className="text-slate-400">({item.pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                      <div
                        className={`h-full rounded-sm transition-all duration-300 ${barColor}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-navy-900">
            {causeTypeBreakdown.oneLineSummary}
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2 text-navy-900">
              <FileText className="h-4 w-4 text-navy-700" />
              <div>
                <h3 className="text-base font-bold">Policy Gap Finder</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Suggested missing rules or SOPs for each repeated complaint
                  group
                </p>
              </div>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
              {groups.length} groups
            </span>
          </div>

          {groups.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No repeated complaint groups detected yet.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {groups.map((g) => {
                const gap = resolveGroupPolicyGap(g, groupReports[g.id]);
                return (
                  <div
                    key={g.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-bold text-navy-900 line-clamp-1">
                        {g.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {g.id}
                      </span>
                    </div>
                    <p className="leading-relaxed text-slate-700">
                      {gap.missingRuleOrSop}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                      <span>
                        <strong className="text-navy-900">Owner:</strong>{" "}
                        {gap.owner}
                      </span>
                      <span className="font-mono font-semibold text-navy-800">
                        {gap.suggestedDeadline}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Fix Tracker (Recurrence Check) */}
      <section className="print:hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-navy-900">
              <Activity className="h-4 w-4 text-navy-700" />
              <h3 className="text-base font-bold">
                Fix Tracker (Recurrence Check)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Mark a group&apos;s prevention action &ldquo;Done&rdquo; with a date — shows green &ldquo;Fix holding&rdquo; if no new matching complaints arrive, or red &ldquo;Repeat detected after fix&rdquo; if one does
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span className="font-medium">Action Date:</span>
              <input
                type="date"
                aria-label="Prevention action completion date"
                value={fixDateDraft}
                onChange={(e) => setFixDateDraft(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono text-slate-900"
              />
            </label>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {evaluatedFixes.length} tracked
            </span>
          </div>
        </div>

        <div className="mt-3 divide-y divide-slate-100">
          {evaluatedFixes.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">
              No prevention actions marked Done yet. Use &ldquo;Mark Fix
              Done&rdquo; below to start recurrence monitoring.
            </p>
          ) : (
            evaluatedFixes.map(({ tracker, evaluation }) => (
              <div
                key={tracker.id}
                className="flex flex-col gap-2 py-3.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-navy-900">
                      {tracker.actionTitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500">{tracker.groupTitle}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Marked Done:{" "}
                    <span className="font-mono">
                      {new Date(tracker.markedDoneAt).toLocaleDateString()}
                    </span>{" "}
                    · Before fix:{" "}
                    <span className="font-mono font-semibold text-navy-900">
                      {evaluation.beforeCount}
                    </span>{" "}
                    · After fix:{" "}
                    <span
                      className={`font-mono font-semibold ${
                        evaluation.afterCount > 0
                          ? "text-rose-700"
                          : "text-emerald-700"
                      }`}
                    >
                      {evaluation.afterCount}
                    </span>{" "}
                    · {evaluation.reason}
                  </p>
                </div>

                <div className="shrink-0">
                  {evaluation.status === "failed" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800 whitespace-nowrap">
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                      Repeat detected after fix
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 whitespace-nowrap">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Fix holding
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Recurring Problems & Preventive Actions */}
      <div className="print:hidden grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2 text-navy-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <h3 className="text-base font-bold">Recurring Campus Problems</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Active pattern clusters ranked by unresolved report volume, with before/after fix tracking
          </p>

          <div className="mt-4 divide-y divide-slate-100">
            {groups.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">
                No recurring clusters detected.
              </p>
            ) : (
              groups.map((g) => {
                const key = `grp-${g.id}`;
                const existing = evaluatedFixes.find(
                  (f) => f.tracker.groupId === g.id
                );
                const primaryCategory = g.categories[0] ?? "Other";
                return (
                  <div key={g.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="text-sm font-semibold text-navy-900">
                        {g.title}
                      </h4>
                      <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums shrink-0">
                        {g.openCount + g.investigatingCount} unresolved
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {g.patternSummary}
                    </p>
                    {existing && (
                      <p className="mt-1.5 font-mono text-[11px] text-slate-600">
                        Before fix: {existing.evaluation.beforeCount} · After fix:{" "}
                        {existing.evaluation.afterCount} ·{" "}
                        <span
                          className={
                            existing.evaluation.status === "failed"
                              ? "font-bold text-rose-700"
                              : "font-bold text-emerald-700"
                          }
                        >
                          {existing.evaluation.label}
                        </span>
                      </p>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-xs text-navy-700">
                        IDs: {g.complaintIds.join(", ")}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenPlaybook(primaryCategory)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          <ClipboardList className="h-3.5 w-3.5 text-navy-700" />
                          Playbook
                        </button>
                        <button
                          type="button"
                          disabled={markingFixKey === key}
                          onClick={() =>
                            void handleMarkFixAction(key, {
                              groupId: g.id,
                              groupTitle: g.title,
                              actionTitle: `Verified fix for ${g.title}`,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-navy-800 transition hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          {markingFixKey === key
                            ? "Saving..."
                            : existing
                              ? "Update Fix Date"
                              : "Done (Mark Fix)"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-navy-900">
            <Wrench className="h-4 w-4 text-navy-700" />
            <h3 className="text-base font-bold">
              Suggested Preventive Actions
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Institutional safeguards and live AI-generated prevention strategies
          </p>

          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {analyzedPreventions.length > 0 && (
              <div className="pb-4 space-y-3">
                <p className="text-xs font-semibold text-navy-700">
                  From Gemini AI Analyses ({analyzedPreventions.length})
                </p>
                {analyzedPreventions.slice(0, 4).map((c) => (
                  <div key={c.id} className="text-xs">
                    <button
                      type="button"
                      onClick={() => onSelectForAnalysis(c.id)}
                      className="font-mono font-semibold text-navy-900 hover:underline cursor-pointer"
                    >
                      {c.id}
                    </button>{" "}
                    <span className="text-slate-500">({c.category}):</span>{" "}
                    <span className="text-slate-700">
                      {c.aiAnalysis!.longTermPreventionStrategy}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className={analyzedPreventions.length > 0 ? "py-4" : "pb-4"}>
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold text-navy-900">
                  01. Scholarship Verification &amp; Transparency Workflow
                </h4>
                <button
                  type="button"
                  disabled={markingFixKey === "act-scholarship"}
                  onClick={() =>
                    void handleMarkFixAction("act-scholarship", {
                      groupId: PREVENTIVE_WORKFLOW_GROUP_MAP.scholarship.groupId,
                      groupTitle: "Scholarship Verification & Desk Bottlenecks",
                      actionTitle:
                        "Scholarship Verification & Transparency Workflow",
                      keywords:
                        PREVENTIVE_WORKFLOW_GROUP_MAP.scholarship.keywords,
                    })
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-navy-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {markingFixKey === "act-scholarship" ? "Saving..." : "Done"}
                </button>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Issue digital acknowledgment receipts at counter intake, publish
                standardized attendance upload templates, and add staggered
                scholarship desk hours outside lab slots.
              </p>
            </div>

            <div className="py-4">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold text-navy-900">
                  02. Automated Payment Gateway Reconciliation
                </h4>
                <button
                  type="button"
                  disabled={markingFixKey === "act-payment"}
                  onClick={() =>
                    void handleMarkFixAction("act-payment", {
                      groupId: PREVENTIVE_WORKFLOW_GROUP_MAP.payment.groupId,
                      groupTitle: "Exam & Fee Portal Payment Gateway Timeouts",
                      actionTitle:
                        "Automated Payment Gateway Reconciliation",
                      keywords: PREVENTIVE_WORKFLOW_GROUP_MAP.payment.keywords,
                    })
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-navy-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {markingFixKey === "act-payment" ? "Saving..." : "Done"}
                </button>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Implement webhook retry and settlement reconciliation jobs for
                HTTP 504 timeouts and generate an automatic support ticket ID
                whenever a debit lacks a matching ERP receipt.
              </p>
            </div>

            <div className="pt-4">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold text-navy-900">
                  03. Preventive Classroom AV Maintenance
                </h4>
                <button
                  type="button"
                  disabled={markingFixKey === "act-projector"}
                  onClick={() =>
                    void handleMarkFixAction("act-projector", {
                      groupId: PREVENTIVE_WORKFLOW_GROUP_MAP.projector.groupId,
                      groupTitle: "Lecture Hall LH-204 Projector & AV Failures",
                      actionTitle: "Preventive Classroom AV Maintenance",
                      keywords:
                        PREVENTIVE_WORKFLOW_GROUP_MAP.projector.keywords,
                    })
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-navy-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {markingFixKey === "act-projector" ? "Saving..." : "Done"}
                </button>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Run pre-semester projector thermal filter cleaning, lamp-hour
                checks, wall-plate HDMI reinforcement, and QR-code room fault
                reporting.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Issues Needing Investigation */}
      <section className="print:hidden rounded-xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h3 className="text-base font-bold text-navy-900">
            Issues Needing Investigation ({investigationQueue.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Staff can record verified inspection findings and update grievance
            status
          </p>
        </div>

        <div className="mt-2 divide-y divide-slate-100">
          {investigationQueue.length === 0 ? (
            <p className="py-6 text-sm text-emerald-700">
              All currently logged grievances are marked Resolved.
            </p>
          ) : (
            investigationQueue.map((c) => (
              <div key={c.id} className="py-4 first:pt-2 last:pb-0">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-navy-900">
                        {c.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">
                        {c.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{c.urgency} Urgency</span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onSelectForAnalysis(c.id)}
                        className="inline-flex items-center gap-1 font-semibold text-navy-700 hover:underline cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        AI View
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      {c.description}
                    </p>
                    <input
                      type="text"
                      value={notesDraft[c.id] ?? c.adminNotes ?? ""}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({
                          ...prev,
                          [c.id]: e.target.value,
                        }))
                      }
                      placeholder="Add verified investigation notes (optional)..."
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-navy-700"
                    />
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      aria-label={`Status for ${c.id}`}
                      value={c.status}
                      disabled={savingId === c.id}
                      onChange={(e) =>
                        void handleSaveStatus(
                          c.id,
                          e.target.value as ComplaintStatus
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                    >
                      {COMPLAINT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() => void handleSaveStatus(c.id, c.status)}
                      className="rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {savingId === c.id ? "Saving..." : "Save Note"}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* AI Audit Section */}
      <section className="print:hidden rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-navy-900">
              <ClipboardCheck className="h-5 w-5 text-navy-700" />
              <h3 className="text-base font-bold">
                Independent AI Auditor (7-Point Safety &amp; Integrity Check)
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Checks for incorrect grouping, unsupported root-cause claims,
              invented evidence, inconsistent statistics, unsafe promises,
              privacy leaks, and unverified resolution closures.
            </p>
          </div>

          <button
            type="button"
            disabled={isAuditing}
            onClick={() => void runAudit()}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {isAuditing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Auditing...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                Run AI Audit Check
              </>
            )}
          </button>
        </div>

        {auditError && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            The AI audit assistant is taking a quick break right now. Please
            try again in a few seconds.
          </div>
        )}

        {!auditReport && !isAuditing && (
          <div className="mt-4 py-6 text-center text-xs text-slate-500">
            Click &ldquo;Run AI Audit Check&rdquo; to verify epistemic safety
            across stored AI analyses and pattern groups.
          </div>
        )}

        {auditReport && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-500">
                    Audit Status:
                  </span>
                  <span
                    className={`font-bold ${
                      auditReport.overallStatus === "Verified Safe"
                        ? "text-emerald-700"
                        : auditReport.overallStatus === "Needs Review"
                          ? "text-amber-700"
                          : "text-rose-700"
                    }`}
                  >
                    {auditReport.overallStatus}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-700">
                  {auditReport.summary}
                </p>
              </div>
              <div className="font-mono text-xs text-slate-500 tabular-nums sm:text-right">
                <p>Analyses: {auditReport.checkedAnalysesCount}</p>
                <p>Groups: {auditReport.checkedGroupsCount}</p>
                <p>
                  Reviewer:{" "}
                  {auditReport.aiReviewIncluded
                    ? "Gemini + Rules"
                    : "Deterministic Rules"}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {auditReport.findings.map((f, idx) => (
                <div key={idx} className="py-3.5 text-xs first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {f.severity === "Pass" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <AlertTriangle
                          className={`h-4 w-4 ${
                            f.severity === "Critical"
                              ? "text-rose-600"
                              : "text-amber-600"
                          }`}
                        />
                      )}
                      <span className="font-semibold text-navy-900">
                        {f.checkType}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-slate-700">
                        {f.targetId}
                      </span>
                    </div>
                    <span
                      className={`font-semibold ${
                        f.severity === "Pass"
                          ? "text-emerald-700"
                          : f.severity === "Warning"
                            ? "text-amber-700"
                            : "text-rose-700"
                      }`}
                    >
                      {f.severity}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-700">{f.finding}</p>
                  <p className="mt-1 font-medium text-navy-900">
                    Recommendation: {f.recommendation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
