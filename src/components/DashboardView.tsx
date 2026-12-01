import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Info,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Radar,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  URGENCY_LEVELS,
  type Complaint,
  type ComplaintCategory,
  type ComplaintGroup,
  type ComplaintStatus,
  type UrgencyLevel,
} from "../types/grievance";
import {
  buildTabUrl,
  copyTextToClipboard,
  downloadTextFile,
  formatComplaintsCsv,
  formatWorkspaceSummary,
  needsVerificationCheck,
  shareOrCopyContent,
  type TabId,
} from "../lib/share";
import {
  computeEarlyWarningRadar,
  computeSeasonalSpikeCalendar,
  computeTopLocationHotspots,
  evaluateComplaintSla,
  extractLocationsFromComplaint,
  getEscalationLadderInfo,
  hasStudentDistressFlag,
  isConfidentialComplaint,
  resolveDepartmentLabel,
  searchComplaintsAndGroups,
} from "../lib/analytics";
import TrackComplaintBox from "./TrackComplaintBox";

interface DashboardViewProps {
  complaints: Complaint[];
  groups: ComplaintGroup[];
  escalationFilterSignal?: number;
  onNavigate: (tab: TabId) => void;
  onSelectForAnalysis: (complaintId: string) => void;
  onDraftReply: (complaintId: string) => Promise<void>;
  onRefreshComplaints?: () => void;
  draftingComplaintId: string | null;
  onRequestResetDemo: () => void;
  isResetting: boolean;
  onOpenSharePreview: (title: string, text: string) => void;
  onOpenPlaybook: (category: ComplaintCategory) => void;
}

const CATEGORY_BAR_COLOR: Record<ComplaintCategory, string> = {
  Scholarship: "bg-navy-800",
  Fees: "bg-navy-600",
  Examination: "bg-sky-700",
  Infrastructure: "bg-slate-600",
  Hostel: "bg-indigo-700",
  Library: "bg-teal-700",
  "Wi-Fi / IT": "bg-cyan-700",
  Transport: "bg-amber-600",
  Placement: "bg-emerald-700",
  "Faculty / Timetable": "bg-slate-500",
  "Safety & Security": "bg-rose-700",
  Other: "bg-slate-400",
};

function getWeekStartKey(isoDate: string): { key: string; label: string } {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return { key: "unknown", label: "Unknown" };
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = utc.getUTCDay();
  const diffToMonday = (day + 6) % 7;
  utc.setUTCDate(utc.getUTCDate() - diffToMonday);
  const key = utc.toISOString().slice(0, 10);
  const label = utc.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return { key, label };
}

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
    return { value: "—", sublabel: "based on 0 resolved" };
  }

  const avgHours =
    durationsHours.reduce((sum, h) => sum + h, 0) / durationsHours.length;
  if (avgHours < 24) {
    return {
      value: `${avgHours.toFixed(1)} hrs`,
      sublabel: `based on ${durationsHours.length} resolved`,
    };
  }
  const avgDays = avgHours / 24;
  return {
    value: `${avgDays.toFixed(1)} days`,
    sublabel: `based on ${durationsHours.length} resolved`,
  };
}

export default function DashboardView({
  complaints,
  groups,
  escalationFilterSignal = 0,
  onNavigate,
  onSelectForAnalysis,
  onDraftReply,
  onRefreshComplaints,
  draftingComplaintId,
  onRequestResetDemo,
  isResetting,
  onOpenSharePreview,
  onOpenPlaybook,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | ComplaintStatus>(
    "All"
  );
  const [categoryFilter, setCategoryFilter] = useState<
    "All" | ComplaintCategory
  >("All");
  const [priorityFilter, setPriorityFilter] = useState<"All" | UrgencyLevel>(
    "All"
  );
  const [escalationOnly, setEscalationOnly] = useState(false);
  const [locationFilter, setLocationFilter] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [copiedEscalationId, setCopiedEscalationId] = useState<string | null>(
    null
  );

  React.useEffect(() => {
    if (escalationFilterSignal > 0) {
      setEscalationOnly(true);
      setStatusFilter("All");
      document
        .getElementById("grievance-registry")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [escalationFilterSignal]);

  const handleExportCsv = () => {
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

  const weeklyTrend = useMemo(() => {
    const buckets = new Map<
      string,
      { key: string; label: string; total: number; repeat: number }
    >();
    for (const c of complaints) {
      const { key, label } = getWeekStartKey(c.createdAt);
      if (key === "unknown") continue;
      const existing = buckets.get(key) ?? { key, label, total: 0, repeat: 0 };
      existing.total += 1;
      if (repeatedComplaintIds.has(c.id)) {
        existing.repeat += 1;
      }
      buckets.set(key, existing);
    }
    return Array.from(buckets.values()).sort((a, b) =>
      a.key.localeCompare(b.key)
    );
  }, [complaints, repeatedComplaintIds]);

  const departmentWorkload = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of complaints) {
      if (c.status === "Resolved") continue;
      const dept = resolveDepartmentLabel(c);
      counts.set(dept, (counts.get(dept) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([department, count]) => ({ department, count }))
      .sort((a, b) => b.count - a.count);
  }, [complaints]);

  const maxDeptCount = Math.max(
    1,
    ...departmentWorkload.map((item) => item.count)
  );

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

  const earlyWarnings = useMemo(
    () => computeEarlyWarningRadar(complaints, groups),
    [complaints, groups]
  );

  const topHotspots = useMemo(
    () => computeTopLocationHotspots(complaints, 5),
    [complaints]
  );

  const seasonalCalendar = useMemo(
    () => computeSeasonalSpikeCalendar(complaints),
    [complaints]
  );

  const handleSelectHotspot = (location: string) => {
    const next = locationFilter === location ? null : location;
    setLocationFilter(next);
    if (next && typeof document !== "undefined") {
      document
        .getElementById("grievance-registry")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const overdueOrNeedsEscalationCount = useMemo(
    () =>
      complaints.filter((c) => {
        const sla = evaluateComplaintSla(c);
        return sla.deadlineStatus === "Overdue" || sla.needsEscalation || c.escalated;
      }).length,
    [complaints]
  );

  const hasSampleDemoRecords = useMemo(
    () => complaints.some((c) => /^C1[0-8]\d$/.test(c.id)),
    [complaints]
  );

  const searchResults = useMemo(
    () => searchComplaintsAndGroups(searchQuery, complaints, groups),
    [searchQuery, complaints, groups]
  );

  const filteredComplaints = useMemo(() => {
    const base = searchQuery.trim()
      ? searchResults.matchingComplaints
      : complaints;
    return [...base]
      .sort((a, b) => {
        const aDistress = hasStudentDistressFlag(a.description) ? 1 : 0;
        const bDistress = hasStudentDistressFlag(b.description) ? 1 : 0;
        if (aDistress !== bDistress) return bDistress - aDistress;
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      })
      .filter((c) => {
        if (statusFilter !== "All" && c.status !== statusFilter) return false;
        if (categoryFilter !== "All" && c.category !== categoryFilter)
          return false;
        if (priorityFilter !== "All" && c.urgency !== priorityFilter)
          return false;
        if (escalationOnly) {
          const sla = evaluateComplaintSla(c);
          if (
            sla.deadlineStatus !== "Overdue" &&
            !sla.needsEscalation &&
            !c.escalated
          ) {
            return false;
          }
        }
        if (
          locationFilter &&
          !extractLocationsFromComplaint(c.description).includes(locationFilter)
        ) {
          return false;
        }
        return true;
      });
  }, [
    complaints,
    searchQuery,
    searchResults.matchingComplaints,
    statusFilter,
    categoryFilter,
    priorityFilter,
    escalationOnly,
    locationFilter,
  ]);

  const statusTextClass = (status: ComplaintStatus) => {
    if (status === "Resolved") return "text-emerald-700";
    if (status === "Investigating") return "text-navy-700";
    return "text-amber-700";
  };

  const urgencyTextClass = (urgency: Complaint["urgency"]) => {
    if (urgency === "Critical") return "text-rose-800 font-bold";
    if (urgency === "High") return "text-rose-700 font-semibold";
    if (urgency === "Medium") return "text-amber-700";
    return "text-slate-600";
  };

  const chartWidth = 480;
  const chartHeight = 190;
  const padLeft = 34;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 30;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;
  const maxWeeklyVal = Math.max(
    4,
    ...weeklyTrend.map((w) => w.total)
  );
  const yTicks = [0, Math.ceil(maxWeeklyVal / 2), maxWeeklyVal];

  const getWeekX = (index: number) => {
    if (weeklyTrend.length <= 1) return padLeft + plotW / 2;
    return padLeft + (index / (weeklyTrend.length - 1)) * plotW;
  };
  const getWeekY = (val: number) =>
    padTop + plotH - (val / maxWeeklyVal) * plotH;

  const totalPolyline = weeklyTrend
    .map((w, i) => `${getWeekX(i)},${getWeekY(w.total)}`)
    .join(" ");
  const repeatPolyline = weeklyTrend
    .map((w, i) => `${getWeekX(i)},${getWeekY(w.repeat)}`)
    .join(" ");

  return (
    <div className="space-y-6">
      {hasSampleDemoRecords && (
        <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 sm:items-center">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-700 sm:mt-0" />
            <span>
              <strong>Demo Dataset Notice:</strong> Records{" "}
              <span className="font-mono font-semibold">C101–C180</span> are
              synthetic campus demonstration examples (not real student data).
              New submissions (<span className="font-mono">C181+</span>) save
              persistently alongside them.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("analytics")}
            className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-navy-800 hover:underline whitespace-nowrap cursor-pointer"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Department Analytics
          </button>
        </div>
      )}

      {/* Intro Header & Core KPI Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-navy-700">
              Campus Grievance Intelligence &amp; Prevention Platform
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 text-balance">
              Grievance Operations &amp; Pattern Overview
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Track student submissions, monitor SLA deadlines and escalations,
              detect semantic duplicates, generate evidence-grounded hypotheses
              with Gemini AI, and verify resolution outcomes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void handleShareOverview()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {shareCopied ? (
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
              onClick={onRequestResetDemo}
              disabled={isResetting}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isResetting ? "Resetting..." : "Reset Demo Data"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("submit")}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Submit Complaint
              <ArrowRight className="h-3.5 w-3.5" />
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
              AI-Analysed: {analyzedCount}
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

      {/* Privacy-Safe Student Tracking Lookup */}
      <TrackComplaintBox
        complaints={complaints}
        compact
        onFeedbackRecorded={onRefreshComplaints}
      />

      {/* Seasonal Spike Calendar Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-navy-700 shrink-0" />
            <div>
              <h3 className="text-base font-semibold text-navy-900">
                Seasonal Spike Calendar
              </h3>
              <p className="text-xs text-slate-500">
                Likely busy academic grievance periods based on historical complaint dates &amp; campus milestones
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-amber-800 shrink-0">
            Highlighted = busy / spike window
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
          {seasonalCalendar.map((m) => (
            <div
              key={m.label}
              title={m.reason}
              className={`rounded-lg border p-2 text-center transition ${
                m.isBusyPeriod
                  ? "border-amber-300 bg-amber-50/70"
                  : "border-slate-200 bg-slate-50/60"
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-navy-900">{m.label}</span>
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {m.complaintCount}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 min-h-[28px] text-[10px] leading-tight text-slate-600">
                {m.expectedSpikeTag ?? "Routine"}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Early Warning Radar + Top 5 Location Hotspots */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Radar className="h-4 w-4 text-amber-600" />
              <div>
                <h3 className="text-base font-semibold text-navy-900">
                  Early Warning Radar
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Categories rising week-over-week before becoming full groups
                </p>
              </div>
            </div>
            <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums shrink-0">
              {earlyWarnings.length} rising
            </span>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {earlyWarnings.length === 0 ? (
              <p className="py-6 text-xs text-slate-500">
                No categories show a sudden week-over-week spike right now.
              </p>
            ) : (
              earlyWarnings.map((item) => (
                <div
                  key={item.category}
                  className="flex flex-col gap-1.5 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter(item.category);
                          document
                            .getElementById("grievance-registry")
                            ?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className="font-semibold text-navy-900 hover:underline cursor-pointer"
                      >
                        {item.category}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-700">
                        Watch closely
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {item.reason}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-navy-800 tabular-nums shrink-0">
                    {item.previousWeekCount} → {item.currentWeekCount}/wk
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-navy-700" />
              <div>
                <h3 className="text-base font-semibold text-navy-900">
                  Top 5 Hotspots
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Rooms, buildings, or desks extracted from reports — click to
                  filter
                </p>
              </div>
            </div>
            {locationFilter && (
              <button
                type="button"
                onClick={() => setLocationFilter(null)}
                className="text-xs font-semibold text-navy-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear hotspot
              </button>
            )}
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {topHotspots.length === 0 ? (
              <p className="py-6 text-xs text-slate-500">
                No room or campus desk names detected in complaints yet.
              </p>
            ) : (
              topHotspots.map((spot, idx) => {
                const isSelected = locationFilter === spot.location;
                return (
                  <button
                    key={spot.location}
                    type="button"
                    onClick={() => handleSelectHotspot(spot.location)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left transition cursor-pointer ${
                      isSelected
                        ? "bg-navy-50 text-navy-900"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums w-5">
                        0{idx + 1}
                      </span>
                      <span className="truncate text-sm font-semibold text-navy-900">
                        {spot.location}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
                      <span className="text-amber-700 font-medium">
                        {spot.openCount} open
                      </span>
                      <span className="font-semibold text-navy-900">
                        {spot.count} total
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Weekly Trend Line Chart + Department Workload Bar Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 flex flex-col justify-between">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">
                Weekly Complaint Trend
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                All logged complaints vs. repeat-cluster complaints per week
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-navy-900">
                <span className="h-2.5 w-2.5 rounded-xs bg-navy-900" />
                Total
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" />
                Repeat
              </span>
            </div>
          </div>

          {weeklyTrend.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No dated complaints available yet for weekly trend plotting.
            </p>
          ) : (
            <div className="mt-4">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="h-48 w-full overflow-visible"
                role="img"
                aria-label="Weekly complaints and repeat complaints line chart"
              >
                {yTicks.map((tick) => {
                  const y = getWeekY(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        x2={chartWidth - padRight}
                        y1={y}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeDasharray={tick === 0 ? undefined : "3 3"}
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 font-mono text-[10px]"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {weeklyTrend.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#0f2447"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={totalPolyline}
                    />
                    <polyline
                      fill="none"
                      stroke="#d97706"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={repeatPolyline}
                    />
                  </>
                )}

                {weeklyTrend.map((w, i) => {
                  const cx = getWeekX(i);
                  const totalY = getWeekY(w.total);
                  const repeatY = getWeekY(w.repeat);
                  return (
                    <g key={w.key}>
                      <circle cx={cx} cy={totalY} r="4" fill="#0f2447">
                        <title>{`Week of ${w.label}: ${w.total} total`}</title>
                      </circle>
                      <text
                        x={cx}
                        y={totalY - 9}
                        textAnchor="middle"
                        className="fill-navy-900 font-mono text-[10px] font-semibold"
                      >
                        {w.total}
                      </text>
                      <circle cx={cx} cy={repeatY} r="4" fill="#d97706">
                        <title>{`Week of ${w.label}: ${w.repeat} repeat`}</title>
                      </circle>
                      <text
                        x={cx}
                        y={chartHeight - 8}
                        textAnchor="middle"
                        className="fill-slate-500 font-mono text-[10px]"
                      >
                        Wk {w.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">
                Open Complaints by Department
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Active unresolved workload per responsible office
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {openCount} open
            </span>
          </div>

          <div className="mt-4 space-y-3.5">
            {departmentWorkload.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No open department workload right now.
              </p>
            ) : (
              departmentWorkload.map(({ department, count }) => {
                const pct = Math.round((count / maxDeptCount) * 100);
                return (
                  <div key={department} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-700">
                        {department}
                      </span>
                      <span className="font-mono font-semibold text-navy-900 tabular-nums shrink-0">
                        {count}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-100">
                      <div
                        className="h-full rounded-sm bg-navy-700 transition-all duration-300"
                        style={{ width: `${Math.max(pct, 6)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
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

      {/* Filterable Complaints Ledger + Search by Problem */}
      <section
        id="grievance-registry"
        className="rounded-xl border border-slate-200 bg-white overflow-hidden"
      >
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-semibold text-navy-900">
              Grievance Registry &amp; Search by Problem
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Search complaints and repeated groups by keyword (e.g., &ldquo;Wi-Fi&rdquo;, &ldquo;projector&rdquo;, &ldquo;stipend&rdquo;) or filter by status
            </p>
            {locationFilter && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-md border border-navy-200 bg-navy-50 px-2.5 py-1 text-xs font-semibold text-navy-900">
                <MapPin className="h-3.5 w-3.5 text-navy-700" />
                <span>Hotspot filter: {locationFilter}</span>
                <button
                  type="button"
                  onClick={() => setLocationFilter(null)}
                  aria-label="Clear hotspot filter"
                  className="rounded p-0.5 text-navy-700 hover:bg-navy-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Wi-Fi, projector, ID..."
                aria-label="Search complaints and groups by problem"
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-navy-700"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as "All" | ComplaintCategory)
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-navy-700"
            >
              <option value="All">All Categories</option>
              {COMPLAINT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as "All" | UrgencyLevel)
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-navy-700"
            >
              <option value="All">All Priorities</option>
              {URGENCY_LEVELS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setEscalationOnly((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                escalationOnly
                  ? "border-rose-300 bg-rose-50 text-rose-800"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
              SLA / Escalate ({overdueOrNeedsEscalationCount})
            </button>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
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

        {/* Matching Groups when searching by problem keyword */}
        {searchQuery.trim() && searchResults.matchingGroups.length > 0 && (
          <div className="border-b border-slate-200 bg-navy-50/40 px-4 py-3 sm:px-6">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-navy-900">
                <Layers className="h-3.5 w-3.5 text-navy-700" />
                Matching Pattern Groups ({searchResults.matchingGroups.length})
              </span>
              <button
                type="button"
                onClick={() => onNavigate("groups")}
                className="font-semibold text-navy-700 hover:underline cursor-pointer"
              >
                Open Groups Workspace
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {searchResults.matchingGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onNavigate("groups")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-navy-200 bg-white px-2.5 py-1 text-xs font-medium text-navy-900 hover:bg-navy-50 cursor-pointer"
                >
                  <span className="font-semibold">{g.title}</span>
                  <span className="font-mono text-slate-500">
                    ({g.complaintIds.length})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {filteredComplaints.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              {searchQuery.trim()
                ? `No complaints or groups match "${searchQuery.trim()}" with current filters.`
                : "No complaints match your current filter criteria."}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("All");
                setCategoryFilter("All");
                setPriorityFilter("All");
                setEscalationOnly(false);
                setLocationFilter(null);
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
              const sla = evaluateComplaintSla(c);
              const escalationLadder = getEscalationLadderInfo(c);
              const isDistressRisk = hasStudentDistressFlag(c.description);
              const confidential = isConfidentialComplaint(c);
              return (
                <div
                  key={c.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:px-6 transition hover:bg-slate-50/70 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-navy-900">
                        {c.id}
                      </span>
                      {confidential && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-900">
                            <ShieldAlert className="h-3 w-3" />
                            Confidential
                          </span>
                        </>
                      )}
                      {isDistressRisk && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-900">
                            Priority - student at risk
                          </span>
                        </>
                      )}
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
                      <span aria-hidden="true">·</span>
                      <span className={urgencyTextClass(c.urgency)}>
                        {c.urgency} Priority
                      </span>
                      {escalationLadder && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">
                            {escalationLadder.badgeLabel}
                          </span>
                        </>
                      )}
                      {sla.deadlineStatus === "Overdue" && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800">
                            Overdue {sla.daysOverdue}d
                          </span>
                        </>
                      )}
                      {c.escalated && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[11px] font-bold text-rose-900">
                            Escalated
                          </span>
                        </>
                      )}
                      {c.studentFeedback?.reopened && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                            <RotateCcw className="h-3 w-3" />
                            Reopened by Student
                          </span>
                        </>
                      )}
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
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="h-3 w-3" />
                        {sla.pendingDays}d pending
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

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenPlaybook(c.category)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ClipboardList className="h-3.5 w-3.5 text-navy-700" />
                      Playbook
                    </button>
                    {escalationLadder && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextToClipboard(
                            escalationLadder.escalationNote
                          );
                          if (ok) {
                            setCopiedEscalationId(c.id);
                            setTimeout(() => setCopiedEscalationId(null), 2200);
                          } else {
                            onOpenSharePreview(
                              `Escalation Note — ${c.id}`,
                              escalationLadder.escalationNote
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedEscalationId === c.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Note Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy Escalation
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={draftingComplaintId === c.id}
                      onClick={() => void onDraftReply(c.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-800 transition hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {draftingComplaintId === c.id ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Drafting...
                        </>
                      ) : (
                        <>
                          <Mail className="h-3.5 w-3.5" />
                          Draft Reply
                        </>
                      )}
                    </button>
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
