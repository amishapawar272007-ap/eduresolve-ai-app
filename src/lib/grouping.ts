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
  "days",
  "morning",
  "evening",
  "two",
  "three",
  "every",
  "multiple",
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
      "bonafide",
      "concession",
      "biometric",
      "forwarded",
      "aicte",
    ],
    patternSummary:
      "Multiple students report prolonged verification delays, unclear document rejections, or desk-timing barriers across scholarship schemes.",
    verificationSteps: [
      "Audit Scholarship Cell batch register for pending institutional verification packets.",
      "Confirm whether department attendance/bonafide formats match portal upload specs.",
      "Review counter staffing hours against student lab schedules.",
    ],
  },
  {
    id: "GRP-EXAM-FEE",
    title: "Exam & Fee Payment Gateway Reconciliation Failures",
    keywords: [
      "debited",
      "gateway",
      "504",
      "timeout",
      "upi",
      "netbanking",
      "unpaid",
      "hall ticket",
      "receipt",
      "reconciled",
      "convocation",
    ],
    patternSummary:
      "Several fee and examination complaints describe confirmed bank debits paired with gateway timeouts, missing receipts, or locked hall tickets.",
    verificationSteps: [
      "Pull payment gateway transaction settlement logs for reported timeout dates.",
      "Cross-check unsettled debits against ERP student fee ledgers and hall ticket locks.",
      "Verify whether duplicate debits triggered automated reversal or need manual refund.",
    ],
  },
  {
    id: "GRP-PROJECTOR-AV",
    title: "Classroom Projector & AV Hardware Issues",
    keywords: [
      "projector",
      "hdmi",
      "lh-204",
      "sr-102",
      "sh-01",
      "speaker",
      "speakers",
      "static",
      "flickers",
      "dim",
    ],
    patternSummary:
      "Complaints across lecture halls and seminar rooms describe projector thermal shutdowns, loose HDMI ports, dim lamps, and audio static.",
    verificationSteps: [
      "Inspect projector air filters, lamp hours, and HDMI wall-plate couplers in LH-204, SR-102, and SH-01.",
      "Confirm whether multiple failures stem from aging hardware or lack of scheduled preventive cleaning.",
    ],
  },
  {
    id: "GRP-HOSTEL-FACILITY",
    title: "Hostel Water Cuts, Geysers & Mess Quality",
    keywords: [
      "hostel",
      "water supply",
      "geyser",
      "geysers",
      "hot water",
      "mess",
      "chapati",
      "dining",
      "allotment",
      "generator",
    ],
    patternSummary:
      "Hostel residents report morning water pressure drops, non-functional geysers, mess food quality drops, and room allotment/power delays.",
    verificationSteps: [
      "Inspect booster pumps, overhead tank timers, and geyser thermostats across Blocks A, B, and C.",
      "Audit mess contractor kitchen logs and student mess feedback register.",
      "Verify hostel deposit reconciliation against room allotment queue.",
    ],
  },
  {
    id: "GRP-LIBRARY-ACCESS",
    title: "Library Hours, Missing Books & E-Resource Delays",
    keywords: [
      "library",
      "opac",
      "textbooks",
      "missing",
      "ieee",
      "springer",
      "e-resource",
      "proxy",
      "reading hall",
      "shelf",
    ],
    patternSummary:
      "Library complaints cluster around missing cataloged textbooks, unexpected closures during exam prep, and slow remote e-resource proxy logins.",
    verificationSteps: [
      "Conduct shelf-vs-OPAC stock audit for high-demand CS and Engineering reference titles.",
      "Verify extended exam-week reading hall staffing rosters.",
      "Test EZProxy / remote journal authentication latency during evening peak hours.",
    ],
  },
  {
    id: "GRP-WIFI-IT-PORTAL",
    title: "Campus Wi-Fi Drops, SSO/LMS Logins & Email Delays",
    keywords: [
      "wi-fi",
      "wifi",
      "ssid",
      "dhcp",
      "sso",
      "session token",
      "lms",
      "moodle",
      "e-mail",
      "email id",
    ],
    patternSummary:
      "Recurring digital infrastructure issues include morning SSO token errors, Moodle quiz login timeouts, DHCP Wi-Fi drops, and delayed student email provisioning.",
    verificationSteps: [
      "Check SSO and LMS authentication logs during 9:00–10:30 AM and online quiz peaks.",
      "Inspect VLAN DHCP lease pool capacity and Hostel Block B / Block 2 access points.",
      "Review automated student email provisioning queue with admissions ERP.",
    ],
  },
  {
    id: "GRP-TRANSPORT-ROUTES",
    title: "Campus Bus Delays & Unannounced Route Changes",
    keywords: [
      "bus",
      "route",
      "pickup",
      "shuttle",
      "commuters",
      "late",
      "stranded",
      "merged",
    ],
    patternSummary:
      "Commuter complaints point to recurring morning bus delays, unannounced pickup/route merges, and lack of real-time transit alerts.",
    verificationSteps: [
      "Review GPS departure logs for Routes 2, 3, 4, 6, and 7.",
      "Verify backup bus dispatch protocol and 24-hour SMS route-change notifications.",
    ],
  },
  {
    id: "GRP-PLACEMENT-CELL",
    title: "Placement Eligibility Errors & Exam Schedule Clashes",
    keywords: [
      "placement",
      "eligibility",
      "cgpa",
      "recruiter",
      "drive",
      "interview",
      "aptitude",
      "t&p",
      "diploma",
    ],
    patternSummary:
      "Final-year students report outdated CGPA/backlog sync in placement eligibility lists and recruitment slots colliding with university exams or vivas.",
    verificationSteps: [
      "Sync T&P eligibility exports directly with updated Exam Cell revaluation & lateral-entry sheets.",
      "Cross-check company drive dates against the academic exam & practical calendar before confirmation.",
    ],
  },
  {
    id: "GRP-FACULTY-TIMETABLE",
    title: "Timetable Clashes, Cancellations & LMS Content Gaps",
    keywords: [
      "timetable",
      "clash",
      "overlap",
      "extra classes",
      "cancelled",
      "cancellation",
      "rubrics",
      "lecture notes",
      "syllabus",
      "merged",
    ],
    patternSummary:
      "Academic complaints center on overlapping lab/tutorial slots, unannounced class cancellations, short-notice extra classes, and delayed LMS notes/rubrics.",
    verificationSteps: [
      "Review master Section B/C timetable clashes and merged lab batch seating capacity.",
      "Check faculty LMS upload completion for Units 1–4 lecture notes and grading rubrics.",
      "Audit ERP cancellation and extra-class notice compliance.",
    ],
  },
];

const URGENCY_RANK: Record<UrgencyLevel, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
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

function maxUrgency(list: Complaint[]): UrgencyLevel {
  let best: UrgencyLevel = "Low";
  for (const c of list) {
    if (URGENCY_RANK[c.urgency] > URGENCY_RANK[best]) {
      best = c.urgency;
    }
  }
  return best;
}

function computeRepeatRisk(members: Complaint[]): {
  repeatRisk: RepeatRiskLevel;
  repeatRiskReason: string;
} {
  const timestamps = members
    .map((m) => new Date(m.createdAt).getTime())
    .filter((t) => !Number.isNaN(t));

  const minT = timestamps.length > 0 ? Math.min(...timestamps) : Date.now();
  const maxT = timestamps.length > 0 ? Math.max(...timestamps) : Date.now();
  const spanDays = Math.max(1, Math.round((maxT - minT) / (1000 * 60 * 60 * 24)));
  const weeksSpan = Math.max(1, Math.ceil(spanDays / 7));

  const unresolved = members.filter((m) => m.status !== "Resolved").length;
  const hasCriticalOrHigh = members.some(
    (m) => m.urgency === "Critical" || m.urgency === "High"
  );

  let repeatRisk: RepeatRiskLevel = "Low";
  if (
    (members.length >= 5 && unresolved >= 3) ||
    (unresolved >= 4 && hasCriticalOrHigh) ||
    members.some((m) => m.urgency === "Critical" && m.status !== "Resolved")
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

export function estimateStudentsAffectedForGroup(members: Complaint[]): number {
  let multiplier = 4;
  for (const m of members) {
    const lower = m.description.toLowerCase();
    if (
      /\b(entire class|all students|60 hostel|180 first-year|whole batch|batches|hostel block|campus wi-fi|bus route)\b/i.test(
        lower
      )
    ) {
      multiplier = Math.max(multiplier, 14);
    } else if (
      /\b(14 students|12 students|18 students|9 students|section|commuters|residents)\b/i.test(
        lower
      )
    ) {
      multiplier = Math.max(multiplier, 8);
    }
  }
  return Math.max(members.length * 3, members.length * multiplier);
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
  const estimatedStudentsAffected = estimateStudentsAffectedForGroup(members);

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
    estimatedStudentsAffected,
    commonCauseVerified: false,
    epistemicNotice:
      "Pattern observed across similar symptoms. A shared root cause is NOT proven until verified through administrative or technical inspection.",
    recommendedVerificationSteps: verificationSteps,
  };
}

/**
 * Deterministic, evidence-safe clustering of complaints into repeated groups.
 * Confidential Safety & Security complaints intentionally skip normal clustering.
 * Unseen topics stay ungrouped rather than being forced into unrelated clusters.
 */
export function groupSimilarComplaints(
  complaints: Complaint[]
): ComplaintGroup[] {
  const assigned = new Set<string>();
  const groups: ComplaintGroup[] = [];

  // Confidential Safety & Security records skip public/normal clustering
  const eligible = complaints.filter((c) => {
    if (c.confidential || c.category === "Safety & Security") {
      assigned.add(c.id);
      return false;
    }
    return true;
  });

  for (const template of KNOWN_PATTERNS) {
    const matched = eligible.filter((c) => {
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

  const remaining = eligible.filter((c) => !assigned.has(c.id));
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
      // Strict threshold so genuinely unseen topics are NOT forced into unrelated groups
      if (
        (seed.category === candidate.category && sim >= 0.24) ||
        sim >= 0.35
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
