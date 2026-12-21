# Deployment

## Web app (cashier portal + admin + API) on Vercel

1. Import the Git repository in Vercel → **Root Directory**: `loyalty-platform/apps/web` (framework: Next.js).
2. Environment variables (Production and Preview), from `apps/web/.env.example`:

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service role key — **server only**, never prefixed `NEXT_PUBLIC_` |
   | `NEXT_PUBLIC_DEFAULT_ORG_SLUG` | `quince` |
   | `NEXT_PUBLIC_SITE_URL` | `https://fidelite.quince.ma` |
   | `CRON_SECRET` | long random string (`openssl rand -base64 48`) |
   | `EXPO_ACCESS_TOKEN` | only if *Enhanced push security* is enabled in Expo |

3. Domain: add e.g. `fidelite.quince.ma` (HTTPS is automatic). The camera scanner requires HTTPS.
4. Cron (`apps/web/vercel.json`): one daily job (02:15 UTC) that expires points, launches due campaigns and
   sends pending push notifications — this fits the Vercel Hobby plan, which only allows daily cron jobs.
   Push notifications for transactions are already sent right after each cashier action. On Vercel Pro you can
   add more frequent entries (e.g. `/api/cron?job=dispatch` every 5 minutes, `/api/cron?job=campaigns` every
   10 minutes); otherwise enable `pg_cron` or call `/api/cron?job=dispatch` from an external scheduler with the
   `Authorization: Bearer $CRON_SECRET` header.
5. Supabase → Authentication → URL configuration: set *Site URL* to the web domain.

Any Node.js host works too: `npm ci && npm run build && npm start` (port 3000) behind HTTPS, plus a scheduler
calling `/api/cron`.

## Cashier devices

- Any tablet or phone with a camera and a recent browser (Chrome on Android, Safari on iOS). Open the portal,
  *Add to Home Screen*, allow camera access once.
- Use one account per cashier. Log out at the end of the shift (sessions also expire).
- If the camera is unavailable, use manual entry (member code or phone).

## Database migrations

On Vercel, migrations apply automatically: the project's build command is `npm run vercel-build`
(`apps/web/vercel.json`), which runs `scripts/migrate.mjs` before `next build`. It uses
`POSTGRES_URL_NON_POOLING` (set by the Vercel ↔ Supabase integration), applies each new file of
`supabase/migrations` in its own transaction, records it in `supabase_migrations.schema_migrations` (the table the
Supabase CLI uses) and runs on **production builds only** — previews never touch the database. A failed migration
fails the build, so the live version stays up. `SEED_DEMO_DATA=true` also applies `seed.sql` once, when no
organization exists (demo environments only). To start a demo over, add `RESET_DEMO_DATA=<any new tag>` next to it:
the next production build deletes the `quince` organization with all its data and every `@demo.local` /
`@staff.invalid` account, then seeds again. Each tag runs once (it is recorded like a migration). Never set it on a
real tenant.

Manually, either way works and they can be mixed:

```bash
npx supabase db push                                        # Supabase CLI
cd apps/web && node --env-file=.env.local scripts/migrate.mjs   # same script as the build
```

Never edit an applied migration. Run `npm run db:test` before pushing a migration.

## Production security checklist

- [ ] Service role key only in server environment variables (Vercel, CI secrets); rotate if exposed.
- [ ] Demo users not created in production; first owner created manually (see SETUP.md).
- [ ] Real SMTP provider configured; e-mail confirmation enabled.
- [ ] `CRON_SECRET` set and long; POS API keys created per integration, bound to a branch when possible.
- [ ] Supabase: PITR backups enabled, SSL enforced (default), network restrictions if available, MFA on dashboard
      accounts.
- [ ] Admin accounts use strong unique passwords; remove staff who leave (deactivate in *Équipe*).
- [ ] Review *Journal d'audit* regularly (adjustments, reversals, consent changes, staff changes).
- [ ] Privacy policy and terms URLs set in *Paramètres* (shown in the app); process deletion requests within
      30 days (Admin → Clients → *Demandes de suppression*). Moroccan law 09-08: declare the processing to the
      CNDP before launch.
- [ ] Monitor `/api/health` and Supabase logs.

## Rollback

- Web: redeploy the previous Vercel deployment (instant).
- Database: migrations are additive; to undo, write a new migration. Use PITR for data recovery.
- Mobile: `eas update` (JavaScript-only fixes) or submit a new build.
