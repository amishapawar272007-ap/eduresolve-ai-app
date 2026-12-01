import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  FilePlus2,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageSquareHeart,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import type {
  Complaint,
  ComplaintCategory,
  ComplaintStatus,
  FixTrackerRecord,
  GroupIntelligenceReport,
  HypothesisVerificationStatus,
  PlaybookProgressMap,
  UrgencyLevel,
} from "../types/grievance";
import { groupSimilarComplaints } from "../lib/grouping";
import type { PublicBoardItem } from "../lib/analytics";
import type { TabId } from "../lib/share";
import DashboardView from "./DashboardView";
import DepartmentAnalyticsView from "./DepartmentAnalyticsView";
import SubmitComplaintView from "./SubmitComplaintView";
import AIAnalysisView, { type NewPatternAlert } from "./AIAnalysisView";
import ComplaintGroupsView from "./ComplaintGroupsView";
import PreventionInsightsView from "./PreventionInsightsView";
import YouSaidWeDidView from "./YouSaidWeDidView";
import ShareModal from "./ShareModal";
import PlaybookModal from "./PlaybookModal";

type UserPortalMode = "student" | "staff";

const VALID_TABS: TabId[] = [
  "dashboard",
  "analytics",
  "submit",
  "analysis",
  "groups",
  "insights",
  "public-board",
];

const STUDENT_TABS: TabId[] = ["submit", "public-board"];

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, adminOnly: true },
  {
    id: "analytics",
    label: "Dept Analytics",
    icon: BarChart3,
    adminOnly: true,
  },
  { id: "submit", label: "Submit & Track", icon: FilePlus2 },
  { id: "analysis", label: "AI Analysis", icon: Sparkles, adminOnly: true },
  { id: "groups", label: "Complaint Groups", icon: Layers, adminOnly: true },
  {
    id: "insights",
    label: "Prevention & Audit",
    icon: ShieldCheck,
    adminOnly: true,
  },
  { id: "public-board", label: "You Said, We Did", icon: MessageSquareHeart },
];

function getInitialUrlState(): { tab: TabId; id: string | null } {
  if (typeof window === "undefined") return { tab: "dashboard", id: null };
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get("tab") as TabId | null;
  const tab = rawTab && VALID_TABS.includes(rawTab) ? rawTab : "dashboard";
  const id = params.get("id");
  return { tab, id };
}

export default function EduResolveApp() {
  const initialUrl = useMemo(() => getInitialUrlState(), []);
  const [activeTab, setActiveTab] = useState<TabId>(initialUrl.tab);
  const [portalMode, setPortalMode] = useState<UserPortalMode>(() =>
    STUDENT_TABS.includes(initialUrl.tab) ? "student" : "staff"
  );

  // Staff/Admin auth token held strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);
  const [hasEnvPasscode, setHasEnvPasscode] = useState<boolean>(false);
  const [usingDemoDefault, setUsingDemoDefault] = useState<boolean>(false);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authPasscode, setAuthPasscode] = useState<string>("");
  const [authConfirmPasscode, setAuthConfirmPasscode] = useState<string>("");
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Data states
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [publicBoardItems, setPublicBoardItems] = useState<PublicBoardItem[]>(
    []
  );
  const [fixTrackers, setFixTrackers] = useState<FixTrackerRecord[]>([]);
  const [groupReports, setGroupReports] = useState<
    Record<string, GroupIntelligenceReport>
  >({});
  const [selectedComplaintId, setSelectedComplaintId] = useState<string>(
    initialUrl.id || "C101"
  );
  const [escalationFilterSignal, setEscalationFilterSignal] = useState(0);

  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzingGroupId, setAnalyzingGroupId] = useState<string | null>(null);
  const [draftingComplaintId, setDraftingComplaintId] = useState<string | null>(
    null
  );

  const [globalError, setGlobalError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [groupAnalysisError, setGroupAnalysisError] = useState<{
    groupId: string;
    message: string;
  } | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [playbookProgress, setPlaybookProgress] = useState<PlaybookProgressMap>(
    {}
  );
  const [activePlaybookCategory, setActivePlaybookCategory] =
    useState<ComplaintCategory | null>(null);
  const [sharePreview, setSharePreview] = useState<{
    title: string;
    text: string;
  } | null>(null);
  const [patternAlerts, setPatternAlerts] = useState<
    Record<string, NewPatternAlert>
  >({});

  const isAdminAuthenticated = Boolean(adminToken);

  const authHeaders = useMemo<Record<string, string>>(() => {
    const headers: Record<string, string> = {};
    if (adminToken) {
      headers.Authorization = `Bearer ${adminToken}`;
    }
    return headers;
  }, [adminToken]);

  const openSharePreview = useCallback((title: string, text: string) => {
    setSharePreview({ title, text });
    setShareModalOpen(true);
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

  // Initial auth status + public board load
  useEffect(() => {
    let active = true;
    async function bootstrap() {
      setAuthChecking(true);
      try {
        const [statusRes, boardRes] = await Promise.all([
          fetch("/api/auth/status", { cache: "no-store" }),
          fetch("/api/public-board", { cache: "no-store" }),
        ]);
        if (statusRes.ok && active) {
          const statusData = await statusRes.json();
          setAdminConfigured(Boolean(statusData.adminConfigured));
          setHasEnvPasscode(Boolean(statusData.hasEnvPasscode));
          setUsingDemoDefault(Boolean(statusData.usingDemoDefault));
        }
        if (boardRes.ok && active) {
          const boardData = await boardRes.json();
          if (Array.isArray(boardData.items)) {
            setPublicBoardItems(boardData.items);
          }
        }
      } catch {
        // Non-fatal bootstrap error handled gracefully
      } finally {
        if (active) setAuthChecking(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const refreshPublicBoard = useCallback(async () => {
    try {
      const res = await fetch("/api/public-board", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items)) setPublicBoardItems(data.items);
      }
    } catch {
      // Ignore network hiccup
    }
  }, []);

  const loadAdminWorkspace = useCallback(
    async (tokenOverride?: string) => {
      const tok = tokenOverride ?? adminToken;
      if (!tok) return;
      const headers = { Authorization: `Bearer ${tok}` };

      setIsLoading(true);
      setGlobalError(null);
      try {
        const [complaintsRes, trackersRes, groupAiRes, playbooksRes] =
          await Promise.all([
            fetch("/api/complaints", { cache: "no-store", headers }),
            fetch("/api/fix-trackers", { cache: "no-store", headers }).catch(
              () => null
            ),
            fetch("/api/group-analyses", { cache: "no-store", headers }).catch(
              () => null
            ),
            fetch("/api/playbooks", { cache: "no-store", headers }).catch(
              () => null
            ),
          ]);

        if (complaintsRes.status === 401) {
          setAdminToken(null);
          setComplaints([]);
          setAuthError("Staff session expired. Please sign in again.");
          return;
        }

        const data = await complaintsRes.json();
        if (!complaintsRes.ok) {
          throw new Error(data.error || "Failed to load complaints.");
        }

        if (trackersRes && trackersRes.ok) {
          const trackerData = await trackersRes.json();
          if (Array.isArray(trackerData.trackers)) {
            setFixTrackers(trackerData.trackers);
          }
        }

        if (groupAiRes && groupAiRes.ok) {
          const groupData = await groupAiRes.json();
          if (groupData.reports && typeof groupData.reports === "object") {
            setGroupReports(groupData.reports);
          }
        }

        if (playbooksRes && playbooksRes.ok) {
          const pbData = await playbooksRes.json();
          if (pbData.progress && typeof pbData.progress === "object") {
            setPlaybookProgress(pbData.progress);
          }
        }

        const serverList: Complaint[] = data.complaints ?? [];
        setComplaints(serverList);
        if (serverList.length > 0) {
          const hasRequestedId =
            initialUrl.id && serverList.some((c) => c.id === initialUrl.id);
          setSelectedComplaintId((prev) =>
            serverList.some((c) => c.id === prev)
              ? prev
              : hasRequestedId
                ? initialUrl.id!
                : serverList[0].id
          );
        }
      } catch (err: unknown) {
        setGlobalError(
          err instanceof Error
            ? err.message
            : "Could not load administrator workspace."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [adminToken, initialUrl.id]
  );

  useEffect(() => {
    if (adminToken) {
      void loadAdminWorkspace(adminToken);
    }
  }, [adminToken, loadAdminWorkspace]);

  const groups = useMemo(
    () => groupSimilarComplaints(complaints),
    [complaints]
  );

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (authPasscode.length < 6) {
      setAuthError("Passcode must be at least 6 characters.");
      return;
    }

    if (!adminConfigured && authPasscode !== authConfirmPasscode) {
      setAuthError("Passcodes do not match.");
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = adminConfigured
        ? "/api/auth/login"
        : "/api/auth/setup-admin";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: authPasscode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Authentication failed.");
      }

      setAdminConfigured(true);
      setAdminToken(data.token);
      setAuthPasscode("");
      setAuthConfirmPasscode("");
      setPortalMode("staff");
      if (STUDENT_TABS.includes(activeTab)) {
        setActiveTab("dashboard");
      }
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : "Could not sign in to Staff view."
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: authHeaders,
      }).catch(() => null);
    }
    setAdminToken(null);
    setComplaints([]);
    setFixTrackers([]);
    setGroupReports({});
    setPlaybookProgress({});
    setPortalMode("student");
    setActiveTab("submit");
    void refreshPublicBoard();
  };

  const handleLoadDemo = async () => {
    if (!adminToken) return;
    setIsResetting(true);
    setGlobalError(null);
    try {
      const res = await fetch("/api/complaints/reset", {
        method: "POST",
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset demo data.");
      setComplaints(data.complaints);
      if (Array.isArray(data.trackers)) {
        setFixTrackers(data.trackers);
      }
      if (data.groupAnalyses && typeof data.groupAnalyses === "object") {
        setGroupReports(data.groupAnalyses);
      }
      if (data.playbooks && typeof data.playbooks === "object") {
        setPlaybookProgress(data.playbooks);
      }
      setSelectedComplaintId("C101");
      setAnalysisError(null);
      setResetConfirmOpen(false);
      void refreshPublicBoard();
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error ? err.message : "Failed to reset demo data."
      );
    } finally {
      setIsResetting(false);
    }
  };

  const handleRunAnalysis = async (complaintId: string) => {
    if (!adminToken) return;
    setSelectedComplaintId(complaintId);
    setIsAnalyzing(true);
    setAnalysisError(null);

    const fallbackComplaint = complaints.find((c) => c.id === complaintId);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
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
    } catch (err: unknown) {
      setAnalysisError(
        err instanceof Error ? err.message : "AI analysis failed."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRunGroupAnalysis = async (groupId: string) => {
    if (!adminToken) return;
    setAnalyzingGroupId(groupId);
    setGroupAnalysisError(null);
    try {
      const res = await fetch("/api/groups/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ groupId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Group AI analysis failed.");
      }
      if (data.reports) {
        setGroupReports(data.reports);
      }
    } catch (err: unknown) {
      setGroupAnalysisError({
        groupId,
        message:
          err instanceof Error
            ? err.message
            : "Gemini AI could not complete the group analysis right now.",
      });
    } finally {
      setAnalyzingGroupId(null);
    }
  };

  const handleVerifyGroupHypothesis = async (
    groupId: string,
    index: number,
    verificationStatus: HypothesisVerificationStatus
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch("/api/groups/verify-hypothesis", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ groupId, index, verificationStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification update failed.");
      if (data.reports) {
        setGroupReports(data.reports);
      }
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "Failed to verify group hypothesis."
      );
    }
  };

  const handleSelectForAnalysis = (complaintId: string) => {
    setSelectedComplaintId(complaintId);
    setAnalysisError(null);
    setActiveTab("analysis");
  };

  const handleComplaintCreated = async (
    newComplaint: Complaint,
    updatedList: Complaint[] | undefined,
    autoAnalyze: boolean
  ) => {
    if (updatedList && isAdminAuthenticated) {
      const previousGroupIds = new Set(groups.map((g) => g.id));
      const nextGroups = groupSimilarComplaints(updatedList);
      const matchedGroup = nextGroups.find((g) =>
        g.complaintIds.includes(newComplaint.id)
      );
      const alertInfo: NewPatternAlert =
        matchedGroup && previousGroupIds.has(matchedGroup.id)
          ? { status: "existing", groupTitle: matchedGroup.title }
          : { status: "emerging", groupTitle: matchedGroup?.title };

      setPatternAlerts((prev) => ({
        ...prev,
        [newComplaint.id]: alertInfo,
      }));
      setComplaints(updatedList);
      setSelectedComplaintId(newComplaint.id);

      if (autoAnalyze) {
        setActiveTab("analysis");
        await handleRunAnalysis(newComplaint.id);
      }
    } else {
      void refreshPublicBoard();
    }
  };

  const handleUpdateStatus = async (
    id: string,
    status: ComplaintStatus,
    adminNotes?: string
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch("/api/complaints", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ id, status, adminNotes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");

      const nextList = complaints.map((c) =>
        c.id === id ? data.complaint : c
      );
      setComplaints(nextList);
      void refreshPublicBoard();
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error ? err.message : "Failed to update status."
      );
    }
  };

  const handleUpdateComplaintDetails = async (payload: {
    id: string;
    status?: ComplaintStatus;
    urgency?: UrgencyLevel;
    assignedDepartment?: string;
    slaDeadline?: string;
    actionTaken?: string;
    escalated?: boolean;
    escalationReason?: string;
  }) => {
    if (!adminToken) return;
    try {
      const res = await fetch("/api/complaints", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Workflow update failed.");
      setComplaints((prev) =>
        prev.map((c) => (c.id === payload.id ? data.complaint : c))
      );
      void refreshPublicBoard();
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error ? err.message : "Failed to save workflow update."
      );
    }
  };

  const handleVerifyHypothesis = async (
    complaintId: string,
    hypothesisIndex: number,
    verificationStatus: HypothesisVerificationStatus
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch("/api/complaints", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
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

      setComplaints((prev) =>
        prev.map((c) => (c.id === complaintId ? data.complaint : c))
      );
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "Failed to save hypothesis verification."
      );
    }
  };

  const handleMarkFixDone = async (payload: {
    groupId: string;
    groupTitle: string;
    actionTitle: string;
    markedDoneAt?: string;
    keywords?: string[];
  }) => {
    if (!adminToken) return;
    try {
      const res = await fetch("/api/fix-trackers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start fix tracking.");
      if (Array.isArray(data.trackers)) {
        setFixTrackers(data.trackers);
      }
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "Could not save fix tracker status."
      );
    }
  };

  const handleTogglePlaybookStep = async (
    category: ComplaintCategory,
    stepIndex: number,
    completed: boolean
  ) => {
    if (!adminToken) return;
    setPlaybookProgress((prev) => {
      const current = prev[category] ?? [false, false, false, false];
      const next = [0, 1, 2, 3].map((i) =>
        i === stepIndex ? completed : Boolean(current[i])
      );
      return { ...prev, [category]: next };
    });

    try {
      const res = await fetch("/api/playbooks", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ category, stepIndex, completed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save playbook step.");
      if (data.progress) {
        setPlaybookProgress(data.progress);
      }
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error ? err.message : "Could not save playbook step."
      );
    }
  };

  const handleDraftReply = async (complaintId: string) => {
    if (!adminToken) return;
    setSelectedComplaintId(complaintId);
    setDraftingComplaintId(complaintId);
    const fallbackComplaint = complaints.find((c) => c.id === complaintId);

    try {
      const res = await fetch("/api/draft-reply", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ complaintId, fallbackComplaint }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not prepare reply draft.");
      }

      setComplaints((prev) =>
        prev.map((c) => (c.id === complaintId ? data.complaint : c))
      );
      setActiveTab("analysis");
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "Could not draft student acknowledgment right now."
      );
    } finally {
      setDraftingComplaintId(null);
    }
  };

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    if (NAV_ITEMS.find((n) => n.id === tab)?.adminOnly) {
      setPortalMode("staff");
    }
    setMobileMenuOpen(false);
  };

  const switchPortalMode = (mode: UserPortalMode) => {
    setPortalMode(mode);
    setMobileMenuOpen(false);
    if (mode === "student") {
      if (!STUDENT_TABS.includes(activeTab)) {
        setActiveTab("submit");
      }
    } else if (STUDENT_TABS.includes(activeTab)) {
      setActiveTab("dashboard");
    }
  };

  const visibleNavItems = useMemo(() => {
    if (portalMode === "student") {
      return NAV_ITEMS.filter((item) => !item.adminOnly);
    }
    return NAV_ITEMS;
  }, [portalMode]);

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);
  const currentTabRequiresAdmin =
    Boolean(activeNav?.adminOnly) && !isAdminAuthenticated;

  return (
    <div className="min-h-screen bg-slate-50 flex overflow-x-hidden">
      {/* Desktop Sidebar (256px) */}
      <aside className="print:hidden hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white shrink-0">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-navy-900 whitespace-nowrap">
            EduResolve AI
          </span>
        </div>

        {/* Role Switcher (Student vs Admin View) */}
        <div className="border-b border-slate-200 px-3 py-3">
          <p className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Interface View
          </p>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => switchPortalMode("student")}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                portalMode === "student"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-600 hover:text-navy-900"
              }`}
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => switchPortalMode("staff")}
              className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                portalMode === "staff"
                  ? "bg-navy-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-navy-900"
              }`}
            >
              {isAdminAuthenticated ? (
                <UserCheck className="h-3 w-3" />
              ) : (
                <Lock className="h-3 w-3" />
              )}
              Staff
            </button>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const locked = Boolean(item.adminOnly && !isAdminAuthenticated);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-navy-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-navy-900"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {locked && <Lock className="h-3.5 w-3.5 shrink-0 opacity-60" />}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-200 p-4">
          {isAdminAuthenticated && portalMode === "staff" && (
            <>
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-50 px-3 py-2 text-xs font-semibold text-navy-900 transition hover:bg-navy-100 whitespace-nowrap cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                Export &amp; Share
              </button>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                disabled={isResetting}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isResetting ? "animate-spin" : ""}`}
                />
                Reset Demo Data
              </button>
              <button
                type="button"
                onClick={() => void handleAdminLogout()}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out Staff
              </button>
            </>
          )}
          {!isAdminAuthenticated && (
            <button
              type="button"
              onClick={() => switchPortalMode("staff")}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-900 transition hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Staff Sign In
            </button>
          )}
          <p className="pt-1 text-center text-[11px] text-slate-400">
            Demo data · AI suggests, staff verify
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="print:hidden sticky top-0 z-30 flex h-16 items-center justify-between gap-2 sm:gap-4 border-b border-slate-200 bg-white px-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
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
                {portalMode === "student" ? "Student View" : "Staff View"}
              </span>
              <span className="hidden text-slate-400 lg:inline">/</span>
              <span className="font-semibold text-navy-900 truncate">
                {activeNav?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Switch Student or Staff View"
              className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => switchPortalMode("student")}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  portalMode === "student"
                    ? "bg-white text-navy-900 shadow-xs"
                    : "text-slate-600 hover:text-navy-900"
                }`}
              >
                Student
              </button>
              <button
                type="button"
                onClick={() => switchPortalMode("staff")}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  portalMode === "staff"
                    ? "bg-navy-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-navy-900"
                }`}
              >
                Staff
              </button>
            </div>

            {isAdminAuthenticated && portalMode === "staff" && (
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Export &amp; Share</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => switchTab("submit")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Grievance</span>
              <span className="sm:hidden">Submit</span>
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="print:hidden border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
            <div className="space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const locked = Boolean(item.adminOnly && !isAdminAuthenticated);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? "bg-navy-900 text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {locked && <Lock className="h-3.5 w-3.5 opacity-60" />}
                  </button>
                );
              })}
              {isAdminAuthenticated && portalMode === "staff" && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setResetConfirmOpen(true);
                    }}
                    disabled={isResetting}
                    className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-navy-800"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Reset Demo Data
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAdminLogout()}
                    className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-600"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out Staff
                  </button>
                </>
              )}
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

          {authChecking ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-16 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-navy-800" />
              <p className="mt-3 text-sm font-medium text-navy-900">
                Connecting to EduResolve AI...
              </p>
            </div>
          ) : currentTabRequiresAdmin ? (
            /* Staff Authentication Gate (Role-Based Access Control) */
            <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
              <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-white shrink-0">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-navy-900">
                    {adminConfigured
                      ? "Staff & Coordinator Sign-In"
                      : "Set Up Staff Passcode"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Protected grievance records &amp; analytics access control
                  </p>
                </div>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-slate-600">
                {adminConfigured
                  ? "To protect student privacy and prevent unauthorized edits to SLA deadlines, AI analyses, or confidential Safety & Security reports, staff sign-in is required."
                  : "Create a staff passcode (at least 6 characters) to protect grievance dashboards, AI root-cause tools, and SLA escalation controls."}
                {hasEnvPasscode &&
                  " (Using configured ADMIN_PASSCODE environment variable.)"}
              </p>

              {usingDemoDefault && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-navy-200 bg-navy-50/70 px-3 py-2 text-xs text-navy-900">
                  <span>
                    Demo Staff passcode:{" "}
                    <code className="font-mono font-bold">eduresolve2026</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => setAuthPasscode("eduresolve2026")}
                    className="rounded border border-navy-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-navy-100 cursor-pointer"
                  >
                    Use Demo Passcode
                  </button>
                </div>
              )}

              {authError && (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  {authError}
                </div>
              )}

              <form
                onSubmit={(e) => void handleAdminAuthSubmit(e)}
                className="mt-5 space-y-4"
              >
                <div>
                  <label
                    htmlFor="admin-passcode"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Staff Passcode
                  </label>
                  <input
                    id="admin-passcode"
                    type="password"
                    value={authPasscode}
                    onChange={(e) => setAuthPasscode(e.target.value)}
                    placeholder="Enter at least 6 characters"
                    minLength={6}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-100"
                  />
                </div>

                {!adminConfigured && (
                  <div>
                    <label
                      htmlFor="admin-passcode-confirm"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Confirm Passcode
                    </label>
                    <input
                      id="admin-passcode-confirm"
                      type="password"
                      value={authConfirmPasscode}
                      onChange={(e) => setAuthConfirmPasscode(e.target.value)}
                      placeholder="Re-enter staff passcode"
                      minLength={6}
                      required
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-100"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
                >
                  {authSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying...
                    </>
                  ) : adminConfigured ? (
                    "Unlock Staff Workspace"
                  ) : (
                    "Create Passcode & Enter Workspace"
                  )}
                </button>
              </form>

              <div className="mt-5 border-t border-slate-200 pt-4 text-center">
                <button
                  type="button"
                  onClick={() => switchPortalMode("student")}
                  className="text-xs font-semibold text-navy-700 hover:underline cursor-pointer"
                >
                  Continue in Student View (Submit, Track &amp; Public Board)
                </button>
              </div>
            </div>
          ) : isLoading && isAdminAuthenticated ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-16 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-navy-800" />
              <p className="mt-3 text-sm font-medium text-navy-900">
                Loading Staff Workspace...
              </p>
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && isAdminAuthenticated && (
                <DashboardView
                  complaints={complaints}
                  groups={groups}
                  escalationFilterSignal={escalationFilterSignal}
                  onNavigate={switchTab}
                  onSelectForAnalysis={handleSelectForAnalysis}
                  onDraftReply={handleDraftReply}
                  onRefreshComplaints={() => void loadAdminWorkspace()}
                  draftingComplaintId={draftingComplaintId}
                  onRequestResetDemo={() => setResetConfirmOpen(true)}
                  isResetting={isResetting}
                  onOpenSharePreview={openSharePreview}
                  onOpenPlaybook={(cat) => setActivePlaybookCategory(cat)}
                />
              )}

              {activeTab === "analytics" && isAdminAuthenticated && (
                <DepartmentAnalyticsView
                  complaints={complaints}
                  groups={groups}
                  onFilterByEscalation={() => {
                    setActiveTab("dashboard");
                    setEscalationFilterSignal((n) => n + 1);
                  }}
                />
              )}

              {activeTab === "submit" && (
                <SubmitComplaintView
                  isAdminMode={isAdminAuthenticated && portalMode === "staff"}
                  authHeaders={authHeaders}
                  onComplaintCreated={handleComplaintCreated}
                  onOpenSharePreview={openSharePreview}
                />
              )}

              {activeTab === "analysis" && isAdminAuthenticated && (
                <AIAnalysisView
                  complaints={complaints}
                  groups={groups}
                  selectedComplaintId={selectedComplaintId}
                  onSelectComplaintId={(id) => {
                    setSelectedComplaintId(id);
                    setAnalysisError(null);
                  }}
                  onRunAnalysis={handleRunAnalysis}
                  onVerifyHypothesis={handleVerifyHypothesis}
                  onUpdateComplaintDetails={handleUpdateComplaintDetails}
                  onDraftReply={handleDraftReply}
                  isAnalyzing={isAnalyzing}
                  isDraftingReply={draftingComplaintId === selectedComplaintId}
                  analysisError={analysisError}
                  patternAlert={patternAlerts[selectedComplaintId]}
                  onNavigateToGroups={() => switchTab("groups")}
                  onOpenSharePreview={openSharePreview}
                  onOpenPlaybook={(cat) => setActivePlaybookCategory(cat)}
                />
              )}

              {activeTab === "groups" && isAdminAuthenticated && (
                <ComplaintGroupsView
                  complaints={complaints}
                  groups={groups}
                  groupReports={groupReports}
                  fixTrackers={fixTrackers}
                  analyzingGroupId={analyzingGroupId}
                  groupAnalysisError={groupAnalysisError}
                  onRunGroupAnalysis={handleRunGroupAnalysis}
                  onVerifyGroupHypothesis={handleVerifyGroupHypothesis}
                  onSelectForAnalysis={handleSelectForAnalysis}
                  onOpenSharePreview={openSharePreview}
                  onOpenPlaybook={(cat) => setActivePlaybookCategory(cat)}
                />
              )}

              {activeTab === "insights" && isAdminAuthenticated && (
                <PreventionInsightsView
                  complaints={complaints}
                  groups={groups}
                  groupReports={groupReports}
                  fixTrackers={fixTrackers}
                  authHeaders={authHeaders}
                  onMarkFixDone={handleMarkFixDone}
                  onUpdateStatus={handleUpdateStatus}
                  onSelectForAnalysis={handleSelectForAnalysis}
                  onOpenSharePreview={openSharePreview}
                  onOpenPlaybook={(cat) => setActivePlaybookCategory(cat)}
                />
              )}

              {activeTab === "public-board" && (
                <YouSaidWeDidView
                  complaints={isAdminAuthenticated ? complaints : undefined}
                  publicItems={
                    isAdminAuthenticated ? undefined : publicBoardItems
                  }
                />
              )}
            </>
          )}
        </main>

        <footer className="print:hidden border-t border-slate-200 bg-white px-4 py-3 text-center text-xs text-slate-500 sm:px-6 lg:px-8">
          Demo data · Synthetic campus records C101–C180 · Student identities
          anonymized · AI suggests, staff verify
        </footer>
      </div>

      {/* Safe Demo Data Reset Confirmation Modal */}
      {resetConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="safe-reset-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
              <div>
                <h3
                  id="safe-reset-title"
                  className="text-base font-bold text-navy-900"
                >
                  Confirm Demo Data Reset
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  This will reset all demo data. Continue?
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                aria-label="Cancel reset"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Restores the seeded 80 complaints (C101–C180), 6 pre-analysed
              cases, default fix trackers, and playbook checklists.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                disabled={isResetting}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleLoadDemo()}
                disabled={isResetting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
              >
                {isResetting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Resetting...
                  </>
                ) : (
                  "Continue Reset"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <PlaybookModal
        category={activePlaybookCategory}
        progressMap={playbookProgress}
        onToggleStep={handleTogglePlaybookStep}
        onClose={() => setActivePlaybookCategory(null)}
      />

      <ShareModal
        isOpen={shareModalOpen}
        onClose={() => {
          setShareModalOpen(false);
          setSharePreview(null);
        }}
        complaints={complaints}
        groups={groups}
        groupReports={groupReports}
        selectedComplaintId={selectedComplaintId}
        initialPreviewText={sharePreview?.text}
        initialPreviewTitle={sharePreview?.title}
      />
    </div>
  );
}
