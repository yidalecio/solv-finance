import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  generateGemini,
  isGeminiConfigured,
  scrubPII,
  type GeminiContent,
} from "@/lib/ai/gemini";
import { loadAiFinancialContextForUser } from "@/lib/ai/server-context";

export const maxDuration = 60;

const ChatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(1000),
      })
    )
    .min(1)
    .max(12),
});

export async function POST(request: Request) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: "Configure GEMINI_API_KEY na Vercel." },
      { status: 503 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase não configurado." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Faça login para usar o assistente." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Mensagens inválidas." }, { status: 400 });
  }

  try {
    const context = await loadAiFinancialContextForUser(supabase, user.id);

    const contents: GeminiContent[] = parsed.data.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: scrubPII(m.content) }],
    }));

    const system = [
      "Você é o assistente financeiro do Solv. Responda de forma curta, direta e amigável em PT-BR, usando valores em R$.",
      "Use exclusivamente os números do contexto financeiro abaixo; se alguma informação não estiver no contexto, diga claramente que não sabe.",
      "Sugira ações práticas quando fizer sentido. Nunca peça senhas, tokens ou dados bancários.",
      "",
      "CONTEXTO FINANCEIRO DO USUÁRIO:",
      context,
    ].join("\n");

    const answer = await generateGemini({
      system,
      contents,
      temperature: 0.3,
    });

    return NextResponse.json({ answer });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao consultar assistente.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
