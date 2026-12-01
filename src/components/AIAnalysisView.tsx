import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Copy,
  Download,
  FileSearch,
  GitBranch,
  HelpCircle,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  RotateCcw,
  Share2,
  ShieldAlert,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  COMPLAINT_STATUSES,
  URGENCY_LEVELS,
  type Complaint,
  type ComplaintCategory,
  type ComplaintGroup,
  type ComplaintStatus,
  type HypothesisVerificationStatus,
  type UrgencyLevel,
} from "../types/grievance";
import {
  DEPARTMENT_LIST,
  buildLinkedProblemsChain,
  evaluateComplaintSla,
  getComplaintTimeline,
  getEscalationLadderInfo,
  isConfidentialComplaint,
  resolveDepartmentLabel,
  resolveRootCauseType,
} from "../lib/analytics";
import {
  buildTabUrl,
  copyTextToClipboard,
  downloadTextFile,
  formatAnalysisReport,
  formatDepartmentTicket,
  needsVerificationCheck,
  shareOrCopyContent,
} from "../lib/share";

export interface NewPatternAlert {
  status: "existing" | "emerging";
  groupTitle?: string;
}

interface AIAnalysisViewProps {
  complaints: Complaint[];
  groups: ComplaintGroup[];
  selectedComplaintId: string;
  onSelectComplaintId: (id: string) => void;
  onRunAnalysis: (complaintId: string) => Promise<void>;
  onVerifyHypothesis: (
    complaintId: string,
    hypothesisIndex: number,
    verificationStatus: HypothesisVerificationStatus
  ) => Promise<void>;
  onUpdateComplaintDetails: (payload: {
    id: string;
    status?: ComplaintStatus;
    urgency?: UrgencyLevel;
    assignedDepartment?: string;
    slaDeadline?: string;
    actionTaken?: string;
    escalated?: boolean;
    escalationReason?: string;
  }) => Promise<void>;
  onDraftReply: (complaintId: string) => Promise<void>;
  isAnalyzing: boolean;
  isDraftingReply: boolean;
  analysisError: string | null;
  patternAlert?: NewPatternAlert;
  onNavigateToGroups: () => void;
  onOpenSharePreview: (title: string, text: string) => void;
  onOpenPlaybook: (category: ComplaintCategory) => void;
}

export default function AIAnalysisView({
  complaints,
  groups,
  selectedComplaintId,
  onSelectComplaintId,
  onRunAnalysis,
  onVerifyHypothesis,
  onUpdateComplaintDetails,
  onDraftReply,
  isAnalyzing,
  isDraftingReply,
  analysisError,
  patternAlert,
  onNavigateToGroups,
  onOpenSharePreview,
  onOpenPlaybook,
}: AIAnalysisViewProps) {
  const [reportShared, setReportShared] = useState(false);
  const [verifyingIndex, setVerifyingIndex] = useState<number | null>(null);
  const [generatedTicket, setGeneratedTicket] = useState<string | null>(null);
  const [ticketCopied, setTicketCopied] = useState(false);
  const [replyTextDraft, setReplyTextDraft] = useState<string>("");
  const [replyCopied, setReplyCopied] = useState(false);

  // Workflow, SLA & Escalation state
  const [deptDraft, setDeptDraft] = useState<string>("");
  const [statusDraft, setStatusDraft] = useState<ComplaintStatus>("Open");
  const [urgencyDraft, setUrgencyDraft] = useState<UrgencyLevel>("Medium");
  const [slaDraft, setSlaDraft] = useState<string>("");
  const [actionDraft, setActionDraft] = useState<string>("");
  const [escalationReasonDraft, setEscalationReasonDraft] = useState<string>("");
  const [isSavingWorkflow, setIsSavingWorkflow] = useState(false);
  const [workflowSavedMsg, setWorkflowSavedMsg] = useState<string | null>(null);
  const [escNoteCopied, setEscNoteCopied] = useState(false);

  const selected =
    complaints.find((c) => c.id === selectedComplaintId) ?? complaints[0];

  const analysis = selected?.aiAnalysis;
  const needsCheck = selected ? needsVerificationCheck(selected) : false;
  const confidential = selected ? isConfidentialComplaint(selected) : false;
  const matchedGroup = selected
    ? groups.find((g) => g.complaintIds.includes(selected.id))
    : undefined;
  const linkedChain = selected
    ? buildLinkedProblemsChain({ kind: "complaint", complaint: selected })
    : null;
  const slaEval = selected ? evaluateComplaintSla(selected) : null;
  const escalationLadder = selected ? getEscalationLadderInfo(selected) : null;
  const timeline = selected ? getComplaintTimeline(selected) : [];

  useEffect(() => {
    setGeneratedTicket(null);
    setTicketCopied(false);
    setReplyCopied(false);
    setWorkflowSavedMsg(null);
  }, [selectedComplaintId]);

  useEffect(() => {
    if (!selected) return;
    setReplyTextDraft(selected.draftReply?.replyText ?? "");
    setDeptDraft(resolveDepartmentLabel(selected));
    setStatusDraft(selected.status);
    setUrgencyDraft(selected.urgency);
    setSlaDraft(selected.slaDeadline ? selected.slaDeadline.slice(0, 10) : "");
    setActionDraft(selected.actionTaken ?? "");
    setEscalationReasonDraft(selected.escalationReason ?? "");
  }, [
    selected?.id,
    selected?.status,
    selected?.urgency,
    selected?.assignedDepartment,
    selected?.slaDeadline,
    selected?.actionTaken,
    selected?.escalationReason,
    selected?.draftReply?.replyText,
    selected?.draftReply?.generatedAt,
  ]);

  const handleSaveWorkflow = async () => {
    if (!selected) return;
    setIsSavingWorkflow(true);
    setWorkflowSavedMsg(null);
    try {
      await onUpdateComplaintDetails({
        id: selected.id,
        status: statusDraft,
        urgency: urgencyDraft,
        assignedDepartment: deptDraft,
        slaDeadline: slaDraft ? new Date(`${slaDraft}T17:00:00.000Z`).toISOString() : "",
        actionTaken: actionDraft,
      });
      setWorkflowSavedMsg("SLA, routing & action update saved to timeline.");
    } finally {
      setIsSavingWorkflow(false);
    }
  };

  const handleTriggerEscalation = async () => {
    if (!selected) return;
    setIsSavingWorkflow(true);
    setWorkflowSavedMsg(null);
    try {
      await onUpdateComplaintDetails({
        id: selected.id,
        escalated: true,
        escalationReason:
          escalationReasonDraft.trim() ||
          slaEval?.escalationHint ||
          "Escalated by administrator for priority intervention.",
      });
      setWorkflowSavedMsg(`Complaint ${selected.id} explicitly escalated.`);
    } finally {
      setIsSavingWorkflow(false);
    }
  };

  const handleCopyEscalationNote = async () => {
    if (!selected || !escalationLadder) return;
    const ok = await copyTextToClipboard(escalationLadder.escalationNote);
    if (ok) {
      setEscNoteCopied(true);
      setTimeout(() => setEscNoteCopied(false), 2200);
    } else {
      onOpenSharePreview(
        `Escalation Note — ${selected.id}`,
        escalationLadder.escalationNote
      );
    }
  };

  const handleCopyReplyDraft = async () => {
    if (!selected || !replyTextDraft.trim()) return;
    const ok = await copyTextToClipboard(replyTextDraft);
    if (ok) {
      setReplyCopied(true);
      setTimeout(() => setReplyCopied(false), 2200);
    } else {
      onOpenSharePreview(
        `Student Acknowledgment Draft — ${selected.id}`,
        replyTextDraft
      );
    }
  };

  const handleShareReport = async () => {
    if (!selected) return;
    const result = await shareOrCopyContent({
      title: `EduResolve AI — Analysis Report (${selected.id})`,
      text: formatAnalysisReport(selected),
      url: buildTabUrl("analysis", selected.id),
    });
    if (result.status === "shared" || result.status === "copied") {
      setReportShared(true);
      setTimeout(() => setReportShared(false), 2200);
    } else if (result.status === "failed") {
      onOpenSharePreview(
        `AI Analysis Report (${selected.id})`,
        result.fullText
      );
    }
  };

  const handleDownloadReport = () => {
    if (!selected) return;
    downloadTextFile(
      `eduresolve-analysis-${selected.id}.txt`,
      formatAnalysisReport(selected)
    );
  };

  const handleVerifyClick = async (
    index: number,
    status: HypothesisVerificationStatus
  ) => {
    if (!selected) return;
    setVerifyingIndex(index);
    try {
      await onVerifyHypothesis(selected.id, index, status);
    } finally {
      setVerifyingIndex(null);
    }
  };

  const handleGenerateTicket = () => {
    if (!selected) return;
    setGeneratedTicket(formatDepartmentTicket(selected));
    setTicketCopied(false);
  };

  const handleCopyTicket = async () => {
    if (!generatedTicket || !selected) return;
    const ok = await copyTextToClipboard(generatedTicket);
    if (ok) {
      setTicketCopied(true);
      setTimeout(() => setTicketCopied(false), 2200);
    } else {
      onOpenSharePreview(
        `Department Ticket — ${selected.id}`,
        generatedTicket
      );
    }
  };

  const urgencyClass = (urgency: string) => {
    if (urgency === "Critical") return "text-rose-800 font-bold";
    if (urgency === "High") return "text-rose-700 font-semibold";
    if (urgency === "Medium") return "text-amber-700 font-semibold";
    return "text-emerald-700 font-semibold";
  };

  const confidenceClass = (level: string) => {
    if (level === "High") return "text-emerald-700";
    if (level === "Medium") return "text-navy-700";
    return "text-amber-700";
  };

  if (!selected) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
        No complaints available. Submit a complaint or load sample data first.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Selector & Target Complaint */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="complaintSelector"
                className="block text-sm font-semibold text-navy-900"
              >
                Select Complaint for Gemini AI Analysis &amp; Case Management
              </label>
              <span className="text-xs font-medium text-slate-500">
                AI suggests, staff verify.
              </span>
            </div>
            <select
              id="complaintSelector"
              value={selected.id}
              onChange={(e) => onSelectComplaintId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-100"
            >
              {complaints.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} — [{c.category} · {c.urgency}] {c.description.slice(0, 75)}
                  {c.description.length > 75 ? "..." : ""}
                  {c.aiAnalysis ? " (Analysed)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenPlaybook(selected.category)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-navy-900 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <ClipboardList className="h-4 w-4 text-navy-700" />
              Playbook
            </button>
            <button
              type="button"
              onClick={() => void handleShareReport()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              {reportShared ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4" />
                  Share
                </>
              )}
            </button>

            {analysis && (
              <button
                type="button"
                onClick={handleDownloadReport}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Export
              </button>
            )}

            <button
              type="button"
              disabled={isDraftingReply}
              onClick={() => void onDraftReply(selected.id)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-navy-900 transition hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {isDraftingReply ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Drafting Reply...
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" />
                  Draft reply to student
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void onRunAnalysis(selected.id)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analysing with Gemini AI...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {analysis ? "Re-run Analysis" : "Analyse with Gemini AI"}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Original Complaint Text separated cleanly via hairline divider */}
        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-navy-900">
              {selected.id}
            </span>
            {confidential && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2 py-0.5 font-bold text-rose-900">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Confidential (Grievance Coordinator Only)
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">
              {selected.category}
            </span>
            <span aria-hidden="true">·</span>
            <span className={urgencyClass(selected.urgency)}>
              Priority: {selected.urgency}
            </span>
            <span aria-hidden="true">·</span>
            <span>Student Identity: Anonymized</span>
            <span aria-hidden="true">·</span>
            <span>Status: {selected.status}</span>
            {selected.escalated && (
              <>
                <span aria-hidden="true">·</span>
                <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 font-semibold text-rose-800">
                  Escalated
                </span>
              </>
            )}
            {needsCheck && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Needs Check (Resolved without verification notes)
                </span>
              </>
            )}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-800">
            {selected.description}
          </p>
          {selected.priorityReason && (
            <p className="mt-2 text-xs text-slate-600">
              <span className="font-semibold text-navy-900">
                Priority Classification Reason:
              </span>{" "}
              {selected.priorityReason}
            </p>
          )}
        </div>

        {analysisError && (
          <div className="mt-4 flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">
                  AI Assistant Is Temporarily Busy — Showing Standard Triage Info
                </p>
                <p className="mt-0.5 text-xs text-amber-900">{analysisError}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void onRunAnalysis(selected.id)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Try AI Analysis Again
            </button>
          </div>
        )}
      </section>

      {/* Admin SLA Deadline, Department Routing & Explicit Escalation Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-navy-900">
            <CalendarClock className="h-4 w-4 text-navy-700" />
            <div>
              <h3 className="text-sm font-bold">
                SLA Deadline, Department Routing &amp; Escalation Control
              </h3>
              <p className="text-xs text-slate-500">
                Set target deadlines, assign responsible office, record actions
                taken, and escalate overdue complaints explicitly
              </p>
            </div>
          </div>

          {slaEval && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
              <span className="text-slate-600">
                {slaEval.pendingDays}d pending
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`rounded border px-2 py-0.5 font-semibold ${
                  slaEval.deadlineStatus === "Overdue"
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : slaEval.deadlineStatus === "Due Soon"
                      ? "border-amber-200 bg-amber-50 text-amber-800"
                      : slaEval.deadlineStatus === "Resolved"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                SLA: {slaEval.deadlineStatus}
              </span>
            </div>
          )}
        </div>

        {escalationLadder && (
          <div className="mt-3 flex flex-col gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2 sm:items-center">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:mt-0" />
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-amber-300 bg-white px-2 py-0.5 font-bold text-amber-900">
                  {escalationLadder.badgeLabel}
                </span>
                <span className="text-amber-900">
                  {selected.urgency} urgency open for{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    {escalationLadder.pendingDays}
                  </span>{" "}
                  days ({escalationLadder.tier === "coordinator" ? "> 14d" : "> 7d"}{" "}
                  ladder rule)
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyEscalationNote()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 whitespace-nowrap cursor-pointer"
            >
              {escNoteCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied Escalation Note
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Escalation Note
                </>
              )}
            </button>
          </div>
        )}

        {slaEval?.needsEscalation && !selected.escalated && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            <span>
              <strong>Needs Escalation:</strong> {slaEval.escalationHint}.
              Escalation has NOT been triggered automatically — click &ldquo;Escalate
              Now&rdquo; below to record an official escalation.
            </span>
          </div>
        )}

        {workflowSavedMsg && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
            {workflowSavedMsg}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Assigned Department
            </label>
            <select
              value={confidential ? "Grievance Coordinator" : deptDraft}
              disabled={confidential}
              onChange={(e) => setDeptDraft(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-600"
            >
              {DEPARTMENT_LIST.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
              {!DEPARTMENT_LIST.includes(
                deptDraft as (typeof DEPARTMENT_LIST)[number]
              ) &&
                deptDraft && <option value={deptDraft}>{deptDraft}</option>}
            </select>
            {confidential && (
              <p className="mt-1 text-[10px] font-medium text-rose-800">
                Confidential safety reports route strictly to Grievance
                Coordinator.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Priority Level
            </label>
            <select
              value={urgencyDraft}
              onChange={(e) => setUrgencyDraft(e.target.value as UrgencyLevel)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {URGENCY_LEVELS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Resolution Status
            </label>
            <select
              value={statusDraft}
              onChange={(e) =>
                setStatusDraft(e.target.value as ComplaintStatus)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {COMPLAINT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              SLA Resolution Deadline
            </label>
            <input
              type="date"
              value={slaDraft}
              onChange={(e) => setSlaDraft(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Recorded Staff Action / Inspection Outcome
            </label>
            <input
              type="text"
              value={actionDraft}
              onChange={(e) => setActionDraft(e.target.value)}
              placeholder="Document exact verified action taken (used on Timeline & You Said, We Did board)..."
              maxLength={500}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-navy-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Escalation Reason (if escalating)
            </label>
            <input
              type="text"
              value={escalationReasonDraft}
              onChange={(e) => setEscalationReasonDraft(e.target.value)}
              placeholder="Reason for escalating to Dean / Department Head..."
              maxLength={300}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-navy-700"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSavingWorkflow || Boolean(selected.escalated)}
            onClick={() => void handleTriggerEscalation()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {selected.escalated ? "Already Escalated" : "Escalate Now"}
          </button>

          <button
            type="button"
            disabled={isSavingWorkflow}
            onClick={() => void handleSaveWorkflow()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {isSavingWorkflow ? "Saving..." : "Save SLA & Workflow Update"}
          </button>
        </div>
      </section>

      {/* Auto Reply Draft Card */}
      {selected.draftReply && (
        <section className="rounded-xl border border-navy-200 bg-white p-6">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-navy-900">
                <Mail className="h-4 w-4 text-navy-700" />
                <h3 className="text-sm font-bold">
                  Student Acknowledgment Draft — {selected.id}
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Anonymized acknowledgment · States what will be checked and
                target timeframe without promising an outcome
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyReplyDraft()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap cursor-pointer"
            >
              {replyCopied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied Reply
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Reply
                </>
              )}
            </button>
          </div>

          {selected.draftReply.isFallbackTemplate &&
            selected.draftReply.notice && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                {selected.draftReply.notice}
              </div>
            )}

          <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="font-semibold text-slate-600">
                What will be checked:
              </span>{" "}
              <span className="text-slate-800">
                {selected.draftReply.whatWillBeChecked}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="font-semibold text-slate-600">
                Target timeframe:
              </span>{" "}
              <span className="font-mono font-medium text-navy-900">
                {selected.draftReply.targetTimeframe}
              </span>
            </div>
          </div>

          <textarea
            aria-label="Editable student reply draft"
            rows={4}
            value={replyTextDraft}
            onChange={(e) => setReplyTextDraft(e.target.value)}
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-800 outline-none focus:border-navy-700"
          />
        </section>
      )}

      {/* Loading State */}
      {isAnalyzing && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-12 text-center">
          <Loader2 className="h-9 w-9 animate-spin text-navy-800" />
          <h3 className="mt-4 text-base font-semibold text-navy-900">
            Running Structured Grievance Analysis
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Extracting explicitly stated facts, performing smart semantic
            similarity comparisons, and framing unverified root-cause hypotheses
            securely on the server.
          </p>
        </div>
      )}

      {/* Fallback Triage Card when Gemini failed */}
      {!isAnalyzing && !analysis && analysisError && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-navy-900">
                Fallback Triage Summary — {selected.id}
              </h3>
              <p className="text-xs text-slate-500">
                Safe rule-based checklist shown while Gemini AI recovers
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-navy-800">
              {selected.category} · {selected.urgency} Priority
            </span>
          </div>
          {matchedGroup ? (
            <div className="space-y-2 text-xs text-slate-700">
              <p className="font-semibold text-navy-900">
                Matches pattern group: {matchedGroup.title} (
                {matchedGroup.complaintIds.length} reports)
              </p>
              <p>{matchedGroup.patternSummary}</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                {matchedGroup.recommendedVerificationSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-slate-600">
              No existing pattern group matched yet. Route to{" "}
              {resolveDepartmentLabel(selected)} to inspect records before
              confirming a cause.
            </p>
          )}
        </div>
      )}

      {/* Empty State */}
      {!isAnalyzing && !analysis && !analysisError && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-navy-700" />
          <h3 className="mt-3 text-base font-semibold text-navy-900">
            No AI Analysis Generated Yet for{" "}
            <span className="font-mono">{selected.id}</span>
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Click &ldquo;Analyse with Gemini AI&rdquo; above to generate the
            structured root-cause intelligence, contradictory evidence checks,
            semantic duplicate matching, and 5 Whys hypothesis chain.
          </p>
        </div>
      )}

      {/* Structured Assessment */}
      {!isAnalyzing && analysis && (
        <div className="space-y-6">
          {/* New Pattern Alert after AI analysis of a newly submitted complaint */}
          {patternAlert &&
            (() => {
              const liveGroup = groups.find((g) =>
                g.complaintIds.includes(selected.id)
              );
              const joinsExisting =
                patternAlert.status === "existing" &&
                (patternAlert.groupTitle || liveGroup?.title);
              const displayGroupTitle =
                patternAlert.groupTitle || liveGroup?.title;

              return (
                <section
                  className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    joinsExisting
                      ? "border-navy-200 bg-navy-50/60 text-navy-900"
                      : "border-amber-200 bg-amber-50 text-amber-950"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Sparkles
                      className={`mt-0.5 h-5 w-5 shrink-0 ${
                        joinsExisting ? "text-navy-700" : "text-amber-700"
                      }`}
                    />
                    <div>
                      <p className="text-sm font-bold">
                        {joinsExisting
                          ? `Joins existing group: ${displayGroupTitle}`
                          : "New emerging pattern"}
                      </p>
                      <p className="mt-0.5 text-xs opacity-85">
                        {joinsExisting
                          ? "This new grievance matches an established symptom cluster. Review shared verification steps before confirming a common root cause."
                          : liveGroup
                            ? `Formed an early 2-report signal (${liveGroup.title}) — monitor closely for additional reports.`
                            : "No matching multi-report cluster exists yet. Keep monitoring incoming complaints for similar symptoms."}
                      </p>
                    </div>
                  </div>
                  {liveGroup && (
                    <button
                      type="button"
                      onClick={onNavigateToGroups}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      View Group
                    </button>
                  )}
                </section>
              );
            })()}

          {/* Summary & Classifications */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-600">
                <span className="font-mono font-semibold text-navy-900">
                  {selected.id}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-800">
                  Category: {analysis.category}
                </span>
                <span aria-hidden="true">·</span>
                <span className={urgencyClass(analysis.urgency)}>
                  Priority: {analysis.urgency}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${confidenceClass(
                    analysis.confidenceLevel
                  )}`}
                >
                  Overall Confidence: {analysis.confidenceLevel}
                </span>
              </div>
              {analysis.modelUsed && (
                <span className="font-mono text-xs text-slate-400">
                  {analysis.modelUsed}
                </span>
              )}
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  Complaint Summary
                </h3>
                <p className="mt-1 text-base font-medium leading-relaxed text-navy-900">
                  {analysis.summary}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Priority &amp; Urgency Rationale
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {analysis.urgencyRationale}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Confidence Assessment
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {analysis.confidenceExplanation}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Linked Problems Chain (Hypothesis) */}
          {linkedChain && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-navy-900">
                  <Link2 className="h-4 w-4 text-amber-700" />
                  <span>Linked Problems Chain</span>
                </div>
                <span className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-bold text-amber-900">
                  Hypothesis (Unverified Cascade)
                </span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-navy-900">
                {linkedChain.chainTitle}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                {linkedChain.steps.map((step, idx, arr) => (
                  <React.Fragment key={idx}>
                    <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-800">
                      {step}
                    </span>
                    {idx < arr.length - 1 && (
                      <ArrowRight className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
              {linkedChain.note && (
                <p className="mt-2 text-[11px] text-slate-600">
                  {linkedChain.note}
                </p>
              )}
            </section>
          )}

          {/* Important Facts & Missing Information */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 text-navy-900">
                <FileSearch className="h-4 w-4 text-navy-700" />
                <h3 className="text-base font-semibold">
                  Observed Facts (Verified From Text)
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Extracted directly from the complaint text without assumptions
              </p>
              <ul className="mt-4 space-y-2.5">
                {analysis.importantFacts.map((fact, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm text-slate-700"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{fact}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 text-navy-900">
                <HelpCircle className="h-4 w-4 text-amber-600" />
                <h3 className="text-base font-semibold">
                  Missing Information for Verification
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Safe operational details needed before confirming any cause
              </p>
              <ul className="mt-4 space-y-2.5">
                {analysis.missingInformation.length === 0 ? (
                  <li className="text-sm text-slate-500">
                    No critical operational details missing.
                  </li>
                ) : (
                  analysis.missingInformation.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-sm text-slate-700"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>{item}</span>
                    </li>
                  ))
                )}
              </ul>
            </section>
          </div>

          {/* Possible Root Causes (Facts vs Hypotheses vs Confirmed, Supporting & Contradictory Evidence) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-semibold text-navy-900">
                  Possible Root-Cause Hypotheses &amp; Staff Verification
                </h3>
              </div>
              <span className="text-xs font-semibold text-amber-700">
                AI suggests, staff verify — clearly separated from proven causes
              </span>
            </div>

            <div className="mt-2 divide-y divide-slate-100">
              {analysis.possibleRootCauses.map((cause, idx) => {
                const hypConfidence =
                  cause.confidence ?? analysis.confidenceLevel ?? "Low";
                const vStatus = cause.verificationStatus ?? "Unverified";
                const isUpdating = verifyingIndex === idx;

                return (
                  <div key={idx} className="py-5 first:pt-3 last:pb-0">
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-amber-700">
                            Hypothesis {idx + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-navy-800">
                            Type: {resolveRootCauseType(cause)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${confidenceClass(
                              hypConfidence
                            )}`}
                          >
                            Confidence: {hypConfidence}
                          </span>
                          <span aria-hidden="true">·</span>
                          {vStatus === "Verified" ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirmed Cause (Staff Verified)
                            </span>
                          ) : vStatus === "Rejected" ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                              <XCircle className="h-3.5 w-3.5" />
                              Rejected by Staff
                            </span>
                          ) : (
                            <span className="font-medium text-slate-500">
                              Unverified Hypothesis
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-navy-900">
                          {cause.hypothesis}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isUpdating || vStatus === "Verified"}
                          onClick={() => void handleVerifyClick(idx, "Verified")}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                            vStatus === "Verified"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800"
                          } disabled:opacity-70`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {vStatus === "Verified"
                            ? "Verified Cause"
                            : "Mark Verified"}
                        </button>

                        <button
                          type="button"
                          disabled={isUpdating || vStatus === "Rejected"}
                          onClick={() => void handleVerifyClick(idx, "Rejected")}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                            vStatus === "Rejected"
                              ? "border-rose-300 bg-rose-50 text-rose-800"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-800"
                          } disabled:opacity-70`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {vStatus === "Rejected" ? "Rejected" : "Reject"}
                        </button>

                        {vStatus !== "Unverified" && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() =>
                              void handleVerifyClick(idx, "Unverified")
                            }
                            title="Reset verification status"
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
                      <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                        <p className="text-xs font-semibold text-emerald-800">
                          Supporting Evidence
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {cause.supportingEvidence}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                        <p className="text-xs font-semibold text-amber-800">
                          Contradictory / Alternative Evidence
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {cause.contradictoryEvidence ||
                            "No contradictory observations in complaint text; check operational logs before concluding."}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                        <p className="text-xs font-semibold text-navy-800">
                          Verification Needed
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {cause.verificationNeeded}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* "5 Whys" Root-Cause Hypothesis Chain */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-navy-900">
                <GitBranch className="h-4 w-4 text-navy-700" />
                <h3 className="text-base font-semibold">
                  &ldquo;5 Whys&rdquo; Root-Cause Chain (Hypotheses)
                </h3>
              </div>
              <span className="text-xs font-semibold text-amber-700">
                Every causal step is labeled as a hypothesis
              </span>
            </div>

            {analysis.fiveWhysChain && analysis.fiveWhysChain.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {analysis.fiveWhysChain.slice(0, 5).map((step, idx, arr) => (
                  <div key={idx} className="space-y-2.5">
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-navy-900">
                          Step {idx + 1}: {step.stepLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700">
                          Hypothesis
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-slate-800">
                        {step.statement}
                      </p>
                    </div>
                    {idx < arr.length - 1 && (
                      <div className="flex justify-center text-slate-400">
                        <ArrowDown className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-2 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  This saved analysis predates the 5 Whys hypothesis chain.
                  Click &ldquo;Re-run Analysis&rdquo; to generate the chain.
                </span>
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void onRunAnalysis(selected.id)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-navy-900 hover:bg-slate-50 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate 5 Whys Chain
                </button>
              </div>
            )}
          </section>

          {/* Smart Duplicate & Semantically Similar Complaints */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-navy-900">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-navy-700" />
                <h3 className="text-base font-semibold">
                  Smart Duplicate &amp; Similar Historical Complaints
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Anti-superficial comparison (shows shared symptoms vs. key
                differences)
              </span>
            </div>
            {analysis.similarPreviousComplaints.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No verified semantic duplicates or matching complaints found in
                historical records.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {analysis.similarPreviousComplaints.map((sim) => (
                  <div
                    key={sim.complaintId}
                    className="space-y-2 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectComplaintId(sim.complaintId)}
                          className="font-mono text-xs font-bold text-navy-800 hover:underline cursor-pointer"
                        >
                          {sim.complaintId}
                        </button>
                        {sim.matchType && (
                          <span className="rounded border border-navy-200 bg-navy-50 px-2 py-0.5 text-[11px] font-semibold text-navy-800">
                            {sim.matchType}
                            {typeof sim.similarityScore === "number"
                              ? ` · ${sim.similarityScore}%`
                              : ""}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-700">
                      {sim.similarityReason}
                    </p>

                    {(sim.commonSymptoms?.length || sim.keyDifferences?.length) && (
                      <div className="grid grid-cols-1 gap-3 pt-1 text-xs md:grid-cols-2">
                        {sim.commonSymptoms && sim.commonSymptoms.length > 0 && (
                          <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                            <p className="font-semibold text-navy-900">
                              Common Symptoms
                            </p>
                            <ul className="mt-1 space-y-0.5 text-slate-600">
                              {sim.commonSymptoms.map((s, i) => (
                                <li key={i}>• {s}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {sim.keyDifferences && sim.keyDifferences.length > 0 && (
                          <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                            <p className="font-semibold text-slate-700">
                              Key Differences (Why Not Merged)
                            </p>
                            <ul className="mt-1 space-y-0.5 text-slate-600">
                              {sim.keyDifferences.map((d, i) => (
                                <li key={i}>• {d}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Action, Prevention, Department & Ticket Generator */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 text-navy-900">
                <Wrench className="h-4 w-4 text-navy-700" />
                <h3 className="text-sm font-semibold">
                  Recommended Immediate Action
                </h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-700">
                {analysis.recommendedImmediateAction}
              </p>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 text-navy-900">
                <Compass className="h-4 w-4 text-navy-700" />
                <h3 className="text-sm font-semibold">
                  Long-Term Prevention Strategy
                </h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-700">
                {analysis.longTermPreventionStrategy}
              </p>
            </section>

            <section className="rounded-xl border border-slate-200 bg-navy-50/50 p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-navy-900">
                  <Building2 className="h-4 w-4 text-navy-700" />
                  <h3 className="text-sm font-semibold">
                    Suggested Responsible Department
                  </h3>
                </div>
                <p className="mt-3 text-base font-bold text-navy-900">
                  {analysis.suggestedResponsibleDepartment}
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  Subject to routing confirmation by the institutional grievance
                  coordinator.
                </p>
              </div>

              <button
                type="button"
                onClick={handleGenerateTicket}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap cursor-pointer"
              >
                <ClipboardList className="h-4 w-4" />
                Generate Ticket
              </button>
            </section>
          </div>

          {/* Generated Department Handoff Ticket */}
          {generatedTicket && (
            <section className="rounded-xl border border-navy-200 bg-white p-6">
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-navy-900">
                    Department Action Ticket — {selected.id}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ready to copy and forward to{" "}
                    {analysis.suggestedResponsibleDepartment}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyTicket()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap cursor-pointer"
                >
                  {ticketCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied Ticket
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Ticket
                    </>
                  )}
                </button>
              </div>
              <pre className="mt-4 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
                {generatedTicket}
              </pre>
            </section>
          )}
        </div>
      )}

      {/* Student Verification Feedback & Complete Case Timeline (always shown per selected complaint) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5 text-navy-900">
            <Clock className="h-4 w-4 text-navy-700" />
            <h3 className="text-base font-bold">
              Complete Complaint Timeline — {selected.id}
            </h3>
          </div>
          <ol className="mt-4 space-y-3 border-l-2 border-slate-200 pl-4 text-xs">
            {timeline.map((evt) => (
              <li key={evt.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-navy-900">
                    {evt.title}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {evt.actor} · {new Date(evt.timestamp).toLocaleString()}
                  </span>
                </div>
                {evt.detail && (
                  <p className="mt-0.5 leading-relaxed text-slate-600">
                    {evt.detail}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5 text-navy-900">
            <MessageSquare className="h-4 w-4 text-navy-700" />
            <h3 className="text-base font-bold">
              Student Resolution Verification
            </h3>
          </div>
          {!selected.studentFeedback ? (
            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              No student resolution feedback submitted yet for {selected.id}.
              Students can rate the resolution and confirm whether their issue
              was actually solved in Track My Complaint — administrative closure
              alone is never treated as proof.
            </p>
          ) : (
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-bold text-navy-900">
                  Rating: {selected.studentFeedback.rating} / 5
                </span>
                <span
                  className={`rounded border px-2 py-0.5 font-semibold ${
                    selected.studentFeedback.actuallyResolved
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {selected.studentFeedback.actuallyResolved
                    ? "Student Verified Solved"
                    : "Reopened — Issue Unresolved"}
                </span>
              </div>
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 leading-relaxed text-slate-700">
                &ldquo;{selected.studentFeedback.comment}&rdquo;
              </p>
              <p className="font-mono text-[11px] text-slate-400">
                Submitted{" "}
                {new Date(selected.studentFeedback.submittedAt).toLocaleString()}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
