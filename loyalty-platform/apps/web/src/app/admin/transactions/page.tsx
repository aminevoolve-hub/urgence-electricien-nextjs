import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseRange } from "@/lib/range";
import { Button, Input, PageHeader, Select } from "@/components/ui";
import { TransactionsTable, TXN_SELECT, type TxnRow } from "@/components/transactions-table";

export const metadata = { title: "Transactions" };
const PAGE = 50;

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requireStaff("transactions.view");
  const sp = await searchParams;
  const range = parseRange(sp, "7d");
  const page = Math.max(0, Number(sp.page ?? 0) || 0);
  const db = await createClient();
  const { data: branches } = await db.from("branches").select("id, name").eq("organization_id", ctx.organization.id).order("name");

  let q = db.from("loyalty_transactions").select(TXN_SELECT, { count: "exact" })
    .eq("organization_id", ctx.organization.id)
    .gte("created_at", range.from.toISOString()).lt("created_at", range.to.toISOString());
  if (sp.branch) q = q.eq("branch_id", sp.branch);
  if (sp.type) q = q.eq("type", sp.type);
  const { data, count } = await q.order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1).returns<TxnRow[]>();
  const qs = (p: number) => new URLSearchParams({ ...sp, page: String(p) }).toString();

  return (
    <>
      <PageHeader title="Transactions" subtitle={`${count ?? 0} transactions · ${range.label}`}
        actions={<a href={`/api/admin/export?type=transactions&${new URLSearchParams({ from: range.from.toISOString().slice(0, 10), to: new Date(range.to.getTime() - 1).toISOString().slice(0, 10), branch: sp.branch ?? "" })}`}><Button variant="secondary">Exporter CSV</Button></a>} />
      <form className="mb-4 flex flex-wrap items-end gap-3 text-sm">
        <Select name="branch" defaultValue={sp.branch ?? ""} className="w-48">
          <option value="">Toutes les succursales</option>
          {(branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Select name="type" defaultValue={sp.type ?? ""} className="w-40">
          <option value="">Tous les types</option>
          {["earn", "redeem", "adjustment", "reversal", "expiry", "bonus"].map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
        <Input type="date" name="from" defaultValue={range.from.toISOString().slice(0, 10)} className="w-40" />
        <Input type="date" name="to" defaultValue={new Date(range.to.getTime() - 1).toISOString().slice(0, 10)} className="w-40" />
        <Button type="submit" variant="secondary">Filtrer</Button>
      </form>
      <TransactionsTable rows={data ?? []} canReverse={ctx.permissions.has("transactions.reverse")} tz={ctx.organization.timezone} />
      <div className="mt-4 flex justify-between text-sm">
        {page > 0 ? <Link href={`?${qs(page - 1)}`}>← Précédent</Link> : <span />}
        {(count ?? 0) > (page + 1) * PAGE && <Link href={`?${qs(page + 1)}`}>Suivant →</Link>}
      </div>
    </>
  );
}
