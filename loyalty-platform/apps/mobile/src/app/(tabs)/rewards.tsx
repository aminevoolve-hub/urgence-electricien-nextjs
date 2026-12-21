import { router } from "expo-router";
import { RewardCard } from "@/components/reward-card";
import { Empty, Notice, Screen, Txt } from "@/components/ui";
import { useAuth, useRefreshOnFocus } from "@/lib/auth";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useRewards } from "@/lib/use-data";

export default function RewardsScreen() {
  const { customer, refresh } = useAuth();
  const { t, locale, unit } = useI18n();
  const rewards = useRewards();
  useRefreshOnFocus();
  const balance = customer?.loyalty_accounts?.points_balance ?? 0;
  return (
    <Screen refreshing={rewards.refreshing} onRefresh={() => { refresh(); rewards.refresh(); }}>
      <Txt variant="title">{t("rewards.title")}</Txt>
      <Txt variant="caption">{formatNumber(balance, locale)} {unit(balance)}</Txt>
      <Notice>{t("rewards.howTo")}</Notice>
      {rewards.data.length === 0 ? <Empty text={t("rewards.empty")} /> : rewards.data.map((r) => (
        <RewardCard key={r.reward_id} reward={r} balance={balance}
          onPress={() => router.push({ pathname: "/use-reward", params: { id: r.reward_id } })} />
      ))}
    </Screen>
  );
}
