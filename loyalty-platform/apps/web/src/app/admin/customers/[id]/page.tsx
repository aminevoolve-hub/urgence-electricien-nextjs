import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { adjustPoints, setCustomerStatus } from "../../actions";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, Input, PageHeader, Select, Stat } from "@/components/ui";
import { TransactionsTable, TXN_SELECT, type TxnRow } from "@/components/transactions-table";
import { formatMad, formatNumber } from "@/lib/loyalty";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("customers.manage");
  const { id } = await params;
  const db = await createClient();
  const { data: c } = await db.from("customers").select("*, loyalty_accounts(*), branches!customers_organization_id_preferred_branch_id_fkey(name)").eq("id", id).eq("organization_id", ctx.organization.id).maybeSingle();
  if (!c) notFound();
  const acc = c.loyalty_accounts as { points_balance: number; lifetime_earned: number; lifetime_redeemed: number; lifetime_spend_mad: number; visits_count: number } | null;
  const { data: txns } = await db.from("loyalty_transactions").select(TXN_SELECT).eq("customer_id", id).order("created_at", { ascending: false }).limit(100).returns<TxnRow[]>();

  return (
    <>
      <PageHeader title={c.full_name} subtitle={<>{c.member_code} · inscrit le {new Date(c.created_at).toLocaleDateString("fr-MA")} · {c.status === "active" ? <Badge tone="success">actif</Badge> : <Badge tone="danger">{c.status}</Badge>}</>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Solde" value={formatNumber(acc?.points_balance)} sub="points" />
        <Stat label="Points gagnés" value={formatNumber(acc?.lifetime_earned)} />
        <Stat label="Points utilisés" value={formatNumber(acc?.lifetime_redeemed)} />
        <Stat label="Dépenses" value={formatMad(acc?.lifetime_spend_mad)} sub={`${formatNumber(acc?.visits_count)} visites`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Profil">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">Téléphone</dt><dd>{c.phone ?? "—"}</dd>
            <dt className="text-muted">E-mail</dt><dd className="break-all">{c.email ?? "—"}</dd>
            <dt className="text-muted">Langue</dt><dd>{c.locale}</dd>
            <dt className="text-muted">Succursale</dt><dd>{(c.branches as { name: string } | null)?.name ?? "—"}</dd>
            <dt className="text-muted">Marketing</dt><dd>{c.marketing_consent ? `Oui (${new Date(c.marketing_consent_at).toLocaleDateString("fr-MA")})` : "Non"}</dd>
            <dt className="text-muted">Notifications</dt><dd>{[c.notify_points && "points", c.notify_rewards && "récompenses", c.notify_offers && "offres"].filter(Boolean).join(", ") || "aucune"}</dd>
            {c.status_reason && <><dt className="text-muted">Motif</dt><dd>{c.status_reason}</dd></>}
          </dl>
        </Card>
        {ctx.permissions.has("points.adjust") && (
          <Card title="Corriger les points">
            <ActionForm action={adjustPoints} submitLabel="Appliquer la correction">
              <input type="hidden" name="customer_id" value={c.id} />
              <input type="hidden" name="key" value={randomUUID()} />
              <Field label="Points (+ ou −)"><Input name="delta" type="number" required step={1} /></Field>
              <Field label="Motif (journal d'audit)"><Input name="reason" required minLength={5} /></Field>
            </ActionForm>
          </Card>
        )}
        <Card title="Statut du compte">
          <ActionForm action={setCustomerStatus} submitLabel="Mettre à jour" variant={c.status === "active" ? "danger" : "primary"}>
            <input type="hidden" name="customer_id" value={c.id} />
            <Field label="Statut">
              <Select name="status" defaultValue={c.status === "active" ? "suspended" : "active"}>
                <option value="suspended">Suspendre</option><option value="active">Réactiver</option>
              </Select>
            </Field>
            <Field label="Motif"><Input name="reason" /></Field>
          </ActionForm>
        </Card>
      </div>
      <h2 className="mt-8 mb-3 text-xl font-semibold">Historique</h2>
      <TransactionsTable rows={txns ?? []} canReverse={ctx.permissions.has("transactions.reverse")} tz={ctx.organization.timezone} />
    </>
  );
}
