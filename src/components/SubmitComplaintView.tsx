import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Loader2,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  COMPLAINT_CATEGORIES,
  type Complaint,
  type ComplaintCategory,
} from "../types/grievance";
import { detectSensitiveInput } from "../lib/privacy";
import {
  buildTabUrl,
  formatSubmissionReceipt,
  shareOrCopyContent,
} from "../lib/share";

interface SubmitComplaintViewProps {
  onComplaintCreated: (
    complaint: Complaint,
    updatedList: Complaint[],
    autoAnalyze: boolean
  ) => Promise<void>;
  onOpenSharePreview: (title: string, text: string) => void;
}

export default function SubmitComplaintView({
  onComplaintCreated,
  onOpenSharePreview,
}: SubmitComplaintViewProps) {
  const [studentName, setStudentName] = useState("");
  const [category, setCategory] = useState<ComplaintCategory>("Scholarship");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdComplaint, setCreatedComplaint] = useState<Complaint | null>(
    null
  );
  const [formShared, setFormShared] = useState(false);
  const [receiptShared, setReceiptShared] = useState(false);

  const privacyWarning = detectSensitiveInput(description);

  const handleShareForm = async () => {
    const result = await shareOrCopyContent({
      title: "EduResolve AI — Student Grievance Submission Form",
      text: "Submit a campus grievance safely and anonymously using EduResolve AI.",
      url: buildTabUrl("submit"),
    });
    if (result.status === "shared" || result.status === "copied") {
      setFormShared(true);
      setTimeout(() => setFormShared(false), 2200);
    } else if (result.status === "failed") {
      onOpenSharePreview("Student Grievance Submission Form", result.fullText);
    }
  };

  const handleShareReceipt = async () => {
    if (!createdComplaint) return;
    const result = await shareOrCopyContent({
      title: `EduResolve AI Receipt — ${createdComplaint.id}`,
      text: formatSubmissionReceipt(createdComplaint),
      url: buildTabUrl("analysis", createdComplaint.id),
    });
    if (result.status === "shared" || result.status === "copied") {
      setReceiptShared(true);
      setTimeout(() => setReceiptShared(false), 2200);
    } else if (result.status === "failed") {
      onOpenSharePreview(
        `Grievance Receipt — ${createdComplaint.id}`,
        result.fullText
      );
    }
  };

  const handleSubmit = async (autoAnalyze: boolean) => {
    setError(null);

    if (description.trim().length < 15) {
      setError(
        "Please enter at least 15 characters describing the issue clearly."
      );
      return;
    }

    if (privacyWarning.detected) {
      setError(
        `Please remove sensitive personal or financial details before submitting (${privacyWarning.reasons.join(", ")}).`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: studentName.trim() || undefined,
          category,
          description: description.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit complaint.");
      }

      setCreatedComplaint(data.complaint);
      setStudentName("");
      setDescription("");

      await onComplaintCreated(data.complaint, data.complaints, autoAnalyze);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to submit complaint."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-navy-900">
              Submit Student Grievance
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Your submission receives a sequential tracking ID immediately and
              can be analysed by Gemini AI to extract key facts, similar prior
              reports, and verification-first next steps.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleShareForm()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-navy-800 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            {formShared ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Form Link Copied
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                Share Form
              </>
            )}
          </button>
        </div>

        {/* Privacy Protection Notice */}
        <div className="mt-5 flex items-start gap-3 border-b border-slate-100 pb-5 text-sm text-navy-900">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
          <div>
            <p className="font-semibold">Student Privacy Protected</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              Name is optional. Never enter passwords, OTPs, PINs, card
              numbers, bank account numbers, or national ID numbers. Share only
              safe operational references such as room number, portal screen, or
              transaction reference ID.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <p>{error}</p>
          </div>
        )}

        {createdComplaint && (
          <div className="mt-5 flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">
                  Complaint Submitted — Tracking ID{" "}
                  <span className="font-mono font-bold">
                    {createdComplaint.id}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-emerald-800">
                  {createdComplaint.category} · Saved and ready for AI review.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleShareReceipt()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
            >
              {receiptShared ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied Receipt
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  Share Receipt
                </>
              )}
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit(true);
          }}
          className="mt-6 space-y-5"
        >
          <div>
            <label
              htmlFor="studentName"
              className="block text-sm font-medium text-slate-700"
            >
              Student Name{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="studentName"
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Leave blank to submit anonymously"
              maxLength={120}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy-700 focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div>
            <label
              htmlFor="category"
              className="block text-sm font-medium text-slate-700"
            >
              Complaint Category <span className="text-rose-600">*</span>
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as ComplaintCategory)
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy-700 focus:ring-2 focus:ring-navy-100"
            >
              {COMPLAINT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="description"
              className="block text-sm font-medium text-slate-700"
            >
              Complaint Description <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="description"
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened, when it occurred, which portal/room/office is involved, and how it affects your academics..."
              maxLength={3000}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy-700 focus:ring-2 focus:ring-navy-100"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
              <span>Minimum 15 characters</span>
              <span>{description.length} / 3000</span>
            </div>

            {privacyWarning.detected && (
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Sensitive pattern detected ({privacyWarning.reasons.join(", ")}
                  ). Please remove private numbers or credentials.
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Submit &amp; Analyse with AI
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSubmit(false)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              Submit Only
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
