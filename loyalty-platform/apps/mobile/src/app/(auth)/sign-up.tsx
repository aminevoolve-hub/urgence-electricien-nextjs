import { Link, router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { AuthShell } from "@/components/auth-shell";
import { Button, family, Field, Notice, ToggleRow, Txt } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { config } from "@/lib/config";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

export default function SignUp() {
  const { t, locale, rtl } = useI18n();
  const { config: app } = useBrand();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = fullName.trim().length >= 2 && phone.replace(/\D/g, "").length >= 9 && /.+@.+\..+/.test(email) && password.length >= 8;

  async function submit() {
    setBusy(true); setError(null);
    try {
      // Validate the phone number server-side (same normalisation as the database).
      const { data: e164 } = await supabase.rpc("normalize_phone", { p_phone: phone });
      if (!e164) throw new Error("INVALID_PHONE");
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          // Read by the handle_new_user() trigger, which creates the customer
          // and loyalty account (and the welcome bonus) server-side.
          data: { account_type: "customer", org_slug: config.orgSlug, full_name: fullName.trim(), phone: e164, locale, marketing_consent: consent },
        },
      });
      if (error) throw error;
      // An existing, confirmed email returns a user without identities.
      if (data.user && data.user.identities?.length === 0) throw new Error("EMAIL_ALREADY_REGISTERED");
      if (!data.session) router.push({ pathname: "/verify", params: { kind: "signup", email: cleanEmail } });
    } catch (e) {
      setError(errorMessage(e, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t("auth.signUp")}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Field label={t("auth.fullName")} value={fullName} onChangeText={setFullName} autoComplete="name" textContentType="name" />
      <Field label={t("auth.phone")} hint={t("auth.phoneHint")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <Field label={t("auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <Field label={t("auth.password")} hint={t("auth.passwordRule")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      <ToggleRow label={t("auth.consent")} value={consent} onChange={setConsent} />
      <Button title={t("auth.signUp")} onPress={submit} loading={busy} disabled={!valid} />
      <Txt variant="caption" align="center">{t("auth.terms")}</Txt>
      {app?.branding.terms_url ? <Button variant="ghost" title={t("profile.terms")} onPress={() => Linking.openURL(app.branding.terms_url!)} /> : null}
      {app?.branding.privacy_url ? <Button variant="ghost" title={t("profile.privacy")} onPress={() => Linking.openURL(app.branding.privacy_url!)} /> : null}
      <Txt variant="caption" align="center">
        {t("auth.haveAccount")} <Link href="/sign-in" replace style={{ fontFamily: family("600", rtl) }}>{t("auth.signIn")}</Link>
      </Txt>
    </AuthShell>
  );
}
