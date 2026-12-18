import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createPluggyConnectToken, isPluggyConfigured } from "@/lib/pluggy";

export async function POST() {
  if (!isPluggyConfigured()) {
    return NextResponse.json(
      { error: "Credenciais PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET não configuradas no servidor." },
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
    return NextResponse.json({ error: "Faça login para conectar um banco." }, { status: 401 });
  }

  try {
    const accessToken = await createPluggyConnectToken(user.id);
    return NextResponse.json({ accessToken });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao gerar Connect Token da Pluggy.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
