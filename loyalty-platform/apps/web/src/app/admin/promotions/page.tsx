import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, PageHeader, Table, Td } from "@/components/ui";

export const metadata = { title: "Promotions" };
const DOW = ["", "lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

export default async function PromotionsPage() {
  const ctx = await requireStaff("promotions.manage");
  const db = await createClient();
  const { data } = await db.from("promotions").select("*").eq("organization_id", ctx.organization.id).order("starts_at", { ascending: false });
  const now = new Date();
  return (
    <>
      <PageHeader title="Promotions" subtitle="Multiplicateurs de points, bonus, remises et bannières de l'application."
        actions={<Link href="/admin/promotions/new"><Button>Nouvelle promotion</Button></Link>} />
      <Table head={["Promotion", "Mécanique", "Période", "Jours", "Statut"]}>
        {(data ?? []).map((p) => {
          const live = p.is_active && new Date(p.starts_at) <= now && (!p.ends_at || new Date(p.ends_at) > now);
          return (
            <tr key={p.id}>
              <Td><Link href={`/admin/promotions/${p.id}`} className="font-medium hover:underline">{p.name}</Link></Td>
              <Td>{p.type === "multiplier" ? `Points ×${p.multiplier}` : p.type === "bonus_points" ? `+${p.bonus_points} pts` : p.type === "discount" ? `Remise ${p.discount_percent ?? 0} %` : "Bannière"}{Number(p.min_purchase_mad) > 0 && <span className="text-xs text-muted"> dès {p.min_purchase_mad} MAD</span>}</Td>
              <Td className="text-xs">{new Date(p.starts_at).toLocaleDateString("fr-MA")} → {p.ends_at ? new Date(p.ends_at).toLocaleDateString("fr-MA") : "∞"}</Td>
              <Td className="text-xs">{p.days_of_week ? (p.days_of_week as number[]).map((d) => DOW[d]).join(", ") : "tous"}</Td>
              <Td>{live ? <Badge tone="success">en cours</Badge> : p.is_active ? <Badge>programmée/terminée</Badge> : <Badge tone="danger">inactive</Badge>}</Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
