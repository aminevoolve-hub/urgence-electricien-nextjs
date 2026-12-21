import { View } from "react-native";
import { TxnRow } from "@/components/txn-row";
import { Card, Divider, Empty, Screen, Txt } from "@/components/ui";
import { useAuth, useRefreshOnFocus } from "@/lib/auth";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useTransactions } from "@/lib/use-data";

export default function HistoryScreen() {
  const { customer } = useAuth();
  const { t, locale } = useI18n();
  const txns = useTransactions(200);
  useRefreshOnFocus();
  const acc = customer?.loyalty_accounts;
  return (
    <Screen edges={["bottom"]} refreshing={txns.refreshing} onRefresh={txns.refresh}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Card style={{ flex: 1 }}>
          <Txt variant="label">{t("history.type.earn")}</Txt>
          <Txt variant="title">+{formatNumber(acc?.lifetime_earned ?? 0, locale)}</Txt>
        </Card>
        <Card style={{ flex: 1 }}>
          <Txt variant="label">{t("history.type.redeem")}</Txt>
          <Txt variant="title">−{formatNumber(acc?.lifetime_redeemed ?? 0, locale)}</Txt>
        </Card>
      </View>
      <Card style={{ paddingVertical: 4 }}>
        {txns.data.length === 0 ? <Empty text={t("history.empty")} /> : txns.data.map((x, i) => (
          <View key={x.id}>{i > 0 ? <Divider /> : null}<TxnRow txn={x} /></View>
        ))}
      </Card>
    </Screen>
  );
}
