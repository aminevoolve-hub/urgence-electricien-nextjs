#!/usr/bin/env node
/**
 * Applies loyalty-platform/supabase/migrations/*.sql to the Supabase database, in order, each in its own
 * transaction. Applied versions are recorded in supabase_migrations.schema_migrations (the same table the
 * Supabase CLI uses), so `supabase db push` and this script can be mixed safely.
 *
 * On Vercel it runs before `next build` (see the "vercel-build" script) but ONLY for production builds,
 * so preview deployments never change the production database.
 *
 * Optional: SEED_DEMO_DATA=true also applies supabase/seed.sql once, when no organization exists yet
 * (demo environments only — the seed contains placeholder branches).
 *
 * Needs: POSTGRES_URL_NON_POOLING (set by the Vercel ↔ Supabase integration) or DATABASE_URL.
 * Usage: node scripts/migrate.mjs            (locally: node --env-file=.env.local scripts/migrate.mjs)
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = path.dirname(fileURLToPath(import.meta.url));
const supabaseDir = path.resolve(here, "../../../supabase");

if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") {
  console.log(`[migrate] skipped (VERCEL_ENV=${process.env.VERCEL_ENV}); migrations run on production builds only.`);
  process.exit(0);
}

const url = process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
if (!url) {
  if (process.env.VERCEL) {
    console.error("[migrate] POSTGRES_URL_NON_POOLING is not set: connect the Supabase integration to this project.");
    process.exit(1);
  }
  console.log("[migrate] no database URL set, nothing to do.");
  process.exit(0);
}

// The integration's URL carries sslmode=require and pooler options; TLS is set here instead.
// MIGRATE_NO_SSL=1 is only for a local Postgres without TLS.
const dbUrl = new URL(url);
dbUrl.searchParams.delete("sslmode");
dbUrl.searchParams.delete("supa");
const sql = postgres(dbUrl.toString(), { ssl: process.env.MIGRATE_NO_SSL ? false : "require", max: 1, onnotice: () => {} });

try {
  await sql`create schema if not exists supabase_migrations`;
  await sql`create table if not exists supabase_migrations.schema_migrations (
    version text primary key, statements text[], name text)`;
  const applied = new Set((await sql`select version from supabase_migrations.schema_migrations`).map((r) => r.version));

  const files = (await readdir(path.join(supabaseDir, "migrations"))).filter((f) => f.endsWith(".sql")).sort();
  let count = 0;
  for (const file of files) {
    const [version, ...rest] = file.replace(/\.sql$/, "").split("_");
    if (applied.has(version)) continue;
    const body = await readFile(path.join(supabaseDir, "migrations", file), "utf8");
    console.log(`[migrate] applying ${file}`);
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into supabase_migrations.schema_migrations (version, statements, name)
               values (${version}, ${[body]}, ${rest.join("_")})`;
    });
    count++;
  }
  console.log(`[migrate] ${count} migration(s) applied, ${applied.size} already present.`);

  // One-shot demo reset: RESET_DEMO_DATA=<tag> wipes the "quince" demo organization and the
  // demo accounts (@demo.local, @staff.invalid) once, then the seed below runs again. The tag is
  // recorded, so later builds with the same value do nothing. Never set this on a real tenant.
  const resetTag = process.env.RESET_DEMO_DATA;
  let reseed = false;
  if (resetTag && process.env.SEED_DEMO_DATA === "true") {
    const version = `demo-reset-${resetTag}`;
    const [done] = await sql`select 1 from supabase_migrations.schema_migrations where version = ${version}`;
    if (done) {
      console.log(`[migrate] demo reset "${resetTag}" already done, skipped.`);
    } else {
      console.log(`[migrate] resetting demo data ("${resetTag}")`);
      await sql.begin(async (tx) => {
        await tx`alter table public.points_ledger disable trigger points_ledger_append_only`;
        await tx`alter table public.audit_logs disable trigger audit_logs_append_only`;
        const org = tx`select id from public.organizations where slug = 'quince'`;
        await tx`delete from public.reward_redemptions where organization_id in (${org})`;
        await tx`delete from public.points_lots where organization_id in (${org})`;
        await tx`delete from public.points_ledger where organization_id in (${org})`;
        await tx`delete from public.loyalty_transactions where organization_id in (${org})`;
        await tx`delete from public.audit_logs where organization_id in (${org})`;
        await tx`delete from public.organizations where slug = 'quince'`;
        await tx`delete from auth.users where email like '%@demo.local' or email like '%@staff.invalid'`;
        await tx`alter table public.points_ledger enable trigger points_ledger_append_only`;
        await tx`alter table public.audit_logs enable trigger audit_logs_append_only`;
        await tx`insert into supabase_migrations.schema_migrations (version, name) values (${version}, 'demo_reset')`;
      });
      reseed = true;
    }
  }

  if (process.env.SEED_DEMO_DATA === "true") {
    const [{ n }] = await sql`select count(*)::int as n from public.organizations`;
    if (n === 0 || reseed) {
      console.log("[migrate] applying demo seed (supabase/seed.sql)");
      const seed = await readFile(path.join(supabaseDir, "seed.sql"), "utf8");
      await sql.begin((tx) => tx.unsafe(seed));
    } else {
      console.log("[migrate] demo seed skipped: organizations already exist.");
    }
  }
} catch (err) {
  console.error("[migrate] failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
