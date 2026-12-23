import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  generateGemini,
  isGeminiConfigured,
  parseModelJson,
  scrubPII,
} from "@/lib/ai/gemini";

export const maxDuration = 30;

const ParseRequestSchema = z.object({
  text: z.string().trim().min(2).max(500),
});

const ParsedEntrySchema = z.object({
  type: z.enum(["expense", "income", "goal_deposit"]),
  amount: z.number().positive(),
  description: z.string().min(1),
  accountName: z.string().nullable().optional(),
  categoryName: z.string().nullable().optional(),
  installments: z.number().int().min(1).max(36).optional(),
  scope: z.enum(["personal", "shared"]).optional(),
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
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsedReq = ParseRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json({ error: "Texto inválido." }, { status: 400 });
  }

  const [accRes, catRes] = await Promise.all([
    supabase.from("accounts").select("name").eq("user_id", user.id),
    supabase.from("categories").select("name").eq("user_id", user.id),
  ]);

  const accountNames = (accRes.data ?? []).map((a) => String(a.name));
  const categoryNames = (catRes.data ?? []).map((c) => String(c.name));

  try {
    const rawText = await generateGemini({
      system:
        'Extraia os campos de um lançamento financeiro em PT-BR e responda APENAS JSON válido: {"type":"expense|income|goal_deposit","amount":0,"description":"...","accountName":"...|null","categoryName":"...|null","installments":1,"scope":"personal|shared"}.',
      prompt: JSON.stringify({
        text: scrubPII(parsedReq.data.text),
        availableAccounts: accountNames,
        availableCategories: categoryNames,
      }),
      json: true,
      temperature: 0.1,
    });

    const result = parseModelJson(rawText, ParsedEntrySchema);
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao interpretar lançamento.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
