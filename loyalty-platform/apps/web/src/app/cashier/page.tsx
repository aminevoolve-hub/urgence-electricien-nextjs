import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Terminal } from "@/components/cashier/terminal";

export const metadata = { title: "Caisse" };

export default async function CashierPage() {
  const ctx = await requireStaff("transactions.earn");
  const db = await createClient();
  const [{ data: s }, { data: branches }] = await Promise.all([
    db.from("organization_settings").select("earn_mode, mad_per_point, points_per_step, min_purchase_mad, max_points_per_txn").eq("organization_id", ctx.organization.id).single(),
    ctx.isOrgAdmin ? db.from("branches").select("id, name").eq("organization_id", ctx.organization.id).eq("is_active", true).order("name") : Promise.resolve({ data: null }),
  ]);
  return (
    <Terminal
      rule={{ earnMode: s?.earn_mode === "visit" ? "visit" : "spend", madPerPoint: Number(s?.mad_per_point ?? 10), pointsPerStep: s?.points_per_step ?? 1, minPurchaseMad: Number(s?.min_purchase_mad ?? 0), maxPointsPerTxn: s?.max_points_per_txn ?? undefined }}
      branches={ctx.isOrgAdmin ? (branches ?? []) : null}
      fixedBranch={ctx.branch?.name ?? null}
    />
  );
}
