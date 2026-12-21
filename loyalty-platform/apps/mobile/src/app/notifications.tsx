import { useEffect } from "react";
import { View } from "react-native";
import { Card, Empty, Screen, Txt } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useBrand } from "@/lib/brand";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { useNotifications } from "@/lib/use-data";

export default function NotificationsScreen() {
  const { customer } = useAuth();
  const { theme } = useBrand();
  const { t, locale } = useI18n();
  const notifs = useNotifications();
  const unreadIds = notifs.data.filter((n) => !n.read_at).map((n) => n.id).join(",");

  // Opening the inbox marks everything as read (only read_at is writable by customers).
  useEffect(() => {
    if (!customer || !unreadIds) return;
    supabase.from("notifications").update({ read_at: new Date().toISOString() })
      .eq("customer_id", customer.id).is("read_at", null).then(() => {});
  }, [customer, unreadIds]);

  return (
    <Screen edges={["bottom"]} refreshing={notifs.refreshing} onRefresh={notifs.refresh}>
      {notifs.data.length === 0 ? <Empty text={t("notif.empty")} /> : notifs.data.map((n) => (
        <Card key={n.id} style={!n.read_at ? { borderColor: theme.primary + "66" } : undefined}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Txt style={{ fontWeight: "600", flex: 1 }}>{n.title}</Txt>
            {!n.read_at ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.primary, marginTop: 6 }} /> : null}
          </View>
          <Txt>{n.body}</Txt>
          <Txt variant="caption">{formatDate(n.created_at, locale)}</Txt>
        </Card>
      ))}
    </Screen>
  );
}
