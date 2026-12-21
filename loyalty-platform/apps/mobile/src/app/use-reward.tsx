import { router, useLocalSearchParams } from "expo-router";
import { QrCard } from "@/components/qr-card";
import { Button, Notice, Screen, Txt } from "@/components/ui";
import { pickI18n } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useRewards } from "@/lib/use-data";

/**
 * "Use a reward": shows the card with the chosen reward. Redemption itself is
 * performed and validated server-side when the cashier scans the code and
 * confirms — the app never deducts points.
 */
export default function UseReward() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const rewards = useRewards();
  const reward = rewards.data.find((r) => r.reward_id === id);
  return (
    <Screen edges={["bottom"]}>
      {reward ? (
        <>
          <Txt variant="title">{pickI18n(reward.name_i18n, locale)}</Txt>
          {reward.description_i18n ? <Txt variant="caption">{pickI18n(reward.description_i18n, locale)}</Txt> : null}
          {reward.eligible
            ? <Notice tone="success">{t("card.redeemHint", { reward: pickI18n(reward.name_i18n, locale) })}</Notice>
            : <Notice>{t("rewards.missing", { n: reward.points_missing })}</Notice>}
        </>
      ) : null}
      <QrCard size={220} />
      <Button title={t("common.close")} variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
