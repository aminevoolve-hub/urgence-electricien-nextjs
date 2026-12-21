import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { cancelCampaign, launchCampaign, saveCampaign } from "../actions";
import { ActionForm } from "@/components/action-form";
import { I18nFields } from "@/components/i18n-fields";
import { Badge, Button, Card, Field, Input, PageHeader, Select, Table, Td } from "@/components/ui";
import { formatMad, formatNumber } from "@/lib/loyalty";

export const metadata = { title: "Campagnes" };
type Perf = { campaign_id: string; name: string; status: string; sent_at: string | null; recipients: number; push_sent: number; push_failed: number; opened: number; open_rate: number; converted_customers: number; conversion_rate: number; attributed_sales_mad: number };

export default async function CampaignsPage() {
  const ctx = await requireStaff("campaigns.manage");
  const db = await createClient();
  const [{ data: perf }, { data: branches }, { data: promos }, { data: consenting }] = await Promise.all([
    db.rpc("campaign_performance", { p_org: ctx.organization.id }),
    db.from("branches").select("id, name").eq("organization_id", ctx.organization.id).order("name"),
    db.from("promotions").select("id, name").eq("organization_id", ctx.organization.id).eq("is_active", true),
    db.rpc("campaign_audience_size", { p_org: ctx.organization.id, p_audience: { type: "all" } }),
  ]);
  const rows = (perf ?? []) as Perf[];
  const pct = (n: number) => `${(Number(n) * 100).toFixed(1)} %`;
  return (
    <>
      <PageHeader title="Campagnes marketing" subtitle={`Notifications push envoyées uniquement aux clients ayant accepté les offres (${formatNumber(consenting as number)} actuellement).`} />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Table head={["Campagne", "Statut", "Destinataires", "Push", "Ouvertures", "Conversions (7 j)", "Ventes", ""]} empty="Aucune campagne">
          {rows.map((c) => (
            <tr key={c.campaign_id}>
              <Td><div className="font-medium">{c.name}</div>{c.sent_at && <div className="text-xs text-muted">{new Date(c.sent_at).toLocaleString("fr-MA")}</div>}</Td>
              <Td><Badge tone={c.status === "sent" ? "success" : c.status === "cancelled" ? "danger" : "neutral"}>{c.status}</Badge></Td>
              <Td className="tabular">{formatNumber(c.recipients)}</Td>
              <Td className="text-xs tabular">{c.push_sent} envoyés{c.push_failed ? ` · ${c.push_failed} échecs` : ""}</Td>
              <Td className="tabular">{formatNumber(c.opened)} <span className="text-xs text-muted">({pct(c.open_rate)})</span></Td>
              <Td className="tabular">{formatNumber(c.converted_customers)} <span className="text-xs text-muted">({pct(c.conversion_rate)})</span></Td>
              <Td className="tabular">{formatMad(c.attributed_sales_mad)}</Td>
              <Td>
                {(c.status === "draft" || c.status === "scheduled") && (
                  <div className="flex gap-1">
                    <form action={launchCampaign}><input type="hidden" name="id" value={c.campaign_id} /><Button size="sm" variant="accent">Envoyer</Button></form>
                    <form action={cancelCampaign}><input type="hidden" name="id" value={c.campaign_id} /><Button size="sm" variant="ghost">Annuler</Button></form>
                  </div>
                )}
              </Td>
            </tr>
          ))}
        </Table>
        <Card title="Nouvelle campagne">
          <ActionForm action={saveCampaign} submitLabel="Enregistrer">
            <Field label="Nom interne"><Input name="name" required /></Field>
            <div className="[&_fieldset]:grid-cols-1"><I18nFields name="title" label="Titre" /></div>
            <div className="[&_fieldset]:grid-cols-1"><I18nFields name="body" label="Message" multiline /></div>
            <Field label="Cible">
              <Select name="audience_type" defaultValue="all">
                <option value="all">Tous les clients (consentants)</option>
                <option value="branch">Clients d&apos;une succursale</option>
                <option value="inactive">Inactifs depuis N jours</option>
                <option value="new">Nouveaux (N derniers jours)</option>
                <option value="min_points">Solde ≥ N points</option>
                <option value="frequent">Fréquents (≥ N visites)</option>
                <option value="birthday_month">Anniversaire ce mois-ci</option>
              </Select>
            </Field>
            <Field label="N (jours / points / visites)"><Input name="audience_value" type="number" min={0} /></Field>
            <Field label="Succursale (si ciblée)"><Select name="branch_id" defaultValue=""><option value="">—</option>{(branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
            <Field label="Promotion liée (remise, etc.)"><Select name="promotion_id" defaultValue=""><option value="">—</option>{(promos ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="Programmer l'envoi" hint="vide = brouillon, envoi manuel"><Input name="scheduled_at" type="datetime-local" /></Field>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
