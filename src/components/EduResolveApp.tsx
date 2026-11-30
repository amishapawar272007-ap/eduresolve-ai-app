import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FilePlus2,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Loader2,
  Menu,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type {
  Complaint,
  ComplaintStatus,
  HypothesisVerificationStatus,
} from "../types/grievance";
import { groupSimilarComplaints } from "../lib/grouping";
import { DEMO_COMPLAINTS } from "../data/demoComplaints";
import type { TabId } from "../lib/share";
import DashboardView from "./DashboardView";
import SubmitComplaintView from "./SubmitComplaintView";
import AIAnalysisView from "./AIAnalysisView";
import ComplaintGroupsView from "./ComplaintGroupsView";
import PreventionInsightsView from "./PreventionInsightsView";
import ShareModal from "./ShareModal";

const STORAGE_KEY = "eduresolve_complaints_v1";

const VALID_TABS: TabId[] = [
  "dashboard",
  "submit",
  "analysis",
  "groups",
  "insights",
];

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "submit", label: "Submit Complaint", icon: FilePlus2 },
  { id: "analysis", label: "AI Analysis", icon: Sparkles },
  { id: "groups", label: "Complaint Groups", icon: Layers },
  { id: "insights", label: "Prevention & Insights", icon: ShieldCheck },
];

function getInitialUrlState(): { tab: TabId; id: string | null } {
  if (typeof window === "undefined") return { tab: "dashboard", id: null };
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get("tab") as TabId | null;
  const tab = rawTab && VALID_TABS.includes(rawTab) ? rawTab : "dashboard";
  const id = params.get("id");
  return { tab, id };
}

function mergeComplaintLists(
  serverList: Complaint[],
  cachedList: Complaint[]
): Complaint[] {
  const byId = new Map<string, Complaint>();
  for (const c of cachedList) {
    byId.set(c.id, c);
  }
  for (const c of serverList) {
    const existing = byId.get(c.id);
    // Prefer server record, preserving cached aiAnalysis only if server doesn't have one yet
    byId.set(c.id, {
      ...c,
      aiAnalysis: c.aiAnalysis ?? existing?.aiAnalysis,
    });
  }
  return Array.from(byId.values());
}

export default function EduResolveApp() {
  const initialUrl = useMemo(() => getInitialUrlState(), []);
  const [activeTab, setActiveTab] = useState<TabId>(initialUrl.tab);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string>(
    initialUrl.id || "C101"
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isResetting, setIsResetting] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharePreview, setSharePreview] = useState<{
    title: string;
    text: string;
  } | null>(null);

  const openSharePreview = useCallback((title: string, text: string) => {
    setSharePreview({ title, text });
    setShareModalOpen(true);
  }, []);

  const persistLocalBackup = useCallback((list: Complaint[]) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  // Keep URL query parameters synced cleanly for shareable deep links
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", activeTab);
    if (activeTab === "analysis" && selectedComplaintId) {
      url.searchParams.set("id", selectedComplaintId);
    } else {
      url.searchParams.delete("id");
    }
    window.history.replaceState({}, "", url.toString());
  }, [activeTab, selectedComplaintId]);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      setIsLoading(true);
      setGlobalError(null);
      try {
        const res = await fetch("/api/complaints", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load complaints.");

        if (!active) return;
        const serverList: Complaint[] = data.complaints ?? [];

        let finalList = serverList;
        try {
          const cachedRaw = window.localStorage.getItem(STORAGE_KEY);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw) as Complaint[];
            if (Array.isArray(cached) && cached.length > 0) {
              finalList = mergeComplaintLists(serverList, cached);
            }
          }
        } catch {
          // Ignore invalid cache
        }

        setComplaints(finalList);
        persistLocalBackup(finalList);
        if (finalList.length > 0) {
          const hasRequestedId =
            initialUrl.id && finalList.some((c) => c.id === initialUrl.id);
          setSelectedComplaintId(
            hasRequestedId ? initialUrl.id! : finalList[0].id
          );
        }
      } catch (err: unknown) {
        if (!active) return;
        try {
          const cachedRaw = window.localStorage.getItem(STORAGE_KEY);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw) as Complaint[];
            setComplaints(cached);
          } else {
            setComplaints(DEMO_COMPLAINTS);
          }
        } catch {
          setComplaints(DEMO_COMPLAINTS);
        }
        setGlobalError(
          err instanceof Error ? err.message : "Could not reach server API."
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadInitial();
    return () => {
      active = false;
    };
  }, [persistLocalBackup, initialUrl.id]);

  const groups = useMemo(
    () => groupSimilarComplaints(complaints),
    [complaints]
  );

  const handleLoadDemo = async () => {
    setIsResetting(true);
    setGlobalError(null);
    try {
      const res = await fetch("/api/complaints/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset demo data.");
      setComplaints(data.complaints);
      persistLocalBackup(data.complaints);
      setSelectedComplaintId("C101");
      setAnalysisError(null);
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error ? err.message : "Failed to load demo data."
      );
    } finally {
      setIsResetting(false);
    }
  };

  const handleRunAnalysis = async (complaintId: string) => {
    setSelectedComplaintId(complaintId);
    setIsAnalyzing(true);
    setAnalysisError(null);

    const fallbackComplaint = complaints.find((c) => c.id === complaintId);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ complaintId, fallbackComplaint }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gemini AI analysis failed.");
      }

      const updatedList = complaints.some((c) => c.id === complaintId)
        ? complaints.map((c) => (c.id === complaintId ? data.complaint : c))
        : [data.complaint, ...complaints];

      setComplaints(updatedList);
      persistLocalBackup(updatedList);
    } catch (err: unknown) {
      setAnalysisError(
        err instanceof Error ? err.message : "AI analysis failed."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectForAnalysis = (complaintId: string) => {
    setSelectedComplaintId(complaintId);
    setAnalysisError(null);
    setActiveTab("analysis");
  };

  const handleComplaintCreated = async (
    newComplaint: Complaint,
    updatedList: Complaint[],
    autoAnalyze: boolean
  ) => {
    setComplaints(updatedList);
    persistLocalBackup(updatedList);
    setSelectedComplaintId(newComplaint.id);

    if (autoAnalyze) {
      setActiveTab("analysis");
      await handleRunAnalysis(newComplaint.id);
    }
  };

  const handleUpdateStatus = async (
    id: string,
    status: ComplaintStatus,
    adminNotes?: string
  ) => {
    try {
      const res = await fetch("/api/complaints", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, adminNotes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");

      const nextList = complaints.map((c) =>
        c.id === id ? data.complaint : c
      );
      setComplaints(nextList);
      persistLocalBackup(nextList);
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error ? err.message : "Failed to update status."
      );
    }
  };

  const handleVerifyHypothesis = async (
    complaintId: string,
    hypothesisIndex: number,
    verificationStatus: HypothesisVerificationStatus
  ) => {
    try {
      const res = await fetch("/api/complaints", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: complaintId,
          hypothesisVerification: {
            index: hypothesisIndex,
            verificationStatus,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification update failed.");

      const nextList = complaints.map((c) =>
        c.id === complaintId ? data.complaint : c
      );
      setComplaints(nextList);
      persistLocalBackup(nextList);
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "Failed to save hypothesis verification."
      );
    }
  };

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white shrink-0">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-navy-900 whitespace-nowrap">
            EduResolve AI
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-navy-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-navy-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-50 px-3 py-2 text-xs font-semibold text-navy-900 transition hover:bg-navy-100 whitespace-nowrap cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share Forms &amp; Reports
          </button>
          <button
            type="button"
            onClick={() => void handleLoadDemo()}
            disabled={isResetting}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isResetting ? "animate-spin" : ""}`}
            />
            Load Sample Data
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left + Share & New Grievance actions on right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-semibold text-navy-900 whitespace-nowrap lg:hidden">
                EduResolve AI
              </span>
              <span className="text-slate-400 lg:hidden">/</span>
              <span className="hidden text-slate-500 lg:inline whitespace-nowrap">
                Grievance Workspace
              </span>
              <span className="hidden text-slate-400 lg:inline">/</span>
              <span className="font-semibold text-navy-900 truncate">
                {activeNav?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Share All</span>
            </button>
            <button
              type="button"
              onClick={() => switchTab("submit")}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              New Grievance
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
            <div className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? "bg-navy-900 text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShareModalOpen(true);
                }}
                className="mt-2 flex w-full items-center gap-2.5 rounded-lg bg-navy-50 px-3 py-2.5 text-sm font-medium text-navy-900"
              >
                <Share2 className="h-4 w-4" />
                Share Forms &amp; Reports
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleLoadDemo();
                }}
                disabled={isResetting}
                className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-navy-800"
              >
                <RefreshCw className="h-4 w-4" />
                Load Sample Data (C101–C110)
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {globalError && (
            <div className="mb-6 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <span>{globalError}</span>
              <button
                type="button"
                onClick={() => setGlobalError(null)}
                className="font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-16 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-navy-800" />
              <p className="mt-3 text-sm font-medium text-navy-900">
                Loading EduResolve AI workspace...
              </p>
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && (
                <DashboardView
                  complaints={complaints}
                  groups={groups}
                  onNavigate={switchTab}
                  onSelectForAnalysis={handleSelectForAnalysis}
                  onLoadDemo={() => void handleLoadDemo()}
                  isResetting={isResetting}
                  onOpenSharePreview={openSharePreview}
                />
              )}

              {activeTab === "submit" && (
                <SubmitComplaintView
                  onComplaintCreated={handleComplaintCreated}
                  onOpenSharePreview={openSharePreview}
                />
              )}

              {activeTab === "analysis" && (
                <AIAnalysisView
                  complaints={complaints}
                  selectedComplaintId={selectedComplaintId}
                  onSelectComplaintId={(id) => {
                    setSelectedComplaintId(id);
                    setAnalysisError(null);
                  }}
                  onRunAnalysis={handleRunAnalysis}
                  onVerifyHypothesis={handleVerifyHypothesis}
                  isAnalyzing={isAnalyzing}
                  analysisError={analysisError}
                  onOpenSharePreview={openSharePreview}
                />
              )}

              {activeTab === "groups" && (
                <ComplaintGroupsView
                  complaints={complaints}
                  groups={groups}
                  onSelectForAnalysis={handleSelectForAnalysis}
                  onOpenSharePreview={openSharePreview}
                />
              )}

              {activeTab === "insights" && (
                <PreventionInsightsView
                  complaints={complaints}
                  groups={groups}
                  onUpdateStatus={handleUpdateStatus}
                  onSelectForAnalysis={handleSelectForAnalysis}
                  onOpenSharePreview={openSharePreview}
                />
              )}
            </>
          )}
        </main>
      </div>

      <ShareModal
        isOpen={shareModalOpen}
        onClose={() => {
          setShareModalOpen(false);
          setSharePreview(null);
        }}
        complaints={complaints}
        groups={groups}
        selectedComplaintId={selectedComplaintId}
        initialPreviewText={sharePreview?.text}
        initialPreviewTitle={sharePreview?.title}
      />
    </div>
  );
}
