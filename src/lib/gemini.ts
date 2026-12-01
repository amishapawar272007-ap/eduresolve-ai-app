import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
export const FALLBACK_GEMINI_MODEL = "gemini-3.1-flash-lite";

export function getActiveGeminiModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  if (!configured) {
    return DEFAULT_GEMINI_MODEL;
  }
  const deprecated = [
    "gemini-1.5-flash",
    "gemini-1.5-pro",
    "gemini-pro",
    "gemini-2.0-flash",
    "gemini-2.0-pro",
    "gemini-2.0-flash-thinking",
  ];
  if (deprecated.includes(configured)) {
    return DEFAULT_GEMINI_MODEL;
  }
  return configured;
}

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (
    !apiKey ||
    apiKey === "MY_GEMINI_API_KEY" ||
    apiKey === "your_gemini_api_key_here"
  ) {
    return null;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const upper = msg.toUpperCase();
  return (
    upper.includes("503") ||
    upper.includes("UNAVAILABLE") ||
    upper.includes("HIGH DEMAND") ||
    upper.includes("429") ||
    upper.includes("RESOURCE_EXHAUSTED") ||
    upper.includes("ECONNRESET") ||
    upper.includes("ETIMEDOUT")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateStructuredJsonWithRetry(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction: string;
    responseSchema: Record<string, unknown>;
  }
): Promise<{ text: string; modelUsed: string }> {
  const primaryModel = getActiveGeminiModel();
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: primaryModel, delayMs: 0 },
    { model: primaryModel, delayMs: 1200 },
  ];

  if (primaryModel !== FALLBACK_GEMINI_MODEL) {
    attempts.push({ model: FALLBACK_GEMINI_MODEL, delayMs: 800 });
    attempts.push({ model: FALLBACK_GEMINI_MODEL, delayMs: 1800 });
  }

  let lastError: unknown;

  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }

    try {
      const config: Record<string, unknown> = {
        systemInstruction: params.systemInstruction,
        responseMimeType: "application/json",
        responseSchema: params.responseSchema,
      };

      if (attempt.model === "gemini-4-hydrogen") {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: params.contents,
        config,
      });

      if (response.text && response.text.trim().length > 0) {
        return { text: response.text, modelUsed: attempt.model };
      }

      lastError = new Error("Gemini returned an empty response.");
    } catch (err) {
      lastError = err;
      if (!isTransientError(err)) {
        throw err;
      }
    }
  }

  throw lastError;
}

export function formatGeminiError(err: unknown): {
  status: number;
  message: string;
} {
  const rawMessage =
    err instanceof Error ? err.message : "Unexpected Gemini AI issue.";
  const upper = rawMessage.toUpperCase();

  if (
    upper.includes("API_KEY_INVALID") ||
    upper.includes("PERMISSION_DENIED") ||
    upper.includes("403")
  ) {
    return {
      status: 403,
      message:
        "The AI assistant couldn't connect right now because the Gemini key isn't active. Your complaint is safely saved — please check Settings > Secrets when ready.",
    };
  }
  if (upper.includes("RESOURCE_EXHAUSTED") || upper.includes("429")) {
    return {
      status: 429,
      message:
        "Gemini AI is taking a short breather after many requests. Your complaint is safely saved — please wait a few seconds and click Try Again.",
    };
  }
  if (
    upper.includes("503") ||
    upper.includes("UNAVAILABLE") ||
    upper.includes("HIGH DEMAND")
  ) {
    return {
      status: 503,
      message:
        "Gemini AI is a little busy right now due to high demand. Don't worry, your complaint is safely saved — please wait a few seconds and try again.",
    };
  }
  if (upper.includes("NOT_FOUND") || upper.includes("404")) {
    return {
      status: 404,
      message:
        "The AI assistant couldn't reach the selected model right now. Please try again in a moment or verify GEMINI_MODEL in your settings.",
    };
  }
  return {
    status: 500,
    message:
      "Gemini AI couldn't finish the analysis right now. Your complaint is safely saved — please wait a moment and try again.",
  };
}
