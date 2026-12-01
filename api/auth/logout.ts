import {
  handleAuthLogout,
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
  const result = await handleAuthLogout(req.headers);
  return sendApiResult(res, result);
}
