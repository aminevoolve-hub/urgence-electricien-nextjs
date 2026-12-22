import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { I18nManager } from "react-native";

export type Locale = "fr" | "ar" | "en";
export const LOCALES: { code: Locale; label: string }[] = [
  { code: "fr", label: "Français" },
  { code: "ar", label: "العربية" },
  { code: "en", label: "English" },
];

const fr = {
  "common.continue": "Continuer",
  "common.cancel": "Annuler",
  "common.save": "Enregistrer",
  "common.saved": "Enregistré",
  "common.retry": "Réessayer",
  "common.points": "points",
  "common.pts": "pts",
  "common.seeAll": "Tout voir",
  "common.loading": "Chargement…",
  "common.close": "Fermer",
  "common.optional": "facultatif",

  "auth.tagline": "Gagnez des points à chaque visite, dans tous nos établissements.",
  "auth.headline": "Chaque tasse compte.",
  "auth.demo": "Essayer sans compte",
  "auth.signIn": "Se connecter",
  "auth.signUp": "Créer un compte",
  "auth.email": "E-mail",
  "auth.password": "Mot de passe",
  "auth.newPassword": "Nouveau mot de passe",
  "auth.fullName": "Nom complet",
  "auth.phone": "Téléphone",
  "auth.phoneHint": "Ex. 06 12 34 56 78",
  "auth.forgot": "Mot de passe oublié ?",
  "auth.noAccount": "Pas encore membre ?",
  "auth.haveAccount": "Déjà membre ?",
  "auth.consent": "J'accepte de recevoir les offres et nouveautés (modifiable à tout moment).",
  "auth.terms": "En créant un compte, vous acceptez nos conditions et notre politique de confidentialité.",
  "auth.otpTitle": "Vérifiez votre e-mail",
  "auth.otpBody": "Saisissez le code à 6 chiffres envoyé à {email}.",
  "auth.otpPhoneBody": "Saisissez le code envoyé par SMS au {phone}.",
  "auth.code": "Code",
  "auth.verify": "Vérifier",
  "auth.resend": "Renvoyer le code",
  "auth.resent": "Nouveau code envoyé.",
  "auth.withCode": "Recevoir un code de connexion par e-mail",
  "auth.withPhone": "Se connecter par SMS",
  "auth.withPassword": "Utiliser mon mot de passe",
  "auth.sendCode": "Envoyer le code",
  "auth.resetTitle": "Réinitialiser le mot de passe",
  "auth.resetBody": "Nous vous enverrons un code pour choisir un nouveau mot de passe.",
  "auth.resetDone": "Mot de passe mis à jour.",
  "auth.passwordRule": "8 caractères minimum",

  "tabs.home": "Accueil",
  "tabs.card": "Ma carte",
  "tabs.rewards": "Récompenses",
  "tabs.branches": "Adresses",
  "tabs.profile": "Profil",

  "home.hello": "Bonjour {name}",
  "home.balance": "Vos points",
  "home.lifetime": "{n} points gagnés au total",
  "home.nextReward": "Plus que {n} points pour « {reward} »",
  "home.allUnlocked": "Vous pouvez utiliser une récompense !",
  "home.free": "Offert",
  "home.showCard": "Présenter ma carte",
  "home.latest": "Dernières activités",
  "home.rewards": "Récompenses",
  "home.nearby": "Près de vous",
  "home.offers": "Offres du moment",
  "home.noActivity": "Aucune activité pour l'instant. Présentez votre carte en caisse pour gagner des points.",
  "home.rule": "{mad} = {pts} point",
  "home.rulePlural": "{mad} = {pts} points",

  "card.title": "Ma carte de fidélité",
  "card.instructions": "Présentez ce code en caisse dans n'importe quel établissement.",
  "card.memberCode": "Code membre",
  "card.refreshIn": "Code renouvelé dans {s} s",
  "card.refreshing": "Renouvellement…",
  "card.offline": "Hors ligne : donnez votre code membre au caissier.",
  "card.redeemHint": "Récompense choisie : {reward}. Le caissier la validera après le scan.",
  "card.brightness": "Augmentez la luminosité si le scan échoue.",

  "rewards.title": "Récompenses",
  "rewards.available": "Disponible",
  "rewards.missing": "Encore {n} pts",
  "rewards.use": "Utiliser en caisse",
  "rewards.expires": "Jusqu'au {date}",
  "rewards.empty": "Aucune récompense pour le moment.",
  "rewards.howTo": "Choisissez une récompense puis présentez votre carte : le caissier la valide et vos points sont déduits.",
  "rewards.blocked.OUT_OF_STOCK": "Épuisée",
  "rewards.blocked.LIMIT_REACHED": "Limite atteinte",
  "rewards.blocked.NOT_AVAILABLE_AT_BRANCH": "Pas dans cet établissement",
  "rewards.blocked.MIN_PURCHASE": "Achat minimum requis",
  "rewards.blocked.NOT_STARTED": "Bientôt disponible",
  "rewards.blocked.EXPIRED": "Expirée",

  "history.title": "Historique des points",
  "history.empty": "Aucune transaction.",
  "history.type.earn": "Achat",
  "history.type.redeem": "Récompense",
  "history.type.adjustment": "Ajustement",
  "history.type.reversal": "Annulation",
  "history.type.expiry": "Points expirés",
  "history.type.bonus": "Bonus",
  "history.reversed": "Annulée",

  "branches.title": "Nos adresses",
  "branches.open": "Ouvert",
  "branches.closed": "Fermé",
  "branches.today": "Aujourd'hui : {hours}",
  "branches.call": "Appeler",
  "branches.directions": "Itinéraire",
  "branches.hours": "Horaires",
  "branches.locate": "Trier par distance",
  "branches.locationDenied": "Localisation refusée : les établissements sont triés par ville.",
  "day.mon": "Lundi", "day.tue": "Mardi", "day.wed": "Mercredi", "day.thu": "Jeudi", "day.fri": "Vendredi", "day.sat": "Samedi", "day.sun": "Dimanche",

  "notif.title": "Notifications",
  "notif.empty": "Aucune notification.",
  "notif.markAll": "Tout marquer comme lu",

  "profile.title": "Mon profil",
  "profile.member": "Membre depuis {date}",
  "profile.edit": "Modifier mes informations",
  "profile.history": "Historique des points",
  "profile.notifications": "Notifications",
  "profile.preferences": "Préférences de notification",
  "profile.language": "Langue",
  "profile.support": "Nous contacter",
  "profile.privacy": "Confidentialité",
  "profile.terms": "Conditions d'utilisation",
  "profile.signOut": "Se déconnecter",
  "profile.delete": "Supprimer mon compte",
  "profile.birthDate": "Date de naissance (AAAA-MM-JJ)",
  "profile.preferredBranch": "Établissement préféré",
  "profile.none": "Aucun",
  "profile.emailReadonly": "L'e-mail sert d'identifiant et ne peut pas être modifié ici.",

  "prefs.points": "Points gagnés et utilisés",
  "prefs.rewards": "Récompenses débloquées",
  "prefs.offers": "Offres et campagnes",
  "prefs.marketing": "J'accepte les communications marketing",
  "prefs.marketingHelp": "Sans ce consentement, vous ne recevez aucune offre promotionnelle. Les messages liés à vos points restent actifs selon vos choix ci-dessus.",
  "prefs.push": "Notifications push",
  "prefs.pushOn": "Activées sur cet appareil",
  "prefs.pushOff": "Désactivées — autorisez-les dans les réglages du téléphone.",
  "prefs.enablePush": "Activer les notifications",

  "delete.title": "Supprimer mon compte",
  "delete.body": "Votre demande sera traitée par notre équipe sous 30 jours. Vos données personnelles seront anonymisées et vos points perdus. Cette action est définitive.",
  "delete.reason": "Motif (facultatif)",
  "delete.confirm": "Confirmer la demande",
  "delete.pending": "Demande envoyée le {date}. Elle est en cours de traitement.",
  "delete.done": "Votre demande a été enregistrée.",

  "suspended.title": "Compte suspendu",
  "suspended.body": "Votre compte fidélité est suspendu. Contactez-nous pour plus d'informations.",
};

type Dict = Record<keyof typeof fr, string>;

const en: Dict = {
  "common.continue": "Continue", "common.cancel": "Cancel", "common.save": "Save", "common.saved": "Saved", "common.retry": "Retry",
  "common.points": "points", "common.pts": "pts", "common.seeAll": "See all", "common.loading": "Loading…", "common.close": "Close", "common.optional": "optional",
  "auth.tagline": "Earn points on every visit, at all our locations.",
  "auth.headline": "Every cup counts.", "auth.demo": "Try it without an account",
  "auth.signIn": "Sign in", "auth.signUp": "Create account", "auth.email": "Email", "auth.password": "Password", "auth.newPassword": "New password",
  "auth.fullName": "Full name", "auth.phone": "Phone", "auth.phoneHint": "e.g. 06 12 34 56 78", "auth.forgot": "Forgot password?",
  "auth.noAccount": "Not a member yet?", "auth.haveAccount": "Already a member?",
  "auth.consent": "Send me offers and news (you can change this at any time).",
  "auth.terms": "By creating an account you accept our terms and privacy policy.",
  "auth.otpTitle": "Check your email", "auth.otpBody": "Enter the 6-digit code sent to {email}.", "auth.otpPhoneBody": "Enter the code sent by SMS to {phone}.",
  "auth.code": "Code", "auth.verify": "Verify", "auth.resend": "Resend code", "auth.resent": "A new code has been sent.",
  "auth.withCode": "Email me a sign-in code", "auth.withPhone": "Sign in with SMS", "auth.withPassword": "Use my password", "auth.sendCode": "Send code",
  "auth.resetTitle": "Reset password", "auth.resetBody": "We'll send you a code to choose a new password.", "auth.resetDone": "Password updated.", "auth.passwordRule": "At least 8 characters",
  "tabs.home": "Home", "tabs.card": "My card", "tabs.rewards": "Rewards", "tabs.branches": "Locations", "tabs.profile": "Profile",
  "home.hello": "Hello {name}", "home.balance": "Your points", "home.lifetime": "{n} points earned in total",
  "home.nextReward": "{n} more points for “{reward}”", "home.allUnlocked": "You can use a reward!", "home.free": "Free", "home.showCard": "Show my card",
  "home.latest": "Latest activity", "home.rewards": "Rewards", "home.nearby": "Near you", "home.offers": "Current offers",
  "home.noActivity": "No activity yet. Show your card at the till to earn points.", "home.rule": "{mad} = {pts} point", "home.rulePlural": "{mad} = {pts} points",
  "card.title": "My loyalty card", "card.instructions": "Show this code at the till in any of our locations.", "card.memberCode": "Member code",
  "card.refreshIn": "Code refreshes in {s}s", "card.refreshing": "Refreshing…", "card.offline": "Offline: give your member code to the cashier.",
  "card.redeemHint": "Selected reward: {reward}. The cashier will confirm it after scanning.", "card.brightness": "Turn up the brightness if scanning fails.",
  "rewards.title": "Rewards", "rewards.available": "Available", "rewards.missing": "{n} pts to go", "rewards.use": "Use at the till", "rewards.expires": "Until {date}",
  "rewards.empty": "No rewards right now.", "rewards.howTo": "Choose a reward and show your card: the cashier confirms it and your points are deducted.",
  "rewards.blocked.OUT_OF_STOCK": "Out of stock", "rewards.blocked.LIMIT_REACHED": "Limit reached", "rewards.blocked.NOT_AVAILABLE_AT_BRANCH": "Not at this location",
  "rewards.blocked.MIN_PURCHASE": "Minimum purchase required", "rewards.blocked.NOT_STARTED": "Coming soon", "rewards.blocked.EXPIRED": "Expired",
  "history.title": "Points history", "history.empty": "No transactions.", "history.type.earn": "Purchase", "history.type.redeem": "Reward",
  "history.type.adjustment": "Adjustment", "history.type.reversal": "Reversal", "history.type.expiry": "Expired points", "history.type.bonus": "Bonus", "history.reversed": "Reversed",
  "branches.title": "Our locations", "branches.open": "Open", "branches.closed": "Closed", "branches.today": "Today: {hours}", "branches.call": "Call",
  "branches.directions": "Directions", "branches.hours": "Opening hours", "branches.locate": "Sort by distance", "branches.locationDenied": "Location denied: locations are sorted by city.",
  "day.mon": "Monday", "day.tue": "Tuesday", "day.wed": "Wednesday", "day.thu": "Thursday", "day.fri": "Friday", "day.sat": "Saturday", "day.sun": "Sunday",
  "notif.title": "Notifications", "notif.empty": "No notifications.", "notif.markAll": "Mark all as read",
  "profile.title": "My profile", "profile.member": "Member since {date}", "profile.edit": "Edit my details", "profile.history": "Points history",
  "profile.notifications": "Notifications", "profile.preferences": "Notification preferences", "profile.language": "Language", "profile.support": "Contact us",
  "profile.privacy": "Privacy", "profile.terms": "Terms of use", "profile.signOut": "Sign out", "profile.delete": "Delete my account",
  "profile.birthDate": "Date of birth (YYYY-MM-DD)", "profile.preferredBranch": "Favourite location", "profile.none": "None",
  "profile.emailReadonly": "Your email is your login and cannot be changed here.",
  "prefs.points": "Points earned and used", "prefs.rewards": "Rewards unlocked", "prefs.offers": "Offers and campaigns",
  "prefs.marketing": "I agree to receive marketing communications",
  "prefs.marketingHelp": "Without this consent you receive no promotional offers. Messages about your points follow your choices above.",
  "prefs.push": "Push notifications", "prefs.pushOn": "Enabled on this device", "prefs.pushOff": "Disabled — allow them in your phone settings.", "prefs.enablePush": "Enable notifications",
  "delete.title": "Delete my account",
  "delete.body": "Your request will be processed by our team within 30 days. Your personal data will be anonymised and your points lost. This cannot be undone.",
  "delete.reason": "Reason (optional)", "delete.confirm": "Confirm request", "delete.pending": "Request sent on {date}. It is being processed.", "delete.done": "Your request has been recorded.",
  "suspended.title": "Account suspended", "suspended.body": "Your loyalty account is suspended. Please contact us for more information.",
};

const ar: Dict = {
  "common.continue": "متابعة", "common.cancel": "إلغاء", "common.save": "حفظ", "common.saved": "تم الحفظ", "common.retry": "إعادة المحاولة",
  "common.points": "نقاط", "common.pts": "نقطة", "common.seeAll": "عرض الكل", "common.loading": "جارٍ التحميل…", "common.close": "إغلاق", "common.optional": "اختياري",
  "auth.tagline": "اربح نقاطًا في كل زيارة، في جميع فروعنا.",
  "auth.headline": "كل فنجان يُحتسب.", "auth.demo": "جرّب بدون حساب",
  "auth.signIn": "تسجيل الدخول", "auth.signUp": "إنشاء حساب", "auth.email": "البريد الإلكتروني", "auth.password": "كلمة المرور", "auth.newPassword": "كلمة مرور جديدة",
  "auth.fullName": "الاسم الكامل", "auth.phone": "الهاتف", "auth.phoneHint": "مثال: 06 12 34 56 78", "auth.forgot": "نسيت كلمة المرور؟",
  "auth.noAccount": "لست عضوًا بعد؟", "auth.haveAccount": "لديك حساب؟",
  "auth.consent": "أوافق على تلقي العروض والمستجدات (يمكن تغيير ذلك في أي وقت).",
  "auth.terms": "بإنشاء حساب، فإنك توافق على الشروط وسياسة الخصوصية.",
  "auth.otpTitle": "تحقق من بريدك", "auth.otpBody": "أدخل الرمز المكون من 6 أرقام المرسل إلى {email}.", "auth.otpPhoneBody": "أدخل الرمز المرسل عبر SMS إلى {phone}.",
  "auth.code": "الرمز", "auth.verify": "تحقق", "auth.resend": "إعادة إرسال الرمز", "auth.resent": "تم إرسال رمز جديد.",
  "auth.withCode": "أرسل لي رمز دخول عبر البريد", "auth.withPhone": "الدخول عبر SMS", "auth.withPassword": "استعمال كلمة المرور", "auth.sendCode": "إرسال الرمز",
  "auth.resetTitle": "إعادة تعيين كلمة المرور", "auth.resetBody": "سنرسل لك رمزًا لاختيار كلمة مرور جديدة.", "auth.resetDone": "تم تحديث كلمة المرور.", "auth.passwordRule": "8 أحرف على الأقل",
  "tabs.home": "الرئيسية", "tabs.card": "بطاقتي", "tabs.rewards": "المكافآت", "tabs.branches": "فروعنا", "tabs.profile": "حسابي",
  "home.hello": "مرحبًا {name}", "home.balance": "نقاطك", "home.lifetime": "{n} نقطة مكتسبة إجمالًا",
  "home.nextReward": "تبقى {n} نقطة للحصول على «{reward}»", "home.allUnlocked": "يمكنك استعمال مكافأة!", "home.free": "مجاني", "home.showCard": "عرض بطاقتي",
  "home.latest": "آخر العمليات", "home.rewards": "المكافآت", "home.nearby": "بالقرب منك", "home.offers": "عروض حالية",
  "home.noActivity": "لا توجد عمليات بعد. اعرض بطاقتك عند الصندوق لربح النقاط.", "home.rule": "{mad} = {pts} نقطة", "home.rulePlural": "{mad} = {pts} نقاط",
  "card.title": "بطاقة الوفاء", "card.instructions": "اعرض هذا الرمز عند الصندوق في أي فرع.", "card.memberCode": "رمز العضو",
  "card.refreshIn": "يتجدد الرمز خلال {s} ث", "card.refreshing": "جارٍ التجديد…", "card.offline": "بدون اتصال: أعطِ رمز العضو للصندوق.",
  "card.redeemHint": "المكافأة المختارة: {reward}. سيؤكدها أمين الصندوق بعد المسح.", "card.brightness": "ارفع سطوع الشاشة إذا تعذر المسح.",
  "rewards.title": "المكافآت", "rewards.available": "متاحة", "rewards.missing": "تبقى {n} نقطة", "rewards.use": "استعمال عند الصندوق", "rewards.expires": "حتى {date}",
  "rewards.empty": "لا توجد مكافآت حاليًا.", "rewards.howTo": "اختر مكافأة ثم اعرض بطاقتك: يؤكدها أمين الصندوق وتُخصم نقاطك.",
  "rewards.blocked.OUT_OF_STOCK": "نفدت", "rewards.blocked.LIMIT_REACHED": "تم بلوغ الحد", "rewards.blocked.NOT_AVAILABLE_AT_BRANCH": "غير متاحة في هذا الفرع",
  "rewards.blocked.MIN_PURCHASE": "يلزم حد أدنى للشراء", "rewards.blocked.NOT_STARTED": "قريبًا", "rewards.blocked.EXPIRED": "منتهية",
  "history.title": "سجل النقاط", "history.empty": "لا توجد عمليات.", "history.type.earn": "شراء", "history.type.redeem": "مكافأة",
  "history.type.adjustment": "تعديل", "history.type.reversal": "إلغاء", "history.type.expiry": "نقاط منتهية", "history.type.bonus": "مكافأة إضافية", "history.reversed": "ملغاة",
  "branches.title": "فروعنا", "branches.open": "مفتوح", "branches.closed": "مغلق", "branches.today": "اليوم: {hours}", "branches.call": "اتصال",
  "branches.directions": "الاتجاهات", "branches.hours": "أوقات العمل", "branches.locate": "الترتيب حسب المسافة", "branches.locationDenied": "تم رفض الموقع: الفروع مرتبة حسب المدينة.",
  "day.mon": "الإثنين", "day.tue": "الثلاثاء", "day.wed": "الأربعاء", "day.thu": "الخميس", "day.fri": "الجمعة", "day.sat": "السبت", "day.sun": "الأحد",
  "notif.title": "الإشعارات", "notif.empty": "لا توجد إشعارات.", "notif.markAll": "تعليم الكل كمقروء",
  "profile.title": "حسابي", "profile.member": "عضو منذ {date}", "profile.edit": "تعديل معلوماتي", "profile.history": "سجل النقاط",
  "profile.notifications": "الإشعارات", "profile.preferences": "تفضيلات الإشعارات", "profile.language": "اللغة", "profile.support": "اتصل بنا",
  "profile.privacy": "الخصوصية", "profile.terms": "شروط الاستخدام", "profile.signOut": "تسجيل الخروج", "profile.delete": "حذف حسابي",
  "profile.birthDate": "تاريخ الميلاد (YYYY-MM-DD)", "profile.preferredBranch": "الفرع المفضل", "profile.none": "لا شيء",
  "profile.emailReadonly": "البريد الإلكتروني هو معرف الدخول ولا يمكن تغييره هنا.",
  "prefs.points": "النقاط المكتسبة والمستعملة", "prefs.rewards": "المكافآت المتاحة", "prefs.offers": "العروض والحملات",
  "prefs.marketing": "أوافق على تلقي الرسائل التسويقية",
  "prefs.marketingHelp": "بدون هذه الموافقة لن تتلقى أي عروض ترويجية. رسائل النقاط تتبع اختياراتك أعلاه.",
  "prefs.push": "الإشعارات الفورية", "prefs.pushOn": "مفعلة على هذا الجهاز", "prefs.pushOff": "معطلة — فعّلها من إعدادات الهاتف.", "prefs.enablePush": "تفعيل الإشعارات",
  "delete.title": "حذف حسابي",
  "delete.body": "سيعالج فريقنا طلبك خلال 30 يومًا. سيتم إخفاء هوية بياناتك الشخصية وستفقد نقاطك. هذا الإجراء نهائي.",
  "delete.reason": "السبب (اختياري)", "delete.confirm": "تأكيد الطلب", "delete.pending": "تم إرسال الطلب في {date}. وهو قيد المعالجة.", "delete.done": "تم تسجيل طلبك.",
  "suspended.title": "الحساب موقوف", "suspended.body": "حساب الوفاء الخاص بك موقوف. تواصل معنا لمزيد من المعلومات.",
};

export type TKey = keyof typeof fr;
const DICTS: Record<Locale, Dict> = { fr, en, ar };
export const dictionaries = DICTS;

/**
 * How the organization earns (get_public_app_config → loyalty.earn_mode).
 * "visit" is a stamp card (Quince: one stamp per purchase, five = a chocolate bar):
 * the same keys then read "tampons" instead of "points". A ".one" variant is used when {n} is 1.
 */
export type EarnMode = "spend" | "visit";
type Overrides = Partial<Record<TKey | `${TKey}.one`, string>>;
const STAMPS: Record<Locale, Overrides> = {
  fr: {
    "auth.tagline": "Un tampon à chaque achat, dans toutes nos adresses.",
    "home.balance": "Ma carte de fidélité",
    "home.lifetime": "{n} tampons gagnés au total", "home.lifetime.one": "1 tampon gagné au total",
    "home.nextReward": "Plus que {n} achats pour « {reward} »", "home.nextReward.one": "Plus qu'un achat pour « {reward} »",
    "home.noActivity": "Aucun tampon pour l'instant. Présentez votre carte en caisse à chaque achat.",
    "home.rule": "{pts} tampon par achat", "home.rulePlural": "{pts} tampons par achat",
    "rewards.missing": "Encore {n} achats", "rewards.missing.one": "Encore 1 achat",
    "rewards.howTo": "Choisissez une récompense puis présentez votre carte : le caissier la valide et vos tampons sont déduits.",
    "history.title": "Historique des tampons", "profile.history": "Historique des tampons",
    "history.type.expiry": "Tampons expirés", "prefs.points": "Tampons gagnés et utilisés",
    "prefs.marketingHelp": "Sans ce consentement, vous ne recevez aucune offre promotionnelle. Les messages liés à votre carte restent actifs selon vos choix ci-dessus.",
    "delete.body": "Votre demande sera traitée par notre équipe sous 30 jours. Vos données personnelles seront anonymisées et vos tampons perdus. Cette action est définitive.",
  },
  en: {
    "auth.tagline": "A stamp with every purchase, at all our locations.",
    "home.balance": "My loyalty card",
    "home.lifetime": "{n} stamps earned in total", "home.lifetime.one": "1 stamp earned in total",
    "home.nextReward": "{n} more purchases for “{reward}”", "home.nextReward.one": "One more purchase for “{reward}”",
    "home.noActivity": "No stamps yet. Show your card at the till with every purchase.",
    "home.rule": "{pts} stamp per purchase", "home.rulePlural": "{pts} stamps per purchase",
    "rewards.missing": "{n} purchases to go", "rewards.missing.one": "1 purchase to go",
    "rewards.howTo": "Choose a reward and show your card: the cashier confirms it and your stamps are deducted.",
    "history.title": "Stamp history", "profile.history": "Stamp history",
    "history.type.expiry": "Expired stamps", "prefs.points": "Stamps earned and used",
    "prefs.marketingHelp": "Without this consent you receive no promotional offers. Messages about your card follow your choices above.",
    "delete.body": "Your request will be processed by our team within 30 days. Your personal data will be anonymised and your stamps lost. This cannot be undone.",
  },
  ar: {
    "auth.tagline": "طابع مع كل شراء، في جميع فروعنا.",
    "home.balance": "بطاقة الوفاء",
    "home.lifetime": "{n} طوابع مكتسبة إجمالًا", "home.lifetime.one": "طابع واحد مكتسب إجمالًا",
    "home.nextReward": "تبقّى {n} مشتريات للحصول على « {reward} »", "home.nextReward.one": "تبقّى شراء واحد للحصول على « {reward} »",
    "home.noActivity": "لا توجد طوابع بعد. اعرض بطاقتك عند الصندوق مع كل شراء.",
    "home.rule": "{pts} طابع لكل شراء", "home.rulePlural": "{pts} طوابع لكل شراء",
    "rewards.missing": "تبقّى {n} مشتريات", "rewards.missing.one": "تبقّى شراء واحد",
    "rewards.howTo": "اختر مكافأة واعرض بطاقتك: يؤكدها أمين الصندوق وتُخصم طوابعك.",
    "history.title": "سجل الطوابع", "profile.history": "سجل الطوابع",
    "history.type.expiry": "طوابع منتهية", "prefs.points": "الطوابع المكتسبة والمستعملة",
    "delete.body": "ستعالج طلبك خلال 30 يومًا. سيتم إخفاء هوية بياناتك الشخصية وفقدان طوابعك. هذا الإجراء نهائي.",
  },
};

const UNITS: Record<EarnMode, Record<Locale, [one: string, many: string]>> = {
  spend: { fr: ["point", "points"], en: ["point", "points"], ar: ["نقطة", "نقاط"] },
  visit: { fr: ["tampon", "tampons"], en: ["stamp", "stamps"], ar: ["طابع", "طوابع"] },
};

/** "1 tampon", "3 tampons", "12 points"… */
export function unitWord(locale: Locale, n: number, mode: EarnMode = "spend") {
  const [one, many] = UNITS[mode][locale];
  return Math.abs(n) === 1 ? one : many;
}

export function translate(locale: Locale, key: TKey, vars?: Record<string, string | number>, mode: EarnMode = "spend") {
  const o = mode === "visit" ? STAMPS[locale] : null;
  const single = vars && String(vars.n ?? "") === "1";
  let s = (o && ((single && o[`${key}.one`]) || o[key])) || DICTS[locale][key] || fr[key] || key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

function deviceLocale(): Locale {
  const code = getLocales()[0]?.languageCode;
  return code === "ar" || code === "en" ? code : "fr";
}

type Ctx = {
  locale: Locale;
  rtl: boolean;
  setLocale: (l: Locale) => void;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  /** Unit word for a count in the organization's earning mode. */
  unit: (n: number) => string;
  earnMode: EarnMode;
  setEarnMode: (m: EarnMode) => void;
};

const I18nContext = createContext<Ctx | null>(null);
const STORAGE_KEY = "app.locale";

// Layout direction is applied per-view (see Screen) so switching to Arabic
// does not require restarting the app.
I18nManager.allowRTL(false);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(deviceLocale);
  const [earnMode, setEarnMode] = useState<EarnMode>("spend");

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((v) => {
      if (v === "fr" || v === "ar" || v === "en") setLocaleState(v);
    });
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    AsyncStorage.setItem(STORAGE_KEY, l);
  }, []);

  const value = useMemo<Ctx>(() => ({
    locale,
    rtl: locale === "ar",
    setLocale,
    t: (key, vars) => translate(locale, key, vars, earnMode),
    unit: (n) => unitWord(locale, n, earnMode),
    earnMode,
    setEarnMode,
  }), [locale, setLocale, earnMode]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n outside I18nProvider");
  return ctx;
}
