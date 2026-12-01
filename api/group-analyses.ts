import {
  handleGetGroupAnalyses,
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
    return sendApiResult(res, await handleGetGroupAnalyses(req.headers));
  } catch (err) {
    console.error("GET /api/group-analyses failed:", err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Failed to load saved group analyses." },
    });
  }
}
