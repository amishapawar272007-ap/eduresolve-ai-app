import {
  handleCreateFixTracker,
  handleGetFixTrackers,
  readJsonBodyFromNodeRequest,
  sendApiResult,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from "../src/server/appHandler.ts";

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
) {
  try {
    if (req.method === "GET") {
      return sendApiResult(res, await handleGetFixTrackers(req.headers));
    }
    if (req.method === "POST") {
      const body = await readJsonBodyFromNodeRequest(req);
      return sendApiResult(res, await handleCreateFixTracker(req.headers, body));
    }
    return sendApiResult(res, { status: 405, body: { error: "Method not allowed." } });
  } catch (err) {
    console.error(`${req.method} /api/fix-trackers failed:`, err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Failed to handle fix trackers request." },
    });
  }
}
