import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createApiKey, revokeApiKey } from "../actions";
import { ActionForm } from "@/components/action-form";
import { Badge, Button, Card, Field, Input, PageHeader, Select, Table, Td } from "@/components/ui";

export const metadata = { title: "Intégration POS" };

export default async function IntegrationsPage() {
  const ctx = await requireStaff("api_keys.manage");
  const db = await createClient();
  const [{ data: keys }, { data: branches }] = await Promise.all([
    db.from("api_keys").select("id, name, key_prefix, branch_id, last_used_at, revoked_at, created_at").eq("organization_id", ctx.organization.id).order("created_at", { ascending: false }),
    db.from("branches").select("id, name").eq("organization_id", ctx.organization.id).order("name"),
  ]);
  return (
    <>
      <PageHeader title="Intégration POS" subtitle="Optionnel : si votre logiciel de caisse dispose d'une API, il peut attribuer les points automatiquement. Le portail caisse fonctionne sans." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Table head={["Nom", "Préfixe", "Succursale", "Dernière utilisation", "Statut", ""]} empty="Aucune clé">
          {(keys ?? []).map((k) => (
            <tr key={k.id}>
              <Td className="font-medium">{k.name}</Td><Td className="font-mono text-xs">{k.key_prefix}…</Td>
              <Td>{branches?.find((b) => b.id === k.branch_id)?.name ?? "Toutes (code requis)"}</Td>
              <Td className="text-xs">{k.last_used_at ? new Date(k.last_used_at).toLocaleString("fr-MA") : "jamais"}</Td>
              <Td>{k.revoked_at ? <Badge tone="danger">révoquée</Badge> : <Badge tone="success">active</Badge>}</Td>
              <Td>{!k.revoked_at && <form action={revokeApiKey}><input type="hidden" name="id" value={k.id} /><Button size="sm" variant="danger">Révoquer</Button></form>}</Td>
            </tr>
          ))}
        </Table>
        <div className="flex flex-col gap-6">
          <Card title="Nouvelle clé API">
            <ActionForm action={createApiKey} submitLabel="Générer">
              <Field label="Nom"><Input name="name" placeholder="POS O'Village" required /></Field>
              <Field label="Limiter à une succursale"><Select name="branch_id" defaultValue=""><option value="">Toutes</option>{(branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
            </ActionForm>
          </Card>
          <Card title="Documentation">
            <p className="text-sm text-muted">Voir <code>docs/API.md</code> : <code>POST /api/v1/pos/transactions</code> avec l&apos;en-tête <code>Authorization: Bearer &lt;clé&gt;</code> et un <code>Idempotency-Key</code>.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
