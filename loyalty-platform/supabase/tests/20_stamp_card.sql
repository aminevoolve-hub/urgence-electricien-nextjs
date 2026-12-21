-- =============================================================================
-- Stamp card (earn_mode = 'visit'): Quince's offer, "Cinq achats, un chocolat
-- offert" — one stamp per purchase, five stamps = a chocolate bar.
-- Runs after 10_loyalty_engine.sql (reuses its helpers and its Maârif cashier).
-- =============================================================================
\set QUIET on
\set ON_ERROR_STOP on

update public.organization_settings
   set earn_mode = 'visit', points_per_step = 1, min_purchase_mad = 0, welcome_bonus_points = 0
 where organization_id = '00000000-0000-4000-8000-000000000001';
update public.rewards set is_active = false where organization_id = '00000000-0000-4000-8000-000000000001';
insert into public.rewards (organization_id, name_i18n, type, points_cost, sort_order)
values ('00000000-0000-4000-8000-000000000001', '{"fr":"Une tablette Quince offerte"}', 'free_item', 5, 1);

insert into auth.users (id, email, raw_user_meta_data) values
  ('20000000-0000-4000-8000-000000000009', 'nora@example.test', '{"full_name":"Nora Stamp","phone":"0611112222","org_slug":"quince","locale":"fr"}');
select id as nora from public.customers where email = 'nora@example.test' \gset
select id as bar from public.rewards where points_cost = 5 and is_active \gset

select public.t_assert((select a.points_balance from public.loyalty_accounts a where a.customer_id = :'nora') = 0,
  'stamp card starts empty (no welcome bonus)');
select public.t_assert((public.get_public_app_config('quince')->'loyalty'->>'earn_mode') = 'visit', 'app config exposes the stamp mode');

set role authenticated;
select public.t_as('10000000-0000-4000-8000-000000000002');
select public.t_assert((public.preview_earn('00000000-0000-4000-8000-000000000001', 12))->>'points' = '1', 'preview: a 12 MAD purchase earns one stamp');
select public.t_assert((public.preview_earn('00000000-0000-4000-8000-000000000001', 480))->>'points' = '1', 'preview: a 480 MAD purchase earns one stamp too');
select public.t_assert((public.award_points(:'nora', 18, 'stamp-key-000001'))->>'points' = '1', 'first purchase: one stamp');
select public.t_expect_error($$select public.redeem_reward('$$ || :'nora' || $$', '$$ || :'bar' || $$', 'stamp-redeem-01')$$,
  'INSUFFICIENT_POINTS', 'chocolate bar not available after one purchase');
select public.award_points(:'nora', 35, 'stamp-key-000002', null, null, true);
select public.award_points(:'nora', 22, 'stamp-key-000003', null, null, true);
select public.award_points(:'nora', 64, 'stamp-key-000004', null, null, true);
select public.t_assert((public.award_points(:'nora', 27, 'stamp-key-000005', null, null, true))->>'balance' = '5', 'five purchases = five stamps');
select public.t_assert((public.award_points(:'nora', 27, 'stamp-key-000005', null, null, true))->>'replayed' = 'true', 'a retried purchase does not stamp twice');
select public.t_assert((select count(*) from public.rewards_for_customer(:'nora') where eligible) = 1, 'chocolate bar unlocked on the fifth stamp');
select public.t_assert((public.redeem_reward(:'nora', :'bar', 'stamp-redeem-02'))->>'balance' = '0', 'redeeming the bar uses the five stamps');
reset role;

select public.t_assert((select title from public.notifications where customer_id = :'nora' and kind = 'points_earned' order by created_at limit 1) = '+1 tampon',
  'notification speaks in stamps');
select public.t_assert((select body from public.notifications where customer_id = :'nora' and kind = 'points_earned' order by created_at limit 1)
  like '%Votre carte : 1 tampon.', 'notification body: singular stamp');

-- back to the per-amount rule: unchanged
update public.organization_settings set earn_mode = 'spend', mad_per_point = 10
 where organization_id = '00000000-0000-4000-8000-000000000001';
select public.t_assert((public._compute_earn('00000000-0000-4000-8000-000000000001', null, 120)).points = 12, 'spend mode unchanged: 120 MAD = 12 points');

select public.t_check_invariants();
\echo '--- stamp card suite finished ---'
