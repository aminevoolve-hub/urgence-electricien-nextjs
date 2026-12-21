"use server";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { errorCode, errorMessage } from "@/lib/errors";

export type ActionState = { ok?: string; error?: string; secret?: string } | null;

const fail = (e: unknown): ActionState => {
  const code = errorCode(e);
  if (code === "UNKNOWN") console.error("[admin action]", e);
  return { error: errorMessage(code) };
};
const invalid = (e: z.ZodError): ActionState => ({ error: "Formulaire invalide : " + e.issues.map((i) => `${i.path.join(".")} ${i.message}`).join(", ") });

const str = (max = 200) => z.string().trim().max(max);
const optStr = (max = 200) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const optNum = z.string().trim().optional().transform((v) => (v ? Number(v.replace(",", ".")) : null)).pipe(z.number().finite().nullable());
const bool = z.string().optional().transform((v) => v === "on" || v === "true");
const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "couleur #RRGGBB");
const i18n = (form: FormData, key: string) => {
  const o: Record<string, string> = {};
  for (const l of ["fr", "ar", "en"]) { const v = String(form.get(`${key}_${l}`) ?? "").trim(); if (v) o[l] = v.slice(0, 500); }
  return o;
};
const dt = z.string().trim().optional().transform((v) => (v ? new Date(v).toISOString() : null));
const uuids = (form: FormData, key: string) => {
  const v = form.getAll(key).map(String).filter((s) => z.uuid().safeParse(s).success);
  return v.length ? v : null;
};

// ---------------------------------------------------------------------------
// Settings & branding
// ---------------------------------------------------------------------------
const settingsSchema = z.object({
  app_name: str(60).min(2), logo_url: optStr(500), primary_color: hex, secondary_color: hex, background_color: hex,
  font_heading: str(60).min(2), font_body: str(60).min(2), support_email: optStr(120), support_phone: optStr(30),
  terms_url: optStr(500), privacy_url: optStr(500),
  earn_mode: z.enum(["spend", "visit"]),
  mad_per_point: z.coerce.number().positive().max(10000), points_per_step: z.coerce.number().int().min(1).max(1000),
  min_purchase_mad: z.coerce.number().min(0), max_purchase_mad: z.coerce.number().positive(),
  points_expiry_months: optNum.pipe(z.number().int().min(1).max(120).nullable()),
  welcome_bonus_points: z.coerce.number().int().min(0).max(10000),
  duplicate_window_seconds: z.coerce.number().int().min(0).max(3600),
  qr_token_ttl_seconds: z.coerce.number().int().min(30).max(86400),
  max_points_per_txn: z.coerce.number().int().positive(),
});

export async function saveSettings(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireStaff("settings.manage");
  const p = settingsSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const db = await createClient();
  const { data: before } = await db.from("organization_settings").select("*").eq("organization_id", ctx.organization.id).single();
  const { error } = await db.from("organization_settings").update(p.data).eq("organization_id", ctx.organization.id);
  if (error) return fail(error);
  await audit(ctx.organization.id, "settings.update", "organization_settings", ctx.organization.id, { before, after: p.data });
  revalidatePath("/", "layout");
  return { ok: "Paramètres enregistrés." };
}

// ---------------------------------------------------------------------------
// Branches
// ---------------------------------------------------------------------------
const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const branchSchema = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "code A-Z, 0-9, -"),
  name: str(120).min(2), address_line: str(300).min(3), city: str(80).min(2), postal_code: optStr(12),
  latitude: optNum.pipe(z.number().min(-90).max(90).nullable()), longitude: optNum.pipe(z.number().min(-180).max(180).nullable()),
  phone: optStr(30), email: optStr(120), manager_user_id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  is_active: bool,
});

export async function saveBranch(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireStaff("branches.manage");
  const p = branchSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const opening_hours: Record<string, string[][]> = {};
  for (const d of days) {
    const o = String(form.get(`open_${d}`) ?? ""), c = String(form.get(`close_${d}`) ?? "");
    if (/^\d{2}:\d{2}$/.test(o) && /^\d{2}:\d{2}$/.test(c)) opening_hours[d] = [[o, c]];
  }
  const { id, ...rest } = p.data;
  const row = { ...rest, manager_user_id: rest.manager_user_id ?? null, opening_hours, organization_id: ctx.organization.id };
  const db = await createClient();
  const res = id
    ? await db.from("branches").update(row).eq("id", id).eq("organization_id", ctx.organization.id).select("id").single()
    : await db.from("branches").insert(row).select("id").single();
  if (res.error) return fail(res.error.code === "23505" ? { message: "Ce code de succursale existe déjà." } : res.error);
  await audit(ctx.organization.id, id ? "branch.update" : "branch.create", "branch", res.data.id, row);
  revalidatePath("/admin/branches");
  if (!id) redirect(`/admin/branches/${res.data.id}`);
  return { ok: "Succursale enregistrée." };
}

// ---------------------------------------------------------------------------
// Staff (cashiers, managers, admins) — needs the service role to create auth users
// ---------------------------------------------------------------------------
const staffSchema = z.object({
  full_name: str(120).min(2),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, "3–40 caractères a-z 0-9 . _ -"),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal("").transform(() => undefined)),
  role: z.enum(["admin", "manager", "cashier"]),
  branch_id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  password: z.string().min(10, "10 caractères minimum").max(72),
});

export async function createStaff(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireStaff("staff.manage");
  const p = staffSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const s = p.data;
  if (s.role !== "admin" && !s.branch_id) return { error: "Un caissier ou un manager doit être affecté à une succursale." };
  if (s.role === "admin" && ctx.role !== "owner" && ctx.role !== "admin") return { error: errorMessage("FORBIDDEN") };

  const admin = createAdminClient();
  if (s.branch_id) {
    const { data: b } = await admin.from("branches").select("id").eq("id", s.branch_id).eq("organization_id", ctx.organization.id).maybeSingle();
    if (!b) return { error: errorMessage("BRANCH_FORBIDDEN") };
  }
  const { data: taken } = await admin.from("memberships").select("id").eq("organization_id", ctx.organization.id).eq("username", s.username).maybeSingle();
  if (taken) return { error: "Cet identifiant est déjà utilisé." };

  // Staff without a personal e-mail get a non-routable login address.
  const email = s.email ?? `${s.username}.${ctx.organization.slug}@staff.invalid`;
  const { data: created, error } = await admin.auth.admin.createUser({
    email, password: s.password, email_confirm: true,
    user_metadata: { full_name: s.full_name, account_type: "staff" },
  });
  if (error || !created.user) return { error: error?.message.includes("already") ? "Cet e-mail est déjà utilisé." : errorMessage("UNKNOWN") };

  const { error: mErr } = await admin.from("memberships").insert({
    organization_id: ctx.organization.id, user_id: created.user.id, role: s.role,
    branch_id: s.role === "admin" ? null : s.branch_id, username: s.username,
  });
  if (mErr) { await admin.auth.admin.deleteUser(created.user.id); return fail(mErr); }
  await admin.from("audit_logs").insert({
    organization_id: ctx.organization.id, actor_user_id: ctx.userId, action: "staff.create", entity_type: "membership",
    entity_id: created.user.id, branch_id: s.branch_id ?? null, details: { username: s.username, role: s.role },
  });
  revalidatePath("/admin/staff");
  return { ok: `Compte « ${s.username} » créé. Communiquez le mot de passe au collaborateur de façon sécurisée.` };
}

export async function updateStaff(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireStaff("staff.manage");
  const p = z.object({
    user_id: z.uuid(), role: z.enum(["admin", "manager", "cashier"]),
    branch_id: z.uuid().optional().or(z.literal("").transform(() => undefined)), is_active: bool,
    new_password: z.string().max(72).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  if (p.data.user_id === ctx.userId) return { error: "Vous ne pouvez pas modifier votre propre compte ici." };
  if (p.data.role !== "admin" && !p.data.branch_id) return { error: "Succursale obligatoire pour ce rôle." };
  const db = await createClient(); // RLS: staff.manage, cannot touch owners
  const { error, count } = await db.from("memberships")
    .update({ role: p.data.role, branch_id: p.data.role === "admin" ? null : p.data.branch_id, is_active: p.data.is_active }, { count: "exact" })
    .eq("organization_id", ctx.organization.id).eq("user_id", p.data.user_id);
  if (error) return fail(error);
  if (!count) return { error: errorMessage("FORBIDDEN") };
  if (p.data.new_password) {
    if (p.data.new_password.length < 10) return { error: "Mot de passe : 10 caractères minimum." };
    const { error: pErr } = await createAdminClient().auth.admin.updateUserById(p.data.user_id, { password: p.data.new_password });
    if (pErr) return fail(pErr);
  }
  await audit(ctx.organization.id, "staff.update", "membership", p.data.user_id, { ...p.data, new_password: p.data.new_password ? "***" : undefined });
  revalidatePath("/admin/staff");
  return { ok: "Collaborateur mis à jour." };
}

// ---------------------------------------------------------------------------
// Rewards & promotions
// ---------------------------------------------------------------------------
const rewardSchema = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  type: z.enum(["free_item", "discount_percent", "discount_amount", "special"]),
  points_cost: z.coerce.number().int().min(1).max(1_000_000),
  value: optNum, image_url: optStr(500),
  valid_from: dt, valid_until: dt,
  stock: optNum.pipe(z.number().int().min(0).nullable()),
  max_per_customer: optNum.pipe(z.number().int().min(1).nullable()),
  min_purchase_mad: optNum.pipe(z.number().min(0).nullable()),
  sort_order: z.coerce.number().int().default(0),
  is_active: bool,
});

export async function saveReward(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireStaff("rewards.manage");
  const p = rewardSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const name_i18n = i18n(form, "name");
  if (!name_i18n.fr) return { error: "Le nom en français est obligatoire." };
  const { id, ...rest } = p.data;
  const row = { ...rest, name_i18n, description_i18n: i18n(form, "description"), branch_ids: uuids(form, "branch_ids"), organization_id: ctx.organization.id };
  const db = await createClient();
  const res = id
    ? await db.from("rewards").update(row).eq("id", id).eq("organization_id", ctx.organization.id).select("id").single()
    : await db.from("rewards").insert(row).select("id").single();
  if (res.error) return fail(res.error);
  await audit(ctx.organization.id, id ? "reward.update" : "reward.create", "reward", res.data.id, row);
  revalidatePath("/admin/rewards");
  if (!id) redirect("/admin/rewards");
  return { ok: "Récompense enregistrée." };
}

export async function toggleReward(form: FormData) {
  const ctx = await requireStaff("rewards.manage");
  const id = z.uuid().parse(form.get("id"));
  const active = form.get("active") === "true";
  const db = await createClient();
  await db.from("rewards").update({ is_active: active }).eq("id", id).eq("organization_id", ctx.organization.id);
  await audit(ctx.organization.id, active ? "reward.activate" : "reward.deactivate", "reward", id, {});
  revalidatePath("/admin/rewards");
}

const promoSchema = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  name: str(120).min(2),
  type: z.enum(["multiplier", "bonus_points", "discount", "banner"]),
  multiplier: z.coerce.number().min(1).max(10).default(1),
  bonus_points: z.coerce.number().int().min(0).max(10000).default(0),
  discount_percent: optNum.pipe(z.number().min(0).max(100).nullable()),
  min_purchase_mad: z.coerce.number().min(0).default(0),
  starts_at: z.string().trim().min(1).transform((v) => new Date(v).toISOString()),
  ends_at: dt, banner_image_url: optStr(500), show_in_app: bool, is_active: bool,
});

export async function savePromotion(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireStaff("promotions.manage");
  const p = promoSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const dow = form.getAll("days_of_week").map(Number).filter((n) => n >= 1 && n <= 7);
  const { id, ...rest } = p.data;
  const row = {
    ...rest, organization_id: ctx.organization.id, title_i18n: i18n(form, "title"), description_i18n: i18n(form, "description"),
    days_of_week: dow.length ? dow : null, branch_ids: uuids(form, "branch_ids"),
  };
  const db = await createClient();
  const res = id
    ? await db.from("promotions").update(row).eq("id", id).eq("organization_id", ctx.organization.id).select("id").single()
    : await db.from("promotions").insert(row).select("id").single();
  if (res.error) return fail(res.error);
  await audit(ctx.organization.id, id ? "promotion.update" : "promotion.create", "promotion", res.data.id, row);
  revalidatePath("/admin/promotions");
  if (!id) redirect("/admin/promotions");
  return { ok: "Promotion enregistrée." };
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------
export async function adjustPoints(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff("points.adjust");
  const p = z.object({ customer_id: z.uuid(), delta: z.coerce.number().int().refine((n) => n !== 0), reason: str(500).min(5), key: z.string().min(8) })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const db = await createClient();
  const { error } = await db.rpc("adjust_points", { p_customer_id: p.data.customer_id, p_delta: p.data.delta, p_reason: p.data.reason, p_idempotency_key: p.data.key });
  if (error) return fail(error);
  revalidatePath(`/admin/customers/${p.data.customer_id}`);
  return { ok: "Correction enregistrée et tracée dans le journal d'audit." };
}

export async function setCustomerStatus(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff("customers.manage");
  const p = z.object({ customer_id: z.uuid(), status: z.enum(["active", "suspended"]), reason: optStr(500) }).safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const db = await createClient();
  const { error } = await db.rpc("set_customer_status", { p_customer_id: p.data.customer_id, p_status: p.data.status, p_reason: p.data.reason });
  if (error) return fail(error);
  revalidatePath(`/admin/customers/${p.data.customer_id}`);
  return { ok: p.data.status === "suspended" ? "Compte suspendu." : "Compte réactivé." };
}

export async function processDeletion(form: FormData) {
  await requireStaff("customers.manage");
  const id = z.uuid().parse(form.get("request_id"));
  const approve = form.get("approve") === "true";
  const db = await createClient();
  const { data: userId, error } = await db.rpc("process_account_deletion", { p_request_id: id, p_approve: approve });
  if (error) throw new Error(errorMessage(errorCode(error)));
  if (approve && userId) await createAdminClient().auth.admin.deleteUser(userId as string); // remove login credentials
  revalidatePath("/admin/customers");
}

// ---------------------------------------------------------------------------
// Campaigns
// ---------------------------------------------------------------------------
export async function saveCampaign(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireStaff("campaigns.manage");
  const p = z.object({
    name: str(120).min(2),
    audience_type: z.enum(["all", "branch", "inactive", "min_points", "new", "birthday_month", "frequent"]),
    audience_value: z.string().trim().optional(),
    branch_id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    promotion_id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    scheduled_at: dt,
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const title_i18n = i18n(form, "title"), body_i18n = i18n(form, "body");
  if (!title_i18n.fr || !body_i18n.fr) return { error: "Titre et message en français obligatoires." };
  const n = Number(p.data.audience_value || 0);
  const audience: Record<string, unknown> = { type: p.data.audience_type };
  if (p.data.audience_type === "branch") { if (!p.data.branch_id) return { error: "Choisissez une succursale." }; audience.branch_id = p.data.branch_id; }
  if (p.data.audience_type === "inactive" || p.data.audience_type === "new") audience.days = n || 30;
  if (p.data.audience_type === "min_points") audience.points = n || 100;
  if (p.data.audience_type === "frequent") audience.visits = n || 5;
  const db = await createClient();
  const { error } = await db.from("marketing_campaigns").insert({
    organization_id: ctx.organization.id, name: p.data.name, title_i18n, body_i18n, audience,
    promotion_id: p.data.promotion_id ?? null, scheduled_at: p.data.scheduled_at,
    status: p.data.scheduled_at ? "scheduled" : "draft", created_by: ctx.userId,
  });
  if (error) return fail(error);
  revalidatePath("/admin/campaigns");
  return { ok: p.data.scheduled_at ? "Campagne programmée." : "Brouillon enregistré. Vous pouvez l'envoyer depuis la liste." };
}

export async function launchCampaign(form: FormData) {
  await requireStaff("campaigns.manage");
  const id = z.uuid().parse(form.get("id"));
  const db = await createClient();
  const { error } = await db.rpc("launch_campaign", { p_campaign_id: id });
  if (error) throw new Error(errorMessage(errorCode(error)));
  // Deliver now instead of waiting for the cron
  const { dispatchPendingNotifications } = await import("@/lib/push");
  await dispatchPendingNotifications(500).catch((e) => console.error("[push]", e));
  revalidatePath("/admin/campaigns");
}

export async function cancelCampaign(form: FormData) {
  const ctx = await requireStaff("campaigns.manage");
  const id = z.uuid().parse(form.get("id"));
  const db = await createClient();
  await db.from("marketing_campaigns").update({ status: "cancelled" }).eq("id", id).eq("organization_id", ctx.organization.id);
  revalidatePath("/admin/campaigns");
}

// ---------------------------------------------------------------------------
// POS integration keys
// ---------------------------------------------------------------------------
export async function createApiKey(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireStaff("api_keys.manage");
  const p = z.object({ name: str(80).min(2), branch_id: z.uuid().optional().or(z.literal("").transform(() => undefined)) }).safeParse(Object.fromEntries(form));
  if (!p.success) return invalid(p.error);
  const prefix = "lk_" + randomBytes(4).toString("hex");
  const secret = randomBytes(24).toString("base64url");
  const full = `${prefix}.${secret}`;
  const admin = createAdminClient();
  const { error } = await admin.from("api_keys").insert({
    organization_id: ctx.organization.id, branch_id: p.data.branch_id ?? null, name: p.data.name,
    key_prefix: prefix, key_hash: "\\x" + createHash("sha256").update(full).digest("hex"), created_by: ctx.userId,
  });
  if (error) return fail(error);
  await admin.from("audit_logs").insert({ organization_id: ctx.organization.id, actor_user_id: ctx.userId, action: "api_key.create", entity_type: "api_key", entity_id: prefix, details: { name: p.data.name } });
  revalidatePath("/admin/integrations");
  return { ok: "Clé créée. Copiez-la maintenant : elle ne sera plus affichée.", secret: full };
}

export async function revokeApiKey(form: FormData) {
  const ctx = await requireStaff("api_keys.manage");
  const id = z.uuid().parse(form.get("id"));
  const admin = createAdminClient();
  await admin.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("organization_id", ctx.organization.id);
  await admin.from("audit_logs").insert({ organization_id: ctx.organization.id, actor_user_id: ctx.userId, action: "api_key.revoke", entity_type: "api_key", entity_id: id });
  revalidatePath("/admin/integrations");
}

// ---------------------------------------------------------------------------
async function audit(org: string, action: string, entityType: string, entityId: string, details: unknown) {
  const ctx = await requireStaff();
  await createAdminClient().from("audit_logs").insert({
    organization_id: org, actor_user_id: ctx.userId, action, entity_type: entityType, entity_id: entityId,
    details: JSON.parse(JSON.stringify(details ?? {})),
  });
}
