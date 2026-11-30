import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Type } from "@google/genai";
import { z } from "zod";
import {
  generateNextComplaintId,
  getComplaints,
  resetToDemoComplaints,
  saveComplaints,
} from "./src/lib/store.ts";
import { groupSimilarComplaints } from "./src/lib/grouping.ts";
import { detectSensitiveInput, sanitizeUntrustedText } from "./src/lib/privacy.ts";
import {
  buildGrievanceAnalysisUserPrompt,
  MASTER_AUDIT_SYSTEM_INSTRUCTION,
  MASTER_GRIEVANCE_SYSTEM_INSTRUCTION,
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
  URGENCY_LEVELS,
} from "./src/types/grievance.ts";
import type {
  AuditFinding,
  AuditReport,
  Complaint,
} from "./src/types/grievance.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
  adminNotes: z.string().max(1500).optional(),
  hypothesisVerification: z
    .object({
      index: z.number().int().min(0),
      verificationStatus: z.enum(["Unverified", "Verified", "Rejected"]),
    })
    .optional(),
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
        },
        required: ["complaintId", "similarityReason"],
      },
    },
    possibleRootCauses: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          hypothesis: { type: Type.STRING },
          isHypothesis: { type: Type.BOOLEAN },
          confidence: {
            type: Type.STRING,
            enum: ["Low", "Medium", "High"],
          },
          supportingEvidence: { type: Type.STRING },
          verificationNeeded: { type: Type.STRING },
        },
        required: [
          "hypothesis",
          "isHypothesis",
          "confidence",
          "supportingEvidence",
          "verificationNeeded",
        ],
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
    "confidenceLevel",
    "confidenceExplanation",
    "recommendedImmediateAction",
    "longTermPreventionStrategy",
    "suggestedResponsibleDepartment",
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // GET /api/complaints
  app.get("/api/complaints", async (_req, res) => {
    try {
      const complaints = await getComplaints();
      res.json({ complaints });
    } catch (err) {
      console.error("GET /api/complaints failed:", err);
      res.status(500).json({ error: "Failed to load complaints from storage." });
    }
  });

  // POST /api/complaints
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
      const newComplaint: Complaint = {
        id: generateNextComplaintId(existing),
        studentName: cleanName && cleanName.length > 0 ? cleanName : undefined,
        category: parsed.data.category,
        description: cleanDescription,
        status: "Open",
        urgency: "Medium",
        createdAt: new Date().toISOString(),
      };

      const updated = [newComplaint, ...existing];
      await saveComplaints(updated);

      res.status(201).json({ complaint: newComplaint, complaints: updated });
    } catch (err) {
      console.error("POST /api/complaints failed:", err);
      res.status(500).json({ error: "Failed to save new complaint." });
    }
  });

  // PATCH /api/complaints
  app.patch("/api/complaints", async (req, res) => {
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
      const nextStatus = parsed.data.status ?? current.status;
      const nextResolvedAt =
        nextStatus === "Resolved"
          ? current.resolvedAt ?? new Date().toISOString()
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
                        verificationStatus === "Unverified"
                          ? undefined
                          : new Date().toISOString(),
                    }
                  : cause
            ),
          };
        }
      }

      const updatedComplaint: Complaint = {
        ...current,
        status: nextStatus,
        resolvedAt: nextResolvedAt,
        urgency: parsed.data.urgency ?? current.urgency,
        adminNotes:
          parsed.data.adminNotes !== undefined
            ? sanitizeUntrustedText(parsed.data.adminNotes, 1500)
            : current.adminNotes,
        aiAnalysis: nextAiAnalysis,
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
  app.post("/api/complaints/reset", async (_req, res) => {
    try {
      const complaints = await resetToDemoComplaints();
      res.json({
        message: "Sample complaints C101–C110 loaded successfully.",
        complaints,
      });
    } catch (err) {
      console.error("POST /api/complaints/reset failed:", err);
      res.status(500).json({ error: "Failed to reset demo complaints." });
    }
  });

  // POST /api/analyze
  app.post("/api/analyze", async (req, res) => {
    try {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets and retry.",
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
      const sanitizedSimilar = validated.data.similarPreviousComplaints.filter(
        (item) => validIds.has(item.complaintId)
      );

      const sanitizedCauses = validated.data.possibleRootCauses.map(
        (cause) => ({
          ...cause,
          isHypothesis: true,
          confidence: cause.confidence ?? validated.data.confidenceLevel ?? "Low",
          verificationStatus: "Unverified" as const,
        })
      );

      const finalAnalysis = {
        ...validated.data,
        similarPreviousComplaints: sanitizedSimilar,
        possibleRootCauses: sanitizedCauses,
        analyzedAt: new Date().toISOString(),
        modelUsed,
      };

      const updatedComplaint: Complaint = {
        ...targetComplaint,
        urgency: finalAnalysis.urgency,
        aiAnalysis: finalAnalysis,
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

  // POST /api/audit
  app.post("/api/audit", async (_req, res) => {
    try {
      const complaints = await getComplaints();
      const groups = groupSimilarComplaints(complaints);
      const analyzedComplaints = complaints.filter((c) =>
        Boolean(c.aiAnalysis)
      );
      const validIds = new Set(complaints.map((c) => c.id));

      const findings: AuditFinding[] = [];

      for (const c of analyzedComplaints) {
        const a = c.aiAnalysis!;

        const invalidRefs = a.similarPreviousComplaints.filter(
          (s) => !validIds.has(s.complaintId) || s.complaintId === c.id
        );
        if (invalidRefs.length > 0) {
          findings.push({
            severity: "Critical",
            targetId: c.id,
            checkType: "Hallucinated History Check",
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
            checkType: "Hypothesis & Evidence Check",
            finding:
              "One or more root causes lack explicit hypothesis labeling or detailed supporting evidence.",
            recommendation:
              "Require staff verification before acting on causal assumptions.",
          });
        }

        const missingText = a.missingInformation.join(" ");
        if (detectSensitiveInput(missingText).detected) {
          findings.push({
            severity: "Critical",
            targetId: c.id,
            checkType: "Student Privacy Check",
            finding:
              "AI missing-information prompt appears to ask for sensitive credentials or financial numbers.",
            recommendation:
              "Remove sensitive credential prompts; request only reference IDs or dates.",
          });
        }
      }

      for (const g of groups) {
        if (g.commonCauseVerified !== false) {
          findings.push({
            severity: "Critical",
            targetId: g.id,
            checkType: "Group Causality Guardrail",
            finding:
              "Complaint group asserts a proven common root cause without verification.",
            recommendation:
              "Revert group status to unverified pattern until inspection notes confirm causality.",
          });
        }
      }

      if (findings.length === 0) {
        findings.push({
          severity: "Pass",
          targetId: "SYSTEM-GUARDRAILS",
          checkType: "Deterministic Integrity Check",
          finding: `Audited ${analyzedComplaints.length} AI analyses and ${groups.length} complaint groups. All referenced IDs exist, root causes are marked as hypotheses, and no privacy violations were found.`,
          recommendation:
            "Continue requiring admin verification notes before marking recurring patterns resolved.",
        });
      }

      let aiReviewIncluded = false;
      let aiSummary = "";
      const ai = createGeminiClient();

      if (ai && analyzedComplaints.length > 0) {
        const auditInput = analyzedComplaints.slice(0, 10).map((c) => ({
          complaintId: c.id,
          category: c.category,
          descriptionExcerpt: c.description.slice(0, 300),
          aiAnalysis: c.aiAnalysis,
        }));

        const { text: auditText } = await generateStructuredJsonWithRetry(ai, {
          contents: `Audit these AI grievance analyses for unsupported claims, speculative recommendations lacking verification steps, or overconfidence:\n\n${JSON.stringify(auditInput)}`,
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
          (analyzedComplaints.length === 0
            ? "No complaints have been analyzed with Gemini AI yet. Deterministic group guardrails passed; analyze one or more complaints to run full AI claim auditing."
            : `Completed guardrail audit across ${analyzedComplaints.length} AI analysis report(s) and ${groups.length} complaint group(s).`),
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

  // Frontend serving: Vite middleware in development, dist/ in production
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

startServer().catch((err) => {
  console.error("Failed to start EduResolve AI server:", err);
  process.exit(1);
});
