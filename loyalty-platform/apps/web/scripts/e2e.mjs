#!/usr/bin/env node
/**
 * End-to-end test against a running stack (Supabase + this Next.js app).
 * Drives real user journeys: customer sign-up with e-mail OTP, cashier QR scan
 * through a (fake) camera, earn at branch 1, redeem at branch 5, manager
 * reversal, admin dashboard/reports/CSV, POS API, cron, and security checks.
 *
 * Usage:
 *   node --env-file=.env.local scripts/e2e.mjs
 * Env: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
 *      DEMO_ADMIN_PASSWORD, DEMO_CASHIER_PASSWORD (from create-demo-users), CRON_SECRET,
 *      WEB_URL (default http://127.0.0.1:3000), MAILPIT_URL (default http://127.0.0.1:54324 — local_smtp UI)
 *      E2E_SCREENSHOTS (directory, optional)
 * Requires Playwright + Chromium and ffmpeg (to feed the QR code to the fake camera).
 */
import { createRequire } from "node:module";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import QRCode from "qrcode";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WEB = process.env.WEB_URL ?? "http://127.0.0.1:3000";
const MAIL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const STAFF_PW = process.env.DEMO_CASHIER_PASSWORD;
const ADMIN_PW = process.env.DEMO_ADMIN_PASSWORD;
const SHOTS = process.env.E2E_SCREENSHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
const CUST_NAME = "Leila E2E " + Date.now().toString(36).slice(-5).toUpperCase();
const CAMPAIGN_NAME = "E2E campaign " + Date.now().toString(36);
const ok = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); passed++; console.log("  ✔ " + msg); };
const step = (s) => console.log("\n▶ " + s);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + ".png"), fullPage: true }); };

const service = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
const customerClient = createClient(SB_URL, ANON, { auth: { persistSession: false } });

// The journeys below check exact figures for the per-amount rule (10 MAD = 1 point, 20 MAD minimum,
// 10 welcome points, an espresso for 30 points). The seed carries Quince's real offer (a stamp card),
// so the run switches to that rule, pauses promotions and rewards, and restores everything afterwards.
const ORG = (await service.from("organizations").select("id").eq("slug", "quince").single()).data.id;
const { data: savedSettings } = await service.from("organization_settings")
  .select("earn_mode, mad_per_point, points_per_step, min_purchase_mad, welcome_bonus_points").eq("organization_id", ORG).single();
await service.from("organization_settings").update({ earn_mode: "spend", mad_per_point: 10, points_per_step: 1, min_purchase_mad: 20, welcome_bonus_points: 10 }).eq("organization_id", ORG);
const { data: livePromos } = await service.from("promotions").select("id").eq("is_active", true);
await service.from("promotions").update({ is_active: false }).in("id", (livePromos ?? []).map((p) => p.id));
const { data: liveRewards } = await service.from("rewards").select("id").eq("is_active", true);
await service.from("rewards").update({ is_active: false }).in("id", (liveRewards ?? []).map((r) => r.id));
const { data: testReward } = await service.from("rewards")
  .insert({ organization_id: ORG, name_i18n: { fr: "Espresso offert (e2e)" }, type: "free_item", points_cost: 30, sort_order: 0 }).select("id").single();
const restorePromos = async () => {
  await service.from("promotions").update({ is_active: true }).in("id", (livePromos ?? []).map((p) => p.id));
  await service.from("rewards").update({ is_active: false }).eq("id", testReward.id);
  await service.from("rewards").update({ is_active: true }).in("id", (liveRewards ?? []).map((r) => r.id));
  await service.from("organization_settings").update(savedSettings).eq("organization_id", ORG);
};

// ---------------------------------------------------------------------------
step("Customer registers in the app and confirms the e-mail OTP");
const email = `e2e.${Date.now()}@example.com`;
const phone = "06" + String(Math.floor(10_000_000 + Math.random() * 89_999_999));
const { error: suErr } = await customerClient.auth.signUp({
  email, password: "Client-Demo-2026",
  options: { data: { org_slug: "quince", full_name: CUST_NAME, phone, locale: "fr", marketing_consent: true } },
});
ok(!suErr, "sign-up accepted" + (suErr ? `: ${suErr.message}` : ""));
let code = null;
for (let i = 0; i < 20 && !code; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent("to:" + email)}`)).json();
  if (list.messages?.length) {
    const msg = await (await fetch(`${MAIL}/api/v1/message/${list.messages[0].ID}`)).json();
    code = (msg.Text ?? msg.HTML ?? "").match(/\b(\d{6})\b/)?.[1] ?? null;
  }
}
ok(Boolean(code), "6-digit OTP received by e-mail");
const { data: verified, error: vErr } = await customerClient.auth.verifyOtp({ email, token: code, type: "signup" });
ok(!vErr && verified.session, "OTP verified, customer signed in");

const { data: me } = await customerClient.from("customers").select("id, member_code, phone, loyalty_accounts(points_balance)").single();
ok(me && me.loyalty_accounts.points_balance === 10, "loyalty account created with 10 welcome points");
ok(me.phone === "+212" + phone.slice(1), "phone stored in E.164");

const { data: qr } = await customerClient.rpc("issue_qr_token");
ok(qr?.payload?.startsWith("LYL1.") && !qr.payload.includes(me.member_code), "QR payload is an opaque token (no personal data)");

// Feed the QR code to Chromium's fake camera
const dir = mkdtempSync(join(tmpdir(), "e2e-qr-"));
await QRCode.toFile(join(dir, "qr.png"), qr.payload, { width: 480, margin: 6 });
execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-loop", "1", "-i", join(dir, "qr.png"), "-t", "4", "-vf", "scale=640:480:force_original_aspect_ratio=decrease,pad=640:480:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p", "-r", "10", join(dir, "qr.y4m")]);

const browser = await chromium.launch({
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${join(dir, "qr.y4m")}`],
});
async function login(username, password) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, permissions: ["camera"] });
  const page = await ctx.newPage();
  await page.goto(WEB + "/login");
  await page.fill("input[name=identifier]", username);
  await page.fill("input[name=password]", password);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
  return { ctx, page };
}

try {
  // -------------------------------------------------------------------------
  step("Cashier (O'Village) logs in with a username and scans the QR with the camera");
  const bad = await browser.newPage();
  await bad.goto(WEB + "/login");
  await bad.fill("input[name=identifier]", "caisse.casa-ovillage");
  await bad.fill("input[name=password]", "wrong-password");
  await bad.click("button[type=submit]");
  await bad.getByText("Identifiant ou mot de passe incorrect").waitFor();
  ok(true, "wrong password rejected");
  await bad.close();

  const c1 = await login("caisse.casa-ovillage", STAFF_PW);
  ok(new URL(c1.page.url()).pathname === "/cashier", "cashier lands on the till");
  const blocked = await c1.page.goto(WEB + "/admin/settings");
  ok(new URL(c1.page.url()).pathname !== "/admin/settings" || blocked.status() === 403, "cashier cannot open the admin dashboard");
  await c1.page.goto(WEB + "/cashier");
  await shot(c1.page, "01-cashier-idle");
  await c1.page.getByRole("button", { name: "Activer la caméra" }).click();
  await c1.page.getByText(CUST_NAME).waitFor({ timeout: 20000 });
  ok(true, "camera scan identified the customer");
  ok(await c1.page.getByText("10", { exact: true }).first().isVisible(), "current balance displayed");

  await c1.page.fill("input[inputmode=decimal]", "80");
  await c1.page.getByText("+8", { exact: true }).waitFor();
  ok(true, "80 MAD previews +8 points");
  await shot(c1.page, "02-cashier-earn");
  await c1.page.getByRole("button", { name: "Valider l'achat" }).click();
  await c1.page.getByText("Opération réussie").waitFor();
  ok(await c1.page.getByText("18 points").isVisible(), "transaction confirmed, new balance 18");
  await shot(c1.page, "03-cashier-success");

  step("Duplicate protection on an identical purchase (manual member-code entry)");
  await c1.page.getByRole("button", { name: "Client suivant" }).click();
  await c1.page.fill("input[placeholder*='Code membre']", me.member_code.replace("-", ""));
  await c1.page.getByRole("button", { name: "Rechercher" }).click();
  await c1.page.getByText(CUST_NAME).waitFor();
  await c1.page.fill("input[inputmode=decimal]", "80");
  await c1.page.getByRole("button", { name: "Valider l'achat" }).click();
  await c1.page.getByText("Doublon possible").waitFor();
  ok(true, "identical purchase within the window is flagged");
  await shot(c1.page, "04-cashier-duplicate");
  await c1.page.getByRole("button", { name: "Oui, c'est un nouvel achat" }).click();
  await c1.page.getByText("Opération réussie").waitFor();
  ok(await c1.page.getByText("26 points").isVisible(), "confirmed repeat purchase recorded (26)");

  step("API hardening (cashier session)");
  const forged = await c1.page.request.post(WEB + "/api/cashier/earn", {
    data: { customerId: me.id, amount: 50, points: 99999, idempotencyKey: randomUUID() },
  });
  const forgedJson = await forged.json();
  ok(forgedJson.ok && forgedJson.data.points === 5, "client-supplied 'points' ignored: 50 MAD = 5 points (balance 31)");
  const key = randomUUID();
  const r1 = await (await c1.page.request.post(WEB + "/api/cashier/earn", { data: { customerId: me.id, amount: 42, idempotencyKey: key } })).json();
  const r2 = await (await c1.page.request.post(WEB + "/api/cashier/earn", { data: { customerId: me.id, amount: 42, idempotencyKey: key } })).json();
  ok(r1.ok && r2.ok && r2.data.replayed === true && r2.data.balance === r1.data.balance, "network retry with same idempotency key does not double-award");
  const otherBranch = await c1.page.request.post(WEB + "/api/cashier/earn", { data: { customerId: me.id, amount: 30, idempotencyKey: randomUUID(), branchId: "00000000-0000-4000-8000-0000000000b5" } });
  ok(otherBranch.status() === 400 && (await otherBranch.json()).error.code === "BRANCH_FORBIDDEN", "cashier cannot post to another branch");
  const rev = await c1.page.request.post(WEB + "/api/cashier/reverse", { data: { transactionId: r1.data.transaction_id, reason: "test" } });
  ok(rev.status() === 403, "cashier cannot reverse transactions");
  const csrf = await c1.page.request.post(WEB + "/api/cashier/earn", { headers: { Origin: "https://evil.example" }, data: { customerId: me.id, amount: 30, idempotencyKey: randomUUID() } });
  ok(csrf.status() === 403, "cross-origin request rejected");

  // -------------------------------------------------------------------------
  step("Customer redeems at another branch (Sela Park) — single shared balance");
  const c5 = await login("caisse.agadir-selapark", STAFF_PW);
  await c5.page.fill("input[placeholder*='Code membre']", phone);
  await c5.page.getByRole("button", { name: "Rechercher" }).click();
  await c5.page.getByText(CUST_NAME).waitFor();
  ok(await c5.page.getByText("35", { exact: true }).first().isVisible(), "Sela Park sees the balance earned at O'Village (35)");
  await c5.page.getByRole("button", { name: /Récompenses/ }).click();
  await shot(c5.page, "05-cashier-rewards");
  await c5.page.getByRole("button", { name: "Utiliser" }).first().click();
  await c5.page.getByRole("button", { name: "Confirmer" }).click();
  await c5.page.getByText("Opération réussie").waitFor();
  ok(await c5.page.getByText("5 points").isVisible(), "espresso redeemed (−30), balance 5");
  await shot(c5.page, "06-cashier-redeemed");

  step("Customer sees history and notifications in the app (RLS)");
  const { data: txns } = await customerClient.from("loyalty_transactions").select("type, points, branches(name)").order("created_at");
  ok(txns.length === 6 && txns.some((t) => t.type === "redeem" && t.branches.name.includes("Sela Park")), "customer sees own 6 transactions incl. Sela Park redemption");
  const { data: notifs } = await customerClient.from("notifications").select("kind, title");
  ok(notifs.some((n) => n.kind === "points_earned") && notifs.some((n) => n.kind === "points_redeemed") && notifs.some((n) => n.kind === "reward_unlocked"), "points earned / reward unlocked / redeemed notifications created");
  const hack = await customerClient.rpc("award_points", { p_customer_id: me.id, p_amount_mad: 5000, p_idempotency_key: randomUUID() });
  ok(hack.error?.message === "FORBIDDEN", "customer cannot award themselves points");
  const hack2 = await customerClient.from("loyalty_accounts").update({ points_balance: 99999 }).eq("customer_id", me.id).select();
  ok(Boolean(hack2.error) || hack2.data.length === 0, "customer cannot edit their balance");
  const anon = createClient(SB_URL, ANON, { auth: { persistSession: false } });
  const anonRead = await anon.from("customers").select("id");
  ok(Boolean(anonRead.error) || anonRead.data.length === 0, "anonymous visitors cannot read customers");

  // -------------------------------------------------------------------------
  step("Manager (O'Village) reverses a transaction from the history page");
  const m1 = await login("manager.casa-ovillage", STAFF_PW);
  await m1.page.goto(WEB + "/cashier/history");
  await shot(m1.page, "07-manager-history");
  const row = m1.page.locator("tr", { hasText: CUST_NAME }).filter({ hasText: "+4" }).first();
  await row.getByRole("button", { name: "Annuler" }).click();
  await m1.page.fill("input[placeholder='Motif (obligatoire)']", "Erreur de saisie du montant");
  const [revRes] = await Promise.all([
    m1.page.waitForResponse((r) => r.url().endsWith("/api/cashier/reverse")),
    m1.page.getByRole("button", { name: "OK" }).click(),
  ]);
  const revJson = await revRes.json();
  ok(revJson.ok, "reversal accepted by the server " + (revJson.ok ? "" : JSON.stringify(revJson.error)));
  await row.getByText("Annulée : Erreur de saisie du montant").waitFor();
  const { data: afterRev } = await customerClient.from("loyalty_accounts").select("points_balance").single();
  ok(afterRev.points_balance === 1, "reversal removed 4 points (balance 1)");

  // -------------------------------------------------------------------------
  step("Administrator: dashboard, customers, reports, CSV, settings");
  const a = await login("admin@demo.local", ADMIN_PW);
  ok(new URL(a.page.url()).pathname === "/admin", "admin lands on the dashboard");
  await a.page.getByText("Clients inscrits").waitFor();
  await shot(a.page, "08-admin-dashboard");
  await a.page.goto(WEB + "/admin/customers?q=" + me.member_code);
  await a.page.getByRole("link", { name: CUST_NAME }).click();
  await a.page.getByText("Corriger les points").waitFor();
  await a.page.fill("input[name=delta]", "20");
  await a.page.fill("input[name=reason]", "Geste commercial suite réclamation");
  await a.page.getByRole("button", { name: "Appliquer la correction" }).click();
  await a.page.getByText("Correction enregistrée").waitFor();
  ok(true, "points corrected with an audited reason");
  await shot(a.page, "09-admin-customer");
  await a.page.goto(WEB + "/admin/reports?bucket=day&range=7d");
  await a.page.getByText("Popularité des récompenses").waitFor();
  await shot(a.page, "10-admin-reports");
  const csv = await (await a.page.request.get(WEB + "/api/admin/export?type=transactions&range=7d")).text();
  ok(csv.includes("member_code") && csv.includes(me.member_code), "CSV export contains the transactions");
  await a.page.goto(WEB + "/admin/audit?action=points.adjust");
  await a.page.getByText("points.adjust").first().waitFor();
  ok(true, "adjustment visible in the audit log");
  await a.page.goto(WEB + "/admin/settings");
  await a.page.fill("input[name=mad_per_point]", "5");
  await a.page.getByRole("button", { name: "Enregistrer les paramètres" }).click();
  await a.page.getByText("Paramètres enregistrés").waitFor();
  const prev = await (await a.page.request.post(WEB + "/api/cashier/preview", { data: { amount: 80, branchId: "00000000-0000-4000-8000-0000000000b1" } })).json();
  ok(prev.data.points === 16 || prev.data.points === 32, "rule change applies immediately (80 MAD at 5 MAD/pt)");
  await a.page.fill("input[name=mad_per_point]", "10");
  await a.page.getByRole("button", { name: "Enregistrer les paramètres" }).click();
  await a.page.getByText("Paramètres enregistrés").waitFor();
  for (const p of ["/admin/branches", "/admin/staff", "/admin/rewards", "/admin/promotions", "/admin/campaigns", "/admin/transactions", "/admin/integrations"]) {
    const res = await a.page.goto(WEB + p);
    ok(res.status() === 200, `admin page ${p} renders`);
    if (p === "/admin/campaigns" || p === "/admin/staff") await shot(a.page, "11-admin" + p.replaceAll("/", "-"));
  }

  step("Marketing campaign respects consent");
  await a.page.goto(WEB + "/admin/campaigns");
  await a.page.fill("input[name=name]", CAMPAIGN_NAME);
  await a.page.fill("input[name=title_fr]", "Offre du week-end");
  await a.page.fill("textarea[name=body_fr]", "Double points ce week-end !");
  await a.page.getByRole("button", { name: "Enregistrer" }).click();
  await a.page.getByText("Brouillon enregistré").waitFor();
  await a.page.reload();
  await a.page.locator("tr", { hasText: CAMPAIGN_NAME }).getByRole("button", { name: "Envoyer" }).click();
  await a.page.locator("tr", { hasText: CAMPAIGN_NAME }).getByText("sent").waitFor();
  const { data: camp } = await customerClient.from("notifications").select("title").eq("kind", "campaign");
  ok(camp.some((n) => n.title === "Offre du week-end"), "consenting customer received the campaign");

  // -------------------------------------------------------------------------
  step("POS integration API (API key) and cron");
  const prefix = "lk_" + randomBytes(4).toString("hex");
  const full = `${prefix}.${randomBytes(24).toString("base64url")}`;
  await service.from("api_keys").insert({ organization_id: "00000000-0000-4000-8000-000000000001", branch_id: "00000000-0000-4000-8000-0000000000b2",
    name: "E2E POS", key_prefix: prefix, key_hash: "\\x" + createHash("sha256").update(full).digest("hex") });
  const idem = randomUUID();
  const pos = async () => fetch(WEB + "/api/v1/pos/transactions", { method: "POST", headers: { Authorization: `Bearer ${full}`, "Idempotency-Key": idem, "Content-Type": "application/json" },
    body: JSON.stringify({ customer: me.member_code, amount_mad: 120, receipt_number: "POS-" + idem.slice(0, 8) }) });
  const p1 = await pos(); const p1j = await p1.json();
  ok(p1.status === 201 && p1j.data.points_earned === 12 && p1j.data.branch.includes("Hay Riad"), "POS awards 12 points for 120 MAD at Rabat Hay Riad");
  const p2 = await pos(); const p2j = await p2.json();
  ok(p2.status === 200 && p2j.data.replayed && p2j.data.new_balance === p1j.data.new_balance, "POS retry is idempotent");
  const badKey = await fetch(WEB + "/api/v1/pos/transactions", { method: "POST", headers: { Authorization: `Bearer ${prefix}.wrongwrongwrongwrongwrong`, "Idempotency-Key": randomUUID() }, body: "{}" });
  ok(badKey.status === 401, "invalid API key rejected");
  const cronNo = await fetch(WEB + "/api/cron?job=expire");
  ok(cronNo.status === 401, "cron requires the secret");
  const cronOk = await fetch(WEB + "/api/cron?job=expire", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  ok(cronOk.status === 200, "cron job runs with the secret");

  step("Ledger integrity");
  const { data: acct } = await service.from("loyalty_accounts").select("id, points_balance").eq("customer_id", me.id).single();
  const { data: ledger } = await service.from("points_ledger").select("delta").eq("account_id", acct.id);
  ok(ledger.reduce((s, l) => s + l.delta, 0) === acct.points_balance, `ledger sums to balance (${acct.points_balance})`);
} finally {
  await browser.close();
  await restorePromos();
}
console.log(`\n✔ ${passed} end-to-end checks passed`);
