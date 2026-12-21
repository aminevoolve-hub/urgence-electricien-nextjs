import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { useAuth } from "@/lib/auth";
import { useBrand } from "@/lib/brand";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { Txt, radius } from "./ui";

type Token = { payload: string; expires_at: string; ttl_seconds: number; member_code: string };

/**
 * The customer's loyalty QR code. The payload is an opaque, short-lived random
 * token issued by the server (issue_qr_token) — it contains no personal data
 * and is useless once expired. It is refreshed automatically before expiry and
 * whenever the app returns to the foreground.
 */
export function QrCard({ size = 220 }: { size?: number }) {
  const { theme } = useBrand();
  const { t } = useI18n();
  const { customer } = useAuth();
  const [token, setToken] = useState<Token | null>(null);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const loading = useRef(false);

  const issue = useCallback(async () => {
    if (loading.current || !customer) return;
    loading.current = true;
    const { data, error } = await supabase.rpc("issue_qr_token", { p_org: customer.organization_id });
    loading.current = false;
    if (error || !data) { setOffline(true); return; }
    setOffline(false);
    setToken(data as Token);
  }, [customer]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async: state is only set once the request resolves
    issue();
  }, [issue]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") issue(); });
    return () => { clearInterval(id); sub.remove(); };
  }, [issue]);

  const remaining = token ? Math.max(0, Math.round((new Date(token.expires_at).getTime() - now) / 1000)) : 0;

  // Renew 20 seconds before expiry so a code being scanned is never stale.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async: state is only set once the request resolves
    if (token && remaining <= 20) issue();
  }, [token, remaining, issue]);

  const memberCode = token?.member_code ?? customer?.member_code ?? "";

  return (
    <View style={{ alignItems: "center", gap: 14 }}>
      <View
        style={{ padding: 18, borderRadius: radius.lg, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: theme.border }}
        accessible
        accessibilityLabel={t("card.title")}
      >
        {token && !offline ? (
          <QRCode value={token.payload} size={size} ecl="M" color="#111111" backgroundColor="#FFFFFF" />
        ) : (
          <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", padding: 12 }}>
            <Txt variant="caption" align="center">{offline ? t("card.offline") : t("common.loading")}</Txt>
          </View>
        )}
      </View>
      <View style={{ alignItems: "center", gap: 2 }}>
        <Txt variant="label">{t("card.memberCode")}</Txt>
        <Txt variant="title" style={{ letterSpacing: 2, fontFamily: undefined, fontVariant: ["tabular-nums"] }} align="center">{memberCode}</Txt>
        {token && !offline ? (
          <Txt variant="caption" align="center">{remaining > 20 ? t("card.refreshIn", { s: remaining - 20 }) : t("card.refreshing")}</Txt>
        ) : null}
      </View>
    </View>
  );
}
