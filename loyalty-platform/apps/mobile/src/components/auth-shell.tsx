import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useBrand } from "@/lib/brand";
import { LOCALES, useI18n } from "@/lib/i18n";
import { Logotype } from "./logo";
import { Screen, Txt } from "./ui";

/** Locale pills. onDark: for use on the primary colour (welcome screen). */
export function LanguageSwitch({ onDark = false }: { onDark?: boolean }) {
  const { locale, setLocale } = useI18n();
  const { theme } = useBrand();
  const activeBg = onDark ? theme.accent : theme.primary;
  const activeFg = onDark ? theme.onAccent : theme.onPrimary;
  const idleFg = onDark ? theme.onPrimary : theme.muted;
  return (
    <View style={{ flexDirection: "row", gap: 6, alignSelf: "flex-end" }}>
      {LOCALES.map((l) => (
        <Pressable
          key={l.code}
          onPress={() => setLocale(l.code)}
          accessibilityRole="button"
          accessibilityState={{ selected: locale === l.code }}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: locale === l.code ? activeBg : "transparent" }}
        >
          <Txt variant="caption" color={locale === l.code ? activeFg : idleFg}>{l.label}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const { appName, theme } = useBrand();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={["top", "bottom"]}>
        <LanguageSwitch />
        <View style={{ alignItems: "center", marginVertical: 18 }}>
          <Logotype height={44} color={theme.primary} label={appName} />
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
