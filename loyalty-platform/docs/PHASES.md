# Phase report

Each phase was implemented, tested against a real stack (Postgres 17 with the Supabase image, GoTrue auth,
PostgREST, a local mail catcher, the Next.js production build, Chromium), fixed, and documented.

## Phase 1 — Architecture and database

**Done** — Monorepo (`apps/web`, `apps/mobile`, `supabase`). 24 tables covering organizations, settings, branches,
profiles, roles/permissions/memberships (cashier and manager views), customers, loyalty accounts, transactions,
append-only points ledger, FIFO points lots, rewards, redemptions, products, promotions, campaigns,
notifications, push tokens, audit logs, API keys, rate limits, deletion requests. Composite foreign keys for tenant
isolation. Seed: demo organization, 5 branches, products, 4 rewards, 2 promotions.

**Tests** — migrations apply on a clean database and on the Supabase Postgres 17 image.

**Fixed** — PostgREST returned the loyalty account as an array (composite key): added a one-to-one unique key.

## Phase 2 — Authentication and roles

**Done** — Supabase Auth for customers (e-mail + password with 6-digit verification code, e-mail sign-in code,
optional SMS) and staff (username login for cashiers, e-mail for admins). `handle_new_user` creates the customer,
member code and loyalty account (with welcome bonus) server-side. RBAC (owner/admin/manager/cashier, 16
permissions), RLS on every table, column-level grants for self-service fields, branch scoping, rate limiting,
audit helpers. Next.js `proxy.ts` session refresh and route protection.

**Tests** — SQL suite: registration, duplicate phone/e-mail, RLS isolation (customer ↔ customer, org ↔ org,
cashier cannot read customers), anon access denied. E2E: wrong password, cashier blocked from `/admin`.

## Phase 3 — Loyalty engine

**Done** — `award_points` / `redeem_reward` / `reverse_transaction` / `adjust_points` / `expire_points`, server-side
points calculation (configurable MAD per point, minimum purchase, cap, promotions with multipliers/bonuses by
day and branch), idempotency, duplicate window with explicit confirmation, receipt de-duplication, row locking,
FIFO expiry, notifications in the customer's language, QR tokens (opaque, hashed, 5-minute TTL).

**Tests** — 91 SQL assertions incl. idempotent replay, conflicting replay, duplicate detection, negative /
oversized amounts, cross-branch redemption with one balance, reversal rules, adjustments, suspension, promotions,
expiry, QR expiry, ledger = balance invariants, append-only ledger and audit log.

**Fixed** — ambiguous column in `rewards_for_customer`; a reward with a minimum purchase was shown as eligible
without enough points.

## Phase 4 — Cashier portal

**Done** — `/cashier`: camera QR scanning, manual lookup (member code / phone), customer name + balance, amount
entry with live server preview, confirmation, success screen, duplicate warning flow, reward list with
eligibility and redemption, branch history, manager reversal with reason; French / Arabic (RTL) / English;
mobile-friendly. Same-origin protection on all cashier routes.

**Tests** — E2E with a fake camera streaming a real QR code: scan → 80 MAD → +8 points; repeated purchase flagged;
client-submitted points ignored; network retry not double-counted; other-branch posting refused; cashier cannot
reverse; cross-origin request refused; manager reversal from history.

**Fixed** — QR not decoded (scan region clipped the code); history names hidden by RLS (new
`staff_recent_transactions` function); origin check behind proxies.

## Phase 5 — Customer mobile app

**Done** — Expo app with all screens listed in [MOBILE.md](MOBILE.md): registration with verification code,
login (password / e-mail code / optional SMS), password recovery, home, QR card with auto-renewal and offline
fallback, rewards, history, notifications inbox and preferences, marketing consent, branch locator with map and
directions, profile editing, language switch (Arabic RTL without restart), account deletion request, push token
registration, runtime branding, session in the device keychain.

**Tests** — TypeScript and ESLint clean; Android and web bundles build; 29 E2E checks on the web build against the
real backend (sign-up with mailed code → card → cashier awards points → balance and notification in the app →
rewards → branches → consent stored with timestamp → Arabic RTL → forged balance update and self-award refused →
deletion request → wrong password → recovery code → new password).

**Fixed** — balance did not refresh when Realtime is unavailable (now refreshed on screen focus as well).

## Phase 6 — Admin dashboard

**Done** — KPIs (customers, new customers, transactions, points issued/redeemed, active rewards, repeat rate,
returning customers, loyalty-attributed sales, branch ranking, charts), date-range and branch filters; branches
(create/edit, hours, manager, stats); staff (create, role, branch, password, deactivate); customers (search,
profile, history, balance, suspend, audited point corrections, deletion requests); rewards, promotions, loyalty
settings and branding; POS API keys; audit log; transactions list.

**Tests** — E2E: admin dashboard, customer correction (+20 with reason) visible in audit log, settings change
applied immediately to the till preview, all admin pages render.

**Fixed** — customer detail page used an ambiguous relationship hint.

## Phase 7 — Notifications, rewards and reporting

**Done** — transactional notifications (points earned, redeemed, reward unlocked) in fr/ar/en; Expo push
dispatcher with lease, retries and invalid-token clean-up; campaigns with audiences (all, branch, inactive,
minimum points, new, birthday month, frequent), consent enforcement, scheduling, performance (opens, 7-day
conversions, sales); reports (daily/weekly/monthly series, branch comparison, reward popularity, growth) with CSV
exports (formula-injection safe).

**Tests** — SQL: audience respects consent, campaign idempotency, dispatcher lease. E2E: campaign received by a
consenting customer, CSV export contents.

## Phase 8 — Security, integration testing, deployment

**Done** — POS integration API (hashed keys, idempotency, rate limit, status codes), cron endpoint with
constant-time secret check, security headers, documentation (README, architecture, API, setup, deployment,
mobile/store guides), environment templates, demo account script without hard-coded credentials.

**Tests** — E2E: POS award 120 MAD → 12 points at Rabat Hay Riad, replay returns the same transaction, invalid key
401, cron 401 without secret / 200 with it, ledger sums equal balances for every account.

## Test summary

| Suite | Result |
|---|---|
| SQL (`npm run db:test`) | 91 / 91 |
| Web unit (`npm run web:test`) | 9 / 9 |
| Web E2E (`npm run web:e2e`) | 48 / 48 |
| Mobile E2E (web build) | 29 / 29 |
| Typecheck + lint (web, mobile) | clean |
| `next build` | OK |

## Remaining tasks and limitations

1. **Branding and content** — quince.ma could not be reached from the build environment, so the seed uses
   placeholder branch addresses (`[Demo]`), coordinates, phones, colours and texts. Replace them in the admin
   (Branches, Settings, Rewards, Promotions) and add the real logo and app icons.
2. **Native device testing** — the mobile app was verified with type checks, native bundling and the web build;
   it still needs to be run on real iOS and Android devices (camera brightness, push delivery, maps, RTL) via a
   development build. Push needs `EAS_PROJECT_ID`, FCM credentials and an Apple developer account.
3. **Store accounts** — Google Play Console and Apple Developer accounts, store listings, screenshots, privacy
   declarations (see MOBILE.md). CNDP declaration (law 09-08) before launch.
4. **SMS codes** — implemented but disabled until an SMS provider is configured in Supabase.
5. **POS integration** — only "award points" is exposed. Customer lookup and redemption endpoints for a POS, and
   any POS-specific connector, depend on the POS vendor's capabilities.
6. **Scheduling on Vercel Hobby** — sub-daily cron jobs require Vercel Pro, `pg_cron`, or an external scheduler.
7. **Admin UI language** — the admin dashboard is in French (the cashier portal and mobile app are trilingual).
8. **Tiers / gamification** (e.g. Silver/Gold levels), referral programme, Apple/Google Wallet passes and
   two-factor authentication for admins are not included and are natural next steps.
9. **Load testing** — functional and concurrency-safety tests were run; a load test on the production plan is
   recommended before a large campaign.
