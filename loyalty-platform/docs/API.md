# API reference

Three layers:

1. **Database functions (RPC)** — the loyalty engine. Called with `supabase.rpc(name, args)` by the mobile app
   (customer JWT) and by the web server (staff JWT). Permissions are enforced inside each function.
2. **Web HTTP API** (`apps/web/src/app/api`) — used by the cashier portal and admin dashboard (session cookie).
3. **POS integration API** — `POST /api/v1/pos/transactions` with an API key, for a POS that can call HTTP.

Errors are raised by the database as stable codes (e.g. `INSUFFICIENT_POINTS`). The web API returns them as
`{ "ok": false, "error": { "code": "…", "message": "…" } }` with the message in French, Arabic or English
(header `X-Lang: fr|ar|en`).

---

## 1. Database functions

### Public (anon)

| Function | Returns |
|---|---|
| `get_public_app_config(p_slug text)` | Organization, branding, loyalty rules, active branches (with hours/coordinates), in-app promotions, active rewards. Used by the mobile app at start-up |
| `normalize_phone(p_phone text)` | E.164 phone (`0612…` → `+212612…`) or null |

### Customer (signed-in customer)

| Function | Description |
|---|---|
| `issue_qr_token(p_org uuid default null)` | `{ payload: "LYL1.…", expires_at, ttl_seconds, member_code }`. Rate-limited (30/min) |
| `rewards_for_customer(p_customer_id uuid, p_branch_id uuid default null)` | Rewards with `eligible`, `block_reason`, `points_missing`. Customers may only pass their own id |
| `register_push_token(p_token text, p_platform 'ios'\|'android'\|'web')` | Stores the Expo push token for the caller |
| `request_account_deletion(p_reason text default null)` | Creates a pending deletion request (processed by an admin) |

Customers can also **read** their own `customers`, `loyalty_accounts`, `loyalty_transactions`, `points_ledger`,
`reward_redemptions`, `notifications`, and **update** only: `customers.full_name, birth_date,
preferred_branch_id, locale, marketing_consent, notify_points, notify_rewards, notify_offers` and
`notifications.read_at`.

### Staff

| Function | Permission | Description |
|---|---|---|
| `staff_lookup_customer(p_org, p_query)` | `customers.lookup` | `p_query` = QR payload, member code or phone. Returns `customer_id, full_name, member_code, status, phone_masked, points_balance, lifetime_earned, visits_count, member_since, lookup_method`. Audited. Errors: `QR_INVALID`, `QR_EXPIRED`, `CUSTOMER_NOT_FOUND`, `CUSTOMER_SUSPENDED` |
| `preview_earn(p_org, p_amount_mad, p_branch_id default null)` | `transactions.earn` | `{ points, base_points, multiplier, bonus_points, promotion_id, below_minimum, min_purchase_mad, mad_per_point }` — what the till shows before confirming |
| `award_points(p_customer_id, p_amount_mad, p_idempotency_key, p_branch_id, p_external_ref, p_confirm_duplicate, p_note)` | `transactions.earn` | See below |
| `redeem_reward(p_customer_id, p_reward_id, p_idempotency_key, p_branch_id, p_purchase_amount_mad)` | `rewards.redeem` | Deducts the reward's cost |
| `reverse_transaction(p_transaction_id, p_reason)` | `transactions.reverse` | Managers: own branch only. Once per transaction |
| `staff_recent_transactions(p_org, p_since, p_limit)` | `transactions.view` | Branch history for the till (own branch unless admin; max 31 days, 500 rows) |
| `adjust_points(p_customer_id, p_delta, p_reason, p_idempotency_key)` | `points.adjust` | Admin correction, audited |
| `set_customer_status(p_customer_id, 'active'\|'suspended', p_reason)` | `customers.manage` | Suspend / reactivate |
| `process_account_deletion(p_request_id, p_approve)` | `customers.manage` | Anonymises the customer; returns the auth user id to delete |
| `dashboard_summary(p_org, p_from, p_to, p_branch)` | `reports.view` | KPIs: customers, new customers, transactions, points issued/redeemed, active rewards, repeat rate, loyalty sales, branch ranking |
| `report_timeseries(p_org, p_from, p_to, p_bucket 'day'\|'week'\|'month', p_branch)` | `reports.view` | Sales, transactions, points, new customers per period |
| `report_reward_popularity(p_org, p_from, p_to, p_branch)` | `reports.view` | Redemptions per reward |
| `campaign_audience_size(p_org, p_audience jsonb)` | `campaigns.manage` | Number of consenting recipients |
| `launch_campaign(p_campaign_id)` | `campaigns.manage` | Creates notifications for the audience (10 launches/hour/org) |
| `campaign_performance(p_org)` | `campaigns.manage` | Recipients, opens, conversions within 7 days, sales |

**`award_points` result** (also returned by the cashier `earn` route):

```json
{
  "transaction_id": "uuid", "type": "earn", "status": "completed",
  "points": 16, "base_points": 8, "multiplier": 2.0, "promotion_id": "uuid",
  "amount_mad": 80, "branch_id": "uuid", "branch_name": "Quince O'Village",
  "customer_id": "uuid", "customer_name": "Leila B.", "balance": 42,
  "created_at": "2026-12-21T10:04:00Z", "replayed": false, "previous_balance": 26
}
```

Errors: `FORBIDDEN`, `BRANCH_REQUIRED`, `BRANCH_FORBIDDEN`, `BRANCH_INACTIVE`, `CUSTOMER_SUSPENDED`,
`INVALID_AMOUNT`, `BELOW_MINIMUM_PURCHASE`, `AMOUNT_TOO_HIGH`, `DUPLICATE_SUSPECTED` (repeat with
`p_confirm_duplicate = true` after the cashier confirms), `DUPLICATE_RECEIPT`, `IDEMPOTENCY_CONFLICT`,
`SELF_TRANSACTION_FORBIDDEN`, `RATE_LIMITED`.

### Server only (service role)

| Function | Used by |
|---|---|
| `pos_award_points(p_api_key_id, p_customer_query, p_amount_mad, p_idempotency_key, p_branch_code, p_external_ref)` | POS API route |
| `expire_points()` | cron (daily) |
| `launch_due_campaigns()` | cron |
| `claim_pending_notifications(p_limit)`, `mark_notification_push(p_id, p_status, p_error)`, `delete_push_token(p_token)` | push dispatcher |

### Permissions by role

| Permission | owner | admin | manager | cashier |
|---|:-:|:-:|:-:|:-:|
| `customers.lookup`, `transactions.earn`, `rewards.redeem`, `transactions.view` | ✓ | ✓ | ✓ (own branch) | ✓ (own branch) |
| `transactions.reverse`, `reports.view` | ✓ | ✓ | ✓ (own branch) | |
| `customers.manage`, `points.adjust`, `branches.manage`, `staff.manage`, `rewards.manage`, `promotions.manage`, `campaigns.manage`, `settings.manage`, `audit.view`, `api_keys.manage` | ✓ | ✓ | | |

---

## 2. Web HTTP API (session cookie)

All routes require a logged-in staff session, accept JSON, reject cross-origin requests (403) and return
`{ "ok": true, "data": … }` or `{ "ok": false, "error": { "code", "message" } }`.

| Route | Permission | Body | Notes |
|---|---|---|---|
| `POST /api/cashier/lookup` | `customers.lookup` | `{ "query": "LYL1.… \| ABCDE-12345 \| 0612345678", "branchId?": "uuid" }` | → `{ customer, rewards }` |
| `POST /api/cashier/preview` | `transactions.earn` | `{ "amount": 80, "branchId?": "uuid" }` | Points preview (no write) |
| `POST /api/cashier/earn` | `transactions.earn` | `{ "customerId", "amount", "idempotencyKey", "branchId?", "externalRef?", "confirmDuplicate?" }` | Push notification sent after the response |
| `POST /api/cashier/redeem` | `rewards.redeem` | `{ "customerId", "rewardId", "idempotencyKey", "branchId?", "purchaseAmount?" }` | |
| `POST /api/cashier/reverse` | `transactions.reverse` | `{ "transactionId", "reason" }` | |
| `GET /api/admin/export?type=…&from=…&to=…&branch=…` | see below | — | CSV (UTF-8 BOM, Excel-safe). `type`: `transactions` (transactions.view), `customers` (customers.manage), `timeseries`, `branches`, `rewards` (reports.view) |
| `GET /api/health` | public | — | Liveness |

`branchId` is only honoured for organization admins; cashiers and managers always post to their own branch.
Admin screens use Next.js server actions (`apps/web/src/app/admin/actions.ts`) with the same permission checks.

---

## 3. POS integration API

For a POS (or any back-office system) that can make HTTP calls. Not required: the cashier portal works without it.

**Create a key**: Admin → *Intégrations* → name, optional branch → the secret is shown **once**
(`lk_xxxxxxxx.<secret>`). Only its SHA-256 hash is stored. Revoke at any time.

```
POST /api/v1/pos/transactions
Authorization: Bearer lk_1a2b3c4d.9Qh…
Idempotency-Key: <unique per sale, e.g. the receipt id>
Content-Type: application/json

{
  "customer": "LYL1.… | member code | phone",
  "amount_mad": 120.00,
  "receipt_number": "T-000123",      // optional, unique per branch
  "branch_code": "RABAT-HAYRIAD"       // required if the key is not bound to a branch
}
```

| Status | Meaning |
|---|---|
| `201` | Created: `{ ok: true, data: { transaction_id, points_earned, new_balance, branch, replayed: false, created_at } }` |
| `200` | Same Idempotency-Key replayed: original result, `replayed: true` (nothing awarded twice) |
| `400` | `INVALID_QUERY`, `IDEMPOTENCY_KEY_REQUIRED` |
| `401` | `API_KEY_INVALID` (unknown, malformed or revoked key) |
| `404` | `CUSTOMER_NOT_FOUND` |
| `409` | `DUPLICATE_RECEIPT`, `DUPLICATE_SUSPECTED`, `IDEMPOTENCY_CONFLICT` |
| `422` | Business rule (`BELOW_MINIMUM_PURCHASE`, `CUSTOMER_SUSPENDED`, `BRANCH_FORBIDDEN`, …) |
| `429` | `RATE_LIMITED` (120 requests/min per key) |

Points are always computed by the server from the amount — the API does not accept a points value.

```bash
curl -X POST https://loyalty.example.com/api/v1/pos/transactions \
  -H "Authorization: Bearer $POS_KEY" -H "Idempotency-Key: T-000123" \
  -H "Content-Type: application/json" \
  -d '{"customer":"ABCDE-12345","amount_mad":120,"receipt_number":"T-000123","branch_code":"RABAT-HAYRIAD"}'
```

Not implemented yet (see [PHASES.md](PHASES.md)): POS-side customer lookup and redemption endpoints.

---

## 4. Background jobs

`GET /api/cron?job=dispatch|campaigns|expire|all` with `Authorization: Bearer $CRON_SECRET`
(constant-time comparison). Vercel Cron calls it with the header automatically (`apps/web/vercel.json`).

| Job | Does |
|---|---|
| `dispatch` | Sends pending notifications through the Expo Push API (lease-based, retries, removes dead tokens) |
| `campaigns` | Launches scheduled campaigns that are due, then dispatches |
| `expire` | Expires points lots older than the configured number of months |

Alternatively enable `pg_cron` in Supabase — migration `…000005` schedules `expire_points` and
`launch_due_campaigns` automatically when the extension exists (push delivery still needs the web job).
