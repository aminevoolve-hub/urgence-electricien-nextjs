import { router } from "expo-router";
import { View } from "react-native";
import { LanguageSwitch } from "@/components/auth-shell";
import { Button, Screen, Txt } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { formatMad } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export default function Welcome() {
  const { appName, config, theme, error, reload } = useBrand();
  const { t, locale } = useI18n();
  const rule = config?.loyalty;
  return (
    <Screen scroll={false} edges={["top", "bottom"]} style={{ justifyContent: "space-between" }}>
      <LanguageSwitch />
      <View style={{ gap: 14 }}>
        <Txt variant="label" color={theme.accent}>{config?.organization.name ?? ""}</Txt>
        <Txt variant="display">{appName}</Txt>
        <Txt style={{ fontSize: 17, lineHeight: 24 }}>{t("auth.tagline")}</Txt>
        {rule ? (
          <Txt variant="caption">
            {t(rule.points_per_step > 1 ? "home.rulePlural" : "home.rule", { mad: formatMad(Number(rule.mad_per_point), locale), pts: rule.points_per_step })}
          </Txt>
        ) : null}
      </View>
      <View style={{ gap: 10 }}>
        {error && !config ? <Button title={t("common.retry")} variant="secondary" onPress={reload} /> : null}
        <Button title={t("auth.signUp")} onPress={() => router.push("/sign-up")} disabled={!config} />
        <Button title={t("auth.signIn")} variant="secondary" onPress={() => router.push("/sign-in")} disabled={!config} />
      </View>
    </Screen>
  );
}
