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

```bash
npx supabase db push     # applies new files in supabase/migrations (never edit an applied migration)
```

Run `npm run db:test` before pushing a migration.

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
