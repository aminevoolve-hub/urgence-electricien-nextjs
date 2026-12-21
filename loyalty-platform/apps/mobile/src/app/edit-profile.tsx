import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Field, Notice, Screen, Txt } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useBrand } from "@/lib/brand";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

export default function EditProfile() {
  const { customer, refresh } = useAuth();
  const { config, theme } = useBrand();
  const { t, locale } = useI18n();
  const [fullName, setFullName] = useState(customer?.full_name ?? "");
  const [birthDate, setBirthDate] = useState(customer?.birth_date ?? "");
  const [branchId, setBranchId] = useState<string | null>(customer?.preferred_branch_id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validDate = birthDate === "" || (/^\d{4}-\d{2}-\d{2}$/.test(birthDate) && !Number.isNaN(Date.parse(birthDate)));

  async function save() {
    if (!customer) return;
    setBusy(true); setError(null);
    // Only self-service columns are writable (column-level grants); points,
    // status and member code can never be changed from the app.
    const { error } = await supabase.from("customers").update({
      full_name: fullName.trim(),
      birth_date: birthDate || null,
      preferred_branch_id: branchId,
    }).eq("id", customer.id);
    setBusy(false);
    if (error) { setError(errorMessage(error, locale)); return; }
    await refresh();
    router.back();
  }

  return (
    <Screen edges={["bottom"]}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Field label={t("auth.fullName")} value={fullName} onChangeText={setFullName} autoComplete="name" />
      <Field label={t("profile.birthDate")} value={birthDate} onChangeText={setBirthDate} placeholder="1990-05-21"
        keyboardType="numbers-and-punctuation" error={validDate ? null : "YYYY-MM-DD"} />
      <Field label={t("auth.email")} value={customer?.email ?? ""} editable={false} hint={t("profile.emailReadonly")} />
      <Txt variant="label">{t("profile.preferredBranch")}</Txt>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[{ id: null as string | null, name: t("profile.none") }, ...(config?.branches ?? [])].map((b) => {
          const selected = b.id === branchId;
          return (
            <Pressable key={b.id ?? "none"} onPress={() => setBranchId(b.id)} accessibilityRole="button" accessibilityState={{ selected }}
              style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1,
                borderColor: selected ? theme.primary : theme.border, backgroundColor: selected ? theme.primary : theme.surface }}>
              <Txt variant="caption" color={selected ? theme.onPrimary : theme.text}>{b.name}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Button title={t("common.save")} onPress={save} loading={busy} disabled={fullName.trim().length < 2 || !validDate} />
    </Screen>
  );
}
