import { router } from "expo-router";
import { Bell, QrCode } from "lucide-react-native";
import { useEffect, useMemo } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { BranchCard } from "@/components/branch-card";
import { PromoBanner } from "@/components/promo-banner";
import { RewardCard } from "@/components/reward-card";
import { StampCard } from "@/components/stamp-card";
import { TxnRow } from "@/components/txn-row";
import { Button, Card, Divider, Empty, Screen, SectionHeader, Txt, radius } from "@/components/ui";
import { useAuth, useRefreshOnFocus } from "@/lib/auth";
import { useBrand } from "@/lib/brand";
import { distanceKm, formatNumber, pickI18n } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useNotifications, useRewards, useTransactions } from "@/lib/use-data";
import { useLocation } from "@/lib/use-location";

export default function Home() {
  const { customer, refresh: refreshCustomer } = useAuth();
  const { config, theme, reload } = useBrand();
  const { t, locale, unit, earnMode } = useI18n();
  const txns = useTransactions(5);
  useRefreshOnFocus();
  const rewards = useRewards();
  const notifs = useNotifications();
  const { coords, request } = useLocation();

  // Use location only if already granted (no prompt on the home screen).
  useEffect(() => { request(false); }, [request]);

  const balance = customer?.loyalty_accounts?.points_balance ?? 0;
  const firstName = customer?.full_name.split(" ")[0] ?? "";
  const unread = notifs.data.filter((n) => !n.read_at).length;

  const next = rewards.data.find((r) => !r.eligible && r.block_reason === "INSUFFICIENT_POINTS");
  const anyEligible = rewards.data.some((r) => r.eligible);
  // Stamp card length: the cheapest reward (Quince: 5 purchases = 1 chocolate bar).
  const target = rewards.data.length ? Math.min(...rewards.data.map((r) => r.points_cost)) : 0;

  const nearby = useMemo(() => {
    const list = config?.branches ?? [];
    if (!coords) return list.slice(0, 2).map((b) => ({ b, d: null as number | null }));
    // Shops without map coordinates are kept, after the ones whose distance is known.
    return list
      .map((b) => ({ b, d: b.latitude != null && b.longitude != null ? distanceKm(coords, { lat: b.latitude, lng: b.longitude }) : null }))
      .sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9))
      .slice(0, 2);
  }, [config?.branches, coords]);

  const refreshing = txns.refreshing || rewards.refreshing;
  const onRefresh = () => { refreshCustomer(); reload(); txns.refresh(); rewards.refresh(); notifs.refresh(); };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Txt variant="title">{t("home.hello", { name: firstName })}</Txt>
        <Pressable onPress={() => router.push("/notifications")} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("notif.title")}>
          <Bell color={theme.text} size={24} />
          {unread > 0 ? (
            <View style={{ position: "absolute", top: -4, right: -6, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: theme.danger, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
              <Txt variant="caption" color="#FFFFFF" align="center" style={{ fontSize: 11, lineHeight: 14 }}>{unread > 9 ? "9+" : unread}</Txt>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* Balance card */}
      <View style={{ borderRadius: radius.lg, backgroundColor: theme.primary, padding: 22, gap: 14 }}>
        <Txt variant="label" color={theme.onPrimary + "B3"}>{t("home.balance")}</Txt>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Txt variant="display" color={theme.onPrimary} style={{ fontSize: 48, lineHeight: 54, fontVariant: ["tabular-nums"] }}>{formatNumber(balance, locale)}</Txt>
          <Txt color={theme.onPrimary + "CC"}>{unit(balance)}</Txt>
        </View>
        {earnMode === "visit" && target > 0 ? (
          <StampCard count={balance} target={target} label={`${formatNumber(Math.min(balance, target), locale)} / ${formatNumber(target, locale)} ${unit(target)}`} />
        ) : null}
        <Txt variant="caption" color={theme.onPrimary + "CC"}>
          {anyEligible
            ? t("home.allUnlocked")
            : next
              ? t("home.nextReward", { n: formatNumber(next.points_missing, locale), reward: pickI18n(next.name_i18n, locale) })
              : t("home.lifetime", { n: formatNumber(customer?.loyalty_accounts?.lifetime_earned ?? 0, locale) })}
        </Txt>
        <Button
          title={t("home.showCard")}
          onPress={() => router.navigate("/card")}
          icon={<QrCode color={theme.onAccent} size={18} />}
          variant="accent"
        />
      </View>

      {config?.promotions.length ? (
        <>
          <SectionHeader title={t("home.offers")} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {config.promotions.map((p) => <PromoBanner key={p.id} promo={p} />)}
          </ScrollView>
        </>
      ) : null}

      {rewards.data.length ? (
        <>
          <SectionHeader title={t("home.rewards")} action={t("common.seeAll")} onAction={() => router.navigate("/rewards")} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {rewards.data.slice(0, 6).map((r) => (
              <RewardCard key={r.reward_id} reward={r} balance={balance} compact
                onPress={() => router.push({ pathname: "/use-reward", params: { id: r.reward_id } })} />
            ))}
          </ScrollView>
        </>
      ) : null}

      <SectionHeader title={t("home.latest")} action={t("common.seeAll")} onAction={() => router.push("/history")} />
      <Card style={{ paddingVertical: 4 }}>
        {txns.data.length === 0 ? <Empty text={t("home.noActivity")} /> : txns.data.map((x, i) => (
          <View key={x.id}>
            {i > 0 ? <Divider /> : null}
            <TxnRow txn={x} />
          </View>
        ))}
      </Card>

      {nearby.length ? (
        <>
          <SectionHeader title={t("home.nearby")} action={t("common.seeAll")} onAction={() => router.navigate("/branches")} />
          {nearby.map(({ b, d }) => (
            <BranchCard key={b.id} branch={b} distanceKm={d} onPress={() => router.push({ pathname: "/branch/[id]", params: { id: b.id } })} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}
