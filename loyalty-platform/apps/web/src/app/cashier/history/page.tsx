import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { isoDaysAgo } from "@/lib/range";
import { TransactionsTable, type TxnRow } from "@/components/transactions-table";

export const metadata = { title: "Historique" };

type Row = Omit<TxnRow, "customers" | "branches" | "profiles"> & { customer_name: string; member_code: string; branch_name: string | null; cashier_name: string | null };

export default async function HistoryPage() {
  const ctx = await requireStaff("transactions.view");
  const db = await createClient();
  // Scoped server-side: cashiers/managers get their own branch only.
  const { data, error } = await db.rpc("staff_recent_transactions", { p_org: ctx.organization.id, p_since: isoDaysAgo(2), p_limit: 200 });
  if (error) throw new Error(error.message);
  const rows: TxnRow[] = ((data ?? []) as Row[]).map((r) => ({
    ...r,
    customers: { full_name: r.customer_name, member_code: r.member_code },
    branches: r.branch_name ? { name: r.branch_name } : null,
    profiles: { full_name: r.cashier_name },
  }));
  return (
    <>
      <PageHeader title="Historique" subtitle={`${ctx.branch?.name ?? "Toutes les succursales"} · dernières 48 h`} />
      <TransactionsTable rows={rows} canReverse={ctx.permissions.has("transactions.reverse")} tz={ctx.organization.timezone} />
    </>
  );
}
