import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import type {
  Complaint,
  ComplaintCategory,
  ComplaintStatus,
  StudentFeedback,
  TimelineEvent,
  UrgencyLevel,
} from "../types/grievance";
import { evaluateComplaintSla, getComplaintTimeline } from "../lib/analytics";

export interface TrackResult {
  id: string;
  category?: ComplaintCategory;
  status: ComplaintStatus;
  urgency?: UrgencyLevel;
  priorityReason?: string;
  assignedDepartment?: string;
  slaDeadline?: string;
  escalated?: boolean;
  actionTaken?: string;
  studentFeedback?: StudentFeedback;
  lastUpdateLabel: string;
  lastUpdatedAt: string;
  timeline?: TimelineEvent[];
}

interface TrackComplaintBoxProps {
  complaints?: Complaint[];
  compact?: boolean;
  onFeedbackRecorded?: () => void;
}

function buildLocalTrackResult(
  id: string,
  complaints: Complaint[]
): TrackResult | null {
  const match = complaints.find((c) => c.id.toUpperCase() === id.toUpperCase());
  if (!match) return null;

  const lastUpdatedAt =
    match.studentFeedback?.submittedAt ??
    match.escalatedAt ??
    match.resolvedAt ??
    match.aiAnalysis?.analyzedAt ??
    match.createdAt;
  const lastUpdateLabel = match.studentFeedback?.reopened
    ? "Reopened by student — pending re-inspection"
    : match.status === "Resolved"
      ? match.studentFeedback?.actuallyResolved
        ? "Resolved & verified by student"
        : "Marked resolved by staff"
      : match.escalated
        ? "Escalated for priority review"
        : match.status === "Investigating"
          ? "Under staff investigation"
          : match.aiAnalysis
            ? "Initial triage & AI review completed"
            : "Received in grievance queue";

  return {
    id: match.id,
    category: match.category,
    status: match.status,
    urgency: match.urgency,
    priorityReason: match.priorityReason,
    assignedDepartment: match.assignedDepartment,
    slaDeadline: match.slaDeadline,
    escalated: match.escalated,
    actionTaken: match.actionTaken,
    studentFeedback: match.studentFeedback,
    lastUpdateLabel,
    lastUpdatedAt,
    timeline: getComplaintTimeline(match),
  };
}

export default function TrackComplaintBox({
  complaints = [],
  compact = false,
  onFeedbackRecorded,
}: TrackComplaintBoxProps) {
  const [queryId, setQueryId] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Student Feedback & Resolution Verification state
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState("");
  const [actuallyResolved, setActuallyResolved] = useState<boolean>(true);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = queryId.trim().toUpperCase();
    if (!cleaned) {
      setResult(null);
      setNotice("Enter a complaint ID such as C105 to check its status.");
      return;
    }

    setIsSearching(true);
    setNotice(null);
    setFeedbackNotice(null);

    try {
      const res = await fetch(
        `/api/track?id=${encodeURIComponent(cleaned)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (res.ok && data.found) {
        setResult(data);
        if (data.studentFeedback) {
          setRating(data.studentFeedback.rating);
          setComment(data.studentFeedback.comment);
          setActuallyResolved(data.studentFeedback.actuallyResolved);
        } else {
          setRating(5);
          setComment("");
          setActuallyResolved(true);
        }
        return;
      }

      const localFallback = buildLocalTrackResult(cleaned, complaints);
      if (localFallback) {
        setResult(localFallback);
        return;
      }

      setResult(null);
      setNotice(
        data.message ||
          `No complaint found with ID ${cleaned}. Please check your tracking ID.`
      );
    } catch {
      const localFallback = buildLocalTrackResult(cleaned, complaints);
      if (localFallback) {
        setResult(localFallback);
      } else {
        setResult(null);
        setNotice(`No complaint found with ID ${cleaned}.`);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    if (comment.trim().length < 3) {
      setFeedbackNotice({
        type: "error",
        text: "Please enter a brief note describing whether your issue was resolved.",
      });
      return;
    }

    setIsSubmittingFeedback(true);
    setFeedbackNotice(null);

    try {
      const res = await fetch(
        `/api/complaints/${encodeURIComponent(result.id)}/feedback`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rating,
            comment: comment.trim(),
            actuallyResolved,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to save resolution feedback.");
      }

      if (data.tracking) {
        setResult(data.tracking);
      }
      setFeedbackNotice({
        type: "success",
        text:
          data.message ||
          (actuallyResolved
            ? "Thank you! Feedback recorded."
            : "Complaint reopened and routed for staff re-inspection."),
      });
      onFeedbackRecorded?.();
    } catch (err: unknown) {
      setFeedbackNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not submit feedback right now.",
      });
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const statusColor = (status: ComplaintStatus) => {
    if (status === "Resolved") return "text-emerald-700";
    if (status === "Investigating") return "text-navy-700";
    return "text-amber-700";
  };

  const slaEval = result
    ? evaluateComplaintSla({
        id: result.id,
        category: result.category ?? "Other",
        description: "",
        status: result.status,
        urgency: result.urgency ?? "Medium",
        createdAt:
          result.timeline?.[0]?.timestamp ?? result.lastUpdatedAt,
        slaDeadline: result.slaDeadline,
        resolvedAt:
          result.status === "Resolved" ? result.lastUpdatedAt : undefined,
      })
    : null;

  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white ${
        compact ? "p-5" : "p-6"
      }`}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-navy-900">
            Track My Complaint &amp; Verify Resolution
          </h3>
          <p className="text-xs text-slate-500">
            Enter a complaint ID (e.g. C105, C106, C115) to view status, SLA
            timeline, and confirm whether your issue was resolved
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-navy-700" />
          Privacy-safe · No student names shown
        </span>
      </div>

      <form
        onSubmit={(e) => void handleTrack(e)}
        className="mt-3 flex flex-col gap-2 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={queryId}
            onChange={(e) => setQueryId(e.target.value)}
            placeholder="Enter Complaint ID (e.g. C105, C106, C115)"
            aria-label="Complaint tracking ID"
            maxLength={16}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 font-mono text-xs uppercase text-slate-900 outline-none focus:border-navy-700"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
        >
          {isSearching ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Checking...
            </>
          ) : (
            "Track Status"
          )}
        </button>
      </form>

      {notice && <p className="mt-3 text-xs text-slate-600">{notice}</p>}

      {result && (
        <div className="mt-4 space-y-4 border-t border-slate-200 pt-4 text-xs">
          {/* Status & SLA Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-navy-900">
                {result.id}
              </span>
              {result.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700">
                    {result.category}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${statusColor(
                  result.status
                )}`}
              >
                {result.status === "Resolved" ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                {result.status}
              </span>
              {result.urgency && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-semibold ${
                      result.urgency === "Critical"
                        ? "text-rose-700"
                        : result.urgency === "High"
                          ? "text-amber-700"
                          : "text-slate-600"
                    }`}
                  >
                    {result.urgency} Priority
                  </span>
                </>
              )}
              {result.escalated && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 font-semibold text-rose-800">
                    Escalated
                  </span>
                </>
              )}
            </div>
            <div className="font-mono text-slate-600 tabular-nums">
              Last update: {result.lastUpdateLabel} (
              {new Date(result.lastUpdatedAt).toLocaleDateString()})
            </div>
          </div>

          {/* Department, SLA Deadline & Action Taken */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                Assigned Department
              </p>
              <p className="mt-0.5 font-medium text-navy-900">
                {result.assignedDepartment || "Pending routing"}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                SLA Deadline &amp; Pending Days
              </p>
              <p className="mt-0.5 font-mono font-medium text-navy-900">
                {result.slaDeadline
                  ? `${new Date(result.slaDeadline).toLocaleDateString()} (${
                      slaEval?.deadlineStatus ?? "Tracked"
                    })`
                  : `${slaEval?.pendingDays ?? 0}d pending (No deadline set)`}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                Latest Recorded Staff Action
              </p>
              <p className="mt-0.5 text-slate-700">
                {result.actionTaken || "Pending administrative inspection log"}
              </p>
            </div>
          </div>

          {/* Complete Complaint Timeline */}
          {result.timeline && result.timeline.length > 0 && (
            <div>
              <p className="font-semibold text-navy-900">
                Complaint Timeline ({result.timeline.length} milestones)
              </p>
              <ol className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3.5">
                {result.timeline.map((evt) => (
                  <li key={evt.id} className="relative">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-navy-900">
                        {evt.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {evt.actor} · {new Date(evt.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                    {evt.detail && (
                      <p className="mt-0.5 text-slate-600">{evt.detail}</p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Student Feedback & Resolution Verification */}
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-navy-900">
                <MessageSquare className="h-3.5 w-3.5 text-navy-700" />
                <span>Student Resolution Verification &amp; Feedback</span>
              </div>
              {result.studentFeedback && (
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    result.studentFeedback.actuallyResolved
                      ? "text-emerald-700"
                      : "text-rose-700"
                  }`}
                >
                  {result.studentFeedback.actuallyResolved ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verified Solved ({result.studentFeedback.rating}/5)
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopened by Student ({result.studentFeedback.rating}/5)
                    </>
                  )}
                </span>
              )}
            </div>

            {feedbackNotice && (
              <div
                className={`mt-2.5 rounded-lg border px-3 py-2 text-xs ${
                  feedbackNotice.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {feedbackNotice.text}
              </div>
            )}

            <form
              onSubmit={(e) => void handleSubmitFeedback(e)}
              className="mt-3 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="block text-[11px] font-medium text-slate-600">
                    Experience Rating
                  </span>
                  <div className="mt-1 flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setRating(num)}
                        aria-label={`Rate ${num} out of 5`}
                        className={`inline-flex h-7 w-7 items-center justify-center rounded border text-xs font-semibold cursor-pointer ${
                          rating >= num
                            ? "border-amber-300 bg-amber-50 text-amber-700"
                            : "border-slate-200 bg-white text-slate-400"
                        }`}
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 min-w-[220px]">
                  <span className="block text-[11px] font-medium text-slate-600">
                    Was your original problem actually resolved?
                  </span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActuallyResolved(true)}
                      className={`rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer ${
                        actuallyResolved
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-slate-300 bg-white text-slate-600"
                      }`}
                    >
                      Yes, Actually Resolved
                    </button>
                    <button
                      type="button"
                      onClick={() => setActuallyResolved(false)}
                      className={`rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer ${
                        !actuallyResolved
                          ? "border-rose-300 bg-rose-50 text-rose-800"
                          : "border-slate-300 bg-white text-slate-600"
                      }`}
                    >
                      No, Still Unresolved (Reopen)
                    </button>
                  </div>
                </div>
              </div>

              {!actuallyResolved && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span>
                    Selecting &ldquo;No, Still Unresolved&rdquo; will reopen{" "}
                    {result.id} to Open status — administrative closure never
                    counts as solved without your confirmation.
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share verification feedback (e.g., 'Tested today and still showing fee unpaid')"
                  maxLength={500}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-navy-700"
                />
                <button
                  type="submit"
                  disabled={isSubmittingFeedback}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {isSubmittingFeedback
                    ? "Submitting..."
                    : actuallyResolved
                      ? "Submit Feedback"
                      : "Submit & Reopen Complaint"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
