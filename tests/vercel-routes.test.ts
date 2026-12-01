import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { after, before, describe, it } from "node:test";
import type {
  VercelLikeRequest,
  VercelLikeResponse,
} from "../src/server/appHandler.ts";

const VERCEL_ENDPOINTS = [
  "../api/auth/status.ts",
  "../api/auth/setup-admin.ts",
  "../api/auth/login.ts",
  "../api/auth/logout.ts",
  "../api/public-board.ts",
  "../api/track.ts",
  "../api/complaints/index.ts",
  "../api/complaints/reset.ts",
  "../api/complaints/[id]/feedback.ts",
  "../api/analyze.ts",
  "../api/group-analyses.ts",
  "../api/groups/analyze.ts",
  "../api/groups/verify-hypothesis.ts",
  "../api/fix-trackers.ts",
  "../api/playbooks.ts",
  "../api/draft-reply.ts",
  "../api/audit.ts",
];

function createMockReq(options: {
  method: string;
  url?: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
}): VercelLikeRequest {
  const req = Readable.from([]) as unknown as VercelLikeRequest;
  req.method = options.method;
  req.url = options.url ?? "/";
  req.headers = options.headers ?? {};
  req.query = options.query ?? {};
  req.body = options.body;
  return req;
}

function createMockRes() {
  const headers = new Map<string, string>();
  let statusCode = 200;
  let body: unknown = null;

  const res = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
      return res;
    },
    status(code: number) {
      statusCode = code;
      res.statusCode = code;
      return res;
    },
    json(data: unknown) {
      body = data;
      return res;
    },
    end(raw?: string) {
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = raw;
        }
      }
      return res;
    },
  } as unknown as VercelLikeResponse;

  return {
    res,
    getResult: () => ({ statusCode, body, headers }),
  };
}

describe("Vercel Serverless API Functions (/api/*)", () => {
  let prevPasscode: string | undefined;

  before(() => {
    prevPasscode = process.env.ADMIN_PASSCODE;
    process.env.ADMIN_PASSCODE = "vercel-route-test-2026";
  });

  after(() => {
    if (prevPasscode === undefined) {
      delete process.env.ADMIN_PASSCODE;
    } else {
      process.env.ADMIN_PASSCODE = prevPasscode;
    }
  });

  it("exports a default handler function for all 17 Vercel API files and routes cleanly in vercel.json", async () => {
    for (const rel of VERCEL_ENDPOINTS) {
      const mod = (await import(rel)) as { default?: unknown };
      assert.equal(
        typeof mod.default,
        "function",
        `${rel} must export a default handler function`
      );
    }

    const vercelRaw = await fs.readFile(
      path.join(process.cwd(), "vercel.json"),
      "utf8"
    );
    const vercelConfig = JSON.parse(vercelRaw) as {
      rewrites?: Array<{ source: string; destination: string }>;
    };
    assert.ok(
      vercelConfig.rewrites?.some((r) => r.destination === "/index.html"),
      "vercel.json must contain SPA fallback rewrite to /index.html"
    );
  });

  it("executes auth, public-board, track, complaints, and playbooks Vercel handlers directly", async () => {
    const authStatus = (await import("../api/auth/status.ts")).default;
    const authLogin = (await import("../api/auth/login.ts")).default;
    const publicBoard = (await import("../api/public-board.ts")).default;
    const track = (await import("../api/track.ts")).default;
    const complaintsHandler = (await import("../api/complaints/index.ts")).default;
    const playbooksHandler = (await import("../api/playbooks.ts")).default;

    // 1. Auth status
    const statusMock = createMockRes();
    await authStatus(createMockReq({ method: "GET" }), statusMock.res);
    assert.equal(statusMock.getResult().statusCode, 200);

    // 2. Login via ADMIN_PASSCODE
    const loginMock = createMockRes();
    await authLogin(
      createMockReq({
        method: "POST",
        body: { passcode: "vercel-route-test-2026" },
      }),
      loginMock.res
    );
    const loginResult = loginMock.getResult();
    assert.equal(loginResult.statusCode, 200);
    const token = (loginResult.body as { token: string }).token;
    assert.ok(token);

    // 3. Protected GET /api/complaints rejects unauthenticated and accepts Bearer token
    const unauthMock = createMockRes();
    await complaintsHandler(createMockReq({ method: "GET" }), unauthMock.res);
    assert.equal(unauthMock.getResult().statusCode, 401);

    const authComplaintsMock = createMockRes();
    await complaintsHandler(
      createMockReq({
        method: "GET",
        headers: { authorization: `Bearer ${token}` },
      }),
      authComplaintsMock.res
    );
    assert.equal(authComplaintsMock.getResult().statusCode, 200);
    assert.ok(
      Array.isArray(
        (authComplaintsMock.getResult().body as { complaints: unknown[] })
          .complaints
      )
    );

    // 4. Public board & track endpoints
    const boardMock = createMockRes();
    await publicBoard(createMockReq({ method: "GET" }), boardMock.res);
    assert.equal(boardMock.getResult().statusCode, 200);

    const trackMock = createMockRes();
    await track(
      createMockReq({ method: "GET", query: { id: "C105" } }),
      trackMock.res
    );
    assert.equal(trackMock.getResult().statusCode, 200);

    // 5. Playbooks GET
    const playbookMock = createMockRes();
    await playbooksHandler(
      createMockReq({
        method: "GET",
        headers: { authorization: `Bearer ${token}` },
      }),
      playbookMock.res
    );
    assert.equal(playbookMock.getResult().statusCode, 200);
  });
});
