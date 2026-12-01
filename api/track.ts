import {
  getQueryStringParam,
  handleTrackComplaint,
  sendApiResult,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from "../src/server/appHandler.ts";

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
) {
  if (req.method !== "GET") {
    return sendApiResult(res, { status: 405, body: { error: "Method not allowed." } });
  }
  try {
    const id = getQueryStringParam(req, "id");
    const result = await handleTrackComplaint(id);
    return sendApiResult(res, result);
  } catch (err) {
    console.error("GET /api/track failed:", err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Unable to check complaint status right now." },
    });
  }
}
