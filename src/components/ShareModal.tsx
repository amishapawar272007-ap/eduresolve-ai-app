import React, { useEffect, useState } from "react";
import { Check, Copy, Download, Link2, Share2, X } from "lucide-react";
import type { Complaint, ComplaintGroup } from "../types/grievance";
import {
  buildTabUrl,
  copyTextToClipboard,
  downloadTextFile,
  formatReviewPackageForAI,
  formatWorkspaceSummary,
  shareOrCopyContent,
  type TabId,
} from "../lib/share";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  complaints: Complaint[];
  groups: ComplaintGroup[];
  selectedComplaintId: string;
  initialPreviewText?: string | null;
  initialPreviewTitle?: string | null;
}

const FORM_LINKS: Array<{
  tab: TabId;
  title: string;
  description: string;
}> = [
  {
    tab: "submit",
    title: "Student Grievance Submission Form",
    description: "Direct link for students to submit a new complaint safely",
  },
  {
    tab: "dashboard",
    title: "Dashboard & Grievance Registry",
    description: "Live overview, KPIs, category chart, and searchable ledger",
  },
  {
    tab: "analysis",
    title: "Gemini AI Analysis Workspace",
    description: "Inspect 12-point root-cause hypotheses for any complaint",
  },
  {
    tab: "groups",
    title: "Repeated Complaint Groups",
    description: "Clustered grievance patterns and verification checklists",
  },
  {
    tab: "insights",
    title: "Prevention, Investigation & AI Audit",
    description: "Staff notes, systemic prevention plans, and AI claim audit",
  },
];

export default function ShareModal({
  isOpen,
  onClose,
  complaints,
  groups,
  selectedComplaintId,
  initialPreviewText,
  initialPreviewTitle,
}: ShareModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>(
    "Copyable Share Text"
  );

  useEffect(() => {
    if (isOpen && initialPreviewText) {
      setPreviewText(initialPreviewText);
      setPreviewTitle(initialPreviewTitle || "Copyable Share Text");
      setStatusMessage(
        "Select and copy the text below (Ctrl+C / Cmd+C) to paste anywhere."
      );
    } else if (!isOpen) {
      setPreviewText(null);
      setStatusMessage(null);
      setCopiedKey(null);
    }
  }, [isOpen, initialPreviewText, initialPreviewTitle]);

  if (!isOpen) return null;

  const markCopied = (key: string, label: string) => {
    setCopiedKey(key);
    setStatusMessage(label);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2400);
  };

  const handleCopyLink = async (tab: TabId, title: string) => {
    const url = buildTabUrl(
      tab,
      tab === "analysis" ? selectedComplaintId : undefined
    );
    const ok = await copyTextToClipboard(url);
    setPreviewTitle(`Direct Link — ${title}`);
    setPreviewText(url);
    if (ok) {
      markCopied(`link-${tab}`, `Copied direct link to ${title}.`);
    } else {
      setStatusMessage("Direct link is shown below — press Ctrl+C to copy.");
    }
  };

  const handleCopyReviewForChatGPT = async () => {
    const appUrl = buildTabUrl("dashboard");
    const reviewPackage = formatReviewPackageForAI(complaints, groups, appUrl);
    setPreviewTitle("App Review Package (Paste into ChatGPT or Judge Notes)");
    setPreviewText(reviewPackage);
    const ok = await copyTextToClipboard(reviewPackage);
    if (ok) {
      markCopied(
        "review-pkg",
        "Copied full app review package — paste it directly into ChatGPT!"
      );
    } else {
      setStatusMessage(
        "Review package shown below — select all and copy (Ctrl+C / Cmd+C) to paste into ChatGPT."
      );
    }
  };

  const handleShareAllSummary = async () => {
    const summary = formatWorkspaceSummary(complaints, groups);
    const url = buildTabUrl("dashboard");
    const result = await shareOrCopyContent({
      title: "EduResolve AI — Campus Grievance Intelligence Summary",
      text: summary,
      url,
    });
    setPreviewTitle("Full Grievance Workspace Summary");
    setPreviewText(result.fullText);
    if (result.status === "shared") {
      markCopied("all-summary", "Shared full workspace summary.");
    } else if (result.status === "copied") {
      markCopied(
        "all-summary",
        "Copied full summary of all complaints and groups."
      );
    } else if (result.status === "failed") {
      setStatusMessage(
        "Summary shown below — select all and copy (Ctrl+C / Cmd+C)."
      );
    }
  };

  const handleDownloadJson = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        totalComplaints: complaints.length,
        groups,
        complaints,
      },
      null,
      2
    );
    downloadTextFile(
      `eduresolve-report-${new Date().toISOString().slice(0, 10)}.json`,
      payload,
      "application/json;charset=utf-8"
    );
    markCopied("download-json", "Downloaded full JSON export.");
  };

  const handleDownloadTxt = () => {
    const text = formatReviewPackageForAI(
      complaints,
      groups,
      buildTabUrl("dashboard")
    );
    downloadTextFile(
      `eduresolve-review-package-${new Date().toISOString().slice(0, 10)}.txt`,
      text
    );
    markCopied("download-txt", "Downloaded text review & summary file.");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Share2 className="h-5 w-5 text-navy-800" />
            <h2
              id="share-modal-title"
              className="text-base font-bold text-navy-900"
            >
              Share Forms, Reports &amp; Review Package
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[78vh] overflow-y-auto px-6 py-5 space-y-6">
          {statusMessage && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
              {statusMessage}
            </div>
          )}

          {/* Share for External Review (ChatGPT / Judges) */}
          <div className="rounded-lg border border-navy-200 bg-navy-50/40 p-4">
            <h3 className="text-sm font-bold text-navy-900">
              Share App for External Review (ChatGPT / Mentors / Judges)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Generates a complete summary of your features, safety rules,
              prompt architecture, and live complaint data ready to paste into
              ChatGPT or download as a file.
            </p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyReviewForChatGPT()}
                className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap cursor-pointer"
              >
                {copiedKey === "review-pkg" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy Review Prompt for ChatGPT
              </button>
              <button
                type="button"
                onClick={handleDownloadTxt}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download Review (.txt)
              </button>
            </div>
          </div>

          {/* Direct Form Links */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500">
              Direct Links to Each Form &amp; View
            </h3>
            <div className="mt-2 divide-y divide-slate-100 border-t border-b border-slate-200">
              {FORM_LINKS.map((item) => {
                const isCopied = copiedKey === `link-${item.tab}`;
                return (
                  <div
                    key={item.tab}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-navy-900">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyLink(item.tab, item.title)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-800 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Full Data Export */}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleShareAllSummary()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              {copiedKey === "all-summary" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy All Complaints Summary
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download JSON Data
            </button>
          </div>

          {/* Guaranteed Manual Copy Box */}
          {previewText && (
            <div className="border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="share-preview-box"
                  className="text-xs font-semibold text-navy-900"
                >
                  {previewTitle}
                </label>
                <span className="text-[11px] text-slate-400">
                  Click inside and press Ctrl+A then Ctrl+C if needed
                </span>
              </div>
              <textarea
                id="share-preview-box"
                readOnly
                rows={7}
                value={previewText}
                onFocus={(e) => e.currentTarget.select()}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-800 outline-none focus:border-navy-700"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
