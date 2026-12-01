import {
  handleVerifyGroupHypothesis,
  readJsonBodyFromNodeRequest,
  sendApiResult,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from "../../src/server/appHandler.ts";

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
) {
  if (req.method !== "PATCH") {
    return sendApiResult(res, { status: 405, body: { error: "Method not allowed." } });
  }
  try {
    const body = await readJsonBodyFromNodeRequest(req);
    return sendApiResult(
      res,
      await handleVerifyGroupHypothesis(req.headers, body)
    );
  } catch (err) {
    console.error("PATCH /api/groups/verify-hypothesis failed:", err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Failed to update group hypothesis." },
    });
  }
}
