import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isPluggyConfigured } from "@/lib/pluggy";
import { syncPluggyForUser } from "@/lib/pluggy-sync";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isPluggyConfigured()) {
    return NextResponse.json(
      { error: "Credenciais PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET não configuradas." },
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

  let pluggyItemId: string | undefined;
  try {
    const body = (await request.json().catch(() => ({}))) as { pluggyItemId?: string };
    if (typeof body.pluggyItemId === "string" && body.pluggyItemId.trim()) {
      pluggyItemId = body.pluggyItemId.trim();
    }
  } catch {
    // optional body
  }

  try {
    const result = await syncPluggyForUser(supabase, user.id, pluggyItemId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao sincronizar Open Finance.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
