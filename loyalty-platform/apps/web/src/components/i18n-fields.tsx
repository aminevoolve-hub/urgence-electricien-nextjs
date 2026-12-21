import { Field, Input, Textarea } from "@/components/ui";

const LANGS: [string, string][] = [["fr", "Français"], ["ar", "العربية"], ["en", "English"]];

export function I18nFields({ name, label, value, multiline }: { name: string; label: string; value?: Record<string, string>; multiline?: boolean }) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-3">
      {LANGS.map(([l, ln]) => (
        <Field key={l} label={`${label} — ${ln}${l === "fr" ? " *" : ""}`}>
          {multiline
            ? <Textarea name={`${name}_${l}`} defaultValue={value?.[l] ?? ""} dir={l === "ar" ? "rtl" : "ltr"} />
            : <Input name={`${name}_${l}`} defaultValue={value?.[l] ?? ""} dir={l === "ar" ? "rtl" : "ltr"} required={l === "fr"} />}
        </Field>
      ))}
    </fieldset>
  );
}

export function BranchChecks({ branches, selected }: { branches: { id: string; name: string }[]; selected?: string[] | null }) {
  return (
    <fieldset className="rounded-xl border border-line p-3 text-sm">
      <legend className="px-1 font-medium">Succursales (aucune cochée = toutes)</legend>
      <div className="flex flex-wrap gap-4">
        {branches.map((b) => (
          <label key={b.id} className="flex items-center gap-2"><input type="checkbox" name="branch_ids" value={b.id} defaultChecked={selected?.includes(b.id)} />{b.name}</label>
        ))}
      </div>
    </fieldset>
  );
}

export const toLocalInput = (iso?: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16) : "");
