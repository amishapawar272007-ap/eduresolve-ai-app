import { z } from "zod";

export const COMPLAINT_CATEGORIES = [
  "Scholarship",
  "Examination",
  "Fees",
  "Infrastructure",
  "Hostel",
  "Library",
  "Wi-Fi / IT",
  "Transport",
  "Placement",
  "Faculty / Timetable",
  "Safety & Security",
  "Other",
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_STATUSES = [
  "Open",
  "Investigating",
  "Resolved",
] as const;

export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const URGENCY_LEVELS = ["Low", "Medium", "High", "Critical"] as const;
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
  similarityScore: z.number().min(0).max(100).optional(),
  matchType: z
    .enum(["Duplicate", "Semantically Similar", "Related Pattern"])
    .optional(),
  commonSymptoms: z.array(z.string()).optional(),
  keyDifferences: z.array(z.string()).optional(),
});

export type SimilarComplaintMatch = z.infer<typeof SimilarComplaintMatchSchema>;

export const ROOT_CAUSE_TYPES = [
  "Process",
  "People",
  "Technology",
  "Policy",
] as const;

export type RootCauseType = (typeof ROOT_CAUSE_TYPES)[number];
export const RootCauseTypeSchema = z.enum(ROOT_CAUSE_TYPES);

export const PossibleRootCauseSchema = z.object({
  hypothesis: z.string(),
  isHypothesis: z.boolean().default(true),
  causeType: RootCauseTypeSchema.optional(),
  confidence: ConfidenceLevelSchema.default("Low"),
  verificationStatus: HypothesisVerificationSchema.default("Unverified"),
  verifiedAt: z.string().optional(),
  supportingEvidence: z.string(),
  contradictoryEvidence: z.string().optional(),
  verificationNeeded: z.string(),
});

export const FiveWhysStepSchema = z.object({
  stepLabel: z.string(),
  statement: z.string(),
  isHypothesis: z.boolean().default(true),
});

export type FiveWhysStep = z.infer<typeof FiveWhysStepSchema>;

export const LinkedProblemsChainSchema = z.object({
  chainTitle: z.string(),
  steps: z.array(z.string()).min(2).max(5),
  isHypothesis: z.boolean().default(true),
  note: z.string().optional(),
});

export type LinkedProblemsChain = z.infer<typeof LinkedProblemsChainSchema>;

export const GrievanceAnalysisSchema = z.object({
  summary: z.string(),
  category: z.enum(COMPLAINT_CATEGORIES),
  urgency: z.enum(URGENCY_LEVELS),
  urgencyRationale: z.string(),
  importantFacts: z.array(z.string()),
  missingInformation: z.array(z.string()),
  similarPreviousComplaints: z.array(SimilarComplaintMatchSchema),
  possibleRootCauses: z.array(PossibleRootCauseSchema),
  fiveWhysChain: z.array(FiveWhysStepSchema).max(5).optional(),
  linkedProblemsChain: LinkedProblemsChainSchema.optional(),
  confidenceLevel: ConfidenceLevelSchema,
  confidenceExplanation: z.string(),
  recommendedImmediateAction: z.string(),
  longTermPreventionStrategy: z.string(),
  suggestedResponsibleDepartment: z.string(),
  analyzedAt: z.string().optional(),
  modelUsed: z.string().optional(),
});

export type GrievanceAnalysis = z.infer<typeof GrievanceAnalysisSchema>;

export interface StudentReplyDraft {
  replyText: string;
  whatWillBeChecked: string;
  targetTimeframe: string;
  generatedAt: string;
  isFallbackTemplate?: boolean;
  notice?: string;
}

export interface StudentFeedback {
  rating: number;
  comment: string;
  actuallyResolved: boolean;
  submittedAt: string;
  reopened?: boolean;
}

export type TimelineEventType =
  | "submitted"
  | "ai_analyzed"
  | "department_assigned"
  | "sla_set"
  | "status_changed"
  | "escalated"
  | "action_taken"
  | "resolved"
  | "feedback_submitted"
  | "reopened";

export interface TimelineEvent {
  id: string;
  type: TimelineEventType;
  title: string;
  detail?: string;
  timestamp: string;
  actor: "Student" | "Admin" | "AI System";
}

export interface Complaint {
  id: string;
  studentName?: string;
  category: ComplaintCategory;
  description: string;
  status: ComplaintStatus;
  urgency: UrgencyLevel;
  priorityReason?: string;
  assignedDepartment?: string;
  confidential?: boolean;
  slaDeadline?: string;
  escalated?: boolean;
  escalatedAt?: string;
  escalationReason?: string;
  actionTaken?: string;
  createdAt: string;
  resolvedAt?: string;
  adminNotes?: string;
  aiAnalysis?: GrievanceAnalysis;
  draftReply?: StudentReplyDraft;
  studentFeedback?: StudentFeedback;
  timeline?: TimelineEvent[];
}

export interface FixTrackerRecord {
  id: string;
  groupId: string;
  groupTitle: string;
  actionTitle: string;
  markedDoneAt: string;
  keywords?: string[];
}

export type RepeatRiskLevel = "Low" | "Medium" | "High";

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
  repeatRisk: RepeatRiskLevel;
  repeatRiskReason: string;
  estimatedStudentsAffected: number;
  commonCauseVerified: false;
  epistemicNotice: string;
  recommendedVerificationSteps: string[];
}

export const PolicyGapSchema = z.object({
  missingRuleOrSop: z.string(),
  owner: z.string(),
  suggestedDeadline: z.string(),
  rationale: z.string().optional(),
  isFallback: z.boolean().optional(),
});

export type PolicyGap = z.infer<typeof PolicyGapSchema>;

export const GroupIntelligenceReportSchema = z.object({
  groupId: z.string(),
  observedFacts: z.array(z.string()),
  fiveWhysChain: z.array(FiveWhysStepSchema).max(5),
  linkedProblemsChain: LinkedProblemsChainSchema.optional(),
  possibleRootCauses: z.array(PossibleRootCauseSchema),
  missingInformation: z.array(z.string()),
  recurrenceRisk: z.object({
    level: z.enum(["Low", "Medium", "High"]),
    explanation: z.string(),
    uncertaintyNote: z.string(),
  }),
  preventionPlan: z.object({
    immediateCorrectiveAction: z.string(),
    longTermPreventiveAction: z.string(),
    suggestedResponsibleDepartment: z.string(),
    implementationTimeline: z.string(),
    resourcesOrInfoNeeded: z.array(z.string()),
    measurableSuccessIndicators: z.array(z.string()),
  }),
  policyGap: PolicyGapSchema.optional(),
  analyzedAt: z.string().optional(),
  modelUsed: z.string().optional(),
});

export type GroupIntelligenceReport = z.infer<
  typeof GroupIntelligenceReportSchema
>;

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

export type PlaybookProgressMap = Record<string, boolean[]>;

