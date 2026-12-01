import {
  COMPLAINT_CATEGORIES,
  ROOT_CAUSE_TYPES,
  type Complaint,
  type ComplaintCategory,
  type ComplaintGroup,
  type FixTrackerRecord,
  type GroupIntelligenceReport,
  type PolicyGap,
  type RootCauseType,
  type TimelineEvent,
} from "../types/grievance.ts";

export interface LocationHotspot {
  location: string;
  count: number;
  openCount: number;
}

export interface EarlyWarningItem {
  category: ComplaintCategory;
  currentWeekCount: number;
  previousWeekCount: number;
  ungroupedCount: number;
  reason: string;
}

export interface FixTrackerEvaluation {
  status: "failed" | "holding" | "tracking";
  repeatCount: number;
  daysElapsed: number;
  matchingIdsAfterFix: string[];
  label: string;
  reason: string;
}

export interface PublicBoardItem {
  category: ComplaintCategory;
  resolvedDate: string;
  youSaid: string;
  weDid: string;
  studentVerifiedSolved?: boolean;
}

export type SlaDeadlineStatus =
  | "Resolved"
  | "Overdue"
  | "Due Soon"
  | "On Track"
  | "No Deadline Set";

export interface SlaEvaluation {
  pendingDays: number;
  deadlineStatus: SlaDeadlineStatus;
  daysOverdue: number;
  daysRemaining: number | null;
  needsEscalation: boolean;
  escalationHint: string | null;
}

export interface DepartmentPerformanceRow {
  department: string;
  totalReceived: number;
  resolvedCount: number;
  unresolvedCount: number;
  avgResolutionHours: number | null;
  avgResolutionLabel: string;
  repeatedCount: number;
  repeatFrequencyPct: number;
  overdueCount: number;
  reopenedCount: number;
  studentVerifiedCount: number;
  topRecurringIssues: Array<{ title: string; count: number }>;
  weeklyCounts: Array<{ label: string; count: number }>;
}

export const DEPARTMENT_LIST = [
  "Scholarship Cell",
  "Accounts & Fee Cell",
  "Examination Cell",
  "Campus Maintenance & AV",
  "Academic Dept / HOD",
  "IT & Student Services",
] as const;

const CATEGORY_DEFAULT_DEPT: Record<ComplaintCategory, string> = {
  Scholarship: "Scholarship Cell",
  Fees: "Accounts & Fee Cell",
  Examination: "Examination Cell",
  Infrastructure: "Campus Maintenance & AV",
  Faculty: "Academic Dept / HOD",
  Other: "IT & Student Services",
};

export function resolveDepartmentLabel(c: Complaint): string {
  const explicit = c.assignedDepartment?.trim();
  const suggested = c.aiAnalysis?.suggestedResponsibleDepartment?.trim();
  const raw = explicit || suggested;
  if (!raw) return CATEGORY_DEFAULT_DEPT[c.category];
  const lower = raw.toLowerCase();
  if (lower.includes("scholarship")) return "Scholarship Cell";
  if (lower.includes("account") || lower.includes("fee"))
    return "Accounts & Fee Cell";
  if (lower.includes("exam") || lower.includes("controller"))
    return "Examination Cell";
  if (
    lower.includes("maintenance") ||
    lower.includes("av") ||
    lower.includes("infra") ||
    lower.includes("hostel") ||
    lower.includes("electrical")
  )
    return "Campus Maintenance & AV";
  if (
    lower.includes("academic") ||
    lower.includes("hod") ||
    lower.includes("faculty") ||
    lower.includes("department") ||
    lower.includes("project")
  )
    return "Academic Dept / HOD";
  if (
    lower.includes("it") ||
    lower.includes("portal") ||
    lower.includes("sso") ||
    lower.includes("transport") ||
    lower.includes("library") ||
    lower.includes("student services")
  )
    return "IT & Student Services";
  return raw.length > 30 ? `${raw.slice(0, 28)}…` : raw;
}

const LOCATION_RULES: Array<{ label: string; patterns: RegExp[] }> = [
  { label: "LH-204", patterns: [/\bLH-204\b/i] },
  { label: "SR-102", patterns: [/\bSR-102\b/i] },
  { label: "CR-305", patterns: [/\bCR-305\b/i] },
  { label: "CL-102", patterns: [/\bCL-102\b/i] },
  { label: "SH-01", patterns: [/\bSH-01\b/i] },
  {
    label: "Scholarship Cell",
    patterns: [
      /\bscholarship cell\b/i,
      /\bscholarship desk\b/i,
      /\bscholarship office\b/i,
    ],
  },
  {
    label: "Accounts & Fee Portal",
    patterns: [
      /\baccounts counter\b/i,
      /\baccounts window\b/i,
      /\baccounts portal\b/i,
      /\bfee portal\b/i,
      /\bpayment portal\b/i,
    ],
  },
  {
    label: "Exam Portal & Cell",
    patterns: [/\bexam portal\b/i, /\bexam cell\b/i, /\bexam controller\b/i],
  },
  { label: "Hostel Block A", patterns: [/\bhostel block a\b/i] },
  { label: "Hostel Block B", patterns: [/\bhostel block b\b/i] },
  { label: "Central Library", patterns: [/\bcentral library\b/i] },
  {
    label: "Mechanical Workshop",
    patterns: [/\bmechanical engineering workshop\b/i, /\bmechanical workshop\b/i],
  },
  {
    label: "Student Portal / SSO",
    patterns: [/\bsso login\b/i, /\bstudent portal\b/i, /\bcampus mobile app\b/i],
  },
  { label: "Bus Route 4", patterns: [/\bbus route 4\b/i] },
];

export function extractLocationsFromComplaint(description: string): string[] {
  const matched: string[] = [];
  for (const rule of LOCATION_RULES) {
    if (rule.patterns.some((rx) => rx.test(description))) {
      matched.push(rule.label);
    }
  }

  const genericRoomMatches = description.match(
    /\b(?:LH|SR|CR|CL|SH|Block)[-\s]?[A-Z0-9]{1,4}\b/gi
  );
  if (genericRoomMatches) {
    for (const raw of genericRoomMatches) {
      const normalized = raw.replace(/\s+/g, " ").trim().toUpperCase();
      if (
        !matched.some((m) => m.toUpperCase() === normalized) &&
        normalized.length >= 4
      ) {
        matched.push(normalized);
      }
    }
  }

  return matched;
}

export function computeTopLocationHotspots(
  complaints: Complaint[],
  limit = 5
): LocationHotspot[] {
  const counts = new Map<string, { count: number; openCount: number }>();

  for (const c of complaints) {
    const locations = extractLocationsFromComplaint(c.description);
    for (const loc of locations) {
      const prev = counts.get(loc) ?? { count: 0, openCount: 0 };
      prev.count += 1;
      if (c.status !== "Resolved") {
        prev.openCount += 1;
      }
      counts.set(loc, prev);
    }
  }

  return Array.from(counts.entries())
    .map(([location, stats]) => ({
      location,
      count: stats.count,
      openCount: stats.openCount,
    }))
    .sort((a, b) => b.count - a.count || b.openCount - a.openCount)
    .slice(0, limit);
}

function getMondayWeekKey(isoDate: string): string | null {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  const utc = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  );
  const diff = (utc.getUTCDay() + 6) % 7;
  utc.setUTCDate(utc.getUTCDate() - diff);
  return utc.toISOString().slice(0, 10);
}

export function computeEarlyWarningRadar(
  complaints: Complaint[],
  groups: ComplaintGroup[]
): EarlyWarningItem[] {
  const allWeekKeys = Array.from(
    new Set(
      complaints
        .map((c) => getMondayWeekKey(c.createdAt))
        .filter((k): k is string => Boolean(k))
    )
  ).sort();

  if (allWeekKeys.length < 2) return [];

  const latestWeek = allWeekKeys[allWeekKeys.length - 1];
  const prevWeek = allWeekKeys[allWeekKeys.length - 2];

  const groupedIds = new Set<string>();
  for (const g of groups) {
    for (const id of g.complaintIds) groupedIds.add(id);
  }

  const warnings: EarlyWarningItem[] = [];

  for (const category of COMPLAINT_CATEGORIES) {
    const catComplaints = complaints.filter((c) => c.category === category);
    const currentWeekCount = catComplaints.filter(
      (c) => getMondayWeekKey(c.createdAt) === latestWeek
    ).length;
    const previousWeekCount = catComplaints.filter(
      (c) => getMondayWeekKey(c.createdAt) === prevWeek
    ).length;
    const ungroupedCount = catComplaints.filter(
      (c) => !groupedIds.has(c.id) && c.status !== "Resolved"
    ).length;

    if (currentWeekCount > previousWeekCount && currentWeekCount >= 2) {
      const reason =
        previousWeekCount === 0
          ? `Jumped to ${currentWeekCount} reports this week from 0 last week`
          : `Rose from ${previousWeekCount} to ${currentWeekCount} complaints week-over-week${
              ungroupedCount > 0 ? ` (${ungroupedCount} not yet grouped)` : ""
            }`;
      warnings.push({
        category,
        currentWeekCount,
        previousWeekCount,
        ungroupedCount,
        reason,
      });
    }
  }

  return warnings.sort(
    (a, b) =>
      b.currentWeekCount -
      b.previousWeekCount -
      (a.currentWeekCount - a.previousWeekCount)
  );
}

export function evaluateFixTracker(
  tracker: FixTrackerRecord,
  complaints: Complaint[],
  groups: ComplaintGroup[],
  referenceNowMs = Date.now()
): FixTrackerEvaluation {
  const fixTime = new Date(tracker.markedDoneAt).getTime();
  const safeFixTime = Number.isNaN(fixTime) ? referenceNowMs : fixTime;
  const daysElapsed = Math.max(
    0,
    Math.floor((referenceNowMs - safeFixTime) / (1000 * 60 * 60 * 24))
  );

  const group = groups.find((g) => g.id === tracker.groupId);
  const groupMemberIds = new Set(group?.complaintIds ?? []);

  const matchingAfter = complaints.filter((c) => {
    const createdMs = new Date(c.createdAt).getTime();
    if (Number.isNaN(createdMs) || createdMs <= safeFixTime) return false;
    if (groupMemberIds.has(c.id)) return true;
    if (tracker.keywords && tracker.keywords.length > 0) {
      const lower = c.description.toLowerCase();
      return tracker.keywords.some((kw) => lower.includes(kw.toLowerCase()));
    }
    return false;
  });

  if (matchingAfter.length > 0) {
    return {
      status: "failed",
      repeatCount: matchingAfter.length,
      daysElapsed,
      matchingIdsAfterFix: matchingAfter.map((c) => c.id),
      label: "Fix may have failed - repeat detected",
      reason: `${matchingAfter.length} new matching complaint${
        matchingAfter.length === 1 ? "" : "s"
      } arrived after ${new Date(safeFixTime).toLocaleDateString()}`,
    };
  }

  if (daysElapsed >= 30) {
    return {
      status: "holding",
      repeatCount: 0,
      daysElapsed,
      matchingIdsAfterFix: [],
      label: "Fix holding",
      reason: `0 matching repeat complaints in ${daysElapsed} days`,
    };
  }

  return {
    status: "tracking",
    repeatCount: 0,
    daysElapsed,
    matchingIdsAfterFix: [],
    label: "Tracking fix",
    reason: `Day ${daysElapsed} of 30 — 0 repeat complaints since fix`,
  };
}

export function evaluateComplaintSla(
  complaint: Complaint,
  referenceNowMs = Date.now()
): SlaEvaluation {
  const createdMs = new Date(complaint.createdAt).getTime();
  const safeCreatedMs = Number.isNaN(createdMs) ? referenceNowMs : createdMs;
  const endMs =
    complaint.status === "Resolved" && complaint.resolvedAt
      ? new Date(complaint.resolvedAt).getTime()
      : referenceNowMs;
  const safeEndMs = Number.isNaN(endMs) ? referenceNowMs : endMs;
  const pendingDays = Math.max(
    0,
    Math.floor((safeEndMs - safeCreatedMs) / (1000 * 60 * 60 * 24))
  );

  if (complaint.status === "Resolved") {
    return {
      pendingDays,
      deadlineStatus: "Resolved",
      daysOverdue: 0,
      daysRemaining: null,
      needsEscalation: false,
      escalationHint: null,
    };
  }

  if (!complaint.slaDeadline) {
    const needsEscalation =
      (complaint.urgency === "Critical" && pendingDays >= 2) ||
      (complaint.urgency === "High" && pendingDays >= 5) ||
      pendingDays >= 10;

    return {
      pendingDays,
      deadlineStatus: "No Deadline Set",
      daysOverdue: 0,
      daysRemaining: null,
      needsEscalation,
      escalationHint: needsEscalation
        ? `Pending ${pendingDays} days (${complaint.urgency} priority) with no SLA deadline set`
        : null,
    };
  }

  const deadlineMs = new Date(complaint.slaDeadline).getTime();
  if (Number.isNaN(deadlineMs)) {
    return {
      pendingDays,
      deadlineStatus: "No Deadline Set",
      daysOverdue: 0,
      daysRemaining: null,
      needsEscalation: false,
      escalationHint: null,
    };
  }

  const diffDays = Math.ceil(
    (deadlineMs - referenceNowMs) / (1000 * 60 * 60 * 24)
  );

  if (diffDays < 0) {
    const daysOverdue = Math.abs(diffDays);
    return {
      pendingDays,
      deadlineStatus: "Overdue",
      daysOverdue,
      daysRemaining: 0,
      needsEscalation: true,
      escalationHint: `Overdue by ${daysOverdue} day${
        daysOverdue === 1 ? "" : "s"
      } — review for escalation`,
    };
  }

  if (diffDays <= 2) {
    const needsEscalation =
      complaint.urgency === "Critical" || complaint.urgency === "High";
    return {
      pendingDays,
      deadlineStatus: "Due Soon",
      daysOverdue: 0,
      daysRemaining: diffDays,
      needsEscalation,
      escalationHint: needsEscalation
        ? `Deadline in ${diffDays} day${diffDays === 1 ? "" : "s"} (${complaint.urgency} priority)`
        : null,
    };
  }

  return {
    pendingDays,
    deadlineStatus: "On Track",
    daysOverdue: 0,
    daysRemaining: diffDays,
    needsEscalation: false,
    escalationHint: null,
  };
}

export function computeDepartmentPerformance(
  complaints: Complaint[],
  groups: ComplaintGroup[],
  referenceNowMs = Date.now()
): DepartmentPerformanceRow[] {
  const repeatedIds = new Set<string>();
  const complaintToGroupTitles = new Map<string, string[]>();
  for (const g of groups) {
    for (const id of g.complaintIds) {
      repeatedIds.add(id);
      const list = complaintToGroupTitles.get(id) ?? [];
      list.push(g.title);
      complaintToGroupTitles.set(id, list);
    }
  }

  const deptBuckets = new Map<string, Complaint[]>();
  for (const dept of DEPARTMENT_LIST) {
    deptBuckets.set(dept, []);
  }
  for (const c of complaints) {
    const dept = resolveDepartmentLabel(c);
    const list = deptBuckets.get(dept) ?? [];
    list.push(c);
    deptBuckets.set(dept, list);
  }

  const allWeeks = Array.from(
    new Set(
      complaints
        .map((c) => getMondayWeekKey(c.createdAt))
        .filter((k): k is string => Boolean(k))
    )
  ).sort();

  const rows: DepartmentPerformanceRow[] = [];

  for (const [department, items] of deptBuckets.entries()) {
    if (items.length === 0) continue;

    const resolvedItems = items.filter((c) => c.status === "Resolved");
    const unresolvedCount = items.length - resolvedItems.length;

    const durationsHours: number[] = [];
    for (const c of resolvedItems) {
      if (c.resolvedAt) {
        const s = new Date(c.createdAt).getTime();
        const e = new Date(c.resolvedAt).getTime();
        if (!Number.isNaN(s) && !Number.isNaN(e) && e >= s) {
          durationsHours.push((e - s) / (1000 * 60 * 60));
        }
      }
    }

    const avgResolutionHours =
      durationsHours.length > 0
        ? durationsHours.reduce((sum, h) => sum + h, 0) / durationsHours.length
        : null;

    const avgResolutionLabel =
      avgResolutionHours === null
        ? "—"
        : avgResolutionHours < 24
          ? `${avgResolutionHours.toFixed(1)} hrs`
          : `${(avgResolutionHours / 24).toFixed(1)} days`;

    const repeatedCount = items.filter((c) => repeatedIds.has(c.id)).length;
    const repeatFrequencyPct =
      items.length > 0 ? Math.round((repeatedCount / items.length) * 100) : 0;

    let overdueCount = 0;
    for (const c of items) {
      if (evaluateComplaintSla(c, referenceNowMs).deadlineStatus === "Overdue") {
        overdueCount++;
      }
    }

    const reopenedCount = items.filter(
      (c) =>
        c.studentFeedback?.reopened ||
        c.studentFeedback?.actuallyResolved === false
    ).length;

    const studentVerifiedCount = items.filter(
      (c) => c.status === "Resolved" && c.studentFeedback?.actuallyResolved === true
    ).length;

    const issueCounts = new Map<string, number>();
    for (const c of items) {
      const titles = complaintToGroupTitles.get(c.id) ?? [];
      for (const title of titles) {
        issueCounts.set(title, (issueCounts.get(title) ?? 0) + 1);
      }
    }

    const topRecurringIssues = Array.from(issueCounts.entries())
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const weeklyCounts = allWeeks.map((wk) => {
      const count = items.filter(
        (c) => getMondayWeekKey(c.createdAt) === wk
      ).length;
      const d = new Date(wk);
      const label = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      return { label, count };
    });

    rows.push({
      department,
      totalReceived: items.length,
      resolvedCount: resolvedItems.length,
      unresolvedCount,
      avgResolutionHours,
      avgResolutionLabel,
      repeatedCount,
      repeatFrequencyPct,
      overdueCount,
      reopenedCount,
      studentVerifiedCount,
      topRecurringIssues,
      weeklyCounts,
    });
  }

  return rows.sort((a, b) => b.totalReceived - a.totalReceived);
}

export function getComplaintTimeline(complaint: Complaint): TimelineEvent[] {
  const events: TimelineEvent[] = [...(complaint.timeline ?? [])];
  const hasType = (t: TimelineEvent["type"]) => events.some((e) => e.type === t);

  if (!hasType("submitted")) {
    events.push({
      id: `${complaint.id}-submitted`,
      type: "submitted",
      title: "Complaint Submitted",
      detail: `Logged under ${complaint.category} (${complaint.urgency} priority).`,
      timestamp: complaint.createdAt,
      actor: "Student",
    });
  }

  if (complaint.aiAnalysis?.analyzedAt && !hasType("ai_analyzed")) {
    events.push({
      id: `${complaint.id}-ai`,
      type: "ai_analyzed",
      title: "AI Analysis Completed",
      detail: `Suggested department: ${complaint.aiAnalysis.suggestedResponsibleDepartment} · Overall confidence: ${complaint.aiAnalysis.confidenceLevel}.`,
      timestamp: complaint.aiAnalysis.analyzedAt,
      actor: "AI System",
    });
  }

  if (complaint.assignedDepartment && !hasType("department_assigned")) {
    events.push({
      id: `${complaint.id}-dept`,
      type: "department_assigned",
      title: `Assigned to ${complaint.assignedDepartment}`,
      detail: "Routed for operational inspection.",
      timestamp: complaint.aiAnalysis?.analyzedAt ?? complaint.createdAt,
      actor: "Admin",
    });
  }

  if (complaint.slaDeadline && !hasType("sla_set")) {
    events.push({
      id: `${complaint.id}-sla`,
      type: "sla_set",
      title: "Resolution Deadline Set",
      detail: `Target SLA deadline: ${new Date(
        complaint.slaDeadline
      ).toLocaleDateString()}.`,
      timestamp: complaint.createdAt,
      actor: "Admin",
    });
  }

  if (complaint.status === "Investigating" && !hasType("status_changed")) {
    events.push({
      id: `${complaint.id}-inv`,
      type: "status_changed",
      title: "Investigation Started",
      detail: complaint.adminNotes || "Staff investigating complaint records.",
      timestamp: complaint.aiAnalysis?.analyzedAt ?? complaint.createdAt,
      actor: "Admin",
    });
  }

  if ((complaint.actionTaken || complaint.adminNotes) && !hasType("action_taken")) {
    events.push({
      id: `${complaint.id}-action`,
      type: "action_taken",
      title: "Staff Action / Inspection Note Recorded",
      detail: complaint.actionTaken || complaint.adminNotes,
      timestamp: complaint.resolvedAt ?? complaint.createdAt,
      actor: "Admin",
    });
  }

  if (complaint.escalated && complaint.escalatedAt && !hasType("escalated")) {
    events.push({
      id: `${complaint.id}-esc`,
      type: "escalated",
      title: "Complaint Escalated",
      detail: complaint.escalationReason || "Escalated by administrator due to SLA/urgency.",
      timestamp: complaint.escalatedAt,
      actor: "Admin",
    });
  }

  if (complaint.status === "Resolved" && complaint.resolvedAt && !hasType("resolved")) {
    events.push({
      id: `${complaint.id}-resolved`,
      type: "resolved",
      title: "Marked Administratively Resolved",
      detail:
        complaint.adminNotes ||
        "Marked resolved by staff (awaiting student verification if not yet rated).",
      timestamp: complaint.resolvedAt,
      actor: "Admin",
    });
  }

  if (complaint.studentFeedback && !hasType("feedback_submitted")) {
    events.push({
      id: `${complaint.id}-feedback`,
      type: complaint.studentFeedback.actuallyResolved
        ? "feedback_submitted"
        : "reopened",
      title: complaint.studentFeedback.actuallyResolved
        ? `Student Verified Resolution (${complaint.studentFeedback.rating}/5)`
        : `Reopened by Student (${complaint.studentFeedback.rating}/5)`,
      detail: complaint.studentFeedback.comment,
      timestamp: complaint.studentFeedback.submittedAt,
      actor: "Student",
    });
  }

  return events.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
}

function anonymizeText(text: string): string {
  return text
    .replace(/\bC\d{2,5}\b/gi, "a student report")
    .replace(/\bTXN-\d+\b/gi, "a transaction reference")
    .trim();
}

export function buildAnonymizedPublicBoardItems(
  complaints: Complaint[]
): PublicBoardItem[] {
  return complaints
    .filter((c) => c.status === "Resolved")
    .sort((a, b) => {
      const ta = new Date(a.resolvedAt ?? a.createdAt).getTime();
      const tb = new Date(b.resolvedAt ?? b.createdAt).getTime();
      return tb - ta;
    })
    .map((c) => {
      const rawProblem =
        c.aiAnalysis?.summary?.trim() ||
        c.description.split(/[.!?]/)[0]?.trim() ||
        c.description.slice(0, 140);

      const youSaid = anonymizeText(rawProblem)
        .replace(/^my\s+/i, "A ")
        .replace(/^i\s+paid\s+/i, "Student paid ")
        .replace(/^i\s+/i, "A student ");

      const weDid = c.actionTaken?.trim()
        ? anonymizeText(c.actionTaken.trim())
        : c.adminNotes?.trim()
          ? anonymizeText(c.adminNotes.trim())
          : `Addressed by ${c.category} team (final verification note pending).`;

      const dateStr = c.resolvedAt ?? c.createdAt;
      const resolvedDate = new Date(dateStr).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

      return {
        category: c.category,
        resolvedDate,
        youSaid,
        weDid,
        studentVerifiedSolved: c.studentFeedback?.actuallyResolved === true,
      };
    });
}

// --- 1. Root Cause Hypothesis Type Tagging & Breakdown ---

export function inferRootCauseType(hypothesisText: string): RootCauseType {
  const text = hypothesisText.toLowerCase();
  if (
    /\b(server|timeout|504|gateway|webhook|portal|sso|token|hdmi|projector|lamp|thermal|filter|speaker|wifi|wi-fi|network|access point|software|bug|app|pdf|hardware|cable|database)\b/i.test(
      text
    )
  ) {
    return "Technology";
  }
  if (
    /\b(policy|rule|guideline|regulation|cutoff|deadline|eligibility|fee structure|mandate|sop|rubric policy|refund rule|quota)\b/i.test(
      text
    )
  ) {
    return "Policy";
  }
  if (
    /\b(staff|coordinator|faculty|mentor|instructor|clerk|counter|desk timing|availability|training|shortage|communication|unannounced|merged batch|teacher)\b/i.test(
      text
    )
  ) {
    return "People";
  }
  return "Process";
}

export function resolveRootCauseType(cause: {
  hypothesis: string;
  causeType?: RootCauseType;
}): RootCauseType {
  if (cause.causeType && ROOT_CAUSE_TYPES.includes(cause.causeType)) {
    return cause.causeType;
  }
  return inferRootCauseType(cause.hypothesis);
}

export interface RootCauseTypeBreakdown {
  counts: Array<{ type: RootCauseType; count: number; pct: number }>;
  totalHypotheses: number;
  dominantType: RootCauseType | null;
  oneLineSummary: string;
}

export function computeRootCauseTypeBreakdown(
  complaints: Complaint[],
  groupReports: Record<string, GroupIntelligenceReport> = {}
): RootCauseTypeBreakdown {
  const tally: Record<RootCauseType, number> = {
    Process: 0,
    People: 0,
    Technology: 0,
    Policy: 0,
  };

  for (const c of complaints) {
    if (!c.aiAnalysis) continue;
    for (const rc of c.aiAnalysis.possibleRootCauses) {
      const t = resolveRootCauseType(rc);
      tally[t] += 1;
    }
  }

  for (const rep of Object.values(groupReports)) {
    for (const rc of rep.possibleRootCauses) {
      const t = resolveRootCauseType(rc);
      tally[t] += 1;
    }
  }

  const totalHypotheses = ROOT_CAUSE_TYPES.reduce((s, k) => s + tally[k], 0);
  const counts = ROOT_CAUSE_TYPES.map((type) => ({
    type,
    count: tally[type],
    pct: totalHypotheses > 0 ? Math.round((tally[type] / totalHypotheses) * 100) : 0,
  }));

  if (totalHypotheses === 0) {
    return {
      counts,
      totalHypotheses: 0,
      dominantType: null,
      oneLineSummary:
        "Run AI Analysis on complaints or groups to classify root-cause hypotheses across Process, People, Technology, and Policy.",
    };
  }

  const sorted = [...counts].sort((a, b) => b.count - a.count);
  const top = sorted[0];
  const runnerUp = sorted[1];

  const oneLineSummary =
    runnerUp && top.count === runnerUp.count && runnerUp.count > 0
      ? `Hypotheses are evenly split between ${top.type} and ${runnerUp.type} issues (${top.count} each across ${totalHypotheses} hypotheses).`
      : `Most repeat issues are hypothesized as ${top.type} problems (${top.count} of ${totalHypotheses} hypotheses, ${top.pct}%).`;

  return {
    counts,
    totalHypotheses,
    dominantType: top.type,
    oneLineSummary,
  };
}

// --- 2. Policy Gap Finder ---

const POLICY_GAP_TEMPLATES: Record<string, PolicyGap> = {
  "GRP-SCHOLARSHIP": {
    missingRuleOrSop:
      "Create a standard attendance CSV upload template with a mandatory 48-hour correction window and digital counter receipt SOP.",
    owner: "Scholarship Cell & Academic HODs",
    suggestedDeadline: "Within 7 days",
    rationale:
      "Prevents silent verification stalls caused by mismatched department sheets and missing intake receipts.",
    isFallback: true,
  },
  "GRP-EXAM-FEE": {
    missingRuleOrSop:
      "Establish an automated 24-hour payment reconciliation & temporary hall-ticket release SOP whenever gateway debits hit a 504 timeout.",
    owner: "Accounts & Fee Cell + Examination Cell",
    suggestedDeadline: "Within 5 days",
    rationale:
      "Stops students with verified bank debits from being locked out of hall tickets while settlement logs reconcile.",
    isFallback: true,
  },
  "GRP-PROJECTOR-AV": {
    missingRuleOrSop:
      "Mandate a weekly pre-class AV hardware & HDMI coupler inspection checklist plus a 4-hour room swap SLA for lecture halls.",
    owner: "Campus Maintenance & AV Support",
    suggestedDeadline: "Within 10 days",
    rationale:
      "Catches thermal filter and loose port failures before morning lectures are disrupted.",
    isFallback: true,
  },
  "GRP-FACULTY-TIMETABLE": {
    missingRuleOrSop:
      "Enforce a single-source master timetable freeze rule requiring 72-hour student notice and clash check before scheduling extra classes or lab merges.",
    owner: "Academic Dept / HOD & Timetable Committee",
    suggestedDeadline: "Within 7 days",
    rationale:
      "Eliminates recurring lab/tutorial slot overlaps and last-minute rubric or batch disruptions.",
    isFallback: true,
  },
  "GRP-PORTAL-CAMPUS": {
    missingRuleOrSop:
      "Publish a campus digital SLA requiring peak-hour load testing before exam weeks and status notifications for pending student requests.",
    owner: "IT & Student Services",
    suggestedDeadline: "Within 14 days",
    rationale:
      "Reduces recurring morning SSO drops, hostel Wi-Fi dead zones, and uncommunicated service delays.",
    isFallback: true,
  },
};

export function buildFallbackPolicyGap(group: ComplaintGroup): PolicyGap {
  if (POLICY_GAP_TEMPLATES[group.id]) {
    return POLICY_GAP_TEMPLATES[group.id];
  }
  const primaryCat = group.categories[0] ?? "Campus Operations";
  const ownerMap: Record<string, string> = {
    Scholarship: "Scholarship Cell Coordinator",
    Fees: "Accounts & Fee Cell Officer",
    Examination: "Controller of Examinations",
    Infrastructure: "Campus Maintenance Supervisor",
    Faculty: "Head of Department (HOD)",
    Other: "IT & Student Services Lead",
  };
  return {
    missingRuleOrSop: `Adopt a written ${primaryCat} intake & verification SOP with a 48-hour student acknowledgment SLA and documented handoff checklist.`,
    owner: ownerMap[primaryCat] ?? `${primaryCat} Coordinator`,
    suggestedDeadline: "Within 10 days",
    rationale: `Standardizes handling across the ${group.complaintIds.length} linked reports in this cluster.`,
    isFallback: true,
  };
}

export function resolveGroupPolicyGap(
  group: ComplaintGroup,
  aiReport?: GroupIntelligenceReport
): PolicyGap {
  if (aiReport?.policyGap?.missingRuleOrSop?.trim()) {
    return aiReport.policyGap;
  }
  return buildFallbackPolicyGap(group);
}

// --- 3. Escalation Ladder (High/Critical open > 7 days -> Dept Head, > 14 days -> Grievance Coordinator) ---

export interface EscalationLadderInfo {
  tier: "dept_head" | "coordinator";
  targetRole: "Department Head" | "Grievance Coordinator";
  badgeLabel: string;
  pendingDays: number;
  escalationNote: string;
}

export function getEscalationLadderInfo(
  complaint: Complaint,
  referenceNowMs = Date.now()
): EscalationLadderInfo | null {
  if (complaint.status === "Resolved") return null;
  if (complaint.urgency !== "High" && complaint.urgency !== "Critical") {
    return null;
  }

  const createdMs = new Date(complaint.createdAt).getTime();
  if (Number.isNaN(createdMs)) return null;
  const pendingDays = Math.max(
    0,
    Math.floor((referenceNowMs - createdMs) / (1000 * 60 * 60 * 24))
  );

  if (pendingDays <= 7) return null;

  const isTier2 = pendingDays > 14;
  const targetRole = isTier2 ? "Grievance Coordinator" : "Department Head";
  const badgeLabel = `Escalate to: ${targetRole}`;
  const dept = resolveDepartmentLabel(complaint);
  const summaryExcerpt = complaint.aiAnalysis?.summary
    ? complaint.aiAnalysis.summary
    : complaint.description.slice(0, 180) +
      (complaint.description.length > 180 ? "..." : "");

  const escalationNote = [
    `ESCALATION NOTE — ${complaint.id}`,
    `Escalate To: ${targetRole}`,
    `Responsible Office: ${dept} | Category: ${complaint.category}`,
    `Urgency: ${complaint.urgency} | Status: ${complaint.status} | Open for: ${pendingDays} days`,
    `Student Identity: Anonymized`,
    `Summary: ${summaryExcerpt}`,
    `Action Requested: Immediate status check and verified resolution plan (${
      isTier2
        ? "exceeded 14-day threshold"
        : "exceeded 7-day threshold"
    }).`,
  ].join("\n");

  return {
    tier: isTier2 ? "coordinator" : "dept_head",
    targetRole,
    badgeLabel,
    pendingDays,
    escalationNote,
  };
}

// --- 4. Ephemeral Student Distress Flag (never stored, never reveals matched words) ---

const STUDENT_DISTRESS_REGEX =
  /\b(no\s+money|out\s+of\s+money|cannot\s+pay|can't\s+pay|unable\s+to\s+pay|deadline\s+tomorrow|due\s+tomorrow|last\s+day\s+tomorrow|stress|stressed|stressful|anxious|anxiety|panic|depressed|overwhelmed|helpless|cannot\s+attend|can't\s+attend|unable\s+to\s+attend|barred\s+from\s+attending|miss\s+my\s+exam|locked\s+my\s+hall\s+ticket)\b/i;

export function hasStudentDistressFlag(description: string): boolean {
  if (!description) return false;
  return STUDENT_DISTRESS_REGEX.test(description);
}

