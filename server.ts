import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { Type } from "@google/genai";
import { z } from "zod";
import {
  generateNextComplaintId,
  getAdminCredential,
  getComplaints,
  getFixTrackers,
  getGroupAnalyses,
  resetToDemoComplaints,
  saveAdminCredential,
  saveComplaints,
  saveFixTrackers,
  saveGroupAnalyses,
} from "./src/lib/store.ts";
import { groupSimilarComplaints } from "./src/lib/grouping.ts";
import {
  buildAnonymizedPublicBoardItems,
  buildFallbackPolicyGap,
  getComplaintTimeline,
  resolveDepartmentLabel,
  resolveRootCauseType,
} from "./src/lib/analytics.ts";
import {
  classifyPriorityDeterministic,
  findSimilarComplaintsDeterministic,
} from "./src/lib/similarity.ts";
import { detectSensitiveInput, sanitizeUntrustedText } from "./src/lib/privacy.ts";
import {
  buildGrievanceAnalysisUserPrompt,
  buildGroupAnalysisUserPrompt,
  buildStudentReplyDraftPrompt,
  MASTER_AUDIT_SYSTEM_INSTRUCTION,
  MASTER_GRIEVANCE_SYSTEM_INSTRUCTION,
  MASTER_GROUP_ANALYSIS_SYSTEM_INSTRUCTION,
  MASTER_REPLY_DRAFT_SYSTEM_INSTRUCTION,
} from "./src/lib/prompts/grievancePrompt.ts";
import {
  createGeminiClient,
  formatGeminiError,
  generateStructuredJsonWithRetry,
} from "./src/lib/gemini.ts";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  GrievanceAnalysisSchema,
  GroupIntelligenceReportSchema,
  ROOT_CAUSE_TYPES,
  URGENCY_LEVELS,
} from "./src/types/grievance.ts";
import type {
  AuditFinding,
  AuditReport,
  Complaint,
  FixTrackerRecord,
  GroupIntelligenceReport,
  SimilarComplaintMatch,
  StudentReplyDraft,
  TimelineEvent,
} from "./src/types/grievance.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Per-boot fallback signing secret if SESSION_SECRET env var is omitted
// On serverless hosts (e.g. Vercel) several instances serve requests, so the signing
// secret must be identical everywhere: SESSION_SECRET, else derived from ADMIN_PASSCODE.
const TOKEN_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  (process.env.ADMIN_PASSCODE?.trim()
    ? crypto
        .createHash("sha256")
        .update(`eduresolve-session:${process.env.ADMIN_PASSCODE.trim()}`)
        .digest("hex")
    : crypto.randomBytes(32).toString("hex"));
const activeAdminTokens = new Set<string>();
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString("hex");
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Burn comparable time before returning false
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueAdminToken(): string {
  const payload = JSON.stringify({
    role: "admin",
    nonce: crypto.randomBytes(12).toString("hex"),
    exp: Date.now() + TOKEN_TTL_MS,
  });
  const encoded = Buffer.from(payload, "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(encoded)
    .digest("base64url");
  const token = `${encoded}.${sig}`;
  activeAdminTokens.add(token);
  return token;
}

function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(encoded)
    .digest("base64url");
  if (!timingSafeMatch(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as { role?: string; exp?: number };
    if (decoded.role !== "admin" || !decoded.exp || decoded.exp < Date.now()) {
      activeAdminTokens.delete(token);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return undefined;
  return header.slice("Bearer ".length).trim();
}

function isAdminRequest(req: Request): boolean {
  return verifyAdminToken(extractBearerToken(req));
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isAdminRequest(req)) {
    res.status(401).json({
      error: "Administrator sign-in is required to access institutional analytics and controls.",
    });
    return;
  }
  next();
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
      : c.escalated
        ? "Escalated for priority review"
        : c.status === "Investigating"
          ? "Under staff investigation"
          : c.aiAnalysis
            ? "Initial triage & AI review completed"
            : "Received in grievance queue";

  const fullTimeline = getComplaintTimeline(c).map((evt) => ({
    ...evt,
    detail: evt.detail
      ? c.studentName
        ? evt.detail.replace(new RegExp(c.studentName, "gi"), "the student")
        : evt.detail
      : undefined,
  }));

  return {
    found: true,
    id: c.id,
    category: c.category,
    status: c.status,
    urgency: c.urgency,
    priorityReason: c.priorityReason,
    assignedDepartment: resolveDepartmentLabel(c),
    slaDeadline: c.slaDeadline,
    escalated: Boolean(c.escalated),
    actionTaken: c.actionTaken,
    studentFeedback: c.studentFeedback,
    lastUpdateLabel,
    lastUpdatedAt,
    timeline: fullTimeline,
  };
}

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
        measurableSuccessIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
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

const DraftReplyZodSchema = z.object({
  replyText: z.string().min(10),
  whatWillBeChecked: z.string().min(4),
  targetTimeframe: z.string().min(3),
});

const CreateFixTrackerSchema = z.object({
  groupId: z.string().min(1),
  groupTitle: z.string().min(1),
  actionTitle: z.string().min(3).max(300),
  keywords: z.array(z.string()).optional(),
});

function buildFallbackReplyDraft(complaint: Complaint): StudentReplyDraft {
  const checkMap: Record<Complaint["category"], string> = {
    Scholarship:
      "the Scholarship Cell intake register and department verification queue",
    Fees: "payment gateway settlement logs and the campus ERP fee ledger",
    Examination:
      "Examination Cell portal logs, seating/hall-ticket records, and assessment sheets",
    Infrastructure:
      "the reported room/facility hardware and maintenance inspection checklist",
    Faculty:
      "the department timetable, LMS rubric schedule, and course coordinator notes",
    Other: "the campus IT/student services log for the reported system or desk",
  };
  const whatWillBeChecked = checkMap[complaint.category];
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

function createApp() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // --- Auth Endpoints (Role Access Control: Admin vs Student) ---
  app.get("/api/auth/status", async (req, res) => {
    try {
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      const storedCred = await getAdminCredential();
      const authenticated = isAdminRequest(req);
      res.json({
        authenticated,
        role: authenticated ? "admin" : "student",
        adminConfigured: Boolean(envPass) || Boolean(storedCred),
        hasEnvPasscode: Boolean(envPass),
      });
    } catch (err) {
      console.error("GET /api/auth/status failed:", err);
      res.status(500).json({ error: "Failed to check session status." });
    }
  });

  app.post("/api/auth/setup-admin", async (req, res) => {
    try {
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      const existingCred = await getAdminCredential();
      if (envPass || existingCred) {
        res.status(409).json({
          error:
            "Administrator passcode is already configured. Please sign in with your existing passcode.",
        });
        return;
      }

      const parsed = AuthPasscodeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ?? "Invalid passcode format.",
        });
        return;
      }

      const salt = crypto.randomBytes(16).toString("hex");
      const hash = hashPasscode(parsed.data.passcode, salt);
      await saveAdminCredential({
        salt,
        hash,
        createdAt: new Date().toISOString(),
      });

      const token = issueAdminToken();
      res.status(201).json({
        token,
        role: "admin",
        message: "Administrator passcode configured and signed in.",
      });
    } catch (err) {
      console.error("POST /api/auth/setup-admin failed:", err);
      res.status(500).json({ error: "Failed to configure administrator passcode." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const parsed = AuthPasscodeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ?? "Please enter your admin passcode.",
        });
        return;
      }

      const envPass = process.env.ADMIN_PASSCODE?.trim();
      if (envPass) {
        if (!timingSafeMatch(parsed.data.passcode, envPass)) {
          res.status(401).json({ error: "Incorrect administrator passcode." });
          return;
        }
        const token = issueAdminToken();
        res.json({ token, role: "admin" });
        return;
      }

      const storedCred = await getAdminCredential();
      if (!storedCred) {
        res.status(409).json({
          error: "Administrator passcode is not set up yet. Create one first.",
        });
        return;
      }

      const candidateHash = hashPasscode(parsed.data.passcode, storedCred.salt);
      if (!timingSafeMatch(candidateHash, storedCred.hash)) {
        res.status(401).json({ error: "Incorrect administrator passcode." });
        return;
      }

      const token = issueAdminToken();
      res.json({ token, role: "admin" });
    } catch (err) {
      console.error("POST /api/auth/login failed:", err);
      res.status(500).json({ error: "Sign-in failed." });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      activeAdminTokens.delete(token);
    }
    res.json({ ok: true, role: "student" });
  });

  // --- Public / Student-Safe Endpoints (never expose private studentName or raw registry) ---
  app.get("/api/public-board", async (_req, res) => {
    try {
      const complaints = await getComplaints();
      const items = buildAnonymizedPublicBoardItems(complaints);
      res.json({ items });
    } catch (err) {
      console.error("GET /api/public-board failed:", err);
      res.status(500).json({ error: "Failed to load anonymized public board." });
    }
  });

  // GET /api/track?id=C105 — Privacy-safe student tracker (timeline, SLA, feedback; ZERO studentName)
  app.get("/api/track", async (req, res) => {
    try {
      const rawId =
        typeof req.query.id === "string" ? req.query.id.trim().toUpperCase() : "";
      if (!rawId) {
        res
          .status(400)
          .json({ error: "Please enter a complaint ID (for example, C105)." });
        return;
      }

      const complaints = await getComplaints();
      const match = complaints.find((c) => c.id.toUpperCase() === rawId);
      if (!match) {
        res.status(404).json({
          found: false,
          message: `No complaint found with ID ${rawId}. Please double-check your tracking number.`,
        });
        return;
      }

      res.json(buildStudentSafeSummary(match));
    } catch (err) {
      console.error("GET /api/track failed:", err);
      res.status(500).json({ error: "Unable to check complaint status right now." });
    }
  });

  // POST /api/complaints/:id/feedback — Student Feedback & Resolution Verification
  app.post("/api/complaints/:id/feedback", async (req, res) => {
    try {
      const rawId = req.params.id.trim().toUpperCase();
      const parsed = StudentFeedbackSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ?? "Invalid feedback submission.",
        });
        return;
      }

      const complaints = await getComplaints();
      const index = complaints.findIndex((c) => c.id.toUpperCase() === rawId);
      if (index === -1) {
        res.status(404).json({ error: `Complaint ${rawId} was not found.` });
        return;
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

      res.json({
        message: reopened
          ? `Complaint ${current.id} has been reopened for further investigation.`
          : `Thank you! Feedback recorded for ${current.id}.`,
        tracking: buildStudentSafeSummary(updatedComplaint),
      });
    } catch (err) {
      console.error("POST /api/complaints/:id/feedback failed:", err);
      res.status(500).json({ error: "Failed to submit resolution feedback." });
    }
  });

  // POST /api/complaints — Available to both Students and Admins; response scoped by role
  app.post("/api/complaints", async (req, res) => {
    try {
      const parsed = CreateComplaintSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ?? "Invalid complaint submission.",
        });
        return;
      }

      const cleanDescription = sanitizeUntrustedText(
        parsed.data.description,
        3000
      );
      const cleanName = parsed.data.studentName
        ? sanitizeUntrustedText(parsed.data.studentName, 120)
        : undefined;

      const sensitiveCheck = detectSensitiveInput(cleanDescription);
      if (sensitiveCheck.detected) {
        res.status(400).json({
          error: `Privacy protection blocked submission: please remove sensitive details (${sensitiveCheck.reasons.join(", ")}). Never share passwords, bank account numbers, card numbers, or national IDs.`,
        });
        return;
      }

      const existing = await getComplaints();
      const nextId = generateNextComplaintId(existing);
      const duplicateMatches = findSimilarComplaintsDeterministic(
        {
          id: nextId,
          category: parsed.data.category,
          description: cleanDescription,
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
        createdAt,
      };
      const assignedDepartment = resolveDepartmentLabel(tempDraft);
      const initialEvent = makeTimelineEvent(
        nextId,
        "submitted",
        "Complaint Submitted",
        "Student",
        `Logged under ${parsed.data.category} · Initial priority: ${urgency}.`,
        createdAt
      );

      const newComplaint: Complaint = {
        ...tempDraft,
        assignedDepartment,
        timeline: [initialEvent],
      };

      const updated = [newComplaint, ...existing];
      await saveComplaints(updated);

      const adminCaller = isAdminRequest(req);
      const sanitizedComplaint = {
        id: newComplaint.id,
        category: newComplaint.category,
        description: newComplaint.description,
        status: newComplaint.status,
        urgency: newComplaint.urgency,
        priorityReason: newComplaint.priorityReason,
        assignedDepartment: newComplaint.assignedDepartment,
        createdAt: newComplaint.createdAt,
        timeline: newComplaint.timeline,
      };

      res.status(201).json({
        complaint: adminCaller ? newComplaint : sanitizedComplaint,
        duplicateMatches,
        assignedPriority: newComplaint.urgency,
        priorityReason: newComplaint.priorityReason,
        ...(adminCaller ? { complaints: updated } : {}),
      });
    } catch (err) {
      console.error("POST /api/complaints failed:", err);
      res.status(500).json({ error: "Failed to save new complaint." });
    }
  });

  // --- Admin-Protected Endpoints ---
  app.get("/api/complaints", requireAdmin, async (_req, res) => {
    try {
      const complaints = await getComplaints();
      res.json({ complaints });
    } catch (err) {
      console.error("GET /api/complaints failed:", err);
      res.status(500).json({ error: "Failed to load complaints from storage." });
    }
  });

  // PATCH /api/complaints (Admin SLA, department, escalation, action taken, status, hypotheses)
  app.patch("/api/complaints", requireAdmin, async (req, res) => {
    try {
      const parsed = PatchComplaintSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid update payload." });
        return;
      }

      const complaints = await getComplaints();
      const index = complaints.findIndex((c) => c.id === parsed.data.id);
      if (index === -1) {
        res
          .status(404)
          .json({ error: `Complaint ${parsed.data.id} was not found.` });
        return;
      }

      const current = complaints[index];
      const now = new Date().toISOString();
      const nextStatus = parsed.data.status ?? current.status;
      const nextResolvedAt =
        nextStatus === "Resolved"
          ? current.resolvedAt ?? now
          : undefined;

      let nextAiAnalysis = current.aiAnalysis;
      if (parsed.data.hypothesisVerification && current.aiAnalysis) {
        const { index: hypIdx, verificationStatus } =
          parsed.data.hypothesisVerification;
        if (
          hypIdx >= 0 &&
          hypIdx < current.aiAnalysis.possibleRootCauses.length
        ) {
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

      const nextDept =
        parsed.data.assignedDepartment !== undefined
          ? sanitizeUntrustedText(parsed.data.assignedDepartment, 100) ||
            undefined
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

      // Append truthful timeline events for any explicit administrative change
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
            "Department routing updated by administrator.",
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
            "Complaint Escalated by Administrator",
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

      res.json({
        complaint: updatedComplaint,
        complaints: nextList,
      });
    } catch (err) {
      console.error("PATCH /api/complaints failed:", err);
      res.status(500).json({ error: "Failed to update complaint." });
    }
  });

  // POST /api/complaints/reset
  app.post("/api/complaints/reset", requireAdmin, async (_req, res) => {
    try {
      const complaints = await resetToDemoComplaints();
      const trackers = await getFixTrackers();
      const groupAnalyses = await getGroupAnalyses();
      res.json({
        message: "Sample complaints C101–C140 loaded successfully.",
        complaints,
        trackers,
        groupAnalyses,
      });
    } catch (err) {
      console.error("POST /api/complaints/reset failed:", err);
      res.status(500).json({ error: "Failed to reset demo complaints." });
    }
  });

  // POST /api/analyze (Admin)
  app.post("/api/analyze", requireAdmin, async (req, res) => {
    try {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "Gemini AI isn't connected yet. Your complaint is safely saved — please check your GEMINI_API_KEY in Settings > Secrets and try again.",
        });
        return;
      }

      const parsedReq = AnalyzeRequestSchema.safeParse(req.body);
      if (!parsedReq.success) {
        res.status(400).json({ error: "Invalid analysis request payload." });
        return;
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
        res.status(404).json({
          error: `Complaint ${parsedReq.data.complaintId} not found.`,
        });
        return;
      }

      const userPrompt = buildGrievanceAnalysisUserPrompt(
        targetComplaint,
        complaints
      );

      const { text: rawText, modelUsed } =
        await generateStructuredJsonWithRetry(ai, {
          contents: userPrompt,
          systemInstruction: MASTER_GRIEVANCE_SYSTEM_INSTRUCTION,
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        });

      const rawJson = JSON.parse(rawText);
      const validated = GrievanceAnalysisSchema.safeParse(rawJson);

      if (!validated.success) {
        console.error("Schema validation failed:", validated.error.flatten());
        res.status(502).json({
          error: "AI returned malformed structured data. Please retry.",
        });
        return;
      }

      const validIds = new Set(
        complaints
          .filter((c) => c.id !== targetComplaint.id)
          .map((c) => c.id)
      );

      // Merge AI similarity detections with anti-superficial deterministic semantic matches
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

      const sanitizedSimilar = Array.from(mergedById.values())
        .sort((a, b) => (b.similarityScore ?? 50) - (a.similarityScore ?? 50))
        .slice(0, 5);

      const sanitizedCauses = validated.data.possibleRootCauses.map(
        (cause) => ({
          ...cause,
          isHypothesis: true,
          causeType: resolveRootCauseType(cause),
          confidence: cause.confidence ?? validated.data.confidenceLevel ?? "Low",
          contradictoryEvidence:
            cause.contradictoryEvidence?.trim() ||
            "No contradictory records observed in submission text; operational logs still require verification.",
          verificationStatus: "Unverified" as const,
        })
      );

      const sanitizedFiveWhys = (validated.data.fiveWhysChain ?? [])
        .slice(0, 5)
        .map((step) => ({
          ...step,
          isHypothesis: true,
        }));

      const now = new Date().toISOString();
      const finalAnalysis = {
        ...validated.data,
        similarPreviousComplaints: sanitizedSimilar,
        possibleRootCauses: sanitizedCauses,
        fiveWhysChain: sanitizedFiveWhys,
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
        assignedDepartment:
          targetComplaint.assignedDepartment ??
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

      res.json({
        complaint: updatedComplaint,
        analysis: finalAnalysis,
        complaints: nextComplaints,
      });
    } catch (err: unknown) {
      console.error("POST /api/analyze error:", err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // GET /api/group-analyses (Admin)
  app.get("/api/group-analyses", requireAdmin, async (_req, res) => {
    try {
      const reports = await getGroupAnalyses();
      res.json({ reports });
    } catch (err) {
      console.error("GET /api/group-analyses failed:", err);
      res.status(500).json({ error: "Failed to load saved group analyses." });
    }
  });

  // POST /api/groups/analyze (Admin — AI Root-Cause, Recurrence Risk & Prevention Engine per Group)
  app.post("/api/groups/analyze", requireAdmin, async (req, res) => {
    try {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "Gemini AI isn't connected yet. Please configure GEMINI_API_KEY in Settings > Secrets to generate AI group root-cause & prevention plans.",
        });
        return;
      }

      const parsedReq = GroupAnalyzeRequestSchema.safeParse(req.body);
      if (!parsedReq.success) {
        res.status(400).json({ error: "Invalid group analysis request." });
        return;
      }

      const complaints = await getComplaints();
      const groups = groupSimilarComplaints(complaints);
      const targetGroup = groups.find((g) => g.id === parsedReq.data.groupId);
      if (!targetGroup) {
        res.status(404).json({
          error: `Complaint group ${parsedReq.data.groupId} not found.`,
        });
        return;
      }

      const members = complaints.filter((c) =>
        targetGroup.complaintIds.includes(c.id)
      );

      const { text: rawText, modelUsed } =
        await generateStructuredJsonWithRetry(ai, {
          contents: buildGroupAnalysisUserPrompt(targetGroup, members),
          systemInstruction: MASTER_GROUP_ANALYSIS_SYSTEM_INSTRUCTION,
          responseSchema: GROUP_INTELLIGENCE_SCHEMA,
        });

      const validated = GroupIntelligenceReportSchema.safeParse(
        JSON.parse(rawText)
      );
      if (!validated.success) {
        console.error("Group schema validation failed:", validated.error.flatten());
        res.status(502).json({
          error: "AI returned malformed group analysis data. Please retry.",
        });
        return;
      }

      const existingReports = await getGroupAnalyses();
      const priorReport = existingReports[targetGroup.id];

      const sanitizedReport: GroupIntelligenceReport = {
        ...validated.data,
        groupId: targetGroup.id,
        fiveWhysChain: validated.data.fiveWhysChain.slice(0, 5).map((s) => ({
          ...s,
          isHypothesis: true,
        })),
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

      res.json({ report: sanitizedReport, reports: nextReports });
    } catch (err: unknown) {
      console.error("POST /api/groups/analyze error:", err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // PATCH /api/groups/verify-hypothesis (Admin verification of group hypotheses)
  app.patch("/api/groups/verify-hypothesis", requireAdmin, async (req, res) => {
    try {
      const parsed = GroupVerifyHypothesisSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid verification update." });
        return;
      }

      const reports = await getGroupAnalyses();
      const target = reports[parsed.data.groupId];
      if (!target) {
        res.status(404).json({ error: "Group analysis report not found." });
        return;
      }

      const { index, verificationStatus } = parsed.data;
      if (index < 0 || index >= target.possibleRootCauses.length) {
        res.status(400).json({ error: "Hypothesis index out of range." });
        return;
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

      res.json({ report: updatedReport, reports: nextReports });
    } catch (err) {
      console.error("PATCH /api/groups/verify-hypothesis failed:", err);
      res.status(500).json({ error: "Failed to update group hypothesis." });
    }
  });

  // GET /api/fix-trackers (Admin)
  app.get("/api/fix-trackers", requireAdmin, async (_req, res) => {
    try {
      const trackers = await getFixTrackers();
      res.json({ trackers });
    } catch (err) {
      console.error("GET /api/fix-trackers failed:", err);
      res.status(500).json({ error: "Failed to load fix trackers." });
    }
  });

  // POST /api/fix-trackers (Admin)
  app.post("/api/fix-trackers", requireAdmin, async (req, res) => {
    try {
      const parsed = CreateFixTrackerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid fix tracker details." });
        return;
      }

      const existing = await getFixTrackers();
      const newTracker: FixTrackerRecord = {
        id: `FIX-${Date.now().toString().slice(-6)}`,
        groupId: parsed.data.groupId,
        groupTitle: sanitizeUntrustedText(parsed.data.groupTitle, 160),
        actionTitle: sanitizeUntrustedText(parsed.data.actionTitle, 300),
        markedDoneAt: new Date().toISOString(),
        keywords: parsed.data.keywords,
      };

      const updated = [
        newTracker,
        ...existing.filter((t) => t.groupId !== parsed.data.groupId),
      ];
      await saveFixTrackers(updated);
      res.status(201).json({ tracker: newTracker, trackers: updated });
    } catch (err) {
      console.error("POST /api/fix-trackers failed:", err);
      res.status(500).json({ error: "Failed to start tracking fix." });
    }
  });

  // POST /api/draft-reply (Admin)
  app.post("/api/draft-reply", requireAdmin, async (req, res) => {
    try {
      const parsedReq = AnalyzeRequestSchema.safeParse(req.body);
      if (!parsedReq.success) {
        res.status(400).json({ error: "Invalid reply draft request." });
        return;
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
        res.status(404).json({
          error: `Complaint ${parsedReq.data.complaintId} not found.`,
        });
        return;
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
        } catch (aiErr) {
          console.warn("Draft reply Gemini fallback triggered:", aiErr);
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
      res.json({
        draft,
        complaint: updatedComplaint,
        complaints: nextComplaints,
      });
    } catch (err) {
      console.error("POST /api/draft-reply failed:", err);
      res.status(500).json({ error: "Unable to prepare reply draft right now." });
    }
  });

  // POST /api/audit (Admin — Independent 7-Check AI Auditor)
  app.post("/api/audit", requireAdmin, async (_req, res) => {
    try {
      const complaints = await getComplaints();
      const groups = groupSimilarComplaints(complaints);
      const groupAnalyses = await getGroupAnalyses();
      const analyzedComplaints = complaints.filter((c) =>
        Boolean(c.aiAnalysis)
      );
      const validIds = new Set(complaints.map((c) => c.id));
      const complaintMap = new Map(complaints.map((c) => [c.id, c]));

      const findings: AuditFinding[] = [];

      // Check 1 & 4: Grouping integrity & statistics consistency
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

        // Check group size & category cohesion
        if (g.categories.length > 2 && g.complaintIds.length <= 3) {
          findings.push({
            severity: "Warning",
            targetId: g.id,
            checkType: "Incorrect Complaint Grouping",
            finding: `Small group (${g.complaintIds.length} items) spans ${g.categories.length} unrelated categories (${g.categories.join(", ")}).`,
            recommendation:
              "Inspect member complaints manually to verify whether they truly share an operational failure or were merged by generic wording.",
          });
        }
      }

      // Check 2, 3, 5, 6, 7 across individual complaints & AI analyses
      for (const c of complaints) {
        // 7. Unverified resolution claims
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

        // 4. Inconsistent timestamps / escalated consistency
        if (c.status === "Resolved" && !c.resolvedAt) {
          findings.push({
            severity: "Warning",
            targetId: c.id,
            checkType: "Inconsistent Statistics",
            finding: "Complaint has Resolved status without a recorded resolution timestamp.",
            recommendation:
              "Save a resolution update to stamp a valid resolvedAt timestamp.",
          });
        }

        // 5. Unsafe guarantee language in drafts or actions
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

        // 3. Invented evidence / non-existent IDs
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

        // 2. Unsupported root-cause claims & missing contradictory evidence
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

        // 6. Privacy violations (student names leaked in AI outputs or sensitive prompts)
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

      if (ai && (analyzedComplaints.length > 0 || Object.keys(groupAnalyses).length > 0)) {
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
            const parsed = GeminiAuditResponseSchema.safeParse(
              JSON.parse(auditText)
            );
            if (parsed.success) {
              aiReviewIncluded = true;
              aiSummary = parsed.data.summary;
              findings.push(...parsed.data.findings);
            }
          }
        } catch (aiErr) {
          console.warn("Optional Gemini audit review unavailable:", aiErr);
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

      res.json({ report });
    } catch (err: unknown) {
      console.error("POST /api/audit failed:", err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  return app;
}

export const app = createApp();
export default app;

// Local / AI Studio only: serve the frontend and listen on a port.
// On Vercel the exported app runs as a serverless function (api/index.js) instead.
async function startLocalServer() {
  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`EduResolve AI server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startLocalServer().catch((err) => {
    console.error("Failed to start EduResolve AI server:", err);
    process.exit(1);
  });
}
