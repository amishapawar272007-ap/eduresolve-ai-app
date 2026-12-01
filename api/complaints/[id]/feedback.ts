import {
  getQueryStringParam,
  handleSubmitFeedback,
  readJsonBodyFromNodeRequest,
  sendApiResult,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from "../../../src/server/appHandler.ts";

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
) {
  if (req.method !== "POST") {
    return sendApiResult(res, { status: 405, body: { error: "Method not allowed." } });
  }
  try {
    let id = getQueryStringParam(req, "id");
    if (!id && req.url) {
      const m = /\/api\/complaints\/([^/?]+)\/feedback/i.exec(req.url);
      if (m) id = decodeURIComponent(m[1]);
    }
    if (!id) {
      return sendApiResult(res, { status: 400, body: { error: "Complaint ID is required." } });
    }
    const body = await readJsonBodyFromNodeRequest(req);
    return sendApiResult(res, await handleSubmitFeedback(id, body));
  } catch (err) {
    console.error("POST /api/complaints/[id]/feedback failed:", err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Failed to submit resolution feedback." },
    });
  }
}
