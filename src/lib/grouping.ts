import type {
  Complaint,
  ComplaintCategory,
  ComplaintGroup,
  RepeatRiskLevel,
  UrgencyLevel,
} from "../types/grievance.ts";

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "have",
  "has",
  "been",
  "was",
  "were",
  "are",
  "not",
  "but",
  "into",
  "during",
  "after",
  "before",
  "without",
  "still",
  "shows",
  "show",
  "campus",
  "college",
  "student",
  "students",
  "portal",
  "issue",
  "problem",
  "weeks",
  "week",
  "month",
  "months",
]);

interface TopicTemplate {
  id: string;
  title: string;
  keywords: string[];
  patternSummary: string;
  verificationSteps: string[];
}

const KNOWN_PATTERNS: TopicTemplate[] = [
  {
    id: "GRP-SCHOLARSHIP",
    title: "Scholarship Processing & Verification Delays",
    keywords: [
      "scholarship",
      "stipend",
      "merit",
      "matric",
      "minority",
      "verification",
      "forwarded",
      "renewal",
      "bonafide",
      "biometric",
      "ebc",
    ],
    patternSummary:
      "Multiple students report prolonged 'pending verification', desk timing gaps, or unacknowledged scholarship submissions across department and scholarship-desk handoffs.",
    verificationSteps: [
      "Audit Scholarship Cell intake logs and timestamped submission registers.",
      "Compare department-uploaded attendance/eligibility formats against portal requirements.",
      "Check whether desk operating hours overlap with mandatory lab/class schedules.",
    ],
  },
  {
    id: "GRP-EXAM-FEE",
    title: "Exam & Fee Payment Gateway Reconciliation Failures",
    keywords: [
      "fee",
      "fees",
      "payment",
      "gateway",
      "upi",
      "netbanking",
      "debited",
      "debit",
      "timeout",
      "504",
      "receipt",
      "hall",
      "admit",
      "exam",
      "refund",
      "reconciled",
    ],
    patternSummary:
      "Repeated reports of student accounts being debited during exam or fee checkout while the portal times out and leaves registration/receipts marked unpaid.",
    verificationSteps: [
      "Inspect payment gateway webhook/callback logs and HTTP 504 timeout timestamps.",
      "Reconcile bank settlement batches against campus ERP fee-status tables.",
      "Verify whether duplicate-debit auto-refunds and ticketing workflows are active.",
    ],
  },
  {
    id: "GRP-PROJECTOR-AV",
    title: "Classroom Projector & AV Hardware Failures",
    keywords: [
      "projector",
      "hdmi",
      "signal",
      "flickers",
      "temp",
      "lamp",
      "dim",
      "remote",
      "lecture",
      "seminar",
      "lh-204",
      "sr-102",
      "speakers",
      "static",
    ],
    patternSummary:
      "Recurring classroom AV disruptions including projector overheating/shutoffs, loose HDMI wall ports, static speakers, dim lamps, and missing remotes.",
    verificationSteps: [
      "Conduct physical inspection of ceiling projectors, thermal filters, and lamp hours in reported rooms.",
      "Test wall-plate HDMI couplers, audio grounding, and spare cables across lecture halls.",
      "Review preventive maintenance schedule and AV equipment inventory.",
    ],
  },
  {
    id: "GRP-FACULTY-TIMETABLE",
    title: "Timetable Clashes & Course Delivery Gaps",
    keywords: [
      "lab",
      "timetable",
      "clash",
      "overlap",
      "syllabus",
      "rubrics",
      "extra classes",
      "batches",
      "merged",
      "guide",
      "evaluation",
    ],
    patternSummary:
      "Students across multiple sections report overlapping lab/tutorial/placement slots, unannounced extra classes, and delayed grading rubrics or syllabus pacing.",
    verificationSteps: [
      "Cross-check central ERP master timetable against department lab and T&P event schedules.",
      "Review LMS rubric upload logs and mid-semester syllabus coverage reports with HODs.",
      "Audit lab workstation capacity before approving merged practical batches.",
    ],
  },
  {
    id: "GRP-PORTAL-CAMPUS",
    title: "Campus Portal, Wi-Fi & Support Access Bottlenecks",
    keywords: [
      "sso",
      "session token",
      "wi-fi",
      "access point",
      "mobile app",
      "pdf",
      "id card",
      "bus",
      "tracking",
      "power",
    ],
    patternSummary:
      "Recurring complaints around campus digital infrastructure (SSO morning logins, hostel Wi-Fi drops, PDF viewer bugs) and uncommunicated student service delays.",
    verificationSteps: [
      "Inspect portal SSO server load and peak-hour session token logs between 9:00 AM and 10:30 AM.",
      "Run signal/uptime diagnostics on Hostel Block B second-floor Wi-Fi access points.",
      "Audit status-notification triggers for ID card and student service portals.",
    ],
  },
];

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function maxUrgency(complaints: Complaint[]): UrgencyLevel {
  if (complaints.some((c) => c.urgency === "Critical")) return "Critical";
  if (complaints.some((c) => c.urgency === "High")) return "High";
  if (complaints.some((c) => c.urgency === "Medium")) return "Medium";
  return "Low";
}

function computeRepeatRisk(members: Complaint[]): {
  repeatRisk: RepeatRiskLevel;
  repeatRiskReason: string;
} {
  const timestamps = members
    .map((m) => new Date(m.createdAt).getTime())
    .filter((t) => !Number.isNaN(t));

  let weeksSpan = 1;
  if (timestamps.length >= 2) {
    const minTs = Math.min(...timestamps);
    const maxTs = Math.max(...timestamps);
    const diffDays = Math.max(1, (maxTs - minTs) / (1000 * 60 * 60 * 24));
    weeksSpan = Math.max(1, Math.ceil(diffDays / 7));
  }

  const unresolved = members.filter((m) => m.status !== "Resolved").length;
  const hasHighUrgency = members.some(
    (m) =>
      m.status !== "Resolved" &&
      (m.urgency === "High" || m.urgency === "Critical")
  );

  let repeatRisk: RepeatRiskLevel = "Low";
  if (
    members.length >= 5 ||
    unresolved >= 4 ||
    (unresolved >= 2 && hasHighUrgency)
  ) {
    repeatRisk = "High";
  } else if (members.length >= 3 || unresolved >= 2) {
    repeatRisk = "Medium";
  }

  const weekLabel = `${weeksSpan} ${weeksSpan === 1 ? "week" : "weeks"}`;
  const unresolvedPart =
    unresolved > 0 ? `${unresolved} still open` : "all resolved";
  const repeatRiskReason = `${members.length} complaints in ${weekLabel} · ${unresolvedPart}`;

  return { repeatRisk, repeatRiskReason };
}

function buildGroupFromMembers(
  id: string,
  title: string,
  patternSummary: string,
  verificationSteps: string[],
  members: Complaint[]
): ComplaintGroup {
  const categories = Array.from(
    new Set(members.map((m) => m.category))
  ) as ComplaintCategory[];
  const { repeatRisk, repeatRiskReason } = computeRepeatRisk(members);

  return {
    id,
    title,
    patternSummary,
    complaintIds: members.map((m) => m.id),
    categories,
    openCount: members.filter((m) => m.status === "Open").length,
    investigatingCount: members.filter((m) => m.status === "Investigating")
      .length,
    resolvedCount: members.filter((m) => m.status === "Resolved").length,
    highestUrgency: maxUrgency(members),
    repeatRisk,
    repeatRiskReason,
    commonCauseVerified: false,
    epistemicNotice:
      "Pattern observed across similar symptoms. A shared root cause is NOT proven until verified through administrative or technical inspection.",
    recommendedVerificationSteps: verificationSteps,
  };
}

/**
 * Deterministic, evidence-safe clustering of complaints into repeated groups.
 * Never asserts a proven common cause without verified investigation data.
 */
export function groupSimilarComplaints(
  complaints: Complaint[]
): ComplaintGroup[] {
  const assigned = new Set<string>();
  const groups: ComplaintGroup[] = [];

  for (const template of KNOWN_PATTERNS) {
    const matched = complaints.filter((c) => {
      if (assigned.has(c.id)) return false;
      const lower = c.description.toLowerCase();
      let hits = 0;
      for (const kw of template.keywords) {
        if (lower.includes(kw)) hits++;
      }
      return hits >= 2;
    });

    if (matched.length >= 2) {
      matched.forEach((m) => assigned.add(m.id));
      groups.push(
        buildGroupFromMembers(
          template.id,
          template.title,
          template.patternSummary,
          template.verificationSteps,
          matched
        )
      );
    }
  }

  const remaining = complaints.filter((c) => !assigned.has(c.id));
  const tokenMap = new Map<string, Set<string>>();
  for (const c of remaining) {
    tokenMap.set(c.id, tokenize(`${c.category} ${c.description}`));
  }

  let customCounter = 1;
  for (let i = 0; i < remaining.length; i++) {
    const seed = remaining[i];
    if (assigned.has(seed.id)) continue;

    const seedTokens = tokenMap.get(seed.id) ?? new Set();
    const cluster: Complaint[] = [seed];

    for (let j = i + 1; j < remaining.length; j++) {
      const candidate = remaining[j];
      if (assigned.has(candidate.id)) continue;
      const candTokens = tokenMap.get(candidate.id) ?? new Set();
      const sim = jaccard(seedTokens, candTokens);
      if (
        (seed.category === candidate.category && sim >= 0.14) ||
        sim >= 0.28
      ) {
        cluster.push(candidate);
      }
    }

    if (cluster.length >= 2) {
      cluster.forEach((m) => assigned.add(m.id));
      groups.push(
        buildGroupFromMembers(
          `GRP-CUSTOM-${customCounter++}`,
          `Repeated ${seed.category} Complaints`,
          `${cluster.length} complaints in ${seed.category} share overlapping terms and reported symptoms.`,
          [
            `Review all ${cluster.length} linked complaint descriptions for shared location, system, or timeline.`,
            `Assign the ${seed.category} coordinator to verify whether symptoms stem from one or multiple distinct causes.`,
          ],
          cluster
        )
      );
    }
  }

  return groups;
}
