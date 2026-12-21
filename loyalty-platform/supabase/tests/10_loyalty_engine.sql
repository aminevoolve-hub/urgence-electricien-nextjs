-- =============================================================================
-- Loyalty engine & security test-suite (run by scripts/test-db.sh)
-- The suite builds its own fixture (per-amount rule, five branches, four
-- point-priced rewards) instead of relying on the demo seed, which carries
-- Quince's real stamp card. The stamp card itself is tested in 20_stamp_card.sql.
-- =============================================================================
\set QUIET on
\set ON_ERROR_STOP on

-- ---------- test helpers (superuser) ----------
create function public.t_assert(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'ASSERTION FAILED: %', p_msg; end if;
  raise notice 'ok - %', p_msg;
end $$;

create function public.t_expect_error(p_sql text, p_expected text, p_msg text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'ASSERTION FAILED: % (expected error %, got success)', p_msg, p_expected;
exception when others then
  if sqlerrm like 'ASSERTION FAILED%' then raise; end if;
  if position(p_expected in sqlerrm) = 0 then
    raise exception 'ASSERTION FAILED: % (expected %, got %)', p_msg, p_expected, sqlerrm;
  end if;
  raise notice 'ok - % [%]', p_msg, p_expected;
end $$;

create function public.t_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
end $$;

-- Ledger invariant: balance = sum(open lots) = last ledger balance_after = sum(deltas)
create function public.t_check_invariants() returns void language plpgsql as $$
declare bad int;
begin
  select count(*) into bad from public.loyalty_accounts a
  where a.points_balance <> coalesce((select sum(remaining) from public.points_lots l where l.account_id = a.id), 0)
     or a.points_balance <> coalesce((select sum(delta) from public.points_ledger g where g.account_id = a.id), 0);
  perform public.t_assert(bad = 0, 'ledger invariants hold for every account');
end $$;

grant execute on function public.t_assert(boolean, text), public.t_expect_error(text, text, text),
  public.t_as(uuid), public.t_check_invariants() to authenticated, anon, service_role;

-- ---------- fixture: per-amount rule (10 MAD = 1 point, 20 MAD minimum, 10 welcome points, 12-month expiry) ----------
update public.promotions set is_active = false;
update public.rewards set is_active = false;
update public.organization_settings
   set earn_mode = 'spend', mad_per_point = 10, points_per_step = 1, min_purchase_mad = 20,
       welcome_bonus_points = 10, points_expiry_months = 12
 where organization_id = '00000000-0000-4000-8000-000000000001';
insert into public.branches (id, organization_id, code, name, address_line, city) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-000000000001', 'CASA-MAARIF', 'Quince Maârif', 'test', 'Casablanca'),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-000000000001', 'CASA-ANFA',   'Quince Anfa',   'test', 'Casablanca'),
  ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-000000000001', 'RABAT-AGDAL', 'Quince Agdal',  'test', 'Rabat'),
  ('00000000-0000-4000-8000-0000000000b4', '00000000-0000-4000-8000-000000000001', 'MRK-GUELIZ',  'Quince Guéliz', 'test', 'Marrakech'),
  ('00000000-0000-4000-8000-0000000000b5', '00000000-0000-4000-8000-000000000001', 'TNG-CENTRE',  'Quince Tanger', 'test', 'Tanger')
on conflict (id) do update set code = excluded.code, name = excluded.name, city = excluded.city;
insert into public.rewards (organization_id, name_i18n, type, points_cost, value, sort_order, min_purchase_mad) values
  ('00000000-0000-4000-8000-000000000001', '{"fr":"Espresso offert"}', 'free_item', 30, null, 1, null),
  ('00000000-0000-4000-8000-000000000001', '{"fr":"Boisson chaude offerte"}', 'free_item', 50, null, 2, null),
  ('00000000-0000-4000-8000-000000000001', '{"fr":"Dessert offert"}', 'free_item', 80, null, 3, null),
  ('00000000-0000-4000-8000-000000000001', '{"fr":"-20 %"}', 'discount_percent', 150, 20, 4, 100);

-- ---------- fixtures ----------
-- second tenant for isolation tests
insert into public.organizations (id, slug, name) values ('00000000-0000-4000-8000-000000000002', 'otherco', 'Other Co');
insert into public.organization_settings (organization_id, app_name) values ('00000000-0000-4000-8000-000000000002', 'Other');
insert into public.branches (id, organization_id, code, name, address_line, city)
values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000002', 'OTH-1', 'Other 1', 'x', 'Fès');

insert into auth.users (id, email, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000001', 'admin@quince.test',    '{"full_name":"Admin Q","account_type":"staff"}'),
  ('10000000-0000-4000-8000-000000000002', 'cash1@quince.test',    '{"full_name":"Cashier Maarif","account_type":"staff"}'),
  ('10000000-0000-4000-8000-000000000003', 'mgr2@quince.test',     '{"full_name":"Manager Anfa","account_type":"staff"}'),
  ('10000000-0000-4000-8000-000000000004', 'cash5@quince.test',    '{"full_name":"Cashier Tanger","account_type":"staff"}'),
  ('10000000-0000-4000-8000-000000000005', 'admin@other.test',     '{"full_name":"Admin O","account_type":"staff"}'),
  ('20000000-0000-4000-8000-000000000001', 'amina@example.test',   '{"full_name":"Amina Benali","phone":"0612345678","org_slug":"quince","locale":"fr","marketing_consent":true}'),
  ('20000000-0000-4000-8000-000000000002', 'youssef@example.test', '{"full_name":"Youssef Alaoui","phone":"+212698765432","org_slug":"quince","locale":"ar"}'),
  ('20000000-0000-4000-8000-000000000003', 'sara@example.test',    '{"full_name":"Sara Other","org_slug":"otherco"}');

insert into public.memberships (organization_id, user_id, role, branch_id, username) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'admin',   null, 'admin'),
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'cashier', '00000000-0000-4000-8000-0000000000b1', 'cash.maarif'),
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'manager', '00000000-0000-4000-8000-0000000000b2', 'mgr.anfa'),
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'cashier', '00000000-0000-4000-8000-0000000000b5', 'cash.tanger'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', 'admin',   null, 'admin');

-- ---------- registration ----------
select public.t_assert((select count(*) from public.customers where organization_id = '00000000-0000-4000-8000-000000000001') = 2,
  'signup with org_slug creates customers (staff signups do not)');
select public.t_assert((select phone from public.customers where email = 'amina@example.test') = '+212612345678',
  'Moroccan phone normalised to E.164');
select public.t_assert((select member_code ~ '^[A-Z2-9]{5}-[A-Z2-9]{5}$' from public.customers where email = 'amina@example.test'),
  'member code generated');
select public.t_assert((select a.points_balance from public.loyalty_accounts a join public.customers c on c.id = a.customer_id
                         where c.email = 'amina@example.test') = 10, 'welcome bonus credited');
select public.t_assert((select marketing_consent and notify_offers and marketing_consent_at is not null from public.customers where email = 'amina@example.test'),
  'marketing consent recorded with timestamp');
select public.t_assert((select not marketing_consent and not notify_offers from public.customers where email = 'youssef@example.test'),
  'no consent by default');
select public.t_expect_error($$insert into auth.users (email, raw_user_meta_data) values ('dup@example.test', '{"full_name":"Dup","phone":"0612345678","org_slug":"quince"}')$$,
  'PHONE_ALREADY_REGISTERED', 'duplicate phone rejected at signup');

select id as amina from public.customers where email = 'amina@example.test' \gset
select id as youssef from public.customers where email = 'youssef@example.test' \gset
select id as sara from public.customers where email = 'sara@example.test' \gset
select member_code as amina_code from public.customers where email = 'amina@example.test' \gset

-- ---------- everything below runs as the "authenticated" role ----------
set role authenticated;

-- customer: QR token
select public.t_as('20000000-0000-4000-8000-000000000001');
select (public.issue_qr_token())->>'payload' as qr \gset
select public.t_assert(:'qr' like 'LYL1.%' and length(:'qr') > 30, 'customer gets an opaque QR payload');
select public.t_assert(position('amina' in lower(:'qr')) = 0 and position(:'amina_code' in :'qr') = 0, 'QR contains no personal data');

-- customer cannot award points or write balances
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 500, 'cust-self-award-1')$$, 'FORBIDDEN', 'customer cannot call award_points');
select public.t_expect_error($$update public.loyalty_accounts set points_balance = 99999$$, 'permission denied', 'customer cannot write balance');
select public.t_expect_error($$insert into public.loyalty_transactions (organization_id, customer_id, account_id, type, points, idempotency_key, source) select organization_id, customer_id, id, 'bonus', 1000, 'hack-000001', 'mobile' from public.loyalty_accounts$$,
  'permission denied', 'customer cannot insert transactions');
select public.t_expect_error($$update public.customers set status = 'active', member_code = 'AAAAA-AAAAA'$$, 'permission denied', 'customer cannot change member code');
select public.t_assert((select count(*) from public.customers) = 1, 'customer sees only own customer row (RLS)');

-- cashier (Maârif): lookup
select public.t_as('10000000-0000-4000-8000-000000000002');
select public.t_assert((select count(*) from public.customers) = 0, 'cashier cannot browse the customer table');
select public.t_assert((public.staff_lookup_customer('00000000-0000-4000-8000-000000000001', :'qr'))->>'full_name' = 'Amina Benali', 'lookup by QR');
select public.t_assert((public.staff_lookup_customer('00000000-0000-4000-8000-000000000001', :'amina_code'))->>'customer_id' = :'amina', 'lookup by member code');
select public.t_assert((public.staff_lookup_customer('00000000-0000-4000-8000-000000000001', replace(:'amina_code', '-', '')))->>'customer_id' = :'amina', 'lookup by member code without dash');
select public.t_assert((public.staff_lookup_customer('00000000-0000-4000-8000-000000000001', '06 12 34 56 78'))->>'customer_id' = :'amina', 'lookup by phone');
select public.t_expect_error($$select public.staff_lookup_customer('00000000-0000-4000-8000-000000000001', 'LYL1.forgedtokenforgedtokenforged')$$, 'QR_INVALID', 'forged QR rejected');
select public.t_expect_error($$select public.staff_lookup_customer('00000000-0000-4000-8000-000000000002', 'LYL1.x')$$, 'FORBIDDEN', 'cashier cannot query another organization');

-- earn: 80 MAD → 8 points (default rule)
select public.t_assert((public.preview_earn('00000000-0000-4000-8000-000000000001', 80))->>'points' = '8', 'preview: 80 MAD = 8 points');
select public.award_points(:'amina', 80, 'earn-key-000001') as r1 \gset
select public.t_assert((:'r1'::jsonb)->>'points' = '8' and (:'r1'::jsonb)->>'balance' = '18', '80 MAD awards 8 points (balance 18)');
select public.t_assert(((:'r1'::jsonb)->>'branch_id')::uuid = '00000000-0000-4000-8000-0000000000b1', 'transaction recorded at cashier branch');
select public.t_assert((select cashier_user_id from public.loyalty_transactions where id = ((:'r1'::jsonb)->>'transaction_id')::uuid) = '10000000-0000-4000-8000-000000000002',
  'transaction recorded with cashier id');

-- idempotency & duplicate protection
select public.award_points(:'amina', 80, 'earn-key-000001') as r1b \gset
select public.t_assert((:'r1b'::jsonb)->>'replayed' = 'true' and (:'r1b'::jsonb)->>'balance' = '18', 'retry with same key is replayed, not re-awarded');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 90, 'earn-key-000001')$$, 'IDEMPOTENCY_CONFLICT', 'same key, different payload rejected');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 80, 'earn-key-000002')$$, 'DUPLICATE_SUSPECTED', 'same amount within window flagged');
select public.t_assert((public.award_points(:'amina', 80, 'earn-key-000002', null, null, true))->>'balance' = '26', 'cashier can confirm a genuine repeat purchase');
select public.t_assert((public.award_points(:'amina', 45, 'earn-key-000003', null, 'TICKET-1'))->>'points' = '4', 'floor rounding: 45 MAD = 4 points');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 60, 'earn-key-000004', null, 'TICKET-1')$$, 'DUPLICATE_RECEIPT', 'POS receipt number cannot be used twice');

-- validation
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 10, 'earn-key-000005')$$, 'BELOW_MINIMUM_PURCHASE', 'minimum purchase enforced');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', -50, 'earn-key-000006')$$, 'INVALID_AMOUNT', 'negative amount rejected');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 80.555, 'earn-key-000007')$$, 'INVALID_AMOUNT', 'more than 2 decimals rejected');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 999999, 'earn-key-000008')$$, 'AMOUNT_TOO_HIGH', 'max purchase enforced');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 50, 'earn-key-000009', '00000000-0000-4000-8000-0000000000b3')$$, 'BRANCH_FORBIDDEN', 'cashier cannot post to another branch');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 50, 'short')$$, 'IDEMPOTENCY_KEY_REQUIRED', 'idempotency key required');
select public.t_expect_error($$select public.adjust_points('$$ || :'amina' || $$', 100, 'because I can', 'adj-key-000001')$$, 'FORBIDDEN', 'cashier cannot adjust points');
select public.t_expect_error($$select public.reverse_transaction('$$ || ((:'r1'::jsonb)->>'transaction_id') || $$', 'oops wrong')$$, 'FORBIDDEN', 'cashier cannot reverse');
select public.t_expect_error($$select public.dashboard_summary('00000000-0000-4000-8000-000000000001', now() - interval '1 day', now() + interval '1 day')$$, 'FORBIDDEN', 'cashier cannot view reports');
select public.t_assert((select count(*) from public.loyalty_transactions where branch_id <> '00000000-0000-4000-8000-0000000000b1') = 0, 'cashier sees only own-branch transactions');
select public.t_assert((select count(*) from public.staff_recent_transactions('00000000-0000-4000-8000-000000000001', now() - interval '1 day')
                        where customer_name = 'Amina Benali') = 3, 'branch history shows customer names to the cashier');
select public.t_assert((select count(*) from public.staff_recent_transactions('00000000-0000-4000-8000-000000000001', now() - interval '1 day')
                        where branch_name <> 'Quince Maârif') = 0, 'branch history limited to own branch');

-- multi-branch: earn at branch 1, redeem at branch 5
select public.t_as('10000000-0000-4000-8000-000000000004');
select id as espresso from public.rewards where points_cost = 30 \gset
select id as dessert from public.rewards where points_cost = 80 \gset
select id as discount from public.rewards where points_cost = 150 \gset
select public.t_assert((select count(*) from public.rewards_for_customer(:'amina') where eligible) = 1, 'eligibility: 30 pts → only espresso eligible');
select public.redeem_reward(:'amina', :'espresso', 'redeem-key-0001') as rd \gset
select public.t_assert((:'rd'::jsonb)->>'balance' = '0' and ((:'rd'::jsonb)->>'branch_id')::uuid = '00000000-0000-4000-8000-0000000000b5',
  'points earned in Maârif redeemed in Tanger');
select public.t_assert((public.redeem_reward(:'amina', :'espresso', 'redeem-key-0001'))->>'replayed' = 'true', 'redemption retry is idempotent');
select public.t_expect_error($$select public.redeem_reward('$$ || :'amina' || $$', '$$ || :'dessert' || $$', 'redeem-key-0002')$$, 'INSUFFICIENT_POINTS', 'cannot redeem without enough points');
select public.t_expect_error($$select public.redeem_reward('$$ || :'amina' || $$', '$$ || :'discount' || $$', 'redeem-key-0003', null, 50)$$, 'REWARD_MIN_PURCHASE', 'redemption condition (min purchase) enforced');

-- manager of Anfa cannot reverse a Tanger transaction; admin can
select public.t_as('10000000-0000-4000-8000-000000000003');
select public.t_expect_error($$select public.reverse_transaction('$$ || ((:'rd'::jsonb)->>'transaction_id') || $$', 'customer changed mind')$$, 'BRANCH_FORBIDDEN', 'manager limited to own branch');

select public.t_as('10000000-0000-4000-8000-000000000001');
select public.t_expect_error($$select public.reverse_transaction('$$ || ((:'rd'::jsonb)->>'transaction_id') || $$', '')$$, 'REASON_REQUIRED', 'reversal requires a reason');
select public.t_assert((public.reverse_transaction(((:'rd'::jsonb)->>'transaction_id')::uuid, 'customer changed mind'))->>'balance' = '30', 'reversing a redemption restores points');
select public.t_assert((select status from public.reward_redemptions where transaction_id = ((:'rd'::jsonb)->>'transaction_id')::uuid) = 'reversed', 'redemption marked reversed');
select public.t_expect_error($$select public.reverse_transaction('$$ || ((:'rd'::jsonb)->>'transaction_id') || $$', 'again please')$$, 'ALREADY_REVERSED', 'double reversal blocked');
select public.t_assert((public.reverse_transaction(((:'r1'::jsonb)->>'transaction_id')::uuid, 'wrong customer scanned'))->>'balance' = '22', 'reversing an earn removes its points');

-- admin correction with audit
select public.t_expect_error($$select public.adjust_points('$$ || :'amina' || $$', 5, 'x', 'adj-key-000002')$$, 'REASON_REQUIRED', 'adjustment needs a reason');
select public.t_assert((public.adjust_points(:'amina', 5, 'Goodwill gesture after complaint', 'adj-key-000003'))->>'balance' = '27', 'admin adjustment applied');
select public.t_expect_error($$select public.adjust_points('$$ || :'amina' || $$', -1000, 'Remove fraudulent points', 'adj-key-000004')$$, 'INSUFFICIENT_POINTS', 'balance can never go negative');
select public.t_assert((select count(*) from public.audit_logs where action = 'points.adjust') = 1, 'adjustment written to the audit log');

-- admin isolation between organizations
select public.t_assert((select count(*) from public.customers) = 2, 'quince admin sees quince customers only');
select public.t_as('10000000-0000-4000-8000-000000000005');
select public.t_assert((select count(*) from public.customers) = 1, 'other org admin sees only its own customers');
select public.t_assert((select count(*) from public.loyalty_transactions where organization_id = '00000000-0000-4000-8000-000000000001') = 0, 'other org admin sees no quince transactions');
select public.t_expect_error($$select public.award_points('$$ || :'amina' || $$', 100, 'cross-org-00001', '00000000-0000-4000-8000-0000000000c1')$$, 'FORBIDDEN', 'other org admin cannot award quince customer');
select public.t_expect_error($$select public.staff_lookup_customer('00000000-0000-4000-8000-000000000002', '$$ || :'qr' || $$')$$, 'QR_INVALID', 'QR from another tenant is not valid');

-- suspension
select public.t_as('10000000-0000-4000-8000-000000000001');
select public.set_customer_status(:'youssef', 'suspended', 'Suspicious activity');
select public.t_expect_error($$select public.award_points('$$ || :'youssef' || $$', 100, 'susp-key-00001', '00000000-0000-4000-8000-0000000000b1')$$, 'CUSTOMER_SUSPENDED', 'suspended customer cannot earn');
select public.t_as('20000000-0000-4000-8000-000000000002');
select public.t_expect_error($$select public.issue_qr_token()$$, 'CUSTOMER_SUSPENDED', 'suspended customer cannot get a QR');
select public.t_as('10000000-0000-4000-8000-000000000001');
select public.set_customer_status(:'youssef', 'active', null);

-- promotions (multiplier, branch-restricted)
insert into public.promotions (organization_id, name, type, multiplier, branch_ids)
values ('00000000-0000-4000-8000-000000000001', 'Triple Maârif', 'multiplier', 3, array['00000000-0000-4000-8000-0000000000b1'::uuid]);
select public.t_assert((public.preview_earn('00000000-0000-4000-8000-000000000001', 100, '00000000-0000-4000-8000-0000000000b1'))->>'points' = '30', 'branch promotion ×3 applies');
select public.t_assert((public.preview_earn('00000000-0000-4000-8000-000000000001', 100, '00000000-0000-4000-8000-0000000000b3'))->>'points' = '10', 'branch promotion does not apply elsewhere');
update public.promotions set is_active = false where name = 'Triple Maârif';

-- reports (admin) and manager scope
select public.t_assert((public.dashboard_summary('00000000-0000-4000-8000-000000000001', now() - interval '1 day', now() + interval '1 day'))->>'transactions' = '2',
  'dashboard counts completed earn transactions');
select public.t_assert((select count(*) from public.report_timeseries('00000000-0000-4000-8000-000000000001', now() - interval '6 days', now() + interval '1 day', 'day')) >= 7, 'daily time series');
select public.t_as('10000000-0000-4000-8000-000000000003');
select public.t_assert((public.dashboard_summary('00000000-0000-4000-8000-000000000001', now() - interval '1 day', now() + interval '1 day'))->>'transactions' = '0',
  'manager report scoped to own branch');

-- campaigns respect consent
select public.t_as('10000000-0000-4000-8000-000000000001');
select public.t_assert(public.campaign_audience_size('00000000-0000-4000-8000-000000000001', '{"type":"all"}') = 1, 'audience only includes consenting customers');
insert into public.marketing_campaigns (organization_id, name, title_i18n, body_i18n)
values ('00000000-0000-4000-8000-000000000001', 'Test', '{"fr":"Offre","ar":"عرض"}', '{"fr":"Corps","ar":"نص"}')
returning id as campaign \gset
select public.t_assert(public.launch_campaign(:'campaign') = 1, 'campaign sent to 1 recipient');
select public.t_expect_error($$select public.launch_campaign('$$ || :'campaign' || $$')$$, 'CAMPAIGN_ALREADY_SENT', 'campaign cannot be sent twice');
select public.t_assert((select recipients from public.campaign_performance('00000000-0000-4000-8000-000000000001') where campaign_id = :'campaign') = 1, 'campaign performance available');

-- customer sees own notifications only, can mark read
select public.t_as('20000000-0000-4000-8000-000000000001');
select public.t_assert((select count(*) from public.notifications) >= 5, 'customer sees own notifications');
update public.notifications set read_at = now() where kind = 'campaign';
select public.t_expect_error($$update public.notifications set title = 'hacked'$$, 'permission denied', 'customer cannot rewrite notifications');
select public.t_as('20000000-0000-4000-8000-000000000002');
select public.t_assert((select count(*) from public.notifications where customer_id = :'amina') = 0, 'customer cannot read others'' notifications');
select public.t_assert((select count(*) from public.loyalty_transactions where customer_id <> :'youssef') = 0, 'customer cannot read others'' transactions');

-- account deletion
select public.request_account_deletion('No longer use the app') as del \gset
select public.t_as('10000000-0000-4000-8000-000000000001');
select public.t_assert(public.process_account_deletion(:'del', true) = '20000000-0000-4000-8000-000000000002', 'deletion returns auth user id for cleanup');
select public.t_assert((select status = 'deleted' and phone is null and full_name = 'Deleted customer' from public.customers where id = :'youssef'), 'customer anonymised');

-- anon can only read the public config
set role anon;
select public.t_assert((public.get_public_app_config('quince'))->'branches' is not null
                        and jsonb_array_length((public.get_public_app_config('quince'))->'branches') = 5, 'public config lists 5 branches');
select public.t_expect_error($$select count(*) from public.customers$$, 'permission denied', 'anon cannot read customers');
select public.t_expect_error($$select public.issue_qr_token()$$, 'permission denied', 'anon cannot issue QR');

-- ---------- superuser / service role checks ----------
reset role;
select public.t_expect_error($$update public.points_ledger set delta = 1000$$, 'APPEND_ONLY', 'ledger is append-only');
select public.t_expect_error($$delete from public.audit_logs$$, 'APPEND_ONLY', 'audit log is append-only');

-- expiry FIFO
update public.points_lots set expires_at = now() - interval '1 minute'
 where id = (select min(l.id) from public.points_lots l join public.loyalty_accounts a on a.id = l.account_id
             where a.customer_id = :'amina' and l.remaining > 0);
select public.t_assert(public.expire_points() = 1, 'expiry job processed one account');
select public.t_assert((select count(*) from public.loyalty_transactions where type = 'expiry' and customer_id = :'amina') = 1, 'expiry recorded as a transaction');

-- QR expiry
update public.customer_qr_tokens set expires_at = now() - interval '1 second';
set role authenticated;
select public.t_as('10000000-0000-4000-8000-000000000002');
select public.t_expect_error($$select public.staff_lookup_customer('00000000-0000-4000-8000-000000000001', '$$ || :'qr' || $$')$$, 'QR_EXPIRED', 'expired QR rejected');
reset role;

-- push dispatcher claim
set role service_role;
select public.t_assert((select count(*) from public.claim_pending_notifications(500)) > 0, 'dispatcher can claim pending notifications');
select public.t_assert((select count(*) from public.claim_pending_notifications(500)) = 0, 'claimed notifications are leased (no double send)');
reset role;

select public.t_check_invariants();
\echo '--- loyalty engine suite finished ---'
