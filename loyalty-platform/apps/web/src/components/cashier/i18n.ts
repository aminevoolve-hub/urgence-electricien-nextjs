import type { Lang } from "@/lib/errors";

export const dict = {
  fr: {
    terminal: "Caisse", history: "Historique", admin: "Administration", signOut: "Déconnexion",
    identify: "Identifier le client", scanHint: "Présentez le QR code de l'application devant la caméra.",
    startCamera: "Activer la caméra", stopCamera: "Arrêter la caméra", cameraUnavailable: "Caméra indisponible. Utilisez la saisie manuelle.",
    manual: "Saisie manuelle", manualPlaceholder: "Code membre, téléphone ou code scanné", search: "Rechercher",
    points: "points", pointOne: "point", balance: "Solde", memberSince: "Membre depuis", visits: "visites",
    earnTab: "Ajouter des points", redeemTab: "Récompenses", amount: "Montant de l'achat (MAD)",
    receipt: "N° de ticket (optionnel)", willEarn: "Points gagnés", confirmEarn: "Valider l'achat",
    promoApplied: "Promotion appliquée", belowMin: "Montant minimum", confirm: "Confirmer", cancel: "Annuler",
    duplicateTitle: "Doublon possible", duplicateConfirm: "Oui, c'est un nouvel achat",
    redeem: "Utiliser", eligible: "Disponible", notEligible: "Indisponible", missing: "manquants",
    redeemConfirm: "Valider la récompense", success: "Opération réussie", newBalance: "Nouveau solde",
    nextCustomer: "Client suivant", earned: "points ajoutés", earnedOne: "point ajouté", perPurchase: "par achat", redeemed: "Récompense validée", change: "Changer de client",
    branch: "Succursale", choose: "Choisir…", purchase: "Montant de l'achat (si requis)", processing: "Traitement…",
    todayTxns: "Transactions de la succursale", reverse: "Annuler", reason: "Motif de l'annulation", reversed: "Annulée",
  },
  en: {
    terminal: "Till", history: "History", admin: "Admin", signOut: "Sign out",
    identify: "Identify the customer", scanHint: "Hold the app's QR code in front of the camera.",
    startCamera: "Start camera", stopCamera: "Stop camera", cameraUnavailable: "Camera unavailable. Use manual entry.",
    manual: "Manual entry", manualPlaceholder: "Member code, phone or scanned code", search: "Search",
    points: "points", pointOne: "point", balance: "Balance", memberSince: "Member since", visits: "visits",
    earnTab: "Add points", redeemTab: "Rewards", amount: "Purchase amount (MAD)",
    receipt: "Receipt no. (optional)", willEarn: "Points earned", confirmEarn: "Confirm purchase",
    promoApplied: "Promotion applied", belowMin: "Minimum amount", confirm: "Confirm", cancel: "Cancel",
    duplicateTitle: "Possible duplicate", duplicateConfirm: "Yes, it's a new purchase",
    redeem: "Redeem", eligible: "Available", notEligible: "Unavailable", missing: "missing",
    redeemConfirm: "Confirm reward", success: "Done", newBalance: "New balance",
    nextCustomer: "Next customer", earned: "points added", earnedOne: "point added", perPurchase: "per purchase", redeemed: "Reward validated", change: "Change customer",
    branch: "Branch", choose: "Choose…", purchase: "Purchase amount (if required)", processing: "Processing…",
    todayTxns: "Branch transactions", reverse: "Reverse", reason: "Reason for reversal", reversed: "Reversed",
  },
  ar: {
    terminal: "الصندوق", history: "السجل", admin: "الإدارة", signOut: "تسجيل الخروج",
    identify: "تعريف الزبون", scanHint: "ضع رمز QR الخاص بالتطبيق أمام الكاميرا.",
    startCamera: "تشغيل الكاميرا", stopCamera: "إيقاف الكاميرا", cameraUnavailable: "الكاميرا غير متاحة. استعمل الإدخال اليدوي.",
    manual: "إدخال يدوي", manualPlaceholder: "رمز العضو أو الهاتف", search: "بحث",
    points: "نقطة", pointOne: "نقطة", balance: "الرصيد", memberSince: "عضو منذ", visits: "زيارات",
    earnTab: "إضافة نقاط", redeemTab: "المكافآت", amount: "مبلغ الشراء (درهم)",
    receipt: "رقم التذكرة (اختياري)", willEarn: "النقاط المكتسبة", confirmEarn: "تأكيد الشراء",
    promoApplied: "تم تطبيق عرض", belowMin: "الحد الأدنى", confirm: "تأكيد", cancel: "إلغاء",
    duplicateTitle: "عملية مكررة محتملة", duplicateConfirm: "نعم، إنها عملية شراء جديدة",
    redeem: "استبدال", eligible: "متاحة", notEligible: "غير متاحة", missing: "ناقصة",
    redeemConfirm: "تأكيد المكافأة", success: "تمت العملية", newBalance: "الرصيد الجديد",
    nextCustomer: "الزبون التالي", earned: "نقطة مضافة", earnedOne: "نقطة مضافة", perPurchase: "لكل شراء", redeemed: "تم تأكيد المكافأة", change: "تغيير الزبون",
    branch: "الفرع", choose: "اختر…", purchase: "مبلغ الشراء (إن لزم)", processing: "جارٍ المعالجة…",
    todayTxns: "عمليات الفرع", reverse: "إلغاء", reason: "سبب الإلغاء", reversed: "ملغاة",
  },
} satisfies Record<Lang, Record<string, string>>;

export type Dict = (typeof dict)["fr"];

/** Wording for organizations that earn per purchase (stamp card, e.g. Quince: 5 purchases = 1 chocolate bar). */
const stamps: Record<Lang, Partial<Dict>> = {
  fr: { points: "tampons", pointOne: "tampon", earnTab: "Ajouter un tampon", willEarn: "Tampons gagnés",
        earned: "tampons ajoutés", earnedOne: "tampon ajouté", balance: "Carte" },
  en: { points: "stamps", pointOne: "stamp", earnTab: "Add a stamp", willEarn: "Stamps earned",
        earned: "stamps added", earnedOne: "stamp added", balance: "Card" },
  ar: { points: "طوابع", pointOne: "طابع", earnTab: "إضافة طابع", willEarn: "الطوابع المكتسبة",
        earned: "طوابع مضافة", earnedOne: "طابع مضاف", balance: "البطاقة" },
};

export function getDict(lang: Lang, earnMode: "spend" | "visit" = "spend"): Dict {
  return earnMode === "visit" ? { ...dict[lang], ...stamps[lang] } : dict[lang];
}

/** Unit word for a count ("1 tampon", "3 tampons"). */
export function unitFor(t: Dict, n: number) {
  return Math.abs(n) === 1 ? t.pointOne : t.points;
}
