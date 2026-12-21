# Loyalty Platform

A multi-tenant, multi-branch digital loyalty program for cafés and restaurants, built first for a
Moroccan coffee-shop chain with 5 branches (MAD currency, French / Arabic / English).

| Part | Stack | Folder |
|---|---|---|
| Customer app (iOS / Android) | Expo SDK 58, React Native, Expo Router, TypeScript | `apps/mobile` |
| Cashier portal + admin dashboard + server API | Next.js 16 (App Router), React 19, Tailwind 4, TypeScript | `apps/web` |
| Database, auth, security, loyalty engine | Supabase (Postgres 17, Auth, RLS, SQL functions) | `supabase` |

The existing POS stays in place. Cashiers use the web portal next to it (scan the customer's QR code with the
device camera, type the receipt amount). If the POS can later call an HTTP API, it can award points directly
through the [POS integration endpoint](docs/API.md#pos-integration-api).

## Key principles

- **The server decides points.** Every points operation is a SQL function (`award_points`, `redeem_reward`,
  `reverse_transaction`, …) that recomputes the amount from the organization's rules, checks permissions,
  locks the account row, writes an append-only ledger and an audit log. Neither the mobile app nor the cashier's
  browser ever submits a points value.
- **Row-level security everywhere.** Customers see only their own data; cashiers only reach customers through
  a lookup function; each organization is isolated.
- **Duplicate protection.** Idempotency keys (network retries), a configurable duplicate window for identical
  purchases (cashier must confirm), and unique receipt numbers per branch.
- **No hardcoded brand.** App name, logo, colours, rules, rewards, branches and offers come from the database.

## Repository layout

```
loyalty-platform/
├── apps/
│   ├── mobile/            Expo customer app
│   └── web/               Next.js: /cashier (till), /admin (dashboard), /api (server API)
├── supabase/
│   ├── migrations/        schema, RLS, loyalty engine, reporting, grants, realtime
│   ├── seed.sql           demo organization, 5 branches, rewards, promotions
│   ├── templates/         e-mail templates (verification / sign-in / recovery codes)
│   ├── tests/             SQL test suite (91 assertions)
│   └── config.jsonc       Supabase CLI configuration
├── scripts/test-db.sh     runs the SQL test suite on a throw-away Postgres
└── docs/                  architecture, API, setup, deployment, mobile, phase report
```

## Quick start (local)

```bash
cd loyalty-platform
npm install                       # Supabase CLI
npx supabase start                # Postgres + Auth + Studio + local mail (Docker)
npx supabase db reset             # migrations + seed (5 demo branches)

cd apps/web && cp .env.example .env.local   # paste the keys printed by `supabase start`
npm install && npm run dev                  # http://localhost:3000
npm run seed:users                          # demo admin, managers, cashiers (prints passwords)

cd ../mobile && cp .env.example .env        # URL + anon key
npm install && npx expo start               # scan the QR code with Expo Go
```

Full instructions: **[docs/SETUP.md](docs/SETUP.md)**.

## Documentation

| Document | Content |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, data model, security model, flows |
| [docs/API.md](docs/API.md) | SQL functions (RPC), cashier/admin HTTP API, POS integration API, cron |
| [docs/SETUP.md](docs/SETUP.md) | Local install, production Supabase, admin and cashier accounts |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Web deployment (Vercel), background jobs, security checklist |
| [docs/MOBILE.md](docs/MOBILE.md) | Expo builds, push notifications, Google Play and App Store submission |
| [docs/PHASES.md](docs/PHASES.md) | What was built and tested in each phase, and what remains |

## Tests

| Suite | Command | Result |
|---|---|---|
| Database (SQL) | `npm run db:test` | 91 assertions |
| Web unit tests | `npm run web:test` | 9 tests |
| Web end-to-end (real stack, camera QR scan) | `npm run web:e2e` | 48 checks |
| Mobile end-to-end (web build, real stack) | see [docs/MOBILE.md](docs/MOBILE.md#testing) | 29 checks |
