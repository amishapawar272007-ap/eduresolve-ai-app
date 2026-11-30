import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  Compass,
  Copy,
  Download,
  FileSearch,
  HelpCircle,
  Link2,
  Loader2,
  RotateCcw,
  Share2,
  ShieldAlert,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react";
import type {
  Complaint,
  HypothesisVerificationStatus,
} from "../types/grievance";
import {
  buildTabUrl,
  copyTextToClipboard,
  downloadTextFile,
  formatAnalysisReport,
  formatDepartmentTicket,
  needsVerificationCheck,
  shareOrCopyContent,
} from "../lib/share";

interface AIAnalysisViewProps {
  complaints: Complaint[];
  selectedComplaintId: string;
  onSelectComplaintId: (id: string) => void;
  onRunAnalysis: (complaintId: string) => Promise<void>;
  onVerifyHypothesis: (
    complaintId: string,
    hypothesisIndex: number,
    verificationStatus: HypothesisVerificationStatus
  ) => Promise<void>;
  isAnalyzing: boolean;
  analysisError: string | null;
  onOpenSharePreview: (title: string, text: string) => void;
}

export default function AIAnalysisView({
  complaints,
  selectedComplaintId,
  onSelectComplaintId,
  onRunAnalysis,
  onVerifyHypothesis,
  isAnalyzing,
  analysisError,
  onOpenSharePreview,
}: AIAnalysisViewProps) {
  const [reportShared, setReportShared] = useState(false);
  const [verifyingIndex, setVerifyingIndex] = useState<number | null>(null);
  const [generatedTicket, setGeneratedTicket] = useState<string | null>(null);
  const [ticketCopied, setTicketCopied] = useState(false);

  const selected =
    complaints.find((c) => c.id === selectedComplaintId) ?? complaints[0];

  const analysis = selected?.aiAnalysis;
  const needsCheck = selected ? needsVerificationCheck(selected) : false;

  useEffect(() => {
    setGeneratedTicket(null);
    setTicketCopied(false);
  }, [selectedComplaintId]);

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
    if (urgency === "High") return "text-rose-700";
    if (urgency === "Medium") return "text-amber-700";
    return "text-emerald-700";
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
                Select Complaint for Gemini AI Analysis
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
                  {c.id} — [{c.category}] {c.description.slice(0, 80)}
                  {c.description.length > 80 ? "..." : ""}
                  {c.aiAnalysis ? " (Analysed)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">
              {selected.category}
            </span>
            <span aria-hidden="true">·</span>
            <span>Submitted by {selected.studentName || "Anonymous"}</span>
            <span aria-hidden="true">·</span>
            <span>Status: {selected.status}</span>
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
        </div>

        {analysisError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">AI Analysis Error</p>
              <p className="mt-0.5 text-xs">{analysisError}</p>
            </div>
          </div>
        )}
      </section>

      {/* Loading State */}
      {isAnalyzing && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-12 text-center">
          <Loader2 className="h-9 w-9 animate-spin text-navy-800" />
          <h3 className="mt-4 text-base font-semibold text-navy-900">
            Running Structured Grievance Analysis
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Extracting explicitly stated facts, comparing stored grievances, and
            framing unverified root-cause hypotheses securely on the server.
          </p>
        </div>
      )}

      {/* Empty State */}
      {!isAnalyzing && !analysis && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-navy-700" />
          <h3 className="mt-3 text-base font-semibold text-navy-900">
            No AI Analysis Generated Yet for{" "}
            <span className="font-mono">{selected.id}</span>
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Click &ldquo;Analyse with Gemini AI&rdquo; above to generate the
            structured 12-point assessment.
          </p>
        </div>
      )}

      {/* Structured 12-Point Assessment */}
      {!isAnalyzing && analysis && (
        <div className="space-y-6">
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
                <span className={`font-semibold ${urgencyClass(analysis.urgency)}`}>
                  Urgency: {analysis.urgency}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${confidenceClass(analysis.confidenceLevel)}`}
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
                    Urgency Rationale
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

          {/* Important Facts & Missing Information */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 text-navy-900">
                <FileSearch className="h-4 w-4 text-navy-700" />
                <h3 className="text-base font-semibold">Important Facts</h3>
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
                <h3 className="text-base font-semibold">Missing Information</h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Safe operational details needed before confirming a cause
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

          {/* Possible Root Causes (Hypotheses with Confidence + Staff Verify/Reject Controls) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-semibold text-navy-900">
                  Possible Root-Cause Hypotheses &amp; Staff Verification
                </h3>
              </div>
              <span className="text-xs font-semibold text-amber-700">
                AI suggests, staff verify — never treated as fact until verified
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
                          <span
                            className={`font-semibold ${confidenceClass(hypConfidence)}`}
                          >
                            Confidence: {hypConfidence}
                          </span>
                          <span aria-hidden="true">·</span>
                          {vStatus === "Verified" ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Staff Verified
                            </span>
                          ) : vStatus === "Rejected" ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                              <XCircle className="h-3.5 w-3.5" />
                              Rejected by Staff
                            </span>
                          ) : (
                            <span className="font-medium text-slate-500">
                              Unverified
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
                          {vStatus === "Verified" ? "Verified" : "Mark Verified"}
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

                    <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          Supporting Evidence
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {cause.supportingEvidence}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500">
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

          {/* Similar Previous Complaints */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-navy-900">
              <Link2 className="h-4 w-4 text-navy-700" />
              <h3 className="text-base font-semibold">
                Similar Previous Complaints
              </h3>
            </div>
            {analysis.similarPreviousComplaints.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No verified similar complaints found in the current store.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {analysis.similarPreviousComplaints.map((sim) => (
                  <div
                    key={sim.complaintId}
                    className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-4"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectComplaintId(sim.complaintId)}
                      className="font-mono text-xs font-semibold text-navy-800 hover:underline shrink-0 cursor-pointer"
                    >
                      {sim.complaintId}
                    </button>
                    <p className="text-xs leading-relaxed text-slate-700">
                      {sim.similarityReason}
                    </p>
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
    </div>
  );
}
