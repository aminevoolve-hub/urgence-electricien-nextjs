import { NextResponse, type NextRequest } from "next/server";
import { staffOrNull } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";
import { parseRange } from "@/lib/range";

const PERM: Record<string, string> = { transactions: "transactions.view", customers: "customers.manage", timeseries: "reports.view", branches: "reports.view", rewards: "reports.view" };

export async function GET(req: NextRequest) {
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const type = sp.type ?? "";
  if (!PERM[type]) return NextResponse.json({ error: "unknown export" }, { status: 400 });
  const ctx = await staffOrNull(PERM[type]);
  if (!ctx) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const range = parseRange(sp, "30d");
  const branch = ctx.isOrgAdmin ? sp.branch || null : null;
  const db = await createClient();
  const org = ctx.organization.id;
  let rows: Record<string, unknown>[] = [];

  if (type === "transactions") {
    let q = db.from("loyalty_transactions")
      .select("id, created_at, type, status, amount_mad, points, base_points, multiplier, external_ref, source, note, reversal_reason, customers(member_code, full_name), branches(code, name), profiles!loyalty_transactions_cashier_user_id_fkey(full_name)")
      .eq("organization_id", org).gte("created_at", range.from.toISOString()).lt("created_at", range.to.toISOString())
      .order("created_at").limit(50_000);
    if (branch) q = q.eq("branch_id", branch);
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    rows = (data ?? []).map((r) => {
      const x = r as unknown as Record<string, { [k: string]: string } | null> & Record<string, unknown>;
      const c = x.customers as { member_code: string; full_name: string } | null;
      const b = x.branches as { code: string; name: string } | null;
      const p = x.profiles as { full_name: string } | null;
      return { id: r.id, created_at: r.created_at, type: r.type, status: r.status, amount_mad: r.amount_mad, points: r.points, base_points: r.base_points, multiplier: r.multiplier,
        member_code: c?.member_code, customer: c?.full_name, branch_code: b?.code, branch: b?.name, cashier: p?.full_name, external_ref: r.external_ref, source: r.source, note: r.note, reversal_reason: r.reversal_reason };
    });
  } else if (type === "customers") {
    const { data, error } = await db.from("customers")
      .select("member_code, full_name, phone, email, status, locale, marketing_consent, created_at, loyalty_accounts(points_balance, lifetime_earned, lifetime_redeemed, lifetime_spend_mad, visits_count, last_activity_at)")
      .eq("organization_id", org).neq("status", "deleted").order("created_at").limit(100_000);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    rows = (data ?? []).map(({ loyalty_accounts, ...c }) => ({ ...c, ...((loyalty_accounts as unknown as Record<string, unknown>) ?? {}) }));
  } else if (type === "timeseries") {
    const bucket = ["day", "week", "month"].includes(sp.bucket) ? sp.bucket : "day";
    const { data, error } = await db.rpc("report_timeseries", { p_org: org, p_from: range.from.toISOString(), p_to: range.to.toISOString(), p_bucket: bucket, p_branch: branch });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    rows = data ?? [];
  } else if (type === "branches") {
    const { data, error } = await db.rpc("dashboard_summary", { p_org: org, p_from: range.from.toISOString(), p_to: range.to.toISOString() });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    rows = (data as { branches: Record<string, unknown>[] }).branches;
  } else if (type === "rewards") {
    const { data, error } = await db.rpc("report_reward_popularity", { p_org: org, p_from: range.from.toISOString(), p_to: range.to.toISOString(), p_branch: branch });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    rows = data ?? [];
  }

  const filename = `${ctx.organization.slug}-${type}-${range.from.toISOString().slice(0, 10)}.csv`;
  return new NextResponse(toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" },
  });
}
