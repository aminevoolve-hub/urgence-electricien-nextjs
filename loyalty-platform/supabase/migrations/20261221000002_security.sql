-- =============================================================================
-- Security: permissions catalogue, helper functions, Row Level Security, grants
-- Principle: clients can READ their own tenant's data through RLS, but every
-- write that touches points or money goes through SECURITY DEFINER functions.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Permission catalogue
-- ---------------------------------------------------------------------------
insert into public.permissions (code, description) values
  ('customers.lookup',      'Find a customer by QR code, member code or phone'),
  ('transactions.earn',     'Award points for a purchase'),
  ('rewards.redeem',        'Validate a reward and deduct points'),
  ('transactions.reverse',  'Reverse an earn or redemption transaction'),
  ('transactions.view',     'View transactions'),
  ('reports.view',          'View statistics and reports'),
  ('customers.manage',      'View, suspend and edit customers'),
  ('points.adjust',         'Manually correct a points balance (audited)'),
  ('rewards.manage',        'Create and edit rewards'),
  ('promotions.manage',     'Create and edit promotions'),
  ('branches.manage',       'Create and edit branches'),
  ('staff.manage',          'Create and edit staff accounts'),
  ('settings.manage',       'Edit loyalty rules and branding'),
  ('campaigns.manage',      'Create and send marketing campaigns'),
  ('audit.view',            'View the audit log'),
  ('api_keys.manage',       'Create and revoke POS integration keys');

insert into public.role_permissions (role, permission_code)
select r.role::public.app_role, p.code
from (values ('owner'), ('admin')) r(role)
cross join public.permissions p;

insert into public.role_permissions (role, permission_code) values
  ('manager', 'customers.lookup'), ('manager', 'transactions.earn'), ('manager', 'rewards.redeem'),
  ('manager', 'transactions.reverse'), ('manager', 'transactions.view'), ('manager', 'reports.view'),
  ('cashier', 'customers.lookup'), ('cashier', 'transactions.earn'), ('cashier', 'rewards.redeem'),
  ('cashier', 'transactions.view');

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so they can be used inside RLS policies
-- without recursive policy evaluation)
-- ---------------------------------------------------------------------------
create or replace function public.current_membership(p_org uuid)
returns public.memberships
language sql stable security definer set search_path = public as $$
  select m.* from public.memberships m
  where m.organization_id = p_org and m.user_id = auth.uid() and m.is_active
  limit 1
$$;

create or replace function public.is_staff(p_org uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = p_org and m.user_id = auth.uid() and m.is_active
  )
$$;

create or replace function public.has_permission(p_org uuid, p_permission text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.memberships m
    join public.role_permissions rp on rp.role = m.role
    where m.organization_id = p_org
      and m.user_id = auth.uid()
      and m.is_active
      and rp.permission_code = p_permission
  )
$$;

-- true when the caller is org-wide staff (owner/admin), i.e. not limited to one branch
create or replace function public.is_org_admin(p_org uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = p_org and m.user_id = auth.uid() and m.is_active
      and m.role in ('owner', 'admin')
  )
$$;

create or replace function public.staff_branch_id(p_org uuid)
returns uuid
language sql stable security definer set search_path = public as $$
  select m.branch_id from public.memberships m
  where m.organization_id = p_org and m.user_id = auth.uid() and m.is_active
  limit 1
$$;

create or replace function public.is_customer_of(p_org uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.customers c
    where c.organization_id = p_org and c.user_id = auth.uid() and c.status <> 'deleted'
  )
$$;

create or replace function public.my_customer_ids()
returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from public.customers c where c.user_id = auth.uid() and c.status <> 'deleted'
$$;

-- Fixed-window rate limiter. Raises RATE_LIMITED when exceeded.
create or replace function public._rate_limit(p_bucket text, p_max integer, p_window_seconds integer)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into public.rate_limits as rl (bucket, window_start, hits)
  values (p_bucket, v_window, 1)
  on conflict (bucket, window_start) do update set hits = rl.hits + 1
  returning hits into v_hits;

  if v_hits > p_max then
    raise exception 'RATE_LIMITED' using errcode = 'P0001',
      hint = format('Too many requests. Try again in %s seconds.', p_window_seconds);
  end if;

  -- opportunistic cleanup
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
end $$;

create or replace function public._audit(
  p_org uuid, p_action text, p_entity_type text, p_entity_id text,
  p_branch uuid default null, p_details jsonb default '{}'::jsonb, p_api_key uuid default null
) returns void
language sql security definer set search_path = public as $$
  insert into public.audit_logs (organization_id, actor_user_id, actor_api_key_id, action, entity_type, entity_id, branch_id, details)
  values (p_org, auth.uid(), p_api_key, p_action, p_entity_type, p_entity_id, p_branch, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.organizations              enable row level security;
alter table public.organization_settings      enable row level security;
alter table public.profiles                   enable row level security;
alter table public.branches                   enable row level security;
alter table public.permissions                enable row level security;
alter table public.role_permissions           enable row level security;
alter table public.memberships                enable row level security;
alter table public.customers                  enable row level security;
alter table public.loyalty_accounts           enable row level security;
alter table public.customer_qr_tokens         enable row level security;
alter table public.products                   enable row level security;
alter table public.rewards                    enable row level security;
alter table public.promotions                 enable row level security;
alter table public.loyalty_transactions       enable row level security;
alter table public.points_ledger              enable row level security;
alter table public.points_lots                enable row level security;
alter table public.reward_redemptions         enable row level security;
alter table public.marketing_campaigns        enable row level security;
alter table public.notifications              enable row level security;
alter table public.push_tokens                enable row level security;
alter table public.audit_logs                 enable row level security;
alter table public.api_keys                   enable row level security;
alter table public.rate_limits                enable row level security;
alter table public.account_deletion_requests  enable row level security;

-- ---------------------------------------------------------------------------
-- Table privileges. Start from nothing and grant the minimum.
-- (Supabase grants ALL to anon/authenticated by default.)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

grant select on public.organizations, public.organization_settings, public.branches,
  public.permissions, public.role_permissions, public.memberships, public.profiles,
  public.customers, public.loyalty_accounts, public.products, public.rewards,
  public.promotions, public.loyalty_transactions, public.points_ledger,
  public.reward_redemptions, public.marketing_campaigns, public.notifications,
  public.push_tokens, public.audit_logs, public.account_deletion_requests,
  public.cashiers, public.managers
  to authenticated;

-- api_keys: never expose the hash
grant select (id, organization_id, branch_id, name, key_prefix, scopes, last_used_at, revoked_at, created_by, created_at)
  on public.api_keys to authenticated;

-- Admin-editable configuration (row access still checked by RLS)
grant update (name, legal_name, timezone, default_locale) on public.organizations to authenticated;
grant update (app_name, logo_url, primary_color, secondary_color, background_color, font_heading, font_body,
              support_email, support_phone, terms_url, privacy_url, mad_per_point, points_per_step,
              min_purchase_mad, max_purchase_mad, points_expiry_months, welcome_bonus_points,
              duplicate_window_seconds, qr_token_ttl_seconds, max_points_per_txn)
  on public.organization_settings to authenticated;
grant insert, update on public.branches to authenticated;
grant insert, update on public.products to authenticated;
grant insert, update on public.rewards to authenticated;
grant insert, update on public.promotions to authenticated;
grant insert, update (name, title_i18n, body_i18n, audience, promotion_id, scheduled_at, status)
  on public.marketing_campaigns to authenticated;
grant update (role, branch_id, is_active) on public.memberships to authenticated;

-- Self-service columns
grant update (full_name, phone, locale, avatar_url) on public.profiles to authenticated;
grant update (full_name, birth_date, preferred_branch_id, locale, marketing_consent,
              notify_points, notify_rewards, notify_offers)
  on public.customers to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.push_tokens to authenticated;  -- inserts go through register_push_token()
grant insert on public.account_deletion_requests to authenticated;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------
-- organizations / settings: visible to its staff and customers
create policy org_read on public.organizations for select to authenticated
  using (public.is_staff(id) or public.is_customer_of(id));
create policy org_update on public.organizations for update to authenticated
  using (public.has_permission(id, 'settings.manage'))
  with check (public.has_permission(id, 'settings.manage'));

create policy settings_read on public.organization_settings for select to authenticated
  using (public.is_staff(organization_id) or public.is_customer_of(organization_id));
create policy settings_update on public.organization_settings for update to authenticated
  using (public.has_permission(organization_id, 'settings.manage'))
  with check (public.has_permission(organization_id, 'settings.manage'));

-- profiles: own row; org admins can read profiles of their staff
create policy profiles_self on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from public.memberships m
    where m.user_id = profiles.id and public.has_permission(m.organization_id, 'staff.manage')
  ));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- branches
create policy branches_read on public.branches for select to authenticated
  using (public.is_staff(organization_id) or public.is_customer_of(organization_id));
create policy branches_insert on public.branches for insert to authenticated
  with check (public.has_permission(organization_id, 'branches.manage'));
create policy branches_update on public.branches for update to authenticated
  using (public.has_permission(organization_id, 'branches.manage'))
  with check (public.has_permission(organization_id, 'branches.manage'));

-- permissions catalogue
create policy permissions_read on public.permissions for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);

-- memberships
create policy memberships_read on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.has_permission(organization_id, 'staff.manage'));
create policy memberships_update on public.memberships for update to authenticated
  using (public.has_permission(organization_id, 'staff.manage') and user_id <> auth.uid())
  with check (public.has_permission(organization_id, 'staff.manage') and role <> 'owner');

-- customers: self, or org admins. Cashiers do NOT browse customers; they use lookup RPCs.
create policy customers_read on public.customers for select to authenticated
  using (user_id = auth.uid() or public.has_permission(organization_id, 'customers.manage'));
create policy customers_self_update on public.customers for update to authenticated
  using (user_id = auth.uid() and status = 'active')
  with check (user_id = auth.uid());

create policy accounts_read on public.loyalty_accounts for select to authenticated
  using (customer_id in (select public.my_customer_ids())
         or public.has_permission(organization_id, 'customers.manage'));

-- catalogue
create policy products_read on public.products for select to authenticated
  using (public.is_staff(organization_id) or (is_active and public.is_customer_of(organization_id)));
create policy products_write on public.products for insert to authenticated
  with check (public.has_permission(organization_id, 'rewards.manage'));
create policy products_update on public.products for update to authenticated
  using (public.has_permission(organization_id, 'rewards.manage'))
  with check (public.has_permission(organization_id, 'rewards.manage'));

create policy rewards_read on public.rewards for select to authenticated
  using (public.is_staff(organization_id) or (is_active and public.is_customer_of(organization_id)));
create policy rewards_insert on public.rewards for insert to authenticated
  with check (public.has_permission(organization_id, 'rewards.manage'));
create policy rewards_update on public.rewards for update to authenticated
  using (public.has_permission(organization_id, 'rewards.manage'))
  with check (public.has_permission(organization_id, 'rewards.manage'));

create policy promotions_read on public.promotions for select to authenticated
  using (public.is_staff(organization_id) or (is_active and show_in_app and public.is_customer_of(organization_id)));
create policy promotions_insert on public.promotions for insert to authenticated
  with check (public.has_permission(organization_id, 'promotions.manage'));
create policy promotions_update on public.promotions for update to authenticated
  using (public.has_permission(organization_id, 'promotions.manage'))
  with check (public.has_permission(organization_id, 'promotions.manage'));

-- transactions: own (customer), whole org (admins), own branch (managers/cashiers)
create policy txn_read on public.loyalty_transactions for select to authenticated
  using (
    customer_id in (select public.my_customer_ids())
    or public.is_org_admin(organization_id)
    or (public.has_permission(organization_id, 'transactions.view')
        and branch_id = public.staff_branch_id(organization_id))
  );

create policy ledger_read on public.points_ledger for select to authenticated
  using (account_id in (select la.id from public.loyalty_accounts la where la.customer_id in (select public.my_customer_ids()))
         or public.is_org_admin(organization_id));

create policy redemptions_read on public.reward_redemptions for select to authenticated
  using (
    customer_id in (select public.my_customer_ids())
    or public.is_org_admin(organization_id)
    or (public.is_staff(organization_id) and branch_id = public.staff_branch_id(organization_id))
  );

-- marketing
create policy campaigns_read on public.marketing_campaigns for select to authenticated
  using (public.has_permission(organization_id, 'campaigns.manage'));
create policy campaigns_insert on public.marketing_campaigns for insert to authenticated
  with check (public.has_permission(organization_id, 'campaigns.manage') and status in ('draft', 'scheduled'));
create policy campaigns_update on public.marketing_campaigns for update to authenticated
  using (public.has_permission(organization_id, 'campaigns.manage') and status in ('draft', 'scheduled'))
  with check (public.has_permission(organization_id, 'campaigns.manage') and status in ('draft', 'scheduled', 'cancelled'));

-- notifications: customers see and mark-read their own
create policy notifications_read on public.notifications for select to authenticated
  using (customer_id in (select public.my_customer_ids()));
create policy notifications_mark_read on public.notifications for update to authenticated
  using (customer_id in (select public.my_customer_ids()))
  with check (customer_id in (select public.my_customer_ids()));

create policy push_tokens_own on public.push_tokens for select to authenticated
  using (customer_id in (select public.my_customer_ids()));
create policy push_tokens_delete on public.push_tokens for delete to authenticated
  using (customer_id in (select public.my_customer_ids()));

-- audit & keys
create policy audit_read on public.audit_logs for select to authenticated
  using (public.has_permission(organization_id, 'audit.view'));
create policy api_keys_read on public.api_keys for select to authenticated
  using (public.has_permission(organization_id, 'api_keys.manage'));

-- account deletion
create policy deletion_read on public.account_deletion_requests for select to authenticated
  using (customer_id in (select public.my_customer_ids())
         or public.has_permission(organization_id, 'customers.manage'));
create policy deletion_insert on public.account_deletion_requests for insert to authenticated
  with check (customer_id in (select public.my_customer_ids()) and status = 'pending');

-- (customer_qr_tokens, points_lots, rate_limits: no policies => no client access at all)
