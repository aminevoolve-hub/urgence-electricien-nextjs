import { Tabs } from "expo-router/tabs";
import { Gift, Home, MapPin, QrCode, User } from "lucide-react-native";
import { Platform, View } from "react-native";
import { Button, family, Screen, Txt } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useBrand } from "@/lib/brand";
import { useI18n } from "@/lib/i18n";

function AccountUnavailable({ suspended }: { suspended: boolean }) {
  const { t } = useI18n();
  const { signOut, refresh } = useAuth();
  return (
    <Screen scroll={false} edges={["top", "bottom"]} style={{ justifyContent: "center" }}>
      <View style={{ gap: 12 }}>
        <Txt variant="title">{suspended ? t("suspended.title") : t("common.loading")}</Txt>
        {suspended ? <Txt>{t("suspended.body")}</Txt> : null}
        <Button title={t("common.retry")} variant="secondary" onPress={refresh} />
        <Button title={t("profile.signOut")} variant="ghost" onPress={signOut} />
      </View>
    </Screen>
  );
}

export default function TabsLayout() {
  const { theme } = useBrand();
  const { t, rtl } = useI18n();
  const { customer } = useAuth();

  if (!customer || customer.status !== "active") return <AccountUnavailable suspended={customer?.status === "suspended"} />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.border, direction: rtl ? "rtl" : "ltr", ...(Platform.OS === "web" ? { height: 60, paddingBottom: 6 } : null) },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontFamily: family("500", rtl) },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tabs.home"), tabBarIcon: ({ color, size }) => <Home color={color} size={size} /> }} />
      <Tabs.Screen name="card" options={{ title: t("tabs.card"), tabBarIcon: ({ color, size }) => <QrCode color={color} size={size} /> }} />
      <Tabs.Screen name="rewards" options={{ title: t("tabs.rewards"), tabBarIcon: ({ color, size }) => <Gift color={color} size={size} /> }} />
      <Tabs.Screen name="branches" options={{ title: t("tabs.branches"), tabBarIcon: ({ color, size }) => <MapPin color={color} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: t("tabs.profile"), tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }} />
    </Tabs>
  );
}
