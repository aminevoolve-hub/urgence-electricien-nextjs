import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveReward } from "../../actions";
import { ActionForm } from "@/components/action-form";
import { BranchChecks, I18nFields, toLocalInput } from "@/components/i18n-fields";
import { Card, Field, Input, PageHeader, Select } from "@/components/ui";

export default async function RewardPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("rewards.manage");
  const { id } = await params;
  const db = await createClient();
  const { data: branches } = await db.from("branches").select("id, name").eq("organization_id", ctx.organization.id).order("name");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let r: any = { is_active: true, type: "free_item", sort_order: 0 };
  if (id !== "new") {
    const { data } = await db.from("rewards").select("*").eq("id", id).eq("organization_id", ctx.organization.id).maybeSingle();
    if (!data) notFound();
    r = data;
  }
  return (
    <>
      <PageHeader title={id === "new" ? "Nouvelle récompense" : r.name_i18n.fr} />
      <Card>
        <ActionForm action={saveReward}>
          <input type="hidden" name="id" value={r.id ?? ""} />
          <I18nFields name="name" label="Nom" value={r.name_i18n} />
          <I18nFields name="description" label="Description" value={r.description_i18n} multiline />
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Type"><Select name="type" defaultValue={r.type}><option value="free_item">Produit offert</option><option value="discount_percent">Remise %</option><option value="discount_amount">Remise MAD</option><option value="special">Offre spéciale</option></Select></Field>
            <Field label="Coût en points"><Input name="points_cost" type="number" min={1} defaultValue={r.points_cost} required /></Field>
            <Field label="Valeur (% ou MAD)"><Input name="value" inputMode="decimal" defaultValue={r.value ?? ""} /></Field>
            <Field label="Ordre d'affichage"><Input name="sort_order" type="number" defaultValue={r.sort_order} /></Field>
            <Field label="Disponible à partir du"><Input name="valid_from" type="datetime-local" defaultValue={toLocalInput(r.valid_from)} /></Field>
            <Field label="Expire le"><Input name="valid_until" type="datetime-local" defaultValue={toLocalInput(r.valid_until)} /></Field>
            <Field label="Stock" hint="vide = illimité"><Input name="stock" type="number" min={0} defaultValue={r.stock ?? ""} /></Field>
            <Field label="Max par client" hint="vide = illimité"><Input name="max_per_customer" type="number" min={1} defaultValue={r.max_per_customer ?? ""} /></Field>
            <Field label="Achat minimum (MAD)"><Input name="min_purchase_mad" inputMode="decimal" defaultValue={r.min_purchase_mad ?? ""} /></Field>
            <Field label="Image (URL)" className="sm:col-span-3"><Input name="image_url" type="url" defaultValue={r.image_url ?? ""} /></Field>
          </div>
          <BranchChecks branches={branches ?? []} selected={r.branch_ids} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={r.is_active} /> Active</label>
        </ActionForm>
      </Card>
    </>
  );
}
