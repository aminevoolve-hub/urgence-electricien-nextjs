import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveSettings } from "../actions";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageHeader } from "@/components/ui";

export const metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const ctx = await requireStaff("settings.manage");
  const db = await createClient();
  const { data: s } = await db.from("organization_settings").select("*").eq("organization_id", ctx.organization.id).single();
  if (!s) throw new Error("settings missing");
  return (
    <>
      <PageHeader title="Paramètres" subtitle="Les règles sont appliquées côté serveur à chaque transaction, dans toutes les succursales." />
      <ActionForm action={saveSettings} submitLabel="Enregistrer les paramètres">
        <Card title="Règle de points">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Montant (MAD) pour un palier" hint="Défaut : 10 MAD"><Input name="mad_per_point" inputMode="decimal" defaultValue={s.mad_per_point} required /></Field>
            <Field label="Points par palier" hint="Défaut : 1 point"><Input name="points_per_step" type="number" min={1} defaultValue={s.points_per_step} required /></Field>
            <Field label="Achat minimum (MAD)"><Input name="min_purchase_mad" inputMode="decimal" defaultValue={s.min_purchase_mad} required /></Field>
            <Field label="Achat maximum par transaction (MAD)" hint="Protection contre les erreurs de saisie"><Input name="max_purchase_mad" inputMode="decimal" defaultValue={s.max_purchase_mad} required /></Field>
            <Field label="Points max par transaction"><Input name="max_points_per_txn" type="number" min={1} defaultValue={s.max_points_per_txn} required /></Field>
            <Field label="Expiration des points (mois)" hint="vide = jamais"><Input name="points_expiry_months" type="number" min={1} max={120} defaultValue={s.points_expiry_months ?? ""} /></Field>
            <Field label="Bonus de bienvenue (points)"><Input name="welcome_bonus_points" type="number" min={0} defaultValue={s.welcome_bonus_points} required /></Field>
            <Field label="Fenêtre anti-doublon (secondes)" hint="Même client, même montant, même succursale"><Input name="duplicate_window_seconds" type="number" min={0} max={3600} defaultValue={s.duplicate_window_seconds} required /></Field>
            <Field label="Durée de validité du QR (secondes)"><Input name="qr_token_ttl_seconds" type="number" min={30} defaultValue={s.qr_token_ttl_seconds} required /></Field>
          </div>
          <p className="mt-3 text-sm text-muted">Exemple : avec {s.mad_per_point} MAD = {s.points_per_step} point, un achat de 80 MAD rapporte {Math.floor(80 / Number(s.mad_per_point)) * s.points_per_step} points.</p>
        </Card>
        <Card title="Identité de marque (application et portail)">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Nom de l'application"><Input name="app_name" defaultValue={s.app_name} required /></Field>
            <Field label="Logo (URL)" className="sm:col-span-2"><Input name="logo_url" type="url" defaultValue={s.logo_url ?? ""} /></Field>
            <Field label="Couleur principale"><Input name="primary_color" type="color" defaultValue={s.primary_color} className="h-12 p-1" /></Field>
            <Field label="Couleur secondaire"><Input name="secondary_color" type="color" defaultValue={s.secondary_color} className="h-12 p-1" /></Field>
            <Field label="Couleur de fond"><Input name="background_color" type="color" defaultValue={s.background_color} className="h-12 p-1" /></Field>
            <Field label="Police des titres" hint="Google Font, ex. Playfair Display"><Input name="font_heading" defaultValue={s.font_heading} required /></Field>
            <Field label="Police du texte"><Input name="font_body" defaultValue={s.font_body} required /></Field>
          </div>
        </Card>
        <Card title="Contact et mentions légales">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="E-mail support"><Input name="support_email" type="email" defaultValue={s.support_email ?? ""} /></Field>
            <Field label="Téléphone support"><Input name="support_phone" defaultValue={s.support_phone ?? ""} /></Field>
            <Field label="Conditions d'utilisation (URL)"><Input name="terms_url" type="url" defaultValue={s.terms_url ?? ""} /></Field>
            <Field label="Politique de confidentialité (URL)"><Input name="privacy_url" type="url" defaultValue={s.privacy_url ?? ""} /></Field>
          </div>
        </Card>
      </ActionForm>
    </>
  );
}
