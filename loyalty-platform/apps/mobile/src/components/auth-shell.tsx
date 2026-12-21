import { Image } from "expo-image";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useBrand } from "@/lib/brand";
import { LOCALES, useI18n } from "@/lib/i18n";
import { Screen, Txt } from "./ui";

export function LanguageSwitch() {
  const { locale, setLocale } = useI18n();
  const { theme } = useBrand();
  return (
    <View style={{ flexDirection: "row", gap: 6, alignSelf: "flex-end" }}>
      {LOCALES.map((l) => (
        <Pressable
          key={l.code}
          onPress={() => setLocale(l.code)}
          accessibilityRole="button"
          accessibilityState={{ selected: locale === l.code }}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: locale === l.code ? theme.primary : "transparent" }}
        >
          <Txt variant="caption" color={locale === l.code ? theme.onPrimary : theme.muted}>{l.label}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const { config, appName, theme } = useBrand();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={["top", "bottom"]}>
        <LanguageSwitch />
        <View style={{ alignItems: "center", gap: 10, marginVertical: 12 }}>
          {config?.branding.logo_url ? (
            <Image source={{ uri: config.branding.logo_url }} style={{ width: 72, height: 72 }} contentFit="contain" />
          ) : (
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: theme.primary, alignItems: "center", justifyContent: "center" }}>
              <Txt variant="title" color={theme.onPrimary} align="center">{appName.slice(0, 1)}</Txt>
            </View>
          )}
          <Txt variant="label" align="center">{appName}</Txt>
        </View>
        <View style={{ gap: 6 }}>
          <Txt variant="title">{title}</Txt>
          {subtitle ? <Txt variant="caption">{subtitle}</Txt> : null}
        </View>
        {children}
      </Screen>
    </KeyboardAvoidingView>
  );
}
