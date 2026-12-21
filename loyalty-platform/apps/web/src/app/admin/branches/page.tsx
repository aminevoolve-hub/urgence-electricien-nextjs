import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, PageHeader, Table, Td } from "@/components/ui";
import { formatMad, formatNumber } from "@/lib/loyalty";
import { isoDaysAgo } from "@/lib/range";

export const metadata = { title: "Succursales" };

export default async function BranchesPage() {
  const ctx = await requireStaff("branches.manage");
  const db = await createClient();
  const from = isoDaysAgo(30);
  const [{ data: branches }, { data: staff }, { data: summary }] = await Promise.all([
    db.from("branches").select("id, code, name, city, phone, is_active, manager_user_id").eq("organization_id", ctx.organization.id).order("code"),
    db.from("memberships").select("user_id, role, branch_id, is_active, profiles(full_name)").eq("organization_id", ctx.organization.id)
      .returns<{ user_id: string; role: string; branch_id: string | null; is_active: boolean; profiles: { full_name: string | null } | null }[]>(),
    db.rpc("dashboard_summary", { p_org: ctx.organization.id, p_from: from, p_to: isoDaysAgo(0) }),
  ]);
  const stats = new Map(((summary as { branches: { branch_id: string; transactions: number; sales_mad: number; unique_customers: number }[] } | null)?.branches ?? []).map((b) => [b.branch_id, b]));
  const name = (uid: string | null) => staff?.find((s) => s.user_id === uid)?.profiles?.full_name ?? "—";

  return (
    <>
      <PageHeader title="Succursales" subtitle="Statistiques des 30 derniers jours" actions={<Link href="/admin/branches/new"><Button>Ajouter une succursale</Button></Link>} />
      <Table head={["Code", "Succursale", "Manager", "Caissiers", "Transactions", "Ventes", "Clients", ""]}>
        {(branches ?? []).map((b) => {
          const s = stats.get(b.id);
          const cashiers = staff?.filter((m) => m.branch_id === b.id && m.role === "cashier" && m.is_active).length ?? 0;
          return (
            <tr key={b.id}>
              <Td className="font-mono text-xs">{b.code}</Td>
              <Td><div className="font-medium">{b.name}</div><div className="text-xs text-muted">{b.city} · {b.phone}</div></Td>
              <Td>{name(b.manager_user_id)}</Td>
              <Td className="tabular">{cashiers}</Td>
              <Td className="tabular">{formatNumber(s?.transactions)}</Td>
              <Td className="tabular">{formatMad(s?.sales_mad)}</Td>
              <Td className="tabular">{formatNumber(s?.unique_customers)}</Td>
              <Td>{!b.is_active && <Badge tone="danger">inactive</Badge>} <Link href={`/admin/branches/${b.id}`} className="text-sm underline">Modifier</Link></Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
