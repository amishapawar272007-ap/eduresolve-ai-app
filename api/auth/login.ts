import {
  handleAuthLogin,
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
    const result = await handleAuthLogin(body);
    return sendApiResult(res, result);
  } catch (err) {
    console.error("POST /api/auth/login failed:", err);
    return sendApiResult(res, {
      status: 500,
      body: { error: "Sign-in failed." },
    });
  }
}
