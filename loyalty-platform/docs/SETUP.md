# Installation and account setup

## Requirements

- Node.js 20+ (22 recommended) and npm
- Docker (for the local Supabase stack)
- For the mobile app: Expo Go on a phone, or an [EAS](https://expo.dev/eas) account for builds

## 1. Local development

```bash
cd loyalty-platform
npm install                     # installs the Supabase CLI locally
npx supabase start              # Postgres, Auth, REST, Realtime, Studio, local mail catcher
npx supabase db reset           # applies supabase/migrations/* then supabase/seed.sql
```

`supabase start` prints the API URL, the **anon key** and the **service_role key**. Studio is at
http://127.0.0.1:54323 and the local mailbox (verification codes) at http://127.0.0.1:54324.

The seed creates the organization `quince` with Quince's own data from quince.ma:

- **3 shops:**
  - Casablanca O'Village, daily 10h–22h
  - Rabat Hay Riad, daily 7h–23h
  - Agadir Sela Park, daily 8h–22h
- **The loyalty offer**, "Cinq achats, un chocolat offert": `earn_mode = 'visit'`, one stamp per purchase. One reward, a 180 g Quince chocolate bar, costs 5 stamps.
- **A banner** presenting the offer in the app.

Map coordinates are not published on quince.ma. Add them in Admin → Succursales so the app can sort shops by distance; directions work without them.

The per-amount rule ("10 MAD = 1 point") is still available. Switch to it in Admin → Paramètres → Mode de cumul.

### Web (cashier portal + admin)

```bash
cd apps/web
cp .env.example .env.local      # fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
                                # SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET
npm install
npm run dev                     # http://localhost:3000
```

### Demo accounts

```bash
# optional: choose the passwords, otherwise random ones are generated and printed once
echo 'DEMO_ADMIN_PASSWORD=…' >> .env.local
echo 'DEMO_CASHIER_PASSWORD=…' >> .env.local
npm run seed:users
```

| Account | Login | Scope |
|---|---|---|
| Administrator | `admin@demo.local` (or `DEMO_ADMIN_EMAIL`) | whole organization → `/admin` |
| Manager × 3 | `manager.casa-ovillage`, `manager.rabat-hayriad`, `manager.agadir-selapark` | own branch: till, history, reversals, reports |
| Cashier × 3 | `caisse.casa-ovillage`, `caisse.rabat-hayriad`, `caisse.agadir-selapark` | own branch: till only → `/cashier` |

No credentials are stored in the code. The script is idempotent and must **not** be used in production with
demo passwords.

### Mobile app

```bash
cd apps/mobile
cp .env.example .env            # EXPO_PUBLIC_SUPABASE_URL = http://<your-computer-LAN-IP>:54321
npm install
npx expo start                  # scan the QR code with Expo Go
```

Use your computer's LAN IP (not `127.0.0.1`) so the phone can reach Supabase. Maps and push notifications need a
development build (see [MOBILE.md](MOBILE.md)).

### Tests

```bash
npm run db:test                 # SQL suite on a throw-away Postgres (needs a local postgres install)
npm run web:test                # unit tests
npm run web:e2e                 # full journey against the running stack (needs Playwright Chromium + ffmpeg)
```

## 2. Production Supabase project

1. Create a project at https://supabase.com (region close to Morocco, e.g. `eu-west-3` Paris or `eu-central-1`).
2. Link and push the schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push                # applies supabase/migrations
   ```
   Do **not** run `seed.sql` in production; create the real organization instead (below).
3. **Auth settings** (Dashboard → Authentication):
   - Email: enable *Confirm email*; OTP length 6; OTP expiry 3600 s.
   - Email templates: paste `supabase/templates/confirmation.html` (Confirm signup), `magic_link.html`
     (Magic Link) and `recovery.html` (Reset password). They use `{{ .Token }}` so customers type a code — no
     deep link needed.
   - SMTP: configure a real provider (Resend, Postmark, Brevo, Amazon SES…). The built-in sender is for tests only.
   - Phone (optional): enable an SMS provider (Twilio, MessageBird, Vonage) to allow SMS codes, then build the app
     with `EXPO_PUBLIC_ENABLE_PHONE_OTP=true`.
   - Rate limits: keep the defaults or lower them; enable CAPTCHA if sign-up abuse appears.
   - Minimum password length: 8.
4. **Realtime**: the migration adds `notifications` to the `supabase_realtime` publication (live balance in the app).
5. **pg_cron** (optional): Database → Extensions → enable `pg_cron`, then re-run migration `…000005` (or run the
   `cron.schedule` statements from it) to expire points and launch scheduled campaigns from the database.
6. **Backups**: enable Point-in-Time Recovery on a paid plan.

### Create the organization (first tenant)

Run in the SQL editor (adapt values):

```sql
insert into public.organizations (slug, name, legal_name, timezone, default_locale)
values ('quince', 'Quince', 'Quince SARL', 'Africa/Casablanca', 'fr')
returning id;   -- keep this id

insert into public.organization_settings (organization_id, app_name, primary_color, secondary_color, background_color,
  support_email, support_phone, privacy_url, terms_url,
  mad_per_point, points_per_step, min_purchase_mad, points_expiry_months, welcome_bonus_points)
values ('<org-id>', 'Quince Rewards', '#640A35', '#F2C14E', '#F7F3E0',
  'contact@quince.ma', '+212…', 'https://quince.ma/confidentialite', 'https://quince.ma/conditions',
  10, 1, 20, 12, 10);
```

Branches, rewards, promotions and all settings can then be managed from the admin dashboard.

### Create the first administrator

1. Dashboard → Authentication → *Add user* → e-mail + strong password (tick *Auto confirm*).
2. SQL editor:
   ```sql
   insert into public.memberships (organization_id, user_id, role, username)
   select '<org-id>', id, 'owner', 'admin' from auth.users where email = 'owner@quince.ma';
   ```
3. Log in at `https://<web-domain>/login` with the e-mail. Enable a password manager; rotate if shared.

### Create cashier and manager accounts

Admin → **Équipe** (`/admin/staff`) → *Nouveau collaborateur*: full name, **login username**
(e.g. `caisse.ovillage.amine`, lowercase letters, digits, `.`, `-`, `_`), optional e-mail, role
(*Caissier* / *Manager* / *Administrateur*), branch (required for cashiers and managers) and an initial password
(10 characters minimum). Each cashier gets an individual account — do not share logins: every transaction records
the cashier, branch and time.

- Cashiers log in with the username (no e-mail needed; an internal address `<username>.<org>@staff.invalid`
  is used behind the scenes). The username is resolved in the organization named by `NEXT_PUBLIC_DEFAULT_ORG_SLUG`.
- *Modifier* on a staff row changes role, branch, password or deactivates the account (refused from the next
  request). All changes are audited.

### New organizations (SaaS)

Repeat *Create the organization* and *first administrator* with a new slug. Each organization is fully isolated by
RLS. Build a mobile app per organization with its own `EXPO_PUBLIC_ORG_SLUG` and store listing, or keep one app
per brand. For a cashier portal per tenant, deploy the web app with a different `NEXT_PUBLIC_DEFAULT_ORG_SLUG`
(admins log in by e-mail and can belong to several organizations).
