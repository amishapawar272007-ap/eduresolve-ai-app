import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import type { Express, Request, Response } from "express";
import {
  handleAnalyzeComplaint,
  handleAnalyzeGroup,
  handleAuthLogin,
  handleAuthLogout,
  handleAuthSetupAdmin,
  handleAuthStatus,
  handleCreateComplaint,
  handleCreateFixTracker,
  handleDraftReply,
  handleGetComplaints,
  handleGetFixTrackers,
  handleGetGroupAnalyses,
  handleGetPlaybooks,
  handlePatchComplaint,
  handlePublicBoard,
  handleResetComplaints,
  handleRunAudit,
  handleSubmitFeedback,
  handleTrackComplaint,
  handleUpdatePlaybook,
  handleVerifyGroupHypothesis,
  type ApiHandlerResult,
} from "./src/server/appHandler.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function respond(res: Response, result: ApiHandlerResult): void {
  res.setHeader("Cache-Control", "no-store");
  res.status(result.status).json(result.body);
}

export function createApiApp(): Express {
  const app = express();
  app.use((req, _res, next) => {
    if (req.url.startsWith("/api/index") && typeof req.query.route === "string") {
      const routePath = req.query.route.replace(/^\/+/, "");
      const queryIndex = req.url.indexOf("?");
      const params = new URLSearchParams(
        queryIndex >= 0 ? req.url.slice(queryIndex + 1) : ""
      );
      params.delete("route");
      const qs = params.toString();
      req.url = `/api/${routePath}${qs ? `?${qs}` : ""}`;
    }
    next();
  });
  app.use(express.json({ limit: "1mb" }));

  // Auth Routes
  app.get("/api/auth/status", async (req, res) => {
    try {
      respond(res, await handleAuthStatus(req.headers));
    } catch (err) {
      console.error("GET /api/auth/status failed:", err);
      res.status(500).json({ error: "Failed to check session status." });
    }
  });

  app.post("/api/auth/setup-admin", async (req, res) => {
    try {
      respond(res, await handleAuthSetupAdmin(req.body));
    } catch (err) {
      console.error("POST /api/auth/setup-admin failed:", err);
      res.status(500).json({ error: "Failed to configure administrator passcode." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      respond(res, await handleAuthLogin(req.body));
    } catch (err) {
      console.error("POST /api/auth/login failed:", err);
      res.status(500).json({ error: "Sign-in failed." });
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    respond(res, await handleAuthLogout(req.headers));
  });

  // Student / Public-Safe Routes
  app.get("/api/public-board", async (_req, res) => {
    try {
      respond(res, await handlePublicBoard());
    } catch (err) {
      console.error("GET /api/public-board failed:", err);
      res.status(500).json({ error: "Failed to load anonymized public board." });
    }
  });

  app.get("/api/track", async (req, res) => {
    try {
      const id = typeof req.query.id === "string" ? req.query.id : undefined;
      respond(res, await handleTrackComplaint(id));
    } catch (err) {
      console.error("GET /api/track failed:", err);
      res.status(500).json({ error: "Unable to check complaint status right now." });
    }
  });

  app.post("/api/complaints/:id/feedback", async (req, res) => {
    try {
      respond(res, await handleSubmitFeedback(req.params.id, req.body));
    } catch (err) {
      console.error("POST /api/complaints/:id/feedback failed:", err);
      res.status(500).json({ error: "Failed to submit resolution feedback." });
    }
  });

  app.post("/api/complaints", async (req, res) => {
    try {
      respond(res, await handleCreateComplaint(req.headers, req.body));
    } catch (err) {
      console.error("POST /api/complaints failed:", err);
      res.status(500).json({ error: "Failed to save new complaint." });
    }
  });

  // Staff / Admin Protected Routes
  app.get("/api/complaints", async (req, res) => {
    try {
      respond(res, await handleGetComplaints(req.headers));
    } catch (err) {
      console.error("GET /api/complaints failed:", err);
      res.status(500).json({ error: "Failed to load complaints from storage." });
    }
  });

  app.patch("/api/complaints", async (req, res) => {
    try {
      respond(res, await handlePatchComplaint(req.headers, req.body));
    } catch (err) {
      console.error("PATCH /api/complaints failed:", err);
      res.status(500).json({ error: "Failed to update complaint." });
    }
  });

  app.post("/api/complaints/reset", async (req, res) => {
    try {
      respond(res, await handleResetComplaints(req.headers));
    } catch (err) {
      console.error("POST /api/complaints/reset failed:", err);
      res.status(500).json({ error: "Failed to reset demo complaints." });
    }
  });

  app.post("/api/analyze", async (req, res) => {
    try {
      respond(res, await handleAnalyzeComplaint(req.headers, req.body));
    } catch (err) {
      console.error("POST /api/analyze failed:", err);
      res.status(500).json({ error: "Failed to run AI analysis." });
    }
  });

  app.get("/api/group-analyses", async (req, res) => {
    try {
      respond(res, await handleGetGroupAnalyses(req.headers));
    } catch (err) {
      console.error("GET /api/group-analyses failed:", err);
      res.status(500).json({ error: "Failed to load saved group analyses." });
    }
  });

  app.post("/api/groups/analyze", async (req, res) => {
    try {
      respond(res, await handleAnalyzeGroup(req.headers, req.body));
    } catch (err) {
      console.error("POST /api/groups/analyze failed:", err);
      res.status(500).json({ error: "Failed to run group AI analysis." });
    }
  });

  app.patch("/api/groups/verify-hypothesis", async (req, res) => {
    try {
      respond(res, await handleVerifyGroupHypothesis(req.headers, req.body));
    } catch (err) {
      console.error("PATCH /api/groups/verify-hypothesis failed:", err);
      res.status(500).json({ error: "Failed to update group hypothesis." });
    }
  });

  app.get("/api/fix-trackers", async (req, res) => {
    try {
      respond(res, await handleGetFixTrackers(req.headers));
    } catch (err) {
      console.error("GET /api/fix-trackers failed:", err);
      res.status(500).json({ error: "Failed to load fix trackers." });
    }
  });

  app.post("/api/fix-trackers", async (req, res) => {
    try {
      respond(res, await handleCreateFixTracker(req.headers, req.body));
    } catch (err) {
      console.error("POST /api/fix-trackers failed:", err);
      res.status(500).json({ error: "Failed to start tracking fix." });
    }
  });

  app.get("/api/playbooks", async (req, res) => {
    try {
      respond(res, await handleGetPlaybooks(req.headers));
    } catch (err) {
      console.error("GET /api/playbooks failed:", err);
      res.status(500).json({ error: "Failed to load playbooks." });
    }
  });

  app.patch("/api/playbooks", async (req, res) => {
    try {
      respond(res, await handleUpdatePlaybook(req.headers, req.body));
    } catch (err) {
      console.error("PATCH /api/playbooks failed:", err);
      res.status(500).json({ error: "Failed to update playbook step." });
    }
  });

  app.post("/api/draft-reply", async (req, res) => {
    try {
      respond(res, await handleDraftReply(req.headers, req.body));
    } catch (err) {
      console.error("POST /api/draft-reply failed:", err);
      res.status(500).json({ error: "Unable to prepare reply draft right now." });
    }
  });

  app.post("/api/audit", async (req, res) => {
    try {
      respond(res, await handleRunAudit(req.headers));
    } catch (err) {
      console.error("POST /api/audit failed:", err);
      res.status(500).json({ error: "Failed to run audit." });
    }
  });

  return app;
}

async function startServer() {
  const app = createApiApp();

  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`EduResolve AI server listening on http://0.0.0.0:${PORT}`);
  });
}

const app = createApiApp();
export { app };
export default app;

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (!process.env.VERCEL && isEntrypoint) {
  startServer().catch((err) => {
    console.error("Failed to start EduResolve AI server:", err);
    process.exit(1);
  });
}
