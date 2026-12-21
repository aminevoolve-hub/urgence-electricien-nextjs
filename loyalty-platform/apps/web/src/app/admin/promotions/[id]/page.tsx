import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { savePromotion } from "../../actions";
import { ActionForm } from "@/components/action-form";
import { BranchChecks, I18nFields, toLocalInput } from "@/components/i18n-fields";
import { Card, Field, Input, PageHeader, Select } from "@/components/ui";

const DOW: [number, string][] = [[1, "Lun"], [2, "Mar"], [3, "Mer"], [4, "Jeu"], [5, "Ven"], [6, "Sam"], [7, "Dim"]];

export default async function PromotionPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("promotions.manage");
  const { id } = await params;
  const db = await createClient();
  const { data: branches } = await db.from("branches").select("id, name").eq("organization_id", ctx.organization.id).order("name");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let p: any = { type: "multiplier", multiplier: 2, bonus_points: 0, min_purchase_mad: 0, is_active: true, show_in_app: true, starts_at: new Date().toISOString() };
  if (id !== "new") {
    const { data } = await db.from("promotions").select("*").eq("id", id).eq("organization_id", ctx.organization.id).maybeSingle();
    if (!data) notFound();
    p = data;
  }
  return (
    <>
      <PageHeader title={id === "new" ? "Nouvelle promotion" : p.name} />
      <Card>
        <ActionForm action={savePromotion}>
          <input type="hidden" name="id" value={p.id ?? ""} />
          <Field label="Nom interne"><Input name="name" defaultValue={p.name} required /></Field>
          <I18nFields name="title" label="Titre (application)" value={p.title_i18n} />
          <I18nFields name="description" label="Description" value={p.description_i18n} multiline />
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Mécanique"><Select name="type" defaultValue={p.type}><option value="multiplier">Multiplicateur de points</option><option value="bonus_points">Points bonus</option><option value="discount">Remise (affichage)</option><option value="banner">Bannière seule</option></Select></Field>
            <Field label="Multiplicateur" hint="ex. 2 = points doublés"><Input name="multiplier" inputMode="decimal" defaultValue={p.multiplier} /></Field>
            <Field label="Points bonus"><Input name="bonus_points" type="number" min={0} defaultValue={p.bonus_points} /></Field>
            <Field label="Remise %"><Input name="discount_percent" inputMode="decimal" defaultValue={p.discount_percent ?? ""} /></Field>
            <Field label="Achat minimum (MAD)"><Input name="min_purchase_mad" inputMode="decimal" defaultValue={p.min_purchase_mad} /></Field>
            <Field label="Début"><Input name="starts_at" type="datetime-local" defaultValue={toLocalInput(p.starts_at)} required /></Field>
            <Field label="Fin"><Input name="ends_at" type="datetime-local" defaultValue={toLocalInput(p.ends_at)} /></Field>
            <Field label="Image de bannière (URL)"><Input name="banner_image_url" type="url" defaultValue={p.banner_image_url ?? ""} /></Field>
          </div>
          <fieldset className="flex flex-wrap gap-4 rounded-xl border border-line p-3 text-sm">
            <legend className="px-1 font-medium">Jours (aucun = tous les jours)</legend>
            {DOW.map(([n, l]) => <label key={n} className="flex items-center gap-1"><input type="checkbox" name="days_of_week" value={n} defaultChecked={p.days_of_week?.includes(n)} />{l}</label>)}
          </fieldset>
          <BranchChecks branches={branches ?? []} selected={p.branch_ids} />
          <div className="flex gap-6 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={p.is_active} /> Active</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="show_in_app" defaultChecked={p.show_in_app} /> Afficher dans l&apos;application</label>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
