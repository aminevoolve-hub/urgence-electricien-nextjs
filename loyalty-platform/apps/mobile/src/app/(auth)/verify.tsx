import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, Field, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

/** One-time code verification: sign-up confirmation, email sign-in code or SMS code. */
export default function Verify() {
  const { kind, email, phone } = useLocalSearchParams<{ kind: "signup" | "email" | "sms"; email?: string; phone?: string }>();
  const { t, locale } = useI18n();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    const id = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, []);

  async function verify() {
    setBusy(true); setError(null);
    const { error } = kind === "sms"
      ? await supabase.auth.verifyOtp({ phone: phone!, token: code.trim(), type: "sms" })
      : await supabase.auth.verifyOtp({ email: email!, token: code.trim(), type: kind === "signup" ? "signup" : "email" });
    setBusy(false);
    if (error) setError(errorMessage(error, locale));
    // On success the session is stored and the root layout opens the app.
  }

  async function resend() {
    setError(null); setInfo(null);
    const { error } = kind === "signup"
      ? await supabase.auth.resend({ type: "signup", email: email! })
      : kind === "sms"
        ? await supabase.auth.signInWithOtp({ phone: phone!, options: { shouldCreateUser: false } })
        : await supabase.auth.signInWithOtp({ email: email!, options: { shouldCreateUser: false } });
    if (error) setError(errorMessage(error, locale));
    else { setInfo(t("auth.resent")); setCooldown(60); }
  }

  return (
    <AuthShell
      title={t("auth.otpTitle")}
      subtitle={kind === "sms" ? t("auth.otpPhoneBody", { phone: phone ?? "" }) : t("auth.otpBody", { email: email ?? "" })}
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {info ? <Notice tone="success">{info}</Notice> : null}
      <Field
        label={t("auth.code")}
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 8))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        style={{ fontSize: 24, letterSpacing: 8, textAlign: "center" }}
        onSubmitEditing={verify}
      />
      <Button title={t("auth.verify")} onPress={verify} loading={busy} disabled={code.length < 6} />
      <Button variant="ghost" title={cooldown > 0 ? `${t("auth.resend")} (${cooldown})` : t("auth.resend")} onPress={resend} disabled={cooldown > 0} />
    </AuthShell>
  );
}
