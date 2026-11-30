import type {
  AuditReport,
  Complaint,
  ComplaintGroup,
} from "../types/grievance";

export type TabId = "dashboard" | "submit" | "analysis" | "groups" | "insights";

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
    "1. Dashboard: KPIs (Total, Active Unresolved, Resolved, Repeated Pattern Groups), category bar chart, search/filters, and grievance registry (demo C101-C110 + user submissions).",
    "2. Submit Complaint Form: Optional student name for anonymity; live privacy guardrail blocks passwords, OTPs, card numbers, bank account details, and 12-digit national IDs on both client and server.",
    "3. AI Analysis (Gemini AI): Server-side structured JSON analysis generating 12 sections (summary, category, urgency + rationale, important facts from text only, missing operational info, similar stored complaint IDs, possible root causes strictly labeled as Unverified Hypotheses with evidence and verification steps, confidence level, immediate action, long-term prevention, and suggested department).",
    "4. Complaint Groups: Deterministic clustering of recurring symptoms with an explicit policy warning that correlation is not proven common cause until verified.",
    "5. Prevention & Insights + AI Audit: Admin investigation notes/status updates, dynamic AI prevention strategies, and a 2-layer AI Audit Check (rule-based ID/privacy/hypothesis checks + Gemini claim audit).",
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
    `Submitted By: ${complaint.studentName || "Anonymous"}`,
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
    `Category: ${a.category} | Urgency: ${a.urgency} | Confidence: ${a.confidenceLevel}`,
    `Model: ${a.modelUsed ?? "Gemini AI"}`,
    "",
    "1. Summary:",
    a.summary,
    "",
    "2. Urgency Rationale:",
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
        `${i + 1}. ${c.hypothesis} [Hypothesis · Confidence: ${c.confidence ?? a.confidenceLevel} · Status: ${c.verificationStatus ?? "Unverified"}]\n   Evidence: ${c.supportingEvidence}\n   Verification Needed: ${c.verificationNeeded}`
    ),
    "",
    "6. Similar Previous Complaints:",
    ...(a.similarPreviousComplaints.length > 0
      ? a.similarPreviousComplaints.map(
          (s) => `- ${s.complaintId}: ${s.similarityReason}`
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
    `Highest Urgency: ${group.highestUrgency}`,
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
