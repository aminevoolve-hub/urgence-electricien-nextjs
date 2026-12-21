/** Server error codes raised by the database engine → human messages. */
export type Lang = "fr" | "en" | "ar";

const messages: Record<string, Record<Lang, string>> = {
  FORBIDDEN: { fr: "Action non autorisée pour votre rôle.", en: "You are not allowed to do this.", ar: "غير مسموح لك بهذا الإجراء." },
  NOT_AUTHENTICATED: { fr: "Session expirée, reconnectez-vous.", en: "Session expired, please sign in again.", ar: "انتهت الجلسة، يرجى تسجيل الدخول." },
  RATE_LIMITED: { fr: "Trop de requêtes. Patientez une minute.", en: "Too many requests. Wait a minute.", ar: "طلبات كثيرة. انتظر دقيقة." },
  CUSTOMER_NOT_FOUND: { fr: "Client introuvable.", en: "Customer not found.", ar: "الزبون غير موجود." },
  CUSTOMER_SUSPENDED: { fr: "Ce compte client est suspendu.", en: "This customer account is suspended.", ar: "حساب هذا الزبون موقوف." },
  QR_INVALID: { fr: "QR code invalide.", en: "Invalid QR code.", ar: "رمز QR غير صالح." },
  QR_EXPIRED: { fr: "QR code expiré : demandez au client de rafraîchir sa carte.", en: "QR code expired: ask the customer to refresh their card.", ar: "انتهت صلاحية الرمز: اطلب من الزبون تحديث بطاقته." },
  INVALID_QUERY: { fr: "Saisissez un code membre (ABCDE-12345) ou un numéro de téléphone.", en: "Enter a member code (ABCDE-12345) or a phone number.", ar: "أدخل رمز العضو أو رقم الهاتف." },
  INVALID_AMOUNT: { fr: "Montant invalide.", en: "Invalid amount.", ar: "مبلغ غير صالح." },
  AMOUNT_TOO_HIGH: { fr: "Montant supérieur au maximum autorisé.", en: "Amount above the allowed maximum.", ar: "المبلغ يتجاوز الحد المسموح." },
  BELOW_MINIMUM_PURCHASE: { fr: "Montant inférieur au minimum d'achat.", en: "Amount below the minimum purchase.", ar: "المبلغ أقل من الحد الأدنى للشراء." },
  DUPLICATE_SUSPECTED: { fr: "Transaction identique enregistrée il y a quelques instants. Confirmez s'il s'agit bien d'un nouvel achat.", en: "An identical transaction was just recorded. Confirm this is a new purchase.", ar: "تم تسجيل عملية مماثلة للتو. أكد أنها عملية شراء جديدة." },
  DUPLICATE_RECEIPT: { fr: "Ce numéro de ticket a déjà été utilisé.", en: "This receipt number was already used.", ar: "رقم التذكرة مستعمل من قبل." },
  IDEMPOTENCY_CONFLICT: { fr: "Conflit de transaction, recommencez.", en: "Transaction conflict, please retry.", ar: "تعارض في العملية، أعد المحاولة." },
  IDEMPOTENCY_KEY_REQUIRED: { fr: "Requête invalide.", en: "Invalid request.", ar: "طلب غير صالح." },
  BRANCH_REQUIRED: { fr: "Choisissez une succursale.", en: "Select a branch.", ar: "اختر الفرع." },
  BRANCH_FORBIDDEN: { fr: "Vous n'êtes pas affecté à cette succursale.", en: "You are not assigned to this branch.", ar: "لست معيناً في هذا الفرع." },
  BRANCH_INACTIVE: { fr: "Succursale inactive.", en: "Branch is inactive.", ar: "الفرع غير نشط." },
  SELF_TRANSACTION_FORBIDDEN: { fr: "Impossible d'opérer sur votre propre compte client.", en: "You cannot operate on your own customer account.", ar: "لا يمكنك إجراء عملية على حسابك الخاص." },
  INSUFFICIENT_POINTS: { fr: "Points insuffisants.", en: "Not enough points.", ar: "النقاط غير كافية." },
  REWARD_NOT_FOUND: { fr: "Récompense introuvable.", en: "Reward not found.", ar: "المكافأة غير موجودة." },
  REWARD_INACTIVE: { fr: "Récompense désactivée.", en: "Reward is inactive.", ar: "المكافأة غير مفعلة." },
  REWARD_NOT_STARTED: { fr: "Récompense pas encore disponible.", en: "Reward not available yet.", ar: "المكافأة غير متاحة بعد." },
  REWARD_EXPIRED: { fr: "Récompense expirée.", en: "Reward expired.", ar: "انتهت صلاحية المكافأة." },
  REWARD_OUT_OF_STOCK: { fr: "Récompense épuisée.", en: "Reward out of stock.", ar: "نفدت المكافأة." },
  REWARD_NOT_AVAILABLE_AT_BRANCH: { fr: "Récompense non disponible dans cette succursale.", en: "Reward not available at this branch.", ar: "المكافأة غير متاحة في هذا الفرع." },
  REWARD_LIMIT_REACHED: { fr: "Limite d'utilisation atteinte pour ce client.", en: "Usage limit reached for this customer.", ar: "تم بلوغ حد الاستعمال لهذا الزبون." },
  REWARD_MIN_PURCHASE: { fr: "Montant d'achat minimum requis pour cette récompense.", en: "This reward requires a minimum purchase.", ar: "تتطلب هذه المكافأة حداً أدنى للشراء." },
  TRANSACTION_NOT_FOUND: { fr: "Transaction introuvable.", en: "Transaction not found.", ar: "العملية غير موجودة." },
  ALREADY_REVERSED: { fr: "Transaction déjà annulée.", en: "Transaction already reversed.", ar: "تم إلغاء العملية من قبل." },
  NOT_REVERSIBLE: { fr: "Ce type de transaction ne peut pas être annulé.", en: "This transaction type cannot be reversed.", ar: "لا يمكن إلغاء هذا النوع من العمليات." },
  REASON_REQUIRED: { fr: "Un motif est obligatoire.", en: "A reason is required.", ar: "السبب إلزامي." },
  INVALID_POINTS: { fr: "Nombre de points invalide.", en: "Invalid points value.", ar: "عدد نقاط غير صالح." },
  CAMPAIGN_ALREADY_SENT: { fr: "Campagne déjà envoyée.", en: "Campaign already sent.", ar: "تم إرسال الحملة من قبل." },
  USE_DELETION_FLOW: { fr: "Utilisez le traitement des demandes de suppression.", en: "Use the deletion request flow.", ar: "استعمل مسار طلبات الحذف." },
  INVALID_CREDENTIALS: { fr: "Identifiant ou mot de passe incorrect.", en: "Wrong username or password.", ar: "اسم المستخدم أو كلمة المرور غير صحيحة." },
  NOT_STAFF: { fr: "Ce compte n'a pas accès au portail.", en: "This account has no portal access.", ar: "هذا الحساب لا يملك صلاحية الدخول." },
  NETWORK: { fr: "Problème de connexion. Réessayez.", en: "Connection problem. Try again.", ar: "مشكلة في الاتصال. أعد المحاولة." },
  UNKNOWN: { fr: "Une erreur est survenue.", en: "Something went wrong.", ar: "حدث خطأ ما." },
};

/** Extracts the UPPER_SNAKE code raised by the database (or returns UNKNOWN). */
export function errorCode(err: unknown): string {
  const msg =
    typeof err === "string" ? err
    : err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message)
    : "";
  const m = msg.match(/^[A-Z][A-Z0-9_]{2,}$/) ?? msg.match(/\b([A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+)\b/);
  if (/permission denied|row-level security/i.test(msg)) return "FORBIDDEN";
  if (/fetch failed|network/i.test(msg)) return "NETWORK";
  const code = m ? (m[1] ?? m[0]) : "UNKNOWN";
  return code in messages ? code : "UNKNOWN";
}

export function errorMessage(code: string, lang: Lang = "fr"): string {
  return (messages[code] ?? messages.UNKNOWN)[lang];
}
