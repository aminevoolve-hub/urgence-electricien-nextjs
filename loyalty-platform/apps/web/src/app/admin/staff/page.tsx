import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createStaff, updateStaff } from "../actions";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, Input, PageHeader, Select, Table, Td } from "@/components/ui";

export const metadata = { title: "Équipe" };
type M = { user_id: string; role: string; username: string; branch_id: string | null; is_active: boolean; created_at: string; profiles: { full_name: string | null; email: string | null } | null };

export default async function StaffPage() {
  const ctx = await requireStaff("staff.manage");
  const db = await createClient();
  const [{ data: members }, { data: branches }] = await Promise.all([
    db.from("memberships").select("user_id, role, username, branch_id, is_active, created_at, profiles(full_name, email)").eq("organization_id", ctx.organization.id).order("role").returns<M[]>(),
    db.from("branches").select("id, name").eq("organization_id", ctx.organization.id).order("name"),
  ]);
  const bname = (id: string | null) => branches?.find((b) => b.id === id)?.name ?? "Toutes";

  return (
    <>
      <PageHeader title="Équipe" subtitle="Caissiers, managers et administrateurs. Chaque personne a son propre compte." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Table head={["Collaborateur", "Rôle", "Succursale", "Statut", ""]}>
          {(members ?? []).map((m) => (
            <tr key={m.user_id}>
              <Td><div className="font-medium">{m.profiles?.full_name ?? m.username}</div><div className="text-xs text-muted">@{m.username}{m.profiles?.email && !m.profiles.email.endsWith(".invalid") ? ` · ${m.profiles.email}` : ""}</div></Td>
              <Td><Badge tone={m.role === "cashier" ? "neutral" : "accent"}>{m.role}</Badge></Td>
              <Td>{bname(m.branch_id)}</Td>
              <Td>{m.is_active ? <Badge tone="success">actif</Badge> : <Badge tone="danger">désactivé</Badge>}</Td>
              <Td>
                {m.role !== "owner" && m.user_id !== ctx.userId && (
                  <details>
                    <summary className="cursor-pointer text-sm underline">Modifier</summary>
                    <div className="mt-3 w-64">
                      <ActionForm action={updateStaff}>
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <Field label="Rôle"><Select name="role" defaultValue={m.role}><option value="cashier">Caissier</option><option value="manager">Manager</option><option value="admin">Administrateur</option></Select></Field>
                        <Field label="Succursale"><BranchSelect branches={branches ?? []} value={m.branch_id} /></Field>
                        <Field label="Nouveau mot de passe" hint="Laisser vide pour ne pas changer"><Input name="new_password" type="password" autoComplete="new-password" minLength={10} /></Field>
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={m.is_active} /> Compte actif</label>
                      </ActionForm>
                    </div>
                  </details>
                )}
              </Td>
            </tr>
          ))}
        </Table>
        <Card title="Nouveau collaborateur">
          <ActionForm action={createStaff} submitLabel="Créer le compte">
            <Field label="Nom complet"><Input name="full_name" required /></Field>
            <Field label="Identifiant de connexion" hint="ex. sara.ovillage"><Input name="username" required pattern="[a-z0-9._-]{3,40}" autoCapitalize="none" /></Field>
            <Field label="E-mail (optionnel)"><Input name="email" type="email" /></Field>
            <Field label="Rôle"><Select name="role" defaultValue="cashier"><option value="cashier">Caissier</option><option value="manager">Manager</option><option value="admin">Administrateur</option></Select></Field>
            <Field label="Succursale"><BranchSelect branches={branches ?? []} /></Field>
            <Field label="Mot de passe initial" hint="10 caractères minimum"><Input name="password" type="password" required minLength={10} autoComplete="new-password" /></Field>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}

function BranchSelect({ branches, value }: { branches: { id: string; name: string }[]; value?: string | null }) {
  return (
    <Select name="branch_id" defaultValue={value ?? ""}><option value="">— (admin)</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
  );
}
