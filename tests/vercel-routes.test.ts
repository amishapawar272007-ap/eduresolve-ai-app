import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { after, before, describe, it } from "node:test";

describe("Vercel Serverless Deployment & Bundled Function (/api/index.js)", () => {
  let server: http.Server;
  let baseUrl = "";
  let prevPasscode: string | undefined;
  let prevVercel: string | undefined;

  before(async () => {
    prevPasscode = process.env.ADMIN_PASSCODE;
    prevVercel = process.env.VERCEL;
    process.env.ADMIN_PASSCODE = "vercel-route-test-2026";
    process.env.VERCEL = "1";

    const mod = (await import("../api/index.js")) as {
      default?: http.RequestListener;
    };
    assert.equal(
      typeof mod.default,
      "function",
      "api/index.js must export default Express app handler"
    );

    server = http.createServer(mod.default!);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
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

    if (prevPasscode === undefined) {
      delete process.env.ADMIN_PASSCODE;
    } else {
      process.env.ADMIN_PASSCODE = prevPasscode;
    }

    if (prevVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = prevVercel;
    }
  });

  it("stays within Vercel Hobby plan limit (<= 12 serverless functions) and configures vercel.json rewrites", async () => {
    const apiEntries = await fs.readdir(path.join(process.cwd(), "api"), {
      withFileTypes: true,
    });
    assert.ok(
      apiEntries.length >= 1 && apiEntries.length <= 12,
      `Expected 1–12 serverless files in api/ for Vercel Hobby limit, found ${apiEntries.length}`
    );

    const vercelRaw = await fs.readFile(
      path.join(process.cwd(), "vercel.json"),
      "utf8"
    );
    const vercelConfig = JSON.parse(vercelRaw) as {
      rewrites?: Array<{ source: string; destination: string }>;
    };
    assert.ok(
      vercelConfig.rewrites?.some(
        (r) =>
          r.source.includes("api") && r.destination.includes("/api/index")
      ),
      "vercel.json must rewrite /api/* to /api/index"
    );
    assert.ok(
      vercelConfig.rewrites?.some((r) => r.destination === "/index.html"),
      "vercel.json must contain SPA fallback rewrite to /index.html"
    );
  });

  it("serves auth, complaints, playbooks, public-board, and track via both direct /api/* and rewritten /api/index?route=*", async () => {
    // Direct /api/auth/status
    const directStatus = await fetch(`${baseUrl}/api/auth/status`);
    assert.equal(directStatus.status, 200);

    // Rewritten /api/index?route=auth/status (simulating Vercel rewrite)
    const rewrittenStatus = await fetch(
      `${baseUrl}/api/index?route=auth/status`
    );
    assert.equal(rewrittenStatus.status, 200);

    // Rewritten /api/index?route=track&id=C105
    const rewrittenTrack = await fetch(
      `${baseUrl}/api/index?route=track&id=C105`
    );
    assert.equal(rewrittenTrack.status, 200);
    const trackJson = (await rewrittenTrack.json()) as {
      found: boolean;
      id: string;
    };
    assert.equal(trackJson.found, true);
    assert.equal(trackJson.id, "C105");

    // Login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode: "vercel-route-test-2026" }),
    });
    assert.equal(loginRes.status, 200);
    const { token } = (await loginRes.json()) as { token: string };
    assert.ok(token);

    // Protected GET /api/complaints (unauthenticated 401 vs Bearer 200)
    const unauth = await fetch(`${baseUrl}/api/complaints`);
    assert.equal(unauth.status, 401);

    const authComplaints = await fetch(`${baseUrl}/api/complaints`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(authComplaints.status, 200);
    const complaintsJson = (await authComplaints.json()) as {
      complaints: Array<{ id: string }>;
    };
    assert.ok(complaintsJson.complaints.length >= 80);

    // Public board & playbooks
    const boardRes = await fetch(`${baseUrl}/api/public-board`);
    assert.equal(boardRes.status, 200);

    const playbooksRes = await fetch(`${baseUrl}/api/playbooks`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(playbooksRes.status, 200);
  });
});
