import assert from "node:assert/strict";
import fs from "node:fs/promises";
import type { Server } from "node:http";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApiApp } from "../server.ts";

const DATA_DIR = path.join(process.cwd(), "data");
const BACKUP_TARGETS = [
  "complaints.json",
  "fix-trackers.json",
  "group-analyses.json",
  "playbooks.json",
];

describe("EduResolve AI Express API Integration", () => {
  let server: Server;
  let baseUrl = "";
  let staffToken = "";
  let previousAdminPasscode: string | undefined;
  const backups = new Map<string, string | null>();

  before(async () => {
    previousAdminPasscode = process.env.ADMIN_PASSCODE;
    process.env.ADMIN_PASSCODE = "test-staff-passcode-2026";

    for (const file of BACKUP_TARGETS) {
      const fullPath = path.join(DATA_DIR, file);
      try {
        backups.set(file, await fs.readFile(fullPath, "utf8"));
      } catch {
        backups.set(file, null);
      }
    }

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr !== "string") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });

    if (previousAdminPasscode === undefined) {
      delete process.env.ADMIN_PASSCODE;
    } else {
      process.env.ADMIN_PASSCODE = previousAdminPasscode;
    }

    await fs.mkdir(DATA_DIR, { recursive: true });
    for (const file of BACKUP_TARGETS) {
      const fullPath = path.join(DATA_DIR, file);
      const original = backups.get(file);
      if (original === null || original === undefined) {
        await fs.rm(fullPath, { force: true });
      } else {
        await fs.writeFile(fullPath, original, "utf8");
      }
    }
  });

  it("reports auth status and protects staff endpoints from unauthenticated callers", async () => {
    const statusRes = await fetch(`${baseUrl}/api/auth/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      authenticated: boolean;
      hasEnvPasscode: boolean;
    };
    assert.equal(statusJson.authenticated, false);
    assert.equal(statusJson.hasEnvPasscode, true);

    const unauthComplaints = await fetch(`${baseUrl}/api/complaints`);
    assert.equal(unauthComplaints.status, 401);

    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode: "wrong-passcode" }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode: "test-staff-passcode-2026" }),
    });
    assert.equal(goodLogin.status, 200);
    const loginData = (await goodLogin.json()) as { token: string; role: string };
    assert.ok(loginData.token.includes("."));
    assert.equal(loginData.role, "admin");
    staffToken = loginData.token;
  });

  it("resets demo dataset cleanly and loads 80 complaints + 6 pre-analysed items", async () => {
    const resetRes = await fetch(`${baseUrl}/api/complaints/reset`, {
      method: "POST",
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(resetRes.status, 200);

    const listRes = await fetch(`${baseUrl}/api/complaints`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()) as {
      complaints: Array<{ id: string; aiAnalysis?: unknown }>;
    };
    assert.equal(listData.complaints.length, 80);
    assert.equal(
      listData.complaints.filter((c) => Boolean(c.aiAnalysis)).length,
      6
    );
  });

  it("allows TXN-88412 and Hindi text on submission, blocks sensitive IDs, and isolates Safety & Security", async () => {
    const blockedRes = await fetch(`${baseUrl}/api/complaints`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "Fees",
        description:
          "My Aadhaar number is 1234 5678 9012 and OTP is 445566 for fee portal.",
      }),
    });
    assert.equal(blockedRes.status, 400);

    const txnRes = await fetch(`${baseUrl}/api/complaints`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentName: "Rohan Test",
        category: "Fees",
        description:
          "Paid tuition via UPI with reference TXN-88412 but receipt is missing and deadline tomorrow.",
      }),
    });
    assert.equal(txnRes.status, 201);
    const txnBody = (await txnRes.json()) as {
      complaint: { id: string; studentName?: string };
    };
    assert.equal(txnBody.complaint.studentName, undefined);

    const hindiRes = await fetch(`${baseUrl}/api/complaints`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "Scholarship",
        description:
          "मेरी छात्रवृत्ति पिछले एक महीने से पोर्टल पर लंबित है और कोई सूचना नहीं मिली है।",
      }),
    });
    assert.equal(hindiRes.status, 201);

    const safetyRes = await fetch(`${baseUrl}/api/complaints`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "Safety & Security",
        description:
          "Dark corridor near back hostel gate has non-working street lights after 8 PM.",
      }),
    });
    assert.equal(safetyRes.status, 201);
    const safetyBody = (await safetyRes.json()) as {
      complaint: {
        id: string;
        confidential?: boolean;
        assignedDepartment?: string;
      };
    };
    assert.equal(safetyBody.complaint.confidential, true);
    assert.equal(
      safetyBody.complaint.assignedDepartment,
      "Grievance Coordinator"
    );

    const trackSafety = await fetch(
      `${baseUrl}/api/track?id=${encodeURIComponent(safetyBody.complaint.id)}`
    );
    assert.equal(trackSafety.status, 200);
    const trackData = (await trackSafety.json()) as {
      confidential: boolean;
      assignedDepartment: string;
    };
    assert.equal(trackData.confidential, true);
    assert.equal(trackData.assignedDepartment, "Grievance Coordinator");

    const boardRes = await fetch(`${baseUrl}/api/public-board`);
    assert.equal(boardRes.status, 200);
    const boardData = (await boardRes.json()) as {
      items: Array<{ category: string }>;
    };
    assert.ok(boardData.items.length > 0);
    assert.equal(
      boardData.items.some((item) => item.category === "Safety & Security"),
      false
    );
  });

  it("supports staff updates, student feedback reopening, fix trackers, playbooks, draft replies, and integrity audit", async () => {
    const patchRes = await fetch(`${baseUrl}/api/complaints`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        id: "C101",
        status: "Investigating",
        adminNotes: "Checking batch forward register in Scholarship Cell.",
        hypothesisVerification: {
          index: 0,
          verificationStatus: "Verified",
        },
      }),
    });
    assert.equal(patchRes.status, 200);

    const feedbackRes = await fetch(`${baseUrl}/api/complaints/C105/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rating: 2,
        comment: "Issue happened again on morning portal login.",
        actuallyResolved: false,
      }),
    });
    assert.equal(feedbackRes.status, 200);
    const feedbackBody = (await feedbackRes.json()) as {
      tracking: { status: string };
    };
    assert.equal(feedbackBody.tracking.status, "Open");

    const fixRes = await fetch(`${baseUrl}/api/fix-trackers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        groupId: "GRP-HOSTEL-FACILITY",
        groupTitle: "Hostel Water Cuts, Geysers & Mess Quality",
        actionTitle: "Replaced Block A booster pump relay",
        markedDoneAt: "2026-11-28T10:00:00.000Z",
      }),
    });
    assert.equal(fixRes.status, 201);

    const playbookPatch = await fetch(`${baseUrl}/api/playbooks`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        category: "Hostel",
        stepIndex: 0,
        completed: true,
      }),
    });
    assert.equal(playbookPatch.status, 200);
    const playbookBody = (await playbookPatch.json()) as {
      progress: Record<string, boolean[]>;
    };
    assert.equal(playbookBody.progress.Hostel[0], true);

    const draftRes = await fetch(`${baseUrl}/api/draft-reply`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({ complaintId: "C101" }),
    });
    assert.equal(draftRes.status, 200);
    const draftBody = (await draftRes.json()) as {
      draft: { replyText: string; targetTimeframe: string };
    };
    assert.ok(draftBody.draft.replyText.length > 20);

    const auditRes = await fetch(`${baseUrl}/api/audit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(auditRes.status, 200);
    const auditBody = (await auditRes.json()) as {
      report: { overallStatus: string; findings: unknown[] };
    };
    assert.ok(auditBody.report.findings.length >= 1);
  });
});
