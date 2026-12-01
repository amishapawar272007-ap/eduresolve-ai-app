import type {
  AuditReport,
  Complaint,
  ComplaintGroup,
} from "../types/grievance";

export type TabId =
  | "dashboard"
  | "analytics"
  | "submit"
  | "analysis"
  | "groups"
  | "insights"
  | "public-board";

export function buildTabUrl(tab: TabId, complaintId?: string): string {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.href);
  url.searchParams.set("tab", tab);
  if (complaintId && tab === "analysis") {
    url.searchParams.set("id", complaintId);
  } else {
    url.searchParams.delete("id");
  }
  return url.toString();
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }

  return false;
}

export async function shareOrCopyContent(options: {
  title: string;
  text: string;
  url?: string;
}): Promise<{
  status: "shared" | "copied" | "cancelled" | "failed";
  fullText: string;
}> {
  const fullText = options.url
    ? `${options.text}\n\nOpen in EduResolve AI: ${options.url}`
    : options.text;

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: options.title,
        text: options.text,
        url: options.url,
      });
      return { status: "shared", fullText };
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        return { status: "cancelled", fullText };
      }
      // Fall through to clipboard copy if Web Share is blocked in iframe
    }
  }

  const ok = await copyTextToClipboard(fullText);
  return { status: ok ? "copied" : "failed", fullText };
}

export function formatReviewPackageForAI(
  complaints: Complaint[],
  groups: ComplaintGroup[],
  appUrl?: string
): string {
  const analyzed = complaints.filter((c) => Boolean(c.aiAnalysis));
  const sampleAnalysis = analyzed[0];

  return [
    "Please review my hackathon web app (EduResolve AI) for the challenge: 'Grievance Root-Cause Intelligence and Repeat-Complaint Prevention'.",
    appUrl ? `Live App URL: ${appUrl}` : "",
    "",
    "=== WHAT THE APP DOES ===",
    "1. Dashboard: KPIs (Total, Active Unresolved, Resolved, Repeated Pattern Groups, Avg Resolution Time, Repeat Complaint %, Top Recurring Problem), weekly complaint vs repeat trend line chart, open complaints per department bar chart, Track My Complaint lookup (status + last update only), category chart, and searchable registry (demo C101-C140 + user submissions).",
    "2. Submit Complaint Form: Optional student name for anonymity; live privacy guardrail blocks passwords, OTPs, card numbers, bank account details, and 12-digit national IDs on both client and server; includes Track My Complaint box.",
    "3. AI Analysis (Gemini AI): Server-side structured JSON analysis generating 12 sections, New Pattern Alert ('Joins existing group' or 'New emerging pattern'), per-hypothesis confidence, persisted Mark Verified / Reject controls, Department Ticket generator, and friendly fallback notices if AI is temporarily busy.",
    "4. Complaint Groups: Deterministic clustering of recurring symptoms with Low/Medium/High Repeat Risk badges, one-line reasons, and an explicit policy warning that correlation is not proven common cause until verified.",
    "5. Prevention & Insights + AI Audit: Admin investigation notes/status updates, dynamic AI prevention strategies, Print / Save as PDF executive summary, and a 2-layer AI Audit Check (rule-based ID/privacy/hypothesis checks + Gemini claim audit).",
    "",
    "=== TECH STACK & SAFETY ===",
    "- Frontend: React 19, TypeScript, Tailwind CSS, Lucide Icons",
    "- Backend: Node.js + Express (API routes: /api/complaints, /api/complaints/reset, /api/analyze, /api/audit)",
    "- AI & Validation: @google/genai (server-side only with retry/fallback) + Zod schemas + XML untrusted-input boundaries",
    "",
    "=== CURRENT LIVE DATA SNAPSHOT ===",
    `Total Complaints: ${complaints.length} | AI-Analysed: ${analyzed.length} | Repeated Groups: ${groups.length}`,
    ...groups.map(
      (g) => `- Group ${g.id}: ${g.title} [${g.complaintIds.join(", ")}]`
    ),
    ...(sampleAnalysis
      ? [
          "",
          `=== SAMPLE AI ANALYSIS (${sampleAnalysis.id}) ===`,
          formatAnalysisReport(sampleAnalysis),
        ]
      : []),
    "",
    "Please tell me: (1) any bugs or missing edge cases, (2) how well this fits the hackathon problem statement, and (3) what improvements would impress judges most.",
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = "text/plain;charset=utf-8"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatSubmissionReceipt(complaint: Complaint): string {
  return [
    "EduResolve AI — Grievance Submission Receipt",
    `Tracking ID: ${complaint.id}`,
    `Category: ${complaint.category}`,
    `Status: ${complaint.status}`,
    `Submitted At: ${new Date(complaint.createdAt).toLocaleString()}`,
    "Student Identity: Anonymized",
    "",
    "Description:",
    complaint.description,
  ].join("\n");
}

export function formatAnalysisReport(complaint: Complaint): string {
  const a = complaint.aiAnalysis;
  if (!a) {
    return [
      `EduResolve AI — Complaint ${complaint.id}`,
      `Category: ${complaint.category} | Status: ${complaint.status} | Urgency: ${complaint.urgency}`,
      "",
      complaint.description,
    ].join("\n");
  }

  return [
    `EduResolve AI — Grievance Analysis Report (${complaint.id})`,
    `Category: ${a.category} | Priority: ${a.urgency} | Confidence: ${a.confidenceLevel}`,
    `Department: ${complaint.assignedDepartment || a.suggestedResponsibleDepartment}`,
    ...(complaint.slaDeadline
      ? [`SLA Deadline: ${complaint.slaDeadline.slice(0, 10)}`]
      : []),
    `Model: ${a.modelUsed ?? "Gemini AI"}`,
    "",
    "1. Summary:",
    a.summary,
    "",
    "2. Priority & Urgency Rationale:",
    a.urgencyRationale,
    "",
    "3. Important Facts (from complaint text):",
    ...a.importantFacts.map((f) => `- ${f}`),
    "",
    "4. Missing Operational Information:",
    ...(a.missingInformation.length > 0
      ? a.missingInformation.map((m) => `- ${m}`)
      : ["- None"]),
    "",
    "5. Possible Root Causes (Unverified Hypotheses):",
    ...a.possibleRootCauses.map(
      (c, i) =>
        `${i + 1}. ${c.hypothesis} [Hypothesis · Type: ${c.causeType ?? "Process"} · Confidence: ${c.confidence ?? a.confidenceLevel} · Status: ${c.verificationStatus ?? "Unverified"}]\n   Supporting Evidence: ${c.supportingEvidence}\n   Contradictory / Missing Evidence: ${c.contradictoryEvidence ?? "None observed in current text; verify records."}\n   Verification Needed: ${c.verificationNeeded}`
    ),
    ...(a.fiveWhysChain && a.fiveWhysChain.length > 0
      ? [
          "",
          "5b. 5 Whys Hypothesis Chain:",
          ...a.fiveWhysChain.map(
            (step, idx) =>
              `  ${idx + 1}. [${step.stepLabel} · Hypothesis] ${step.statement}`
          ),
        ]
      : []),
    "",
    "6. Smart Duplicate & Similar Previous Complaints:",
    ...(a.similarPreviousComplaints.length > 0
      ? a.similarPreviousComplaints.map(
          (s) =>
            `- ${s.complaintId}${s.matchType ? ` [${s.matchType}${s.similarityScore ? ` · ${s.similarityScore}%` : ""}]` : ""}: ${s.similarityReason}`
        )
      : ["- None identified"]),
    "",
    "7. Recommended Immediate Action:",
    a.recommendedImmediateAction,
    "",
    "8. Long-Term Prevention Strategy:",
    a.longTermPreventionStrategy,
    "",
    "9. Suggested Responsible Department:",
    a.suggestedResponsibleDepartment,
    ...(complaint.studentFeedback
      ? [
          "",
          "10. Student Resolution Feedback:",
          `Rating: ${complaint.studentFeedback.rating}/5 | Actually Resolved: ${
            complaint.studentFeedback.actuallyResolved ? "Yes" : "No (Reopened)"
          } | Comment: ${complaint.studentFeedback.comment}`,
        ]
      : []),
  ].join("\n");
}

export function needsVerificationCheck(complaint: Complaint): boolean {
  if (complaint.status !== "Resolved") return false;
  const hasAdminNote = Boolean(complaint.adminNotes?.trim());
  const hasVerifiedHypothesis = Boolean(
    complaint.aiAnalysis?.possibleRootCauses.some(
      (c) => c.verificationStatus === "Verified"
    )
  );
  const hasMissingInfo =
    (complaint.aiAnalysis?.missingInformation.length ?? 0) > 0;

  // Smart check: flag resolved complaints that lack staff verification notes/confirmed hypothesis,
  // or still have unresolved missing info without any admin verification note.
  if (!hasAdminNote && !hasVerifiedHypothesis) return true;
  if (hasMissingInfo && !hasAdminNote) return true;
  return false;
}

export function formatDepartmentTicket(complaint: Complaint): string {
  const a = complaint.aiAnalysis;
  const ticketDate = new Date().toISOString().slice(0, 10);
  if (!a) {
    return [
      `DEPARTMENT ACTION TICKET — ${complaint.id}`,
      `Date: ${ticketDate} | Category: ${complaint.category} | Urgency: ${complaint.urgency}`,
      `Summary: ${complaint.description}`,
      "Note: Run Gemini AI Analysis to generate full department routing and verification checklist.",
    ].join("\n");
  }

  const verifiedOrTopHypotheses = a.possibleRootCauses
    .filter((c) => c.verificationStatus !== "Rejected")
    .slice(0, 2)
    .map(
      (c, i) =>
        `  ${i + 1}. [${c.verificationStatus === "Verified" ? "Staff Verified" : "Hypothesis"}] ${c.hypothesis}`
    );

  return [
    `DEPARTMENT ACTION TICKET — ${complaint.id}`,
    `Assigned Department: ${a.suggestedResponsibleDepartment}`,
    `Category: ${a.category} | Urgency: ${a.urgency} | Created: ${ticketDate}`,
    "",
    `Issue Summary: ${a.summary}`,
    "",
    "Immediate Action Requested:",
    a.recommendedImmediateAction,
    ...(verifiedOrTopHypotheses.length > 0
      ? ["", "Suspected Root-Cause Hypotheses to Check:", ...verifiedOrTopHypotheses]
      : []),
    ...(a.missingInformation.length > 0
      ? [
          "",
          "Information Still Needed From Student/Records:",
          ...a.missingInformation.slice(0, 3).map((m) => `  - ${m}`),
        ]
      : []),
  ].join("\n");
}

export function formatGroupReport(group: ComplaintGroup): string {
  return [
    `EduResolve AI — Repeated Complaint Group (${group.id})`,
    `Title: ${group.title}`,
    `Complaints: ${group.complaintIds.join(", ")}`,
    `Status Breakdown: Open ${group.openCount} | Investigating ${group.investigatingCount} | Resolved ${group.resolvedCount}`,
    `Highest Urgency: ${group.highestUrgency} | Repeat Risk: ${group.repeatRisk} (${group.repeatRiskReason})`,
    "Cause Status: Unverified Pattern (requires inspection)",
    "",
    "Pattern Summary:",
    group.patternSummary,
    "",
    "Recommended Verification Steps:",
    ...group.recommendedVerificationSteps.map((s) => `- ${s}`),
  ].join("\n");
}

export function formatAllGroupsReport(groups: ComplaintGroup[]): string {
  if (groups.length === 0) {
    return "EduResolve AI — Repeated Complaint Groups\nNo repeated complaint clusters detected yet.";
  }
  return [
    "EduResolve AI — All Repeated Complaint Groups",
    `Total Groups: ${groups.length}`,
    "Policy: Pattern correlation is not proven common cause without staff verification.",
    "",
    ...groups.map((g) => formatGroupReport(g) + "\n\n---"),
  ].join("\n");
}

export function formatPreventionAndAuditReport(
  complaints: Complaint[],
  groups: ComplaintGroup[],
  auditReport: AuditReport | null
): string {
  const unresolved = complaints.filter((c) => c.status !== "Resolved");
  const analyzedPreventions = complaints
    .filter((c) => Boolean(c.aiAnalysis?.longTermPreventionStrategy))
    .map(
      (c) =>
        `- [${c.id} · ${c.category}] ${c.aiAnalysis!.longTermPreventionStrategy}`
    );

  const lines = [
    "EduResolve AI — Prevention & Insights Report",
    `Generated: ${new Date().toLocaleString()}`,
    `Total Complaints: ${complaints.length} | Unresolved: ${unresolved.length} | Pattern Groups: ${groups.length}`,
    "",
    "Recurring Pattern Clusters:",
    ...groups.map(
      (g) =>
        `- ${g.title} (${g.complaintIds.join(", ")}): ${g.openCount + g.investigatingCount} unresolved`
    ),
  ];

  if (analyzedPreventions.length > 0) {
    lines.push("", "AI-Recommended Prevention Strategies:", ...analyzedPreventions);
  }

  if (auditReport) {
    lines.push(
      "",
      `AI Audit Status: ${auditReport.overallStatus}`,
      `Audit Summary: ${auditReport.summary}`,
      ...auditReport.findings.map(
        (f) => `- [${f.severity}] ${f.checkType} (${f.targetId}): ${f.finding}`
      )
    );
  }

  return lines.join("\n");
}

export function formatWorkspaceSummary(
  complaints: Complaint[],
  groups: ComplaintGroup[]
): string {
  const openCount = complaints.filter((c) => c.status !== "Resolved").length;
  const resolvedCount = complaints.filter((c) => c.status === "Resolved").length;
  const analyzedCount = complaints.filter((c) => Boolean(c.aiAnalysis)).length;

  return [
    "EduResolve AI — Campus Grievance Intelligence Summary",
    `Total Complaints: ${complaints.length}`,
    `Active Unresolved: ${openCount}`,
    `Resolved: ${resolvedCount}`,
    `AI-Analysed: ${analyzedCount}`,
    `Repeated Pattern Groups: ${groups.length}`,
    "",
    "Repeated Groups:",
    ...groups.map(
      (g) => `- ${g.id}: ${g.title} (${g.complaintIds.join(", ")})`
    ),
    "",
    "Complaints:",
    ...complaints.map(
      (c) =>
        `- ${c.id} [${c.category} · ${c.status} · ${c.urgency}]: ${c.description}`
    ),
  ].join("\n");
}

function csvEscape(value: string | number | boolean | undefined | null): string {
  const str = value === undefined || value === null ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatComplaintsCsv(
  complaints: Complaint[],
  evaluateSla: (c: Complaint) => {
    pendingDays: number;
    deadlineStatus: string;
    needsEscalation: boolean;
  },
  resolveDept: (c: Complaint) => string
): string {
  const headers = [
    "Complaint ID",
    "Category",
    "Priority",
    "Priority Reason",
    "Status",
    "Assigned Department",
    "Submitted Date",
    "Pending Days",
    "SLA Deadline",
    "Deadline Status",
    "Escalation Needed",
    "Escalated",
    "Action Taken",
    "Resolved Date",
    "Student Feedback Rating",
    "Student Verified Solved",
    "AI Summary",
    "Root-Cause Hypotheses (Unverified unless Staff Verified)",
  ];

  const rows = complaints.map((c) => {
    const sla = evaluateSla(c);
    const dept = resolveDept(c);
    const hypotheses = (c.aiAnalysis?.possibleRootCauses ?? [])
      .map(
        (rc, idx) =>
          `H${idx + 1} [${rc.confidence ?? "Low"} · ${
            rc.verificationStatus ?? "Unverified"
          }]: ${rc.hypothesis}`
      )
      .join(" | ");

    return [
      c.id,
      c.category,
      c.urgency,
      c.priorityReason ?? c.aiAnalysis?.urgencyRationale ?? "",
      c.status,
      dept,
      c.createdAt.slice(0, 10),
      sla.pendingDays,
      c.slaDeadline ? c.slaDeadline.slice(0, 10) : "Not set",
      sla.deadlineStatus,
      sla.needsEscalation ? "Yes" : "No",
      c.escalated ? "Yes" : "No",
      c.actionTaken ?? c.adminNotes ?? "",
      c.resolvedAt ? c.resolvedAt.slice(0, 10) : "",
      c.studentFeedback ? c.studentFeedback.rating : "",
      c.studentFeedback ? (c.studentFeedback.actuallyResolved ? "Yes" : "No (Reopened)") : "",
      c.aiAnalysis?.summary ?? "",
      hypotheses,
    ]
      .map(csvEscape)
      .join(",");
  });

  return [headers.map(csvEscape).join(","), ...rows].join("\n");
}

export function formatRecommendationsCsv(
  complaints: Complaint[],
  groups: ComplaintGroup[],
  groupReports: Record<
    string,
    {
      recurrenceRisk?: { level: string; explanation: string };
      preventionPlan?: {
        immediateCorrectiveAction: string;
        longTermPreventiveAction: string;
        suggestedResponsibleDepartment: string;
        implementationTimeline: string;
        measurableSuccessIndicators: string[];
      };
      possibleRootCauses?: Array<{
        hypothesis: string;
        causeType?: string;
        confidence: string;
        verificationStatus?: string;
      }>;
    }
  >
): string {
  const headers = [
    "Scope",
    "Target ID",
    "Title / Category",
    "Recurrence / Repeat Risk",
    "Root-Cause Hypotheses (Unverified unless Staff Verified)",
    "Immediate Corrective Action",
    "Long-Term Preventive Action",
    "Suggested Department",
    "Timeline / Success Indicators",
  ];

  const rows: string[] = [];

  for (const g of groups) {
    const aiRep = groupReports[g.id];
    const hypotheses =
      aiRep?.possibleRootCauses
        ?.map(
          (rc, i) =>
            `H${i + 1} [${rc.causeType ?? "Process"} · ${rc.confidence} · ${rc.verificationStatus ?? "Unverified"}]: ${rc.hypothesis}`
        )
        .join(" | ") ||
      `Unverified pattern (${g.complaintIds.length} complaints): ${g.patternSummary}`;

    rows.push(
      [
        "Repeated Group",
        g.id,
        g.title,
        `${aiRep?.recurrenceRisk?.level ?? g.repeatRisk} (${g.repeatRiskReason})`,
        hypotheses,
        aiRep?.preventionPlan?.immediateCorrectiveAction ??
          g.recommendedVerificationSteps.join(" | "),
        aiRep?.preventionPlan?.longTermPreventiveAction ??
          "Run AI Group Analysis on Complaint Groups page for full long-term plan.",
        aiRep?.preventionPlan?.suggestedResponsibleDepartment ??
          g.categories.join(", "),
        aiRep?.preventionPlan
          ? `${aiRep.preventionPlan.implementationTimeline} — KPIs: ${aiRep.preventionPlan.measurableSuccessIndicators.join("; ")}`
          : "Pending group AI evaluation",
      ]
        .map(csvEscape)
        .join(",")
    );
  }

  for (const c of complaints) {
    if (!c.aiAnalysis) continue;
    const hypotheses = c.aiAnalysis.possibleRootCauses
      .map(
        (rc, i) =>
          `H${i + 1} [${rc.causeType ?? "Process"} · ${rc.confidence ?? "Low"} · ${rc.verificationStatus ?? "Unverified"}]: ${rc.hypothesis}`
      )
      .join(" | ");
    rows.push(
      [
        "Individual Complaint",
        c.id,
        `${c.category} (${c.urgency})`,
        c.status,
        hypotheses,
        c.aiAnalysis.recommendedImmediateAction,
        c.aiAnalysis.longTermPreventionStrategy,
        c.aiAnalysis.suggestedResponsibleDepartment,
        "Verify root-cause hypothesis before closing",
      ]
        .map(csvEscape)
        .join(",")
    );
  }

  return [headers.map(csvEscape).join(","), ...rows].join("\n");
}
