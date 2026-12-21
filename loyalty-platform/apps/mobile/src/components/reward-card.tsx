import { Image } from "expo-image";
import { Gift } from "lucide-react-native";
import { View } from "react-native";
import { useBrand } from "@/lib/brand";
import { formatDate, formatNumber, pickI18n } from "@/lib/format";
import { useI18n, type TKey } from "@/lib/i18n";
import { Badge, Card, Txt, radius } from "./ui";

export type CustomerReward = {
  reward_id: string; name_i18n: Record<string, string>; description_i18n: Record<string, string> | null;
  type: string; points_cost: number; value: number | null; image_url: string | null; valid_until: string | null;
  eligible: boolean; block_reason: string | null; points_missing: number;
};

export function RewardCard({ reward, balance, onPress, compact }: { reward: CustomerReward; balance: number; onPress?: () => void; compact?: boolean }) {
  const { theme } = useBrand();
  const { t, locale, unit } = useI18n();
  const progress = Math.min(1, balance / Math.max(1, reward.points_cost));
  const reason = reward.block_reason && reward.block_reason !== "INSUFFICIENT_POINTS" ? reward.block_reason : null;
  return (
    <Card onPress={onPress} style={compact ? { width: 200 } : undefined}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        {reward.image_url ? (
          <Image source={{ uri: reward.image_url }} style={{ width: 52, height: 52, borderRadius: radius.sm }} contentFit="cover" />
        ) : (
          <View style={{ width: 52, height: 52, borderRadius: radius.sm, backgroundColor: theme.accent + "40", alignItems: "center", justifyContent: "center" }}>
            <Gift color={theme.primary} size={24} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={{ fontWeight: "600" }} numberOfLines={2}>{pickI18n(reward.name_i18n, locale)}</Txt>
          <Txt variant="caption">{formatNumber(reward.points_cost, locale)} {unit(reward.points_cost)}</Txt>
        </View>
      </View>
      {!compact && reward.description_i18n ? <Txt variant="caption">{pickI18n(reward.description_i18n, locale)}</Txt> : null}
      <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.border, overflow: "hidden" }}>
        <View style={{ width: `${progress * 100}%`, height: 6, backgroundColor: reward.eligible ? theme.success : theme.primary }} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        {reward.eligible ? (
          <Badge label={t("rewards.available")} tone="success" />
        ) : reason ? (
          <Badge label={t(`rewards.blocked.${reason}` as TKey)} />
        ) : (
          <Badge label={t("rewards.missing", { n: formatNumber(reward.points_missing, locale) })} tone="accent" />
        )}
        {!compact && reward.valid_until ? <Txt variant="caption">{t("rewards.expires", { date: formatDate(reward.valid_until, locale, false) })}</Txt> : null}
      </View>
    </Card>
  );
}
