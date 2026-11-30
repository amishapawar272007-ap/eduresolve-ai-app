import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Search,
  Share2,
  Sparkles,
} from "lucide-react";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  type Complaint,
  type ComplaintCategory,
  type ComplaintGroup,
  type ComplaintStatus,
} from "../types/grievance";
import {
  buildTabUrl,
  formatWorkspaceSummary,
  needsVerificationCheck,
  shareOrCopyContent,
} from "../lib/share";

interface DashboardViewProps {
  complaints: Complaint[];
  groups: ComplaintGroup[];
  onNavigate: (
    tab: "dashboard" | "submit" | "analysis" | "groups" | "insights"
  ) => void;
  onSelectForAnalysis: (complaintId: string) => void;
  onLoadDemo: () => void;
  isResetting: boolean;
  onOpenSharePreview: (title: string, text: string) => void;
}

const CATEGORY_BAR_COLOR: Record<ComplaintCategory, string> = {
  Scholarship: "bg-navy-800",
  Fees: "bg-navy-600",
  Examination: "bg-sky-700",
  Infrastructure: "bg-slate-600",
  Faculty: "bg-slate-500",
  Other: "bg-slate-400",
};

function formatAverageResolutionTime(complaints: Complaint[]): {
  value: string;
  sublabel: string;
} {
  const durationsHours: number[] = [];
  for (const c of complaints) {
    if (c.status === "Resolved" && c.resolvedAt) {
      const start = new Date(c.createdAt).getTime();
      const end = new Date(c.resolvedAt).getTime();
      if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
        durationsHours.push((end - start) / (1000 * 60 * 60));
      }
    }
  }

  if (durationsHours.length === 0) {
    return { value: "—", sublabel: "No timestamped closures yet" };
  }

  const avgHours =
    durationsHours.reduce((sum, h) => sum + h, 0) / durationsHours.length;
  if (avgHours < 24) {
    return {
      value: `${avgHours.toFixed(1)} hrs`,
      sublabel: `Across ${durationsHours.length} resolved cases`,
    };
  }
  const avgDays = avgHours / 24;
  return {
    value: `${avgDays.toFixed(1)} days`,
    sublabel: `Across ${durationsHours.length} resolved cases`,
  };
}

export default function DashboardView({
  complaints,
  groups,
  onNavigate,
  onSelectForAnalysis,
  onLoadDemo,
  isResetting,
  onOpenSharePreview,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | ComplaintStatus>(
    "All"
  );
  const [categoryFilter, setCategoryFilter] = useState<
    "All" | ComplaintCategory
  >("All");
  const [shareCopied, setShareCopied] = useState(false);

  const handleShareOverview = async () => {
    const result = await shareOrCopyContent({
      title: "EduResolve AI — Campus Grievance Overview",
      text: formatWorkspaceSummary(complaints, groups),
      url: buildTabUrl("dashboard"),
    });
    if (result.status === "shared" || result.status === "copied") {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2200);
    } else if (result.status === "failed") {
      onOpenSharePreview("Campus Grievance Overview", result.fullText);
    }
  };

  const totalCount = complaints.length;
  const openCount = complaints.filter(
    (c) => c.status === "Open" || c.status === "Investigating"
  ).length;
  const resolvedCount = complaints.filter(
    (c) => c.status === "Resolved"
  ).length;
  const analyzedCount = complaints.filter((c) => Boolean(c.aiAnalysis)).length;
  const repeatedGroupsCount = groups.length;

  const avgResolution = useMemo(
    () => formatAverageResolutionTime(complaints),
    [complaints]
  );

  const repeatedComplaintIds = useMemo(() => {
    const ids = new Set<string>();
    for (const g of groups) {
      for (const id of g.complaintIds) ids.add(id);
    }
    return ids;
  }, [groups]);

  const repeatComplaintPct =
    totalCount > 0
      ? Math.round((repeatedComplaintIds.size / totalCount) * 100)
      : 0;

  const topRecurringGroup = useMemo(() => {
    if (groups.length === 0) return null;
    return [...groups].sort(
      (a, b) => b.complaintIds.length - a.complaintIds.length
    )[0];
  }, [groups]);

  const categoryCounts = useMemo(
    () =>
      COMPLAINT_CATEGORIES.map((category) => ({
        category,
        count: complaints.filter((c) => c.category === category).length,
      })),
    [complaints]
  );

  const maxCategoryCount = Math.max(
    1,
    ...categoryCounts.map((item) => item.count)
  );

  const filteredComplaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...complaints]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .filter((c) => {
        if (statusFilter !== "All" && c.status !== statusFilter) return false;
        if (categoryFilter !== "All" && c.category !== categoryFilter)
          return false;
        if (
          q &&
          !c.id.toLowerCase().includes(q) &&
          !c.description.toLowerCase().includes(q) &&
          !c.category.toLowerCase().includes(q) &&
          !(c.studentName ?? "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [complaints, searchQuery, statusFilter, categoryFilter]);

  const statusTextClass = (status: ComplaintStatus) => {
    if (status === "Resolved") return "text-emerald-700";
    if (status === "Investigating") return "text-navy-700";
    return "text-amber-700";
  };

  const urgencyTextClass = (urgency: Complaint["urgency"]) => {
    if (urgency === "High") return "text-rose-700";
    if (urgency === "Medium") return "text-amber-700";
    return "text-slate-600";
  };

  return (
    <div className="space-y-6">
      {/* Intro Header & Core KPI Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-navy-700">
              Campus Grievance Intelligence
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 text-balance">
              Grievance Operations &amp; Pattern Overview
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Track student submissions, spot recurring symptom clusters,
              generate evidence-grounded root-cause hypotheses with Gemini AI,
              and plan preventive campus workflows.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void handleShareOverview()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {shareCopied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4" />
                  Share Overview
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              disabled={isResetting}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isResetting ? "Resetting..." : "Reset Demo Data"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("submit")}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Submit Complaint
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Unified 4-Column KPI Strip */}
        <div className="mt-6 grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 pt-5 sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
          <div className="pb-4 sm:pb-0 sm:pr-6">
            <p className="text-xs font-medium text-slate-500">
              Total Complaints
            </p>
            <p className="mt-1.5 font-mono text-3xl font-semibold text-navy-900 tabular-nums">
              {totalCount}
            </p>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {analyzedCount} AI-analysed
            </p>
          </div>

          <div className="py-4 sm:py-0 sm:px-6">
            <p className="text-xs font-medium text-slate-500">
              Active Unresolved
            </p>
            <p className="mt-1.5 font-mono text-3xl font-semibold text-amber-700 tabular-nums">
              {openCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Open &amp; investigating
            </p>
          </div>

          <div className="py-4 sm:py-0 sm:px-6">
            <p className="text-xs font-medium text-slate-500">Resolved</p>
            <p className="mt-1.5 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
              {resolvedCount}
            </p>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {totalCount > 0
                ? `${Math.round((resolvedCount / totalCount) * 100)}% resolution rate`
                : "0% resolution rate"}
            </p>
          </div>

          <div className="pt-4 sm:pt-0 sm:pl-6">
            <p className="text-xs font-medium text-slate-500">
              Repeated Pattern Groups
            </p>
            <p className="mt-1.5 font-mono text-3xl font-semibold text-navy-900 tabular-nums">
              {repeatedGroupsCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Symptom clusters detected
            </p>
          </div>
        </div>
      </section>

      {/* Secondary Operational Intelligence Row: Avg Resolution Time, Repeat %, Top Recurring Problem */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Average Resolution Time
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-navy-900 tabular-nums">
            {avgResolution.value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{avgResolution.sublabel}</p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Repeat Complaint %
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-navy-900 tabular-nums">
            {repeatComplaintPct}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {repeatedComplaintIds.size} of {totalCount} complaints in pattern
            groups
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              Top Recurring Problem
            </p>
            {topRecurringGroup && (
              <button
                type="button"
                onClick={() => onNavigate("groups")}
                className="text-xs font-semibold text-navy-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                View group
              </button>
            )}
          </div>
          {topRecurringGroup ? (
            <>
              <p className="mt-1.5 text-sm font-bold text-navy-900 line-clamp-1">
                {topRecurringGroup.title}
              </p>
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {topRecurringGroup.complaintIds.length} linked complaints ·{" "}
                {topRecurringGroup.openCount +
                  topRecurringGroup.investigatingCount}{" "}
                unresolved
              </p>
            </>
          ) : (
            <p className="mt-1.5 text-sm text-slate-500">
              No recurring clusters yet
            </p>
          )}
        </section>
      </div>

      {/* Category Distribution + Active Repeated Groups */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">
                Complaints by Category
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Distribution across institutional departments
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {totalCount} total
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {categoryCounts.map(({ category, count }) => {
              const pct = Math.round((count / maxCategoryCount) * 100);
              const share =
                totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
              return (
                <div key={category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">
                      {category}
                    </span>
                    <span className="font-mono text-xs font-semibold text-navy-900 tabular-nums">
                      {count}{" "}
                      <span className="font-normal text-slate-400">
                        ({share}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                    <div
                      className={`h-full rounded-sm transition-all duration-300 ${
                        CATEGORY_BAR_COLOR[category]
                      }`}
                      style={{
                        width: `${count === 0 ? 0 : Math.max(pct, 5)}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 flex flex-col">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">
                Active Repeated Groups
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Recurring symptom clusters requiring verification
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("groups")}
              className="text-xs font-semibold text-navy-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all groups
            </button>
          </div>

          <div className="mt-2 divide-y divide-slate-100 flex-1">
            {groups.length === 0 ? (
              <p className="py-8 text-sm text-slate-500">
                No repeated complaint clusters detected yet.
              </p>
            ) : (
              groups.map((grp) => (
                <div key={grp.id} className="py-4 first:pt-2 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-sm font-semibold text-navy-900">
                      {grp.title}
                    </h4>
                    <span className="font-mono text-xs font-medium text-slate-500 tabular-nums shrink-0">
                      {grp.complaintIds.length} reports
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                    {grp.patternSummary}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {grp.complaintIds.slice(0, 8).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectForAnalysis(id)}
                        className="font-mono font-medium text-navy-700 hover:text-navy-900 hover:underline cursor-pointer"
                      >
                        {id}
                      </button>
                    ))}
                    {grp.complaintIds.length > 8 && (
                      <button
                        type="button"
                        onClick={() => onNavigate("groups")}
                        className="text-xs font-medium text-slate-500 hover:underline cursor-pointer"
                      >
                        +{grp.complaintIds.length - 8} more
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Filterable Complaints Ledger */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-semibold text-navy-900">
              Grievance Registry
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Search or filter complaints and open any entry in the Gemini AI
              workspace
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, keyword, or name..."
                aria-label="Search complaints"
                className="w-56 rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-navy-700"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as "All" | ComplaintCategory)
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-navy-700"
            >
              <option value="All">All Categories</option>
              {COMPLAINT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(["All", ...COMPLAINT_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === st
                      ? "bg-white text-navy-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredComplaints.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              No complaints match your current filter criteria.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("All");
                setCategoryFilter("All");
              }}
              className="mt-3 text-xs font-semibold text-navy-700 hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredComplaints.map((c) => {
              const needsCheck = needsVerificationCheck(c);
              return (
                <div
                  key={c.id}
                  className="flex flex-col gap-3 px-6 py-4 transition hover:bg-slate-50/70 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-navy-900">
                        {c.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">
                        {c.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${statusTextClass(c.status)}`}
                      >
                        {c.status === "Resolved" ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5" />
                        )}
                        {c.status}
                      </span>
                      {needsCheck && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Needs Check
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${urgencyTextClass(c.urgency)}`}
                      >
                        {c.urgency} Urgency
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="h-3 w-3" />
                        {new Date(c.createdAt).toLocaleDateString()}
                      </span>
                      {c.aiAnalysis && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-emerald-700">
                            AI Analysed
                          </span>
                        </>
                      )}
                    </div>
                    <p className="line-clamp-2 text-sm text-slate-700">
                      {c.description}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectForAnalysis(c.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {c.aiAnalysis ? "View Analysis" : "Analyse with AI"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
