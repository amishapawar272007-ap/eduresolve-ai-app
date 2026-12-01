import {
  handlePublicBoard,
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
    const result = await handlePublicBoard();
    return sendApiResult(res, result);
  } catch (err) {
    console.error("GET /api/public-board failed:", err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Failed to load anonymized public board." },
    });
  }
}
