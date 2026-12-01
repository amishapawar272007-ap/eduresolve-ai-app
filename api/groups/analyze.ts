import {
  handleAnalyzeGroup,
  readJsonBodyFromNodeRequest,
  sendApiResult,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from "../../src/server/appHandler.ts";

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
) {
  if (req.method !== "POST") {
    return sendApiResult(res, { status: 405, body: { error: "Method not allowed." } });
  }
  try {
    const body = await readJsonBodyFromNodeRequest(req);
    return sendApiResult(res, await handleAnalyzeGroup(req.headers, body));
  } catch (err) {
    console.error("POST /api/groups/analyze failed:", err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Failed to run group AI analysis." },
    });
  }
}
