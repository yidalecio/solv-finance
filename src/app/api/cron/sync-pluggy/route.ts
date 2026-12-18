import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isPluggyConfigured } from "@/lib/pluggy";
import { syncPluggyForUser } from "@/lib/pluggy-sync";

export const maxDuration = 60;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!isPluggyConfigured()) {
    return NextResponse.json({ ok: true, skipped: "Pluggy não configurado" });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({
      ok: true,
      skipped: "SUPABASE_SERVICE_ROLE_KEY não configurada para cron em lote",
    });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: items, error } = await admin.from("pluggy_items").select("user_id");
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const uniqueUserIds = Array.from(new Set((items ?? []).map((i) => i.user_id as string)));
  let totalSynced = 0;

  for (const uid of uniqueUserIds) {
    try {
      const res = await syncPluggyForUser(admin, uid);
      totalSynced += res.importedTransactions;
    } catch {
      // Continua para os demais usuários se um item expirar consentimento
    }
  }

  return NextResponse.json({
    ok: true,
    usersProcessed: uniqueUserIds.length,
    importedTransactions: totalSynced,
  });
}
