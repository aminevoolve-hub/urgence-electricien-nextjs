-- =============================================================================
-- Reporting, dashboards and marketing campaigns
-- Managers see their own branch only; owners/admins see the whole organization.
-- =============================================================================

create or replace function public._report_branch_scope(p_org uuid, p_branch uuid)
returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p_org, 'reports.view') then perform public._err('FORBIDDEN'); end if;
  if public.is_org_admin(p_org) then return p_branch; end if;
  if p_branch is not null and p_branch <> public.staff_branch_id(p_org) then perform public._err('BRANCH_FORBIDDEN'); end if;
  return public.staff_branch_id(p_org);
end $$;

-- KPI summary for the main dashboard
create or replace function public.dashboard_summary(p_org uuid, p_from timestamptz, p_to timestamptz, p_branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_branch uuid := public._report_branch_scope(p_org, p_branch);
  v jsonb;
begin
  with t as (
    select * from public.loyalty_transactions
    where organization_id = p_org and created_at >= p_from and created_at < p_to
      and (v_branch is null or branch_id = v_branch)
  ),
  earn as (select * from t where type = 'earn' and status = 'completed'),
  visitors as (select customer_id, count(*) n from earn group by customer_id),
  returning_c as (
    select count(*) n from visitors v
    where exists (select 1 from public.loyalty_transactions p
                  where p.customer_id = v.customer_id and p.type = 'earn' and p.status = 'completed'
                    and p.created_at < p_from and (v_branch is null or p.branch_id = v_branch))
  )
  select jsonb_build_object(
    'total_customers', (select count(*) from public.customers where organization_id = p_org and status <> 'deleted'),
    'new_customers', (select count(*) from public.customers where organization_id = p_org and created_at >= p_from and created_at < p_to),
    'active_customers_30d', (select count(distinct customer_id) from public.loyalty_transactions
                              where organization_id = p_org and type = 'earn' and status = 'completed'
                                and created_at >= now() - interval '30 days' and (v_branch is null or branch_id = v_branch)),
    'transactions', (select count(*) from earn),
    'redemptions', (select count(*) from t where type = 'redeem' and status = 'completed'),
    'sales_mad', (select coalesce(sum(amount_mad), 0) from earn),
    'avg_basket_mad', (select coalesce(round(avg(amount_mad), 2), 0) from earn),
    'points_issued', (select coalesce(sum(points), 0) from t where status = 'completed' and points > 0 and type in ('earn', 'bonus', 'adjustment')),
    'points_redeemed', (select coalesce(-sum(points), 0) from t where status = 'completed' and type = 'redeem'),
    'points_outstanding', (select coalesce(sum(points_balance), 0) from public.loyalty_accounts where organization_id = p_org),
    'active_rewards', (select count(*) from public.rewards where organization_id = p_org and is_active
                         and (valid_until is null or valid_until > now())),
    'unique_visitors', (select count(*) from visitors),
    'repeat_visitors', (select count(*) from visitors where n >= 2),
    'returning_customers', (select n from returning_c),
    'repeat_rate', (select case when count(*) = 0 then 0 else round(count(*) filter (where n >= 2)::numeric / count(*), 4) end from visitors),
    'branches', (
      select coalesce(jsonb_agg(x order by x->>'sales_mad' desc), '[]'::jsonb) from (
        select jsonb_build_object(
          'branch_id', b.id, 'name', b.name, 'code', b.code,
          'transactions', count(e.id),
          'sales_mad', coalesce(sum(e.amount_mad), 0),
          'points_issued', coalesce(sum(e.points), 0),
          'unique_customers', count(distinct e.customer_id)
        ) x
        from public.branches b
        left join earn e on e.branch_id = b.id
        where b.organization_id = p_org and (v_branch is null or b.id = v_branch)
        group by b.id
      ) s
    )
  ) into v;
  return v;
end $$;

-- Time series (daily / weekly / monthly) in the organization's timezone
create or replace function public.report_timeseries(
  p_org uuid, p_from timestamptz, p_to timestamptz, p_bucket text default 'day', p_branch uuid default null
) returns table (
  bucket_start date, transactions bigint, sales_mad numeric, points_issued bigint,
  points_redeemed bigint, redemptions bigint, new_customers bigint, unique_customers bigint
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_branch uuid := public._report_branch_scope(p_org, p_branch);
  v_tz text := public._org_tz(p_org);
  v_step interval;
begin
  if p_bucket not in ('day', 'week', 'month') then perform public._err('INVALID_BUCKET'); end if;
  if p_to - p_from > interval '3 years' then perform public._err('RANGE_TOO_LARGE'); end if;
  v_step := ('1 ' || p_bucket)::interval;
  return query
  with buckets as (
    select generate_series(date_trunc(p_bucket, p_from at time zone v_tz),
                           date_trunc(p_bucket, (p_to - interval '1 second') at time zone v_tz), v_step) as b
  ),
  t as (
    select date_trunc(p_bucket, created_at at time zone v_tz) as b, *
    from public.loyalty_transactions
    where organization_id = p_org and created_at >= p_from and created_at < p_to and status = 'completed'
      and (v_branch is null or branch_id = v_branch)
  ),
  c as (
    select date_trunc(p_bucket, created_at at time zone v_tz) as b, count(*) n
    from public.customers where organization_id = p_org and created_at >= p_from and created_at < p_to
    group by 1
  )
  select bk.b::date,
         count(t.id) filter (where t.type = 'earn'),
         coalesce(sum(t.amount_mad) filter (where t.type = 'earn'), 0),
         coalesce(sum(t.points) filter (where t.points > 0 and t.type in ('earn', 'bonus', 'adjustment')), 0)::bigint,
         coalesce(-sum(t.points) filter (where t.type = 'redeem'), 0)::bigint,
         count(t.id) filter (where t.type = 'redeem'),
         coalesce(max(c.n), 0)::bigint,
         count(distinct t.customer_id) filter (where t.type = 'earn')
  from buckets bk
  left join t on t.b = bk.b
  left join c on c.b = bk.b
  group by bk.b
  order by bk.b;
end $$;

create or replace function public.report_reward_popularity(p_org uuid, p_from timestamptz, p_to timestamptz, p_branch uuid default null)
returns table (reward_id uuid, name text, points_cost integer, redemptions bigint, points_spent bigint, unique_customers bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_branch uuid := public._report_branch_scope(p_org, p_branch);
begin
  return query
  select r.id, coalesce(r.name_i18n->>'fr', r.name_i18n->>'en'), r.points_cost,
         count(rr.id), coalesce(sum(rr.points_spent), 0)::bigint, count(distinct rr.customer_id)
  from public.rewards r
  left join public.reward_redemptions rr on rr.reward_id = r.id and rr.status = 'completed'
       and rr.created_at >= p_from and rr.created_at < p_to and (v_branch is null or rr.branch_id = v_branch)
  where r.organization_id = p_org
  group by r.id
  order by count(rr.id) desc, r.points_cost;
end $$;

-- ---------------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------------
-- Audience = consenting, active customers matching the segment.
create or replace function public._campaign_audience(p_org uuid, p_audience jsonb)
returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare
  v_type text := coalesce(p_audience->>'type', 'all');
begin
  return query
  select c.id from public.customers c
  join public.loyalty_accounts a on a.customer_id = c.id
  where c.organization_id = p_org and c.status = 'active'
    and c.marketing_consent and c.notify_offers
    and case v_type
      when 'all' then true
      when 'branch' then c.preferred_branch_id = (p_audience->>'branch_id')::uuid
        or exists (select 1 from public.loyalty_transactions t where t.customer_id = c.id
                   and t.branch_id = (p_audience->>'branch_id')::uuid and t.type = 'earn')
      when 'inactive' then coalesce(a.last_activity_at, c.created_at) < now() - make_interval(days => coalesce((p_audience->>'days')::int, 30))
      when 'min_points' then a.points_balance >= coalesce((p_audience->>'points')::int, 0)
      when 'new' then c.created_at >= now() - make_interval(days => coalesce((p_audience->>'days')::int, 30))
      when 'birthday_month' then extract(month from c.birth_date) = extract(month from now() at time zone public._org_tz(p_org))
      when 'frequent' then a.visits_count >= coalesce((p_audience->>'visits')::int, 5)
      else false
    end;
end $$;

create or replace function public.campaign_audience_size(p_org uuid, p_audience jsonb)
returns integer
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p_org, 'campaigns.manage') then perform public._err('FORBIDDEN'); end if;
  return (select count(*) from public._campaign_audience(p_org, p_audience));
end $$;

-- Materialises one notification per recipient (in their language). Push delivery
-- is then performed by the server dispatcher (Expo Push API).
create or replace function public._launch_campaign(p_campaign uuid)
returns integer
language plpgsql volatile security definer set search_path = public as $$
declare
  c public.marketing_campaigns;
  v_count integer;
begin
  select * into c from public.marketing_campaigns where id = p_campaign for update;
  if c.id is null then perform public._err('NOT_FOUND'); end if;
  if c.status not in ('draft', 'scheduled') then perform public._err('CAMPAIGN_ALREADY_SENT'); end if;

  update public.marketing_campaigns set status = 'sending' where id = c.id;

  insert into public.notifications (organization_id, customer_id, kind, title, body, data, campaign_id, push_status)
  select c.organization_id, cu.id, 'campaign',
         coalesce(c.title_i18n->>cu.locale, c.title_i18n->>'fr', c.title_i18n->>'en'),
         coalesce(c.body_i18n->>cu.locale, c.body_i18n->>'fr', c.body_i18n->>'en'),
         jsonb_build_object('campaign_id', c.id, 'promotion_id', c.promotion_id),
         c.id, 'pending'
  from public.customers cu
  where cu.id in (select public._campaign_audience(c.organization_id, c.audience));
  get diagnostics v_count = row_count;

  update public.marketing_campaigns set status = 'sent', sent_at = now(), recipients_count = v_count where id = c.id;
  perform public._audit(c.organization_id, 'campaign.send', 'marketing_campaign', c.id::text, null,
                        jsonb_build_object('recipients', v_count));
  return v_count;
end $$;

create or replace function public.launch_campaign(p_campaign_id uuid)
returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.marketing_campaigns where id = p_campaign_id;
  if v_org is null then perform public._err('NOT_FOUND'); end if;
  if not public.has_permission(v_org, 'campaigns.manage') then perform public._err('FORBIDDEN'); end if;
  perform public._rate_limit('campaign:' || v_org, 10, 3600);
  return public._launch_campaign(p_campaign_id);
end $$;

-- For cron: sends scheduled campaigns that are due.
create or replace function public.launch_due_campaigns()
returns integer
language plpgsql volatile security definer set search_path = public as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id from public.marketing_campaigns where status = 'scheduled' and scheduled_at <= now() loop
    perform public._launch_campaign(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.campaign_performance(p_org uuid)
returns table (
  campaign_id uuid, name text, status public.campaign_status, sent_at timestamptz, recipients integer,
  push_sent bigint, push_failed bigint, opened bigint, open_rate numeric,
  converted_customers bigint, conversion_rate numeric, attributed_sales_mad numeric
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p_org, 'campaigns.manage') then perform public._err('FORBIDDEN'); end if;
  return query
  select c.id, c.name, c.status, c.sent_at, c.recipients_count,
         count(n.id) filter (where n.push_status = 'sent'),
         count(n.id) filter (where n.push_status = 'failed'),
         count(n.id) filter (where n.read_at is not null),
         case when c.recipients_count = 0 then 0
              else round(count(n.id) filter (where n.read_at is not null)::numeric / c.recipients_count, 4) end,
         conv.customers,
         case when c.recipients_count = 0 then 0 else round(conv.customers::numeric / c.recipients_count, 4) end,
         conv.sales
  from public.marketing_campaigns c
  left join public.notifications n on n.campaign_id = c.id
  left join lateral (
    select count(distinct t.customer_id) as customers, coalesce(sum(t.amount_mad), 0) as sales
    from public.loyalty_transactions t
    where c.sent_at is not null and t.type = 'earn' and t.status = 'completed'
      and t.created_at >= c.sent_at and t.created_at < c.sent_at + interval '7 days'
      and t.customer_id in (select n2.customer_id from public.notifications n2 where n2.campaign_id = c.id)
  ) conv on true
  where c.organization_id = p_org
  group by c.id, conv.customers, conv.sales
  order by c.created_at desc;
end $$;

-- ---------------------------------------------------------------------------
-- Notification dispatch support (service role). Claims a batch atomically so
-- that several dispatcher runs never send the same push twice.
-- ---------------------------------------------------------------------------
create or replace function public.claim_pending_notifications(p_limit integer default 200)
returns table (notification_id uuid, customer_id uuid, title text, body text, data jsonb, tokens text[])
language plpgsql volatile security definer set search_path = public as $$
begin
  return query
  with claimed as (
    update public.notifications n
       set push_attempts = n.push_attempts + 1,
           push_status = case when n.push_attempts >= 4 then 'failed'::public.push_status else n.push_status end,
           push_error = case when n.push_attempts >= 4 then 'max attempts' else n.push_error end,
           push_sent_at = now()     -- used as a lease timestamp until confirmed
     where n.id in (
       select id from public.notifications
        where push_status = 'pending'
          and (push_sent_at is null or push_sent_at < now() - interval '2 minutes')
          and created_at > now() - interval '3 days'
        order by created_at
        limit p_limit
        for update skip locked)
    returning n.*
  )
  select c.id, c.customer_id, c.title, c.body, c.data,
         coalesce(array_agg(pt.token) filter (where pt.token is not null), '{}')
  from claimed c
  left join public.push_tokens pt on pt.customer_id = c.customer_id
  where c.push_status = 'pending'
  group by c.id, c.customer_id, c.title, c.body, c.data;
end $$;

create or replace function public.mark_notification_push(p_id uuid, p_status public.push_status, p_error text default null)
returns void
language sql volatile security definer set search_path = public as $$
  update public.notifications
     set push_status = p_status, push_error = p_error,
         push_sent_at = case when p_status = 'sent' then now() else push_sent_at end
   where id = p_id;
$$;

create or replace function public.delete_push_token(p_token text)
returns void
language sql volatile security definer set search_path = public as $$
  delete from public.push_tokens where token = p_token;
$$;

-- ---------------------------------------------------------------------------
-- Branch history for cashiers/managers. They cannot browse the customers table
-- (RLS), so this returns only what the history screen needs, for their branch.
-- ---------------------------------------------------------------------------
create or replace function public.staff_recent_transactions(p_org uuid, p_since timestamptz, p_limit integer default 200)
returns table (
  id uuid, created_at timestamptz, type public.txn_type, status public.txn_status, amount_mad numeric, points integer,
  external_ref text, note text, reversal_reason text, source text,
  customer_name text, member_code text, branch_name text, cashier_name text
)
language plpgsql stable security definer set search_path = public as $$
declare v_branch uuid;
begin
  if not public.has_permission(p_org, 'transactions.view') then perform public._err('FORBIDDEN'); end if;
  v_branch := case when public.is_org_admin(p_org) then null else public.staff_branch_id(p_org) end;
  return query
  select t.id, t.created_at, t.type, t.status, t.amount_mad, t.points, t.external_ref, t.note, t.reversal_reason, t.source,
         c.full_name, c.member_code, b.name, p.full_name
  from public.loyalty_transactions t
  join public.customers c on c.id = t.customer_id
  left join public.branches b on b.id = t.branch_id
  left join public.profiles p on p.id = t.cashier_user_id
  where t.organization_id = p_org
    and t.created_at >= greatest(p_since, now() - interval '31 days')
    and (v_branch is null or t.branch_id = v_branch)
  order by t.created_at desc
  limit least(greatest(p_limit, 1), 500);
end $$;
