import { View } from "react-native";
import { useBrand } from "@/lib/brand";
import { formatDate, formatMad, formatNumber } from "@/lib/format";
import { useI18n, type TKey } from "@/lib/i18n";
import { Badge, Txt } from "./ui";

export type Txn = {
  id: string; created_at: string; type: "earn" | "redeem" | "adjustment" | "reversal" | "expiry" | "bonus";
  status: "completed" | "reversed"; points: number; amount_mad: number | null; note: string | null;
  branches: { name: string } | null;
};

export const TXN_SELECT = "id, created_at, type, status, points, amount_mad, note, branches(name)";

export function TxnRow({ txn }: { txn: Txn }) {
  const { theme } = useBrand();
  const { t, locale } = useI18n();
  const positive = txn.points >= 0;
  const subtitle = [txn.branches?.name, txn.amount_mad != null ? formatMad(Number(txn.amount_mad), locale) : null, formatDate(txn.created_at, locale)]
    .filter(Boolean).join(" · ");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Txt style={{ fontWeight: "500" }}>{t(`history.type.${txn.type}` as TKey)}</Txt>
          {txn.status === "reversed" ? <Badge label={t("history.reversed")} tone="danger" /> : null}
        </View>
        <Txt variant="caption" numberOfLines={1}>{subtitle}</Txt>
      </View>
      <Txt
        variant="heading"
        color={txn.status === "reversed" ? theme.muted : positive ? theme.success : theme.text}
        style={[{ fontVariant: ["tabular-nums"] }, txn.status === "reversed" && { textDecorationLine: "line-through" }]}
      >
        {(positive ? "+" : "−") + formatNumber(Math.abs(txn.points), locale)}
      </Txt>
    </View>
  );
}
