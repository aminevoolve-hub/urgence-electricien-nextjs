#!/usr/bin/env node
/**
 * End-to-end test of the customer app, using its web build (react-native-web)
 * against a running Supabase stack. Native-only features (maps, push) are not
 * exercised here.
 *
 *   npx expo export -p web --output-dir dist-web
 *   node --env-file=.env scripts/e2e-web.mjs dist-web
 *
 * Env: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY,
 *      CASHIER_EMAIL / CASHIER_PASSWORD (a cashier created by create-demo-users),
 *      MAILPIT_URL (default http://127.0.0.1:54324), E2E_SCREENSHOTS (optional dir)
 */
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const DIST = resolve(process.argv[2] ?? "dist-web");
const SB_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const MAIL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const SHOTS = process.env.E2E_SCREENSHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
const ok = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); passed++; console.log("  ✔ " + msg); };
const step = (s) => console.log("\n▶ " + s);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `m-${name}.png`) }); };

// Static server with SPA fallback for the exported web build.
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".ttf": "font/ttf" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) file = join(DIST, "index.html");
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const APP = `http://127.0.0.1:${server.address().port}`;

async function mailCode(email) {
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent("to:" + email)}`)).json();
    if (list.messages?.length) {
      const msg = await (await fetch(`${MAIL}/api/v1/message/${list.messages[0].ID}`)).json();
      const code = (msg.Text ?? msg.HTML ?? "").match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
  }
  return null;
}

const browser = await chromium.launch();
let page;
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("  [page error]", e.message));

  // ---------------------------------------------------------------------------
  step("Registration with e-mail verification code");
  const suffix = Date.now().toString().slice(-7);
  const email = `app.${suffix}@example.com`;
  const phone = `06${suffix.slice(-7)}9`;
  await page.goto(APP);
  await page.getByText("Créer un compte").first().waitFor({ timeout: 30000 });
  // The seed carries Quince's offer: one stamp per purchase, five stamps = a chocolate bar.
  ok(await page.getByText("1 tampon par achat").count() > 0, "welcome screen shows the earning rule from the database (stamp card)");
  await shot(page, "01-welcome");
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await page.getByLabel("Nom complet").fill("Yasmine App");
  await page.getByLabel("Téléphone").fill(phone);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Mot de passe").fill("App-Test-2026!");
  await shot(page, "02-sign-up");
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await page.getByText("Vérifiez votre e-mail").waitFor();
  const code = await mailCode(email);
  ok(Boolean(code), "verification code received by e-mail");
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Vérifier" }).click();
  await page.getByText("Bonjour Yasmine").waitFor({ timeout: 20000 });
  ok(true, "account verified, customer lands on home");
  await page.getByText(/Plus que 5 achats pour/).waitFor();
  ok(true, "empty stamp card: five purchases to the chocolate bar");
  await shot(page, "03-home");

  // ---------------------------------------------------------------------------
  step("Loyalty card: opaque QR token + member code");
  await page.getByRole("tab", { name: /Ma carte/ }).click();
  await page.getByText("Code membre").waitFor();
  const memberCode = (await page.getByText(/^[A-Z0-9]{5}-[A-Z0-9]{5}$/).first().textContent()).trim();
  ok(/^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(memberCode), `member code displayed (${memberCode})`);
  ok(await page.locator("svg").filter({ has: page.locator("path") }).count() > 0, "QR code rendered");
  await page.getByText(/Code renouvelé dans \d+ s/).waitFor();
  ok(true, "QR token refresh countdown running");
  await shot(page, "04-card");

  // ---------------------------------------------------------------------------
  step("A purchase at the till stamps the card in the app");
  const cashier = createClient(SB_URL, ANON, { auth: { persistSession: false } });
  const { error: cErr } = await cashier.auth.signInWithPassword({ email: process.env.CASHIER_EMAIL, password: process.env.CASHIER_PASSWORD });
  ok(!cErr, "cashier signed in (server-side award)");
  const { data: mem } = await cashier.from("memberships").select("organization_id").single();
  const { data: found } = await cashier.rpc("staff_lookup_customer", { p_org: mem.organization_id, p_query: memberCode });
  ok(found?.customer_id || found?.id, "cashier found the customer by member code");
  const custId = found.customer_id ?? found.id;
  const { data: earned, error: aErr } = await cashier.rpc("award_points", { p_customer_id: custId, p_amount_mad: 45, p_idempotency_key: randomUUID() });
  ok(!aErr && earned.points === 1, `one stamp for a 45 MAD purchase (server-computed)` + (aErr ? `: ${aErr.message}` : ""));
  await page.getByRole("tab", { name: /Accueil/ }).click();
  await page.getByText(/Plus que 4 achats pour/).waitFor({ timeout: 15000 });
  ok(true, "home stamp card updated (4 purchases to go)");
  await page.getByText("Achat").first().waitFor();
  ok(true, "purchase listed in latest activity");
  await shot(page, "05-home-after-earn");

  // ---------------------------------------------------------------------------
  step("Rewards eligibility");
  // (tabs stay mounted on web; load the tab directly so hidden screens don't overlap)
  await page.goto(APP + "/rewards");
  await page.getByText("Encore 4 achats").waitFor();
  ok(true, "chocolate bar locked, purchases to go shown");
  for (const amount of [32, 58, 21, 76]) {
    const { error } = await cashier.rpc("award_points", { p_customer_id: custId, p_amount_mad: amount, p_idempotency_key: randomUUID() });
    ok(!error, `purchase of ${amount} MAD stamped`);
  }
  await page.reload();
  await page.getByText("Disponible").first().waitFor({ timeout: 15000 });
  ok(true, "fifth stamp: the chocolate bar is available");
  await shot(page, "06-rewards");
  await page.getByText("Disponible").filter({ visible: true }).first().click();
  await page.getByText(/Récompense choisie/).waitFor();
  ok(true, "use-reward screen shows card + reward for the cashier");
  await page.getByRole("button", { name: "Fermer" }).last().click();
  await page.waitForURL((u) => !u.pathname.startsWith("/use-reward"));

  // ---------------------------------------------------------------------------
  step("Branch locator");
  await page.goto(APP + "/branches");
  await page.getByText("Nos adresses").waitFor();
  ok(await page.getByText(/Quince /).count() >= 3, "the three Quince shops listed");
  await shot(page, "07-branches");
  await page.getByText("Quince Hay Riad").click();
  await page.getByText("Horaires").waitFor();
  ok(await page.getByText("Itinéraire").count() > 0 && await page.getByText("Lundi").count() > 0, "branch detail: hours + directions");
  await shot(page, "08-branch");
  await page.goBack();

  // ---------------------------------------------------------------------------
  step("Notifications inbox");
  await page.goto(APP + "/notifications");
  await page.getByText("+1 tampon").first().waitFor();
  ok(true, "stamp notification received");
  await shot(page, "09-notifications");

  // ---------------------------------------------------------------------------
  step("Preferences & marketing consent");
  await page.goto(APP + "/preferences");
  const consent = page.getByRole("switch", { name: "J'accepte les communications marketing" });
  await consent.waitFor();
  ok(!(await consent.isChecked()), "marketing consent off by default (not given at sign-up)");
  await consent.click();
  for (let i = 0; i < 20 && !(await consent.isChecked()); i++) await page.waitForTimeout(250);
  await page.waitForTimeout(500);
  const customerClient = createClient(SB_URL, ANON, { auth: { persistSession: false } });
  await customerClient.auth.signInWithPassword({ email, password: "App-Test-2026!" });
  const { data: me } = await customerClient.from("customers").select("marketing_consent, notify_offers, marketing_consent_at").single();
  ok(me.marketing_consent && me.notify_offers && me.marketing_consent_at, "consent stored with timestamp");
  await shot(page, "10-preferences");

  // ---------------------------------------------------------------------------
  step("Arabic (RTL)");
  await page.goto(APP + "/profile");
  await page.getByText("العربية").click();
  await page.getByText("حسابي").first().waitFor();
  const dir = await page.locator('[dir="rtl"], [style*="direction: rtl"]').count();
  ok(dir > 0, "layout switches to right-to-left");
  await shot(page, "11-profile-ar");
  const { data: me2 } = await customerClient.from("customers").select("locale").single();
  ok(me2.locale === "ar", "language preference saved for server-side notifications");
  await page.getByText("Français").click();

  // ---------------------------------------------------------------------------
  step("Security: the app cannot change its own points");
  const forge = await customerClient.from("loyalty_accounts").update({ points_balance: 9999 }).eq("customer_id", custId).select();
  ok(Boolean(forge.error) || forge.data.length === 0, "balance update rejected");
  const forge2 = await customerClient.rpc("award_points", { p_customer_id: custId, p_amount_mad: 1000, p_idempotency_key: randomUUID() });
  ok(forge2.error?.message === "FORBIDDEN", "award_points forbidden for customers");

  // ---------------------------------------------------------------------------
  step("Account deletion request");
  await page.goto(APP + "/delete-account");
  await page.getByRole("button", { name: "Confirmer la demande" }).click();
  await page.getByText(/Demande envoyée le/).waitFor();
  const { data: del } = await customerClient.from("account_deletion_requests").select("status").single();
  ok(del.status === "pending", "deletion request recorded for the admin team");
  await shot(page, "12-deletion");

  // ---------------------------------------------------------------------------
  step("Sign out and sign in with password, then password recovery by code");
  await page.goto(APP + "/profile");
  await page.getByText("Se déconnecter").click();
  await page.getByText("Créer un compte").first().waitFor();
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Mot de passe").fill("wrong-password");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.getByText("E-mail ou mot de passe incorrect.").waitFor();
  ok(true, "wrong password rejected with a clear message");
  await page.getByRole("button", { name: "Mot de passe oublié ?" }).click();
  await fetch(`${MAIL}/api/v1/messages`, { method: "DELETE" }).catch(() => {});
  await page.getByRole("button", { name: "Envoyer le code" }).click();
  const rcode = await mailCode(email);
  ok(Boolean(rcode), "recovery code received");
  await page.getByLabel("Code").fill(rcode);
  await page.getByLabel("Nouveau mot de passe").fill("New-App-Pass-2026");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByText("Bonjour Yasmine").waitFor({ timeout: 20000 });
  ok(true, "password reset and signed in");
  const check = await createClient(SB_URL, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password: "New-App-Pass-2026" });
  ok(!check.error, "new password works");

  console.log(`\n✔ ${passed} mobile app checks passed`);
} catch (e) {
  if (page) await shot(page, "zz-failure").catch(() => {});
  throw e;
} finally {
  await browser.close();
  server.close();
}
