import {
  handleCreateComplaint,
  handleGetComplaints,
  handlePatchComplaint,
  readJsonBodyFromNodeRequest,
  sendApiResult,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from "../../src/server/appHandler.ts";

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
) {
  try {
    if (req.method === "GET") {
      return sendApiResult(res, await handleGetComplaints(req.headers));
    }
    if (req.method === "POST") {
      const body = await readJsonBodyFromNodeRequest(req);
      return sendApiResult(res, await handleCreateComplaint(req.headers, body));
    }
    if (req.method === "PATCH") {
      const body = await readJsonBodyFromNodeRequest(req);
      return sendApiResult(res, await handlePatchComplaint(req.headers, body));
    }
    return sendApiResult(res, { status: 405, body: { error: "Method not allowed." } });
  } catch (err) {
    console.error(`${req.method} /api/complaints failed:`, err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Failed to process complaints request." },
    });
  }
}
