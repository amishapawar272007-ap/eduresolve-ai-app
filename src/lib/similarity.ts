import type {
  Complaint,
  SimilarComplaintMatch,
  UrgencyLevel,
} from "../types/grievance.ts";
import { extractLocationsFromComplaint } from "./analytics.ts";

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
  "please",
  "regarding",
  "since",
  "also",
  "being",
]);

const CONCEPT_CLUSTERS: Array<{ label: string; terms: string[] }> = [
  {
    label: "payment debit / timeout",
    terms: [
      "debited",
      "debit",
      "timeout",
      "504",
      "gateway",
      "upi",
      "netbanking",
      "refund",
      "receipt",
      "unpaid",
      "payment",
      "reconcile",
      "reconciled",
      "double",
    ],
  },
  {
    label: "scholarship verification delay",
    terms: [
      "scholarship",
      "stipend",
      "merit",
      "matric",
      "minority",
      "bonafide",
      "biometric",
      "renewal",
      "forwarded",
      "aicte",
      "pragati",
      "ebc",
      "desk",
    ],
  },
  {
    label: "classroom projector / AV failure",
    terms: [
      "projector",
      "hdmi",
      "signal",
      "flickers",
      "temp",
      "lamp",
      "dim",
      "remote",
      "speakers",
      "static",
      "buzzing",
      "audio",
    ],
  },
  {
    label: "timetable / lab / cancellation clash",
    terms: [
      "timetable",
      "clash",
      "overlap",
      "lab",
      "batches",
      "merged",
      "workstations",
      "schedule",
      "cancelled",
      "cancellation",
      "extra classes",
    ],
  },
  {
    label: "syllabus / lecture notes / rubric gap",
    terms: [
      "syllabus",
      "rubrics",
      "evaluation",
      "grading",
      "guide",
      "marks",
      "covered",
      "internal",
      "lecture notes",
      "slides",
    ],
  },
  {
    label: "portal / SSO / LMS / email access error",
    terms: [
      "sso",
      "session",
      "token",
      "timeout",
      "mobile",
      "app",
      "pdf",
      "blank",
      "viewer",
      "login",
      "lms",
      "moodle",
      "e-mail",
      "email",
    ],
  },
  {
    label: "hostel utility / mess / geyser / water cut",
    terms: [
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
      "power",
    ],
  },
  {
    label: "campus Wi-Fi / DHCP connectivity drop",
    terms: ["wi-fi", "wifi", "access point", "ssid", "dhcp", "disconnects", "packet"],
  },
  {
    label: "library catalog / hours / e-resource login",
    terms: [
      "library",
      "opac",
      "textbooks",
      "shelf",
      "ieee",
      "springer",
      "e-resource",
      "proxy",
      "reading hall",
    ],
  },
  {
    label: "bus delay / transport route change",
    terms: ["bus", "route", "pickup", "shuttle", "commuters", "stranded"],
  },
  {
    label: "placement eligibility / exam clash",
    terms: ["placement", "eligibility", "cgpa", "recruiter", "drive", "interview", "aptitude"],
  },
  {
    label: "hall ticket / exam seating",
    terms: ["hall ticket", "admit card", "seating", "exam", "supplementary", "revaluation"],
  },
];

function extractMeaningfulTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(tokens);
}

function extractBigrams(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  const bigrams = new Set<string>();
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.add(`${words[i]} ${words[i + 1]}`);
  }
  return bigrams;
}

function getMatchedConcepts(text: string): string[] {
  const lower = text.toLowerCase();
  const matched: string[] = [];
  for (const cluster of CONCEPT_CLUSTERS) {
    const hits = cluster.terms.filter((t) => lower.includes(t));
    if (hits.length >= 2) {
      matched.push(cluster.label);
    }
  }
  return matched;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter++;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Deterministic smart duplicate & semantic similarity detector.
 * Rejects superficial matches and isolates confidential Safety & Security complaints.
 */
export function findSimilarComplaintsDeterministic(
  target: Pick<Complaint, "id" | "category" | "description" | "confidential">,
  historicalComplaints: Complaint[],
  limit = 4
): SimilarComplaintMatch[] {
  if (target.confidential || target.category === "Safety & Security") {
    return [];
  }

  const targetTokens = extractMeaningfulTokens(target.description);
  const targetBigrams = extractBigrams(target.description);
  const targetConcepts = new Set(getMatchedConcepts(target.description));
  const targetLocations = new Set(extractLocationsFromComplaint(target.description));

  const scored: Array<{
    score: number;
    match: SimilarComplaintMatch;
  }> = [];

  for (const candidate of historicalComplaints) {
    if (candidate.id === target.id) continue;
    if (candidate.confidential || candidate.category === "Safety & Security") {
      continue;
    }

    const candTokens = extractMeaningfulTokens(candidate.description);
    const candBigrams = extractBigrams(candidate.description);
    const candConcepts = new Set(getMatchedConcepts(candidate.description));
    const candLocations = new Set(
      extractLocationsFromComplaint(candidate.description)
    );

    const tokenSim = jaccard(targetTokens, candTokens);
    const bigramSim = jaccard(targetBigrams, candBigrams);

    const sharedConcepts = Array.from(targetConcepts).filter((c) =>
      candConcepts.has(c)
    );
    const sharedLocations = Array.from(targetLocations).filter((l) =>
      candLocations.has(l)
    );
    const sharedKeywords = Array.from(targetTokens).filter((t) =>
      candTokens.has(t)
    );

    const hasSpecificOverlap =
      sharedConcepts.length > 0 ||
      sharedLocations.length > 0 ||
      bigramSim >= 0.08 ||
      tokenSim >= 0.22;

    if (!hasSpecificOverlap) continue;

    let rawScore = tokenSim * 55 + bigramSim * 25;
    if (sharedConcepts.length > 0) rawScore += 22;
    if (sharedLocations.length > 0) rawScore += 18;
    if (candidate.category === target.category) rawScore += 8;

    const score = Math.min(99, Math.round(rawScore));
    if (score < 26) continue;

    const matchType: SimilarComplaintMatch["matchType"] =
      score >= 62
        ? "Duplicate"
        : score >= 40
          ? "Semantically Similar"
          : "Related Pattern";

    const commonSymptoms: string[] = [];
    if (sharedConcepts.length > 0) {
      commonSymptoms.push(`Shared issue mechanism: ${sharedConcepts.join(", ")}`);
    }
    if (sharedLocations.length > 0) {
      commonSymptoms.push(`Same campus location/desk: ${sharedLocations.join(", ")}`);
    }
    if (sharedKeywords.length > 0) {
      commonSymptoms.push(
        `Overlapping terms: ${sharedKeywords.slice(0, 5).join(", ")}`
      );
    }

    const keyDifferences: string[] = [];
    if (candidate.category !== target.category) {
      keyDifferences.push(
        `Different submitted categories (${target.category} vs. ${candidate.category})`
      );
    }
    const targetOnlyLocs = Array.from(targetLocations).filter(
      (l) => !candLocations.has(l)
    );
    const candOnlyLocs = Array.from(candLocations).filter(
      (l) => !targetLocations.has(l)
    );
    if (targetOnlyLocs.length > 0 || candOnlyLocs.length > 0) {
      keyDifferences.push(
        `Different locations mentioned (${targetOnlyLocs.join(", ") || "unspecified"} vs. ${candOnlyLocs.join(", ") || "unspecified"})`
      );
    }
    const distinctCandTerms = Array.from(candTokens)
      .filter((t) => !targetTokens.has(t))
      .slice(0, 4);
    if (distinctCandTerms.length > 0) {
      keyDifferences.push(
        `${candidate.id} also specifies: ${distinctCandTerms.join(", ")}`
      );
    }
    if (keyDifferences.length === 0) {
      keyDifferences.push(
        `Submitted separately (${candidate.status} status on ${new Date(
          candidate.createdAt
        ).toLocaleDateString()})`
      );
    }

    const similarityReason =
      sharedConcepts.length > 0
        ? `Shares ${sharedConcepts[0]} symptoms${
            sharedLocations.length > 0 ? ` at ${sharedLocations.join(", ")}` : ""
          } (${score}% semantic match).`
        : sharedLocations.length > 0
          ? `Involves the same location (${sharedLocations.join(", ")}) with overlapping operational symptoms (${score}% match).`
          : `Shares recurring symptom terms (${sharedKeywords.slice(0, 4).join(", ")}) across ${candidate.category} reports (${score}% match).`;

    scored.push({
      score,
      match: {
        complaintId: candidate.id,
        similarityScore: score,
        matchType,
        similarityReason,
        commonSymptoms,
        keyDifferences,
      },
    });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.match);
}

export function classifyPriorityDeterministic(
  description: string,
  category: Complaint["category"],
  similarCount: number
): { urgency: UrgencyLevel; priorityReason: string } {
  const lower = description.toLowerCase();

  if (category === "Safety & Security") {
    const isCriticalSafety =
      /\b(dark|broken|unlocked|unmanned|cctv|intercom|assault|emergency|unsafe|threat)\b/i.test(
        lower
      );
    return {
      urgency: isCriticalSafety ? "Critical" : "High",
      priorityReason:
        "Confidential Safety & Security priority: routed directly to Grievance Coordinator for immediate inspection.",
    };
  }

  const hasSafetyOrOutage =
    /\b(generator|power outage|dark|shock|sparks|fire|emergency|medical|harassment|unsafe)\b/i.test(
      lower
    );
  const hasBlockedExamOrHallTicket =
    /\b(hall ticket|admit card|exam tomorrow|exam in \d|locks my hall ticket|blocked from exam|tomorrow|quiz)\b/i.test(
      lower
    );
  const hasMultiStudentImpact =
    /\b(entire class|multiple students|14 students|60 hostel|18 students|batches|everyone|all students|corridors)\b/i.test(
      lower
    );
  const hasDeadlineOrDebit =
    /\b(deadline|debited|504|timeout|late-fine|fine|6 weeks|28 days|months|blocked|stuck|clash)\b/i.test(
      lower
    );

  if (
    hasSafetyOrOutage ||
    (hasBlockedExamOrHallTicket && (hasDeadlineOrDebit || similarCount >= 2))
  ) {
    return {
      urgency: "Critical",
      priorityReason:
        "Critical priority: safety/infrastructure outage or immediate exam/hall-ticket/quiz access block with high student impact.",
    };
  }

  if (hasDeadlineOrDebit || hasMultiStudentImpact || similarCount >= 3) {
    return {
      urgency: "High",
      priorityReason: `High priority: involves financial debit, looming academic deadline, or affects multiple students (${similarCount} similar historical reports).`,
    };
  }

  if (
    category === "Scholarship" ||
    category === "Examination" ||
    category === "Fees" ||
    category === "Placement" ||
    category === "Hostel" ||
    similarCount >= 1
  ) {
    return {
      urgency: "Medium",
      priorityReason:
        "Medium priority: operational academic/campus service disruption without immediate emergency blackout.",
    };
  }

  return {
    urgency: "Low",
    priorityReason:
      "Low priority: localized convenience or non-urgent operational issue.",
  };
}
