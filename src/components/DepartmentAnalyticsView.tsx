import React, { useMemo } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  RotateCcw,
  Star,
} from "lucide-react";
import type { Complaint, ComplaintGroup } from "../types/grievance";
import {
  computeDepartmentPerformance,
  evaluateComplaintSla,
} from "../lib/analytics";

interface DepartmentAnalyticsViewProps {
  complaints: Complaint[];
  groups: ComplaintGroup[];
  onFilterByEscalation?: () => void;
}

export default function DepartmentAnalyticsView({
  complaints,
  groups,
  onFilterByEscalation,
}: DepartmentAnalyticsViewProps) {
  const deptRows = useMemo(
    () => computeDepartmentPerformance(complaints, groups),
    [complaints, groups]
  );

  const slaSummary = useMemo(() => {
    let overdue = 0;
    let needsEscalation = 0;
    let escalated = 0;
    let reopened = 0;
    let verifiedSolved = 0;
    let unverifiedResolved = 0;
    const ratings: number[] = [];

    for (const c of complaints) {
      const sla = evaluateComplaintSla(c);
      if (sla.deadlineStatus === "Overdue") overdue++;
      if (sla.needsEscalation && !c.escalated) needsEscalation++;
      if (c.escalated && c.status !== "Resolved") escalated++;
      if (c.studentFeedback) {
        ratings.push(c.studentFeedback.rating);
        if (c.studentFeedback.reopened || !c.studentFeedback.actuallyResolved) {
          reopened++;
        }
        if (c.status === "Resolved" && c.studentFeedback.actuallyResolved) {
          verifiedSolved++;
        }
      } else if (c.status === "Resolved") {
        unverifiedResolved++;
      }
    }

    const avgRating =
      ratings.length > 0
        ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)
        : "—";

    return {
      overdue,
      needsEscalation,
      escalated,
      reopened,
      verifiedSolved,
      unverifiedResolved,
      ratingCount: ratings.length,
      avgRating,
    };
  }, [complaints]);

  const maxDeptTotal = Math.max(
    1,
    ...deptRows.map((row) => row.totalReceived)
  );

  return (
    <div className="space-y-6">
      {/* Header & Operational SLA Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-navy-700">
              Live Stored Complaint Metrics
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900">
              Department Performance &amp; SLA Analytics
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Calculated directly from stored complaints, resolution timestamps,
              pattern clusters, SLA deadlines, and student feedback checks.
            </p>
          </div>
          {onFilterByEscalation && (slaSummary.overdue > 0 || slaSummary.needsEscalation > 0) && (
            <button
              type="button"
              onClick={onFilterByEscalation}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-800 whitespace-nowrap cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Review {slaSummary.overdue} Overdue / Escalation Queue
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
          <div className="pb-4 sm:pb-0 sm:pr-6">
            <p className="text-xs font-medium text-slate-500">
              Departments Tracked
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold text-navy-900 tabular-nums">
              {deptRows.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Across {complaints.length} stored records
            </p>
          </div>

          <div className="py-4 sm:py-0 sm:px-6">
            <p className="text-xs font-medium text-slate-500">
              Overdue / Needs Escalation
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold text-rose-700 tabular-nums">
              {slaSummary.overdue}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {slaSummary.escalated} currently escalated ·{" "}
              {slaSummary.needsEscalation} unescalated
            </p>
          </div>

          <div className="py-4 sm:py-0 sm:px-6">
            <p className="text-xs font-medium text-slate-500">
              Student-Verified Closures
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
              {slaSummary.verifiedSolved}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {slaSummary.unverifiedResolved} closed without student rating
            </p>
          </div>

          <div className="pt-4 sm:pt-0 sm:pl-6">
            <p className="text-xs font-medium text-slate-500">
              Reopened / Avg Rating
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono text-3xl font-semibold text-amber-700 tabular-nums">
                {slaSummary.reopened}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-navy-900 tabular-nums">
                <Star className="h-3.5 w-3.5 text-amber-500" />
                {slaSummary.avgRating}/5 ({slaSummary.ratingCount})
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Reopened when student reports issue unresolved
            </p>
          </div>
        </div>
      </section>

      {/* Department Volume Comparison Chart (Received vs Resolved vs Unresolved) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-navy-700" />
            <div>
              <h3 className="text-base font-bold text-navy-900">
                Received vs. Resolved &amp; Open Workload by Department
              </h3>
              <p className="text-xs text-slate-500">
                Green = Resolved · Amber = Unresolved (Open/Investigating)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
              Resolved
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
              Unresolved
            </span>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {deptRows.map((row) => {
            const resolvedPct = Math.round(
              (row.resolvedCount / maxDeptTotal) * 100
            );
            const openPct = Math.round(
              (row.unresolvedCount / maxDeptTotal) * 100
            );
            return (
              <div key={row.department} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-navy-900">
                    {row.department}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-600">
                    <span className="text-emerald-700 font-semibold">
                      {row.resolvedCount} resolved
                    </span>
                    <span className="text-amber-700 font-semibold">
                      {row.unresolvedCount} open
                    </span>
                    <span className="text-navy-900 font-bold">
                      {row.totalReceived} total
                    </span>
                  </div>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-sm bg-slate-100">
                  {row.resolvedCount > 0 && (
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${Math.max(resolvedPct, 3)}%` }}
                      title={`${row.resolvedCount} resolved`}
                    />
                  )}
                  {row.unresolvedCount > 0 && (
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${Math.max(openPct, 3)}%` }}
                      title={`${row.unresolvedCount} unresolved`}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Detailed Department Scorecards with Historical Weekly Trend & Recurring Issues */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {deptRows.map((row) => {
          const maxWeek = Math.max(1, ...row.weeklyCounts.map((w) => w.count));
          return (
            <section
              key={row.department}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3.5">
                  <div>
                    <h3 className="text-base font-bold text-navy-900">
                      {row.department}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      Avg resolution: {row.avgResolutionLabel} · Repeat rate:{" "}
                      {row.repeatFrequencyPct}%
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                    {row.overdueCount > 0 && (
                      <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 font-semibold text-rose-800">
                        {row.overdueCount} overdue
                      </span>
                    )}
                    {row.reopenedCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                        <RotateCcw className="h-3 w-3" />
                        {row.reopenedCount} reopened
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-3 text-center">
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Received</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-navy-900 tabular-nums">
                      {row.totalReceived}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Resolved</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-emerald-700 tabular-nums">
                      {row.resolvedCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Unresolved</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-amber-700 tabular-nums">
                      {row.unresolvedCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Repeat %</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-navy-900 tabular-nums">
                      {row.repeatFrequencyPct}%
                    </p>
                  </div>
                </div>

                {/* Recurring Issues */}
                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Department-Wise Recurring Issues
                  </p>
                  {row.topRecurringIssues.length === 0 ? (
                    <p className="mt-1 text-xs text-slate-500">
                      No recurring clusters recorded for this department yet.
                    </p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                      {row.topRecurringIssues.map((issue) => (
                        <li
                          key={issue.title}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate">• {issue.title}</span>
                          <span className="font-mono font-semibold text-navy-900 shrink-0 tabular-nums">
                            {issue.count} reports
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Historical Weekly Trend Sparkbars */}
              <div className="mt-5 border-t border-slate-100 pt-3.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Clock className="h-3 w-3" />
                    Historical Weekly Volume
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    {row.studentVerifiedCount} student-verified
                  </span>
                </div>
                <div className="mt-2.5 flex items-end gap-2 h-14">
                  {row.weeklyCounts.map((wk) => {
                    const heightPct =
                      wk.count === 0
                        ? 8
                        : Math.max(18, Math.round((wk.count / maxWeek) * 100));
                    return (
                      <div
                        key={wk.label}
                        className="flex flex-1 flex-col items-center gap-1 min-w-0"
                      >
                        <span className="font-mono text-[10px] font-semibold text-navy-900 tabular-nums">
                          {wk.count}
                        </span>
                        <div className="flex w-full items-end justify-center h-7">
                          <div
                            className={`w-full max-w-[28px] rounded-t-xs ${
                              wk.count > 0 ? "bg-navy-700" : "bg-slate-200"
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="truncate text-[9px] font-mono text-slate-500">
                          {wk.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
