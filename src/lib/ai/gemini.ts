import { z } from "zod";

export interface GeminiContent {
  role: "user" | "model";
  parts: Array<{ text: string }>;
}

export interface GenerateGeminiParams {
  system: string;
  prompt?: string;
  contents?: GeminiContent[];
  json?: boolean;
  temperature?: number;
}

/** Check whether GEMINI_API_KEY is configured on the server. */
export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0);
}

/** Mask CPFs, emails and Brazilian phone numbers before sending text to an external LLM. */
export function scrubPII(text: string): string {
  return text
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[oculto]")
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[oculto]")
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, "[oculto]");
}

/** Strip markdown code fences and validate JSON returned by the model against a Zod schema. */
export function parseModelJson<T>(text: string, schema: z.ZodType<T>): T {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned) as unknown;
  return schema.parse(parsed);
}

/** Call Google Gemini REST API (server-side only) with 25s timeout. */
export async function generateGemini({
  system,
  prompt,
  contents,
  json = false,
  temperature = 0.3,
}: GenerateGeminiParams): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Configure GEMINI_API_KEY na Vercel.");
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const resolvedContents: GeminiContent[] =
    contents && contents.length > 0
      ? contents
      : [{ role: "user", parts: [{ text: prompt ?? "" }] }];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: system }],
        },
        contents: resolvedContents,
        generationConfig: {
          temperature,
          ...(json ? { responseMimeType: "application/json" } : {}),
        },
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 404) {
        throw new Error(
          `Gemini 404 (modelo '${model}' indisponível — tente configurar GEMINI_MODEL na Vercel): ${body}`
        );
      }
      throw new Error(`Gemini ${res.status}: ${body || res.statusText}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => p.text ?? "").join("").trim();
    if (!text) {
      throw new Error("Gemini retornou resposta vazia.");
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}
