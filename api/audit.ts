import {
  handleRunAudit,
  sendApiResult,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from "../src/server/appHandler.ts";

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
) {
  if (req.method !== "POST") {
    return sendApiResult(res, { status: 405, body: { error: "Method not allowed." } });
  }
  try {
    return sendApiResult(res, await handleRunAudit(req.headers));
  } catch (err) {
    console.error("POST /api/audit failed:", err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Failed to run audit." },
    });
  }
}
