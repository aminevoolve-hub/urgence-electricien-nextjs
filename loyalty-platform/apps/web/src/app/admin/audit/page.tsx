import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Input, PageHeader, Table, Td } from "@/components/ui";

export const metadata = { title: "Journal d'audit" };
const PAGE = 100;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; page?: string }> }) {
  const ctx = await requireStaff("audit.view");
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);
  const db = await createClient();
  let q = db.from("audit_logs").select("id, created_at, action, entity_type, entity_id, actor_user_id, actor_api_key_id, branch_id, details").eq("organization_id", ctx.organization.id);
  if (sp.action) q = q.ilike("action", `${sp.action.replace(/[%_]/g, "")}%`);
  const { data } = await q.order("id", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  const actorIds = [...new Set((data ?? []).map((r) => r.actor_user_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length ? await db.from("profiles").select("id, full_name").in("id", actorIds) : { data: [] };
  const who = (id: string | null) => actors?.find((a) => a.id === id)?.full_name ?? (id ? id.slice(0, 8) : "système");
  return (
    <>
      <PageHeader title="Journal d'audit" subtitle="Immuable : chaque transaction, correction, annulation et modification de configuration." />
      <form className="mb-4"><Input name="action" defaultValue={sp.action} placeholder="Filtrer par action (ex. points.adjust, transaction.)" className="max-w-sm" /></form>
      <Table head={["Date", "Action", "Acteur", "Objet", "Détails"]}>
        {(data ?? []).map((r) => (
          <tr key={r.id}>
            <Td className="whitespace-nowrap text-xs tabular">{new Date(r.created_at).toLocaleString("fr-MA", { timeZone: ctx.organization.timezone })}</Td>
            <Td className="font-mono text-xs">{r.action}</Td>
            <Td>{r.actor_api_key_id ? "API POS" : who(r.actor_user_id)}</Td>
            <Td className="text-xs">{r.entity_type} <span className="font-mono text-muted">{String(r.entity_id ?? "").slice(0, 8)}</span></Td>
            <Td><code className="block max-w-md truncate text-xs text-muted" title={JSON.stringify(r.details)}>{JSON.stringify(r.details)}</code></Td>
          </tr>
        ))}
      </Table>
      <div className="mt-4 flex justify-between text-sm">
        {page > 0 ? <Link href={{ query: { ...sp, page: page - 1 } }}>← Plus récent</Link> : <span />}
        {(data?.length ?? 0) === PAGE && <Link href={{ query: { ...sp, page: page + 1 } }}>Plus ancien →</Link>}
      </div>
    </>
  );
}
