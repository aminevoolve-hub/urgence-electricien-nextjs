import { saveBranch } from "@/app/admin/actions";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Select } from "@/components/ui";

const DAYS: [string, string][] = [["mon", "Lundi"], ["tue", "Mardi"], ["wed", "Mercredi"], ["thu", "Jeudi"], ["fri", "Vendredi"], ["sat", "Samedi"], ["sun", "Dimanche"]];

export type BranchRow = {
  id?: string; code?: string; name?: string; address_line?: string; city?: string; postal_code?: string | null;
  latitude?: number | null; longitude?: number | null; phone?: string | null; email?: string | null;
  manager_user_id?: string | null; is_active?: boolean; opening_hours?: Record<string, string[][]>;
};

export function BranchForm({ b = {}, managers }: { b?: BranchRow; managers: { user_id: string; name: string }[] }) {
  return (
    <ActionForm action={saveBranch}>
      <input type="hidden" name="id" value={b.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Code" hint="Ex. CASA-OVILLAGE"><Input name="code" defaultValue={b.code} required /></Field>
        <Field label="Nom" className="sm:col-span-2"><Input name="name" defaultValue={b.name} required /></Field>
        <Field label="Adresse" className="sm:col-span-2"><Input name="address_line" defaultValue={b.address_line} required /></Field>
        <Field label="Ville"><Input name="city" defaultValue={b.city} required /></Field>
        <Field label="Code postal"><Input name="postal_code" defaultValue={b.postal_code ?? ""} /></Field>
        <Field label="Latitude" hint="Clic droit sur Google Maps → coordonnées"><Input name="latitude" defaultValue={b.latitude ?? ""} inputMode="decimal" /></Field>
        <Field label="Longitude"><Input name="longitude" defaultValue={b.longitude ?? ""} inputMode="decimal" /></Field>
        <Field label="Téléphone"><Input name="phone" defaultValue={b.phone ?? ""} /></Field>
        <Field label="E-mail"><Input name="email" type="email" defaultValue={b.email ?? ""} /></Field>
        <Field label="Manager">
          <Select name="manager_user_id" defaultValue={b.manager_user_id ?? ""}>
            <option value="">—</option>
            {managers.map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}
          </Select>
        </Field>
      </div>
      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-medium">Horaires d&apos;ouverture (laisser vide = fermé)</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {DAYS.map(([k, label]) => (
            <div key={k} className="flex items-center gap-2 text-sm">
              <span className="w-24">{label}</span>
              <Input type="time" name={`open_${k}`} defaultValue={b.opening_hours?.[k]?.[0]?.[0] ?? ""} className="w-28" />
              <span>–</span>
              <Input type="time" name={`close_${k}`} defaultValue={b.opening_hours?.[k]?.[0]?.[1] ?? ""} className="w-28" />
            </div>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={b.is_active ?? true} /> Succursale active</label>
    </ActionForm>
  );
}
