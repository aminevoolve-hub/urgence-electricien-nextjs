-- =============================================================================
-- Earning per visit (stamp card), alongside earning per amount spent.
--
--   earn_mode = 'spend' : floor(amount / mad_per_point) * points_per_step  (default, unchanged)
--   earn_mode = 'visit' : points_per_step for every purchase of at least min_purchase_mad
--                         (e.g. Quince: one stamp per purchase, five stamps = a chocolate bar)
--
-- Points stay the ledger unit in both modes; the apps call them "stamps" in visit mode.
-- Promotions (multipliers, bonus points) and max_points_per_txn apply in both modes.
-- =============================================================================

alter table public.organization_settings
  add column earn_mode text not null default 'spend' check (earn_mode in ('spend', 'visit'));

grant update (earn_mode) on public.organization_settings to authenticated;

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
  if p_amount is null or p_amount <= 0 or p_amount < s.min_purchase_mad then
    points := 0; base_points := 0; multiplier := 1; bonus_points := 0; promotion_id := null;
    return next; return;
  end if;

  if s.earn_mode = 'visit' then
    v_base := s.points_per_step;
  else
    v_base := (floor(p_amount / s.mad_per_point))::integer * s.points_per_step;
  end if;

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
                            'min_purchase_mad', s.min_purchase_mad, 'mad_per_point', s.mad_per_point,
                            'earn_mode', s.earn_mode);
end $$;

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
    'loyalty', jsonb_build_object('earn_mode', s.earn_mode, 'mad_per_point', s.mad_per_point,
                                  'points_per_step', s.points_per_step,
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

-- ---------------------------------------------------------------------------
-- Notification texts: "stamps" wording when the organization earns per visit.
-- _notify passes the unit in the params; _notif_text falls back to points.
-- ---------------------------------------------------------------------------
create or replace function public._notif_text(p_kind text, p_locale text, p_params jsonb)
returns table (title text, body text)
language plpgsql immutable as $$
declare
  l text := coalesce(nullif(p_locale, ''), 'fr');
  pts text := coalesce(p_params->>'points', '0');
  bal text := coalesce(p_params->>'balance', '0');
  br  text := coalesce(p_params->>'branch', '');
  rw  text := coalesce(p_params->>'reward', '');
  stamp boolean := coalesce(p_params->>'unit', '') = 'visit';
  -- unit word for a count, per locale
  u_pts text;
  u_bal text;
begin
  if stamp then
    u_pts := case l when 'ar' then case when abs(pts::numeric) = 1 then 'طابع' else 'طوابع' end
                    when 'en' then case when abs(pts::numeric) = 1 then 'stamp' else 'stamps' end
                    else case when abs(pts::numeric) = 1 then 'tampon' else 'tampons' end end;
    u_bal := case l when 'ar' then case when bal::numeric = 1 then 'طابع' else 'طوابع' end
                    when 'en' then case when bal::numeric = 1 then 'stamp' else 'stamps' end
                    else case when bal::numeric = 1 then 'tampon' else 'tampons' end end;
    case p_kind
      when 'points_earned' then
        if l = 'ar' then title := '+' || pts || ' ' || u_pts; body := 'تمت إضافة ' || pts || ' ' || u_pts || ' في ' || br || '. بطاقتك: ' || bal || ' ' || u_bal || '.';
        elsif l = 'en' then title := '+' || pts || ' ' || u_pts; body := pts || ' ' || u_pts || ' added at ' || br || '. Your card: ' || bal || ' ' || u_bal || '.';
        else title := '+' || pts || ' ' || u_pts; body := pts || ' ' || u_pts || ' ajouté' || case when pts = '1' then '' else 's' end || ' à ' || br || '. Votre carte : ' || bal || ' ' || u_bal || '.'; end if;
        return next; return;
      when 'points_redeemed' then
        if l = 'ar' then title := 'تم استبدال مكافأة'; body := rw || ' — ' || pts || ' ' || u_pts || '. بطاقتك: ' || bal || ' ' || u_bal || '.';
        elsif l = 'en' then title := 'Reward redeemed'; body := rw || ' — ' || pts || ' ' || u_pts || '. Your card: ' || bal || ' ' || u_bal || '.';
        else title := 'Récompense utilisée'; body := rw || ' — ' || pts || ' ' || u_pts || '. Votre carte : ' || bal || ' ' || u_bal || '.'; end if;
        return next; return;
      when 'points_expired' then
        if l = 'ar' then title := 'انتهت صلاحية طوابع'; body := pts || ' ' || u_pts || ' انتهت صلاحيتها. بطاقتك: ' || bal || ' ' || u_bal || '.';
        elsif l = 'en' then title := 'Stamps expired'; body := pts || ' ' || u_pts || ' expired. Your card: ' || bal || ' ' || u_bal || '.';
        else title := 'Tampons expirés'; body := pts || ' ' || u_pts || ' ont expiré. Votre carte : ' || bal || ' ' || u_bal || '.'; end if;
        return next; return;
      when 'points_adjusted' then
        if l = 'ar' then title := 'تم تعديل بطاقتك'; body := 'تعديل: ' || pts || ' ' || u_pts || '. بطاقتك: ' || bal || ' ' || u_bal || '.';
        elsif l = 'en' then title := 'Card adjusted'; body := 'Adjustment: ' || pts || ' ' || u_pts || '. Your card: ' || bal || ' ' || u_bal || '.';
        else title := 'Carte corrigée'; body := 'Correction : ' || pts || ' ' || u_pts || '. Votre carte : ' || bal || ' ' || u_bal || '.'; end if;
        return next; return;
      when 'transaction_reversed' then
        if l = 'ar' then title := 'تم إلغاء عملية'; body := 'تم إلغاء عملية (' || pts || ' ' || u_pts || '). بطاقتك: ' || bal || ' ' || u_bal || '.';
        elsif l = 'en' then title := 'Transaction cancelled'; body := 'A transaction was cancelled (' || pts || ' ' || u_pts || '). Your card: ' || bal || ' ' || u_bal || '.';
        else title := 'Opération annulée'; body := 'Une opération a été annulée (' || pts || ' ' || u_pts || '). Votre carte : ' || bal || ' ' || u_bal || '.'; end if;
        return next; return;
      else null;
    end case;
  end if;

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
  v_params jsonb := coalesce(p_params, '{}'::jsonb);
  v_mode text;
  v_t record;
begin
  select locale into v_locale from public.customers where id = p_customer;
  select earn_mode into v_mode from public.organization_settings where organization_id = p_org;
  if v_mode = 'visit' and not v_params ? 'unit' then v_params := v_params || jsonb_build_object('unit', 'visit'); end if;
  select * into v_t from public._notif_text(p_kind::text, v_locale, v_params);
  insert into public.notifications (organization_id, customer_id, kind, title, body, data, push_status)
  values (p_org, p_customer, p_kind, v_t.title, v_t.body, v_params,
          case when p_push then 'pending'::public.push_status else 'skipped'::public.push_status end);
end $$;
