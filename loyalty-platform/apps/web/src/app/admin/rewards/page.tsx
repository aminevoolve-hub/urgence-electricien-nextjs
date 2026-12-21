import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { toggleReward } from "../actions";
import { Badge, Button, PageHeader, Table, Td } from "@/components/ui";

export const metadata = { title: "Récompenses" };
const TYPES: Record<string, string> = { free_item: "Produit offert", discount_percent: "Remise %", discount_amount: "Remise MAD", special: "Offre spéciale" };

export default async function RewardsPage() {
  const ctx = await requireStaff("rewards.manage");
  const db = await createClient();
  const { data } = await db.from("rewards").select("id, name_i18n, type, points_cost, value, is_active, valid_until, stock, max_per_customer, min_purchase_mad, branch_ids")
    .eq("organization_id", ctx.organization.id).order("sort_order").order("points_cost");
  return (
    <>
      <PageHeader title="Récompenses" actions={<Link href="/admin/rewards/new"><Button>Nouvelle récompense</Button></Link>} />
      <Table head={["Récompense", "Type", "Coût", "Conditions", "Statut", ""]}>
        {(data ?? []).map((r) => {
          const expired = r.valid_until && new Date(r.valid_until) < new Date();
          return (
            <tr key={r.id}>
              <Td><Link href={`/admin/rewards/${r.id}`} className="font-medium hover:underline">{(r.name_i18n as Record<string, string>).fr}</Link></Td>
              <Td>{TYPES[r.type]}{r.value ? ` (${r.value}${r.type === "discount_percent" ? " %" : " MAD"})` : ""}</Td>
              <Td className="font-semibold tabular">{r.points_cost} pts</Td>
              <Td className="text-xs text-muted">
                {[r.valid_until && `jusqu'au ${new Date(r.valid_until).toLocaleDateString("fr-MA")}`, r.stock != null && `stock ${r.stock}`,
                  r.max_per_customer && `max ${r.max_per_customer}/client`, r.min_purchase_mad && `achat ≥ ${r.min_purchase_mad} MAD`,
                  r.branch_ids && `${r.branch_ids.length} succursale(s)`].filter(Boolean).join(" · ") || "—"}
              </Td>
              <Td>{expired ? <Badge tone="warning">expirée</Badge> : r.is_active ? <Badge tone="success">active</Badge> : <Badge>inactive</Badge>}</Td>
              <Td>
                <form action={toggleReward}>
                  <input type="hidden" name="id" value={r.id} /><input type="hidden" name="active" value={String(!r.is_active)} />
                  <Button size="sm" variant="secondary">{r.is_active ? "Désactiver" : "Activer"}</Button>
                </form>
              </Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
