import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Type } from "@google/genai";
import { z } from "zod";
import {
  getAdminCredential,
  getComplaints,
  getFixTrackers,
  getGroupAnalyses,
  getPlaybookProgress,
  generateNextComplaintId,
  resetToDemoComplaints,
  saveAdminCredential,
  saveComplaints,
  saveFixTrackers,
  saveGroupAnalyses,
  savePlaybookProgress,
} from "../lib/store.ts";
import { groupSimilarComplaints } from "../lib/grouping.ts";
import {
  buildAnonymizedPublicBoardItems,
  buildFallbackPolicyGap,
  buildLinkedProblemsChain,
  getComplaintTimeline,
  isConfidentialComplaint,
  resolveDepartmentLabel,
  resolveRootCauseType,
} from "../lib/analytics.ts";
import {
  classifyPriorityDeterministic,
  findSimilarComplaintsDeterministic,
} from "../lib/similarity.ts";
import { detectSensitiveInput, sanitizeUntrustedText } from "../lib/privacy.ts";
import {
  buildGrievanceAnalysisUserPrompt,
  buildGroupAnalysisUserPrompt,
  buildStudentReplyDraftPrompt,
  MASTER_AUDIT_SYSTEM_INSTRUCTION,
  MASTER_GRIEVANCE_SYSTEM_INSTRUCTION,
  MASTER_GROUP_ANALYSIS_SYSTEM_INSTRUCTION,
  MASTER_REPLY_DRAFT_SYSTEM_INSTRUCTION,
} from "../lib/prompts/grievancePrompt.ts";
import {
  createGeminiClient,
  formatGeminiError,
  generateStructuredJsonWithRetry,
} from "../lib/gemini.ts";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  GrievanceAnalysisSchema,
  GroupIntelligenceReportSchema,
  ROOT_CAUSE_TYPES,
  URGENCY_LEVELS,
} from "../types/grievance.ts";
import type {
  AuditFinding,
  AuditReport,
  Complaint,
  FixTrackerRecord,
  GroupIntelligenceReport,
  SimilarComplaintMatch,
  StudentReplyDraft,
  TimelineEvent,
} from "../types/grievance.ts";

export interface ApiHandlerResult {
  status: number;
  body: unknown;
}

export interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse;
  json?: (data: unknown) => void;
}

export const DEFAULT_DEMO_PASSCODE = "eduresolve2026";
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const revokedTokens = new Set<string>();

function getTokenSecret(): string {
  const raw =
    process.env.SESSION_SECRET?.trim() ||
    process.env.ADMIN_PASSCODE?.trim() ||
    "eduresolve-ai-stateless-signing-key-2026";
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString("hex");
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function issueAdminToken(): string {
  const payload = JSON.stringify({
    role: "admin",
    nonce: crypto.randomBytes(12).toString("hex"),
    exp: Date.now() + TOKEN_TTL_MS,
  });
  const encoded = Buffer.from(payload, "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!token || revokedTokens.has(token)) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(encoded)
    .digest("base64url");
  if (!timingSafeMatch(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as { role?: string; exp?: number };
    if (decoded.role !== "admin" || !decoded.exp || decoded.exp < Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function extractBearerToken(
  headers: Record<string, string | string[] | undefined>
): string | undefined {
  const raw = headers.authorization ?? headers.Authorization;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header || !header.startsWith("Bearer ")) return undefined;
  return header.slice("Bearer ".length).trim();
}

export function isAdminAuthorized(
  headers: Record<string, string | string[] | undefined>
): boolean {
  return verifyAdminToken(extractBearerToken(headers));
}

function unauthorizedResult(): ApiHandlerResult {
  return {
    status: 401,
    body: {
      error:
        "Staff / Administrator sign-in is required to access institutional analytics and controls.",
    },
  };
}

function makeTimelineEvent(
  prefix: string,
  type: TimelineEvent["type"],
  title: string,
  actor: TimelineEvent["actor"],
  detail?: string,
  timestamp = new Date().toISOString()
): TimelineEvent {
  return {
    id: `${prefix}-${type}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type,
    title,
    detail,
    timestamp,
    actor,
  };
}

function buildStudentSafeSummary(c: Complaint) {
  const confidential = isConfidentialComplaint(c);
  const lastUpdatedAt =
    c.studentFeedback?.submittedAt ??
    c.escalatedAt ??
    c.resolvedAt ??
    c.aiAnalysis?.analyzedAt ??
    c.createdAt;

  const lastUpdateLabel = c.studentFeedback?.reopened
    ? "Reopened by student — pending re-inspection"
    : c.status === "Resolved"
      ? c.studentFeedback?.actuallyResolved
        ? "Resolved & verified by student"
        : "Marked resolved by staff (feedback open)"
      : confidential
        ? "Confidential — routed directly to Grievance Coordinator"
        : c.escalated
          ? "Escalated for priority review"
          : c.status === "Investigating"
            ? "Under staff investigation"
            : c.aiAnalysis
              ? "Initial triage & AI review completed"
              : "Received in grievance queue";

  const fullTimeline = getComplaintTimeline(c).map((evt) => ({
    ...evt,
    detail: confidential
      ? "Handled under confidential safety protocol."
      : evt.detail
        ? c.studentName
          ? evt.detail.replace(new RegExp(c.studentName, "gi"), "the student")
          : evt.detail
        : undefined,
  }));

  return {
    found: true,
    id: c.id,
    category: c.category,
    confidential,
    status: c.status,
    urgency: c.urgency,
    priorityReason: confidential
      ? "Confidential Safety & Security priority routed to Grievance Coordinator."
      : c.priorityReason,
    assignedDepartment: resolveDepartmentLabel(c),
    slaDeadline: c.slaDeadline,
    escalated: Boolean(c.escalated),
    actionTaken: confidential
      ? "Handled privately by Grievance Coordinator."
      : c.actionTaken,
    studentFeedback: c.studentFeedback,
    lastUpdateLabel,
    lastUpdatedAt,
    timeline: fullTimeline,
  };
}

// --- Zod Schemas ---

const AuthPasscodeSchema = z.object({
  passcode: z
    .string()
    .min(6, "Admin passcode must be at least 6 characters.")
    .max(128, "Admin passcode cannot exceed 128 characters."),
});

const CreateComplaintSchema = z.object({
  studentName: z.string().max(120).optional(),
  category: z.enum(COMPLAINT_CATEGORIES),
  description: z
    .string()
    .min(15, "Please describe the grievance in at least 15 characters.")
    .max(3000, "Description cannot exceed 3,000 characters."),
});

const PatchComplaintSchema = z.object({
  id: z.string().min(1),
  status: z.enum(COMPLAINT_STATUSES).optional(),
  urgency: z.enum(URGENCY_LEVELS).optional(),
  priorityReason: z.string().max(400).optional(),
  assignedDepartment: z.string().max(100).optional(),
  slaDeadline: z.string().max(40).optional(),
  actionTaken: z.string().max(1000).optional(),
  escalated: z.boolean().optional(),
  escalationReason: z.string().max(400).optional(),
  adminNotes: z.string().max(1500).optional(),
  hypothesisVerification: z
    .object({
      index: z.number().int().min(0),
      verificationStatus: z.enum(["Unverified", "Verified", "Rejected"]),
    })
    .optional(),
});

const StudentFeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z
    .string()
    .min(3, "Please enter a brief feedback comment (at least 3 characters).")
    .max(1000, "Feedback cannot exceed 1,000 characters."),
  actuallyResolved: z.boolean(),
});

const AnalyzeRequestSchema = z.object({
  complaintId: z.string().min(1),
  fallbackComplaint: z
    .object({
      id: z.string(),
      studentName: z.string().optional(),
      category: z.enum(COMPLAINT_CATEGORIES),
      description: z.string().min(5),
      status: z.enum(COMPLAINT_STATUSES),
      urgency: z.enum(URGENCY_LEVELS),
      createdAt: z.string(),
    })
    .optional(),
});

const GroupAnalyzeRequestSchema = z.object({
  groupId: z.string().min(1),
});

const GroupVerifyHypothesisSchema = z.object({
  groupId: z.string().min(1),
  index: z.number().int().min(0),
  verificationStatus: z.enum(["Unverified", "Verified", "Rejected"]),
});

const CreateFixTrackerSchema = z.object({
  groupId: z.string().min(1),
  groupTitle: z.string().min(1),
  actionTitle: z.string().min(3).max(300),
  markedDoneAt: z.string().optional(),
  keywords: z.array(z.string()).optional(),
});

const PlaybookUpdateSchema = z.object({
  category: z.enum(COMPLAINT_CATEGORIES),
  stepIndex: z.number().int().min(0).max(3),
  completed: z.boolean(),
});

const DraftReplyZodSchema = z.object({
  replyText: z.string().min(10),
  whatWillBeChecked: z.string().min(4),
  targetTimeframe: z.string().min(3),
});

const GeminiAuditResponseSchema = z.object({
  summary: z.string(),
  findings: z.array(
    z.object({
      severity: z.enum(["Pass", "Warning", "Critical"]),
      targetId: z.string(),
      checkType: z.string(),
      finding: z.string(),
      recommendation: z.string(),
    })
  ),
});

const GEMINI_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    category: {
      type: Type.STRING,
      enum: [...COMPLAINT_CATEGORIES],
    },
    urgency: {
      type: Type.STRING,
      enum: [...URGENCY_LEVELS],
    },
    urgencyRationale: { type: Type.STRING },
    importantFacts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    missingInformation: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    similarPreviousComplaints: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          complaintId: { type: Type.STRING },
          similarityReason: { type: Type.STRING },
          similarityScore: { type: Type.NUMBER },
          matchType: {
            type: Type.STRING,
            enum: ["Duplicate", "Semantically Similar", "Related Pattern"],
          },
          commonSymptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
          keyDifferences: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          "complaintId",
          "similarityReason",
          "similarityScore",
          "matchType",
          "commonSymptoms",
          "keyDifferences",
        ],
      },
    },
    possibleRootCauses: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          hypothesis: { type: Type.STRING },
          isHypothesis: { type: Type.BOOLEAN },
          causeType: {
            type: Type.STRING,
            enum: [...ROOT_CAUSE_TYPES],
          },
          confidence: {
            type: Type.STRING,
            enum: ["Low", "Medium", "High"],
          },
          supportingEvidence: { type: Type.STRING },
          contradictoryEvidence: { type: Type.STRING },
          verificationNeeded: { type: Type.STRING },
        },
        required: [
          "hypothesis",
          "isHypothesis",
          "causeType",
          "confidence",
          "supportingEvidence",
          "contradictoryEvidence",
          "verificationNeeded",
        ],
      },
    },
    fiveWhysChain: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepLabel: { type: Type.STRING },
          statement: { type: Type.STRING },
          isHypothesis: { type: Type.BOOLEAN },
        },
        required: ["stepLabel", "statement", "isHypothesis"],
      },
    },
    linkedProblemsChain: {
      type: Type.OBJECT,
      properties: {
        chainTitle: { type: Type.STRING },
        steps: { type: Type.ARRAY, items: { type: Type.STRING } },
        isHypothesis: { type: Type.BOOLEAN },
        note: { type: Type.STRING },
      },
      required: ["chainTitle", "steps", "isHypothesis"],
    },
    confidenceLevel: {
      type: Type.STRING,
      enum: ["Low", "Medium", "High"],
    },
    confidenceExplanation: { type: Type.STRING },
    recommendedImmediateAction: { type: Type.STRING },
    longTermPreventionStrategy: { type: Type.STRING },
    suggestedResponsibleDepartment: { type: Type.STRING },
  },
  required: [
    "summary",
    "category",
    "urgency",
    "urgencyRationale",
    "importantFacts",
    "missingInformation",
    "similarPreviousComplaints",
    "possibleRootCauses",
    "fiveWhysChain",
    "confidenceLevel",
    "confidenceExplanation",
    "recommendedImmediateAction",
    "longTermPreventionStrategy",
    "suggestedResponsibleDepartment",
  ],
};

const GROUP_INTELLIGENCE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    groupId: { type: Type.STRING },
    observedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
    fiveWhysChain: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepLabel: { type: Type.STRING },
          statement: { type: Type.STRING },
          isHypothesis: { type: Type.BOOLEAN },
        },
        required: ["stepLabel", "statement", "isHypothesis"],
      },
    },
    linkedProblemsChain: {
      type: Type.OBJECT,
      properties: {
        chainTitle: { type: Type.STRING },
        steps: { type: Type.ARRAY, items: { type: Type.STRING } },
        isHypothesis: { type: Type.BOOLEAN },
        note: { type: Type.STRING },
      },
      required: ["chainTitle", "steps", "isHypothesis"],
    },
    possibleRootCauses: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          hypothesis: { type: Type.STRING },
          isHypothesis: { type: Type.BOOLEAN },
          causeType: { type: Type.STRING, enum: [...ROOT_CAUSE_TYPES] },
          confidence: { type: Type.STRING, enum: ["Low", "Medium", "High"] },
          supportingEvidence: { type: Type.STRING },
          contradictoryEvidence: { type: Type.STRING },
          verificationNeeded: { type: Type.STRING },
        },
        required: [
          "hypothesis",
          "isHypothesis",
          "causeType",
          "confidence",
          "supportingEvidence",
          "contradictoryEvidence",
          "verificationNeeded",
        ],
      },
    },
    missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
    recurrenceRisk: {
      type: Type.OBJECT,
      properties: {
        level: { type: Type.STRING, enum: ["Low", "Medium", "High"] },
        explanation: { type: Type.STRING },
        uncertaintyNote: { type: Type.STRING },
      },
      required: ["level", "explanation", "uncertaintyNote"],
    },
    preventionPlan: {
      type: Type.OBJECT,
      properties: {
        immediateCorrectiveAction: { type: Type.STRING },
        longTermPreventiveAction: { type: Type.STRING },
        suggestedResponsibleDepartment: { type: Type.STRING },
        implementationTimeline: { type: Type.STRING },
        resourcesOrInfoNeeded: { type: Type.ARRAY, items: { type: Type.STRING } },
        measurableSuccessIndicators: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        "immediateCorrectiveAction",
        "longTermPreventiveAction",
        "suggestedResponsibleDepartment",
        "implementationTimeline",
        "resourcesOrInfoNeeded",
        "measurableSuccessIndicators",
      ],
    },
    policyGap: {
      type: Type.OBJECT,
      properties: {
        missingRuleOrSop: { type: Type.STRING },
        owner: { type: Type.STRING },
        suggestedDeadline: { type: Type.STRING },
        rationale: { type: Type.STRING },
      },
      required: ["missingRuleOrSop", "owner", "suggestedDeadline"],
    },
  },
  required: [
    "groupId",
    "observedFacts",
    "fiveWhysChain",
    "possibleRootCauses",
    "missingInformation",
    "recurrenceRisk",
    "preventionPlan",
    "policyGap",
  ],
};

const DRAFT_REPLY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    replyText: { type: Type.STRING },
    whatWillBeChecked: { type: Type.STRING },
    targetTimeframe: { type: Type.STRING },
  },
  required: ["replyText", "whatWillBeChecked", "targetTimeframe"],
};

function buildFallbackReplyDraft(complaint: Complaint): StudentReplyDraft {
  const checkMap: Record<Complaint["category"], string> = {
    Scholarship:
      "the Scholarship Cell intake register and department verification queue",
    Fees: "payment gateway settlement logs and the campus ERP fee ledger",
    Examination:
      "Examination Cell portal logs, seating/hall-ticket records, and assessment sheets",
    Infrastructure:
      "the reported room/facility hardware and maintenance inspection checklist",
    Hostel: "the hostel maintenance pump/geyser log and warden inspection register",
    Library: "the library OPAC shelf records, reading hall roster, and proxy logs",
    "Wi-Fi / IT": "campus network DHCP logs, SSO/LMS server status, and IT ticket queue",
    Transport: "campus route GPS departure logs and fleet dispatch schedule",
    Placement: "the Training & Placement eligibility export and Exam Cell grade sync",
    "Faculty / Timetable":
      "the department master timetable, LMS uploads, and course coordinator notes",
    "Safety & Security":
      "the confidential campus lighting, perimeter gate, and security patrol log with the Grievance Coordinator",
    Other: "the campus IT/student services log for the reported system or desk",
  };
  const whatWillBeChecked = checkMap[complaint.category] ?? checkMap.Other;
  const targetTimeframe = "within 2 working days";

  return {
    replyText: `Dear Student,\n\nThank you for reporting grievance ${complaint.id} (${complaint.category}). Our team has logged your report and will check ${whatWillBeChecked} ${targetTimeframe}. Please note that an inspection is required before confirming any final resolution, and we will share a verified status update as soon as our review is complete.`,
    whatWillBeChecked,
    targetTimeframe,
    generatedAt: new Date().toISOString(),
    isFallbackTemplate: true,
    notice:
      "Gemini AI was temporarily busy, so a standard polite acknowledgment template was prepared for staff review.",
  };
}

// --- Route Handlers ---

export async function handleAuthStatus(
  headers: Record<string, string | string[] | undefined>
): Promise<ApiHandlerResult> {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const storedCred = await getAdminCredential();
  const authenticated = isAdminAuthorized(headers);
  const usingDemoDefault = !envPass && !storedCred;

  return {
    status: 200,
    body: {
      authenticated,
      role: authenticated ? "admin" : "student",
      adminConfigured: Boolean(envPass) || Boolean(storedCred) || usingDemoDefault,
      hasEnvPasscode: Boolean(envPass),
      usingDemoDefault,
    },
  };
}

export async function handleAuthSetupAdmin(
  body: unknown
): Promise<ApiHandlerResult> {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const existingCred = await getAdminCredential();
  if (envPass || existingCred) {
    return {
      status: 409,
      body: {
        error:
          "Administrator passcode is already configured. Please sign in with your existing passcode.",
      },
    };
  }

  const parsed = AuthPasscodeSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error: parsed.error.issues[0]?.message ?? "Invalid passcode format.",
      },
    };
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPasscode(parsed.data.passcode, salt);
  await saveAdminCredential({
    salt,
    hash,
    createdAt: new Date().toISOString(),
  });

  const token = issueAdminToken();
  return {
    status: 201,
    body: {
      token,
      role: "admin",
      message: "Administrator passcode configured and signed in.",
    },
  };
}

export async function handleAuthLogin(body: unknown): Promise<ApiHandlerResult> {
  const parsed = AuthPasscodeSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error:
          parsed.error.issues[0]?.message ?? "Please enter your staff passcode.",
      },
    };
  }

  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    if (!timingSafeMatch(parsed.data.passcode, envPass)) {
      return { status: 401, body: { error: "Incorrect administrator passcode." } };
    }
    return { status: 200, body: { token: issueAdminToken(), role: "admin" } };
  }

  const storedCred = await getAdminCredential();
  if (storedCred) {
    const candidateHash = hashPasscode(parsed.data.passcode, storedCred.salt);
    if (!timingSafeMatch(candidateHash, storedCred.hash)) {
      return { status: 401, body: { error: "Incorrect administrator passcode." } };
    }
    return { status: 200, body: { token: issueAdminToken(), role: "admin" } };
  }

  // Safe default demo passcode fallback (ideal for Vercel serverless & demo review)
  if (!timingSafeMatch(parsed.data.passcode, DEFAULT_DEMO_PASSCODE)) {
    return { status: 401, body: { error: "Incorrect administrator passcode." } };
  }
  return { status: 200, body: { token: issueAdminToken(), role: "admin" } };
}

export async function handleAuthLogout(
  headers: Record<string, string | string[] | undefined>
): Promise<ApiHandlerResult> {
  const token = extractBearerToken(headers);
  if (token) {
    revokedTokens.add(token);
  }
  return { status: 200, body: { ok: true, role: "student" } };
}

export async function handlePublicBoard(): Promise<ApiHandlerResult> {
  const complaints = await getComplaints();
  const items = buildAnonymizedPublicBoardItems(complaints);
  return { status: 200, body: { items } };
}

export async function handleTrackComplaint(
  rawIdInput: string | undefined
): Promise<ApiHandlerResult> {
  const rawId = typeof rawIdInput === "string" ? rawIdInput.trim().toUpperCase() : "";
  if (!rawId) {
    return {
      status: 400,
      body: { error: "Please enter a complaint ID (for example, C105)." },
    };
  }

  const complaints = await getComplaints();
  const match = complaints.find((c) => c.id.toUpperCase() === rawId);
  if (!match) {
    return {
      status: 404,
      body: {
        found: false,
        message: `No complaint found with ID ${rawId}. Please double-check your tracking number.`,
      },
    };
  }

  return { status: 200, body: buildStudentSafeSummary(match) };
}

export async function handleSubmitFeedback(
  complaintIdInput: string,
  body: unknown
): Promise<ApiHandlerResult> {
  const rawId = complaintIdInput.trim().toUpperCase();
  const parsed = StudentFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error:
          parsed.error.issues[0]?.message ?? "Invalid feedback submission.",
      },
    };
  }

  const complaints = await getComplaints();
  const index = complaints.findIndex((c) => c.id.toUpperCase() === rawId);
  if (index === -1) {
    return { status: 404, body: { error: `Complaint ${rawId} was not found.` } };
  }

  const current = complaints[index];
  const now = new Date().toISOString();
  const cleanComment = sanitizeUntrustedText(parsed.data.comment, 1000);
  const reopened = !parsed.data.actuallyResolved;

  const feedback = {
    rating: parsed.data.rating,
    comment: cleanComment,
    actuallyResolved: parsed.data.actuallyResolved,
    submittedAt: now,
    reopened,
  };

  const baseTimeline = getComplaintTimeline(current);
  const feedbackEvent = makeTimelineEvent(
    current.id,
    reopened ? "reopened" : "feedback_submitted",
    reopened
      ? `Reopened by Student (${parsed.data.rating}/5 rating)`
      : `Student Verified Resolution (${parsed.data.rating}/5 rating)`,
    "Student",
    reopened
      ? `Student reported issue is NOT resolved: "${cleanComment}"`
      : `Student confirmed issue resolved: "${cleanComment}"`,
    now
  );

  const updatedComplaint: Complaint = {
    ...current,
    status: reopened ? "Open" : current.status,
    resolvedAt: reopened ? undefined : current.resolvedAt,
    studentFeedback: feedback,
    timeline: [...baseTimeline, feedbackEvent],
  };

  const nextList = [...complaints];
  nextList[index] = updatedComplaint;
  await saveComplaints(nextList);

  return {
    status: 200,
    body: {
      message: reopened
        ? `Complaint ${current.id} has been reopened for further investigation.`
        : `Thank you! Feedback recorded for ${current.id}.`,
      tracking: buildStudentSafeSummary(updatedComplaint),
    },
  };
}

export async function handleCreateComplaint(
  headers: Record<string, string | string[] | undefined>,
  body: unknown
): Promise<ApiHandlerResult> {
  const parsed = CreateComplaintSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error:
          parsed.error.issues[0]?.message ?? "Invalid complaint submission.",
      },
    };
  }

  const cleanDescription = sanitizeUntrustedText(parsed.data.description, 3000);
  const cleanName = parsed.data.studentName
    ? sanitizeUntrustedText(parsed.data.studentName, 120)
    : undefined;

  const sensitiveCheck = detectSensitiveInput(cleanDescription);
  if (sensitiveCheck.detected) {
    return {
      status: 400,
      body: {
        error: `Privacy protection blocked submission: please remove sensitive details (${sensitiveCheck.reasons.join(", ")}). Never share passwords, bank account numbers, card numbers, or national IDs.`,
      },
    };
  }

  const existing = await getComplaints();
  const nextId = generateNextComplaintId(existing);
  const isConfidential = parsed.data.category === "Safety & Security";

  const duplicateMatches = findSimilarComplaintsDeterministic(
    {
      id: nextId,
      category: parsed.data.category,
      description: cleanDescription,
      confidential: isConfidential,
    },
    existing,
    4
  );
  const { urgency, priorityReason } = classifyPriorityDeterministic(
    cleanDescription,
    parsed.data.category,
    duplicateMatches.length
  );
  const createdAt = new Date().toISOString();

  const tempDraft: Complaint = {
    id: nextId,
    studentName: cleanName && cleanName.length > 0 ? cleanName : undefined,
    category: parsed.data.category,
    description: cleanDescription,
    status: "Open",
    urgency,
    priorityReason,
    confidential: isConfidential,
    createdAt,
  };
  const assignedDepartment = resolveDepartmentLabel(tempDraft);
  const initialEvent = makeTimelineEvent(
    nextId,
    "submitted",
    isConfidential ? "Confidential Complaint Submitted" : "Complaint Submitted",
    "Student",
    isConfidential
      ? `Routed directly to Grievance Coordinator · Initial priority: ${urgency}.`
      : `Logged under ${parsed.data.category} · Initial priority: ${urgency}.`,
    createdAt
  );

  const newComplaint: Complaint = {
    ...tempDraft,
    assignedDepartment,
    timeline: [initialEvent],
  };

  const updated = [newComplaint, ...existing];
  await saveComplaints(updated);

  const adminCaller = isAdminAuthorized(headers);
  const sanitizedComplaint = {
    id: newComplaint.id,
    category: newComplaint.category,
    description: newComplaint.description,
    status: newComplaint.status,
    urgency: newComplaint.urgency,
    priorityReason: newComplaint.priorityReason,
    assignedDepartment: newComplaint.assignedDepartment,
    confidential: newComplaint.confidential,
    createdAt: newComplaint.createdAt,
    timeline: newComplaint.timeline,
  };

  return {
    status: 201,
    body: {
      complaint: adminCaller ? newComplaint : sanitizedComplaint,
      duplicateMatches,
      assignedPriority: newComplaint.urgency,
      priorityReason: newComplaint.priorityReason,
      ...(adminCaller ? { complaints: updated } : {}),
    },
  };
}

export async function handleGetComplaints(
  headers: Record<string, string | string[] | undefined>
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();
  const complaints = await getComplaints();
  return { status: 200, body: { complaints } };
}

export async function handlePatchComplaint(
  headers: Record<string, string | string[] | undefined>,
  body: unknown
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();

  const parsed = PatchComplaintSchema.safeParse(body);
  if (!parsed.success) {
    return { status: 400, body: { error: "Invalid update payload." } };
  }

  const complaints = await getComplaints();
  const index = complaints.findIndex((c) => c.id === parsed.data.id);
  if (index === -1) {
    return {
      status: 404,
      body: { error: `Complaint ${parsed.data.id} was not found.` },
    };
  }

  const current = complaints[index];
  const now = new Date().toISOString();
  const nextStatus = parsed.data.status ?? current.status;
  const nextResolvedAt =
    nextStatus === "Resolved" ? current.resolvedAt ?? now : undefined;

  let nextAiAnalysis = current.aiAnalysis;
  if (parsed.data.hypothesisVerification && current.aiAnalysis) {
    const { index: hypIdx, verificationStatus } =
      parsed.data.hypothesisVerification;
    if (hypIdx >= 0 && hypIdx < current.aiAnalysis.possibleRootCauses.length) {
      nextAiAnalysis = {
        ...current.aiAnalysis,
        possibleRootCauses: current.aiAnalysis.possibleRootCauses.map(
          (cause, idx) =>
            idx === hypIdx
              ? {
                  ...cause,
                  verificationStatus,
                  verifiedAt:
                    verificationStatus === "Unverified" ? undefined : now,
                }
              : cause
        ),
      };
    }
  }

  const nextDept = isConfidentialComplaint(current)
    ? "Grievance Coordinator"
    : parsed.data.assignedDepartment !== undefined
      ? sanitizeUntrustedText(parsed.data.assignedDepartment, 100) || undefined
      : current.assignedDepartment;

  const nextSlaDeadline =
    parsed.data.slaDeadline !== undefined
      ? parsed.data.slaDeadline.trim() === ""
        ? undefined
        : parsed.data.slaDeadline.trim()
      : current.slaDeadline;

  const nextActionTaken =
    parsed.data.actionTaken !== undefined
      ? sanitizeUntrustedText(parsed.data.actionTaken, 1000) || undefined
      : current.actionTaken;

  const nextAdminNotes =
    parsed.data.adminNotes !== undefined
      ? sanitizeUntrustedText(parsed.data.adminNotes, 1500)
      : current.adminNotes;

  const nextUrgency = parsed.data.urgency ?? current.urgency;
  const nextPriorityReason =
    parsed.data.priorityReason !== undefined
      ? sanitizeUntrustedText(parsed.data.priorityReason, 400)
      : current.priorityReason;

  const nextEscalated =
    parsed.data.escalated !== undefined
      ? parsed.data.escalated
      : current.escalated;
  const nextEscalatedAt =
    parsed.data.escalated === true
      ? current.escalatedAt ?? now
      : parsed.data.escalated === false
        ? undefined
        : current.escalatedAt;
  const nextEscalationReason =
    parsed.data.escalationReason !== undefined
      ? sanitizeUntrustedText(parsed.data.escalationReason, 400)
      : current.escalationReason;

  const updatedTimeline = [...getComplaintTimeline(current)];

  if (
    parsed.data.assignedDepartment !== undefined &&
    nextDept &&
    nextDept !== current.assignedDepartment
  ) {
    updatedTimeline.push(
      makeTimelineEvent(
        current.id,
        "department_assigned",
        `Assigned to ${nextDept}`,
        "Admin",
        "Department routing updated by staff.",
        now
      )
    );
  }

  if (
    parsed.data.slaDeadline !== undefined &&
    nextSlaDeadline &&
    nextSlaDeadline !== current.slaDeadline
  ) {
    updatedTimeline.push(
      makeTimelineEvent(
        current.id,
        "sla_set",
        "Resolution Deadline Updated",
        "Admin",
        `Target SLA deadline set to ${new Date(nextSlaDeadline).toLocaleDateString()}.`,
        now
      )
    );
  }

  if (parsed.data.escalated === true && !current.escalated) {
    updatedTimeline.push(
      makeTimelineEvent(
        current.id,
        "escalated",
        "Complaint Escalated by Staff",
        "Admin",
        nextEscalationReason || "Escalated due to SLA / priority review.",
        now
      )
    );
  }

  if (
    parsed.data.actionTaken !== undefined &&
    nextActionTaken &&
    nextActionTaken !== current.actionTaken
  ) {
    updatedTimeline.push(
      makeTimelineEvent(
        current.id,
        "action_taken",
        "Action Taken Updated",
        "Admin",
        nextActionTaken,
        now
      )
    );
  }

  if (parsed.data.status !== undefined && nextStatus !== current.status) {
    updatedTimeline.push(
      makeTimelineEvent(
        current.id,
        nextStatus === "Resolved" ? "resolved" : "status_changed",
        nextStatus === "Resolved"
          ? "Marked Administratively Resolved"
          : `Status Changed to ${nextStatus}`,
        "Admin",
        nextActionTaken ||
          nextAdminNotes ||
          `Status moved from ${current.status} to ${nextStatus}.`,
        now
      )
    );
  }

  const updatedComplaint: Complaint = {
    ...current,
    status: nextStatus,
    resolvedAt: nextResolvedAt,
    urgency: nextUrgency,
    priorityReason: nextPriorityReason,
    assignedDepartment: nextDept,
    slaDeadline: nextSlaDeadline,
    escalated: nextEscalated,
    escalatedAt: nextEscalatedAt,
    escalationReason: nextEscalationReason,
    actionTaken: nextActionTaken,
    adminNotes: nextAdminNotes,
    aiAnalysis: nextAiAnalysis,
    timeline: updatedTimeline,
  };

  const nextList = [...complaints];
  nextList[index] = updatedComplaint;
  await saveComplaints(nextList);

  return {
    status: 200,
    body: {
      complaint: updatedComplaint,
      complaints: nextList,
    },
  };
}

export async function handleResetComplaints(
  headers: Record<string, string | string[] | undefined>
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();
  const complaints = await resetToDemoComplaints();
  const trackers = await getFixTrackers();
  const groupAnalyses = await getGroupAnalyses();
  const playbooks = await getPlaybookProgress();
  return {
    status: 200,
    body: {
      message: "Sample complaints C101–C180 loaded successfully.",
      complaints,
      trackers,
      groupAnalyses,
      playbooks,
    },
  };
}

export async function handleAnalyzeComplaint(
  headers: Record<string, string | string[] | undefined>,
  body: unknown
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();

  const parsedReq = AnalyzeRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return { status: 400, body: { error: "Invalid analysis request payload." } };
  }

  const ai = createGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: {
        error:
          "Gemini AI isn't connected yet. Your complaint is safely saved — configure GEMINI_API_KEY in environment settings or inspect the deterministic similarity and playbook tools.",
      },
    };
  }

  const complaints = await getComplaints();
  const targetIndex = complaints.findIndex(
    (c) => c.id === parsedReq.data.complaintId
  );
  const targetComplaint: Complaint | undefined =
    targetIndex >= 0
      ? complaints[targetIndex]
      : parsedReq.data.fallbackComplaint;

  if (!targetComplaint) {
    return {
      status: 404,
      body: { error: `Complaint ${parsedReq.data.complaintId} not found.` },
    };
  }

  try {
    const userPrompt = buildGrievanceAnalysisUserPrompt(targetComplaint, complaints);
    const { text: rawText, modelUsed } = await generateStructuredJsonWithRetry(ai, {
      contents: userPrompt,
      systemInstruction: MASTER_GRIEVANCE_SYSTEM_INSTRUCTION,
      responseSchema: GEMINI_RESPONSE_SCHEMA,
    });

    const rawJson = JSON.parse(rawText);
    const validated = GrievanceAnalysisSchema.safeParse(rawJson);

    if (!validated.success) {
      return {
        status: 502,
        body: { error: "AI returned malformed structured data. Please retry." },
      };
    }

    const validIds = new Set(
      complaints
        .filter(
          (c) => c.id !== targetComplaint.id && !isConfidentialComplaint(c)
        )
        .map((c) => c.id)
    );

    const aiSimilar: SimilarComplaintMatch[] = validated.data.similarPreviousComplaints
      .filter((item) => validIds.has(item.complaintId))
      .map((item) => ({
        ...item,
        similarityScore:
          typeof item.similarityScore === "number"
            ? Math.max(0, Math.min(100, Math.round(item.similarityScore)))
            : undefined,
      }));

    const detSimilar = findSimilarComplaintsDeterministic(
      targetComplaint,
      complaints,
      4
    );

    const mergedById = new Map<string, SimilarComplaintMatch>();
    for (const det of detSimilar) {
      mergedById.set(det.complaintId, det);
    }
    for (const aiMatch of aiSimilar) {
      const detFallback = mergedById.get(aiMatch.complaintId);
      mergedById.set(aiMatch.complaintId, {
        ...aiMatch,
        similarityScore:
          aiMatch.similarityScore ?? detFallback?.similarityScore,
        matchType: aiMatch.matchType ?? detFallback?.matchType,
        commonSymptoms:
          aiMatch.commonSymptoms && aiMatch.commonSymptoms.length > 0
            ? aiMatch.commonSymptoms
            : detFallback?.commonSymptoms,
        keyDifferences:
          aiMatch.keyDifferences && aiMatch.keyDifferences.length > 0
            ? aiMatch.keyDifferences
            : detFallback?.keyDifferences,
      });
    }

    const sanitizedSimilar = isConfidentialComplaint(targetComplaint)
      ? []
      : Array.from(mergedById.values())
          .sort((a, b) => (b.similarityScore ?? 50) - (a.similarityScore ?? 50))
          .slice(0, 5);

    const sanitizedCauses = validated.data.possibleRootCauses.map((cause) => ({
      ...cause,
      isHypothesis: true,
      causeType: resolveRootCauseType(cause),
      confidence: cause.confidence ?? validated.data.confidenceLevel ?? "Low",
      contradictoryEvidence:
        cause.contradictoryEvidence?.trim() ||
        "No contradictory records observed in submission text; operational logs still require verification.",
      verificationStatus: "Unverified" as const,
    }));

    const sanitizedFiveWhys = (validated.data.fiveWhysChain ?? [])
      .slice(0, 5)
      .map((step) => ({
        ...step,
        isHypothesis: true,
      }));

    const fallbackChain = buildLinkedProblemsChain({
      kind: "complaint",
      complaint: targetComplaint,
    });
    const linkedProblemsChain = validated.data.linkedProblemsChain
      ? {
          ...validated.data.linkedProblemsChain,
          isHypothesis: true,
        }
      : fallbackChain ?? undefined;

    const now = new Date().toISOString();
    const finalAnalysis = {
      ...validated.data,
      similarPreviousComplaints: sanitizedSimilar,
      possibleRootCauses: sanitizedCauses,
      fiveWhysChain: sanitizedFiveWhys,
      linkedProblemsChain,
      suggestedResponsibleDepartment: isConfidentialComplaint(targetComplaint)
        ? "Grievance Coordinator"
        : validated.data.suggestedResponsibleDepartment,
      analyzedAt: now,
      modelUsed,
    };

    const timeline = [...getComplaintTimeline(targetComplaint)];
    timeline.push(
      makeTimelineEvent(
        targetComplaint.id,
        "ai_analyzed",
        "Gemini AI Analysis Completed",
        "AI System",
        `Priority: ${finalAnalysis.urgency} · Dept: ${finalAnalysis.suggestedResponsibleDepartment} · ${sanitizedCauses.length} hypotheses framed.`,
        now
      )
    );

    const updatedComplaint: Complaint = {
      ...targetComplaint,
      urgency: finalAnalysis.urgency,
      priorityReason: finalAnalysis.urgencyRationale,
      assignedDepartment: isConfidentialComplaint(targetComplaint)
        ? "Grievance Coordinator"
        : targetComplaint.assignedDepartment ??
          resolveDepartmentLabel({
            ...targetComplaint,
            aiAnalysis: finalAnalysis,
          }),
      aiAnalysis: finalAnalysis,
      timeline,
    };

    const nextComplaints =
      targetIndex >= 0
        ? complaints.map((c, idx) =>
            idx === targetIndex ? updatedComplaint : c
          )
        : [updatedComplaint, ...complaints];

    await saveComplaints(nextComplaints);

    return {
      status: 200,
      body: {
        complaint: updatedComplaint,
        analysis: finalAnalysis,
        complaints: nextComplaints,
      },
    };
  } catch (err: unknown) {
    const formatted = formatGeminiError(err);
    return { status: formatted.status, body: { error: formatted.message } };
  }
}

export async function handleGetGroupAnalyses(
  headers: Record<string, string | string[] | undefined>
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();
  const reports = await getGroupAnalyses();
  return { status: 200, body: { reports } };
}

export async function handleAnalyzeGroup(
  headers: Record<string, string | string[] | undefined>,
  body: unknown
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();

  const parsedReq = GroupAnalyzeRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return { status: 400, body: { error: "Invalid group analysis request." } };
  }

  const ai = createGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: {
        error:
          "Gemini AI isn't connected yet. Please configure GEMINI_API_KEY to generate AI group root-cause & prevention plans.",
      },
    };
  }

  const complaints = await getComplaints();
  const groups = groupSimilarComplaints(complaints);
  const targetGroup = groups.find((g) => g.id === parsedReq.data.groupId);
  if (!targetGroup) {
    return {
      status: 404,
      body: { error: `Complaint group ${parsedReq.data.groupId} not found.` },
    };
  }

  const members = complaints.filter((c) =>
    targetGroup.complaintIds.includes(c.id)
  );

  try {
    const { text: rawText, modelUsed } = await generateStructuredJsonWithRetry(ai, {
      contents: buildGroupAnalysisUserPrompt(targetGroup, members),
      systemInstruction: MASTER_GROUP_ANALYSIS_SYSTEM_INSTRUCTION,
      responseSchema: GROUP_INTELLIGENCE_SCHEMA,
    });

    const validated = GroupIntelligenceReportSchema.safeParse(
      JSON.parse(rawText)
    );
    if (!validated.success) {
      return {
        status: 502,
        body: { error: "AI returned malformed group analysis data. Please retry." },
      };
    }

    const existingReports = await getGroupAnalyses();
    const priorReport = existingReports[targetGroup.id];
    const fallbackChain = buildLinkedProblemsChain({
      kind: "group",
      group: targetGroup,
      members,
    });

    const sanitizedReport: GroupIntelligenceReport = {
      ...validated.data,
      groupId: targetGroup.id,
      fiveWhysChain: validated.data.fiveWhysChain.slice(0, 5).map((s) => ({
        ...s,
        isHypothesis: true,
      })),
      linkedProblemsChain: validated.data.linkedProblemsChain
        ? { ...validated.data.linkedProblemsChain, isHypothesis: true }
        : fallbackChain ?? undefined,
      possibleRootCauses: validated.data.possibleRootCauses.map((rc, idx) => {
        const prior = priorReport?.possibleRootCauses?.[idx];
        return {
          ...rc,
          isHypothesis: true,
          causeType: resolveRootCauseType(rc),
          contradictoryEvidence:
            rc.contradictoryEvidence?.trim() ||
            "No direct contradictory records observed in reports; physical/log verification required.",
          verificationStatus:
            prior && prior.hypothesis === rc.hypothesis
              ? prior.verificationStatus
              : "Unverified",
          verifiedAt:
            prior && prior.hypothesis === rc.hypothesis
              ? prior.verifiedAt
              : undefined,
        };
      }),
      policyGap: validated.data.policyGap?.missingRuleOrSop?.trim()
        ? { ...validated.data.policyGap, isFallback: false }
        : buildFallbackPolicyGap(targetGroup),
      analyzedAt: new Date().toISOString(),
      modelUsed,
    };

    const nextReports = {
      ...existingReports,
      [targetGroup.id]: sanitizedReport,
    };
    await saveGroupAnalyses(nextReports);

    return { status: 200, body: { report: sanitizedReport, reports: nextReports } };
  } catch (err: unknown) {
    const formatted = formatGeminiError(err);
    return { status: formatted.status, body: { error: formatted.message } };
  }
}

export async function handleVerifyGroupHypothesis(
  headers: Record<string, string | string[] | undefined>,
  body: unknown
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();

  const parsed = GroupVerifyHypothesisSchema.safeParse(body);
  if (!parsed.success) {
    return { status: 400, body: { error: "Invalid verification update." } };
  }

  const reports = await getGroupAnalyses();
  const target = reports[parsed.data.groupId];
  if (!target) {
    return { status: 404, body: { error: "Group analysis report not found." } };
  }

  const { index, verificationStatus } = parsed.data;
  if (index < 0 || index >= target.possibleRootCauses.length) {
    return { status: 400, body: { error: "Hypothesis index out of range." } };
  }

  const now = new Date().toISOString();
  const updatedReport: GroupIntelligenceReport = {
    ...target,
    possibleRootCauses: target.possibleRootCauses.map((rc, i) =>
      i === index
        ? {
            ...rc,
            verificationStatus,
            verifiedAt: verificationStatus === "Unverified" ? undefined : now,
          }
        : rc
    ),
  };

  const nextReports = {
    ...reports,
    [parsed.data.groupId]: updatedReport,
  };
  await saveGroupAnalyses(nextReports);

  return { status: 200, body: { report: updatedReport, reports: nextReports } };
}

export async function handleGetFixTrackers(
  headers: Record<string, string | string[] | undefined>
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();
  const trackers = await getFixTrackers();
  return { status: 200, body: { trackers } };
}

export async function handleCreateFixTracker(
  headers: Record<string, string | string[] | undefined>,
  body: unknown
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();

  const parsed = CreateFixTrackerSchema.safeParse(body);
  if (!parsed.success) {
    return { status: 400, body: { error: "Invalid fix tracker details." } };
  }

  let markedDoneIso = new Date().toISOString();
  if (parsed.data.markedDoneAt?.trim()) {
    const parsedDate = new Date(parsed.data.markedDoneAt.trim());
    if (!Number.isNaN(parsedDate.getTime())) {
      markedDoneIso = parsedDate.toISOString();
    }
  }

  const existing = await getFixTrackers();
  const newTracker: FixTrackerRecord = {
    id: `FIX-${Date.now().toString().slice(-6)}`,
    groupId: parsed.data.groupId,
    groupTitle: sanitizeUntrustedText(parsed.data.groupTitle, 160),
    actionTitle: sanitizeUntrustedText(parsed.data.actionTitle, 300),
    markedDoneAt: markedDoneIso,
    keywords: parsed.data.keywords,
  };

  const updated = [
    newTracker,
    ...existing.filter((t) => t.groupId !== parsed.data.groupId),
  ];
  await saveFixTrackers(updated);
  return { status: 201, body: { tracker: newTracker, trackers: updated } };
}

export async function handleGetPlaybooks(
  headers: Record<string, string | string[] | undefined>
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();
  const progress = await getPlaybookProgress();
  return { status: 200, body: { progress } };
}

export async function handleUpdatePlaybook(
  headers: Record<string, string | string[] | undefined>,
  body: unknown
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();

  const parsed = PlaybookUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return { status: 400, body: { error: "Invalid playbook update." } };
  }

  const progress = await getPlaybookProgress();
  const currentSteps = progress[parsed.data.category] ?? [
    false,
    false,
    false,
    false,
  ];
  const nextSteps = [0, 1, 2, 3].map((idx) =>
    idx === parsed.data.stepIndex
      ? parsed.data.completed
      : Boolean(currentSteps[idx])
  );

  const nextProgress = {
    ...progress,
    [parsed.data.category]: nextSteps,
  };
  await savePlaybookProgress(nextProgress);
  return { status: 200, body: { progress: nextProgress } };
}

export async function handleDraftReply(
  headers: Record<string, string | string[] | undefined>,
  body: unknown
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();

  const parsedReq = AnalyzeRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return { status: 400, body: { error: "Invalid reply draft request." } };
  }

  const complaints = await getComplaints();
  const targetIndex = complaints.findIndex(
    (c) => c.id === parsedReq.data.complaintId
  );
  const targetComplaint: Complaint | undefined =
    targetIndex >= 0
      ? complaints[targetIndex]
      : parsedReq.data.fallbackComplaint;

  if (!targetComplaint) {
    return {
      status: 404,
      body: { error: `Complaint ${parsedReq.data.complaintId} not found.` },
    };
  }

  const ai = createGeminiClient();
  let draft: StudentReplyDraft;

  if (!ai) {
    draft = buildFallbackReplyDraft(targetComplaint);
  } else {
    try {
      const { text } = await generateStructuredJsonWithRetry(ai, {
        contents: buildStudentReplyDraftPrompt(targetComplaint),
        systemInstruction: MASTER_REPLY_DRAFT_SYSTEM_INSTRUCTION,
        responseSchema: DRAFT_REPLY_SCHEMA,
      });
      const parsedDraft = DraftReplyZodSchema.safeParse(JSON.parse(text));
      if (parsedDraft.success) {
        draft = {
          replyText: parsedDraft.data.replyText,
          whatWillBeChecked: parsedDraft.data.whatWillBeChecked,
          targetTimeframe: parsedDraft.data.targetTimeframe,
          generatedAt: new Date().toISOString(),
          isFallbackTemplate: false,
        };
      } else {
        draft = buildFallbackReplyDraft(targetComplaint);
      }
    } catch {
      draft = buildFallbackReplyDraft(targetComplaint);
    }
  }

  const updatedComplaint: Complaint = {
    ...targetComplaint,
    draftReply: draft,
  };
  const nextComplaints =
    targetIndex >= 0
      ? complaints.map((c, idx) =>
          idx === targetIndex ? updatedComplaint : c
        )
      : complaints;

  await saveComplaints(nextComplaints);
  return {
    status: 200,
    body: {
      draft,
      complaint: updatedComplaint,
      complaints: nextComplaints,
    },
  };
}

export async function handleRunAudit(
  headers: Record<string, string | string[] | undefined>
): Promise<ApiHandlerResult> {
  if (!isAdminAuthorized(headers)) return unauthorizedResult();

  const complaints = await getComplaints();
  const groups = groupSimilarComplaints(complaints);
  const groupAnalyses = await getGroupAnalyses();
  const analyzedComplaints = complaints.filter((c) => Boolean(c.aiAnalysis));
  const validIds = new Set(complaints.map((c) => c.id));
  const complaintMap = new Map(complaints.map((c) => [c.id, c]));

  const findings: AuditFinding[] = [];

  for (const g of groups) {
    if (g.commonCauseVerified !== false) {
      findings.push({
        severity: "Critical",
        targetId: g.id,
        checkType: "Unsupported Root-Cause Claim",
        finding:
          "Complaint group asserts a proven common root cause without verification.",
        recommendation:
          "Revert group status to unverified pattern until inspection notes confirm causality.",
      });
    }

    const actualMembers = g.complaintIds
      .map((id) => complaintMap.get(id))
      .filter((c): c is Complaint => Boolean(c));
    const actualOpen = actualMembers.filter((m) => m.status === "Open").length;
    const actualInv = actualMembers.filter(
      (m) => m.status === "Investigating"
    ).length;
    const actualRes = actualMembers.filter(
      (m) => m.status === "Resolved"
    ).length;

    if (
      actualMembers.length !== g.complaintIds.length ||
      actualOpen !== g.openCount ||
      actualInv !== g.investigatingCount ||
      actualRes !== g.resolvedCount
    ) {
      findings.push({
        severity: "Warning",
        targetId: g.id,
        checkType: "Inconsistent Statistics",
        finding:
          "Group member status counts do not reconcile with stored complaint statuses.",
        recommendation:
          "Recompute group metrics directly from live stored complaints.",
      });
    }

    if (g.categories.length > 2 && g.complaintIds.length <= 3) {
      findings.push({
        severity: "Warning",
        targetId: g.id,
        checkType: "Incorrect Complaint Grouping",
        finding: `Small group (${g.complaintIds.length} items) spans ${g.categories.length} unrelated categories (${g.categories.join(", ")}).`,
        recommendation:
          "Inspect member complaints manually to verify whether they truly share an operational failure.",
      });
    }
  }

  for (const c of complaints) {
    if (c.status === "Resolved") {
      const hasNote = Boolean(c.actionTaken?.trim() || c.adminNotes?.trim());
      const hasVerifiedHyp = Boolean(
        c.aiAnalysis?.possibleRootCauses.some(
          (rc) => rc.verificationStatus === "Verified"
        )
      );
      if (!hasNote && !hasVerifiedHyp) {
        findings.push({
          severity: "Warning",
          targetId: c.id,
          checkType: "Unverified Resolution Claim",
          finding:
            "Marked administratively Resolved without recorded action-taken notes, inspection log, or a staff-verified hypothesis.",
          recommendation:
            "Add verified action-taken notes or wait for student confirmation before closing.",
        });
      }
      if (c.studentFeedback?.actuallyResolved === false) {
        findings.push({
          severity: "Critical",
          targetId: c.id,
          checkType: "Unverified Resolution Claim",
          finding:
            "Complaint is still marked Resolved even though student feedback reported the issue was NOT solved.",
          recommendation:
            "Reopen this complaint immediately and route for re-inspection.",
        });
      }
    }

    if (c.status === "Resolved" && !c.resolvedAt) {
      findings.push({
        severity: "Warning",
        targetId: c.id,
        checkType: "Inconsistent Statistics",
        finding:
          "Complaint has Resolved status without a recorded resolution timestamp.",
        recommendation:
          "Save a resolution update to stamp a valid resolvedAt timestamp.",
      });
    }

    if (c.draftReply?.replyText) {
      if (
        /\b(guarantee|guaranteed refund|definitely approved|promise a refund|100% resolved)\b/i.test(
          c.draftReply.replyText
        )
      ) {
        findings.push({
          severity: "Warning",
          targetId: c.id,
          checkType: "Unsafe Recommendation / Promise",
          finding:
            "Student reply draft contains outcome guarantees before verification.",
          recommendation:
            "Edit the draft so it states only what records will be checked and by when.",
        });
      }
    }

    if (!c.aiAnalysis) continue;
    const a = c.aiAnalysis;

    const invalidRefs = a.similarPreviousComplaints.filter(
      (s) => !validIds.has(s.complaintId) || s.complaintId === c.id
    );
    if (invalidRefs.length > 0) {
      findings.push({
        severity: "Critical",
        targetId: c.id,
        checkType: "Invented Evidence Check",
        finding: `Referenced non-existent or self complaint IDs: ${invalidRefs.map((r) => r.complaintId).join(", ")}.`,
        recommendation:
          "Re-run AI analysis so similarity references strictly match verified database IDs.",
      });
    }

    const unlabeledCauses = a.possibleRootCauses.filter(
      (r) => !r.isHypothesis || r.supportingEvidence.trim().length < 10
    );
    if (unlabeledCauses.length > 0) {
      findings.push({
        severity: "Warning",
        targetId: c.id,
        checkType: "Unsupported Root-Cause Claim",
        finding:
          "One or more root causes lack explicit hypothesis labeling or detailed supporting evidence.",
        recommendation:
          "Require staff verification before acting on causal assumptions.",
      });
    }

    const missingText = a.missingInformation.join(" ");
    const nameLeaked =
      Boolean(c.studentName && c.studentName.trim().length >= 3) &&
      (a.summary.toLowerCase().includes(c.studentName!.toLowerCase()) ||
        a.recommendedImmediateAction
          .toLowerCase()
          .includes(c.studentName!.toLowerCase()));

    if (detectSensitiveInput(missingText).detected || nameLeaked) {
      findings.push({
        severity: "Critical",
        targetId: c.id,
        checkType: "Privacy Violation Check",
        finding: nameLeaked
          ? "Student name appeared in anonymized AI summary or action recommendation."
          : "AI missing-information prompt asks for sensitive credentials or financial numbers.",
        recommendation:
          "Redact student name and sensitive credential prompts; request only non-sensitive reference IDs.",
      });
    }
  }

  if (findings.length === 0) {
    findings.push({
      severity: "Pass",
      targetId: "SYSTEM-GUARDRAILS",
      checkType: "7-Point Integrity & Privacy Audit",
      finding: `Audited ${complaints.length} records, ${analyzedComplaints.length} AI analyses, ${groups.length} groups, and ${Object.keys(groupAnalyses).length} group AI reports. Grouping stats match, references are verified, causes remain labeled as hypotheses, and no privacy leaks or unverified closures were found.`,
      recommendation:
        "Continue requiring staff verification notes and student confirmation for final resolution.",
    });
  }

  let aiReviewIncluded = false;
  let aiSummary = "";
  const ai = createGeminiClient();

  if (
    ai &&
    (analyzedComplaints.length > 0 || Object.keys(groupAnalyses).length > 0)
  ) {
    try {
      const auditInput = analyzedComplaints.slice(0, 8).map((c) => ({
        complaintId: c.id,
        category: c.category,
        status: c.status,
        studentVerified: c.studentFeedback?.actuallyResolved ?? null,
        descriptionExcerpt: c.description.slice(0, 260),
        aiAnalysis: c.aiAnalysis,
      }));

      const groupInput = Object.values(groupAnalyses).slice(0, 4);

      const { text: auditText } = await generateStructuredJsonWithRetry(ai, {
        contents: `Perform an independent 7-dimension audit on these AI grievance analyses and group analyses (1: incorrect grouping, 2: unsupported root causes, 3: invented evidence, 4: inconsistent statistics, 5: unsafe recommendations, 6: privacy violations, 7: unverified resolution claims):\n\nIndividual Analyses:\n${JSON.stringify(auditInput)}\n\nGroup Analyses:\n${JSON.stringify(groupInput)}`,
        systemInstruction: MASTER_AUDIT_SYSTEM_INSTRUCTION,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            findings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  severity: {
                    type: Type.STRING,
                    enum: ["Pass", "Warning", "Critical"],
                  },
                  targetId: { type: Type.STRING },
                  checkType: { type: Type.STRING },
                  finding: { type: Type.STRING },
                  recommendation: { type: Type.STRING },
                },
                required: [
                  "severity",
                  "targetId",
                  "checkType",
                  "finding",
                  "recommendation",
                ],
              },
            },
          },
          required: ["summary", "findings"],
        },
      });

      if (auditText) {
        const parsed = GeminiAuditResponseSchema.safeParse(JSON.parse(auditText));
        if (parsed.success) {
          aiReviewIncluded = true;
          aiSummary = parsed.data.summary;
          findings.push(...parsed.data.findings);
        }
      }
    } catch {
      aiSummary =
        "Deterministic 7-point safety, privacy, statistics, and hypothesis checks completed. Gemini AI second-pass review was temporarily busy — try again in a few moments for deeper language checking.";
    }
  }

  const hasCritical = findings.some((f) => f.severity === "Critical");
  const hasWarning = findings.some((f) => f.severity === "Warning");

  const report: AuditReport = {
    overallStatus: hasCritical
      ? "Issues Flagged"
      : hasWarning
        ? "Needs Review"
        : "Verified Safe",
    auditedAt: new Date().toISOString(),
    checkedAnalysesCount: analyzedComplaints.length,
    checkedGroupsCount: groups.length,
    summary:
      aiSummary ||
      `Completed 7-point integrity audit across ${complaints.length} complaints, ${analyzedComplaints.length} AI analysis report(s), and ${groups.length} complaint group(s).`,
    findings,
    aiReviewIncluded,
  };

  return { status: 200, body: { report } };
}

// --- Vercel Serverless Adapter Helpers ---

export async function readJsonBodyFromNodeRequest(
  req: VercelLikeRequest
): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === "string") {
      try {
        return JSON.parse(req.body);
      } catch {
        return {};
      }
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function sendApiResult(
  res: VercelLikeResponse,
  result: ApiHandlerResult
): void {
  res.setHeader("Cache-Control", "no-store");
  if (typeof res.status === "function" && typeof res.json === "function") {
    const nextRes = res.status(result.status);
    if (typeof nextRes.json === "function") {
      nextRes.json(result.body);
      return;
    }
  }
  res.statusCode = result.status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(result.body));
}

export function getQueryStringParam(
  req: VercelLikeRequest,
  key: string
): string | undefined {
  if (req.query && req.query[key] !== undefined) {
    const val = req.query[key];
    return Array.isArray(val) ? val[0] : val;
  }
  if (req.url) {
    const idx = req.url.indexOf("?");
    if (idx !== -1) {
      const sp = new URLSearchParams(req.url.slice(idx + 1));
      return sp.get(key) ?? undefined;
    }
  }
  return undefined;
}
