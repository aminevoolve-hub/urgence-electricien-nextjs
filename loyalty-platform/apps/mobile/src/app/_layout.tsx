import { Anton_400Regular } from "@expo-google-fonts/anton/400Regular";
import { CaveatBrush_400Regular } from "@expo-google-fonts/caveat-brush/400Regular";
import { Jost_400Regular } from "@expo-google-fonts/jost/400Regular";
import { Jost_500Medium } from "@expo-google-fonts/jost/500Medium";
import { Jost_600SemiBold } from "@expo-google-fonts/jost/600SemiBold";
import { ReadexPro_400Regular } from "@expo-google-fonts/readex-pro/400Regular";
import { ReadexPro_700Bold } from "@expo-google-fonts/readex-pro/700Bold";
import { SpecialElite_400Regular } from "@expo-google-fonts/special-elite/400Regular";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { fonts, Loading } from "@/components/ui";
import { AuthProvider, useAuth } from "@/lib/auth";
import { BrandProvider, useBrand } from "@/lib/brand";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { registerForPush } from "@/lib/push";

SplashScreen.preventAutoHideAsync();

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { session, initializing, customer } = useAuth();
  const { theme } = useBrand();
  const { t } = useI18n();
  const ready = !initializing && fontsReady;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // Register this device for push once signed in (no prompt here: the prompt
  // is shown from the notification preferences screen or after sign-up).
  useEffect(() => {
    if (customer?.id) registerForPush(false).catch(() => {});
  }, [customer?.id]);

  if (!ready) return <Loading />;

  const header = {
    headerShown: true,
    headerStyle: { backgroundColor: theme.background },
    headerTintColor: theme.text,
    headerTitleStyle: { fontFamily: fonts.semibold },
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
  // Quince's typefaces (as on quince.ma). A font that fails to load falls back
  // to the system face rather than blocking the app.
  const [loaded, error] = useFonts({
    Anton_400Regular, Jost_400Regular, Jost_500Medium, Jost_600SemiBold,
    SpecialElite_400Regular, CaveatBrush_400Regular, ReadexPro_400Regular, ReadexPro_700Bold,
  });
  return (
    <I18nProvider>
      <BrandProvider>
        <AuthProvider>
          <RootNavigator fontsReady={loaded || !!error} />
        </AuthProvider>
      </BrandProvider>
    </I18nProvider>
  );
}
