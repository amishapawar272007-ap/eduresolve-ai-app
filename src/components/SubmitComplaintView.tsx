import React, { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Mic,
  MicOff,
  Printer,
  QrCode,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  COMPLAINT_CATEGORIES,
  type Complaint,
  type ComplaintCategory,
  type SimilarComplaintMatch,
  type UrgencyLevel,
} from "../types/grievance";
import { detectSensitiveInput } from "../lib/privacy";
import {
  buildTabUrl,
  formatSubmissionReceipt,
  shareOrCopyContent,
} from "../lib/share";
import TrackComplaintBox from "./TrackComplaintBox";

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SubmitComplaintViewProps {
  isAdminMode?: boolean;
  authHeaders?: Record<string, string>;
  onComplaintCreated: (
    complaint: Complaint,
    updatedList: Complaint[] | undefined,
    autoAnalyze: boolean
  ) => Promise<void>;
  onOpenSharePreview: (title: string, text: string) => void;
}

export default function SubmitComplaintView({
  isAdminMode = false,
  authHeaders = {},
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
  const [detectedMatches, setDetectedMatches] = useState<
    SimilarComplaintMatch[]
  >([]);
  const [assignedPriority, setAssignedPriority] = useState<{
    level: UrgencyLevel;
    reason?: string;
  } | null>(null);
  const [formShared, setFormShared] = useState(false);
  const [receiptShared, setReceiptShared] = useState(false);

  // QR Code Modal state
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [qrUrl, setQrUrl] = useState<string>("");

  // Voice Input state (English & Hindi)
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const privacyWarning = detectSensitiveInput(description);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const handleOpenQrModal = async () => {
    const targetUrl =
      buildTabUrl("submit") ||
      (typeof window !== "undefined" ? `${window.location.origin}/?tab=submit` : "");
    setQrUrl(targetUrl);
    try {
      const dataUrl = await QRCode.toDataURL(targetUrl, {
        width: 360,
        margin: 2,
        color: {
          dark: "#0f2447",
          light: "#ffffff",
        },
      });
      setQrDataUrl(dataUrl);
      setQrModalOpen(true);
    } catch {
      setError("Unable to generate QR code right now. Please try Share Form instead.");
    }
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl || typeof document === "undefined") return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 760;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Clean white notice-board card
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Navy header bar
      ctx.fillStyle = "#0f2447";
      ctx.fillRect(0, 0, canvas.width, 112);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 28px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("EduResolve AI", canvas.width / 2, 52);
      ctx.font = "18px sans-serif";
      ctx.fillStyle = "#dbeafe";
      ctx.fillText(
        "Scan to Submit a Student Grievance Anonymously",
        canvas.width / 2,
        86
      );

      // QR Image centered
      const qrSize = 420;
      const qrX = (canvas.width - qrSize) / 2;
      const qrY = 148;
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

      // Footer instructions & link
      ctx.fillStyle = "#0f2447";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText("No login required · Privacy protected", canvas.width / 2, 622);

      ctx.fillStyle = "#475569";
      ctx.font = "14px monospace";
      const truncatedUrl = qrUrl.length > 68 ? `${qrUrl.slice(0, 65)}...` : qrUrl;
      ctx.fillText(truncatedUrl, canvas.width / 2, 665);

      ctx.fillStyle = "#64748b";
      ctx.font = "13px sans-serif";
      ctx.fillText(
        "Campus Notice Board Poster · Track status anytime with your Complaint ID",
        canvas.width / 2,
        706
      );

      const pngUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = pngUrl;
      link.download = "eduresolve-complaint-form-qr.png";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };
    img.src = qrDataUrl;
  };

  const handleToggleVoiceInput = () => {
    setVoiceNotice(null);

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      setInterimText("");
      return;
    }

    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceNotice(
        "Voice input is not supported in this browser. Try Chrome, Edge, or Safari, or type your grievance below."
      );
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = voiceLang;
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const resItem = event.results[i];
          const txt = resItem[0]?.transcript ?? "";
          if (resItem.isFinal) {
            finalChunk += txt + " ";
          } else {
            interimChunk += txt;
          }
        }
        setInterimText(interimChunk.trim());
        if (finalChunk.trim()) {
          setDescription((prev) => {
            const spacer = prev && !prev.endsWith(" ") ? " " : "";
            return `${prev}${spacer}${finalChunk.trim()}`.slice(0, 3000);
          });
        }
      };

      recognition.onerror = (ev) => {
        setIsListening(false);
        setInterimText("");
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setVoiceNotice(
            "Microphone permission was denied. Allow mic access in your browser bar to dictate."
          );
        } else if (ev.error !== "aborted") {
          setVoiceNotice(
            "Voice recognition paused or encountered no speech. Click the microphone to try again."
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimText("");
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceNotice("Could not start voice recognition on this device.");
    }
  };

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
      url: buildTabUrl("submit"),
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
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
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
      setDetectedMatches(
        Array.isArray(data.duplicateMatches) ? data.duplicateMatches : []
      );
      setAssignedPriority({
        level: data.assignedPriority ?? data.complaint.urgency,
        reason: data.priorityReason ?? data.complaint.priorityReason,
      });
      setStudentName("");
      setDescription("");

      await onComplaintCreated(
        data.complaint,
        Array.isArray(data.complaints) ? data.complaints : undefined,
        isAdminMode && autoAnalyze
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to submit complaint."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const priorityBadgeClass = (level: UrgencyLevel) => {
    if (level === "Critical")
      return "border-rose-300 bg-rose-50 text-rose-800";
    if (level === "High")
      return "border-amber-300 bg-amber-50 text-amber-800";
    if (level === "Medium")
      return "border-navy-200 bg-navy-50 text-navy-800";
    return "border-slate-300 bg-slate-50 text-slate-700";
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
              Your submission receives a sequential tracking ID immediately,
              auto-checks priority and semantic duplicate patterns, and routes
              safely without exposing your identity.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleOpenQrModal()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5" />
              Get QR Code
            </button>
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
        </div>

        {/* Privacy Protection Notice */}
        <div className="mt-5 flex items-start gap-3 border-b border-slate-100 pb-5 text-sm text-navy-900">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
          <div>
            <p className="font-semibold">Student Privacy Protected</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              Name is optional and student identities are anonymized everywhere
              across dashboards, AI prompts, reply drafts, public tracking, and
              the &ldquo;You Said, We Did&rdquo; board. Never enter passwords,
              OTPs, PINs, card numbers, bank account numbers, or national IDs.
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
          <div className="mt-5 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">
                    Complaint Submitted — Tracking ID{" "}
                    <span className="font-mono font-bold">
                      {createdComplaint.id}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-900">
                    {createdComplaint.category} · Routed to{" "}
                    {createdComplaint.assignedDepartment || "Assigned Cell"}
                  </p>
                  {(createdComplaint.confidential ||
                    createdComplaint.category === "Safety & Security") && (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-900">
                      Confidential · Direct to Grievance Coordinator (hidden from
                      public views &amp; group clusters)
                    </span>
                  )}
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
                    <Copy className="h-3.5 w-3.5" />
                    Copy Receipt
                  </>
                )}
              </button>
            </div>

            {assignedPriority && (
              <div className="rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-600">
                    Detected Priority:
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 font-bold ${priorityBadgeClass(
                      assignedPriority.level
                    )}`}
                  >
                    {assignedPriority.level}
                  </span>
                </div>
                {assignedPriority.reason && (
                  <p className="mt-1 text-slate-600">
                    {assignedPriority.reason}
                  </p>
                )}
              </div>
            )}

            {detectedMatches.length > 0 && (
              <div className="rounded-lg border border-navy-200 bg-white p-3.5 text-xs text-slate-800">
                <p className="font-bold text-navy-900">
                  Smart Duplicate &amp; Similar Pattern Detection (
                  {detectedMatches.length} historical match
                  {detectedMatches.length === 1 ? "" : "es"})
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Your report stays separate (never merged prematurely on
                  superficial overlap) while linking recurring operational
                  symptoms for faster review:
                </p>
                <div className="mt-2 space-y-2">
                  {detectedMatches.map((m) => (
                    <div
                      key={m.complaintId}
                      className="rounded border border-slate-200 bg-slate-50 p-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-navy-900">
                          {m.complaintId}
                        </span>
                        {m.matchType && (
                          <span className="rounded bg-navy-100 px-1.5 py-0.5 text-[10px] font-semibold text-navy-800">
                            {m.matchType}
                            {m.similarityScore
                              ? ` · ${m.similarityScore}%`
                              : ""}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-slate-700">{m.similarityReason}</p>
                      {m.keyDifferences && m.keyDifferences.length > 0 && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Key difference: {m.keyDifferences[0]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit(isAdminMode);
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
            {category === "Safety & Security" && (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <span>
                  <strong>Confidential Route:</strong> Safety &amp; Security
                  reports skip normal clustering, are hidden from all public
                  boards, and are routed directly to the{" "}
                  <strong>Grievance Coordinator</strong>.
                </span>
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="description"
                className="block text-sm font-medium text-slate-700"
              >
                Complaint Description <span className="text-rose-600">*</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Voice input language"
                  value={voiceLang}
                  onChange={(e) => {
                    const nextLang = e.target.value as "en-IN" | "hi-IN";
                    setVoiceLang(nextLang);
                    if (isListening) {
                      try {
                        recognitionRef.current?.stop();
                      } catch {
                        // Ignore
                      }
                      setIsListening(false);
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-navy-700"
                >
                  <option value="en-IN">Voice: English</option>
                  <option value="hi-IN">Voice: हिन्दी (Hindi)</option>
                </select>
                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                    isListening
                      ? "border-rose-300 bg-rose-50 text-rose-800"
                      : "border-slate-300 bg-white text-navy-900 hover:bg-slate-50"
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="h-3.5 w-3.5 text-rose-700" />
                      Listening... (Stop)
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 text-navy-700" />
                      Voice Input
                    </>
                  )}
                </button>
              </div>
            </div>

            {interimText && (
              <p className="mt-1.5 rounded-md border border-navy-200 bg-navy-50 px-3 py-1.5 text-xs text-navy-800">
                Hearing ({voiceLang === "hi-IN" ? "Hindi" : "English"}):{" "}
                <span className="italic">{interimText}</span>
              </p>
            )}

            {voiceNotice && (
              <p className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                {voiceNotice}
              </p>
            )}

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
              <span>Minimum 15 characters · Supports English &amp; Hindi dictation</span>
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
            {isAdminMode ? (
              <>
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
              </>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting Grievance...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Submit Grievance Anonymously
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>

      <TrackComplaintBox />

      {/* QR Code Notice-Board Modal */}
      {qrModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3
                  id="qr-modal-title"
                  className="text-base font-bold text-navy-900"
                >
                  Campus Notice-Board QR Code
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Students can scan this QR code to open the anonymous grievance
                  submission form directly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Close QR code modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-5 text-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="QR code for EduResolve AI Submit Complaint form"
                  className="h-56 w-56 rounded-lg border border-slate-200 bg-white p-2"
                />
              )}
              <p className="mt-3 text-xs font-bold text-navy-900">
                EduResolve AI — Anonymous Grievance Intake
              </p>
              <p className="mt-1 max-w-full truncate font-mono text-[11px] text-slate-500">
                {qrUrl}
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && window.print) {
                    window.print();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={handleDownloadQrPng}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download Notice PNG
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
