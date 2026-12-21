import { useEffect, useState } from "react";
import { Button, Card, Divider, Notice, Screen, ToggleRow, Txt } from "@/components/ui";
import { useAuth, type Customer } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { pushPermission, registerForPush, type PushState } from "@/lib/push";
import { supabase } from "@/lib/supabase";

type Prefs = Pick<Customer, "notify_points" | "notify_rewards" | "notify_offers" | "marketing_consent">;

export default function Preferences() {
  const { customer, refresh } = useAuth();
  const { t } = useI18n();
  const [push, setPush] = useState<PushState>("undetermined");
  const [saving, setSaving] = useState(false);

  useEffect(() => { pushPermission().then(setPush); }, []);

  async function update(patch: Partial<Prefs>) {
    if (!customer) return;
    setSaving(true);
    // Consent changes are timestamped and audited by a database trigger.
    await supabase.from("customers").update(patch).eq("id", customer.id);
    await refresh();
    setSaving(false);
  }

  if (!customer) return null;
  return (
    <Screen edges={["bottom"]}>
      <Card>
        <Txt variant="heading">{t("prefs.push")}</Txt>
        <Txt variant="caption">{push === "granted" ? t("prefs.pushOn") : push === "unsupported" ? "—" : t("prefs.pushOff")}</Txt>
        {push !== "granted" && push !== "unsupported" ? (
          <Button variant="secondary" title={t("prefs.enablePush")} onPress={async () => setPush(await registerForPush(true))} />
        ) : null}
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        <ToggleRow label={t("prefs.points")} value={customer.notify_points} disabled={saving} onChange={(v) => update({ notify_points: v })} />
        <Divider />
        <ToggleRow label={t("prefs.rewards")} value={customer.notify_rewards} disabled={saving} onChange={(v) => update({ notify_rewards: v })} />
        <Divider />
        <ToggleRow label={t("prefs.offers")} value={customer.notify_offers} disabled={saving || !customer.marketing_consent} onChange={(v) => update({ notify_offers: v })} />
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        <ToggleRow
          label={t("prefs.marketing")}
          value={customer.marketing_consent}
          disabled={saving}
          onChange={(v) => update(v ? { marketing_consent: true, notify_offers: true } : { marketing_consent: false, notify_offers: false })}
        />
      </Card>
      <Notice>{t("prefs.marketingHelp")}</Notice>
    </Screen>
  );
}
