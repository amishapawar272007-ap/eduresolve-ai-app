import fs from "node:fs/promises";
import path from "node:path";
import { DEMO_COMPLAINTS } from "../data/demoComplaints.ts";
import type {
  Complaint,
  FixTrackerRecord,
  GroupIntelligenceReport,
} from "../types/grievance.ts";

const PRIMARY_DATA_DIR = path.join(process.cwd(), "data");
const PRIMARY_FILE = path.join(PRIMARY_DATA_DIR, "complaints.json");
const FALLBACK_FILE = path.join("/tmp", "eduresolve-complaints.json");

const PRIMARY_FIX_FILE = path.join(PRIMARY_DATA_DIR, "fix-trackers.json");
const FALLBACK_FIX_FILE = path.join("/tmp", "eduresolve-fix-trackers.json");

const PRIMARY_GROUP_AI_FILE = path.join(PRIMARY_DATA_DIR, "group-analyses.json");
const FALLBACK_GROUP_AI_FILE = path.join("/tmp", "eduresolve-group-analyses.json");

const PRIMARY_ADMIN_AUTH_FILE = path.join(PRIMARY_DATA_DIR, "admin-auth.json");
const FALLBACK_ADMIN_AUTH_FILE = path.join("/tmp", "eduresolve-admin-auth.json");

export interface AdminCredentialRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

export const DEFAULT_FIX_TRACKERS: FixTrackerRecord[] = [
  {
    id: "FIX-101",
    groupId: "GRP-EXAM-FEE",
    groupTitle: "Exam & Fee Payment Gateway Reconciliation Failures",
    actionTitle:
      "Deploy payment gateway timeout callback patch & ERP auto-reconcile job",
    markedDoneAt: "2026-11-21T10:00:00.000Z",
    keywords: ["gateway", "504", "debited", "fee unpaid"],
  },
  {
    id: "FIX-102",
    groupId: "GRP-HOSTEL-WATER-COOLER",
    groupTitle: "Workshop Water Cooler & Classroom Breaker Maintenance",
    actionTitle:
      "Preventive plumbing drain elbow & electrical MCB inspection across blocks",
    markedDoneAt: "2026-10-25T09:30:00.000Z",
    keywords: ["water cooler", "mcb breaker", "filter cartridge"],
  },
];

let activeMemoryCache: Complaint[] | null = null;
let activeFixMemoryCache: FixTrackerRecord[] | null = null;
let activeGroupAnalysisCache: Record<string, GroupIntelligenceReport> | null =
  null;
let activeAdminCredCache: AdminCredentialRecord | null = null;

async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function writeJsonFile<T>(filePath: string, data: T): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

function hydrateDemoDefaults(list: Complaint[]): Complaint[] {
  const demoMap = new Map(DEMO_COMPLAINTS.map((d) => [d.id, d]));
  return list.map((c) => {
    const demo = demoMap.get(c.id);
    if (!demo) return c;
    const isPreUpgradeDemo = !c.priorityReason && !c.assignedDepartment && !c.slaDeadline;
    return {
      ...c,
      urgency: isPreUpgradeDemo && demo.urgency === "Critical" ? "Critical" : c.urgency,
      priorityReason: c.priorityReason ?? demo.priorityReason,
      assignedDepartment: c.assignedDepartment ?? demo.assignedDepartment,
      slaDeadline: c.slaDeadline ?? demo.slaDeadline,
      actionTaken: c.actionTaken ?? demo.actionTaken,
      studentFeedback: c.studentFeedback ?? demo.studentFeedback,
      status:
        isPreUpgradeDemo && demo.studentFeedback?.reopened
          ? demo.status
          : c.status,
      resolvedAt:
        isPreUpgradeDemo && demo.studentFeedback?.reopened
          ? undefined
          : c.resolvedAt,
    };
  });
}

export async function getComplaints(): Promise<Complaint[]> {
  const fromPrimary = await readJsonFile<Complaint[]>(PRIMARY_FILE);
  if (Array.isArray(fromPrimary)) {
    const hydrated = hydrateDemoDefaults(fromPrimary);
    activeMemoryCache = hydrated;
    return hydrated;
  }

  const fromFallback = await readJsonFile<Complaint[]>(FALLBACK_FILE);
  if (Array.isArray(fromFallback)) {
    const hydrated = hydrateDemoDefaults(fromFallback);
    activeMemoryCache = hydrated;
    return hydrated;
  }

  if (activeMemoryCache) {
    return activeMemoryCache;
  }

  const seeded = structuredClone(DEMO_COMPLAINTS);
  await saveComplaints(seeded);
  return seeded;
}

export async function saveComplaints(complaints: Complaint[]): Promise<void> {
  activeMemoryCache = complaints;
  const primaryOk = await writeJsonFile(PRIMARY_FILE, complaints);
  if (!primaryOk) {
    await writeJsonFile(FALLBACK_FILE, complaints);
  }
}

export async function getFixTrackers(): Promise<FixTrackerRecord[]> {
  const fromPrimary = await readJsonFile<FixTrackerRecord[]>(PRIMARY_FIX_FILE);
  if (Array.isArray(fromPrimary)) {
    activeFixMemoryCache = fromPrimary;
    return fromPrimary;
  }

  const fromFallback = await readJsonFile<FixTrackerRecord[]>(FALLBACK_FIX_FILE);
  if (Array.isArray(fromFallback)) {
    activeFixMemoryCache = fromFallback;
    return fromFallback;
  }

  if (activeFixMemoryCache) {
    return activeFixMemoryCache;
  }

  const seeded = structuredClone(DEFAULT_FIX_TRACKERS);
  await saveFixTrackers(seeded);
  return seeded;
}

export async function saveFixTrackers(
  trackers: FixTrackerRecord[]
): Promise<void> {
  activeFixMemoryCache = trackers;
  const primaryOk = await writeJsonFile(PRIMARY_FIX_FILE, trackers);
  if (!primaryOk) {
    await writeJsonFile(FALLBACK_FIX_FILE, trackers);
  }
}

export async function getGroupAnalyses(): Promise<
  Record<string, GroupIntelligenceReport>
> {
  const fromPrimary =
    await readJsonFile<Record<string, GroupIntelligenceReport>>(
      PRIMARY_GROUP_AI_FILE
    );
  if (fromPrimary && typeof fromPrimary === "object" && !Array.isArray(fromPrimary)) {
    activeGroupAnalysisCache = fromPrimary;
    return fromPrimary;
  }

  const fromFallback =
    await readJsonFile<Record<string, GroupIntelligenceReport>>(
      FALLBACK_GROUP_AI_FILE
    );
  if (fromFallback && typeof fromFallback === "object" && !Array.isArray(fromFallback)) {
    activeGroupAnalysisCache = fromFallback;
    return fromFallback;
  }

  return activeGroupAnalysisCache ?? {};
}

export async function saveGroupAnalyses(
  analyses: Record<string, GroupIntelligenceReport>
): Promise<void> {
  activeGroupAnalysisCache = analyses;
  const primaryOk = await writeJsonFile(PRIMARY_GROUP_AI_FILE, analyses);
  if (!primaryOk) {
    await writeJsonFile(FALLBACK_GROUP_AI_FILE, analyses);
  }
}

export async function getAdminCredential(): Promise<AdminCredentialRecord | null> {
  const fromPrimary = await readJsonFile<AdminCredentialRecord>(
    PRIMARY_ADMIN_AUTH_FILE
  );
  if (fromPrimary?.hash && fromPrimary?.salt) {
    activeAdminCredCache = fromPrimary;
    return fromPrimary;
  }

  const fromFallback = await readJsonFile<AdminCredentialRecord>(
    FALLBACK_ADMIN_AUTH_FILE
  );
  if (fromFallback?.hash && fromFallback?.salt) {
    activeAdminCredCache = fromFallback;
    return fromFallback;
  }

  return activeAdminCredCache;
}

export async function saveAdminCredential(
  cred: AdminCredentialRecord
): Promise<void> {
  activeAdminCredCache = cred;
  const primaryOk = await writeJsonFile(PRIMARY_ADMIN_AUTH_FILE, cred);
  if (!primaryOk) {
    await writeJsonFile(FALLBACK_ADMIN_AUTH_FILE, cred);
  }
}

export async function resetToDemoComplaints(): Promise<Complaint[]> {
  const fresh = structuredClone(DEMO_COMPLAINTS);
  await saveComplaints(fresh);
  await saveFixTrackers(structuredClone(DEFAULT_FIX_TRACKERS));
  await saveGroupAnalyses({});
  return fresh;
}

export function generateNextComplaintId(existing: Complaint[]): string {
  let maxNum = 100;
  for (const c of existing) {
    const match = /^C(\d+)$/i.exec(c.id.trim());
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  return `C${maxNum + 1}`;
}
