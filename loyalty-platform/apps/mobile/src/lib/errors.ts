import type { Locale } from "./i18n";

type Msgs = Record<string, Record<Locale, string>>;

const MESSAGES: Msgs = {
  PHONE_ALREADY_REGISTERED: { fr: "Ce numéro est déjà associé à un compte.", ar: "هذا الرقم مرتبط بحساب آخر.", en: "This phone number is already registered." },
  EMAIL_ALREADY_REGISTERED: { fr: "Cet e-mail est déjà utilisé.", ar: "هذا البريد الإلكتروني مستعمل.", en: "This email is already in use." },
  INVALID_PHONE: { fr: "Numéro de téléphone invalide.", ar: "رقم الهاتف غير صالح.", en: "Invalid phone number." },
  INVALID_CREDENTIALS: { fr: "E-mail ou mot de passe incorrect.", ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة.", en: "Incorrect email or password." },
  INVALID_CODE: { fr: "Code invalide ou expiré.", ar: "الرمز غير صالح أو منتهي الصلاحية.", en: "Invalid or expired code." },
  WEAK_PASSWORD: { fr: "Mot de passe trop faible (8 caractères minimum).", ar: "كلمة المرور ضعيفة (8 أحرف على الأقل).", en: "Password too weak (at least 8 characters)." },
  RATE_LIMITED: { fr: "Trop de tentatives. Réessayez dans un instant.", ar: "محاولات كثيرة. حاول بعد قليل.", en: "Too many attempts. Please try again shortly." },
  ACCOUNT_SUSPENDED: { fr: "Votre compte est suspendu. Contactez-nous.", ar: "حسابك موقوف. تواصل معنا.", en: "Your account is suspended. Please contact us." },
  DELETION_ALREADY_REQUESTED: { fr: "Une demande de suppression est déjà en cours.", ar: "طلب الحذف قيد المعالجة.", en: "A deletion request is already pending." },
  NETWORK: { fr: "Connexion impossible. Vérifiez votre réseau.", ar: "تعذر الاتصال. تحقق من الشبكة.", en: "Cannot connect. Check your network." },
  UNKNOWN: { fr: "Une erreur est survenue.", ar: "حدث خطأ.", en: "Something went wrong." },
};

/** Normalise Supabase Auth / PostgREST errors into one of our codes. */
export function errorCode(err: unknown): string {
  const e = err as { message?: string; code?: string; status?: number } | null;
  const msg = e?.message ?? String(err ?? "");
  const known = /\b([A-Z][A-Z_]{3,})\b/.exec(msg)?.[1];
  if (known && MESSAGES[known]) return known;
  if (/invalid login credentials/i.test(msg)) return "INVALID_CREDENTIALS";
  if (/already registered|already been registered|user_already_exists/i.test(msg) || e?.code === "user_already_exists") return "EMAIL_ALREADY_REGISTERED";
  if (/token has expired|invalid.*(otp|token)|otp_expired/i.test(msg)) return "INVALID_CODE";
  if (/password/i.test(msg) && /(weak|at least|short)/i.test(msg)) return "WEAK_PASSWORD";
  if (/rate limit|too many/i.test(msg) || e?.status === 429) return "RATE_LIMITED";
  if (/network|fetch failed|Failed to fetch/i.test(msg)) return "NETWORK";
  // Errors raised by the database trigger during sign-up are wrapped by GoTrue.
  if (/database error saving new user/i.test(msg)) return "PHONE_ALREADY_REGISTERED";
  return "UNKNOWN";
}

export function errorMessage(err: unknown, locale: Locale): string {
  return MESSAGES[errorCode(err)][locale];
}
