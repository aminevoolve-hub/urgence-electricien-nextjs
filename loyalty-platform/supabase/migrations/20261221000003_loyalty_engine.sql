-- =============================================================================
-- Loyalty engine — the ONLY code path that changes points.
--
-- * Every function is SECURITY DEFINER with a pinned search_path.
-- * Permissions are checked inside the function against public.memberships.
-- * Points are computed here from the purchase amount and the org's rules;
--   no client ever submits a points value for an earn or redemption.
-- * The loyalty account row is locked (SELECT … FOR UPDATE) before any change,
--   so concurrent requests on the same customer are serialized.
-- * Idempotency keys are unique per organization: retrying a request returns
--   the original result instead of awarding points twice.
-- * Errors are raised with an UPPER_SNAKE_CASE code as the message so that the
--   apps can translate them.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Small internal helpers
-- ---------------------------------------------------------------------------
create or replace function public._err(p_code text, p_detail text default null)
returns void language plpgsql as $$
begin
  raise exception '%', p_code using errcode = 'P0001', detail = coalesce(p_detail, '');
end $$;

create or replace function public._settings(p_org uuid)
returns public.organization_settings
language sql stable security definer set search_path = public as $$
  select * from public.organization_settings where organization_id = p_org
$$;

create or replace function public._org_tz(p_org uuid)
returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select timezone from public.organizations where id = p_org), 'Africa/Casablanca')
$$;

create or replace function public._generate_member_code()
returns text
language plpgsql volatile set search_path = public as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- no 0/O/1/I
  v_bytes bytea;
  v_code text;
  i int;
begin
  loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for i in 0..9 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
      if i = 4 then v_code := v_code || '-'; end if;
    end loop;
    exit when not exists (select 1 from public.customers where member_code = v_code);
  end loop;
  return v_code;
end $$;

-- Normalise Moroccan / international phone numbers to E.164.
create or replace function public.normalize_phone(p_phone text)
returns text
language plpgsql immutable as $$
declare
  v text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
begin
  if v = '' then return null; end if;
  if v like '00%' then v := '+' || substr(v, 3); end if;
  if v ~ '^0[5-7][0-9]{8}$' then v := '+212' || substr(v, 2); end if;      -- 06xxxxxxxx
  if v ~ '^212[0-9]{9}$' then v := '+' || v; end if;
  if v !~ '^\+[1-9][0-9]{7,14}$' then return null; end if;
  return v;
end $$;

-- Localised notification copy (fr default, ar, en)
create or replace function public._notif_text(p_kind text, p_locale text, p_params jsonb)
returns table (title text, body text)
language plpgsql immutable as $$
declare
  l text := coalesce(nullif(p_locale, ''), 'fr');
  pts text := coalesce(p_params->>'points', '0');
  bal text := coalesce(p_params->>'balance', '0');
  br  text := coalesce(p_params->>'branch', '');
  rw  text := coalesce(p_params->>'reward', '');
begin
  case p_kind
    when 'points_earned' then
      if l = 'ar' then title := '+' || pts || ' نقطة'; body := 'تمت إضافة ' || pts || ' نقطة في ' || br || '. رصيدك: ' || bal || ' نقطة.';
      elsif l = 'en' then title := '+' || pts || ' points'; body := pts || ' points added at ' || br || '. Balance: ' || bal || ' pts.';
      else title := '+' || pts || ' points'; body := pts || ' points ajoutés à ' || br || '. Solde : ' || bal || ' pts.'; end if;
    when 'points_redeemed' then
      if l = 'ar' then title := 'تم استبدال مكافأة'; body := rw || ' — ' || pts || ' نقطة. رصيدك: ' || bal || ' نقطة.';
      elsif l = 'en' then title := 'Reward redeemed'; body := rw || ' — ' || pts || ' pts. Balance: ' || bal || ' pts.';
      else title := 'Récompense utilisée'; body := rw || ' — ' || pts || ' pts. Solde : ' || bal || ' pts.'; end if;
    when 'reward_unlocked' then
      if l = 'ar' then title := 'مكافأة جديدة متاحة!'; body := 'يمكنك الآن الحصول على: ' || rw;
      elsif l = 'en' then title := 'New reward unlocked!'; body := 'You can now redeem: ' || rw;
      else title := 'Nouvelle récompense débloquée !'; body := 'Vous pouvez maintenant obtenir : ' || rw; end if;
    when 'points_expired' then
      if l = 'ar' then title := 'انتهت صلاحية نقاط'; body := pts || ' نقطة انتهت صلاحيتها. رصيدك: ' || bal || ' نقطة.';
      elsif l = 'en' then title := 'Points expired'; body := pts || ' points have expired. Balance: ' || bal || ' pts.';
      else title := 'Points expirés'; body := pts || ' points ont expiré. Solde : ' || bal || ' pts.'; end if;
    when 'points_adjusted' then
      if l = 'ar' then title := 'تم تعديل رصيدك'; body := 'تعديل: ' || pts || ' نقطة. رصيدك: ' || bal || ' نقطة.';
      elsif l = 'en' then title := 'Balance adjusted'; body := 'Adjustment: ' || pts || ' pts. Balance: ' || bal || ' pts.';
      else title := 'Solde corrigé'; body := 'Correction : ' || pts || ' pts. Solde : ' || bal || ' pts.'; end if;
    when 'transaction_reversed' then
      if l = 'ar' then title := 'تم إلغاء عملية'; body := 'تم إلغاء عملية (' || pts || ' نقطة). رصيدك: ' || bal || ' نقطة.';
      elsif l = 'en' then title := 'Transaction cancelled'; body := 'A transaction was cancelled (' || pts || ' pts). Balance: ' || bal || ' pts.';
      else title := 'Opération annulée'; body := 'Une opération a été annulée (' || pts || ' pts). Solde : ' || bal || ' pts.'; end if;
    else
      title := coalesce(p_params->>'title', ''); body := coalesce(p_params->>'body', '');
  end case;
  return next;
end $$;

create or replace function public._notify(
  p_org uuid, p_customer uuid, p_kind public.notification_kind, p_params jsonb, p_push boolean
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_locale text;
  v_t record;
begin
  select locale into v_locale from public.customers where id = p_customer;
  select * into v_t from public._notif_text(p_kind::text, v_locale, p_params);
  insert into public.notifications (organization_id, customer_id, kind, title, body, data, push_status)
  values (p_org, p_customer, p_kind, v_t.title, v_t.body, p_params,
          case when p_push then 'pending'::public.push_status else 'skipped'::public.push_status end);
end $$;

-- ---------------------------------------------------------------------------
-- Points calculation (pure server-side)
-- ---------------------------------------------------------------------------
create or replace function public._compute_earn(p_org uuid, p_branch uuid, p_amount numeric, p_at timestamptz default now())
returns table (points integer, base_points integer, multiplier numeric, bonus_points integer, promotion_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare
  s public.organization_settings := public._settings(p_org);
  v_tz text := public._org_tz(p_org);
  v_base integer;
  v_promo record;
begin
  if s is null then perform public._err('ORGANIZATION_NOT_CONFIGURED'); end if;
  if p_amount is null or p_amount < s.min_purchase_mad then
    points := 0; base_points := 0; multiplier := 1; bonus_points := 0; promotion_id := null;
    return next; return;
  end if;

  v_base := (floor(p_amount / s.mad_per_point))::integer * s.points_per_step;

  select p.id, p.multiplier, p.bonus_points,
         (floor(v_base * p.multiplier))::integer + p.bonus_points as total
    into v_promo
  from public.promotions p
  where p.organization_id = p_org
    and p.is_active
    and p.type in ('multiplier', 'bonus_points')
    and p.starts_at <= p_at
    and (p.ends_at is null or p.ends_at > p_at)
    and p_amount >= p.min_purchase_mad
    and (p.days_of_week is null or extract(isodow from (p_at at time zone v_tz))::smallint = any (p.days_of_week))
    and (p.branch_ids is null or p_branch = any (p.branch_ids))
  order by total desc, p.created_at
  limit 1;

  if v_promo.id is not null and v_promo.total > v_base then
    points := v_promo.total; multiplier := v_promo.multiplier; bonus_points := v_promo.bonus_points;
    promotion_id := v_promo.id;
  else
    points := v_base; multiplier := 1; bonus_points := 0; promotion_id := null;
  end if;
  base_points := v_base;
  points := least(points, s.max_points_per_txn);
  return next;
end $$;

-- ---------------------------------------------------------------------------
-- Ledger primitives. Callers MUST hold the account row lock.
-- Invariant: loyalty_accounts.points_balance = sum(points_lots.remaining)
-- ---------------------------------------------------------------------------
create or replace function public._credit(
  p_account uuid, p_txn uuid, p_points integer, p_type public.txn_type, p_count_as_earned boolean default true
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_acc public.loyalty_accounts;
  v_exp timestamptz;
  v_months integer;
begin
  if p_points <= 0 then perform public._err('INVALID_POINTS'); end if;
  select * into v_acc from public.loyalty_accounts where id = p_account;
  select points_expiry_months into v_months from public.organization_settings where organization_id = v_acc.organization_id;
  v_exp := case when v_months is null then null else now() + make_interval(months => v_months) end;

  update public.loyalty_accounts
     set points_balance = points_balance + p_points,
         lifetime_earned = lifetime_earned + case when p_count_as_earned then p_points else 0 end,
         last_activity_at = now()
   where id = p_account
  returning * into v_acc;

  insert into public.points_lots (organization_id, account_id, transaction_id, points, remaining, expires_at)
  values (v_acc.organization_id, p_account, p_txn, p_points, p_points, v_exp);

  insert into public.points_ledger (organization_id, account_id, transaction_id, entry_type, delta, balance_after, expires_at)
  values (v_acc.organization_id, p_account, p_txn, p_type, p_points, v_acc.points_balance, v_exp);

  return v_acc.points_balance;
end $$;

-- Debits FIFO (soonest-expiring first). p_prefer_txn: consume that txn's lot first (used by reversals).
create or replace function public._debit(
  p_account uuid, p_txn uuid, p_points integer, p_type public.txn_type,
  p_count_as_redeemed boolean default false, p_prefer_txn uuid default null,
  p_count_as_unearned boolean default false
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_acc public.loyalty_accounts;
  v_left integer := p_points;
  v_lot record;
  v_take integer;
begin
  if p_points <= 0 then perform public._err('INVALID_POINTS'); end if;
  select * into v_acc from public.loyalty_accounts where id = p_account;
  if v_acc.points_balance < p_points then perform public._err('INSUFFICIENT_POINTS'); end if;

  for v_lot in
    select id, remaining from public.points_lots
    where account_id = p_account and remaining > 0
    order by (transaction_id is not distinct from p_prefer_txn and p_prefer_txn is not null) desc,
             expires_at nulls last, id
    for update
  loop
    exit when v_left = 0;
    v_take := least(v_lot.remaining, v_left);
    update public.points_lots set remaining = remaining - v_take where id = v_lot.id;
    v_left := v_left - v_take;
  end loop;

  if v_left > 0 then perform public._err('LEDGER_INCONSISTENT'); end if;

  update public.loyalty_accounts
     set points_balance = points_balance - p_points,
         lifetime_redeemed = lifetime_redeemed + case when p_count_as_redeemed then p_points else 0 end,
         lifetime_earned = greatest(0, lifetime_earned - case when p_count_as_unearned then p_points else 0 end),
         last_activity_at = now()
   where id = p_account
  returning * into v_acc;

  insert into public.points_ledger (organization_id, account_id, transaction_id, entry_type, delta, balance_after)
  values (v_acc.organization_id, p_account, p_txn, p_type, -p_points, v_acc.points_balance);

  return v_acc.points_balance;
end $$;

create or replace function public._txn_json(p_txn uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'transaction_id', t.id,
    'type', t.type,
    'status', t.status,
    'points', t.points,
    'base_points', t.base_points,
    'multiplier', t.multiplier,
    'promotion_id', t.promotion_id,
    'amount_mad', t.amount_mad,
    'branch_id', t.branch_id,
    'branch_name', b.name,
    'customer_id', t.customer_id,
    'customer_name', c.full_name,
    'balance', a.points_balance,
    'created_at', t.created_at
  )
  from public.loyalty_transactions t
  join public.customers c on c.id = t.customer_id
  join public.loyalty_accounts a on a.id = t.account_id
  left join public.branches b on b.id = t.branch_id
  where t.id = p_txn
$$;

-- Resolve which branch a staff action happens in.
create or replace function public._resolve_branch(p_org uuid, p_requested uuid)
returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  m public.memberships := public.current_membership(p_org);
  v_branch uuid;
begin
  if m.id is null then perform public._err('FORBIDDEN'); end if;
  if m.role in ('owner', 'admin') then
    v_branch := p_requested;
    if v_branch is null then perform public._err('BRANCH_REQUIRED'); end if;
  else
    if p_requested is not null and p_requested <> m.branch_id then perform public._err('BRANCH_FORBIDDEN'); end if;
    v_branch := m.branch_id;
  end if;
  if not exists (select 1 from public.branches where id = v_branch and organization_id = p_org and is_active) then
    perform public._err('BRANCH_INACTIVE');
  end if;
  return v_branch;
end $$;

-- ---------------------------------------------------------------------------
-- Reward eligibility
-- ---------------------------------------------------------------------------
create or replace function public._reward_block_reason(
  p_reward public.rewards, p_customer uuid, p_balance integer, p_branch uuid, p_purchase numeric
) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not p_reward.is_active then return 'REWARD_INACTIVE'; end if;
  if p_reward.valid_from is not null and p_reward.valid_from > now() then return 'REWARD_NOT_STARTED'; end if;
  if p_reward.valid_until is not null and p_reward.valid_until <= now() then return 'REWARD_EXPIRED'; end if;
  if p_reward.stock is not null and p_reward.stock <= 0 then return 'REWARD_OUT_OF_STOCK'; end if;
  if p_branch is not null and p_reward.branch_ids is not null and not (p_branch = any (p_reward.branch_ids)) then
    return 'REWARD_NOT_AVAILABLE_AT_BRANCH';
  end if;
  if p_reward.max_per_customer is not null and (
      select count(*) from public.reward_redemptions r
      where r.reward_id = p_reward.id and r.customer_id = p_customer and r.status = 'completed'
    ) >= p_reward.max_per_customer then
    return 'REWARD_LIMIT_REACHED';
  end if;
  -- p_purchase null = "not known yet" (catalogue view); checked again at redemption time
  if p_reward.min_purchase_mad is not null and p_purchase is not null and p_purchase < p_reward.min_purchase_mad then
    return 'REWARD_MIN_PURCHASE';
  end if;
  if p_balance < p_reward.points_cost then return 'INSUFFICIENT_POINTS'; end if;
  return null;
end $$;

-- Rewards with eligibility for a customer (staff of the org, or the customer).
create or replace function public.rewards_for_customer(p_customer_id uuid, p_branch_id uuid default null)
returns table (
  reward_id uuid, name_i18n jsonb, description_i18n jsonb, type public.reward_type, points_cost integer,
  value numeric, image_url text, valid_until timestamptz, eligible boolean, block_reason text, points_missing integer
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_cust public.customers;
  v_bal integer;
  r public.rewards;
  v_reason text;
begin
  select * into v_cust from public.customers where id = p_customer_id;
  if v_cust.id is null then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  if not (v_cust.user_id = auth.uid() or public.has_permission(v_cust.organization_id, 'customers.lookup')) then
    perform public._err('FORBIDDEN');
  end if;
  select points_balance into v_bal from public.loyalty_accounts where customer_id = p_customer_id;

  for r in
    select rw.* from public.rewards rw
    where rw.organization_id = v_cust.organization_id and rw.is_active
      and (rw.valid_until is null or rw.valid_until > now())
    order by rw.sort_order, rw.points_cost
  loop
    v_reason := public._reward_block_reason(r, p_customer_id, v_bal, p_branch_id, null);
    reward_id := r.id; name_i18n := r.name_i18n; description_i18n := r.description_i18n; type := r.type;
    points_cost := r.points_cost; value := r.value; image_url := r.image_url; valid_until := r.valid_until;
    eligible := v_reason is null and v_cust.status = 'active';
    block_reason := case when v_cust.status <> 'active' then 'CUSTOMER_SUSPENDED' else v_reason end;
    points_missing := greatest(0, r.points_cost - v_bal);
    return next;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Customer: QR tokens
-- ---------------------------------------------------------------------------
-- QR payload: "LYL1.<base64url token>". Contains no personal data; only a
-- random token whose SHA-256 is stored with a short expiry.
create or replace function public.issue_qr_token(p_org uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_cust public.customers;
  v_ttl integer;
  v_token text;
  v_exp timestamptz;
begin
  if auth.uid() is null then perform public._err('NOT_AUTHENTICATED'); end if;
  select * into v_cust from public.customers
   where user_id = auth.uid() and status <> 'deleted' and (p_org is null or organization_id = p_org)
   order by created_at limit 1;
  if v_cust.id is null then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  if v_cust.status <> 'active' then perform public._err('CUSTOMER_SUSPENDED'); end if;

  perform public._rate_limit('qr:' || auth.uid(), 30, 60);

  select qr_token_ttl_seconds into v_ttl from public.organization_settings where organization_id = v_cust.organization_id;
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  v_exp := now() + make_interval(secs => v_ttl);

  delete from public.customer_qr_tokens where customer_id = v_cust.id and expires_at < now() - interval '1 hour';
  insert into public.customer_qr_tokens (organization_id, customer_id, token_hash, expires_at)
  values (v_cust.organization_id, v_cust.id, extensions.digest(v_token, 'sha256'), v_exp);

  return jsonb_build_object('payload', 'LYL1.' || v_token, 'expires_at', v_exp,
                            'ttl_seconds', v_ttl, 'member_code', v_cust.member_code);
end $$;

-- ---------------------------------------------------------------------------
-- Staff: customer lookup (QR payload, member code or phone)
-- ---------------------------------------------------------------------------
create or replace function public.staff_lookup_customer(p_org uuid, p_query text)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_cust public.customers;
  v_acc public.loyalty_accounts;
  v_method text;
  v_phone text;
  v_token_row public.customer_qr_tokens;
begin
  if not public.has_permission(p_org, 'customers.lookup') then perform public._err('FORBIDDEN'); end if;
  perform public._rate_limit('lookup:' || auth.uid(), 60, 60);
  if length(v_q) < 4 or length(v_q) > 200 then perform public._err('INVALID_QUERY'); end if;

  if v_q like 'LYL1.%' then
    v_method := 'qr';
    select * into v_token_row from public.customer_qr_tokens
     where token_hash = extensions.digest(substr(v_q, 6), 'sha256');
    if v_token_row.id is null or v_token_row.organization_id <> p_org then perform public._err('QR_INVALID'); end if;
    if v_token_row.expires_at < now() then perform public._err('QR_EXPIRED'); end if;
    select * into v_cust from public.customers where id = v_token_row.customer_id;
  elsif upper(v_q) ~ '^[A-Z2-9]{5}-?[A-Z2-9]{5}$' then
    v_method := 'member_code';
    select * into v_cust from public.customers
     where organization_id = p_org
       and member_code = case when position('-' in v_q) > 0 then upper(v_q)
                              else substr(upper(v_q), 1, 5) || '-' || substr(upper(v_q), 6) end;
  else
    v_method := 'phone';
    v_phone := public.normalize_phone(v_q);
    if v_phone is null then perform public._err('INVALID_QUERY'); end if;
    select * into v_cust from public.customers where organization_id = p_org and phone = v_phone;
  end if;

  if v_cust.id is null or v_cust.status = 'deleted' then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  select * into v_acc from public.loyalty_accounts where customer_id = v_cust.id;

  perform public._audit(p_org, 'customer.lookup', 'customer', v_cust.id::text,
                        public.staff_branch_id(p_org), jsonb_build_object('method', v_method));

  return jsonb_build_object(
    'customer_id', v_cust.id,
    'full_name', v_cust.full_name,
    'member_code', v_cust.member_code,
    'status', v_cust.status,
    'phone_masked', case when v_cust.phone is null then null
                         else left(v_cust.phone, 4) || repeat('•', greatest(length(v_cust.phone) - 7, 0)) || right(v_cust.phone, 3) end,
    'points_balance', v_acc.points_balance,
    'lifetime_earned', v_acc.lifetime_earned,
    'visits_count', v_acc.visits_count,
    'member_since', v_cust.created_at,
    'lookup_method', v_method
  );
end $$;

-- Non-binding preview for the cashier UI. The binding value is computed again in award_points.
create or replace function public.preview_earn(p_org uuid, p_amount_mad numeric, p_branch_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_branch uuid;
  r record;
  s public.organization_settings := public._settings(p_org);
begin
  if not public.has_permission(p_org, 'transactions.earn') then perform public._err('FORBIDDEN'); end if;
  v_branch := coalesce(p_branch_id, public.staff_branch_id(p_org));
  select * into r from public._compute_earn(p_org, v_branch, p_amount_mad);
  return jsonb_build_object('points', r.points, 'base_points', r.base_points, 'multiplier', r.multiplier,
                            'bonus_points', r.bonus_points, 'promotion_id', r.promotion_id,
                            'below_minimum', p_amount_mad < s.min_purchase_mad,
                            'min_purchase_mad', s.min_purchase_mad, 'mad_per_point', s.mad_per_point);
end $$;

-- ---------------------------------------------------------------------------
-- EARN
-- ---------------------------------------------------------------------------
create or replace function public._earn_core(
  p_org uuid, p_branch uuid, p_customer uuid, p_amount numeric, p_idem text,
  p_external_ref text, p_source text, p_api_key uuid, p_confirm_duplicate boolean, p_note text
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  s public.organization_settings := public._settings(p_org);
  v_cust public.customers;
  v_acc public.loyalty_accounts;
  v_existing public.loyalty_transactions;
  v_calc record;
  v_txn uuid;
  v_old_balance integer;
  v_new_balance integer;
  v_branch_name text;
  v_unlocked record;
begin
  if p_idem is null or length(p_idem) < 8 then perform public._err('IDEMPOTENCY_KEY_REQUIRED'); end if;
  if p_amount is null or p_amount <= 0 then perform public._err('INVALID_AMOUNT'); end if;
  if p_amount <> round(p_amount, 2) then perform public._err('INVALID_AMOUNT'); end if;
  if p_amount > s.max_purchase_mad then perform public._err('AMOUNT_TOO_HIGH', s.max_purchase_mad::text); end if;

  select * into v_cust from public.customers where id = p_customer and organization_id = p_org;
  if v_cust.id is null or v_cust.status = 'deleted' then perform public._err('CUSTOMER_NOT_FOUND'); end if;

  -- Serialize everything that concerns this customer.
  select * into v_acc from public.loyalty_accounts where customer_id = p_customer for update;

  -- Idempotent replay (checked after the lock so a concurrent twin sees the committed row)
  select * into v_existing from public.loyalty_transactions where organization_id = p_org and idempotency_key = p_idem;
  if v_existing.id is not null then
    if v_existing.customer_id <> p_customer or v_existing.type <> 'earn' or v_existing.amount_mad <> p_amount then
      perform public._err('IDEMPOTENCY_CONFLICT');
    end if;
    return public._txn_json(v_existing.id) || jsonb_build_object('replayed', true);
  end if;

  if v_cust.status <> 'active' then perform public._err('CUSTOMER_SUSPENDED'); end if;
  if p_amount < s.min_purchase_mad then perform public._err('BELOW_MINIMUM_PURCHASE', s.min_purchase_mad::text); end if;

  if p_external_ref is not null and exists (
      select 1 from public.loyalty_transactions
      where organization_id = p_org and branch_id = p_branch and type = 'earn'
        and status = 'completed' and external_ref = p_external_ref) then
    perform public._err('DUPLICATE_RECEIPT');
  end if;

  if not coalesce(p_confirm_duplicate, false) and s.duplicate_window_seconds > 0 and exists (
      select 1 from public.loyalty_transactions
      where customer_id = p_customer and branch_id = p_branch and type = 'earn' and status = 'completed'
        and amount_mad = p_amount
        and created_at > now() - make_interval(secs => s.duplicate_window_seconds)) then
    perform public._err('DUPLICATE_SUSPECTED');
  end if;

  select * into v_calc from public._compute_earn(p_org, p_branch, p_amount);
  v_old_balance := v_acc.points_balance;

  insert into public.loyalty_transactions (
    organization_id, branch_id, customer_id, account_id, cashier_user_id, api_key_id, type,
    amount_mad, points, base_points, multiplier, promotion_id, idempotency_key, source, external_ref, note)
  values (p_org, p_branch, p_customer, v_acc.id, auth.uid(), p_api_key, 'earn',
          p_amount, v_calc.points, v_calc.base_points, v_calc.multiplier, v_calc.promotion_id,
          p_idem, p_source, nullif(btrim(p_external_ref), ''), p_note)
  returning id into v_txn;

  if v_calc.points > 0 then
    v_new_balance := public._credit(v_acc.id, v_txn, v_calc.points, 'earn');
  else
    v_new_balance := v_old_balance;
  end if;

  update public.loyalty_accounts
     set lifetime_spend_mad = lifetime_spend_mad + p_amount,
         visits_count = visits_count + 1,
         last_activity_at = now()
   where id = v_acc.id;

  select name into v_branch_name from public.branches where id = p_branch;

  if v_calc.points > 0 then
    perform public._notify(p_org, p_customer, 'points_earned',
      jsonb_build_object('points', v_calc.points, 'balance', v_new_balance, 'branch', v_branch_name,
                         'transaction_id', v_txn), v_cust.notify_points);

    -- Reward unlocked? (crossed a reward threshold with this transaction)
    select r.id, coalesce(r.name_i18n->>v_cust.locale, r.name_i18n->>'fr') as name into v_unlocked
      from public.rewards r
     where r.organization_id = p_org and r.is_active
       and (r.valid_until is null or r.valid_until > now())
       and r.points_cost > v_old_balance and r.points_cost <= v_new_balance
     order by r.points_cost desc limit 1;
    if v_unlocked.id is not null then
      perform public._notify(p_org, p_customer, 'reward_unlocked',
        jsonb_build_object('reward', v_unlocked.name, 'reward_id', v_unlocked.id), v_cust.notify_rewards);
    end if;
  end if;

  perform public._audit(p_org, 'transaction.earn', 'loyalty_transaction', v_txn::text, p_branch,
    jsonb_build_object('customer_id', p_customer, 'amount_mad', p_amount, 'points', v_calc.points,
                       'source', p_source, 'external_ref', p_external_ref), p_api_key);

  return public._txn_json(v_txn) || jsonb_build_object('replayed', false, 'previous_balance', v_old_balance);
end $$;

-- Staff entry point (cashier portal)
create or replace function public.award_points(
  p_customer_id uuid,
  p_amount_mad numeric,
  p_idempotency_key text,
  p_branch_id uuid default null,
  p_external_ref text default null,
  p_confirm_duplicate boolean default false,
  p_note text default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_org uuid;
  v_branch uuid;
begin
  select organization_id into v_org from public.customers where id = p_customer_id;
  if v_org is null then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  if not public.has_permission(v_org, 'transactions.earn') then perform public._err('FORBIDDEN'); end if;
  if exists (select 1 from public.customers where id = p_customer_id and user_id = auth.uid()) then
    perform public._err('SELF_TRANSACTION_FORBIDDEN');
  end if;
  perform public._rate_limit('earn:' || auth.uid(), 30, 60);
  v_branch := public._resolve_branch(v_org, p_branch_id);
  return public._earn_core(v_org, v_branch, p_customer_id, p_amount_mad, p_idempotency_key,
                           p_external_ref, 'cashier_portal', null, p_confirm_duplicate, p_note);
end $$;

-- POS integration entry point (service_role only; the API route validates the key first)
create or replace function public.pos_award_points(
  p_api_key_id uuid,
  p_customer_query text,
  p_amount_mad numeric,
  p_idempotency_key text,
  p_branch_code text default null,
  p_external_ref text default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  k public.api_keys;
  v_branch uuid;
  v_cust uuid;
  v_token public.customer_qr_tokens;
  v_q text := btrim(coalesce(p_customer_query, ''));
begin
  select * into k from public.api_keys where id = p_api_key_id;
  if k.id is null or k.revoked_at is not null then perform public._err('API_KEY_INVALID'); end if;
  if not ('transactions:write' = any (k.scopes)) then perform public._err('FORBIDDEN'); end if;
  perform public._rate_limit('pos:' || k.id, 120, 60);

  if k.branch_id is not null then
    v_branch := k.branch_id;
    if p_branch_code is not null and not exists (
        select 1 from public.branches where id = k.branch_id and code = p_branch_code) then
      perform public._err('BRANCH_FORBIDDEN');
    end if;
  else
    select id into v_branch from public.branches
     where organization_id = k.organization_id and code = p_branch_code and is_active;
    if v_branch is null then perform public._err('BRANCH_REQUIRED'); end if;
  end if;

  if v_q like 'LYL1.%' then
    select * into v_token from public.customer_qr_tokens where token_hash = extensions.digest(substr(v_q, 6), 'sha256');
    if v_token.id is null or v_token.organization_id <> k.organization_id then perform public._err('QR_INVALID'); end if;
    if v_token.expires_at < now() then perform public._err('QR_EXPIRED'); end if;
    v_cust := v_token.customer_id;
  else
    select id into v_cust from public.customers
     where organization_id = k.organization_id and member_code = upper(v_q);
  end if;
  if v_cust is null then perform public._err('CUSTOMER_NOT_FOUND'); end if;

  update public.api_keys set last_used_at = now() where id = k.id;
  return public._earn_core(k.organization_id, v_branch, v_cust, p_amount_mad, p_idempotency_key,
                           p_external_ref, 'pos_api', k.id, true, null);
end $$;

-- ---------------------------------------------------------------------------
-- REDEEM
-- ---------------------------------------------------------------------------
create or replace function public.redeem_reward(
  p_customer_id uuid,
  p_reward_id uuid,
  p_idempotency_key text,
  p_branch_id uuid default null,
  p_purchase_amount_mad numeric default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_org uuid;
  v_branch uuid;
  v_cust public.customers;
  v_acc public.loyalty_accounts;
  v_reward public.rewards;
  v_existing public.loyalty_transactions;
  v_reason text;
  v_txn uuid;
  v_redemption uuid;
  v_balance integer;
  v_reward_name text;
begin
  select * into v_cust from public.customers where id = p_customer_id;
  if v_cust.id is null or v_cust.status = 'deleted' then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  v_org := v_cust.organization_id;
  if not public.has_permission(v_org, 'rewards.redeem') then perform public._err('FORBIDDEN'); end if;
  if v_cust.user_id = auth.uid() then perform public._err('SELF_TRANSACTION_FORBIDDEN'); end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then perform public._err('IDEMPOTENCY_KEY_REQUIRED'); end if;
  perform public._rate_limit('redeem:' || auth.uid(), 30, 60);
  v_branch := public._resolve_branch(v_org, p_branch_id);

  select * into v_acc from public.loyalty_accounts where customer_id = p_customer_id for update;

  select * into v_existing from public.loyalty_transactions where organization_id = v_org and idempotency_key = p_idempotency_key;
  if v_existing.id is not null then
    if v_existing.customer_id <> p_customer_id or v_existing.type <> 'redeem' or v_existing.reward_id <> p_reward_id then
      perform public._err('IDEMPOTENCY_CONFLICT');
    end if;
    return public._txn_json(v_existing.id) || jsonb_build_object('replayed', true);
  end if;

  if v_cust.status <> 'active' then perform public._err('CUSTOMER_SUSPENDED'); end if;

  select * into v_reward from public.rewards where id = p_reward_id and organization_id = v_org for update;
  if v_reward.id is null then perform public._err('REWARD_NOT_FOUND'); end if;
  v_reason := public._reward_block_reason(v_reward, p_customer_id, v_acc.points_balance, v_branch, coalesce(p_purchase_amount_mad, 0));
  if v_reason is not null then perform public._err(v_reason); end if;

  insert into public.loyalty_transactions (
    organization_id, branch_id, customer_id, account_id, cashier_user_id, type, amount_mad,
    points, reward_id, idempotency_key, source)
  values (v_org, v_branch, p_customer_id, v_acc.id, auth.uid(), 'redeem', p_purchase_amount_mad,
          -v_reward.points_cost, v_reward.id, p_idempotency_key, 'cashier_portal')
  returning id into v_txn;

  v_balance := public._debit(v_acc.id, v_txn, v_reward.points_cost, 'redeem', true);

  insert into public.reward_redemptions (organization_id, reward_id, customer_id, account_id, branch_id,
                                         cashier_user_id, transaction_id, points_spent)
  values (v_org, v_reward.id, p_customer_id, v_acc.id, v_branch, auth.uid(), v_txn, v_reward.points_cost)
  returning id into v_redemption;

  if v_reward.stock is not null then
    update public.rewards set stock = stock - 1 where id = v_reward.id;
  end if;

  v_reward_name := coalesce(v_reward.name_i18n->>v_cust.locale, v_reward.name_i18n->>'fr');
  perform public._notify(v_org, p_customer_id, 'points_redeemed',
    jsonb_build_object('points', v_reward.points_cost, 'balance', v_balance, 'reward', v_reward_name,
                       'reward_id', v_reward.id, 'transaction_id', v_txn), v_cust.notify_rewards);

  perform public._audit(v_org, 'reward.redeem', 'reward_redemption', v_redemption::text, v_branch,
    jsonb_build_object('customer_id', p_customer_id, 'reward_id', v_reward.id, 'points', v_reward.points_cost));

  return public._txn_json(v_txn) || jsonb_build_object('replayed', false, 'redemption_id', v_redemption,
                                                       'reward_name', v_reward_name);
end $$;

-- ---------------------------------------------------------------------------
-- REVERSAL (managers: own branch; admins: any branch)
-- ---------------------------------------------------------------------------
create or replace function public.reverse_transaction(p_transaction_id uuid, p_reason text)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  t public.loyalty_transactions;
  v_cust public.customers;
  v_rev uuid;
  v_balance integer;
begin
  select * into t from public.loyalty_transactions where id = p_transaction_id;
  if t.id is null then perform public._err('TRANSACTION_NOT_FOUND'); end if;
  if not public.has_permission(t.organization_id, 'transactions.reverse') then perform public._err('FORBIDDEN'); end if;
  if not public.is_org_admin(t.organization_id) and t.branch_id is distinct from public.staff_branch_id(t.organization_id) then
    perform public._err('BRANCH_FORBIDDEN');
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then perform public._err('REASON_REQUIRED'); end if;

  -- lock the account, then re-read the transaction under the lock
  perform 1 from public.loyalty_accounts where id = t.account_id for update;
  select * into t from public.loyalty_transactions where id = p_transaction_id;

  if t.status <> 'completed' then perform public._err('ALREADY_REVERSED'); end if;
  if t.type not in ('earn', 'redeem', 'adjustment', 'bonus') then perform public._err('NOT_REVERSIBLE'); end if;

  insert into public.loyalty_transactions (
    organization_id, branch_id, customer_id, account_id, cashier_user_id, type, amount_mad, points,
    reward_id, reverses_transaction_id, idempotency_key, source, note)
  values (t.organization_id, t.branch_id, t.customer_id, t.account_id, auth.uid(), 'reversal', t.amount_mad,
          -t.points, t.reward_id, t.id, 'reversal:' || t.id, 'admin', btrim(p_reason))
  returning id into v_rev;

  if t.points > 0 then
    v_balance := public._debit(t.account_id, v_rev, t.points, 'reversal', false, t.id, true);
  elsif t.points < 0 then
    v_balance := public._credit(t.account_id, v_rev, -t.points, 'reversal', false);
    if t.type = 'redeem' then
      update public.loyalty_accounts set lifetime_redeemed = greatest(0, lifetime_redeemed + t.points) where id = t.account_id;
      update public.reward_redemptions set status = 'reversed' where transaction_id = t.id;
      update public.rewards set stock = stock + 1 where id = t.reward_id and stock is not null;
    end if;
  else
    select points_balance into v_balance from public.loyalty_accounts where id = t.account_id;
  end if;

  if t.type = 'earn' then
    update public.loyalty_accounts
       set lifetime_spend_mad = greatest(0, lifetime_spend_mad - coalesce(t.amount_mad, 0)),
           visits_count = greatest(0, visits_count - 1)
     where id = t.account_id;
  end if;

  update public.loyalty_transactions
     set status = 'reversed', reversed_at = now(), reversed_by = auth.uid(), reversal_reason = btrim(p_reason)
   where id = t.id;

  select * into v_cust from public.customers where id = t.customer_id;
  if t.points <> 0 then
    perform public._notify(t.organization_id, t.customer_id, 'transaction_reversed',
      jsonb_build_object('points', -t.points, 'balance', v_balance, 'transaction_id', t.id), v_cust.notify_points);
  end if;

  perform public._audit(t.organization_id, 'transaction.reverse', 'loyalty_transaction', t.id::text, t.branch_id,
    jsonb_build_object('reversal_id', v_rev, 'reason', btrim(p_reason), 'points', t.points, 'type', t.type));

  return public._txn_json(v_rev) || jsonb_build_object('reversed_transaction_id', t.id);
end $$;

-- ---------------------------------------------------------------------------
-- Manual correction (admins), always audited with a reason
-- ---------------------------------------------------------------------------
create or replace function public.adjust_points(
  p_customer_id uuid, p_delta integer, p_reason text, p_idempotency_key text
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_cust public.customers;
  v_acc public.loyalty_accounts;
  v_txn uuid;
  v_balance integer;
  v_existing uuid;
begin
  select * into v_cust from public.customers where id = p_customer_id;
  if v_cust.id is null then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  if not public.has_permission(v_cust.organization_id, 'points.adjust') then perform public._err('FORBIDDEN'); end if;
  if v_cust.user_id = auth.uid() then perform public._err('SELF_TRANSACTION_FORBIDDEN'); end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 100000 then perform public._err('INVALID_POINTS'); end if;
  if p_reason is null or length(btrim(p_reason)) < 5 then perform public._err('REASON_REQUIRED'); end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then perform public._err('IDEMPOTENCY_KEY_REQUIRED'); end if;

  select * into v_acc from public.loyalty_accounts where customer_id = p_customer_id for update;
  select id into v_existing from public.loyalty_transactions
   where organization_id = v_cust.organization_id and idempotency_key = p_idempotency_key;
  if v_existing is not null then return public._txn_json(v_existing) || jsonb_build_object('replayed', true); end if;

  insert into public.loyalty_transactions (organization_id, customer_id, account_id, cashier_user_id, type,
                                           points, idempotency_key, source, note)
  values (v_cust.organization_id, p_customer_id, v_acc.id, auth.uid(), 'adjustment', p_delta,
          p_idempotency_key, 'admin', btrim(p_reason))
  returning id into v_txn;

  if p_delta > 0 then
    v_balance := public._credit(v_acc.id, v_txn, p_delta, 'adjustment', true);
  else
    v_balance := public._debit(v_acc.id, v_txn, -p_delta, 'adjustment', false, null, true);
  end if;

  perform public._notify(v_cust.organization_id, p_customer_id, 'points_adjusted',
    jsonb_build_object('points', p_delta, 'balance', v_balance, 'transaction_id', v_txn), v_cust.notify_points);
  perform public._audit(v_cust.organization_id, 'points.adjust', 'customer', p_customer_id::text, null,
    jsonb_build_object('delta', p_delta, 'reason', btrim(p_reason), 'transaction_id', v_txn,
                       'balance_before', v_acc.points_balance, 'balance_after', v_balance));

  return public._txn_json(v_txn) || jsonb_build_object('replayed', false);
end $$;

-- ---------------------------------------------------------------------------
-- Points expiry (run daily by pg_cron or the /api/cron route)
-- ---------------------------------------------------------------------------
create or replace function public.expire_points()
returns integer
language plpgsql volatile security definer set search_path = public as $$
declare
  v_acc record;
  v_txn uuid;
  v_total integer;
  v_balance integer;
  v_count integer := 0;
  v_cust public.customers;
begin
  for v_acc in
    select distinct l.account_id from public.points_lots l
    where l.remaining > 0 and l.expires_at is not null and l.expires_at <= now()
  loop
    perform 1 from public.loyalty_accounts where id = v_acc.account_id for update;
    select coalesce(sum(remaining), 0) into v_total from public.points_lots
     where account_id = v_acc.account_id and remaining > 0 and expires_at <= now();
    continue when v_total = 0;

    select c.* into v_cust from public.customers c join public.loyalty_accounts a on a.customer_id = c.id
     where a.id = v_acc.account_id;

    insert into public.loyalty_transactions (organization_id, customer_id, account_id, type, points, idempotency_key, source)
    values (v_cust.organization_id, v_cust.id, v_acc.account_id, 'expiry', -v_total,
            'expiry:' || v_acc.account_id || ':' || to_char(now(), 'YYYYMMDDHH24MISSUS'), 'system')
    returning id into v_txn;

    -- consume exactly the expired lots
    update public.points_lots set remaining = 0
     where account_id = v_acc.account_id and remaining > 0 and expires_at <= now();
    update public.loyalty_accounts set points_balance = points_balance - v_total
     where id = v_acc.account_id returning points_balance into v_balance;
    insert into public.points_ledger (organization_id, account_id, transaction_id, entry_type, delta, balance_after)
    values (v_cust.organization_id, v_acc.account_id, v_txn, 'expiry', -v_total, v_balance);

    perform public._notify(v_cust.organization_id, v_cust.id, 'points_expired',
      jsonb_build_object('points', v_total, 'balance', v_balance), v_cust.notify_points);
    perform public._audit(v_cust.organization_id, 'points.expire', 'customer', v_cust.id::text, null,
      jsonb_build_object('points', v_total, 'transaction_id', v_txn));
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- Registration: every new auth user gets a profile; customers (signed up from
-- the mobile app with an org_slug) also get a customer record and account.
-- Staff roles are NEVER derived from user metadata — only the service role
-- can create memberships.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_org public.organizations;
  v_customer uuid;
  v_account uuid;
  v_txn uuid;
  v_bonus integer;
  v_phone text := public.normalize_phone(coalesce(meta->>'phone', new.phone));
  v_locale text := case when meta->>'locale' in ('fr', 'ar', 'en') then meta->>'locale' else 'fr' end;
  v_name text := nullif(btrim(meta->>'full_name'), '');
begin
  insert into public.profiles (id, full_name, phone, email, locale)
  values (new.id, v_name, v_phone, new.email, v_locale)
  on conflict (id) do nothing;

  if coalesce(meta->>'account_type', 'customer') <> 'customer' or meta->>'org_slug' is null then
    return new;
  end if;

  select * into v_org from public.organizations where slug = meta->>'org_slug' and is_active;
  if v_org.id is null then
    raise exception 'ORGANIZATION_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_name is null or length(v_name) < 2 then
    raise exception 'FULL_NAME_REQUIRED' using errcode = 'P0001';
  end if;
  if (meta->>'phone') is not null and v_phone is null then
    raise exception 'INVALID_PHONE' using errcode = 'P0001';
  end if;
  if v_phone is not null and exists (select 1 from public.customers where organization_id = v_org.id and phone = v_phone) then
    raise exception 'PHONE_ALREADY_REGISTERED' using errcode = 'P0001';
  end if;

  insert into public.customers (organization_id, user_id, member_code, full_name, phone, email, locale,
                                marketing_consent, notify_offers)
  values (v_org.id, new.id, public._generate_member_code(), v_name, v_phone, new.email, v_locale,
          coalesce((meta->>'marketing_consent')::boolean, false),
          coalesce((meta->>'marketing_consent')::boolean, false))
  returning id into v_customer;

  insert into public.loyalty_accounts (organization_id, customer_id)
  values (v_org.id, v_customer) returning id into v_account;

  select welcome_bonus_points into v_bonus from public.organization_settings where organization_id = v_org.id;
  if coalesce(v_bonus, 0) > 0 then
    insert into public.loyalty_transactions (organization_id, customer_id, account_id, type, points, idempotency_key, source, note)
    values (v_org.id, v_customer, v_account, 'bonus', v_bonus, 'welcome:' || v_customer, 'system', 'Welcome bonus')
    returning id into v_txn;
    perform public._credit(v_account, v_txn, v_bonus, 'bonus');
  end if;

  perform public._audit(v_org.id, 'customer.register', 'customer', v_customer::text, null,
                        jsonb_build_object('marketing_consent', coalesce((meta->>'marketing_consent')::boolean, false)));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep consent timestamps truthful and offers off without consent.
create or replace function public.tg_customer_consent()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.marketing_consent then new.marketing_consent_at := now(); end if;
  elsif new.marketing_consent is distinct from old.marketing_consent then
    new.marketing_consent_at := now();
  end if;
  if not new.marketing_consent then new.notify_offers := false; end if;
  if new.phone is not null then new.phone := coalesce(public.normalize_phone(new.phone), new.phone); end if;
  return new;
end $$;
create trigger customers_consent before insert or update on public.customers
  for each row execute function public.tg_customer_consent();

-- ---------------------------------------------------------------------------
-- Customer self-service
-- ---------------------------------------------------------------------------
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_cust public.customers;
begin
  select * into v_cust from public.customers where user_id = auth.uid() and status = 'active' order by created_at limit 1;
  if v_cust.id is null then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  if p_token is null or length(p_token) > 300 or p_platform not in ('ios', 'android', 'web') then
    perform public._err('INVALID_TOKEN');
  end if;
  insert into public.push_tokens (organization_id, customer_id, token, platform)
  values (v_cust.organization_id, v_cust.id, p_token, p_platform)
  on conflict (token) do update set customer_id = excluded.customer_id,
    organization_id = excluded.organization_id, platform = excluded.platform, last_seen_at = now();
end $$;

create or replace function public.request_account_deletion(p_reason text default null)
returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  v_cust public.customers;
  v_id uuid;
begin
  select * into v_cust from public.customers where user_id = auth.uid() and status <> 'deleted' order by created_at limit 1;
  if v_cust.id is null then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  select id into v_id from public.account_deletion_requests where customer_id = v_cust.id and status = 'pending';
  if v_id is not null then return v_id; end if;
  insert into public.account_deletion_requests (organization_id, customer_id, reason)
  values (v_cust.organization_id, v_cust.id, left(p_reason, 1000)) returning id into v_id;
  perform public._audit(v_cust.organization_id, 'customer.deletion_requested', 'customer', v_cust.id::text);
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Admin: customer status & deletion processing
-- ---------------------------------------------------------------------------
create or replace function public.set_customer_status(p_customer_id uuid, p_status public.customer_status, p_reason text)
returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_cust public.customers;
begin
  select * into v_cust from public.customers where id = p_customer_id;
  if v_cust.id is null then perform public._err('CUSTOMER_NOT_FOUND'); end if;
  if not public.has_permission(v_cust.organization_id, 'customers.manage') then perform public._err('FORBIDDEN'); end if;
  if p_status = 'deleted' or v_cust.status = 'deleted' then perform public._err('USE_DELETION_FLOW'); end if;
  if p_status = 'suspended' and (p_reason is null or length(btrim(p_reason)) < 3) then perform public._err('REASON_REQUIRED'); end if;
  update public.customers set status = p_status, status_reason = nullif(btrim(p_reason), '') where id = p_customer_id;
  if p_status = 'suspended' then delete from public.customer_qr_tokens where customer_id = p_customer_id; end if;
  perform public._audit(v_cust.organization_id, 'customer.status', 'customer', p_customer_id::text, null,
    jsonb_build_object('from', v_cust.status, 'to', p_status, 'reason', p_reason));
end $$;

-- Anonymises the customer (transactions are kept for accounting, without PII).
-- Returns the auth user id so the server can delete the auth user afterwards.
create or replace function public.process_account_deletion(p_request_id uuid, p_approve boolean)
returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  r public.account_deletion_requests;
  v_user uuid;
begin
  select * into r from public.account_deletion_requests where id = p_request_id for update;
  if r.id is null then perform public._err('NOT_FOUND'); end if;
  if not public.has_permission(r.organization_id, 'customers.manage') then perform public._err('FORBIDDEN'); end if;
  if r.status <> 'pending' then perform public._err('ALREADY_PROCESSED'); end if;

  update public.account_deletion_requests
     set status = case when p_approve then 'processed'::public.deletion_status else 'rejected'::public.deletion_status end,
         processed_at = now(), processed_by = auth.uid()
   where id = r.id;

  if not p_approve then
    perform public._audit(r.organization_id, 'customer.deletion_rejected', 'customer', r.customer_id::text);
    return null;
  end if;

  select user_id into v_user from public.customers where id = r.customer_id;
  update public.customers
     set status = 'deleted', full_name = 'Deleted customer', phone = null, email = null, birth_date = null,
         user_id = null, marketing_consent = false, notify_points = false, notify_rewards = false,
         deleted_at = now()
   where id = r.customer_id;
  delete from public.customer_qr_tokens where customer_id = r.customer_id;
  delete from public.push_tokens where customer_id = r.customer_id;
  if v_user is not null then
    update public.profiles set full_name = null, phone = null, email = null where id = v_user;
  end if;
  perform public._audit(r.organization_id, 'customer.deleted', 'customer', r.customer_id::text);
  return v_user;
end $$;

-- ---------------------------------------------------------------------------
-- Public (anonymous) app configuration: branding, branches, offers, rewards
-- ---------------------------------------------------------------------------
create or replace function public.get_public_app_config(p_slug text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'organization', jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'currency', o.currency,
                                       'default_locale', o.default_locale, 'timezone', o.timezone),
    'branding', jsonb_build_object('app_name', s.app_name, 'logo_url', s.logo_url, 'primary_color', s.primary_color,
                                   'secondary_color', s.secondary_color, 'background_color', s.background_color,
                                   'font_heading', s.font_heading, 'font_body', s.font_body,
                                   'support_email', s.support_email, 'support_phone', s.support_phone,
                                   'terms_url', s.terms_url, 'privacy_url', s.privacy_url),
    'loyalty', jsonb_build_object('mad_per_point', s.mad_per_point, 'points_per_step', s.points_per_step,
                                  'min_purchase_mad', s.min_purchase_mad, 'points_expiry_months', s.points_expiry_months,
                                  'welcome_bonus_points', s.welcome_bonus_points),
    'branches', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', b.id, 'code', b.code, 'name', b.name, 'address_line', b.address_line, 'city', b.city,
                    'latitude', b.latitude, 'longitude', b.longitude, 'phone', b.phone, 'email', b.email,
                    'opening_hours', b.opening_hours) order by b.code)
                  from public.branches b where b.organization_id = o.id and b.is_active), '[]'::jsonb),
    'promotions', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', p.id, 'type', p.type, 'title_i18n', p.title_i18n, 'description_i18n', p.description_i18n,
                    'multiplier', p.multiplier, 'bonus_points', p.bonus_points, 'banner_image_url', p.banner_image_url,
                    'ends_at', p.ends_at) order by p.starts_at desc)
                  from public.promotions p
                  where p.organization_id = o.id and p.is_active and p.show_in_app
                    and p.starts_at <= now() and (p.ends_at is null or p.ends_at > now())), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', r.id, 'name_i18n', r.name_i18n, 'description_i18n', r.description_i18n, 'type', r.type,
                    'points_cost', r.points_cost, 'value', r.value, 'image_url', r.image_url,
                    'valid_until', r.valid_until) order by r.sort_order, r.points_cost)
                  from public.rewards r
                  where r.organization_id = o.id and r.is_active
                    and (r.valid_from is null or r.valid_from <= now())
                    and (r.valid_until is null or r.valid_until > now())), '[]'::jsonb)
  )
  from public.organizations o
  join public.organization_settings s on s.organization_id = o.id
  where o.slug = p_slug and o.is_active
$$;
