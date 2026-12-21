import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Button, Field, Notice, Screen, Txt } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { unregisterPush } from "@/lib/push";
import { supabase } from "@/lib/supabase";

export default function DeleteAccount() {
  const { customer, signOut } = useAuth();
  const { t, locale } = useI18n();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const customerId = customer?.id;
  useFocusEffect(useCallback(() => {
    if (!customerId) return;
    supabase.from("account_deletion_requests").select("requested_at").eq("customer_id", customerId).eq("status", "pending")
      .maybeSingle().then(({ data }) => setPending(data?.requested_at ?? null));
  }, [customerId]));

  async function submit() {
    setBusy(true); setError(null);
    const { error } = await supabase.rpc("request_account_deletion", { p_reason: reason.trim() || null });
    setBusy(false);
    if (error) { setError(errorMessage(error, locale)); return; }
    setPending(new Date().toISOString());
  }

  return (
    <Screen edges={["bottom"]}>
      <Txt>{t("delete.body")}</Txt>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {pending ? (
        <>
          <Notice tone="success">{t("delete.pending", { date: formatDate(pending, locale, false) })}</Notice>
          <Button variant="secondary" title={t("profile.signOut")} onPress={async () => { await unregisterPush(); await signOut(); }} />
        </>
      ) : (
        <>
          <Field label={t("delete.reason")} value={reason} onChangeText={setReason} multiline style={{ minHeight: 90, textAlignVertical: "top", paddingTop: 12 }} />
          <Button variant="danger" title={t("delete.confirm")} onPress={submit} loading={busy} />
        </>
      )}
    </Screen>
  );
}
