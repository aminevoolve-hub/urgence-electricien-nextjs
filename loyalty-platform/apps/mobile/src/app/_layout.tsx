import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Loading } from "@/components/ui";
import { AuthProvider, useAuth } from "@/lib/auth";
import { BrandProvider, useBrand } from "@/lib/brand";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { registerForPush } from "@/lib/push";

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { session, initializing, customer } = useAuth();
  const { theme } = useBrand();
  const { t } = useI18n();

  useEffect(() => {
    if (!initializing) SplashScreen.hideAsync();
  }, [initializing]);

  // Register this device for push once signed in (no prompt here: the prompt
  // is shown from the notification preferences screen or after sign-up).
  useEffect(() => {
    if (customer?.id) registerForPush(false).catch(() => {});
  }, [customer?.id]);

  if (initializing) return <Loading />;

  const header = {
    headerShown: true,
    headerStyle: { backgroundColor: theme.background },
    headerTintColor: theme.text,
    headerShadowVisible: false,
    headerBackButtonDisplayMode: "minimal" as const,
  };

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="history" options={{ ...header, title: t("history.title") }} />
          <Stack.Screen name="notifications" options={{ ...header, title: t("notif.title") }} />
          <Stack.Screen name="edit-profile" options={{ ...header, title: t("profile.edit") }} />
          <Stack.Screen name="preferences" options={{ ...header, title: t("profile.preferences") }} />
          <Stack.Screen name="delete-account" options={{ ...header, title: t("delete.title") }} />
          <Stack.Screen name="branch/[id]" options={{ ...header, title: "" }} />
          <Stack.Screen name="use-reward" options={{ ...header, presentation: "modal", title: t("card.title") }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <I18nProvider>
      <BrandProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </BrandProvider>
    </I18nProvider>
  );
}
