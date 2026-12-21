import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { processDeletion } from "../actions";
import { Badge, Button, Card, Input, PageHeader, Table, Td } from "@/components/ui";
import { formatMad, formatNumber } from "@/lib/loyalty";

export const metadata = { title: "Clients" };

type Row = { id: string; full_name: string; member_code: string; phone: string | null; email: string | null; status: string; created_at: string; marketing_consent: boolean;
  loyalty_accounts: { points_balance: number; lifetime_spend_mad: number; visits_count: number; last_activity_at: string | null } | null };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const ctx = await requireStaff("customers.manage");
  const { q, status } = await searchParams;
  const db = await createClient();
  let query = db.from("customers")
    .select("id, full_name, member_code, phone, email, status, created_at, marketing_consent, loyalty_accounts(points_balance, lifetime_spend_mad, visits_count, last_activity_at)", { count: "exact" })
    .eq("organization_id", ctx.organization.id).neq("status", "deleted");
  const term = (q ?? "").trim().replace(/[%,()]/g, "");
  if (term) {
    const digits = term.replace(/\D/g, "");
    const phone = digits.startsWith("0") ? "+212" + digits.slice(1) : digits ? "+" + digits : "";
    query = query.or([`full_name.ilike.%${term}%`, `email.ilike.%${term}%`, `member_code.ilike.%${term.toUpperCase()}%`, ...(digits.length >= 6 ? [`phone.ilike.%${phone.slice(-9)}%`] : [])].join(","));
  }
  if (status === "suspended") query = query.eq("status", "suspended");
  const [{ data, count }, { data: deletions }] = await Promise.all([
    query.order("created_at", { ascending: false }).limit(100).returns<Row[]>(),
    db.from("account_deletion_requests").select("id, reason, requested_at, customers(full_name, member_code)").eq("organization_id", ctx.organization.id).eq("status", "pending")
      .returns<{ id: string; reason: string | null; requested_at: string; customers: { full_name: string; member_code: string } | null }[]>(),
  ]);

  return (
    <>
      <PageHeader title="Clients" subtitle={`${count ?? 0} clients${term ? ` correspondant à « ${term} »` : ""}`}
        actions={<a href="/api/admin/export?type=customers"><Button variant="secondary">Exporter CSV</Button></a>} />
      {deletions && deletions.length > 0 && (
        <Card title={`Demandes de suppression (${deletions.length})`} className="mb-6 border-warning/40">
          <ul className="divide-y divide-line text-sm">
            {deletions.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span><b>{d.customers?.full_name}</b> · {d.customers?.member_code} · {new Date(d.requested_at).toLocaleDateString("fr-MA")}{d.reason ? ` — « ${d.reason} »` : ""}</span>
                <span className="flex gap-2">
                  <form action={processDeletion}><input type="hidden" name="request_id" value={d.id} /><input type="hidden" name="approve" value="true" /><Button size="sm" variant="danger">Anonymiser le compte</Button></form>
                  <form action={processDeletion}><input type="hidden" name="request_id" value={d.id} /><input type="hidden" name="approve" value="false" /><Button size="sm" variant="secondary">Rejeter</Button></form>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">L&apos;anonymisation supprime les données personnelles et l&apos;accès; l&apos;historique comptable est conservé sans données identifiantes.</p>
        </Card>
      )}
      <form className="mb-4 flex gap-2">
        <Input name="q" defaultValue={q} placeholder="Nom, e-mail, téléphone ou code membre" className="max-w-md" />
        <Button type="submit" variant="secondary">Rechercher</Button>
        <Link href={status === "suspended" ? "/admin/customers" : "/admin/customers?status=suspended"} className="self-center text-sm text-muted underline">{status === "suspended" ? "Tous" : "Suspendus"}</Link>
      </form>
      <Table head={["Client", "Contact", "Points", "Dépenses", "Visites", "Dernière visite", "Statut"]} empty="Aucun client">
        {(data ?? []).map((c) => (
          <tr key={c.id} className="hover:bg-black/[.02]">
            <Td><Link href={`/admin/customers/${c.id}`} className="font-medium hover:underline">{c.full_name}</Link><div className="text-xs text-muted">{c.member_code}</div></Td>
            <Td className="text-xs">{c.phone}<br /><span className="text-muted">{c.email}</span></Td>
            <Td className="font-semibold tabular">{formatNumber(c.loyalty_accounts?.points_balance)}</Td>
            <Td className="tabular">{formatMad(c.loyalty_accounts?.lifetime_spend_mad)}</Td>
            <Td className="tabular">{formatNumber(c.loyalty_accounts?.visits_count)}</Td>
            <Td className="text-xs">{c.loyalty_accounts?.last_activity_at ? new Date(c.loyalty_accounts.last_activity_at).toLocaleDateString("fr-MA") : "—"}</Td>
            <Td>{c.status === "active" ? <Badge tone="success">actif</Badge> : <Badge tone="danger">suspendu</Badge>}{c.marketing_consent && <span className="ms-1"><Badge>marketing</Badge></span>}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
