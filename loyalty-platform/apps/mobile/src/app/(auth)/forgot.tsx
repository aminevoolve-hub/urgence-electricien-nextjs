import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, Field, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

/**
 * Password recovery with a one-time code (no deep link needed):
 * 1. request a code by email, 2. enter code + new password.
 */
export default function Forgot() {
  const params = useLocalSearchParams<{ email?: string }>();
  const { t, locale } = useI18n();
  const [email, setEmail] = useState(params.email ?? "");
  const [step, setStep] = useState<"request" | "reset">("request");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function request() {
    setBusy(true); setError(null);
    // Always move on (do not reveal whether the email exists).
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
    setBusy(false);
    if (error && /rate/i.test(error.message)) { setError(errorMessage(error, locale)); return; }
    setStep("reset");
  }

  async function reset() {
    setBusy(true); setError(null);
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "recovery" });
      if (error) throw error;
      const { error: e2 } = await supabase.auth.updateUser({ password });
      if (e2) throw e2;
      // The session is now active: the root layout opens the app.
    } catch (e) {
      setError(errorMessage(e, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t("auth.resetTitle")} subtitle={step === "request" ? t("auth.resetBody") : t("auth.otpBody", { email })}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {step === "request" ? (
        <>
          <Field label={t("auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Button title={t("auth.sendCode")} onPress={request} loading={busy} disabled={!email.includes("@")} />
        </>
      ) : (
        <>
          <Field label={t("auth.code")} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 8))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
          <Field label={t("auth.newPassword")} hint={t("auth.passwordRule")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
          <Button title={t("common.save")} onPress={reset} loading={busy} disabled={code.length < 6 || password.length < 8} />
        </>
      )}
    </AuthShell>
  );
}
