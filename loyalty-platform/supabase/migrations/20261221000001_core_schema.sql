-- =============================================================================
-- Loyalty Platform — Core schema (multi-tenant, multi-branch)
-- Every business table carries organization_id; isolation is enforced by RLS
-- (see 20261221000002_security.sql) and by the SECURITY DEFINER loyalty engine
-- (see 20261221000003_loyalty_engine.sql).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('owner', 'admin', 'manager', 'cashier');
create type public.txn_type as enum ('earn', 'redeem', 'adjustment', 'reversal', 'expiry', 'bonus');
create type public.txn_status as enum ('completed', 'reversed');
create type public.customer_status as enum ('active', 'suspended', 'deleted');
create type public.reward_type as enum ('free_item', 'discount_percent', 'discount_amount', 'special');
create type public.redemption_status as enum ('completed', 'reversed');
create type public.promotion_type as enum ('multiplier', 'bonus_points', 'discount', 'banner');
create type public.campaign_status as enum ('draft', 'scheduled', 'sending', 'sent', 'cancelled');
create type public.notification_kind as enum (
  'points_earned', 'points_redeemed', 'reward_unlocked', 'points_expired',
  'points_adjusted', 'transaction_reversed', 'offer', 'campaign', 'system'
);
create type public.push_status as enum ('pending', 'sent', 'failed', 'skipped');
create type public.deletion_status as enum ('pending', 'processed', 'rejected');

-- ---------------------------------------------------------------------------
-- Generic updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Organizations (tenants) and their configuration
-- ---------------------------------------------------------------------------
create table public.organizations (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  name            text not null check (length(name) between 1 and 120),
  legal_name      text,
  country_code    text not null default 'MA',
  currency        text not null default 'MAD',
  timezone        text not null default 'Africa/Casablanca',
  default_locale  text not null default 'fr' check (default_locale in ('fr', 'ar', 'en')),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger organizations_updated before update on public.organizations
  for each row execute function public.tg_set_updated_at();

create table public.organization_settings (
  organization_id          uuid primary key references public.organizations(id) on delete cascade,
  -- Brand identity (nothing is hard-coded in the apps)
  app_name                 text not null,
  logo_url                 text,
  primary_color            text not null default '#3B2A20' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color          text not null default '#C8A27A' check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  background_color         text not null default '#F7F2EC' check (background_color ~ '^#[0-9A-Fa-f]{6}$'),
  font_heading             text not null default 'Playfair Display',
  font_body                text not null default 'Inter',
  support_email            text,
  support_phone            text,
  terms_url                text,
  privacy_url              text,
  -- Loyalty rules (all evaluated server-side)
  mad_per_point            numeric(10,2) not null default 10 check (mad_per_point > 0),
  points_per_step          integer not null default 1 check (points_per_step > 0),
  min_purchase_mad         numeric(12,2) not null default 0 check (min_purchase_mad >= 0),
  max_purchase_mad         numeric(12,2) not null default 20000 check (max_purchase_mad > 0),
  points_expiry_months     integer check (points_expiry_months is null or points_expiry_months between 1 and 120),
  welcome_bonus_points     integer not null default 0 check (welcome_bonus_points between 0 and 10000),
  duplicate_window_seconds integer not null default 120 check (duplicate_window_seconds between 0 and 3600),
  qr_token_ttl_seconds     integer not null default 300 check (qr_token_ttl_seconds between 30 and 86400),
  max_points_per_txn       integer not null default 5000 check (max_points_per_txn > 0),
  updated_at               timestamptz not null default now()
);
create trigger organization_settings_updated before update on public.organization_settings
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------------
-- User profiles (1:1 with auth.users) — staff and customers alike
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  phone       text,
  email       text,
  locale      text not null default 'fr' check (locale in ('fr', 'ar', 'en')),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------------
-- Branches
-- ---------------------------------------------------------------------------
create table public.branches (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  code             text not null check (code ~ '^[A-Z0-9-]{2,20}$'),
  name             text not null,
  address_line     text not null,
  city             text not null,
  postal_code      text,
  latitude         double precision check (latitude between -90 and 90),
  longitude        double precision check (longitude between -180 and 180),
  phone            text,
  email            text,
  -- {"mon":[["08:00","23:00"]], "tue": [...], ...}
  opening_hours    jsonb not null default '{}'::jsonb,
  manager_user_id  uuid references public.profiles(id) on delete set null,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, code),
  unique (organization_id, id)
);
create trigger branches_updated before update on public.branches
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------------
-- Roles & permissions
-- ---------------------------------------------------------------------------
create table public.permissions (
  code         text primary key,
  description  text not null
);

create table public.role_permissions (
  role             public.app_role not null,
  permission_code  text not null references public.permissions(code) on delete cascade,
  primary key (role, permission_code)
);

-- Staff membership: a user's role (and branch) inside one organization.
create table public.memberships (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  user_id          uuid not null references public.profiles(id) on delete cascade,
  role             public.app_role not null,
  branch_id        uuid,
  username         text not null check (username ~ '^[a-z0-9._-]{3,40}$'),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, user_id),
  unique (organization_id, username),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id),
  -- cashiers and managers must be attached to a branch
  check (role in ('owner', 'admin') or branch_id is not null)
);
create trigger memberships_updated before update on public.memberships
  for each row execute function public.tg_set_updated_at();
create index memberships_user_idx on public.memberships(user_id);

-- Convenience views requested by the data model
create view public.cashiers with (security_invoker = true) as
  select * from public.memberships where role = 'cashier';
create view public.managers with (security_invoker = true) as
  select * from public.memberships where role = 'manager';

-- ---------------------------------------------------------------------------
-- Customers & loyalty accounts (shared across every branch of the org)
-- ---------------------------------------------------------------------------
create table public.customers (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations(id) on delete cascade,
  user_id               uuid references auth.users(id) on delete set null,
  member_code           text not null unique,
  full_name             text not null check (length(full_name) between 2 and 120),
  phone                 text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  email                 text,
  birth_date            date,
  preferred_branch_id   uuid,
  locale                text not null default 'fr' check (locale in ('fr', 'ar', 'en')),
  status                public.customer_status not null default 'active',
  status_reason         text,
  -- Consent & notification preferences (Law 09-08 / CNDP friendly: opt-in marketing)
  marketing_consent     boolean not null default false,
  marketing_consent_at  timestamptz,
  notify_points         boolean not null default true,
  notify_rewards        boolean not null default true,
  notify_offers         boolean not null default false,
  deleted_at            timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, preferred_branch_id) references public.branches(organization_id, id)
);
create unique index customers_org_user_uq on public.customers(organization_id, user_id) where user_id is not null;
create unique index customers_org_phone_uq on public.customers(organization_id, phone) where phone is not null;
create unique index customers_org_email_uq on public.customers(organization_id, lower(email)) where email is not null;
create index customers_org_name_idx on public.customers(organization_id, lower(full_name));
create trigger customers_updated before update on public.customers
  for each row execute function public.tg_set_updated_at();

create table public.loyalty_accounts (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations(id) on delete cascade,
  customer_id        uuid not null unique,
  points_balance     integer not null default 0 check (points_balance >= 0),
  lifetime_earned    integer not null default 0 check (lifetime_earned >= 0),
  lifetime_redeemed  integer not null default 0 check (lifetime_redeemed >= 0),
  lifetime_spend_mad numeric(14,2) not null default 0,
  visits_count       integer not null default 0,
  last_activity_at   timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- composite unique key so that PostgREST embeds customer ↔ account as one-to-one
  unique (organization_id, customer_id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade
);
create trigger loyalty_accounts_updated before update on public.loyalty_accounts
  for each row execute function public.tg_set_updated_at();

-- Short-lived, single-purpose QR tokens. Only the SHA-256 hash is stored.
create table public.customer_qr_tokens (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  customer_id      uuid not null,
  token_hash       bytea not null unique,
  expires_at       timestamptz not null,
  created_at       timestamptz not null default now(),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade
);
create index customer_qr_tokens_customer_idx on public.customer_qr_tokens(customer_id, expires_at);

-- ---------------------------------------------------------------------------
-- Catalogue: products, rewards, promotions
-- ---------------------------------------------------------------------------
create table public.products (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  sku              text not null,
  name_i18n        jsonb not null,         -- {"fr":"…","ar":"…","en":"…"}
  category         text not null default 'coffee',
  price_mad        numeric(10,2) check (price_mad >= 0),
  image_url        text,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, sku),
  unique (organization_id, id)
);
create trigger products_updated before update on public.products
  for each row execute function public.tg_set_updated_at();

create table public.rewards (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations(id) on delete cascade,
  name_i18n           jsonb not null,
  description_i18n    jsonb not null default '{}'::jsonb,
  type                public.reward_type not null,
  points_cost         integer not null check (points_cost > 0),
  value               numeric(10,2) check (value is null or value >= 0),   -- % or MAD for discounts
  product_id          uuid,
  image_url           text,
  is_active           boolean not null default true,
  valid_from          timestamptz,
  valid_until         timestamptz,                                         -- reward expiration
  stock               integer check (stock is null or stock >= 0),
  max_per_customer    integer check (max_per_customer is null or max_per_customer > 0),
  min_purchase_mad    numeric(10,2),                                       -- redemption condition
  branch_ids          uuid[],                                              -- null = every branch
  sort_order          integer not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, product_id) references public.products(organization_id, id),
  check (valid_until is null or valid_from is null or valid_until > valid_from)
);
create index rewards_org_active_idx on public.rewards(organization_id, is_active, points_cost);
create trigger rewards_updated before update on public.rewards
  for each row execute function public.tg_set_updated_at();

create table public.promotions (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations(id) on delete cascade,
  name                text not null,
  title_i18n          jsonb not null default '{}'::jsonb,
  description_i18n    jsonb not null default '{}'::jsonb,
  type                public.promotion_type not null,
  multiplier          numeric(4,2) not null default 1 check (multiplier between 1 and 10),
  bonus_points        integer not null default 0 check (bonus_points between 0 and 10000),
  discount_percent    numeric(5,2) check (discount_percent is null or discount_percent between 0 and 100),
  min_purchase_mad    numeric(10,2) not null default 0,
  starts_at           timestamptz not null default now(),
  ends_at             timestamptz,
  days_of_week        smallint[],          -- ISO 1=Mon … 7=Sun; null = every day
  branch_ids          uuid[],              -- null = every branch
  banner_image_url    text,
  show_in_app         boolean not null default true,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (organization_id, id),
  check (ends_at is null or ends_at > starts_at)
);
create trigger promotions_updated before update on public.promotions
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------------
-- Transactions & immutable ledger
-- ---------------------------------------------------------------------------
create table public.loyalty_transactions (
  id                       uuid primary key default gen_random_uuid(),
  organization_id          uuid not null references public.organizations(id) on delete restrict,
  branch_id                uuid,
  customer_id              uuid not null,
  account_id               uuid not null references public.loyalty_accounts(id) on delete restrict,
  cashier_user_id          uuid references public.profiles(id) on delete set null,
  api_key_id               uuid,
  type                     public.txn_type not null,
  status                   public.txn_status not null default 'completed',
  amount_mad               numeric(12,2) check (amount_mad is null or amount_mad >= 0),
  points                   integer not null,          -- signed: +credit / -debit
  base_points              integer,
  multiplier               numeric(4,2),
  promotion_id             uuid,
  reward_id                uuid,
  reverses_transaction_id  uuid references public.loyalty_transactions(id),
  idempotency_key          text not null check (length(idempotency_key) between 8 and 100),
  source                   text not null check (source in ('cashier_portal', 'pos_api', 'admin', 'system', 'mobile')),
  external_ref             text,                      -- POS receipt number, when available
  note                     text,
  created_at               timestamptz not null default now(),
  reversed_at              timestamptz,
  reversed_by              uuid references public.profiles(id),
  reversal_reason          text,
  unique (organization_id, idempotency_key),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id),
  check (type not in ('earn', 'redeem') or branch_id is not null),
  check ((type = 'earn' and points >= 0 and amount_mad is not null) or type <> 'earn'),
  check ((type = 'redeem' and points < 0) or type <> 'redeem')
);
create index loyalty_txn_customer_idx on public.loyalty_transactions(customer_id, created_at desc);
create index loyalty_txn_org_created_idx on public.loyalty_transactions(organization_id, created_at desc);
create index loyalty_txn_branch_created_idx on public.loyalty_transactions(branch_id, created_at desc);
create unique index loyalty_txn_single_reversal_uq on public.loyalty_transactions(reverses_transaction_id)
  where reverses_transaction_id is not null;

create table public.points_ledger (
  id               bigint generated always as identity primary key,
  organization_id  uuid not null references public.organizations(id) on delete restrict,
  account_id       uuid not null references public.loyalty_accounts(id) on delete restrict,
  transaction_id   uuid references public.loyalty_transactions(id) on delete restrict,
  entry_type       public.txn_type not null,
  delta            integer not null check (delta <> 0),
  balance_after    integer not null check (balance_after >= 0),
  expires_at       timestamptz,
  created_at       timestamptz not null default now()
);
create index points_ledger_account_idx on public.points_ledger(account_id, created_at desc);

-- Earned points are tracked as lots so that expiry and redemption can be FIFO.
create table public.points_lots (
  id               bigint generated always as identity primary key,
  organization_id  uuid not null references public.organizations(id) on delete restrict,
  account_id       uuid not null references public.loyalty_accounts(id) on delete restrict,
  transaction_id   uuid references public.loyalty_transactions(id),
  points           integer not null check (points > 0),
  remaining        integer not null check (remaining >= 0),
  expires_at       timestamptz,
  created_at       timestamptz not null default now(),
  check (remaining <= points)
);
create index points_lots_account_open_idx on public.points_lots(account_id, expires_at nulls last, id) where remaining > 0;

-- The ledger and audit log are append-only.
create or replace function public.tg_append_only()
returns trigger language plpgsql as $$
begin
  raise exception 'APPEND_ONLY: % rows cannot be modified or deleted', tg_table_name
    using errcode = 'P0001';
end $$;

create trigger points_ledger_append_only before update or delete on public.points_ledger
  for each row execute function public.tg_append_only();

create table public.reward_redemptions (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete restrict,
  reward_id         uuid not null,
  customer_id       uuid not null,
  account_id        uuid not null references public.loyalty_accounts(id),
  branch_id         uuid not null,
  cashier_user_id   uuid references public.profiles(id) on delete set null,
  transaction_id    uuid not null references public.loyalty_transactions(id),
  points_spent      integer not null check (points_spent > 0),
  status            public.redemption_status not null default 'completed',
  created_at        timestamptz not null default now(),
  foreign key (organization_id, reward_id) references public.rewards(organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id)
);
create index reward_redemptions_reward_idx on public.reward_redemptions(reward_id, created_at desc);
create index reward_redemptions_customer_idx on public.reward_redemptions(customer_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Notifications & marketing
-- ---------------------------------------------------------------------------
create table public.marketing_campaigns (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  name              text not null,
  title_i18n        jsonb not null,
  body_i18n         jsonb not null,
  -- {"type":"all"} | {"type":"branch","branch_id":…} | {"type":"inactive","days":30}
  -- | {"type":"min_points","points":100} | {"type":"new","days":30} | {"type":"birthday_month"}
  audience          jsonb not null default '{"type":"all"}'::jsonb,
  promotion_id      uuid,
  status            public.campaign_status not null default 'draft',
  scheduled_at      timestamptz,
  sent_at           timestamptz,
  recipients_count  integer not null default 0,
  created_by        uuid references public.profiles(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, promotion_id) references public.promotions(organization_id, id)
);
create trigger marketing_campaigns_updated before update on public.marketing_campaigns
  for each row execute function public.tg_set_updated_at();

create table public.notifications (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  customer_id      uuid not null,
  kind             public.notification_kind not null,
  title            text not null,
  body             text not null,
  data             jsonb not null default '{}'::jsonb,
  campaign_id      uuid references public.marketing_campaigns(id) on delete set null,
  read_at          timestamptz,
  push_status      public.push_status not null default 'pending',
  push_attempts    integer not null default 0,
  push_sent_at     timestamptz,
  push_error       text,
  created_at       timestamptz not null default now(),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade
);
create index notifications_customer_idx on public.notifications(customer_id, created_at desc);
create index notifications_pending_idx on public.notifications(created_at) where push_status = 'pending';
create index notifications_campaign_idx on public.notifications(campaign_id) where campaign_id is not null;

create table public.push_tokens (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  customer_id      uuid not null,
  token            text not null unique,
  platform         text not null check (platform in ('ios', 'android', 'web')),
  created_at       timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Audit, POS API keys, rate limiting, account deletion
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id               bigint generated always as identity primary key,
  organization_id  uuid references public.organizations(id) on delete set null,
  actor_user_id    uuid,
  actor_api_key_id uuid,
  action           text not null,
  entity_type      text,
  entity_id        text,
  branch_id        uuid,
  details          jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs(organization_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id);
create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function public.tg_append_only();

create table public.api_keys (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  branch_id        uuid,
  name             text not null,
  key_prefix       text not null unique,
  key_hash         bytea not null,
  scopes           text[] not null default array['transactions:write', 'customers:lookup'],
  last_used_at     timestamptz,
  revoked_at       timestamptz,
  created_by       uuid references public.profiles(id),
  created_at       timestamptz not null default now(),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id)
);

create table public.rate_limits (
  bucket        text not null,
  window_start  timestamptz not null,
  hits          integer not null default 0,
  primary key (bucket, window_start)
);

create table public.account_deletion_requests (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  customer_id      uuid not null,
  reason           text,
  status           public.deletion_status not null default 'pending',
  requested_at     timestamptz not null default now(),
  processed_at     timestamptz,
  processed_by     uuid references public.profiles(id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade
);
create unique index deletion_one_pending_uq on public.account_deletion_requests(customer_id) where status = 'pending';
