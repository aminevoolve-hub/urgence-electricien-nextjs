import { router } from "expo-router";
import { Bell, ChevronRight, FileText, History, Languages, LogOut, Mail, Pencil, Shield, SlidersHorizontal, Trash2 } from "lucide-react-native";
import { Linking, Pressable, View } from "react-native";
import { Card, Divider, ListRow, Screen, Txt } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useBrand } from "@/lib/brand";
import { formatDate } from "@/lib/format";
import { LOCALES, useI18n } from "@/lib/i18n";
import { unregisterPush } from "@/lib/push";
import { supabase } from "@/lib/supabase";

export default function ProfileScreen() {
  const { customer, signOut } = useAuth();
  const { theme, config } = useBrand();
  const { t, locale, setLocale, rtl } = useI18n();
  const chevron = <ChevronRight color={theme.muted} size={18} style={rtl ? { transform: [{ scaleX: -1 }] } : undefined} />;
  const icon = (I: typeof Bell, color = theme.text) => <I color={color} size={20} />;
  const b = config?.branding;

  async function changeLocale(l: typeof locale) {
    setLocale(l);
    // Notifications are written server-side in the customer's language.
    if (customer) await supabase.from("customers").update({ locale: l }).eq("id", customer.id);
  }

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Txt variant="title">{customer?.full_name}</Txt>
        <Txt variant="caption">{customer?.email}{customer?.phone ? ` · ${customer.phone}` : ""}</Txt>
        {customer ? <Txt variant="caption">{t("profile.member", { date: formatDate(customer.created_at, locale, false) })}</Txt> : null}
      </View>

      <Card style={{ paddingVertical: 0 }}>
        <ListRow icon={icon(Pencil)} title={t("profile.edit")} onPress={() => router.push("/edit-profile")} right={chevron} />
        <Divider />
        <ListRow icon={icon(History)} title={t("profile.history")} onPress={() => router.push("/history")} right={chevron} />
        <Divider />
        <ListRow icon={icon(Bell)} title={t("profile.notifications")} onPress={() => router.push("/notifications")} right={chevron} />
        <Divider />
        <ListRow icon={icon(SlidersHorizontal)} title={t("profile.preferences")} onPress={() => router.push("/preferences")} right={chevron} />
      </Card>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {icon(Languages)}
          <Txt style={{ fontWeight: "500" }}>{t("profile.language")}</Txt>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {LOCALES.map((l) => (
            <Pressable
              key={l.code}
              onPress={() => changeLocale(l.code)}
              accessibilityRole="button"
              accessibilityState={{ selected: l.code === locale }}
              style={{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center", borderWidth: 1,
                borderColor: l.code === locale ? theme.primary : theme.border, backgroundColor: l.code === locale ? theme.primary : "transparent" }}
            >
              <Txt align="center" color={l.code === locale ? theme.onPrimary : theme.text}>{l.label}</Txt>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card style={{ paddingVertical: 0 }}>
        {b?.support_email || b?.support_phone ? (
          <ListRow icon={icon(Mail)} title={t("profile.support")} subtitle={[b.support_email, b.support_phone].filter(Boolean).join(" · ")}
            onPress={() => Linking.openURL(b.support_email ? `mailto:${b.support_email}` : `tel:${b.support_phone}`)} right={chevron} />
        ) : null}
        {b?.privacy_url ? (<><Divider /><ListRow icon={icon(Shield)} title={t("profile.privacy")} onPress={() => Linking.openURL(b.privacy_url!)} right={chevron} /></>) : null}
        {b?.terms_url ? (<><Divider /><ListRow icon={icon(FileText)} title={t("profile.terms")} onPress={() => Linking.openURL(b.terms_url!)} right={chevron} /></>) : null}
      </Card>

      <Card style={{ paddingVertical: 0 }}>
        <ListRow icon={icon(LogOut)} title={t("profile.signOut")} onPress={async () => { await unregisterPush(); await signOut(); }} />
        <Divider />
        <ListRow icon={icon(Trash2, theme.danger)} title={t("profile.delete")} danger onPress={() => router.push("/delete-account")} />
      </Card>
    </Screen>
  );
}
