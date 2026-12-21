import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseRange } from "@/lib/range";
import { formatMad, formatNumber } from "@/lib/loyalty";
import { Button, Card, Input, PageHeader, Select, Table, Td, cx } from "@/components/ui";
import { BarChart } from "@/components/bar-chart";

export const metadata = { title: "Rapports" };
type Point = { bucket_start: string; transactions: number; sales_mad: number; points_issued: number; points_redeemed: number; redemptions: number; new_customers: number; unique_customers: number };
type Pop = { reward_id: string; name: string; points_cost: number; redemptions: number; points_spent: number; unique_customers: number };
type BranchRow = { branch_id: string; name: string; transactions: number; sales_mad: number; points_issued: number; unique_customers: number };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requireStaff("reports.view");
  const sp = await searchParams;
  const range = parseRange(sp);
  const bucket = ["day", "week", "month"].includes(sp.bucket) ? sp.bucket : "day";
  const branch = ctx.isOrgAdmin ? sp.branch || null : null;
  const args = { p_org: ctx.organization.id, p_from: range.from.toISOString(), p_to: range.to.toISOString(), p_branch: branch };
  const db = await createClient();
  const [{ data: series }, { data: pop }, { data: summary }, { data: branches }] = await Promise.all([
    db.rpc("report_timeseries", { ...args, p_bucket: bucket }),
    db.rpc("report_reward_popularity", args),
    db.rpc("dashboard_summary", { p_org: ctx.organization.id, p_from: args.p_from, p_to: args.p_to }),
    db.from("branches").select("id, name").eq("organization_id", ctx.organization.id).order("name"),
  ]);
  const rows = (series ?? []) as Point[];
  const total = (k: keyof Point) => rows.reduce((s, r) => s + Number(r[k]), 0);
  const exportQs = (type: string) => `/api/admin/export?${new URLSearchParams({ type, bucket, branch: branch ?? "", from: range.from.toISOString().slice(0, 10), to: new Date(range.to.getTime() - 1).toISOString().slice(0, 10) })}`;

  return (
    <>
      <PageHeader title="Rapports" subtitle={range.label} actions={<>
        <a href={exportQs("timeseries")}><Button variant="secondary">CSV période</Button></a>
        <a href={exportQs("branches")}><Button variant="secondary">CSV succursales</Button></a>
        <a href={exportQs("rewards")}><Button variant="secondary">CSV récompenses</Button></a>
      </>} />
      <form className="mb-6 flex flex-wrap items-end gap-3 text-sm">
        <div className="flex gap-1 rounded-xl border border-line bg-surface p-1">
          {[["day", "Jour"], ["week", "Semaine"], ["month", "Mois"]].map(([k, l]) => (
            <Link key={k} href={{ query: { ...sp, bucket: k } }} className={cx("rounded-lg px-3 py-1", bucket === k ? "bg-brand text-white" : "text-muted")}>{l}</Link>
          ))}
        </div>
        <Input type="date" name="from" defaultValue={range.from.toISOString().slice(0, 10)} className="w-40" />
        <Input type="date" name="to" defaultValue={new Date(range.to.getTime() - 1).toISOString().slice(0, 10)} className="w-40" />
        <input type="hidden" name="bucket" value={bucket} />
        {ctx.isOrgAdmin && (
          <Select name="branch" defaultValue={branch ?? ""} className="w-48">
            <option value="">Toutes les succursales</option>
            {(branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        )}
        <Button type="submit" variant="secondary">Appliquer</Button>
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Transactions"><BarChart label="Transactions" data={rows.map((r) => ({ x: r.bucket_start, y: Number(r.transactions) }))} /></Card>
        <Card title="Croissance clients (inscriptions)"><BarChart label="Nouveaux clients" data={rows.map((r) => ({ x: r.bucket_start, y: Number(r.new_customers) }))} /></Card>
      </div>

      <h2 className="mt-8 mb-3 text-xl font-semibold">Détail par période</h2>
      <Table head={["Période", "Transactions", "Ventes", "Points émis", "Points utilisés", "Récompenses", "Nouveaux clients", "Clients actifs"]}>
        {rows.map((r) => (
          <tr key={r.bucket_start}>
            <Td className="tabular">{r.bucket_start}</Td><Td className="tabular">{formatNumber(r.transactions)}</Td><Td className="tabular">{formatMad(r.sales_mad)}</Td>
            <Td className="tabular">{formatNumber(r.points_issued)}</Td><Td className="tabular">{formatNumber(r.points_redeemed)}</Td><Td className="tabular">{formatNumber(r.redemptions)}</Td>
            <Td className="tabular">{formatNumber(r.new_customers)}</Td><Td className="tabular">{formatNumber(r.unique_customers)}</Td>
          </tr>
        ))}
        <tr className="bg-black/[.02] font-semibold">
          <Td>Total</Td><Td className="tabular">{formatNumber(total("transactions"))}</Td><Td className="tabular">{formatMad(total("sales_mad"))}</Td>
          <Td className="tabular">{formatNumber(total("points_issued"))}</Td><Td className="tabular">{formatNumber(total("points_redeemed"))}</Td>
          <Td className="tabular">{formatNumber(total("redemptions"))}</Td><Td className="tabular">{formatNumber(total("new_customers"))}</Td><Td />
        </tr>
      </Table>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-3 text-xl font-semibold">Comparaison des succursales</h2>
          <Table head={["Succursale", "Transactions", "Ventes", "Clients"]}>
            {((summary as { branches: BranchRow[] } | null)?.branches ?? []).map((b) => (
              <tr key={b.branch_id}><Td>{b.name}</Td><Td className="tabular">{formatNumber(b.transactions)}</Td><Td className="tabular">{formatMad(b.sales_mad)}</Td><Td className="tabular">{formatNumber(b.unique_customers)}</Td></tr>
            ))}
          </Table>
        </div>
        <div>
          <h2 className="mb-3 text-xl font-semibold">Popularité des récompenses</h2>
          <Table head={["Récompense", "Coût", "Utilisations", "Clients"]}>
            {((pop ?? []) as Pop[]).map((r) => (
              <tr key={r.reward_id}><Td>{r.name}</Td><Td className="tabular">{r.points_cost}</Td><Td className="tabular font-semibold">{formatNumber(r.redemptions)}</Td><Td className="tabular">{formatNumber(r.unique_customers)}</Td></tr>
            ))}
          </Table>
        </div>
      </div>
    </>
  );
}
