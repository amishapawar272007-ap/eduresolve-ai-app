import { z } from "zod";

export const COMPLAINT_CATEGORIES = [
  "Scholarship",
  "Examination",
  "Fees",
  "Infrastructure",
  "Faculty",
  "Other",
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_STATUSES = [
  "Open",
  "Investigating",
  "Resolved",
] as const;

export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const URGENCY_LEVELS = ["Low", "Medium", "High"] as const;
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

export const ConfidenceLevelSchema = z.enum(["Low", "Medium", "High"]);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevelSchema>;

export const HypothesisVerificationSchema = z.enum([
  "Unverified",
  "Verified",
  "Rejected",
]);
export type HypothesisVerificationStatus = z.infer<
  typeof HypothesisVerificationSchema
>;

export const SimilarComplaintMatchSchema = z.object({
  complaintId: z.string(),
  similarityReason: z.string(),
});

export const PossibleRootCauseSchema = z.object({
  hypothesis: z.string(),
  isHypothesis: z.boolean().default(true),
  confidence: ConfidenceLevelSchema.default("Low"),
  verificationStatus: HypothesisVerificationSchema.default("Unverified"),
  verifiedAt: z.string().optional(),
  supportingEvidence: z.string(),
  verificationNeeded: z.string(),
});

export const GrievanceAnalysisSchema = z.object({
  summary: z.string(),
  category: z.enum(COMPLAINT_CATEGORIES),
  urgency: z.enum(URGENCY_LEVELS),
  urgencyRationale: z.string(),
  importantFacts: z.array(z.string()),
  missingInformation: z.array(z.string()),
  similarPreviousComplaints: z.array(SimilarComplaintMatchSchema),
  possibleRootCauses: z.array(PossibleRootCauseSchema),
  confidenceLevel: ConfidenceLevelSchema,
  confidenceExplanation: z.string(),
  recommendedImmediateAction: z.string(),
  longTermPreventionStrategy: z.string(),
  suggestedResponsibleDepartment: z.string(),
  analyzedAt: z.string().optional(),
  modelUsed: z.string().optional(),
});

export type GrievanceAnalysis = z.infer<typeof GrievanceAnalysisSchema>;

export interface Complaint {
  id: string;
  studentName?: string;
  category: ComplaintCategory;
  description: string;
  status: ComplaintStatus;
  urgency: UrgencyLevel;
  createdAt: string;
  resolvedAt?: string;
  adminNotes?: string;
  aiAnalysis?: GrievanceAnalysis;
}

export interface ComplaintGroup {
  id: string;
  title: string;
  patternSummary: string;
  complaintIds: string[];
  categories: ComplaintCategory[];
  openCount: number;
  investigatingCount: number;
  resolvedCount: number;
  highestUrgency: UrgencyLevel;
  commonCauseVerified: false;
  epistemicNotice: string;
  recommendedVerificationSteps: string[];
}

export const AuditFindingSchema = z.object({
  severity: z.enum(["Pass", "Warning", "Critical"]),
  targetId: z.string(),
  checkType: z.string(),
  finding: z.string(),
  recommendation: z.string(),
});

export const AuditReportSchema = z.object({
  overallStatus: z.enum(["Verified Safe", "Needs Review", "Issues Flagged"]),
  auditedAt: z.string(),
  checkedAnalysesCount: z.number(),
  checkedGroupsCount: z.number(),
  summary: z.string(),
  findings: z.array(AuditFindingSchema),
  aiReviewIncluded: z.boolean(),
});

export type AuditFinding = z.infer<typeof AuditFindingSchema>;
export type AuditReport = z.infer<typeof AuditReportSchema>;
