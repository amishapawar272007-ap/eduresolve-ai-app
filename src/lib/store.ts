import fs from "node:fs/promises";
import path from "node:path";
import { DEMO_COMPLAINTS } from "../data/demoComplaints.ts";
import type { Complaint } from "../types/grievance.ts";

const PRIMARY_DATA_DIR = path.join(process.cwd(), "data");
const PRIMARY_FILE = path.join(PRIMARY_DATA_DIR, "complaints.json");
const FALLBACK_FILE = path.join("/tmp", "eduresolve-complaints.json");

let activeMemoryCache: Complaint[] | null = null;

async function readFromFile(filePath: string): Promise<Complaint[] | null> {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as Complaint[];
    }
    return null;
  } catch {
    return null;
  }
}

async function writeToFile(
  filePath: string,
  data: Complaint[]
): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

export async function getComplaints(): Promise<Complaint[]> {
  const fromPrimary = await readFromFile(PRIMARY_FILE);
  if (fromPrimary) {
    activeMemoryCache = fromPrimary;
    return fromPrimary;
  }

  const fromFallback = await readFromFile(FALLBACK_FILE);
  if (fromFallback) {
    activeMemoryCache = fromFallback;
    return fromFallback;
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
  const primaryOk = await writeToFile(PRIMARY_FILE, complaints);
  if (!primaryOk) {
    await writeToFile(FALLBACK_FILE, complaints);
  }
}

export async function resetToDemoComplaints(): Promise<Complaint[]> {
  const fresh = structuredClone(DEMO_COMPLAINTS);
  await saveComplaints(fresh);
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
