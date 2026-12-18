import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isPluggyConfigured } from "@/lib/pluggy";
import { syncPluggyForUser } from "@/lib/pluggy-sync";

export const maxDuration = 60;

const createItemSchema = z.object({
  pluggyItemId: z.string().trim().min(4).max(120),
  connectorName: z.string().trim().min(1).max(80).optional(),
  autoSync: z.boolean().optional(),
});

const deleteItemSchema = z.object({
  id: z.string().uuid(),
});

export async function GET() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ items: [], configured: isPluggyConfigured() });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("pluggy_items")
    .select("id, pluggy_item_id, connector_name, status, last_synced_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    items: data ?? [],
    configured: isPluggyConfigured(),
  });
}

export async function POST(request: Request) {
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

  const parsed = createItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Item ID inválido." }, { status: 400 });
  }

  const { pluggyItemId, connectorName, autoSync = true } = parsed.data;

  const { error: upsertErr } = await supabase.from("pluggy_items").upsert(
    {
      user_id: user.id,
      pluggy_item_id: pluggyItemId,
      connector_name: connectorName || "Open Finance",
      status: "UPDATED",
    },
    { onConflict: "pluggy_item_id" }
  );

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  if (autoSync && isPluggyConfigured()) {
    try {
      const syncResult = await syncPluggyForUser(supabase, user.id, pluggyItemId);
      return NextResponse.json({ ok: true, syncResult });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao sincronizar.";
      return NextResponse.json({ ok: true, syncWarning: msg });
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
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

  const parsed = deleteItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }

  const { error } = await supabase
    .from("pluggy_items")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
