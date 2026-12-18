import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  generateGemini,
  isGeminiConfigured,
  parseModelJson,
} from "@/lib/ai/gemini";
import { loadAiFinancialContextForUser } from "@/lib/ai/server-context";

export const maxDuration = 60;

const InsightsRequestSchema = z.object({
  monthKey: z.string().regex(/^\d{4}-\d{2}$/),
  force: z.boolean().optional(),
});

const InsightsContentSchema = z.object({
  bullets: z.array(z.string()).min(3).max(5),
  savingTip: z.string(),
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
    return NextResponse.json({ error: "Faça login para gerar análise da IA." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = InsightsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "monthKey inválido (YYYY-MM)." }, { status: 400 });
  }

  const { monthKey, force = false } = parsed.data;

  if (!force) {
    try {
      const { data: cached } = await supabase
        .from("ai_insights")
        .select("content, created_at")
        .eq("user_id", user.id)
        .eq("month_key", monthKey)
        .maybeSingle();

      if (cached?.content) {
        return NextResponse.json({
          ...cached.content,
          cached: true,
          createdAt: cached.created_at,
        });
      }
    } catch {
      // Tabela ai_insights opcional antes da migration 005
    }
  }

  try {
    const context = await loadAiFinancialContextForUser(supabase, user.id);

    const rawText = await generateGemini({
      system:
        'Você é um consultor financeiro pessoal direto e objetivo. Analise os dados do mês e responda APENAS JSON válido no formato {"bullets":["...","...","..."],"savingTip":"..."}. Cada bullet deve ser curto (1 frase com valor em R$ baseado nos dados). Gere de 3 a 5 bullets e 1 dica prática de economia (savingTip).',
      prompt: `Mês foco: ${monthKey}\n\n${context}`,
      json: true,
      temperature: 0.3,
    });

    const content = parseModelJson(rawText, InsightsContentSchema);

    try {
      await supabase.from("ai_insights").upsert(
        {
          user_id: user.id,
          month_key: monthKey,
          content,
          created_at: new Date().toISOString(),
        },
        { onConflict: "user_id,month_key" }
      );
    } catch {
      // Tabela ai_insights opcional
    }

    return NextResponse.json({ ...content, cached: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao gerar análise.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
