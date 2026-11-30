import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Loader2,
  Share2,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  COMPLAINT_STATUSES,
  type AuditReport,
  type Complaint,
  type ComplaintGroup,
  type ComplaintStatus,
} from "../types/grievance";
import {
  buildTabUrl,
  downloadTextFile,
  formatPreventionAndAuditReport,
  shareOrCopyContent,
} from "../lib/share";

interface PreventionInsightsViewProps {
  complaints: Complaint[];
  groups: ComplaintGroup[];
  onUpdateStatus: (
    id: string,
    status: ComplaintStatus,
    adminNotes?: string
  ) => Promise<void>;
  onSelectForAnalysis: (id: string) => void;
  onOpenSharePreview: (title: string, text: string) => void;
}

export default function PreventionInsightsView({
  complaints,
  groups,
  onUpdateStatus,
  onSelectForAnalysis,
  onOpenSharePreview,
}: PreventionInsightsViewProps) {
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [reportShared, setReportShared] = useState(false);

  const investigationQueue = complaints.filter(
    (c) => c.status !== "Resolved"
  );

  const analyzedPreventions = complaints.filter((c) =>
    Boolean(c.aiAnalysis?.longTermPreventionStrategy)
  );

  const handleShareInsights = async () => {
    const result = await shareOrCopyContent({
      title: "EduResolve AI — Prevention & Audit Report",
      text: formatPreventionAndAuditReport(complaints, groups, auditReport),
      url: buildTabUrl("insights"),
    });
    if (result.status === "shared" || result.status === "copied") {
      setReportShared(true);
      setTimeout(() => setReportShared(false), 2200);
    } else if (result.status === "failed") {
      onOpenSharePreview("Prevention & Audit Report", result.fullText);
    }
  };

  const handleDownloadInsights = () => {
    downloadTextFile(
      `eduresolve-prevention-audit-${new Date().toISOString().slice(0, 10)}.txt`,
      formatPreventionAndAuditReport(complaints, groups, auditReport)
    );
  };

  const runAudit = async () => {
    setIsAuditing(true);
    setAuditError(null);
    try {
      const res = await fetch("/api/audit", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Audit failed.");
      }
      setAuditReport(data.report);
    } catch (err: unknown) {
      setAuditError(
        err instanceof Error ? err.message : "Failed to run AI Audit."
      );
    } finally {
      setIsAuditing(false);
    }
  };

  const handleSaveStatus = async (id: string, status: ComplaintStatus) => {
    setSavingId(id);
    try {
      const current = complaints.find((c) => c.id === id);
      const note = notesDraft[id] ?? current?.adminNotes;
      await onUpdateStatus(id, status, note);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar for Prevention & Audit */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-navy-900">
            Prevention Insights &amp; Quality Audit
          </h2>
          <p className="text-xs text-slate-500">
            Track systemic safeguards, verify open investigations, and share
            audit reports
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleShareInsights()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-navy-800 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            {reportShared ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied Report
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                Share Report
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadInsights}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Report
          </button>
        </div>
      </div>

      {/* Recurring Problems & Preventive Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-navy-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <h3 className="text-base font-bold">Recurring Campus Problems</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Active pattern clusters ranked by unresolved report volume
          </p>

          <div className="mt-4 divide-y divide-slate-100">
            {groups.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">
                No recurring clusters detected.
              </p>
            ) : (
              groups.map((g) => (
                <div key={g.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-sm font-semibold text-navy-900">
                      {g.title}
                    </h4>
                    <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums shrink-0">
                      {g.openCount + g.investigatingCount} unresolved
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {g.patternSummary}
                  </p>
                  <p className="mt-1.5 font-mono text-xs text-navy-700">
                    IDs: {g.complaintIds.join(", ")}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-navy-900">
            <Wrench className="h-4 w-4 text-navy-700" />
            <h3 className="text-base font-bold">
              Suggested Preventive Actions
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Institutional safeguards and live AI-generated prevention strategies
          </p>

          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {analyzedPreventions.length > 0 && (
              <div className="pb-4 space-y-3">
                <p className="text-xs font-semibold text-navy-700">
                  From Gemini AI Analyses ({analyzedPreventions.length})
                </p>
                {analyzedPreventions.slice(0, 4).map((c) => (
                  <div key={c.id} className="text-xs">
                    <button
                      type="button"
                      onClick={() => onSelectForAnalysis(c.id)}
                      className="font-mono font-semibold text-navy-900 hover:underline cursor-pointer"
                    >
                      {c.id}
                    </button>{" "}
                    <span className="text-slate-500">({c.category}):</span>{" "}
                    <span className="text-slate-700">
                      {c.aiAnalysis!.longTermPreventionStrategy}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className={analyzedPreventions.length > 0 ? "py-4" : "pb-4"}>
              <h4 className="font-semibold text-navy-900">
                01. Scholarship Verification &amp; Transparency Workflow
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Issue digital acknowledgment receipts at counter intake, publish
                standardized attendance upload templates, and add staggered
                scholarship desk hours outside lab slots.
              </p>
            </div>

            <div className="py-4">
              <h4 className="font-semibold text-navy-900">
                02. Automated Payment Gateway Reconciliation
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Implement webhook retry and settlement reconciliation jobs for
                HTTP 504 timeouts and generate an automatic support ticket ID
                whenever a debit lacks a matching ERP receipt.
              </p>
            </div>

            <div className="pt-4">
              <h4 className="font-semibold text-navy-900">
                03. Preventive Classroom AV Maintenance
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Run pre-semester projector thermal filter cleaning, lamp-hour
                checks, wall-plate HDMI reinforcement, and QR-code room fault
                reporting.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Issues Needing Investigation */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h3 className="text-base font-bold text-navy-900">
            Issues Needing Investigation ({investigationQueue.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Staff can record verified inspection findings and update grievance
            status
          </p>
        </div>

        <div className="mt-2 divide-y divide-slate-100">
          {investigationQueue.length === 0 ? (
            <p className="py-6 text-sm text-emerald-700">
              All currently logged grievances are marked Resolved.
            </p>
          ) : (
            investigationQueue.map((c) => (
              <div key={c.id} className="py-4 first:pt-2 last:pb-0">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-navy-900">
                        {c.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">
                        {c.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{c.urgency} Urgency</span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onSelectForAnalysis(c.id)}
                        className="inline-flex items-center gap-1 font-semibold text-navy-700 hover:underline cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        AI View
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      {c.description}
                    </p>
                    <input
                      type="text"
                      value={notesDraft[c.id] ?? c.adminNotes ?? ""}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({
                          ...prev,
                          [c.id]: e.target.value,
                        }))
                      }
                      placeholder="Add verified investigation notes (optional)..."
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-navy-700"
                    />
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      aria-label={`Status for ${c.id}`}
                      value={c.status}
                      disabled={savingId === c.id}
                      onChange={(e) =>
                        void handleSaveStatus(
                          c.id,
                          e.target.value as ComplaintStatus
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                    >
                      {COMPLAINT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() => void handleSaveStatus(c.id, c.status)}
                      className="rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {savingId === c.id ? "Saving..." : "Save Note"}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* AI Audit Section */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-navy-900">
              <ClipboardCheck className="h-5 w-5 text-navy-700" />
              <h3 className="text-base font-bold">
                AI Audit: Unsupported Claims &amp; Recommendation Guardrails
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Audits generated AI analyses and complaint groups for invented
              IDs, unproven causal claims, privacy leaks, or skipped
              verification steps.
            </p>
          </div>

          <button
            type="button"
            disabled={isAuditing}
            onClick={() => void runAudit()}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {isAuditing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Auditing...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                Run AI Audit Check
              </>
            )}
          </button>
        </div>

        {auditError && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            {auditError}
          </div>
        )}

        {!auditReport && !isAuditing && (
          <div className="mt-4 py-6 text-center text-xs text-slate-500">
            Click &ldquo;Run AI Audit Check&rdquo; to verify epistemic safety
            across stored AI analyses and pattern groups.
          </div>
        )}

        {auditReport && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-500">
                    Audit Status:
                  </span>
                  <span
                    className={`font-bold ${
                      auditReport.overallStatus === "Verified Safe"
                        ? "text-emerald-700"
                        : auditReport.overallStatus === "Needs Review"
                          ? "text-amber-700"
                          : "text-rose-700"
                    }`}
                  >
                    {auditReport.overallStatus}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-700">
                  {auditReport.summary}
                </p>
              </div>
              <div className="font-mono text-xs text-slate-500 tabular-nums sm:text-right">
                <p>Analyses: {auditReport.checkedAnalysesCount}</p>
                <p>Groups: {auditReport.checkedGroupsCount}</p>
                <p>
                  Reviewer:{" "}
                  {auditReport.aiReviewIncluded
                    ? "Gemini + Rules"
                    : "Deterministic Rules"}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {auditReport.findings.map((f, idx) => (
                <div key={idx} className="py-3.5 text-xs first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {f.severity === "Pass" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <AlertTriangle
                          className={`h-4 w-4 ${
                            f.severity === "Critical"
                              ? "text-rose-600"
                              : "text-amber-600"
                          }`}
                        />
                      )}
                      <span className="font-semibold text-navy-900">
                        {f.checkType}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-slate-700">
                        {f.targetId}
                      </span>
                    </div>
                    <span
                      className={`font-semibold ${
                        f.severity === "Pass"
                          ? "text-emerald-700"
                          : f.severity === "Warning"
                            ? "text-amber-700"
                            : "text-rose-700"
                      }`}
                    >
                      {f.severity}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-700">{f.finding}</p>
                  <p className="mt-1 font-medium text-navy-900">
                    Recommendation: {f.recommendation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
