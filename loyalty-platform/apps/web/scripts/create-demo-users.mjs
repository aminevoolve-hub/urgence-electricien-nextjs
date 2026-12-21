#!/usr/bin/env node
/**
 * Creates DEMO staff accounts (customers register themselves in the mobile app) for the seeded organization:
 *   - 1 administrator           (DEMO_ADMIN_EMAIL)
 *   - 1 manager per branch      (username: manager.<branch-code>)
 *   - 1 cashier per branch      (username: caisse.<branch-code>)
 *
 * No credentials are hard-coded: passwords come from DEMO_ADMIN_PASSWORD /
 * DEMO_CASHIER_PASSWORD, or are generated randomly and printed ONCE.
 * Safe to re-run: existing usernames are skipped.
 *
 * Usage:  node --env-file=.env.local scripts/create-demo-users.mjs
 * Needs:  NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_DEFAULT_ORG_SLUG
 * NEVER run this against production with the demo passwords.
 */
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const slug = process.env.NEXT_PUBLIC_DEFAULT_ORG_SLUG || "quince";
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. node --env-file=.env.local …)");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const gen = () => randomBytes(9).toString("base64url") + "A1";
const adminPassword = process.env.DEMO_ADMIN_PASSWORD || gen();
const staffPassword = process.env.DEMO_CASHIER_PASSWORD || gen();

const { data: org, error: orgErr } = await db.from("organizations").select("id, slug, name").eq("slug", slug).single();
if (orgErr || !org) { console.error(`Organization "${slug}" not found. Did you run the seed?`, orgErr?.message); process.exit(1); }
const { data: branches } = await db.from("branches").select("id, code, name").eq("organization_id", org.id).order("code");

const created = [];
async function ensureStaff({ username, fullName, email, role, branchId, password }) {
  const { data: existing } = await db.from("memberships").select("id").eq("organization_id", org.id).eq("username", username).maybeSingle();
  if (existing) { created.push({ username, role, status: "exists (password unchanged)" }); return null; }
  const loginEmail = email || `${username}.${org.slug}@staff.invalid`;
  const { data, error } = await db.auth.admin.createUser({
    email: loginEmail, password, email_confirm: true, user_metadata: { full_name: fullName, account_type: "staff" },
  });
  if (error) throw new Error(`${username}: ${error.message}`);
  const { error: mErr } = await db.from("memberships").insert({ organization_id: org.id, user_id: data.user.id, role, branch_id: branchId, username });
  if (mErr) throw new Error(`${username}: ${mErr.message}`);
  created.push({ username, email: loginEmail, role, password, status: "created" });
  return data.user.id;
}

await ensureStaff({ username: "admin", fullName: "Administrateur démo", email: process.env.DEMO_ADMIN_EMAIL || "admin@demo.local", role: "admin", branchId: null, password: adminPassword });
for (const b of branches ?? []) {
  const code = b.code.toLowerCase();
  const managerId = await ensureStaff({ username: `manager.${code}`, fullName: `Manager ${b.name}`, role: "manager", branchId: b.id, password: staffPassword });
  if (managerId) await db.from("branches").update({ manager_user_id: managerId }).eq("id", b.id);
  await ensureStaff({ username: `caisse.${code}`, fullName: `Caisse ${b.name}`, role: "cashier", branchId: b.id, password: staffPassword });
}

console.log(`\nDemo staff for "${org.name}" (${org.slug}). Log in at /login with the username or e-mail.\n`);
console.table(created.map(({ username, email, role, password, status }) => ({ username, email: email ?? "", role, password: password ?? "", status })));
console.log("\nStore these passwords now — they are not saved anywhere else.\n");
