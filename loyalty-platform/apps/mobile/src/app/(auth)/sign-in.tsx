import { Link, router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AuthShell } from "@/components/auth-shell";
import { Button, family, Field, Notice, Txt } from "@/components/ui";
import { config } from "@/lib/config";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

type Mode = "password" | "email-code" | "phone-code";

export default function SignIn() {
  const { t, locale, rtl } = useI18n();
  const [mode, setMode] = useState<Mode>("password");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      if (mode === "password") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) throw error;
        // The root layout switches to the app once the session is set.
      } else if (mode === "email-code") {
        const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } });
        if (error) throw error;
        router.push({ pathname: "/verify", params: { kind: "email", email: email.trim().toLowerCase() } });
      } else {
        const { data: e164 } = await supabase.rpc("normalize_phone", { p_phone: phone });
        if (!e164) throw new Error("INVALID_PHONE");
        const { error } = await supabase.auth.signInWithOtp({ phone: e164 as string, options: { shouldCreateUser: false } });
        if (error) throw error;
        router.push({ pathname: "/verify", params: { kind: "sms", phone: e164 as string } });
      }
    } catch (e) {
      setError(errorMessage(e, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t("auth.signIn")}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {mode === "phone-code" ? (
        <Field label={t("auth.phone")} hint={t("auth.phoneHint")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      ) : (
        <Field label={t("auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      )}
      {mode === "password" ? (
        <Field label={t("auth.password")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={submit} />
      ) : null}
      <Button
        title={mode === "password" ? t("auth.signIn") : t("auth.sendCode")}
        onPress={submit}
        loading={busy}
        disabled={mode === "phone-code" ? phone.length < 8 : !email.includes("@") || (mode === "password" && password.length < 6)}
      />
      <View style={{ gap: 4 }}>
        {mode !== "password" ? <Button variant="ghost" title={t("auth.withPassword")} onPress={() => setMode("password")} /> : null}
        {mode !== "email-code" ? <Button variant="ghost" title={t("auth.withCode")} onPress={() => setMode("email-code")} /> : null}
        {config.phoneOtp && mode !== "phone-code" ? <Button variant="ghost" title={t("auth.withPhone")} onPress={() => setMode("phone-code")} /> : null}
        <Button variant="ghost" title={t("auth.forgot")} onPress={() => router.push({ pathname: "/forgot", params: { email } })} />
      </View>
      <Txt variant="caption" align="center">
        {t("auth.noAccount")} <Link href="/sign-up" replace style={{ fontFamily: family("600", rtl) }}>{t("auth.signUp")}</Link>
      </Txt>
    </AuthShell>
  );
}
