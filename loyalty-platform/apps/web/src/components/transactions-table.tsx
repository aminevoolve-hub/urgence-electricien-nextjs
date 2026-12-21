import { Badge, Table, Td } from "@/components/ui";
import { ReverseButton } from "@/components/reverse-button";
import { formatMad, formatNumber } from "@/lib/loyalty";

export type TxnRow = {
  id: string; created_at: string; type: string; status: string; amount_mad: number | null; points: number;
  external_ref: string | null; note: string | null; reversal_reason: string | null; source: string;
  customers: { full_name: string; member_code: string } | null;
  branches: { name: string } | null;
  profiles: { full_name: string | null } | null;
};

export const TXN_SELECT =
  "id, created_at, type, status, amount_mad, points, external_ref, note, reversal_reason, source, customers(full_name, member_code), branches(name), profiles!loyalty_transactions_cashier_user_id_fkey(full_name)";

const typeLabel: Record<string, string> = { earn: "Achat", redeem: "Récompense", adjustment: "Correction", reversal: "Annulation", expiry: "Expiration", bonus: "Bonus" };

export function TransactionsTable({ rows, canReverse, tz }: { rows: TxnRow[]; canReverse: boolean; tz: string }) {
  return (
    <Table head={["Date", "Client", "Type", "Montant", "Points", "Succursale", "Par", ""]} empty="Aucune transaction">
      {rows.map((r) => (
        <tr key={r.id} className={r.status === "reversed" ? "opacity-60" : undefined}>
          <Td className="whitespace-nowrap tabular">{new Date(r.created_at).toLocaleString("fr-MA", { timeZone: tz, dateStyle: "short", timeStyle: "short" })}</Td>
          <Td><div className="font-medium">{r.customers?.full_name ?? "—"}</div><div className="text-xs text-muted">{r.customers?.member_code}</div></Td>
          <Td>
            <Badge tone={r.type === "earn" ? "success" : r.type === "redeem" ? "accent" : r.type === "reversal" ? "danger" : "neutral"}>{typeLabel[r.type] ?? r.type}</Badge>
            {r.status === "reversed" && <div className="mt-1 text-xs text-danger">Annulée{r.reversal_reason ? ` : ${r.reversal_reason}` : ""}</div>}
            {r.note && r.type !== "earn" && <div className="mt-1 max-w-56 text-xs text-muted">{r.note}</div>}
          </Td>
          <Td className="tabular">{r.amount_mad != null ? formatMad(r.amount_mad) : "—"}{r.external_ref && <div className="text-xs text-muted">#{r.external_ref}</div>}</Td>
          <Td className={`tabular font-semibold ${r.points >= 0 ? "text-success" : "text-danger"}`}>{r.points > 0 ? "+" : ""}{formatNumber(r.points)}</Td>
          <Td>{r.branches?.name ?? "—"}</Td>
          <Td className="text-muted">{r.profiles?.full_name ?? (r.source === "pos_api" ? "POS" : r.source === "system" ? "Système" : "—")}</Td>
          <Td>{canReverse && r.status === "completed" && ["earn", "redeem", "adjustment", "bonus"].includes(r.type) && <ReverseButton transactionId={r.id} />}</Td>
        </tr>
      ))}
    </Table>
  );
}
