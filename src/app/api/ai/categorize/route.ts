import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  generateGemini,
  isGeminiConfigured,
  parseModelJson,
  scrubPII,
} from "@/lib/ai/gemini";

export const maxDuration = 60;

const CategorizeResponseSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      categoryName: z.string(),
      confidence: z.number().min(0).max(1),
    })
  ),
});

/** Auto-categorize up to 60 uncategorized transactions from the last 90 days using Gemini. */
export async function POST() {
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
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const sinceIso = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

  const [catRes, txRes] = await Promise.all([
    supabase.from("categories").select("id, name, type").eq("user_id", user.id),
    supabase
      .from("transactions")
      .select("id, description, amount, type, provider_category")
      .eq("user_id", user.id)
      .is("category_id", null)
      .in("type", ["expense", "income"])
      .eq("user_edited", false)
      .gte("occurred_at", sinceIso)
      .order("occurred_at", { ascending: false })
      .limit(60),
  ]);

  const categories = catRes.data ?? [];
  const txs = txRes.data ?? [];

  if (txs.length === 0 || categories.length === 0) {
    return NextResponse.json({ categorized: 0, skipped: 0 });
  }

  const categoryMap = new Map<string, string>();
  for (const c of categories) {
    if (c.name && c.id) {
      categoryMap.set(String(c.name).trim().toLowerCase(), String(c.id));
    }
  }

  const payload = {
    categories: categories.map((c) => `${c.name} (${c.type})`),
    transactions: txs.map((t) => ({
      id: t.id,
      description: scrubPII(String(t.description ?? "")),
      amount: Number(t.amount),
      type: t.type,
      providerCategory: t.provider_category ? scrubPII(String(t.provider_category)) : null,
    })),
  };

  try {
    const rawText = await generateGemini({
      system:
        "Você classifica transações financeiras brasileiras nas categorias exatas fornecidas. Responda APENAS JSON válido no formato {\"results\":[{\"id\":\"...\",\"categoryName\":\"...\",\"confidence\":0.0}]}. Use somente os nomes exatos de categorias da lista (sem o sufixo entre parênteses). Se tiver pouca certeza, use confidence < 0.6.",
      prompt: JSON.stringify(payload),
      json: true,
      temperature: 0.1,
    });

    const parsed = parseModelJson(rawText, CategorizeResponseSchema);
    let categorized = 0;
    let skipped = 0;

    for (const item of parsed.results) {
      if (item.confidence < 0.6) {
        skipped += 1;
        continue;
      }
      const catId = categoryMap.get(item.categoryName.trim().toLowerCase());
      if (!catId) {
        skipped += 1;
        continue;
      }

      const { error: upErr } = await supabase
        .from("transactions")
        .update({ category_id: catId })
        .eq("id", item.id)
        .eq("user_id", user.id)
        .eq("user_edited", false);

      if (!upErr) {
        categorized += 1;
      } else {
        skipped += 1;
      }
    }

    return NextResponse.json({ categorized, skipped });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao categorizar com IA.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
