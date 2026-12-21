# Architecture

## Components

```
 ┌──────────────────────┐      ┌──────────────────────────────┐      ┌──────────────────────────┐
 │ Customer app (Expo)  │      │ Web (Next.js on Vercel)      │      │ Existing POS (unchanged) │
 │ iOS / Android        │      │  /cashier  till (camera QR)  │      │ optional: HTTP call to   │
 │ anon key + user JWT  │      │  /admin    dashboard         │◄─────┤ /api/v1/pos/transactions │
 └──────────┬───────────┘      │  /api/*    server routes     │      └──────────────────────────┘
            │                  └──────────────┬───────────────┘
            │  HTTPS (PostgREST / Auth)       │ user JWT (RLS)   service key (server only:
            ▼                                 ▼                  POS API, cron, staff creation)
 ┌──────────────────────────────────────────────────────────────────────────────────────────┐
 │ Supabase                                                                                 │
 │  Auth (e-mail + password, e-mail codes, optional SMS)                                    │
 │  Postgres: tables with RLS · SECURITY DEFINER functions (loyalty engine) · audit/ledger   │
 │  Realtime (customer notifications) · optional pg_cron                                    │
 └──────────────────────────────────────────────────────────────────────────────────────────┘
            │
            ▼  Expo Push API (notifications dispatched by /api/cron and after each transaction)
```

- The **mobile app** only uses the public anon key and the customer's session. It reads its own rows (RLS) and
  calls a handful of customer functions (`issue_qr_token`, `rewards_for_customer`, `register_push_token`,
  `request_account_deletion`). It never writes points.
- The **web app** runs on the server: route handlers and server actions call Supabase **with the logged-in staff
  member's JWT**, so RLS and in-function permission checks apply. The service-role key is used only where no
  user is involved (POS API keys, cron jobs, creating staff logins, deleting an auth user after anonymisation).
- **Background jobs** (`/api/cron`): points expiry, scheduled campaigns, push delivery. Can also run with
  `pg_cron` inside the database.

## Multi-tenancy

Every business table carries `organization_id`. Foreign keys are composite `(organization_id, id)` so a row can
never reference another organization's branch or customer. Staff access goes through `memberships`
(user × organization × role × branch). A customer record belongs to one organization; the same person can be a
customer of several organizations with one login. The mobile app is built per organization (`EXPO_PUBLIC_ORG_SLUG`)
and loads its branding at runtime.

## Data model (main tables)

| Table | Purpose |
|---|---|
| `organizations`, `organization_settings` | Tenant + branding (name, logo, colours, fonts) + loyalty rules (MAD per point, minimum purchase, max points per transaction, expiry months, welcome bonus, duplicate window, QR token lifetime) |
| `branches` | Name, address, coordinates, phone, e-mail, opening hours (JSON), manager, active flag |
| `profiles` | One per auth user (staff and customers) |
| `permissions`, `role_permissions`, `memberships` | RBAC: roles `owner`, `admin`, `manager`, `cashier`; managers and cashiers are tied to a branch. Views `cashiers`, `managers` |
| `customers` | Member code, name, phone (E.164), e-mail, birth date, preferred branch, language, consent and notification preferences, status |
| `loyalty_accounts` | One per customer: balance (≥ 0), lifetime earned/redeemed, spend, visits. Shared by all branches |
| `customer_qr_tokens` | SHA-256 hashes of short-lived QR tokens (the token itself is never stored) |
| `loyalty_transactions` | Every earn / redeem / adjustment / reversal / expiry / bonus with branch, cashier or API key, amount, idempotency key, receipt number, reversal fields |
| `points_ledger` | Append-only signed movements with balance after each movement |
| `points_lots` | FIFO lots used for expiry and for consuming the oldest points first |
| `rewards`, `reward_redemptions` | Catalogue (i18n names, cost, validity, stock, per-customer limit, minimum purchase, branch restriction) and redemptions |
| `products` | Optional product catalogue (for rewards / future POS mapping) |
| `promotions` | Points multipliers and bonus points by date, weekday, branch; app banners |
| `marketing_campaigns`, `notifications`, `push_tokens` | Campaigns with audience rules; per-customer inbox; device tokens |
| `audit_logs` | Append-only record of every sensitive action (who, what, before/after, branch) |
| `api_keys` | Hashed POS integration keys (optionally bound to a branch) |
| `rate_limits` | Fixed-window counters used by sensitive functions |
| `account_deletion_requests` | Customer requests processed by an administrator (anonymisation) |

## Loyalty engine (SQL functions)

All in `supabase/migrations/20261221000003_loyalty_engine.sql`, `SECURITY DEFINER` with a fixed `search_path`.

**Earning (`award_points`)**

1. Check the caller is staff with `transactions.earn` in the customer's organization; cashiers and managers may
   only post to their own branch (`BRANCH_FORBIDDEN`); staff cannot credit themselves.
2. Rate limit (30 per minute per staff member).
3. Idempotency: same key + same payload returns the original transaction (`replayed: true`); same key with a
   different payload → `IDEMPOTENCY_CONFLICT`.
4. Lock the loyalty account (`SELECT … FOR UPDATE`) — concurrent requests are serialised.
5. Validate amount (min purchase, max), receipt number unique per branch, and the **duplicate window**: an
   identical amount for the same customer at the same branch within N seconds returns `DUPLICATE_SUSPECTED`
   unless the cashier explicitly confirms.
6. Compute points: `floor(amount / mad_per_point) × points_per_step`, apply the best active promotion
   (multiplier or bonus), cap at `max_points_per_txn`.
7. Write transaction, ledger entry, points lot, update the account, audit log, notifications
   (points earned, reward unlocked) in the customer's language.

**Redeeming (`redeem_reward`)** — same safeguards; checks reward validity window, stock, per-customer limit,
branch restriction, minimum purchase and balance; consumes the oldest lots first.

**Reversal (`reverse_transaction`)** — managers (own branch) and admins; a reason is mandatory; a transaction can
be reversed once; the balance can never go negative.

**Other** — `adjust_points` (admin correction with reason), `expire_points` (lots older than
`points_expiry_months`), `staff_lookup_customer` (QR token, member code or phone; audited),
`preview_earn` (what the till shows before confirming), reports and campaign functions
(`20261221000004_reporting_campaigns.sql`).

## QR codes

The customer's QR code contains `LYL1.<random 192-bit token>` — no personal data. The token is issued by
`issue_qr_token()` (only its SHA-256 hash is stored), expires after `qr_token_ttl_seconds` (default 5 minutes),
and the app renews it automatically. A screenshot is useless after expiry. If the phone is offline, the cashier
types the member code shown under the QR code, or searches by phone number.

## Security model

| Threat | Control |
|---|---|
| Customer inflates their balance | No write grants on balances/transactions; all changes through staff-only functions; points computed server-side |
| Cashier abuse | Individual accounts; branch-scoped; cannot reverse; every action audited with cashier ID, branch, time; self-transactions forbidden; rate limits |
| Double scan / network retry | Idempotency keys, duplicate window with explicit confirmation, unique receipt numbers |
| Race conditions | Row lock on the loyalty account inside one database transaction |
| Data leakage between tenants | RLS on every table, composite foreign keys, organization checks in every function |
| Customer data exposure to cashiers | Cashiers cannot read the customers table; lookup returns only name, member code, masked phone, status and balance |
| Stolen QR screenshot | 5-minute single-purpose token |
| Brute force | Supabase Auth rate limits; function-level rate limits; generic login errors |
| Tampering with history | Ledger and audit tables are append-only (triggers block UPDATE/DELETE) |
| Cross-site requests on cashier API | Same-origin check on all `/api/cashier/*` and admin routes; cookies `SameSite=Lax`; security headers |
| Leaked POS key | Keys stored as SHA-256 hashes, shown once, revocable, optionally bound to one branch |

## Main flows

**Earn at the till** — Cashier opens `/cashier` → scans QR (camera) or types member code/phone →
`staff_lookup_customer` → enters amount → live `preview_earn` → confirm → `award_points` with a fresh
idempotency key → success screen; push notification sent after the response.

**Redeem** — Customer chooses a reward in the app (informational) and shows the card → cashier scans → rewards
list with eligibility → `redeem_reward` → points deducted.

**Reverse** — Manager opens `/cashier/history` → *Annuler* → reason → `reverse_transaction`.

**Campaign** — Admin creates a campaign (audience: all, branch, inactive, minimum points, new, birthday month,
frequent) → only customers with marketing consent and offers notifications enabled → notifications + push →
performance: opens, conversions within 7 days, sales.
