import { View } from "react-native";
import { QrCard } from "@/components/qr-card";
import { Screen, Txt } from "@/components/ui";
import { useAuth, useRefreshOnFocus } from "@/lib/auth";
import { useBrand } from "@/lib/brand";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export default function CardScreen() {
  const { customer } = useAuth();
  const { appName, theme } = useBrand();
  const { t, locale, unit } = useI18n();
  useRefreshOnFocus();
  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Txt variant="label" color={theme.primary}>{appName}</Txt>
        <Txt variant="title">{t("card.title")}</Txt>
        <Txt variant="caption">{t("card.instructions")}</Txt>
      </View>
      <QrCard size={240} />
      <View style={{ alignItems: "center", gap: 2 }}>
        <Txt variant="heading" align="center">{customer?.full_name}</Txt>
        <Txt variant="caption" align="center">
          {formatNumber(customer?.loyalty_accounts?.points_balance ?? 0, locale)} {unit(customer?.loyalty_accounts?.points_balance ?? 0)}
        </Txt>
      </View>
      <Txt variant="caption" align="center">{t("card.brightness")}</Txt>
    </Screen>
  );
}
