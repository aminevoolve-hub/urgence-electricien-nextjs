import { Image } from "expo-image";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { LanguageSwitch } from "@/components/auth-shell";
import { Logotype } from "@/components/logo";
import { Button, fonts, Screen, Txt } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { formatMad } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const cat = require("../../../assets/images/cat-cup.png");

/** First screen: the brand's own world (quince.ma), plum with crème type and the cat-in-a-cup sticker. */
export default function Welcome() {
  const { appName, config, theme, error, reload } = useBrand();
  const { t, locale, rtl } = useI18n();
  const rule = config?.loyalty;
  const on = theme.onPrimary;
  return (
    <Screen scroll={false} edges={["top", "bottom"]} background={theme.primary} style={{ justifyContent: "space-between" }}>
      <StatusBar style="light" />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Logotype height={34} color={on} label={appName} />
        <LanguageSwitch onDark />
      </View>

      <View style={{ alignItems: "center" }}>
        <Image source={cat} style={{ width: 260, height: 206 }} contentFit="contain" accessibilityIgnoresInvertColors />
        {rtl ? null : (
          <Txt
            align="center"
            color={theme.accent}
            style={{ fontFamily: fonts.hand, fontSize: 24, lineHeight: 28, marginTop: 6, transform: [{ rotate: "-4deg" }] }}
          >
            coffee & chocolate, slowly.
          </Txt>
        )}
      </View>

      <View style={{ gap: 12 }}>
        <Txt variant="label" color={theme.accent}>{config?.organization.name ?? appName}</Txt>
        <Txt variant="display" color={on} style={rtl ? undefined : { fontSize: 46, lineHeight: 48 }}>{t("auth.headline")}</Txt>
        <Txt color={on} style={{ fontSize: 17, lineHeight: 24, opacity: 0.9 }}>{t("auth.tagline")}</Txt>
        {rule ? (
          <Txt variant="caption" color={on} style={{ opacity: 0.75 }}>
            {t(rule.points_per_step > 1 ? "home.rulePlural" : "home.rule", { mad: formatMad(Number(rule.mad_per_point), locale), pts: rule.points_per_step })}
          </Txt>
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        {error && !config ? <Button title={t("common.retry")} variant="inverse" onPress={reload} /> : null}
        <Button title={t("auth.signUp")} variant="accent" onPress={() => router.push("/sign-up")} disabled={!config} />
        <Button title={t("auth.signIn")} variant="inverse" onPress={() => router.push("/sign-in")} disabled={!config} />
      </View>
    </Screen>
  );
}
