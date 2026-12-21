import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchPendingNotifications } from "@/lib/push";
import { serverEnv } from "@/lib/env";

/** Background jobs. Call with "Authorization: Bearer $CRON_SECRET" (Vercel Cron does this automatically). */
export async function GET(req: NextRequest) {
  const secret = serverEnv.cronSecret();
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const job = req.nextUrl.searchParams.get("job") ?? "all";
  const db = createAdminClient();
  const out: Record<string, unknown> = {};
  if (job === "expire" || job === "all") out.expired_accounts = (await db.rpc("expire_points")).data;
  if (job === "campaigns" || job === "all") out.campaigns_launched = (await db.rpc("launch_due_campaigns")).data;
  if (job === "dispatch" || job === "campaigns" || job === "all") out.push = await dispatchPendingNotifications(1000);
  return NextResponse.json({ ok: true, ...out });
}
