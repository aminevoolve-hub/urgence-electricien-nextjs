import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseRange } from "@/lib/range";
import { formatMad, formatNumber } from "@/lib/loyalty";
import { Card, PageHeader, Stat, Table, Td } from "@/components/ui";
import { BarChart } from "@/components/bar-chart";
import { RangePicker } from "@/components/range-picker";

export const metadata = { title: "Tableau de bord" };

type Summary = {
  total_customers: number; new_customers: number; active_customers_30d: number; transactions: number; redemptions: number;
  sales_mad: number; avg_basket_mad: number; points_issued: number; points_redeemed: number; points_outstanding: number;
  active_rewards: number; unique_visitors: number; repeat_visitors: number; returning_customers: number; repeat_rate: number;
  branches: { branch_id: string; name: string; transactions: number; sales_mad: number; points_issued: number; unique_customers: number }[];
};
type Point = { bucket_start: string; transactions: number; sales_mad: number; new_customers: number };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requireStaff("reports.view");
  const range = parseRange(await searchParams);
  const db = await createClient();
  const [{ data: s, error }, { data: series }] = await Promise.all([
    db.rpc("dashboard_summary", { p_org: ctx.organization.id, p_from: range.from.toISOString(), p_to: range.to.toISOString() }),
    db.rpc("report_timeseries", { p_org: ctx.organization.id, p_from: range.from.toISOString(), p_to: range.to.toISOString(), p_bucket: range.key === "365d" ? "month" : "day" }),
  ]);
  if (error || !s) throw new Error(error?.message ?? "dashboard unavailable");
  const d = s as Summary;
  const pts = (series ?? []) as Point[];
  const pct = (n: number) => `${(n * 100).toFixed(1)} %`;

  return (
    <>
      <PageHeader title="Tableau de bord" subtitle={`${ctx.branch ? ctx.branch.name : "Toutes les succursales"} · ${range.label}`}
        actions={<RangePicker current={range.key} base="/admin" />} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Clients inscrits" value={formatNumber(d.total_customers)} sub={`+${formatNumber(d.new_customers)} sur la période`} />
        <Stat label="Transactions" value={formatNumber(d.transactions)} sub={`${formatNumber(d.redemptions)} récompenses utilisées`} />
        <Stat label="Ventes fidélité" value={formatMad(d.sales_mad)} sub={`Panier moyen ${formatMad(d.avg_basket_mad)}`} />
        <Stat label="Récompenses actives" value={formatNumber(d.active_rewards)} />
        <Stat label="Points émis" value={formatNumber(d.points_issued)} />
        <Stat label="Points utilisés" value={formatNumber(d.points_redeemed)} sub={`Taux d'utilisation ${d.points_issued ? pct(d.points_redeemed / d.points_issued) : "—"}`} />
        <Stat label="Points en circulation" value={formatNumber(d.points_outstanding)} sub="Passif fidélité total" />
        <Stat label="Clients actifs (30 j)" value={formatNumber(d.active_customers_30d)} sub={d.total_customers ? `${pct(d.active_customers_30d / d.total_customers)} de la base` : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Ventes attribuées à la fidélité" className="lg:col-span-2">
          <BarChart label="Ventes par période" data={pts.map((p) => ({ x: p.bucket_start, y: Number(p.sales_mad) }))} format={(n) => formatMad(n)} />
        </Card>
        <Card title="Rétention">
          <dl className="flex flex-col gap-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Visiteurs uniques</dt><dd className="font-semibold tabular">{formatNumber(d.unique_visitors)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Revenus ≥ 2 fois</dt><dd className="font-semibold tabular">{formatNumber(d.repeat_visitors)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Taux de réachat</dt><dd className="font-semibold tabular">{pct(Number(d.repeat_rate))}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Clients fidèles revenus</dt><dd className="font-semibold tabular">{formatNumber(d.returning_customers)}</dd></div>
            <p className="text-xs text-muted">« Clients fidèles revenus » : clients ayant acheté sur la période ET avant celle-ci.</p>
          </dl>
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-xl font-semibold">Succursales les plus actives</h2>
      <Table head={["#", "Succursale", "Transactions", "Ventes", "Points émis", "Clients uniques"]}>
        {d.branches.map((b, i) => (
          <tr key={b.branch_id}>
            <Td className="text-muted">{i + 1}</Td><Td className="font-medium">{b.name}</Td>
            <Td className="tabular">{formatNumber(b.transactions)}</Td><Td className="tabular">{formatMad(b.sales_mad)}</Td>
            <Td className="tabular">{formatNumber(b.points_issued)}</Td><Td className="tabular">{formatNumber(b.unique_customers)}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
